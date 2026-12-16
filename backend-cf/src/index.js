import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { sign, verify } from 'hono/jwt';
import bcrypt from 'bcryptjs';

const app = new Hono();

app.use(
  '/api/*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  })
);

async function hashPassword(plain) {
  const data = new TextEncoder().encode(plain);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashHex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `sha256:${hashHex}`;
}

async function verifyPassword(plain, stored) {
  if (!stored) return false;
  if (stored.startsWith('sha256:')) {
    const hashed = await hashPassword(plain);
    return hashed === stored;
  }
  if (stored.startsWith('$2')) {
    return bcrypt.compareSync(plain, stored);
  }
  return plain === stored;
}

app.get('/', (c) => {
  return c.json({ status: 'ok', service: 'POS Kopi Studio API (Cloudflare D1)' });
});

const verifyToken = async (c, next) => {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ message: 'Token tidak ditemukan.' }, 401);
  }
  const token = authHeader.split(' ')[1];
  try {
    const payload = await verify(token, c.env.JWT_SECRET, 'HS256');
    c.set('user', payload);
    await next();
  } catch {
    return c.json({ message: 'Token tidak valid atau kedaluwarsa.' }, 401);
  }
};

const verifyAdmin = async (c, next) => {
  const user = c.get('user');
  if (!user || user.role !== 'admin') {
    return c.json({ message: 'Akses ditolak. Hanya untuk Admin.' }, 403);
  }
  await next();
};

// ================= AUTH =================
app.post('/api/auth/login', async (c) => {
  const db = c.env.pos_kopi_db;
  try {
    const { username, password } = await c.req.json();
    if (!username || !password) {
      return c.json({ message: 'Username dan password wajib diisi.' }, 400);
    }

    const user = await db
      .prepare('SELECT * FROM users WHERE username = ? LIMIT 1')
      .bind(username.trim())
      .first();

    if (!user) {
      return c.json({ message: 'Username atau password salah.' }, 401);
    }

    const isMatch = await verifyPassword(password, user.password);
    if (!isMatch) {
      return c.json({ message: 'Username atau password salah.' }, 401);
    }

    const payload = {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
    };

    const token = await sign(payload, c.env.JWT_SECRET, 'HS256');
    return c.json({
      message: 'Login berhasil',
      token,
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
      },
    });
  } catch (err) {
    return c.json({ message: 'Gagal login', error: err.message }, 500);
  }
});

app.get('/api/auth/me', verifyToken, (c) => {
  return c.json({ user: c.get('user') });
});

// ================= USERS (ADMIN) =================
app.get('/api/users', verifyToken, verifyAdmin, async (c) => {
  const db = c.env.pos_kopi_db;
  const { results } = await db
    .prepare('SELECT id, name, username, role, created_at FROM users ORDER BY id ASC')
    .all();
  return c.json(results);
});

app.post('/api/users', verifyToken, verifyAdmin, async (c) => {
  const db = c.env.pos_kopi_db;
  try {
    const { name, username, password, role } = await c.req.json();
    if (!name || !username || !password) {
      return c.json({ message: 'Nama, username, dan password wajib diisi.' }, 400);
    }

    const existing = await db
      .prepare('SELECT id FROM users WHERE username = ? LIMIT 1')
      .bind(username.trim())
      .first();

    if (existing) {
      return c.json({ message: 'Username sudah digunakan staf lain.' }, 400);
    }

    const hashed = await hashPassword(password);
    const info = await db
      .prepare('INSERT INTO users (name, username, password, role) VALUES (?, ?, ?, ?)')
      .bind(name.trim(), username.trim(), hashed, role || 'kasir')
      .run();

    return c.json({ message: 'Staf berhasil ditambahkan!', id: info.meta.last_row_id }, 201);
  } catch (err) {
    return c.json({ message: 'Gagal menambah staf', error: err.message }, 500);
  }
});

