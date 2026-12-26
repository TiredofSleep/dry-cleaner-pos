'use strict';

/* @money @order — one order's money as the facts fold it */
function om(money, id) { return (money && money.orders && money.orders[id]) || { paid: 0, deposit: 0, credit: 0, drawn: 0, forgiven: 0 }; }
/* @money @order — what is still open on one order, in cents */
function orderOpen(o, money) { const x = om(money, o.id); return Math.max(0, (o.total || 0) - x.credit - x.forgiven - x.paid - rounded(x)); }
/* @money @order — what has gone toward one order, in cents */
function orderPaid(o, money) { const x = om(money, o.id); return x.credit + x.forgiven + x.paid + rounded(x); }
/* @money @order */
function rounded(x) { return ((x && x.roundDown) || 0) - ((x && x.roundUp) || 0); }
/* @money @order — paid in full, a deposit on it, or nothing yet */
function payState(o, money) {
  const x = om(money, o.id), open = orderOpen(o, money);
  if (open <= 0 && (x.paid > 0 || x.credit + x.forgiven > 0 || (x.roundDown || 0) > 0)) return 'paid';
  if (x.paid > 0) return 'deposit';
  return null;
}
/* @money @credit @customer — the purse less credit held on live orders */
function creditFree(custId, money, orders) {
  const purse = ((money && money.customers && money.customers[custId]) || { credit: 0 }).credit || 0;
  const live = Object.create(null); (orders || []).forEach(function (o) { if (o && o.custId === custId && !o.voided && o.status !== 'pickedup') live[o.id] = true; });
  let marked = 0;
  Object.keys((money && money.earmarks) || {}).forEach(function (oid) { const em = money.earmarks[oid]; if ((em.custId === custId || keeperOf(money, em.custId) === custId) && live[oid] && em.drawn === 0 && em.cents > 0) marked += em.cents; });
  return Math.max(0, purse - marked);
}
/* @money @customer — the customer a */
function keeperOf(money, id) { const al = (money && money.merged) || {}; let g = 0; while (id != null && al[id] && g++ < 50) id = al[id]; return id; }
/* @money @credit — earmarked credit with NO credit behind it */
function gapCharged(gap) { return gap > 2 ? gap : 0; }
/* @money @credit — the owner's hard rule */
function creditToOrders(custId, list, money, orders) {
  let free = creditFree(custId, money, orders); const facts = [];
  (list || []).forEach(function (o) {
    if (free <= 0 || !o || o.voided) return;
    const em = money && money.earmarks && money.earmarks[o.id]; if (em && em.drawn > 0) return;
    const use = Math.min(free, orderOpen(o, money)); if (use <= 0) return;
    facts.push({ type: 'credit.earmarked', key: custId, payload: { custId: custId, orderId: o.id, cents: use } }); free -= use;
  });
  return facts;
}
/* @money — the amount taken, to the cent and never more than is open */
function prepayAmount(typed, open) {
  const amt = Math.round((Number(typed) || 0) * 100) / 100;
  if (amt <= 0) return { refused: 'Enter an amount' };
  return { cents: Math.min(Math.round(amt * 100), open) };
}

/* @money @drawer */
function cashPrepay(typed, open) {
  const t = Math.max(0, Math.round(Number(typed) || 0)), o = Math.max(0, Math.round(Number(open) || 0)), law = moneyM.cashTake(o);
  if (o > 0 && (t >= o || (law.roundCents && t === law.payCents))) return { cents: o, full: true, payCents: law.payCents, roundCents: law.roundCents };
  const c = Math.min(t, o); return { cents: c, full: c >= o && o > 0, payCents: c, roundCents: 0 };
}

/* @money @split @fact */
function roundMoves(custId, from, to, cents) {
  const out = []; let left = Math.max(0, Math.round(Number(cents) || 0));
  while (left > 0) { const c = Math.min(2, left); out.push({ type: 'rounding.moved', key: custId, payload: { custId: custId, from: from, to: to, cents: c } }); left -= c; }
  return out;
}

