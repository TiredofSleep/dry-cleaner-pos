'use strict';
const fs = require('fs');
const path = require('path');
const MAX = 200;
const SHARE = 50, FLOOD = 'alert-flood';
/* @error — a row worth keeping */
function goodRow(r) { return !!(r && typeof r === 'object' && typeof r.key === 'string' && r.key); }
/* @hub @error @watchdog — the list for one hub */
function alertsFor(o) {
  o = o || {};
  const file = o.file || null, nowFn = o.now || Date.now;
  let rows = [], saveError = null;
  if (file) { try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); if (Array.isArray(j)) rows = j.filter(goodRow).slice(-MAX); } catch (e) { rows = []; } }
  /* @error @storage — the whole list, written then renamed */
  function save() {
    if (!file) return true;
    try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(rows)); fs.renameSync(file + '.tmp', file); saveError = null; return true; }
    catch (e) { saveError = String((e && e.message) || e); return false; }
  }
  /* @error @watchdog — at most MAX keys */
  function trim() {
    while (rows.length > MAX) {
      let drop = -1, oldest = Infinity;
      rows.forEach(function (r, i) { if (r.seen && r.kind !== FLOOD && (r.last || 0) < oldest) { oldest = r.last || 0; drop = i; } });
      if (drop < 0) { const n = Object.create(null); rows.forEach(function (r) { const k = r.kind === FLOOD ? String(r.key).slice(6) : r.kind; n[k] = (n[k] || 0) + 1; });
        rows.forEach(function (r, i) { if (r.kind !== FLOOD && n[r.kind] > SHARE && (r.last || 0) < oldest) { oldest = r.last || 0; drop = i; } });
        if (drop >= 0) { const k = rows[drop].kind; rows.splice(drop, 1); flooded(k); continue; } }
      if (drop < 0) rows.forEach(function (r, i) { if ((r.last || 0) < oldest) { oldest = r.last || 0; drop = i; } });
      rows.splice(drop, 1);
    }
  }
  /* @error @watchdog */
  function flooded(kind) {
    const key = 'flood:' + kind, t = nowFn(); let row = rows.filter(function (r) { return r.key === key; })[0];
    if (row) { row.count = (row.count || 1) + 1; row.last = t; row.seen = null; }
    else { row = { key: key, kind: FLOOD, note: '', station: null, first: t, last: t, count: 1, seen: null }; rows.push(row); }
    row.note = (kind + ' is flooding: ' + row.count + ' more ' + kind + ' alert' + (row.count === 1 ? ' was' : 's were') + ' let go so the other alerts stay on this list (its newest are kept). One tablet, person or fault is telling the same thing over and over — look for it.').slice(0, 600);
  }
  /* @hub @error — one alert told */
  function add(a) {
    a = a || {};
    const t = Number(a.ts) || nowFn(), key = String(a.key || ((a.kind || 'alert') + ':' + String(a.note || '').slice(0, 80))).slice(0, 200);
    const note = String(a.note || '').slice(0, 600), kind = String(a.kind || 'alert').slice(0, 40);
    let row = rows.filter(function (r) { return r.key === key; })[0], isNew = false, reopened = false;
    if (row) { row.count = (row.count || 1) + 1; row.last = t; row.note = note || row.note; if (row.seen) { row.seen = null; reopened = true; } }
    else { row = { key: key, kind: kind, note: note, station: a.station ? String(a.station).slice(0, 64) : null, first: t, last: t, count: 1, seen: null }; rows.push(row); isNew = true; trim(); }
    save();
    return { row: JSON.parse(JSON.stringify(row)), isNew: isNew, reopened: reopened };
  }
  /* @hub @error @admin — a person marks one alert seen */
  function seen(key, by) {
    const row = rows.filter(function (r) { return r.key === String(key || ''); })[0]; if (!row) return false;
    row.seen = { by: String(by || 'someone').slice(0, 60), at: nowFn() }; save(); return true;
  }
  /* @error — newest first */
  function list(q) {
    q = q || {};
    return rows.filter(function (r) { return !q.open || !r.seen; }).slice().sort(function (a, b) { return (b.last || 0) - (a.last || 0); }).slice(0, q.limit || 50).map(function (r) { return JSON.parse(JSON.stringify(r)); });
  }
  /* @hub @error */
  function keep(key, kind, word) { const k = String(key || '').slice(0, 200), w = String(word || ''), hit = rows.filter(function (r) { return r.key === k || (w && r.kind === kind && String(r.note || '').indexOf(w) >= 0); }); if (!hit.length) return false; const t = nowFn(); hit.forEach(function (r) { r.last = t; }); save(); return true; }
  /* @error @watchdog — how many are waiting for a person */
  function openCount() { return rows.filter(function (r) { return !r.seen; }).length; }
  return { add: add, seen: seen, keep: keep, list: list, openCount: openCount, get saveError() { return saveError; }, get size() { return rows.length; }, file: file };
}
module.exports = { alertsFor: alertsFor, MAX: MAX, SHARE: SHARE, FLOOD: FLOOD };
