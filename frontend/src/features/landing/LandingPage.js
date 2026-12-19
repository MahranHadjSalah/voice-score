import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Award,
  BarChart3,
  Bot,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Database,
  Globe,
  Headphones,
  Layers,
  LineChart,
  Mail,
  MessageSquareHeart,
  Mic2,
  Phone,
  PhoneCall,
  Plug,
  Quote,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  Ticket,
  User,
  Users,
  Waves,
  Zap,
} from 'lucide-react';
import './landing.css';

// ─── Content data ────────────────────────────────────────────────────────────
const SERVICES = [
  {
    icon: Mic2,
    title: 'Live call analysis',
    desc:
      'Whisper-grade speech-to-text runs on the desktop mixer and streams clean transcripts back to your admin console in real time — no post-call scraping.',
    chip: 'Real-time',
  },
  {
    icon: BarChart3,
    title: 'Voice scoring & coaching',
    desc:
      'Every call is scored on tone, clarity, structure and policy adherence. Personalised coaching exercises are auto-assigned where scores slip.',
    chip: 'AI scoring',
  },
  {
    icon: Bot,
    title: 'AI agent grounded in your KB',
    desc:
      'A retrieval-augmented chat agent that answers from your own knowledge base, escalates the hard ones, and never invents facts.',
    chip: 'RAG-powered',
  },
  {
    icon: Layers,
    title: 'Operator marketplace',
    desc:
      'Browse verified voice operators by language, skill, availability and rate. Book directly — no broker in the middle.',
    chip: 'Verified roster',
  },
  {
    icon: Ticket,
    title: 'Tickets attached to calls',
    desc:
      'Issues become tickets tied to the original conversation and transcript. Hand-offs keep all the context, every time.',
    chip: 'Workflow-ready',
  },
  {
    icon: ShieldCheck,
    title: 'Audit-grade by default',
    desc:
      'Every action, transcript and decision is logged and exportable. Compliance teams get clean evidence without chasing it.',
    chip: 'Compliance',
  },
];

const COMPETENCIES = [
  {
    icon: Cpu,
    title: 'Realtime STT engine',
    desc: 'OpenAI Whisper-class transcription at <500ms turn latency, locally on operators\' desktops.',
  },
  {
    icon: Database,
    title: 'RAG knowledge stack',
    desc: 'Embeddings, hybrid retrieval and citation tracking — your data, your phrasing, no hallucinations.',
  },
  {
    icon: ShieldCheck,
    title: 'Security & compliance',
    desc: 'Role-scoped JWT auth, audit logs, secrets management and TLS end-to-end.',
  },
  {
    icon: Plug,
    title: 'Open API & desktop SDK',
    desc: 'Hook VoiceScore into your CRM, dialer or ticketing — REST + WebSocket, fully documented.',
  },
];

const STEPS = [
  {
    n: 1,
    title: 'Install the desktop mixer',
    desc: 'Operators install the signed Windows app. It captures the call, runs STT and streams transcripts to the platform.',
  },
  {
    n: 2,
    title: 'Score, coach, ticket',
    desc: 'Every call lands in the admin and manager dashboards. AI scores it, the coaching plan adapts, tickets attach automatically.',
  },
  {
    n: 3,
    title: 'Clients message operators',
    desc: 'Clients sign in to their portal, browse the marketplace, message verified operators, and review every conversation.',
  },
];

const TEAM = [
  {
    name: 'Amélie Laurent',
    role: 'Senior Manager — Quality',
    bio: '12y leading retail-support quality programmes across EU.',
    photo:
      'https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?auto=format&fit=crop&w=600&q=80',
    badge: 'Manager',
    badgeIcon: Briefcase,
  },
  {
    name: 'Karim Benali',
    role: 'Lead Agent — Bilingual EN/AR',
    bio: '7y on premium banking voice support, 4.9★ customer rating.',
    photo:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80',
    badge: 'Agent',
    badgeIcon: Headphones,
  },
  {
    name: 'Sofia Marín',
    role: 'Operator — Healthcare voice',
    bio: 'Specialised in HIPAA-aware patient intake, ES/EN/FR.',
    photo:
      'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=600&q=80',
    badge: 'Agent',
    badgeIcon: Headphones,
  },
  {
    name: 'James O\'Connor',
    role: 'Manager — Knowledge ops',
    bio: 'Curates KB for 200+ live operators across 4 languages.',
    photo:
      'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=600&q=80',
    badge: 'Manager',
    badgeIcon: Briefcase,
  },
];

