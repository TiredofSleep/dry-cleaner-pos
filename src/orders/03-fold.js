/* @order @fold @owner — adding one fact to the orders (src/orders/03-fold.js) */
/* @order @owner @fact — who asked or decided an owner request */
function byErr(p) { return (isStr(p.by, 80) && (p.byId == null || isStr(p.byId, 64))) ? null : 'by names the person'; }
registry.registerType('order.discountRequested', { aggregate: AGG, tier: 'immediate',
  doc: 'An employee asked the owner for a discount. payload {orderId, amt (dollars, or a percent when isPct), isPct, reason, by (name), byId?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p);
    if (!(typeof p.amt === 'number' && p.amt > 0 && p.amt <= (p.isPct ? 100 : 100000))) return 'amt is dollars (or a percent up to 100)';
    if (typeof p.isPct !== 'boolean') return 'isPct is true or false';
    if (!isStr(p.reason, 200)) return 'a discount request needs a reason';
    return byErr(p) || happenedErr(p); } });
registry.registerType('order.voidRequested', { creates: ['reqId'], aggregate: AGG, tier: 'immediate',
  doc: 'An employee asked the owner to void an order. payload {orderId, reason, by (name), byId?, reqId?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isStr(String(p.reason || '').trim() ? p.reason : '', 200)) return 'a void request needs a reason'; if (p.reqId != null && !isStr(p.reqId, 64)) return 'reqId is a short id'; return byErr(p) || happenedErr(p); } });
registry.registerType('order.refundRequested', { creates: ['reqId'], aggregate: AGG, tier: 'immediate',
  doc: 'An employee asked the owner for a refund. payload {orderId, reqId, cents, mode (order | items), lineIds?, itemCount?, reason, by, byId?, payId?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isStr(p.reqId, 64)) return 'reqId names the request'; if (!isInt(p.cents, 1, 10000000)) return 'cents is what is refunded';
    if (p.mode !== 'order' && p.mode !== 'items') return 'mode is order or items'; if (p.lineIds != null && !(Array.isArray(p.lineIds) && p.lineIds.length <= 200 && p.lineIds.every(function (x) { return isStr(x, 64); }))) return 'lineIds lists the pieces';
    if (!isStr(p.reason, 200)) return 'a refund request needs a reason'; if (p.payId != null && !isStr(p.payId, 64)) return 'payId names the payment'; return byErr(p) || happenedErr(p); } });
registry.registerType('order.refundDecided', { aggregate: AGG, tier: 'immediate', doc: 'The owner decided a waiting refund request. payload {orderId, reqId?, status: approved|declined, by, byId?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (p.status !== 'approved' && p.status !== 'declined') return 'status is approved or declined'; return byErr(p) || happenedErr(p); } });
registry.registerType('order.refundPaid', { aggregate: AGG, tier: 'immediate', doc: 'An approved refund was paid back (the money is its own payment.refunded). payload {orderId, reqId?, cents?, txn?, by, byId?, happenedAt?}. direct: true — the OWNER\'s own refund with its mode, lineIds and reason; the order then waits for its fate (void | redo | keep) like a completed request.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (p.cents != null && !isInt(p.cents, 0, 10000000)) return 'cents is what went back'; if (p.txn != null && typeof p.txn !== 'string') return 'txn is the processor reference';
    if (p.direct != null) { if (p.direct !== true) return 'direct is true or absent'; if (!isStr(p.reqId, 64)) return 'a direct refund names itself (reqId)'; if (!isInt(p.cents, 1, 10000000)) return 'a direct refund says what went back'; if (p.mode !== 'order' && p.mode !== 'items') return 'mode is order or items'; if (p.lineIds != null && !(Array.isArray(p.lineIds) && p.lineIds.length <= 200 && p.lineIds.every(function (x) { return isStr(x, 64); }))) return 'lineIds lists the pieces'; if (!isStr(p.reason, 200)) return 'a refund needs a reason'; }
    return byErr(p) || happenedErr(p); } });
registry.registerType('order.refundDone', { aggregate: AGG, tier: 'immediate', doc: 'What happened to a refunded order. payload {orderId, reqId?, disposition: void|redo|keep, by, byId?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (['void', 'redo', 'keep'].indexOf(p.disposition) < 0) return 'disposition is void, redo or keep'; return byErr(p) || happenedErr(p); } });
['order.discountDecided', 'order.voidDecided'].forEach(function (t) {
  registry.registerType(t, { aggregate: AGG, tier: 'immediate',
    doc: 'The owner decided a waiting ' + (t === 'order.voidDecided' ? 'void' : 'discount') + ' request. payload {orderId, status: approved|declined, by (the owner), byId?, happenedAt?}.',
    validate: function (p) { if (needOrder(p)) return needOrder(p); if (p.status !== 'approved' && p.status !== 'declined') return 'status is approved or declined'; return byErr(p) || happenedErr(p); } });
});
registry.registerType('order.redoRequested', { aggregate: AGG, tier: 'immediate',
  doc: 'an employee asked the owner to make the whole order a Redo — no charge. payload {orderId, reason, by (name), byId?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isStr(p.reason, 200)) return 'a Redo request says why (up to 200 characters)'; return byErr(p) || happenedErr(p); } });
registry.registerType('order.redoDecided', { aggregate: AGG, tier: 'immediate',
  doc: 'the owner decided a waiting whole-order Redo request; approved makes the order a Redo. payload {orderId, status: approved|declined, by (the owner), byId?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (p.status !== 'approved' && p.status !== 'declined') return 'status is approved or declined'; return byErr(p) || happenedErr(p); } });
registry.registerType('order.redoSet', { aggregate: AGG, tier: 'immediate',
  doc: 'the owner made the whole order a Redo — no charge (on: true) or took it off (on: false). payload {orderId, on, reason?, by (the owner), byId?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (typeof p.on !== 'boolean') return 'on is true or false'; if (p.reason != null && !isStr(p.reason, 200)) return 'reason is up to 200 characters'; return byErr(p) || happenedErr(p); } });
registry.registerType('order.archived', { aggregate: AGG, tier: 'immediate',
  doc: 'Retired out of the shop\'s working set (v1 archive-pass.js): a settled order older than the cutoff. payload {orderId, run? (the month the hub\'s job ran, YYYY-MM, or v1), days? (the cutoff it used, 1..3650), src? (the copy of v1\'s decision: v1archive:<id>:<at>), happenedAt?}. Written only by the hub\'s monthly job or the copy from v1 (hub/authority.js HUB_ONLY). Not applied (a note) while the order is in the shop, claims a rack spot, has a void or refund in progress, has a PNP release waiting on the owner\'s review, or was pulled back within 90 days. The order stays in the fold (archFirst: the first time it retired — its place in the 🗄 search); only the working set leaves it out.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (p.run != null && !isStr(p.run, 40)) return 'run names the month the job ran (YYYY-MM) or v1'; if (p.days != null && !isInt(p.days, 1, 3650)) return 'days is the cutoff it used, 1..3650';
    if (p.src != null && !isStr(p.src, 120)) return 'src is a short reference'; return happenedErr(p); } });
registry.registerType('order.unarchived', { aggregate: AGG, tier: 'immediate',
  doc: 'Back among the shop\'s orders. payload {orderId, reason, hold? (ms — the older system archiveHold: not retired again for 90 days after it; default when it happened), src?, happenedAt?}.',
  validate: function (p) { if (needOrder(p)) return needOrder(p); if (!isStr(p.reason, 200)) return 'a pull back needs a reason (up to 200 characters)'; if (p.hold != null && !isInt(p.hold, 1, 8.64e15)) return 'hold is a time (ms)';
    if (p.src != null && !isStr(p.src, 120)) return 'src is a short reference'; return happenedErr(p); } });
const ARCHIVE_HOLD_MS = 90 * 86400000;
/* @order @archive @fold — why an order may NOT retire, from its own side */
function orderSideWhyNot(o, at) {
  if (!o) return 'is not held';
  if (!(o.voided || o.status === 'pickedup' || o.status === 'split')) return 'is still in the shop (' + o.status + ')';
  if (String(o.where || '').trim()) return 'still claims rack spot ' + o.where;
  if (o.voidReq && o.voidReq.status === 'pending') return 'has a void request waiting';
  if (o.refundReq && (o.refundReq.status === 'pending' || o.refundReq.status === 'approved' || o.refundReq.status === 'completed')) return 'has a refund in progress (' + o.refundReq.status + ')';
  if (o.unpaid && o.unpaid.review === 'pending') return 'has a PNP release waiting on the owner\'s review';
  if (+o.archiveHold && at - o.archiveHold < ARCHIVE_HOLD_MS) return 'was pulled back from the archive within 90 days';
  return null;
}
/* @order @archive — is this order retired out of the working set? */
function isArchived(o) { return !!(o && o.archived); }
/* @order @archive @fold — an order.archived onto the floor */
function archiveStep(s, o, p, e) {
  if (o.archived) return;
  const at = happened(p, e), why = orderSideWhyNot(o, at);
  if (why) { s.notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'an archive of ' + o.number + ', which ' + why }); return; }
  o.archived = { at: at, run: p.run || null, days: p.days || null, by: e.station || null }; s.archAt.set(o.id, at); s.archV++;
  if (!o.archFirst) o.archFirst = { at: at, n: ++s.archN };
}
/* @order @archive @fold — an archived order back among the shop's orders */
function unarchive(s, o, at, why, hold) {
  o.archived = null; o.unarchivedAt = at; o.unarchivedWhy = why; if (hold != null) o.archiveHold = hold; s.archAt.delete(o.id); s.archV++;
}

/* @order @fold — the order fields an order.set names */
function applySet(o, set, was) { if ('rush' in set) { o.rush = set.rush; o.rushSet = true; } if ('pieces' in set) o.pieces = set.pieces; if ('words' in set) applyWords(o, set.words);   if ('bagOf' in set) o.bagOf = set.bagOf; if ('alterations' in set) o.alterations = set.alterations; if ('fulfill' in set) { o.fulfill = set.fulfill || null; if (was && 'fulfill' in was) o.fulfillSet = true;   } if ('stopNote' in set) o.stopNote = set.stopNote; if ('deliverAfter' in set) o.deliverAfter = set.deliverAfter || null; if ('kind' in set) o.kind = set.kind; if ('store' in set) o.store = set.store; if ('readyTextHeldAt' in set) o.readyTextHeldAt = set.readyTextHeldAt; if ('prodDay' in set) o.prodDay = set.prodDay; if ('detailStore' in set) o.detailStore = set.detailStore; if ('rungStore' in set) o.rungStore = set.rungStore;   if ('custId' in set) { if (!o.custIdWas) o.custIdWas = o.custId; o.custId = set.custId; }   if ('redoOf' in set) o.redoOf = set.redoOf; if ('redoInto' in set) o.redoInto = set.redoInto;   if ('splitFrom' in set) o.splitFrom = set.splitFrom; if ('splitTo' in set) o.splitTo = set.splitTo.slice();   if ('childNumbers' in set) o.childNumbers = set.childNumbers.slice();   if ('looseOk' in set) o.looseOk = set.looseOk ? { at: set.looseOk.at, by: set.looseOk.by || '' } : null;   if ('remindersSent' in set) o.remindersSent = set.remindersSent.slice(); if ('storageApplied' in set) o.storageApplied = set.storageApplied.slice(); if ('laterPickup' in set) o.laterPickup = !!set.laterPickup; if ('refundedLines' in set) o.refundedLines = set.refundedLines.slice();     }
const INC = {
  /* @order @fold — nothing on the floor yet */
  init: function () { return { orders: new Map(), byNumber: new Map(), notes: [], bayClaims: new Map(), seq: new Map(), seqN: 0, archV: 0, archAt: new Map(), archN: 0 }; },
  /* @order @archive @fold — one fact onto the floor */
  step: function (s, e) {
    const p = e.payload || {}, o = (e.type !== 'order.received' && p.orderId) ? s.orders.get(p.orderId) : null, was = !!(o && o.archived);
    INC.stepBody(s, e);
    if (!was || !o.archived || e.type === 'order.archived' || e.type === 'order.unarchived') return;
    const why = orderSideWhyNot(o, Infinity); if (!why) return;
    unarchive(s, o, happened(p, e), e.type + ' moved it again', null);
    s.notes.push({ kind: 'unarchived', eventId: e.id, orderId: o.id, why: o.number + ' ' + why + ' (' + e.type + ')' });
  },
  /* @order @fold — one fact onto the floor */
  stepBody: function (s, e) {
    const orders = s.orders, byNumber = s.byNumber, notes = s.notes;
    const p = e.payload || {};
    if (e.type === 'order.received') {
      if (orders.has(p.orderId)) return;
      if (byNumber.has(p.number)) notes.push({ kind: 'duplicate-number', eventId: e.id, number: p.number, of: byNumber.get(p.number), why: 'two orders under number ' + p.number });
      else byNumber.set(p.number, p.orderId);
      orders.set(p.orderId, newOrder(s, p.orderId, p.number, p.custId, String(p.store), p.pieces, p.promise || null, !!p.rush, !!p.alterations, p.parentId || null, happened(p, e)));
      if (p.bagOf) orders.get(p.orderId).bagOf = p.bagOf;
      if (p.kind) orders.get(p.orderId).kind = p.kind;
      return;
    }
    const o = orders.get(p.orderId);
    if (!o) { notes.push({ kind: 'orphan', eventId: e.id, why: 'a ' + e.type + ' names order ' + p.orderId + ' that this copy does not hold' }); return; }
    if (e.type === 'order.discountRequested' || e.type === 'order.voidRequested') {
      const slot = e.type === 'order.discountRequested' ? 'discountReq' : 'voidReq';
      if (o[slot] && o[slot].status === 'pending') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a second ' + (slot === 'voidReq' ? 'void' : 'discount') + ' request for ' + o.number + ' while one is already waiting' }); return; }
      o[slot] = slot === 'discountReq' ? { amt: p.amt, isPct: p.isPct, reason: p.reason, by: p.by, at: happened(p, e), status: 'pending' } : { reason: p.reason, by: p.by, at: happened(p, e), status: 'pending' };
      if (p.byId) o[slot].byId = p.byId; if (p.reqId) o[slot].reqId = p.reqId;
      return;
    }
    if (e.type === 'order.discountDecided' || e.type === 'order.voidDecided') {
      const slot = e.type === 'order.discountDecided' ? 'discountReq' : 'voidReq';
      if (!o[slot] || o[slot].status !== 'pending') { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a decision on a ' + (slot === 'voidReq' ? 'void' : 'discount') + ' request for ' + o.number + ' that is not waiting' }); return; }
      o[slot].status = p.status; o[slot].decidedBy = p.by; o[slot].decidedAt = happened(p, e); return;
    }
    if (e.type === 'order.redoRequested' || e.type === 'order.redoDecided' || e.type === 'order.redoSet') {
      const bad = function (why) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: why + ' for ' + o.number }); };
      if (e.type === 'order.redoRequested') { if (o.redoReq && o.redoReq.status === 'pending') return bad('a second Redo request while one is already waiting'); if (o.redoAll) return bad('a Redo request on an order that is already a Redo');
        o.redoReq = { reason: p.reason, by: p.by, at: happened(p, e), status: 'pending' }; if (p.byId) o.redoReq.byId = p.byId; return; }
      if (e.type === 'order.redoDecided') { if (!o.redoReq || o.redoReq.status !== 'pending') return bad('a decision on a Redo request that is not waiting');
        o.redoReq.status = p.status; o.redoReq.decidedBy = p.by; o.redoReq.decidedAt = happened(p, e);
        if (p.status === 'approved') { o.redoAll = { by: p.by, at: happened(p, e), reason: o.redoReq.reason, askedBy: o.redoReq.by }; if (p.byId) o.redoAll.byId = p.byId; }
        return; }
      if (p.on) { o.redoAll = { by: p.by, at: happened(p, e), reason: p.reason || '' }; if (p.byId) o.redoAll.byId = p.byId; if (o.redoReq && o.redoReq.status === 'pending') { o.redoReq.status = 'approved'; o.redoReq.decidedBy = p.by; o.redoReq.decidedAt = happened(p, e); } }
      else o.redoAll = null;
      return;
    }
    if (e.type === 'order.refundRequested' || e.type === 'order.refundDecided' || e.type === 'order.refundPaid' || e.type === 'order.refundDone') {
      const r = o.refundReq, bad = function (why) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: why + ' for ' + o.number }); };
      if (e.type === 'order.refundRequested') { if (r && (r.status === 'pending' || r.status === 'approved' || r.status === 'completed')) return bad('a second refund request while one is in progress');
        o.refundReq = { reqId: p.reqId, cents: p.cents, mode: p.mode, lineIds: (p.lineIds || []).slice(), itemCount: p.itemCount || 0, reason: p.reason, by: p.by, at: happened(p, e), status: 'pending' }; if (p.byId) o.refundReq.byId = p.byId; if (p.payId) o.refundReq.payId = p.payId; return; }
      if (e.type === 'order.refundDecided') { if (!r || r.status !== 'pending') return bad('a decision on a refund request that is not waiting'); r.status = p.status; r.decidedBy = p.by; r.decidedAt = happened(p, e); return; }
      if (e.type === 'order.refundPaid' && p.direct) { if (r && (r.status === 'pending' || r.status === 'approved' || r.status === 'completed')) return bad('the owner\'s own refund while another refund is in progress');
        o.refundReq = { reqId: p.reqId, cents: p.cents, mode: p.mode, lineIds: (p.lineIds || []).slice(), itemCount: p.mode === 'items' ? (p.lineIds || []).length : (o.lines || []).length, reason: p.reason, by: p.by, at: happened(p, e), status: 'completed', direct: true, paidBy: p.by, paidAt: happened(p, e) }; if (p.byId) o.refundReq.byId = p.byId; if (p.txn) o.refundReq.refundTxn = p.txn;
        const dk = p.mode === 'items' ? (p.lineIds || []) : (o.lines || []).map(function (l, i) { return l.lineId || ('#' + i); }); o.refundedLines = (o.refundedLines || []).concat(dk.filter(function (k) { return (o.refundedLines || []).indexOf(k) < 0; })); return; }
      if (e.type === 'order.refundPaid') { if (!r || r.status !== 'approved') return bad('a refund paid that was not approved'); r.status = 'completed'; r.paidBy = p.by; r.paidAt = happened(p, e); if (p.txn) r.refundTxn = p.txn;
        const keys = r.mode === 'items' ? r.lineIds : (o.lines || []).map(function (l, i) { return l.lineId || ('#' + i); }); o.refundedLines = (o.refundedLines || []).concat(keys.filter(function (k) { return (o.refundedLines || []).indexOf(k) < 0; })); return; }
      if (!r || r.status !== 'completed') return bad('a refund finished that was not paid back'); r.status = 'done'; r.disposition = p.disposition; r.completedBy = p.by; r.completedAt = happened(p, e); return;
    }
    if (e.type === 'order.voided') {
      if (o.voided) return;
      if (o.status === 'pickedup' && !p.afterPickup) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a void of ' + o.number + ' after it was picked up (that is a refund)' }); return; }
      o.voided = true; o.voidReason = p.reason; o.voidedAt = happened(p, e); o.voidValue = p.value != null ? p.value : o.total; releaseBay(o); return;
    }
    if (e.type === 'order.voidNoted') {
      if (!o.voided) { notes.push({ kind: 'invalid', eventId: e.id, orderId: o.id, why: 'a void record for ' + o.number + ', which is not voided' }); return; }
      o.voidedAt = p.at; o.voidValue = p.value; o.voidReason = p.reason; o.voidNoted = true; return;
    }
    if (e.type === 'order.timesNoted') { ['pickedAt', 'deliveredAt', 'readyAt'].forEach(function (k) { if (k in p) o[k] = p[k]; }); o.timesNoted = true; return; }
