/* @card @money @customer — the card machine on the counter: connect, lease, charge (src/cardpointe/01-machine.js) */
'use strict';
function kit(env) {
  var fs = env.fs, path = env.path, http = env.http, https = env.https, DATADIR = env.dataDir, send = env.send, deviceOf = env.deviceOf;
const CP = {
  site: process.env.DCPOS_CARDPOINTE_SITE || '',
  mid:  process.env.DCPOS_CARDPOINTE_MID  || '',
  user: process.env.DCPOS_CARDPOINTE_USER || '',
  pass: process.env.DCPOS_CARDPOINTE_PASS || '',
  env:  (process.env.DCPOS_CARDPOINTE_ENV || 'uat').toLowerCase()
};
/* @card @settings */
function cpConfigured(){ return !!(CP.site && CP.mid && CP.user && CP.pass); }
const CPT = {
  host:    process.env.DCPOS_CPTERM_HOST    || 'bolt-uat.cardpointe.com',
  hsn:     process.env.DCPOS_CPTERM_HSN     || '',
  mid:     process.env.DCPOS_CPTERM_MID     || '',
  authkey: process.env.DCPOS_CPTERM_AUTHKEY || ''
};
/* @card @store — a store's own gateway credentials, each falling back to the shop-wide value when the store sets none */
function cpForStore(store){ store = String(store||''); return {
  site: process.env['DCPOS_CARDPOINTE_SITE_'+store] || CP.site,
  mid:  process.env['DCPOS_CARDPOINTE_MID_'+store]  || CP.mid,
  user: process.env['DCPOS_CARDPOINTE_USER_'+store] || CP.user,
  pass: process.env['DCPOS_CARDPOINTE_PASS_'+store] || CP.pass,
  env:  (process.env['DCPOS_CARDPOINTE_ENV_'+store] || CP.env) }; }
/* @card — the gateway host for one store's credentials */
function cpHostOf(cp){ if (process.env.DCPOS_CARDPOINTE_HOST) return process.env.DCPOS_CARDPOINTE_HOST; return cp.env === 'prod' ? (cp.site + '.cardconnect.com') : (cp.site + '-uat.cardconnect.com'); }
/* @card — the gateway's Basic login header for one store's credentials */
function cpAuthHeaderOf(cp){ return 'Basic ' + Buffer.from(cp.user + ':' + cp.pass).toString('base64'); }
/* @card @store — a store's own terminal */
function cptForStore(store){ store = String(store||''); return {
  host:    process.env['DCPOS_CPTERM_HOST_'+store]    || CPT.host,
  hsn:     process.env['DCPOS_CPTERM_HSN_'+store]     || CPT.hsn,
  mid:     process.env['DCPOS_CPTERM_MID_'+store]     || CPT.mid,
  authkey: process.env['DCPOS_CPTERM_AUTHKEY_'+store] || CPT.authkey }; }
/* @card @store — whether this store's terminal is fully set, so a card-present charge can be sent to it */
function cptConfiguredFor(store){ const t = cptForStore(store); return !!(t.host && t.hsn && t.mid && t.authkey); }
let _cptSess = {};
const CUT1103 = 'the answer was cut off';
/* @card — one call to a card terminal that always resolves */
function cptReq(term, method, reqPath, headers, bodyObj, timeoutMs){
  return new Promise(function(resolve){
    const data = bodyObj ? JSON.stringify(bodyObj) : null;
    const _local = /^127\.0\.0\.1:(\d+)$/.exec(String(term.host||''));
    const _mod = _local ? http : https;
    const opts = { method, host: _local ? '127.0.0.1' : term.host, port: _local ? Number(_local[1]) : undefined, path: reqPath, headers: Object.assign({ 'content-type':'application/json', 'authorization': term.authkey }, headers||{}) };
    if (data) opts.headers['Content-Length'] = Buffer.byteLength(data);
    const rq = _mod.request(opts, (resp) => { let buf=''; resp.on('data', d => buf += d); resp.on('end', () => { let j=null; try { j = JSON.parse(buf); } catch(e){} resolve({ status: resp.statusCode, json: j, raw: buf, headers: resp.headers }); }); const cut = () => resolve({ status:0, error: CUT1103 }); resp.on('error', cut); resp.on('close', cut); });
    rq.on('error', (e) => resolve({ status:0, error: e.message }));
    rq.setTimeout(timeoutMs || 120000, () => { rq.destroy(); resolve({ status:0, error:'terminal timed out (no card / not tapped)' }); });
    if (data) rq.write(data); rq.end();
  });
}
/* @card — this store's terminal session key, reused until five seconds before it expires */
function cptConnect(store, force){
  const term = cptForStore(store); const now = Date.now(); const key0 = String(store||''); const cache = _cptSess[key0] || { key:'', exp:0 };
  if (!force && cache.key && cache.exp > now + 5000) return Promise.resolve(cache.key);
  return cptReq(term, 'POST', '/api/v2/connect', {}, { hsn: term.hsn, merchantId: term.mid, force: true }).then(function(r){
    const raw = r.headers && (r.headers['x-cardconnect-sessionkey'] || '');
    if (raw) { const key = String(raw).split(';')[0].trim(); const em = /expires=([^;]+)/.exec(raw); _cptSess[key0] = { key, exp: em ? Date.parse(em[1]) : (now + 540000) }; return key; }
    return '';
  });
}
/* @card @money — reads a card on the store's terminal and charges it with a unique order id, so an unclear answer can be looked up */
function cptAuthCard(amountCents, ctx){
  ctx = ctx || {}; const store = ctx.store; const term = cptForStore(store);
  return cptConnect(store, false).then(function(sk){
    if (!sk) return { status:'error', message:'Could not open a session with the terminal — is it connected?' };
    const body = { merchantId: term.mid, hsn: term.hsn, amount: Math.round(Number(amountCents)||0), capture: true, includeExpirationDate: true };
    if (ctx.cpOrderId) body.orderId = ctx.cpOrderId;
    ctx.authSent = true;
    const ask = function(){ return cptReq(term, 'POST', '/api/v4/authCard', { 'x-cardconnect-sessionkey': sk }, body, CPT_AUTH_TIMEOUT_MS); };
    return ask().then(function onAnswer(r){
      if (r.status === 0) { const e0 = { status:'error', message: r.error || 'terminal timed out (no card tapped)' };
        cardLog('terminal', ctx.dev || '', ctx, e0, { amount: amountCents, via:'no answer' }); return e0; }
      const j = r.json || {};
      if (j.respstat) { const norm = cpNormalize(j); if (!norm.last4 && j.token) norm.last4 = String(j.token).slice(-4);
        cardLog('terminal', ctx.dev || '', ctx, norm, { amount: amountCents, via:'read' }); return norm; }
      if (j.errorMessage && body.orderId && /orderid/i.test(String(j.errorMessage))) {
        console.log('  ⚠ the terminal REFUSED orderId (' + String(j.errorMessage).slice(0, 80) + ') — charging without it; an unclear answer on this read cannot be looked up');
        cardLog('terminal', ctx.dev || '', ctx, { status: 'error', message: 'orderId refused: ' + j.errorMessage }, { amount: amountCents, via: 'orderId refused' });
        delete body.orderId; ctx.orderIdRefused = true; return ask().then(onAnswer); }
      if (j.errorMessage) { const e1 = { status:'error', message: j.errorMessage, readerSaid: true };
        cardLog('terminal', ctx.dev || '', ctx, e1, { amount: amountCents, via:'reader refused' }); return e1; }
      if (j.token) return cpAuthCapture(j.token, amountCents, { ecomind:'R', expiry:j.expiry, store: store, orderid: ctx.cpOrderId });
      return { status:'error', message: ('terminal HTTP ' + r.status) };
    });
  });
}
/* @card @customer — a $0 read on the terminal that saves a card on file */
function cptTokenizeCard(store){
  const term = cptForStore(store);
  return cptConnect(store, false).then(function(sk){
    if (!sk) return { status:'error', message:'Could not open a session with the terminal — is it connected?' };
    const body = { merchantId: term.mid, hsn: term.hsn, amount: 0, capture: false, includeExpirationDate: true };
    return cptReq(term, 'POST', '/api/v4/authCard', { 'x-cardconnect-sessionkey': sk }, body, CPT_AUTH_TIMEOUT_MS).then(function(r){
      if (r.status === 0) return { status:'error', message: r.error || 'terminal timed out (no card read)' };
      const j = r.json || {};
      const tok = j.token || j.account || '';
      if (tok) {
        const norm = j.respstat ? cpNormalize(j) : {};
        return { status:'approved', token: tok, last4: (norm.last4 || cpLast4(tok)), brand: (norm.brand || 'Card'), exp: (j.expiry || norm.exp || '') };
      }
      if (j.errorMessage) return { status:'error', message: j.errorMessage };
      return { status:'error', message: ('terminal HTTP ' + r.status) };
    });
  });
}
/* @card — a card number keyed on the terminal's own keypad */
function cptReadManual(store){
  const term = cptForStore(store);
  return cptConnect(store, false).then(function(sk){
    if (!sk) return { status:'error', message:'Could not open a session with the terminal — is it connected?' };
    const body = { merchantId: term.mid, hsn: term.hsn, includeExpirationDate: true, beep: true };
    return cptReq(term, 'POST', '/api/v2/readManual', { 'x-cardconnect-sessionkey': sk }, body).then(function(r){
      if (r.status === 0) return { status:'error', message: r.error || 'terminal timed out (no card keyed)' };
      const j = r.json || {};
      const tok = j.token || j.account || '';
      if (tok) return { status:'approved', token: tok, last4: cpLast4(tok), brand: 'Card', exp: (j.expiry || '') };
      if (j.errorMessage) return { status:'error', message: j.errorMessage };
      if (j.resptext)     return { status:'error', message: j.resptext };
      return { status:'error', message: 'No card was keyed (cancelled on the terminal)' };
    });
  });
}
/* @card — stops the store's terminal waiting for a tap */
function cptCancel(store){
  const term = cptForStore(store);
  return cptConnect(store, false).then(function(sk){
    if (!sk) return { ok:false, message:'no terminal session' };
    return cptReq(term, 'POST', '/api/v2/cancel', { 'x-cardconnect-sessionkey': sk }, { merchantId: term.mid, hsn: term.hsn })
      .then(function(r){ return { ok: (r.status >= 200 && r.status < 300), status: r.status, json: r.json || null }; });
  });
}

let _cptInflight = {};
/* @card @money — the terminal is armed only while the charge window's own connection lives */
function cptLease(req, res, store, dev, ctx){
  const me = { dev: dev || '', at: Date.now(), gone: false, done: false, over: res.__workEnd || null };
  if (ctx) { me.cid = String(ctx.cid || ''); me.orders = ctxOrders(ctx); }
  _cptInflight[String(store||'')] = me;
  try { req.socket.setKeepAlive(true, 5000); } catch (e) {}
  res.on('close', function(){
    if (res.writableFinished) return;
    me.gone = true;
    if (!me.done) {
      console.log('  💳🛑 the charge window died mid-read (' + me.dev + ', store ' + (store || 'default') + ') — freeing the terminal');
      cptCancel(store).then(function(r){ console.log('  💳🛑 terminal cancel → ' + (r && r.ok ? 'freed' : ('could not confirm (' + JSON.stringify(r || {}).slice(0, 80) + ')'))); });
    }
  });
  return me;
}
/* @card — the read is over */
function cptLeaseSettle(store, me){ me.done = true; if (me.gone && me.over) me.over();     if (_cptInflight[String(store||'')] === me) delete _cptInflight[String(store||'')]; }
/* @card @money — the orders a counter's card read is paying */
function ctxOrders(ctx){ const out = []; [ctx && ctx.orderId].concat(((ctx && ctx.parts) || []).map(function (p) { return p && p.orderId; })).forEach(function (id) { id = String(id || ''); if (id && out.indexOf(id) < 0) out.push(id); }); return out.slice(0, 50); }
/* @card @money */
function readerFor(cid, ids){ const want = (ids || []).map(String).filter(Boolean); let hit = null;
  Object.keys(_cptInflight).forEach(function (s) { const me = _cptInflight[s]; if (hit || !me || me.done || me.gone) return;
    if ((cid && me.cid && me.cid === String(cid)) || (me.orders || []).some(function (o) { return want.indexOf(o) >= 0; })) hit = { dev: me.dev, at: me.at, store: s }; });
  return hit; }
/* @card @money @customer */
function chargeOf1102(ctx, cents){
  const x = ctx || {}, key = String(x.idem || '').trim(), p = key.split('|'), door = key ? p[0] : 'term', cid = String(x.cid || ''), shop = [], ar = [], parts = Array.isArray(x.parts) ? x.parts : [];
  let whole = true, cut = false, arCents = 0;
  const add = function (id) { const s = String(id || ''); if (!s) return; const acct = s.indexOf('ar:') === 0, l = acct ? ar : shop, v = acct ? s.slice(3) : s; if (v && l.indexOf(v) < 0) l.push(v); };
  parts.forEach(function (q) { if (!q) return; if (q.fee) { arCents += Math.round(Number(q.cents) || 0); return; }     if (q.ar) { arCents += Math.round(Number(q.cents) || 0); add('ar:' + (q.orderId || 'other')); } else add(q.orderId); });
  if (Array.isArray(x.orderIds)) x.orderIds.slice(0, 300).forEach(add);
  else if (door === 'pickup' || door === 'delivery') { String((door === 'delivery' && p.length < 4 ? p[1] : p[2]) || '').split(',').forEach(add); whole = key.length < 120; cut = !whole; }
  else if (door === 'arcollect') { String(p[2] || '').split(',').forEach(function (id) { if (id) add('ar:' + id); }); whole = key.length < 120; cut = !whole; }
  else if (door === 'collect') whole = false;
  add(x.orderId);
  return { door: door, cids: cid ? [cid].concat(acctOthers1053(cid).map(function (o) { return String(o.id); })) : [], shop: shop, ar: ar, whole: whole, cut: cut, arCents: arCents || (typeof x.arCents === 'number' ? Math.round(x.arCents) : 0),
    gross: Math.round(Number(cents) || 0), cents: !parts.length && typeof x.arCents === 'number' ? Math.round(Number(cents) || 0) - Math.round(x.arCents) : ar.length && !parts.length ? null : Math.round(Number(cents) || 0) - arCents };
}
/* @card @money @customer */
function linkGate1102(ctx, cents, dev){
  if (typeof env.linkAtCounter !== 'function' || !ctx) return null;
  let a = null; try { const q = chargeOf1102(ctx, cents); if (q.door === 'monthly') return null; q.dev = String(dev || ''); a = env.linkAtCounter(q); } catch (e) { console.log('  ⚠ the pay links could not be asked about a counter card (' + ((e && e.message) || e) + ')'); if (typeof env.onFault === 'function') env.onFault('asking the pay links before a counter card charge (the card was run without it)', e); return null; }
  if (!a) return null;
  const l = a.paying || a.paid, no = { status: 'error', cardHeld: true, notSent: true }; if (l && l.prepay) no.linkPrepay = true;
  if (!l) { if (a.off) ctx.linkOff = a.off; return null; }
  const amt = '$' + ((l.cents || 0) / 100).toFixed(2), what = l.prepay ? 'these tickets' : 'this account';
  console.log('  🔗 refused a counter card — the customer\'s pay link ' + (a.paying ? 'is paying' : 'just paid') + ' ' + what);
  if (l.billed) return Object.assign(no, { linkPaid: true, message: 'Do NOT charge this balance: ' + '$' + (l.billed / 100).toFixed(2) + ' of it was already paid on the customer\'s pay link — the ticket was also put on the account by a screen that had not caught up. The owner takes it off the balance first (💳 Credit account, Type: Adjustment; it is on Admin\'s alert list).' });
  if (a.paying && l.lost) return Object.assign(no, { linkPaying: true, heldState: 'unknown', heldKey: 'paylink|' + l.k, orderid: idemLook('paylink|' + l.k).orderid || '', message: 'The customer paid ' + what + ' on their pay link (' + amt + ') and CardPointe has not confirmed it yet — their card may have been charged. Do NOT charge the card again: the hub is checking. Look again in a few minutes (Admin → Devices → 💳 Card answers being checked).' });
  if (a.paying) return Object.assign(no, { linkPaying: true, heldState: 'inflight', message: 'The customer is paying ' + what + ' on their pay link right now (' + amt + '). Do NOT charge the card again — wait a minute, then look again.' });
  if (l.old) return Object.assign(no, { linkPaid: true, message: 'These tickets were already paid on the customer\'s pay link (' + (l.brand || 'card') + (l.last4 ? ' ending ' + l.last4 : '') + ', ' + amt + ' on ' + new Date(l.at).toLocaleDateString('en-US', { timeZone: SHOP.TIMEZONE, month: 'numeric', day: 'numeric', year: '2-digit' }).replace(/\//g, '-') + '). Do NOT charge the card again — close this and look again.' });
  return Object.assign(no, { linkPaid: true, message: (l.prepay ? 'These tickets were' : 'This account was') + ' just paid by the customer\'s pay link (' + (l.brand || 'card') + (l.last4 ? ' ending ' + l.last4 : '') + ', ' + amt + (l.at ? ' at ' + new Date(l.at).toLocaleTimeString('en-US', { timeZone: SHOP.TIMEZONE, hour: 'numeric', minute: '2-digit' }) : '') + '). Do NOT charge the card again — close this and look again.' });
}
/* @card @money */
function offWith1102(ctx, o){ if (ctx && ctx.linkOff) o.linkOff = ctx.linkOff; if (ctx && ctx.linkHold && o.result && o.result.cardHeld) o.result = Object.assign({}, o.result, { linkPrepay: true }, ctx.linkHold === 'paid' ? { linkPaid: true } : {}); return o; }
/* @card @money */
function holdOf1102(ctx, held, cents){ try { const k = String((held && held.heldKey) || ''), q = chargeOf1102(ctx, cents); if (q.door === 'monthly') return; if (k.indexOf('paylink|') === 0 && typeof env.linkNames === 'function' && env.linkNames(k.slice(8), q)) { ctx.linkHold = true; return; }
  q.look = true; const a = typeof env.linkAtCounter === 'function' ? env.linkAtCounter(q) || {} : {}; if (a.paid && a.paid.prepay && !a.paid.billed) ctx.linkHold = 'paid'; else if (a.paying && a.paying.prepay) ctx.linkHold = true; } catch (e) { if (typeof env.onFault === 'function') env.onFault('asking whose tickets a held pay link names', e); } }
/* @card — the live charge window holding this store's terminal, so a second arm is refused by name */
function cptLeaseBusy(store){ const inf = _cptInflight[String(store||'')]; return (inf && !inf.done && !inf.gone) ? inf : null; }
/* @card @hub — one JSON call over HTTPS that always resolves */
function httpsJson(method, host, reqPath, headers, bodyObj, timeoutMs){
  return new Promise((resolve) => {
    const data = bodyObj ? JSON.stringify(bodyObj) : null;
    const _local = /^127\.0\.0\.1:(\d+)$/.exec(String(host||''));
    const opts = { method, host: _local ? '127.0.0.1' : host, port: _local ? Number(_local[1]) : undefined, path: reqPath, headers: Object.assign({ 'Content-Type':'application/json', 'Accept':'application/json' }, headers || {}) };
    if (data) opts.headers['Content-Length'] = Buffer.byteLength(data);
    const rq = (_local ? http : https).request(opts, (resp) => { let buf=''; resp.on('data', d => buf += d); resp.on('end', () => { let j=null; try { j = JSON.parse(buf); } catch(e){} resolve({ status: resp.statusCode, json: j, raw: buf }); }); const cut = () => resolve({ status:0, json:null, error: CUT1103 }); resp.on('error', cut); resp.on('close', cut); });
    rq.on('error', (e) => resolve({ status:0, json:null, error: e.message }));
    rq.setTimeout(timeoutMs || 20000, () => { rq.destroy(); resolve({ status:0, json:null, error:'timeout' }); });
    if (data) rq.write(data);
    rq.end();
  });
}
/* @card — the gateway's Basic login header from the shop-wide credentials */
function cpAuthHeader(){ return 'Basic ' + Buffer.from(CP.user + ':' + CP.pass).toString('base64'); }
/* @card @money — cents as the gateway's dollars string */
function cpAmount(cents){ return (Math.round(Number(cents)||0) / 100).toFixed(2); }
/* @card — the last four digits of a masked number or a token, for a screen or a receipt */
function cpLast4(masked){ return String(masked || '').replace(/\D/g,'').slice(-4); }
const CARDLOGFILE = path.join(DATADIR, 'card-events.jsonl');
/* @card @log — every card attempt appended to the hub's card-events file with its outcome in the processor's words */
function cardLog(action, dev, ctx, result, extra){
  try {
    const r = result || {};
    const last4 = String(r.last4 || (ctx && ctx.last4) || '').replace(/\D/g, '').slice(-4);
    const e = { ts: Date.now(), action: String(action || '').slice(0, 24), dev: String(dev || '').slice(0, 60),
      store: (ctx && ctx.store != null ? ctx.store : ''),
      amount: (extra && extra.amount != null) ? (Math.round(Number(extra.amount) || 0) / 100) : null,
      status: String(r.status || (r.ok === false ? 'error' : '') || '').slice(0, 16),
      message: String(r.message || r.error || '').slice(0, 200),
      brand: String(r.brand || '').slice(0, 20), last4: last4,
      ref: String(r.ref || r.retref || '').slice(0, 24),
      via: (extra && extra.via) ? String(extra.via).slice(0, 32) : '' };
    { const oid = (extra && extra.orderid) || r.orderid || (ctx && ctx.cpOrderId); if (oid) e.orderid = String(oid).slice(0, 24); }
    if (r.approvedAmt != null) e.got = String(r.approvedAmt).slice(0, 16);
    if (r.respcode) e.respcode = String(r.respcode).slice(0, 8);
    if (extra && extra.cid) e.cid = String(extra.cid).slice(0, 40);
    fs.appendFileSync(CARDLOGFILE, JSON.stringify(e) + '\n');
    if (e.status !== 'approved') {
      console.log('  💳 ' + e.action + ' ' + (e.status || '?') + '  ' + (e.brand || '') + (e.last4 ? ' ····' + e.last4 : '') +
        (e.amount != null ? '  $' + e.amount.toFixed(2) : '') + '  ' + (e.dev || '?') + '  ' + (e.message || ''));
    }
  } catch (err) {   try { if (env.onFault) env.onFault('the card log (card-events.jsonl) could not keep a card attempt', err); } catch (_) {} }
}
/* @card @log */
function cardLogRead(opts){
  opts = opts || {};
  const rows = [];
  const limit = Math.min(1000, Math.max(1, +opts.limit || 200));
  const since = +opts.since || 0;
  const wStat = String(opts.status || '').toLowerCase(), wLast4 = String(opts.last4 || '').replace(/\D/g, '');
  const wBrand = String(opts.brand || '').toLowerCase(), wDev = String(opts.dev || '').toLowerCase();
  try {
    if (!fs.existsSync(CARDLOGFILE)) return { rows: [], exists: false };
    const lines = fs.readFileSync(CARDLOGFILE, 'utf8').split('\n');
    for (let i = lines.length - 1; i >= 0; i--) {
      const l = lines[i]; if (!l) continue;
      let r = null; try { r = JSON.parse(l); } catch (e) { continue; }
      if (since && (r.ts || 0) < since) break;
      if (wStat && String(r.status || '').toLowerCase() !== wStat) continue;
      if (wLast4 && String(r.last4 || '') !== wLast4) continue;
      if (wBrand && String(r.brand || '').toLowerCase().indexOf(wBrand) < 0) continue;
      if (wDev && String(r.dev || '').toLowerCase().indexOf(wDev) < 0) continue;
      rows.push(r);
      if (rows.length >= limit) return { rows: rows, exists: true, truncated: true };
    }
  } catch (e) { return { rows: rows, exists: true, error: e.message }; }
  return { rows: rows, exists: true, truncated: false };
}
/* @card — a card's brand from what the processor says or the card's own BIN range, never from the token */
function cpBrandOf(j){
  try {
    const bi = j && j.binInfo;
    if (bi) {
      const named = String(bi.brand || bi.cardtype || bi.network || '').trim();
      if (named) return named.replace(/\b\w/g, c => c.toUpperCase());
    }
    let bin = String((bi && (bi.bin || bi.binlo)) || '').replace(/\D/g, '');
    if (!bin && j && j.account && /^\d{6}/.test(String(j.account))) bin = String(j.account).replace(/\D/g, '');
    if (bin) {
      const d1 = bin[0], d2 = bin.slice(0, 2), d4 = bin.slice(0, 4);
      if (d1 === '4') return 'Visa';
      if (['51','52','53','54','55'].indexOf(d2) >= 0) return 'Mastercard';
      if (+d4 >= 2221 && +d4 <= 2720) return 'Mastercard';
      if (['34','37'].indexOf(d2) >= 0) return 'Amex';
      if (d4 === '6011' || d2 === '65' || (+bin.slice(0,3) >= 644 && +bin.slice(0,3) <= 649)) return 'Discover';
      if (['36','38','39'].indexOf(d2) >= 0) return 'Diners';
      if (d2 === '35') return 'JCB';
    }
  } catch (e) {}
  return 'Card';
}
/* @card @money @audit — one charge once: the same request again gives the same answer (src/cardpointe/02-one-charge.js) */
/* @card — the gateway's answer in the counter's words */
function cpNormalize(j){
  if (!j) return { status:'error', message:'No/blank response from CardPointe' };
  const stat = j.respstat;
  const _txt = String(j.resptext || j.respmsg || '');
  const _ourFault = /invalid (value for )?param|invalid param|missing param|invalid field|malformed|not a valid (field|param)/i.test(_txt);
  return {
    status: stat === 'A' ? 'approved' : ((stat === 'C' && !_ourFault) ? 'declined' : 'error'),
    requestRejected: _ourFault || undefined,
    ref:   j.retref || '',
    auth:  j.authcode || '',
    last4: cpLast4(j.account),
    brand: cpBrandOf(j),
    bin:   (j.binInfo && (j.binInfo.bin || j.binInfo.binlo)) || '',
    token: j.token || j.account || '',
    respcode: j.respcode || '',
    approvedAmt: (stat === 'A' && j.amount != null) ? String(j.amount).slice(0, 16) : undefined,
    message: (j.resptext || (j.respcode ? ('code ' + j.respcode) : '')) +
      ((stat === 'C' && !_ourFault && j.declineCategoryText) ? (' — bank says: ' + j.declineCategoryText) : '')
  };
}
const IDEMFILE = path.join(DATADIR, 'idempotency.jsonl');
const IDEM_INFLIGHT_MS = 120000;
const BOOKED_GRACE_MS = 10 * 60 * 1000;
let IDEM = null;
/* @card @money — the charge-intent keys, read once from the hub's idempotency file */
function idemLoad(){
  if (IDEM) return IDEM;
  IDEM = Object.create(null);
  try {
    const txt = fs.readFileSync(IDEMFILE, 'utf8');
    for (const ln of txt.split('\n')) {
      const t = ln.trim(); if (!t) continue;
      try { const o = JSON.parse(t); if (o && o.key) IDEM[o.key] = o; } catch (e) {}
    }
  } catch (e) {}
  return IDEM;
}
/* @card @storage */
function idemNoTokens(x, d){
  if (x == null || typeof x !== 'object' || (d || 0) > 6) return x;
  if (Array.isArray(x)) return x.map(function (y) { return idemNoTokens(y, (d || 0) + 1); });
  const o = {}; Object.keys(x).forEach(function (k) { if (/^(token|account|cvv2?)$/i.test(k)) return; o[k] = idemNoTokens(x[k], (d || 0) + 1); }); return o;
}
/* @card @money — records a charge-intent key before the work */
function idemWrite(rec){
  rec = idemNoTokens(rec);
  idemLoad()[rec.key] = rec; RETIRED.delete(rec.key);
  try { fs.appendFileSync(IDEMFILE, JSON.stringify(rec) + '\n'); } catch (e) {
    console.log('  \u26a0 idempotency record could not be written: ' + e.message);
    throw e;
  }
}
/* @card @money — one intent, one charge */
function idemCheck(key, meta){
  const cur = idemLoad()[key];
  if (cur && cur.state === 'finished') {
    if (cur.result && cur.result.status === 'declined') {
      console.log('  🔑 ' + key.slice(0, 60) + ' finished as a DECLINE — retry goes to the bank fresh, nothing was ever charged');
      idemWrite(idemStarted(key, meta));
      return { go: true };
    }
    return { replay: cur.result };
  }
  if (cur && cur.state === 'started' && !cur.orderid && /^(refund|reverse|void)\|/.test(key)) {
    const what = key.indexOf('void|') === 0 ? 'void' : 'refund', age = Date.now() - (+cur.ts || 0), mins = Math.max(1, Math.round(age / 60000));
    if (age < IDEM_INFLIGHT_MS) return { refuse: 'That exact ' + what + ' was sent less than two minutes ago and has no confirmed answer yet. Do NOT send it again — wait a moment, then look for it in CardPointe.', inflight: true, orderid: '' };
    return { refuse: 'This ' + what + ' was sent ' + mins + ' minute' + (mins > 1 ? 's' : '') + ' ago and CardPointe never confirmed it, so we do not know whether ' + (what === 'refund' ? 'the money went back' : 'the charge was cancelled') + '. Do NOT send it again — look for it in CardPointe first.', orderid: '' };
  }
  if (cur && cur.state === 'started') {
    const age = Date.now() - (+cur.ts || 0), mins = Math.max(1, Math.round(age / 60000)), oid = cur.orderid ? ' (CardPointe order ' + cur.orderid + ')' : '';
    if (INFLIGHT.has(key) || (!cur.orderid && age < IDEM_INFLIGHT_MS)) return { refuse: 'That exact charge is already going through right now. Wait for its answer rather than sending it again.', inflight: true, orderid: cur.orderid || '' };
    if (cur.unknown) return { refuse: 'CardPointe could not confirm whether this charge went through' + oid + '. Do NOT run the card again — look it up first; retrying blind is how a customer gets charged twice.', orderid: cur.orderid || '' };
    return { refuse: 'A charge with this same intent was started ' + mins + ' minute' + (mins > 1 ? 's' : '') + ' ago and never finished' + oid + ', so we do not know whether the card was charged. ' +
      'Do NOT run it again — look it up first (Admin → card events, or CardPointe); retrying blind is how a customer gets charged twice.', orderid: cur.orderid || '' };
  }
  idemWrite(idemStarted(key, meta));
  return { go: true };
}
/* @card @money */
function idemStarted(key, meta){
  const m = meta || {}, rec = { key: key, state: 'started', ts: Date.now(), amount: m.amount || 0, cid: m.cid || '' };
  if (m.orderid) rec.orderid = String(m.orderid).slice(0, 24); if (m.store != null && m.store !== '') rec.store = String(m.store).slice(0, 8);
  return rec;
}
/* @card @money — marks a charge intent finished with its answer, so a retry replays it and charges nothing */
function idemFinish(key, result, settled, booked){
  const cur = idemLoad()[key] || {}, rec = { key: key, state: 'finished', ts: Date.now(), result: result }, oid = cur.orderid || (result && result.orderid);
  if (cur.cid) rec.cid = cur.cid; if (cur.amount) rec.amount = cur.amount; if (oid) rec.orderid = String(oid).slice(0, 24); if (cur.store != null) rec.store = cur.store; if (settled) rec.settled = settled; if (cur.parts) rec.parts = cur.parts;
  if (booked) rec.booked = booked; else if (cur.booked && cur.state === 'finished' && result && result.status === 'approved') rec.booked = cur.booked;
  try { idemWrite(rec); } catch (e) {   try { if (env.onFault) env.onFault('keeping a card answer for its retry (idempotency.jsonl)', e); } catch (_) {} }
}
/* @card @money */
function shortMark1103(rec, result){ if (result && result.short) { rec.short = Math.round(Number(result.approvedCents) || 0); delete rec.maybeShort; } else if (result && result.maybeShort) rec.maybeShort = true; return rec; }
/* @card @money */
function idemUnknown(key, result){
  const cur = idemLoad()[key]; if (!cur || cur.state !== 'started') return;
  const rec = Object.assign({}, cur, { unknown: true, message: String((result && result.message) || '').slice(0, 200) }); shortMark1103(rec, result);
  if (!rec.orderid && result && result.orderid) rec.orderid = String(result.orderid).slice(0, 24);
  try { idemWrite(rec); } catch (e) { try { if (env.onFault) env.onFault('marking a card answer CardPointe could not confirm (idempotency.jsonl)', e); } catch (_) {} }
}
/* @card @money @audit */
function idemTermNote(orderid, cid, amountCents, store, result){
  if (!orderid || !cid || !result || result.status !== 'approved') return;
  const key = 'term|' + String(orderid).slice(0, 24), had = idemLoad()[key];
  try { const rec = { key: key, state: 'finished', ts: Date.now(), cid: String(cid).slice(0, 64), amount: Math.round(Number(amountCents) || 0), orderid: String(orderid).slice(0, 24), store: String(store == null ? '' : store).slice(0, 8), result: { status: 'approved', orderid: String(orderid).slice(0, 24), ref: String(result.ref || result.retref || '').slice(0, 40), last4: String(result.last4 || '').replace(/\D/g, '').slice(-4) } }; if (had && had.parts) rec.parts = had.parts; idemWrite(rec); }
  catch (e) { try { if (env.onFault) env.onFault('noting a reader approval for the card watch (idempotency.jsonl)', e); } catch (_) {} }
}
/* @card @money @audit */
function termStart1053(orderid, cid, amountCents, store, ctx){
  if (!orderid || !cid) return '';
  const key = 'term|' + String(orderid).slice(0, 24), c = ctx || {}, amt = Math.round(Number(amountCents) || 0);
  const parts = recoverParts(c.parts, amt) || (c.orderId ? recoverParts([{ orderId: String(c.orderId).slice(0, 64), cents: amt }], amt) : null);
  const rec = { key: key, state: 'started', ts: Date.now(), cid: String(cid).slice(0, 64), amount: amt, orderid: String(orderid).slice(0, 24), store: String(store == null ? '' : store).slice(0, 8) }; if (parts) rec.parts = parts;
  idemWrite(rec);
  INFLIGHT.add(key); return key;
}
/* @card @error */
function termNoRec1053(e){ return { status: 'error', notSent: true, message: 'The hub could not keep its record of this card sale (' + String((e && e.message) || e).slice(0, 80) + ') — nothing was sent to the card. Take cash or check, and tell the office.' }; }
/* @card @money @audit */
function termEnd1053(key, result, noLook){
  if (!key) return; INFLIGHT.delete(key);
  const r = result || { status: 'unknown', message: 'no answer from the terminal' };
  if (r.status === 'approved') return;
  const clear = r.status === 'declined' || r.requestRejected || r.notSent || r.safeRetry;
  if (noLook && !clear) { const cur = idemLoad()[key]; if (cur && cur.state === 'started') { try { idemWrite(shortMark1103(Object.assign({}, cur, { unknown: true, noLook: true, message: String(r.message || '').slice(0, 200) }), r)); } catch (e) { try { if (env.onFault) env.onFault('marking a card-reader answer that cannot be looked up (idempotency.jsonl)', e); } catch (_) {} } } return; }
  if (r.status === 'unknown') { idemUnknown(key, r); return; }
  idemFinish(key, Object.assign({}, r, { status: 'declined' }));
}
/* @card @money */
function bookedMark(key, result){
  if (!result || result.status !== 'approved') return {};
  const cur = (key && idemLoad()[key]) || {}, oid = cur.orderid || result.orderid || '';
  if (oid && typeof env.booked === 'function' && env.booked(oid)) return { alreadyBooked: true };
  if (cur.booked && Date.now() - Math.max(+cur.booked.at || 0, +cur.booked.seen || 0) < BOOKED_GRACE_MS) return { bookingNow: true };
  return {};
}
const INFLIGHT = new Set();
/* @card @money @audit */
function idemLook(key){
  const cur = key ? idemLoad()[key] : null;
  if (!cur) return { state: 'none' };
  const out = { orderid: cur.orderid || '', cid: cur.cid || '', cents: cur.amount || 0, at: cur.ts || 0 };
  if (cur.state === 'finished') { out.state = (cur.result && cur.result.status === 'approved') ? 'approved' : 'declined'; out.result = cur.result || null; if (cur.settled) out.settled = cur.settled;
    if (out.result && out.result.status === 'declined' && (out.result.safeRetry || out.result.notSent)) out.result = Object.assign({}, out.result, { status: 'error' });
    return out; }
  out.state = INFLIGHT.has(key) ? 'inflight' : cur.unknown ? 'unknown' : 'open'; if (cur.message) out.message = cur.message; return out;
}
/* @card @money @audit */
function idemOpenFor(cid, except, booked){
  const out = [], all = idemLoad(); if (!cid) return out;
  Object.keys(all).forEach(function (k) { const r = all[k]; if (!r || k === except || RETIRED.has(k) || String(r.cid || '') !== String(cid) || !r.orderid) return;
    if (r.state === 'started') { out.push({ key: k, state: INFLIGHT.has(k) ? 'inflight' : r.unknown ? 'unknown' : 'open', orderid: r.orderid, cents: r.amount || 0, at: r.ts || 0, cid: String(r.cid), noLook: !!r.noLook }); return; }
    if (r.state === 'finished' && r.result && r.result.status === 'approved' && booked && !booked(r.orderid)) out.push({ key: k, state: 'unbooked', orderid: r.orderid, cents: r.amount || 0, at: r.ts || 0, ref: String(r.result.ref || r.result.retref || ''), settled: r.settled || null, cid: String(r.cid) }); });
  return out;
}
const RETIRED = new Set();
/* @card @money @audit */
function idemWatched(){ const all = idemLoad(), bk = typeof env.booked === 'function' ? env.booked : null;
  return Object.keys(all).filter(function (k) { if (RETIRED.has(k)) return false; const r = all[k]; if (!(r && r.orderid && r.cid)) return false; if (r.state === 'started') return true;
    if (!(r.state === 'finished' && r.result && r.result.status === 'approved')) return false;
    if (bk && bk(r.orderid)) { RETIRED.add(k); return false; } return true; }).map(function (k) { return { key: k, rec: all[k], inflight: INFLIGHT.has(k) }; }); }
/* @card @money @audit */
function cardHeldList(){ return idemWatched().map(function (x) { const r = x.rec, o = { key: x.key, door: String(x.key).split('|')[0], state: r.state === 'started' ? (x.inflight ? 'inflight' : r.unknown ? 'unknown' : 'open') : 'unbooked', cid: r.cid || '', cents: r.amount || 0, orderid: r.orderid || '', at: r.ts || 0 };
  if (r.parts && o.door === 'term') o.parts = r.parts; if (r.noLook && r.state === 'started') o.noLook = true;
  if (r.message) o.message = String(r.message).slice(0, 200); if (r.settled) o.settled = r.settled; if (o.door === 'paylink' && o.state === 'unbooked' && typeof env.payLinkState === 'function') { const pl = env.payLinkState(String(x.key).slice(8)) || null; if (pl && pl.paid) { o.linkPaid = true; if (pl.prepay) o.linkPrepay = true; } }     if (r.result && (r.result.ref || r.result.retref)) o.ref = String(r.result.ref || r.result.retref).slice(0, 40); o.where = heldWhere(o, o.door === 'paylink' && typeof env.payLinkState === 'function' ? env.payLinkState(String(x.key).slice(8)) : null); o.words = heldMsg(o); return o; }).sort(function (a, b) { return (a.at || 0) - (b.at || 0); }); }
/* @card @money */
function cardHeldFor(cid, key){
  if (!cid || typeof env.booked !== 'function') return null;
  let open = idemOpenFor(cid, key, env.booked), who = '';
  if (!open.length) { const acc = acctOthers1053(cid); for (let i = 0; i < acc.length && !open.length; i++) { open = idemOpenFor(acc[i].id, key, env.booked); if (open.length) who = acc[i].who; } }
  if (!open.length) return null;
  const x = open[0];
  return { status: 'error', message: who ? heldFor1053(heldMsg(x), who) : heldMsg(x), cardHeld: true, heldKey: x.key, heldState: x.state, orderid: x.orderid };
}
const ACCT1053 = { ref: null, of: null, by: null };
/* @card @money @customer */
function acctOthers1053(cid){
  let L = null; try { L = typeof env.customers === 'function' ? env.customers() : null; } catch (e) { L = null; } if (!cid || !L || !L.length) return [];
  if (!(ACCT1053.ref && ACCT1053.ref.deref() === L)) { const g = require('../core/ar').payerGroups(L), of = Object.create(null), by = Object.create(null);
    Object.keys(g).forEach(function (p) { const ids = [String(p)].concat(g[p]); ids.forEach(function (id) { of[id] = { payer: String(p), ids: ids }; }); });
    L.forEach(function (c) { if (c && c.id != null && of[String(c.id)]) by[String(c.id)] = { nm: ((c.business ? c.business + ' — ' : '') + ((c.first || '') + ' ' + (c.last || '')).trim()), into: c.mergedInto ? String(c.mergedInto) : '', billTo: c.billTo ? String(c.billTo) : '' }; });
    ACCT1053.ref = new WeakRef(L); ACCT1053.of = of; ACCT1053.by = by; }
  const me = String(cid), a = ACCT1053.of[me], by = ACCT1053.by; if (!a) return [];
  const nm = function (id) { return (by[id] && by[id].nm) || 'another customer'; }, mine = by[me] || {};
  return a.ids.filter(function (id) { return id !== me; }).map(function (id) { const c = by[id] || {};
    return { id: id, who: nm(id) + (c.into ? ' (a duplicate since merged into ' + (c.into === me ? 'this customer' : nm(c.into)) + ')' : mine.into === id ? ' (the customer this duplicate was merged into)'
      : id === a.payer ? (mine.billTo && !mine.into ? ' (the account this customer is billed to)' : ' (the account ' + nm(mine.into) + ', whom this duplicate was merged into, is billed to)') : me === a.payer ? ' (billed to this account)' : ' (billed to the same account as this customer: ' + nm(a.payer) + ')') }; });
}
/* @card @money */
function heldFor1053(m, who){ return String(m).replace(/\bfor this customer\b/, 'for ' + who).replace(/^This customer's /, who + '’s ').replace(/^This customer /, who + ' '); }
/* @card @money */
function readerHeld1053(ctx){
  const held = (ctx && ctx.cid) ? cardHeldFor(ctx.cid, String(ctx.idem || '').trim()) : null; if (!held) return null;
  const m = String(held.message).replace(/\s*(?:—\s*)?[Nn]othing was sent this time\.\s*$/, '');
  return Object.assign({}, held, { notSent: true, message: m + (/\.$/.test(m) ? '' : '.') + ' Until then the card reader is refused for this customer too — cash or check still work for anything else. Nothing was sent this time.' });
}
/* @card @money */
function heldMsg(x){
  const amt = '$' + ((x.cents || 0) / 100).toFixed(2), oid = ' (CardPointe order ' + x.orderid + ')', door = String(x.key).split('|')[0], ADM = 'Admin → Devices → 💳 Card answers being checked';
  const pl = (x.state === 'unbooked' && door === 'paylink' && typeof env.payLinkState === 'function') ? (env.payLinkState(String(x.key).slice(8)) || null) : null, where = heldWhere(x, pl);
  return x.state === 'inflight' ? 'Another card charge for this customer is going through right now' + oid + '. Wait for its answer — nothing was sent this time.'
    : (x.state === 'unbooked' && door === 'paylink' && pl && pl.paid && !pl.prepay && !pl.resolved) ? 'This customer paid ' + amt + ' by pay link' + oid + ' and it is waiting for a counter to record it (it records itself while a tablet shows Home). Do NOT charge the card again — nothing was sent this time.'
    : (x.state === 'unbooked' && door === 'paylink' && pl && pl.paid && pl.prepay) ? 'This customer prepaid ' + amt + ' by card link' + oid + '; ' + where + '. Do NOT charge the card again — nothing was sent this time.'
    : (x.state === 'unbooked' && x.settled) ? 'A card charge of ' + amt + ' for this customer was settled by ' + (x.settled.by || 'a person') + ' as CHARGED' + oid + ' and is not on the books yet. Do NOT charge the card again — ' + where + '. Nothing was sent this time.'
    : (x.state === 'unbooked' && door === 'paylink') ? 'This customer\'s pay link payment of ' + amt + ' was APPROVED' + oid + ' and is not on the books yet. Do NOT charge the card again — the office books it (' + ADM + '). Nothing was sent this time.'
    : (x.state === 'unbooked' && door === 'term') ? 'A card payment of ' + amt + ' for this customer was taken at the card READER' + oid + ' and is not on the books yet — the counter\'s screen may have closed before it recorded it. Do NOT charge the card again — the office records it (' + ADM + '). Nothing was sent this time.'
    : x.state === 'unbooked' ? 'A card payment of ' + amt + ' for this customer was APPROVED and is not on the books yet' + oid + '. Do NOT charge the card again — ' + where + '. Nothing was sent this time.'
    : x.noLook ? 'A card charge of ' + amt + ' for this customer at the card READER has no confirmed answer — the terminal sent it to CardPointe without its order id, so it cannot be looked up. Do NOT charge the card again until ' + where + ' — nothing was sent this time.'
    : 'A card charge of ' + amt + ' for this customer has no confirmed answer' + oid + '. Do NOT charge the card again until it is looked up (' + ((door === 'delivery' || door === 'monthly' || door === 'collect') ? 'its ⚠ record on the chase list, or ' : '') + ADM + ') — nothing was sent this time.';
}
/* @card @route */
function dlvOut1053(key){ try { const kp = String(key || '').split('|'), ids = String((kp.length >= 4 ? kp[2] : kp[1]) || '').split(',').filter(Boolean); return ids.length > 0 && typeof env.ordersOut === 'function' && env.ordersOut(ids) === true; } catch (e) { return false; } }
/* @card @route @collections */
function recOpen1053(key){ try { return typeof env.recOpen === 'function' && env.recOpen(String(key || '')) === true; } catch (e) { return false; } }
/* @card @customer */
function mergedDup1053(cid){ if (!cid) return false; acctOthers1053(cid); const b = ACCT1053.by && ACCT1053.by[String(cid)]; return !!(b && b.into); }
/* @card @money */
function heldWhere(x, pl){
  const door = String((x && x.key) || '').split('|')[0], ADM = 'Admin → Devices → 💳 Card answers being checked', rec = door === 'delivery' || door === 'monthly' || door === 'collect', hasRec = !!(x.rec || (x.settled && x.settled.rec));
  if (x.state === 'inflight') return 'wait for its answer';
  if (x.state !== 'unbooked' && x.noLook) return 'the owner or a manager settles it (' + ADM + ')';
  if (x.state !== 'unbooked') return 'look it up first (' + (rec ? 'its ⚠ record on the chase list, or ' : '') + ADM + ')';
  const dup = !!(x.cid && mergedDup1053(x.cid));
  if (door === 'paylink') return (pl && pl.paid && pl.prepay) ? 'the hub books a prepay link itself and ' + (pl.why ? 'could not yet (' + String(pl.why).slice(0, 160) + ')' : 'has not yet') + ' — it tries again every 2 minutes, and the office is told'
    : (pl && pl.paid) ? 'it records itself while a counter tablet shows Home — open Home on one' : 'the office books it (' + ADM + ')';
  if (door === 'arcollect') return dup ? 'the owner or a manager books it (' + ADM + ')' : 'finish it from Money owed with the same invoices ticked (they hand back this approval and charge nothing), or the owner or a manager books it (' + ADM + ')';
  if (door === 'term') return 'the owner or a manager books it on what the sale paid for (' + ADM + ')';
  if (door === 'delivery') return (hasRec || (x.state === 'unbooked' && dlvOut1053(x.key) && recOpen1053(x.key))) ? 'it books from its ⚠ record on the chase list' : (x.state === 'unbooked' && dlvOut1053(x.key)) ? 'the stop\'s orders were handed over at the counter since — the owner or a manager books it (' + ADM + ')' : 'if the route phone lost the answer, its ⚠ record on the chase list books it (🔎 Look it up there); a stop the phone heard approved books from that phone when it reconnects — open the app on it';    
  if (door === 'collect') return hasRec ? 'it books from its ⚠ record on the chase list' : 'if the tablet that ran it lost the answer, its ⚠ record on the chase list books it (🔎 Look it up there); one the tablet heard approved books from that tablet when it reconnects, or finish it from its record on the chase list (its 💳 for the same amount hands back this approval and charges nothing)';
  if (door === 'monthly') return 'it books from its ⚠ record on the chase list (with no record there, the owner or a manager books it: ' + ADM + ')';
  if (door === 'arpay') return (x.settled || dup) ? 'the owner or a manager books it (' + ADM + ')' : 'finish it from Charge balance with the same amount (it hands back this approval and charges nothing), or the owner or a manager books it (' + ADM + ')';
  if (door === 'pickup') return dup ? 'the owner or a manager books it (' + ADM + ')' : x.settled ? 'the owner or a manager books it as a prepay on its orders (' + ADM + ')' : 'finish it from the pickup screen with the same orders (they hand back this approval and charge nothing), or the owner or a manager books it as a prepay on them (' + ADM + ')';
  return (x.settled || dup) ? 'the owner or a manager books it (' + ADM + ')' : 'finish it from the screen that ran it (the same screen and amount hand back the approval and charge nothing), or the office books it (' + ADM + ')';
}
/* @card @money — the card company over the internet: charge, look up, void (src/cardpointe/03-gateway.js) */
/* @card @money — the ONE place money moves on the gateway */
function cpAuthCapture(token, amountCents, opts){
  opts = opts || {};
  const _idem = String(opts.idem || '').trim();
  if (opts.capture !== 'N' && !String(opts.expiry == null ? '' : opts.expiry).replace(/\D/g,'').slice(0,4)) {
    console.log('  ⚠ refusing to charge token ...' + String(token).slice(-4) + ' with NO expiry (would return "Non-numeric expiry")');
    return Promise.resolve({ status:'error', message:'No card expiry available for this saved card — re-save the card on the terminal (Customer → 💳 card → re-add). Nothing was charged.' });
  }
  const _oid = opts.orderid || cpOrderId(opts.store);
  const _cur = _idem ? idemLoad()[_idem] : null, _replay = !!(_cur && _cur.state === 'finished' && _cur.result && _cur.result.status !== 'declined');
  if (opts.capture !== 'N' && !_replay) { const held = cardHeldFor(opts.cid || '', _idem || String(opts.termKey || '')); if (held) {     console.log('  🔒 HELD ' + (_idem || 'a charge') + ' — ' + held.message.slice(0, 90)); return Promise.resolve(held); } }
  if (_idem && opts.capture !== 'N') {
    const g = idemCheck(_idem, { amount: amountCents, cid: opts.cid || '', orderid: _oid, store: opts.store });
    if (g.replay) {
      const was = Math.round(Number((idemLoad()[_idem] || {}).amount) || 0), now = Math.round(Number(amountCents) || 0);
      if (was && was !== now && g.replay.status === 'approved') { const bm0 = bookedMark(_idem, g.replay), d0 = _idem.split('|')[0], ow = g.replay.orderid ? ' (CardPointe order ' + g.replay.orderid + ')' : '', dol = function (c) { return '$' + (c / 100).toFixed(2); };
        const how = d0 === 'arcollect' ? 'with the same invoices ticked as that charge' : d0 === 'pickup' ? 'with the same orders as that charge' : 'from the same screen for the same amount';
        console.log('  🔑 REFUSED ' + _idem + ' — its approval was for ' + dol(was) + ', not ' + dol(now));
        return Promise.resolve({ status: 'error', notSent: true, cardHeld: true, heldKey: _idem, heldState: bm0.alreadyBooked ? 'booked' : 'unbooked', orderid: g.replay.orderid || '', amountWas: was,
          message: 'This charge\'s earlier approval' + ow + ' was for ' + dol(was) + ', not ' + dol(now) + ' — nothing was charged or handed back. Do NOT charge the card again under it: ' + (bm0.alreadyBooked ? 'that approval is already on the books — take the rest by the card reader, cash or check.' : 'finish it ' + how + ' (it hands back that approval and charges nothing), or the owner or a manager books it (Admin → Devices → 💳 Card answers being checked).') }); }
      console.log('  🔑 idempotent replay for ' + _idem + ' — returning the first answer, charging nothing');
      return Promise.resolve(Object.assign({}, g.replay, { idempotentReplay: true }, bookedMark(_idem, g.replay)));
    }
    if (g.refuse) {
      console.log('  🔑 REFUSED ' + _idem + ' — ' + g.refuse.slice(0, 90));
      const rf = { status: 'error', message: g.refuse, idempotentRefusal: true }; if (g.orderid) rf.orderid = g.orderid; if (g.inflight) rf.inflight = true;
      return Promise.resolve(rf);
    }
    INFLIGHT.add(_idem);
  }
  const cp = cpForStore(opts.store);
  const body = { merchid: cp.mid, account: token, amount: cpAmount(amountCents), currency: 'USD', capture: (opts.capture === 'N' ? 'N' : 'Y'),
    ecomind: opts.ecomind || 'E',
    bin: 'y' };    
  const _exp = String(opts.expiry == null ? '' : opts.expiry).replace(/\D/g,'').slice(0,4);
  if (_exp) body.expiry = _exp;
  else if (opts.capture !== 'N') {
    console.log('  ⚠ refusing to charge token ...' + String(token).slice(-4) + ' with NO expiry (would return "Non-numeric expiry")');
    return Promise.resolve({ status:'error', message:'No card expiry available for this saved card — re-save the card on the terminal (Customer → 💳 card → re-add). Nothing was charged.' });
  }
  if (opts.cvv2)    body.cvv2    = opts.cvv2;
  if (_idem) opts.__idemKey = _idem;
  body.orderid = _oid;
  if (opts.name)    body.name    = opts.name;
  if (opts.address) body.address = opts.address;
  if (opts.city)    body.city    = opts.city;
  if (opts.region)  body.region  = opts.region;
  if (opts.postal)  body.postal  = opts.postal;
  if (opts.cof)   { body.cof = opts.cof; body.cofscheduled = opts.cofscheduled || 'N'; }
  return httpsJson('PUT', cpHostOf(cp), '/cardconnect/rest/auth', { 'Authorization': cpAuthHeaderOf(cp) }, body, CP_AUTH_TIMEOUT_MS
  ).then(function(r){
     if (r.json && r.json.respstat) { const n = cpNormalize(r.json); n.orderid = body.orderid; if (opts.capture === 'N') return n;
       if (n.status === 'error' && !n.requestRejected) return cpResolveUnknown(body.orderid, opts.store, 'charge', { cid: opts.cid || '', store: opts.store }, amountCents, 'gateway', { message: n.message || 'CardPointe answered without a yes or a no' });
       return full1103(n, { orderid: body.orderid, store: opts.store, cents: amountCents, ctx: { cid: opts.cid || '', store: opts.store }, dev: 'gateway' }); }
     const why = 'CardPointe HTTP ' + r.status + (r.error ? ' · ' + r.error : '');
     if (r.status >= 400 && r.status < 500) return { status:'error', message: why, orderid: body.orderid, notSent: true, requestRejected: true };
     if (opts.capture === 'N') return { status:'error', message: why };
     return cpResolveUnknown(body.orderid, opts.store, 'charge', { cid: opts.cid || '', store: opts.store }, amountCents, 'gateway', { message: why });
   })
   .then(function(result){
     try {
       if (_idem && opts.capture !== 'N' && result && (result.status === 'approved' || result.status === 'declined' || result.safeRetry || result.notSent)) {
         idemFinish(_idem, (result.safeRetry || result.notSent) ? Object.assign({}, result, { status: 'declined' }) : result);
       }
       else if (_idem && opts.capture !== 'N' && result && result.status === 'unknown') idemUnknown(_idem, result);
     } catch (e) {}
     if (_idem) INFLIGHT.delete(_idem);
     return result;
   }, function (e) { if (_idem) INFLIGHT.delete(_idem); throw e; });
}
const CPT_AUTH_TIMEOUT_MS = Number(process.env.DCPOS_CPTERM_AUTH_TIMEOUT_MS) || 165000;
const CP_AUTH_TIMEOUT_MS  = Number(process.env.DCPOS_CP_AUTH_TIMEOUT_MS) || 35000;
const CP_RESOLVE_MS = (function(){ const raw = process.env.DCPOS_CP_RESOLVE_MS; const p = raw ? String(raw).split(',') : [];
  const v = function(i, d){ const n = Number(p[i]); return (p.length > i && isFinite(n) && n >= 0 && n < 60000) ? n : d; };
  return { first: v(0, 3000), second: v(1, 12000), voidGap: v(2, 2000) }; })();
/* @money @card */
function cpOrderId(store){ return (SHOP.CARD_PREFIX + String(store == null ? '' : store).replace(/\D/g, '').slice(0, 1) + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)).toUpperCase().slice(0, 19); }
/* @money @card — read an inquireByOrderid answer */
function cpReadInquiry(r){
  if (!r || r.status === 0 || r.status >= 500 || r.json == null) return { state: 'noanswer', why: (r && (r.error || ('HTTP ' + r.status))) || 'no answer' };
  const list = (Array.isArray(r.json) ? r.json : [r.json]).filter(Boolean);
  const live = list.filter(function(t){ return t.respstat === 'A' && !/void/i.test(String(t.setlstat || '')); });
  if (live.length) return { state: 'approved', txn: live[live.length - 1], count: live.length };
  if (list.some(function(t){ return /void/i.test(String(t.setlstat || '')); })) return { state: 'voided' };
  const t0 = list[0] || {};
  if (!list.length || /not found/i.test(String(t0.resptext || ''))) return { state: 'notfound' };
  if (t0.respstat === 'C') return { state: 'declined', txn: t0 };
  return { state: 'noanswer', why: String(t0.resptext || 'unrecognized answer').slice(0, 80) };
}
/* @money @card */
function cpInquireByOrder(orderid, store){
  const cp = cpForStore(store), host = cpHostOf(cp), hdr = { 'Authorization': cpAuthHeaderOf(cp) };
  const paths = ['inquireByOrderid', 'inquireByOrderId'].map(function(n){ return '/cardconnect/rest/' + n + '/' + encodeURIComponent(orderid) + '/' + encodeURIComponent(cp.mid) + '/1'; });
  const at = function(i){ return httpsJson('GET', host, paths[i], hdr, null, CP_AUTH_TIMEOUT_MS).then(function(r){
    if ((r.status === 404 || r.status === 405) && i + 1 < paths.length) return at(i + 1);
    return cpReadInquiry(r); }); };
  return at(0);
}
/* @money @card */
function cpVoidByOrder(orderid, store){
  const cp = cpForStore(store);
  const once = function(n){ return httpsJson('PUT', cpHostOf(cp), '/cardconnect/rest/voidByOrderId', { 'Authorization': cpAuthHeaderOf(cp) }, { merchid: cp.mid, orderid: orderid }, CP_AUTH_TIMEOUT_MS).then(function(r){
    const j = r && r.json;
    if (j && j.respstat === 'A') return { state: 'voided', txn: j };
    if (j && /not found/i.test(String(j.resptext || ''))) return { state: 'notfound' };
    if (j && j.respstat === 'C') return { state: 'refused', why: String(j.resptext || '').slice(0, 80) };
    if (n < 3) return new Promise(function(ok){ setTimeout(ok, CP_RESOLVE_MS.voidGap); }).then(function(){ return once(n + 1); });
    return { state: 'noanswer', why: (r && (r.error || ('HTTP ' + r.status))) || 'no answer' };
  }); };
  return once(1);
}
/* @money @card */
function amtCents1103(v){ const s = String(v == null ? '' : v).trim(); return /^\d{1,12}(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : null; }
/* @money @card */
function looksShort1103(n, cents){
  if (!n || n.status !== 'approved' || !(cents > 0)) return false;
  if (/\bpartial/i.test(String(n.message || ''))) return true;
  const c = amtCents1103(n.approvedAmt), raw = String(n.approvedAmt == null ? '' : n.approvedAmt).trim(); if (c === null || c === cents) return false;
  return raw.indexOf('.') < 0 ? Number(raw) < cents : c < cents;
}
/* @money @card */
function full1103(n, x){
  const mute = !!(n && n.status === 'approved' && x.cents > 0 && amtCents1103(n.approvedAmt) === null && !/\bpartial/i.test(String(n.message || '')));
  if (!mute && !looksShort1103(n, x.cents)) return Promise.resolve(n);
  const ask = function(){ return x.orderid ? cpInquireByOrder(x.orderid, x.store) : n.ref ? cpInquire(n.ref, x.store).then(function(j){ return cpReadInquiry({ status: 200, json: j }); }) : Promise.resolve({ state: 'noanswer' }); };
  const clear = function(q){ return q.state === 'voided' || (q.state === 'approved' && amtCents1103(q.txn.amount) !== null); };
  if (mute) return new Promise(function(ok){ const t = setTimeout(function(){ ok(null); }, AMT_ASK_MS); ask().then(function(q){ clearTimeout(t); ok(q); }, function(){ clearTimeout(t); ok(null); }); }).then(function(q){ const g = q && q.state === 'approved' ? amtCents1103(q.txn.amount) : null; return g !== null && g < x.cents ? undoShort1103(g, Object.assign({ ref: n.ref }, x)) : n; });
  return ask().then(function(q){ return clear(q) ? q : new Promise(function(ok){ setTimeout(ok, CP_RESOLVE_MS.first); }).then(ask); }).then(function(q){
    const got = q.state === 'approved' ? amtCents1103(q.txn.amount) : null, tell = function(out, via){ cardLog('resolve', x.dev, x.ctx, out, { amount: x.cents, via: via, orderid: x.orderid || undefined, cid: x.ctx && x.ctx.cid }); return out; };
    if (got !== null && got >= x.cents) { tell(n, 'amount asked: full'); return n; }
    if (got !== null) return undoShort1103(got, Object.assign({ ref: n.ref }, x));
    if (q.state === 'voided') return tell({ status: 'error', message: 'Not charged: CardPointe shows this charge cancelled. Safe to run the card again.', safeRetry: true, voided: true, orderid: x.orderid }, 'amount asked: voided');
    return tell(unsure1103(x), 'amount asked: ' + q.state);
  });
}
/* @money @card */
function unsure1103(x){ return { status: 'unknown', maybeShort: true, message: 'CardPointe may have approved this for less than ' + usd1103(x.cents) + ' and could not be asked how much. Do NOT count it as paid and do NOT run the card again. Check CardPointe' + (x.orderid ? ' for order ' + x.orderid : '') + ' first.', orderid: x.orderid }; }
const AMT_ASK_MS = 5000;
/* @money @card */
function usd1103(c){ return '$' + (Math.round(Number(c) || 0) / 100).toFixed(2); }
/* @money @card */
function undoShort1103(got, x){
  const off = x.orderid ? cpVoidByOrder(x.orderid, x.store) : cpVoid(x.ref, x.store).then(function(j){ return { state: j && j.respstat === 'A' ? 'voided' : 'noanswer' }; });
  return off.then(function(v){
    const done = v.state === 'voided', base = { short: true, approvedCents: got, askedCents: x.cents, orderid: x.orderid };
    const out = Object.assign(base, done ? { status: 'error', safeRetry: true, voided: true, message: 'This card could only cover ' + usd1103(got) + ' of the ' + usd1103(x.cents) + '. The ' + usd1103(got) + ' was cancelled, so nothing was charged. Please use another way to pay.' }
      : { status: 'unknown', message: 'This card could only cover ' + usd1103(got) + ' of the ' + usd1103(x.cents) + ', and cancelling the ' + usd1103(got) + ' was not confirmed. It is NOT paid. Check CardPointe' + (x.orderid ? ' for order ' + x.orderid : '') + ' first.' });
    cardLog('resolve', x.dev, x.ctx, out, { amount: x.cents, via: 'short ' + (got / 100).toFixed(2) + '/void:' + v.state, orderid: x.orderid || undefined, cid: x.ctx && x.ctx.cid }); return out; });
}
/* @money @card — resolve an unclear answer by order id, BEFORE the counter is told anything */
function cpResolveUnknown(orderid, store, intent, ctx, amountCents, dev, orig){
  const wait = function(ms){ return new Promise(function(ok){ setTimeout(ok, ms); }); };
  const log = function(out, via){ cardLog('resolve', dev, ctx, out, { amount: amountCents, via: via, orderid: orderid, cid: ctx && ctx.cid }); return out; };
  const why = String((orig && orig.message) || 'no answer').slice(0, 80), what = dev === 'gateway' ? 'The charge' : 'The reader';
  return wait(CP_RESOLVE_MS.first).then(function(){ return cpInquireByOrder(orderid, store); }).then(function(q){
    return q.state === 'notfound' ? wait(CP_RESOLVE_MS.second).then(function(){ return cpInquireByOrder(orderid, store); }) : q;
  }).then(function(q){
    if (q.state === 'approved' && intent === 'charge') { const got = amtCents1103(q.txn.amount), n = cpNormalize(q.txn); if (amountCents > 0 && got !== null && got < amountCents) return undoShort1103(got, { orderid: orderid, ref: n.ref, store: store, cents: amountCents, ctx: ctx, dev: dev });
      if (amountCents > 0 && got === null && ((ctx && ctx.maybeShort) || /\bpartial/i.test(String(n.message || '')))) return log(unsure1103({ cents: amountCents, orderid: orderid }), 'inquire:approved, no amount');
      n.status = 'approved'; n.orderid = orderid; n.recovered = 'inquireByOrderid'; return log(n, 'inquire:approved'); }
    if (q.state === 'declined') { const n = cpNormalize(q.txn); n.orderid = orderid; return log(n, 'inquire:declined'); }
    if (q.state === 'voided') return log({ status: 'error', message: 'Not charged: CardPointe shows this order voided. Safe to run the card again.', safeRetry: true, orderid: orderid }, 'inquire:voided');
    return cpVoidByOrder(orderid, store).then(function(v){
      let out;
      if (v.state === 'voided') out = { status: 'error', message: (q.state === 'approved' ? 'Cancelled. CardPointe had approved it, so it was VOIDED.' : what + ' did not finish (' + why + '). CardPointe had the charge, and it was VOIDED.') + ' Nothing charged. Safe to run the card again.', safeRetry: true, voided: true, orderid: orderid };
      else if (v.state === 'notfound' && q.state !== 'approved') out = { status: 'error', message: what + ' did not finish (' + why + '), and CardPointe has no charge for it. Nothing charged. Safe to run the card again.', safeRetry: true, orderid: orderid };
      else out = { status: 'unknown', message: 'Could not confirm with CardPointe whether this charged (' + why + '). Do NOT run the card again. Check CardPointe for order ' + orderid + ' first.', orderid: orderid };
      return log(out, 'inq:' + q.state + '/void:' + v.state);
    });
  });
}
/* @money @card @error */
function oidRefused1053(r, amountCents) {
  if (r.status === 'declined' || r.requestRejected) return r;
  const m = String(r.message || ''), amt = '$' + ((Math.round(Number(amountCents) || 0)) / 100).toFixed(2);
  if (/already in use|CancellableTask/i.test(m)) return Object.assign({}, r, { notSent: true });
  if (r.readerSaid && /^\s*(timed? ?out waiting for (the )?card|no card (was )?(presented|inserted|detected|read)|(chip|card) read (error|failed)|could not read (the )?card|unable to read (the )?card)\s*\.?\s*$/i.test(m)) return Object.assign({}, r, { safeRetry: true,     message: 'Not charged — the card terminal answered "' + m.slice(0, 80) + '" before any card was sent to CardPointe. Safe to run the card again.' });
  return { status: 'unknown', noLook: true, message: 'The card terminal refused our order id, so this ' + amt + ' sale went to CardPointe without one and its answer (' + (m.slice(0, 80) || 'none') + ') cannot be looked up by it. Do NOT run the card again — check CardPointe by hand for a ' + amt + ' sale at this time; the owner or a manager settles it (Admin → Devices → 💳 Card answers being checked).' };
}
/* @money @card */
function cpSettleTerminal(result, orderid, store, lease, ctx, amountCents, dev){
  const r = result || { status: 'error', message: 'no answer from the terminal' };
  const cancelled = !!(lease && lease.cancelled);
  const late = function(out){
    if (!(out && out.status === 'approved' && lease && lease.cancelled)) return out;
    return cpVoidByOrder(orderid, store).then(function(v){
      const o2 = v.state === 'voided' ? { status: 'error', message: 'Cancelled. CardPointe had approved it, so it was VOIDED. Nothing charged.', safeRetry: true, voided: true, orderid: orderid }
                                   : { status: 'unknown', message: 'Cancelled while CardPointe was being checked; it had approved the charge and the void was not confirmed. Do NOT run the card again. Check CardPointe for order ' + orderid + '.', orderid: orderid };
      cardLog('resolve', dev, ctx, o2, { amount: amountCents, via: 'late cancel/void:' + v.state, orderid: orderid, cid: ctx && ctx.cid }); return o2; });
  };
  if (r.short) return Promise.resolve(r);
  if (r.status === 'approved') {
    if (!cancelled) { r.orderid = orderid; return full1103(r, { orderid: (ctx && ctx.orderIdRefused) ? '' : orderid, store: store, cents: amountCents, ctx: ctx, dev: dev }).then(late); }
    return cpVoidByOrder(orderid, store).then(function(v){
      const out = v.state === 'voided'
        ? { status: 'error', message: 'Cancelled. The card had already been approved, so it was VOIDED. Nothing charged.', safeRetry: true, voided: true, orderid: orderid }
        : { status: 'unknown', message: 'Cancelled, but the card had already been approved and the void was not confirmed. Do NOT run the card again. Check CardPointe for order ' + orderid + '.', orderid: orderid };
      cardLog('resolve', dev, ctx, out, { amount: amountCents, via: 'cancel/void:' + v.state, orderid: orderid, cid: ctx && ctx.cid }); return out; });
  }
  if (ctx && ctx.orderIdRefused) return Promise.resolve(oidRefused1053(r, amountCents));
  if (r.status === 'declined' || r.requestRejected) { r.orderid = orderid; return Promise.resolve(r); }
  if (!ctx || !ctx.authSent) return Promise.resolve(Object.assign({}, r, { notSent: true }));
  if (/already in use|CancellableTask/i.test(String(r.message || ''))) return Promise.resolve(Object.assign({}, r, { notSent: true }));
  const intent = (cancelled || /cancel/i.test(String(r.message || ''))) ? 'cancel' : 'charge';
  return cpResolveUnknown(orderid, store, intent, ctx, amountCents, dev, r).then(late);
}
const _cpRuns = new Map();
/* @money @card — remember a terminal charge by the counter's run id */
function cpRunStart(runId, orderid, store, amount){ if (!runId) return; const now = Date.now();
  _cpRuns.forEach(function(v, k){ if (now - v.at > 3600000) _cpRuns.delete(k); });
  _cpRuns.set(String(runId).slice(0, 64), { orderid: orderid, store: store, amount: amount, at: now, result: null }); }
/* @card @money @refund — a charge that gave no answer is looked up and settled (src/cardpointe/04-look-again.js) */
/* @money @card — record how that run ended */
function cpRunDone(runId, result, extra){ const r = runId ? _cpRuns.get(String(runId).slice(0, 64)) : null; if (r) { r.result = Object.assign({}, result || {}, extra || {}); r.doneAt = Date.now(); } }
/* @card @refund — voids a charge by its reference, through the same store's merchant account it ran under */
function cpVoid(retref, store){ const cp=cpForStore(store); return httpsJson('PUT', cpHostOf(cp), '/cardconnect/rest/void', { 'Authorization': cpAuthHeaderOf(cp) }, { merchid: cp.mid, retref }).then(r => r.json || { status:'error' }); }
/* @card @customer — proves a card before it is saved */
function cpVerifyCard(token, store, expiry, extraOpts){
  const noFallback = !!(extraOpts && extraOpts.noFallback);
  const opts = Object.assign({}, extraOpts || {}, { store: store, capture: 'N', expiry: expiry }); delete opts.noFallback;
  opts.ecomind = opts.ecomind || 'E';
  const vlog = function(step, r){ try { console.log('[verify] store=' + (store||'-') + ' ' + step + ' → ' + (r.status||'?') + (r.message ? ' · ' + r.message : '')); } catch (e) {} };
  return cpAuthCapture(token, 0, opts).then(function (r0) {
    vlog('$0 check', r0);
    if (r0.status === 'approved' || noFallback) return r0;
    return cpAuthCapture(token, 100, opts).then(function (r1) {
      vlog('$1 fallback', r1);
      if (r1.status !== 'approved') { if (!r1.message && r0.message) r1.message = r0.message; return r1; }
      const done = function(){ const out = Object.assign({}, r1); out.via = '$1-auth-void'; return out; };
      if (!r1.ref) return done();
      return cpVoid(r1.ref, store).then(done, done);
    });
  });
}
/* @card @refund — gives money back on a charge by its reference, through the store's own merchant account */
function cpRefund(retref, amountCents, store){ const cp=cpForStore(store); return httpsJson('PUT', cpHostOf(cp), '/cardconnect/rest/refund', { 'Authorization': cpAuthHeaderOf(cp) }, { merchid: cp.mid, retref, amount: cpAmount(amountCents) }).then(r => r.json || { status:'error' }); }
/* @card — asks the gateway the state of one charge by its reference, at the store's own merchant account */
function cpInquire(retref, store){ const cp=cpForStore(store); return httpsJson('GET', cpHostOf(cp), '/cardconnect/rest/inquire/' + encodeURIComponent(retref) + '/' + encodeURIComponent(cp.mid), { 'Authorization': cpAuthHeaderOf(cp) }, null).then(r => r.json || { status:'error' }); }

/* @card @money */
function cardResolve(key, dev){
  const look = idemLook(key), noAns = look.state === 'open' || look.state === 'unknown';
  const mark = function (out) { out.result = Object.assign({}, out.result || {}, { fromLookUp: true }); if (out.result.status === 'approved') { resolvedTell(key, out.result); if (!out.result.alreadyBooked) out.result.where = lookWhere(key, noAns); } return out; };
  if (look.state === 'none') return Promise.resolve(mark({ ok: false, result: { status: 'error', message: 'Nothing was ever sent to CardPointe for this charge — the card was NOT charged. Safe to run it again.', safeRetry: true, neverSent: true } }));
  if (look.state === 'inflight') return Promise.resolve(mark({ ok: false, result: { status: 'error', message: 'That charge is still going through right now — ask again in a moment.', idempotentRefusal: true, inflight: true, orderid: look.orderid } }));
  if (look.state === 'approved') return approvedLook(key, look, dev).then(mark);
  if (look.state === 'declined') return Promise.resolve(mark({ ok: false, result: Object.assign({}, look.result || { status: 'declined' }) }));
  if (!look.orderid) return Promise.resolve(mark({ ok: false, result: { status: 'unknown', message: 'This charge kept no CardPointe order id, so it cannot be looked up here. Check CardPointe by hand. Do NOT run the card again.' } }));
  const cur = idemLoad()[key] || {}, store = cur.store || '';
  if (cur.noLook) return Promise.resolve(mark({ ok: false, result: { status: 'unknown', message: 'This card-reader sale went to CardPointe WITHOUT its order id (the terminal refused it), so it cannot be looked up here. Check CardPointe by hand for the ' + '$' + ((look.cents || 0) / 100).toFixed(2) + ' sale at that time' + (cur.short != null ? ' (the card covered only ' + usd1103(cur.short) + ' of it: cancel or refund that, then settle it as NOT charged)' : cur.maybeShort ? ' and that it was for the full amount' : '') + ', then the owner or a manager settles it (Admin → Devices → 💳 Card answers being checked). Do NOT run the card again.', orderid: look.orderid } }));
  INFLIGHT.add(key);
  return cpResolveUnknown(look.orderid, store, 'charge', { cid: look.cid, store: store, maybeShort: !!cur.maybeShort || cur.short != null }, look.cents, dev || 'look-up', { message: look.message || 'looked up later' }).then(function (r) {
    INFLIGHT.delete(key);
    try {
      if (r && (r.status === 'approved' || r.status === 'declined' || r.safeRetry)) idemFinish(key, r.safeRetry ? Object.assign({}, r, { status: 'declined' }) : r);
      else if (r && r.status === 'unknown') idemUnknown(key, r);
    } catch (e) {}
    return mark({ ok: !!(r && r.status === 'approved'), result: r });
  }, function (e) { INFLIGHT.delete(key); return mark({ ok: false, result: { status: 'unknown', message: 'CardPointe could not be asked (' + String((e && e.message) || e).slice(0, 80) + '). Do NOT run the card again.', orderid: look.orderid } }); });
}
/* @card @money @audit */
function approvedLook(key, look, dev){
  const replay = function () { const bm = bookedMark(key, look.result), there = bm.bookingNow ? bookedThere1056(idemLoad()[key], { at: Date.now(), dev: String(dev || '').slice(0, 60) }, look.orderid ? ' for order ' + look.orderid : '') : '';
    return there ? ({ ok: false, result: { status: 'unknown', bookedThere: true, orderid: look.orderid || '', message: there } }) : { ok: true, result: Object.assign({}, look.result || {}, { idempotentReplay: true }, bm) }; };
  if (!look.orderid || typeof env.booked !== 'function' || env.booked(look.orderid) || !cpConfigured()) return Promise.resolve(replay());
  const cur = idemLoad()[key] || {}, was = look.result || {};
  return cpInquireByOrder(look.orderid, cur.store || '').then(function (q) {
    if (!q || q.state !== 'voided') return replay();
    const r = { status: 'declined', safeRetry: true, voidedOutside: true, orderid: look.orderid, message: 'CardPointe shows order ' + look.orderid + ' VOIDED — nothing charged. The customer\'s card may be charged again.', approvedBefore: { ref: String(was.ref || was.retref || '').slice(0, 40), at: look.at || 0 } };
    idemFinish(key, r);
    cardLog('resolve', dev || 'look-up', { cid: look.cid }, r, { amount: look.cents, via: 'inquire:voided after an approval', orderid: look.orderid, cid: look.cid });
    return { ok: false, result: Object.assign({}, r, { status: 'error' }) };
  }, function () { return replay(); });
}
/* @card @money */
function lookWhere(key, rec){ try { const lk = idemLook(key), door = String(key).split('|')[0]; return heldWhere({ key: key, state: 'unbooked', settled: lk.settled || null, rec: rec, cid: lk.cid || '' }, door === 'paylink' && typeof env.payLinkState === 'function' ? env.payLinkState(String(key).slice(8)) : null); } catch (e) { return ''; } }
/* @card @money */
function resolvedTell(key, r){ try { if (typeof env.onResolved === 'function') env.onResolved(key, r); } catch (e) { try { if (env.onFault) env.onFault('booking a card answer found later (' + String(key).slice(0, 40) + ')', e); } catch (_) {} } }
/* @card @money @owner */
function cardSettle(key, verdict, by, dev, books){
  const look = idemLook(key), who = String(by || 'a person').slice(0, 60), at = Date.now(), oid = look.orderid ? ' for order ' + look.orderid : '';
  if (verdict !== 'charged' && verdict !== 'not-charged') return { ok: false, error: 'Say whether CardPointe shows it charged or not — nothing was changed.' };
  if (look.state === 'none') return { ok: false, error: 'Nothing was ever sent to CardPointe for this charge — there is nothing to settle.' };
  if (look.state === 'inflight') return { ok: false, error: 'That charge is going through right now — wait for its answer. Nothing was changed.' };
  const raw = (idemLoad()[key] || {}).result || null, bank = look.state === 'declined' && !!raw && raw.status === 'declined' && !raw.safeRetry && !raw.notSent;
  const said = function (x) { return verdict === 'charged' ? Object.assign({}, x, { settledBy: who }) : (x.status === 'declined' && (x.safeRetry || x.notSent)) ? Object.assign({}, x, { status: 'error', settledBy: who }) : Object.assign({}, x, { settledBy: who }); };
  const onBooks = !!(look.orderid && typeof env.booked === 'function' && env.booked(look.orderid));
  const bookedNow = (verdict === 'charged' && books && !onBooks) ? { by: who, at: at, dev: String(dev || '').slice(0, 60) } : null;
  if (look.settled) {
    if (look.settled.verdict === verdict && raw && verdict === 'charged' && onBooks) return { ok: true, again: true, alreadyBooked: true, result: Object.assign(said(raw), { alreadyBooked: true }) };
    const there = (look.settled.verdict === verdict && raw && bookedNow) ? bookedThere1056(idemLoad()[key], bookedNow, oid) : '';
    if (there) return seen1056(key, at, { ok: false, bookedThere: true, error: there });
    if (look.settled.verdict === verdict && raw && bookedNow) { const bk0 = (idemLoad()[key] || {}).booked; idemFinish(key, raw, look.settled, (bk0 && bk0.dev && bk0.dev === bookedNow.dev && at - (+bk0.first || +bk0.at || 0) < BOOKED_GRACE_MS) ? Object.assign({}, bookedNow, { first: +bk0.first || +bk0.at, firstBy: (bk0.first && bk0.firstBy) || bk0.by }) : bookedNow); return { ok: true, again: true, result: said(raw) }; }    
    if (look.settled.verdict === verdict && raw) return { ok: true, again: true, result: said(raw) };
    return { ok: false, error: 'Already settled by ' + (look.settled.by || 'a person') + ' as ' + (look.settled.verdict === 'charged' ? 'CHARGED' : 'NOT charged') + oid + ' — nothing was changed.' };
  }
  if (look.state === 'approved' && verdict !== 'charged') return { ok: false, contradicts: 'approved', error: 'CardPointe answered APPROVED' + oid + ' — it charged; book it ("it charged"). Nothing was changed. If it was voided in CardPointe since, press 🔎 Look it up — the hub asks CardPointe again and frees the customer\'s card.' };
  if (look.state === 'declined' && verdict === 'charged') return { ok: false, contradicts: 'declined', error: (bank ? 'CardPointe answered DECLINED' + (raw.message ? ' (' + String(raw.message).slice(0, 80) + ')' : '') : 'CardPointe has no charge') + oid + ' — it did not charge; it is NOT charged. Nothing was changed.' };
  { const sh = (idemLoad()[key] || {}).short; if (sh != null && verdict === 'charged' && look.state === 'unknown') return { ok: false, error: 'CardPointe shows the card covered only ' + usd1103(sh) + ' of this ' + usd1103(look.cents) + ', so it cannot be booked as paid. Cancel or refund the ' + usd1103(sh) + ' in CardPointe, then settle it as NOT charged. Nothing was changed.' };
    if ((idemLoad()[key] || {}).maybeShort && !(idemLoad()[key] || {}).noLook && verdict === 'charged' && look.state === 'unknown') return { ok: false, error: 'This card may have covered less than ' + usd1103(look.cents) + ', and CardPointe has not said how much yet. Press 🔎 Look it up first. Nothing was changed.' }; }
  const settled = { by: who, verdict: verdict, at: at }; if (look.state === 'open' || look.state === 'unknown') settled.rec = true;
  const r = (look.state === 'approved' || look.state === 'declined') ? Object.assign({}, raw)
    : verdict === 'charged' ? { status: 'approved', orderid: look.orderid, settledBy: who, message: 'Settled by ' + who + ': CardPointe shows it charged.' }
    : { status: 'declined', safeRetry: true, orderid: look.orderid, settledBy: who, message: 'Settled by ' + who + ': CardPointe shows it was NOT charged. Safe to run the card again.' };
  idemFinish(key, r, settled, bookedNow);
  cardLog('settle', dev, { cid: look.cid }, r, { amount: look.cents, via: 'person: ' + verdict, orderid: look.orderid, cid: look.cid });
  if (verdict === 'charged') resolvedTell(key, r);
  if (verdict === 'charged' && onBooks) return { ok: true, alreadyBooked: true, result: Object.assign(said(r), { alreadyBooked: true }) };
  return { ok: true, result: said(r) };
}
/* @card @money @audit */
function seen1056(key, at, out){ const cur = idemLoad()[key]; if (cur && cur.booked) { try { idemWrite(Object.assign({}, cur, { booked: Object.assign({}, cur.booked, { seen: at }) })); } catch (e) {} } return out; }
/* @card @money @owner */
function bookedThere1056(cur, now, oid){
  const bk = cur && cur.booked; if (!bk || !bk.dev || !now.dev || bk.dev === now.dev) return '';
  const age = Math.max(0, now.at - (+bk.first || +bk.at || 0)); if (age >= BOOKED_GRACE_MS) return '';
  const left = Math.max(1, Math.ceil((BOOKED_GRACE_MS - age) / 60000)), m = function (n) { return n + ' minute' + (n > 1 ? 's' : ''); }, ag = function (t) { return t < 60000 ? 'less than a minute ago' : m(Math.floor(t / 60000)) + ' ago'; }, ago = ag(age);
  const who = (bk.first && bk.firstBy) || bk.by || 'a person', again = (bk.first && bk.by && bk.by !== who) ? ' (' + bk.by + ' pressed it again there ' + ag(Math.max(0, now.at - (+bk.at || 0))) + ')' : '';
  return 'Not booked here: ' + who + ' pressed "It charged" on tablet ' + bk.dev + ' ' + ago + oid + again + ', and the hub told that tablet to book it. The hub\'s books do not hold it yet. Nothing was changed here. Wait for that tablet to sync, then look again — if that tablet booked it, it then reads as already settled or already on the books here. If that tablet said the hub could not be reached or its answer was lost, press it again on that tablet. If that tablet did not book it, it can be booked here in ' + m(left) + '.';
}
  function cptTermRecover(result, amountCents, ctx, store) { return termRecover(result, amountCents, ctx, store, env); }
/* @card @money @hub — the addresses the tablets call for a card (src/cardpointe/05-actions.js) */
  function payAction(action, parsed, req, res) {
    const ctx = parsed.context || {};
    if ((action === 'charge' || action === 'refund')) {
        const amt = Number(parsed.amount);
        if (!isFinite(amt) || amt <= 0) { send(res, 200, { ok:false, error:'Invalid amount' }); return; }
      }
      if (action === 'run-result') {
        const rid = String(parsed.runId || ctx.runId || '').slice(0, 64); const run = rid ? _cpRuns.get(rid) : null;
        send(res, 200, run ? { ok: true, pending: !run.result, result: run.result || null, orderid: run.orderid } : { ok: true, unknownRun: true });
        return;
      }
      if (action === 'intent') {
        const key = String(parsed.idem || '').trim().slice(0, 120);
        if (!key) { send(res, 200, { ok: false, error: 'No charge intent named — nothing to look up.' }); return; }
        const look = idemLook(key), out = { ok: true, intent: look };
        if (look.orderid && typeof env.booked === 'function') look.booked = !!env.booked(look.orderid);
        if (look.state === 'approved' && look.result) { const bm = bookedMark(key, look.result); out.result = Object.assign({}, look.result, { idempotentReplay: true }, bm); if (bm.alreadyBooked) look.booked = true; }
        send(res, 200, out); return;
      }
      if (action === 'held') { send(res, 200, { ok: true, held: cardHeldList() }); return; }
      if (action === 'settle') {
        const out = cardSettle(String(parsed.idem || '').trim().slice(0, 120), String(parsed.verdict || ''), String(parsed.by || (ctx && ctx.by) || '').slice(0, 60), deviceOf(req), parsed.books === true);
        send(res, 200, out); return;
      }
        const store = parsed.store || ctx.store || '';
        if (!cpConfigured()) {
          send(res, 200, { ok:false, error:'CardPointe is selected but the hub has no credentials yet. Set DCPOS_CARDPOINTE_SITE / MID / USER / PASS (and _ENV) on the hub, then restart it. Until then, use the Simulator.' });
          return;
        }
        if (action === 'resolve') {
          const key = String(parsed.idem || '').trim().slice(0, 120);
          if (!key) { send(res, 200, { ok: false, error: 'No charge intent named — nothing to look up.' }); return; }
          cardResolve(key, deviceOf(req)).then(function (out) { send(res, 200, Object.assign({ error: out.ok ? undefined : ((out.result && out.result.message) || 'not approved') }, out)); });
          return;
        }
        if (action === 'charge') {
          delete ctx.linkOff; delete ctx.linkHold;
          const token = parsed.token || ctx.token || '';
          if (!token && parsed.present) {
            if (!cptConfiguredFor(store)) { send(res, 200, { ok:false, error:'The card terminal for this store is not set up on the hub yet.' }); return; }
            ctx.store = store;
            { const _held = readerHeld1053(ctx); if (_held) { console.log('  🔒 HELD the reader — ' + _held.message.slice(0, 90)); send(res, 200, { ok:false, result: _held, error: _held.message }); return; } }
            { const _busy = cptLeaseBusy(store);
              if (_busy) { send(res, 200, { ok:false, result:{ status:'error', notSent:true, message:'Terminal already in use — ' + (_busy.dev || 'another station') + ' started a read ' + Math.round((Date.now() - _busy.at) / 1000) + 's ago. Finish or cancel it there first.' }, error:'Terminal already in use' }); return; } }
            { const _lg = linkGate1102(ctx, parsed.amount, deviceOf(req)); if (_lg) { send(res, 200, { ok:false, result: _lg, error: _lg.message }); return; } }
            if (ctx.entry === 'keyed') {
              const lease = cptLease(req, res, store, deviceOf(req), ctx);
              cptReadManual(store).then(function(rm){
                if (lease.gone) { cptLeaseSettle(store, lease);
                  console.log('  💳🛑 keyed read settled after the window died — token discarded, nothing charged'); return; }
                if (rm.status !== 'approved' || !rm.token) { cptLeaseSettle(store, lease); send(res, 200, offWith1102(ctx, { ok:false, result: Object.assign({}, rm, { notSent: true }), error: rm.message || 'Could not read the keyed card' })); return; }
                const _kOid = ctx.idem ? '' : cpOrderId(store); let _tk = '';
                try { _tk = ctx.idem ? '' : termStart1053(_kOid, ctx.cid, parsed.amount, store, ctx); } catch (e) { cptLeaseSettle(store, lease); const nr = termNoRec1053(e); send(res, 200, offWith1102(ctx, { ok:false, result: nr, error: nr.message })); return; }
                cpAuthCapture(rm.token, parsed.amount, { store: store, ecomind: 'E', expiry: rm.exp, idem: ctx.idem, cid: ctx.cid, orderid: _kOid || undefined, termKey: _tk }).then(function(result){
                  termEnd1053(_tk, result, false);
                  if (!ctx.idem && result) idemTermNote(result.orderid, ctx.cid, parsed.amount, store, result);
                  cptLeaseSettle(store, lease);
                  if (result && result.status === 'approved' && !result.last4 && rm.last4) result.last4 = rm.last4;
                  if (lease.gone) { if (result && result.status === 'approved') cptTermRecover(result, parsed.amount, ctx, store); return; }
                  send(res, 200, offWith1102(ctx, { ok: result.status === 'approved', result, error: result.status !== 'approved' ? (result.message || result.status) : undefined }));
                });
              });
              return;
            }
            { const lease = cptLease(req, res, store, deviceOf(req), ctx);
              ctx.cpOrderId = cpOrderId(store); cpRunStart(ctx.runId, ctx.cpOrderId, store, parsed.amount);
              let _tk = ''; try { _tk = termStart1053(ctx.cpOrderId, ctx.cid, parsed.amount, store, ctx); } catch (e) { cptLeaseSettle(store, lease); const nr = termNoRec1053(e); cpRunDone(ctx.runId, nr); send(res, 200, offWith1102(ctx, { ok:false, result: nr, error: nr.message })); return; }
              cptAuthCard(parsed.amount, ctx).then(function(result){
                return cpSettleTerminal(result, ctx.cpOrderId, store, lease, ctx, parsed.amount, deviceOf(req));
              }).then(function(result){
                cptLeaseSettle(store, lease);
                termEnd1053(_tk, result, !!ctx.orderIdRefused);
                cpRunDone(ctx.runId, result, (lease.gone && result && result.status === 'approved') ? { recordedByHub: true } : null);
                idemTermNote(ctx.cpOrderId, ctx.cid, parsed.amount, store, result);
                if (lease.gone) {
                  if (result && result.status === 'approved') { console.log('  💳🚨 APPROVED after the window died (ref ' + (result.ref || '?') + ') — recording the capture'); cptTermRecover(result, parsed.amount, ctx, store); }
                  else { console.log('  💳🛑 read settled "' + ((result && result.status) || '?') + '" after the window died — nothing captured'); }
                  return;
                }
                send(res, 200, offWith1102(ctx, { ok: result.status === 'approved', result, error: result.status !== 'approved' ? (result.message || result.status) : undefined }));
              }, function (e) { if (_tk) INFLIGHT.delete(_tk); throw e; });
              return; }
          }
          if (!token) {
            send(res, 200, { ok:false, error:'No card token yet. A card-present charge needs the Bolt terminal (or hosted iFrame) to read the card and return a CardSecure token first — that on-site device step is the last piece to wire.' });
            return;
          }
          if (parsed.amount === 0 && ctx.capture === 'N') {
            cpVerifyCard(token, store, ctx.exp || ctx.expiry, { ecomind: ctx.ecomind, cvv2: ctx.cvv2, name: ctx.name, address: ctx.address, city: ctx.city, region: ctx.region, postal: ctx.postal, cof: ctx.cof, cofscheduled: ctx.cofscheduled }).then(result => send(res, 200, { ok: result.status === 'approved', result, error: result.status !== 'approved' ? (result.message || result.status) : undefined }));
            return;
          }
          const _hd = cardHeldFor(ctx.cid || '', String(ctx.idem || '').trim()); if (_hd) holdOf1102(ctx, _hd, parsed.amount);
          if (!_hd && idemLook(String(ctx.idem || '').trim().slice(0, 120)).state !== 'approved') { const _lg = linkGate1102(ctx, parsed.amount, deviceOf(req)); if (_lg) { send(res, 200, { ok:false, result: _lg, error: _lg.message }); return; } }
          cpAuthCapture(token, parsed.amount, { store: store, ecomind: ctx.ecomind || 'E', capture: ctx.capture, expiry: ctx.exp || ctx.expiry, cvv2: ctx.cvv2, name: ctx.name, address: ctx.address, city: ctx.city, region: ctx.region, postal: ctx.postal, cof: ctx.cof, cofscheduled: ctx.cofscheduled, idem: ctx.idem, cid: ctx.cid }).then(result => { cardLog('charge', deviceOf(req), ctx, result, { amount: parsed.amount, cid: ctx.cid, via: ctx.cof === 'M' ? 'unattended' : 'attended' }); send(res, 200, offWith1102(ctx, { ok: result.status === 'approved', result, error: result.status !== 'approved' ? (result.message || result.status) : undefined })); });
          return;
        }
        if (action === 'save-card') {
          const token = parsed.token || ctx.token || '';
          if (!token && parsed.present) {
            if (!cptConfiguredFor(store)) { send(res, 200, { ok:false, error:'The card terminal for this store is not set up on the hub yet.' }); return; }
            const _busyS = cptLeaseBusy(store);
            if (_busyS) { send(res, 200, { ok:false, error:'Terminal already in use — ' + (_busyS.dev || 'another station') + ' started a read ' + Math.round((Date.now() - _busyS.at) / 1000) + 's ago.' }); return; }
            const _leaseS = cptLease(req, res, store, deviceOf(req));
            const _doneS = function(code, obj){ cptLeaseSettle(store, _leaseS);
              try { const rr = (obj && obj.result) || {};
                cardLog('save-card', ctx.dev || '', ctx,
                  (obj && obj.ok) ? rr : { status: rr.status || 'error', message: (obj && obj.error) || rr.message || '', brand: rr.brand, last4: rr.last4, ref: rr.ref, respcode: rr.respcode },
                  { via: (ctx.entry === 'keyed' ? 'keyed save' : 'tap save'), cid: ctx.cid }); } catch (e) {}
              if (!_leaseS.gone) send(res, code, obj); };
            if (ctx.entry === 'keyed') {
              cptReadManual(store).then(function(rm){
                if (rm.status !== 'approved' || !rm.token) { _doneS(200, { ok:false, result: rm, error: rm.message || 'Could not read the card' }); return; }
                cpAuthCapture(rm.token, 0, { store: store, capture: 'N', ecomind: 'E', expiry: rm.exp }).then(function(v){
                  if (v.status !== 'approved') { _doneS(200, { ok:false, result: v, error: (v.message || 'Card was declined on a $0 check') }); return; }
                  _doneS(200, { ok:true, result: { status:'approved', token: rm.token, last4: rm.last4, brand: (v.brand || rm.brand || 'Card'), exp: rm.exp } });
                });
              });
              return;
            }
            cptTokenizeCard(store).then(result => _doneS(200, { ok: result.status === 'approved' && !!result.token, result, error: result.status !== 'approved' ? (result.message || 'Could not read the card') : undefined }));
            return;
          }
          if (token) { send(res, 200, { ok:true, result:{ status:'approved', token, last4: ctx.last4 || '', brand: ctx.brand || 'Card', exp: ctx.exp || '' } }); return; }
          send(res, 200, { ok:false, error:'Tap/insert the card on the reader to save it (card-on-file is captured on the terminal, never typed in a browser).' });
          return;
        }
        if (action === 'stored-check') {
          const stoken = parsed.token || ctx.token || '';
          if (!stoken) { send(res, 200, { ok:false, error:'no card token' }); return; }
          cpAuthCapture(stoken, 0, { store: store, capture: 'N', ecomind: ctx.ecomind || 'E',
            expiry: ctx.exp || ctx.expiry, name: ctx.name, postal: ctx.postal,
            cof: ctx.cof, cofscheduled: ctx.cofscheduled })
            .then(result => { cardLog('stored-check', deviceOf(req), ctx, result, { amount:0, cid: ctx.cid, via:'cof ' + (ctx.cof||'') }); send(res, 200, { ok: result.status === 'approved', result,
              sent: { amount:0, capture:'N', cof: ctx.cof || '', cofscheduled: ctx.cofscheduled || '', avs: ctx.postal ? 'zip+name' : (ctx.name ? 'name' : 'none') },
              error: result.status !== 'approved' ? (result.message || result.status) : undefined }); });
          return;
        }
        if (action === 'verify') {
          const vtoken = parsed.token || ctx.token || '';
          const doVerify = function(tok, extra){
            cpVerifyCard(tok, store, (extra && extra.exp) || ctx.exp || ctx.expiry, { ecomind: ctx.ecomind }).then(function(result){
              const out = Object.assign({}, result);
              if (extra && extra.token && !out.token) out.token = extra.token;
              if (extra && extra.last4 && !out.last4) out.last4 = extra.last4;
              send(res, 200, { ok: result.status === 'approved', result: out, error: result.status !== 'approved' ? (result.message || result.status) : undefined });
            });
          };
          if (vtoken) { doVerify(vtoken, {}); return; }
          if (parsed.present) {
            if (!cptConfiguredFor(store)) { send(res, 200, { ok:false, error:'The card terminal for this store is not set up on the hub yet.' }); return; }
            if (ctx.entry === 'keyed') { cptReadManual(store).then(function(rm){ if (rm.status !== 'approved' || !rm.token) { send(res, 200, { ok:false, result: rm, error: rm.message || 'Could not read the card' }); return; } doVerify(rm.token, { token: rm.token, last4: rm.last4, exp: rm.exp }); }); return; }
            cptTokenizeCard(store).then(function(rm){ send(res, 200, { ok: rm.status === 'approved' && !!rm.token, result: rm, error: rm.status !== 'approved' ? (rm.message || 'Could not read the card') : undefined }); });
            return;
          }
          send(res, 200, { ok:false, error:'No card to verify' });
          return;
        }
        if (action === 'link') {
          send(res, 501, { ok:false, error:'CardPointe Hosted Payment Page (pay link) needs your HPP site + webhook URL configured — the last piece to wire once that page is set up.' });
          return;
        }
        if (action === 'refund') {
          const rf = parsed.ref || '';
          if (!rf) { send(res, 200, { ok:false, error:'No original transaction reference to refund against.' }); return; }
          const _ridem = String(parsed.idem || '').trim();
          if (_ridem) {
            const g = idemCheck(_ridem, { amount: parsed.amount, cid: '' });
            if (g.replay) { console.log('  🔑 idempotent replay (refund) for ' + _ridem + ' — returning the first answer, refunding nothing'); send(res, 200, { ok: g.replay.status === 'approved', result: Object.assign({}, g.replay, { idempotentReplay: true }), error: g.replay.status !== 'approved' ? (g.replay.message || g.replay.status) : undefined }); return; }
            if (g.refuse)  { console.log('  🔑 REFUSED refund ' + _ridem + ' — ' + g.refuse.slice(0, 90)); send(res, 200, { ok:false, result: { status:'error', message: g.refuse, idempotentRefusal: true }, error: g.refuse }); return; }
          }
          cpRefund(rf, parsed.amount, store).then(j => { const r = cpNormalize(j);
            try { if (_ridem && r && (r.status === 'approved' || r.status === 'declined')) idemFinish(_ridem, r); } catch (e) {}
            send(res, 200, { ok: r.status === 'approved', result: r, error: r.status !== 'approved' ? (r.message || r.status) : undefined }); });
          return;
        }
        if (action === 'void') {
          const vr = parsed.ref || '';
          if (!vr) { send(res, 200, { ok:false, error:'No original transaction reference to void against.' }); return; }
          cpVoid(vr, store).then(j => { const r = cpNormalize(j); cardLog('void', deviceOf(req), ctx, r, { via:'ref ' + vr }); send(res, 200, { ok: r.status === 'approved', result: r, error: r.status !== 'approved' ? (r.message || r.status) : undefined }); });
          return;
        }
        if (action === 'inquire') {
          const qr = parsed.ref || '';
          if (!qr) { send(res, 200, { ok:false, error:'No transaction reference to look up.' }); return; }
          cpInquire(qr, store).then(j => {
            const st = String((j && (j.setlstat || j.settlestat)) || '').toLowerCase();
            const unsettled = (st === '' || st === 'unsettled' || st.indexOf('queued') >= 0);
            send(res, 200, { ok:true, raw:j, setlstat:st, canVoid:unsettled, mustRefund:!unsettled });
          });
          return;
        }
        if (action === 'cancel') {
          { const inf = _cptInflight[String(store||'')]; if (inf && !inf.done) inf.cancelled = true; }
          cptCancel(store).then(result => send(res, 200, { ok: !!(result && result.ok), result }));
          return;
        }
        send(res, 400, { ok:false, error:'Unknown payment action: ' + action });
        return;
  }
  return { readerFor: readerFor, payAction: payAction, cpConfigured: cpConfigured, cptConfiguredFor: cptConfiguredFor, cpOrderId: cpOrderId, cardLogRead: cardLogRead, runs: _cpRuns, inflight: function () { return _cptInflight; },
    cpAuthCapture: cpAuthCapture, cpVerifyCard: cpVerifyCard, cardLog: cardLog, idemCheck: idemCheck, idemFinish: idemFinish, cpLast4: cpLast4, cpHostOf: cpHostOf, cpForStore: cpForStore,
      idemLook: idemLook, idemWatched: idemWatched, cardResolve: cardResolve, cardSettle: cardSettle, cardHeldList: cardHeldList,   cardHeldFor: cardHeldFor, heldWhere: heldWhere };
}
const SHOP = require('../core/shop');
/* @card @money @hub */
function recoverParts(parts, amountCents) {
  if (!Array.isArray(parts) || !parts.length || parts.length > 50) return null;
  const out = []; let sum = 0;
  for (let i = 0; i < parts.length; i++) { const x = parts[i] || {}, oid = String(x.orderId || ''), c = Number(x.cents), ar = x.ar === true, ob = ar && x.offBal === true, fee = !ar && x.fee === true;
    if ((!oid && !ar && !fee) || (ob && !oid) || oid.length > 64 || !Number.isInteger(c) || c <= 0) return null;
    const r = {}; if (oid) r.orderId = oid; r.cents = c; if (ar) r.ar = true; if (ob) r.offBal = true; if (fee) r.fee = true; out.push(r); sum += c; }
  return sum === Math.round(Number(amountCents) || 0) ? out : null;
}
/* @card @money @hub */
function termRecover(result, amountCents, ctx, store, env) {
  const rec = { ts: Date.now(), ref: result.ref || '', orderid: ctx.cpOrderId || result.orderid || '', amountCents:     Math.round(Number(amountCents) || 0), last4: result.last4 || '', brand: result.brand || 'Card', auth: result.auth || '',
    store: String(store || ''), ctx: { who: ctx.who || '', cid: ctx.cid || '', orderId: ctx.orderId || null, runId: ctx.runId || '', parts: recoverParts(ctx.parts, amountCents) } };
  try { env.fs.appendFileSync(env.path.join(env.dataDir, 'orphan-captures.jsonl'), JSON.stringify(rec) + '\n'); }
  catch (e) { console.log('  💳🚨 could not write orphan-captures.jsonl (' + e.message + ') — ref ' + (rec.ref || '?') + ' is still in card-events'); if (env.onFault) { try { env.onFault('writing a recovered card capture to orphan-captures.jsonl (ref ' + String(rec.ref || '?').slice(0, 40) + ')', e); } catch (_) {} } }
  try { if (env.onRecovered) env.onRecovered(rec); } catch (e) { if (env.onFault) { try { env.onFault('booking a card the bank approved after its window died (ref ' + String(rec.ref || '?').slice(0, 40) + ')', e); } catch (_) {} } }
  console.log('  💳🚨 APPROVED after the window died — $' + (rec.amountCents / 100).toFixed(2) + ' ref ' + (rec.ref || '?') + ' kept in orphan-captures.jsonl; the hub records it');
  return rec;
}
module.exports = { kit: kit, termRecover: termRecover, recoverParts: recoverParts };