const ROLE_PORTALS = [
  {
    key: 'client',
    icon: User,
    label: 'Client',
    accent: '#2b80f7',
    image:
      'https://images.unsplash.com/photo-1556745753-b2904692b3cd?auto=format&fit=crop&w=900&q=80',
    headline: 'Reach operators directly',
    blurb: 'Message verified support agents and keep audit-ready conversation history in one place.',
    cta: 'Go to client portal',
    to: '/login/client',
  },
  {
    key: 'agent',
    icon: Headphones,
    label: 'Agent',
    accent: '#1769e8',
    image:
      'https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?auto=format&fit=crop&w=900&q=80',
    headline: 'Score every call',
    blurb: 'Live analysis, coaching exercises and the desktop mixer — everything an operator needs.',
    cta: 'Open agent workspace',
    to: '/login/agent',
  },
  {
    key: 'manager',
    icon: Briefcase,
    label: 'Manager',
    accent: '#0b3478',
    image:
      'https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=900&q=80',
    headline: 'Coach the team',
    blurb: 'Curate the knowledge base, review feedback, and manage marketplace availability.',
    cta: 'Open manager desk',
    to: '/login/manager',
  },
  {
    key: 'admin',
    icon: Shield,
    label: 'Admin',
    accent: '#1252b0',
    image:
      'https://images.unsplash.com/photo-1551434678-e076c223a692?auto=format&fit=crop&w=900&q=80',
    headline: 'Run the platform',
    blurb: 'User management, desktop telemetry, RAG knowledge ops and complete audit visibility.',
    cta: 'Open admin console',
    to: '/login/admin',
  },
];

const INDUSTRIES = [
  { icon: Building2, label: 'Retail & e-commerce' },
  { icon: Phone,     label: 'Telecom support' },
  { icon: ShieldCheck, label: 'Financial services' },
  { icon: Globe,     label: 'Travel & hospitality' },
  { icon: Award,     label: 'Healthcare voice' },
  { icon: Users,     label: 'Public sector' },
];

const PROOF = [
  { value: '24/7', label: 'live monitoring' },
  { value: '<180ms', label: 'dashboard latency' },
  { value: '4', label: 'role-based portals' },
  { value: '100%', label: 'audit retention' },
];

const TESTIMONIALS = [
  {
    quote:
      'VoiceScore replaced three tools — call review, coaching and tickets. Our team picks up the phone with a script the AI agent already pre-checked.',
    author: 'Inès D.',
    company: 'Operations director, top-3 retail support BPO',
    photo:
      'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=200&q=80',
  },
  {
    quote:
      'We finally see what every operator is saying live. The desktop mixer streams straight into the admin panel — no scraping audio files after the fact.',
    author: 'Marcus B.',
    company: 'Quality lead, healthcare contact center',
    photo:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80',
  },
  {
    quote:
      'Our managers stopped doing busywork. KB updates propagate instantly to the agent, and feedback loops to coaching exercises automatically.',
    author: 'Priya R.',
    company: 'Customer experience lead, fintech',
    photo:
      'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80',
  },
];

const PLANS = [
  {
    name: 'Starter',
    price: 'Free',
    blurb: 'Pilot the platform with up to 3 operators.',
    features: [
      '3 operator seats',
      'Live STT & scoring',
      'Email support',
      'Cloud-hosted',
    ],
    cta: 'Start free',
    to: '/register',
    accent: '#2b80f7',
  },
  {
    name: 'Team',
    price: '$49',
    suffix: '/agent/mo',
    blurb: 'For growing support teams that need coaching and audits.',
    features: [
      'Unlimited operators',
      'Coaching engine',
      'RAG knowledge base',
      'Ticket workflow',
      'Priority support',
    ],
    cta: 'Talk to sales',
    to: '/login',
    accent: '#1769e8',
    highlight: true,
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    blurb: 'On-prem or VPC, custom retention, SLAs and SSO.',
    features: [
      'Single sign-on (SAML)',
      'Dedicated infra',
      'Custom retention',
      'Compliance reviews',
    ],
    cta: 'Contact us',
    to: '/login',
    accent: '#0b3478',
  },
];

