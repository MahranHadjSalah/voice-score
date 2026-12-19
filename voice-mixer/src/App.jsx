import React, { createContext, useContext, useState } from 'react';
import { Routes, Route, Navigate, NavLink, useNavigate } from 'react-router-dom';
import {
  Sliders, LayoutDashboard, Mic, Trophy, BarChart3,
  LogOut, LogIn, WifiOff, Settings as SettingsIcon,
} from 'lucide-react';

const MixerPage     = React.lazy(() => import('./features/mixer/MixerPage.jsx'));
const DashboardPage = React.lazy(() => import('./features/dashboard/DashboardPage.jsx'));
const AnalysisPage  = React.lazy(() => import('./features/analysis/AnalysisPage.jsx'));
const CoachingPage  = React.lazy(() => import('./features/coaching/CoachingPage.jsx'));
const HistoryPage   = React.lazy(() => import('./features/history/HistoryPage.jsx'));
const SettingsPage  = React.lazy(() => import('./features/settings/SettingsPage.jsx'));
const AuthScreen    = React.lazy(() => import('./features/auth/AuthScreen.jsx'));

import { useSession } from './shared/hooks/useSession.js';
import { useTheme } from './shared/hooks/useTheme.js';
import { PageErrorBoundary } from './shared/components/OnlinePageWrapper.jsx';
import BrandLogo from './shared/components/BrandLogo.jsx';
import ThemeToggle from './shared/components/ThemeToggle.jsx';

// ─── Auth Context ────────────────────────────────────────────────────────────
export const AuthContext = createContext(null);
export const DesktopSessionContext = createContext(null);

export function useAuth() { return useContext(AuthContext); }
export function useDesktopSession() { return useContext(DesktopSessionContext); }

