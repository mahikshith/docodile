// Offline support. Online, every request goes to the network as usual (so
// nobody sees an old version) and a copy is kept. Offline, the copy is used.
// The site's own files are copied on the first visit; the big engines are
// copied when a tool first uses them, or all at once from "Use offline".
const SHELL = 'ww-site-', ENGINES = 'ww-engines';
const APART = ['./next/', './invoices/'].map((path) => new URL(path, self.registration.scope).pathname);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const list = await (await fetch('./offline.json', { cache: 'no-cache' })).json();
    const cache = await caches.open(SHELL + list.version);
    await cache.addAll(list.shell.map((path) => new Request(path, { cache: 'no-cache' })));
    await self.skipWaiting();
  })());
});

// Old copies of the site go once the new one is in place.
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const list = await (await fetch('./offline.json', { cache: 'no-cache' })).json();
      const names = await caches.keys();
      if (names.includes(SHELL + list.version)) await Promise.all(names.filter((n) => n.startsWith(SHELL) && n !== SHELL + list.version).map((n) => caches.delete(n)));
    } catch { /* offline: keep what's there */ }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== location.origin || url.pathname.endsWith('/sw.js')) return;
  // The redesign preview at ./next/ and Docodile Invoices at ./invoices/ keep their own offline copies: leave them alone.
  if (APART.some((path) => url.pathname.startsWith(path))) return;
  event.respondWith(networkFirst(request, url));
});

async function networkFirst(request, url) {
  const engine = url.pathname.includes('/vendor/');
  try {
    const response = await fetch(request);
    // A page visit is kept as the offline homepage only when it is the homepage: a link straight to
    // offline.json or a script must not replace it.
    const home = request.mode !== 'navigate' || (/\/(index\.html)?$/.test(url.pathname) && /text\/html/.test(response.headers.get('content-type') || ''));
    if (response.ok && response.type === 'basic' && home) {
      const copy = response.clone();
      const name = engine ? ENGINES : (await caches.keys()).filter((n) => n.startsWith(SHELL)).pop();
      if (name) caches.open(name).then((cache) => cache.put(request.mode === 'navigate' ? './' : request, copy)).catch(() => {});
    }
    return response;
  } catch (error) {
    const cached = await caches.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: request.mode === 'navigate' });
    if (cached) return cached;
    throw error;
  }
}
