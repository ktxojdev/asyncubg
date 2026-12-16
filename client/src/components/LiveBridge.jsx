import { useCallback, useEffect, useRef, useState } from 'react';
import { Lock, Megaphone, X } from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';

export function isOwnerUser(user) {
  if (!user) return false;
  const uname = String(user.username || '').toLowerCase();
  return user.role === 'owner' || uname === 'ktxoj' || uname === 'ktxojdev';
}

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
  const { view, navigate, pushNotification, showToast } = useApp();
  const { user } = useAuth();
  const owner = isOwnerUser(user);

  const clientIdRef = useRef(getClientId());
  const seenAnnsRef = useRef(getSeenSet('async_seen_anns'));
  const seenCmdsRef = useRef(getSeenSet('async_seen_cmds'));
  const lastOwnerMsgCountRef = useRef(0);
  const chatScrollRef = useRef(null);

  const [chatMessages, setChatMessages] = useState([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [siteConfig, setSiteConfig] = useState({});
  const [kickedMsg, setKickedMsg] = useState('');

  // Ctrl+Shift+O shortcut for owner
  useEffect(() => {
    if (!owner) return undefined;
    const onKey = (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        navigate(view === 'owner' ? 'home' : 'owner');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [owner, view, navigate]);

  const executeRemoteCommand = useCallback((cmd) => {
    if (!cmd?.action) return;
    const p = cmd.payload || {};
    switch (cmd.action) {
      case 'confetti':
        fireConfettiBurst();
        break;
      case 'shake':
        document.body.classList.add('async-shake');
        setTimeout(() => document.body.classList.remove('async-shake'), 800);
        break;
      case 'toast':
        pushNotification(p.title || 'Async', p.message || '', 'brand');
        break;
      case 'navigate':
        if (p.page) navigate(p.page);
        break;
      case 'open_url':
        if (p.url && /^https?:\/\//i.test(p.url)) window.open(p.url, '_blank', 'noopener');
        break;
      case 'reload':
        if (!owner) window.location.reload();
        break;
      case 'kick':
        if (!owner) setKickedMsg(p.message || 'Session paused by Async owner.');
        break;
      default:
        break;
    }
  }, [owner, navigate, pushNotification]);

  const sendHeartbeat = useCallback(async () => {
    try {
      const res = await api('/api/live/heartbeat', {
        method: 'POST',
        body: JSON.stringify({
          clientId: clientIdRef.current,
          page: view || 'home',
          viewport: `${window.innerWidth}x${window.innerHeight}`
        })
      });
      if (!res?.ok) return;

      if (res.siteConfig) setSiteConfig(res.siteConfig);

      // Process unseen announcements
      const incomingAnns = Array.isArray(res.announcements) ? res.announcements : [];
      let annsChanged = false;
      for (const ann of incomingAnns) {
        if (ann?.id && !seenAnnsRef.current.has(ann.id)) {
          seenAnnsRef.current.add(ann.id);
          annsChanged = true;
          pushNotification(ann.title || 'Async', ann.message || '', 'brand');
        }
      }
      if (annsChanged) saveSeenSet('async_seen_anns', seenAnnsRef.current);

      // Process unseen remote commands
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

      // Process 1-on-1 chat messages
      const msgs = Array.isArray(res.messages) ? res.messages : [];
      setChatMessages(msgs);
      const ownerMsgsCount = msgs.filter(m => m.sender === 'owner').length;
      if (ownerMsgsCount > lastOwnerMsgCountRef.current) {
        lastOwnerMsgCountRef.current = ownerMsgsCount;
        setChatOpen(true);
      }
    } catch {}
  }, [view, pushNotification, executeRemoteCommand]);

  useEffect(() => {
    sendHeartbeat();
    const id = setInterval(sendHeartbeat, 4500);
    return () => clearInterval(id);
  }, [sendHeartbeat]);

  useEffect(() => {
    if (chatOpen && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, chatOpen]);

  const handleVisitorReply = async (e) => {
    e.preventDefault();
    const text = replyText.trim();
    if (!text || sendingReply) return;
    setSendingReply(true);
    try {
      const res = await api('/api/live/chat/reply', {
        method: 'POST',
        body: JSON.stringify({ clientId: clientIdRef.current, body: text })
      });
      if (res?.message) {
        setChatMessages(prev => [...prev, res.message]);
        setReplyText('');
      }
    } catch {
      showToast('Failed to send reply');
    } finally {
      setSendingReply(false);
    }
  };

  const banner = siteConfig?.banner;
  const maintenance = siteConfig?.maintenance;

  return (
    <>
      {/* Live Global Banner */}
      {banner?.active && banner?.text && (
        <div className="live-site-banner" role="status">
          <Megaphone size={14} />
          <span>{banner.text}</span>
        </div>
      )}

      {/* Maintenance / Kick Lock Screen (non-owners only) */}
      {!owner && (maintenance?.active || kickedMsg) && (
        <div className="live-lock-overlay">
          <div className="live-lock-card">
            <Lock size={28} style={{ marginBottom: 10, color: '#7dc3ff' }} />
            <h2 style={{ margin: '0 0 8px' }}>Async</h2>
            <p style={{ margin: 0, color: 'var(--text-2)' }}>
              {kickedMsg || maintenance?.message || 'Async is currently locked by the owner.'}
            </p>
          </div>
        </div>
      )}

      {/* Visitor Floating Chat Popup ("Chat with Async") */}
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
                {m.body}
              </div>
            ))}
          </div>

          <form className="live-chat-pop__form" onSubmit={handleVisitorReply}>
            <input
              type="text"
              className="live-chat-pop__input"
              placeholder="Reply"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
            />
            <button type="submit" className="live-chat-pop__send" disabled={sendingReply || !replyText.trim()}>
              Send
            </button>
          </form>
        </div>
      )}
    </>
  );
}
