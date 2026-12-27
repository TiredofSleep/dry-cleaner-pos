/* @permission @hub @refund — what each person may do, and refunds and voids (src/authority/01-who-may.js) */
'use strict';
const SHOP = require('../core/shop');
const readings = require('./readings');
const staffAgg = require('../aggregates/staff');
const custAgg = require('../aggregates/customers');
const supportA = require('../aggregates/support');
const rules = require('../core/staff');
const registry = require('../core/registry'), detailedit = require('../core/detailedit');
const moneyM = require('../aggregates/money');    

const TRUSTED = ['v1-shadow', 'hub-services'];
const HUB_ONLY = ['inbox.optout', 'inbox.optin', 'inbox.delivery', 'inbox.request', 'inbox.feedback', 'text.held', 'text.released', 'dropbox.checkin', 'punch.payVac'];
HUB_ONLY.push('order.archived');
const SELF_FIELDS = ['pin', 'printSlip', 'lang'];
const PAY_FIELDS = ['rate', 'vacAnnual', 'holUsed'];

/* @permission @owner — only an owner */
function ownerOnly(p, who) { return rules.isOwner(who) ? null : 'only an owner may (' + who.name + ' is not)'; }
/* @permission */
function needs(ability) { return function (p, who, staff) { return rules.can(who, ability, staff.rolePerms) ? null : who.name + ' does not have "' + ability + '"'; }; }
/* @permission @timeclock @payroll — a person's own time, or an owner's, or someone allowed payroll */
function selfOrPayroll(p, who, staff) { return (p.empId === who.id || rules.isOwner(who) || rules.can(who, 'payroll', staff.rolePerms)) ? null : who.name + ' may write only their own time (another person\'s needs "payroll")'; }
/* @permission @employee @owner @payroll — an employee added or changed */
function employeeRule(p, who, staff) {
  const s = (p.set && typeof p.set === 'object') ? p.set : {}, ks = Object.keys(s), target = staff.byId.get(p.empId) || null;
  if (s.role === 'owner' || (target && target.role === 'owner')) return rules.isOwner(who) ? null : 'only an owner makes or changes an owner';
  if (('mainStore' in s || 'mainStoreSince' in s) && !rules.isOwner(who)) return 'only an owner sets the store a person mainly works at (' + who.name + ' is not) — nothing was saved';
  if ((p.rates || 'holUsed' in s) && !rules.can(who, 'payroll', staff.rolePerms)) return who.name + ' does not have "payroll" — a pay rate from a day and holiday hours are payroll edits, so nothing was saved';
  if (p.empId === who.id && ks.length && ks.every(function (k) { return SELF_FIELDS.indexOf(k) >= 0; })) return null;
  if (rules.can(who, 'employees', staff.rolePerms)) return null;
  if (ks.some(function (k) { return PAY_FIELDS.indexOf(k) >= 0; }) && rules.can(who, 'payroll', staff.rolePerms)) return null;
  return who.name + ' does not have "employees"';
}
/* @permission @owner */
function rolesRule(p, who, staff) {
  const no = needs('employees')(p, who, staff); if (no || rules.isOwner(who)) return no;
  const has = function (rp, r) { return rules.rolePerms(rp, r).indexOf('reset') >= 0; };
  return ['manager', 'staff'].some(function (r) { return has(p.rolePerms, r) !== has(staff.rolePerms, r); }) ? 'only an owner gives or takes the right to reset data (' + who.name + ' is not) — nothing was saved' : null;
}
const REFUND_TYPES = { 'order.refundRequested': 1, 'order.refundDecided': 1, 'order.refundPaid': 1, 'order.refundDone': 1, 'payment.refunded': 1, 'charge.adjusted': 1 };
const REFUNDED = 'refunded — ', REMOVED = 'Removed from A/R — ';
/* @refund @permission */
function refundOid(type, p) { p = p || {}; return (type === 'charge.adjusted' && typeof p.refundOf === 'string' && p.refundOf && String(p.reason || '').indexOf(REFUNDED) === 0) ? p.refundOf : p.orderId; }
/* @refund @permission @fold — one fact into the view of an order's refund */
function refundStep(idx, e) {
  const p = e.payload || {}, oid = refundOid(e.type, p); if (!oid || typeof oid !== 'string') return;
  const fresh = function (x) { return Object.assign({ reqId: p.reqId || null, cents: Number(p.cents) || 0, approvedBy: null, paid: false, given: 0, adjusted: 0, voidDone: false, removed: false }, x || {}); };
  if (e.type === 'order.refundRequested') { idx.set(oid, fresh()); return; }
  if (e.type === 'order.refundPaid' && p.direct) { idx.set(oid, fresh({ direct: true, paid: true })); return; }
  const r = idx.get(oid); if (!r) return;
  if (p.reqId && r.reqId && p.reqId !== r.reqId && /^order\./.test(e.type)) return;
  if (e.type === 'order.refundDecided') { r.approvedBy = p.status === 'approved' ? (e.actor || null) : null; return; }
  if (e.type === 'order.refundPaid') { r.paid = true; return; }
  if (e.type === 'order.refundDone') { if (p.disposition === 'void') r.voidDone = true; return; }
  if (e.type === 'payment.refunded') { if (!r.paid) r.given += Number(p.cents) || 0; return; }
  const why = String(p.reason || '');
  if (why.indexOf(REFUNDED) === 0) r.adjusted += Number(p.cents) || 0; else if (why.indexOf(REMOVED) === 0 && r.voidDone) r.removed = true;
}
/* @refund @permission @fold — every order's refund view, from a list of facts */
function refundsIndex(facts) { const idx = new Map(); (facts || []).forEach(function (e) { if (REFUND_TYPES[e.type]) refundStep(idx, e); }); return idx; }
/* @refund @permission @fold */
function refundsFollow(R) {
  let at = 0, gen = 0, idx = new Map();
  return function () {
    const to = R.head(); if (R.gen() !== gen || to < at) { gen = R.gen(); at = 0; idx = new Map(); }
    if (to > at) { R.ofTypes(Object.keys(REFUND_TYPES), at).forEach(function (e) { refundStep(idx, e); }); at = to; }
    return refundLookup(idx, []);
  };
}
/* @refund @permission — the view of one order's refund with the facts earlier in the same bundle laid over it */
function refundLookup(idx, staged) {
  return function (oid) {
    if (!oid || typeof oid !== 'string') return null;
    const base = idx.get(oid), mine = (staged || []).filter(function (x) { return REFUND_TYPES[x.type] && x.payload && refundOid(x.type, x.payload) === oid; });
    if (!mine.length) return base ? Object.assign({}, base) : null;
    const tmp = new Map(); if (base) tmp.set(oid, Object.assign({}, base)); mine.forEach(function (x) { refundStep(tmp, x); }); return tmp.get(oid) || null;
  };
}
/* @refund @permission @owner — was this refund approved by someone who is an active owner now? */
function ownerApproved(r, staff) { const o = r && r.approvedBy ? staff.byId.get(r.approvedBy) : null; return !!(o && rules.isOwner(o) && o.active !== false); }
/* @refund @permission @money — money given back */
function refundRule(p, who, staff, refunds) {
  if (rules.isOwner(who)) return null;
  if (p.reversal) return 'only an owner reverses a payment (' + who.name + ' is not)';
  const r = typeof refunds === 'function' ? refunds(p.orderId) : null;
  if (!ownerApproved(r, staff)) return who.name + ' gives money back only to complete a refund the owner approved' + (p.orderId ? ' — this order has none waiting' : ' — this one names no order');
  if (r.paid) return 'the refund the owner approved on this order was already paid out';
  if (r.given + (Number(p.cents) || 0) > r.cents) return 'more than the owner approved (' + (r.cents / 100).toFixed(2) + ', and ' + (r.given / 100).toFixed(2) + ' already given back)';
  return null;
}
/* @refund @permission @ar @owner — debt taken off with no money moving */
function adjustRule(p, who, staff, refunds) {
  if (rules.isOwner(who)) return null;
  const why = String(p.reason || ''), r = typeof refunds === 'function' ? refunds(refundOid('charge.adjusted', p)) : null, c = Number(p.cents) || 0;
  if (why.indexOf(REFUNDED) === 0) return (ownerApproved(r, staff) && r.adjusted + c <= r.cents) ? null : 'a refund\'s correction must follow a refund the owner approved on that order, and never exceed it';
  if (why.indexOf(REMOVED) === 0) return (ownerApproved(r, staff) && r.voidDone && !r.removed) ? null : 'only an owner takes an order off what a customer owes (the counter may, once, when voiding an order after a refund the owner approved)';
  return 'only an owner writes off, credits or corrects what a customer owes (' + who.name + ' is not)';
}
const RULES = { 'employee.set': employeeRule, 'staff.roles': rolesRule  , 'credit.issued': ownerOnly, 'credit.removed': ownerOnly,
  'clock.manual': needs('payroll'), 'clock.edit': needs('payroll'), 'clock.void': needs('payroll'), 'punch.row': selfOrPayroll, 'clock.in': selfOrPayroll, 'clock.out': selfOrPayroll,
  'order.refundDecided': ownerOnly, 'payment.refunded': refundRule, 'payment.voided': ownerOnly, 'charge.adjusted': adjustRule };
