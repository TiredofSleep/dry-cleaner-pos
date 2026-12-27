/* @card — connects the door to the records, part 1 of 3 (src/routedoor/06-kit-1.js) */
  let doorCid = null;
  const credUsed = Object.create(null), credDone = Object.create(null), cr0 = Object.create(null), colIds = new Set(); cs.forEach(function (c) { cr0[c.id] = Math.round((+c.credit || 0) * 100); });
  const doorCredit = function (c, ords) { if (!c) return 0; const list = (ords || []).filter(function (o) { return o && !credDone[o.id]; }).map(function (o) { credDone[o.id] = 1; return v2o[o.id]; }).filter(Boolean); if (!list.length) return 0;
    const a = (money && money.customers && money.customers[c.id]) || { credit: 0 }, mv = Object.assign({}, money, { customers: Object.assign({}, (money && money.customers) || {}) }); mv.customers[c.id] = Object.assign({}, a, { credit: Math.max(0, (a.credit || 0) - (credUsed[c.id] || 0)) });
    let used = 0; prepayM.creditToOrders(c.id, list, mv, orders).forEach(function (f) { const vo = rk.orderById[f.payload.orderId]; if (!vo) return; vo.creditApplied = Math.round(((vo.creditApplied || 0) + f.payload.cents / 100) * 100) / 100; used += f.payload.cents; });
    credUsed[c.id] = (credUsed[c.id] || 0) + used; return used / 100; };
  let pk0 = null; const pk = function () { if (!pk0 && u.pickupKit) pk0 = u.pickupKit({ store: ROUTE_DRAWER_STORE, onSave: function (f) { f.forEach(function (x) { if (x.type === 'payment.taken') { x.payload.store = ROUTE_DRAWER_STORE; x.payload.route = true; } }); return u.onSave ? u.onSave(f) : undefined; } }); return pk0; };
  const loadChase = function (cid) { const p = pk(); if (!p) return; (p.DB.collections || []).forEach(function (r) { if (r && r.customerId === cid && r.status === 'open' && DB.collections.indexOf(r) < 0) { DB.collections.push(r); colIds.add(r.id); } }); };
  const flush = function () {
    DB.orders.forEach(function (o) { if (o0.has(o.id)) return; o0.add(o.id); p0[o.id] = o.promise || '';
      const pl = { orderId: o.id, number: String(o.number), custId: String(o.customerId), store: String(o.storeId), pieces: Math.max(0, Math.min(999, o.pieceCount | 0)) }; if (o.promise) pl.promise = o.promise; if (o.kind) pl.kind = String(o.kind).slice(0, 20);
      pending.push({ type: 'order.received', key: o.id, payload: pl }); if (o.comments) pending.push({ type: 'order.noted', key: o.id, payload: { orderId: o.id, note: String(o.comments).slice(0, 2000) } }); });
    DB.orders.forEach(function (o) { const t = String(o.bagNote1074 || '').trim().slice(0, 500); if (!t || o.bagNote1074Sent) return; o.bagNote1074Sent = true; const x = v2o[o.id];
      if (x && (x.reminders || []).some(function (r) { return r && !r.done && r.text === t; })) return;
      pending.push({ type: 'order.reminder', key: o.id, payload: { orderId: o.id, reminderId: String((u.uid && u.uid()) || ('rm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7))).slice(0, 40), text: t } }); });
    const live = new Set(DB.orders.map(function (o) { return o.id; })); Array.from(o0).forEach(function (id) { if (live.has(id)) return; o0.delete(id); pending.push({ type: 'order.voided', key: id, payload: { orderId: id, reason: 'Bag pickup removed' } }); });
    cs.forEach(function (c) { const now = cf(c); if (now === c0[c.id]) return; const was = JSON.parse(c0[c.id]), is = JSON.parse(now), set = {}; c0[c.id] = now;
      CF.forEach(function (f, i) { if (JSON.stringify(is[i]) === JSON.stringify(was[i])) return; set[f] = (f === 'bagPicked' || f === 'needsPickup') ? !!is[i] : (is[i] == null ? '' : String(is[i])); });
      if (Object.keys(set).length) pending.push({ type: 'customer.edited', key: c.id, payload: { custId: c.id, set: set } }); });
    DB.routeLog.forEach(function (e) { if (log0.has(e)) return; log0.add(e); const p = { type: e.type, custId: e.custId, route: e.route || '' }; if (e.orderId) p.orderId = e.orderId; if (e.by && e.by !== '—') p.by = String(e.by).slice(0, 80); pending.push({ type: 'route.logged', key: e.custId, payload: p }); });
    DB.orders.forEach(function (o) { const p = o.promise || ''; if (p !== p0[o.id] && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(p)) { pending.push({ type: 'order.promised', key: o.id, payload: { orderId: o.id, promise: p } }); p0[o.id] = p; } });
    const who = mismatch; mismatch = null; let first = true;
    DB.orders.forEach(function (o) { const d = o.driverCount; if (!d || JSON.stringify(d) === dc0[o.id]) return; dc0[o.id] = JSON.stringify(d);
      const pl = { orderId: o.id, bags: Math.max(0, Math.min(999, d.bags | 0)), pieces: Math.max(0, Math.min(9999, d.pieces | 0)) }; if (d.by) pl.by = String(d.by).slice(0, 80); if (d.at > 0) pl.happenedAt = Math.round(d.at);
      if (who && first && who.cid === o.customerId) { pl.expBags = who.expBags; pl.expPieces = who.expPieces; pl.note = String(who.note).slice(0, 300); first = false; }
      pending.push({ type: 'order.driverCounted', key: o.id, payload: pl }); });
    DB.orders.forEach(function (o) { if (sn0[o.id] == null || (o.stopNote || '') === sn0[o.id]) return; sn0[o.id] = o.stopNote || ''; pending.push({ type: 'order.set', key: o.id, payload: { orderId: o.id, set: { stopNote: String(o.stopNote || '').slice(0, 300) } } }); });
    DB.orders.forEach(function (o) { const was = st0[o.id]; if (was == null || o.status === was) return; st0[o.id] = o.status;
      if (o.status === 'Detailed' && (was === 'Ready' || was === 'Racked')) pending.push({ type: 'order.unassembled', key: o.id, payload: { orderId: o.id, reason: 'Split off route — back to processing', by: String((u.empName && u.empName()) || '—').slice(0, 80) } });
      else if (o.status === 'Ready' && was !== 'Racked') pending.push({ type: 'order.ready', key: o.id, payload: { orderId: o.id, where: String(o.rackLoc || 'SCAN TO RACK').slice(0, 40) } }); });
    DB.orders.forEach(function (o) { if (rl0[o.id] == null) return; const was = rl0[o.id], now = o.rackLoc || '';
      if (now === was && now === '🧵 Out to Alterations' && o.outToAlter && (o.outToAlter.at || 0) !== ota0[o.id]) { ota0[o.id] = o.outToAlter.at || 0; pending.push({ type: 'order.moved', key: o.id, payload: { orderId: o.id, where: now, from: was, note: String('out to alterations' + (o.outToAlter.via ? ' · ' + o.outToAlter.via : '')).slice(0, 200) } }); return; }
      if (now === was) return; rl0[o.id] = now; if (st0[o.id] === 'Ready' && now && pending.some(function (x) { return x.type === 'order.ready' && x.key === o.id; })) return;
      if (!now) { if (was === '🧵 Out to Alterations' && o.altBack) { const ab = { orderId: o.id, via: String(o.altBack.via || '').slice(0, 80) }; if (o.altBack.by && o.altBack.by !== '—') ab.by = String(o.altBack.by).slice(0, 80); pending.push({ type: 'order.altBack', key: o.id, payload: ab }); } return; }
      const mv = { orderId: o.id, where: String(now).slice(0, 40) }; if (was) mv.from = String(was).slice(0, 40); if (o.outToAlter && now === '🧵 Out to Alterations') mv.note = String('out to alterations' + (o.outToAlter.via ? ' · ' + o.outToAlter.via : '')).slice(0, 200);
      pending.push({ type: 'order.moved', key: o.id, payload: mv }); });
    cs.forEach(function (c) { const now = Math.round((+c.credit || 0) * 100); if (!(now > (cr0[c.id] || 0))) return; pending.push({ type: 'credit.issued', key: c.id, payload: { custId: c.id, cents: now - (cr0[c.id] || 0), reason: 'Store credit from route overpayment — kept at her request' } }); cr0[c.id] = now; });
    if (!pending.length) return; const f = pending.splice(0); if (u.onSave) return u.onSave(f); };
  const commit = function (b) {
    const ids = done.ids.filter(function (id, i, a) { return a.indexOf(id) === i; });
    const list = ids.map(function (id) { return v2o[id]; }).filter(Boolean); if (!list.length) return true; lastIds = ids.slice();
    /* @card */
    const cardCp = b.method === 'card' ? done.cp : null, held = b.method === 'card' && !cardCp && ids.some(function (id) { return done.hold[id]; });
    if (held) { const hf = [], hper = Object.create(null);
      const freeL = ids.filter(function (id) { return !done.hold[id] && v2o[id]; }).map(function (id) { return v2o[id]; });
      if (freeL.length) { const fp = prepayM.pickupPlanMany(freeL, money, orders, 'cash', {}); if (!fp.refused && !(fp.open > 0)) fp.facts.forEach(function (f) { pending.push(f); }); else freeL.forEach(function (o) { const x = (fp.per || []).filter(function (q) { return q.orderId === o.id; })[0]; done.hold[o.id] = { cents: (x && x.open) || 0, idem: (ids.map(function (id) { return done.hold[id]; }).filter(Boolean)[0] || {}).idem || '', orderid: '', msg: 'held with the stop\'s card charge' }; }); }
      ids.forEach(function (id) { if (!v2o[id] || !done.hold[id]) return; hf.push({ type: 'order.pickedup', key: id, payload: { orderId: id } }); hper[id] = done.hold[id].cents || 0; });
      hf.forEach(function (f) { pending.push(f); });
      ids.forEach(function (id) { const vo = rk.orderById[id]; if (!vo) return; const c = rk.custById[vo.customerId] || null, hd = done.hold[id];
        const rl = { type: 'delivery', custId: vo.customerId, orderId: id, route: (c && c.route) || '' }, byN = (u.empName && u.empName()) || ''; if (byN) rl.by = String(byN).slice(0, 80); pending.push({ type: 'route.logged', key: vo.customerId, payload: rl });
        if (hd && hper[id] > 0) { const n0 = DB.collections.length; k.collectionAdd(vo, c, hper[id] / 100, 'card', 'card-unconfirmed', ('Card answer lost at the door — ' + hd.msg + (hd.orderid ? ' · CardPointe order ' + hd.orderid : '')).slice(0, 300)); const r1 = DB.collections[n0]; if (r1) { r1.idem = hd.idem; if (hd.orderid) r1.cpOrder = String(hd.orderid).slice(0, 24); }     } });
      DB.collections.splice(0).forEach(function (r) { if (colIds.has(r.id)) return; pending.push({ type: 'collection.set', key: String(r.id).slice(0, 64), payload: collectionFact(r) }); });
      done = { ids: [], bill: {}, pay: {}, cp: null, hold: {} }; flush(); return true; }
    const how = cardCp ? 'card' : b.method === 'card' ? 'account' : (b.method === 'cash' || b.method === 'check' || b.method === 'account') ? b.method : 'cash';
    const billed = ids.filter(function (id) { return done.bill[id]; })[0], note = billed ? done.bill[billed].note : null;
    const groups = []; list.forEach(function (o) { let g = groups.filter(function (x) { return x.custId === o.custId; })[0]; if (!g) groups.push(g = { custId: o.custId, list: [] }); g.list.push(o); });
    const plan = { facts: [], open: 0, per: [] };
    for (let gi = 0; gi < groups.length; gi++) { const g = groups[gi], vc = rk.custById[g.custId] || null, pay = how === 'account' && vc ? rk.billCust(vc) : null, o2 = {};
      if (how === 'account' && note) o2.note = note; if (pay && pay.id && pay.id !== g.custId) o2.payer = pay.id;
      const p = prepayM.pickupPlanMany(g.list, money, orders, how, {}, Object.keys(o2).length ? o2 : undefined); if (p.refused) { plan.refused = p.refused; break; }
      if (how === 'cash' && p.open > 0) { const rr = moneyM.cashRoundSale(p.open, p.facts); if (rr.roundCents) {     p.facts = moneyM.cashRoundFacts(p.facts, { roundCents: rr.roundCents, owed: p.open, custId: g.custId, orderId: g.list[0].id, store: ROUTE_DRAWER_STORE, route: true }); p.open = rr.payCents; } }
      plan.facts = plan.facts.concat(p.facts); plan.open += p.open; plan.per = plan.per.concat(p.per || []); }
    if (cardCp && plan.refused) throw new Error(plan.refused);
    if (plan.refused) { if (u.toast) u.toast(plan.refused); return false; }
    if (b.method === 'none' && plan.open > 0) { if (u.toast) u.toast('Something is still owed — take the payment'); return false; }
    const per = Object.create(null); (plan.per || []).forEach(function (x) { per[x.orderId] = x.open; });
    let facts = plan.facts;
    if (cardCp) { const took = plan.facts.filter(function (f) { return f.type === 'payment.taken'; }).reduce(function (s, f) { return s + f.payload.cents; }, 0), shares = done.shares || [], got = shares.reduce(function (s, x) { return s + x.cents; }, 0);
      facts = cardRows(plan.facts, shares);
      if (took !== got) { const who = rk.custById[b.cid] || null;
        pending.push(doorLogFact('⚠ CARD CHARGE ≠ WHAT THE STOP CAME TO', k.custName(who) + ' · the card took ' + k.money(got / 100) + ' (CardPointe order ' + cardCp.orderid + ', ref ' + (cardCp.retref || '—') + ') but the stop came to ' + k.money(took / 100) + ' when it was recorded — ' + (got > took ? k.money((got - took) / 100) + ' more than was owed is on the account as credit: refund it with this ref, or keep it as credit' : k.money((took - got) / 100) + ' is still owed'), b.cid, true)); } }
    facts.forEach(function (f) { if (f.type === 'payment.taken') { f.payload.store = ROUTE_DRAWER_STORE; f.payload.route = true; if (cardCp) f.payload.cp = Object.assign({}, cardCp); } });
    if (cardCp) facts = moneyM.oneChargeFacts(facts);
    facts.forEach(function (f) { pending.push(f); });
    ids.forEach(function (id) {
      const vo = rk.orderById[id]; if (!vo) return; const c = rk.custById[vo.customerId] || null;
      const rl = { type: 'delivery', custId: vo.customerId, orderId: id, route: (c && c.route) || '' }, byN = (u.empName && u.empName()) || ''; if (byN) rl.by = String(byN).slice(0, 80); pending.push({ type: 'route.logged', key: vo.customerId, payload: rl });
      if (vo.pnpReview) { const pr = vo.pnpReview, pl = { orderId: id, cents: per[id] || 0, reason: String(pr.reason || 'Route delivery').slice(0, 200), review: 'pending' };
        if (pr.initials) pl.initials = String(pr.initials).slice(0, 6); if (pr.followUpBy) pl.followUpBy = pr.followUpBy; pending.push({ type: 'order.unpaidRelease', key: id, payload: pl }); }
      const bl = done.bill[id]; if (bl && bl.collect && per[id] > 0) k.collectionAdd(vo, c, per[id] / 100, bl.collect.kind, bl.collect.reason, bl.collect.msg);
    });
    DB.collections.splice(0).forEach(function (r) { if (colIds.has(r.id)) return; pending.push({ type: 'collection.set', key: String(r.id).slice(0, 64), payload: collectionFact(r) }); });
    done = { ids: [], bill: {}, pay: {}, cp: null, hold: {} }; const saved = flush(); if (cardCp && saved === false) throw new Error('this tablet could not record the delivery'); return true;
  };
  const deferred = function (o) { if (u.trailAdd && o) u.trailAdd('receipt-deferred', o.number + ' — combined text at stop close', { order: o.number, cid: o.customerId }); };
  const settings = { stores: [], textWords: (book && book.textWords) || null   }; if (book && book.routes) settings.routes = book.routes.slice();
  Object.keys((book && book.stores) || {}).forEach(function (id) { const s = book.stores[id]; if (s && s.retired) (settings.shutStores = settings.shutStores || {})[String(id)] = s.name || ('Store ' + id); });
  const k = kit({ S: function () { return settings; }, DB: DB, cust: function (id) { return rk.custById[id] || null; }, order: function (id) { return rk.orderById[id] || null; },
    state: u.state || { params: {}, screen: 'driver' }, window: W, toast: u.toast, go: u.go, askText: u.askText, isOwner: u.isOwner, empName: u.empName, uid: u.uid, homeStore: u.homeStore, render: u.render,
    saveDB: flush, acctOnHold: rk.acctOnHold, billCust: rk.billCust, custOnAccount: rk.custOnAccount, routeConfirmOrders: rk.routeConfirmOrders,
    computeTotals: function (o) { const x = v2o[o.id]; if (!x) return rk.computeTotals(o); return { sub: ((x.total || 0) - (x.taxCents || 0)) / 100, tax: (x.taxCents || 0) / 100, total: (x.total || 0) / 100, rate: x.taxRate || 0 }; },
    orderPaidTotal: function (o) { const m = prepayM.orderMoney(money, o.id); return (m.paid + (m.roundDown || 0) - (m.roundUp || 0)) / 100; },
    orderCashRounding: function (o) { const m = prepayM.orderMoney(money, o.id); return ((m.roundUp || 0) - (m.roundDown || 0)) / 100; },
    arBill: function (c, o, amt, note, collect) { done.bill[o.id] = { note: note, collect: collect || null }; return amt; },
    cardHold: function (c, o, amt, info) { done.hold[o.id] = { cents: Math.round((+amt || 0) * 100), idem: String((info && info.idem) || ''), orderid: String((info && info.orderid) || ''), msg: String((info && info.msg) || '') }; },
    payRow: function (r, res, card) { done.pay[r.orderId] = String(r.method || '').toLowerCase();   /* @card */
      if (res && res.status === 'approved' && /card/i.test(r.method || '') && (+r.amount || 0) > 0) (done.shares = done.shares || []).push({ orderId: String(r.orderId || ''), custId: String(r.customerId || ''), cents: Math.round((+r.amount || 0) * 100) });
      if (res && res.status === 'approved' && /card/i.test(r.method || '')) { done.cp = { orderid: String(res.orderid || '').slice(0, 24), retref: String(res.ref || res.retref || '').slice(0, 40), last4: String(res.last4 || (card && card.last4) || '').replace(/\D/g, '').slice(-4) };
        if (card && card.brand) done.cp.brand = String(card.brand).slice(0, 20); if (res.auth) done.cp.auth = String(res.auth).slice(0, 40); } },
    chargeSavedCard: u.chargeSavedCard, idemKey: u.idemKey, cardMarkDeclined: u.cardMarkDeclined, payProviderId: function () { return u.cardsOn ? 'cardpointe' : 'manual'; }, payLinkAsk: u.payLinkAsk,
    finishDelivered: function (o, c, t) { done.ids.push(o.id); const b = W.__routeBatch;
      if (b && c && b.cid === c.id) { deferred(o); b.count++; b.total += (t ? t.total : 0); b.remaining--; if (b.remaining <= 0) { W.__routeBatch = null; if (commit(b)) k.finishRouteBatch(b); } } },
    custNotify: function (c, kind, body, opts) { const cid = (opts && opts.custId) || (c && c.id); const d = textsM.notifyText(kind, body, cid, book, orders, customers, money);
      if (u.onText) u.onText(kind, cid, d, (opts && opts.orderIds) || lastIds.slice()); return { sent: d.sent, reason: d.reason }; },
    smsGreetName: function (c) { return textsM.kitFor(book, [], [], null).smsGreetName(c); },
    moneyAlarm: function (a) { a = a || {}; const r = a.res || {}, bat = W.__routeBatch, f = doorLogFact(a.logLabel || '⚠ CHARGE CAPTURED, FLOW BROKE', (a.who ? a.who + ' · ' : '') + (a.detail || '') + ' · auth ' + (r.auth || '—') + ' · ref ' + (r.ref || r.retref || '—') + ' — manager: ' + (a.manager || 'void/refund with this ref if needed'), (bat && bat.cid) || doorCid, true);
      const held = (bat && bat.cid) || doorCid; if (held) (W.__cardHeld = W.__cardHeld || {})[held] = Date.now();
      try { if (u.onSave) u.onSave([f]); } catch (e) {} if (u.moneyAlarm) u.moneyAlarm(a); },
    creditToOrders: doorCredit, collectionOwedNow: function (r) { const p = pk(); return p ? p.ar.collectionOwedNow(r) : 0; }, collectionHeldCap: function (r) { const p = pk(); return p ? p.ar.collectionHeldCap(r) : 0; },     collectionOwedAll: function (rs) { const p = pk(); return p ? p.ar.collectionOwedAll(rs) : {}; },     payActive: function () { return { vault: !!u.cardsOn }; },
    collectionSettle: function (rec, c, o, how, lbl, res, card) { const p = pk(); if (!p) return; return p.collectionSettle(rec, (c && p.custById[c.id]) || c, o ? (p.orderById[o.id] || o) : null, how, lbl, res, card); },
    logEvent: function (title, detail) { if (DOOR_ALARM.indexOf(title) >= 0) { const w1 = W.__routeBatch, wz1 = k.wizWho ? k.wizWho() : null, cid1 = (wz1 && wz1.id) || (w1 && w1.cid) || doorCid || null; pending.push(doorLogFact(title, detail, cid1, true)); if (cid1) (W.__cardLost = W.__cardLost || {})[cid1] = Date.now(); return; }
      if (DOOR_LOG.indexOf(title) >= 0) { const w0 = W.__routeBatch, wz = k.wizWho ? k.wizWho() : null; pending.push(doorLogFact(title, detail, (wz && wz.id) || (w0 && w0.cid) || null)); return; }
      if (title !== 'Delivery count mismatch') return; const w = k.wizWho(), me = k.wizMe() || {}; if (w) mismatch = { cid: w.id, expBags: Math.max(0, +me.expBags || 0), expPieces: Math.max(0, +me.expPieces || 0), note: k.wizCountNote() }; },
    modal: u.modal, closeModal: u.closeModal, orderIsRoute: rk.orderIsRoute, custListLabel: rk.custListLabel,
    setRackLoc: function (o, loc, opts) { if (opts && opts.mode === 'fillEmpty' && String(o.rackLoc || '').trim()) return; o.rackLoc = loc; },
    rackForOrder: function (o) { if (o.rackLoc) return o.rackLoc; const c = (customers || []).filter(function (x) { return x.id === o.customerId; })[0], mode = (book && book.rackMode) === 'abc' ? 'abc' : 'last2';
      return assemblyM.rackSpot(c, mode) || assemblyM.rackSpot(c, mode === 'abc' ? 'last2' : 'abc') || 'SCAN TO RACK'; },
    document: u.document, isActive: rk.isActive, rkFlash: u.rkFlash, trailAdd: u.trailAdd,
    loadPickupInbox: u.loadPickupInbox, setTimeout: u.setTimeout || function (fn, ms) { return setTimeout(fn, ms); },
    routeAltStop: u.routeAltStop,
    findByScan: function (code) { const sk = searchM.kitFor({ pricebook: book, customers: customers, orders: orders, money: money }, {}), r = sk.findByScan(code); if (!r || !r.order) return r; return { order: rk.orderById[r.order.id] || null, line: r.line || null }; },
    custMatches: function (c, q) { const sk = sk0 || (sk0 = searchM.kitFor({ pricebook: book, customers: [], orders: [] }, {})), x = v2c[c.id]; return !!x && sk.custMatches(searchM.v1SearchCust(x, money), q); },
    localStorage: u.localStorage, backBar: u.backBar, routeCustomersOn: rk.routeCustomersOn, stopOnRun: rk.stopOnRun, stopCarried: rk.stopCarried, routeWeds: rk.routeWeds, defaultRouteDay: rk.defaultRouteDay,
    notRackedDueHTML: rk.notRackedDueHTML, driverAddr: rk.driverAddr, mapsUrl: rk.mapsUrl, orderBags: rk.orderBags,
    genOrderNumber: function (sid) { return u.genOrderNumber ? u.genOrderNumber(sid, DB.orders) : ''; },     custIsRoute: rk.custIsRoute, routePromise: function (sid) { return qk().routePromise(sid); },
    promiseDefault: function (sid) { return qk().promiseDefault(sid); }, promiseClosedName: function (iso, sid) { return qk().promiseClosedName(iso, sid); }, promiseOpenISO: function (iso, sid) { return qk().promiseOpenISO(iso, sid); }, isClosedDay: function (d) { return qk().isClosedDay(d); } });
  const rc = k.routeCheckout;
