import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity, BarChart3, Bell, Check, Clock, ExternalLink, Image as ImageIcon, KeyRound, Lock, Megaphone,
  MessageSquare, Navigation, PartyPopper, Pencil, RefreshCw, RotateCcw,
  RotateCw, Search, Send, Shield, ShieldAlert, Sparkles, Trash2, Unlock,
  UserCheck, Users, X, Zap
} from 'lucide-react';
import { api, getAdminToken, setAdminToken } from '../lib/api';
import { compressChatImage } from '../lib/chatImage';
import { useApp } from '../context/AppContext';
import ChatMessageList from '../components/ChatMessageList';
import ChatReplyPreview from '../components/ChatReplyPreview';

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

  const [unlocked, setUnlocked] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [loginErr, setLoginErr] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  const [tab, setTab] = useState('visitors'); // visitors | history | broadcast
  const [visitors, setVisitors] = useState([]);
  const [recentVisitors, setRecentVisitors] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [stats, setStats] = useState({ totalAnnouncements: 0, totalChats: 0 });
  const [loading, setLoading] = useState(true);
  const [visitorFilter, setVisitorFilter] = useState('');

  // Broadcast & Site Config
  const [annTitle, setAnnTitle] = useState('Async');
  const [annMsg, setAnnMsg] = useState('');
  const [postingAnn, setPostingAnn] = useState(false);

  const [bannerText, setBannerText] = useState('');
  const [bannerTone, setBannerTone] = useState('ice');
  const [bannerActive, setBannerActive] = useState(false);
  const [maintMsg, setMaintMsg] = useState('Async is undergoing quick maintenance. Back soon.');
  const [maintActive, setMaintActive] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  // Runtime Server Keys & Polls/Activity
  const [serverKeys, setServerKeys] = useState({});
  const [keyDrafts, setKeyDrafts] = useState({ CLOUDFLARE_ACCOUNT_ID: '', CLOUDFLARE_API_TOKEN: '', TAKO_KEY: '', TMDB_API_KEY: '' });
  const [savingKeys, setSavingKeys] = useState(false);
  const [pollsList, setPollsList] = useState([]);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState('Movie Watch Party\nMusic Listening Party\nGame Tournament');
  const [activityFeed, setActivityFeed] = useState([]);
  const [eventsList, setEventsList] = useState([]);
  const [eventTitle, setEventTitle] = useState('');
  const [eventWhen, setEventWhen] = useState('');
  const [modCodes, setModCodes] = useState([]);
  const [modLabel, setModLabel] = useState('');
  const [newModCode, setNewModCode] = useState('');

  // Mass Actions
  const [massOverlayTitle, setMassOverlayTitle] = useState('Announcement');
  const [massOverlayMsg, setMassOverlayMsg] = useState('');
  const [massPage, setMassPage] = useState('games');

  // Visitor rename, chat & targeted command
  const [editingCid, setEditingCid] = useState('');
  const [editingLabel, setEditingLabel] = useState('');
  const [activeCid, setActiveCid] = useState('');
  const [chatMsgs, setChatMsgs] = useState([]);
  const [ownerReply, setOwnerReply] = useState('');
  const [ownerReplyTo, setOwnerReplyTo] = useState(null);
  const [ownerPendingImg, setOwnerPendingImg] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [targetToast, setTargetToast] = useState('');
  const [targetLockMsg, setTargetLockMsg] = useState('Your session has been locked by Async Admin.');
  const [targetPage, setTargetPage] = useState('games');
  const [targetUrl, setTargetUrl] = useState('');
  const chatScrollRef = useRef(null);
  const adminImgRef = useRef(null);
  const configSeededRef = useRef(false);

  useEffect(() => {
    setOwnerReplyTo(null);
  }, [activeCid]);

  const verifyAuth = useCallback(async () => {
    const tok = getAdminToken();
    if (!tok) {
      setUnlocked(false);
      setCheckingAuth(false);
      return;
    }
    try {
      const res = await api('/api/live/admin/verify');
      setUnlocked(Boolean(res?.ok));
      if (!res?.ok) setAdminToken('');
    } catch {
      setUnlocked(false);
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    verifyAuth();
  }, [verifyAuth]);

  const loadState = useCallback(async () => {
    if (!unlocked) return;
    try {
      const res = await api('/api/live/owner/state');
      if (res?.ok) {
        setVisitors(Array.isArray(res.visitors) ? res.visitors : []);
        setRecentVisitors(Array.isArray(res.recentVisitors) ? res.recentVisitors : []);
        setAnnouncements(Array.isArray(res.announcements) ? res.announcements : []);
        const cfg = res.siteConfig || {};
        if (cfg.banner) {
          setBannerActive(Boolean(cfg.banner.active));
          if (!configSeededRef.current) {
            if (cfg.banner.tone) setBannerTone(cfg.banner.tone);
            if (cfg.banner.text) setBannerText(cfg.banner.text);
          }
        }
        if (cfg.maintenance) {
          setMaintActive(Boolean(cfg.maintenance.active));
          if (!configSeededRef.current && cfg.maintenance.message) {
            setMaintMsg(cfg.maintenance.message);
          }
        }
        configSeededRef.current = true;
        if (res.stats) setStats(res.stats);
      }
    } catch (err) {
      if (err.status === 403) {
        setAdminToken('');
        setUnlocked(false);
      }
    } finally {
      setLoading(false);
    }
  }, [unlocked]);

  const loadChat = useCallback(async (cid) => {
    if (!unlocked || !cid) return;
    try {
      const res = await api(`/api/live/owner/chat/${encodeURIComponent(cid)}`);
      if (res?.ok) setChatMsgs(Array.isArray(res.messages) ? res.messages : []);
    } catch {}
  }, [unlocked]);

  const loadKeysAndPolls = useCallback(async () => {
    if (!unlocked) return;
    try {
      const [kRes, pRes, aRes, eRes, mRes] = await Promise.all([
        api('/api/live/owner/keys'),
        api('/api/community/polls'),
        api('/api/community/activity?limit=20'),
        api('/api/community/events'),
        api('/api/live/owner/mods')
      ]);
      if (kRes?.keys) setServerKeys(kRes.keys);
      if (Array.isArray(pRes?.polls)) setPollsList(pRes.polls);
      if (Array.isArray(aRes?.activity)) setActivityFeed(aRes.activity);
      if (Array.isArray(eRes?.events)) setEventsList(eRes.events);
      if (Array.isArray(mRes?.mods)) setModCodes(mRes.mods);
    } catch {}
  }, [unlocked]);

  useEffect(() => {
    if (!unlocked) return undefined;
    loadState();
    loadKeysAndPolls();
    const id = setInterval(() => {
      loadState();
      if (activeCid) loadChat(activeCid);
    }, 2500);
    return () => clearInterval(id);
  }, [unlocked, activeCid, loadState, loadKeysAndPolls, loadChat]);

  useEffect(() => {
    if (activeCid && unlocked) loadChat(activeCid);
  }, [activeCid, unlocked, loadChat]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMsgs, activeCid]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    const pass = passcode.trim();
    if (!pass || loginBusy) return;
    setLoginBusy(true);
    setLoginErr('');
    try {
      const res = await api('/api/live/admin/login', {
        method: 'POST',
        body: { passcode: pass }
      });
      if (res?.token) {
        setAdminToken(res.token);
        setUnlocked(true);
        setPasscode('');
        showToast('Admin Panel unlocked');
      }
    } catch (err) {
      setLoginErr(err.message || 'Invalid passcode');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLockAdmin = () => {
    setAdminToken('');
    setUnlocked(false);
    navigate('home');
    showToast('Admin Panel locked');
  };

  if (checkingAuth) {
    return (
      <section className="page view-wrap">
        <div className="card" style={{ maxWidth: 420, margin: '48px auto', padding: 28, textAlign: 'center' }}>
          Checking access...
        </div>
      </section>
    );
  }

  if (!unlocked) {
    return (
      <section className="page view-wrap">
        <form className="ann-window" style={{ margin: '56px auto' }} onSubmit={handleLoginSubmit}>
          <div className="ann-window__icon">
            <Shield size={22} />
          </div>
          <h2 className="ann-window__title">Admin Panel</h2>
          <p className="ann-window__msg" style={{ marginBottom: 16 }}>
            Enter your owner passcode to access live visitors, broadcasts, and 1-on-1 chat.
          </p>
          <input
            type="password"
            className="input"
            placeholder="Owner passcode..."
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            autoFocus
          />
          {loginErr && <div className="name-gate-card__err">{loginErr}</div>}
          <button type="submit" className="btn btn--primary btn--full" style={{ marginTop: 14, height: 42 }} disabled={loginBusy}>
            {loginBusy ? 'Verifying...' : 'Unlock Admin Panel'}
          </button>
        </form>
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
        showToast('Announcement popped on all active screens');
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

  const handleToggleVisitorLock = async (visitor, locked) => {
    if (!visitor?.clientId) return;
    const msg = targetLockMsg.trim() || 'Your session has been locked by Async Admin.';
    try {
      const res = await api(`/api/live/owner/visitors/${encodeURIComponent(visitor.clientId)}/lock`, {
        method: 'POST',
        body: { locked, message: msg }
      });
      if (res?.ok) {
        showToast(locked ? `Locked ${visitor.label}` : `Unlocked ${visitor.label}`);
        loadState();
      }
    } catch (err) {
      showToast('Failed to update lock', err.message);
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

  const handleAttachFile = async (file) => {
    if (!file) return;
    try {
      const dataUrl = await compressChatImage(file);
      setOwnerPendingImg(dataUrl);
    } catch (err) {
      showToast(err.message || 'Could not attach image');
    }
  };

  const handleAdminPaste = (e) => {
    const items = e.clipboardData?.items || [];
    for (const item of items) {
      if (item.type && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) handleAttachFile(f);
        break;
      }
    }
  };

  const sendOwnerChatText = async (textOverride, imgOverride) => {
    const clean = String(textOverride !== undefined ? textOverride : ownerReply).trim();
    const img = imgOverride !== undefined ? imgOverride : ownerPendingImg;
    if ((!clean && !img) || !activeCid || sendingMsg) return;
    setSendingMsg(true);
    try {
      const res = await api(`/api/live/owner/chat/${encodeURIComponent(activeCid)}`, {
        method: 'POST',
        body: { body: clean, imageUrl: img, replyToId: ownerReplyTo?.id }
      });
      if (res?.message) {
        setChatMsgs(prev => [...prev, res.message]);
        setOwnerReplyTo(null);
        if (textOverride === undefined) setOwnerReply('');
        if (imgOverride === undefined) setOwnerPendingImg('');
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

  const filteredVisitors = visitors.filter(v => {
    const q = visitorFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      (v.label || '').toLowerCase().includes(q) ||
      (v.visitorName || '').toLowerCase().includes(q) ||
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
            <span className="owner-live__badge"><Shield size={15} /></span>
            <h1 className="serif" style={{ margin: 0, fontSize: 26, letterSpacing: '-0.025em' }}>Admin Panel</h1>
          </div>
          <p style={{ margin: '4px 0 0', color: 'var(--ink2)', fontSize: 13.5 }}>
            Real-time visitors, 1-on-1 chat with images, centered announcements, and remote screen controls.
          </p>
        </div>

        <div className="owner-dash__tabs">
          <div className="seg">
            <button type="button" className={tab === 'visitors' ? 'on' : ''} onClick={() => setTab('visitors')}>
              <Users size={13} /> <span>Live ({visitors.length})</span>
            </button>
            <button type="button" className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>
              <Clock size={13} /> <span>24h Log ({recentVisitors.length})</span>
            </button>
            <button type="button" className={tab === 'broadcast' ? 'on' : ''} onClick={() => setTab('broadcast')}>
              <Megaphone size={13} /> <span>Broadcast & Control</span>
            </button>
            <button type="button" className={tab === 'keys' ? 'on' : ''} onClick={() => { setTab('keys'); loadKeysAndPolls(); }}>
              <KeyRound size={13} /> <span>Keys</span>
            </button>
            <button type="button" className={tab === 'polls' ? 'on' : ''} onClick={() => { setTab('polls'); loadKeysAndPolls(); }}>
              <BarChart3 size={13} /> <span>Polls & Feed</span>
            </button>
          </div>
          <button type="button" className="pill-btn pill-btn--icon" onClick={loadState} title="Refresh now">
            <RefreshCw size={14} />
          </button>
          <button type="button" className="btn btn--sm" onClick={handleLockAdmin} title="Lock Admin Panel & hide button">
            <Lock size={13} /> Lock
          </button>
        </div>
      </div>

      {/* Live Site Lock Status Banner */}
      {maintActive && (
        <div className="owner-lock-banner" role="status">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Lock size={15} style={{ flexShrink: 0 }} />
            <span>
              <strong>Site Lock is ON</strong> — new visitors enter their name first, then see the lock screen. Admin browser stays unlocked.
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => window.dispatchEvent(new CustomEvent('async-preview-lock', { detail: { active: true, message: maintMsg.trim() || 'Async is undergoing maintenance.' } }))}
            >
              Preview Lock
            </button>
            <button
              type="button"
              className="btn btn--sm btn--danger"
              disabled={savingConfig}
              onClick={() => handleSaveMaintenance(false)}
            >
              <Unlock size={13} /> Unlock Site
            </button>
          </div>
        </div>
      )}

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
          <span className="owner-stat-label">Broadcasts Sent</span>
          <strong className="owner-stat-val" style={{ color: 'var(--brand)' }}>{stats.totalAnnouncements}</strong>
        </div>
        <div className="owner-stat-card">
          <span className="owner-stat-label">Chat Messages</span>
          <strong className="owner-stat-val">{stats.totalChats}</strong>
        </div>
      </div>

      {/* Instant Global Broadcast Bar */}
      <form className="owner-live__announce" onSubmit={handleBroadcast}>
        <div className="owner-live__announce-row">
          <input
            type="text"
            className="input"
            style={{ maxWidth: 170 }}
            placeholder="Title (Async)"
            value={annTitle}
            onChange={(e) => setAnnTitle(e.target.value)}
          />
          <input
            type="text"
            className="input"
            style={{ flex: 1, minWidth: 220 }}
            placeholder="Send a centered popup announcement window to everyone on Async..."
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
                No active visitors right now. Open another tab or wait ~2.5s for heartbeats to sync.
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
                        {v.isLocked && (
                          <span className="owner-visitor-tag owner-visitor-tag--danger">
                            <Lock size={10} /> Locked
                          </span>
                        )}
                        {v.visitorName && v.visitorName !== v.label && (
                          <span className="owner-visitor-tag">{v.visitorName}</span>
                        )}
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
                Select any visitor on the left to chat 1-on-1 (with images), send announcement popups, redirect them, or run remote actions.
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
                    <button type="button" className="btn btn--sm" onClick={() => sendCommand(activeVisitor.clientId, 'ping', { title: 'Async', message: 'Check your screen!' }, `Pinged ${activeVisitor.label}`)}>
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
                    {activeVisitor.isLocked ? (
                      <button type="button" className="btn btn--sm btn--danger" onClick={() => handleToggleVisitorLock(activeVisitor, false)}>
                        <Unlock size={12} /> Unlock User
                      </button>
                    ) : (
                      <button type="button" className="btn btn--sm btn--danger" onClick={() => handleToggleVisitorLock(activeVisitor, true)}>
                        <ShieldAlert size={12} /> Lock User
                      </button>
                    )}
                  </div>

                  <div className="owner-actions-inputs">
                    <div className="owner-action-inline">
                      <input
                        type="text"
                        className="input"
                        style={{ height: 34, fontSize: 12.5 }}
                        placeholder="Custom lock message for this user..."
                        value={targetLockMsg}
                        onChange={(e) => setTargetLockMsg(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleToggleVisitorLock(activeVisitor, true);
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn--sm btn--danger"
                        style={{ height: 34 }}
                        onClick={() => handleToggleVisitorLock(activeVisitor, true)}
                      >
                        <Lock size={12} /> {activeVisitor.isLocked ? 'Update Lock' : 'Send Lock'}
                      </button>
                      {activeVisitor.isLocked && (
                        <button
                          type="button"
                          className="btn btn--sm"
                          style={{ height: 34 }}
                          onClick={() => handleToggleVisitorLock(activeVisitor, false)}
                        >
                          <Unlock size={12} /> Unlock
                        </button>
                      )}
                    </div>

                    <div className="owner-action-inline">
                      <input
                        type="text"
                        className="input"
                        style={{ height: 34, fontSize: 12.5 }}
                        placeholder="Send private centered popup to this user..."
                        value={targetToast}
                        onChange={(e) => setTargetToast(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && targetToast.trim()) {
                            sendCommand(activeVisitor.clientId, 'overlay', { title: 'Async', message: targetToast.trim() }, 'Popup sent');
                            setTargetToast('');
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn--sm"
                        style={{ height: 34 }}
                        onClick={() => {
                          if (!targetToast.trim()) return;
                          sendCommand(activeVisitor.clientId, 'overlay', { title: 'Async', message: targetToast.trim() }, 'Popup sent');
                          setTargetToast('');
                        }}
                      >
                        Send Popup
                      </button>
                    </div>

                    <div className="owner-action-inline">
                      <select
                        className="select select--sm"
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

                    <div className="owner-action-inline">
                      <input
                        type="text"
                        className="input"
                        style={{ height: 34, fontSize: 12.5 }}
                        placeholder="Open URL in their tab (https://...)"
                        value={targetUrl}
                        onChange={(e) => setTargetUrl(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && targetUrl.trim()) {
                            sendCommand(activeVisitor.clientId, 'open_url', { url: targetUrl.trim() }, 'URL sent');
                            setTargetUrl('');
                          }
                        }}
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

                {/* 1-on-1 Live Chat with Images */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div className="owner-live__section-title" style={{ marginBottom: 0 }}>
                    <MessageSquare size={13} /> 1-on-1 Chat (opens &ldquo;Chat with Async&rdquo;)
                  </div>
                  {chatMsgs.length > 0 && (
                    <button type="button" className="btn btn--sm" style={{ height: 26, fontSize: 11 }} onClick={handleClearChat}>
                      Clear Chat
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {QUICK_CHATS.map(q => (
                    <button key={q} type="button" className="pill-btn" style={{ height: 24, fontSize: 11 }} onClick={() => sendOwnerChatText(q, '')}>
                      {q}
                    </button>
                  ))}
                </div>

                <div className="owner-live__chat-msgs" style={{ minHeight: 150, maxHeight: 230 }} ref={chatScrollRef}>
                  <ChatMessageList
                    messages={chatMsgs}
                    selfCheck={(m) => m.sender === 'owner'}
                    canEdit={(m) => m.sender === 'owner'}
                    canDelete={() => true}
                    actorKey="owner"
                    emptyText="No messages yet. Send text or an image below."
                    onEdit={async (id, body) => {
                      const res = await api(`/api/live/owner/chat/${encodeURIComponent(activeCid)}/${encodeURIComponent(id)}`, {
                        method: 'PATCH',
                        body: { body }
                      });
                      if (res?.message) setChatMsgs(prev => prev.map(m => (m.id === id ? res.message : m)));
                    }}
                    onDelete={async (id) => {
                      await api(`/api/live/owner/chat/${encodeURIComponent(activeCid)}/${encodeURIComponent(id)}`, {
                        method: 'DELETE'
                      });
                      setChatMsgs(prev => prev.filter(m => m.id !== id));
                    }}
                    onReact={async (id, emoji) => {
                      const res = await api(`/api/live/owner/chat/${encodeURIComponent(activeCid)}/${encodeURIComponent(id)}/react`, {
                        method: 'POST',
                        body: { emoji }
                      });
                      if (res?.message) setChatMsgs(prev => prev.map(m => (m.id === id ? res.message : m)));
                    }}
                    onReply={setOwnerReplyTo}
                  />
                </div>

                <ChatReplyPreview message={ownerReplyTo} onCancel={() => setOwnerReplyTo(null)} />
                {ownerPendingImg && (
                  <div className="live-chat-preview">
                    <img src={ownerPendingImg} alt="Pending attachment" />
                    <button type="button" onClick={() => setOwnerPendingImg('')} aria-label="Remove image">
                      <X size={12} />
                    </button>
                  </div>
                )}

                <form className="live-chat-pop__form" onSubmit={(e) => { e.preventDefault(); sendOwnerChatText(); }}>
                  <input
                    ref={adminImgRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      if (e.target.files?.[0]) handleAttachFile(e.target.files[0]);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    className="live-chat-pop__attach"
                    title="Attach image"
                    aria-label="Attach image"
                    onClick={() => adminImgRef.current?.click()}
                  >
                    <ImageIcon size={15} />
                  </button>
                  <input
                    type="text"
                    className="input"
                    style={{ height: 38 }}
                    placeholder={`Message ${activeVisitor.label} or paste image...`}
                    value={ownerReply}
                    onChange={(e) => setOwnerReply(e.target.value)}
                    onPaste={handleAdminPaste}
                  />
                  <button type="submit" className="btn btn--primary btn--sm" style={{ height: 38 }} disabled={sendingMsg || (!ownerReply.trim() && !ownerPendingImg)}>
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
                    {v.isLocked && <span className="owner-visitor-tag owner-visitor-tag--danger"><Lock size={10} /> Locked</span>}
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
              <strong>Pinned Banner, Site Lock & Mass Actions</strong>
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
                  <select className="select" style={{ width: 135 }} value={bannerTone} onChange={(e) => setBannerTone(e.target.value)}>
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
                <div className="owner-live__section-title">Maintenance / Site Lock (Admin stays unlocked)</div>
                <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--ink3)' }}>
                  New visitors still enter their real name first, then immediately see this lock screen. Your unlocked Admin browser stays unblocked.
                </p>
                <input
                  type="text"
                  className="input"
                  value={maintMsg}
                  onChange={(e) => setMaintMsg(e.target.value)}
                  style={{ marginBottom: 8 }}
                />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`btn btn--sm${maintActive ? ' btn--danger' : ''}`}
                    disabled={savingConfig}
                    onClick={() => handleSaveMaintenance(!maintActive)}
                  >
                    {maintActive ? <Unlock size={13} /> : <Lock size={13} />}
                    {maintActive ? 'Disable Maintenance Lock (ON)' : 'Enable Maintenance Lock'}
                  </button>
                  {maintActive && (
                    <button
                      type="button"
                      className="btn btn--sm"
                      disabled={savingConfig}
                      onClick={() => handleSaveMaintenance(true)}
                    >
                      Update Message
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => window.dispatchEvent(new CustomEvent('async-preview-lock', { detail: { active: true, message: maintMsg.trim() || 'Async is undergoing maintenance.' } }))}
                  >
                    Preview Lock
                  </button>
                </div>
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
                  <button type="button" className="btn btn--sm" onClick={() => sendCommand('ALL', 'unkick', {}, 'Unlocked all users')}>
                    <Unlock size={13} /> Unlock All Users
                  </button>
                </div>

                <div className="owner-action-inline" style={{ marginBottom: 8 }}>
                  <input
                    type="text"
                    className="input"
                    style={{ maxWidth: 145, flex: '0 0 145px' }}
                    placeholder="Window title"
                    value={massOverlayTitle}
                    onChange={(e) => setMassOverlayTitle(e.target.value)}
                  />
                  <input
                    type="text"
                    className="input"
                    placeholder="Centered popup message for everyone..."
                    value={massOverlayMsg}
                    onChange={(e) => setMassOverlayMsg(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn--sm"
                    style={{ height: 40 }}
                    onClick={() => {
                      if (!massOverlayMsg.trim()) return;
                      sendCommand('ALL', 'overlay', { title: massOverlayTitle.trim() || 'Async', message: massOverlayMsg.trim() }, 'Centered popup sent to everyone');
                      setMassOverlayMsg('');
                    }}
                  >
                    Popup All
                  </button>
                </div>

                <div className="owner-action-inline">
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

      {/* TAB 4: SERVER RUNTIME KEYS (Saved privately on Lightsail, chmod 600) */}
      {tab === 'keys' && (
        <div className="owner-panel-box">
          <div className="owner-panel-box__head">
            <div>
              <strong>Server API Keys (No GitHub Secrets Needed)</strong>
              <div style={{ fontSize: 12, color: 'var(--ink3)', marginTop: 2 }}>
                Saved privately on your Lightsail server in <code>data/runtime-keys.json</code> (chmod 600). Takes effect immediately — never committed to GitHub.
              </div>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
            {[
              { id: 'CLOUDFLARE_ACCOUNT_ID', label: 'Cloudflare Account ID', hint: 'Needed for Cloudflare Workers AI' },
              { id: 'CLOUDFLARE_API_TOKEN', label: 'Cloudflare API Token', hint: 'Workers AI Read/Write token' },
              { id: 'TAKO_KEY', label: 'Tako Relay Key', hint: 'Optional for Tako main movie stream relay' },
              { id: 'TMDB_API_KEY', label: 'TMDB API Key', hint: 'Optional override for TMDB metadata' }
            ].map(item => {
              const info = serverKeys[item.id] || { configured: false, source: 'none', preview: '' };
              return (
                <div key={item.id} className="owner-visitor-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 13 }}>{item.label}</strong>
                    <span className="owner-visitor-tag" style={{ color: info.configured ? '#4ade80' : 'var(--ink3)' }}>
                      {info.configured ? `Set (${info.preview})` : 'Not set'}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink3)' }}>{item.hint}</div>
                  <input
                    type="password"
                    className="input"
                    style={{ height: 34, fontSize: 12.5 }}
                    placeholder={info.configured ? 'Paste new value to replace...' : `Paste ${item.id}...`}
                    value={keyDrafts[item.id] || ''}
                    onChange={e => setKeyDrafts(prev => ({ ...prev, [item.id]: e.target.value }))}
                  />
                  {info.configured && info.source === 'runtime' && (
                    <button
                      type="button"
                      className="btn btn--sm btn--danger"
                      style={{ alignSelf: 'flex-start', height: 26, fontSize: 11 }}
                      onClick={async () => {
                        try {
                          const res = await api('/api/live/owner/keys', { method: 'POST', body: { keys: { [item.id]: '' } } });
                          if (res?.keys) setServerKeys(res.keys);
                          showToast(`Cleared ${item.id}`);
                        } catch (err) {
                          showToast(err.message);
                        }
                      }}
                    >
                      Clear saved key
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <button
              type="button"
              className="btn btn--primary"
              disabled={savingKeys}
              onClick={async () => {
                const payload = {};
                for (const [k, v] of Object.entries(keyDrafts)) {
                  if (v && v.trim()) payload[k] = v.trim();
                }
                if (!Object.keys(payload).length) {
                  showToast('Paste at least one key first');
                  return;
                }
                setSavingKeys(true);
                try {
                  const res = await api('/api/live/owner/keys', { method: 'POST', body: { keys: payload } });
                  if (res?.keys) setServerKeys(res.keys);
                  setKeyDrafts({ CLOUDFLARE_ACCOUNT_ID: '', CLOUDFLARE_API_TOKEN: '', TAKO_KEY: '', TMDB_API_KEY: '' });
                  showToast('Keys saved & live immediately!');
                } catch (err) {
                  showToast('Failed to save keys', err.message);
                } finally {
                  setSavingKeys(false);
                }
              }}
            >
              <KeyRound size={14} /> {savingKeys ? 'Saving...' : 'Save Keys Live'}
            </button>
          </div>
        </div>
      )}

      {/* TAB 5: LIVE POLLS & COMMUNITY ACTIVITY FEED */}
      {tab === 'polls' && (
        <div className="owner-dash__split">
          <div className="owner-panel-box">
            <div className="owner-panel-box__head">
              <strong>Create Live Poll</strong>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input
                className="input"
                placeholder="Poll question (e.g. Next Watch Party movie?)"
                value={pollQuestion}
                onChange={e => setPollQuestion(e.target.value)}
              />
              <textarea
                className="textarea"
                placeholder="One option per line..."
                value={pollOptions}
                onChange={e => setPollOptions(e.target.value)}
              />
              <button
                type="button"
                className="btn btn--primary btn--sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={async () => {
                  const opts = pollOptions.split('\n').map(s => s.trim()).filter(Boolean);
                  if (!pollQuestion.trim() || opts.length < 2) {
                    showToast('Enter a question and at least 2 options');
                    return;
                  }
                  try {
                    const res = await api('/api/live/owner/polls', { method: 'POST', body: { question: pollQuestion.trim(), options: opts } });
                    if (res?.poll) {
                      setPollQuestion('');
                      showToast('Live poll published to Hub!');
                      loadKeysAndPolls();
                    }
                  } catch (err) {
                    showToast(err.message);
                  }
                }}
              >
                Publish Live Poll
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
              {pollsList.map(p => (
                <div key={p.id} className="owner-visitor-card">
                  <div className="owner-visitor-card__top">
                    <strong>{p.question}</strong>
                    <button
                      type="button"
                      className="owner-visitor-pencil"
                      style={{ marginLeft: 'auto' }}
                      onClick={async () => {
                        await api(`/api/live/owner/polls/${encodeURIComponent(p.id)}`, { method: 'DELETE' });
                        loadKeysAndPolls();
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <div className="owner-visitor-card__meta">
                    {p.options.map(o => `${o.label} (${o.votes?.length || 0})`).join(' · ')}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="owner-panel-box">
            <div className="owner-panel-box__head">
              <strong>Live Community Activity Feed ({activityFeed.length})</strong>
            </div>
            {activityFeed.length === 0 ? (
              <div className="owner-live__empty">No community events yet.</div>
            ) : (
              <div className="owner-live__list" style={{ maxHeight: 220 }}>
                {activityFeed.map(a => (
                  <div key={a.id} className="owner-visitor-card">
                    <div className="owner-visitor-card__sub">{a.text}</div>
                    <div className="owner-visitor-card__meta">{formatAgo(a.createdAt)}</div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <strong style={{ fontSize: 13.5 }}>Schedule Event / Countdown</strong>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <input className="input" style={{ height: 34, flex: 1, minWidth: 150 }} placeholder="Movie Night / Tournament..." value={eventTitle} onChange={e => setEventTitle(e.target.value)} />
                <input type="datetime-local" className="input" style={{ height: 34, maxWidth: 190 }} value={eventWhen} onChange={e => setEventWhen(e.target.value)} />
                <button type="button" className="btn btn--sm btn--primary" style={{ height: 34 }} onClick={async () => {
                  if (!eventTitle.trim()) return;
                  await api('/api/live/owner/events', { method: 'POST', body: { title: eventTitle.trim(), kind: 'movie', startsAt: eventWhen || new Date(Date.now() + 3600000).toISOString() } });
                  setEventTitle(''); setEventWhen(''); showToast('Event scheduled!'); loadKeysAndPolls();
                }}>Add</button>
              </div>
              {eventsList.map(ev => (
                <div key={ev.id} className="owner-visitor-card" style={{ padding: '8px 12px', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12.5 }}><strong>{ev.title}</strong> · {new Date(ev.startsAt).toLocaleString()}</span>
                  <button type="button" className="owner-visitor-pencil" onClick={async () => { await api(`/api/live/owner/events/${encodeURIComponent(ev.id)}`, { method: 'DELETE' }); loadKeysAndPolls(); }}>
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>

            <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <strong style={{ fontSize: 13.5 }}>Trusted Mod Helper Codes</strong>
              <div style={{ display: 'flex', gap: 6 }}>
                <input className="input" style={{ height: 34, flex: 1 }} placeholder="Friend's label (e.g. Alex)" value={modLabel} onChange={e => setModLabel(e.target.value)} />
                <button type="button" className="btn btn--sm" style={{ height: 34 }} onClick={async () => {
                  const res = await api('/api/live/owner/mods', { method: 'POST', body: { label: modLabel.trim() || 'Helper Mod', hours: 48 } });
                  if (res?.mod?.code) { setNewModCode(res.mod.code); setModLabel(''); showToast(`Mod code created: ${res.mod.code}`); loadKeysAndPolls(); }
                }}>Generate 48h Code</button>
              </div>
              {newModCode && (
                <div style={{ fontSize: 12.5, color: '#4ade80' }}>
                  Share this code once: <strong>{newModCode}</strong>
                </div>
              )}
              {modCodes.map(m => (
                <div key={m.id} className="owner-visitor-card" style={{ padding: '8px 12px', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12.5 }}><strong>{m.label}</strong> ({m.preview})</span>
                  <button type="button" className="owner-visitor-pencil" onClick={async () => { await api(`/api/live/owner/mods/${encodeURIComponent(m.id)}`, { method: 'DELETE' }); loadKeysAndPolls(); }}>
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
