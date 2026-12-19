const UPSTREAM = 'https://asyncubg.vercel.app';
export default {
  async fetch(request) {
    const incomingUrl = new URL(request.url);
    const upstreamUrl = new URL(incomingUrl.pathname + incomingUrl.search, UPSTREAM);
    const headers = new Headers(request.headers);
    headers.set('Host', new URL(UPSTREAM).host);
    headers.set('X-Forwarded-Host', incomingUrl.host);
    headers.set('X-Forwarded-Proto', incomingUrl.protocol.replace(':', ''));
    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      return fetch(upstreamUrl.toString(), { method: request.method, headers });
    }
    const init = {
      method: request.method,
      headers,
      redirect: 'manual',
      body: (request.method === 'GET' || request.method === 'HEAD') ? undefined : request.body
    };
    const resp = await fetch(upstreamUrl.toString(), init);
    const outHeaders = new Headers(resp.headers);
    const loc = outHeaders.get('Location');
    if (loc && loc.startsWith(UPSTREAM)) {
      outHeaders.set('Location', incomingUrl.origin + loc.slice(UPSTREAM.length));
    }
    outHeaders.delete('content-security-policy');
    return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: outHeaders });
  }
};