RULES['order.redoSet'] = ownerOnly; RULES['order.redoDecided'] = ownerOnly;
RULES['timefix.requested'] = selfOrPayroll; RULES['timefix.decided'] = needs('payroll'); RULES['timeoff.decided'] = needs('employees');    
RULES['card.removed'] = needs('admin');
RULES['pricebook.station.set'] = ownerOnly; RULES['punch.store'] = needs('payroll');
RULES['shelf.added'] = needs('admin'); RULES['shelf.removed'] = needs('admin'); RULES['shelf.retitled'] = needs('admin');
const BAG_UNDO = 'Bag pickup removed';
/* @permission @order @refund @owner */
function voidRule(p, who, staff, refunds) {
  if (rules.isOwner(who)) return null;
  if (String(p.reason || '').indexOf(REFUNDED) === 0) {
    const r = typeof refunds === 'function' ? refunds(p.orderId) : null;
    return (ownerApproved(r, staff) && r.paid && r.voidDone) ? null : 'an order is voided after a refund only once the refund the owner approved on it was paid back and set to void (' + who.name + '\'s void was not) — nothing was voided';
  }
  return 'only an owner voids an order (' + who.name + ' is not) — anyone else sends the owner a void request (⛔ Void, then your PIN); nothing was voided';
}
RULES['charge.voided'] = ownerOnly; RULES['deposit.forgiven'] = ownerOnly; RULES['money.merged'] = ownerOnly; RULES['customer.retired'] = ownerOnly;
RULES['order.voided'] = voidRule; RULES['order.voidDecided'] = ownerOnly; RULES['order.discountDecided'] = ownerOnly; RULES['credit.declined'] = ownerOnly;
RULES['pricebook.store.set'] = needs('settings'); RULES['pricebook.item.set'] = needs('prices'); RULES['pricebook.upcharge.set'] = needs('prices'); RULES['clock.autoclose'] = needs('payroll');
const BOARD_WORDS = { 'support.opened': 'a message on the board', 'support.replied': 'a reply on the board', 'support.resolved': 'a thread marked done on the board', 'support.printed': 'a file marked printed on the board' };
/* @permission @admin @hub */
function boardPost(p) { return p.desk != null ? 'only the hub\'s own door (a Claude desk\'s tools/board.js) signs a post as a Claude desk — a tablet never does; nothing was posted' : null; }
/* @permission @admin @hub @employee */
function boardReply(p, who, staff, refunds, e, ctx) {
  const d = boardPost(p); if (d) return d;
  const t = ctx && ctx.board ? ctx.board.thread(p.id) : null;
  if (!t || (t.to || 'owner') !== 'owner' || t.desk || rules.can(who, 'reports', staff.rolePerms) || supportA.inThread(t, who.id)) return null;
  return 'a reply on a 🆘 report or a private thread is written only by the people in it, or the owner or a manager — ' + who.name + ' is not in this one; nothing was posted';
}
/* @permission @admin @hub */
function boardDone() { return null; }
/* @permission @admin @print @hub */
function boardPrinted(p, who, staff, refunds, e, ctx) {
  const b = ctx && ctx.board; if (!b) return null;
  const t = b.thread(p.id);
  if (!t) return 'the hub holds no thread ' + String(p.id).slice(0, 40) + ' yet — nothing was deleted; this tablet sends it again once the thread has reached the hub';
  const to = t.to || 'owner';
  if (to.indexOf('store:') !== 0) return 'a file sent to ' + (to === 'all' ? 'everyone' : to === 'owner' ? 'the owner' : 'Claude') + ' is never marked printed — it leaves the hub when its thread is marked done; nothing was deleted';
  const sc = b.storeOf(e.station), want = to.slice(6);
  if (sc === 'all' || String(sc) === want) return null;
  return 'a file is marked printed only at the store it was sent to (' + b.storeName(want) + ') — this tablet is ' + (sc == null ? 'no store\'s' : b.storeName(sc) + '\'s') + '; nothing was deleted. Print it there, or the owner marks the thread done';
}
/* @permission @admin @hub */
function boardAnon(e) {
  if (e.type === 'support.opened' && supportA.anonOk(e.payload || {})) return null;
  return BOARD_WORDS[e.type] + ' is signed by a person\'s PIN, and this one names nobody — open Messages with your PIN and do it again (only a 🆘 report to the owner may be sent signed out)';
}
RULES['support.opened'] = boardPost; RULES['support.replied'] = boardReply; RULES['support.resolved'] = boardDone; RULES['support.printed'] = boardPrinted;
const ADDRESS_WORDS = 'a change to the saved accountant, sales-tax or payroll e-mail address';
/* @permission @settings @email @hub */
function savedAddressRule(p, who, staff) { return rules.can(who, 'admin', staff.rolePerms) ? null : ADDRESS_WORDS + ' needs the admin right — ' + who.name + ' does not have it, so the saved address was not changed (the owner, or someone with the admin right, changes it in Admin)'; }
/* @permission @settings @hub */
function mayRight(who, right, staff) { if (!right) return true; if (right === 'owner') return rules.isOwner(who); return rules.isOwner(who) || right.split('|').some(function (a) { return rules.can(who, a, staff.rolePerms); }); }
/* @permission @settings @hub */
function rightWords(right) { return right === 'owner' ? 'an owner' : 'the ' + right.split('|').map(function (a) { return '"' + a + '"'; }).join(' or ') + ' right'; }
/* @permission @settings @hub */
function settingsWords(p) { return rules.setsSavedAddress(p) ? ADDRESS_WORDS : 'a change to the shop\'s settings (' + rules.settingsRuled(p).map(function (r) { return r.key; }).join(', ') + ')'; }
/* @permission @settings @hub */
function settingsRule(p, who, staff) {
  if (rules.setsSavedAddress(p)) { const aw = savedAddressRule(p, who, staff); if (aw) return aw; }
  const bad = rules.settingsRuled(p).filter(function (r) { return !mayRight(who, r.right, staff); }); if (!bad.length) return null;
  return 'a change to the shop\'s settings (' + bad.map(function (r) { return r.key; }).join(', ') + ') needs ' + rightWords(bad[0].right) + ' — ' + who.name + ' does not have it, so nothing was changed (the owner, or someone with that right, changes it on its own screen)';
}
RULES['pricebook.settings.set'] = settingsRule;
/* @permission @settings @hub */
function settingsRuledWhen(p) { return rules.setsSavedAddress(p) || rules.settingsRuled(p).length > 0; }
/* @permission @order @customer @hub */
function custMoveRule(p, who, staff) { return rules.can(who, 'customers', staff.rolePerms) ? null : 'a ticket is moved to another customer only by someone with the "customers" right (👤 Change customer asks it) — ' + who.name + ' does not have it, so nothing was changed (a manager or the owner moves it)'; }
RULES['order.set'] = custMoveRule;
const RULED_WHEN = { 'pricebook.settings.set': settingsRuledWhen };
RULES['order.promised'] = needs(detailedit.KEEP_DATE_NEEDS); RULED_WHEN['order.promised'] = function (p) { return !!p && p.kept === true; };
RULES['customer.edited'] = ownerOnly; RULED_WHEN['customer.edited'] = rules.saysTakesTexts;
RULED_WHEN['order.set'] = rules.setsTicketCustomer;
/* @money @hub @settings */
function cashRuleSaid(readers) { try { const b = readers && readers.view('pricebook'); return b && b.cashRound != null ? b.cashRound : null; } catch (e) { return null; } }
const ROUND_LOOK = 400;
/* @permission @money @hub */
function roundingWhy(e, master, staged, saidRule) {
  const p = e.payload || {}, c = Number(p.cents) || 0, $ = function (x) { return '$' + (x / 100).toFixed(2); };
  const w = /^Cash rounding — the Common Cents Act: \$(\d+)\.(\d\d) owed, \$(\d+)\.(\d\d) taken in cash$/.exec(String(p.reason || ''));
  const owed = w ? Number(w[1]) * 100 + Number(w[2]) : 0, took = w ? Number(w[3]) * 100 + Number(w[4]) : 0, law = (saidRule == null ? moneyM.cashRound : moneyM.cashLaw)(owed);
  if (!w || !(took > 0) || law.payCents !== took || law.roundCents !== -c) return 'a cash rounding of ' + c + '¢ must say what was owed and the cash taken, as the Common Cents Act rounds it' + (w ? ' (' + $(owed) + ' owed is ' + $(law.payCents) + ' in cash, not ' + $(took) + ' and ' + c + '¢)' : '');
  let sum = 0;
  const look = function (x) {
    if (!x || x.station !== e.station || !x.payload || x.payload.custId !== p.custId) return 0; const q = x.payload;
    if (moneyM.isRounding(x.type, q)) return -1;
    if (x.type !== 'payment.taken' || q.method !== 'cash') return 0;
    sum += Number(q.cents) || 0; return sum === took ? 1 : sum > took ? -1 : 0; };
  let v = 0;
  for (let i = (staged || []).length - 1; i >= 0 && !v; i--) v = look(staged[i]);
  if (!v) readings.readingsOf(master).back(function (x) { v = look(x); return !!v; }, ROUND_LOOK);
  if (v === 1) return null;
  return 'a cash rounding of ' + c + '¢ (' + $(owed) + ' owed, ' + $(took) + ' taken in cash) is not beside that cash: the same tablet\'s cash payments of that customer just before it ' + (v === -1 && sum <= took ? 'already carry a cash rounding' : 'do not add up to ' + $(took)) + ' — a rounding is written once, right after the cash it rounds';
}
/* @permission @hub — the rule a fact is judged by, or null */
function ruleOf(e) { const r = RULES[e.type] || null, w = r ? RULED_WHEN[e.type] : null; return (!r || !w || w(e.payload || {})) ? r : null; }
/* @permission @admin @hub @fold */
function boardCtx(readers, staged, scopeOf) {
  const book = function () { try { return readers.view('pricebook') || {}; } catch (e) { return {}; } };
  return {
    thread: function (id) {
      const sv = readers.view('support'), t = ((sv && sv.list) || []).filter(function (x) { return x.id === id; })[0]; if (t) return t;
      const op = (staged || []).filter(function (x) { return x.type === 'support.opened' && x.payload && x.payload.id === id; })[0];
      return op ? { id: id, to: op.payload.to || 'owner', ws: String(op.station || ''), actor: op.actor == null ? '' : String(op.actor), with: (op.payload.with || []).map(String) } : null;
    },
    storeOf: function (station) {
      let sc; try { sc = scopeOf ? scopeOf(station) : undefined; } catch (e) { sc = undefined; }
      if (sc === 'all' || (Number.isInteger(sc) && sc >= 1)) return sc;
      const bk = book().stores || {}, stores = Object.keys(bk).map(function (id) { return { id: Number(id), name: (bk[id] && bk[id].name) || '' }; });
      const r = require('../core/asmextras').adoptScope({ picked: null, record: null, name: String(station || ''), stores: stores });
      return r.allStores ? 'all' : r.store;
    },
    storeName: function (id) { const s = (book().stores || {})[String(id)]; return (s && s.name) ? String(s.name) : 'store ' + String(id); }
  };
}

