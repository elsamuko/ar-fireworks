// Keeps a copy of the site so it starts without a connection.
// The copy is served first; after each start the page asks for a refresh, and a newer
// version is used from the next start on. All files are replaced together or not at all.
const CACHE = 'ar-fireworks';
const FILES = [ // add new files here, or they will be missing offline
  './', 'main.js', 'shells.js', 'render.js', 'pose.js', 'stabilizer.js', 'sound.js', 'debug.js',
  'install.js', 'ui.js', 'draw.js', 'emoji.js', 'shapes.js', 'photo.js', 'smoke.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
].map((f) => new URL(f, self.registration.scope).href);
const HOME = FILES[0];

async function refresh() {
  const answers = await Promise.all(FILES.map((f) => fetch(f, { cache: 'no-cache' })));
  if (answers.some((a) => !a.ok)) throw new Error('incomplete update, keeping the old copy');
  const bodies = await Promise.all(answers.map(async (a) => new Response(await a.blob(), { headers: a.headers })));
  const cache = await caches.open(CACHE);
  await Promise.all(FILES.map((f, i) => cache.put(f, bodies[i])));
  for (const old of await cache.keys()) if (!FILES.includes(old.url)) await cache.delete(old);
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(refresh());
});

self.addEventListener('message', (e) => {
  if (e.data === 'refresh') e.waitUntil(refresh().catch(() => {})); // offline: keep the copy
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = e.request.url.split(/[?#]/)[0];
  const file = e.request.mode === 'navigate' && url === `${HOME}index.html` ? HOME : url;
  if (!FILES.includes(file)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(file)) ?? fetch(e.request);
  })());
});
