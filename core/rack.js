'use strict';
const assembly = require('./assembly');

/* @rack — only a spot that can send a person to a physical place */
function realSpot(loc) { const s = String(loc == null ? '' : loc).trim(); if (!s) return false; if (s === '#') return false; if (/^ABC:\s*$/i.test(s)) return false; return true; }
const MODES = ['last2', 'abc', 'manual'];
const MODE_LABEL = { last2: 'Last 2 of phone', abc: 'ABC by last name', manual: 'Manual location' };

/* @rack @scan — what one rack scan does */
function decide(o, customer, mode) {
  if (!o) return { act: 'refuse', msg: 'not found — scan the order\'s barcode' };
  if (o.status === 'pickedup') return { act: 'refuse', msg: o.number + ' was already picked up' };
  if (o.voided) return { act: 'refuse', msg: o.number + ' was voided' };
  if (o.status === 'split') return { act: 'split', msg: o.number + ' became bag invoices — scan the BAG tickets' };
  const finish = o.status === 'inprocess' && atAssembly(o);
  const fin = finish ? ' — finished at Rack (it never crossed assembly)' : '';
  if (mode === 'manual') return finish ? { act: 'manual', finish: true, msg: 'type where you put it' + fin } : { act: 'manual', msg: 'type where you put it' };
  const cur = o.where && realSpot(o.where) && o.where !== '🧵 Out to Alterations' ? o.where : '';
  const auto = assembly.rackSpot(customer, mode === 'abc' ? 'abc' : 'last2');
  if (cur && !finish) {
    if (!auto) return { act: 'stay', where: cur, msg: o.number + ' stays at ' + cur + ' — no ' + (mode === 'abc' ? 'last name' : 'phone number') + ' on file for an automatic spot; use Manual mode to move it' };
    if (auto === cur) return { act: 'still', where: cur, msg: o.number + ' still at ' + cur };
    const flip = (cur.charAt(0) === '#') !== (auto.charAt(0) === '#');
    return { act: 'move', where: auto, from: cur, lineFlip: flip, msg: o.number + ': ' + cur + ' → ' + auto + (flip ? ' · switched rack lines — check the mode if the clothes did not move' : '') };
  }
  if (!auto) { const m = { act: 'manual', msg: (customer ? [customer.first, customer.last].filter(Boolean).join(' ') : 'This customer') + ' has no ' + (mode === 'abc' ? 'last name' : 'phone number') + ' on file — type the spot by hand' + fin }; if (finish) m.finish = true; return m; }
  if (finish) return { act: 'ready', finish: true, where: auto, msg: o.number + ' ready · ' + auto + fin };
  return { act: o.status === 'ready' ? 'move' : 'ready', where: auto, from: o.status === 'ready' ? (o.where || '') : undefined, msg: o.number + ' ready · ' + auto };
}
/* @rack @scan @assemble — an in-process order still AT ASSEMBLY */
function atAssembly(o) {
  const un = o.unracked && !(o.backToProcess && +o.backToProcess.at >= +o.unracked.at);
  const ls = (o.lines || []).filter(function (l) { return !l.happyBag; }), sc = (o.scanned || []).filter(function (id) { return ls.some(function (l) { return l.lineId === id; }); }).length;
  return !!o.bay || (o.childOrders || []).length > 0 || (sc > 0 && sc < ls.length) || !(o.bagOf || un);
}
/* @rack @assemble — an order sent back for a fix that Assembly takes in again */
function reassembling(o) { return !!o && !o.voided && o.status === 'inprocess' && !!(o.bagOf || o.unracked) && !(o.childOrders || []).length; }
/* @rack @assemble — the scans such an order still carries from before */
function staleScans(o) {
  if (!reassembling(o) || o.bay) return [];
  return (o.scanned || []).filter(function (id) { return (o.lines || []).some(function (l) { return l.lineId === id && !l.happyBag; }); });
}
/* @rack @assemble — every piece of an order being re-assembled is back in its bay */
function reassembled(o) {
  if (!reassembling(o)) return false;
  const g = (o.lines || []).filter(function (l) { return !l.happyBag; });
  return g.length > 0 && g.every(function (l) { return (o.scanned || []).indexOf(l.lineId) >= 0; });
}
/* @rack @settings — this station's pick for this visit, else the shop default, else last 2 of the phone */
function modeNow(pick, shop) { return MODES.indexOf(pick) >= 0 ? pick : (MODES.indexOf(shop) >= 0 ? shop : 'last2'); }

module.exports = { realSpot: realSpot, decide: decide, atAssembly: atAssembly, reassembling: reassembling, staleScans: staleScans, reassembled: reassembled, modeNow: modeNow, MODES: MODES, MODE_LABEL: MODE_LABEL };
