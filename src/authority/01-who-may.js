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
