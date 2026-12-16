import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell, Check, Clock, Crown, ExternalLink, Lock, Megaphone, MessageSquare,
  Navigation, PartyPopper, Pencil, Radio, RefreshCw, RotateCcw, RotateCw,
  Search, Send, ShieldAlert, Sparkles, Trash2, Unlock, UserCheck, Users, Zap
} from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { isOwnerUser } from '../components/LiveBridge';

function formatDuration(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem ? `${m}m ${rem}s` : `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

function formatAgo(iso) {
  if (!iso) return '—';
  const diff = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

const PAGES = ['home', 'games', 'movies', 'music', 'ai', 'settings'];
const QUICK_CHATS = ['hey!', 'wyd', 'welcome to async', 'check games tab'];

export default function OwnerPanelView() {
  const { navigate, showToast } = useApp();
  const { user } = useAuth();
  const owner = isOwnerUser(user);

  const [tab, setTab] = useState('visitors'); // visitors | history | broadcast | users
  const [visitors, setVisitors] = useState([]);
  const [recentVisitors, setRecentVisitors] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [stats, setStats] = useState({ totalUsers: 0, totalPlus: 0, totalAnnouncements: 0, totalChats: 0 });
  const [loading, setLoading] = useState(true);
  const [visitorFilter, setVisitorFilter] = useState('');

  // Quick Broadcast & Site Config
  const [annTitle, setAnnTitle] = useState('Async');
  const [annMsg, setAnnMsg] = useState('');
  const [postingAnn, setPostingAnn] = useState(false);

  const [bannerText, setBannerText] = useState('');
  const [bannerTone, setBannerTone] = useState('ice');
  const [bannerActive, setBannerActive] = useState(false);
  const [maintMsg, setMaintMsg] = useState('Async is undergoing quick maintenance. Back soon.');
  const [maintActive, setMaintActive] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  // Global mass action inputs
  const [massToast, setMassToast] = useState('');
  const [massOverlayTitle, setMassOverlayTitle] = useState('Announcement');
  const [massOverlayMsg, setMassOverlayMsg] = useState('');
  const [massPage, setMassPage] = useState('games');

  // Visitor rename, chat & targeted command
  const [editingCid, setEditingCid] = useState('');
  const [editingLabel, setEditingLabel] = useState('');
  const [activeCid, setActiveCid] = useState('');
  const [chatMsgs, setChatMsgs] = useState([]);
  const [ownerReply, setOwnerReply] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [targetToast, setTargetToast] = useState('');
  const [targetOverlay, setTargetOverlay] = useState('');
  const [targetPage, setTargetPage] = useState('games');
  const [targetUrl, setTargetUrl] = useState('');
  const chatScrollRef = useRef(null);

  // Users tab
  const [userSearch, setUserSearch] = useState('');
  const [usersList, setUsersList] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  const loadState = useCallback(async () => {
    if (!owner) return;
    try {
      const res = await api('/api/live/owner/state');
      if (res?.ok) {
        setVisitors(Array.isArray(res.visitors) ? res.visitors : []);
        setRecentVisitors(Array.isArray(res.recentVisitors) ? res.recentVisitors : []);
        setAnnouncements(Array.isArray(res.announcements) ? res.announcements : []);
        const cfg = res.siteConfig || {};
        if (cfg.banner) {
          setBannerActive(Boolean(cfg.banner.active));
          if (cfg.banner.tone) setBannerTone(cfg.banner.tone);
          if (cfg.banner.text && !bannerText) setBannerText(cfg.banner.text);
        }
        if (cfg.maintenance) {
          setMaintActive(Boolean(cfg.maintenance.active));
          if (cfg.maintenance.message && maintMsg === 'Async is undergoing quick maintenance. Back soon.') {
            setMaintMsg(cfg.maintenance.message);
          }
        }
        if (res.stats) setStats(res.stats);
      }
    } catch {} finally {
      setLoading(false);
    }
  }, [owner, bannerText, maintMsg]);

  const loadChat = useCallback(async (cid) => {
    if (!owner || !cid) return;
    try {
      const res = await api(`/api/live/owner/chat/${encodeURIComponent(cid)}`);
      if (res?.ok) setChatMsgs(Array.isArray(res.messages) ? res.messages : []);
    } catch {}
  }, [owner]);

  const loadUsers = useCallback(async (q = '') => {
    if (!owner) return;
    setLoadingUsers(true);
    try {
      const res = await api(`/api/live/owner/users?q=${encodeURIComponent(q)}`);
      if (res?.ok) setUsersList(Array.isArray(res.users) ? res.users : []);
    } catch {} finally {
      setLoadingUsers(false);
    }
  }, [owner]);

  useEffect(() => {
    if (!owner) return undefined;
    loadState();
    const id = setInterval(() => {
      loadState();
      if (activeCid) loadChat(activeCid);
    }, 3500);
    return () => clearInterval(id);
  }, [owner, activeCid, loadState, loadChat]);

  useEffect(() => {
    if (activeCid) loadChat(activeCid);
  }, [activeCid, loadChat]);

  useEffect(() => {
    if (tab === 'users') loadUsers(userSearch);
  }, [tab, loadUsers, userSearch]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMsgs, activeCid]);

  if (!owner) {
    return (
      <section className="page view-wrap">
        <div className="card" style={{ maxWidth: 460, margin: '48px auto', padding: 28, textAlign: 'center' }}>
          <Lock size={28} style={{ marginBottom: 10, color: 'var(--ink3)' }} />
          <h2 style={{ margin: '0 0 8px' }}>Owner Access Required</h2>
          <p style={{ color: 'var(--ink2)', marginBottom: 18 }}>
            This live command center is restricted to the Async owner account.
          </p>
          <button type="button" className="btn btn--primary" onClick={() => navigate('home')}>
            Back to Home
          </button>
        </div>
      </section>
    );
  }

  const sendCommand = async (targetClientId, action, payload = {}, okMsg = 'Command sent') => {
    try {
      const res = await api('/api/live/owner/command', {
        method: 'POST',
        body: { targetClientId, action, payload }
      });
      if (res?.ok) showToast(okMsg);
    } catch (err) {
      showToast('Command failed', err.message);
    }
  };

  const handleBroadcast = async (e) => {
    e.preventDefault();
    const msg = annMsg.trim();
    if (!msg || postingAnn) return;
    setPostingAnn(true);
    try {
      const res = await api('/api/live/owner/announce', {
        method: 'POST',
        body: { title: annTitle.trim() || 'Async', message: msg }
      });
      if (res?.ok) {
        setAnnMsg('');
        showToast('Broadcast sent to everyone online');
        loadState();
      }
    } catch (err) {
      showToast('Broadcast failed', err.message);
    } finally {
      setPostingAnn(false);
    }
  };

  const handleSaveBanner = async (activeOverride) => {
    setSavingConfig(true);
    const nextActive = typeof activeOverride === 'boolean' ? activeOverride : bannerActive;
    try {
      await api('/api/live/owner/config', {
        method: 'POST',
        body: {
          key: 'banner',
          value: { active: nextActive, tone: bannerTone, text: bannerText.trim() || 'Announcement from Async' }
        }
      });
      setBannerActive(nextActive);
      showToast(nextActive ? 'Live banner enabled' : 'Live banner cleared');
      loadState();
    } catch (err) {
      showToast('Failed to update banner', err.message);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveMaintenance = async (activeOverride) => {
    setSavingConfig(true);
    const nextActive = typeof activeOverride === 'boolean' ? activeOverride : maintActive;
    try {
      await api('/api/live/owner/config', {
        method: 'POST',
        body: {
          key: 'maintenance',
          value: { active: nextActive, message: maintMsg.trim() || 'Async is undergoing maintenance.' }
        }
      });
      setMaintActive(nextActive);
      showToast(nextActive ? 'Site lock enabled' : 'Site lock disabled');
      loadState();
    } catch (err) {
      showToast('Failed to update maintenance lock', err.message);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleRenameSave = async (cid) => {
    try {
      await api(`/api/live/owner/visitors/${encodeURIComponent(cid)}/rename`, {
        method: 'POST',
        body: { label: editingLabel.trim() }
      });
      setEditingCid('');
      setEditingLabel('');
      loadState();
    } catch {
      showToast('Rename failed');
    }
  };

  const sendOwnerChatText = async (text) => {
    const clean = String(text || '').trim();
    if (!clean || !activeCid || sendingMsg) return;
    setSendingMsg(true);
    try {
      const res = await api(`/api/live/owner/chat/${encodeURIComponent(activeCid)}`, {
        method: 'POST',
        body: { body: clean }
      });
      if (res?.message) {
        setChatMsgs(prev => [...prev, res.message]);
        setOwnerReply('');
        loadState();
      }
    } catch (err) {
      showToast('Failed to send message', err.message);
    } finally {
      setSendingMsg(false);
    }
  };

  const handleClearChat = async () => {
    if (!activeCid) return;
    try {
      await api(`/api/live/owner/chat/${encodeURIComponent(activeCid)}`, { method: 'DELETE' });
      setChatMsgs([]);
      showToast('Chat cleared');
      loadState();
    } catch {
      showToast('Failed to clear chat');
    }
  };

  const handleUpdateUser = async (uid, updates) => {
    try {
      const res = await api(`/api/live/owner/users/${encodeURIComponent(uid)}`, {
        method: 'POST',
        body: updates
      });
      if (res?.user) {
        setUsersList(prev => prev.map(u => (u.id === uid ? res.user : u)));
        showToast(`Updated ${res.user.username}`);
        loadState();
      }
    } catch (err) {
      showToast('Update failed', err.message);
    }
  };

  const filteredVisitors = visitors.filter(v => {
    const q = visitorFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      (v.label || '').toLowerCase().includes(q) ||
      (v.visitorName || '').toLowerCase().includes(q) ||
      (v.username || '').toLowerCase().includes(q) ||
      (v.page || '').toLowerCase().includes(q) ||
      (v.location || '').toLowerCase().includes(q)
    );
  });

  const activeVisitor = visitors.find(v => v.clientId === activeCid) || recentVisitors.find(v => v.clientId === activeCid);
  const pageCounts = visitors.reduce((acc, v) => {
    const p = v.page || 'home';
    acc[p] = (acc[p] || 0) + 1;
    return acc;
  }, {});

  return (
    <section className="page page--wide view-wrap owner-dash">
      {/* Header + Segmented Navigation */}
      <div className="owner-dash__head">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="owner-live__badge"><Radio size={15} /></span>
            <h1 className="serif" style={{ margin: 0, fontSize: 26, letterSpacing: '-0.025em' }}>Owner Command Center</h1>
          </div>
          <p style={{ margin: '4px 0 0', color: 'var(--ink2)', fontSize: 13.5 }}>
            Live visitors with real names, 1-on-1 chat, broadcasts, remote screen actions, and account control.
          </p>
        </div>

        <div className="owner-dash__tabs">
          <div className="seg">
            <button type="button" className={tab === 'visitors' ? 'on' : ''} onClick={() => setTab('visitors')}>
              <Users size={13} /> Live ({visitors.length})
            </button>
            <button type="button" className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>
              <Clock size={13} /> Log ({recentVisitors.length})
            </button>
            <button type="button" className={tab === 'broadcast' ? 'on' : ''} onClick={() => setTab('broadcast')}>
              <Megaphone size={13} /> Broadcast & Control
            </button>
            <button type="button" className={tab === 'users' ? 'on' : ''} onClick={() => setTab('users')}>
              <Crown size={13} /> Users ({stats.totalUsers})
            </button>
          </div>
          <button type="button" className="pill-btn pill-btn--icon" onClick={loadState} title="Refresh now">
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {/* Live Metrics Strip */}
      <div className="owner-stats-grid">
        <div className="owner-stat-card">
          <span className="owner-stat-label">Online Right Now</span>
          <strong className="owner-stat-val" style={{ color: '#4ade80' }}>{visitors.length}</strong>
        </div>
        <div className="owner-stat-card">
          <span className="owner-stat-label">24h Visitors</span>
          <strong className="owner-stat-val">{recentVisitors.length}</strong>
        </div>
        <div className="owner-stat-card">
          <span className="owner-stat-label">Accounts (Async+)</span>
          <strong className="owner-stat-val" style={{ color: 'var(--brand)' }}>{stats.totalUsers} ({stats.totalPlus})</strong>
        </div>
        <div className="owner-stat-card">
          <span className="owner-stat-label">Broadcasts / Chats</span>
          <strong className="owner-stat-val">{stats.totalAnnouncements} / {stats.totalChats}</strong>
        </div>
      </div>

      {/* Instant Global Broadcast Bar */}
      <form className="owner-live__announce" onSubmit={handleBroadcast}>
        <div className="owner-live__announce-row">
          <input
            type="text"
            className="input"
            style={{ maxWidth: 165 }}
            placeholder="Title (Async)"
            value={annTitle}
            onChange={(e) => setAnnTitle(e.target.value)}
          />
          <input
            type="text"
            className="input"
            style={{ flex: 1, minWidth: 220 }}
            placeholder="Send an instant popup announcement to everyone on Async..."
            value={annMsg}
            onChange={(e) => setAnnMsg(e.target.value)}
          />
          <button type="submit" className="btn btn--primary" style={{ height: 40 }} disabled={postingAnn || !annMsg.trim()}>
            <Send size={14} />
            <span>{postingAnn ? 'Sending...' : 'Broadcast Now'}</span>
          </button>
        </div>
      </form>

      {/* TAB 1: LIVE VISITORS & REMOTE CONTROL */}
      {tab === 'visitors' && (
        <div className="owner-dash__split">
          <div className="owner-panel-box">
            <div className="owner-panel-box__head">
              <div>
                <strong>Active Visitors ({filteredVisitors.length})</strong>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                  {Object.entries(pageCounts).map(([pg, cnt]) => (
                    <span key={pg} className="owner-visitor-tag">{pg}: {cnt}</span>
                  ))}
                </div>
              </div>
              <div className="search-box" style={{ height: 34, width: 190 }}>
                <Search size={13} />
                <input
                  type="search"
                  placeholder="Filter visitors..."
                  value={visitorFilter}
                  onChange={(e) => setVisitorFilter(e.target.value)}
                />
              </div>
            </div>

            {loading ? (
              <div className="owner-live__empty">Loading live visitors...</div>
            ) : filteredVisitors.length === 0 ? (
              <div className="owner-live__empty">
                No active visitors in the last 90 seconds. Open another tab or wait ~4 seconds for heartbeats to sync.
              </div>
            ) : (
              <div className="owner-live__list" style={{ maxHeight: 540 }}>
                {filteredVisitors.map(v => {
                  const isEditing = editingCid === v.clientId;
                  const isSelected = activeCid === v.clientId;
                  return (
                    <div
                      key={v.clientId}
                      className={`owner-visitor-card${isSelected ? ' on' : ''}`}
                      onClick={() => !isEditing && setActiveCid(v.clientId)}
                      style={{ cursor: 'pointer' }}
                    >
                      <div className="owner-visitor-card__top">
                        <span className="owner-visitor-dot" />
                        {isEditing ? (
                          <div className="owner-visitor-edit" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="text"
                              className="input"
                              style={{ height: 28, padding: '0 10px', fontSize: 12.5 }}
                              value={editingLabel}
                              onChange={(e) => setEditingLabel(e.target.value)}
                              onKeyDown={(e) => e.key === 'Enter' && handleRenameSave(v.clientId)}
                              autoFocus
                            />
                            <button
                              type="button"
                              className="pill-btn pill-btn--icon"
                              style={{ width: 28, height: 28 }}
                              onClick={() => handleRenameSave(v.clientId)}
                            >
                              <Check size={13} />
                            </button>
                          </div>
                        ) : (
                          <>
                            <strong style={{ fontSize: 14 }}>{v.label}</strong>
                            <button
                              type="button"
                              className="owner-visitor-pencil"
                              title="Rename visitor"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingCid(v.clientId);
                                setEditingLabel(v.rawLabel || v.label);
                              }}
                            >
                              <Pencil size={12} />
                            </button>
                          </>
                        )}
                        <span className="owner-visitor-tag">{v.page}</span>
                        {v.visitorName && v.visitorName !== v.label && (
                          <span className="owner-visitor-tag">Name: {v.visitorName}</span>
                        )}
                        {v.username && <span className="owner-visitor-tag">@{v.username}</span>}
                        <button
                          type="button"
                          className="btn btn--sm"
                          style={{ marginLeft: 'auto', height: 28 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveCid(v.clientId);
                          }}
                        >
                          <MessageSquare size={12} />
                          <span>{v.messageCount > 0 ? `Chat (${v.messageCount})` : 'Control / Chat'}</span>
                        </button>
                      </div>
                      <div className="owner-visitor-card__sub">
                        Browsing <strong>{v.page}</strong> for {formatDuration(v.onlineSeconds)}
                      </div>
                      <div className="owner-visitor-card__meta">
                        {v.deviceSummary}{v.viewport ? `, ${v.viewport}` : ''}{v.location ? ` · ${v.location}` : ''}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Pane: Selected Visitor Remote Actions + 1-on-1 Chat */}
          <div className="owner-panel-box">
            <div className="owner-panel-box__head">
              <div>
                <strong>{activeVisitor ? `Controlling: ${activeVisitor.label}` : 'Select a Visitor'}</strong>
                {activeVisitor?.location && (
                  <div style={{ fontSize: 11.5, color: 'var(--ink3)', marginTop: 2 }}>
                    {activeVisitor.location} · {activeVisitor.deviceSummary}
                  </div>
                )}
              </div>
              {activeVisitor && (
                <span className="owner-visitor-tag">
                  {activeVisitor.isOnline ? 'Online' : `Seen ${formatAgo(activeVisitor.lastSeen)}`}
                </span>
              )}
            </div>

            {!activeVisitor ? (
              <div className="owner-live__empty">
                Click any visitor on the left to chat 1-on-1, open popups, send sounds/effects, redirect them, reset their name gate, or lock their screen.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
                {/* Targeted Remote Actions */}
                <div className="owner-actions-box">
                  <div className="owner-live__section-title"><Zap size={13} /> Remote Actions on {activeVisitor.label}</div>
                  <div className="owner-actions-row">
                    <button type="button" className="btn btn--sm" onClick={() => sendCommand(activeVisitor.clientId, 'confetti', {}, `Confetti sent to ${activeVisitor.label}`)}>
                      <Sparkles size={12} /> Confetti
                    </button>
                    <button type="button" className="btn btn--sm" onClick={() => sendCommand(activeVisitor.clientId, 'ping', { title: 'Async', message: 'Hey! Check your screen.' }, `Pinged ${activeVisitor.label}`)}>
                      <Bell size={12} /> Ping Sound
                    </button>
                    <button type="button" className="btn btn--sm" onClick={() => sendCommand(activeVisitor.clientId, 'party', {}, `Party mode sent to ${activeVisitor.label}`)}>
                      <PartyPopper size={12} /> Party Mode
                    </button>
                    <button type="button" className="btn btn--sm" onClick={() => sendCommand(activeVisitor.clientId, 'shake', {}, `Shake sent to ${activeVisitor.label}`)}>
                      <Zap size={12} /> Shake
                    </button>
                    <button type="button" className="btn btn--sm" onClick={() => sendCommand(activeVisitor.clientId, 'reload', {}, `Reload sent to ${activeVisitor.label}`)}>
                      <RotateCw size={12} /> Reload
                    </button>
                    <button type="button" className="btn btn--sm" onClick={() => sendCommand(activeVisitor.clientId, 'reset_name', {}, `Name prompt reset for ${activeVisitor.label}`)}>
                      <RotateCcw size={12} /> Reset Name
                    </button>
                    <button type="button" className="btn btn--sm btn--danger" onClick={() => sendCommand(activeVisitor.clientId, 'kick', { message: 'Session paused by Async owner.' }, `Locked ${activeVisitor.label}`)}>
                      <ShieldAlert size={12} /> Lock
                    </button>
                    <button type="button" className="btn btn--sm" onClick={() => sendCommand(activeVisitor.clientId, 'unkick', {}, `Unlocked ${activeVisitor.label}`)}>
                      <Unlock size={12} /> Unlock
                    </button>
                  </div>

                  <div className="owner-actions-inputs">
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="text"
                        className="input"
                        style={{ height: 34, fontSize: 12.5 }}
                        placeholder="Send private notification popup..."
                        value={targetToast}
                        onChange={(e) => setTargetToast(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn--sm"
                        style={{ height: 34 }}
                        onClick={() => {
                          if (!targetToast.trim()) return;
                          sendCommand(activeVisitor.clientId, 'toast', { title: 'Async', message: targetToast.trim() }, 'Private alert sent');
                          setTargetToast('');
                        }}
                      >
                        Alert
                      </button>
                    </div>

                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="text"
                        className="input"
                        style={{ height: 34, fontSize: 12.5 }}
                        placeholder="Send big center screen modal message..."
                        value={targetOverlay}
                        onChange={(e) => setTargetOverlay(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn--sm"
                        style={{ height: 34 }}
                        onClick={() => {
                          if (!targetOverlay.trim()) return;
                          sendCommand(activeVisitor.clientId, 'overlay', { title: 'Message from Async', message: targetOverlay.trim() }, 'Modal sent');
                          setTargetOverlay('');
                        }}
                      >
                        Modal
                      </button>
                    </div>

                    <div style={{ display: 'flex', gap: 6 }}>
                      <select
                        className="select select--sm"
                        style={{ height: 34, flex: 1 }}
                        value={targetPage}
                        onChange={(e) => setTargetPage(e.target.value)}
                      >
                        {PAGES.map(p => <option key={p} value={p}>Send to page: {p}</option>)}
                      </select>
                      <button
                        type="button"
                        className="btn btn--sm"
                        style={{ height: 34 }}
                        onClick={() => sendCommand(activeVisitor.clientId, 'navigate', { page: targetPage }, `Redirected to ${targetPage}`)}
                      >
                        <Navigation size={12} /> Go
                      </button>
                    </div>

                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="text"
                        className="input"
                        style={{ height: 34, fontSize: 12.5 }}
                        placeholder="Open URL in their tab (https://...)"
                        value={targetUrl}
                        onChange={(e) => setTargetUrl(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn--sm"
                        style={{ height: 34 }}
                        onClick={() => {
                          if (!targetUrl.trim()) return;
                          sendCommand(activeVisitor.clientId, 'open_url', { url: targetUrl.trim() }, 'URL sent');
                          setTargetUrl('');
                        }}
                      >
                        <ExternalLink size={12} /> Open
                      </button>
                    </div>
                  </div>
                </div>

                {/* 1-on-1 Live Chat */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div className="owner-live__section-title" style={{ marginBottom: 0 }}>
                    <MessageSquare size={13} /> 1-on-1 Chat (pops up &ldquo;Chat with Async&rdquo;)
                  </div>
                  {chatMsgs.length > 0 && (
                    <button type="button" className="btn btn--sm" style={{ height: 26, fontSize: 11 }} onClick={handleClearChat}>
                      Clear Chat
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {QUICK_CHATS.map(q => (
                    <button key={q} type="button" className="pill-btn" style={{ height: 24, fontSize: 11 }} onClick={() => sendOwnerChatText(q)}>
                      {q}
                    </button>
                  ))}
                </div>

                <div className="owner-live__chat-msgs" style={{ minHeight: 150, maxHeight: 220 }} ref={chatScrollRef}>
                  {chatMsgs.length === 0 ? (
                    <div className="owner-live__empty">No messages yet. Send one below to open the popup on their screen.</div>
                  ) : (
                    chatMsgs.map(m => (
                      <div
                        key={m.id}
                        className={`live-chat-bubble ${m.sender === 'owner' ? 'live-chat-bubble--visitor' : 'live-chat-bubble--owner'}`}
                      >
                        {m.body}
                      </div>
                    ))
                  )}
                </div>

                <form className="live-chat-pop__form" onSubmit={(e) => { e.preventDefault(); sendOwnerChatText(ownerReply); }}>
                  <input
                    type="text"
                    className="input"
                    style={{ height: 38 }}
                    placeholder={`Message ${activeVisitor.label}...`}
                    value={ownerReply}
                    onChange={(e) => setOwnerReply(e.target.value)}
                  />
                  <button type="submit" className="btn btn--primary btn--sm" style={{ height: 38 }} disabled={sendingMsg || !ownerReply.trim()}>
                    Send
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: 24H VISITOR LOG */}
      {tab === 'history' && (
        <div className="owner-panel-box">
          <div className="owner-panel-box__head">
            <strong>24-Hour Visitor Log ({recentVisitors.length})</strong>
            <span style={{ fontSize: 12, color: 'var(--ink3)' }}>Everyone who entered their real name or browsed in the last 24h</span>
          </div>
          {recentVisitors.length === 0 ? (
            <div className="owner-live__empty">No visitors recorded in the last 24 hours yet.</div>
          ) : (
            <div className="owner-live__list" style={{ maxHeight: 540 }}>
              {recentVisitors.map(v => (
                <div key={v.clientId} className="owner-visitor-card">
                  <div className="owner-visitor-card__top">
                    <span
                      className="owner-visitor-dot"
                      style={v.isOnline ? undefined : { background: '#64748b', boxShadow: 'none' }}
                    />
                    <strong style={{ fontSize: 14 }}>{v.label}</strong>
                    {v.visitorName && <span className="owner-visitor-tag"><UserCheck size={11} /> {v.visitorName}</span>}
                    <span className="owner-visitor-tag">{v.page}</span>
                    <span className="owner-visitor-tag">{v.isOnline ? 'Online' : formatAgo(v.lastSeen)}</span>
                    <button
                      type="button"
                      className="btn btn--sm"
                      style={{ marginLeft: 'auto', height: 28 }}
                      onClick={() => { setActiveCid(v.clientId); setTab('visitors'); }}
                    >
                      <MessageSquare size={12} /> Open Control / Chat
                    </button>
                  </div>
                  <div className="owner-visitor-card__meta">
                    {v.deviceSummary}{v.viewport ? `, ${v.viewport}` : ''}{v.location ? ` · ${v.location}` : ''} · Active {formatDuration(v.onlineSeconds)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BROADCASTS & SITE-WIDE CONTROLS */}
      {tab === 'broadcast' && (
        <div className="owner-dash__split">
          <div className="owner-panel-box">
            <div className="owner-panel-box__head">
              <strong>Pinned Global Banner, Site Lock & Mass Actions</strong>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <div className="owner-live__section-title">Top Site-Wide Banner (visible to everyone)</div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <input
                    type="text"
                    className="input"
                    style={{ flex: 1 }}
                    placeholder="e.g. Krillion is now playable in Games!"
                    value={bannerText}
                    onChange={(e) => setBannerText(e.target.value)}
                  />
                  <select className="select" style={{ width: 130 }} value={bannerTone} onChange={(e) => setBannerTone(e.target.value)}>
                    <option value="ice">Ice Blue</option>
                    <option value="emerald">Emerald</option>
                    <option value="amber">Gold Alert</option>
                    <option value="crimson">Crimson</option>
                  </select>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn--primary btn--sm" disabled={savingConfig} onClick={() => handleSaveBanner(true)}>
                    {bannerActive ? 'Update Live Banner' : 'Enable Live Banner'}
                  </button>
                  {bannerActive && (
                    <button type="button" className="btn btn--sm" disabled={savingConfig} onClick={() => handleSaveBanner(false)}>
                      Clear Banner
                    </button>
                  )}
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
                <div className="owner-live__section-title">Maintenance / Site Lock (Owner stays unlocked)</div>
                <input
                  type="text"
                  className="input"
                  value={maintMsg}
                  onChange={(e) => setMaintMsg(e.target.value)}
                  style={{ marginBottom: 8 }}
                />
                <button
                  type="button"
                  className={`btn btn--sm${maintActive ? ' btn--danger' : ''}`}
                  disabled={savingConfig}
                  onClick={() => handleSaveMaintenance(!maintActive)}
                >
                  <Lock size={13} /> {maintActive ? 'Disable Maintenance Lock (Currently ON)' : 'Enable Maintenance Lock'}
                </button>
              </div>

              <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
                <div className="owner-live__section-title">Mass Actions (Affects ALL Online Visitors)</div>
                <div className="owner-actions-row" style={{ marginBottom: 10 }}>
                  <button type="button" className="btn btn--sm" onClick={() => sendCommand('ALL', 'confetti', {}, 'Confetti sent to everyone!')}>
                    <Sparkles size={13} /> Confetti All
                  </button>
                  <button type="button" className="btn btn--sm" onClick={() => sendCommand('ALL', 'ping', { title: 'Async', message: 'Check Async!' }, 'Pinged everyone!')}>
                    <Bell size={13} /> Ping All
                  </button>
                  <button type="button" className="btn btn--sm" onClick={() => sendCommand('ALL', 'party', {}, 'Party mode sent to everyone!')}>
                    <PartyPopper size={13} /> Party All
                  </button>
                  <button type="button" className="btn btn--sm" onClick={() => sendCommand('ALL', 'shake', {}, 'Screen shake sent to everyone!')}>
                    <Zap size={13} /> Shake All
                  </button>
                  <button type="button" className="btn btn--sm" onClick={() => sendCommand('ALL', 'reload', {}, 'Reload sent to everyone!')}>
                    <RotateCw size={13} /> Reload All
                  </button>
                  <button type="button" className="btn btn--sm" onClick={() => sendCommand('ALL', 'reset_name', {}, 'Name gate reset for everyone!')}>
                    <RotateCcw size={13} /> Reset Names
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                  <input
                    type="text"
                    className="input"
                    placeholder="Quick toast popup to everyone..."
                    value={massToast}
                    onChange={(e) => setMassToast(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn--sm"
                    style={{ height: 40 }}
                    onClick={() => {
                      if (!massToast.trim()) return;
                      sendCommand('ALL', 'toast', { title: 'Async', message: massToast.trim() }, 'Mass toast sent');
                      setMassToast('');
                    }}
                  >
                    Toast All
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                  <input
                    type="text"
                    className="input"
                    style={{ maxWidth: 145 }}
                    placeholder="Modal title"
                    value={massOverlayTitle}
                    onChange={(e) => setMassOverlayTitle(e.target.value)}
                  />
                  <input
                    type="text"
                    className="input"
                    placeholder="Big center screen modal for everyone..."
                    value={massOverlayMsg}
                    onChange={(e) => setMassOverlayMsg(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn--sm"
                    style={{ height: 40 }}
                    onClick={() => {
                      if (!massOverlayMsg.trim()) return;
                      sendCommand('ALL', 'overlay', { title: massOverlayTitle.trim() || 'Async', message: massOverlayMsg.trim() }, 'Center modal sent to everyone');
                      setMassOverlayMsg('');
                    }}
                  >
                    Modal All
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 6 }}>
                  <select className="select" value={massPage} onChange={(e) => setMassPage(e.target.value)}>
                    {PAGES.map(p => <option key={p} value={p}>Move everyone to: {p}</option>)}
                  </select>
                  <button
                    type="button"
                    className="btn btn--sm"
                    style={{ height: 40 }}
                    onClick={() => sendCommand('ALL', 'navigate', { page: massPage }, `Moved everyone to ${massPage}`)}
                  >
                    <Navigation size={13} /> Move All
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="owner-panel-box">
            <div className="owner-panel-box__head">
              <strong>Broadcast History ({announcements.length})</strong>
            </div>
            {announcements.length === 0 ? (
              <div className="owner-live__empty">No announcements sent recently.</div>
            ) : (
              <div className="owner-live__list" style={{ maxHeight: 500 }}>
                {announcements.map(a => (
                  <div key={a.id} className="owner-visitor-card">
                    <div className="owner-visitor-card__top">
                      <strong>{a.title}</strong>
                      <span className="owner-visitor-tag">{a.createdBy || 'owner'}</span>
                      <span className="owner-visitor-tag">{formatAgo(a.createdAt)}</span>
                      <button
                        type="button"
                        className="owner-visitor-pencil"
                        style={{ marginLeft: 'auto' }}
                        title="Delete announcement"
                        onClick={async () => {
                          await api(`/api/live/owner/announce/${encodeURIComponent(a.id)}`, { method: 'DELETE' });
                          loadState();
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <div className="owner-visitor-card__sub">{a.message}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: REGISTERED USERS */}
      {tab === 'users' && (
        <div className="owner-panel-box">
          <div className="owner-panel-box__head" style={{ gap: 10 }}>
            <strong>Registered Async Accounts</strong>
            <div className="search-box" style={{ width: 240, height: 36, marginLeft: 'auto' }}>
              <Search size={14} />
              <input
                type="search"
                placeholder="Search username or email..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
            </div>
          </div>

          {loadingUsers && usersList.length === 0 ? (
            <div className="owner-live__empty">Loading users...</div>
          ) : (
            <div className="owner-live__list" style={{ maxHeight: 520 }}>
              {usersList.map(u => (
                <div key={u.id} className="owner-visitor-card">
                  <div className="owner-visitor-card__top">
                    {u.avatar_url ? <img className="acct-av" src={u.avatar_url} alt="" /> : null}
                    <strong>{u.username}</strong>
                    <span className="owner-visitor-tag">{u.plan === 'plus' ? 'Async+' : 'Free'}</span>
                    <span className="owner-visitor-tag">{u.role}</span>
                    <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className={`btn btn--sm${u.plan === 'plus' ? '' : ' btn--brand'}`}
                        style={{ height: 28 }}
                        onClick={() => handleUpdateUser(u.id, { plan: u.plan === 'plus' ? 'free' : 'plus' })}
                      >
                        {u.plan === 'plus' ? 'Revoke Plus' : 'Grant Plus'}
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm"
                        style={{ height: 28 }}
                        onClick={() => handleUpdateUser(u.id, { role: u.role === 'owner' ? 'user' : 'owner' })}
                      >
                        {u.role === 'owner' ? 'Demote' : 'Make Owner'}
                      </button>
                    </div>
                  </div>
                  <div className="owner-visitor-card__meta">{u.email || 'No email'}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
