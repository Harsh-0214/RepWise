// RepWise service worker, hand-written (no PWA library). It makes the app open without a
// connection, so you can keep logging sets in a gym with no signal.
//
// - Pages: try the network first; if offline, show the last copy we saw of that page.
// - Built files (/_next/static, icons, fonts): served from the cache once fetched; their
//   names change on every deploy, so a cached copy is never stale.
// - API calls (/api/...) are never cached here: the app queues set writes itself (outbox).

const VERSION = "v1";
const PAGES = `repwise-pages-${VERSION}`;
const ASSETS = `repwise-assets-${VERSION}`;
const START_PAGES = ["/", "/workout"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(PAGES).then((cache) => cache.addAll(START_PAGES)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  // Drop caches from older versions of this file.
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => ![PAGES, ASSETS].includes(k)).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request));
  } else if (url.pathname.startsWith("/_next/static/") || /\.(png|svg|ico|woff2)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
});

async function networkFirst(request) {
  const cache = await caches.open(PAGES);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    // Offline: the same page if we have it, else the home page (the app routes from there).
    return (await cache.match(request)) ?? (await cache.match("/")) ?? Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSETS);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}
