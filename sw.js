// Hesap Kitap: keeps a copy of the app files so it opens without internet.
// Your data never passes through here; it stays in the app's storage on the device.
// Change CACHE whenever the app files change, so phones pick up the new copy.
const CACHE = 'hesap-kitap-v8';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Network first, so a new version arrives whenever there is internet;
// the saved copy when offline or when the network takes longer than 4 seconds.
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(fromNetwork(req).catch(() => fromCache(req)));
});

function fromNetwork(req) {
  // the page itself is always checked with the server, so an update shows on the next open
  const net = req.mode === 'navigate'
    ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(plain)
    : fetch(req);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), 4000);
    net.then(res => {
      clearTimeout(timer);
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        resolve(res);
      } else {
        fromCache(req).then(hit => resolve(hit && hit.ok ? hit : res), () => resolve(res));
      }
    }, err => { clearTimeout(timer); reject(err); });
  });
}

// Safari will not show a page whose response was redirected; hand it a plain copy.
function plain(res) {
  if (!res.redirected) return res;
  return res.blob().then(body => new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers }));
}

function fromCache(req) {
  return caches.match(req, { ignoreSearch: true }).then(hit => {
    if (hit) return hit;
    if (req.mode === 'navigate') return caches.match('./index.html').then(r => r || caches.match('./'));
    return Response.error();
  });
}
