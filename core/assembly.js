'use strict';
const STORES = require('./stores');
const pricing = require('./pricing');

/* @bag — a bag's sequence as two digits */
function two(n) { return String(n).padStart(2, '0'); }

/* @assemble @bag — a big item */
function isComforter(line, item) { const it = line && line.priceId && item ? item(line.priceId) : null; const hay = ((it && it.name) || '') + ' ' + ((line && line.desc) || ''); return /comforter|duvet|quilt|blanket|bedspread|coverlet|sleeping\s*bag|rug|drape|curtain/i.test(hay); }
/* @assemble @bag — a wash & fold piece */
function isWashFold(line, item) { const it = line && line.priceId && item ? item(line.priceId) : null; return !!((it && it.rack === 'manual') || (line && line.wfLbs != null)); }
/* @assemble @bag — the Happy Bag placeholder */
function isNoScan(line) { return !!(line && line.happyBag); }
/* @assemble @bag — a heavy-starch piece, or a jacket or coat */
function isThick(line, item) {
  if (!line) return false;
  if ((line.upcharges || []).some(function (u) { return /heavy\s*starch/i.test(u.name || ''); })) return true;
  const it = line.priceId && item ? item(line.priceId) : null; if (!it) return false;
  return it.cat === 'Jacket' || it.cat === 'Coat' || /\b(jacket|coat)\b/i.test(it.name || '');
}

/* @assemble — an order holds its bay only while it is live and has pieces */
function holdsBay(o) { return !!(o && o.bay && !o.voided && o.status !== 'split' && o.status !== 'pickedup' && (o.lines || []).length > 0); }
/* @assemble — the lowest bay no live order holds */
function nextBay(orders) { const used = {}; (orders || []).forEach(function (o) { if (holdsBay(o)) used[o.bay] = 1; }); let b = 1; while (used[b]) b++; return b; }

/* @assemble @bag @split */
function planBags(o, opts) {
  opts = opts || {};
  const whole = !!opts.whole, maxSize = whole ? 100000 : (opts.maxSize || 5), item = opts.item || function () { return null; };
  const scanned = new Set(o.scanned || []);
  let lines = (o.lines || []).slice();
  const assembled = function (l) { return scanned.has(l.lineId); };
  const onBoard = function (l) { return assembled(l) || isNoScan(l); };
  const out = [];
  const take = function (group, kind, thick) { const ids = group.map(function (l) { return l.lineId; }); lines = lines.filter(function (l) { return ids.indexOf(l.lineId) < 0; }); out.push({ lineIds: ids, kind: kind, thick: thick || 0 }); };
  if (!whole) lines.filter(function (l) { return assembled(l) && isComforter(l, item); }).forEach(function (l) { take([l], 'comforter'); });
  for (;;) {
    const board = lines.filter(function (l) { return onBoard(l) && !isWashFold(l, item) && (whole || !isComforter(l, item)); });
    const remain = lines.filter(function (l) { return !isWashFold(l, item) && (whole || !isComforter(l, item)); });
    if (!board.length) break;
    const atEnd = board.length === remain.length;
    const hb = board.filter(isNoScan), boardG = board.filter(function (l) { return !isNoScan(l); }), remainG = remain.filter(function (l) { return !isNoScan(l); });
    if (!boardG.length) break;
    const bagsNeeded = Math.max(1, Math.ceil(remainG.length / maxSize));
    const perBag = Math.min(maxSize, Math.ceil(remainG.length / bagsNeeded));
    if (boardG.length < perBag && !atEnd) break;
    const grp = boardG.slice(0, perBag);
    const thick = grp.filter(function (l) { return isThick(l, item); }).length;
    take(grp.concat(hb), 'garments', thick);
  }
  for (;;) {
    const wfB = lines.filter(function (l) { return assembled(l) && isWashFold(l, item); }), wfR = lines.filter(function (l) { return isWashFold(l, item); });
    if (!wfB.length) break;
    if (wfB.length >= maxSize || wfB.length === wfR.length) take(wfB.slice(0, maxSize), 'wf'); else break;
  }
  return out;
}
/* @assemble — a drop-off gives its bay back once nothing it still holds is physically in the bay */
function releaseAfter(o, plan, opts) {
  if (!plan || !plan.length) return false;
  const item = (opts && opts.item) || function () { return null; }, scanned = new Set(o.scanned || []), taken = new Set();
  plan.forEach(function (g) { g.lineIds.forEach(function (id) { taken.add(id); }); });
  const left = (o.lines || []).filter(function (l) { return !taken.has(l.lineId); });
  return !left.some(function (l) { return (scanned.has(l.lineId) || isNoScan(l)) && !isWashFold(l, item) && !isComforter(l, item); });
}
/* @assemble @bag — bag this bay now */
function planManual(o, opts) {
  opts = opts || {}; const size = opts.maxSize || 5, scanned = new Set(o.scanned || []);
  const board = (o.lines || []).filter(function (l) { return scanned.has(l.lineId) || isNoScan(l); });
  const out = []; for (let i = 0; i < board.length; i += size) out.push({ lineIds: board.slice(i, i + size).map(function (l) { return l.lineId; }), kind: 'manual' });
  return out;
}
/* @assemble @bag — the garment count that decides whether bulk bagging asks */
function bulkGarments(o, opts) { const item = (opts && opts.item) || function () { return null; }; return (o.lines || []).filter(function (l) { return !isWashFold(l, item) && !isNoScan(l); }).length; }

