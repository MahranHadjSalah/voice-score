import React, { useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bot,
  Clock3,
  Home,
  Users,
  History,
  BarChart3,
  BookOpen,
  LogOut,
  MessageSquareHeart,
  Mic2,
  Camera,
  Loader,
  Trophy,
  SlidersHorizontal,
  Sparkles,
  ShieldCheck,
  TrendingUp,
  Ticket,
  Globe,
  Monitor,
  ShoppingBag,
} from 'lucide-react';
import './index.css';

import LoginPage from './features/auth/Login';
import LoginAdmin from './features/auth/LoginAdmin';
import LoginManager from './features/auth/LoginManager';
import LoginAgent from './features/auth/LoginAgent';
import LoginClient from './features/auth/LoginClient';
import RegisterPage from './features/auth/Register';
import LandingPage from './features/landing/LandingPage';
import AdminDashboard from './features/admin/pages/Admindashboard';
import AdminTeam from './features/admin/pages/AdminTeam';
import AdminUserDetail from './features/admin/pages/Adminuserdetail';
import AdminHistory from './features/admin/pages/Adminhistory';
import AdminKnowledge from './features/admin/pages/AdminKnowledge';
import ManagerDashboard from './features/manager/pages/ManagerDashboard';
import ManagerKnowledge from './features/manager/pages/ManagerKnowledge';
import ManagerFeedback from './features/manager/pages/ManagerFeedback';
import ManagerAgent from './features/manager/pages/ManagerAgent';
import TeleoperatorsPage from './features/staff/pages/TeleoperatorsPage';
import TeleoperatorDetailPage from './features/staff/pages/TeleoperatorDetailPage';
import AdminDesktopUsage from './features/admin/pages/AdminDesktopUsage';
import AdminMarketplace from './features/admin/pages/AdminMarketplace';
import ManagerTickets from './features/manager/pages/ManagerTickets';
import ManagerAvailability from './features/manager/pages/ManagerAvailability';
import TeleopDashboard from './features/teleoperateur/pages/TeleopDashboard';
import TeleopAnalyze from './features/teleoperateur/pages/TeleopAnalyze';
import TeleopCoaching from './features/teleoperateur/pages/TeleopCoaching';
import TeleopHistory from './features/teleoperateur/pages/TeleopHistory';
import TeleopAgent from './features/teleoperateur/pages/TeleopAgent';
import TeleopTickets from './features/teleoperateur/pages/TeleopTickets';
import TeleopMessages from './features/teleoperateur/pages/TeleopMessages';
import UserDashboard from './features/user/pages/UserDashboard';
import UserMessages from './features/user/pages/UserMessages';
import UserAgent from './features/user/pages/UserAgent';
import MarketplacePage from './features/marketplace/pages/MarketplacePage';
import MarketplaceAgent from './features/marketplace/pages/MarketplaceAgent';
import { uploadAdminImage } from './features/admin/api/adminApi';
import { uploadMyImage } from './features/teleoperateur/api/teleopApi';
import { resolveAssetUrl } from './shared/api/http';
import { AuthProvider, useAuth } from './shared/auth/AuthContext';
import VoiceScoreLogo from './assest/Logo.png';

function SidebarAvatar({ imageUrl, initials, className = '', onUpload }) {
  const fileRef = useRef(null);
  const [uploading, setUploading] = React.useState(false);
  const [preview, setPreview] = React.useState(imageUrl || null);

  useEffect(() => {
    setPreview(imageUrl || null);
  }, [imageUrl]);

  const handleFile = async (e) => {
    const file = e.target.files[0];
    if (!file || !onUpload) {
      return;
    }

    const localUrl = URL.createObjectURL(file);
    setPreview(localUrl);
    setUploading(true);

    try {
      const fd = new FormData();
      fd.append('file', file);
      const updated = await onUpload(fd);
      setPreview(resolveAssetUrl(updated.image_url) || localUrl);
    } catch {
      setPreview(imageUrl || null);
    } finally {
      setUploading(false);
      URL.revokeObjectURL(localUrl);
    }
  };

  return (
    <div
      className={`sidebar-avatar-wrap ${onUpload ? 'clickable' : ''}`}
      onClick={() => onUpload && fileRef.current?.click()}
      title={onUpload ? 'Click to change photo' : undefined}
    >
      {onUpload && (
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          style={{ display: 'none' }}
          onChange={handleFile}
        />
      )}
      <div className={`sidebar-avatar ${className}`}>
        {preview ? <img src={preview} alt={initials} className="sidebar-avatar-img" /> : initials}
      </div>
      {onUpload && (
        <div className="sidebar-avatar-badge">
          {uploading ? <Loader size={9} className="spin-anim" /> : <Camera size={9} />}
        </div>
      )}
    </div>
  );
}

