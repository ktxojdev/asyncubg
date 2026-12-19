const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROLE_ORDER = ['member', 'vip', 'trial_mod', 'mod', 'admin', 'co_owner', 'owner'];
const ROLE_META = {
  owner: { label: 'Owner', color: '#f87171', rank: 6 },
  co_owner: { label: 'Co-Owner', color: '#fb923c', rank: 5 },
  admin: { label: 'Admin', color: '#facc15', rank: 4 },
  mod: { label: 'Mod', color: '#38bdf8', rank: 3 },
  trial_mod: { label: 'Trial Mod', color: '#818cf8', rank: 2 },
  vip: { label: 'VIP', color: '#c084fc', rank: 1 },
  member: { label: 'Member', color: '#94a3b8', rank: 0 }
};

const SHOP_ITEMS = [
  // Avatar Frames / Effects
  { id: 'frame_aurora', category: 'frame', name: 'Aurora Ring', price: 75, preview: 'linear-gradient(135deg,#38bdf8,#818cf8,#c084fc)' },
  { id: 'frame_crimson', category: 'frame', name: 'Crimson Flame', price: 120, preview: 'linear-gradient(135deg,#f87171,#fb923c)' },
  { id: 'frame_emerald', category: 'frame', name: 'Cyber Mint', price: 90, preview: 'linear-gradient(135deg,#34d399,#06b6d4)' },
  { id: 'frame_gold', category: 'frame', name: 'Solar Gold', price: 200, preview: 'linear-gradient(135deg,#facc15,#f59e0b)' },
  // Colours
  { id: 'color_sky', category: 'color', name: 'Electric Sky', price: 50, value: '#38bdf8' },
  { id: 'color_violet', category: 'color', name: 'Neon Violet', price: 60, value: '#c084fc' },
  { id: 'color_rose', category: 'color', name: 'Rose Quartz', price: 80, value: '#fb7185' },
  { id: 'color_mint', category: 'color', name: 'Emerald', price: 100, value: '#34d399' },
  { id: 'color_ruby', category: 'color', name: 'Ruby', price: 150, value: '#ef4444' },
  { id: 'color_sapphire', category: 'color', name: 'Sapphire', price: 200, value: '#3b82f6' },
  { id: 'color_amethyst', category: 'color', name: 'Amethyst', price: 350, value: '#a855f7' },
  { id: 'color_gold', category: 'color', name: 'Rose Gold', price: 500, value: '#facc15' },
  // Titles
  { id: 'badge_early', category: 'badge', name: 'Day One', price: 60, value: 'Day One' },
  { id: 'badge_yapper', category: 'badge', name: 'Certified Yapper', price: 90, value: 'Certified Yapper' },
  { id: 'badge_locked', category: 'badge', name: 'Locked In', price: 110, value: 'Locked In' },
  { id: 'badge_dev', category: 'badge', name: 'Code Wizard', price: 140, value: 'Code Wizard' },
  { id: 'badge_goat', category: 'badge', name: 'GOAT', price: 250, value: 'GOAT' },
  // Title Colours
  { id: 'tcolor_sky', category: 'title_color', name: 'Sky Title', price: 120, value: '#38bdf8' },
  { id: 'tcolor_gold', category: 'title_color', name: 'Gold Title', price: 220, value: '#facc15' },
  { id: 'tcolor_rose', category: 'title_color', name: 'Rose Title', price: 160, value: '#fb7185' },
  // Backgrounds
  { id: 'bg_nebula', category: 'bg', name: 'Nebula Glass', price: 180, value: 'Nebula' },
  { id: 'bg_grid', category: 'bg', name: 'Midnight Grid', price: 240, value: 'Grid' },
  // Cursors
  { id: 'cur_crosshair', category: 'cursor', name: 'Neon Crosshair', price: 150, value: 'crosshair' },
  { id: 'cur_pointer', category: 'cursor', name: 'Plasma Pointer', price: 220, value: 'pointer' },
  // Pets
  { id: 'pet_cat', category: 'pet', name: 'Cyber Cat', price: 300, value: '🐱 Cyber Cat' },
  { id: 'pet_dragon', category: 'pet', name: 'Star Dragon', price: 500, value: '🐉 Star Dragon' },
  // Boosts
  { id: 'boost_2x_1h', category: 'boost', name: '2x Coins (1h)', price: 100, value: '2x_1h' },
  { id: 'boost_2x_24h', category: 'boost', name: '2x Coins (24h)', price: 350, value: '2x_24h' }
];

