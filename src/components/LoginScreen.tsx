import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import ForgotPasswordScreen from './ForgotPasswordScreen';
import washdoorIcon from '../assets/washdoor-icon.png';
import '../styles/LoginScreen.css';

const THEME_KEY = 'washdoor_login_theme';

function getInitialTheme() {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {}
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getErrorMessage(error) {
  if (error?.userMessage) return error.userMessage;
  const msg = error?.data?.detail || error?.data?.message || error?.message;
  if (!msg) return 'Unable to sign in. Please check your credentials and try again.';
  if (/Failed to fetch|NetworkError|Unable to connect/i.test(String(msg))) {
    return 'Unable to connect to the Washdoor API. Please check your connection or try again later.';
  }
  return String(msg);
}

function MailIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 118 0v3" />
    </svg>
  );
}

  function EyeIcon({ off = false }) {
    return off ? (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 3l18 18" />
        <path d="M10.58 10.58a2 2 0 002.83 2.83" />
        <path d="M9.88 5.09A10.94 10.94 0 0112 5c5 0 9.27 3.11 11 7a11.83 11.83 0 01-4 4.82M6.61 6.61C4.62 7.87 3.07 9.71 2 12c1.73 3.89 6 7 10 7a10.94 10.94 0 005.12-1.27" />
      </svg>
    ) : (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
        <circle cx="12" cy="12" r="2.5" />
      </svg>
    );
  }

  function ClockIcon() {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    );
  }

  function ShieldIcon() {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3l7 3v5c0 5-3 7.5-7 10-4-2.5-7-5-7-10V6l7-3z" />
        <path d="M9 12l2 2 4-4" />
      </svg>
    );
  }

function SunIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2.5M12 19.5V22M4.22 4.22l1.77 1.77M17.95 17.95l1.83 1.83M2 12h2.5M19.5 12H22M4.22 19.78l1.77-1.77M17.95 6.05l1.83-1.83" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.79A9 9 0 1111.21 3c.2 0 .4 0 .6.02A7 7 0 0021 12.79z" />
    </svg>
  );
}

