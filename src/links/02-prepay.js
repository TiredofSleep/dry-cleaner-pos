/* @card @money @fold — is a link still good, and what it may pay (src/links/02-prepay.js) */
  /* @money @card @switch — is a prepay link out of date */
  function prepayOutOfDate(rec){ try { return typeof prepayStale !== 'function' || prepayStale(rec) !== false; } catch (e) { console.log('  ⚠ paylink: the prepay guard threw (' + ((e && e.message) || e) + ') — refusing the link'); onFault('the prepay link guard (every prepay link is refused until it runs)', e); return true; } }
  /* @money @card @portal — why a pay link cannot be paid now */
  function paylinkProblem(rec){
    if (!rec) return 'This link is not valid.';
    if (rec.status==='paid') return rec.prepay ? ((rec.snap||[]).length > 1 ? 'These orders are already prepaid — thank you!' : 'This order is already prepaid — thank you!') : 'This balance is already paid — thank you!';
    if (rec.status==='superseded' || rec.status==='cancelled') return 'This link was replaced by a newer one. Please use the most recent link we sent, or call us.';
    if (rec.status==='shop') return 'This link was turned off because a card was run for this at the shop. Nothing was charged here. If you still need to pay, please call us and we\'ll send a new link.';
    if (rec.status==='locked') return LINK_LOCKED;
    if (Date.now() > (rec.exp||0)) return 'This link has expired. Please call us and we\'ll send a new one.';
    if (rec.inflight && Date.now() - rec.inflight < 120000) return 'Your payment is already going through — please wait a moment.';
    if (typeof readerBusyFor === 'function' && readerBusyFor(rec.cid, rec.orderIds || [])) return 'This is being paid at the shop right now, so this link can\'t be used. Nothing was charged.';
    if (rec.prepay) { if (rec.status==='stale' || prepayOutOfDate(rec)) { if (rec.status!=='stale') { rec.status='stale'; rec.staleAt=Date.now(); savePaylinks(); } return 'This link is out of date — please call us. Nothing was charged.'; } return ''; }
    if (rec.status==='stale' || paylinkStale(rec)) { if (rec.status!=='stale') { rec.status='stale'; savePaylinks(); } return 'Your balance changed since this link was sent, so it can\'t be paid here. Nothing was charged — please call us and we\'ll send an updated link.'; }
    return '';
  }
  if (u.indexOf('/api/paylink/info') === 0 && req.method === 'GET') {
    if (!trackRateOk(req)) { send(res, 429, { ok:false, error:'Too many requests - please wait a minute.' }); return; }
    var pq; try { pq = new URL(u, 'http://h').searchParams; } catch(e){ pq = null; }
    var prec = PAYLINKS.filter(function(x){ return x.k === (pq ? String(pq.get('k')||'') : ''); })[0];
    var pbad = paylinkProblem(prec);
    if (pbad) { send(res, 200, { ok:false, error:pbad, paid:!!(prec && prec.status==='paid') }); return; }
    var phost = cpHostOf(cpForStore(prec.store));
    var pcss = 'body{margin:0;font-family:-apple-system,Segoe UI,Arial,sans-serif}input{width:100%;box-sizing:border-box;font-size:17px;padding:13px;border:1px solid #cfd8e3;border-radius:10px;margin:4px 0;-webkit-appearance:none}';
    var pout = { ok:true, name: prec.name||'', amount: prec.amount, fee: prec.fee||0, desc: prec.desc||'', tokenizer: 'https://'+phost+'/itoke/ajax-tokenizer.html?usecvv=true&cardnumbernumericonly=true&formatinput=true&enhancedresponse=true&tokenizewheninactive=true&inactivityto=800&css='+encodeURIComponent(pcss) };
    if (prec.prepay) { pout.prepay = true; pout.orders = (prec.snap||[]).map(function(s){ return String(s.number || ''); }); }
    send(res, 200, pout);
    return;
  }
  if (u === '/api/paylink/submit' && req.method === 'POST') {
    if (!trackRateOk(req)) { send(res, 429, { ok:false, error:'Too many requests - please wait a minute.' }); return; }
    let body=''; req.on('data', c => { body += c; if (body.length > 1e5) req.destroy(); });
    req.on('end', () => {
      let p={}; try { p = JSON.parse(body||'{}'); } catch(e){}
      const rec = PAYLINKS.filter(function(x){ return x.k === String(p.k||''); })[0];
      const token=String(p.token||'').slice(0,120), expiry=String(p.expiry||'').replace(/\D/g,'').slice(0,4), postal=String(p.postal||'').replace(/\D/g,'').slice(0,5);
      const bad = paylinkProblem(rec);
      if (bad) { send(res, 200, { ok:false, error:bad, paid:!!(rec && rec.status==='paid') }); return; }
      if (!token) { send(res, 200, { ok:false, error:'No card was entered.' }); return; }
      if (looksLikePan(token)) { send(res, 200, { ok:false, error:NOT_A_TOKEN }); return; }
      if (expiry.length !== 4) { send(res, 200, { ok:false, error:'Please enter the expiration as MM/YY.' }); return; }
      if (!p.consent) { send(res, 200, { ok:false, error:'Please check the box to authorize this payment.' }); return; }
      if (rec.inflight && Date.now() - rec.inflight < 120000) { send(res, 200, { ok:false, error:'Your payment is already going through — please wait a moment.' }); return; }
      rec.inflight = Date.now(); rec.attempts = (rec.attempts||0) + 1; savePaylinks();
      const opts = { store: rec.store, expiry: expiry, ecomind: 'E', idem: 'paylink|' + rec.k, cid: rec.cid };
      if (postal.length === 5) opts.postal = postal;
      cpAuthCapture(token, rec.amount, opts).then(function(r){
        rec.inflight = 0;
        cardLog('paylink', 'pay link', { store: rec.store }, r, { amount: rec.amount, cid: rec.cid, via: 'link' });
        if (r && r.status === 'approved') {
          rec.status='paid'; rec.paidAt=Date.now(); rec.ref=String(r.ref||r.retref||''); rec.auth=String(r.auth||''); rec.last4=String(r.last4||cpLast4(token)); rec.brand=String(r.brand||'Card'); rec.consentAt=Date.now();
          savePaylinks();
          let booked = null;
          if (rec.prepay && typeof onPaid === 'function') { try { booked = onPaid(rec) || null; } catch (e) { console.log('  💳🚨 paylink: a paid prepay link could not be booked by the hub (' + ((e && e.message) || e) + ') — ref ' + rec.ref); onFault('booking a paid prepay link (ref ' + String(rec.ref || '?').slice(0, 40) + ') — the money was taken', e); } }    
          const ans = { ok:true, amount: rec.amount, last4: rec.last4 }; if (rec.prepay) ans.booked = booked || 'pending';
          send(res, 200, ans); return;
        }
        if (r && (r.status === 'declined' || r.short)) { rec.declines = (rec.declines||0) + 1; if (rec.declines >= LINK_DECLINES_MAX) { rec.status = 'locked'; rec.lockedAt = Date.now(); } }
        savePaylinks();
        const unclear = !!(r && (r.status === 'unknown' || r.idempotentRefusal)), held = !!(r && r.cardHeld);
        send(res, 200, { ok:false, error: unclear ? 'We could not confirm whether your card was charged. Please do NOT pay again — call the shop and we will check it for you.' : held ? 'We could not take this payment just now — a recent payment on your account is still being confirmed. Nothing was charged. Please call the shop.' : (r && r.status === 'declined') ? (rec.status === 'locked' ? 'Your card was declined. ' + LINK_LOCKED : 'Your card was declined. Nothing was charged — you can try another card.') : (r && r.safeRetry && !r.short) ? 'Your card was not charged. You can try again, or call the shop.'
          : ((r && r.message) || 'We could not reach the card processor. Nothing was charged — please try again in a minute.') + ((r && r.short && rec.status === 'locked') ? ' ' + LINK_LOCKED : '') });
      }).catch(function(){ rec.inflight = 0; savePaylinks(); send(res, 200, { ok:false, error:'We could not confirm whether your card was charged. Please do NOT pay again — call the shop and we will check it for you.' }); });
    });
    return;
  }
  if (u === '/api/paylink/pending' && req.method === 'GET') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    send(res, 200, { ok:true, paid: PAYLINKS.filter(function(r){ return r.status==='paid' && !r.resolved && !r.prepay; }).slice(-100).map(function(r){ return { k:r.k, cid:r.cid, amount:r.amount, fee:r.fee||0, ref:r.ref, auth:r.auth, last4:r.last4, brand:r.brand, store:r.store, paidAt:r.paidAt, desc:r.desc||'', orderIds:r.orderIds||null, other:!!r.other }; }) });
    return;
  }
  if (u === '/api/paylink/resolve' && req.method === 'POST') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    let body=''; req.on('data', c => { body += c; if (body.length > 1e5) req.destroy(); });
    req.on('end', () => { let p={}; try { p = JSON.parse(body||'{}'); } catch(e){} const r=PAYLINKS.filter(function(x){ return x.k===p.k; })[0]; if (r) { r.resolved=true; r.resolvedAt=Date.now(); savePaylinks(); } send(res, 200, { ok:true }); });
    return;
  }

    return false;
  }
  return { LINK_DECLINES_MAX: LINK_DECLINES_MAX, linkRoute: linkRoute, cardLinkEmailHtml: cardLinkEmailHtml, payLinkEmailHtml: payLinkEmailHtml, CARDLINK_BASE: CARDLINK_BASE, links: function () { return { card: CARDLINKS, pay: PAYLINKS }; }, saveCardlinks: saveCardlinks, savePaylinks: savePaylinks };
}
const SHOP = require('../core/shop');
const STORES = require('../core/stores');
const nodeFs = require('fs'), nodePath = require('path'), nodeCrypto = require('crypto');
const PAYLINK_LEASE_MS = 120000;
/* @card @portal — o */
function linksFor(o) {
  const send = o.send, now = o.now || Date.now, orderIds = Object.create(null), lease = Object.create(null);
  const deviceOf = function (req) { const t = String((req.headers && (req.headers['x-dcpos-token'] || req.headers['x-dcpos-key'])) || ''); return t && o.hub.allowedDevice ? o.hub.allowedDevice(t) : null; };
  let k = null;
  /* @card @money @error */
  const fault = function (where, e, money) { if (typeof o.onFault !== 'function') return; try { o.onFault(where, e, money !== false); } catch (_) {} };
  /* @card @storage */
  const writeAtomic = function (file, text) { try { writeAtomic0(file, text); } catch (e) { fault('saving ' + nodePath.basename(String(file)) + ' (the card and pay links\' own file)', e, true); throw e; } };
  /* @card @storage — the write itself */
  const writeAtomic0 = function (file, text) {
    let t = text;
    if (k && /card-links\.json$/.test(file)) { vaultLinks(); t = JSON.stringify(k.links().card); }
    if (k && /pay-links\.json$/.test(file)) { k.links().pay.forEach(function (r) { if (r.status === 'paid' && !r.orderid && orderIds[r.k]) r.orderid = orderIds[r.k]; }); t = JSON.stringify(k.links().pay); }
    nodeFs.mkdirSync(nodePath.dirname(file), { recursive: true });
    const tmp = file + '.tmp'; nodeFs.writeFileSync(tmp, t, { mode: 0o600 }); nodeFs.renameSync(tmp, file);
  };
  /* @card — every completed card link whose token is still in memory */
  function vaultLinks() {
    let n = 0;
    (k.links().card || []).forEach(function (r) {
      if (!r || !r.token) return; n++;
      if (r.resolved) { delete r.token; return; }
      const id = String(r.k || '').replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 64); if (!id) { delete r.token; return; }
      if (!o.vault.has(id) && !o.vault.put(id, { token: r.token, exp: r.exp2 || '', custId: r.cid || '', store: r.store == null ? '' : r.store })) {
        r.vaultFailed = true; delete r.token; if (o.notify) o.notify({ kind: 'card-link-lost', note: 'a card a customer added by link could not be kept (the vault did not write) — ask them for a new link' }); return; }
      r.cardId = id; delete r.token;
      const cf = o.cardsFold(); if (cf.byId.has(id)) return;
      const e4 = String(r.exp2 || '').replace(/\D/g, ''), p = { custId: String(r.cid || '').slice(0, 64), cardId: id, brand: String(r.brand || 'Card').slice(0, 20), last4: String(r.last4 || '').replace(/\D/g, '').slice(-4),
        exp: e4.length === 4 ? e4.slice(0, 2) + '/' + e4.slice(2) : '', addedBy: 'customer (by link)', addedAt: r.completedAt || now(), verifiedAt: r.completedAt || now(), consentAt: r.consentAt || now(), default: !((cf.byCust[r.cid] || []).length), via: 'link' };
      if (r.store != null && r.store !== '') p.store = String(r.store).slice(0, 8);
      try { o.record('card.added', p.custId, p); } catch (e) { if (o.notify) o.notify({ kind: 'card-link', note: 'a card added by link is in the vault but its record was refused: ' + e.message }); }
    });
    return n;
  }
  /* @money @collections */
  const readDB = function () {
    const money = aggNow('money'), till = aggNow('till'), orders = aggNow('orders').orders;
    const preCharges = new Set(); (k ? k.links().pay : []).forEach(function (r) { if (r && r.prepay && r.booked === 'prepaid') preCharges.add(cpOrderOf(r)); });
    const pays = money.payments.filter(function (p) { return !(p.cp && p.cp.orderid && preCharges.has(String(p.cp.orderid))); }).map(function (p) { return { customerId: p.custId, orderId: p.orderId || null, amount: p.cents / 100, date: p.at, ref: (p.cp && p.cp.retref) || '' }; })
      .concat((till.rows || []).map(function (r) { return { customerId: r.custId || '', orderId: r.orderId || null, amount: (r.cents || 0) / 100, date: r.at || 0, ref: r.ref || '' }; }));
    return { db: { orders: orders.map(function (x) { return { id: x.id, customerId: x.custId }; }), payments: pays }, __meta: { rev: 0 } };
  };
  const prepayM = require('../core/prepay'), moneyM = require('../aggregates/money');
  const unheld = Object.create(null), told = Object.create(null), later = Object.create(null), whyNot = Object.create(null);    
  let busy = false, sweptAt = null, laterTimer = null, foldMemo = null;
  const LINK_WATCH_MS = 45 * 24 * 3600 * 1000;
  /* @hub @fold — the hub's facts for a reader */
  function hubFacts() { return typeof o.hub.facts === 'function' ? o.hub.facts() : o.hub.master; }
  /* @hub @fold — one aggregate as the hub holds it now */
  function aggNow(agg) { return o.hub.view ? o.hub.view(agg) : require('../aggregates/' + agg).fold(hubFacts()); }
  /* @card @money */
  function cpOrderOf(r) { return String((r && (r.orderid || orderIds[r.k])) || ('PL' + (r && r.k))).slice(0, 24); }
  /* @money @card @fold — what the card link reads */
  function linkFolds() {
    if (o.hub.view) { const m = o.hub.view('money'), ov = o.hub.view('orders'), b = o.hub.view('pricebook'); if (!(foldMemo && foldMemo.m === m && foldMemo.ov === ov && foldMemo.b === b)) foldMemo = { m: m, ov: ov, b: b, F: { money: m, orders: ov.orders, book: b } }; return foldMemo.F; }
    const h = o.hub.head; if (h != null && foldMemo && foldMemo.head === h) return foldMemo.F;
    const ev = hubFacts(), F = { money: moneyM.fold(ev), orders: require('../aggregates/orders').fold(ev).orders, book: require('../aggregates/pricebook').fold(ev) }; foldMemo = h != null ? { head: h, F: F } : null; return F;
  }
  /* @money @card @pickup — the card link's plan for these orders on what the hub holds now */
  function prepayPlan(cid, ids, F) { F = F || linkFolds(); const by = Object.create(null); F.orders.forEach(function (x) { by[x.id] = x; }); return prepayM.linkPlan(String(cid || ''), (ids || []).map(function (id) { return by[id] || null; }), F.money, F.orders, F.book.cardFee); }
  /* @money @card @split — the link's plan worked out NOW on its orders as the link made them, each followed into the bags assembly carved off it since */
  function prepayNow(rec, F) { F = F || linkFolds(); return prepayM.linkNow(String(rec.cid || ''), rec.snap || [], F.money, F.orders, F.book.cardFee); }
  /* @money @card — '' when the plan worked out now */
  function prepayMoved(rec, N) {
    const pl = N && N.plan; if (!pl || pl.refused) return (pl && pl.refused) || 'the plan could not be worked out';
    const s0 = rec.snap || []; if (!s0.length || s0.length !== pl.snap.length) return 'the orders on the link changed';
    let tolAll = 0;
    for (let i = 0; i < s0.length; i++) { const a = s0[i], b = pl.snap[i], n = String(b.number || b.id), tol = 2 * ((N.bags && N.bags[i]) || 0); tolAll += tol;
      if (a.id !== b.id) return 'the orders on the link changed';
      if (Math.abs((a.total || 0) - (b.total || 0)) > tol) return 'order ' + n + ' was re-priced';
      if (Math.abs((a.open || 0) - (b.open || 0)) > tol) return 'what order ' + n + ' owes changed';
      if (Math.abs((a.credit || 0) - (b.credit || 0)) > tol) return 'the store credit on order ' + n + ' changed'; }
    const off = Math.abs(pl.total - (Number(rec.amount) || 0));
    if (tolAll ? off > tolAll + 1 : (off !== 0 || pl.fee !== (rec.fee || 0))) return 'it works out at $' + (pl.total / 100).toFixed(2) + ' now, not the link\'s $' + ((Number(rec.amount) || 0) / 100).toFixed(2);
    return '';
  }
  /* @money @card @switch — the guard before any charge */
  function prepayStale(rec) {
    try { const why = prepayMoved(rec, prepayNow(rec)); if (why) console.log('  ⚠ paylink ' + rec.k + ' is out of date: ' + why + ' — nothing charged'); return !!why; }
    catch (e) { console.log('  ⚠ paylink ' + rec.k + ': the guard could not run (' + ((e && e.message) || e) + ') — refused, nothing charged'); fault('the prepay link guard (the link is refused until it runs)', e, true); return true; }
  }
