const db = require('../config/db');

// Ambil semua produk (kecuali yang berkategori 'Add-on')
exports.getProducts = async (req, res) => {
  try {
    const [products] = await db.query(`
      SELECT p.*, c.name as category_name 
      FROM products p 
      LEFT JOIN categories c ON p.category_id = c.id 
      WHERE c.name != 'Add-on' OR c.name IS NULL
      ORDER BY p.id DESC
    `);
    const [categories] = await db.query("SELECT * FROM categories WHERE name != 'Add-on'");
    res.json({ products, categories });
  } catch (error) {
    res.status(500).json({ message: 'Gagal mengambil data produk', error: error.message });
  }
};

exports.createProduct = async (req, res) => {
  const { name, category_id, price, stock, temp_option } = req.body;

  if (!name || !price) {
    return res.status(400).json({ message: 'Nama produk dan harga wajib diisi.' });
  }

  try {
    await db.query(
      'INSERT INTO products (name, category_id, price, stock, temp_option) VALUES (?, ?, ?, ?, ?)',
      [name, category_id || null, price, stock || 0, temp_option || 'both']
    );
    res.status(201).json({ message: 'Produk berhasil ditambahkan!' });
  } catch (error) {
    res.status(500).json({ message: 'Gagal menambah produk', error: error.message });
  }
};

exports.deleteProduct = async (req, res) => {
  const { id } = req.params;
  try {
    await db.query('DELETE FROM products WHERE id = ?', [id]);
    res.json({ message: 'Produk berhasil dihapus.' });
  } catch (error) {
    res.status(500).json({ message: 'Gagal menghapus produk', error: error.message });
  }
};