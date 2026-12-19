import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Bot,
  Brain,
  MessageSquareHeart,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
} from 'lucide-react';
import { getFeedbackStats, getRagDocuments, listTeleoperateurs } from '../api/managerApi';
import { useAuth } from '../../../shared/auth/AuthContext';

const scoreTone = (score) => {
  if (score >= 70) return 'good';
  if (score >= 45) return 'warn';
  return 'bad';
};

export default function ManagerDashboard() {
  const { managerUser } = useAuth();
  const navigate = useNavigate();
  const [docs, setDocs] = useState([]);
  const [stats, setStats] = useState(null);
  const [teleop, setTeleop] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      getRagDocuments().catch(() => ({ data: [] })),
      getFeedbackStats().catch(() => ({ data: null })),
      listTeleoperateurs({
        sort_by: 'avg_overall',
        order: 'desc',
        has_analyses: true,
        limit: 5,
      }).catch(() => ({ data: null })),
    ])
      .then(([docsRes, statsRes, teleopRes]) => {
        setDocs(docsRes.data);
        setStats(statsRes.data);
        setTeleop(teleopRes.data);
      })
      .finally(() => setLoading(false));
  }, []);

  const totalEntries = docs.reduce((sum, doc) => sum + (doc.entry_count || 0), 0);

  const quickActions = [
    {
      title: 'Knowledge Base',
      description: 'Upload tickets, add problem and solution pairs.',
      icon: BookOpen,
      path: '/manager/knowledge',
    },
    {
      title: 'User Feedback',
      description: 'Review ratings and comments from agent sessions.',
      icon: MessageSquareHeart,
      path: '/manager/feedback',
    },
    {
      title: 'Test the Agent',
      description: 'Chat with Alex and verify knowledge coverage.',
      icon: Bot,
      path: '/manager/agent',
    },
    {
      title: 'Operator Analytics',
      description: 'Review rankings, filters, and fine-tuning exports.',
      icon: TrendingUp,
      path: '/manager/teleoperators',
    },
  ];

  const statCards = [
    { label: 'Knowledge docs', value: docs.length, icon: BookOpen, tone: 'blue' },
    { label: 'KB entries', value: totalEntries, icon: Brain, tone: 'cyan' },
    { label: 'Feedback', value: stats?.total ?? 0, icon: MessageSquareHeart, tone: 'indigo' },
    {
      label: 'Avg. rating',
      value: stats?.average_rating ? stats.average_rating.toFixed(1) : 'N/A',
      icon: Star,
      tone: 'green',
    },
  ];

  return (
    <div className="admin-page manager-dashboard-page">
      <section className="admin-dashboard-hero manager-dashboard-hero">
        <div className="admin-hero-content">
          <span className="admin-kicker">
            <Sparkles size={16} />
            Knowledge operations dashboard
          </span>
          <h1>Control center for AI support quality.</h1>
          <p>
            Welcome back, {managerUser?.first_name || 'manager'}. Manage the knowledge base,
            review user feedback, and keep marketplace support quality aligned from one workspace.
          </p>
          <div className="admin-hero-actions">
            <button className="admin-btn admin-btn-primary" onClick={() => navigate('/manager/knowledge')}>
              Manage knowledge
              <ArrowRight size={17} />
            </button>
            <button className="admin-btn admin-btn-secondary" onClick={() => navigate('/manager/agent')}>
              Test agent
              <Bot size={17} />
            </button>
          </div>
        </div>
        <div className="admin-hero-panel">
          <div className="admin-hero-panel-top">
            <ShieldCheck size={20} />
            <span>Knowledge workspace</span>
          </div>
          <strong>{totalEntries}</strong>
          <p>knowledge entries available to the AI agent</p>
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
                  <span className="admin-section-label">Performance snapshot</span>
                  <h2>Voice quality leaders</h2>
                </div>
                <button className="admin-link-btn" onClick={() => navigate('/manager/teleoperators')}>
                  View analytics
                  <ArrowRight size={15} />
                </button>
              </div>

              <div className="admin-analysis-list manager-leader-list">
                {(teleop?.teleoperateurs || []).map((row) => (
                  <button
                    key={row.id}
                    className="admin-analysis-row"
                    onClick={() => navigate(`/manager/teleoperators/${row.id}`)}
                    type="button"
                  >
                    <span className="admin-analysis-avatar">
                      {`${row.first_name?.[0] || ''}${row.last_name?.[0] || ''}` || 'OP'}
                    </span>
                    <span className="admin-analysis-main">
                      <strong>{row.first_name} {row.last_name}</strong>
                      <small>{row.total_analyses} analyses</small>
                    </span>
                    <span className={`admin-score-pill ${scoreTone(row.avg_overall)}`}>
                      {row.avg_overall != null ? `${row.avg_overall}%` : 'N/A'}
                    </span>
                    <span className={`admin-score-pill ${scoreTone(row.avg_call_center)}`}>
                      {row.avg_call_center != null ? `${row.avg_call_center}%` : 'N/A'}
                    </span>
                  </button>
                ))}
                {!teleop?.teleoperateurs?.length && (
                  <div className="admin-empty-state">
                    <BarChart3 size={28} />
                    <strong>No scored operators yet</strong>
                    <p>Voice performance rankings will appear here.</p>
                  </div>
                )}
              </div>
            </article>

            <aside className="admin-panel admin-command-panel">
              <span className="admin-section-label">Quick actions</span>
              <h2>Keep the agent sharp</h2>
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

          {stats && stats.total > 0 && (
            <section className="admin-panel">
              <div className="admin-panel-head compact">
                <div>
                  <span className="admin-section-label">User feedback</span>
                  <h2>Rating distribution</h2>
                </div>
              </div>
              <div className="mgr-rating-bars">
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = stats.distribution?.[String(star)] || 0;
                  const pct = stats.total > 0 ? (count / stats.total) * 100 : 0;
                  return (
                    <div key={star} className="mgr-rating-row">
                      <span className="mgr-rating-label">
                        <Star size={12} style={{ color: '#f59e0b' }} /> {star}
                      </span>
                      <div className="mgr-rating-track">
                        <div className="mgr-rating-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="mgr-rating-count text-muted small">{count}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
