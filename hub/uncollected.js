'use strict';
const SHOP = require('../core/shop');
const DAY = 86400000;
/* @rack @port — the old system's carry-overs' effective ready time */
const SPOT_READY_AT = SHOP.OLD_RACK_SINCE ? Date.parse(SHOP.OLD_RACK_SINCE + 'T05:00:00Z') : 0;
const SPOT_REASON = 'switched from spot';
const REMIND_PLEASE = 'Please pick up when you can.';
/* @sms @storage — the 90-day sentence, the shop's own */
function remind90(fee) { return !SHOP.UNCLAIMED || (!(fee > 0) && SHOP.UNCLAIMED.indexOf('{fee}') >= 0) ? REMIND_PLEASE : SHOP.UNCLAIMED.replace('{fee}', String(fee)) + ' Please pick up soon.'; }
const REMIND_90 = remind90(10);
const SAYS_DAYS = 'has been ready ';
const OLD_WORD = SHOP.OLD_RACK_SINCE ? SHOP.OLD_SYSTEM.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
const SPOT_REASON_RE = OLD_WORD ? new RegExp('\\b(?:from|to) ' + OLD_WORD + '\\b|\\b' + OLD_WORD + ' (?:system|invoice|#)', 'i') : /(?!)/;
const REMIND_GAP_MS = 3 * DAY;
/* @rack @price — is this one of the orders carried over from the old system? the counter's manual charge says so on the order itself, and it is a placeholder with no garments on it */
function isSpotCarryOver(o) {
  if (!o || (o.lines || []).length) return false;
  const adj = o.adjustments || [];
  for (let i = 0; i < adj.length; i++) { if (SPOT_REASON_RE.test(String((adj[i] && adj[i].reason) || ''))) return true; }
  return false;
}
/* @sms @rack — the customers told of their rack lately */
function toldLately(F, now) {
  const t = (F && F.texts) || {}, oid = Object.create(null), out = Object.create(null);
  (t.held || []).forEach(function (h) { if (h && h.kind === 'ready') (h.orderIds || []).forEach(function (id) { oid[id] = 1; }); });
  const told = t.told || {}; Object.keys(told).forEach(function (id) { if (told[id] && now - told[id] < REMIND_GAP_MS) oid[id] = 1; });
  (F && F.orders || []).forEach(function (o) { if (oid[o.id]) out[o.custId] = 1; });
  return out;
}
/* @rack */
function aged(orders) {
  return (orders || []).map(function (o) {
    if (!isSpotCarryOver(o)) return o;
    const at = o.readyAt || o.receivedAt || 0;
    if (at && at <= SPOT_READY_AT) return o;
    return Object.assign({}, o, { readyAt: SPOT_READY_AT });
  });
}
/* @sms @render — the words a reminder goes out with */
function wordsFor(body, fee) {
  const b = String(body || ''), i = b.indexOf(SAYS_DAYS);
  if (i < 0) return b;
  const days = parseInt(b.slice(i + SAYS_DAYS.length), 10);
  if (!(days >= 90)) return b;
  return b.indexOf(REMIND_PLEASE) >= 0 ? b.split(REMIND_PLEASE).join(remind90(fee == null ? 10 : fee)) : b;
}
/* @price @tax — the rate the order's own store charges */
function rateFor(book, store) { return require('../aggregates/pricebook').taxRateOf(book, store); }
/* @sms @rack @price @storage — ONE run's plan over the facts as they are */
function planFor(F, now) {
  const um = require('../core/uncollected'), pricing = require('../core/pricing');
  const book = F.book, orders = aged(F.orders);
  const spot = orders.filter(function (o) { return isSpotCarryOver(o) && (o.status === 'ready' || o.status === 'assembled') && !o.voided; }).length;
  const lately = toldLately(F, now), waiting = Object.keys(lately).length;
  const ladder = waiting ? orders.filter(function (o) { return !lately[o.custId]; }) : orders;
  let res = { facts: [], storage: [], texts: [] };
  um.kitFor({ pricebook: book, orders: ladder, customers: F.customers, money: F.money },
    { toast: function () {}, go: function () {}, done: function (r) { res = r; } }).runReminders();
  const byId = Object.create(null); orders.forEach(function (o) { byId[o.id] = o; });
  const repriced = [], problems = [];
  res.storage.forEach(function (s) {
    const o = byId[s.orderId]; if (!o) { problems.push('order ' + s.orderId + ' is not on the rack any more — its storage charge was not added'); return; }
    const rate = rateFor(book, o.store);
    if (rate == null) { problems.push('no sales tax for store ' + o.store + ' in the price book — ' + o.number + '\'s storage charge was not added'); return; }
    const d = pricing.draftFromOrder(o);
    s.adds.forEach(function (a) { d.orderUpcharges.push({ name: a.name, basis: 'percent', percent: a.percent, reason: 'Storage fee' }); });
    repriced.push({ orderId: o.id, number: o.number, adds: s.adds, payload: Object.assign({ orderId: o.id }, pricing.repriceKeep(o, d, rate).payload) });
  });
  const tk = require('../core/texts').kitFor(book, F.orders, F.customers, F.money);
  const counterCust = Object.create(null);
  (F.orders || []).forEach(function (o) { if (o.voided || (o.status !== 'ready' && o.status !== 'assembled')) return; if (!tk.orderIsRoute(tk.v1Order(o))) counterCust[o.custId] = 1; });
  const all = res.texts.map(function (t) { return { custId: t.custId, to: t.to, body: wordsFor(t.body, book && book.storagePct), orderIds: t.orderIds }; });
  const texts = all.filter(function (t) { return counterCust[t.custId]; });
  const onRoute = all.length - texts.length;
  const reached = Object.create(null); res.facts.forEach(function (f) { const o = byId[f.payload.orderId]; if (o && (f.payload.set.remindersSent || []).length) reached[o.custId] = 1; });
  const texted = Object.create(null); texts.forEach(function (t) { texted[t.custId] = 1; });
  const noNumber = Object.keys(reached).filter(function (id) { return !texted[id] && counterCust[id] && !tk.smsCanText(tk.custById[id]); }).length;
  const detail = texts.length + ' text(s) · ' + repriced.length + ' storage charge(s) · ' + res.facts.length + ' order(s) marked'
    + (noNumber ? ' · ' + noNumber + ' customer(s) with no number that takes a text' : '')
    + (onRoute ? ' · ' + onRoute + ' on the route (delivered, never asked to come in)' : '')
    + (spot ? ' · ' + spot + ' from the ' + SHOP.OLD_SYSTEM + ' rack, aged from ' + new Date(SPOT_READY_AT).toLocaleDateString('en-CA', { timeZone: SHOP.TIMEZONE }) : '')
    + (waiting ? ' · ' + waiting + ' customer(s) told of their rack in the last 3 days — reminded on a later run' : '');
  return { facts: res.facts, repriced: repriced, texts: texts, problems: problems, noNumber: noNumber, spot: spot, onRoute: onRoute, waiting: waiting,
    log: { type: 'Uncollected reminders', detail: detail } };
}
module.exports = { planFor: planFor, aged: aged, isSpotCarryOver: isSpotCarryOver, wordsFor: wordsFor, toldLately: toldLately,
  SPOT_READY_AT: SPOT_READY_AT, SPOT_REASON: SPOT_REASON, SPOT_REASON_RE: SPOT_REASON_RE, REMIND_GAP_MS: REMIND_GAP_MS, REMIND_PLEASE: REMIND_PLEASE, REMIND_90: REMIND_90, DAY: DAY };
