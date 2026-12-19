import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../../shared/auth/AuthContext';
import {
  ArrowRight, Bot, Languages, MessageCircle, Star, UserCheck, X,
} from 'lucide-react';
import { getPublicTeleoperateurs, sendDM, clientLogin, clientRegister, getDMThread } from '../api/marketplaceApi';
import VoiceScoreLogo from '../../../assest/Logo.png';

// ── Helpers ───────────────────────────────────────────────────────────────────

function StarRating({ value }) {
  const stars = Math.round(value || 0);
  return (
    <span style={{ display: 'inline-flex', gap: 2 }}>
      {[1,2,3,4,5].map(i => (
        <Star key={i} size={13} fill={i <= stars ? '#f59e0b' : 'none'} stroke="#f59e0b" />
      ))}
      {value && <span className="text-muted small" style={{ marginLeft: 4 }}>{value.toFixed(1)}</span>}
    </span>
  );
}

// ── Auth modal ────────────────────────────────────────────────────────────────

function AuthModal({ onClose }) {
  const { loginClient } = useAuth();
  const [tab, setTab]             = useState('login');
  const [email, setEmail]         = useState('');
  const [password, setPassword]   = useState('');
  const [name, setName]           = useState('');
  const [company, setCompany]     = useState('');
  const [error, setError]         = useState('');
  const [busy, setBusy]           = useState(false);

  const handle = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      let res;
      if (tab === 'login') {
        res = await clientLogin(email, password);
      } else {
        res = await clientRegister({ name, email, password, company });
      }
      loginClient(res.data.access_token, res.data.client);
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: 400 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Client Account</h2>
          <button className="btn-icon" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="rag-tabs" style={{ marginBottom: 20 }}>
          <button className={`rag-tab ${tab === 'login' ? 'active' : ''}`} onClick={() => setTab('login')}>Sign In</button>
          <button className={`rag-tab ${tab === 'register' ? 'active' : ''}`} onClick={() => setTab('register')}>Register</button>
        </div>

        <form onSubmit={handle} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {tab === 'register' && (
            <>
              <input className="form-input" placeholder="Full name *" value={name}
                onChange={e => setName(e.target.value)} required />
              <input className="form-input" placeholder="Company (optional)" value={company}
                onChange={e => setCompany(e.target.value)} />
            </>
          )}
          <input className="form-input" type="email" placeholder="Email *" value={email}
            onChange={e => setEmail(e.target.value)} required />
          <input className="form-input" type="password" placeholder="Password *" value={password}
            onChange={e => setPassword(e.target.value)} required />
          {error && <div className="form-error">{error}</div>}
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : tab === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>
      </div>
    </div>
  );
}

// ── DM modal ──────────────────────────────────────────────────────────────────

function DMModal({ teleop, client, onClose, onNeedAuth }) {
  const [messages, setMessages] = useState([]);
  const [text, setText]         = useState('');
  const [busy, setBusy]         = useState(false);

  useEffect(() => {
    getDMThread(teleop.id).then(r => setMessages(r.data)).catch(() => {});
  }, [teleop.id]);

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (!client) { onNeedAuth(); return; }
    setBusy(true);
    try {
      await sendDM(teleop.id, text);
      setText('');
      const r = await getDMThread(teleop.id);
      setMessages(r.data);
    } catch { }
    finally { setBusy(false); }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: 480, height: 560, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 17 }}>
              {teleop.first_name} {teleop.last_name}
            </h2>
            <p className="text-muted small" style={{ margin: 0 }}>{teleop.job_title}</p>
          </div>
          <button className="btn-icon" onClick={onClose}><X size={18} /></button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
          {!messages.length && (
            <p className="text-muted" style={{ textAlign: 'center', marginTop: 40 }}>
              No messages yet. Say hello!
            </p>
          )}
          {messages.map((m, i) => (
            <div key={i} style={{
              alignSelf: m.role === 'client' ? 'flex-end' : 'flex-start',
              background: m.role === 'client' ? 'var(--accent)' : 'var(--bg-2)',
              color: m.role === 'client' ? '#fff' : 'var(--text-1)',
              padding: '8px 14px', borderRadius: 16, maxWidth: '75%', fontSize: 14,
            }}>
              {m.content}
            </div>
          ))}
        </div>

        <form onSubmit={send} style={{ display: 'flex', gap: 8 }}>
          <input className="form-input" style={{ flex: 1 }} value={text}
            onChange={e => setText(e.target.value)}
            placeholder={client ? 'Type a message…' : 'Sign in to send messages'} />
          <button className="btn btn-primary btn-sm" type="submit" disabled={busy || !text.trim()}>
            Send
          </button>
        </form>
      </div>
    </div>
  );
}

// ── Teleop card ───────────────────────────────────────────────────────────────

