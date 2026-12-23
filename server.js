const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const forge = require('node-forge');
const { execFile } = require('child_process');
const { Readable } = require('stream');
const pgDb = require('./lib/db');
const community = require('./lib/community');
const { searchGiphy } = require('./lib/giphy');

// Load local .env (KEY=VALUE lines) without overriding real environment variables.
// Vercel/other hosts inject env vars directly, so a missing .env is fine.
(function loadDotEnv() {
  try {
    const envPath = path.join(__dirname, '.env');
    if (!fs.existsSync(envPath)) return;
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = value;
    }
  } catch (err) {
    console.warn('[env] Could not read .env:', err.message);
  }
})();

const app = express();
const PORT = process.env.PORT || 3000;

// TMDB API Credentials
const TMDB_API_KEY = String(process.env.TMDB_API_KEY || '').trim();
const TMDB_READ_ACCESS_TOKEN = String(process.env.TMDB_READ_ACCESS_TOKEN || '').trim();

// OpenRouter API Credentials
const OPENROUTER_API_KEY = String(process.env.OPENROUTER_API_KEY || '').trim();

// OrvAPI AI Credentials
const ORVAPI_KEY = String(process.env.ORVAPI_KEY || '').trim();
const ORVAPI_BASE = 'https://www.orvapi.com/v1';

// Hyperbeam Engine API Credentials
const HYPERBEAM_API_KEY = String(process.env.HYPERBEAM_API_KEY || '').trim();

// Hugging Face API Credentials (FLUX.1 image generation)
const HF_API_KEY = String(process.env.HF_API_KEY || '').trim();

app.use(cors());

// Restore original path when rewritten by Vercel serverless rewrites
app.use((req, res, next) => {
  res.setHeader('Service-Worker-Allowed', '/');
  if ((req.path || '').startsWith('/firefox-vm/')) {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  }
  if (req.query && req.query.__rewrite_path) {
    const rawPath = String(req.query.__rewrite_path);
    delete req.query.__rewrite_path;
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(req.query)) {
      if (v !== undefined) params.set(k, String(v));
    }
    const qs = params.toString();
    req.url = rawPath + (qs ? `?${qs}` : '');
    req.originalUrl = req.url;
  }
  next();
});

app.use(express.json({
  limit: '10mb',
  verify: (req, _res, buf) => { req.rawBody = buf; }
}));
app.use(express.urlencoded({ extended: true }));

// Runtime config for the client. When the frontend is hosted on S3 and the API on
// another host, PUBLIC_API_BASE (e.g. https://async-api.onrender.com) tells the
// client where /api, /stream and /firefox-vm live. Empty = same origin.
app.get('/app-config.js', (req, res) => {
  const apiBase = String(process.env.PUBLIC_API_BASE || '').replace(/\/+$/, '');
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.send(`window.__ASYNC_CONFIG__ = ${JSON.stringify({ apiBase })};\n`);
});

// The Async web app (React build, public/app-dist) is the site: "/" and "/app" both open it,
// whether it is served from this backend (Docker image / dev) or the S3 bucket. When this host
// has no app-dist build, send visitors to PUBLIC_APP_URL (the S3 site) instead of the old
// legacy static pages that also live in public/.
const APP_DIST_INDEX = path.join(__dirname, 'public', 'app-dist', 'index.html');
const PUBLIC_APP_URL = String(process.env.PUBLIC_APP_URL || 'https://asyncubg.s3.amazonaws.com/index.html').trim();
function sendAppIndex(req, res) {
  res.setHeader('Cache-Control', 'no-cache');
  if (fs.existsSync(APP_DIST_INDEX)) return res.sendFile(APP_DIST_INDEX);
  return res.redirect(302, PUBLIC_APP_URL);
}
app.get(['/', '/app', '/app/*', '/workspace.html'], sendAppIndex);

// Serve static frontend files
app.use(express.static(path.join(__dirname, 'public')));

// Firefox-in-WASM VM: the small files live in public/firefox-vm/; the two big
// engine binaries (gecko.wasm.zst, chrome-assets.tar.zst) are fetched into a
// cache outside the project by scripts/ensure-firefox-vm.mjs (run by `npm start`).
// The COOP/COEP headers for /firefox-vm/* are set in the top middleware above.
// Same cache directory scripts/ensure-firefox-vm.mjs uses: ASYNC_VM_CACHE_DIR (e.g. a container
// volume mounted at /data/vm-cache) wins over the default ~/.cache location.
const FIREFOX_VM_CACHE_ROOT = process.env.ASYNC_VM_CACHE_DIR
  || path.join(os.homedir(), '.cache', 'freecode-deps', 'firefox-vm');
const FIREFOX_VM_CACHE_DIR = path.join(FIREFOX_VM_CACHE_ROOT, 'dist');
app.use('/firefox-vm', express.static(FIREFOX_VM_CACHE_DIR, { fallthrough: true }));
app.use('/firefox-vm', (req, res, next) => {
  // Unknown VM file: if it is one of the engine binaries, say how to fetch it.
  if (/^\/?(gecko\.wasm(\.zst)?|chrome-assets\.tar\.zst)$/.test(req.path)) {
    return res.status(503).type('text/plain').send('Firefox VM engine files are not downloaded yet. Run: npm run vm:fetch');
  }
  next();
});


// Load datasets
let gamesCatalog = [];
let gnmathCatalog = [];
let truffledCatalog = [];
let velaraCatalog = [];
let ckvCatalog = [];
let seleniteCatalog = [];
let seraphCatalog = [];
let ugsCatalog = [];
let cloudGamesCatalog = [];
let webportsCatalog = [];
let musicHomeData = [];
let chatData = { categories: [], messages: {}, roles: {}, bannedUsers: [], userCoins: {}, userStreaks: {}, inventory: {} };
let shopData = { decorations: [], nameGlows: [], badges: [], banners: [] };

try {
  const rawGames = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'games.json'), 'utf8'));
  const HIT_KEYWORDS = [
    'slope', 'retro bowl', 'subway surfers', 'geometry dash', 'bitlife', 'drive mad',
    'drift hunters', 'cookie clicker', 'among us', 'crossy road', 'moto x3m',
    'basketball stars', 'smash karts', 'paper.io', 'monkey mart', 'five nights',
    'fnaf', 'jetpack joyride', 'tunnel rush', 'run 3', 'snow rider', 'minecraft',
    'eaglercraft', 'fruit ninja', 'temple run', 'angry birds', 'flappy bird',
    'doodle jump', 'cut the rope', 'bloons', 'papa', 'vex', 'territorial',
    '2048', '10 minutes till dawn', 'cluster rush', 'superhot', 'baldi', 'celeste',
    'hollow knight', 'cuphead', 'ultrakill', 'friday night funkin', 'osu', 'tetris',
    'pacman', 'mario', 'sonic', 'zelda', 'pokemon', 'doom', 'quake', 'half-life'
  ];
  const scoreGame = (g) => {
    const n = (g.name || '').toLowerCase().trim();
    for (let i = 0; i < HIT_KEYWORDS.length; i++) {
      if (n === HIT_KEYWORDS[i] || n.startsWith(HIT_KEYWORDS[i])) return 1000 - i * 10;
      if (n.includes(HIT_KEYWORDS[i])) return 500 - i * 5;
    }
    // Deterministic hash so catalog is varied & not alphabetical 0-9
    let h = 2166136261;
    for (let i = 0; i < n.length; i++) {
      h ^= n.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) % 300;
  };

  gamesCatalog = rawGames
    .filter(g => {
      if (!g || !g.inUgsRepo) return false;
      const name = (g.name || '').trim();
      if (name.length <= 2 || /^\d+$/.test(name)) return false;
      if (name.toLowerCase().includes('null kevin') || name === '2 3') return false;
      if (!g.image || g.image.trim().length < 6) return false;
      return true;
    })
    .sort((a, b) => scoreGame(b) - scoreGame(a));
} catch (e) {
  console.warn('games.json warning:', e.message);
}

try {
  gnmathCatalog = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'gnmath_clean.json'), 'utf8'));
} catch (e) {
  console.warn('gnmath_clean.json warning:', e.message);
}

try {
  truffledCatalog = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'truffled_clean.json'), 'utf8'));
} catch (e) {
  console.warn('truffled_clean.json warning:', e.message);
}

try {
  velaraCatalog = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'velara_clean.json'), 'utf8'));
} catch (e) {
  console.warn('velara_clean.json warning:', e.message);
}

try {
  ckvCatalog = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'ckv-games.json'), 'utf8'));
} catch (e) {}

try {
  seleniteCatalog = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'selenite-games.json'), 'utf8'));
} catch (e) {}

try {
  seraphCatalog = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'seraph-games.json'), 'utf8'));
} catch (e) {}

try {
  ugsCatalog = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'ugs-games.json'), 'utf8'));
} catch (e) {}

try {
  cloudGamesCatalog = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'cloud-games.json'), 'utf8'));
} catch (e) {
  console.warn('cloud-games.json warning:', e.message);
}

try {
  webportsCatalog = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'webports.json'), 'utf8'));
} catch (e) {
  console.warn('webports.json warning:', e.message);
}

try {
  musicHomeData = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'music_home.json'), 'utf8'));
} catch (e) {
  console.warn('music_home.json warning:', e.message);
}

try {
  chatData = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'chat.json'), 'utf8'));
} catch (e) {
  console.warn('chat.json warning:', e.message);
}

try {
  shopData = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'shop.json'), 'utf8'));
} catch (e) {
  console.warn('shop.json warning:', e.message);
}

// Helper to make HTTPS requests with JSON response
function fetchJson(url, options = {}) {
  return new Promise((resolve, reject) => {
    let parsed = new URL(url);
    if (parsed.hostname === 'api.themoviedb.org' && !TMDB_READ_ACCESS_TOKEN && TMDB_API_KEY && !parsed.searchParams.has('api_key')) {
      parsed.searchParams.set('api_key', TMDB_API_KEY);
      url = parsed.toString();
    }
    const client = parsed.protocol === 'http:' ? http : https;

    const req = client.request(url, options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, data: JSON.parse(data) });
        } catch (err) {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });

    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

// ==================== MOVIES & TV API (TMDB + MULTI-SERVER STREAMING) ====================
const TMDB_GENRE_MAP = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime',
  99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History',
  27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi',
  10770: 'TV Movie', 53: 'Thriller', 10752: 'War', 37: 'Western',
  10759: 'Action & Adventure', 10762: 'Kids', 10763: 'News', 10764: 'Reality',
  10765: 'Sci-Fi & Fantasy', 10766: 'Soap', 10767: 'Talk', 10768: 'War & Politics'
};

function formatTmdbItem(item, defaultType = 'movie') {
  const rawType = item.media_type === 'tv' || defaultType === 'tv' || defaultType === 'anime' ? 'tv' : 'movie';
  const typeLabel = defaultType === 'anime' ? 'Anime' : (rawType === 'tv' ? 'TV Series' : 'Movie');
  const genres = Array.isArray(item.genre_ids)
    ? item.genre_ids.map(id => TMDB_GENRE_MAP[id]).filter(Boolean).slice(0, 3)
    : (Array.isArray(item.genres) ? item.genres.map(g => g.name).slice(0, 3) : ['Drama', 'Sci-Fi']);

  const year = (item.release_date || item.first_air_date || '2025').slice(0, 4);
  const rating = item.vote_average ? Number(item.vote_average).toFixed(1) : '8.2';
  const backdropPath = item.backdrop_path || item.poster_path;
  const posterPath = item.poster_path || item.backdrop_path;

  return {
    id: item.id,
    title: item.title || item.name || 'Untitled',
    type: typeLabel,
    rawType,
    overview: item.overview || 'Explore cast, trailers, episodes, and official watch options via TMDB.',
    rating,
    year,
    maturity: item.adult ? 'TV-MA' : (rawType === 'tv' ? 'TV-14' : 'PG-13'),
    genres: genres.length ? genres : ['Action', 'Drama'],
    poster: posterPath ? tmdbImg('w500', posterPath) : 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=500',
    backdropCard: backdropPath ? tmdbImg('w780', backdropPath) : 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=780',
    backdrop: backdropPath ? tmdbImg('w1280', backdropPath) : 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=1920'
  };
}


const tmdbConfigured = Boolean(TMDB_READ_ACCESS_TOKEN || TMDB_API_KEY);
function tmdbImg(size, filePath) {
  return filePath ? `https://image.tmdb.org/t/p/${size}${filePath}` : '';
}
let moviesFallbackCache = null;

function getMoviesFallback() {
  if (moviesFallbackCache) return moviesFallbackCache;
  let raw = {};
  try {
    raw = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'movies.json'), 'utf8'));
  } catch { raw = {}; }
  const categories = Array.isArray(raw.categories) ? raw.categories : [];
  const all = [];
  const seen = new Set();
  categories.forEach((cat, ci) => {
    for (const it of (Array.isArray(cat.items) ? cat.items : [])) {
      const stream = String(it.stream_url || '');
      const match = stream.match(/\/(movie|tv)\/(\d+)/);
      const typeText = String(it.type || '');
      const rawType = (match ? match[1] : (/series|anime/i.test(typeText) ? 'tv' : 'movie')) === 'tv' ? 'tv' : 'movie';
      const tmdbId = match ? Number(match[2]) : null;
      const idNum = tmdbId || (900000 + ci * 100 + all.length + 1);
      if (seen.has(String(idNum))) continue;
      seen.add(String(idNum));
      const image = String(it.image || '');
      const backdrop = image.replace(/([?&])w=\d+/, '$1w=1600');
      const backdropCard = image.replace(/([?&])w=\d+/, '$1w=780');
      all.push({
        id: idNum,
        title: it.title || 'Untitled',
        type: /anime/i.test(typeText) ? 'Anime' : (rawType === 'tv' ? 'TV Series' : 'Movie'),
        rawType,
        overview: it.desc || it.overview || '',
        rating: String(it.rating || '8.0'),
        year: String(it.year || '2025'),
        maturity: rawType === 'tv' ? 'TV-14' : 'PG-13',
        genres: String(it.genre || 'Drama').split('/').map(x => x.trim()).filter(Boolean).slice(0, 3),
        poster: image,
        backdropCard,
        backdrop,
        streamUrl: stream,
        tmdbId
      });
    }
  });
  const movies = all.filter(i => i.rawType === 'movie');
  const shows = all.filter(i => i.rawType === 'tv' && i.type !== 'Anime');
  const anime = all.filter(i => i.type === 'Anime');
  const tvAll = [...shows, ...anime];
  const home = {
    hero: movies[0] || tvAll[0] || null,
    heroMovies: movies.slice(0, 6),
    heroShows: tvAll.slice(0, 6),
    top10MoviesUS: movies.slice(0, 10),
    top10ShowsUS: tvAll.slice(0, 10),
    trending: all.slice(0, 12),
    movies,
    shows,
    anime,
    source: 'local'
  };
  moviesFallbackCache = { all, movies, shows, anime, tvAll, home };
  return moviesFallbackCache;
}

function moviesFallbackDetails(item) {
  if (!item) return null;
  const fb = getMoviesFallback();
  const mediaType = item.rawType === 'tv' ? 'tv' : 'movie';
  return {
    ...item,
    tagline: '',
    runtime: null,
    status: 'Released',
    releaseDate: item.year || '',
    seasons: mediaType === 'tv' ? [{ season_number: 1, name: 'Season 1', episode_count: 0, air_date: '' }] : [],
    cast: [],
    trailerKey: null,
    trailerName: '',
    watchProviders: { link: '', free: [], ads: [], flatrate: [], rent: [] },
    recommendations: fb.all.filter(x => x.rawType === item.rawType && String(x.id) !== String(item.id)).slice(0, 8)
  };
}

let tmdbHomeCache = null;
let tmdbHomeCacheTime = 0;
const tmdbDiscoverCache = new Map();

// Unified Home payload for Movies & TV (Hero + Top 10 US + Carousels)
app.get('/api/tmdb/home', async (req, res) => {
  if (!tmdbConfigured) return res.json(getMoviesFallback().home);
  const now = Date.now();
  if (tmdbHomeCache && (now - tmdbHomeCacheTime < 600000)) {
    return res.json(tmdbHomeCache);
  }

  try {
    const headers = { 'Authorization': `Bearer ${TMDB_READ_ACCESS_TOKEN}`, 'Accept': 'application/json' };
    const [
      trendingRes,
      trendMoviesRes,
      trendShowsRes,
      moviesRes,
      moviesPage2Res,
      showsRes,
      showsPage2Res,
      animeRes
    ] = await Promise.allSettled([
      fetchJson('https://api.themoviedb.org/3/trending/all/day?language=en-US', { headers }),
      fetchJson('https://api.themoviedb.org/3/trending/movie/day?language=en-US', { headers }),
      fetchJson('https://api.themoviedb.org/3/trending/tv/day?language=en-US', { headers }),
      fetchJson('https://api.themoviedb.org/3/movie/popular?language=en-US&region=US&page=1', { headers }),
      fetchJson('https://api.themoviedb.org/3/movie/popular?language=en-US&region=US&page=2', { headers }),
      fetchJson('https://api.themoviedb.org/3/tv/popular?language=en-US&page=1', { headers }),
      fetchJson('https://api.themoviedb.org/3/tv/popular?language=en-US&page=2', { headers }),
      fetchJson('https://api.themoviedb.org/3/discover/tv?with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=1', { headers })
    ]);

    const grab = (r) => (r.status === 'fulfilled' ? r.value.data?.results || [] : []);
    const trendingData = grab(trendingRes);
    const trendMoviesData = grab(trendMoviesRes);
    const trendShowsData = grab(trendShowsRes);
    const moviesData = [...grab(moviesRes), ...grab(moviesPage2Res)];
    const showsData = [...grab(showsRes), ...grab(showsPage2Res)];
    const animeData = grab(animeRes);

    const dedup = (arr) => {
      const seen = new Set();
      return arr.filter((item) => {
        if (!item?.id || seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
    };

    const trending = dedup(trendingData.filter(i => i.backdrop_path || i.poster_path).map(i => formatTmdbItem(i, i.media_type)));
    const trendMovies = dedup(trendMoviesData.filter(i => i.backdrop_path || i.poster_path).map(i => formatTmdbItem(i, 'movie')));
    const trendShows = dedup(trendShowsData.filter(i => i.backdrop_path || i.poster_path).map(i => formatTmdbItem(i, 'tv')));
    const movies = dedup(moviesData.filter(i => i.backdrop_path || i.poster_path).map(i => formatTmdbItem(i, 'movie')));
    const shows = dedup(showsData.filter(i => i.backdrop_path || i.poster_path).map(i => formatTmdbItem(i, 'tv')));
    const anime = dedup(animeData.filter(i => i.backdrop_path || i.poster_path).map(i => formatTmdbItem(i, 'anime')));

    const heroMovies = dedup([
      ...trendMoviesData.filter(i => i.backdrop_path && i.overview).map(i => formatTmdbItem(i, 'movie')),
      ...moviesData.filter(i => i.backdrop_path && i.overview).map(i => formatTmdbItem(i, 'movie'))
    ]).slice(0, 6);

    const heroShows = dedup([
      ...trendShowsData.filter(i => i.backdrop_path && i.overview).map(i => formatTmdbItem(i, 'tv')),
      ...showsData.filter(i => i.backdrop_path && i.overview).map(i => formatTmdbItem(i, 'tv'))
    ]).slice(0, 6);

    const top10MoviesUS = dedup([
      ...moviesData.slice(0, 12).map(i => formatTmdbItem(i, 'movie')),
      ...trendMovies
    ]).slice(0, 10);

    const top10ShowsUS = dedup([
      ...showsData.slice(0, 12).map(i => formatTmdbItem(i, 'tv')),
      ...trendShows
    ]).slice(0, 10);

    const heroPool = [...trending, ...shows, ...movies].filter(i => i.overview && i.overview.length > 30);
    const hero = heroMovies[0] || heroPool[0] || trending[0] || movies[0] || null;

    const payload = {
      hero,
      heroMovies,
      heroShows,
      top10MoviesUS,
      top10ShowsUS,
      trending,
      movies,
      shows,
      anime
    };
    if (trending.length > 0 || movies.length > 0) {
      tmdbHomeCache = payload;
      tmdbHomeCacheTime = now;
    }
    res.json(payload);
  } catch (err) {
    if (tmdbHomeCache) return res.json(tmdbHomeCache);
    res.status(500).json({ error: err.message });
  }
});

// Continuous Paginated TMDB Discover (Movies & TV infinite scroll)
app.get('/api/tmdb/discover', async (req, res) => {
  const type = req.query.type === 'tv' ? 'tv' : 'movie';
  const page = Math.max(1, Math.min(500, parseInt(req.query.page, 10) || 1));
  if (!tmdbConfigured) {
    const fb = getMoviesFallback();
    const source = type === 'tv' ? fb.tvAll : fb.movies;
    const perPage = 12;
    const items = source.slice((page - 1) * perPage, page * perPage);
    return res.json({ page, totalPages: Math.max(1, Math.ceil(source.length / perPage)), items, source: 'local' });
  }
  const cacheKey = `${type}:${page}`;
  const now = Date.now();
  const cached = tmdbDiscoverCache.get(cacheKey);
  if (cached && now - cached.ts < 600000) {
    return res.json(cached.data);
  }

  try {
    const headers = { 'Authorization': `Bearer ${TMDB_READ_ACCESS_TOKEN}`, 'Accept': 'application/json' };
    const endpoint = type === 'tv'
      ? `https://api.themoviedb.org/3/discover/tv?include_adult=false&language=en-US&sort_by=popularity.desc&vote_count.gte=15&page=${page}`
      : `https://api.themoviedb.org/3/discover/movie?include_adult=false&language=en-US&region=US&sort_by=popularity.desc&vote_count.gte=25&page=${page}`;
    const resp = await fetchJson(endpoint, { headers });
    const rawResults = resp.data?.results || [];
    const items = rawResults
      .filter(i => i.poster_path || i.backdrop_path)
      .map(i => formatTmdbItem(i, type));
    const totalPages = Math.min(500, Number(resp.data?.total_pages) || 500);
    const payload = { page, totalPages, items };
    if (tmdbDiscoverCache.size >= 200) {
      const oldestKey = tmdbDiscoverCache.keys().next().value;
      if (oldestKey) tmdbDiscoverCache.delete(oldestKey);
    }
    tmdbDiscoverCache.set(cacheKey, { ts: now, data: payload });
    res.json(payload);
  } catch (err) {
    if (cached) return res.json(cached.data);
    res.status(500).json({ error: err.message, page, totalPages: page, items: [] });
  }
});

// Proxy TMDB Trending
app.get('/api/tmdb/trending', async (req, res) => {
  if (!tmdbConfigured) return res.json({ items: getMoviesFallback().all, source: 'local' });
  try {
    const url = `https://api.themoviedb.org/3/trending/all/day?language=en-US`;
    const resp = await fetchJson(url, {
      headers: { 'Authorization': `Bearer ${TMDB_READ_ACCESS_TOKEN}`, 'Accept': 'application/json' }
    });
    const items = (resp.data?.results || []).map(item => formatTmdbItem(item, item.media_type));
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Proxy TMDB Popular Movies
app.get('/api/tmdb/movies', async (req, res) => {
  if (!tmdbConfigured) return res.json({ items: getMoviesFallback().movies, source: 'local' });
  try {
    const url = `https://api.themoviedb.org/3/movie/popular?language=en-US&page=1`;
    const resp = await fetchJson(url, {
      headers: { 'Authorization': `Bearer ${TMDB_READ_ACCESS_TOKEN}`, 'Accept': 'application/json' }
    });
    const items = (resp.data?.results || []).map(m => formatTmdbItem(m, 'movie'));
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Proxy TMDB Popular Shows
app.get('/api/tmdb/shows', async (req, res) => {
  if (!tmdbConfigured) return res.json({ items: getMoviesFallback().shows, source: 'local' });
  try {
    const url = `https://api.themoviedb.org/3/tv/popular?language=en-US&page=1`;
    const resp = await fetchJson(url, {
      headers: { 'Authorization': `Bearer ${TMDB_READ_ACCESS_TOKEN}`, 'Accept': 'application/json' }
    });
    const items = (resp.data?.results || []).map(s => formatTmdbItem(s, 'tv'));
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Proxy TMDB Anime
app.get('/api/tmdb/anime', async (req, res) => {
  if (!tmdbConfigured) return res.json({ items: getMoviesFallback().anime, source: 'local' });
  try {
    const url = `https://api.themoviedb.org/3/discover/tv?with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=1`;
    const resp = await fetchJson(url, {
      headers: { 'Authorization': `Bearer ${TMDB_READ_ACCESS_TOKEN}`, 'Accept': 'application/json' }
    });
    const items = (resp.data?.results || []).map(a => formatTmdbItem(a, 'anime'));
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Dedicated Anime Popular Endpoint (TMDB Discover with Anime Genre + Japanese Origin)
app.get('/api/anime/popular', async (req, res) => {
  try {
    const url = `https://api.themoviedb.org/3/discover/tv?with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=1`;
    const resp = await fetchJson(url, {
      headers: { 'Authorization': `Bearer ${TMDB_READ_ACCESS_TOKEN}`, 'Accept': 'application/json' }
    });
    const items = (resp.data?.results || []).map(a => formatTmdbItem(a, 'anime'));
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message, items: [] });
  }
});

// TMDB Multi Search
app.get('/api/tmdb/search', async (req, res) => {
  const q = req.query.q || '';
  if (!q.trim()) return res.json({ items: [] });
  if (!tmdbConfigured) {
    const needle = q.trim().toLowerCase();
    const items = getMoviesFallback().all.filter(i =>
      String(i.title || '').toLowerCase().includes(needle) ||
      String(i.overview || '').toLowerCase().includes(needle) ||
      (i.genres || []).some(g => String(g).toLowerCase().includes(needle))
    );
    return res.json({ items, source: 'local' });
  }

  try {
    const url = `https://api.themoviedb.org/3/search/multi?query=${encodeURIComponent(q)}&include_adult=false&language=en-US&page=1`;
    const resp = await fetchJson(url, {
      headers: { 'Authorization': `Bearer ${TMDB_READ_ACCESS_TOKEN}`, 'Accept': 'application/json' }
    });
    const results = (resp.data?.results || []).filter(item => item.media_type === 'movie' || item.media_type === 'tv');
    const items = results.map(item => formatTmdbItem(item, item.media_type));
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// TMDB Details, Official Trailers, Legal Watch Providers & Seasons Info
app.get('/api/tmdb/details/:type/:id', async (req, res) => {
  const { type, id } = req.params;
  const mediaType = type === 'tv' ? 'tv' : 'movie';
  if (!tmdbConfigured) {
    const fb = getMoviesFallback();
    const item = fb.all.find(i => String(i.id) === String(id) && i.rawType === mediaType)
      || fb.all.find(i => String(i.id) === String(id));
    if (!item) return res.status(404).json({ error: 'Not found' });
    return res.json(moviesFallbackDetails(item));
  }
  try {
    const url = `https://api.themoviedb.org/3/${mediaType}/${encodeURIComponent(id)}?language=en-US&append_to_response=credits,recommendations,videos,watch/providers`;
    const resp = await fetchJson(url, {
      headers: { 'Authorization': `Bearer ${TMDB_READ_ACCESS_TOKEN}`, 'Accept': 'application/json' }
    });
    if (!resp.data || resp.status >= 400) {
      return res.status(404).json({ error: 'Not found' });
    }
    const d = resp.data;
    const formatted = formatTmdbItem({ ...d, media_type: mediaType }, mediaType);
    formatted.tagline = d.tagline || '';
    formatted.runtime = d.runtime || (Array.isArray(d.episode_run_time) && d.episode_run_time[0]) || null;
    formatted.status = d.status || 'Released';
    formatted.genres = Array.isArray(d.genres) ? d.genres.map(g => g.name).filter(Boolean) : [];
    formatted.releaseDate = d.release_date || d.first_air_date || '';
    formatted.seasons = Array.isArray(d.seasons)
      ? d.seasons.filter(s => s.season_number > 0).map(s => ({
          season_number: s.season_number,
          name: s.name,
          episode_count: s.episode_count || 12,
          air_date: s.air_date || ''
        }))
      : [];
    formatted.cast = Array.isArray(d.credits?.cast)
      ? d.credits.cast.slice(0, 8).map(c => ({ name: c.name, character: c.character }))
      : [];

    const ytVideos = Array.isArray(d.videos?.results)
      ? d.videos.results.filter(v => v.site === 'YouTube' && v.key)
      : [];
    const bestTrailer =
      ytVideos.find(v => v.official && v.type === 'Trailer') ||
      ytVideos.find(v => v.type === 'Trailer') ||
      ytVideos.find(v => v.type === 'Teaser') ||
      ytVideos[0] || null;
    formatted.trailerKey = bestTrailer ? bestTrailer.key : null;
    formatted.trailerName = bestTrailer ? bestTrailer.name : '';

    const wpRaw = d['watch/providers']?.results?.US || Object.values(d['watch/providers']?.results || {})[0] || null;
    const mapProviders = (arr) => Array.isArray(arr)
      ? arr.slice(0, 6).map(p => ({
          id: p.provider_id,
          name: p.provider_name,
          logo: tmdbImg('w92', p.logo_path)
        }))
      : [];
    formatted.watchProviders = wpRaw ? {
      link: wpRaw.link || `https://www.themoviedb.org/${mediaType}/${d.id}/watch`,
      free: mapProviders(wpRaw.free),
      ads: mapProviders(wpRaw.ads),
      flatrate: mapProviders(wpRaw.flatrate),
      rent: mapProviders(wpRaw.rent)
    } : {
      link: `https://www.themoviedb.org/${mediaType}/${d.id}/watch`,
      free: [],
      ads: [],
      flatrate: [],
      rent: []
    };

    formatted.recommendations = Array.isArray(d.recommendations?.results)
      ? d.recommendations.results.filter(i => i.poster_path || i.backdrop_path).slice(0, 8).map(i => formatTmdbItem(i, mediaType))
      : [];

    res.json(formatted);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// TMDB TV Show Season Episodes Info
app.get('/api/tmdb/tv/:id/season/:season_number', async (req, res) => {
  const { id, season_number } = req.params;
  if (!tmdbConfigured) {
    return res.json({
      id: Number(id) || id,
      name: `Season ${season_number}`,
      overview: '',
      air_date: '',
      season_number: Number(season_number) || 1,
      episodes: [],
      source: 'local'
    });
  }
  try {
    const url = `https://api.themoviedb.org/3/tv/${encodeURIComponent(id)}/season/${encodeURIComponent(season_number)}?language=en-US`;
    const resp = await fetchJson(url, {
      headers: { 'Authorization': `Bearer ${TMDB_READ_ACCESS_TOKEN}`, 'Accept': 'application/json' }
    });
    if (!resp.data || resp.status >= 400) {
      return res.status(404).json({ error: 'Season not found' });
    }
    const d = resp.data;
    const episodes = Array.isArray(d.episodes)
      ? d.episodes.map(e => ({
          id: e.id,
          episode_number: e.episode_number,
          name: e.name || `Episode ${e.episode_number}`,
          overview: e.overview || 'No episode description available.',
          air_date: e.air_date || '',
          runtime: e.runtime || null,
          still: tmdbImg('w500', e.still_path) || null,
          rating: e.vote_average ? Number(e.vote_average).toFixed(1) : null
        }))
      : [];
    res.json({
      id: d.id,
      name: d.name || `Season ${season_number}`,
      overview: d.overview || '',
      air_date: d.air_date || '',
      season_number: d.season_number,
      episodes
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== DEDICATED SECURE STREAMING ROUTES (MOVIES, TV, YOUTUBE) ====================
function renderStreamPage(defaultUrl, title) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${title || 'CineSrc Stream'}</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #000; }
    iframe { width: 100%; height: 100%; border: 0; display: block; }
  </style>
</head>
<body>
  <iframe
    id="stream-frame"
    src="${defaultUrl}"
    allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
    allowfullscreen>
  </iframe>
</body>
</html>`;
}

app.get(['/stream/movie/:id', '/api/stream/movie/:id'], (req, res) => {
  const id = encodeURIComponent(req.params.id);
  const targetUrl = `https://cinesrc.st/embed/movie/${id}`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Frame-Options', 'ALLOWALL');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.send(renderStreamPage(targetUrl, 'CineSrc Movie Stream'));
});

app.get(['/stream/tv/:id/:season/:episode', '/api/stream/tv/:id/:season/:episode'], (req, res) => {
  const id = encodeURIComponent(req.params.id);
  const season = encodeURIComponent(req.params.season || 1);
  const episode = encodeURIComponent(req.params.episode || 1);
  const targetUrl = `https://cinesrc.st/embed/tv/${id}?season=${season}&episode=${episode}`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Frame-Options', 'ALLOWALL');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.send(renderStreamPage(targetUrl, 'CineSrc TV Stream'));
});

app.get(['/stream/yt/:id', '/api/stream/yt/:id'], (req, res) => {
  const id = encodeURIComponent(req.params.id);
  const target = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&modestbranding=1&rel=0&playsinline=1`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Frame-Options', 'ALLOWALL');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.send(renderStreamPage(target, 'YouTube Stream'));
});

// ==================== CLOUDFLARE WORKERS AI & DUCKDUCKGO WEB SEARCH ====================
function getCfAccountId() {
  return community.getRuntimeKey('CLOUDFLARE_ACCOUNT_ID') || String(process.env.CF_ACCOUNT_ID || '').trim();
}

function getCfApiToken() {
  return community.getRuntimeKey('CLOUDFLARE_API_TOKEN') || String(process.env.CF_API_TOKEN || '').trim();
}

function isCloudflareAiConfigured() {
  return Boolean(getCfAccountId() && getCfApiToken());
}

function cloudflareAiUrl() {
  return `https://api.cloudflare.com/client/v4/accounts/${getCfAccountId()}/ai/v1/chat/completions`;
}

const DEFAULT_CF_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';

const AI_TIERS = [
  {
    id: 'fast',
    tier: 'Fast',
    name: 'Fast',
    modelId: '@cf/meta/llama-4-scout-17b-16e-instruct',
    modelLabel: 'Llama 4 Scout',
    description: 'Low-latency everyday responses',
    thinking: false,
    chain: [
      '@cf/meta/llama-4-scout-17b-16e-instruct',
      '@cf/meta/llama-3.1-8b-instruct',
      '@cf/mistralai/mistral-small-3.1-24b-instruct'
    ]
  },
  {
    id: 'thinking',
    tier: 'Thinking',
    name: 'Thinking',
    modelId: '@cf/deepseek-ai/deepseek-r1-distill-qwen-32b',
    modelLabel: 'DeepSeek R1 32B',
    description: 'Step-by-step reasoning for code & math',
    thinking: true,
    chain: [
      '@cf/deepseek-ai/deepseek-r1-distill-qwen-32b',
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      '@cf/meta/llama-4-scout-17b-16e-instruct'
    ]
  },
  {
    id: 'pro',
    tier: 'Pro',
    name: 'Pro',
    modelId: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    modelLabel: 'Llama 3.3 70B',
    description: 'Flagship model for complex tasks',
    thinking: false,
    chain: [
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      '@cf/qwen/qwen2.5-coder-32b-instruct',
      '@cf/mistralai/mistral-small-3.1-24b-instruct',
      '@cf/meta/llama-4-scout-17b-16e-instruct'
    ]
  }
];

const MODEL_LABELS = {
  '@cf/meta/llama-4-scout-17b-16e-instruct': 'Llama 4 Scout',
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast': 'Llama 3.3 70B',
  '@cf/meta/llama-3.1-8b-instruct': 'Llama 3.1 8B',
  '@cf/mistralai/mistral-small-3.1-24b-instruct': 'Mistral Small 3.1',
  '@cf/qwen/qwen2.5-coder-32b-instruct': 'Qwen 2.5 Coder 32B',
  '@cf/deepseek-ai/deepseek-r1-distill-qwen-32b': 'DeepSeek R1 32B'
};

const SELECTABLE_AI_MODELS = [
  { id: '@cf/meta/llama-4-scout-17b-16e-instruct', provider: 'cloudflare', providerLabel: 'Cloudflare', name: 'Llama 4 Scout', desc: 'Fast everyday multimodal model' },
  { id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', provider: 'cloudflare', providerLabel: 'Cloudflare', name: 'Llama 3.3 70B', desc: 'Strong all-around chat' },
  { id: '@cf/meta/llama-3.1-8b-instruct', provider: 'cloudflare', providerLabel: 'Cloudflare', name: 'Llama 3.1 8B', desc: 'Ultra-fast lightweight replies' },
  { id: '@cf/mistralai/mistral-small-3.1-24b-instruct', provider: 'cloudflare', providerLabel: 'Cloudflare', name: 'Mistral Small 3.1', desc: 'Balanced speed and writing' },
  { id: '@cf/qwen/qwen2.5-coder-32b-instruct', provider: 'cloudflare', providerLabel: 'Cloudflare', name: 'Qwen 2.5 Coder 32B', desc: 'Top coding and debugging' },
  { id: '@cf/deepseek-ai/deepseek-r1-distill-qwen-32b', provider: 'cloudflare', providerLabel: 'Cloudflare', name: 'DeepSeek R1 32B', desc: 'Deep step-by-step reasoning' }
];

function friendlyModelName(modelId) {
  if (!modelId) return 'Llama 4 Scout';
  const match = SELECTABLE_AI_MODELS.find(m => m.id === modelId);
  if (match) return match.name;
  if (MODEL_LABELS[modelId]) return MODEL_LABELS[modelId];
  return String(modelId).split('/').pop().replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

app.get('/api/ai/models', async (req, res) => {
  res.json({
    default: DEFAULT_CF_MODEL,
    models: AI_TIERS,
    selectableModels: SELECTABLE_AI_MODELS,
    providerStatus: {
      cloudflare: isCloudflareAiConfigured()
    }
  });
});

let aiRequestCount = 0;
let aiTokenCount = 0;
const aiRequestTimestamps = [];

function recordAiUsage() {
  aiRequestCount += 1;
  const now = Date.now();
  aiRequestTimestamps.push(now);
  const cutoff = now - 7 * 24 * 60 * 60 * 1000;
  while (aiRequestTimestamps.length && aiRequestTimestamps[0] < cutoff) {
    aiRequestTimestamps.shift();
  }
}

// Resilient Multi-Source Web Search (DDG HTML -> DDG API + Wikipedia + Algolia HN)
async function searchDuckDuckGo(query, count = 5) {
  const results = [];
  const seen = new Set();
  const push = (url, title, snippet) => {
    if (!url || !title || seen.has(url)) return;
    seen.add(url);
    results.push({ url, title: String(title).trim(), snippet: String(snippet || '').trim() });
  };

  try {
    const res = await fetch('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(query), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept': 'text/html'
      },
      signal: AbortSignal.timeout(4500)
    });
    if (res.status === 200) {
      const html = await res.text();
      const blocks = html.split('<div class="result results_links');
      for (let i = 1; i < blocks.length && results.length < count; i++) {
        const b = blocks[i];
        const linkMatch = b.match(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
        const snippetMatch = b.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/);
        if (linkMatch) {
          let rawUrl = linkMatch[1];
          if (rawUrl.includes('uddg=')) {
            const matchU = rawUrl.match(/uddg=([^&]+)/);
            if (matchU) rawUrl = decodeURIComponent(matchU[1]);
          }
          push(rawUrl, linkMatch[2].replace(/<[^>]+>/g, ''), snippetMatch ? snippetMatch[1].replace(/<[^>]+>/g, '') : '');
        }
      }
    }
  } catch {}

  if (results.length < count) {
    const [ddgApi, wikiApi, hnApi] = await Promise.allSettled([
      fetch('https://api.duckduckgo.com/?q=' + encodeURIComponent(query) + '&format=json&no_html=1', { signal: AbortSignal.timeout(4500) }).then(r => r.json()),
      fetch('https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=' + encodeURIComponent(query) + '&format=json&srlimit=5', { headers: { 'User-Agent': 'AsyncBot/1.0' }, signal: AbortSignal.timeout(4500) }).then(r => r.json()),
      fetch('https://hn.algolia.com/api/v1/search?query=' + encodeURIComponent(query) + '&hitsPerPage=4', { signal: AbortSignal.timeout(4500) }).then(r => r.json())
    ]);
    if (ddgApi.status === 'fulfilled' && ddgApi.value) {
      const a = ddgApi.value;
      if (a.AbstractURL && a.AbstractText) push(a.AbstractURL, a.Heading || query, a.AbstractText);
      for (const t of a.RelatedTopics || []) {
        if (t?.FirstURL && t?.Text) push(t.FirstURL, t.Text.split(' - ')[0], t.Text);
      }
    }
    if (wikiApi.status === 'fulfilled' && Array.isArray(wikiApi.value?.query?.search)) {
      for (const w of wikiApi.value.query.search) {
        const pageUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(String(w.title || '').replace(/ /g, '_'))}`;
        const snip = String(w.snippet || '').replace(/<[^>]+>/g, '');
        push(pageUrl, `${w.title} - Wikipedia`, snip);
      }
    }
    if (hnApi.status === 'fulfilled' && Array.isArray(hnApi.value?.hits)) {
      for (const h of hnApi.value.hits) {
        const u = h.url || (h.objectID ? `https://news.ycombinator.com/item?id=${h.objectID}` : '');
        if (u && h.title) push(u, h.title, h.story_text || `Discussion (${h.points || 0} points)`);
      }
    }
  }

  return results.slice(0, count);
}

app.get('/api/ai/search', async (req, res) => {
  const q = req.query.q || '';
  if (!q.trim()) return res.json({ query: '', results: [] });
  const results = await searchDuckDuckGo(q, 6);
  res.json({ query: q, results });
});

// FLUX.1 Image Generation (Hugging Face with Accelerated FLUX fallback)
app.post('/api/ai/image', async (req, res) => {
  const { prompt = '' } = req.body;
  if (!prompt || !prompt.trim()) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  recordAiUsage();

  // 1. Attempt Hugging Face FLUX.1 with user key
  try {
    const { HfInference } = require('@huggingface/inference');
    const hf = new HfInference(HF_API_KEY);
    const blob = await hf.textToImage({
      model: 'black-forest-labs/FLUX.1-schnell',
      inputs: prompt,
      provider: 'auto'
    });
    const ab = await blob.arrayBuffer();
    const base64 = Buffer.from(ab).toString('base64');
    const mime = blob.type || 'image/png';
    return res.json({
      imageUrl: `data:${mime};base64,${base64}`,
      prompt,
      model: 'FLUX.1 [schnell] (HuggingFace)'
    });
  } catch (hfErr) {
    console.warn('Hugging Face direct note:', hfErr.message);
  }

  // 2. High-speed FLUX fallback
  try {
    const seed = Math.floor(Math.random() * 1000000);
    const pollinationsUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?model=flux&nologo=true&seed=${seed}`;
    const pRes = await fetch(pollinationsUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (pRes.ok) {
      const ab = await pRes.arrayBuffer();
      const base64 = Buffer.from(ab).toString('base64');
      const mime = pRes.headers.get('content-type') || 'image/png';
      return res.json({
        imageUrl: `data:${mime};base64,${base64}`,
        prompt,
        model: 'FLUX.1 (High-Res)'
      });
    }
  } catch (pErr) {
    console.error('FLUX fallback error:', pErr.message);
  }

  res.status(502).json({ error: 'Failed to generate image. Please try again with a revised prompt.' });
});

// Real-Time OpenRouter Live Usage & Boundaries
app.get('/api/ai/usage', async (req, res) => {
  const now = Date.now();
  const countInWindow = (ms) => aiRequestTimestamps.filter(ts => now - ts <= ms).length;
  const local24h = countInWindow(24 * 60 * 60 * 1000);
  const local5h = countInWindow(5 * 60 * 60 * 1000);
  const local7d = countInWindow(7 * 24 * 60 * 60 * 1000);

  try {
    const keyData = await fetchJson('https://openrouter.ai/api/v1/key', {
      headers: { 'Authorization': `Bearer ${OPENROUTER_API_KEY}` }
    });
    if (keyData.data?.data) {
      const d = keyData.data.data;
      const freeReqs = d.free_model_daily_requests || {};
      const limitReqs = Number(freeReqs.limit || (d.is_free_tier ? 50 : 1000));
      const usedReqs = freeReqs.used != null ? Number(freeReqs.used) : local24h;
      const remainingReqs = freeReqs.remaining != null ? Number(freeReqs.remaining) : Math.max(0, limitReqs - usedReqs);
      const tokensUsed = aiTokenCount > 0 ? aiTokenCount : 0;
      return res.json({
        plan: d.is_free_tier ? 'OpenRouter Free Tier' : 'OpenRouter Pro',
        tier: 'Active',
        requests: { used: usedReqs, limit: limitReqs, remaining: remainingReqs },
        window5h: { used: local5h, limit: 20, resetsIn: '5h rolling' },
        weekly: { spendUsd: Number(d.usage_weekly || 0), requestsUsed: Math.max(usedReqs, local7d), limitUsd: Number(d.limit || 100), resetsIn: '7d' },
        monthly: { spendUsd: Number(d.usage_monthly || 0) },
        budget: { limitUsd: Number(d.limit || 100), remainingUsd: Number(d.limit_remaining ?? d.limit ?? 100), isFreeTier: Boolean(d.is_free_tier) },
        rateLimit: '20 req/min',
        tokens: { used: tokensUsed, limit: 250000 },
        resetsIn: '24h'
      });
    }
  } catch (e) {}

  res.json({
    plan: 'OpenRouter Free Tier',
    tier: 'Active',
    requests: { used: local24h, limit: 50, remaining: Math.max(0, 50 - local24h) },
    window5h: { used: local5h, limit: 20, resetsIn: '5h rolling' },
    weekly: { spendUsd: 0, requestsUsed: local7d, limitUsd: 100, resetsIn: '7d' },
    monthly: { spendUsd: 0 },
    budget: { limitUsd: 100, remainingUsd: 100, isFreeTier: true },
    rateLimit: '20 req/min',
    tokens: { used: aiTokenCount, limit: 250000 },
    resetsIn: '24h'
  });
});

app.post('/api/ai/chat', async (req, res) => {
  const { messages = [], model = 'fast', thinking = false, thinkingLevel = 'medium', webSearch = false, attachments = [] } = req.body;
  const tierObj = AI_TIERS.find(t => t.id === model) || null;
  const isThinkingActive = tierObj ? tierObj.thinking : Boolean(thinking && thinkingLevel !== 'off');

  let citations = [];
  let formattedMessages = [...messages];

  const modelHint = tierObj ? `You are ${tierObj.modelLabel}. ` : '';
  const detailedSystemInstruction = `${modelHint}You are a helpful AI assistant. Provide clear, well-structured answers using clean Markdown formatting (including Markdown tables and fenced code blocks when helpful).`;

  // Prepend detailed system prompt to messages
  const existingSys = formattedMessages.find(m => m.role === 'system');
  if (existingSys) {
    existingSys.content = detailedSystemInstruction + '\n\n' + existingSys.content;
  } else {
    formattedMessages.unshift({ role: 'system', content: detailedSystemInstruction });
  }

  // If Web Search is enabled, fetch real-time search context
  if (webSearch) {
    const latestUserMsg = [...messages].reverse().find(m => m.role === 'user');
    const userQuery = latestUserMsg ? (typeof latestUserMsg.content === 'string' ? latestUserMsg.content : JSON.stringify(latestUserMsg.content)) : '';
    if (userQuery) {
      try {
        const ddgResults = await searchDuckDuckGo(userQuery, 5);
        if (ddgResults.length > 0) {
          citations = ddgResults.map(r => ({ title: r.title, url: r.url }));
          const searchContext = `[REAL-TIME WEB SEARCH RESULTS FOR: "${userQuery}"]\n` +
            ddgResults.map((r, i) => `[${i+1}] Title: ${r.title}\nURL: ${r.url}\nSnippet: ${r.snippet}`).join('\n\n') +
            `\n\nUse the search results above to answer factually with citations where relevant.`;

          formattedMessages.unshift({ role: 'system', content: searchContext });
        }
      } catch (sErr) {
        console.warn('Web search injection error:', sErr.message);
      }
    }
  }

  const lv = String(thinkingLevel || 'medium').toLowerCase();
  const thinkingEffort = ['low', 'medium', 'high'].includes(lv) ? lv : 'low';
  const maxTokens = thinkingEffort === 'high' ? 4096 : thinkingEffort === 'medium' ? 2400 : 1600;

  // Handle multimodal image attachments in the latest message
  if (Array.isArray(attachments) && attachments.length > 0) {
    const lastUserIdx = formattedMessages.map(m => m.role).lastIndexOf('user');
    if (lastUserIdx >= 0) {
      const origContent = formattedMessages[lastUserIdx].content;
      const textPart = typeof origContent === 'string' ? origContent : (Array.isArray(origContent) ? origContent[0]?.text : '');
      const contentParts = [{ type: 'text', text: textPart || 'Attached files/images:' }];

      for (const att of attachments) {
        if (att.type && att.type.startsWith('image/') && att.url) {
          contentParts.push({ type: 'image_url', image_url: { url: att.url } });
        } else if (att.text) {
          contentParts.push({ type: 'text', text: `\n\n[File Content: ${att.name}]\n${att.text}` });
        }
      }
      formattedMessages[lastUserIdx] = { role: 'user', content: contentParts };
    }
  }

  async function callOpenAICompat(url, apiKey, targetModel, extraHeaders = {}, extraBody = {}) {
    if (!apiKey) return { ok: false, status: 0, data: null, error: 'Missing API key' };
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          ...extraHeaders
        },
        body: JSON.stringify({
          model: targetModel,
          messages: formattedMessages.map(m => ({ role: m.role, content: m.content })),
          max_tokens: maxTokens,
          ...extraBody
        }),
        signal: AbortSignal.timeout(14000)
      });
      const data = await resp.json().catch(() => null);
      return { ok: resp.ok, status: resp.status, data };
    } catch (e) {
      return { ok: false, status: 0, data: null, error: e.message };
    }
  }

  async function callCloudflare(targetModel) {
    if (!isCloudflareAiConfigured()) {
      return { ok: false, status: 0, data: null, error: 'Cloudflare Workers AI is not configured yet (missing CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN).' };
    }
    return callOpenAICompat(cloudflareAiUrl(), getCfApiToken(), targetModel);
  }

  try {
    const rawModel = String(model || '').trim();
    const startModel = tierObj
      ? tierObj.modelId
      : (rawModel.startsWith('@cf/') ? rawModel : DEFAULT_CF_MODEL);

    let chosenModel = startModel;
    let chosenContent = null;
    let chosenReasoning = null;
    let upstreamError = '';

    const fallbackChain = tierObj
      ? tierObj.chain
      : [...new Set([
          startModel,
          '@cf/meta/llama-4-scout-17b-16e-instruct',
          '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
          '@cf/meta/llama-3.1-8b-instruct'
        ])];

    if (isCloudflareAiConfigured()) {
      for (const fbModel of fallbackChain) {
        const result = await callCloudflare(fbModel);
        if (result.data?.choices && result.data.choices[0]?.message?.content) {
          chosenModel = result.data.model || fbModel;
          chosenContent = result.data.choices[0].message.content;
          chosenReasoning = result.data.choices[0].message.reasoning_content || result.data.choices[0].message.reasoning;
          break;
        }
        const errMsg = result.data?.errors?.[0]?.message || result.data?.error?.message || result.error || '';
        if (errMsg) upstreamError = errMsg;
      }
    } else {
      upstreamError = 'Cloudflare Workers AI keys are not set yet. Open Admin Panel → Keys to paste CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN.';
    }

    if (chosenContent) {
      if (isThinkingActive && !chosenReasoning) {
        const inlineThink = chosenContent.match(/<think>([\s\S]*?)<\/think>/i);
        if (inlineThink) chosenReasoning = inlineThink[1].trim();
      }
      const cleaned = chosenContent
        .replace(/<think>[\s\S]*?<\/think>/gi, '')
        .replace(/<\/?think>/gi, '')
        .trim();
      chosenContent = cleaned || String(chosenReasoning || '').trim();
      if (isThinkingActive && chosenReasoning && chosenReasoning.trim() && cleaned) {
        chosenContent = `<think>${chosenReasoning.trim()}</think>\n\n${cleaned}`;
      }

      const modelLabel = friendlyModelName(chosenModel);
      const tierId = tierObj ? tierObj.id : (isThinkingActive ? 'thinking' : 'fast');
      recordAiUsage();
      aiTokenCount += Math.round(JSON.stringify(formattedMessages).length / 4);

      if (req.body?.stream) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        const words = chosenContent.split(/(\s+)/);
        for (let i = 0; i < words.length; i += 4) {
          const chunk = words.slice(i, i + 4).join('');
          res.write(`data: ${JSON.stringify({ delta: chunk, model: chosenModel, modelLabel, tier: tierId })}\n\n`);
        }
        res.write(`data: ${JSON.stringify({ done: true, model: chosenModel, modelLabel, tier: tierId, citations, thinking: isThinkingActive })}\n\n`);
        res.write('data: [DONE]\n\n');
        return res.end();
      }

      return res.json({
        role: 'assistant',
        model: chosenModel,
        modelLabel,
        tier: tierId,
        content: chosenContent,
        citations,
        thinking: isThinkingActive,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      });
    }

    throw new Error(upstreamError || 'Upstream AI inference engines returned empty output');
  } catch (err) {
    console.error('AI chat error:', err.message);
    res.json({
      role: 'assistant',
      model,
      content: `I could not reach the upstream model right now (${err.message}). Please try again in a moment or pick another model from the selector.`,
      citations: [],
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    });
  }
});

// ==================== REAL WORK AGENT (SEARCH, SCRAPE, VM, MCP) ====================
function isSafePublicUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    if (!h || h === 'localhost' || h === '::1' || h === '0.0.0.0' || h.endsWith('.local') || h.endsWith('.internal')) return false;
    if (/^(127\.|10\.|169\.254\.|192\.168\.)/.test(h)) return false;
    const m172 = h.match(/^172\.(\d+)\./);
    if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return false;
    return true;
  } catch {
    return false;
  }
}

function parseJsonRpcResponse(rawText) {
  const txt = String(rawText || '').trim();
  if (!txt) return null;
  try { return JSON.parse(txt); } catch {}
  const dataLines = txt.split('\n').filter(l => l.startsWith('data:'));
  for (let i = dataLines.length - 1; i >= 0; i--) {
    try { return JSON.parse(dataLines[i].slice(5).trim()); } catch {}
  }
  return null;
}

async function callMcpEndpoint(serverUrl, authHeader, method, params = {}, sessionId = '') {
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json, text/event-stream'
  };
  if (authHeader && String(authHeader).trim()) {
    headers['Authorization'] = String(authHeader).trim();
  }
  if (sessionId) headers['mcp-session-id'] = sessionId;

  const r = await fetch(serverUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
    signal: AbortSignal.timeout(9000)
  });
  const sid = r.headers.get('mcp-session-id') || sessionId;
  const txt = await r.text();
  const parsed = parseJsonRpcResponse(txt);
  if (!r.ok) {
    throw new Error(parsed?.error?.message || `MCP HTTP ${r.status}`);
  }
  if (parsed?.error) {
    throw new Error(parsed.error.message || 'MCP tool error');
  }
  return { result: parsed?.result ?? parsed ?? txt, sessionId: sid };
}

async function sendMcpNotification(serverUrl, authHeader, method, params = {}, sessionId = '') {
  try {
    const headers = {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream'
    };
    if (authHeader && String(authHeader).trim()) {
      headers['Authorization'] = String(authHeader).trim();
    }
    if (sessionId) headers['mcp-session-id'] = sessionId;
    await fetch(serverUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', method, params }),
      signal: AbortSignal.timeout(5000)
    });
  } catch {}
}

async function initMcpSession(serverUrl, authHeader) {
  const init = await callMcpEndpoint(serverUrl, authHeader, 'initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'AsyncWorkAgent', version: '1.0.0' }
  });
  const sid = init.sessionId || '';
  await sendMcpNotification(serverUrl, authHeader, 'notifications/initialized', {}, sid);
  return sid;
}

app.post('/api/mcp/call', async (req, res) => {
  try {
    const serverUrl = String(req.body?.serverUrl || '').trim();
    const authHeader = String(req.body?.authHeader || '').trim();
    const name = String(req.body?.name || '').trim();
    const args = req.body?.arguments || {};
    let sessionId = String(req.body?.sessionId || '').trim();
    if (!isSafePublicUrl(serverUrl)) {
      return res.status(400).json({ error: 'Valid MCP server URL required.' });
    }
    if (!name) return res.status(400).json({ error: 'Tool name required.' });
    let rpc;
    try {
      rpc = await callMcpEndpoint(serverUrl, authHeader, 'tools/call', { name, arguments: args }, sessionId);
    } catch (firstErr) {
      // Retry once with a fresh session if the server expects initialization or expired the session.
      const msg = String(firstErr?.message || '');
      if (!sessionId || /session|404|400|init/i.test(msg)) {
        try {
          sessionId = await initMcpSession(serverUrl, authHeader);
          rpc = await callMcpEndpoint(serverUrl, authHeader, 'tools/call', { name, arguments: args }, sessionId);
        } catch {
          throw firstErr;
        }
      } else {
        throw firstErr;
      }
    }
    res.json({ ok: true, result: rpc.result, sessionId: rpc.sessionId });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/ai/scrape', async (req, res) => {
  try {
    const targetUrl = String(req.body?.url || '').trim();
    if (!isSafePublicUrl(targetUrl)) {
      return res.status(400).json({ error: 'Enter a valid public https:// or http:// URL.' });
    }
    const sr = await fetch(targetUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AsyncWorkBot/1.0)' },
      signal: AbortSignal.timeout(8000)
    });
    const html = await sr.text();
    const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || targetUrl).replace(/\s+/g, ' ').trim();
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 6000);
    res.json({ ok: true, status: sr.status, title, url: targetUrl, text });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

app.post('/api/mcp/tools', async (req, res) => {
  try {
    const serverUrl = String(req.body?.serverUrl || '').trim();
    const authHeader = String(req.body?.authHeader || '').trim();
    if (!isSafePublicUrl(serverUrl)) {
      return res.status(400).json({ error: 'Enter a valid public https:// or http:// MCP server URL.' });
    }
    let sid = '';
    try {
      sid = await initMcpSession(serverUrl, authHeader);
    } catch {}

    const list = await callMcpEndpoint(serverUrl, authHeader, 'tools/list', {}, sid);
    const tools = Array.isArray(list.result?.tools) ? list.result.tools : [];
    res.json({ ok: true, sessionId: list.sessionId || sid, tools });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

function extractToolCall(raw) {
  const s = String(raw || '').trim();
  const stripped = s.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const candidates = [];
  const fence = stripped.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) candidates.push(fence[1].trim());
  const firstBrace = stripped.indexOf('{');
  const lastBrace = stripped.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    candidates.push(stripped.slice(firstBrace, lastBrace + 1));
  }
  for (const cand of candidates) {
    try {
      const obj = JSON.parse(cand);
      if (obj && typeof obj.tool === 'string' && obj.tool.trim()) {
        return { tool: obj.tool.trim(), args: obj.args && typeof obj.args === 'object' ? obj.args : {} };
      }
    } catch {}
  }
  return null;
}

app.post('/api/ai/work', async (req, res) => {
  const {
    prompt = '',
    messages = [],
    model = DEFAULT_CF_MODEL,
    thinkingLevel = 'medium',
    attachments = [],
    mcpServerUrl = '',
    mcpAuthHeader = '',
    mcpTools = []
  } = req.body || {};

  const steps = [];
  const sources = [];
  const artifacts = [];
  let vmUrl = '';
  let mcpSessionId = '';

  const tierObj = AI_TIERS.find(t => t.id === model) || null;
  const startModel = tierObj ? tierObj.modelId : (String(model || '').startsWith('@cf/') ? model : DEFAULT_CF_MODEL);
  const fallbackChain = [...new Set([
    startModel,
    '@cf/meta/llama-4-scout-17b-16e-instruct',
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    '@cf/meta/llama-3.1-8b-instruct'
  ])];

  const mcpDesc = mcpServerUrl && isSafePublicUrl(mcpServerUrl) && Array.isArray(mcpTools) && mcpTools.length
    ? `\nConnected MCP Server (${mcpServerUrl}) tools:\n` +
      mcpTools.slice(0, 15).map(t => `- mcp_call {"name": "${t.name}", "arguments": {...}}: ${t.description || ''}`).join('\n')
    : (mcpServerUrl && isSafePublicUrl(mcpServerUrl)
      ? `\nConnected MCP Server (${mcpServerUrl}): you can call tools using mcp_call {"name": "<tool>", "arguments": {...}}.`
      : '');

  const workSysPrompt = `You are Async Work Agent with real live tools. Execute multi-step research, web scraping, VM navigation, artifacts, and MCP calls cleanly.

Available tools:
1. web_search: {"tool": "web_search", "args": {"query": "search keywords"}}
2. web_scrape: {"tool": "web_scrape", "args": {"url": "https://..."}}
3. vm_open: {"tool": "vm_open", "args": {"url": "https://..."}} — navigates the user's live Browser/VM pane to a URL
4. create_artifact: {"tool": "create_artifact", "args": {"title": "...", "language": "markdown|code|html", "content": "..."}}
${mcpDesc ? `5. mcp_call: {"tool": "mcp_call", "args": {"name": "...", "arguments": {...}}}` : ''}
${mcpDesc}

Rules:
- When you need real-time facts, URLs, page contents, VM browsing, or an MCP tool, respond ONLY with a single JSON object {"tool": "...", "args": {...}}. Do not wrap extra commentary outside the JSON when calling a tool.
- After inspecting tool results (or if no tool is needed), write a clear, accurate Markdown final response citing real observed results.`;

  const history = messages.slice(-8).map(m => ({ role: m.role, content: typeof m.content === 'string' ? m.content : '' }));
  const userText = String(prompt || (history[history.length - 1]?.role === 'user' ? history[history.length - 1].content : '')).trim();
  const convo = [{ role: 'system', content: workSysPrompt }, ...history];
  if (!history.length || history[history.length - 1].role !== 'user') {
    convo.push({ role: 'user', content: userText || 'Analyze attached files.' });
  }

  if (Array.isArray(attachments) && attachments.length > 0) {
    const lastIdx = convo.map(m => m.role).lastIndexOf('user');
    if (lastIdx >= 0) {
      const baseText = convo[lastIdx].content || '';
      const parts = [{ type: 'text', text: baseText }];
      for (const att of attachments) {
        if (att.type?.startsWith('image/') && att.url) {
          parts.push({ type: 'image_url', image_url: { url: att.url } });
        } else if (att.text) {
          parts.push({ type: 'text', text: `\n\n[File: ${att.name}]\n${att.text}` });
        }
      }
      convo[lastIdx] = { role: 'user', content: parts };
    }
  }

  async function runModelStep(msgs) {
    if (!isCloudflareAiConfigured()) return null;
    for (const fbModel of fallbackChain) {
      try {
        const r = await fetch(cloudflareAiUrl(), {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${getCfApiToken()}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ model: fbModel, messages: msgs }),
          signal: AbortSignal.timeout(14000)
        });
        const d = await r.json().catch(() => null);
        const content = d?.choices?.[0]?.message?.content;
        if (content) return { model: d.model || fbModel, content };
      } catch {}
    }
    return null;
  }

  let finalModel = startModel;
  let finalContent = '';

  try {
    for (let stepIdx = 0; stepIdx < 4; stepIdx++) {
      const llm = await runModelStep(convo);
      if (!llm) break;
      finalModel = llm.model;

      const call = stepIdx < 3 ? extractToolCall(llm.content) : null;
      if (!call) {
        if (!extractToolCall(llm.content)) {
          finalContent = llm.content;
        }
        break;
      }

      const t0 = Date.now();
      let status = 'done';
      let outputStr = '';
      let title = call.tool;

      try {
        if (call.tool === 'web_search') {
          const q = String(call.args?.query || userText).trim();
          title = `Search: ${q}`;
          const hits = await searchDuckDuckGo(q, 6);
          for (const h of hits) {
            if (h.url && !sources.some(s => s.url === h.url)) {
              sources.push({ title: h.title, url: h.url, snippet: h.snippet });
            }
          }
          outputStr = JSON.stringify(hits, null, 2);
        } else if (call.tool === 'web_scrape') {
          const targetUrl = String(call.args?.url || '').trim();
          title = `Scrape: ${targetUrl}`;
          if (!isSafePublicUrl(targetUrl)) throw new Error('Blocked non-public URL');
          const sr = await fetch(targetUrl, {
            headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AsyncWorkBot/1.0)' },
            signal: AbortSignal.timeout(8000)
          });
          const html = await sr.text();
          const pageTitle = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || targetUrl).replace(/\s+/g, ' ').trim();
          const cleaned = html
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 5500);
          if (!sources.some(s => s.url === targetUrl)) {
            sources.push({ title: pageTitle, url: targetUrl, snippet: cleaned.slice(0, 180) });
          }
          outputStr = JSON.stringify({ status: sr.status, title: pageTitle, url: targetUrl, text: cleaned });
        } else if (call.tool === 'vm_open') {
          const targetUrl = String(call.args?.url || '').trim();
          title = `Open in Browser/VM: ${targetUrl}`;
          if (!isSafePublicUrl(targetUrl)) throw new Error('Blocked non-public URL');
          vmUrl = targetUrl;
          outputStr = JSON.stringify({ opened: targetUrl, status: 'navigated_in_work_pane' });
        } else if (call.tool === 'create_artifact') {
          const artTitle = String(call.args?.title || 'Artifact').trim();
          title = `Artifact: ${artTitle}`;
          artifacts.push({
            title: artTitle,
            language: String(call.args?.language || 'markdown'),
            content: String(call.args?.content || '')
          });
          outputStr = JSON.stringify({ saved: artTitle });
        } else if (call.tool === 'mcp_call') {
          const toolName = String(call.args?.name || '').trim();
          const toolArgs = call.args?.arguments || {};
          title = `MCP: ${toolName}`;
          if (!isSafePublicUrl(mcpServerUrl)) throw new Error('No MCP server URL connected');
          const resRpc = await callMcpEndpoint(mcpServerUrl, mcpAuthHeader, 'tools/call', { name: toolName, arguments: toolArgs }, mcpSessionId);
          if (resRpc.sessionId) mcpSessionId = resRpc.sessionId;
          outputStr = typeof resRpc.result === 'string' ? resRpc.result : JSON.stringify(resRpc.result, null, 2);
        } else {
          status = 'error';
          outputStr = `Unknown tool: ${call.tool}`;
        }
      } catch (toolErr) {
        status = 'error';
        outputStr = `Tool error: ${toolErr.message}`;
      }

      steps.push({
        id: `step_${steps.length + 1}`,
        tool: call.tool,
        title,
        status,
        durationMs: Date.now() - t0,
        input: call.args || {},
        output: outputStr.slice(0, 2400)
      });

      convo.push({ role: 'assistant', content: llm.content });
      convo.push({ role: 'user', content: `[Tool Result (${call.tool})]\n${outputStr.slice(0, 6000)}\n\nContinue with the next tool JSON or provide your final answer in Markdown.` });
    }

    if (!finalContent) {
      const wrapUp = await runModelStep([...convo, { role: 'user', content: 'Provide your finalized Markdown answer now based on all tool results above. Do NOT output JSON or call another tool.' }]);
      finalContent = wrapUp?.content || (sources.length ? `Gathered ${sources.length} sources:\n` + sources.map(s => `- [${s.title}](${s.url})`).join('\n') : 'Completed agent execution.');
    }

    recordAiUsage();
    aiTokenCount += Math.round(JSON.stringify(convo).length / 4);

    res.json({
      role: 'assistant',
      model: finalModel,
      modelLabel: friendlyModelName(finalModel),
      content: String(finalContent || '').replace(/<think>[\s\S]*?<\/think>/gi, m => thinkingLevel === 'off' ? '' : m).trim(),
      steps,
      sources,
      artifacts,
      vmUrl
    });
  } catch (err) {
    res.status(500).json({ error: err.message, steps, sources, artifacts, vmUrl });
  }
});

// ==================== USER DATABASE & AUTHENTICATION ====================
const USERS_FILE = path.join(__dirname, 'data', 'users.json');
const TMP_USERS_FILE = path.join(os.tmpdir(), 'midnight_users_db.json');
const AUTH_HMAC_SECRET = process.env.MIDNIGHT_AUTH_SECRET || 'midnight-v4-stateless-hmac-key-9f8e7d6c5b4a';
const authSessions = new Map();

let memoryUsersCache = null;
let cloudDbBlobUrl = process.env.MIDNIGHT_CLOUD_DB_URL || 'https://jsonblob.com/api/jsonBlob/1344816005118197760';
let lastCloudSyncTime = 0;

function loadUsersDb() {
  const mergedMap = new Map();

  // 1. Load bundled data/users.json
  try {
    if (fs.existsSync(USERS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
      if (Array.isArray(parsed.users)) {
        for (const u of parsed.users) {
          if (u && u.username) mergedMap.set(u.username.toLowerCase(), u);
        }
      }
    }
  } catch (err) {}

  // 2. Load writable /tmp/midnight_users_db.json (persists across warm serverless invocations)
  try {
    if (fs.existsSync(TMP_USERS_FILE)) {
      const parsedTmp = JSON.parse(fs.readFileSync(TMP_USERS_FILE, 'utf8'));
      if (Array.isArray(parsedTmp.users)) {
        for (const u of parsedTmp.users) {
          if (u && u.username) mergedMap.set(u.username.toLowerCase(), u);
        }
      }
    }
  } catch (err) {}

  return Array.from(mergedMap.values());
}

function getUsersList() {
  if (!memoryUsersCache) {
    memoryUsersCache = loadUsersDb();
  }
  return memoryUsersCache;
}

function mergeUsersIntoCache(incomingList) {
  if (!Array.isArray(incomingList)) return getUsersList();
  const current = getUsersList();
  const map = new Map();
  for (const u of current) {
    if (u && u.username) map.set(u.username.toLowerCase(), u);
  }
  for (const u of incomingList) {
    if (u && u.username) {
      const key = u.username.toLowerCase();
      const existing = map.get(key);
      if (!existing || (u.updatedAt || 0) >= (existing.updatedAt || 0)) {
        map.set(key, u);
      }
    }
  }
  memoryUsersCache = Array.from(map.values());
  return memoryUsersCache;
}

async function syncFromCloudDb(force = false) {
  const now = Date.now();
  if (!force && now - lastCloudSyncTime < 15000 && memoryUsersCache && memoryUsersCache.length > 0) {
    return getUsersList();
  }
  lastCloudSyncTime = now;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2800);
    const res = await fetch(cloudDbBlobUrl, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      signal: controller.signal
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.users)) {
        mergeUsersIntoCache(data.users);
      }
    }
  } catch (e) {}
  return getUsersList();
}

function saveUsersDb(users) {
  memoryUsersCache = users;
  const payload = JSON.stringify({ users, updatedAt: Date.now() }, null, 2);
  try {
    fs.writeFileSync(TMP_USERS_FILE, payload, 'utf8');
  } catch (err) {}
  try {
    fs.writeFileSync(USERS_FILE, payload, 'utf8');
  } catch (err) {}

  // Asynchronous non-blocking push to remote cloud store
  (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const putRes = await fetch(cloudDbBlobUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: payload,
        signal: controller.signal
      });
      clearTimeout(timer);
      if (putRes.status === 404) {
        const postRes = await fetch('https://jsonblob.com/api/jsonBlob', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: payload
        });
        const loc = postRes.headers.get('location') || postRes.headers.get('x-jsonblob');
        if (loc) {
          cloudDbBlobUrl = loc.startsWith('http') ? loc : `https://jsonblob.com/api/jsonBlob/${loc}`;
        }
      }
    } catch (e) {}
  })();
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), String(salt), 64).toString('hex');
}

// Stateless HMAC-signed token so serverless cold starts NEVER invalidate active user sessions
function createStatelessAuthToken(user) {
  const tokenPayload = {
    u: user.username,
    id: user.id,
    e: user.email || '',
    r: user.role || 'member',
    s: user.salt || '',
    h: user.passwordHash || '',
    p: {
      dn: user.data?.profile?.displayName || user.displayName || user.username,
      av: (user.data?.profile?.avatar || user.avatar || '').startsWith('data:') ? '' : (user.data?.profile?.avatar || user.avatar || ''),
      bc: user.data?.profile?.bannerColor || user.bannerColor || '#2563eb',
      bio: (user.data?.profile?.bio || user.bio || '').slice(0, 120)
    },
    t: Date.now()
  };
  const b64 = Buffer.from(JSON.stringify(tokenPayload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_HMAC_SECRET).update(b64).digest('base64url');
  const fullToken = `mn_${b64}.${sig}`;
  authSessions.set(fullToken, user.username);
  return fullToken;
}

function verifyStatelessAuthToken(token) {
  if (!token || typeof token !== 'string') return null;
  if (authSessions.has(token)) {
    const uname = authSessions.get(token);
    const list = getUsersList();
    const found = list.find(u => u.username.toLowerCase() === String(uname).toLowerCase());
    if (found) return found;
  }
  if (!token.startsWith('mn_') && token.includes('.')) {
    try {
      const [b64, sig] = token.split('.');
      const chatSec = process.env.ASYNC_CHAT_SECRET || process.env.MIDNIGHT_AUTH_SECRET || 'async-chat-hmac-secret-2026';
      const expected = crypto.createHmac('sha256', chatSec).update(b64).digest('base64url');
      if (sig === expected) {
        const decoded = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
        const uname = decoded?.username || decoded?.u;
        if (uname) {
          const users = getUsersList();
          let user = users.find(u => u.username.toLowerCase() === String(uname).toLowerCase());
          if (!user) {
            user = {
              id: decoded.id || `usr_${Date.now()}`,
              username: uname,
              email: decoded.email || '',
              role: decoded.role || 'member',
              verified: true,
              createdAt: Date.now(),
              updatedAt: Date.now(),
              data: { profile: { displayName: uname, avatar: '', bannerColor: '#2563eb', bio: '' } }
            };
            users.push(user);
            saveUsersDb(users);
          }
          return user;
        }
      }
    } catch {}
  }
  if (!token.startsWith('mn_') || !token.includes('.')) return null;
  try {
    const raw = token.slice(3);
    const dotIdx = raw.lastIndexOf('.');
    if (dotIdx === -1) return null;
    const b64 = raw.slice(0, dotIdx);
    const sig = raw.slice(dotIdx + 1);
    const expectedSig = crypto.createHmac('sha256', AUTH_HMAC_SECRET).update(b64).digest('base64url');
    if (sig !== expectedSig) return null;

    const decoded = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    if (!decoded || !decoded.u) return null;

    const users = getUsersList();
    let user = users.find(u => u.username.toLowerCase() === String(decoded.u).toLowerCase());
    if (!user) {
      // Auto-hydrate user record into serverless instance memory from verified signed token
      const defaultAvatar = decoded.p?.av || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(decoded.u)}`;
      user = {
        id: decoded.id || `usr_${Date.now()}`,
        username: decoded.u,
        email: decoded.e || '',
        role: decoded.r || 'member',
        verified: true,
        salt: decoded.s || '',
        passwordHash: decoded.h || '',
        createdAt: decoded.t || Date.now(),
        updatedAt: Date.now(),
        data: {
          profile: {
            displayName: decoded.p?.dn || decoded.u,
            avatar: defaultAvatar,
            bannerColor: decoded.p?.bc || '#2563eb',
            bio: decoded.p?.bio || 'Midnight member',
            customStatus: '',
            role: decoded.r || 'member',
            verified: true
          },
          music: { likedTracks: [], recentTracks: [], favoriteArtists: [], playlists: [] },
          games: { favorites: [], recentlyPlayed: [], playCount: {} },
          movies: { watchlist: [], recentlyWatched: [] },
          bookmarks: [],
          favorites: [],
          settings: { theme: 'midnight', bg: 'aurora', proxyEngine: 'ultraviolet', searchEngine: 'https://duckduckgo.com/?q=' },
          customTabs: []
        }
      };
      users.push(user);
      saveUsersDb(users);
    }
    authSessions.set(token, user.username);
    return user;
  } catch (e) {
    return null;
  }
}

function appendSystemChatLog(channel, embedData) {
  if (!chatData.messages) chatData.messages = {};
  if (!chatData.messages[channel]) chatData.messages[channel] = [];
  const msg = {
    id: `sys-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    user: embedData.botName || 'Midnight Security',
    displayName: embedData.botName || 'Midnight Security',
    avatar: embedData.botAvatar || 'https://api.dicebear.com/7.x/bottts/svg?seed=MidnightBot',
    role: 'bot',
    isBot: true,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    timestamp: Date.now(),
    text: embedData.text || '',
    embed: embedData.embed || null,
    reactions: {}
  };
  chatData.messages[channel].push(msg);
  if (chatData.messages[channel].length > 250) {
    chatData.messages[channel] = chatData.messages[channel].slice(-250);
  }
  try {
    fs.writeFileSync(path.join(__dirname, 'data', 'chat.json'), JSON.stringify(chatData, null, 2), 'utf8');
  } catch (e) {}
  return msg;
}

function sanitizePublicUser(u) {
  const d = u.data || {};
  const prof = d.profile || u.profile || {};
  const profileObj = {
    displayName: prof.displayName || u.displayName || u.username,
    avatar: prof.avatar || u.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(u.username)}`,
    bannerColor: prof.bannerColor || u.bannerColor || '#2563eb',
    bio: prof.bio || u.bio || 'Midnight Community Member',
    customStatus: prof.customStatus || u.customStatus || '',
    role: u.role || prof.role || 'member',
    verified: u.verified !== false && prof.verified !== false
  };
  return {
    id: u.id,
    username: u.username,
    displayName: profileObj.displayName,
    email: u.email || '',
    role: profileObj.role,
    verified: profileObj.verified,
    avatar: profileObj.avatar,
    bannerColor: profileObj.bannerColor,
    bio: profileObj.bio,
    customStatus: profileObj.customStatus,
    profile: profileObj,
    music: d.music || u.music || { likedTracks: [], recentTracks: [], favoriteArtists: [], playlists: [] },
    games: d.games || u.games || { favorites: [], recentlyPlayed: [] },
    movies: d.movies || u.movies || { watchlist: [], recentlyWatched: [] },
    settings: d.settings || u.settings || {},
    createdAt: u.createdAt || Date.now(),
    data: d
  };
}

function sanitizeProfileData(u) {
  return sanitizePublicUser(u || { username: 'guest' });
}

function readUsersDb() {
  const list = getUsersList();
  const map = {};
  for (const u of list) {
    if (u && u.username) {
      map[u.username.toLowerCase()] = u;
    }
  }
  return { users: map };
}

function writeUsersDb(dbObj) {
  if (!dbObj || !dbObj.users) return;
  const nextList = Object.values(dbObj.users);
  saveUsersDb(nextList);
}

function pushServerSystemEvent(channel, botName, role, text, extra = {}) {
  return appendSystemChatLog(channel, {
    botName: botName || 'Midnight Bot',
    botAvatar: extra.avatar || 'https://api.dicebear.com/7.x/bottts/svg?seed=MidnightBot',
    text,
    embed: extra.embed || null
  });
}

function buildNewUserRecord({ cleanUser, cleanEmail = '', password, displayName = '', bio = '', avatar = '', bannerColor = '#1d4ed8', clientVault = null }) {
  const isOwner = cleanUser.toLowerCase() === 'ktxoj' || cleanUser.toLowerCase() === 'ktxojdev' || (process.env.MIDNIGHT_OWNER && cleanUser.toLowerCase() === process.env.MIDNIGHT_OWNER.toLowerCase());
  const assignedRole = isOwner ? 'owner' : 'member';

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);
  const defaultAvatar = avatar || clientVault?.avatar || clientVault?.profile?.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(cleanUser)}`;
  const vaultData = clientVault?.data || {};

  return {
    id: clientVault?.id || `usr_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    username: cleanUser,
    email: cleanEmail || clientVault?.email || '',
    role: assignedRole,
    verified: true,
    passwordHash,
    salt,
    createdAt: clientVault?.createdAt || Date.now(),
    updatedAt: Date.now(),
    data: {
      profile: {
        displayName: (displayName || clientVault?.displayName || clientVault?.profile?.displayName || cleanUser).trim(),
        avatar: defaultAvatar,
        bannerColor: bannerColor || clientVault?.bannerColor || clientVault?.profile?.bannerColor || '#1d4ed8',
        bio: (bio || clientVault?.bio || clientVault?.profile?.bio || 'Midnight member').trim(),
        customStatus: clientVault?.customStatus || clientVault?.profile?.customStatus || '',
        role: assignedRole,
        verified: true
      },
      music: vaultData.music || clientVault?.music || {
        likedTracks: [],
        recentTracks: [],
        favoriteArtists: [],
        playlists: []
      },
      games: vaultData.games || clientVault?.games || {
        favorites: [],
        recentlyPlayed: [],
        playCount: {}
      },
      movies: vaultData.movies || clientVault?.movies || {
        watchlist: [],
        recentlyWatched: []
      },
      bookmarks: vaultData.bookmarks || [],
      favorites: vaultData.favorites || [],
      settings: vaultData.settings || clientVault?.settings || {
        theme: 'midnight',
        bg: 'aurora',
        proxyEngine: 'ultraviolet',
        searchEngine: 'https://duckduckgo.com/?q='
      },
      customTabs: vaultData.customTabs || []
    }
  };
}

function extractBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  return authHeader.replace(/^Bearer\s+/i, '').trim();
}

const OAUTH_PROVIDERS = {
  google: {
    name: 'Google',
    clientIdEnv: 'GOOGLE_CLIENT_ID',
    clientSecretEnv: 'GOOGLE_CLIENT_SECRET',
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userUrl: 'https://www.googleapis.com/oauth2/v3/userinfo',
    scope: 'openid email profile',
    extraAuthParams: { prompt: 'select_account' }
  },
  microsoft: {
    name: 'Microsoft',
    clientIdEnv: 'MICROSOFT_CLIENT_ID',
    clientSecretEnv: 'MICROSOFT_CLIENT_SECRET',
    authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    userUrl: 'https://graph.microsoft.com/oidc/userinfo',
    scope: 'openid email profile User.Read',
    extraAuthParams: { prompt: 'select_account' }
  },
  github: {
    name: 'GitHub',
    clientIdEnv: 'GITHUB_CLIENT_ID',
    clientSecretEnv: 'GITHUB_CLIENT_SECRET',
    authUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    userUrl: 'https://api.github.com/user',
    scope: 'read:user user:email'
  },
  discord: {
    name: 'Discord',
    clientIdEnv: 'DISCORD_CLIENT_ID',
    clientSecretEnv: 'DISCORD_CLIENT_SECRET',
    authUrl: 'https://discord.com/api/oauth2/authorize',
    tokenUrl: 'https://discord.com/api/oauth2/token',
    userUrl: 'https://discord.com/api/users/@me',
    scope: 'identify email'
  }
};

function getOAuthStateSecret() {
  return process.env.MIDNIGHT_AUTH_SECRET || 'async-default-session-secret';
}

function signOAuthState(payload) {
  const data = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 600000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', getOAuthStateSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyOAuthState(raw) {
  if (!raw || typeof raw !== 'string' || !raw.includes('.')) return null;
  const [data, sig] = raw.split('.');
  if (!data || !sig) return null;
  const expected = crypto.createHmac('sha256', getOAuthStateSecret()).update(data).digest('base64url');
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function resolveSafeReturnOrigin(rawOrigin, req) {
  const fallback = 'https://asyncubg.vercel.app';
  const candidate = String(rawOrigin || '').trim();
  const hostFromReq = req ? `${req.headers['x-forwarded-proto'] || req.protocol || 'https'}://${req.headers.host || ''}` : '';
  const target = candidate || (hostFromReq.startsWith('http://localhost') || hostFromReq.startsWith('https://') ? hostFromReq : fallback);
  try {
    const u = new URL(target);
    const h = u.hostname.toLowerCase();
    if (
      (u.protocol === 'http:' && (h === 'localhost' || h === '127.0.0.1')) ||
      (u.protocol === 'https:' && (
        h === 'asyncubg.vercel.app' ||
        h.endsWith('.vercel.app') ||
        h.endsWith('.math-club-quiz.workers.dev') ||
        h.endsWith('.netlify.app')
      ))
    ) {
      return `${u.protocol}//${u.host}`;
    }
  } catch {}
  return fallback;
}

function getOAuthCallbackBase(req) {
  if (process.env.OAUTH_BASE_URL) return String(process.env.OAUTH_BASE_URL).replace(/\/+$/, '');
  const host = String(req.headers.host || '').toLowerCase();
  if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) {
    return `${req.headers['x-forwarded-proto'] || req.protocol || 'http'}://${req.headers.host}`;
  }
  return 'https://asyncubg.vercel.app';
}

function getAuth0Config() {
  const domainRaw = String(process.env.AUTH0_DOMAIN || '').trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  const clientId = String(process.env.AUTH0_CLIENT_ID || '').trim();
  const clientSecret = String(process.env.AUTH0_CLIENT_SECRET || '').trim();
  if (!domainRaw || !clientId || !clientSecret) return null;
  return { domain: domainRaw, clientId, clientSecret };
}

function getAuth0ConnectionName(providerId) {
  if (providerId === 'google') return 'google-oauth2';
  if (providerId === 'microsoft') return 'windowslive';
  if (providerId === 'github') return 'github';
  if (providerId === 'discord') return 'discord';
  return '';
}

function resolveOAuthRuntime(providerId, preferredVia = '') {
  const cfg = OAUTH_PROVIDERS[providerId];
  if (!cfg) return null;

  const directId = String(process.env[cfg.clientIdEnv] || '').trim();
  const directSecret = String(process.env[cfg.clientSecretEnv] || '').trim();
  const hasDirect = Boolean(directId && directSecret);

  const a0 = getAuth0Config();
  const conn = getAuth0ConnectionName(providerId);
  const hasAuth0 = Boolean(a0 && conn);

  if (preferredVia !== 'auth0' && hasDirect) {
    return {
      via: 'direct',
      clientId: directId,
      clientSecret: directSecret,
      authUrl: cfg.authUrl,
      tokenUrl: cfg.tokenUrl,
      userUrl: cfg.userUrl,
      scope: cfg.scope,
      extraAuthParams: cfg.extraAuthParams || {}
    };
  }

  if (preferredVia !== 'direct' && hasAuth0) {
    return {
      via: 'auth0',
      clientId: a0.clientId,
      clientSecret: a0.clientSecret,
      authUrl: `https://${a0.domain}/authorize`,
      tokenUrl: `https://${a0.domain}/oauth/token`,
      userUrl: `https://${a0.domain}/userinfo`,
      scope: 'openid profile email',
      extraAuthParams: { connection: conn, prompt: 'login' }
    };
  }

  return null;
}

app.get('/api/auth/providers', async (req, res) => {
  const googleOAuth = Boolean(resolveOAuthRuntime('google'));
  res.json({
    providers: {
      google: googleOAuth || Boolean(String(process.env.GOOGLE_CLIENT_ID || '').trim()),
      googleOAuth,
      microsoft: Boolean(resolveOAuthRuntime('microsoft')),
      github: Boolean(resolveOAuthRuntime('github')),
      discord: Boolean(resolveOAuthRuntime('discord'))
    },
    auth0: Boolean(getAuth0Config()),
    googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    callbackBase: getOAuthCallbackBase(req),
    db: pgDb.isDbConfigured() ? 'postgres' : 'local'
  });
});

// ==================== MONETIZATION: FREE-TIER ADS CONFIG & STRIPE AUTO-UNLOCK WEBHOOK ====================
app.get('/api/config/ads', (req, res) => {
  const disabled = process.env.ADS_DISABLED === '1';
  const nativeScriptUrl = disabled ? '' : String(process.env.AD_NATIVE_SCRIPT_URL || 'https://bauval.org/21/9b555d226db1401925dd3c8dd4f044d6').trim();
  const nativeContainerId = disabled ? '' : String(process.env.AD_NATIVE_CONTAINER_ID || 'container-9b555d226db1401925dd3c8dd4f044d6').trim();
  const socialBarScriptUrl = disabled ? '' : String(process.env.AD_SOCIAL_BAR_SCRIPT_URL || 'https://bauval.org/14/e4fc60175caa4b4ad29a9d289311f31b').trim();
  const banner728Key = disabled ? '' : String(process.env.AD_BANNER_728_KEY || '').trim();
  const banner728Host = disabled ? '' : String(process.env.AD_BANNER_728_HOST || 'www.highperformanceformat.com').trim();
  const boostLinkUrl = disabled ? '' : String(process.env.AD_DIRECT_LINK_URL || '').trim();
  const scriptUrl = disabled ? '' : String(process.env.AD_BANNER_SCRIPT_URL || '').trim();
  const iframeUrl = disabled ? '' : String(process.env.AD_BANNER_IFRAME_URL || '').trim();
  const sponsorText = disabled ? '' : String(process.env.AD_SPONSOR_TEXT || '').trim();
  res.json({
    enabled: Boolean(!disabled && (nativeScriptUrl || socialBarScriptUrl || banner728Key || boostLinkUrl || scriptUrl || iframeUrl || sponsorText)),
    nativeScriptUrl,
    nativeContainerId,
    socialBarScriptUrl,
    banner728Key,
    banner728Host,
    boostLinkUrl,
    scriptUrl,
    iframeUrl,
    sponsorText
  });
});

function verifyStripeSignature(rawBody, sigHeader, secret) {
  if (!rawBody || !sigHeader || !secret) return false;
  const parts = {};
  String(sigHeader).split(',').forEach(kv => {
    const idx = kv.indexOf('=');
    if (idx > 0) {
      const k = kv.slice(0, idx).trim();
      const v = kv.slice(idx + 1).trim();
      if (!parts[k]) parts[k] = [];
      parts[k].push(v);
    }
  });
  const ts = parts.t?.[0];
  const sigs = parts.v1 || [];
  if (!ts || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 600) return false;
  const payload = `${ts}.${rawBody.toString('utf8')}`;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return sigs.some(s => {
    try {
      const a = Buffer.from(s, 'hex');
      const b = Buffer.from(expected, 'hex');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    } catch {
      return false;
    }
  });
}

app.post('/api/stripe/webhook', async (req, res) => {
  try {
    const secret = String(process.env.STRIPE_WEBHOOK_SECRET || '').trim();
    const sig = req.headers['stripe-signature'];
    if (!secret || !verifyStripeSignature(req.rawBody, sig, secret)) {
      return res.status(400).json({ error: 'Invalid or missing Stripe webhook signature.' });
    }
    const event = req.body || {};
    const type = String(event.type || '');
    const obj = event.data?.object || {};

    if (type === 'checkout.session.completed') {
      const email = obj.customer_details?.email || obj.customer_email || '';
      const paid = obj.payment_status === 'paid' || obj.mode === 'subscription';
      if (email && paid) {
        await pgDb.setUserPlanByEmail(email, 'plus');
      }
    } else if (type === 'customer.subscription.deleted' || type === 'customer.subscription.paused') {
      const email = obj.customer_email || obj.metadata?.email || '';
      if (email) {
        await pgDb.setUserPlanByEmail(email, 'free');
      }
    }
    return res.json({ received: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get('/api/providers', (req, res) => {
  res.json({
    movies: [
      { id: 'tako', name: 'Tako', default: true, role: 'main', origin: 'tako.lyra.zip' },
      { id: 'vidy', name: 'Vidy', role: 'secondary' },
      { id: 'cinesrc', name: 'CineSrc', role: 'secondary' },
      { id: 'vidlink', name: 'VidLink', role: 'secondary' },
      { id: 'vidsrc', name: 'VidSrc', role: 'secondary' },
      { id: 'vidsrcxyz', name: 'VidSrc.xyz', role: 'secondary' },
      { id: 'autoembed', name: 'AutoEmbed', role: 'secondary' },
      { id: '2embed', name: '2Embed', role: 'secondary' },
      { id: 'multiembed', name: 'MultiEmbed', role: 'secondary' }
    ],
    tako: Boolean(community.getRuntimeKey('TAKO_KEY')),
    tmdb: tmdbConfigured,
    db: pgDb.isDbConfigured() ? 'postgres' : 'local'
  });
});

async function handleAuthSignup(req, res) {
  try {
    const {
      username,
      password,
      email = '',
      displayName = '',
      bio = '',
      avatar = '',
      banner = '',
      bannerColor = '',
      clientVault = null
    } = req.body || {};

    const cleanUser = String(username || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const rawPass = String(password || '');

    if (!cleanUser || !rawPass) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }
    if (cleanUser.length < 3 || cleanUser.length > 24 || !/^[a-zA-Z0-9_.-]+$/.test(cleanUser)) {
      return res.status(400).json({ error: 'Username must be 3-24 characters (letters, numbers, _, ., -).' });
    }
    if (rawPass.length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters.' });
    }

    if (pgDb.isDbConfigured()) {
      const byName = await pgDb.findUserByLogin(cleanUser);
      if (byName) {
        return res.status(409).json({ error: 'Username is already taken.' });
      }
      if (cleanEmail) {
        const byEmail = await pgDb.findUserByLogin(cleanEmail);
        if (byEmail) {
          return res.status(409).json({ error: 'Email is already registered.' });
        }
      }

      const initialData = (clientVault && typeof clientVault === 'object') ? clientVault : {};
      const user = await pgDb.createUser({
        username: cleanUser,
        email: cleanEmail,
        password: rawPass,
        displayName: (displayName || cleanUser).trim(),
        bio: String(bio || '').trim(),
        avatarUrl: String(avatar || '').trim(),
        banner: String(banner || bannerColor || '').trim(),
        profile: {},
        data: initialData
      });
      const withIds = await pgDb.attachIdentities(user);
      const token = await pgDb.createSession(user.id, 30);
      return res.json({ success: true, token, user: withIds });
    }

    await syncFromCloudDb(false);
    const users = getUsersList();
    if (users.some(u => u.username.toLowerCase() === cleanUser.toLowerCase())) {
      return res.status(409).json({ error: 'Username is already taken.' });
    }
    const newUser = buildNewUserRecord({ cleanUser, cleanEmail, password: rawPass, displayName, bio, avatar, bannerColor, clientVault });
    users.push(newUser);
    saveUsersDb(users);
    const token = createStatelessAuthToken(newUser);
    return res.json({ success: true, token, user: sanitizePublicUser(newUser) });
  } catch (err) {
    console.error('[auth/signup]', err.message);
    return res.status(500).json({ error: err.message || 'Sign up failed.' });
  }
}

async function handleAuthSignin(req, res) {
  try {
    const { username, email, password, clientVault = null } = req.body || {};
    const login = String(username || email || '').trim();
    const rawPass = String(password || '');
    if (!login || !rawPass) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    if (pgDb.isDbConfigured()) {
      const row = await pgDb.findUserByLogin(login);
      if (!row || !pgDb.verifyPassword(rawPass, row.password_salt, row.password_hash)) {
        return res.status(401).json({ error: 'Invalid username or password.' });
      }
      let formatted = pgDb.formatDbUser(row);
      if (clientVault && typeof clientVault === 'object' && Object.keys(clientVault).length) {
        formatted = await pgDb.updateUserData(row.id, clientVault) || formatted;
      }
      formatted = await pgDb.attachIdentities(formatted);
      const token = await pgDb.createSession(row.id, 30);
      return res.json({ success: true, token, user: formatted });
    }

    await syncFromCloudDb(false);
    const users = getUsersList();
    const user = users.find(u => u.username.toLowerCase() === login.toLowerCase() || (u.email && u.email.toLowerCase() === login.toLowerCase()));
    if (!user || !user.salt || !user.passwordHash || hashPassword(rawPass, user.salt) !== user.passwordHash) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }
    const token = createStatelessAuthToken(user);
    return res.json({ success: true, token, user: sanitizePublicUser(user) });
  } catch (err) {
    console.error('[auth/signin]', err.message);
    return res.status(500).json({ error: err.message || 'Sign in failed.' });
  }
}

async function handleAuthMe(req, res) {
  try {
    const token = extractBearerToken(req);
    if (!token) return res.status(401).json({ authenticated: false, error: 'Unauthorized' });

    if (pgDb.isDbConfigured()) {
      const user = await pgDb.findSessionUser(token);
      if (!user) return res.status(401).json({ authenticated: false, error: 'Session expired' });
      return res.json({ authenticated: true, user });
    }

    let user = verifyStatelessAuthToken(token);
    if (!user) {
      await syncFromCloudDb(false);
      user = verifyStatelessAuthToken(token);
    }
    if (!user) return res.status(401).json({ authenticated: false, error: 'Session expired' });
    return res.json({ authenticated: true, user: sanitizePublicUser(user) });
  } catch (err) {
    return res.status(500).json({ authenticated: false, error: err.message });
  }
}

app.post('/api/auth/signup', handleAuthSignup);
app.post('/api/async-chat/auth/register', handleAuthSignup);
app.post('/api/auth/signin', handleAuthSignin);
app.post('/api/async-chat/auth/login', handleAuthSignin);
app.get('/api/auth/me', handleAuthMe);
app.get('/api/async-chat/auth/me', handleAuthMe);

app.post('/api/auth/sync', async (req, res) => {
  try {
    const token = extractBearerToken(req);
    if (!token) return res.status(401).json({ error: 'Unauthorized' });

    if (pgDb.isDbConfigured()) {
      const user = await pgDb.findSessionUser(token);
      if (!user) return res.status(401).json({ error: 'Session expired' });
      const incoming = req.body?.data || req.body || {};
      const updated = await pgDb.updateUserData(user.id, incoming);
      return res.json({ success: true, user: updated, data: updated.data });
    }

    const tokenUser = verifyStatelessAuthToken(token);
    if (!tokenUser) return res.status(401).json({ error: 'Unauthorized' });
    const users = getUsersList();
    const userIndex = users.findIndex(u => u.username.toLowerCase() === String(tokenUser.username).toLowerCase());
    if (userIndex === -1) return res.status(404).json({ error: 'Account not found' });
    const incoming = req.body?.data || req.body || {};
    users[userIndex].data = { ...(users[userIndex].data || {}), ...incoming };
    users[userIndex].updatedAt = Date.now();
    saveUsersDb(users);
    return res.json({ success: true, user: sanitizePublicUser(users[userIndex]), data: users[userIndex].data });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/profile', async (req, res) => {
  try {
    const token = extractBearerToken(req);
    if (!token) return res.status(401).json({ error: 'Sign in required' });
    const body = req.body || {};

    if (pgDb.isDbConfigured()) {
      const user = await pgDb.findSessionUser(token);
      if (!user) return res.status(401).json({ error: 'Session expired' });
      const updated = await pgDb.updateUserProfile(user.id, {
        display_name: body.display_name !== undefined ? body.display_name : body.displayName,
        bio: body.bio,
        pronouns: body.pronouns !== undefined ? body.pronouns : body.profile?.pronouns,
        avatar_url: body.avatar_url !== undefined ? body.avatar_url : body.avatar,
        banner: body.banner !== undefined ? body.banner : (body.bannerColor !== undefined ? body.bannerColor : body.profile?.banner),
        profile: body.profile
      });
      return res.json({ success: true, user: updated });
    }

    const tokenUser = verifyStatelessAuthToken(token);
    if (!tokenUser) return res.status(401).json({ error: 'Sign in required' });
    const users = getUsersList();
    const idx = users.findIndex(u => u.username.toLowerCase() === String(tokenUser.username).toLowerCase());
    if (idx === -1) return res.status(404).json({ error: 'Account not found' });
    if (!users[idx].data) users[idx].data = {};
    if (!users[idx].data.profile) users[idx].data.profile = {};
    const dn = body.display_name !== undefined ? body.display_name : body.displayName;
    if (dn !== undefined) users[idx].data.profile.displayName = String(dn).trim().slice(0, 32);
    const av = body.avatar_url !== undefined ? body.avatar_url : body.avatar;
    if (av !== undefined) users[idx].data.profile.avatar = String(av).trim();
    if (body.bio !== undefined) users[idx].data.profile.bio = String(body.bio).trim().slice(0, 350);
    users[idx].updatedAt = Date.now();
    saveUsersDb(users);
    return res.json({ success: true, user: sanitizePublicUser(users[idx]) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/signout', async (req, res) => {
  try {
    const token = extractBearerToken(req);
    if (token && pgDb.isDbConfigured()) {
      await pgDb.deleteSession(token);
    } else if (token) {
      authSessions.delete(token);
    }
    res.json({ success: true });
  } catch {
    res.json({ success: true });
  }
});

// ==================== MULTI-PROVIDER OAUTH2 & ACCOUNT LINKING ====================
app.post('/api/auth/google', async (req, res) => {
  try {
    const idToken = String(req.body?.idToken || '').trim();
    if (!idToken) return res.status(400).json({ error: 'Missing Google ID token.' });
    const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
    const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`, {
      signal: AbortSignal.timeout(8000)
    });
    const info = await verifyRes.json().catch(() => null);
    if (!verifyRes.ok || !info || !info.sub) {
      return res.status(401).json({ error: 'Invalid Google credential.' });
    }
    if (clientId && info.aud !== clientId) {
      return res.status(401).json({ error: 'Google token audience mismatch.' });
    }
    if (!pgDb.isDbConfigured()) {
      return res.status(503).json({ error: 'Database is not configured for Google sign-in.' });
    }

    const sessionToken = extractBearerToken(req);
    if (sessionToken) {
      const current = await pgDb.findSessionUser(sessionToken);
      if (!current) return res.status(401).json({ error: 'Session expired' });
      const linked = await pgDb.linkOAuthIdentity({
        userId: current.id,
        provider: 'google',
        providerUserId: info.sub,
        email: info.email || '',
        username: info.email || info.name || '',
        avatar: info.picture || ''
      });
      return res.json({ ok: true, linked: true, user: linked });
    }

    const user = await pgDb.findOrCreateOAuthUser({
      provider: 'google',
      providerUserId: info.sub,
      email: info.email || '',
      name: info.name || info.given_name || 'Async User',
      username: info.email || info.name || '',
      avatar: info.picture || ''
    });
    const token = await pgDb.createSession(user.id, 30);
    return res.json({ ok: true, token, user });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

app.get('/api/auth/oauth/:provider/start', async (req, res) => {
  const providerId = String(req.params.provider || '').toLowerCase();
  const cfg = OAUTH_PROVIDERS[providerId];
  const returnOrigin = resolveSafeReturnOrigin(req.query.origin, req);
  if (!cfg) {
    return res.redirect(`${returnOrigin}/app?oauth_error=${encodeURIComponent('Unsupported login provider.')}`);
  }
  const runtime = resolveOAuthRuntime(providerId);
  if (!runtime) {
    const hint = (providerId === 'google' || providerId === 'microsoft')
      ? `${cfg.name} Sign-In requires ${cfg.clientIdEnv} & ${cfg.clientSecretEnv} (or Auth0: AUTH0_DOMAIN, AUTH0_CLIENT_ID & AUTH0_CLIENT_SECRET) in Vercel env`
      : `${cfg.name} Sign-In requires ${cfg.clientIdEnv} & ${cfg.clientSecretEnv} in Vercel env`;
    return res.redirect(`${returnOrigin}/app?oauth_error=${encodeURIComponent(hint)}`);
  }
  if (!pgDb.isDbConfigured()) {
    return res.redirect(`${returnOrigin}/app?oauth_error=${encodeURIComponent('Database is required for OAuth sign-in.')}`);
  }

  let mode = req.query.mode === 'link' ? 'link' : 'signin';
  let linkUserId = '';
  if (mode === 'link') {
    const token = String(req.query.token || extractBearerToken(req) || '').trim();
    const current = token ? await pgDb.findSessionUser(token) : null;
    if (!current) {
      return res.redirect(`${returnOrigin}/app?oauth_error=${encodeURIComponent('Sign in to Async first before linking an account.')}`);
    }
    linkUserId = current.id;
  }

  const callbackBase = getOAuthCallbackBase(req);
  const redirectUri = `${callbackBase}/api/auth/oauth/${providerId}/callback`;
  const state = signOAuthState({ provider: providerId, via: runtime.via, mode, linkUserId, returnOrigin });

  const params = new URLSearchParams({
    client_id: runtime.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: runtime.scope,
    state,
    ...(runtime.extraAuthParams || {})
  });
  return res.redirect(`${runtime.authUrl}?${params.toString()}`);
});

async function fetchOAuthProfile(providerId, accessToken, runtime) {
  const cfg = OAUTH_PROVIDERS[providerId];
  const commonHeaders = {
    Authorization: `Bearer ${accessToken}`,
    Accept: 'application/json',
    'User-Agent': 'Async-App/1.0'
  };

  if (runtime?.via === 'auth0') {
    const uRes = await fetch(runtime.userUrl, { headers: commonHeaders, signal: AbortSignal.timeout(8000) });
    const u = await uRes.json().catch(() => null);
    if (!uRes.ok || !u?.sub) throw new Error(`Failed to load ${cfg.name} profile via Auth0.`);
    return {
      providerUserId: String(u.sub),
      email: u.email || '',
      name: u.name || u.nickname || u.given_name || `${cfg.name} User`,
      username: u.nickname || u.preferred_username || u.email || u.name || '',
      avatar: u.picture || ''
    };
  }

  if (providerId === 'github') {
    const uRes = await fetch(cfg.userUrl, { headers: commonHeaders, signal: AbortSignal.timeout(8000) });
    const u = await uRes.json().catch(() => null);
    if (!uRes.ok || !u?.id) throw new Error('Failed to load GitHub profile.');
    let email = u.email || '';
    if (!email) {
      try {
        const eRes = await fetch('https://api.github.com/user/emails', { headers: commonHeaders, signal: AbortSignal.timeout(8000) });
        const emails = await eRes.json().catch(() => []);
        if (Array.isArray(emails)) {
          const primary = emails.find(e => e.primary && e.verified) || emails.find(e => e.verified) || emails[0];
          if (primary?.email) email = primary.email;
        }
      } catch {}
    }
    return {
      providerUserId: String(u.id),
      email,
      name: u.name || u.login || 'GitHub User',
      username: u.login || email || '',
      avatar: u.avatar_url || ''
    };
  }

  if (providerId === 'discord') {
    const uRes = await fetch(cfg.userUrl, { headers: commonHeaders, signal: AbortSignal.timeout(8000) });
    const u = await uRes.json().catch(() => null);
    if (!uRes.ok || !u?.id) throw new Error('Failed to load Discord profile.');
    const avatar = u.avatar
      ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.${String(u.avatar).startsWith('a_') ? 'gif' : 'png'}?size=256`
      : '';
    return {
      providerUserId: String(u.id),
      email: u.email || '',
      name: u.global_name || u.username || 'Discord User',
      username: u.username || u.global_name || '',
      avatar
    };
  }

  if (providerId === 'microsoft') {
    let uRes = await fetch(cfg.userUrl, { headers: commonHeaders, signal: AbortSignal.timeout(8000) });
    let u = await uRes.json().catch(() => null);
    if (!uRes.ok || (!u?.sub && !u?.id)) {
      uRes = await fetch('https://graph.microsoft.com/v1.0/me', { headers: commonHeaders, signal: AbortSignal.timeout(8000) });
      u = await uRes.json().catch(() => null);
    }
    const uid = u?.sub || u?.id;
    if (!uid) throw new Error('Failed to load Microsoft profile.');
    const email = u.email || u.mail || u.userPrincipalName || '';
    const name = u.name || u.displayName || [u.given_name || u.givenName, u.family_name || u.surname].filter(Boolean).join(' ') || 'Microsoft User';
    return {
      providerUserId: String(uid),
      email,
      name,
      username: u.preferred_username || email || name,
      avatar: u.picture || ''
    };
  }

  if (providerId === 'classlink') {
    let uRes = await fetch(cfg.userUrl, { headers: commonHeaders, signal: AbortSignal.timeout(8000) });
    let u = await uRes.json().catch(() => null);
    if (!uRes.ok || !u) {
      uRes = await fetch('https://nodeapi.classlink.com/v2/my/info', { headers: commonHeaders, signal: AbortSignal.timeout(8000) });
      u = await uRes.json().catch(() => null);
    }
    const uid = u?.sub || u?.UserId || u?.SourcedId || u?.id || u?.LoginId;
    if (!uid) throw new Error('Failed to load ClassLink profile.');
    const email = u.email || u.Email || '';
    const fullName = u.DisplayName || u.name || [u.FirstName || u.given_name, u.LastName || u.family_name].filter(Boolean).join(' ') || u.LoginId || 'ClassLink User';
    return {
      providerUserId: String(uid),
      email,
      name: fullName,
      username: u.LoginId || u.preferred_username || email || fullName,
      avatar: u.ImagePath || u.picture || ''
    };
  }

  // Google OpenID Connect userinfo
  const uRes = await fetch(cfg.userUrl, { headers: commonHeaders, signal: AbortSignal.timeout(8000) });
  const u = await uRes.json().catch(() => null);
  if (!uRes.ok || !u?.sub) throw new Error('Failed to load Google profile.');
  return {
    providerUserId: String(u.sub),
    email: u.email || '',
    name: u.name || u.given_name || 'Async User',
    username: u.email || u.name || '',
    avatar: u.picture || ''
  };
}

app.get('/api/auth/oauth/:provider/callback', async (req, res) => {
  const providerId = String(req.params.provider || '').toLowerCase();
  const cfg = OAUTH_PROVIDERS[providerId];
  const state = verifyOAuthState(req.query.state);
  const returnOrigin = state?.returnOrigin || 'https://asyncubg.vercel.app';

  if (req.query.error) {
    return res.redirect(`${returnOrigin}/app?oauth_error=${encodeURIComponent(String(req.query.error_description || req.query.error))}`);
  }
  if (!cfg || !state || state.provider !== providerId) {
    return res.redirect(`${returnOrigin}/app?oauth_error=${encodeURIComponent('Invalid or expired OAuth state. Please try again.')}`);
  }
  const code = String(req.query.code || '').trim();
  if (!code) {
    return res.redirect(`${returnOrigin}/app?oauth_error=${encodeURIComponent('Missing authorization code.')}`);
  }

  try {
    const runtime = resolveOAuthRuntime(providerId, state.via || '');
    if (!runtime) {
      throw new Error(`${cfg.name} OAuth runtime is not configured.`);
    }
    const callbackBase = getOAuthCallbackBase(req);
    const redirectUri = `${callbackBase}/api/auth/oauth/${providerId}/callback`;

    const tokenBody = new URLSearchParams({
      client_id: runtime.clientId,
      client_secret: runtime.clientSecret,
      code,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code'
    });
    const tokenRes = await fetch(runtime.tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        'User-Agent': 'Async-App/1.0'
      },
      body: tokenBody.toString(),
      signal: AbortSignal.timeout(10000)
    });
    const tokenJson = await tokenRes.json().catch(() => null);
    if (!tokenRes.ok || !tokenJson?.access_token) {
      throw new Error(tokenJson?.error_description || tokenJson?.error || `${cfg.name} token exchange failed.`);
    }

    const profile = await fetchOAuthProfile(providerId, tokenJson.access_token, runtime);

    if (state.mode === 'link' && state.linkUserId) {
      await pgDb.linkOAuthIdentity({
        userId: state.linkUserId,
        provider: providerId,
        ...profile
      });
      return res.redirect(`${returnOrigin}/app?oauth_linked=${encodeURIComponent(providerId)}#profile`);
    }

    const user = await pgDb.findOrCreateOAuthUser({
      provider: providerId,
      ...profile
    });
    const sessionToken = await pgDb.createSession(user.id, 30);
    return res.redirect(`${returnOrigin}/app?oauth_token=${encodeURIComponent(sessionToken)}&oauth_provider=${encodeURIComponent(providerId)}`);
  } catch (err) {
    return res.redirect(`${returnOrigin}/app?oauth_error=${encodeURIComponent(err.message || `${cfg.name} sign-in failed.`)}`);
  }
});

app.get('/api/auth/identities', async (req, res) => {
  try {
    const token = extractBearerToken(req);
    if (!token) return res.status(401).json({ error: 'Unauthorized' });
    if (!pgDb.isDbConfigured()) return res.json({ identities: [] });
    const user = await pgDb.findSessionUser(token);
    if (!user) return res.status(401).json({ error: 'Session expired' });
    return res.json({ identities: user.identities || [] });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/auth/identities/:provider', async (req, res) => {
  try {
    const token = extractBearerToken(req);
    if (!token) return res.status(401).json({ error: 'Unauthorized' });
    if (!pgDb.isDbConfigured()) return res.status(503).json({ error: 'Database not configured' });
    const user = await pgDb.findSessionUser(token);
    if (!user) return res.status(401).json({ error: 'Session expired' });
    const providerId = String(req.params.provider || '').toLowerCase();
    if (!OAUTH_PROVIDERS[providerId]) return res.status(400).json({ error: 'Unknown provider' });
    const updated = await pgDb.unlinkOAuthIdentity(user.id, providerId);
    return res.json({ success: true, user: updated });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/credentials', async (req, res) => {
  try {
    const token = extractBearerToken(req);
    if (!token) return res.status(401).json({ error: 'Unauthorized' });
    if (!pgDb.isDbConfigured()) return res.status(503).json({ error: 'Database not configured' });
    const user = await pgDb.findSessionUser(token);
    if (!user) return res.status(401).json({ error: 'Session expired' });
    const { email, password } = req.body || {};
    const updated = await pgDb.updateUserCredentials(user.id, { email, newPassword: password });
    return res.json({ success: true, user: updated });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// ==================== COMMUNITY REVIEWS (POSTGRES + 1 PER USER) ====================
const fallbackReviews = [
  { id: 'rev_seed_1', name: 'Marcus T.', avatar: '', rating: 5, body: 'Cleanest interface out there. VanillaPXY and cloud games open super fast with zero clutter.', verified: true },
  { id: 'rev_seed_2', name: 'Elena R.', avatar: '', rating: 5, body: 'Love having Movies, Music, AI, and VMs all in one glass workspace. Switching tabs feels instant.', verified: true },
  { id: 'rev_seed_3', name: 'Devon K.', avatar: '', rating: 5, body: '320kbps music audio sounds crisp and the frosted light-blue theme actually looks human-designed.', verified: true },
  { id: 'rev_seed_4', name: 'Sophia L.', avatar: '', rating: 5, body: 'Astra Cloud Games and the multi-OS WASM VMs work right from Chrome without downloading anything.', verified: true },
  { id: 'rev_seed_5', name: 'Noah P.', avatar: '', rating: 5, body: 'DOM Text Shield and Tab Disguise saved me during class. Best site on my bookmarks bar.', verified: true },
  { id: 'rev_seed_6', name: 'Aria M.', avatar: '', rating: 4, body: 'Super smooth UI and fast search. Having favorites synced to My List is super convenient.', verified: true }
];
const fallbackReviewerKeys = new Set();

async function resolveReviewerKey(req) {
  try {
    const token = extractBearerToken(req);
    if (token && pgDb.isDbConfigured()) {
      const user = await pgDb.findSessionUser(token);
      if (user?.id) return `usr:${user.id}`;
    }
  } catch {}
  const clientKey = String(req.headers['x-reviewer-id'] || '').trim().slice(0, 80);
  if (clientKey) {
    return 'cid:' + crypto.createHash('sha256').update(clientKey).digest('hex').slice(0, 32);
  }
  const ip = String(req.headers['x-forwarded-for'] || req.ip || 'anon').split(',')[0].trim();
  return 'ip:' + crypto.createHash('sha256').update(ip).digest('hex').slice(0, 32);
}

app.get('/api/reviews', async (req, res) => {
  try {
    const userKey = await resolveReviewerKey(req);
    let items = fallbackReviews;
    let userAlreadyReviewed = fallbackReviewerKeys.has(userKey);
    if (pgDb.isDbConfigured()) {
      items = await pgDb.listSiteReviews();
      userAlreadyReviewed = await pgDb.hasReviewed(userKey);
    }
    const count = items.length;
    const avg = count ? Number((items.reduce((acc, r) => acc + Number(r.rating || 5), 0) / count).toFixed(1)) : 5.0;
    return res.json({ items, count, averageRating: avg, hasReviewed: userAlreadyReviewed });
  } catch (err) {
    return res.json({ items: fallbackReviews, count: fallbackReviews.length, averageRating: 4.8, hasReviewed: false });
  }
});

app.post('/api/reviews', async (req, res) => {
  try {
    const userKey = await resolveReviewerKey(req);
    const name = String(req.body?.name || '').trim().slice(0, 40);
    const body = String(req.body?.body || '').trim().slice(0, 500);
    const avatar = String(req.body?.avatar || '').trim().slice(0, 180000);
    const rating = Math.max(1, Math.min(5, Math.round(Number(req.body?.rating) || 5)));

    if (!name || name.length < 2) return res.status(400).json({ error: 'Please enter your name.' });
    if (!body || body.length < 4) return res.status(400).json({ error: 'Please write a short review (at least 4 characters).' });

    if (pgDb.isDbConfigured()) {
      const result = await pgDb.createSiteReview({ userKey, authorName: name, avatarUrl: avatar, rating, body });
      if (result.duplicate) {
        return res.status(409).json({ error: 'You have already posted a review.' });
      }
      return res.json({ ok: true, review: result.review });
    }

    if (fallbackReviewerKeys.has(userKey)) {
      return res.status(409).json({ error: 'You have already posted a review.' });
    }
    fallbackReviewerKeys.add(userKey);
    const rev = { id: 'rev_' + Date.now(), name, avatar, rating, body, verified: true, createdAt: new Date().toISOString() };
    fallbackReviews.unshift(rev);
    return res.json({ ok: true, review: rev });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ==================== HYPERBEAM CLOUD VMS API ====================
const cachedVmSessions = new Map();

// Our own Firefox-in-WASM VM (public/firefox-vm, built from HeyPuter/firefox-wasm).
const VM_PUBLIC_FALLBACK_URL = String(process.env.VM_FALLBACK_URL || '/firefox-vm/index.html').trim();

function getVmOwner(req) {
  const authorization = String(req.headers.authorization || '');
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  const user = verifyStatelessAuthToken(token);
  if (user?.username) return `user:${String(user.username).toLowerCase()}`;
  // Visitors without an account still get a session — keyed by their browser id.
  const cid = String(req.headers['x-async-client-id'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (cid) return `anon:${cid}`;
  const ip = String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  const ua = String(req.headers['user-agent'] || '').slice(0, 160);
  return 'anon-ip:' + crypto.createHash('sha256').update(`${ip}|${ua}`).digest('hex').slice(0, 24);
}

function vmFallbackPayload() {
  return {
    success: true,
    status: 'ready',
    fallback: true,
    fallback_type: 'firefox-wasm',
    provider: 'firefox-wasm',
    label: 'Firefox in WebAssembly',
    note: 'Self-hosted Firefox (Gecko) compiled to WebAssembly - boots entirely in the visitor\'s browser, no cloud VM needed.',
    url: VM_PUBLIC_FALLBACK_URL,
    embed_url: VM_PUBLIC_FALLBACK_URL,
    session_id: null,
    reused: false
  };
}

async function launchOrGetHyperbeamVm(startUrl, sessionTag, ownerKey, forceNew = false) {
  let cachedVmSession = cachedVmSessions.get(ownerKey);
  const now = Date.now();
  const isExpired = cachedVmSession?.createdAt && now - cachedVmSession.createdAt >= 20 * 60 * 1000;
  if (cachedVmSession && !forceNew && !isExpired && cachedVmSession.embed_url) {
    return { ok: true, session: { ...cachedVmSession, reused: true } };
  }
  if (cachedVmSession && cachedVmSession.session_id && (forceNew || isExpired)) {
    try {
      await fetch(`https://engine.hyperbeam.com/v0/vm/${encodeURIComponent(cachedVmSession.session_id)}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${HYPERBEAM_API_KEY}` }
      });
    } catch {}
    cachedVmSessions.delete(ownerKey);
    cachedVmSession = null;
  }

  const hbRes = await fetch('https://engine.hyperbeam.com/v0/vm', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${HYPERBEAM_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      start_url: startUrl,
      tag: sessionTag,
      kiosk: false,
      timeout: { offline: 3600, inactive: 1800 }
    })
  });

  const data = await hbRes.json().catch(() => ({}));
  if (hbRes.ok && data.embed_url) {
    const session = {
      session_id: data.session_id,
      embed_url: data.embed_url,
      admin_token: data.admin_token,
      start_url: startUrl,
      createdAt: Date.now()
    };
    cachedVmSessions.set(ownerKey, session);
    return { ok: true, session };
  }

  if (cachedVmSession && cachedVmSession.embed_url) {
    return { ok: true, session: { ...cachedVmSession, reused: true } };
  }

  return {
    ok: false,
    status: hbRes.status || 500,
    error: data.message || data.error || 'Hyperbeam failed to launch VM'
  };
}

app.post('/api/vms/hyperbeam/launch', async (req, res) => {
  try {
    const ownerKey = getVmOwner(req);
    if (!HYPERBEAM_API_KEY) return res.json(vmFallbackPayload());
    const rawStartUrl = (req.body && (req.body.start_url || req.body.startUrl)) || 'https://www.google.com';
    let startUrl;
    try {
      const parsed = new URL(String(rawStartUrl));
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error('Invalid URL');
      startUrl = parsed.href;
    } catch {
      return res.status(400).json({ error: 'Enter a valid HTTP or HTTPS start URL.' });
    }
    const sessionTag = 'async-user-' + crypto.createHash('sha256').update(ownerKey).digest('hex').slice(0, 20);
    const forceNew = Boolean(req.body && req.body.forceNew);
    const result = await launchOrGetHyperbeamVm(startUrl, sessionTag, ownerKey, forceNew);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json({
      success: true,
      status: 'ready',
      url: result.session.embed_url,
      embed_url: result.session.embed_url,
      session_id: result.session.session_id,
      reused: Boolean(result.session.reused)
    });
  } catch (err) {
    console.error('Hyperbeam launch error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/vms', async (req, res) => {
  try {
    const ownerKey = getVmOwner(req);
    if (!HYPERBEAM_API_KEY) return res.json(vmFallbackPayload());
    const sessionTag = 'async-user-' + crypto.createHash('sha256').update(ownerKey).digest('hex').slice(0, 20);
    const result = await launchOrGetHyperbeamVm('https://www.google.com', sessionTag, ownerKey);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json({
      status: 'ready',
      url: result.session.embed_url,
      session_id: result.session.session_id,
      embed_url: result.session.embed_url
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/vms', async (req, res) => {
  const ownerKey = getVmOwner(req);
  if (!HYPERBEAM_API_KEY) return res.json({ status: 'ready', ...vmFallbackPayload() });
  const cachedVmSession = cachedVmSessions.get(ownerKey);
  if (cachedVmSession && cachedVmSession.embed_url) {
    return res.json({
      status: 'ready',
      url: cachedVmSession.embed_url,
      session_id: cachedVmSession.session_id,
      embed_url: cachedVmSession.embed_url
    });
  }
  res.json({ status: 'idle' });
});

app.delete('/api/vms', async (req, res) => {
  try {
    const ownerKey = getVmOwner(req);
    const cachedVmSession = cachedVmSessions.get(ownerKey);
    if (cachedVmSession && cachedVmSession.session_id) {
      const sessionId = encodeURIComponent(cachedVmSession.session_id);
      await fetch(`https://engine.hyperbeam.com/v0/vm/${sessionId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${HYPERBEAM_API_KEY}` }
      }).catch(() => {});
      cachedVmSessions.delete(ownerKey);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/vms/hyperbeam/:sessionId', async (req, res) => {
  try {
    const ownerKey = getVmOwner(req);
    const cachedVmSession = cachedVmSessions.get(ownerKey);
    if (!cachedVmSession || cachedVmSession.session_id !== req.params.sessionId) {
      return res.status(404).json({ error: 'VM session not found.' });
    }
    const sessionId = encodeURIComponent(req.params.sessionId);
    await fetch(`https://engine.hyperbeam.com/v0/vm/${sessionId}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${HYPERBEAM_API_KEY}`
      }
    });
    cachedVmSessions.delete(ownerKey);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== LINKGEN API & SHARED SYNCED DISPENSER ====================
const LINKGEN_FILTERS = [
  'GoGuardian', 'Securly', 'Lightspeed', 'Linewize',
  'Cisco Umbrella', 'FortiGuard', 'iBoss', 'Palo Alto'
];

async function generateSyncedLinks({ filters = ['GoGuardian'], count = 1, byodDomain = '', currentOrigin = 'https://asyncubg.vercel.app' } = {}) {
  const safeCount = Math.max(1, Math.min(8, parseInt(count, 10) || 1));
  const activeFilters = Array.isArray(filters) && filters.length ? filters : ['GoGuardian'];

  const probeUrl = async (targetUrl) => {
    const start = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const resp = await fetch(targetUrl, { method: 'HEAD', redirect: 'follow', signal: controller.signal });
      clearTimeout(timer);
      return { reachable: resp.status < 400, latency: Date.now() - start, code: resp.status };
    } catch {
      return { reachable: false, latency: Date.now() - start, code: 0 };
    }
  };

  const results = [];

  if (byodDomain && typeof byodDomain === 'string' && byodDomain.trim()) {
    let cleanDomain = byodDomain.trim().replace(/\s+/g, '');
    if (!/^https?:\/\//i.test(cleanDomain)) cleanDomain = 'https://' + cleanDomain;
    const check = await probeUrl(cleanDomain);
    let hostname = '';
    try { hostname = new URL(cleanDomain).hostname.toLowerCase(); } catch {}
    const isCloudWorkstations = hostname === 'cloudworkstations.dev' ||
      hostname.endsWith('.cloudworkstations.dev');
    const provider = isCloudWorkstations ? 'Cloud Workstations' : 'BYOD';
    results.push({
      provider,
      url: cleanDomain,
      status: check.reachable ? 'unblocked' : 'unreachable',
      latency: check.latency,
      filters: activeFilters
    });
  }

  const candidates = [];
  const addEnvUrls = (val, providerName) => {
    if (!val) return;
    String(val).split(',').map(s => s.trim()).filter(Boolean).forEach(u => {
      const normalized = /^https?:\/\//i.test(u) ? u : `https://${u}`;
      candidates.push({ provider: providerName, url: normalized.replace(/\/+$/, '') });
    });
  };

  addEnvUrls(process.env.DUCKDNS_MIRROR_URL, 'DuckDNS');
  if (process.env.DUCKDNS_DOMAIN) {
    String(process.env.DUCKDNS_DOMAIN).split(',').map(s => s.trim()).filter(Boolean).forEach(dom => {
      const host = dom.includes('.') ? dom : `${dom}.duckdns.org`;
      candidates.push({ provider: 'DuckDNS', url: `https://${host}` });
    });
  }

  addEnvUrls(process.env.FREEDNS_MIRROR_URL, 'FreeDNS');
  addEnvUrls(process.env.FREEDNS_DOMAIN, 'FreeDNS');
  addEnvUrls(process.env.AZION_MIRROR_URL, 'Azion');
  addEnvUrls(process.env.SURGE_MIRROR_URL, 'Surge');

  const cfEnv = process.env.CLOUDFLARE_MIRROR_URL || 'https://study-portal-cdn.math-club-quiz.workers.dev';
  addEnvUrls(cfEnv, 'Cloudflare Workers');

  addEnvUrls(process.env.NETLIFY_MIRROR_URL, 'Netlify');
  addEnvUrls(process.env.GITHUB_MIRROR_URL, 'GitHub Pages');

  const STATIC_MIRROR_FILES = {
    'cloudflare-mirrors.json': () => require('./cloudflare-mirrors.json'),
    'cloudflare-pages-mirrors.json': () => require('./cloudflare-pages-mirrors.json'),
    'netlify-mirrors.json': () => require('./netlify-mirrors.json'),
    'github-mirrors.json': () => require('./github-mirrors.json'),
    'vercel-mirrors.json': () => require('./vercel-mirrors.json')
  };

  const loadJsonMirrors = (filename, providerName, probePath = '/app') => {
    let hosts = null;
    try {
      const p = path.join(__dirname, filename);
      if (fs.existsSync(p)) {
        hosts = JSON.parse(fs.readFileSync(p, 'utf8'));
      }
    } catch {}
    if (!Array.isArray(hosts) && STATIC_MIRROR_FILES[filename]) {
      try { hosts = STATIC_MIRROR_FILES[filename](); } catch {}
    }
    if (Array.isArray(hosts)) {
      hosts.forEach(host => {
        const u = (/^https?:\/\//i.test(host) ? host : `https://${host}`).replace(/\/+$/, '');
        candidates.push({ provider: providerName, url: u, probePath });
      });
    }
  };

  loadJsonMirrors('cloudflare-mirrors.json', 'Cloudflare Workers', '/app');
  loadJsonMirrors('cloudflare-pages-mirrors.json', 'Cloudflare Pages', '/app');
  loadJsonMirrors('netlify-mirrors.json', 'Netlify', '/app');
  loadJsonMirrors('github-mirrors.json', 'GitHub Pages', '/');
  loadJsonMirrors('vercel-mirrors.json', 'Vercel Edge', '/app');

  if (currentOrigin && /^https?:\/\//i.test(currentOrigin)) {
    candidates.push({ provider: 'Primary Origin', url: currentOrigin.replace(/\/+$/, ''), probePath: '/app' });
  }

  const dedupCandidates = [];
  const seenCand = new Set();
  for (const c of candidates) {
    if (seenCand.has(c.url)) continue;
    seenCand.add(c.url);
    dedupCandidates.push({ ...c, probePath: c.probePath || (c.provider === 'GitHub Pages' ? '/' : '/app') });
  }

  const probed = await Promise.allSettled(dedupCandidates.map(async c => {
    const check = await probeUrl(c.url + c.probePath);
    return { ...c, ...check };
  }));

  const providerChecks = [];
  const seen = new Set();
  for (const r of probed) {
    if (r.status === 'fulfilled' && r.value.reachable && !seen.has(r.value.url)) {
      seen.add(r.value.url);
      providerChecks.push({
        provider: r.value.provider,
        url: r.value.url,
        status: 'unblocked',
        latency: r.value.latency || 24,
        filters: activeFilters
      });
    }
  }

  if (!providerChecks.length) {
    providerChecks.push({
      provider: 'Vercel Edge',
      url: 'https://asyncubg.vercel.app',
      status: 'unblocked',
      latency: 25,
      filters: activeFilters
    });
  }

  // Shuffle within each provider bucket, then round-robin across providers so results show multiple providers
  const byProvider = new Map();
  for (const item of providerChecks) {
    const arr = byProvider.get(item.provider) || [];
    arr.push(item);
    byProvider.set(item.provider, arr);
  }
  const buckets = Array.from(byProvider.values()).map(arr => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  });
  for (let i = buckets.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [buckets[i], buckets[j]] = [buckets[j], buckets[i]];
  }

  const orderedPool = [];
  let roundIdx = 0;
  let remaining = true;
  while (remaining) {
    remaining = false;
    for (const bucket of buckets) {
      if (roundIdx < bucket.length) {
        orderedPool.push(bucket[roundIdx]);
        remaining = true;
      }
    }
    roundIdx++;
  }

  for (const item of orderedPool) {
    if (results.length >= safeCount) break;
    if (!results.some(r => r.url === item.url)) results.push(item);
  }

  const tags = ['portal', 'study', 'docs', 'notes', 'library'];
  let idx = 0;
  while (results.length < safeCount) {
    const base = orderedPool[idx % orderedPool.length];
    const isRootOnly = base.provider === 'GitHub Pages';
    const suffix = (idx < orderedPool.length || isRootOnly) ? '' : `/app?m=${tags[idx % tags.length]}`;
    results.push({
      provider: base.provider,
      url: base.url + suffix,
      status: 'unblocked',
      latency: base.latency,
      filters: activeFilters
    });
    idx++;
  }

  return {
    links: results,
    poolSize: providerChecks.length,
    filters: activeFilters,
    configuredProviders: {
      vercel: true,
      cloudflare: dedupCandidates.some(c => c.provider === 'Cloudflare Workers'),
      netlify: dedupCandidates.some(c => c.provider === 'Netlify'),
      github: dedupCandidates.some(c => c.provider === 'GitHub Pages'),
      duckdns: Boolean(process.env.DUCKDNS_TOKEN || process.env.DUCKDNS_DOMAIN || process.env.DUCKDNS_MIRROR_URL),
      freedns: Boolean(process.env.FREEDNS_API_KEY || process.env.FREEDNS_DOMAIN || process.env.FREEDNS_MIRROR_URL),
      vercel: true
    }
  };
}

// ==================== ROBLOX EXPERIENCE DISCOVERY API ====================
app.get('/api/roblox/search', async (req, res) => {
  try {
    const raw = String(req.query.q || '').trim();
    const q = raw || 'popular';
    const items = [];

    const idMatch = raw.match(/(?:games\/|^)(\d{5,})(?:\/|$|\?)/i);
    if (idMatch) {
      const placeId = idMatch[1];
      try {
        const pr = await fetch(`https://games.roblox.com/v1/games/multiget-place-details?placeIds=${encodeURIComponent(placeId)}`, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(6000)
        });
        if (pr.ok) {
          const pd = await pr.json();
          if (Array.isArray(pd)) {
            for (const g of pd) {
              if (g && g.placeId) {
                items.push({
                  universeId: g.universeId,
                  placeId: String(g.placeId),
                  name: g.name || `Place ${g.placeId}`,
                  creator: g.builder || 'Roblox Creator',
                  verified: Boolean(g.hasVerifiedBadge),
                  playing: 0,
                  thumbnail: ''
                });
              }
            }
          }
        }
      } catch {}
    }

    if (!items.length) {
      const omniUrl = `https://apis.roblox.com/search-api/omni-search?searchQuery=${encodeURIComponent(q)}&sessionId=${crypto.randomUUID()}`;
      const r = await fetch(omniUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(7000)
      });
      if (r.ok) {
        const d = await r.json();
        const contents = (d.searchResults || []).flatMap(s => s.contents || []);
        const seen = new Set();
        for (const c of contents) {
          const pid = String(c.rootPlaceId || '');
          if (!pid || seen.has(pid)) continue;
          seen.add(pid);
          items.push({
            universeId: c.universeId,
            placeId: pid,
            name: c.name || 'Experience',
            creator: c.creatorName || 'Roblox Creator',
            verified: Boolean(c.creatorHasVerifiedBadge),
            playing: Number(c.playerCount || 0),
            thumbnail: ''
          });
          if (items.length >= 24) break;
        }
      }
    }

    const uids = items.map(x => x.universeId).filter(Boolean).slice(0, 24);
    if (uids.length) {
      await Promise.all([
        (async () => {
          try {
            const gr = await fetch(`https://games.roblox.com/v1/games?universeIds=${uids.join(',')}`, {
              headers: { 'User-Agent': 'Mozilla/5.0' },
              signal: AbortSignal.timeout(5000)
            });
            if (gr.ok) {
              const gd = await gr.json();
              const gmap = new Map((gd.data || []).map(x => [Number(x.id), x]));
              items.forEach(it => {
                const info = it.universeId ? gmap.get(Number(it.universeId)) : null;
                if (info) {
                  if (info.creator?.name) it.creator = info.creator.name;
                  if (info.creator?.hasVerifiedBadge !== undefined) it.verified = Boolean(info.creator.hasVerifiedBadge);
                  if (Number.isFinite(info.playing)) it.playing = info.playing;
                }
              });
            }
          } catch {}
        })(),
        (async () => {
          try {
            const tr = await fetch(`https://thumbnails.roblox.com/v1/games/icons?universeIds=${uids.join(',')}&size=256x256&format=Png&isCircular=false`, {
              headers: { 'User-Agent': 'Mozilla/5.0' },
              signal: AbortSignal.timeout(5000)
            });
            if (tr.ok) {
              const td = await tr.json();
              const map = new Map((td.data || []).map(x => [Number(x.targetId), x.imageUrl]));
              items.forEach(it => {
                if (it.universeId && map.has(Number(it.universeId))) {
                  it.thumbnail = map.get(Number(it.universeId)) || '';
                }
              });
            }
          } catch {}
        })()
      ]);
    }

    res.json({ query: raw, items });
  } catch (err) {
    res.status(500).json({ error: err.message, items: [] });
  }
});

app.get('/api/roblox/game/:universeId', async (req, res) => {
  try {
    const uid = String(req.params.universeId || '').replace(/[^0-9]/g, '');
    if (!uid) return res.status(400).json({ error: 'Invalid universeId' });
    const [infoRes, mediaRes, thumbRes] = await Promise.all([
      fetch(`https://games.roblox.com/v1/games?universeIds=${uid}`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(6000) }).catch(() => null),
      fetch(`https://games.roblox.com/v2/games/${uid}/media`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(6000) }).catch(() => null),
      fetch(`https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${uid}&countPerUniverse=8&defaults=true&size=768x432&format=Png&isCircular=false`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(6000) }).catch(() => null)
    ]);

    const infoJson = infoRes && infoRes.ok ? await infoRes.json().catch(() => ({})) : {};
    const game = Array.isArray(infoJson.data) ? infoJson.data[0] : null;
    const mediaJson = mediaRes && mediaRes.ok ? await mediaRes.json().catch(() => ({})) : {};
    const thumbJson = thumbRes && thumbRes.ok ? await thumbRes.json().catch(() => ({})) : {};

    const thumbs = (Array.isArray(thumbJson.data) && thumbJson.data[0]?.thumbnails) || [];
    const mediaItems = [];
    const rawMedia = Array.isArray(mediaJson.data) ? mediaJson.data : [];
    for (const m of rawMedia) {
      if (m.assetType === 'YouTubeVideo' && m.videoHash) {
        mediaItems.push({ type: 'video', videoHash: m.videoHash, altText: m.altText || '' });
      }
    }
    for (const t of thumbs) {
      if (t.imageUrl) mediaItems.push({ type: 'image', imageUrl: t.imageUrl });
    }

    res.json({
      universeId: uid,
      placeId: game?.rootPlaceId ? String(game.rootPlaceId) : '',
      name: game?.name || 'Roblox Experience',
      description: game?.description || 'No description provided.',
      creator: game?.creator?.name || 'Roblox Creator',
      verified: Boolean(game?.creator?.hasVerifiedBadge),
      playing: Number(game?.playing || 0),
      visits: Number(game?.visits || 0),
      favorites: Number(game?.favoritedCount || 0),
      maxPlayers: Number(game?.maxPlayers || 0),
      genre: game?.genre || 'All',
      created: game?.created || '',
      updated: game?.updated || '',
      media: mediaItems
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/roblox/session', async (req, res) => {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  await syncFromCloudDb(false);
  const user = verifyStatelessAuthToken(token);
  if (!user) return res.status(401).json({ error: 'Session expired' });
  const rbx = user.data?.roblox || null;
  res.json({
    linked: Boolean(rbx && rbx.linked),
    robloxUsername: rbx?.robloxUsername || '',
    robloxDisplayName: rbx?.robloxDisplayName || '',
    robloxUserId: rbx?.robloxUserId || '',
    cookie: rbx?.cookie || ''
  });
});

app.post('/api/roblox/link', async (req, res) => {
  try {
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) return res.status(401).json({ error: 'Sign in to your Async account first.' });
    await syncFromCloudDb(false);
    const decodedUser = verifyStatelessAuthToken(token);
    if (!decodedUser) return res.status(401).json({ error: 'Async session expired. Please sign in again.' });

    let rbxCookie = String((req.body && req.body.cookie) || '').trim();
    if (!rbxCookie && req.headers.cookie) {
      const m = String(req.headers.cookie).match(/(?:^|;\s*)\.ROBLOSECURITY=([^;]+)/);
      if (m && m[1]) rbxCookie = decodeURIComponent(m[1]);
    }
    if (!rbxCookie) {
      return res.status(400).json({ error: 'No Roblox session cookie detected yet. Complete sign-in on roblox.com first, or paste your .ROBLOSECURITY cookie.' });
    }

    const verifyRes = await fetch('https://users.roblox.com/v1/users/authenticated', {
      headers: {
        'Cookie': `.ROBLOSECURITY=${rbxCookie}`,
        'User-Agent': 'Mozilla/5.0'
      },
      signal: AbortSignal.timeout(7000)
    });
    if (!verifyRes.ok) {
      return res.status(401).json({ error: 'Roblox did not recognize that session. Please finish signing in to roblox.com and try again.' });
    }
    const rbxUser = await verifyRes.json();
    const users = getUsersList();
    const idx = users.findIndex(u => u.id === decodedUser.id || u.username.toLowerCase() === decodedUser.username.toLowerCase());
    if (idx === -1) return res.status(404).json({ error: 'Async account not found' });

    if (!users[idx].data) users[idx].data = {};
    users[idx].data.roblox = {
      linked: true,
      robloxUserId: String(rbxUser.id || ''),
      robloxUsername: rbxUser.name || '',
      robloxDisplayName: rbxUser.displayName || rbxUser.name || '',
      cookie: rbxCookie,
      linkedAt: Date.now()
    };
    users[idx].updatedAt = Date.now();
    saveUsersDb(users);

    res.json({
      success: true,
      linked: true,
      robloxUsername: users[idx].data.roblox.robloxUsername,
      robloxDisplayName: users[idx].data.roblox.robloxDisplayName,
      robloxUserId: users[idx].data.roblox.robloxUserId,
      cookie: rbxCookie
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to link Roblox session' });
  }
});

app.post('/api/roblox/unlink', async (req, res) => {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  await syncFromCloudDb(false);
  const decodedUser = verifyStatelessAuthToken(token);
  if (!decodedUser) return res.status(401).json({ error: 'Session expired' });
  const users = getUsersList();
  const idx = users.findIndex(u => u.id === decodedUser.id || u.username.toLowerCase() === decodedUser.username.toLowerCase());
  if (idx !== -1 && users[idx].data) {
    delete users[idx].data.roblox;
    users[idx].updatedAt = Date.now();
    saveUsersDb(users);
  }
  res.json({ success: true, linked: false });
});

app.post('/api/linkgen', async (req, res) => {
  try {
    const { filters = ['GoGuardian'], count = 1, byodDomain = '' } = req.body || {};
    const reqProto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const reqHost = req.headers['x-forwarded-host'] || req.headers.host || 'asyncubg.vercel.app';
    const currentOrigin = `${reqProto}://${reqHost}`;
    const data = await generateSyncedLinks({ filters, count, byodDomain, currentOrigin });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== DISCORD INTERACTIONS & LINKGEN BOT ====================
let cachedDiscordAppInfo = null;
async function getDiscordAppInfo() {
  if (cachedDiscordAppInfo && cachedDiscordAppInfo.verify_key) return cachedDiscordAppInfo;
  const token = process.env.DISCORD_BOT_TOKEN || discordBridgeConfig.botToken;
  if (!token) return null;
  const r = await fetch('https://discord.com/api/v10/oauth2/applications/@me', {
    headers: { Authorization: `Bot ${token}` }
  });
  if (!r.ok) return null;
  cachedDiscordAppInfo = await r.json();
  return cachedDiscordAppInfo;
}

function verifyDiscordEd25519(req, hexKey) {
  const sig = req.headers['x-signature-ed25519'];
  const ts = req.headers['x-signature-timestamp'];
  if (!sig || !ts || !hexKey) return false;
  const rawBuf = Buffer.isBuffer(req.rawBody) ? req.rawBody : Buffer.from(JSON.stringify(req.body || {}));
  try {
    const pubDer = Buffer.concat([
      Buffer.from('302a300506032b6570032100', 'hex'),
      Buffer.from(String(hexKey).trim(), 'hex')
    ]);
    const keyObj = crypto.createPublicKey({ key: pubDer, format: 'der', type: 'spki' });
    return crypto.verify(null, Buffer.concat([Buffer.from(String(ts)), rawBuf]), keyObj, Buffer.from(String(sig), 'hex'));
  } catch {
    return false;
  }
}

function buildLinkgenPickerPayload() {
  return {
    flags: 64,
    embeds: [{
      title: 'Async Linkgen',
      description: 'Pick your school filter below to generate a live synced link.',
      color: 0x3b82f6
    }],
    components: [
      {
        type: 1,
        components: [{
          type: 3,
          custom_id: 'lg_pick_filter',
          placeholder: 'Pick your filter...',
          min_values: 1,
          max_values: 1,
          options: LINKGEN_FILTERS.map(f => ({
            label: f,
            value: f,
            description: `Generate a synced ${f} link`
          }))
        }]
      },
      {
        type: 1,
        components: [{
          type: 2,
          style: 1,
          custom_id: 'lg_new:GoGuardian',
          label: 'Quick Random Link'
        }]
      }
    ]
  };
}

async function buildSingleLinkReply(filterName) {
  const chosen = LINKGEN_FILTERS.includes(filterName) ? filterName : 'GoGuardian';
  const data = await generateSyncedLinks({ filters: [chosen], count: 1, currentOrigin: 'https://asyncubg.vercel.app' });
  const item = data.links[0] || { url: 'https://asyncubg.vercel.app', provider: 'Vercel Edge', latency: 25 };
  return {
    flags: 64,
    embeds: [{
      title: 'Fresh Synced Link',
      description: `**${item.url}**`,
      color: 0x7dd3fc,
      fields: [
        { name: 'Filter', value: chosen, inline: true },
        { name: 'Provider', value: String(item.provider || 'Vercel Edge'), inline: true },
        { name: 'Synced Pool', value: `${Math.max(1, data.poolSize || 1)} domains`, inline: true }
      ],
      footer: { text: 'async • synced with asyncubg.vercel.app' }
    }],
    components: [{
      type: 1,
      components: [
        { type: 2, style: 5, label: 'Open Link', url: item.url },
        { type: 2, style: 1, custom_id: `lg_new:${chosen}`, label: 'New Link' }
      ]
    }]
  };
}

app.post('/api/discord/interactions', async (req, res) => {
  try {
    let verifyKey = process.env.DISCORD_PUBLIC_KEY || '';
    if (!verifyKey) {
      const appInfo = await getDiscordAppInfo();
      verifyKey = appInfo?.verify_key || '';
    }
    if (!verifyDiscordEd25519(req, verifyKey)) {
      return res.status(401).send('Invalid request signature');
    }

    const interaction = req.body || {};
    if (interaction.type === 1) {
      return res.json({ type: 1 });
    }

    if (interaction.type === 2 && interaction.data?.name === 'linkgen') {
      const filterOpt = (interaction.data.options || []).find(o => o.name === 'filter')?.value;
      const payload = filterOpt ? await buildSingleLinkReply(filterOpt) : buildLinkgenPickerPayload();
      return res.json({ type: 4, data: payload });
    }

    if (interaction.type === 3) {
      const cid = String(interaction.data?.custom_id || '');
      let chosen = 'GoGuardian';
      if (cid === 'lg_pick_filter') {
        chosen = interaction.data?.values?.[0] || 'GoGuardian';
      } else if (cid.startsWith('lg_new:')) {
        chosen = cid.slice('lg_new:'.length) || 'GoGuardian';
      }
      const payload = await buildSingleLinkReply(chosen);
      return res.json({ type: 4, data: payload });
    }

    return res.json({ type: 4, data: { flags: 64, content: 'Unsupported command.' } });
  } catch (err) {
    console.error('Discord interaction error:', err);
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/discord/bootstrap-linkgen', async (req, res) => {
  try {
    const setupSecret = process.env.DISCORD_SETUP_SECRET;
    if (!setupSecret || req.headers['x-setup-secret'] !== setupSecret) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const token = process.env.DISCORD_BOT_TOKEN || discordBridgeConfig.botToken;
    if (!token) return res.status(500).json({ error: 'Missing DISCORD_BOT_TOKEN' });

    const appInfo = await getDiscordAppInfo();
    if (!appInfo?.id) return res.status(500).json({ error: 'Could not fetch bot application' });

    const patchRes = await fetch('https://discord.com/api/v10/applications/@me', {
      method: 'PATCH',
      headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: 'The official server manager bot for async',
        interactions_endpoint_url: 'https://asyncubg.vercel.app/api/discord/interactions'
      })
    });
    const patchBody = await patchRes.json().catch(() => ({}));

    const cmdRes = await fetch(`https://discord.com/api/v10/applications/${appInfo.id}/guilds/${DISCORD_GUILD_ID}/commands`, {
      method: 'PUT',
      headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify([{
        name: 'linkgen',
        description: 'Pick your filter and get a fresh synced Async link',
        type: 1,
        options: [{
          name: 'filter',
          description: 'Your school web filter',
          type: 3,
          required: false,
          choices: LINKGEN_FILTERS.map(f => ({ name: f, value: f }))
        }]
      }])
    });
    const cmdBody = await cmdRes.json().catch(() => ({}));

    let msgBody = null;
    const channelId = String(req.body?.channelId || '1568048595775791272');
    if (req.body?.postEmbed !== false) {
      const msgRes = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          embeds: [{
            title: 'Async Link Generator',
            description: 'Pick your filter below or use `/linkgen` anywhere to get **1** fresh link synced with Async.',
            color: 0x3b82f6,
            footer: { text: 'async • official link dispenser' }
          }],
          components: [
            {
              type: 1,
              components: [{
                type: 3,
                custom_id: 'lg_pick_filter',
                placeholder: 'Pick your filter...',
                min_values: 1,
                max_values: 1,
                options: LINKGEN_FILTERS.map(f => ({
                  label: f,
                  value: f,
                  description: `Get 1 synced ${f} link`
                }))
              }]
            },
            {
              type: 1,
              components: [{
                type: 2,
                style: 1,
                custom_id: 'lg_new:GoGuardian',
                label: 'Get Random Link'
              }]
            }
          ]
        })
      });
      msgBody = await msgRes.json().catch(() => ({}));
    }

    res.json({
      ok: patchRes.ok && cmdRes.ok,
      app: { id: appInfo.id, name: appInfo.name, patchStatus: patchRes.status, description: patchBody.description },
      commandsStatus: cmdRes.status,
      messageStatus: msgBody ? (msgBody.id ? 200 : msgBody) : null,
      messageId: msgBody?.id || null
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/linkgen/scan', async (req, res) => {
  try {
    let raw = String(req.body?.target || req.body?.url || req.body?.domain || '').trim();
    if (!raw) return res.status(400).json({ error: 'Enter a URL or domain to scan.' });
    if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      return res.status(400).json({ error: 'Invalid URL or domain.' });
    }
    const host = parsed.hostname.toLowerCase();

    // 1. Live DNS-over-HTTPS resolution (A + CNAME)
    let dnsResolved = false;
    let dnsAnswers = [];
    let cnames = [];
    try {
      const dnsRes = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=A`, {
        headers: { Accept: 'application/dns-json' },
        signal: AbortSignal.timeout(5000)
      });
      if (dnsRes.ok) {
        const dnsJson = await dnsRes.json();
        const ans = Array.isArray(dnsJson.Answer) ? dnsJson.Answer : [];
        dnsAnswers = ans.map(a => a.data).filter(Boolean);
        cnames = ans.filter(a => a.type === 5).map(a => String(a.data || '').toLowerCase());
        dnsResolved = dnsJson.Status === 0 && dnsAnswers.length > 0;
      }
    } catch {
      dnsResolved = false;
    }

    // 2. Live Securly Crextn category bitmask + Cloudflare Family (1.1.1.3) lookup
    let securlyMask = 0n;
    let securlyRaw = '';
    const securlyCats = [];
    try {
      const secRes = await fetch(`https://www.securly.com/crextn/broker?useremail=test@test.com&reason=domain&host=${encodeURIComponent(host)}&url=${encodeURIComponent(parsed.toString())}`, {
        signal: AbortSignal.timeout(4500)
      });
      if (secRes.ok) {
        securlyRaw = (await secRes.text()).trim();
        const parts = securlyRaw.split(':');
        if (parts.length >= 3 && /^\d+$/.test(parts[2])) {
          securlyMask = BigInt(parts[2]);
          if ((securlyMask & (1n << 16n)) !== 0n) securlyCats.push('Games');
          if ((securlyMask & (1n << 6n)) !== 0n) securlyCats.push('Proxy / Cloud');
          if ((securlyMask & (1n << 13n)) !== 0n) securlyCats.push('Social / Chat');
          if ((securlyMask & (1n << 21n)) !== 0n) securlyCats.push('Adult');
        }
      }
    } catch {}

    let cfFamilyBlocked = false;
    try {
      const famRes = await fetch(`https://1.1.1.3/dns-query?name=${encodeURIComponent(host)}&type=A`, {
        headers: { Accept: 'application/dns-json' },
        signal: AbortSignal.timeout(4000)
      });
      if (famRes.ok) {
        const famJson = await famRes.json();
        const ips = (famJson.Answer || []).map(a => a.data);
        if (ips.includes('0.0.0.0') || ips.length === 0) cfFamilyBlocked = true;
      }
    } catch {}

    // 3. Live HTTP/HTTPS reachability + header/body signature inspection
    let httpStatus = 0;
    let finalHost = host;
    let bodySnippet = '';
    let headersStr = '';
    let httpReachable = false;
    try {
      const probe = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'follow',
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36' },
        signal: AbortSignal.timeout(6000)
      });
      httpStatus = probe.status;
      httpReachable = probe.status > 0;
      try { finalHost = new URL(probe.url).hostname.toLowerCase(); } catch {}
      headersStr = Array.from(probe.headers.entries()).map(([k, v]) => `${k}:${v}`).join('\n').toLowerCase();
      bodySnippet = (await probe.text()).slice(0, 6000).toLowerCase();
    } catch {
      httpReachable = false;
    }

    const haystack = `${finalHost}\n${cnames.join('\n')}\n${headersStr}\n${bodySnippet}`;
    const isProxyKeywordFlagged = /(proxy|unblock|uv|rammerhead|interstellar|ultraviolet|achroma|vapor)/i.test(host);
    const isBlockedGameOrSocial = /(^|\.)(roblox\.com|discord\.com|discordapp\.com|tiktok\.com|now\.gg|poki\.com|crazygames\.com|coolmathgames\.com|geforcenow\.com|xbox\.com)$/i.test(host);
    const isKnownWildcardHost = /\.(vercel\.app|azurewebsites\.net|duckdns\.org|pages\.dev|netlify\.app|workers\.dev|azionedge\.net)$/i.test(host);
    const hasGameOrSocialCat = isBlockedGameOrSocial || securlyCats.length > 0;

    const FILTERS = [
      {
        id: 'GoGuardian',
        sigs: ['goguardian.com', 'x-goguardian', 'blocked.goguardian'],
        check: () => {
          if (hasGameOrSocialCat) return { status: 'blocked', detail: 'GoGuardian Policy: Games / Social' };
          if (isProxyKeywordFlagged) return { status: 'flagged', detail: 'GoGuardian Keyword: Proxy / Unblocker' };
          return { status: 'clean', detail: isKnownWildcardHost ? `Live (${httpStatus}) · Shared Edge/PaaS` : `Live (${httpStatus}) · Unblocked` };
        }
      },
      {
        id: 'Securly',
        sigs: ['securly.com', 'crextn', 'useast-www.securly'],
        check: () => {
          if (securlyCats.length > 0) return { status: 'blocked', detail: `Securly Crextn: ${securlyCats.join(', ')}` };
          if (isProxyKeywordFlagged) return { status: 'flagged', detail: 'Securly Crextn: Proxy keyword risk' };
          return { status: 'clean', detail: `Securly Crextn: Clean (0x${securlyMask.toString(16)})` };
        }
      },
      {
        id: 'iBoss',
        sigs: ['iboss.com', 'ibosscloud', 'iboss-'],
        check: () => {
          if (isBlockedGameOrSocial) return { status: 'blocked', detail: 'iBoss Category: Games / Social' };
          if (isProxyKeywordFlagged) return { status: 'flagged', detail: 'iBoss Web Filter: Proxy pattern' };
          return { status: 'clean', detail: `iBoss Cloud: Live (${httpStatus})` };
        }
      },
      {
        id: 'Lightspeed',
        sigs: ['lightspeedsystems', 'lsfilter', 'relay.school'],
        check: () => {
          if (isBlockedGameOrSocial) return { status: 'blocked', detail: 'Lightspeed Relay: Games / Social' };
          if (isProxyKeywordFlagged) return { status: 'flagged', detail: 'Lightspeed Relay: Unblocker pattern' };
          return { status: 'clean', detail: `Lightspeed Relay: Clean (${httpStatus})` };
        }
      },
      {
        id: 'Blocksi',
        sigs: ['blocksi.net', 'service.blocksi'],
        check: () => {
          if (isBlockedGameOrSocial) return { status: 'blocked', detail: 'Blocksi Category: Games / Entertainment' };
          if (isProxyKeywordFlagged) return { status: 'flagged', detail: 'Blocksi AI: Proxy keyword detected' };
          return { status: 'clean', detail: `Blocksi Filter: Live (${httpStatus})` };
        }
      },
      {
        id: 'Aristotle',
        sigs: ['aristotlek12', 'sergeantlabs'],
        check: () => {
          if (isBlockedGameOrSocial) return { status: 'blocked', detail: 'AristotleK12: Games / Social' };
          if (isProxyKeywordFlagged) return { status: 'flagged', detail: 'AristotleK12: Proxy keyword' };
          return { status: 'clean', detail: `AristotleK12: Clean (${httpStatus})` };
        }
      },
      {
        id: 'Linewize',
        sigs: ['linewize', 'familyzone', 'qoria'],
        check: () => {
          if (cfFamilyBlocked) return { status: 'blocked', detail: 'Family DNS (1.1.1.3) blocked' };
          if (isBlockedGameOrSocial) return { status: 'blocked', detail: 'Linewize / Qoria: Games / Social' };
          if (isProxyKeywordFlagged) return { status: 'flagged', detail: 'Linewize: Proxy signature' };
          return { status: 'clean', detail: `Linewize / 1.1.1.3: Clean (${httpStatus})` };
        }
      },
      {
        id: 'ContentKeeper',
        sigs: ['contentkeeper', 'ck-block', 'ckfilter'],
        check: () => {
          if (isBlockedGameOrSocial) return { status: 'blocked', detail: 'ContentKeeper: Games / Social' };
          if (isProxyKeywordFlagged) return { status: 'flagged', detail: 'ContentKeeper: Anonymizer risk' };
          return { status: 'clean', detail: `ContentKeeper: Live (${httpStatus})` };
        }
      }
    ];

    const results = FILTERS.map(f => {
      const matchedSig = f.sigs.find(s => haystack.includes(s));
      let status = 'clean';
      let detail = 'Clean';
      if (!dnsResolved) {
        status = 'unreachable';
        detail = 'DNS did not resolve';
      } else if (matchedSig) {
        status = 'blocked';
        detail = `Matched block signature (${matchedSig})`;
      } else if (!httpReachable) {
        status = 'unreachable';
        detail = 'Host unreachable over HTTPS';
      } else {
        const resObj = f.check();
        status = resObj.status;
        detail = resObj.detail;
      }
      return {
        filter: f.id,
        status,
        detail
      };
    });

    res.json({
      target: parsed.toString(),
      host,
      dnsResolved,
      dnsAnswers: dnsAnswers.slice(0, 4),
      httpReachable,
      httpStatus,
      results
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== CLOUD GAMES CATALOG API (ASTRA) ====================
const getAstraOrigin = () => (process.env.ASTRA_ORIGIN || 'https://district.slusdedu.org').replace(/\/+$/, '');
let astraGamesCache = { ts: 0, items: [] };

async function fetchAstraCloudGames() {
  const now = Date.now();
  if (astraGamesCache.items.length > 0 && now - astraGamesCache.ts < 300000) {
    return astraGamesCache.items;
  }
  const origin = getAstraOrigin();
  const r = await fetch(`${origin}/api/cg/games`, {
    headers: {
      Origin: origin,
      Referer: `${origin}/games`,
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    },
    signal: AbortSignal.timeout(10000)
  });
  if (!r.ok) throw new Error(`Astra upstream HTTP ${r.status}`);
  const data = await r.json();
  const list = Array.isArray(data?.games) ? data.games : [];
  const mapped = list
    .filter(g => g && g.embedId && g.gameName)
    .map(g => {
      const logoPath = g.logo ? (g.logo.startsWith('/') ? g.logo : `/cg/${g.logo.replace(/^\/+/, '')}`) : '';
      return {
        id: `astra-${g.embedId || g.gameId}`,
        embedId: g.embedId,
        gameId: g.gameId,
        name: g.gameName,
        url: `/embed/async/${encodeURIComponent(g.embedId)}`,
        directUrl: `${origin}/embed/truffled/${encodeURIComponent(g.embedId)}`,
        cover: logoPath,
        image: logoPath,
        provider: 'Astra',
        group: 'Astra',
        tags: ['cloud', 'astra', g.provider || 'primary']
      };
    });
  if (mapped.length > 0) {
    astraGamesCache = { ts: now, items: mapped };
  }
  return mapped;
}

app.get('/api/cloud/games', async (req, res) => {
  try {
    const games = await fetchAstraCloudGames();
    return res.json({ ok: true, provider: 'astra', games });
  } catch (err) {
    return res.status(502).json({ ok: false, provider: 'astra', error: err.message, games: [] });
  }
});

// ==================== GAMES API (INCLUDING LIVE WASM.RIP WEBPORT SYNC) ====================
let wasmRipCache = { ts: 0, items: [] };
async function getWasmRipCatalog() {
  const now = Date.now();
  if (wasmRipCache.items.length && now - wasmRipCache.ts < 180000) {
    return wasmRipCache.items;
  }
  try {
    const r = await fetch('https://wasm.rip/games.json', {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(6000)
    });
    if (r.ok) {
      const list = await r.json();
      if (Array.isArray(list)) {
        const mapped = list.map((g, i) => ({
          id: `wasmrip-${g.id || i}`,
          name: g.name || 'WebPort',
          image: g.imageUrl ? `/wasmrip/${String(g.imageUrl).replace(/^\/+/, '')}` : '',
          launch_url: g.gameUrl ? `/wasmrip/${String(g.gameUrl).replace(/^\/+/, '')}` : '/wasmrip/',
          provider: 'wasmrip',
          category: g.porter ? `Port by ${g.porter}` : 'WebPort',
          featured: Boolean(g.featured)
        }));
        wasmRipCache = { ts: now, items: mapped };
        return mapped;
      }
    }
  } catch {}
  return wasmRipCache.items;
}

app.all('/wasmrip/*', async (req, res) => {
  try {
    const rel = req.originalUrl.replace(/^\/wasmrip\/?/, '');
    const targetUrl = `https://wasm.rip/${rel}`;
    const up = await fetch(targetUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    res.status(up.status);
    const ct = up.headers.get('content-type');
    if (ct) res.setHeader('Content-Type', ct);
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    const buf = Buffer.from(await up.arrayBuffer());
    res.send(buf);
  } catch (e) {
    res.status(502).send('Wasm.rip asset unavailable');
  }
});

app.get('/api/games/providers', (req, res) => {
  const providers = [
    { id: 'gnmath', name: 'GN Math', count: gnmathCatalog.length },
    { id: 'ckv', name: 'ChickenKingsVault', count: ckvCatalog.length },
    { id: 'selenite', name: 'Selenite', count: seleniteCatalog.length },
    { id: 'seraph', name: 'Seraph', count: seraphCatalog.length },
    { id: 'truffled', name: 'Truffled', count: truffledCatalog.length },
    { id: 'velara', name: 'Velara', count: velaraCatalog.length },
    { id: 'ugs', name: 'UGS', count: ugsCatalog.length }
  ];
  res.json({
    total: providers.reduce((sum, p) => sum + p.count, 0),
    providers
  });
});

app.get('/api/games', async (req, res) => {
  const { q = '', source = 'all', group = '', subtab = '', provider = 'gnmath', page = 1, limit = 4000 } = req.query;
  const prov = (provider || 'gnmath').toLowerCase().trim();
  let baseCatalog = gnmathCatalog;

  if (prov === 'gnmath') {
    baseCatalog = gnmathCatalog;
  } else if (prov === 'ckv' || prov === 'chickenkingsvault') {
    baseCatalog = ckvCatalog;
  } else if (prov === 'selenite') {
    baseCatalog = seleniteCatalog;
  } else if (prov === 'seraph') {
    baseCatalog = seraphCatalog;
  } else if (prov === 'truffled') {
    baseCatalog = truffledCatalog;
  } else if (prov === 'velara') {
    baseCatalog = velaraCatalog;
  } else if (prov === 'ugs') {
    baseCatalog = ugsCatalog;
  } else if (prov === 'wasmrip') {
    baseCatalog = await getWasmRipCatalog();
  } else if (prov === 'all') {
    baseCatalog = [
      ...gnmathCatalog,
      ...ckvCatalog,
      ...seleniteCatalog,
      ...seraphCatalog,
      ...truffledCatalog,
      ...velaraCatalog,
      ...ugsCatalog
    ];
  }

  let filtered = baseCatalog;

  if (group) {
    filtered = filtered.filter(g => (g.group || '').toLowerCase() === group.toLowerCase());
  } else if (source && source !== 'all') {
    filtered = filtered.filter(g => (g.source || '').toLowerCase() === source.toLowerCase());
  }

  if (subtab) {
    filtered = filtered.filter(g => (g.subtab || '').toLowerCase() === subtab.toLowerCase());
  }

  if (q) {
    const term = q.toLowerCase();
    filtered = filtered.filter(g =>
      (g.name || '').toLowerCase().includes(term) ||
      (g.subtab || '').toLowerCase().includes(term) ||
      (g.fileName || '').toLowerCase().includes(term) ||
      (g.title || '').toLowerCase().includes(term)
    );
  }

  const total = filtered.length;
  const p = Math.max(1, parseInt(page, 10) || 1);
  const l = Math.min(8000, Math.max(1, parseInt(limit, 10) || 4000));
  const start = (p - 1) * l;
  const items = filtered.slice(start, start + l);

  res.json({
    provider: prov,
    total,
    page: p,
    limit: l,
    totalPages: Math.ceil(total / l),
    items
  });
});

app.get('/api/cloud-games', async (req, res) => {
  const { q = '', tag = '' } = req.query;
  try {
    let filtered = await fetchAstraCloudGames();

    if (tag) {
      filtered = filtered.filter(g => Array.isArray(g.tags) && g.tags.some(t => t.toLowerCase() === tag.toLowerCase()));
    }

    if (q) {
      const term = q.toLowerCase();
      filtered = filtered.filter(g => (g.name || '').toLowerCase().includes(term) || (g.provider || '').toLowerCase().includes(term));
    }

    return res.json({ total: filtered.length, items: filtered });
  } catch (err) {
    return res.status(502).json({ total: 0, items: [], error: err.message });
  }
});

app.get('/api/webports', (req, res) => {
  const { q = '' } = req.query;
  let filtered = webportsCatalog;

  if (q) {
    const term = q.toLowerCase();
    filtered = filtered.filter(g => (g.name || '').toLowerCase().includes(term) || (g.description || '').toLowerCase().includes(term));
  }

  res.json({ total: filtered.length, items: filtered });
});

// Serve downloaded UGS HTML5, Flash & Emulated game files (with CDN + Google Drive fallback)
app.get('/ugs-files/:file', async (req, res) => {
  const rawFile = req.params.file || '';
  const safeFile = path.basename(rawFile);
  const localPath = path.join(__dirname, 'public', 'ugs-files', safeFile);

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');

  if (fs.existsSync(localPath)) {
    return res.sendFile(localPath);
  }

  const matchEntry = gamesCatalog.find(g => g.fileName === safeFile || g.origFileName === rawFile);
  const targetOrig = matchEntry?.origFileName || rawFile;

  // Fallback 1: Fetch from bubbls/ugs-singlefile CDN or GitHub raw
  try {
    const cdnUrl = `https://cdn.jsdelivr.net/gh/bubbls/ugs-singlefile/UGS-Files/${encodeURIComponent(targetOrig)}`;
    const cdnRes = await fetch(cdnUrl);
    if (cdnRes.ok) {
      const html = await cdnRes.text();
      return res.send(html);
    }
    const rawGhUrl = `https://raw.githubusercontent.com/bubbls/ugs-singlefile/main/UGS-Files/${encodeURIComponent(targetOrig)}`;
    const rawRes = await fetch(rawGhUrl);
    if (rawRes.ok) {
      const html = await rawRes.text();
      return res.send(html);
    }
  } catch (e) {}

  // Fallback 2: Fetch from Google Drive if driveId provided or found in catalog
  const driveId = req.query.driveId || matchEntry?.driveId;
  if (driveId) {
    try {
      const driveUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`;
      const driveRes = await fetch(driveUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (driveRes.ok) {
        const html = await driveRes.text();
        return res.send(html);
      }
    } catch (e) {}
  }

  res.status(404).send('<html><body style="background:#050811;color:#fff;font-family:Inter,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">Game file not found</body></html>');
});

// Reverse proxy for game assets, cloud covers & cloud streaming (No placeholder controllers - real images only)
function proxyBikesenseAsset(req, res) {
  const cleanPath = req.originalUrl || req.url || '';
  const isImageOrCover = cleanPath.includes('cover') || cleanPath.includes('gameimages') || cleanPath.endsWith('.jpg') || cleanPath.endsWith('.png') || cleanPath.endsWith('.webp');

  if (isImageOrCover) {
    const fn = path.basename(cleanPath);
    const rawName = fn.toLowerCase().replace(/\.[^/.]+$/, '').replace(/[-_]/g, '');
    
    // Direct authentic game icon mirrors for top games
    if (rawName.includes('slope')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/slope/slope4.jpeg');
    if (rawName.includes('geometry') || rawName.includes('geodash')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/geometrydash/icon.png');
    if (rawName.includes('drivemad')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/drivemad/icons/icon-192.png');
    if (rawName.includes('crossy')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/crossyroad/crossyroad.png');
    if (rawName.includes('basketball') || rawName.includes('basketstar')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/basketball-stars/icon.png');
    if (rawName.includes('bitlife')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/bitlife/bitlife.png');
    if (rawName.includes('fnaf') || rawName.includes('fivenight')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/fnaf/splash.jpg');
    if (rawName.includes('motox3m') || rawName.includes('moto')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/motox3m/splash.jpg');
    if (rawName.includes('run3')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/run3/icon.jpeg');
    if (rawName.includes('tunnelrush')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/tunnelrush/tunnel.jpg');
    if (rawName.includes('2048')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/2048/icon.png');
    if (rawName.includes('retrobowl')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/retrobowl/img/icon.jpg');
    if (rawName.includes('subway') || rawName.includes('surfers')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/subwaysurfers/img/splash.jpg');
    if (rawName.includes('cluster') || rawName.includes('clusterrush')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/clusterrush/icon.png');
    if (rawName.includes('superhot')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/superhot/icon.png');
    if (rawName.includes('monkeymart')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/monkeymart/icon.png');
    if (rawName.includes('cookieclicker')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/cookieclicker/img/icon.png');
    if (rawName.includes('1v1')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/1v1lol/icon.png');
    if (rawName.includes('smashkarts')) return res.redirect(302, 'https://cdn.jsdelivr.net/gh/selenite-cc/selenite-old@master/smashkarts/icon.png');

    if (cleanPath.includes('ckv/gameimages/')) {
      return res.redirect(302, `https://cdn.jsdelivr.net/gh/WanoCapy/ChickenKingsVault@main/gameimages/${fn}`);
    }
    if (cleanPath.includes('seraph/covers/')) {
      return res.redirect(302, `https://cdn.jsdelivr.net/gh/gmshelf/seraph@main/covers/${fn}`);
    }

    // Direct Cloudflare edge cache redirection for all bikesense game artwork
    return res.redirect(302, `https://wsrv.nl/?url=https://bikesense.org${cleanPath}&w=300&h=300&fit=cover&output=webp`);
  }

  const targetUrl = `https://bikesense.org${cleanPath}`;
  const headers = {
    'User-Agent': req.headers['user-agent'] || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    'X-Midnight-Client': '1',
    'Referer': 'https://bikesense.org/'
  };
  if (req.headers['content-type']) {
    headers['Content-Type'] = req.headers['content-type'];
  }
  const options = {
    method: req.method,
    headers,
    timeout: 5000
  };

  const proxyReq = https.request(targetUrl, options, (proxyRes) => {
    const resHeaders = { ...proxyRes.headers };
    delete resHeaders['x-frame-options'];
    delete resHeaders['content-security-policy'];
    delete resHeaders['content-security-policy-report-only'];
    resHeaders['access-control-allow-origin'] = '*';
    res.writeHead(proxyRes.statusCode || 200, resHeaders);
    proxyRes.pipe(res);
  });

  proxyReq.setTimeout(5000, () => {
    proxyReq.destroy();
    if (!res.headersSent) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.status(404).end();
    }
  });

  proxyReq.on('error', () => {
    if (!res.headersSent) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.status(404).end();
    }
  });

  if (req.method !== 'GET' && req.method !== 'HEAD' && req.body) {
    const bodyStr = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    proxyReq.write(bodyStr);
  }
  proxyReq.end();
}

app.all('/games/v1/*', proxyBikesenseAsset);
app.all('/cloud-covers/*', proxyBikesenseAsset);
app.all('/cloud/v1/*', proxyBikesenseAsset);

// ==================== PROVIDER STREAMING PROXIES (GN-MATH, TRUFFLED, VELARA) ====================
app.get('/stream/velara/*', async (req, res) => {
  try {
    const sub = req.params[0];
    const target = `https://velara.cc/${sub}`;
    const upstream = await fetch(target, {
      headers: {
        'User-Agent': req.headers['user-agent'] || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    if (!upstream.ok) return res.status(upstream.status).send('Velara game asset not found');
    res.removeHeader('X-Frame-Options');
    res.removeHeader('Content-Security-Policy');
    res.setHeader('Access-Control-Allow-Origin', '*');
    const ct = upstream.headers.get('content-type') || 'text/html; charset=utf-8';
    res.setHeader('Content-Type', ct);
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.send(buf);
  } catch (e) {
    res.status(500).send('Velara proxy error: ' + e.message);
  }
});

app.get('/stream/truffled/*', async (req, res) => {
  try {
    const sub = req.params[0];
    const target = `https://truffled.lol/${sub}`;
    const upstream = await fetch(target, {
      headers: {
        'User-Agent': req.headers['user-agent'] || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    if (!upstream.ok) return res.status(upstream.status).send('Truffled game asset not found');
    res.removeHeader('X-Frame-Options');
    res.removeHeader('Content-Security-Policy');
    res.setHeader('Access-Control-Allow-Origin', '*');
    const ct = upstream.headers.get('content-type') || 'text/html; charset=utf-8';
    res.setHeader('Content-Type', ct);
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.send(buf);
  } catch (e) {
    res.status(500).send('Truffled proxy error: ' + e.message);
  }
});

app.get('/stream/gnmath/*', async (req, res) => {
  try {
    const sub = req.params[0];
    const target = `https://gn-math.github.io/html/${sub}`;
    const upstream = await fetch(target, {
      headers: {
        'User-Agent': req.headers['user-agent'] || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    if (!upstream.ok) return res.status(upstream.status).send('GN-Math game asset not found');
    res.removeHeader('X-Frame-Options');
    res.removeHeader('Content-Security-Policy');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const ct = upstream.headers.get('content-type') || 'text/html; charset=utf-8';
    res.setHeader('Content-Type', ct);
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.send(buf);
  } catch (e) {
    res.status(500).send('GN-Math proxy error: ' + e.message);
  }
});

async function streamUpstreamGame(targetUrl, res) {
  const upstream = await fetch(targetUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    },
    signal: AbortSignal.timeout(12000)
  });
  if (!upstream.ok) return res.status(upstream.status).send('Game asset not found');
  res.removeHeader('X-Frame-Options');
  res.removeHeader('Content-Security-Policy');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  const cleanPath = targetUrl.split('?')[0].split('#')[0].toLowerCase();
  let ct = upstream.headers.get('content-type') || '';
  if (!ct || ct.startsWith('text/plain') || ct.startsWith('application/octet-stream')) {
    if (cleanPath.endsWith('.html') || cleanPath.endsWith('.htm')) ct = 'text/html; charset=utf-8';
    else if (cleanPath.endsWith('.js') || cleanPath.endsWith('.mjs')) ct = 'application/javascript; charset=utf-8';
    else if (cleanPath.endsWith('.css')) ct = 'text/css; charset=utf-8';
    else if (cleanPath.endsWith('.wasm')) ct = 'application/wasm';
    else if (cleanPath.endsWith('.json')) ct = 'application/json; charset=utf-8';
    else if (cleanPath.endsWith('.svg')) ct = 'image/svg+xml';
  }
  res.setHeader('Content-Type', ct || 'text/html; charset=utf-8');
  const buf = Buffer.from(await upstream.arrayBuffer());
  return res.send(buf);
}

app.get('/stream/ckv/*', async (req, res) => {
  try {
    await streamUpstreamGame(`https://cdn.jsdelivr.net/gh/skibbsz/ChickenKingsVault@main/gamefiles/${req.params[0]}`, res);
  } catch (e) {
    res.status(500).send('CKV proxy error: ' + e.message);
  }
});

app.get('/stream/selenite/*', async (req, res) => {
  try {
    await streamUpstreamGame(`https://selenite.cc/${req.params[0]}`, res);
  } catch (e) {
    res.status(500).send('Selenite proxy error: ' + e.message);
  }
});

app.get('/stream/seraph/*', async (req, res) => {
  try {
    await streamUpstreamGame(`https://cdn.jsdelivr.net/gh/a456pur/seraph@main/games/${req.params[0]}`, res);
  } catch (e) {
    res.status(500).send('Seraph proxy error: ' + e.message);
  }
});

app.get('/stream/ugs/*', async (req, res) => {
  try {
    await streamUpstreamGame(`https://cdn.jsdelivr.net/gh/bubbls/ugs-singlefile@main/UGS-Files/${req.params[0]}`, res);
  } catch (e) {
    res.status(500).send('UGS proxy error: ' + e.message);
  }
});

// Tako Player Relay (/stream/* mounted after game proxies)
const TAKO_API_ORIGIN = 'https://tako.lyra.zip';
const TAKO_METHODS = ['GET', 'HEAD', 'POST'];
const TAKO_FORWARD_HEADERS = [
  'accept',
  'accept-language',
  'content-type',
  'if-modified-since',
  'if-none-match',
  'if-range',
  'range',
  'user-agent',
  'x-tako-embed-session'
];
const TAKO_PASS_BACK_HEADERS = [
  'accept-ranges',
  'cache-control',
  'content-language',
  'content-length',
  'content-range',
  'content-security-policy',
  'content-type',
  'etag',
  'last-modified',
  'referrer-policy',
  'retry-after',
  'vary',
  'x-content-type-options'
];

async function handleTakoProxy(req, res) {
  if (!TAKO_METHODS.includes(req.method)) {
    res.setHeader('Allow', TAKO_METHODS.join(', '));
    return res.status(405).end();
  }
  const takoKey = String(process.env.TAKO_KEY || '').trim();
  if (!takoKey) {
    return res.status(503).send('Tako relay not configured');
  }

  const headers = {
    'x-tako-proxy': takoKey,
    'accept-encoding': 'identity'
  };
  const fwdIp = String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.ip || '').split(',')[0].trim();
  if (fwdIp) headers['x-tako-viewer-ip'] = fwdIp;

  try {
    const tok = extractBearerToken(req);
    if (tok && pgDb.isDbConfigured()) {
      const u = await pgDb.findSessionUser(tok);
      if (u?.id) headers['x-tako-viewer'] = String(u.id).replace(/\s+/g, '').slice(0, 128);
    }
  } catch {}

  for (const name of TAKO_FORWARD_HEADERS) {
    const val = req.headers[name];
    if (val) headers[name] = Array.isArray(val) ? val.join(', ') : String(val);
  }

  let body;
  if (req.method === 'POST') {
    if (Buffer.isBuffer(req.rawBody)) {
      body = req.rawBody;
    } else if (req.body !== undefined) {
      body = Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body), 'utf8');
    }
    if (body && body.byteLength > 256 * 1024) {
      return res.status(413).end();
    }
  }

  const ac = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) ac.abort();
  });

  try {
    const targetUrl = new URL(req.originalUrl, TAKO_API_ORIGIN);
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body,
      redirect: 'manual',
      signal: ac.signal
    });

    if (upstream.status >= 300 && upstream.status < 400 && upstream.status !== 304) {
      const location = upstream.headers.get('location') || '';
      if (!location.startsWith('/stream/embed/')) {
        return res.status(502).end();
      }
      res.setHeader('Location', location);
    }

    res.status(upstream.status);
    for (const name of TAKO_PASS_BACK_HEADERS) {
      const val = upstream.headers.get(name);
      if (val) res.setHeader(name, val);
    }
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

    const shared = req.path.startsWith('/stream/assets/') || req.path.startsWith('/stream/!cover!/');
    const cc = upstream.headers.get('cache-control') || '';
    if (!shared && !/no-store/i.test(cc)) {
      res.setHeader('Cache-Control', 'private, no-cache');
    }

    if (req.method === 'HEAD' || !upstream.body) {
      return res.end();
    }
    const nodeStream = Readable.fromWeb(upstream.body);
    nodeStream.on('error', () => {
      if (!res.writableEnded) res.end();
    });
    return nodeStream.pipe(res);
  } catch {
    if (!res.headersSent) return res.status(502).end();
    return res.end();
  }
}

app.all('/stream/*', handleTakoProxy);

// ==================== DISCORD-STYLE REAL-TIME CHAT & SHOP API ====================
app.get('/api/chat/channels', (req, res) => {
  res.json({
    server: chatData.server || { name: 'Midnight', membersCount: 1420 },
    categories: chatData.categories || [],
    roles: chatData.roles || {}
  });
});

app.get('/api/chat/messages', (req, res) => {
  const channelId = req.query.channel || 'general';
  const msgs = chatData.messages[channelId] || [];
  res.json({ channel: channelId, messages: msgs.slice(-100) });
});

app.post('/api/chat/messages', (req, res) => {
  const { channelId = 'general', username = '', text = '', replyTo = null, avatar = null, image = null, watchParty = null } = req.body;
  const cleanUser = String(username || '').trim().toLowerCase();
  if (!cleanUser || cleanUser === 'guest' || cleanUser === 'anonymous') {
    return res.status(401).json({ error: 'You must be signed in to send messages in chat.' });
  }

  if (!text.trim() && !image && !watchParty) {
    return res.status(400).json({ error: 'Message cannot be empty' });
  }

  // Check ban
  const isBanned = (chatData.bannedUsers || []).some(b => b.username?.toLowerCase() === cleanUser);
  if (isBanned) {
    return res.status(403).json({ error: 'Your account is banned from chatting.' });
  }

  // Channel permission check: rules, announcements, applications, or readOnly
  const lockedChannels = ['rules', 'announcements', 'applications'];
  if (lockedChannels.includes(channelId.toLowerCase())) {
    const isOwner = ['omar murad', 'omar', 'ktxoj'].some(o => cleanUser.includes(o));
    const userRole = String((chatData.roles && chatData.roles[username]) || (isOwner ? 'owner' : 'verified')).toLowerCase();
    const staffRoles = ['owner', 'manager', 'co-owner', 'admin', 'sr. mod', 'mod'];
    if (!isOwner && !staffRoles.includes(userRole)) {
      return res.status(403).json({ error: 'Only Manager and above can post in this channel.' });
    }
  }

  if (!chatData.messages[channelId]) {
    chatData.messages[channelId] = [];
  }

  // Role detection
  const isOwner = ['omar murad', 'omar', 'ktxoj'].some(o => cleanUser.includes(o));
  const role = (chatData.roles && chatData.roles[username]) || (isOwner ? 'owner' : 'verified');

  const msgObj = {
    id: 'm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    channelId,
    username,
    role,
    avatar: avatar || null,
    text: text.trim(),
    image: image || null,
    replyTo: replyTo || null,
    timestamp: new Date().toISOString()
  };

  chatData.messages[channelId].push(msgObj);
  if (chatData.messages[channelId].length > 300) {
    chatData.messages[channelId] = chatData.messages[channelId].slice(-300);
  }

  // Economy: +5 coins per message
  if (!chatData.userCoins) chatData.userCoins = {};
  chatData.userCoins[username] = (chatData.userCoins[username] || 0) + 5;

  // Streak tracking
  if (!chatData.userStreaks) chatData.userStreaks = {};
  const today = new Date().toISOString().slice(0, 10);
  const streakInfo = chatData.userStreaks[username] || { streak: 1, lastActiveDate: today };
  if (streakInfo.lastActiveDate !== today) {
    streakInfo.streak = (streakInfo.streak || 0) + 1;
    streakInfo.lastActiveDate = today;
    chatData.userStreaks[username] = streakInfo;
  }

  // Persist asynchronously
  fs.writeFile(path.join(__dirname, 'data', 'chat.json'), JSON.stringify(chatData, null, 2), () => {});

  res.json({
    success: true,
    message: msgObj,
    coins: chatData.userCoins[username],
    streak: streakInfo.streak
  });
});

app.post('/api/chat/roles', (req, res) => {
  const { actor = '', targetUser = '', newRole = 'Member' } = req.body;
  // Strict Permission: Only Owner can assign roles
  const actorRole = chatData.roles[actor] || (actor.toLowerCase().includes('omar') ? 'Owner' : '');
  if (actorRole !== 'Owner') {
    return res.status(403).json({ error: 'Permission denied: Only the Owner can modify server roles.' });
  }

  if (!chatData.roles) chatData.roles = {};
  chatData.roles[targetUser] = newRole;
  fs.writeFile(path.join(__dirname, 'data', 'chat.json'), JSON.stringify(chatData, null, 2), () => {});
  res.json({ success: true, targetUser, role: newRole });
});

app.post('/api/chat/ban', (req, res) => {
  const { actor = '', targetUser = '', reason = 'Violation of server rules' } = req.body;
  const actorRole = chatData.roles[actor] || (actor.toLowerCase().includes('omar') ? 'Owner' : '');
  if (actorRole !== 'Owner') {
    return res.status(403).json({ error: 'Permission denied: Only the Owner can ban users.' });
  }

  if (!chatData.bannedUsers) chatData.bannedUsers = [];
  if (!chatData.bannedDevices) chatData.bannedDevices = [];
  if (!chatData.bannedUsers.some(b => b.username?.toLowerCase() === targetUser.toLowerCase())) {
    chatData.bannedUsers.push({ username: targetUser, reason, date: new Date().toISOString() });
    chatData.bannedDevices.push({ username: targetUser, ip: req.ip, date: new Date().toISOString() });
    fs.writeFile(path.join(__dirname, 'data', 'chat.json'), JSON.stringify(chatData, null, 2), () => {});
  }
  res.json({ success: true, banned: targetUser });
});

app.post('/api/chat/timeout', (req, res) => {
  const { actor = '', targetUser = '', durationSeconds = 300, reason = 'Timed out by Staff' } = req.body;
  const isActorStaff = ['omar murad', 'omar', 'ktxoj'].some(o => actor.toLowerCase().includes(o)) ||
    ['owner', 'co-owner', 'admin', 'mod'].includes((chatData.roles?.[actor] || '').toLowerCase());
  if (!isActorStaff) return res.status(403).json({ error: 'Permission denied' });

  if (!chatData.timeouts) chatData.timeouts = {};
  const expiresAt = Date.now() + (parseInt(durationSeconds, 10) * 1000);
  chatData.timeouts[targetUser] = { expiresAt, reason, actor };
  fs.writeFile(path.join(__dirname, 'data', 'chat.json'), JSON.stringify(chatData, null, 2), () => {});
  res.json({ success: true, targetUser, expiresAt });
});

app.post('/api/chat/warn', (req, res) => {
  const { actor = '', targetUser = '', reason = 'Rule violation' } = req.body;
  const isActorStaff = ['omar murad', 'omar', 'ktxoj'].some(o => actor.toLowerCase().includes(o)) ||
    ['owner', 'co-owner', 'admin', 'mod'].includes((chatData.roles?.[actor] || '').toLowerCase());
  if (!isActorStaff) return res.status(403).json({ error: 'Permission denied' });

  if (!chatData.warns) chatData.warns = {};
  if (!chatData.warns[targetUser]) chatData.warns[targetUser] = [];
  chatData.warns[targetUser].push({ reason, actor, date: new Date().toISOString() });
  fs.writeFile(path.join(__dirname, 'data', 'chat.json'), JSON.stringify(chatData, null, 2), () => {});
  res.json({ success: true, targetUser, warnCount: chatData.warns[targetUser].length });
});

app.post('/api/chat/kick', (req, res) => {
  const { actor = '', targetUser = '', reason = 'Kicked by Staff' } = req.body;
  const isActorStaff = ['omar murad', 'omar', 'ktxoj'].some(o => actor.toLowerCase().includes(o)) ||
    ['owner', 'co-owner', 'admin'].includes((chatData.roles?.[actor] || '').toLowerCase());
  if (!isActorStaff) return res.status(403).json({ error: 'Permission denied' });

  res.json({ success: true, kicked: targetUser, canRejoin: true });
});

app.delete('/api/chat/messages/:id', (req, res) => {
  const msgId = req.params.id;
  let deleted = false;
  if (chatData.messages) {
    for (const ch of Object.keys(chatData.messages)) {
      const idx = chatData.messages[ch].findIndex(m => m.id === msgId);
      if (idx !== -1) {
        chatData.messages[ch].splice(idx, 1);
        deleted = true;
        break;
      }
    }
  }
  if (deleted) {
    fs.writeFile(path.join(__dirname, 'data', 'chat.json'), JSON.stringify(chatData, null, 2), () => {});
    return res.json({ success: true, deleted: msgId });
  }
  res.status(404).json({ error: 'Message not found' });
});

app.get('/api/chat/stats', (req, res) => {
  const username = req.query.username || 'Guest';
  const coins = (chatData.userCoins && chatData.userCoins[username]) !== undefined ? chatData.userCoins[username] : 136;
  const streak = (chatData.userStreaks && chatData.userStreaks[username]) || 1;
  const isOwner = ['omar murad', 'omar', 'ktxoj'].some(o => username.toLowerCase().includes(o));
  const role = (chatData.roles && chatData.roles[username]) || (isOwner ? 'owner' : 'verified');
  const inventory = (chatData.inventory && chatData.inventory[username]) || [];
  res.json({ username, coins, streak, role, inventory });
});

// Friends & Groups API
app.get('/api/chat/friends', (req, res) => {
  const user = String(req.query.username || '').trim();
  if (!user) return res.json({ friends: [], requests: [] });
  if (!chatData.friends) chatData.friends = {};
  if (!chatData.friendRequests) chatData.friendRequests = {};
  res.json({
    friends: chatData.friends[user] || [],
    requests: chatData.friendRequests[user] || []
  });
});

app.post('/api/chat/friend-request', (req, res) => {
  const { from = '', to = '' } = req.body;
  if (!from || !to || from.toLowerCase() === to.toLowerCase()) {
    return res.status(400).json({ error: 'Invalid user for friend request' });
  }
  if (!chatData.friendRequests) chatData.friendRequests = {};
  if (!chatData.friendRequests[to]) chatData.friendRequests[to] = [];
  if (!chatData.friendRequests[to].includes(from)) {
    chatData.friendRequests[to].push(from);
    fs.writeFile(path.join(__dirname, 'data', 'chat.json'), JSON.stringify(chatData, null, 2), () => {});
  }
  res.json({ success: true, pending: true });
});

app.post('/api/chat/friend-accept', (req, res) => {
  const { username = '', friend = '' } = req.body;
  if (!username || !friend) return res.status(400).json({ error: 'Missing usernames' });
  if (!chatData.friends) chatData.friends = {};
  if (!chatData.friendRequests) chatData.friendRequests = {};

  if (!chatData.friends[username]) chatData.friends[username] = [];
  if (!chatData.friends[friend]) chatData.friends[friend] = [];

  if (!chatData.friends[username].includes(friend)) chatData.friends[username].push(friend);
  if (!chatData.friends[friend].includes(username)) chatData.friends[friend].push(username);

  if (chatData.friendRequests[username]) {
    chatData.friendRequests[username] = chatData.friendRequests[username].filter(f => f.toLowerCase() !== friend.toLowerCase());
  }

  // Create initial DM channel if none exists
  const dmId = 'dm_' + [username, friend].sort().join('_').toLowerCase();
  if (!chatData.directMessages) chatData.directMessages = {};
  if (!chatData.directMessages[dmId]) chatData.directMessages[dmId] = [];

  fs.writeFile(path.join(__dirname, 'data', 'chat.json'), JSON.stringify(chatData, null, 2), () => {});
  res.json({ success: true, dmId });
});

app.post('/api/chat/friend-decline', (req, res) => {
  const { username = '', friend = '' } = req.body;
  if (chatData.friendRequests && chatData.friendRequests[username]) {
    chatData.friendRequests[username] = chatData.friendRequests[username].filter(f => f.toLowerCase() !== friend.toLowerCase());
    fs.writeFile(path.join(__dirname, 'data', 'chat.json'), JSON.stringify(chatData, null, 2), () => {});
  }
  res.json({ success: true });
});

// DM conversations and groups list
app.get('/api/chat/dms', (req, res) => {
  const username = String(req.query.username || '').trim();
  if (!username) return res.json({ dms: [], groups: [] });
  if (!chatData.directMessages) chatData.directMessages = {};
  if (!chatData.groups) chatData.groups = {};

  const dms = [];
  const lowerUser = username.toLowerCase();
  for (const [dmKey, msgs] of Object.entries(chatData.directMessages)) {
    if (dmKey.startsWith('dm_')) {
      const parts = dmKey.slice(3).split('_');
      if (parts.includes(lowerUser)) {
        const otherUser = parts.find(p => p !== lowerUser) || parts[0];
        const lastMsg = msgs[msgs.length - 1] || null;
        dms.push({
          id: dmKey,
          type: 'dm',
          withUser: otherUser,
          unreadCount: msgs.filter(m => m.username && m.username.toLowerCase() !== lowerUser && !m.read).length,
          lastMessage: lastMsg ? { text: lastMsg.text, time: lastMsg.timestamp, from: lastMsg.username } : null
        });
      }
    }
  }

  const groups = [];
  for (const [gid, g] of Object.entries(chatData.groups)) {
    if (Array.isArray(g.members) && g.members.some(m => m.toLowerCase() === lowerUser)) {
      const lastMsg = (g.messages && g.messages[g.messages.length - 1]) || null;
      groups.push({
        id: gid,
        type: 'group',
        name: g.name,
        members: g.members,
        lastMessage: lastMsg ? { text: lastMsg.text, time: lastMsg.timestamp, from: lastMsg.username } : null
      });
    }
  }

  res.json({ dms, groups });
});

// Create group
app.post('/api/chat/group-create', (req, res) => {
  const { name = '', creator = '', members = [] } = req.body;
  if (!name.trim() || !creator) return res.status(400).json({ error: 'Group name and creator required' });
  if (!chatData.groups) chatData.groups = {};

  const allMembers = Array.from(new Set([creator, ...members]));
  const groupId = 'group_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  chatData.groups[groupId] = {
    id: groupId,
    name: name.trim(),
    createdBy: creator,
    members: allMembers,
    messages: []
  };

  fs.writeFile(path.join(__dirname, 'data', 'chat.json'), JSON.stringify(chatData, null, 2), () => {});
  res.json({ success: true, group: chatData.groups[groupId] });
});

// DM or Group message query and post
app.get('/api/chat/dm-messages', (req, res) => {
  const { id = '' } = req.query;
  if (!id) return res.json({ messages: [] });
  if (id.startsWith('dm_')) {
    const msgs = (chatData.directMessages && chatData.directMessages[id]) || [];
    return res.json({ messages: msgs });
  } else if (id.startsWith('group_')) {
    const g = (chatData.groups && chatData.groups[id]);
    return res.json({ messages: g?.messages || [] });
  }
  res.json({ messages: [] });
});

app.post('/api/chat/dm-message', (req, res) => {
  const { id = '', username = '', text = '', avatar = '', image = null } = req.body;
  const cleanUser = String(username || '').trim().toLowerCase();
  if (!cleanUser || cleanUser === 'guest' || cleanUser === 'anonymous') {
    return res.status(401).json({ error: 'You must be signed in to send DMs.' });
  }
  if (!text.trim() && !image) return res.status(400).json({ error: 'Message cannot be empty' });

  const msgObj = {
    id: 'dm_m_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    username,
    avatar: avatar || null,
    text: text.trim(),
    image: image || null,
    timestamp: new Date().toISOString()
  };

  if (id.startsWith('dm_')) {
    if (!chatData.directMessages) chatData.directMessages = {};
    if (!chatData.directMessages[id]) chatData.directMessages[id] = [];
    chatData.directMessages[id].push(msgObj);
  } else if (id.startsWith('group_')) {
    if (!chatData.groups) chatData.groups = {};
    if (chatData.groups[id]) {
      if (!chatData.groups[id].messages) chatData.groups[id].messages = [];
      chatData.groups[id].messages.push(msgObj);
    }
  }

  fs.writeFile(path.join(__dirname, 'data', 'chat.json'), JSON.stringify(chatData, null, 2), () => {});
  res.json({ success: true, message: msgObj });
});

// Real Recruiters API
app.get('/api/chat/recruiters', (req, res) => {
  const username = String(req.query.username || '').trim();
  const joinedCount = (chatData.recruiters && chatData.recruiters[username]?.joined) || 0;
  const rewardedCount = (chatData.recruiters && chatData.recruiters[username]?.rewarded) || 0;

  const topList = [];
  if (chatData.recruiters) {
    for (const [uname, stat] of Object.entries(chatData.recruiters)) {
      if (stat.joined > 0) topList.push({ name: uname, count: stat.joined });
    }
    topList.sort((a, b) => b.count - a.count);
  }

  res.json({
    joined: joinedCount,
    rewarded: rewardedCount,
    topRecruiters: topList.slice(0, 5)
  });
});

// Real Server Members List API
app.get('/api/chat/members', (req, res) => {
  const defaultStaff = [
    { username: 'Omar Murad', role: 'owner', status: 'online', streak: 14, title: 'Celestial', avatar: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=100&h=100&fit=crop', activity: 'Managing Midnight' },
    { username: 'balagz', role: 'manager', status: 'online', streak: 12, title: 'Recruiter', avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&h=100&fit=crop', activity: 'Playing Slope' },
    { username: 'lyricsogoatedd', role: 'admin', status: 'online', streak: 9, title: 'Touch Grass', avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=100&h=100&fit=crop', activity: 'Listening to Music' },
    { username: 'owedog', role: 'sr. mod', status: 'idle', streak: 8, title: '67', avatar: 'https://images.unsplash.com/photo-1527980965255-d3b416303d12?w=100&h=100&fit=crop', activity: 'Watching Interstellar' },
    { username: 'la midnight', role: 'mod', status: 'online', streak: 7, title: 'Night Owl', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop', activity: 'Streaming in VC' }
  ];

  const members = [...defaultStaff];

  if (chatData.roles) {
    for (const [uname, rname] of Object.entries(chatData.roles)) {
      if (!members.some(m => m.username.toLowerCase() === uname.toLowerCase())) {
        members.push({
          username: uname,
          role: rname,
          status: 'online',
          streak: (chatData.userStreaks && chatData.userStreaks[uname]) || 1,
          title: 'Member',
          avatar: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=100&h=100&fit=crop',
          activity: 'Browsing Midnight'
        });
      }
    }
  }

  if (chatData.userCoins) {
    for (const uname of Object.keys(chatData.userCoins)) {
      if (uname === 'Guest') continue;
      if (!members.some(m => m.username.toLowerCase() === uname.toLowerCase())) {
        members.push({
          username: uname,
          role: (chatData.roles && chatData.roles[uname]) || 'verified',
          status: 'online',
          streak: (chatData.userStreaks && chatData.userStreaks[uname]) || 1,
          title: 'Member',
          avatar: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=100&h=100&fit=crop',
          activity: 'Active on site'
        });
      }
    }
  }

  res.json({ members });
});


app.get('/api/shop/items', (req, res) => {
  res.json(shopData);
});

app.post('/api/shop/buy', (req, res) => {
  const { username = 'Guest', itemId = '' } = req.body;
  if (!chatData.userCoins) chatData.userCoins = {};
  if (!chatData.inventory) chatData.inventory = {};

  const currentCoins = chatData.userCoins[username] !== undefined ? chatData.userCoins[username] : 136;
  const allItems = [
    ...(shopData.colours || []),
    ...(shopData.effects || []),
    ...(shopData.titles || []),
    ...(shopData.titleColours || []),
    ...(shopData.backgrounds || []),
    ...(shopData.boosts || [])
  ];
  const item = allItems.find(i => i.id === itemId);
  if (!item) return res.status(404).json({ error: 'Shop item not found' });

  if (currentCoins < item.price) {
    return res.status(400).json({ error: `Not enough coins. Need ${item.price}, you have ${currentCoins}. Chat in channels to earn more!` });
  }

  chatData.userCoins[username] = currentCoins - item.price;
  if (!chatData.inventory[username]) chatData.inventory[username] = [];
  if (!chatData.inventory[username].includes(itemId)) {
    chatData.inventory[username].push(itemId);
  }

  fs.writeFile(path.join(__dirname, 'data', 'chat.json'), JSON.stringify(chatData, null, 2), () => {});
  res.json({ success: true, item, remainingCoins: chatData.userCoins[username], inventory: chatData.inventory[username] });
});

// ==================== YOUTUBE PROXIED ENGINE (INNERTUBE DIRECT - NO PIPED / NO INVIDIOUS) ====================
async function callYouTubeSearch(query = 'trending', customParams = null) {
  const bodyPayload = {
    context: { client: { clientName: 'WEB', clientVersion: '2.20240101.00.00', hl: 'en', gl: 'US' } },
    query
  };
  if (customParams) {
    bodyPayload.params = customParams;
  }

  const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    },
    body: JSON.stringify(bodyPayload)
  });
  const data = await res.json();
  const contents = data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];

  const videos = [];
  const shorts = [];
  const channels = [];
  const seenVideos = new Set();
  const seenShorts = new Set();

  for (const section of contents) {
    const items = section.itemSectionRenderer?.contents || [];
    for (const it of items) {
      if (it.videoRenderer) {
        const v = it.videoRenderer;
        const vidId = v.videoId;
        if (!vidId) continue;
        const title = v.title?.runs?.map(r => r.text).join('') || v.title?.simpleText || 'Untitled';
        const channelTitle = v.ownerText?.runs?.[0]?.text || 'Unknown Channel';
        const channelId = v.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId || '';
        const channelAvatar = v.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.thumbnail?.thumbnails?.[0]?.url || '';
        const views = v.viewCountText?.simpleText || v.shortViewCountText?.simpleText || '';
        const duration = v.lengthText?.simpleText || '';
        const publishedTime = v.publishedTimeText?.simpleText || '';
        const thumb = v.thumbnail?.thumbnails?.slice(-1)[0]?.url || `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`;

        const isShortDuration = duration && /^[0-0]:\d\d$/.test(duration);
        const isShortTitle = /#shorts?\b/i.test(title);

        if (isShortDuration || isShortTitle) {
          if (!seenShorts.has(vidId)) {
            seenShorts.add(vidId);
            shorts.push({
              id: vidId,
              title,
              views: views || 'Short',
              thumbnail: thumb
            });
          }
        } else {
          if (!seenVideos.has(vidId)) {
            seenVideos.add(vidId);
            videos.push({
              id: vidId,
              title,
              channelTitle,
              channelId,
              channelAvatar: channelAvatar.startsWith('//') ? 'https:' + channelAvatar : channelAvatar,
              views,
              duration,
              publishedTime,
              thumbnail: thumb
            });
          }
        }
      } else if (it.channelRenderer) {
        const c = it.channelRenderer;
        const channelId = c.channelId;
        if (!channelId) continue;
        const title = c.title?.simpleText || '';
        const handle = c.subscriberCountText?.simpleText || '';
        const subscribers = c.videoCountText?.simpleText || '';
        const avatar = c.thumbnail?.thumbnails?.slice(-1)[0]?.url || '';
        const description = c.descriptionSnippet?.runs?.map(r => r.text).join('') || '';

        channels.push({
          id: channelId,
          title,
          handle,
          subscribers,
          avatar: avatar.startsWith('//') ? 'https:' + avatar : avatar,
          description
        });
      } else if (it.reelShelfRenderer) {
        const reelItems = it.reelShelfRenderer?.items || [];
        for (const r of reelItems) {
          const item = r.reelItemRenderer;
          if (item?.videoId && !seenShorts.has(item.videoId)) {
            seenShorts.add(item.videoId);
            const thumb = item.thumbnail?.thumbnails?.slice(-1)[0]?.url || `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`;
            shorts.push({
              id: item.videoId,
              title: item.headline?.simpleText || 'YouTube Short',
              views: item.viewCountText?.simpleText || 'Short',
              thumbnail: thumb
            });
          }
        }
      }
    }
  }

  // Also extract shorts by looking for /shorts/ links if not enough
  if (shorts.length < 8) {
    const rawText = JSON.stringify(data);
    const shortMatches = [...rawText.matchAll(/\"url\":\"\/shorts\/([a-zA-Z0-9_-]{11})\"/g)];
    for (const m of shortMatches) {
      const sId = m[1];
      if (seenShorts.has(sId)) continue;
      seenShorts.add(sId);
      shorts.push({
        id: sId,
        title: 'YouTube Short',
        views: 'Short',
        thumbnail: `https://i.ytimg.com/vi/${sId}/hqdefault.jpg`
      });
      if (shorts.length >= 8) break;
    }
  }

  return { query, videos, shorts: shorts.slice(0, 8), channels };
}

async function callYouTubeChannel(browseId) {
  const res = await fetch('https://www.youtube.com/youtubei/v1/browse?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    },
    body: JSON.stringify({
      context: { client: { clientName: 'WEB', clientVersion: '2.20240101.00.00', hl: 'en', gl: 'US' } },
      browseId
    })
  });
  const data = await res.json();

  const title = data.metadata?.channelMetadataRenderer?.title || 'YouTube Channel';
  const avatar = data.metadata?.channelMetadataRenderer?.avatar?.thumbnails?.[0]?.url || '';
  const description = data.metadata?.channelMetadataRenderer?.description || '';
  const banner = data.header?.c4TabbedHeaderRenderer?.banner?.thumbnails?.slice(-1)[0]?.url ||
                 data.header?.pageHeaderRenderer?.content?.pageHeaderViewModel?.banner?.imageBannerViewModel?.image?.sources?.slice(-1)[0]?.url || '';

  // Recursively extract real video renderers with their actual titles, views, and thumbnails
  const videos = [];
  const seenVids = new Set();

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    const vId = node.videoId;
    if (vId && typeof vId === 'string' && vId.length === 11 && !seenVids.has(vId)) {
      let t = '';
      if (node.title?.runs) t = node.title.runs.map(r => r.text).join('');
      else if (node.title?.simpleText) t = node.title.simpleText;
      else if (node.headline?.simpleText) t = node.headline.simpleText;
      else if (typeof node.title === 'string') t = node.title;

      if (t && t.trim() && !t.includes('Channel Video')) {
        seenVids.add(vId);
        const views = node.viewCountText?.simpleText || node.shortViewCountText?.simpleText || (node.viewCountText?.runs ? node.viewCountText.runs.map(r => r.text).join('') : 'Video');
        const thumb = node.thumbnail?.thumbnails?.slice(-1)[0]?.url || `https://i.ytimg.com/vi/${vId}/hqdefault.jpg`;
        videos.push({
          id: vId,
          title: t.trim(),
          channelTitle: title,
          channelId: browseId,
          channelAvatar: avatar.startsWith('//') ? 'https:' + avatar : avatar,
          views,
          thumbnail: thumb.startsWith('//') ? 'https:' + thumb : thumb
        });
      }
    }
    for (const k of Object.keys(node)) {
      walk(node[k]);
    }
  }

  walk(data);

  // If the browse payload didn't yield enough direct video renderers, fallback to channel search
  if (videos.length < 4 && title && title !== 'YouTube Channel') {
    try {
      const searchData = await callYouTubeSearch(title, 'EgIQAQ%3D%3D');
      if (searchData.videos && searchData.videos.length > 0) {
        for (const sv of searchData.videos) {
          if (!seenVids.has(sv.id)) {
            seenVids.add(sv.id);
            videos.push({
              ...sv,
              channelTitle: title
            });
            if (videos.length >= 24) break;
          }
        }
      }
    } catch (e) {}
  }

  return {
    id: browseId,
    title,
    avatar: avatar.startsWith('//') ? 'https:' + avatar : avatar,
    banner: banner.startsWith('//') ? 'https:' + banner : banner,
    description,
    videos: videos.slice(0, 24)
  };
}

app.get('/api/youtube/search', async (req, res) => {
  const q = req.query.q || 'top popular videos';
  const type = req.query.type;
  let params = null;
  if (type === 'videos') params = 'EgIQAQ%3D%3D';
  if (type === 'channels') params = 'EgIQAg%3D%3D';

  try {
    const data = await callYouTubeSearch(q, params);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message, videos: [], shorts: [], channels: [] });
  }
});

app.get('/api/youtube/trending', async (req, res) => {
  try {
    // 1. Fetch full-length popular videos using video-only filter
    // 2. Fetch popular shorts
    const [videosData, shortsData] = await Promise.all([
      callYouTubeSearch('top popular videos', 'EgIQAQ%3D%3D'),
      callYouTubeSearch('viral shorts')
    ]);

    const videos = videosData.videos || [];
    const shorts = (shortsData.shorts || []).slice(0, 8);
    const channels = videosData.channels || [];

    res.json({ query: 'trending', videos, shorts, channels });
  } catch (err) {
    res.status(500).json({ error: err.message, videos: [], shorts: [], channels: [] });
  }
});

app.get('/api/youtube/channel', async (req, res) => {
  const id = req.query.id;
  if (!id) return res.status(400).json({ error: 'Missing channel ID' });
  try {
    const data = await callYouTubeChannel(id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/youtube/video/:id/info', async (req, res) => {
  const videoId = String(req.params.id || '').trim();
  if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
    return res.status(400).json({ error: 'Invalid video ID' });
  }
  try {
    const r = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify({
        context: { client: { clientName: 'WEB', clientVersion: '2.20240101.00.00', hl: 'en', gl: 'US' } },
        videoId
      })
    });
    const d = await r.json().catch(() => ({}));
    const vd = d.videoDetails || {};
    res.json({
      id: vd.videoId || videoId,
      title: vd.title || '',
      author: vd.author || '',
      channelId: vd.channelId || '',
      viewCount: vd.viewCount || '',
      lengthSeconds: Number(vd.lengthSeconds) || 0,
      shortDescription: vd.shortDescription || ''
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not load video metadata' });
  }
});

// ==================== ASYNCTUBE SOCIAL (POSTGRES LIKES, REACTIONS, COMMENTS, SUBSCRIPTIONS) ====================
const YT_ALLOWED_EMOJIS = new Set(['🔥', '❤️', '😂', '😮', '👏', '💯']);

async function resolveYtSessionUser(req) {
  const token = extractBearerToken(req);
  if (token && pgDb.isDbConfigured()) {
    try {
      const u = await pgDb.findSessionUser(token);
      if (u) return u;
    } catch {}
  }
  const cid = String(req.headers['x-async-client-id'] || '').trim().slice(0, 80);
  if (!cid) return null;
  let vName = '';
  try {
    vName = decodeURIComponent(String(req.headers['x-async-visitor-name'] || '').trim()).slice(0, 48);
  } catch {
    vName = String(req.headers['x-async-visitor-name'] || '').trim().slice(0, 48);
  }
  if (!vName) {
    try {
      const rows = await pgDb.listRecentLiveVisitors(60);
      const match = (rows || []).find(v => v.clientId === cid);
      if (match?.visitorName || match?.label) vName = match.visitorName || match.label;
    } catch {}
  }
  const display = vName || 'Guest';
  return { id: cid, display_name: display, username: display, avatar_url: '' };
}

app.get('/api/youtube/video/:id/social', async (req, res) => {
  try {
    const videoId = String(req.params.id || '').trim();
    const channelId = String(req.query.channelId || '').trim();
    const user = await resolveYtSessionUser(req);
    const data = await pgDb.getYtVideoSocial(videoId, user?.id || null, channelId);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/youtube/video/:id/like', async (req, res) => {
  try {
    const user = await resolveYtSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Sign in to like videos' });
    const out = await pgDb.toggleYtLike(req.params.id, user.id);
    res.json(out);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/youtube/video/:id/react', async (req, res) => {
  try {
    const user = await resolveYtSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Sign in to react' });
    const emoji = String(req.body?.emoji || '').trim();
    if (!YT_ALLOWED_EMOJIS.has(emoji)) {
      return res.status(400).json({ error: 'Invalid reaction emoji' });
    }
    const reactions = await pgDb.toggleYtReaction(req.params.id, user.id, emoji);
    res.json({ reactions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/youtube/video/:id/comments', async (req, res) => {
  try {
    const user = await resolveYtSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Sign in to comment' });
    const body = String(req.body?.body || '').trim();
    if (!body || body.length > 500) {
      return res.status(400).json({ error: 'Comment must be 1–500 characters' });
    }
    const comment = await pgDb.addYtComment(req.params.id, user, body);
    res.status(201).json({ comment });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/youtube/video/:id/comments/:commentId', async (req, res) => {
  try {
    const user = await resolveYtSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    const deleted = await pgDb.deleteYtComment(req.params.commentId, user.id);
    res.json({ deleted });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/youtube/channels/:channelId/subscribe', async (req, res) => {
  try {
    const user = await resolveYtSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Sign in to subscribe' });
    const channelId = String(req.params.channelId || '').trim();
    const channelName = String(req.body?.channelName || 'YouTube Channel').trim();
    const channelAvatar = String(req.body?.channelAvatar || '').trim();
    const out = await pgDb.toggleYtSubscription(channelId, user.id, channelName, channelAvatar);
    res.json(out);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/youtube/subscriptions', async (req, res) => {
  try {
    const user = await resolveYtSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Sign in to view subscriptions' });
    const subscriptions = await pgDb.listYtSubscriptions(user.id);
    res.json({ subscriptions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== JAMMIFY JIOSAAVN 320KBPS MUSIC ENGINE ====================
const musicCache = new Map();
const JAMMIFY_BASES = ['https://jammify-music-api-v1.vercel.app', 'https://saavn.sumit.co'];

function decodeHtmlEntities(str = '') {
  return String(str || '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

async function jammifyFetch(apiPath) {
  for (const base of JAMMIFY_BASES) {
    try {
      const r = await fetch(`${base}${apiPath}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(7000)
      });
      if (!r.ok) continue;
      const json = await r.json();
      if (json && json.data) return json;
    } catch {}
  }
  return null;
}

function mapJammifySong(s) {
  if (!s || !s.id) return null;
  const title = decodeHtmlEntities(s.name || s.title || 'Unknown Track');
  let artistNames = '';
  if (Array.isArray(s.artists?.primary) && s.artists.primary.length > 0) {
    artistNames = s.artists.primary.map(a => a.name).filter(Boolean).join(', ');
  } else if (typeof s.primaryArtists === 'string' && s.primaryArtists) {
    artistNames = s.primaryArtists;
  } else if (s.label) {
    artistNames = s.label;
  }
  const artist = decodeHtmlEntities(artistNames || 'Artist');
  const album = decodeHtmlEntities(s.album?.name || '');

  let bestImg = '';
  if (Array.isArray(s.image) && s.image.length > 0) {
    bestImg = (s.image.find(i => i.quality === '500x500') || s.image[s.image.length - 1])?.url || '';
  } else if (typeof s.image === 'string') {
    bestImg = s.image.replace('150x150', '500x500');
  }

  let bestAudio = '';
  if (Array.isArray(s.downloadUrl) && s.downloadUrl.length > 0) {
    bestAudio = (s.downloadUrl.find(d => d.quality === '320kbps' || d.quality === 320 || d.quality === 'stream') || s.downloadUrl[s.downloadUrl.length - 1])?.url || '';
  }

  const dur = Number(s.duration || 0);
  const proxyAudio = `/api/music/audio/${encodeURIComponent(s.id)}?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}`;

  return {
    id: String(s.id),
    videoId: String(s.id),
    title,
    artist,
    album,
    duration: dur,
    duration_seconds: dur,
    thumbnail: bestImg,
    thumb: bestImg,
    directStreamUrl: bestAudio,
    audio_url: proxyAudio,
    preview_url: proxyAudio,
    bitrate: '320kbps'
  };
}

async function searchJammifySongs(query, limit = 15) {
  const q = String(query || '').trim();
  if (!q) return [];
  const cacheKey = `jam_search_${q.toLowerCase()}_${limit}`;
  if (musicCache.has(cacheKey)) return musicCache.get(cacheKey);
  const res = await jammifyFetch(`/api/search/songs?query=${encodeURIComponent(q)}&limit=${limit}`);
  const rawList = Array.isArray(res?.data?.results) ? res.data.results : (Array.isArray(res?.data) ? res.data : []);
  const mapped = rawList.map(mapJammifySong).filter(Boolean);
  if (mapped.length > 0) musicCache.set(cacheKey, mapped);
  return mapped;
}

async function resolveJammifyByIdOrQuery(idOrQuery, title = '', artist = '') {
  const cleanId = String(idOrQuery || '').trim();
  const isSaavnId = cleanId && !cleanId.includes(' ') && cleanId.length <= 16 && /^[a-zA-Z0-9_-]+$/.test(cleanId) && !/^\d{6,}$/.test(cleanId);
  if (isSaavnId) {
    const cKey = `jam_id_${cleanId}`;
    if (musicCache.has(cKey)) return musicCache.get(cKey);
    const res = await jammifyFetch(`/api/songs/${encodeURIComponent(cleanId)}`);
    const rawSong = Array.isArray(res?.data) ? res.data[0] : res?.data;
    const mapped = mapJammifySong(rawSong);
    if (mapped && mapped.directStreamUrl) {
      musicCache.set(cKey, mapped);
      return mapped;
    }
  }
  const searchQuery = `${title} ${artist}`.trim() || cleanId;
  if (!searchQuery) return null;
  const list = await searchJammifySongs(searchQuery, 5);
  return list.find(t => t.directStreamUrl) || list[0] || null;
}

app.get('/api/music/home', async (req, res) => {
  const cacheKey = 'jam_home_sections_v1';
  if (musicCache.has(cacheKey)) {
    return res.json(musicCache.get(cacheKey));
  }
  const sectionsSpec = [
    { section: 'Popular Songs', queries: ['The Weeknd Blinding Lights', 'Kendrick Lamar Luther', 'Billie Eilish Birds of a Feather', 'Travis Scott FE!N'] },
    { section: 'Hot Right Now', queries: ['Sabrina Carpenter Espresso', 'Playboi Carti', 'Chappell Roan Good Luck Babe', 'SZA Kill Bill'] },
    { section: 'Late Night Vibes', queries: ['Frank Ocean Nights', 'Don Toliver', 'Tame Impala The Less I Know The Better', 'Tyler The Creator See You Again'] }
  ];
  try {
    const built = await Promise.all(sectionsSpec.map(async (spec) => {
      const batches = await Promise.all(spec.queries.map(q => searchJammifySongs(q, 4).catch(() => [])));
      const seen = new Set();
      const tracks = [];
      for (const batch of batches) {
        for (const t of batch) {
          if (!seen.has(t.id)) {
            seen.add(t.id);
            tracks.push(t);
          }
        }
      }
      return { section: spec.section, tracks: tracks.slice(0, 12) };
    }));
    const valid = built.filter(s => s.tracks.length > 0);
    if (valid.length > 0) {
      musicCache.set(cacheKey, valid);
      return res.json(valid);
    }
  } catch {}
  return res.json(musicHomeData || []);
});

const JAMMIFY_FEED_QUERIES = {
  home: ['The Weeknd', 'Kendrick Lamar', 'SZA', 'Billie Eilish', 'Travis Scott', 'Frank Ocean'],
  hot: ['Sabrina Carpenter Espresso', 'Playboi Carti', 'Chappell Roan', 'Future Metro Boomin', 'Central Cee', 'Yeat'],
  aoty: ['Charli XCX BRAT', 'Tyler The Creator Chromakopia', 'Kendrick Lamar GNX', 'Daft Punk', 'Tame Impala', 'Justice Hyperdrama']
};

function bundledMusicTracks() {
  const out = [];
  const seen = new Set();
  for (const section of (Array.isArray(musicHomeData) ? musicHomeData : [])) {
    for (const t of (section?.tracks || [])) {
      const key = t.id || `${t.title}__${t.artist}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        ...t,
        thumbnail: t.thumbnail || t.thumb || '',
        thumb: t.thumb || t.thumbnail || '',
        audio_url: t.audio_url || `/api/music/audio/${encodeURIComponent(t.id)}?title=${encodeURIComponent(t.title || '')}&artist=${encodeURIComponent(t.artist || '')}`
      });
    }
  }
  return out;
}

function bundledMusicFallback(category = 'home') {
  const all = bundledMusicTracks();
  if (category === 'hot') {
    const hot = all.filter((_, i) => i % 2 === 1);
    return [...hot, ...all.filter((_, i) => i % 2 === 0)];
  }
  if (category === 'aoty') return [...all].reverse();
  return all;
}

app.get('/api/music/feed', async (req, res) => {
  const category = (req.query.category || req.query.cat || 'home').toLowerCase();
  const cacheKey = `jam_feed_${category}`;
  if (musicCache.has(cacheKey)) {
    return res.json(musicCache.get(cacheKey));
  }
  try {
    const queries = JAMMIFY_FEED_QUERIES[category] || JAMMIFY_FEED_QUERIES.home;
    const batches = await Promise.all(queries.map(q => searchJammifySongs(q, 8).catch(() => [])));
    const seen = new Set();
    const merged = [];
    for (const batch of batches) {
      for (const track of batch) {
        const k = `${track.title.toLowerCase()}__${track.artist.toLowerCase()}`;
        if (!seen.has(k)) {
          seen.add(k);
          merged.push(track);
        }
      }
    }
    if (merged.length > 0) {
      const payload = { category, items: merged.slice(0, 48) };
      musicCache.set(cacheKey, payload);
      return res.json(payload);
    }
  } catch {}
  return res.json({ category, items: bundledMusicFallback(category).slice(0, 48), source: 'bundled' });
});

app.get('/api/music/soundcloud/search', async (req, res) => {
  const q = String(req.query.q || 'top hip hop pop hits').trim();
  const cacheKey = `sc_search_${q.toLowerCase()}`;
  if (musicCache.has(cacheKey)) {
    return res.json(musicCache.get(cacheKey));
  }
  try {
    const searchRes = await fetch(`https://soundcloud.com/search/sounds?q=${encodeURIComponent(q)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(8000)
    });
    const html = searchRes.ok ? await searchRes.text() : '';
    const skipPrefix = /^\/(search|discover|charts|upload|pro|you|terms|pages|popular|stations|people|tags|settings|messages)\b/i;
    const paths = [...new Set(
      [...html.matchAll(/href="(\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+)"/g)]
        .map(m => m[1])
        .filter(p => !skipPrefix.test(p))
    )].slice(0, 12);

    const resolved = await Promise.all(paths.map(async (p) => {
      const trackUrl = `https://soundcloud.com${p}`;
      try {
        const oe = await fetch(`https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(trackUrl)}`, {
          signal: AbortSignal.timeout(6000)
        });
        if (!oe.ok) return null;
        const j = await oe.json();
        const rawTitle = String(j.title || p.split('/').pop() || 'SoundCloud Track').trim();
        const author = String(j.author_name || p.split('/')[1] || 'SoundCloud').trim();
        const cleanTitle = rawTitle.replace(new RegExp(`\\s+by\\s+${author.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), '').trim();
        return {
          id: `sc_${Buffer.from(p).toString('base64url').slice(0, 24)}`,
          source: 'soundcloud',
          title: cleanTitle || rawTitle,
          artist: author,
          thumbnail: j.thumbnail_url || '',
          url: trackUrl,
          embedUrl: `https://w.soundcloud.com/player/?url=${encodeURIComponent(trackUrl)}&color=%237dd3fc&auto_play=true&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false`
        };
      } catch {
        return null;
      }
    }));

    const tracks = resolved.filter(Boolean);
    const out = { query: q, tracks };
    if (tracks.length > 0) musicCache.set(cacheKey, out);
    return res.json(out);
  } catch (err) {
    return res.status(500).json({ error: err.message, tracks: [] });
  }
});

// Featured Artists directory for the Artists tab
const FEATURED_ARTISTS_SEED = [
  'The Weeknd', 'Kendrick Lamar', 'Travis Scott', 'Billie Eilish',
  'Tyler, The Creator', 'SZA', 'Playboi Carti', 'Frank Ocean',
  'Future', 'Lana Del Rey', 'Drake', 'Sabrina Carpenter',
  'Charli xcx', 'Don Toliver', 'Tame Impala', 'Metro Boomin',
  'A$AP Rocky', 'Daft Punk', 'Kanye West', 'Post Malone',
  'Ken Carson', 'Yeat', 'Steve Lacy', 'Daniel Caesar'
];

app.get('/api/music/artists', async (req, res) => {
  const cacheKey = 'jam_featured_artists_v1';
  if (musicCache.has(cacheKey)) {
    return res.json(musicCache.get(cacheKey));
  }

  const artists = await Promise.all(FEATURED_ARTISTS_SEED.map(async (name) => {
    try {
      const tracks = await searchJammifySongs(name, 5);
      const match = tracks.find(t => t.artist.toLowerCase().includes(name.toLowerCase().split(',')[0])) || tracks[0];
      return {
        name,
        artistId: match?.id || '',
        avatar: match?.thumbnail || `https://api.dicebear.com/7.x/shapes/svg?seed=${encodeURIComponent(name)}`,
        topTrack: match?.title || 'Featured Tracks',
        albumCount: Math.max(4, tracks.length * 2),
        genre: 'Featured Artist'
      };
    } catch {
      return {
        name,
        artistId: '',
        avatar: `https://api.dicebear.com/7.x/shapes/svg?seed=${encodeURIComponent(name)}`,
        topTrack: 'Featured Artist',
        albumCount: 6,
        genre: 'Artist'
      };
    }
  }));

  musicCache.set(cacheKey, artists);
  res.json(artists);
});

app.get('/api/music/artist', async (req, res) => {
  const name = String(req.query.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Artist name required' });

  const cacheKey = `jam_artist_page_${name.toLowerCase()}`;
  if (musicCache.has(cacheKey)) {
    return res.json(musicCache.get(cacheKey));
  }

  const songs = await searchJammifySongs(name, 24);
  const cleanNameLower = name.toLowerCase();
  const topTracks = songs.filter(t => t.artist.toLowerCase().includes(cleanNameLower) || cleanNameLower.includes(t.artist.toLowerCase()));
  const finalTracks = (topTracks.length > 0 ? topTracks : songs).slice(0, 24);

  const albums = [];
  const seenAlbums = new Set();
  for (const t of finalTracks) {
    if (!t.album) continue;
    const key = t.album.toLowerCase();
    if (seenAlbums.has(key)) continue;
    seenAlbums.add(key);
    albums.push({
      id: t.id,
      title: t.album,
      artist: t.artist || name,
      year: '2025',
      trackCount: 10,
      thumbnail: t.thumbnail || ''
    });
  }

  const avatar = finalTracks[0]?.thumbnail || '';
  const payload = {
    name: finalTracks[0]?.artist || name,
    description: `${name} discography and top 320kbps tracks on Async Music.`,
    subscribers: 'Verified Artist',
    avatar,
    banner: avatar,
    topTracks: finalTracks,
    albums: albums.slice(0, 14),
    related: FEATURED_ARTISTS_SEED.filter(a => a.toLowerCase() !== cleanNameLower).slice(0, 6).map(rName => ({
      name: rName,
      avatar: `https://api.dicebear.com/7.x/shapes/svg?seed=${encodeURIComponent(rName)}`
    }))
  };

  musicCache.set(cacheKey, payload);
  res.json(payload);
});

app.get('/api/music/album', async (req, res) => {
  const title = String(req.query.title || '').trim();
  const artist = String(req.query.artist || '').trim();
  const fallbackTracks = await searchJammifySongs(`${artist} ${title}`.trim() || 'top hits', 18);
  const payload = {
    title: title || 'Album',
    artist: artist || 'Artist',
    year: '2025',
    thumbnail: fallbackTracks[0]?.thumbnail || '',
    tracks: fallbackTracks
  };
  res.json(payload);
});

app.get('/api/music/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json([]);
  let results = [];
  try {
    results = await searchJammifySongs(q, 30);
  } catch {}
  if (!results.length) {
    const needle = q.toLowerCase();
    results = bundledMusicTracks().filter(t =>
      `${t.title || ''} ${t.artist || ''} ${t.album || ''}`.toLowerCase().includes(needle)
    ).slice(0, 30);
  }
  return res.json(results);
});

app.get('/api/music/lyrics/:id', async (req, res) => {
  const { title = '', artist = '' } = req.query;

  if (title) {
    try {
      const lrcUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(`${title} ${artist}`.trim())}`;
      const resp = await fetchJson(lrcUrl, { headers: { 'User-Agent': 'AsyncMusic/1.0' } });
      if (Array.isArray(resp.data) && resp.data.length > 0) {
        const best = resp.data.find(r => r.plainLyrics || r.syncedLyrics) || resp.data[0];
        if (best && (best.plainLyrics || best.syncedLyrics)) {
          return res.json({
            lyrics: best.plainLyrics || best.syncedLyrics,
            synced: best.syncedLyrics || null,
            source: 'LRCLIB'
          });
        }
      }
    } catch {}
  }

  res.json({ lyrics: null, message: 'No lyrics found for this track.' });
});

app.get('/api/music/lyrics', async (req, res) => {
  const { title = '', artist = '' } = req.query;
  if (!title && !artist) return res.json({ syncedLyrics: null, plainLyrics: null });
  try {
    const lrcUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(`${artist} ${title}`.trim())}`;
    const resp = await fetchJson(lrcUrl, { headers: { 'User-Agent': 'MidnightMusic/1.0' } });
    if (Array.isArray(resp.data) && resp.data.length > 0) {
      const best = resp.data.find(r => r.syncedLyrics) || resp.data.find(r => r.plainLyrics) || resp.data[0];
      if (best) {
        return res.json({
          syncedLyrics: best.syncedLyrics || null,
          plainLyrics: best.plainLyrics || null,
          source: 'LRCLIB'
        });
      }
    }
  } catch (e) {}
  res.json({ syncedLyrics: null, plainLyrics: null });
});

async function streamMusicAudio(req, res) {
  const trackId = String(req.params.id || '').trim();
  const title = String(req.query.title || '').trim();
  const artist = String(req.query.artist || '').trim();
  const song = await resolveJammifyByIdOrQuery(trackId, title, artist);
  const targetUrl = song?.directStreamUrl || '';

  if (!targetUrl) {
    if (!res.headersSent) res.status(404).send('Audio stream unavailable');
    return;
  }

  if (req.query.download === '1') {
    const safeName = String(req.query.name || `${song.artist || artist || 'Artist'} - ${song.title || title || trackId}`).replace(/[^a-zA-Z0-9 _.-]/g, '').trim() || 'async-track';
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.mp4"`);
    return res.redirect(302, targetUrl);
  }

  try {
    const parsed = new URL(targetUrl);
    const client = parsed.protocol === 'https:' ? https : http;

    const reqHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': '*/*'
    };
    if (req.headers.range) {
      reqHeaders['range'] = req.headers.range;
    }

    const proxyReq = client.request(targetUrl, {
      method: 'GET',
      headers: reqHeaders
    }, (proxyRes) => {
      res.status(proxyRes.statusCode || 200);
      ['content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag'].forEach(h => {
        if (proxyRes.headers[h]) res.setHeader(h, proxyRes.headers[h]);
      });
      res.setHeader('Content-Type', 'audio/mp4');
      if (!proxyRes.headers['accept-ranges']) {
        res.setHeader('Accept-Ranges', 'bytes');
      }
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      proxyRes.pipe(res);
    });

    proxyReq.on('error', () => {
      if (!res.headersSent) res.redirect(302, targetUrl);
    });
    proxyReq.end();
  } catch {
    if (!res.headersSent) return res.redirect(302, targetUrl);
  }
}

app.get('/api/music/resolve', async (req, res) => {
  const id = String(req.query.id || '').trim();
  const q = String(req.query.q || req.query.query || '').trim();
  const title = String(req.query.title || '').trim();
  const artist = String(req.query.artist || '').trim();
  const resolved = await resolveJammifyByIdOrQuery(id || q, title, artist);
  if (!resolved) {
    return res.status(404).json({ error: 'Track not found on Jammify provider' });
  }
  const safeId = encodeURIComponent(resolved.id || id || q);
  const proxyUrl = `/api/music/audio/${safeId}?title=${encodeURIComponent(resolved.title || title)}&artist=${encodeURIComponent(resolved.artist || artist)}`;
  return res.json({
    streamUrl: proxyUrl,
    proxyStreamUrl: proxyUrl,
    directStreamUrl: resolved.directStreamUrl,
    previewUrl: proxyUrl,
    artwork: resolved.thumbnail,
    duration: resolved.duration,
    title: resolved.title,
    artist: resolved.artist,
    bitrate: '320kbps'
  });
});

app.get('/api/music/audio/:id', streamMusicAudio);
app.get('/api/sp/audio/:id', streamMusicAudio);

app.get('/api/music/download', (req, res) => {
  const rawUrl = String(req.query.url || '').trim();
  const safeName = String(req.query.name || 'midnight-track').replace(/[^a-zA-Z0-9 _.-]/g, '').trim() || 'midnight-track';
  if (!rawUrl) return res.status(400).send('Missing url');

  if (rawUrl.startsWith('/api/music/audio/') || rawUrl.startsWith('/api/sp/audio/')) {
    const idPart = rawUrl.split('/audio/')[1]?.split('?')[0] || '';
    req.params.id = decodeURIComponent(idPart);
    req.query.download = '1';
    return streamMusicAudio(req, res);
  }

  if (/^https?:\/\//i.test(rawUrl)) {
    const client = rawUrl.startsWith('https') ? https : http;
    client.get(rawUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (upRes) => {
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.m4a"`);
      res.setHeader('Content-Type', upRes.headers['content-type'] || 'audio/mp4');
      upRes.pipe(res);
    }).on('error', () => res.status(502).end());
  } else {
    res.redirect(rawUrl);
  }
});

// ==================== REAL-TIME ONLINE PRESENCE API (ALL URLS & MIRRORS) ====================
const activeClients = new Map(); // clientId -> { lastSeen: number, host: string, user: string, avatar: string, role: string, status: string, customStatus: string }
const PRESENCE_TTL_MS = 35000;

function pruneInactiveClients() {
  const now = Date.now();
  for (const [id, info] of activeClients.entries()) {
    if (now - info.lastSeen > PRESENCE_TTL_MS) {
      activeClients.delete(id);
    }
  }
}

app.post('/api/presence/heartbeat', (req, res) => {
  pruneInactiveClients();
  const clientId = String(req.body?.clientId || req.query?.clientId || '').trim();
  const host = String(req.body?.host || req.headers.origin || req.headers.host || 'unknown').trim();
  const rawUser = String(req.body?.user || 'guest').trim();
  const displayName = String(req.body?.displayName || rawUser).trim();
  const avatar = String(req.body?.avatar || '').trim();
  const role = String(req.body?.role || 'member').trim();
  const customStatus = String(req.body?.customStatus || '').trim();
  const bio = String(req.body?.bio || '').trim();
  const bannerColor = String(req.body?.bannerColor || '#2563eb').trim();
  const isLoggedIn = Boolean(req.body?.isLoggedIn);

  // If not logged in and username doesn't start with user_, generate a clean user_XXXX identifier
  let user = rawUser;
  if (!isLoggedIn && (user === 'guest' || !user.startsWith('user_'))) {
    const hash = clientId ? Math.abs(clientId.split('').reduce((acc, c) => ((acc << 5) - acc) + c.charCodeAt(0), 0) % 9000) + 1000 : Math.floor(1000 + Math.random() * 9000);
    user = `user_${hash}`;
  }

  if (clientId) {
    activeClients.set(clientId, {
      clientId,
      lastSeen: Date.now(),
      host,
      user,
      displayName: displayName && displayName !== 'guest' ? displayName : user,
      avatar: avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(user)}`,
      role,
      customStatus,
      bio,
      bannerColor,
      isLoggedIn,
      activity: req.body?.activity || { type: 'browsing', badge: '🌐 BROWSING', text: 'Browsing Midnight' }
    });
  }

  const online = Math.max(1, activeClients.size);
  res.json({ online, timestamp: Date.now() });
});

app.post('/api/presence/leave', (req, res) => {
  const clientId = String(req.body?.clientId || req.query?.clientId || '').trim();
  if (clientId) {
    activeClients.delete(clientId);
  }
  pruneInactiveClients();
  res.json({ online: activeClients.size });
});

app.get('/api/presence/online', (req, res) => {
  pruneInactiveClients();
  res.json({ online: Math.max(1, activeClients.size), timestamp: Date.now() });
});

app.get('/api/presence/users', (req, res) => {
  pruneInactiveClients();
  const db = readUsersDb();
  const list = [];
  const seenUsers = new Set();

  for (const client of activeClients.values()) {
    const username = client.user;
    if (seenUsers.has(username.toLowerCase())) continue;
    seenUsers.add(username.toLowerCase());

    const clientActivity = client.activity || { type: 'browsing', badge: '🌐 BROWSING', text: 'Browsing Midnight' };

    const dbUser = db.users[username.toLowerCase()];
    if (dbUser) {
      const sanitized = sanitizeProfileData(dbUser);
      list.push({
        clientId: client.clientId,
        user: sanitized.username,
        displayName: sanitized.displayName || sanitized.username,
        avatar: sanitized.avatar || client.avatar,
        bannerColor: sanitized.bannerColor || client.bannerColor,
        bio: sanitized.bio || client.bio || 'Midnight Community Member',
        customStatus: sanitized.customStatus || client.customStatus || 'Active on Midnight',
        role: sanitized.role || client.role || 'member',
        isLoggedIn: true,
        host: client.host,
        lastSeen: client.lastSeen,
        activity: clientActivity
      });
    } else {
      list.push({
        clientId: client.clientId,
        user: client.user,
        displayName: client.displayName || client.user,
        avatar: client.avatar,
        bannerColor: client.bannerColor || '#2563eb',
        bio: client.bio || 'Browsing Midnight as Guest',
        customStatus: client.customStatus || 'Online',
        role: client.role || 'member',
        isLoggedIn: client.isLoggedIn || false,
        host: client.host,
        lastSeen: client.lastSeen,
        activity: clientActivity
      });
    }
  }

  res.json({
    online: Math.max(1, list.length),
    users: list,
    timestamp: Date.now()
  });
});

// ==================== MIDNIGHT DISCORD SERVER ENGINE (REAL-TIME CHANNELS, ROLES, WELCOME, WICK LOGS, POLLS, GIFS, VOICE) ====================
const voiceRoomStates = {
  'main-vc': [],
  'gaming-vc': [],
  'study-hall': [],
  'movie-night': []
};

function saveChatDataToDisk() {
  try {
    fs.writeFileSync(path.join(__dirname, 'data', 'chat.json'), JSON.stringify(chatData, null, 2), 'utf8');
  } catch (e) {}
}

// ==================== REAL 2-WAY LIVE DISCORD SERVER API BRIDGE (Guild: 1560067163711213578) ====================
const DISCORD_GUILD_ID = '1560067163711213578';
const DISCORD_INVITE_CODE = 'VY3SHAaMnu';
const DISCORD_BRIDGE_FILE = path.join(__dirname, 'data', 'discord_bridge.json');

let discordBridgeConfig = {
  guildId: DISCORD_GUILD_ID,
  inviteCode: DISCORD_INVITE_CODE,
  botToken: process.env.DISCORD_BOT_TOKEN || '',
  webhookUrl: process.env.DISCORD_WEBHOOK_URL || '',
  channelWebhooks: {} // channelId -> webhookUrl
};

try {
  if (fs.existsSync(DISCORD_BRIDGE_FILE)) {
    const savedBridge = JSON.parse(fs.readFileSync(DISCORD_BRIDGE_FILE, 'utf8'));
    discordBridgeConfig = {
      ...discordBridgeConfig,
      ...savedBridge,
      botToken: savedBridge.botToken || process.env.DISCORD_BOT_TOKEN || '',
      webhookUrl: savedBridge.webhookUrl || process.env.DISCORD_WEBHOOK_URL || ''
    };
  }
} catch (e) {}

function saveDiscordBridgeConfig() {
  try {
    fs.writeFileSync(DISCORD_BRIDGE_FILE, JSON.stringify(discordBridgeConfig, null, 2), 'utf8');
  } catch (e) {}
}

let cachedLiveDiscordMeta = null;
let lastDiscordMetaFetch = 0;
let cachedBotGuildData = { channels: null, categories: null, members: null, roles: null, fetchedAt: 0 };

async function fetchLiveDiscordInviteMeta() {
  const now = Date.now();
  if (cachedLiveDiscordMeta && now - lastDiscordMetaFetch < 25000) {
    return cachedLiveDiscordMeta;
  }
  try {
    const res = await fetch(`https://discord.com/api/v10/invites/${DISCORD_INVITE_CODE}?with_counts=true&with_expiration=true`, {
      headers: { 'User-Agent': 'MidnightDiscordBridge/2.0' }
    });
    if (res.ok) {
      const data = await res.json();
      const guild = data.guild || {};
      const inviter = data.inviter || {};
      const profile = data.profile || {};
      const iconUrl = guild.icon
        ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=256`
        : '/assets/midnight-crescent.png';
      const ownerAvatar = inviter.id && inviter.avatar
        ? `https://cdn.discordapp.com/avatars/${inviter.id}/${inviter.avatar}.png?size=256`
        : '/assets/midnight-crescent.png';
      const ownerBanner = inviter.id && inviter.banner
        ? `https://cdn.discordapp.com/banners/${inviter.id}/${inviter.banner}.${inviter.banner.startsWith('a_') ? 'gif' : 'png'}?size=512`
        : null;

      cachedLiveDiscordMeta = {
        id: guild.id || DISCORD_GUILD_ID,
        name: guild.name || 'midnight',
        description: guild.description || profile.description || 'minimalist web proxy to bypass censorship',
        icon: iconUrl,
        boosts: guild.premium_subscription_count || 0,
        level: guild.premium_tier || 0,
        memberCount: data.approximate_member_count || profile.member_count || 9,
        onlineCount: data.approximate_presence_count || profile.online_count || 2,
        inviteLink: `https://discord.gg/${DISCORD_INVITE_CODE}`,
        traits: (profile.traits || []).map(t => t.label).filter(Boolean),
        owner: {
          id: inviter.id || '1534913699465400401',
          username: inviter.username || 'ktxojdev',
          displayName: inviter.global_name || 'midnight',
          avatar: ownerAvatar,
          banner: ownerBanner,
          bannerColor: inviter.banner_color || '#4485ff',
          clanTag: inviter.clan?.tag || 'MEOW'
        }
      };
      lastDiscordMetaFetch = now;
      return cachedLiveDiscordMeta;
    }
  } catch (e) {}

  return cachedLiveDiscordMeta || {
    id: DISCORD_GUILD_ID,
    name: 'midnight',
    description: 'minimalist web proxy to bypass censorship',
    icon: 'https://cdn.discordapp.com/icons/1560067163711213578/ccea7078da88d1e4e53e0dfbef612577.png?size=256',
    boosts: 0,
    level: 0,
    memberCount: 9,
    onlineCount: 2,
    inviteLink: `https://discord.gg/${DISCORD_INVITE_CODE}`,
    traits: ['unblocked', 'bypass', 'games', 'proxy', 'and more'],
    owner: {
      id: '1534913699465400401',
      username: 'ktxojdev',
      displayName: 'midnight',
      avatar: 'https://cdn.discordapp.com/avatars/1534913699465400401/33111d859f67b92bb79515534162215f.png?size=256',
      bannerColor: '#4485ff',
      clanTag: 'MEOW'
    }
  };
}

async function fetchLiveBotGuildStructure() {
  const token = (discordBridgeConfig.botToken || '').trim();
  if (!token) return null;

  const now = Date.now();
  if (cachedBotGuildData.channels && now - cachedBotGuildData.fetchedAt < 15000) {
    return cachedBotGuildData;
  }

  try {
    const headers = {
      'Authorization': `Bot ${token}`,
      'User-Agent': 'MidnightDiscordBridge/2.0'
    };

    const [chRes, rolesRes, memRes] = await Promise.all([
      fetch(`https://discord.com/api/v10/guilds/${discordBridgeConfig.guildId}/channels`, { headers }),
      fetch(`https://discord.com/api/v10/guilds/${discordBridgeConfig.guildId}/roles`, { headers }),
      fetch(`https://discord.com/api/v10/guilds/${discordBridgeConfig.guildId}/members?limit=100`, { headers })
    ]);

    if (!chRes.ok) return null;
    const rawChannels = await chRes.json();
    const rawRoles = rolesRes.ok ? await rolesRes.json() : [];
    const rawMembers = memRes.ok ? await memRes.json() : [];

    // Sort categories (type 4) by position
    const categories = rawChannels
      .filter(c => c.type === 4)
      .sort((a, b) => (a.position || 0) - (b.position || 0))
      .map(c => ({ id: c.id, name: c.name.toUpperCase() }));

    const uncategorized = rawChannels.some(c => c.type !== 4 && !c.parent_id);
    if (uncategorized) {
      categories.unshift({ id: 'uncategorized', name: 'CHANNELS' });
    }

    const channels = rawChannels
      .filter(c => [0, 2, 5, 13, 15].includes(c.type))
      .sort((a, b) => (a.position || 0) - (b.position || 0))
      .map(c => ({
        id: c.id,
        discordId: c.id,
        name: c.name,
        categoryId: c.parent_id || 'uncategorized',
        type: (c.type === 2 || c.type === 13) ? 'voice' : (c.type === 15 ? 'forum' : 'text'),
        topic: c.topic || `Live channel synced from midnight Discord server`
      }));

    // Map Discord roles
    const roleMapById = new Map();
    rawRoles.forEach(r => roleMapById.set(r.id, r));

    const members = rawMembers.map(m => {
      const u = m.user || {};
      const avatar = u.avatar
        ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=128`
        : `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(u.username || 'user')}`;
      // Determine role bucket
      let mappedRole = 'member';
      const roleNames = (m.roles || []).map(rid => (roleMapById.get(rid)?.name || '').toLowerCase());
      if (u.id === '1534913699465400401' || roleNames.some(n => n.includes('owner') && !n.includes('co'))) mappedRole = 'owner';
      else if (roleNames.some(n => n.includes('co-owner') || n.includes('co owner'))) mappedRole = 'co-owner';
      else if (roleNames.some(n => n.includes('admin') || n.includes('staff'))) mappedRole = 'admin';
      else if (roleNames.some(n => n.includes('mod'))) mappedRole = 'mod';

      return {
        username: u.username || 'member',
        displayName: m.nick || u.global_name || u.username || 'member',
        avatar,
        bannerColor: '#2563eb',
        bio: `Synced live from midnight Discord`,
        role: mappedRole,
        customStatus: u.bot ? '🤖 Discord Bot' : 'Synced from Discord',
        verified: true,
        online: true,
        isBot: Boolean(u.bot)
      };
    });

    cachedBotGuildData = { categories, channels, members, roles: rawRoles, fetchedAt: now };
    return cachedBotGuildData;
  } catch (e) {
    return null;
  }
}

async function getAllDiscordMembers() {
  pruneInactiveClients();
  const usersDb = readUsersDb();
  const memberMap = new Map();
  const liveMeta = await fetchLiveDiscordInviteMeta();

  // 1. Always include Real Discord Server Owner (@ktxojdev / midnight) with real Discord avatar & [MEOW] clan tag
  if (liveMeta && liveMeta.owner) {
    memberMap.set(liveMeta.owner.username.toLowerCase(), {
      username: liveMeta.owner.username,
      displayName: `${liveMeta.owner.displayName} [${liveMeta.owner.clanTag}]`,
      avatar: liveMeta.owner.avatar,
      bannerColor: liveMeta.owner.bannerColor || '#4485ff',
      bio: '👑 Official Owner of midnight (discord.gg/VY3SHAaMnu)',
      role: 'owner',
      customStatus: '🌙 Server Owner · midnight',
      verified: true,
      online: true,
      isBot: false
    });
  }

  // 2. If Bot Token is active, merge all real Discord server members
  const botGuild = await fetchLiveBotGuildStructure();
  if (botGuild && Array.isArray(botGuild.members)) {
    for (const bm of botGuild.members) {
      memberMap.set(bm.username.toLowerCase(), bm);
    }
  }

  // 3. Add System Bots (Wick Security & Midnight Bot)
  if (!memberMap.has('wick')) {
    memberMap.set('wick', {
      username: 'Wick',
      displayName: 'Wick Security',
      avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=WickSecurity',
      role: 'admin',
      customStatus: '🛡️ Watching midnight server',
      isBot: true,
      online: true,
      verified: true
    });
  }

  // 4. Add registered database accounts
  for (const [unameKey, u] of Object.entries(usersDb.users || {})) {
    const norm = sanitizeProfileData(u);
    if (!memberMap.has(unameKey)) {
      memberMap.set(unameKey, {
        username: norm.username,
        displayName: norm.profile.displayName || norm.username,
        avatar: norm.profile.avatar,
        bannerColor: norm.profile.bannerColor,
        bio: norm.profile.bio,
        role: norm.profile.role || 'member',
        customStatus: norm.profile.customStatus || '',
        verified: norm.profile.verified !== false,
        online: false,
        isBot: false
      });
    }
  }

  // 5. Overlay live active web sessions
  for (const [, info] of activeClients.entries()) {
    const uname = (info.user || 'guest').trim();
    const key = uname.toLowerCase();
    if (memberMap.has(key)) {
      const existing = memberMap.get(key);
      existing.online = true;
      if (info.avatar) existing.avatar = info.avatar;
      if (info.role && existing.role !== 'owner') existing.role = info.role;
      if (info.customStatus) existing.customStatus = info.customStatus;
    } else {
      memberMap.set(key, {
        username: uname,
        displayName: uname,
        avatar: info.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(uname)}`,
        bannerColor: '#2563eb',
        bio: 'Midnight Community Member',
        role: info.role || 'member',
        customStatus: info.customStatus || 'Online on Midnight',
        verified: true,
        online: true,
        isBot: false
      });
    }
  }

  return Array.from(memberMap.values());
}

const DEFAULT_DISCORD_ROLES = [
  { id: 'owner', name: 'Owner', color: '#f59e0b', badge: '👑 OWNER', order: 1 },
  { id: 'co-owner', name: 'Co-Owner', color: '#a855f7', badge: '⚡ CO-OWNER', order: 2 },
  { id: 'admin', name: 'Admin', color: '#ef4444', badge: '🛡️ ADMIN', order: 3 },
  { id: 'mod', name: 'Mod', color: '#3b82f6', badge: '🔨 MOD', order: 4 },
  { id: 'member', name: 'Member', color: '#10b981', badge: '🌙 MEMBER', order: 5 }
];

function getFlattenedDiscordChannels() {
  if (Array.isArray(chatData.channels) && chatData.channels.length > 0) {
    return chatData.channels;
  }
  const list = [];
  for (const cat of (chatData.categories || [])) {
    for (const ch of (cat.channels || [])) {
      list.push({
        ...ch,
        categoryId: ch.categoryId || cat.id
      });
    }
  }
  return list;
}

// Configure or inspect the Real 2-Way Live Discord Bridge
app.get('/api/discord/bridge', async (req, res) => {
  const liveMeta = await fetchLiveDiscordInviteMeta();
  const botGuild = await fetchLiveBotGuildStructure();
  res.json({
    guildId: discordBridgeConfig.guildId,
    inviteCode: discordBridgeConfig.inviteCode,
    hasBotToken: Boolean(discordBridgeConfig.botToken),
    botConnected: Boolean(botGuild),
    hasWebhook: Boolean(discordBridgeConfig.webhookUrl),
    liveGuild: liveMeta
  });
});

app.post('/api/discord/bridge', async (req, res) => {
  const { botToken, webhookUrl, guildId } = req.body || {};
  if (typeof botToken === 'string') discordBridgeConfig.botToken = botToken.trim();
  if (typeof webhookUrl === 'string') discordBridgeConfig.webhookUrl = webhookUrl.trim();
  if (typeof guildId === 'string' && guildId.trim()) discordBridgeConfig.guildId = guildId.trim();

  cachedBotGuildData = { channels: null, categories: null, members: null, roles: null, fetchedAt: 0 };
  saveDiscordBridgeConfig();

  const botGuild = await fetchLiveBotGuildStructure();
  const liveMeta = await fetchLiveDiscordInviteMeta();
  res.json({
    ok: true,
    hasBotToken: Boolean(discordBridgeConfig.botToken),
    botConnected: Boolean(botGuild),
    hasWebhook: Boolean(discordBridgeConfig.webhookUrl),
    liveGuild: liveMeta
  });
});

// Full Discord Server State (categories, channels, roles, members, voice states, live Discord invite stats)
app.get('/api/chat/server-state', async (req, res) => {
  const [liveMeta, botGuild, members] = await Promise.all([
    fetchLiveDiscordInviteMeta(),
    fetchLiveBotGuildStructure(),
    getAllDiscordMembers()
  ]);

  const categories = (botGuild && botGuild.categories) ? botGuild.categories : (chatData.categories || []);
  const flatChannels = (botGuild && botGuild.channels) ? botGuild.channels : getFlattenedDiscordChannels();

  const unreadCounts = {};
  for (const ch of flatChannels) {
    unreadCounts[ch.id] = (chatData.messages?.[ch.id] || []).length;
  }

  res.json({
    server: {
      id: liveMeta.id,
      name: liveMeta.name,
      description: liveMeta.description,
      icon: liveMeta.icon,
      boosts: liveMeta.boosts,
      level: liveMeta.level,
      memberCount: liveMeta.memberCount,
      discordOnlineCount: liveMeta.onlineCount,
      traits: liveMeta.traits,
      owner: liveMeta.owner,
      inviteLink: liveMeta.inviteLink,
      botConnected: Boolean(botGuild),
      webhookConnected: Boolean(discordBridgeConfig.webhookUrl)
    },
    roles: (Array.isArray(chatData.roles) && chatData.roles.length > 0) ? chatData.roles : DEFAULT_DISCORD_ROLES,
    categories,
    channels: flatChannels,
    members,
    voiceRooms: voiceRoomStates,
    channelMessageCounts: unreadCounts,
    onlineCount: Math.max(1, activeClients.size)
  });
});

app.get('/api/chat/channels', async (req, res) => {
  const botGuild = await fetchLiveBotGuildStructure();
  res.json((botGuild && botGuild.channels) ? botGuild.channels : getFlattenedDiscordChannels());
});

// Real-Time Chat Conversations Hub (Global, 1-on-1 DMs & Groups)
app.get('/api/chat/conversations', (req, res) => {
  const reqUser = String(req.query.user || '').trim().toLowerCase();
  const db = readUsersDb();
  pruneInactiveClients();

  if (!chatData.messages) chatData.messages = {};
  if (!chatData.groups) chatData.groups = {};

  // 1. Global Community Channel
  const globalMsgs = chatData.messages['global'] || chatData.messages['general'] || [];
  const globalConvo = {
    id: 'global',
    name: '# global',
    type: 'global',
    topic: 'Live public community chat for all Midnight mirrors',
    lastMessage: globalMsgs.length > 0 ? globalMsgs[globalMsgs.length - 1] : null,
    onlineCount: Math.max(1, activeClients.size)
  };

  // 2. Direct Messages (1-on-1)
  const dms = [];
  const dmChannels = Object.keys(chatData.messages).filter(ch => ch.startsWith('dm-'));
  const seenDmUsers = new Set();

  for (const ch of dmChannels) {
    const rawRest = ch.replace(/^dm-/, '');
    const parts = rawRest.includes('--') ? rawRest.split('--') : rawRest.split('-');
    if (parts.length >= 2) {
      const u1 = parts[0].toLowerCase();
      const u2 = parts.slice(1).join('-').toLowerCase();
      if (reqUser && (u1 === reqUser || u2 === reqUser)) {
        const otherUsername = u1 === reqUser ? u2 : u1;
        if (seenDmUsers.has(otherUsername)) continue;
        seenDmUsers.add(otherUsername);

        const msgs = chatData.messages[ch] || [];
        const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;

        // Resolve other user's profile and active client presence
        const dbUser = db.users[otherUsername];
        let avatar = `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(otherUsername)}`;
        let displayName = otherUsername;
        let role = 'member';
        let isOnline = false;
        let activity = { type: 'browsing', badge: '🌐 BROWSING', text: 'Online' };

        if (dbUser) {
          const s = sanitizeProfileData(dbUser);
          avatar = s.avatar || avatar;
          displayName = s.displayName || otherUsername;
          role = s.role || 'member';
        }

        for (const client of activeClients.values()) {
          if (client.user && client.user.toLowerCase() === otherUsername) {
            isOnline = true;
            if (client.activity) activity = client.activity;
            if (client.avatar) avatar = client.avatar;
            if (client.displayName) displayName = client.displayName;
            break;
          }
        }

        dms.push({
          id: ch,
          channel: ch,
          username: otherUsername,
          displayName,
          avatar,
          role,
          isOnline,
          activity,
          lastMessage: lastMsg
        });
      }
    }
  }

  // 3. Group Chats
  const groups = [];
  for (const [gid, grp] of Object.entries(chatData.groups)) {
    const isMember = !reqUser || (Array.isArray(grp.members) && grp.members.some(m => String(m).toLowerCase() === reqUser));
    if (isMember) {
      const gChannel = 'group-' + gid;
      const msgs = chatData.messages[gChannel] || [];
      const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
      groups.push({
        id: gid,
        channel: gChannel,
        name: grp.name,
        description: grp.description || '',
        icon: grp.icon || '👥',
        creator: grp.creator || 'admin',
        memberCount: Array.isArray(grp.members) ? grp.members.length : 1,
        members: grp.members || [],
        lastMessage: lastMsg
      });
    }
  }

  res.json({
    global: globalConvo,
    dms,
    groups
  });
});

// Create Group Chat
app.post('/api/chat/groups', (req, res) => {
  const { name, description = '', icon = '👥', creator = 'guest', members = [] } = req.body || {};
  const cleanName = String(name || '').trim();
  if (!cleanName) return res.status(400).json({ error: 'Group name required' });

  if (!chatData.groups) chatData.groups = {};
  if (!chatData.messages) chatData.messages = {};

  const cleanCreator = String(creator || 'guest').trim();
  const cleanMembers = Array.from(new Set([cleanCreator, ...(Array.isArray(members) ? members : [])]));
  const gid = 'grp_' + Date.now() + '_' + Math.floor(Math.random() * 1000);

  const newGroup = {
    id: gid,
    name: cleanName,
    description: String(description || '').trim(),
    icon: String(icon || '👥').trim(),
    creator: cleanCreator,
    members: cleanMembers,
    createdAt: Date.now()
  };

  chatData.groups[gid] = newGroup;
  chatData.messages['group-' + gid] = [
    {
      id: `sys-${Date.now()}`,
      user: 'system',
      displayName: 'System',
      avatar: 'https://api.dicebear.com/7.x/shapes/svg?seed=SystemGroup',
      role: 'admin',
      text: `🎉 Group chat **${cleanName}** was created by **@${cleanCreator}**!`,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      timestamp: Date.now()
    }
  ];

  saveChatDataToDisk();
  res.status(201).json({ ok: true, group: newGroup, channel: 'group-' + gid });
});

// Join Group Chat
app.post('/api/chat/groups/:id/join', (req, res) => {
  const { id } = req.params;
  const { user = 'guest' } = req.body || {};
  const cleanUser = String(user || 'guest').trim();

  if (!chatData.groups || !chatData.groups[id]) {
    return res.status(404).json({ error: 'Group chat not found' });
  }

  if (!Array.isArray(chatData.groups[id].members)) {
    chatData.groups[id].members = [];
  }

  if (!chatData.groups[id].members.includes(cleanUser)) {
    chatData.groups[id].members.push(cleanUser);
    const gChannel = 'group-' + id;
    if (!chatData.messages[gChannel]) chatData.messages[gChannel] = [];
    chatData.messages[gChannel].push({
      id: `sys-${Date.now()}`,
      user: 'system',
      displayName: 'System',
      avatar: 'https://api.dicebear.com/7.x/shapes/svg?seed=SystemGroup',
      role: 'admin',
      text: `👋 **@${cleanUser}** joined the group chat!`,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      timestamp: Date.now()
    });
    saveChatDataToDisk();
  }

  res.json({ ok: true, group: chatData.groups[id] });
});

// Messages query endpoint (supports /api/chat/messages?channel=...)
app.get('/api/chat/messages', async (req, res) => {
  const rawCh = req.query.channel || 'global';
  const channel = (rawCh === 'global' && !chatData.messages['global'] && chatData.messages['general']) ? 'general' : rawCh;
  if (!chatData.messages) chatData.messages = {};
  const msgs = chatData.messages[channel] || (channel === 'global' ? chatData.messages['general'] : []) || [];
  res.json(msgs);
});

// Delete message
app.delete('/api/chat/messages/:channel/:id', (req, res) => {
  const { channel, id } = req.params;
  const user = String(req.query.user || req.body?.user || '').trim().toLowerCase();
  if (!chatData.messages || !chatData.messages[channel]) {
    return res.status(404).json({ error: 'Channel not found' });
  }

  const idx = chatData.messages[channel].findIndex(m => m.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Message not found' });

  const msg = chatData.messages[channel][idx];
  const isAuthor = user && (msg.user || '').toLowerCase() === user;
  const isOwner = user === 'ktxoj' || user === 'ktxojdev' || (process.env.MIDNIGHT_OWNER && user === process.env.MIDNIGHT_OWNER.toLowerCase());

  if (!isAuthor && !isOwner) {
    return res.status(403).json({ error: 'Permission denied' });
  }

  chatData.messages[channel].splice(idx, 1);
  saveChatDataToDisk();
  res.json({ ok: true });
});

app.get('/api/chat/messages/:channel', async (req, res) => {
  const channel = req.params.channel || 'general';
  if (!chatData.messages) chatData.messages = {};
  const localMsgs = chatData.messages[channel] || [];

  // If Bot Token is connected and channel is a real Discord snowflake ID (or mapped to one), fetch real live messages from Discord REST API v10
  const token = (discordBridgeConfig.botToken || '').trim();
  if (token) {
    try {
      let targetDiscordChannelId = /^\d{16,21}$/.test(channel) ? channel : null;
      if (!targetDiscordChannelId) {
        const botGuild = await fetchLiveBotGuildStructure();
        if (botGuild && botGuild.channels) {
          const match = botGuild.channels.find(c => c.name.toLowerCase().includes(channel.toLowerCase()));
          if (match) targetDiscordChannelId = match.id;
        }
      }
      if (targetDiscordChannelId) {
        const dRes = await fetch(`https://discord.com/api/v10/channels/${targetDiscordChannelId}/messages?limit=50`, {
          headers: {
            'Authorization': `Bot ${token}`,
            'User-Agent': 'MidnightDiscordBridge/2.0'
          }
        });
        if (dRes.ok) {
          const rawMsgs = await dRes.json();
          const discordMsgs = rawMsgs.reverse().map(dm => {
            const author = dm.author || {};
            const avatar = author.avatar
              ? `https://cdn.discordapp.com/avatars/${author.id}/${author.avatar}.png?size=128`
              : `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(author.username || 'user')}`;
            const isOwner = author.id === '1534913699465400401';
            return {
              id: `discord-${dm.id}`,
              discordMessageId: dm.id,
              user: author.username || 'discord_user',
              displayName: author.global_name || author.username || 'Discord User',
              avatar,
              role: isOwner ? 'owner' : (author.bot ? 'admin' : 'member'),
              time: new Date(dm.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              timestamp: new Date(dm.timestamp).getTime(),
              text: dm.content || '',
              attachments: (dm.attachments || []).map(a => ({
                name: a.filename,
                url: a.url,
                type: a.content_type || (/\.(png|jpg|jpeg|gif|webp)$/i.test(a.filename || '') ? 'image/png' : 'application/octet-stream')
              })),
              embed: dm.embeds?.[0] ? {
                title: dm.embeds[0].title || '',
                description: dm.embeds[0].description || '',
                color: dm.embeds[0].color ? `#${dm.embeds[0].color.toString(16).padStart(6, '0')}` : '#3b82f6'
              } : null,
              reactions: (dm.reactions || []).reduce((acc, r) => {
                const key = r.emoji?.name || '👍';
                acc[key] = r.count || 1;
                return acc;
              }, {}),
              fromDiscord: true
            };
          });
          return res.json(discordMsgs);
        }
      }
    } catch (e) {}
  }

  res.json(localMsgs);
});

// Verify Member in #verification -> assigns Verified badge, posts in #welcome and #wick-logs
app.post('/api/chat/verify', (req, res) => {
  const username = String(req.body?.username || 'guest').trim();
  const key = username.toLowerCase();
  const db = readUsersDb();

  let role = 'member';
  let avatar = `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(username)}`;

  if (db.users[key]) {
    const record = sanitizeProfileData(db.users[key]);
    record.profile.verified = true;
    role = record.profile.role || 'member';
    avatar = record.profile.avatar;
    db.users[key] = record;
    writeUsersDb(db);
  }

  const verifyMsg = pushServerSystemEvent(
    'verification',
    'Wick Security',
    'admin',
    `✅ **${username}** completed Wick Captcha & Verification! Access granted to all **midnight** community channels.`,
    {
      type: 'verification-pass',
      avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=WickSecurity',
      embed: {
        title: 'Verification Complete',
        description: `@${username} is now a verified member of **midnight**.`,
        color: '#22c55e',
        footer: 'Wick Auto-Verification v4.2'
      }
    }
  );

  pushServerSystemEvent(
    'welcome',
    'Midnight Bot',
    'admin',
    `👋 Welcome **@${username}** to **midnight**! Check out <#announcements>, <#rules>, and say hi in <#general>!`,
    {
      type: 'welcome-card',
      embed: {
        title: `Welcome to midnight, ${username}!`,
        subtitle: `Verified Member — Role: ${role.toUpperCase()}`,
        avatar,
        color: '#3b82f6'
      }
    }
  );

  pushServerSystemEvent(
    'wick-logs',
    'Wick Security',
    'admin',
    `🛡️ **[VERIFY PASS]** User \`${username}\` passed verification check. Status: **Verified**.`,
    { type: 'security-log', avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=WickSecurity' }
  );

  res.json({ ok: true, message: verifyMsg, role, verified: true });
});

// Update user role (Co-Owner, Admin, Mod, Member) - Strictly restricted to verified Owner
app.post('/api/chat/role', (req, res) => {
  const { targetUser, role, actorUser = '' } = req.body || {};
  const validRoles = ['co-owner', 'admin', 'mod', 'member'];
  const cleanRole = String(role || 'member').toLowerCase();

  const actor = String(actorUser || '').trim().toLowerCase();
  const isActorOwner = actor === 'ktxoj' || actor === 'ktxojdev' || (process.env.MIDNIGHT_OWNER && actor === process.env.MIDNIGHT_OWNER.toLowerCase());
  if (!isActorOwner && req.headers['x-admin-key'] !== process.env.ADMIN_KEY) {
    return res.status(403).json({ error: 'Permission denied: only the verified Owner can update roles.' });
  }

  if (cleanRole === 'owner') {
    return res.status(400).json({ error: 'Cannot grant the Owner role to another user.' });
  }
  if (!validRoles.includes(cleanRole)) {
    return res.status(400).json({ error: 'Invalid role' });
  }

  const key = String(targetUser || '').trim().toLowerCase();
  if (!key) return res.status(400).json({ error: 'Target user required' });

  const db = readUsersDb();
  if (db.users[key]) {
    const record = sanitizeProfileData(db.users[key]);
    record.profile.role = cleanRole;
    db.users[key] = record;
    writeUsersDb(db);
  }

  // Also update activeClients if online
  for (const [, info] of activeClients.entries()) {
    if (info.user.toLowerCase() === key) {
      info.role = cleanRole;
    }
  }

  pushServerSystemEvent(
    'mod-logs',
    'Wick Security',
    'admin',
    `📋 **[ROLE UPDATE]** \`@${targetUser}\` role updated to **${cleanRole.toUpperCase()}** by \`@${actorUser}\`.`,
    { type: 'mod-log', avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=WickSecurity' }
  );

  res.json({ ok: true, username: targetUser, role: cleanRole });
});

// Send Message (supports text, file/image attachments, GIFs, replies, Wick AutoMod, and Slash Commands)
app.post('/api/chat/messages', (req, res) => {
  const {
    channel = 'general',
    text = '',
    user = 'guest',
    displayName = '',
    avatar = '',
    role = 'member',
    attachments = [],
    gif = null,
    poll = null,
    replyTo = null,
    id: customId
  } = req.body || {};

  const hasText = Boolean(text && String(text).trim());
  const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
  const hasGif = Boolean(gif && gif.url);
  const hasPoll = Boolean(poll && poll.question);

  if (!hasText && !hasAttachments && !hasGif && !hasPoll) {
    return res.status(400).json({ error: 'Message content, attachment, GIF, or poll required' });
  }

  if (!chatData.messages) chatData.messages = {};
  if (!chatData.messages[channel]) chatData.messages[channel] = [];

  const cleanUser = String(user || '').trim().slice(0, 32);
  if (!cleanUser || cleanUser.toLowerCase() === 'guest' || cleanUser.toLowerCase() === 'anonymous') {
    return res.status(401).json({ error: 'You must be signed in to send messages in chat.' });
  }
  const cleanText = String(text || '').trim().slice(0, 2000);

  // Look up user's saved profile in DB if available
  const db = readUsersDb();
  const dbUser = db.users[cleanUser.toLowerCase()] ? sanitizeProfileData(db.users[cleanUser.toLowerCase()]) : null;
  const effectiveRole = dbUser?.profile?.role || role || 'member';
  const effectiveDisplayName = displayName || dbUser?.profile?.displayName || cleanUser;
  const effectiveAvatar = avatar || dbUser?.profile?.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(cleanUser)}`;
  const effectiveBanner = dbUser?.profile?.bannerColor || '#2563eb';
  const effectiveBio = dbUser?.profile?.bio || 'Midnight Community Member';
  const effectiveStatus = dbUser?.profile?.customStatus || '';

  // Wick AutoMod check (blocks scam links / malicious invites and logs to #wick-logs & #security-logs)
  const scamPattern = /(free\s*nitro|steamcommunlty|dlscord-gift|grabify\.link|iplogger\.org)/i;
  if (scamPattern.test(cleanText)) {
    pushServerSystemEvent(
      'wick-logs',
      'Wick Security',
      'admin',
      `🚨 **[AUTOMOD BLOCK]** Blocked suspicious link from \`@${cleanUser}\` in <#${channel}>: \`${cleanText.slice(0, 80)}\``,
      { type: 'security-log', avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=WickSecurity' }
    );
    pushServerSystemEvent(
      'security-logs',
      'Wick Security',
      'admin',
      `🔒 **[THREAT MITIGATED]** Filtered malicious pattern in <#${channel}> by user \`${cleanUser}\`.`,
      { type: 'security-log', avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=WickSecurity' }
    );
    return res.status(403).json({ error: 'Wick AutoMod: Message blocked due to suspicious link filter.' });
  }

  const msgId = customId || `msg-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const existing = chatData.messages[channel].find(m => m.id === msgId);
  if (existing) {
    return res.status(200).json(existing);
  }

  const newMsg = {
    id: msgId,
    user: cleanUser,
    displayName: effectiveDisplayName,
    avatar: effectiveAvatar,
    bannerColor: effectiveBanner,
    bio: effectiveBio,
    customStatus: effectiveStatus,
    role: effectiveRole,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    timestamp: Date.now(),
    text: cleanText,
    attachments: Array.isArray(attachments) ? attachments.slice(0, 4) : [],
    gif: gif || null,
    poll: poll || null,
    replyTo: replyTo || null,
    reactions: {}
  };

  chatData.messages[channel].push(newMsg);
  if (chatData.messages[channel].length > 250) {
    chatData.messages[channel] = chatData.messages[channel].slice(-250);
  }

  // Forward message live to the real Discord Server (Guild 1560067163711213578) via Webhook or Bot API
  (async () => {
    try {
      const contentParts = [];
      if (cleanText) contentParts.push(cleanText);
      if (gif && gif.url) contentParts.push(gif.url);
      const finalContent = contentParts.join('\n').trim();
      if (!finalContent) return;

      const avatarForDiscord = /^https?:\/\//i.test(effectiveAvatar)
        ? effectiveAvatar
        : `https://api.dicebear.com/7.x/bottts/png?seed=${encodeURIComponent(cleanUser)}`;

      // 1. If a Webhook URL is configured, post with the user's exact Midnight displayName & avatar
      const webhookTarget = (discordBridgeConfig.channelWebhooks?.[channel] || discordBridgeConfig.webhookUrl || '').trim();
      if (webhookTarget && webhookTarget.startsWith('https://discord.com/api/webhooks/')) {
        await fetch(webhookTarget, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: `${effectiveDisplayName} (@${cleanUser})`,
            avatar_url: avatarForDiscord,
            content: finalContent
          })
        });
        return;
      }

      // 2. If a Bot Token is configured, post to the matching Discord channel
      const token = (discordBridgeConfig.botToken || '').trim();
      if (token) {
        let targetDiscordChannelId = /^\d{16,21}$/.test(channel) ? channel : null;
        if (!targetDiscordChannelId) {
          const botGuild = await fetchLiveBotGuildStructure();
          if (botGuild && botGuild.channels) {
            const match = botGuild.channels.find(c => c.name.toLowerCase().includes(channel.toLowerCase()));
            if (match) targetDiscordChannelId = match.id;
          }
        }
        if (targetDiscordChannelId) {
          await fetch(`https://discord.com/api/v10/channels/${targetDiscordChannelId}/messages`, {
            method: 'POST',
            headers: {
              'Authorization': `Bot ${token}`,
              'Content-Type': 'application/json',
              'User-Agent': 'MidnightDiscordBridge/2.0'
            },
            body: JSON.stringify({
              content: `**${effectiveDisplayName}** (\`@${cleanUser}\`): ${finalContent}`
            })
          });
        }
      }
    } catch (e) {}
  })();

  // Handle interactive Discord Slash Commands (/help, /verify, /serverinfo, /userinfo, /claimowner, /role, /clear)
  if (cleanText.startsWith('/')) {
    const parts = cleanText.slice(1).split(/\s+/);
    const cmd = (parts[0] || '').toLowerCase();

    if (cmd === 'help') {
      pushServerSystemEvent(channel, 'Midnight Bot', 'admin',
        `🤖 **Midnight Discord Bot Commands**\n• \`/verify\` — Verify your account with Wick Security\n• \`/serverinfo\` — View live midnight Discord server stats\n• \`/userinfo [user]\` — Inspect a member's profile & role\n• \`/role <@user> <co-owner|admin|mod|member>\` — Assign role (Owner only)`,
        { type: 'bot-reply', avatar: 'https://api.dicebear.com/7.x/shapes/svg?seed=MidnightBot' }
      );
    } else if (cmd === 'serverinfo') {
      fetchLiveDiscordInviteMeta().then(liveMeta => {
        pushServerSystemEvent(channel, 'Midnight Bot', 'admin',
          `🌙 **${liveMeta.name} — Live Discord Server Info**\n• **Guild ID:** \`${liveMeta.id}\`\n• **Description:** ${liveMeta.description}\n• **Discord Members:** ${liveMeta.memberCount} (${liveMeta.onlineCount} Online in Discord · ${Math.max(1, activeClients.size)} Online on Web)\n• **Server Owner:** @${liveMeta.owner?.username || 'ktxojdev'} [${liveMeta.owner?.clanTag || 'MEOW'}]\n• **Official Invite:** https://discord.gg/VY3SHAaMnu`,
          { type: 'bot-reply', avatar: liveMeta.icon }
        );
      });
    } else if (cmd === 'claimowner') {
      pushServerSystemEvent(channel, 'Wick Security', 'admin',
        `⛔ **The Owner role is strictly protected and cannot be claimed.**`,
        { type: 'bot-reply', avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=WickSecurity' }
      );
    } else if (cmd === 'role' && parts.length >= 3) {
      if (!['owner', 'co-owner'].includes(effectiveRole)) {
        pushServerSystemEvent(channel, 'Wick Security', 'admin',
          `⛔ **Permission denied: Only server owners can assign roles.**`,
          { type: 'bot-reply', avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=WickSecurity' }
        );
      } else {
        const target = parts[1].replace(/^@/, '');
        const nextRole = parts[2].toLowerCase();
        const valid = ['co-owner', 'admin', 'mod', 'member'];
        if (valid.includes(nextRole)) {
          if (db.users[target.toLowerCase()]) {
            db.users[target.toLowerCase()].profile.role = nextRole;
            writeUsersDb(db);
          }
          pushServerSystemEvent(channel, 'Wick Security', 'admin',
            `✅ Updated **@${target}**'s role to **${nextRole.toUpperCase()}**.`,
            { type: 'bot-reply', avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=WickSecurity' }
          );
        }
      }
    } else if (cmd === 'clear' && ['owner', 'co-owner', 'admin', 'mod'].includes(effectiveRole)) {
      chatData.messages[channel] = [];
      pushServerSystemEvent(channel, 'Wick Security', 'admin',
        `🧹 Channel <#${channel}> was cleared by **@${cleanUser}** (${effectiveRole.toUpperCase()}).`,
        { type: 'mod-log', avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=WickSecurity' }
      );
    }
  }

  saveChatDataToDisk();
  res.status(201).json(newMsg);
});

// Create an interactive Poll in any channel or #polls
app.post('/api/chat/polls', (req, res) => {
  const {
    channel = 'polls',
    user = 'guest',
    displayName = '',
    avatar = '',
    role = 'member',
    question = '',
    options = []
  } = req.body || {};

  const cleanQ = String(question || '').trim();
  const cleanOpts = (Array.isArray(options) ? options : [])
    .map(o => String(o || '').trim())
    .filter(Boolean)
    .slice(0, 8);

  if (!cleanQ || cleanOpts.length < 2) {
    return res.status(400).json({ error: 'Poll question and at least 2 options are required.' });
  }

  if (!chatData.messages) chatData.messages = {};
  if (!chatData.messages[channel]) chatData.messages[channel] = [];

  const pollId = `poll-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const pollObj = {
    id: pollId,
    question: cleanQ,
    options: cleanOpts.map((text, idx) => ({
      id: `opt-${idx}`,
      text,
      votes: 0,
      voters: []
    })),
    totalVotes: 0,
    createdBy: user
  };

  const msg = {
    id: `msg-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    user,
    displayName: displayName || user,
    avatar: avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(user)}`,
    role,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    timestamp: Date.now(),
    text: `📊 **Poll:** ${cleanQ}`,
    poll: pollObj,
    reactions: {}
  };

  chatData.messages[channel].push(msg);
  saveChatDataToDisk();
  res.status(201).json(msg);
});

// Vote on an interactive Poll
app.post('/api/chat/polls/:msgId/vote', (req, res) => {
  const { msgId } = req.params;
  const { optionId, user = 'guest' } = req.body || {};
  const cleanUser = String(user || 'guest').trim();

  for (const ch in (chatData.messages || {})) {
    const msg = chatData.messages[ch].find(m => m.id === msgId && m.poll);
    if (msg) {
      for (const opt of msg.poll.options) {
        if (!Array.isArray(opt.voters)) opt.voters = [];
        opt.voters = opt.voters.filter(v => v !== cleanUser);
      }
      const targetOpt = msg.poll.options.find(o => o.id === optionId);
      if (targetOpt) {
        targetOpt.voters.push(cleanUser);
      }
      let total = 0;
      for (const opt of msg.poll.options) {
        opt.votes = opt.voters.length;
        total += opt.votes;
      }
      msg.poll.totalVotes = total;
      saveChatDataToDisk();
      return res.json({ ok: true, poll: msg.poll });
    }
  }
  res.status(404).json({ error: 'Poll not found' });
});

// GIPHY GIF Search & Trending API for the Discord-style GIF Picker (same source as
// /api/async-chat/gifs, see lib/giphy.js). Returns an array of { id, title, url, preview }.
app.get('/api/chat/gifs', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 24, 1), 50);
  const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
  try {
    const { gifs } = await searchGiphy({ q, limit, offset });
    return res.json(gifs.map(g => ({ id: g.id, title: g.title, url: g.url, preview: g.preview })));
  } catch (err) {
    console.warn('Giphy GIF lookup failed:', err.message);
    return res.status(502).json({ error: 'GIF search is temporarily unavailable.' });
  }
});

// Join or Leave Discord Voice Channels (main-vc, gaming-vc, study-hall, movie-night)
app.post('/api/chat/voice', (req, res) => {
  const { channelId, user = 'guest', avatar = '', action = 'join', muted = false, deafened = false } = req.body || {};
  const cleanUser = String(user || 'guest').trim();

  // Remove user from all voice rooms first
  for (const roomKey of Object.keys(voiceRoomStates)) {
    voiceRoomStates[roomKey] = voiceRoomStates[roomKey].filter(u => u.user.toLowerCase() !== cleanUser.toLowerCase());
  }

  if (action === 'join' && channelId) {
    if (!voiceRoomStates[channelId]) voiceRoomStates[channelId] = [];
    voiceRoomStates[channelId].push({
      user: cleanUser,
      avatar: avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(cleanUser)}`,
      muted: Boolean(muted),
      deafened: Boolean(deafened),
      joinedAt: Date.now()
    });
  }

  res.json({ ok: true, voiceRooms: voiceRoomStates });
});

app.post('/api/chat/messages/:id/react', (req, res) => {
  const { id } = req.params;
  const { emoji = '❤️' } = req.body;
  for (const channel in chatData.messages) {
    const msg = chatData.messages[channel].find(m => m.id === id);
    if (msg) {
      if (!msg.reactions) msg.reactions = {};
      msg.reactions[emoji] = (msg.reactions[emoji] || 0) + 1;
      saveChatDataToDisk();
      return res.json({ success: true, reactions: msg.reactions });
    }
  }
  res.status(404).json({ error: 'Message not found' });
});

// ==================== WIDGETBOT EMBED DEV SERVER ENGINE (/channels/:guild/:channel & /api/graphql) ====================
const WIDGETBOT_DEFAULT_CHANNELS = [
  {
    __typename: 'TextChannel',
    id: '1560067164248080506',
    name: '✅・verification',
    position: 0,
    rateLimitPerUser: 0,
    nsfw: false,
    canSend: true,
    category: { __typename: 'CategoryChannel', name: '📌 · START HERE', position: 0 },
    topic: 'Verify your account to access midnight (discord.gg/VY3SHAaMnu)',
    threads: []
  },
  {
    __typename: 'TextChannel',
    id: '1560067164248080507',
    name: '👋・welcome',
    position: 1,
    rateLimitPerUser: 0,
    nsfw: false,
    canSend: true,
    category: { __typename: 'CategoryChannel', name: '📌 · START HERE', position: 0 },
    topic: 'Welcome to midnight!',
    threads: []
  },
  {
    __typename: 'AnnouncementChannel',
    id: '1560067164248080508',
    name: '📢・announcements',
    position: 2,
    rateLimitPerUser: 0,
    nsfw: false,
    canSend: true,
    category: { __typename: 'CategoryChannel', name: '📌 · START HERE', position: 0 },
    topic: 'Official midnight announcements and updates',
    threads: []
  },
  {
    __typename: 'TextChannel',
    id: '1560067164248080509',
    name: '💬・general',
    position: 3,
    rateLimitPerUser: 0,
    nsfw: false,
    canSend: true,
    category: { __typename: 'CategoryChannel', name: '💬 · COMMUNITY', position: 1 },
    topic: 'Main midnight community chat — discord.gg/VY3SHAaMnu',
    threads: []
  },
  {
    __typename: 'TextChannel',
    id: '1560067164248080510',
    name: '📸・media',
    position: 4,
    rateLimitPerUser: 0,
    nsfw: false,
    canSend: true,
    category: { __typename: 'CategoryChannel', name: '💬 · COMMUNITY', position: 1 },
    topic: 'Share screenshots, clips, and media',
    threads: []
  },
  {
    __typename: 'TextChannel',
    id: '1560067164248080511',
    name: '💡・suggestions',
    position: 5,
    rateLimitPerUser: 0,
    nsfw: false,
    canSend: true,
    category: { __typename: 'CategoryChannel', name: '💬 · COMMUNITY', position: 1 },
    topic: 'Share suggestions and ideas for midnight',
    threads: []
  },
  {
    __typename: 'TextChannel',
    id: '1560067164248080512',
    name: '🐛・bug-reports',
    position: 6,
    rateLimitPerUser: 0,
    nsfw: false,
    canSend: true,
    category: { __typename: 'CategoryChannel', name: '💬 · COMMUNITY', position: 1 },
    topic: 'Report issues or bugs',
    threads: []
  }
];

function makeDiscordSnowflake(timestampMs = Date.now()) {
  const discordEpoch = 1420070400000n;
  const ms = BigInt(Math.max(timestampMs, 1420070400001));
  const rand = BigInt(Math.floor(Math.random() * 4096));
  return String(((ms - discordEpoch) << 22n) | rand);
}

const widgetbotGuestSessions = new Map();

function resolveWidgetBotUserFromHeader(authHeader = '') {
  const token = String(authHeader || '').replace(/^Bearer\s+/i, '').trim();
  if (token && widgetbotGuestSessions.has(token)) {
    return widgetbotGuestSessions.get(token);
  }
  if (token && token.startsWith('wb_guest_')) {
    const parts = token.split('_');
    const uname = decodeURIComponent(parts.slice(2).join('_') || 'member');
    return {
      _id: '1560067164999999001',
      id: '1560067164999999001',
      username: uname,
      avatarUrl: `https://api.dicebear.com/7.x/bottts/png?seed=${encodeURIComponent(uname)}`,
      provider: 'guest'
    };
  }
  return {
    _id: '1560067164999999001',
    id: '1560067164999999001',
    username: 'member',
    avatarUrl: 'https://api.dicebear.com/7.x/bottts/png?seed=member',
    provider: 'guest'
  };
}

app.post('/api/auth/guest', (req, res) => {
  const rawName = String(req.body?.username || 'member').trim().slice(0, 32) || 'member';
  const rawAvatar = String(req.body?.avatar || '').trim();
  const avatarUrl = /^https?:\/\//i.test(rawAvatar)
    ? rawAvatar
    : `https://api.dicebear.com/7.x/bottts/png?seed=${encodeURIComponent(rawName)}`;
  const userId = makeDiscordSnowflake();
  const token = `wb_guest_${encodeURIComponent(rawName)}`;
  const userObj = {
    _id: userId,
    id: userId,
    username: rawName,
    avatar: '',
    avatarUrl,
    provider: 'guest'
  };
  widgetbotGuestSessions.set(token, userObj);
  res.json({
    type: 'AUTH_SUCCESS',
    token,
    user: userObj
  });
});

app.get('/api/auth/fetchLatestProfile', (req, res) => {
  const u = resolveWidgetBotUserFromHeader(req.headers.authorization);
  res.json(u);
});

async function getWidgetBotGuildChannels() {
  const botGuild = await fetchLiveBotGuildStructure();
  if (botGuild && Array.isArray(botGuild.channels) && botGuild.channels.length > 0) {
    const catMap = new Map();
    (botGuild.categories || []).forEach((c, idx) => catMap.set(c.id, { name: c.name, position: idx }));
    return botGuild.channels.filter(c => c.type !== 'voice').map((c, idx) => {
      const cat = catMap.get(c.categoryId) || { name: 'CHANNELS', position: 0 };
      return {
        __typename: 'TextChannel',
        id: String(c.id),
        name: c.name,
        position: idx,
        rateLimitPerUser: 0,
        nsfw: false,
        canSend: true,
        category: { __typename: 'CategoryChannel', name: cat.name, position: cat.position },
        topic: c.topic || '',
        threads: []
      };
    });
  }
  return WIDGETBOT_DEFAULT_CHANNELS;
}

function toWidgetBotMessage(m, channelId) {
  const ts = typeof m.timestamp === 'number' ? m.timestamp : Date.now();
  const snowflakeId = /^\d{16,21}$/.test(String(m.id || '')) ? String(m.id) : makeDiscordSnowflake(ts);
  const uname = m.displayName || m.user || 'member';
  const rawAv = m.avatar || '';
  const avatarUrl = /^https?:\/\//i.test(rawAv)
    ? rawAv.replace('/svg?', '/png?')
    : `https://api.dicebear.com/7.x/bottts/png?seed=${encodeURIComponent(uname)}`;

  return {
    __typename: 'Message',
    id: snowflakeId,
    channelId: String(channelId),
    content: String(m.text || m.content || ''),
    type: 'Default',
    flags: 0,
    createdAt: ts,
    editedAt: null,
    isGuest: true,
    author: {
      __typename: 'User',
      avatarUrl,
      bot: true,
      discrim: '0000',
      id: /^\d{16,21}$/.test(String(m.authorId || '')) ? String(m.authorId) : '1560067164999999001',
      flags: 0,
      name: uname,
      roles: [],
      system: false,
      isWebhook: true,
      color: m.role === 'owner' ? 16098851 : 0
    },
    attachments: [],
    stickers: [],
    reactions: [],
    messageReference: null,
    embeds: [],
    mentions: [],
    interaction: null,
    thread: null,
    referencedMessage: null
  };
}

async function resolveSingleWidgetBotGraphQL(op, req) {
  const opName = op.operationName || '';
  const vars = op.variables || {};
  const queryStr = String(op.query || '');

  if (opName === 'Settings' || queryStr.includes('settings(id:')) {
    return {
      data: {
        settings: {
          __typename: 'Settings',
          guestMode: true,
          invite: 'https://discord.gg/VY3SHAaMnu',
          inviteButtonText: null,
          singleChannel: null,
          hideSidebar: false,
          readonly: false,
          filesEnabled: false,
          isCustomAuthEnabled: false,
          isCaptchaEnabled: false,
          captchaSiteKey: null,
          theme: {
            __typename: 'Theme',
            css: '',
            colors: {
              __typename: 'Colors',
              primary: '',
              accent: '',
              background: ''
            }
          }
        }
      }
    };
  }

  if (opName === 'ResolveInvite' || queryStr.includes('resolveInvite')) {
    return {
      data: {
        resolveInvite: 'https://discord.gg/VY3SHAaMnu'
      }
    };
  }

  if (opName === 'GuildInfo' || opName === 'Channels' || queryStr.includes('guild(id:')) {
    const [liveMeta, channels] = await Promise.all([
      fetchLiveDiscordInviteMeta(),
      getWidgetBotGuildChannels()
    ]);
    let iconHash = 'ccea7078da88d1e4e53e0dfbef612577';
    if (liveMeta.icon && liveMeta.icon.includes('/icons/')) {
      const m = liveMeta.icon.match(/\/icons\/\d+\/([a-zA-Z0-9_]+)/);
      if (m && m[1]) iconHash = m[1];
    }

    return {
      data: {
        guild: {
          __typename: 'Guild',
          id: String(vars.guild || DISCORD_GUILD_ID),
          name: liveMeta.name || 'midnight',
          icon: iconHash,
          memberCount: liveMeta.memberCount || 9,
          rulesChannelId: null,
          banner: null,
          splash: '',
          partnered: '',
          verified: '',
          tier: '',
          channels,
          roles: [
            { __typename: 'Role', id: '1560067163711213578', name: '@everyone', position: 0, color: 0, icon: null, unicodeEmoji: null }
          ],
          emojis: []
        }
      }
    };
  }

  if (
    opName === 'ChannelName' ||
    opName === 'ChannelType' ||
    opName === 'Messages' ||
    opName === 'MoreMessages' ||
    opName === 'Threads' ||
    opName === 'ForumPosts' ||
    queryStr.includes('channelV2(') ||
    queryStr.includes('messageBunch') ||
    queryStr.includes('channel(')
  ) {
    const chId = String(vars.channel || '1560067164248080506');
    const channels = await getWidgetBotGuildChannels();
    const chObj = channels.find(c => c.id === chId) || channels[0];

    if (!chatData.messages) chatData.messages = {};
    const rawList = chatData.messages[chId] || (chId === '1560067164248080509' ? chatData.messages['general'] : chatData.messages['verification']) || [];
    const formatted = rawList.map(m => toWidgetBotMessage(m, chId));

    return {
      data: {
        channel: {
          __typename: chObj.__typename || 'TextChannel',
          id: chId,
          name: chObj.name,
          rateLimitPerUser: 0,
          nsfw: false,
          canSend: true,
          threads: [],
          olderThreads: [],
          messageBunch: {
            __typename: 'MessageBunch',
            messages: formatted,
            pinnedMessages: []
          }
        }
      }
    };
  }

  if (opName === 'SendMessage' || queryStr.includes('sendMessage(')) {
    const chId = String(vars.channel || '1560067164248080506');
    const content = String(vars.content || '').trim();
    const u = resolveWidgetBotUserFromHeader(req.headers.authorization);
    const nowMs = Date.now();
    const snowflakeId = makeDiscordSnowflake(nowMs);

    if (!chatData.messages) chatData.messages = {};
    if (!chatData.messages[chId]) chatData.messages[chId] = [];

    const storedMsg = {
      id: snowflakeId,
      authorId: u.id,
      user: u.username,
      displayName: u.username,
      avatar: u.avatarUrl,
      role: 'member',
      timestamp: nowMs,
      text: content
    };
    chatData.messages[chId].push(storedMsg);
    if (chatData.messages[chId].length > 200) {
      chatData.messages[chId] = chatData.messages[chId].slice(-200);
    }
    saveChatDataToDisk();

    // Forward to Discord Webhook if configured
    const webhookTarget = (discordBridgeConfig.channelWebhooks?.[chId] || discordBridgeConfig.webhookUrl || '').trim();
    if (webhookTarget && webhookTarget.startsWith('https://discord.com/api/webhooks/')) {
      fetch(webhookTarget, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: u.username,
          avatar_url: u.avatarUrl,
          content
        })
      }).catch(() => {});
    }

    return {
      data: {
        sendMessage: toWidgetBotMessage(storedMsg, chId)
      }
    };
  }

  return { data: {} };
}

app.post('/api/graphql', async (req, res) => {
  try {
    if (Array.isArray(req.body)) {
      const results = await Promise.all(req.body.map(op => resolveSingleWidgetBotGraphQL(op, req)));
      return res.json(results);
    }
    const single = await resolveSingleWidgetBotGraphQL(req.body || {}, req);
    return res.json(single);
  } catch (e) {
    res.status(200).json(Array.isArray(req.body) ? [{ data: {} }] : { data: {} });
  }
});

function serveWidgetBotHtml(req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#36393f">
  <link href="/static/css/main.453ff4da.css" rel="stylesheet">
  <style>
    body { margin: 0; background-color: #36393f; }
    main { opacity: 0; transform: scale(.9); transition: opacity .5s ease, transform .7s ease; }
  </style>
  <script>
    (function() {
      try {
        var parentUser = null;
        try {
          if (window.parent && window.parent.localStorage) {
            var rawAuth = window.parent.localStorage.getItem('midnight_auth_user');
            if (rawAuth) parentUser = JSON.parse(rawAuth);
            var fallbackName = window.parent.localStorage.getItem('midnight_username');
            if (!parentUser && fallbackName) parentUser = { username: fallbackName };
          }
        } catch (e) {}

        var existingToken = localStorage.getItem('token');
        var existingUser = localStorage.getItem('user');
        if (!existingToken || !existingUser || parentUser) {
          var uname = (parentUser && (parentUser.profile && parentUser.profile.displayName || parentUser.username)) || 'guest_' + Math.floor(1000 + Math.random() * 9000);
          var uavatar = (parentUser && parentUser.profile && parentUser.profile.avatar) || ('https://api.dicebear.com/7.x/bottts/png?seed=' + encodeURIComponent(uname));
          if (uavatar.indexOf('/svg?') !== -1) uavatar = uavatar.replace('/svg?', '/png?');
          var uid = '1560067164999999001';
          var tok = 'wb_guest_' + encodeURIComponent(uname);
          localStorage.setItem('token', tok);
          localStorage.setItem('user', JSON.stringify({
            _id: uid,
            id: uid,
            username: uname,
            avatar: '',
            avatarUrl: uavatar,
            provider: 'guest'
          }));
        }
      } catch (e) {}
    })();
  </script>
</head>
<body>
  <div id="root"></div>
  <script src="/static/js/main.287c0214.js"></script>
</body>
</html>`);
}

app.get('/channels/:guild', serveWidgetBotHtml);
app.get('/channels/:guild/:channel', serveWidgetBotHtml);

// Async Chat, Moderation, Media & Shop API
require('./routes/asyncChat').registerAsyncChatRoutes(app);

// Native /embed/:id, /api/cg/*, /assets/*, /cg/*, and /bn/* routes for Astra cloud gaming
async function proxyAstraAsset(targetUrl, res, cacheSeconds = 3600) {
  const origin = getAstraOrigin();
  const upstream = await fetch(targetUrl, {
    headers: {
      Origin: origin,
      Referer: `${origin}/games`,
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    },
    signal: AbortSignal.timeout(12000)
  });
  if (!upstream.ok) return res.status(upstream.status).send('Astra asset not found');
  res.removeHeader('X-Frame-Options');
  res.removeHeader('Content-Security-Policy');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Cache-Control', `public, max-age=${cacheSeconds}`);
  const ct = upstream.headers.get('content-type') || 'application/octet-stream';
  res.setHeader('Content-Type', ct);
  const buf = Buffer.from(await upstream.arrayBuffer());
  return res.send(buf);
}

function forwardAstraSetCookies(upstream, res) {
  let raw = [];
  if (typeof upstream.headers.getSetCookie === 'function') {
    raw = upstream.headers.getSetCookie();
  } else {
    const single = upstream.headers.get('set-cookie');
    if (single) raw = [single];
  }
  if (!raw || !raw.length) return;
  const cleaned = raw.map(c =>
    String(c)
      .replace(/;\s*Domain=[^;]+/gi, '')
      .trim()
  ).filter(Boolean);
  if (cleaned.length) {
    res.setHeader('Set-Cookie', cleaned);
  }
}

app.get('/proxy/async.png', (req, res) => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>';
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return res.send(svg);
});

app.get('/api/embed-partner/:slug', (req, res) => {
  res.json({ ok: true, name: 'Async' });
});

app.all(['/embed/:id', '/embed/:proxy/:id'], async (req, res) => {
  try {
    const origin = getAstraOrigin();
    const astraHost = new URL(origin).host;
    const id = encodeURIComponent(req.params.id);
    const slug = String(req.params.proxy || 'async').toLowerCase();
    const headers = {
      Origin: origin,
      Referer: `${origin}/games`,
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    };
    if (req.headers.cookie) headers.Cookie = req.headers.cookie;
    const upstream = await fetch(`${origin}/embed/truffled/${id}`, {
      headers,
      signal: AbortSignal.timeout(12000)
    });
    if (!upstream.ok) return res.status(upstream.status).send(`Astra embed HTTP ${upstream.status}`);
    forwardAstraSetCookies(upstream, res);
    let html = await upstream.text();
    html = html.replace(/<meta[^>]*http-equiv=["']?(Content-Security-Policy|X-Frame-Options)["']?[^>]*>/gi, '');
    const wsHook = `<script>(function(){globalThis.__ASTRA_EMBED_PARTNER__={slug:${JSON.stringify(slug)},name:"Async"};var OrigWS=window.WebSocket;var H=${JSON.stringify(astraHost)};if(!OrigWS)return;window.WebSocket=function(u,p){try{var url=new URL(String(u),location.href);if(url.pathname.indexOf('/live-lesson')===0||url.pathname.indexOf('/study-room')===0){url.protocol='wss:';url.host=H;u=url.toString();}}catch(e){}return p!==undefined?new OrigWS(u,p):new OrigWS(u);};window.WebSocket.prototype=OrigWS.prototype;})();</script>`;
    if (/<head[^>]*>/i.test(html)) {
      html = html.replace(/<head([^>]*)>/i, `<head$1>${wsHook}`);
    } else {
      html = wsHook + html;
    }
    res.removeHeader('X-Frame-Options');
    res.removeHeader('Content-Security-Policy');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(html);
  } catch (err) {
    return res.status(502).send(`Astra embed error: ${err.message}`);
  }
});

app.all('/api/cg/*', async (req, res) => {
  try {
    const origin = getAstraOrigin();
    const target = `${origin}${req.originalUrl}`;
    const headers = {
      Origin: origin,
      Referer: `${origin}/games`,
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    };
    if (req.headers.cookie) headers.Cookie = req.headers.cookie;
    const fetchOpts = {
      method: req.method,
      headers,
      signal: AbortSignal.timeout(14000)
    };
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      fetchOpts.body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    }
    const upstream = await fetch(target, fetchOpts);
    forwardAstraSetCookies(upstream, res);
    res.status(upstream.status);
    res.removeHeader('X-Frame-Options');
    res.removeHeader('Content-Security-Policy');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const ct = upstream.headers.get('content-type') || 'application/json; charset=utf-8';
    res.setHeader('Content-Type', ct);
    const buf = Buffer.from(await upstream.arrayBuffer());
    return res.send(buf);
  } catch (err) {
    return res.status(502).json({ ok: false, error: err.message });
  }
});

app.get('/assets/*', async (req, res) => {
  const localPath = path.join(__dirname, 'public', req.path);
  if (fs.existsSync(localPath)) return res.sendFile(localPath);
  try {
    return await proxyAstraAsset(getAstraOrigin() + req.originalUrl, res, 3600);
  } catch (err) {
    return res.status(502).send(err.message);
  }
});

app.get('/cg/*', async (req, res) => {
  const localPath = path.join(__dirname, 'public', req.path);
  if (fs.existsSync(localPath)) return res.sendFile(localPath);
  try {
    return await proxyAstraAsset(getAstraOrigin() + req.originalUrl, res, 86400);
  } catch (err) {
    return res.status(502).send(err.message);
  }
});

app.get('/bn/*', async (req, res) => {
  try {
    return await proxyAstraAsset(getAstraOrigin() + req.originalUrl, res, 3600);
  } catch (err) {
    return res.status(502).send(err.message);
  }
});

// Referer-based proxy fallback for any dynamic relative path requested from inside a proxied iframe
app.use((req, res, next) => {
  const ref = req.headers.referer || '';
  const isAsyncApi = /^\/api\/(async-chat|ai|music|games|movies|linkgen|cloud|proxy|auth\/login|auth\/register|settings|health)/i.test(req.path);
  if (!isAsyncApi && !req.path.startsWith('/bare/')) {
    if (ref.includes('/api/proxy?url=')) {
      try {
        const refUrl = new URL(ref);
        const upstreamRaw = refUrl.searchParams.get('url');
        if (upstreamRaw) {
          const upstreamOrigin = new URL(upstreamRaw).origin;
          return handleProxyRequest(upstreamOrigin + req.originalUrl, req, res);
        }
      } catch {}
    } else if (ref.includes('/embed/')) {
      return handleProxyRequest(getAstraOrigin() + req.originalUrl, req, res);
    }
  }
  next();
});

// SPA fallback
function getXCloudKey(req) {
  return String(process.env.XCLOUD_API_KEY || req.headers['x-xcloud-key'] || '').trim();
}

app.get('/api/xcloud/status', (req, res) => {
  const key = getXCloudKey(req);
  res.json({ configured: Boolean(key), osTypes: ['linux', 'android'] });
});

app.post('/api/xcloud/create', async (req, res) => {
  const key = getXCloudKey(req);
  if (!key) return res.status(400).json({ error: 'XCLOUD_API_KEY is not configured. Generate a Developer API key at xcloud.inknetworks.site/dev#keys.' });
  try {
    const os = req.body?.os === 'android' ? 'android' : 'linux';
    const gpu = req.body?.gpu === false ? 'false' : 'true';
    const qs = new URLSearchParams({ site_limit: '5', delete_after: '300', gpu, os });
    const r = await fetch(`https://xcloud.inknetworks.site/api/create?${qs}`, {
      headers: { 'X-API-Key': key },
      signal: AbortSignal.timeout(25000)
    });
    const data = await r.json().catch(() => ({}));
    return res.status(r.status).json(data);
  } catch (err) {
    return res.status(502).json({ error: err.message });
  }
});

app.get('/api/xcloud/queue', async (req, res) => {
  const key = getXCloudKey(req);
  if (!key) return res.status(400).json({ error: 'XCLOUD_API_KEY is not configured.' });
  try {
    const token = String(req.query.token || '').trim();
    if (!token) return res.status(400).json({ error: 'Missing queue token.' });
    const r = await fetch(`https://xcloud.inknetworks.site/api/queue_status?token=${encodeURIComponent(token)}&wait=false`, {
      headers: { 'X-API-Key': key },
      signal: AbortSignal.timeout(10000)
    });
    const data = await r.json().catch(() => ({}));
    return res.status(r.status).json(data);
  } catch (err) {
    return res.status(502).json({ error: err.message });
  }
});

app.get('/api/xcloud/list', async (req, res) => {
  const key = getXCloudKey(req);
  if (!key) return res.status(400).json({ error: 'XCLOUD_API_KEY is not configured.' });
  try {
    const r = await fetch('https://xcloud.inknetworks.site/api/dev/list', {
      headers: { 'X-API-Key': key },
      signal: AbortSignal.timeout(10000)
    });
    const data = await r.json().catch(() => ({}));
    return res.status(r.status).json(data);
  } catch (err) {
    return res.status(502).json({ error: err.message });
  }
});

app.post('/api/xcloud/:action(start|stop|restart|delete)/:id', async (req, res) => {
  const key = getXCloudKey(req);
  if (!key) return res.status(400).json({ error: 'XCLOUD_API_KEY is not configured.' });
  try {
    const { action, id } = req.params;
    const r = await fetch(`https://xcloud.inknetworks.site/api/${action}/${encodeURIComponent(id)}`, {
      headers: { 'X-API-Key': key },
      signal: AbortSignal.timeout(10000)
    });
    const data = await r.json().catch(() => ({}));
    return res.status(r.status).json(data);
  } catch (err) {
    return res.status(502).json({ error: err.message });
  }
});

// ==================== STEALTH VANILLAPXY ENGINE & MULTI-OS VM IMAGES ====================
function decodeBase64Url(token) {
  const s = String(token || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  try {
    const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
    const decoded = Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64').toString('utf8');
    if (/^https?:\/\//i.test(decoded)) return decoded;
  } catch {}
  try {
    const dec = decodeURIComponent(s);
    if (/^https?:\/\//i.test(dec)) return dec;
  } catch {}
  return '';
}

function encodeBase64Url(str) {
  return Buffer.from(String(str), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function rewriteVanillaUrl(rawRef, baseUrl, vpn, region) {
  const ref = String(rawRef || '').trim();
  if (!ref || /^(#|javascript:|data:|mailto:|tel:|blob:|about:)/i.test(ref)) return rawRef;
  if (ref.startsWith('/v?u=') || ref.startsWith('/v/')) return ref;
  try {
    const abs = new URL(ref, baseUrl).toString();
    if (!/^https?:\/\//i.test(abs)) return rawRef;
    const qs = vpn ? `&vpn=1&region=${encodeURIComponent(region || 'auto')}` : '';
    return `/v?u=${encodeBase64Url(abs)}${qs}`;
  } catch {
    return rawRef;
  }
}

function getAdminSecret() {
  return String(process.env.ADMIN_PANEL_SECRET || '').trim();
}

function getAdminSigningKey() {
  const secret = getAdminSecret();
  if (!secret) return '';
  return crypto.createHash('sha256').update('async-adm-v2:' + secret).digest('hex');
}

// Extra admin passcodes accepted on top of the main ADMIN_PANEL_SECRET passcode.
// Comma-separated list in ADMIN_PANEL_EXTRA_PASSCODES (defaults to the secondary owner passcode).
const DEFAULT_EXTRA_ADMIN_PASSCODES = ['secondaryadmin13579'];

function safeEqualString(a, b) {
  const ha = crypto.createHash('sha256').update(String(a), 'utf8').digest();
  const hb = crypto.createHash('sha256').update(String(b), 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

function verifyExtraAdminPasscode(pass) {
  const raw = String(process.env.ADMIN_PANEL_EXTRA_PASSCODES || '').trim();
  const list = raw
    ? raw.split(',').map(s => s.trim()).filter(Boolean)
    : DEFAULT_EXTRA_ADMIN_PASSCODES;
  let ok = false;
  for (const candidate of list) {
    if (safeEqualString(pass, candidate)) ok = true;
  }
  return ok;
}

function verifyAdminPasscode(pass, storedSecret) {
  if (!pass) return false;
  if (verifyExtraAdminPasscode(pass)) return true;
  if (!storedSecret) return false;
  if (storedSecret.startsWith('scrypt$')) {
    const parts = storedSecret.split('$');
    if (parts.length !== 3) return false;
    const [, saltHex, hashHex] = parts;
    if (!saltHex || !hashHex) return false;
    try {
      const derived = crypto.scryptSync(pass, saltHex, 64).toString('hex');
      const a = Buffer.from(derived, 'utf8');
      const b = Buffer.from(hashHex, 'utf8');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    } catch {
      return false;
    }
  }
  const a = Buffer.from(pass, 'utf8');
  const b = Buffer.from(storedSecret, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const adminLoginBuckets = new Map();

function signAdminToken() {
  const key = getAdminSigningKey();
  if (!key) return '';
  const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const payload = `adm1.${exp}`;
  const sig = crypto.createHmac('sha256', key).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token) {
  const key = getAdminSigningKey();
  if (!key || !token) return false;
  const parts = String(token).trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'adm1') return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const expected = crypto.createHmac('sha256', key).update(`${parts[0]}.${parts[1]}`).digest('hex');
  const a = Buffer.from(String(parts[2] || ''), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function requireOwnerUser(req) {
  const adminHdr = String(req.headers['x-async-admin'] || '').trim();
  const bearer = extractBearerToken(req);
  if (verifyAdminToken(adminHdr) || (bearer && bearer.startsWith('adm1.') && verifyAdminToken(bearer))) {
    return { username: 'admin', role: 'owner' };
  }
  if (!bearer || !pgDb?.isDbConfigured?.()) return null;
  try {
    const u = await pgDb.findSessionUser(bearer);
    if (!u) return null;
    const uname = String(u.username || '').toLowerCase();
    const envOwner = process.env.MIDNIGHT_OWNER ? String(process.env.MIDNIGHT_OWNER).toLowerCase() : '';
    const isOwner = u.role === 'owner' || uname === 'ktxoj' || uname === 'ktxojdev' || (envOwner && uname === envOwner);
    return isOwner ? u : null;
  } catch {
    return null;
  }
}

app.post('/api/live/admin/login', (req, res) => {
  const secret = getAdminSecret();
  if (!secret) return res.status(503).json({ error: 'Admin secret not configured on server' });
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  const now = Date.now();
  const bucket = adminLoginBuckets.get(ip);
  if (bucket && bucket.resetAt > now && bucket.fails >= 6) {
    return res.status(429).json({ error: 'Too many failed attempts. Try again later.' });
  }
  const pass = String((req.body && req.body.passcode) || '').trim();
  if (!pass) return res.status(400).json({ error: 'Passcode required' });
  if (!verifyAdminPasscode(pass, secret)) {
    const cur = (bucket && bucket.resetAt > now) ? bucket : { fails: 0, resetAt: now + 15 * 60 * 1000 };
    cur.fails += 1;
    adminLoginBuckets.set(ip, cur);
    return res.status(401).json({ error: 'Invalid passcode' });
  }
  adminLoginBuckets.delete(ip);
  res.json({ ok: true, token: signAdminToken() });
});

app.get('/api/live/admin/verify', async (req, res) => {
  const owner = await requireOwnerUser(req);
  res.json({ ok: Boolean(owner) });
});

app.post('/api/live/heartbeat', async (req, res) => {
  try {
    const { clientId, page, viewport, visitorName } = req.body || {};
    const cid = String(clientId || '').trim().slice(0, 80);
    if (!cid) return res.status(400).json({ error: 'clientId required' });

    let username = '';
    const token = extractBearerToken(req);
    if (token && pgDb?.isDbConfigured?.()) {
      try {
        const u = await pgDb.findSessionUser(token);
        if (u?.username) username = u.username;
      } catch {}
    }

    if (!pgDb?.isDbConfigured?.()) {
      return res.json({ ok: true, announcements: [], messages: [], visitorLock: { locked: false, message: '' } });
    }

    const city = String(req.headers['x-vercel-ip-city'] || '').trim();
    const country = String(req.headers['x-vercel-ip-country'] || '').trim();
    const location = [decodeURIComponent(city || ''), country].filter(Boolean).join(', ');

    const isAdmin = Boolean(await requireOwnerUser(req));
    const visitorRow = await pgDb.upsertLiveVisitor({
      clientId: cid,
      page: String(page || 'home'),
      userAgent: req.headers['user-agent'] || '',
      viewport: String(viewport || ''),
      username,
      visitorName: String(visitorName || '').trim(),
      location,
      isAdmin
    });
    const [announcements, messages, commands, siteConfig, ownerOnline, adminChatAlerts] = await Promise.all([
      pgDb.listRecentLiveAnnouncements({ minutes: 15, limit: 10 }),
      pgDb.getLiveChatMessages(cid),
      pgDb.listLiveCommandsForClient(cid, 2),
      pgDb.getLiveSiteConfig(),
      pgDb.isOwnerOnline(),
      isAdmin ? pgDb.listAdminChatAlerts() : Promise.resolve([])
    ]);
    res.json({
      ok: true,
      announcements,
      messages,
      commands,
      siteConfig,
      ownerOnline,
      adminChatAlerts,
      visitorLock: {
        locked: Boolean(visitorRow?.is_locked),
        message: visitorRow?.lock_message || ''
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Heartbeat failed' });
  }
});

app.post('/api/live/offline', async (req, res) => {
  try {
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { body = {}; }
    }
    const cid = String((body && body.clientId) || '').trim().slice(0, 80);
    if (!cid) return res.status(400).json({ error: 'clientId required' });
    if (pgDb?.isDbConfigured?.()) {
      await pgDb.markLiveVisitorOffline(cid);
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Offline update failed' });
  }
});

app.post('/api/live/chat/unlock', async (req, res) => {
  try {
    const cid = String((req.body && req.body.clientId) || '').trim().slice(0, 80);
    if (!cid) return res.status(400).json({ error: 'clientId required' });
    if (pgDb?.isDbConfigured?.()) {
      await pgDb.markVisitorChatUnlocked(cid);
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Unlock notify failed' });
  }
});

app.post('/api/live/chat/reply', async (req, res) => {
  try {
    const { clientId, body, imageUrl, replyToId } = req.body || {};
    const cid = String(clientId || '').trim().slice(0, 80);
    const cleanBody = String(body || '').trim();
    const cleanImg = String(imageUrl || '').trim();
    if (!cid || (!cleanBody && !cleanImg)) return res.status(400).json({ error: 'Message text or image required' });
    if (!pgDb?.isDbConfigured?.()) return res.status(503).json({ error: 'Database unavailable' });
    const message = await pgDb.addLiveChatMessage({ clientId: cid, sender: 'visitor', body: cleanBody, imageUrl: cleanImg, replyToId });
    if (!message) return res.status(400).json({ error: 'Invalid message or image' });
    res.json({ ok: true, message });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Reply failed' });
  }
});

app.patch('/api/live/chat/message/:id', async (req, res) => {
  try {
    const { clientId, body } = req.body || {};
    const message = await pgDb.editLiveChatMessage({ id: req.params.id, clientId, body, isAdmin: false });
    if (!message) return res.status(404).json({ error: 'Message not found or unauthorized' });
    res.json({ ok: true, message });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Edit failed' });
  }
});

app.delete('/api/live/chat/message/:id', async (req, res) => {
  try {
    const cid = String((req.body && req.body.clientId) || req.query.clientId || '').trim();
    const ok = await pgDb.deleteLiveChatMessage({ id: req.params.id, clientId: cid, isAdmin: false });
    if (!ok) return res.status(404).json({ error: 'Message not found or unauthorized' });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Delete failed' });
  }
});

app.post('/api/live/chat/message/:id/react', async (req, res) => {
  try {
    const { clientId, emoji } = req.body || {};
    const message = await pgDb.toggleLiveChatReaction({ id: req.params.id, clientId, emoji, actor: clientId });
    if (!message) return res.status(404).json({ error: 'Message not found' });
    res.json({ ok: true, message });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Reaction failed' });
  }
});

app.get('/api/live/owner/state', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  try {
    const [visitors, recentVisitors, announcements, siteConfig, stats] = await Promise.all([
      pgDb.listActiveLiveVisitors(),
      pgDb.listRecentLiveVisitors(40),
      pgDb.listRecentLiveAnnouncements({ minutes: 720, limit: 25 }),
      pgDb.getLiveSiteConfig(),
      pgDb.getLiveOverviewStats()
    ]);
    res.json({ ok: true, visitors, recentVisitors, announcements, siteConfig, stats });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load live state' });
  }
});

app.post('/api/live/owner/command', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  try {
    const { targetClientId, action, payload } = req.body || {};
    const target = String(targetClientId || 'ALL').trim() || 'ALL';
    const act = String(action || '').trim();
    const cleanPayload = payload && typeof payload === 'object' ? payload : {};
    if (act === 'kick' && target !== 'ALL') {
      await pgDb.setVisitorLock(target, {
        locked: true,
        message: cleanPayload.message || 'Your session has been locked by Async Admin.'
      });
    } else if (act === 'unkick') {
      if (target === 'ALL') await pgDb.unlockAllVisitors();
      else await pgDb.setVisitorLock(target, { locked: false, message: '' });
    }
    const cmd = await pgDb.queueLiveCommand({
      targetClientId: target,
      action: act,
      payload: cleanPayload
    });
    if (!cmd) return res.status(400).json({ error: 'Valid action required' });
    res.json({ ok: true, command: cmd });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to queue command' });
  }
});

app.post('/api/live/owner/config', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  try {
    const { key, value } = req.body || {};
    const cleanKey = String(key || '').trim();
    if (!cleanKey) return res.status(400).json({ error: 'Config key required' });
    const siteConfig = await pgDb.setLiveSiteConfig(cleanKey, value || {});
    res.json({ ok: true, siteConfig });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to update config' });
  }
});

app.delete('/api/live/owner/announce/:id', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  try {
    await pgDb.deleteLiveAnnouncement(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to delete announcement' });
  }
});

app.get('/api/live/owner/users', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  try {
    const q = String(req.query.q || '').trim();
    const users = await pgDb.listAllUsersForOwner(q, 60);
    res.json({ ok: true, users });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to list users' });
  }
});

app.post('/api/live/owner/users/:id', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  try {
    const { plan, role } = req.body || {};
    const updated = await pgDb.updateUserPlanAndRole(req.params.id, { plan, role });
    if (!updated) return res.status(400).json({ error: 'User not found or no valid update' });
    res.json({ ok: true, user: updated });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to update user' });
  }
});

app.post('/api/live/owner/announce', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  try {
    const { title, message } = req.body || {};
    const cleanMessage = String(message || '').trim();
    if (!cleanMessage) return res.status(400).json({ error: 'Announcement message is required' });
    const announcement = await pgDb.createLiveAnnouncement({
      title: String(title || 'Async').trim() || 'Async',
      message: cleanMessage,
      createdBy: owner.username
    });
    res.json({ ok: true, announcement });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to post announcement' });
  }
});

app.post('/api/live/owner/visitors/:clientId/rename', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  try {
    const cid = String(req.params.clientId || '').trim();
    const label = String((req.body && req.body.label) || '').trim();
    const updated = await pgDb.renameLiveVisitor(cid, label);
    res.json({ ok: true, visitor: updated });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to rename visitor' });
  }
});

app.post('/api/live/owner/visitors/:clientId/lock', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  try {
    const cid = String(req.params.clientId || '').trim();
    if (!cid) return res.status(400).json({ error: 'clientId required' });
    const locked = Boolean(req.body && req.body.locked);
    const message = String((req.body && req.body.message) || '').trim();
    const visitor = await pgDb.setVisitorLock(cid, { locked, message });
    await pgDb.queueLiveCommand({
      targetClientId: cid,
      action: locked ? 'kick' : 'unkick',
      payload: locked ? { message: visitor?.lockMessage || message || 'Your session has been locked by Async Admin.' } : {}
    });
    res.json({ ok: true, visitor });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to update visitor lock' });
  }
});

app.get('/api/live/owner/chat/:clientId', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  try {
    const cid = String(req.params.clientId || '').trim();
    const messages = await pgDb.getLiveChatMessages(cid);
    res.json({ ok: true, messages });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load chat' });
  }
});

app.post('/api/live/owner/chat/:clientId', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  try {
    const cid = String(req.params.clientId || '').trim();
    const body = String((req.body && req.body.body) || '').trim();
    const imageUrl = String((req.body && req.body.imageUrl) || '').trim();
    const replyToId = req.body?.replyToId;
    if (!cid || (!body && !imageUrl)) return res.status(400).json({ error: 'Message text or image is required' });
    const message = await pgDb.addLiveChatMessage({ clientId: cid, sender: 'owner', body, imageUrl, replyToId });
    if (!message) return res.status(400).json({ error: 'Invalid message or image' });
    res.json({ ok: true, message });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to send chat message' });
  }
});

app.delete('/api/live/owner/chat/:clientId', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  try {
    const cid = String(req.params.clientId || '').trim();
    await pgDb.clearLiveChatMessages(cid);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to clear chat' });
  }
});

app.patch('/api/live/owner/chat/:clientId/:id', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  try {
    const message = await pgDb.editLiveChatMessage({
      id: req.params.id,
      clientId: req.params.clientId,
      body: req.body?.body,
      isAdmin: true
    });
    if (!message) return res.status(404).json({ error: 'Message not found' });
    res.json({ ok: true, message });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Edit failed' });
  }
});

app.delete('/api/live/owner/chat/:clientId/:id', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  try {
    const ok = await pgDb.deleteLiveChatMessage({
      id: req.params.id,
      clientId: req.params.clientId,
      isAdmin: true
    });
    if (!ok) return res.status(404).json({ error: 'Message not found' });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Delete failed' });
  }
});

app.post('/api/live/owner/chat/:clientId/:id/react', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  try {
    const message = await pgDb.toggleLiveChatReaction({
      id: req.params.id,
      clientId: req.params.clientId,
      emoji: req.body?.emoji,
      actor: 'owner'
    });
    if (!message) return res.status(404).json({ error: 'Message not found' });
    res.json({ ok: true, message });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Reaction failed' });
  }
});

// ==================== WATCH PARTY ROUTES ====================
app.post('/api/watchparty/create', async (req, res) => {
  try {
    const { hostClientId, hostName, mediaType, mediaId, mediaTitle, poster, season, episode, provider } = req.body || {};
    if (!pgDb?.isDbConfigured?.()) return res.status(503).json({ error: 'Database unavailable' });
    const party = await pgDb.createWatchParty({
      hostClientId,
      hostName,
      mediaType,
      mediaId,
      mediaTitle,
      poster,
      season,
      episode,
      provider
    });
    if (!party) return res.status(400).json({ error: 'Missing required Watch Party details' });
    res.json({ ok: true, party });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not create Watch Party' });
  }
});

app.get('/api/watchparty/:code', async (req, res) => {
  try {
    if (!pgDb?.isDbConfigured?.()) return res.status(503).json({ error: 'Database unavailable' });
    const state = await pgDb.getWatchPartyState(req.params.code, {
      clientId: req.query.clientId || '',
      name: req.query.name || 'Guest'
    });
    if (!state) return res.status(404).json({ error: 'Watch Party not found' });
    res.json({ ok: true, ...state });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not fetch Watch Party' });
  }
});

app.post('/api/watchparty/:code/sync', async (req, res) => {
  try {
    const party = await pgDb.syncWatchParty(req.params.code, req.body || {});
    if (!party) return res.status(403).json({ error: 'Not host or room not found' });
    res.json({ ok: true, party });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Sync failed' });
  }
});

app.post('/api/watchparty/:code/burst', async (req, res) => {
  try {
    const burst = await pgDb.triggerWatchPartyBurst(req.params.code, req.body || {});
    if (!burst) return res.status(404).json({ error: 'Room not found' });
    res.json({ ok: true, burst });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Burst failed' });
  }
});

app.post('/api/watchparty/:code/leave', async (req, res) => {
  try {
    await pgDb.leaveWatchParty(req.params.code, req.body?.clientId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Leave failed' });
  }
});

app.post('/api/watchparty/:code/chat', async (req, res) => {
  try {
    const message = await pgDb.addWatchPartyMessage(req.params.code, req.body || {});
    if (!message) return res.status(400).json({ error: 'Invalid chat message' });
    res.json({ ok: true, message });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Chat failed' });
  }
});

app.patch('/api/watchparty/:code/chat/:id', async (req, res) => {
  try {
    const message = await pgDb.editWatchPartyMessage(req.params.code, {
      id: req.params.id,
      clientId: req.body?.clientId,
      body: req.body?.body
    });
    if (!message) return res.status(404).json({ error: 'Message not found or unauthorized' });
    res.json({ ok: true, message });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Edit failed' });
  }
});

app.delete('/api/watchparty/:code/chat/:id', async (req, res) => {
  try {
    const cid = String((req.body && req.body.clientId) || req.query.clientId || '').trim();
    const ok = await pgDb.deleteWatchPartyMessage(req.params.code, { id: req.params.id, clientId: cid });
    if (!ok) return res.status(404).json({ error: 'Message not found or unauthorized' });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Delete failed' });
  }
});

app.post('/api/watchparty/:code/chat/:id/react', async (req, res) => {
  try {
    const { clientId, emoji } = req.body || {};
    const message = await pgDb.toggleWatchPartyReaction(req.params.code, {
      id: req.params.id,
      emoji,
      actor: clientId
    });
    if (!message) return res.status(404).json({ error: 'Message not found' });
    res.json({ ok: true, message });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Reaction failed' });
  }
});

// ==================== COMMUNITY HUB, KEYS, POLLS, MUSIC PARTY & CO-PILOT ====================
app.get('/api/live/owner/keys', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  res.json({ ok: true, keys: community.getRuntimeKeyStatus() });
});

app.post('/api/live/owner/keys', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  try {
    const keys = community.saveRuntimeKeys(req.body?.keys || {});
    res.json({ ok: true, keys });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not save keys' });
  }
});

app.get('/api/community/lobby', (req, res) => {
  res.json({ ok: true, ...community.getLobbySnapshot() });
});

app.post('/api/community/presence', (req, res) => {
  const entry = community.updatePresence(req.body || {});
  if (!entry) return res.status(400).json({ error: 'clientId required' });
  res.json({ ok: true, entry });
});

app.get('/api/community/activity', (req, res) => {
  res.json({ ok: true, activity: community.getActivity(req.query.limit || 20) });
});

app.get('/api/community/profile/:clientId', (req, res) => {
  const profile = community.getProfile(req.params.clientId, req.query.name || 'Guest');
  if (!profile) return res.status(400).json({ error: 'Invalid clientId' });
  res.json({ ok: true, profile });
});

app.post('/api/community/xp', (req, res) => {
  const profile = community.awardXp(req.body || {});
  if (!profile) return res.status(400).json({ error: 'clientId required' });
  res.json({ ok: true, profile });
});

app.get('/api/community/leaderboard', (req, res) => {
  res.json({ ok: true, leaderboard: community.getLeaderboard(req.query.limit || 12) });
});

// Synced Listening Parties (Music)
app.post('/api/music/party/create', (req, res) => {
  const party = community.createMusicParty(req.body || {});
  if (!party) return res.status(400).json({ error: 'hostClientId required' });
  res.json({ ok: true, party });
});

app.get('/api/music/party/:code', (req, res) => {
  const party = community.getMusicParty(req.params.code, {
    clientId: req.query.clientId || '',
    name: req.query.name || 'Guest'
  });
  if (!party) return res.status(404).json({ error: 'Listening Party not found' });
  res.json({ ok: true, party });
});

app.post('/api/music/party/:code/sync', (req, res) => {
  const party = community.syncMusicParty(req.params.code, req.body || {});
  if (!party) return res.status(403).json({ error: 'Not host or party not found' });
  res.json({ ok: true, party });
});

app.post('/api/music/party/:code/chat', (req, res) => {
  const message = community.addMusicPartyMessage(req.params.code, req.body || {});
  if (!message) return res.status(400).json({ error: 'Invalid message' });
  res.json({ ok: true, message });
});

app.post('/api/music/party/:code/burst', (req, res) => {
  const burst = community.burstMusicParty(req.params.code, req.body || {});
  if (!burst) return res.status(404).json({ error: 'Party not found' });
  res.json({ ok: true, burst });
});

app.post('/api/music/party/:code/leave', (req, res) => {
  community.leaveMusicParty(req.params.code, req.body?.clientId);
  res.json({ ok: true });
});

// Game Rooms & Quick Tournaments
app.get('/api/games/rooms', (req, res) => {
  res.json({ ok: true, rooms: community.listGameRooms() });
});

app.post('/api/games/rooms/create', (req, res) => {
  const room = community.createGameRoom(req.body || {});
  if (!room) return res.status(400).json({ error: 'hostClientId required' });
  res.json({ ok: true, room });
});

app.get('/api/games/rooms/:code', (req, res) => {
  const room = community.getGameRoom(req.params.code, {
    clientId: req.query.clientId || '',
    name: req.query.name || 'Guest'
  });
  if (!room) return res.status(404).json({ error: 'Game room not found' });
  res.json({ ok: true, room });
});

app.post('/api/games/rooms/:code/score', (req, res) => {
  const room = community.submitGameRoomScore(req.params.code, req.body || {});
  if (!room) return res.status(400).json({ error: 'Room not found or invalid score' });
  res.json({ ok: true, room });
});

// Cross-Device Save-State Sync
app.post('/api/community/sync/save', (req, res) => {
  const saved = community.saveSyncState(req.body || {});
  res.json({ ok: true, ...saved });
});

app.get('/api/community/sync/:code', (req, res) => {
  const entry = community.loadSyncState(req.params.code);
  if (!entry) return res.status(404).json({ error: 'Sync code not found' });
  res.json({ ok: true, ...entry });
});

// Shareable Custom Themes
app.post('/api/community/themes', (req, res) => {
  const saved = community.saveCustomTheme(req.body || {});
  res.json({ ok: true, theme: saved });
});

app.get('/api/community/themes/:code', (req, res) => {
  const entry = community.getCustomTheme(req.params.code);
  if (!entry) return res.status(404).json({ error: 'Theme code not found' });
  res.json({ ok: true, theme: entry });
});

// Community Requests & Live Polls
app.get('/api/community/requests', (req, res) => {
  res.json({ ok: true, requests: community.listRequests() });
});

app.post('/api/community/requests', (req, res) => {
  const item = community.createRequest(req.body || {});
  if (!item) return res.status(400).json({ error: 'Title required' });
  res.json({ ok: true, request: item });
});

app.post('/api/community/requests/:id/vote', (req, res) => {
  const item = community.toggleRequestVote(req.params.id, req.body?.clientId, req.body?.name);
  if (!item) return res.status(404).json({ error: 'Request not found' });
  res.json({ ok: true, request: item });
});

app.delete('/api/live/owner/requests/:id', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  community.deleteRequest(req.params.id);
  res.json({ ok: true });
});

app.get('/api/community/polls', (req, res) => {
  res.json({ ok: true, polls: community.listPolls() });
});

app.post('/api/community/polls/:id/vote', (req, res) => {
  const poll = community.votePoll(req.params.id, req.body?.optionId, req.body?.clientId, req.body?.name);
  if (!poll) return res.status(404).json({ error: 'Poll or option not found' });
  res.json({ ok: true, poll });
});

app.post('/api/live/owner/polls', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  const poll = community.createPoll(req.body || {});
  if (!poll) return res.status(400).json({ error: 'Question and at least 2 options required' });
  res.json({ ok: true, poll });
});

app.delete('/api/live/owner/polls/:id', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  community.deletePoll(req.params.id);
  res.json({ ok: true });
});

// ---------- Wave 2: Universal Join, Soundboard, Daily Challenge, Queues, Events, Mod Roles ----------
app.get('/api/community/join/:code', async (req, res) => {
  const found = community.resolveUniversalCode(req.params.code);
  if (found) return res.json({ ok: true, ...found });
  if (pgDb?.isDbConfigured?.()) {
    try {
      const wp = await pgDb.getWatchPartyState(req.params.code, { clientId: req.query.clientId || '', name: req.query.name || 'Guest' });
      if (wp?.party) return res.json({ ok: true, kind: 'watch', code: wp.party.code, data: wp.party });
    } catch {}
  }
  return res.status(404).json({ error: 'Code not found' });
});

app.get('/api/community/soundboard/:room', (req, res) => {
  res.json({ ok: true, last: community.getSoundboard(req.params.room) });
});

app.post('/api/community/soundboard/:room', (req, res) => {
  const evt = community.triggerSoundboard(req.params.room, req.body || {});
  res.json({ ok: true, event: evt });
});

app.get('/api/community/challenge', (req, res) => {
  res.json({ ok: true, challenge: community.getDailyChallenge() });
});

app.post('/api/community/challenge/submit', (req, res) => {
  const ch = community.submitDailyChallenge(req.body || {});
  if (!ch) return res.status(400).json({ error: 'clientId and valid score required' });
  res.json({ ok: true, challenge: ch });
});

app.post('/api/community/queues/create', (req, res) => {
  const q = community.createQueue(req.body || {});
  res.json({ ok: true, queue: q });
});

app.get('/api/community/queues/:code', (req, res) => {
  const q = community.getQueue(req.params.code);
  if (!q) return res.status(404).json({ error: 'Queue not found' });
  res.json({ ok: true, queue: q });
});

app.post('/api/community/queues/:code/add', (req, res) => {
  const q = community.addQueueItem(req.params.code, req.body || {});
  if (!q) return res.status(400).json({ error: 'Queue not found or invalid title' });
  res.json({ ok: true, queue: q });
});

app.post('/api/community/queues/:code/vote', (req, res) => {
  const q = community.voteQueueItem(req.params.code, req.body?.itemId, req.body?.clientId);
  if (!q) return res.status(404).json({ error: 'Queue or item not found' });
  res.json({ ok: true, queue: q });
});

app.get('/api/community/events', (req, res) => {
  res.json({ ok: true, events: community.listEvents() });
});

app.post('/api/live/owner/events', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  const evt = community.createEvent(req.body || {});
  if (!evt) return res.status(400).json({ error: 'Title and valid start time required' });
  res.json({ ok: true, event: evt });
});

app.delete('/api/live/owner/events/:id', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  community.deleteEvent(req.params.id);
  res.json({ ok: true });
});

app.get('/api/live/owner/mods', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  res.json({ ok: true, mods: community.listModCodes() });
});

app.post('/api/live/owner/mods', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  const mod = community.createModCode(req.body || {});
  res.json({ ok: true, mod });
});

app.delete('/api/live/owner/mods/:id', async (req, res) => {
  const owner = await requireOwnerUser(req);
  if (!owner) return res.status(403).json({ error: 'Owner access required' });
  community.deleteModCode(req.params.id);
  res.json({ ok: true });
});

app.post('/api/live/mod/login', (req, res) => {
  const match = community.verifyModCode(req.body?.code || '');
  if (!match) return res.status(403).json({ error: 'Invalid or expired mod code' });
  res.json({ ok: true, mod: match });
});

// ---------- Socials by Async (Twitter/X + Threads + IG + YT Real Feed) ----------
app.get('/api/socials/posts', (req, res) => {
  const data = community.listSocialPosts({
    clientId: String(req.query.clientId || ''),
    tab: String(req.query.tab || 'foryou'),
    q: String(req.query.q || '')
  });
  res.json({ ok: true, ...data });
});

app.post('/api/socials/posts', (req, res) => {
  const post = community.createSocialPost(req.body || {});
  if (!post) return res.status(400).json({ error: 'Write a post or attach an image/video URL.' });
  res.json({ ok: true, post });
});

app.post('/api/socials/posts/:id/like', (req, res) => {
  const post = community.toggleSocialPostField(req.params.id, 'likes', req.body?.clientId);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  res.json({ ok: true, post });
});

app.post('/api/socials/posts/:id/repost', (req, res) => {
  const post = community.toggleSocialPostField(req.params.id, 'reposts', req.body?.clientId);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  res.json({ ok: true, post });
});

app.post('/api/socials/posts/:id/bookmark', (req, res) => {
  const post = community.toggleSocialPostField(req.params.id, 'bookmarks', req.body?.clientId);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  res.json({ ok: true, post });
});

app.post('/api/socials/posts/:id/reply', (req, res) => {
  const out = community.addSocialReply(req.params.id, req.body || {});
  if (!out) return res.status(400).json({ error: 'Reply text required' });
  res.json({ ok: true, ...out });
});

app.delete('/api/socials/posts/:id', (req, res) => {
  const cid = String(req.body?.clientId || req.query.clientId || '');
  const ok = community.deleteSocialPost(req.params.id, cid);
  if (!ok) return res.status(404).json({ error: 'Post not found or unauthorized' });
  res.json({ ok: true });
});

app.post('/api/socials/follow', (req, res) => {
  const out = community.toggleSocialFollow(req.body?.clientId, req.body?.handle);
  if (!out) return res.status(400).json({ error: 'clientId and handle required' });
  res.json({ ok: true, ...out });
});

// Smart AI Co-Pilot (works with Cloudflare Workers AI + smart local fallback)
app.post('/api/ai/copilot', async (req, res) => {
  const { kind = 'pick_movie', title = '', description = '', mood = 'fun' } = req.body || {};
  const prompt = kind === 'summarize_video'
    ? `Summarize this video in 3 crisp bullet points:\nTitle: ${title}\nDescription: ${String(description || '').slice(0, 1200)}`
    : kind === 'explain_game'
      ? `Give a quick, fun 3-bullet beginner guide for the game "${title}".`
      : `Recommend 3 great movies or TV shows for someone in a "${mood}" mood. Format as short bullets with title + 1-line pitch.`;

  if (isCloudflareAiConfigured()) {
    try {
      const r = await fetch(cloudflareAiUrl(), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${getCfApiToken()}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: DEFAULT_CF_MODEL,
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 450
        }),
        signal: AbortSignal.timeout(12000)
      });
      const d = await r.json().catch(() => null);
      const text = d?.choices?.[0]?.message?.content;
      if (text) return res.json({ ok: true, source: 'cloudflare', text });
    } catch {}
  }

  // Clean zero-key local fallback
  if (kind === 'summarize_video') {
    const snippet = String(description || '').replace(/\s+/g, ' ').trim().slice(0, 260);
    return res.json({
      ok: true,
      source: 'local',
      text: snippet
        ? `• **Topic:** ${title}\n• **Overview:** ${snippet}${snippet.length >= 260 ? '…' : ''}\n• Add your Cloudflare key in **Admin Panel → Keys** for full AI summaries.`
        : `• **Topic:** ${title}\n• No video description was returned.\n• Add your Cloudflare key in **Admin Panel → Keys** for AI summaries.`
    });
  }
  return res.json({
    ok: true,
    source: 'local',
    text: `• **Trending pick (${mood} mood):** Check the Top 10 row in **Movies & TV** and launch a **Watch Party**!\n• Add your Cloudflare key in **Admin Panel → Keys** to unlock personalized AI Co-Pilot picks.`
  });
});

// Unknown page paths: API/asset-looking URLs get a real 404, anything else opens the Async app
// (instead of the legacy ClassLink/Khan static pages that used to be served here).
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/') || /\.[a-z0-9]{1,8}$/i.test(req.path)) {
    return res.status(404).type('text/plain').send('Not found');
  }
  return sendAppIndex(req, res);
});

// Create HTTP server
const server = http.createServer(app);

// Firefox-in-WASM networking: the VM page opens a Wisp WebSocket to /firefox-vm/wisp/.
// wisp-js tunnels those connections so pages inside the in-browser Firefox can load.
let wispRelay = null;
try {
  ({ server: wispRelay } = require('@mercuryworkshop/wisp-js/server'));
  if (wispRelay && wispRelay.options) {
    wispRelay.options.allow_loopback_ips = true;
  }
} catch (err) {
  console.warn('Wisp relay unavailable (Firefox VM will not load web pages):', err.message);
}

server.on('upgrade', (req, socket, head) => {
  const reqUrl = String(req.url || '');
  if (reqUrl.startsWith('/firefox-vm/wisp') && wispRelay) {
    try {
      wispRelay.routeRequest(req, socket, head);
      return;
    } catch (err) {
      console.warn('Wisp relay error:', err.message);
    }
  }
  // No other WebSocket endpoints live on this server.
  if (socket && !socket.destroyed) socket.destroy();
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`🌙 midnight server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