const MONEY_ON_ORDER = { 'payment.taken': 1, 'charge.posted': 1, 'credit.used': 1, 'credit.earmarked': 1, 'credit.earmarkMoved': 1, 'deposit.moved': 1, 'deposit.forgiven': 1, 'rounding.moved': 1 };
const MOVES_TO = { 'deposit.moved': 1, 'credit.earmarkMoved': 1, 'rounding.moved': 1 };
/* @order @hub @money — the order ids one money fact names */
function orderIdsOf(p, type) {
  const ids = [], add = function (v) { if (typeof v === 'string' && v) ids.push(v); };
  if (!p || typeof p !== 'object') return ids;
  add(p.orderId); if (MOVES_TO[type]) add(p.to);
  if (Array.isArray(p.alloc)) p.alloc.forEach(function (r) { if (r && typeof r === 'object') add(r.orderId); });
  return ids;
}
/* @order @hub @fold */
function ordersById(readers) { const st = readers && typeof readers.state === 'function' ? readers.state('orders') : null; return (st && st.orders instanceof Map) ? st.orders : null; }
/* @order @hub @fold — the hub's own record of one order as the shared follower holds it now */
function orderNow(readers, id) { if (typeof id !== 'string' || !id) return null; const by = ordersById(readers); if (by) return by.get(id) || null; const lv = readers && readers.live ? readers.live('orders') : null; if (!lv) return null; const all = lv.orders || []; for (let i = all.length - 1; i >= 0; i--) if (all[i].id === id) return all[i]; return null; }
/* @order @hub @fold */
function orderHeld(readers, id) { if (typeof id !== 'string' || !id) return false; const by = ordersById(readers); return by ? by.has(id) : !!orderNow(readers, id); }
/* @order @hub @fold — that order with the facts staged earlier in the same send stepped onto a copy of it */
function orderAfter(o, id, staged) {
  const mine = (staged || []).filter(function (x) { return x.aggregate === 'orders' && x.payload && x.payload.orderId === id; }); if (!mine.length) return o;
  try { const inc = registry.aggregate('orders').inc, s = inc.init(); if (o) s.orders.set(id, structuredClone(o)); mine.forEach(function (x) { inc.step(s, x); }); return s.orders.get(id) || null; } catch (err) { return null; }
}
/* @money @hub — what money the hub holds on one order */
function moneyOn(readers, id, staged) {
  const mv = readers ? ((readers.live && readers.live('money')) || (readers.view && readers.view('money'))) : null, mo = Object.assign({}, (mv && mv.orders && mv.orders[id]) || {});
  if ((staged || []).some(function (x) { return MONEY_ON_ORDER[x.type] && orderIdsOf(x.payload, x.type).indexOf(id) >= 0; })) mo.paid = (Number(mo.paid) || 0) + 1;
  return mo;
}
/* @hub @order @permission — the hub's second look at every fact before it takes it (src/authority/02-guards.js) */
/* @permission @order @money @price — a Ready ticket re-priced */
function setFixGuard(o, mo, who, staff, was, seenReadyAt) {
  const why = detailedit.setFixWhy(o, { orders: o ? { [o.id]: mo || {} } : {} }); if (why) return 'a Ready ticket is not re-priced when ' + why;
  if (Number(was) !== Number(o.total)) return o.number + ' changed since that tablet priced it again (it is $' + ((Number(o.total) || 0) / 100).toFixed(2) + ' now) — open it and Save again';
  if (seenReadyAt != null && Number(o.readyAt || 0) !== Number(seenReadyAt)) return o.number + ' was racked again since that tablet priced it — open it and Save again';
  if (!staff || !staff.employees.length) return null;
  if (!who || who.active === false) return 'a re-price must name the person who chose it, an active employee';
  return needs('unrack')({}, who, staff);
}
/* @permission @order @money — a PICKED-UP ticket's total is not changed from a tablet */
function pickedGuard(o, who, staff) {
  if (!o || o.voided || o.status !== 'pickedup' || !staff || !staff.employees.length) return null;
  if (who && who.active !== false && rules.isOwner(who)) return null;
  return o.number + ' was picked up — a total money was already taken on is not changed here; the owner corrects it (a discount or a refund), or it goes back into process first';
}
/* @order @price @hub */
function redoAllWhy(o, p) {
  if (!o || !o.redoAll) return null;
  const ls = (p && p.lines) || [], i = ls.findIndex(function (l) { return !l || l.redo !== true; });
  if (i >= 0) return 'piece ' + (i + 1) + ': the whole order is a Redo — no charge, so every piece is a Redo. The owner takes the Redo off first (↩ Charge it again)';
  if (((p && p.adjustments) || []).some(function (a) { return a && Number(a.cents); }) || Number(p && p.taxCents)) return 'the whole order is a Redo — no charge: no Rush, decontamination, manual charge or tax. The owner takes the Redo off first (↩ Charge it again)';
  return null;
}
/* @permission @detail @price @hub */
function redoGuard(o, lines, staff, seen) {
  if (!staff || !staff.employees.length) return null;
  const was = Object.create(null); ((o && o.lines) || []).forEach(function (l) { if (l && l.lineId && l.redo === true) was[l.lineId] = String(l.redoBy || ''); });
  for (let i = 0; i < (lines || []).length; i++) {
    const l = lines[i]; if (!l || l.redo !== true || (l.lineId && was[l.lineId] != null && was[l.lineId] === String(l.redoBy || ''))) continue;
    const what = 'piece ' + (i + 1) + (l.desc ? ' (' + String(l.desc).slice(0, 40) + ')' : ''), who = typeof l.redoBy === 'string' ? (staff.byId.get(l.redoBy) || null) : null;
    const no = !who || who.active === false ? what + ': a Redo — no charge must name the manager or owner who approved it, an active employee' : needs(detailedit.REDO_NEEDS)({}, who, staff);
    if (no && !(seen && seen(l, function (y) { return y.redo === true && String(y.redoBy || '') === String(l.redoBy || ''); }))) return no.indexOf(what) === 0 ? no : what + ': a Redo — no charge is approved by a manager or the owner — ' + no;
  }
  return null;
}
/* @permission @detail @price @money @hub */
function typedGuard(o, lines, staff, mo, seen) {
  if (!staff || !staff.employees.length) return null;
  const key = function (l) { return String(l.typedBy) + '|' + l.baseCents + '|' + l.typedWas; }, was = Object.create(null); ((o && o.lines) || []).forEach(function (l) { if (l && l.lineId && l.typedBy) was[l.lineId] = key(l); });
  for (let i = 0; i < (lines || []).length; i++) {
    const l = lines[i]; if (!l || !l.typedBy || (l.lineId && was[l.lineId] === key(l))) continue;
    const what = 'piece ' + (i + 1) + (l.desc ? ' (' + String(l.desc).slice(0, 40) + ')' : ''), who = typeof l.typedBy === 'string' ? (staff.byId.get(l.typedBy) || null) : null;
    const no = !who || who.active === false ? what + ': a price typed by hand must name the person who allowed it, an active employee' : needs(detailedit.TYPED_NEEDS)({}, who, staff);
    if (no && !(seen && seen(l, function (y) { return !!y.typedBy && key(y) === key(l); }))) return no.indexOf(what) === 0 ? no : what + ': a price typed by hand needs the prices right — ' + no;
    if (mo && ['paid', 'deposit', 'credit', 'drawn', 'forgiven'].some(function (f) { return (Number(mo[f]) || 0) > 0; })) return what + ': money is already on this ticket, so a price is not typed on it — take it off with a discount, or give a store credit';
  }
  return null;
}
/* @permission @detail @split @hub */
function seenOn(readers, o) {
  return function (l, same) {
    if (!o || !o.custId || !l || !l.lineId) return false; const by = ordersById(readers), all = by ? by.values() : ((readers && readers.live && readers.live('orders')) || {}).orders || [];
    for (const x of all) if (x.custId === o.custId && x.id !== o.id && !x.voided && (x.lines || []).some(function (y) { return y && y.lineId === l.lineId && same(y); })) return true;
    return false;
  };
}
/* @order @detail @hub */
function carriesDetail(o) { return !!o && ((o.lines || []).length > 0 || (o.status != null && o.status !== 'received')); }
/* @order @hub @fold */
function bagStaged(staged, id) {
  let out = null; (staged || []).forEach(function (x) { const b = x && x.type === 'order.bagged' && x.payload && x.payload.bag; if (b && b.orderId === id && Array.isArray(b.lines)) out = { lines: b.lines }; });
  return out;
}
/* @permission @order @route @hub */
function bagUndoOk(e, readers, staged, master) {
  const p = e.payload || {}; if (p.reason !== BAG_UNDO || p.afterPickup || !readers || typeof p.orderId !== 'string') return false;
  const o = orderAfter(orderNow(readers, p.orderId), p.orderId, staged);
  if (!o || o.voided || o.status !== 'received' || (o.lines || []).length || Number(o.pieces) > 0 || Number(o.total)) return false;
  const day = centralDay(e.at); if (!day || centralDay(o.receivedAt) !== day) return false;
  const mo = moneyOn(readers, p.orderId, staged);
  if (['paid', 'deposit', 'credit', 'drawn', 'forgiven'].some(function (k) { return (Number(mo[k]) || 0) > 0; })) return false;
  const rx = bagFacts(p.orderId, e.station, staged, master);
  return !!rx.receipts && !rx.others && !rx.detailed;
}
let bagMemo = { key: '', r: null };
/* @order @route @hub */
function bagFacts(id, station, staged, master) {
  const rec = readings.readingsOf(master), st = staged || [], key = id + '|' + station + '|' + rec.head() + '/' + rec.gen() + '|' + st.length + '|' + (st.length ? st[st.length - 1].id : '');
  if (!rec.inMemory && bagMemo.key === key) return bagMemo.r;
  const r = { receipts: 0, others: 0, detailed: false };
  const made = function (x) { r.receipts++; if (x.station !== station) r.others++; };
  const look = function (x) { if (!x || !x.payload) return; if (x.type === 'order.bagged' && x.payload.bag && x.payload.bag.orderId === id) { made(x); return; } if (x.payload.orderId !== id) return; if (x.type === 'order.received') made(x); else if (x.type === 'order.detailed') r.detailed = true; };
  st.forEach(look); [['order.received', 'orderId'], ['order.bagged', 'bag.orderId'], ['order.detailed', 'orderId']].forEach(function (q) { rec.naming(q[0], q[1], id).forEach(look); });
  bagMemo = { key: key, r: r }; return r;
}
/* @order @hub @permission */
function madeAgainWhy(e, readers, staged) {
  const p = e.payload || {}, id = e.type === 'order.received' ? p.orderId : (p.bag && p.bag.orderId);
  if (typeof id !== 'string' || !id) return null;
  const inSend = (staged || []).some(function (x) { return !!x && !!x.payload && ((x.type === 'order.received' && x.payload.orderId === id) || (x.type === 'order.bagged' && !!x.payload.bag && x.payload.bag.orderId === id)); });
  if (!inSend && !orderHeld(readers, id)) return null;
  return 'ticket ' + id + ' already exists — a second ' + (e.type === 'order.received' ? 'receipt' : 'bag') + ' cannot make it again (a copy of a ticket would take it over); nothing was changed';
}
/* @order @log — the shop's day */
function centralDay(t) { const n = Number(t); return n > 0 ? new Date(n).toLocaleDateString('en-CA', { timeZone: SHOP.TIMEZONE }) : ''; }
/* @money @order @watchdog — money recorded on a VOIDED ticket is never refused */
function voidedMoney(e, readers, staged) {
  const p = e.payload || {}, ids = orderIdsOf(p, e.type); for (let i = 0; i < ids.length; i++) {
    const o = orderAfter(orderNow(readers, ids[i]), ids[i], staged); if (!o || !o.voided) continue;
    return { key: 'money-on-voided:' + e.id, kind: 'money-on-voided', station: e.station, note: '💵 $' + ((Number(p.cents) || 0) / 100).toFixed(2) + ' (' + e.type + ') was recorded by ' + e.station + ' on ' + (o.number || ids[i]) + ', which is VOIDED — nothing was changed. Refund it, or move it to the ticket it belongs to (the ticket\'s money, on Activity).' };
  }
  return null;
}
/* @order @hub @fold */
function bagParentStaged(staged, id) { let par = null; (staged || []).forEach(function (x) { const b = x && x.type === 'order.bagged' && x.payload && x.payload.bag; if (b && b.orderId === id && typeof x.payload.orderId === 'string') par = x.payload.orderId; }); return par; }
/* @order @hub @fold */
function ordersReadable(readers) { return !!ordersById(readers) || !!(readers && typeof readers.live === 'function' && readers.live('orders')); }
/* @hub @sync */
function laterInSend(bundle, e) {
  const evs = bundle && Array.isArray(bundle.events) ? bundle.events : null; if (!evs || !e) return [];
  for (let i = 0; i < evs.length; i++) if (evs[i] && evs[i].id === e.id) return evs.slice(i + 1).filter(function (x) { return !!x && typeof x === 'object' && !!x.payload && typeof x.payload === 'object'; });
  return [];
}
/* @money @customer @hub */
function mergedAlias(alias, staged) {
  const m = Object.assign(Object.create(null), alias || {});
  (staged || []).forEach(function (x) { const q = x && x.type === 'money.merged' && x.payload; if (q && typeof q.from === 'string' && typeof q.into === 'string' && q.from !== q.into) m[q.from] = q.into; });
  return function (id) { let g = 0; while (id != null && m[id] && g++ < 50) id = m[id]; return id; };
}
/* @order @customer @hub */
function sendEndCust(later, id) {
  let c = null; (later || []).forEach(function (x) { const q = x.payload, st = x.type === 'order.set' && q.orderId === id && q.set && typeof q.set === 'object' ? q.set : null; if (st && typeof st.custId === 'string' && st.custId) c = st.custId; });
  return c;
}
/* @permission @money @credit @hub */
function creditIdBad(p) { return !!p && p.orderId != null && (typeof p.orderId !== 'string' || !p.orderId); }
/* @permission @money @credit @hub */
function creditUseWhy(e, readers, staged, bundle) {
  const p = e.payload || {};
  if (creditIdBad(p)) return 'store credit names its ticket by the ticket\'s id — nothing was changed';
  const mv = readers ? ((readers.live && readers.live('money')) || (readers.view && readers.view('money'))) : null; if (!mv || typeof p.custId !== 'string') return null;
  const alias = mv.merged || {}, res = function (id) { let g = 0; while (id != null && Object.prototype.hasOwnProperty.call(alias, id) && alias[id] && g++ < 50) id = alias[id]; return id; }, who = res(p.custId), $ = function (x) { return '$' + (x / 100).toFixed(2); };
  if (typeof p.orderId === 'string' && p.orderId) {
    const resT = mergedAlias(alias, staged), whoT = resT(p.custId);
    let base = orderNow(readers, p.orderId), o = orderAfter(base, p.orderId, staged);
    if (!o) { const par = bagParentStaged(staged, p.orderId); if (par) { base = orderNow(readers, par); o = orderAfter(base, par, staged); } }
    if (!o && ordersReadable(readers)) return 'store credit is spent only on a ticket the hub holds — ' + p.orderId.slice(0, 40) + ' is not on the hub, so nothing was changed (spend it once its ticket is in)';
    if (o && typeof o.custId === 'string' && o.custId && resT(o.custId) !== whoT) return 'store credit is spent only on its own customer\'s ticket — ' + (o.number || p.orderId) + ' belongs to another customer, so nothing was changed (open that customer\'s card and use their own credit there)';
    const moved = !base || typeof base.custId !== 'string' || resT(base.custId) !== whoT, end = moved ? sendEndCust(laterInSend(bundle, e), p.orderId) : null;
    if (end != null && resT(end) !== whoT) return 'store credit is spent only on its own customer\'s ticket — this same send moves ' + ((o && o.number) || p.orderId) + ' to another customer after the credit, so nothing was changed (move the ticket first, then spend the credit of the customer it ends with)';
  }
  const acc = mv.customers && Object.prototype.hasOwnProperty.call(mv.customers, who) ? mv.customers[who] : null; let left = acc ? Number(acc.credit) || 0 : 0;
  (staged || []).forEach(function (x) { const q = x && x.payload; if (!q) return;
    if (x.type === 'money.merged' && res(q.into) === who && q.from !== q.into) { const fa = mv.customers && mv.customers[res(q.from)]; if (fa && res(q.from) !== who) left += Number(fa.credit) || 0; return; }
    if (res(q.custId) !== who) return;
    if (x.type === 'credit.used') left -= Number(q.cents) || 0; else if (x.type === 'credit.issued') left += Number(q.cents) || 0; });
  const c = Number(p.cents) || 0; if (c > left) return 'store credit of ' + $(c) + ' was spent, but this customer holds only ' + $(Math.max(0, left)) + ' — nothing was changed (it may have been spent at another counter; look at their card again)';
  return null;
}
/* @hub @watchdog @money */
function guardFault(e, err) {
  return { key: 'guard-fault:' + e.id, kind: 'guard-fault', station: e.station, note: '⚠ The hub could not run its money check on a ' + e.type + ' from ' + e.station + ' (' + String((err && err.message) || err).slice(0, 160) + ') — it was admitted unchecked. Look at that ticket\'s money on Activity. The steps are below.' };
}
const TWIN_FIELDS = ['first', 'last', 'business', 'isBusiness', 'phones'];
/* @customer @hub — the twin check's own memo */
function twinMemo() { return { at: -1, byId: null, byPhone: null, sent: null, seen: 0, touched: new Map() }; }
/* @customer @hub — a customer fact that would make one customer twice */
function twinTold(e, readers, bundle, staged, m, masterLen) {
  const p = e.payload || {};
  if (typeof p.custId !== 'string' || !p.custId) return null;
  const set = e.type === 'customer.edited' ? ((p.set && typeof p.set === 'object') ? p.set : {}) : null;
  if (set && !TWIN_FIELDS.some(function (k) { return Object.prototype.hasOwnProperty.call(set, k); })) return null;
  m = m || twinMemo();
  if (m.at !== masterLen || !m.byId) {
    const lv = readers && readers.live ? readers.live('customers') : null;
    if (!lv || !Array.isArray(lv.customers)) return null;
    m.byId = new Map(); m.byPhone = new Map();
    lv.customers.forEach(function (c) { if (!c) return; m.byId.set(c.id, c); custAgg.twinPhones(c).forEach(function (d) { const a = m.byPhone.get(d); if (a) a.push(c.id); else m.byPhone.set(d, [c.id]); }); });
    m.at = masterLen; m.sent = null;
  }
  if (m.sent !== staged) { m.sent = staged; m.seen = 0; m.touched = new Map(); }
  const st = Array.isArray(staged) ? staged : [], inc = registry.aggregate('customers').inc;
  for (; m.seen < st.length; m.seen++) {
    const x = st[m.seen], id = x && x.aggregate === 'customers' && x.payload ? x.payload.custId : null; if (typeof id !== 'string') continue;
    if (!m.touched.has(id) && m.byId.has(id)) m.touched.set(id, structuredClone(m.byId.get(id)));
    inc.step({ customers: m.touched, notes: [] }, x);
  }
  const card = function (id) { return m.touched.get(id) || m.byId.get(id) || null; };
  const now = card(p.custId);
  let after;
  if (!set) { if (now) return null; after = p; }
  else { if (!now || now.retired) return null; after = Object.assign({}, now, set); }
  const near = new Set(); [now, after].forEach(function (c) { if (c) custAgg.twinPhones(c).forEach(function (d) { (m.byPhone.get(d) || []).forEach(function (i) { near.add(i); }); }); });
  m.touched.forEach(function (c, i) { near.add(i); });
  const list = Array.from(near).map(card).filter(Boolean);
  const leaving = ((bundle && Array.isArray(bundle.events)) ? bundle.events : []).filter(function (x) { return x && x.type === 'customer.retired' && x.payload && x.payload.back !== true   && typeof x.payload.custId === 'string'; }).map(function (x) { return x.payload.custId; });
  const made = custAgg.twinsMade(list, now, after, p.custId).filter(function (x) { return leaving.indexOf(x.id) < 0; }); if (!made.length) return null;
  const nm = function (c) { const n = ((c.first || '') + ' ' + (c.last || '')).trim(); return (c.isBusiness && String(c.business || '').trim()) ? String(c.business).trim() + (n ? ' (' + n + ')' : '') : (n || '(no name)'); };
  return { key: 'customer-twin:' + e.id, kind: 'customer-twin', station: e.station,
    note: '👥 ' + e.station + ' saved ' + nm(after) + ' with a phone that ' + made.slice(0, 3).map(function (x) { return nm(x) + ' (' + x.id + ')'; }).join(', ') + (made.length > 3 ? ' and ' + (made.length - 3) + ' more' : '') + ' — the same name — already has: one person on two cards (the tablets refuse this; this one could not know, or runs an older build). It was saved as sent. Merge them in Admin → Customers → 🔀 Merge.' };
}
/* @hub @watchdog @order */
function reofferJudged(e, why) {
  return { key: 'reoffer-judged:' + e.id, kind: 'reoffer-judged', station: e.station, note: '↩ ' + e.station + ' re-offered a ' + e.type + ' the hub had lost (it was restored), and the ticket has moved on since: ' + why + '. It was admitted again as first sent — check that ticket\'s total.' };
}

