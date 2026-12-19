import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Briefcase,
  Check,
  Eye,
  Mail,
  MapPin,
  Plus,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  createAdmin,
  createManager,
  createUser,
  deleteAdmin,
  deleteManager,
  deleteUser,
  getAdmins,
  getManagers,
  getUsers,
} from '../api/adminApi';
import { useAuth } from '../../../shared/auth/AuthContext';

const EMPTY_USER_FORM = {
  cin: '',
  first_name: '',
  last_name: '',
  email: '',
  password: '',
  job_title: '',
  state: '',
  city: '',
  age: '',
  gender: '',
  role: 'teleoperateur',
};

const EMPTY_STAFF_FORM = {
  cin: '',
  first_name: '',
  last_name: '',
  email: '',
  password: '',
  job_title: '',
  state: '',
  city: '',
  age: '',
  gender: '',
};

function initials(row) {
  return `${row.first_name?.[0] || ''}${row.last_name?.[0] || ''}` || 'VS';
}

function PersonModal({ title, mode, onClose, onCreate }) {
  const [form, setForm] = useState(mode === 'user' ? EMPTY_USER_FORM : EMPTY_STAFF_FORM);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await onCreate({ ...form, age: form.age ? parseInt(form.age, 10) : null });
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to create account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-modal-overlay" onClick={onClose}>
      <div className="admin-modal" onClick={(event) => event.stopPropagation()}>
        <div className="admin-modal-head">
          <div>
            <span className="admin-section-label">New account</span>
            <h2>{title}</h2>
          </div>
          <button className="admin-icon-btn" type="button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="admin-form-grid">
            {[
              ['cin', 'CIN *'],
              ['first_name', 'First name *'],
              ['last_name', 'Last name *'],
              ['email', 'Email *'],
              ['password', 'Password *'],
              ['job_title', 'Job title'],
              ['state', 'State'],
              ['city', 'City'],
              ['age', 'Age'],
            ].map(([key, label]) => (
              <label key={key} className="admin-field">
                <span>{label}</span>
                <input
                  type={key === 'password' ? 'password' : key === 'age' ? 'number' : 'text'}
                  value={form[key]}
                  onChange={(event) => set(key, event.target.value)}
                  required={['cin', 'first_name', 'last_name', 'email', 'password'].includes(key)}
                />
              </label>
            ))}
            <label className="admin-field">
              <span>Gender</span>
              <select value={form.gender} onChange={(event) => set('gender', event.target.value)}>
                <option value="">Select</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </label>
            {mode === 'user' && (
              <label className="admin-field">
                <span>Account type</span>
                <select value={form.role} onChange={(event) => set('role', event.target.value)}>
                  <option value="teleoperateur">Teleoperator</option>
                  <option value="user">Agent only</option>
                </select>
              </label>
            )}
          </div>
          {error && <div className="admin-alert error">{error}</div>}
          <div className="admin-modal-actions">
            <button className="admin-btn admin-btn-secondary" type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="admin-btn admin-btn-primary" type="submit" disabled={loading}>
              {loading ? 'Creating...' : 'Create'}
              {!loading && <Check size={16} />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function AdminTeam() {
  const { adminUser } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [managers, setManagers] = useState([]);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null);

  const loadAll = () => {
    getUsers().then((r) => setUsers(r.data)).catch(() => {});
    getAdmins().then((r) => setAdmins(r.data)).catch(() => {});
    getManagers().then((r) => setManagers(r.data)).catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, []);

  const activeRows = tab === 'users' ? users : tab === 'admins' ? admins : managers;
  const filtered = useMemo(() => {
    const needle = search.toLowerCase();
    return activeRows.filter((row) =>
      `${row.first_name || ''} ${row.last_name || ''} ${row.email || ''} ${row.cin || ''} ${row.job_title || ''}`
        .toLowerCase()
        .includes(needle)
    );
  }, [activeRows, search]);

  const createForModal = async (payload) => {
    if (modal === 'user') await createUser(payload);
    if (modal === 'admin') await createAdmin({ ...payload, role: 'admin' });
    if (modal === 'manager') await createManager(payload);
    loadAll();
  };

  const removeRow = async (row) => {
    const label = `${row.first_name} ${row.last_name}`;
    if (!window.confirm(`Remove ${label}?`)) return;
    if (tab === 'users') await deleteUser(row.id);
    if (tab === 'admins') await deleteAdmin(row.id);
    if (tab === 'managers') await deleteManager(row.id);
    loadAll();
  };

  const modalTitle = modal === 'user' ? 'Create support user' : modal === 'admin' ? 'Create administrator' : 'Create manager';

  return (
    <div className="admin-page admin-team-page">
      <section className="admin-page-hero compact">
        <div>
          <span className="admin-kicker">
            <Users size={16} />
            Team administration
          </span>
          <h1>People, roles and access in one place.</h1>
          <p>Create operators, managers and administrators without jumping between separate pages.</p>
        </div>
        <button
          className="admin-btn admin-btn-primary"
          onClick={() => setModal(tab === 'users' ? 'user' : tab === 'admins' ? 'admin' : 'manager')}
        >
          <Plus size={17} />
          Add account
        </button>
      </section>

      <section className="admin-stat-grid three">
        <article className="admin-stat-card blue"><Users size={22} /><div><strong>{users.length}</strong><span>Agents</span></div></article>
        <article className="admin-stat-card indigo"><Shield size={22} /><div><strong>{admins.length}</strong><span>Admins</span></div></article>
        <article className="admin-stat-card cyan"><Briefcase size={22} /><div><strong>{managers.length}</strong><span>Managers</span></div></article>
      </section>

      <section className="admin-panel">
        <div className="admin-toolbar">
          <div className="admin-tabs">
            <button className={tab === 'users' ? 'active' : ''} onClick={() => setTab('users')} type="button">Agents</button>
            <button className={tab === 'admins' ? 'active' : ''} onClick={() => setTab('admins')} type="button">Admins</button>
            <button className={tab === 'managers' ? 'active' : ''} onClick={() => setTab('managers')} type="button">Managers</button>
          </div>
          <label className="admin-search">
            <Search size={17} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search team..." />
          </label>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Location</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.id}>
                  <td>
                    <div className="admin-person-cell">
                      <span className="admin-avatar">{initials(row)}</span>
                      <div>
                        <strong>{row.first_name} {row.last_name}</strong>
                        <small>{row.cin || 'No CIN'}</small>
                      </div>
                    </div>
                  </td>
                  <td><Mail size={14} /> {row.email}</td>
                  <td>{row.job_title || row.role || (tab === 'admins' ? 'Administrator' : 'Manager')}</td>
                  <td><MapPin size={14} /> {[row.city, row.state].filter(Boolean).join(', ') || 'Not set'}</td>
                  <td>
                    <div className="admin-row-actions">
                      {tab === 'users' && (
                        <button className="admin-icon-btn" onClick={() => navigate(`/admin/users/${row.id}`)} type="button" aria-label="View">
                          <Eye size={16} />
                        </button>
                      )}
                      {row.email !== adminUser?.email ? (
                        <button className="admin-icon-btn danger" onClick={() => removeRow(row)} type="button" aria-label="Remove">
                          <Trash2 size={16} />
                        </button>
                      ) : (
                        <span className="admin-current-pill">You</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={5}>
                    <div className="admin-empty-state">
                      <UserPlus size={26} />
                      <strong>No accounts found</strong>
                      <p>Try a different search or add a new account.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {modal && (
        <PersonModal
          title={modalTitle}
          mode={modal === 'user' ? 'user' : 'staff'}
          onClose={() => setModal(null)}
          onCreate={createForModal}
        />
      )}
    </div>
  );
}
