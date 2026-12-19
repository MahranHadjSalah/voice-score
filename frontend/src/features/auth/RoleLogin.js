import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Headphones,
  Loader,
  Lock,
  Mail,
  Shield,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../../shared/auth/AuthContext';
import { adminLogin, managerLogin } from '../admin/api/adminApi';
import { teleoperateurLogin } from '../teleoperateur/api/teleopApi';
import { clientLogin } from '../marketplace/api/marketplaceApi';
import './auth.css';

/**
 * Generic role-scoped login page.
 * Config-driven so each role gets its own hero copy + imagery
 * while sharing layout, theme and validation.
 */
export default function RoleLogin({ role }) {
  const navigate = useNavigate();
  const { loginAdmin, loginManager, loginUser, loginClient } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const cfg = ROLE_CONFIG[role];
  if (!cfg) {
    return <div style={{ padding: 40 }}>Unknown role.</div>;
  }

  const RoleIcon = cfg.icon;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (role === 'admin') {
        const res = await adminLogin(email, password);
        loginAdmin(res.data.access_token, res.data.user);
        navigate('/admin/dashboard');
      } else if (role === 'manager') {
        const res = await managerLogin(email, password);
        loginManager(res.data.access_token, res.data.user);
        navigate('/manager/dashboard');
      } else if (role === 'agent') {
        const res = await teleoperateurLogin(email, password);
        loginUser(res.data.access_token, res.data.user);
        navigate('/teleoperateur/dashboard');
      } else {
        const res = await clientLogin(email, password);
        loginClient(res.data.access_token, res.data.client);
        navigate('/user/dashboard');
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main
      className={`login-page role-page role-${role}`}
      style={{ '--role-accent': cfg.accent }}
    >
      <section className="login-hero" aria-label={`${cfg.label} workspace`} style={{ background: heroBackground(cfg.image, cfg.tint) }}>
        <div className="login-brand">
          <Link to="/login" className="login-brand-back" aria-label="Back to portal picker">
            <ArrowLeft size={18} />
          </Link>
          <div className="login-brand-mark">
            <RoleIcon size={26} />
          </div>
          <div className="login-brand-copy">
            <h1>VoiceScore</h1>
            <p>{cfg.brandSub}</p>
          </div>
        </div>

        <div className="login-hero-copy">
          <span className="login-kicker">
            <Sparkles size={16} />
            {cfg.kicker}
          </span>
          <h2>{cfg.headline}</h2>
          <p>{cfg.copy}</p>
        </div>

        <div className="login-hero-visual">
          <img src={cfg.image} alt={cfg.imageAlt} />
          <div className="login-hero-overlay" />
          <div className="login-queue-card">
            <span>
              <RoleIcon size={16} />
              {cfg.statLabel}
            </span>
            <strong>{cfg.statValue}</strong>
            <small>{cfg.statHint}</small>
          </div>
        </div>

        <div className="login-proof-grid" aria-label={`${cfg.label} highlights`}>
          {cfg.proof.map((p) => (
            <div key={p.label}>
              <strong>{p.value}</strong>
              <span>{p.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="login-auth" aria-label={`Sign in as ${cfg.label}`}>
        <div className="login-auth-inner">
          <div className="login-mobile-brand">
            <div className="login-brand-mark">
              <RoleIcon size={22} />
            </div>
            <strong>VoiceScore</strong>
          </div>

          <div className="login-header">
            <span className="login-eyebrow">
              <RoleIcon size={16} />
              {cfg.eyebrow}
            </span>
            <h1 className="login-title">{cfg.title}</h1>
            <p className="login-subtitle">{cfg.subtitle}</p>
          </div>

          <form onSubmit={handleSubmit} className="login-form">
            <div className="form-group">
              <label className="form-label">
                <Mail size={16} />
                Email address
              </label>
              <input
                className="form-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={cfg.emailPlaceholder}
                required
                disabled={loading}
                autoComplete="email"
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                <Lock size={16} />
                Password
              </label>
              <input
                className="form-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your secure password"
                required
                disabled={loading}
                autoComplete="current-password"
              />
            </div>

            {error && (
              <div className="login-error">
                <AlertCircle size={18} />
                {error}
              </div>
            )}

            <button className="login-submit" type="submit" disabled={loading}>
              {loading ? (
                <>
                  <Loader size={18} className="spin-anim" />
                  Signing in...
                </>
              ) : (
                <>
                  {cfg.cta}
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          {cfg.footerLink && (
            <div className="login-links">
              <span>{cfg.footerLink}</span>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function heroBackground(image, tint) {
  return `linear-gradient(135deg, ${tint[0]} 0%, ${tint[1]} 60%, ${tint[2]} 100%), url("${image}") center / cover no-repeat`;
}

// ─── Role configuration ────────────────────────────────────────────────────

export const ROLE_CONFIG = {
  admin: {
    label: 'Admin',
    icon: Shield,
    accent: '#1252b0',
    brandSub: 'Platform supervision',
    kicker: 'Admin control plane',
    headline: 'Supervise users, audits and the entire VoiceScore fabric.',
    copy: 'Govern roles, monitor desktop deployments, manage RAG knowledge and inspect every conversation.',
    image: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=1400&q=85',
    imageAlt: 'Server room with blue lighting',
    tint: ['rgba(7,30,70,0.82)', 'rgba(11,52,120,0.65)', 'rgba(18,82,176,0.40)'],
    statLabel: 'Audit health',
    statValue: '100%',
    statHint: 'integrity checks passing',
    proof: [
      { value: '24/7', label: 'platform monitoring' },
      { value: '4', label: 'role portals' },
      { value: '∞', label: 'audit retention' },
    ],
    eyebrow: 'Secure admin sign-in',
    title: 'Admin sign-in',
    subtitle: 'Access the supervisor layer of VoiceScore.',
    access: 'User management, audits, RAG knowledge and desktop telemetry.',
    emailPlaceholder: 'admin@voicescore.io',
    cta: 'Open admin console',
    footerLink: null,
  },
  manager: {
    label: 'Manager',
    icon: Briefcase,
    accent: '#0b3478',
    brandSub: 'Knowledge management',
    kicker: 'Manager workspace',
    headline: 'Coach the team and keep the knowledge base sharp.',
    copy: 'Update the knowledge base, review user feedback, manage availability and test the AI agent end-to-end.',
    image: 'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?auto=format&fit=crop&w=1400&q=85',
    imageAlt: 'Team meeting around a conference table',
    tint: ['rgba(7,30,70,0.78)', 'rgba(11,52,120,0.58)', 'rgba(27,109,221,0.35)'],
    statLabel: 'Knowledge sync',
    statValue: 'Live',
    statHint: 'KB updates propagated to agents',
    proof: [
      { value: '<2m', label: 'response target' },
      { value: '5★', label: 'feedback average' },
      { value: '12', label: 'live operators' },
    ],
    eyebrow: 'Manager sign-in',
    title: 'Manager sign-in',
    subtitle: 'Open your manager desk to coach the team.',
    access: 'KB management, agent feedback, marketplace availability.',
    emailPlaceholder: 'manager@voicescore.io',
    cta: 'Open manager desk',
    footerLink: null,
  },
  agent: {
    label: 'Agent',
    icon: Headphones,
    accent: '#1769e8',
    brandSub: 'Téléopérateur workspace',
    kicker: 'Agent workspace',
    headline: 'Run live calls, capture coaching and stay top of the leaderboard.',
    copy: 'Analyze calls, track coaching exercises, manage tickets and chat with the AI agent — all from one workspace.',
    image: 'https://images.unsplash.com/photo-1596524430615-b46475ddff6e?auto=format&fit=crop&w=1400&q=85',
    imageAlt: 'Customer service agent wearing headset at desk',
    tint: ['rgba(7,30,70,0.75)', 'rgba(23,105,232,0.52)', 'rgba(43,128,247,0.30)'],
    statLabel: 'Live calls',
    statValue: '128',
    statHint: 'conversations monitored today',
    proof: [
      { value: '92%', label: 'avg. call score' },
      { value: '17m', label: 'avg. handle time' },
      { value: 'A+', label: 'team coaching grade' },
    ],
    eyebrow: 'Agent sign-in',
    title: 'Agent sign-in',
    subtitle: 'Open your téléopérateur station and start analyzing.',
    access: 'Live analysis, coaching, tickets and the desktop voice mixer.',
    emailPlaceholder: 'agent@voicescore.io',
    cta: 'Open agent workspace',
    footerLink: 'Credentials are provisioned by your platform administrator.',
  },
  client: {
    label: 'Client',
    icon: User,
    accent: '#2b80f7',
    brandSub: 'Client services portal',
    kicker: 'Client portal',
    headline: 'Reach premium operators and keep every conversation audit-ready.',
    copy: 'Message agents directly, browse the marketplace of voice operators and review every call in one place.',
    image: 'https://images.unsplash.com/photo-1497215728101-856f4ea42174?auto=format&fit=crop&w=1400&q=85',
    imageAlt: 'Modern bright office workspace',
    tint: ['rgba(7,30,70,0.75)', 'rgba(23,105,232,0.48)', 'rgba(43,128,247,0.28)'],
    statLabel: 'Marketplace',
    statValue: 'Open',
    statHint: 'verified voice operators',
    proof: [
      { value: '24/7', label: 'support coverage' },
      { value: '<180ms', label: 'dashboard latency' },
      { value: '100%', label: 'audit retention' },
    ],
    eyebrow: 'Client sign-in',
    title: 'Client sign-in',
    subtitle: 'Open your client workspace to message operators.',
    access: 'Direct messaging, marketplace browsing, audit history.',
    emailPlaceholder: 'client@company.com',
    cta: 'Open client workspace',
    footerLink: (
      <>
        New here? <Link to="/register">Create a client workspace</Link>
      </>
    ),
  },
};
