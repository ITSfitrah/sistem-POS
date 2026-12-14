import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { db } from '../db/localDb';
import { runAutoSync } from '../db/syncService';
import { Plus, Trash2, Coffee, Tag, AlertCircle, CheckCircle2 } from 'lucide-react';

export default function ProductManagement() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [addons, setAddons] = useState([]);

  // Form Product
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [tempOption, setTempOption] = useState('both');
  const [price, setPrice] = useState('');

  // Form Addon
  const [addonName, setAddonName] = useState('');
  const [addonPrice, setAddonPrice] = useState('');

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const loadLocalData = useCallback(async () => {
    try {
      const [allProducts, allCategories] = await Promise.all([
        db.products.toArray(),
        db.categories.toArray(),
      ]);

      const mainProducts = allProducts.filter(
        (p) => (p.category_name || '').toLowerCase() !== 'add-on'
      );
      const addonItems = allProducts.filter(
        (p) => (p.category_name || '').toLowerCase() === 'add-on'
      );
      const mainCategories = allCategories.filter(
        (c) => (c.name || '').toLowerCase() !== 'add-on'
      );

      setProducts(mainProducts);
      setCategories(mainCategories);
      setAddons(addonItems);

      if (mainCategories.length > 0) {
        setCategoryId((prev) => prev || String(mainCategories[0].id));
      }
    } catch (err) {
      console.error('Gagal memuat data lokal admin:', err);
      setMsg({ type: 'error', text: 'Gagal mengambil data dari database lokal.' });
    }
  }, []);

  useEffect(() => {
    loadLocalData();

    window.addEventListener('pos-data-synced', loadLocalData);
    window.addEventListener('pos-local-updated', loadLocalData);

    return () => {
      window.removeEventListener('pos-data-synced', loadLocalData);
      window.removeEventListener('pos-local-updated', loadLocalData);
    };
  }, [loadLocalData]);

  // Tambah Produk Baru
  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!name.trim() || !price || !categoryId) {
      setMsg({ type: 'error', text: 'Nama menu, kategori, dan harga wajib diisi!' });
      return;
    }

    setLoading(true);
    setMsg({ type: '', text: '' });

    const selectedCat = categories.find((c) => String(c.id) === String(categoryId));
    const cleanName = name.trim();
    const numericPrice = Number(price);

    try {
      let syncedToServer = false;

      if (navigator.onLine && import.meta.env.VITE_API_URL) {
        try {
          await axios.post('/api/products', {
            name: cleanName,
            category_id: selectedCat?.server_id || Number(categoryId),
            temp_option: tempOption,
            price: numericPrice,
          });
          await runAutoSync();
          syncedToServer = true;
        } catch (apiErr) {
          console.warn('Server belum terjangkau, menyimpan menu ke lokal:', apiErr.message);
        }
      }

      if (!syncedToServer) {
        await db.products.add({
          server_id: null,
          name: cleanName,
          category_id: Number(categoryId),
          category_name: selectedCat?.name || 'Umum',
          price: numericPrice,
          temp_option: tempOption,
          is_synced: 0,
        });
        window.dispatchEvent(new Event('pos-local-updated'));
      }

      setMsg({
        type: 'success',
        text: syncedToServer
          ? 'Produk berhasil ditambahkan & tersinkron!'
          : 'Produk tersimpan secara offline!',
      });
      setName('');
      setPrice('');
    } catch (err) {
      setMsg({
        type: 'error',
        text: err.message || 'Gagal menambahkan produk.',
      });
    } finally {
      setLoading(false);
    }
  };

  // Hapus Produk
  const handleDeleteProduct = async (product) => {
    if (!confirm('Yakin ingin menghapus produk ini?')) return;
    try {
      await db.products.delete(product.id);
      window.dispatchEvent(new Event('pos-local-updated'));

      if (navigator.onLine && import.meta.env.VITE_API_URL && product.server_id) {
        axios.delete(`/api/products/${product.server_id}`).catch(() => {});
      }

      setMsg({ type: 'success', text: 'Produk berhasil dihapus!' });
    } catch {
      setMsg({ type: 'error', text: 'Gagal menghapus produk.' });
    }
  };

  // Tambah Addon Baru
  const handleAddAddon = async (e) => {
    e.preventDefault();
    if (!addonName.trim() || !addonPrice) {
      setMsg({ type: 'error', text: 'Nama dan harga add-on wajib diisi!' });
      return;
    }

    setLoading(true);
    setMsg({ type: '', text: '' });

    const cleanAddonName = addonName.trim();
    const numericAddonPrice = Number(addonPrice);

    try {
      let syncedToServer = false;

      if (navigator.onLine && import.meta.env.VITE_API_URL) {
        try {
          await axios.post('/api/addons', {
            name: cleanAddonName,
            price: numericAddonPrice,
          });
          await runAutoSync();
          syncedToServer = true;
        } catch (apiErr) {
          console.warn('Server belum terjangkau, menyimpan add-on ke lokal:', apiErr.message);
        }
      }

      if (!syncedToServer) {
        let addonCat = await db.categories
          .filter((c) => (c.name || '').toLowerCase() === 'add-on')
          .first();

        if (!addonCat) {
          const newCatId = await db.categories.add({ server_id: null, name: 'Add-on' });
          addonCat = { id: newCatId, name: 'Add-on' };
        }

        await db.products.add({
          server_id: null,
          name: cleanAddonName,
          category_id: addonCat.id,
          category_name: 'Add-on',
          price: numericAddonPrice,
          temp_option: 'none',
          is_synced: 0,
        });
        window.dispatchEvent(new Event('pos-local-updated'));
      }

      setMsg({
        type: 'success',
        text: syncedToServer
          ? 'Add-on berhasil ditambahkan & tersinkron!'
          : 'Add-on tersimpan secara offline!',
      });
      setAddonName('');
      setAddonPrice('');
    } catch (err) {
      setMsg({
        type: 'error',
        text: err.message || 'Gagal menambahkan add-on.',
      });
    } finally {
      setLoading(false);
    }
  };

  // Hapus Addon
  const handleDeleteAddon = async (addon) => {
    if (!confirm('Yakin ingin menghapus add-on ini?')) return;
    try {
      await db.products.delete(addon.id);
      window.dispatchEvent(new Event('pos-local-updated'));

      if (navigator.onLine && import.meta.env.VITE_API_URL && addon.server_id) {
        axios.delete(`/api/addons/${addon.server_id}`).catch(() => {});
      }

      setMsg({ type: 'success', text: 'Add-on berhasil dihapus!' });
    } catch {
      setMsg({ type: 'error', text: 'Gagal menghapus add-on.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Pesan Alert */}
      {msg.text && (
        <div
          className={`p-4 rounded-xl font-bold text-sm flex items-center gap-2 ${
            msg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-800 border border-red-200'
          }`}
        >
          {msg.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form Tambah Produk */}
        <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm h-fit">
          <h2 className="text-lg font-bold text-stone-800 mb-4 flex items-center gap-2 border-b border-stone-200 pb-3">
            <Plus size={20} className="text-amber-800" />
            Tambah Menu Baru
          </h2>

          <form onSubmit={handleAddProduct} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-stone-600 uppercase mb-1">
                Nama Menu
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Es Kopi Gula Aren"
                className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-600 uppercase mb-1">
                Kategori Menu
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-700 focus:outline-none bg-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-600 uppercase mb-1">
                Ketersediaan Opsi Suhu
              </label>
              <select
                value={tempOption}
                onChange={(e) => setTempOption(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-700 focus:outline-none bg-white"
              >
                <option value="both">Ice & Hot (Dingin & Panas)</option>
                <option value="ice_only">Hanya Ice (Dingin)</option>
                <option value="hot_only">Hanya Hot (Panas)</option>
                <option value="none">Tidak Ada (Makanan/Snack)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-600 uppercase mb-1">
                Harga Dasar (Rp)
              </label>
              <input
                type="number"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="22000"
                className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-700 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-amber-800 hover:bg-amber-900 text-white font-bold py-3 rounded-xl transition shadow-md cursor-pointer disabled:opacity-50"
            >
              Simpan Menu Baru
            </button>
          </form>
        </div>

        {/* Tabel Daftar Produk */}
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-stone-200 shadow-sm">
          <h2 className="text-lg font-bold text-stone-800 mb-4 flex items-center gap-2 border-b border-stone-200 pb-3">
            <Coffee size={20} className="text-amber-800" />
            Daftar Menu Kopi & Makanan
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-stone-100 text-stone-700 font-bold uppercase text-[11px] border-b border-stone-200">
                <tr>
                  <th className="p-3">Nama Menu</th>
                  <th className="p-3">Kategori</th>
                  <th className="p-3">Opsi Suhu</th>
                  <th className="p-3">Harga</th>
                  <th className="p-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-stone-50">
                    <td className="p-3 font-bold text-stone-800">{p.name}</td>
                    <td className="p-3 text-stone-600">{p.category_name || '-'}</td>
                    <td className="p-3 text-stone-600 capitalize">
                      {p.temp_option === 'both'
                        ? 'Ice / Hot'
                        : p.temp_option === 'ice_only'
                        ? 'Ice Only'
                        : p.temp_option === 'hot_only'
                        ? 'Hot Only'
                        : 'None'}
                    </td>
                    <td className="p-3 font-bold text-amber-900">
                      Rp {Number(p.price).toLocaleString('id-ID')}
                    </td>
                    <td className="p-3 text-center">
                      <button
                        onClick={() => handleDeleteProduct(p)}
                        className="p-1.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg transition cursor-pointer"
                        title="Hapus Menu"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}

                {products.length === 0 && (
                  <tr>
                    <td colSpan="5" className="text-center p-8 text-stone-400">
                      Belum ada data menu produk.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Bagian Kelola Add-ons */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form Tambah Add-on */}
        <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm h-fit">
          <h2 className="text-lg font-bold text-stone-800 mb-4 flex items-center gap-2 border-b border-stone-200 pb-3">
            <Plus size={20} className="text-amber-800" />
            Tambah Add-on (Top-Up)
          </h2>

          <form onSubmit={handleAddAddon} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-stone-600 uppercase mb-1">
                Nama Add-on
              </label>
              <input
                type="text"
                value={addonName}
                onChange={(e) => setAddonName(e.target.value)}
                placeholder="Contoh: Extra Espresso Shot"
                className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-600 uppercase mb-1">
                Harga Tambahan (Rp)
              </label>
              <input
                type="number"
                value={addonPrice}
                onChange={(e) => setAddonPrice(e.target.value)}
                placeholder="5000"
                className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-700 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-amber-800 hover:bg-amber-900 text-white font-bold py-3 rounded-xl transition shadow-md cursor-pointer disabled:opacity-50"
            >
              Simpan Add-on Baru
            </button>
          </form>
        </div>

        {/* Tabel Daftar Add-ons */}
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-stone-200 shadow-sm">
          <h2 className="text-lg font-bold text-stone-800 mb-4 flex items-center gap-2 border-b border-stone-200 pb-3">
            <Tag size={20} className="text-amber-800" />
            Daftar Pilihan Add-ons
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-stone-100 text-stone-700 font-bold uppercase text-[11px] border-b border-stone-200">
                <tr>
                  <th className="p-3">Nama Add-on</th>
                  <th className="p-3">Harga Tambahan</th>
                  <th className="p-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {addons.map((a) => (
                  <tr key={a.id} className="hover:bg-stone-50">
                    <td className="p-3 font-bold text-stone-800">{a.name}</td>
                    <td className="p-3 font-bold text-amber-900">
                      +Rp {Number(a.price).toLocaleString('id-ID')}
                    </td>
                    <td className="p-3 text-center">
                      <button
                        onClick={() => handleDeleteAddon(a)}
                        className="p-1.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg transition cursor-pointer"
                        title="Hapus Add-on"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}

                {addons.length === 0 && (
                  <tr>
                    <td colSpan="3" className="text-center p-8 text-stone-400">
                      Belum ada data add-on.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}