const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const KEYS_FILE = path.join(DATA_DIR, 'runtime-keys.json');
const STATE_FILE = path.join(DATA_DIR, 'community-state.json');

const MANAGED_KEYS = [
  'CLOUDFLARE_ACCOUNT_ID',
  'CLOUDFLARE_API_TOKEN',
  'TAKO_KEY',
  'TMDB_API_KEY'
];

const BADGE_DEFS = [
  { id: 'first_visit', label: 'Explorer', desc: 'Joined Async Hub', xpReq: 0 },
  { id: 'gamer', label: 'Arcade Regular', desc: 'Joined a game room or played', xpReq: 25 },
  { id: 'social', label: 'Party Host', desc: 'Hosted a listening/watch party', xpReq: 50 },
  { id: 'voter', label: 'Voice of Async', desc: 'Voted in polls or requests', xpReq: 75 },
  { id: 'veteran', label: 'Async Legend', desc: 'Reached 200+ XP', xpReq: 200 }
];

const XP_VALUES = {
  visit: 5,
  game: 15,
  music_party: 20,
  watch_party: 20,
  vote: 10,
  request: 15,
  theme_share: 15,
  sync_save: 10,
  copilot: 8
};

function ensureDir() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch {}
}

function makeCode(len = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += chars[bytes[i] % chars.length];
  return out;
}

// ==================== RUNTIME SERVER KEYS (chmod 600) ====================
let runtimeKeysCache = null;

function loadRuntimeKeys() {
  if (runtimeKeysCache) return runtimeKeysCache;
  try {
    if (fs.existsSync(KEYS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf8'));
      runtimeKeysCache = parsed && typeof parsed === 'object' ? parsed : {};
    } else {
      runtimeKeysCache = {};
    }
  } catch {
    runtimeKeysCache = {};
  }
  return runtimeKeysCache;
}

function getRuntimeKey(name) {
  const keys = loadRuntimeKeys();
  const rt = String(keys[name] || '').trim();
  if (rt) return rt;
  return String(process.env[name] || '').trim();
}

function getRuntimeKeyStatus() {
  const keys = loadRuntimeKeys();
  const out = {};
  for (const name of MANAGED_KEYS) {
    const rt = String(keys[name] || '').trim();
    const envVal = String(process.env[name] || '').trim();
    const val = rt || envVal;
    const preview = val
      ? (val.length <= 6 ? '••••••' : `••••${val.slice(-4)}`)
      : '';
    out[name] = {
      configured: Boolean(val),
      source: rt ? 'runtime' : (envVal ? 'env' : 'none'),
      preview
    };
  }
  return out;
}

function saveRuntimeKeys(updates = {}) {
  ensureDir();
  const keys = { ...loadRuntimeKeys() };
  for (const name of MANAGED_KEYS) {
    if (!(name in updates)) continue;
    const raw = updates[name];
    if (raw === null || raw === '') {
      delete keys[name];
    } else if (typeof raw === 'string') {
      keys[name] = raw.trim();
    }
  }
  runtimeKeysCache = keys;
  const tmp = KEYS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(keys, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, KEYS_FILE);
  try { fs.chmodSync(KEYS_FILE, 0o600); } catch {}
  return getRuntimeKeyStatus();
}

// ==================== COMMUNITY STATE STORE ====================
function defaultState() {
  return {
    presence: {},       // clientId -> { clientId, name, activity, view, joinCode, updatedAt }
    activity: [],       // [{ id, icon, text, createdAt }]
    musicParties: {},   // code -> { code, hostClientId, hostName, track, playing, progress, members, messages, lastBurst, updatedAt }
    gameRooms: {},      // code -> { code, hostClientId, hostName, gameTitle, gameId, players: { cid: { name, score, updatedAt } }, createdAt, updatedAt }
    profiles: {},       // clientId -> { clientId, name, xp, level, badges: [], stats: {}, updatedAt }
    syncVault: {},      // code -> { code, payload, updatedAt }
    themes: {},         // code -> { code, name, author, theme, createdAt }
    requests: [],       // [{ id, category, title, details, author, votes: [], createdAt }]
    polls: [
      {
        id: 'poll_seed_1',
        question: 'What should our next live event be?',
        options: [
          { id: 'opt_1', label: 'Movie Watch Party', votes: [] },
          { id: 'opt_2', label: 'Music Listening Party', votes: [] },
          { id: 'opt_3', label: 'Game Tournament', votes: [] }
        ],
        createdAt: new Date().toISOString()
      }
    ]
  };
}

let stateCache = null;

function getState() {
  if (stateCache) return stateCache;
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      stateCache = { ...defaultState(), ...(raw && typeof raw === 'object' ? raw : {}) };
    } else {
      stateCache = defaultState();
    }
  } catch {
    stateCache = defaultState();
  }
  return stateCache;
}

