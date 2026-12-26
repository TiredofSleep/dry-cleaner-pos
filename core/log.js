'use strict';
const ev = require('./event');
const hlc = require('./hlc');

/* @fact @storage — one station's log over its storage */
function makeLog(persist) {
  const journal = !!(persist && typeof persist.append === 'function');
  let events = [];
  let quarantined = 0;
  const byId = new Map();
  const pending = [];
  let sortedCache = null;
  let mineCache = null;
  const api = { persistError: null, dirty: false, quarantined: 0, journal: journal, writes: 0, unreadable: false };

  /* @fact — takes a fact in once by its id */
  function adopt(e) { if (byId.has(e.id)) return false; events.push(e); byId.set(e.id, e); keepSorted(e); return true; }
  /* @fact @fold — a fact that sorts after everything already in order joins the kept orders at their end */
  function keepSorted(e) {
    if (sortedCache) { const last = sortedCache[sortedCache.length - 1]; if (!last || hlc.compareEvents(last, e) <= 0) sortedCache.push(e); else sortedCache = null; }
    if (mineCache && e.station === mineCache.id) { const l = mineCache.list, m = l[l.length - 1]; if (!m || hlc.compareEvents(m, e) <= 0) l.push(e); else mineCache = null; }
  }
  /* @fact — a stored fact is loaded only if well-formed and its hash still matches */
  function goodEvent(e) { return !!e && typeof e === 'object' && ev.shapeError(e) === null && ev.verify(e); }
  /* @fact @sync — a hub echo row is believed only whole */
  function goodAck(a) { return !!a && typeof a === 'object' && typeof a.id === 'string' && typeof a.hash === 'string' && Number.isInteger(a.pos) && a.pos > 0 && (a.epoch == null || typeof a.epoch === 'string'); }
  /* @fact @sync — a re-offer row needs the fact's id and nothing more */
  function goodUnack(u) { return !!u && typeof u === 'object' && typeof u.id === 'string'; }
  /* @fact @sync — an adoption row */
  function goodAdopt(a) { return !!a && typeof a === 'object' && typeof a.id === 'string'; }
  /* @fact @sync — a cursor mark is trusted only whole */
  function goodMark(m) { return !!m && typeof m === 'object' && Number.isInteger(m.cursor) && m.cursor >= 0 && (m.epoch == null || typeof m.epoch === 'string'); }
  let lastMark = null;
  (function load() {
    let raw;
    try { raw = (persist && typeof persist.load === 'function') ? persist.load() : []; }
    catch (err) { quarantined = -1; api.quarantined = -1; api.unreadable = true; return; }
    if (raw == null) raw = [];
    if (!Array.isArray(raw)) { quarantined = -1; api.quarantined = -1; api.unreadable = true; return; }
    const marks = [];
    raw.forEach(function (row) {
      if (journal && row && typeof row === 'object') {
        const kinds = ['ev', 'ack', 'unack', 'adopt', 'mark'].filter(function (k) { return row[k] !== undefined; });
        if (kinds.length !== 1) { quarantined++; return; }
        if (kinds[0] === 'mark') { if (goodMark(row.mark)) lastMark = { cursor: row.mark.cursor, epoch: row.mark.epoch == null ? null : row.mark.epoch }; else quarantined++; return; }
        if (kinds[0] === 'ack') { if (goodAck(row.ack)) marks.push(row); else quarantined++; return; }
        if (kinds[0] === 'unack') { if (goodUnack(row.unack)) marks.push(row); else quarantined++; return; }
        if (kinds[0] === 'adopt') { if (goodAdopt(row.adopt)) marks.push(row); else quarantined++; return; }
        if (goodEvent(row.ev)) { if (!adopt(row.ev)) quarantined++; } else quarantined++;
        return;
      }
      if (goodEvent(row)) { if (!adopt(row)) quarantined++; } else quarantined++;
    });
    marks.forEach(function (m) {
      if (m.ack) { const e = byId.get(m.ack.id); if (e && m.ack.hash === e.hash) { e.pos = m.ack.pos; e.epoch = (m.ack.epoch == null ? null : m.ack.epoch); } else quarantined++; }
      else if (m.unack) { const e = byId.get(m.unack.id); if (e) { if (e.pos != null) e.everPos = e.pos; if (Number.isInteger(m.unack.everPos)) e.everPos = m.unack.everPos; e.pos = null; e.epoch = null; } else quarantined++; }
      else { const e = byId.get(m.adopt.id); if (e) e.adopted = true; else quarantined++; }
    });
    api.quarantined = quarantined;
  })();

  /* @fact @storage — writes the pending journal rows in order and stops at the first failure */
  function drain() {
    while (pending.length) {
      try { persist.append(pending[0]); pending.shift(); api.writes++; }
      catch (err) { api.persistError = String((err && err.message) || err); api.dirty = true; return false; }
    }
    api.persistError = null; api.dirty = false; return true;
  }
  /* @fact @storage — queues one journal row behind any still waiting, then drains, so rows reach the disk strictly in order */
  function journalRow(row) { pending.push(row); return drain(); }
  /* @fact @storage — rewrites the whole snapshot */
  function snapshotSave() {
    if (!(persist && typeof persist.save === 'function')) return true;
    try { persist.save(events); api.writes++; api.persistError = null; api.dirty = false; return true; }
    catch (err) { api.persistError = String((err && err.message) || err); api.dirty = true; return false; }
  }
  /* @fact @sync — the journal row that records where the hub filed a fact */
  function ackRow(e) { return { ack: { id: e.id, hash: e.hash, pos: e.pos, epoch: e.epoch } }; }

  /* @fact @station — one station's own facts in its clock's order */
  function mine(stationId) {
    if (mineCache && mineCache.id === stationId) return mineCache.list.slice();
    const list = events.filter(function (e) { return e.station === stationId; }).sort(hlc.compareEvents);
    mineCache = { id: stationId, list: list }; return list.slice();
  }
  /* @fact @station — one station's latest fact in its own clock's order, or null */
  function lastOf(stationId) { const m = mine(stationId); return m.length ? m[m.length - 1] : null; }

  api.append = function (e) {
    if (byId.has(e.id)) return byId.get(e.id);
    adopt(e);
    if (!persist) return e;
    if (journal) journalRow({ ev: e }); else snapshotSave();
    return e;
  };
  api.markAdopted = function (id) {
    const e = byId.get(id); if (!e || e.adopted) return false;
    e.adopted = true;
    if (persist) { if (journal) journalRow({ adopt: { id: e.id } }); else snapshotSave(); }
    return true;
  };
  api.has = function (id) { return byId.has(id); };
  api.get = function (id) { return byId.get(id) || null; };
  api.all = function () { return events.slice(); };
  api.from = function (i) { return events.slice(i); };
  api.sorted =function () { if (!sortedCache) sortedCache = events.slice().sort(hlc.compareEvents); return sortedCache.slice(); };
  api.mine = mine;
  api.lastOf = lastOf;
  api.outbox = function (epoch) {
    return events.filter(function (e) { return e.pos == null || (epoch != null && e.epoch !== epoch); });
  };
  api.ack = function (id, hash, pos, epoch) {
    const e = byId.get(id);
    if (!e) return { ok: false, reason: 'unknown event' };
    if (hash !== e.hash) return { ok: false, reason: 'hash mismatch: the hub does not hold what I wrote' };
    if (!(Number.isInteger(pos) && pos > 0)) return { ok: false, reason: 'malformed position' };
    const was = (e.pos == null || (epoch != null && e.epoch !== epoch));
    if (was) { e.pos = pos; e.epoch = (epoch == null ? null : epoch); if (persist) { if (journal) journalRow(ackRow(e)); else snapshotSave(); } }
    return { ok: true, newlyWitnessed: was };
  };
  api.reoffer = function (id) {
    const e = byId.get(id);
    if (!e || e.pos == null) return false;
    e.everPos = e.pos; e.pos = null; e.epoch = null;
    if (persist) { if (journal) journalRow({ unack: { id: e.id, everPos: e.everPos } }); else snapshotSave(); }
    return true;
  };
  api.everWitnessed = function (e) { return !!e && (e.pos != null || Number.isInteger(e.everPos)); };
  api.markCursor = function (cursor, epoch) {
    if (!(persist && journal) || !Number.isInteger(cursor) || cursor < 0) return false;
    const m = { cursor: cursor, epoch: (epoch == null ? null : String(epoch)) };
    if (lastMark && lastMark.cursor === m.cursor && lastMark.epoch === m.epoch) return true;
    lastMark = m; journalRow({ mark: m }); return true;
  };
  api.lastMark = function () { return lastMark ? { cursor: lastMark.cursor, epoch: lastMark.epoch } : null; };
  api.flush = function () { if (!persist) return true; return journal ? drain() : snapshotSave(); };
  api.pending = function () { return pending.length; };
  api.size = function () { return events.length; };
  /* @fact @fold — the facts taken in after the first n, in the order they came */
  api.since = function (n) { return events.slice(Math.max(0, n | 0)); };
  return api;
}

module.exports = { makeLog: makeLog };
