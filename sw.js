// ═══ SERVICE WORKER (gym app) ═══
// Network first, so a push to GitHub Pages shows up on the next open with
// signal (no cache version to bump); falls back to the cached copy when
// the network is slow or gone — e.g. the gym basement. Google Fonts are
// cache first: they never change.

const CACHE = 'gym-app';
const NETWORK_TIMEOUT_MS = 3000;
const SHELL = [
  'gym.html',
  'manifest.webmanifest',
  'css/gym.css',
  'js/gym/gym.js',
  'js/gym/session.js',
  'js/gym/sync.js',
  'js/workouts/logic.js',
  'js/core/storage.js',
  'js/core/dates.js',
  'js/core/toast.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(self.clients.claim());
});

function fromNetwork(req) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), NETWORK_TIMEOUT_MS);
    // no-cache: revalidate with the server instead of trusting the HTTP cache
    fetch(req, { cache: 'no-cache' }).then(res => {
      clearTimeout(timer);
      if (res.ok) caches.open(CACHE).then(c => c.put(req, res.clone()));
      resolve(res);
    }, err => { clearTimeout(timer); reject(err); });
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      caches.open(CACHE).then(c => c.put(req, res.clone()));
      return res;
    })));
    return;
  }
  if (url.origin !== self.location.origin) return;

  e.respondWith(fromNetwork(req).catch(() =>
    caches.match(req, { ignoreSearch: true }).then(hit => hit || Response.error())
  ));
});
