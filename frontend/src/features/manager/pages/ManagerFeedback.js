import React, { useCallback, useEffect, useState } from 'react';
import { MessageSquareHeart, RefreshCw, Star, ThumbsUp } from 'lucide-react';
import { getFeedbackList, getFeedbackStats } from '../api/managerApi';

function StarRow({ rating }) {
  return (
    <span className="mgr-stars">
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          size={13}
          style={{ color: s <= rating ? '#f59e0b' : 'var(--text-4)', fill: s <= rating ? '#f59e0b' : 'none' }}
        />
      ))}
    </span>
  );
}

export default function ManagerFeedback() {
  const [feedback, setFeedback] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(0); // 0 = all, 1-5 = filter by star

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [fbRes, statsRes] = await Promise.all([getFeedbackList(), getFeedbackStats()]);
      setFeedback(fbRes.data);
      setStats(statsRes.data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const visible = filter === 0 ? feedback : feedback.filter((f) => f.rating === filter);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">User Feedback</h1>
          <p className="page-subtitle">Ratings and comments submitted after AI agent interactions.</p>
        </div>
        <button className="btn btn-ghost" onClick={fetchData} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin-anim' : ''} />
          Refresh
        </button>
      </div>

      {/* Stats strip */}
      {stats && (
        <div className="ak-stats" style={{ marginBottom: 16 }}>
          <div className="ak-stat">
            <ThumbsUp size={16} />
            <strong>{stats.total}</strong>
            <span>Total feedback</span>
          </div>
          <div className="ak-stat">
            <Star size={16} />
            <strong>{stats.average_rating ? stats.average_rating.toFixed(1) : 'N/A'}</strong>
            <span>Average rating</span>
          </div>
          {[5, 4, 3].map((star) => (
            <div key={star} className="ak-stat">
              <Star size={16} />
              <strong>{stats.distribution?.[String(star)] || 0}</strong>
              <span>{star}-star reviews</span>
            </div>
          ))}
        </div>
      )}

      {/* Filter bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <span className="text-muted small" style={{ fontWeight: 700, flexShrink: 0 }}>Filter by rating:</span>
        <div className="admin-tabs" style={{ display: 'inline-flex', flexWrap: 'wrap' }}>
          {[0, 5, 4, 3, 2, 1].map((s) => (
            <button
              key={s}
              className={filter === s ? 'active' : ''}
              onClick={() => setFilter(s)}
            >
              {s === 0 ? 'All' : `${s} ★`}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="loading-state"><RefreshCw size={24} className="spin-anim" /></div>
      ) : visible.length === 0 ? (
        <div className="card empty-card">
          <div className="empty-state">
            <MessageSquareHeart size={32} />
            <h3>No feedback yet</h3>
            <p>Users will appear here once they rate agent interactions.</p>
          </div>
        </div>
      ) : (
        <div className="mgr-feedback-list">
          {visible.map((fb) => (
            <div key={fb.id} className="card mgr-feedback-card">
              <div className="mgr-feedback-header">
                <div>
                  <div className="mgr-feedback-user">{fb.user_name}</div>
                  <div className="text-muted small">{fb.user_email}</div>
                </div>
                <div className="mgr-feedback-meta">
                  <StarRow rating={fb.rating} />
                  <span className="text-muted small">
                    {new Date(fb.created_at).toLocaleString()}
                  </span>
                </div>
              </div>

              {fb.chat_message && (
                <div className="mgr-feedback-context">
                  <span className="rag-chunk-label">Agent message rated</span>
                  <p>{fb.chat_message}</p>
                </div>
              )}

              {fb.comment && (
                <div className="mgr-feedback-comment">
                  <span className="rag-chunk-label">User comment</span>
                  <p>"{fb.comment}"</p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
