'use strict';
const hlc = require('./hlc');

const CHECKPOINT_EVERY = 1000, KEEP = 6;

/* @fold — a copy of a state for a checkpoint */
function cloneState(s) {
  const seen = new Map();
  const c = function (x) {
    if (x === null || typeof x !== 'object') return x;
    const had = seen.get(x); if (had !== undefined) return had;
    let out;
    if (Array.isArray(x)) { out = new Array(x.length); seen.set(x, out); for (let i = 0; i < x.length; i++) out[i] = c(x[i]); return out; }
    if (x instanceof Map) { out = new Map(); seen.set(x, out); x.forEach(function (v, k) { out.set(c(k), c(v)); }); return out; }
    if (x instanceof Set) { out = new Set(); seen.set(x, out); x.forEach(function (v) { out.add(c(v)); }); return out; }
    if (x instanceof Date) { out = new Date(x.getTime()); seen.set(x, out); return out; }
    out = Object.getPrototypeOf(x) === null ? Object.create(null) : {}; seen.set(x, out);
    const ks = Object.keys(x); for (let i = 0; i < ks.length; i++) out[ks[i]] = c(x[ks[i]]);
    return out;
  };
  return c(s);
}
/* @fold @fact — the facts an aggregate's fold reads */
function acceptsOf(inc, agg) { return typeof inc.accepts === 'function' ? inc.accepts : function (e) { return !!e && e.aggregate === agg; }; }
/* @fold — the full fold through the contract */
function foldVia(inc, events, agg) {
  const acc = acceptsOf(inc, agg), list = (events || []).filter(function (e) { return acc(e); });
  const sorted = inc.order === 'arrival' ? list : list.slice().sort(hlc.compareEvents);
  const s = inc.init();
  for (let i = 0; i < sorted.length; i++) inc.step(s, sorted[i]);
  return inc.view(s);
}
/* @fold — the first place in a sorted list where a fact sorting after e sits */
function placeOf(list, e) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (hlc.compareEvents(list[mid], e) <= 0) lo = mid + 1; else hi = mid; }
  return lo;
}
/* @fold @fact — one aggregate's fold kept up to date */
function makeInc(inc, agg, o) {
  o = o || {};
  const every = Math.max(1, o.every || CHECKPOINT_EVERY), keep = Math.max(1, o.keep || KEEP), lazy = !!o.lazy, acc = acceptsOf(inc, agg), byHlc = inc.order !== 'arrival';
  let facts = [], state = inc.init(), cps = [], memo = null, lastCp = 0;
  const seen = new Set();
  const stats = { steps: 0, appended: 0, replays: 0, rebuilds: 0, checkpoints: 0 };
  /* @fold — a copy of the live state as the newest checkpoint */
  function snap(n) { cps.push({ n: n, s: cloneState(state) }); lastCp = n; stats.checkpoints++; while (cps.length > keep) cps.shift(); }
  /* @fold — after stepping to `count` of `finalLen` */
  function maybeSnap(count, finalLen) {
    if (lazy || count - lastCp < every) return;
    if (finalLen - count >= every * keep) return;
    snap(count);
  }
  /* @fold — one fact stepped onto the end */
  function append(e, finalLen) { facts.push(e); inc.step(state, e); stats.steps++; stats.appended++; maybeSnap(facts.length, finalLen); }
  /* @fold — the state rebuilt for facts[from..] */
  function replayFrom(from) {
    let ci = -1; for (let i = cps.length - 1; i >= 0; i--) if (cps[i].n <= from) { ci = i; break; }
    let start = 0;
    if (ci >= 0) { const c = cps[ci]; state = c.s; start = c.n; cps = cps.slice(0, ci); stats.replays++; }
    else { state = inc.init(); cps = []; stats.rebuilds++; }
    lastCp = cps.length ? cps[cps.length - 1].n : 0;
    const finalLen = facts.length;
    for (let i = start; i < finalLen; i++) { inc.step(state, facts[i]); stats.steps++; maybeSnap(i + 1, finalLen); }
  }
  /* @fold @fact — new facts in */
  function feed(list) {
    const mine = [];
    for (let i = 0; i < (list || []).length; i++) { const e = list[i]; if (acc(e) && !seen.has(e.id)) { seen.add(e.id); mine.push(e); } }
    if (!mine.length) return 0;
    memo = null;
    const finalLen = facts.length + mine.length;
    if (!byHlc) { mine.forEach(function (e) { append(e, finalLen); }); return mine.length; }
    mine.sort(hlc.compareEvents);
    const last = facts[facts.length - 1];
    if (!last || hlc.compareEvents(last, mine[0]) <= 0) { mine.forEach(function (e) { append(e, finalLen); }); return mine.length; }
    const from = placeOf(facts, mine[0]), tail = facts.slice(from), merged = [];
    let a = 0, b = 0;
    while (a < tail.length || b < mine.length) { if (b >= mine.length || (a < tail.length && hlc.compareEvents(tail[a], mine[b]) <= 0)) merged.push(tail[a++]); else merged.push(mine[b++]); }
    facts = facts.slice(0, from).concat(merged);
    replayFrom(from);
    return mine.length;
  }
  /* @fold — the idle moment's work */
  function maintain() { if (!facts.length || (cps.length && facts.length - lastCp < every)) return false; snap(facts.length); return true; }
  /* @fold — what fold() would answer over every fact fed so far */
  function view() { if (!memo) memo = { v: inc.view(state) }; return memo.v; }
  /* @fold — start again with nothing held */
  function reset() { facts = []; state = inc.init(); cps = []; memo = null; lastCp = 0; seen.clear(); }
  /* @fold — how many checkpoints are held right now */
  function held() { return cps.length; }
  /* @fold */
  function peek() { return state; }
  return { feed: feed, view: view, reset: reset, maintain: maintain, held: held, size: function () { return facts.length; }, stats: stats, peek: peek };
}
/* @fold @fact — a log followed one fact at a time */
function follower(inc, agg, o) {
  const m = makeInc(inc, agg, o); let followed = null, n = 0;
  /* @fold */
  const catchUp = function (log) {
    if (log !== followed) { m.reset(); followed = log; n = 0; }
    const size = log ? (typeof log.size === 'function' ? log.size() : log.all().length) : 0;
    if (size < n) { m.reset(); n = 0; }
    if (size > n) { m.feed(typeof log.since === 'function' ? log.since(n) : log.all().slice(n)); n = size; }
  };
  const f = function (log) { catchUp(log); return m.view(); };
  /* @fold */
  f.peek = function (log) { catchUp(log); return m.peek(); };
  f.maintain = m.maintain; f.stats = m.stats; f.held = m.held;
  return f;
}

module.exports = { foldVia: foldVia, makeInc: makeInc, follower: follower, placeOf: placeOf, cloneState: cloneState, CHECKPOINT_EVERY: CHECKPOINT_EVERY, KEEP: KEEP };
