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

