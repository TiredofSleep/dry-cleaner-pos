/* @card @refund @money — connects pickup to the records, and refunds (src/pickup/06-kit.js) */
  /* @card */
  if (c0.cards) (DB.customers || []).forEach(function (c) { c.cards = (c0.cards.byCust[c.id] || []).map(cardsM.v1Card); });
  const okAt1049 = c0.cardOkAt || cofM.cardOkAtOf(v.money, c0.cards || v.cards, v.customers);
  /* @card @render */
  const warn1049 = function (card) { return cofM.cardWarnHtml(card, function () { return okAt1049(card); }); };
  const snap = Object.create(null); DB.orders.forEach(function (x) { snap[x.id] = { later: !!x.laterPickup, ups: JSON.stringify(x.orderUpcharges || []), credit: x.creditApplied || 0, pay: x.paymentStatus || '', st: x.status || '' }; });
  const n0 = DB.orders.length;
  const store = function () { return c0.store == null ? '1' : String(c0.store); };
  const cents = function (d) { return Math.round((Number(d) || 0) * 100); };
  /* @card — a card collection */
  const cardCp = function (method, res, card) { if (!/card/i.test(method || '')) return null; return { orderid: String((res && res.orderid) || '').slice(0, 24), retref: String((res && (res.ref || res.retref)) || '').slice(0, 40), last4: String((res && res.last4) || (card && card.last4) || '').replace(/\D/g, '').slice(-4) }; };
  const recordAccountPayment = function (c, amt, o) { o = o || {}; const cn = cents(amt), before = c.balance || 0; c.balance = Math.round((before - amt) * 100) / 100;
    const cp = o.pushPayment !== false ? cardCp(o.method, o.res, o.card) : null; if (cp && !cp.orderid) { if (c0.toast) c0.toast('⚠ The card answer carried no CardPointe order id — the payment was NOT recorded. A manager should check CardPointe.'); return { before: before, after: before }; }
    if (o.pushPayment !== false) { const p = { custId: c.id, cents: cn, method: cp ? 'card' : /check/i.test(o.method || '') ? 'check' : 'cash', ar: true, note: String(o.note || 'Account payment').slice(0, 200), store: store() }; if (cp) p.cp = cp; if (o.orderId) p.orderId = o.orderId; pending.push({ type: 'payment.taken', key: c.id, payload: p }); }
    else { const a = { custId: c.id, cents: cn, reason: String(o.note || 'Credit').slice(0, 200) }; if (o.orderId) a.orderId = o.orderId; pending.push({ type: 'charge.adjusted', key: c.id, payload: a }); }
    return { before: before, after: c.balance }; };
  /* @money @refund */
  const payRow = function (f, res) {
    if (f.reversalOf) { const pid = f.reversalOf, p = payById[pid]; if (!p) { if (c0.toast) c0.toast('⚠ That payment is not one the shop\'s records hold — the reversal was NOT recorded. Ask the owner.'); return; }
      const led = (DB.ledger || []).filter(function (l) { return l && l.reversalOf === pid; }).slice(-1)[0], why = String((led && led.note) || 'Reversed').slice(0, 200), amt = Math.abs(cents(f.amount));
      if (/void$/i.test(f.method || '')) (rev.whole && rev.pid === pid ? chargeParts(pid) : [p]).forEach(function (x) { pending.push({ type: 'payment.voided', key: x.custId, payload: { paymentId: x.id, reason: why, reversal: true, store: store() } }); });   /* @card */
      else { const pl = { paymentId: p.id, cents: amt, reason: why, reversal: true, store: store() }, w = rowOf(pid); if (p.rows && w && w.orderId) pl.orderId = w.orderId;
        if (res && (res.ref || res.retref)) pl.cp = { retref: String(res.ref || res.retref).slice(0, 40) }; pending.push({ type: 'payment.refunded', key: p.custId, payload: pl }); }
      return; }
    const cid = f.customerId || '', amt = cents(f.amount); if (!cid || !(amt > 0)) return; const o = f.orderId ? arK.orderById[f.orderId] : null;
    const cp = cardCp(f.method, res, arguments[2]); if (cp && !cp.orderid) { if (c0.toast) c0.toast('⚠ The card answer carried no CardPointe order id — the payment was NOT recorded. A manager should check CardPointe.'); return; }
    pending.push({ type: 'charge.posted', key: cid, payload: { custId: cid, cents: amt, orderId: f.orderId || undefined, what: (String((o && o.number) || '').slice(0, 60) + ' — collected').slice(0, 80) } });
    const pt = { custId: cid, cents: amt, method: cp ? 'card' : /check/i.test(f.method || '') ? 'check' : 'cash', orderId: f.orderId || undefined, store: store() }; if (cp) pt.cp = cp;
    pending.push({ type: 'payment.taken', key: cid, payload: pt });
  };
  /* @card @money @refund — THE REVERSAL IN FLIGHT */
  const rev = { pid: null, whole: false };
  const escA = function (s) { return String(s == null ? '' : s).replace(/[^A-Za-z0-9_\-.:/]/g, ''); };
  const dol = function (c) { return '$' + ((Number(c) || 0) / 100).toFixed(2); };
  /* @card @money — every live part of the card charge a payment belongs to */
  const chargeParts = function (pid) { const p = payById[pid]; if (!p) return []; if (!(p.method === 'card' && p.cp && p.cp.orderid)) return [p];
    return ((v.money && v.money.payments) || []).filter(function (x) { return x.method === 'card' && x.cp && String(x.cp.orderid) === String(p.cp.orderid) && !x.voided; }); };
  /* @card @money */
  const rowOf = function (pid) { const p = payById[pid]; if (!p) return null; const ws = moneyM.payRows(p), w = ws.filter(function (x) { return x.id === pid; })[0] || ws[0];
    return { id: w.id, custId: p.custId, cents: w.cents, refunded: w.row ? w.row.refunded : (p.refunded || 0), orderId: w.orderId }; };
  /* @card @money */
  const chargeRows = function (pid) { return chargeParts(pid).reduce(function (a, x) { return a.concat(moneyM.payRows(x).map(function (w) { return rowOf(w.id); })); }, []); };
  /* @card @money — the card account that took a payment */
  const midStoreOf = function (pid, st) { const p = payById[pid]; if (p && p.cp && p.cp.store != null) return String(p.cp.store); if (p && p.store != null) return String(p.store); return String(st != null ? st : store()); };
  const askHub = function (action, body) { return c0.pay ? c0.pay(action, body) : Promise.resolve({ ok: false, error: 'no card path' }); };
  const resOf = function (j) { return (j && j.result) || { status: 'error', message: (j && j.error) || 'no answer' }; };
  const later = function (ms) { return new Promise(function (r) { (c0.setTimeout || setTimeout)(r, ms); }); };
  /* @card @refund */
  const settle = function (action, body, tries) { return askHub(action, body).then(function (j) { if (j && j.off) rev.off = true;
    if (!(j && j.netFail)) { const r = resOf(j); if (r.idempotentRefusal && tries > 1) return later(1500).then(function () { return settle(action, body, tries - 1); }); return r.idempotentRefusal ? { status: 'unknown', message: r.message } : r; }
    return tries > 1 ? later(600).then(function () { return settle(action, body, tries - 1); }) : { status: 'unknown', message: 'Could not hear back from the card processor' }; }); };
  /* @card @refund @audit */
  const unclear = function (kind, p, why) {
    const cid = p ? p.custId : '', amt = p ? p.cents - (p.refunded || 0) : 0;
    if (c0.onSave && cid) c0.onSave([{ type: 'audit.card', key: cid, payload: { type: 'Payment reversal UNCONFIRMED', detail: ('The ' + kind + ' of ' + dol(amt) + ' · ref ' + ((p && p.cp && p.cp.retref) || '—') + ' — ' + (why || 'no answer from the card processor') + '. Nothing was recorded; check the card events or CardPointe before trying again.').slice(0, 600), custId: cid, cents: amt } }]);
    if (c0.modal) c0.modal('<h2>💳↩ Not confirmed</h2><div class="panel"><p><b>Could not hear back from the card processor</b> — the ' + kind + ' of ' + dol(amt) + ' may or may not have gone through.</p><p class="muted">Nothing was recorded here. <b>Do not try it again</b> until the card events or CardPointe show what happened.</p></div><div class="row end"><button class="btn" onclick="closeModal()">Close</button></div>');
    return new Promise(function () {});
  };
  /* @card @refund */
  const refuseVoidPart = function (parts, p) {
    const tot = parts.reduce(function (s, x) { return s + x.cents - (x.refunded || 0); }, 0), cid = escA(p.custId), pid = escA(p.id);
    if (c0.modal) c0.modal('<h2>💳↩ Not voided</h2><div class="panel"><p>This card charge paid <b>' + parts.length + ' orders</b> (' + dol(tot) + ' in all). A void cancels the <b>whole</b> charge — every order on it — so it is not sent for one part.</p><p class="muted">Nothing was sent; no money moved.</p>' +
      '<div class="row mid" style="margin-top:8px;gap:8px"><button class="btn" onclick="payReverseGo(\'' + cid + '\',\'' + pid + '\',false)">↩ Refund this part (' + dol(p.cents - (p.refunded || 0)) + ')</button><button class="btn danger" onclick="payReverseWhole(\'' + cid + '\',\'' + pid + '\')">↩ Void the WHOLE charge (' + dol(tot) + ')</button></div>' +
      '<p class="muted" style="font-size:13px">A refund of one part goes through once the charge has settled (overnight).</p></div><div class="row end"><button class="btn" onclick="closeModal()">Close</button></div>');
    return new Promise(function () {});
  };
  /* @card @refund */
  const revInquire = function (ref, st) { return askHub('inquire', { ref: ref, store: midStoreOf(rev.pid, st) }).then(function (j) { return j || { ok: false }; }); };
  const revVoid = function (ref, st) {
    const p = payById[rev.pid], parts = chargeRows(rev.pid);
    if (p && parts.length > 1 && !rev.whole) return refuseVoidPart(parts, rowOf(rev.pid));
    const body = { ref: ref, store: midStoreOf(rev.pid, st), idem: 'void|' + String(rev.pid || ref) };
    return settle('void', body, 3).then(function (r) {
      if (r.status !== 'unknown') return r;
      return askHub('inquire', { ref: ref, store: body.store }).then(function (q) {
        if (q && q.ok && /void/i.test(String(q.setlstat || ''))) return { status: 'approved', ref: ref, message: 'CardPointe shows it voided' };
        return unclear('void', p, r.message); });
    });
  };
  const revRefund = function (ref, cn, o) {
    const p = payById[rev.pid];
    const body = { ref: ref, amount: cn, store: midStoreOf(rev.pid, o && o.store), idem: 'reverse|' + String(rev.pid || ref) + '|' + cn + '|' + (p ? (p.refunded || 0) : 0) };
    return settle('refund', body, 3).then(function (r) { return r.status === 'unknown' ? unclear('refund', p, r.message) : r; });
  };
  /* @card @refund @audit */
  const revLog = function (type, detail) {
    const p = rev.pid ? payById[rev.pid] : null;
    if (p && type === 'Payment reversal FAILED' && !rev.off) pending.push({ type: 'audit.card', key: p.custId, payload: { type: type, detail: String(detail || '').slice(0, 600), custId: p.custId, cents: Math.max(0, p.cents - (p.refunded || 0)) } });
    if (c0.logEvent) c0.logEvent(type, detail);
  };
  const rateOf = function (st) { const s = book.stores && book.stores[String(st)]; return s ? s.taxRate : null; };
  const saveDB = function () {
    const facts = [];
    DB.orders.slice(n0).forEach(function (child) {
      const parent = child.splitFrom ? DB.orders.filter(function (x) { return x.number === child.splitFrom; })[0] : null, po = parent ? v2o[parent.id] : null;
      if (!po) { if (c0.toast) c0.toast('⚠ The split could not be matched to its ticket — nothing was recorded'); return; }
      const ids = (child.lines || []).map(function (l) { return l.id; }), idxs = [];
      (po.lines || []).forEach(function (l, i) { if (ids.indexOf(lineIdOf(l, i)) >= 0) idxs.push(i); });
      const plan = splitM.splitPlan(po, idxs, { mode: 'finished', why: 'Held for a later pickup', promise: child.promise, newId: child.id, number: child.number, rate: rateOf(po.store), today: child.promise, money: v.money });
      if (plan.refused || plan.ask || !plan.finished) { if (c0.toast) c0.toast('⚠ ' + (plan.refused || 'Only a finished (ready) ticket is split for a later pickup') + ' — nothing was recorded'); DB.orders.splice(DB.orders.indexOf(child), 1); return; }
      plan.facts.forEach(function (f) { if (f.type === 'order.received' && f.key === child.id) f.payload.promise = child.promise; facts.push(f); });
      facts.push({ type: 'order.set', key: child.id, payload: { orderId: child.id, set: { laterPickup: true } } });
    });
    DB.orders.slice(0, n0).forEach(function (x) {
      const s0 = snap[x.id], o = v2o[x.id]; if (!s0 || !o) return;
      if (x.status === 'Ready' && s0.st !== 'Ready' && x.rackLoc && String(x.rackLoc).trim()) { const rp = { orderId: x.id, where: String(x.rackLoc).trim().slice(0, 40) }; if (rp.where === 'AT COUNTER') rp.note = 'sold from hand'; facts.push({ type: 'order.ready', key: x.id, payload: rp }); s0.st = 'Ready'; }
      if (!!x.laterPickup !== s0.later) { facts.push({ type: 'order.set', key: x.id, payload: { orderId: x.id, set: { laterPickup: !!x.laterPickup } } }); s0.later = !!x.laterPickup; }
      const ups = JSON.stringify(x.orderUpcharges || []);
      if (ups !== s0.ups) {
        const was = JSON.parse(s0.ups), rate = rateOf(o.store), draft = pricing.draftFromOrder(o);
        if (rate == null) { if (c0.toast) c0.toast('⚠ No sales tax for this store in the price book — the discount was NOT recorded'); return; }
        (x.orderUpcharges || []).slice(was.length).forEach(function (u) { const d = { name: String(u.name || 'Discount').slice(0, 80), basis: 'flat', cents: cents(u.amt) }; if (u.reason) d.reason = String(u.reason).slice(0, 200); draft.orderUpcharges.push(d); });
        facts.push({ type: 'order.detailed', key: x.id, payload: Object.assign({ orderId: x.id }, pricing.repriceKeep(o, draft, rate).payload) }); s0.ups = ups;
      }
      if ((x.creditApplied || 0) === 0 && s0.credit > 0) {
        const em = v.money && v.money.earmarks && v.money.earmarks[x.id], undrawn = em ? em.cents - em.drawn : 0;
        if (undrawn > 0) facts.push({ type: 'credit.earmarkReleased', key: em.custId, payload: { custId: em.custId, orderId: x.id, cents: undrawn, reason: 'discount at pickup — applied again at checkout' } });
        s0.credit = 0;
      }
    });
    DB.orders.slice(0, n0).forEach(function (x) { const s0 = snap[x.id]; if (!s0 || x.paymentStatus !== 'waived' || s0.pay === 'waived') return; s0.pay = 'waived';
      if (pending.some(function (f) { return f.type === 'charge.adjusted' && f.payload.orderId === x.id; })) return;
      const rec = (DB.collections || []).filter(function (r) { return r.orderId === x.id && r.clearedHow === 'Waived'; }).slice(-1)[0], cn = rec ? cents(rec.amount) : 0, cid = x.customerId; if (!(cn > 0) || !cid) return;
      facts.push({ type: 'charge.posted', key: cid, payload: { custId: cid, cents: cn, orderId: x.id, what: (String(x.number || '') + ' — written off').slice(0, 80), onAccount: true } });
      facts.push({ type: 'charge.adjusted', key: cid, payload: { custId: cid, cents: cn, orderId: x.id, reason: 'Written off — Waive' } }); });
    arK.saveDB();
    pending.splice(0, pending.length).forEach(function (f) { facts.push(f); });
    facts.forEach(function (f) { if (f.payload) Object.keys(f.payload).forEach(function (k) { if (f.payload[k] === undefined) delete f.payload[k]; }); });
    if (facts.length && c0.onSave) c0.onSave(facts);
  };
  const k = kit({ DB: DB, S: function () { return { stores: Object.keys(book.stores || {}).map(function (id) { const s = book.stores[id]; return { id: Number(s.storeId), name: s.name, tax: s.taxRate }; }) }; },
    state: c0.state || { params: {}, screen: '' }, window: w, document: rcptDoc(c0.document, w), isOwner: function () { return !!c0.isOwner; }, settler1056: function () { return !!c0.isOwner || !!c0.mgr1056; }, can: c0.can, toast: c0.toast, denyMsg: c0.denyMsg, modal: c0.modal, closeModal: c0.closeModal, go: c0.go, render: c0.render,
    saveDB: saveDB, logEvent: revLog, empName: c0.empName, uid: c0.uid, askText: c0.askText, val: c0.val,
    cust: function (id) { const c = arK.custById[id]; return (c && c.mergedInto && arK.custById[c.mergedInto]) || c; }, order: function (id) { return arK.orderById[id] || DB.orders.filter(function (o) { return o.id === id; })[0]; },
    billCust: arK.billCust, custOnAccount: arK.custOnAccount, billsMonthly: arK.billsMonthly, acctOnHold: arK.acctOnHold, acctOldestUnpaidDays: arK.acctOldestUnpaidDays, arOpenOrders: arK.arOpenOrders, pnpOwedRows: arK.pnpOwedRows, custExtraMap: arK.custExtraMap  , heldBilled: arK.heldBilled, collectionHeldCap: arK.collectionHeldCap, arDaysOverdue: arK.arDaysOverdue, owedLists: arK.owedLists, collectionOwedNow: arK.collectionOwedNow, collectionOwedAll: arK.collectionOwedAll,
    creditToDebts: function (c) { return arK.creditToDebts(c); }, requireDrawer: c0.requireDrawer,
    cpPaymentsOf: function (orderid) { return moneyM.cpPaymentsOf(v.money, orderid); },
    heldAlarm: function (a) { a = a || {}; const p = { title: String(a.title || '⚠ CARD ANSWER').slice(0, 80), detail: String(a.detail || '').slice(0, 600), alarm: true }; if (a.cid) p.custId = String(a.cid).slice(0, 64); pending.push({ type: 'money.logged', key: a.cid ? String(a.cid).slice(0, 64) : 'cards', payload: p }); },     recordAccountPayment: recordAccountPayment, payRow: payRow, homeStore: function () { return Number(store()) || 1; },
    genOrderNumber: function (sid) { return c0.number ? c0.number(sid) : ''; }, printBagInvoice: function (o) { if (o && c0.printBagInvoice) c0.printBagInvoice(o.id); },
    payInquire: revInquire, payVoidTxn: revVoid, payRefund: revRefund,   /* @card */
    empByPin: function () { return c0.empByPin ? c0.empByPin() : null; }, backBar: c0.backBar, printText: c0.printText, customerCard: c0.customerCard, readyHold: c0.readyHold, readyTextSend: c0.readyTextSend, rackManual: c0.rackManual, custMatches: c0.custMatches,        
    payActive: c0.payActive, paySurcharge: c0.paySurcharge, cardWarnHtml: warn1049, cardIntent: function (idem) { return askHub('intent', { idem: idem }); }, chargeGuard: c0.chargeGuard, chargeSavedCard: c0.chargeSavedCard, idemKey: c0.idemKey,   /* @card — the saved card */
    receiptText: function (o) { const vo = o && v2o[o.id], pk = printM.kitFor(book, v.customers), vc = (v.customers || []).filter(function (c) { return vo && c.id === vo.custId; })[0]; return vo ? pk.receiptText(printM.v1Order(vo), printM.v1Cust(vc), null) : ''; } });    
  /* @card @refund */
  const ask0 = k.payReverseAsk, run0 = k.payReverseRun;
  k.payReverseAsk = function (cid, pid) { rev.pid = pid; rev.whole = false; return ask0(cid, pid); };
  k.payReverseRun = function (cid, pid, asVoid) { rev.pid = pid; rev.whole = !!(c0.whole && asVoid);
    if (rev.whole) { const ps = chargeParts(pid), row = (DB.payments || []).filter(function (x) { return x.id === pid; })[0]; if (row && ps.length > 1) row.amount = ps.reduce(function (t, x) { return t + x.cents; }, 0) / 100; }
    return run0(cid, pid, asVoid); };
  /* @pickup @split @money */
  const splitDo0 = k.pickupSplitDo;
  k.pickupSplitDo = function (oid) {
    const po = v2o[oid], o1 = DB.orders.filter(function (x) { return x.id === oid; })[0], doc = c0.document;
    if (po && o1 && doc && doc.getElementById) {
      const left = [], idxs = []; (o1.lines || []).forEach(function (l, i) { const b = doc.getElementById('pk' + i); if (!(b && b.checked)) left.push(l.id); });
      (po.lines || []).forEach(function (l, i) { if (left.indexOf(lineIdOf(l, i)) >= 0) idxs.push(i); });
      if (idxs.length && idxs.length < (o1.lines || []).length) {
        const plan = splitM.splitPlan(po, idxs, { mode: 'finished', why: 'Held for a later pickup', promise: new Date().toISOString().slice(0, 10), newId: '(split)', number: '(split)', rate: rateOf(po.store), today: new Date().toISOString().slice(0, 10), money: v.money });
        if (plan.refused || plan.ask || !plan.finished) { if (c0.toast) c0.toast('⚠ ' + (plan.refused || 'Only a finished (ready) ticket is split for a later pickup') + ' — nothing was recorded'); return; }
      }
    }
    return splitDo0(oid); };
  k.saveDB = saveDB; k.DB = DB; k.ar = arK; k.custById = arK.custById; k.orderById = arK.orderById;
  k.billCust = arK.billCust; k.custOnAccount = arK.custOnAccount; k.billsMonthly = arK.billsMonthly; k.acctOnHold = arK.acctOnHold; k.acctOldestUnpaidDays = arK.acctOldestUnpaidDays;
  /* @order @log @render */
  k.orderHistoryOf = function (oid, rows, stamps) {
    const vo = arK.orderById[oid]; if (!vo) return '';
    w.__ohHub = w.__ohHub || {}; DB.activity = (rows || []).slice();
    (vo.lines || []).forEach(function (l, i) { const s = stamps && stamps[i]; if (!s) return; if (s.name) l.detailByName = s.name; if (s.at) l.detailAt = s.at; if (s.store != null) l.detailStore = s.store; });
    return k.orderHistoryHtml(vo);
  };
  return k;
}
/* @refund @owner @fact — the owner's own refund, by piece or whole order, worked out from the ticket, never typed */
function directRefundPlan(o, x) {
  x = x || {}; if (!o) return { refused: 'No such order' };
  if (refundM.inProgress(o)) return { refused: 'A refund for ' + o.number + ' is already in progress — finish it first' };
  const pl = refundM.requestPlan(Object.assign({}, o, { refundReq: null }), x); if (pl.refused) return pl;
  const q = pl.fact.payload, p = { orderId: o.id, direct: true, reqId: String(x.reqId || '').slice(0, 64), cents: q.cents, mode: q.mode, lineIds: q.lineIds, reason: q.reason, by: q.by };
  if (x.byId) p.byId = x.byId;
  return { cents: q.cents, fact: { type: 'order.refundPaid', key: o.id, payload: p } };
}
module.exports = { kit: kit, kitFor: kitFor, pickupReadyIds: pickupReadyIds, pickupHeldIds: pickupHeldIds, lineIdOf: lineIdOf, directRefundPlan: directRefundPlan };