let persistTimer = null;
function saveStateSoon() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      ensureDir();
      const tmp = STATE_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(getState(), null, 2));
      fs.renameSync(tmp, STATE_FILE);
    } catch (err) {
      console.warn('community-state save error:', err.message);
    }
  }, 400);
}

function logActivity(icon, text) {
  const st = getState();
  st.activity.unshift({
    id: 'act_' + crypto.randomBytes(5).toString('hex'),
    icon: String(icon || 'sparkles'),
    text: String(text || '').slice(0, 140),
    createdAt: new Date().toISOString()
  });
  if (st.activity.length > 40) st.activity = st.activity.slice(0, 40);
  saveStateSoon();
}

function getActivity(limit = 20) {
  return getState().activity.slice(0, Math.max(1, Math.min(40, Number(limit) || 20)));
}

// ---------- Presence / Live Lobby ----------
function updatePresence({ clientId, name = 'Guest', view = 'home', activity = '', joinCode = '' }) {
  const cid = String(clientId || '').trim().slice(0, 80);
  if (!cid) return null;
  const st = getState();
  const entry = {
    clientId: cid,
    name: String(name || 'Guest').trim().slice(0, 32) || 'Guest',
    view: String(view || 'home').trim().slice(0, 32),
    activity: String(activity || '').trim().slice(0, 80),
    joinCode: String(joinCode || '').trim().toUpperCase().slice(0, 12),
    updatedAt: Date.now()
  };
  st.presence[cid] = entry;
  // Prune stale presence (> 90s)
  const cutoff = Date.now() - 90_000;
  for (const [k, v] of Object.entries(st.presence)) {
    if (!v || (v.updatedAt || 0) < cutoff) delete st.presence[k];
  }
  saveStateSoon();
  return entry;
}

function getLobbySnapshot() {
  const st = getState();
  const cutoff = Date.now() - 90_000;
  const members = Object.values(st.presence)
    .filter(v => v && (v.updatedAt || 0) >= cutoff)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, 40);
  const rooms = Object.values(st.gameRooms)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, 12)
    .map(formatGameRoom);
  const musicParties = Object.values(st.musicParties)
    .filter(p => (Date.now() - (p.updatedAt || 0)) < 3_600_000)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, 8)
    .map(p => ({
      code: p.code,
      hostName: p.hostName,
      trackTitle: p.track?.title || 'Listening',
      trackArtist: p.track?.artist || '',
      listenerCount: Object.keys(p.members || {}).length
    }));
  return {
    onlineCount: members.length,
    members,
    gameRooms: rooms,
    musicParties,
    activity: getActivity(18)
  };
}

// ---------- Profile, XP & Badges ----------
function computeLevel(xp) {
  return Math.max(1, Math.floor(Math.sqrt(Math.max(0, Number(xp) || 0) / 25)) + 1);
}

