/* @hub @permission @sms — who may call the hub, and sending a text (src/server/02-doors-and-texts.js) */
  /* @hub @permission — the operator key, compared in constant time */
  function adminOk(req) {
    if (!adminKey) return false;
    if (fromInternet(req)) return false;
    const got = Buffer.from(String(req.headers['x-dcpos-admin'] || '')), want = Buffer.from(adminKey);
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  }
  const door = Object.assign({}, DOOR, opts.door || {}), inflight = { all: 0, preauth: 0, peakAll: 0, peakPreauth: 0, refusedEarly: 0 };
  /* @hub @permission — a refusal made before the body was kept */
  function refuseEarly(req, res, code, obj) {
    inflight.refusedEarly++; send(res, code, obj);
    const s = req.socket; if (!s || s.destroyed || req.complete) return;
    const t = setTimeout(function () { letGo(); if (!req.complete && !s.destroyed) s.destroy(); }, door.LINGER_MS);
    const letGo = function () { clearTimeout(t); req.removeListener('end', letGo); s.removeListener('close', letGo); };
    req.once('end', letGo); s.once('close', letGo);
  }
  /* @hub @permission — is this a device key the hub issued and has not revoked? */
  function knownKey(tok) { const d = (typeof tok === 'string' && tok) ? hub.handInDevice(tok) : null; return !!d; }
  /* @hub @permission — an older tablet page carries its key only in the body, FIRST */
  function keyInHead(buf, url) { const m = new RegExp('"' + (url.indexOf('/v2/pay/') === 0 ? 'access' : 'token') + '"\\s*:\\s*"([^"\\\\]{1,200})"').exec(buf.toString('utf8')); return m ? m[1] : ''; }
  /* @hub @permission — THE FRONT DOOR */
  function frontDoor(req, res, url) {
    return new Promise(function (resolve) {
      const admin = url.indexOf('/v2/admin/') === 0;
      if (admin && !adminOk(req)) { refuseEarly(req, res, 403, { refused: 'an operator key is required' }); resolve({ answered: true }); return; }
      if (url === '/v2/dev/enroll' && !dev) { refuseEarly(req, res, 404, { refused: 'no such route' }); resolve({ answered: true }); return; }
      let known = admin || knownKey(String(req.headers['x-dcpos-token'] || '')), pre = !known, done = false, n = 0, held = 0;
      const chunks = [];
      function stop() {
        if (done) return false; done = true; clearTimeout(t1); clearTimeout(t2); req.removeListener('data', onData);
        inflight.all -= held; if (pre) inflight.preauth -= held; held = 0; chunks.length = 0; return true;
      }
      function answer(code, obj) { if (stop()) { refuseEarly(req, res, code, obj); syncRefusedEarly(url, req, obj);   resolve({ answered: true }); } }
      const t1 = pre ? setTimeout(function () { answer(408, { refused: 'too slow: a device that has not shown its key must send its body within ' + door.PREAUTH_MS / 1000 + ' s' }); }, door.PREAUTH_MS) : null;
      const t2 = setTimeout(function () { answer(408, { refused: 'too slow: a body must arrive within ' + door.BODY_MS / 1000 + ' s' }); }, door.BODY_MS);
      function onData(c) {
        if (done) return;
        n += c.length;
        if (!known && n - c.length < DOOR_PEEK && knownKey(keyInHead(Buffer.concat(chunks.concat([c])).subarray(0, DOOR_PEEK), url))) { known = true; pre = false; inflight.preauth -= held; clearTimeout(t1); }
        if (!known && n > door.PREAUTH_MAX) {
          if (!knownKey(keyInHead(Buffer.concat(chunks.concat([c])).subarray(0, door.PREAUTH_MAX), url))) { answer(401, { refused: 'only an enrolled device may send more than ' + door.PREAUTH_MAX + ' bytes — its key goes first (x-dcpos-token)' }); return; }
          known = true; pre = false; inflight.preauth -= held; clearTimeout(t1);
        }
        if (n > MAX_BODY) { answer(413, { refused: 'too large: the hub takes ' + MAX_BODY + ' bytes at a time' }); return; }
        if (inflight.all + c.length > door.INFLIGHT_MAX || (pre && inflight.preauth + c.length > door.PREAUTH_TOTAL)) { answer(503, { refused: 'busy: the hub is reading too much at once — retry in a moment' }); return; }
        chunks.push(c); held += c.length; inflight.all += c.length; if (pre) inflight.preauth += c.length;
        if (inflight.all > inflight.peakAll) inflight.peakAll = inflight.all; if (inflight.preauth > inflight.peakPreauth) inflight.peakPreauth = inflight.preauth;
      }
      req.on('data', onData);
      req.on('end', function () {
        if (done) return; const buf = Buffer.concat(chunks); stop();
        let j; try { j = JSON.parse(buf.toString('utf8') || '{}'); } catch (e) { resolve({ bad: true }); return; }
        resolve({ json: j });
      });
      req.on('error', function () { if (stop()) resolve({ bad: true, aborted: true }); });
      req.on('close', function () { if (stop()) resolve({ answered: true }); });
    });
  }
  const API_SMS_MAX = require('./services').FORM.smsMax;
  /* @hub @permission */
  function apiStranger(req, url) {
    if (url.indexOf('/api/') !== 0 || req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return false;
    return !knownKey(String(req.headers['x-dcpos-token'] || req.headers['x-dcpos-key'] || ''));
  }
  /* @hub @permission @sms */
  function apiUnsigned(req, res, url) {
    if (!/^\/api\/sms\/(inbound|status)$/.test(url) || !(services && services.on && services.on.texts) || req.headers['x-twilio-signature']) return false;
    const pub = String((opts.env || process.env).DCPOS_V2_PUBLIC_URL || SHOP.HUB_URL).replace(/\/+$/, '');
    console.log('📵🔏 REFUSED a Twilio webhook POST to ' + url + ' — bad or missing X-Twilio-Signature (none was sent; nothing was read). If this is REAL Twilio traffic, the webhook URL in the Twilio console does not match a host this hub answers on (fix the console URL to ' + pub + url + ' — there is no switch that turns this check off).');
    refuseEarly(req, res, 403, { ok: false, error: 'signature' }); return true;
  }
  /* @hub @permission */
  function apiBody(req, res, url) {
    return new Promise(function (resolve) {
      const cap = /^\/api\/sms\/(inbound|status)$/.test(url) ? Math.min(API_SMS_MAX, door.PREAUTH_MAX) : door.PREAUTH_MAX, parts = [];
      let held = 0, done = false;
      function stop() { if (done) return false; done = true; clearTimeout(t1); req.removeListener('data', onData); inflight.all -= held; inflight.preauth -= held; held = 0; return true; }
      function answer(code, obj) { if (stop()) { parts.length = 0; refuseEarly(req, res, code, obj); resolve({ answered: true }); } }
      const t1 = setTimeout(function () { answer(408, { ok: false, error: 'Too slow: the hub takes a whole request within ' + door.PREAUTH_MS / 1000 + ' seconds. Nothing was taken — please try again.' }); }, door.PREAUTH_MS);
      function onData(c) {
        if (done) return; const n = Buffer.byteLength(c);
        if (held + n > cap) { answer(413, { ok: false, error: 'Too large: the hub takes ' + cap + ' bytes here. Nothing was taken.' }); return; }
        if (inflight.all + n > door.INFLIGHT_MAX || inflight.preauth + n > door.PREAUTH_TOTAL) { answer(503, { ok: false, error: 'Busy: the hub is reading too much at once. Nothing was taken — please try again in a moment.' }); return; }
        parts.push(c); held += n; inflight.all += n; inflight.preauth += n;
        if (inflight.all > inflight.peakAll) inflight.peakAll = inflight.all; if (inflight.preauth > inflight.peakPreauth) inflight.peakPreauth = inflight.preauth;
      }
      req.on('data', onData);
      req.on('end', function () { if (!stop()) return; const text = parts.join(''); parts.length = 0; resolve({ text: text }); });
      req.on('error', function () { if (stop()) resolve({ answered: true }); });
      req.on('close', function () { if (stop()) resolve({ answered: true }); });
    });
  }
  /* @hub @permission */
  function apiReplay(req, text) {
    const r = Object.create(req), fns = { data: [], end: [] }; let played = false, cut = false;
    const fire = function (ev, fn) { process.nextTick(function () { if (cut) return; if (ev === 'data') { if (text) fn(text); } else fn(); }); };
    r.on = r.addListener = r.once = function (ev, fn) { if (fns[ev]) { fns[ev].push(fn); if (played) fire(ev, fn); return r; } req.on(ev, fn); return r; };
    r.removeListener = r.off = function (ev, fn) { if (fns[ev]) { const i = fns[ev].indexOf(fn); if (i >= 0) fns[ev].splice(i, 1); return r; } req.removeListener(ev, fn); return r; };
    r.resume = r.pause = r.setEncoding = function () { return r; }; r.destroy = function () { cut = true; try { req.destroy(); } catch (e) {} return r; };
    process.nextTick(function () { played = true; fns.data.slice().forEach(function (fn) { if (text && !cut) fn(text); }); if (!cut) fns.end.slice().forEach(function (fn) { fn(); }); });
    return r;
  }
  const sms = opts.sms || { on: process.env.DCPOS_V2_SMS === 'on', sid: process.env.DCPOS_V2_TWILIO_SID || '', token: process.env.DCPOS_V2_TWILIO_TOKEN || '', from: process.env.DCPOS_V2_TWILIO_FROM || '' };
  const SMS_OFF = (opts.env || process.env).DCPOS_V2_SMS_STOPPED ? 'texting is switched off on the hub (stopped from a tablet) — nothing was sent. Ask the owner to turn it back on.' : 'texting is switched off on the hub — nothing was sent. Ask the owner to turn it back on.';
  /* @sms @switch */
  function twSend(to, body) {
    let data = 'To=' + encodeURIComponent(to) + '&From=' + encodeURIComponent(sms.from) + '&Body=' + encodeURIComponent(body);
    data += '&StatusCallback=' + encodeURIComponent(String((opts.env || process.env).DCPOS_V2_PUBLIC_URL || SHOP.HUB_URL).replace(/\/+$/, '') + '/api/sms/status');
    return new Promise(function (resolve) {
      const o = { method: 'POST', host: sms.host || 'api.twilio.com', port: sms.port || undefined, path: '/2010-04-01/Accounts/' + encodeURIComponent(sms.sid) + '/Messages.json',
        headers: { 'Authorization': 'Basic ' + Buffer.from(sms.sid + ':' + sms.token).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(data) } };
      const rq = (sms.http ? http : require('https')).request(o, function (resp) { let buf = ''; resp.on('data', function (d) { buf += d; }); resp.on('end', function () { let j = null; try { j = JSON.parse(buf); } catch (e) {} resolve({ status: resp.statusCode, json: j }); }); });
      rq.on('error', function (e) { resolve({ status: 0, error: e.message }); }); rq.setTimeout(20000, function () { rq.destroy(); resolve({ status: 0, error: 'timeout' }); });
      rq.write(data); rq.end();
    });
  }
  const smsTries = new Map(), SMS_TRY_KEEP_MS = 48 * 3600000, SMS_TRY_MAX = 5000;
  /* @sms @hub */
  function smsTo10(v) { return String(v == null ? '' : v).replace(/[^0-9]/g, '').slice(-10); }
  /* @sms @hub */
  function smsTid(v) { const t = String(v == null ? '' : v); return /^[A-Za-z0-9_-]{6,40}$/.test(t) ? t : ''; }
  /* @sms @switch @hub — a tablet's text */
  function smsRoute(j, reply, d) {
    smsTryRoute(j, d.station).then(function (a) { reply(a.code, a.obj); }, function (e) { reply(500, { refused: 'hub error: ' + String((e && e.message) || e).slice(0, 160) }); });
  }
  /* @sms @hub */
  function smsTryRoute(j, station) {
    const tid = smsTid(j.tid), key = tid ? String(station) + '|' + tid : '', to = smsTo10(j.to), was = key ? smsTries.get(key) : null;
    if (was && was.to === to) return was.p.then(function (a) { return { code: a.code, obj: Object.assign({}, a.obj, { again: true }) }; });
    const fault = function (e) { return { code: 500, obj: { ok: false, refused: 'hub error: ' + String((e && e.message) || e).slice(0, 160) } }; };
    const p = new Promise(function (res) { try { smsSendRoute(j, station, tid, function (code, obj) { res({ code: code, obj: obj || {} }); }); } catch (e) { res(fault(e)); } }).then(null, fault);
    if (key) {
      const nowT = Date.now(), mine = { at: nowT, p: p, to: to }; smsTries.delete(key); smsTries.set(key, mine);
      for (const [k, v] of smsTries) { if (smsTries.size <= SMS_TRY_MAX && nowT - v.at < SMS_TRY_KEEP_MS) break; smsTries.delete(k); }
      p.then(function (a) { const o = a.obj || {}; if (!(o.ok || o.blocked || o.off) && smsTries.get(key) === mine) smsTries.delete(key); });
    }
    return p;
  }
  /* @sms @hub */
  function smsTidKept(tid, station, to, since) {
    let ev = null; try { ev = require('./services').readFacts(hub); } catch (e) { return null; }
    if (!tid || !ev || !ev.length) return null;
    for (let i = ev.length - 1, n = 0; i >= 0 && n < 50000; i--, n++) { const e = ev[i]; if (!e) continue;
      if (e.hubAt && e.hubAt < since) break;
      const p = e.payload; if (!p || p.tid !== tid || e.station !== 'hub-services') continue;
      if (e.type === 'audit.logged' && p.job === 'door' && p.type === 'Text sent' && p.ws === station) return { ok: true, sid: String(p.sid || '') };
      if (e.type === 'text.held' && smsTo10(p.to) === to && p.ws === station) return p.combineUntil ? { ok: true, queued: true, combined: true, heldId: p.heldId } : { ok: true, queued: true, heldId: p.heldId };
    }
    return null;
  }
  /* @sms @hub */
  function smsKept(w) {
    const tid = smsTid(w && w.wait), st = String((w && w.station) || ''), to = smsTo10(w && w.to);
    if (!tid || !st) return Promise.resolve(null);
    const was = smsTries.get(st + '|' + tid);
    if (was && was.to === to) return was.p.then(function (a) { const o = a.obj || {}; return (o.ok || o.blocked || o.off) ? Object.assign({ status: a.code }, o, { again: true }) : null; });
    const hit = smsTidKept(tid, st, to, (+w.hubAt || Date.now()) - SMS_TRY_KEEP_MS);
    return Promise.resolve(hit ? Object.assign({ again: true }, hit) : null);
  }
  /* @sms @hub */
  function smsRetry(w) {
    const tid = smsTid(w && w.wait);
    return smsKept(w).then(function (hit) {
      if (hit) return hit;
      const j = { to: w.to, body: w.body, kind: w.kind, custId: w.custId || null, orderIds: Array.isArray(w.orderIds) && w.orderIds.length ? w.orderIds : undefined, tid: tid };
      return smsTryRoute(j, String((w && w.station) || 'hub')).then(function (a) { return Object.assign({ status: a.code }, a.obj); });
    });
  }
  /* @sms @switch @hub — the text door itself */
  function smsSendRoute(j, station, tid, reply) {
    const d = { station: station };
    if (!sms.on) { reply(200, { ok: false, off: true, refused: SMS_OFF }); return; }
    if (!(sms.sid && sms.token && sms.from)) { reply(200, { ok: false, refused: 'Twilio is not set up on the hub' }); return; }
    const to = String(j.to || '').replace(/[^0-9]/g, '').slice(-10), body = String(j.body || '').slice(0, 1000);
    if (to.length !== 10 || !body) { reply(400, { refused: 'a text needs a 10-digit number and words' }); return; }
    const many = doors.textsThisHour(d.station) >= doors.TEXT_CAP_PER_HOUR;
    const td = many ? doors.check('text-many', j.grant, d.station, {}) : textOnFile(to) ? { ok: true } : doors.check('text-new', j.grant, d.station, {});
    if (!td.ok) { reply(200, { ok: false, refused: td.refused, pin: true, door1093: many ? 'text-many' : 'text-new' }); return; }
    doors.noteSingle(d.station);
    doors.noteTexts(d.station, 1);
    const kind = String(j.kind || 'text').slice(0, 32), cid = j.custId ? String(j.custId).slice(0, 64) : null;
    gatedOut(to, body, kind, cid, Array.isArray(j.orderIds) ? j.orderIds.slice(0, 50) : null, tid, d.station).then(function (r) {
      if (r && r.ok && r.sid && !r.queued) doorLog('Text sent', kind + ' · to ···' + to.slice(-4), { ws: d.station, custId: cid, sid: String(r.sid), tid: tid });
      reply(200, r); }, function (e) { reply(200, { ok: false, error: 'the text could not be sent: ' + String((e && e.message) || e).slice(0, 160) }); });
  }
  /* @sms @customer @permission */
  function textOnFile(to10) {
    const ten = function (n) { return String(n == null ? '' : n).replace(/[^0-9]/g, '').slice(-10); };
    const view = function (a) { try { return hub.view ? hub.view(a) : null; } catch (e) { return null; } };
    const cs = (view('customers') || {}).customers || [];
    for (let i = 0; i < cs.length; i++) { const c = cs[i]; if (!c) continue; if (ten(c.phone) === to10) return true;
      const ps = c.phones || []; for (let k = 0; k < ps.length; k++) if (ps[k] && ten(ps[k].number) === to10) return true; }
    if (((view('supplies') || {}).suppliers || []).some(function (x) { return x && ten(x.phone) === to10; })) return true;
    return ((view('inbox') || {}).messages || []).some(function (m) { return m && ten(m.from) === to10; });
  }
  /* @portal @store @hub */
  function storesNow() { try { return (hub.view('pricebook') || {}).stores || null; } catch (e) { console.error('the customer pages could not read the stores: ' + ((e && e.message) || e)); return null; } }
  /* @email @settings */
  function savedAddrs() { try { const pb = hub.view('pricebook') || {}; return [pb.accountantEmail, pb.taxEmail, pb.payrollCc].filter(function (a) { return typeof a === 'string' && a.trim(); }); } catch (e) { return []; } }
  /* @email @customer @permission */
  function emailNotOnFile(j, saved) {
    const norm = function (a) { return String(a == null ? '' : a).trim().toLowerCase(); };
    const want = [].concat(j.to || [], j.cc || []).reduce(function (a, x) { return a.concat(String(x == null ? '' : x).split(/[,;\s]+/)); }, []).map(norm).filter(Boolean);     if (!want.length) return null;
    const ok = new Set([mail.kit && mail.kit.GM ? mail.kit.GM.bcc : ''].map(norm).filter(Boolean));
    [].concat(saved || []).forEach(function (s) { String(s).split(/[,;\s]+/).forEach(function (a) { if (a) ok.add(norm(a)); }); });
    let cs = []; try { cs = ((hub.view ? hub.view('customers') : null) || {}).customers || []; } catch (e) { cs = []; }
    for (let i = 0; i < cs.length; i++) { const em = cs[i] && cs[i].email; if (em) String(em).split(/[,;\s]+/).forEach(function (a) { if (a) ok.add(norm(a)); }); }
    for (let i = 0; i < want.length; i++) if (!ok.has(want[i])) return want[i];
    return null;
  }
  const optoutMemo = { head: -1, oo: null };
