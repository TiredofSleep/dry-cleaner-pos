/* @money @fold @card — what the books show, and the ledger (src/money/05-view.js) */
  /* @money @fold — nothing charged, paid, held or counted yet */
  init: function () {
    return { charges: new Map(), payments: new Map(), byCardOrder: new Map(), byCardBase: new Map(), customers: Object.create(null), notes: [], adjustments: [], creditUses: [], creditGrants: [], returns: [],
      alias: Object.create(null), byOrder: Object.create(null), earmarks: Object.create(null), drawers: [], openAt: Object.create(null),
      arNet: Object.create(null), arFirst: Object.create(null),
      arCols: new Map(),
      noted: new Map(),
      lkFirst: new Map(), lkTwin: new Set(), handCharge: new Map() };
  },
  /* @money @fold — one fact into the money, then the balance of each account it could have moved */
  step: function (s, e) { bare(s); const p = e.payload || {}; stepOne(s, e, p); settle(s, p); },
  view: moneyView
};
/* @money @fold — the one fold */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
/* @fold @card @money — for each live card payment, the LATER ones that could be its double */
function lookAlikesAfter(live, maybe) {
  const groups = new Map(), at = new Array(live.length), none = [];
  live.forEach(function (x, i) {
    const l4 = x.cp && x.cp.last4; if (!l4) return;
    if (maybe && !maybe(x)) return;
    const k = JSON.stringify([x.custId, x.cents, x.orderId || '', l4]);
    let g = groups.get(k); if (!g) { g = []; groups.set(k, g); }
    at[i] = { g: g, n: g.length }; g.push(i);
  });
  return function (i) { const a = at[i]; return a ? a.g.slice(a.n + 1) : none; };
}
/* @money @ar @fold — one customer's balance, folded from the facts every time */
function balanceOf(events, custId) { const c = fold(events).customers[custId]; return c ? c.balance : 0; }
/* @money @fold — what a person must look at */
function detectConflicts(events) { return fold(events).notes; }
/* @money @audit — each alert in words a cashier or the owner reads */
function describe(d) {
  if (d.kind === 'duplicate') return { kind: 'money-duplicate', note: 'The same card charge was recorded twice (' + d.why + '). It counts ONCE; the second record is kept and shown. The card was charged once for it; a person should confirm the customer\'s balance reads right.' };
  if (d.kind === 'recovered') return { kind: 'money-recovered', note: 'Terminal capture recovered: the register window died mid-read and the bank APPROVED the card (' + d.why + '). The hub recorded this payment — verify the order shows paid, and do NOT charge it again.' };   /* @card */
  if (d.kind === 'suspect') return { kind: 'money-suspect-double', note: 'This looks like a DOUBLE CHARGE: ' + d.why + '. Check CardPointe; if both settled, refund one. Software never voids it by itself.' };
  if (d.kind === 'invalid') return { kind: 'money-invalid', note: 'Not applied: ' + d.why + '. The balance ignores it; a person should review.' };
  if (d.kind === 'drawer-morning') return { kind: 'money-drawer-morning', note: 'The store ' + d.store + ' drawer opened at the ' + dollars(d.float) + ' float, but the morning count was ' + dollars(d.counted) + ': ' + (d.off < 0 ? 'SHORT ' : 'OVER ') + dollars(Math.abs(d.off)) + '. Flagged for the manager; the evening over/short measures against the float.' };
  if (d.kind === 'drawer-overshort') return { kind: 'money-drawer-overshort', note: 'The store ' + d.store + ' drawer closed ' + (d.off < 0 ? 'SHORT ' : 'OVER ') + dollars(Math.abs(d.off)) + ' (counted ' + dollars(d.counted) + ', expected ' + dollars(d.expected) + ').' };
  if (d.kind === 'double-bill' && d.leftover) return { kind: 'money-double-bill', note: 'A left-over charge set aside (' + d.why + '). One held card answer was booked on two tablets before they synced; this charge is kept and shown but not added to the account balance. A person should check the customer\'s account balance and store credit against what the card took.' };
  if (d.kind === 'double-credit' && d.leftover) return { kind: 'money-double-credit', note: 'A left-over\'s store credit set aside (' + d.why + '). One held card answer was booked on two tablets before they synced; the other booking\'s store credit for that left-over stands (given, or waiting for the owner\'s ✓ Approve), so this one is kept and shown and is not given or suggested again. A person should confirm the customer\'s store credit reads right.' };
  if (d.kind === 'double-bill') return { kind: 'money-double-bill', note: 'The same order was put on the account TWICE (' + d.why + '). It is billed once. Two devices probably handed it over before they synced; check the order and the statement.' };
  if (d.kind === 'double-credit' && d.swap) return { kind: 'money-double-credit', note: 'A suggested store credit set aside (' + d.why + '). The other booking of the same held card answer gave that left-over as store credit, so this suggestion is kept and shown and does not wait for the owner\'s ✓ Approve. One held card answer was booked on two tablets before they synced; a person should confirm the customer\'s store credit reads right.' };
  if (d.kind === 'double-credit' && d.proposalId) return { kind: 'money-double-credit', note: 'The same suggested store credit was approved twice (' + d.why + '). It counts ONCE; the second approval is kept and shown. Two tablets probably approved it before they synced; a person should confirm the customer\'s store credit reads right.' };
  if (d.kind === 'double-credit') return { kind: 'money-double-credit', note: 'The same store credit was recorded twice for one card sale (' + d.why + '). It counts ONCE; the second record is kept and shown. Two devices probably recorded the sale before they synced; a person should confirm the customer\'s store credit reads right.' };
  if (d.kind === 'left-prepay') return { kind: 'money-left-prepay', note: 'Do NOT refund this card prepay: ' + d.why + '. The card was charged once and the customer\'s store credit already holds that money — refund the prepay as well and the same money goes back on the card while it stays their store credit.' };
  if (d.kind === 'alarm') return { kind: 'money-alarm', note: String(d.title || '⚠ Money alarm') + ' — ' + String(d.why || '') };
  if (d.kind === 'double-collect') return { kind: 'money-double-collect', note: (/ for order /.test(d.why) ? 'The same order was paid TWICE (' : 'The same account payment was taken TWICE (') + d.why + '). If the customer paid once, one record is a mistake; if they paid twice, the extra is theirs — give it back, or keep it as store credit if they say so. Software changed nothing.' };
  if (d.kind === 'orphan') return { kind: 'money-orphan', note: 'Held: ' + d.why + '. It applies once the fact it names arrives; if it never does, a person should review.' };
  return { kind: 'money-' + String(d.kind || 'note'), note: String(d.why || 'a money question') };
}
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: detectConflicts, describe: describe,
  doc: 'Charges and payments as facts. A balance is folded (charged − paid + refunded), never stored. A card payment carries its CardPointe order id and counts once however many times it is recorded; look-alike doubles are shown to a person, never auto-voided.' });

