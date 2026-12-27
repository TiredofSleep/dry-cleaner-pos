/* @hub @sync @permission — the hub's record: tablets, their keys, and saving (src/hub/01-keys-and-start.js) */
'use strict';
const crypto = require('crypto');
const registry = require('../core/registry');
const ev = require('../core/event');
const factlog = require('./factlog');
const projections = require('./projections');
const NOTES_ONLY = /^function\s*[\w$]*\s*\(\s*([\w$]+)\s*\)\s*\{\s*return\s+fold\(\s*\1\s*\)\.notes;?\s*\}$/;

const MAX_BUNDLE_IN = 1000;
const PULL_MAX = 1000;
const ALERT_KEEP = 1000;
const STRANGER_EVERY_MS = 60000;
const FACT_MAX = 256 * 1024;
const PULL_BYTES = 2 * 1024 * 1024;
const RESCUE_MS = 24 * 3600 * 1000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;
/* @hub — a deep copy through JSON, so an answer never shares an object with the hub's own state */
function clone(o) { return JSON.parse(JSON.stringify(o)); }
/* @sync @clock — how far, in words a person reads on an alert or a tablet */
function howFar(ms) { const a = Math.abs(Number(ms) || 0); return a >= 86400000 ? (a / 86400000).toFixed(1) + ' days' : a >= 3600000 ? (a / 3600000).toFixed(1) + ' hours' : Math.round(a / 60000) + ' minutes'; }
/* @hub @sync — a new identity for the hub's record */
function newEpoch() { return 'hub-' + Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex'); }
/* @hub @permission */
function tokenHash(t) { return crypto.createHash('sha256').update(String(t), 'utf8').digest('hex'); }
/* @hub @station — a station id the hub accepts */
function goodStationId(s) { return typeof s === 'string' && s.length > 0 && s.length <= 64 && s.indexOf('/') < 0; }

/* @hub @storage @error */
function markedReads(reads, ok) { const out = {}; Object.keys(reads).forEach(function (k) { out[k] = typeof reads[k] !== 'function' ? reads[k] : function () { try { const a = reads[k].apply(reads, arguments); ok(); return a; } catch (e) { try { e.storeRead = true; } catch (x) {} throw e; } }; }); return out; }

/* @hub @fact @storage — why the store could not keep a fact under this id, or null */
function idError(id) { return id.indexOf('\0') >= 0 || !id.isWellFormed() ? 'its id holds a character the store cannot keep' : null; }

/* @hub @sync @storage — the one authority */
function makeHub(opts) {
  opts = opts || {};
  const notify = opts.notify || function () {};
  const hubNow = opts.now || Date.now;
  const persist = opts.persist || null;
  const authority = typeof opts.authority === 'function' ? opts.authority : null;
  let epoch = opts.epoch || null;
  const devices = new Map();
  const cursors = new Map();
  const alerts = [], alertKeys = new Set(), warnings = [];
  let persistError = null, storeUnreadable = null, quarantinedRows = 0, readTrouble = null;
  let stranger = null, strangerToldAt = 0;
  const factMax = opts.factMax > 0 ? opts.factMax : FACT_MAX, pullBytes = opts.pullBytes > 0 ? opts.pullBytes : PULL_BYTES;
  const sizes = new WeakMap();
  /* @hub @sync */
  function bytesOf(e) { let n = sizes.get(e); if (n == null) { n = Buffer.byteLength(JSON.stringify(e), 'utf8'); sizes.set(e, n); } return n; }
  const fileReads = persist && persist.reads && typeof persist.reads.loadMeta === 'function' ? markedReads(persist.reads, function () { readTrouble = null; }) : null;
  const logOver = function (reads) { return factlog.factLog(reads, { epoch: function () { return epoch; }, altered: function () { rowAltered(); } }); };
  let log = logOver(fileReads || factlog.listReads());
  let proj = projections.projectionsFor(log);
  const readers = opts.sharedViews !== false ? { live: proj.live, view: proj.view, state: proj.state } : null;
  let conflictTimer = null, lastCheckMs = 0; const conflictPending = new Set();
  const conflictDelayMs = (Number(opts.conflictDelayMs) > 0) ? Number(opts.conflictDelayMs) : 0;

  /* @hub @storage — what one save hands the store */
  function snapshot(more) {
    const s = { epoch: epoch, head: more.length ? more[more.length - 1].pos : log.head(), devices: Array.from(devices.entries()), cursors: Array.from(cursors.entries()), alerts: alerts, alertKeys: Array.from(alertKeys) };
    if (log.withMore) s.master = log.withMore(more); else { s.facts = more; if (alteredUnder === epoch) s.keepMarked = true; }
    return s;
  }
  /* @hub @storage — one save of the hub's state and the facts it is about to take */
  function saveOnce(more) {
    if (alerts.length > ALERT_KEEP) alerts.splice(0, alerts.length - ALERT_KEEP);
    if (!(persist && typeof persist.save === 'function')) return true;
    if (storeUnreadable) return false;
    try {
      const res = persist.save(snapshot(more || []));
      if (res && typeof res.then === 'function') { persistError = 'persist.save returned a Promise — the hub needs a SYNCHRONOUS store; durability before witness cannot wait on a callback'; return false; }
      if (res === false) { persistError = 'persist.save returned false'; return false; }
      persistError = null; return true;
    } catch (err) { persistError = String((err && err.message) || err); return false; }
  }
  let persistSince = null;
  /* @hub @storage @error */
  function save(more) {
    const ok = saveOnce(more);
    if (!ok && persistError && persistSince == null) { persistSince = hubNow(); try { console.error('  ⛔ the hub store refused a write: ' + persistError); } catch (e) {}
      try { notify({ key: 'store-refusing:' + persistSince, kind: 'store-refusing', ts: persistSince, note: 'The hub could not save (' + persistError + '). The tablets keep their own work and retry, but nothing reaches the other counters and the hub\'s automatic work waits until the store takes writes again. Check the disk.' }); } catch (e) {} }
    else if (ok && persistSince != null) { const was = persistSince; persistSince = null; try { notify({ key: 'store-recovered:' + hubNow(), kind: 'store-recovered', ts: hubNow(), note: 'The hub store takes writes again (it refused them from ' + new Date(was).toISOString() + ').' }); } catch (e) {} }
    return ok;
  }
  /* @hub @storage */
  function retrySave() { if (storeUnreadable) return false; if (!persistError) return true; return save(); }
  let alteredTimer = null, alteredUnder = null;
  /* @hub @storage @error — the store could not be read just now */
  function readFailed(e) {
    const now = hubNow(), why = String((e && e.message) || e); readTrouble = why;
    try { console.error('  ⛔ the hub store could not be read: ' + why); } catch (x) {}
    raise({ key: 'store-read-failed:' + Math.floor(now / 3600000), kind: 'store-refusing', note: 'The hub could not read its store (' + why + '). The tablets keep their own work and retry. Check the disk; if this comes back, restore the newest good copy (v2/SETUP.md).' });
  }
  /* @hub @storage @error — why the store cannot be read now, or null */
  function readError() { if (readTrouble) { const why = readTrouble; try { log.hashes(0, log.head(), 1); } catch (e) { readTrouble = why; } } return readTrouble; }
  /* @hub @storage @error — run one request */
  function orRetry(run, retry) { try { return run(); } catch (e) { if (!e || !e.storeRead) throw e; readFailed(e); return retry(); } }
  /* @hub @storage @error — a row read just now no longer matches its own hash */
  function rowAltered() { if (alteredTimer) return; alteredTimer = setImmediate(function () { alteredTimer = null; try { orRetry(settleAltered, function () { return false; }); } catch (e) { warnings.push('a damaged row could not be set aside: ' + String((e && e.message) || e)); } }); if (alteredTimer.unref) alteredTimer.unref(); }
  /* @hub @storage @sync — the altered rows leave the record and the hub takes a new identity, so any tablet that still holds them offers them again */
  function settleAltered() {
    const n = log.takeOut(); if (n) { quarantinedRows += n; alteredUnder = epoch; }
    if (alteredUnder !== epoch) return true;
    return !!takeNewEpoch('store-inconsistent', 'The hub store holds ' + quarantinedRows + ' row(s) that no longer match their own hash (changed where they lie). They were set aside, never served.');
  }
  /* @hub @error — each alert told out as a copy */
  function tell(list) { list.forEach(function (a) { try { notify(clone(a)); } catch (e) {} }); }
  /* @hub @error — stages an alert once */
  function stageAlert(stage, a) { if (alertKeys.has(a.key) || stage.some(function (x) { return x.key === a.key; })) return; stage.push(Object.assign({ ts: hubNow() }, a)); }
  /* @hub @error — staged alerts join the kept list, and their keys stop a repeat */
  function applyAlerts(stage) { stage.forEach(function (a) { alertKeys.add(a.key); alerts.push(a); }); }
  /* @hub @error — staged alerts taken back out when the save that should have kept them failed */
  function unapplyAlerts(stage) { stage.forEach(function (a) { alertKeys.delete(a.key); const i = alerts.indexOf(a); if (i >= 0) alerts.splice(i, 1); }); }
  /* @hub @error — one alert staged, saved, then told */
  function raise(a) { const st = []; stageAlert(st, a); if (!st.length) return; applyAlerts(st); if (save()) tell(st); else unapplyAlerts(st); }

  /* @hub @storage @startup */
  function readNothing(e, epoch0) { epoch = epoch0; quarantinedRows = 0; const none = logOver(factlog.listReads()); log = none; proj = projections.projectionsFor(none); storeUnreadable = 'the hub store could not be read (' + String((e && e.message) || e) + ')';
    alerts.push({ key: 'store-unreadable', kind: 'store-unreadable', ts: hubNow(), note: storeUnreadable + ' — this hub witnesses nothing and overwrites nothing until an operator restores it.' }); alertKeys.add('store-unreadable'); }
  (function load() {
    if (!(persist && typeof persist.load === 'function')) return;
    let st; const epoch0 = epoch;
    try { st = fileReads ? fileReads.loadMeta() : persist.load(); }
    catch (e) { readNothing(e, epoch0); return; }
    if (st == null) return;
    if (typeof st !== 'object' || Array.isArray(st)) { storeUnreadable = 'the hub store is not a snapshot'; alerts.push({ key: 'store-unreadable', kind: 'store-unreadable', ts: hubNow(), note: storeUnreadable + ' — witnessing nothing; nothing was overwritten.' }); alertKeys.add('store-unreadable'); return; }
    let consistent = true;
    epoch = (typeof st.epoch === 'string' && st.epoch) ? st.epoch : epoch;
    if (fileReads) {
      try { quarantinedRows = log.boot(proj.prime); proj.primed(); }
      catch (e) { readNothing(e, epoch0); return; }
    } else {
      const list = [], ids = new Set();
      (Array.isArray(st.master) ? st.master : []).forEach(function (e) {
        const pos = e ? Number(e.pos) : NaN;
        if (!e || !ev.verify(e) || ids.has(e.id) || !Number.isInteger(pos) || pos < 1) { quarantinedRows++; return; }
        const own = Object.isFrozen(e) ? Object.assign({}, e) : e; own.pos = pos; own.epoch = epoch; list.push(own); ids.add(own.id);
      });
      list.sort(function (a, b) { return a.pos - b.pos; }); log.admit(list);
      if (new Set(list.map(function (e) { return e.pos; })).size !== list.length) consistent = false;
    }
    if (quarantinedRows || (Number(st.head) || 0) !== log.head()) consistent = false;
    (Array.isArray(st.devices) ? st.devices : []).forEach(function (p) { if (Array.isArray(p) && typeof p[0] === 'string' && p[1] && goodStationId(p[1].station)) devices.set(p[0], { station: p[1].station, at: Number(p[1].at) || 0, by: p[1].by || null, revoked: p[1].revoked || null, rescue: p[1].rescue ? true : undefined, until: Number(p[1].until) || undefined }); });
    (Array.isArray(st.alerts) ? st.alerts : []).forEach(function (a) { if (a && typeof a.key === 'string') alerts.push(a); });
    (Array.isArray(st.alertKeys) ? st.alertKeys : []).forEach(function (k) { if (typeof k === 'string') alertKeys.add(k); });
    if (consistent) (Array.isArray(st.cursors) ? st.cursors : []).forEach(function (p) { if (Array.isArray(p) && typeof p[0] === 'string' && p[1]) cursors.set(p[0], p[1]); });
    if (!consistent) {
      const old = epoch; epoch = newEpoch(); log.restamp(epoch);
      alerts.push({ key: 'store-inconsistent:' + epoch, kind: 'store-inconsistent', ts: hubNow(), note: 'The hub store was damaged or partial (' + quarantinedRows + ' row(s) quarantined). This hub took a new identity (' + epoch + ', was ' + old + ') so every station re-offers what it holds; nothing is lost that any station still has.' }); alertKeys.add('store-inconsistent:' + epoch);
    }
  })();
  stranger = alerts.filter(function (a) { return a.key === 'unknown-device'; })[0] || null;
  if (!epoch && !storeUnreadable) epoch = newEpoch();
  if (!storeUnreadable && !save() && persist) warnings.push('the store refused the first save: ' + persistError);
  tell(alerts.filter(function (a) { return a.key === 'store-unreadable' || String(a.key).indexOf('store-inconsistent:') === 0; }));

  /* @hub @station @identity — the live devices enrolled as one station */
  function activeDevices(station) { const out = []; devices.forEach(function (d, h) { if (d.station === station && !d.revoked && !rescueOver(d)) out.push(h); }); return out; }
  /* @sync @station @identity — a replaced tablet's hand-in window */
  function rescueOver(d) { return !!(d && d.until && hubNow() > d.until); }
  /* @hub @station @identity @permission — an operator makes a device this station */
  function enroll(station, meta) {
    if (!goodStationId(station)) throw new Error('enroll: a station id is a non-empty string without "/"');
    if (storeUnreadable) return null;
    const token = crypto.randomBytes(24).toString('hex'), h = tokenHash(token), now = hubNow();
    const rescue = !!(meta && meta.rescue);
    const replaced = rescue ? [] : activeDevices(station);
    replaced.forEach(function (x) { devices.get(x).revoked = now; });
    devices.set(h, rescue ? { station: station, at: now, by: (meta && meta.by) || null, revoked: null, rescue: true, until: now + RESCUE_MS } : { station: station, at: now, by: (meta && meta.by) || null, revoked: null });
    if (!save()) { devices.delete(h); replaced.forEach(function (x) { devices.get(x).revoked = null; }); return null; }
    return token;
  }
  /* @hub @station @identity @permission — an operator ends a station's access */
  function revoke(station) {
    const live = activeDevices(station); if (!live.length) return 0;
    const now = hubNow(); live.forEach(function (x) { devices.get(x).revoked = now; });
    if (!save()) { live.forEach(function (x) { devices.get(x).revoked = null; }); return 0; }
    return live.length;
  }
  /* @hub @station @identity — whether any live device is enrolled as this station */
  function enrolled(station) { return activeDevices(station).length > 0; }
  const NO_BAND = ['v1-shadow', 'hub-services'];
  /* @hub @station @order — a station that takes no order-number band */
  const noBand = function (station) { return NO_BAND.indexOf(station) >= 0 || /^scriptdesk/i.test(String(station || '')); };
  /* @hub @station @order — a tablet's order-number band, 1 to 9 by first enrolment and kept across a re-enrolment */
  function bandOf(station) {
    const first = new Map(); devices.forEach(function (d) { if (noBand(d.station)) return; const t = first.get(d.station); if (t == null || d.at < t) first.set(d.station, d.at); });
    const order = Array.from(first.entries()).sort(function (a, b) { return (a[1] - b[1]) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0); }).map(function (x) { return x[0]; });
    const i = order.indexOf(station); return i >= 0 && i < 9 ? i + 1 : 0;
  }
  /* @hub @identity @permission — the enrolled device a token belongs to, found by its hash */
  function deviceOf(token) { return (typeof token === 'string' && token) ? (devices.get(tokenHash(token)) || null) : null; }
  /* @hub @identity @permission — THE ONE DEVICE CHECK */
  function allowedDevice(token) { const d = deviceOf(token); return (d && !d.revoked && !rescueOver(d) && !d.rescue) ? d : null; }
  /* @hub @identity @permission @sync */
  function handInDevice(token) { const d = deviceOf(token); return (d && !d.revoked && !rescueOver(d)) ? d : null; }
  /* @hub @station @identity */
  function stationTrust(station, hubAt) {
    const at = +hubAt || 0; let live = false, revokedSince = false, rescueAt = false;
    devices.forEach(function (d) { if (!d || d.station !== station) return;
      if (d.rescue) { if (at && at >= (+d.at || 0) && at <= (+d.until || 0) && !(d.revoked && d.revoked <= at)) rescueAt = true;     if (d.revoked && d.revoked >= at) revokedSince = true; return; }
      if (d.revoked) { if (!at || d.revoked >= at) revokedSince = true; } else live = true; });
    return { live: live, revokedSince: revokedSince, rescueAt: rescueAt };
  }
  const deviceNo = new WeakMap(); let devicesNumbered = 0;
  /* @hub @identity @watchdog — WHO IS CALLING, for the tablets' watch only */
  function callerOf(token) { const d = deviceOf(token); if (!d) return null; if (!deviceNo.has(d)) deviceNo.set(d, ++devicesNumbered); return { station: d.station, device: d.station + '#' + deviceNo.get(d), allowed: !d.revoked && !rescueOver(d) }; }
  /* @hub @permission — why this device may not send, or null */
  function accessRefusal(dev, token, claimed) {
    if (storeUnreadable) return 'the hub cannot read its store — nothing is witnessed until an operator restores it';
    if (!dev) { strangerKnocked(claimed, token); return 'this device is not enrolled at the hub (no valid access token) — an operator enrolls it'; }
    if (rescueOver(dev)) return 'this tablet\'s time to hand in its offline work is over — an operator gives it another reconnect code, or retires it';
    if (dev.revoked) { raise({ key: 'revoked-use:' + dev.station, kind: 'revoked-use', station: dev.station, note: 'A device whose access to station "' + dev.station + '" was revoked tried to send. Nothing was admitted.' }); return 'this device\'s access to station "' + dev.station + '" was revoked — an operator enrolls a replacement'; }
    return null;
  }
  /* @hub @permission — a device this hub never enrolled knocked */
  function strangerKnocked(claimed, token) {
    const now = hubNow(), name = goodStationId(claimed) ? claimed.replace(/[\u0000-\u001f\u007f]/g, '?') : '?', first = !stranger;
    if (first) { stranger = { key: 'unknown-device', kind: 'unknown-device', ts: now, station: null, n: 0, firstAt: now }; alertKeys.add(stranger.key); }
    stranger.n++; stranger.lastAt = now; stranger.lastName = name;
    stranger.note = stranger.n + ' call(s) from devices this hub never enrolled (the last called itself "' + name + '" and presented ' + (token ? 'an access token this hub never issued' : 'no access token') + '). Nothing any of them sent was admitted. An operator enrolls a new device.';
    if (!first && now - strangerToldAt < STRANGER_EVERY_MS) return;
    strangerToldAt = now;
    const i = alerts.indexOf(stranger); if (i < 0 || i !== alerts.length - 1) { if (i >= 0) alerts.splice(i, 1); alerts.push(stranger); }
    if (save()) tell([stranger]);
  }
  /* @hub @sync @error */
  function tooLarge(e, station) {
    const n = Buffer.byteLength(JSON.stringify(e), 'utf8'); if (n <= factMax) return null;
    const what = String(e.type).slice(0, 60), kb = Math.round(factMax / 1024);
    return { reason: 'too large: a fact is at most ' + kb + ' KB and this ' + what + ' is ' + Math.ceil(n / 1024) + ' KB — held on the station, never admitted',
      alert: { key: 'too-large:' + station, kind: 'too-large', station: station, note: 'Station ' + station + ' sent a ' + what + ' of ' + Math.ceil(n / 1024) + ' KB; a fact is at most ' + kb + ' KB. Refused and held on that tablet. A tablet that keeps sending these is broken or not ours: check it, or revoke it.' } };
  }
  /* @hub @sync */
  function pullSlice(page) {
    const out = []; let bytes = 0;
    for (let j = 0; j < page.length; j++) { const n = bytesOf(page[j]); if (out.length && bytes + n > pullBytes) break; bytes += n; out.push(clone(page[j])); }
    return out;
  }
  /* @sync @station @admin — a replaced */
  function stranded(dev, b) {
    if (!dev || !(dev.revoked || rescueOver(dev)) || !Array.isArray(b.events)) return;
    const c = cursors.get(dev.station) || { cursor: 0, at: 0, refused: 0, refusedLast: 0 };
    if (c.strandedOwes === b.events.length && !!c.strandedMore === !!b.more) return;
    c.strandedOwes = b.events.length; c.strandedMore = !!b.more; c.strandedAt = hubNow(); cursors.set(dev.station, c); save();
  }
  /* @hub @sync */
  function countRefused(station, n) { const c = cursors.get(station) || { cursor: 0, at: 0, refused: 0, refusedLast: 0 }; c.refused = (c.refused || 0) + n; c.refusedLast = n; cursors.set(station, c); }
  const clockSkewMs = (opts.clockSkewMs > 0) ? opts.clockSkewMs : CLOCK_SKEW_MS;
  /* @sync @clock — the hub's day an alert is keyed by */
  function dayOf(ms) { try { return new Date(ms).toISOString().slice(0, 10); } catch (e) { return '?'; } }
  /* @sync @clock */
  function aheadOf(e, now) { const a = Math.max(Number(e.hlc && e.hlc.t) || 0, Number(e.at) || 0) - now; return a > clockSkewMs ? a : 0; }
  /* @sync @clock @station — what a tablet's clock read when it sent */
  function noteClock(stage, station, sentAt, now) {
    if (typeof sentAt !== 'number' || !Number.isFinite(sentAt) || sentAt <= 0) return;
    const c = cursors.get(station) || { cursor: 0, at: 0, refused: 0, refusedLast: 0 }; const sk = Math.round(sentAt - now);
    c.clockSkew = sk; c.clockAt = now; cursors.set(station, c);
    if (Math.abs(sk) > clockSkewMs) stageAlert(stage, { key: 'clock-skew:' + station + ':' + dayOf(now), kind: 'clock-skew', station: station, skewMs: sk,
      note: '⏰ Station ' + station + '\'s clock is ' + howFar(sk) + (sk > 0 ? ' FAST' : ' SLOW') + ' (it read ' + new Date(sentAt).toISOString() + ', the hub ' + new Date(now).toISOString() + '). What it records is dated wrong — a slow clock files today\'s money on another day. Set that tablet\'s date and time; its facts are listed under that station.' });
  }

  /* @hub @sync @backup — THE HUB TAKES A NEW IDENTITY */
  function takeNewEpoch(kind, note, station) {
    if (storeUnreadable) return null;
    const old = epoch, oldCursors = Array.from(cursors.entries()), ne = newEpoch();
    epoch = ne; log.restamp(ne); cursors.clear();
    const a = [{ key: String(kind || 'new-epoch') + ':' + ne, kind: String(kind || 'new-epoch'), station: station || null, ts: hubNow(), note: String(note || '') + ' This hub took a new identity (' + ne + ', was ' + old + '): every station reads it again from the start and re-offers what it holds, so nothing any station still has is lost.' }];
    applyAlerts(a);
    if (!save()) { unapplyAlerts(a); epoch = old; log.restamp(old); oldCursors.forEach(function (p) { cursors.set(p[0], p[1]); }); return null; }
    tell(a); return ne;
  }
  /* @hub @audit — copies of the facts after position `from` up to and including `to`, found by position */
  function factsBetween(from, to) { const out = []; log.each(from, Math.min(to, log.head()), function (e) { out.push(clone(e)); }); return out; }
  /* @hub @sync — a device that read a position past this hub's head, under this hub's identity, saw a record this store no longer holds */
  function rewound(knownEpoch, cursor, at) {
    if (storeUnreadable || typeof knownEpoch !== 'string' || knownEpoch !== epoch || !Number.isInteger(cursor)) return false;
    if (cursor > log.head()) return true;
    if (typeof at !== 'string' || cursor < 1) return false;
    const id = log.idAt(cursor); return id != null && id !== at;
  }
  const REWIND_CLAIM_MS = 3600000, rewindClaims = new Map();
  /* @hub @sync @backup — the first device that shows the rewind makes the hub take a new identity before anything is served or admitted */
  function rewindCheck(knownEpoch, cursor, station, at) {
    if (!rewound(knownEpoch, cursor, at)) return true;
    const t = hubNow(), last = rewindClaims.get(String(station));
    if (last != null && t - last < REWIND_CLAIM_MS) {
      raise({ key: 'store-rewound-ignored:' + String(station).slice(0, 64) + ':' + last, kind: 'store-rewound-ignored', station: station || null, note: 'Station ' + station + ' claimed AGAIN that this hub went back in time, within the hour its last claim started the hub over. The hub did not start over again (one station\'s claim starts it over at most once an hour) and answered as things are. If nobody restored a copy, that tablet may be misused: revoke it (Admin → Devices).' });
      return true; }
    const why = cursor > log.head() ? 'had read up to position ' + cursor + ', but this hub holds only ' + log.head() : 'holds a different fact at position ' + cursor + ' than this hub does';
    const ne = takeNewEpoch('store-rewound', 'Station ' + station + ' ' + why + ' under the same identity: its store went back in time (restored from an older copy?).', station);
    if (ne) rewindClaims.set(String(station), t);
    return !!ne;
  }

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
