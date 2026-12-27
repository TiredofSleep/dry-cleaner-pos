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
