// Adminusers.js
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getUsers, createUser, deleteUser } from '../api/adminApi';
import { Search, UserPlus, Eye, Trash2, X, Check, MapPin, Briefcase, Mail } from 'lucide-react';

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    cin: '', first_name: '', last_name: '', email: '', password: '',
    job_title: '', state: '', city: '', age: '', gender: '', role: 'teleoperateur',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const load = () => getUsers().then(r => setUsers(r.data));
  useEffect(() => { load(); }, []);

  const filtered = users.filter(u =>
    `${u.first_name} ${u.last_name} ${u.email} ${u.cin}`
      .toLowerCase().includes(search.toLowerCase())
  );

  const handleCreate = async (e) => {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      await createUser({ ...form, age: form.age ? parseInt(form.age) : null });
      setShowModal(false);
      setForm({
        cin: '', first_name: '', last_name: '', email: '', password: '',
        job_title: '', state: '', city: '', age: '', gender: '', role: 'teleoperateur',
      });
      load();
    } catch (err) {
      setError(err.response?.data?.detail || 'Error creating user');
    } finally { setLoading(false); }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete ${name}? This will also delete all their analyses.`)) return;
    try { await deleteUser(id); load(); }
    catch (err) { alert(err.response?.data?.detail || 'Error deleting user'); }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Users</h1>
          <p className="page-subtitle">{users.length} registered users</p>
        </div>
        <button className="btn-primary" onClick={() => setShowModal(true)}>
          <UserPlus size={18} />
          Add User
        </button>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="search-wrapper">
            <Search size={18} className="search-icon" />
            <input className="search-input" placeholder="Search by name, email, CIN..."
              value={search} onChange={e => setSearch(e.target.value)} />
          </div>
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>CIN</th>
              <th>Email</th>
              <th>Job Title</th>
              <th>Role</th>
              <th>Location</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(u => (
              <tr key={u.id}>
                <td>
                  <div className="user-cell">
                    <div className="user-avatar">
                      {u.first_name[0]}{u.last_name[0]}
                    </div>
                    <div>
                      <div>{u.first_name} {u.last_name}</div>
                      {u.job_title && (
                        <div className="text-muted small">
                          <Briefcase size={12} />
                          {u.job_title}
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="text-muted">{u.cin}</td>
                <td>
                  <div className="flex gap-8">
                    <Mail size={14} />
                    {u.email}
                  </div>
                </td>
                <td className="text-muted">{u.job_title || '—'}</td>
                <td className="text-muted small">{u.role || 'teleoperateur'}</td>
                <td className="text-muted">
                  {u.city || u.state ? (
                    <div className="flex gap-8">
                      <MapPin size={14} />
                      {[u.city, u.state].filter(Boolean).join(', ')}
                    </div>
                  ) : '—'}
                </td>
                <td>
                  <div className="flex gap-8">
                    <button className="btn-link" onClick={() => navigate(`/admin/users/${u.id}`)}>
                      <Eye size={16} />
                    </button>
                    <button className="btn-link danger" onClick={() => handleDelete(u.id, `${u.first_name} ${u.last_name}`)}>
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr><td colSpan={7} className="empty-row">No users found</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Add New User</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreate}>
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
                      onChange={e => setForm({ ...form, [k]: e.target.value })}
                      required={['cin', 'first_name', 'last_name', 'email', 'password'].includes(k)}
                    />
                  </div>
                ))}
                <div className="form-group">
                  <label className="form-label">Gender</label>
                  <select className="form-input" value={form.gender}
                    onChange={e => setForm({ ...form, gender: e.target.value })}>
                    <option value="">Select</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Account type</label>
                  <select
                    className="form-input"
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                  >
                    <option value="teleoperateur">Téléopérateur (voice + coaching + agent)</option>
                    <option value="user">Agent only</option>
                  </select>
                </div>
              </div>
              {error && <div className="form-error">{error}</div>}
              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={loading}>
                  {loading ? 'Creating...' : 'Create User'}
                  {!loading && <Check size={16} />}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