function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('vm_token'));
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('vm_user')); } catch { return null; }
  });
  const [offline, setOffline] = useState(() => localStorage.getItem('vm_offline') === 'true');

  const isOnline = !!token && !offline;

  function login(t, u) {
    localStorage.setItem('vm_token', t);
    localStorage.setItem('vm_user', JSON.stringify(u));
    localStorage.removeItem('vm_offline');
    setToken(t); setUser(u); setOffline(false);
  }

  function continueOffline() {
    localStorage.removeItem('vm_token');
    localStorage.removeItem('vm_user');
    localStorage.setItem('vm_offline', 'true');
    setToken(null); setUser(null); setOffline(true);
  }

  function logout() {
    localStorage.removeItem('vm_token');
    localStorage.removeItem('vm_user');
    localStorage.removeItem('vm_offline');
    setToken(null); setUser(null); setOffline(false);
  }

  return (
    <AuthContext.Provider value={{ token, user, isOnline, offline, login, continueOffline, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

function OnlineRoute({ children }) {
  const { isOnline } = useAuth();
  if (!isOnline) return <Navigate to="/mixer" replace />;
  return children;
}

// ─── Sidebar ─────────────────────────────────────────────────────────────────
const NAV_ITEMS = [
  { to: '/mixer',     icon: Sliders,         label: 'Mixer',     onlineOnly: false },
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard', onlineOnly: true  },
  { to: '/analysis',  icon: Mic,             label: 'Analysis',  onlineOnly: true  },
  { to: '/coaching',  icon: Trophy,          label: 'Coaching',  onlineOnly: true  },
  { to: '/history',   icon: BarChart3,       label: 'History',   onlineOnly: true  },
  { to: '/settings',  icon: SettingsIcon,    label: 'Settings',  onlineOnly: false },
];

function Sidebar() {
  const { user, isOnline, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() { logout(); navigate('/'); }
  function handleSignIn() { logout(); navigate('/'); }

  const initial = (user?.first_name?.[0] || user?.email?.[0] || 'U').toUpperCase();
  const displayName = user
    ? (user.first_name ? `${user.first_name} ${user.last_name || ''}`.trim() : user.email)
    : null;

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <BrandLogo size={38} />
        <div style={{ minWidth: 0 }}>
          <div className="brand-name">Voice Mixer</div>
          <div className="brand-sub">Professional</div>
        </div>
        <div style={{ marginLeft: 'auto' }}>
          <ThemeToggle size={15} />
        </div>
      </div>
      {/* (theme toggle also available in /settings) */}

      <nav className="sidebar-nav">
        {NAV_ITEMS.map(({ to, icon: Icon, label, onlineOnly }) => {
          const disabled = onlineOnly && !isOnline;
          return (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `nav-item${isActive && !disabled ? ' active' : ''}${disabled ? ' nav-disabled' : ''}`
              }
              onClick={(e) => { if (disabled) e.preventDefault(); }}
            >
              <Icon size={16} strokeWidth={1.85} className="nav-icon" />
              <span>{label}</span>
              {disabled && <span className="nav-lock">ONLINE</span>}
            </NavLink>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        {isOnline && user ? (
          <>
            <div className="sidebar-user">
              <div className="user-av">{initial}</div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="user-name">{displayName}</div>
                <div className="user-status">
                  <span className="status-dot" />
                  <span>Online</span>
                </div>
              </div>
            </div>
            <button className="btn btn-ghost btn-sm btn-block" onClick={handleLogout}>
              <LogOut size={13} />
              Sign Out
            </button>
          </>
        ) : (
          <>
            <div className="offline-pill">
              <WifiOff size={14} />
              <span>Offline Mode</span>
            </div>
            <button className="btn btn-primary btn-sm btn-block" onClick={handleSignIn}>
              <LogIn size={13} />
              Sign In
            </button>
          </>
        )}
      </div>
    </aside>
  );
}

// ─── Error Boundary ───────────────────────────────────────────────────────────
class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { hasError: false, error: null, errorInfo: null }; }
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
    this.setState({ error, errorInfo });
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="auth-screen">
          <div className="auth-bg-blob b1" />
          <div className="auth-bg-blob b2" />
          <div className="auth-wrap" style={{ maxWidth: 480, textAlign: 'center' }}>
            <div className="auth-card">
              <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 8 }}>Something went wrong</h2>
              <p className="text-muted" style={{ fontSize: 13.5, marginBottom: 18 }}>
                {this.state.error?.message || 'An unexpected error occurred'}
              </p>
              <button className="btn btn-primary" onClick={() => window.location.reload()}>
                Reload App
              </button>
              {process.env.NODE_ENV === 'development' && this.state.errorInfo && (
                <pre style={{
                  textAlign: 'left',
                  maxHeight: 220,
                  overflow: 'auto',
                  fontSize: 10,
                  color: 'var(--text-3)',
                  background: 'var(--bg-3)',
                  padding: 12,
                  borderRadius: 'var(--r-md)',
                  border: '1px solid var(--border-1)',
                  marginTop: 16,
                  fontFamily: 'var(--font-numbers)',
                }}>{this.state.errorInfo?.componentStack}</pre>
              )}
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function PageLoader() {
  return (
    <div className="page-loading">
      Loading
    </div>
  );
}

// ─── App Shell ────────────────────────────────────────────────────────────────
function AppShell() {
  const { isOnline, offline } = useAuth();
  useTheme(); // ensure theme attr applied + persisted
  const hasAccess = isOnline || offline;
  const desktopSession = useSession(hasAccess ? isOnline : false);

  if (!hasAccess) return <AuthScreen />;

  return (
    <DesktopSessionContext.Provider value={desktopSession || { sessionId: null, machineId: null, status: 'idle' }}>
      <div className="app-shell">
        <Sidebar />
        <main className="app-main">
          <React.Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<Navigate to="/mixer" replace />} />
              <Route path="/mixer"     element={<PageErrorBoundary><MixerPage /></PageErrorBoundary>} />
              <Route path="/dashboard" element={<PageErrorBoundary><OnlineRoute><DashboardPage /></OnlineRoute></PageErrorBoundary>} />
              <Route path="/analysis"  element={<PageErrorBoundary><OnlineRoute><AnalysisPage /></OnlineRoute></PageErrorBoundary>} />
              <Route path="/coaching"  element={<PageErrorBoundary><OnlineRoute><CoachingPage /></OnlineRoute></PageErrorBoundary>} />
              <Route path="/history"   element={<PageErrorBoundary><OnlineRoute><HistoryPage /></OnlineRoute></PageErrorBoundary>} />
              <Route path="/settings"  element={<PageErrorBoundary><SettingsPage /></PageErrorBoundary>} />
              <Route path="*" element={<Navigate to="/mixer" replace />} />
            </Routes>
          </React.Suspense>
        </main>
      </div>
    </DesktopSessionContext.Provider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
