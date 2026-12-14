const db = require('../config/db');

exports.syncData = async (req, res) => {
  const { transactions = [] } = req.body;
  const syncedInvoices = [];

  // 1. Simpan antrean transaksi offline dari tablet ke MySQL
  if (Array.isArray(transactions) && transactions.length > 0) {
    for (const tx of transactions) {
      if (!tx.invoice_number) continue;

      let connection;
      try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        // Lewati jika invoice_number sudah pernah masuk agar tidak duplikat
        const [existing] = await connection.query(
          'SELECT id FROM transactions WHERE invoice_number = ? LIMIT 1',
          [tx.invoice_number]
        );

        if (existing.length > 0) {
          await connection.commit();
          syncedInvoices.push(tx.invoice_number);
          continue;
        }

        // Pastikan user_id valid di MySQL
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

        const createdAt = tx.created_at ? new Date(tx.created_at) : new Date();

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

  // 2. Kirim data master terbaru dari MySQL ke database lokal tablet
  try {
    const [categories] = await db.query('SELECT * FROM categories ORDER BY id ASC');
    const [products] = await db.query(`
      SELECT p.*, c.name AS category_name 
      FROM products p 
      LEFT JOIN categories c ON p.category_id = c.id 
      ORDER BY p.id DESC
    `);
    const [users] = await db.query(
      'SELECT id, name, username, role FROM users ORDER BY id ASC'
    );

    res.json({
      message: 'Sinkronisasi selesai',
      syncedInvoices,
      categories,
      products,
      users,
    });
  } catch (error) {
    console.error('Error mengambil data master sync:', error.message);
    res.status(500).json({ message: 'Gagal menyinkronkan data master', error: error.message });
  }
};