/* @money @credit @split — money follows the clothes onto the bags */
function carryPlan(parent, kidsAll, money, final) {
  const facts = [], custId = parent.custId;
  const kids = (kidsAll || []).filter(function (ch) { return ch && !ch.voided; }).map(function (ch, i) { return { ch: ch, i: i }; })
    .sort(function (a, b) { return ((a.ch.bagOf ? 0 : 1) - (b.ch.bagOf ? 0 : 1)) || (a.i - b.i); }).map(function (x) { return x.ch; });
  if (!kids.length) return facts;
  const view = Object.create(null), get = function (id) { return view[id] || (view[id] = Object.assign({}, om(money, id))); };
  const open = function (ch) { const x = get(ch.id); return Math.max(0, (ch.total || 0) - x.credit - x.forgiven - x.paid - rounded(x)); };
  let credLeft = get(parent.id).credit;
  if (credLeft > 0) {
    kids.forEach(function (ch) {
      if (credLeft <= 0) return; const use = Math.min(credLeft, open(ch)); if (use <= 0) return;
      facts.push({ type: 'credit.earmarkMoved', key: custId, payload: { custId: custId, from: parent.id, to: ch.id, cents: use } });
      get(ch.id).credit += use; get(parent.id).credit -= use; credLeft -= use;
    });
    if (final && credLeft > 0) { facts.push({ type: 'credit.earmarkReleased', key: custId, payload: { custId: custId, orderId: parent.id, cents: credLeft, reason: 'no open bag was left to take it' } }); get(parent.id).credit -= credLeft; }
  }
  const pays = ((money && money.payments) || []).filter(function (p) { return p.prepay && !p.voided && (p.alloc[parent.id] || 0) > 0; });
  if (pays.length) {
    const caps = kids.map(open);
    const move = function (p, to, cents) { facts.push({ type: 'deposit.moved', key: custId, payload: { paymentId: p.id, from: parent.id, to: to.id, cents: cents } }); get(parent.id).paid -= cents; get(parent.id).deposit -= cents; get(to.id).paid += cents; get(to.id).deposit += cents; };
    pays.forEach(function (p) {
      let left = p.alloc[parent.id];
      for (let i = 0; i < kids.length && left > 0; i++) { const use = Math.min(left, caps[i]); if (use <= 0) continue; move(p, kids[i], use); caps[i] -= use; left -= use; }
      if (left > 0 && final) move(p, kids[kids.length - 1], left);
    });
  }
  let rdLeft = get(parent.id).roundHeld || 0;
  for (let i = 0; i < kids.length && rdLeft > 0; i++) { const use = Math.min(rdLeft, open(kids[i])); if (use <= 0) continue;
    roundMoves(custId, parent.id, kids[i].id, use).forEach(function (x) { facts.push(x); });
    const f = get(parent.id), t = get(kids[i].id); f.roundHeld -= use; f.roundDown = (f.roundDown || 0) - use; t.roundHeld = (t.roundHeld || 0) + use; t.roundDown = (t.roundDown || 0) + use; rdLeft -= use; }
  return facts;
}

/* @money @credit @split @fact */
function splitCarry(o, keepTotal, kidId, kidTotal, money) {
  const x = om(money, o.id), custId = o.custId, facts = [];
  let over = (x.credit + x.forgiven + x.paid + rounded(x)) - Math.max(0, Math.round(Number(keepTotal) || 0)), room = Math.max(0, Math.round(Number(kidTotal) || 0));
  if (over <= 0) return { facts: facts, left: 0 };
  const take = function (c) { const t = Math.max(0, Math.min(c, over, room)); over -= t; room -= t; return t; };
  const pays = ((money && money.payments) || []).filter(function (p) { return p && p.prepay && !p.voided && ((p.alloc || {})[o.id] || 0) > 0; });
  for (let i = pays.length - 1; i >= 0 && over > 0 && room > 0; i--) { const t = take(pays[i].alloc[o.id]); if (t > 0) facts.push({ type: 'deposit.moved', key: custId, payload: { paymentId: pays[i].id, from: o.id, to: kidId, cents: t } }); }
  const held = take(x.roundHeld || 0); if (held > 0) roundMoves(custId, o.id, kidId, held).forEach(function (f) { facts.push(f); });
  const em = money && money.earmarks && money.earmarks[o.id], cr = take(em ? Math.max(0, em.cents - em.drawn) : 0);
  if (cr > 0) facts.push({ type: 'credit.earmarkMoved', key: custId, payload: { custId: custId, from: o.id, to: kidId, cents: cr } });
  return { facts: facts, left: Math.max(0, over) };
}

