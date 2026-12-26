'use strict';
const crypto = require('crypto');
const route = require('../core/route'), OBS = require('./obswatch'), localDay = require('./digest').localDay;
const START_MINS = 2 * 60;
const NO_VIEWS = 'the hub has no shared views — the books check never folds the whole record itself';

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
/* @money @ar @watchdog — the customers whose A/R book does not add up to their balance */
function booksApart(money, customers) { return apartAll(money, customers).apart; }
/* @money @ar @watchdog @error — the alert's words */
function booksNote(apart) {
  const n = apart.length, cents = apart.reduce(function (s, x) { return s + Math.abs(x.delta); }, 0);
  const tag = crypto.createHash('sha256').update(apart.map(function (x) { return x.custId + ':' + x.delta; }).join('\n')).digest('hex').slice(0, 4);
  return n + (n === 1 ? ' customer\'s A/R book does' : ' customers\' A/R books do') + ' not add up to what they owe — $' + (cents / 100).toFixed(2) + ' apart in all (set ' + tag + '). ' +
    'Statements, the aging, A/R Collect, pay links and the monthly card charge read the book, so they may bill the wrong amount until it is put right. ' +
    'Nothing was changed. Tell Claude — the desk finds which ones on a copy of the shop\'s records (the nightly books check).';
}
/* @hub @money @ar @watchdog @switch — the books check as the hub's own job */
function booksFor(o) {
  const nowFn = o.now || Date.now;
  const mailOk = function () { return !!(o.mail && o.mail.on && o.mail.configured && o.mail.configured()); };
  /* @money @ar @watchdog — one look now */
  function look(now) {
    const t0 = Date.now(), cv = o.view('customers'), r = apartAll(o.view('money'), cv && cv.customers);
    const out = { ran: true, apart: r.apart.length, walkins: r.walkins, told: false, ms: Date.now() - t0 };
    if (r.apart.length && typeof o.tell === 'function') out.told = !!o.tell({ key: 'books-off:' + OBS.dayOf(now), kind: 'books-off', note: booksNote(r.apart) });
    return out;
  }
  /* @hub @money @switch — from 2:00 AM once a day */
  async function check() {
    if (!o.on) return { ran: false, why: 'the automatic work is switched off on the hub (the owner turns it back on)' };
    if (!mailOk()) return { ran: false, why: 'e-mail is switched off on the hub (the owner turns it back on)' };
    if (typeof o.view !== 'function') return { ran: false, why: NO_VIEWS };
    const now = nowFn(), t = new Date(now), day = localDay(t), mins = t.getHours() * 60 + t.getMinutes();
    if (mins < START_MINS) return { ran: false, why: 'before 2 AM' };
    if (o.claims.get('books') === day) return { ran: false, why: 'already ran today' };
    o.claims.set('books', day);
    return look(now);
  }
  return { check: check };
}
module.exports = { booksFor: booksFor, booksApart: booksApart, booksNote: booksNote };