function ensureProfile(clientId, name = 'Guest') {
  const cid = String(clientId || '').trim().slice(0, 80);
  if (!cid) return null;
  const st = getState();
  if (!st.profiles[cid]) {
    st.profiles[cid] = {
      clientId: cid,
      name: String(name || 'Guest').trim().slice(0, 32) || 'Guest',
      xp: 0,
      level: 1,
      badges: ['first_visit'],
      stats: {},
      updatedAt: Date.now()
    };
  } else if (name && name !== 'Guest') {
    st.profiles[cid].name = String(name).trim().slice(0, 32);
  }
  return st.profiles[cid];
}

function awardXp({ clientId, name = 'Guest', action = 'visit' }) {
  const prof = ensureProfile(clientId, name);
  if (!prof) return null;
  const gain = XP_VALUES[action] || 5;
  prof.xp = (Number(prof.xp) || 0) + gain;
  prof.level = computeLevel(prof.xp);
  prof.stats[action] = (Number(prof.stats[action]) || 0) + 1;
  const badgeSet = new Set(prof.badges || ['first_visit']);
  if (action === 'game') badgeSet.add('gamer');
  if (action === 'music_party' || action === 'watch_party') badgeSet.add('social');
  if (action === 'vote' || action === 'request') badgeSet.add('voter');
  if (prof.xp >= 200) badgeSet.add('veteran');
  prof.badges = Array.from(badgeSet);
  prof.updatedAt = Date.now();
  saveStateSoon();
  return { ...prof, gain, badgeDefs: BADGE_DEFS };
}

function getProfile(clientId, name = 'Guest') {
  const prof = ensureProfile(clientId, name);
  if (!prof) return null;
  saveStateSoon();
  return { ...prof, badgeDefs: BADGE_DEFS };
}

function getLeaderboard(limit = 12) {
  const st = getState();
  return Object.values(st.profiles)
    .sort((a, b) => (b.xp || 0) - (a.xp || 0))
    .slice(0, Math.max(1, Math.min(30, Number(limit) || 12)))
    .map((p, idx) => ({
      rank: idx + 1,
      name: p.name || 'Guest',
      xp: p.xp || 0,
      level: computeLevel(p.xp || 0),
      badges: p.badges || []
    }));
}

// ---------- Synced Listening Parties (Music) ----------
function createMusicParty({ hostClientId, hostName = 'Host', track = null }) {
  const cid = String(hostClientId || '').trim().slice(0, 80);
  if (!cid) return null;
  const st = getState();
  let code = makeCode(6);
  while (st.musicParties[code]) code = makeCode(6);
  const now = Date.now();
  const party = {
    code,
    hostClientId: cid,
    hostName: String(hostName || 'Host').slice(0, 32),
    track: track || null,
    playing: true,
    progress: 0,
    members: { [cid]: { clientId: cid, name: String(hostName || 'Host').slice(0, 32), lastSeen: now } },
    messages: [],
    lastBurst: null,
    createdAt: now,
    updatedAt: now
  };
  st.musicParties[code] = party;
  logActivity('music', `${party.hostName} started a Listening Party (${code})`);
  awardXp({ clientId: cid, name: party.hostName, action: 'music_party' });
  saveStateSoon();
  return formatMusicParty(party);
}

function formatMusicParty(p) {
  const cutoff = Date.now() - 35_000;
  const members = Object.values(p.members || {}).filter(m => (m.lastSeen || 0) >= cutoff);
  return {
    code: p.code,
    hostClientId: p.hostClientId,
    hostName: p.hostName,
    track: p.track,
    playing: Boolean(p.playing),
    progress: Number(p.progress) || 0,
    members,
    messages: (p.messages || []).slice(-40),
    lastBurst: p.lastBurst || null,
    updatedAt: p.updatedAt
  };
}

