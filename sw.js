const V = 'trip-v1', TILE = 'trip-tiles', FONT = 'trip-fonts';
const SHELL = ['./', 'index.html', 'config.js', 'cloud.js', 'manifest.webmanifest', 'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/firebase.js', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => ![V, TILE, FONT].includes(x)).map(x => caches.delete(x)))).then(() => self.clients.claim())));
const trim = async (n, max) => { const c = await caches.open(n), k = await c.keys(); if (k.length > max) await Promise.all(k.slice(0, k.length - max).map(x => c.delete(x))); };
const fresh = async req => { // 인터넷이 되면 새 버전, 느리거나 끊기면 저장해 둔 버전
  const c = await caches.open(V), key = req.mode === 'navigate' ? 'index.html' : req;
  const net = fetch(req).then(r => { if (r.ok) c.put(key, r.clone()); return r; });
  const old = await c.match(key, {ignoreSearch: true}); if (!old) return net;
  return Promise.race([net.catch(() => old), new Promise(r => setTimeout(() => r(old), 3500))]);
};
const keep = async (req, n, max) => { const c = await caches.open(n), old = await c.match(req); if (old) return old; const r = await fetch(req); if (r.ok) { await c.put(req, r.clone()); trim(n, max); } return r; };
self.addEventListener('fetch', e => { const q = e.request, u = new URL(q.url); if (q.method !== 'GET') return;
  if (u.origin === location.origin) e.respondWith(fresh(q));
  else if (u.hostname === 'tile.openstreetmap.org') e.respondWith(keep(q, TILE, 600));
  else if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) e.respondWith(keep(q, FONT, 200)); });
