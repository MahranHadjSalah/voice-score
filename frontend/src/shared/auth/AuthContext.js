import React, { createContext, useContext, useState } from 'react';

const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [adminUser, setAdminUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('admin_user')); } catch { return null; }
  });
  const [managerUser, setManagerUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('manager_user')); } catch { return null; }
  });
  const [currentUser, setCurrentUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('current_user')); } catch { return null; }
  });
  const [clientUser, setClientUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('client_user')); } catch { return null; }
  });

  // ── Admin ─────────────────────────────────────────────────────────────────
  const loginAdmin = (token, user) => {
    localStorage.setItem('admin_token', token);
    localStorage.setItem('admin_user', JSON.stringify(user));
    setAdminUser(user);
  };
  const logoutAdmin = () => {
    localStorage.removeItem('admin_token');
    localStorage.removeItem('admin_user');
    setAdminUser(null);
  };
  const updateAdminUser = (updated) => {
    localStorage.setItem('admin_user', JSON.stringify(updated));
    setAdminUser(updated);
  };

  // ── Manager ───────────────────────────────────────────────────────────────
  const loginManager = (token, user) => {
    localStorage.setItem('manager_token', token);
    localStorage.setItem('manager_user', JSON.stringify(user));
    setManagerUser(user);
  };
  const logoutManager = () => {
    localStorage.removeItem('manager_token');
    localStorage.removeItem('manager_user');
    setManagerUser(null);
  };
  const updateManagerUser = (updated) => {
    localStorage.setItem('manager_user', JSON.stringify(updated));
    setManagerUser(updated);
  };

  // ── User ──────────────────────────────────────────────────────────────────
  const loginUser = (token, user) => {
    localStorage.setItem('user_token', token);
    localStorage.setItem('current_user', JSON.stringify(user));
    setCurrentUser(user);
  };
  const logoutUser = () => {
    localStorage.removeItem('user_token');
    localStorage.removeItem('current_user');
    setCurrentUser(null);
  };
  const updateCurrentUser = (updated) => {
    localStorage.setItem('current_user', JSON.stringify(updated));
    setCurrentUser(updated);
  };

  // ── Client (User) ─────────────────────────────────────────────────────────
  const loginClient = (token, user) => {
    localStorage.setItem('client_token', token);
    localStorage.setItem('client_user', JSON.stringify(user));
    setClientUser(user);
  };
  const logoutClient = () => {
    localStorage.removeItem('client_token');
    localStorage.removeItem('client_user');
    setClientUser(null);
  };
  const updateClientUser = (updated) => {
    localStorage.setItem('client_user', JSON.stringify(updated));
    setClientUser(updated);
  };

  return (
    <AuthContext.Provider
      value={{
        adminUser, admin: adminUser, loginAdmin, logoutAdmin, updateAdminUser,
        managerUser, manager: managerUser, loginManager, logoutManager, updateManagerUser,
        currentUser, user: currentUser, loginUser, logoutUser, updateCurrentUser,
        clientUser, client: clientUser, loginClient, logoutClient, updateClientUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
