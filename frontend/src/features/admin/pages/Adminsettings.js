import React, { useEffect, useState } from 'react';
import { Briefcase, RefreshCw, Shield } from 'lucide-react';
import {
  createAdmin, createManager,
  deleteAdmin, deleteManager,
  getAdmins, getManagers,
} from '../api/adminApi';
import { useAuth } from '../../../shared/auth/AuthContext';

const EMPTY_FORM = {
  cin: '', first_name: '', last_name: '', email: '',
  password: '', job_title: '', state: '', city: '', age: '', gender: '',
};

function StaffTable({ rows, currentEmail, onDelete, emptyLabel }) {
  return (
    <div className="card">
      <table className="table">
        <thead>
          <tr><th>Name</th><th>CIN</th><th>Email</th><th>Job Title</th><th>Actions</th></tr>
        </thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.id}>
              <td>
                <div className="user-cell">
                  <div className="user-avatar admin-av">{a.first_name[0]}{a.last_name[0]}</div>
                  <div>
                    <span>{a.first_name} {a.last_name}</span>
                    {a.email === currentEmail && (
                      <span className="tag tag-green" style={{ marginLeft: 6, fontSize: 10 }}>You</span>
                    )}
                  </div>
                </div>
              </td>
              <td className="text-muted">{a.cin}</td>
              <td>{a.email}</td>
              <td className="text-muted">{a.job_title || '—'}</td>
              <td>
                {a.email !== currentEmail ? (
                  <button
                    className="btn-link danger"
                    onClick={() => onDelete(a.id, `${a.first_name} ${a.last_name}`)}
                  >
                    Remove
                  </button>
                ) : (
                  <span className="text-muted small">Current account</span>
                )}
              </td>
            </tr>
          ))}
          {!rows.length && (
            <tr><td colSpan={5} className="empty-row">{emptyLabel}</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function CreateModal({ title, onClose, onCreate, loading, error }) {
  const [form, setForm] = useState({ ...EMPTY_FORM });

  const handleSubmit = (e) => { e.preventDefault(); onCreate(form); };
  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{title}</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            {[
              ['cin', 'CIN *'], ['first_name', 'First Name *'],
              ['last_name', 'Last Name *'], ['email', 'Email *'],
              ['password', 'Password *'], ['job_title', 'Job Title'],
              ['state', 'State'], ['city', 'City'], ['age', 'Age'],
            ].map(([k, l]) => (
              <div key={k} className="form-group">
                <label className="form-label">{l}</label>
                <input
                  className="form-input"
                  type={k === 'password' ? 'password' : k === 'age' ? 'number' : 'text'}
                  value={form[k]}
                  onChange={(e) => set(k, e.target.value)}
                  required={['cin', 'first_name', 'last_name', 'email', 'password'].includes(k)}
                />
              </div>
            ))}
            <div className="form-group">
              <label className="form-label">Gender</label>
              <select className="form-input" value={form.gender} onChange={(e) => set('gender', e.target.value)}>
                <option value="">Select</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </div>
          </div>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? <RefreshCw size={14} className="spin-anim" /> : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function AdminSettings() {
  const { adminUser } = useAuth();
  const [tab, setTab] = useState('admins');
  const [admins, setAdmins] = useState([]);
  const [managers, setManagers] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const loadAll = () => {
    getAdmins().then((r) => setAdmins(r.data)).catch(() => {});
    getManagers().then((r) => setManagers(r.data)).catch(() => {});
  };

  useEffect(() => { loadAll(); }, []);

  const handleCreateAdmin = async (form) => {
    setError(''); setLoading(true);
    try {
      await createAdmin({ ...form, age: form.age ? parseInt(form.age) : null, role: 'admin' });
      setShowModal(false); loadAll();
    } catch (err) {
      setError(err.response?.data?.detail || 'Error creating admin');
    } finally { setLoading(false); }
  };

  const handleCreateManager = async (form) => {
    setError(''); setLoading(true);
    try {
      await createManager({ ...form, age: form.age ? parseInt(form.age) : null });
      setShowModal(false); loadAll();
    } catch (err) {
      setError(err.response?.data?.detail || 'Error creating manager');
    } finally { setLoading(false); }
  };

  const handleDeleteAdmin = async (id, name) => {
    if (!window.confirm(`Remove admin ${name}?`)) return;
    try { await deleteAdmin(id); loadAll(); }
    catch (err) { alert(err.response?.data?.detail || 'Error'); }
  };

  const handleDeleteManager = async (id, name) => {
    if (!window.confirm(`Remove manager ${name}?`)) return;
    try { await deleteManager(id); loadAll(); }
    catch (err) { alert(err.response?.data?.detail || 'Error'); }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Staff Management</h1>
          <p className="page-subtitle">
            Manage administrator and manager accounts · {admins.length + managers.length} total
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => { setError(''); setShowModal(true); }}>
          + Add {tab === 'admins' ? 'Admin' : 'Manager'}
        </button>
      </div>

      {/* Tab bar */}
      <div className="rag-tabs" style={{ marginBottom: 20, background: 'var(--bg-2)', borderRadius: 12, padding: '6px 8px', border: '1px solid var(--border-1)' }}>
        <button
          className={`rag-tab ${tab === 'admins' ? 'active' : ''}`}
          onClick={() => setTab('admins')}
        >
          <Shield size={15} /> Admins ({admins.length})
        </button>
        <button
          className={`rag-tab ${tab === 'managers' ? 'active' : ''}`}
          onClick={() => setTab('managers')}
        >
          <Briefcase size={15} /> Managers ({managers.length})
        </button>
      </div>

      {tab === 'admins' && (
        <StaffTable
          rows={admins}
          currentEmail={adminUser?.email}
          onDelete={handleDeleteAdmin}
          emptyLabel="No admins found"
        />
      )}
      {tab === 'managers' && (
        <StaffTable
          rows={managers}
          currentEmail={null}
          onDelete={handleDeleteManager}
          emptyLabel="No managers yet — create one to manage the knowledge base"
        />
      )}

      {showModal && tab === 'admins' && (
        <CreateModal
          title="Add Administrator"
          onClose={() => setShowModal(false)}
          onCreate={handleCreateAdmin}
          loading={loading}
          error={error}
        />
      )}
      {showModal && tab === 'managers' && (
        <CreateModal
          title="Add Manager"
          onClose={() => setShowModal(false)}
          onCreate={handleCreateManager}
          loading={loading}
          error={error}
        />
      )}
    </div>
  );
}