/* @timeclock @employee @hub */
function latePunch(e, who) { const p = e.payload || {}, off = who && who.active === false ? Number(who.offAt) : 0; return (e.type === 'clock.in' || e.type === 'clock.out') && off > 0 && e.actor === p.empId && who.id === p.empId && Number(p.at) <= off && Number(e.at) <= off; }
/* @permission @hub — one fact judged against a staff fold */
function judge(e, staff, ctx) {
  if (TRUSTED.indexOf(e.station) >= 0) return null;
  if (HUB_ONLY.indexOf(e.type) >= 0) return 'only the hub itself or the copy from the older system writes a ' + e.type + ' — never a tablet';
  const rule = ruleOf(e); if (!rule) return null;
  if (!staff.employees.length) return null;
  const bw = Object.prototype.hasOwnProperty.call(BOARD_WORDS, e.type) ? BOARD_WORDS[e.type] : null;
  const aw = e.type === 'pricebook.settings.set' ? settingsWords(e.payload || {}) : null;
  const mw = e.type === 'order.set' ? 'moving a ticket to another customer' : null;
  if (bw && !e.actor) return boardAnon(e);
  const who = e.actor ? (staff.byId.get(e.actor) || null) : null;
  if ((!who || who.active === false) && aw && aw !== ADDRESS_WORDS) return aw + ' must name the person who made it, an active employee with the right its screen asks (' + (e.actor ? '"' + String(e.actor).slice(0, 64) + '" is not one' : 'it names nobody') + '), so nothing was changed — open that screen with your own PIN and change it again';
  if (!who || who.active === false) return bw ? bw + ' names "' + String(e.actor).slice(0, 64) + '", who is not an active employee here — open Messages with your own PIN and do it again' : aw ? aw + ' must name the person who made it, an active employee with the admin right (' + (e.actor ? '"' + String(e.actor).slice(0, 64) + '" is not one' : 'it names nobody') + '), so the saved address was not changed — open Admin with your own PIN and change it again' : 'a ' + e.type + ' must name the person who did it, an active employee (' + (e.actor ? '"' + String(e.actor).slice(0, 64) + '" is not one' : 'it names nobody') + ')';
  const why = rule(e.payload || {}, who, staff, ctx && ctx.refunds, e, ctx); if (why) return why;
  if (ctx && typeof ctx.check === 'function' && rules.pinChecked(e.type, e.payload)) {
    const gs = (ctx.grants && typeof ctx.grants === 'object') ? ctx.grants : {}, g = Object.prototype.hasOwnProperty.call(gs, e.actor) ? gs[e.actor] : null;
    const bad = ctx.check(g, e.station, e.actor, e.at, who);
    if (bad && bw) return bw + ' needs ' + who.name + '\'s PIN checked by the hub (' + bad + ') — it is kept on this tablet and goes in once ' + who.name + ' types their PIN on this tablet again';
    if (bad && aw) return aw + ' needs ' + who.name + '\'s PIN checked by the hub (' + bad + ') — it is kept on this tablet and goes in once ' + who.name + ' types their PIN on this tablet again';
    if (bad && mw) return mw + ' needs ' + who.name + '\'s PIN checked by the hub (' + bad + ') — it is kept on this tablet and goes in once ' + who.name + ' types their PIN on this tablet again';
    if (bad) return 'a ' + e.type + ' needs ' + who.name + '\'s PIN checked by the hub (' + bad + ') — ' + who.name + ' enters it again on this tablet';
  }
  return null;
}

