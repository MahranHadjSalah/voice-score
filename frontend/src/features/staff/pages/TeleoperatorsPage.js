import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, Download, Headphones, RefreshCw, SlidersHorizontal, TrendingUp, Users } from 'lucide-react';
import { AdminAPI, ManagerAPI } from '../../../shared/api/http';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
  AreaChart, Area,
} from 'recharts';

function useStaffApi() {
  const { pathname } = useLocation();
  return pathname.startsWith('/manager') ? ManagerAPI : AdminAPI;
}

function useTeleopBasePath() {
  const { pathname } = useLocation();
  return pathname.startsWith('/manager') ? '/manager/teleoperators' : '/admin/teleoperators';
}

function downloadBlobResponse(res, fallbackName) {
  const cd = res.headers['content-disposition'];
  let name = fallbackName;
  if (cd) {
    const match = /filename="?([^";]+)"?/i.exec(cd);
    if (match) name = match[1];
  }
  const url = URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const SORT_OPTIONS = [
  { value: 'avg_overall', label: 'Avg overall' },
  { value: 'avg_call_center', label: 'Call-center score' },
  { value: 'avg_clarity', label: 'Clarity' },
  { value: 'avg_pace', label: 'Pace' },
  { value: 'best_score', label: 'Best score' },
  { value: 'total_analyses', label: 'Analysis count' },
  { value: 'last_analyzed', label: 'Last analyzed' },
  { value: 'name', label: 'Name' },
];

function scoreTone(value) {
  if (value == null) return 'neutral';
  if (value >= 70) return 'good';
  if (value >= 45) return 'warn';
  return 'bad';
}

const CHART_BLUE = '#1769e8';
const CHART_CYAN = '#06b6d4';
const CHART_INDIGO = '#6366f1';
const CHART_GREEN = '#22c55e';

const chartTooltipStyle = {
  borderRadius: 14,
  border: '1px solid #d8e5f5',
  boxShadow: '0 12px 32px rgba(18,82,176,0.12)',
  fontWeight: 700,
  fontSize: 12,
};

function ScoreComparisonChart({ rows }) {
  if (!rows.length) return null;
  const data = rows.slice(0, 10).map(r => ({
    name: `${r.first_name || ''} ${r.last_name?.[0] || ''}`.trim(),
    overall: r.avg_overall ?? 0,
    callCenter: r.avg_call_center ?? 0,
    clarity: r.avg_clarity ?? 0,
  }));

  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }} barGap={3}>
        <CartesianGrid stroke="#d8e5f5" vertical={false} />
        <XAxis dataKey="name" axisLine={false} tickLine={false}
          tick={{ fill: '#62748c', fontSize: 11, fontWeight: 700 }} />
        <YAxis domain={[0, 100]} axisLine={false} tickLine={false}
          tick={{ fill: '#62748c', fontSize: 11, fontWeight: 700 }} />
        <Tooltip contentStyle={chartTooltipStyle} />
        <Bar dataKey="overall" name="Overall" fill={CHART_BLUE} radius={[6, 6, 0, 0]} barSize={18} />
        <Bar dataKey="callCenter" name="Call Center" fill={CHART_CYAN} radius={[6, 6, 0, 0]} barSize={18} />
        <Bar dataKey="clarity" name="Clarity" fill={CHART_INDIGO} radius={[6, 6, 0, 0]} barSize={18} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function TeamRadarChart({ rows }) {
  if (!rows.length) return null;
  const avg = (field) => {
    const vals = rows.filter(r => r[field] != null).map(r => r[field]);
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
  };
  const data = [
    { metric: 'Overall', value: avg('avg_overall') },
    { metric: 'Clarity', value: avg('avg_clarity') },
    { metric: 'Pace', value: avg('avg_pace') },
    { metric: 'Call Center', value: avg('avg_call_center') },
    { metric: 'Best Score', value: avg('best_score') },
  ];

  return (
    <ResponsiveContainer width="100%" height={280}>
      <RadarChart data={data} cx="50%" cy="50%" outerRadius="70%">
        <PolarGrid stroke="#d8e5f5" />
        <PolarAngleAxis dataKey="metric" tick={{ fill: '#62748c', fontSize: 11, fontWeight: 700 }} />
        <PolarRadiusAxis angle={90} domain={[0, 100]} tick={{ fill: '#62748c', fontSize: 10 }} />
        <Radar dataKey="value" name="Team Avg" stroke={CHART_BLUE} fill="rgba(23,105,232,0.18)" strokeWidth={2} />
      </RadarChart>
    </ResponsiveContainer>
  );
}

