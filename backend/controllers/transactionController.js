const db = require('../config/db');

// 1. Buat Transaksi Baru
exports.createTransaction = async (req, res) => {
  let connection;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    const { cart, total_price, pay_amount, change_amount, payment_method } = req.body;
    const user_id = req.user?.id;

    if (!user_id) {
      return res.status(401).json({ message: 'User ID tidak valid pada token.' });
    }

    const [trxResult] = await connection.query(
      'INSERT INTO transactions (user_id, total_price, pay_amount, change_amount, payment_method) VALUES (?, ?, ?, ?, ?)',
      [user_id, total_price, pay_amount, change_amount, payment_method || 'cash']
    );

    const transaction_id = trxResult.insertId;

    for (const item of cart) {
      await connection.query(
        'INSERT INTO transaction_details (transaction_id, product_id, price, quantity, notes) VALUES (?, ?, ?, ?, ?)',
        [transaction_id, item.id, item.price, item.quantity, item.notes || '']
      );

      //await connection.query(
      //  'UPDATE products SET stock = stock - ? WHERE id = ?',
      //  [item.quantity, item.id]
      //);
    }

    await connection.commit();
    res.status(201).json({ message: 'Transaksi berhasil disimpan', transaction_id });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error('Error Transaction SQL:', error);
    res.status(500).json({ message: 'Gagal memproses transaksi', error: error.message });
  } finally {
    if (connection) connection.release();
  }
};

// 2. Ambil Semua Riwayat Transaksi
exports.getTransactions = async (req, res) => {
  try {
    const query = `
      SELECT t.*, u.name as cashier_name 
      FROM transactions t 
      LEFT JOIN users u ON t.user_id = u.id 
      ORDER BY t.created_at DESC
    `;
    const [rows] = await db.query(query);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: 'Gagal mengambil riwayat transaksi', error: error.message });
  }
};

// 3. Ambil Detail Transaksi Berdasarkan ID (Fungsi yang memicu error jika hilang)
exports.getTransactionDetail = async (req, res) => {
  const { id } = req.params;
  try {
    const [trx] = await db.query(
      'SELECT t.*, u.name as cashier_name FROM transactions t LEFT JOIN users u ON t.user_id = u.id WHERE t.id = ?',
      [id]
    );
    if (trx.length === 0) return res.status(404).json({ message: 'Transaksi tidak ditemukan' });

    const [items] = await db.query(
      'SELECT td.*, p.name as product_name FROM transaction_details td LEFT JOIN products p ON td.product_id = p.id WHERE td.transaction_id = ?',
      [id]
    );

    res.json({ transaction: trx[0], items });
  } catch (error) {
    res.status(500).json({ message: 'Gagal mengambil detail transaksi', error: error.message });
  }
};