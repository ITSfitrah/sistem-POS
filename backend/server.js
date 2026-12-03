const express = require('express');
const cors = require('cors');
require('dotenv').config();

const authController = require('./controllers/authController');
const productController = require('./controllers/productController');
const categoryController = require('./controllers/categoryController');
const addonController = require('./controllers/addonController');
const transactionController = require('./controllers/transactionController');
const userController = require('./controllers/userController'); // <-- Tambahkan import ini

const verifyToken = require('./middleware/authMiddleware');
const verifyAdmin = require('./middleware/adminMiddleware');

const app = express();
app.use(cors());
app.use(express.json());

// Auth
app.post('/api/auth/login', authController.login);
app.get('/api/auth/me', verifyToken, (req, res) => res.json({ user: req.user }));

// Kelola Staf (Admin)
app.get('/api/users', verifyToken, verifyAdmin, userController.getAllUsers);
app.post('/api/users', verifyToken, verifyAdmin, userController.createUser);

// ==========================================
// ROUTE PRODUK, KATEGORI & ADD-ONS (KASIR & ADMIN)
// ==========================================
app.get('/api/products', verifyToken, productController.getProducts);
app.get('/api/categories', verifyToken, categoryController.getCategories);
app.get('/api/addons', verifyToken, addonController.getAddons);

// Kelola Produk (Khusus Admin)
app.post('/api/products', verifyToken, verifyAdmin, productController.createProduct);
app.delete('/api/products/:id', verifyToken, verifyAdmin, productController.deleteProduct);

// Kelola Add-ons (Khusus Admin)
app.post('/api/addons', verifyToken, verifyAdmin, addonController.createAddon);
app.delete('/api/addons/:id', verifyToken, verifyAdmin, addonController.deleteAddon);

// Route Transaksi POS & Riwayat
app.post('/api/transactions', verifyToken, transactionController.createTransaction);
app.get('/api/transactions', verifyToken, transactionController.getTransactions);
app.get('/api/transactions/:id', verifyToken, transactionController.getTransactionDetail);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server POS berjalan di port ${PORT}`));