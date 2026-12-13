/* Store only this deployment's public application shell. Private records use
   the teacher-scoped IndexedDB snapshot and its explicit expiry. */
const CACHE = 'setu-shell-v1';
const SHELL = [
  '/', '/index.html', '/app.js', '/time-log.js', '/styles.css', '/client.js',
  '/classroom.js', '/classroom.css', '/operations.js', '/operations.css',
  '/judge.js', '/judge.css', '/domain/workflow.mjs', '/manifest.webmanifest',
  '/icon.svg', '/icon-192.png', '/icon-512.png'
];
const files = new Set(SHELL);
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL.map(path => new Request(path, {cache: 'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('setu-shell-') && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const {request} = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (!files.has(url.pathname) && request.mode !== 'navigate') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const live = await fetch(request);
      if (live.ok && files.has(url.pathname) && live.type === 'basic') await cache.put(url.pathname, live.clone());
      return live;
    } catch (error) {
      const cached = await cache.match(request.mode === 'navigate' ? '/index.html' : url.pathname);
      if (cached) return cached;
      throw error;
    }
  })());
});
