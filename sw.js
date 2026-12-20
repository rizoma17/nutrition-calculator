const CACHE = 'nutrition-page-v4';
const PAGE = self.registration.scope;
const PAGES = [new URL(PAGE).pathname, new URL('index.html', PAGE).pathname];
const ASSETS = [
  'apple-touch-icon.png', 'apple-touch-icon-120x120.png',
  'icon-192.png', 'icon-512.png', 'favicon-32.png',
  'favicon.ico', 'manifest.webmanifest'
].map(path => new URL(path, PAGE).href);

async function notifyUpdate() {
  const clients = await self.clients.matchAll({type: 'window'});
  clients.forEach(client => client.postMessage({type: 'NUTRITION_UPDATE_READY'}));
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll([PAGE, ...ASSETS].map(url => new Request(url, {cache: 'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const upgraded = await caches.delete('nutrition-page-v3');
    await self.clients.claim();
    if (upgraded) await notifyUpdate();
  })());
});

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (ASSETS.includes(url.href)) {
    event.respondWith(caches.match(request, {cacheName: CACHE}).then(hit => hit || fetch(request)));
    return;
  }
  if (request.mode !== 'navigate' || !PAGES.includes(url.pathname)) return;

  const cached = caches.open(CACHE).then(cache => cache.match(PAGE));
  const update = (async () => {
    const response = await fetch(request, {cache: 'no-cache'});
    if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
      const previous = await cached;
      const changed = previous && await previous.clone().text() !== await response.clone().text();
      const cache = await caches.open(CACHE);
      await cache.put(PAGE, response.clone());
      if (changed) await notifyUpdate();
    }
    return response;
  })();
  event.waitUntil(update.catch(() => {}));
  event.respondWith((async () => {
    const previous = await cached;
    if (!previous) return update;
    const online = update.catch(() => previous);
    if (url.searchParams.has('refresh')) return online;
    return Promise.race([online, new Promise(resolve => setTimeout(() => resolve(previous), 2000))]);
  })());
});