const CURATED_GIFS = [
  { id: 'g1', title: 'Cat Vibing', url: 'https://media.giphy.com/media/GeimqsH0TLDt4tScGw/giphy.gif' },
  { id: 'g2', title: 'Mind Blown', url: 'https://media.giphy.com/media/xT0xeJpnrWC4XWblEk/giphy.gif' },
  { id: 'g3', title: 'W Dance', url: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif' },
  { id: 'g4', title: 'Coding Fast', url: 'https://media.giphy.com/media/13HgwGsXF0aiGY/giphy.gif' },
  { id: 'g5', title: 'Thumbs Up', url: 'https://media.giphy.com/media/111ebonMs90YLu/giphy.gif' },
  { id: 'g6', title: 'Popcorn', url: 'https://media.giphy.com/media/pUeXcg80cO8I8/giphy.gif' },
  { id: 'g7', title: 'Fire', url: 'https://media.giphy.com/media/nrXif9YExO9EI/giphy.gif' },
  { id: 'g8', title: 'Laughing', url: 'https://media.giphy.com/media/10JhviFuU2gWD6/giphy.gif' }
];

const slowmodeTracker = new Map();
const presenceMap = new Map(); // userId -> { status: 'online'|'away'|'dnd'|'invisible', text: string, updatedAt: number }
const localSocial = new Map();

const LOCAL_CHAT_FILE = path.join(__dirname, '..', 'data', 'chat-local.json');
const LOCAL_UPLOAD_DIR = path.join(__dirname, '..', 'data', 'uploads');
const MAIN_USERS_FILE = path.join(__dirname, '..', 'data', 'users.json');
const localUsers = new Map(); // id -> local user record (no password material)
const localChannels = new Map(); // channelId -> channel record (DMs)
const localMessagesMap = new Map(); // channelId -> messages[]
let localMsgSeq = 2;
let localStoreLoaded = false;

function makeWelcomeMessage() {
  return {
    id: 1,
    channel_id: 'general',
    user_id: 'system',
    username: 'async',
    content: 'Welcome to Async Chat!',
    created_at: new Date().toISOString(),
    deleted: false,
    reactions: {},
    author: { id: 'system', username: 'async', display_name: 'Async', role: 'owner', avatar_url: 'https://api.dicebear.com/9.x/thumbs/svg?seed=async', avatar_frame: 'none', name_color: '#f8fafc', badge_title: 'Founder' }
  };
}

function syncMainUsersToLocal() {
  try {
    const raw = JSON.parse(fs.readFileSync(MAIN_USERS_FILE, 'utf8'));
    const list = Array.isArray(raw?.users) ? raw.users : (Array.isArray(raw) ? raw : []);
    for (const u of list) {
      if (!u?.id || !u?.username) continue;
      const uid = String(u.id);
      if (localUsers.has(uid)) continue;
      const uname = String(u.username).toLowerCase();
      const prof = u.data?.profile || {};
      const av = String(prof.avatar || u.avatar || '');
      localUsers.set(uid, {
        id: uid,
        username: uname,
        display_name: prof.displayName || u.displayName || u.username,
        email: '',
        role: u.role || 'member',
        avatar_url: av && !av.startsWith('data:') ? av : `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(uname)}`,
        avatar_frame: 'none',
        name_color: '#f8fafc',
        badge_title: '',
        bio: String(prof.bio || u.bio || '').slice(0, 350),
        coins: 100,
        streak: 1,
        owned_items: [],
        created_at: u.createdAt ? new Date(u.createdAt).toISOString() : new Date().toISOString(),
        last_seen_at: ''
      });
    }
  } catch {}
}

function ensureLocalStoreLoaded() {
  if (localStoreLoaded) return;
  localStoreLoaded = true;
  try {
    const raw = JSON.parse(fs.readFileSync(LOCAL_CHAT_FILE, 'utf8'));
    (raw.users || []).forEach(u => { if (u?.id) localUsers.set(String(u.id), u); });
    Object.entries(raw.social || {}).forEach(([uid, soc]) => localSocial.set(String(uid), soc));
    Object.entries(raw.channels || {}).forEach(([cid, ch]) => { if (ch?.id) localChannels.set(String(cid), ch); });
    Object.entries(raw.messages || {}).forEach(([cid, list]) => { if (Array.isArray(list)) localMessagesMap.set(String(cid), list); });
    let maxId = Number(raw.seq) || 1;
    for (const list of localMessagesMap.values()) {
      for (const m of list) maxId = Math.max(maxId, Number(m?.id) || 0);
    }
    localMsgSeq = maxId + 1;
  } catch {}
  syncMainUsersToLocal();
  if (!localMessagesMap.has('general')) localMessagesMap.set('general', [makeWelcomeMessage()]);
}

function persistLocalStore() {
  try {
    fs.mkdirSync(path.dirname(LOCAL_CHAT_FILE), { recursive: true });
    const payload = {
      users: Array.from(localUsers.values()),
      social: Object.fromEntries(localSocial.entries()),
      channels: Object.fromEntries(localChannels.entries()),
      messages: Object.fromEntries(localMessagesMap.entries()),
      seq: localMsgSeq,
      updatedAt: new Date().toISOString()
    };
    const tmp = `${LOCAL_CHAT_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload));
    fs.renameSync(tmp, LOCAL_CHAT_FILE);
  } catch {}
}

function findLocalMessage(id) {
  for (const [channelId, list] of localMessagesMap.entries()) {
    const index = list.findIndex(m => Number(m.id) === Number(id));
    if (index >= 0) return { channelId, list, index, msg: list[index] };
  }
  return null;
}

function localPublicUser(u) {
  const decoded = decodeBioAndProfile(u.bio, u);
  return {
    id: u.id,
    username: u.username,
    display_name: u.display_name || u.username,
    role: u.role || 'member',
    avatar_url: u.avatar_url || `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(u.username || 'user')}`,
    avatar_frame: u.avatar_frame || 'none',
    name_color: u.name_color || '#f8fafc',
    badge_title: u.badge_title || '',
    bio: decoded.bio || '',
    profile: decoded.profile,
    pronouns: decoded.profile?.pronouns || '',
    guest: Boolean(u.guest),
    coins: u.coins || 0,
    streak: u.streak || 1,
    banned: Boolean(u.banned),
    muted_until: u.muted_until || null,
    last_seen_at: u.last_seen_at || '',
    created_at: u.created_at || ''
  };
}

// ---------------------------------------------------------------------------
// Guest chat identities (local mode, no sign-in): a visitor is identified by
// the random id their browser keeps in localStorage (X-Async-Chat-Guest) and
// named after the site-wide visitor name they already entered (X-Async-Visitor-Name).
// ---------------------------------------------------------------------------
function readVisitorNameHeader(req) {
  const raw = String(req.headers['x-async-visitor-name'] || '');
  let name = raw;
  try { name = decodeURIComponent(raw); } catch { name = raw; }
  return name.replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 32);
}

function pickGuestHandle(displayName) {
  const base = String(displayName || '').toLowerCase().replace(/[^a-z0-9_]+/g, '').slice(0, 18) || 'guest';
  const taken = new Set(Array.from(localUsers.values()).map(u => String(u.username || '').toLowerCase()));
  if (!taken.has(base)) return base;
  let candidate = base;
  for (let i = 0; i < 25 && taken.has(candidate); i++) {
    candidate = `${base}${Math.floor(1000 + Math.random() * 9000)}`;
  }
  return taken.has(candidate) ? `guest${Date.now().toString(36).slice(-6)}` : candidate;
}

function guestTintFor(seed) {
  const tint = String(seed || 'guest').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  return `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(tint)}`;
}

function getOrCreateGuestUser(req) {
  const rawId = String(req.headers['x-async-chat-guest'] || '').trim();
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(rawId)) return null;
  ensureLocalStoreLoaded();
  const id = `guest_${rawId}`.slice(0, 72);
  const nowIso = new Date().toISOString();
  const visitorName = readVisitorNameHeader(req);
  let user = localUsers.get(id);
  if (!user) {
    const handle = pickGuestHandle(visitorName);
    const display = (visitorName || `Guest ${handle.slice(-4)}`).slice(0, 32);
    user = {
      id,
      username: handle,
      display_name: display,
      email: '',
      role: 'member',
      avatar_url: guestTintFor(id),
      avatar_frame: 'none',
      name_color: '#f8fafc',
      badge_title: '',
      bio: '',
      pronouns: '',
      guest: true,
      name_custom: false,
      coins: 100,
      streak: 1,
      owned_items: [],
      created_at: nowIso,
      last_seen_at: nowIso
    };
    localUsers.set(id, user);
  } else {
    // Keep following the site-wide visitor name until the person saves a custom name in chat.
    if (visitorName && !user.name_custom && user.display_name !== visitorName) {
      user.display_name = visitorName.slice(0, 32);
    }
    user.last_seen_at = nowIso;
  }
  persistLocalStore();
  return user;
}

function localMessagePreview(m) {
  if (!m) return '';
  if (m.deleted) return 'This message was deleted';
  if (m.content) return m.content;
  if (m.file_url) return m.file_name || 'File';
  if (m.image_url || m.gif_url) return 'Photo';
  return '';
}
const typingTracker = new Map(); // channelId -> Map(userId -> { name, expiresAt })
const webhookCache = new Map(); // channelId -> { id, token }
let raidModeEnabled = false;

function roleRank(role) {
  const idx = ROLE_ORDER.indexOf(role);
  return idx === -1 ? 0 : idx;
}

function getSecret() {
  return process.env.ASYNC_CHAT_SECRET || process.env.MIDNIGHT_AUTH_SECRET || 'async-chat-hmac-secret-2026';
}

function getClientIpHash(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const rawIp = fwd || req.socket?.remoteAddress || 'unknown';
  return crypto.createHash('sha256').update(rawIp + ':' + getSecret()).digest('hex').slice(0, 32);
}

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(pw, stored) {
  const [salt, origHash] = String(stored || '').split(':');
  if (!salt || !origHash) return false;
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(origHash, 'hex'));
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  if (token.startsWith('mn_')) {
    const raw = token.slice(3);
    const separator = raw.lastIndexOf('.');
    if (separator <= 0) return null;
    const data = raw.slice(0, separator);
    const signature = raw.slice(separator + 1);
    const mainSecret = process.env.MIDNIGHT_AUTH_SECRET || 'midnight-v4-stateless-hmac-key-9f8e7d6c5b4a';
    const expected = crypto.createHmac('sha256', mainSecret).update(data).digest('base64url');
    if (signature !== expected) return null;
    try {
      const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
      if (!payload?.id || !payload?.u) return null;
      return {
        ...payload,
        username: payload.u,
        display_name: payload.p?.dn || payload.u,
        role: payload.r || 'member',
        avatar_url: payload.p?.av || ''
      };
    } catch {
      return null;
    }
  }
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
  if (sig !== expected) return null;
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return { url, key, enabled: Boolean(url && key) };
}

async function sbRest(path, options = {}) {
  const { url, key, enabled } = getSupabaseConfig();
  if (!enabled) throw new Error('Supabase is not configured');

  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    Prefer: options.prefer || 'return=representation',
    ...(options.headers || {})
  };

  const res = await fetch(`${url}/rest/v1/${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  if (!res.ok) {
    throw new Error(json?.message || json?.error || `Supabase error (${res.status})`);
  }
  return json;
}

async function getAuthUser(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const decoded = verifyToken(token);
  if (!decoded || !decoded.id) {
    // No (valid) account token: visitors chat as themselves in local mode.
    if (getSupabaseConfig().enabled) return null;
    return getOrCreateGuestUser(req);
  }
  const username = String(decoded.username || decoded.u || 'user').trim();
  const fallbackUser = decoded.user || {
    id: decoded.id,
    username,
    display_name: decoded.display_name || username,
    role: decoded.role || 'member',
    avatar_url: decoded.avatar_url || `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(username)}`,
    coins: 100,
    streak: 1,
    owned_items: []
  };
  if (!getSupabaseConfig().enabled) {
    ensureLocalStoreLoaded();
    const nowIso = new Date().toISOString();
    const byId = localUsers.get(String(fallbackUser.id));
    const existing = byId || Array.from(localUsers.values()).find(u => String(u.username || '').toLowerCase() === username.toLowerCase());
    const merged = existing
      ? { ...existing, ...fallbackUser, id: existing.id, display_name: existing.display_name || fallbackUser.display_name, role: existing.role || fallbackUser.role, avatar_url: fallbackUser.avatar_url || existing.avatar_url, last_seen_at: nowIso }
      : { ...fallbackUser, created_at: nowIso, last_seen_at: nowIso };
    localUsers.set(String(merged.id), merged);
    persistLocalStore();
    return merged;
  }
  let rows = await sbRest(`async_users?id=eq.${encodeURIComponent(decoded.id)}&limit=1`);
  if (rows?.[0]) return rows[0];
  rows = await sbRest(`async_users?username=eq.${encodeURIComponent(username.toLowerCase())}&limit=1`);
  if (rows?.[0]) return rows[0];

  const created = await sbRest('async_users', {
    method: 'POST',
    body: {
      id: 'u_' + crypto.randomBytes(8).toString('hex'),
      username: username.toLowerCase().slice(0, 32),
      display_name: String(fallbackUser.display_name || username).slice(0, 32),
      password_hash: hashPassword(crypto.randomBytes(20).toString('hex')),
      role: String(fallbackUser.role || 'member'),
      avatar_url: String(fallbackUser.avatar_url || ''),
      avatar_frame: 'none',
      name_color: '#f8fafc',
      badge_title: '',
      bio: '',
      coins: 100,
      streak: 1,
      owned_items: []
    }
  });
  return created?.[0] || null;
}

const PROFILE_META_PREFIX = '__ASYNC_P1__';
const ALLOWED_PROFILE_FONTS = new Set([
  'default', 'Bungee', 'Caveat', 'Silkscreen', 'Pacifico',
  'Gochi Hand', 'Playfair Display', 'Press Start 2P', 'Space Mono'
]);
const ALLOWED_AVATAR_DECOS = new Set(['none', 'neon', 'flame', 'stars', 'petals', 'frost', 'prism', 'void']);
const ALLOWED_PROFILE_EFFECTS = new Set(['none', 'aurora', 'grid', 'confetti', 'sparkles', 'starfield']);

function sanitizeHexColor(v, fallback) {
  const s = String(v || '').trim();
  return /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : fallback;
}

function sanitizeBannerValue(v) {
  const s = String(v || '').trim().slice(0, 500);
  if (!s) return '';
  if (/^#[0-9a-f]{3,8}$/i.test(s)) return s;
  if (/^(linear-gradient|radial-gradient|repeating-linear-gradient|repeating-radial-gradient)\([^;{}<>]{1,420}\)$/i.test(s)) return s;
  if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return s;
  return '';
}

function sanitizeProfileObj(input, fallbackUser = {}) {
  const src = input && typeof input === 'object' ? input : {};
  const nsSrc = src.name_style && typeof src.name_style === 'object' ? src.name_style : {};
  const fallbackColor = sanitizeHexColor(fallbackUser.name_color, '#eef4ff');
  const rawTags = Array.isArray(src.name_tags) ? src.name_tags : [];
  const name_tags = rawTags
    .map(t => ({
      text: String(t?.text || '').replace(/[\r\n]/g, '').trim().slice(0, 14),
      color: sanitizeHexColor(t?.color, '#60a5fa')
    }))
    .filter(t => t.text)
    .slice(0, 2);

  let card_gradient = null;
  if (Array.isArray(src.card_gradient) && src.card_gradient.length >= 2) {
    card_gradient = [
      sanitizeHexColor(src.card_gradient[0], '#13244b'),
      sanitizeHexColor(src.card_gradient[1], '#070e21')
    ];
  }

  return {
    pronouns: String(src.pronouns || '').replace(/[\r\n]/g, '').trim().slice(0, 24),
    banner: sanitizeBannerValue(src.banner),
    card_gradient,
    name_style: {
      mode: nsSrc.mode === 'gradient' ? 'gradient' : 'solid',
      color: sanitizeHexColor(nsSrc.color, fallbackColor),
      color2: sanitizeHexColor(nsSrc.color2, '#60a5fa'),
      font: ALLOWED_PROFILE_FONTS.has(nsSrc.font) ? nsSrc.font : 'default',
      glow: Boolean(nsSrc.glow)
    },
    avatar_decoration: ALLOWED_AVATAR_DECOS.has(src.avatar_decoration)
      ? src.avatar_decoration
      : (ALLOWED_AVATAR_DECOS.has(fallbackUser.avatar_frame) ? fallbackUser.avatar_frame : 'none'),
    profile_effect: ALLOWED_PROFILE_EFFECTS.has(src.profile_effect) ? src.profile_effect : 'none',
    name_tags,
    friend_requests: src.friend_requests === 'closed' ? 'closed' : 'open',
    activity_scope: ['everyone', 'friends', 'nobody'].includes(src.activity_scope) ? src.activity_scope : 'everyone'
  };
}

function sanitizeSocialData(input) {
  const src = input && typeof input === 'object' ? input : {};
  const cleanIds = (ids, limit) => Array.from(new Set((Array.isArray(ids) ? ids : [])
    .map(id => String(id || '').trim().slice(0, 100))
    .filter(Boolean))).slice(0, limit);
  const groups = (Array.isArray(src.groups) ? src.groups : []).map(group => ({
    id: String(group?.id || '').trim().slice(0, 100),
    channelId: String(group?.channelId || '').trim().slice(0, 120),
    name: String(group?.name || '').trim().slice(0, 48),
    createdBy: String(group?.createdBy || '').trim().slice(0, 100),
    memberIds: cleanIds(group?.memberIds, 50),
    createdAt: Number(group?.createdAt) || Date.now()
  })).filter(group => group.id && group.channelId && group.name).slice(0, 100);
  return {
    friends: cleanIds(src.friends, 200),
    friendRequests: cleanIds(src.friendRequests, 100),
    outgoingRequests: cleanIds(src.outgoingRequests, 100),
    groups
  };
}

function decodeBioAndProfile(rawBio, user = {}) {
  const s = String(rawBio || '');
  if (s.startsWith(PROFILE_META_PREFIX)) {
    try {
      const parsed = JSON.parse(s.slice(PROFILE_META_PREFIX.length));
      const bioText = String(parsed.b || '').slice(0, 350);
      return {
        bio: bioText,
        profile: sanitizeProfileObj(parsed.p, user),
        social: sanitizeSocialData(parsed.s)
      };
    } catch {}
  }
  return { bio: s.slice(0, 350), profile: sanitizeProfileObj({}, user), social: sanitizeSocialData({}) };
}

function encodeBioAndProfile(bioText, profileObj, socialObj = {}) {
  const cleanBio = String(bioText || '').trim().slice(0, 350);
  const cleanProfile = sanitizeProfileObj(profileObj, {});
  const cleanSocial = sanitizeSocialData(socialObj);
  return PROFILE_META_PREFIX + JSON.stringify({ b: cleanBio, p: cleanProfile, s: cleanSocial });
}

function sanitizeUser(u) {
  if (!u) return null;
  const { bio, profile, social } = decodeBioAndProfile(u.bio, u);
  return {
    id: u.id,
    username: u.username,
    display_name: u.display_name,
    email: u.email || '',
    role: u.role,
    avatar_url: u.avatar_url,
    avatar_frame: u.avatar_frame,
    name_color: u.name_color,
    badge_title: u.badge_title,
    bio,
    profile,
    social,
    coins: u.coins,
    streak: u.streak,
    muted_until: u.muted_until,
    banned: u.banned,
    owned_items: Array.isArray(u.owned_items) ? u.owned_items : [],
    last_seen_at: u.last_seen_at
  };
}

function sanitizePublicUser(u) {
  if (!u) return null;
  // Local users arrive with bio/profile already decoded; only decode the
  // Supabase meta blob, otherwise the profile would be reset to defaults.
  if (typeof u.bio !== 'string' || !u.bio.startsWith(PROFILE_META_PREFIX)) {
    return {
      ...u,
      bio: u.bio || '',
      profile: sanitizeProfileObj(u.profile || {}, u)
    };
  }
  const { bio, profile } = decodeBioAndProfile(u.bio, u);
  return {
    ...u,
    bio,
    profile
  };
}

function registerAsyncChatRoutes(app) {
  // Check IP ban helper
  async function isIpBanned(ipHash) {
    const rows = await sbRest(`async_ip_bans?ip_hash=eq.${encodeURIComponent(ipHash)}&limit=1`);
    return rows && rows[0] ? rows[0] : null;
  }

  function getSocial(user) {
    if (!user) return sanitizeSocialData({});
    if (!getSupabaseConfig().enabled) {
      return sanitizeSocialData(localSocial.get(String(user.id)) || user.social);
    }
    return decodeBioAndProfile(user.bio, user).social;
  }

  async function saveSocial(user, social) {
    const clean = sanitizeSocialData(social);
    if (!getSupabaseConfig().enabled) {
      localSocial.set(String(user.id), clean);
      user.social = clean;
      persistLocalStore();
      return clean;
    }
    const decoded = decodeBioAndProfile(user.bio, user);
    const rows = await sbRest(`async_users?id=eq.${encodeURIComponent(user.id)}`, {
      method: 'PATCH',
      body: { bio: encodeBioAndProfile(decoded.bio, decoded.profile, clean) }
    });
    if (rows?.[0]) Object.assign(user, rows[0]);
    return clean;
  }

  async function getUsersByIds(ids) {
    const uniqueIds = Array.from(new Set(ids.map(id => String(id || '').trim()).filter(Boolean)));
    if (!uniqueIds.length) return [];
    if (!getSupabaseConfig().enabled) {
      ensureLocalStoreLoaded();
      return uniqueIds.map(id => localUsers.get(String(id))).filter(Boolean);
    }
    const filter = uniqueIds.map(id => encodeURIComponent(id)).join(',');
    return sbRest(`async_users?id=in.(${filter})&select=id,username,display_name,role,avatar_url,avatar_frame,name_color,badge_title,bio,coins,streak,last_seen_at`);
  }

  async function canAccessPrivateChannel(user, channelId) {
    if (channelId.startsWith('dm:')) {
      const participants = channelId.slice(3).split(':');
      return participants.length === 2 && participants.includes(String(user.id));
    }
    if (channelId.startsWith('group:')) {
      const social = getSocial(user);
      return social.groups.some(group => group.channelId === channelId && group.memberIds.includes(String(user.id)));
    }
    return true;
  }

  // Discord OAuth2 Login
  app.get('/api/async-chat/auth/discord', (req, res) => {
    const clientId = process.env.DISCORD_CLIENT_ID || '1568044650655387689';
    const clientSecret = process.env.DISCORD_CLIENT_SECRET;
    if (!clientSecret) {
      return res.status(503).send('<html><body style="background:#080c14;color:#f8fafc;font-family:Inter,sans-serif;padding:40px;text-align:center;"><h3>Discord OAuth not configured yet</h3><p>Add DISCORD_CLIENT_SECRET in Vercel and redirect URI <code>' + `${req.protocol}://${req.get('host')}/api/async-chat/auth/discord/callback` + '</code> in Discord Developer Portal -> OAuth2.</p><a href="/" style="color:#38bdf8;">Back to Async</a></body></html>');
    }
    const redirectUri = `${req.headers['x-forwarded-proto'] || req.protocol}://${req.headers['x-forwarded-host'] || req.get('host')}/api/async-chat/auth/discord/callback`;
    const authUrl = `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(clientId)}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&scope=identify`;
    res.redirect(authUrl);
  });

  app.get('/api/async-chat/auth/discord/callback', async (req, res) => {
    try {
      const code = String(req.query.code || '');
      const clientId = process.env.DISCORD_CLIENT_ID || '1568044650655387689';
      const clientSecret = process.env.DISCORD_CLIENT_SECRET;
      if (!code || !clientSecret) return res.redirect('/?chat_err=discord_config');
      const redirectUri = `${req.headers['x-forwarded-proto'] || req.protocol}://${req.headers['x-forwarded-host'] || req.get('host')}/api/async-chat/auth/discord/callback`;
      const tokRes = await fetch('https://discord.com/api/v10/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri
        })
      });
      const tokData = await tokRes.json();
      if (!tokData.access_token) return res.redirect('/?chat_err=discord_token');
      const meRes = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: `Bearer ${tokData.access_token}` }
      });
      const du = await meRes.json();
      if (!du || !du.id) return res.redirect('/?chat_err=discord_user');

      const usernameLower = String(du.username || `dc_${du.id}`).toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 20) || `dc_${du.id.slice(-6)}`;
      const av = du.avatar
        ? `https://cdn.discordapp.com/avatars/${du.id}/${du.avatar}.png?size=256`
        : `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(usernameLower)}`;
      const ipHash = getClientIpHash(req);

      // Check user's real role in the Async Discord server
      let syncedRole = (usernameLower === 'ktxoj' || usernameLower === 'ktxojdev') ? 'owner' : 'member';
      if (syncedRole !== 'owner' && process.env.DISCORD_BOT_TOKEN && process.env.DISCORD_GUILD_ID) {
        try {
          const dHeaders = { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}` };
          const [gMemRes, gRolesRes] = await Promise.all([
            fetch(`https://discord.com/api/v10/guilds/${process.env.DISCORD_GUILD_ID}/members/${du.id}`, { headers: dHeaders, signal: AbortSignal.timeout(4000) }).catch(() => null),
            fetch(`https://discord.com/api/v10/guilds/${process.env.DISCORD_GUILD_ID}/roles`, { headers: dHeaders, signal: AbortSignal.timeout(4000) }).catch(() => null)
          ]);
          if (gMemRes && gMemRes.ok && gRolesRes && gRolesRes.ok) {
            const gMem = await gMemRes.json();
            const gRoles = await gRolesRes.json();
            const roleNames = (gMem.roles || []).map(rid => (gRoles || []).find(r => r.id === rid)?.name || '').filter(Boolean);
            if (roleNames.some(n => /owner|founder/i.test(n))) syncedRole = 'owner';
            else if (roleNames.some(n => /co[- ]?owner/i.test(n))) syncedRole = 'co_owner';
            else if (roleNames.some(n => /admin/i.test(n))) syncedRole = 'admin';
            else if (roleNames.some(n => /mod|staff/i.test(n))) syncedRole = 'mod';
            else if (roleNames.some(n => /vip|booster/i.test(n))) syncedRole = 'vip';
          }
        } catch {}
      }

      const existing = await sbRest(`async_users?username=eq.${encodeURIComponent(usernameLower)}&limit=1`);
      let user = existing && existing[0];
      if (!user) {
        const created = await sbRest('async_users', {
          method: 'POST',
          body: {
            id: 'u_' + crypto.randomBytes(8).toString('hex'),
            username: usernameLower,
            display_name: du.global_name || du.username,
            password_hash: hashPassword(crypto.randomBytes(16).toString('hex')),
            role: syncedRole,
            avatar_url: av,
            avatar_frame: 'none',
            name_color: syncedRole === 'owner' ? '#f87171' : '#f8fafc',
            badge_title: syncedRole === 'owner' ? 'Founder' : '',
            bio: '',
            coins: 100,
            streak: 1,
            last_ip_hash: ipHash,
            owned_items: []
          }
        });
        user = created[0];
      } else {
        const patch = { avatar_url: av, display_name: du.global_name || du.username, last_ip_hash: ipHash };
        if (syncedRole !== 'member') patch.role = syncedRole;
        const updated = await sbRest(`async_users?id=eq.${encodeURIComponent(user.id)}`, {
          method: 'PATCH',
          body: patch
        });
        if (updated && updated[0]) user = updated[0];
      }
      const token = signToken({ id: user.id, username: user.username });
      res.redirect(`/?chat_token=${encodeURIComponent(token)}`);
    } catch {
      res.redirect('/?chat_err=discord_failed');
    }
  });

  // Current Session Check
  app.get('/api/async-chat/auth/me', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      return res.json({ user: user && !user.banned ? sanitizeUser(user) : null });
    } catch {
      return res.json({ user: null });
    }
  });

  // Email Verification Code (6-digit OTP via Resend or signed challenge)
  app.post('/api/async-chat/auth/send-code', async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const username = String(req.body?.username || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
      if (username && !/^[a-zA-Z0-9_.-]{3,20}$/.test(username)) {
        return res.status(400).json({ error: 'Username must be 3-20 characters (letters, numbers, _ . -).' });
      }
      const code = String(crypto.randomInt(100000, 999999));
      const challengeToken = signToken({
        kind: 'email_otp',
        email,
        code,
        exp: Date.now() + 10 * 60 * 1000
      });

      const resendKey = process.env.RESEND_API_KEY || '';
      if (resendKey) {
        const fromAddr = process.env.RESEND_FROM || 'Async <onboarding@resend.dev>';
        const mailRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${resendKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            from: fromAddr,
            to: [email],
            subject: `${code} is your Async verification code`,
            html: `<div style="font-family:Inter,system-ui,sans-serif;padding:24px;background:#09090b;color:#fafafa;border-radius:12px;">
              <h2 style="margin:0 0 8px;">async</h2>
              <p style="color:#a1a1aa;margin:0 0 18px;">Enter this 6-digit code to verify your email:</p>
              <div style="font-size:28px;font-weight:700;letter-spacing:8px;padding:14px 20px;background:#18181b;border:1px solid #27272a;border-radius:10px;display:inline-block;">${code}</div>
              <p style="color:#71717a;font-size:12px;margin:18px 0 0;">Expires in 10 minutes.</p>
            </div>`
          })
        });
        if (mailRes.ok) {
          return res.json({ ok: true, challengeToken, emailMode: 'sent' });
        }
      }
      return res.json({ ok: true, challengeToken, emailMode: 'preview', devCode: code });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/async-chat/auth/verify-code', async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const code = String(req.body?.code || '').trim();
      const challengeToken = String(req.body?.challengeToken || '').trim();
      const decoded = verifyToken(challengeToken);
      if (!decoded || decoded.kind !== 'email_otp') {
        return res.status(400).json({ error: 'Verification session expired. Request a new code.' });
      }
      if (Date.now() > Number(decoded.exp || 0)) {
        return res.status(400).json({ error: 'Verification code expired. Request a new code.' });
      }
      if (decoded.email !== email || decoded.code !== code) {
        return res.status(400).json({ error: 'Incorrect verification code.' });
      }
      const verifiedToken = signToken({ kind: 'email_verified', email, exp: Date.now() + 30 * 60 * 1000 });
      res.json({ ok: true, verifiedToken });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Register
  app.post('/api/async-chat/auth/register', async (req, res) => {
    try {
      const rawUser = String(req.body?.username || '').trim();
      const password = String(req.body?.password || '');
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!/^[a-zA-Z0-9_.-]{3,20}$/.test(rawUser)) {
        return res.status(400).json({ error: 'Username must be 3-20 characters (letters, numbers, _ . -).' });
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
      if (password.length < 4) {
        return res.status(400).json({ error: 'Password must be at least 4 characters.' });
      }

      const usernameLower = rawUser.toLowerCase();
      if (!getSupabaseConfig().enabled) {
        const isOwner = usernameLower === 'ktxoj' || usernameLower === 'ktxojdev';
        const localUser = {
          id: 'u_' + crypto.randomBytes(8).toString('hex'),
          username: usernameLower,
          display_name: rawUser,
          email: email || '',
          role: isOwner ? 'owner' : 'member',
          avatar_url: `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(usernameLower)}`,
          avatar_frame: 'none',
          name_color: isOwner ? '#f87171' : '#f8fafc',
          badge_title: isOwner ? 'Founder' : '',
          bio: '',
          coins: 100,
          streak: 1,
          owned_items: []
        };
        const token = signToken({ id: localUser.id, username: localUser.username, role: localUser.role, user: localUser });
        return res.json({ token, user: localUser });
      }

      const ipHash = getClientIpHash(req);
      const ipBan = await isIpBanned(ipHash);
      if (ipBan) return res.status(403).json({ error: `IP banned: ${ipBan.reason || 'Violation of rules'}` });

      const existing = await sbRest(`async_users?username=eq.${encodeURIComponent(usernameLower)}&limit=1`);
      if (existing && existing.length > 0) {
        return res.status(409).json({ error: 'Username is already taken.' });
      }

      const owners = await sbRest(`async_users?role=eq.owner&limit=1`);
      const ownerEnv = (process.env.ASYNC_OWNER || '').toLowerCase();
      const isOwner = usernameLower === 'ktxoj' || usernameLower === 'ktxojdev' || (ownerEnv && usernameLower === ownerEnv) || !owners || owners.length === 0;

      const userObj = {
        id: 'u_' + crypto.randomBytes(8).toString('hex'),
        username: usernameLower,
        display_name: rawUser,
        password_hash: hashPassword(password),
        role: isOwner ? 'owner' : 'member',
        avatar_url: `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(usernameLower)}`,
        avatar_frame: 'none',
        name_color: isOwner ? '#f87171' : '#f8fafc',
        badge_title: isOwner ? 'Founder' : '',
        bio: '',
        coins: 100,
        streak: 1,
        last_ip_hash: ipHash,
        owned_items: []
      };

      let created;
      if (email) {
        try {
          created = await sbRest('async_users', { method: 'POST', body: { ...userObj, email } });
        } catch (colErr) {
          const msg = String(colErr?.message || '');
          if (/email|column|schema cache/i.test(msg)) {
            created = await sbRest('async_users', { method: 'POST', body: userObj });
          } else {
            throw colErr;
          }
        }
      } else {
        created = await sbRest('async_users', { method: 'POST', body: userObj });
      }
      const user = created[0];

      // Referral bonus (+50 coins to referrer & new user)
      const refCode = String(req.body?.ref || '').trim().toLowerCase();
      if (refCode && refCode !== usernameLower) {
        const refRows = await sbRest(`async_users?username=eq.${encodeURIComponent(refCode)}&limit=1`).catch(() => []);
        if (refRows && refRows[0]) {
          sbRest(`async_users?id=eq.${encodeURIComponent(refRows[0].id)}`, {
            method: 'PATCH',
            body: { coins: (refRows[0].coins || 0) + 50 }
          }).catch(() => {});
          sbRest(`async_users?id=eq.${encodeURIComponent(user.id)}`, {
            method: 'PATCH',
            body: { coins: (user.coins || 100) + 50 }
          }).catch(() => {});
          user.coins = (user.coins || 100) + 50;
        }
      }

      const token = signToken({ id: user.id, username: user.username });
      res.json({ token, user: sanitizeUser(user) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Login
  app.post('/api/async-chat/auth/login', async (req, res) => {
    try {
      const usernameLower = String(req.body?.username || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      if (!getSupabaseConfig().enabled) {
        if (!usernameLower || password.length < 4) {
          return res.status(400).json({ error: 'Enter your username and password.' });
        }
        const isOwner = usernameLower === 'ktxoj' || usernameLower === 'ktxojdev';
        const localUser = {
          id: 'u_' + crypto.createHash('sha256').update(usernameLower).digest('hex').slice(0, 16),
          username: usernameLower,
          display_name: usernameLower,
          role: isOwner ? 'owner' : 'member',
          avatar_url: `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(usernameLower)}`,
          coins: 100,
          streak: 1,
          owned_items: []
        };
        const token = signToken({ id: localUser.id, username: localUser.username, role: localUser.role, user: localUser });
        return res.json({ token, user: localUser });
      }

      const ipHash = getClientIpHash(req);
      const ipBan = await isIpBanned(ipHash);
      if (ipBan) return res.status(403).json({ error: `IP banned: ${ipBan.reason || 'Violation of rules'}` });

      const rows = await sbRest(`async_users?username=eq.${encodeURIComponent(usernameLower)}&limit=1`);
      const user = rows && rows[0];
      if (!user || !verifyPassword(password, user.password_hash)) {
        return res.status(401).json({ error: 'Invalid username or password.' });
      }
      if (user.banned) {
        return res.status(403).json({ error: `Account banned: ${user.ban_reason || 'Violation of rules'}` });
      }

      // Daily login streak & +25 coins
      const now = new Date();
      const lastDaily = user.last_daily_at ? new Date(user.last_daily_at) : new Date(0);
      const hoursSince = (now - lastDaily) / (1000 * 60 * 60);
      const patch = { last_seen_at: now.toISOString(), last_ip_hash: ipHash };
      if (hoursSince >= 20) {
        patch.streak = hoursSince <= 48 ? (user.streak || 1) + 1 : 1;
        patch.coins = (user.coins || 0) + 25;
        patch.last_daily_at = now.toISOString();
      }

      const updated = await sbRest(`async_users?id=eq.${encodeURIComponent(user.id)}`, { method: 'PATCH', body: patch });
      const finalUser = updated[0] || user;
      const token = signToken({ id: finalUser.id, username: finalUser.username });
      res.json({ token, user: sanitizeUser(finalUser) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  const DEFAULT_LOCAL_CHANNELS = [
    { id: 'general', name: 'general', category: 'PUBLIC', topic: 'General Async community chat', slowmode_sec: 0, min_post_role: 'member', staff_only: false, sort_order: 1 },
    { id: 'games', name: 'games', category: 'PUBLIC', topic: 'Game recommendations & high scores', slowmode_sec: 0, min_post_role: 'member', staff_only: false, sort_order: 2 },
    { id: 'movies', name: 'movies', category: 'PUBLIC', topic: 'Movies & TV discussion', slowmode_sec: 0, min_post_role: 'member', staff_only: false, sort_order: 3 },
    { id: 'off-topic', name: 'off-topic', category: 'PUBLIC', topic: 'Anything else', slowmode_sec: 0, min_post_role: 'member', staff_only: false, sort_order: 4 }
  ];
  ensureLocalStoreLoaded();

  // Bootstrap (channels, members, roles, shop, current user)
  app.get('/api/async-chat/bootstrap', async (req, res) => {
    try {
      const sbOn = getSupabaseConfig().enabled;
      const [me, channels, members] = await Promise.all([
        getAuthUser(req).catch(() => null),
        sbOn ? sbRest('async_channels?order=sort_order.asc') : Promise.resolve([...DEFAULT_LOCAL_CHANNELS, ...Array.from(localChannels.values())]),
        sbOn ? sbRest('async_users?select=id,username,display_name,role,avatar_url,avatar_frame,name_color,badge_title,bio,coins,streak,banned,muted_until,last_seen_at&order=last_seen_at.desc&limit=200') : (syncMainUsersToLocal(), Promise.resolve(Array.from(localUsers.values()).map(localPublicUser)))
      ]);

      // Live Discord Guild channels, categories, roles & members when DISCORD_BOT_TOKEN + DISCORD_GUILD_ID are set
      let liveDiscordChannels = null;
      let liveDiscordMembers = null;
      let liveDiscordRoles = {};
      if (process.env.DISCORD_BOT_TOKEN && process.env.DISCORD_GUILD_ID) {
        const dHeaders = { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}` };
        const [dChRes, dRoleRes, dMemRes] = await Promise.all([
          fetch(`https://discord.com/api/v10/guilds/${process.env.DISCORD_GUILD_ID}/channels`, { headers: dHeaders, signal: AbortSignal.timeout(5000) }).catch(() => null),
          fetch(`https://discord.com/api/v10/guilds/${process.env.DISCORD_GUILD_ID}/roles`, { headers: dHeaders, signal: AbortSignal.timeout(5000) }).catch(() => null),
          fetch(`https://discord.com/api/v10/guilds/${process.env.DISCORD_GUILD_ID}/members?limit=100`, { headers: dHeaders, signal: AbortSignal.timeout(5000) }).catch(() => null)
        ]);

        if (dRoleRes && dRoleRes.ok) {
          const rList = await dRoleRes.json();
          (rList || []).forEach(r => {
            const hex = r.color ? '#' + r.color.toString(16).padStart(6, '0') : '#94a3b8';
            liveDiscordRoles[r.id] = { id: r.id, name: r.name, color: hex, position: r.position || 0 };
          });
        }

        if (dChRes && dChRes.ok) {
          const dChans = await dChRes.json();
          const catMap = {};
          (dChans || []).filter(c => c.type === 4).forEach(c => {
            catMap[c.id] = { name: String(c.name || 'PUBLIC').toUpperCase(), pos: c.position || 0 };
          });
          liveDiscordChannels = (dChans || [])
            .filter(c => c.type === 0 || c.type === 5)
            .sort((a, b) => {
              const ca = catMap[a.parent_id]?.pos ?? 99;
              const cb = catMap[b.parent_id]?.pos ?? 99;
              return ca !== cb ? ca - cb : (a.position || 0) - (b.position || 0);
            })
            .map((dc, idx) => {
              const catName = catMap[dc.parent_id]?.name || 'PUBLIC';
              const minPostRole = (catName === 'INFO' || catName === 'DROPS')
                ? 'admin'
                : (catName === 'CODE' ? 'trial_mod' : 'member');
              return {
                id: dc.id,
                name: dc.name,
                category: catName,
                topic: dc.topic || '',
                slowmode_sec: Math.min(300, dc.rate_limit_per_user || 0),
                min_post_role: minPostRole,
                staff_only: catName === 'CODE',
                sort_order: idx + 1
              };
            });
        }

        if (dMemRes && dMemRes.ok) {
          const mList = await dMemRes.json();
          liveDiscordMembers = (Array.isArray(mList) ? mList : []).map(dm => {
            const u = dm.user || {};
            const mRoles = (dm.roles || []).map(rid => liveDiscordRoles[rid]).filter(Boolean).sort((a, b) => b.position - a.position);
            const topRole = mRoles[0];
            const isAdminPerm = topRole && /owner|founder|admin|mod|staff|dev/i.test(topRole.name);
            const mappedRole = topRole && /owner|founder/i.test(topRole.name)
              ? 'owner'
              : (topRole && /admin/i.test(topRole.name) ? 'admin' : (isAdminPerm ? 'mod' : (u.bot ? 'vip' : 'member')));
            const av = u.avatar
              ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=128`
              : `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(u.username || u.id)}`;
            return {
              id: u.id,
              username: u.username || u.id,
              display_name: dm.nick || u.global_name || u.username || 'User',
              role: mappedRole,
              discord_role_name: topRole ? topRole.name : (u.bot ? 'Bot' : 'Member'),
              avatar_url: av,
              avatar_frame: 'none',
              name_color: topRole && topRole.color !== '#94a3b8' ? topRole.color : '#f8fafc',
              badge_title: topRole ? topRole.name : (u.bot ? 'BOT' : ''),
              bio: '',
              coins: 0,
              streak: 1
            };
          });
        }
      }

      if (me) {
        sbRest(`async_users?id=eq.${encodeURIComponent(me.id)}`, {
          method: 'PATCH',
          body: { last_seen_at: new Date().toISOString() }
        }).catch(() => {});
      }

      const mergedMembers = [...(members || [])].map(sanitizePublicUser);
      if (liveDiscordMembers && liveDiscordMembers.length) {
        const existingNames = new Set(mergedMembers.map(m => String(m.username || '').toLowerCase()));
        for (const dm of liveDiscordMembers) {
          if (!existingNames.has(String(dm.username || '').toLowerCase())) {
            mergedMembers.push(sanitizePublicUser(dm));
          }
        }
      }
      const sortedMembers = mergedMembers.sort((a, b) => roleRank(b.role) - roleRank(a.role));
      const allChans = channels || [];
      const rawPublicChannels = liveDiscordChannels && liveDiscordChannels.length
        ? liveDiscordChannels
        : allChans.filter(c => c.category !== 'DM');
      const isViewerStaff = me && roleRank(me.role) >= roleRank('trial_mod');
      const publicChannels = rawPublicChannels.filter(c => !c.staff_only && c.category !== 'CODE' ? true : isViewerStaff);
      const dms = me
        ? allChans.filter(c => c.category === 'DM' &&
          String(c.id).startsWith('dm:') &&
          String(c.id).slice(3).split(':').includes(String(me.id)))
        : [];
      const social = getSocial(me);
      const memberById = new Map((members || []).map(member => [String(member.id), sanitizePublicUser(member)]));
      const friends = social.friends.map(id => memberById.get(id)).filter(Boolean);
      const friendRequests = social.friendRequests.map(id => memberById.get(id)).filter(Boolean);
      const presenceObj = {};
      const nowMs = Date.now();
      for (const [uid, p] of presenceMap.entries()) {
        if (nowMs - (p.updatedAt || 0) < 60000) {
          presenceObj[uid] = p;
        }
      }
      // Also mark any Supabase user active within the last 60 seconds as online
      (members || []).forEach(u => {
        if (!presenceObj[u.id] && u.last_seen_at && (nowMs - new Date(u.last_seen_at).getTime() < 60000)) {
          presenceObj[u.id] = { status: 'online', text: '', updatedAt: new Date(u.last_seen_at).getTime() };
        }
      });
      if (me) {
        const cur = presenceMap.get(me.id) || { status: 'online', text: '', updatedAt: nowMs };
        cur.updatedAt = nowMs;
        presenceMap.set(me.id, cur);
        presenceObj[me.id] = cur;
      }
      const previews = {};
      if (!sbOn && me) {
        for (const conv of [...dms, ...(social.groups || []).map(group => ({ id: group.channelId }))]) {
          const list = localMessagesMap.get(String(conv.id)) || [];
          const last = list.length ? list[list.length - 1] : null;
          if (last) {
            previews[conv.id] = {
              content: localMessagePreview(last).slice(0, 120),
              created_at: last.created_at,
              username: last.username,
              user_id: last.user_id,
              hasMedia: Boolean(last.image_url || last.gif_url || last.file_url)
            };
          }
        }
      }
      res.json({
        user: sanitizeUser(me),
        channels: publicChannels.filter(c => c.category !== 'DM' && c.category !== 'GROUP'),
        dms,
        previews,
        groups: social.groups,
        friends,
        friendRequests,
        members: sortedMembers,
        discordRoles: liveDiscordRoles,
        presence: presenceObj,
        raidMode: raidModeEnabled,
        roles: ROLE_META,
        roleOrder: ROLE_ORDER,
        shopItems: SHOP_ITEMS
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Fetch messages (live Discord bridge for Discord channel IDs, or Supabase for DMs/local)
  app.get('/api/async-chat/messages', async (req, res) => {
    try {
      const channel = String(req.query.channel || 'general');
      const since = parseInt(req.query.since || '0', 10) || 0;
      if (channel.startsWith('dm:') || channel.startsWith('group:')) {
        const user = await getAuthUser(req);
        if (!user) return res.status(401).json({ error: 'Sign in to open this conversation.' });
        if (!await canAccessPrivateChannel(user, channel)) {
          return res.status(403).json({ error: 'You are not a member of this conversation.' });
        }
      }

      if (/^\d{15,22}$/.test(channel) && process.env.DISCORD_BOT_TOKEN) {
        const dRes = await fetch(`https://discord.com/api/v10/channels/${channel}/messages?limit=50`, {
          headers: { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}` },
          signal: AbortSignal.timeout(6000)
        });
        if (!dRes.ok) {
          return res.status(502).json({ error: `Discord API returned ${dRes.status}` });
        }
        const dMsgs = await dRes.json();
        const enriched = (Array.isArray(dMsgs) ? dMsgs : []).reverse().map(m => {
          const av = m.author?.avatar
            ? `https://cdn.discordapp.com/avatars/${m.author.id}/${m.author.avatar}.png?size=128`
            : `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(m.author?.username || 'user')}`;
          const imgAtts = (m.attachments || [])
            .filter(a => (a.content_type || '').startsWith('image/') || /\.(png|jpe?g|gif|webp)$/i.test(a.filename || ''))
            .map(a => a.url);
          const embedImgs = (m.embeds || [])
            .map(e => e.image?.url || e.thumbnail?.url)
            .filter(Boolean);
          const stickerImgs = (m.sticker_items || [])
            .map(s => `https://media.discordapp.net/stickers/${s.id}.png?size=160`);
          const mediaUrls = [...new Set([...imgAtts, ...embedImgs, ...stickerImgs])];
          const reactObj = {};
          (m.reactions || []).forEach(r => {
            const em = r.emoji?.name || '👍';
            reactObj[em] = Array.from({ length: r.count || 1 }, (_, i) => `d_${i}`);
          });
          const embedText = (m.embeds || []).map(e => [e.title, e.description].filter(Boolean).join('\n')).filter(Boolean).join('\n');
          let rawContent = [m.content || '', embedText].filter(Boolean).join('\n');
          let dispName = m.author?.global_name || m.author?.username || 'Discord User';
          let isBridgeBot = Boolean(m.author?.bot && !m.webhook_id);
          if (isBridgeBot) {
            const pref = rawContent.match(/^\*\*([^*]{1,32})\*\*:\s*([\s\S]*)$/);
            if (pref) {
              dispName = pref[1];
              rawContent = pref[2];
              isBridgeBot = false;
            }
          }
          return {
            id: m.id,
            channel_id: channel,
            user_id: m.author?.id || 'discord',
            username: dispName,
            content: rawContent,
            image_url: mediaUrls[0] || null,
            media_urls: mediaUrls,
            gif_url: null,
            reply_to_id: m.referenced_message?.id || null,
            reply_preview: m.referenced_message ? {
              username: m.referenced_message.author?.global_name || m.referenced_message.author?.username || 'User',
              content: m.referenced_message.content || '[Media]'
            } : null,
            created_at: m.timestamp,
            edited: Boolean(m.edited_timestamp),
            deleted: false,
            reactions: reactObj,
            author: {
              id: m.author?.id || 'discord',
              username: dispName,
              display_name: dispName,
              role: isBridgeBot ? 'mod' : 'member',
              avatar_url: av,
              avatar_frame: 'none',
              name_color: '#f8fafc',
              badge_title: isBridgeBot ? 'BOT' : ''
            }
          };
        });
        const tMap = typingTracker.get(channel);
        const typingUsers = [];
        if (tMap) {
          const nowT = Date.now();
          for (const [uid, info] of tMap.entries()) {
            if (info.expiresAt > nowT) typingUsers.push(info.name);
            else tMap.delete(uid);
          }
        }
        return res.json({ messages: enriched, typingUsers });
      }

      if (!getSupabaseConfig().enabled) {
        ensureLocalStoreLoaded();
        const list = (localMessagesMap.get(channel) || []).filter(m => !since || m.id > since);
        const typingUsers = [];
        const track = typingTracker.get(channel);
        if (track) {
          const nowMs = Date.now();
          for (const [uid, t] of track.entries()) {
            if (t.expiresAt > nowMs) typingUsers.push({ id: uid, name: t.name });
          }
        }
        return res.json({ messages: list, typingUsers });
      }

      const filter = since > 0
        ? `channel_id=eq.${encodeURIComponent(channel)}&id=gt.${since}&order=id.asc&limit=100`
        : `channel_id=eq.${encodeURIComponent(channel)}&deleted=eq.false&order=id.desc&limit=60`;

      const [msgs, users] = await Promise.all([
        sbRest(`async_messages?${filter}`),
        sbRest('async_users?select=id,username,display_name,role,avatar_url,avatar_frame,name_color,badge_title,bio')
      ]);

      const userMap = {};
      (users || []).forEach(u => { userMap[u.id] = sanitizePublicUser(u); });

      const ordered = since > 0 ? (msgs || []) : (msgs || []).reverse();
      const enriched = ordered.map(m => ({
        ...m,
        author: userMap[m.user_id] || {
          id: m.user_id,
          username: m.username,
          display_name: m.username,
          role: 'member',
          avatar_url: `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(m.username)}`,
          avatar_frame: 'none',
          name_color: '#f8fafc',
          badge_title: ''
        }
      }));

      res.json({ messages: enriched });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Post message
  app.post('/api/async-chat/messages', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'Sign in required to send messages.' });
      if (user.banned) return res.status(403).json({ error: 'Your account is banned.' });

      const sbOn = getSupabaseConfig().enabled;
      const ipHash = getClientIpHash(req);
      const ipBan = sbOn ? await isIpBanned(ipHash).catch(() => false) : false;
      if (ipBan) return res.status(403).json({ error: 'Your IP is banned from chat.' });

      if (user.muted_until && new Date(user.muted_until) > new Date()) {
        return res.status(403).json({ error: `You are timed out until ${new Date(user.muted_until).toLocaleString()}.` });
      }

      if (raidModeEnabled && roleRank(user.role) < roleRank('vip')) {
        return res.status(403).json({ error: 'Raid mode is active — only VIP & Staff can post right now.' });
      }

      const channelId = String(req.body?.channel_id || 'general');
      if (channelId.startsWith('dm:') || channelId.startsWith('group:')) {
        if (!await canAccessPrivateChannel(user, channelId)) {
          return res.status(403).json({ error: 'You are not a member of this conversation.' });
        }
      }

      if (!sbOn) {
        ensureLocalStoreLoaded();
        const content = String(req.body?.content || '').trim().slice(0, 1500);
        const cleanUrl = (value) => {
          const raw = String(value || '').trim();
          if (!raw) return null;
          if (raw.startsWith('/api/async-chat/media/') || /^https?:\/\//i.test(raw)) return raw.slice(0, 600);
          return null;
        };
        const imageUrl = cleanUrl(req.body?.image_url);
        const gifUrl = cleanUrl(req.body?.gif_url);
        const fileUrl = cleanUrl(req.body?.file_url);
        if (!content && !imageUrl && !gifUrl && !fileUrl) {
          return res.status(400).json({ error: 'Message cannot be empty.' });
        }
        let replyToId = Number(req.body?.reply_to_id) || null;
        if (replyToId && !(localMessagesMap.get(channelId) || []).some(m => Number(m.id) === replyToId)) replyToId = null;
        const msg = {
          id: localMsgSeq++,
          channel_id: channelId,
          user_id: user.id,
          username: user.username,
          content,
          created_at: new Date().toISOString(),
          deleted: false,
          edited: false,
          reactions: {},
          reply_to_id: replyToId,
          image_url: imageUrl,
          gif_url: gifUrl,
          file_url: fileUrl,
          file_name: fileUrl ? String(req.body?.file_name || 'File').slice(0, 120) : null,
          file_size: fileUrl ? (Number(req.body?.file_size) || 0) : 0,
          file_mime: fileUrl ? String(req.body?.file_mime || 'application/octet-stream').slice(0, 80) : null,
          author: localPublicUser(user)
        };
        const list = localMessagesMap.get(channelId) || [];
        list.push(msg);
        if (list.length > 300) list.splice(0, list.length - 300);
        localMessagesMap.set(channelId, list);
        persistLocalStore();
        return res.json({ message: msg });
      }

      // If posting into a live Discord channel ID, enforce category/role perms & forward directly to Discord
      if (/^\d{15,22}$/.test(channelId) && process.env.DISCORD_BOT_TOKEN) {
        if (process.env.DISCORD_GUILD_ID) {
          try {
            const dHeaders = { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}` };
            const chList = await (await fetch(`https://discord.com/api/v10/guilds/${process.env.DISCORD_GUILD_ID}/channels`, { headers: dHeaders, signal: AbortSignal.timeout(4000) })).json();
            const targetCh = Array.isArray(chList) ? chList.find(c => c.id === channelId) : null;
            const parentCat = targetCh && targetCh.parent_id ? chList.find(c => c.id === targetCh.parent_id) : null;
            const catUpper = String(parentCat?.name || 'PUBLIC').toUpperCase();
            const reqRole = (catUpper === 'INFO' || catUpper === 'DROPS') ? 'admin' : (catUpper === 'CODE' ? 'trial_mod' : 'member');
            if (roleRank(user.role) < roleRank(reqRole)) {
              return res.status(403).json({ error: `Only ${ROLE_META[reqRole]?.label || reqRole}+ can post in #${targetCh?.name || 'this channel'}.` });
            }
          } catch {}
        }
        let content = String(req.body?.content || '').trim().slice(0, 1500);
        const media = req.body?.image_url || req.body?.gif_url || '';
        if (content && process.env.DISCORD_GUILD_ID) {
          try {
            const dHeaders = { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}` };
            const [mRes, cRes] = await Promise.all([
              content.includes('@') ? fetch(`https://discord.com/api/v10/guilds/${process.env.DISCORD_GUILD_ID}/members?limit=100`, { headers: dHeaders, signal: AbortSignal.timeout(4000) }).catch(() => null) : null,
              content.includes('#') ? fetch(`https://discord.com/api/v10/guilds/${process.env.DISCORD_GUILD_ID}/channels`, { headers: dHeaders, signal: AbortSignal.timeout(4000) }).catch(() => null) : null
            ]);
            if (mRes && mRes.ok) {
              const mems = await mRes.json();
              content = content.replace(/@([a-zA-Z0-9_.-]+)/g, (full, uname) => {
                const hit = (mems || []).find(m =>
                  String(m.user?.username || '').toLowerCase() === uname.toLowerCase() ||
                  String(m.user?.global_name || '').toLowerCase() === uname.toLowerCase()
                );
                return hit ? `<@${hit.user.id}>` : full;
              });
            }
            if (cRes && cRes.ok) {
              const chans = await cRes.json();
              content = content.replace(/#([a-zA-Z0-9_-]+)/g, (full, cname) => {
                const hit = (chans || []).find(c => {
                  const stripped = String(c.name || '').replace(/^[^a-zA-Z0-9]+/, '').toLowerCase();
                  return String(c.name || '').toLowerCase() === cname.toLowerCase() || stripped === cname.toLowerCase();
                });
                return hit ? `<#${hit.id}>` : full;
              });
            }
          } catch {}
        }
        const textOut = [content, media].filter(Boolean).join('\n');
        if (!textOut) return res.status(400).json({ error: 'Message cannot be empty.' });

        // Prefer Discord Webhook so Discord shows the user's real name & avatar instead of the bot name
        let dPost = null;
        const isReply = Boolean(req.body?.reply_to_id && /^\d{15,22}$/.test(String(req.body.reply_to_id)));
        if (!isReply) {
          try {
            let wh = webhookCache.get(channelId);
            if (!wh) {
              const dHeaders = { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}`, 'Content-Type': 'application/json' };
              const whListRes = await fetch(`https://discord.com/api/v10/channels/${channelId}/webhooks`, { headers: dHeaders, signal: AbortSignal.timeout(4000) });
              if (whListRes.ok) {
                const list = await whListRes.json();
                wh = (list || []).find(w => w.token && w.name === 'async-bridge') || (list || []).find(w => w.token);
              }
              if (!wh) {
                const whCreateRes = await fetch(`https://discord.com/api/v10/channels/${channelId}/webhooks`, {
                  method: 'POST',
                  headers: dHeaders,
                  body: JSON.stringify({ name: 'async-bridge' }),
                  signal: AbortSignal.timeout(4000)
                });
                if (whCreateRes.ok) wh = await whCreateRes.json();
              }
              if (wh && wh.id && wh.token) webhookCache.set(channelId, { id: wh.id, token: wh.token });
            }
            if (wh && wh.id && wh.token) {
              dPost = await fetch(`https://discord.com/api/v10/webhooks/${wh.id}/${wh.token}?wait=true`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  username: (user.display_name || user.username || 'User').slice(0, 80),
                  avatar_url: /^https?:\/\//i.test(user.avatar_url || '') ? user.avatar_url : undefined,
                  content: textOut
                }),
                signal: AbortSignal.timeout(6000)
              });
            }
          } catch {}
        }

        if (!dPost || !dPost.ok) {
          const payload = {
            content: `**${user.display_name || user.username}**: ${textOut}`
          };
          if (isReply) {
            payload.message_reference = { message_id: String(req.body.reply_to_id) };
          }
          dPost = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
            method: 'POST',
            headers: {
              Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(6000)
          });
        }
        if (!dPost.ok) {
          const errTxt = await dPost.text();
          return res.status(502).json({ error: `Discord send failed (${dPost.status}): ${errTxt.slice(0, 120)}` });
        }
        const dm = await dPost.json();
        return res.json({
          message: {
            id: dm.id,
            channel_id: channelId,
            user_id: user.id,
            username: user.username,
            content: dm.content,
            created_at: dm.timestamp,
            reactions: {},
            author: sanitizeUser(user)
          },
          coins: user.coins || 0
        });
      }

      const chRows = await sbRest(`async_channels?id=eq.${encodeURIComponent(channelId)}&limit=1`);
      const channel = chRows && chRows[0];
      if (!channel) return res.status(404).json({ error: 'Channel not found.' });

      if (roleRank(user.role) < roleRank(channel.min_post_role)) {
        return res.status(403).json({ error: `Only ${ROLE_META[channel.min_post_role]?.label || channel.min_post_role}+ can post in #${channel.name}.` });
      }

      // Slowmode check (trial_mod+ bypasses)
      if (channel.slowmode_sec > 0 && roleRank(user.role) < roleRank('trial_mod')) {
        const key = `${user.id}:${channelId}`;
        const lastAt = slowmodeTracker.get(key) || 0;
        const diffSec = (Date.now() - lastAt) / 1000;
        if (diffSec < channel.slowmode_sec) {
          return res.status(429).json({ error: `Slowmode active: wait ${Math.ceil(channel.slowmode_sec - diffSec)}s.` });
        }
        slowmodeTracker.set(key, Date.now());
      }

      const content = String(req.body?.content || '').trim().slice(0, 1500);
      const imageUrl = req.body?.image_url ? String(req.body.image_url).slice(0, 500) : null;
      const gifUrl = req.body?.gif_url ? String(req.body.gif_url).slice(0, 500) : null;
      const replyToId = req.body?.reply_to_id ? parseInt(req.body.reply_to_id, 10) : null;

      if (!content && !imageUrl && !gifUrl) {
        return res.status(400).json({ error: 'Message cannot be empty.' });
      }

      const inserted = await sbRest('async_messages', {
        method: 'POST',
        body: {
          channel_id: channelId,
          user_id: user.id,
          username: user.username,
          content,
          image_url: imageUrl,
          gif_url: gifUrl,
          reply_to_id: replyToId
        }
      });

      // Reward +2 coins per message
      sbRest(`async_users?id=eq.${encodeURIComponent(user.id)}`, {
        method: 'PATCH',
        body: { coins: (user.coins || 0) + 2, last_seen_at: new Date().toISOString() }
      }).catch(() => {});

      res.json({ message: inserted[0], coins: (user.coins || 0) + 2 });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Edit message (Discord snowflake or Supabase)
  app.patch('/api/async-chat/messages/:id', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      const rawId = String(req.params.id || '');
      const content = String(req.body?.content || '').trim().slice(0, 1500);
      if (!content) return res.status(400).json({ error: 'Content required' });

      if (/^\d{15,22}$/.test(rawId) && req.body?.channel_id && process.env.DISCORD_BOT_TOKEN) {
        const dRes = await fetch(`https://discord.com/api/v10/channels/${req.body.channel_id}/messages/${rawId}`, {
          method: 'PATCH',
          headers: { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: `**${user.display_name || user.username}**: ${content}` }),
          signal: AbortSignal.timeout(5000)
        });
        if (!dRes.ok) return res.status(dRes.status).json({ error: 'Can only edit messages posted by Async bot in Discord.' });
        return res.json({ message: await dRes.json() });
      }

      const id = parseInt(rawId, 10);
      if (!getSupabaseConfig().enabled) {
        ensureLocalStoreLoaded();
        const found = findLocalMessage(id);
        if (!found || found.msg.deleted) return res.status(404).json({ error: 'Message not found' });
        if ((String(found.channelId).startsWith('dm:') || String(found.channelId).startsWith('group:')) &&
            !await canAccessPrivateChannel(user, found.channelId)) {
          return res.status(403).json({ error: 'You are not a member of this conversation.' });
        }
        if (String(found.msg.user_id) !== String(user.id)) return res.status(403).json({ error: 'Can only edit your own messages' });
        found.msg.content = content;
        found.msg.edited = true;
        found.msg.updated_at = new Date().toISOString();
        found.list[found.index] = found.msg;
        persistLocalStore();
        return res.json({ message: found.msg });
      }

      const rows = await sbRest(`async_messages?id=eq.${id}&limit=1`);
      const msg = rows && rows[0];
      if (!msg) return res.status(404).json({ error: 'Message not found' });
      if ((String(msg.channel_id).startsWith('dm:') || String(msg.channel_id).startsWith('group:')) &&
          !await canAccessPrivateChannel(user, String(msg.channel_id))) {
        return res.status(403).json({ error: 'You are not a member of this conversation.' });
      }
      if (msg.user_id !== user.id) return res.status(403).json({ error: 'Can only edit your own messages' });

      const updated = await sbRest(`async_messages?id=eq.${id}`, {
        method: 'PATCH',
        body: { content, edited: true, updated_at: new Date().toISOString() }
      });
      res.json({ message: updated[0] });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Delete message (author or trial_mod+)
  app.delete('/api/async-chat/messages/:id', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      const rawId = String(req.params.id || '');
      const chId = String(req.query.channel_id || req.body?.channel_id || '');
      if (/^\d{15,22}$/.test(rawId) && chId && process.env.DISCORD_BOT_TOKEN) {
        if (roleRank(user.role) < roleRank('trial_mod')) {
          return res.status(403).json({ error: 'Staff permission required to delete Discord messages.' });
        }
        const dRes = await fetch(`https://discord.com/api/v10/channels/${chId}/messages/${rawId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}` },
          signal: AbortSignal.timeout(5000)
        });
        if (!dRes.ok) return res.status(dRes.status).json({ error: 'Discord delete failed' });
        return res.json({ ok: true });
      }

      const id = parseInt(rawId, 10);
      if (!getSupabaseConfig().enabled) {
        ensureLocalStoreLoaded();
        const found = findLocalMessage(id);
        if (!found) return res.status(404).json({ error: 'Message not found' });
        if ((String(found.channelId).startsWith('dm:') || String(found.channelId).startsWith('group:')) &&
            !await canAccessPrivateChannel(user, found.channelId)) {
          return res.status(403).json({ error: 'You are not a member of this conversation.' });
        }
        if (String(found.msg.user_id) !== String(user.id) && roleRank(user.role) < roleRank('trial_mod')) {
          return res.status(403).json({ error: 'Insufficient permissions' });
        }
        found.msg.deleted = true;
        found.msg.content = '';
        found.msg.image_url = null;
        found.msg.gif_url = null;
        found.msg.file_url = null;
        found.msg.file_name = null;
        found.msg.reactions = {};
        found.msg.deleted_at = new Date().toISOString();
        found.list[found.index] = found.msg;
        persistLocalStore();
        return res.json({ ok: true });
      }
      const rows = await sbRest(`async_messages?id=eq.${id}&limit=1`);
      const msg = rows && rows[0];
      if (!msg) return res.status(404).json({ error: 'Message not found' });
      if ((String(msg.channel_id).startsWith('dm:') || String(msg.channel_id).startsWith('group:')) &&
          !await canAccessPrivateChannel(user, String(msg.channel_id))) {
        return res.status(403).json({ error: 'You are not a member of this conversation.' });
      }
      if (msg.user_id !== user.id && roleRank(user.role) < roleRank('trial_mod')) {
        return res.status(403).json({ error: 'Insufficient permissions' });
      }
      await sbRest(`async_messages?id=eq.${id}`, { method: 'PATCH', body: { deleted: true } });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // React to message (Discord snowflake or Supabase)
  app.post('/api/async-chat/messages/:id/react', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'Sign in to react.' });
      const rawId = String(req.params.id || '');
      const emoji = String(req.body?.emoji || '').trim().slice(0, 16);
      if (!emoji) return res.status(400).json({ error: 'Emoji required' });

      if (/^\d{15,22}$/.test(rawId) && req.body?.channel_id && process.env.DISCORD_BOT_TOKEN) {
        const dRes = await fetch(`https://discord.com/api/v10/channels/${req.body.channel_id}/messages/${rawId}/reactions/${encodeURIComponent(emoji)}/@me`, {
          method: 'PUT',
          headers: { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}` },
          signal: AbortSignal.timeout(5000)
        });
        return res.json({ ok: dRes.ok });
      }

      const id = parseInt(rawId, 10);

      if (!getSupabaseConfig().enabled) {
        ensureLocalStoreLoaded();
        const found = findLocalMessage(id);
        if (!found || found.msg.deleted) return res.status(404).json({ error: 'Message not found' });
        if ((String(found.channelId).startsWith('dm:') || String(found.channelId).startsWith('group:')) &&
            !await canAccessPrivateChannel(user, found.channelId)) {
          return res.status(403).json({ error: 'You are not a member of this conversation.' });
        }
        const reactions = { ...(found.msg.reactions || {}) };
        const list = Array.isArray(reactions[emoji]) ? [...reactions[emoji]] : [];
        const idx = list.indexOf(String(user.id));
        if (idx >= 0) list.splice(idx, 1);
        else list.push(String(user.id));
        if (list.length === 0) delete reactions[emoji];
        else reactions[emoji] = list;
        found.msg.reactions = reactions;
        found.list[found.index] = found.msg;
        persistLocalStore();
        return res.json({ message: found.msg });
      }

      const rows = await sbRest(`async_messages?id=eq.${id}&limit=1`);
      const msg = rows && rows[0];
      if (!msg) return res.status(404).json({ error: 'Message not found' });
      if ((String(msg.channel_id).startsWith('dm:') || String(msg.channel_id).startsWith('group:')) &&
          !await canAccessPrivateChannel(user, String(msg.channel_id))) {
        return res.status(403).json({ error: 'You are not a member of this conversation.' });
      }

      const reactions = { ...(msg.reactions || {}) };
      const list = Array.isArray(reactions[emoji]) ? [...reactions[emoji]] : [];
      const idx = list.indexOf(user.id);
      if (idx >= 0) list.splice(idx, 1);
      else list.push(user.id);
      if (list.length === 0) delete reactions[emoji];
      else reactions[emoji] = list;

      const updated = await sbRest(`async_messages?id=eq.${id}`, { method: 'PATCH', body: { reactions } });
      res.json({ message: updated[0] });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Report message
  app.post('/api/async-chat/messages/:id/report', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'Sign in to report.' });
      const id = parseInt(req.params.id, 10);
      const rows = await sbRest(`async_messages?id=eq.${id}&limit=1`);
      const msg = rows && rows[0];
      if (!msg) return res.status(404).json({ error: 'Message not found' });

      await sbRest('async_reports', {
        method: 'POST',
        body: {
          message_id: id,
          channel_id: msg.channel_id,
          reported_user: msg.username,
          reporter_username: user.username,
          reason: String(req.body?.reason || 'Reported by user').slice(0, 300)
        }
      });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  const UPLOAD_MIME_EXT = {
    'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp',
    'application/pdf': 'pdf', 'application/zip': 'zip', 'application/x-zip-compressed': 'zip',
    'application/x-rar-compressed': 'rar', 'application/vnd.rar': 'rar', 'application/x-7z-compressed': '7z',
    'text/plain': 'txt', 'text/csv': 'csv', 'text/markdown': 'md', 'application/json': 'json',
    'application/msword': 'doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
    'application/vnd.ms-excel': 'xls',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'application/vnd.ms-powerpoint': 'ppt',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
    'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/wav': 'wav', 'audio/ogg': 'ogg',
    'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov'
  };

  // Serve locally stored chat uploads (non-Supabase mode)
  app.get('/api/async-chat/media/:owner/:file', (req, res) => {
    const owner = String(req.params.owner || '');
    const file = String(req.params.file || '');
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(owner) || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/.test(file)) {
      return res.status(400).send('Bad request');
    }
    const full = path.resolve(LOCAL_UPLOAD_DIR, owner, file);
    if (!full.startsWith(path.resolve(LOCAL_UPLOAD_DIR) + path.sep)) return res.status(400).send('Bad request');
    if (!fs.existsSync(full)) return res.status(404).send('Not found');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.sendFile(full);
  });

  // Upload an image or file (Supabase Storage when configured, data/uploads locally)
  app.post('/api/async-chat/upload', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'Sign in to upload files.' });

      const { url: sbUrl, key, enabled } = getSupabaseConfig();
      const dataUrl = String(req.body?.dataUrl || '');
      const match = dataUrl.match(/^data:([a-zA-Z0-9.+/-]+);base64,(.+)$/);
      if (!match) return res.status(400).json({ error: 'Invalid file data.' });

      const mime = match[1].toLowerCase();
      const ext = UPLOAD_MIME_EXT[mime];
      if (!ext) return res.status(400).json({ error: 'That file type is not supported.' });
      const isImage = mime.startsWith('image/');
      if (isImage && !['png', 'jpg', 'gif', 'webp'].includes(ext)) {
        return res.status(400).json({ error: 'Images must be PNG, JPG, GIF or WEBP.' });
      }
      const buffer = Buffer.from(match[2], 'base64');
      const maxBytes = isImage ? 4 * 1024 * 1024 : 6 * 1024 * 1024;
      if (!buffer.length) return res.status(400).json({ error: 'File is empty.' });
      if (buffer.length > maxBytes) {
        return res.status(400).json({ error: isImage ? 'Image must be under 4 MB.' : 'File must be under 6 MB.' });
      }

      const requestedName = req.body?.name ? String(req.body.name) : (isImage ? 'image' : 'file');
      const originalName = requestedName.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim().slice(0, 100) || 'file';
      const fileName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const meta = { name: originalName, size: buffer.length, mime, kind: isImage ? 'image' : 'file' };
      const ownerDir = String(user.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'user';

      if (!enabled) {
        const dir = path.join(LOCAL_UPLOAD_DIR, ownerDir);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, fileName), buffer);
        return res.json({ url: `/api/async-chat/media/${ownerDir}/${fileName}`, ...meta });
      }

      const filePath = `${ownerDir}/${fileName}`;
      const uploadRes = await fetch(`${sbUrl}/storage/v1/object/chat-media/${filePath}`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': mime,
          'x-upsert': 'true'
        },
        body: buffer
      });

      if (!uploadRes.ok) {
        const errTxt = await uploadRes.text();
        return res.status(500).json({ error: 'Upload failed: ' + errTxt });
      }

      const publicUrl = `${sbUrl}/storage/v1/object/public/chat-media/${filePath}`;
      res.json({ url: publicUrl, ...meta });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // GIF search
  app.get('/api/async-chat/gifs', async (req, res) => {
    const q = String(req.query.q || '').trim();
    const tenorKey = process.env.TENOR_API_KEY;
    const giphyKey = process.env.GIPHY_API_KEY;

    try {
      if (tenorKey) {
        const endpoint = q
          ? `https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(q)}&key=${tenorKey}&limit=16`
          : `https://tenor.googleapis.com/v2/featured?key=${tenorKey}&limit=16`;
        const r = await fetch(endpoint);
        const j = await r.json();
        const gifs = (j.results || []).map(g => ({
          id: g.id,
          title: g.content_description || 'GIF',
          url: g.media_formats?.gif?.url || g.media_formats?.tinygif?.url
        })).filter(g => g.url);
        if (gifs.length) return res.json({ gifs });
      }
      if (giphyKey) {
        const endpoint = q
          ? `https://api.giphy.com/v1/gifs/search?q=${encodeURIComponent(q)}&api_key=${giphyKey}&limit=16`
          : `https://api.giphy.com/v1/gifs/trending?api_key=${giphyKey}&limit=16`;
        const r = await fetch(endpoint);
        const j = await r.json();
        const gifs = (j.data || []).map(g => ({
          id: g.id,
          title: g.title || 'GIF',
          url: g.images?.fixed_height?.url || g.images?.original?.url
        })).filter(g => g.url);
        if (gifs.length) return res.json({ gifs });
      }
    } catch {}

    const filtered = q
      ? CURATED_GIFS.filter(g => g.title.toLowerCase().includes(q.toLowerCase()))
      : CURATED_GIFS;
    res.json({ gifs: filtered.length ? filtered : CURATED_GIFS });
  });

  // Shop purchase
  app.post('/api/async-chat/shop/buy', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'Sign in to buy items.' });

      const itemId = String(req.body?.itemId || '');
      const item = SHOP_ITEMS.find(i => i.id === itemId);
      if (!item) return res.status(404).json({ error: 'Item not found.' });

      const owned = Array.isArray(user.owned_items) ? [...user.owned_items] : [];
      if (owned.includes(itemId)) return res.json({ user: sanitizeUser(user), alreadyOwned: true });

      if ((user.coins || 0) < item.price) {
        return res.status(400).json({ error: `Not enough coins (need ${item.price}, have ${user.coins || 0}).` });
      }

      owned.push(itemId);
      const patch = { coins: user.coins - item.price, owned_items: owned };
      if (item.category === 'frame') patch.avatar_frame = item.id;
      if (item.category === 'color') patch.name_color = item.value;
      if (item.category === 'badge') patch.badge_title = item.value;

      const updated = await sbRest(`async_users?id=eq.${encodeURIComponent(user.id)}`, { method: 'PATCH', body: patch });
      res.json({ user: sanitizeUser(updated[0]) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Economy: Daily claim & activity rewards (games / movies)
  const economyCooldowns = new Map();
  app.post('/api/async-chat/economy/claim', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'Sign in to earn coins.' });
      const kind = String(req.body?.type || 'daily').toLowerCase();
      const now = Date.now();
      const key = `${user.id}:${kind}`;
      const last = economyCooldowns.get(key) || 0;

      let reward = 0;
      let patch = {};
      if (kind === 'daily') {
        const lastDaily = user.last_daily_at ? new Date(user.last_daily_at).getTime() : 0;
        if (now - lastDaily < 20 * 3600 * 1000) {
          const hrs = Math.ceil((20 * 3600 * 1000 - (now - lastDaily)) / 3600000);
          return res.status(429).json({ error: `Daily already claimed. Come back in ~${hrs}h.` });
        }
        reward = 50;
        patch = {
          coins: (user.coins || 0) + reward,
          streak: (user.streak || 0) + 1,
          last_daily_at: new Date().toISOString()
        };
      } else if (kind === 'games' || kind === 'movies') {
        const minGap = kind === 'games' ? 5 * 60 * 1000 : 10 * 60 * 1000;
        if (now - last < minGap - 5000) {
          return res.json({ ok: true, reward: 0, coins: user.coins || 0 });
        }
        economyCooldowns.set(key, now);
        reward = 3;
        patch = { coins: (user.coins || 0) + reward };
      } else {
        return res.status(400).json({ error: 'Unknown reward type.' });
      }

      const updated = await sbRest(`async_users?id=eq.${encodeURIComponent(user.id)}`, {
        method: 'PATCH',
        body: patch
      });
      res.json({ ok: true, reward, user: sanitizeUser(updated[0]), coins: updated[0]?.coins || 0 });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Get public profile by username or id
  app.get('/api/async-chat/profile/:handle', async (req, res) => {
    try {
      const handle = String(req.params.handle || '').trim().toLowerCase();
      if (!handle) return res.status(400).json({ error: 'Username required.' });
      if (!getSupabaseConfig().enabled) {
        ensureLocalStoreLoaded();
        const rawHandle = String(req.params.handle || '').trim();
        const localUser = localUsers.get(rawHandle)
          || Array.from(localUsers.values()).find(u => String(u.username || '').toLowerCase() === handle);
        if (!localUser) return res.status(404).json({ error: 'Profile not found.' });
        return res.json({ user: localPublicUser(localUser) });
      }
      let rows = await sbRest(`async_users?username=eq.${encodeURIComponent(handle)}&limit=1`);
      if (!rows || !rows[0]) {
        rows = await sbRest(`async_users?id=eq.${encodeURIComponent(String(req.params.handle || '').trim())}&limit=1`);
      }
      if (!rows || !rows[0]) return res.status(404).json({ error: 'Profile not found.' });
      const u = sanitizeUser(rows[0]);
      delete u.email;
      res.json({ user: u });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Update profile & equip owned cosmetics (including full Fern-style customization)
  app.post('/api/async-chat/profile', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'Unauthorized' });

      if (!getSupabaseConfig().enabled) {
        // ---- Local store: profile editing works without Supabase ----
        ensureLocalStoreLoaded();
        const me = localUsers.get(String(user.id)) || user;
        const body = req.body && typeof req.body === 'object' ? req.body : {};

        if (typeof body.display_name === 'string' && body.display_name.trim()) {
          me.display_name = body.display_name.replace(/[\r\n<>]/g, ' ').trim().slice(0, 32);
          me.name_custom = true;
        }
        if (typeof body.username === 'string' && body.username.trim()) {
          const wanted = body.username.trim().toLowerCase().replace(/^@+/, '');
          if (!/^[a-z0-9_]{3,20}$/.test(wanted)) {
            return res.status(400).json({ error: 'Handle must be 3-20 characters: letters, numbers or underscores.' });
          }
          const clash = Array.from(localUsers.values()).find(u => String(u.id) !== String(me.id) && String(u.username || '').toLowerCase() === wanted);
          if (clash) return res.status(409).json({ error: 'That handle is already taken.' });
          me.username = wanted;
        }
        if (typeof body.avatar_url === 'string') {
          const url = body.avatar_url.trim().slice(0, 400);
          if (/^https?:\/\//i.test(url) || /^\/api\/async-chat\/media\/[A-Za-z0-9_-]+\/[A-Za-z0-9._-]+$/.test(url) || url === '') {
            me.avatar_url = url || guestTintFor(me.id);
          }
        }

        const currentDecoded = decodeBioAndProfile(me.bio, me);
        const incomingProf = body.profile && typeof body.profile === 'object' ? body.profile : null;
        const flatKeys = ['pronouns', 'banner', 'card_gradient', 'name_style', 'avatar_decoration', 'profile_effect', 'name_tags', 'friend_requests', 'activity_scope'];
        const hasFlatProf = flatKeys.some(k => k in body);
        const wantsProfile = typeof body.bio === 'string' || incomingProf || hasFlatProf;

        if (wantsProfile) {
          const nextBioText = typeof body.bio === 'string' ? body.bio : currentDecoded.bio;
          const mergedRawProf = {
            ...currentDecoded.profile,
            ...(incomingProf || {}),
            ...(hasFlatProf ? {
              ...(body.pronouns !== undefined ? { pronouns: body.pronouns } : {}),
              ...(body.banner !== undefined ? { banner: body.banner } : {}),
              ...(body.card_gradient !== undefined ? { card_gradient: body.card_gradient } : {}),
              ...(body.name_style !== undefined ? { name_style: body.name_style } : {}),
              ...(body.avatar_decoration !== undefined ? { avatar_decoration: body.avatar_decoration } : {}),
              ...(body.profile_effect !== undefined ? { profile_effect: body.profile_effect } : {}),
              ...(body.name_tags !== undefined ? { name_tags: body.name_tags } : {}),
              ...(body.friend_requests !== undefined ? { friend_requests: body.friend_requests } : {}),
              ...(body.activity_scope !== undefined ? { activity_scope: body.activity_scope } : {})
            } : {})
          };
          const cleanProf = sanitizeProfileObj(mergedRawProf, me);
          // Keep the social graph inside the encoded meta blob so nothing is lost.
          me.bio = encodeBioAndProfile(nextBioText, cleanProf, getSocial(me));
          me.pronouns = cleanProf.pronouns || '';
        }

        localUsers.set(String(me.id), me);
        persistLocalStore();
        const pub = localPublicUser(me);
        pub.social = getSocial(me);
        return res.json({ user: pub });
      }

      const owned = Array.isArray(user.owned_items) ? user.owned_items : [];
      const currentDecoded = decodeBioAndProfile(user.bio, user);
      const patch = {};

      if (typeof req.body?.display_name === 'string' && req.body.display_name.trim()) {
        patch.display_name = req.body.display_name.trim().slice(0, 32);
      }
      if (typeof req.body?.avatar_url === 'string' && /^https?:\/\//i.test(req.body.avatar_url.trim())) {
        patch.avatar_url = req.body.avatar_url.trim().slice(0, 400);
      }
      if (typeof req.body?.avatar_frame === 'string') {
        if (req.body.avatar_frame === 'none' || owned.includes(req.body.avatar_frame) || ALLOWED_AVATAR_DECOS.has(req.body.avatar_frame)) {
          patch.avatar_frame = req.body.avatar_frame;
        }
      }
      if (typeof req.body?.name_color === 'string') {
        const colorItem = SHOP_ITEMS.find(i => i.category === 'color' && i.value === req.body.name_color);
        if (req.body.name_color === '#f8fafc' || /^#[0-9a-f]{6}$/i.test(req.body.name_color) || (colorItem && owned.includes(colorItem.id))) {
          patch.name_color = req.body.name_color;
        }
      }
      if (typeof req.body?.badge_title === 'string') {
        const badgeItem = SHOP_ITEMS.find(i => i.category === 'badge' && i.value === req.body.badge_title);
        if (req.body.badge_title === '' || (badgeItem && owned.includes(badgeItem.id)) || roleRank(user.role) >= roleRank('admin')) {
          patch.badge_title = req.body.badge_title.slice(0, 24);
        }
      }

      const incomingProf = req.body?.profile && typeof req.body.profile === 'object' ? req.body.profile : null;
      const flatKeys = ['pronouns', 'banner', 'card_gradient', 'name_style', 'avatar_decoration', 'profile_effect', 'name_tags', 'friend_requests', 'activity_scope'];
      const hasFlatProf = flatKeys.some(k => req.body && k in req.body);

      if (typeof req.body?.bio === 'string' || incomingProf || hasFlatProf) {
        const nextBioText = typeof req.body?.bio === 'string' ? req.body.bio : currentDecoded.bio;
        const mergedRawProf = {
          ...currentDecoded.profile,
          ...(incomingProf || {}),
          ...(hasFlatProf ? {
            ...(req.body.pronouns !== undefined ? { pronouns: req.body.pronouns } : {}),
            ...(req.body.banner !== undefined ? { banner: req.body.banner } : {}),
            ...(req.body.card_gradient !== undefined ? { card_gradient: req.body.card_gradient } : {}),
            ...(req.body.name_style !== undefined ? { name_style: req.body.name_style } : {}),
            ...(req.body.avatar_decoration !== undefined ? { avatar_decoration: req.body.avatar_decoration } : {}),
            ...(req.body.profile_effect !== undefined ? { profile_effect: req.body.profile_effect } : {}),
            ...(req.body.name_tags !== undefined ? { name_tags: req.body.name_tags } : {}),
            ...(req.body.friend_requests !== undefined ? { friend_requests: req.body.friend_requests } : {}),
            ...(req.body.activity_scope !== undefined ? { activity_scope: req.body.activity_scope } : {})
          } : {})
        };
        const cleanProf = sanitizeProfileObj(mergedRawProf, user);
        patch.bio = encodeBioAndProfile(nextBioText, cleanProf, currentDecoded.social);
        if (cleanProf.name_style?.color) patch.name_color = cleanProf.name_style.color;
        if (cleanProf.avatar_decoration) patch.avatar_frame = cleanProf.avatar_decoration;
      }

      if (!Object.keys(patch).length) {
        return res.json({ user: sanitizeUser(user) });
      }

      const updated = await sbRest(`async_users?id=eq.${encodeURIComponent(user.id)}`, { method: 'PATCH', body: patch });
      res.json({ user: sanitizeUser(updated[0]) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Moderation: change user role (admin+ / owner)
  app.post('/api/async-chat/mod/role', async (req, res) => {
    try {
      const actor = await getAuthUser(req);
      if (!actor || roleRank(actor.role) < roleRank('admin')) {
        return res.status(403).json({ error: 'Admin or Owner permission required.' });
      }
      const targetId = String(req.body?.userId || '');
      const newRole = String(req.body?.role || '');
      if (!ROLE_ORDER.includes(newRole)) return res.status(400).json({ error: 'Invalid role.' });
      if (newRole === 'owner' && actor.role !== 'owner') {
        return res.status(403).json({ error: 'Only the Owner can assign Owner.' });
      }
      if (roleRank(newRole) >= roleRank(actor.role) && actor.role !== 'owner') {
        return res.status(403).json({ error: 'Cannot assign a role equal or higher than yours.' });
      }

      const targetRows = await sbRest(`async_users?id=eq.${encodeURIComponent(targetId)}&limit=1`);
      const target = targetRows && targetRows[0];
      if (!target) return res.status(404).json({ error: 'User not found.' });
      if (target.role === 'owner' && actor.role !== 'owner') {
        return res.status(403).json({ error: 'Cannot modify the Owner.' });
      }

      const updated = await sbRest(`async_users?id=eq.${encodeURIComponent(targetId)}`, {
        method: 'PATCH',
        body: { role: newRole }
      });
      res.json({ user: sanitizeUser(updated[0]) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Moderation: timeout / ban / unban / ip_ban
  app.post('/api/async-chat/mod/action', async (req, res) => {
    try {
      const actor = await getAuthUser(req);
      if (!actor || roleRank(actor.role) < roleRank('trial_mod')) {
        return res.status(403).json({ error: 'Staff permission required.' });
      }

      const action = String(req.body?.action || '');
      const targetId = String(req.body?.userId || '');
      const reason = String(req.body?.reason || 'Moderation action').slice(0, 200);

      const targetRows = await sbRest(`async_users?id=eq.${encodeURIComponent(targetId)}&limit=1`);
      const target = targetRows && targetRows[0];
      if (!target) return res.status(404).json({ error: 'User not found.' });
      if (roleRank(target.role) >= roleRank(actor.role) && actor.role !== 'owner') {
        return res.status(403).json({ error: 'Cannot moderate a user with equal or higher role.' });
      }

      if (action === 'timeout') {
        const minutes = Math.max(1, Math.min(10080, parseInt(req.body?.minutes || '10', 10)));
        const until = new Date(Date.now() + minutes * 60 * 1000).toISOString();
        await sbRest(`async_users?id=eq.${encodeURIComponent(targetId)}`, { method: 'PATCH', body: { muted_until: until } });
        return res.json({ ok: true, muted_until: until });
      }

      if (action === 'ban') {
        if (roleRank(actor.role) < roleRank('mod')) return res.status(403).json({ error: 'Mod+ required to ban.' });
        await sbRest(`async_users?id=eq.${encodeURIComponent(targetId)}`, { method: 'PATCH', body: { banned: true, ban_reason: reason } });
        return res.json({ ok: true });
      }

      if (action === 'unban') {
        if (roleRank(actor.role) < roleRank('mod')) return res.status(403).json({ error: 'Mod+ required to unban.' });
        await sbRest(`async_users?id=eq.${encodeURIComponent(targetId)}`, { method: 'PATCH', body: { banned: false, ban_reason: null, muted_until: null } });
        return res.json({ ok: true });
      }

      if (action === 'ip_ban') {
        if (roleRank(actor.role) < roleRank('admin')) return res.status(403).json({ error: 'Admin+ required for IP ban.' });
        await sbRest(`async_users?id=eq.${encodeURIComponent(targetId)}`, { method: 'PATCH', body: { banned: true, ban_reason: reason } });
        if (target.last_ip_hash) {
          await sbRest('async_ip_bans', {
            method: 'POST',
            prefer: 'resolution=merge-duplicates,return=representation',
            body: { ip_hash: target.last_ip_hash, reason, banned_by: actor.username }
          });
        }
        return res.json({ ok: true });
      }

      res.status(400).json({ error: 'Unknown moderation action.' });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Moderation: update channel name, category, topic, slowmode, or min_post_role
  app.post('/api/async-chat/mod/channel', async (req, res) => {
    try {
      const actor = await getAuthUser(req);
      if (!actor || roleRank(actor.role) < roleRank('admin')) {
        return res.status(403).json({ error: 'Admin+ required.' });
      }
      const channelId = String(req.body?.channel_id || '').trim();
      if (!channelId) return res.status(400).json({ error: 'Missing channel_id.' });
      const patch = {};
      if (req.body?.name !== undefined) {
        const cleanName = String(req.body.name).trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-').slice(0, 32);
        if (cleanName) patch.name = cleanName;
      }
      if (req.body?.category !== undefined) {
        const cleanCat = String(req.body.category).trim().toUpperCase().slice(0, 24);
        if (cleanCat) patch.category = cleanCat;
      }
      if (req.body?.topic !== undefined) {
        patch.topic = String(req.body.topic).trim().slice(0, 120);
      }
      if (req.body?.slowmode_sec !== undefined) {
        patch.slowmode_sec = Math.max(0, Math.min(300, parseInt(req.body.slowmode_sec, 10) || 0));
      }
      if (req.body?.min_post_role && ROLE_ORDER.includes(req.body.min_post_role)) {
        patch.min_post_role = req.body.min_post_role;
      }
      const updated = await sbRest(`async_channels?id=eq.${encodeURIComponent(channelId)}`, { method: 'PATCH', body: patch });
      res.json({ channel: updated[0] });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Moderation: create channel / category
  app.post('/api/async-chat/mod/channels', async (req, res) => {
    try {
      const actor = await getAuthUser(req);
      if (!actor || roleRank(actor.role) < roleRank('admin')) {
        return res.status(403).json({ error: 'Admin+ required.' });
      }
      const rawName = String(req.body?.name || '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 32);
      if (!rawName) return res.status(400).json({ error: 'Invalid channel name.' });
      const category = String(req.body?.category || 'PUBLIC').trim().toUpperCase().slice(0, 24) || 'PUBLIC';
      const topic = String(req.body?.topic || '').trim().slice(0, 120);
      const slowmode = Math.max(0, Math.min(300, parseInt(req.body?.slowmode_sec, 10) || 0));
      const minRole = ROLE_ORDER.includes(req.body?.min_post_role) ? req.body.min_post_role : 'member';
      const existing = await sbRest('async_channels?select=id,position');
      const maxPos = (existing || []).reduce((m, c) => Math.max(m, Number(c.position) || 0), 0);
      let id = rawName;
      if ((existing || []).some(c => c.id === id)) {
        id = `${rawName}-${crypto.randomBytes(2).toString('hex')}`;
      }
      const created = await sbRest('async_channels', {
        method: 'POST',
        body: {
          id,
          name: rawName,
          category,
          topic,
          slowmode_sec: slowmode,
          min_post_role: minRole,
          position: maxPos + 1
        }
      });
      res.json({ channel: created[0] });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Moderation: delete channel
  app.delete('/api/async-chat/mod/channels/:id', async (req, res) => {
    try {
      const actor = await getAuthUser(req);
      if (!actor || roleRank(actor.role) < roleRank('admin')) {
        return res.status(403).json({ error: 'Admin+ required.' });
      }
      const channelId = String(req.params.id || '').trim();
      if (!channelId || channelId === 'general') {
        return res.status(400).json({ error: 'Cannot delete #general.' });
      }
      await sbRest(`async_channels?id=eq.${encodeURIComponent(channelId)}`, { method: 'DELETE' });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Moderation: view reports
  app.get('/api/async-chat/mod/reports', async (req, res) => {
    try {
      const actor = await getAuthUser(req);
      if (!actor || roleRank(actor.role) < roleRank('trial_mod')) {
        return res.status(403).json({ error: 'Staff permission required.' });
      }
      const reports = await sbRest('async_reports?order=id.desc&limit=50');
      res.json({ reports: reports || [] });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Moderation: list banned users & IP bans
  app.get('/api/async-chat/mod/bans', async (req, res) => {
    try {
      const actor = await getAuthUser(req);
      if (!actor || roleRank(actor.role) < roleRank('trial_mod')) {
        return res.status(403).json({ error: 'Staff permission required.' });
      }
      const [bannedUsers, ipBans] = await Promise.all([
        sbRest('async_users?banned=eq.true&select=id,username,display_name,role,muted_until'),
        sbRest('async_ip_bans?order=created_at.desc&limit=50')
      ]);
      res.json({ bannedUsers: bannedUsers || [], ipBans: ipBans || [] });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Moderation: unban IP
  app.post('/api/async-chat/mod/unban-ip', async (req, res) => {
    try {
      const actor = await getAuthUser(req);
      if (!actor || roleRank(actor.role) < roleRank('admin')) {
        return res.status(403).json({ error: 'Admin+ required.' });
      }
      const ipHash = String(req.body?.ip_hash || '').trim();
      if (!ipHash) return res.status(400).json({ error: 'Missing ip_hash.' });
      await sbRest(`async_ip_bans?ip_hash=eq.${encodeURIComponent(ipHash)}`, { method: 'DELETE' });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Typing indicator (Async + Discord channel)
  app.post('/api/async-chat/typing', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.json({ ok: false });
      const channelId = String(req.body?.channel_id || '').trim();
      if (!channelId) return res.json({ ok: false });
      if (!typingTracker.has(channelId)) typingTracker.set(channelId, new Map());
      typingTracker.get(channelId).set(user.id, {
        name: user.display_name || user.username,
        expiresAt: Date.now() + 5500
      });
      if (/^\d{15,22}$/.test(channelId) && process.env.DISCORD_BOT_TOKEN) {
        fetch(`https://discord.com/api/v10/channels/${channelId}/typing`, {
          method: 'POST',
          headers: { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}` },
          signal: AbortSignal.timeout(3000)
        }).catch(() => {});
      }
      res.json({ ok: true });
    } catch {
      res.json({ ok: false });
    }
  });

  // Presence & Custom Status
  app.post('/api/async-chat/presence', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'Unauthorized' });
      const allowed = ['online', 'away', 'dnd', 'invisible'];
      const status = allowed.includes(req.body?.status) ? req.body.status : 'online';
      const text = String(req.body?.text || '').trim().slice(0, 60);
      presenceMap.set(user.id, { status, text, updatedAt: Date.now() });
      res.json({ ok: true, presence: presenceMap.get(user.id) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Start / Open 1-on-1 DM
  app.post('/api/async-chat/dms/start', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'Sign in to DM users.' });
      const targetId = String(req.body?.targetUserId || '').trim();
      if (!targetId || targetId === user.id) return res.status(400).json({ error: 'Invalid target user.' });
      const pair = [String(user.id), targetId].sort();
      const dmId = `dm:${pair[0]}:${pair[1]}`;
      if (!getSupabaseConfig().enabled) {
        ensureLocalStoreLoaded();
        const target = localUsers.get(targetId);
        if (!target) return res.status(404).json({ error: 'User not found.' });
        const existingDm = localChannels.get(dmId);
        if (existingDm) return res.json({ dm: existingDm });
        const dm = {
          id: dmId,
          name: `${user.display_name || user.username} · ${target.display_name || target.username}`.slice(0, 48),
          category: 'DM',
          topic: 'Direct Message',
          slowmode_sec: 0,
          min_post_role: 'member',
          sort_order: 999
        };
        localChannels.set(dmId, dm);
        persistLocalStore();
        return res.json({ dm });
      }
      const existing = await sbRest(`async_channels?id=eq.${encodeURIComponent(dmId)}&limit=1`);
      if (existing && existing[0]) return res.json({ dm: existing[0] });
      const targetRows = await sbRest(`async_users?id=eq.${encodeURIComponent(targetId)}&limit=1`);
      const targetName = targetRows?.[0]?.display_name || targetRows?.[0]?.username || 'Direct Message';
      const created = await sbRest('async_channels', {
        method: 'POST',
        body: {
          id: dmId,
          name: `${user.display_name || user.username} · ${targetName}`.slice(0, 48),
          category: 'DM',
          topic: 'Direct Message',
          slowmode_sec: 0,
          min_post_role: 'member',
          sort_order: 999
        }
      });
      res.json({ dm: created[0] });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/async-chat/friends/request', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'Sign in to add friends.' });
      const targetId = String(req.body?.targetUserId || '').trim();
      if (!targetId || targetId === String(user.id)) return res.status(400).json({ error: 'Choose another user.' });
      const [target] = await getUsersByIds([targetId]);
      if (!target) return res.status(404).json({ error: 'User not found.' });

      const ownSocial = getSocial(user);
      const targetSocial = getSocial(target);
      if (ownSocial.friends.includes(targetId)) return res.status(409).json({ error: 'You are already friends.' });
      if (decodeBioAndProfile(target.bio, target).profile.friend_requests === 'closed') {
        return res.status(403).json({ error: 'This user is not accepting friend requests.' });
      }
      if (targetSocial.friendRequests.includes(String(user.id))) return res.json({ ok: true, pending: true });

      targetSocial.friendRequests.push(String(user.id));
      ownSocial.outgoingRequests = [...new Set([...ownSocial.outgoingRequests, targetId])];
      await saveSocial(target, targetSocial);
      await saveSocial(user, ownSocial);
      res.json({ ok: true, pending: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/async-chat/friends/:id/accept', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'Sign in to manage friend requests.' });
      const friendId = String(req.params.id || '').trim();
      const [friend] = await getUsersByIds([friendId]);
      if (!friend) return res.status(404).json({ error: 'User not found.' });

      const ownSocial = getSocial(user);
      if (!ownSocial.friendRequests.includes(friendId)) return res.status(404).json({ error: 'Friend request not found.' });
      const friendSocial = getSocial(friend);
      ownSocial.friendRequests = ownSocial.friendRequests.filter(id => id !== friendId);
      ownSocial.outgoingRequests = ownSocial.outgoingRequests.filter(id => id !== friendId);
      friendSocial.friendRequests = friendSocial.friendRequests.filter(id => id !== String(user.id));
      friendSocial.outgoingRequests = friendSocial.outgoingRequests.filter(id => id !== String(user.id));
      if (!ownSocial.friends.includes(friendId)) ownSocial.friends.push(friendId);
      if (!friendSocial.friends.includes(String(user.id))) friendSocial.friends.push(String(user.id));
      await saveSocial(friend, friendSocial);
      await saveSocial(user, ownSocial);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/async-chat/friends/:id/decline', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'Sign in to manage friend requests.' });
      const friendId = String(req.params.id || '').trim();
      const ownSocial = getSocial(user);
      if (!ownSocial.friendRequests.includes(friendId)) return res.status(404).json({ error: 'Friend request not found.' });
      ownSocial.friendRequests = ownSocial.friendRequests.filter(id => id !== friendId);
      const [friend] = await getUsersByIds([friendId]);
      if (friend) {
        const friendSocial = getSocial(friend);
        friendSocial.outgoingRequests = friendSocial.outgoingRequests.filter(id => id !== String(user.id));
        await saveSocial(friend, friendSocial);
      }
      await saveSocial(user, ownSocial);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/async-chat/groups', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'Sign in to create group chats.' });
      const name = String(req.body?.name || '').trim().slice(0, 48);
      if (!name) return res.status(400).json({ error: 'Group name is required.' });
      const ownSocial = getSocial(user);
      const requestedIds = Array.isArray(req.body?.memberIds) ? req.body.memberIds.map(id => String(id || '').trim()) : [];
      const memberIds = Array.from(new Set([String(user.id), ...requestedIds.filter(Boolean)]));
      if (memberIds.length > 20) return res.status(400).json({ error: 'A group can have up to 20 members.' });

      const members = await getUsersByIds(memberIds);
      if (members.length !== memberIds.length) {
        return res.status(404).json({ error: 'One or more group members could not be found.' });
      }
      const groupId = `grp_${crypto.randomUUID()}`;
      const channelId = `group:${groupId}`;
      const group = {
        id: groupId,
        channelId,
        name,
        createdBy: String(user.id),
        memberIds,
        createdAt: Date.now()
      };

      if (getSupabaseConfig().enabled) {
        await sbRest('async_channels', {
          method: 'POST',
          body: {
            id: channelId,
            name,
            category: 'GROUP',
            topic: 'Private group chat',
            slowmode_sec: 0,
            min_post_role: 'member',
            sort_order: 999
          }
        });
      }
      for (const member of members) {
        const social = getSocial(member);
        social.groups = [...social.groups.filter(item => item.id !== groupId), group];
        await saveSocial(member, social);
      }
      res.status(201).json({ ok: true, group });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.patch('/api/async-chat/groups/:id', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user) return res.status(401).json({ error: 'Sign in to rename a group.' });
      const ownSocial = getSocial(user);
      const group = ownSocial.groups.find(item => item.id === req.params.id);
      if (!group) return res.status(404).json({ error: 'Group not found.' });
      if (group.createdBy !== String(user.id)) return res.status(403).json({ error: 'Only the group creator can rename it.' });
      const name = String(req.body?.name || '').trim().slice(0, 48);
      if (!name) return res.status(400).json({ error: 'Group name is required.' });
      group.name = name;

      if (getSupabaseConfig().enabled) {
        await sbRest(`async_channels?id=eq.${encodeURIComponent(group.channelId)}`, {
          method: 'PATCH',
          body: { name }
        });
      }
      const members = await getUsersByIds(group.memberIds);
      if (members.length !== group.memberIds.length) {
        return res.status(404).json({ error: 'One or more group members could not be found.' });
      }
      for (const member of members) {
        const social = getSocial(member);
        social.groups = social.groups.map(item => item.id === group.id ? { ...item, name } : item);
        await saveSocial(member, social);
      }
      res.json({ ok: true, group });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Pin / Unpin message (trial_mod+)
  app.post('/api/async-chat/messages/:id/pin', async (req, res) => {
    try {
      const user = await getAuthUser(req);
      if (!user || roleRank(user.role) < roleRank('trial_mod')) {
        return res.status(403).json({ error: 'Staff permission required to pin.' });
      }
      const id = parseInt(req.params.id, 10);
      const rows = await sbRest(`async_messages?id=eq.${id}&limit=1`);
      const msg = rows && rows[0];
      if (!msg) return res.status(404).json({ error: 'Message not found' });
      const reactions = { ...(msg.reactions || {}) };
      if (reactions.__pinned) delete reactions.__pinned;
      else reactions.__pinned = true;
      const updated = await sbRest(`async_messages?id=eq.${id}`, { method: 'PATCH', body: { reactions } });
      res.json({ message: updated[0], pinned: Boolean(reactions.__pinned) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Moderation: Toggle Raid Mode (admin+)
  app.post('/api/async-chat/mod/raid-mode', async (req, res) => {
    try {
      const actor = await getAuthUser(req);
      if (!actor || roleRank(actor.role) < roleRank('admin')) {
        return res.status(403).json({ error: 'Admin+ required.' });
      }
      raidModeEnabled = Boolean(req.body?.enabled);
      res.json({ ok: true, raidMode: raidModeEnabled });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Moderation: Sync categories & channels from Discord Guild
  app.post('/api/async-chat/mod/discord-sync', async (req, res) => {
    try {
      const actor = await getAuthUser(req);
      if (!actor || roleRank(actor.role) < roleRank('admin')) {
        return res.status(403).json({ error: 'Admin+ required.' });
      }
      const botToken = process.env.DISCORD_BOT_TOKEN;
      const guildId = process.env.DISCORD_GUILD_ID;
      if (!botToken || !guildId) {
        return res.status(400).json({ error: 'DISCORD_BOT_TOKEN and DISCORD_GUILD_ID are not configured.' });
      }

      const dRes = await fetch(`https://discord.com/api/v10/guilds/${guildId}/channels`, {
        headers: { Authorization: `Bot ${botToken}` },
        signal: AbortSignal.timeout(8000)
      });
      if (!dRes.ok) {
        return res.status(502).json({ error: `Discord API returned ${dRes.status}` });
      }
      const dChannels = await dRes.json();
      const catMap = {};
      (dChannels || []).filter(c => c.type === 4).forEach(c => {
        catMap[c.id] = { name: String(c.name || 'PUBLIC').toUpperCase(), pos: c.position || 0 };
      });

      const textChans = (dChannels || [])
        .filter(c => c.type === 0 || c.type === 5)
        .sort((a, b) => {
          const ca = catMap[a.parent_id]?.pos ?? 99;
          const cb = catMap[b.parent_id]?.pos ?? 99;
          return ca !== cb ? ca - cb : (a.position || 0) - (b.position || 0);
        });

      const existing = await sbRest('async_channels?select=id');
      const existingIds = new Set((existing || []).map(x => x.id));

      let synced = 0;
      for (let i = 0; i < textChans.length; i++) {
        const dc = textChans[i];
        const catName = catMap[dc.parent_id]?.name || 'PUBLIC';
        const cleanSlug = String(dc.name || '').replace(/^[^a-zA-Z0-9]+/, '').toLowerCase().replace(/[^a-z0-9-_]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || `ch-${dc.id.slice(-4)}`;
        const id = cleanSlug === 'annc' ? 'announcements' : cleanSlug;
        const minRole = catName === 'INFO' || catName === 'DROPS' ? 'admin' : 'member';
        const row = {
          id,
          name: dc.name,
          category: catName,
          topic: String(dc.topic || '').slice(0, 120),
          slowmode_sec: Math.min(300, dc.rate_limit_per_user || 0),
          min_post_role: minRole,
          sort_order: i + 1
        };
        if (existingIds.has(id)) {
          await sbRest(`async_channels?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: row });
        } else {
          await sbRest('async_channels', { method: 'POST', body: row });
        }
        synced++;
      }

      res.json({ ok: true, synced });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Moderation: purge channel messages (last N or all)
  app.post('/api/async-chat/mod/purge', async (req, res) => {
    try {
      const actor = await getAuthUser(req);
      if (!actor || roleRank(actor.role) < roleRank('admin')) {
        return res.status(403).json({ error: 'Admin+ required.' });
      }
      const channelId = String(req.body?.channel_id || '').trim();
      if (!channelId) return res.status(400).json({ error: 'Missing channel_id.' });
      await sbRest(`async_messages?channel_id=eq.${encodeURIComponent(channelId)}`, { method: 'DELETE' });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}

module.exports = { registerAsyncChatRoutes };
