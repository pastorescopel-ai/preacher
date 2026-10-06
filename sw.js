const C = 'preacher-v12';
const FILES = ['./', 'index.html', 'projetor.html', 'style.css', 'app.js', 'projetor.js', 'cloud.js', 'screen.js', 'deck.js', 'config.js', 'manifest.webmanifest', 'icons/icon.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x))))));
self.addEventListener('fetch', e => e.respondWith(fetch(e.request, { cache: 'no-cache' }).catch(() => caches.match(e.request))));
