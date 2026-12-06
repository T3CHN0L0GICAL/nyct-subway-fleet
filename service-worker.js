const CACHE_NAME = "fleet-identifier-5-4-stable";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png",
  "./favicon.png",
  "./mta-logo.png",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2",
  "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"
];

const INDEX_URL = new URL("./index.html", self.registration.scope).toString();

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(APP_SHELL.map(url => cache.add(url)));
    // Intentionally do not call skipWaiting(). An updated worker waits until
    // the current app session has closed, avoiding a mid-sighting takeover.
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key !== CACHE_NAME && key.startsWith("fleet-identifier-"))
      .map(key => caches.delete(key)));
    // No clients.claim(): existing tabs keep their current controller until
    // they close; the new worker controls the next clean app launch.
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Never cache Supabase auth, database, storage, or Edge Function traffic.
  if (url.hostname.endsWith("supabase.co")) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const isNavigation = request.mode === "navigate";
    const cacheKey = isNavigation ? INDEX_URL : request;

    try {
      // Revalidate app files against the network instead of serving a stale
      // cache-first copy. Navigation explicitly bypasses the browser HTTP cache.
      const fresh = await fetch(request, {
        cache: isNavigation ? "no-store" : "no-cache"
      });

      if (fresh && (fresh.ok || fresh.type === "opaque")) {
        event.waitUntil(cache.put(cacheKey, fresh.clone()).catch(() => {}));
      }
      return fresh;
    } catch (error) {
      const cached = await cache.match(cacheKey);
      if (cached) return cached;
      if (isNavigation) {
        const rootFallback = await cache.match(new URL("./", self.registration.scope).toString());
        if (rootFallback) return rootFallback;
      }
      throw error;
    }
  })());
});
