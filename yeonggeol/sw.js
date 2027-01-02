// 가바보영걸삼국 — Service Worker (오프라인 · 버전 캐시 · ./ 기준 상대경로)
const CACHE = 'gababo-yeonggeol-v4-13c';
const CORE = [
  './',
  './index.html',
  './manifest.json',
  './icon192.png',
  './icon512.png',
  './art-overrides.js',
  './art.js',
  './assets/battle-bg.jpg',
  './assets/bgm/spring.mp3',
  './assets/bgm/summer.mp3',
  './assets/bgm/autumn.mp3',
  './assets/bgm/winter.mp3',
  './assets/bgm/town.mp3',
  './assets/bgm/battle.mp3',
  './assets/bgm/siege.mp3',
  './assets/bgm/duel.mp3',
  './assets/bgm/opening.mp3',
  './assets/bgm/ending.mp3',
  './assets/duel-bg.jpg',
  './assets/map-bg-wide.jpg',
  './assets/map-bg.jpg',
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
  './assets/duel/riders_sheet_1.webp',
  './assets/duel/riders_sheet_2.webp',
  './assets/duel/riders_sheet_3.webp',
  './assets/duel/riders_sheet_4.webp',
  './assets/duel/riders_sheet_5.webp',
  './assets/duel/riders_sheet_6.webp',
  './assets/portraits-atlas-7.jpg',
  './assets/portraits/generic_infantry.webp',
  './assets/portraits/generic_spear.webp',
  './assets/portraits/generic_archer.webp',
  './assets/portraits/generic_cavalry.webp',
  './assets/portraits/generic_shield.webp',
  './assets/portraits/generic_commander.webp',
  './assets/portraits/generic_bandit.webp',
  './assets/portraits/generic_pirate.webp',
  './assets/portraits/generic_tribal.webp',
  './assets/portraits/generic_strategist.webp',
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
  './maps-v3.js',
  './tiles.js',
  './assets/tiles/bank.png',
  './assets/tiles/bridge.png',
  './assets/tiles/cliff.png',
  './assets/tiles/forest.png',
  './assets/tiles/grass.png',
  './assets/tiles/house.png',
  './assets/tiles/road.png',
  './assets/tiles/stairs.png',
  './assets/tiles/tent.png',
  './assets/tiles/wall.png',
  './assets/tiles/water.png',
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
  // v3.5: 스크립트·스타일도 네트워크 우선(최신 코드 즉시 반영) — 오프라인일 때만 캐시 폴백
  const isCode = isDoc || url.pathname.endsWith('.js') || url.pathname.endsWith('.css');
  if (isCode) {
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
