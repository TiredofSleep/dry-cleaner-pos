/* @money @fold @card — what a money fact must look like, and payments that look alike (src/money/02-checks.js) */
/* @money @refund @drawer — refuses a give-back naming a store or an order that is not one */
function backBad(p) { if (p.store != null && !isStr(String(p.store), 8)) return 'store, when given, names the store whose drawer the money left'; if (p.orderId != null && !isStr(p.orderId)) return 'orderId, when given, names the order'; return null; }
/* @money @refund @report — a give-back as the reports list it */
function backRow(r, p) { if (p.store != null) r.store = String(p.store); if (p.orderId) r.orderId = p.orderId; if (p.reversal) r.reversal = true; return r; }
registry.registerType('payment.attached', { aggregate: AGG, tier: 'immediate',
  doc: 'a payment that named no order, set against the orders it paid — no money moves. payload {paymentId, custId, rows: [{orderId, cents}] (each order once, adding up to no more than the payment), reason, by? (who set it, as Activity shows it)}. The money fold refuses it unless the payment is live, untouched (not voided, refunded, reversed or a prepay) and names no order yet, and each order is this customer\'s, charged to them and open by at least its part.',
  validate: function (p) {
    if (!isStr(p.paymentId, 120)) return 'paymentId names the payment'; if (!isStr(p.custId)) return 'custId is required';
    if (!Array.isArray(p.rows) || !p.rows.length || p.rows.length > 50) return 'rows lists the orders the payment paid (1..50)';
    const seen = Object.create(null);
    for (let i = 0; i < p.rows.length; i++) { const r = p.rows[i]; if (!r || !isStr(r.orderId) || !isCents(r.cents)) return 'rows: each names an order and whole cents'; if (seen[r.orderId]) return 'rows: an order is named once'; seen[r.orderId] = 1; }
    if (!isStr(p.reason, 200)) return 'setting a payment against its orders needs a reason'; if (p.by != null && !isStr(p.by, 60)) return 'by is a short name';
    return null; } });
/* @money @order @fold */
function attachWhy(p, pay, charges, adjustments, byOrder, keep) {
  if (!pay) return 'payment ' + p.paymentId + ' is not on file';
  const k = keep(pay.custId), rows = p.rows || [], want = Object.create(null); let sum = 0;
  if (keep(p.custId) !== k) return 'payment ' + pay.id + ' is another customer\'s';
  if (pay.voided) return 'payment ' + pay.id + ' was voided';
  if ((pay.refunded || 0) > 0 || (pay.reversed || 0) > 0) return 'money was given back on payment ' + pay.id;
  if (pay.prepay) return 'payment ' + pay.id + ' is a prepay — it follows its clothes, never set against orders afterwards';
  if (pay.attached) return 'payment ' + pay.id + ' was set against its orders already';
  if (pay.orderId || (pay.rows && pay.rows.length) || Object.keys(pay.alloc || {}).length) return 'payment ' + pay.id + ' already names the orders it paid';
  for (let i = 0; i < rows.length; i++) { if (want[rows[i].orderId]) return 'order ' + rows[i].orderId + ' is named twice'; want[rows[i].orderId] = { ch: 0, other: 0, adj: 0 }; sum += rows[i].cents; }
  if (sum > pay.cents) return 'the orders add up to ' + dollars(sum) + ', more than the ' + dollars(pay.cents) + ' payment';
  for (const c of charges) { const w = (c && c.orderId && !c.voided) ? want[c.orderId] : null; if (!w) continue; if (keep(c.custId) === k) w.ch += c.cents; else w.other += c.cents; }
  (adjustments || []).forEach(function (a) { const w = (a && a.orderId) ? want[a.orderId] : null; if (w && keep(a.custId) === k) w.adj += a.cents; });
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], w = want[r.orderId], m = (byOrder && byOrder[r.orderId]) || {};
    if (w.other > 0) return 'order ' + r.orderId + ' is charged to another customer';
    if (w.ch <= 0) return 'nothing is charged to this customer on order ' + r.orderId + ' (never handed over, voided, or not theirs)';
    const open = w.ch - w.adj + (m.deposit || 0) - (m.paid || 0) - (m.credit || 0);
    if (r.cents > open) return 'only ' + dollars(Math.max(0, open)) + ' is open on order ' + r.orderId + ', less than ' + dollars(r.cents);
  }
  return null;
}
/* @money @order @ar @fold */
function attachDo(s, e, p) {
  const pay = s.payments.get(p.paymentId), sum = p.rows.reduce(function (t, r) { return t + r.cents; }, 0);
  const row = function (oid, c) { return { orderId: oid, cents: c, ar: pay.ar, note: pay.note, refunded: 0, reversed: 0, att: true }; };
  pay.rows = p.rows.map(function (r) { return row(r.orderId, r.cents); }); if (sum < pay.cents) pay.rows.push(row(null, pay.cents - sum));
  p.rows.forEach(function (r) { alloc(s, pay, r.orderId, r.cents); });
  pay.attached = { id: e.id, at: e.at, by: p.by || null, reason: p.reason };
  if (pay.ar || ledgerCopy(pay)) p.rows.forEach(function (r) { s.arNet[r.orderId] = (s.arNet[r.orderId] || 0) - r.cents; });
}
/* @money @ar @fold */
function attachBack(pay, p, type, net) {
  const whole = type === 'payment.voided'; if (whole ? (pay.refunded || 0) > 0 : p.cents > pay.cents - (pay.refunded || 0)) return;
  let owe = whole ? pay.cents : p.cents; const room = pay.rows.map(function (r) { return r.cents - (whole ? 0 : (r.refunded || 0)); });
  const put = function (r, i) { const t = Math.min(owe, room[i]); if (t > 0) { room[i] -= t; owe -= t; if (r.att && r.orderId) net[r.orderId] = (net[r.orderId] || 0) + t; } };
  pay.rows.forEach(function (r, i) { if (p.orderId && r.orderId === p.orderId) put(r, i); });
  if (!whole && p.reversal && !p.orderId) pay.rows.forEach(function (r, i) { if (owe > 0 && !r.orderId) put(r, i); });
  pay.rows.forEach(function (r, i) { if (owe > 0) put(r, i); });
}
/* @money @refund @fold — a PREPAY given back */
function prepayGivenBack(pay, a, cents, orderId, reversal) {
  a.deposits -= cents; if (reversal) a.refunded += cents;
  const oids = Object.keys(pay.alloc); if (orderId && pay.alloc[orderId] != null) oids.unshift(oids.splice(oids.indexOf(orderId), 1)[0]); else oids.reverse();
  let owe = cents; oids.forEach(function (oid) { const take = Math.min(owe, Math.max(0, (pay.alloc[oid] || 0) - (pay.refBy[oid] || 0))); if (take > 0) { pay.refBy[oid] = (pay.refBy[oid] || 0) + take; owe -= take; } });
}

