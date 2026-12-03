import { useState, useEffect } from 'react';
import axios from 'axios';
import { UserPlus, Users, ShieldAlert } from 'lucide-react';

export default function UserManagement() {
  const [users, setUsers] = useState([]);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('cashier');
  const [message, setMessage] = useState({ type: '', text: '' });

  const token = localStorage.getItem('pos_token');

  const fetchUsers = async () => {
    try {
      const res = await axios.get('http://localhost:5000/api/users', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setUsers(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });

    try {
      const res = await axios.post(
        'http://localhost:5000/api/users',
        { name, username, password, role },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      setMessage({ type: 'success', text: res.data.message });
      setName('');
      setUsername('');
      setPassword('');
      setRole('cashier');
      fetchUsers(); // Refresh daftar user
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Gagal menambahkan akun baru.'
      });
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
      {/* Form Tambah User */}
      <div className="bg-white p-6 rounded-xl border border-stone-200 shadow-sm">
        <h2 className="text-lg font-bold text-stone-800 mb-4 flex items-center gap-2">
          <UserPlus size={20} className="text-amber-800" />
          Tambah Kasir / Admin
        </h2>

        {message.text && (
          <div
            className={`p-3 rounded-lg text-sm mb-4 font-medium ${
              message.type === 'success'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-red-50 text-red-700 border border-red-200'
            }`}
          >
            {message.text}
          </div>
        )}

        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-stone-600 uppercase mb-1">Nama Lengkap</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-amber-700 focus:outline-none"
              placeholder="Contoh: Budi Santoso"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-600 uppercase mb-1">Username</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-amber-700 focus:outline-none"
              placeholder="budi_kasir"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-600 uppercase mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-amber-700 focus:outline-none"
              placeholder="••••••••"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-600 uppercase mb-1">Peran (Role)</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-amber-700 focus:outline-none"
            >
              <option value="cashier">Kasir</option>
              <option value="admin">Admin</option>
            </select>
          </div>

          <button
            type="submit"
            className="w-full bg-amber-800 hover:bg-amber-900 text-white font-semibold py-2 rounded-lg text-sm transition"
          >
            Simpan Akun Baru
          </button>
        </form>
      </div>

      {/* Tabel Daftar Staf */}
      <div className="md:col-span-2 bg-white p-6 rounded-xl border border-stone-200 shadow-sm">
        <h2 className="text-lg font-bold text-stone-800 mb-4 flex items-center gap-2">
          <Users size={20} className="text-amber-800" />
          Daftar Staf Kasir & Admin
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 uppercase text-xs">
                <th className="p-3">Nama</th>
                <th className="p-3">Username</th>
                <th className="p-3">Role</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-stone-100 hover:bg-stone-50">
                  <td className="p-3 font-medium text-stone-800">{u.name}</td>
                  <td className="p-3 text-stone-600">@{u.username}</td>
                  <td className="p-3">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        u.role === 'admin'
                          ? 'bg-purple-100 text-purple-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}