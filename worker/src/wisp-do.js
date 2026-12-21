// Phase 4: Durable Object for the /firefox-vm/wisp/ WebSocket relay.
// Uses WebSocket Hibernation API so idle sockets do not burn compute time.
//
// NOTE: server.js currently mounts @mercuryworkshop/wisp-js/server on Node http.Server.
// Wisp v1 uses raw TCP sockets; on Cloudflare Workers, replace Node `net.connect` inside
// the Wisp multiplexer with `import { connect } from 'cloudflare:sockets'`.
// Below is the complete Durable Object lifecycle + routing skeleton ready for that codec.
import { connect } from 'cloudflare:sockets';

export class WispRelay {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    /** @type {Map<string, any>} */
    this.tcpStreams = new Map();
  }

  async fetch(request) {
    const upgrade = request.headers.get('Upgrade') || '';
    if (upgrade.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade for /firefox-vm/wisp/', { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);

    // Send Wisp INFO/CONTINUE handshake frame placeholder when codec is attached:
    // server.send(encodeWispContinue(0, 127));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    // Wire incoming binary Wisp frames here:
    //   CONNECT (0x01) -> open TCP socket via cloudflare:sockets `connect({ hostname, port })`
    //   DATA    (0x02) -> write bytes to this.tcpStreams.get(streamId).writable
    //   CLOSE   (0x04) -> close TCP socket & delete from this.tcpStreams
    //
    // Guard against loopback/private targets in production unless explicitly allowed.
    if (typeof message === 'string') {
      ws.send(JSON.stringify({ ok: false, error: 'Binary Wisp frames expected; attach Wisp codec.' }));
      return;
    }
    // Reference import so bundlers retain cloudflare:sockets capability check
    void connect;
  }

  async webSocketClose(ws) {
    for (const [id, sock] of this.tcpStreams.entries()) {
      try { await sock.close(); } catch {}
      this.tcpStreams.delete(id);
    }
    try { ws.close(); } catch {}
  }

  async webSocketError(ws, error) {
    console.warn('WispRelay WebSocket error:', error?.message || error);
    await this.webSocketClose(ws);
  }
}
