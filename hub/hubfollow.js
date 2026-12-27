'use strict';
const v8 = require('v8'), zlib = require('zlib'), hlc = require('../core/hlc');

const EVERY = 250, KEEP = 2, REBUILD_PAGE = 500;
const PIN_MAX = 8000, PIN_FACTS = 2000;

/* @hub @fold — every object inside a state once, in one fixed order */
function walkState(s, fn) {
  const seen = new Set();
  const go = function (x) {
    if (x === null || typeof x !== 'object' || seen.has(x)) return; seen.add(x); fn(x);
    if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) go(x[i]); return; }
    if (x instanceof Map) { x.forEach(function (v, k) { go(k); go(v); }); return; }
    if (x instanceof Set) { x.forEach(go); return; }
    if (x instanceof Date) return;
    const ks = Object.keys(x); for (let i = 0; i < ks.length; i++) go(x[ks[i]]);
  };
  go(s);
}
/* @hub @fold — a state as a small block of bytes */
function packState(state) {
  const marks = []; walkState(state, function (x) { marks.push((Object.getPrototypeOf(x) === null ? 1 : 0) + (Object.isFrozen(x) ? 2 : 0)); });
  return { z: zlib.deflateRawSync(v8.serialize(state), { level: 1 }), m: zlib.deflateRawSync(Buffer.from(marks), { level: 1 }) };
}
/* @hub @fold — the state a pack was made of, as new objects */
function unpackState(p) {
  const s = v8.deserialize(zlib.inflateRawSync(p.z)), marks = zlib.inflateRawSync(p.m), all = [];
  walkState(s, function (x) { all.push(x); }); if (all.length !== marks.length) throw new Error('hub/hubfollow: a packed state came back with ' + all.length + ' parts, not ' + marks.length);
  for (let i = 0; i < all.length; i++) { if (marks[i] & 1) Object.setPrototypeOf(all[i], null); if (marks[i] & 2) Object.freeze(all[i]); }
  return s;
}
/* @hub @fold — the first place in a sorted list where a fact sorting after e sits */
function placeIn(list, e, from) { let lo = from || 0, hi = list.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (hlc.compareEvents(list[mid], e) <= 0) lo = mid + 1; else hi = mid; } return lo; }

