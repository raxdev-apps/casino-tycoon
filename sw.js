// Casino Tycoon – service worker
// Ob vsaki novi verziji igre povečaj VERSION, da se igralcem posodobi.
const VERSION = 'ct-v5.4.3';
const CORE = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  /* RAXDEV Cloud in katalog vedno iz omrežja (brez povezave aplikacija teče naprej brez prijave) */
  { const p = new URL(e.request.url).pathname; if (p.startsWith('/assets/') || p === '/catalog.json') return; }
  const url = new URL(req.url);
  // Igra (HTML): najprej omrežje, da igralci vedno dobijo zadnjo verzijo; brez povezave iz predpomnilnika
  if (req.mode === 'navigate' || (url.origin === location.origin && url.pathname.endsWith('.html'))) {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put('./index.html', copy));
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }
  // Ostalo (ikone, pisave Google Fonts): najprej predpomnilnik
  if (url.origin === location.origin || url.hostname.endsWith('gstatic.com') || url.hostname.endsWith('googleapis.com')) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      }))
    );
  }
});