function getMusicParty(code, { clientId = '', name = 'Guest' } = {}) {
  const clean = String(code || '').trim().toUpperCase();
  const p = getState().musicParties[clean];
  if (!p) return null;
  if (clientId) {
    p.members[clientId] = { clientId, name: String(name || 'Guest').slice(0, 32), lastSeen: Date.now() };
    saveStateSoon();
  }
  return formatMusicParty(p);
}

function syncMusicParty(code, { hostClientId, track, playing, progress }) {
  const clean = String(code || '').trim().toUpperCase();
  const p = getState().musicParties[clean];
  if (!p || p.hostClientId !== hostClientId) return null;
  if (track !== undefined) p.track = track;
  if (typeof playing === 'boolean') p.playing = playing;
  if (Number.isFinite(Number(progress))) p.progress = Math.max(0, Number(progress));
  p.updatedAt = Date.now();
  saveStateSoon();
  return formatMusicParty(p);
}

function addMusicPartyMessage(code, { clientId, senderName = 'Guest', body }) {
  const clean = String(code || '').trim().toUpperCase();
  const p = getState().musicParties[clean];
  const txt = String(body || '').trim().slice(0, 300);
  if (!p || !txt) return null;
  const msg = {
    id: 'mpm_' + crypto.randomBytes(5).toString('hex'),
    clientId: String(clientId || ''),
    senderName: String(senderName || 'Guest').slice(0, 32),
    body: txt,
    createdAt: new Date().toISOString()
  };
  p.messages.push(msg);
  if (p.messages.length > 60) p.messages = p.messages.slice(-60);
  p.updatedAt = Date.now();
  saveStateSoon();
  return msg;
}

function burstMusicParty(code, { emoji = '🔥', senderName = 'Guest' }) {
  const clean = String(code || '').trim().toUpperCase();
  const p = getState().musicParties[clean];
  if (!p) return null;
  p.lastBurst = {
    id: 'mb_' + crypto.randomBytes(4).toString('hex'),
    emoji: String(emoji || '🔥').slice(0, 8),
    by: String(senderName || 'Guest').slice(0, 32),
    at: Date.now()
  };
  saveStateSoon();
  return p.lastBurst;
}

function leaveMusicParty(code, clientId) {
  const clean = String(code || '').trim().toUpperCase();
  const p = getState().musicParties[clean];
  if (!p) return false;
  delete p.members[clientId];
  saveStateSoon();
  return true;
}

// ---------- Game Rooms & Quick Tournaments ----------
function formatGameRoom(r) {
  const leaderboard = Object.values(r.players || {})
    .sort((a, b) => (b.score || 0) - (a.score || 0));
  return {
    code: r.code,
    hostClientId: r.hostClientId,
    hostName: r.hostName,
    gameTitle: r.gameTitle,
    gameId: r.gameId || '',
    players: leaderboard,
    playerCount: leaderboard.length,
    updatedAt: r.updatedAt,
    createdAt: r.createdAt
  };
}

function createGameRoom({ hostClientId, hostName = 'Host', gameTitle = 'Arcade Challenge', gameId = '' }) {
  const cid = String(hostClientId || '').trim().slice(0, 80);
  if (!cid) return null;
  const st = getState();
  let code = makeCode(6);
  while (st.gameRooms[code]) code = makeCode(6);
  const now = Date.now();
  const room = {
    code,
    hostClientId: cid,
    hostName: String(hostName || 'Host').slice(0, 32),
    gameTitle: String(gameTitle || 'Arcade Challenge').slice(0, 60),
    gameId: String(gameId || '').slice(0, 60),
    players: {
      [cid]: { clientId: cid, name: String(hostName || 'Host').slice(0, 32), score: 0, updatedAt: now }
    },
    createdAt: now,
    updatedAt: now
  };
  st.gameRooms[code] = room;
  logActivity('gamepad', `${room.hostName} opened a game room for ${room.gameTitle} (${code})`);
  awardXp({ clientId: cid, name: room.hostName, action: 'game' });
  saveStateSoon();
  return formatGameRoom(room);
}

