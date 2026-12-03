const db = require('../config/db');
const bcrypt = require('bcryptjs');

// Ambil semua daftar kasir/user
exports.getAllUsers = async (req, res) => {
  try {
    const [users] = await db.query('SELECT id, name, username, role, created_at FROM users ORDER BY created_at DESC');
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Gagal mengambil data user', error: error.message });
  }
};

// Tambah akun kasir / admin baru oleh Admin
exports.createUser = async (req, res) => {
  const { name, username, password, role } = req.body;

  if (!name || !username || !password) {
    return res.status(400).json({ message: 'Nama, username, dan password wajib diisi.' });
  }

  try {
    // Cek apakah username sudah dipakai
    const [existing] = await db.query('SELECT id FROM users WHERE username = ?', [username]);
    if (existing.length > 0) {
      return res.status(400).json({ message: 'Username sudah digunakan, cari username lain.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const userRole = role || 'cashier';

    await db.query(
      'INSERT INTO users (name, username, password, role) VALUES (?, ?, ?, ?)',
      [name, username, hashedPassword, userRole]
    );

    res.status(201).json({ message: 'Akun berhasil dibuat!' });
  } catch (error) {
    res.status(500).json({ message: 'Gagal membuat user', error: error.message });
  }
};