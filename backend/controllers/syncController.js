const db = require('../config/db');

let bcrypt = null;
try {
  bcrypt = require('bcryptjs');
} catch {
  try {
    bcrypt = require('bcrypt');
  } catch {
    bcrypt = null;
  }
}

exports.syncData = async (req, res) => {
  const {
    transactions = [],
    products: offlineProducts = [],
    users: offlineUsers = [],
  } = req.body;

  const syncedInvoices = [];
  const syncedProductIds = [];
  const syncedUsernames = [];

  // 1. Simpan antrean akun staf baru yang dibuat saat offline ke MySQL
  if (Array.isArray(offlineUsers) && offlineUsers.length > 0) {
    for (const u of offlineUsers) {
      if (!u.username || !u.name) continue;
      try {
        const [existUser] = await db.query(
          'SELECT id FROM users WHERE username = ? LIMIT 1',
          [u.username.trim()]
        );

        if (existUser.length === 0) {
          const rawPass = u.password || '123';
          const finalPass =
            bcrypt && !rawPass.startsWith('$2')
              ? bcrypt.hashSync(rawPass, 10)
              : rawPass;

          await db.query(
            'INSERT INTO users (name, username, password, role) VALUES (?, ?, ?, ?)',
            [u.name.trim(), u.username.trim(), finalPass, u.role || 'kasir']
          );
        }
        syncedUsernames.push(u.username.trim());
      } catch (userErr) {
        console.error(`Gagal sync user ${u.username}:`, userErr.message);
      }
    }
  }

  // 1A. Simpan antrean produk/add-on baru yang dibuat saat offline ke MySQL
  if (Array.isArray(offlineProducts) && offlineProducts.length > 0) {
    for (const prod of offlineProducts) {
      if (!prod.name) continue;

      try {
        if (prod.category_name === 'Add-on') {
          const [existAddon] = await db.query(
            'SELECT id FROM addons WHERE name = ? LIMIT 1',
            [prod.name.trim()]
          );
          if (existAddon.length === 0) {
            await db.query('INSERT INTO addons (name, price) VALUES (?, ?)', [
              prod.name.trim(),
              Number(prod.price) || 0,
            ]);
          }
        } else {
          const [existProd] = await db.query(
            'SELECT id FROM products WHERE name = ? LIMIT 1',
            [prod.name.trim()]
          );

          if (existProd.length === 0) {
            let validCategoryId = null;
            if (prod.category_id) {
              const [catRows] = await db.query(
                'SELECT id FROM categories WHERE id = ? LIMIT 1',
                [prod.category_id]
              );
              if (catRows.length > 0) validCategoryId = catRows[0].id;
            }
            if (!validCategoryId && prod.category_name) {
              const [catByName] = await db.query(
                'SELECT id FROM categories WHERE name = ? LIMIT 1',
                [prod.category_name]
              );
              if (catByName.length > 0) validCategoryId = catByName[0].id;
            }

            await db.query(
              'INSERT INTO products (name, category_id, price, temp_option) VALUES (?, ?, ?, ?)',
              [
                prod.name.trim(),
                validCategoryId,
                Number(prod.price) || 0,
                prod.temp_option || 'both',
              ]
            );
          }
        }

        if (prod.local_id !== undefined) {
          syncedProductIds.push(prod.local_id);
        }
      } catch (prodErr) {
        console.error(`Gagal sync produk ${prod.name}:`, prodErr.message);
      }
    }
  }

  // 1B. Simpan antrean transaksi offline dari tablet ke MySQL
  if (Array.isArray(transactions) && transactions.length > 0) {
    for (const tx of transactions) {
      if (!tx.invoice_number) continue;

      let connection;
      try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [existing] = await connection.query(
          'SELECT id FROM transactions WHERE invoice_number = ? LIMIT 1',
          [tx.invoice_number]
        );

        if (existing.length > 0) {
          await connection.commit();
          syncedInvoices.push(tx.invoice_number);
          continue;
        }

        let validUserId = tx.user_id;
        const [userRows] = await connection.query(
          'SELECT id FROM users WHERE id = ? LIMIT 1',
          [validUserId]
        );
        if (userRows.length === 0) {
          const [fallbackUser] = await connection.query(
            'SELECT id FROM users ORDER BY id ASC LIMIT 1'
          );
          validUserId = fallbackUser.length > 0 ? fallbackUser[0].id : null;
        }

        const parsedDate = tx.created_at ? new Date(tx.created_at) : new Date();
        const createdAt = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

        const [trxResult] = await connection.query(
          `INSERT INTO transactions 
           (invoice_number, user_id, total_price, pay_amount, change_amount, payment_method, created_at) 
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            tx.invoice_number,
            validUserId,
            Number(tx.total_price) || 0,
            Number(tx.pay_amount) || 0,
            Number(tx.change_amount) || 0,
            tx.payment_method || 'cash',
            createdAt,
          ]
        );

        const transactionId = trxResult.insertId;
        const items = Array.isArray(tx.items) ? tx.items : [];

        for (const item of items) {
          let validProductId = item.product_id || null;
          if (validProductId) {
            const [prodRows] = await connection.query(
              'SELECT id FROM products WHERE id = ? LIMIT 1',
              [validProductId]
            );
            if (prodRows.length === 0) validProductId = null;
          }

          if (!validProductId && item.product_name) {
            const [prodByName] = await connection.query(
              'SELECT id FROM products WHERE name = ? LIMIT 1',
              [item.product_name]
            );
            if (prodByName.length > 0) validProductId = prodByName[0].id;
          }

          await connection.query(
            `INSERT INTO transaction_details 
             (transaction_id, product_id, price, quantity, notes) 
             VALUES (?, ?, ?, ?, ?)`,
            [
              transactionId,
              validProductId,
              Number(item.price) || 0,
              Number(item.quantity) || 1,
              item.notes || '',
            ]
          );
        }

        await connection.commit();
        syncedInvoices.push(tx.invoice_number);
      } catch (txErr) {
        if (connection) await connection.rollback();
        console.error(`Gagal sync invoice ${tx.invoice_number}:`, txErr.message);
      } finally {
        if (connection) connection.release();
      }
    }
  }

  // 2. Kirim data master & riwayat transaksi terbaru dari MySQL ke perangkat
  try {
    const [categories] = await db.query('SELECT * FROM categories ORDER BY id ASC');
    const [products] = await db.query(`
      SELECT p.*, c.name AS category_name 
      FROM products p 
      LEFT JOIN categories c ON p.category_id = c.id 
      ORDER BY p.id DESC
    `);

    let mergedProducts = [...products];
    try {
      const [addons] = await db.query('SELECT * FROM addons ORDER BY id ASC');
      const formattedAddons = addons.map((a) => ({
        id: a.id,
        name: a.name,
        category_id: null,
        category_name: 'Add-on',
        price: a.price,
        temp_option: 'none',
      }));
      mergedProducts = [...mergedProducts, ...formattedAddons];
    } catch (addonErr) {
      console.warn('Tabel addons dilewati saat sync:', addonErr.message);
    }

    const [users] = await db.query(
      'SELECT id, name, username, role FROM users ORDER BY id ASC'
    );

    const [transactions] = await db.query(`
      SELECT t.*, u.name AS cashier_name
      FROM transactions t
      LEFT JOIN users u ON t.user_id = u.id
      ORDER BY t.id DESC
      LIMIT 100
    `);

    let formattedTransactions = [];
    if (transactions.length > 0) {
      const txIds = transactions.map((t) => t.id);
      const [details] = await db.query(
        `SELECT td.*, p.name AS product_name
         FROM transaction_details td
         LEFT JOIN products p ON td.product_id = p.id
         WHERE td.transaction_id IN (?)`,
        [txIds]
      );

      const detailsByTxId = {};
      for (const d of details) {
        if (!detailsByTxId[d.transaction_id]) {
          detailsByTxId[d.transaction_id] = [];
        }
        detailsByTxId[d.transaction_id].push({
          product_id: d.product_id,
          product_name: d.product_name || 'Produk',
          price: Number(d.price),
          quantity: Number(d.quantity),
          notes: d.notes || '',
        });
      }

      formattedTransactions = transactions.map((t) => ({
        server_id: t.id,
        invoice_number: t.invoice_number,
        user_id: t.user_id,
        cashier_name: t.cashier_name || 'Kasir',
        total_price: Number(t.total_price),
        pay_amount: Number(t.pay_amount),
        change_amount: Number(t.change_amount),
        payment_method: t.payment_method,
        created_at: t.created_at,
        items: detailsByTxId[t.id] || [],
        is_synced: 1,
      }));
    }

    res.json({
      message: 'Sinkronisasi selesai',
      syncedInvoices,
      syncedProductIds,
      syncedUsernames,
      categories,
      products: mergedProducts,
      users,
      transactions: formattedTransactions,
    });
  } catch (error) {
    console.error('Error mengambil data master sync:', error.message);
    res.status(500).json({ message: 'Gagal menyinkronkan data master', error: error.message });
  }
};