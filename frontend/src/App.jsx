import { useState, useEffect, useCallback } from 'react';
import PosScreen from './components/PosScreen';
import ProductManagement from './components/ProductManagement';
import UserManagement from './components/UserManagement';
import TransactionHistory from './components/TransactionHistory';
import SalesReport from './components/SalesReport';
import CashflowManagement from './components/CashflowManagement';
import Login from './components/login';
import { runAutoSync, getUnsyncedCount } from './db/syncService';
import {
  ShoppingBag,
  Coffee,
  Users,
  History,
  BarChart3,
  Wallet,
  LogOut,
  Wifi,
  WifiOff,
  RefreshCw,
} from 'lucide-react';

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('pos_token'));

  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('pos_user');
      return saved && saved !== 'undefined' ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [activeTab, setActiveTab] = useState('pos');
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [unsyncedCount, setUnsyncedCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const refreshSyncStatus = useCallback(async () => {
    const count = await getUnsyncedCount();
    setUnsyncedCount(count);
  }, []);

  const triggerSync = useCallback(async () => {
    if (!navigator.onLine) return;
    setSyncing(true);
    await runAutoSync();
    await refreshSyncStatus();
    setSyncing(false);
  }, [refreshSyncStatus]);

  useEffect(() => {
    refreshSyncStatus();

    const handleOnline = () => {
      setIsOnline(true);
      triggerSync();
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    const handleDataChanged = () => {
      refreshSyncStatus();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('pos-data-synced', handleDataChanged);
    window.addEventListener('pos-local-updated', handleDataChanged);

    if (navigator.onLine && token) {
      triggerSync();
    }
    const interval = setInterval(() => {
      if (navigator.onLine && token) {
        triggerSync();
      }
    }, 30000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('pos-data-synced', handleDataChanged);
      window.removeEventListener('pos-local-updated', handleDataChanged);
      clearInterval(interval);
    };
  }, [token, triggerSync, refreshSyncStatus]);

  const handleLogout = () => {
    localStorage.removeItem('pos_token');
    localStorage.removeItem('pos_user');
    setToken(null);
    setUser({});
  };

  const handleLoginSuccess = (newToken, newUser) => {
    const t = newToken || localStorage.getItem('pos_token');
    let u = newUser;
    if (!u) {
      try {
        const saved = localStorage.getItem('pos_user');
        u = saved && saved !== 'undefined' ? JSON.parse(saved) : {};
      } catch {
        u = {};
      }
    }

    if (t) {
      localStorage.setItem('pos_token', t);
      localStorage.setItem('pos_user', JSON.stringify(u));
      setToken(t);
      setUser(u);
    }
  };

  if (!token) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  const currentUser = user || {};

  return (
    <div className="min-h-screen bg-stone-100 flex flex-col font-sans">
      {/* Header Navigation */}
      <header className="bg-amber-900 text-amber-50 p-4 shadow-md flex flex-wrap justify-between items-center gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <div className="bg-amber-800 p-2 rounded-xl border border-amber-700">
            <Coffee size={24} className="text-amber-200" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-extrabold text-lg tracking-wide">POS KOPI STUDIO</h1>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                  isOnline
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                    : 'bg-red-500/20 text-red-200 border border-red-400/40'
                }`}
              >
                {isOnline ? <Wifi size={11} /> : <WifiOff size={11} />}
                {isOnline ? 'Online' : 'Offline'}
              </span>
            </div>
            <p className="text-[11px] text-amber-200">
              Kasir: <span className="font-bold">{currentUser?.name || 'Staf'}</span> ({currentUser?.role || '-'})
            </p>
          </div>
        </div>

        {/* Tab Buttons & Sync Status */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={triggerSync}
            disabled={!isOnline || syncing}
            className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-amber-950/60 hover:bg-amber-950 text-amber-200 border border-amber-700/60 disabled:opacity-50 transition cursor-pointer"
            title="Sinkronkan data dengan server"
          >
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            <span>{syncing ? 'Menyinkronkan...' : 'Sync'}</span>
            {unsyncedCount > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 bg-amber-400 text-amber-950 rounded-full text-[10px] font-extrabold">
                {unsyncedCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('pos')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              activeTab === 'pos'
                ? 'bg-amber-100 text-amber-950 shadow-sm'
                : 'hover:bg-amber-800 text-amber-100'
            }`}
          >
            <ShoppingBag size={16} /> Kasir (POS)
          </button>

          <button
            onClick={() => setActiveTab('history')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              activeTab === 'history'
                ? 'bg-amber-100 text-amber-950 shadow-sm'
                : 'hover:bg-amber-800 text-amber-100'
            }`}
          >
            <History size={16} /> Riwayat
          </button>

          {currentUser?.role === 'admin' && (
            <>
              <button
                onClick={() => setActiveTab('reports')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  activeTab === 'reports'
                    ? 'bg-amber-100 text-amber-950 shadow-sm'
                    : 'hover:bg-amber-800 text-amber-100'
                }`}
              >
                <BarChart3 size={16} /> Laporan
              </button>

              <button
                onClick={() => setActiveTab('cashflow')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  activeTab === 'cashflow'
                    ? 'bg-amber-100 text-amber-950 shadow-sm'
                    : 'hover:bg-amber-800 text-amber-100'
                }`}
              >
                <Wallet size={16} /> Cashflow
              </button>

              <button
                onClick={() => setActiveTab('products')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  activeTab === 'products'
                    ? 'bg-amber-100 text-amber-950 shadow-sm'
                    : 'hover:bg-amber-800 text-amber-100'
                }`}
              >
                <Coffee size={16} /> Menu Produk
              </button>

              <button
                onClick={() => setActiveTab('users')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  activeTab === 'users'
                    ? 'bg-amber-100 text-amber-950 shadow-sm'
                    : 'hover:bg-amber-800 text-amber-100'
                }`}
              >
                <Users size={16} /> Kelola Staf
              </button>
            </>
          )}

          <button
            onClick={handleLogout}
            className="ml-2 p-2 hover:bg-amber-800 rounded-xl text-amber-200 transition cursor-pointer"
            title="Logout"
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>

      {/* Main Content View */}
      <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
        {activeTab === 'pos' && <PosScreen />}
        {activeTab === 'history' && <TransactionHistory />}
        {activeTab === 'reports' && currentUser?.role === 'admin' && <SalesReport />}
        {activeTab === 'cashflow' && currentUser?.role === 'admin' && (
          <CashflowManagement currentUser={currentUser} />
        )}
        {activeTab === 'products' && currentUser?.role === 'admin' && <ProductManagement />}
        {activeTab === 'users' && currentUser?.role === 'admin' && <UserManagement />}
      </main>
    </div>
  );
}
