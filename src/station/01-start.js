/* @storage @fact @sms — a tablet's own record, and its lease on ticket numbers (src/station/01-start.js) */
'use strict';
const hlc = require('./hlc');
const ev = require('./event');
const registry = require('./registry');
const makeLog = require('./log').makeLog;

const DEFAULT_TILE_TIMEOUTS = { rack: 15 * 60 * 1000, assembly: 15 * 60 * 1000 };
const FAILURE_CAP = 500;
const LEASE_MS = 30000;
const COMMIT_TIMEOUT_MS = 30000;
const REFUSED_STREAK = 3;
const MAX_BUNDLE = 200;
const CLOCK_GUARD_MS = 5 * 60 * 1000;
const REGISTRY_ROW = '__effects_registry__';

/* @clock @station — the device's monotonic clock */
function hostMono() {
  try { if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') { const p = performance; const v = p.now(); if (Number.isFinite(v)) return function () { return p.now(); }; } } catch (e) {}
  return null;
}
/* @fact @sync — a fact without this copy's private marks */
function strip(e) { if (!e || (e.adopted === undefined && e.everPos === undefined)) return e; const c = Object.assign({}, e); delete c.adopted; delete c.everPos; return c; }

/* @station @fact @sync — builds a station */
function makeStation(opts) {
  if (opts.id == null || String(opts.id) === '') throw new Error('a station must know itself: id is required');
  const id = String(opts.id);
  if (id.indexOf('/') >= 0) throw new Error('a station id may not contain "/" — it is the event-id namespace separator');
  const name = opts.name || id;
  const persist = opts.persist || null;
  const nowMs = opts.now || Date.now;
  /* @station @invariant — a timing option in milliseconds, the default when unset */
  function validMs(v, dflt, what) { if (v == null) return dflt; if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new Error('station ' + id + ': ' + what + ' must be a positive number of milliseconds'); return v; }
  const leaseMs = validMs(opts.leaseMs, LEASE_MS, 'leaseMs');
  const commitTimeoutMs = validMs(opts.commitTimeoutMs, COMMIT_TIMEOUT_MS, 'commitTimeoutMs');
  const failures = [];
  /* @station @error */
  function noteFailure(f) { failures.push(Object.assign({ ts: nowMs() }, f)); if (failures.length > FAILURE_CAP) failures.splice(0, failures.length - FAILURE_CAP); }
  /* @error — an error's message as words, never empty */
  function failMsg(err) { return String((err && err.message) || err) || '(no message)'; }

  let monoSrc = null, monoLast = 0, monoNoted = false;
  (function pickMono() {
    const candidates = opts.mono ? [opts.mono, hostMono(), nowMs] : (opts.now ? [nowMs] : [hostMono(), nowMs]);
    for (let i = 0; i < candidates.length; i++) {
      const fn = candidates[i]; if (typeof fn !== 'function') continue;
      try { const v = fn(); if (Number.isFinite(v)) { monoSrc = fn; monoLast = v; if (i > 0 && opts.mono) noteFailure({ kind: 'clock', error: 'the monotonic clock given at construction throws or returns a non-number — replaced by ' + (i === 1 ? 'the host clock' : 'the wall clock') }); return; } } catch (e) {}
    }
    monoSrc = nowMs;
  })();
  /* @clock @station — the monotonic clock's time, never going backwards */
  function mono() {
    let v; try { v = monoSrc(); } catch (e) { v = NaN; }
    if (!Number.isFinite(v)) { if (!monoNoted) { monoNoted = true; noteFailure({ kind: 'clock', error: 'the monotonic clock returned a non-number — treated as no time passed' }); } return monoLast; }
    if (v > monoLast) monoLast = v;
    return monoLast;
  }

  let readOnly = false, halted = null, haltKind = null;
  /* @station @error — makes this window read-only for good, keeping the first reason it stopped writing */
  function halt(kind, why) { readOnly = true; if (!halted) { halted = why; haltKind = kind; } noteFailure({ kind: 'halted', what: kind, error: why }); }
  /* @station @error — makes this window read-only with a new reason, replacing the old one */
  function rehalt(kind, why) { readOnly = true; halted = why; haltKind = kind; noteFailure({ kind: 'halted', what: kind, error: why }); }

  const hasAccessStore = !!(persist && typeof persist.loadAccess === 'function' && typeof persist.saveAccess === 'function');
  let access = null, accessDirty = false, accessRefused = null;
  /* @station @identity @storage — reads this device's access token from its store */
  function loadAccessNow() {
    if (!hasAccessStore) return { ok: true, value: access };
    try { const a = persist.loadAccess(); return { ok: true, value: (a && typeof a === 'object' && typeof a.token === 'string') ? { station: (a.station == null ? id : String(a.station)), token: a.token } : null }; }
    catch (e) { noteFailure({ kind: 'persist', what: 'access-load', error: failMsg(e) + ' — this station records normally and cannot send until the access store reads or an operator enrolls it again' }); return { ok: false }; }
  }
  (function () { const r = loadAccessNow(); if (r.ok) access = r.value; })();
  if (access && access.station !== id) halt('store', 'this store belongs to station "' + access.station + '", not "' + id + '" — a store is owned by one station; open it as that station, or give this one a fresh store');
  /* @station @identity @storage — saves this device's access token */
  function saveAccessNow() { if (!hasAccessStore || readOnly) return true; try { persist.saveAccess(access); accessDirty = false; return true; } catch (e) { accessDirty = true; noteFailure({ kind: 'persist', what: 'access-save', error: failMsg(e) + ' — will retry' }); return false; } }

  const nonce = id + '-' + Math.random().toString(36).slice(2, 10);
  let leaseAt = -Infinity, leaseRefusedAt = null, leaseGrant = leaseMs;
  const hasLease = !!(persist && typeof persist.lease === 'function');
  /* @station @storage — by my own clock, do I still hold this station's one-window lease */
  function leaseFresh() { return !hasLease || mono() - leaseAt < leaseGrant; }
  /* @station @storage — asks for this station's one-window lease */
  function takeLease() {
    if (!hasLease) return true;
    try {
      const l = persist.lease(nonce, leaseMs);
      if (l && l.ok) {
        const granted = (l.ttlMs != null) ? Number(l.ttlMs) : leaseMs;
        if (!(Number.isFinite(granted) && granted > 0) || granted < leaseMs / 3) { leaseRefusedAt = mono(); noteFailure({ kind: 'lease', error: 'the lease service granted ' + granted + ' ms of the ' + leaseMs + ' asked — too little to work under; treated as refused' }); return false; }
        leaseGrant = Math.min(leaseMs, granted); leaseAt = mono(); leaseRefusedAt = null; return true;
      }
      leaseRefusedAt = mono(); noteFailure({ kind: 'lease', error: 'another window holds this station', holder: l && l.holder }); return false;
    } catch (e) {
      const still = leaseFresh() && leaseAt !== -Infinity;
      noteFailure({ kind: 'lease', error: 'lease service failed (' + failMsg(e) + ')' + (still ? ' — still within my lease by my own clock; will retry' : ' — failing CLOSED') });
      return still;
    }
  }
  /* @station @storage — keeps the lease on every write */
  function renewLease() {
    if (readOnly || !hasLease) return !readOnly;
    const age = mono() - leaseAt;
    if (age < leaseGrant / 3) return true;
    if (age >= leaseGrant) {
      if (sameLease()) return true;
      readOnly = true; haltKind = 'lease'; halted = 'my lease lapsed (' + Math.round(age) + ' ms without renewal) — re-reading the store before writing again';
      if (station.reclaim()) { noteFailure({ kind: 'lease', note: 'my lease had lapsed; the store was re-read and the lease re-taken; continuing' }); return true; }
      rehalt('lease', 'lease lost — another window took this station while mine had lapsed; this one is now read-only'); return false;
    }
    if (takeLease()) return true;
    rehalt('lease', 'lease lost — another window took this station; this one is now read-only'); return false;
  }
  if (!halted && !takeLease()) halt('lease', 'another window holds ' + id + ' — opened read-only');
  /* @station @storage — a lapsed lease THIS window takes back when the store says nobody else held it meanwhile */
  function sameLease() {
    if (!hasLease) return false;
    try {
      const l = persist.lease(nonce, leaseMs); if (!(l && l.ok && l.same === true)) return false;
      const granted = (l.ttlMs != null) ? Number(l.ttlMs) : leaseMs; if (!(Number.isFinite(granted) && granted > 0) || granted < leaseMs / 3) return false;
      leaseGrant = Math.min(leaseMs, granted); leaseAt = mono(); leaseRefusedAt = null;
      noteFailure({ kind: 'lease', note: 'my lease had lapsed and nobody else held it — taken back without re-reading the store' }); return true;
    } catch (e) { return false; }
  }

  const clock = hlc.makeClock(id, { now: opts.now, maxDriftMs: opts.clockGuardMs > 0 ? opts.clockGuardMs : undefined });
  let log = makeLog(persist);
  if (log.unreadable) halt('log', 'my log could not be read — boot read-only rather than start over');
  /* @fact @station — this station's own facts in the log */
  function mine() { return log.mine(id); }
  let cursor = 0, hubEpoch = null, lastCommit = null;
  const unapplied = new Map();
  /* @sync @fact — the cursor mark to save */
  function markAt(c) { let lo = c; unapplied.forEach(function (_, pos) { if (pos - 1 < lo) lo = pos - 1; }); return Math.max(0, lo); }
  /* @sync @storage — where I had read the hub up to, restored from the mark saved with my log */
  function restoreMark(orZero) { const m = log.lastMark ? log.lastMark() : null; if (m && typeof m.epoch === 'string') { hubEpoch = m.epoch; cursor = m.cursor; } else if (orZero) cursor = 0; }
  restoreMark(false);
  const refusedStreak = new Map();
  const attempted = new Set();
  let transportStreak = 0;

  const hasEffectsStore = !!(persist && typeof persist.loadEffects === 'function' && typeof persist.saveEffects === 'function');
  let effectsDone = new Set(), effectsUnknown = false, effectsDirty = false, effectsFailed = [], storedDigest = null;
  const attempting = new Map();
  const orphanFailed = new Map();
  const regDigest = registry.effectsDigest();
  /* @storage — one row of the effects store as {k} */
  function effectRow(k) { return (typeof k === 'string' && k) ? { k: k } : (k && typeof k === 'object' && typeof k.k === 'string' && k.k) ? k : null; }
  /* @invariant @sms — does a failed or in-flight text row name a fact of mine that really owes that text */
  function effectRowValid(r) {
    const e = log.get(r.id); if (!e || e.station !== id) return false;
    const def = registry.typeDef(e.type); if (!def || def.effects.indexOf(r.effect) < 0) return false;
    return r.k === e.id + '|' + r.effect;
  }
  /* @sms @storage @error — reads which texts were done, in flight or failed from disk */
  function loadEffects() {
    effectsDone = new Set(); effectsFailed = []; effectsUnknown = false; attempting.clear(); orphanFailed.clear(); storedDigest = null;
    try {
      const raw = hasEffectsStore ? persist.loadEffects() : [];
      if (raw == null) return;
      if (!Array.isArray(raw)) { effectsUnknown = true; noteFailure({ kind: 'persist', what: 'effects-load', error: 'effects store unreadable — all effects HELD until resolved' }); return; }
      let junk = 0, dups = 0; const seen = new Set();
      raw.forEach(function (k) {
        const r = effectRow(k); if (!r) { junk++; return; }
        if (r.k === REGISTRY_ROW) { storedDigest = (typeof r.digest === 'string') ? r.digest : null; return; }
        if (seen.has(r.k)) { dups++; return; } seen.add(r.k); effectsDone.add(r.k);
        const failed = ('failed' in r) ? (String(r.failed) || '(no message)') : (r.attempting || r.retrying) ? 'attempted — outcome unknown (the window crashed or the disk refused after the attempt); an operator decides' : null;
        if (failed == null) return;
        const row = { k: r.k, id: r.id, effect: r.effect, error: failed, ts: Number(r.ts) || 0 };
        if (effectRowValid(row)) effectsFailed.push(row); else orphanFailed.set(r.k, row);
      });
      if (dups) noteFailure({ kind: 'persist', what: 'effects-load', error: dups + ' duplicate effect row(s) ignored' });
      if (orphanFailed.size) noteFailure({ kind: 'persist', what: 'effects-load', error: orphanFailed.size + ' failed-effect row(s) name facts I do not hold — kept aside, never fired, listed when the fact arrives' });
      if (junk) { effectsUnknown = true; noteFailure({ kind: 'persist', what: 'effects-load', error: junk + ' unreadable effect row(s) — all effects HELD until resolved; ' + effectsFailed.length + ' intact failed row(s) carried through' }); }
    } catch (e) { effectsUnknown = true; noteFailure({ kind: 'persist', what: 'effects-load', error: failMsg(e) + ' — all effects HELD until resolved' }); }
  }
  loadEffects();
  if (persist && !hasEffectsStore && opts.onEffect) noteFailure({ kind: 'persist', what: 'effects-store', error: 'this persist has no effects store: done-marks live in memory only — a reboot cannot know what was texted; give persist.loadEffects()/saveEffects()' });
  const versionByKey = Object.create(null);
  let transport = null, effectHook = opts.onEffect || null;
  const tileTimeouts = Object.assign({}, opts.tileTimeouts || {});
  let tile = null, inFlight = false, inFlightSince = 0, generation = 0, queued = false;

  /* @fact — the record a fact is about */
  function keyOf(e) { return e.aggregate + '|' + e.key; }
  let versionsOf = null, versionsN = -1, versionsExact = false;
  /* @station @fold — each key's newest fact */
  function rebuildVersions() {
    if (versionsOf === log && versionsN === log.size()) return;
    if (versionsOf === log && versionsExact && versionsN >= 0 && versionsN < log.size()) {
      log.from(versionsN).forEach(function (e) { const k = keyOf(e), h = versionByKey[k], he = h ? log.get(h) : null; if (!he || hlc.compareEvents(he, e) < 0) versionByKey[k] = e.id; });
      versionsN = log.size(); return;
    }
    Object.keys(versionByKey).forEach(function (k) { delete versionByKey[k]; }); log.sorted().forEach(function (e) { versionByKey[keyOf(e)] = e.id; }); versionsOf = log; versionsN = log.size(); versionsExact = true;
  }
  /* @station @fold — a record's own fact becomes its key's newest */
  function noteVersion(e) { const k = keyOf(e), h = versionByKey[k], he = h ? log.get(h) : null; if (he && hlc.compareEvents(he, e) > 0) versionsExact = false; versionByKey[k] = e.id; }
  /* @sms @storage — the effects store's rows to write */
  function effectRows() {
    const by = Object.create(null);
    effectsFailed.forEach(function (f) { by[f.k] = { k: f.k, id: f.id, effect: f.effect, failed: f.error, ts: f.ts }; });
    orphanFailed.forEach(function (f, k) { if (!by[k]) by[k] = { k: f.k, id: f.id, effect: f.effect, failed: f.error, ts: f.ts }; });
    attempting.forEach(function (row, k) { if (!by[k]) by[k] = row; });
    const rows = Array.from(effectsDone).map(function (k) { return by[k] || k; });
    rows.push({ k: REGISTRY_ROW, digest: regDigest });
    return rows;
  }
  /* @sms @storage — writes the effects store */
  function saveEffects(resolving) {
    if (readOnly) return false;
    if (effectsUnknown && !resolving) { effectsDirty = true; return false; }
    if (!hasEffectsStore) return true;
    try { persist.saveEffects(effectRows()); effectsDirty = false; return true; }
    catch (e) { effectsDirty = true; noteFailure({ kind: 'persist', what: 'effects', error: failMsg(e) }); return false; }
  }
  /* @storage @error — flushes the log and any effects or access store owed to disk, noting a save that failed */
  function checkPersist() {
    if (readOnly) return;
    if (log.dirty) log.flush();
    if (log.persistError) { noteFailure({ kind: 'persist', what: 'log', error: log.persistError }); log.persistError = null; }
    if (effectsDirty) saveEffects();
    if (accessDirty) saveAccessNow();
  }
  /* @sync @fact — has the hub I last read witnessed this fact */
  function witnessed(e) { return e.pos != null && hubEpoch != null && e.epoch === hubEpoch; }
  /* @sms @fact — the side-effects */
  function effectsOf(e) { const def = registry.typeDef(e.type); return (def && def.effects) ? def.effects : []; }
  /* @sms @error — marks a fact's texts done AND lists them for an operator, so a text this copy cannot account for never fires blind */
  function holdEffectsOf(e, why) {
    let changed = false;
    effectsOf(e).forEach(function (fx) { const k = e.id + '|' + fx; if (effectsDone.has(k)) { const o = orphanFailed.get(k); if (o) { orphanFailed.delete(k); effectsFailed.push(o); changed = true; } return; } effectsDone.add(k); effectsFailed.push({ k: k, id: e.id, effect: fx, error: why, ts: nowMs() }); changed = true; });
    if (changed) effectsDirty = true;
    return changed;
  }
  /* @sms @storage — failed-text rows kept aside because their fact had not arrived */
  function relistOrphans() {
    let n = 0; orphanFailed.forEach(function (row, k) { if (effectRowValid(row)) { orphanFailed.delete(k); effectsFailed.push(row); n++; } });
    if (n) effectsDirty = true; return n;
  }
  /* @sms @deploy — after an update added texts to a type, holds those texts on facts already witnessed for an operator, instead of texting all of history */
  function reconcileRegistry() {
    if (effectsUnknown) return;
    if (storedDigest === regDigest) return;
    if (storedDigest == null && !mine().some(function (e) { return log.everWitnessed(e); })) { storedDigest = regDigest; if (hasEffectsStore) effectsDirty = true; return; }
    let held = 0;
    mine().forEach(function (e) { if (!log.everWitnessed(e)) return; if (holdEffectsOf(e, 'the app was updated: this text did not exist when this fact was witnessed — an operator decides (retryEffects)')) held++; });
    storedDigest = regDigest; if (hasEffectsStore || held) effectsDirty = true;
    if (held) noteFailure({ kind: 'effects', note: 'the registry of side-effects changed (an update): ' + held + ' already-witnessed fact(s) have new texts — HELD and listed for an operator, never fired blind' });
  }
  reconcileRegistry();
  let lostOwed = 0;
  /* @sync @fact — the id of the fact I hold at my cursor under the identity I last read */
  let atMemo = null;
  /* @sync @fact — the id of my fact at the hub position my cursor is on, remembered, for the hub's check that its store did not go back in time */
  function atCursor() {
    if (!(cursor > 0) || hubEpoch == null) return null;
    if (atMemo && atMemo.c === cursor && atMemo.ep === hubEpoch) { const m = log.get(atMemo.id); if (m && m.pos === cursor && m.epoch === hubEpoch) return atMemo.id; }
    const all = log.all(); let found = null;
    for (let i = all.length - 1; i >= 0; i--) { if (all[i].pos === cursor && all[i].epoch === hubEpoch) { found = all[i].id; break; } }
    atMemo = found ? { c: cursor, ep: hubEpoch, id: found } : null; return found;
  }
  const clockGuardMs = (opts.clockGuardMs > 0) ? opts.clockGuardMs : null;
  let hubClock = null;
