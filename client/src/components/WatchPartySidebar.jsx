import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Link2, LogOut, Send, Users } from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import ChatMessageList from './ChatMessageList';

const BURST_EMOJIS = ['🔥', '😂', '😱', '❤️', '👏'];

export function getWatchPartyClientId() {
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

export function getWatchPartyUserName() {
  try {
    return String(localStorage.getItem('async_visitor_name') || '').trim() || 'Guest';
  } catch {
    return 'Guest';
  }
}

export default function WatchPartySidebar({
  party,
  onPartyUpdate,
  onRemoteSync,
  onBurst,
  onLeave
}) {
  const { showToast } = useApp();
  const clientIdRef = useRef(getWatchPartyClientId());
  const userName = getWatchPartyUserName();
  const scrollRef = useRef(null);
  const lastSyncRef = useRef('');
  const lastBurstRef = useRef('');

  const [members, setMembers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const code = party?.code || '';
  const isHost = party?.hostClientId === clientIdRef.current;

  const pollParty = useCallback(async () => {
    if (!code) return;
    try {
      const res = await api(
        `/api/watchparty/${encodeURIComponent(code)}?clientId=${encodeURIComponent(clientIdRef.current)}&name=${encodeURIComponent(userName)}`
      );
      if (!res?.ok || !res.party) return;
      onPartyUpdate?.(res.party);
      setMembers(Array.isArray(res.members) ? res.members : []);
      setMessages(Array.isArray(res.messages) ? res.messages : []);

      // Trigger emoji burst animation if new
      const b = res.party.lastBurst;
      if (b?.id && b.id !== lastBurstRef.current) {
        const isFirstSeed = !lastBurstRef.current;
        lastBurstRef.current = b.id;
        if (!isFirstSeed && b.at && Date.now() - b.at < 12000) {
          onBurst?.(b);
        }
      }

      // Auto-sync media/episode/provider for guests when host changes
      const sig = `${res.party.mediaType}:${res.party.mediaId}:${res.party.season}:${res.party.episode}:${res.party.provider}`;
      if (lastSyncRef.current && lastSyncRef.current !== sig && res.party.hostClientId !== clientIdRef.current) {
        onRemoteSync?.(res.party);
      }
      lastSyncRef.current = sig;
    } catch {}
  }, [code, userName, onPartyUpdate, onRemoteSync, onBurst]);

  useEffect(() => {
    if (!code) return undefined;
    pollParty();
    const id = setInterval(pollParty, 2500);
    return () => clearInterval(id);
  }, [code, pollParty]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || sending || !code) return;
    setSending(true);
    try {
      const res = await api(`/api/watchparty/${encodeURIComponent(code)}/chat`, {
        method: 'POST',
        body: { clientId: clientIdRef.current, senderName: userName, body: clean }
      });
      if (res?.message) {
        setMessages(prev => [...prev, res.message]);
        setText('');
      }
    } catch (err) {
      showToast(err.message || 'Failed to send');
    } finally {
      setSending(false);
    }
  };

  const handleEdit = async (id, body) => {
    const res = await api(`/api/watchparty/${encodeURIComponent(code)}/chat/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { clientId: clientIdRef.current, body }
    });
    if (res?.message) {
      setMessages(prev => prev.map(m => (m.id === id ? res.message : m)));
    }
  };

  const handleDelete = async (id) => {
    await api(`/api/watchparty/${encodeURIComponent(code)}/chat/${encodeURIComponent(id)}?clientId=${encodeURIComponent(clientIdRef.current)}`, {
      method: 'DELETE'
    });
    setMessages(prev => prev.filter(m => m.id !== id));
  };

  const handleReact = async (id, emoji) => {
    const res = await api(`/api/watchparty/${encodeURIComponent(code)}/chat/${encodeURIComponent(id)}/react`, {
      method: 'POST',
      body: { clientId: clientIdRef.current, emoji }
    });
    if (res?.message) {
      setMessages(prev => prev.map(m => (m.id === id ? res.message : m)));
    }
  };

  const handleBurst = async (emoji) => {
    onBurst?.({ id: 'local_' + Date.now(), emoji, by: userName });
    try {
      const res = await api(`/api/watchparty/${encodeURIComponent(code)}/burst`, {
        method: 'POST',
        body: { emoji, senderName: userName }
      });
      if (res?.burst?.id) lastBurstRef.current = res.burst.id;
    } catch {}
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCopyLink = () => {
    const url = `${window.location.origin}/app?party=${encodeURIComponent(code)}#movies`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleLeaveClick = async () => {
    try {
      await api(`/api/watchparty/${encodeURIComponent(code)}/leave`, {
        method: 'POST',
        body: { clientId: clientIdRef.current }
      });
    } catch {}
    onLeave?.();
  };

  return (
    <aside className="wp-sidebar" aria-label="Watch Party">
      <div className="wp-sidebar__head">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <span className="owner-visitor-dot" />
            <strong style={{ fontSize: 14 }}>Watch Party</strong>
            <span className="owner-visitor-tag">{isHost ? 'Host' : 'Synced'}</span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--ink3)', marginTop: 2 }}>
            Code: <strong style={{ color: 'var(--brand)', letterSpacing: '0.06em' }}>{code}</strong>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button type="button" className="ibtn" title="Copy room code" onClick={handleCopyCode}>
            {copiedCode ? <Check size={13} /> : <Copy size={13} />}
          </button>
          <button type="button" className="ibtn" title="Copy invite link" onClick={handleCopyLink}>
            {copiedLink ? <Check size={13} /> : <Link2 size={13} />}
          </button>
          <button type="button" className="ibtn" title="Leave Watch Party" onClick={handleLeaveClick}>
            <LogOut size={13} />
          </button>
        </div>
      </div>

      {/* Live Members */}
      <div className="wp-members">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--ink2)', marginBottom: 6 }}>
          <Users size={12} /> <span>{members.length} watching</span>
        </div>
        <div className="wp-members__list">
          {members.map(m => (
            <span key={m.clientId} className={`owner-visitor-tag${m.isHost ? ' on' : ''}`}>
              {m.name}{m.isHost ? ' ★' : ''}
            </span>
          ))}
        </div>
      </div>

      {/* Live Reaction Burst Bar */}
      <div className="wp-burst-bar">
        {BURST_EMOJIS.map(em => (
          <button key={em} type="button" className="wp-burst-btn" onClick={() => handleBurst(em)} title={`Send ${em} reaction`}>
            {em}
          </button>
        ))}
      </div>

      {/* Room Chat */}
      <div className="wp-sidebar__msgs" ref={scrollRef}>
        <ChatMessageList
          messages={messages}
          selfCheck={(m) => m.clientId === clientIdRef.current}
          canEdit={(m) => m.clientId === clientIdRef.current}
          canDelete={(m) => m.clientId === clientIdRef.current || isHost}
          actorKey={clientIdRef.current}
          showSender
          emptyText="Say hi to your Watch Party!"
          onEdit={handleEdit}
          onDelete={handleDelete}
          onReact={handleReact}
        />
      </div>

      <form className="live-chat-pop__form" onSubmit={handleSend}>
        <input
          type="text"
          className="live-chat-pop__input"
          placeholder="Message party..."
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="live-chat-pop__send" disabled={sending || !text.trim()}>
          <Send size={13} />
        </button>
      </form>
    </aside>
  );
}
