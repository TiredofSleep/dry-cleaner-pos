'use strict';
function kit(env) {
  const process = env.process || { env: {}, argv: [] };
const daysArg = process.argv.indexOf('--days');
const DAYS = daysArg > -1 ? +process.argv[daysArg + 1] : +(process.env.DCPOS_ARCHIVE_DAYS || 400);
const BATCH = 500;
const HOLD_DAYS = 90;
const toMs = t => { t = +t || 0; return t > 3e14 ? Math.round(t / 1000) : t; };
/* @archive @order */
function select(db, now) {
  const MINCUST = +(process.env.DCPOS_ARCHIVE_MIN_CUST || 100);
  if (!Array.isArray(db.orders) || !Array.isArray(db.customers) || db.customers.length < MINCUST) {
    return { refused: 'DB read looks implausible (orders:' + (db.orders || []).length + ' customers:' + (db.customers || []).length + ') — refusing' }; }

  const cutoff = now - DAYS * 86400000;
  const orders = db.orders;
  const byId = {}; orders.forEach(o => byId[o.id] = o);

  const blockedBy = {};
  for (const c of (db.collections || [])) {
    if (!c.orderId) continue;
    if (!/resolved|closed|done|written|collected|cleared/i.test(String(c.status || ''))) blockedBy[c.orderId] = 'open collection (' + (c.status || 'open') + ')';
  }
  for (const v of (db.voidRequests || [])) if (v.orderId && /pending/i.test(String(v.status || ''))) blockedBy[v.orderId] = 'pending void request';
  for (const v of (db.refundRequests || [])) if (v.orderId && /pending/i.test(String(v.status || ''))) blockedBy[v.orderId] = 'pending refund request';

  function newestTs(o) {
    let m = 0; for (const f of ['createdAt', 'pickedAt', 'readyAt', 'asmAt', 'deliveredAt']) m = Math.max(m, +o[f] || 0);
    return Math.max(m, toMs(o._t));
  }
  function whyNot(o) {
    if (!/^(PickedUp|Void|Split)$/.test(String(o.status || ''))) return 'status ' + o.status;
    if (o.status === 'PickedUp' && String(o.paymentStatus || '') !== 'paid') return 'PickedUp but ' + (o.paymentStatus || 'unpaid');
    if (newestTs(o) >= cutoff) return 'too recent';
    if (String(o.rackLoc || '').trim()) return 'still claims rack spot ' + o.rackLoc;
    if (blockedBy[o.id]) return blockedBy[o.id];
    if (+o.archiveHold && now - o.archiveHold < HOLD_DAYS * 86400000) return 'restored recently (archiveHold)';
    return null;
  }

  const parent = {}; const find = x => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const union = (a, b) => { if (!byId[a] || !byId[b]) return; a = find(a); b = find(b); if (a !== b) parent[a] = b; };
  orders.forEach(o => parent[o.id] = o.id);
  orders.forEach(o => {
    for (const f of ['parentId', 'splitFrom', 'bagOf']) if (o[f] && byId[o[f]]) union(o.id, o[f]);
    for (const ch of (o.childOrders || [])) if (byId[ch]) union(o.id, ch);
  });
  const fams = {}; orders.forEach(o => (fams[find(o.id)] = fams[find(o.id)] || []).push(o));

  const eligible = [], nearMiss = {};
  for (const root of Object.keys(fams)) {
    const fam = fams[root];
    const reasons = fam.map(o => whyNot(o));
    if (reasons.every(r => r === null)) eligible.push(...fam);
    else {
      if (fam.some((o, i) => reasons[i] !== null && reasons[i] !== 'too recent' && newestTs(o) < cutoff)) {
        for (let i = 0; i < fam.length; i++) if (reasons[i]) nearMiss[reasons[i]] = (nearMiss[reasons[i]] || 0) + 1;
      }
    }
  }
  return { eligible: eligible, nearMiss: nearMiss, cutoff: cutoff, whyNot: whyNot, newestTs: newestTs, blockedBy: blockedBy };
}
/* @archive @log */
function archiveActivity(slice, now) {
    const act = [{ ts: now, type: 'Archive', emp: SHOP.OWNER_FULL, ws: 'archive-pass',
      detail: slice.length + ' settled order(s) older than ' + DAYS + ' days moved to the hub archive (retrievable in Search → 🗄 Archive)' , store: 0 }];
  return act[0];
}
  return { select: select, archiveActivity: archiveActivity, DAYS: DAYS, BATCH: BATCH, HOLD_DAYS: HOLD_DAYS, toMs: toMs };
}
const SHOP = require('../core/shop');
const arM = require('../core/ar'), textsM = require('../core/texts'), readingsOf = require('./readings').readingsOf;
const FEED = 'v1-shadow', JOB_STATION = 'hub-services', MONEY_MOVED = 'money moved on it after it was archived', CHASE_OPENED = 'a chase record was opened on it after it was archived';
const TOUCH_AGGS = { orders: 1, money: 1, collections: 1 };
const CLOSED = /resolved|closed|done|written|collected|cleared/i;

