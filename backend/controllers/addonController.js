const db = require('../config/db');

exports.getAddons = async (req, res) => {
  try {
    const [addons] = await db.query(`
      SELECT id, name, price FROM add_ons
      UNION
      SELECT (p.id + 100000) AS id, p.name, p.price 
      FROM products p 
      JOIN categories c ON p.category_id = c.id 
      WHERE LOWER(c.name) LIKE '%add%on%'
      ORDER BY id DESC
    `);
    res.json(addons);
  } catch (error) {
    res.status(500).json({ message: 'Gagal mengambil data add-on', error: error.message });
  }
};

exports.createAddon = async (req, res) => {
  const { name, price } = req.body;
  if (!name || !price) {
    return res.status(400).json({ message: 'Nama dan harga add-on wajib diisi.' });
  }

  try {
    await db.query('INSERT INTO add_ons (name, price) VALUES (?, ?)', [name, price]);
    res.status(201).json({ message: 'Add-on berhasil ditambahkan!' });
  } catch (error) {
    res.status(500).json({ message: 'Gagal menambah add-on', error: error.message });
  }
};

exports.deleteAddon = async (req, res) => {
  const { id } = req.params;
  try {
    const numId = Number(id);
    if (numId >= 100000) {
      await db.query('DELETE FROM products WHERE id = ?', [numId - 100000]);
    } else {
      await db.query('DELETE FROM add_ons WHERE id = ?', [numId]);
    }
    res.json({ message: 'Add-on berhasil dihapus.' });
  } catch (error) {
    res.status(500).json({ message: 'Gagal menghapus add-on', error: error.message });
  }
};