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

