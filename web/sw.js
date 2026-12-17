// InkReady service worker: precached app shell (works offline from the first visit),
// update hand-off to the page, and the Android share-sheet target.
// VERSION follows package.json (checked by the tests); BUILD is filled in by the deploy workflow.
const VERSION = '0.5.0';
const BUILD = '__BUILD__';
const CACHE = `inkready-${VERSION}-${BUILD}`;
const SHARED = 'inkready-shared';
// Without a build stamp (served straight from the repository), prefer the network so
// new commits show up without a version bump.
const NETWORK_FIRST = BUILD.startsWith('__');

// Every file the app needs. test/run.mjs fails if a file in web/ is missing here.
const ASSETS = [
  './',
  'index.html',
  'reader.html',
  'app.js',
  'style.css',
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'core/browser/canvas.js',
  'core/browser/comic.js',
  'core/azw3.js',
  'core/browser/pdf.js',
  'core/convert.js',
  'core/devices.js',
  'core/docx.js',
  'core/epub-build.js',
  'core/epub-fix.js',
  'core/fb2.js',
  'core/i18n.js',
  'core/images.js',
  'core/kepub.js',
  'core/odt.js',
  'core/text.js',
  'core/util.js',
  'core/version.js',
  'core/zip.js',
  'samples/inkready-sample.epub',
  'vendor/fflate.mjs',
  'vendor/mammoth.browser.min.js',
  'vendor/marked.mjs',
  'vendor/pdf-lib.mjs',
  'vendor/pdf.min.mjs',
  'vendor/pdf.worker.min.mjs',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((a) => new Request(a, { cache: 'reload' })))));
});

self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE && k !== SHARED) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;

  // Files shared to the installed app arrive here as a multipart POST.
  if (e.request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      const form = await e.request.formData();
      const cache = await caches.open(SHARED);
      let i = 0;
      for (const f of form.getAll('files')) {
        if (!(f instanceof File)) continue;
        await cache.put(new Request(`./shared/${Date.now()}-${i++}`), new Response(f, {
          headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name) },
        }));
      }
      return Response.redirect('./?shared=1', 303);
    })());
    return;
  }

  if (e.request.method !== 'GET') return;

  // Pages: the cached shell, ignoring the query (?shared=1, ?full=1). Everything else:
  // cache first, then network (and keep a copy of anything new).
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (NETWORK_FIRST) {
      try {
        const res = await fetch(e.request);
        if (res.ok && res.type === 'basic') cache.put(e.request, res.clone());
        return res;
      } catch {
        return (await cache.match(e.request, { ignoreSearch: e.request.mode === 'navigate' }))
          || (e.request.mode === 'navigate' ? (await cache.match('index.html')) || Response.error() : Response.error());
      }
    }
    const hit = await cache.match(e.request, { ignoreSearch: e.request.mode === 'navigate' });
    if (hit) return hit;
    try {
      const res = await fetch(e.request);
      if (res.ok && res.type === 'basic') cache.put(e.request, res.clone());
      return res;
    } catch (err) {
      if (e.request.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
      throw err;
    }
  })());
});