function getGameRoom(code, { clientId = '', name = 'Guest' } = {}) {
  const clean = String(code || '').trim().toUpperCase();
  const r = getState().gameRooms[clean];
  if (!r) return null;
  if (clientId && !r.players[clientId]) {
    r.players[clientId] = { clientId, name: String(name || 'Guest').slice(0, 32), score: 0, updatedAt: Date.now() };
    saveStateSoon();
  }
  return formatGameRoom(r);
}

function submitGameRoomScore(code, { clientId, name = 'Guest', score = 0 }) {
  const clean = String(code || '').trim().toUpperCase();
  const r = getState().gameRooms[clean];
  if (!r || !clientId) return null;
  const num = Number(score);
  if (!Number.isFinite(num)) return null;
  const prev = r.players[clientId];
  r.players[clientId] = {
    clientId,
    name: String(name || prev?.name || 'Guest').slice(0, 32),
    score: Math.max(prev?.score || 0, Math.round(num)),
    updatedAt: Date.now()
  };
  r.updatedAt = Date.now();
  awardXp({ clientId, name: r.players[clientId].name, action: 'game' });
  saveStateSoon();
  return formatGameRoom(r);
}

function listGameRooms() {
  return Object.values(getState().gameRooms)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, 20)
    .map(formatGameRoom);
}

// ---------- Cross-Device Sync Vault ----------
function saveSyncState({ code = '', clientId = '', payload = {} }) {
  const st = getState();
  let syncCode = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  if (!syncCode) {
    syncCode = makeCode(6);
    while (st.syncVault[syncCode]) syncCode = makeCode(6);
  }
  st.syncVault[syncCode] = {
    code: syncCode,
    payload: payload && typeof payload === 'object' ? payload : {},
    updatedAt: new Date().toISOString()
  };
  if (clientId) awardXp({ clientId, action: 'sync_save' });
  saveStateSoon();
  return { code: syncCode, updatedAt: st.syncVault[syncCode].updatedAt };
}

function loadSyncState(code) {
  const clean = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return getState().syncVault[clean] || null;
}

// ---------- Shareable Custom Themes ----------
function saveCustomTheme({ name = 'Custom Theme', author = 'Guest', clientId = '', theme = {} }) {
  const st = getState();
  let code = makeCode(6);
  while (st.themes[code]) code = makeCode(6);
  const entry = {
    code,
    name: String(name || 'Custom Theme').slice(0, 40),
    author: String(author || 'Guest').slice(0, 32),
    theme: {
      accent: /^#[0-9a-fA-F]{6}$/.test(String(theme?.accent || '')) ? theme.accent : '#60a5fa',
      bgTop: /^#[0-9a-fA-F]{6}$/.test(String(theme?.bgTop || '')) ? theme.bgTop : '#090d16',
      bgBottom: /^#[0-9a-fA-F]{6}$/.test(String(theme?.bgBottom || '')) ? theme.bgBottom : '#112240'
    },
    createdAt: new Date().toISOString()
  };
  st.themes[code] = entry;
  logActivity('palette', `${entry.author} shared theme "${entry.name}" (${code})`);
  if (clientId) awardXp({ clientId, name: entry.author, action: 'theme_share' });
  saveStateSoon();
  return entry;
}

function getCustomTheme(code) {
  const clean = String(code || '').trim().toUpperCase();
  return getState().themes[clean] || null;
}

// ---------- Community Requests & Live Polls ----------
function listRequests() {
  return [...getState().requests].sort((a, b) => (b.votes?.length || 0) - (a.votes?.length || 0));
}

