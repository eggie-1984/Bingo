// Zorgt dat de bingo scherm-app ook zonder internet werkt.
// Na een wijziging op GitHub: verhoog het versienummer hieronder.
var VERSIE = 'v24';
var CACHE = 'bingo-scherm-' + VERSIE;
var FILES = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "../assets/common.js", "../assets/kaarten.js", "../assets/supabase.js", "../assets/qrcode.js", "../assets/achtergrond.jpg", "../assets/opening.jpg", "../assets/bingo.mp4", "../assets/fonts/luckiest-guy.woff2", "../assets/edities/dn-titel.webp", "../assets/edities/dn-website.webp", "../assets/edities/zomer-achtergrond.jpg", "../assets/edities/zomer-opening.jpg", "../assets/edities/winter-achtergrond.jpg", "../assets/edities/herfst-achtergrond.jpg", "../assets/edities/herfst-opening.jpg", "../assets/edities/winter-opening.jpg", "../assets/applaus.mp3", "../assets/valse-bingo.mp3", "../assets/valse-bingo.jpg", "../stem/1.mp3", "../stem/2.mp3", "../stem/3.mp3", "../stem/4.mp3", "../stem/5.mp3", "../stem/6.mp3", "../stem/7.mp3", "../stem/8.mp3", "../stem/9.mp3", "../stem/10.mp3", "../stem/11.mp3", "../stem/12.mp3", "../stem/13.mp3", "../stem/14.mp3", "../stem/15.mp3", "../stem/16.mp3", "../stem/17.mp3", "../stem/18.mp3", "../stem/19.mp3", "../stem/20.mp3", "../stem/21.mp3", "../stem/22.mp3", "../stem/23.mp3", "../stem/24.mp3", "../stem/25.mp3", "../stem/26.mp3", "../stem/27.mp3", "../stem/28.mp3", "../stem/29.mp3", "../stem/30.mp3", "../stem/31.mp3", "../stem/32.mp3", "../stem/33.mp3", "../stem/34.mp3", "../stem/35.mp3", "../stem/36.mp3", "../stem/37.mp3", "../stem/38.mp3", "../stem/39.mp3", "../stem/40.mp3", "../stem/41.mp3", "../stem/42.mp3", "../stem/43.mp3", "../stem/44.mp3", "../stem/45.mp3", "../stem/46.mp3", "../stem/47.mp3", "../stem/48.mp3", "../stem/49.mp3", "../stem/50.mp3", "../stem/51.mp3", "../stem/52.mp3", "../stem/53.mp3", "../stem/54.mp3", "../stem/55.mp3", "../stem/56.mp3", "../stem/57.mp3", "../stem/58.mp3", "../stem/59.mp3", "../stem/60.mp3", "../stem/61.mp3", "../stem/62.mp3", "../stem/63.mp3", "../stem/64.mp3", "../stem/65.mp3", "../stem/66.mp3", "../stem/67.mp3", "../stem/68.mp3", "../stem/69.mp3", "../stem/70.mp3", "../stem/71.mp3", "../stem/72.mp3", "../stem/73.mp3", "../stem/74.mp3", "../stem/75.mp3", "../stem/76.mp3", "../stem/77.mp3", "../stem/78.mp3", "../stem/79.mp3", "../stem/80.mp3", "../stem/81.mp3", "../stem/82.mp3", "../stem/83.mp3", "../stem/84.mp3", "../stem/85.mp3", "../stem/86.mp3", "../stem/87.mp3", "../stem/88.mp3", "../stem/89.mp3", "../stem/90.mp3"];
self.addEventListener('install', function (e) {
  // niet meteen overnemen: de app toont eerst "Nieuwe versie beschikbaar"
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }));
});
self.addEventListener('message', function (e) { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) {
    return Promise.all(k.filter(function (x) { return x.indexOf('bingo-scherm-') === 0 && x !== CACHE; }).map(function (x) { return caches.delete(x); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url = new URL(e.request.url);
  // video en geluid: uit de opslag (sneller, en nodig voor het afspelen van stukjes video)
  if (url.pathname.indexOf('/assets/') > -1 && !/common\.js$/.test(url.pathname)) {
    e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(function (r) { return r || fetch(e.request); }));
    return;
  }
  // pagina's en code: eerst internet (nieuwste versie), anders de opgeslagen versie
  e.respondWith(fetch(e.request).then(function (r) {
    if (r.ok) { var c = r.clone(); caches.open(CACHE).then(function (ca) { ca.put(e.request, c); }); }
    return r;
  }).catch(function () { return caches.match(e.request, {ignoreSearch: true}); }));
});
