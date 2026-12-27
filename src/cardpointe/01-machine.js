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
