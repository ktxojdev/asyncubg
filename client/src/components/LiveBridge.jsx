import { useCallback, useEffect, useRef, useState } from 'react';
import { Cloud, ExternalLink, Image as ImageIcon, Lock, Megaphone, Shield, X } from 'lucide-react';
import { api, apiUrl, getAdminToken, setAdminToken } from '../lib/api';
import { compressChatImage } from '../lib/chatImage';
import { useApp } from '../context/AppContext';
import OwnerChatMinigame from './OwnerChatMinigame';
import ChatMessageList from './ChatMessageList';
import ChatReplyPreview from './ChatReplyPreview';

function getClientId() {
  try {
    let cid = localStorage.getItem('async_live_cid');
    if (!cid) {
      cid = 'cid_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem('async_live_cid', cid);
    }
    return cid;
  } catch {
    return 'cid_ephemeral';
  }
}

function getSavedVisitorName() {
  try {
    return String(localStorage.getItem('async_visitor_name') || '').trim();
  } catch {
    return '';
  }
}

function getSavedVisitorLock() {
  try {
    const raw = sessionStorage.getItem('async_visitor_lock');
    if (!raw) return { locked: false, message: '' };
    const parsed = JSON.parse(raw);
    return { locked: Boolean(parsed?.locked), message: String(parsed?.message || '') };
  } catch {
    return { locked: false, message: '' };
  }
}

function getSeenSet(key) {
  try {
    const raw = localStorage.getItem(key);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveSeenSet(key, set) {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(set).slice(-80)));
  } catch {}
}

function playPingChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(990, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
  } catch {}
}

function fireConfettiBurst() {
  const colors = ['#7dc3ff', '#4ade80', '#f472b6', '#facc15', '#ffffff'];
  const container = document.createElement('div');
  container.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden;';
  document.body.appendChild(container);
  for (let i = 0; i < 65; i++) {
    const dot = document.createElement('span');
    const left = Math.random() * 100;
    const delay = Math.random() * 0.4;
    const dur = 1.6 + Math.random() * 1.4;
    const size = 6 + Math.random() * 6;
    dot.style.cssText = `position:absolute;top:-12px;left:${left}%;width:${size}px;height:${size}px;border-radius:2px;background:${colors[i % colors.length]};transform:rotate(${Math.random() * 360}deg);transition:transform ${dur}s cubic-bezier(.2,.8,.3,1) ${delay}s, top ${dur}s linear ${delay}s, opacity 0.5s ease ${delay + dur - 0.5}s;opacity:1;`;
    container.appendChild(dot);
    requestAnimationFrame(() => {
      dot.style.top = '105vh';
      dot.style.transform = `translateX(${(Math.random() - 0.5) * 220}px) rotate(${360 + Math.random() * 360}deg)`;
      dot.style.opacity = '0';
    });
  }
  setTimeout(() => container.remove(), 3600);
}

function clampChatBounds(pos, size) {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const w = Math.max(290, Math.min(Math.floor(vw * 0.92), size.w));
  const h = Math.max(260, Math.min(Math.floor(vh * 0.85), size.h));
  const x = Math.max(8, Math.min(vw - w - 8, pos.x));
  const y = Math.max(8, Math.min(vh - h - 8, pos.y));
  return { x, y, w, h };
}

