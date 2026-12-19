import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getUser, getUserAnalyses, updateUser, uploadUserImage } from '../api/adminApi';
import { scoreColor, AnalysisDetail } from '../../../shared/components/analysisHelpers';
import {
  ArrowLeft,
  BarChart3,
  Briefcase,
  Calendar,
  Camera,
  Check,
  IdCard,
  Loader,
  Mail,
  MapPin,
  Mic,
  TrendingUp,
  User,
} from 'lucide-react';
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';

const API_BASE = 'http://localhost:8000';
function imgUrl(path) {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  return API_BASE + path;
}

function AvatarUpload({ user, onUploaded }) {
  const fileRef = useRef();
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(imgUrl(user.image_url));

  const handleFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const localUrl = URL.createObjectURL(file);
    setPreview(localUrl);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await uploadUserImage(user.id, fd);
      setPreview(imgUrl(res.data.image_url));
      onUploaded(res.data);
    } catch {
      setPreview(imgUrl(user.image_url));
    } finally {
      setUploading(false);
      URL.revokeObjectURL(localUrl);
    }
  };

  const initials = `${user.first_name?.[0] ?? ''}${user.last_name?.[0] ?? ''}`;

  return (
    <div className="aud-avatar-wrap" onClick={() => fileRef.current.click()}>
      <input ref={fileRef} type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        style={{ display: 'none' }} onChange={handleFile} />
      {preview
        ? <img src={preview} alt={initials} className="aud-avatar-img" />
        : <div className="aud-avatar-fallback">{initials}</div>
      }
      <div className="aud-avatar-overlay">
        {uploading
          ? <Loader size={18} className="spin-anim" />
          : <Camera size={18} />
        }
      </div>
    </div>
  );
}

function ScoreRadar({ analysis }) {
  if (!analysis) return null;
  const data = [
    { metric: 'Overall', value: analysis.overall_score || 0 },
    { metric: 'Clarity', value: analysis.clarity_score || 0 },
    { metric: 'Pace', value: analysis.pace_score || 0 },
    { metric: 'Emotion', value: analysis.emotion_score || 0 },
    { metric: 'Call Center', value: analysis.call_center_score || 0 },
  ];

  return (
    <ResponsiveContainer width="100%" height={260}>
      <RadarChart data={data} cx="50%" cy="50%" outerRadius="72%">
        <PolarGrid stroke="#d8e5f5" />
        <PolarAngleAxis
          dataKey="metric"
          tick={{ fill: '#62748c', fontSize: 11, fontWeight: 700 }}
        />
        <PolarRadiusAxis
          angle={90}
          domain={[0, 100]}
          tick={{ fill: '#62748c', fontSize: 10 }}
        />
        <Radar
          dataKey="value"
          stroke="#1769e8"
          fill="rgba(23, 105, 232, 0.18)"
          strokeWidth={2}
        />
      </RadarChart>
    </ResponsiveContainer>
  );
}

