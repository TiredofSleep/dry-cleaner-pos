/* @hub @sync @permission — the hub's record: tablets, their keys, and saving (src/hub/01-keys-and-start.js) */
'use strict';
const crypto = require('crypto');
const registry = require('../core/registry');
const ev = require('../core/event');
const incfold = require('../core/incfold');
const projections = require('./projections');
/* @hub @fold */
const HUB_FOLLOW = { keep: 1 };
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
/* @hub @fact — freeze a fact and everything inside it */
function deepFreeze(o) { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.keys(o).forEach(function (k) { deepFreeze(o[k]); }); } return o; }
/* @hub @station — a station id the hub accepts */
function goodStationId(s) { return typeof s === 'string' && s.length > 0 && s.length <= 64 && s.indexOf('/') < 0; }

/* @hub @sync @storage — the one authority */
function makeHub(opts) {
  opts = opts || {};
  const notify = opts.notify || function () {};
  const hubNow = opts.now || Date.now;
  const persist = opts.persist || null;
  const authority = typeof opts.authority === 'function' ? opts.authority : null;
  let epoch = opts.epoch || null;
  const master = [], byId = new Map();
  let head = 0;
  const devices = new Map();
  const cursors = new Map();
  const alerts = [], alertKeys = new Set(), warnings = [];
  let persistError = null, storeUnreadable = null, quarantinedRows = 0;
  let stranger = null, strangerToldAt = 0;
  const factMax = opts.factMax > 0 ? opts.factMax : FACT_MAX, pullBytes = opts.pullBytes > 0 ? opts.pullBytes : PULL_BYTES;
  const sizes = new WeakMap();
  /* @hub @sync */
  function bytesOf(e) { let n = sizes.get(e); if (n == null) { n = Buffer.byteLength(JSON.stringify(e), 'utf8'); sizes.set(e, n); } return n; }
  const byAgg = new Map(), aggPos = new Map();
  const proj = projections.projectionsFor({ log: function (agg) { return { size: function () { const l = byAgg.get(agg); return l ? l.length : 0; }, since: function (n) { const l = byAgg.get(agg); return l ? l.slice(n) : []; } }; },
    follower: function (def, agg) { return incfold.follower(def.inc, agg, HUB_FOLLOW); }, head: function (agg) { return aggPos.get(agg) || 0; }, headAll: function () { return head; }, all: function () { return facts(); }, freeze: function () { freezeAll(); } });
  const readers = opts.sharedViews !== false ? { live: proj.live, view: proj.view, state: proj.state } : null;
  let frozenUpTo = 0, conflictTimer = null, lastCheckMs = 0; const conflictPending = new Set();
  let countedUpTo = 0; const perStation = new Map();
  const conflictDelayMs = (Number(opts.conflictDelayMs) > 0) ? Number(opts.conflictDelayMs) : 0;

  /* @hub @storage — the whole state the hub saves */
  function snapshot() {
    return { epoch: epoch, head: head, master: master, devices: Array.from(devices.entries()), cursors: Array.from(cursors.entries()), alerts: alerts, alertKeys: Array.from(alertKeys) };
  }
  /* @hub @storage — one save of the hub's whole state */
  function saveOnce() {
    if (alerts.length > ALERT_KEEP) alerts.splice(0, alerts.length - ALERT_KEEP);
    if (!(persist && typeof persist.save === 'function')) return true;
    if (storeUnreadable) return false;
    try {
      const res = persist.save(snapshot());
      if (res && typeof res.then === 'function') { persistError = 'persist.save returned a Promise — the hub needs a SYNCHRONOUS store; durability before witness cannot wait on a callback'; return false; }
      if (res === false) { persistError = 'persist.save returned false'; return false; }
      persistError = null; return true;
    } catch (err) { persistError = String((err && err.message) || err); return false; }
  }
  let persistSince = null;
  /* @hub @storage @error */
  function save() {
    const ok = saveOnce();
    if (!ok && persistError && persistSince == null) { persistSince = hubNow(); try { console.error('  ⛔ the hub store refused a write: ' + persistError); } catch (e) {}
      try { notify({ key: 'store-refusing:' + persistSince, kind: 'store-refusing', ts: persistSince, note: 'The hub could not save (' + persistError + '). The tablets keep their own work and retry, but nothing reaches the other counters and the hub\'s automatic work waits until the store takes writes again. Check the disk.' }); } catch (e) {} }
    else if (ok && persistSince != null) { const was = persistSince; persistSince = null; try { notify({ key: 'store-recovered:' + hubNow(), kind: 'store-recovered', ts: hubNow(), note: 'The hub store takes writes again (it refused them from ' + new Date(was).toISOString() + ').' }); } catch (e) {} }
    return ok;
  }
  /* @hub @storage */
  function retrySave() { if (storeUnreadable) return false; if (!persistError) return true; return save(); }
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

  (function load() {
    if (!(persist && typeof persist.load === 'function')) return;
    let st;
    try { st = persist.load(); }
    catch (e) { storeUnreadable = 'the hub store could not be read (' + String((e && e.message) || e) + ')'; alerts.push({ key: 'store-unreadable', kind: 'store-unreadable', ts: hubNow(), note: storeUnreadable + ' — this hub witnesses nothing and overwrites nothing until an operator restores it.' }); alertKeys.add('store-unreadable'); return; }
    if (st == null) return;
    if (typeof st !== 'object' || Array.isArray(st)) { storeUnreadable = 'the hub store is not a snapshot'; alerts.push({ key: 'store-unreadable', kind: 'store-unreadable', ts: hubNow(), note: storeUnreadable + ' — witnessing nothing; nothing was overwritten.' }); alertKeys.add('store-unreadable'); return; }
    let consistent = true, maxPos = 0;
    epoch = (typeof st.epoch === 'string' && st.epoch) ? st.epoch : epoch;
    (Array.isArray(st.master) ? st.master : []).forEach(function (e) {
      const pos = e ? Number(e.pos) : NaN;
      if (!e || !ev.verify(e) || byId.has(e.id) || !Number.isInteger(pos) || pos < 1) { quarantinedRows++; consistent = false; return; }
      e.pos = pos; e.epoch = epoch; master.push(e); byId.set(e.id, e); if (pos > maxPos) maxPos = pos;
    });
    master.sort(function (a, b) { return a.pos - b.pos; });
    master.forEach(fileByAgg);
    if ((Number(st.head) || 0) !== maxPos || new Set(master.map(function (e) { return e.pos; })).size !== master.length) consistent = false;
    head = maxPos;
    (Array.isArray(st.devices) ? st.devices : []).forEach(function (p) { if (Array.isArray(p) && typeof p[0] === 'string' && p[1] && goodStationId(p[1].station)) devices.set(p[0], { station: p[1].station, at: Number(p[1].at) || 0, by: p[1].by || null, revoked: p[1].revoked || null, rescue: p[1].rescue ? true : undefined, until: Number(p[1].until) || undefined }); });
    (Array.isArray(st.alerts) ? st.alerts : []).forEach(function (a) { if (a && typeof a.key === 'string') alerts.push(a); });
    (Array.isArray(st.alertKeys) ? st.alertKeys : []).forEach(function (k) { if (typeof k === 'string') alertKeys.add(k); });
    if (consistent) (Array.isArray(st.cursors) ? st.cursors : []).forEach(function (p) { if (Array.isArray(p) && typeof p[0] === 'string' && p[1]) cursors.set(p[0], p[1]); });
    if (!consistent) {
      const old = epoch; epoch = newEpoch(); master.forEach(function (e) { e.epoch = epoch; });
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
  function pullSlice(i, max) {
    const out = []; let bytes = 0;
    for (let j = i; j < master.length && out.length < max; j++) { const n = bytesOf(master[j]); if (out.length && bytes + n > pullBytes) break; bytes += n; out.push(clone(master[j])); }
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
    epoch = ne; restamp(ne); cursors.clear();
    const a = [{ key: String(kind || 'new-epoch') + ':' + ne, kind: String(kind || 'new-epoch'), station: station || null, ts: hubNow(), note: String(note || '') + ' This hub took a new identity (' + ne + ', was ' + old + '): every station reads it again from the start and re-offers what it holds, so nothing any station still has is lost.' }];
    applyAlerts(a);
    if (!save()) { unapplyAlerts(a); epoch = old; restamp(old); oldCursors.forEach(function (p) { cursors.set(p[0], p[1]); }); return null; }
    tell(a); return ne;
  }
  /* @hub @sync @backup — every fact stamped with an identity */
  function restamp(ep) {
    let swapped = 0;
    for (let i = 0; i < master.length; i++) { const e = master[i]; if (!Object.isFrozen(e)) { e.epoch = ep; continue; } const c = Object.assign({}, e); c.epoch = ep; master[i] = c; byId.set(c.id, c); swapped++; }
    if (swapped) { byAgg.clear(); aggPos.clear(); proj.reset(); master.forEach(fileByAgg); frozenUpTo = 0; }
    return swapped;
  }
  /* @hub @sync — the fact this hub holds at a position */
  function factAt(pos) { let lo = 0, hi = master.length - 1; while (lo <= hi) { const mid = (lo + hi) >> 1, p = master[mid].pos; if (p === pos) return master[mid]; if (p < pos) lo = mid + 1; else hi = mid - 1; } return null; }
  /* @hub @audit — copies of the facts after position `from` up to and including `to`, found by position */
  function factsBetween(from, to) { let lo = 0, hi = master.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (master[mid].pos <= from) lo = mid + 1; else hi = mid; } const out = []; for (let i = lo; i < master.length && master[i].pos <= to; i++) out.push(clone(master[i])); return out; }
  /* @hub @sync — a device that read a position past this hub's head, under this hub's identity, saw a record this store no longer holds */
  function rewound(knownEpoch, cursor, at) {
    if (storeUnreadable || typeof knownEpoch !== 'string' || knownEpoch !== epoch || !Number.isInteger(cursor)) return false;
    if (cursor > head) return true;
    if (typeof at !== 'string' || cursor < 1) return false;
    const f = factAt(cursor); return !!f && f.id !== at;
  }
  const REWIND_CLAIM_MS = 3600000, rewindClaims = new Map();
  /* @hub @sync @backup — the first device that shows the rewind makes the hub take a new identity before anything is served or admitted */
  function rewindCheck(knownEpoch, cursor, station, at) {
    if (!rewound(knownEpoch, cursor, at)) return true;
    const t = hubNow(), last = rewindClaims.get(String(station));
    if (last != null && t - last < REWIND_CLAIM_MS) {
      raise({ key: 'store-rewound-ignored:' + String(station).slice(0, 64) + ':' + last, kind: 'store-rewound-ignored', station: station || null, note: 'Station ' + station + ' claimed AGAIN that this hub went back in time, within the hour its last claim started the hub over. The hub did not start over again (one station\'s claim starts it over at most once an hour) and answered as things are. If nobody restored a copy, that tablet may be misused: revoke it (Admin → Devices).' });
      return true; }
    const why = cursor > head ? 'had read up to position ' + cursor + ', but this hub holds only ' + head : 'holds a different fact at position ' + cursor + ' than this hub does';
    const ne = takeNewEpoch('store-rewound', 'Station ' + station + ' ' + why + ' under the same identity: its store went back in time (restored from an older copy?).', station);
    if (ne) rewindClaims.set(String(station), t);
    return !!ne;
  }

/* @hub @sync @fact — taking facts in, handing them out, and what conflicts (src/hub/02-receive.js) */
  /* @hub @sync @permission — a device's facts, each judged in order */
  function receive(bundle, how) {
    const b = (bundle && typeof bundle === 'object') ? bundle : {};
    const dev = deviceOf(b.token);
    const no = accessRefusal(dev, b.token, b.station);
    if (no) { stranded(dev, b); return { epoch: storeUnreadable ? null : epoch, refused: no }; }
    if (!Array.isArray(b.events)) return { epoch: epoch, refused: 'malformed bundle: events is not a list' };
    if (b.events.length > MAX_BUNDLE_IN) return { epoch: epoch, refused: 'bundle too large (' + b.events.length + ' facts; send ' + MAX_BUNDLE_IN + ' or fewer at a time)' };
    if (b.known && typeof b.known === 'object' && !rewindCheck(b.known.epoch, b.known.cursor, dev.station, b.known.at)) return { epoch: epoch, eventAcks: b.events.map(function (x) { return { id: (x && typeof x.id === 'string') ? x.id : null, ok: false, reason: 'storage: the hub could not take its new identity after a restore — retry' }; }) };
    const acks = [], staged = [], stage = [], stagedById = new Map();
    let refused = 0;
    const tNow = hubNow(); noteClock(stage, dev.station, b.sentAt, tNow);
    function no1(id, reason) { refused++; acks.push({ id: (typeof id === 'string' ? id : null), ok: false, reason: reason }); }
    b.events.forEach(function (raw) {
      let e; try { e = ev.wire(raw); } catch (err) { no1(null, 'not transmissible'); return; }
      if (e && typeof e === 'object' && !Array.isArray(e)) { delete e.pos; delete e.epoch; delete e.adopted; delete e.everPos; delete e.hubAt; }
      const shape = ev.shapeError(e);
      if (shape) { no1(e && e.id, 'malformed: ' + shape); return; }
      const big = tooLarge(e, dev.station); if (big) { stageAlert(stage, big.alert); no1(e.id, big.reason); return; }
      if (!ev.verify(e)) { no1(e.id, 'its content does not match its hash (altered on the way)'); return; }
      if (e.station !== dev.station) { stageAlert(stage, { key: 'wrong-station:' + dev.station, kind: 'wrong-station', station: dev.station, note: 'The device enrolled as "' + dev.station + '" sent a fact claiming station "' + e.station + '". A device writes only as itself; refused.' }); no1(e.id, 'a device writes only as its own station ("' + dev.station + '")'); return; }
      const def = registry.typeDef(e.type);
      if (!def || def.aggregate !== e.aggregate) { stageAlert(stage, { key: 'unregistered:' + e.station + ':' + e.type, kind: 'unregistered', station: e.station, note: 'Station ' + e.station + ' sent a fact of a type this hub does not know ("' + e.type + '"): deploy the hub before the stations. Held on the station, never lost.' }); no1(e.id, 'not a registered event of that aggregate — retry after the hub is updated'); return; }
      if (def.validate) { const bad = def.validate(e.payload || {}); if (bad) { stageAlert(stage, { key: 'invalid-payload:' + e.station + ':' + e.type, kind: 'invalid-payload', station: e.station, note: 'Station ' + e.station + ' sent a ' + e.type + ' this hub judges invalid (' + bad + '). Validators must be widened, never tightened, ahead of the stations.' }); no1(e.id, 'invalid payload: ' + bad); return; } }
      const have = byId.get(e.id) || stagedById.get(e.id);
      if (have) {
        if (have.hash === e.hash) { acks.push({ id: e.id, ok: true, hash: e.hash, pos: have.pos, epoch: epoch, replay: true }); return; }
        stageAlert(stage, { key: 'id-collision:' + e.id, kind: 'id-collision', station: e.station, note: 'Two different facts were offered under the id ' + e.id + '. The first stays; the second was refused.' });
        no1(e.id, 'id collision: this hub holds a different fact under that id'); return;
      }
      if (def.admit) { const no = def.admit(e.payload || {}, function (dotted, v) { return registry.heldIn(master, e.type, dotted, v); }  ); if (no) { stageAlert(stage, { key: 'not-admitted:' + e.station + ':' + e.type, kind: 'invalid-payload', station: e.station, note: 'Station ' + e.station + ' sent a NEW ' + e.type + ' the hub does not take (' + no + ') — an out-of-date page; refresh it.' }); no1(e.id, 'invalid payload: ' + no); return; } }
      let why = authority ? authority(e, master, staged, b, readers) : null, told = null;
      if (why && typeof why === 'object') { told = why.alert || null; why = why.refuse || null; }
      if (why) { if (told) stageAlert(stage, told); stageAlert(stage, { key: 'not-allowed:' + e.station + ':' + e.type, kind: 'not-allowed', station: e.station, note: 'Station ' + e.station + ' sent a ' + e.type + ' the hub does not allow: ' + why + '. Held on the station, never admitted. If that tablet is lost or stolen, revoke it.' }); no1(e.id, 'not allowed: ' + why); return; }
      const ahead = aheadOf(e, tNow);
      if (ahead) { stageAlert(stage, { key: 'clock-ahead:' + dev.station + ':' + dayOf(tNow), kind: 'clock-ahead', station: dev.station, note: '⏰ Station ' + dev.station + ' sent facts dated ' + howFar(ahead) + ' AHEAD of the hub\'s clock — that tablet\'s clock is wrong. They were not admitted (held on the tablet, never lost). Set its date and time.' }); no1(e.id, 'clock: this fact is dated ' + howFar(ahead) + ' ahead of the hub — this tablet\'s clock is wrong; set its date and time (the fact is kept on this tablet)'); return; }
      if (told) stageAlert(stage, told);
      e.pos = head + staged.length + 1; e.epoch = epoch; e.hubAt = hubNow();
      staged.push(e); stagedById.set(e.id, e);
      acks.push({ id: e.id, ok: true, hash: e.hash, pos: e.pos, epoch: epoch });
    });
    if (how && how.whole && refused) return { epoch: epoch, now: tNow, eventAcks: acks.map(function (a) { return a.ok && !a.replay ? { id: a.id, ok: false, reason: 'whole: another of them was refused' } : a; }) };
    if (b.lost > 0) stageAlert(stage, { key: 'witness-lost:' + epoch, kind: 'witness-lost', station: dev.station, note: 'Station ' + dev.station + ' re-offered ' + b.lost + ' fact(s) this hub had already witnessed under this same identity: the hub store lost its tail (restored from an old backup?). They are admitted again; check the backups.' });
    countRefused(dev.station, refused);
    if (dev.rescue && !b.more && !refused) { const cr = cursors.get(dev.station); if (cr && cr.strandedOwes) { cr.strandedOwes = 0; cr.strandedMore = false; } }
    if (!staged.length && !stage.length) return { epoch: epoch, eventAcks: acks, now: tNow };
    staged.forEach(function (e) { master.push(e); byId.set(e.id, e); fileByAgg(e); }); head += staged.length; applyAlerts(stage);
    if (!save()) {
      staged.forEach(function (e) { master.pop(); byId.delete(e.id); }); head -= staged.length; unapplyAlerts(stage); unfileByAgg(staged);
      const ids = new Set(staged.map(function (e) { return e.id; }));
      return { epoch: epoch, now: tNow, eventAcks: acks.map(function (a) { return (a.ok && ids.has(a.id)) ? { id: a.id, ok: false, reason: 'storage: the hub could not make it durable — retry' } : a; }) };
    }
    tell(stage);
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
    if (!(def.inc && NOTES_ONLY.test(String(def.detectConflicts)) && proj.follows(agg))) return def.detectConflicts((byAgg.get(agg) || []).slice());
    return (proj.live(agg).notes || []).map(function (d) { return structuredClone(d); });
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
  /* @hub @fold — a fact filed under its aggregate */
  function fileByAgg(e) { let l = byAgg.get(e.aggregate); if (!l) { l = []; byAgg.set(e.aggregate, l); } l.push(e); if (!(aggPos.get(e.aggregate) >= e.pos)) aggPos.set(e.aggregate, e.pos); }
  /* @hub @fold — a refused save's facts taken back out of their aggregates' lists */
  function unfileByAgg(list) { for (let i = list.length - 1; i >= 0; i--) { const e = list[i], l = byAgg.get(e.aggregate); if (l && l[l.length - 1] === e) l.pop(); const last = l && l.length ? l[l.length - 1].pos : 0; if (last) aggPos.set(e.aggregate, last); else aggPos.delete(e.aggregate); }
    if (frozenUpTo > master.length) frozenUpTo = master.length;
    if (countedUpTo > master.length) { perStation.clear(); countedUpTo = 0; }
    proj.cutBack(); }
  /* @hub @fold — the hub's facts for its OWN read-only readers */
  function facts() { freezeAll(); return master.slice(); }
  /* @hub @fact — every fact admitted so far frozen as facts() freezes it, without the list */
  function freezeAll() { for (; frozenUpTo < master.length; frozenUpTo++) deepFreeze(master[frozenUpTo]); }
  /* @hub — the newest position of each named aggregate's facts */
  function aggHead(aggs) { return [].concat(aggs).map(function (a) { return aggPos.get(a) || 0; }).join(','); }

  /* @hub @sync @fact @backup — RESEED */
  function reseed(events, meta) {
    if (storeUnreadable) return { refused: 'the hub cannot read its store — nothing is admitted until an operator restores it', admitted: 0, held: 0, rejected: [] };
    const out = { admitted: 0, held: 0, rejected: [] }, staged = [], stagedById = new Map();
    (Array.isArray(events) ? events : []).forEach(function (raw) {
      const no1 = function (id, reason) { if (out.rejected.length < 200) out.rejected.push({ id: (typeof id === 'string' ? id : null), reason: reason }); };
      let e; try { e = ev.wire(raw); } catch (err) { no1(null, 'not transmissible'); return; }
      if (e && typeof e === 'object' && !Array.isArray(e)) { delete e.pos; delete e.epoch; delete e.adopted; delete e.everPos; delete e.hubAt; }
      const shape = ev.shapeError(e); if (shape) { no1(e && e.id, 'malformed: ' + shape); return; }
      if (!ev.verify(e)) { no1(e.id, 'its content does not match its hash (altered)'); return; }
      if (!goodStationId(e.station)) { no1(e.id, 'no station a device could be enrolled as'); return; }
      const def = registry.typeDef(e.type);
      if (!def || def.aggregate !== e.aggregate) { no1(e.id, 'not a registered event of that aggregate'); return; }
      if (def.validate) { const bad = def.validate(e.payload || {}); if (bad) { no1(e.id, 'invalid payload: ' + bad); return; } }
      const have = byId.get(e.id) || stagedById.get(e.id);
      if (have) { if (have.hash === e.hash) out.held++; else no1(e.id, 'id collision: this hub holds a different fact under that id'); return; }
      e.pos = head + staged.length + 1; e.epoch = epoch; e.hubAt = hubNow(); staged.push(e); stagedById.set(e.id, e);
    });
    out.refusedCount = (Array.isArray(events) ? events.length : 0) - out.held - staged.length;
    if (!staged.length) return out;
    const by = String((meta && meta.by) || 'operator').slice(0, 80), stations = {}; staged.forEach(function (e) { stations[e.station] = (stations[e.station] || 0) + 1; });
    const stage = []; stageAlert(stage, { key: 'reseeded:' + epoch + ':' + (head + staged.length), kind: 'reseeded', note: by + ' put back ' + staged.length + ' fact(s) this hub did not hold, from a copy (' + Object.keys(stations).map(function (s) { return s + ' ' + stations[s]; }).join(', ') + '); each was checked by its hash. ' + out.held + ' were already here.' });
    staged.forEach(function (e) { master.push(e); byId.set(e.id, e); fileByAgg(e); }); head += staged.length; applyAlerts(stage);
    if (!save()) { staged.forEach(function (e) { master.pop(); byId.delete(e.id); }); head -= staged.length; unapplyAlerts(stage); unfileByAgg(staged); return { refused: 'storage: the hub could not make it durable — retry', admitted: 0, held: out.held, rejected: out.rejected }; }
    tell(stage); out.admitted = staged.length; return out;
  }

  /* @hub @sync — what a device has not seen, after its cursor */
  function pull(token, cursor, knownEpoch, limit, at, info) {
    if (info === undefined && at && typeof at === 'object') { info = at; at = undefined; }
    const dev = deviceOf(token);
    const no = accessRefusal(dev, token, null);
    if (no) return { epoch: storeUnreadable ? null : epoch, refused: no };
    if (!rewindCheck(knownEpoch, cursor, dev.station, at)) return { epoch: epoch, refused: 'storage: the hub could not take its new identity after a restore — retry' };
    const from = (knownEpoch === epoch && Number.isInteger(cursor) && cursor > 0) ? cursor : 0;
    const max = Math.max(1, Math.min(PULL_MAX, limit || PULL_MAX));
    let i = 0, hi = master.length; while (i < hi) { const mid = (i + hi) >> 1; if (master[mid].pos <= from) i = mid + 1; else hi = mid; }
    const events = pullSlice(i, max);
    const upTo = events.length ? events[events.length - 1].pos : from;
    note(dev.station, upTo);
    const tNow = hubNow(); pullInfo(dev.station, info, tNow);
    return { epoch: epoch, from: from, events: events, head: head, more: i + events.length < master.length, now: tNow };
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
  function changesSince(pos) { return master.filter(function (e) { return e.pos > pos; }).map(clone); }
  /* @hub @fact — the admitted facts with these ids, as copies */
  function get(ids) { return (ids || []).map(function (id) { return byId.get(id); }).filter(Boolean).map(clone); }
  /* @hub @fact @station — every admitted fact one station wrote, as copies */
  function eventsOf(st) { return master.filter(function (e) { return e.station === st; }).map(clone); }
  /* @hub @station — every station the hub ever enrolled a device for, revoked ones included, sorted */
  function stationsKnown() { const s = new Set(); devices.forEach(function (d) { s.add(d.station); }); return Array.from(s).sort(); }
  /* @hub @sync @fact — where one fact stands */
  function status(id) {
    const e = byId.get(id); if (!e) return null;
    const live = stationsKnown().filter(function (s) { return enrolled(s); });
    const seenBy = live.filter(function (s) { return s === e.station || ((cursors.get(s) || {}).cursor || 0) >= e.pos; });
    const missingFrom = live.filter(function (s) { return seenBy.indexOf(s) < 0; });
    return { id: id, station: e.station, hash: e.hash, pos: e.pos, epoch: epoch, seenBy: seenBy, missingFrom: missingFrom, complete: missingFrom.length === 0 };
  }
  /* @hub @sync @station @watchdog — how many facts each station sent */
  function stationCounts() { for (; countedUpTo < master.length; countedUpTo++) { const s = master[countedUpTo].station; perStation.set(s, (perStation.get(s) || 0) + 1); } return perStation; }
  /* @hub @sync @station @admin — every station at a glance for Admin → Devices */
  function watch() {
    const stations = Object.create(null), sent = stationCounts();
    stationsKnown().forEach(function (st) {
      const c = cursors.get(st) || { cursor: 0, at: 0, refused: 0, refusedLast: 0 };
      stations[st] = { enrolled: enrolled(st), revoked: !enrolled(st), cursor: c.cursor || 0, behind: Math.max(0, head - (c.cursor || 0)), lastPull: c.at || 0, refused: c.refused || 0, refusedLast: c.refusedLast || 0, facts: sent.get(st) || 0 };
      if (c.clockAt) { stations[st].clockSkew = c.clockSkew || 0; stations[st].clockAt = c.clockAt; stations[st].clockWrong = Math.abs(c.clockSkew || 0) > clockSkewMs; }
      if (c.page) Object.assign(stations[st], { appRev: c.page.appRev || '', pageAt: c.page.pageAt || 0, lastSeen: c.page.lastSeen || 0, oldBuild: !!c.page.oldBuild, oldBuildWhy: c.page.oldBuildWhy || '', updatingSince: c.page.updatingSince || 0, persist: c.page.persist || '' });
      if (c.scope != null) stations[st].scope = c.scope;
      if (c.strandedOwes) { stations[st].strandedOwes = c.strandedOwes; stations[st].strandedMore = !!c.strandedMore; stations[st].strandedAt = c.strandedAt || 0; }
      devices.forEach(function (d) { if (d.station === st && d.rescue && !d.revoked && !rescueOver(d)) stations[st].rescueUntil = Math.max(stations[st].rescueUntil || 0, d.until); });
    });
    const live = Object.keys(stations).filter(function (s) { return stations[s].enrolled; });
    return { epoch: storeUnreadable ? null : epoch, head: head, events: master.length, stations: stations,
      laggards: live.filter(function (s) { return stations[s].behind > 0; }),
      refusing: live.filter(function (s) { return stations[s].refusedLast > 0; }),
      revoked: Object.keys(stations).filter(function (s) { return stations[s].revoked; }),
      alerts: alerts.length, persistError: persistError, storeUnreadable: storeUnreadable, quarantinedRows: quarantinedRows, warnings: warnings.slice() };
  }

  const api = { receive: receive, pull: pull, enroll: enroll, revoke: revoke, enrolled: enrolled, deviceOf: deviceOf, allowedDevice: allowedDevice, handInDevice: handInDevice, stationTrust: stationTrust, bandOf: bandOf, note: note, changesSince: changesSince, get: get, eventsOf: eventsOf, status: status, watch: watch, takeNewEpoch: takeNewEpoch, reseed: reseed, factsBetween: factsBetween, retrySave: retrySave };
  api.facts = facts; api.aggHead = aggHead; api.flushConflicts = flushConflicts;
  api.scopeOf = scopeOf;
  api.callerOf = callerOf;
  if (opts.sharedViews !== false) { api.view = proj.view; api.viewStats = proj.stats; }
  Object.defineProperties(api, {
    alerts: { get: function () { return clone(alerts); }, enumerable: true },
    warnings: { get: function () { return warnings.slice(); }, enumerable: true },
    master: { get: function () { return master.map(clone); }, enumerable: true },
    head: { get: function () { return head; }, enumerable: true },
    epoch: { get: function () { return storeUnreadable ? null : epoch; }, enumerable: true },
    stations: { get: function () { return stationsKnown(); }, enumerable: true },
    persistError: { get: function () { return persistError; }, enumerable: true },
    persistErrorSince: { get: function () { return persistSince; }, enumerable: true },
    storeUnreadable: { get: function () { return storeUnreadable; }, enumerable: true }
  });
  return api;
}

module.exports = { RESCUE_MS: RESCUE_MS, makeHub: makeHub, MAX_BUNDLE_IN: MAX_BUNDLE_IN, PULL_MAX: PULL_MAX, tokenHash: tokenHash, ALERT_KEEP: ALERT_KEEP, STRANGER_EVERY_MS: STRANGER_EVERY_MS, FACT_MAX: FACT_MAX, PULL_BYTES: PULL_BYTES, CLOCK_SKEW_MS: CLOCK_SKEW_MS, howFar: howFar };
