/* @ar @fact @collections — connects accounts to the records, and collecting from a group (src/ar/07-kit.js) */
/* @ar @account @fact */
function v2Stmts(list) { return (list || []).slice(-6).map(function (s) { const x = { at: Math.round(+s.at || 0), cents: Math.round((+s.amt || 0) * 100), end: (s.end == null || s.end === Infinity) ? null : Math.round(+s.end), label: String(s.label || '').slice(0, 60), orderIds: (s.orderIds || []).map(String).filter(function (id) { return id && id.length <= 64; }).slice(0, 300) }; if (s.via === 'email' || s.via === 'print') x.via = s.via; return x; }); }
/* @ar @refund @port — the A/R book's payment rows with each plain refund beside them */
function stmtBacks(L, money) {
  const byId = Object.create(null), rets = Object.create(null), pieces = Object.create(null);
  ((money && money.payments) || []).forEach(function (p) { byId[p.id] = p; });
  ((money && money.returns) || []).forEach(function (r) { const p = byId[r.paymentId]; if (!r.void && r.cents > 0 && p && !p.prepay) (rets[r.paymentId] = rets[r.paymentId] || []).push(r); });
  Object.keys(rets).forEach(function (pid) { const W = moneyM.payRows(byId[pid]), used = W.map(function () { return 0; });
    rets[pid].forEach(function (r) { let owe = r.cents; const put = function (w, i) { const t = Math.min(owe, w.cents - used[i]); if (t > 0) { used[i] += t; owe -= t; if (!r.reversal) (pieces[w.id] = pieces[w.id] || []).push({ at: r.at || 0, cents: t }); } };
      W.forEach(function (w, i) { if (r.orderId && w.orderId === r.orderId) put(w, i); });
      if (r.reversal && !r.orderId) W.forEach(function (w, i) { if (owe > 0 && !w.orderId) put(w, i); });
      W.forEach(function (w, i) { if (owe > 0) put(w, i); }); }); });
  (L || []).forEach(function (e) { const b = e.type === 'payment' && e.rowId ? pieces[e.rowId] : null; if (!b) return;
    e.back = b.reduce(function (t, x) { return t + x.cents; }, 0) / 100; e.backs = b.map(function (x) { return { at: x.at, amt: x.cents / 100 }; }); });
  return L;
}
/* @ar @customer @port */
function v1ArCust(c, money) {
  const x = routeM.v1Cust(c, money); if (!x) return null;
  const n = Number(c.store); x.mainStore = (c.store == null || c.store === '' || !isFinite(n)) ? null : n;
  x.email = c.email || ''; x.address = c.address || ''; x.attn = c.attn || ''; x.spotId = c.spotId || ''; if (c.accountNo) x.accountNo = c.accountNo;   x.acctNum = c.acctNum || ''; x.isAccount = !!c.isAccount; x.billMonthly = !!c.billMonthly; x.lastStatementSent = c.lastStatementSent || 0; if (c.billTo) x.billTo = c.billTo; if (c.mergedInto) x.mergedInto = c.mergedInto;
  if (c.stmtMail) x.stmtMail = true;
  x.stmts = v1Stmts(c.stmts);
  return x;
}
/* @ar @order @port */
function v1ArOrder(o, money) { const x = routeM.v1Order(o, money); x.kind = o.kind || '';     if (o.status !== 'split' && !o.voided && (o.total || 0) > 0 && prepayM.payState(o, money) === 'paid') x.paymentStatus = 'paid'; const mr = money && money.orders && money.orders[o.id], cr1071 = mr ? (mr.roundDown || 0) - (mr.roundUp || 0) : 0; if (cr1071) x.cashRounded = cr1071 / 100;     return x; }
/* @collections @port */
function v1Collection(r) {
  const x = { id: r.id, ts: r.ts, customerId: r.customerId || '', storeId: r.storeId == null ? null : (isFinite(Number(r.storeId)) ? Number(r.storeId) : r.storeId), orderId: r.orderId || '', orderNumber: r.orderNumber || '',
    pieces: r.pieces || 0, amount: (r.cents || 0) / 100, method: r.method || '', reason: r.reason || '', detail: r.detail || '', by: r.by || '', status: r.status };
  if (r.idem) x.idem = r.idem;
  if (r.cpOrder) x.cpOrder = r.cpOrder;
  if (r.reason === 'card-unconfirmed' && r.status !== 'open') x.resolved = true;
  if (r.clearedBy != null) x.clearedBy = r.clearedBy; if (r.clearedAt != null) x.clearedAt = r.clearedAt; if (r.clearedHow != null) x.clearedHow = r.clearedHow;
  return x;
}
/* @ar @email @port */
function kitFor(book, orders, customers, money, till, collections, ctx) {
  const b = book || {}, c0 = ctx || {};
  const settings = { stores: Object.keys(b.stores || {}).map(function (k) { return adminM.v1Store(b.stores[k]); }) };
  if (b.print) settings.print = b.print;
  { const pl = b.stations ? Object.keys(b.stations).map(function (k) { return b.stations[k]; }).filter(function (x) { return x && x.plant && x.store != null && x.store !== ''; })[0] : null; if (pl) settings.plantStore = Number(pl.store); }
  if (b.acctHoldDays != null) settings.acctHoldDays = b.acctHoldDays; settings.billingDay = b.billingDay != null ? b.billingDay : 1;     if (b.statementRun) settings.statementRun = b.statementRun;
  const cs = (customers || []).map(function (c) { return v1ArCust(c, money); }).filter(Boolean).sort(byId), cById = Object.create(null); cs.forEach(function (c) { cById[c.id] = c; });
  const os = (orders || []).map(function (o) { return v1ArOrder(o, money); }).sort(byId), oById = Object.create(null); os.forEach(function (o) { oById[o.id] = o; });
  const pays = reportsM.v1Payments(till, money, oById).slice().sort(byId);
  const state = { params: { arStore: c0.arStore || 'all' } }, w = c0.window || {};
  const stamp0 = Object.create(null), stmts0 = Object.create(null); cs.forEach(function (c) { stamp0[c.id] = c.lastStatementSent || 0; stmts0[c.id] = JSON.stringify(v2Stmts(c.stmts)); }); let run0 = JSON.stringify(settings.statementRun || null);
  const pending = [];
  const recordAccountPayment = function (c, amt, o) { o = o || {}; const cn = Math.round(amt * 100), before = c.balance || 0; c.balance = Math.round((before - amt) * 100) / 100;
    if (o.method === 'Store credit') { const cu = { custId: c.id, cents: cn, note: String(o.note || 'Paid from store credit').slice(0, 200) }; if (o.orderId) cu.orderId = o.orderId; pending.push({ type: 'credit.used', key: c.id, payload: cu }); return { before: before, after: c.balance }; }
    if (o.pushPayment) { const p = { custId: c.id, cents: cn, method: String(o.method || '').toLowerCase() === 'cash' ? 'cash' : 'check', ar: true, note: String(o.note || 'Payment').slice(0, 200) }; if (c0.store != null) p.store = String(c0.store); pending.push({ type: 'payment.taken', key: c.id, payload: p }); }
    else pending.push({ type: 'charge.adjusted', key: c.id, payload: { custId: c.id, cents: cn, reason: String(o.note || 'Credit').slice(0, 200) } });
    return { before: before, after: c.balance }; };
  const DBv = { customers: cs, orders: os, ledger: stmtBacks(routeM.v1Ledger(money), money)  , payments: pays, collections: ((collections && collections.list) || []).map(v1Collection).sort(byId) };
  const flushOrders = function (facts) { os.forEach(function (o) { const ca = Math.round((+o.creditApplied || 0) * 100), was = ca0[o.id] || 0; if (o.creditConsumed && !cc0[o.id] && ca > was) { const d = ca - was; cc0[o.id] = true; ca0[o.id] = ca;
      facts.push({ type: 'charge.posted', key: o.customerId, payload: { custId: o.customerId, cents: d, orderId: o.id, what: (String(o.number || '') + ' — store credit').slice(0, 80) } });
      facts.push({ type: 'credit.used', key: o.customerId, payload: { custId: o.customerId, cents: d, orderId: o.id, note: ('Paid from store credit — ' + (o.number || '')).slice(0, 200) } }); } });
  };
  const saveDB = function () { flushOrders(pending); const facts = pending.splice(0, pending.length);
    (DBv.collections || []).forEach(function (rec) { const orig = collById[rec.id]; if (!orig) return;
      if (rec.status !== orig.status) { orig.status = rec.status; facts.push({ type: 'collection.set', key: rec.id, payload: Object.assign({}, orig, { status: rec.status, clearedBy: String(rec.clearedBy || '—').slice(0, 60), clearedAt: rec.clearedAt || Date.now(), clearedHow: rec.clearedHow || '', src: undefined }) }); }
      else if (Math.round(rec.amount * 100) !== orig.cents || (rec.reason || '') !== (orig.reason || '') || (rec.idem || '') !== (orig.idem || '') || (rec.cpOrder || '') !== (orig.cpOrder || '') || (rec.detail || '') !== (orig.detail || '')) {
        orig.cents = Math.round(rec.amount * 100); orig.reason = rec.reason || ''; orig.detail = String(rec.detail || '').slice(0, 300); if (rec.idem) orig.idem = String(rec.idem).slice(0, 120); else delete orig.idem; if (rec.cpOrder) orig.cpOrder = String(rec.cpOrder).slice(0, 24); else delete orig.cpOrder; if (!orig.reason) delete orig.reason; if (!orig.detail) delete orig.detail;
        facts.push({ type: 'collection.set', key: rec.id, payload: Object.assign({}, orig, { src: undefined }) }); } });
    facts.forEach(function (f) { if (f.payload && f.payload.src === undefined) delete f.payload.src; });
    cs.forEach(function (c) { const set = {}, t = c.lastStatementSent || 0, sj = JSON.stringify(v2Stmts(c.stmts));
      if (t && t !== stamp0[c.id]) { stamp0[c.id] = t; set.lastStatementSent = t; }
      if (sj !== stmts0[c.id] && (c.stmts || []).length) { stmts0[c.id] = sj; set.stmts = JSON.parse(sj); }
      if (Object.keys(set).length) facts.push({ type: 'customer.edited', key: c.id, payload: { custId: c.id, set: set } }); });
    const r = JSON.stringify(settings.statementRun || null); if (r !== run0 && settings.statementRun) { run0 = r; facts.push({ type: 'pricebook.settings.set', key: 'settings', payload: { statementRun: JSON.parse(r) } }); }
    if (facts.length && c0.onSave) c0.onSave(facts); };
  const fetchV2 = function (url, init) { if (!/\/api\/email$/.test(String(url))) return Promise.reject(new Error('not a hub path')); let p = {}; try { p = JSON.parse((init && init.body) || '{}'); } catch (e) {}
    return Promise.resolve(c0.post ? c0.post('/v2/email', p) : { ok: false, error: 'no hub' }).then(function (j) { return { json: function () { return Promise.resolve(j); } }; }); };
  const k = kit({ S: function () { return settings; }, state: state, window: w, isOwner: function () { return !!c0.isOwner; },
    SYNC: { apiBase: c0.post ? 'v2' : '' }, fetch: fetchV2, modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, alert: c0.alert, confirm: c0.confirm, document: c0.document, saveDB: saveDB,
    empName: c0.empName, receiptText: c0.receiptText, go: c0.go, can: c0.can, denyMsg: c0.denyMsg, backBar: c0.backBar,
    printStatementPage: c0.printStatementPage ? function (cid, opts) { c0.printStatementPage(cid, opts); const kc = cById[cid]; if (kc) k.stmtRecordSent(kc, opts || {}, 'print'); } : undefined,
    creditFree: function (c) { return prepayM.creditFree(c.id, money, orders) / 100; }, cpBooked: function (oid) { return !!oid && moneyM.cpPaymentsOf(money, oid).length > 0; },     cardHeldOf: c0.cardHeldOf,     custName: c0.custName, consumeCredit: function () { flushOrders(pending); },
    smsGreetName: c0.smsGreetName, ownerGate: function (m) { if (c0.isOwner) return true; if (c0.toast) c0.toast(m); return false; }, requireDrawer: c0.requireDrawer, drawerCheckedIn: c0.drawerCheckedIn, recordAccountPayment: recordAccountPayment,
    val: function (id) { const e = c0.document && c0.document.getElementById ? c0.document.getElementById(id) : null; return e ? e.value : ''; },
    Date: c0.Date,
    payActive: c0.payActive,
    logEvent: c0.logEvent,
    DB: DBv });
  const ca0 = Object.create(null), cc0 = Object.create(null); os.forEach(function (o) { ca0[o.id] = Math.round((+o.creditApplied || 0) * 100); cc0[o.id] = !!o.creditConsumed; });
  const collById = Object.create(null); ((collections && collections.list) || []).forEach(function (r) { collById[r.id] = Object.assign({}, r); });
  k.saveDB = saveDB;
  k.DB = DBv;
  k.scope = function (s) { state.params.arStore = s || 'all'; }; k.custById = cById; k.orderById = oById; k.coll = collections || { list: [] }; k.sel = w;
  return k;
}
/* @money @customer @ar */
function payerGroups(customers) {
  const by = Object.create(null), out = Object.create(null); (customers || []).forEach(function (x) { if (x && x.id != null) by[x.id] = x; });
  const keep = function (id) { for (let n = 0; n < 10 && by[id] && by[id].mergedInto && by[id].mergedInto !== id; n++) id = by[id].mergedInto; return id; };
  (customers || []).forEach(function (x) { if (!x || x.id == null) return; const k = keep(x.id), c = by[k], p0 = c && c.billTo ? keep(c.billTo) : null, p = (p0 && p0 !== k && by[p0]) ? p0 : k;
    if (String(p) !== String(x.id)) (out[p] || (out[p] = [])).push(String(x.id)); });
  return out;
}
/* @ar @collections @fact — takes exactly what this one order adds to the account off the payer's books, never a penny more, and voids its open chase records */
function clearOrderPlan(k, orderId, x) {
  x = x || {}; const o = k.orderById[orderId]; if (!o) return { arCents: 0, facts: [] };
  const net = Math.max(0, k.orderARnet(o)), cents = Math.round(net * 100), facts = [], c = k.custById[o.customerId], payer = k.billCust(c) || c;
  if (cents > 0 && payer) facts.push({ type: 'charge.adjusted', key: payer.id, payload: { custId: payer.id, cents: cents, reason: ('Removed from A/R — ' + o.number).slice(0, 200), orderId: o.id } });
  ((k.coll && k.coll.list) || []).forEach(function (rec) { if (rec.status === 'open' && rec.orderId === o.id && rec.reason !== 'card-unconfirmed') facts.push({ type: 'collection.set', key: rec.id, payload: Object.assign({}, rec, { status: 'void', clearedBy: String(x.by || '—').slice(0, 60), clearedAt: x.at || Date.now(), clearedHow: 'Removed from A/R', src: undefined }) }); });
  return { arCents: cents, facts: facts };
}
/* @ar @money @collections @fact */
function collectPlan(k, cid, how, x) {
  const S1 = k.arCollectSel(cid), c = k.custById[cid]; x = x || {};
  if (!c || !(S1.total > 0.005)) return { refused: 'Nothing selected to collect' };
  const cents = function (d) { return Math.round((Number(d) || 0) * 100); }, label = how === 'card' ? 'Card' : how === 'check' ? 'Check' : 'Cash';
  const facts = [], pays = [];
  S1.sel.forEach(function (r) {
    const o = r.o, amt = cents(r.take);
    if (r.offBal) facts.push({ type: 'charge.posted', key: cid, payload: { custId: cid, cents: amt, orderId: o.id, what: String(o.number || '').slice(0, 60) + ' — collected' } });
    pays.push(r.offBal ? { custId: cid, cents: amt, method: how, orderId: o.id } : { custId: cid, cents: amt, method: how, orderId: o.id, ar: true, note: ('A/R collected (' + label + ') — ' + (o.number || '')).slice(0, 200) });
    if (amt >= cents(r.open)) ((k.coll && k.coll.list) || []).forEach(function (rec) { if (rec.status === 'open' && rec.orderId === o.id && rec.reason !== 'card-unconfirmed') facts.push({ type: 'collection.set', key: rec.id, payload: Object.assign({}, rec, { status: 'collected', clearedBy: String(x.by || '—').slice(0, 60), clearedAt: x.at || Date.now(), clearedHow: label, src: undefined }) }); });
  });
  if (S1.other > 0.005) pays.push({ custId: cid, cents: cents(S1.other), method: how, ar: true, note: 'A/R collected (' + label + ') — older balance' });
  const fee = how === 'card' ? (x.fee || 0) : 0;
  const cpOf = function () { return { orderid: String((x.cp && x.cp.orderid) || '').slice(0, 24), retref: (x.cp && x.cp.retref) || '', last4: (x.cp && x.cp.last4) || '' }; };
  pays.forEach(function (p) { if (x.store != null) p.store = String(x.store); if (x.checkNo) p.checkNo = String(x.checkNo).slice(0, 40); if (how === 'card') p.cp = cpOf(); facts.push({ type: 'payment.taken', key: cid, payload: p }); });
  if (fee > 0) { facts.push({ type: 'charge.posted', key: cid, payload: { custId: cid, cents: fee, what: 'Card fee' } }); const fp = { custId: cid, cents: fee, method: 'card', cp: cpOf() }; if (x.store != null) fp.store = String(x.store); facts.push({ type: 'payment.taken', key: cid, payload: fp }); }
  facts.forEach(function (f) { if (f.payload && f.payload.src === undefined) delete f.payload.src; });
  return { facts: how === 'card' ? moneyM.oneChargeFacts(facts) : facts, total: cents(S1.total), sel: S1 };
}
module.exports = { clearOrderPlan: clearOrderPlan, kit: kit, kitFor: kitFor, payerGroups: payerGroups, v1ArCust: v1ArCust, v1ArOrder: v1ArOrder, v1Collection: v1Collection, collectPlan: collectPlan, v1Stmts: v1Stmts, v2Stmts: v2Stmts, stmtBacks: stmtBacks };
