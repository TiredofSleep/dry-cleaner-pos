/* @card @money @collections — connects saved cards to the records (src/cardonfile/05-kit.js) */
/* @card */
function payActiveFor(on) { return on ? { id: 'cardpointe', label: 'CardPointe / Fiserv', present: true, vault: true, link: true, verify: true } : { id: 'manual', label: 'Manual terminal', present: false, vault: false, link: false }; }
/* @card @money */
function arcSameIntent1053(heldKey, key) { const h = String(heldKey || ''), k = String(key || ''), nonce = /\|p\d+$/, cut = function (s) { return s.replace(nonce, ''); };
  return h !== k && h.indexOf('arcollect|') === 0 && k.indexOf('arcollect|') === 0 && nonce.test(h) && nonce.test(k) && cut(h) === cut(k); }
/* @card — a hub answer */
function resultOf(j) {
  if (j && j.ok && j.result) return j.result;
  if (j && j.off) return { status: 'error', message: j.error || 'Card payments are switched off on the hub — nothing was charged. Ask the owner to turn them back on.', off: true, safeRetry: true };
  if (j && j.netFail) return { status: 'error', message: j.error || 'Could not reach the hub', netFail: true };
  if (j && j.ok === false && !j.result) return { status: 'error', message: j.error || j.refused || 'The hub refused the charge — nothing was sent to the card.', notSent: true };
  return (j && j.result && j.result.status) ? j.result : { status: 'error', message: (j && (j.error || j.refused)) || 'Processor not ready' };
}
/* @card @money */
function kitFor(v, ctx) {
  const c0 = ctx || {}, w = c0.window || {}, pending = [], book = (v && v.pricebook) || {};
  const arK = arM.kitFor(book, v.orders, v.customers, v.money, c0.till, c0.collections, { isOwner: !!c0.isOwner, empName: c0.empName, window: w, store: c0.store,
    onSave: function (f) { f.forEach(function (x) { pending.push(x); }); } });
  const DB = arK.DB, cf = v.cards || cardsM.fold([]);
  (DB.customers || []).forEach(function (c) { c.cards = (cf.byCust[c.id] || []).map(cardsM.v1Card); });
  const v2c = Object.create(null); (v.customers || []).forEach(function (c) { v2c[c.id] = c; });
  (DB.customers || []).forEach(function (c) { const x = v2c[c.id]; if (x && x.statementOnly) c.statementOnly = true; });
  const payById = Object.create(null); ((v.money && v.money.payments) || []).forEach(function (p) { payById[p.id] = p; moneyM.payRows(p).forEach(function (w) { payById[w.id] = p; }); });
  (DB.payments || []).forEach(function (p) { const m = payById[p.id]; if (m && m.method === 'card' && m.cp && m.cp.retref) p.ref = m.cp.retref; if (m && m.auto === 'monthly') p.method = 'Card (monthly auto)'; });
  const colls0 = new Set((DB.collections || []).map(function (r) { return r.id; }));
  const snap = Object.create(null); (DB.customers || []).forEach(function (c) { snap[c.id] = JSON.stringify(c.cards); });
  const vaultIds = w.__vaultIds = w.__vaultIds || Object.create(null);
  const store = function () { return c0.store == null ? '1' : String(c0.store); };
  const cents = function (d) { return Math.round((Number(d) || 0) * 100); };
  const idOf = function (k) { return cardsM.cardIdOf(k && k.token) || (k && k.token && vaultIds[k.token]) || ''; };
  const now = function () { return c0.Date ? c0.Date.now() : Date.now(); };
  const cpOf = function (res, card) { const ref = String((res && (res.ref || res.retref)) || ''), pl = w.__payLinkRec;
    const oid = (res && res.orderid) || (pl && pl.orderid && String(pl.ref || '') === ref ? pl.orderid : '');
    return { orderid: String(oid || '').slice(0, 24), retref: ref.slice(0, 40), last4: String((res && res.last4) || (card && card.last4) || '').replace(/\D/g, '').slice(-4) }; };
  /* @card @money */
  const recordAccountPayment = function (c, amt, o) { o = o || {}; amt = Math.round((Number(amt) || 0) * 100) / 100; if (!c || !(amt > 0)) return null;
    const res = o.res || {}, cp = cpOf(res, o.card);
    if (!cp.orderid) { if (c0.toast) c0.toast('⚠ The card answer carried no CardPointe order id — the payment was NOT recorded. A manager should check CardPointe (ref ' + (cp.retref || '—') + ').'); return null; }
    const before = c.balance || 0; let after = Math.round((before - amt) * 100) / 100; if (o.clamp !== false && after < 0) after = 0; c.balance = after;
    const p = { custId: c.id, cents: cents(amt), method: 'card', ar: true, note: String(o.note || 'Account payment').slice(0, 200), store: String(o.takenStore != null ? o.takenStore : (o.storeId != null ? o.storeId : store())), cp: cp };
    if (/monthly auto/i.test(o.method || '')) p.auto = 'monthly';
    pending.push({ type: 'payment.taken', key: c.id, payload: p });
    (DB.ledger = DB.ledger || []).push({ customerId: c.id, type: 'payment', amount: amt, date: now(), note: p.note });
    (DB.payments = DB.payments || []).push({ id: 'new:' + cp.orderid, customerId: c.id, amount: amt, method: o.method || 'Card', date: now(), ref: cp.retref });
    if (c0.eager) saveDB();
    return { before: before, after: after }; };
  /* @card @money */
  const payRow = function (f, res) { const amt = cents(f.amount), cid = f.customerId || ''; if (!cid || !(amt > 0)) return; const cp = cpOf(res); if (!cp.orderid) return;
    pending.push({ type: 'payment.taken', key: cid, payload: { custId: cid, cents: amt, method: 'card', ar: true, note: (f.needsAllocation ? 'Paid by link — NEEDS ALLOCATION' : 'Paid by link').slice(0, 200), store: String(f.storeId != null ? f.storeId : store()), cp: cp } });
    (DB.payments = DB.payments || []).push({ id: 'new:' + cp.orderid, customerId: cid, amount: amt / 100, method: 'Card', date: now(), ref: cp.retref }); };
  /* @card @collections */
  const arCollectRecord = function (cid, S1, label, res, txn, sc) {
    const sel = {}; ((S1 && S1.rows) || []).forEach(function (r) { if (!r.sel) sel[r.o.id] = false; }); if (!(S1 && S1.other > 0.005)) sel.__other = false;
    const was = w.__arcSel; w.__arcSel = sel; let pl;
    try { pl = arM.collectPlan(arK, cid, 'card', { store: store(), by: String((c0.empName && c0.empName()) || 'pay link'), cp: cpOf(res), fee: cents(sc) }); } finally { w.__arcSel = was; }
    if (pl.refused) { if (c0.toast) c0.toast('⚠ ' + pl.refused); return; }
    pl.facts.forEach(function (f) { pending.push(f); });
    (DB.payments = DB.payments || []).push({ id: 'new:' + ((res && res.orderid) || ''), customerId: cid, amount: (pl.total + cents(sc)) / 100, method: 'Card', date: now(), ref: (res && res.ref) || '' }); };
  /* @card */
  const saveDB = function () {
    const facts = [], erased = [];
    (DB.customers || []).forEach(function (c) {
      const nowCards = c.cards || [];
      /* @card */
      nowCards.forEach(function (k0) { const vid = k0 && k0.token && !cardsM.cardIdOf(k0.token) ? vaultIds[k0.token] : ''; if (vid) { delete vaultIds[k0.token]; k0.token = cardsM.handleOf(vid); } });
      if (JSON.stringify(nowCards) === snap[c.id]) return;
      const was = JSON.parse(snap[c.id] || '[]'), wasBy = Object.create(null), nowBy = Object.create(null);
      was.forEach(function (k) { const id = idOf(k); if (id) wasBy[id] = k; }); nowCards.forEach(function (k) { const id = idOf(k); if (id) nowBy[id] = k; });
      Object.keys(nowBy).forEach(function (id) {
        const f = cardsM.faceOfV1(nowBy[id]), old = wasBy[id];
        if (!old) { const p = Object.assign({ custId: c.id, cardId: id }, f); if (!p.addedAt) p.addedAt = now(); facts.push({ type: 'card.added', key: c.id, payload: p }); return; }
        const f0 = cardsM.faceOfV1(old), set = {};
        Object.keys(f).concat(Object.keys(f0)).forEach(function (x) { if (x === 'default' || x in set) return; if (JSON.stringify(f[x]) !== JSON.stringify(f0[x])) set[x] = f[x] == null ? null : f[x]; });
        if (Object.keys(set).length) facts.push({ type: 'card.edited', key: c.id, payload: { custId: c.id, cardId: id, set: set } });
        if (f.default && !f0.default) facts.push({ type: 'card.defaulted', key: c.id, payload: { custId: c.id, cardId: id } });
      });
      Object.keys(wasBy).forEach(function (id) { if (nowBy[id]) return; facts.push({ type: 'card.removed', key: c.id, payload: { custId: c.id, cardId: id, reason: 'Removed from file on the customer card', by: String((c0.empName && c0.empName()) || '—').slice(0, 80) } }); erased.push(id); });
      snap[c.id] = JSON.stringify(nowCards);
    });
    (DB.collections || []).forEach(function (r) { if (colls0.has(r.id)) return; colls0.add(r.id); facts.push({ type: 'collection.set', key: String(r.id).slice(0, 64), payload: routeDoorM.collectionFact(r) }); });
    arK.saveDB();
    pending.splice(0, pending.length).forEach(function (f) { facts.push(f); });
    facts.forEach(function (f) { if (f.payload) Object.keys(f.payload).forEach(function (x) { if (f.payload[x] === undefined) delete f.payload[x]; }); });
    if (facts.length && c0.onSave) c0.onSave(facts);
    if (erased.length && c0.onErase) c0.onErase(erased);
  };
  const on = !!c0.cardsOn, hub = c0.hub || function () { return Promise.resolve({ ok: false, off: true, error: 'Card payments are switched off on the hub — nothing was charged. Ask the owner to turn them back on.' }); };
  /* @card */
  const payChargeToken = function (tok, amt, pctx) {
    const x = Object.assign({}, pctx || {});
    if (!cardsM.cardIdOf(tok) && Number(amt) === 0 && x.capture === 'N') {
      return hub('frame-save', { frameToken: tok, exp: x.exp || x.expiry || '', cvv: x.cvv2 || '', context: { cid: x.cid || '', store: x.store, name: x.name, postal: x.postal } }).then(function (j) {
        const r = resultOf(j); if (r.status === 'approved' && r.cardId) { vaultIds[tok] = r.cardId; r.token = cardsM.handleOf(r.cardId); } return r; });
    }
    delete x.token; return hub('charge', { amount: amt, token: tok, context: x }).then(resultOf).then(function (r) { return lookUpUnclear(r, x); }).then(function (r) { return bookedOnce(r, x); }).then(function (r) { return unclearAtPickup(r, x); }); };
  /* @card @money */
  const LOOK_WAITS = (c0.lookWaits && c0.lookWaits.slice()) || [1000, 2000, 3000, 5000, 8000, 10000, 15000, 15000];
  function lookUpUnclear(r, x) {
    const key = String((x && x.idem) || '');
    if (!key || !k.cardUnclear(r) || (r && r.status === 'unknown')) return Promise.resolve(r);
    const waits = LOOK_WAITS.slice(), sleep = c0.sleep || function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    let nones = 0, resolved = false;
    const settle = function (v) { return Object.assign({}, v, { lookedUp: true }); };
    const again = function () { if (!waits.length) return Promise.resolve(r); return sleep(waits.shift()).then(ask); };
    const ask = function () {
      return Promise.resolve(hub('intent', { idem: key })).then(function (j) {
        const it = j && j.intent;
        if (!it) return again();
        if (it.state === 'approved') return settle(Object.assign({}, (j.result || it.result || {}), { idempotentReplay: true }, it.booked ? { alreadyBooked: true } : {}));
        if (it.state === 'declined') return settle(it.result || { status: 'declined', message: 'declined' });
        if (it.state === 'inflight') return again();
        if (it.state === 'none') { if (++nones < 2) return again(); return settle({ status: 'error', message: 'The charge never reached the hub — the card was NOT charged. Safe to try again.', safeRetry: true, neverSent: true }); }
        if (resolved) return settle(Object.assign({ status: 'unknown', message: it.message || 'Could not confirm with CardPointe whether this charged. Do NOT run the card again.' }, it.orderid ? { orderid: it.orderid } : {}));
        resolved = true;
        return Promise.resolve(hub('resolve', { idem: key })).then(resultOf).then(function (rr) {
          if (rr && rr.fromLookUp && (rr.status === 'approved' || rr.status === 'declined' || rr.safeRetry || rr.status === 'unknown')) return settle(rr);
          return again(); });
      }, function () { return again(); });
    };
    return ask();
  }

  /* @card @money */
  function bookedOnce(r, x) {
    const key = String((x && x.idem) || '');
    if (!r || r.status !== 'approved' || !(r.alreadyBooked || r.bookingNow) || /^delivery\|/.test(key)) return r;
    const out = { status: 'error', cardHeld: true, heldKey: key, orderid: String(r.orderid || ''), ref: String(r.ref || r.retref || '') }; if (r.alreadyBooked) out.alreadyBooked = true; else out.bookingNow = true;
    out.message = k.cardHeldWords(out); return out;
  }
  /* @card @pickup */
  function unclearAtPickup(r, x) {
    if (!/^pickup\|/.test(String((x && x.idem) || '')) || !r || r.status === 'approved' || (r.status === 'declined' && !r.safeRetry)) return r;
    if (r.cardHeld) { k.payHeldModal(r); return new Promise(function () {}); }
    const unk = r.status === 'unknown' || !!r.idempotentRefusal || !!r.netFail;
    k.payUnclearModal(unk ? Object.assign({}, r, { status: 'unknown' }) : r, { who: String((x && x.name) || '') });
    return new Promise(function () {});
  }
  const payVerify = function (pctx) { const x = Object.assign({}, pctx || {}), t = x.token; delete x.token; return hub('verify', { token: t, present: !!x.present, context: x }).then(resultOf); };
  const payStoredCheck = function (tok, pctx) { const x = Object.assign({}, pctx || {}); delete x.token; return hub('stored-check', { token: tok, context: x }).then(resultOf); };
  const payHubV1 = function (action, payload) {
    const p = Object.assign({}, payload || {}); delete p.provider; p.context = Object.assign({}, p.context || {}); if (action === 'save-card' && !p.context.cid && w.__cofCid) p.context.cid = w.__cofCid;
    return hub(action, p).then(function (j) { const r = resultOf(j); if (r && r.cardId) r.token = cardsM.handleOf(r.cardId); return j && j.ok ? { ok: true, result: r } : Object.assign({}, j || {}, { result: r }); }); };
  const site = function () { return { site: (c0.payHub && c0.payHub.site) || '', env: (c0.payHub && c0.payHub.env) || 'uat' }; };
  const k = kit({ DB: DB, S: function () { return { payment: { provider: on ? 'cardpointe' : 'manual', cardpointe: site() } }; }, Date: c0.Date,
    state: c0.state || { params: {}, screen: '' }, window: w, document: c0.document,
    cust: function (id) { const c = arK.custById[id]; return (c && c.mergedInto && arK.custById[c.mergedInto]) || c || null; },
    modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, confirm: c0.confirm, logEvent: c0.logEvent, saveDB: saveDB, empName: c0.empName,
    homeStore: c0.homeStore || function () { return Number(store()) || 1; }, uid: c0.uid, hlcNow: now, val: c0.val, askText: c0.askText, go: c0.go, can: c0.can, denyMsg: c0.denyMsg, customerCard: c0.customerCard,
    payActive: function () { return payActiveFor(on); }, payProviderId: function () { return on ? 'cardpointe' : 'manual'; }, payProviderLabel: function () { return payActiveFor(on).label; },
    paySurcharge: function (due) { const f = book.cardFee; if (!f || !f.enabled) return 0; const pct = Math.min(3, Math.max(0, Number(f.pct) || 0)); return Math.round((Number(due) || 0) * pct) / 100; },
    payChargeToken: payChargeToken, payVerify: payVerify, payStoredCheck: payStoredCheck, paySaveCard: function (pctx) { return payHubV1('save-card', { present: true, context: pctx || {} }).then(function (r) { return r.result; }); }, _payHub: payHubV1,
    payCfg: function () { return { cardpointe: site() }; },
    SYNC: { apiBase: c0.fetch ? 'hub:' : '' }, hubKey: function () { return c0.fetch ? 'tablet' : ''; },
    fetch: function (url, init) { if (!c0.fetch) return Promise.reject(new Error('no hub')); return c0.fetch(String(url).replace(/^hub:/, ''), init); },
    smsToNum: c0.smsToNum, smsGreetName: c0.smsGreetName, billCust: arK.billCust, custOwedNow: function (c) { return arK.custOwedNow(c); }, openCollections: arK.openCollections,
    creditToDebts: function (c) { return arK.creditToDebts(c); }, creditToOrders: c0.creditToOrders, pickupSelected: c0.pickupSelected, pickupDue: c0.pickupDue, pickupArCents: c0.pickupArCents, payStore: c0.payStore, payCardResult: c0.payCardResult,
    recordAccountPayment: recordAccountPayment, payRow: payRow, arCollectSel: arK.arCollectSel, arCollectRecord: arCollectRecord, errNote: c0.errNote, billsMonthly: arK.billsMonthly, autoAllowed: c0.autoAllowed,
      custOnAccount: arK.custOnAccount, arcSeedStmtDefault: arK.arcSeedStmtDefault, acctBilledDue: arK.acctBilledDue,   arReopened: arK.arReopened,
      cardOkAt: c0.cardOkAt || cardOkAtOf(v.money, cf, v.customers),
      heldBilled: arK.heldBilled, cardAlarm: function (a) { a = a || {}; const p = { title: String(a.title || '⚠ CARD ANSWER UNCONFIRMED').slice(0, 80), detail: String(a.detail || '').slice(0, 600), alarm: true }; if (a.cid) p.custId = String(a.cid).slice(0, 64); pending.push({ type: 'money.logged', key: a.cid ? String(a.cid).slice(0, 64) : 'cards', payload: p }); },
    arOpenOrders: arK.arOpenOrders });
  k.saveDB = saveDB; k.DB = DB; k.custById = arK.custById; k.ar = arK;
  return k;
}
let pureKit1049 = null;
/* @card @render */
function warnHtmlOf(card, okAt) { return (pureKit1049 || (pureKit1049 = kit({}))).cardWarnHtml(card, okAt); }
const okIndex1049 = new WeakMap();
/* @card — the last four digits of a card or a card answer, as text */
function last4Of(x) { return String(x == null ? '' : x).replace(/\D/g, '').slice(-4); }
/* @card @money @fold */
function okIndexOf(money) {
  const pays = money && money.payments; if (!pays || typeof pays !== 'object') return null;
  let ix = okIndex1049.get(pays); if (ix) return ix;
  ix = new Map();
  for (let i = 0; i < pays.length; i++) {
    const p = pays[i]; if (!p || p.method !== 'card' || !p.cp || p.custId == null) continue;
    const l4 = last4Of(p.cp.last4), at = Number(p.at) || 0; if ((l4.length !== 4 && l4 !== '') || !(at > 0)) continue;
    const k = String(p.custId) + '|' + l4; if (!(ix.get(k) >= at)) ix.set(k, at);
  }
  okIndex1049.set(pays, ix); return ix;
}
/* @card @money */
function cardOkAtOf(money, cards, customers) {
  const merged = (money && money.merged) || {};
  const root = function (id) { let x = String(id), g = 0; while (merged[x] != null && g++ < 50) x = String(merged[x]); return x; };
  let only = null;
  const onlyCard = function () {
    if (only) return only; only = new Map();
    const billsTo = new Map(); (customers || []).forEach(function (x) { if (x && x.billTo) billsTo.set(String(x.id), String(x.billTo)); });
    const put = function (q, id) { if (!only.has(q)) only.set(q, id); else if (only.get(q) !== id) only.set(q, ''); };
    cards.byId.forEach(function (x) { if (!x || x.custId == null) return;
      const h = root(x.custId), b = billsTo.get(String(x.custId)) || billsTo.get(h); put(h, String(x.id)); if (b && root(b) !== h) put(root(b), String(x.id)); });
    return only;
  };
  return function (card, cid) {
    const ix = okIndexOf(money); if (!ix || !card) return null;
    const held = (card.id != null && cards && cards.byId && typeof cards.byId.get === 'function') ? cards.byId.get(card.id) : null;
    const who = (held && held.custId) || cid; if (who == null || who === '') return null;
    const l4 = last4Of(card.last4); if (l4.length !== 4) return 0;
    const c = (customers || []).find(function (x) { return x && String(x.id) === String(who); }), payer = (c && c.billTo) ? String(c.billTo) : '';
    let ok = ix.get(root(who) + '|' + l4) || 0;
    if (payer) ok = Math.max(ok, ix.get(root(payer) + '|' + l4) || 0);
    if (held) {
      const one = onlyCard(), id = String(card.id);
      if (one.get(root(who)) === id) ok = Math.max(ok, ix.get(root(who) + '|') || 0);
      if (payer && one.get(root(payer)) === id) ok = Math.max(ok, ix.get(root(payer) + '|') || 0);
    }
    return ok;
  };
}
module.exports = { kit: kit, kitFor: kitFor, payActiveFor: payActiveFor, resultOf: resultOf, cardWarnHtml: warnHtmlOf, cardOkAtOf: cardOkAtOf, arcSameIntent1053: arcSameIntent1053 };
