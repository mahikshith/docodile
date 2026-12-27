// Offline support for the invoices app. Online, files come from the network, so
// nobody works on an old version, and a copy is kept. Offline, the copy is used.
// The app itself and what makes a PDF are copied on the first visit; the big
// engines when first used, or all at once from Settings. Its caches are its own: Docodile, which lives
// one folder up, has others.
const SHELL = 'docinv-site-', ENGINES = 'docinv-engines';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const list = await (await fetch('./offline.json', { cache: 'no-cache' })).json();
    const cache = await caches.open(SHELL + list.version);
    await cache.addAll(list.shell.map((path) => new Request(path, { cache: 'no-cache' })));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const list = await (await fetch('./offline.json', { cache: 'no-cache' })).json(), names = await caches.keys();
      if (names.includes(SHELL + list.version)) await Promise.all(names.filter((n) => n.startsWith(SHELL) && n !== SHELL + list.version).map((n) => caches.delete(n)));
      await self.clients.claim();
      const kept = await caches.open(ENGINES);
      for (const file of list.first || []) if (!await kept.match(file)) await kept.add(file);
    } catch { await self.clients.claim(); /* offline: keep what is there */ }
  })());
});
self.addEventListener('fetch', (event) => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || request.headers.has('range') || url.origin !== location.origin || url.pathname.endsWith('/sw.js')) return;
  event.respondWith(networkFirst(request, url));
});
async function networkFirst(request, url) {
  const page = request.mode === 'navigate';
  try {
    const response = await fetch(request);
    if (response.ok && response.type === 'basic' && (!page || /\/(index\.html)?$/.test(url.pathname))) {
      const copy = response.clone(), name = url.pathname.includes('/vendor/') ? ENGINES : (await caches.keys()).filter((n) => n.startsWith(SHELL)).pop();
      if (name) caches.open(name).then((cache) => cache.put(page ? './' : request, copy)).catch(() => {});
    }
    return response;
  } catch (error) {
    for (const name of (await caches.keys()).filter((n) => n.startsWith('docinv-')).reverse()) {
      const kept = await (await caches.open(name)).match(page ? './' : request, { ignoreSearch: page });
      if (kept) return kept;
    }
    throw error;
  }
}
