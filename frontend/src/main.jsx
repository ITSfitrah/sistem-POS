import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import axios from 'axios';
import './index.css';
import App from './App.jsx';
import { initLocalDb } from './db/localDb.js';

axios.defaults.baseURL = import.meta.env.VITE_API_URL || '';
axios.defaults.timeout = 8000;

axios.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('pos_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Pastikan database lokal & akun default siap sebelum render UI
initLocalDb().then(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
});