/* @permission @hub @fold — the hub's judge */
function judgeFor(o) {
  let seen = 0, gen = 0, facts = [], memo = null, memoKey = '', refunds = new Map(), twinM = twinMemo();
  const CHANGES = { 'employee.set': 1, 'staff.roles': 1 }, WATCHED = Object.keys(CHANGES).concat(Object.keys(REFUND_TYPES));
  const grantCheck = o && typeof o.grantCheck === 'function' ? o.grantCheck : null;
  const scopeOf = o && typeof o.scopeOf === 'function' ? o.scopeOf : null;
/* @permission @hub @order — why a price may be changed (src/authority/03-prices.js) */
  /* @permission @hub @fold — the staff facts and refunds read up to now */
  const staffNow = function (master, staged) {
    const rec = readings.readingsOf(master), to = rec.head();
    if (to < seen || rec.gen() !== gen) { gen = rec.gen(); seen = 0; facts = []; memoKey = ''; refunds = new Map(); }
    if (to > seen) { rec.ofTypes(WATCHED, seen).forEach(function (m) { if (CHANGES[m.type]) facts.push(m); else refundStep(refunds, m); }); seen = to; }
    const mine = (staged || []).filter(function (x) { return CHANGES[x.type]; });
    const key = facts.length + (mine.length ? '|' + mine.length + '|' + mine[mine.length - 1].id : '');
    if (key !== memoKey) { memo = staffAgg.fold(mine.length ? facts.concat(mine) : facts); memoKey = key; }
    return memo;
  };
  /* @permission @order @money @hub */
  const detailWhy = function (e, master, staged, readers) {
    const p = e.payload || {};
    if ((p.lines || []).some(function (l) { return l && l.redo === true; })) { const r0 = orderAfter(orderNow(readers, p.orderId), p.orderId, staged) || bagStaged(staged, p.orderId), rg = redoGuard(r0, p.lines, staffNow(master, staged), seenOn(readers, r0)); if (rg) return rg; }
    if (!p.record && (p.lines || []).some(function (l) { return l && l.typedBy; })) { const t0 = orderAfter(orderNow(readers, p.orderId), p.orderId, staged) || bagStaged(staged, p.orderId), kin = t0 && t0.parentId ? moneyOn(readers, t0.parentId, staged) : null, own = moneyOn(readers, p.orderId, staged); if (kin) ['paid', 'deposit', 'credit', 'drawn', 'forgiven'].forEach(function (f) { if (Number(kin[f]) > 0) own[f] = (Number(own[f]) || 0) + Number(kin[f]); });
      const tg = typedGuard(t0, p.lines, staffNow(master, staged), own, seenOn(readers, t0)); if (tg) return tg; }
    if (!p.record && !p.splitParent) { const rw = redoAllWhy(orderAfter(orderNow(readers, p.orderId), p.orderId, staged), p); if (rw) return rw; }
    if (p.record || p.splitParent) return null;
    const live = orderNow(readers, p.orderId); if (!p.setFix && !(live && live.status === 'pickedup') && !(staged || []).some(function (x) { return x.type === 'order.pickedup' && x.payload && x.payload.orderId === p.orderId; })) return null;
    const od = orderAfter(live, p.orderId, staged), staff = staffNow(master, staged), who = e.actor ? (staff.byId.get(e.actor) || null) : null;
    if (p.setFix) return setFixGuard(od, moneyOn(readers, p.orderId, staged), who, staff, p.setFix.was, p.setFix.readyAt);
    return pickedGuard(od, who, staff);
  };
  /* @permission @detail @hub */
  const personWhy = function (e, master, staged, readers) {
    const p = e.payload || {}, staff = staffNow(master, staged);
    if ((p.lines || []).some(function (l) { return l && l.redo === true; })) { const base = orderAfter(orderNow(readers, p.orderId), p.orderId, staged), rg = redoGuard(base ? base : bagStaged(staged, p.orderId), p.lines, staff, seenOn(readers, base)); if (rg) return rg; }
    if ((p.lines || []).some(function (l) { return l && l.typedBy; })) { const t0 = orderAfter(orderNow(readers, p.orderId), p.orderId, staged) || bagStaged(staged, p.orderId), tg = typedGuard(t0, p.lines, staff, null, seenOn(readers, t0)); if (tg) return tg; }
    if (p.setFix && !p.record && !p.splitParent && staff && staff.employees.length) {
      const who = e.actor ? (staff.byId.get(e.actor) || null) : null;
      if (!who || who.active === false) return 'a re-price must name the person who chose it, an active employee';
      return needs('unrack')({}, who, staff);
    }
    return null;
  };
  /* @permission @detail @employee @hub */
  const redetailWho = function (e, master, staged, readers) {
    const p = e.payload || {}, staff = staffNow(master, staged); if (!staff || !staff.employees.length) return null;
    const who = e.actor ? (staff.byId.get(e.actor) || null) : null; if (who && who.active !== false) return null;
    if (typeof p.orderId !== 'string' || !p.orderId) return null;
    if (!carriesDetail(orderAfter(orderNow(readers, p.orderId), p.orderId, staged) || bagStaged(staged, p.orderId))) return null;
    const named = e.actor ? '"' + String(e.actor).slice(0, 64) + '" is not one' : 'this one names nobody';
    if (e.type === 'order.bagged') return 'a ticket already detailed is cut into bags only under the person doing it, an active employee (' + named + ') — nothing was changed. Open Assemble with your own PIN and bag it again';
    if (e.type === 'order.split') return 'a ticket already detailed is split only under the person doing it, an active employee (' + named + ') — nothing was changed';
    return 'a ticket already detailed is detailed again only under the person doing it, an active employee (' + named + ') — nothing was changed. Open it on Detail with your own PIN and save it again';
  };
  /* @permission @order @customer @employee @hub */
  const custMoveWho = function (e, master, staged) {
    const p = e.payload || {}, st = p.set; if (!st || typeof st !== 'object' || !Object.prototype.hasOwnProperty.call(st, 'custId')) return null;
    const staff = staffNow(master, staged); if (!staff || !staff.employees.length) return null;
    const who = e.actor ? (staff.byId.get(e.actor) || null) : null; if (who && who.active !== false) return null;
    return 'a ticket is moved to another customer only under the person doing it, an active employee (' + (e.actor ? '"' + String(e.actor).slice(0, 64) + '" is not one' : 'this one names nobody') + ') — nothing was changed. Use 👤 Change customer on the ticket with your own PIN';
  };
  /* @permission @hub — the verdict on one fact */
  const verdictOf = function (e, master, staged, bundle, readers) {
    if (TRUSTED.indexOf(e.station) >= 0) return null;
    if (readers && (e.type === 'order.received' || e.type === 'order.bagged')) { let ma = null; try { ma = madeAgainWhy(e, readers, staged); } catch (err) { return { alert: guardFault(e, err) }; } if (ma) return ma; }
    if (readers && (e.type === 'order.bagged' || e.type === 'order.split')) { let bw0 = null; try { bw0 = redetailWho(e, master, staged, readers); } catch (err) { return { alert: guardFault(e, err) }; } if (bw0) return bw0; }
    if (e.type === 'order.set') { const mw = custMoveWho(e, master, staged); if (mw) return mw; }
    if (readers && e.type === 'order.detailed') {
      let dw = null; try { dw = detailWhy(e, master, staged, readers); } catch (err) { return { alert: guardFault(e, err) }; }
      if (dw && !(bundle && bundle.lost > 0)) return dw;
      let rw0 = null; try { rw0 = redetailWho(e, master, staged, readers); } catch (err) { return { alert: guardFault(e, err) }; } if (rw0) return rw0;
      if (dw && bundle && bundle.lost > 0) { let pw = null; try { pw = personWhy(e, master, staged, readers); } catch (err) { pw = null; } if (pw) return pw; }
      if (dw && bundle && bundle.lost > 0) return { alert: reofferJudged(e, dw) };
      if (dw) return dw;
    }
    const rw = (e.type === 'charge.adjusted' && e.payload && e.payload.kind === 'rounding') ? roundingWhy(e, master, staged, cashRuleSaid(readers)) : null;
    if (e.type === 'charge.adjusted' && e.payload && e.payload.kind === 'rounding' && !rw) return null;
    if (readers && e.type === 'credit.used') { let cw = null; try { cw = creditUseWhy(e, readers, staged, bundle); } catch (err) { return { alert: guardFault(e, err) }; } if (cw) return cw; }
    if (e.type === 'order.voided') { let bu = false; try { bu = bagUndoOk(e, readers, staged, master); } catch (err) { return { alert: guardFault(e, err) }; } if (bu) return null; }
    if (HUB_ONLY.indexOf(e.type) < 0 && !ruleOf(e)) return null;
    const staff = staffNow(master, staged), ctx = { refunds: refundLookup(refunds, staged) };
    if (grantCheck) { ctx.check = grantCheck; ctx.grants = bundle && bundle.grants; }
    if (readers && Object.prototype.hasOwnProperty.call(BOARD_WORDS, e.type)) ctx.board = boardCtx(readers, staged, scopeOf);
    const lw = (e.type === 'clock.in' || e.type === 'clock.out') && e.actor ? staff.byId.get(e.actor) || null : null;
    if (latePunch(e, lw)) return { alert: { key: 'late-punch:' + e.id, kind: 'late-punch', station: e.station, note: '⏰ ' + lw.name + ' clocked ' + (e.type === 'clock.in' ? 'in' : 'out') + ' at ' + new Date(e.payload.at).toLocaleString('en-US', { timeZone: SHOP.TIMEZONE, month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' on ' + e.station + ', which had no internet then, and their PIN was switched off before it came back. It is on their time now. If you had already typed those hours in, look at that day under Payroll → Time entries.' } };
    const why = judge(e, staff, ctx);
    if (rw) return why ? rw + ' — so it is judged as a write-off: ' + why : null;
    if (why || !CHANGES[e.type] || (bundle && bundle.lost > 0)) return why;
    const told = staffAgg.outrankedAlert(facts, e, staff);
    return told ? { alert: told } : null;
  };
  return function (e, master, staged, bundle, readers) {
    const v = verdictOf(e, master, staged, bundle, readers);
    if (!v && readers && (e.type === 'customer.created' || e.type === 'customer.edited')) {
      let tw = null; try { tw = twinTold(e, readers, bundle, staged, twinM, readings.readingsOf(master).head()); } catch (err) { twinM = twinMemo(); tw = { key: 'twin-check-fault:' + new Date().toLocaleDateString('en-CA', { timeZone: SHOP.TIMEZONE }), kind: 'twin-check-fault', station: e.station, note: '⚠ The hub could not run its one-customer-per-name-and-phone check on a ' + e.type + ' from ' + e.station + ' (' + String((err && err.message) || err).slice(0, 160) + ') — customers are still saved, unchecked. Tell the owner.' }; }
      return tw ? { alert: tw } : null;
    }
    if (v || !readers || !MONEY_ON_ORDER[e.type]) return v;
    let al = null; try { al = voidedMoney(e, readers, staged); } catch (err) { al = guardFault(e, err); }
    return al ? { alert: al } : null;
  };
}
/* @permission @order @money @hub */
function repriceWhy(q, master, readers, staffFold) {
  const o = orderNow(readers, q.orderId), staff = staffFold, who = q.actor ? (staff.byId.get(q.actor) || null) : null;
  return setFixGuard(o, moneyOn(readers, q.orderId, []), who, staff, q.was, q.readyAt);
}

module.exports = { judgeFor: judgeFor, judge: judge, TRUSTED: TRUSTED, HUB_ONLY: HUB_ONLY, RULES: Object.keys(RULES), refundsIndex: refundsIndex, refundsFollow: refundsFollow, refundLookup: refundLookup,
  refundRule: refundRule, ownerOnly: ownerOnly, setFixGuard: setFixGuard, pickedGuard: pickedGuard, voidedMoney: voidedMoney, repriceWhy: repriceWhy, redoGuard: redoGuard, typedGuard: typedGuard,
  BOARD_WORDS: BOARD_WORDS, boardCtx: boardCtx };
