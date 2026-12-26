'use strict';

const MAX_CENTS = 10000000;
const TYPED_MAX_CENTS = 100000;
const TYPED_AMOUNT_WHY = 'Enter an amount from $0.01 to $1,000';
/* @money @price */
function dollars(c) { return (Number(c) || 0) / 100; }

/* @price */
function lineDollars(line) {
  if (line && line.redo === true) return 0;
  let t = dollars(line && line.baseCents);
  ((line && line.upcharges) || []).forEach(function (u) { t += dollars(u.cents); });
  return t;
}
/* @price — one order charge in dollars */
function chargeDollars(u, sub) { return u.basis === 'percent' ? sub * (Number(u.percent) / 100) : dollars(u.cents); }
/* @price @tax @money */
function priceOrder(draft, taxRate) {
  const lines = (draft && draft.lines) || [], ups = (draft && draft.orderUpcharges) || [];
  const rate = Number(taxRate) || 0;
  if (draft && draft.comp) return { comp: true, rate: rate, lineCents: lines.map(function () { return 0; }), adjCents: ups.map(function () { return 0; }), subCents: 0, taxCents: 0, totalCents: 0, sub: 0, up: 0, tax: 0, total: 0 };
  let sub = 0; lines.forEach(function (l) { sub += lineDollars(l); });
  let up = 0; ups.forEach(function (u) { up += chargeDollars(u, sub); });
  let up2 = 0; ups.forEach(function (u) { up2 += chargeDollars(u, sub); });
  const taxable = sub + up2, tax = taxable * rate, total = sub + up + tax;
  const totalCents = Math.round(total * 100);
  const lineCents = lines.map(function (l) { return Math.round(lineDollars(l) * 100); });
  const adjCents = ups.map(function (u) { return Math.round(chargeDollars(u, sub) * 100); });
  let taxCents = Math.round(tax * 100);
  const diff = totalCents - (lineCents.reduce(function (a, b) { return a + b; }, 0) + adjCents.reduce(function (a, b) { return a + b; }, 0) + taxCents);
  if (diff !== 0) { let at = -1; ups.forEach(function (u, i) { if (u.basis === 'percent') at = i; }); if (at >= 0) adjCents[at] += diff; else taxCents += diff; }
  const subCents = lineCents.reduce(function (a, b) { return a + b; }, 0) + adjCents.reduce(function (a, b) { return a + b; }, 0);
  return { rate: rate, lineCents: lineCents, adjCents: adjCents, subCents: subCents, taxCents: taxCents, totalCents: totalCents, sub: sub, up: up, tax: tax, total: total };
}

const LINE_KEEP = ['priceId', 'service', 'pieces', 'hsl', 'brand', 'color', 'pattern', 'wfLbs', 'note', 'lineId', 'happyBag', 'stains', 'wfLoad', 'wfNote', 'photos', 'noTag'];
LINE_KEEP.push('detailBy', 'detailByName', 'detailAt');
/* @detail @price — a piece as the fold holds it, made back into a draft */
function draftLine(l) {
  const x = { desc: l.desc == null ? 'Piece' : l.desc, baseCents: l.baseCents != null ? l.baseCents : (l.cents || 0), upcharges: (l.upcharges || []).map(function (u) { return Object.assign({}, u); }) };
  LINE_KEEP.forEach(function (k) { if (l[k] != null) x[k] = l[k]; });
  if (l.prefOff) x.prefOff = l.prefOff.slice(); if (l.issue) x.issue = Object.assign({}, l.issue);
  redoKeep(l, x); typedKeep(l, x);
  return x;
}
/* @detail @price */
function redoKeep(l, out) { if (!l || l.redo !== true) return out; out.redo = true; const w = String(l.redoWhy == null ? '' : l.redoWhy).replace(/[<>]/g, '').trim().slice(0, 80); if (w) out.redoWhy = w;
  if (typeof l.redoBy === 'string' && l.redoBy) out.redoBy = l.redoBy.slice(0, 60); const bn = String(l.redoByName == null ? '' : l.redoByName).replace(/[<>]/g, '').trim().slice(0, 80); if (bn) out.redoByName = bn;
  return out; }
