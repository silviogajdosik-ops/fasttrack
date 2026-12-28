// sw.js — Service Worker for FastTrack v3
// Pri svakoj objavi promijeni VERSION zajedno s APP_VERSION, data-version i svim ?v= oznakama.
// Spremnik sadrži jednu cjelovitu verziju. Nova verzija čeka dok je stranica ne zatraži pri pokretanju (js/update.js).

const CACHE_PREFIX  = 'ft3-';
const VERSION       = '3.3.0';
const CACHE_VERSION = CACHE_PREFIX + 'v' + VERSION;
const CACHE_FILES = [
  './', 'index.html', 'manifest.json',
  ...['css/style.css',
  'app/main.js', 'app/storage.js', 'app/phases.js', 'app/badges.js', 'app/ui.js', 'app/fasting.js',
  'app/checkin.js', 'app/journal.js', 'app/struggling.js', 'app/report.js', 'app/notifications.js',
  'app/gfit.js', 'app/safety.js', 'app/backup.js', 'app/update.js'].map(f => `${f}?v=${VERSION}`),
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_VERSION)
      .then(cache => cache.addAll(CACHE_FILES.map(f => new Request(f, { cache: 'reload' }))))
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
    // Oznaka ?v= mora se točno podudarati, da se verzije nikad ne pomiješaju. Upit se zanemaruje samo za stranicu.
    caches.open(CACHE_VERSION)
      .then(c => c.match(e.request, { ignoreSearch: e.request.mode === 'navigate' }))
      .then(r => r || fetch(e.request))
  );
});

// Push notification scheduling
self.addEventListener('message', e => {
  if (e.data?.type === 'SKIP_WAITING') { self.skipWaiting(); return; }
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
