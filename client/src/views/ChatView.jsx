import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera, Check, ChevronLeft, Download, FileText, ImagePlus, MessageCircle, Paperclip,
  Pencil, Plus, Reply, RotateCcw, Search, Send, Settings, Smile, Trash2, UserPlus, Users, X
} from 'lucide-react';
import { api, assetUrl } from '../lib/api';
import { useApp } from '../context/AppContext';
import { EMOJI_CATEGORIES, searchEmojis } from '../lib/emojis';

const REACTION_EMOJIS = ['👍', '❤️', '😂', '🔥', '😮', '🙏'];
const POLL_MESSAGES_MS = 2000;
const POLL_BOOTSTRAP_MS = 10000;
const PRONOUN_PRESETS = ['he/him', 'she/her', 'they/them', 'he/they', 'she/they', 'any'];
const PRESENCE_OPTIONS = [
  ['online', 'Online'],
  ['away', 'Away'],
  ['dnd', 'Do not disturb'],
  ['invisible', 'Invisible']
];

function savedVisitorName() {
  try { return String(localStorage.getItem('async_visitor_name') || '').trim(); } catch { return ''; }
}

function avatarFor(person, fallback) {
  if (person?.avatar_url && !String(person.avatar_url).startsWith('data:')) return assetUrl(person.avatar_url);
  return `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(person?.username || fallback || 'user')}`;
}

function fmtTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

function fmtDay(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const yest = new Date();
  yest.setDate(today.getDate() - 1);
  const sameDay = (a, b) => a.toDateString() === b.toDateString();
  if (sameDay(d, today)) return 'Today';
  if (sameDay(d, yest)) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}

function fmtListTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return fmtTime(iso);
  const yest = new Date();
  yest.setDate(today.getDate() - 1);
  if (d.toDateString() === yest.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'numeric', day: 'numeric' });
}

function fmtSize(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function linkify(content) {
  const parts = String(content || '').split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, index) => (
    /^https?:\/\//i.test(part)
      ? <a key={index} href={part} target="_blank" rel="noopener noreferrer">{part}</a>
      : part
  ));
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsDataURL(file);
  });
}

function isOnline(presence, id) {
  const status = presence?.[id]?.status;
  return status === 'online' || status === 'away' || status === 'dnd';
}

function StatusDot({ online }) {
  return <i className={`wa-dot${online ? ' is-on' : ''}`} aria-hidden="true" />;
}

function ModalShell({ title, onClose, children, footer }) {
  return (
    <div className="wa-modal" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="wa-modal__card" role="dialog" aria-modal="true" aria-label={title}>
        <div className="wa-modal__head">
          <h2>{title}</h2>
          <button type="button" className="wa-iconbtn" onClick={onClose} aria-label="Close"><X size={17} /></button>
        </div>
        <div className="wa-modal__body">{children}</div>
        {footer && <div className="wa-modal__foot">{footer}</div>}
      </div>
    </div>
  );
}

