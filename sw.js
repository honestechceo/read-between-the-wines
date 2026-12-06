// Offline support: keeps the app shell on the phone. Bump VERSION on every release.
var VERSION = 'rbtw-v19';
var SHELL = ['./', 'index.html', 'css/styles.css', 'js/config.js', 'js/data.js', 'js/app.js',
  'manifest.webmanifest', 'icons/logo.png', 'icons/icon-192.png', 'icons/apple-touch-icon.png', 'icons/dirty-bird-blog.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
// Network first for our own files (so updates show up), cache as a fallback offline.
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(function (res) {
    var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(e.request, copy); });
    return res;
  }).catch(function () { return caches.match(e.request).then(function (r) { return r || caches.match('index.html'); }); }));
});
