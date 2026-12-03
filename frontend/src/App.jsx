import { useState } from 'react';
import PosScreen from './components/PosScreen';
import ProductManagement from './components/ProductManagement';
import UserManagement from './components/UserManagement';
import TransactionHistory from './components/TransactionHistory';
import Login from './components/login';
import { ShoppingBag, Coffee, Users, History, LogOut } from 'lucide-react';

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('pos_token'));
  
  // Safe parsing untuk objek user dari localStorage
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('pos_user');
      return saved && saved !== 'undefined' ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  
  const [activeTab, setActiveTab] = useState('pos');

  const handleLogout = () => {
    localStorage.removeItem('pos_token');
    localStorage.removeItem('pos_user');
    setToken(null);
    setUser({});
  };

  const handleLoginSuccess = (newToken, newUser) => {
    // Ambil token & user dari parameter atau fallback langsung dari localStorage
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

  // 1. Tampilkan halaman Login jika belum ada token
  if (!token) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  // Guard: Pastikan currentUser selalu berupa objek valid agar tidak crash
  const currentUser = user || {};

  return (
    <div className="min-h-screen bg-stone-100 flex flex-col font-sans">
      {/* Header Navigation */}
      <header className="bg-amber-900 text-amber-50 p-4 shadow-md flex justify-between items-center print:hidden">
        <div className="flex items-center gap-3">
          <div className="bg-amber-800 p-2 rounded-xl border border-amber-700">
            <Coffee size={24} className="text-amber-200" />
          </div>
          <div>
            <h1 className="font-extrabold text-lg tracking-wide">POS KOPI STUDIO</h1>
            <p className="text-[11px] text-amber-200">
              Kasir: <span className="font-bold">{currentUser?.name || 'Staf'}</span> ({currentUser?.role || '-'})
            </p>
          </div>
        </div>

        {/* Tab Buttons */}
        <div className="flex items-center gap-2">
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
        {activeTab === 'products' && currentUser?.role === 'admin' && <ProductManagement />}
        {activeTab === 'users' && currentUser?.role === 'admin' && <UserManagement />}
      </main>
    </div>
  );
}