const CACHE_NAME = "ssdup-checkin-pwa-v1";
const PRECACHE_URLS = ["/admin/checkin", "/icon.png", "/images/organizer-logo.jpg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => null))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never serve stale API responses from cache (IndexedDB handles offline operational data)
  if (url.pathname.startsWith("/api/")) return;

  // Network-first with cache fallback for /admin/checkin page and Next.js static assets
  if (
    url.pathname === "/admin/checkin" ||
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/images/") ||
    url.pathname === "/icon.png"
  ) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => null);
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
  }
});