const DRAWER_ALERT_CENTS = 100;
const DRAWER_COUNT_KEYS = ['100', '50', '20', '10', '5', '1', 'q', 'd', 'n', 'p'];
/* @drawer @fact — a drawer's bill-and-coin count */
function drawerCountsBad(c) { if (c == null) return null; if (typeof c !== 'object' || Array.isArray(c)) return 'counts is {bill or coin: how many}'; const ks = Object.keys(c); if (ks.length > DRAWER_COUNT_KEYS.length) return 'counts holds the ten bills and coins the older system counts'; for (let i = 0; i < ks.length; i++) { const n = c[ks[i]]; if (DRAWER_COUNT_KEYS.indexOf(ks[i]) < 0) return 'counts: ' + String(ks[i]).slice(0, 12) + ' is not one of the bills and coins the older system counts'; if (typeof n !== 'number' || !isFinite(n) || n < 0 || n > 100000) return 'counts: how many ' + ks[i] + ' is 0..100000'; } return null; }
registry.registerType('drawer.opened', { aggregate: AGG, tier: 'immediate',
  doc: 'A drawer opens at its float. payload {store, float (cents), counted (cents, the morning double-check), counts? (the bills and coins the older system counts: {"100".."1", q, d, n, p: how many})}. key = store. It opens at the float WHATEVER is counted.',
  validate: function (p) { if (!isStr(String(p.store == null ? '' : p.store), 8)) return 'store is required'; if (!isCents(p.float)) return 'float must be whole cents'; if (!(Number.isInteger(p.counted) && p.counted >= 0 && p.counted <= MAX_CENTS)) return 'counted must be whole cents'; return drawerCountsBad(p.counts); } });
registry.registerType('drawer.closed', { aggregate: AGG, tier: 'immediate',
  doc: 'The evening count. payload {store, openedId, counted (cents), counts? (the bills and coins the older system counts), matched? (true: an owner or manager counted the drawer to the expected amount the screen showed — counted is that amount, with no bills and coins), target?}. Over/short and the deposit are FOLDED from it, never typed.',
  validate: function (p) { if (!isStr(String(p.store == null ? '' : p.store), 8)) return 'store is required'; if (!isStr(p.openedId)) return 'openedId names the drawer it closes'; if (!(Number.isInteger(p.counted) && p.counted >= 0 && p.counted <= MAX_CENTS)) return 'counted must be whole cents'; return drawerCountsBad(p.counts) || drawerMatchedBad(p) || (p.target != null && !isCents(p.target) ? 'target is the float in whole cents' : null); } });
