/* Service Worker платформи інтерактивних детективів «Слід» (v4.8.2) */
const CACHE_NAME = "slid-v4.8.2";

const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./style.css",
  "./manifest.json",
  "./engine/core.js",
  "./cases/catalog.js",
  "./cases/case-01/data.js",
  "./cases/case-01/artifacts.js",
  "./cases/case-01/rules.js",
  "./engine/state.js",
  "./engine/story-events.js",
  "./engine/navigation.js",
  "./engine/scene.js",
  "./engine/map.js",
  "./engine/phone.js",
  "./engine/surveillance.js",
  "./engine/lab.js",
  "./engine/interrogations.js",
  "./engine/notebook.js",
  "./engine/verdict.js",
  "./engine/init.js",
  "./assets/apartment-scene.jpg",
  "./assets/audio/voice-daryna.mp3",
  "./assets/audio/voice-marko.mp3",
  "./assets/audio/voice-olena.mp3",
  "./assets/cctv-0042.jpg",
  "./assets/cctv-2140.jpg",
  "./assets/cctv-2214.jpg",
  "./assets/cctv-2248.jpg",
  "./assets/favicon.svg",
  "./assets/icon-512.png",
  "./assets/lab-bench.jpg",
  "./assets/og-cover.jpg",
  "./assets/photo-restaurant.jpg",
  "./assets/portrait-daryna.jpg",
  "./assets/portrait-marko.jpg",
  "./assets/portrait-olena.jpg",
  "./assets/portrait-roman.jpg",
  "./assets/portrait-solomiya.jpg",
  "./assets/room-balcony.jpg",
  "./assets/room-bathroom.jpg",
  "./assets/room-bedroom.jpg",
  "./assets/room-kitchen.jpg",
  "./assets/room-lab.jpg",
  "./assets/room-office.jpg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => (key !== CACHE_NAME ? caches.delete(key) : Promise.resolve()))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const scopePath = new URL(self.registration.scope).pathname;
  const relPath = url.pathname.startsWith(scopePath)
    ? url.pathname.slice(scopePath.length)
    : url.pathname.replace(/^\/+/, "");

  if (relPath.startsWith("assets/")) {
    event.respondWith(
      caches.match(event.request, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const copy = networkRes.clone();
            const cacheKey = url.search ? url.origin + url.pathname : event.request;
            caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy));
          }
          return networkRes;
        });
      })
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((networkRes) => {
        if (networkRes && networkRes.ok) {
          const copy = networkRes.clone();
          const cacheKey = url.search ? url.origin + url.pathname : event.request;
          caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy));
        }
        return networkRes;
      })
      .catch(() =>
        caches.match(event.request, { ignoreSearch: true }).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === "navigate") {
            return caches.match("./index.html", { ignoreSearch: true });
          }
          return Response.error();
        })
      )
  );
});
