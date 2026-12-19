import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Edit3,
  Globe,
  Loader,
  RefreshCw,
  Save,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteMarketplaceListing,
  getMarketplaceListings,
  setMarketplaceAvailability,
} from '../api/adminApi';

const SPECIALIZATIONS = [
  'Technical Support', 'Billing', 'Sales', 'Onboarding',
  'Complaints', 'Returns', 'General Support', 'VIP Service',
];
const LANGUAGES = ['French', 'Arabic', 'English', 'Spanish', 'German'];
const CURRENCIES = ['MAD', 'EUR', 'USD', 'GBP'];

function ListingCard({ item, onSaved, onDeleted }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    is_available: item.is_available,
    hourly_rate: item.hourly_rate || '',
    currency: item.currency || 'MAD',
    bio: item.bio || '',
    specializations: item.specializations || [],
    languages: item.languages || [],
  });

  const toggleChip = (field, value) =>
    setForm((f) => ({
      ...f,
      [field]: f[field].includes(value)
        ? f[field].filter((v) => v !== value)
        : [...f[field], value],
    }));

  const save = async () => {
    setSaving(true);
    try {
      await setMarketplaceAvailability(item.id, {
        ...form,
        hourly_rate: form.hourly_rate ? Number(form.hourly_rate) : null,
      });
      setEditing(false);
      onSaved();
    } catch { /* handled by caller */ }
    finally { setSaving(false); }
  };

  const remove = async () => {
    if (!window.confirm(`Remove the listing for ${item.first_name} ${item.last_name}?`)) return;
    setSaving(true);
    try {
      await deleteMarketplaceListing(item.id);
      onDeleted();
    } catch { /* */ }
    finally { setSaving(false); }
  };

  return (
    <div className="admin-marketplace-card">
      <div className="admin-marketplace-card-header">
        <div className="admin-marketplace-avatar">
          {item.first_name?.[0]}{item.last_name?.[0]}
        </div>
        <div className="admin-marketplace-info">
          <strong>{item.first_name} {item.last_name}</strong>
          <span>{item.job_title || 'Teleoperator'}</span>
        </div>
        <span className={`admin-marketplace-badge ${form.is_available ? 'available' : 'unavailable'}`}>
          {form.is_available ? 'Available' : 'Unavailable'}
        </span>
        <div className="admin-marketplace-card-actions">
          <button className="admin-btn admin-btn-secondary" onClick={() => setEditing((e) => !e)} type="button">
            {editing ? <X size={14} /> : <Edit3 size={14} />}
            {editing ? 'Close' : 'Edit'}
          </button>
          {item.listing_id && (
            <button className="admin-btn admin-marketplace-delete-btn" onClick={remove} disabled={saving} type="button">
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>

      {!editing && (form.bio || form.specializations.length > 0 || form.hourly_rate) && (
        <div className="admin-marketplace-summary">
          {form.hourly_rate && (
            <span className="admin-marketplace-rate">{form.hourly_rate} {form.currency}/h</span>
          )}
          {form.specializations.map((s) => (
            <span key={s} className="admin-marketplace-chip spec">{s}</span>
          ))}
          {form.languages.map((l) => (
            <span key={l} className="admin-marketplace-chip lang"><Globe size={10} /> {l}</span>
          ))}
        </div>
      )}

      {editing && (
        <div className="admin-marketplace-edit">
          <div className="admin-marketplace-toggle-row">
            <button
              type="button"
              className={`admin-btn ${form.is_available ? 'admin-btn-primary' : 'admin-btn-secondary'}`}
              onClick={() => setForm((f) => ({ ...f, is_available: true }))}
            >
              <Check size={13} /> Available
            </button>
            <button
              type="button"
              className={`admin-btn ${!form.is_available ? 'admin-btn-primary' : 'admin-btn-secondary'}`}
              onClick={() => setForm((f) => ({ ...f, is_available: false }))}
            >
              <X size={13} /> Unavailable
            </button>
          </div>

          <div className="admin-marketplace-rate-row">
            <label className="admin-field">
              <span>Hourly rate</span>
              <input
                type="number"
                placeholder="0.00"
                value={form.hourly_rate}
                onChange={(e) => setForm((f) => ({ ...f, hourly_rate: e.target.value }))}
              />
            </label>
            <label className="admin-field">
              <span>Currency</span>
              <select value={form.currency} onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}>
                {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
          </div>

          <label className="admin-field">
            <span>Biography</span>
            <textarea
              rows={3}
              placeholder="Short introduction..."
              value={form.bio}
              onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
            />
          </label>

          <div className="admin-field">
            <span>Specializations</span>
            <div className="admin-marketplace-chips">
              {SPECIALIZATIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`admin-marketplace-chip-btn ${form.specializations.includes(s) ? 'active' : ''}`}
                  onClick={() => toggleChip('specializations', s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="admin-field">
            <span>Languages</span>
            <div className="admin-marketplace-chips">
              {LANGUAGES.map((l) => (
                <button
                  key={l}
                  type="button"
                  className={`admin-marketplace-chip-btn lang ${form.languages.includes(l) ? 'active' : ''}`}
                  onClick={() => toggleChip('languages', l)}
                >
                  <Globe size={11} /> {l}
                </button>
              ))}
            </div>
          </div>

          <div className="admin-marketplace-edit-actions">
            <button className="admin-btn admin-btn-primary" onClick={save} disabled={saving} type="button">
              {saving ? <Loader size={14} className="spin-anim" /> : <Save size={14} />}
              {saving ? 'Saving...' : 'Save listing'}
            </button>
            <button className="admin-btn admin-btn-secondary" onClick={() => setEditing(false)} type="button">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminMarketplace() {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    getMarketplaceListings()
      .then((r) => setListings(r.data))
      .catch(() => setListings([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const available = listings.filter((l) => l.is_available).length;
  const unavailable = listings.length - available;
  const withListing = listings.filter((l) => l.listing_id).length;

  return (
    <div className="admin-page">
      <header className="ak-header">
        <div className="ak-header-left">
          <div className="ak-header-icon"><ShoppingBag size={20} /></div>
          <div>
            <h1>Marketplace Catalogue</h1>
            <p>Manage teleoperator listings shown in the public marketplace.</p>
          </div>
        </div>
        <button className="admin-btn admin-btn-secondary" onClick={load} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin-anim' : ''} />
          Refresh
        </button>
      </header>

      <div className="ak-stats">
        <div className="ak-stat">
          <ShoppingBag size={16} />
          <strong>{listings.length}</strong>
          <span>Teleoperators</span>
        </div>
        <div className="ak-stat">
          <Check size={16} />
          <strong>{available}</strong>
          <span>Available</span>
        </div>
        <div className="ak-stat">
          <X size={16} />
          <strong>{unavailable}</strong>
          <span>Unavailable</span>
        </div>
        <div className="ak-stat">
          <Globe size={16} />
          <strong>{withListing}</strong>
          <span>Published</span>
        </div>
      </div>

      {loading && (
        <div className="admin-empty-state">
          <Loader size={24} className="spin-anim" />
        </div>
      )}

      {!loading && listings.length === 0 && (
        <div className="admin-empty-state" style={{ minHeight: 240 }}>
          <ShoppingBag size={36} />
          <strong>No teleoperators found</strong>
          <p>Create teleoperator accounts first, then configure their marketplace listings here.</p>
        </div>
      )}

      {!loading && listings.length > 0 && (
        <div className="admin-marketplace-list">
          {listings.map((item) => (
            <ListingCard
              key={item.id}
              item={item}
              onSaved={load}
              onDeleted={load}
            />
          ))}
        </div>
      )}
    </div>
  );
}
