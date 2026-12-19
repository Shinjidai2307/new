/* Ponto e salário: funciona sem internet. Sempre tenta a versão nova primeiro. */
const CACHE = 'ponto-' + self.registration.scope + '-v3';
const FILES = ['./', './index.html', './calc.js', './i18n.js', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && (k === 'ponto-v1' || k.startsWith('ponto-' + self.registration.scope))).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = e.request.url;
  const ok = url.startsWith(self.registration.scope) || url.includes('fonts.googleapis.com') || url.includes('fonts.gstatic.com');
  if (!ok) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(res => {
      if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match(self.registration.scope + 'index.html')))
  );
});
