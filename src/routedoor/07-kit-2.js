/* @money @card @route — connects the door to the records, part 2 of 3: card and cash at the door, and what is left over (src/routedoor/07-kit-2.js) */
  /* @card — the card at the door */
  /* @route @money @card @switch */
  k.routeCheckout = function (cid, method) {
    const vc = rk.custById[cid], card = vc ? k.defaultCard(vc) : null;
    if (method === 'card' && !u.cardsOn) { if (u.toast) u.toast('💳 Card payments are switched off on the hub — nothing was charged. Take cash or a check, or leave it picked up, not paid; ask the owner to turn cards back on.'); return; }
    if (method === 'card' && !(card && card.token)) { if (u.toast) u.toast('💳 No card on file for ' + k.custName(vc) + ' — take cash or a check, or leave it picked up, not paid'); return; }
    if (method === 'link' && !u.cardsOn) { if (u.toast) u.toast('💵 Pay links are switched off on the hub (card payments) — nothing was sent. Take cash or a check, or leave it picked up, not paid; ask the owner to turn cards back on.'); return; }
    if (method === 'card' && W.__cardLost && W.__cardLost[cid]) { if (u.toast) u.toast('⚠ The card\'s answer was lost at this stop — do NOT run it again. It is held on the chase list until the office looks it up.'); return; }
    if (method === 'card' && W.__cardHeld && W.__cardHeld[cid]) { if (u.toast) u.toast('⚠ The card WAS charged at this stop and the books did not finish — do NOT run it again. Tell a manager: it is on the alarm list with the reference.'); return; }
    doorCid = cid; done = { ids: [], bill: {}, pay: {}, cp: null, hold: {} }; return rc(cid, method); };
  const rta = k.routeTenderAsk, rtd = k.routeTenderDo;
  /* @route @money @collections */
  k.routeTenderAsk = function (cid, how) { loadChase(cid); const r = rta(cid, how); const p = pk(); if (p) p.saveDB(); return r; };
  /* @route @money @collections */
  k.routeTenderDo = function (cid, how, owed) { loadChase(cid); const r = rtd(cid, how, owed); flush(); const p = pk(); if (p) p.saveDB(); return r; };
  /* @route @wizard */
  k.wizDeferNextWeek = function (cid) {
    const w = k.wizGet(), who = k.wizWho(), id = String(cid || (who && who.id) || ''); if (!rk.custById[id]) return;
    const ords = rk.routeConfirmOrders(id), when = rk.routeWeds(2)[1] || rk.nextRouteWed();
    if (!ords.length) { if (u.render) u.render(); return; }
    routeM.kitFor(book, orders, customers, money, routeLog, { onSave: u.onSave, toast: u.toast, go: function () {}, empName: u.empName }).routeDeliverNextWeek(id);
    ords.forEach(function (o) { o.deliverAfter = when; });
    if (!w || !who || who.id !== id) { if (u.go) u.go('driver'); return; }
    const me = k.wizMe(); me.deferred = when; me.deferredIds = ords.map(function (o) { return o.id; }); me.pieces = 0; me.bags = 0; me.touched = true; w.moved = true; k.wizSave();
    k.wizPhaseNext(); };
  /* @route @wizard */
  k.routeUndoDefer = function (cid, ids) {
    const id = String(cid || ''), c = rk.custById[id]; if (!c) return 0;
    const ords = k.routePushedOrders(id).filter(function (o) { return !Array.isArray(ids) || ids.indexOf(o.id) >= 0; });
    if (!ords.length) { if (u.toast) u.toast('Nothing of ' + k.custName(c) + ' is held for next week'); if (u.render) u.render(); return 0; }
    const facts = ords.map(function (o) { o.deliverAfter = null; return { type: 'order.set', key: o.id, payload: { orderId: o.id, set: { deliverAfter: null } } }; });
    const rl = { type: 'undeferred', custId: id, route: c.route || '' }, byN = (u.empName && u.empName()) || ''; if (byN) rl.by = String(byN).slice(0, 80);
    facts.push({ type: 'route.logged', key: id, payload: rl });
    if (u.onSave) u.onSave(facts);
    if (u.toast) u.toast('↩ ' + ords.length + ' order' + (ords.length > 1 ? 's' : '') + ' back on today\'s run — deliver ' + (ords.length > 1 ? 'them' : 'it'));
    if (u.render) u.render();
    return ords.length; };
  /* @route @wizard */
  k.wizUndoDefer = function (cid) {
    const w = k.wizGet(), id = String(cid || ''), pm = w && w.per && w.per[id];
    const n = k.routeUndoDefer(id, pm && pm.deferred ? pm.deferredIds : undefined);
    if (!w || !pm || !pm.deferred) { if (u.render) u.render(); return; }
    delete pm.deferred; delete pm.deferredIds; pm.touched = false;
    const e = k.wizExpected(id); pm.expBags = e.bags; pm.expPieces = e.pieces; pm.bags = e.bags; pm.pieces = e.pieces;
    const pi = (w.people || []).indexOf(id); if (n && pi >= 0) { w.pi = pi; w.step = 'confirm'; } w.moved = true; k.wizSave(); if (u.render) u.render(); };
  k.route = rk; k.custById = rk.custById; k.orderById = rk.orderById; k.DB = DB;
  return k;
}
/* @card @money */
function cpOf1053(res) { const r = res || {}, cp = { orderid: String(r.orderid || '').slice(0, 24), retref: String(r.ref || r.retref || '').slice(0, 40), last4: String(r.last4 || '').replace(/\D/g, '').slice(-4) }; if (r.brand && r.brand !== 'Card') cp.brand = String(r.brand).slice(0, 20); if (r.auth) cp.auth = String(r.auth).slice(0, 40); return cp; }
/* @route @card @money @collections */
function heldSettlePlan(v, recs, verdict, res, o) {
  const out = { facts: [], close: [], convert: [] };
  const live = (recs || []).filter(function (r) { return r && r.status === 'open' && r.reason === 'card-unconfirmed'; });
  if (!live.length) return { refused: 'Nothing is held any more — it was already settled.' };
  if (['charged', 'declined', 'not-charged'].indexOf(verdict) < 0) return { refused: 'Say whether it charged — nothing was recorded.' };
  const key = String(live[0].idem || ''), origin = key.split('|')[0], cid = live[0].customerId, msg = String((res && res.message) || '').slice(0, 120), cp = cpOf1053(res);
  if (live.some(function (r) { return r.idem !== key || r.customerId !== cid; })) return { refused: 'These held records are not one charge — settle each on its own.' };
  if (verdict === 'charged' && !cp.orderid) return { refused: 'The answer carried no CardPointe order id — nothing was booked. Check CardPointe.' };
  const had = (verdict === 'charged' && (origin === 'monthly' || origin === 'delivery')) ? moneyM.cpPaymentsOf(v.money, cp.orderid) : [];
  if (had.length && !(origin === 'delivery' && had.every(function (p) { return !p.voided && !p.refunded && !p.orderId && !(p.rows || []).some(function (w) { return !!w.orderId; }); }))) {
    live.forEach(function (r) { out.close.push({ id: r.id, how: 'Card — CardPointe order ' + cp.orderid + ' already on the books' }); });
    out.facts.push(doorLogFact('Card charge already on the books', 'CardPointe order ' + cp.orderid + ' (' + money1053(live.reduce(function (s, r) { return s + (r.cents || 0); }, 0)) + ') is already on the books — the held record' + (live.length > 1 ? 's' : '') + ' closed, nothing booked again', cid));
    out.already = true; return out; }
  if (origin === 'monthly') {
    const r = live[0];
    if (verdict === 'charged') { const b = bookOnce1053(v, cid, r.cents, cp, String(r.storeId || '1'), 'Monthly auto-charge — confirmed with CardPointe after its answer was lost', (o && o.by) || '', (o && o.at) || Date.now(), { bal: true, auto: 'monthly', fee: 0, what: 'the monthly auto-charge', door: 'monthly', owner: !!(o && o.owner), since: r.ts, suggest: !!(o && o.suggest) });    
      if (b.refused) return { refused: b.refused }; out.facts = b.facts; if (b.credit) out.said = b.said; out.close.push({ id: r.id, how: 'Card — confirmed with CardPointe' }); }
    else if (verdict === 'declined') out.convert.push({ id: r.id, reason: 'card-declined', cents: r.cents, detail: ('Monthly auto-charge declined' + (msg ? ' — ' + msg : '')).slice(0, 300) });
    else out.close.push({ id: r.id, how: 'Not charged — nothing was taken; the account still owes it' });
    return out;
  }
  if (origin !== 'delivery') return { refused: 'This held answer is settled from the chase list on its own screen.' };
  const byId = Object.create(null); (v.orders || []).forEach(function (o) { byId[o.id] = o; });
  const list = live.map(function (r) { return byId[r.orderId]; }).filter(Boolean);
  if (list.length !== live.length) return { refused: 'An order it holds is no longer in this tablet\'s working set — settle it from a counter.' };
  const rk = routeM.kitFor(v.pricebook, v.orders, v.customers, v.money, []), vc = rk.custById[cid] || null, pay = vc ? rk.billCust(vc) : null;
  const payer = pay && pay.id && pay.id !== cid ? pay.id : undefined, onAcct = !!(pay && (rk.custOnAccount(pay) || pay.billMonthly));
  if (verdict === 'charged') {
    const vx = v.coll ? Object.assign({}, v, { coll: { list: (v.coll.list || []).filter(function (r) { return !(r && r.status === 'open' && r.reason === 'card-unconfirmed' && r.idem === key && ((v.money && v.money.charges) || []).some(function (c) { return !!c && !c.voided && c.orderId === r.orderId; })); }) } }) : v;
    const b = bookOnce1053(vx, cid, live.reduce(function (s, r) { return s + (r.cents || 0); }, 0), cp, ROUTE_DRAWER_STORE, '', (o && o.by) || '', (o && o.at) || Date.now(), { known: true, shop: live.map(function (r) { return { id: r.orderId, cents: r.cents }; }), fee: 0, what: 'the route stop', door: 'delivery', route: true, owner: !!(o && o.owner), suggest: !!(o && o.suggest) });
    if (b.refused) return { refused: b.refused };
    out.facts = b.facts; if (b.credit || b.short) out.said = b.said; live.forEach(function (r) { out.close.push({ id: r.id, how: 'Card — confirmed with CardPointe' }); });
    return out;
  }
  const bank = verdict === 'declined', o2 = { note: bank ? 'Owed on delivery (card declined)' : 'Owed on delivery (card not charged)' }; if (payer) o2.payer = payer;
  const p = prepayM.pickupPlanMany(list, v.money, v.orders, 'account', {}, o2); if (p.refused) return { refused: p.refused };
  out.facts = p.facts.filter(function (f) { return f.type !== 'order.pickedup'; });
  const per = Object.create(null); (p.per || []).forEach(function (x) { per[x.orderId] = x.open; });
  live.forEach(function (r) { const owe = per[r.orderId] != null ? per[r.orderId] : r.cents;
    if (!bank && onAcct) out.close.push({ id: r.id, how: 'Not charged — billed on the account' });
    else if (owe > 0) out.convert.push({ id: r.id, reason: bank ? 'card-declined' : 'not-charged', cents: owe, detail: ((bank ? 'Card declined at the door' : 'Card not charged at the door') + (msg ? ' — ' + msg : '')).slice(0, 300) });
    else out.close.push({ id: r.id, how: 'Nothing left to collect (store credit covered it)' }); });
  return out;
}
/* @money */
function money1053(c) { return '$' + ((Math.round(Number(c) || 0)) / 100).toFixed(2); }
/* @money @card @audit */
function tookMore1053(cid, took, extra, orderid, what, sug) { return doorLogFact('⚠ CARD TOOK MORE THAN IS OWED', 'the card took ' + money1053(took) + ' (CardPointe order ' + orderid + ') for ' + what + ' — ' + money1053(extra) + ' of it, which nothing it paid can take any more, ' + (sug ? 'is SUGGESTED to the owner as the customer\'s store credit in a manager\'s settle (🎟 Admin → Customers → Store credit suggested) — it waits for the owner\'s approval; nothing is given until then' : 'is given to the customer as store credit (🎟)') + ': do NOT give it again' + (sug ? '' : '; a card refund only if the owner chooses'), cid, true); }
/* @card @money @credit @owner */
function sugLeft1056(facts, n0, root, extra, tag, by, orderid) {
  for (let i = n0; i < facts.length; i++) { const f = facts[i], p = f.payload || {}; if (p.custId !== root || p.cents !== extra) continue;
    if (f.type === 'charge.posted') p.what = ('Owed back — store credit suggested, waiting for the owner (' + tag + ')').slice(0, 200);
    else if (f.type === 'payment.taken') p.note = ('Card overpayment — store credit suggested, waiting for the owner (' + tag + ')').slice(0, 200);
    else if (f.type === 'credit.issued') facts[i] = { type: 'credit.proposed', key: root, payload: { custId: root, cents: extra, reason: ('The card took ' + money1053(extra) + ' more than it could pay (' + tag + ') — owed back to the customer as store credit; booked by ' + (by || 'a manager')).slice(0, 200), by: String(by || 'a manager').slice(0, 60), cpOrder: String(orderid || '').slice(0, 40) } }; }
}
/* @card @money @owner @admin */
function adminCardBookPlan(v, x, res, o) {
  x = x || {}; o = o || {}; const key = String(x.key || ''), door = key.split('|')[0], cid = String(x.cid || '').slice(0, 64), cents = Math.round(Number(x.cents) || 0), by = String(o.by || 'the owner').slice(0, 60);
  const cp = cpOf1053(Object.assign({ orderid: x.orderid, ref: x.ref }, res || {})), store = String(o.store == null ? '1' : o.store).slice(0, 8), what = { arpay: 'Charge balance', monthly: 'monthly auto-charge', pickup: 'a pickup', term: 'the card reader', arcollect: 'Money owed' }[door] || door;
  if (!cid || !(cents > 0)) return { refused: 'This charge names no customer or amount — nothing was booked.' };
  if (!cp.orderid) return { refused: 'This charge kept no CardPointe order id — nothing was booked. Check CardPointe.' };
  const sug = !!o.suggest;
  if (door === 'paylink') return { settle: true, facts: [], said: 'the pay link is marked paid — it books itself (a balance link while a tablet shows Home; a prepay link the hub books)' };
  if (moneyM.cpPaymentsOf(v.money, cp.orderid).length) return { settle: true, facts: [], said: 'CardPointe order ' + cp.orderid + ' is already on the books — nothing booked again' };
  const note = ('Card charge confirmed with CardPointe (' + what + ') — booked from Admin by ' + by).slice(0, 200);
  const held = ((v.coll && v.coll.list) || []).some(function (r) { return r && r.status === 'open' && r.reason === 'card-unconfirmed' && r.idem === key; }), rec1053 = held || !!(x.settled && x.settled.rec);
  if (door === 'arcollect' && sug) return arcBook1053(v, key, keeper1053(v, cid), cents, cp, store, by, o.at, undefined, true);
  if (door === 'arcollect') return arcBook1053(v, key, keeper1053(v, cid), cents, cp, store, by, o.at);
  const crec = door === 'collect' && !held && x.state === 'unbooked' ? (((v.coll && v.coll.byId) ? v.coll.byId.get(key.split('|')[1]) : null) || null) : null;
  if (door === 'delivery' && !held && x.state === 'unbooked') { const kp = key.split('|'), ids = String((kp.length >= 4 ? kp[2] : kp[1]) || '').split(',').filter(Boolean), qs = ids.map(function (id) { return ((v.orders || []).filter(function (q) { return q && q.id === id; })[0]) || null; });
    if (ids.length && qs.every(function (q) { return !!q && (q.voided || q.status === 'pickedup'); })) return saleBook1053(v, cid, cents, cp, store, note, by, o.at, { shop: ids, what: what, fee: 0, suggest: sug }); }
  if (crec && crec.status !== 'open') return credit1053(v, keeper1053(v, cid), cents, cp, store, note, 'the chase list\'s 💳', crec.clearedHow === 'Waived' ? { why: 'its chase record' + (crec.orderNumber ? ' (' + crec.orderNumber + ')' : '') + ' was written off by the owner since' } : { why: 'its chase record' + (crec.orderNumber ? ' (' + crec.orderNumber + ')' : '') + ' was settled another way since' + (crec.clearedHow ? ' (' + String(crec.clearedHow).slice(0, 60) + ')' : ''), twice: true }, by, o.at, sug);
  if (door === 'delivery' || door === 'collect' || (door === 'monthly' && held)) return { settle: true, facts: [], said: (x.state === 'unbooked' && door === 'delivery') ? (rec1053 ? 'settled at the hub — nothing booked here: the card APPROVED it, and it books from its ⚠ record on the chase list (🔎 Look it up there)' : 'settled at the hub — nothing booked here: the card APPROVED it — if the route phone lost the answer, its ⚠ record on the chase list books it (🔎 Look it up there); a stop the phone heard approved books from that phone when it reconnects (open the app on it)')
    : (x.state === 'unbooked' && door === 'collect') ? (rec1053 ? 'settled at the hub — nothing booked here: the card APPROVED it, and it books from its ⚠ record on the chase list (🔎 Look it up there)' : 'settled at the hub — nothing booked here: the card APPROVED it — if the tablet that ran it lost the answer, its ⚠ record on the chase list books it (🔎 Look it up there); one the tablet heard approved books from that tablet when it reconnects, or finish it from its record on the chase list (its 💳 for the same amount hands back this approval and charges nothing)')
    : 'settled at the hub — it books from its ⚠ record on the chase list when that reaches this tablet' + (door === 'delivery' ? ' (a stop the card approved books from the route phone\'s own records when it reconnects)' : '') + '; nothing booked here' };
  if (door === 'arpay' || door === 'monthly') return bookOnce1053(v, cid, cents, cp, store, note, by, o.at, { bal: true, auto: door === 'monthly' ? 'monthly' : undefined, fee: 0, what: what, door: door, since: x.at, suggest: sug });
  if (door !== 'pickup' && door !== 'term') return { refused: 'This charge is settled from the screen that ran it — nothing was booked here.' };
  const root = keeper1053(v, cid), mineQ = function (q) { return q.custId === cid || q.custId === root; };
  const byId = Object.create(null), byNo = Object.create(null); (v.orders || []).forEach(function (q) { if (q) { byId[q.id] = q; if (mineQ(q)) byNo[String(q.number || '')] = q; } });
  if (door === 'pickup') { const ids = (key.split('|')[2] || '').split(',').filter(Boolean), list = ids.map(function (id) { return byId[id] || null; });
    const prod = { received: 1, detailed: 1, inprocess: 1, assembled: 1 };
    if (list.every(Boolean)) list.sort(function (a, b) { return ((prod[a.status] ? 1 : 0) - (prod[b.status] ? 1 : 0)) || String(a.number).localeCompare(String(b.number)); });
    return saleBook1053(v, cid, cents, cp, store, note, by, o.at, { shop: list.every(Boolean) ? list.map(function (q) { return q.id; }) : ids, what: what, hand: 'finish it from the pickup screen with the same orders (they hand back this approval and charge nothing)', suggest: sug }); }
  const parts = Array.isArray(x.parts) ? x.parts.filter(function (q) { return q && typeof q === 'object'; }) : [];
  if (parts.length) { const fp = parts.filter(function (q) { return q.fee && !q.ar; }), op = parts.filter(function (q) { return q.ar && !q.orderId; });
    return bookOnce1053(v, cid, cents, cp, store, note, by, o.at, { known: true, shop: parts.filter(function (q) { return !q.ar && !q.fee && q.orderId; }), ar: parts.filter(function (q) { return q.ar && q.orderId; }), other: op.length ? { cents: op.reduce(function (s, q) { return s + q.cents; }, 0) } : null,
      fee: fp.length ? fp.reduce(function (s, q) { return s + q.cents; }, 0) : 'solve', feeIn: !fp.length, what: what, door: 'sale', suggest: sug }); }
  const typed = String(o.orderNo || '').split(/[\s,;]+/).filter(Boolean);
  if (!typed.length) return { refused: 'A card-READER sale is booked only on the order it paid for — type every order number it paid for (several: "A, B"). Nothing was booked.' };
  const miss = typed.filter(function (n) { return !byNo[n]; })[0]; if (miss) return { refused: 'Order ' + miss + ' is not one of this customer\'s on this tablet — nothing was booked.' };
  return saleBook1053(v, cid, cents, cp, store, note, by, o.at, { shop: typed.filter(function (n, i) { return typed.indexOf(n) === i; }).map(function (n) { return byNo[n].id; }), typed: true, what: what, suggest: sug });
}
/* @card @money @owner @admin */
function saleBook1053(v, cid, cents, cp, store, note, by, at, sale) {
  return bookOnce1053(v, cid, cents, cp, store, note, by, at, Object.assign({ fee: 'solve', door: 'sale' }, sale, { shop: (sale.shop || []).map(function (id) { return { id: String(id) }; }), ar: (sale.ar || []).map(function (id) { return { id: String(id) }; }), other: sale.other ? {} : null }));
}
/* @card @money @owner @admin */
function credit1053(v, cid, cents, cp, store, note, what, gone, by, at, sug) {
  return bookOnce1053(v, cid, cents, cp, store, note, by, at, { gone: [gone], what: what, fee: 0, door: 'collect', suggest: !!sug });
}
/* @money */
function part1053(x) { if (x && typeof x === 'object') { const c = Number(x.cents); return { id: String(x.id || x.orderId || ''), cents: Number.isInteger(c) && c >= 0 ? c : null }; } return { id: String(x || ''), cents: null }; }
