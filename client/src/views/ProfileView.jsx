import { assetUrl } from '../lib/api';
import { useEffect, useState } from 'react';
import { Check, KeyRound, Link2, Unlink } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { OAUTH_PROVIDER_LIST } from '../lib/oauthProviders';

const SWATCHES = [
  '#f4f4f5', '#a1a1aa', '#71717a', '#3f3f46',
  '#e4e4e7', '#d4d4d8', '#262626', '#0e0e0e',
  'linear-gradient(135deg,#3f3f46,#a1a1aa)',
  'linear-gradient(135deg,#0e0e0e,#71717a)'
];

export default function ProfileView() {
  const {
    user,
    setAuthModalOpen,
    updateProfile,
    updateCredentials,
    oauthProviders,
    googleClientId,
    startOAuth,
    unlinkProvider,
    signInWithGoogle,
    signOut
  } = useAuth();
  const { showToast, theme } = useApp();

  const [displayName, setDisplayName] = useState('');
  const [pronouns, setPronouns] = useState('');
  const [bio, setBio] = useState('');
  const [banner, setBanner] = useState('#f4f4f5');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const [loginEmail, setLoginEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingCreds, setSavingCreds] = useState(false);
  const [linkingId, setLinkingId] = useState('');

  useEffect(() => {
    if (user) {
      setDisplayName(user.display_name || user.username || '');
      setPronouns(user.pronouns || user.profile?.pronouns || '');
      setBio(user.bio || '');
      setBanner(user.banner || user.profile?.banner || '#f4f4f5');
      setAvatarUrl(user.avatar_url || '');
      setLoginEmail(user.email || '');
      setAvatarFailed(false);
    }
  }, [user]);

  if (!user) {
    return (
      <div className="page view-wrap">
        <div className="card" style={{ maxWidth: 460, margin: '48px auto', textAlign: 'center' }}>
          <h2 className="serif" style={{ fontSize: 28, margin: '0 0 8px' }}>Sign In Required</h2>
          <p style={{ margin: '0 0 18px', color: 'var(--ink2)' }}>
            Sign in or create an account to customize your profile card, connect providers, and sync your library.
          </p>
          <button type="button" className="btn btn--brand" onClick={() => setAuthModalOpen(true)}>
            Sign In / Create Account
          </button>
        </div>
      </div>
    );
  }

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        display_name: displayName,
        pronouns,
        bio,
        banner,
        avatar_url: avatarUrl
      });
      showToast('Profile saved to database.');
    } catch (err) {
      showToast(err.message);
    } finally {
      setSaving(false);
    }
  };

  const saveCreds = async (e) => {
    e.preventDefault();
    setSavingCreds(true);
    try {
      await updateCredentials({ email: loginEmail, password: newPassword });
      setNewPassword('');
      showToast('Login credentials updated.');
    } catch (err) {
      showToast(err.message || 'Could not update credentials.');
    } finally {
      setSavingCreds(false);
    }
  };

  const handleLink = async (prov) => {
    if (prov.id === 'google') {
      if (oauthProviders?.googleOAuth) {
        startOAuth('google', { mode: 'link' });
        return;
      }
      if (googleClientId && window.google?.accounts?.id) {
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: async (response) => {
            if (!response?.credential) return;
            setLinkingId('google');
            try {
              await signInWithGoogle(response.credential);
              showToast('Linked Google to your account');
            } catch (err) {
              showToast(err.message || 'Could not link Google');
            } finally {
              setLinkingId('');
            }
          }
        });
        window.google.accounts.id.prompt();
        return;
      }
      showToast(`Google linking requires ${prov.envHint} in Vercel env`);
      return;
    }

    if (oauthProviders?.[prov.id]) {
      startOAuth(prov.id, { mode: 'link' });
      return;
    }
    showToast(`${prov.name} linking requires ${prov.envHint} in Vercel env`);
  };

  const handleUnlink = async (prov) => {
    setLinkingId(prov.id);
    try {
      await unlinkProvider(prov.id);
      showToast(`Unlinked ${prov.name}`);
    } catch (err) {
      showToast(err.message || `Could not unlink ${prov.name}`);
    } finally {
      setLinkingId('');
    }
  };

  const identities = Array.isArray(user.identities) ? user.identities : [];
  const identityByProvider = Object.fromEntries(identities.map(i => [i.provider, i]));

  const bannerStyle = banner.startsWith('http') || banner.startsWith('data:')
    ? { backgroundImage: `url(${banner})` }
    : { background: banner || 'var(--brand-soft)' };

  return (
    <div className="page page--wide view-wrap">
      <div className="page-head">
        <div>
          <h1 className="serif">@{user.username}</h1>
          <p>Customize your profile, linked providers &amp; identity.</p>
        </div>
        <div className="page-head__actions">
          <button type="button" className="btn" onClick={async () => { await signOut(); showToast('Signed out'); }}>
            Sign Out
          </button>
          <button type="button" className="btn btn--brand" onClick={save} disabled={saving}>
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </div>

      <div className="prof-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 style={{ fontSize: 16, margin: 0 }}>Identity &amp; Bio</h2>
              <div className="grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 5 }}>Display Name</label>
                  <input className="input" maxLength={32} value={displayName} onChange={e => setDisplayName(e.target.value)} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 5 }}>Pronouns</label>
                  <input className="input" maxLength={24} placeholder="e.g. they/them" value={pronouns} onChange={e => setPronouns(e.target.value)} />
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 5 }}>Bio</label>
                <textarea className="textarea" maxLength={350} placeholder="Tell people a bit about yourself..." value={bio} onChange={e => setBio(e.target.value)} />
              </div>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 style={{ fontSize: 16, margin: 0 }}>Avatar &amp; Banner</h2>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 5 }}>Avatar URL</label>
                <input className="input" value={avatarUrl} onChange={e => setAvatarUrl(e.target.value)} placeholder="https://..." />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 5 }}>Banner Color / Gradient / URL</label>
                <input className="input" value={banner} onChange={e => setBanner(e.target.value)} />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                  {SWATCHES.map(sw => (
                    <button
                      key={sw}
                      type="button"
                      onClick={() => setBanner(sw)}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: '50%',
                        background: sw,
                        border: banner === sw ? '2px solid var(--ink)' : '2px solid transparent'
                      }}
                      aria-label={sw}
                    />
                  ))}
                </div>
              </div>
            </div>
          </form>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Link2 size={17} style={{ color: 'var(--brand)' }} />
              <div>
                <h2 style={{ fontSize: 16, margin: 0 }}>Connected Accounts</h2>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--ink2)' }}>
                  Link Google, Microsoft, GitHub, or Discord to sign in to @{user.username} from any provider.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {OAUTH_PROVIDER_LIST.map(prov => {
                const linked = identityByProvider[prov.id];
                const src = theme === 'light' && prov.iconLight ? prov.iconLight : prov.icon;
                const ready = prov.id === 'google'
                  ? Boolean(oauthProviders?.googleOAuth || googleClientId)
                  : Boolean(oauthProviders?.[prov.id]);
                const subText = linked
                  ? (linked.email || linked.username || 'Connected')
                  : (ready ? 'Not linked' : `Needs ${prov.envHint}`);

                return (
                  <div
                    key={prov.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '10px 14px',
                      borderRadius: 999,
                      background: 'var(--bg)',
                      border: '1px solid var(--line)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <img
                        src={src}
                        alt=""
                        width={18}
                        height={18}
                        style={{ width: 18, height: 18, borderRadius: 4, objectFit: 'contain', flexShrink: 0 }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span>{prov.name}</span>
                          {linked && (
                            <span className="badge" style={{ color: 'var(--ok)', padding: '2px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Check size={11} /> Connected
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--ink3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {subText}
                        </div>
                      </div>
                    </div>

                    {linked ? (
                      <button
                        type="button"
                        className="btn btn--sm"
                        disabled={linkingId === prov.id}
                        onClick={() => handleUnlink(prov)}
                      >
                        <Unlink size={13} />
                        <span>Unlink</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--sm btn--brand"
                        disabled={linkingId === prov.id}
                        onClick={() => handleLink(prov)}
                      >
                        <Link2 size={13} />
                        <span>Link</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <form className="card" onSubmit={saveCreds} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <KeyRound size={17} style={{ color: 'var(--brand)' }} />
              <div>
                <h2 style={{ fontSize: 16, margin: 0 }}>Email &amp; Password Login</h2>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--ink2)' }}>
                  Set or update your email and password so you can also sign in directly without an external provider.
                </p>
              </div>
            </div>
            <div className="grid-2">
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 5 }}>Email</label>
                <input className="input" type="email" placeholder="you@example.com" value={loginEmail} onChange={e => setLoginEmail(e.target.value)} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 5 }}>New Password (optional)</label>
                <input className="input" type="password" minLength={4} placeholder="Leave blank to keep current" value={newPassword} onChange={e => setNewPassword(e.target.value)} />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn--sm" disabled={savingCreds}>
                {savingCreds ? 'Updating...' : 'Update Email & Password'}
              </button>
            </div>
          </form>
        </div>

        <div className="card pcard" style={{ padding: 0 }}>
          <div className="pcard__banner" style={bannerStyle} />
          <div className="pcard__body">
            {avatarUrl && !avatarFailed ? (
              <img className="pcard__av" src={assetUrl(avatarUrl)} alt="" onError={() => setAvatarFailed(true)} />
            ) : (
              <div
                className="pcard__av"
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, fontWeight: 700, color: 'var(--brand)' }}
              >
                {(displayName || user.username || 'A')[0].toUpperCase()}
              </div>
            )}
            <div style={{ fontSize: 18, fontWeight: 700 }}>{displayName || user.username}</div>
            <div style={{ fontSize: 12.5, color: 'var(--ink2)', marginTop: 2 }}>
              @{user.username} {pronouns ? `· ${pronouns}` : ''}
            </div>
            {identities.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                {identities.map(id => {
                  const p = OAUTH_PROVIDER_LIST.find(x => x.id === id.provider);
                  if (!p) return null;
                  const src = theme === 'light' && p.iconLight ? p.iconLight : p.icon;
                  return (
                    <span
                      key={id.provider}
                      className="badge"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 8px' }}
                    >
                      <img src={src} alt="" width={12} height={12} style={{ width: 12, height: 12, borderRadius: 3 }} />
                      <span>{p.name}</span>
                    </span>
                  );
                })}
              </div>
            )}
            {bio && <p style={{ fontSize: 13, color: 'var(--ink2)', margin: '10px 0 0', whiteSpace: 'pre-wrap' }}>{bio}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
