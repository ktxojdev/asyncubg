const crypto = require('crypto');
const { Pool } = require('pg');

let pool = null;
let schemaPromise = null;

function getConnectionString() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL || '';
}

function isDbConfigured() {
  return Boolean(getConnectionString().trim());
}

function getPool() {
  if (!isDbConfigured()) return null;
  if (!pool) {
    const conn = getConnectionString();
    const isLocal = conn.includes('localhost') || conn.includes('127.0.0.1');
    pool = new Pool({
      connectionString: conn,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 15000,
      connectionTimeoutMillis: 8000
    });
  }
  return pool;
}

async function ensureSchema() {
  const p = getPool();
  if (!p) return false;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await p.query(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL,
          username_lower TEXT UNIQUE NOT NULL,
          email TEXT DEFAULT '',
          password_hash TEXT NOT NULL,
          password_salt TEXT NOT NULL,
          display_name TEXT NOT NULL,
          bio TEXT DEFAULT '',
          pronouns TEXT DEFAULT '',
          avatar_url TEXT DEFAULT '',
          banner TEXT DEFAULT '',
          profile_json JSONB DEFAULT '{}'::jsonb,
          data_json JSONB DEFAULT '{}'::jsonb,
          role TEXT DEFAULT 'member',
          plan TEXT DEFAULT 'free',
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      await p.query(`CREATE INDEX IF NOT EXISTS idx_users_email ON users (LOWER(email));`);
      await p.query(`
        CREATE TABLE IF NOT EXISTS auth_sessions (
          token_hash TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      await p.query(`CREATE INDEX IF NOT EXISTS idx_sessions_user ON auth_sessions (user_id);`);
      await p.query(`
        CREATE TABLE IF NOT EXISTS user_identities (
          provider TEXT NOT NULL,
          provider_user_id TEXT NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          provider_email TEXT DEFAULT '',
          provider_username TEXT DEFAULT '',
          provider_avatar TEXT DEFAULT '',
          linked_at TIMESTAMPTZ DEFAULT NOW(),
          PRIMARY KEY (provider, provider_user_id)
        );
      `);
      await p.query(`CREATE INDEX IF NOT EXISTS idx_user_identities_user ON user_identities (user_id);`);
      await p.query(`
        CREATE TABLE IF NOT EXISTS site_reviews (
          id TEXT PRIMARY KEY,
          user_key TEXT UNIQUE NOT NULL,
          author_name TEXT NOT NULL,
          avatar_url TEXT DEFAULT '',
          rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
          body TEXT NOT NULL,
          verified BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS yt_likes (
          video_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          PRIMARY KEY (video_id, user_id)
        );
      `);
      await p.query(`ALTER TABLE yt_likes DROP CONSTRAINT IF EXISTS yt_likes_user_id_fkey;`);
      await p.query(`
        CREATE TABLE IF NOT EXISTS yt_reactions (
          video_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          emoji TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          PRIMARY KEY (video_id, user_id, emoji)
        );
      `);
      await p.query(`ALTER TABLE yt_reactions DROP CONSTRAINT IF EXISTS yt_reactions_user_id_fkey;`);
      await p.query(`
        CREATE TABLE IF NOT EXISTS yt_comments (
          id TEXT PRIMARY KEY,
          video_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          author_name TEXT NOT NULL,
          author_avatar TEXT DEFAULT '',
          body TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      await p.query(`ALTER TABLE yt_comments DROP CONSTRAINT IF EXISTS yt_comments_user_id_fkey;`);
      await p.query(`CREATE INDEX IF NOT EXISTS idx_yt_comments_video ON yt_comments (video_id, created_at DESC);`);
      await p.query(`
        CREATE TABLE IF NOT EXISTS yt_subscriptions (
          channel_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          channel_name TEXT NOT NULL,
          channel_avatar TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT NOW(),
          PRIMARY KEY (channel_id, user_id)
        );
      `);
      await p.query(`ALTER TABLE yt_subscriptions DROP CONSTRAINT IF EXISTS yt_subscriptions_user_id_fkey;`);
      await p.query(`
        CREATE TABLE IF NOT EXISTS live_visitors (
          client_id TEXT PRIMARY KEY,
          label TEXT DEFAULT '',
          page TEXT DEFAULT 'home',
          user_agent TEXT DEFAULT '',
          viewport TEXT DEFAULT '',
          username TEXT DEFAULT '',
          visitor_name TEXT DEFAULT '',
          location TEXT DEFAULT '',
          started_at TIMESTAMPTZ DEFAULT NOW(),
          last_seen TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      await p.query(`ALTER TABLE live_visitors ADD COLUMN IF NOT EXISTS visitor_name TEXT DEFAULT '';`);
      await p.query(`ALTER TABLE live_visitors ADD COLUMN IF NOT EXISTS location TEXT DEFAULT '';`);
      await p.query(`ALTER TABLE live_visitors ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT FALSE;`);
      await p.query(`ALTER TABLE live_visitors ADD COLUMN IF NOT EXISTS chat_unlocked_at TIMESTAMPTZ;`);
      await p.query(`ALTER TABLE live_visitors ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT FALSE;`);
      await p.query(`ALTER TABLE live_visitors ADD COLUMN IF NOT EXISTS lock_message TEXT DEFAULT '';`);
      await p.query(`
        CREATE TABLE IF NOT EXISTS live_announcements (
          id TEXT PRIMARY KEY,
          title TEXT DEFAULT 'Async',
          message TEXT NOT NULL,
          created_by TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS live_chat_messages (
          id TEXT PRIMARY KEY,
          client_id TEXT NOT NULL,
          sender TEXT NOT NULL CHECK (sender IN ('owner', 'visitor')),
          body TEXT NOT NULL,
          image_url TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      await p.query(`ALTER TABLE live_chat_messages ADD COLUMN IF NOT EXISTS image_url TEXT DEFAULT '';`);
      await p.query(`ALTER TABLE live_chat_messages ADD COLUMN IF NOT EXISTS edited BOOLEAN DEFAULT FALSE;`);
      await p.query(`ALTER TABLE live_chat_messages ADD COLUMN IF NOT EXISTS reactions JSONB DEFAULT '{}'::jsonb;`);
      await p.query(`ALTER TABLE live_chat_messages ADD COLUMN IF NOT EXISTS reply_to_id TEXT REFERENCES live_chat_messages(id) ON DELETE SET NULL;`);
      await p.query(`CREATE INDEX IF NOT EXISTS idx_live_chat_client ON live_chat_messages (client_id, created_at ASC);`);
      await p.query(`
        CREATE TABLE IF NOT EXISTS watch_parties (
          code TEXT PRIMARY KEY,
          host_client_id TEXT NOT NULL,
          host_name TEXT DEFAULT 'Host',
          media_type TEXT NOT NULL,
          media_id TEXT NOT NULL,
          media_title TEXT DEFAULT '',
          poster TEXT DEFAULT '',
          season INTEGER DEFAULT 1,
          episode INTEGER DEFAULT 1,
          provider TEXT DEFAULT 'tako',
          is_playing BOOLEAN DEFAULT TRUE,
          playback_time DOUBLE PRECISION DEFAULT 0,
          last_burst JSONB DEFAULT '{}'::jsonb,
          updated_at TIMESTAMPTZ DEFAULT NOW(),
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS watch_party_members (
          code TEXT NOT NULL REFERENCES watch_parties(code) ON DELETE CASCADE,
          client_id TEXT NOT NULL,
          display_name TEXT DEFAULT 'Guest',
          last_seen TIMESTAMPTZ DEFAULT NOW(),
          PRIMARY KEY (code, client_id)
        );
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS watch_party_messages (
          id TEXT PRIMARY KEY,
          code TEXT NOT NULL REFERENCES watch_parties(code) ON DELETE CASCADE,
          client_id TEXT NOT NULL,
          sender_name TEXT NOT NULL,
          body TEXT NOT NULL,
          reactions JSONB DEFAULT '{}'::jsonb,
          edited BOOLEAN DEFAULT FALSE,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      await p.query(`CREATE INDEX IF NOT EXISTS idx_wp_msgs_code ON watch_party_messages (code, created_at ASC);`);
      await p.query(`
        CREATE TABLE IF NOT EXISTS live_commands (
          id TEXT PRIMARY KEY,
          target_client_id TEXT NOT NULL,
          action TEXT NOT NULL,
          payload JSONB DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      await p.query(`CREATE INDEX IF NOT EXISTS idx_live_commands_target ON live_commands (target_client_id, created_at DESC);`);
      await p.query(`
        CREATE TABLE IF NOT EXISTS live_site_config (
          key TEXT PRIMARY KEY,
          value JSONB DEFAULT '{}'::jsonb,
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      return true;
    })().catch(err => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), String(salt), 64).toString('hex');
}

function verifyPassword(password, salt, expectedHash) {
  if (!salt || !expectedHash) return false;
  try {
    const actualBuf = Buffer.from(hashPassword(password, salt), 'hex');
    const expectedBuf = Buffer.from(String(expectedHash), 'hex');
    if (actualBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
  } catch {
    return false;
  }
}

function hashToken(token) {
  const secret = process.env.MIDNIGHT_AUTH_SECRET || 'async-default-session-secret';
  return crypto.createHmac('sha256', secret).update(String(token || '')).digest('hex');
}

function formatDbUser(row) {
  if (!row) return null;
  const profileJson = (row.profile_json && typeof row.profile_json === 'object') ? row.profile_json : {};
  const dataJson = (row.data_json && typeof row.data_json === 'object') ? row.data_json : {};
  return {
    id: row.id,
    username: row.username,
    email: row.email || '',
    display_name: row.display_name || row.username,
    bio: row.bio || '',
    pronouns: row.pronouns || '',
    avatar_url: row.avatar_url || `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(row.username)}`,
    banner: row.banner || '',
    role: row.role || 'member',
    plan: row.plan || 'free',
    profile: {
      ...profileJson,
      pronouns: row.pronouns || profileJson.pronouns || '',
      banner: row.banner || profileJson.banner || ''
    },
    data: dataJson,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function findUserByLogin(login) {
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const clean = String(login || '').trim().toLowerCase();
  if (!clean) return null;
  const res = await p.query(
    `SELECT * FROM users WHERE username_lower = $1 OR (email <> '' AND LOWER(email) = $1) LIMIT 1`,
    [clean]
  );
  return res.rows[0] || null;
}

async function findUserById(id) {
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const res = await p.query(`SELECT * FROM users WHERE id = $1 LIMIT 1`, [String(id)]);
  return res.rows[0] || null;
}

async function createUser({ username, email = '', password, displayName = '', bio = '', avatarUrl = '', banner = '', profile = {}, data = {} }) {
  await ensureSchema();
  const p = getPool();
  if (!p) throw new Error('Database not configured');
  const cleanUser = String(username || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);
  const id = 'usr_' + crypto.randomUUID();
  const safeAvatar = avatarUrl || `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(cleanUser)}`;
  const res = await p.query(
    `INSERT INTO users (id, username, username_lower, email, password_hash, password_salt, display_name, bio, avatar_url, banner, profile_json, data_json)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb)
     RETURNING *`,
    [
      id,
      cleanUser,
      cleanUser.toLowerCase(),
      cleanEmail,
      passwordHash,
      salt,
      String(displayName || cleanUser).slice(0, 32),
      String(bio || '').slice(0, 350),
      safeAvatar,
      String(banner || ''),
      JSON.stringify(profile || {}),
      JSON.stringify(data || {})
    ]
  );
  return formatDbUser(res.rows[0]);
}

async function createSession(userId, ttlDays = 30) {
  await ensureSchema();
  const p = getPool();
  if (!p) throw new Error('Database not configured');
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlDays * 86400 * 1000);
  await p.query(
    `INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)`,
    [tokenHash, userId, expiresAt]
  );
  return rawToken;
}

async function listUserIdentities(userId) {
  if (!userId) return [];
  await ensureSchema();
  const p = getPool();
  if (!p) return [];
  const res = await p.query(
    `SELECT provider, provider_user_id, provider_email, provider_username, provider_avatar, linked_at
     FROM user_identities
     WHERE user_id = $1
     ORDER BY linked_at ASC`,
    [String(userId)]
  );
  return res.rows.map(r => ({
    provider: r.provider,
    providerUserId: r.provider_user_id,
    email: r.provider_email || '',
    username: r.provider_username || '',
    avatar: r.provider_avatar || '',
    linkedAt: r.linked_at
  }));
}

async function attachIdentities(user) {
  if (!user) return null;
  const identities = await listUserIdentities(user.id);
  return { ...user, identities };
}

async function findSessionUser(rawToken) {
  if (!rawToken) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const tokenHash = hashToken(rawToken);
  const res = await p.query(
    `SELECT u.* FROM auth_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW()
     LIMIT 1`,
    [tokenHash]
  );
  return attachIdentities(formatDbUser(res.rows[0]));
}

async function deleteSession(rawToken) {
  if (!rawToken) return;
  await ensureSchema();
  const p = getPool();
  if (!p) return;
  await p.query(`DELETE FROM auth_sessions WHERE token_hash = $1`, [hashToken(rawToken)]);
}

async function updateUserProfile(userId, patch = {}) {
  await ensureSchema();
  const p = getPool();
  if (!p) throw new Error('Database not configured');
  const existing = await findUserById(userId);
  if (!existing) return null;

  const curProfile = (existing.profile_json && typeof existing.profile_json === 'object') ? existing.profile_json : {};
  const nextProfile = patch.profile && typeof patch.profile === 'object'
    ? { ...curProfile, ...patch.profile }
    : curProfile;

  const displayName = patch.display_name !== undefined ? String(patch.display_name).slice(0, 32) : existing.display_name;
  const bio = patch.bio !== undefined ? String(patch.bio).slice(0, 350) : existing.bio;
  const pronouns = patch.pronouns !== undefined ? String(patch.pronouns).slice(0, 24) : (nextProfile.pronouns !== undefined ? String(nextProfile.pronouns).slice(0, 24) : existing.pronouns);
  const avatarUrl = patch.avatar_url !== undefined ? String(patch.avatar_url).slice(0, 100000) : existing.avatar_url;
  const banner = patch.banner !== undefined ? String(patch.banner).slice(0, 100000) : (nextProfile.banner !== undefined ? String(nextProfile.banner).slice(0, 100000) : existing.banner);

  nextProfile.pronouns = pronouns;
  nextProfile.banner = banner;

  const res = await p.query(
    `UPDATE users
     SET display_name = $2, bio = $3, pronouns = $4, avatar_url = $5, banner = $6, profile_json = $7::jsonb, updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [userId, displayName || existing.username, bio, pronouns, avatarUrl, banner, JSON.stringify(nextProfile)]
  );
  return attachIdentities(formatDbUser(res.rows[0]));
}

async function updateUserData(userId, incomingData = {}) {
  await ensureSchema();
  const p = getPool();
  if (!p) throw new Error('Database not configured');
  const existing = await findUserById(userId);
  if (!existing) return null;
  const curData = (existing.data_json && typeof existing.data_json === 'object') ? existing.data_json : {};
  const merged = { ...curData, ...incomingData };
  const res = await p.query(
    `UPDATE users SET data_json = $2::jsonb, updated_at = NOW() WHERE id = $1 RETURNING *`,
    [userId, JSON.stringify(merged)]
  );
  return attachIdentities(formatDbUser(res.rows[0]));
}

async function seedInitialReviewsIfEmpty(p) {
  const c = await p.query(`SELECT COUNT(*)::int AS cnt FROM site_reviews`);
  if ((c.rows[0]?.cnt || 0) > 0) return;
  const seed = [
    ['rev_seed_1', 'seed_1', 'Marcus T.', '', 5, 'Cleanest interface out there. VanillaPXY and cloud games open super fast with zero clutter.', true],
    ['rev_seed_2', 'seed_2', 'Elena R.', '', 5, 'Love having Movies, Music, AI, and VMs all in one glass workspace. Switching tabs feels instant.', true],
    ['rev_seed_3', 'seed_3', 'Devon K.', '', 5, '320kbps music audio sounds crisp and the frosted light-blue theme actually looks human-designed.', true],
    ['rev_seed_4', 'seed_4', 'Sophia L.', '', 5, 'Astra Cloud Games and the multi-OS WASM VMs work right from Chrome without downloading anything.', true],
    ['rev_seed_5', 'seed_5', 'Noah P.', '', 5, 'DOM Text Shield and Tab Disguise saved me during class. Best site on my bookmarks bar.', true],
    ['rev_seed_6', 'seed_6', 'Aria M.', '', 4, 'Super smooth UI and fast search. Having favorites synced to My List is super convenient.', true]
  ];
  for (const row of seed) {
    await p.query(
      `INSERT INTO site_reviews (id, user_key, author_name, avatar_url, rating, body, verified)
       VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (user_key) DO NOTHING`,
      row
    );
  }
}

async function listSiteReviews() {
  await ensureSchema();
  const p = getPool();
  if (!p) return [];
  await seedInitialReviewsIfEmpty(p);
  const res = await p.query(
    `SELECT id, author_name, avatar_url, rating, body, verified, created_at
     FROM site_reviews
     ORDER BY created_at DESC
     LIMIT 60`
  );
  return res.rows.map(r => ({
    id: r.id,
    name: r.author_name,
    avatar: r.avatar_url || '',
    rating: Number(r.rating || 5),
    body: r.body,
    verified: Boolean(r.verified),
    createdAt: r.created_at
  }));
}

async function hasReviewed(userKey) {
  if (!userKey) return false;
  await ensureSchema();
  const p = getPool();
  if (!p) return false;
  const res = await p.query(`SELECT 1 FROM site_reviews WHERE user_key = $1 LIMIT 1`, [String(userKey)]);
  return res.rows.length > 0;
}

async function createSiteReview({ userKey, authorName, avatarUrl = '', rating = 5, body }) {
  await ensureSchema();
  const p = getPool();
  if (!p) throw new Error('Database not configured');
  const id = 'rev_' + crypto.randomUUID();
  const safeRating = Math.max(1, Math.min(5, Math.round(Number(rating) || 5)));
  const res = await p.query(
    `INSERT INTO site_reviews (id, user_key, author_name, avatar_url, rating, body, verified)
     VALUES ($1, $2, $3, $4, $5, $6, TRUE)
     ON CONFLICT (user_key) DO NOTHING
     RETURNING id, author_name, avatar_url, rating, body, verified, created_at`,
    [
      id,
      String(userKey),
      String(authorName || 'Anonymous').trim().slice(0, 40),
      String(avatarUrl || '').slice(0, 180000),
      safeRating,
      String(body || '').trim().slice(0, 500)
    ]
  );
  if (!res.rows[0]) {
    return { duplicate: true };
  }
  const r = res.rows[0];
  return {
    duplicate: false,
    review: {
      id: r.id,
      name: r.author_name,
      avatar: r.avatar_url || '',
      rating: Number(r.rating || 5),
      body: r.body,
      verified: Boolean(r.verified),
      createdAt: r.created_at
    }
  };
}

const PROVIDER_DISPLAY_NAMES = {
  google: 'Google',
  microsoft: 'Microsoft',
  classlink: 'ClassLink',
  github: 'GitHub',
  discord: 'Discord'
};

async function linkOAuthIdentity({ userId, provider, providerUserId, email = '', username = '', avatar = '' }) {
  await ensureSchema();
  const p = getPool();
  if (!p) throw new Error('Database not configured');
  const normProvider = String(provider || '').trim().toLowerCase();
  const normPid = String(providerUserId || '').trim();
  if (!normProvider || !normPid) throw new Error('Invalid OAuth identity.');

  const existingUser = await findUserById(userId);
  if (!existingUser) throw new Error('Account not found.');

  const taken = await p.query(
    `SELECT user_id FROM user_identities WHERE provider = $1 AND provider_user_id = $2 LIMIT 1`,
    [normProvider, normPid]
  );
  if (taken.rows[0] && String(taken.rows[0].user_id) !== String(userId)) {
    const label = PROVIDER_DISPLAY_NAMES[normProvider] || normProvider;
    const err = new Error(`This ${label} account is already linked to another Async account. Unlink it there first.`);
    err.statusCode = 409;
    throw err;
  }

  await p.query(`DELETE FROM user_identities WHERE user_id = $1 AND provider = $2`, [String(userId), normProvider]);
  await p.query(
    `INSERT INTO user_identities (provider, provider_user_id, user_id, provider_email, provider_username, provider_avatar)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      normProvider,
      normPid,
      String(userId),
      String(email || '').trim().toLowerCase().slice(0, 160),
      String(username || '').trim().slice(0, 80),
      String(avatar || '').trim().slice(0, 500)
    ]
  );

  const cleanEmail = String(email || '').trim().toLowerCase();
  if (cleanEmail && !existingUser.email) {
    const emailConflict = await p.query(`SELECT 1 FROM users WHERE LOWER(email) = $1 AND id <> $2 LIMIT 1`, [cleanEmail, String(userId)]);
    if (emailConflict.rows.length === 0) {
      await p.query(`UPDATE users SET email = $2, updated_at = NOW() WHERE id = $1`, [String(userId), cleanEmail]);
    }
  }

  const updated = await findUserById(userId);
  return attachIdentities(formatDbUser(updated));
}

async function unlinkOAuthIdentity(userId, provider) {
  await ensureSchema();
  const p = getPool();
  if (!p) throw new Error('Database not configured');
  const normProvider = String(provider || '').trim().toLowerCase();
  await p.query(`DELETE FROM user_identities WHERE user_id = $1 AND provider = $2`, [String(userId), normProvider]);
  const updated = await findUserById(userId);
  return attachIdentities(formatDbUser(updated));
}

async function updateUserCredentials(userId, { email, newPassword } = {}) {
  await ensureSchema();
  const p = getPool();
  if (!p) throw new Error('Database not configured');
  const existing = await findUserById(userId);
  if (!existing) throw new Error('Account not found.');

  let nextEmail = existing.email || '';
  if (email !== undefined) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (cleanEmail) {
      const conflict = await p.query(
        `SELECT 1 FROM users WHERE LOWER(email) = $1 AND id <> $2 LIMIT 1`,
        [cleanEmail, String(userId)]
      );
      if (conflict.rows.length > 0) {
        const err = new Error('That email is already linked to another Async account.');
        err.statusCode = 409;
        throw err;
      }
    }
    nextEmail = cleanEmail;
  }

  let nextHash = existing.password_hash;
  let nextSalt = existing.password_salt;
  if (newPassword !== undefined && String(newPassword).length > 0) {
    const rawPass = String(newPassword);
    if (rawPass.length < 4) throw new Error('Password must be at least 4 characters.');
    nextSalt = crypto.randomBytes(16).toString('hex');
    nextHash = hashPassword(rawPass, nextSalt);
  }

  const res = await p.query(
    `UPDATE users SET email = $2, password_hash = $3, password_salt = $4, updated_at = NOW()
     WHERE id = $1 RETURNING *`,
    [String(userId), nextEmail, nextHash, nextSalt]
  );
  return attachIdentities(formatDbUser(res.rows[0]));
}

async function findOrCreateOAuthUser({ provider, providerUserId, email = '', name = '', username = '', avatar = '' }) {
  await ensureSchema();
  const p = getPool();
  if (!p) throw new Error('Database not configured');
  const normProvider = String(provider || '').trim().toLowerCase();
  const normPid = String(providerUserId || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanHandle = String(username || '').trim();
  const cleanAvatar = String(avatar || '').trim().slice(0, 100000);

  if (normProvider && normPid) {
    const linked = await p.query(
      `SELECT u.* FROM user_identities ui JOIN users u ON u.id = ui.user_id
       WHERE ui.provider = $1 AND ui.provider_user_id = $2 LIMIT 1`,
      [normProvider, normPid]
    );
    if (linked.rows[0]) {
      await p.query(
        `UPDATE user_identities
         SET provider_email = COALESCE(NULLIF($3, ''), provider_email),
             provider_username = COALESCE(NULLIF($4, ''), provider_username),
             provider_avatar = COALESCE(NULLIF($5, ''), provider_avatar)
         WHERE provider = $1 AND provider_user_id = $2`,
        [normProvider, normPid, cleanEmail, cleanHandle, cleanAvatar]
      );
      return attachIdentities(formatDbUser(linked.rows[0]));
    }
  }

  if (cleanEmail) {
    const existing = await p.query(`SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1`, [cleanEmail]);
    if (existing.rows[0]) {
      if (normProvider && normPid) {
        return linkOAuthIdentity({
          userId: existing.rows[0].id,
          provider: normProvider,
          providerUserId: normPid,
          email: cleanEmail,
          username: cleanHandle || name,
          avatar: cleanAvatar
        });
      }
      return attachIdentities(formatDbUser(existing.rows[0]));
    }
  }

  const baseRaw = cleanHandle || (cleanEmail ? cleanEmail.split('@')[0] : String(name || 'user'));
  const baseSlug = baseRaw.toLowerCase().replace(/[^a-z0-9_]+/g, '').slice(0, 18) || 'user';
  let candidate = baseSlug;
  for (let i = 0; i < 8; i++) {
    const check = await p.query(`SELECT 1 FROM users WHERE username_lower = $1 LIMIT 1`, [candidate]);
    if (check.rows.length === 0) break;
    candidate = `${baseSlug}_${Math.floor(1000 + Math.random() * 9000)}`;
  }
  const randomSecret = crypto.randomBytes(24).toString('hex');
  const created = await createUser({
    username: candidate,
    email: cleanEmail,
    password: randomSecret,
    displayName: String(name || cleanHandle || candidate).slice(0, 32),
    avatarUrl: cleanAvatar,
    profile: { [`${normProvider}Id`]: normPid }
  });
  if (normProvider && normPid) {
    return linkOAuthIdentity({
      userId: created.id,
      provider: normProvider,
      providerUserId: normPid,
      email: cleanEmail,
      username: cleanHandle || name || candidate,
      avatar: cleanAvatar
    });
  }
  return attachIdentities(created);
}

async function findOrCreateGoogleUser({ googleId, email = '', name = '', avatar = '' }) {
  return findOrCreateOAuthUser({
    provider: 'google',
    providerUserId: googleId,
    email,
    name,
    username: email || name,
    avatar
  });
}

async function setUserPlanByEmail(email, plan = 'plus') {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return 0;
  await ensureSchema();
  const p = getPool();
  if (!p) return 0;
  const safePlan = plan === 'plus' ? 'plus' : 'free';
  const res = await p.query(
    `UPDATE users SET plan = $2, updated_at = NOW() WHERE LOWER(email) = $1`,
    [cleanEmail, safePlan]
  );
  return res.rowCount || 0;
}

const YT_REACTION_EMOJIS = ['🔥', '❤️', '😂', '😮', '👏', '💯'];

async function getYtVideoSocial(videoId, userId = null, channelId = '') {
  const vid = String(videoId || '').trim();
  if (!vid) return { likesCount: 0, userLiked: false, reactions: [], comments: [], channelSubCount: 0, userSubscribed: false };
  await ensureSchema();
  const p = getPool();
  if (!p) return { likesCount: 0, userLiked: false, reactions: [], comments: [], channelSubCount: 0, userSubscribed: false };

  const [likesRes, myLikeRes, reactRes, myReactRes, commentsRes, subCountRes, mySubRes] = await Promise.all([
    p.query(`SELECT COUNT(*)::int AS cnt FROM yt_likes WHERE video_id = $1`, [vid]),
    userId ? p.query(`SELECT 1 FROM yt_likes WHERE video_id = $1 AND user_id = $2 LIMIT 1`, [vid, userId]) : Promise.resolve({ rowCount: 0 }),
    p.query(`SELECT emoji, COUNT(*)::int AS cnt FROM yt_reactions WHERE video_id = $1 GROUP BY emoji`, [vid]),
    userId ? p.query(`SELECT emoji FROM yt_reactions WHERE video_id = $1 AND user_id = $2`, [vid, userId]) : Promise.resolve({ rows: [] }),
    p.query(`SELECT id, video_id, user_id, author_name, author_avatar, body, created_at FROM yt_comments WHERE video_id = $1 ORDER BY created_at DESC LIMIT 100`, [vid]),
    channelId ? p.query(`SELECT COUNT(*)::int AS cnt FROM yt_subscriptions WHERE channel_id = $1`, [String(channelId)]) : Promise.resolve({ rows: [{ cnt: 0 }] }),
    (userId && channelId) ? p.query(`SELECT 1 FROM yt_subscriptions WHERE channel_id = $1 AND user_id = $2 LIMIT 1`, [String(channelId), userId]) : Promise.resolve({ rowCount: 0 })
  ]);

  const countsMap = new Map((reactRes.rows || []).map(r => [r.emoji, r.cnt]));
  const mineSet = new Set((myReactRes.rows || []).map(r => r.emoji));
  const reactions = YT_REACTION_EMOJIS.map(emoji => ({
    emoji,
    count: countsMap.get(emoji) || 0,
    active: mineSet.has(emoji)
  }));

  return {
    likesCount: likesRes.rows[0]?.cnt || 0,
    userLiked: (myLikeRes.rowCount || 0) > 0,
    reactions,
    comments: (commentsRes.rows || []).map(c => ({
      id: c.id,
      videoId: c.video_id,
      userId: c.user_id,
      authorName: c.author_name,
      authorAvatar: c.author_avatar,
      body: c.body,
      createdAt: c.created_at
    })),
    channelSubCount: subCountRes.rows[0]?.cnt || 0,
    userSubscribed: (mySubRes.rowCount || 0) > 0
  };
}

async function toggleYtLike(videoId, userId) {
  const vid = String(videoId || '').trim();
  if (!vid || !userId) return { liked: false, likesCount: 0 };
  await ensureSchema();
  const p = getPool();
  if (!p) return { liked: false, likesCount: 0 };
  const exists = await p.query(`SELECT 1 FROM yt_likes WHERE video_id = $1 AND user_id = $2`, [vid, userId]);
  let liked = false;
  if (exists.rowCount > 0) {
    await p.query(`DELETE FROM yt_likes WHERE video_id = $1 AND user_id = $2`, [vid, userId]);
    liked = false;
  } else {
    await p.query(`INSERT INTO yt_likes (video_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [vid, userId]);
    liked = true;
  }
  const cnt = await p.query(`SELECT COUNT(*)::int AS cnt FROM yt_likes WHERE video_id = $1`, [vid]);
  return { liked, likesCount: cnt.rows[0]?.cnt || 0 };
}

async function toggleYtReaction(videoId, userId, emoji) {
  const vid = String(videoId || '').trim();
  const em = String(emoji || '').trim();
  if (!vid || !userId || !YT_REACTION_EMOJIS.includes(em)) return [];
  await ensureSchema();
  const p = getPool();
  if (!p) return [];
  const exists = await p.query(`SELECT 1 FROM yt_reactions WHERE video_id = $1 AND user_id = $2 AND emoji = $3`, [vid, userId, em]);
  if (exists.rowCount > 0) {
    await p.query(`DELETE FROM yt_reactions WHERE video_id = $1 AND user_id = $2 AND emoji = $3`, [vid, userId, em]);
  } else {
    await p.query(`INSERT INTO yt_reactions (video_id, user_id, emoji) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [vid, userId, em]);
  }
  const [reactRes, myReactRes] = await Promise.all([
    p.query(`SELECT emoji, COUNT(*)::int AS cnt FROM yt_reactions WHERE video_id = $1 GROUP BY emoji`, [vid]),
    p.query(`SELECT emoji FROM yt_reactions WHERE video_id = $1 AND user_id = $2`, [vid, userId])
  ]);
  const countsMap = new Map((reactRes.rows || []).map(r => [r.emoji, r.cnt]));
  const mineSet = new Set((myReactRes.rows || []).map(r => r.emoji));
  return YT_REACTION_EMOJIS.map(e => ({
    emoji: e,
    count: countsMap.get(e) || 0,
    active: mineSet.has(e)
  }));
}

async function addYtComment(videoId, user, body) {
  const vid = String(videoId || '').trim();
  const text = String(body || '').trim().slice(0, 500);
  if (!vid || !user?.id || !text) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const id = `ytc_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const authorName = user.display_name || user.username || 'User';
  const authorAvatar = user.avatar_url || '';
  const res = await p.query(
    `INSERT INTO yt_comments (id, video_id, user_id, author_name, author_avatar, body)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, video_id, user_id, author_name, author_avatar, body, created_at`,
    [id, vid, user.id, authorName, authorAvatar, text]
  );
  const c = res.rows[0];
  return c ? {
    id: c.id,
    videoId: c.video_id,
    userId: c.user_id,
    authorName: c.author_name,
    authorAvatar: c.author_avatar,
    body: c.body,
    createdAt: c.created_at
  } : null;
}

async function deleteYtComment(commentId, userId) {
  if (!commentId || !userId) return false;
  await ensureSchema();
  const p = getPool();
  if (!p) return false;
  const res = await p.query(`DELETE FROM yt_comments WHERE id = $1 AND user_id = $2`, [String(commentId), userId]);
  return (res.rowCount || 0) > 0;
}

async function toggleYtSubscription(channelId, userId, channelName = 'YouTube Channel', channelAvatar = '') {
  const cid = String(channelId || '').trim();
  if (!cid || !userId) return { subscribed: false, subscriberCount: 0 };
  await ensureSchema();
  const p = getPool();
  if (!p) return { subscribed: false, subscriberCount: 0 };
  const exists = await p.query(`SELECT 1 FROM yt_subscriptions WHERE channel_id = $1 AND user_id = $2`, [cid, userId]);
  let subscribed = false;
  if (exists.rowCount > 0) {
    await p.query(`DELETE FROM yt_subscriptions WHERE channel_id = $1 AND user_id = $2`, [cid, userId]);
    subscribed = false;
  } else {
    await p.query(
      `INSERT INTO yt_subscriptions (channel_id, user_id, channel_name, channel_avatar)
       VALUES ($1, $2, $3, $4) ON CONFLICT (channel_id, user_id) DO UPDATE SET channel_name = EXCLUDED.channel_name, channel_avatar = EXCLUDED.channel_avatar`,
      [cid, userId, String(channelName || 'YouTube Channel').slice(0, 120), String(channelAvatar || '').slice(0, 500)]
    );
    subscribed = true;
  }
  const cnt = await p.query(`SELECT COUNT(*)::int AS cnt FROM yt_subscriptions WHERE channel_id = $1`, [cid]);
  return { subscribed, subscriberCount: cnt.rows[0]?.cnt || 0 };
}

async function listYtSubscriptions(userId) {
  if (!userId) return [];
  await ensureSchema();
  const p = getPool();
  if (!p) return [];
  const res = await p.query(
    `SELECT channel_id, channel_name, channel_avatar, created_at
     FROM yt_subscriptions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`,
    [userId]
  );
  return (res.rows || []).map(r => ({
    channelId: r.channel_id,
    channelName: r.channel_name,
    channelAvatar: r.channel_avatar,
    createdAt: r.created_at
  }));
}

function parseLiveDeviceSummary(ua = '') {
  const s = String(ua || '');
  let browser = 'Browser';
  if (/Edg\//i.test(s)) browser = 'Edge';
  else if (/Chrome\//i.test(s) && !/Edg\//i.test(s)) browser = 'Chrome';
  else if (/Firefox\//i.test(s)) browser = 'Firefox';
  else if (/Safari\//i.test(s) && !/Chrome\//i.test(s)) browser = 'Safari';

  let os = 'Unknown OS';
  if (/Windows/i.test(s)) os = 'Windows';
  else if (/CrOS/i.test(s)) os = 'ChromeOS';
  else if (/Mac OS X|Macintosh/i.test(s)) os = 'macOS';
  else if (/Android/i.test(s)) os = 'Android';
  else if (/iPhone|iPad|iOS/i.test(s)) os = 'iOS';
  else if (/Linux/i.test(s)) os = 'Linux';
  return `${browser} on ${os}`;
}

async function upsertLiveVisitor({ clientId, page = 'home', userAgent = '', viewport = '', username = '', visitorName = '', location = '', isAdmin = false }) {
  const cid = String(clientId || '').trim().slice(0, 80);
  if (!cid) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const cleanPage = String(page || 'home').trim().slice(0, 40) || 'home';
  const cleanUa = String(userAgent || '').slice(0, 300);
  const cleanVp = String(viewport || '').slice(0, 32);
  const cleanUser = String(username || '').slice(0, 64);
  const cleanVisitorName = String(visitorName || '').trim().slice(0, 64);
  const cleanLocation = String(location || '').trim().slice(0, 80);
  const adminFlag = Boolean(isAdmin);

  const res = await p.query(
    `INSERT INTO live_visitors (client_id, page, user_agent, viewport, username, visitor_name, location, is_admin, started_at, last_seen)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
     ON CONFLICT (client_id) DO UPDATE SET
       page = EXCLUDED.page,
       user_agent = COALESCE(NULLIF(EXCLUDED.user_agent, ''), live_visitors.user_agent),
       viewport = COALESCE(NULLIF(EXCLUDED.viewport, ''), live_visitors.viewport),
       username = CASE WHEN EXCLUDED.username <> '' THEN EXCLUDED.username ELSE live_visitors.username END,
       visitor_name = CASE WHEN EXCLUDED.visitor_name <> '' THEN EXCLUDED.visitor_name ELSE live_visitors.visitor_name END,
       location = CASE WHEN EXCLUDED.location <> '' THEN EXCLUDED.location ELSE live_visitors.location END,
       is_admin = EXCLUDED.is_admin,
       started_at = CASE
         WHEN live_visitors.last_seen < NOW() - INTERVAL '10 minutes' THEN NOW()
         ELSE live_visitors.started_at
       END,
       last_seen = NOW()
     RETURNING client_id, label, page, viewport, username, visitor_name, location, is_admin, is_locked, lock_message, started_at, last_seen`,
    [cid, cleanPage, cleanUa, cleanVp, cleanUser, cleanVisitorName, cleanLocation, adminFlag]
  );
  return res.rows[0] || null;
}

async function isOwnerOnline() {
  await ensureSchema();
  const p = getPool();
  if (!p) return false;
  const res = await p.query(
    `SELECT EXISTS(
       SELECT 1 FROM live_visitors
       WHERE is_admin = TRUE AND last_seen >= NOW() - INTERVAL '15 seconds'
     ) AS online`
  );
  return Boolean(res.rows[0]?.online);
}

async function renameLiveVisitor(clientId, label) {
  const cid = String(clientId || '').trim().slice(0, 80);
  if (!cid) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const cleanLabel = String(label || '').trim().slice(0, 48);
  const res = await p.query(
    `UPDATE live_visitors SET label = $2 WHERE client_id = $1 RETURNING client_id, label`,
    [cid, cleanLabel]
  );
  return res.rows[0] || null;
}

function mapLiveVisitorRow(r) {
  const visitorName = r.visitor_name || '';
  return {
    clientId: r.client_id,
    label: r.label || visitorName || r.username || `Visitor ${r.client_id.slice(-4).toUpperCase()}`,
    rawLabel: r.label || '',
    visitorName,
    username: r.username || '',
    location: r.location || '',
    page: r.page || 'home',
    deviceSummary: parseLiveDeviceSummary(r.user_agent),
    viewport: r.viewport || '',
    onlineSeconds: r.online_seconds || 0,
    lastSeen: r.last_seen,
    isOnline: Boolean(r.is_online),
    lastMessage: r.last_message || '',
    lastSender: r.last_sender || '',
    messageCount: r.message_count || 0,
    isLocked: Boolean(r.is_locked),
    lockMessage: r.lock_message || ''
  };
}

async function listActiveLiveVisitors() {
  await ensureSchema();
  const p = getPool();
  if (!p) return [];
  const res = await p.query(
    `SELECT
       v.client_id,
       v.label,
       v.visitor_name,
       v.location,
       v.page,
       v.user_agent,
       v.viewport,
       v.username,
       v.started_at,
       v.last_seen,
       v.is_locked,
       v.lock_message,
       TRUE AS is_online,
       GREATEST(0, EXTRACT(EPOCH FROM (v.last_seen - v.started_at))::int) AS online_seconds,
       (SELECT m.body FROM live_chat_messages m WHERE m.client_id = v.client_id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
       (SELECT m.sender FROM live_chat_messages m WHERE m.client_id = v.client_id ORDER BY m.created_at DESC LIMIT 1) AS last_sender,
       (SELECT COUNT(*)::int FROM live_chat_messages m WHERE m.client_id = v.client_id) AS message_count
     FROM live_visitors v
     WHERE v.last_seen >= NOW() - INTERVAL '12 seconds'
     ORDER BY v.last_seen DESC
     LIMIT 100`
  );
  return (res.rows || []).map(mapLiveVisitorRow);
}

async function listRecentLiveVisitors(limit = 40) {
  await ensureSchema();
  const p = getPool();
  if (!p) return [];
  const lim = Math.max(1, Math.min(100, Number(limit) || 40));
  const res = await p.query(
    `SELECT
       v.client_id,
       v.label,
       v.visitor_name,
       v.location,
       v.page,
       v.user_agent,
       v.viewport,
       v.username,
       v.started_at,
       v.last_seen,
       v.is_locked,
       v.lock_message,
       (v.last_seen >= NOW() - INTERVAL '12 seconds') AS is_online,
       GREATEST(0, EXTRACT(EPOCH FROM (v.last_seen - v.started_at))::int) AS online_seconds,
       (SELECT m.body FROM live_chat_messages m WHERE m.client_id = v.client_id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
       (SELECT m.sender FROM live_chat_messages m WHERE m.client_id = v.client_id ORDER BY m.created_at DESC LIMIT 1) AS last_sender,
       (SELECT COUNT(*)::int FROM live_chat_messages m WHERE m.client_id = v.client_id) AS message_count
     FROM live_visitors v
     WHERE v.last_seen >= NOW() - INTERVAL '24 hours'
     ORDER BY v.last_seen DESC
     LIMIT $1`,
    [lim]
  );
  return (res.rows || []).map(mapLiveVisitorRow);
}

async function markLiveVisitorOffline(clientId) {
  const cid = String(clientId || '').trim().slice(0, 80);
  if (!cid) return false;
  await ensureSchema();
  const p = getPool();
  if (!p) return false;
  await p.query(
    `UPDATE live_visitors SET last_seen = NOW() - INTERVAL '5 minutes' WHERE client_id = $1`,
    [cid]
  );
  return true;
}

async function setVisitorLock(clientId, { locked = true, message = '' } = {}) {
  const cid = String(clientId || '').trim().slice(0, 80);
  if (!cid) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const isLocked = Boolean(locked);
  const lockMsg = isLocked ? String(message || '').trim().slice(0, 300) : '';
  const res = await p.query(
    `INSERT INTO live_visitors (client_id, is_locked, lock_message, started_at, last_seen)
     VALUES ($1, $2, $3, NOW(), NOW())
     ON CONFLICT (client_id) DO UPDATE SET
       is_locked = EXCLUDED.is_locked,
       lock_message = EXCLUDED.lock_message
     RETURNING client_id, is_locked, lock_message`,
    [cid, isLocked, lockMsg]
  );
  const r = res.rows[0];
  return r ? { clientId: r.client_id, isLocked: Boolean(r.is_locked), lockMessage: r.lock_message || '' } : null;
}

async function unlockAllVisitors() {
  await ensureSchema();
  const p = getPool();
  if (!p) return false;
  await p.query(`UPDATE live_visitors SET is_locked = FALSE, lock_message = '' WHERE is_locked = TRUE`);
  return true;
}

async function markVisitorChatUnlocked(clientId) {
  const cid = String(clientId || '').trim().slice(0, 80);
  if (!cid) return false;
  await ensureSchema();
  const p = getPool();
  if (!p) return false;
  await p.query(
    `INSERT INTO live_visitors (client_id, chat_unlocked_at, started_at, last_seen)
     VALUES ($1, NOW(), NOW(), NOW())
     ON CONFLICT (client_id) DO UPDATE SET
       chat_unlocked_at = NOW(),
       last_seen = NOW()`,
    [cid]
  );
  return true;
}

async function listAdminChatAlerts() {
  await ensureSchema();
  const p = getPool();
  if (!p) return [];
  const res = await p.query(
    `SELECT * FROM (
       SELECT
         v.client_id,
         v.label,
         v.visitor_name,
         v.username,
         v.page,
         v.chat_unlocked_at,
         (v.last_seen >= NOW() - INTERVAL '15 seconds') AS is_online,
         lm.id AS last_visitor_msg_id,
         lm.body AS last_visitor_msg_body,
         lm.image_url AS last_visitor_msg_img,
         lm.created_at AS last_visitor_msg_at,
         (SELECT COUNT(*)::int FROM live_chat_messages m WHERE m.client_id = v.client_id AND m.sender = 'visitor') AS visitor_msg_count,
         GREATEST(
           COALESCE(v.chat_unlocked_at, TO_TIMESTAMP(0)),
           COALESCE(lm.created_at, TO_TIMESTAMP(0))
         ) AS latest_activity
       FROM live_visitors v
       LEFT JOIN LATERAL (
         SELECT id, body, image_url, created_at
         FROM live_chat_messages m
         WHERE m.client_id = v.client_id AND m.sender = 'visitor'
         ORDER BY m.created_at DESC
         LIMIT 1
       ) lm ON TRUE
       WHERE COALESCE(v.is_admin, FALSE) = FALSE
         AND (
           v.chat_unlocked_at >= NOW() - INTERVAL '30 minutes'
           OR lm.created_at >= NOW() - INTERVAL '30 minutes'
         )
     ) sub
     ORDER BY latest_activity DESC
     LIMIT 12`
  );
  return (res.rows || []).map(r => ({
    clientId: r.client_id,
    label: r.label || r.visitor_name || r.username || `Visitor ${r.client_id.slice(-4).toUpperCase()}`,
    page: r.page || 'home',
    isOnline: Boolean(r.is_online),
    chatUnlockedAt: r.chat_unlocked_at || null,
    lastVisitorMsgId: r.last_visitor_msg_id || '',
    lastVisitorMsgBody: r.last_visitor_msg_body || '',
    lastVisitorMsgImg: r.last_visitor_msg_img || '',
    lastVisitorMsgAt: r.last_visitor_msg_at || null,
    visitorMsgCount: r.visitor_msg_count || 0
  }));
}

async function clearLiveChatMessages(clientId) {
  const cid = String(clientId || '').trim().slice(0, 80);
  if (!cid) return false;
  await ensureSchema();
  const p = getPool();
  if (!p) return false;
  await p.query(`DELETE FROM live_chat_messages WHERE client_id = $1`, [cid]);
  return true;
}

async function createLiveAnnouncement({ title = 'Async', message, createdBy = '' }) {
  const cleanMsg = String(message || '').trim().slice(0, 500);
  if (!cleanMsg) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const id = 'ann_' + crypto.randomBytes(8).toString('hex');
  const cleanTitle = String(title || 'Async').trim().slice(0, 60) || 'Async';
  const res = await p.query(
    `INSERT INTO live_announcements (id, title, message, created_by)
     VALUES ($1, $2, $3, $4)
     RETURNING id, title, message, created_by, created_at`,
    [id, cleanTitle, cleanMsg, String(createdBy || '').slice(0, 64)]
  );
  const r = res.rows[0];
  return r ? { id: r.id, title: r.title, message: r.message, createdBy: r.created_by, createdAt: r.created_at } : null;
}

async function listRecentLiveAnnouncements({ minutes = 15, limit = 15 } = {}) {
  await ensureSchema();
  const p = getPool();
  if (!p) return [];
  const mins = Math.max(1, Math.min(1440, Number(minutes) || 15));
  const lim = Math.max(1, Math.min(50, Number(limit) || 15));
  const res = await p.query(
    `SELECT id, title, message, created_by, created_at
     FROM live_announcements
     WHERE created_at >= NOW() - ($1::text || ' minutes')::interval
     ORDER BY created_at DESC
     LIMIT $2`,
    [String(mins), lim]
  );
  return (res.rows || []).map(r => ({
    id: r.id,
    title: r.title,
    message: r.message,
    createdBy: r.created_by,
    createdAt: r.created_at
  }));
}

function mapLiveChatRow(r) {
  return {
    id: r.id,
    clientId: r.client_id,
    sender: r.sender,
    body: r.body,
    imageUrl: r.image_url || '',
    edited: Boolean(r.edited),
    reactions: (r.reactions && typeof r.reactions === 'object') ? r.reactions : {},
    replyToId: r.reply_to_id || '',
    createdAt: r.created_at
  };
}

function toggleEmojiInMap(curReactions, emoji, actor) {
  const cleanEmoji = String(emoji || '').trim().slice(0, 12);
  const cleanActor = String(actor || '').trim().slice(0, 80);
  if (!cleanEmoji || !cleanActor) return null;
  const next = { ...(curReactions && typeof curReactions === 'object' ? curReactions : {}) };
  const list = Array.isArray(next[cleanEmoji]) ? [...next[cleanEmoji]] : [];
  const idx = list.indexOf(cleanActor);
  if (idx >= 0) list.splice(idx, 1);
  else list.push(cleanActor);
  if (list.length === 0) delete next[cleanEmoji];
  else next[cleanEmoji] = list;
  return next;
}

async function addLiveChatMessage({ clientId, sender, body = '', imageUrl = '', replyToId = '' }) {
  const cid = String(clientId || '').trim().slice(0, 80);
  const cleanBody = String(body || '').trim().slice(0, 1000);
  const rawImg = String(imageUrl || '').trim();
  const replyId = String(replyToId || '').trim().slice(0, 80) || null;
  const cleanImg = (rawImg.startsWith('data:image/') || /^https?:\/\//i.test(rawImg))
    ? rawImg.slice(0, 650000)
    : '';
  const cleanSender = sender === 'owner' ? 'owner' : 'visitor';
  if (!cid || (!cleanBody && !cleanImg)) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const id = 'lcm_' + crypto.randomBytes(8).toString('hex');
  const res = await p.query(
    `INSERT INTO live_chat_messages (id, client_id, sender, body, image_url, edited, reactions, reply_to_id)
     SELECT $1, $2, $3, $4, $5, FALSE, '{}'::jsonb, $6
     WHERE $6::text IS NULL OR EXISTS (
       SELECT 1 FROM live_chat_messages WHERE id = $6 AND client_id = $2
     )
     RETURNING id, client_id, sender, body, image_url, edited, reactions, reply_to_id, created_at`,
    [id, cid, cleanSender, cleanBody, cleanImg, replyId]
  );
  return res.rows[0] ? mapLiveChatRow(res.rows[0]) : null;
}

async function getLiveChatMessages(clientId) {
  const cid = String(clientId || '').trim().slice(0, 80);
  if (!cid) return [];
  await ensureSchema();
  const p = getPool();
  if (!p) return [];
  const res = await p.query(
    `SELECT id, client_id, sender, body, image_url, edited, reactions, reply_to_id, created_at
     FROM live_chat_messages
     WHERE client_id = $1
     ORDER BY created_at ASC
     LIMIT 120`,
    [cid]
  );
  return (res.rows || []).map(mapLiveChatRow);
}

async function editLiveChatMessage({ id, clientId, body, isAdmin = false }) {
  const mid = String(id || '').trim().slice(0, 80);
  const cid = String(clientId || '').trim().slice(0, 80);
  const cleanBody = String(body || '').trim().slice(0, 1000);
  if (!mid || !cid || !cleanBody) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const res = isAdmin
    ? await p.query(
        `UPDATE live_chat_messages SET body = $2, edited = TRUE WHERE id = $1 AND client_id = $3
         RETURNING id, client_id, sender, body, image_url, edited, reactions, reply_to_id, created_at`,
        [mid, cleanBody, cid]
      )
    : await p.query(
        `UPDATE live_chat_messages SET body = $2, edited = TRUE WHERE id = $1 AND client_id = $3 AND sender = 'visitor'
         RETURNING id, client_id, sender, body, image_url, edited, reactions, reply_to_id, created_at`,
        [mid, cleanBody, cid]
      );
  return res.rows[0] ? mapLiveChatRow(res.rows[0]) : null;
}

async function deleteLiveChatMessage({ id, clientId, isAdmin = false }) {
  const mid = String(id || '').trim().slice(0, 80);
  const cid = String(clientId || '').trim().slice(0, 80);
  if (!mid || !cid) return false;
  await ensureSchema();
  const p = getPool();
  if (!p) return false;
  const res = isAdmin
    ? await p.query(`DELETE FROM live_chat_messages WHERE id = $1 AND client_id = $2 RETURNING id`, [mid, cid])
    : await p.query(`DELETE FROM live_chat_messages WHERE id = $1 AND client_id = $2 AND sender = 'visitor' RETURNING id`, [mid, cid]);
  return res.rows.length > 0;
}

async function toggleLiveChatReaction({ id, clientId, emoji, actor }) {
  const mid = String(id || '').trim().slice(0, 80);
  const cid = String(clientId || '').trim().slice(0, 80);
  if (!mid || !cid) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const cur = await p.query(`SELECT reactions FROM live_chat_messages WHERE id = $1 AND client_id = $2`, [mid, cid]);
  if (!cur.rows[0]) return null;
  const next = toggleEmojiInMap(cur.rows[0].reactions, emoji, actor);
  if (!next) return null;
  const upd = await p.query(
    `UPDATE live_chat_messages SET reactions = $2::jsonb WHERE id = $1 AND client_id = $3
     RETURNING id, client_id, sender, body, image_url, edited, reactions, reply_to_id, created_at`,
    [mid, JSON.stringify(next), cid]
  );
  return upd.rows[0] ? mapLiveChatRow(upd.rows[0]) : null;
}

function generatePartyCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) out += chars[bytes[i] % chars.length];
  return out;
}

function mapWatchPartyRow(r) {
  return {
    code: r.code,
    hostClientId: r.host_client_id,
    hostName: r.host_name || 'Host',
    mediaType: r.media_type,
    mediaId: r.media_id,
    mediaTitle: r.media_title || '',
    poster: r.poster || '',
    season: Number(r.season) || 1,
    episode: Number(r.episode) || 1,
    provider: r.provider || 'tako',
    isPlaying: Boolean(r.is_playing),
    playbackTime: Number(r.playback_time) || 0,
    lastBurst: (r.last_burst && typeof r.last_burst === 'object') ? r.last_burst : {},
    updatedAt: r.updated_at
  };
}

function mapWatchPartyMsgRow(r) {
  return {
    id: r.id,
    code: r.code,
    clientId: r.client_id,
    sender: r.sender_name || 'Guest',
    senderName: r.sender_name || 'Guest',
    body: r.body,
    edited: Boolean(r.edited),
    reactions: (r.reactions && typeof r.reactions === 'object') ? r.reactions : {},
    createdAt: r.created_at
  };
}

async function createWatchParty({ hostClientId, hostName = 'Host', mediaType, mediaId, mediaTitle = '', poster = '', season = 1, episode = 1, provider = 'tako' }) {
  const hcid = String(hostClientId || '').trim().slice(0, 80);
  const mType = String(mediaType || '').trim().slice(0, 20);
  const mId = String(mediaId || '').trim().slice(0, 120);
  if (!hcid || !mType || !mId) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const code = generatePartyCode();
  const cleanName = String(hostName || 'Host').trim().slice(0, 48) || 'Host';
  const res = await p.query(
    `INSERT INTO watch_parties (code, host_client_id, host_name, media_type, media_id, media_title, poster, season, episode, provider)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      code,
      hcid,
      cleanName,
      mType,
      mId,
      String(mediaTitle || '').slice(0, 180),
      String(poster || '').slice(0, 500),
      Math.max(1, Number(season) || 1),
      Math.max(1, Number(episode) || 1),
      String(provider || 'tako').slice(0, 32)
    ]
  );
  await p.query(
    `INSERT INTO watch_party_members (code, client_id, display_name, last_seen)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (code, client_id) DO UPDATE SET display_name = EXCLUDED.display_name, last_seen = NOW()`,
    [code, hcid, cleanName]
  );
  return res.rows[0] ? mapWatchPartyRow(res.rows[0]) : null;
}

async function getWatchPartyState(code, { clientId = '', name = 'Guest' } = {}) {
  const cleanCode = String(code || '').trim().toUpperCase().slice(0, 12);
  if (!cleanCode) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const partyRes = await p.query(`SELECT * FROM watch_parties WHERE code = $1`, [cleanCode]);
  if (!partyRes.rows[0]) return null;

  const cid = String(clientId || '').trim().slice(0, 80);
  if (cid) {
    const cleanName = String(name || 'Guest').trim().slice(0, 48) || 'Guest';
    await p.query(
      `INSERT INTO watch_party_members (code, client_id, display_name, last_seen)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (code, client_id) DO UPDATE SET display_name = EXCLUDED.display_name, last_seen = NOW()`,
      [cleanCode, cid, cleanName]
    );
  }

  const [memRes, msgRes] = await Promise.all([
    p.query(
      `SELECT client_id, display_name, last_seen
       FROM watch_party_members
       WHERE code = $1 AND last_seen >= NOW() - INTERVAL '25 seconds'
       ORDER BY last_seen DESC LIMIT 50`,
      [cleanCode]
    ),
    p.query(
      `SELECT id, code, client_id, sender_name, body, reactions, edited, created_at
       FROM watch_party_messages
       WHERE code = $1
       ORDER BY created_at ASC LIMIT 120`,
      [cleanCode]
    )
  ]);

  return {
    party: mapWatchPartyRow(partyRes.rows[0]),
    members: (memRes.rows || []).map(m => ({
      clientId: m.client_id,
      name: m.display_name || 'Guest',
      isHost: m.client_id === partyRes.rows[0].host_client_id
    })),
    messages: (msgRes.rows || []).map(mapWatchPartyMsgRow)
  };
}

async function syncWatchParty(code, { hostClientId, mediaType, mediaId, mediaTitle, poster, season, episode, provider, isPlaying, playbackTime }) {
  const cleanCode = String(code || '').trim().toUpperCase().slice(0, 12);
  const hcid = String(hostClientId || '').trim().slice(0, 80);
  if (!cleanCode || !hcid) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const res = await p.query(
    `UPDATE watch_parties SET
       media_type = COALESCE($3, media_type),
       media_id = COALESCE($4, media_id),
       media_title = COALESCE($5, media_title),
       poster = COALESCE($6, poster),
       season = COALESCE($7, season),
       episode = COALESCE($8, episode),
       provider = COALESCE($9, provider),
       is_playing = COALESCE($10, is_playing),
       playback_time = COALESCE($11, playback_time),
       updated_at = NOW()
     WHERE code = $1 AND host_client_id = $2
     RETURNING *`,
    [
      cleanCode,
      hcid,
      mediaType ? String(mediaType).slice(0, 20) : null,
      mediaId ? String(mediaId).slice(0, 120) : null,
      mediaTitle !== undefined ? String(mediaTitle).slice(0, 180) : null,
      poster !== undefined ? String(poster).slice(0, 500) : null,
      season !== undefined ? Math.max(1, Number(season) || 1) : null,
      episode !== undefined ? Math.max(1, Number(episode) || 1) : null,
      provider !== undefined ? String(provider).slice(0, 32) : null,
      typeof isPlaying === 'boolean' ? isPlaying : null,
      typeof playbackTime === 'number' ? Math.max(0, playbackTime) : null
    ]
  );
  return res.rows[0] ? mapWatchPartyRow(res.rows[0]) : null;
}

async function triggerWatchPartyBurst(code, { emoji, senderName = 'Guest' }) {
  const cleanCode = String(code || '').trim().toUpperCase().slice(0, 12);
  const cleanEmoji = String(emoji || '').trim().slice(0, 12);
  if (!cleanCode || !cleanEmoji) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const burst = {
    id: 'wpb_' + crypto.randomBytes(5).toString('hex'),
    emoji: cleanEmoji,
    by: String(senderName || 'Guest').slice(0, 48),
    at: Date.now()
  };
  const res = await p.query(
    `UPDATE watch_parties SET last_burst = $2::jsonb WHERE code = $1 RETURNING *`,
    [cleanCode, JSON.stringify(burst)]
  );
  return res.rows[0] ? burst : null;
}

async function leaveWatchParty(code, clientId) {
  const cleanCode = String(code || '').trim().toUpperCase().slice(0, 12);
  const cid = String(clientId || '').trim().slice(0, 80);
  if (!cleanCode || !cid) return false;
  await ensureSchema();
  const p = getPool();
  if (!p) return false;
  await p.query(`DELETE FROM watch_party_members WHERE code = $1 AND client_id = $2`, [cleanCode, cid]);
  return true;
}

async function addWatchPartyMessage(code, { clientId, senderName = 'Guest', body }) {
  const cleanCode = String(code || '').trim().toUpperCase().slice(0, 12);
  const cid = String(clientId || '').trim().slice(0, 80);
  const cleanBody = String(body || '').trim().slice(0, 1000);
  if (!cleanCode || !cid || !cleanBody) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const id = 'wpm_' + crypto.randomBytes(8).toString('hex');
  const res = await p.query(
    `INSERT INTO watch_party_messages (id, code, client_id, sender_name, body, reactions, edited)
     VALUES ($1, $2, $3, $4, $5, '{}'::jsonb, FALSE)
     RETURNING id, code, client_id, sender_name, body, reactions, edited, created_at`,
    [id, cleanCode, cid, String(senderName || 'Guest').slice(0, 48), cleanBody]
  );
  return res.rows[0] ? mapWatchPartyMsgRow(res.rows[0]) : null;
}

async function editWatchPartyMessage(code, { id, clientId, body }) {
  const cleanCode = String(code || '').trim().toUpperCase().slice(0, 12);
  const mid = String(id || '').trim().slice(0, 80);
  const cid = String(clientId || '').trim().slice(0, 80);
  const cleanBody = String(body || '').trim().slice(0, 1000);
  if (!cleanCode || !mid || !cid || !cleanBody) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const res = await p.query(
    `UPDATE watch_party_messages SET body = $4, edited = TRUE
     WHERE id = $1 AND code = $2 AND client_id = $3
     RETURNING id, code, client_id, sender_name, body, reactions, edited, created_at`,
    [mid, cleanCode, cid, cleanBody]
  );
  return res.rows[0] ? mapWatchPartyMsgRow(res.rows[0]) : null;
}

async function deleteWatchPartyMessage(code, { id, clientId }) {
  const cleanCode = String(code || '').trim().toUpperCase().slice(0, 12);
  const mid = String(id || '').trim().slice(0, 80);
  const cid = String(clientId || '').trim().slice(0, 80);
  if (!cleanCode || !mid || !cid) return false;
  await ensureSchema();
  const p = getPool();
  if (!p) return false;
  const partyRes = await p.query(`SELECT host_client_id FROM watch_parties WHERE code = $1`, [cleanCode]);
  const isHost = partyRes.rows[0]?.host_client_id === cid;
  const res = isHost
    ? await p.query(`DELETE FROM watch_party_messages WHERE id = $1 AND code = $2 RETURNING id`, [mid, cleanCode])
    : await p.query(`DELETE FROM watch_party_messages WHERE id = $1 AND code = $2 AND client_id = $3 RETURNING id`, [mid, cleanCode, cid]);
  return res.rows.length > 0;
}

async function toggleWatchPartyReaction(code, { id, emoji, actor }) {
  const cleanCode = String(code || '').trim().toUpperCase().slice(0, 12);
  const mid = String(id || '').trim().slice(0, 80);
  if (!cleanCode || !mid) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const cur = await p.query(`SELECT reactions FROM watch_party_messages WHERE id = $1 AND code = $2`, [mid, cleanCode]);
  if (!cur.rows[0]) return null;
  const next = toggleEmojiInMap(cur.rows[0].reactions, emoji, actor);
  if (!next) return null;
  const upd = await p.query(
    `UPDATE watch_party_messages SET reactions = $3::jsonb
     WHERE id = $1 AND code = $2
     RETURNING id, code, client_id, sender_name, body, reactions, edited, created_at`,
    [mid, cleanCode, JSON.stringify(next)]
  );
  return upd.rows[0] ? mapWatchPartyMsgRow(upd.rows[0]) : null;
}

async function queueLiveCommand({ targetClientId = 'ALL', action, payload = {} }) {
  const target = String(targetClientId || 'ALL').trim().slice(0, 80) || 'ALL';
  const act = String(action || '').trim().slice(0, 48);
  if (!act) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const id = 'cmd_' + crypto.randomBytes(8).toString('hex');
  const res = await p.query(
    `INSERT INTO live_commands (id, target_client_id, action, payload)
     VALUES ($1, $2, $3, $4::jsonb)
     RETURNING id, target_client_id, action, payload, created_at`,
    [id, target, act, JSON.stringify(payload || {})]
  );
  const r = res.rows[0];
  return r ? { id: r.id, targetClientId: r.target_client_id, action: r.action, payload: r.payload || {}, createdAt: r.created_at } : null;
}

async function listLiveCommandsForClient(clientId, minutes = 2) {
  const cid = String(clientId || '').trim().slice(0, 80);
  if (!cid) return [];
  await ensureSchema();
  const p = getPool();
  if (!p) return [];
  const mins = Math.max(1, Math.min(30, Number(minutes) || 2));
  const res = await p.query(
    `SELECT id, target_client_id, action, payload, created_at
     FROM live_commands
     WHERE (target_client_id = $1 OR target_client_id = 'ALL')
       AND created_at >= NOW() - ($2::text || ' minutes')::interval
     ORDER BY created_at ASC
     LIMIT 30`,
    [cid, String(mins)]
  );
  return (res.rows || []).map(r => ({
    id: r.id,
    targetClientId: r.target_client_id,
    action: r.action,
    payload: r.payload || {},
    createdAt: r.created_at
  }));
}

async function getLiveSiteConfig() {
  await ensureSchema();
  const p = getPool();
  if (!p) return {};
  const res = await p.query(`SELECT key, value, updated_at FROM live_site_config`);
  const out = {};
  for (const r of res.rows || []) {
    out[r.key] = r.value || {};
  }
  return out;
}

async function setLiveSiteConfig(key, value) {
  const k = String(key || '').trim().slice(0, 48);
  if (!k) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  await p.query(
    `INSERT INTO live_site_config (key, value, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [k, JSON.stringify(value || {})]
  );
  return getLiveSiteConfig();
}

async function deleteLiveAnnouncement(id) {
  const cleanId = String(id || '').trim().slice(0, 80);
  if (!cleanId) return false;
  await ensureSchema();
  const p = getPool();
  if (!p) return false;
  await p.query(`DELETE FROM live_announcements WHERE id = $1`, [cleanId]);
  return true;
}

async function listAllUsersForOwner(search = '', limit = 60) {
  await ensureSchema();
  const p = getPool();
  if (!p) return [];
  const q = String(search || '').trim();
  const lim = Math.max(1, Math.min(100, Number(limit) || 60));
  const res = q
    ? await p.query(
        `SELECT id, username, email, role, plan, avatar_url, created_at
         FROM users
         WHERE LOWER(username) LIKE LOWER($1) OR LOWER(email) LIKE LOWER($1)
         ORDER BY created_at DESC
         LIMIT $2`,
        [`%${q}%`, lim]
      )
    : await p.query(
        `SELECT id, username, email, role, plan, avatar_url, created_at
         FROM users
         ORDER BY created_at DESC
         LIMIT $1`,
        [lim]
      );
  return res.rows || [];
}

async function updateUserPlanAndRole(userId, { plan, role }) {
  const uid = String(userId || '').trim();
  if (!uid) return null;
  await ensureSchema();
  const p = getPool();
  if (!p) return null;
  const sets = [];
  const vals = [uid];
  if (plan === 'free' || plan === 'plus') {
    vals.push(plan);
    sets.push(`plan = $${vals.length}`);
  }
  if (role === 'user' || role === 'owner') {
    vals.push(role);
    sets.push(`role = $${vals.length}`);
  }
  if (!sets.length) return null;
  const res = await p.query(
    `UPDATE users SET ${sets.join(', ')} WHERE id = $1 RETURNING id, username, email, role, plan, avatar_url, created_at`,
    vals
  );
  return res.rows[0] || null;
}

async function getLiveOverviewStats() {
  await ensureSchema();
  const p = getPool();
  if (!p) return { totalUsers: 0, totalPlus: 0, totalAnnouncements: 0, totalChats: 0 };
  const [uRes, aRes, cRes] = await Promise.all([
    p.query(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE plan = 'plus')::int AS plus_cnt FROM users`),
    p.query(`SELECT COUNT(*)::int AS total FROM live_announcements`),
    p.query(`SELECT COUNT(*)::int AS total FROM live_chat_messages`)
  ]);
  return {
    totalUsers: uRes.rows[0]?.total || 0,
    totalPlus: uRes.rows[0]?.plus_cnt || 0,
    totalAnnouncements: aRes.rows[0]?.total || 0,
    totalChats: cRes.rows[0]?.total || 0
  };
}

module.exports = {
  isDbConfigured,
  ensureSchema,
  hashPassword,
  verifyPassword,
  formatDbUser,
  findUserByLogin,
  findUserById,
  createUser,
  createSession,
  findSessionUser,
  deleteSession,
  updateUserProfile,
  updateUserData,
  listSiteReviews,
  hasReviewed,
  createSiteReview,
  listUserIdentities,
  attachIdentities,
  linkOAuthIdentity,
  unlinkOAuthIdentity,
  updateUserCredentials,
  findOrCreateOAuthUser,
  findOrCreateGoogleUser,
  setUserPlanByEmail,
  getYtVideoSocial,
  toggleYtLike,
  toggleYtReaction,
  addYtComment,
  deleteYtComment,
  toggleYtSubscription,
  listYtSubscriptions,
  upsertLiveVisitor,
  isOwnerOnline,
  renameLiveVisitor,
  listActiveLiveVisitors,
  listRecentLiveVisitors,
  markLiveVisitorOffline,
  setVisitorLock,
  unlockAllVisitors,
  markVisitorChatUnlocked,
  listAdminChatAlerts,
  clearLiveChatMessages,
  createLiveAnnouncement,
  listRecentLiveAnnouncements,
  addLiveChatMessage,
  getLiveChatMessages,
  editLiveChatMessage,
  deleteLiveChatMessage,
  toggleLiveChatReaction,
  createWatchParty,
  getWatchPartyState,
  syncWatchParty,
  triggerWatchPartyBurst,
  leaveWatchParty,
  addWatchPartyMessage,
  editWatchPartyMessage,
  deleteWatchPartyMessage,
  toggleWatchPartyReaction,
  queueLiveCommand,
  listLiveCommandsForClient,
  getLiveSiteConfig,
  setLiveSiteConfig,
  deleteLiveAnnouncement,
  listAllUsersForOwner,
  updateUserPlanAndRole,
  getLiveOverviewStats
};
