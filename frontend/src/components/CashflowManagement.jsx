import { useState, useEffect, useMemo, useCallback } from 'react';
import { db } from '../db/localDb';
import { runAutoSync } from '../db/syncService';
import {
  Wallet,
  ArrowUpCircle,
  ArrowDownCircle,
  PlusCircle,
  CheckCircle2,
  Clock,
  Scale,
} from 'lucide-react';

function toLocalDateStr(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function CashflowManagement({ currentUser }) {
  const [cashflows, setCashflows] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [filterMode, setFilterMode] = useState('daily'); // 'daily' | 'monthly' | 'all'
  const [selectedDate, setSelectedDate] = useState(() => toLocalDateStr(new Date()));

  // Form input arus kas manual
  const [type, setType] = useState('out'); // 'out' | 'in'
  const [category, setCategory] = useState('Bahan Baku');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [notif, setNotif] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [cfList, txList] = await Promise.all([
        db.cashflows.toArray(),
        db.transactions.toArray(),
      ]);
      setCashflows(cfList);
      setTransactions(txList);
    } catch (err) {
      console.error('Gagal memuat data cashflow:', err);
    }
  }, []);

  useEffect(() => {
    loadData();
    window.addEventListener('pos-data-synced', loadData);
    window.addEventListener('pos-local-updated', loadData);
    return () => {
      window.removeEventListener('pos-data-synced', loadData);
      window.removeEventListener('pos-local-updated', loadData);
    };
  }, [loadData]);

  const handleTypeChange = (newType) => {
    setType(newType);
    setCategory(newType === 'in' ? 'Modal Awal' : 'Bahan Baku');
  };

  const handleAddCashflow = async (e) => {
    e.preventDefault();
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) return;

    setSaving(true);
    setNotif('');

    try {
      const clientRef = `CF-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const nowIso = new Date().toISOString();

      await db.cashflows.add({
        server_id: null,
        client_ref: clientRef,
        user_id: currentUser?.id || null,
        user_name: currentUser?.name || 'Admin',
        type,
        category,
        amount: numAmount,
        description: description.trim() || category,
        created_at: nowIso,
        is_synced: 0,
      });

      window.dispatchEvent(new Event('pos-local-updated'));
      setAmount('');
      setDescription('');
      setNotif('Catatan arus kas berhasil disimpan!');

      if (navigator.onLine) {
        runAutoSync();
      }
    } catch (err) {
      console.error('Gagal menyimpan cashflow:', err);
    } finally {
      setSaving(false);
      setTimeout(() => setNotif(''), 3000);
    }
  };

  // Gabungkan omzet POS sebagai kas masuk otomatis + catatan cashflow manual
  const combinedEntries = useMemo(() => {
    const monthPrefix = selectedDate.slice(0, 7);

    const matchFilter = (dateVal) => {
      const d = toLocalDateStr(dateVal);
      if (!d) return false;
      if (filterMode === 'daily') return d === selectedDate;
      if (filterMode === 'monthly') return d.startsWith(monthPrefix);
      return true;
    };

    const posEntries = transactions
      .filter((tx) => matchFilter(tx.created_at))
      .map((tx) => ({
        key: `tx-${tx.invoice_number}`,
        type: 'in',
        category: 'Penjualan POS',
        description: `${tx.invoice_number} (${tx.payment_method || 'cash'})`,
        amount: Number(tx.total_price) || 0,
        created_at: tx.created_at,
        is_synced: tx.is_synced,
        is_pos: true,
      }));

    const manualEntries = cashflows
      .filter((cf) => matchFilter(cf.created_at))
      .map((cf) => ({
        key: `cf-${cf.client_ref || cf.local_id}`,
        type: cf.type,
        category: cf.category,
        description: cf.description || cf.category,
        amount: Number(cf.amount) || 0,
        created_at: cf.created_at,
        is_synced: cf.is_synced,
        is_pos: false,
      }));

    return [...posEntries, ...manualEntries].sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at)
    );
  }, [transactions, cashflows, filterMode, selectedDate]);

  const totals = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    for (const item of combinedEntries) {
      if (item.type === 'in') totalIn += item.amount;
      else totalOut += item.amount;
    }
    return {
      totalIn,
      totalOut,
      netBalance: totalIn - totalOut,
    };
  }, [combinedEntries]);

  const formatRp = (num) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(num || 0);

  return (
    <div className="space-y-6">
      {/* Ringkasan Saldo Cashflow */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-stone-200 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-stone-500">
            <span>Total Kas Masuk</span>
            <ArrowUpCircle size={18} className="text-emerald-600" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-700 mt-2">
            {formatRp(totals.totalIn)}
          </p>
          <p className="text-[11px] text-stone-400 mt-1">
            Omzet POS + modal/pemasukan tambahan
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-stone-200 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-stone-500">
            <span>Total Kas Keluar</span>
            <ArrowDownCircle size={18} className="text-red-600" />
          </div>
          <p className="text-2xl font-extrabold text-red-600 mt-2">
            {formatRp(totals.totalOut)}
          </p>
          <p className="text-[11px] text-stone-400 mt-1">
            Belanja bahan baku, operasional & lainnya
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-stone-200 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-stone-500">
            <span>Saldo Bersih (Net)</span>
            <Scale size={18} className="text-amber-800" />
          </div>
          <p
            className={`text-2xl font-extrabold mt-2 ${
              totals.netBalance >= 0 ? 'text-stone-800' : 'text-red-600'
            }`}
          >
            {formatRp(totals.netBalance)}
          </p>
          <p className="text-[11px] text-stone-400 mt-1">Selisih kas masuk & keluar</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form Input Cashflow */}
        <div className="bg-white p-6 rounded-xl border border-stone-200 shadow-sm h-fit">
          <h2 className="text-base font-bold text-stone-800 mb-4 flex items-center gap-2">
            <PlusCircle size={18} className="text-amber-800" />
            Catat Arus Kas
          </h2>

          {notif && (
            <div className="mb-4 p-2.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              {notif}
            </div>
          )}

          <form onSubmit={handleAddCashflow} className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleTypeChange('out')}
                className={`py-2 px-3 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  type === 'out'
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-stone-50 text-stone-600 border-stone-200'
                }`}
              >
                - Kas Keluar
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('in')}
                className={`py-2 px-3 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  type === 'in'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-stone-50 text-stone-600 border-stone-200'
                }`}
              >
                + Kas Masuk
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-600 uppercase mb-1">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-amber-700 focus:outline-none"
              >
                {type === 'out' ? (
                  <>
                    <option value="Bahan Baku">Bahan Baku (Kopi, Susu, Sirup)</option>
                    <option value="Kemasan & Es">Kemasan, Cup & Es Batu</option>
                    <option value="Operasional">Operasional (Listrik, Air, Gas)</option>
                    <option value="Gaji Staf">Gaji / Uang Makan Staf</option>
                    <option value="Lainnya">Pengeluaran Lainnya</option>
                  </>
                ) : (
                  <>
                    <option value="Modal Awal">Modal Awal Laci Kasir</option>
                    <option value="Tambah Kas">Tambah Kas / Tunai</option>
                    <option value="Pemasukan Lain">Pemasukan Lainnya</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-600 uppercase mb-1">
                Nominal (Rp)
              </label>
              <input
                type="number"
                min="100"
                step="100"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Contoh: 50000"
                className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-amber-700 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-600 uppercase mb-1">
                Keterangan
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Contoh: Beli susu UHT 2 dus & es kristal"
                className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-amber-700 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full bg-amber-800 hover:bg-amber-900 text-white font-semibold py-2.5 rounded-lg text-sm transition cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan Catatan Kas'}
            </button>
          </form>
        </div>

        {/* Tabel Mutasi Cashflow */}
        <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-stone-200 shadow-sm">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
            <h2 className="text-base font-bold text-stone-800 flex items-center gap-2">
              <Wallet size={18} className="text-amber-800" />
              Mutasi Arus Kas
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-stone-100 p-1 border border-stone-200">
                {[
                  { id: 'daily', label: 'Harian' },
                  { id: 'monthly', label: 'Bulanan' },
                  { id: 'all', label: 'Semua' },
                ].map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setFilterMode(m.id)}
                    className={`px-2.5 py-1 rounded text-xs font-bold transition cursor-pointer ${
                      filterMode === m.id
                        ? 'bg-amber-800 text-white'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {filterMode !== 'all' && (
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="px-2.5 py-1 border border-stone-300 rounded-lg text-xs font-semibold text-stone-700"
                />
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 uppercase text-xs">
                  <th className="p-2.5">Tanggal</th>
                  <th className="p-2.5">Kategori</th>
                  <th className="p-2.5">Keterangan</th>
                  <th className="p-2.5 text-right">Nominal</th>
                  <th className="p-2.5 text-center">Sync</th>
                </tr>
              </thead>
              <tbody>
                {combinedEntries.map((item) => (
                  <tr key={item.key} className="border-b border-stone-100 hover:bg-stone-50">
                    <td className="p-2.5 text-xs text-stone-500 whitespace-nowrap">
                      {toLocalDateStr(item.created_at)}
                    </td>
                    <td className="p-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          item.type === 'in'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        {item.category}
                      </span>
                    </td>
                    <td className="p-2.5 text-stone-700">{item.description}</td>
                    <td
                      className={`p-2.5 text-right font-bold whitespace-nowrap ${
                        item.type === 'in' ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {item.type === 'in' ? '+' : '-'} {formatRp(item.amount)}
                    </td>
                    <td className="p-2.5 text-center">
                      {item.is_synced === 1 ? (
                        <CheckCircle2 size={14} className="inline text-emerald-600" />
                      ) : (
                        <Clock size={14} className="inline text-amber-600" />
                      )}
                    </td>
                  </tr>
                ))}

                {combinedEntries.length === 0 && (
                  <tr>
                    <td colSpan="5" className="text-center py-6 text-stone-400">
                      Belum ada catatan arus kas pada periode ini.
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
