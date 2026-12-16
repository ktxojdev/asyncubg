import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check, Crown, ExternalLink, Lock, Megaphone, MessageSquare, Navigation,
  Pencil, Radio, RefreshCw, RotateCw, Search, Send, ShieldAlert, Sparkles,
  Trash2, Users, Zap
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

const PAGES = ['home', 'games', 'movies', 'music', 'ai', 'settings'];

export default function OwnerPanelView() {
  const { navigate, showToast } = useApp();
  const { user } = useAuth();
  const owner = isOwnerUser(user);

  const [tab, setTab] = useState('visitors'); // visitors | broadcast | users
  const [visitors, setVisitors] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [siteConfig, setSiteConfig] = useState({});
  const [stats, setStats] = useState({ totalUsers: 0, totalPlus: 0, totalAnnouncements: 0, totalChats: 0 });
  const [loading, setLoading] = useState(true);

  // Broadcast & site config state
  const [annTitle, setAnnTitle] = useState('Async');
  const [annMsg, setAnnMsg] = useState('');
  const [postingAnn, setPostingAnn] = useState(false);

  const [bannerText, setBannerText] = useState('');
  const [bannerActive, setBannerActive] = useState(false);
  const [maintMsg, setMaintMsg] = useState('Async is undergoing quick maintenance. Back soon.');
  const [maintActive, setMaintActive] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  // Global mass action inputs
  const [massToast, setMassToast] = useState('');
  const [massPage, setMassPage] = useState('games');

  // Visitor rename & chat & targeted command
  const [editingCid, setEditingCid] = useState('');
  const [editingLabel, setEditingLabel] = useState('');
  const [activeCid, setActiveCid] = useState('');
  const [chatMsgs, setChatMsgs] = useState([]);
  const [ownerReply, setOwnerReply] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [targetToast, setTargetToast] = useState('');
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
        setAnnouncements(Array.isArray(res.announcements) ? res.announcements : []);
        const cfg = res.siteConfig || {};
        setSiteConfig(cfg);
        if (cfg.banner) {
          setBannerActive(Boolean(cfg.banner.active));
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
      <section className="view-wrap">
        <div className="glass-card" style={{ maxWidth: 480, margin: '48px auto', padding: 28, textAlign: 'center' }}>
          <Lock size={28} style={{ marginBottom: 10, opacity: 0.7 }} />
          <h2 style={{ margin: '0 0 8px' }}>Owner Access Required</h2>
          <p style={{ color: 'var(--text-3)', marginBottom: 18 }}>
            This live command center is restricted to the Async owner account.
          </p>
          <button type="button" className="btn-prim" onClick={() => navigate('home')}>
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
        body: JSON.stringify({ targetClientId, action, payload })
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
        body: JSON.stringify({ title: annTitle.trim() || 'Async', message: msg })
      });
      if (res?.ok) {
        setAnnMsg('');
        showToast('Broadcast sent to all online users');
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
        body: JSON.stringify({
          key: 'banner',
          value: { active: nextActive, text: bannerText.trim() || 'Announcement from Async' }
        })
      });
      setBannerActive(nextActive);
      showToast(nextActive ? 'Live site banner enabled' : 'Live site banner cleared');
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
        body: JSON.stringify({
          key: 'maintenance',
          value: { active: nextActive, message: maintMsg.trim() || 'Async is undergoing maintenance.' }
        })
      });
      setMaintActive(nextActive);
      showToast(nextActive ? 'Site lock / maintenance ON' : 'Site lock / maintenance OFF');
      loadState();
    } catch (err) {
      showToast('Failed to update maintenance mode', err.message);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleRenameSave = async (cid) => {
    try {
      await api(`/api/live/owner/visitors/${encodeURIComponent(cid)}/rename`, {
        method: 'POST',
        body: JSON.stringify({ label: editingLabel.trim() })
      });
      setEditingCid('');
      setEditingLabel('');
      loadState();
    } catch {
      showToast('Rename failed');
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    const text = ownerReply.trim();
    if (!text || !activeCid || sendingMsg) return;
    setSendingMsg(true);
    try {
      const res = await api(`/api/live/owner/chat/${encodeURIComponent(activeCid)}`, {
        method: 'POST',
        body: JSON.stringify({ body: text })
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

  const handleUpdateUser = async (uid, updates) => {
    try {
      const res = await api(`/api/live/owner/users/${encodeURIComponent(uid)}`, {
        method: 'POST',
        body: JSON.stringify(updates)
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

  const activeVisitor = visitors.find(v => v.clientId === activeCid);
  const pageCounts = visitors.reduce((acc, v) => {
    const p = v.page || 'home';
    acc[p] = (acc[p] || 0) + 1;
    return acc;
  }, {});

  return (
    <section className="view-wrap owner-dash">
      {/* Header & Stats Bar */}
      <div className="owner-dash__head">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="owner-live__badge"><Radio size={15} /></span>
            <h1 style={{ margin: 0, fontSize: 24, letterSpacing: '-0.02em' }}>Owner Command Center</h1>
          </div>
          <p style={{ margin: '4px 0 0', color: 'var(--text-3)', fontSize: 13 }}>
            Real-time visitors, 1-on-1 chat, global broadcasts, remote actions, and user management.
          </p>
        </div>

        <div className="owner-dash__tabs">
          <button type="button" className={`pill-btn${tab === 'visitors' ? ' on' : ''}`} onClick={() => setTab('visitors')}>
            <Users size={14} /> <span>Live Visitors ({visitors.length})</span>
          </button>
          <button type="button" className={`pill-btn${tab === 'broadcast' ? ' on' : ''}`} onClick={() => setTab('broadcast')}>
            <Megaphone size={14} /> <span>Broadcast & Site Control</span>
          </button>
          <button type="button" className={`pill-btn${tab === 'users' ? ' on' : ''}`} onClick={() => setTab('users')}>
            <Crown size={14} /> <span>Users ({stats.totalUsers})</span>
          </button>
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
          <span className="owner-stat-label">Registered Users</span>
          <strong className="owner-stat-val">{stats.totalUsers}</strong>
        </div>
        <div className="owner-stat-card">
          <span className="owner-stat-label">Async+ Members</span>
          <strong className="owner-stat-val" style={{ color: '#7dc3ff' }}>{stats.totalPlus}</strong>
        </div>
        <div className="owner-stat-card">
          <span className="owner-stat-label">Broadcasts / Chats</span>
          <strong className="owner-stat-val">{stats.totalAnnouncements} / {stats.totalChats}</strong>
        </div>
      </div>

      {/* Quick Global Announcement Bar */}
      <form className="owner-live__announce" onSubmit={handleBroadcast}>
        <div className="owner-live__announce-row">
          <input
            type="text"
            className="field-inp"
            style={{ maxWidth: 150 }}
            placeholder="Title (Async)"
            value={annTitle}
            onChange={(e) => setAnnTitle(e.target.value)}
          />
          <input
            type="text"
            className="field-inp"
            style={{ flex: 1 }}
            placeholder="Send an instant popup announcement to everyone on Async..."
            value={annMsg}
            onChange={(e) => setAnnMsg(e.target.value)}
          />
          <button type="submit" className="btn-prim" disabled={postingAnn || !annMsg.trim()}>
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
              <strong>Active Visitors ({visitors.length})</strong>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {Object.entries(pageCounts).map(([pg, cnt]) => (
                  <span key={pg} className="owner-visitor-tag">{pg}: {cnt}</span>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="owner-live__empty">Loading live visitors...</div>
            ) : visitors.length === 0 ? (
              <div className="owner-live__empty">No active visitors in the last 90 seconds.</div>
            ) : (
              <div className="owner-live__list" style={{ maxHeight: 520 }}>
                {visitors.map(v => {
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
                              className="field-inp"
                              style={{ height: 28, padding: '0 8px', fontSize: 13 }}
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
                        {v.username && <span className="owner-visitor-tag">@{v.username}</span>}
                        <button
                          type="button"
                          className="pill-btn"
                          style={{ marginLeft: 'auto', height: 28, padding: '0 10px', fontSize: 12 }}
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
                        Browsing {v.page} for {formatDuration(v.onlineSeconds)}
                      </div>
                      <div className="owner-visitor-card__meta">
                        {v.deviceSummary}{v.viewport ? `, ${v.viewport}` : ''} · {v.clientId.slice(0, 12)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Pane: Selected Visitor Chat + Remote Actions */}
          <div className="owner-panel-box">
            <div className="owner-panel-box__head">
              <strong>{activeVisitor ? `Controlling: ${activeVisitor.label}` : 'Select a Visitor'}</strong>
              {activeVisitor && <span className="owner-visitor-tag">{activeVisitor.page}</span>}
            </div>

            {!activeVisitor ? (
              <div className="owner-live__empty">
                Click any visitor on the left to chat with them 1-on-1 or run live remote actions on their screen.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
                {/* Targeted Remote Actions */}
                <div className="owner-actions-box">
                  <div className="owner-live__section-title"><Zap size={13} /> Remote Actions on {activeVisitor.label}</div>
                  <div className="owner-actions-row">
                    <button
                      type="button"
                      className="pill-btn"
                      onClick={() => sendCommand(activeVisitor.clientId, 'confetti', {}, `Confetti sent to ${activeVisitor.label}`)}
                    >
                      <Sparkles size={13} /> Confetti
                    </button>
                    <button
                      type="button"
                      className="pill-btn"
                      onClick={() => sendCommand(activeVisitor.clientId, 'shake', {}, `Screen shake sent to ${activeVisitor.label}`)}
                    >
                      <Zap size={13} /> Shake Screen
                    </button>
                    <button
                      type="button"
                      className="pill-btn"
                      onClick={() => sendCommand(activeVisitor.clientId, 'reload', {}, `Reload queued for ${activeVisitor.label}`)}
                    >
                      <RotateCw size={13} /> Force Reload
                    </button>
                    <button
                      type="button"
                      className="pill-btn"
                      style={{ borderColor: 'rgba(239, 68, 68, 0.4)', color: '#fca5a5' }}
                      onClick={() => sendCommand(activeVisitor.clientId, 'kick', { message: 'Session paused by Async owner.' }, `Locked ${activeVisitor.label}`)}
                    >
                      <ShieldAlert size={13} /> Lock / Kick
                    </button>
                  </div>

                  <div className="owner-actions-inputs">
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="text"
                        className="field-inp"
                        style={{ height: 34, fontSize: 12.5 }}
                        placeholder="Send private alert popup..."
                        value={targetToast}
                        onChange={(e) => setTargetToast(e.target.value)}
                      />
                      <button
                        type="button"
                        className="pill-btn"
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
                      <select
                        className="field-inp"
                        style={{ height: 34, fontSize: 12.5 }}
                        value={targetPage}
                        onChange={(e) => setTargetPage(e.target.value)}
                      >
                        {PAGES.map(p => <option key={p} value={p}>Send to: {p}</option>)}
                      </select>
                      <button
                        type="button"
                        className="pill-btn"
                        onClick={() => sendCommand(activeVisitor.clientId, 'navigate', { page: targetPage }, `Redirected to ${targetPage}`)}
                      >
                        <Navigation size={12} /> Go
                      </button>
                    </div>

                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="text"
                        className="field-inp"
                        style={{ height: 34, fontSize: 12.5 }}
                        placeholder="Open URL in their tab (https://...)"
                        value={targetUrl}
                        onChange={(e) => setTargetUrl(e.target.value)}
                      />
                      <button
                        type="button"
                        className="pill-btn"
                        onClick={() => {
                          if (!targetUrl.trim()) return;
                          sendCommand(activeVisitor.clientId, 'open_url', { url: targetUrl.trim() }, 'URL command sent');
                          setTargetUrl('');
                        }}
                      >
                        <ExternalLink size={12} /> Open
                      </button>
                    </div>
                  </div>
                </div>

                {/* 1-on-1 Live Chat */}
                <div className="owner-live__section-title" style={{ marginBottom: 0 }}>
                  <MessageSquare size={13} /> 1-on-1 Chat (opens &ldquo;Chat with Async&rdquo; on their screen)
                </div>
                <div className="owner-live__chat-msgs" style={{ minHeight: 170, maxHeight: 240 }} ref={chatScrollRef}>
                  {chatMsgs.length === 0 ? (
                    <div className="owner-live__empty">No messages yet. Send one below to pop up the chat on their screen.</div>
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
                <form className="live-chat-pop__form" onSubmit={handleSendChat}>
                  <input
                    type="text"
                    className="live-chat-pop__input"
                    placeholder={`Message ${activeVisitor.label}...`}
                    value={ownerReply}
                    onChange={(e) => setOwnerReply(e.target.value)}
                  />
                  <button type="submit" className="live-chat-pop__send" disabled={sendingMsg || !ownerReply.trim()}>
                    Send
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: BROADCASTS & SITE-WIDE CONTROLS */}
      {tab === 'broadcast' && (
        <div className="owner-dash__split">
          <div className="owner-panel-box">
            <div className="owner-panel-box__head">
              <strong>Pinned Global Banner & Site Lock</strong>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <div className="owner-live__section-title">Top Site-Wide Banner (visible to everyone)</div>
                <input
                  type="text"
                  className="field-inp"
                  placeholder="e.g. New games & movies just dropped!"
                  value={bannerText}
                  onChange={(e) => setBannerText(e.target.value)}
                  style={{ marginBottom: 8 }}
                />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn-prim" disabled={savingConfig} onClick={() => handleSaveBanner(true)}>
                    {bannerActive ? 'Update Live Banner' : 'Enable Live Banner'}
                  </button>
                  {bannerActive && (
                    <button type="button" className="pill-btn" disabled={savingConfig} onClick={() => handleSaveBanner(false)}>
                      Clear Banner
                    </button>
                  )}
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                <div className="owner-live__section-title">Maintenance / Site Lock (Owner stays unlocked)</div>
                <input
                  type="text"
                  className="field-inp"
                  value={maintMsg}
                  onChange={(e) => setMaintMsg(e.target.value)}
                  style={{ marginBottom: 8 }}
                />
                <button
                  type="button"
                  className="pill-btn"
                  style={maintActive ? { borderColor: '#ef4444', background: 'rgba(239,68,68,0.16)', color: '#fecaca' } : {}}
                  disabled={savingConfig}
                  onClick={() => handleSaveMaintenance(!maintActive)}
                >
                  <Lock size={13} /> {maintActive ? 'Disable Maintenance Lock (Currently ON)' : 'Enable Maintenance Lock'}
                </button>
              </div>

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                <div className="owner-live__section-title">Mass Actions (Affects ALL Online Visitors)</div>
                <div className="owner-actions-row" style={{ marginBottom: 8 }}>
                  <button type="button" className="pill-btn" onClick={() => sendCommand('ALL', 'confetti', {}, 'Confetti sent to everyone!')}>
                    <Sparkles size={13} /> Confetti Everyone
                  </button>
                  <button type="button" className="pill-btn" onClick={() => sendCommand('ALL', 'shake', {}, 'Screen shake sent to everyone!')}>
                    <Zap size={13} /> Shake Everyone
                  </button>
                  <button type="button" className="pill-btn" onClick={() => sendCommand('ALL', 'reload', {}, 'Reload sent to everyone!')}>
                    <RotateCw size={13} /> Reload Everyone
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                  <input
                    type="text"
                    className="field-inp"
                    placeholder="Quick toast to everyone..."
                    value={massToast}
                    onChange={(e) => setMassToast(e.target.value)}
                  />
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => {
                      if (!massToast.trim()) return;
                      sendCommand('ALL', 'toast', { title: 'Async', message: massToast.trim() }, 'Mass toast sent');
                      setMassToast('');
                    }}
                  >
                    Send All
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <select className="field-inp" value={massPage} onChange={(e) => setMassPage(e.target.value)}>
                    {PAGES.map(p => <option key={p} value={p}>Move everyone to: {p}</option>)}
                  </select>
                  <button
                    type="button"
                    className="pill-btn"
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
              <div className="owner-live__list" style={{ maxHeight: 440 }}>
                {announcements.map(a => (
                  <div key={a.id} className="owner-visitor-card">
                    <div className="owner-visitor-card__top">
                      <strong>{a.title}</strong>
                      <span className="owner-visitor-tag">{a.createdBy || 'owner'}</span>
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

      {/* TAB 3: REGISTERED USERS */}
      {tab === 'users' && (
        <div className="owner-panel-box">
          <div className="owner-panel-box__head" style={{ gap: 10 }}>
            <strong>Registered Async Accounts</strong>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
              <Search size={14} style={{ opacity: 0.6 }} />
              <input
                type="text"
                className="field-inp"
                style={{ width: 220, height: 32 }}
                placeholder="Search username or email..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
            </div>
          </div>

          {loadingUsers && usersList.length === 0 ? (
            <div className="owner-live__empty">Loading users...</div>
          ) : (
            <div className="owner-live__list" style={{ maxHeight: 500 }}>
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
                        className="pill-btn"
                        style={{ height: 28, fontSize: 12 }}
                        onClick={() => handleUpdateUser(u.id, { plan: u.plan === 'plus' ? 'free' : 'plus' })}
                      >
                        {u.plan === 'plus' ? 'Revoke Plus' : 'Grant Plus'}
                      </button>
                      <button
                        type="button"
                        className="pill-btn"
                        style={{ height: 28, fontSize: 12 }}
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