function BrandBlock({ role }) {
  return (
    <div className="sidebar-brand">
      <div className="brand-mark">
        <img src={VoiceScoreLogo} alt="VoiceScore" className="brand-mark-img" />
      </div>
      <div className="brand-copy">
        <span className="brand-text">VoiceScore</span>
        <span className="brand-subtitle">Professional Voice Intelligence</span>
      </div>
      <span className={`brand-badge ${role === 'user' ? 'user-badge' : ''}`}>
        {role === 'user' ? 'téléop.' : role}
      </span>
    </div>
  );
}

function roleSection(pathname) {
  if (pathname.includes('/coaching')) {
    return {
      title: 'Coaching Matrix',
      label: 'Training lane',
      detail: 'Guided exercises and progression tracking for voice improvement.',
    };
  }
  if (pathname.includes('/analyze')) {
    return {
      title: 'Analysis Command',
      label: 'Live scoring',
      detail: 'Capture audio, run AI scoring and inspect full signal breakdowns.',
    };
  }
  if (pathname.includes('/users')) {
    return {
      title: 'Team Directory',
      label: 'People ops',
      detail: 'Manage users, administrators and managers from one unified workspace.',
    };
  }
  if (pathname.includes('/history')) {
    return {
      title: 'History Vault',
      label: 'Audit timeline',
      detail: 'Explore archived analyses, trends and longitudinal performance.',
    };
  }
  if (pathname.includes('/settings')) {
    return {
      title: 'Team Directory',
      label: 'People ops',
      detail: 'Settings now live inside the unified team administration page.',
    };
  }
  if (pathname.includes('/rag')) {
    return {
      title: 'AI Knowledge Center',
      label: 'Knowledge ops',
      detail: 'Manage RAG documents and public agent prompt instructions together.',
    };
  }
  if (pathname.includes('/agent-prompt')) {
    return {
      title: 'AI Knowledge Center',
      label: 'Prompt control',
      detail: 'Agent prompt controls now live with the knowledge base.',
    };
  }
  if (pathname.includes('/agent')) {
    return {
      title: 'AI Support Agent',
      label: 'Chat interface',
      detail: 'Talk to Alex, the AI agent powered by your organization knowledge base.',
    };
  }
  if (pathname.includes('/feedback')) {
    return {
      title: 'User Feedback',
      label: 'Quality review',
      detail: 'Browse ratings and comments submitted after AI agent interactions.',
    };
  }
  if (pathname.includes('/manager/knowledge')) {
    return {
      title: 'Knowledge Base',
      label: 'KB management',
      detail: 'Upload and manage the knowledge the AI agent draws from.',
    };
  }
  if (pathname.includes('/manager/dashboard')) {
    return {
      title: 'Manager Overview',
      label: 'Command center',
      detail: 'Monitor knowledge base health and user satisfaction at a glance.',
    };
  }
  if (pathname.includes('/teleoperators')) {
    return {
      title: 'Téléopérateur Analytics',
      label: 'Performance',
      detail: 'Rankings, analysis filters, and fine-tuning exports for voice and agent data.',
    };
  }
  if (pathname.includes('/tickets')) {
    return {
      title: 'Ticket Management',
      label: 'Support queue',
      detail: 'Assign, resolve and track support tickets across the engineering team.',
    };
  }
  if (pathname.includes('/availability')) {
    return {
      title: 'Marketplace Availability',
      label: 'Listings',
      detail: 'Set which téléopérateurs appear in the public marketplace and their rates.',
    };
  }
  if (pathname.includes('/desktop')) {
    return {
      title: 'Desktop Engine Usage',
      label: 'Telemetry',
      detail: 'Monitor live installations and engine sessions of Voice Mixer Professional.',
    };
  }
  return {
    title: 'Operations Overview',
    label: 'Command center',
    detail: 'Modern monitoring surface for customer support voice operations.',
  };
}

