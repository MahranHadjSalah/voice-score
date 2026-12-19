import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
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
import { ArrowRight, BarChart3, CalendarClock, FileText, History, Mic2, Radio, Sparkles, Trophy } from 'lucide-react';
import { getMyAnalyses } from '../api/teleopApi';

const pct = (value) => (typeof value === 'number' ? `${value.toFixed(0)}%` : 'N/A');

function scoreTone(score) {
  if (score >= 70) return 'good';
  if (score >= 45) return 'warn';
  return 'bad';
}

function scoreLabel(score) {
  if (score >= 70) return 'Strong';
  if (score >= 45) return 'Watch';
  return 'Focus';
}

function SelectedDetail({ selected }) {
  const scoreCards = [
    ['Overall', selected?.overall_score],
    ['Clarity', selected?.clarity_score],
    ['Pace', selected?.pace_score],
    ['Emotion', selected?.emotion_score],
    ['Neutrality', selected?.neutrality_score],
    ['Call center', selected?.call_center_score],
  ];

  const barData = scoreCards.map(([name, value]) => ({ name, value: Number(value || 0) }));
  const radarData = scoreCards
    .filter(([, value]) => typeof value === 'number')
    .map(([metric, value]) => ({ metric, value }));

  if (!selected) {
    return (
      <div className="teleop-history-detail empty">
        <FileText size={34} />
        <strong>Select an analysis</strong>
        <p>Choose a recording to inspect its score profile.</p>
      </div>
    );
  }

  return (
    <div className="teleop-history-detail">
      <div className="teleop-detail-head">
        <div>
          <span className="admin-section-label">Selected recording</span>
          <h2>{selected.filename || 'Voice analysis'}</h2>
          <p>{new Date(selected.analyzed_at).toLocaleString()}</p>
        </div>
        <span className={`teleop-score-chip ${scoreTone(selected.overall_score)}`}>
          {pct(selected.overall_score)} {scoreLabel(selected.overall_score)}
        </span>
      </div>

      <div className="teleop-detail-grid">
        <div className="teleop-detail-chart">
          <div className="admin-panel-head compact">
            <div>
              <span className="admin-section-label">Quality bars</span>
              <h2>Score breakdown</h2>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={barData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="#d8e5f5" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#62748c', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} tick={{ fill: '#62748c', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip />
              <Bar dataKey="value" fill="#1769e8" radius={[10, 10, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="teleop-detail-chart">
          <div className="admin-panel-head compact">
            <div>
              <span className="admin-section-label">Voice profile</span>
              <h2>Radar view</h2>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={230}>
            <RadarChart data={radarData}>
              <PolarGrid stroke="#d8e5f5" />
              <PolarAngleAxis dataKey="metric" tick={{ fill: '#62748c', fontSize: 10 }} />
              <Radar dataKey="value" stroke="#1769e8" fill="#1769e8" fillOpacity={0.22} strokeWidth={3} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="teleop-detail-metrics">
        <span>Words <strong>{selected.word_count ?? 0}</strong></span>
        <span>Rate <strong>{Math.round(selected.speech_rate || 0)} wpm</strong></span>
        <span>Pauses <strong>{selected.pause_count ?? 0}</strong></span>
        <span>Fillers <strong>{selected.hesitation_count ?? 0}</strong></span>
      </div>

      {selected.transcription && (
        <div className="teleop-transcript-card">
          <span className="admin-section-label">Transcription</span>
          <p>"{selected.transcription}"</p>
        </div>
      )}
    </div>
  );
}

export default function UserHistory() {
  const [analyses, setAnalyses] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getMyAnalyses()
      .then((response) => {
        setAnalyses(response.data);
        if (response.data.length) setSelected(response.data[0]);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const bestScore = analyses.length ? Math.max(...analyses.map((item) => item.overall_score || 0)) : null;
  const avgScore = analyses.length
    ? analyses.reduce((sum, item) => sum + (item.overall_score || 0), 0) / analyses.length
    : null;
  const lastDate = analyses[0]?.analyzed_at ? new Date(analyses[0].analyzed_at).toLocaleDateString() : 'No runs yet';

  const trendData = useMemo(
    () =>
      [...analyses]
        .reverse()
        .slice(-12)
        .map((item) => ({
          date: new Date(item.analyzed_at).toLocaleDateString(),
          overall: Number(item.overall_score || 0),
          clarity: Number(item.clarity_score || 0),
        })),
    [analyses]
  );

  return (
    <div className="admin-page teleop-history-page">
      <section className="admin-dashboard-hero teleop-history-hero">
        <div className="admin-hero-content">
          <span className="admin-kicker">
            <Sparkles size={16} />
            Voice performance history
          </span>
          <h1>Every recording becomes a trend line.</h1>
          <p>
            Review archived voice analyses, compare score movement, and inspect the exact
            recording that shaped your latest coaching priorities.
          </p>
        </div>
        <div className="admin-hero-panel">
          <div className="admin-hero-panel-top">
            <History size={20} />
            <span>Archive depth</span>
          </div>
          <strong>{analyses.length}</strong>
          <p>voice analyses stored in your workspace</p>
        </div>
      </section>

      <section className="admin-stat-grid">
        {[
          { label: 'Analyses', value: analyses.length, detail: 'Recorded sessions', icon: FileText },
          { label: 'Average', value: avgScore !== null ? pct(avgScore) : 'N/A', detail: 'Overall trend', icon: BarChart3 },
          { label: 'Best score', value: bestScore !== null ? pct(bestScore) : 'N/A', detail: 'Peak run', icon: Trophy },
          { label: 'Last run', value: lastDate, detail: 'Most recent analysis', icon: CalendarClock },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <article className="admin-stat-card" key={stat.label}>
              <div className="admin-stat-icon"><Icon size={22} /></div>
              <div>
                <strong>{stat.value}</strong>
                <span>{stat.label}</span>
                <small>{stat.detail}</small>
              </div>
            </article>
          );
        })}
      </section>

      <section className="admin-panel teleop-history-trend">
        <div className="admin-panel-head">
          <div>
            <span className="admin-section-label">Score movement</span>
            <h2>Overall and clarity over time</h2>
          </div>
        </div>
        <div className="teleop-chart-box">
          {trendData.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={trendData} margin={{ top: 12, right: 18, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="historyOverall" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1769e8" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#1769e8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#d8e5f5" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: '#62748c', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: '#62748c', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Area type="monotone" dataKey="overall" stroke="#1769e8" strokeWidth={3} fill="url(#historyOverall)" />
                <Area type="monotone" dataKey="clarity" stroke="#0b3478" strokeWidth={2} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="admin-empty-state compact">
              <Radio size={28} />
              <strong>No history yet</strong>
              <p>Run an analysis to build your score curve.</p>
            </div>
          )}
        </div>
      </section>

      {loading && (
        <div className="admin-panel">
          <div className="loading"><div className="spinner" /> Loading...</div>
        </div>
      )}

      {!loading && !analyses.length && (
        <div className="admin-panel admin-empty-state">
          <Mic2 size={34} />
          <strong>No analyses yet</strong>
          <p>Go to Analyze Voice to start building your history.</p>
        </div>
      )}

      {!loading && analyses.length > 0 && (
        <section className="teleop-history-workspace">
          <aside className="teleop-history-list">
            <div className="admin-panel-head compact">
              <div>
                <span className="admin-section-label">Recordings</span>
                <h2>Session archive</h2>
              </div>
            </div>
            <div className="teleop-history-items">
              {analyses.map((analysis) => (
                <button
                  key={analysis.id}
                  className={`teleop-history-item ${selected?.id === analysis.id ? 'active' : ''}`}
                  type="button"
                  onClick={() => setSelected(analysis)}
                >
                  <span className="teleop-history-item-main">
                    <strong>{analysis.filename || 'recording.webm'}</strong>
                    <small>{new Date(analysis.analyzed_at).toLocaleDateString()}</small>
                  </span>
                  <span className={`teleop-score-chip ${scoreTone(analysis.overall_score)}`}>
                    {pct(analysis.overall_score)}
                  </span>
                  <ArrowRight size={15} />
                </button>
              ))}
            </div>
          </aside>

          <article className="admin-panel teleop-history-selected">
            <SelectedDetail selected={selected} />
          </article>
        </section>
      )}
    </div>
  );
}
