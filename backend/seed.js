const db = require('./config/db');
const bcrypt = require('bcryptjs');

async function seedUser() {
  try {
    const hashedPassword = await bcrypt.hash('admin123', 10);
    await db.query(
      'INSERT INTO users (name, username, password, role) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE id=id',
      ['Barista Admin', 'admin', hashedPassword, 'admin']
    );
    console.log('Seeder sukses! User: admin | Pass: admin123');
    process.exit();
  } catch (err) {
    console.error('Gagal membuat user:', err);
    process.exit(1);
  }
}

seedUser();