function ShellTopbar({ role }) {
  const location = useLocation();
  const section = roleSection(location.pathname);
  const [now, setNow] = React.useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const timeLabel = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(now);
  const dateLabel = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(now);

  return (
    <header className="shell-topbar">
      <div className="shell-topbar-copy">
        <span className="shell-topbar-label">{role === 'admin' ? 'Data Center Operations' : role === 'manager' ? 'Knowledge Management' : 'Téléopérateur Workspace'}</span>
        <h1 className="shell-topbar-title">{section.title}</h1>
        <p className="shell-topbar-subtitle">{section.detail}</p>
      </div>
      <div className="shell-topbar-actions">
        <div className="shell-topbar-stack">
          <span className="shell-topbar-stack-label">
            <Clock3 size={13} />
            Local cycle
          </span>
          <strong className="shell-topbar-value">{timeLabel}</strong>
          <span className="shell-topbar-stack-meta">{dateLabel}</span>
        </div>
        <div className="shell-topbar-stack">
          <span className="shell-topbar-stack-label">
            {role === 'admin' ? <ShieldCheck size={13} /> : <Activity size={13} />}
            {section.label}
          </span>
          <strong className="shell-topbar-value">{role === 'admin' ? 'Protected' : role === 'manager' ? 'Active' : 'Live'}</strong>
          <span className="shell-topbar-stack-meta">{role === 'admin' ? 'Audit fabric active' : role === 'manager' ? 'KB synchronized' : 'Station synced'}</span>
        </div>
        <button className="shell-topbar-icon" type="button" aria-label="Interface presets">
          <SlidersHorizontal size={16} />
        </button>
        <button className="shell-topbar-icon" type="button" aria-label="Smart hints">
          <Sparkles size={16} />
        </button>
      </div>
    </header>
  );
}

function ShellStatusbar({ role }) {
  return (
    <footer className="shell-statusbar">
      <span>{role === 'admin' ? 'Supervisor layer online' : role === 'manager' ? 'Manager station online' : 'Téléopérateur station online'}</span>
      <span className="active">{role === 'admin' ? 'Audit protection enabled' : role === 'manager' ? 'Knowledge base active' : 'Analysis engine armed'}</span>
      <span>{role === 'admin' ? 'Identity controls synchronized' : role === 'manager' ? 'Feedback stream synchronized' : 'Coaching stream synchronized'}</span>
      <span className="status-end">{role === 'admin' ? 'Core latency 14ms' : 'Session queue nominal'}</span>
    </footer>
  );
}

