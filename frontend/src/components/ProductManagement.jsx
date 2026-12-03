import { useState, useEffect } from 'react';
import axios from 'axios';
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
  const [stock, setStock] = useState('');

  // Form Addon
  const [addonName, setAddonName] = useState('');
  const [addonPrice, setAddonPrice] = useState('');

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const token = localStorage.getItem('pos_token');

  const fetchData = async () => {
  try {
    const [prodRes, catRes, addonRes] = await Promise.all([
      axios.get('/api/products', { headers: { Authorization: `Bearer ${token}` } })
        .catch(err => { console.error('Error Products API:', err); return { data: [] }; }),
      axios.get('/api/categories', { headers: { Authorization: `Bearer ${token}` } })
        .catch(err => { console.error('Error Categories API:', err); return { data: [] }; }),
      axios.get('/api/addons', { headers: { Authorization: `Bearer ${token}` } })
        .catch(err => { console.error('Error Addons API:', err); return { data: [] }; }),
    ]);

    const rawProducts = Array.isArray(prodRes.data) ? prodRes.data : prodRes.data?.products || [];
    const rawCategories = Array.isArray(catRes.data) ? catRes.data : prodRes.data?.categories || [];
    const rawAddons = Array.isArray(addonRes.data) ? addonRes.data : [];

    setProducts(rawProducts);
    setCategories(rawCategories);
    setAddons(rawAddons);

    if (rawCategories.length > 0 && !categoryId) {
      setCategoryId(rawCategories[0].id);
    }
  } catch (err) {
    console.error('Gagal memuat data admin:', err);
    setMsg({ type: 'error', text: 'Gagal mengambil data dari database server.' });
  }
};

  useEffect(() => {
    fetchData();
  }, []);

  // Tambah Produk Baru
  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!name || !price || !stock || !categoryId) {
      setMsg({ type: 'error', text: 'Semua field produk wajib diisi!' });
      return;
    }

    setLoading(true);
    setMsg({ type: '', text: '' });

    try {
      await axios.post(
        '/api/products',
        {
          name,
          category_id: Number(categoryId),
          temp_option: tempOption,
          price: Number(price),
          stock: Number(stock),
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      setMsg({ type: 'success', text: 'Produk berhasil ditambahkan!' });
      setName('');
      setPrice('');
      setStock('');
      fetchData();
    } catch (err) {
      setMsg({
        type: 'error',
        text: err.response?.data?.message || 'Gagal menambahkan produk.',
      });
    } finally {
      setLoading(false);
    }
  };

  // Hapus Produk
  const handleDeleteProduct = async (id) => {
    if (!confirm('Yakin ingin menghapus produk ini?')) return;
    try {
      await axios.delete(`/api/products/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setMsg({ type: 'success', text: 'Produk berhasil dihapus!' });
      fetchData();
    } catch (err) {
      setMsg({ type: 'error', text: 'Gagal menghapus produk.' });
    }
  };

  // Tambah Addon Baru
  const handleAddAddon = async (e) => {
    e.preventDefault();
    if (!addonName || !addonPrice) {
      setMsg({ type: 'error', text: 'Nama dan harga add-on wajib diisi!' });
      return;
    }

    setLoading(true);
    setMsg({ type: '', text: '' });

    try {
      await axios.post(
        '/api/addons',
        { name: addonName, price: Number(addonPrice) },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      setMsg({ type: 'success', text: 'Add-on berhasil ditambahkan!' });
      setAddonName('');
      setAddonPrice('');
      fetchData();
    } catch (err) {
      setMsg({
        type: 'error',
        text: err.response?.data?.message || 'Gagal menambahkan add-on.',
      });
    } finally {
      setLoading(false);
    }
  };

  // Hapus Addon
  const handleDeleteAddon = async (id) => {
    if (!confirm('Yakin ingin menghapus add-on ini?')) return;
    try {
      await axios.delete(`/api/addons/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setMsg({ type: 'success', text: 'Add-on berhasil dihapus!' });
      fetchData();
    } catch (err) {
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

            <div>
              <label className="block text-xs font-bold text-stone-600 uppercase mb-1">
                Stok Awal
              </label>
              <input
                type="number"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                placeholder="50"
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
                  <th className="p-3">Stok</th>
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
                    <td className="p-3 font-semibold text-stone-700">{p.stock}</td>
                    <td className="p-3 text-center">
                      <button
                        onClick={() => handleDeleteProduct(p.id)}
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
                    <td colSpan="6" className="text-center p-8 text-stone-400">
                      Belum ada data menu produk di database.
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
                        onClick={() => handleDeleteAddon(a.id)}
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
                      Belum ada data add-on di database.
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