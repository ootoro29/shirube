// Minimal Service Worker for PWA installability and OS .shirube File Handling API.
// Intentionally passes through network requests without aggressive caching so local dev
// and static deployments always reflect the latest version cleanly.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // Pass-through to default browser network handling.
});
