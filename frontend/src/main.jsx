import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import axios from 'axios';
import './index.css';
import App from './App.jsx';
import { initLocalDb } from './db/localDb';

const baseURL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
if (baseURL) {
  axios.defaults.baseURL = baseURL;
}

// Otomatis sisipkan token JWT dari localStorage di setiap request
axios.interceptors.request.use((config) => {
  const token = localStorage.getItem('pos_token');
  if (token && token !== 'undefined' && token !== 'null') {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

initLocalDb().finally(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
});