/* @money @report */
function payRows(p) {
  if (!p) return [];
  if (!p.rows) return [{ id: p.id, orderId: p.orderId || null, cents: p.cents, row: null }];
  return p.rows.map(function (r, i) { return { id: p.rows.length > 1 ? p.id + '.r' + (i + 1) : p.id, orderId: r.orderId, cents: r.cents, row: r }; });
}
/* @money @ar */
function payRowOnBook(p, row) { const r = row || p; return !!(p && (ledgerCopy(p) || (r && (r.ar || r.note === undefined)))); }
/* @money @card @fact */
function oneChargeFacts(facts) {
  const list = (facts || []).slice(), pays = list.filter(function (f) { return f && f.type === 'payment.taken' && f.payload && !f.payload.prepay; });
  const preps = list.filter(function (f) { return f && f.type === 'payment.taken' && f.payload && f.payload.prepay && f.payload.cp; });
  const groups = [], byCust = Object.create(null);
  pays.forEach(function (f) { const k = String(f.payload.custId); if (!byCust[k]) { byCust[k] = { key: f.key, list: [] }; groups.push(byCust[k]); } byCust[k].list.push(f); });
  const into = new Map(), drop = new Set(), parts = groups.length + preps.length;
  const rowsOf = function (p) { if (Array.isArray(p.alloc) && p.alloc.length) return p.alloc.map(function (a) { const r = { cents: a.cents }; if (a.orderId) r.orderId = a.orderId; if (a.ar) r.ar = true; if (a.note != null) r.note = a.note; return r; });
    const a = { cents: p.cents }; if (p.orderId) a.orderId = p.orderId; if (p.ar) a.ar = true; if (p.note != null) a.note = p.note; return [a]; };
  groups.forEach(function (g, gi) {
    const first = g.list[0].payload; let pl;
    if (g.list.length === 1) pl = Object.assign({}, first);
    else {
      pl = Object.assign({}, first); delete pl.orderId; delete pl.note; delete pl.ar;
      pl.alloc = [].concat.apply([], g.list.map(function (f) { return rowsOf(f.payload); }));
      pl.cents = pl.alloc.reduce(function (s, a) { return s + a.cents; }, 0);
      const withO = pl.alloc.filter(function (a) { return a.orderId; })[0]; if (withO) pl.orderId = withO.orderId;
      g.list.slice(1).forEach(function (f) { drop.add(f); });
    }
    if (pl.cp) { pl.cp = Object.assign({}, pl.cp); delete pl.cp.part; if (parts > 1) pl.cp.part = gi + 1; }
    into.set(g.list[0], { type: 'payment.taken', key: g.key, payload: pl });
  });
  preps.forEach(function (f, j) { if (parts < 2) return; const pl = Object.assign({}, f.payload); pl.cp = Object.assign({}, pl.cp); pl.cp.part = groups.length + j + 1; into.set(f, { type: 'payment.taken', key: f.key, payload: pl }); });
  return list.filter(function (f) { return !drop.has(f); }).map(function (f) { return into.get(f) || f; });
}
const WORK_MEMO = new WeakMap();
/* @money @archive — a Map, from any window */
function isMapW(x) { return Object.prototype.toString.call(x) === '[object Map]'; }
/* @money @ar @archive */
function ledgerCopy(r) { return !!(r && r.src && /^v1ledger:/.test(r.src)); }
const TILL_MATCH_MS = 1000;
/* @money @report @shadow */
function ledgerTillRows(pays, rows) {
  const out = Object.create(null), key = function (c, n) { return String(c) + '|' + n; }, tb = Object.create(null), pb = Object.create(null);
  const near = function (list, at) { return (list || []).filter(function (x) { return Math.abs((x.at || 0) - (at || 0)) <= TILL_MATCH_MS; }); };
  (rows || []).forEach(function (r) { if (r && r.custId && Number.isInteger(r.cents) && r.cents > 0) (tb[key(r.custId, r.cents)] = tb[key(r.custId, r.cents)] || []).push(r); });
  const cps = (pays || []).filter(function (p) { return p && ledgerCopy(p) && p.custId && Number.isInteger(p.cents) && p.cents > 0; });
  cps.forEach(function (p) { (pb[key(p.custId, p.cents)] = pb[key(p.custId, p.cents)] || []).push(p); });
  cps.forEach(function (p) { const k = key(p.custId, p.cents), rs = near(tb[k], p.at); if (rs.length === 1 && near(pb[k], rs[0].at).length === 1) out[p.id] = rs[0]; });
  return out;
}
/* @money @archive @fold — the orders retired out of the working set, id → when */
function archivedOf(ov) { if (isMapW(ov.archivedAt)) return ov.archivedAt; const m = new Map(); (ov.orders || []).forEach(function (o) { if (o && o.archived) m.set(o.id, o.archived.at || 0); }); return m; }
/* @money @archive @fold — a payment that retired with its orders */
function retiredPay(p, arch) {
  if (!p || p.prepay || p.ar || p.voided || (p.refunded || 0) > 0 || (p.reversed || 0) > 0 || ledgerCopy(p)) return false;
  const pa = p.at || 0;
  if (!p.rows) {
    const oid = p.orderId; if (!oid || p.note === undefined) return false;
    const at = arch.get(oid); if (at == null || !(pa < at)) return false;
    for (const k in (p.alloc || {})) { if (k === oid) continue; const a2 = arch.get(k); if (a2 == null || !(pa < a2)) return false; }
    return true;
  }
  const rows = payRows(p), ids = [];
  for (let i = 0; i < rows.length; i++) { const w = rows[i], r = w.row || p; if (!w.orderId || r.ar || r.note === undefined || (r.refunded || 0) > 0 || (r.reversed || 0) > 0) return false; ids.push(w.orderId); }
  Object.keys(p.alloc || {}).forEach(function (k) { ids.push(k); });
  if (!ids.length) return false;
  for (let i = 0; i < ids.length; i++) { const at = arch.get(ids[i]); if (at == null || !((p.at || 0) < at)) return false; }
  return true;
}
/* @money @archive @fold — a counter charge that retired with its order */
function retiredCharge(c, arch) {
  if (!c || !c.orderId || c.onAccount || ledgerCopy(c) || (c.src == null && c.note === undefined)) return false;
  const at = arch.get(c.orderId); return at != null && (c.at || 0) < at;
}
/* @money @archive @fold — settled counter rows of archived orders leave the per-tap lists */
function working(mv, ov) {
  if (!mv || !ov) return mv;
  const arch = archivedOf(ov); if (!arch.size) return mv;
  const map = isMapW(ov.archivedAt) ? ov.archivedAt : null, m = WORK_MEMO.get(mv);
  if (m && (map ? (m.map === map && m.rev === ov.archivedRev) : m.ov === ov)) return m.out;
  const out = {}; Object.keys(mv).forEach(function (k) { out[k] = mv[k]; });
  out.payments = (mv.payments || []).filter(function (p) { return !retiredPay(p, arch); });
  out.charges = (mv.charges || []).filter(function (c) { return !retiredCharge(c, arch); });
  WORK_MEMO.set(mv, { map: map, rev: ov.archivedRev, ov: map ? null : ov, out: out });
  return out;
}
module.exports = { cashRound: cashRound, cashLaw: cashLaw, cashRule: cashRule  , cashRoundSale: cashRoundSale, cashTendered: cashTendered  , changeWords: changeWords  , cashTake: cashTake, cashFinish: cashFinish, cashRoundFacts: cashRoundFacts, cashRoundings: cashRoundings, isRounding: isRounding, drawerCarry: drawerCarry  , CASH_ROUND: CASH_ROUND  , fold: fold, balanceOf: balanceOf, cpPaymentsOf: cpPaymentsOf, attachWhy: attachWhy  , ledgerTillRows: ledgerTillRows  , detectConflicts: detectConflicts, describe: describe, payRows: payRows, payRowOnBook: payRowOnBook, oneChargeFacts: oneChargeFacts, working: working, drawerExpected: drawerExpected, AGG: AGG, MAX_CENTS: MAX_CENTS, DOUBLE_WINDOW_MS: DOUBLE_WINDOW_MS };
