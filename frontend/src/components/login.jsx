import { useState } from 'react';
import axios from 'axios';
import { Coffee, Lock, User } from 'lucide-react';
import { db } from '../db/localDb';

export default function Login({ onLoginSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const cleanUsername = username.trim();

    try {
      // 1. Cek database lokal (Dexie) terlebih dahulu agar bisa login 100% offline
      const localUser = await db.users.where('username').equals(cleanUsername).first();

      if (localUser && localUser.password === password) {
        const offlineToken = localUser.token || `local-token-${localUser.id}`;
        const userPayload = {
          id: localUser.server_id || localUser.id,
          local_id: localUser.id,
          name: localUser.name,
          username: localUser.username,
          role: localUser.role,
        };

        localStorage.setItem('pos_token', offlineToken);
        localStorage.setItem('pos_user', JSON.stringify(userPayload));

        if (onLoginSuccess) {
          onLoginSuccess(offlineToken, userPayload);
        }
        return;
      }

      // 2. Jika belum ada di lokal & perangkat online, coba autentikasi ke server
      if (navigator.onLine && import.meta.env.VITE_API_URL) {
        const response = await axios.post('/api/auth/login', {
          username: cleanUsername,
          password,
        });

        const { token, user } = response.data;

        // Simpan/perbarui kredensial ke database lokal agar login berikutnya bisa offline
        if (localUser) {
          await db.users.update(localUser.id, {
            server_id: user.id,
            name: user.name,
            password,
            role: user.role,
            token,
            is_synced: 1,
          });
        } else {
          await db.users.add({
            server_id: user.id,
            name: user.name,
            username: user.username,
            password,
            role: user.role,
            token,
            is_synced: 1,
          });
        }

        localStorage.setItem('pos_token', token);
        localStorage.setItem('pos_user', JSON.stringify(user));

        if (onLoginSuccess) {
          onLoginSuccess(token, user);
        }
        return;
      }

      setError('Username atau password salah.');
    } catch (err) {
      setError(err.response?.data?.message || 'Username atau password salah / server offline.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-stone-100 p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-xl border border-stone-200 p-8">
        <div className="flex flex-col items-center mb-6">
          <div className="w-14 h-14 bg-amber-800 text-white rounded-full flex items-center justify-center mb-3 shadow-md">
            <Coffee size={28} />
          </div>
          <h1 className="text-2xl font-bold text-stone-800">POS Kopi Studio</h1>
          <p className="text-sm text-stone-500 mt-1">Silakan masuk ke sistem kasir</p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 rounded-lg text-sm text-center font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-stone-600 uppercase mb-1">
              Username
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-stone-400">
                <User size={18} />
              </span>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700 transition"
                placeholder="Masukkan username"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-600 uppercase mb-1">
              Password
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-stone-400">
                <Lock size={18} />
              </span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700 transition"
                placeholder="••••••••"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-amber-800 hover:bg-amber-900 text-white font-semibold py-2.5 rounded-lg transition duration-150 disabled:opacity-50 mt-2 shadow-sm cursor-pointer"
          >
            {loading ? 'Memverifikasi...' : 'Masuk Aplikasi'}
          </button>
        </form>
      </div>
    </div>
  );
}