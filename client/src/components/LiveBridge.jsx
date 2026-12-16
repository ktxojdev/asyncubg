import { useCallback, useEffect, useRef, useState } from 'react';
import { Cloud, Image as ImageIcon, Lock, Megaphone, Shield, Sparkles, X } from 'lucide-react';
import { api, getAdminToken, setAdminToken } from '../lib/api';
import { compressChatImage } from '../lib/chatImage';
import { useApp } from '../context/AppContext';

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

export default function LiveBridge() {
  const { view, navigate, showToast } = useApp();

  const clientIdRef = useRef(getClientId());
  const seenAnnsRef = useRef(getSeenSet('async_seen_anns'));
  const seenCmdsRef = useRef(getSeenSet('async_seen_cmds'));
  const lastOwnerMsgCountRef = useRef(0);
  const chatScrollRef = useRef(null);
  const imgInputRef = useRef(null);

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

  // 2-way visitor chat
  const [chatMessages, setChatMessages] = useState([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [pendingImg, setPendingImg] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const [siteConfig, setSiteConfig] = useState({});
  const [kickedMsg, setKickedMsg] = useState('');
  const [partyMode, setPartyMode] = useState(false);

  // Verify existing admin token on mount + listen for admin state updates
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
    const onState = () => setAdminUnlocked(Boolean(getAdminToken()));
    window.addEventListener('async-admin-state', onState);
    return () => window.removeEventListener('async-admin-state', onState);
  }, [verifyExistingAdmin]);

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
    window.addEventListener('async-open-admin-unlock', openOrUnlock);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('async-open-admin-unlock', openOrUnlock);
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
        if (!adminUnlocked) setKickedMsg(p.message || 'Session paused by Async Admin.');
        break;
      case 'unkick':
        setKickedMsg('');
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
  }, [adminUnlocked, navigate, queuePopup]);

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

      if (res.siteConfig) setSiteConfig(res.siteConfig);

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
        lastOwnerMsgCountRef.current = ownerMsgsCount;
        setChatOpen(true);
      }
    } catch {}
  }, [view, visitorName, queuePopup, executeRemoteCommand]);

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
          navigator.sendBeacon('/api/live/offline', blob);
        } else {
          fetch('/api/live/offline', {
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

  const handleAttachFile = async (file) => {
    if (!file) return;
    try {
      const dataUrl = await compressChatImage(file);
      setPendingImg(dataUrl);
    } catch (err) {
      showToast(err.message || 'Could not attach image');
    }
  };

  const handleVisitorPaste = (e) => {
    const items = e.clipboardData?.items || [];
    for (const item of items) {
      if (item.type && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) handleAttachFile(f);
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
        body: { clientId: clientIdRef.current, body: text, imageUrl: pendingImg }
      });
      if (res?.message) {
        setChatMessages(prev => [...prev, res.message]);
        setReplyText('');
        setPendingImg('');
      }
    } catch (err) {
      showToast(err.message || 'Failed to send reply');
    } finally {
      setSendingReply(false);
    }
  };

  const activeAnn = annQueue[0] || null;
  const banner = siteConfig?.banner;
  const bannerTone = banner?.tone || 'ice';
  const maintenance = siteConfig?.maintenance;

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

      {/* Secret Admin Passcode Modal (only shown when triggered with Ctrl+Shift+A or 5-click logo) */}
      {unlockModalOpen && (
        <div className="ann-window-backdrop" onClick={() => setUnlockModalOpen(false)}>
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

      {/* Solid Centered Announcement Window (with X dismiss) */}
      {activeAnn && visitorName && (
        <div className="ann-window-backdrop" role="dialog" aria-modal="true" aria-label={activeAnn.title}>
          <div className="ann-window">
            <button
              type="button"
              className="ann-window__close"
              aria-label="Dismiss announcement"
              onClick={() => setAnnQueue(prev => prev.slice(1))}
            >
              <X size={15} />
            </button>
            <div className="ann-window__icon">
              <Sparkles size={20} />
            </div>
            <h3 className="ann-window__title">{activeAnn.title}</h3>
            <p className="ann-window__msg">{activeAnn.message}</p>
            <button
              type="button"
              className="btn btn--primary"
              style={{ minWidth: 140 }}
              onClick={() => setAnnQueue(prev => prev.slice(1))}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Live Global Banner */}
      {banner?.active && banner?.text && (
        <div className={`live-site-banner live-site-banner--${bannerTone}`} role="status">
          <Megaphone size={14} />
          <span>{banner.text}</span>
        </div>
      )}

      {/* Maintenance / Kick Lock Screen (non-admins only) */}
      {!adminUnlocked && (maintenance?.active || kickedMsg) && (
        <div className="live-lock-overlay">
          <div className="live-lock-card">
            <Lock size={28} style={{ marginBottom: 10, color: 'var(--brand)' }} />
            <h2 style={{ margin: '0 0 8px' }}>Async</h2>
            <p style={{ margin: 0, color: 'var(--ink2)' }}>
              {kickedMsg || maintenance?.message || 'Async is currently locked by the admin.'}
            </p>
          </div>
        </div>
      )}

      {/* Solid Bottom-Right 1-on-1 Chat Popup ("Chat with Async") */}
      {chatOpen && (
        <div className="live-chat-pop" role="dialog" aria-label="Chat with Async">
          <div className="live-chat-pop__head">
            <span>Chat with Async</span>
            <button
              type="button"
              className="live-chat-pop__close"
              aria-label="Close chat"
              onClick={() => setChatOpen(false)}
            >
              <X size={14} />
            </button>
          </div>

          <div className="live-chat-pop__msgs" ref={chatScrollRef}>
            {chatMessages.map(m => (
              <div
                key={m.id}
                className={`live-chat-bubble ${m.sender === 'visitor' ? 'live-chat-bubble--visitor' : 'live-chat-bubble--owner'}`}
              >
                {m.imageUrl && (
                  <a href={m.imageUrl} target="_blank" rel="noopener noreferrer" className="live-chat-img-link">
                    <img src={m.imageUrl} alt="attachment" className="live-chat-img" />
                  </a>
                )}
                {m.body && <div>{m.body}</div>}
              </div>
            ))}
          </div>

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
                if (e.target.files?.[0]) handleAttachFile(e.target.files[0]);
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
              onPaste={handleVisitorPaste}
            />
            <button type="submit" className="live-chat-pop__send" disabled={sendingReply || (!replyText.trim() && !pendingImg)}>
              Send
            </button>
          </form>
        </div>
      )}
    </>
  );
}