function beginWindowDrag(e, geom, setGeom) {
  if (e.target.closest('button')) return;
  e.preventDefault();
  const sx = e.clientX;
  const sy = e.clientY;
  const { x, y, w, h } = geom;
  const onMove = (ev) => setGeom(clampChatBounds({ x: x + ev.clientX - sx, y: y + ev.clientY - sy }, { w, h }));
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

function beginWindowResize(e, geom, setGeom) {
  e.preventDefault();
  e.stopPropagation();
  const sx = e.clientX;
  const sy = e.clientY;
  const { x, y, w, h } = geom;
  const onMove = (ev) => setGeom(clampChatBounds({ x, y }, { w: w + ev.clientX - sx, h: h + ev.clientY - sy }));
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

const ADMIN_QUICK_REPLIES = ['hey!', 'yo', "what's up?"];

export default function LiveBridge() {
  const { view, navigate, showToast } = useApp();

  const clientIdRef = useRef(getClientId());
  const seenAnnsRef = useRef(getSeenSet('async_seen_anns'));
  const seenCmdsRef = useRef(getSeenSet('async_seen_cmds'));
  const lastOwnerMsgCountRef = useRef(0);
  const chatOpenRef = useRef(false);
  const chatScrollRef = useRef(null);
  const imgInputRef = useRef(null);

  // Admin quick-chat tracking refs
  const adminSeededRef = useRef(false);
  const seenUnlockRef = useRef(new Map());
  const seenVisitorMsgRef = useRef(new Map());
  const adminDockOpenRef = useRef(false);
  const adminDockCidRef = useRef('');
  const adminScrollRef = useRef(null);
  const adminImgInputRef = useRef(null);

  const [visitorName, setVisitorName] = useState(getSavedVisitorName);
  const [nameInput, setNameInput] = useState('');
  const [nameError, setNameError] = useState('');

  // Secret Admin unlock state
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [unlockBusy, setUnlockBusy] = useState(false);

  // Solid centered Announcement queue
  const [annQueue, setAnnQueue] = useState([]);

  // Visitor chat + owner online + minigame gate + geometry
  const [ownerOnline, setOwnerOnline] = useState(false);
  const [chatUnlocked, setChatUnlocked] = useState(() => {
    try { return localStorage.getItem('async_owner_chat_unlocked') === '1'; } catch { return false; }
  });
  const [minigameOpen, setMinigameOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [visitorReplyTo, setVisitorReplyTo] = useState(null);
  const [pendingImg, setPendingImg] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const [chatGeom, setChatGeom] = useState(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    return clampChatBounds({ x: vw - 384, y: vh - 420 }, { w: 366, h: 400 });
  });

  // Owner instant Quick-Chat Popup state (pops anywhere on site when a visitor unlocks/replies)
  const [adminAlerts, setAdminAlerts] = useState([]);
  const [adminDockOpen, setAdminDockOpen] = useState(false);
  const [adminDockCid, setAdminDockCid] = useState('');
  const [adminDockMsgs, setAdminDockMsgs] = useState([]);
  const [adminDockReply, setAdminDockReply] = useState('');
  const [adminDockReplyTo, setAdminDockReplyTo] = useState(null);
  const [adminDockImg, setAdminDockImg] = useState('');
  const [adminSending, setAdminSending] = useState(false);
  const [adminUnread, setAdminUnread] = useState(0);
  const [adminUnlockBanner, setAdminUnlockBanner] = useState('');
  const [adminDockGeom, setAdminDockGeom] = useState(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    return clampChatBounds({ x: 24, y: vh - 455 }, { w: 390, h: 435 });
  });

  const [siteConfig, setSiteConfig] = useState({});
  const [visitorLock, setVisitorLock] = useState(getSavedVisitorLock);
  const [previewLock, setPreviewLock] = useState({ active: false, message: '' });
  const [partyMode, setPartyMode] = useState(false);

  const applyVisitorLock = useCallback((next) => {
    const normalized = {
      locked: Boolean(next?.locked),
      message: next?.locked ? String(next?.message || '') : ''
    };
    setVisitorLock(prev => (prev.locked === normalized.locked && prev.message === normalized.message ? prev : normalized));
    try {
      sessionStorage.setItem('async_visitor_lock', JSON.stringify(normalized));
    } catch {}
  }, []);

  useEffect(() => {
    chatOpenRef.current = chatOpen;
    if (chatOpen) setUnreadCount(0);
  }, [chatOpen]);

  useEffect(() => {
    adminDockOpenRef.current = adminDockOpen;
    if (adminDockOpen) setAdminUnread(0);
  }, [adminDockOpen]);

  useEffect(() => {
    adminDockCidRef.current = adminDockCid;
  }, [adminDockCid]);

  useEffect(() => {
    setAdminDockReplyTo(null);
  }, [adminDockCid]);

  // Keep Header synced on both visitor chat AND owner inbox pill
  useEffect(() => {
    const hasChat = chatMessages.length > 0 || chatUnlocked;
    const detail = {
      ownerOnline,
      hasChat,
      chatOpen,
      unreadCount,
      hasAdminAlerts: adminAlerts.length > 0,
      adminDockOpen,
      adminUnread
    };
    window.__asyncLiveChatUi = detail;
    window.dispatchEvent(new CustomEvent('async-live-chat-ui', { detail }));
  }, [ownerOnline, chatMessages.length, chatUnlocked, chatOpen, unreadCount, adminAlerts.length, adminDockOpen, adminUnread]);

  // Clamp both windows on viewport resize
  useEffect(() => {
    const onResize = () => {
      setChatGeom(prev => clampChatBounds({ x: prev.x, y: prev.y }, { w: prev.w, h: prev.h }));
      setAdminDockGeom(prev => clampChatBounds({ x: prev.x, y: prev.y }, { w: prev.w, h: prev.h }));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Verify existing admin token on mount
  const verifyExistingAdmin = useCallback(async () => {
    const tok = getAdminToken();
    if (!tok) {
      setAdminUnlocked(false);
      return false;
    }
    try {
      const res = await api('/api/live/admin/verify');
      if (res?.ok) {
        setAdminUnlocked(true);
        return true;
      }
      setAdminToken('');
      setAdminUnlocked(false);
      return false;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    verifyExistingAdmin();
    const onState = () => {
      const hasTok = Boolean(getAdminToken());
      setAdminUnlocked(hasTok);
      if (!hasTok) {
        setAdminDockOpen(false);
        setAdminAlerts([]);
      }
    };
    window.addEventListener('async-admin-state', onState);
    return () => window.removeEventListener('async-admin-state', onState);
  }, [verifyExistingAdmin]);

  // Header button listeners (visitor Chat / Chat with Owner + owner Inbox)
  useEffect(() => {
    const onToggleChat = () => {
      const hasChat = chatMessages.length > 0 || chatUnlocked;
      if (hasChat) {
        setChatOpen(prev => {
          const next = !prev;
          if (next) setUnreadCount(0);
          return next;
        });
      } else if (ownerOnline) {
        setMinigameOpen(true);
      } else {
        showToast('Owner is currently offline');
      }
    };
    const onToggleAdminDock = () => {
      setAdminDockOpen(prev => {
        const next = !prev;
        if (next) {
          setAdminUnread(0);
          if (!adminDockCidRef.current && adminAlerts.length > 0) {
            setAdminDockCid(adminAlerts[0].clientId);
          }
        }
        return next;
      });
    };
    window.addEventListener('async-toggle-owner-chat', onToggleChat);
    window.addEventListener('async-toggle-admin-dock', onToggleAdminDock);
    return () => {
      window.removeEventListener('async-toggle-owner-chat', onToggleChat);
      window.removeEventListener('async-toggle-admin-dock', onToggleAdminDock);
    };
  }, [chatMessages.length, chatUnlocked, ownerOnline, adminAlerts, showToast]);

  // Secret Admin trigger: Ctrl+Shift+A / Ctrl+Shift+O or 5-click Async logo
  useEffect(() => {
    const openOrUnlock = () => {
      if (getAdminToken()) {
        navigate(view === 'admin' ? 'home' : 'admin');
      } else {
        setPasscodeInput('');
        setUnlockError('');
        setUnlockModalOpen(true);
      }
    };
    const onKey = (e) => {
      if (e.ctrlKey && e.shiftKey && (e.key.toLowerCase() === 'a' || e.key.toLowerCase() === 'o')) {
        e.preventDefault();
        openOrUnlock();
      }
    };
    const onPreviewLock = (e) => {
      const detail = e.detail || {};
      setPreviewLock({ active: Boolean(detail.active), message: String(detail.message || '') });
    };
    window.addEventListener('async-open-admin-unlock', openOrUnlock);
    window.addEventListener('async-preview-lock', onPreviewLock);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('async-open-admin-unlock', openOrUnlock);
      window.removeEventListener('async-preview-lock', onPreviewLock);
      window.removeEventListener('keydown', onKey);
    };
  }, [view, navigate]);

  const queuePopup = useCallback((id, title, message, kind = 'announcement') => {
    const cleanMsg = String(message || '').trim();
    if (!cleanMsg) return;
    setAnnQueue(prev => (prev.some(x => x.id === id) ? prev : [...prev, { id, title: title || 'Async', message: cleanMsg, kind }]));
  }, []);

  const executeRemoteCommand = useCallback((cmd) => {
    if (!cmd?.action) return;
    const p = cmd.payload || {};
    switch (cmd.action) {
      case 'confetti':
        fireConfettiBurst();
        break;
      case 'ping':
        playPingChime();
        queuePopup(cmd.id, p.title || 'Async Ping', p.message || 'Admin pinged your screen.', 'ping');
        break;
      case 'party':
        fireConfettiBurst();
        playPingChime();
        setPartyMode(true);
        setTimeout(() => setPartyMode(false), 9000);
        break;
      case 'shake':
        document.body.classList.add('async-shake');
        setTimeout(() => document.body.classList.remove('async-shake'), 800);
        break;
      case 'overlay':
      case 'toast':
        queuePopup(cmd.id, p.title || 'Async Announcement', p.message || '', 'announcement');
        break;
      case 'navigate':
        if (p.page) navigate(p.page);
        break;
      case 'open_url':
        if (p.url && /^https?:\/\//i.test(p.url)) window.open(p.url, '_blank', 'noopener');
        break;
      case 'reload':
        if (!adminUnlocked) window.location.reload();
        break;
      case 'kick':
        if (!adminUnlocked) {
          applyVisitorLock({ locked: true, message: p.message || 'Your session has been locked by Async Admin.' });
        }
        break;
      case 'unkick':
        applyVisitorLock({ locked: false, message: '' });
        break;
      case 'reset_name':
        if (!adminUnlocked) {
          try { localStorage.removeItem('async_visitor_name'); } catch {}
          setVisitorName('');
          setNameInput('');
        }
        break;
      default:
        break;
    }
  }, [adminUnlocked, applyVisitorLock, navigate, queuePopup]);

  const loadAdminDockChat = useCallback(async (cid) => {
    if (!getAdminToken() || !cid) return;
    try {
      const res = await api(`/api/live/owner/chat/${encodeURIComponent(cid)}`);
      if (res?.ok && cid === adminDockCidRef.current) {
        setAdminDockMsgs(Array.isArray(res.messages) ? res.messages : []);
      }
    } catch {}
  }, []);

  // Poll active admin dock conversation every 2.5s
  useEffect(() => {
    if (!adminUnlocked || !adminDockOpen || !adminDockCid) return undefined;
    loadAdminDockChat(adminDockCid);
    const id = setInterval(() => loadAdminDockChat(adminDockCid), 2500);
    return () => clearInterval(id);
  }, [adminUnlocked, adminDockOpen, adminDockCid, loadAdminDockChat]);

  const processAdminAlerts = useCallback((alerts) => {
    setAdminAlerts(alerts);
    const firstPass = !adminSeededRef.current;
    adminSeededRef.current = true;
    const now = Date.now();
    let newestTriggered = null;
    let triggerNotice = '';

    for (const a of alerts) {
      const unlockTs = a.chatUnlockedAt ? new Date(a.chatUnlockedAt).getTime() : 0;
      const msgTs = a.lastVisitorMsgAt ? new Date(a.lastVisitorMsgAt).getTime() : 0;
      const prevUnlock = seenUnlockRef.current.get(a.clientId) || '';
      const prevMsgId = seenVisitorMsgRef.current.get(a.clientId) || '';

      const isNewUnlock = Boolean(a.chatUnlockedAt && a.chatUnlockedAt !== prevUnlock);
      const isNewMsg = Boolean(a.lastVisitorMsgId && a.lastVisitorMsgId !== prevMsgId);

      if (a.chatUnlockedAt) seenUnlockRef.current.set(a.clientId, a.chatUnlockedAt);
      if (a.lastVisitorMsgId) seenVisitorMsgRef.current.set(a.clientId, a.lastVisitorMsgId);

      if (firstPass) {
        // Only pop on load if unlocked or messaged within the last 15 seconds
        const fresh = (unlockTs && now - unlockTs < 15000) || (msgTs && now - msgTs < 15000);
        if (fresh && !newestTriggered) {
          newestTriggered = a;
          triggerNotice = isNewMsg ? '' : `${a.label} unlocked chat with you!`;
        }
      } else if (isNewMsg || isNewUnlock) {
        if (!newestTriggered) {
          newestTriggered = a;
          triggerNotice = isNewUnlock && !isNewMsg ? `${a.label} unlocked chat with you!` : '';
        }
      }
    }

    if (newestTriggered) {
      playPingChime();
      setAdminDockCid(newestTriggered.clientId);
      setAdminDockOpen(true);
      setAdminUnlockBanner(triggerNotice);
      if (adminDockOpenRef.current && adminDockCidRef.current !== newestTriggered.clientId) {
        setAdminUnread(u => u + 1);
      }
      setTimeout(() => loadAdminDockChat(newestTriggered.clientId), 20);
    }
  }, [loadAdminDockChat]);

  const sendHeartbeat = useCallback(async (overrideName) => {
    try {
      const currentName = overrideName !== undefined ? overrideName : visitorName;
      const res = await api('/api/live/heartbeat', {
        method: 'POST',
        body: {
          clientId: clientIdRef.current,
          page: view || 'home',
          viewport: `${window.innerWidth}x${window.innerHeight}`,
          visitorName: currentName || ''
        }
      });
      if (!res?.ok) return;

      if (typeof res.ownerOnline === 'boolean') {
        setOwnerOnline(res.ownerOnline);
      }
      if (res.siteConfig) setSiteConfig(res.siteConfig);
      if (res.visitorLock) applyVisitorLock(res.visitorLock);

      const incomingAnns = Array.isArray(res.announcements) ? res.announcements : [];
      let annsChanged = false;
      for (const ann of incomingAnns) {
        if (ann?.id && !seenAnnsRef.current.has(ann.id)) {
          seenAnnsRef.current.add(ann.id);
          annsChanged = true;
          queuePopup(ann.id, ann.title || 'Async Announcement', ann.message || '', 'announcement');
        }
      }
      if (annsChanged) saveSeenSet('async_seen_anns', seenAnnsRef.current);

      const incomingCmds = Array.isArray(res.commands) ? res.commands : [];
      let cmdsChanged = false;
      for (const cmd of incomingCmds) {
        if (cmd?.id && !seenCmdsRef.current.has(cmd.id)) {
          seenCmdsRef.current.add(cmd.id);
          cmdsChanged = true;
          executeRemoteCommand(cmd);
        }
      }
      if (cmdsChanged) saveSeenSet('async_seen_cmds', seenCmdsRef.current);

      const msgs = Array.isArray(res.messages) ? res.messages : [];
      setChatMessages(msgs);
      const ownerMsgsCount = msgs.filter(m => m.sender === 'owner').length;
      if (ownerMsgsCount > lastOwnerMsgCountRef.current) {
        const diff = ownerMsgsCount - lastOwnerMsgCountRef.current;
        lastOwnerMsgCountRef.current = ownerMsgsCount;
        if (!chatOpenRef.current) {
          setUnreadCount(u => u + diff);
        }
        setChatOpen(true);
      }

      if (getAdminToken() && Array.isArray(res.adminChatAlerts)) {
        processAdminAlerts(res.adminChatAlerts);
      }
    } catch {}
  }, [view, visitorName, queuePopup, executeRemoteCommand, processAdminAlerts, applyVisitorLock]);

  useEffect(() => {
    sendHeartbeat();
    const id = setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        sendHeartbeat();
      }
    }, 2500);

    const markOffline = () => {
      try {
        const blob = new Blob([JSON.stringify({ clientId: clientIdRef.current })], { type: 'application/json' });
        if (navigator.sendBeacon) {
          navigator.sendBeacon(apiUrl('/api/live/offline'), blob);
        } else {
          fetch(apiUrl('/api/live/offline'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ clientId: clientIdRef.current }),
            keepalive: true
          }).catch(() => {});
        }
      } catch {}
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') markOffline();
      else sendHeartbeat();
    };

    window.addEventListener('pagehide', markOffline);
    window.addEventListener('beforeunload', markOffline);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(id);
      window.removeEventListener('pagehide', markOffline);
      window.removeEventListener('beforeunload', markOffline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [sendHeartbeat]);

  useEffect(() => {
    if (chatOpen && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, chatOpen]);

  useEffect(() => {
    if (adminDockOpen && adminScrollRef.current) {
      adminScrollRef.current.scrollTop = adminScrollRef.current.scrollHeight;
    }
  }, [adminDockMsgs, adminDockOpen, adminDockCid]);

  const handleSaveName = (e) => {
    e.preventDefault();
    const clean = nameInput.trim().replace(/\s+/g, ' ').slice(0, 40);
    if (clean.length < 2) {
      setNameError('Please enter your real name (at least 2 characters).');
      return;
    }
    try { localStorage.setItem('async_visitor_name', clean); } catch {}
    setVisitorName(clean);
    setNameError('');
    sendHeartbeat(clean);
  };

  const handleAdminUnlock = async (e) => {
    e.preventDefault();
    const pass = passcodeInput.trim();
    if (!pass || unlockBusy) return;
    setUnlockBusy(true);
    setUnlockError('');
    try {
      const res = await api('/api/live/admin/login', {
        method: 'POST',
        body: { passcode: pass }
      });
      if (res?.token) {
        setAdminToken(res.token);
        setAdminUnlocked(true);
        setUnlockModalOpen(false);
        setPasscodeInput('');
        navigate('admin');
        showToast('Admin Panel unlocked');
      }
    } catch (err) {
      setUnlockError(err.message || 'Invalid passcode');
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleAttachFile = async (file, setter) => {
    if (!file) return;
    try {
      const dataUrl = await compressChatImage(file);
      setter(dataUrl);
    } catch (err) {
      showToast(err.message || 'Could not attach image');
    }
  };

  const handlePasteImg = (e, setter) => {
    const items = e.clipboardData?.items || [];
    for (const item of items) {
      if (item.type && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) handleAttachFile(f, setter);
        break;
      }
    }
  };

  const handleVisitorReply = async (e) => {
    e.preventDefault();
    const text = replyText.trim();
    if ((!text && !pendingImg) || sendingReply) return;
    setSendingReply(true);
    try {
      const res = await api('/api/live/chat/reply', {
        method: 'POST',
        body: { clientId: clientIdRef.current, body: text, imageUrl: pendingImg, replyToId: visitorReplyTo?.id }
      });
      if (res?.message) {
        setChatMessages(prev => [...prev, res.message]);
        setReplyText('');
        setVisitorReplyTo(null);
        setPendingImg('');
      }
    } catch (err) {
      showToast(err.message || 'Failed to send reply');
    } finally {
      setSendingReply(false);
    }
  };

  const handleAdminDockSend = async (textOverride, imgOverride) => {
    const text = String(textOverride !== undefined ? textOverride : adminDockReply).trim();
    const img = imgOverride !== undefined ? imgOverride : adminDockImg;
    if ((!text && !img) || !adminDockCid || adminSending) return;
    setAdminSending(true);
    try {
      const res = await api(`/api/live/owner/chat/${encodeURIComponent(adminDockCid)}`, {
        method: 'POST',
        body: { body: text, imageUrl: img, replyToId: adminDockReplyTo?.id }
      });
      if (res?.message) {
        setAdminDockMsgs(prev => [...prev, res.message]);
        setAdminUnlockBanner('');
        setAdminDockReplyTo(null);
        if (textOverride === undefined) setAdminDockReply('');
        if (imgOverride === undefined) setAdminDockImg('');
      }
    } catch (err) {
      showToast(err.message || 'Failed to send reply');
    } finally {
      setAdminSending(false);
    }
  };

  const handleVisitorEdit = async (id, body) => {
    const res = await api(`/api/live/chat/message/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { clientId: clientIdRef.current, body }
    });
    if (res?.message) setChatMessages(prev => prev.map(m => (m.id === id ? res.message : m)));
  };

  const handleVisitorDelete = async (id) => {
    await api(`/api/live/chat/message/${encodeURIComponent(id)}?clientId=${encodeURIComponent(clientIdRef.current)}`, {
      method: 'DELETE'
    });
    setChatMessages(prev => prev.filter(m => m.id !== id));
  };

  const handleVisitorReact = async (id, emoji) => {
    const res = await api(`/api/live/chat/message/${encodeURIComponent(id)}/react`, {
      method: 'POST',
      body: { clientId: clientIdRef.current, emoji }
    });
    if (res?.message) setChatMessages(prev => prev.map(m => (m.id === id ? res.message : m)));
  };

  const handleAdminDockEdit = async (id, body) => {
    if (!adminDockCid) return;
    const res = await api(`/api/live/owner/chat/${encodeURIComponent(adminDockCid)}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { body }
    });
    if (res?.message) setAdminDockMsgs(prev => prev.map(m => (m.id === id ? res.message : m)));
  };

  const handleAdminDockDelete = async (id) => {
    if (!adminDockCid) return;
    await api(`/api/live/owner/chat/${encodeURIComponent(adminDockCid)}/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    setAdminDockMsgs(prev => prev.filter(m => m.id !== id));
  };

  const handleAdminDockReact = async (id, emoji) => {
    if (!adminDockCid) return;
    const res = await api(`/api/live/owner/chat/${encodeURIComponent(adminDockCid)}/${encodeURIComponent(id)}/react`, {
      method: 'POST',
      body: { emoji }
    });
    if (res?.message) setAdminDockMsgs(prev => prev.map(m => (m.id === id ? res.message : m)));
  };

  const handleMinigameWin = () => {
    try { localStorage.setItem('async_owner_chat_unlocked', '1'); } catch {}
    setChatUnlocked(true);
    setMinigameOpen(false);
    setUnreadCount(0);
    setChatOpen(true);
    api('/api/live/chat/unlock', {
      method: 'POST',
      body: { clientId: clientIdRef.current }
    }).catch(() => {});
  };

  const activeAnn = annQueue[0] || null;
  const banner = siteConfig?.banner;
  const bannerTone = banner?.tone || 'ice';
  const maintenance = siteConfig?.maintenance;
  const activeAlert = adminAlerts.find(a => a.clientId === adminDockCid) || adminAlerts[0] || null;

  const isLockedForVisitor = !adminUnlocked && Boolean(visitorName) && (Boolean(maintenance?.active) || Boolean(visitorLock.locked));
  const showLockOverlay = isLockedForVisitor || Boolean(previewLock.active);

  useEffect(() => {
    document.body.style.overflow = showLockOverlay ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [showLockOverlay]);

  const lockTitle = previewLock.active || maintenance?.active ? 'Site Locked' : 'Session Locked';
  const lockBody = previewLock.active
    ? (previewLock.message || 'Async is undergoing maintenance.')
    : visitorLock.locked
      ? (visitorLock.message || 'Your session has been locked by Async Admin.')
      : (maintenance?.message || 'Async is currently locked by the admin.');

  return (
    <>
      {partyMode && <div className="live-party-glow" aria-hidden="true" />}

      {/* One-Time Real Name Entry Gate */}
      {!visitorName && (
        <div className="name-gate-overlay" role="dialog" aria-modal="true" aria-label="Enter your name">
          <form className="name-gate-card" onSubmit={handleSaveName}>
            <div className="name-gate-card__logo">
              <Cloud size={26} strokeWidth={2} />
            </div>
            <h2 className="name-gate-card__title">Welcome to Async</h2>
            <p className="name-gate-card__sub">
              Please use your real name to continue. You only need to enter it once on this device.
            </p>
            <input
              type="text"
              className="input"
              placeholder="Your real name (e.g. Tom Holland)"
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (nameError) setNameError('');
              }}
              maxLength={40}
              autoFocus
            />
            {nameError && <div className="name-gate-card__err">{nameError}</div>}
            <button type="submit" className="btn btn--primary btn--full" style={{ marginTop: 14, height: 42 }}>
              Continue
            </button>
          </form>
        </div>
      )}

      {/* Secret Admin Passcode Modal */}
      {unlockModalOpen && (
        <div className="ann-window-backdrop ann-window-backdrop--top" onClick={() => setUnlockModalOpen(false)}>
          <form className="ann-window" onClick={(e) => e.stopPropagation()} onSubmit={handleAdminUnlock}>
            <button
              type="button"
              className="ann-window__close"
              aria-label="Close"
              onClick={() => setUnlockModalOpen(false)}
            >
              <X size={15} />
            </button>
            <div className="ann-window__icon">
              <Shield size={20} />
            </div>
            <h3 className="ann-window__title">Admin Panel Access</h3>
            <p className="ann-window__msg" style={{ marginBottom: 16 }}>
              Enter your owner passcode to unlock the Admin Panel on this browser.
            </p>
            <input
              type="password"
              className="input"
              placeholder="Owner passcode..."
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              autoFocus
            />
            {unlockError && <div className="name-gate-card__err">{unlockError}</div>}
            <button type="submit" className="btn btn--primary btn--full" style={{ marginTop: 14, height: 42 }} disabled={unlockBusy}>
              {unlockBusy ? 'Verifying...' : 'Unlock Admin Panel'}
            </button>
          </form>
        </div>
      )}

      {/* Minigame Gate for "Chat with Owner" */}
      {minigameOpen && (
        <OwnerChatMinigame
          onClose={() => setMinigameOpen(false)}
          onWin={handleMinigameWin}
        />
      )}

      {/* Clean Solid Centered Announcement Window (Title + Medium Text + X Only) */}
      {activeAnn && visitorName && !showLockOverlay && (
        <div className="ann-window-backdrop" role="dialog" aria-modal="true" aria-label={activeAnn.title}>
          <div className="ann-window ann-window--clean">
            <button
              type="button"
              className="ann-window__close"
              aria-label="Close announcement"
              onClick={() => setAnnQueue(prev => prev.slice(1))}
            >
              <X size={15} />
            </button>
            <h3 className="ann-window__title">{activeAnn.title}</h3>
            <p className="ann-window__msg ann-window__msg--clean">{activeAnn.message}</p>
          </div>
        </div>
      )}

      {/* Live Global Top Banner */}
      {banner?.active && banner?.text && (
        <div className={`live-site-banner live-site-banner--${bannerTone}`} role="status">
          <Megaphone size={16} style={{ flexShrink: 0 }} />
          <span>{banner.text}</span>
        </div>
      )}

      {/* Maintenance / Per-Visitor Lock Screen */}
      {showLockOverlay && (
        <div className="live-lock-overlay" role="dialog" aria-modal="true" aria-label={lockTitle}>
          <div className="live-lock-card">
            <div className="live-lock-card__icon">
              <Lock size={26} />
            </div>
            <h2 style={{ margin: '0 0 8px', fontSize: 22, letterSpacing: '-0.02em' }}>{lockTitle}</h2>
            <p style={{ margin: '0 0 18px', color: 'var(--ink2)', fontSize: 14, lineHeight: 1.5 }}>
              {lockBody}
            </p>
            <div className="live-lock-status">
              <span className="live-lock-status__dot" />
              <span>Waiting for admin to unlock...</span>
            </div>
            {previewLock.active && (
              <button
                type="button"
                className="btn btn--sm"
                style={{ marginTop: 16 }}
                onClick={() => setPreviewLock({ active: false, message: '' })}
              >
                Exit Preview
              </button>
            )}
          </div>
        </div>
      )}

      {/* Owner Instant Quick-Chat Popup (pops automatically on ANY page when a user unlocks/replies) */}
      {adminUnlocked && adminDockOpen && activeAlert && (
        <div
          className="live-chat-pop"
          role="dialog"
          aria-label="Owner Live Chat Inbox"
          style={{
            left: `${adminDockGeom.x}px`,
            top: `${adminDockGeom.y}px`,
            width: `${adminDockGeom.w}px`,
            height: `${adminDockGeom.h}px`
          }}
        >
          <div className="live-chat-pop__head" onPointerDown={(e) => beginWindowDrag(e, adminDockGeom, setAdminDockGeom)} title="Drag to move">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span className="owner-visitor-dot" style={activeAlert.isOnline ? undefined : { background: '#64748b', boxShadow: 'none' }} />
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {activeAlert.label}
              </span>
              <span className="owner-visitor-tag">{activeAlert.page}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="live-chat-pop__close"
                title="Open full Admin Panel"
                aria-label="Open full Admin Panel"
                onClick={() => navigate('admin')}
              >
                <ExternalLink size={12} />
              </button>
              <button
                type="button"
                className="live-chat-pop__close"
                aria-label="Minimize inbox"
                title="Minimize to top bar"
                onClick={() => setAdminDockOpen(false)}
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {adminAlerts.length > 1 && (
            <div className="owner-dock-tabs">
              {adminAlerts.slice(0, 5).map(a => (
                <button
                  key={a.clientId}
                  type="button"
                  className={`owner-dock-tab${a.clientId === activeAlert.clientId ? ' on' : ''}`}
                  onClick={() => {
                    setAdminDockCid(a.clientId);
                    setAdminUnlockBanner('');
                  }}
                >
                  <span className="owner-visitor-dot" style={{ width: 6, height: 6, ...(a.isOnline ? {} : { background: '#64748b', boxShadow: 'none' }) }} />
                  <span>{a.label}</span>
                </button>
              ))}
            </div>
          )}

          {adminUnlockBanner && (
            <div className="owner-dock-notice">
              {adminUnlockBanner}
            </div>
          )}

          <div className="live-chat-pop__msgs" ref={adminScrollRef}>
            <ChatMessageList
              messages={adminDockMsgs}
              selfCheck={(m) => m.sender === 'owner'}
              canEdit={(m) => m.sender === 'owner'}
              canDelete={() => true}
              actorKey="owner"
              emptyText={`${activeAlert.label} just unlocked chat — say hi!`}
              onEdit={handleAdminDockEdit}
              onDelete={handleAdminDockDelete}
              onReact={handleAdminDockReact}
              onReply={setAdminDockReplyTo}
            />
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {ADMIN_QUICK_REPLIES.map(q => (
              <button key={q} type="button" className="pill-btn" style={{ height: 22, fontSize: 11 }} onClick={() => handleAdminDockSend(q, '')}>
                {q}
              </button>
            ))}
          </div>

          {adminDockImg && (
            <div className="live-chat-preview">
              <img src={adminDockImg} alt="Pending attachment" />
              <button type="button" onClick={() => setAdminDockImg('')} aria-label="Remove image">
                <X size={12} />
              </button>
            </div>
          )}

          <ChatReplyPreview message={adminDockReplyTo} onCancel={() => setAdminDockReplyTo(null)} />
          <form className="live-chat-pop__form" onSubmit={(e) => { e.preventDefault(); handleAdminDockSend(); }}>
            <input
              ref={adminImgInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                if (e.target.files?.[0]) handleAttachFile(e.target.files[0], setAdminDockImg);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="live-chat-pop__attach"
              title="Attach image"
              aria-label="Attach image"
              onClick={() => adminImgInputRef.current?.click()}
            >
              <ImageIcon size={15} />
            </button>
            <input
              type="text"
              className="live-chat-pop__input"
              placeholder={`Reply to ${activeAlert.label}...`}
              value={adminDockReply}
              onChange={(e) => setAdminDockReply(e.target.value)}
              onPaste={(e) => handlePasteImg(e, setAdminDockImg)}
            />
            <button type="submit" className="live-chat-pop__send" disabled={adminSending || (!adminDockReply.trim() && !adminDockImg)}>
              Send
            </button>
          </form>

          <div
            className="live-chat-pop__resize"
            onPointerDown={(e) => beginWindowResize(e, adminDockGeom, setAdminDockGeom)}
            title="Drag to resize"
            aria-label="Resize inbox window"
          />
        </div>
      )}

      {/* Draggable & Resizable Visitor Chat Window ("Chat with Async") */}
      {chatOpen && (
        <div
          className="live-chat-pop"
          role="dialog"
          aria-label="Chat with Async"
          style={{
            left: `${chatGeom.x}px`,
            top: `${chatGeom.y}px`,
            width: `${chatGeom.w}px`,
            height: `${chatGeom.h}px`
          }}
        >
          <div className="live-chat-pop__head" onPointerDown={(e) => beginWindowDrag(e, chatGeom, setChatGeom)} title="Drag to move">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>Chat with Async</span>
              <span className={`chat-status-pill${ownerOnline ? ' on' : ''}`}>
                <i />
                <span>{ownerOnline ? 'Owner Online' : 'Offline'}</span>
              </span>
            </div>
            <button
              type="button"
              className="live-chat-pop__close"
              aria-label="Minimize chat to top bar"
              title="Minimize to top bar"
              onClick={() => setChatOpen(false)}
            >
              <X size={14} />
            </button>
          </div>

          <div className="live-chat-pop__msgs" ref={chatScrollRef}>
            <ChatMessageList
              messages={chatMessages}
              selfCheck={(m) => m.sender === 'visitor'}
              canEdit={(m) => m.sender === 'visitor'}
              canDelete={(m) => m.sender === 'visitor'}
              actorKey={clientIdRef.current}
              emptyText={ownerOnline ? 'Chat unlocked — the owner was notified! Say hi below.' : 'Chat unlocked! Leave a message below.'}
              onEdit={handleVisitorEdit}
              onDelete={handleVisitorDelete}
              onReact={handleVisitorReact}
              onReply={setVisitorReplyTo}
            />
          </div>

          <ChatReplyPreview message={visitorReplyTo} onCancel={() => setVisitorReplyTo(null)} />
          {pendingImg && (
            <div className="live-chat-preview">
              <img src={pendingImg} alt="Pending attachment" />
              <button type="button" onClick={() => setPendingImg('')} aria-label="Remove image">
                <X size={12} />
              </button>
            </div>
          )}

          <form className="live-chat-pop__form" onSubmit={handleVisitorReply}>
            <input
              ref={imgInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                if (e.target.files?.[0]) handleAttachFile(e.target.files[0], setPendingImg);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="live-chat-pop__attach"
              title="Send image"
              aria-label="Send image"
              onClick={() => imgInputRef.current?.click()}
            >
              <ImageIcon size={15} />
            </button>
            <input
              type="text"
              className="live-chat-pop__input"
              placeholder="Reply or paste image..."
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              onPaste={(e) => handlePasteImg(e, setPendingImg)}
            />
            <button type="submit" className="live-chat-pop__send" disabled={sendingReply || (!replyText.trim() && !pendingImg)}>
              Send
            </button>
          </form>

          <div
            className="live-chat-pop__resize"
            onPointerDown={(e) => beginWindowResize(e, chatGeom, setChatGeom)}
            title="Drag to resize"
            aria-label="Resize chat window"
          />
        </div>
      )}
    </>
  );
}
