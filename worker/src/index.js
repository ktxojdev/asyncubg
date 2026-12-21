// Phase 2–4: Cloudflare Worker entry point for ktxojdev/asyncubg.
// Replaces the Lightsail Node monolith (server.js) for stateless API proxies,
// streaming game/media relays, Neon/Supabase Postgres + R2 storage, and
// /firefox-vm/wisp/ Durable Object WebSocket routing.
import { getSql, listSiteReviews, setUserPlanByEmail } from './db.js';
import { handleChatUpload, handleChatMediaGet } from './chat-storage.js';
export { WispRelay } from './wisp-do.js';

const TAKO_API_ORIGIN = 'https://tako.lyra.zip';
const GIPHY_PUBLIC_WEB_KEY = 'GlVGYHkr3WSBnllca54iNt0yFbjz7L65';

const GAME_STREAM_ORIGINS = [
  { prefix: '/stream/ckv/', base: 'https://cdn.jsdelivr.net/gh/skibbsz/ChickenKingsVault@main/gamefiles/' },
  { prefix: '/stream/selenite/', base: 'https://selenite.cc/' },
  { prefix: '/stream/seraph/', base: 'https://cdn.jsdelivr.net/gh/a456pur/seraph@main/games/' },
  { prefix: '/stream/ugs/', base: 'https://cdn.jsdelivr.net/gh/bubbls/ugs-singlefile@main/UGS-Files/' },
  { prefix: '/stream/gnmath/', base: 'https://gn-math.github.io/html/' },
  { prefix: '/stream/truffled/', base: 'https://truffled.lol/' },
  { prefix: '/stream/velara/', base: 'https://velara.cc/' }
];

function buildCorsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '*';
  const allowList = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const allowOrigin = allowList.length === 0 || allowList.includes(origin) ? origin : allowList[0];
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Async-Admin, X-Async-Client-Id, X-Async-Visitor-Name, X-Async-Chat-Guest',
    'Access-Control-Max-Age': '86400'
  };
}

function timingSafeEqualStr(a, b) {
  const aa = new TextEncoder().encode(String(a || ''));
  const bb = new TextEncoder().encode(String(b || ''));
  if (aa.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < aa.length; i++) diff |= aa[i] ^ bb[i];
  return diff === 0;
}

async function handleGameStream(targetUrl, request, corsHeaders) {
  const upstream = await fetch(targetUrl, {
    headers: { 'User-Agent': request.headers.get('User-Agent') || 'Mozilla/5.0' }
  });
  if (!upstream.ok) {
    return new Response(`Upstream game error (${upstream.status})`, { status: upstream.status, headers: corsHeaders });
  }
  const headers = new Headers(corsHeaders);
  headers.set('Content-Type', upstream.headers.get('Content-Type') || 'text/html; charset=utf-8');
  headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  headers.delete('X-Frame-Options');
  headers.delete('Content-Security-Policy');
  return new Response(upstream.body, { status: upstream.status, headers });
}

async function handleTakoProxy(url, request, env, corsHeaders) {
  const target = new URL(url.pathname + url.search, TAKO_API_ORIGIN);
  const outHeaders = new Headers();
  for (const h of ['accept', 'accept-language', 'content-type', 'range', 'if-modified-since', 'if-none-match']) {
    const v = request.headers.get(h);
    if (v) outHeaders.set(h, v);
  }
  if (env.TAKO_KEY) {
    outHeaders.set('X-API-Key', env.TAKO_KEY);
  }
  const upstream = await fetch(target.toString(), {
    method: request.method,
    headers: outHeaders,
    body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body
  });
  const headers = new Headers(upstream.headers);
  for (const [k, v] of Object.entries(corsHeaders)) headers.set(k, v);
  headers.delete('x-frame-options');
  return new Response(upstream.body, { status: upstream.status, headers });
}

