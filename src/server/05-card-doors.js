/* @card @money @refund — payments: refusals, the log of card work, and the routes to the card machine (src/server/05-card-doors.js) */
  /* @card @money @refund */
  function cardRefRefusal(action, j) {
    const ref = String(j.ref || '').trim(); if (!ref) return null;
    const parts = moneyNow().payments.filter(function (p) { return p.method === 'card' && p.cp && String(p.cp.retref || '') === ref; });
    if (!parts.length) return 'The hub holds no card payment with reference ' + ref.slice(0, 24) + ' — nothing was sent to the card. Ask the owner about it.';
    const live = parts.filter(function (p) { return !p.voided; });
    if (!live.length) return 'That card charge was already voided — nothing was sent to the card.';
    if (action === 'refund') { const left = live.reduce(function (s, p) { return s + p.cents - (p.refunded || 0); }, 0), amt = Math.round(Number(j.amount) || 0);
      if (amt > left) return 'A refund of $' + (amt / 100).toFixed(2) + ' is more than the $' + (left / 100).toFixed(2) + ' left on that card charge — nothing was sent to the card.'; }
    const p0 = live[0], st = (p0.cp && p0.cp.store != null) ? String(p0.cp.store) : (p0.store != null ? String(p0.store) : null);
    if (st != null) { j.store = st; if (j.context && typeof j.context === 'object') j.context.store = st; }
    return null;
  }
  /* @card @refund */
  function refOrdersOf(ref) {
    const r0 = String(ref || '').trim(), out = []; if (!r0) return out;
    const add = function (o) { if (typeof o === 'string' && o && out.indexOf(o) < 0) out.push(o); };
    moneyNow().payments.forEach(function (p) { if (p.method !== 'card' || !p.cp || String(p.cp.retref || '') !== r0 || p.voided) return;
      add(p.orderId); (p.rows || []).forEach(function (w) { add(w && w.orderId); }); Object.keys(p.alloc || {}).forEach(add); });
    return out;
  }
  /* @card @audit */
  function cardLogAfter(kind, j, ctx, req, res) {
    const prev = res.__cardFilter;
    res.__cardFilter = function (o) { const out = prev ? prev(o) : o;
      try { const r = (out && out.result) || { status: out && out.ok ? 'approved' : 'error', message: (out && out.error) || '' };
        cardKit().cardLog(kind, req.v2station || 'device', Object.assign({}, ctx, { store: j.store != null ? j.store : ctx.store }), r, { amount: j.amount != null ? j.amount : null, cid: ctx.cid, via: (kind === 'keyed' ? 'keyed charge' : 'ref ' + String(j.ref || '').slice(0, 24)) + (r.idempotentReplay ? ' · replay' : '') }); } catch (e) { stepFailed('the card log line of a ' + kind, e, true); }
      return out; };
  }
  /* @card @refund */
  function voidByKey(j, req, res) {
    const key = String(j.idem || '').trim().slice(0, 120); if (!key) return false;
    const K = cardKit(), g = K.idemCheck(key, { amount: 0, cid: '' });
    if (g.replay) { cardSend(res, 200, { ok: g.replay.status === 'approved', result: Object.assign({}, g.replay, { idempotentReplay: true }), error: g.replay.status !== 'approved' ? (g.replay.message || g.replay.status) : undefined }); return true; }
    if (g.refuse) { cardSend(res, 200, { ok: false, result: { status: 'error', message: g.refuse, idempotentRefusal: true }, error: g.refuse }); return true; }
    const prev = res.__cardFilter;
    res.__cardFilter = function (o) { const out = prev ? prev(o) : o; try { const r = out && out.result; if (r && (r.status === 'approved' || r.status === 'declined')) K.idemFinish(key, r); } catch (e) { stepFailed('keeping a void\'s answer for its retry', e, true); } return out; };
    return false;
  }
  /* @card @refund */
  function unheardIsUnknown(action, res) {
    const prev = res.__cardFilter;
    res.__cardFilter = function (o) { const out = prev ? prev(o) : o; const r = out && out.result;
      if (r && r.status === 'error' && !r.message && !r.respcode && !r.ref && !r.idempotentRefusal) { r.status = 'unknown'; r.message = 'No answer from CardPointe — the ' + action + ' may or may not have gone through. Check CardPointe before trying again.'; out.ok = false; out.error = r.message; }
      return out; };
  }
  /* @audit @log @hub */
  function doorLog(type, detail, x) {
    try {
      const p = { job: 'door', type: String(type || '').slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }, o = x || {};
      [['by', 80], ['ws', 64], ['custId', 64], ['sid', 64], ['tid', 40]].forEach(function (f) { const v = o[f[0]] == null ? '' : String(o[f[0]]).slice(0, f[1]); if (v) p[f[0]] = v; });
      if (Array.isArray(o.twin) && o.twin.length) p.twin = o.twin.slice(0, 4).map(function (s) { return String(s).slice(0, 60); });
      return services.record('audit.logged', 'door', p);
    } catch (e) { stepFailed('putting "' + String(type || '').slice(0, 60) + '" on the Activity log', e, false); return null; }
  }
  /* @audit @log @hub */
  function opLog(type, detail, j) { return doorLog(type, detail, { by: 'operator' + (j && j.by ? ': ' + String(j.by).slice(0, 60) : ''), ws: 'operator' }); }
  /* @card @money @audit */
  function settleLogged(res, j, ws) {
    const key = String(j.idem || '').trim().slice(0, 120), verdict = String(j.verdict || ''), by = j.by, prev = res.__cardFilter;
    res.__cardFilter = function (o) { const out = prev ? prev(o) : o;
      if (out && out.ok && !out.again) { let lk = {}; try { lk = cardKit().idemLook(key) || {}; } catch (e) { lk = {}; }
        doorLog('Card answer settled', (verdict === 'charged' ? 'CHARGED' : 'NOT charged') + ' · $' + ((Number(lk.cents) || 0) / 100).toFixed(2) + ' · at ' + (key.split('|')[0] || 'a card door') + (lk.orderid ? ' · CardPointe order ' + lk.orderid : '') + (out.alreadyBooked ? ' · already on the books' : ''), { by: by, ws: ws, custId: lk.cid || null }); }
      return out; };
  }
  /* @card @money @refund */
  function wholeCentsRefusal(action, j, res) {
    if (action !== 'charge' && action !== 'refund' && action !== 'void') return false;
    if (action === 'void' && j.amount == null) return false;
    const a = Number(j.amount); if (Number.isInteger(a) && a >= 1) return false;
    send(res, 200, { ok: false, result: { status: 'error', message: 'Invalid amount: a card amount is a whole number of cents, at least 1¢. Nothing was sent to the card.', refused: true }, error: 'Invalid amount: a card amount is a whole number of cents, at least 1¢. Nothing was sent to the card.' });
    return true;
  }
  /* @card @money @switch — a tablet's card action */
  function payRoute(action, j, req, res, d) {
    delete j.access;
    const look = action === 'held' && SHOP.CARDS === 'own';
    if (!cardsCfg.on && !look && !(cardsCfg.back && Object.prototype.hasOwnProperty.call(CARD_BACK, action))) { send(res, 200, { ok: false, off: true, error: SHOP.CARDS === 'own' && (action === 'refund' || action === 'void') ? 'This card was run on the reader, and the hub\'s line to that card company is off, so nothing was given back. The owner can turn that line on at the server (DCPOS_V2_CARDS=on), or give the money back another way.' : 'Card payments are switched off on the hub — nothing was charged. Ask the owner to turn them back on.' }); return; }
    if (work.closing() && CARD_WORK[action]) { send(res, 200, { ok: false, off: true, error: 'The hub is starting again, so nothing was sent to the card. Try again in half a minute.' }); return; }
    if ((j.provider || 'cardpointe') !== 'cardpointe') { send(res, 400, { ok: false, error: 'v2 takes cards through CardPointe only' }); return; }
    if (wholeCentsRefusal(action, j, res)) return;
    req.v2station = d.station || 'device';
    const grant = j.grant; delete j.grant;
    if (action === 'settle') {
      delete j.by; if (j.context && typeof j.context === 'object') delete j.context.by;
      const ds = doors.check('card-settle', grant, req.v2station, {});
      if (!ds.ok) { send(res, 200, { ok: false, result: { status: 'error', message: ds.refused, refused: true, pin: true }, error: ds.refused }); return; }
      j.by = String((ds.who && ds.who.name) || 'the owner').slice(0, 60);
      settleLogged(res, j, req.v2station);
    }
    if (action === 'cancel') doorLog('Card reader told to stop', 'store ' + String(j.store == null ? (j.context && j.context.store) || '—' : j.store).slice(0, 8) + ' · nothing was charged', { ws: req.v2station, twin: ['Card reader cancelled by leaving the screen', 'Reader freed'] });
    if (action === 'refund' || action === 'void') {
      const cx = (j.context && typeof j.context === 'object' && !Array.isArray(j.context)) ? j.context : {};
      const dc = doors.check(action, grant, req.v2station, { orderId: typeof cx.orderId === 'string' ? cx.orderId : null, cents: j.amount, refOrders: refOrdersOf(j.ref), key: String(j.idem || '').trim().slice(0, 120) });
      if (!dc.ok) { try { cardKit().cardLog(action, req.v2station, cx, { status: 'refused', message: dc.refused }, { amount: j.amount != null ? j.amount : null, cid: cx.cid, via: 'PIN door · ref ' + String(j.ref || '').slice(0, 16) }); } catch (e) {}
        send(res, 200, { ok: false, result: { status: 'error', message: dc.refused, refused: true, pin: true }, error: dc.refused }); return; }
      req.v2tablet = true;
    }
    payCore(action, j, req, res);
  }
  /* @card @money — THE HUB'S OWN CARD DOOR */
  function payInternal(action, body) {
    return new Promise(function (resolve) {
      if (!cardsCfg.on) { resolve({ ok: false, off: true, error: 'Card payments are switched off on the hub — nothing was charged.' }); return; }
      const res = { statusCode: 0, writeHead: function (c) { this.statusCode = c; }, setHeader: function () {}, end: function (b) { let a = null; try { a = JSON.parse(String(b || '')); } catch (e) { a = null; } resolve(a || { ok: false, error: 'no answer' }); }, on: function () {}, once: function () {} };
      const req = { headers: {}, on: function () {}, once: function () {}, socket: { remoteAddress: '127.0.0.1' }, v2station: 'the hub (billing day)' };
      try { payCore(String(action || ''), JSON.parse(JSON.stringify(body || {})), req, res); } catch (e) { resolve({ ok: false, error: String((e && e.message) || e) }); }
    });
  }
  /* @card @money — every card action from a tablet or the hub's own work */
  function payCore(action, j, req, res) {
    /* @card — A TABLET NEVER HOLDS A CARD TOKEN */
    const ctx = j.context = (j.context && typeof j.context === 'object' && !Array.isArray(j.context)) ? j.context : {};
    const named = [j.token, ctx.token].filter(function (t) { return t != null && t !== ''; });
    if (named.some(function (t) { return !cardsM.cardIdOf(t); })) { send(res, 400, { ok: false, error: 'A tablet never holds a card token — a saved card is charged by its card id. Nothing was sent to the card.' }); return; }
    const cardId = String(ctx.cardId || (named[0] ? cardsM.cardIdOf(named[0]) : '') || '');
    delete j.token; delete ctx.token;
    if (action === 'frame-save') { frameSave(j, ctx, req, res); return; }
    /* @card */
    if (action === 'status') { const envS = opts.env || process.env; send(res, 200, { ok: true, on: true, cardpointe: cardKit().cpConfigured(), site: envS.DCPOS_CARDPOINTE_SITE || null, env: String(envS.DCPOS_CARDPOINTE_ENV || 'uat').toLowerCase() }); return; }
    /* @card — a saved card is never "saved" again */
    if (cardId && action === 'save-card') { send(res, 400, { ok: false, error: 'That card is already on file — nothing was saved again.' }); return; }
    if (cardId) {
      const face = cardsFold().byId.get(cardId);
      if (face && face.removed) { vault.erase(cardId); send(res, 200, { ok: false, error: 'That card was removed from file — nothing was charged. Take the card another way.' }); return; }
      const vr = vault.get(cardId);
      if (!vr) { send(res, 200, { ok: false, error: 'That saved card is not in the hub\'s vault (removed, or never copied from the older system) — nothing was charged. Take the card another way.' }); return; }
      j.token = vr.token; ctx.cardId = cardId;
      if (face && face.expAt && face.exp) { ctx.exp = String(face.exp).replace(/\D/g, '').slice(0, 4); ctx.expiry = ctx.exp; }
      if (!ctx.exp && !ctx.expiry) { ctx.exp = vr.exp; ctx.expiry = vr.exp; }
      if (j.store == null && ctx.store == null && vr.store) ctx.store = vr.store;
    }
    if (action === 'refund' || action === 'void' || action === 'inquire') { const no = cardRefRefusal(action, j); if (no) { if (action !== 'inquire') cardKit().cardLog(action, req.v2station || 'device', ctx, { status: 'refused', message: no }, { amount: j.amount != null ? j.amount : null, cid: ctx.cid, via: 'ref ' + String(j.ref || '').slice(0, 24) }); send(res, 200, { ok: false, result: { status: 'error', message: no, refused: true }, error: no }); return; } }   /* @card */
    if (req.v2tablet && (action === 'refund' || action === 'void')) {
      const ref0 = String(j.ref || '').trim(), back = action === 'refund' ? Math.round(Number(j.amount) || 0) : moneyNow().payments.filter(function (p) { return p.method === 'card' && p.cp && String(p.cp.retref || '') === ref0 && !p.voided; }).reduce(function (s, p) { return s + p.cents - (p.refunded || 0); }, 0);
      doors.noteRefund(req.v2station, back, String(j.idem || '').trim() || (action + '|' + ref0 + '|' + back));
    }
    if (action === 'void' || action === 'refund') unheardIsUnknown(action, res);   /* @card */
    if (action === 'void' && voidByKey(j, req, res)) return;   /* @card */
    if (action === 'refund' || (action === 'charge' && ctx.entry === 'keyed')) cardLogAfter(action === 'refund' ? 'refund' : 'keyed', j, ctx, req, res);   /* @card */
    if (action === 'save-card' || (action === 'verify' && j.present && !cardId)) res.__cardFilter = vaultIn(ctx);
    if (CARD_WORK[action]) { const back = action === 'refund' || action === 'void'; work.untilAnswered(back ? 'refund' : 'card', res, back ? ((action === 'void' ? 'a void' : '$' + (Math.round(Number(j.amount) || 0) / 100).toFixed(2)) + (ctx.orderId ? ' on ticket ' + String(ctx.orderId).slice(0, 40) : '')) : '', back); }
    cardKit().payAction(action, j, req, res);
  }
  /* @sms @switch @hub — the hub's own texts */
  function smsInternal(to, body, kind, custId, orderIds) { if (!sms.on) return Promise.resolve({ ok: false, off: true, refused: SMS_OFF }); if (!(sms.sid && sms.token && sms.from)) return Promise.resolve({ ok: false, error: 'Twilio is not set up on the hub' });
    const t10 = String(to || '').replace(/[^0-9]/g, '').slice(-10), b = String(body || '').slice(0, 1000); if (t10.length !== 10 || !b) return Promise.resolve({ ok: false, error: 'a text needs a 10-digit number and words' });
    const keep = !!HOURS_KINDS[kind] && !!custId;
    return gatedOut(t10, b, keep ? kind : 'auto', keep ? String(custId).slice(0, 64) : null, keep ? orderIds : null); }
  const armed = {}, timedJobs = {};
  /* @hub @watchdog */
  function timed(name, fn, periodMs) {
    if (!Object.prototype.hasOwnProperty.call(TIMERS, name)) throw new Error('the timer "' + name + '" is not in the hub\'s registry (TIMERS, hub/server.js) — add it there so the heartbeat watches it');
    const def = TIMERS[name], period = Number(periodMs) || def.every || 60000, quiet = period < 60000; armed[name] = { every: period };
    const failed = function (e) { if (!def.self) beat(name, { error: OBS.scrub(e) }, quiet); console.log('  ⚠ the hub\'s timer for ' + (def.what || name) + ' stopped: ' + OBS.scrub(e)); stepFailed('the timer for ' + (def.what || name), e, !!def.money); };
    const job = function () {
      let r; try { r = fn(); } catch (e) { failed(e); return; }
      if (r && typeof r.then === 'function') { r.then(function () { if (!def.self) beat(name, 'ran', quiet); }, failed); return; }
      if (!def.self) beat(name, 'ran', quiet);
    };
    timedJobs[name] = job; return job;
  }
  const services = require('./services').servicesFor(hub, { work: work, textsOn: function () { return !!sms.on || !(opts.env || process.env).DCPOS_V2_SMS_STOPPED; }  , env: opts.env || process.env, dataDir: opts.dataDir || process.env.DCPOS_V2_DATA || (opts.db ? path.dirname(opts.db) : null), send: send, now: opts.now, sendText: smsInternal, retryText: function (w) { return smsRetry(w); }  , retryKept: function (w) { return smsKept(w); }  , stationTrust: function (st, at) { return hub.stationTrust(st, at); }, notify: hubNotify  ,
    onFault: function (where, e) { stepFailed(where, e, false); },
    journalDir: opts.dataDir ? path.join(opts.dataDir, 'hub-services') : (opts.db ? opts.db + '.services' : null) });
  const autoTimer = (services.automation.on || services.automation.shop()) && !opts.noTimer ? every(timed('automation', function () { return services.automation.tick(); }), TIMERS.automation.every, 0) : null;
  const PHOTO_DIR = opts.photoDir || path.join(opts.dataDir || process.env.DCPOS_V2_DATA || (opts.db ? path.dirname(opts.db) : require('os').tmpdir()), 'photos');
  const V1_PHOTO_DIR = opts.v1PhotoDir !== undefined ? opts.v1PhotoDir : (process.env.DCPOS_V2_V1_PHOTOS || '');
  const BOARD_DIR = path.join(path.dirname(PHOTO_DIR), 'files'), BOARD_FILE_MAX = 5 * 1024 * 1024, supportA = require('../aggregates/support');
  const SHELF_DIR = path.join(path.dirname(PHOTO_DIR), 'shelf'), shelfA = require('../aggregates/shelf');
  const uploads = require('./uploadcap').capsFor({ disk: function () { return (opts.diskNow || diskNow)(); }, now: opts.now, tell: tellOnce, limits: opts.uploadLimits });
  let boardSwept = 0; const BOARD_SWEEP_MS = opts.boardSweepMs != null ? Number(opts.boardSweepMs) : 10 * 60 * 1000;
