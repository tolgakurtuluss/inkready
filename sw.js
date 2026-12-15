// Retired service worker. Until December 2026 the app was sometimes served from the site root,
// so browsers may still have a worker registered here. This version removes itself and reloads
// open pages, so they get the landing page (or, when installed, the app in web/).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
})()));
