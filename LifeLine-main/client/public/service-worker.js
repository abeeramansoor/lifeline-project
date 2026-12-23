const build = /* build data */ null;
if (!build) throw new Error('The service worker requires a production build.');

const scope = self.registration.scope;
const cachePrefix = `bakhsh-static:${encodeURIComponent(scope)}:`;
const cacheName = cachePrefix + build.version;
const shell = new URL('index.html', scope).href;
const assets = new Map(build.assets.map(({ path, integrity }) => [new URL(path, scope).href, integrity]));

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...assets].map(([url, integrity]) => new Request(url, {
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      integrity,
    })));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(cachePrefix) && name !== cacheName)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'activate-update') event.waitUntil(self.skipWaiting());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (/^\/api(?:\/|$)/i.test(url.pathname)) {
    event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }
  if (request.method !== 'GET') return;

  if (request.mode === 'navigate') {
    if (url.href === scope || url.href === shell) {
      event.respondWith(fetch(request, { cache: 'no-store' }).catch(async (error) => {
        const cachedShell = await caches.match(shell, { cacheName });
        if (cachedShell) return cachedShell;
        throw error;
      }));
    }
    return;
  }

  if (url.href !== shell && assets.has(url.href) && !request.headers.has('Range')) {
    event.respondWith(caches.match(url.href, { cacheName }).then((response) => response ?? fetch(request)));
  }
});
