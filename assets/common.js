/* Familie Fransen Bingo — gedeelde code voor de spel-app en de scherm-app.
   Beide apps draaien op hetzelfde webadres en praten met elkaar via de telefoon zelf
   (BroadcastChannel + localStorage). Er is geen server of internet nodig na de eerste keer laden. */
var BINGO = (function () {
  var A = '../assets/';
  var VERSIE = 'v27';   // ook aanpassen in spel/sw.js en scherm/sw.js
  var KEY = 'fransenBingo2';
  var DEF = {editie: 'fransen', title: '🚐 FAMILIE FRANSEN BINGO 🌴', sub: 'Familie Weekend 2027 · 23 – 25 juli · Schaijk', bg: null, intro: null, introOn: true, ball: '#f27a0d'};
  // vaste edities: afbeeldingen zitten in de app zelf (assets/edities)
  var EDITIES = {
    fransen: {editie: 'fransen', title: DEF.title, sub: DEF.sub, bg: null, intro: null, ball: '#f27a0d'},
    zomer: {editie: 'zomer', title: "D'N DENNENAPPELTJES BINGO", sub: '', bg: A + 'edities/zomer-achtergrond.jpg', intro: A + 'edities/zomer-opening.jpg', ball: '#f08a3c'},
    herfst: {editie: 'herfst', title: "D'N DENNENAPPELTJES BINGO", sub: '', bg: A + 'edities/herfst-achtergrond.jpg', intro: A + 'edities/herfst-opening.jpg', ball: '#f08a3c'},
    winter: {editie: 'winter', title: "D'N DENNENAPPELTJES BINGO", sub: '', bg: A + 'edities/winter-achtergrond.jpg', intro: A + 'edities/winter-opening.jpg', ball: '#f08a3c'}
  };
  function isAsset(u) { return typeof u === 'string' && u.indexOf(A) === 0; }

  /* ---------- berichten tussen de apps ----------
     1. op hetzelfde toestel: BroadcastChannel / localStorage (werkt zonder internet)
     2. tussen twee toestellen: Supabase Realtime, alleen als er een spelcode is gekoppeld */
  var NET = {url: 'https://onptutmhtlnxbziicdyy.supabase.co', key: 'sb_publishable_kURHkPMtrQyAb6KNhf5rUQ_5NCCtjLg'};
  var ch = 'BroadcastChannel' in window ? new BroadcastChannel('fransen-bingo') : null;
  var listeners = [], seen = {};
  function on(f) { listeners.push(f); }
  function emit(m) { listeners.forEach(function (f) { try { f(m); } catch (e) { console.error(e); } }); }
  function mid() { return Math.random().toString(36).slice(2) + Date.now().toString(36); }
  // hetzelfde bericht kan via twee wegen binnenkomen; dan maar één keer verwerken
  function deliver(m, via) {
    if (m._id) { if (seen[m._id]) return; seen[m._id] = Date.now(); }
    m.via = via; emit(m);
  }
  setInterval(function () { var t = Date.now() - 60000; for (var k in seen) if (seen[k] < t) delete seen[k]; }, 30000);
  if (ch) ch.onmessage = function (e) { deliver(e.data, 'lokaal'); };
  addEventListener('storage', function (e) {
    if (e.key === KEY) emit({t: 'state', via: 'lokaal'});
    else if (e.key === KEY + 'Cfg') emit({t: 'cfg', via: 'lokaal'});
    else if (e.key === KEY + 'Msg' && e.newValue && !ch) { try { deliver(JSON.parse(e.newValue), 'lokaal'); } catch (x) {} }
  });
  function send(m) {
    m = Object.assign({_id: mid()}, m);
    if (ch) ch.postMessage(m);
    else { try { localStorage.setItem(KEY + 'Msg', JSON.stringify(m)); } catch (e) {} }
    netSend(m);
  }

  /* ---------- internet (Supabase) ---------- */
  var net = {code: null, client: null, ch: null, status: 'uit'}, netListeners = [];
  function onNet(f) { netListeners.push(f); }
  function setNet(s) { net.status = s; netListeners.forEach(function (f) { try { f(s, net.code); } catch (e) {} }); }
  function netSend(m) {
    if (!net.ch || net.status !== 'verbonden') return false;
    var p = m;
    if (m.t === 'state') p = Object.assign({}, m, {st: load()});
    try { net.ch.send({type: 'broadcast', event: 'm', payload: p}); return true; } catch (e) { return false; }
  }
  // alleen-kijken (meekijkpagina): spelstand alleen in het geheugen, niets op dit toestel opslaan
  var alleenKijken = false, memState = null, memCfg = {};
  function kijkModus() { alleenKijken = true; }
  function netRecv(m) {
    if (!m || typeof m !== 'object') return;
    if (alleenKijken) {
      if (m.t === 'state' && m.st) { memState = m.st; delete m.st; }
      else if (m.t === 'cfgdata' && m.cfg) {
        var oud = memCfg; memCfg = Object.assign({}, m.cfg);
        ['bg', 'intro'].forEach(function (k) { if (memCfg[k] === 'volgt') memCfg[k] = oud[k] || null; });
        m = {_id: m._id, t: 'cfg'};
      }
      else if (m.t === 'cfgimg') { if (m.k === 'bg' || m.k === 'intro') memCfg[m.k] = m.v || null; m = {_id: m._id, t: 'cfg'}; }
      deliver(m, 'net'); return;
    }
    if (m.t === 'state' && m.st) {
      try { localStorage.setItem(KEY, JSON.stringify(m.st)); } catch (e) {}
      delete m.st;
    }
    // instellingen van de spel-app; afbeeldingen komen los (berichten mogen niet te groot zijn)
    if (m.t === 'cfgdata' && m.cfg) {
      getCfg().then(function (old) {
        var c = m.cfg;
        ['bg', 'intro'].forEach(function (k) { if (c[k] === 'volgt') c[k] = old[k]; });
        return idbPut('cfg', 'settings', c);
      }).catch(function () {}).then(function () { deliver({_id: m._id, t: 'cfg'}, 'net'); });
      return;
    }
    if (m.t === 'cfgimg' && (m.k === 'bg' || m.k === 'intro')) {
      getCfg().then(function (c) { c[m.k] = m.v || null; return idbPut('cfg', 'settings', c); })
        .catch(function () {}).then(function () { deliver({_id: m._id, t: 'cfg'}, 'net'); });
      return;
    }
    deliver(m, 'net');
  }
  function connect(code) {
    disconnect();
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code) return;
    net.code = code;
    if (!window.supabase) { setNet('fout'); return; }
    try {
      if (!net.client) net.client = supabase.createClient(NET.url, NET.key, {auth: {persistSession: false, autoRefreshToken: false}});
      setNet('verbinden');
      var c = net.client.channel('fransen-bingo-' + code, {config: {broadcast: {self: false}}});
      net.ch = c;
      c.on('broadcast', {event: 'm'}, function (r) { netRecv(r.payload); });
      c.subscribe(function (s) {
        if (net.ch !== c) return;
        if (s === 'SUBSCRIBED') { setNet('verbonden'); send({t: 'hallo'}); }
        else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') setNet('fout');
        else if (s === 'CLOSED') setNet('verbinden');
      });
    } catch (e) { console.error(e); setNet('fout'); }
  }
  function disconnect() {
    if (net.ch && net.client) { try { net.client.removeChannel(net.ch); } catch (e) {} }
    net.ch = null; net.code = null; setNet('uit');
  }
  // stuur een scherm dat nog op zijn eigen code staat een verzoek om over te stappen naar onze code
  function invite(target, main) {
    return new Promise(function (res) {
      target = String(target || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!window.supabase || target.length !== 4) { res(false); return; }
      if (!net.client) net.client = supabase.createClient(NET.url, NET.key, {auth: {persistSession: false, autoRefreshToken: false}});
      var c = net.client.channel('fransen-bingo-' + target, {config: {broadcast: {self: false}}}), klaar = false;
      function eind(ok) { if (klaar) return; klaar = true; setTimeout(function () { try { net.client.removeChannel(c); } catch (e) {} }, 1500); res(ok); }
      c.subscribe(function (s) {
        if (s === 'SUBSCRIBED') { try { c.send({type: 'broadcast', event: 'm', payload: {_id: mid(), t: 'join', code: main}}); eind(true); } catch (e) { eind(false); } }
        else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') eind(false);
      });
      setTimeout(function () { eind(false); }, 8000);
    });
  }
  function netStatus() { return net.status; }
  function netCode() { return net.code; }
  function newCode() {
    var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', c = '';
    for (var i = 0; i < 4; i++) c += a[Math.floor(Math.random() * a.length)];
    return c;
  }

  /* ---------- spelstand ---------- */
  function load() {
    var st = {max: 75, drawn: [], bingo: false, bn: 0, snd: 'scherm'};
    if (alleenKijken) { if (memState) Object.assign(st, memState); return st; }
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s) Object.assign(st, s); } catch (e) {}
    if (!Array.isArray(st.drawn)) st.drawn = [];
    return st;
  }
  function save(st) {
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {}
    send({t: 'state'});
  }
  function settings() {
    var s = {voice: '__maarten__', speak: true, sound: 'scherm'};
    try { Object.assign(s, JSON.parse(localStorage.getItem(KEY + 'Set')) || {}); } catch (e) {}
    return s;
  }
  function saveSettings(s) { try { localStorage.setItem(KEY + 'Set', JSON.stringify(s)); } catch (e) {} }

  /* ---------- opslag in de browser (instellingen en eigen opnames) ---------- */
  var dbp = null;
  function idb() {
    if (!dbp) dbp = new Promise(function (res, rej) {
      var r = indexedDB.open('fransenBingo2', 1);
      r.onupgradeneeded = function () { var db = r.result; db.createObjectStore('n'); db.createObjectStore('cfg'); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
    return dbp;
  }
  function idbGet(store, k) {
    return idb().then(function (db) { return new Promise(function (res) {
      var rq = db.transaction(store).objectStore(store).get(k);
      rq.onsuccess = function () { res(rq.result); }; rq.onerror = function () { res(undefined); };
    }); }).catch(function () { return undefined; });
  }
  function idbPut(store, k, v) {
    return idb().then(function (db) { return new Promise(function (res, rej) {
      var tx = db.transaction(store, 'readwrite'); tx.objectStore(store).put(v, k);
      tx.oncomplete = res; tx.onerror = function () { rej(tx.error); };
    }); });
  }
  function idbClear(store) {
    return idb().then(function (db) { return new Promise(function (res, rej) {
      var tx = db.transaction(store, 'readwrite'); tx.objectStore(store).clear();
      tx.oncomplete = res; tx.onerror = function () { rej(tx.error); };
    }); });
  }
  function idbAll(store) {
    return idb().then(function (db) { return new Promise(function (res) {
      var out = {}, rq = db.transaction(store).objectStore(store).openCursor();
      rq.onsuccess = function () { var c = rq.result; if (c) { out[c.key] = c.value; c.continue(); } else res(out); };
      rq.onerror = function () { res(out); };
    }); }).catch(function () { return {}; });
  }
  function getCfg() { return idbGet('cfg', 'settings').then(function (c) { return Object.assign(JSON.parse(JSON.stringify(DEF)), c || {}); }); }
  function putCfg(c) {
    return idbPut('cfg', 'settings', c).then(function () {
      try { localStorage.setItem(KEY + 'Cfg', String(Date.now())); } catch (e) {}
      send({t: 'cfg'});
    });
  }

  /* ---------- geluid ---------- */
  var cur = null, applaus = null;
  function stop() {
    if (cur) { cur.pause(); cur = null; }
    if (window.speechSynthesis) speechSynthesis.cancel();
  }
  function play(src) { stop(); cur = new Audio(src); cur.play().catch(function () {}); }
  function nlVoices() {
    if (!window.speechSynthesis) return [];
    var v = speechSynthesis.getVoices().filter(function (x) { return x.lang.toLowerCase().indexOf('nl') === 0; });
    v.sort(function (a, b) { return (/natural|online/i.test(b.name) ? 1 : 0) - (/natural|online/i.test(a.name) ? 1 : 0); });
    return v;
  }
  function tts(text, voice) {
    if (!window.speechSynthesis) return;
    stop();
    var u = new SpeechSynthesisUtterance(String(text));
    u.lang = 'nl-NL'; u.rate = .9;
    var v = nlVoices().filter(function (x) { return x.name === voice; })[0];
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  }
  // n = nummer (1-90); voice = '__maarten__', '__own__' of de naam van een voorleesstem
  function say(n, voice) {
    if (voice === '__own__') {
      return idbGet('n', n).then(function (b) {
        if (b) play(URL.createObjectURL(b)); else play('../stem/' + n + '.mp3');
      });
    }
    if (voice === '__maarten__' || !voice) { play('../stem/' + n + '.mp3'); return Promise.resolve(); }
    tts(n, voice); return Promise.resolve();
  }
  function playApplaus() {
    try {
      if (!applaus) applaus = new Audio(A + 'applaus.mp3');
      applaus.pause(); applaus.currentTime = 0; applaus.volume = 0.6;
      applaus.play().catch(function () {});
    } catch (e) {}
  }
  function stopApplaus() { if (applaus) applaus.pause(); }
  var vals = null;
  function playVals() {
    try {
      if (!vals) vals = new Audio(A + 'valse-bingo.mp3');
      vals.pause(); vals.currentTime = 0; vals.volume = 0.9;
      vals.play().catch(function () {});
    } catch (e) {}
  }

  function sorted(a) { return a.slice().sort(function (x, y) { return x - y; }); }

  /* ---------- melding "nieuwe versie" ----------
     De service worker wacht met een nieuwe versie tot je op "Bijwerken" tikt. */
  function updater() {
    if (!('serviceWorker' in navigator)) return;
    var hadCtrl = !!navigator.serviceWorker.controller, reloading = false;
    var bar = document.createElement('div');
    bar.style.cssText = 'position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:999;display:none;align-items:center;gap:10px;background:#17406b;color:#fff;font:bold 15px "Trebuchet MS",Verdana,sans-serif;padding:8px 10px 8px 16px;border-radius:14px;box-shadow:0 4px 14px rgba(0,0,0,.35)';
    bar.innerHTML = '🔄 Nieuwe versie beschikbaar <button style="font:inherit;border:0;border-radius:10px;padding:7px 12px;background:#f27a0d;color:#fff;cursor:pointer">Bijwerken</button>';
    bar.addEventListener('click', function (e) { e.stopPropagation(); });
    document.body.appendChild(bar);
    function waiting(w) {
      bar.style.display = 'flex';
      bar.querySelector('button').onclick = function () { bar.textContent = 'Bijwerken…'; w.postMessage('skip'); };
    }
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      if (reg.waiting && hadCtrl) waiting(reg.waiting);
      reg.addEventListener('updatefound', function () {
        var nw = reg.installing; if (!nw) return;
        nw.addEventListener('statechange', function () { if (nw.state === 'installed' && navigator.serviceWorker.controller) waiting(nw); });
      });
      setInterval(function () { reg.update().catch(function () {}); }, 5 * 60 * 1000);
      addEventListener('focus', function () { reg.update().catch(function () {}); });
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') reg.update().catch(function () {}); });
    }).catch(function () {});
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadCtrl || reloading) return;
      reloading = true; location.reload();
    });
  }

  /* ---------- knop "app installeren" ---------- */
  var promptEvt = null;
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); promptEvt = e; });
  function isApp() { return matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches; }
  // btn = de knop; help = functie die een uitleg laat zien als Chrome geen installatievenster aanbiedt
  function installButton(btn, help) {
    if (isApp()) { btn.style.display = 'none'; return; }
    btn.style.display = '';
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (promptEvt) {
        promptEvt.prompt();
        promptEvt.userChoice.then(function (r) { if (r.outcome === 'accepted') btn.style.display = 'none'; promptEvt = null; });
      } else {
        var tel = /Android|iPhone|iPad/i.test(navigator.userAgent);
        help(tel
          ? 'Installeren: tik in Chrome rechtsboven op ⋮ en kies "Toevoegen aan startscherm" → "Installeren". Staat er "Openen in app"? Dan is hij al geïnstalleerd.'
          : 'Installeren op de computer: klik in Chrome rechtsboven op ⋮ → "Casten, opslaan en delen" → "Pagina installeren als app…" (of klik op het installeer-icoon rechts in de adresbalk). Tip: Chrome biedt het installatievenster soms pas aan nadat je even op de pagina bent geweest; probeer de knop dan over een halve minuut nog eens.');
      }
    });
    addEventListener('appinstalled', function () { btn.style.display = 'none'; });
  }

  return {A: A, DEF: DEF, on: on, send: send, load: load, save: save, settings: settings, saveSettings: saveSettings,
    idbGet: idbGet, idbPut: idbPut, idbAll: idbAll, idbClear: idbClear, getCfg: getCfg, putCfg: putCfg,
    say: say, tts: tts, stop: stop, nlVoices: nlVoices, playApplaus: playApplaus, stopApplaus: stopApplaus, playVals: playVals, sorted: sorted, installButton: installButton, isApp: isApp, EDITIES: EDITIES, isAsset: isAsset, updater: updater, VERSIE: VERSIE,
    connect: connect, disconnect: disconnect, onNet: onNet, netStatus: netStatus, netCode: netCode, invite: invite, kijkModus: kijkModus, kijkCfg: function () { return memCfg; }, newCode: newCode, mid: mid};
})();
