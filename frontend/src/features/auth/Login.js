import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  Headphones,
  Shield,
  Sparkles,
  User,
} from 'lucide-react';
import './auth.css';
import './login-hub.css';

const ROLE_CARDS = [
  {
    key: 'client',
    to: '/login/client',
    icon: User,
    label: 'Client',
    tagline: 'Client services portal',
    description: 'Message operators and browse the marketplace.',
    bullets: ['Direct chat with agents', 'Marketplace browsing', 'Audit-ready history'],
    accent: '#2b80f7',
    image:
      'https://images.unsplash.com/photo-1556745753-b2904692b3cd?auto=format&fit=crop&w=900&q=80',
  },
  {
    key: 'agent',
    to: '/login/agent',
    icon: Headphones,
    label: 'Agent',
    tagline: 'Téléopérateur workspace',
    description: 'Run calls, score audio, coach yourself, beat your last score.',
    bullets: ['Live call analysis', 'Coaching exercises', 'Ticket queue'],
    accent: '#1769e8',
    image:
      'https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?auto=format&fit=crop&w=900&q=80',
  },
  {
    key: 'manager',
    to: '/login/manager',
    icon: Briefcase,
    label: 'Manager',
    tagline: 'Manager desk',
    description: 'Coach the team, update the knowledge base, review feedback.',
    bullets: ['KB management', 'Operator feedback', 'Marketplace availability'],
    accent: '#0b3478',
    image:
      'https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=900&q=80',
  },
  {
    key: 'admin',
    to: '/login/admin',
    icon: Shield,
    label: 'Admin',
    tagline: 'Admin control plane',
    description: 'Supervise users, audits, prompts and platform operations.',
    bullets: ['User & role management', 'Desktop telemetry', 'RAG knowledge ops'],
    accent: '#1252b0',
    image:
      'https://images.unsplash.com/photo-1551434678-e076c223a692?auto=format&fit=crop&w=900&q=80',
  },
];

export default function LoginHub() {
  return (
    <main className="hub-page">
      <div className="hub-shell">
        <header className="hub-header">
          <Link to="/" className="hub-brand">
            <div className="hub-brand-mark">
              <Headphones size={22} />
            </div>
            <div>
              <strong>VoiceScore</strong>
              <span>Customer support voice intelligence</span>
            </div>
          </Link>

          <Link to="/register" className="hub-secondary">
            Create client account
            <ArrowRight size={16} />
          </Link>
        </header>

        <section className="hub-hero">
          <span className="hub-kicker">
            <Sparkles size={16} />
            Sign in to your workspace
          </span>
          <h1>Choose your portal</h1>
          <p>
            Each role has its own purpose-built workspace. Pick the one that matches your team and we'll
            take you to a secure sign-in.
          </p>
        </section>

        <section className="hub-grid" aria-label="Role portals">
          {ROLE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.key}
                to={card.to}
                className="hub-card"
                style={{ '--card-accent': card.accent }}
              >
                <div className="hub-card-media">
                  <img src={card.image} alt={card.label} loading="lazy" />
                  <div className="hub-card-overlay" />
                  <span className="hub-card-chip">
                    <Icon size={14} />
                    {card.tagline}
                  </span>
                </div>
                <div className="hub-card-body">
                  <div className="hub-card-title">
                    <h2>{card.label}</h2>
                    <span className="hub-card-arrow">
                      <ArrowRight size={18} />
                    </span>
                  </div>
                  <p>{card.description}</p>
                  <ul>
                    {card.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </div>
              </Link>
            );
          })}
        </section>

        <footer className="hub-footer">
          <span>
            New here? <Link to="/register">Create a client workspace</Link>
          </span>
          <span>
            Just exploring? <Link to="/agent">Talk to the AI agent without signing in</Link>
          </span>
        </footer>
      </div>
    </main>
  );
}
