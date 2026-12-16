import axios from 'axios';
import { db } from './localDb';

let isSyncing = false;

export async function getUnsyncedCount() {
  try {
    const txCount = await db.transactions.where('is_synced').equals(0).count();
    const prodCount = await db.products.where('is_synced').equals(0).count();
    const userCount = await db.users.where('is_synced').equals(0).count();
    const cfCount = await db.cashflows.where('is_synced').equals(0).count();
    return txCount + prodCount + userCount + cfCount;
  } catch (err) {
    console.error('Gagal menghitung antrean sync:', err);
    return 0;
  }
}

export async function runAutoSync() {
  const baseURL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

  if (isSyncing || !navigator.onLine || !baseURL) {
    return { synced: false, reason: 'offline_or_busy' };
  }

  isSyncing = true;

  try {
    const unsyncedTransactions = await db.transactions
      .where('is_synced')
      .equals(0)
      .toArray();

    const rawUnsyncedProducts = await db.products
      .where('is_synced')
      .equals(0)
      .toArray();

    const unsyncedProducts = rawUnsyncedProducts.map((p) => ({
      ...p,
      local_id: p.id,
    }));

    const unsyncedUsers = await db.users
      .where('is_synced')
      .equals(0)
      .toArray();

    const unsyncedCashflows = await db.cashflows
      .where('is_synced')
      .equals(0)
      .toArray();

    const response = await axios.post(`${baseURL}/api/sync`, {
      transactions: unsyncedTransactions,
      products: unsyncedProducts,
      users: unsyncedUsers,
      cashflows: unsyncedCashflows,
    });

    const {
      syncedInvoices = [],
      syncedCashflowRefs = [],
      products,
      categories,
      users,
      cashflows: serverCashflows = [],
      transactions: serverTransactions = [],
    } = response.data || {};

    if (syncedInvoices.length > 0) {
      await db.transactions
        .where('invoice_number')
        .anyOf(syncedInvoices)
        .modify({ is_synced: 1 });
    }

    if (syncedCashflowRefs.length > 0) {
      await db.cashflows
        .where('client_ref')
        .anyOf(syncedCashflowRefs)
        .modify({ is_synced: 1 });
    }

    if (Array.isArray(categories) && categories.length > 0) {
      await db.categories.clear();
      await db.categories.bulkAdd(
        categories.map((c) => ({
          server_id: c.id,
          name: c.name,
        }))
      );
    }

    if (Array.isArray(products) && products.length > 0) {
      await db.products.clear();
      await db.products.bulkAdd(
        products.map((p) => ({
          server_id: p.id,
          name: p.name,
          category_id: p.category_id,
          category_name: p.category_name || '',
          price: Number(p.price),
          temp_option: p.temp_option || 'both',
          is_synced: 1,
        }))
      );
    }

    if (Array.isArray(users) && users.length > 0) {
      for (const u of users) {
        const existing = await db.users.where('username').equals(u.username).first();
        if (existing) {
          await db.users.update(existing.id, {
            server_id: u.id,
            name: u.name,
            role: u.role,
            is_synced: 1,
          });
        } else {
          await db.users.add({
            server_id: u.id,
            name: u.name,
            username: u.username,
            password: u.password || '123',
            role: u.role,
            is_synced: 1,
          });
        }
      }
    }

    if (Array.isArray(serverCashflows) && serverCashflows.length > 0) {
      for (const scf of serverCashflows) {
        if (!scf.client_ref) continue;
        const existingCf = await db.cashflows
          .where('client_ref')
          .equals(scf.client_ref)
          .first();

        if (existingCf) {
          await db.cashflows.update(existingCf.local_id, {
            server_id: scf.id,
            is_synced: 1,
          });
        } else {
          await db.cashflows.add({
            server_id: scf.id,
            client_ref: scf.client_ref,
            user_id: scf.user_id,
            user_name: scf.user_name || 'Admin',
            type: scf.type || 'out',
            category: scf.category || 'Operasional',
            amount: Number(scf.amount) || 0,
            description: scf.description || '',
            created_at: scf.created_at,
            is_synced: 1,
          });
        }
      }
    }

    if (Array.isArray(serverTransactions) && serverTransactions.length > 0) {
      for (const stx of serverTransactions) {
        if (!stx.invoice_number) continue;
        const existingTx = await db.transactions
          .where('invoice_number')
          .equals(stx.invoice_number)
          .first();

        if (existingTx) {
          await db.transactions.update(existingTx.local_id, {
            server_id: stx.server_id,
            is_synced: 1,
          });
        } else {
          await db.transactions.add({
            server_id: stx.server_id,
            invoice_number: stx.invoice_number,
            user_id: stx.user_id,
            cashier_name: stx.cashier_name || 'Kasir',
            total_price: Number(stx.total_price) || 0,
            pay_amount: Number(stx.pay_amount) || 0,
            change_amount: Number(stx.change_amount) || 0,
            payment_method: stx.payment_method || 'cash',
            created_at: stx.created_at,
            items: stx.items || [],
            is_synced: 1,
          });
        }
      }
    }

    window.dispatchEvent(new Event('pos-data-synced'));
    return { synced: true };
  } catch (error) {
    console.error(
      'Gagal sinkronisasi ke server:',
      error.response?.data || error.message
    );
    return { synced: false, error: error.message };
  } finally {
    isSyncing = false;
  }
}