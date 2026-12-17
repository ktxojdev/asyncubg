const { Readable } = require('stream');

const ORIGIN = 'https://krillion.io';
const PREFIX = '/krillion-proxy';
const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade'
]);

function rewritePaths(content, contentType) {
  let rewritten = content
    .replace(/(["'`])\/(?!\/|krillion-proxy\/|["'`\s])/g, `$1${PREFIX}/`)
    .replace(/\burl\((\s*)\/(?!\/|krillion-proxy\/)/gi, `url($1${PREFIX}/`)
    .replace(/(["'`])https?:\/\/(?:www\.)?krillion\.io(\/[^"'`]*)?/gi, `$1${PREFIX}$2`);

  if (contentType.includes('text/html')) {
    rewritten = rewritten.replace(/(\b(?:href|src|action|poster)\s*=\s*)(["'])\/(?=\2)/gi, `$1$2${PREFIX}/`);
  }

  return rewritten;
}

function rewriteLocation(location, requestUrl) {
  try {
    const target = new URL(location, requestUrl);
    if (target.origin !== ORIGIN) return location;
    return `${PREFIX}${target.pathname}${target.search}${target.hash}`;
  } catch {
    return location;
  }
}

async function getRequestBody(req) {
  if (req.rawBody) return req.rawBody;
  if (req.body && Object.keys(req.body).length) {
    const contentType = String(req.headers['content-type'] || '');
    if (contentType.includes('application/x-www-form-urlencoded')) {
      return Buffer.from(new URLSearchParams(req.body).toString());
    }
    return Buffer.from(JSON.stringify(req.body));
  }
  if (req.readableEnded) return undefined;

  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

module.exports = async function krillionProxy(req, res) {
  const rawUrl = req.originalUrl || req.url || '/';
  const upstreamPath = rawUrl.replace(/^\/krillion-proxy(?=\/|$)/, '') || '/';
  let requestUrl;
  try {
    requestUrl = new URL(upstreamPath, ORIGIN);
  } catch {
    return res.status(400).type('text/plain').send('Invalid Krillion proxy path.');
  }
  if (requestUrl.origin !== ORIGIN) {
    return res.status(400).type('text/plain').send('Invalid Krillion proxy path.');
  }
  const headers = {};

  for (const [name, value] of Object.entries(req.headers)) {
    if (value == null || name === 'host' || name === 'content-length' || name === 'accept-encoding' || HOP_BY_HOP_HEADERS.has(name)) continue;
    headers[name] = Array.isArray(value) ? value.join(', ') : value;
  }

  headers['accept-encoding'] = 'identity';
  if (req.headers.origin) headers.origin = ORIGIN;
  if (req.headers.referer) headers.referer = `${ORIGIN}/`;

  try {
    const method = req.method.toUpperCase();
    const body = method === 'GET' || method === 'HEAD' ? undefined : await getRequestBody(req);
    const upstream = await fetch(requestUrl, {
      method,
      headers,
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(60000)
    });

    res.status(upstream.status);
    for (const [name, value] of upstream.headers) {
      if (HOP_BY_HOP_HEADERS.has(name) || ['content-length', 'content-encoding', 'location', 'set-cookie'].includes(name)) continue;
      res.setHeader(name, value);
    }
    res.setHeader('Cache-Control', 'no-store');

    const location = upstream.headers.get('location');
    if (location) res.setHeader('Location', rewriteLocation(location, requestUrl));

    const cookies = upstream.headers.getSetCookie?.() || [];
    if (cookies.length) {
      res.setHeader('Set-Cookie', cookies.map(cookie => cookie.replace(/;\s*domain=\.?krillion\.io/ig, '')));
    } else {
      const cookie = upstream.headers.get('set-cookie');
      if (cookie) res.setHeader('Set-Cookie', cookie.replace(/;\s*domain=\.?krillion\.io/ig, ''));
    }

    if (!upstream.body || method === 'HEAD') return res.end();

    const contentType = String(upstream.headers.get('content-type') || '').toLowerCase();
    if (/(^text\/|javascript|\/json|\+json|xml|manifest)/.test(contentType)) {
      const content = Buffer.from(await upstream.arrayBuffer()).toString('utf8');
      return res.send(rewritePaths(content, contentType));
    }

    const stream = Readable.fromWeb(upstream.body);
    stream.on('error', error => {
      console.error('Krillion proxy response stream failed:', error);
      res.destroy(error);
    });
    stream.pipe(res);
  } catch (error) {
    console.error('Krillion proxy request failed:', error);
    if (!res.headersSent) res.status(502).type('text/plain').send('Krillion is temporarily unavailable through this proxy.');
    else res.destroy(error);
  }
};