async function handleTmdbProxy(url, env, corsHeaders) {
  const path = url.pathname.replace(/^\/api\/tmdb/, '');
  const tmdbUrl = new URL(`https://api.themoviedb.org/3${path}${url.search}`);
  const headers = { Accept: 'application/json' };
  if (env.TMDB_READ_ACCESS_TOKEN) {
    headers.Authorization = `Bearer ${env.TMDB_READ_ACCESS_TOKEN}`;
  } else if (env.TMDB_API_KEY) {
    tmdbUrl.searchParams.set('api_key', env.TMDB_API_KEY);
  } else {
    return Response.json({ error: 'TMDB key not configured' }, { status: 503, headers: corsHeaders });
  }
  const res = await fetch(tmdbUrl.toString(), { headers });
  return new Response(res.body, {
    status: res.status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

async function handleGiphy(url, env, corsHeaders) {
  const q = (url.searchParams.get('q') || '').trim();
  const limit = url.searchParams.get('limit') || '24';
  const offset = url.searchParams.get('offset') || '0';
  const key = (env.GIPHY_API_KEY || '').trim() || GIPHY_PUBLIC_WEB_KEY;
  const endpoint = q
    ? `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&limit=${limit}&offset=${offset}&rating=pg-13&lang=en`
    : `https://api.giphy.com/v1/gifs/trending?api_key=${encodeURIComponent(key)}&limit=${limit}&offset=${offset}&rating=pg-13&lang=en`;
  const res = await fetch(endpoint, { headers: { Accept: 'application/json' } });
  return new Response(res.body, {
    status: res.status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

async function handleAiChat(request, env, corsHeaders) {
  const body = await request.json().catch(() => ({}));
  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (env.OPENROUTER_API_KEY) {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.OPENROUTER_API_KEY}`
      },
      body: JSON.stringify({ model: body.model || 'openai/gpt-4o-mini', messages, stream: false })
    });
    return new Response(res.body, {
      status: res.status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
  // Free fallback matching AGENTS.md (Pollinations openai-fast)
  const res = await fetch('https://text.pollinations.ai/openai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'openai-fast', messages })
  });
  return new Response(res.body, {
    status: res.status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

async function handleStripeWebhook(request, env, corsHeaders) {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    return Response.json({ error: 'Stripe webhook not configured' }, { status: 503, headers: corsHeaders });
  }
  // Verify Stripe-Signature header with HMAC-SHA256 in production before updating plans.
  const payload = await request.json().catch(() => null);
  const email = payload?.data?.object?.customer_details?.email || payload?.data?.object?.customer_email;
  if (payload?.type === 'checkout.session.completed' && email) {
    await setUserPlanByEmail(env, email, 'plus');
  }
  return Response.json({ received: true }, { headers: corsHeaders });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const corsHeaders = buildCorsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    // Phase 4: Firefox-in-WASM Wisp WebSocket upgrade -> Durable Object
    if (url.pathname.startsWith('/firefox-vm/wisp')) {
      const stub = env.WISP_RELAY.get(env.WISP_RELAY.idFromName('global-wisp'));
      return stub.fetch(request);
    }

    // Phase 4: COOP/COEP/CORP isolation headers for /firefox-vm/* static assets
    if (url.pathname.startsWith('/firefox-vm/')) {
      return new Response('Serve /firefox-vm/* assets from R2 with isolation headers.', {
        status: 501,
        headers: {
          ...corsHeaders,
          'Cross-Origin-Opener-Policy': 'same-origin',
          'Cross-Origin-Embedder-Policy': 'require-corp',
          'Cross-Origin-Resource-Policy': 'same-origin'
        }
      });
    }

    // Health & providers manifest (matches server.js /api/providers)
    if (url.pathname === '/api/providers') {
      return Response.json({
        movies: [
          { id: 'tako', name: 'Tako', default: true },
          { id: 'vidy', name: 'Vidy' },
          { id: 'cinesrc', name: 'CineSrc' },
          { id: 'vidlink', name: 'VidLink' },
          { id: 'vidsrc', name: 'VidSrc' },
          { id: 'vidsrcxyz', name: 'VidSrc.xyz' },
          { id: 'autoembed', name: 'AutoEmbed' },
          { id: '2embed', name: '2Embed' },
          { id: 'multiembed', name: 'MultiEmbed' }
        ],
        tako: Boolean(String(env.TAKO_KEY || '').trim()),
        tmdb: Boolean(env.TMDB_API_KEY || env.TMDB_READ_ACCESS_TOKEN),
        db: getSql(env) ? 'postgres' : 'local'
      }, { headers: corsHeaders });
    }

    // Admin passcode check
    if (url.pathname === '/api/live/admin/login' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const secret = String(env.ADMIN_PANEL_SECRET || '').trim();
      if (!secret) return Response.json({ error: 'Admin secret not set' }, { status: 503, headers: corsHeaders });
      const ok = timingSafeEqualStr(body.passcode || body.secret || '', secret);
      return ok
        ? Response.json({ ok: true }, { headers: corsHeaders })
        : Response.json({ error: 'Invalid passcode' }, { status: 401, headers: corsHeaders });
    }

    // Stateless API proxies
    if (url.pathname.startsWith('/api/tmdb/')) return handleTmdbProxy(url, env, corsHeaders);
    if (url.pathname === '/api/async-chat/gifs' || url.pathname === '/api/chat/gifs') {
      return handleGiphy(url, env, corsHeaders);
    }
    if (url.pathname === '/api/ai/chat' && request.method === 'POST') {
      return handleAiChat(request, env, corsHeaders);
    }
    if (url.pathname === '/api/stripe/webhook' && request.method === 'POST') {
      return handleStripeWebhook(request, env, corsHeaders);
    }
    if (url.pathname === '/api/reviews' && request.method === 'GET') {
      const reviews = await listSiteReviews(env);
      return Response.json({ reviews }, { headers: corsHeaders });
    }
    if (url.pathname === '/api/vms/hyperbeam/launch' || url.pathname === '/api/vms/hyperbeam') {
      return Response.json({
        fallback: true,
        provider: env.HYPERBEAM_API_KEY ? 'hyperbeam-todo' : 'firefox-wasm',
        url: env.VM_FALLBACK_URL || '/firefox-vm/index.html'
      }, { headers: corsHeaders });
    }
    if (url.pathname.startsWith('/api/roblox/search')) {
      const q = encodeURIComponent(url.searchParams.get('q') || '');
      const res = await fetch(`https://apis.roblox.com/search-api/omni-search?searchQuery=${q}&sessionId=async`);
      return new Response(res.body, { status: res.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Phase 3: R2 chat media upload + serving
    if (url.pathname === '/api/async-chat/upload' && request.method === 'POST') {
      return handleChatUpload(request, env, corsHeaders);
    }
    const mediaMatch = url.pathname.match(/^\/api\/async-chat\/media\/([^/]+)\/([^/]+)$/);
    if (mediaMatch && request.method === 'GET') {
      return handleChatMediaGet(decodeURIComponent(mediaMatch[1]), decodeURIComponent(mediaMatch[2]), env, corsHeaders);
    }

    // Phase 2: Streaming game proxies
    for (const entry of GAME_STREAM_ORIGINS) {
      if (url.pathname.startsWith(entry.prefix)) {
        const sub = url.pathname.slice(entry.prefix.length);
        return handleGameStream(entry.base + sub + url.search, request, corsHeaders);
      }
    }

    // Tako media relay (/stream/* catch-all after game proxies)
    if (url.pathname.startsWith('/stream/')) {
      return handleTakoProxy(url, request, env, corsHeaders);
    }

    return Response.json({ error: 'Not found in Worker yet', path: url.pathname }, { status: 404, headers: corsHeaders });
  }
};
