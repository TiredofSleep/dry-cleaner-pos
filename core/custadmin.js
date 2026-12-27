'use strict';
const STORES = require('./stores');
const SHOP = require('./shop');
const digits = function (s) { return String(s || '').replace(/\D/g, ''); };
const txt = function (s) { return String(s == null ? '' : s).trim(); };
/* @customer — two names the same, whatever the case and spacing */
const same = function (a, b) { return txt(a).toLowerCase().replace(/\s+/g, ' ') === txt(b).toLowerCase().replace(/\s+/g, ' '); };
/* @customer — the name Activity and the retire reason use */
const nm = function (c) { return ((c.last || '') + ', ' + (c.first || '')).replace(/^, |, $/g, '').trim() || c.business || '(no name)'; };
/* @customer @order — how many orders a customer has on file, voided ones included */
function orderCount(orders, id) { return (orders || []).filter(function (o) { return o.custId === id; }).length; }
/* @customer @money — any order, payment, balance or store credit is history, and a customer with history can only be merged, never retired */
function hasHistory(v, c) {
  const a = (v.money && v.money.customers && v.money.customers[c.id]) || {};
  return orderCount(v.orders, c.id) > 0 || ((v.money && v.money.payments) || []).some(function (p) { return p.custId === c.id; }) || Math.round(a.balance || 0) !== 0 || Math.round(a.credit || 0) !== 0;
}
/* @customer @route — the customer form's own test for a route customer's main store */
function routeStore(v, id) { const ss = (v && v.pricebook && v.pricebook.stores) || {}, s = ss[String(id)]; return !!(s && STORES.isRoute(id, s.name)); }
/* @customer @route — what a card gives up when it leaves the live list */
function offRoute(c) {
  const set = {}, words = [];
  if (txt(c.route) || Number(c.stop) > 0) { set.route = ''; set.stop = 0; words.push(txt(c.route) ? 'taken off the ' + txt(c.route) + (Number(c.stop) > 0 ? ' (stop ' + Number(c.stop) + ')' : '') : 'stop number ' + Number(c.stop) + ' cleared'); }
  if (c.needsPickup || txt(c.pickupDate)) { set.needsPickup = false; set.pickupDate = ''; words.push('pickup request closed'); }
  if (c.alwaysPickup) { set.alwaysPickup = false; words.push('★ standing pickup off'); }
  return words.length ? { set: set, words: words } : null;
}
/* @customer @owner @fact @route — the facts that fold a duplicate into the keeper */
function mergePlan(v, dupeId, keeperId, x) {
  x = x || {}; const cs = v.customers || [], d = cs.filter(function (c) { return c.id === dupeId; })[0], k = cs.filter(function (c) { return c.id === keeperId; })[0];
  if (d && d.mergedInto) return { refused: 'That record was already merged' };
  if (!d || !k) return { refused: 'Merge failed — pick both customers' };
  if (dupeId === keeperId) return { refused: 'Pick a different customer' };
  if (k.mergedInto) return { refused: 'The customer to keep was itself merged — keep the one it points to' };
  const by = String(x.by || '—').slice(0, 80), f = [];
  const moved = (v.orders || []).filter(function (o) { return o.custId === dupeId; });
  moved.forEach(function (o) { f.push({ type: 'order.set', key: o.id, payload: { orderId: o.id, set: { custId: keeperId } } }); });
  f.push({ type: 'money.merged', key: dupeId, payload: { from: dupeId, into: keeperId, by: by } });
  ((v.collections && v.collections.list) || []).forEach(function (r) { if (r.customerId === dupeId) f.push({ type: 'collection.set', key: r.id, payload: Object.assign({}, r, { customerId: keeperId, src: undefined }) }); });
  const set = {}, takes = [];
  if (!(txt(k.first) || txt(k.last) || txt(k.business))) { ['first', 'last', 'business'].forEach(function (fl) { if (txt(d[fl])) set[fl] = d[fl]; }); if (Object.keys(set).length) takes.push('the name'); }
  else if (k.isBusiness && txt(k.business) && !txt(k.first) && !txt(k.last)) {
    if (txt(d.first) && !same(txt(d.first) + ' ' + txt(d.last), k.business) && !same(d.last, k.business)) { set.first = d.first; if (txt(d.last)) set.last = d.last; takes.push('the contact name'); }
  } else {
    if (!txt(k.first) && txt(d.first) && txt(k.last) && same(k.last, d.last)) { set.first = d.first; takes.push('the first name'); }
    if (!txt(k.last) && txt(d.last) && txt(k.first) && same(k.first, d.first)) { set.last = d.last; takes.push('the last name'); }
  }
  if (!txt(k.business) && txt(d.business) && !same((set.first != null ? set.first : k.first || '') + ' ' + (set.last != null ? set.last : k.last || ''), d.business) && !set.business) { set.business = d.business; takes.push('the business name'); }
  if (!txt(k.email) && txt(d.email)) { set.email = d.email; takes.push('the e-mail'); }
  const routes = (v.pricebook && Array.isArray(v.pricebook.routes) && v.pricebook.routes.length) ? v.pricebook.routes.map(String) : [SHOP.ROUTE.name];
  const onBoard = function (r) { return routes.indexOf(String(r)) >= 0; }, boardName = function (r) { return routes.filter(function (x) { return same(x, r); })[0]; };
  const takeRoute = !txt(k.route) && !!txt(d.route), dStop = Number(d.stop) > 0 ? Math.round(Number(d.stop)) : 0;
  const otherDoor = !!txt(k.address) && !!txt(d.address) && !same(k.address, d.address);
  const sameList = k.route === d.route || (onBoard(d.route) && same(k.route, d.route));
  const takeStop = takeRoute || (!!dStop && !!txt(d.route) && sameList && !(Number(k.stop) > 0) && !otherDoor), onRoute = !!txt(k.route) || takeRoute;
  if (takeRoute) {
    const stray = !onBoard(d.route) && boardName(d.route) != null, num = stray ? 0 : dStop;
    set.route = stray ? boardName(d.route) : String(d.route); set.stop = num;
    takes.push('the ' + txt(set.route) + (num ? ' (stop ' + num + ')' : (stray && dStop ? ' (no stop number yet — the old card’s ' + dStop + ' was on “' + String(d.route) + '”, spelled differently from the Route board’s)' : '')));
  } else if (takeStop) { set.stop = dStop; if (k.route !== d.route) set.route = String(d.route); takes.push('stop ' + dStop + ' on the ' + txt(d.route)); }
  else if (txt(k.route) && !onBoard(k.route) && boardName(k.route) != null && (txt(d.route) || d.needsPickup || d.alwaysPickup)) {
    set.route = boardName(k.route); set.stop = 0; takes.push('the Route board’s spelling of their route (was “' + String(k.route) + '”; no stop number yet)');
  }
  const finalRoute = set.route != null ? set.route : k.route;
  if (txt(finalRoute) && !onBoard(finalRoute) && (d.needsPickup || d.alwaysPickup)) takes.push('note: their route “' + String(finalRoute) + '” is not on the Route board');
  if (takeStop) {
    if (takeRoute && txt(d.address) && otherDoor) { set.address = d.address; takes.push('the route address (in place of “' + txt(k.address).slice(0, 60) + '”)'); }
    if (takeRoute && !txt(d.address) && txt(k.address)) takes.push('their address “' + txt(k.address).slice(0, 60) + '” as the route address');
    const sameDoor = !txt(k.address) || !txt(d.address) || same(k.address, d.address) || set.address != null;
    if (sameDoor && !txt(k.routeNotes) && txt(d.routeNotes)) { set.routeNotes = d.routeNotes; takes.push('the driver’s notes'); }
    if (d.altVendor && !k.altVendor) { set.altVendor = true; takes.push('the alterations stop'); }
  }
  if (set.address == null && (onRoute || routeStore(v, k.store)) && !txt(k.address) && txt(d.address)) { set.address = d.address; takes.push('the address'); }
  if (onRoute && d.alwaysPickup && !k.alwaysPickup) {
    set.alwaysPickup = true; takes.push('★ the standing pickup');
    if (txt(d.skipPickup) && !txt(k.skipPickup)) { set.skipPickup = txt(d.skipPickup); takes.push('sitting out the ' + txt(d.skipPickup) + ' run'); }
  }
  if (onRoute && d.needsPickup && !k.needsPickup) {
    set.needsPickup = true; set.pickupDate = txt(d.pickupDate); takes.push('the open pickup request' + (txt(d.pickupDate) ? ' (' + txt(d.pickupDate) + ')' : ''));
  }
  const kY = Number(k.routeYesAt) > 0 ? Number(k.routeYesAt) : 0, dY = Number(d.routeYesAt) > 0 ? Number(d.routeYesAt) : 0;
  if (dY) {
    const yes = Math.max(kY, dY);
    const kOpen = !!k.needsPickup && kY > 0 && (Number(k.routeYesReviewed) || 0) !== kY;
    const dOpen = !!d.needsPickup && (Number(d.routeYesReviewed) || 0) !== dY && (set.needsPickup === true || !!k.needsPickup);
    const rev = (kOpen || dOpen) ? 0 : yes;
    if (yes !== kY) set.routeYesAt = yes;
    if (rev !== (Number(k.routeYesReviewed) || 0)) set.routeYesReviewed = rev;
  }
  const bagTaken = !!txt(d.bagNo) && !txt(k.bagNo);
  if (bagTaken) { set.bagNo = txt(d.bagNo); takes.push('Happy Bag tag HB' + txt(d.bagNo)); }
  if (d.isAccount && !k.isAccount) { set.isAccount = true; takes.push('the house account'); }
  const kr = (k.reminders || []).slice(); (d.reminders || []).forEach(function (t) { if (kr.indexOf(t) < 0 && kr.length < 20) kr.push(t); }); if (kr.length !== (k.reminders || []).length) { set.reminders = kr; takes.push('reminders'); }
  const kp = (k.phones || []).map(function (p) { return Object.assign({}, p); }), seen = Object.create(null); kp.forEach(function (p) { seen[digits(p.number)] = 1; });
  (d.phones || []).forEach(function (p) { const n = digits(p.number); if (n && !seen[n] && kp.length < 10) { kp.push(Object.assign({}, p, { primary: false }, d.noText && !k.noText ? { text: false } : {})); seen[n] = 1; } });
  if (kp.length !== (k.phones || []).length) { if (!kp.some(function (p) { return p.primary; }) && kp[0]) kp[0].primary = true; set.phones = kp; const np = kp.length - (k.phones || []).length; takes.push(np === 1 ? 'a phone number' : np + ' phone numbers'); }
  { const ko = k.textsOk || [], more = (d.textsOk || []).filter(function (n) { return ko.indexOf(n) < 0; }); if (more.length) set.textsOk = ko.concat(more).slice(0, 20); }
  f.push({ type: 'customer.retired', key: dupeId, payload: { custId: dupeId, reason: ('merged into ' + nm(k) + ' · by ' + by).slice(0, 200), mergedInto: keeperId } });
  const off = offRoute(d), dset = off ? Object.assign({}, off.set) : {}, dwords = off ? off.words.slice() : [];
  if (bagTaken) { dset.bagNo = ''; dwords.push('Happy Bag tag HB' + txt(d.bagNo) + ' moved to the kept customer'); }
  if (dwords.length) f.push({ type: 'customer.edited', key: dupeId, payload: { custId: dupeId, set: dset, log: { type: 'Customer edited', detail: (nm(d) + ' (merged into ' + nm(k) + ') · ' + dwords.join(', ')).slice(0, 300) } } });
  if (Object.keys(set).length) f.push({ type: 'customer.edited', key: keeperId, payload: { custId: keeperId, set: set, log: { type: 'Customer edited', detail: (nm(k) + ' · from the merged ' + nm(d) + ': ' + takes.join(', ')).slice(0, 300) } } });
  return { facts: f, moved: moved.length, takes: takes, leaves: dwords };
}
/* @customer @owner @fact @route — refuses to retire a customer with any history */
function retirePlan(v, custId, x) {
  x = x || {}; const c = (v.customers || []).filter(function (y) { return y.id === custId; })[0];
  if (!c) return { refused: 'No such customer' }; if (c.retired) return { refused: 'Already retired' };
  if (hasHistory(v, c)) return { refused: 'This customer has history — use Merge, not retire' };
  const f = [{ type: 'customer.retired', key: custId, payload: { custId: custId, reason: ('retired (no orders on file) · by ' + String(x.by || '—')).slice(0, 200) } }], off = offRoute(c);
  if (off) f.push({ type: 'customer.edited', key: custId, payload: { custId: custId, set: off.set, log: { type: 'Customer edited', detail: (nm(c) + ' (retired) · ' + off.words.join(', ')).slice(0, 300) } } });
  return { facts: f, leaves: off ? off.words : [] };
}
/* @customer @owner @fact */
function backPlan(v, custId, x) {
  const cs = v.customers || [], c = cs.filter(function (y) { return y.id === custId; })[0], cu = require('../aggregates/customers');
  if (!c) return { refused: 'No such customer' }; if (!c.retired) return { refused: nm(c) + ' is not retired' };
  if (c.mergedInto) return { refused: nm(c) + ' was merged into another customer — open that one; a merge cannot be undone' };
  const tw = cu.twinsOf(cs.filter(function (y) { return y.id !== custId && !y.retired; }), c, custId)[0]; if (tw) return { refused: nm(tw) + ' is already a customer with this name and phone — one card per person' };
  return { facts: [{ type: 'customer.retired', key: custId, payload: { custId: custId, reason: ('brought back · by ' + String((x || {}).by || '—')).slice(0, 200), back: true } }], name: nm(c) };
}
const GKEYS = ['desc', 'brand', 'color', 'pattern', 'priceId', 'follows', 'prefOff'];
/* @customer @order — "First Last", else the business */
const fl = function (c) { return (txt(c.first) + ' ' + txt(c.last)).trim() || txt(c.business) || '(no name)'; };
/* @customer @order @money @invariant */
function moneyGone(fam, v, rows) {
  const m = v.money || {}, mo = m.orders || {}, ear = m.earmarks || {}, on = Object.create(null), net = Object.create(null); fam.forEach(function (o) { on[o.id] = true; });
  if (fam.some(function (o) { const b = mo[o.id] || {}; return o.status === 'pickedup' || !!ear[o.id] || Object.keys(b).some(function (k) { return typeof b[k] === 'number' && b[k] !== 0; }); })) return false;
  if (['payments', 'creditUses'].some(function (k) { return rows(m[k]).some(function (r) { return r && (on[r.orderId] || (r.rows || []).some(function (w) { return w && on[w.orderId]; })); }); })) return false;
  if (((v.collections && v.collections.list) || []).some(function (r) { return r && on[r.orderId] && r.status !== 'void'; })) return false;
  const add = function (k, sign) { rows(m[k]).forEach(function (r) { if (r && on[r.orderId]) net[r.custId] = (net[r.custId] || 0) + sign * (Number(r.cents) || 0); }); }; add('charges', 1); add('adjustments', -1);
  return Object.keys(net).every(function (c) { return net[c] === 0; });
}
/* @customer @order @money */
function moneyWay(fam, v, rows, from, to) {
  const m = v.money || {}, on = Object.create(null); fam.forEach(function (o) { on[o.id] = true; }); const out = fam.every(function (o) { return o.status === 'pickedup' || o.status === 'split' || o.voided; });
  if (rows(m.charges).some(function (r) { return r && on[r.orderId] && r.onAccount; }) && !rows(m.payments).some(function (r) { return r && on[r.orderId]; })) return 'It is on an account and not paid yet: open the ticket, tap ↩ Back into process (that takes the charge off the account), move it to ' + to + ', then pick it up again.';
  if (out) return 'If it is paid, nobody owes anything for it and it can stay with ' + from + '; ring the next one up under ' + to + '.';
  return to + ' can pick it up as it is, already paid. Or the owner uses ↩ Refund (owner) on the ticket, then ⛔ Void the order, and it is rung up again under ' + to + '.';
}
/* @customer @order @money @fact @garment — the facts that move one ticket */
function orderMovePlan(v, orderId, toCustId, x) {
  x = x || {}; const os = v.orders || [], cs = v.customers || [], byId = {};
  os.forEach(function (o) { if (o && o.id) byId[o.id] = o; });
  let root = byId[orderId]; if (!root) return { refused: 'That ticket is not on file' };
  for (let i = 0; i < 20 && root.parentId && byId[root.parentId]; i++) root = byId[root.parentId];
  const fam = [root], seen = {}; seen[root.id] = 1;
  for (let i = 0; i < fam.length; i++) os.forEach(function (o) { if (o && o.parentId === fam[i].id && !seen[o.id]) { seen[o.id] = 1; fam.push(o); } });
  const fromId = root.custId, from = cs.filter(function (c) { return c.id === fromId; })[0], to = cs.filter(function (c) { return c.id === toCustId; })[0];
  if (root.voided || (byId[orderId] && byId[orderId].voided)) return { refused: (byId[orderId] || root).number + ' is voided — a voided ticket stays where it is' };
  if (!to) return { refused: 'Pick the customer it belongs to' };
  if (to.retired || to.mergedInto) return { refused: fl(to) + ' is retired' + (to.mergedInto ? ' (merged into another record)' : '') + ' — pick the record in use' };
  if (toCustId === fromId) return { refused: root.number + ' is already ' + fl(to) + '’s' };
  if (fam.some(function (o) { return o.custId !== fromId; })) return { refused: root.number + '’s bags are on different customers — ask the owner' };
  const m = v.money || {}, mo = m.orders || {}, ear = m.earmarks || {}, rows = function (z) { return !z ? [] : typeof z.values === 'function' && !Array.isArray(z) ? Array.from(z.values()) : (Array.isArray(z) ? z : Object.keys(z).map(function (k) { return z[k]; })); };
  const money = !moneyGone(fam, v, rows) && (fam.some(function (o) { const b = mo[o.id]; return (b && ['paid', 'deposit', 'credit', 'drawn', 'forgiven'].some(function (k) { return Number(b[k]) !== 0 && b[k] != null; })) || !!ear[o.id]; }) ||
    ['charges', 'payments', 'creditUses', 'adjustments'].some(function (k) { return rows(m[k]).some(function (r) { return r && seen[r.orderId]; }); }) ||
    ((v.collections && v.collections.list) || []).some(function (r) { return r && seen[r.orderId]; }));
  if (money) return { refused: 'Money is already recorded on ' + root.number + ' under ' + (from ? fl(from) : 'its customer') + ' (a payment, a charge or store credit), and it would stay there, so the ticket does not move. ' + moneyWay(fam, v, rows, from ? fl(from) : 'its customer', fl(to)) };
  const by = String(x.by || '—').slice(0, 80), f = [], book = (v.garments && v.garments.byHsl) || new Map(), tags = [], left = [], n = fam.filter(function (o) { return !o.voided; }).length;
  fam.forEach(function (o) { f.push({ type: 'order.set', key: o.id, payload: { orderId: o.id, set: { custId: toCustId } } }); });
  fam.forEach(function (o) { (o.lines || []).forEach(function (l) { const h = txt(l && l.hsl); if (!h || tags.indexOf(h) >= 0 || left.indexOf(h) >= 0) return; const g = book.get(h); if (!g) return;
    if (g.custId && g.custId !== fromId) { left.push(h); return; }
    const pl = { hsl: h, custId: toCustId }; GKEYS.forEach(function (k) { if (g[k] != null) pl[k] = JSON.parse(JSON.stringify(g[k])); }); f.push({ type: 'garment.set', key: h, payload: pl }); tags.push(h); }); });
  return { facts: f, moved: n, number: root.number, from: from ? fl(from) : '?', to: fl(to), tags: tags, left: left };
}
module.exports = { mergePlan: mergePlan, retirePlan: retirePlan, backPlan: backPlan, orderMovePlan: orderMovePlan, orderCount: orderCount, hasHistory: hasHistory, offRoute: offRoute };