function TeleopCard({ t, onDM }) {
  const initials = `${t.first_name?.[0] ?? ''}${t.last_name?.[0] ?? ''}`;
  return (
    <div className="marketplace-card">
      <div className="marketplace-card-head">
        <div className="user-avatar" style={{ width: 52, height: 52, fontSize: 18, flexShrink: 0 }}>
          {t.image_url
            ? <img src={`http://localhost:8000${t.image_url}`} alt={initials} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
            : initials}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>{t.first_name} {t.last_name}</div>
          <div className="text-muted small">{t.job_title || 'Téléopérateur'}</div>
          {t.rating && <StarRating value={t.rating} />}
        </div>
        <span style={{
          fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 12,
          background: t.is_available ? '#10b98120' : '#6b728020',
          color: t.is_available ? '#10b981' : '#6b7280',
        }}>
          {t.is_available ? '● Available' : '○ Busy'}
        </span>
      </div>

      {t.bio && (
        <p className="text-muted small" style={{ margin: '10px 0 0', lineHeight: 1.6 }}>
          {t.bio.slice(0, 140)}{t.bio.length > 140 ? '…' : ''}
        </p>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
        {(t.specializations || []).map(s => (
          <span key={s} style={{
            fontSize: 11, padding: '2px 8px', borderRadius: 12,
            background: 'var(--bg-2)', border: '1px solid var(--border-1)',
          }}>{s}</span>
        ))}
        {(t.languages || []).map(l => (
          <span key={l} style={{
            fontSize: 11, padding: '2px 8px', borderRadius: 12,
            background: 'var(--bg-3)', border: '1px solid var(--border-1)',
            color: 'var(--text-3)',
          }}>
            <Languages size={10} style={{ marginRight: 3, display: 'inline', verticalAlign: 'middle' }} />{l}
          </span>
        ))}
      </div>

      {t.hourly_rate && (
        <div style={{ marginTop: 10, fontWeight: 700, fontSize: 14 }}>
          {t.hourly_rate} {t.currency || 'MAD'} / hr
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
        <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => onDM(t)}>
          <MessageCircle size={14} /> Message
        </button>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function MarketplacePage() {
  const navigate = useNavigate();
  const { clientUser: client, logoutClient } = useAuth();
  const [teleops, setTeleops]         = useState([]);
  const [loading, setLoading]         = useState(true);
  const [showAuth, setShowAuth]       = useState(false);
  const [dmTarget, setDmTarget]       = useState(null);
  const [search, setSearch]           = useState('');
  const [showAll, setShowAll]         = useState(false);

  useEffect(() => {
    if (!client) {
      setTeleops([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    getPublicTeleoperateurs(!showAll)
      .then((r) => setTeleops(r.data))
      .catch(() => setTeleops([]))
      .finally(() => setLoading(false));
  }, [showAll, client]);

  const filtered = useMemo(() => {
    if (!search.trim()) return teleops;
    const q = search.toLowerCase();
    return teleops.filter(t =>
      `${t.first_name} ${t.last_name}`.toLowerCase().includes(q) ||
      (t.job_title || '').toLowerCase().includes(q) ||
      (t.bio || '').toLowerCase().includes(q) ||
      (t.specializations || []).some(s => s.toLowerCase().includes(q))
    );
  }, [teleops, search]);

  const handleDM = (t) => {
    if (!client) { setDmTarget(t); setShowAuth(true); }
    else setDmTarget(t);
  };

  return (
    <div className="marketplace-page">
      {/* Header */}
      <header className="marketplace-header">
        <div className="marketplace-brand">
          <img src={VoiceScoreLogo} alt="VoiceScore" style={{ width: 36, height: 36 }} />
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>VoiceScore</h1>
            <p style={{ margin: 0, fontSize: 13, opacity: 0.7 }}>Customer Support Marketplace</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {!client && (
            <button className="btn btn-ghost btn-sm" onClick={() => navigate('/agent')}>
              <Bot size={15} /> AI Agent
            </button>
          )}
          {client ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Link to="/user/dashboard" className="text-muted small" style={{ textDecoration: 'none' }}>Workspace</Link>
              <span className="text-muted small">👤 {client.name}</span>
              <button className="btn btn-ghost btn-sm" onClick={() => { logoutClient(); setDmTarget(null); }}>
                Sign out
              </button>
            </div>
          ) : (
            <>
              <Link to="/register" className="btn btn-ghost btn-sm" style={{ textDecoration: 'none' }}>Register</Link>
              <button className="btn btn-primary btn-sm" onClick={() => setShowAuth(true)}>
                Business sign in
              </button>
            </>
          )}
        </div>
      </header>

      {/* Hero — B2B clients browse operators; normal users can use AI without auth. */}
      <section className="marketplace-hero">
        <span className="login-kicker" style={{ marginBottom: 12 }}>Professional voice support</span>
        <h2 style={{ fontSize: 32, fontWeight: 800, margin: '0 0 12px' }}>
          {client
            ? <>Connect with expert téléopérateurs<br />from your business workspace</>
            : <>Try the AI agent for free —<br />or sign in to browse human operators</>}
        </h2>
        <p className="text-muted" style={{ maxWidth: 520, margin: '0 auto 28px', lineHeight: 1.7 }}>
          {client
            ? 'Message operators when they are available, compare profiles, and manage business conversations from your client workspace.'
            : 'Anyone can use our AI support agent without an account. To see operator profiles, rates, and send direct messages, create a business client account.'}
        </p>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          {client ? (
            <a href="#teleops" className="btn btn-ghost">
              <UserCheck size={16} /> Browse operators
            </a>
          ) : (
            <>
              <button className="btn btn-primary" onClick={() => navigate('/agent')}>
                <Bot size={16} /> Start AI chat (no login)
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setShowAuth(true)}>
                <UserCheck size={16} /> Sign in to browse operators
              </button>
            </>
          )}
        </div>
      </section>

      {/* Anonymous: explain lanes (no API listing) */}
      {!client && (
        <section style={{ maxWidth: 720, margin: '0 auto 48px', padding: '0 24px' }}>
          <div style={{
            display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          }}>
            <div className="glass-panel" style={{ padding: 20 }}>
              <h3 style={{ margin: '0 0 8px', fontSize: 17 }}>Public · AI only</h3>
              <p className="text-muted small" style={{ margin: 0, lineHeight: 1.6 }}>
                Use the AI agent to test answers and tone. No account required.
              </p>
            </div>
            <div className="glass-panel" style={{ padding: 20 }}>
              <h3 style={{ margin: '0 0 8px', fontSize: 17 }}>Business (B2B)</h3>
              <p className="text-muted small" style={{ margin: '0 0 12px', lineHeight: 1.6 }}>
                Register or sign in to open the operator directory, see availability, DM téléopérateurs, and use your client workspace.
              </p>
              <Link to="/register" className="btn btn-primary btn-sm" style={{ textDecoration: 'none', display: 'inline-block' }}>
                Create business account
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Browse section — B2B clients only (API enforces the same) */}
      <section id="teleops" style={{ maxWidth: 1100, margin: '0 auto', padding: '40px 24px' }}>
        {!client ? (
          <p className="text-muted" style={{ textAlign: 'center', padding: '24px 0' }}>
            Operator listings are visible after business sign-in.
          </p>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 22 }}>
                  {showAll ? 'All operators' : 'Available now'}
                </h2>
                <p className="text-muted small" style={{ margin: '4px 0 0' }}>{filtered.length} found</p>
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <input className="form-input" style={{ width: 220 }} placeholder="Search operators…"
                  value={search} onChange={e => setSearch(e.target.value)} />
                <button className="btn btn-ghost btn-sm" onClick={() => setShowAll(a => !a)}>
                  {showAll ? 'Available only' : 'Show all'}
                </button>
              </div>
            </div>

            {loading && <p className="text-muted">Loading operators…</p>}
            {!loading && !filtered.length && (
              <div className="empty-state" style={{ padding: 60 }}>
                <UserCheck size={40} style={{ opacity: 0.2 }} />
                <p style={{ marginTop: 16 }}>No operators found matching your search.</p>
              </div>
            )}

            <div className="marketplace-grid">
              {filtered.map(t => (
                <TeleopCard
                  key={t.id}
                  t={t}
                  onDM={() => handleDM(t)}
                />
              ))}
            </div>
          </>
        )}
      </section>

      {!client && (
        <section style={{ background: 'var(--bg-2)', borderTop: '1px solid var(--border-1)', padding: '48px 24px', textAlign: 'center' }}>
          <Bot size={40} style={{ opacity: 0.4, marginBottom: 16 }} />
          <h2 style={{ margin: '0 0 12px', fontSize: 24 }}>Need help right now?</h2>
          <p className="text-muted" style={{ maxWidth: 480, margin: '0 auto 24px' }}>
            Normal users can talk with the AI agent instantly, without login or registration.
          </p>
          <button className="btn btn-primary" onClick={() => navigate('/agent')}>
            <ArrowRight size={16} /> Talk with AI Agent
          </button>
        </section>
      )}

      {/* Modals */}
      {showAuth && (
        <AuthModal onClose={() => setShowAuth(false)} />
      )}
      {dmTarget && !showAuth && (
        <DMModal
          teleop={dmTarget}
          client={client}
          onClose={() => setDmTarget(null)}
          onNeedAuth={() => setShowAuth(true)}
        />
      )}
    </div>
  );
}
