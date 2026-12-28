// Saves the whole app on the phone so it opens with no internet.
// Change VERSION whenever any file changes, so phones pick up the new copy.
const VERSION = 'baithak-15';
const FILES = [
  './', 'style.css', 'sfx.js', 'app.js', 'brand.js', 'bots.js', 'stage3d.js', 'body3d.js', 'vendor/three.js', 'manifest.webmanifest',
  'games/box.js', 'games/tictactoe.js', 'games/badshah.js', 'games/npat.js',
  'games/ludo.js', 'games/carrom.js', 'games/hangman.js', 'games/battleship.js', 'games/number.js',
  'games/bookcricket.js', 'games/wordchain.js', 'games/bowling.js', 'games/skeeball.js',
  'games/golf.js', 'games/darts.js', 'games/basketball.js', 'games/archery.js',
  'games/flags.js', 'games/forehead.js', 'games/twisters.js', 'games/drawguess.js',
  'icons/baithak-180.png', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png',
];
const SOUNDS = `
  bad blast board bounce1 bounce2 bounce3 bow cannon cheer clack1 clack2 clack3 clap crash1
  crash2 creak cup cushion dice1 dice2 drop fly good gull gutter kerb killed1 killed2 killed3 killed4 machine pin1 pin2 pin3 place pocket
  putt rim1 rim2 roll sand sea shake shell sink slide splash step straw1 straw2 swish tap thunk1
  thunk2 thunk3 whoosh win wind wire
`.trim().split(/\s+/).map((n) => `sounds/${n}.mp3`);
FILES.push(...SOUNDS);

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
