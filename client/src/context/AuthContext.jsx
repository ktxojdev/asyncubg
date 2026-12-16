import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getAuthToken, setAuthToken } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dbMode, setDbMode] = useState('postgres');
  const [googleClientId, setGoogleClientId] = useState('');
  const [callbackBase, setCallbackBase] = useState('https://asyncubg.vercel.app');
  const [oauthProviders, setOauthProviders] = useState({
    google: false,
    googleOAuth: false,
    microsoft: false,
    github: false,
    discord: false
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const refreshMe = useCallback(async () => {
    const tok = getAuthToken();
    if (!tok) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const res = await api('/api/auth/me');
      if (res?.user) {
        setUser(res.user);
        return res.user;
      }
      setAuthToken('');
      setUser(null);
    } catch {
      setAuthToken('');
      setUser(null);
    } finally {
      setLoading(false);
    }
    return null;
  }, []);

  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const oauthToken = sp.get('oauth_token');
      const oauthProvider = sp.get('oauth_provider');
      const oauthLinked = sp.get('oauth_linked');
      const oauthError = sp.get('oauth_error');
      let changed = false;

      if (oauthToken) {
        setAuthToken(oauthToken);
        window.__asyncOAuthNotice = { type: 'signin', provider: oauthProvider || '' };
        sp.delete('oauth_token');
        sp.delete('oauth_provider');
        changed = true;
      } else if (oauthLinked) {
        window.__asyncOAuthNotice = { type: 'linked', provider: oauthLinked };
        sp.delete('oauth_linked');
        changed = true;
      } else if (oauthError) {
        window.__asyncOAuthNotice = { type: 'error', message: oauthError };
        sp.delete('oauth_error');
        changed = true;
      }

      if (changed) {
        const nextUrl = window.location.pathname + (sp.toString() ? `?${sp.toString()}` : '') + window.location.hash;
        window.history.replaceState(null, '', nextUrl);
      }
    } catch {}

    api('/api/auth/providers').then(d => {
      if (d?.db) setDbMode(d.db);
      if (d?.googleClientId) setGoogleClientId(d.googleClientId);
      if (d?.callbackBase) setCallbackBase(d.callbackBase);
      if (d?.providers) setOauthProviders(d.providers);
    }).catch(() => {});

    refreshMe();
  }, [refreshMe]);

  const signIn = async ({ username, password }) => {
    const res = await api('/api/auth/signin', {
      method: 'POST',
      body: { username, password }
    });
    if (res.token) setAuthToken(res.token);
    if (res.user) setUser(res.user);
    setAuthModalOpen(false);
    return res.user;
  };

  const signUp = async ({ username, email, password, displayName }) => {
    const res = await api('/api/auth/signup', {
      method: 'POST',
      body: { username, email, password, displayName }
    });
    if (res.token) setAuthToken(res.token);
    if (res.user) setUser(res.user);
    setAuthModalOpen(false);
    return res.user;
  };

  const signInWithGoogle = async (idToken) => {
    const res = await api('/api/auth/google', {
      method: 'POST',
      body: { idToken }
    });
    if (res.token) setAuthToken(res.token);
    if (res.user) setUser(res.user);
    setAuthModalOpen(false);
    return res.user;
  };

  const startOAuth = (provider, { mode = 'signin' } = {}) => {
    const cleanMode = mode === 'link' ? 'link' : 'signin';
    const tok = cleanMode === 'link' ? getAuthToken() : '';
    const params = new URLSearchParams({
      mode: cleanMode,
      origin: window.location.origin
    });
    if (tok) params.set('token', tok);
    window.location.href = `/api/auth/oauth/${encodeURIComponent(provider)}/start?${params.toString()}`;
  };

  const unlinkProvider = async (provider) => {
    const res = await api(`/api/auth/identities/${encodeURIComponent(provider)}`, {
      method: 'DELETE'
    });
    if (res.user) setUser(res.user);
    return res.user;
  };

  const updateCredentials = async ({ email, password }) => {
    const res = await api('/api/auth/credentials', {
      method: 'POST',
      body: { email, password }
    });
    if (res.user) setUser(res.user);
    return res.user;
  };

  const signOut = async () => {
    try { await api('/api/auth/signout', { method: 'POST' }); } catch {}
    setAuthToken('');
    setUser(null);
  };

  const updateProfile = async (patch) => {
    const res = await api('/api/auth/profile', {
      method: 'POST',
      body: patch
    });
    if (res.user) setUser(res.user);
    return res.user;
  };

  const syncData = async (data) => {
    if (!getAuthToken()) return null;
    const res = await api('/api/auth/sync', {
      method: 'POST',
      body: { data }
    });
    if (res.user) setUser(res.user);
    return res.data;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        dbMode,
        authModalOpen,
        setAuthModalOpen,
        refreshMe,
        signIn,
        signUp,
        signInWithGoogle,
        startOAuth,
        unlinkProvider,
        updateCredentials,
        signOut,
        googleClientId,
        callbackBase,
        oauthProviders,
        updateProfile,
        syncData
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