export default function ChatView() {
  const { showToast } = useApp();

  const [bootstrap, setBootstrap] = useState(null);
  const [bootError, setBootError] = useState('');
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const [draft, setDraft] = useState('');
  const [reply, setReply] = useState(null);
  const [editing, setEditing] = useState(null);
  const [attachment, setAttachment] = useState(null); // { url, kind: 'image'|'gif'|'file', name, size, mime }
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [convFilter, setConvFilter] = useState('');
  const [reactFor, setReactFor] = useState(null);

  // Guest identity: no sign-in — just the name the visitor already entered on the site.
  const [nameGate, setNameGate] = useState(savedVisitorName);
  const [nameGateBusy, setNameGateBusy] = useState(false);
  const [nameGateError, setNameGateError] = useState('');

  // Profile card + settings (bottom of the chat sidebar)
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileTab, setProfileTab] = useState('profile');
  const [pfName, setPfName] = useState('');
  const [pfHandle, setPfHandle] = useState('');
  const [pfPronouns, setPfPronouns] = useState('');
  const [pfBio, setPfBio] = useState('');
  const [pfAvatar, setPfAvatar] = useState('');
  const [pfSaving, setPfSaving] = useState(false);
  const [pfAvatarBusy, setPfAvatarBusy] = useState(false);
  const [pfError, setPfError] = useState('');
  const [presenceStatus, setPresenceStatus] = useState('online');
  const [presenceText, setPresenceText] = useState('');
  const [allowRequests, setAllowRequests] = useState(true);
  const avatarInput = useRef(null);

  const [addOpen, setAddOpen] = useState(false);
  const [addTab, setAddTab] = useState('online');
  const [addQuery, setAddQuery] = useState('');
  const [pendingIds, setPendingIds] = useState([]);

  const [groupOpen, setGroupOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupMembers, setGroupMembers] = useState([]);
  const [groupQuery, setGroupQuery] = useState('');

  const [gifOpen, setGifOpen] = useState(false);
  const [gifQuery, setGifQuery] = useState('');
  const [gifs, setGifs] = useState([]);
  const [gifsLoading, setGifsLoading] = useState(false);
  const [gifNext, setGifNext] = useState(null);
  const [gifTotal, setGifTotal] = useState(0);
  const [gifError, setGifError] = useState('');
  const gifReqRef = useRef(0);
  const gifInputRef = useRef(null);

  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiQuery, setEmojiQuery] = useState('');
  const [emojiCat, setEmojiCat] = useState('all');
  const emojiInputRef = useRef(null);

  const imageInput = useRef(null);
  const fileInput = useRef(null);
  const feedRef = useRef(null);
  const draftRef = useRef(null);
  const lastTypingSent = useRef(0);
  const activeRef = useRef(null);
  activeRef.current = active;

  const currentUser = bootstrap?.user;
  const members = useMemo(() => bootstrap?.members || [], [bootstrap]);
  const presence = bootstrap?.presence || {};
  const friends = bootstrap?.friends || [];
  const friendRequests = bootstrap?.friendRequests || [];
  const directMessages = bootstrap?.dms || [];
  const groups = bootstrap?.groups || [];
  const previews = bootstrap?.previews || {};
  const outgoing = bootstrap?.user?.social?.outgoingRequests || [];
  const memberById = useMemo(() => new Map(members.map(m => [String(m.id), m])), [members]);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await api('/api/async-chat/bootstrap');
      setBootstrap(data);
      setBootError('');
    } catch (err) {
      setBootError(err.message || 'Could not load chat.');
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const data = await api('/api/async-chat/bootstrap');
        if (alive) {
          setBootstrap(data);
          setBootError('');
        }
      } catch (err) {
        if (alive) setBootError(err.message || 'Could not load chat.');
      }
    };
    load();
    const timer = window.setInterval(load, POLL_BOOTSTRAP_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  const activeChannelId = active?.channelId || '';
  const activeUserId = currentUser?.id || '';

  const loadMessages = useCallback(async (channelId) => {
    if (!channelId) return;
    try {
      const data = await api(`/api/async-chat/messages?channel=${encodeURIComponent(channelId)}&since=0`);
      if (activeRef.current?.channelId !== channelId) return;
      setMessages(data.messages || []);
      setTypingUsers(data.typingUsers || []);
    } catch (err) {
      if (activeRef.current?.channelId === channelId) {
        setError(err.message || 'Could not load messages.');
      }
    }
  }, []);

  useEffect(() => {
    if (!activeChannelId || !activeUserId) {
      setMessages([]);
      setTypingUsers([]);
      return undefined;
    }
    setMessages([]);
    setTypingUsers([]);
    loadMessages(activeChannelId);
    const timer = window.setInterval(() => loadMessages(activeChannelId), POLL_MESSAGES_MS);
    return () => window.clearInterval(timer);
  }, [activeChannelId, activeUserId, loadMessages]);

  const lastMessageKey = messages.length ? `${messages.length}:${messages[messages.length - 1]?.id}` : '';
  useEffect(() => {
    const el = feedRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastMessageKey, activeChannelId]);

  useEffect(() => {
    if (activeChannelId) setReactFor(null);
  }, [activeChannelId]);

  // Auto-grow composer textarea
  useEffect(() => {
    const el = draftRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [draft]);

  const onlineMembers = useMemo(
    () => members.filter(person => String(person.id) !== String(currentUser?.id) && isOnline(presence, person.id)),
    [members, presence, currentUser?.id]
  );

  const conversations = useMemo(() => {
    if (!currentUser) return [];
    const list = [];
    for (const dm of directMessages) {
      const ids = String(dm.id).slice(3).split(':');
      const otherId = ids.find(id => id !== String(currentUser.id));
      const other = memberById.get(otherId);
      const title = other?.display_name || other?.username
        || String(dm.name || 'Direct message').split(' · ').find(name => name !== currentUser.display_name)
        || 'Direct message';
      const preview = previews[dm.id];
      list.push({
        key: dm.id,
        channelId: dm.id,
        kind: 'dm',
        name: title,
        otherUserId: otherId,
        avatarUrl: avatarFor(other, otherId || title),
        online: isOnline(presence, otherId),
        preview: preview?.content || '',
        previewFromMe: preview?.user_id === currentUser.id,
        time: preview?.created_at || dm.updated_at || '',
        sortKey: preview?.created_at ? new Date(preview.created_at).getTime() : 0
      });
    }
    for (const group of groups) {
      const preview = previews[group.channelId];
      list.push({
        key: group.id,
        channelId: group.channelId,
        kind: 'group',
        name: group.name,
        groupId: group.id,
        memberCount: Array.isArray(group.memberIds) ? group.memberIds.length : 1,
        avatarUrl: '',
        online: false,
        preview: preview?.content || '',
        previewFromMe: preview?.user_id === currentUser.id,
        time: preview?.created_at || '',
        sortKey: preview?.created_at ? new Date(preview.created_at).getTime() : 0
      });
    }
    return list.sort((a, b) => b.sortKey - a.sortKey);
  }, [currentUser, directMessages, groups, memberById, presence, previews]);

  const visibleConversations = useMemo(() => {
    const q = convFilter.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(c => c.name.toLowerCase().includes(q) || (c.preview || '').toLowerCase().includes(q));
  }, [conversations, convFilter]);

  const openConversation = (conv) => {
    setActive({
      channelId: conv.channelId,
      kind: conv.kind,
      name: conv.name,
      otherUserId: conv.otherUserId,
      groupId: conv.groupId
    });
    setReply(null);
    setEditing(null);
    setAttachment(null);
    setDraft('');
    setError('');
    setReactFor(null);
  };

  const closeConversation = () => setActive(null);

  // ---------- guest name gate (only shown when the visitor has no saved name yet) ----------
  const submitNameGate = async (event) => {
    event.preventDefault();
    const clean = nameGate.trim().replace(/\s+/g, ' ').slice(0, 32);
    if (clean.length < 2) {
      setNameGateError('Enter a name with at least 2 characters.');
      return;
    }
    try {
      setNameGateBusy(true);
      setNameGateError('');
      try { localStorage.setItem('async_visitor_name', clean); } catch {}
      const data = await api('/api/async-chat/bootstrap');
      setBootstrap(data);
    } catch (err) {
      setNameGateError(err.message || 'Could not start chat.');
    } finally {
      setNameGateBusy(false);
    }
  };

  // ---------- profile card + settings ----------
  const openProfileModal = (tab = 'profile') => {
    const profile = currentUser?.profile || {};
    const mine = presence?.[currentUser?.id] || {};
    setProfileTab(tab);
    setPfError('');
    setPfName(currentUser?.display_name || currentUser?.username || '');
    setPfHandle(currentUser?.username || '');
    setPfPronouns(profile.pronouns || currentUser?.pronouns || '');
    setPfBio(currentUser?.bio || '');
    setPfAvatar(currentUser?.avatar_url || '');
    setPresenceStatus(mine.status || 'online');
    setPresenceText(mine.text || '');
    setAllowRequests((profile.friend_requests || 'open') !== 'closed');
    setProfileOpen(true);
  };

  const uploadAvatar = async (file) => {
    if (!file) return;
    try {
      setPfAvatarBusy(true);
      setPfError('');
      const dataUrl = await readFileAsDataUrl(file);
      const data = await api('/api/async-chat/upload', { method: 'POST', body: { dataUrl, name: file.name || 'avatar' } });
      if (data?.url) setPfAvatar(data.url);
    } catch (err) {
      setPfError(err.message || 'Could not upload that image.');
    } finally {
      setPfAvatarBusy(false);
      if (avatarInput.current) avatarInput.current.value = '';
    }
  };

  const saveProfile = async (event) => {
    event?.preventDefault();
    if (pfSaving) return;
    const displayName = pfName.trim();
    const handle = pfHandle.trim().toLowerCase().replace(/^@+/, '');
    if (displayName.length < 2) {
      setPfError('Display name needs at least 2 characters.');
      return;
    }
    if (handle && !/^[a-z0-9_]{3,20}$/.test(handle)) {
      setPfError('Handle must be 3–20 characters: letters, numbers or underscores.');
      return;
    }
    try {
      setPfSaving(true);
      setPfError('');
      const payload = { display_name: displayName, pronouns: pfPronouns.trim(), bio: pfBio };
      if (handle && handle !== String(currentUser?.username || '').toLowerCase()) payload.username = handle;
      if (pfAvatar !== (currentUser?.avatar_url || '')) payload.avatar_url = pfAvatar;
      const data = await api('/api/async-chat/profile', { method: 'POST', body: payload });
      const saved = data.user || {};
      // Keep the site-wide visitor name in sync so the rest of Async shows the same name.
      try { if (saved.display_name) localStorage.setItem('async_visitor_name', saved.display_name); } catch {}
      setBootstrap(current => {
        if (!current) return current;
        const nextUser = { ...current.user, ...saved };
        const nextMembers = (current.members || []).map(m => (String(m.id) === String(saved.id) ? { ...m, ...saved } : m));
        const nextFriends = (current.friends || []).map(m => (String(m.id) === String(saved.id) ? { ...m, ...saved } : m));
        return { ...current, user: nextUser, members: nextMembers, friends: nextFriends };
      });
      setProfileOpen(false);
      showToast?.('Profile saved', 'Your chat profile was updated.');
      refreshBootstrap();
    } catch (err) {
      setPfError(err.message || 'Could not save your profile.');
    } finally {
      setPfSaving(false);
    }
  };

  const saveChatSettings = async (event) => {
    event?.preventDefault();
    if (pfSaving) return;
    try {
      setPfSaving(true);
      setPfError('');
      await api('/api/async-chat/presence', { method: 'POST', body: { status: presenceStatus, text: presenceText.trim() } });
      await api('/api/async-chat/profile', { method: 'POST', body: { friend_requests: allowRequests ? 'open' : 'closed' } });
      await refreshBootstrap();
      setProfileOpen(false);
      showToast?.('Settings saved', 'Your chat settings were updated.');
    } catch (err) {
      setPfError(err.message || 'Could not save settings.');
    } finally {
      setPfSaving(false);
    }
  };

  const openDm = async (person) => {
    try {
      const data = await api('/api/async-chat/dms/start', {
        method: 'POST',
        body: { targetUserId: person.id }
      });
      const dm = data.dm;
      setActive({
        channelId: dm.id,
        kind: 'dm',
        name: person.display_name || person.username,
        otherUserId: String(person.id)
      });
      setAddOpen(false);
      setReply(null);
      setEditing(null);
      setAttachment(null);
      setDraft('');
      setError('');
      await refreshBootstrap();
    } catch (err) {
      setError(err.message || 'Could not start this chat.');
    }
  };

  const addFriend = async (person) => {
    if (pendingIds.includes(String(person.id))) return;
    setPendingIds(ids => [...ids, String(person.id)]);
    try {
      await api('/api/async-chat/friends/request', {
        method: 'POST',
        body: { targetUserId: person.id }
      });
      await refreshBootstrap();
    } catch (err) {
      setError(err.message || 'Could not send friend request.');
    } finally {
      setPendingIds(ids => ids.filter(id => id !== String(person.id)));
    }
  };

  const answerRequest = async (person, action) => {
    try {
      await api(`/api/async-chat/friends/${encodeURIComponent(person.id)}/${action}`, { method: 'POST' });
      await refreshBootstrap();
    } catch (err) {
      setError(err.message || 'Could not update friend request.');
    }
  };

  const createGroup = async (event) => {
    event.preventDefault();
    if (!groupName.trim()) return;
    try {
      setSending(true);
      const data = await api('/api/async-chat/groups', {
        method: 'POST',
        body: { name: groupName.trim(), memberIds: groupMembers }
      });
      const group = data.group;
      setGroupName('');
      setGroupMembers([]);
      setGroupQuery('');
      setGroupOpen(false);
      await refreshBootstrap();
      setActive({ channelId: group.channelId, kind: 'group', name: group.name, groupId: group.id });
      setReply(null);
      setEditing(null);
      setAttachment(null);
      setDraft('');
      setError('');
    } catch (err) {
      setError(err.message || 'Could not create group chat.');
    } finally {
      setSending(false);
    }
  };

  const renameGroup = async () => {
    const group = groups.find(item => item.id === active?.groupId);
    if (!group || String(group.createdBy) !== String(currentUser?.id)) return;
    const name = window.prompt('New group name', group.name)?.trim();
    if (!name || name === group.name) return;
    try {
      const data = await api(`/api/async-chat/groups/${encodeURIComponent(group.id)}`, {
        method: 'PATCH',
        body: { name }
      });
      setActive(current => (current ? { ...current, name: data.group.name } : current));
      await refreshBootstrap();
    } catch (err) {
      setError(err.message || 'Could not rename this group.');
    }
  };

  const onDraftChange = (value) => {
    setDraft(value);
    const now = Date.now();
    if (activeChannelId && value.trim() && now - lastTypingSent.current > 3500) {
      lastTypingSent.current = now;
      api('/api/async-chat/typing', { method: 'POST', body: { channel_id: activeChannelId } }).catch(() => {});
    }
  };

  const clearComposer = () => {
    setDraft('');
    setAttachment(null);
    setReply(null);
    setEditing(null);
  };

  const sendMessage = async (event) => {
    event?.preventDefault();
    if (!active || sending) return;
    const text = draft.trim();
    if (!text && !attachment) return;
    try {
      setSending(true);
      if (editing) {
        await api(`/api/async-chat/messages/${encodeURIComponent(editing.id)}`, {
          method: 'PATCH',
          body: { content: text, channel_id: active.channelId }
        });
      } else {
        const body = {
          channel_id: active.channelId,
          content: text,
          reply_to_id: reply?.id || null
        };
        if (attachment?.kind === 'image') body.image_url = attachment.url;
        if (attachment?.kind === 'gif') body.gif_url = attachment.url;
        if (attachment?.kind === 'file') {
          body.file_url = attachment.url;
          body.file_name = attachment.name || 'File';
          body.file_size = attachment.size || 0;
          body.file_mime = attachment.mime || 'application/octet-stream';
        }
        await api('/api/async-chat/messages', { method: 'POST', body });
      }
      clearComposer();
      setError('');
      await loadMessages(active.channelId);
      refreshBootstrap();
    } catch (err) {
      setError(err.message || 'Could not send this message.');
    } finally {
      setSending(false);
      draftRef.current?.focus();
    }
  };

  const uploadFile = async (file) => {
    if (!file) return;
    const isImage = String(file.type || '').startsWith('image/');
    try {
      setUploading(true);
      setError('');
      const dataUrl = await readFileAsDataUrl(file);
      const data = await api('/api/async-chat/upload', {
        method: 'POST',
        body: { dataUrl, name: file.name || (isImage ? 'image' : 'file') }
      });
      const kind = data.kind === 'image' ? 'image' : 'file';
      setAttachment({
        url: data.url,
        kind,
        name: data.name || file.name || 'file',
        size: data.size || file.size || 0,
        mime: data.mime || file.type || ''
      });
      setEditing(null);
    } catch (err) {
      setError(err.message || 'Upload failed.');
    } finally {
      setUploading(false);
      if (imageInput.current) imageInput.current.value = '';
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  // GIPHY-backed GIF search (trending when the query is empty). `append` loads the next page.
  const loadGifs = useCallback(async (query, { append = false } = {}) => {
    const q = String(query ?? '').trim();
    const offset = append ? gifs.length : 0;
    const reqId = ++gifReqRef.current;
    setGifsLoading(true);
    setGifError('');
    try {
      const data = await api(`/api/async-chat/gifs?q=${encodeURIComponent(q)}&limit=24&offset=${offset}`);
      if (reqId !== gifReqRef.current) return;
      const incoming = data.gifs || [];
      setGifs(prev => (append ? [...prev, ...incoming] : incoming));
      setGifNext(data.next ?? null);
      setGifTotal(data.total || 0);
    } catch (err) {
      if (reqId !== gifReqRef.current) return;
      if (!append) { setGifs([]); setGifNext(null); }
      setGifError(err.message || 'Could not load GIFs. Check your connection and try again.');
    } finally {
      if (reqId === gifReqRef.current) setGifsLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gifs.length]);

  // Live search while typing in the GIF modal (debounced); empty query = trending.
  useEffect(() => {
    if (!gifOpen) return undefined;
    const timer = setTimeout(() => { loadGifs(gifQuery, { append: false }); }, gifQuery.trim() ? 350 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gifQuery, gifOpen]);

  const openGifModal = () => {
    setGifQuery('');
    setGifs([]);
    setGifNext(null);
    setGifTotal(0);
    setGifError('');
    setEmojiOpen(false);
    setGifOpen(true);
  };

  // Emoji picker: inserts the emoji at the caret in the message box (plain text, sent as-is).
  const insertEmoji = (emoji) => {
    const el = draftRef.current;
    const start = typeof el?.selectionStart === 'number' ? el.selectionStart : draft.length;
    const end = typeof el?.selectionEnd === 'number' ? el.selectionEnd : draft.length;
    const next = (draft.slice(0, start) + emoji + draft.slice(end)).slice(0, 1500);
    onDraftChange(next);
    setEmojiOpen(false);
    requestAnimationFrame(() => {
      const node = draftRef.current;
      if (!node) return;
      node.focus();
      const caret = Math.min(start + emoji.length, next.length);
      try { node.setSelectionRange(caret, caret); } catch { /* ignore */ }
    });
  };

  const openEmojiModal = () => {
    setEmojiQuery('');
    setEmojiCat('all');
    setGifOpen(false);
    setEmojiOpen(true);
  };

  const toggleReaction = async (message, emoji) => {
    setReactFor(null);
    // Optimistic update for snappy feel
    setMessages(current => current.map(m => {
      if (m.id !== message.id) return m;
      const reactions = { ...(m.reactions || {}) };
      const list = Array.isArray(reactions[emoji]) ? [...reactions[emoji]] : [];
      const idx = list.indexOf(String(currentUser.id));
      if (idx >= 0) list.splice(idx, 1); else list.push(String(currentUser.id));
      if (!list.length) delete reactions[emoji]; else reactions[emoji] = list;
      return { ...m, reactions };
    }));
    try {
      await api(`/api/async-chat/messages/${encodeURIComponent(message.id)}/react`, {
        method: 'POST',
        body: { emoji, channel_id: active.channelId }
      });
    } catch (err) {
      setError(err.message || 'Could not add reaction.');
      loadMessages(active.channelId);
    }
  };

  const deleteMessage = async (message) => {
    setReactFor(null);
    try {
      await api(`/api/async-chat/messages/${encodeURIComponent(message.id)}?channel_id=${encodeURIComponent(active.channelId)}`, {
        method: 'DELETE'
      });
      await loadMessages(active.channelId);
      refreshBootstrap();
    } catch (err) {
      setError(err.message || 'Could not delete message.');
    }
  };

  const startReply = (message) => {
    setEditing(null);
    setReply(message);
    draftRef.current?.focus();
  };

  const startEdit = (message) => {
    setReply(null);
    setEditing(message);
    setDraft(message.content || '');
    setReactFor(null);
    draftRef.current?.focus();
  };

  // ---------- render helpers ----------
  const renderPersonRow = (person) => {
    const pid = String(person.id);
    const online = isOnline(presence, pid);
    const isFriend = friends.some(f => String(f.id) === pid);
    const incoming = friendRequests.some(f => String(f.id) === pid);
    const requested = outgoing.map(String).includes(pid) || pendingIds.includes(pid);
    return (
      <div className="wa-person" key={pid}>
        <span className="wa-avatar">
          <img src={avatarFor(person)} alt="" />
          <StatusDot online={online} />
        </span>
        <div className="wa-person__info">
          <strong>{person.display_name || person.username}</strong>
          <span>@{person.username} · {online ? (presence[pid]?.text || 'online') : 'offline'}</span>
        </div>
        <div className="wa-person__actions">
          {incoming ? (
            <>
              <button type="button" className="wa-btn wa-btn--accent" onClick={() => answerRequest(person, 'accept')}><Check size={14} /> Accept</button>
              <button type="button" className="wa-btn wa-btn--ghost" onClick={() => answerRequest(person, 'decline')}>Decline</button>
            </>
          ) : isFriend ? (
            <button type="button" className="wa-btn wa-btn--soft" disabled><Check size={14} /> Friends</button>
          ) : requested ? (
            <button type="button" className="wa-btn wa-btn--soft" disabled>Requested</button>
          ) : person.profile?.friend_requests === 'closed' ? null : (
            <button type="button" className="wa-btn wa-btn--soft" onClick={() => addFriend(person)}><UserPlus size={14} /> Add</button>
          )}
          <button type="button" className="wa-btn wa-btn--accent" onClick={() => openDm(person)}><MessageCircle size={14} /> Message</button>
        </div>
      </div>
    );
  };

  const renderAddPanel = () => {
    const q = addQuery.trim().toLowerCase();
    const others = members.filter(m => String(m.id) !== String(currentUser?.id));
    const match = (p) => !q || `${p.display_name || ''} ${p.username || ''}`.toLowerCase().includes(q);
    let people;
    if (addTab === 'online') people = others.filter(p => isOnline(presence, p.id) && match(p));
    else if (addTab === 'requests') people = friendRequests.filter(match);
    else people = [...others].sort((a, b) => Number(isOnline(presence, b.id)) - Number(isOnline(presence, a.id))).filter(match);

    const onlineCount = others.filter(p => isOnline(presence, p.id)).length;
    const tabs = [
      ['online', `Online · ${onlineCount}`],
      ['everyone', `Everyone · ${others.length}`],
      ['requests', `Requests${friendRequests.length ? ` · ${friendRequests.length}` : ''}`]
    ];

    return (
      <ModalShell title="Add people" onClose={() => setAddOpen(false)}>
        <div className="wa-search wa-search--modal">
          <Search size={15} />
          <input value={addQuery} onChange={e => setAddQuery(e.target.value)} placeholder="Search people" autoFocus />
        </div>
        <div className="wa-tabs" role="tablist">
          {tabs.map(([id, label]) => (
            <button type="button" role="tab" aria-selected={addTab === id} key={id} className={addTab === id ? 'on' : ''} onClick={() => setAddTab(id)}>{label}</button>
          ))}
        </div>
        <div className="wa-people">
          {people.length ? people.map(renderPersonRow) : (
            <p className="wa-empty wa-empty--pad">
              {addTab === 'requests'
                ? 'No friend requests right now.'
                : addTab === 'online'
                  ? 'Nobody else is online right now. Check Everyone to add people for later.'
                  : 'No people match your search.'}
            </p>
          )}
        </div>
      </ModalShell>
    );
  };

  const renderGroupModal = () => {
    const q = groupQuery.trim().toLowerCase();
    const candidates = members
      .filter(m => String(m.id) !== String(currentUser?.id))
      .filter(m => !q || `${m.display_name || ''} ${m.username || ''}`.toLowerCase().includes(q))
      .sort((a, b) => Number(isOnline(presence, b.id)) - Number(isOnline(presence, a.id)));
    return (
      <ModalShell
        title="New group"
        onClose={() => setGroupOpen(false)}
        footer={(
          <button type="submit" form="wa-group-form" className="wa-btn wa-btn--accent wa-btn--wide" disabled={sending || !groupName.trim()}>
            <Users size={15} /> Create group{groupMembers.length ? ` · ${groupMembers.length + 1} members` : ''}
          </button>
        )}
      >
        <form id="wa-group-form" onSubmit={createGroup}>
          <label className="wa-field">
            <span>Group name</span>
            <input value={groupName} onChange={e => setGroupName(e.target.value)} maxLength={48} placeholder="e.g. Weekend squad" required autoFocus />
          </label>
          <div className="wa-field__label">Add members</div>
          <div className="wa-search wa-search--modal">
            <Search size={15} />
            <input value={groupQuery} onChange={e => setGroupQuery(e.target.value)} placeholder="Search people" />
          </div>
          <div className="wa-picker">
            {candidates.length ? candidates.map(person => {
              const pid = String(person.id);
              const checked = groupMembers.includes(pid);
              return (
                <label className={`wa-pick${checked ? ' on' : ''}`} key={pid}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={event => setGroupMembers(current => event.target.checked ? [...new Set([...current, pid])] : current.filter(id => id !== pid))}
                  />
                  <span className="wa-avatar wa-avatar--sm">
                    <img src={avatarFor(person)} alt="" />
                    <StatusDot online={isOnline(presence, pid)} />
                  </span>
                  <span className="wa-pick__name">{person.display_name || person.username}</span>
                  <span className="wa-pick__check"><Check size={13} /></span>
                </label>
              );
            }) : <p className="wa-empty wa-empty--pad">No people match your search.</p>}
          </div>
        </form>
      </ModalShell>
    );
  };

  const renderGifModal = () => {
    const trimmedQuery = gifQuery.trim();
    return (
      <ModalShell title="Choose a GIF" onClose={() => setGifOpen(false)}>
        <form
          className="wa-search wa-search--modal wa-gif-search"
          onSubmit={event => { event.preventDefault(); loadGifs(gifQuery, { append: false }); }}
        >
          <Search size={15} />
          <input
            ref={gifInputRef}
            value={gifQuery}
            onChange={e => setGifQuery(e.target.value)}
            placeholder="Search GIPHY"
            aria-label="Search GIFs"
            autoFocus
            enterKeyHint="search"
          />
          {gifQuery && (
            <button type="button" className="wa-gif-clear" onClick={() => { setGifQuery(''); gifInputRef.current?.focus(); }} aria-label="Clear search">
              <X size={14} />
            </button>
          )}
          <button type="submit" className="wa-btn wa-btn--soft wa-gif-search__btn">Search</button>
        </form>
        <div className="wa-gif-meta">
          <span>{trimmedQuery ? `Results for “${trimmedQuery}”` : 'Trending on GIPHY'}{gifTotal ? ` · ${gifTotal > 499 ? '499+' : gifTotal}` : ''}</span>
        </div>
        {gifsLoading && !gifs.length ? (
          <p className="wa-empty wa-empty--pad">Loading GIFs…</p>
        ) : gifError && !gifs.length ? (
          <div className="wa-empty wa-empty--pad">
            <p>{gifError}</p>
            <button type="button" className="wa-btn wa-btn--soft wa-gif-retry" onClick={() => loadGifs(gifQuery, { append: false })}>Try again</button>
          </div>
        ) : gifs.length ? (
          <>
            <div className="wa-gif-grid">
              {gifs.map(gif => (
                <button
                  type="button"
                  key={gif.id || gif.url}
                  title={gif.title || 'GIF'}
                  onClick={() => {
                    setAttachment({ url: gif.url, kind: 'gif', name: gif.title || 'GIF' });
                    setEditing(null);
                    setGifOpen(false);
                  }}
                >
                  <img src={gif.preview || gif.url} alt={gif.title || 'GIF'} loading="lazy" />
                </button>
              ))}
            </div>
            {gifNext != null ? (
              <button
                type="button"
                className="wa-btn wa-btn--soft wa-gif-more"
                disabled={gifsLoading}
                onClick={() => loadGifs(gifQuery, { append: true })}
              >
                {gifsLoading ? 'Loading…' : 'Load more GIFs'}
              </button>
            ) : null}
          </>
        ) : (
          <p className="wa-empty wa-empty--pad">{trimmedQuery ? 'No GIFs found. Try different words.' : 'No trending GIFs right now.'}</p>
        )}
        <div className="wa-gif-attrib">
          <a href="https://giphy.com" target="_blank" rel="noopener noreferrer">Powered by GIPHY</a>
        </div>
      </ModalShell>
    );
  };

  const renderEmojiModal = () => {
    const list = searchEmojis(emojiQuery, emojiCat);
    return (
      <ModalShell title="Emojis" onClose={() => setEmojiOpen(false)}>
        <div className="wa-search wa-search--modal">
          <Search size={15} />
          <input
            ref={emojiInputRef}
            value={emojiQuery}
            onChange={e => setEmojiQuery(e.target.value)}
            placeholder="Search emojis (e.g. love, fire, cat)"
            aria-label="Search emojis"
            autoFocus
          />
          {emojiQuery && (
            <button type="button" className="wa-gif-clear" onClick={() => { setEmojiQuery(''); emojiInputRef.current?.focus(); }} aria-label="Clear emoji search">
              <X size={14} />
            </button>
          )}
        </div>
        <div className="wa-emoji-cats" role="tablist" aria-label="Emoji categories">
          <button
            type="button"
            role="tab"
            aria-selected={emojiCat === 'all'}
            className={`wa-emoji-cat${emojiCat === 'all' ? ' on' : ''}`}
            onClick={() => setEmojiCat('all')}
            title="All"
          >All</button>
          {EMOJI_CATEGORIES.map(cat => (
            <button
              type="button"
              role="tab"
              key={cat.id}
              aria-selected={emojiCat === cat.id}
              aria-label={cat.label}
              title={cat.label}
              className={`wa-emoji-cat${emojiCat === cat.id ? ' on' : ''}`}
              onClick={() => setEmojiCat(cat.id)}
            >{cat.icon}</button>
          ))}
        </div>
        {list.length ? (
          <div className="wa-emoji-grid">
            {list.map(({ char, keywords }, idx) => (
              <button
                type="button"
                key={`${char}-${idx}`}
                title={keywords.split(' ').slice(1).join(' ') || char}
                aria-label={keywords}
                onClick={() => insertEmoji(char)}
              >{char}</button>
            ))}
          </div>
        ) : (
          <p className="wa-empty wa-empty--pad">No emoji matches “{emojiQuery}”.</p>
        )}
      </ModalShell>
    );
  };

  const renderProfileModal = () => {
    const isProfileTab = profileTab === 'profile';
    return (
      <ModalShell
        title={isProfileTab ? 'Edit profile' : 'Chat settings'}
        onClose={() => setProfileOpen(false)}
        footer={isProfileTab ? (
          <button type="submit" form="wa-profile-form" className="wa-btn wa-btn--accent wa-btn--wide" disabled={pfSaving || pfAvatarBusy}>
            {pfSaving ? 'Saving…' : 'Save profile'}
          </button>
        ) : (
          <button type="submit" form="wa-settings-form" className="wa-btn wa-btn--accent wa-btn--wide" disabled={pfSaving}>
            {pfSaving ? 'Saving…' : 'Save settings'}
          </button>
        )}
      >
        <div className="wa-tabs wa-tabs--profile" role="tablist">
          <button type="button" role="tab" aria-selected={isProfileTab} className={isProfileTab ? 'on' : ''} onClick={() => { setProfileTab('profile'); setPfError(''); }}>Profile</button>
          <button type="button" role="tab" aria-selected={!isProfileTab} className={!isProfileTab ? 'on' : ''} onClick={() => { setProfileTab('settings'); setPfError(''); }}>Settings</button>
        </div>
        {pfError && <div className="wa-error" role="alert"><span>{pfError}</span></div>}
        {isProfileTab ? (
          <form id="wa-profile-form" onSubmit={saveProfile}>
            <div className="wa-pf-avatar">
              <span className="wa-avatar wa-avatar--pf">
                <img src={pfAvatar || avatarFor({ username: pfHandle || currentUser.username })} alt="Profile photo preview" />
              </span>
              <div className="wa-pf-avatar__actions">
                <input ref={avatarInput} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={e => uploadAvatar(e.target.files?.[0])} />
                <button type="button" className="wa-btn wa-btn--soft" onClick={() => avatarInput.current?.click()} disabled={pfAvatarBusy}>
                  <Camera size={14} /> {pfAvatarBusy ? 'Uploading…' : 'Change photo'}
                </button>
                <button type="button" className="wa-btn wa-btn--ghost" onClick={() => setPfAvatar('')} disabled={pfAvatarBusy || !pfAvatar}>
                  <RotateCcw size={13} /> Reset
                </button>
              </div>
            </div>
            <p className="wa-pf-hint">JPG, PNG, GIF or WebP up to 4 MB.</p>
            <div className="wa-pf-grid">
              <label className="wa-field">
                <span>Display name</span>
                <input value={pfName} onChange={e => setPfName(e.target.value)} maxLength={32} placeholder="Your name" required />
              </label>
              <label className="wa-field">
                <span>Handle</span>
                <div className="wa-pf-handle">
                  <i>@</i>
                  <input value={pfHandle} onChange={e => setPfHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} maxLength={20} placeholder="username" />
                </div>
              </label>
            </div>
            <label className="wa-field">
              <span>Pronouns</span>
              <input value={pfPronouns} onChange={e => setPfPronouns(e.target.value)} maxLength={24} placeholder="e.g. he/him" />
            </label>
            <div className="wa-pf-chips">
              {PRONOUN_PRESETS.map(p => (
                <button type="button" key={p} className={`wa-chip${pfPronouns === p ? ' on' : ''}`} onClick={() => setPfPronouns(pfPronouns === p ? '' : p)}>{p}</button>
              ))}
            </div>
            <label className="wa-field">
              <span>Bio <em>{pfBio.length}/350</em></span>
              <textarea value={pfBio} onChange={e => setPfBio(e.target.value.slice(0, 350))} rows={3} maxLength={350} placeholder="Say something about yourself" />
            </label>
          </form>
        ) : (
          <form id="wa-settings-form" onSubmit={saveChatSettings}>
            <div className="wa-field__label">Status</div>
            <div className="wa-pf-chips wa-pf-chips--status">
              {PRESENCE_OPTIONS.map(([id, label]) => (
                <button type="button" key={id} className={`wa-chip${presenceStatus === id ? ' on' : ''}`} onClick={() => setPresenceStatus(id)}>{label}</button>
              ))}
            </div>
            <label className="wa-field">
              <span>Status text</span>
              <input value={presenceText} onChange={e => setPresenceText(e.target.value)} maxLength={60} placeholder="What are you up to?" />
            </label>
            <label className="wa-toggle">
              <input type="checkbox" checked={allowRequests} onChange={e => setAllowRequests(e.target.checked)} />
              <span><strong>Allow friend requests</strong><em>Other people can add you from the Add people panel.</em></span>
            </label>
            <div className="wa-pf-note">
              Chatting as <strong>{currentUser.display_name || currentUser.username}</strong> on this device — no account needed. Your chats and profile are saved in this workspace.
            </div>
          </form>
        )}
      </ModalShell>
    );
  };

  // ---------- gates ----------
  if (!bootstrap) {
    return (
      <div className="page view-wrap">
        <div className="card wa-gate">{bootError || 'Connecting to chat…'}</div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="page view-wrap">
        <form className="wa-gate wa-gate--name" onSubmit={submitNameGate}>
          <span className="wa-gate__icon"><MessageCircle size={26} /></span>
          <h1>What should people call you?</h1>
          <p>No account needed — chat uses the name you enter here. You can change it later, along with your photo, pronouns and bio, from the profile card at the bottom of your chats.</p>
          <label className="wa-field wa-gate__field">
            <span>Your name</span>
            <input
              value={nameGate}
              onChange={e => { setNameGate(e.target.value); if (nameGateError) setNameGateError(''); }}
              placeholder="e.g. Omar"
              maxLength={32}
              autoFocus
            />
          </label>
          {nameGateError && <div className="wa-error" role="alert"><span>{nameGateError}</span></div>}
          <button type="submit" className="wa-btn wa-btn--accent wa-btn--wide" disabled={nameGateBusy || nameGate.trim().length < 2}>
            {nameGateBusy ? 'Starting chat…' : 'Start chatting'}
          </button>
        </form>
      </div>
    );
  }

  const activeGroup = active?.kind === 'group' ? groups.find(g => g.id === active.groupId) : null;
  const otherPerson = active?.kind === 'dm' ? memberById.get(String(active.otherUserId)) : null;
  const otherOnline = active?.kind === 'dm' && isOnline(presence, active.otherUserId);
  const othersTyping = typingUsers.filter(t => String(t.id || '') !== String(currentUser.id));
  const messageMap = new Map(messages.map(m => [String(m.id), m]));
  const activeIsGroup = active?.kind === 'group';
  let lastDay = '';

  return (
    <div className={`page view-wrap wa-page${active ? ' has-active' : ''}`}>
      <div className="wa-shell">
        {/* ---------------- Sidebar ---------------- */}
        <aside className="wa-side">
          <header className="wa-side__head">
            <div>
              <h1>Chats</h1>
              <p>{onlineMembers.length ? `${onlineMembers.length} ${onlineMembers.length === 1 ? 'person' : 'people'} online` : 'No one else online'}</p>
            </div>
            <div className="wa-side__tools">
              <button type="button" className="wa-iconbtn wa-iconbtn--accent" onClick={() => { setAddTab(onlineMembers.length ? 'online' : 'everyone'); setAddQuery(''); setAddOpen(true); }} aria-label="Add people" title="Add people">
                <UserPlus size={17} />
              </button>
              <button type="button" className="wa-iconbtn" onClick={() => { setGroupQuery(''); setGroupOpen(true); }} aria-label="New group chat" title="New group chat">
                <Users size={17} />
              </button>
            </div>
          </header>

          <div className="wa-search">
            <Search size={15} />
            <input value={convFilter} onChange={e => setConvFilter(e.target.value)} placeholder="Search chats" aria-label="Search chats" />
          </div>

          <div className="wa-convs">
            {visibleConversations.length ? visibleConversations.map(conv => (
              <button
                type="button"
                key={conv.key}
                className={`wa-conv${active?.channelId === conv.channelId ? ' on' : ''}`}
                onClick={() => openConversation(conv)}
              >
                <span className={`wa-avatar${conv.kind === 'group' ? ' wa-avatar--group' : ''}`}>
                  {conv.kind === 'group'
                    ? <Users size={18} />
                    : <img src={conv.avatarUrl} alt="" />}
                  {conv.kind === 'dm' && <StatusDot online={conv.online} />}
                </span>
                <span className="wa-conv__body">
                  <span className="wa-conv__top">
                    <strong>{conv.name}</strong>
                    <time>{fmtListTime(conv.time)}</time>
                  </span>
                  <span className="wa-conv__bottom">
                    <span className="wa-conv__preview">
                      {conv.preview ? `${conv.previewFromMe ? 'You: ' : (conv.kind === 'group' ? '' : '')}${conv.preview}` : (conv.kind === 'group' ? `${conv.memberCount} members` : 'Say hello')}
                    </span>
                  </span>
                </span>
              </button>
            )) : (
              <div className="wa-empty wa-empty--side">
                <MessageCircle size={22} />
                <p>{convFilter.trim() ? 'No chats match that search.' : 'No chats yet.'}</p>
                {!convFilter.trim() && <span>Tap the add-people button above to see who is online and start a conversation.</span>}
              </div>
            )}
          </div>

          <footer className="wa-me">
            <button type="button" className="wa-me__card" onClick={() => openProfileModal('profile')} title="Edit profile">
              <span className="wa-avatar wa-avatar--me">
                <img src={avatarFor(currentUser)} alt="" />
                <StatusDot online={(presence?.[currentUser.id]?.status || 'online') !== 'invisible'} />
              </span>
              <span className="wa-me__info">
                <strong>{currentUser.display_name || currentUser.username}</strong>
                <span>
                  @{currentUser.username}
                  {(currentUser.profile?.pronouns || currentUser.pronouns) ? ` · ${currentUser.profile?.pronouns || currentUser.pronouns}` : ''}
                </span>
              </span>
            </button>
            <button type="button" className="wa-iconbtn" onClick={() => openProfileModal('profile')} aria-label="Edit profile" title="Edit profile"><Pencil size={16} /></button>
            <button type="button" className="wa-iconbtn" onClick={() => openProfileModal('settings')} aria-label="Chat settings" title="Chat settings"><Settings size={17} /></button>
          </footer>
        </aside>

        {/* ---------------- Conversation pane ---------------- */}
        <section className="wa-pane">
          {!active ? (
            <div className="wa-welcome">
              <span className="wa-welcome__icon"><MessageCircle size={28} /></span>
              <h2>Your messages</h2>
              <p>Pick a chat on the left, or add someone new to start talking.</p>
              <button type="button" className="wa-btn wa-btn--accent" onClick={() => { setAddTab(onlineMembers.length ? 'online' : 'everyone'); setAddQuery(''); setAddOpen(true); }}>
                <UserPlus size={15} /> Add people
              </button>
            </div>
          ) : (
            <>
              <header className="wa-head">
                <button type="button" className="wa-iconbtn wa-back" onClick={closeConversation} aria-label="Back to chats"><ChevronLeft size={19} /></button>
                <span className={`wa-avatar${activeIsGroup ? ' wa-avatar--group' : ''}`}>
                  {activeIsGroup ? <Users size={18} /> : <img src={avatarFor(otherPerson, active.otherUserId || active.name)} alt="" />}
                  {!activeIsGroup && <StatusDot online={otherOnline} />}
                </span>
                <div className="wa-head__info">
                  <strong>{activeGroup?.name || active.name}</strong>
                  <span>
                    {othersTyping.length
                      ? 'typing…'
                      : activeIsGroup
                        ? `${(activeGroup?.memberIds || []).map(id => memberById.get(String(id))?.display_name || memberById.get(String(id))?.username).filter(Boolean).join(', ') || 'Group chat'}`
                        : (otherOnline ? (presence[active.otherUserId]?.text || 'online') : 'offline')}
                  </span>
                </div>
                {activeGroup && String(activeGroup.createdBy) === String(currentUser.id) && (
                  <button type="button" className="wa-iconbtn" onClick={renameGroup} aria-label="Rename group" title="Rename group"><Pencil size={16} /></button>
                )}
              </header>

              {error && (
                <div className="wa-error" role="alert">
                  <span>{error}</span>
                  <button type="button" onClick={() => setError('')} aria-label="Dismiss error"><X size={14} /></button>
                </div>
              )}

              <div className="wa-feed" ref={feedRef}>
                {messages.length ? messages.map(message => {
                  const own = String(message.user_id) === String(currentUser.id);
                  const author = { ...(message.author || {}), ...(memberById.get(String(message.user_id)) || {}) };
                  const quoted = message.reply_to_id ? messageMap.get(String(message.reply_to_id)) : null;
                  const reactions = Object.entries(message.reactions || {}).filter(([emoji, ids]) => emoji !== '__pinned' && Array.isArray(ids) && ids.length);
                  const day = fmtDay(message.created_at);
                  const showDay = day && day !== lastDay;
                  if (showDay) lastDay = day;
                  const hasMedia = Boolean(message.image_url || message.gif_url || message.file_url);
                  return (
                    <div key={message.id}>
                      {showDay && <div className="wa-daysep"><span>{day}</span></div>}
                      <article className={`wa-msg${own ? ' own' : ''}${message.deleted ? ' deleted' : ''}`}>
                        {!own && !activeIsGroup && <span className="wa-msg__spacer" />}
                        {!own && activeIsGroup && (
                          <img className="wa-msg__avatar" src={avatarFor(author, message.username)} alt="" />
                        )}
                        <div className="wa-msg__col">
                          <div className="wa-bubble">
                            {!own && activeIsGroup && !message.deleted && (
                              <div className="wa-bubble__author">{author.display_name || author.username || message.username}</div>
                            )}
                            {message.reply_to_id && !message.deleted && (
                              <div className="wa-quote">
                                <strong>{quoted ? (String(quoted.user_id) === String(currentUser.id) ? 'You' : (quoted.author?.display_name || quoted.username || 'User')) : 'Message'}</strong>
                                <span>{quoted ? (quoted.deleted ? 'This message was deleted' : (quoted.content || (quoted.file_url ? quoted.file_name || 'File' : (quoted.image_url || quoted.gif_url ? 'Photo' : '')))) : 'Original message unavailable'}</span>
                              </div>
                            )}
                            {message.deleted ? (
                              <p className="wa-deleted">This message was deleted</p>
                            ) : (
                              <>
                                {message.content && <p className="wa-text">{linkify(message.content)}</p>}
                                {(message.image_url || message.gif_url) && (
                                  <a className="wa-media" href={message.image_url || message.gif_url} target="_blank" rel="noopener noreferrer">
                                    <img src={message.image_url || message.gif_url} alt={message.gif_url ? 'GIF' : 'Shared image'} loading="lazy" />
                                    {message.gif_url && <span className="wa-media__tag">GIF</span>}
                                  </a>
                                )}
                                {message.file_url && (
                                  <a className="wa-file" href={message.file_url} target="_blank" rel="noopener noreferrer" download={message.file_name || undefined}>
                                    <span className="wa-file__icon"><FileText size={18} /></span>
                                    <span className="wa-file__info">
                                      <strong>{message.file_name || 'File'}</strong>
                                      <span>{(message.file_mime || '').split('/').pop() || 'file'}{message.file_size ? ` · ${fmtSize(message.file_size)}` : ''}</span>
                                    </span>
                                    <Download size={16} />
                                  </a>
                                )}
                              </>
                            )}
                            <div className="wa-meta">
                              {message.edited && !message.deleted && <span>edited</span>}
                              <time>{fmtTime(message.created_at)}</time>
                            </div>
                          </div>

                          {reactions.length > 0 && (
                            <div className="wa-reactions">
                              {reactions.map(([emoji, ids]) => {
                                const mine = ids.map(String).includes(String(currentUser.id));
                                return (
                                  <button
                                    type="button"
                                    key={emoji}
                                    className={`wa-react${mine ? ' on' : ''}`}
                                    title={`${ids.length} reaction${ids.length === 1 ? '' : 's'}`}
                                    onClick={() => toggleReaction(message, emoji)}
                                  >
                                    <span>{emoji}</span><span>{ids.length}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {!message.deleted && (
                          <div className="wa-msg__actions">
                            <button type="button" className="wa-act" onClick={() => setReactFor(reactFor === message.id ? null : message.id)} aria-label="React to message" title="React"><Smile size={14} /></button>
                            <button type="button" className="wa-act" onClick={() => startReply(message)} aria-label="Reply" title="Reply"><Reply size={14} /></button>
                            {own && message.content && <button type="button" className="wa-act" onClick={() => startEdit(message)} aria-label="Edit message" title="Edit"><Pencil size={13} /></button>}
                            {own && <button type="button" className="wa-act wa-act--danger" onClick={() => deleteMessage(message)} aria-label="Delete message" title="Delete"><Trash2 size={13} /></button>}
                          </div>
                        )}

                        {reactFor === message.id && (
                          <div className={`wa-reactpop${own ? ' own' : ''}`}>
                            {REACTION_EMOJIS.map(emoji => (
                              <button type="button" key={emoji} onClick={() => toggleReaction(message, emoji)} aria-label={`React with ${emoji}`}>{emoji}</button>
                            ))}
                          </div>
                        )}
                      </article>
                    </div>
                  );
                }) : (
                  <div className="wa-empty wa-empty--feed">
                    <MessageCircle size={22} />
                    <p>No messages yet.</p>
                    <span>Say hello to {activeGroup?.name || active.name}.</span>
                  </div>
                )}
              </div>

              <form className="wa-composer" onSubmit={sendMessage}>
                {(reply || editing) && (
                  <div className="wa-replybar">
                    <span className="wa-replybar__bar" />
                    <div className="wa-replybar__text">
                      <strong>{editing ? 'Editing message' : `Replying to ${String(reply?.user_id) === String(currentUser.id) ? 'yourself' : (reply?.author?.display_name || reply?.username || 'message')}`}</strong>
                      <span>{editing ? (editing.content || '') : (reply?.content || (reply?.file_url ? reply?.file_name || 'File' : 'Photo'))}</span>
                    </div>
                    <button type="button" className="wa-iconbtn" onClick={() => { if (editing) setDraft(''); setReply(null); setEditing(null); }} aria-label="Cancel"><X size={15} /></button>
                  </div>
                )}
                {attachment && (
                  <div className="wa-attachbar">
                    {attachment.kind === 'file' ? (
                      <span className="wa-attachbar__file"><FileText size={16} /> {attachment.name}{attachment.size ? ` · ${fmtSize(attachment.size)}` : ''}</span>
                    ) : (
                      <img className="wa-attachbar__img" src={attachment.url} alt="Attachment preview" />
                    )}
                    <button type="button" className="wa-iconbtn" onClick={() => setAttachment(null)} aria-label="Remove attachment"><X size={15} /></button>
                  </div>
                )}
                <div className="wa-composer__row">
                  <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={e => uploadFile(e.target.files?.[0])} />
                  <input ref={fileInput} type="file" hidden onChange={e => uploadFile(e.target.files?.[0])} />
                  <button type="button" className="wa-iconbtn" onClick={() => imageInput.current?.click()} disabled={uploading} aria-label="Attach image" title="Attach image"><ImagePlus size={19} /></button>
                  <button type="button" className="wa-iconbtn" onClick={() => fileInput.current?.click()} disabled={uploading} aria-label="Attach file" title="Attach file"><Paperclip size={18} /></button>
                  <button type="button" className="wa-iconbtn" onClick={openEmojiModal} aria-label="Emojis" title="Emojis"><Smile size={19} /></button>
                  <button type="button" className="wa-iconbtn wa-iconbtn--gif" onClick={openGifModal} aria-label="Choose GIF" title="GIF"><span className="wa-gif-glyph" aria-hidden="true">GIF</span></button>
                  <textarea
                    ref={draftRef}
                    rows={1}
                    value={draft}
                    onChange={e => onDraftChange(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        sendMessage();
                      }
                    }}
                    placeholder={editing ? 'Edit your message…' : uploading ? 'Uploading…' : `Message ${activeGroup?.name || active.name}`}
                    maxLength={1500}
                    aria-label="Message"
                  />
                  <button
                    type="submit"
                    className="wa-send"
                    disabled={sending || uploading || (!draft.trim() && !attachment)}
                    aria-label={editing ? 'Save edit' : 'Send message'}
                    title={editing ? 'Save edit' : 'Send'}
                  >
                    {editing ? <Check size={18} /> : <Send size={17} />}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>

      {addOpen && renderAddPanel()}
      {groupOpen && renderGroupModal()}
      {gifOpen && renderGifModal()}
      {emojiOpen && renderEmojiModal()}
      {profileOpen && renderProfileModal()}
    </div>
  );
}
