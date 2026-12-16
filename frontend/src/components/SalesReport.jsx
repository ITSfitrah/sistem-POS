import { useState, useEffect, useMemo, useCallback } from 'react';
import { db } from '../db/localDb';
import {
  BarChart3,
  Calendar,
  TrendingUp,
  Receipt,
  Award,
  Wallet,
  Printer,
  Download,
} from 'lucide-react';

function toLocalDateStr(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toLocalMonthStr(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export default function SalesReport() {
  const [transactions, setTransactions] = useState([]);
  const [period, setPeriod] = useState('daily'); // 'daily' | 'weekly' | 'monthly'
  const [selectedDate, setSelectedDate] = useState(() => toLocalDateStr(new Date()));
  const [selectedMonth, setSelectedMonth] = useState(() => toLocalMonthStr(new Date()));

  const loadTransactions = useCallback(async () => {
    try {
      const all = await db.transactions.toArray();
      setTransactions(all);
    } catch (err) {
      console.error('Gagal memuat data laporan:', err);
    }
  }, []);

  useEffect(() => {
    loadTransactions();
    window.addEventListener('pos-data-synced', loadTransactions);
    window.addEventListener('pos-local-updated', loadTransactions);
    return () => {
      window.removeEventListener('pos-data-synced', loadTransactions);
      window.removeEventListener('pos-local-updated', loadTransactions);
    };
  }, [loadTransactions]);

  const weekRange = useMemo(() => {
    const end = new Date(`${selectedDate}T23:59:59`);
    const start = new Date(`${selectedDate}T00:00:00`);
    start.setDate(start.getDate() - 6);
    return {
      startStr: toLocalDateStr(start),
      endStr: toLocalDateStr(end),
    };
  }, [selectedDate]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      const txDate = toLocalDateStr(tx.created_at);
      if (!txDate) return false;

      if (period === 'daily') return txDate === selectedDate;
      if (period === 'weekly') return txDate >= weekRange.startStr && txDate <= weekRange.endStr;
      if (period === 'monthly') return txDate.startsWith(selectedMonth);
      return true;
    });
  }, [transactions, period, selectedDate, selectedMonth, weekRange]);

  const summary = useMemo(() => {
    let totalRevenue = 0;
    let cashRevenue = 0;
    let nonCashRevenue = 0;
    const itemMap = {};
    const dailyMap = {};

    for (const tx of filteredTransactions) {
      const amount = Number(tx.total_price) || 0;
      totalRevenue += amount;

      const method = (tx.payment_method || 'cash').toLowerCase();
      if (method === 'cash' || method === 'tunai') {
        cashRevenue += amount;
      } else {
        nonCashRevenue += amount;
      }

      const dayKey = toLocalDateStr(tx.created_at);
      if (dayKey) {
        if (!dailyMap[dayKey]) {
          dailyMap[dayKey] = { date: dayKey, count: 0, total: 0 };
        }
        dailyMap[dayKey].count += 1;
        dailyMap[dayKey].total += amount;
      }

      const items = Array.isArray(tx.items) ? tx.items : [];
      for (const item of items) {
        const name = item.product_name || 'Produk';
        const qty = Number(item.quantity) || 1;
        const sub = (Number(item.price) || 0) * qty;
        if (!itemMap[name]) {
          itemMap[name] = { name, qty: 0, revenue: 0 };
        }
        itemMap[name].qty += qty;
        itemMap[name].revenue += sub;
      }
    }

    const topProducts = Object.values(itemMap).sort((a, b) => b.qty - a.qty);
    const dailyBreakdown = Object.values(dailyMap).sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    const avgOrder =
      filteredTransactions.length > 0
        ? Math.round(totalRevenue / filteredTransactions.length)
        : 0;

    return {
      totalRevenue,
      cashRevenue,
      nonCashRevenue,
      count: filteredTransactions.length,
      avgOrder,
      topProducts,
      dailyBreakdown,
    };
  }, [filteredTransactions]);

  const periodLabel = useMemo(() => {
    if (period === 'daily') return `Harian (${selectedDate})`;
    if (period === 'weekly') return `Mingguan (${weekRange.startStr} s/d ${weekRange.endStr})`;
    return `Bulanan (${selectedMonth})`;
  }, [period, selectedDate, selectedMonth, weekRange]);

  const formatRp = (num) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(num || 0);

  const handlePrintReport = () => {
    window.print();
  };

  const handleExportCsv = () => {
    const rows = [
      ['LAPORAN PENJUALAN - POS KOPI STUDIO'],
      ['Periode', periodLabel],
      ['Total Omzet', summary.totalRevenue],
      ['Jumlah Transaksi', summary.count],
      ['Tunai', summary.cashRevenue],
      ['Non-Tunai / QRIS', summary.nonCashRevenue],
      [],
      ['Invoice', 'Tanggal', 'Kasir', 'Metode', 'Total'],
      ...filteredTransactions.map((tx) => [
        tx.invoice_number,
        toLocalDateStr(tx.created_at),
        tx.cashier_name || 'Kasir',
        tx.payment_method || 'cash',
        Number(tx.total_price) || 0,
      ]),
    ];

    const csvContent =
      '\uFEFF' + rows.map((r) => r.map((v) => `"${v ?? ''}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-penjualan-${period}-${selectedDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Override @media print khusus halaman Laporan agar tidak tertutup CSS struk kasir */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #sales-report-printable,
          #sales-report-printable * {
            visibility: visible !important;
          }
          #sales-report-printable {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: #ffffff;
            padding: 16px;
          }
        }
      `}</style>

      {/* Header & Filter Periode (tidak ikut tercetak) */}
      <div className="bg-white p-5 rounded-xl border border-stone-200 shadow-sm flex flex-wrap justify-between items-center gap-4 print:hidden">
        <div>
          <h2 className="text-lg font-bold text-stone-800 flex items-center gap-2">
            <BarChart3 size={20} className="text-amber-800" />
            Laporan Penjualan
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Rekap omzet, metode pembayaran, dan menu terlaris
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-stone-100 p-1 border border-stone-200">
            {[
              { id: 'daily', label: 'Harian' },
              { id: 'weekly', label: 'Mingguan (7 Hari)' },
              { id: 'monthly', label: 'Bulanan' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setPeriod(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
                  period === tab.id
                    ? 'bg-amber-800 text-white shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {period === 'monthly' ? (
            <div className="flex items-center gap-1.5 bg-stone-50 border border-stone-300 rounded-lg px-3 py-1.5">
              <Calendar size={14} className="text-stone-500" />
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="text-xs font-semibold text-stone-700 bg-transparent focus:outline-none"
              />
            </div>
          ) : (
            <div className="flex items-center gap-1.5 bg-stone-50 border border-stone-300 rounded-lg px-3 py-1.5">
              <Calendar size={14} className="text-stone-500" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="text-xs font-semibold text-stone-700 bg-transparent focus:outline-none"
              />
            </div>
          )}

          <button
            onClick={handleExportCsv}
            className="px-3 py-2 rounded-lg text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white flex items-center gap-1.5 transition cursor-pointer"
          >
            <Download size={14} /> CSV
          </button>

          <button
            onClick={handlePrintReport}
            className="px-3 py-2 rounded-lg text-xs font-bold bg-stone-800 hover:bg-stone-900 text-white flex items-center gap-1.5 transition cursor-pointer"
          >
            <Printer size={14} /> Cetak
          </button>
        </div>
      </div>

      {/* Area yang akan dicetak */}
      <div id="sales-report-printable" className="space-y-6">
        {/* Kop Surat khusus saat dicetak */}
        <div className="hidden print:block border-b-2 border-stone-800 pb-3">
          <h1 className="text-xl font-extrabold text-stone-900">
            POS KOPI STUDIO — LAPORAN PENJUALAN
          </h1>
          <p className="text-xs text-stone-600 mt-1">
            Periode: <strong>{periodLabel}</strong> | Dicetak pada:{' '}
            {new Date().toLocaleString('id-ID')}
          </p>
        </div>

        {period === 'weekly' && (
          <div className="text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 px-4 py-2 rounded-lg">
            Menampilkan rentang 7 hari: <strong>{weekRange.startStr}</strong> s/d{' '}
            <strong>{weekRange.endStr}</strong>
          </div>
        )}

        {/* Kartu Ringkasan KPI */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-xl border border-stone-200 shadow-sm">
            <div className="flex items-center justify-between text-stone-500 text-xs font-bold uppercase">
              <span>Total Omzet</span>
              <TrendingUp size={16} className="text-emerald-600" />
            </div>
            <p className="text-2xl font-extrabold text-stone-800 mt-2">
              {formatRp(summary.totalRevenue)}
            </p>
            <p className="text-[11px] text-stone-400 mt-1">
              Rata-rata {formatRp(summary.avgOrder)} / transaksi
            </p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-stone-200 shadow-sm">
            <div className="flex items-center justify-between text-stone-500 text-xs font-bold uppercase">
              <span>Jumlah Transaksi</span>
              <Receipt size={16} className="text-amber-700" />
            </div>
            <p className="text-2xl font-extrabold text-stone-800 mt-2">
              {summary.count} <span className="text-sm font-medium text-stone-500">struk</span>
            </p>
            <p className="text-[11px] text-stone-400 mt-1">{periodLabel}</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-stone-200 shadow-sm">
            <div className="flex items-center justify-between text-stone-500 text-xs font-bold uppercase">
              <span>Pembayaran Tunai</span>
              <Wallet size={16} className="text-emerald-700" />
            </div>
            <p className="text-2xl font-extrabold text-emerald-700 mt-2">
              {formatRp(summary.cashRevenue)}
            </p>
            <p className="text-[11px] text-stone-400 mt-1">Uang fisik di laci kasir</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-stone-200 shadow-sm">
            <div className="flex items-center justify-between text-stone-500 text-xs font-bold uppercase">
              <span>Non-Tunai / QRIS</span>
              <Wallet size={16} className="text-blue-600" />
            </div>
            <p className="text-2xl font-extrabold text-blue-700 mt-2">
              {formatRp(summary.nonCashRevenue)}
            </p>
            <p className="text-[11px] text-stone-400 mt-1">Transfer & pembayaran digital</p>
          </div>
        </div>

        {/* Detail Rekap Harian & Produk Terlaris */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-5 rounded-xl border border-stone-200 shadow-sm">
            <h3 className="text-base font-bold text-stone-800 mb-4 flex items-center gap-2">
              <Award size={18} className="text-amber-700" />
              Menu Terlaris
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 uppercase text-xs">
                    <th className="p-2.5">#</th>
                    <th className="p-2.5">Nama Menu</th>
                    <th className="p-2.5 text-center">Terjual</th>
                    <th className="p-2.5 text-right">Pendapatan</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.topProducts.map((item, idx) => (
                    <tr key={item.name} className="border-b border-stone-100">
                      <td className="p-2.5 font-bold text-stone-500">{idx + 1}</td>
                      <td className="p-2.5 font-medium text-stone-800">{item.name}</td>
                      <td className="p-2.5 text-center">
                        <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900">
                          {item.qty}x
                        </span>
                      </td>
                      <td className="p-2.5 text-right font-semibold text-stone-700">
                        {formatRp(item.revenue)}
                      </td>
                    </tr>
                  ))}
                  {summary.topProducts.length === 0 && (
                    <tr>
                      <td colSpan="4" className="text-center py-6 text-stone-400">
                        Belum ada penjualan pada periode ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-stone-200 shadow-sm">
            <h3 className="text-base font-bold text-stone-800 mb-4 flex items-center gap-2">
              <Calendar size={18} className="text-amber-700" />
              Rincian Per Tanggal
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 uppercase text-xs">
                    <th className="p-2.5">Tanggal</th>
                    <th className="p-2.5 text-center">Transaksi</th>
                    <th className="p-2.5 text-right">Total Omzet</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.dailyBreakdown.map((d) => (
                    <tr key={d.date} className="border-b border-stone-100">
                      <td className="p-2.5 font-medium text-stone-800">{d.date}</td>
                      <td className="p-2.5 text-center text-stone-600">{d.count} struk</td>
                      <td className="p-2.5 text-right font-bold text-emerald-700">
                        {formatRp(d.total)}
                      </td>
                    </tr>
                  ))}
                  {summary.dailyBreakdown.length === 0 && (
                    <tr>
                      <td colSpan="3" className="text-center py-6 text-stone-400">
                        Tidak ada data transaksi.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}