/* @money @ar @account — an order handed over on account goes on the paying account's book */
function accountCharge(custId, payer, owed, usable, o, what) {
  if (!payer || payer === custId) return [{ type: 'charge.posted', key: custId, payload: { custId: custId, cents: owed, orderId: o.id, what: what, onAccount: true } }];
  const own = Math.min(owed, usable), out = [];
  if (own > 0) out.push({ type: 'charge.posted', key: custId, payload: { custId: custId, cents: own, orderId: o.id, what: o.number } });
  if (owed - own > 0) out.push({ type: 'charge.posted', key: payer, payload: { custId: payer, cents: owed - own, orderId: o.id, what: what, onAccount: true } });
  return out;
}
/* @pickup @money @credit — one order's hand-over */
function pickupPlan(o, money, orders, how, opts) {
  const facts = [], custId = o.custId;
  const earmark = creditToOrders(custId, [o], money, orders); earmark.forEach(function (f) { facts.push(f); });
  const x = om(money, o.id), newCredit = earmark.reduce(function (s, f) { return s + f.payload.cents; }, 0);
  const em = money && money.earmarks && money.earmarks[o.id], undrawn = (em ? em.cents - em.drawn : 0) + newCredit;
  const purse = ((money && money.customers && money.customers[custId]) || { credit: 0 }).credit || 0;
  const usable = Math.min(undrawn, purse), gap = undrawn - usable;
  const lost = gapCharged(gap);
  const open = Math.max(0, (o.total || 0) - (x.credit + newCredit) - x.forgiven - x.paid - rounded(x)) + lost;
  const owed = Math.max(0, (o.total || 0) - x.paid - x.forgiven + (x.roundUp || 0) - (x.roundHeld || 0) - (gap - lost));
  if (owed > 0) { if (how === 'account') accountCharge(custId, opts && opts.payer, owed, usable, o, 'Posted to account at pickup').forEach(function (f) { facts.push(f); }); else facts.push({ type: 'charge.posted', key: custId, payload: { custId: custId, cents: owed, orderId: o.id, what: o.number } }); }
  if (usable > 0) facts.push({ type: 'credit.used', key: custId, payload: { custId: custId, cents: usable, orderId: o.id } });
  if (open > 0 && how !== 'account') facts.push({ type: 'payment.taken', key: custId, payload: { custId: custId, cents: open, method: how, orderId: o.id } });
  facts.push({ type: 'order.pickedup', key: o.id, payload: { orderId: o.id } });
  return { facts: facts, open: open, credit: usable, prepaid: x.paid };
}
/* @pickup @money @credit — the counter's hand-over of several orders, ONE payment */
function pickupPlanMany(list, money, orders, how, prepayIds, opts) {
  const pre = prepayIds || {}, live = (list || []).filter(function (o) { return o && !o.voided; });
  if (!live.length) return { refused: 'Nothing ready to pick up' };
  if (how === 'account' && live.some(function (o) { return pre[o.id]; })) return { refused: 'A prepay is paid today — cash, check or card. Untick it to post the rest to the account.' };
  const custId = live[0].custId, facts = [], per = [];
  const earmark = creditToOrders(custId, live, money, orders); earmark.forEach(function (f) { facts.push(f); });
  const newBy = Object.create(null); earmark.forEach(function (f) { newBy[f.payload.orderId] = (newBy[f.payload.orderId] || 0) + f.payload.cents; });
  let purse = ((money && money.customers && money.customers[custId]) || { credit: 0 }).credit || 0, open = 0, drawn = 0;
  live.forEach(function (o) {
    const x = om(money, o.id), newCredit = newBy[o.id] || 0;
    const due = Math.max(0, (o.total || 0) - (x.credit + newCredit) - x.forgiven - x.paid - rounded(x));
    if (pre[o.id]) {
      if (due > 0) facts.push({ type: 'payment.taken', key: custId, payload: { custId: custId, cents: due, method: how, orderId: o.id, prepay: true, full: true } });
      per.push({ orderId: o.id, open: due, prepay: true }); open += due; return;
    }
    const em = money && money.earmarks && money.earmarks[o.id], undrawn = (em ? em.cents - em.drawn : 0) + newCredit;
    const usable = Math.max(0, Math.min(undrawn, purse)), gap = undrawn - usable; purse -= usable; drawn += usable;
    const lost = gapCharged(gap), take = due + lost;
    const owed = Math.max(0, (o.total || 0) - x.paid - x.forgiven + (x.roundUp || 0) - (x.roundHeld || 0) - (gap - lost));
    if (owed > 0) { if (how === 'account') accountCharge(custId, opts && opts.payer, owed, usable, o, opts && opts.note ? String(opts.note).slice(0, 200) : 'Posted to account at pickup').forEach(function (f) { facts.push(f); }); else facts.push({ type: 'charge.posted', key: custId, payload: { custId: custId, cents: owed, orderId: o.id, what: o.number } }); }
    if (usable > 0) facts.push({ type: 'credit.used', key: custId, payload: { custId: custId, cents: usable, orderId: o.id } });
    if (take > 0 && how !== 'account') facts.push({ type: 'payment.taken', key: custId, payload: { custId: custId, cents: take, method: how, orderId: o.id } });
    facts.push({ type: 'order.pickedup', key: o.id, payload: { orderId: o.id } });
    per.push({ orderId: o.id, open: take, prepay: false }); open += take;
  });
  return { facts: facts, open: open, credit: drawn, per: per };
}

