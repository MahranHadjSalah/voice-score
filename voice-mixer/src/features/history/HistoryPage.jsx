import React, { useEffect, useState } from 'react';
import { BarChart3, ChevronDown, ChevronUp, Calendar, Filter } from 'lucide-react';
import { getMyAnalyses } from '../../shared/api/desktopApi.js';

function SmallMetricBar({ label, value }) {
  const pct = Math.min(100, Math.max(0, value ?? 0));
  const color = pct >= 70 ? 'var(--green)' : pct >= 40 ? 'var(--yellow)' : 'var(--red)';
  return (
    <div style={{ flex: 1, minWidth: 60 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
        <span style={{ fontSize: 10, color: 'var(--text-3)' }}>{label}</span>
        <span style={{ fontSize: 10, fontWeight: 600, color }}>{pct.toFixed(0)}</span>
      </div>
      <div style={{ height: 4, background: 'var(--bg-4)', borderRadius: 'var(--r-full)', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 'var(--r-full)', transition: 'width 0.4s ease' }} />
      </div>
    </div>
  );
}

function FullMetricBar({ label, value }) {
  const pct = Math.min(100, Math.max(0, value ?? 0));
  const color = pct >= 70 ? 'var(--green)' : pct >= 40 ? 'var(--yellow)' : 'var(--red)';
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontSize: 13, color: 'var(--text-1)' }}>{label}</span>
        <span style={{ fontSize: 13, fontWeight: 600, color }}>{pct.toFixed(0)}%</span>
      </div>
      <div style={{ height: 7, background: 'var(--bg-4)', borderRadius: 'var(--r-full)', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 'var(--r-full)', transition: 'width 0.5s ease' }} />
      </div>
    </div>
  );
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

const METRIC_MAP = [
  { key: 'clarity_score',      label: 'Clarity' },
  { key: 'emotion_score',      label: 'Emotion' },
  { key: 'pace_score',         label: 'Pace' },
  { key: 'neutrality_score',   label: 'Neutrality' },
  { key: 'call_center_score',  label: 'Call Center' },
  { key: 'fatigue_score',      label: 'Fatigue' },
];

function extractMetrics(analysis) {
  const result = [];
  for (const { key, label } of METRIC_MAP) {
    const raw = analysis[key];
    if (raw != null) {
      result.push({ label, value: raw <= 1 ? raw * 100 : raw });
    }
  }
  return result;
}

