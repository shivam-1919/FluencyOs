// Minimal FluencyOS service worker to enable native-like PWA installation on mobile & desktop.
const CACHE_NAME = "fluencyos-shell-v1";
const SHELL_URLS = ["/", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Never intercept API or WebSocket traffic or external CDN streams (MediaPipe WASM, fonts).
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  // Network-first for navigation & assets so users always get fresh deployments, with shell fallback.
  event.respondWith(
    fetch(request).catch(() => caches.match(request).then((hit) => hit || caches.match("/")))
  );
});
