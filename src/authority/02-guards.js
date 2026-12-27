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