export default function LoginScreen() {
  const { login } = useAuth();
  const [theme, setTheme] = useState(getInitialTheme);
  const [view, setView] = useState('login');
  const [email, setEmail] = useState(() => {
    try { return localStorage.getItem('washdoor_remembered_email') || ''; } catch { return ''; }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(() => {
    try { return localStorage.getItem('washdoor_remember_me') !== 'false'; } catch { return true; }
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [touched, setTouched] = useState({ email: false, password: false });

  useEffect(() => {
    try { localStorage.setItem(THEME_KEY, theme); } catch {}
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem('washdoor_remember_me', remember ? 'true' : 'false');
      if (remember && email.trim()) localStorage.setItem('washdoor_remembered_email', email.trim());
      if (!remember) localStorage.removeItem('washdoor_remembered_email');
    } catch {}
  }, [remember, email]);

  const emailError = useMemo(() => {
    if (!touched.email) return '';
    if (!email.trim()) return 'Email address is required';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address';
    return '';
  }, [email, touched.email]);

  const passwordError = useMemo(() => {
    if (!touched.password) return '';
    if (!password) return 'Password is required';
    return '';
  }, [password, touched.password]);

  const canSubmit = email.trim() && password && !submitting;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({ email: true, password: true });
    if (!email.trim() || !password || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await login({ email: email.trim(), password });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (view === 'forgot') {
    return <ForgotPasswordScreen theme={theme} onThemeChange={setTheme} onBack={() => setView('login')} />;
  }

  return (
    <div className="wd-login-page" data-theme={theme}>
      <div className="wd-login-bg" aria-hidden="true">
        <div className="wd-login-bg-orb wd-login-bg-orb-a" />
        <div className="wd-login-bg-orb wd-login-bg-orb-b" />
        <div className="wd-login-bg-grid" />
      </div>

      <div className="wd-login-shell">
        <section className="wd-login-brand" aria-label="Washdoor brand panel">
          <div className="wd-login-brand-top">
            <div className="wd-login-brand-badge">
              <img src={washdoorIcon} alt="" />
              <span>Washdoor</span>
            </div>
            <button type="button" className="wd-theme-toggle" onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Light mode' : 'Dark mode'}>
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            </button>
          </div>

          <div className="wd-login-brand-inner">
            <p className="wd-brand-eyebrow">Laundry Management Platform</p>
            <h1>Professional Laundry Operations, <span>Securely Managed.</span></h1>
            <p className="wd-brand-copy">Sign in to manage orders, customers, billing, delivery, and store operations from one secure workspace.</p>

              <div className="wd-brand-visual" aria-hidden="true">
                <div className="wd-brand-machine">
                  <div className="wd-machine-top">
                    <span /><span /><span />
                  </div>
                  <div className="wd-machine-door">
                    <div className="wd-machine-water" />
                  </div>
                </div>
                <div className="wd-brand-floats">
                  <div className="wd-brand-float">
                    <span className="wd-brand-float-icon"><ClockIcon /></span>
                    <div className="wd-brand-float-copy">
                      <strong>Real-time</strong>
                      <span>Order tracking</span>
                    </div>
                  </div>
                  <div className="wd-brand-float">
                    <span className="wd-brand-float-icon"><ShieldIcon /></span>
                    <div className="wd-brand-float-copy">
                      <strong>Secure</strong>
                      <span>JWT authentication</span>
                    </div>
                  </div>
                </div>
              </div>

            <div className="wd-login-brand-panel">
              <div className="wd-login-brand-stat">
                <strong>Secure Access</strong>
                <span>Role-based enterprise authentication</span>
              </div>
              <div className="wd-login-brand-stat">
                <strong>Fast Operations</strong>
                <span>Built for counter and admin workflows</span>
              </div>
              <div className="wd-login-brand-stat">
                <strong>Reliable Data</strong>
                <span>PostgreSQL-backed business records</span>
              </div>
            </div>
          </div>
        </section>

        <section className="wd-login-form-wrap">
          <div className="wd-login-card" role="main">
            <div className="wd-login-card-top">
              <div className="wd-login-card-head">
                <img src={washdoorIcon} alt="Washdoor logo" className="wd-login-logo" />
                <div>
                  <p className="wd-login-kicker">Washdoor Admin Portal</p>
                  <h2>Welcome Back</h2>
                  <p className="wd-login-sub">Sign in to continue to your dashboard.</p>
                </div>
              </div>
              <button type="button" className="wd-theme-toggle wd-theme-toggle-mobile" onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
                {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
              </button>
            </div>

            <form className="wd-login-form" onSubmit={handleSubmit} noValidate>
              <label className="wd-field">
                <span>Email Address</span>
                <div className={`wd-input-wrap ${emailError ? 'has-error' : ''}`}>
                  {/* <span className="wd-input-icon"><MailIcon /></span> */}
                  <input
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                    placeholder="admin@washdoor.com"
                    aria-invalid={!!emailError}
                    aria-describedby={emailError ? 'wd-email-error' : undefined}
                  />
                </div>
                <div className="wd-field-error" id="wd-email-error" role="status">{emailError}</div>
              </label>

              <label className="wd-field">
                <span>Password</span>
                <div className={`wd-input-wrap ${passwordError ? 'has-error' : ''}`}>
                  {/* <span className="wd-input-icon"><LockIcon /></span> */}
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                    placeholder="Enter your password"
                    aria-invalid={!!passwordError}
                    aria-describedby={passwordError ? 'wd-password-error' : undefined}
                  />
                  <button type="button" className="wd-password-toggle" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                    <EyeIcon off={showPassword} />
                  </button>
                </div>
                <div className="wd-field-error" id="wd-password-error" role="status">{passwordError}</div>
              </label>

              <div className="wd-login-row">
                <label className="wd-remember">
                  <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                  <span>Remember me</span>
                </label>
                <button type="button" className="wd-link-btn" onClick={() => { setError(''); setView('forgot'); }}>Forgot password?</button>
              </div>

              {error && <div className="wd-login-alert" role="alert"><span className="wd-alert-dot" />{error}</div>}

              <button type="submit" className="wd-login-submit" disabled={!canSubmit}>
                {submitting ? <span className="wd-login-spinner" aria-hidden="true" /> : null}
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <p className="wd-login-footer">© {new Date().getFullYear()} Washdoor. Secure enterprise access.</p>
          </div>
        </section>
      </div>
    </div>
  );
}