/* @detail @price */
function typedKeep(l, out) { if (!l || l.redo === true || typeof l.typedBy !== 'string' || !l.typedBy || !Number.isInteger(l.typedWas) || !String(l.typedWhy || '').trim()) return out;
  out.typedBy = l.typedBy.slice(0, 60); out.typedWhy = String(l.typedWhy).trim().slice(0, 80); out.typedWas = l.typedWas; const n = String(l.typedByName == null ? '' : l.typedByName).trim().slice(0, 80); if (n) out.typedByName = n; return out; }
/* @detail @price — an order as the fold holds it, back into the draft Detail reopens and assembly splits into bags */
function draftFromOrder(o) {
  return { lines: ((o && o.lines) || []).map(draftLine),
    orderUpcharges: ((o && o.adjustments) || []).map(function (a) { const x = { name: a.name, basis: a.basis || 'flat' }; if (x.basis === 'percent') x.percent = a.percent; else x.cents = a.cents; if (a.upId) x.upId = a.upId; if (a.reason) x.reason = a.reason; return x; }) };
}
/* @detail @price @fact — the order.detailed payload */
/* @price @money — ONE of each percent charge */
function oneOfEachPercent(ups) {
  const seen = Object.create(null);
  return (ups || []).filter(function (u) { if (!u || u.basis !== 'percent') return true; const pc = Number(u.percent), k1 = u.upId ? 'id:' + u.upId : null, k2 = pc > 0 ? 'nm:' + upNorm(u.name) + '@' + pc : null;
    if ((k1 && seen[k1]) || (k2 && seen[k2])) return false; if (k1) seen[k1] = true; if (k2) seen[k2] = true; return true; });
}
/* @price @money */
function buildDetailed(draft, taxRate) {
  draft = Object.assign({}, draft, { orderUpcharges: oneOfEachPercent(draft && draft.orderUpcharges) });
  const pr = priceOrder(Object.assign({}, draft, { comp: false }), taxRate);
  const lines = ((draft && draft.lines) || []).map(function (l, i) {
    const rd = !!(l && l.redo === true);
    const out = { desc: String(l.desc == null ? 'Piece' : l.desc).slice(0, 120), cents: pr.lineCents[i], baseCents: rd ? 0 : (Number(l.baseCents) || 0) };
    const ups = (l.upcharges || []).map(function (u) { const x = { name: String(u.name || 'Upcharge').slice(0, 80), cents: rd ? 0 : (Number(u.cents) || 0) }; if (u.upId) x.upId = String(u.upId); if (u.qty) x.qty = u.qty; if (u.reason) x.reason = String(u.reason).slice(0, 200); if (u.byPref) x.byPref = true; return x; });
    if (ups.length) out.upcharges = ups;
    LINE_KEEP.forEach(function (k) { if (l[k] != null && l[k] !== '') out[k] = l[k]; });
    redoKeep(l, out); typedKeep(l, out);
    if (l.prefOff && l.prefOff.length) out.prefOff = l.prefOff.slice(0, 20);
    if (l.issue && String(l.issue.note || '').trim()) { out.issue = { note: String(l.issue.note).slice(0, 300), done: !!l.issue.done }; if (l.issue.by) out.issue.by = String(l.issue.by).slice(0, 80); if (Number.isInteger(+l.issue.ts) && +l.issue.ts > 0) out.issue.ts = +l.issue.ts; }
    return out;
  });
  const adjustments = ((draft && draft.orderUpcharges) || []).map(function (u, i) {
    const a = { name: String(u.name || 'Charge').slice(0, 80), cents: pr.adjCents[i], basis: u.basis === 'percent' ? 'percent' : (u.basis || 'flat') };
    if (u.basis === 'percent') a.percent = Number(u.percent); if (u.upId) a.upId = String(u.upId); if (u.reason) a.reason = String(u.reason).slice(0, 200);
    return a;
  });
  let taxCents = pr.taxCents;
  if (draft && draft.comp) {
    const all = pr.lineCents.reduce(function (a, b) { return a + b; }, 0) + pr.adjCents.reduce(function (a, b) { return a + b; }, 0);
    adjustments.push({ name: 'No charge (comp)', cents: -all, basis: 'flat' }); taxCents = 0;
  }
  const payload = { lines: lines, adjustments: adjustments, taxCents: taxCents, taxRate: pr.rate };
  return { payload: payload, priced: draft && draft.comp ? Object.assign({}, pr, { taxCents: 0, totalCents: 0 }) : pr };
}

