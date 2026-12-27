'use strict';
const ev = require('../core/event'), registry = require('../core/registry');

const WINDOW = 1024, WINDOW_SLACK = 256, PAGE = 1000, BOOT_PAGE = 2000;

/* @hub @fact — freeze a fact and everything inside it */
function deepFreeze(o) { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.keys(o).forEach(function (k) { deepFreeze(o[k]); }); } return o; }
/* @hub @fact — the first place in a list */
function placeAfter(list, p) { let lo = 0, hi = list.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid].pos <= p) lo = mid + 1; else hi = mid; } return lo; }

/* @hub @fact @proof — the store's reads over a plain list in position order */
function listReads() {
  let list = []; const ids = new Map(), aggs = new Map();
  /* @hub @fact — a list's facts after p */
  const cut = function (l, p, q, n) { const i = placeAfter(l, Number(p) || 0), end = q == null ? l.length : placeAfter(l, q); return l.slice(i, Math.min(end, i + n)); };
  /* @hub @fact — one fact filed */
  const file = function (e) { ids.set(e.id, e); let l = aggs.get(e.aggregate); if (!l) aggs.set(e.aggregate, (l = [])); l.push(e); };
  return {
    inMemory: true, count: function () { return list.length; }, maxPos: function () { return list.length ? list[list.length - 1].pos : 0; }    ,
    pageAfter: function (p, n) { return cut(list, p, null, n); }, range: function (p, q, n) { return cut(list, p, q, n); },
    byId: function (id) { return ids.get(id) || null; }, hashById: function (id) { const e = ids.get(id); return e ? { pos: e.pos, hash: e.hash } : null; },
    idAt: function (p) { const e = list[placeAfter(list, p - 1)]; return e && e.pos === p ? e.id : null; },
    hashes: function (p, q, n) { return cut(list, p, q, n).map(function (e) { return { pos: e.pos, id: e.id, hash: e.hash }; }); },
    aggAfter: function (agg, p, n) { return cut(aggs.get(agg) || [], p, null, n); },
    aggKeys: function (agg, p, q, n) { return cut(aggs.get(agg) || [], p, q, n); },
    bodiesAt: function (ps) { return ps.map(function (p) { return list[placeAfter(list, p - 1)]; }).filter(Boolean); },
    typesAfter: function (types, p, n) { const out = []; for (let i = placeAfter(list, p); i < list.length && out.length < n; i++) if (types.indexOf(list[i].type) >= 0) out.push(list[i]); return out; },
    naming: function (type, dotted, v) { return list.filter(function (e) { return e.type === type && registry.atPath(e.payload, dotted) === v; }); },
    heldIn: function (type, dotted, v) { return registry.heldIn(list, type, dotted, v); },
    withMore: function (more) { return more.length ? list.concat(more) : list; },
    put: function (facts) { facts.forEach(function (e) { list.push(e); file(e); }); },
    restamp: function (epoch) { list = list.map(function (e) { return Object.freeze(Object.assign({}, e, { epoch: epoch })); }); ids.clear(); aggs.clear(); list.forEach(file); return list.length; }
  };
}