/* @money @card — the shop's card fee in cents on an amount */
function cardFeeCents(cardFee, cents) { const f = cardFee; if (!f || !f.enabled) return 0; const pct = Math.min(3, Math.max(0, Number(f.pct) || 0)); return Math.round(((Number(cents) || 0) / 100) * pct); }
const LINKABLE = { received: 1, detailed: 1, inprocess: 1, assembled: 1, ready: 1 };
/* @money @card @pickup @credit — the card link's plan */
function linkPlan(custId, list, money, orders, cardFee) {
  const live = [];
  for (let i = 0; i < (list || []).length; i++) {
    const o = list[i], n = o ? ' ' + String(o.number || o.id) : '';
    if (!o) return { refused: 'an order on the link is not on the books' };
    if (o.custId !== custId) return { refused: 'order' + n + ' is not this customer\'s' };
    if (o.voided) return { refused: 'order' + n + ' was voided' };
    if (o.status === 'pickedup') return { refused: 'order' + n + ' was already picked up' };
    if (o.unpaid) return { refused: 'order' + n + ' was released unpaid' };
    if (!LINKABLE[o.status]) return { refused: 'order' + n + ' cannot be prepaid now (' + String(o.status) + ')' };
    const ask = ownerAsked(o); if (ask) return { refused: 'order' + n + ' has ' + ask + ' waiting on the owner' };
    if (orderOpen(o, money) <= 0) return { refused: 'order' + n + ' is already paid' };
    if (live.some(function (x) { return x.id === o.id; })) return { refused: 'order' + n + ' is on the link twice' };
    live.push(o);
  }
  if (!live.length) return { refused: 'Pick at least one order' };
  const pre = Object.create(null); live.forEach(function (o) { pre[o.id] = true; });
  const plan = pickupPlanMany(live, money, orders, 'card', pre);
  if (plan.refused) return plan;
  const fee = cardFeeCents(cardFee, plan.open), dueOf = Object.create(null), credOf = Object.create(null); plan.per.forEach(function (x) { dueOf[x.orderId] = x.open; });
  plan.facts.forEach(function (f) { if (f.type === 'credit.earmarked') credOf[f.payload.orderId] = (credOf[f.payload.orderId] || 0) + f.payload.cents; });
  return { facts: plan.facts, per: plan.per, open: plan.open, fee: fee, total: plan.open + fee,
    snap: live.map(function (o) { return { id: o.id, number: String(o.number || ''), total: o.total || 0, open: dueOf[o.id] || 0, credit: credOf[o.id] || 0, kids: o.kidsAtLink != null ? o.kidsAtLink : (o.childOrders || []).length }; }) };
}
/* @route @money @drawer */
function cashAtDoor(list, money, orders) { const by = Object.create(null), ids = []; let owe = 0, pay = 0;
  (list || []).forEach(function (o) { if (!o) return; if (!by[o.custId]) { by[o.custId] = []; ids.push(o.custId); } by[o.custId].push(o); });
  ids.forEach(function (cid) { const pl = pickupPlanMany(by[cid], money, orders, 'cash', {}); if (pl.refused || !(pl.open > 0)) return; owe += pl.open; pay += moneyM.cashRoundSale(pl.open, pl.facts).payCents; });
  return { owe: owe, pay: pay }; }