function createRequest({ category = 'game', title, details = '', author = 'Guest', clientId = '' }) {
  const cleanTitle = String(title || '').trim().slice(0, 80);
  if (!cleanTitle) return null;
  const st = getState();
  const req = {
    id: 'req_' + crypto.randomBytes(5).toString('hex'),
    category: ['game', 'movie', 'feature'].includes(category) ? category : 'feature',
    title: cleanTitle,
    details: String(details || '').trim().slice(0, 240),
    author: String(author || 'Guest').slice(0, 32),
    votes: clientId ? [clientId] : [],
    createdAt: new Date().toISOString()
  };
  st.requests.unshift(req);
  if (st.requests.length > 80) st.requests = st.requests.slice(0, 80);
  logActivity('plus', `${req.author} requested ${req.category}: ${req.title}`);
  if (clientId) awardXp({ clientId, name: req.author, action: 'request' });
  saveStateSoon();
  return req;
}

function toggleRequestVote(id, clientId, name = 'Guest') {
  if (!clientId) return null;
  const item = getState().requests.find(r => r.id === id);
  if (!item) return null;
  item.votes = Array.isArray(item.votes) ? item.votes : [];
  const idx = item.votes.indexOf(clientId);
  if (idx >= 0) item.votes.splice(idx, 1);
  else {
    item.votes.push(clientId);
    awardXp({ clientId, name, action: 'vote' });
  }
  saveStateSoon();
  return item;
}

function deleteRequest(id) {
  const st = getState();
  const before = st.requests.length;
  st.requests = st.requests.filter(r => r.id !== id);
  if (st.requests.length !== before) saveStateSoon();
  return st.requests.length !== before;
}

function listPolls() {
  return getState().polls;
}

function createPoll({ question, options = [] }) {
  const q = String(question || '').trim().slice(0, 120);
  const opts = (Array.isArray(options) ? options : [])
    .map(o => String(o || '').trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, 6);
  if (!q || opts.length < 2) return null;
  const st = getState();
  const poll = {
    id: 'poll_' + crypto.randomBytes(5).toString('hex'),
    question: q,
    options: opts.map((label, i) => ({ id: `opt_${i + 1}`, label, votes: [] })),
    createdAt: new Date().toISOString()
  };
  st.polls.unshift(poll);
  if (st.polls.length > 15) st.polls = st.polls.slice(0, 15);
  logActivity('poll', `New live poll: ${poll.question}`);
  saveStateSoon();
  return poll;
}

function votePoll(pollId, optionId, clientId, name = 'Guest') {
  if (!clientId) return null;
  const poll = getState().polls.find(p => p.id === pollId);
  if (!poll) return null;
  let voted = false;
  for (const opt of poll.options) {
    opt.votes = Array.isArray(opt.votes) ? opt.votes : [];
    const idx = opt.votes.indexOf(clientId);
    if (idx >= 0) opt.votes.splice(idx, 1);
    if (opt.id === optionId) {
      opt.votes.push(clientId);
      voted = true;
    }
  }
  if (voted) awardXp({ clientId, name, action: 'vote' });
  saveStateSoon();
  return poll;
}

function deletePoll(id) {
  const st = getState();
  const before = st.polls.length;
  st.polls = st.polls.filter(p => p.id !== id);
  if (st.polls.length !== before) saveStateSoon();
  return st.polls.length !== before;
}

module.exports = {
  MANAGED_KEYS,
  BADGE_DEFS,
  getRuntimeKey,
  getRuntimeKeyStatus,
  saveRuntimeKeys,
  logActivity,
  getActivity,
  updatePresence,
  getLobbySnapshot,
  awardXp,
  getProfile,
  getLeaderboard,
  createMusicParty,
  getMusicParty,
  syncMusicParty,
  addMusicPartyMessage,
  burstMusicParty,
  leaveMusicParty,
  createGameRoom,
  getGameRoom,
  submitGameRoomScore,
  listGameRooms,
  saveSyncState,
  loadSyncState,
  saveCustomTheme,
  getCustomTheme,
  listRequests,
  createRequest,
  toggleRequestVote,
  deleteRequest,
  listPolls,
  createPoll,
  votePoll,
  deletePoll
};
