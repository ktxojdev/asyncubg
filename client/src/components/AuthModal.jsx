import { useEffect, useRef, useState } from 'react';
import { Cloud, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { OAUTH_PROVIDER_LIST } from '../lib/oauthProviders';

export default function AuthModal() {
  const { authModalOpen, setAuthModalOpen, signIn, signUp, signInWithGoogle, googleClientId, oauthProviders, startOAuth } = useAuth();
  const { showToast, theme } = useApp();

  const [mode, setMode] = useState('signin');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const gsiLoadedRef = useRef(false);

  useEffect(() => {
    if (!authModalOpen || !googleClientId || gsiLoadedRef.current) return;
    if (document.getElementById('async-gsi-sdk')) {
      gsiLoadedRef.current = true;
      return;
    }
    const s = document.createElement('script');
    s.id = 'async-gsi-sdk';
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.onload = () => { gsiLoadedRef.current = true; };
    document.head.appendChild(s);
  }, [authModalOpen, googleClientId]);

  if (!authModalOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const u = await signUp({ username, email, password, displayName: username });
        showToast(`Welcome, @${u.username}`);
      } else {
        const u = await signIn({ username, password });
        showToast(`Signed in as @${u.username}`);
      }
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleGsiFallback = () => {
    if (!window.google?.accounts?.id) {
      showToast('Loading Google Sign-In... please click again');
      return;
    }
    window.google.accounts.id.initialize({
      client_id: googleClientId,
      callback: async (response) => {
        if (!response?.credential) return;
        setSubmitting(true);
        try {
          const u = await signInWithGoogle(response.credential);
          showToast(`Signed in with Google as @${u.username}`);
        } catch (err) {
          setError(err.message || 'Google sign-in failed.');
        } finally {
          setSubmitting(false);
        }
      }
    });
    window.google.accounts.id.prompt();
  };

  const handleProviderClick = (prov) => {
    setError('');
    if (prov.id === 'google') {
      if (oauthProviders?.googleOAuth) {
        startOAuth('google', { mode: 'signin' });
        return;
      }
      if (googleClientId) {
        handleGoogleGsiFallback();
        return;
      }
      showToast(`Google Sign-In requires ${prov.envHint} in Vercel env`);
      return;
    }

    if (oauthProviders?.[prov.id]) {
      startOAuth(prov.id, { mode: 'signin' });
      return;
    }
    showToast(`${prov.name} Sign-In requires ${prov.envHint} in Vercel env`);
  };

  return (
    <div className="modal-backdrop" onClick={() => setAuthModalOpen(false)}>
      <div className="modal-box" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Account">
        <button
          type="button"
          className="ibtn"
          style={{ position: 'absolute', top: 14, right: 14 }}
          onClick={() => setAuthModalOpen(false)}
          aria-label="Close"
        >
          <X size={16} strokeWidth={1.5} />
        </button>

        <div style={{ textAlign: 'center', marginBottom: 16 }}>
          <div style={{ width: 44, height: 44, margin: '0 auto 10px', borderRadius: 999, background: 'var(--brand-soft)', color: 'var(--brand)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            <Cloud size={22} strokeWidth={1.7} />
          </div>
          <h2 className="serif" style={{ fontSize: 25, margin: 0 }}>
            {mode === 'signup' ? 'Create Async Account' : 'Sign In to Async'}
          </h2>
          <p style={{ margin: '5px 0 0', fontSize: 13, color: 'var(--ink2)' }}>
            Synced across profiles, favorites &amp; linked providers.
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
          {OAUTH_PROVIDER_LIST.map(prov => {
            const src = theme === 'light' && prov.iconLight ? prov.iconLight : prov.icon;
            return (
              <button
                key={prov.id}
                type="button"
                className="btn btn--full"
                style={{ gap: 10, height: 38 }}
                disabled={submitting}
                onClick={() => handleProviderClick(prov)}
              >
                <img
                  src={src}
                  alt=""
                  width={16}
                  height={16}
                  style={{ width: 16, height: 16, borderRadius: 4, objectFit: 'contain', flexShrink: 0 }}
                />
                <span>Continue with {prov.name}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, color: 'var(--ink3)', fontSize: 11.5 }}>
          <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
          <span>or with username &amp; password</span>
          <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
        </div>

        <div className="seg" style={{ width: '100%', marginBottom: 14 }}>
          <button type="button" className={mode === 'signin' ? 'on' : ''} style={{ flex: 1 }} onClick={() => { setMode('signin'); setError(''); }}>
            Sign In
          </button>
          <button type="button" className={mode === 'signup' ? 'on' : ''} style={{ flex: 1 }} onClick={() => { setMode('signup'); setError(''); }}>
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {error && (
            <div style={{ padding: '8px 12px', borderRadius: 12, background: 'rgba(248,113,113,0.12)', border: '1px solid rgba(248,113,113,0.35)', color: 'var(--danger)', fontSize: 13 }}>
              {error}
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 5 }}>
              {mode === 'signup' ? 'Username' : 'Username or Email'}
            </label>
            <input
              className="input"
              type="text"
              required
              minLength={3}
              maxLength={40}
              placeholder={mode === 'signup' ? 'e.g. alex_dev' : 'Username or email'}
              value={username}
              onChange={e => setUsername(e.target.value)}
            />
          </div>

          {mode === 'signup' && (
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 5 }}>
                Email <span style={{ color: 'var(--ink3)', fontWeight: 400 }}>(optional)</span>
              </label>
              <input
                className="input"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
              />
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 5 }}>
              Password
            </label>
            <input
              className="input"
              type="password"
              required
              minLength={4}
              placeholder="At least 4 characters"
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn--brand btn--full" disabled={submitting} style={{ marginTop: 6 }}>
            {submitting ? 'Please wait...' : (mode === 'signup' ? 'Create Account' : 'Sign In')}
          </button>
        </form>
      </div>
    </div>
  );
}
