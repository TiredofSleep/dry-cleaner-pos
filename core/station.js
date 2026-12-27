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
/* @sync @fact @sms — sending facts, and what the hub refused (src/station/02-send.js) */
  /* @sync @clock — the hub's time from an answer */
  function noteHubClock(ms) { if (!clockGuardMs || typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return; hubClock = { hub: ms, mono: mono() }; }
  /* @sync @clock — how far my wall clock is from the hub's now */
  function clockSkew() { if (!hubClock) return null; return Math.round(nowMs() - (hubClock.hub + (mono() - hubClock.mono))); }
  /* @sync @clock @station — the words when my clock is more than the guard off */
  function clockWrongWords() { const s = clockSkew(); if (s == null) return null; if (Math.abs(s) <= clockGuardMs) return stampAheadWords(); const a = Math.abs(s);
    const far = a >= 86400000 ? (a / 86400000).toFixed(1) + ' days' : a >= 3600000 ? (a / 3600000).toFixed(1) + ' hours' : Math.round(a / 60000) + ' minutes';
    return 'this tablet\'s clock is ' + far + (s > 0 ? ' FAST' : ' SLOW') + ' against the hub — set its date and time (Settings → Date & time → automatic); nothing is recorded until it is right, so no money or hours land on the wrong day'; }
  /* @sync @clock @station */
  function stampAheadWords() {
    const a = Math.round(clock.peek().t - (hubClock.hub + (mono() - hubClock.mono))); if (!(a > clockGuardMs)) return null;
    const far = a >= 86400000 ? (a / 86400000).toFixed(1) + ' days' : a >= 3600000 ? (a / 3600000).toFixed(1) + ' hours' : Math.round(a / 60000) + ' minutes';
    return 'this tablet recorded earlier under a clock ' + far + ' FAST, and anything it records now would be dated then too — the hub takes nothing dated ahead of it, so nothing is recorded here for about ' + far + ' (use another tablet; what this one holds is kept and sends by itself then)'; }
  /* @sync @station — THE REFUSED GO LAST */
  function refusedLast(own) { if (!refusedStreak.size) return own; return own.filter(function (e) { return !refusedStreak.has(e.id); }).concat(own.filter(function (e) { return refusedStreak.has(e.id); })); }
  /* @sync @fact — what I owe the hub, oldest first */
  function outbox(limit) {
    const own = refusedLast(log.outbox(hubEpoch).filter(function (e) { return e.station === id; }));
    const events = own.slice(0, limit || Infinity).map(strip);
    const bundle = { station: id, token: access ? access.token : null, events: events, more: own.length > events.length };
    if (hubEpoch != null) bundle.known = { epoch: hubEpoch, cursor: cursor, at: atCursor() };
    if (clockGuardMs) bundle.sentAt = nowMs();
    if (lostOwed) bundle.lost = lostOwed;
    return bundle;
  }

  /* @sms @error — records how a text attempt ended */
  function settleEffect(k, e, fx, msg, retry) {
    attempting.delete(k);
    if (msg != null) { const f = retry ? effectsFailed.find(function (x) { return x.k === k; }) : null; if (f) { f.error = msg; f.ts = nowMs(); } else effectsFailed.push({ k: k, id: e.id, effect: fx, error: msg, ts: nowMs() }); noteFailure({ kind: 'effect', id: e.id, effect: fx, error: msg }); }
    else if (retry) effectsFailed = effectsFailed.filter(function (x) { return x.k !== k; });
    if (readOnly || !leaseFresh()) { noteFailure({ kind: 'lease', error: 'the lease lapsed while a text was in flight — its outcome is left on disk as unknown for the next writer to list' }); return; }
    saveEffects();
  }
  /* @sms — sends one text through the hook, the done-mark already on disk */
  function fire(k, e, fx, retry) {
    let out;
    try { out = effectHook(fx, ev.wire(strip(e))); } catch (err) { settleEffect(k, e, fx, failMsg(err), retry); return false; }
    if (out && typeof out.then === 'function') { Promise.resolve(out).then(function () { settleEffect(k, e, fx, null, retry); }, function (err) { settleEffect(k, e, fx, failMsg(err), retry); }); return true; }
    settleEffect(k, e, fx, null, retry); return true;
  }
  /* @sms @fact — fires each text owed by my witnessed facts at most once, the mark written to disk first */
  function runEffects() {
    if (readOnly || !effectHook || effectsUnknown) return 0;
    if (effectsDirty && !saveEffects()) return 0;
    let n = 0;
    mine().forEach(function (e) {
      if (!witnessed(e)) return;
      effectsOf(e).forEach(function (fx) {
        const k = e.id + '|' + fx;
        if (effectsDone.has(k)) return;
        effectsDone.add(k); attempting.set(k, { k: k, id: e.id, effect: fx, ts: nowMs(), attempting: true });
        if (!saveEffects()) { effectsDone.delete(k); attempting.delete(k); return; }
        if (fire(k, e, fx, false)) n++;
      });
    });
    return n;
  }
  /* @sync @hub — takes a new hub identity */
  function setEpoch(ep) {
    if (ep == null || typeof ep !== 'string' || ep === hubEpoch) return false;
    const changed = hubEpoch != null; hubEpoch = ep; cursor = 0; unapplied.clear();
    if (changed) noteFailure({ kind: 'epoch', note: 'the hub changed identity — everything of mine is owed to the new witness', epoch: ep });
    return changed;
  }
  /* @sync @fact @invariant — applies the hub's answer */
  function applyAcks(res, bundle, reason, backlog, gen) {
    const owedNow = bundle.events.length;
    if (!res || typeof res !== 'object') return failCommit(reason, owedNow, backlog, 'malformed hub response: not an object');
    if (typeof res.refused === 'string' && res.refused) { transportStreak = 0; accessRefused = res.refused; return failCommit(reason, owedNow, backlog, 'the hub refused the bundle: ' + res.refused, { hubRefused: res.refused, refused: owedNow, acked: 0 }); }
    if (typeof res.epoch !== 'string' || !res.epoch) return failCommit(reason, owedNow, backlog, 'malformed hub response: no epoch (which witness is this?)');
    if (gen != null && gen !== generation && res.epoch !== hubEpoch) return failCommit(reason, owedNow, backlog, 'a late answer from an abandoned commit named a different witness (' + res.epoch + ') — ignored');
    if (readOnly) return failCommit(reason, owedNow, backlog, 'read-only window: an answer is not applied');
    if (!renewLease()) return failCommit(reason, owedNow, backlog, 'the lease was lost while the answer was in flight — nothing applied; what the other window holds is on disk, the rest is still owed');
    transportStreak = 0; accessRefused = null;
    noteHubClock(res.now);
    setEpoch(res.epoch);
    let acked = 0, refused = 0;
    (Array.isArray(res.eventAcks) ? res.eventAcks : []).forEach(function (a) {
      if (!a || typeof a !== 'object' || typeof a.id !== 'string') { refused++; noteFailure({ kind: 'echo-refused', reason: 'malformed ack' }); return; }
      if (a.ok) {
        const r = log.ack(a.id, a.hash, a.pos, (typeof a.epoch === 'string' ? a.epoch : hubEpoch));
        if (r.ok) { acked++; attempted.delete(a.id); refusedStreak.delete(a.id); } else { refused++; noteFailure({ kind: 'echo-refused', id: a.id, reason: r.reason }); }
      } else {
        refused++; noteFailure({ kind: 'hub-refused', id: a.id, reason: a.reason });
        if (!/retry|storage/.test(a.reason || '')) refusedStreak.set(a.id, (refusedStreak.get(a.id) || 0) + 1);
      }
    });
    if (acked && lostOwed) lostOwed = 0;
    checkPersist();
    const effects = runEffects();
    const out = { ok: true, reason: reason, sent: bundle.events.length, backlog: backlog, acked: acked, refused: refused, effects: effects };
    if (bundle.more) out.more = true;
    if (halted) out.halted = halted;
    lastCommit = out; return out;
  }
  /* @sync @error — a commit that did not land */
  function failCommit(reason, owed, backlog, msg, extra) { noteFailure({ kind: 'commit', reason: reason, error: msg, held: owed }); const out = Object.assign({ ok: false, reason: reason, held: owed, backlog: backlog, error: msg }, extra || {}); lastCommit = out; return out; }

  /* @sync @fact — tile finished, sent */
  function commit(reason) {
    if (readOnly) { const out = { ok: false, reason: reason, readOnly: true, error: halted || 'read-only window' }; lastCommit = out; return out; }
    renewLease(); if (readOnly) { const out = { ok: false, reason: reason, readOnly: true, error: halted }; lastCommit = out; return out; }
    if (inFlight) {
      if (mono() - inFlightSince < commitTimeoutMs) { queued = true; const out = { ok: false, reason: reason, deferred: true, error: 'a commit is already in flight; queued' }; lastCommit = out; return out; }
      inFlight = false; queued = false; generation++; noteFailure({ kind: 'commit', reason: reason, error: 'the previous commit never answered in ' + commitTimeoutMs + ' ms — abandoned; everything it carried is still owed' });
    }
    const bundle = outbox(MAX_BUNDLE);
    const backlog = bundle.events.filter(function (e) { return attempted.has(e.id); }).length;
    bundle.events.forEach(function (e) { attempted.add(e.id); });
    const owed = bundle.events.length;
    if (!owed) { const out = { ok: true, reason: reason, sent: 0, backlog: 0, acked: 0, refused: 0, effects: runEffects(), nothingOwed: true }; lastCommit = out; return out; }
    if (!transport) { transportStreak++; return failCommit(reason, owed, backlog, 'no hub connection'); }
    let res;
    try { res = transport(bundle); } catch (err) { transportStreak++; return failCommit(reason, owed, backlog, failMsg(err)); }
    if (res && typeof res.then === 'function') {
      let p; try { p = Promise.resolve(res); } catch (err) { return failCommit(reason, owed, backlog, 'transport returned a broken thenable'); }
      const gen = ++generation; inFlight = true; inFlightSince = mono();
      const safeApply = function (r) { try { return applyAcks(r, bundle, reason, backlog, gen); } catch (err) { return failCommit(reason, owed, backlog, 'while applying the hub answer: ' + failMsg(err)); } };
      return p.then(safeApply, function (err) { transportStreak++; return failCommit(reason, owed, backlog, failMsg(err)); })
        .then(function (out) { if (gen === generation) { inFlight = false; if (queued || (out && out.ok && out.more && out.acked > 0)) { const why = (out && out.more) ? 'next-chunk' : 'queued'; queued = false; commit(why); } } return out; });
    }
    let out; try { out = applyAcks(res, bundle, reason, backlog, null); } catch (err) { return failCommit(reason, owed, backlog, 'while applying the hub answer: ' + failMsg(err)); }
    let chunks = 0;
    while (out && out.ok && out.more && out.acked > 0 && chunks < 10000) { chunks++; const next = commit(reason); if (!next || next.deferred || next.readOnly) break; out = Object.assign({}, next, { acked: out.acked + (next.acked || 0), sent: out.sent + (next.sent || 0), refused: out.refused + (next.refused || 0), chunks: chunks }); }
    lastCommit = out; return out;
  }
  /* @sync @station — a commit's outcome with the tile name, or the tile plus the pending answer when it is still in flight */
  function withTile(tname, out) { if (out && typeof out.then === 'function') return { tile: tname, pending: out }; return Object.assign({ tile: tname }, out); }
  let auditAt = 0;
  /* @station @audit — the next n facts of the rolling audit, wrapping to the start */
  function auditSlice(all, n) {
    if (n >= all.length) { auditAt = 0; return all; }
    if (auditAt >= all.length) auditAt = 0;
    const out = all.slice(auditAt, auditAt + n); if (out.length < n) out.push.apply(out, all.slice(0, n - out.length));
    auditAt = (auditAt + n) % all.length; return out;
  }

/* @fact @sync @audit — the rest of a tablet's record: its clock, counters and doors (src/station/03-state.js) */
  /* @clock @fact — seeds my clock from the log */
  function seedClock() { log.all().forEach(function (e) { if (e.station === id) clock.adopt(e.hlc); else clock.observe(e.hlc); }); }
  seedClock();
  rebuildVersions();
  if (log.quarantined > 0) noteFailure({ kind: 'persist', what: 'load', error: log.quarantined + ' garbage row(s) quarantined at boot' });

  const station = {
    id: id, name: name, clock: clock,
    get log() { return log; },
    get cursor() { return cursor; }, set cursor(v) { cursor = v; if (!readOnly) log.markCursor(markAt(cursor), hubEpoch); },
    atCursor: atCursor,
    get epoch() { return hubEpoch; }, get readOnly() { return readOnly; }, get halted() { return halted; }, get haltKind() { return haltKind; },
    get access() { return access ? { station: access.station, enrolled: true } : null },
    get accessToken() { return access ? access.token : null; },
    get accessRefused() { return accessRefused; },
    get failures() { return failures.slice(); }, get effectsFailed() { return effectsFailed.slice(); },
    get effectsUnknown() { return effectsUnknown; },
    get tile() { return tile ? Object.assign({}, tile) : null; },
    get lastCommit() { return lastCommit; }, get inFlight() { return inFlight; },
    setTransport(fn) { transport = fn || null; },
    setAccess(token) {
      if (typeof token !== 'string' || !token) return false;
      if (halted && haltKind === 'store') return false;
      access = { station: id, token: token }; accessRefused = null; saveAccessNow(); return true;
    },
    dropUnissuedAccess() {
      if (!access) return false; if (log.outbox(hubEpoch).some(function (e) { return e.station === id; })) return false;
      access = null; accessRefused = null; saveAccessNow(); return true;
    },
    onEffect(fn) { effectHook = fn || null; },
    setEpoch: setEpoch,
    noteHubClock: noteHubClock,
    get refusedOwed() { return refusedStreak.size ? log.outbox(hubEpoch).filter(function (e) { return e.station === id && refusedStreak.has(e.id); }).length : 0; },
    get clockSkew() { return clockSkew(); }, get clockWrong() { return clockGuardMs ? clockWrongWords() : null; },
    mine: mine,

    record(type, key, payload, meta) {
      if (readOnly) throw new Error('station ' + id + ' is read-only: ' + (halted || 'another window holds it'));
      if (!renewLease()) throw new Error('station ' + id + ' is read-only: ' + halted);
      if (!registry.knows(type)) throw new Error('unknown event type "' + type + '" — register it; every delta needs a home');
      const def = registry.typeDef(type); meta = meta || {};
      if (def.validate) { const bad = def.validate(payload || {}); if (bad) throw new Error('invalid ' + type + ': ' + bad); }
      if (def.admit) { const no = def.admit(payload || {}, function (dotted, v) { return registry.heldIn(log.all(), type, dotted, v); }  ); if (no) throw new Error('invalid ' + type + ': ' + no); }
      if (clockGuardMs) { const cw = clockWrongWords(); if (cw) throw new Error('⏰ ' + cw); }
      const e = ev.makeEvent({ type: type, aggregate: def.aggregate, key: key, payload: payload, hlc: clock.now(),
        basedOn: versionByKey[def.aggregate + '|' + String(key)] || null, station: id, actor: meta.actor, at: meta.at });
      log.append(e); checkPersist();
      noteVersion(e);
      if (tile && (meta.actor != null || meta.touch)) { tile.lastTouch = nowMs(); tile.touchedMono = mono(); }
      if (!tile && def.tier === 'immediate' && !meta.defer) commit('event:' + type);
      return e;
    },
    commit: commit,
    openTile(tname) {
      const t = (tileTimeouts[tname] !== undefined) ? tileTimeouts[tname] : (DEFAULT_TILE_TIMEOUTS[tname] !== undefined ? DEFAULT_TILE_TIMEOUTS[tname] : null);
      tile = { name: tname, openedAt: nowMs(), lastTouch: nowMs(), touchedMono: mono(), timeoutMs: (t > 0 ? t : null) }; return station.tile;
    },
    touch() { if (tile) { tile.lastTouch = nowMs(); tile.touchedMono = mono(); } renewLease(); },
    closeTile(why) { const t = tile; tile = null; const tname = t ? t.name : null; return withTile(tname, commit((why || 'home') + (t ? ':' + t.name : ''))); },
    tick() {
      if (readOnly && haltKind === 'lease') {
        if (leaseRefusedAt != null && mono() - leaseRefusedAt < leaseGrant) return null;
        return station.reclaim() ? { reclaimed: true } : null;
      }
      renewLease(); if (readOnly) return null;
      checkPersist();
      if (inFlight && mono() - inFlightSince >= commitTimeoutMs) commit('tick');
      if (!tile || !(tile.timeoutMs > 0)) return null; const idle = mono() - tile.touchedMono; if (idle < tile.timeoutMs) return null; return Object.assign({ timedOut: true, idleMs: idle }, station.closeTile('idle-timeout'));
    },
    retryEffects() {
      if (readOnly || !effectHook || effectsUnknown) return 0;
      if (!renewLease()) return 0;
      if (effectsDirty && !saveEffects()) return 0;
      let n = 0; const list = effectsFailed.slice();
      for (let i = 0; i < list.length; i++) {
        const f = list[i]; const e = log.get(f.id);
        if (!e || !effectRowValid(f)) { effectsFailed = effectsFailed.filter(function (x) { return x.k !== f.k; }); noteFailure({ kind: 'effect', id: f.id, error: 'retry refused: the row names no fact of mine with that effect — dropped' }); continue; }
        if (e.pos == null) continue;
        const row = effectsFailed.find(function (x) { return x.k === f.k; }); if (!row) continue;
        const was = row.error; row.error = 'retrying'; row.ts = nowMs();
        if (!saveEffects()) { row.error = was; return n; }
        if (fire(f.k, e, f.effect, true)) n++;
      }
      saveEffects(); return n;
    },
    close() {
      if (!readOnly) { checkPersist(); const lost = (log.dirty ? 1 : 0) + (log.pending ? log.pending() : 0); if (lost) noteFailure({ kind: 'persist', what: 'close', error: 'CLOSED WITH ' + lost + ' WRITE(S) THE DISK STILL REFUSES — a fact may die with this window' }); }
      try { if (persist && typeof persist.release === 'function') persist.release(nonce); } catch (e) {}
      rehalt('closed', 'this window was closed');
    },
    reclaim() {
      if (!readOnly || haltKind !== 'lease') return false;
      if (!takeLease()) return false;
      const a = loadAccessNow();
      if (a.ok && a.value && a.value.station !== id) { rehalt('store', 'this store belongs to station "' + a.value.station + '", not "' + id + '"'); return false; }
      if (a.ok) { if (a.value) access = a.value; else if (access) accessDirty = true; }
      const unflushed = log.all(), prevFailed = effectsFailed.slice(), prevDone = new Set(effectsDone), prevAttempting = new Map(attempting);
      const fresh = makeLog(persist);
      if (fresh.unreadable) { noteFailure({ kind: 'persist', what: 'load', error: 'reclaim: my log could not be read; staying read-only' }); return false; }
      log = fresh; restoreMark(true);
      let merged = 0; unflushed.forEach(function (e) { if (!log.has(e.id)) { log.append(e); merged++; } else if (e.adopted && !log.get(e.id).adopted) log.markAdopted(e.id); });
      if (hasEffectsStore) {
        loadEffects();
        if (!effectsUnknown && effectsDone.size === 0 && prevDone.size) { prevDone.forEach(function (k) { effectsDone.add(k); }); noteFailure({ kind: 'persist', what: 'effects-load', error: 'reclaim: the effects store came back empty — my done-marks were carried forward' }); effectsDirty = true; }
        prevFailed.forEach(function (f) { if (effectsDone.has(f.k)) return; if (!effectRowValid(f)) return; effectsDone.add(f.k); effectsFailed.push(f); effectsDirty = true; });
        prevAttempting.forEach(function (row, k) { if (effectsDone.has(k)) return; effectsDone.add(k); effectsFailed.push({ k: k, id: row.id, effect: row.effect, error: 'attempted before a lease lapse — outcome unknown; an operator decides', ts: row.ts }); effectsDirty = true; });
      }
      rebuildVersions(); seedClock();
      readOnly = false; halted = null; haltKind = null;
      reconcileRegistry();
      noteFailure({ kind: 'lease', note: 'reclaimed the station; state re-read from the store' + (merged ? '; ' + merged + ' unflushed row(s) merged back' : '') });
      checkPersist();
      return true;
    },
    /* @sync @station */
    witnessMark() { let m = 0; mine().forEach(function (e) { if (witnessed(e) && e.pos > m) m = e.pos; }); return m; },
    ingest(events, head, mark) {
      let added = 0, refused = 0, acked = 0, adopted = 0, lost = 0, holdAt = null;
      if (readOnly || !renewLease()) return { added: 0, refused: 0, acked: 0, adopted: 0, readOnly: true };
      const mineAt = new Map(); if (events && events.length) mine().forEach(function (e) { if (witnessed(e)) mineAt.set(e.pos, e); });
      (events || []).forEach(function (raw) {
        if (readOnly) { refused++; return; }
        let e; try { e = ev.wire(raw); } catch (err) { refused++; noteFailure({ kind: 'ingest-refused', reason: 'not transmissible' }); return; }
        if (e && typeof e === 'object') { delete e.adopted; delete e.everPos; }
        const shape = ev.shapeError(e);
        if (shape || !ev.verify(e)) { refused++; noteFailure({ kind: 'ingest-refused', id: e && e.id, reason: shape || 'content does not match its hash' }); return; }
        const def = registry.typeDef(e.type);
        if (!def || def.aggregate !== e.aggregate || (def.validate && def.validate(e.payload))) {
          refused++; if (Number.isInteger(e.pos) && e.epoch === hubEpoch) unapplied.set(e.pos, { id: e.id, type: e.type });
          noteFailure({ kind: 'ingest-refused', id: e.id, reason: 'not a registered event of that aggregate, or an invalid payload — this station needs the update the hub has' }); return; }
        if (unapplied.size && Number.isInteger(e.pos)) unapplied.delete(e.pos);
        const had = (e.pos != null && e.epoch === hubEpoch) ? mineAt.get(e.pos) : null;
        if (had && had.id !== e.id && log.reoffer(had.id)) { lost++; mineAt.delete(e.pos); }
        clock.observe(e.hlc);
        if (!log.has(e.id)) {
          if (e.station === id) {
            const heldNow = holdEffectsOf(e, 'taken back from the hub: this copy never saw the text go out — it fired before the write was lost, or never; an operator decides (retryEffects)');
            if (heldNow && !saveEffects()) { effectsOf(e).forEach(function (fx) { const k = e.id + '|' + fx; effectsDone.delete(k); effectsFailed = effectsFailed.filter(function (x) { return x.k !== k; }); }); refused++; if (e.pos != null && (holdAt == null || e.pos < holdAt)) holdAt = e.pos; noteFailure({ kind: 'adopt-deferred', id: e.id, reason: effectsUnknown ? 'the effects store is HELD (unreadable) — the fact stays on the hub until an operator resolves it' : 'the effects store refused the hold-mark — the fact stays on the hub until the disk returns' }); return; }
            log.append(e); log.markAdopted(e.id); adopted++; clock.adopt(e.hlc); relistOrphans();
            noteFailure({ kind: 'adopted', id: e.id, note: 'a fact recorded as this station was on the hub but not in my log (a lost write, a restored backup, or another copy of this tablet) — taken back; its texts are listed for an operator' });
          } else { log.append(e); added++; }
          if (e.pos != null && e.epoch != null) log.ack(e.id, e.hash, e.pos, e.epoch);
          return;
        }
        if (log.get(e.id).hash !== e.hash) { refused++; noteFailure({ kind: 'ingest-refused', id: e.id, reason: 'the hub holds a different fact under an id I hold — kept mine, refused theirs; an operator must look' }); return; }
        if (e.pos != null && e.epoch != null) { const r = log.ack(e.id, e.hash, e.pos, e.epoch); if (r.ok && r.newlyWitnessed) acked++; }
      });
      if (Number.isInteger(head) && head >= 0 && !readOnly) mine().forEach(function (e) { if (witnessed(e) && e.pos > head && !(Number.isInteger(mark) && e.pos > mark) && log.reoffer(e.id)) lost++; });
      if (lost) { lostOwed += lost; noteFailure({ kind: 'reoffer', note: lost + ' fact(s) of mine the hub had witnessed are gone from it (its store went back in time) — owed again, and the hub is told' }); }
      checkPersist(); rebuildVersions(); runEffects();
      return { added: added, refused: refused, acked: acked, adopted: adopted, lost: lost, holdAt: holdAt, readOnly: readOnly || undefined };
    },
    project(aggregate) { const agg = registry.aggregate(aggregate); if (!agg) throw new Error('unknown aggregate "' + aggregate + '"'); return agg.fold(log.sorted().filter(function (e) { return e.aggregate === aggregate; })); },
    outbox: function () { return outbox(); }, noteFailure: noteFailure,
    resolveEffects(how) {
      if (!effectsUnknown || readOnly) return false;
      if (how !== 'seed' && how !== 'clear') return false;
      if (!renewLease()) return false;
      if (how === 'seed') { mine().forEach(function (e) { if (!log.everWitnessed(e)) return; effectsOf(e).forEach(function (fx) { effectsDone.add(e.id + '|' + fx); }); }); }
      effectsUnknown = false; const ok = saveEffects(true); if (!ok) effectsUnknown = true; else reconcileRegistry(); return ok;
    },
    /* @station @audit — the whole audit with no argument */
    selfCheck(opts) {
      const all = log.all(), problems = [], ids = new Set(), o = opts || {}, rehash = o.rehash !== false;
      const span = (Number.isInteger(o.rehash) && o.rehash >= 0) ? auditSlice(all, o.rehash) : all;
      if (halted) problems.push('HALTED: ' + halted);
      span.forEach(function (e) {
        if (ids.has(e.id)) problems.push('duplicate event id in my log: ' + e.id); ids.add(e.id);
        if (!registry.knows(e.type)) problems.push('event of unknown type in my log: ' + e.type);
        const shape = ev.shapeError(e);
        if (shape) problems.push('malformed event in my log (' + shape + '): ' + (e && e.id));
        else if (rehash && !ev.verify(e)) problems.push('content does not match its hash (tampered or corrupted): ' + e.id);
      });
      if (!access) problems.push('this device has no hub access — an operator enrolls it; facts are kept and sent after');
      if (accessRefused) problems.push('the hub refused this device: ' + accessRefused);
      if (log.dirty || (log.pending && log.pending() > 0)) problems.push('my log has writes the disk has not taken yet');
      if (accessDirty) problems.push('the access store refused a write');
      if (effectsUnknown) problems.push('effects store unreadable — texts HELD until an operator resolves it');
      if (effectsDirty) problems.push('the effects store refused a write — texts held');
      if (effectsFailed.length) problems.push(effectsFailed.length + ' text(s) failed or outcome unknown — an operator decides (retryEffects)');
      if (orphanFailed.size) problems.push(orphanFailed.size + ' failed text row(s) name facts I do not hold yet');
      refusedStreak.forEach(function (n, fid) { if (n >= REFUSED_STREAK) problems.push('the hub refused ' + fid + ' ' + n + ' times in a row'); });
      if (transportStreak >= REFUSED_STREAK && log.outbox(hubEpoch).some(function (e) { return e.station === id; })) problems.push(transportStreak + ' commits in a row never reached the hub while facts are owed');
      if (log.quarantined > 0) problems.push(log.quarantined + ' garbage row(s) quarantined from my log');
      if (unapplied.size) problems.push(unapplied.size + ' fact(s) from the hub this copy cannot apply yet — it needs the update (reload the page); they are read again after it, never skipped');
      const cwNow = clockGuardMs ? clockWrongWords() : null; if (cwNow) problems.push('⏰ ' + cwNow);
      const own = mine();
      return { ok: problems.length === 0, problems: problems, events: all.length, audited: span.length, mine: own.length, unwitnessed: own.filter(function (e) { return !witnessed(e); }).length,
        failures: failures.length, effectsFailed: effectsFailed.length, effectsUnknown: effectsUnknown, effectsDirty: effectsDirty, orphanEffects: orphanFailed.size,
        persistDirty: !!log.dirty, pending: log.pending ? log.pending() : 0, quarantined: log.quarantined, readOnly: readOnly, halted: halted, haltKind: haltKind, cursor: cursor, epoch: hubEpoch, enrolled: !!access, tileOpen: tile ? tile.name : null, unapplied: unapplied.size };
    }
  };
  return station;
}

module.exports = { makeStation: makeStation, DEFAULT_TILE_TIMEOUTS: DEFAULT_TILE_TIMEOUTS, LEASE_MS: LEASE_MS, COMMIT_TIMEOUT_MS: COMMIT_TIMEOUT_MS, REFUSED_STREAK: REFUSED_STREAK, MAX_BUNDLE: MAX_BUNDLE, CLOCK_GUARD_MS: CLOCK_GUARD_MS };
