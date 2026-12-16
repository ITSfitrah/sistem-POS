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
    console.error('Error getProducts:', error);
    res.status(500).json({ message: 'Gagal mengambil data produk', error: error.message });
  }
};

exports.createProduct = async (req, res) => {
  const { name, category_id, category_name, price, temp_option } = req.body;

  if (!name || price === undefined || price === null || price === '') {
    return res.status(400).json({ message: 'Nama produk dan harga wajib diisi.' });
  }

  try {
    // Validasi category_id agar aman dari error Foreign Key MySQL
    let validCategoryId = null;

    if (category_id) {
      const [catRows] = await db.query('SELECT id FROM categories WHERE id = ? LIMIT 1', [
        category_id,
      ]);
      if (catRows.length > 0) {
        validCategoryId = catRows[0].id;
      }
    }

    if (!validCategoryId && category_name) {
      const [catByName] = await db.query('SELECT id FROM categories WHERE name = ? LIMIT 1', [
        category_name,
      ]);
      if (catByName.length > 0) {
        validCategoryId = catByName[0].id;
      }
    }

    const [result] = await db.query(
      'INSERT INTO products (name, category_id, price, temp_option) VALUES (?, ?, ?, ?)',
      [name.trim(), validCategoryId, Number(price), temp_option || 'both']
    );

    res.status(201).json({
      message: 'Produk berhasil ditambahkan!',
      id: result.insertId,
    });
  } catch (error) {
    console.error('Error createProduct SQL:', error);
    res.status(500).json({ message: 'Gagal menambah produk', error: error.message });
  }
};

exports.deleteProduct = async (req, res) => {
  const { id } = req.params;
  try {
    await db.query('DELETE FROM products WHERE id = ?', [id]);
    res.json({ message: 'Produk berhasil dihapus.' });
  } catch (error) {
    console.error('Error deleteProduct:', error);
    res.status(500).json({ message: 'Gagal menghapus produk', error: error.message });
  }
};