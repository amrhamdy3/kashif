/* Service worker: offline shell, plus the watchtower's Web Push receiver.
   API calls always go to the network. */

const CACHE = 'kashif-shell-v2';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './config.js',
  './push.js',
  './manifest.webmanifest',
  './fonts/plex-arabic-400.woff2',
  './fonts/plex-arabic-600.woff2',
  './fonts/plex-latin-400.woff2',
  './fonts/plex-latin-600.woff2',
  './fonts/plex-mono-400.woff2',
  './fonts/plex-mono-500.woff2',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon.ico',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const sameOrigin = url.origin === location.origin;

  // Never cache API traffic: balances must be fresh, and a stale chain list
  // would hide newly supported chains.
  if (!sameOrigin) return;
  if (/^\/(v1\/|health)/.test(url.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('./index.html'))),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
      }
      return response;
    })),
  );
});

/* ------------------------------------------------------------ web push */

/* The alert arrives here, not in the page: this is what makes the watchtower
   reach the person while the app is closed. The payload is the server's, and
   the body is already the plain-Arabic (or English) sentence from the alert. */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const high = data.level === 'high';
  const title = data.title || 'كاشف';
  const body = data.body || '';
  event.waitUntil(self.registration.showNotification(title, {
    body,
    tag: data.tag || 'kashif',
    renotify: high,
    requireInteraction: high,
    dir: 'rtl',
    lang: 'ar',
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    vibrate: high ? [90, 40, 90] : [40],
    data: { url: data.url || './?tab=watch', watch: data.watch || null, at: data.at || null, level: data.level || 'normal' },
  }));
});

/* Tapping the alert opens the watch screen. If the app is already open, focus
   it instead of opening a second copy. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || './?tab=watch', self.registration.scope).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
