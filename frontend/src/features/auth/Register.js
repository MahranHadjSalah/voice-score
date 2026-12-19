import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building,
  Headphones,
  Loader,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '../../shared/auth/AuthContext';
import { clientRegister } from '../marketplace/api/marketplaceApi';

export default function RegisterPage() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    company: '',
    phone: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { loginClient } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await clientRegister(formData);
      loginClient(res.data.access_token, res.data.client);
      navigate('/user/dashboard');
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to register account');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-hero" aria-label="VoiceScore client services platform" style={{ background: 'linear-gradient(135deg, rgba(7,30,70,0.78) 0%, rgba(23,105,232,0.52) 60%, rgba(43,128,247,0.30) 100%), url("https://images.unsplash.com/photo-1497215728101-856f4ea42174?auto=format&fit=crop&w=1400&q=85") center / cover no-repeat' }}>
        <div className="login-brand">
          <div className="login-brand-mark">
            <Headphones size={28} />
          </div>
          <div className="login-brand-copy">
            <h1>VoiceScore</h1>
            <p>Customer support voice intelligence</p>
          </div>
        </div>

        <div className="login-hero-copy">
          <span className="login-kicker">
            <Sparkles size={16} />
            Client services portal
          </span>
          <h2>Join the platform and connect with premium voice support teams.</h2>
          <p>
            Create your business client workspace to message operators directly,
            browse the marketplace, and keep every conversation audit-ready.
          </p>
        </div>

        <div className="login-hero-visual">
          <img
            src="https://images.unsplash.com/photo-1556745757-8d76bdb6984b?auto=format&fit=crop&w=1400&q=85"
            alt="Customer support team working with headsets"
          />
          <div className="login-hero-overlay" />
          <div className="login-queue-card">
            <span>
              <MessageCircle size={16} />
              Live queue
            </span>
            <strong>128</strong>
            <small>customer conversations monitored today</small>
          </div>
        </div>

        <div className="login-proof-grid" aria-label="Platform highlights">
          <div>
            <strong>24/7</strong>
            <span>conversation coverage</span>
          </div>
          <div>
            <strong>&lt;180ms</strong>
            <span>dashboard latency</span>
          </div>
          <div>
            <strong>4</strong>
            <span>role-based portals</span>
          </div>
        </div>
      </section>

      <section className="login-auth" aria-label="Create your client workspace">
        <div className="login-auth-inner">
          <div className="login-mobile-brand">
            <div className="login-brand-mark">
              <Headphones size={24} />
            </div>
            <strong>VoiceScore</strong>
          </div>

          <div className="login-header">
            <span className="login-eyebrow">
              <Users size={16} />
              New client account
            </span>
            <h1 className="login-title">Create your workspace</h1>
            <p className="login-subtitle">
              Register a client account to message operators and browse the marketplace.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="login-form">
            <div className="form-group">
              <label className="form-label">
                <User size={16} />
                Full name
              </label>
              <input
                className="form-input"
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="John Doe"
                required
                disabled={loading}
                autoComplete="name"
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                <Mail size={16} />
                Email address
              </label>
              <input
                className="form-input"
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="client@company.com"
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
                name="password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Choose a secure password"
                required
                disabled={loading}
                autoComplete="new-password"
                minLength={6}
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                <Building size={16} />
                Company <span className="form-optional">(optional)</span>
              </label>
              <input
                className="form-input"
                type="text"
                name="company"
                value={formData.company}
                onChange={handleChange}
                placeholder="Your company name"
                disabled={loading}
                autoComplete="organization"
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                <Phone size={16} />
                Phone number <span className="form-optional">(optional)</span>
              </label>
              <input
                className="form-input"
                type="tel"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="+1 234 567 890"
                disabled={loading}
                autoComplete="tel"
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
                  Creating account...
                </>
              ) : (
                <>
                  Create client workspace
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <div className="login-links">
            <span>
              Already have an account? <Link to="/login">Sign in here</Link>
            </span>
          </div>
        </div>
      </section>
    </main>
  );
}
