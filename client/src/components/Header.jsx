import { useEffect, useRef, useState } from 'react';
import {
  Home, Cloud, Gamepad2, Music, Film, Sparkles, Settings,
  Search, Sun, Moon, Shield, MessageSquare, MessagesSquare, Monitor, Users
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getAdminToken } from '../lib/api';

const NAV_ITEMS = [
  { id: 'games', label: 'Games', Icon: Gamepad2 },
  { id: 'music', label: 'Music', Icon: Music },
  { id: 'movies', label: 'Movies & TV', Icon: Film },
  { id: 'ai', label: 'AI', Icon: Sparkles },
  { id: 'chat', label: 'Chat', Icon: MessagesSquare },
  { id: 'social', label: 'Social', Icon: Users },
  { id: 'vms', label: 'VMs', Icon: Monitor },
  { id: 'settings', label: 'Settings', Icon: Settings }
];

export default function Header() {
  const { view, navigate, theme, setTheme, navMode, setPaletteOpen } = useApp();
  const [adminUnlocked, setAdminUnlocked] = useState(() => Boolean(getAdminToken()));
  const [chatUi, setChatUi] = useState(() => window.__asyncLiveChatUi || { ownerOnline: false, hasChat: false, chatOpen: false, unreadCount: 0 });
  const logoClicksRef = useRef({ count: 0, timer: null });

  useEffect(() => {
    const sync = () => setAdminUnlocked(Boolean(getAdminToken()));
    const onChatUi = (e) => {
      if (e.detail) setChatUi(e.detail);
    };
    window.addEventListener('async-admin-state', sync);
    window.addEventListener('storage', sync);
    window.addEventListener('async-live-chat-ui', onChatUi);
    return () => {
      window.removeEventListener('async-admin-state', sync);
      window.removeEventListener('storage', sync);
      window.removeEventListener('async-live-chat-ui', onChatUi);
    };
  }, []);

  const handleBrandClick = () => {
    const cur = logoClicksRef.current;
    cur.count += 1;
    clearTimeout(cur.timer);
    if (cur.count >= 5) {
      cur.count = 0;
      window.dispatchEvent(new CustomEvent('async-open-admin-unlock'));
      return;
    }
    cur.timer = setTimeout(() => { cur.count = 0; }, 2200);
    navigate('home');
  };

  if (navMode === 'sidebar') {
    return (
      <aside className="sidebar" aria-label="Primary Navigation">
        <button className="brand-btn" type="button" onClick={handleBrandClick}>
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
          {adminUnlocked && chatUi.hasAdminAlerts && !chatUi.adminDockOpen && (
            <button
              type="button"
              className="pill-btn"
              style={{ width: '100%', justifyContent: 'flex-start', gap: 8, borderColor: 'rgba(255, 255, 255, 0.2)' }}
              onClick={() => window.dispatchEvent(new CustomEvent('async-toggle-admin-dock'))}
            >
              <MessageSquare size={14} strokeWidth={1.6} />
              <span>Inbox{chatUi.adminUnread > 0 ? ` (${chatUi.adminUnread})` : ''}</span>
            </button>
          )}
          {chatUi.hasChat && !chatUi.chatOpen && !adminUnlocked && (
            <button
              type="button"
              className="pill-btn"
              style={{ width: '100%', justifyContent: 'flex-start', gap: 8 }}
              onClick={() => window.dispatchEvent(new CustomEvent('async-toggle-owner-chat'))}
            >
              <MessageSquare size={14} strokeWidth={1.6} />
              <span>Chat{chatUi.unreadCount > 0 ? ` (${chatUi.unreadCount})` : ''}</span>
            </button>
          )}
          {!chatUi.hasChat && chatUi.ownerOnline && !adminUnlocked && (
            <button
              type="button"
              className="pill-btn"
              style={{ width: '100%', justifyContent: 'flex-start', gap: 8, borderColor: 'rgba(255, 255, 255, 0.2)' }}
              onClick={() => window.dispatchEvent(new CustomEvent('async-toggle-owner-chat'))}
            >
              <span className="owner-visitor-dot" />
              <span>Chat with Owner</span>
            </button>
          )}
          {adminUnlocked && (
            <button
              type="button"
              className={`pill-btn${view === 'admin' ? ' on' : ''}`}
              style={{ width: '100%', justifyContent: 'flex-start', gap: 8 }}
              onClick={() => navigate('admin')}
              title="Admin Panel (Ctrl+Shift+A)"
            >
              <Shield size={14} strokeWidth={1.6} />
              <span>Admin Panel</span>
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
        </div>
      </aside>
    );
  }

  return (
    <header className="topbar-float">
      <div className="topbar-capsule">
        <div className="topbar__left">
          <button className="brand-btn" type="button" onClick={handleBrandClick}>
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
          {adminUnlocked && chatUi.hasAdminAlerts && !chatUi.adminDockOpen && (
            <button
              className="pill-btn"
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('async-toggle-admin-dock'))}
              title="Open visitor chat inbox"
              style={{ gap: 6, borderColor: 'rgba(255, 255, 255, 0.24)', background: 'rgba(255, 255, 255, 0.1)' }}
            >
              <MessageSquare size={13} strokeWidth={1.8} />
              <span>Inbox</span>
              {chatUi.adminUnread > 0 && <span className="chat-unread-badge">{chatUi.adminUnread}</span>}
            </button>
          )}
          {chatUi.hasChat && !chatUi.chatOpen && !adminUnlocked && (
            <button
              className="pill-btn"
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('async-toggle-owner-chat'))}
              title="Open minimized chat"
              style={{ gap: 6, borderColor: 'rgba(125, 195, 255, 0.38)', background: 'rgba(125, 195, 255, 0.12)' }}
            >
              <MessageSquare size={13} strokeWidth={1.8} />
              <span>Chat</span>
              {chatUi.unreadCount > 0 && <span className="chat-unread-badge">{chatUi.unreadCount}</span>}
            </button>
          )}
          {!chatUi.hasChat && chatUi.ownerOnline && !adminUnlocked && (
            <button
              className="pill-btn"
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('async-toggle-owner-chat'))}
              title="Beat the minigame to chat with the owner"
              style={{ gap: 6, borderColor: 'rgba(255, 255, 255, 0.22)', background: 'rgba(255, 255, 255, 0.07)' }}
            >
              <span className="owner-visitor-dot" />
              <span>Chat with Owner</span>
            </button>
          )}
          {adminUnlocked && (
            <button
              className={`pill-btn${view === 'admin' ? ' on' : ''}`}
              type="button"
              onClick={() => navigate('admin')}
              title="Admin Panel (Ctrl+Shift+A)"
              aria-label="Admin Panel"
              style={{ gap: 6, borderColor: 'rgba(34, 197, 94, 0.35)', background: 'rgba(34, 197, 94, 0.12)' }}
            >
              <span className="owner-visitor-dot" />
              <span>Admin</span>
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
        </div>
      </div>
    </header>
  );
}