/* @bag @split — an order that is a bag spun off a drop-off */
function isBag(o) { return !!(o && o.bagOf); }
/* @bag @order — the next <drop-off>-NN in sequence, never a number any order already has */
function bagNumber(parent, orders, extraTaken) {
  const taken = new Set((orders || []).map(function (x) { return x.number; }).concat(extraTaken || []));
  const bags = (orders || []).filter(function (x) { return x.parentId === parent.id && isBag(x); }).length + (extraTaken || []).length;
  let seq = bags + 1, num = parent.number + '-' + two(seq);
  while (taken.has(num)) { seq++; num = parent.number + '-' + two(seq); }
  return num;
}
/* @bag @split @fact — the order.bagged payloads for a plan, and whether the drop-off gives its bay back */
function buildBagging(parent, plan, ctx) {
  const out = buildBags(parent, plan, ctx);
  if (out.length && out[out.length - 1].rest.lines.length) {
    const rel = ctx.release === 'always' ? true : ctx.release === 'never' ? false : releaseAfter(parent, plan.filter(function (g) { return g.kind !== 'remainder'; }), { item: ctx.item });
    if (rel) out[out.length - 1].releaseBay = true;
  }
  return out;
}
/* @bag @price @split */
function buildBags(parent, plan, ctx) {
  const out = [], made = [];
  let lines = (parent.lines || []).slice(), charges = pricing.draftFromOrder(parent).orderUpcharges, held = parent;
  let first = true;
  (plan || []).forEach(function (g) {
    const takeLines = lines.filter(function (l) { return g.lineIds.indexOf(l.lineId) >= 0; });
    if (!takeLines.length) return;
    const number = g.number || bagNumber(parent, ctx.orders, made);
    const bagCharges = (g.kind === 'remainder' ? charges.filter(function (u) { return u.basis === 'percent'; }) : charges.filter(function (u) { return u.basis === 'percent' || first; })).map(function (u) { return Object.assign({}, u); });
    lines = lines.filter(function (l) { return g.lineIds.indexOf(l.lineId) < 0; });
    if (first && g.kind !== 'remainder') charges = charges.filter(function (u) { return u.basis === 'percent'; });
    const cut = pricing.cutExact(held, { lines: takeLines.map(pricing.draftLine), orderUpcharges: bagCharges }, { lines: lines.map(pricing.draftLine), orderUpcharges: charges }, ctx.rate);
    const bag = cut.part, rest = cut.rest; held = rest;
    const b = Object.assign({ orderId: ctx.newId(), number: number, kind: g.kind || 'garments' }, bag);
    if (g.kind === 'remainder') { b.promise = g.promise; } else { made.push(number); if (first) first = false; }
    out.push({ orderId: parent.id, bag: b, rest: rest });
  });
  return out;
}
/* @rack — the automatic rack spot a finished bag gets at the plant */
function rackSpot(customer, mode) {
  if (mode === 'manual') return '';
  const c = customer || {};
  const ph = (c.phones || []).filter(function (p) { return p && p.primary; })[0] || (c.phones || [])[0] || {};
  const phone = String(ph.number || '').replace(/\D/g, '');
  const loc = mode === 'abc' ? 'ABC: ' + String(c.last || '').toUpperCase() : '#' + phone.slice(-2);
  const s = loc.trim(); if (!s || s === '#' || /^ABC:\s*$/i.test(s)) return '';
  return loc;
}
/* @rack @store */
function isPlant(storeId) { return String(storeId) === String(STORES.plantId); }

module.exports = { two: two, isComforter: isComforter, isWashFold: isWashFold, isNoScan: isNoScan, isThick: isThick, holdsBay: holdsBay, nextBay: nextBay,
  planBags: planBags, planManual: planManual, releaseAfter: releaseAfter, bulkGarments: bulkGarments, isBag: isBag, bagNumber: bagNumber, buildBagging: buildBagging,
  rackSpot: rackSpot, isPlant: isPlant };
