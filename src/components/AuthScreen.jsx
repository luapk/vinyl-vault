import { useState } from 'react';
import { APP_NAME, SCRIPT } from '../lib/brand.js';
import { t } from '../lib/i18n.js';
import LanguageSelect from './LanguageSelect.jsx';

// Matches the mode-switch link beneath it rather than inventing a third
// treatment for the quietest line on the screen.
const legalLink = {
  color: 'rgba(var(--fg),0.8)',
  textDecoration: 'underline',
  textUnderlineOffset: 3,
};

// Google's own mark, inlined: an external asset would be one more thing that
// can fail to load on the very first screen a new user sees.
function GoogleMark() {
  return (
    <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#4285F4" d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z" />
      <path fill="#34A853" d="M24 46c5.94 0 10.92-1.97 14.56-5.33l-7.11-5.52c-1.97 1.32-4.49 2.1-7.45 2.1-5.73 0-10.58-3.87-12.31-9.07H4.34v5.7C7.96 41.07 15.4 46 24 46z" />
      <path fill="#FBBC05" d="M11.69 28.18C11.25 26.86 11 25.45 11 24s.25-2.86.69-4.18v-5.7H4.34C2.85 17.09 2 20.45 2 24s.85 6.91 2.34 9.88l7.35-5.7z" />
      <path fill="#EA4335" d="M24 10.75c3.23 0 6.13 1.11 8.41 3.29l6.31-6.31C34.91 4.18 29.93 2 24 2 15.4 2 7.96 6.93 4.34 14.12l7.35 5.7c1.73-5.2 6.58-9.07 12.31-9.07z" />
    </svg>
  );
}

function EyeIcon({ open }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1.8 12S5.4 5.4 12 5.4 22.2 12 22.2 12 18.6 18.6 12 18.6 1.8 12 1.8 12Z" />
      <circle cx="12" cy="12" r="3.2" />
      {!open && <path d="M3.5 3.5l17 17" />}
    </svg>
  );
}

