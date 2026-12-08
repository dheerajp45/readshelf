/* Readshelf PWA shell (D054).
 * Installable service worker only — does not cache PDF/EPUB or API payloads.
 */
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

/* Network-only: never put book files or API responses in the Cache Storage API. */
self.addEventListener("fetch", (event) => {
  event.respondWith(fetch(event.request));
});
