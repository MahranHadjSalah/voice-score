import axios from 'axios';

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

const api = axios.create({ baseURL: BASE + '/api' });

api.interceptors.request.use((cfg) => {
  const t = localStorage.getItem('vm_token');
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

export default api;

export const resolveAsset = (path) => (path ? BASE + path : null);
