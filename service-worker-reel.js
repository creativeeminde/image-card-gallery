const APP_CACHE_NAME = 'reels-app-shell-v1';

// App shell: the page itself, manifest, icons and the Supabase library
const APP_SHELL_URLS = [
  'reel2.html',
  'manifest-reel.json',
  'icons/reel-180x180.png',
  'icons/reel-192x192.png',
  'icons/reel-512x512.png',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'
];

// Install: cache the shell (one failing file won't break the install)
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(APP_CACHE_NAME)
      .then(cache => Promise.all(
        APP_SHELL_URLS.map(url => cache.add(url).catch(err => console.warn('[SW] Skip caching', url, err)))
      ))
      .then(() => self.skipWaiting())
  );
});

// Activate: remove old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(names => Promise.all(
        names.filter(n => n !== APP_CACHE_NAME).map(n => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);

  // Never touch uploads, writes, or anything non-GET
  if (req.method !== 'GET') return;

  // Never cache video/audio or range requests (iOS streams videos with Range headers)
  if (req.headers.has('range') || req.destination === 'video' || req.destination === 'audio') return;

  // Live data and media: always go straight to the network
  if (url.hostname.endsWith('supabase.co') ||
      url.hostname.endsWith('r2.dev') ||
      url.hostname.endsWith('workers.dev')) return;

  // The page itself: network-first so updates show up, cache as offline fallback
  if (req.mode === 'navigate' || (url.origin === self.location.origin && url.pathname.endsWith('.html'))) {
    event.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(APP_CACHE_NAME).then(c => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then(r => r || caches.match('reel2.html')))
    );
    return;
  }

  // Other static assets (icons, manifest, jsDelivr libs): cache-first
  if (url.origin === self.location.origin || url.hostname === 'cdn.jsdelivr.net') {
    event.respondWith(
      caches.match(req).then(cached => {
        if (cached) return cached;
        return fetch(req).then(res => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(APP_CACHE_NAME).then(c => c.put(req, copy));
          }
          return res;
        });
      })
    );
  }
});
