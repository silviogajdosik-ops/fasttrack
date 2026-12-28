// sw.js — Service Worker for FastTrack v3
// Pri svakoj objavi promijeni CACHE_VERSION (ista verzija kao APP_VERSION).

const CACHE_PREFIX  = 'ft3-';
const CACHE_VERSION = CACHE_PREFIX + 'v3.3.0';
const CACHE_FILES = [
  './', 'index.html', 'manifest.json', 'css/style.css',
  'js/main.js', 'js/storage.js', 'js/phases.js', 'js/badges.js', 'js/ui.js', 'js/fasting.js',
  'js/checkin.js', 'js/journal.js', 'js/struggling.js', 'js/report.js', 'js/notifications.js',
  'js/gfit.js', 'js/safety.js', 'js/backup.js',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_VERSION)
      .then(cache => cache.addAll(CACHE_FILES.map(f => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    // Ista domena drži i druge aplikacije, zato se brišu samo FastTrackovi spremnici.
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_VERSION).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    // ignoreSearch: moduli se traže s ?v=…, a spremljeni su bez toga
    caches.open(CACHE_VERSION)
      .then(c => c.match(e.request, { ignoreSearch: true }))
      .then(r => r || fetch(e.request))
  );
});

// Push notification scheduling
self.addEventListener('message', e => {
  if (!e.data || e.data.type !== 'SCHEDULE_NOTIF') return;
  const { delay, title, body, tag } = e.data;
  setTimeout(() => {
    self.registration.showNotification(title, {
      body,
      tag:      tag || 'ft',
      renotify: true,
      vibrate:  [200, 100, 200],
      icon:     'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22%3E%3Ctext y=%22.9em%22 font-size=%2256%22%3E%E2%9A%A1%3C/text%3E%3C/svg%3E',
    });
  }, Math.max(0, delay));
});
