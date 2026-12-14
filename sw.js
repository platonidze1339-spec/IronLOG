importScripts('./js/release.js');
const CACHE_NAME = 'ironlog-pwa-' + IRONLOG_RELEASE.build;

// После любого изменения файлов обновляйте build в js/release.js
const LOCAL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './frost.svg',
  './aurora.svg',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './tailwind.css',
  './vendor/chart.umd.js',
  './js/release.js',
  './js/templates.js',
  './js/state.js',
  './js/workout-model.js',
  './js/pwa.js',
  './js/utils.js',
  './js/write-queue.js',
  './js/history-db.js',
  './js/history-data.js',
  './js/storage.js',
  './js/backup.js',
  './js/screens/templates-catalog.js',
  './js/screens/profile.js',
  './js/screens/builder.js',
  './js/screens/modals.js',
  './js/timers.js',
  './js/navigation.js',
  './js/standards.js',
  './js/screens/labs.js',
  './js/screens/recovery.js',
  './js/screens/workout.js',
  './js/screens/history-list.js',
  './js/screens/history.js',
  './js/screens/progress.js',
  './js/screens/volume.js',
  './js/screens/program.js',
  './js/screens/faq.js',
  './js/app.js'
];

const CDN_ASSETS = [
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // cache: 'reload' берёт свежие файлы, минуя HTTP-кэш браузера
      await cache.addAll(LOCAL_ASSETS.map((url) => new Request(url, { cache: 'reload' })));
      await Promise.allSettled(
        CDN_ASSETS.map(async (url) => {
          try {
            const res = await fetch(url, { mode: 'cors' });
            if (res && (res.status === 200 || res.type === 'opaque')) {
              await cache.put(url, res);
            }
          } catch (_) {
            try {
              const res = await fetch(url, { mode: 'no-cors' });
              if (res) await cache.put(url, res);
            } catch (__) {}
          }
        })
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key.startsWith('ironlog-') && key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith('http')) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);

      // Свои файлы отдаём из кэша как единый набор, чтобы версии не смешивались
      if (cached && new URL(req.url).origin === self.location.origin) return cached;

      const networkPromise = fetch(req)
        .then((networkRes) => {
          if (networkRes && (networkRes.status === 200 || networkRes.type === 'opaque')) {
            cache.put(req, networkRes.clone());
          }
          return networkRes;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }

      const networkRes = await networkPromise;
      if (networkRes) return networkRes;

      if (req.mode === 'navigate') {
        const fallback = await cache.match('./index.html');
        if (fallback) return fallback;
      }

      return new Response('Offline', { status: 503, statusText: 'Offline' });
    })
  );
});