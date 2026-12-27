/* @fold @assemble @order — what an order shows, and assembly bays (src/orders/04-view.js) */
    if (e.type === 'order.happyBagReminded') { if (!o.happyBagReminded) o.happyBagReminded = happened(p, e); return; }
    if (e.type === 'order.archived') { archiveStep(s, o, p, e); return; }
    if (e.type === 'order.unarchived') { if (o.archived) unarchive(s, o, happened(p, e), p.reason, (Number.isInteger(p.hold) && p.hold > 0) ? p.hold : happened(p, e)); return; }
    if (o.voided && e.type === 'order.pickedup') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a pickup of ' + o.number + ', which is voided' }); return; }
    if (e.type === 'order.set' && p.set && !p.set.custId && lateFix(s, o, p, e)) return;
    if (o.voided && e.type === 'order.set' && p.set && p.set.custId) { applySet(o, { custId: p.set.custId }); return; }
    if (e.type === 'order.detailed' && p.record) { if (!(o.lines || []).length) o.lines = detailView(p).lines; return; }
    if (o.voided) return;
    if (e.type === 'order.split') {
      if (o.status === 'pickedup') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a split of ' + o.number + ' after it was picked up' }); return; }
      o.status = 'split'; o.splitInto = p.into.slice(); releaseBay(o); if (o.where) { o.whereWas = o.where; o.where = null; } return;
    }
    if (e.type === 'order.reminder') { if (!o.reminders.some(function (r) { return r.id === p.reminderId; })) o.reminders.push({ id: p.reminderId, text: p.text, done: false, auto: !!p.auto, at: happened(p, e) }); return; }
    if (e.type === 'order.reminderDone') { if (p.removed === true) { o.reminders = o.reminders.filter(function (r) { return r.id !== p.reminderId; }); return; } o.reminders.forEach(function (r) { if (r.id === p.reminderId) { r.done = p.done; if (p.text) r.text = p.text; } }); return; }
    if (e.type === 'order.set' && o.status === 'split') { applySet(o, p.set, p.was); bagsToo(s, o, p); return; }
    if (e.type === 'order.detailed' && p.splitParent) { if (o.status === 'split') applyDetail(o, p); else notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a split drop-off\'s price on ' + o.number + ', which is not split' }); return; }
    if (o.status === 'split') { if (e.type === 'order.scanned' || e.type === 'order.bagged') notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a ' + e.type + ' on ' + o.number + ', which is already split into its bags' }); return; }
    const up = function (to) { if (RANK[to] > RANK[o.status]) o.status = to; };
    if (e.type === 'order.detailed') {
      applyDetail(o, p); o.scanned = o.scanned.filter(function (id) { return o.lines.some(function (l) { return l.lineId === id; }); }); spotKeep(o); if (!p.atIntake) up('detailed'); return;
    }
    if (e.type === 'order.promised') { o.promise = p.promise; return; }
    if (e.type === 'order.noted') { o.note = p.note; return; }
    if (e.type === 'order.set') { applySet(o, p.set, p.was); bagsToo(s, o, p); return; }
    if (e.type === 'order.driverCounted') { o.driverCount = { bags: p.bags, pieces: p.pieces, at: happened(p, e), by: p.by || '' }; if (p.note) o.driverCount.note = p.note; return; }
    if (e.type === 'order.unpaidRelease') { o.unpaid = { cents: p.cents, reason: p.reason, initials: p.initials || '', followUpBy: p.followUpBy || null, review: p.review || null, at: happened(p, e), by: e.actor || null }; return; }
    if (e.type === 'order.unpaidReviewed') { if (!o.unpaid || o.unpaid.review !== 'pending') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a PNP review of ' + o.number + ', which has none waiting' }); return; } o.unpaid.review = 'ok'; o.unpaid.reviewedAt = happened(p, e); o.unpaid.reviewedBy = e.actor || null; return; }
    if (e.type === 'order.ready') { o.where = p.where; if (p.note != null) o.whereNote = p.note; if (!o.readyAt) o.readyAt = happened(p, e); up('ready'); releaseBay(o); return; }
    if (e.type === 'order.pickedup' && o.status === 'pickedup') notes.push({ kind: 'duplicate-pickup', eventId: e.id, orderId: o.id, why: o.number + ' was handed over again while it is already picked up — two devices may each have taken its money' });
    if (e.type === 'order.pickedup') { if (!o.pickedAt) o.pickedAt = happened(p, e); up('pickedup'); releaseBay(o); if (o.where) { o.whereWas = o.where; o.where = null; } delete o.atSpot; return; }    
    if (e.type === 'order.moved') { if (o.status === 'pickedup') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a rack move of ' + o.number + ' after it was picked up' }); return; } if (p.from && o.where && p.from !== o.where) notes.push({ kind: 'rack-moved-from', eventId: e.id, orderId: o.id, why: o.number + ' was moved from ' + p.from + ' but this copy had it at ' + o.where }); o.where = p.where; if (p.note != null) o.whereNote = p.note; if (p.where === ALT_SPOT) o.altOutAt = happened(p, e); return; }
    if (e.type === 'order.altBack') {
      if (o.where !== ALT_SPOT) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: o.number + ' came back from alterations but was not out (' + (o.where || 'no spot') + ')' }); return; }
      o.where = null; o.whereNote = null; o.altOutAt = null; o.altBackAt = happened(p, e); return; }
    if (e.type === 'order.unracked') {
      if (o.status !== 'ready') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'an un-rack of ' + o.number + ', which is not racked (' + o.status + ')' }); return; }
      o.status = 'inprocess'; o.whereWas = o.where; o.where = null; o.readyAt = null; o.unracked = { reason: p.reason, at: happened(p, e) }; return;
    }
    if (e.type === 'order.retagged') { if (!p.logOnly) (o.lines || []).forEach(function (l) { if (l.hsl === p.old) l.hsl = p.new; }); return; }
    if (e.type === 'order.pieceFlagged' || e.type === 'order.pieceCleared') {
      const ls = o.lines || []; let li = -1; if (p.lineId) ls.forEach(function (l, i) { if (l.lineId === p.lineId) li = i; }); if (li < 0 && !p.lineId) li = p.index;
      const l = ls[li]; if (!l) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a flag on a piece ' + o.number + ' does not have' }); return; }
      if (e.type === 'order.pieceFlagged') l.issue = { note: p.note, done: false, by: p.by || '', ts: happened(p, e) }; else delete l.issue;
      return;
    }
    if (e.type === 'order.spotting') {
      if (p.on && o.status === 'pickedup') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a piece of ' + o.number + ' sent to spotting after it was picked up' }); return; }
      p.lineIds.forEach(function (id) {
        if (!(o.lines || []).some(function (l) { return l.lineId === id; })) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a spotting mark names piece ' + id + ', which ' + o.number + ' does not hold' }); return; }
        if (p.on) { o.atSpot = o.atSpot || {}; o.atSpot[id] = { at: happened(p, e), via: p.via || '', by: p.by || '' }; } else spotOff(o, id);
      });
      return;
    }
    if (e.type === 'order.unassembled' || e.type === 'order.backToProcess') {
      const un = e.type === 'order.unassembled';
      if (un ? !(o.status === 'assembled' || o.status === 'ready') : !(RANK[o.status] >= RANK.assembled)) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: (un ? 'an un-assemble of ' : 'a back-into-process of ') + o.number + ', which is ' + o.status }); return; }
      if (!un && o.pickedAt) o.pickedAtWas = o.pickedAt; o.pickedAt = null;
      if (o.where) { o.whereWas = o.where; o.where = null; } o.whereNote = null; o.readyAt = null; o.assembledAt = null; releaseBay(o);
      o.scanned = (o.scanned || []).filter(function (id) { return (o.lines || []).some(function (l) { return l.lineId === id && l.happyBag; }); });
      o.status = 'inprocess'; o.backToProcess = { reason: p.reason, at: happened(p, e), by: p.by || '', unassembled: un, arCleared: p.arCleared || 0 }; return;
    }
    if (o.status === 'pickedup') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a ' + e.type + ' on ' + o.number + ' after it was picked up' }); return; }
    if (e.type === 'order.scanned') {
      if (!o.lines.some(function (l) { return l.lineId === p.lineId; })) { notes.push({ kind: 'orphan-piece', eventId: e.id, orderId: o.id, why: 'a scan names piece ' + p.lineId + ', which ' + o.number + ' does not hold (bagged already, or re-detailed without it)' }); return; }
      if (o.scanned.indexOf(p.lineId) < 0) o.scanned.push(p.lineId);
      spotOff(o, p.lineId);
      if (o.bay && p.bay && p.bay !== o.bay && e.station !== 'v1-shadow') notes.push({ kind: 'bay-split', eventId: e.id, orderId: o.id, bay: o.bay, put: p.bay, why: 'a piece of ' + o.number + ' was put in bay ' + p.bay + ' while ' + o.number + ' holds bay ' + o.bay });
      claimBay(s, o, p.bay, e); if (!o.startedAt) o.startedAt = happened(p, e); up('inprocess'); return;
    }
    if (e.type === 'order.unscanned') { o.scanned = o.scanned.filter(function (id) { return id !== p.lineId; }); return; }
    if (e.type === 'order.bay') { if (!p.bay) giveBayBack(s, o, e); else if (o.bay !== p.bay) { releaseBay(o); claimBay(s, o, p.bay, e); } return; }
    if (e.type === 'order.started') { claimBay(s, o, p.bay, e); if (!o.startedAt) o.startedAt = happened(p, e); up('inprocess'); return; }
    if (e.type === 'order.assembled') { releaseBay(o); if (p.bay) o.bayWas = p.bay; if (!o.assembledAt || (p.happenedAt && happened(p, e) < o.assembledAt)) o.assembledAt = happened(p, e); up('assembled'); return; }
    if (e.type === 'order.bagged') {
      const b = p.bag, rest = p.rest;
      if (orders.has(b.orderId)) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'bag ' + b.number + ' was already made' }); return; }
      const ids = function (ls) { return ls.map(function (l) { return l.lineId || ''; }).sort().join('|'); };
      const had = o.lines, after = b.lines.concat(rest.lines);
      if (had.length !== after.length || (had.every(function (l) { return l.lineId; }) && ids(had) !== ids(after))) notes.push({ kind: 'bag-pieces', eventId: e.id, orderId: o.id, why: o.number + ' held ' + had.length + ' piece(s); bag ' + b.number + ' took ' + b.lines.length + ' and left ' + rest.lines.length + ' — they do not match' });
      if (byNumber.has(b.number)) notes.push({ kind: 'duplicate-number', eventId: e.id, number: b.number, of: byNumber.get(b.number), why: 'two orders under number ' + b.number }); else byNumber.set(b.number, b.orderId);
      const isRem = b.kind === 'remainder';
      const ch = newOrder(s, b.orderId, b.number, o.custId, o.store, b.lines.length, b.promise || o.promise, o.rush, o.alterations, o.id, o.receivedAt);
      applyDetail(ch, b); ch.bagKind = b.kind; ch.reminders = o.reminders.map(function (r) { return Object.assign({}, r); });
      if (o.note) ch.note = o.note;
      if (o.fulfillSet) { ch.fulfill = o.fulfill; ch.fulfillSet = true; }
      if (isRem) ch.status = 'detailed';
      else { ch.status = 'assembled'; ch.bagOf = o.number; ch.bayWas = o.bay || o.bayWas; ch.assembledAt = happened(p, e); }
      orders.set(ch.id, ch);
      if (o.atSpot) ch.lines.forEach(function (l) { if (l.lineId && o.atSpot[l.lineId]) { ch.atSpot = ch.atSpot || {}; ch.atSpot[l.lineId] = o.atSpot[l.lineId]; } });
      applyDetail(o, rest); o.childOrders.push(ch.id);
      o.scanned = o.scanned.filter(function (id) { return o.lines.some(function (l) { return l.lineId === id; }); }); spotKeep(o);
      if (!o.lines.length) { o.status = 'split'; o.splitInto = o.childOrders.slice(); releaseBay(o); if (!o.assembledAt) o.assembledAt = happened(p, e); if (o.where) { o.whereWas = o.where; o.where = null; } }
      else if (p.releaseBay) giveBayBack(s, o, e);
      return;
    }
  },
  view: orderView
};
/* @order @archive @fold — the floor as fold() has always answered it */
function orderView(s) {
  const all = Array.from(s.orders.values());
  return { orders: all, working: s.archAt.size ? all.filter(function (o) { return !o.archived; }) : all.slice(), notes: s.notes.slice(), archivedRev: s.archV, archivedAt: s.archAt };
}
/* @order @fold — the one orders fold */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
/* @assemble @fold — claim a bay */
function claimBay(s, o, bay, e) {
  if (o.bay || !bay) return;
  bayHolders(s, bay).forEach(function (x) { if (x !== o && x.bay === bay && !x.voided && x.status !== 'split' && x.status !== 'pickedup' && x.lines.length) s.notes.push({ kind: 'bay-conflict', eventId: e.id, orderId: o.id, bay: bay, why: 'bay ' + bay + ' was given to ' + o.number + ' while ' + x.number + ' still holds it' }); });
  o.bay = bay; heldBy(s, bay).add(o);
}
/* @fold @assemble — who may hold a bay */
function heldBy(s, bay) { let c = s.bayClaims.get(bay); if (!c) { c = new Set(); s.bayClaims.set(bay, c); } return c; }
/* @fold @assemble — the orders holding `bay` NOW, in the order the fold met them */
function bayHolders(s, bay) {
  const c = s.bayClaims.get(bay), out = []; if (!c) return out;
  c.forEach(function (x) { if (x.bay === bay) out.push(x); else c.delete(x); });
  return out.length > 1 ? out.sort(function (a, b) { return s.seq.get(a.id) - s.seq.get(b.id); }) : out;
}
/* @fold @order — a new order as the fold first meets it */
function newOrder(s, id, number, custId, store, pieces, promise, rush, alterations, parentId, receivedAt) {
  return seqOrder(s, { id: id, number: number, custId: custId, store: store, pieces: pieces, promise: promise, rush: rush, alterations: alterations, parentId: parentId, splitInto: null,
    status: 'received', voided: false, voidReason: null, where: null, lines: [], adjustments: [], subtotal: 0, taxCents: 0, total: 0, taxRate: null,
    receivedAt: receivedAt, readyAt: null, pickedAt: null, reminders: [], scanned: [], bay: null, bayWas: null, childOrders: [], bagOf: null, bagKind: null, startedAt: null, assembledAt: null, discountReq: null, voidReq: null, redoReq: null, redoAll: null });
}
/* @assemble @fold — stamps an order with when the fold first met it, kept in the state beside it */
function seqOrder(s, o) { s.seq.set(o.id, ++s.seqN); return o; }
/* @detail @price @fold — a detail replaces the order's pieces and adjustments whole */
function applyDetail(o, p) {
  const dv = detailView(p); o.lines = dv.lines; o.adjustments = dv.adjustments;
  o.taxRate = p.taxRate != null ? p.taxRate : null;
  o.subtotal = o.lines.reduce(function (t, l) { return t + l.cents; }, 0) + o.adjustments.reduce(function (t, a) { return t + a.cents; }, 0);
  o.taxCents = p.taxCents; o.total = o.subtotal + o.taxCents;
}
/* @assemble @fold — an order leaving its assembly bay */
function releaseBay(o) { if (o.bay) { o.bayWas = o.bay; o.bay = null; } }
/* @assemble @fold — the pieces of an order sitting in its bay now */
function piecesInBay(o) { return (o.scanned || []).filter(function (id) { return (o.lines || []).some(function (l) { return l.lineId === id && !l.happyBag; }); }); }
/* @assemble @fold @invariant — order.bay 0 or a bag's releaseBay */
function giveBayBack(s, o, e) {
  if (!o.bay) return;
  const n = piecesInBay(o).length;
  if (!n) { releaseBay(o); return; }
  s.notes.push({ kind: 'bay-kept', eventId: e.id, orderId: o.id, bay: o.bay, pieces: n, why: 'a tablet gave bay ' + o.bay + ' back while ' + n + ' piece' + (n === 1 ? '' : 's') + ' of ' + o.number + (n === 1 ? ' was' : ' were') + ' still scanned onto it, so ' + o.number + ' keeps bay ' + o.bay });
}
/* @press @fold — a piece back from spotting */
function spotOff(o, id) { if (o.atSpot && o.atSpot[id]) { delete o.atSpot[id]; if (!Object.keys(o.atSpot).length) delete o.atSpot; } }
/* @press @fold — after the pieces change */
function spotKeep(o) { if (o.atSpot) Object.keys(o.atSpot).forEach(function (id) { if (!(o.lines || []).some(function (l) { return l.lineId === id; })) spotOff(o, id); }); }
/* @order @fold — what a person must look at */
function detectConflicts(events) { return fold(events).notes; }
/* @order @audit — each order note in the words a person reads */
function describe(d) {
  if (d.kind === 'duplicate-number') return { kind: 'orders-duplicate-number', note: 'Two different orders carry number ' + d.number + '. Both are kept, each with its own customer, clothes and money. A scan or a search of that number can open the other one, so open these two by the customer’s name, and check the name before a pickup or a payment. To give the later one a number of its own while nothing is paid on it: void it, take it in again as a new ticket, and put the new paper with the clothes.' }    ;
  if (d.kind === 'invalid') return { kind: 'orders-invalid', note: 'Not applied: ' + d.why + '. A person should review.' };
  if (d.kind === 'orphan') return { kind: 'orders-orphan', note: 'Held: ' + d.why + '. It applies once the order arrives.' };
  if (d.kind === 'bay-conflict') return { kind: 'orders-bay-conflict', note: 'Two orders on one assembly bay: ' + d.why + '. Check bay ' + d.bay + ' and move one order\'s clothes.' };
  if (d.kind === 'bay-kept') { const one = d.pieces === 1; return { kind: 'orders-bay-kept', note: 'An assembly bay was kept: ' + d.why + '. Another tablet scanned ' + (one ? 'that piece' : 'those pieces') + ' at the same moment, or ' + (one ? 'it was' : 'they were') + ' left in the bay. Nothing is lost: bag ' + (one ? 'it' : 'them') + ', or take ' + (one ? 'it' : 'them') + ' back out at Assembly, and bay ' + d.bay + ' is given back then.' }; }
  if (d.kind === 'bay-split') return { kind: 'orders-bay-split', note: 'A piece went to another assembly bay: ' + d.why + '. Move it to bay ' + d.bay + ' with the rest of the order — bay ' + d.put + ' may be given to the next order.' };
  if (d.kind === 'bag-pieces') return { kind: 'orders-bag-pieces', note: 'A bag does not account for every piece: ' + d.why + '. A person should check the bag against the ticket.' };
  if (d.kind === 'orphan-piece') return { kind: 'orders-orphan-piece', note: 'Not applied: ' + d.why + '.' };
  if (d.kind === 'duplicate-pickup') return { kind: 'orders-duplicate-pickup', note: 'Handed over TWICE: ' + d.why + '. Check the payments on it — a cash or check paid twice is money to give back.' };
  if (d.kind === 'rack-moved-from') return { kind: 'orders-rack-moved-from', note: 'Two rack moves crossed: ' + d.why + '. Check where the clothes really are.' };
  if (d.kind === 'late-fix') return { kind: 'orders-late-fix', note: 'Changed too late: ' + d.why + '. The ticket was left as it was, and no money moved. Nothing to do, unless the clothes are still here.' };
  if (d.kind === 'unarchived') return { kind: 'orders-unarchived', note: 'Back among the shop\'s orders: ' + d.why + '. It was archived; what moved it is live again.' };
  return { kind: 'orders-' + String(d.kind || 'note'), note: String(d.why || 'an order question') };
}
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: detectConflicts, describe: describe,
  doc: 'The floor as facts. Status only moves forward (received < detailed < in process < assembled < ready < picked up); a void is terminal and refused after pickup. The station records the priced result; the fold only adds. Assembly: scans claim a bay, a bag becomes its own order in one fact, an emptied drop-off is a Split container.' });

module.exports = { fold: fold, detectConflicts: detectConflicts, describe: describe, detailView: detailView, AGG: AGG, RANK: RANK, dollars: dollars, isArchived: isArchived, orderSideWhyNot: orderSideWhyNot, ARCHIVE_HOLD_MS: ARCHIVE_HOLD_MS };
