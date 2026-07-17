const TG_API = 'https://api.telegram.org';

let dataCache = null;
let dataCacheTime = 0;

async function getData(request, env) {
  const now = Date.now();
  if (dataCache && now - dataCacheTime < 300000) return dataCache;
  try {
    const assetUrl = new URL('/api/data.json', request.url);
    const res = env.ASSETS
      ? await env.ASSETS.fetch(new Request(assetUrl))
      : await fetch(assetUrl.toString());
    if (res.ok) {
      dataCache = await res.json();
      dataCacheTime = now;
    }
  } catch (_) {}
  return dataCache || { images: [] };
}

async function getFilePath(botToken, fileId) {
  const res = await fetch(`${TG_API}/bot${botToken}/getFile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ file_id: fileId }),
  });
  const json = await res.json();
  if (!json.ok) return null;
  return json.result.file_path;
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Max-Age': '86400',
      },
    });
  }

  const url = new URL(request.url);
  const seg = url.pathname.replace(/^\/media\//, '');
  const messageId = parseInt(seg.split('.')[0]);

  if (!messageId || isNaN(messageId)) {
    return new Response('Bad request', { status: 400 });
  }

  if (!env.BOT_TOKEN) {
    return new Response('BOT_TOKEN not configured', { status: 500 });
  }

  const data = await getData(request, env);
  const item = data.images.find(img => img.id === messageId);

  if (!item) {
    return new Response('Not found', { status: 404 });
  }

  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: 'GET' });

  if (request.method !== 'HEAD') {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  }

  const filePath = await getFilePath(env.BOT_TOKEN, item.fileId);
  if (!filePath) {
    return new Response('Failed to get file path from Telegram', { status: 502 });
  }

  const mediaUrl = `${TG_API}/file/bot${env.BOT_TOKEN}/${filePath}`;
  const mediaRes = await fetch(mediaUrl);

  if (!mediaRes.ok) {
    return new Response('Failed to fetch media from Telegram', { status: 502 });
  }

  const headers = new Headers();
  const ct = mediaRes.headers.get('content-type');
  const isOctet = !ct || ct === 'application/octet-stream';
  headers.set('Content-Type', isOctet ? (item.mimeType || 'application/octet-stream') : ct);
  headers.set('Content-Disposition', 'inline');
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('Access-Control-Allow-Origin', '*');
  headers.set('X-Content-Type-Options', 'nosniff');

  if (request.method === 'HEAD') {
    const contentLength = mediaRes.headers.get('content-length');
    if (contentLength) headers.set('Content-Length', contentLength);
    return new Response(null, { status: 200, headers });
  }

  const response = new Response(mediaRes.body, { status: 200, headers });

  context.waitUntil(cache.put(cacheKey, response.clone()));

  return response;
}
