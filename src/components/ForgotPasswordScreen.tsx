import React, { useEffect, useMemo, useState } from 'react';
import washdoorIcon from '../assets/washdoor-icon.png';
import '../styles/LoginScreen.css';

const THEME_KEY = 'washdoor_login_theme';

function SunIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" /><path d="M12 2v2.5M12 19.5V22M4.22 4.22l1.77 1.77M17.95 17.95l1.83 1.83M2 12h2.5M19.5 12H22M4.22 19.78l1.77-1.77M17.95 6.05l1.83-1.83" />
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
function MailIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" />
    </svg>
  );
}
function ArrowLeftIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5M12 19l-7-7 7-7" />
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

export default function ForgotPasswordScreen({ theme, onThemeChange, onBack }) {
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    try { localStorage.setItem(THEME_KEY, theme); } catch {}
  }, [theme]);

  const emailError = useMemo(() => {
    if (!touched) return '';
    if (!email.trim()) return 'Email address is required';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address';
    return '';
  }, [email, touched]);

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
            <button type="button" className="wd-theme-toggle" onClick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            </button>
          </div>
          <div className="wd-login-brand-inner">
            <p className="wd-brand-eyebrow">Account Recovery</p>
            <h1>Reset Access, <span>Stay Secure.</span></h1>
            <p className="wd-brand-copy">Password recovery will be available after the backend reset API is integrated. This screen is prepared for that secure workflow.</p>
            <div className="wd-brand-visual" aria-hidden="true">
              <div className="wd-brand-machine wd-brand-machine-reset">
                <div className="wd-machine-top"><span /><span /><span /></div>
                <div className="wd-machine-door"><div className="wd-machine-lock">?</div></div>
              </div>
              <div className="wd-brand-floats">
                <div className="wd-brand-float">
                  <span className="wd-brand-float-icon"><ShieldIcon /></span>
                  <div className="wd-brand-float-copy">
                    <strong>Secure</strong>
                    <span>Verified recovery flow</span>
                  </div>
                </div>
                <div className="wd-brand-float">
                  <span className="wd-brand-float-icon"><ClockIcon /></span>
                  <div className="wd-brand-float-copy">
                    <strong>Planned</strong>
                    <span>Backend API integration</span>
                  </div>
                </div>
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
                  <p className="wd-login-kicker">Password Recovery</p>
                  <h2>Forgot Password</h2>
                  <p className="wd-login-sub">Enter your email address and we'll guide you through the reset process once recovery is enabled.</p>
                </div>
              </div>
              <button type="button" className="wd-theme-toggle wd-theme-toggle-mobile" onClick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
                {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
              </button>
            </div>

            <form className="wd-login-form" onSubmit={(e) => { e.preventDefault(); setTouched(true); }} noValidate>
              <label className="wd-field">
                <span>Email Address</span>
                <div className={`wd-input-wrap ${emailError ? 'has-error' : ''}`}>
                  {/* <span className="wd-input-icon"><MailIcon /></span> */}
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => setTouched(true)}
                    placeholder="admin@washdoor.com"
                    aria-invalid={!!emailError}
                    aria-describedby={emailError ? 'wd-forgot-email-error' : undefined}
                  />
                </div>
                <div className="wd-field-error" id="wd-forgot-email-error" role="status">{emailError}</div>
              </label>

              <div className="wd-login-alert wd-login-alert-info" role="status">
                <span className="wd-alert-dot" />
                Password recovery is not yet available. This feature will be enabled when the backend reset API is integrated.
              </div>

              <button type="submit" className="wd-login-submit" disabled aria-disabled="true" title="Password recovery is not yet available">
                Send Reset Link
              </button>

              <button type="button" className="wd-back-link" onClick={onBack}>
                <ArrowLeftIcon /> Back to Sign In
              </button>
            </form>

            <p className="wd-login-footer">© {new Date().getFullYear()} Washdoor. Secure enterprise access.</p>
          </div>
        </section>
      </div>
    </div>
  );
}

