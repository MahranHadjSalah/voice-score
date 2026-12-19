import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, Lock, AlertCircle, Wifi, WifiOff, ArrowRight } from 'lucide-react';
import { vmLogin } from '../../shared/api/desktopApi.js';
import { useAuth } from '../../App.jsx';
import BrandLogo from '../../shared/components/BrandLogo.jsx';
import ThemeToggle from '../../shared/components/ThemeToggle.jsx';

export default function AuthScreen() {
  const { login, continueOffline } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(e) {
    e.preventDefault();
    if (!email || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await vmLogin(email, password);
      const { access_token, user } = res.data;
      login(access_token, user);
      navigate('/dashboard');
    } catch (err) {
      const msg = err.response?.data?.detail || err.response?.data?.message || 'Login failed. Please check your credentials.';
      setError(typeof msg === 'string' ? msg : JSON.stringify(msg));
    } finally {
      setLoading(false);
    }
  }

  function handleOffline() {
    continueOffline();
    navigate('/mixer');
  }

  return (
    <div className="auth-screen">
      {/* animated background */}
      <div className="auth-grid" />
      <div className="auth-bg-blob b1" />
      <div className="auth-bg-blob b2" />

      <ThemeToggle floating />

      <div className="auth-wrap">
        <div className="auth-brand">
          <div className="auth-logo">
            <BrandLogo size={76} alt="Voice Mixer Professional" />
          </div>
          <h1 className="auth-title">Voice Mixer Professional</h1>
          <p className="auth-subtitle">
            Sign in to access online features, or continue offline for local mixing.
          </p>
        </div>

        <div className="auth-card">
          <div className="auth-status-pill">
            <Wifi size={14} />
            <span>Online Mode</span>
            <span className="waveform" style={{ marginLeft: 'auto', height: 14 }}>
              <span /><span /><span /><span /><span />
            </span>
          </div>

          <form onSubmit={handleLogin} autoComplete="on">
            <div className="form-group">
              <label className="form-label">Email</label>
              <div className="input-wrap">
                <Mail size={15} className="input-icon" />
                <input
                  type="email"
                  className="form-input"
                  placeholder="agent@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Password</label>
              <div className="input-wrap">
                <Lock size={15} className="input-icon" />
                <input
                  type="password"
                  className="form-input"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                />
              </div>
            </div>

            {error && (
              <div className="auth-error">
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={loading}
              style={{ height: 44, marginTop: 4 }}
            >
              {loading ? (
                <>
                  <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                  Signing in…
                </>
              ) : (
                <>
                  Sign In
                  <ArrowRight size={15} />
                </>
              )}
            </button>
          </form>

          <div className="auth-divider">or</div>

          <button
            type="button"
            className="btn btn-ghost btn-block"
            onClick={handleOffline}
            style={{ height: 42 }}
          >
            <WifiOff size={15} />
            Continue Offline
          </button>
        </div>

        <p className="auth-foot">
          Accounts are created by your administrator.
        </p>
      </div>
    </div>
  );
}
