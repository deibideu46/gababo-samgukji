const CACHE = 'gababo-samgukji-v2-26';
const CORE = [
  './',
  './index.html',
  './net-config.js',
  './net-multi.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './intro-poster.jpg',
  './intro.mp4',
  './bgm-title.mp3',
  './bgm-map.mp3',
  './bgm-battle.mp3',
  './map-china-earth.jpg',
  './hero-duel.jpg',
  './army-battle.jpg',
  './capture.jpg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(CORE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function serveWithRange(request, response) {
  const rangeHeader = request.headers.get('range');
  if (!rangeHeader) return response;

  const buffer = await response.arrayBuffer();
  const total = buffer.byteLength;
  const match = /bytes=(\d*)-(\d*)/i.exec(rangeHeader);
  if (!match) {
    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream',
        'Content-Length': String(total),
        'Accept-Ranges': 'bytes'
      }
    });
  }

  let start = match[1] ? parseInt(match[1], 10) : 0;
  let end = match[2] ? parseInt(match[2], 10) : total - 1;
  if (!match[1] && match[2]) {
    start = Math.max(0, total - parseInt(match[2], 10));
    end = total - 1;
  }
  if (Number.isNaN(start) || start < 0 || start >= total || Number.isNaN(end) || end < start) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${total}` }
    });
  }
  end = Math.min(end, total - 1);
  const sliced = buffer.slice(start, end + 1);
  const contentType = response.headers.get('Content-Type') || guessMime(request.url);

  return new Response(sliced, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': contentType,
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': String(sliced.byteLength),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=31536000'
    }
  });
}

function guessMime(url) {
  const lower = url.toLowerCase();
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  return 'application/octet-stream';
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;

  const isDoc =
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('manifest.json') ||
    url.pathname.endsWith('sw.js');

  if (isDoc) {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, clone));
          }
          return res;
        })
        .catch(() => caches.match(e.request, { ignoreSearch: true }))
    );
    return;
  }

  const isMedia =
    e.request.headers.has('range') ||
    url.pathname.endsWith('.mp4') ||
    url.pathname.endsWith('.mp3');

  if (isMedia) {
    e.respondWith((async () => {
      const hit = await caches.match(url.pathname, { ignoreSearch: true })
        || await caches.match(e.request.url, { ignoreSearch: true });
      if (hit) {
        return serveWithRange(e.request, hit);
      }
      const net = await fetch(e.request);
      if (net && net.status === 200) {
        const clone = net.clone();
        caches.open(CACHE).then((c) => c.put(url.pathname, clone));
      }
      return net;
    })());
    return;
  }

  e.respondWith(
    caches.match(e.request, { ignoreSearch: true })
      .then((hit) => hit || fetch(e.request))
  );
});
