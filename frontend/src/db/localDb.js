import Dexie from 'dexie';

export const db = new Dexie('PosKopiStudioDB');

// Definisi skema tabel lokal (IndexedDB)
db.version(1).stores({
  users: '++id, server_id, &username, role, is_synced',
  categories: '++id, server_id, name',
  products: '++id, server_id, name, category_id, price, temp_option',
  transactions: '++local_id, &invoice_number, user_id, created_at, is_synced'
});

// Isi data awal otomatis jika database di tablet masih kosong (first install offline)
export async function initLocalDb() {
  try {
    const userCount = await db.users.count();
    if (userCount === 0) {
      await db.users.add({
        server_id: null,
        name: 'Administrator',
        username: 'admin',
        password: '123', // PIN/password default saat pertama kali buka offline
        role: 'admin',
        is_synced: 0
      });
    }

    const catCount = await db.categories.count();
    if (catCount === 0) {
      const coffeeId = await db.categories.add({ server_id: null, name: 'Coffee' });
      const nonCoffeeId = await db.categories.add({ server_id: null, name: 'Non-Coffee' });
      await db.categories.add({ server_id: null, name: 'Add-on' });

      const prodCount = await db.products.count();
      if (prodCount === 0) {
        await db.products.bulkAdd([
          {
            server_id: null,
            name: 'Kopi Susu Gula Aren',
            category_id: coffeeId,
            category_name: 'Coffee',
            price: 18000,
            temp_option: 'both'
          },
          {
            server_id: null,
            name: 'Americano',
            category_id: coffeeId,
            category_name: 'Coffee',
            price: 15000,
            temp_option: 'both'
          },
          {
            server_id: null,
            name: 'Matcha Latte',
            category_id: nonCoffeeId,
            category_name: 'Non-Coffee',
            price: 20000,
            temp_option: 'both'
          }
        ]);
      }
    }
  } catch (error) {
    console.error('Gagal inisialisasi database lokal:', error);
  }
}