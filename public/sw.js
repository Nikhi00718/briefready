// Offline support. On install, every built file in /precache.json is saved, so each part of the app
// opens offline after the first visit, even one never opened online. Pages: network first, cache when
// offline. A missing asset gets an error, never the start page (that would be HTML in place of a script).
// Never caches /api/ responses. The URL fragment (answer links) is never seen by the worker.
const CACHE = 'briefready-v2';
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      let files = ['/', '/icon.svg', '/manifest.webmanifest'];
      try {
        const list = await fetch('/precache.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : []));
        if (Array.isArray(list)) files = [...new Set([...files, ...list.filter((f) => typeof f === 'string' && f.startsWith('/'))])];
      } catch {
        /* the basic files are still saved */
      }
      // One file failing must not stop the rest from being saved.
      await Promise.allSettled(files.map((f) => c.add(f)));
    }),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok && (url.pathname === '/' || url.pathname.startsWith('/assets/'))) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(e.request);
        if (hit) return hit;
        if (e.request.mode === 'navigate') return (await caches.match('/')) || Response.error();
        return Response.error();
      }),
  );
});
