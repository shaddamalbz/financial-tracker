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
  // cache: "reload" skips the browser's HTTP cache. GitHub Pages lets browsers
  // reuse files for 10 minutes, so without it an update could store the OLD
  // index.html next to the NEW scripts: fine online, blank page offline.
  event.waitUntil(
    (async () => {
      const cache = await caches.open(APP_CACHE);
      await cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" })));
      // The CDN can still hand out the previous index.html for a moment after a
      // deploy. Only accept this version if its page points at files we just
      // stored; otherwise give up now and try again on the next update check.
      const shell = await cache.match("./");
      const html = shell ? await shell.text() : "";
      const refs = [...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+)"/g)].map((m) => `./${m[1]}`);
      if (!shell || refs.some((r) => !PRECACHE.includes(r))) {
        await caches.delete(APP_CACHE);
        throw new Error("Precached page doesn't match this version");
      }
    })(),
  );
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
    // Always ask the server whether the page changed (cheap 304), so a stale
    // HTTP-cached index.html can't point at scripts an update removed.
    const fresh = fetch(req.url, { cache: "no-cache", credentials: "same-origin" });
    const res = await Promise.race([fresh, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000))]);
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
