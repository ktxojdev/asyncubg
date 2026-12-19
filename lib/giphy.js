// GIPHY GIF search + trending, shared by /api/async-chat/gifs (React chat) and /api/chat/gifs.
//
// GIPHY_API_KEY (set it as a Railway variable / in .env) is used when present; otherwise we fall
// back to the public web-client key that giphy.com's own browser app uses, so GIFs work out of the
// box with no signup. Rating pg-13 keeps results safe for a general chat.
const GIPHY_BASE = 'https://api.giphy.com/v1/gifs';
const GIPHY_PUBLIC_WEB_KEY = 'GlVGYHkr3WSBnllca54iNt0yFbjz7L65';

function giphyKey() {
  return String(process.env.GIPHY_API_KEY || '').trim() || GIPHY_PUBLIC_WEB_KEY;
}

function mapGif(g) {
  const images = g.images || {};
  const pick = (...keys) => {
    for (const k of keys) {
      const v = images[k];
      if (v && v.url) return v;
    }
    return null;
  };
  const full = pick('fixed_height', 'downsized_medium', 'downsized', 'original');
  const small = pick('fixed_height_small', 'fixed_width_small', 'downsized_still', 'original') || full;
  if (!full) return null;
  return {
    id: g.id,
    title: (g.title || '').trim() || 'GIF',
    url: full.url,
    preview: small.url,
    width: Number(full.width || 0) || undefined,
    height: Number(full.height || 0) || undefined
  };
}

/**
 * @param {{ q?: string, limit?: number, offset?: number, rating?: string }} opts
 * @returns {Promise<{ gifs: Array, provider: 'giphy', total: number, next: number|null }>}
 */
async function searchGiphy({ q = '', limit = 24, offset = 0, rating = 'pg-13' } = {}) {
  const query = String(q || '').trim();
  const params = new URLSearchParams({
    api_key: giphyKey(),
    limit: String(limit),
    offset: String(offset),
    rating,
    lang: 'en'
  });
  const endpoint = query
    ? `${GIPHY_BASE}/search?${params.toString()}&q=${encodeURIComponent(query)}`
    : `${GIPHY_BASE}/trending?${params.toString()}`;
  const resp = await fetch(endpoint, { headers: { Accept: 'application/json' } });
  if (!resp.ok) throw new Error(`Giphy responded HTTP ${resp.status}`);
  const json = await resp.json();
  if (json.meta && json.meta.status && json.meta.status !== 200) {
    throw new Error(`Giphy error: ${json.meta.msg || json.meta.status}`);
  }
  const gifs = (json.data || []).map(mapGif).filter(Boolean);
  const total = Number(json.pagination?.total_count || 0);
  // Giphy caps paging at 499 results.
  const cap = Math.min(total || 499, 499);
  const next = gifs.length > 0 && offset + gifs.length < cap ? offset + gifs.length : null;
  return { gifs, provider: 'giphy', total, next };
}

module.exports = { searchGiphy, GIPHY_PUBLIC_WEB_KEY };
