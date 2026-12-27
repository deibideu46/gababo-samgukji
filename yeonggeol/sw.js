// 가바보영걸삼국 — Service Worker (오프라인 · 버전 캐시 · ./ 기준 상대경로)
const CACHE = 'gababo-yeonggeol-v2-4';
const CORE = [
  './',
  './index.html',
  './manifest.json',
  './icon192.png',
  './icon512.png',
  './art-overrides.js',
  './art.js',
  './assets/battle-bg.jpg',
  './assets/duel-bg.jpg',
  './assets/map-bg-wide.jpg',
  './assets/map-bg.jpg',
  './assets/maps/bamboo_forest.webp',
  './assets/maps/bandit_camp.webp',
  './assets/maps/citadel.webp',
  './assets/maps/coast.webp',
  './assets/maps/coastal_canyon.webp',
  './assets/maps/coastal_keep.webp',
  './assets/maps/farmland.webp',
  './assets/maps/forest_highland.webp',
  './assets/maps/gate_siege.webp',
  './assets/maps/grassland.webp',
  './assets/maps/inner_barracks.webp',
  './assets/maps/inner_garden.webp',
  './assets/maps/inner_port.webp',
  './assets/maps/lake_keep.webp',
  './assets/maps/marsh.webp',
  './assets/maps/moat_gate.webp',
  './assets/maps/mountain_canyon.webp',
  './assets/maps/mountain_fortress.webp',
  './assets/maps/mountain_path.webp',
  './assets/maps/oasis.webp',
  './assets/maps/outer_wall_siege.webp',
  './assets/maps/palace_market.webp',
  './assets/maps/pirate_cove.webp',
  './assets/maps/plateau.webp',
  './assets/maps/river_crossing.webp',
  './assets/maps/river_valley.webp',
  './assets/maps/snow_fortress.webp',
  './assets/maps/stone_forest.webp',
  './assets/maps/tea_field.webp',
  './assets/maps/terrace_village.webp',
  './assets/p-duogan.jpg',
  './assets/p-huaxiong.jpg',
  './assets/p-liubei.jpg',
  './assets/p-zhangfei.jpg',
  './assets/portraits-atlas-1.jpg',
  './assets/portraits-atlas-2.jpg',
  './assets/portraits-atlas-3.jpg',
  './assets/portraits-atlas-4.jpg',
  './assets/portraits-atlas-5.jpg',
  './assets/portraits-atlas-6.jpg',
  './assets/portraits-atlas-7.jpg',
  './assets/t-bridge.jpg',
  './assets/t-cliff.jpg',
  './assets/t-forest.jpg',
  './assets/t-grass-b.jpg',
  './assets/t-grass-c.jpg',
  './assets/t-grass.jpg',
  './assets/t-river.jpg',
  './assets/t-sand.jpg',
  './assets/t-stone.jpg',
  './assets/t-tent.jpg',
  './assets/t-village.jpg',
  './assets/town-bg.jpg',
  './assets/units/unit-atlas-1.webp',
  './assets/units/unit-atlas-2.webp',
  './assets/units/unit-atlas-3.webp',
  './assets/units/unit-atlas-4.webp',
  './assets/units/unit-atlas-5.webp',
  './assets/units/unit-atlas-6.webp',
  './battle.js',
  './bgm.js',
  './core.js',
  './data.js',
  './maps-data.js',
  './style.css',
  './ui.js'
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
      .then((keys) => Promise.all(
        keys.filter((k) => k.indexOf('gababo-yeonggeol-') === 0 && k !== CACHE).map((k) => caches.delete(k))
      ))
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
        .catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => {
      if (res && res.ok) {
        const clone = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, clone));
      }
      return res;
    }))
  );
});