// ================= PRODUCTS, CATEGORIES & ADDONS =================
app.get('/api/products', verifyToken, async (c) => {
  const db = c.env.pos_kopi_db;
  try {
    const { results: products } = await db
      .prepare(`
        SELECT p.*, c.name AS category_name
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        WHERE c.name != 'Add-on' OR c.name IS NULL
        ORDER BY p.id DESC
      `)
      .all();

    const { results: categories } = await db
      .prepare("SELECT * FROM categories WHERE name != 'Add-on' ORDER BY id ASC")
      .all();

    return c.json({ products, categories });
  } catch (err) {
    return c.json({ message: 'Gagal mengambil data produk', error: err.message }, 500);
  }
});

app.post('/api/products', verifyToken, verifyAdmin, async (c) => {
  const db = c.env.pos_kopi_db;
  try {
    const { name, category_id, category_name, price, temp_option } = await c.req.json();
    if (!name || price === undefined || price === null || price === '') {
      return c.json({ message: 'Nama produk dan harga wajib diisi.' }, 400);
    }

    let validCategoryId = null;
    if (category_id) {
      const cat = await db
        .prepare('SELECT id FROM categories WHERE id = ? LIMIT 1')
        .bind(category_id)
        .first();
      if (cat) validCategoryId = cat.id;
    }
    if (!validCategoryId && category_name) {
      const catByName = await db
        .prepare('SELECT id FROM categories WHERE name = ? LIMIT 1')
        .bind(category_name)
        .first();
      if (catByName) validCategoryId = catByName.id;
    }

    const info = await db
      .prepare('INSERT INTO products (name, category_id, price, temp_option) VALUES (?, ?, ?, ?)')
      .bind(name.trim(), validCategoryId ?? null, Number(price), temp_option || 'both')
      .run();

    return c.json({ message: 'Produk berhasil ditambahkan!', id: info.meta.last_row_id }, 201);
  } catch (err) {
    return c.json({ message: 'Gagal menambah produk', error: err.message }, 500);
  }
});

app.delete('/api/products/:id', verifyToken, verifyAdmin, async (c) => {
  const db = c.env.pos_kopi_db;
  const id = c.req.param('id');
  await db.prepare('DELETE FROM products WHERE id = ?').bind(id).run();
  return c.json({ message: 'Produk berhasil dihapus.' });
});

app.get('/api/categories', verifyToken, async (c) => {
  const db = c.env.pos_kopi_db;
  const { results } = await db.prepare('SELECT * FROM categories ORDER BY id ASC').all();
  return c.json(results);
});

app.get('/api/addons', verifyToken, async (c) => {
  const db = c.env.pos_kopi_db;
  const { results } = await db.prepare('SELECT * FROM addons ORDER BY id ASC').all();
  return c.json(results);
});

app.post('/api/addons', verifyToken, verifyAdmin, async (c) => {
  const db = c.env.pos_kopi_db;
  const { name, price } = await c.req.json();
  if (!name) return c.json({ message: 'Nama add-on wajib diisi.' }, 400);
  const info = await db
    .prepare('INSERT INTO addons (name, price) VALUES (?, ?)')
    .bind(name.trim(), Number(price) || 0)
    .run();
  return c.json({ message: 'Add-on berhasil ditambahkan!', id: info.meta.last_row_id }, 201);
});

app.delete('/api/addons/:id', verifyToken, verifyAdmin, async (c) => {
  const db = c.env.pos_kopi_db;
  const id = c.req.param('id');
  await db.prepare('DELETE FROM addons WHERE id = ?').bind(id).run();
  return c.json({ message: 'Add-on berhasil dihapus.' });
});

// ================= CASHFLOWS =================
app.get('/api/cashflows', verifyToken, verifyAdmin, async (c) => {
  const db = c.env.pos_kopi_db;
  const { results } = await db
    .prepare(`
      SELECT cf.*, u.name AS user_name
      FROM cashflows cf
      LEFT JOIN users u ON cf.user_id = u.id
      ORDER BY cf.created_at DESC, cf.id DESC
      LIMIT 200
    `)
    .all();
  return c.json(results);
});

