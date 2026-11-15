/*
 * Revent service worker: one job only. "Mis entradas" must open inside a venue with no signal.
 *   - Navigations to /mis-entradas: network first, the last good copy when the network fails.
 *   - Hashed build files (/_next/static/), the font and the icons: cache first (they never change).
 * Everything else goes straight to the network, untouched: no stale pages, no stale prices.
 */
const PAGES = "revent-paginas-v1";
const STATIC = "revent-estaticos-v1";
const OFFLINE_PAGE = "/mis-entradas";
const MAX_STATIC = 120;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PAGES, STATIC]);
      for (const name of await caches.keys()) if (name.startsWith("revent-") && !keep.has(name)) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

async function trim(cache) {
  const keys = await cache.keys();
  for (const request of keys.slice(0, Math.max(0, keys.length - MAX_STATIC))) await cache.delete(request);
}

async function staticFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    void trim(cache);
  }
  return response;
}

async function pageNetworkFirst(request) {
  const cache = await caches.open(PAGES);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(OFFLINE_PAGE, response.clone());
    return response;
  } catch (error) {
    const saved = await cache.match(OFFLINE_PAGE);
    if (saved) return saved;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate" && url.pathname === OFFLINE_PAGE) {
    event.respondWith(pageNetworkFirst(request));
  } else if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(staticFirst(request));
  }
});
