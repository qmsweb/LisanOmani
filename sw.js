/* خدمة تخزين الخطوط: تُحمَّل مرة واحدة وتبقى في المتصفح */
const FONT_CACHE = 'mahki-fonts-v1';
const FONT_FILES = [
  '/assets/fonts/readex/ReadexPro-var.woff2'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(FONT_CACHE)
      .then((cache) => cache.addAll(FONT_FILES))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith('mahki-fonts-') && key !== FONT_CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;
  if (!url.pathname.startsWith('/assets/fonts/')) return;

  event.respondWith(
    caches.match(event.request).then((hit) => {
      if (hit) return hit;
      return fetch(event.request).then((response) => {
        const copy = response.clone();
        caches.open(FONT_CACHE).then((cache) => cache.put(event.request, copy));
        return response;
      });
    })
  );
});
