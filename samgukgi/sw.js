const CACHE = 'gababo-samgukgi-v4-13';
const CORE = [
  './',
  './index.html',
  './manifest.json',
  './icon-samgukgi-192.png',
  './icon-samgukgi-512.png',
  './intro.webp',
  './fire-arrows.webp',
  './bgm-title.mp3',
  './bgm-map.mp3',
  './bgm-battle.mp3',
  './map-korea-earth.jpg',
  './hero-duel.jpg',
  './army-battle.jpg',
  './capture.jpg',
  './ending.jpg'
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

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  const isDoc = url.pathname.endsWith('.html') || url.pathname.endsWith('/') || url.pathname.endsWith('manifest.json') || url.pathname.endsWith('sw.js');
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
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request))
  );
});