/* @hub @fold @fact — one aggregate followed over the hub's record */
function followLog(inc, agg, log, o) {
  o = o || {};
  const every = Math.max(1, o.every || EVERY), keep = Math.max(1, o.keep || KEEP), byHlc = inc.order !== 'arrival', takes = typeof inc.accepts === 'function' ? inc.accepts : function () { return true; };
  let state = inc.init(), n = 0, at = 0, gen = log.gen(), tail = [], tailN = 0, floor = null, cps = [], lastCp = 0, memo = null, queue = null, late = false, pinTo = 0;
  const stats = { steps: 0, appended: 0, replays: 0, rebuilds: 0, checkpoints: 0 };
  /* @hub @fold — nothing followed yet */
  const clear = function () { state = inc.init(); n = 0; tail = []; tailN = 0; floor = null; cps = []; lastCp = 0; memo = null; };
  /* @hub @fold — the live state packed as the newest checkpoint */
  function checkpoint(last) {
    cps.push({ n: n, p: packState(state), last: last }); lastCp = n; stats.checkpoints++;
    for (;;) {
      const pin = cps[0].pin && n <= pinTo; if (cps.length <= keep + (pin ? 1 : 0)) return;
      if (pin) cps.splice(1, 1); else { cps.shift(); tail = tail.slice(cps[0].n - tailN); tailN = cps[0].n; floor = cps[0].last; }
    }
  }
  /* @hub @fold — one fact stepped onto the live state */
  function stepOne(e, finalN) { inc.step(state, e); n++; stats.steps++; if (n - lastCp >= every && finalN - n < every * keep) checkpoint(e); }
  /* @hub @fold — every fact of the aggregate read again from the store in the fold's order */
  function rebuild(upTo, first) {
    clear(); stats.rebuilds++;
    const keys = log.keysOf(agg, upTo); if (byHlc) keys.sort(hlc.compareEvents);
    const N = keys.length, short = N < every, k = first ? placeIn(keys, first) : 0, pinAt = k > 0 && !short && N - k <= PIN_MAX ? k - 1 - Math.min(every, k >> 1) : -1; let end = null, j = 0;
    for (let i = 0; i < N; i += REBUILD_PAGE) log.atPositions(keys.slice(i, i + REBUILD_PAGE).map(function (k) { return k.pos; })).forEach(function (e) {
      const i0 = j++; if (!takes(e)) return;
      if (short || cps.length) tail.push(e);
      const had = cps.length; end = e; stepOne(e, N); if (!had && !cps.length && pinAt >= 0 && i0 >= pinAt) { checkpoint(e); cps[0].pin = true; pinTo = N + PIN_FACTS; }
      if (!had && cps.length) { tail = []; tailN = n; floor = e; }
    });
    if (!short && !cps.length && end) { checkpoint(end); tail = []; tailN = n; floor = end; }
  }
  /* @hub @fold — new facts in */
  function feed(mine) {
    if (byHlc) mine.sort(hlc.compareEvents);
    const last = tail.length ? tail[tail.length - 1] : floor, finalN = n + mine.length;
    if (!byHlc || !last || hlc.compareEvents(last, mine[0]) <= 0) { mine.forEach(function (e) { tail.push(e); stepOne(e, finalN); stats.appended++; }); return true; }
    const from = placeIn(tail, mine[0]); if (from === 0 && floor && hlc.compareEvents(floor, mine[0]) > 0) return false;
    const old = tail.slice(from), merged = tail.slice(0, from); let a = 0, b = 0;
    while (a < old.length || b < mine.length) merged.push(b >= mine.length || (a < old.length && hlc.compareEvents(old[a], mine[b]) <= 0) ? old[a++] : mine[b++]);
    while (cps.length && cps[cps.length - 1].n > tailN + from) cps.pop();
    const c = cps[cps.length - 1]; if (c && c.pin) pinTo = finalN + PIN_FACTS; state = c ? unpackState(c.p) : inc.init(); n = c ? c.n : 0; lastCp = n; stats.replays++; stats.appended += mine.length;
    tail = merged; const base = tailN, all = merged; for (let i = n - base; i < all.length; i++) stepOne(all[i], finalN);
    return true;
  }
  /* @hub @fold — everything the record gained since the last look, fed */
  function catchUp() {
    try {
      if (queue) primed();
      if (gen !== log.gen()) { gen = log.gen(); at = 0; clear(); }
      const to = log.aggHead(agg); if (to <= at) return;
      if (at === 0) { memo = null; rebuild(to); at = to; return; }
      const mine = log.ofAgg(agg, at).filter(takes); if (mine.length) { memo = null; if (!feed(mine)) rebuild(to, mine[0]); }
      at = to;
    } catch (e) { queue = null; at = 0; clear(); throw e; }
  }
  /* @hub @fold @startup — one fact at a start, in the order the hub took it */
  function prime(e) {
    if (late || !takes(e)) return; if (!queue) queue = [];
    const last = queue.length ? queue[queue.length - 1] : floor;
    if (!byHlc || !last || hlc.compareEvents(last, e) <= 0) queue.push(e);
    else { const i = placeIn(queue, e); if (i === 0 && floor && hlc.compareEvents(floor, e) > 0) { late = true; queue = null; clear(); return; } queue.splice(i, 0, e); }
    if (queue.length >= every * (keep + 1)) { const out = queue.splice(0, every); out.forEach(function (x) { inc.step(state, x); n++; stats.steps++; }); floor = out[out.length - 1]; }
  }
  /* @hub @fold @startup — the start's read is over */
  function primed() {
    if (!queue) return; const q = queue; queue = null;
    if (n) { cps = [{ n: n, p: packState(state), last: floor }]; stats.checkpoints++; } tailN = n; tail = q;
    q.forEach(function (e) { inc.step(state, e); n++; stats.steps++; }); lastCp = n; at = log.aggHead(agg);
  }
  const f = function () { catchUp(); if (!memo) memo = { v: inc.view(state) }; return memo.v; };
  f.peek = function () { catchUp(); return state; };
  f.prime = function (e) { try { prime(e); } catch (x) { late = true; queue = null; clear(); } };
  f.primed = function () { try { primed(); } catch (x) { late = true; queue = null; at = 0; clear(); } };
  f.forget = function () { memo = null; };
  f.stats = stats; f.held = function () { return { checkpoints: cps.length, tail: tail.length, bytes: cps.reduce(function (b, c) { return b + c.p.z.length + c.p.m.length; }, 0) }; };
  return f;
}

module.exports = { followLog: followLog, packState: packState, unpackState: unpackState, EVERY: EVERY, KEEP: KEEP, PIN_MAX: PIN_MAX, PIN_FACTS: PIN_FACTS };
