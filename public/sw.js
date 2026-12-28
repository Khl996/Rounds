// No session, document, API, or photo data in Cache Storage.
const cacheName = 'midan-static-v2';
self.addEventListener('install', () => {
  void self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('midan-static-') && k !== cacheName).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', event => {
  const {request} = event;
  const url = new URL(request.url);
  if (url.origin !== location.origin || request.method !== 'GET' || url.search ||
      !/^\/assets\/[\w.-]+-[\w-]{8,}\.(js|css)$/.test(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const hit = await cache.match(request);
    if (hit) return hit;
    const res = await fetch(request);
    if (res.ok && !res.redirected && /javascript|text\/css/.test(res.headers.get('content-type')||'')) {
      await cache.put(request,res.clone()).catch(()=>{});
    }
    return res;
  })().catch(()=>fetch(request)));
});