export default function AuthScreen({ onSignIn, onSignUp, onGoogle, loading: authLoading, initialMode = 'signup' }) {
  const [mode, setMode]               = useState(initialMode);
  const [email, setEmail]             = useState('');
  const [password, setPassword]       = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy]               = useState(false);
  const [error, setError]             = useState('');
  const [success, setSuccess]         = useState('');
  const [googleBusy, setGoogleBusy]   = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      if (mode === 'signin') {
        await onSignIn(email, password);
      } else {
        if (!email || !password) throw new Error(t('auth.required'));
        await onSignUp(email, password, displayName);
        setSuccess(t('auth.checkEmail'));
        setMode('signin');
        setEmail('');
        setPassword('');
      }
    } catch (err) {
      setError(err.message || t('auth.wrong'));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setError('');
    setSuccess('');
    setGoogleBusy(true);
    try {
      // On success this navigates away to Google, so busy is never cleared
      // here: leaving the spinner up is right until the redirect happens.
      await onGoogle();
    } catch (err) {
      setError(err.message || 'Could not start Google sign-in');
      setGoogleBusy(false);
    }
  }

  const isLoading = busy || authLoading || googleBusy;

  return (
    <div className="min-h-screen flex items-center justify-center px-4" style={{
      background: 'radial-gradient(ellipse at 40% 10%, rgba(var(--fg),0.07) 0%, transparent 55%), radial-gradient(ellipse at 70% 90%, rgba(var(--fg),0.04) 0%, transparent 50%), var(--bg-hex)',
    }}>
      {/* Subtle depth layers */}
      <div style={{
        position: 'fixed', inset: 0, pointerEvents: 'none',
        background: 'radial-gradient(ellipse at 50% 0%, rgba(var(--fg),0.05) 0%, transparent 40%)',
      }} />

      <div className="w-full max-w-sm relative">
        {/* Wordmark only -- the crate illustration that used to sit above it
            is the app's own icon, and repeating it here just pushed the form
            down the screen. */}
        <div className="flex justify-center mb-10">
          <img
            src={isLight ? SCRIPT.black : SCRIPT.white}
            alt={APP_NAME}
            style={{ width: 200, height: 'auto', opacity: 0.92 }}
          />
        </div>

        {/* 3D glass card */}
        <div style={{
          borderRadius: 24,
          padding: '28px 28px 24px',
          background: 'rgba(var(--bg),0.95)',
          border: '1px solid rgba(var(--fg),0.12)',
          backdropFilter: 'blur(32px)',
          WebkitBackdropFilter: 'blur(32px)',
          boxShadow: '0 32px 64px rgba(0,0,0,0.6), inset 0 1px 0 rgba(var(--fg),0.12), inset 0 -1px 0 rgba(0,0,0,0.3)',
        }}>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: 'rgba(var(--fg),0.9)', marginBottom: 20, letterSpacing: '-0.01em' }}>
            {success ? t('auth.inbox') : mode === 'signup' ? t('auth.createTitle') : t('auth.welcome')}
          </h2>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {mode === 'signup' && (
              <div>
                <label style={{ display: 'block', fontSize: 11, color: 'rgba(var(--fg),0.4)', marginBottom: 6, fontFamily: 'monospace' }}>
                  {t('auth.yourName')}
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={e => setDisplayName(e.target.value)}
                  placeholder={t('auth.namePh')}
                  autoComplete="name"
                  style={{
                    width: '100%', boxSizing: 'border-box',
                    padding: '10px 14px', borderRadius: 12,
                    fontSize: 13, color: 'rgba(var(--fg),0.92)',
                    background: 'rgba(var(--fg),0.05)',
                    border: '1px solid rgba(var(--fg),0.1)',
                    outline: 'none', transition: 'border-color 0.15s',
                  }}
                  className="placeholder-white/20"
                  onFocus={e => e.target.style.borderColor = 'rgba(var(--fg),0.35)'}
                  onBlur={e => e.target.style.borderColor = 'rgba(var(--fg),0.1)'}
                />
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: 11, color: 'rgba(var(--fg),0.4)', marginBottom: 6, fontFamily: 'monospace' }}>
                {t('auth.email')}
              </label>
              <input
                type="email"
                value={email}
                onChange={e => { setEmail(e.target.value); setSuccess(''); }}
                placeholder="you@example.com"
                required
                autoComplete="email"
                style={{
                  width: '100%', boxSizing: 'border-box',
                  padding: '10px 14px', borderRadius: 12,
                  fontSize: 13, color: 'rgba(var(--fg),0.92)',
                  background: 'rgba(var(--fg),0.05)',
                  border: '1px solid rgba(var(--fg),0.1)',
                  outline: 'none', transition: 'border-color 0.15s',
                }}
                className="placeholder-white/20"
                onFocus={e => e.target.style.borderColor = 'rgba(var(--fg),0.35)'}
                onBlur={e => e.target.style.borderColor = 'rgba(var(--fg),0.1)'}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 11, color: 'rgba(var(--fg),0.4)', marginBottom: 6, fontFamily: 'monospace' }}>
                {t('auth.password')}
              </label>
              {/* The reveal toggle sits inside the field. Typing a password
                  blind on a phone keyboard is where sign-in attempts die. */}
              <div style={{ position: 'relative' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => { setPassword(e.target.value); setSuccess(''); }}
                  placeholder="••••••••"
                  required
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  style={{
                    width: '100%', boxSizing: 'border-box',
                    padding: '10px 44px 10px 14px', borderRadius: 12,
                    fontSize: 13, color: 'rgba(var(--fg),0.92)',
                    background: 'rgba(var(--fg),0.05)',
                    border: '1px solid rgba(var(--fg),0.1)',
                    outline: 'none', transition: 'border-color 0.15s',
                  }}
                  className="placeholder-white/20"
                  onFocus={e => e.target.style.borderColor = 'rgba(var(--fg),0.35)'}
                  onBlur={e => e.target.style.borderColor = 'rgba(var(--fg),0.1)'}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label={showPassword ? t('auth.hide') : t('auth.show')}
                  title={showPassword ? t('auth.hide') : t('auth.show')}
                  style={{
                    position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    width: 36, height: 36, borderRadius: 10,
                    background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                    color: 'rgba(var(--fg),0.45)',
                  }}>
                  <EyeIcon open={showPassword} />
                </button>
              </div>
            </div>

            {error && (
              <p style={{ fontSize: 12, borderRadius: 10, padding: '8px 12px', background: 'rgba(239,68,68,0.12)', color: isLight ? '#b3261e' : '#fca5a5', border: '1px solid rgba(239,68,68,0.28)', margin: 0 }}>
                {error}
              </p>
            )}
            {success && (
              <p style={{ fontSize: 12, borderRadius: 10, padding: '8px 12px', background: 'rgba(var(--fg),0.06)', color: 'rgba(var(--fg),0.7)', border: '1px solid rgba(var(--fg),0.12)', margin: 0 }}>
                {success}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoading}
              style={{
                width: '100%', padding: '11px 0', borderRadius: 12,
                fontSize: 13, fontWeight: 600,
                color: isLoading ? 'rgba(var(--bg),0.6)' : 'var(--bg-hex)',
                background: isLoading ? 'rgba(var(--fg),0.35)' : 'var(--fg-hex)',
                border: 'none',
                boxShadow: 'none',
                cursor: isLoading ? 'not-allowed' : 'pointer',
                transition: 'all 0.15s',
                marginTop: 4,
              }}>
              {isLoading ? t('auth.wait') : mode === 'signup' ? t('auth.create') : t('auth.signIn')}
            </button>
          </form>

          {onGoogle && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '16px 0' }}>
                <span style={{ flex: 1, height: 1, background: 'rgba(var(--fg),0.12)' }} />
                <span style={{ fontSize: 11, fontFamily: 'monospace', color: 'rgba(var(--fg),0.3)' }}>{t('auth.or')}</span>
                <span style={{ flex: 1, height: 1, background: 'rgba(var(--fg),0.12)' }} />
              </div>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={isLoading}
                style={{
                  width: '100%', padding: '10px 0', borderRadius: 12,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                  fontSize: 13, fontWeight: 600, color: '#1f1f1f',
                  background: googleBusy ? 'rgba(255,255,255,0.6)' : '#fff',
                  border: '1px solid rgba(var(--fg),0.18)',
                  boxShadow: '0 2px 10px rgba(0,0,0,0.18)',
                  cursor: isLoading ? 'not-allowed' : 'pointer',
                  transition: 'opacity 0.15s',
                  opacity: isLoading && !googleBusy ? 0.6 : 1,
                }}>
                <GoogleMark />
                {googleBusy ? t('auth.googleBusy') : t('auth.google')}
              </button>
            </>
          )}

          <p style={{ textAlign: 'center', fontSize: 12, color: 'rgba(var(--fg),0.6)', marginTop: 20, marginBottom: 0 }}>
            {mode === 'signup' ? (
              <>{t('pricing.have')}{' '}
                <button onClick={() => { setMode('signin'); setError(''); setSuccess(''); }}
                  style={{ color: 'rgba(var(--fg),0.8)', textDecoration: 'underline', textUnderlineOffset: 3, background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, padding: 0 }}>
                  {t('auth.signIn')}
                </button>
              </>
            ) : (
              <>{t('auth.newHere')}{' '}
                <button onClick={() => { setMode('signup'); setError(''); setSuccess(''); }}
                  style={{ color: 'rgba(var(--fg),0.8)', textDecoration: 'underline', textUnderlineOffset: 3, background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, padding: 0 }}>
                  {t('auth.createLink')}
                </button>
              </>
            )}
          </p>

          {/* The legal line lives HERE and not only in SiteFooter, which
              renders inside the signed-in app. This is the screen where the
              account is created and the email address is collected, so it is
              the screen where both pages have to be reachable:
              UK GDPR Art 13 wants the privacy notice given at the point data
              is collected, and the Consumer Contracts Regulations want the
              pre-contract terms available before the person is bound. A
              signed-in-only footer is too late for both. Google's OAuth
              review and Stripe's account review also look for a privacy
              policy reachable WITHOUT an account, which is exactly this page.

              They open in a new tab on purpose: reading the terms must not
              cost somebody the email and password they have already typed. */}
          <p style={{ textAlign: 'center', fontSize: 11.5, lineHeight: 1.6, color: 'rgba(var(--fg),0.6)', marginTop: 14, marginBottom: 0 }}>
            {mode === 'signup' ? (
              <>{t('auth.agreeA')}{' '}
                <a href="/terms" target="_blank" rel="noopener noreferrer" style={legalLink}>{t('legal.terms')}</a>
                {' '}{t('auth.and')}{' '}
                <a href="/privacy" target="_blank" rel="noopener noreferrer" style={legalLink}>{t('legal.privacyPolicy')}</a>{t('auth.agreeB')}
              </>
            ) : (
              <>
                <a href="/terms" target="_blank" rel="noopener noreferrer" style={legalLink}>{t('legal.terms')}</a>
                <span style={{ padding: '0 8px', opacity: 0.5 }}>&middot;</span>
                <a href="/privacy" target="_blank" rel="noopener noreferrer" style={legalLink}>{t('legal.privacy')}</a>
              </>
            )}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 14 }}>
            <LanguageSelect />
          </div>
        </div>
      </div>
    </div>
  );
}
