import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check, MessageSquare, Megaphone, Pencil, Radio, Send, Users, X
} from 'lucide-react';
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

function getSeenAnnouncements() {
  try {
    const raw = localStorage.getItem('async_seen_anns');
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveSeenAnnouncements(set) {
  try {
    localStorage.setItem('async_seen_anns', JSON.stringify(Array.from(set).slice(-60)));
  } catch {}
}

function formatDuration(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem ? `${m}m ${rem}s` : `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export default function LiveBridge() {
  const { view, pushNotification, showToast } = useApp();
  const { user } = useAuth();
  const owner = isOwnerUser(user);

  const clientIdRef = useRef(getClientId());
  const seenAnnsRef = useRef(getSeenAnnouncements());
  const lastOwnerMsgCountRef = useRef(0);
  const chatScrollRef = useRef(null);
  const ownerChatScrollRef = useRef(null);

  const [chatMessages, setChatMessages] = useState([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  // Owner Control Panel state
  const [panelOpen, setPanelOpen] = useState(false);
  const [visitors, setVisitors] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [annTitle, setAnnTitle] = useState('Async');
  const [annMsg, setAnnMsg] = useState('');
  const [postingAnn, setPostingAnn] = useState(false);

  const [editingCid, setEditingCid] = useState('');
  const [editingLabel, setEditingLabel] = useState('');

  const [activeChatCid, setActiveChatCid] = useState('');
  const [ownerChatMsgs, setOwnerChatMsgs] = useState([]);
  const [ownerReply, setOwnerReply] = useState('');
  const [sendingOwnerMsg, setSendingOwnerMsg] = useState(false);

  // Listen for Header button & Ctrl+Shift+O shortcut (owner-only)
  useEffect(() => {
    if (!owner) {
      setPanelOpen(false);
      return undefined;
    }
    const onOpen = () => setPanelOpen(true);
    const onKey = (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        setPanelOpen(prev => !prev);
      }
    };
    window.addEventListener('async-open-owner-panel', onOpen);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('async-open-owner-panel', onOpen);
      window.removeEventListener('keydown', onKey);
    };
  }, [owner]);

  // Visitor heartbeat (every 5s + on view change)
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

      const incomingAnns = Array.isArray(res.announcements) ? res.announcements : [];
      let changed = false;
      for (const ann of incomingAnns) {
        if (ann?.id && !seenAnnsRef.current.has(ann.id)) {
          seenAnnsRef.current.add(ann.id);
          changed = true;
          pushNotification(ann.title || 'Async', ann.message || '', 'brand');
        }
      }
      if (changed) saveSeenAnnouncements(seenAnnsRef.current);

      const msgs = Array.isArray(res.messages) ? res.messages : [];
      setChatMessages(msgs);
      const ownerMsgsCount = msgs.filter(m => m.sender === 'owner').length;
      if (ownerMsgsCount > lastOwnerMsgCountRef.current) {
        lastOwnerMsgCountRef.current = ownerMsgsCount;
        setChatOpen(true);
      }
    } catch {}
  }, [view, pushNotification]);

  useEffect(() => {
    sendHeartbeat();
    const id = setInterval(sendHeartbeat, 5000);
    return () => clearInterval(id);
  }, [sendHeartbeat]);

  useEffect(() => {
    if (chatOpen && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, chatOpen]);

  // Owner panel polling
  const loadOwnerState = useCallback(async () => {
    if (!owner || !panelOpen) return;
    try {
      const res = await api('/api/live/owner/state');
      if (res?.ok) {
        setVisitors(Array.isArray(res.visitors) ? res.visitors : []);
        setAnnouncements(Array.isArray(res.announcements) ? res.announcements : []);
      }
    } catch {}
  }, [owner, panelOpen]);

  const loadOwnerChat = useCallback(async (cid) => {
    if (!owner || !panelOpen || !cid) return;
    try {
      const res = await api(`/api/live/owner/chat/${encodeURIComponent(cid)}`);
      if (res?.ok) {
        setOwnerChatMsgs(Array.isArray(res.messages) ? res.messages : []);
      }
    } catch {}
  }, [owner, panelOpen]);

  useEffect(() => {
    if (!owner || !panelOpen) return undefined;
    loadOwnerState();
    if (activeChatCid) loadOwnerChat(activeChatCid);
    const id = setInterval(() => {
      loadOwnerState();
      if (activeChatCid) loadOwnerChat(activeChatCid);
    }, 4000);
    return () => clearInterval(id);
  }, [owner, panelOpen, activeChatCid, loadOwnerState, loadOwnerChat]);

  useEffect(() => {
    if (ownerChatScrollRef.current) {
      ownerChatScrollRef.current.scrollTop = ownerChatScrollRef.current.scrollHeight;
    }
  }, [ownerChatMsgs, activeChatCid]);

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

  const handlePostAnnouncement = async (e) => {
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
        showToast('Announcement sent to all online users');
        loadOwnerState();
        sendHeartbeat();
      }
    } catch (err) {
      showToast('Announcement failed', err.message);
    } finally {
      setPostingAnn(false);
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
      loadOwnerState();
    } catch {
      showToast('Failed to rename visitor');
    }
  };

  const handleSendOwnerChat = async (e) => {
    e.preventDefault();
    const text = ownerReply.trim();
    if (!text || !activeChatCid || sendingOwnerMsg) return;
    setSendingOwnerMsg(true);
    try {
      const res = await api(`/api/live/owner/chat/${encodeURIComponent(activeChatCid)}`, {
        method: 'POST',
        body: JSON.stringify({ body: text })
      });
      if (res?.message) {
        setOwnerChatMsgs(prev => [...prev, res.message]);
        setOwnerReply('');
        loadOwnerState();
      }
    } catch {
      showToast('Failed to send message');
    } finally {
      setSendingOwnerMsg(false);
    }
  };

  const activeVisitor = visitors.find(v => v.clientId === activeChatCid);

  return (
    <>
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

      {/* Owner-only Live Control Panel */}
      {owner && panelOpen && (
        <div className="modal-bg open" onClick={(e) => e.target === e.currentTarget && setPanelOpen(false)}>
          <div className="modal owner-live-modal" onClick={(e) => e.stopPropagation()}>
            <div className="owner-live__head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="owner-live__badge"><Radio size={14} /></span>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16 }}>Async Live Control Panel</h3>
                  <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                    {visitors.length} {visitors.length === 1 ? 'person' : 'people'} online right now
                  </div>
                </div>
              </div>
              <button type="button" className="pill-btn pill-btn--icon" onClick={() => setPanelOpen(false)} aria-label="Close">
                <X size={15} />
              </button>
            </div>

            {/* Broadcast Announcement */}
            <form className="owner-live__announce" onSubmit={handlePostAnnouncement}>
              <div className="owner-live__section-title">
                <Megaphone size={14} /> Global Announcement
              </div>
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
                  placeholder="Broadcast a popup message to everyone on Async..."
                  value={annMsg}
                  onChange={(e) => setAnnMsg(e.target.value)}
                />
                <button type="submit" className="btn-prim" disabled={postingAnn || !annMsg.trim()}>
                  <Send size={14} />
                  <span>{postingAnn ? 'Sending...' : 'Broadcast'}</span>
                </button>
              </div>
            </form>

            {/* Visitors + 1-on-1 Chat Split */}
            <div className="owner-live__body">
              <div className="owner-live__visitors">
                <div className="owner-live__section-title">
                  <Users size={14} /> Online Visitors ({visitors.length})
                </div>
                {visitors.length === 0 ? (
                  <div className="owner-live__empty">No active visitors detected in the last 90s.</div>
                ) : (
                  <div className="owner-live__list">
                    {visitors.map(v => {
                      const isEditing = editingCid === v.clientId;
                      const isSelected = activeChatCid === v.clientId;
                      return (
                        <div
                          key={v.clientId}
                          className={`owner-visitor-card${isSelected ? ' on' : ''}`}
                        >
                          <div className="owner-visitor-card__top">
                            <span className="owner-visitor-dot" />
                            {isEditing ? (
                              <div className="owner-visitor-edit">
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
                                  onClick={() => {
                                    setEditingCid(v.clientId);
                                    setEditingLabel(v.rawLabel || v.label);
                                  }}
                                >
                                  <Pencil size={12} />
                                </button>
                              </>
                            )}
                            <span className="owner-visitor-tag">Async</span>
                            <button
                              type="button"
                              className="pill-btn"
                              style={{ marginLeft: 'auto', height: 28, padding: '0 10px', fontSize: 12 }}
                              onClick={() => setActiveChatCid(v.clientId)}
                            >
                              <MessageSquare size={12} />
                              <span>Chat{v.messageCount > 0 ? ` (${v.messageCount})` : ''}</span>
                            </button>
                          </div>
                          <div className="owner-visitor-card__sub">
                            Browsing {v.page} for {formatDuration(v.onlineSeconds)}
                          </div>
                          <div className="owner-visitor-card__meta">
                            {v.deviceSummary}{v.viewport ? `, ${v.viewport}` : ''}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="owner-live__chat">
                <div className="owner-live__section-title">
                  <MessageSquare size={14} /> {activeVisitor ? `Chat with ${activeVisitor.label}` : '1-on-1 Visitor Chat'}
                </div>
                {!activeChatCid ? (
                  <div className="owner-live__empty">
                    Select any online visitor and click <strong>Chat</strong> to open a live popup on their screen.
                  </div>
                ) : (
                  <>
                    <div className="owner-live__chat-msgs" ref={ownerChatScrollRef}>
                      {ownerChatMsgs.length === 0 ? (
                        <div className="owner-live__empty">Send a message to start chatting with {activeVisitor?.label || 'this visitor'}.</div>
                      ) : (
                        ownerChatMsgs.map(m => (
                          <div
                            key={m.id}
                            className={`live-chat-bubble ${m.sender === 'owner' ? 'live-chat-bubble--visitor' : 'live-chat-bubble--owner'}`}
                          >
                            {m.body}
                          </div>
                        ))
                      )}
                    </div>
                    <form className="live-chat-pop__form" onSubmit={handleSendOwnerChat}>
                      <input
                        type="text"
                        className="live-chat-pop__input"
                        placeholder={`Message ${activeVisitor?.label || 'visitor'}...`}
                        value={ownerReply}
                        onChange={(e) => setOwnerReply(e.target.value)}
                      />
                      <button type="submit" className="live-chat-pop__send" disabled={sendingOwnerMsg || !ownerReply.trim()}>
                        Send
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>

            {announcements.length > 0 && (
              <div className="owner-live__history">
                <div className="owner-live__section-title" style={{ marginBottom: 6 }}>Recent Broadcasts</div>
                <div className="owner-live__history-list">
                  {announcements.slice(0, 4).map(a => (
                    <div key={a.id} className="owner-live__history-item">
                      <strong>{a.title}:</strong> <span>{a.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
