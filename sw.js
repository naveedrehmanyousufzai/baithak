// Saves the whole app on the phone so it opens with no internet.
// Change VERSION whenever any file changes, so phones pick up the new copy.
const VERSION = 'baithak-7';
const FILES = [
  './', 'style.css', 'app.js', 'stage3d.js', 'vendor/three.js', 'manifest.webmanifest',
  'games/box.js', 'games/tictactoe.js', 'games/badshah.js', 'games/npat.js',
  'games/carrom.js', 'games/hangman.js', 'games/battleship.js', 'games/number.js',
  'games/bookcricket.js', 'games/wordchain.js', 'games/bowling.js',
  'games/golf.js', 'games/darts.js', 'games/basketball.js', 'games/archery.js',
  'games/flags.js', 'games/forehead.js', 'games/twisters.js', 'games/drawguess.js',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('baithak-') && key !== VERSION) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = e.request.mode === 'navigate'
      ? await cache.match('./')
      : await cache.match(e.request, { ignoreSearch: true });
    return hit || fetch(e.request);
  })());
});