const FAQS = [
  {
    q: 'Where does the audio go?',
    a: 'The desktop mixer transcribes calls locally using a Whisper model — only the resulting transcripts and metadata are sent to the platform. Raw audio stays on the operator\'s machine unless you explicitly enable upload.',
  },
  {
    q: 'Can I bring my own LLM?',
    a: 'Yes. The AI agent and live coach point at any OpenAI-compatible endpoint — OpenAI, a self-hosted vLLM, Azure OpenAI or an in-VPC inference server.',
  },
  {
    q: 'Do you support languages other than English?',
    a: 'STT is multilingual by default (60+ languages via Whisper). The coaching, scoring rubric and knowledge base can be configured per language.',
  },
  {
    q: 'How is the platform deployed?',
    a: 'Cloud-hosted by default, or on your VPC / on-prem for Enterprise. The desktop mixer is signed and installs via MSI; auto-update is optional.',
  },
];

export default function LandingPage() {
  return (
    <main className="landing-page">
      <LandingNav />
      <Hero />
      <TrustBar />
      <SectionServices />
      <SectionHowItWorks />
      <SectionCompetencies />
      <SectionTeam />
      <SectionPortals />
      <SectionIndustries />
      <SectionTestimonials />
      <SectionPricing />
      <SectionFAQ />
      <FinalCTA />
      <LandingFooter />
    </main>
  );
}

// ─── Sub-components ──────────────────────────────────────────────────────────
function LandingNav() {
  return (
    <nav className="landing-nav">
      <Link to="/" className="landing-brand">
        <div className="landing-brand-mark">
          <Headphones size={20} />
        </div>
        <div>
          <strong>VoiceScore</strong>
          <span>Voice intelligence for support teams</span>
        </div>
      </Link>
      <div className="landing-nav-links">
        <a href="#services">Services</a>
        <a href="#team">Team</a>
        <a href="#portals">Portals</a>
        <a href="#pricing">Pricing</a>
        <Link to="/login" className="landing-nav-cta">
          Sign in
          <ArrowRight size={14} />
        </Link>
      </div>
    </nav>
  );
}

function Hero() {
  return (
    <section className="landing-hero">
      <div className="landing-hero-copy">
        <span className="landing-kicker">
          <Sparkles size={16} />
          Voice intelligence for customer support
        </span>
        <h1>
          Score every call.{' '}
          <span className="landing-gradient">Coach every operator.</span>{' '}
          Audit everything.
        </h1>
        <p>
          VoiceScore turns contact-center conversations into structured signal — live transcripts,
          scoring, coaching exercises and audit-ready history — across one admin console, one agent
          workspace and a Windows desktop mixer.
        </p>
        <div className="landing-cta-row">
          <Link to="/register" className="landing-cta-primary">
            Create a client account
            <ArrowRight size={18} />
          </Link>
          <Link to="/login" className="landing-cta-secondary">
            Sign in to your portal
          </Link>
        </div>
        <div className="landing-trust">
          <CheckCircle2 size={16} />
          No credit card. Free to evaluate.
        </div>
      </div>
      <div className="landing-hero-visual">
        <img
          src="https://images.unsplash.com/photo-1556745757-8d76bdb6984b?auto=format&fit=crop&w=1600&q=80"
          alt="Support team monitoring live calls"
        />
        <div className="landing-hero-stat">
          <span>
            <Activity size={14} />
            Live now
          </span>
          <strong>128</strong>
          <small>conversations monitored today</small>
        </div>
        <div className="landing-hero-pill">
          <Star size={14} />
          <span>4.8 / 5 average operator score</span>
        </div>
      </div>
    </section>
  );
}

function TrustBar() {
  return (
    <section className="landing-trustbar" aria-label="Trusted in production">
      <span className="landing-trustbar-label">Powering support teams worldwide</span>
      <div className="landing-trustbar-row">
        <span>NorthBank</span>
        <span>CovaCare</span>
        <span>Aurora Retail</span>
        <span>VoltTelco</span>
        <span>HelioPay</span>
        <span>Maple Travel</span>
      </div>
    </section>
  );
}

