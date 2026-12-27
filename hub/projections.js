'use strict';
const registry = require('../core/registry'), hubfollow = require('./hubfollow');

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

/* @hub @fold — the hub's one read model over its record */
function projectionsFor(log, o) {
  const followers = new Map(), memo = new Map(), counts = Object.create(null), handsFns = new Map(), own = new Map();
  /* @hub @fold — the aggregate's fold reads only its own facts */
  function ownFacts(agg, def) {
    if (own.has(agg)) return own.get(agg);
    const inc = def && def.inc, yes = !!inc && (typeof inc.accepts !== 'function' || !registry.allTypes().some(function (t) { return t.aggregate !== agg && inc.accepts({ type: t.type, aggregate: t.aggregate, payload: {} }); }));
    own.set(agg, yes); return yes;
  }
  /* @hub @fold — whether the aggregate's view hands out a function */
  function fnsIn(agg, def) {
    if (handsFns.has(agg)) return handsFns.get(agg);
    let any = false; const seen = new Set();
    (function walk(x) { if (any || !x || typeof x !== 'object' || seen.has(x)) return; seen.add(x); Object.keys(x).forEach(function (k) { if (typeof x[k] === 'function') any = true; else walk(x[k]); }); })(def.inc.view(def.inc.init()));
    handsFns.set(agg, any); return any;
  }
  /* @hub @fold — whether an aggregate is followed one fact at a time */
  function follows(agg) { return ownFacts(agg, registry.aggregate(agg)); }
  /* @hub @fold — one aggregate's count of views built and handed out again */
  function countOf(agg) { return counts[agg] || (counts[agg] = { builds: 0, hits: 0 }); }
  /* @hub @fold — the one follower of an aggregate, made when first asked for */
  function followerOf(agg) { let f = followers.get(agg); if (!f) { f = hubfollow.followLog(registry.aggregate(agg).inc, agg, log, o); followers.set(agg, f); } return f; }
  /* @hub @fold — the follower's own answer now, every fact filed so far stepped in */
  function live(agg) { return follows(agg) ? followerOf(agg)() : null; }
  /* @hub @fold */
  function state(agg) { return follows(agg) ? followerOf(agg).peek() : null; }
  /* @hub @fold — which facts an aggregate's answer was worked out from */
  function keyOf(agg, def) { return (ownFacts(agg, def) ? 'a' + log.aggHead(agg) : 'h' + log.head()) + '/' + log.gen(); }
  /* @hub @fold @audit — an aggregate's conflict notes now */
  function notes(agg) { const m = memo.get(agg), v = m && m.k === keyOf(agg, registry.aggregate(agg)) ? m.v : live(agg); return (v && v.notes) || []; }
  /* @hub @fold — what the aggregate's fold answers over every fact now, frozen and shared */
  function view(agg) {
    const def = registry.aggregate(agg); if (!def) throw new Error('hub/projections: no aggregate "' + agg + '"');
    const k = keyOf(agg, def), m = memo.get(agg), n = countOf(agg);
    if (m && m.k === k) { n.hits++; return m.v; }
    let v;
    if (!follows(agg)) v = frozenCopy(def.fold(log.all()));
    else if (fnsIn(agg, def)) v = frozenCopy(def.inc.view(frozenCopy(state(agg))));
    else { v = frozenCopy(live(agg)); followerOf(agg).forget(); }
    memo.set(agg, { k: k, v: v }); n.builds++;
    return v;
  }
  /* @hub @fold @startup */
  function prime(e) { if (registry.aggregate(e.aggregate) && follows(e.aggregate)) followerOf(e.aggregate).prime(e); }
  /* @hub @fold @startup — the start's read is over */
  function primed() { followers.forEach(function (f) { f.primed(); }); }
  /* @hub @fold @proof — per aggregate */
  function stats() { const out = Object.create(null); Object.keys(counts).forEach(function (a) { out[a] = { builds: counts[a].builds, hits: counts[a].hits, followed: follows(a), live: followers.has(a) }; }); return out; }
  /* @hub @fold @proof — what every follower did and holds */
  function followed() { const out = Object.create(null); followers.forEach(function (f, a) { out[a] = Object.assign({}, f.stats, f.held()); }); return out; }
  return { view: view, live: live, state: state, notes: notes, follows: follows, prime: prime, primed: primed, stats: stats, followed: followed };
}

module.exports = { projectionsFor: projectionsFor, frozenCopy: frozenCopy };
