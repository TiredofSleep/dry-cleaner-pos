/* @hub @storage @portal — route days, the addresses for tracking, and the journal (src/services/03-routes.js) */
/* @portal @hub */
function formDay(t) { return new Date(t).toLocaleDateString('en-CA', { timeZone: SHOP.TIMEZONE }); }
/* @portal @hub */
function pruned(rateOk, hits) {
  let last = 0;
  return function (req) {
    const now = Date.now();
    if (now - last >= 60000) { last = now; Object.keys(hits).forEach(function (ip) { if (!hits[ip] || now - hits[ip].t > 60000) delete hits[ip]; }); }
    return rateOk(req);
  };
}
/* @hub @sms @portal */
/* @hub @sms @portal @storage */
function servicesFor(hub, opts) {
  const o = opts || {}, envv = o.env || process.env;
  const TW = { sid: envv.DCPOS_V2_TWILIO_SID || '', token: envv.DCPOS_V2_TWILIO_TOKEN || '', from: envv.DCPOS_V2_TWILIO_FROM || '' };
  const on = { texts: !!TW.token, forms: envv.DCPOS_V2_PUBLIC_FORMS === 'on' };
  const dataDir = o.dataDir || null, send = o.send, nowMs = o.now || Date.now;
  const fwdEnv = { env: { DCPOS_SMS_FORWARD_URL: envv.DCPOS_V2_SMS_FORWARD_URL || '', DCPOS_GEO_HOST: envv.DCPOS_V2_GEO_HOST || '' } };
  const trackHits = {};
  const k = kit({ TW: TW, PUBLIC_URL: String(envv.DCPOS_V2_PUBLIC_URL || SHOP.HUB_URL).replace(/\/+$/, ''), DATADIR: dataDir || nodeOs.tmpdir(), send: send,
    crypto: nodeCrypto, http: nodeHttp, https: nodeHttps, fs: nodeFs, path: nodePath, process: fwdEnv, trackHits: trackHits });
  k.trackRateOk = pruned(k.trackRateOk, trackHits);
  let S = null, booksCache = null, trackMemo = null;
  /* @hub @fact — the hub's own station writes its facts STRAIGHT to the hub */
  /* @hub @storage — the hub's own station */
  function record(type, key, payload, who) {
    if (!S) { S = stationM.makeStation({ id: 'hub-services', persist: o.journalDir ? fileStore(o.journalDir) : null, now: o.now }); syncM.attach(S, hub); }
    else if (!S.accessToken) syncM.attach(S, hub);   /* @hub @storage */
    const e = S.record(type, key, payload, o.now || who ? Object.assign(o.now ? { at: o.now() } : {}, who ? { actor: who } : {}) : undefined);     S.commit('hub-services'); return e;    
  }
  /* @hub @storage — THE HUB HOLDS IT */
  function held(e) { return !!(e && e.id && hub.get([e.id]).length); }
  /* @hub @storage */
  function kept(e) { return held(e) || !!(e && o.journalDir && S && S.log && !S.log.dirty); }
  /* @hub @storage — record, then answer whether it is kept */
  function recordKept(type, key, payload) { return kept(record(type, key, payload)); }
  /* @hub @clock — the hub's own station sees a stamp */
  function observe(stamp) { if (!S) { S = stationM.makeStation({ id: 'hub-services', persist: o.journalDir ? fileStore(o.journalDir) : null, now: o.now }); syncM.attach(S, hub); } if (S.clock && stamp) S.clock.observe(stamp); }
  /* @hub @storage */
  function reoffer() { if (!S) { if (!(o.journalDir && nodeFs.existsSync(nodePath.join(o.journalDir, 'journal.jsonl')))) return null; S = stationM.makeStation({ id: 'hub-services', persist: fileStore(o.journalDir), now: o.now }); syncM.attach(S, hub); } else if (!S.accessToken) syncM.attach(S, hub); return S.commit('reoffer'); }
  /* @hub @storage */
  function flushOwed() { if (!S) return null; if (!S.accessToken) syncM.attach(S, hub); if (!S.accessToken) return null; if (!S.log.outbox(S.epoch).some(function (e) { return e.station === 'hub-services'; })) return null; return S.commit('owed'); }
  /* @hub @sms @fact — many facts from the hub's own station, then ONE commit */
  function recordBatch(list, out) {
    if (!list.length) return 0;
    if (!S) { S = stationM.makeStation({ id: 'hub-services', persist: o.journalDir ? fileStore(o.journalDir) : null, now: o.now }); syncM.attach(S, hub); }
    else if (!S.accessToken) syncM.attach(S, hub);
    list.forEach(function (x) { const e = S.record(x.type, x.key, x.payload, o.now ? { defer: true, at: o.now() } : { defer: true }); if (Array.isArray(out)) out.push(e); }); S.commit('hub-services'); return list.length;
  }
  /* @hub @storage @startup */
  function recordWhole(list) {
    if (!S) { S = stationM.makeStation({ id: 'hub-services', persist: o.journalDir ? fileStore(o.journalDir) : null, now: o.now }); syncM.attach(S, hub); } else if (!S.accessToken) syncM.attach(S, hub);
    if (!S.accessToken) { const t = hub.enroll('hub-services', { by: 'setup' }); if (t) S.setAccess(t); }
    if (!S.accessToken) return 'disk';
    const T = stationM.makeStation({ id: 'hub-services', now: o.now });
    let made; try { made = list.map(function (x) { return T.record(x.type, x.key, x.payload, Object.assign({ defer: true }, o.now ? { at: o.now() } : {}, x.actor ? { actor: x.actor } : {})); }); } catch (e) { return String((e && e.message) || e); }
    let r = null; try { r = hub.receive({ station: 'hub-services', token: S.accessToken, events: made }, { whole: true }); } catch (e) { return 'disk'; }
    const acks = (r && r.eventAcks) || [], no = acks.filter(function (a) { return !a.ok && !/^whole:/.test(a.reason); })[0];
    if (no) return /^storage:/.test(no.reason) ? 'disk' : no.reason;
    if (!made.length || acks.length !== made.length || !made.every(held)) return (r && r.refused) || 'disk';
    if (S.clock) S.clock.observe(made[made.length - 1].hlc); return '';
  }
  /* @hub @portal @fold — the tracking page's data, built once per new fact */
  function trackNow() {
    if (hub.view) {
      const m = hub.view('money'), b = hub.view('pricebook'), c = hub.view('customers'), ov = hub.view('orders');
      if (!(trackMemo && trackMemo.m === m && trackMemo.b === b && trackMemo.c === c && trackMemo.ov === ov)) trackMemo = { m: m, b: b, c: c, ov: ov, db: trackFrom(m, b, c.customers, ov) };
      return trackMemo.db;
    }
    const h = hub.head; if (h != null && trackMemo && trackMemo.head === h) return trackMemo.db; const db = trackDb(readFacts(hub)); trackMemo = h != null ? { head: h, db: db } : null; return db; }
  /* @hub @portal @money @fold — the open-books numbers' data now */
  function booksNow() { return hub.view ? booksFrom(hub.view('money'), hub.view('orders'), hub.view('till')) : booksDb(readFacts(hub)); }
  /* @hub @portal */
  function readBody(req, cb, max) { let body = ''; req.on('data', function (c) { body += c; if (body.length > (max || 1e5)) req.destroy(); }); req.on('end', function () { cb(body); }); }
  const uid = function (pre) { return pre + nowMs().toString(36) + Math.random().toString(36).slice(2, 6); };
  const formCapTold = {};
  /* @portal @feedback @audit */
  function formGate(what, phone) {
    if (!hub.view) return 'ok';
    const v = hub.view('inbox'), list = what === 'pickup' ? v.requests : v.feedback, t = nowMs(), today = formDay(t), me = k.last10(phone);
    let n = 0, dup = false;
    for (let i = list.length - 1; i >= 0; i--) {
      const x = list[i], ts = Number(x.ts) || 0; if (t - ts > FORM_OPEN_DAYS * 86400000) break;
      if (x.status !== 'done' && k.last10(x.phone) === me) dup = true;
      if (t - ts < 30 * 3600000 && formDay(ts) === today) n++;
    }
    if (dup) return 'dup';
    if (n >= FORM_DAY_CAP) {
      if (formCapTold[what] !== today) { formCapTold[what] = today;
        try { if (o.notify) o.notify({ key: 'form-cap:' + what + ':' + today, kind: 'website-form-cap', note: 'The website\'s ' + (what === 'pickup' ? 'pickup request' : 'review') + ' form reached ' + FORM_DAY_CAP + ' today — more than any real day brings, so someone may be flooding it. The hub took no more today; the rest were told to call the shop. Nothing to do unless it keeps happening — then tell whoever looks after the hub (the owner can switch the website forms off).' }); } catch (e) {}
        console.log('  🚧 website ' + what + ' form: ' + FORM_DAY_CAP + ' today — no more taken until tomorrow'); }
      return 'cap';
    }
    return 'ok';
  }
  const trackGuard = trackGuardFor({ now: nowMs, notify: o.notify });
  /* @portal @customer @hub — one lookup on the tracker, GET or POST alike */
  function trackLookup(req, phone, name) {
    const ip = String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '?').split(',')[0].trim();
    const ph = String(phone == null ? '' : phone).slice(0, 40), nm = String(name == null ? '' : name).slice(0, 120);
    if (trackGuard.check(ip, ph) !== 'ok') return { ok: true, found: false, orders: [] };
    const a = k.trackAnswer({ phone: ph, name: nm }, trackNow());
    if (!a.found && !a.ask) trackGuard.miss(ph);
    return a;
  }
  /* @hub @sms @portal @storage */
  function route(u, req, res) {
    if (u === '/api/track' && (req.method === 'POST' || req.method === 'GET')) {
      if (!on.forms) { if (req.method === 'POST') req.resume(); send(res, 503, { ok: false, error: 'the tracking page is switched off on the hub (the website forms switch) — the owner turns it back on' }); return true; }
      if (!k.trackRateOk(req)) { if (req.method === 'POST') req.resume(); send(res, 429, { ok: false, error: 'Too many lookups - please wait a minute.' }); return true; }
      if (req.method === 'GET') {
        let q; try { q = new URL(String(req.url || ''), 'http://h').searchParams; } catch (e) { q = new URLSearchParams(''); }
        send(res, 200, trackLookup(req, q.get('phone'), q.get('name')));
        return true;
      }
      readBody(req, function (body) {
        let p = null; try { p = JSON.parse(body || '{}'); } catch (e) { try { const f = new URLSearchParams(body); p = { phone: f.get('phone'), name: f.get('name') }; } catch (e2) { p = null; } }
        if (!p || typeof p !== 'object') p = {};
        send(res, 200, trackLookup(req, p.phone, p.name));
      }, 4096);
      return true;
    }
    if (req.method === 'GET' && u === '/api/geocode') {
      const tok = String(req.headers['x-dcpos-token'] || ''), dv = tok && hub.allowedDevice ? hub.allowedDevice(tok) : null;
      if (!dv && !k.trackRateOk(req)) { send(res, 429, { ok: false, error: 'too many address lookups — slow down' }); return true; }
      let q = ''; const qs = String(req.url || '').split('?')[1] || '', m = /(?:^|&)q=([^&]*)/.exec(qs); if (m) { try { q = decodeURIComponent(m[1].replace(/\+/g, ' ')).trim(); } catch (e) { q = ''; } }
      if (q.length < 3 || !SHOP.ADDRESS_LOOKUP) { send(res, 200, { ok: true, results: [] }); return true; }
      k.geocodeSearch(q).then(function (results) { send(res, 200, { ok: true, results: results }); }, function () { send(res, 200, { ok: true, results: [] }); });
      return true;
    }
    if (req.method === 'GET' && u === '/api/books') {
      if (!on.forms || !SHOP.PUBLIC_BOOKS) { send(res, 503, { ok: false, error: 'the open-books numbers are switched off on the hub (the website forms switch) — the owner turns them back on' }); return true; }
      if (!k.trackRateOk(req)) { send(res, 429, { ok: false, error: 'Too many requests - please wait a minute.' }); return true; }
      try {
        if (!booksCache || nowMs() - booksCache.at > 600000) booksCache = { at: nowMs(), body: k.booksAnswer(booksNow()) };
        res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=300' }); res.end(JSON.stringify(booksCache.body));
      } catch (e) { send(res, 200, { ok: false }); }
      return true;
    }
    if (req.method !== 'POST') return false;
    if (u === '/api/sms/inbound') {
      if (!on.texts) { req.resume(); send(res, 503, { ok: false, error: 'texts in are off on the hub (no Twilio key there) — nothing was taken; the owner sets the key' }); return true; }
      readBody(req, function (body) {
        if (!k.twSigOk(req, u, body)) { k.twSigRefuse(res, u); return; }
        const fwd = (function () { try { return String(new URLSearchParams(body).get('Body') || ''); } catch (e) { return ''; } })();
        if (!k.twYesish(fwd)) k.smsForwardCopy(body);
        let lost = 0; const keep = function (t, id, p) { if (!recordKept(t, id, p)) lost++; };   /* @sms @storage */
        try {
          let q = null; try { q = new URLSearchParams(body); } catch (e) {}
          const from = k.last10(q && q.get('From')), msg = String((q && q.get('Body')) || '').trim().toUpperCase(), rawBody = String((q && q.get('Body')) || '').trim(), ts = nowMs();
          if (from) {
            if (STOP.indexOf(msg) >= 0) keep('inbox.optout', from, { phone: from, ts: ts, reason: ('replied ' + msg).slice(0, 120) });
            else {
              if (START.indexOf(msg) >= 0) keep('inbox.optin', from, { phone: from, ts: ts });
              if (rawBody) { const id = uid('in'); keep('inbox.message', id, { id: id, ts: ts, from: from, body: rawBody.slice(0, 600) }); }
            }
          }
        } catch (e) { lost++; console.log('  📵 an inbound text could not be recorded: ' + e.message); }
        if (lost) { console.error('  📵 an inbound text was NOT kept (the hub store refused it) — answered 503'); res.writeHead(503, { 'Content-Type': 'text/xml' }); res.end('<?xml version="1.0" encoding="UTF-8"?><Response></Response>'); return; }
        res.writeHead(200, { 'Content-Type': 'text/xml' }); res.end('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
      });
      return true;
    }
    if (u === '/api/sms/status') {
      if (!on.texts) { req.resume(); send(res, 503, { ok: false, error: 'delivery reports are off on the hub (no Twilio key there) — nothing was taken; the owner sets the key' }); return true; }
      readBody(req, function (body) {
        if (!k.twSigOk(req, u, body)) { k.twSigRefuse(res, u); return; }
        let q = null; try { q = new URLSearchParams(body); } catch (e) {}
        const sid = q ? (q.get('MessageSid') || q.get('SmsSid') || '') : '';
        let dlost = false; if (sid) { try { dlost = !recordKept('inbox.delivery', sid, { sid: String(sid).slice(0, 64), status: String(q.get('MessageStatus') || q.get('SmsStatus') || '').toLowerCase().slice(0, 30) || 'unknown', errorCode: String(q.get('ErrorCode') || '').slice(0, 12), to: String(q.get('To') || '').slice(0, 20), ts: nowMs() }); } catch (e) { dlost = true; } }
        if (dlost) { res.writeHead(503); res.end(); return; }
        res.writeHead(204); res.end();
      });
      return true;
    }
    if (u === '/api/pickup' || u === '/api/feedback') {
      const what = u === '/api/pickup' ? 'pickup' : 'feedback';
      if (!on.forms) { req.resume(); send(res, 503, { ok: false, error: 'the website forms are switched off on the hub — nothing was taken; the owner turns them back on' }); return true; }
      if (!k.trackRateOk(req)) { req.resume(); send(res, 429, { ok: false, error: 'Too many requests — please wait a minute.' }); return true; }
      if (k.botPost(req, res, what)) { req.resume(); return true; }
      readBody(req, function (body) {
        let p = {}; try { p = JSON.parse(body || '{}'); } catch (e) {}
        if (k.botBody(req, res, what, p)) return;
        const name = String(p.name || '').trim().slice(0, 80), phone = String(p.phone || '').replace(/\D/g, '').slice(0, 15);
        /* @portal @feedback */
        const formOk = function () {
          let g = 'ok'; try { g = formGate(what, phone); } catch (e) { g = 'ok'; }
          if (g === 'dup') { console.log('  📥 ' + what + ' from ' + name + ' (' + phone + ') — one is already open for that phone; nothing new recorded'); send(res, 200, { ok: true }); return false; }
          if (g === 'cap') { send(res, 503, { ok: false, error: what === 'pickup' ? 'We have more pickup requests than usual today. Please call the shop and we will set up your pickup. Nothing was sent.' : 'We have more reviews than usual today. Please try again tomorrow, or call the shop. Nothing was sent.' }); return false; }
          return true;
        };
        if (what === 'pickup') {
          if (!name || phone.length < 7) { send(res, 200, { ok: false, error: 'Please enter your name and a valid phone number.' }); return; }
          if (!formOk()) return;
          const id = uid('pk'); try { if (!recordKept('inbox.request', id, { id: id, ts: nowMs(), name: name, phone: phone, address: String(p.address || '').trim().slice(0, 160), day: String(p.day || '').trim().slice(0, 40), notes: String(p.notes || '').trim().slice(0, 400) })) throw new Error('the hub did not keep it'); } catch (e) { send(res, 503, { ok: false, error: 'Please try again in a minute.' }); return; }
          console.log('  📥 pickup request from ' + name + ' (' + phone + ')');
        } else {
          const stars = Math.max(0, Math.min(5, parseInt(p.stars, 10) || 0));
          if (!name || phone.length < 7 || !stars) { send(res, 200, { ok: false, error: 'Please add your name, phone, and a star rating.' }); return; }
          if (!formOk()) return;
          const id = uid('fb'); try { if (!recordKept('inbox.feedback', id, { id: id, ts: nowMs(), name: name, phone: phone, stars: stars, comment: String(p.comment || '').trim().slice(0, 600) })) throw new Error('the hub did not keep it'); } catch (e) { send(res, 503, { ok: false, error: 'Please try again in a minute.' }); return; }
          console.log('  💬 feedback ' + stars + '★ from ' + name + ' (' + phone + ')');
        }
        send(res, 200, { ok: true });
      });
      return true;
    }
    return false;
  }
  try { reoffer(); } catch (e) { console.error('  the hub\'s own station could not re-offer its journal: ' + e.message); }
  /* @hub @storage @audit — the hub's own journal set aside at a start once the hub holds every fact in it under its identity */
  function rotateJournal(setAside, limit) {
    if (!o.journalDir || !S) return null;
    const jf = nodePath.join(o.journalDir, 'journal.jsonl'); let size = 0; try { size = nodeFs.statSync(jf).size; } catch (e) { return null; }
    if (size < (limit > 0 ? limit : JOURNAL_ASIDE)) return { kept: 'small (' + size + ' bytes)' };
    if (S.log.dirty || S.log.pending() || S.readOnly) return { kept: 'its journal has writes waiting' };
    if (S.effectsFailed.length || S.effectsUnknown) return { kept: 'an effect failed or is unknown' };
    const mine = S.log.all(), ep = hub.epoch;
    if (!mine.length || !ep) return { kept: 'nothing to set aside' };
    const owed = mine.filter(function (e) { if (e.pos == null || e.epoch !== ep) return true; const h = hub.get([e.id])[0]; return !h || h.hash !== e.hash; }).length;
    if (owed) return { kept: owed + ' fact(s) the hub does not hold under its identity yet' };
    const last = S.log.lastOf('hub-services'); if (!last) return { kept: 'no fact of its own' };
    let evLine = null, ackLine = null; const R = require('./chain').lineReader(nodeFs, jf);
    try { for (let l = R.next(); l !== null; l = R.next()) { if (l.indexOf(last.id) < 0) continue; let row = null; try { row = JSON.parse(l); } catch (e) { continue; }
      if (row && row.ev && row.ev.id === last.id) evLine = l; else if (row && row.ack && row.ack.id === last.id && row.ack.epoch === ep) ackLine = l; } } finally { R.close(); }
    if (!evLine || !ackLine) return { kept: 'its newest fact\'s lines were not found' };
    const d = new Date(o.now ? o.now() : Date.now()), p2 = function (n) { return String(n).padStart(2, '0'); };
    const base = 'journal-' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '-' + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds()); let name = base + '.jsonl';
    for (let i = 2; nodeFs.existsSync(nodePath.join(o.journalDir, name)); i++) name = base + '-' + i + '.jsonl';
    const r = setAside ? setAside(jf, nodePath.join(o.journalDir, name)) : null;
    if (r === null) nodeFs.renameSync(jf, nodePath.join(o.journalDir, name));
    else if (!r.ok) return { kept: 'the seal would not set it aside: ' + r.why };
    nodeFs.writeFileSync(jf, evLine + '\n' + ackLine + '\n');
    S = stationM.makeStation({ id: 'hub-services', persist: fileStore(o.journalDir), now: o.now }); syncM.attach(S, hub);
    return { asideTo: name, facts: mine.length, bytes: size };
  }
  const automation = automationFor(hub, record, o.sendText || function () { return Promise.resolve({ ok: false, off: true, refused: 'no sender' }); }, { on: envv.DCPOS_V2_AUTOMATION === 'on', recordWhole: recordWhole, now: o.now, flushOwed: flushOwed, onFault: o.onFault, retryText: o.retryText, retryKept: o.retryKept, stationTrust: o.stationTrust  , textsOn: o.textsOn, work: o.work  ,
    dataDir: dataDir, recordBatch: recordBatch, archiveDays: Number(envv.DCPOS_V2_ARCHIVE_DAYS) || 400 });
  return { route: route, on: on, kit: k, automation: automation, record: record, held: held, recordKept: recordKept, observe: observe, reoffer: reoffer, recordBatch: recordBatch, recordWhole: recordWhole, flushOwed: flushOwed, rotateJournal: rotateJournal, station: function () { return S; }, trackHits: function () { return Object.keys(trackHits).length; }, trackGuard: function () { return trackGuard.size(); }, reads: { track: trackNow, books: booksNow }   };
}
module.exports = { kit: kit, servicesFor: servicesFor, pruned: pruned, fileStore: fileStore, trackDb: trackDb, booksDb: booksDb, automationFor: automationFor, routeConfirmBodyV1: routeConfirmBodyV1, STOP: STOP, START: START, readFacts: readFacts, JOURNAL_ASIDE: JOURNAL_ASIDE, trackWho: trackWho, trackNorm: trackNorm, trackGuardFor: trackGuardFor, TRACK: { minLetters: TRACK_MIN_LETTERS, phoneMisses: TRACK_PHONE_MISSES, ipAlert: TRACK_IP_ALERT, ipMax: TRACK_IP_MAX, hour: TRACK_HOUR, keep: TRACK_KEEP }, FORM: { dayCap: FORM_DAY_CAP, openDays: FORM_OPEN_DAYS, smsMax: SMS_BODY_MAX } };