app.post('/api/cashflows', verifyToken, verifyAdmin, async (c) => {
  const db = c.env.pos_kopi_db;
  const user = c.get('user');
  try {
    const body = await c.req.json();
    const clientRef = body.client_ref || `CF-${Date.now()}`;
    const info = await db
      .prepare(`
        INSERT INTO cashflows (client_ref, user_id, type, category, amount, description, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .bind(
        clientRef,
        body.user_id ?? user?.id ?? null,
        body.type === 'in' ? 'in' : 'out',
        body.category || 'Operasional',
        Number(body.amount) || 0,
        body.description || '',
        body.created_at || new Date().toISOString()
      )
      .run();

    return c.json({ message: 'Catatan kas berhasil disimpan!', id: info.meta.last_row_id, client_ref: clientRef }, 201);
  } catch (err) {
    return c.json({ message: 'Gagal menyimpan catatan kas', error: err.message }, 500);
  }
});

// ================= TRANSACTIONS =================
app.post('/api/transactions', verifyToken, async (c) => {
  const db = c.env.pos_kopi_db;
  const user = c.get('user');
  try {
    const body = await c.req.json();
    const invoice = body.invoice_number || `INV-${Date.now()}`;
    const info = await db
      .prepare(`
        INSERT INTO transactions (invoice_number, user_id, total_price, pay_amount, change_amount, payment_method, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .bind(
        invoice,
        body.user_id ?? user?.id ?? null,
        Number(body.total_price) || 0,
        Number(body.pay_amount) || 0,
        Number(body.change_amount) || 0,
        body.payment_method || 'cash',
        body.created_at || new Date().toISOString()
      )
      .run();

    const txId = info.meta.last_row_id;
    const items = Array.isArray(body.items) ? body.items : [];
    for (const item of items) {
      await db
        .prepare(`
          INSERT INTO transaction_details (transaction_id, product_id, product_name, price, quantity, notes)
          VALUES (?, ?, ?, ?, ?, ?)
        `)
        .bind(
          txId,
          item.product_id ?? null,
          item.product_name ?? 'Produk',
          Number(item.price) || 0,
          Number(item.quantity) || 1,
          item.notes || ''
        )
        .run();
    }

    return c.json({ message: 'Transaksi berhasil disimpan!', id: txId, invoice_number: invoice }, 201);
  } catch (err) {
    return c.json({ message: 'Gagal menyimpan transaksi', error: err.message }, 500);
  }
});

app.get('/api/transactions', verifyToken, async (c) => {
  const db = c.env.pos_kopi_db;
  const { results } = await db
    .prepare(`
      SELECT t.*, u.name AS cashier_name
      FROM transactions t
      LEFT JOIN users u ON t.user_id = u.id
      ORDER BY t.id DESC
      LIMIT 200
    `)
    .all();
  return c.json(results);
});

app.get('/api/transactions/:id', verifyToken, async (c) => {
  const db = c.env.pos_kopi_db;
  const id = c.req.param('id');
  const { results } = await db
    .prepare(`
      SELECT td.*, COALESCE(p.name, td.product_name) AS product_name
      FROM transaction_details td
      LEFT JOIN products p ON td.product_id = p.id
      WHERE td.transaction_id = ?
    `)
    .bind(id)
    .all();
  return c.json(results);
});

// ================= SYNC OFFLINE-FIRST =================
app.post('/api/sync', async (c) => {
  const db = c.env.pos_kopi_db;
  try {
    const body = await c.req.json();
    const transactions = Array.isArray(body.transactions) ? body.transactions : [];
    const offlineProducts = Array.isArray(body.products) ? body.products : [];
    const offlineUsers = Array.isArray(body.users) ? body.users : [];
    const offlineCashflows = Array.isArray(body.cashflows) ? body.cashflows : [];

    const syncedInvoices = [];
    const syncedProductIds = [];
    const syncedUsernames = [];
    const syncedCashflowRefs = [];

    // 1. Sinkronkan akun staf baru
    for (const u of offlineUsers) {
      if (!u.username || !u.name) continue;
      const existUser = await db
        .prepare('SELECT id FROM users WHERE username = ? LIMIT 1')
        .bind(u.username.trim())
        .first();

      if (!existUser) {
        const hashed = await hashPassword(u.password || '123');
        await db
          .prepare('INSERT INTO users (name, username, password, role) VALUES (?, ?, ?, ?)')
          .bind(u.name.trim(), u.username.trim(), hashed, u.role || 'kasir')
          .run();
      }
      syncedUsernames.push(u.username.trim());
    }

    // 1A. Sinkronkan produk/add-on baru
    for (const prod of offlineProducts) {
      if (!prod.name) continue;
      if (prod.category_name === 'Add-on') {
        const exist = await db
          .prepare('SELECT id FROM addons WHERE name = ? LIMIT 1')
          .bind(prod.name.trim())
          .first();
        if (!exist) {
          await db
            .prepare('INSERT INTO addons (name, price) VALUES (?, ?)')
            .bind(prod.name.trim(), Number(prod.price) || 0)
            .run();
        }
      } else {
        const exist = await db
          .prepare('SELECT id FROM products WHERE name = ? LIMIT 1')
          .bind(prod.name.trim())
          .first();
        if (!exist) {
          let validCatId = null;
          if (prod.category_name) {
            const cat = await db
              .prepare('SELECT id FROM categories WHERE name = ? LIMIT 1')
              .bind(prod.category_name)
              .first();
            if (cat) validCatId = cat.id;
          }
          await db
            .prepare('INSERT INTO products (name, category_id, price, temp_option) VALUES (?, ?, ?, ?)')
            .bind(prod.name.trim(), validCatId ?? null, Number(prod.price) || 0, prod.temp_option || 'both')
            .run();
        }
      }
      if (prod.local_id !== undefined) syncedProductIds.push(prod.local_id);
    }

    // 1B. Sinkronkan catatan cashflow offline
    for (const cf of offlineCashflows) {
      if (!cf.client_ref) continue;
      const existCf = await db
        .prepare('SELECT id FROM cashflows WHERE client_ref = ? LIMIT 1')
        .bind(cf.client_ref)
        .first();

      if (!existCf) {
        await db
          .prepare(`
            INSERT INTO cashflows (client_ref, user_id, type, category, amount, description, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `)
          .bind(
            cf.client_ref,
            cf.user_id ?? null,
            cf.type === 'in' ? 'in' : 'out',
            cf.category || 'Operasional',
            Number(cf.amount) || 0,
            cf.description || '',
            cf.created_at || new Date().toISOString()
          )
          .run();
      }
      syncedCashflowRefs.push(cf.client_ref);
    }

    // 1C. Sinkronkan transaksi offline
    for (const tx of transactions) {
      if (!tx.invoice_number) continue;

      const existing = await db
        .prepare('SELECT id FROM transactions WHERE invoice_number = ? LIMIT 1')
        .bind(tx.invoice_number)
        .first();

      if (existing) {
        syncedInvoices.push(tx.invoice_number);
        continue;
      }

      let validUserId = null;
      if (tx.user_id) {
        const u = await db.prepare('SELECT id FROM users WHERE id = ? LIMIT 1').bind(tx.user_id).first();
        if (u) validUserId = u.id;
      }
      if (!validUserId) {
        const fallback = await db.prepare('SELECT id FROM users ORDER BY id ASC LIMIT 1').first();
        validUserId = fallback ? fallback.id : null;
      }

      const info = await db
        .prepare(`
          INSERT INTO transactions (invoice_number, user_id, total_price, pay_amount, change_amount, payment_method, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `)
        .bind(
          tx.invoice_number,
          validUserId ?? null,
          Number(tx.total_price) || 0,
          Number(tx.pay_amount) || 0,
          Number(tx.change_amount) || 0,
          tx.payment_method || 'cash',
          tx.created_at || new Date().toISOString()
        )
        .run();

      const txId = info.meta.last_row_id;
      const items = Array.isArray(tx.items) ? tx.items : [];
      for (const item of items) {
        let validProdId = null;
        if (item.product_id) {
          const p = await db.prepare('SELECT id FROM products WHERE id = ? LIMIT 1').bind(item.product_id).first();
          if (p) validProdId = p.id;
        }
        if (!validProdId && item.product_name) {
          const pByName = await db
            .prepare('SELECT id FROM products WHERE name = ? LIMIT 1')
            .bind(item.product_name)
            .first();
          if (pByName) validProdId = pByName.id;
        }

        await db
          .prepare(`
            INSERT INTO transaction_details (transaction_id, product_id, product_name, price, quantity, notes)
            VALUES (?, ?, ?, ?, ?, ?)
          `)
          .bind(
            txId,
            validProdId ?? null,
            item.product_name ?? 'Produk',
            Number(item.price) || 0,
            Number(item.quantity) || 1,
            item.notes || ''
          )
          .run();
      }

      syncedInvoices.push(tx.invoice_number);
    }

    // 2. Tarik data terbaru dari D1 ke tablet
    const { results: categories } = await db.prepare('SELECT * FROM categories ORDER BY id ASC').all();
    const { results: products } = await db
      .prepare(`
        SELECT p.*, c.name AS category_name
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        ORDER BY p.id DESC
      `)
      .all();

    const { results: addons } = await db.prepare('SELECT * FROM addons ORDER BY id ASC').all();
    const formattedAddons = addons.map((a) => ({
      id: a.id,
      name: a.name,
      category_id: null,
      category_name: 'Add-on',
      price: a.price,
      temp_option: 'none',
    }));

    const { results: users } = await db
      .prepare('SELECT id, name, username, role FROM users ORDER BY id ASC')
      .all();

    const { results: cashflows } = await db
      .prepare(`
        SELECT cf.*, u.name AS user_name
        FROM cashflows cf
        LEFT JOIN users u ON cf.user_id = u.id
        ORDER BY cf.created_at DESC, cf.id DESC
        LIMIT 200
      `)
      .all();

    const { results: rawTransactions } = await db
      .prepare(`
        SELECT t.*, u.name AS cashier_name
        FROM transactions t
        LEFT JOIN users u ON t.user_id = u.id
        ORDER BY t.id DESC
        LIMIT 200
      `)
      .all();

    const formattedTransactions = [];
    for (const t of rawTransactions) {
      const { results: details } = await db
        .prepare(`
          SELECT td.*, COALESCE(p.name, td.product_name) AS product_name
          FROM transaction_details td
          LEFT JOIN products p ON td.product_id = p.id
          WHERE td.transaction_id = ?
        `)
        .bind(t.id)
        .all();

      formattedTransactions.push({
        server_id: t.id,
        invoice_number: t.invoice_number,
        user_id: t.user_id,
        cashier_name: t.cashier_name || 'Kasir',
        total_price: Number(t.total_price),
        pay_amount: Number(t.pay_amount),
        change_amount: Number(t.change_amount),
        payment_method: t.payment_method,
        created_at: t.created_at,
        items: details.map((d) => ({
          product_id: d.product_id,
          product_name: d.product_name || 'Produk',
          price: Number(d.price),
          quantity: Number(d.quantity),
          notes: d.notes || '',
        })),
        is_synced: 1,
      });
    }

    return c.json({
      message: 'Sinkronisasi D1 selesai',
      syncedInvoices,
      syncedProductIds,
      syncedUsernames,
      syncedCashflowRefs,
      categories,
      products: [...products, ...formattedAddons],
      users,
      cashflows,
      transactions: formattedTransactions,
    });
  } catch (err) {
    return c.json({ message: 'Gagal sinkronisasi D1', error: err.message }, 500);
  }
});

export default app;