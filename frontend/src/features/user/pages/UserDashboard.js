import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Headphones,
  Loader,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Star,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../shared/auth/AuthContext';
import { getPublicTeleoperateurs, sendDM } from '../../marketplace/api/marketplaceApi';
import { resolveAssetUrl } from '../../../shared/api/http';

const SORT_OPTIONS = [
  { key: 'overall_score', label: 'Overall' },
  { key: 'clarity_score', label: 'Clarity' },
  { key: 'pace_score', label: 'Pace' },
  { key: 'emotion_score', label: 'Emotion' },
  { key: 'neutrality_score', label: 'Neutrality' },
  { key: 'call_center_score', label: 'Call Center' },
];

const scoreTone = (score) => {
  if (score == null) return 'warn';
  if (score >= 70) return 'good';
  if (score >= 45) return 'warn';
  return 'bad';
};

const scoreValue = (teleop, key) => {
  const value = teleop.voice_scores?.[key];
  return typeof value === 'number' ? value : null;
};

const formatScore = (value) => (typeof value === 'number' ? `${Math.round(value)}%` : 'N/A');

function MessageModal({ teleop, onClose, onSent }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSend = async (event) => {
    event.preventDefault();
    const text = message.trim();
    if (!text || busy) return;
    setBusy(true);
    setError('');
    try {
      await sendDM(teleop.id, text);
      onSent?.(teleop, text);
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not send the message.');
    } finally {
      setBusy(false);
    }
  };

  const initials = `${teleop.first_name?.[0] ?? ''}${teleop.last_name?.[0] ?? ''}` || 'OP';
  const src = resolveAssetUrl(teleop.image_url);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content card" onClick={(event) => event.stopPropagation()} style={{ maxWidth: 520, width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', marginBottom: 18 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <span className="admin-analysis-avatar" style={{ width: 44, height: 44 }}>
              {src ? <img src={src} alt={initials} style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }} /> : initials}
            </span>
            <div>
              <h3 style={{ margin: 0, fontSize: 18 }}>{teleop.first_name} {teleop.last_name}</h3>
              <p className="text-muted small" style={{ margin: '3px 0 0' }}>{teleop.job_title || 'Téléopérateur'}</p>
            </div>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close">
            <XCircle size={18} />
          </button>
        </div>

        <form onSubmit={handleSend}>
          <label className="form-label">Message</label>
          <textarea
            className="form-input"
            rows={5}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Write your message to this téléopérateur..."
            autoFocus
          />
          {error ? <div className="form-error" style={{ marginTop: 10 }}>{error}</div> : null}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
            <button type="button" className="admin-btn admin-btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="admin-btn admin-btn-primary" disabled={busy || !message.trim()}>
              {busy ? <Loader size={16} className="spin-anim" /> : <Send size={16} />}
              Send message
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function UserDashboard() {
  const { clientUser } = useAuth();
  const navigate = useNavigate();
  const [teleops, setTeleops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sortKey, setSortKey] = useState('overall_score');
  const [search, setSearch] = useState('');
  const [messageTarget, setMessageTarget] = useState(null);
  const [sentNotice, setSentNotice] = useState('');

  const loadTeleops = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getPublicTeleoperateurs(false);
      setTeleops(res.data || []);
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to load téléopérateurs.');
      setTeleops([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTeleops();
  }, []);

  const sortedTeleops = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...teleops]
      .filter((item) => {
        if (!q) return true;
        return `${item.first_name} ${item.last_name}`.toLowerCase().includes(q) ||
          (item.job_title || '').toLowerCase().includes(q) ||
          (item.bio || '').toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (a.is_available !== b.is_available) return a.is_available ? -1 : 1;
        const bScore = scoreValue(b, sortKey) ?? -1;
        const aScore = scoreValue(a, sortKey) ?? -1;
        return bScore - aScore;
      });
  }, [teleops, sortKey, search]);

  const selectedMetric = SORT_OPTIONS.find((item) => item.key === sortKey);
  const availableCount = teleops.filter((t) => t.is_available).length;
  const ratedCount = teleops.filter((t) => (t.voice_scores?.total_analyses || 0) > 0).length;
  const avgOverall = useMemo(() => {
    const values = teleops
      .map((t) => scoreValue(t, 'overall_score'))
      .filter((v) => typeof v === 'number');
    if (!values.length) return null;
    return values.reduce((sum, v) => sum + v, 0) / values.length;
  }, [teleops]);

  const statCards = [
    { label: 'Téléopérateurs', value: teleops.length, icon: Users, tone: 'blue' },
    { label: 'Available now', value: availableCount, icon: Headphones, tone: 'cyan' },
    { label: 'Scored', value: ratedCount, icon: TrendingUp, tone: 'indigo' },
    {
      label: 'Avg. overall',
      value: avgOverall != null ? `${Math.round(avgOverall)}%` : 'N/A',
      icon: Star,
      tone: 'green',
    },
  ];

  const quickActions = [
    {
      title: 'AI Support Agent',
      description: 'Ask Alex anything — instant answers from our knowledge base.',
      icon: Bot,
      path: '/user/agent',
    },
    {
      title: 'My Messages',
      description: 'Read replies and follow up with your selected experts.',
      icon: MessageCircle,
      path: '/user/messages',
    },
  ];

  return (
    <div className="admin-page user-dashboard-page">
      <section className="admin-dashboard-hero manager-dashboard-hero">
        <div className="admin-hero-content">
          <span className="admin-kicker">
            <Sparkles size={16} />
            Client portal
          </span>
          <h1>Welcome back, {clientUser?.name || 'there'}.</h1>
          <p>
            Browse live téléopérateur availability, compare voice performance scores, and start a
            direct conversation with the expert that fits your needs.
          </p>
          <div className="admin-hero-actions">
            <button className="admin-btn admin-btn-primary" onClick={() => navigate('/user/agent')}>
              Talk to the AI agent
              <Bot size={17} />
            </button>
            <button className="admin-btn admin-btn-secondary" onClick={() => navigate('/user/messages')}>
              My conversations
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
        <div className="admin-hero-panel">
          <div className="admin-hero-panel-top">
            <Headphones size={20} />
            <span>Live operators</span>
          </div>
          <strong>{availableCount}</strong>
          <p>téléopérateurs available right now</p>
        </div>
      </section>

      {loading ? (
        <div className="loading-state">
          <RefreshCw size={24} className="spin-anim" />
        </div>
      ) : (
        <>
          <section className="admin-stat-grid">
            {statCards.map((stat) => {
              const Icon = stat.icon;
              return (
                <article key={stat.label} className={`admin-stat-card ${stat.tone}`}>
                  <div className="admin-stat-icon">
                    <Icon size={22} />
                  </div>
                  <div>
                    <strong>{stat.value}</strong>
                    <span>{stat.label}</span>
                  </div>
                </article>
              );
            })}
          </section>

          <section className="admin-dashboard-grid">
            <article className="admin-panel admin-activity-panel">
              <div className="admin-panel-head">
                <div>
                  <span className="admin-section-label">Téléopérateur directory</span>
                  <h2>Sorted by {selectedMetric?.label}</h2>
                </div>
                <button className="admin-link-btn" onClick={loadTeleops} disabled={loading}>
                  <RefreshCw size={14} className={loading ? 'spin-anim' : ''} />
                  Refresh
                </button>
              </div>

              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
                <div style={{ position: 'relative', flex: '1 1 220px' }}>
                  <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    className="form-input"
                    style={{ width: '100%', paddingLeft: 32 }}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search by name or role..."
                  />
                </div>
                <select className="form-input" style={{ width: 200 }} value={sortKey} onChange={(event) => setSortKey(event.target.value)}>
                  {SORT_OPTIONS.map((item) => (
                    <option key={item.key} value={item.key}>{item.label}</option>
                  ))}
                </select>
              </div>

              {sentNotice ? (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 12px',
                  border: '1px solid #10b98140',
                  borderRadius: 8,
                  background: '#10b98115',
                  color: '#10b981',
                  marginBottom: 14,
                  fontSize: 13,
                }}>
                  <CheckCircle2 size={16} />
                  {sentNotice}
                </div>
              ) : null}

              {error ? <div className="form-error" style={{ marginBottom: 14 }}>{error}</div> : null}

              <div className="admin-analysis-list">
                {sortedTeleops.map((teleop) => {
                  const initials = `${teleop.first_name?.[0] ?? ''}${teleop.last_name?.[0] ?? ''}` || 'OP';
                  const src = resolveAssetUrl(teleop.image_url);
                  const score = scoreValue(teleop, sortKey);
                  const totalAnalyses = teleop.voice_scores?.total_analyses || 0;
                  return (
                    <div key={teleop.id} className="admin-analysis-row" style={{ cursor: 'default' }}>
                      <span className="admin-analysis-avatar">
                        {src ? <img src={src} alt={initials} style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }} /> : initials}
                      </span>
                      <span className="admin-analysis-main">
                        <strong>{teleop.first_name} {teleop.last_name}</strong>
                        <small>
                          {teleop.job_title || 'Téléopérateur'}
                          {' · '}
                          {totalAnalyses ? `${totalAnalyses} analysis${totalAnalyses > 1 ? 'es' : ''}` : 'no voice analysis yet'}
                        </small>
                      </span>
                      <span className={`admin-score-pill ${teleop.is_available ? 'good' : 'bad'}`}>
                        {teleop.is_available ? 'Available' : 'Unavailable'}
                      </span>
                      <span className={`admin-score-pill ${scoreTone(score)}`}>
                        {formatScore(score)}
                      </span>
                      <button
                        type="button"
                        className="admin-btn admin-btn-primary"
                        style={{ padding: '8px 14px', fontSize: 13 }}
                        onClick={() => { setSentNotice(''); setMessageTarget(teleop); }}
                      >
                        <MessageCircle size={14} />
                        Message
                      </button>
                    </div>
                  );
                })}
                {!sortedTeleops.length && (
                  <div className="admin-empty-state">
                    <Bot size={28} />
                    <strong>No téléopérateurs found</strong>
                    <p>Try clearing the search or refreshing the list.</p>
                  </div>
                )}
              </div>
            </article>

            <aside className="admin-panel admin-command-panel">
              <span className="admin-section-label">Quick actions</span>
              <h2>Get help fast</h2>
              <div className="admin-command-list">
                {quickActions.map((action) => {
                  const Icon = action.icon;
                  return (
                    <button key={action.title} type="button" onClick={() => navigate(action.path)}>
                      <Icon size={18} />
                      <span>
                        <strong>{action.title}</strong>
                        <small>{action.description}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </aside>
          </section>
        </>
      )}

      {messageTarget ? (
        <MessageModal
          teleop={messageTarget}
          onClose={() => setMessageTarget(null)}
          onSent={(teleop) => setSentNotice(`Message sent to ${teleop.first_name} ${teleop.last_name}.`)}
        />
      ) : null}
    </div>
  );
}
