const CACHE_NAME = 'retro-pinball-baseline-v1.0.0';
const CORE_ASSETS = ['/', '/manifest.webmanifest'];
const BYPASS_ICON_PATHS = new Set([
  '/apple-touch-icon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/favicon-32.png',
]);

function offlineResponse() {
  return new Response('Offline', {
    status: 503,
    statusText: 'Service Unavailable',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

function getContentType(res) {
  return (res && res.headers && res.headers.get('content-type') || '').toLowerCase();
}

function safeCachePut(key, response) {
  return caches
    .open(CACHE_NAME)
    .then((cache) => cache.put(key, response))
    .catch(() => {
      // Ignore CacheStorage quota or transient write errors
    });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept SW script or PWA icon requests
  if (url.pathname === '/sw.js' || BYPASS_ICON_PATHS.has(url.pathname)) return;

  // Network-first for HTML navigation; cache strictly under '/' only when response is non-redirected HTML
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(async (res) => {
          if (
            res &&
            res.status === 200 &&
            res.type === 'basic' &&
            !res.redirected &&
            getContentType(res).includes('text/html')
          ) {
            await safeCachePut('/', res.clone());
          }
          return res;
        })
        .catch(() => caches.match('/').then((cached) => cached || offlineResponse())),
    );
    return;
  }

  // Network-first for manifest; only cache genuine non-redirected manifest/json responses
  if (url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      fetch(req)
        .then(async (res) => {
          const ct = getContentType(res);
          if (
            res &&
            res.status === 200 &&
            res.type === 'basic' &&
            !res.redirected &&
            (ct.includes('manifest+json') || ct.includes('application/json'))
          ) {
            await safeCachePut('/manifest.webmanifest', res.clone());
          }
          return res;
        })
        .catch(() =>
          caches.match('/manifest.webmanifest').then((cached) => cached || offlineResponse()),
        ),
    );
    return;
  }

  // Pure cache-first for content-hashed Vite assets; refuse SPA HTML fallbacks or redirects
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then(async (res) => {
            if (
              res &&
              res.status === 200 &&
              res.type === 'basic' &&
              !res.redirected &&
              !getContentType(res).includes('text/html')
            ) {
              await safeCachePut(req, res.clone());
            }
            return res;
          })
          .catch(() => offlineResponse());
      }),
    );
    return;
  }

  // Do not cache arbitrary unknown paths
});
