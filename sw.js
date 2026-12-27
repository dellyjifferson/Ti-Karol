const CACHE_NAME = "ti-karol-v8";
const APP_FILES = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.webmanifest",
  "./vendor/chart.umd.min.js",
  "./vendor/lucide.min.js",
  "./images/ti-karol-logo.png",
  "./images/icon-192.png",
  "./images/icon-512.png",
  "./images/icon-maskable-512.png",
  "./images/apple-touch-icon.png"
];

self.addEventListener("install", event => {
  event.waitUntil(Promise.all([
    caches.open(CACHE_NAME).then(cache => Promise.all(APP_FILES.map(async file => {
      const request = new Request(new URL(file, self.registration.scope), { cache: "reload" });
      const response = await fetch(request);
      if (!response.ok) throw new Error(`Impossible de précacher ${file}: ${response.status}`);
      await cache.put(request, response);
    }))),
    self.skipWaiting()
  ]));
});

self.addEventListener("activate", event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key.startsWith("ti-karol-") && key !== CACHE_NAME)
        .map(key => caches.delete(key))
    )),
    self.clients.claim()
  ]));
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
      if (response.ok) {
        return caches.open(CACHE_NAME).then(cache => cache.put(event.request, response.clone()).then(() => response));
      }
      return response;
    }))
  );
});
