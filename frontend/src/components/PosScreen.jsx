import { useState, useEffect } from 'react';
import axios from 'axios';
import {
  ShoppingCart,
  Plus,
  Minus,
  CheckCircle2,
  CreditCard,
  Banknote,
  X,
  SlidersHorizontal,
} from 'lucide-react';

export default function PosScreen() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [addons, setAddons] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [cart, setCart] = useState([]);
  const [payAmount, setPayAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // State Modal Opsi Pesanan & Add-ons
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [tempType, setTempType] = useState('Ice');
  const [sugarLevel, setSugarLevel] = useState('Normal Sugar');
  const [selectedAddons, setSelectedAddons] = useState([]);
  const [customNote, setCustomNote] = useState('');

  const token = localStorage.getItem('pos_token');

  const fetchData = async () => {
  try {
    const [prodRes, catRes, addonRes] = await Promise.all([
      axios.get('/api/products', {
        headers: { Authorization: `Bearer ${token}` },
      }),
      axios.get('/api/categories', {
        headers: { Authorization: `Bearer ${token}` },
      }),
      axios.get('/api/addons', {
        headers: { Authorization: `Bearer ${token}` },
      }),
    ]);

    // Handling fleksibel untuk respon Array murni maupun Objek
    const rawProducts = Array.isArray(prodRes.data)
      ? prodRes.data
      : prodRes.data?.products || [];
    const rawCategories = Array.isArray(catRes.data)
      ? catRes.data
      : prodRes.data?.categories || [];

    setProducts(rawProducts);
    setCategories(rawCategories);
    setAddons(Array.isArray(addonRes.data) ? addonRes.data : []);
  } catch (err) {
    console.error('Gagal mengambil data POS:', err);
  }
};

  useEffect(() => {
    fetchData();
  }, []);

  // Buka Modal & Reset Pilihan
  const handleProductClick = (product) => {
    if (product.stock <= 0) return;
    setSelectedProduct(product);

    if (product.temp_option === 'hot_only') setTempType('Hot');
    else if (product.temp_option === 'ice_only') setTempType('Ice');
    else setTempType('Ice');

    setSugarLevel('Normal Sugar');
    setSelectedAddons([]);
    setCustomNote('');
  };

  // Toggle Checkbox Add-on
  const handleToggleAddon = (addon) => {
    setSelectedAddons((prev) =>
      prev.some((a) => a.id === addon.id)
        ? prev.filter((a) => a.id !== addon.id)
        : [...prev, addon]
    );
  };

  // Hitung Total Unit Price (Harga Dasar + Tambahan Add-on)
  const addonTotal = selectedAddons.reduce((sum, a) => sum + Number(a.price), 0);
  const currentUnitPrice = selectedProduct
    ? Number(selectedProduct.price) + addonTotal
    : 0;

  // Konfirmasi Masukkan ke Keranjang
  const confirmAddToCart = () => {
    if (!selectedProduct) return;

    const notesArray = [];

    // Opsi Suhu & Sugar jika BUKAN Makanan ('none')
    if (selectedProduct.temp_option !== 'none') {
      notesArray.push(tempType);
      notesArray.push(sugarLevel);
    }

    // Tambahkan Add-ons ke Catatan
    if (selectedAddons.length > 0) {
      selectedAddons.forEach((a) => {
        notesArray.push(`+${a.name}`);
      });
    }

    if (customNote.trim()) {
      notesArray.push(customNote.trim());
    }

    const notesString = notesArray.join(', ');
    const cartKey = `${selectedProduct.id}-${notesString}`;

    setCart((prevCart) => {
      const existing = prevCart.find((item) => item.cartKey === cartKey);
      if (existing) {
        if (existing.quantity >= selectedProduct.stock) return prevCart;
        return prevCart.map((item) =>
          item.cartKey === cartKey ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [
        ...prevCart,
        {
          ...selectedProduct,
          price: currentUnitPrice, // Gunakan harga total termasuk add-on
          cartKey,
          notes: notesString,
          quantity: 1,
        },
      ];
    });

    setSelectedProduct(null);
  };

  const updateQuantity = (cartKey, delta) => {
    setCart((prevCart) =>
      prevCart
        .map((item) => {
          if (item.cartKey === cartKey) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean)
    );
  };

  const totalPrice = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const changeAmount = payAmount ? Math.max(0, Number(payAmount) - totalPrice) : 0;

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (Number(payAmount) < totalPrice) {
      setErrorMsg('Nominal pembayaran masih kurang!');
      return;
    }

    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    try {
      await axios.post(
  '/api/transactions',
  {
    cart,
    total_price: totalPrice,
    pay_amount: Number(payAmount),
    change_amount: changeAmount,
    payment_method: paymentMethod,
  },
  { headers: { Authorization: `Bearer ${token}` } }
);

      setSuccessMsg('Transaksi Berhasil!');
      setCart([]);
      setPayAmount('');
      fetchData(); // Refresh stok & data
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Transaksi gagal diproses.');
    } finally {
      setLoading(false);
    }
  };

  const filteredProducts =
    selectedCategory === 'all'
      ? products
      : products.filter((p) => p.category_id === Number(selectedCategory));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Katalog Produk Grid */}
      <div className="lg:col-span-2 space-y-4">
        {/* Filter Kategori */}
        <div className="flex gap-2 overflow-x-auto pb-2">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-amber-800 text-white shadow-sm'
                : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50'
            }`}
          >
            Semua Menu
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedCategory(c.id)}
              className={`px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition cursor-pointer ${
                selectedCategory === c.id
                  ? 'bg-amber-800 text-white shadow-sm'
                  : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        {/* Product Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {filteredProducts.map((p) => (
            <div
              key={p.id}
              onClick={() => handleProductClick(p)}
              className={`bg-white p-4 rounded-2xl border border-stone-200 shadow-sm hover:shadow-md transition cursor-pointer flex flex-col justify-between ${
                p.stock <= 0 ? 'opacity-50 cursor-not-allowed' : ''
              }`}
            >
              <div>
                <span className="text-[10px] font-bold uppercase text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                  {p.category_name || 'Umum'}
                </span>
                <h3 className="font-bold text-stone-800 mt-2 line-clamp-1">{p.name}</h3>
                <p className="text-amber-900 font-extrabold text-sm mt-1">
                  Rp {Number(p.price).toLocaleString('id-ID')}
                </p>
              </div>

              <div className="mt-4 flex justify-between items-center text-xs text-stone-500 border-t border-stone-100 pt-2">
                <span>Stok: {p.stock}</span>
                <span className="font-bold text-amber-800 flex items-center gap-1">
                  <SlidersHorizontal size={12} /> Opsi & Add-on
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Keranjang Belanja */}
      <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm flex flex-col justify-between h-fit">
        <div>
          <h2 className="text-lg font-bold text-stone-800 mb-4 flex items-center gap-2 border-b border-stone-200 pb-3">
            <ShoppingCart size={20} className="text-amber-800" />
            Pesanan Kasir
          </h2>

          {successMsg && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-sm font-semibold flex items-center gap-2">
              <CheckCircle2 size={18} />
              {successMsg}
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm font-semibold">
              {errorMsg}
            </div>
          )}

          {/* List Item Keranjang */}
          <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
            {cart.map((item) => (
              <div
                key={item.cartKey}
                className="flex items-center justify-between p-3 bg-stone-50 rounded-xl border border-stone-200"
              >
                <div className="flex-1 pr-2">
                  <h4 className="font-bold text-stone-800 text-sm line-clamp-1">{item.name}</h4>
                  {item.notes && (
                    <p className="text-[11px] font-medium text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md inline-block my-1 border border-amber-200">
                      {item.notes}
                    </p>
                  )}
                  <p className="text-xs text-stone-500">
                    Rp {Number(item.price).toLocaleString('id-ID')} x {item.quantity}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateQuantity(item.cartKey, -1)}
                    className="p-1 bg-white border border-stone-300 rounded-lg text-stone-600 hover:bg-stone-100 cursor-pointer"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="text-sm font-bold w-4 text-center">{item.quantity}</span>
                  <button
                    onClick={() => updateQuantity(item.cartKey, 1)}
                    className="p-1 bg-white border border-stone-300 rounded-lg text-stone-600 hover:bg-stone-100 cursor-pointer"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>
            ))}

            {cart.length === 0 && (
              <p className="text-center text-stone-400 text-sm py-8">
                Keranjang masih kosong. Klik menu untuk menambah.
              </p>
            )}
          </div>
        </div>

        {/* Ringkasan Pembayaran */}
        <div className="mt-6 pt-4 border-t border-stone-200 space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-stone-500 font-medium text-sm">Total Belanja</span>
            <span className="text-xl font-black text-amber-900">
              Rp {totalPrice.toLocaleString('id-ID')}
            </span>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-600 uppercase mb-1">
              Metode Bayar
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`p-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer ${
                  paymentMethod === 'cash'
                    ? 'border-amber-800 bg-amber-50 text-amber-900'
                    : 'border-stone-200 text-stone-600'
                }`}
              >
                <Banknote size={16} /> Tunai
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('qris')}
                className={`p-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer ${
                  paymentMethod === 'qris'
                    ? 'border-amber-800 bg-amber-50 text-amber-900'
                    : 'border-stone-200 text-stone-600'
                }`}
              >
                <CreditCard size={16} /> QRIS
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-600 uppercase mb-1">
              Uang Diterima (Rp)
            </label>
            <input
              type="number"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              placeholder={totalPrice.toString()}
              className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm font-semibold focus:ring-2 focus:ring-amber-700 focus:outline-none"
            />
          </div>

          {Number(payAmount) > 0 && (
            <div className="flex justify-between items-center text-sm">
              <span className="text-stone-500 font-medium">Kembalian</span>
              <span className="font-bold text-emerald-600">
                Rp {changeAmount.toLocaleString('id-ID')}
              </span>
            </div>
          )}

          <button
            onClick={handleCheckout}
            disabled={cart.length === 0 || loading}
            className="w-full bg-amber-800 hover:bg-amber-900 text-white font-bold py-3 rounded-xl transition shadow-md disabled:opacity-50 cursor-pointer mt-2"
          >
            {loading ? 'Memproses...' : 'Proses Pembayaran'}
          </button>
        </div>
      </div>

      {/* MODAL POP-UP OPSI & ADD-ONS */}
      {selectedProduct && (
        <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl border border-stone-200 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setSelectedProduct(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X size={20} />
            </button>

            <h3 className="text-lg font-bold text-stone-800">{selectedProduct.name}</h3>
            <p className="text-amber-900 font-extrabold text-sm">
              Harga Dasar: Rp {Number(selectedProduct.price).toLocaleString('id-ID')}
            </p>

            <div className="space-y-4 mt-5">
              {/* Opsi Suhu */}
              {selectedProduct.temp_option !== 'none' && (
                <div>
                  <label className="block text-xs font-bold text-stone-600 uppercase mb-1.5">
                    Tipe Suhu
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {selectedProduct.temp_option === 'both' ? (
                      ['Ice', 'Hot'].map((type) => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setTempType(type)}
                          className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            tempType === type
                              ? 'bg-amber-800 text-white border-amber-800 shadow-xs'
                              : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                          }`}
                        >
                          {type}
                        </button>
                      ))
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="col-span-2 py-2 rounded-xl text-xs font-bold border bg-stone-100 text-stone-700 border-stone-300"
                      >
                        {selectedProduct.temp_option === 'ice_only' ? 'Hanya Ice' : 'Hanya Hot'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Takaran Gula */}
              {selectedProduct.temp_option !== 'none' && (
                <div>
                  <label className="block text-xs font-bold text-stone-600 uppercase mb-1.5">
                    Level Gula
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {['Normal Sugar', 'Less Sugar', 'No Sugar'].map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setSugarLevel(level)}
                        className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          sugarLevel === level
                            ? 'bg-amber-800 text-white border-amber-800 shadow-xs'
                            : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {level}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* LIST OPSI ADD-ONS */}
              <div>
                <label className="block text-xs font-bold text-stone-600 uppercase mb-1.5">
                  Tambahan (Add-ons)
                </label>
                {addons.length > 0 ? (
                  <div className="space-y-2">
                    {addons.map((addon) => {
                      const isSelected = selectedAddons.some((a) => a.id === addon.id);
                      return (
                        <div
                          key={addon.id}
                          onClick={() => handleToggleAddon(addon)}
                          className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition ${
                            isSelected
                              ? 'bg-amber-50 border-amber-800 text-amber-900 font-semibold'
                              : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                          }`}
                        >
                          <span className="text-xs">{addon.name}</span>
                          <span className="text-xs font-bold text-amber-800">
                            +Rp {Number(addon.price).toLocaleString('id-ID')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-stone-400 italic bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                    Belum ada pilihan add-on di database.
                  </p>
                )}
              </div>

              {/* Catatan Tambahan */}
              <div>
                <label className="block text-xs font-bold text-stone-600 uppercase mb-1.5">
                  Catatan Khusus (Opsional)
                </label>
                <input
                  type="text"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="Contoh: Tanpa sedotan, Bawa sendiri..."
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-700 focus:outline-none"
                />
              </div>
            </div>

            <button
              onClick={confirmAddToCart}
              className="w-full bg-amber-800 hover:bg-amber-900 text-white font-bold py-3 rounded-xl transition cursor-pointer mt-6 shadow-sm flex items-center justify-between px-4"
            >
              <span>Tambahkan ke Pesanan</span>
              <span className="bg-amber-950 px-2.5 py-1 rounded-lg text-xs font-black">
                Rp {currentUnitPrice.toLocaleString('id-ID')}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}