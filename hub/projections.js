'use strict';
const registry = require('../core/registry');

const MAP_DOORS = ['set', 'delete', 'clear'], SET_DOORS = ['add', 'delete', 'clear'];

/* @hub @fold @error — what a shared read says to a reader that tried to change it */
function refuseChange() { throw new TypeError('a shared read of the hub is read-only (hub/projections.js) — copy it before changing it'); }
/* @hub @fold — a Map or Set made read-only */
function lockDoors(o, doors) { for (let i = 0; i < doors.length; i++) Object.defineProperty(o, doors[i], { value: refuseChange }); return Object.freeze(o); }
/* @hub @fold — a read-only copy of a fold's answer */
function frozenCopy(v) {
  const seen = new Map();
  const c = function (x) {
    if (x === null || typeof x !== 'object') return x;
    const had = seen.get(x); if (had !== undefined) return had;
    let out;
    if (Array.isArray(x)) { if (Object.isFrozen(x)) return x; out = new Array(x.length); seen.set(x, out); for (let i = 0; i < x.length; i++) out[i] = c(x[i]); return Object.freeze(out); }
    if (x instanceof Map) { out = new Map(); seen.set(x, out); x.forEach(function (val, key) { out.set(c(key), c(val)); }); return lockDoors(out, MAP_DOORS); }
    if (x instanceof Set) { out = new Set(); seen.set(x, out); x.forEach(function (val) { out.add(c(val)); }); return lockDoors(out, SET_DOORS); }
    if (x instanceof Date) { out = new Date(x.getTime()); seen.set(x, out); return Object.freeze(out); }
    if (Object.isFrozen(x)) return x;
    out = Object.getPrototypeOf(x) === null ? Object.assign(Object.create(null), x) : { ...x }; seen.set(x, out);
    const ks = Object.keys(out); for (let i = 0; i < ks.length; i++) { const y = out[ks[i]]; if (y !== null && typeof y === 'object') out[ks[i]] = c(y); }
    return Object.freeze(out);
  };
  return c(v);
}

/* @hub @fold — the hub's one read model */
function projectionsFor(src) {
  const followers = new Map(), memo = new Map(), counts = Object.create(null), handsFns = new Map();
  /* @hub @fold — the aggregate's fold reads only its own facts */
  function ownFacts(def) { return !!(def && def.inc && typeof def.inc.accepts !== 'function'); }
  /* @hub @fold — whether the aggregate's view hands out a function */
  function fnsIn(agg, def) {
    if (handsFns.has(agg)) return handsFns.get(agg);
    let any = false; const seen = new Set();
    (function walk(x) { if (any || !x || typeof x !== 'object' || seen.has(x)) return; seen.add(x); Object.keys(x).forEach(function (k) { if (typeof x[k] === 'function') any = true; else walk(x[k]); }); })(def.inc.view(def.inc.init()));
    handsFns.set(agg, any); return any;
  }
  /* @hub @fold — whether an aggregate is followed one fact at a time */
  function follows(agg) { const def = registry.aggregate(agg); return ownFacts(def) && !fnsIn(agg, def); }
  /* @hub @fold — one aggregate's count of views built and handed out again */
  function countOf(agg) { return counts[agg] || (counts[agg] = { builds: 0, hits: 0 }); }
  /* @hub @fold — the follower's own answer now, every fact filed so far stepped in */
  function live(agg) {
    if (!follows(agg)) return null;
    let f = followers.get(agg);
    if (!f) { f = { log: src.log(agg), fw: src.follower(registry.aggregate(agg), agg) }; followers.set(agg, f); }
    if (typeof src.freeze === 'function') src.freeze();
    const v = f.fw(f.log); f.fed = f.log.size();
    return v;
  }
  /* @hub @fold */
  function state(agg) {
    if (!follows(agg)) return null;
    let f = followers.get(agg);
    if (!f) { f = { log: src.log(agg), fw: src.follower(registry.aggregate(agg), agg) }; followers.set(agg, f); }
    if (typeof f.fw.peek !== 'function') return null;
    if (typeof src.freeze === 'function') src.freeze();
    const st = f.fw.peek(f.log); f.fed = f.log.size();
    return st;
  }
  /* @hub @fold — what the aggregate's fold answers over every fact now, frozen and shared */
  function view(agg) {
    const def = registry.aggregate(agg); if (!def) throw new Error('hub/projections: no aggregate "' + agg + '"');
    const fol = follows(agg), k = ownFacts(def) ? 'a' + src.head(agg) : 'h' + src.headAll(), m = memo.get(agg), n = countOf(agg);
    if (m && m.k === k) { n.hits++; return m.v; }
    const v = frozenCopy(fol ? live(agg) : def.fold(src.all()));
    memo.set(agg, { k: k, v: v }); n.builds++;
    return v;
  }
  /* @hub @fold — start one aggregate again */
  function reset(agg) { if (agg == null) { followers.clear(); memo.clear(); return; } followers.delete(agg); memo.delete(agg); }
  /* @hub @fold — facts taken back off the end */
  function cutBack() {
    followers.forEach(function (f, agg) { if ((f.fed || 0) > f.log.size()) followers.delete(agg); });
    memo.forEach(function (m, agg) { const def = registry.aggregate(agg); if (m.k !== (ownFacts(def) ? 'a' + src.head(agg) : 'h' + src.headAll())) memo.delete(agg); });
  }
  /* @hub @fold @proof — per aggregate */
  function stats() { const out = Object.create(null); Object.keys(counts).forEach(function (a) { out[a] = { builds: counts[a].builds, hits: counts[a].hits, followed: follows(a), live: followers.has(a) }; }); return out; }
  return { view: view, live: live, state: state, follows: follows, reset: reset, cutBack: cutBack, stats: stats };
}

module.exports = { projectionsFor: projectionsFor, frozenCopy: frozenCopy };
