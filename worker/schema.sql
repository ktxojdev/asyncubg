-- Extracted verbatim from lib/db.js ensureSchema() in ktxojdev/asyncubg
-- Compatible with Neon Postgres and Supabase Postgres free tiers.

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

CREATE INDEX IF NOT EXISTS idx_users_email ON users (LOWER(email));

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON auth_sessions (user_id);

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

CREATE INDEX IF NOT EXISTS idx_user_identities_user ON user_identities (user_id);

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

CREATE TABLE IF NOT EXISTS yt_likes (
  video_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (video_id, user_id)
);

ALTER TABLE yt_likes DROP CONSTRAINT IF EXISTS yt_likes_user_id_fkey;

CREATE TABLE IF NOT EXISTS yt_reactions (
  video_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  emoji TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (video_id, user_id, emoji)
);

ALTER TABLE yt_reactions DROP CONSTRAINT IF EXISTS yt_reactions_user_id_fkey;

CREATE TABLE IF NOT EXISTS yt_comments (
  id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_avatar TEXT DEFAULT '',
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE yt_comments DROP CONSTRAINT IF EXISTS yt_comments_user_id_fkey;

CREATE INDEX IF NOT EXISTS idx_yt_comments_video ON yt_comments (video_id, created_at DESC);

CREATE TABLE IF NOT EXISTS yt_subscriptions (
  channel_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  channel_name TEXT NOT NULL,
  channel_avatar TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (channel_id, user_id)
);

ALTER TABLE yt_subscriptions DROP CONSTRAINT IF EXISTS yt_subscriptions_user_id_fkey;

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

ALTER TABLE live_visitors ADD COLUMN IF NOT EXISTS visitor_name TEXT DEFAULT '';

ALTER TABLE live_visitors ADD COLUMN IF NOT EXISTS location TEXT DEFAULT '';

ALTER TABLE live_visitors ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT FALSE;

ALTER TABLE live_visitors ADD COLUMN IF NOT EXISTS chat_unlocked_at TIMESTAMPTZ;

ALTER TABLE live_visitors ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT FALSE;

ALTER TABLE live_visitors ADD COLUMN IF NOT EXISTS lock_message TEXT DEFAULT '';

CREATE TABLE IF NOT EXISTS live_announcements (
  id TEXT PRIMARY KEY,
  title TEXT DEFAULT 'Async',
  message TEXT NOT NULL,
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS live_chat_messages (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  sender TEXT NOT NULL CHECK (sender IN ('owner', 'visitor')),
  body TEXT NOT NULL,
  image_url TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE live_chat_messages ADD COLUMN IF NOT EXISTS image_url TEXT DEFAULT '';

ALTER TABLE live_chat_messages ADD COLUMN IF NOT EXISTS edited BOOLEAN DEFAULT FALSE;

ALTER TABLE live_chat_messages ADD COLUMN IF NOT EXISTS reactions JSONB DEFAULT '{}'::jsonb;

ALTER TABLE live_chat_messages ADD COLUMN IF NOT EXISTS reply_to_id TEXT REFERENCES live_chat_messages(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_live_chat_client ON live_chat_messages (client_id, created_at ASC);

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

CREATE TABLE IF NOT EXISTS watch_party_members (
  code TEXT NOT NULL REFERENCES watch_parties(code) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  display_name TEXT DEFAULT 'Guest',
  last_seen TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (code, client_id)
);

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

CREATE INDEX IF NOT EXISTS idx_wp_msgs_code ON watch_party_messages (code, created_at ASC);

CREATE TABLE IF NOT EXISTS live_commands (
  id TEXT PRIMARY KEY,
  target_client_id TEXT NOT NULL,
  action TEXT NOT NULL,
  payload JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_live_commands_target ON live_commands (target_client_id, created_at DESC);

CREATE TABLE IF NOT EXISTS live_site_config (
  key TEXT PRIMARY KEY,
  value JSONB DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Added for Phase 3: replaces data/chat-local.json (when Supabase is unset)
CREATE TABLE IF NOT EXISTS async_chat_messages (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL,
  author_id TEXT NOT NULL,
  body TEXT DEFAULT '',
  media_key TEXT DEFAULT '',
  reply_to_id TEXT DEFAULT '',
  reactions JSONB DEFAULT '{}'::jsonb,
  edited BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_async_chat_channel ON async_chat_messages (channel_id, created_at ASC);
