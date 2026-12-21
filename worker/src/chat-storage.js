// Phase 3: Cloudflare R2 media storage replacing data/uploads/<ownerId>/<file>.
// Enforces the same limits documented in AGENTS.md (images <= 4 MB; docs/audio/video <= 6 MB).

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_MEDIA_BYTES = 6 * 1024 * 1024;

function sanitizeSegment(raw, fallback = 'anon') {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 80);
  return cleaned || fallback;
}

export async function handleChatUpload(request, env, corsHeaders) {
  if (!env.CHAT_MEDIA) {
    return Response.json({ error: 'R2 binding CHAT_MEDIA not configured' }, { status: 503, headers: corsHeaders });
  }
  const form = await request.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string') {
    return Response.json({ error: 'Missing file field' }, { status: 400, headers: corsHeaders });
  }
  const contentType = file.type || 'application/octet-stream';
  const isImage = contentType.startsWith('image/');
  const limit = isImage ? MAX_IMAGE_BYTES : MAX_MEDIA_BYTES;
  if (file.size > limit) {
    return Response.json(
      { error: `File too large (max ${isImage ? '4 MB for images' : '6 MB for media'})` },
      { status: 413, headers: corsHeaders }
    );
  }
  const owner = sanitizeSegment(request.headers.get('X-Async-Chat-Guest') || form.get('owner'), 'guest');
  const safeName = `${Date.now()}-${sanitizeSegment(file.name, 'upload.bin')}`;
  const key = `${owner}/${safeName}`;

  await env.CHAT_MEDIA.put(key, file.stream(), {
    httpMetadata: { contentType }
  });

  return Response.json(
    { ok: true, key, url: `/api/async-chat/media/${encodeURIComponent(owner)}/${encodeURIComponent(safeName)}`, size: file.size, contentType },
    { status: 201, headers: corsHeaders }
  );
}

export async function handleChatMediaGet(owner, file, env, corsHeaders) {
  if (!env.CHAT_MEDIA) {
    return new Response('R2 binding CHAT_MEDIA not configured', { status: 503, headers: corsHeaders });
  }
  const key = `${sanitizeSegment(owner)}/${sanitizeSegment(file)}`;
  const obj = await env.CHAT_MEDIA.get(key);
  if (!obj) {
    return new Response('Media not found', { status: 404, headers: corsHeaders });
  }
  const headers = new Headers(corsHeaders);
  obj.writeHttpMetadata(headers);
  headers.set('ETag', obj.httpEtag);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  return new Response(obj.body, { status: 200, headers });
}
