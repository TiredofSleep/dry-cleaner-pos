/* @hub @sync @fact — taking facts in, handing them out, and what conflicts (src/hub/02-receive.js) */
  /* @hub @sync @permission — a device's facts, each judged in order */
  function receive(bundle, how) {
    return orRetry(function () { return receiveNow(bundle, how); }, function () { return retryAll(bundle); });
  }
  /* @hub @sync @storage */
  function retryAll(bundle) { const l = bundle && Array.isArray(bundle.events) ? bundle.events : []; return { epoch: epoch, now: hubNow(), eventAcks: l.map(function (x) { return { id: (x && typeof x.id === 'string') ? x.id : null, ok: false, reason: 'storage: the hub could not read its store — retry' }; }) }; }
  /* @hub @sync @permission — the receive itself */
  function receiveNow(bundle, how) {
    const b = (bundle && typeof bundle === 'object') ? bundle : {};
    const dev = deviceOf(b.token);
    const no = accessRefusal(dev, b.token, b.station);
    if (no) { stranded(dev, b); return { epoch: storeUnreadable ? null : epoch, refused: no }; }
    if (!Array.isArray(b.events)) return { epoch: epoch, refused: 'malformed bundle: events is not a list' };
    if (b.events.length > MAX_BUNDLE_IN) return { epoch: epoch, refused: 'bundle too large (' + b.events.length + ' facts; send ' + MAX_BUNDLE_IN + ' or fewer at a time)' };
    if ((alteredUnder === epoch || log.alteredCount()) && !settleAltered()) return retryAll(b);
    if (b.known && typeof b.known === 'object' && !rewindCheck(b.known.epoch, b.known.cursor, dev.station, b.known.at)) return { epoch: epoch, eventAcks: b.events.map(function (x) { return { id: (x && typeof x.id === 'string') ? x.id : null, ok: false, reason: 'storage: the hub could not take its new identity after a restore — retry' }; }) };
    const acks = [], staged = [], stage = [], stagedById = new Map();
    let refused = 0;
    const tNow = hubNow(); noteClock(stage, dev.station, b.sentAt, tNow);
    function no1(id, reason) { refused++; acks.push({ id: (typeof id === 'string' ? id : null), ok: false, reason: reason }); }
    b.events.forEach(function (raw) {
      let e; try { e = ev.wire(raw); } catch (err) { no1(null, 'not transmissible'); return; }
      if (e && typeof e === 'object' && !Array.isArray(e)) { delete e.pos; delete e.epoch; delete e.adopted; delete e.everPos; delete e.hubAt; delete e.damaged; }
      const shape = ev.shapeError(e) || idError(e.id);
      if (shape) { no1(e && e.id, 'malformed: ' + shape); return; }
      const big = tooLarge(e, dev.station); if (big) { stageAlert(stage, big.alert); no1(e.id, big.reason); return; }
      if (!ev.verify(e)) { no1(e.id, 'its content does not match its hash (altered on the way)'); return; }
      if (e.station !== dev.station) { stageAlert(stage, { key: 'wrong-station:' + dev.station, kind: 'wrong-station', station: dev.station, note: 'The device enrolled as "' + dev.station + '" sent a fact claiming station "' + e.station + '". A device writes only as itself; refused.' }); no1(e.id, 'a device writes only as its own station ("' + dev.station + '")'); return; }
      const def = registry.typeDef(e.type);
      if (!def || def.aggregate !== e.aggregate) { stageAlert(stage, { key: 'unregistered:' + e.station + ':' + e.type, kind: 'unregistered', station: e.station, note: 'Station ' + e.station + ' sent a fact of a type this hub does not know ("' + e.type + '"): deploy the hub before the stations. Held on the station, never lost.' }); no1(e.id, 'not a registered event of that aggregate — retry after the hub is updated'); return; }
      if (def.validate) { const bad = def.validate(e.payload || {}); if (bad) { stageAlert(stage, { key: 'invalid-payload:' + e.station + ':' + e.type, kind: 'invalid-payload', station: e.station, note: 'Station ' + e.station + ' sent a ' + e.type + ' this hub judges invalid (' + bad + '). Validators must be widened, never tightened, ahead of the stations.' }); no1(e.id, 'invalid payload: ' + bad); return; } }
      const have = stagedById.get(e.id) || log.hashById(e.id);
      if (have) {
        if (have.hash == null) { log.byId(e.id); no1(e.id, 'storage: the hub\'s own copy of this fact is damaged and is being set aside — retry'); return; }
        if (have.hash === e.hash) { acks.push({ id: e.id, ok: true, hash: e.hash, pos: have.pos, epoch: epoch, replay: true }); return; }
        stageAlert(stage, { key: 'id-collision:' + e.id, kind: 'id-collision', station: e.station, note: 'Two different facts were offered under the id ' + e.id + '. The first stays; the second was refused.' });
        no1(e.id, 'id collision: this hub holds a different fact under that id'); return;
      }
      if (def.admit) { const no = def.admit(e.payload || {}, function (dotted, v) { return log.heldIn(e.type, dotted, v); }  ); if (no) { stageAlert(stage, { key: 'not-admitted:' + e.station + ':' + e.type, kind: 'invalid-payload', station: e.station, note: 'Station ' + e.station + ' sent a NEW ' + e.type + ' the hub does not take (' + no + ') — an out-of-date page; refresh it.' }); no1(e.id, 'invalid payload: ' + no); return; } }
      let why = authority ? authority(e, log, staged, b, readers) : null, told = null;
      if (why && typeof why === 'object') { told = why.alert || null; why = why.refuse || null; }
      if (why) { if (told) stageAlert(stage, told); stageAlert(stage, { key: 'not-allowed:' + e.station + ':' + e.type, kind: 'not-allowed', station: e.station, note: 'Station ' + e.station + ' sent a ' + e.type + ' the hub does not allow: ' + why + '. Held on the station, never admitted. If that tablet is lost or stolen, revoke it.' }); no1(e.id, 'not allowed: ' + why); return; }
      const ahead = aheadOf(e, tNow);
      if (ahead) { stageAlert(stage, { key: 'clock-ahead:' + dev.station + ':' + dayOf(tNow), kind: 'clock-ahead', station: dev.station, note: '⏰ Station ' + dev.station + ' sent facts dated ' + howFar(ahead) + ' AHEAD of the hub\'s clock — that tablet\'s clock is wrong. They were not admitted (held on the tablet, never lost). Set its date and time.' }); no1(e.id, 'clock: this fact is dated ' + howFar(ahead) + ' ahead of the hub — this tablet\'s clock is wrong; set its date and time (the fact is kept on this tablet)'); return; }
      if (told) stageAlert(stage, told);
      e.pos = log.head() + staged.length + 1; e.epoch = epoch; e.hubAt = hubNow();
      staged.push(e); stagedById.set(e.id, e);
      acks.push({ id: e.id, ok: true, hash: e.hash, pos: e.pos, epoch: epoch });
    });
    if (how && how.whole && refused) return { epoch: epoch, now: tNow, eventAcks: acks.map(function (a) { return a.ok && !a.replay ? { id: a.id, ok: false, reason: 'whole: another of them was refused' } : a; }) };
    if (b.lost > 0) stageAlert(stage, { key: 'witness-lost:' + epoch, kind: 'witness-lost', station: dev.station, note: 'Station ' + dev.station + ' re-offered ' + b.lost + ' fact(s) this hub had already witnessed under this same identity: the hub store lost its tail (restored from an old backup?). They are admitted again; check the backups.' });
    countRefused(dev.station, refused);
    if (dev.rescue && !b.more && !refused) { const cr = cursors.get(dev.station); if (cr && cr.strandedOwes) { cr.strandedOwes = 0; cr.strandedMore = false; } }
    if (!staged.length && !stage.length) return { epoch: epoch, eventAcks: acks, now: tNow };
    applyAlerts(stage);
    if (!save(staged)) {
      unapplyAlerts(stage);
      const ids = new Set(staged.map(function (e) { return e.id; }));
      return { epoch: epoch, now: tNow, eventAcks: acks.map(function (a) { return (a.ok && ids.has(a.id)) ? { id: a.id, ok: false, reason: 'storage: the hub could not make it durable — retry' } : a; }) };
    }
    log.admit(staged); tell(stage);
    const touched = {}; staged.forEach(function (e) { touched[e.aggregate] = 1; });
    if (conflictDelayMs) { conflictsLater(Object.keys(touched)); return { epoch: epoch, eventAcks: acks, now: tNow }; }
    checkConflicts(Object.keys(touched));
    return { epoch: epoch, eventAcks: acks, now: tNow };
  }
  /* @hub @fact @audit — what a person must see */
  function checkConflicts(aggs) {
    const found = [];
    aggs.forEach(function (agg) {
      const def = registry.aggregate(agg); if (!def || typeof def.detectConflicts !== 'function') return;
      conflictsOf(agg, def).forEach(function (d) {
        const said = (typeof def.describe === 'function') ? (def.describe(d) || null) : null;
        const kind = (said && said.kind) || (d.kind === 'invalid' ? 'invalid-shift' : d.kind === 'orphan' ? 'orphan-punch' : d.kind === 'suspect' ? 'suspect-shift' : 'dispute');
        const key = agg + ':' + (d.shiftId || '') + ':' + (d.eventId || '') + ':' + (d.closes || []).map(function (c) { return c.id; }).sort().join('+') + ':' + kind + (d.why ? ':' + d.why : '');
        const note = (said && said.note) || (kind === 'invalid-shift' ? 'A shift no longer makes sense (' + d.why + '). A person should review.'
          : kind === 'orphan-punch' ? 'A human punch fits no shift (' + (d.type || 'close') + ' for ' + d.empId + ' at ' + new Date(d.at).toISOString() + '). That time is on no shift; a person should review.'
          : kind === 'suspect-shift' ? 'A shift looks wrong (' + d.why + '). A person should review.'
          : 'Two human facts disagree. BOTH are retained and applied in order; the later-applied is the current value. A person should review.');
        stageAlert(found, { key: key, kind: kind, aggregate: agg, detail: d, note: note });
      });
    });
    if (found.length) { applyAlerts(found); save(); tell(found); }
    return found.length;
  }
  /* @hub @fold @audit — one aggregate's conflicts over ITS facts */
  function conflictsOf(agg, def) {
    if (!def.detectConflicts.length) return def.detectConflicts();
    if (!(def.inc && NOTES_ONLY.test(String(def.detectConflicts)) && proj.follows(agg))) return def.detectConflicts(log.ofAgg(agg, 0));
    return proj.notes(agg).map(function (d) { return structuredClone(d); });
  }
  /* @hub @fact @audit — a busy floor's receives coalesced into ONE check per aggregate a few seconds later, off the answer's path */
  function conflictsLater(aggs) {
    aggs.forEach(function (a) { conflictPending.add(a); });
    if (conflictTimer) return;
    conflictTimer = setTimeout(function () { conflictTimer = null; try { flushConflicts(); } catch (e) { warnings.push('the conflict check stopped: ' + String((e && e.message) || e)); } }, Math.max(conflictDelayMs, 10 * lastCheckMs));
    if (conflictTimer && conflictTimer.unref) conflictTimer.unref();
  }
  /* @hub @audit — run the checks that are waiting, now */
  function flushConflicts() { if (conflictTimer) { clearTimeout(conflictTimer); conflictTimer = null; } const aggs = Array.from(conflictPending); conflictPending.clear(); if (!aggs.length) return 0; const t0 = Date.now(), n = checkConflicts(aggs); lastCheckMs = Date.now() - t0; return n; }
  /* @hub @fold @proof — every fact at once, frozen, in a fresh list */
  function facts() { return log.all(); }
  /* @hub — the newest position of each named aggregate's facts */
  function aggHead(aggs) { return [].concat(aggs).map(function (a) { return log.aggHead(a); }).join(','); }

  /* @hub @sync @fact @backup — RESEED */
  function reseed(events, meta) {
    if (storeUnreadable) return { refused: 'the hub cannot read its store — nothing is admitted until an operator restores it', admitted: 0, held: 0, rejected: [] };
    if ((alteredUnder === epoch || log.alteredCount()) && !settleAltered()) return { refused: 'the hub is setting a damaged row aside — try again', admitted: 0, held: 0, rejected: [] };
    const out = { admitted: 0, held: 0, rejected: [] }, staged = [], stagedById = new Map();
    (Array.isArray(events) ? events : []).forEach(function (raw) {
      const no1 = function (id, reason) { if (out.rejected.length < 200) out.rejected.push({ id: (typeof id === 'string' ? id : null), reason: reason }); };
      let e; try { e = ev.wire(raw); } catch (err) { no1(null, 'not transmissible'); return; }
      if (e && typeof e === 'object' && !Array.isArray(e)) { delete e.pos; delete e.epoch; delete e.adopted; delete e.everPos; delete e.hubAt; delete e.damaged; }
      const shape = ev.shapeError(e) || idError(e.id); if (shape) { no1(e && e.id, 'malformed: ' + shape); return; }
      if (!ev.verify(e)) { no1(e.id, 'its content does not match its hash (altered)'); return; }
      if (!goodStationId(e.station)) { no1(e.id, 'no station a device could be enrolled as'); return; }
      const def = registry.typeDef(e.type);
      if (!def || def.aggregate !== e.aggregate) { no1(e.id, 'not a registered event of that aggregate'); return; }
      if (def.validate) { const bad = def.validate(e.payload || {}); if (bad) { no1(e.id, 'invalid payload: ' + bad); return; } }
      const have = stagedById.get(e.id) || log.hashById(e.id);
      if (have) { if (have.hash === e.hash) out.held++; else no1(e.id, 'id collision: this hub holds a different fact under that id'); return; }
      e.pos = log.head() + staged.length + 1; e.epoch = epoch; e.hubAt = hubNow(); staged.push(e); stagedById.set(e.id, e);
    });
    out.refusedCount = (Array.isArray(events) ? events.length : 0) - out.held - staged.length;
    if (!staged.length) return out;
    const by = String((meta && meta.by) || 'operator').slice(0, 80), stations = {}; staged.forEach(function (e) { stations[e.station] = (stations[e.station] || 0) + 1; });
    const stage = []; stageAlert(stage, { key: 'reseeded:' + epoch + ':' + (log.head() + staged.length), kind: 'reseeded', note: by + ' put back ' + staged.length + ' fact(s) this hub did not hold, from a copy (' + Object.keys(stations).map(function (s) { return s + ' ' + stations[s]; }).join(', ') + '); each was checked by its hash. ' + out.held + ' were already here.' });
    applyAlerts(stage);
    if (!save(staged)) { unapplyAlerts(stage); return { refused: 'storage: the hub could not make it durable — retry', admitted: 0, held: out.held, rejected: out.rejected }; }
    log.admit(staged); tell(stage); out.admitted = staged.length; return out;
  }

  /* @hub @sync — what a device has not seen, after its cursor */
  function pull(token, cursor, knownEpoch, limit, at, info) {
    return orRetry(function () { return pullNow(token, cursor, knownEpoch, limit, at, info); }, function () { return { epoch: epoch, refused: 'storage: the hub could not read its store — retry' }; });
  }
  /* @hub @sync — the pull itself */
  function pullNow(token, cursor, knownEpoch, limit, at, info) {
    if (info === undefined && at && typeof at === 'object') { info = at; at = undefined; }
    const dev = deviceOf(token);
    const no = accessRefusal(dev, token, null);
    if (no) return { epoch: storeUnreadable ? null : epoch, refused: no };
    if ((alteredUnder === epoch || log.alteredCount()) && !settleAltered()) return { epoch: epoch, refused: 'storage: the hub is setting a damaged row aside — retry' };
    if (!rewindCheck(knownEpoch, cursor, dev.station, at)) return { epoch: epoch, refused: 'storage: the hub could not take its new identity after a restore — retry' };
    const from = (knownEpoch === epoch && Number.isInteger(cursor) && cursor > 0) ? cursor : 0;
    const max = Math.max(1, Math.floor(Math.min(PULL_MAX, Number(limit) || PULL_MAX)));
    const events = pullSlice(log.after(from, max));
    const upTo = events.length ? events[events.length - 1].pos : from;
    note(dev.station, upTo);
    const tNow = hubNow(); pullInfo(dev.station, info, tNow);
    return { epoch: epoch, from: from, events: events, head: log.head(), more: events.length > 0 && upTo < log.head(), now: tNow };
  }
  /* @sync @clock @station — what a tablet says about itself when it pulls */
  function pullInfo(station, info, now) {
    buildNote(station, info, now);
    if (!info || typeof info !== 'object' || Array.isArray(info)) return;
    scopeNote(station, info.scope);
    const st = []; noteClock(st, station, info.sentAt, now); st.forEach(raise);
  }
  /* @store @station @hub */
  function scopeNote(station, scope) {
    if (!(scope === 'all' || (Number.isInteger(scope) && scope >= 1 && scope <= 99))) return;
    const c = cursors.get(station) || { cursor: 0, at: 0, refused: 0, refusedLast: 0 };
    if (c.scope !== scope) { c.scope = scope; cursors.set(station, c); save(); }
  }
  /* @store @station @hub */
  function scopeOf(station) { const c = cursors.get(station); return c && c.scope != null ? c.scope : undefined; }
  const BUILDS = require('./buildwatch').kit({ Date: { now: function () { return hubNow(); } } });
  /* @sync @startup @hub */
  function buildNote(station, info, now) {
    const rev = typeof opts.build === 'function' ? String(opts.build() || '') : ''; if (!rev || NO_BAND.indexOf(station) >= 0) return;
    const i = (info && typeof info === 'object' && !Array.isArray(info)) ? info : {}, c = cursors.get(station) || { cursor: 0, at: 0, refused: 0, refusedLast: 0 };
    const d = Object.assign({}, c.page || {}); d.appRev = typeof i.build === 'string' ? i.build.slice(0, 40) : ''; d.lastSeen = now;
    if (Number(i.pageAt) > 0) d.pageAt = Number(i.pageAt); if (typeof i.persist === 'string') d.persist = i.persist.slice(0, 80);
    BUILDS.buildVerdict(d, rev, []); c.page = d; cursors.set(station, c);
  }
  /* @hub @sync — a station's read cursor, moved forward only and stamped with when it last pulled */
  function note(st, c) { const cur = cursors.get(st) || { cursor: 0, at: 0, refused: 0, refusedLast: 0 }; cur.cursor = Math.max(Number(c) || 0, cur.cursor || 0); cur.at = hubNow(); cursors.set(st, cur); }

  /* @hub @sync @fact — every admitted fact after a position, each a copy */
  function changesSince(pos) { return factsBetween(pos, log.head()); }
  /* @hub @fact — the admitted facts with these ids, as copies */
  function get(ids) { return (ids || []).map(function (id) { return log.byId(id); }).filter(Boolean).map(clone); }
  /* @hub @fact @station — every admitted fact one station wrote, as copies */
  function eventsOf(st) { const out = []; log.each(0, log.head(), function (e) { if (e.station === st) out.push(clone(e)); }); return out; }
  /* @hub @station — every station the hub ever enrolled a device for, revoked ones included, sorted */
  function stationsKnown() { const s = new Set(); devices.forEach(function (d) { s.add(d.station); }); return Array.from(s).sort(); }
  /* @hub @sync @fact — where one fact stands */
  function status(id) {
    const e = log.byId(id); if (!e) return null;
    const live = stationsKnown().filter(function (s) { return enrolled(s); });
    const seenBy = live.filter(function (s) { return s === e.station || ((cursors.get(s) || {}).cursor || 0) >= e.pos; });
    const missingFrom = live.filter(function (s) { return seenBy.indexOf(s) < 0; });
    return { id: id, station: e.station, hash: e.hash, pos: e.pos, epoch: epoch, seenBy: seenBy, missingFrom: missingFrom, complete: missingFrom.length === 0 };
  }
  /* @hub @sync @station @admin — every station at a glance for Admin → Devices */
  function watch() {
    const stations = Object.create(null), sent = log.sent();
    stationsKnown().forEach(function (st) {
      const c = cursors.get(st) || { cursor: 0, at: 0, refused: 0, refusedLast: 0 };
      stations[st] = { enrolled: enrolled(st), revoked: !enrolled(st), cursor: c.cursor || 0, behind: Math.max(0, log.head() - (c.cursor || 0)), lastPull: c.at || 0, refused: c.refused || 0, refusedLast: c.refusedLast || 0, facts: sent.get(st) || 0 };
      if (c.clockAt) { stations[st].clockSkew = c.clockSkew || 0; stations[st].clockAt = c.clockAt; stations[st].clockWrong = Math.abs(c.clockSkew || 0) > clockSkewMs; }
      if (c.page) Object.assign(stations[st], { appRev: c.page.appRev || '', pageAt: c.page.pageAt || 0, lastSeen: c.page.lastSeen || 0, oldBuild: !!c.page.oldBuild, oldBuildWhy: c.page.oldBuildWhy || '', updatingSince: c.page.updatingSince || 0, persist: c.page.persist || '' });
      if (c.scope != null) stations[st].scope = c.scope;
      if (c.strandedOwes) { stations[st].strandedOwes = c.strandedOwes; stations[st].strandedMore = !!c.strandedMore; stations[st].strandedAt = c.strandedAt || 0; }
      devices.forEach(function (d) { if (d.station === st && d.rescue && !d.revoked && !rescueOver(d)) stations[st].rescueUntil = Math.max(stations[st].rescueUntil || 0, d.until); });
    });
    const live = Object.keys(stations).filter(function (s) { return stations[s].enrolled; });
    return { epoch: storeUnreadable ? null : epoch, head: log.head(), events: log.count(), stations: stations,
      laggards: live.filter(function (s) { return stations[s].behind > 0; }),
      refusing: live.filter(function (s) { return stations[s].refusedLast > 0; }),
      revoked: Object.keys(stations).filter(function (s) { return stations[s].revoked; }),
      alerts: alerts.length, persistError: persistError, storeUnreadable: storeUnreadable, quarantinedRows: quarantinedRows, warnings: warnings.slice() };
  }

  const api = { receive: receive, pull: pull, enroll: enroll, revoke: revoke, enrolled: enrolled, deviceOf: deviceOf, allowedDevice: allowedDevice, handInDevice: handInDevice, stationTrust: stationTrust, bandOf: bandOf, note: note, changesSince: changesSince, get: get, eventsOf: eventsOf, status: status, watch: watch, takeNewEpoch: takeNewEpoch, reseed: reseed, factsBetween: factsBetween, retrySave: retrySave };
  api.facts = facts; api.aggHead = aggHead; api.flushConflicts = flushConflicts;
  api.readings = Object.freeze({ view: opts.sharedViews !== false ? proj.view : function (agg) { return registry.aggregate(agg).fold(log.ofAgg(agg, 0)); }, each: log.each, eachOf: log.eachOf, ofAgg: log.ofAgg, ofTypes: log.ofTypes, back: log.back, naming: log.naming,
    has: function (id) { return !!log.hashById(id); }, head: log.head, gen: log.gen });
  api.hashesAfter = log.hashes; api.wholeReads = log.wholeReads; api.followed = proj.followed;
  api.scopeOf = scopeOf;
  api.callerOf = callerOf;
  if (opts.sharedViews !== false) { api.view = proj.view; api.viewStats = proj.stats; }
  Object.defineProperties(api, {
    alerts: { get: function () { return clone(alerts); }, enumerable: true },
    warnings: { get: function () { return warnings.slice(); }, enumerable: true },
    master: { get: function () { return log.all().map(clone); }, enumerable: true },
    head: { get: function () { return log.head(); }, enumerable: true },
    epoch: { get: function () { return storeUnreadable ? null : epoch; }, enumerable: true },
    stations: { get: function () { return stationsKnown(); }, enumerable: true },
    persistError: { get: function () { return persistError; }, enumerable: true },
    readError: { get: function () { return readError(); }, enumerable: true },
    persistErrorSince: { get: function () { return persistSince; }, enumerable: true },
    storeUnreadable: { get: function () { return storeUnreadable; }, enumerable: true }
  });
  return api;
}

module.exports = { RESCUE_MS: RESCUE_MS, makeHub: makeHub, MAX_BUNDLE_IN: MAX_BUNDLE_IN, PULL_MAX: PULL_MAX, tokenHash: tokenHash, ALERT_KEEP: ALERT_KEEP, STRANGER_EVERY_MS: STRANGER_EVERY_MS, FACT_MAX: FACT_MAX, PULL_BYTES: PULL_BYTES, CLOCK_SKEW_MS: CLOCK_SKEW_MS, howFar: howFar };
