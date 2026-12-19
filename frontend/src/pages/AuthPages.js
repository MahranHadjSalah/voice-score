import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import Alert from '../components/Alert';
import Button from '../components/Button';
import { Input, Select } from '../components/Input';
import { useAuth } from '../shared/auth/AuthContext';
import { adminLogin, managerLogin } from '../features/admin/api/adminApi';
import { teleoperateurLogin } from '../features/teleoperateur/api/teleopApi';
import { clientLogin, clientRegister } from '../features/marketplace/api/marketplaceApi';

const roles = [
  { id: 'teleoperateur', label: 'Teleoperator' },
  { id: 'manager', label: 'Manager' },
  { id: 'admin', label: 'Admin' },
  { id: 'client', label: 'Client' },
];

function AuthHero() {
  return (
    <section className="auth-hero">
      <div className="brand">
        <span className="brand-mark"><ShieldCheck size={20} /></span>
        <span>
          <span className="brand-name">VoiceScore</span>
          <span className="brand-caption">Modern voice operations</span>
        </span>
      </div>
      <div className="auth-hero-panel">
        <div>
          <h1 className="auth-title">A calm command center for voice teams.</h1>
          <p className="auth-copy">
            Manage operators, analyze voice quality, review support conversations, and keep client service work organized in one clean interface.
          </p>
        </div>
        <div className="hero-metrics">
          <div className="mini-metric"><strong>98%</strong><span>review coverage</span></div>
          <div className="mini-metric"><strong>42</strong><span>active agents</span></div>
          <div className="mini-metric"><strong>1.2k</strong><span>monthly sessions</span></div>
        </div>
      </div>
    </section>
  );
}

export function LoginPage() {
  const [role, setRole] = useState('teleoperateur');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const auth = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (role === 'admin') {
        const res = await adminLogin(email, password);
        auth.loginAdmin(res.data.access_token, res.data.user);
        navigate('/admin/dashboard');
      } else if (role === 'manager') {
        const res = await managerLogin(email, password);
        auth.loginManager(res.data.access_token, res.data.user);
        navigate('/manager/dashboard');
      } else if (role === 'teleoperateur') {
        const res = await teleoperateurLogin(email, password);
        auth.loginUser(res.data.access_token, res.data.user);
        navigate('/teleoperateur/dashboard');
      } else {
        const res = await clientLogin(email, password);
        auth.loginClient(res.data.access_token, res.data.client);
        navigate('/user/dashboard');
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to sign in with those credentials.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <AuthHero />
      <section className="auth-form-side">
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-form-head">
            <h2 className="auth-form-title">Sign in</h2>
            <p className="auth-form-copy">Choose your workspace and continue with your account.</p>
          </div>

          <div className="role-grid">
            {roles.map((item) => (
              <button
                className={`role-option ${role === item.id ? 'active' : ''}`}
                key={item.id}
                onClick={() => setRole(item.id)}
                type="button"
              >
                {item.label}
              </button>
            ))}
          </div>

          <Input id="email" label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <Input id="password" label="Password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />

          {error ? <Alert>{error}</Alert> : null}

          <Button variant="primary" icon={ArrowRight} disabled={loading}>
            {loading ? 'Opening workspace...' : 'Open workspace'}
          </Button>
          <p className="auth-form-copy">
            New client? <Link to="/register">Create an account</Link>
          </p>
        </form>
      </section>
    </main>
  );
}

export function RegisterPage() {
  const [form, setForm] = useState({ name: '', email: '', password: '', company: '', industry: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const auth = useAuth();
  const navigate = useNavigate();

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await clientRegister(form);
      auth.loginClient(res.data.access_token, res.data.client);
      navigate('/user/dashboard');
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to create this client account.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <AuthHero />
      <section className="auth-form-side">
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-form-head">
            <h2 className="auth-form-title">Create client account</h2>
            <p className="auth-form-copy">Start a clean workspace for marketplace and support access.</p>
          </div>
          <Input id="name" label="Full name" value={form.name} onChange={(event) => update('name', event.target.value)} required />
          <Input id="company" label="Company" value={form.company} onChange={(event) => update('company', event.target.value)} />
          <Select id="industry" label="Industry" value={form.industry} onChange={(event) => update('industry', event.target.value)}>
            <option value="">Select industry</option>
            <option value="support">Customer support</option>
            <option value="sales">Sales</option>
            <option value="operations">Operations</option>
          </Select>
          <Input id="email" label="Email" type="email" value={form.email} onChange={(event) => update('email', event.target.value)} required />
          <Input id="password" label="Password" type="password" value={form.password} onChange={(event) => update('password', event.target.value)} required />
          {error ? <Alert>{error}</Alert> : null}
          <Button variant="primary" icon={ArrowRight} disabled={loading}>
            {loading ? 'Creating account...' : 'Create account'}
          </Button>
          <p className="auth-form-copy">
            Already registered? <Link to="/login">Sign in</Link>
          </p>
        </form>
      </section>
    </main>
  );
}
