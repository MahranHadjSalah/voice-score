import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BarChart3, Headphones, Mail, RefreshCw, ShieldCheck, UserRound } from 'lucide-react';
import { AdminAPI, ManagerAPI } from '../../../shared/api/http';

function useStaffApi() {
  const { pathname } = useLocation();
  return pathname.startsWith('/manager') ? ManagerAPI : AdminAPI;
}

function useTeleopBasePath() {
  const { pathname } = useLocation();
  return pathname.startsWith('/manager') ? '/manager/teleoperators' : '/admin/teleoperators';
}

function scoreTone(value) {
  if (value == null) return 'neutral';
  if (value >= 70) return 'good';
  if (value >= 45) return 'warn';
  return 'bad';
}

export default function TeleoperatorDetailPage() {
  const { id } = useParams();
  const api = useStaffApi();
  const { pathname } = useLocation();
  const basePath = useTeleopBasePath();
  const navigate = useNavigate();
  const isAdminArea = pathname.startsWith('/admin');
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [analyses, setAnalyses] = useState([]);
  const [error, setError] = useState('');
  const [sortBy, setSortBy] = useState('analyzed_at');
  const [order, setOrder] = useState('desc');

  const analysisParams = useMemo(() => ({ sort_by: sortBy, order, limit: 50, offset: 0 }), [sortBy, order]);

  const load = useCallback(() => {
    if (!id) return;
    setLoading(true);
    setError('');
    Promise.all([
      api.get(`/staff/teleoperateurs/${id}`),
      api.get(`/staff/teleoperateurs/${id}/analyses`, { params: analysisParams }),
    ])
      .then(([profileRes, analysesRes]) => {
        setProfile(profileRes.data);
        setAnalyses(analysesRes.data.analyses || []);
      })
      .catch((err) => {
        setProfile(null);
        setAnalyses([]);
        setError(err.response?.data?.detail || 'Could not load this profile.');
      })
      .finally(() => setLoading(false));
  }, [api, id, analysisParams]);

  useEffect(() => {
    load();
  }, [load]);

  const fullName = profile ? `${profile.first_name} ${profile.last_name}` : 'Teleoperator profile';

  return (
    <div className="admin-page admin-teleop-detail-page">
      <section className="admin-page-hero compact">
        <div>
          <button type="button" className="admin-link-btn back" onClick={() => navigate(basePath)}>
            <ArrowLeft size={16} />
            Back to leaderboard
          </button>
          <span className="admin-kicker">
            <Headphones size={16} />
            Operator profile
          </span>
          <h1>{fullName}</h1>
          <p>
            <Mail size={15} />
            {profile?.email || 'No email'}
            {profile && isAdminArea && (
              <>
                {' · '}
                <Link to={`/admin/users/${profile.id}`}>Open user admin file</Link>
              </>
            )}
          </p>
        </div>
        <button className="admin-btn admin-btn-primary" onClick={load} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'spin-anim' : ''} />
          Refresh
        </button>
      </section>

      {error && <div className="admin-alert error">{error}</div>}

      {profile && (
        <>
          <section className="admin-stat-grid">
            <article className="admin-stat-card blue"><UserRound size={22} /><div><strong>{profile.cin || '-'}</strong><span>CIN</span></div></article>
            <article className="admin-stat-card cyan"><BarChart3 size={22} /><div><strong>{profile.total_analyses ?? '-'}</strong><span>Total analyses</span></div></article>
            <article className="admin-stat-card indigo"><ShieldCheck size={22} /><div><strong>{profile.avg_overall != null ? `${profile.avg_overall}%` : '-'}</strong><span>Avg overall</span></div></article>
            <article className="admin-stat-card green"><Headphones size={22} /><div><strong>{profile.avg_call_center != null ? `${profile.avg_call_center}%` : '-'}</strong><span>Avg call-center</span></div></article>
          </section>

          {profile.trend?.length > 0 && (
            <section className="admin-panel">
              <div className="admin-panel-head">
                <div>
                  <span className="admin-section-label">Trend</span>
                  <h2>Recent score sample</h2>
                </div>
              </div>
              <div className="admin-trend-grid">
                {profile.trend.map((item, index) => (
                  <article key={`${item.date}-${index}`} className="admin-trend-card">
                    <small>{item.date ? new Date(item.date).toLocaleString() : '-'}</small>
                    <strong>{item.overall != null ? `${Number(item.overall).toFixed(1)}%` : '-'}</strong>
                    <span>Call center {item.call_center != null ? `${Number(item.call_center).toFixed(1)}%` : '-'}</span>
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <section className="admin-panel">
        <div className="admin-panel-head">
          <div>
            <span className="admin-section-label">Voice analyses</span>
            <h2>Analysis history</h2>
          </div>
          <div className="admin-inline-filters">
            <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
              <option value="analyzed_at">Date</option>
              <option value="overall_score">Overall</option>
              <option value="call_center_score">Call center</option>
              <option value="emotion_score">Emotion</option>
              <option value="clarity_score">Clarity</option>
            </select>
            <select value={order} onChange={(event) => setOrder(event.target.value)}>
              <option value="desc">Desc</option>
              <option value="asc">Asc</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="admin-empty-state compact"><RefreshCw size={24} className="spin-anim" /></div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>File</th>
                  <th>Overall</th>
                  <th>Call center</th>
                  <th>Clarity</th>
                  <th>Emotion</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {analyses.map((analysis) => (
                  <tr key={analysis.id}>
                    <td>{analysis.filename || '-'}</td>
                    <td><span className={`admin-score-pill ${scoreTone(analysis.overall_score)}`}>{analysis.overall_score != null ? `${Number(analysis.overall_score).toFixed(1)}%` : '-'}</span></td>
                    <td><span className={`admin-score-pill ${scoreTone(analysis.call_center_score)}`}>{analysis.call_center_score != null ? `${Number(analysis.call_center_score).toFixed(1)}%` : '-'}</span></td>
                    <td>{analysis.clarity_score != null ? `${Number(analysis.clarity_score).toFixed(1)}%` : '-'}</td>
                    <td>{analysis.emotion_score != null ? `${Number(analysis.emotion_score).toFixed(1)}%` : '-'}</td>
                    <td>{analysis.analyzed_at ? new Date(analysis.analyzed_at).toLocaleString() : '-'}</td>
                  </tr>
                ))}
                {!analyses.length && (
                  <tr>
                    <td colSpan={6}><div className="admin-empty-state compact"><strong>No analyses for this account.</strong></div></td>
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
