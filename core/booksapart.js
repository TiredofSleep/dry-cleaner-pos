'use strict';
const route = require('./route');
/* @money @ar */
function onAccount(c, byId) { if (!c) return false; if (c.isAccount) return true; const p = c.billTo ? byId.get(c.billTo) : null; return !!(p && p.id !== c.id && p.isAccount); }
/* @money @ar @watchdog — every customer whose balance and A/R book differ, in cents */
function apartAll(money, customers) {
  const book = Object.create(null), byId = new Map(); (customers || []).forEach(function (c) { if (c && c.id != null) byId.set(c.id, c); });
  route.v1Ledger(money).forEach(function (r) { const c = Math.round(r.amount * 100); book[r.customerId] = (book[r.customerId] || 0) + (r.type === 'charge' ? c : -c); });
  const bal = (money && money.customers) || {}, ids = new Set(Object.keys(bal).concat(Object.keys(book))), apart = []; let walkins = 0;
  ids.forEach(function (id) { const b = (bal[id] && bal[id].balance) || 0, k = book[id] || 0, delta = b - k; if (!delta) return;
    if (onAccount(byId.get(id), byId) || id in book) apart.push({ custId: id, balance: b, book: k, delta: delta }); else walkins++; });
  apart.sort(function (x, y) { return x.custId < y.custId ? -1 : x.custId > y.custId ? 1 : 0; });
  return { apart: apart, walkins: walkins };
}
module.exports = { onAccount: onAccount, apartAll: apartAll };
