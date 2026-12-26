'use strict';
const pricing = require('./pricing');
const rack = require('./rack');
const refundM = require('./refund');
const prepayM = require('./prepay');
const registryM = require('./registry'); require('../aggregates/orders');
const COMP_NAME = 'No charge (comp)';
const SPLIT_DEFAULT_WHY = /^(at\s+spotting|finished)$/i;
/* @split @print — a note without the "<why> */
function splitNoteOff(note) {
  const s = String(note == null ? '' : note), m = /^([\s\S]*?)\s—\ssplit from #[0-9A-Za-z.-]+(\s·\s[\s\S]*)?$/.exec(s);
  if (!m) return s;
  const why = m[1].trim(), rest = String(m[2] || '').replace(/^\s·\s/, '').trim();
  return [SPLIT_DEFAULT_WHY.test(why) ? '' : why, rest].filter(Boolean).join(' · ');
}
/* @split @assemble — is this piece already finished */
function lineDone(o, l) { return o.status === 'assembled' || o.status === 'ready' || !!(l && l.happyBag) || (o.scanned || []).indexOf(l && l.lineId) >= 0; }
/* @split @price @money */
function shareBack(p, offs) {
  p.adjustments = (p.adjustments || []).map(function (a) {
    const m = /^share1080:(\d+)$/.exec(String((a && a.upId) || '')), was = m ? offs[Number(m[1])] : null; if (!was) return a;
    const b = { name: String(was.name || a.name || 'Discount').slice(0, 80), cents: a.cents, basis: was.basis || 'flat' };
    if (was.upId) b.upId = String(was.upId); if (was.reason) b.reason = String(was.reason).slice(0, 200);
    return b.cents === 0 ? null : b;
  }).filter(function (a) { return a !== null; });
  return p;
}
/* @split @price @money */
function shareFits(cut, offs, oid) {
  const sum = function (k) { return [cut.part, cut.rest].reduce(function (s, p) { return s + (p.adjustments || []).filter(function (a) { return a && a.upId === 'share1080:' + k; }).reduce(function (t, a) { return t + (Number(a.cents) || 0); }, 0); }, 0); };
  if (!offs.every(function (a, k) { return sum(k) === (Number(a.cents) || 0); })) return false;
  const part = shareBack(Object.assign({}, cut.part), offs), rest = shareBack(Object.assign({}, cut.rest), offs), def = registryM.typeDef('order.detailed');
  if (def.validate(Object.assign({ orderId: String(oid) }, part)) || def.validate(Object.assign({ orderId: String(oid) }, rest))) return false;
  cut.part = part; cut.rest = rest; return true;
}
/* @split @order @fact */
function splitPlan(o, idxs, x) {
  x = x || {}; const lines = (o && o.lines) || [];
  if (!o || o.voided || o.status === 'split' || o.status === 'pickedup') return { refused: 'This order cannot be split' + (o ? ' (' + (o.voided ? 'voided' : o.status) + ')' : '') };
  if (refundM.refundTouched(o, x.money)) return { refused: o.number + ' has a refund on it (asked or given back) — a split could give the same money back twice, so it is not split. Hand the whole ticket over, or the owner sorts it first' };
  if (lines.length < 2) return { refused: 'Only one piece on this order — change its promise date to re-promise the whole order if it is not ready.' };
  const pick = (idxs || []).map(Number).filter(function (i, k, a) { return Number.isInteger(i) && i >= 0 && i < lines.length && a.indexOf(i) === k; }).sort(function (a, b) { return a - b; });
  if (!pick.length) return { refused: 'Check at least one piece to split off' };
  if (pick.length >= lines.length) return { refused: 'Leave at least one piece on the original. To move the whole order, change its promise date.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(x.promise || ''))) return { refused: 'Set a new promised date for the held pieces' };
  const moved = pick.map(function (i) { return lines[i]; }), rest = lines.filter(function (l, i) { return pick.indexOf(i) < 0; });
  const garment = function (l) { return !(l && l.happyBag); };
  if (!moved.some(garment)) return { refused: 'The Happy Bag goes with the garments — check a garment to split off' };
  if (!rest.some(garment)) return { refused: 'Leave at least one garment on the original. To move the whole order, change its promised date.' };
  const allDone = moved.every(function (l) { return lineDone(o, l); });
  if (x.spotting && x.mode === 'finished' && allDone) return { refused: 'Pieces going to spotting are not finished — choose 🔁 Back into production (they are scanned at Assembly when they come back), or untick 🧴 They go to spotting to keep them ready' };
  if (allDone && !x.mode && !x.spotting) return { ask: true };
  const finished = allDone && x.mode === 'finished', typed = String(x.why || '').trim(), why = typed && !SPLIT_DEFAULT_WHY.test(typed) ? typed : '';
  const id = x.newId, num = x.number, rate = x.rate != null ? x.rate : (o.taxRate || 0), f = [];
  const rcv = { orderId: id, number: num, custId: o.custId, store: String(o.store), pieces: moved.length, promise: finished ? (o.promise || x.today) : x.promise };
  if (o.kind) rcv.kind = o.kind;
  if (o.rush) rcv.rush = true;
  f.push({ type: 'order.received', key: id, payload: rcv });
  const ups = pricing.draftFromOrder(o).orderUpcharges, pct = ups.filter(function (u) { return u.basis === 'percent'; });
  const isComp = function (u) { return u.basis !== 'percent' && u.name === COMP_NAME; };
  const offs = ups.some(isComp) ? [] : (o.adjustments || []).filter(function (a) { return a && a.basis !== 'percent' && (Number(a.cents) || 0) < 0; });
  const so = offs.length ? refundM.shareTicket(o) : o, sups = so === o ? ups : pricing.draftFromOrder(so).orderUpcharges, spct = sups.filter(function (u) { return u.basis === 'percent'; });
  const cut = pricing.cutExact(so, { lines: moved.map(pricing.draftLine), orderUpcharges: spct }, { lines: rest.map(pricing.draftLine), orderUpcharges: sups }, rate);
  if (so !== o && !shareFits(cut, offs, o.id)) { const was = pricing.cutExact(o, { lines: moved.map(pricing.draftLine), orderUpcharges: pct }, { lines: rest.map(pricing.draftLine), orderUpcharges: ups }, rate); cut.part = was.part; cut.rest = was.rest; }
  const compOwes = (o.lines || []).reduce(function (t, l) { return t + (Number(l && l.cents) || 0); }, 0) + (o.adjustments || []).reduce(function (t, a) { return t + (Number(a && a.cents) || 0); }, 0) + (Number(o.taxCents) || 0);
  if (ups.some(isComp) && compOwes > 0) return { refused: o.number + ' is a no-charge ticket (🔁 Redo) that has had a charge added since — it is not split. Hand the whole ticket over, or the owner sorts its price first' };
  if (ups.some(isComp)) { cut.part =pricing.buildDetailed({ lines: moved.map(pricing.draftLine), orderUpcharges: pct, comp: true }, rate).payload; cut.rest = pricing.buildDetailed({ lines: rest.map(pricing.draftLine), orderUpcharges: ups.filter(function (u) { return !isComp(u); }), comp: true }, rate).payload; }
  const priceBad = [cut.part, cut.rest].map(function (p) { return registryM.typeDef('order.detailed').validate(Object.assign({ orderId: String(o.id) }, p)); });
  if (priceBad[0] || priceBad[1]) {
    const off = ups.filter(function (u) { return u.basis !== 'percent' && !isComp(u) && (Number(u.cents) || 0) < 0; }).reduce(function (s, u) { return s - u.cents; }, 0);
    const pieces = (o.lines || []).reduce(function (s, l) { return s + (Number(l && l.cents) || 0); }, 0), dol = '$' + (off / 100).toFixed(2) + ' off on ' + o.number;
    return { refused: off > 0 && off >= pieces ? 'The ' + dol + ' is more than its pieces cost — it is not split. Hand the whole ticket over, or the owner sorts its price first' : off > 0 ? 'The ' + dol + ' would leave one of the two tickets below $0.00 — it is not split. Split off other pieces, or hand the whole ticket over' : 'This split cannot be priced (' + (priceBad[1] || priceBad[0]) + ') — it is not split' };
  }
  f.push({ type: 'order.detailed', key: id, payload: Object.assign({ orderId: id }, cut.part) });
  const toSpot = finished ? [] : moved.filter(function (l) { return l.lineId && (x.spotting || (o.atSpot && o.atSpot[l.lineId])); }).map(function (l) { return l.lineId; });
  if (toSpot.length) f.push({ type: 'order.spotting', key: id, payload: { orderId: id, lineIds: toSpot, on: true, via: 'split from #' + String(o.number).slice(0, 40) } });
  const note = [splitNoteOff(o.note).trim(), why].filter(Boolean).join(' · ').slice(0, 2000);
  if (note) f.push({ type: 'order.noted', key: id, payload: { orderId: id, note: note } });
  const cs = { splitFrom: String(o.number).slice(0, 40) }; if (o.fulfill) cs.fulfill = o.fulfill;
  f.push({ type: 'order.set', key: id, payload: { orderId: id, set: cs } });
  if (finished) { f.push({ type: 'order.assembled', key: id, payload: { orderId: id } }); if (o.status === 'ready' && o.where) f.push({ type: 'order.ready', key: id, payload: { orderId: id, where: o.where } }); }
  f.push({ type: 'order.detailed', key: o.id, payload: Object.assign({ orderId: o.id }, cut.rest) });
  f.push({ type: 'order.set', key: o.id, payload: { orderId: o.id, set: { splitTo: (o.splitTo || []).concat(String(num).slice(0, 40)).slice(-50) } } });
  const stillIn = rest.some(function (l) { return !l.happyBag && (o.scanned || []).indexOf(l.lineId) >= 0; });
  if (o.status === 'inprocess' && o.bay && !rack.reassembling(o) && !stillIn && rest.every(function (l) { return lineDone(o, l); })) f.push({ type: 'order.bay', key: o.id, payload: { orderId: o.id, bay: 0 } });
  if (x.money) {
    const sum = function (p) { return (p.lines || []).reduce(function (t, l) { return t + (l.cents || 0); }, 0) + (p.adjustments || []).reduce(function (t, a) { return t + (a.cents || 0); }, 0) + (p.taxCents || 0); };
    const det = function (k) { return f.filter(function (z) { return z.type === 'order.detailed' && z.key === k; })[0].payload; }, kidT = sum(det(id)), keepT = sum(det(o.id));
    const mv = prepayM.splitCarry(o, keepT, id, kidT, x.money);
    if (mv.left > 0) return { refused: o.number + ' holds $' + (mv.left / 100).toFixed(2) + ' more than its two tickets would cost (money paid ahead, store credit or a cash rounding the split cannot move by itself) — nothing was split. The owner sorts that money first; or hand the whole ticket over.' };
    mv.facts.forEach(function (z) { f.push(z); });
  }
  return { facts: f, finished: finished, moved: moved.length };
}
/* @order @split @fact */
function mergePlan(loose, keep, money, collections, rate) {
  if (!loose || !keep || loose.id === keep.id || loose.voided || keep.voided) return { refused: 'Already handled' };
  if (rate == null) return { refused: 'No sales tax for the keeper\'s store in the price book' };
  const m = money || {}, stuck = [];
  const pays = (m.payments || []).filter(function (p) { return !p.voided && (p.orderId === loose.id || ((p.alloc || {})[loose.id] || 0) > 0); });
  const rPays = pays.filter(function (p) { return refundM.isRoundPay(p); }), rChgs = (m.charges || []).filter(function (c) { return !c.voided && c.orderId === loose.id && c.rounding; });
  const pair = rPays.reduce(function (s, p) { return s + (p.cents || 0); }, 0) === rChgs.reduce(function (s, c) { return s + (c.cents || 0); }, 0);
  if (pays.some(function (p) { return !p.prepay && !(pair && rPays.indexOf(p) >= 0); })) stuck.push('a payment taken at a hand-over');
  if ((m.charges || []).some(function (c) { return !c.voided && c.orderId === loose.id && !(pair && rChgs.indexOf(c) >= 0); })) stuck.push('a charge on an account');
  if (((collections && collections.list) || []).some(function (r) { return r.status === 'open' && r.orderId === loose.id; })) stuck.push('an open chase record');
  const em = (m.earmarks || {})[loose.id]; if (em && (em.cents - em.drawn) > 0) stuck.push('store credit set against it');
  if (refundM.refundTouched(loose, m)) stuck.push('a refund on it (asked or given back)');
  if (stuck.length) return { refused: loose.number + ' has ' + stuck.join(', ') + ' — the system never moves those by itself. Sort that first, then merge.' };
  const facts = [], dl = pricing.draftFromOrder(loose), dk = pricing.draftFromOrder(keep); let cents = 0;
  if (dl.lines.length || dl.orderUpcharges.length) {
    const draft = { lines: dk.lines.concat(dl.lines), orderUpcharges: dk.orderUpcharges.concat(dl.orderUpcharges) };
    facts.push({ type: 'order.detailed', key: keep.id, payload: Object.assign({ orderId: keep.id }, pricing.buildDetailed(draft, rate).payload) });
  }
  pays.forEach(function (p) { const c = p.prepay ? ((p.alloc || {})[loose.id] || 0) : 0;   if (c > 0) { cents += c; facts.push({ type: 'deposit.moved', key: p.custId, payload: { paymentId: p.id, from: loose.id, to: keep.id, cents: c } }); } });
  const held = (((m.orders || {})[loose.id] || {}).roundHeld) || 0; if (held > 0) prepayM.roundMoves(loose.custId, loose.id, keep.id, held).forEach(function (f) { facts.push(f); });
  facts.push({ type: 'order.voided', key: loose.id, payload: { orderId: loose.id, reason: ('merged into ' + keep.number).slice(0, 200), value: 0 } });
  return { facts: facts, moved: { pieces: dl.lines.length, cents: cents } };
}
module.exports = { splitPlan: splitPlan, lineDone: lineDone, mergePlan: mergePlan, splitNoteOff: splitNoteOff };
