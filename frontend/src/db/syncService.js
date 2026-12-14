import axios from 'axios';
import { db } from './localDb';

let isSyncing = false;

export async function getUnsyncedCount() {
  return await db.transactions.where('is_synced').equals(0).count();
}

export async function runAutoSync() {
  if (isSyncing || !navigator.onLine || !import.meta.env.VITE_API_URL) {
    return { synced: false, reason: 'offline_or_busy' };
  }

  isSyncing = true;

  try {
    // 1. Ambil semua transaksi lokal yang belum terkirim ke server
    const unsyncedTransactions = await db.transactions
      .where('is_synced')
      .equals(0)
      .toArray();

    // 2. Kirim transaksi offline & tarik data master terbaru dalam 1 request
    const response = await axios.post('/api/sync', {
      transactions: unsyncedTransactions,
    });

    const { syncedInvoices = [], products, categories, users } = response.data || {};

    // 3. Tandai transaksi yang sudah masuk ke MySQL menjadi is_synced = 1
    if (syncedInvoices.length > 0) {
      await db.transactions
        .where('invoice_number')
        .anyOf(syncedInvoices)
        .modify({ is_synced: 1 });
    }

    // 4. Perbarui data master lokal jika server mengirimkan pembaruan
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

    // Beri tahu seluruh komponen UI bahwa data lokal baru saja diperbarui
    window.dispatchEvent(new Event('pos-data-synced'));
    return { synced: true };
  } catch (error) {
    // Jika server belum aktif/tidak terjangkau, data tetap aman di lokal (is_synced: 0)
    console.warn('Auto-sync ditunda (server belum terjangkau):', error.message);
    return { synced: false, error: error.message };
  } finally {
    isSyncing = false;
  }
}