export default function HistoryPage() {
  const [analyses, setAnalyses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState(null);

  // Filters
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [scoreMin, setScoreMin] = useState(0);
  const [scoreMax, setScoreMax] = useState(100);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await getMyAnalyses();
        const list = Array.isArray(res.data) ? res.data : res.data?.analyses ?? [];
        setAnalyses(list);
      } catch (e) {
        setError(e.response?.data?.detail || 'Failed to load history');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  function toggleExpand(id) {
    setExpandedId((prev) => (prev === id ? null : id));
  }

  const filtered = analyses.filter((a) => {
    const score = a.overall_score ?? a.score ?? 0;
    if (score < scoreMin || score > scoreMax) return false;
    const date = new Date(a.analyzed_at || a.created_at);
    if (dateFrom && date < new Date(dateFrom)) return false;
    if (dateTo && date > new Date(dateTo + 'T23:59:59')) return false;
    return true;
  });

  return (
    <div className="page">
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <BarChart3 size={20} color="var(--accent)" />
          <div>
            <h1 className="page-title">Analysis History</h1>
            <p className="page-subtitle">{analyses.length} total analyses</p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div style={{
        display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end',
        padding: '14px 16px',
        background: 'var(--bg-2)',
        border: '1px solid var(--border-0)',
        borderRadius: 'var(--r-lg)',
        marginBottom: 16,
      }}>
        <Filter size={14} color="var(--text-3)" style={{ marginBottom: 2 }} />

        <div>
          <label className="form-label">
            <Calendar size={9} style={{ display: 'inline', marginRight: 3 }} />From
          </label>
          <input type="date" className="form-input" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} style={{ width: 150, padding: '6px 10px' }} />
        </div>

        <div>
          <label className="form-label">To</label>
          <input type="date" className="form-input" value={dateTo} onChange={(e) => setDateTo(e.target.value)} style={{ width: 150, padding: '6px 10px' }} />
        </div>

        <div>
          <label className="form-label">Min Score</label>
          <input type="number" className="form-input" value={scoreMin} min={0} max={100} onChange={(e) => setScoreMin(Number(e.target.value))} style={{ width: 80, padding: '6px 10px' }} />
        </div>

        <div>
          <label className="form-label">Max Score</label>
          <input type="number" className="form-input" value={scoreMax} min={0} max={100} onChange={(e) => setScoreMax(Number(e.target.value))} style={{ width: 80, padding: '6px 10px' }} />
        </div>

        <button className="btn btn-ghost btn-sm" onClick={() => { setDateFrom(''); setDateTo(''); setScoreMin(0); setScoreMax(100); }} style={{ alignSelf: 'flex-end' }}>
          Reset
        </button>

        <span style={{ fontSize: 12, color: 'var(--text-3)', alignSelf: 'flex-end', marginLeft: 'auto' }}>
          {filtered.length} result{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>

      {error && (
        <div style={{ padding: '10px 14px', background: 'var(--red-soft)', border: '1px solid rgba(244,63,94,0.2)', borderRadius: 'var(--r-md)', color: 'var(--red)', fontSize: 13, marginBottom: 16 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
          <span className="spinner" style={{ width: 32, height: 32 }} />
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <BarChart3 size={40} style={{ margin: '0 auto 16px', opacity: 0.25, display: 'block' }} />
          <h3>{analyses.length === 0 ? 'No analyses yet' : 'No results match your filters'}</h3>
          <p>
            {analyses.length === 0
              ? 'Record and analyze your voice to build your history.'
              : 'Try adjusting the date or score range filters.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filtered.map((a, idx) => {
            const id = a.id ?? idx;
            const score = a.overall_score ?? a.score ?? 0;
            const expanded = expandedId === id;
            const allMetrics = extractMetrics(a);
            const miniMetrics = allMetrics.slice(0, 3);
            const recommendations = a.recommendations || a.conseils || [];
            const transcription = a.transcription || a.transcript || '';

            return (
              <div key={id} style={{
                background: 'var(--bg-2)',
                border: `1px solid ${expanded ? 'rgba(12,218,188,0.2)' : 'var(--border-0)'}`,
                borderRadius: 'var(--r-lg)',
                overflow: 'hidden',
                transition: 'border-color 0.2s ease',
              }}>
                {/* Collapsed row */}
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '13px 16px', cursor: 'pointer' }}
                  onClick={() => toggleExpand(id)}
                >
                  <div style={{ minWidth: 150 }}>
                    <div style={{ fontSize: 13, color: 'var(--text-1)', fontWeight: 500 }}>
                      {formatDate(a.analyzed_at || a.created_at)}
                    </div>
                    {a.duration && (
                      <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 1 }}>{a.duration}s</div>
                    )}
                  </div>

                  <ScoreBadge score={score} />

                  <div style={{ flex: 1, display: 'flex', gap: 10, minWidth: 0 }}>
                    {miniMetrics.map((m) => <SmallMetricBar key={m.label} label={m.label} value={m.value} />)}
                  </div>

                  <div style={{ padding: '4px 6px', borderRadius: 'var(--r-sm)', color: 'var(--text-3)', flexShrink: 0 }}>
                    {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </div>
                </div>

                {/* Expanded detail */}
                {expanded && (
                  <div style={{ padding: '0 16px 16px', borderTop: '1px solid var(--border-0)' }}>
                    <div style={{ paddingTop: 14 }}>
                      {/* All metric bars */}
                      {allMetrics.length > 0 && (
                        <div style={{ marginBottom: 16 }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>
                            Detailed Metrics
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 24px' }}>
                            {allMetrics.map((m) => <FullMetricBar key={m.label} label={m.label} value={m.value} />)}
                          </div>
                        </div>
                      )}

                      {/* Transcription */}
                      {transcription && (
                        <div style={{ marginBottom: 14 }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                            Transcription
                          </div>
                          <div style={{
                            padding: '10px 14px', background: 'var(--bg-3)',
                            borderRadius: 'var(--r-md)', border: '1px solid var(--border-0)',
                            fontSize: 13, color: 'var(--text-1)', lineHeight: 1.7,
                            maxHeight: 120, overflowY: 'auto',
                          }}>
                            {transcription}
                          </div>
                        </div>
                      )}

                      {/* Recommendations */}
                      {recommendations.length > 0 && (
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                            Recommendations
                          </div>
                          <ul style={{ paddingLeft: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 5 }}>
                            {recommendations.map((rec, i) => (
                              <li key={i} style={{
                                display: 'flex', gap: 8, alignItems: 'flex-start',
                                fontSize: 12, color: 'var(--text-1)',
                                padding: '6px 10px', background: 'var(--bg-3)',
                                borderRadius: 'var(--r-sm)',
                              }}>
                                <span style={{ color: 'var(--accent)', fontWeight: 700, flexShrink: 0 }}>→</span>
                                {typeof rec === 'string' ? rec : rec.text || rec.message || JSON.stringify(rec)}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {allMetrics.length === 0 && !transcription && recommendations.length === 0 && (
                        <p style={{ fontSize: 13, color: 'var(--text-3)', textAlign: 'center', padding: '12px 0' }}>
                          No detailed data available for this analysis.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