/* @drawer @fact */
function drawerMatchedBad(p) { if (p.matched == null) return null; if (p.matched !== true) return 'matched, when given, is true: the drawer was counted to the expected amount'; return (p.counts && Object.keys(p.counts).length) ? 'a close counted to the expected amount carries no bills and coins' : null; }

registry.registerType('credit.issued', { aggregate: AGG, tier: 'immediate',
  doc: 'Store credit given. payload {custId, cents, reason, proposalId?} (a review reward, change kept, goodwill for a mistake; proposalId: the suggested credit this approves). It does not change the balance until it is used.',
  validate: function (p) { if (!isStr(p.custId)) return 'custId is required'; if (!isCents(p.cents)) return 'cents must be whole cents, 1..' + MAX_CENTS; if (!isStr(p.reason, 200)) return 'credit needs a reason'; if (p.proposalId != null && !isStr(p.proposalId, 120)) return 'proposalId names a suggested credit'; return null; } });
registry.registerType('credit.proposed', { aggregate: AGG, tier: 'immediate',
  doc: 'Store credit SUGGESTED for the owner to approve (moves no money). payload {custId, cents, reason, by?, cpOrder?} — by: who suggested it, as Activity shows it; cpOrder: the CardPointe order a manager\'s settle of a held card answer took more than it could pay — that money is owed back to the customer, so the suggestion is approved, never declined.',
  validate: function (p) { if (!isStr(p.custId)) return 'custId is required'; if (!isCents(p.cents)) return 'cents must be whole cents, 1..' + MAX_CENTS; if (!isStr(p.reason, 200)) return 'a suggested credit needs a reason'; if (p.by != null && !isStr(p.by, 60)) return 'by is a short name'; if (p.cpOrder != null && !isStr(p.cpOrder, 40)) return 'cpOrder names a CardPointe order'; return null; } });
registry.registerType('credit.declined', { aggregate: AGG, tier: 'immediate',
  doc: 'A suggested store credit the owner declined (moves no money). payload {proposalId, reason?}.',
  validate: function (p) { if (!isStr(p.proposalId, 120)) return 'proposalId names a suggested credit'; if (p.reason != null && p.reason !== '' && !isStr(p.reason, 200)) return 'the reason is short text'; return null; } });
registry.registerType('credit.removed', { aggregate: AGG, tier: 'immediate', doc: 'Store credit taken away by the owner. payload {custId, cents, reason}. It pays nothing.',
  validate: function (p) { if (!isStr(p.custId)) return 'custId is required'; if (!isCents(p.cents)) return 'cents must be whole cents, 1..' + MAX_CENTS; if (!isStr(p.reason, 200)) return 'a reason is required'; return null; } });
registry.registerType('credit.used', { aggregate: AGG, tier: 'immediate',
  doc: 'Store credit spent toward what the customer owes. payload {custId, cents, orderId?, note?}. Never more than is available.',
  validate: function (p) { if (!isStr(p.custId)) return 'custId is required'; if (!isCents(p.cents)) return 'cents must be whole cents, 1..' + MAX_CENTS; if (p.note != null && !(typeof p.note === 'string' && p.note.length <= 200)) return 'note is short text'; return null; } });
registry.registerType('money.logged', { aggregate: AGG, tier: 'immediate', doc: 'A money line for the activity log, or an alarm. payload {title, detail, custId?, alarm? (true: the hub tells a person)}.',
  validate: function (p) { if (!isStr(p.title, 80)) return 'title is the line\'s name'; if (typeof p.detail !== 'string' || p.detail.length > 600) return 'detail is the line, up to 600 characters'; if (p.custId != null && !isStr(p.custId)) return 'custId names the customer'; if (p.alarm != null && p.alarm !== true) return 'alarm is true or absent'; return null; } });
registry.registerType('money.noted', { aggregate: AGG, tier: 'immediate', doc: 'The note on a copied A/R row. payload {src, note}.',
  validate: function (p) { if (!isStr(p.src, 120)) return 'src names the row'; return (typeof p.note === 'string' && p.note.length <= 200) ? null : 'note is short text'; } });