/* @price @split — one percent charge's identity across a cut */
function chargeKey(u) { return u && u.upId ? 'id:' + u.upId : 'nm:' + upNorm(u && u.name) + '@' + Number(u && u.percent); }
/* @price @split @money — the held money of an order, by percent charge and tax */
function heldMoney(o) { const pct = Object.create(null), def = Object.create(null); ((o && o.adjustments) || []).forEach(function (a) { if (a && a.basis === 'percent') { const k = chargeKey(a); pct[k] = (pct[k] || 0) + (Number(a.cents) || 0); if (!def[k]) def[k] = a; } }); return { pct: pct, def: def, tax: Number(o && o.taxCents) || 0 }; }
/* @price @split @money — `side` */
function carryRest(side, own, held) {
  const ownPct = heldMoney(own).pct, next = side.adjustments.map(function (a) {
    if (a.basis !== 'percent' || !(chargeKey(a) in held.pct)) return a.cents;
    const c = held.pct[chargeKey(a)] - (ownPct[chargeKey(a)] || 0); return c; });
  const listed = Object.create(null); side.adjustments.forEach(function (a) { if (a.basis === 'percent') listed[chargeKey(a)] = true; });
  const add = Object.keys(held.pct).filter(function (k) { return !listed[k] && held.def && held.def[k] && held.pct[k] - (ownPct[k] || 0) !== 0; }).map(function (k) {
    const d = held.def[k], a = { name: String(d.name || 'Charge').slice(0, 80), cents: held.pct[k] - (ownPct[k] || 0), basis: 'percent', percent: Number(d.percent) }; if (d.upId) a.upId = String(d.upId); if (d.reason) a.reason = String(d.reason).slice(0, 200); return a; });
  const tax = held.tax - own.taxCents;
  if (tax < 0 || next.some(function (c, i) { const was = side.adjustments[i].cents; return (was > 0 && c < 0) || (was < 0 && c > 0) || (was === 0 && side.adjustments[i].basis === 'percent' && c !== 0); })) return false;
  const total = side.lines.reduce(function (t, l) { return t + l.cents; }, 0) + next.reduce(function (t, c) { return t + c; }, 0) + add.reduce(function (t, a) { return t + a.cents; }, 0) + tax;
  if (total < 0 || (total - tax === 0 && tax !== 0)) return false;
  next.forEach(function (c, i) { side.adjustments[i].cents = c; }); add.forEach(function (a) { side.adjustments.push(a); }); side.taxCents = tax; return true;
}
/* @price @split — was this order cut from another, or cut itself */
function wasCut(o) { return !!(o && (((o.childOrders || []).length) || o.parentId || o.bagOf || o.splitFrom || ((o.splitTo || []).length))); }
/* @price @tax — priced at a rate other than the one it holds */
function rateMoved(o, rate) { return !!(o && typeof o.taxRate === 'number' && typeof rate === 'number' && o.taxRate !== rate); }
/* @price @split @money — an order cut in two */
function cutExact(o, partDraft, restDraft, rate) {
  const part = buildDetailed(partDraft, rate).payload, rest = buildDetailed(restDraft, rate).payload, held = heldMoney(o);
  if (dropsCharge(held, [part, rest])) return { part: part, rest: rest };
  if (rateMoved(o, rate)) return { part: part, rest: rest };
  if (!(rest.lines.length && carryRest(rest, part, held))) carryRest(part, rest, held);
  return { part: part, rest: rest };
}
/* @price @split — does the order hold a percent charge none of these priced payloads carries */
function dropsCharge(held, sides) { const on = Object.create(null); sides.forEach(function (s) { (s.adjustments || []).forEach(function (a) { if (a.basis === 'percent') on[chargeKey(a)] = true; }); }); return Object.keys(held.pct).some(function (k) { return !on[k]; }); }
/* @price @split @money — an order a cut touched */
function repriceKeep(o, draft, rate) {
  const b = buildDetailed(draft, rate);
  if (!wasCut(o) || (draft && draft.comp) || rateMoved(o, rate)) return b;
  const was = buildDetailed(draftFromOrder(o), rate).payload, held = heldMoney(o), wasH = heldMoney(was), drift = { pct: Object.create(null), tax: held.tax - wasH.tax };
  if (dropsCharge(held, [was])) return b;
  Object.keys(held.pct).forEach(function (k) { drift.pct[k] = held.pct[k] - (wasH.pct[k] || 0); });
  if (!drift.tax && !Object.keys(drift.pct).some(function (k) { return drift.pct[k]; })) return b;
  const now = heldMoney(b.payload), want = { pct: Object.create(null), tax: now.tax + drift.tax };
  Object.keys(now.pct).forEach(function (k) { want.pct[k] = now.pct[k] + (drift.pct[k] || 0); });
  const zero = { adjustments: [], taxCents: 0 }, p = b.payload;
  if (!carryRest(p, zero, want)) return b;
  const total = p.lines.reduce(function (t, l) { return t + l.cents; }, 0) + p.adjustments.reduce(function (t, a) { return t + a.cents; }, 0) + p.taxCents;
  return { payload: p, priced: Object.assign({}, b.priced, { adjCents: p.adjustments.map(function (a) { return a.cents; }), taxCents: p.taxCents, subCents: total - p.taxCents, totalCents: total }) };
}

