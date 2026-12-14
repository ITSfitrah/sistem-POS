import { useState, useEffect, useCallback } from 'react';
import { db } from '../db/localDb';
import { History, Printer, Eye, X, CheckCircle2, Clock } from 'lucide-react';

export default function TransactionHistory() {
  const [transactions, setTransactions] = useState([]);
  const [selectedTx, setSelectedTx] = useState(null);
  const [txItems, setTxItems] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');

  const loadLocalTransactions = useCallback(async () => {
    try {
      const list = await db.transactions.orderBy('local_id').reverse().toArray();
      setTransactions(list);
    } catch (err) {
      console.error('Gagal mengambil riwayat transaksi lokal:', err);
    }
  }, []);

  useEffect(() => {
    loadLocalTransactions();

    window.addEventListener('pos-data-synced', loadLocalTransactions);
    window.addEventListener('pos-local-updated', loadLocalTransactions);

    return () => {
      window.removeEventListener('pos-data-synced', loadLocalTransactions);
      window.removeEventListener('pos-local-updated', loadLocalTransactions);
    };
  }, [loadLocalTransactions]);

  const handleOpenDetail = (tx) => {
    setSelectedTx(tx);
    setTxItems(Array.isArray(tx.items) ? tx.items : []);
  };

  const handlePrint = () => {
    window.print();
  };

  const filteredTransactions = transactions.filter((t) => {
    const keyword = searchTerm.toLowerCase();
    return (
      String(t.local_id).includes(keyword) ||
      (t.invoice_number && t.invoice_number.toLowerCase().includes(keyword)) ||
      (t.cashier_name && t.cashier_name.toLowerCase().includes(keyword))
    );
  });

  return (
    <div className="space-y-6">
      {/* Header & Search */}
      <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-stone-800 flex items-center gap-2">
            <History className="text-amber-800" size={24} />
            Riwayat Transaksi Kasir
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            Daftar seluruh transaksi yang tersimpan di perangkat dan status sinkronisasinya.
          </p>
        </div>

        <input
          type="text"
          placeholder="Cari No. Transaksi / Kasir..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="px-4 py-2 border border-stone-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-700 focus:outline-none w-full md:w-64"
        />
      </div>

      {/* Tabel Riwayat Transaksi */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 uppercase text-xs">
                <th className="p-4">No. Transaksi</th>
                <th className="p-4">Waktu & Tanggal</th>
                <th className="p-4">Kasir</th>
                <th className="p-4">Metode</th>
                <th className="p-4">Total Belanja</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredTransactions.map((tx) => (
                <tr key={tx.local_id} className="border-b border-stone-100 hover:bg-stone-50 transition">
                  <td className="p-4 font-extrabold text-stone-800">
                    <div>#TRX-{tx.local_id}</div>
                    {tx.invoice_number && (
                      <div className="text-[10px] font-normal text-stone-400">
                        {tx.invoice_number}
                      </div>
                    )}
                  </td>
                  <td className="p-4 text-stone-600">
                    {new Date(tx.created_at).toLocaleString('id-ID', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </td>
                  <td className="p-4 font-semibold text-stone-700">{tx.cashier_name || 'Kasir'}</td>
                  <td className="p-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                        tx.payment_method === 'cash'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-blue-50 text-blue-700 border border-blue-200'
                      }`}
                    >
                      {tx.payment_method}
                    </span>
                  </td>
                  <td className="p-4 font-extrabold text-amber-900">
                    Rp {Number(tx.total_price).toLocaleString('id-ID')}
                  </td>
                  <td className="p-4">
                    {tx.is_synced === 1 ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 size={12} /> Tersinkron
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                        <Clock size={12} /> Lokal
                      </span>
                    )}
                  </td>
                  <td className="p-4 text-center">
                    <button
                      onClick={() => handleOpenDetail(tx)}
                      className="inline-flex items-center gap-1 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold px-3 py-1.5 rounded-xl text-xs transition cursor-pointer"
                    >
                      <Eye size={14} /> Detail / Struk
                    </button>
                  </td>
                </tr>
              ))}

              {filteredTransactions.length === 0 && (
                <tr>
                  <td colSpan="7" className="text-center py-8 text-stone-400">
                    Belum ada riwayat transaksi yang ditemukan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL STRUK (RECEIPT) & DETAIL */}
      {selectedTx && (
        <div className="fixed inset-0 bg-stone-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white w-full max-w-sm rounded-2xl p-6 shadow-2xl relative border border-stone-200 max-h-[90vh] overflow-y-auto">
            {/* Tombol Close (Disembunyikan saat print) */}
            <button
              onClick={() => setSelectedTx(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer print:hidden"
            >
              <X size={20} />
            </button>

            {/* AREA STRUK UNTUK DICETAK */}
            <div id="printable-receipt" className="text-stone-800 font-mono text-xs space-y-3">
              {/* Header Struk */}
              <div className="text-center border-b border-dashed border-stone-300 pb-3">
                <h3 className="font-bold text-base tracking-wider">POS KOPI STUDIO</h3>
                <p className="text-[10px] text-stone-500">Jl. Soekarno Hatta No. 9, Malang</p>
                <p className="text-[10px] text-stone-500">Telp: 0812-3456-7890</p>
              </div>

              {/* Info Transaksi */}
              <div className="space-y-1 border-b border-dashed border-stone-300 pb-3 text-[11px]">
                <div className="flex justify-between">
                  <span>No. Struk:</span>
                  <span className="font-bold">#TRX-{selectedTx.local_id}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tanggal:</span>
                  <span>
                    {new Date(selectedTx.created_at).toLocaleString('id-ID', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Kasir:</span>
                  <span>{selectedTx.cashier_name || 'Staf'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Metode:</span>
                  <span className="uppercase">{selectedTx.payment_method}</span>
                </div>
              </div>

              {/* List Item Transaksi */}
              <div className="space-y-2 border-b border-dashed border-stone-300 pb-3">
                {txItems.map((item, idx) => (
                  <div key={item.id || idx} className="space-y-0.5">
                    <div className="flex justify-between font-bold">
                      <span>{item.product_name || 'Menu'}</span>
                      <span>
                        Rp {(Number(item.price) * item.quantity).toLocaleString('id-ID')}
                      </span>
                    </div>
                    {item.notes && (
                      <p className="text-[10px] text-stone-500 italic pl-2">
                        ({item.notes})
                      </p>
                    )}
                    <div className="text-[10px] text-stone-500">
                      {item.quantity} x Rp {Number(item.price).toLocaleString('id-ID')}
                    </div>
                  </div>
                ))}
              </div>

              {/* Subtotal & Total */}
              <div className="space-y-1 border-b border-dashed border-stone-300 pb-3 text-[11px]">
                <div className="flex justify-between font-bold text-sm pt-1">
                  <span>TOTAL:</span>
                  <span>Rp {Number(selectedTx.total_price).toLocaleString('id-ID')}</span>
                </div>
                <div className="flex justify-between">
                  <span>Bayar:</span>
                  <span>Rp {Number(selectedTx.pay_amount).toLocaleString('id-ID')}</span>
                </div>
                <div className="flex justify-between">
                  <span>Kembali:</span>
                  <span>Rp {Number(selectedTx.change_amount).toLocaleString('id-ID')}</span>
                </div>
              </div>

              {/* Footer Struk */}
              <div className="text-center pt-2 text-[10px] text-stone-500 space-y-1">
                <p>Terima kasih atas kunjungan Anda!</p>
                <p>Nikmati Kopi Anda ☕</p>
              </div>
            </div>

            {/* Action Button Print (Disembunyikan saat cetak) */}
            <div className="mt-6 pt-4 border-t border-stone-200 flex gap-2 print:hidden">
              <button
                onClick={handlePrint}
                className="w-full bg-amber-800 hover:bg-amber-900 text-white font-bold py-2.5 rounded-xl transition flex items-center justify-center gap-2 text-sm cursor-pointer"
              >
                <Printer size={16} /> Cetak Struk
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}