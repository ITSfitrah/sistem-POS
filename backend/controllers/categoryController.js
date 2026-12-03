const db = require('../config/db');

// Ambil semua kategori
exports.getCategories = async (req, res) => {
  try {
    // Sesuaikan 'categories' dengan nama tabel di database kamu jika berbeda
    const [categories] = await db.query('SELECT * FROM categories ORDER BY id ASC');
    res.json(categories);
  } catch (error) {
    console.error('Error SQL getCategories:', error);
    res.status(500).json({ message: 'Gagal mengambil kategori', error: error.message });
  }
};
// Tambah kategori baru (Khusus Admin)
exports.createCategory = async (req, res) => {
  const { name } = req.body;
  try {
    const [result] = await db.query('INSERT INTO categories (name) VALUES (?)', [name]);
    res.status(201).json({ message: 'Kategori berhasil ditambahkan', id: result.insertId });
  } catch (error) {
    res.status(500).json({ message: 'Gagal menambahkan kategori', error: error.message });
  }
};

// Edit kategori (Khusus Admin)
exports.updateCategory = async (req, res) => {
  const { id } = req.params;
  const { name } = req.body;
  try {
    await db.query('UPDATE categories SET name = ? WHERE id = ?', [name, id]);
    res.json({ message: 'Kategori berhasil diperbarui' });
  } catch (error) {
    res.status(500).json({ message: 'Gagal memperbarui kategori', error: error.message });
  }
};

// Hapus kategori (Khusus Admin)
exports.deleteCategory = async (req, res) => {
  const { id } = req.params;
  try {
    await db.query('DELETE FROM categories WHERE id = ?', [id]);
    res.json({ message: 'Kategori berhasil dihapus' });
  } catch (error) {
    res.status(500).json({ message: 'Gagal menghapus kategori', error: error.message });
  }
};