/* @price @press — wet or dry press for an item, by its service */
function pressOf(item) { return item ? (/wet/i.test(String(item.service || '')) ? 'wet' : 'dry') : null; }
/* @price @press — pants, shorts, jeans, overalls and jumpsuits */
function creasable(item) { const nm = ((item && item.name) || '') + ' ' + ((item && item.cat) || ''); return /pant|short|cargo|jean|trouser|slack|overall|jumpsuit/.test(nm.toLowerCase()); }
/* @detail @garment — a heat-seal tag is 8 digits starting with 1 or 2 */
function validHsl(h) { return /^[12][0-9]{7}$/.test(String(h || '').trim()); }
/* @price @detail — the services in the picker's order */
function serviceOrder(names) { const wp = names.filter(function (k) { return /wet\s*press/i.test(k); }); return wp.concat(names.filter(function (k) { return !/wet\s*press/i.test(k); })); }
/* @price — a by-the-pound wash and fold item */
function isWashFold(item) { return !!item && item.rack === 'manual' && /lb|pound/i.test(String(item.name || '')); }
/* @price @detail — the upcharges a clerk may put on one piece */
function offeredForPiece(book, item) {
  const press = pressOf(item);
  return ((book && book.upcharges) || []).filter(function (u) {
    return !u.retired && u.level === 'item' && (!u.auto || isNewHslFee(u)) && (!press || !u.press || u.press === 'any' || u.press === press) && (!u.creaseOnly || (item && creasable(item)));
  });
}
/* @price @order — the charges a clerk may add to a whole order */
function offeredForOrder(book) { return ((book && book.upcharges) || []).filter(function (u) { return !u.retired && u.level === 'order' && !u.auto; }); }
/* @price @detail — is an order's charge line this upcharge */
function orderUpSame(x, u, book) {
  if (!x || !u) return false; if (x.upId === u.upId) return true; if (!book || x.name !== u.name) return false;
  const r = (book.upcharges || []).filter(function (y) { return y.upId === x.upId; })[0]; return !r || !!r.retired;
}

