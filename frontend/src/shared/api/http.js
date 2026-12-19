import axios from 'axios';

const BASE = 'http://localhost:8000/api';

function handleUnauthorized(tokenKey, userKey, redirect = '/login') {
  localStorage.removeItem(tokenKey);
  localStorage.removeItem(userKey);
  window.location.href = redirect;
}

export const AdminAPI = axios.create({ baseURL: BASE });
AdminAPI.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
AdminAPI.interceptors.response.use(
  (res) => res,
  (err) => {
    const isLoginReq = err.config?.url?.includes('/auth/');
    if (err.response?.status === 401 && !isLoginReq) {
      handleUnauthorized('admin_token', 'admin_user');
    }
    return Promise.reject(err);
  }
);

// Manager uses the same token key "manager_token" for its own scheme
export const ManagerAPI = axios.create({ baseURL: BASE });
ManagerAPI.interceptors.request.use((config) => {
  const token = localStorage.getItem('manager_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
ManagerAPI.interceptors.response.use(
  (res) => res,
  (err) => {
    const isLoginReq = err.config?.url?.includes('/auth/');
    if (err.response?.status === 401 && !isLoginReq) {
      handleUnauthorized('manager_token', 'manager_user');
    }
    return Promise.reject(err);
  }
);

export const UserAPI = axios.create({ baseURL: BASE });
UserAPI.interceptors.request.use((config) => {
  const token = localStorage.getItem('user_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
UserAPI.interceptors.response.use(
  (res) => res,
  (err) => {
    const isLoginReq = err.config?.url?.includes('/auth/');
    if (err.response?.status === 401 && !isLoginReq) {
      handleUnauthorized('user_token', 'current_user');
    }
    return Promise.reject(err);
  }
);

// Public API — no auth required for browsing; attaches client_token when present
export const PublicAPI = axios.create({ baseURL: 'http://localhost:8000/api/public' });
PublicAPI.interceptors.request.use((config) => {
  const token = localStorage.getItem('client_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Plain axios for public calls that need the full base URL
export const BASE_URL = 'http://localhost:8000/api';

export function resolveAssetUrl(path) {
  if (!path) {
    return null;
  }
  if (path.startsWith('http')) {
    return path;
  }
  return `http://localhost:8000${path}`;
}
