/* Readshelf install worker (D054).
 * It has no "fetch" listener on purpose: requests go straight to the network, and nothing is cached.
 * Older versions passed every request through the worker. skipWaiting + claim makes this one take
 * over from them right away, including in tabs that are already open.
 */
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
