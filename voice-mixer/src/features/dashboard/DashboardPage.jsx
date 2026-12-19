import React, { useEffect, useState } from 'react';
import { RefreshCw, LayoutDashboard, TrendingUp, Award, Activity } from 'lucide-react';
import { getMyProfile, getMyAnalyses } from '../../shared/api/desktopApi.js';
import { useAuth } from '../../App.jsx';

function MetricBar({ label, value }) {
  const pct = Math.min(100, Math.max(0, value || 0));
  const color = pct >= 70 ? 'var(--green)' : pct >= 40 ? 'var(--yellow)' : 'var(--red)';
  return (
    <div style={{ marginBottom: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
        <span style={{ fontSize: 11, color: 'var(--text-2)' }}>{label}</span>
        <span style={{ fontSize: 11, fontWeight: 600, color }}>{pct.toFixed(0)}%</span>
      </div>
      <div style={{ height: 5, background: 'var(--bg-4)', borderRadius: 'var(--r-full)', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 'var(--r-full)', transition: 'width 0.4s ease' }} />
      </div>
    </div>
  );
}

function extractScore(a, key) {
  const raw = a[key];
  if (raw == null) return 0;
  return raw <= 1 ? raw * 100 : raw;
}

function ScoreBadge({ score }) {
  const s = score ?? 0;
  const cls = s >= 70 ? 'badge-green' : s >= 40 ? 'badge-yellow' : 'badge-red';
  return <span className={`badge ${cls}`}>{s.toFixed(0)}%</span>;
}

function formatDate(dt) {
  if (!dt) return '—';
  return new Date(dt).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [analyses, setAnalyses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [pRes, aRes] = await Promise.all([getMyProfile(), getMyAnalyses()]);
      setProfile(pRes.data);
      const list = Array.isArray(aRes.data) ? aRes.data : aRes.data?.analyses ?? [];
      setAnalyses(list);
    } catch (e) {
      setError(e.response?.data?.detail || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const recentAnalyses = analyses.slice(0, 5);
  const avgScore = analyses.length
    ? analyses.reduce((sum, a) => sum + (a.overall_score ?? a.score ?? 0), 0) / analyses.length
    : 0;
  const latestScore = analyses[0]?.overall_score ?? analyses[0]?.score ?? null;

  const displayName = profile?.first_name
    ? `${profile.first_name} ${profile.last_name || ''}`.trim()
    : profile?.email || user?.email || 'Agent';

  const initials = displayName.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div className="page">
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <LayoutDashboard size={20} color="var(--accent)" />
          <div>
            <h1 className="page-title">Dashboard</h1>
            <p className="page-subtitle">Your performance overview</p>
          </div>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={load} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          Refresh
        </button>
      </div>

      {error && (
        <div style={{ padding: '12px 16px', background: 'var(--red-soft)', border: '1px solid rgba(244,63,94,0.2)', borderRadius: 'var(--r-md)', color: 'var(--red)', fontSize: 13, marginBottom: 20 }}>
          {error}
        </div>
      )}

      {loading && !profile ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
          <span className="spinner" style={{ width: 32, height: 32 }} />
        </div>
      ) : (
        <>
          {/* Welcome Card */}
          <div style={{
            background: 'linear-gradient(135deg, var(--bg-2) 0%, var(--bg-3) 100%)',
            border: '1px solid rgba(12,218,188,0.15)',
            borderRadius: 'var(--r-lg)',
            padding: '20px 24px',
            marginBottom: 20,
            display: 'flex',
            alignItems: 'center',
            gap: 16,
          }}>
            <div style={{
              width: 52, height: 52, borderRadius: '50%',
              background: 'var(--accent-soft)',
              border: '2px solid rgba(12,218,188,0.3)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 18, fontWeight: 700, color: 'var(--accent)', flexShrink: 0,
            }}>
              {initials}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-0)', marginBottom: 2 }}>
                Welcome back, {displayName.split(' ')[0]}
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-2)' }}>
                {profile?.job_title || 'Téléopérateur'}{profile?.city ? ` — ${profile.city}` : ''}
              </div>
            </div>
            <span className="badge badge-green">
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--green)', display: 'inline-block' }} />
              Online
            </span>
          </div>

          {/* Stats Row */}
          <div className="grid-3" style={{ marginBottom: 20 }}>
            <div className="stat-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <Activity size={16} color="var(--accent)" />
                <span className="stat-label">Total Analyses</span>
              </div>
              <div className="stat-value">{analyses.length}</div>
            </div>

            <div className="stat-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <TrendingUp size={16} color="var(--green)" />
                <span className="stat-label">Average Score</span>
              </div>
              <div className="stat-value" style={{ color: avgScore >= 70 ? 'var(--green)' : avgScore >= 40 ? 'var(--yellow)' : 'var(--red)' }}>
                {avgScore.toFixed(1)}%
              </div>
            </div>

            <div className="stat-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <Award size={16} color="var(--yellow)" />
                <span className="stat-label">Latest Score</span>
              </div>
              <div className="stat-value">
                {latestScore !== null ? `${latestScore.toFixed(1)}%` : '—'}
              </div>
            </div>
          </div>

          {/* Recent Analyses */}
          <div className="card" style={{ marginBottom: 20 }}>
            <div className="card-header">
              <span className="card-title">Recent Analyses</span>
              <span className="badge badge-muted">{recentAnalyses.length} of {analyses.length}</span>
            </div>

            {recentAnalyses.length === 0 ? (
              <div className="empty-state" style={{ padding: '32px 0' }}>
                <Activity size={32} style={{ margin: '0 auto 12px', opacity: 0.3, display: 'block' }} />
                <p>No analyses yet. Record and analyze your voice to see results here.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {recentAnalyses.map((a, i) => {
                  const score = a.overall_score ?? a.score ?? 0;
                  return (
                    <div key={a.id || i} style={{
                      padding: '14px 16px',
                      background: 'var(--bg-3)',
                      borderRadius: 'var(--r-md)',
                      border: '1px solid var(--border-0)',
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                        <span style={{ fontSize: 13, color: 'var(--text-2)' }}>{formatDate(a.analyzed_at || a.created_at)}</span>
                        <ScoreBadge score={score} />
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                        <MetricBar label="Clarity" value={extractScore(a, 'clarity_score')} />
                        <MetricBar label="Emotion" value={extractScore(a, 'emotion_score')} />
                        <MetricBar label="Pace" value={extractScore(a, 'pace_score')} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Coaching Progress */}
          {(profile?.coaching_xp || profile?.xp) > 0 && (
            <div className="card">
              <div className="card-header">
                <span className="card-title">Coaching Progress</span>
                <span className="badge badge-accent">{profile.coaching_xp ?? profile.xp ?? 0} XP</span>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-2)' }}>
                Keep completing exercises to level up your voice skills.
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