/* @archive @fold — the folds the rule reads, over every fact the hub holds */
function foldsOf(events) { const R = readingsOf(events); return { orders: R.view('orders'), money: R.view('money'), customers: R.view('customers').customers, book: R.view('pricebook'), till: R.view('till'), collections: R.view('collections') }; }
/* @archive @order @money — the orders one fact names */
function namesOf(e, byFact) {
  const p = (e && e.payload) || {}, ids = [];
  if (typeof p.orderId === 'string' && p.orderId) ids.push(p.orderId);
  if (Array.isArray(p.alloc)) p.alloc.forEach(function (a) { if (a && typeof a.orderId === 'string' && a.orderId) ids.push(a.orderId); });
  if (e.type === 'deposit.moved' || e.type === 'credit.earmarkMoved' || e.type === 'rounding.moved') { if (p.from) ids.push(p.from); if (p.to) ids.push(p.to); }
  if (e.type === 'order.bagged' && p.bag && p.bag.orderId) ids.push(p.bag.orderId);
  const ref = p.paymentId || p.chargeId; if (ref && byFact[ref]) byFact[ref].forEach(function (x) { ids.push(x); });
  if ((e.type === 'payment.taken' || e.type === 'charge.posted') && e.id) byFact[e.id] = ids.slice();
  return ids;
}
/* @archive @order @money — each order's _t */
function touches(events) { if (events && events.any && events.money) return events; const w = touchWalk(); readingsOf(events).each(0, null, w.step); return w.done(); }
/* @archive @order @money */
function touchWalk() {
  const any = Object.create(null), money = Object.create(null), byFact = Object.create(null);
  const step = function (e) {
    if (!e || !TOUCH_AGGS[e.aggregate] || e.type === 'order.archived') return;
    const p = e.payload || {}, ids = namesOf(e, byFact);
    let ms = (Number.isInteger(p.happenedAt) && p.happenedAt > 0 && p.happenedAt <= e.at) ? p.happenedAt : (e.station === FEED ? 0 : e.at);
    if (e.type === 'order.voidNoted' && Number.isInteger(p.at) && p.at > 0 && p.at <= e.at && p.at > ms) ms = p.at;
    if (!(ms > 0)) return;
    ids.forEach(function (id) { if (!(any[id] >= ms)) any[id] = ms; if (e.aggregate === 'money' && !(money[id] >= ms)) money[id] = ms; });
  };
  return { step: step, done: function () { return { any: any, money: money }; } };
}
/* @archive @money @ar */
function payStatus(F, list) {
  const out = Object.create(null); if (!list.length) return out;
  const ak = arM.kitFor(F.book, list, F.customers, F.money, F.till, F.collections, {}), DBk = ak.DB, pays = DBk.payments, ledger = DBk.ledger;
  const M = F.money || {}, pre = Object.create(null), spent = Object.create(null), om = M.orders || {};
  (M.payments || []).forEach(function (p) { if (p && p.prepay && p.alloc && Object.keys(p.alloc).length) pre[p.id] = p; });
  (M.creditUses || []).forEach(function (u) { if (u && u.orderId) spent[u.orderId] = (spent[u.orderId] || 0) + (u.cents || 0); });
  const byP = Object.create(null), byL = Object.create(null), put = function (g, oid, r) { (g[oid] = g[oid] || []).push(r); };
  (pays || []).forEach(function (r) { if (!r) return; const pp = pre[r.id];
    if (pp && r.amount > 0) { Object.keys(pp.alloc).forEach(function (oid) { if (pp.alloc[oid] > 0) put(byP, oid, Object.assign({}, r, { orderId: oid, amount: pp.alloc[oid] / 100 })); }); return; }
    if (r.orderId) put(byP, r.orderId, r); });
  (ledger || []).forEach(function (r) { if (r && r.orderId) put(byL, r.orderId, r); });
  try {
    list.forEach(function (o) { const vo = ak.orderById[o.id]; if (!vo) return; DBk.payments = byP[o.id] || []; DBk.ledger = byL[o.id] || [];
      const credit = Math.max(0, (spent[o.id] || 0) - (((om[o.id] || {}).credit) || 0)) / 100;
      const rounded = (((om[o.id] || {}).roundDown) || 0) / 100;
      const open = Math.max(0, ak.orderOpenBalance(vo) - credit - rounded), net = ak.orderARnet(vo); out[o.id] = (open <= 0.004 && net <= 0.004) ? 'paid' : (net > 0.004 ? 'on account' : 'unpaid'); });
  } finally { DBk.payments = pays; DBk.ledger = ledger; }
  return out;
}
/* @archive @order */
function v1ArchOrder(o, t, pay, numOf) {
  const x = { id: o.id, number: o.number, customerId: o.custId, status: textsM.v1Status(o), createdAt: o.receivedAt || 0, pickedAt: o.pickedAt || null, readyAt: o.readyAt || null,
    asmAt: o.assembledAt || null, deliveredAt: o.deliveredAt || null, rackLoc: o.where || '', parentId: o.parentId || null, splitFrom: o.splitFrom || null, bagOf: o.bagOf || null,
    childOrders: (o.childNumbers && o.childNumbers.length) ? o.childNumbers.slice() : (o.childOrders || []).map(numOf).filter(Boolean), archiveHold: o.archiveHold || 0, _t: t || 0 };
  if (x.status === 'PickedUp') x.paymentStatus = pay || 'unpaid';
  return x;
}
/* @archive @order @collections */
function v1Db(F, list, T, pay, numOf) {
  const voidRequests = [], refundRequests = [], pnp = [];
  list.forEach(function (o) {
    if (o.voidReq) voidRequests.push({ orderId: o.id, status: o.voidReq.status });
    if (o.refundReq) { const st = o.refundReq.status, plug = st === 'approved' || st === 'completed'; refundRequests.push({ orderId: o.id, status: plug ? 'pending' : st, v2plug: plug ? st : undefined }); }
    if (o.unpaid && o.unpaid.review === 'pending') pnp.push({ orderId: o.id, orderNumber: o.number || '', status: 'PNP review waiting on the owner', v2plug: 'pnpReview' });
  });
  return { orders: list.map(function (o) { return v1ArchOrder(o, T.any[o.id], pay[o.id], numOf); }), customers: F.customers || [], collections: ((F.collections && F.collections.list) || []).map(arM.v1Collection).concat(pnp),
    voidRequests: voidRequests, refundRequests: refundRequests };
}
/* @archive @money @order */
function whyKept(K, F, list, T, pay, numOf, retiredAt) {
  const db = v1Db(F, list, T, pay, numOf), r = K.select(db, Infinity), out = Object.create(null);
  db.orders.forEach(function (vo, i) { const x = list[i]; let why = r.whyNot(vo); if (!why && (T.money[x.id] || 0) > (retiredAt(x) || 0)) why = MONEY_MOVED; out[x.id] = why || null; });
  return out;
}
const MONEY_WHY = /^PickedUp but on account$|^open collection|^money moved|^a chase record was opened/;
/* @archive @money @shadow — the copy's check */
function holdsFor(F, events, when) {
  const all = (F.orders && F.orders.orders) || [], byId = Object.create(null), out = Object.create(null); all.forEach(function (x) { byId[x.id] = x; });
  const list = Object.keys(when || {}).map(function (id) { return byId[id]; }).filter(Boolean); if (!list.length) return out;
  const K = kit({ process: { env: { DCPOS_ARCHIVE_MIN_CUST: '0' }, argv: [] } }), T = touches(events), numOf = function (id) { return byId[id] ? byId[id].number : null; };
  const pay = payStatus(F, list.filter(function (x) { return !x.voided && x.status === 'pickedup'; }));
  const why = whyKept(K, F, list, T, pay, numOf, function (x) { return +when[x.id] || 0; });
  Object.keys(why).forEach(function (id) { if (why[id] && MONEY_WHY.test(why[id])) out[id] = why[id]; });
  return out;
}
/* @archive @order @money */
function plan(F, events, now, o) {
  o = o || {};
  const days = o.days || 400, minCustomers = o.minCustomers == null ? 100 : o.minCustomers;
  const K = kit({ process: { env: { DCPOS_ARCHIVE_DAYS: String(days), DCPOS_ARCHIVE_MIN_CUST: String(minCustomers) }, argv: [] } });
  const all = (F.orders && F.orders.orders) || [], live = all.filter(function (x) { return !x.archived; }), done = all.filter(function (x) { return !!x.archived; });
  const floor = K.select({ orders: new Array(live.length), customers: F.customers || [] }, now);
  if (floor.refused) return { refused: floor.refused, eligible: [], nearMiss: {}, recheck: [], days: K.DAYS };
  const byId = Object.create(null); all.forEach(function (x) { byId[x.id] = x; });
  const numOf = function (id) { return byId[id] ? byId[id].number : null; }, T = touches(events);
  const pay = payStatus(F, all.filter(function (x) { return !x.voided && x.status === 'pickedup'; }));
  const r = K.select(v1Db(F, live, T, pay, numOf), now);
  if (r.refused) return { refused: r.refused, eligible: [], nearMiss: {}, recheck: [], days: K.DAYS };
  const kept = whyKept(K, F, done, T, pay, numOf, function (x) { return x.archived.at; }), recheck = [];
  done.forEach(function (x) { if (kept[x.id]) recheck.push({ orderId: x.id, number: x.number, why: kept[x.id] }); });
  return { eligible: r.eligible.map(function (x) { return x.id; }), nearMiss: r.nearMiss, recheck: recheck, cutoff: r.cutoff, days: K.DAYS };
}
/* @archive @order */
function indexOrder(ids, byId, now) {
  const byFile = new Map();
  ids.forEach(function (id) { const o = byId[id] || {}, y = new Date(+(o.receivedAt || 0) || now).getFullYear(); if (!byFile.has(y)) byFile.set(y, []); byFile.get(y).push(id); });
  const out = []; byFile.forEach(function (l) { l.forEach(function (id) { out.push(id); }); }); return out;
}
/* @archive @garment @money — THE ONE-TIME SETUP FEE, KEPT */
function feeStamps(list, book, src) {
  const setupM = require('../core/setupfee'), done = Object.create(null), out = [];
  list.slice().sort(function (a, b) { return (a.receivedAt || 0) - (b.receivedAt || 0); }).forEach(function (o) {
    (o.lines || []).forEach(function (l) { const h = String((l && l.hsl) || '').trim().slice(0, 16); if (!h || done[h] || !(l.upcharges || []).some(setupM.isFee)) return;
      const g = book && book.byHsl && book.byHsl.get(h); if (g && g.setupFeeAt) return;
      done[h] = true; out.push({ type: 'garment.setupFee', key: h, payload: { hsl: h, on: true, at: Math.max(1, Math.round(o.receivedAt || o.pickedAt || 1)), order: String(o.number || '').slice(0, 40), src: src } }); });
  });
  return out;
}
/* @archive @hub @switch @storage — the hub's monthly archive job */
function archiveJobFor(o) {
  o = o || {};
  const on = !!o.on, nowMs = o.now || Date.now, minC = o.minCustomers == null ? 100 : o.minCustomers;
  const days = Number(o.days) > 0 ? Math.min(3650, Math.round(Number(o.days))) : 400;
  const batch = o.recordBatch || function (list) { list.forEach(function (x) { o.record(x.type, x.key, x.payload); }); return list.length; };
  const inWindow = function (now) { const t = new Date(now); return t.getDate() === 2 && ((t.getHours() === 3 && t.getMinutes() >= 15) || t.getHours() === 4); };
  const monthOf = function (now) { const t = new Date(now); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0'); };
  const run = function (now, month, W) {
    const events = readingsOf(o.readFacts()), before = events.head(); if (!W) W = { at: 0, walk: touchWalk() };
    events.each(W.at, null, W.walk.step);
    const F = foldsOf(events), P = plan(F, W.walk.done(), now, { days: days, minCustomers: minC });
    if (P.refused) return { month: month, refused: P.refused };
    const K = kit({ process: { env: { DCPOS_ARCHIVE_DAYS: String(days) }, argv: [] } }), src = 'archive:' + month;
    const back = P.recheck.map(function (r) { return { type: 'order.unarchived', key: r.orderId, payload: { orderId: r.orderId, reason: (r.why === MONEY_MOVED ? r.why : 'no longer settled: ' + r.why).slice(0, 200), src: src } }; });
    const byId = Object.create(null); F.orders.orders.forEach(function (x) { byId[x.id] = x; });
    const arc = indexOrder(P.eligible, byId, now).map(function (id) { return { type: 'order.archived', key: id, payload: { orderId: id, run: month, days: days } }; });
    const goBack = new Set(P.recheck.map(function (r) { return r.orderId; }));
    const retired = F.orders.orders.filter(function (x) { return x.archived && !goBack.has(x.id); }).concat(P.eligible.map(function (id) { return byId[id]; }).filter(Boolean));
    const stamps = feeStamps(retired, events.view('garments'), src);
    if (back.length) batch(back);
    if (stamps.length) batch(stamps);
    if (arc.length) batch(arc);
    const lines = [];
    for (let i = 0; i < arc.length; i += K.BATCH) { const a = K.archiveActivity(arc.slice(i, i + K.BATCH), now); lines.push(o.record('audit.logged', 'archive', { job: 'archive', type: a.type, detail: a.detail })); }
    if (back.length) lines.push(o.record('audit.logged', 'archive', { job: 'archive', type: 'Archive', detail: back.length + ' archived order(s) back among the shop\'s orders: no longer settled, or money moved on them after they were archived' }));
    const ev2 = readingsOf(o.readFacts()), held = new Set(), ids = new Set();
    ev2.each(before, null, function (e) { ids.add(e.id);     const p = e.payload || {}; if (e.station !== JOB_STATION) return; if ((e.type === 'order.archived' && p.run === month) || (e.type === 'order.unarchived' && p.src === src)) held.add(e.type + '|' + p.orderId); if (e.type === 'garment.setupFee' && p.src === src) held.add(e.type + '|' + p.hsl); });
    const notHeld = arc.concat(back).concat(stamps).filter(function (f) { return !held.has(f.type + '|' + f.key); }).length + lines.filter(function (e) { return !(e && ids.has(e.id)); }).length;
    const O2 = ev2.view('orders'), arch2 = new Set(O2.orders.filter(function (x) { return x.archived; }).map(function (x) { return x.id; }));
    const stillLive = P.eligible.filter(function (id) { return !arch2.has(id); });
    const out = { month: month, archived: arc.length, unarchived: back.length, feeStamps: stamps.length, nearMiss: P.nearMiss, stillLive: stillLive.length, notHeld: notHeld };
    if (notHeld) { out.claimed = false; return out; }
    if (o.claims) o.claims.set('archive', month); out.claimed = true;
    return out;
  };
  let busy = false;
  /* @archive @hub @clock — one look at the clock */
  async function check(nowArg) {
    const now = nowArg == null ? nowMs() : nowArg;
    if (!on) return 'off';
    if (!inWindow(now)) return 'not the window';
    const month = monthOf(now); if (o.claims && o.claims.get('archive') === month) return 'already ran this month';
    if (busy) return 'busy';
    busy = true;
    try {
      const R = readingsOf(o.readFacts()), W = { at: 0, walk: touchWalk() }, gen = R.gen();
      for (let to = R.head(); W.at < to; to = R.head()) { const upTo = Math.min(to, W.at + 2000); R.each(W.at, upTo, W.walk.step); W.at = upTo; if (W.at < to) await new Promise(function (r) { setImmediate(r); }); }
      return run(now, month, R.gen() === gen ? W : null);
    } finally { busy = false; }
  }
  return { on: on, check: check, days: days };
}
/* @archive @hub @money @switch — THE WATCH */
function moneyWatchFor(o) {
  let n = 0, gen = 0, byFact = null, archPos = null;
  /* @archive @fold — start over */
  const reset = function () { n = 0; byFact = Object.create(null); archPos = Object.create(null); };
  reset();
  /* @archive @hub @money — one look */
  function check() {
    const R = readingsOf(o.readFacts()), to = R.head(); if (to < n || R.gen() !== gen) { reset(); gen = R.gen(); }
    if (to === n) return 0;
    const cand = [];
    R.eachOf(['money', 'collections'], ['order.archived'], n, function (e, i) {
      if (e.aggregate === 'orders') { if (e.payload && e.payload.orderId) archPos[e.payload.orderId] = i; return; }
      const ids = namesOf(e, byFact);
      if (e.aggregate === 'collections' && (e.type !== 'collection.set' || CLOSED.test(String((e.payload || {}).status || '')))) return;
      ids.forEach(function (id) { cand.push({ id: id, i: i, e: e }); });
    });
    n = to;
    if (!cand.length) return 0;
    const at = (o.ordersView ? o.ordersView() : R.view('orders')).archivedAt, out = [], done = new Set();
    cand.forEach(function (c) { if (done.has(c.id) || !at.has(c.id) || !(c.i > (archPos[c.id] == null ? -1 : archPos[c.id]))) return; done.add(c.id);
      out.push({ type: 'order.unarchived', key: c.id, payload: { orderId: c.id, reason: c.e.aggregate === 'money' ? MONEY_MOVED : CHASE_OPENED, src: ('watch:' + c.e.id).slice(0, 120) } }); });
    if (out.length) o.recordBatch(out);
    return out.length;
  }
  return { check: check };
}
module.exports = { kit: kit, foldsOf: foldsOf, namesOf: namesOf, touches: touches, payStatus: payStatus, v1Db: v1Db, holdsFor: holdsFor, plan: plan, indexOrder: indexOrder, feeStamps: feeStamps, archiveJobFor: archiveJobFor, moneyWatchFor: moneyWatchFor, MONEY_MOVED: MONEY_MOVED, CHASE_OPENED: CHASE_OPENED };
