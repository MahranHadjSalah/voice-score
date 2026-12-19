import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  Clock3,
  Gauge,
  Headphones,
  History,
  Mic2,
  Monitor,
  Radio,
  Trophy,
  Waves,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getDashboardSummary } from '../api/teleopApi';
import { useAuth } from '../../../shared/auth/AuthContext';

const formatPercent = (value) => (typeof value === 'number' ? `${value.toFixed(1)}%` : 'N/A');

export default function TeleopDashboard() {
  const [analyses, setAnalyses] = useState([]);
  const [desktop, setDesktop] = useState(null);
  const [loading, setLoading] = useState(true);
  const { currentUser } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    getDashboardSummary()
      .then((response) => {
        setAnalyses(response.data?.analyses || []);
        setDesktop(response.data?.desktop ?? null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const latest = analyses[0];
  const bestScore = analyses.length ? Math.max(...analyses.map((item) => item.overall_score || 0)) : null;
  const latestDate = latest ? new Date(latest.analyzed_at).toLocaleString() : 'No recent analysis';
  const avgScore = analyses.length
    ? analyses.reduce((sum, item) => sum + (item.overall_score || 0), 0) / analyses.length
    : null;

  const curveData = useMemo(
    () =>
      [...analyses]
        .reverse()
        .slice(-10)
        .map((item) => ({
          date: new Date(item.analyzed_at).toLocaleDateString(),
          overall: Number(item.overall_score || 0),
          callCenter: Number(item.call_center_score || 0),
        })),
    [analyses]
  );

  const radarData = useMemo(() => {
    if (!latest) return [];
    return [
      { metric: 'Clarity', value: latest.clarity_score || 0 },
      { metric: 'Pace', value: latest.pace_score || 0 },
      { metric: 'Emotion', value: latest.emotion_score || 0 },
      { metric: 'Neutrality', value: latest.neutrality_score || 0 },
      { metric: 'Call center', value: latest.call_center_score || 0 },
      { metric: 'Fatigue', value: latest.fatigue_score || 0 },
    ];
  }, [latest]);

  const statCards = [
    {
      label: 'Latest score',
      value: formatPercent(latest?.overall_score),
      detail: latest ? 'Most recent run' : 'Awaiting first run',
      icon: Gauge,
    },
    {
      label: 'Best score',
      value: bestScore !== null ? `${bestScore.toFixed(1)}%` : 'N/A',
      detail: 'Peak recorded',
      icon: Trophy,
    },
    {
      label: 'Average score',
      value: avgScore !== null ? `${avgScore.toFixed(1)}%` : 'N/A',
      detail: `${analyses.length} stored sessions`,
      icon: BarChart3,
    },
    {
      label: 'Speech rate',
      value: latest?.speech_rate ? `${Math.round(latest.speech_rate)} wpm` : 'N/A',
      detail: 'Latest pacing',
      icon: Waves,
    },
  ];

  const quickActions = [
    {
      title: 'Run analysis',
      description: 'Upload or record a fresh sample.',
      icon: Mic2,
      path: '/teleoperateur/analyze',
    },
    {
      title: 'Coaching',
      description: 'Practice with guided caller scenarios.',
      icon: BrainCircuit,
      path: '/teleoperateur/coaching',
    },
    {
      title: 'History',
      description: 'Review score trends and transcripts.',
      icon: History,
      path: '/teleoperateur/history',
    },
  ];

  return (
    <div className="admin-page teleop-dashboard-page">
      <section className="admin-dashboard-hero teleop-dashboard-hero">
        <div className="admin-hero-content">
          <span className="admin-kicker">
            <Headphones size={16} />
            Teleoperator performance desk
          </span>
          <h1>Voice quality cockpit for every support shift.</h1>
          <p>
            Welcome back, {currentUser?.first_name || 'operator'}. Track your latest score,
            pacing, call-center tone, and coaching priorities from one clean workspace.
          </p>
          <div className="admin-hero-actions">
            <button className="admin-btn admin-btn-primary" onClick={() => navigate('/teleoperateur/analyze')}>
              New analysis
              <ArrowRight size={17} />
            </button>
            <button className="admin-btn admin-btn-secondary" onClick={() => navigate('/teleoperateur/coaching')}>
              Start coaching
              <BrainCircuit size={17} />
            </button>
          </div>
        </div>
        <div className="admin-hero-panel teleop-hero-panel">
          <div className="admin-hero-panel-top">
            <Radio size={20} />
            <span>Station signal</span>
          </div>
          <strong>{formatPercent(latest?.overall_score)}</strong>
          <p>{desktop?.is_active ? 'Desktop engine online' : 'Latest voice score'}</p>
        </div>
      </section>

      {desktop && (
        <section className="teleop-desktop-strip">
          <div className="teleop-desktop-head">
            <span className="admin-stat-icon">
              <Monitor size={22} />
            </span>
            <div>
              <strong>Voice Mixer desktop</strong>
              <small>Last linked session updates when the desktop app runs under your account.</small>
            </div>
          </div>
          <div className="teleop-chip-row">
            <span>{desktop.machine_name || 'Machine'}</span>
            <span>Status: {desktop.status}</span>
            <span>{desktop.is_active ? 'Active' : 'Inactive'}</span>
            {desktop.last_ping && (
              <span>
                <Clock3 size={14} />
                Ping {new Date(desktop.last_ping).toLocaleString()}
              </span>
            )}
            <span>Transcript chunks: {desktop.transcript_chunks ?? 0}</span>
          </div>
          {desktop.last_transcript_snippet && (
            <p className="teleop-desktop-transcript">{desktop.last_transcript_snippet}</p>
          )}
        </section>
      )}

      <section className="admin-stat-grid">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <article key={stat.label} className="admin-stat-card">
              <div className="admin-stat-icon">
                <Icon size={22} />
              </div>
              <div>
                <strong>{stat.value}</strong>
                <span>{stat.label}</span>
                <small>{stat.detail}</small>
              </div>
            </article>
          );
        })}
      </section>

      <section className="teleop-insight-grid">
        <article className="admin-panel teleop-chart-panel">
          <div className="admin-panel-head">
            <div>
              <span className="admin-section-label">Score curve</span>
              <h2>Overall and call-center trend</h2>
            </div>
            <button className="admin-link-btn" onClick={() => navigate('/teleoperateur/history')}>
              Full history
              <ArrowRight size={15} />
            </button>
          </div>
          <div className="teleop-chart-box">
            {curveData.length ? (
              <ResponsiveContainer width="100%" height={250}>
                <AreaChart data={curveData} margin={{ top: 12, right: 18, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="teleopOverall" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1769e8" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#1769e8" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#d8e5f5" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: '#62748c', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#62748c', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Area type="monotone" dataKey="overall" stroke="#1769e8" strokeWidth={3} fill="url(#teleopOverall)" />
                  <Area type="monotone" dataKey="callCenter" stroke="#0b3478" strokeWidth={2} fill="transparent" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="admin-empty-state compact">
                <BarChart3 size={28} />
                <strong>No curve yet</strong>
                <p>Run your first analysis to start the trend.</p>
              </div>
            )}
          </div>
        </article>

        <aside className="admin-panel teleop-radar-panel">
          <div className="admin-panel-head compact">
            <div>
              <span className="admin-section-label">Voice shape</span>
              <h2>Latest quality profile</h2>
            </div>
          </div>
          <div className="teleop-radar-box">
            {radarData.length ? (
              <ResponsiveContainer width="100%" height={260}>
                <RadarChart data={radarData}>
                  <PolarGrid stroke="#d8e5f5" />
                  <PolarAngleAxis dataKey="metric" tick={{ fill: '#62748c', fontSize: 11 }} />
                  <Radar dataKey="value" stroke="#1769e8" fill="#1769e8" fillOpacity={0.22} strokeWidth={3} />
                </RadarChart>
              </ResponsiveContainer>
            ) : (
              <div className="admin-empty-state compact">
                <Gauge size={28} />
                <strong>No profile yet</strong>
              </div>
            )}
          </div>
        </aside>
      </section>

      <section className="admin-dashboard-grid">
        <article className="admin-panel">
          <div className="admin-panel-head">
            <div>
              <span className="admin-section-label">Quick actions</span>
              <h2>Keep improving</h2>
            </div>
          </div>
          <div className="admin-command-list teleop-action-list">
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
        </article>

        <aside className="admin-panel">
          <span className="admin-section-label">Latest refresh</span>
          <h2>{latestDate}</h2>
          <p className="text-muted">
            Role: {currentUser?.job_title || 'Teleoperator'}.
            {loading ? ' Loading current metrics...' : ' Metrics are synced from web uploads and desktop runs.'}
          </p>
        </aside>
      </section>
    </div>
  );
}
