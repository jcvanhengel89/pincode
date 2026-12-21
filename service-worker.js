const CACHE = 'pincode-pwa-v6.0.0';
const ROOT = new URL('./',self.location.href);
const FILES = [
  'index.html','styles.css','app.js','game.js','storage.js','refresh.js',
  'manifest.webmanifest','icons/mark.svg','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png'
];
const assets = new Set(FILES.map(path => new URL(path,ROOT).href));
self.addEventListener('install',event => {
  // A partial update must never displace a working offline version.
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll([...assets].map(url => new Request(url,{cache:'reload'})))));
});
self.addEventListener('activate',event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => /^pincode-pwa-v[0-9.]+$/.test(k) && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('message',event => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});
self.addEventListener('fetch',event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== ROOT.origin) return;
  if (request.mode === 'navigate' && [ROOT.pathname, ROOT.pathname+'index.html', ROOT.pathname+'app.html'].includes(url.pathname)) {
    url.pathname = ROOT.pathname+'index.html';
    url.search = '';
  }
  if (!assets.has(url.href)) return;
  event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(url.href)) || fetch(request)));
});