function SectionServices() {
  return (
    <section id="services" className="landing-section">
      <SectionHead
        kicker={<><Waves size={16} /> What we provide</>}
        title="A complete voice-intelligence platform — built for the way support actually works."
        sub="Six tightly integrated services that work together so your team can focus on customers, not tools."
      />
      <div className="landing-feature-grid">
        {SERVICES.map((f) => {
          const Icon = f.icon;
          return (
            <article key={f.title} className="landing-feature">
              <div className="landing-feature-head">
                <div className="landing-feature-icon">
                  <Icon size={22} />
                </div>
                <span className="landing-feature-chip">{f.chip}</span>
              </div>
              <h3>{f.title}</h3>
              <p>{f.desc}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function SectionHowItWorks() {
  return (
    <section className="landing-section landing-section-alt">
      <SectionHead
        kicker={<><LineChart size={16} /> How it works</>}
        title="From install to insight in under an hour."
        sub="No services engagement, no consulting weeks. Three steps and you're live."
      />
      <div className="landing-steps">
        {STEPS.map((s) => (
          <div key={s.n} className="landing-step">
            <div className="landing-step-num">{String(s.n).padStart(2, '0')}</div>
            <h3>{s.title}</h3>
            <p>{s.desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function SectionCompetencies() {
  return (
    <section className="landing-section">
      <SectionHead
        kicker={<><Zap size={16} /> Our competence</>}
        title="Engineering depth where it matters."
        sub="VoiceScore is built by speech, retrieval and security engineers — not stitched together from generic SaaS pieces."
      />
      <div className="landing-feature-grid landing-feature-grid--four">
        {COMPETENCIES.map((c) => {
          const Icon = c.icon;
          return (
            <article key={c.title} className="landing-feature landing-feature--compact">
              <div className="landing-feature-icon">
                <Icon size={22} />
              </div>
              <h3>{c.title}</h3>
              <p>{c.desc}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function SectionTeam() {
  return (
    <section id="team" className="landing-section landing-section-alt">
      <SectionHead
        kicker={<><Users size={16} /> Our team & operators</>}
        title="Real managers, real operators — vetted, rated and available."
        sub="The marketplace ships with verified humans, not anonymous freelancers. Here's a sample of who you'd actually work with."
      />
      <div className="landing-team-grid">
        {TEAM.map((m) => {
          const Badge = m.badgeIcon;
          return (
            <article key={m.name} className="landing-team-card">
              <div className="landing-team-photo">
                <img src={m.photo} alt={m.name} loading="lazy" />
                <span className={`landing-team-badge landing-team-badge--${m.badge.toLowerCase()}`}>
                  <Badge size={12} />
                  {m.badge}
                </span>
              </div>
              <div className="landing-team-body">
                <strong>{m.name}</strong>
                <span className="landing-team-role">{m.role}</span>
                <p>{m.bio}</p>
              </div>
            </article>
          );
        })}
      </div>
      <div className="landing-team-cta">
        <Link to="/marketplace" className="landing-cta-secondary">
          Browse the full marketplace
          <ArrowRight size={16} />
        </Link>
      </div>
    </section>
  );
}

function SectionPortals() {
  return (
    <section id="portals" className="landing-section">
      <SectionHead
        kicker={<><Users size={16} /> Four portals, one platform</>}
        title="Each role gets a workspace built for them."
        sub="Pick the entry point that fits your team. We'll route you to the right login."
      />
      <div className="landing-portal-grid">
        {ROLE_PORTALS.map((p) => {
          const Icon = p.icon;
          return (
            <Link
              key={p.key}
              to={p.to}
              className="landing-portal-card"
              style={{ '--portal-accent': p.accent }}
            >
              <div className="landing-portal-media">
                <img src={p.image} alt={p.label} loading="lazy" />
                <div className="landing-portal-overlay" />
                <span className="landing-portal-chip">
                  <Icon size={14} />
                  {p.label} portal
                </span>
              </div>
              <div className="landing-portal-body">
                <h3>{p.headline}</h3>
                <p>{p.blurb}</p>
                <span className="landing-portal-cta">
                  {p.cta}
                  <ArrowRight size={16} />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function SectionIndustries() {
  return (
    <section className="landing-section landing-section-alt">
      <SectionHead
        kicker={<><Globe size={16} /> Who uses VoiceScore</>}
        title="Built for support, deployed across industries."
        sub="The same platform powers very different conversation flows."
      />
      <div className="landing-industries">
        {INDUSTRIES.map((i) => {
          const Icon = i.icon;
          return (
            <div key={i.label} className="landing-industry">
              <Icon size={20} />
              <span>{i.label}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function SectionTestimonials() {
  return (
    <section className="landing-section">
      <SectionHead
        kicker={<><MessageSquareHeart size={16} /> What teams say</>}
        title="Built with contact centers, not for them."
        sub="Three perspectives, one platform."
      />
      <div className="landing-quote-grid">
        {TESTIMONIALS.map((t) => (
          <figure key={t.author} className="landing-quote">
            <Quote className="landing-quote-mark" size={28} />
            <blockquote>“{t.quote}”</blockquote>
            <figcaption>
              <img src={t.photo} alt={t.author} />
              <div>
                <strong>{t.author}</strong>
                <span>{t.company}</span>
              </div>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

function SectionPricing() {
  return (
    <section id="pricing" className="landing-section landing-section-alt">
      <SectionHead
        kicker={<><Star size={16} /> Pricing</>}
        title="Transparent plans. Pay for what you use."
        sub="Start free. Scale when your team scales."
      />
      <div className="landing-pricing">
        {PLANS.map((p) => (
          <article
            key={p.name}
            className={`landing-plan ${p.highlight ? 'landing-plan--featured' : ''}`}
            style={{ '--plan-accent': p.accent }}
          >
            {p.highlight && <span className="landing-plan-flag">Most popular</span>}
            <h3>{p.name}</h3>
            <div className="landing-plan-price">
              <strong>{p.price}</strong>
              {p.suffix && <span>{p.suffix}</span>}
            </div>
            <p>{p.blurb}</p>
            <ul>
              {p.features.map((f) => (
                <li key={f}>
                  <CheckCircle2 size={15} />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <Link
              to={p.to}
              className={p.highlight ? 'landing-cta-primary' : 'landing-cta-secondary'}
            >
              {p.cta}
              <ArrowRight size={16} />
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

function SectionFAQ() {
  const [open, setOpen] = useState(0);
  return (
    <section className="landing-section">
      <SectionHead
        kicker={<><PhoneCall size={16} /> FAQ</>}
        title="The questions we hear most often."
        sub="Not seeing yours? Ask our team via the contact form."
      />
      <div className="landing-faq">
        {FAQS.map((f, i) => (
          <button
            key={f.q}
            type="button"
            className={`landing-faq-item ${open === i ? 'is-open' : ''}`}
            onClick={() => setOpen(open === i ? -1 : i)}
            aria-expanded={open === i}
          >
            <span className="landing-faq-q">
              {f.q}
              <ChevronDown size={18} />
            </span>
            <span className="landing-faq-a">{f.a}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function FinalCTA() {
  return (
    <section className="landing-cta-band">
      <div>
        <h2>Ready to hear what your customers actually say?</h2>
        <p>
          Spin up a client workspace in a minute, talk to the AI agent, or sign in to an existing portal.
        </p>
      </div>
      <div className="landing-cta-band-actions">
        <Link to="/register" className="landing-cta-primary">
          Create client account
          <ArrowRight size={18} />
        </Link>
        <Link to="/agent" className="landing-cta-secondary">
          Try the AI agent
        </Link>
      </div>
    </section>
  );
}

function LandingFooter() {
  return (
    <footer className="landing-footer">
      <div className="landing-footer-brand">
        <div className="landing-brand-mark">
          <Headphones size={20} />
        </div>
        <div>
          <strong>VoiceScore</strong>
          <span>Customer support voice intelligence</span>
        </div>
      </div>
      <div className="landing-footer-cols">
        <div>
          <strong>Product</strong>
          <Link to="/login">Sign in</Link>
          <Link to="/register">Create account</Link>
          <Link to="/agent">Try the AI agent</Link>
          <Link to="/marketplace">Marketplace</Link>
        </div>
        <div>
          <strong>Resources</strong>
          <a href="#services">Services</a>
          <a href="#team">Team</a>
          <a href="#pricing">Pricing</a>
          <a href="#portals">Portals</a>
        </div>
        <div>
          <strong>Contact</strong>
          <a href="mailto:hello@voicescore.io"><Mail size={14} /> hello@voicescore.io</a>
          <a href="tel:+10000000000"><Phone size={14} /> +1 (000) 000-0000</a>
        </div>
      </div>
      <small>© {new Date().getFullYear()} VoiceScore. All rights reserved.</small>
    </footer>
  );
}

function SectionHead({ kicker, title, sub }) {
  return (
    <header className="landing-section-head">
      <span className="landing-kicker">{kicker}</span>
      <h2>{title}</h2>
      {sub && <p>{sub}</p>}
    </header>
  );
}
