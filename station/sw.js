'use strict';
const SET = ['index.html', 'app.js', 'v2.bundle.js', 'style.css', 'qrcode.js'];
const PREFIX = 'dcpos-v2-build-', POINTER = 'dcpos-v2-sw-current', PROBE_MS = 4000;
const byClient = {};
/* @sync @storage — a station file's cache key */
function keyFor(name) { return new URL(name, self.location.href).href; }
/* @sync @storage — the build this tablet runs now */
function current() { return caches.open(POINTER).then(function (c) { return c.match(keyFor('__current__')); }).then(function (r) { return r ? r.text() : ''; }).catch(function () { return ''; }); }
/* @sync @storage — a set counts only when every one of its files is in it */
function complete(build) {
  if (!build) return Promise.resolve(false);
  return caches.open(PREFIX + build).then(function (c) { return Promise.all(SET.map(function (n) { return c.match(keyFor(n)); })); }).then(function (hits) { return hits.every(Boolean); }).catch(function () { return false; });
}
/* @sync @storage — point the tablet at a whole set */
function point(build) { return caches.open(POINTER).then(function (c) { return c.put(keyFor('__current__'), new Response(build)); }); }
/* @sync @storage — download one build's five files into its own cache */
function download(build) {
  const name = PREFIX + build; let prev = '';
  return Promise.all(SET.map(function (n) {
    return fetch(keyFor(n), { cache: 'no-store' }).then(function (r) {
      if (!r || !r.ok) throw new Error(n + ' did not download (' + (r ? r.status : 'no answer') + ')');
      if (r.headers.get('x-dcpos-build') !== build) throw new Error(n + ' belongs to another build (' + r.headers.get('x-dcpos-build') + ')');
      return [n, r];
    });
  })).then(function (got) {
    return caches.open(name).then(function (c) { return Promise.all(got.map(function (g) { return c.put(keyFor(g[0]), g[1]); })); });
  }).then(function () { return complete(build); }).then(function (ok) {
    if (!ok) throw new Error('the set for ' + build + ' is not whole');
    return current().then(function (was) { prev = was; return point(build); });
  }).then(function () {
    return caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== name && k !== PREFIX + prev; }).map(function (k) { return caches.delete(k); })); });
  }).then(function () { return build; }, function (err) { return caches.delete(name).then(function () { throw err; }); });
}
let inFlight = null;
/* @sync @hub — which build the hub serves now, made whole on this tablet */
function refresh() {
  if (inFlight) return inFlight;
  inFlight = current().then(function (cur) {
    return fetch(new URL('/v2/health', self.location.href).href, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (h) {
      const want = h && typeof h.build === 'string' ? h.build : '';
      if (!want || want === cur) return complete(cur).then(function (ok) { return ok ? cur : (want ? download(want).catch(function () { return cur; }) : cur); });
      return complete(want).then(function (ok) { return ok ? point(want).then(function () { return want; }) : download(want).catch(function () { return cur; }); });
    }, function () { return cur; });
  }).then(function (b) { inFlight = null; return b; }, function () { inFlight = null; return current(); });
  return inFlight;
}
/* @sync — a page load waits at most PROBE_MS on the hub */
function refreshQuick(e) {
  const r = refresh(); if (e && e.waitUntil) { try { e.waitUntil(r); } catch (x) {} }
  return Promise.race([r, new Promise(function (ok) { setTimeout(function () { current().then(ok); }, PROBE_MS); })]);
}
/* @sync @storage — one file from one build's set, or nothing */
function fromSet(build, name) { if (!build) return Promise.resolve(null); return caches.open(PREFIX + build).then(function (c) { return c.match(keyFor(name)); }).catch(function () { return null; }); }
/* @sync @screen — what a tablet with no internet and no whole set shows */
function offlinePage() { return new Response('<h1>[[js:SHORT]]</h1><p>No internet and no saved copy of the station page on this tablet yet. Connect once, then it opens offline.</p>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }); }
self.addEventListener('install', function (e) {
  e.waitUntil(refresh().catch(function () {}).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== POINTER && k.indexOf(PREFIX) !== 0; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('message', function (e) { if (e && e.data && e.data.type === 'prepare') { const r = refresh(); if (e.waitUntil) { try { e.waitUntil(r); } catch (x) {} } } });
self.addEventListener('fetch', function (e) {
  const req = e.request; let url; try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin || req.method !== 'GET') return;
  if (url.pathname.indexOf('/v2/') === 0 || url.pathname.indexOf('/api/') === 0) return;
  const name = url.pathname.slice(url.pathname.lastIndexOf('/') + 1);
  if (req.mode === 'navigate') {
    e.respondWith(refreshQuick(e).then(function (b) {
      return fromSet(b, 'index.html').then(function (hit) {
        if (hit) { if (e.resultingClientId) byClient[e.resultingClientId] = b; return hit; }
        return fetch(req).catch(function () { return offlinePage(); });
      });
    }));
    return;
  }
  if (SET.indexOf(name) >= 0) {
    e.respondWith((byClient[e.clientId] ? Promise.resolve(byClient[e.clientId]) : current()).then(function (b) {
      return fromSet(b, name).then(function (hit) { return hit || fetch(req); });
    }));
  }
});