/* @hub @fact @storage — the hub's facts */
function factLog(reads, o) {
  const mem = !!reads.inMemory, epochNow = o.epoch;
  let win = [], winFrom = 0, head = 0, count = 0, gen = 0, whole = 0;
  const aggPos = new Map(), sent = new Map(), altered = new Map();
  /* @hub @fact @storage — a row read from the file as the hub's own fact */
  function own(e) {
    if (mem) return e;
    if (e.damaged || !ev.verify(e)) { if (!altered.has(e.pos)) { altered.set(e.pos, e.station || null); if (typeof o.altered === 'function') o.altered(e.pos); } return null; }
    e.epoch = epochNow(); return deepFreeze(e);
  }
  /* @hub @fact — a page of rows as facts */
  function owned(rows) { if (mem) return rows; const out = []; for (let i = 0; i < rows.length; i++) { const e = own(rows[i]); if (e) out.push(e); } return out; }
  /* @hub @fact — the facts after p that are still in memory */
  function fresh(p) { return !mem && p >= winFrom ? win.slice(placeAfter(win, p)) : null; }
  /* @hub @fact — one admitted fact counted */
  function tally(e) { if (!(aggPos.get(e.aggregate) >= e.pos)) aggPos.set(e.aggregate, e.pos); sent.set(e.station, (sent.get(e.station) || 0) + 1); count++; if (e.pos > head) head = e.pos; }
  /* @hub @fact — a fact kept in memory as one of the newest */
  function remember(e) { if (mem) return; win.push(e); if (win.length > WINDOW + WINDOW_SLACK) { const gone = win.splice(0, win.length - WINDOW); winFrom = gone[gone.length - 1].pos; } }
  /* @hub @storage @startup — the store read once from its first row at a start */
  function boot(each) {
    let p = 0, bad = [];
    for (;;) {
      const rows = reads.pageAfter(p, BOOT_PAGE); if (!rows.length) break;
      for (let i = 0; i < rows.length; i++) { const e = rows[i]; if (!e || e.damaged || !ev.verify(e)) { bad.push(e.pos); continue; } e.epoch = epochNow(); deepFreeze(e); tally(e); remember(e); if (each) each(e); }
      p = rows[rows.length - 1].pos; if (rows.length < BOOT_PAGE) break;
    }
    if (bad.length) reads.markPending(bad);
    return bad.length;
  }
  /* @hub @fact — facts the store has taken join the record */
  function admit(facts) { facts.forEach(function (e) { deepFreeze(e); tally(e); remember(e); }); if (mem) reads.put(facts); }
  /* @hub @fact @sync — the facts after position p, in order, at most n */
  function after(p, n) { const f = fresh(p); if (f) return n != null && f.length > n ? f.slice(0, n) : f; return owned(reads.pageAfter(p, n == null ? PAGE : n)); }
  /* @hub @fact — every fact after p up to and including q, handed one at a time to fn, read a page at a time */
  function each(p, q, fn) {
    const upTo = q == null ? head : q; let at = p;
    while (at < upTo) { const f = fresh(at), rows = f || reads.range(at, upTo, PAGE); if (!rows.length) return; for (let i = 0; i < rows.length; i++) { if (rows[i].pos > upTo) return; const e = f ? rows[i] : own(rows[i]); if (e) fn(e, e.pos); } at = rows[rows.length - 1].pos; if (f) return; }
  }
  /* @hub @fact — the facts after p of these aggregates or of these types, in position order, each handed to fn with its position */
  function eachOf(aggs, types, p, fn) {
    const f = fresh(p); if (f) { f.forEach(function (e) { if (aggs.indexOf(e.aggregate) >= 0 || types.indexOf(e.type) >= 0) fn(e, e.pos); }); return; }
    const got = []; aggs.forEach(function (a) { ofAgg(a, p).forEach(function (e) { got.push(e); }); });
    if (types.length) ofTypes(types, p).forEach(function (e) { if (aggs.indexOf(e.aggregate) < 0) got.push(e); });
    got.sort(function (a, b) { return a.pos - b.pos; }).forEach(function (e) { fn(e, e.pos); });
  }
  /* @hub @fact — the newest facts first, at most max of them, until fn answers true */
  function back(fn, max) {
    let left = max == null ? Infinity : max, below = head + 1;
    if (!mem) for (let i = win.length - 1; i >= 0 && left > 0; i--, left--) { below = win[i].pos; if (fn(win[i])) return true; }
    while (left > 0 && below > 1) {
      const from = Math.max(0, below - 1 - 500), rows = owned(reads.range(from, below - 1, 500));
      for (let i = rows.length - 1; i >= 0 && left > 0; i--, left--) if (fn(rows[i])) return true;
      below = from + 1; if (from === 0) return false;
    }
    return false;
  }
  /* @hub @fact — one fact by its id, or null */
  function byId(id) { if (typeof id !== 'string') return null; if (!mem) for (let i = win.length - 1, n = 0; i >= 0 && n < 64; i--, n++) if (win[i].id === id) return win[i]; const e = reads.byId(id); return e ? own(e) : null; }
  /* @hub @fact @fold — one aggregate's facts after p, in position order */
  function ofAgg(agg, p) {
    const f = fresh(p); if (f) return f.filter(function (e) { return e.aggregate === agg; });
    const out = []; let at = p;
    for (;;) { const rows = reads.aggAfter(agg, at, PAGE); owned(rows).forEach(function (e) { out.push(e); }); if (rows.length < PAGE) return out; at = rows[rows.length - 1].pos; }
  }
  /* @hub @fact @fold — one aggregate's facts up to q as what puts them in order */
  function keysOf(agg, q) { const out = []; let at = 0; for (;;) { const rows = reads.aggKeys(agg, at, q, PAGE * 5); for (let i = 0; i < rows.length; i++) out.push(rows[i]); if (rows.length < PAGE * 5) return out; at = rows[rows.length - 1].pos; } }
  /* @hub @fact @fold — the facts at these positions, in the order asked for */
  function atPositions(ps) { const by = new Map(); owned(reads.bodiesAt(ps)).forEach(function (e) { by.set(e.pos, e); }); return ps.map(function (p) { return by.get(p); }).filter(Boolean); }
  /* @hub @fact — the facts of these types after p, in position order */
  function ofTypes(types, p) {
    const f = fresh(p); if (f) return f.filter(function (e) { return types.indexOf(e.type) >= 0; });
    const out = []; let at = p;
    for (;;) { const rows = reads.typesAfter(types, at, PAGE); owned(rows).forEach(function (e) { out.push(e); }); if (rows.length < PAGE) return out; at = rows[rows.length - 1].pos; }
  }
  /* @hub @audit @backup — {pos, id, hash} of the facts after p up to q, at most n */
  function hashes(p, q, n) { return reads.hashes(p, q, n == null ? PAGE : n); }
  /* @hub @fact @proof @backup — EVERY fact at once, as the hub used to hold them */
  function all() { whole++; const out = []; each(0, head, function (e) { out.push(e); }); return out; }
  /* @hub @sync — the hub's new identity on the facts it holds in memory */
  function restamp(epoch) { if (mem) return reads.restamp(epoch); win = win.map(function (e) { return Object.freeze(Object.assign({}, e, { epoch: epoch })); }); return 0; }
  /* @hub @storage @error — the rows noted as altered leave the record */
  function takeOut() {
    const n = altered.size; if (!n) return 0;
    const top = reads.maxPos(altered);
    reads.markPending(Array.from(altered.keys()));
    altered.forEach(function (station, pos) { count--; if (station && sent.get(station)) sent.set(station, sent.get(station) - 1); });
    win = win.filter(function (e) { return !altered.has(e.pos); }); altered.clear(); head = top; aggPos.forEach(function (p, a) { if (p > top) aggPos.set(a, top); }); gen++;
    return n;
  }
  return { inMemory: mem, boot: boot, admit: admit, head: function () { return head; }, count: function () { return count; }, gen: function () { return gen; }, aggHead: function (a) { return aggPos.get(a) || 0; }, sent: function () { return sent; },
    after: after, each: each, eachOf: eachOf, back: back, byId: byId, hashById: reads.hashById, idAt: reads.idAt, ofAgg: ofAgg, keysOf: keysOf, atPositions: atPositions, ofTypes: ofTypes, naming: function (type, dotted, v) { return owned(reads.naming(type, dotted, v)); },
    heldIn: reads.heldIn, hashes: hashes, all: all, wholeReads: function () { return whole; }, restamp: restamp, takeOut: takeOut, alteredCount: function () { return altered.size; }, windowFrom: function () { return winFrom; }, windowSize: function () { return win.length; },
    withMore: mem ? reads.withMore : null };
}
module.exports = { factLog: factLog, listReads: listReads, deepFreeze: deepFreeze, WINDOW: WINDOW, WINDOW_SLACK: WINDOW_SLACK, PAGE: PAGE };
