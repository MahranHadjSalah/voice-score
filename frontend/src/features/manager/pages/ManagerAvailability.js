import React, { useEffect, useState } from 'react';
import { Check, Edit3, Globe, RefreshCw, Save, X } from 'lucide-react';
import { getMarketplaceListings, setAvailability } from '../api/managerApi';

const SPECIALIZATIONS = [
  'Technical Support', 'Billing', 'Sales', 'Onboarding',
  'Complaints', 'Returns', 'General Support', 'VIP Service',
];
const LANGUAGES = ['French', 'Arabic', 'English', 'Spanish', 'German'];

function ListingRow({ item, onSave }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm]       = useState({
    is_available:    item.is_available,
    hourly_rate:     item.hourly_rate || '',
    currency:        item.currency || 'MAD',
    bio:             item.bio || '',
    specializations: item.specializations || [],
    languages:       item.languages || [],
  });
  const [busy, setBusy] = useState(false);

  const toggleSpec = (s) => setForm(f => ({
    ...f,
    specializations: f.specializations.includes(s)
      ? f.specializations.filter(x => x !== s)
      : [...f.specializations, s],
  }));

  const toggleLang = (l) => setForm(f => ({
    ...f,
    languages: f.languages.includes(l)
      ? f.languages.filter(x => x !== l)
      : [...f.languages, l],
  }));

  const save = async () => {
    setBusy(true);
    try {
      await onSave(item.id, { ...form, hourly_rate: form.hourly_rate ? Number(form.hourly_rate) : null });
      setEditing(false);
    } catch { }
    finally { setBusy(false); }
  };

  return (
    <div className="availability-row">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div className="user-avatar" style={{ width: 44, height: 44, flexShrink: 0 }}>
          {item.first_name?.[0]}{item.last_name?.[0]}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700 }}>{item.first_name} {item.last_name}</div>
          <div className="text-muted small">{item.job_title || 'Téléopérateur'}</div>
        </div>
        <span style={{
          padding: '3px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700,
          background: form.is_available ? '#10b98120' : '#6b728020',
          color: form.is_available ? '#10b981' : '#6b7280',
        }}>
          {form.is_available ? '● Available' : '○ Unavailable'}
        </span>
        <button className="btn btn-ghost btn-sm" onClick={() => setEditing(e => !e)}>
          {editing ? <X size={14} /> : <Edit3 size={14} />}
        </button>
      </div>

      {editing && (
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 14, borderTop: '1px solid var(--border-1)' }}>
          {/* Availability toggle */}
          <div style={{ display: 'flex', gap: 8 }}>
            <button className={`btn btn-sm ${form.is_available ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setForm(f => ({ ...f, is_available: true }))}>
              <Check size={13} /> Set Available
            </button>
            <button className={`btn btn-sm ${!form.is_available ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setForm(f => ({ ...f, is_available: false }))}>
              <X size={13} /> Set Unavailable
            </button>
          </div>

          {/* Rate */}
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="form-input" type="number" placeholder="Hourly rate"
              value={form.hourly_rate} onChange={e => setForm(f => ({ ...f, hourly_rate: e.target.value }))}
              style={{ width: 140 }} />
            <select className="form-input" style={{ width: 100 }} value={form.currency}
              onChange={e => setForm(f => ({ ...f, currency: e.target.value }))}>
              {['MAD','EUR','USD','GBP'].map(c => <option key={c}>{c}</option>)}
            </select>
          </div>

          {/* Bio */}
          <textarea className="form-input" rows={2} placeholder="Short bio / introduction"
            value={form.bio} onChange={e => setForm(f => ({ ...f, bio: e.target.value }))} />

          {/* Specializations */}
          <div>
            <div className="ticket-label" style={{ marginBottom: 6 }}>Specializations</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {SPECIALIZATIONS.map(s => (
                <button key={s}
                  onClick={() => toggleSpec(s)}
                  style={{
                    padding: '3px 10px', borderRadius: 12, fontSize: 12, cursor: 'pointer',
                    border: `1px solid ${form.specializations.includes(s) ? 'var(--accent)' : 'var(--border-1)'}`,
                    background: form.specializations.includes(s) ? 'var(--accent-dim)' : 'transparent',
                    color: form.specializations.includes(s) ? 'var(--accent)' : 'var(--text-2)',
                  }}>
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Languages */}
          <div>
            <div className="ticket-label" style={{ marginBottom: 6 }}>Languages</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {LANGUAGES.map(l => (
                <button key={l}
                  onClick={() => toggleLang(l)}
                  style={{
                    padding: '3px 10px', borderRadius: 12, fontSize: 12, cursor: 'pointer',
                    border: `1px solid ${form.languages.includes(l) ? '#8b5cf6' : 'var(--border-1)'}`,
                    background: form.languages.includes(l) ? '#8b5cf620' : 'transparent',
                    color: form.languages.includes(l) ? '#8b5cf6' : 'var(--text-2)',
                  }}>
                  <Globe size={10} style={{ marginRight: 3, display: 'inline', verticalAlign: 'middle' }} />{l}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary btn-sm" disabled={busy} onClick={save}>
              <Save size={13} /> {busy ? 'Saving…' : 'Save listing'}
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ManagerAvailability() {
  const [listings, setListings] = useState([]);
  const [loading, setLoading]   = useState(true);

  const load = () => {
    setLoading(true);
    getMarketplaceListings().then(r => setListings(r.data)).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleSave = async (userId, body) => {
    await setAvailability(userId, body);
    load();
  };

  const available   = listings.filter(l => l.is_available).length;
  const unavailable = listings.length - available;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Marketplace Availability</h1>
          <p className="page-subtitle">
            {available} available · {unavailable} unavailable · {listings.length} total
          </p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={load}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading && <div className="text-muted" style={{ padding: 24 }}>Loading…</div>}
        {!loading && !listings.length && (
          <div className="empty-state" style={{ padding: 48 }}>No téléopérateurs found.</div>
        )}
        {listings.map(item => (
          <ListingRow key={item.id} item={item} onSave={(_, body) => handleSave(item.id, body)} />
        ))}
      </div>
    </div>
  );
}
