import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Brain,
  Headphones,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { getAdminDashboard } from '../api/adminApi';

const scoreTone = (score) => {
  if (score >= 70) return 'good';
  if (score >= 45) return 'warn';
  return 'bad';
};

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    getAdminDashboard().then((r) => setData(r.data)).catch(() => {});
  }, []);

  const stats = useMemo(
    () => [
      { label: 'Agents', value: data?.total_users ?? 'N/A', icon: Users, tone: 'blue' },
      { label: 'Analyses', value: data?.total_analyses ?? 'N/A', icon: BarChart3, tone: 'cyan' },
      { label: 'Samples', value: data?.total_samples ?? 'N/A', icon: Headphones, tone: 'indigo' },
      {
        label: 'Avg. score',
        value: data?.avg_overall_score ? `${data.avg_overall_score}%` : 'N/A',
        icon: TrendingUp,
        tone: 'green',
      },
    ],
    [data]
  );

  const recent = data?.recent_analyses || [];

  return (
    <div className="admin-page admin-dashboard-page">
      <section className="admin-dashboard-hero">
        <div className="admin-hero-content">
          <span className="admin-kicker">
            <Sparkles size={16} />
            Support operations dashboard
          </span>
          <h1>Control center for voice support quality.</h1>
          <p>
            Monitor users, scoring activity and call-center performance from a clean
            workspace built for customer support leadership.
          </p>
          <div className="admin-hero-actions">
            <button className="admin-btn admin-btn-primary" onClick={() => navigate('/admin/users')}>
              Manage team
              <ArrowRight size={17} />
            </button>
            <button className="admin-btn admin-btn-secondary" onClick={() => navigate('/admin/rag')}>
              AI knowledge
              <Brain size={17} />
            </button>
          </div>
        </div>
        <div className="admin-hero-panel">
          <div className="admin-hero-panel-top">
            <ShieldCheck size={20} />
            <span>Protected workspace</span>
          </div>
          <strong>{data?.total_analyses ?? 0}</strong>
          <p>analysis jobs tracked across the platform</p>
        </div>
      </section>

      <section className="admin-stat-grid">
        {stats.map((stat) => {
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
              <span className="admin-section-label">Recent activity</span>
              <h2>Latest call analyses</h2>
            </div>
            <button className="admin-link-btn" onClick={() => navigate('/admin/history')}>
              View audit
              <ArrowRight size={15} />
            </button>
          </div>

          <div className="admin-analysis-list">
            {recent.map((analysis) => (
              <button
                key={analysis.id}
                className="admin-analysis-row"
                onClick={() => navigate(`/admin/users/${analysis.user_id}`)}
                type="button"
              >
                <span className="admin-analysis-avatar">
                  {analysis.user_name?.split(' ').map((name) => name[0]).join('').slice(0, 2)}
                </span>
                <span className="admin-analysis-main">
                  <strong>{analysis.user_name}</strong>
                  <small>{new Date(analysis.analyzed_at).toLocaleDateString()}</small>
                </span>
                <span className={`admin-score-pill ${scoreTone(analysis.overall_score)}`}>
                  {analysis.overall_score?.toFixed(1)}%
                </span>
                <span className={`admin-score-pill ${scoreTone(analysis.call_center_score)}`}>
                  {analysis.call_center_score?.toFixed(1)}%
                </span>
              </button>
            ))}
            {!recent.length && (
              <div className="admin-empty-state">
                <Headphones size={28} />
                <strong>No analyses yet</strong>
                <p>Recent voice scoring activity will appear here.</p>
              </div>
            )}
          </div>
        </article>

        <aside className="admin-panel admin-command-panel">
          <span className="admin-section-label">Quick actions</span>
          <h2>Keep support moving</h2>
          <div className="admin-command-list">
            <button type="button" onClick={() => navigate('/admin/users')}>
              <Users size={18} />
              <span>
                <strong>Team directory</strong>
                <small>Create users, admins and managers.</small>
              </span>
            </button>
            <button type="button" onClick={() => navigate('/admin/teleoperators')}>
              <TrendingUp size={18} />
              <span>
                <strong>Operator analytics</strong>
                <small>Review performance and exports.</small>
              </span>
            </button>
            <button type="button" onClick={() => navigate('/admin/rag')}>
              <Brain size={18} />
              <span>
                <strong>AI knowledge</strong>
                <small>Update RAG content and prompt rules.</small>
              </span>
            </button>
          </div>
        </aside>
      </section>
    </div>
  );
}