function AdminSidebar() {
  const { adminUser, logoutAdmin, updateAdminUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const links = [
    { to: '/admin/dashboard',     icon: Home,       label: 'Overview' },
    { to: '/admin/users',         icon: Users,      label: 'Team' },
    { to: '/admin/teleoperators', icon: TrendingUp, label: 'Analytics' },
    { to: '/admin/history',       icon: History,    label: 'Audit' },
    { to: '/admin/rag',           icon: BookOpen,   label: 'AI Knowledge' },
    { to: '/admin/desktop',       icon: Monitor,    label: 'Desktop' },
    { to: '/admin/marketplace',   icon: ShoppingBag, label: 'Marketplace' },
  ];

  const handleAdminImageUpload = async (fd) => {
    const res = await uploadAdminImage(adminUser.id, fd);
    updateAdminUser(res.data);
    return res.data;
  };

  return (
    <aside className="sidebar">
      <BrandBlock role="admin" />
      <nav className="sidebar-nav">
        {links.map((link) => {
          const Icon = link.icon;
          return (
            <Link
              key={link.to}
              to={link.to}
              className={`nav-item ${location.pathname.startsWith(link.to) ? 'active' : ''}`}
            >
              <Icon className="nav-icon" />
              <span>{link.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="sidebar-footer">
        <div className="sidebar-user-info">
          <SidebarAvatar
            imageUrl={resolveAssetUrl(adminUser?.image_url)}
            initials={`${adminUser?.first_name?.[0] ?? ''}${adminUser?.last_name?.[0] ?? ''}`}
            className="admin-av"
            onUpload={handleAdminImageUpload}
          />
          <div>
            <div className="sidebar-name">{adminUser?.first_name} {adminUser?.last_name}</div>
            <div className="sidebar-role">Administrator</div>
          </div>
        </div>
        <div className="sidebar-status-card">
          <span className="sidebar-status-label">Rack A1</span>
          <strong>Control stack online</strong>
          <p>Monitoring users, audits and scoring traffic from a single command surface.</p>
        </div>
        <button className="logout-btn" onClick={() => { logoutAdmin(); navigate('/login'); }}>
          <LogOut size={16} />
          Logout
        </button>
      </div>
    </aside>
  );
}

function ManagerSidebar() {
  const { managerUser, logoutManager } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const links = [
    { to: '/manager/dashboard',     icon: Home,               label: 'Overview' },
    { to: '/manager/teleoperators', icon: TrendingUp,         label: 'Analytics' },
    { to: '/manager/tickets',       icon: Ticket,             label: 'Tickets' },
    { to: '/manager/availability',  icon: Globe,              label: 'Marketplace' },
    { to: '/manager/knowledge',     icon: BookOpen,           label: 'Knowledge' },
    { to: '/manager/feedback',      icon: MessageSquareHeart, label: 'Feedback' },
    { to: '/manager/agent',         icon: Bot,                label: 'Test Agent' },
  ];

  return (
    <aside className="sidebar manager-sidebar">
      <BrandBlock role="manager" />
      <nav className="sidebar-nav">
        {links.map((link) => {
          const Icon = link.icon;
          return (
            <Link
              key={link.to}
              to={link.to}
              className={`nav-item ${location.pathname.startsWith(link.to) ? 'active' : ''}`}
            >
              <Icon className="nav-icon" />
              <span>{link.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="sidebar-footer">
        <div className="sidebar-user-info">
          <SidebarAvatar
            imageUrl={null}
            initials={`${managerUser?.first_name?.[0] ?? ''}${managerUser?.last_name?.[0] ?? ''}`}
            className="manager-av"
          />
          <div>
            <div className="sidebar-name">{managerUser?.first_name} {managerUser?.last_name}</div>
            <div className="sidebar-role">Manager</div>
          </div>
        </div>
        <div className="sidebar-status-card">
          <span className="sidebar-status-label">Knowledge Hub</span>
          <strong>Agent management active</strong>
          <p>Manage knowledge, review feedback and test the AI agent.</p>
        </div>
        <button className="logout-btn" onClick={() => { logoutManager(); navigate('/login'); }}>
          <LogOut size={16} />
          Logout
        </button>
      </div>
    </aside>
  );
}

function TeleopSidebar() {
  const { currentUser, logoutUser, updateCurrentUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const links = [
    { to: '/teleoperateur/dashboard', icon: Home,     label: 'Overview' },
    { to: '/teleoperateur/coaching',  icon: Trophy,   label: 'Coaching' },
    { to: '/teleoperateur/analyze',   icon: Mic2,     label: 'Analysis' },
    { to: '/teleoperateur/history',   icon: BarChart3, label: 'History' },
    { to: '/teleoperateur/tickets',   icon: Ticket,   label: 'Tickets' },
    { to: '/teleoperateur/agent',     icon: Bot,      label: 'AI Agent' },
    { to: '/teleoperateur/messages',  icon: MessageSquareHeart, label: 'Messages' },
  ];

  const handleUserImageUpload = async (fd) => {
    const res = await uploadMyImage(fd);
    updateCurrentUser(res.data);
    return res.data;
  };

  return (
    <aside className="sidebar user-sidebar">
      <BrandBlock role="user" />
      <nav className="sidebar-nav">
        {links.map((link) => {
          const Icon = link.icon;
          return (
            <Link
              key={link.to}
              to={link.to}
              className={`nav-item ${location.pathname.startsWith(link.to) ? 'active' : ''}`}
            >
              <Icon className="nav-icon" />
              <span>{link.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="sidebar-footer">
        <div className="sidebar-user-info">
          <SidebarAvatar
            imageUrl={resolveAssetUrl(currentUser?.image_url)}
            initials={`${currentUser?.first_name?.[0] ?? ''}${currentUser?.last_name?.[0] ?? ''}`}
            className="user-av"
            onUpload={handleUserImageUpload}
          />
          <div>
            <div className="sidebar-name">{currentUser?.first_name} {currentUser?.last_name}</div>
            <div className="sidebar-role">{currentUser?.job_title || 'Téléopérateur'}</div>
          </div>
        </div>
        <div className="sidebar-status-card">
          <span className="sidebar-status-label">Channel B4</span>
          <strong>Voice workflow armed</strong>
          <p>Run analyses, inspect metrics and keep training steps aligned with recent scores.</p>

        </div>
        <button className="logout-btn" onClick={() => { logoutUser(); navigate('/login'); }}>
          <LogOut size={16} />
          Logout
        </button>
      </div>
    </aside>
  );
}

function UserSidebar() {
  const { clientUser, logoutClient } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const links = [
    { to: '/user/dashboard', icon: Home,     label: 'Overview' },
    { to: '/user/messages',  icon: MessageSquareHeart, label: 'Messages' },
    { to: '/user/agent',     icon: Bot,      label: 'AI Agent' },
  ];

  return (
    <aside className="sidebar user-sidebar">
      <BrandBlock role="user" />
      <nav className="sidebar-nav">
        {links.map((link) => {
          const Icon = link.icon;
          return (
            <Link
              key={link.to}
              to={link.to}
              className={`nav-item ${location.pathname.startsWith(link.to) ? 'active' : ''}`}
            >
              <Icon className="nav-icon" />
              <span>{link.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="sidebar-footer">
        <div className="sidebar-user-info">
          <SidebarAvatar
            imageUrl={null}
            initials={`${clientUser?.name?.[0] ?? ''}`}
            className="user-av"
          />
          <div>
            <div className="sidebar-name">{clientUser?.name}</div>
            <div className="sidebar-role">Client</div>
          </div>
        </div>
        <div className="sidebar-status-card">
          <span className="sidebar-status-label">Marketplace</span>
          <strong>Client Portal</strong>
          <p>Access operator listings and direct messages.</p>
        </div>
        <button className="logout-btn" onClick={() => { logoutClient(); navigate('/login'); }}>
          <LogOut size={16} />
          Logout
        </button>
      </div>
    </aside>
  );
}

function AdminLayout({ children }) {
  return (
    <div className="app-layout admin-shell">
      <AdminSidebar />
      <div className="shell-main">
        <ShellTopbar role="admin" />
        <main className="main-content">{children}</main>
        <ShellStatusbar role="admin" />
      </div>
    </div>
  );
}

function ManagerLayout({ children }) {
  return (
    <div className="app-layout manager-shell">
      <ManagerSidebar />
      <div className="shell-main">
        <ShellTopbar role="manager" />
        <main className="main-content">{children}</main>
        <ShellStatusbar role="manager" />
      </div>
    </div>
  );
}

function TeleopLayout({ children }) {
  return (
    <div className="app-layout user-shell">
      <TeleopSidebar />
      <div className="shell-main">
        <ShellTopbar role="user" />
        <main className="main-content">{children}</main>
        <ShellStatusbar role="user" />
      </div>
    </div>
  );
}

function UserLayout({ children }) {
  return (
    <div className="app-layout user-shell">
      <UserSidebar />
      <div className="shell-main">
        <ShellTopbar role="user" />
        <main className="main-content">{children}</main>
        <ShellStatusbar role="user" />
      </div>
    </div>
  );
}

function RequireAdmin({ children }) {
  const { adminUser } = useAuth();
  return adminUser ? children : <Navigate to="/login" replace />;
}

function RequireManager({ children }) {
  const { managerUser } = useAuth();
  return managerUser ? children : <Navigate to="/login" replace />;
}

function RequireTeleop({ children }) {
  const { currentUser } = useAuth();
  return currentUser ? children : <Navigate to="/login" replace />;
}

function RequireUser({ children }) {
  const { clientUser } = useAuth();
  return clientUser ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/login/admin" element={<LoginAdmin />} />
          <Route path="/login/manager" element={<LoginManager />} />
          <Route path="/login/agent" element={<LoginAgent />} />
          <Route path="/login/client" element={<LoginClient />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route path="/admin/dashboard" element={<RequireAdmin><AdminLayout><AdminDashboard /></AdminLayout></RequireAdmin>} />
          <Route path="/admin/users" element={<RequireAdmin><AdminLayout><AdminTeam /></AdminLayout></RequireAdmin>} />
          <Route path="/admin/users/:id" element={<RequireAdmin><AdminLayout><AdminUserDetail /></AdminLayout></RequireAdmin>} />
          <Route path="/admin/history" element={<RequireAdmin><AdminLayout><AdminHistory /></AdminLayout></RequireAdmin>} />
          <Route path="/admin/settings" element={<RequireAdmin><Navigate to="/admin/users" replace /></RequireAdmin>} />
          <Route path="/admin/rag"                  element={<RequireAdmin><AdminLayout><AdminKnowledge /></AdminLayout></RequireAdmin>} />
          <Route path="/admin/agent-prompt"         element={<RequireAdmin><Navigate to="/admin/rag" replace /></RequireAdmin>} />
          <Route path="/admin/tickets"              element={<RequireAdmin><Navigate to="/admin/dashboard" replace /></RequireAdmin>} />
          <Route path="/admin/teleoperators"        element={<RequireAdmin><AdminLayout><TeleoperatorsPage /></AdminLayout></RequireAdmin>} />
          <Route path="/admin/teleoperators/:id"    element={<RequireAdmin><AdminLayout><TeleoperatorDetailPage /></AdminLayout></RequireAdmin>} />
          <Route path="/admin/desktop"              element={<RequireAdmin><AdminLayout><AdminDesktopUsage /></AdminLayout></RequireAdmin>} />
          <Route path="/admin/marketplace"           element={<RequireAdmin><AdminLayout><AdminMarketplace /></AdminLayout></RequireAdmin>} />

          <Route path="/manager/dashboard"          element={<RequireManager><ManagerLayout><ManagerDashboard /></ManagerLayout></RequireManager>} />
          <Route path="/manager/knowledge"          element={<RequireManager><ManagerLayout><ManagerKnowledge /></ManagerLayout></RequireManager>} />
          <Route path="/manager/feedback"           element={<RequireManager><ManagerLayout><ManagerFeedback /></ManagerLayout></RequireManager>} />
          <Route path="/manager/agent"              element={<RequireManager><ManagerLayout><ManagerAgent /></ManagerLayout></RequireManager>} />
          <Route path="/manager/tickets"            element={<RequireManager><ManagerLayout><ManagerTickets /></ManagerLayout></RequireManager>} />
          <Route path="/manager/availability"       element={<RequireManager><ManagerLayout><ManagerAvailability /></ManagerLayout></RequireManager>} />
          <Route path="/manager/teleoperators"      element={<RequireManager><ManagerLayout><TeleoperatorsPage /></ManagerLayout></RequireManager>} />
          <Route path="/manager/teleoperators/:id"  element={<RequireManager><ManagerLayout><TeleoperatorDetailPage /></ManagerLayout></RequireManager>} />

          <Route path="/teleoperateur/dashboard"             element={<RequireTeleop><TeleopLayout><TeleopDashboard /></TeleopLayout></RequireTeleop>} />
          <Route path="/teleoperateur/coaching"              element={<RequireTeleop><TeleopLayout><TeleopCoaching /></TeleopLayout></RequireTeleop>} />
          <Route path="/teleoperateur/analyze"               element={<RequireTeleop><TeleopLayout><TeleopAnalyze /></TeleopLayout></RequireTeleop>} />
          <Route path="/teleoperateur/history"               element={<RequireTeleop><TeleopLayout><TeleopHistory /></TeleopLayout></RequireTeleop>} />
          <Route path="/teleoperateur/tickets"               element={<RequireTeleop><TeleopLayout><TeleopTickets /></TeleopLayout></RequireTeleop>} />
          <Route path="/teleoperateur/agent"                 element={<RequireTeleop><TeleopLayout><TeleopAgent /></TeleopLayout></RequireTeleop>} />
          <Route path="/teleoperateur/messages"              element={<RequireTeleop><TeleopLayout><TeleopMessages /></TeleopLayout></RequireTeleop>} />

          {/* ── Client (User) ── */}
          <Route path="/user/dashboard"                      element={<RequireUser><UserLayout><UserDashboard /></UserLayout></RequireUser>} />
          <Route path="/user/messages"                       element={<RequireUser><UserLayout><UserMessages /></UserLayout></RequireUser>} />
          <Route path="/user/agent"                          element={<RequireUser><UserLayout><UserAgent /></UserLayout></RequireUser>} />

          {/* ── Public marketplace (no auth) ── */}
          <Route path="/agent"                      element={<MarketplaceAgent normalUser />} />
          <Route path="/marketplace"                element={<MarketplacePage />} />
          <Route path="/marketplace/agent"          element={<MarketplaceAgent />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
