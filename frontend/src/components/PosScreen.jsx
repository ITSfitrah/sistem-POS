import { useState, useEffect, useCallback } from 'react';
import { db } from '../db/localDb';
import { runAutoSync } from '../db/syncService';
import {
  ShoppingCart,
  Plus,
  Minus,
  CheckCircle2,
  CreditCard,
  Banknote,
  X,
  SlidersHorizontal,
  Delete,
  ArrowUp,
} from 'lucide-react';

const KEYBOARD_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];

const QUICK_NOTES = [
  'Tanpa sedotan',
  'Es terpisah',
  'Bawa sendiri',
  'Sedikit es',
];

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
  const [isCaps, setIsCaps] = useState(true);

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
    } catch (err) {
      console.error('Gagal mengambil data lokal POS:', err);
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

  // Buka Modal & Reset Pilihan
  const handleProductClick = (product) => {
    setSelectedProduct(product);

    if (product.temp_option === 'hot_only') setTempType('Hot');
    else if (product.temp_option === 'ice_only') setTempType('Ice');
    else setTempType('Ice');

    setSugarLevel('Normal Sugar');
    setSelectedAddons([]);
    setCustomNote('');
    setIsCaps(true);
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

    if (selectedProduct.temp_option !== 'none') {
      notesArray.push(tempType);
      notesArray.push(sugarLevel);
    }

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
        return prevCart.map((item) =>
          item.cartKey === cartKey ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [
        ...prevCart,
        {
          ...selectedProduct,
          product_id: selectedProduct.server_id || selectedProduct.id,
          price: currentUnitPrice,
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

  // Fungsi Keypad Angka Pembayaran (Tablet)
  const handleKeypadPress = (digit) => {
    const current = String(payAmount || '');
    if ((current === '' || current === '0') && (digit === '0' || digit === '000')) {
      return;
    }
    const nextValue = current === '0' ? digit : current + digit;
    if (Number(nextValue) <= 100000000) {
      setPayAmount(nextValue);
    }
  };

  const handleBackspace = () => {
    const current = String(payAmount || '');
    setPayAmount(current.slice(0, -1));
  };

  const handleClearPay = () => {
    setPayAmount('');
  };

  // Fungsi Keyboard Catatan Khusus (Tablet)
  const handleKeyInput = (char) => {
    const outputChar = isCaps ? char.toUpperCase() : char.toLowerCase();
    setCustomNote((prev) => prev + outputChar);
    if (isCaps) setIsCaps(false);
  };

  const handleSymbolInput = (symbol) => {
    setCustomNote((prev) => prev + symbol);
  };

  const handleNoteBackspace = () => {
    setCustomNote((prev) => {
      const next = prev.slice(0, -1);
      if (next.length === 0) setIsCaps(true);
      return next;
    });
  };

  const handleClearNote = () => {
    setCustomNote('');
    setIsCaps(true);
  };

  const handleQuickNote = (text) => {
    setCustomNote((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return text;
      return `${trimmed}, ${text}`;
    });
    setIsCaps(false);
  };

  const totalPrice = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const changeAmount =
    paymentMethod === 'cash' && payAmount
      ? Math.max(0, Number(payAmount) - totalPrice)
      : 0;

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (paymentMethod === 'cash' && Number(payAmount) < totalPrice) {
      setErrorMsg('Nominal pembayaran masih kurang!');
      return;
    }

    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    const finalPayAmount = paymentMethod === 'qris' ? totalPrice : Number(payAmount);

    let currentUser = {};
    try {
      currentUser = JSON.parse(localStorage.getItem('pos_user') || '{}');
    } catch {
      currentUser = {};
    }

    const now = new Date();
    const invoiceNumber = `INV-${now.getTime()}`;

    try {
      // 1. Simpan transaksi langsung ke database lokal (Dexie)
      await db.transactions.add({
        invoice_number: invoiceNumber,
        user_id: currentUser.id || 1,
        cashier_name: currentUser.name || 'Kasir',
        items: cart.map((item) => ({
          product_id: item.product_id || item.id,
          product_name: item.name,
          price: Number(item.price),
          quantity: item.quantity,
          notes: item.notes || '',
        })),
        total_price: totalPrice,
        pay_amount: finalPayAmount,
        change_amount: changeAmount,
        payment_method: paymentMethod,
        created_at: now.toISOString(),
        is_synced: 0,
      });

      // 2. Perbarui badge antrean di header & coba kirim ke server jika online
      window.dispatchEvent(new Event('pos-local-updated'));
      runAutoSync();

      setSuccessMsg('Transaksi Berhasil!');
      setCart([]);
      setPayAmount('');
    } catch (err) {
      console.error('Gagal menyimpan transaksi lokal:', err);
      setErrorMsg('Transaksi gagal disimpan ke perangkat.');
    } finally {
      setLoading(false);
    }
  };

  const filteredProducts =
    selectedCategory === 'all'
      ? products
      : products.filter((p) => {
          const activeCat = categories.find((c) => c.id === Number(selectedCategory));
          if (!activeCat) return false;
          return (
            p.category_id === activeCat.id ||
            (activeCat.server_id && p.category_id === activeCat.server_id) ||
            p.category_name === activeCat.name
          );
        });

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
              className="bg-white p-4 rounded-2xl border border-stone-200 shadow-sm hover:shadow-md transition cursor-pointer flex flex-col justify-between"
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
                <span>Tersedia</span>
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

          {/* Input Uang Diterima & Keypad Khusus Tunai */}
          {paymentMethod === 'cash' && (
            <div className="space-y-2.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-stone-600 uppercase">
                    Uang Diterima (Rp)
                  </label>
                  {Number(payAmount) > 0 && (
                    <button
                      type="button"
                      onClick={handleClearPay}
                      className="text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  readOnly
                  inputMode="none"
                  value={payAmount ? Number(payAmount).toLocaleString('id-ID') : ''}
                  placeholder={totalPrice.toLocaleString('id-ID')}
                  className="w-full px-3 py-2.5 border border-stone-300 rounded-xl text-base font-bold text-right text-stone-800 bg-stone-50/60 focus:ring-2 focus:ring-amber-700 focus:outline-none"
                />
              </div>

              {/* Keypad Layar Sentuh untuk Tablet */}
              <div className="space-y-1.5 select-none">
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPayAmount(totalPrice.toString())}
                    disabled={totalPrice === 0}
                    className="py-2 px-1 rounded-xl border border-amber-800/30 bg-amber-50 text-amber-900 text-xs font-bold active:scale-95 transition disabled:opacity-40 cursor-pointer"
                  >
                    Uang Pas
                  </button>
                  {[20000, 50000, 100000].map((nominal) => (
                    <button
                      key={nominal}
                      type="button"
                      onClick={() => setPayAmount(nominal.toString())}
                      className="py-2 px-1 rounded-xl border border-stone-200 bg-stone-50 hover:bg-amber-50/60 text-stone-700 text-xs font-semibold active:scale-95 transition cursor-pointer"
                    >
                      {nominal / 1000}rb
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0'].map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleKeypadPress(key)}
                      className="py-3 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 active:bg-amber-50 text-stone-800 text-base font-bold shadow-2xs active:scale-95 transition cursor-pointer"
                    >
                      {key}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleBackspace}
                    aria-label="Hapus digit"
                    className="py-3 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100/70 text-red-700 flex items-center justify-center active:scale-95 transition cursor-pointer"
                  >
                    <Delete size={18} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {paymentMethod === 'cash' && Number(payAmount) > 0 && (
            <div className="flex justify-between items-center text-sm pt-1">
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
          <div className="bg-white w-full max-w-lg rounded-2xl p-6 shadow-2xl border border-stone-200 relative max-h-[92vh] overflow-y-auto">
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

              {/* Catatan Tambahan + Keyboard Layar Sentuh */}
              <div className="space-y-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-stone-600 uppercase">
                      Catatan Khusus (Opsional)
                    </label>
                    {customNote.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearNote}
                        className="text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                      >
                        Hapus Semua
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    readOnly
                    inputMode="none"
                    value={customNote}
                    placeholder="Contoh: Tanpa sedotan, Bawa sendiri..."
                    className="w-full px-3 py-2.5 border border-stone-300 rounded-xl text-sm font-medium text-stone-800 bg-stone-50/60 focus:ring-2 focus:ring-amber-700 focus:outline-none"
                  />
                </div>

                {/* Tombol Catatan Cepat */}
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_NOTES.map((note) => (
                    <button
                      key={note}
                      type="button"
                      onClick={() => handleQuickNote(note)}
                      className="px-2.5 py-1.5 rounded-lg border border-amber-800/25 bg-amber-50/70 hover:bg-amber-100/70 text-amber-900 text-xs font-semibold active:scale-95 transition cursor-pointer"
                    >
                      + {note}
                    </button>
                  ))}
                </div>

                {/* Keyboard QWERTY Tablet */}
                <div className="p-2 rounded-2xl bg-stone-100 border border-stone-200 space-y-1.5 select-none">
                  {/* Baris 1: Q - P */}
                  <div className="grid grid-cols-10 gap-1">
                    {KEYBOARD_ROWS[0].map((char) => (
                      <button
                        key={char}
                        type="button"
                        onClick={() => handleKeyInput(char)}
                        className="py-2.5 rounded-lg bg-white border border-stone-200 text-stone-800 text-sm font-bold shadow-2xs active:scale-95 active:bg-amber-50 transition cursor-pointer"
                      >
                        {isCaps ? char.toUpperCase() : char}
                      </button>
                    ))}
                  </div>

                  {/* Baris 2: A - L */}
                  <div className="grid grid-cols-9 gap-1 px-3">
                    {KEYBOARD_ROWS[1].map((char) => (
                      <button
                        key={char}
                        type="button"
                        onClick={() => handleKeyInput(char)}
                        className="py-2.5 rounded-lg bg-white border border-stone-200 text-stone-800 text-sm font-bold shadow-2xs active:scale-95 active:bg-amber-50 transition cursor-pointer"
                      >
                        {isCaps ? char.toUpperCase() : char}
                      </button>
                    ))}
                  </div>

                  {/* Baris 3: Shift + Z - M + Backspace */}
                  <div className="grid grid-cols-10 gap-1">
                    <button
                      type="button"
                      onClick={() => setIsCaps((prev) => !prev)}
                      aria-label="Shift"
                      className={`col-span-1 py-2.5 rounded-lg border flex items-center justify-center active:scale-95 transition cursor-pointer ${
                        isCaps
                          ? 'bg-amber-800 text-white border-amber-800'
                          : 'bg-stone-200 text-stone-700 border-stone-300'
                      }`}
                    >
                      <ArrowUp size={16} />
                    </button>

                    {KEYBOARD_ROWS[2].map((char) => (
                      <button
                        key={char}
                        type="button"
                        onClick={() => handleKeyInput(char)}
                        className="py-2.5 rounded-lg bg-white border border-stone-200 text-stone-800 text-sm font-bold shadow-2xs active:scale-95 active:bg-amber-50 transition cursor-pointer"
                      >
                        {isCaps ? char.toUpperCase() : char}
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={handleNoteBackspace}
                      aria-label="Hapus karakter"
                      className="col-span-2 py-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 flex items-center justify-center active:scale-95 transition cursor-pointer"
                    >
                      <Delete size={16} />
                    </button>
                  </div>

                  {/* Baris 4: Tanda Baca & Spasi */}
                  <div className="grid grid-cols-10 gap-1">
                    <button
                      type="button"
                      onClick={() => handleSymbolInput(', ')}
                      className="col-span-2 py-2.5 rounded-lg bg-stone-200/80 border border-stone-300 text-stone-700 text-xs font-bold active:scale-95 transition cursor-pointer"
                    >
                      ,
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSymbolInput(' ')}
                      className="col-span-6 py-2.5 rounded-lg bg-white border border-stone-200 text-stone-600 text-xs font-bold shadow-2xs active:scale-95 active:bg-amber-50 transition cursor-pointer"
                    >
                      Spasi
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSymbolInput('-')}
                      className="col-span-2 py-2.5 rounded-lg bg-stone-200/80 border border-stone-300 text-stone-700 text-xs font-bold active:scale-95 transition cursor-pointer"
                    >
                      -
                    </button>
                  </div>
                </div>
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