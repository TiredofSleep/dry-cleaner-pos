'use strict';
function kit(env) {
  var fs = env.fs || require('fs'), path = env.path || require('path'), DATADIR = env.DATADIR, STATION_CFG_AT = 0, STATIONCFGLOG = path.join(DATADIR, 'station-config-log.jsonl');
/* @hub @storage — write the whole file to a .tmp beside it, then rename */
function writeAtomic(file, text){
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}
const STATIONCFGFILE = path.join(DATADIR, 'station-config.json');
/* @hub @station @settings — every station's row */
function readStationConfig(){
  try { return JSON.parse(fs.readFileSync(STATIONCFGFILE, 'utf8')) || {}; } catch (e) { return {}; }
}
/* @hub @station @settings @log — writes the rows and appends who changed what to the log that is never rewritten */
function writeStationConfig(all, entry){
  try { writeAtomic(STATIONCFGFILE, JSON.stringify(all, null, 2)); } catch (e) {}
  STATION_CFG_AT = Date.now();
  try { fs.appendFileSync(STATIONCFGLOG, JSON.stringify(Object.assign({ at: Date.now() }, entry)) + '\n'); } catch (e) {}
}
  return { writeAtomic: writeAtomic, readStationConfig: readStationConfig, writeStationConfig: writeStationConfig };
}
const SETTABLE = { stationName: 1, storeScope: 1, printAgent: 1, agentUpdate: 1 };
const DIAG_MAX = 64 * 1024;
/* @hub @station @settings — the desk's vocabulary, value by value */
function cleanValue(k, v, storeOk) {
  if (k === 'stationName') { const s = String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, '').trim(); return s && s.length <= 40 ? s : null; }
  if (k === 'storeScope') { const s = String(v == null ? '' : v).trim(); return (s === 'all' || (/^[0-9]{1,4}$/.test(s) && storeOk(s))) ? s : null; }
  if (k === 'printAgent') return typeof v === 'boolean' ? v : (v === 'on' ? true : (v === 'off' ? false : null));
  if (k === 'agentUpdate') return (v === 'now' || v === 'off') ? v : null;
  return null;
}
/* @hub @station @settings @error — a tablet's own account of itself, as the hub keeps it */
function cleanDiag(d) {
  const x = JSON.parse(JSON.stringify(d, function (k, v) { return (/key|secret|token|password|^pin$/i.test(String(k)) && typeof v === 'string') ? '(withheld)' : v; }));
  return JSON.stringify(x).length <= DIAG_MAX ? x : { truncated: true, build: String(x.build || '').slice(0, 60), screen: String(x.screen || '').slice(0, 30), sync: x.sync && typeof x.sync === 'object' ? { status: String(x.sync.status || '').slice(0, 30) } : null, agent: x.agent && typeof x.agent === 'object' ? { ok: x.agent.ok === true, why: String(x.agent.why || '').slice(0, 160) } : null };
}
/* @hub @station @settings — the store on this hub */
function storeFor(o) {
  try { require('fs').mkdirSync(o.dataDir, { recursive: true }); } catch (e) {}
  const k0 = kit({ DATADIR: o.dataDir }), now = o.now || Date.now, known = o.known || function () { return false; }, storeOk = o.storeOk || function () { return false; };
  /* @hub @station @settings @storage */
  const rowsOf = function () { const raw = k0.readStationConfig(), all = Object.create(null); if (raw && typeof raw === 'object' && !Array.isArray(raw)) Object.keys(raw).forEach(function (id) { all[id] = raw[id]; }); return all; };
  const k = { readStationConfig: rowsOf, writeStationConfig: k0.writeStationConfig };
  const okId = function (id) { return /^[A-Za-z0-9_.-]{1,64}$/.test(String(id || '')) && ['__proto__', 'constructor', 'prototype'].indexOf(String(id).toLowerCase()) < 0; };
  /* @hub @station @settings — the desk sets a station's settings and/or asks it for a report */
  function want(id, p, by) {
    id = String(id || '').trim(); p = p || {};
    if (!okId(id)) return { ok: false, error: 'name the station (its id, as /v2/status lists it)' };
    if (!known(id)) return { ok: false, error: 'no enrolled station ' + id + ' on this hub' };
    const w = (p.want && typeof p.want === 'object' && !Array.isArray(p.want)) ? p.want : null, refused = [], clean = {};
    if (w) Object.keys(w).forEach(function (key) { if (!SETTABLE[key]) { refused.push(key); return; } const v = cleanValue(key, w[key], storeOk); if (v === null) { refused.push(key + '=' + String(w[key]).slice(0, 20)); return; } clean[key] = v; });
    if (!Object.keys(clean).length && !p.diag) return { ok: false, id: id, refused: refused, error: refused.length ? 'refused (never settable remotely): ' + refused.join(', ') : 'nothing asked: want {stationName, storeScope, printAgent, agentUpdate} and/or diag' };
    const all = k.readStationConfig(), row = all[id] = all[id] || {};
    const set = Object.assign({}, clean), ask = set.agentUpdate; delete set.agentUpdate;
    if (ask) row.agentAskAt = ask === 'now' ? now() : 0;
    if (Object.keys(set).length) { row.want = Object.assign({}, row.want || {}, set); row.at = now(); }
    if (p.diag) row.diagAt = now();
    row.by = String(by || 'the desk').slice(0, 60);
    k.writeStationConfig(all, { id: id, kind: 'want', detail: clean, diag: !!p.diag, refused: refused, by: row.by });
    return { ok: true, id: id, want: row.want || null, diagAt: row.diagAt || 0, agentAskAt: row.agentAskAt || 0, refused: refused, note: refused.length ? 'refused (never settable remotely): ' + refused.join(', ') : '' };
  }
  /* @hub @station @settings — a tablet's own row */
  function mine(id) { const row = k.readStationConfig()[String(id)] || {}; return { ok: true, id: String(id), want: row.want || null, cfgAt: row.at || 0, diagAt: row.diagAt || 0, agentAskAt: row.agentAskAt || 0 }; }
  /* @hub @station @settings — what the tablet actually did, which is a different fact from what was asked */
  function applied(id, p) {
    p = p || {}; const all = k.readStationConfig(), row = all[String(id)] = all[String(id)] || {};
    const a = (p.applied && typeof p.applied === 'object' && !Array.isArray(p.applied)) ? p.applied : {}, clean = {};
    Object.keys(a).slice(0, 10).forEach(function (key) { clean[String(key).slice(0, 30)] = typeof a[key] === 'boolean' ? a[key] : String(a[key]).slice(0, 60); });
    if (clean.agentUpdate !== undefined) row.agentAnswer = { at: now(), said: String(clean.agentUpdate) };
    else { row.applied = clean; row.appliedAt = now(); row.appliedBy = String(id); if (p.error) row.lastError = String(p.error).slice(0, 300); else delete row.lastError; }
    k.writeStationConfig(all, { id: String(id), kind: 'applied', detail: clean, error: String(p.error || '').slice(0, 300) });
    return { ok: true };
  }
  /* @hub @station @error — the tablet's report, kept beside its row */
  function diag(id, d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return { ok: false, error: 'diag object required' };
    const x = cleanDiag(d), all = k.readStationConfig(), row = all[String(id)] = all[String(id)] || {};
    row.diag = Object.assign({}, x, { at: now(), by: String(id) });
    k.writeStationConfig(all, { id: String(id), kind: 'diag', detail: { build: x.build || '', screen: x.screen || '', sync: x.sync && x.sync.status, agent: x.agent && x.agent.ok } });
    return { ok: true };
  }
  /* @hub @station — the desk's read */
  function read(id) { const all = k.readStationConfig(); if (id) return { ok: true, id: String(id), row: all[String(id)] || null }; return { ok: true, stations: all }; }
  return { want: want, mine: mine, applied: applied, diag: diag, read: read };
}
module.exports = { kit: kit, storeFor: storeFor, SETTABLE: SETTABLE, cleanValue: cleanValue, cleanDiag: cleanDiag };
