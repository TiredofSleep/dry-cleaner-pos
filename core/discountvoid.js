'use strict';
const pricing = require('./pricing');

/* @price @input */
function discountAmount(typed) { return Math.abs(Math.round((Number(typed) || 0) * 100) / 100); }
/* @price @permission */
function discountCheck(draft, raw, isPct, money) {
  money = money || function (n) { return '$' + (Number(n) || 0).toFixed(2); };
  if (!(raw > 0)) return 'Enter an amount greater than 0';
  if (isPct && raw > 100) return 'A percentage can\'t be more than 100%';
  const pr = pricing.priceOrder(Object.assign({}, draft, { comp: false }), 0);
  const dollarEquiv = isPct ? Math.round(pr.sub * (raw / 100) * 100) / 100 : raw;
  if (dollarEquiv > (pr.sub + pr.up) + 0.005) return 'That discount (' + money(dollarEquiv) + ') is more than the order (' + money(pr.sub + pr.up) + ') — reduce it';
  return null;
}
/* @price @detail */
function applyDiscount(draft, raw, isPct, reason, book) {
  const u = (((book && book.upcharges) || []).filter(function (x) { return x.basis === 'manual' || x.name === 'Manual order charge'; })[0]) || { basis: 'manual' };
  const basis = isPct ? 'percent' : (u.basis || 'manual');
  const d = basis === 'percent' ? { name: 'Discount', basis: 'percent', percent: -Math.abs(Number(raw) || 0) } : { name: 'Discount', basis: basis === 'manual' ? 'manual' : 'flat', cents: -Math.round(Math.abs(Number(raw) || 0) * 100) };
  if (u.upId) d.upId = u.upId;
  d.reason = String(reason || 'Discount').slice(0, 200);
  return Object.assign({}, draft, { orderUpcharges: ((draft && draft.orderUpcharges) || []).map(function (x) { return Object.assign({}, x); }).concat([d]) });
}
/* @price @render — a discount in words for the owner's queue */
function discountLabel(r, money) { return r.isPct ? (r.amt + '% off') : (money(r.amt) + ' off'); }

/* @order @permission @refund */
function voidCheck(o, paidCents) {
  if (!o) return 'No such order';
  if (o.status === 'pickedup') return 'Already picked up — can\'t void (use a discount/refund)';
  if (o.voided) return 'Already voided';
  if (paidCents > 0) return 'Refund the money first';
  return null;
}

/* @owner @price — the owner's queue */
function pendingDiscounts(orders) { return (orders || []).filter(function (o) { return o && o.discountReq && o.discountReq.status === 'pending' && !o.voided; }); }
/* @owner @order */
function pendingRedos(orders) { return (orders || []).filter(function (o) { return o && o.redoReq && o.redoReq.status === 'pending' && !o.voided; }); }
/* @owner @order — the owner's queue */
function pendingVoids(orders) { return (orders || []).filter(function (o) { return o && o.voidReq && o.voidReq.status === 'pending'; }); }

module.exports = {
  discountAmount: discountAmount, discountCheck: discountCheck, applyDiscount: applyDiscount, discountLabel: discountLabel,
  voidCheck: voidCheck, pendingDiscounts: pendingDiscounts, pendingVoids: pendingVoids, pendingRedos: pendingRedos
};