/* @order @money — what the owner is still to decide on an order, in words */
function ownerAsked(o) {
  if (o.voidReq && o.voidReq.status === 'pending') return 'a void request';
  if (o.refundReq && (o.refundReq.status === 'pending' || o.refundReq.status === 'approved' || o.refundReq.status === 'completed')) return 'a refund (' + o.refundReq.status + ')';
  if (o.discountReq && o.discountReq.status === 'pending') return 'a discount request';
  if (o.redoReq && o.redoReq.status === 'pending') return 'a Redo request';
  return '';
}
/* @money @card @split — an order and every order carved off it since the link */
function linkFamily(o, byId, from) {
  const out = [o], seen = Object.create(null); seen[o.id] = true;
  const walk = function (x, skip) { (x.childOrders || []).slice(skip || 0).forEach(function (id) { const ch = byId[id]; if (!ch || seen[id]) return; seen[id] = true; out.push(ch); walk(ch, 0); }); };
  walk(o, from || 0); return out;
}
/* @money @card @split @credit — the card link's plan worked out NOW on the orders it named as the link made them */
function linkNow(custId, snap, money, orders, cardFee) {
  const byId = Object.create(null); (orders || []).forEach(function (o) { if (o) byId[o.id] = o; });
  const vOm = Object.create(null), bags = [], family = [];
  const list = (snap || []).map(function (s) {
    const o = byId[s && s.id]; if (!o) { bags.push(0); family.push([]); return null; }
    const fam = linkFamily(o, byId, s.kids || 0); bags.push(fam.length - 1); family.push(fam.map(function (x) { return x.id; }));
    if (fam.length === 1) return o;
    const v = Object.assign({}, o, { total: 0, kidsAtLink: s.kids || 0 }), sum = { paid: 0, deposit: 0, credit: 0, drawn: 0, forgiven: 0, roundUp: 0, roundDown: 0, roundHeld: 0 };
    fam.forEach(function (x) { v.total += x.total || 0; const m = om(money, x.id); Object.keys(sum).forEach(function (k) { sum[k] += m[k] || 0; }); });
    const any = function (f) { return fam.filter(f)[0] || null; }, gone = any(function (x) { return x.status === 'pickedup'; }), unp = any(function (x) { return !!x.unpaid; }), dead = any(function (x) { return !!x.voided; }), ask = any(function (x) { return !!ownerAsked(x); });
    v.voided = !!dead; v.unpaid = unp ? unp.unpaid : null; v.status = gone ? 'pickedup' : (o.status === 'split' ? 'assembled' : o.status);
    if (ask) { v.voidReq = ask.voidReq; v.refundReq = ask.refundReq; v.discountReq = ask.discountReq; v.redoReq = ask.redoReq; }
    vOm[o.id] = sum; return v;
  });
  const vm = Object.assign({}, money || {}); vm.orders = Object.assign(Object.create(null), (money && money.orders) || {}, vOm);
  return { plan: linkPlan(custId, list, vm, orders, cardFee), bags: bags, family: family };
}
const moneyM = require('../aggregates/money'), registryM = require('./registry');
/* @money @order @ar */
function attachPlan(custId, paymentId, rows, money, orders, opts) {
  const o0 = opts || {}, list = Array.isArray(rows) ? rows : [], byId = Object.create(null), kept = keeperOf(money, custId), $ = function (c) { return '$' + (c / 100).toFixed(2); };
  (orders || []).forEach(function (o) { if (o) byId[o.id] = o; });
  if (!list.length) return { refused: 'Name the orders the payment paid' };
  for (let i = 0; i < list.length; i++) {
    const r = list[i], o = r ? byId[r.orderId] : null, n = o ? String(o.number || o.id) : String((r && r.orderId) || '');
    if (!r || typeof r.orderId !== 'string' || !Number.isInteger(r.cents) || r.cents <= 0) return { refused: 'Each order needs its part in whole cents' };
    if (!o) return { refused: 'Order ' + n + ' is not on file' };
    if (o.voided) return { refused: 'Order ' + n + ' was voided' };
    if (keeperOf(money, o.custId) !== kept) return { refused: 'Order ' + n + ' is not this customer\'s' };
    const open = orderOpen(o, money); if (r.cents > open) return { refused: 'Only ' + $(open) + ' is open on order ' + n + ' (its total less what was paid toward it and the store credit on it), less than ' + $(r.cents) };
  }
  const payload = { paymentId: String(paymentId || ''), custId: kept, rows: list.map(function (r) { return { orderId: r.orderId, cents: r.cents }; }), reason: String(o0.reason || '').trim().slice(0, 200) };
  if (o0.by) payload.by = String(o0.by).slice(0, 60);
  const bad = registryM.typeDef('payment.attached').validate(payload); if (bad) return { refused: bad };
  const pay = ((money && money.payments) || []).filter(function (x) { return x && x.id === payload.paymentId; })[0] || null;
  const why = moneyM.attachWhy(payload, pay, (money && money.charges) || [], (money && money.adjustments) || [], (money && money.orders) || {}, function (id) { return keeperOf(money, id); });
  if (why) return { refused: why.charAt(0).toUpperCase() + why.slice(1).replace(/order ([^\s,()]+)/g, function (m, id) { return byId[id] ? 'order ' + String(byId[id].number || id) : m; }) };
  if (pay && /^v1ledger:/.test(String(pay.src || ''))) {
    if (!(o0.till && Array.isArray(o0.till.rows))) return { refused: 'Payment ' + pay.id + ' came over from the old system — it is set against orders only with the old system\'s payment rows at hand, to check it was not reversed there' };
    const tr = moneyM.ledgerTillRows((money && money.payments) || [], o0.till.rows)[pay.id];
    if (!tr) return { refused: 'Payment ' + pay.id + ' came over from the old system, and its payment row there cannot be told apart — whether it was reversed there cannot be checked' };
    const rev = 'reversal of payment ' + tr.rowId, chs = (money && money.charges) || [];
    if (chs.some(function (c) { return c && !c.voided && /^v1ledger:/.test(String(c.src || '')) && keeperOf(money, c.custId) === kept && String(c.note || '').trim() === rev; })) return { refused: 'Payment ' + pay.id + ' was reversed in the old system (its ledger has a "' + rev + '" charge) — it paid nothing to set against an order' };
  }
  return { facts: [{ type: 'payment.attached', key: kept, payload: payload }] };
}

module.exports = { cashAtDoor: cashAtDoor  , cashPrepay: cashPrepay  , roundMoves: roundMoves  , splitCarry: splitCarry  ,keeperOf: keeperOf, gapCharged: gapCharged, attachPlan: attachPlan, orderOpen: orderOpen, orderPaid: orderPaid, payState: payState, creditFree: creditFree, creditToOrders: creditToOrders, prepayAmount: prepayAmount, carryPlan: carryPlan, pickupPlan: pickupPlan, pickupPlanMany: pickupPlanMany, orderMoney: om, cardFeeCents: cardFeeCents, linkPlan: linkPlan, linkFamily: linkFamily, linkNow: linkNow, ownerAsked: ownerAsked };
