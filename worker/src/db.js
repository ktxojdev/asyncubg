// Phase 3: Serverless Postgres adapter replacing Node pg.Pool in lib/db.js.
// Works out of the box with Neon (DATABASE_URL) using HTTP/WebSocket serverless driver.
// If using Supabase instead, pass the Supabase Transaction Pooler URL or swap in @supabase/supabase-js.
import { neon } from '@neondatabase/serverless';

export function getSql(env) {
  const conn = env.DATABASE_URL || env.POSTGRES_URL || env.POSTGRES_PRISMA_URL || '';
  if (!conn.trim()) return null;
  return neon(conn);
}

export async function listSiteReviews(env) {
  const sql = getSql(env);
  if (!sql) return [];
  const rows = await sql`
    SELECT id, author_name, avatar_url, rating, body, verified, created_at
    FROM site_reviews
    ORDER BY created_at DESC
    LIMIT 60
  `;
  return rows.map((r) => ({
    id: r.id,
    name: r.author_name,
    avatar: r.avatar_url || '',
    rating: Number(r.rating || 5),
    body: r.body,
    verified: Boolean(r.verified),
    createdAt: r.created_at
  }));
}

export async function upsertChatMessage(env, { id, channelId, authorId, body, mediaKey = '', replyToId = '' }) {
  const sql = getSql(env);
  if (!sql) throw new Error('DATABASE_URL is not configured');
  const rows = await sql`
    INSERT INTO async_chat_messages (id, channel_id, author_id, body, media_key, reply_to_id)
    VALUES (${id}, ${channelId}, ${authorId}, ${body}, ${mediaKey}, ${replyToId})
    RETURNING id, channel_id, author_id, body, media_key, reply_to_id, reactions, edited, created_at
  `;
  return rows[0] || null;
}

export async function listChatMessages(env, channelId, limit = 100) {
  const sql = getSql(env);
  if (!sql) return [];
  return sql`
    SELECT id, channel_id, author_id, body, media_key, reply_to_id, reactions, edited, created_at
    FROM async_chat_messages
    WHERE channel_id = ${channelId}
    ORDER BY created_at ASC
    LIMIT ${Math.max(1, Math.min(200, Number(limit) || 100))}
  `;
}

export async function setUserPlanByEmail(env, email, plan = 'plus') {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return 0;
  const sql = getSql(env);
  if (!sql) return 0;
  const safePlan = plan === 'plus' ? 'plus' : 'free';
  const rows = await sql`
    UPDATE users SET plan = ${safePlan}, updated_at = NOW()
    WHERE LOWER(email) = ${cleanEmail}
    RETURNING id
  `;
  return rows.length;
}
