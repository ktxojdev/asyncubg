import {
  Home, Cloud, Gamepad2, Music, Film, Sparkles, Settings,
  Search, Sun, Moon, User, Radio
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { isOwnerUser } from './LiveBridge';

const NAV_ITEMS = [
  { id: 'games', label: 'Games', Icon: Gamepad2 },
  { id: 'music', label: 'Music', Icon: Music },
  { id: 'movies', label: 'Movies & TV', Icon: Film },
  { id: 'ai', label: 'AI', Icon: Sparkles },
  { id: 'settings', label: 'Settings', Icon: Settings }
];

export default function Header() {
  const { view, navigate, theme, setTheme, navMode, setPaletteOpen } = useApp();
  const { user, setAuthModalOpen } = useAuth();

  if (navMode === 'sidebar') {
    return (
      <aside className="sidebar" aria-label="Primary Navigation">
        <button className="brand-btn" type="button" onClick={() => navigate('home')}>
          <span className="brand-btn__icon"><Cloud size={22} strokeWidth={2} /></span>
          <span className="brand-script" data-no-shield="1">async</span>
        </button>

        <button
          className="pill-btn"
          type="button"
          onClick={() => setPaletteOpen(true)}
          style={{
            justifyContent: 'space-between',
            width: '100%',
            height: 36,
            padding: '0 12px',
            borderRadius: 999,
            background: 'var(--composer)',
            border: '1px solid var(--line-hi)'
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><Search size={14} strokeWidth={1.6} /> Search</span>
          <kbd>⌘K</kbd>
        </button>

        <nav className="sidebar__nav">
          {[{ id: 'home', label: 'Home', Icon: Home }, ...NAV_ITEMS].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`nav-item${view === id ? ' on' : ''}`}
              onClick={() => navigate(id)}
            >
              <Icon size={16} strokeWidth={1.6} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar__foot">
          {isOwnerUser(user) && (
            <button
              type="button"
              className="pill-btn"
              style={{ width: '100%', justifyContent: 'flex-start', gap: 8 }}
              onClick={() => window.dispatchEvent(new CustomEvent('async-open-owner-panel'))}
              title="Owner Live Control Panel (Ctrl+Shift+O)"
            >
              <Radio size={14} strokeWidth={1.6} />
              <span>Live Panel</span>
            </button>
          )}
          <button
            type="button"
            className="pill-btn"
            style={{ width: '100%', justifyContent: 'flex-start', gap: 8 }}
            onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
          >
            {theme === 'light' ? <Moon size={14} strokeWidth={1.6} /> : <Sun size={14} strokeWidth={1.6} />}
            <span>{theme === 'light' ? 'Dark Mode' : 'Light Mode'}</span>
          </button>
          <button
            type="button"
            className="pill-btn"
            style={{ width: '100%', justifyContent: 'flex-start' }}
            onClick={() => (user ? navigate('profile') : setAuthModalOpen(true))}
          >
            {user?.avatar_url ? <img className="acct-av" src={user.avatar_url} alt="" /> : <User size={14} strokeWidth={1.5} />}
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{user ? user.username : 'Sign In'}</span>
          </button>
        </div>
      </aside>
    );
  }

  return (
    <header className="topbar-float">
      <div className="topbar-capsule">
        <div className="topbar__left">
          <button className="brand-btn" type="button" onClick={() => navigate('home')}>
            <span className="brand-btn__icon"><Cloud size={22} strokeWidth={2} /></span>
            <span className="brand-script" data-no-shield="1">async</span>
          </button>
        </div>

        <nav className="topbar__nav" aria-label="Primary Navigation">
          {NAV_ITEMS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`nav-item${view === id ? ' on' : ''}`}
              onClick={() => navigate(id)}
              title={label}
            >
              <Icon size={15} strokeWidth={1.6} />
              <span className="nav-label">{label}</span>
            </button>
          ))}
        </nav>

        <div className="topbar__right">
          {isOwnerUser(user) && (
            <button
              className="pill-btn"
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('async-open-owner-panel'))}
              title="Owner Live Control Panel (Ctrl+Shift+O)"
              aria-label="Owner Live Control Panel"
              style={{ gap: 6, borderColor: 'rgba(34, 197, 94, 0.35)', background: 'rgba(34, 197, 94, 0.1)' }}
            >
              <span className="owner-visitor-dot" />
              <span>Live</span>
            </button>
          )}
          <button className="pill-btn pill-btn--icon" type="button" onClick={() => setPaletteOpen(true)} title="Search (Ctrl/Cmd + K)">
            <Search size={14} strokeWidth={1.6} />
          </button>
          <button
            className="pill-btn pill-btn--icon"
            type="button"
            aria-label="Toggle Light or Dark Theme"
            onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
          >
            {theme === 'light' ? <Moon size={14} strokeWidth={1.6} /> : <Sun size={14} strokeWidth={1.6} />}
          </button>
          <button
            className="pill-btn"
            type="button"
            style={{ maxWidth: 130 }}
            onClick={() => (user ? navigate('profile') : setAuthModalOpen(true))}
          >
            {user?.avatar_url ? <img className="acct-av" src={user.avatar_url} alt="" /> : <User size={14} strokeWidth={1.6} style={{ flexShrink: 0 }} />}
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user ? user.username : 'Sign In'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
