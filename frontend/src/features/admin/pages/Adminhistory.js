import React, { useEffect, useMemo, useState } from 'react';
import { Clock3, History, RefreshCw, ShieldCheck, UserRoundCheck, Waves } from 'lucide-react';
import { getAdminHistory } from '../api/adminApi';

function actionMeta(action) {
  const map = {
    user_created: { label: 'User created', tone: 'good', icon: UserRoundCheck },
    user_updated: { label: 'User updated', tone: 'blue', icon: UserRoundCheck },
    voice_analyzed: { label: 'Voice analyzed', tone: 'indigo', icon: Waves },
    coaching_completed: { label: 'Coaching completed', tone: 'good', icon: ShieldCheck },
    public_user_agent_prompt_updated: { label: 'Agent prompt updated', tone: 'blue', icon: ShieldCheck },
  };
  return map[action] || { label: action?.replace(/_/g, ' ') || 'Event', tone: 'neutral', icon: History };
}

function renderDetails(item) {
  if (!item.details) return '-';
  if (item.details.overall_score !== undefined) {
    return `Score ${item.details.overall_score}% · Emotion ${item.details.emotion || '-'}`;
  }
  if (item.details.email) return `Email ${item.details.email}`;
  try {
    return JSON.stringify(item.details);
  } catch {
    return '-';
  }
}

export default function AdminHistory() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    getAdminHistory()
      .then((res) => setHistory(res.data))
      .catch(() => setHistory([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const stats = useMemo(() => {
    const voice = history.filter((item) => item.action === 'voice_analyzed').length;
    const users = history.filter((item) => item.action?.startsWith('user_')).length;
    return { total: history.length, voice, users };
  }, [history]);

  return (
    <div className="admin-page admin-history-page">
      <section className="admin-page-hero compact">
        <div>
          <span className="admin-kicker">
            <History size={16} />
            Audit timeline
          </span>
          <h1>Activity history</h1>
          <p>Review archived platform activity, user changes, prompt edits and voice analysis events in one clean audit view.</p>
        </div>
        <button className="admin-btn admin-btn-primary" onClick={load} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'spin-anim' : ''} />
          Refresh
        </button>
      </section>

      <section className="admin-stat-grid three">
        <article className="admin-stat-card blue"><History size={22} /><div><strong>{stats.total}</strong><span>Events</span></div></article>
        <article className="admin-stat-card indigo"><Waves size={22} /><div><strong>{stats.voice}</strong><span>Voice events</span></div></article>
        <article className="admin-stat-card green"><UserRoundCheck size={22} /><div><strong>{stats.users}</strong><span>User changes</span></div></article>
      </section>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <div>
            <span className="admin-section-label">Archive</span>
            <h2>Recorded events</h2>
          </div>
          <span className="admin-sort-pill">
            <Clock3 size={14} />
            newest first
          </span>
        </div>

        {loading ? (
          <div className="admin-empty-state compact"><RefreshCw className="spin-anim" size={24} /></div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>User</th>
                  <th>Email</th>
                  <th>Details</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => {
                  const meta = actionMeta(item.action);
                  const Icon = meta.icon;
                  return (
                    <tr key={item.id}>
                      <td>
                        <span className={`admin-event-pill ${meta.tone}`}>
                          <Icon size={14} />
                          {meta.label}
                        </span>
                      </td>
                      <td>{item.user_name || '-'}</td>
                      <td>{item.user_email || '-'}</td>
                      <td>{renderDetails(item)}</td>
                      <td>{item.created_at ? new Date(item.created_at).toLocaleString() : '-'}</td>
                    </tr>
                  );
                })}
                {!history.length && (
                  <tr>
                    <td colSpan={5}><div className="admin-empty-state compact"><strong>No history yet</strong></div></td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