/* @money @card @fold */
function cardShapeClash(byBase, cp) { const b = byBase.get(String(cp.orderid)); if (!b) return null; return cp.part ? b.whole : b.part; }
/* @money @card @fold */
function cardShapeNote(byBase, cp, id, st) { const k = String(cp.orderid), b = byBase.get(k) || { whole: null, part: null }; if (cp.part) { if (!b.part) { b.part = id; if (st != null) b.st = st; } } else b.whole = id; byBase.set(k, b); }
/* @money @card @fold */
function partElsewhere(byBase, base, st) { const b = byBase.get(String(base)); return (b && b.part && b.st != null && b.st !== st) ? b.part : null; }
/* @money @card @fold */
function orderlessTwin(s, prevId, p, e) {
  const prev = s.payments.get(prevId);
  if (!prev || prev.method !== 'card' || prev.voided || prev.refunded || prev.reversed || prev.prepay || prev.orderId || (prev.rows && prev.rows.length) || p.prepay || (prev.cp && prev.cp.part)) return false;
  if (!(p.orderId || (p.alloc || []).some(function (x) { return x && x.orderId; }))) return false;
  if (prev.cents !== p.cents || res(s, prev.custId) !== res(s, p.custId)) return false;
  s.payments.delete(prevId); acct(s, prev.custId).paid -= prev.cents;
  s.notes.push({ kind: 'duplicate', eventId: prevId, of: e.id, cpOrder: String(p.cp.orderid), why: 'CardPointe order ' + String(p.cp.orderid) + ' recorded twice — on no order, then on the order it paid: the order\'s own is counted' });
  return true;
}
/* @money @card */
function cpPaymentsOf(money, orderid) { const o = String(orderid || ''); if (!o) return []; return ((money && money.payments) || []).filter(function (x) { return !!(x && x.cp && String(x.cp.orderid) === o); }); }
/* @money @ar @fold */
function arBook(e, p, net, first, charges, payments, notes) {
  const oid = p.orderId, v1r = !!(p.src && /^v1ledger:/.test(p.src));
  if (e.type === 'charge.posted' && oid && (p.onAccount || v1r)) {
    if (!v1r && (net[oid] || 0) >= p.cents) { charges.set(e.id, { id: e.id, custId: p.custId, cents: p.cents, orderId: oid, at: happened(p, e), voided: true, duplicateOf: first[oid] || null, note: p.what || '', src: null, onAccount: true });
      notes.push({ kind: 'double-bill', eventId: e.id, of: first[oid] || null, orderId: oid, custId: p.custId, cents: p.cents, why: 'order ' + oid + ' is already on the account for ' + dollars(net[oid]) + '; a second charge of ' + dollars(p.cents) + ' (fact ' + e.id + ') was not added' }); return true; }
    net[oid] = (net[oid] || 0) + p.cents; if (!first[oid]) first[oid] = e.id; return false; }
  if (e.type === 'charge.voided') { const c = charges.get(p.chargeId); if (c && !c.voided && c.orderId && (c.onAccount || (c.src && /^v1ledger:/.test(c.src)))) net[c.orderId] = (net[c.orderId] || 0) - c.cents; return false; }
  if (!oid && e.type !== 'payment.voided' && e.type !== 'payment.refunded') return false;
  if ((e.type === 'charge.adjusted' && p.offBook !== true  ) || ((e.type === 'payment.taken' || e.type === 'credit.used') && (p.ar || v1r))) { net[oid] = (net[oid] || 0) - p.cents; return false; }
  if ((e.type === 'payment.voided' || e.type === 'payment.refunded') && p.reversal) { const pay = payments.get(p.paymentId); if (pay && pay.orderId && (pay.ar || (pay.src && /^v1ledger:/.test(pay.src))) && !pay.voided) net[pay.orderId] = (net[pay.orderId] || 0) + (e.type === 'payment.voided' ? pay.cents : p.cents);
    else if (pay && pay.attached && pay.rows && (pay.ar || ledgerCopy(pay)) && !pay.voided) attachBack(pay, p, e.type, net); }
  return false;
}
/* @money @ar @collections — the backstop behind the customer hold */
function doubleCollect(e, p, cols, notes) {
  if (e.type !== 'payment.taken' || p.prepay || (p.method !== 'cash' && p.method !== 'check')) return;
  const onAcct = !!p.ar, oid = onAcct ? null : (p.orderId || null); if (!onAcct && !oid) return;
  const key = p.custId + '|' + p.cents + '|' + p.method + '|' + (onAcct ? 'ar' : 'o:' + oid), at = happened(p, e), mine = cols.get(key) || [];
  const twin = mine.filter(function (c) { return c.station !== e.station && Math.abs(c.at - at) <= DOUBLE_WINDOW_MS; })[0];
  if (twin) notes.push({ kind: 'double-collect', eventId: e.id, of: twin.id, custId: p.custId, cents: p.cents, why: dollars(p.cents) + ' ' + p.method + ' taken ' + (onAcct ? 'on the account of ' + p.custId : 'for order ' + oid) + ' at two stations (' + twin.station + ' and ' + e.station + '), ' + Math.round(Math.abs(at - twin.at) / 60000) + ' min apart' });
  mine.push({ id: e.id, station: e.station, at: at }); cols.set(key, mine);
}
const BARE = ['customers', 'alias', 'byOrder', 'earmarks', 'openAt', 'arNet', 'arFirst'];
/* @money @fold — a checkpoint's copy */
function bare(s) { for (let i = 0; i < BARE.length; i++) { const d = s[BARE[i]]; if (d && Object.getPrototypeOf(d) !== null) Object.setPrototypeOf(d, null); } }
