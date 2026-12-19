import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, Search, ShieldCheck } from 'lucide-react';
import Button from '../components/Button';
import { useAuth } from '../shared/auth/AuthContext';
import { configForPath, navGroups } from '../pages/pageData';

function initials(user) {
  const name = user?.name || user?.full_name || user?.email || 'VoiceScore';
  return name
    .split(/[ @._-]/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'VS';
}

function activeUser(auth) {
  return auth.adminUser || auth.managerUser || auth.currentUser || auth.clientUser || { name: 'Guest workspace', role: 'Preview' };
}

export default function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const auth = useAuth();
  const current = activeUser(auth);
  const config = configForPath(location.pathname);

  function logout() {
    auth.logoutAdmin();
    auth.logoutManager();
    auth.logoutUser();
    auth.logoutClient();
    navigate('/login');
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <NavLink className="brand" to="/">
          <span className="brand-mark"><ShieldCheck size={20} /></span>
          <span>
            <span className="brand-name">VoiceScore</span>
            <span className="brand-caption">Professional suite</span>
          </span>
        </NavLink>

        {navGroups.map((group) => (
          <nav className="sidebar-section" key={group.label} aria-label={group.label}>
            <div className="sidebar-label">{group.label}</div>
            {group.items.map(({ to, label, icon: Icon }) => (
              <NavLink className="nav-link" to={to} key={to}>
                <Icon size={17} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        ))}

        <div className="sidebar-footer">
          <div className="user-chip">
            <span className="avatar">{initials(current)}</span>
            <span className="user-meta">
              <span className="user-name">{current.name || current.email || 'Guest workspace'}</span>
              <span className="user-role">{config.role}</span>
            </span>
          </div>
          <Button variant="secondary" icon={LogOut} onClick={logout}>Sign out</Button>
        </div>
      </aside>

      <main className="main-shell">
        <header className="topbar">
          <div className="topbar-actions">
            <Button className="mobile-menu" variant="secondary" size="sm" icon={Menu}>Menu</Button>
            <div>
              <div className="topbar-title">{config.title}</div>
              <div className="brand-caption">{config.role} workspace</div>
            </div>
          </div>
          <div className="topbar-actions">
            <Button variant="secondary" size="sm" icon={Search}>Search</Button>
            <Button variant="accent" size="sm">New review</Button>
          </div>
        </header>
        <Outlet />
      </main>
    </div>
  );
}
