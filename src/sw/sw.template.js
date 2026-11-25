/* Kas service worker. vite.config.ts fills in the precache list and the
   version at build time and writes this file to dist/sw.js.

   Strategy
   - Install: precache the whole app (it's small), so it opens offline from
     the first visit on.
   - Navigations: network first with a short timeout, falling back to the
     cached shell. Offline, the app still opens instantly.
   - Built assets: cache first (file names are content-hashed).
   - Google Fonts: stale-while-revalidate into a runtime cache, so the fonts
     work offline after the first online launch. Without them the app falls
     back to system fonts; nothing breaks.
   - Updates wait until the page sends SKIP_WAITING (the user tapped Update). */

const VERSION = "__VERSION__";
const PRECACHE = __PRECACHE__;
const APP_CACHE = `kas-app-${VERSION}`;
const FONT_CACHE = "kas-fonts-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(APP_CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("kas-app-") && k !== APP_CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === "https://fonts.googleapis.com" || url.origin === "https://fonts.gstatic.com") {
    event.respondWith(staleWhileRevalidate(req, FONT_CACHE));
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(networkFirstShell(req));
    return;
  }
  event.respondWith(cacheFirst(req));
});

async function cacheFirst(req) {
  const cached = await caches.match(req, { ignoreSearch: true });
  if (cached) return cached;
  const res = await fetch(req);
  if (res.ok) (await caches.open(APP_CACHE)).put(req, res.clone());
  return res;
}

async function networkFirstShell(req) {
  const shell = () => caches.match("./", { cacheName: APP_CACHE }).then((r) => r || caches.match("./"));
  try {
    const res = await Promise.race([fetch(req), new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000))]);
    return res.ok ? res : (await shell()) || res;
  } catch {
    return (await shell()) || Response.error();
  }
}

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const fresh = fetch(req)
    .then((res) => {
      if (res.ok || res.type === "opaque") cache.put(req, res.clone());
      return res;
    })
    .catch(() => cached);
  return cached || fresh;
}