function ScoreTrend({ analyses }) {
  if (!analyses || analyses.length < 2) return null;
  const data = [...analyses]
    .sort((a, b) => new Date(a.analyzed_at) - new Date(b.analyzed_at))
    .map((a) => ({
      date: new Date(a.analyzed_at).toLocaleDateString('en', { month: 'short', day: 'numeric' }),
      score: Math.round(a.overall_score || 0),
    }));

  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={data} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1769e8" stopOpacity={0.24} />
            <stop offset="100%" stopColor="#1769e8" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#d8e5f5" vertical={false} />
        <XAxis dataKey="date" axisLine={false} tickLine={false}
          tick={{ fill: '#62748c', fontSize: 11, fontWeight: 700 }} />
        <YAxis domain={[0, 100]} axisLine={false} tickLine={false}
          tick={{ fill: '#62748c', fontSize: 11, fontWeight: 700 }} />
        <Tooltip
          contentStyle={{
            borderRadius: 14,
            border: '1px solid #d8e5f5',
            boxShadow: '0 12px 32px rgba(18,82,176,0.12)',
            fontWeight: 700,
          }}
        />
        <Area
          type="monotone"
          dataKey="score"
          stroke="#1769e8"
          strokeWidth={2.5}
          fill="url(#scoreGrad)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export default function AdminUserDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [analyses, setAnalyses] = useState([]);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({});
  const [tab, setTab] = useState('info');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');

  useEffect(() => {
    getUser(id).then(r => { setUser(r.data); setForm(r.data); });
    getUserAnalyses(id).then(r => {
      setAnalyses(r.data);
      if (r.data.length) setSelected(r.data[0]);
    });
  }, [id]);

  const handleUpdate = async (e) => {
    e.preventDefault(); setSaving(true); setSaveMsg('');
    try {
      const payload = { ...form };
      if (!payload.password) delete payload.password;
      await updateUser(id, payload);
      const r = await getUser(id);
      setUser(r.data); setForm(r.data);
      setSaveMsg('Saved!'); setTab('info');
    } catch {
      setSaveMsg('Error saving changes.');
    } finally { setSaving(false); }
  };

  if (!user) return (
    <div className="admin-page" style={{ placeItems: 'center', minHeight: 400 }}>
      <div className="spin-anim" style={{ width: 32, height: 32, border: '3px solid #d8e5f5', borderTopColor: '#1769e8', borderRadius: '50%' }} />
    </div>
  );

  const bestScore = analyses.length ? Math.max(...analyses.map(a => a.overall_score || 0)) : 0;
  const avgScore = analyses.length
    ? analyses.reduce((s, a) => s + (a.overall_score || 0), 0) / analyses.length
    : 0;

  return (
    <div className="admin-page aud-page">
      {/* Back button */}
      <button className="admin-link-btn back" onClick={() => navigate('/admin/users')}>
        <ArrowLeft size={16} /> Back to Team
      </button>

      {/* Profile header */}
      <section className="admin-panel aud-profile-header">
        <div className="aud-profile-left">
          <AvatarUpload
            user={user}
            onUploaded={(updated) => { setUser(updated); setForm(updated); }}
          />
          <div className="aud-profile-info">
            <h1>{user.first_name} {user.last_name}</h1>
            <span className="aud-profile-role">
              <Briefcase size={14} />
              {user.job_title || user.role || 'Agent'}
            </span>
            <span className="aud-profile-email">
              <Mail size={14} />
              {user.email}
            </span>
          </div>
        </div>
        <div className="aud-profile-stats">
          <div className="aud-mini-stat">
            <Mic size={18} />
            <div>
              <strong>{analyses.length}</strong>
              <span>Analyses</span>
            </div>
          </div>
          <div className="aud-mini-stat">
            <TrendingUp size={18} />
            <div>
              <strong style={{ color: scoreColor(bestScore) }}>{bestScore.toFixed(0)}%</strong>
              <span>Best Score</span>
            </div>
          </div>
          <div className="aud-mini-stat">
            <BarChart3 size={18} />
            <div>
              <strong>{avgScore.toFixed(0)}%</strong>
              <span>Average</span>
            </div>
          </div>
        </div>
      </section>

      {/* Main grid */}
      <div className="aud-grid">
        {/* Left column — info/edit + radar */}
        <div className="aud-left-col">
          <section className="admin-panel">
            <div className="admin-toolbar" style={{ marginBottom: 0 }}>
              <div className="admin-tabs">
                <button className={tab === 'info' ? 'active' : ''} onClick={() => setTab('info')} type="button">Info</button>
                <button className={tab === 'edit' ? 'active' : ''} onClick={() => setTab('edit')} type="button">Edit</button>
              </div>
            </div>

            {tab === 'info' && (
              <div className="aud-info-list">
                {[
                  [IdCard, 'CIN', user.cin],
                  [Mail, 'Email', user.email],
                  [User, 'Age', user.age || '—'],
                  [User, 'Gender', user.gender || '—'],
                  [MapPin, 'State', user.state || '—'],
                  [MapPin, 'City', user.city || '—'],
                  [Calendar, 'Start Date', user.start_date || '—'],
                ].map(([Icon, k, v]) => (
                  <div key={k} className="aud-info-row">
                    <span className="aud-info-label"><Icon size={14} /> {k}</span>
                    <span className="aud-info-value">{v}</span>
                  </div>
                ))}
              </div>
            )}

            {tab === 'edit' && (
              <form onSubmit={handleUpdate} style={{ marginTop: 16 }}>
                <div className="admin-form-grid">
                  {[
                    ['first_name', 'First Name'], ['last_name', 'Last Name'],
                    ['email', 'Email'], ['password', 'New Password'],
                    ['job_title', 'Job Title'], ['state', 'State'],
                    ['city', 'City'], ['age', 'Age'],
                  ].map(([k, l]) => (
                    <label key={k} className="admin-field">
                      <span>{l}</span>
                      <input
                        type={k === 'password' ? 'password' : k === 'age' ? 'number' : 'text'}
                        value={form[k] || ''}
                        onChange={e => setForm({ ...form, [k]: e.target.value })}
                        placeholder={k === 'password' ? 'Leave blank to keep current' : ''}
                      />
                    </label>
                  ))}
                  <label className="admin-field">
                    <span>Gender</span>
                    <select value={form.gender || ''}
                      onChange={e => setForm({ ...form, gender: e.target.value })}>
                      <option value="">Select</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                    </select>
                  </label>
                </div>
                {saveMsg && (
                  <div className={`admin-alert ${saveMsg === 'Saved!' ? 'success' : 'error'}`}
                    style={{ marginTop: 14 }}>
                    {saveMsg}
                  </div>
                )}
                <div className="admin-modal-actions" style={{ marginTop: 14 }}>
                  <button type="button" className="admin-btn admin-btn-secondary"
                    onClick={() => { setTab('info'); setForm(user); }}>Cancel</button>
                  <button type="submit" className="admin-btn admin-btn-primary" disabled={saving}>
                    {saving ? 'Saving…' : 'Save Changes'}
                    {!saving && <Check size={16} />}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Radar chart */}
          {selected && (
            <section className="admin-panel">
              <div className="admin-panel-head compact">
                <div>
                  <span className="admin-section-label">Performance</span>
                  <h2>Score Radar</h2>
                </div>
              </div>
              <ScoreRadar analysis={selected} />
            </section>
          )}

          {/* Score trend */}
          {analyses.length >= 2 && (
            <section className="admin-panel">
              <div className="admin-panel-head compact">
                <div>
                  <span className="admin-section-label">Trend</span>
                  <h2>Score Evolution</h2>
                </div>
              </div>
              <ScoreTrend analyses={analyses} />
            </section>
          )}
        </div>

        {/* Right column — analyses */}
        <div className="aud-right-col">
          <section className="admin-panel">
            <div className="admin-panel-head compact">
              <div>
                <span className="admin-section-label">Archive</span>
                <h2>Voice Analyses ({analyses.length})</h2>
              </div>
            </div>

            {!analyses.length && (
              <div className="admin-empty-state compact">
                <Mic size={26} />
                <strong>No analyses yet</strong>
                <p>This agent has no voice analyses recorded.</p>
              </div>
            )}

            {analyses.length > 0 && (
              <>
                <div className="aud-analysis-list">
                  {analyses.map(a => (
                    <button key={a.id}
                      className={`aud-analysis-item ${selected?.id === a.id ? 'active' : ''}`}
                      onClick={() => setSelected(a)}
                      type="button"
                    >
                      <Mic size={16} />
                      <div className="aud-analysis-item-info">
                        <strong>{a.filename}</strong>
                        <small>{new Date(a.analyzed_at).toLocaleDateString()}</small>
                      </div>
                      <span className="admin-score-pill"
                        style={{
                          background: a.overall_score >= 70 ? '#dcfce7' : a.overall_score >= 45 ? '#fef3c7' : '#ffe4e6',
                          color: a.overall_score >= 70 ? '#166534' : a.overall_score >= 45 ? '#92400e' : '#be123c',
                        }}>
                        {a.overall_score?.toFixed(0)}%
                      </span>
                    </button>
                  ))}
                </div>
                {selected && <AnalysisDetail selected={selected} isAdmin />}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