function ScoreDistributionChart({ rows }) {
  if (!rows.length) return null;
  const buckets = [
    { range: '0-20', count: 0 },
    { range: '21-40', count: 0 },
    { range: '41-60', count: 0 },
    { range: '61-80', count: 0 },
    { range: '81-100', count: 0 },
  ];
  rows.forEach(r => {
    const s = r.avg_overall ?? 0;
    if (s <= 20) buckets[0].count++;
    else if (s <= 40) buckets[1].count++;
    else if (s <= 60) buckets[2].count++;
    else if (s <= 80) buckets[3].count++;
    else buckets[4].count++;
  });

  return (
    <ResponsiveContainer width="100%" height={280}>
      <AreaChart data={buckets} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
        <defs>
          <linearGradient id="distGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CHART_GREEN} stopOpacity={0.3} />
            <stop offset="100%" stopColor={CHART_GREEN} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#d8e5f5" vertical={false} />
        <XAxis dataKey="range" axisLine={false} tickLine={false}
          tick={{ fill: '#62748c', fontSize: 11, fontWeight: 700 }} />
        <YAxis allowDecimals={false} axisLine={false} tickLine={false}
          tick={{ fill: '#62748c', fontSize: 11, fontWeight: 700 }} />
        <Tooltip contentStyle={chartTooltipStyle} />
        <Area type="monotone" dataKey="count" name="Agents" stroke={CHART_GREEN} strokeWidth={2.5} fill="url(#distGrad)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export default function TeleoperatorsPage() {
  const api = useStaffApi();
  const basePath = useTeleopBasePath();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [sortBy, setSortBy] = useState('avg_overall');
  const [order, setOrder] = useState('desc');
  const [minScore, setMinScore] = useState('');
  const [maxScore, setMaxScore] = useState('');
  const [minCallCenter, setMinCallCenter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [hasAnalyses, setHasAnalyses] = useState(true);
  const [exporting, setExporting] = useState('');

  const params = useMemo(() => {
    const next = { sort_by: sortBy, order, has_analyses: hasAnalyses, limit: 100, offset: 0 };
    if (minScore !== '') next.min_score = Number(minScore);
    if (maxScore !== '') next.max_score = Number(maxScore);
    if (minCallCenter !== '') next.min_call_center = Number(minCallCenter);
    if (dateFrom) next.date_from = dateFrom;
    if (dateTo) next.date_to = dateTo;
    return next;
  }, [sortBy, order, hasAnalyses, minScore, maxScore, minCallCenter, dateFrom, dateTo]);

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    api
      .get('/staff/teleoperateurs', { params })
      .then((res) => setData(res.data))
      .catch((err) => setError(err.response?.data?.detail || 'Could not load teleoperators.'))
      .finally(() => setLoading(false));
  }, [api, params]);

  useEffect(() => {
    load();
  }, [load]);

  const runExport = async (kind) => {
    setExporting(kind);
    try {
      const path = kind === 'voice'
        ? '/staff/teleoperateurs/export/finetuning'
        : '/staff/teleoperateurs/export/agent-finetuning';
      const res = await api.get(path, { responseType: 'blob' });
      downloadBlobResponse(res, kind === 'voice' ? 'voicescore_finetuning.jsonl' : 'voicescore_agent_finetuning.jsonl');
    } catch {
      setError('Export failed. Check permissions and try again.');
    } finally {
      setExporting('');
    }
  };

  const rows = data?.teleoperateurs || [];

  return (
    <div className="admin-page admin-analytics-page">
      <section className="admin-page-hero compact">
        <div>
          <span className="admin-kicker">
            <TrendingUp size={16} />
            Operator analytics
          </span>
          <h1>Teleoperator performance and export center.</h1>
          <p>Filter voice analysis results, inspect performance, and export fine-tuning datasets from a clean support operations view.</p>
        </div>
        <div className="admin-hero-actions">
          <button className="admin-btn admin-btn-secondary" disabled={!!exporting} onClick={() => runExport('voice')}>
            <Download size={16} />
            {exporting === 'voice' ? 'Exporting...' : 'Voice JSONL'}
          </button>
          <button className="admin-btn admin-btn-secondary" disabled={!!exporting} onClick={() => runExport('agent')}>
            <Download size={16} />
            {exporting === 'agent' ? 'Exporting...' : 'Agent JSONL'}
          </button>
          <button className="admin-btn admin-btn-primary" onClick={load} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'spin-anim' : ''} />
            Refresh
          </button>
        </div>
      </section>

      {data?.stats && (
        <section className="admin-stat-grid">
          <article className="admin-stat-card blue"><Users size={22} /><div><strong>{data.stats.total}</strong><span>Teleoperators</span></div></article>
          <article className="admin-stat-card cyan"><Headphones size={22} /><div><strong>{data.stats.active_30d}</strong><span>Active 30d</span></div></article>
          <article className="admin-stat-card indigo"><TrendingUp size={22} /><div><strong>{data.stats.global_avg != null ? `${data.stats.global_avg}%` : 'N/A'}</strong><span>Global avg</span></div></article>
          <article className="admin-stat-card green"><ArrowUp size={22} /><div><strong>{data.stats.global_best != null ? `${data.stats.global_best}%` : 'N/A'}</strong><span>Best recorded</span></div></article>
        </section>
      )}

      {/* Charts section */}
      {!loading && rows.length > 0 && (
        <section className="admin-analytics-charts">
          <div className="admin-panel">
            <div className="admin-panel-head compact">
              <div>
                <span className="admin-section-label">Comparison</span>
                <h2>Agent Score Breakdown</h2>
              </div>
            </div>
            <p style={{ color: '#62748c', fontSize: '0.84rem', margin: '0 0 8px' }}>
              Overall, call-center, and clarity scores for top agents.
            </p>
            <ScoreComparisonChart rows={rows} />
          </div>
          <div className="admin-panel">
            <div className="admin-panel-head compact">
              <div>
                <span className="admin-section-label">Team overview</span>
                <h2>Skill Radar</h2>
              </div>
            </div>
            <p style={{ color: '#62748c', fontSize: '0.84rem', margin: '0 0 8px' }}>
              Average team performance across key dimensions.
            </p>
            <TeamRadarChart rows={rows} />
          </div>
          <div className="admin-panel" style={{ gridColumn: '1 / -1' }}>
            <div className="admin-panel-head compact">
              <div>
                <span className="admin-section-label">Distribution</span>
                <h2>Score Distribution Curve</h2>
              </div>
            </div>
            <p style={{ color: '#62748c', fontSize: '0.84rem', margin: '0 0 8px' }}>
              How agents are spread across score ranges.
            </p>
            <ScoreDistributionChart rows={rows} />
          </div>
        </section>
      )}

      <section className="admin-panel">
        <div className="admin-panel-head">
          <div>
            <span className="admin-section-label">Filtering</span>
            <h2><SlidersHorizontal size={18} /> Ranking controls</h2>
          </div>
        </div>
        <div className="admin-filter-grid">
          <label className="admin-field">
            <span>Sort by</span>
            <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
              {SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Order</span>
            <select value={order} onChange={(event) => setOrder(event.target.value)}>
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </select>
          </label>
          <label className="admin-field"><span>Min overall</span><input type="number" min={0} max={100} value={minScore} onChange={(event) => setMinScore(event.target.value)} placeholder="Any" /></label>
          <label className="admin-field"><span>Max overall</span><input type="number" min={0} max={100} value={maxScore} onChange={(event) => setMaxScore(event.target.value)} placeholder="Any" /></label>
          <label className="admin-field"><span>Min call-center</span><input type="number" min={0} max={100} value={minCallCenter} onChange={(event) => setMinCallCenter(event.target.value)} placeholder="Any" /></label>
          <label className="admin-field"><span>From date</span><input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></label>
          <label className="admin-field"><span>To date</span><input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></label>
          <label className="admin-check-field">
            <input type="checkbox" checked={hasAnalyses} onChange={(event) => setHasAnalyses(event.target.checked)} />
            Only with analyses
          </label>
        </div>
      </section>

      {error && <div className="admin-alert error">{error}</div>}

      <section className="admin-panel">
        <div className="admin-panel-head">
          <div>
            <span className="admin-section-label">Ranking</span>
            <h2>Teleoperator leaderboard</h2>
          </div>
          <span className="admin-sort-pill">
            {order === 'desc' ? <ArrowDown size={14} /> : <ArrowUp size={14} />}
            {sortBy.replace(/_/g, ' ')}
          </span>
        </div>
        {loading ? (
          <div className="admin-empty-state compact"><RefreshCw size={24} className="spin-anim" /></div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Operator</th>
                  <th>Analyses</th>
                  <th>Avg overall</th>
                  <th>Call center</th>
                  <th>Clarity</th>
                  <th>Best</th>
                  <th>Last analysis</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <div className="admin-person-cell">
                        <span className="admin-avatar">{(row.first_name?.[0] || '') + (row.last_name?.[0] || '')}</span>
                        <div>
                          <strong>{row.first_name} {row.last_name}</strong>
                          <small>{row.job_title || row.email}</small>
                        </div>
                      </div>
                    </td>
                    <td>{row.total_analyses}</td>
                    <td><span className={`admin-score-pill ${scoreTone(row.avg_overall)}`}>{row.avg_overall != null ? `${row.avg_overall}%` : '-'}</span></td>
                    <td><span className={`admin-score-pill ${scoreTone(row.avg_call_center)}`}>{row.avg_call_center != null ? `${row.avg_call_center}%` : '-'}</span></td>
                    <td>{row.avg_clarity != null ? `${row.avg_clarity}%` : '-'}</td>
                    <td>{row.best_score != null ? `${row.best_score}%` : '-'}</td>
                    <td>{row.last_analyzed ? new Date(row.last_analyzed).toLocaleString() : '-'}</td>
                    <td><button className="admin-link-btn" onClick={() => navigate(`${basePath}/${row.id}`)}>Details</button></td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr><td colSpan={8}><div className="admin-empty-state compact"><strong>No results</strong><p>Try changing the filters.</p></div></td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
