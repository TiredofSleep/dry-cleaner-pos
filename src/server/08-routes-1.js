/* @hub @permission @sync — who may use which address, and the first part of the list of addresses (src/server/08-routes-1.js) */
  /* @hub @permission — THE ONE AUTH CHECK */
  function authorize(r, req, res, j) {
    if (r.auth === 'none' || r.auth === 'own') return { who: null };
    if (r.auth === 'operator') { if (adminOk(req)) return { who: { station: 'operator' } }; send(res, 403, { refused: 'an operator key is required' }); return null; }
    let d = null, tk = null;
    if (r.auth === 'device|operator' && adminOk(req)) d = { station: 'operator' };
    else if (r.key === 'header') { const lt = String(req.headers['x-dcpos-token'] || ''); tk = lt; d = lt ? doorDevice(r, lt) : null; }
    else { tk = j ? j[r.key || 'token'] : undefined; d = doorDevice(r, tk); }
    if (d) return { who: d };
    const no = (tk && hub.handInDevice(tk)) ? RESCUE_REFUSED : (r.refuse || DEVICE_REFUSED); send(res, no[0], no[1]); return null;
  }
  const DEVICE_REFUSED = [403, { refused: 'this device is not enrolled at the hub' }];
  const RESCUE_REFUSED = [403, { refused: 'this tablet is connected only to hand in its offline work (a reconnect code) — once it has handed everything in, connect it properly (Admin → Devices → 📱 Set up a phone, or the operator) for everything else' }];
  /* @hub @permission @sync */
  function doorDevice(r, tok) { return r.rescue ? hub.handInDevice(tok) : hub.allowedDevice(tok); }
  /* @hub — does door r answer this method and path */
  function doorMatches(r, method, url) {
    if (r.method !== 'ANY' && r.method !== method) return false;
    return (r.path != null && [].concat(r.path).indexOf(url) >= 0) || (r.prefix != null && [].concat(r.prefix).some(function (p) { return url.indexOf(p) === 0; })) || (typeof r.match === 'function' && r.match(url));
  }
  /* @hub @permission — a door that takes a JSON body */
  function bodyDoor(r, url, req, res) {
    frontDoor(req, res, url).then(function (b) {
      if (b.answered) return;
      const j = b.json;
      if (b.bad || !j || typeof j !== 'object' || Array.isArray(j)) { const mb = { refused: 'malformed: the body is not a JSON object' }; if (!b.aborted) syncRefusedEarly(url, req, mb);   send(res, 400, mb); return; }
      const ok = authorize(r, req, res, j); if (!ok) return;
      r.handler(url, req, res, j, ok.who);
    }).catch(function (e) { try { send(res, 500, { refused: 'hub error: ' + String((e && e.message) || e) }); } catch (_) {} });
  }
  /* @hub @permission — no door of the table answers */
  function unknownRoute(req, res) { if (req.method === 'GET' || req.method === 'HEAD') { req.resume(); send(res, 404, { refused: 'no such route' }); } else refuseEarly(req, res, 404, { refused: 'no such route' }); }
  const ROUTES = [
    { method: 'POST', prefix: '/api/dropbox/', auth: 'own', passOn: true, judge: 'the drop box\'s own key (hub/dropbox.js)', handler: function (url, req, res) { return drop.dropRoute(url, req, res) !== false; } },
    { method: 'POST', path: '/api/mint', auth: 'own', passOn: true, judge: 'the mint: a tablet\'s own key in x-dcpos-key, never a rescue key (hub/mint.js)', handler: function (url, req, res) { return mint.mintRoute(url, req, res) !== false; } },
    { method: 'GET', path: '/api/qb/callback', auth: 'own', judge: 'QuickBooks: the state the one-time connect handed Intuit (hub/qbo.js)', handler: function (url, req, res) { qbo.qbRoute(String(req.url), req, res); return; } },
    { method: 'GET', path: '/api/sms/lookup', auth: 'device', key: 'header', refuse: [401, { ok: false, error: 'this device is not enrolled at the hub' }], handler: function (url, req, res) { lookupRoute(String(req.url || ''), res); return; } },
    { method: 'ANY', prefix: ['/api/cardlink/', '/api/paylink/'], auth: 'own', passOn: true, judge: 'the card and pay links: a customer\'s link, and a tablet\'s key for the pending lists (hub/links.js)', handler: function (url, req, res) { return !!links.route(String(req.url || ''), req, res); } },   /* @card @portal */
    { method: 'ANY', prefix: '/api/', auth: 'own', passOn: true, judge: 'the website\'s doors, each behind its switch; Twilio\'s signature on texts in (hub/services.js)', handler: function (url, req, res) { return !!services.route(url, req, res); } },
    { method: 'GET', path: ['/v2/health', '/api/health'], auth: 'none', handler: function (url, req, res) { const h = healthNow(); h.hangups = hangups; h.reloadAt = RELOAD.at || 0; h.backup = Object.assign({}, h.backup, publicWords(backupHealth()));     send(res, h.ok ? 200 : 503, h); return; } },
    { method: 'GET', path: '/v2/health/live', auth: 'none', handler: function (url, req, res) { send(res, 200, { ok: true, live: true, build: servedBuild(), epoch: hub.epoch, head: hub.head, storeUnreadable: !!hub.storeUnreadable }); return; } },
    { method: 'GET', path: '/v2/anchor', auth: 'none', handler: function (url, req, res) { const qa = /[?&]at=(\d{1,12})(?:&|$)/.exec(String(req.url || '')); send(res, 200, anchor(qa ? Number(qa[1]) : null)); return; } },   /* @audit — the keyless witness head */
    { method: 'GET', path: '/v2/admin/photos/stats', auth: 'operator', handler: function (url, req, res) { photoLedger.photoStatsRoute('/api/photos/stats', req, res); return; } },   /* @garment */
    { method: 'GET', path: '/station', prefix: '/station/', auth: 'none', handler: function (url, req, res) {
      const name = url === '/station' || url === '/station/' ? 'index.html' : url.slice('/station/'.length);
      if (!Object.prototype.hasOwnProperty.call(STATION_FILES, name)) { send(res, 404, { refused: 'no such station file' }); return; }
      const b0 = BUILD_SET.indexOf(name) >= 0 ? servedBuild() : '', h0 = b0 ? stationBuild() : '';
      if (b0 && h0) {
        wireOf(name, b0, h0, function (err, w) {
          if (err) { if (err.code === 503) send(res, 503, { refused: 'the station is being updated this moment — try again' }); else send(res, 404, { refused: 'no such station file' }); return; }
          stationSendWire(req, res, name, w, { 'x-dcpos-build': b0 });
        });
        return;
      }
      fs.readFile(path.join(stationDir, name), function (err, buf) {
        if (err) { send(res, 404, { refused: 'no such station file' }); return; }
        if (b0) { if (h0 && stationBuild() !== h0) { send(res, 503, { refused: 'the station is being updated this moment — try again' }); return; } }
        buf = stationFile(name, buf, b0);
        stationSend(req, res, name, buf, b0 ? { 'x-dcpos-build': b0 } : null);
      });
      return;
    } },
    /* @scan @hub */
    { method: 'GET', match: function (url) { return Object.prototype.hasOwnProperty.call(SCANNER_FILES, url); }, auth: 'none', handler: function (url, req, res) {
      fs.readFile(path.join(STATION_DIR, SCANNER_FILES[url]), function (err, buf) {
        if (err) { send(res, 404, { refused: 'no such station file' }); return; }
        res.writeHead(200, Object.assign({ 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'max-age=86400', 'content-length': buf.length }, STATION_HEADERS)); res.end(buf);
      });
      return;
    } },
    { method: 'GET', match: function (url) { return Object.prototype.hasOwnProperty.call(PUBLIC_FILES, url.slice(1)); }, auth: 'none', handler: function (url, req, res) {
      const pname = url.slice(1);
      fs.readFile(path.join(PUBLIC_DIR, pname), function (err, buf) {
        if (err) { send(res, 404, { refused: 'no such page' }); return; }
        if (/\.html$/.test(pname)) buf = pages.fill(buf, storesNow());    
        res.writeHead(200, Object.assign({ 'content-type': PUBLIC_FILES[pname], 'cache-control': 'no-store', 'content-length': buf.length }, (pname === 'card.html' || pname === 'pay.html') ? CARD_PAGE_HEADERS : {})); res.end(buf);
      });
      return;
    } },
    { method: 'GET', path: '/v2/admin/watch', auth: 'operator', handler: function (url, req, res) { send(res, 200, hub.watch()); return; } },
    { method: 'GET', path: '/v2/admin/board', auth: 'operator', handler: function (url, req, res) {
        boardSweep(); const since = Date.now() - 14 * 86400000;
        const list = hub.view('support').list.filter(function (t) { return t.status === 'open' || (t.lastAt || t.ts) >= since; }).sort(function (a, b) { return (b.lastAt || b.ts) - (a.lastAt || a.ts); });
        const stv = function (t0) { return (t0.with || []).length ? hub.view('staff') : null; }, nm = function (sv, id) { const e = sv && sv.byId ? sv.byId.get(String(id)) : null; return e ? String(e.name || '').trim() || String(id) : String(id); };
        send(res, 200, { ok: true, shelf: (hub.view('shelf').live || []).map(function (it) { return { id: it.id, title: it.title, name: it.name, by: it.by, at: it.at }; }), threads: list.map(function (t) { const sv = stv(t), priv = supportA.isPrivate(t); return { id: t.id, status: t.status, to: t.to || 'owner', private: priv, people: (t.with || []).map(function (id) { return nm(sv, id); }), by: t.by, store: t.store, ws: t.ws, at: t.ts, lastAt: t.lastAt || t.ts, resolvedBy: t.resolvedBy || '',
          posts: (t.posts || []).map(function (x) { return { at: x.at, by: x.by, ws: x.ws, store: x.store, desk: x.desk, text: priv ? '(private — the words are theirs)' : x.text, shots: x.shots.length, files: priv ? [] : x.files.map(function (f) { return { name: f.name, copies: f.copies, printed: !!(t.printed && t.printed[f.id]) }; }) }; }) }; }) }); return; } },
    { method: 'POST', path: '/v2/admin/board', auth: 'operator', body: true, handler: function (url, req, res, j) {
        const desk = String(j.desk || ''), act = String(j.action || ''), by = ('Claude · ' + desk + ' desk').slice(0, 60);
        if (!/^[a-z0-9-]{1,30}$/.test(desk)) { send(res, 400, { ok: false, error: 'desk is the Claude desk\'s name (letters, digits, -)' }); return; }
        const sv = hub.view('support'), t = j.id ? sv.list.filter(function (x) { return x.id === String(j.id); })[0] : null;
        let type, key, p;
        if ((act === 'open' || act === 'reply') && String(j.text || '').length > supportA.TEXT_MAX) { send(res, 400, { ok: false, error: 'the words are ' + String(j.text || '').length + ' characters — a post takes up to ' + supportA.TEXT_MAX + '; send them as two posts (nothing was posted)' }); return; }
        if (act === 'open') { key = 'sup' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'); type = 'support.opened'; p = { id: key, text: String(j.text || ''), to: String(j.to || 'owner'), by: by, ws: 'Claude', desk: desk }; }
        else if (act === 'reply' || act === 'done') { if (!t) { send(res, 404, { ok: false, error: 'no thread ' + String(j.id || '') }); return; } key = t.id;
          if (supportA.isPrivate(t)) { send(res, 403, { ok: false, error: 'a private thread is between its people and the owner — a desk does not post on it' }); return; }
          if (act === 'reply') { type = 'support.replied'; p = { id: t.id, replyId: 'r' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), text: String(j.text || ''), by: by, ws: 'Claude', desk: desk }; }
          else { type = 'support.resolved'; p = { id: t.id, by: by }; } }
        else if (act === 'shelf-add') {
          const title = String(j.title || '').trim().slice(0, 80); if (!title) { send(res, 400, { ok: false, error: 'a title is required' }); return; }
          const fd = fileFromData(j.data); if (fd.error) { send(res, 400, { ok: false, error: fd.error }); return; }
          let fid; try { fid = fileKeep(fd, true); } catch (e) { send(res, 500, { ok: false, error: String(e.message) }); return; }
          key = 'sf' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'); type = 'shelf.added'; p = { id: key, title: title, fileId: fid, name: String(j.name || fid).slice(0, 120), by: by }; }
        else if (act === 'shelf-off') { const it = (hub.view('shelf').live || []).filter(function (x) { return x.id === String(j.id || ''); })[0];
          if (!it) { send(res, 404, { ok: false, error: 'nothing on the shelf is ' + String(j.id || '') }); return; } key = it.id; type = 'shelf.removed'; p = { id: it.id, title: it.title, by: by };
          if (it.hlc) services.observe(it.hlc); }
        else { send(res, 400, { ok: false, error: 'action is open, reply, done, shelf-add or shelf-off' }); return; }
        const why = require('../core/registry').typeDef(type).validate(p); if (why) { send(res, 400, { ok: false, error: why }); return; }
        if (t && t.lastHlc) services.observe(t.lastHlc);
        const kept = services.recordKept(type, key, p); send(res, kept ? 200 : 503, { ok: !!kept, id: key, error: kept ? undefined : 'the hub did not keep it — its store refuses writes' }); return; } },
    /* @hub @error @admin */
    { method: 'POST', path: '/v2/feed/alert', auth: 'device', body: true, handler: function (url, req, res, j, d) { if (d.station !== 'v1-shadow') { send(res, 403, { refused: 'only the copy from the older system posts the compare\'s alert' }); return; }
        hubNotify({ key: 'feed:' + String(j.key || 'compare').slice(0, 80), kind: 'compare', station: d.station, note: String(j.note || '').slice(0, 400) }); send(res, 200, { ok: true, open: alertList.openCount() }); return; } },
    { method: 'POST', path: '/v2/alerts', auth: 'device', body: true, handler: function (url, req, res, j, d) { const ok = j.op === 'seen' ? alertList.seen(String(j.key || ''), String(j.by || d.station).slice(0, 60)) : true; if (j.op === 'seen' && ok) { const ar = alertList.list({ limit: 500 }).filter(function (x) { return x.key === String(j.key || ''); })[0]; doorLog('Alert marked seen', ((ar && (ar.kind + (ar.note ? ' · ' + String(ar.note).slice(0, 160) : ''))) || String(j.key || '').slice(0, 80)) + ' · by ' + String(j.by || d.station).slice(0, 60), { ws: d.station }); }     send(res, 200, { ok: !!ok, open: alertList.openCount(), list: alertList.list({ limit: 50 }) }); return; } },