const EXCLUSIVE = ['woolsilkrayonlinen', 'dconly', 'linedry'];
const ONE_OF_NOTE = 'Only one of Wool/Silk/Rayon/Linen · DC only · Line Dry per piece — swapped';
/* @price — a charge name reduced to lowercase letters and digits, so spelling and case never make two charges of one */
function upNorm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
/* @price @garment — wool/silk/rayon/linen, DC only and line dry are one group, and a piece carries only one of them */
function exclusiveGroup(name) { return EXCLUSIVE.indexOf(upNorm(name)) >= 0 ? 'fabric-method' : null; }
/* @price @garment — the one-time heat-seal setup fee, known by its name */
function isNewHslFee(u) { const n = String((u && u.name) || ''); return /hsl/i.test(n) && /new/i.test(n); }

/* @price @detail — a charge on or off one piece */
function toggleLineUpcharge(line, up, opts) {
  opts = opts || {};
  const l = Object.assign({}, line, { upcharges: ((line && line.upcharges) || []).map(function (u) { return Object.assign({}, u); }) });
  if (line && line.prefOff) l.prefOff = line.prefOff.slice();
  const ex = l.upcharges.filter(function (x) { return x.upId === up.upId; })[0];
  const hsl = String(l.hsl || '').trim();
  if (!ex && isNewHslFee(up) && hsl && opts.hslFeeElsewhere) {
    const dup = opts.hslFeeElsewhere(hsl, up.upId);
    if (dup) return { refused: up.name + ' was already charged for heat-seal ' + hsl + ' on ' + dup + ' — it is a one-time setup fee' };
  }
  let note = null;
  if (!ex) { const g = exclusiveGroup(up.name); if (g && l.upcharges.some(function (x) { return exclusiveGroup(x.name) === g; })) { l.upcharges = l.upcharges.filter(function (x) { return exclusiveGroup(x.name) !== g; }); note = ONE_OF_NOTE; } }
  if (up.basis === 'stack') {
    if (!ex) l.upcharges.push({ upId: up.upId, name: up.name, qty: 1, cents: up.cents });
    else { ex.qty = (ex.qty || 1) + 1; if (ex.qty > (up.maxStack || 4)) l.upcharges.splice(l.upcharges.indexOf(ex), 1); else ex.cents = ex.qty * up.cents; }
  } else if (ex) {
    l.upcharges.splice(l.upcharges.indexOf(ex), 1);
    if (ex.byPref || isNewHslFee(ex)) { l.prefOff = l.prefOff || []; if (l.prefOff.indexOf(up.upId) < 0) l.prefOff.push(up.upId); }
  } else if (up.basis === 'manual') {
    const amt = Math.round(Number(opts.amountCents));
    if (!(amt > 0 && amt <= TYPED_MAX_CENTS)) return { needAmount: true };
    const u = { upId: up.upId, name: up.name, cents: amt }; if (opts.reason) u.reason = String(opts.reason).slice(0, 200); l.upcharges.push(u);
  } else { l.upcharges.push({ upId: up.upId, name: up.name, cents: up.cents }); if (l.prefOff) l.prefOff = l.prefOff.filter(function (x) { return x !== up.upId; }); }
  return { line: l, note: note };
}
/* @price @order — an order charge on or off */
function toggleOrderCharge(ups, up, opts) {
  opts = opts || {};
  const list = (ups || []).map(function (u) { return Object.assign({}, u); });
  const i = list.findIndex(function (x) { return orderUpSame(x, up, opts.book); });
  if (i >= 0) { list.splice(i, 1); return { orderUpcharges: list }; }
  if (up.basis === 'manual') {
    if (opts.percent != null) { const p = Number(opts.percent); if (!(p > 0 && p <= 100)) return { needAmount: true }; list.push(Object.assign({ upId: up.upId, name: up.name, basis: 'percent', percent: p }, opts.reason ? { reason: String(opts.reason).slice(0, 200) } : {})); return { orderUpcharges: list }; }
    const c = Math.round(Number(opts.amountCents)); if (!(c > 0 && c <= TYPED_MAX_CENTS)) return { needAmount: true };
    list.push(Object.assign({ upId: up.upId, name: up.name, basis: 'manual', cents: c }, opts.reason ? { reason: String(opts.reason).slice(0, 200) } : {})); return { orderUpcharges: list };
  }
  list.push(up.basis === 'percent' ? { upId: up.upId, name: up.name, basis: 'percent', percent: up.percent } : { upId: up.upId, name: up.name, basis: up.basis || 'flat', cents: up.cents });
  return { orderUpcharges: list };
}
/* @price @detail — wash and fold by the pound */
function washFoldLine(lbs, rateCents) {
  const lb = Math.round((Number(lbs) || 0) * 10) / 10;
  if (!(lb > 0)) return null;
  return { desc: lb + ' lb Wash & Fold', baseCents: Math.round(lb * dollars(rateCents) * 100), wfLbs: lb };
}
/* @order @detail — is this piece a wash & fold bag */
function wfLine(l) { return !!l && (l.wf === true || l.wfLbs != null || l.wfLoad === true); }
/* @order — the pieces on a ticket that are NOT a wash & fold bag */
function wfPieces(o) {
  if (!o) return 0; const ls = o.lines || [];
  if (ls.length) return ls.filter(function (l) { return !wfLine(l); }).length;
  if (o.kind === 'washfold') return 0;
  return Number(o.pieces != null ? o.pieces : o.pieceCount) || 0;
}
/* @order @render — what a ticket */
function wfQty(o, unit) {
  const list = Array.isArray(o) ? o : [o];
  let lb = 0, loads = 0, wait = 0, any = false, pcs = 0;
  list.forEach(function (x) {
    if (!x) return; const ls = (x.lines || []).filter(wfLine); pcs += wfPieces(x);
    if (!ls.length && x.kind !== 'washfold') return;
    any = true; let got = false;
    ls.forEach(function (l) { if (l.wfLoad) { loads++; got = true; } else if (Number(l.wfLbs) > 0) { lb += Number(l.wfLbs); got = true; } });
    if (!got) wait++;
  });
  if (!any) return null;
  lb = Math.round(lb * 10) / 10;
  const bits = []; if (lb > 0) bits.push(lb + ' lb'); if (loads) bits.push(loads + ' load' + (loads === 1 ? '' : 's'));
  if (wait) bits.push(bits.length || wait > 1 ? wait + ' to weigh' : 'to weigh');
  const q = '🧺 ' + bits.join(' + ');
  return unit && pcs ? pcs + ' ' + (unit === 'piece' && pcs !== 1 ? 'pieces' : unit) + ' · ' + q : q;
}

module.exports = {
  MAX_CENTS: MAX_CENTS, TYPED_MAX_CENTS: TYPED_MAX_CENTS, TYPED_AMOUNT_WHY: TYPED_AMOUNT_WHY, dollars: dollars, lineDollars: lineDollars, priceOrder: priceOrder, buildDetailed: buildDetailed, oneOfEachPercent: oneOfEachPercent, draftLine: draftLine, draftFromOrder: draftFromOrder,
  cutExact: cutExact, repriceKeep: repriceKeep, wasCut: wasCut,
  pressOf: pressOf, creasable: creasable, validHsl: validHsl, serviceOrder: serviceOrder, isWashFold: isWashFold,
  offeredForPiece: offeredForPiece, offeredForOrder: offeredForOrder, orderUpSame: orderUpSame, exclusiveGroup: exclusiveGroup, ONE_OF_NOTE: ONE_OF_NOTE, isNewHslFee: isNewHslFee,
  toggleLineUpcharge: toggleLineUpcharge, toggleOrderCharge: toggleOrderCharge, washFoldLine: washFoldLine,
  wfLine: wfLine, wfPieces: wfPieces, wfQty: wfQty
};
