'use strict';
const SHOP = require('../core/shop');
const fsO = require('fs'), pathO = require('path');
const OVERDUE_MS = 8 * 86400000, TOLD_KEEP = 300, READ_MAX = 256 * 1024;
const FAILED_KIND = 'os-update-failed', NOTE_KIND = 'os-update', OVERDUE_KIND = 'os-updates-overdue', OPEN_KIND = 'shop-files-open';

/* @hub @watchdog — one line of os-updates.jsonl as {at, step, kernel, detail}, or null */
function parseLine(line) {
  const s = String(line || '').trim(); if (!s) return null;
  let j = null; try { j = JSON.parse(s); } catch (e) { j = null; }
  if (!j || typeof j !== 'object') {
    const m = /^\{"at":"([^"]*)","step":"([^"]*)"(?:,"kernel":"([^"]*)")?(?:,"detail":"([\s\S]*)")?\}$/.exec(s);
    if (!m) return null; j = { at: m[1], step: m[2], kernel: m[3] || '', detail: m[4] || '' };
  }
  const at = String(j.at || ''), step = String(j.step || ''); if (!at || !step || !isFinite(Date.parse(at))) return null;
  return { at: at, step: step.slice(0, 40), kernel: String(j.kernel || '').slice(0, 80), detail: String(j.detail || '').slice(0, 300) };
}
/* @hub @watchdog — which alert a step raises */
function kindOf(step) {
  const s = String(step || '');
  if (s === 'security-FAILED') return OPEN_KIND;
  if (s.indexOf('FAILED') >= 0) return FAILED_KIND;
  if (s === 'security-changed' || s === 'warning') return NOTE_KIND;
  return null;
}
const AUDIT_KIND = 'weekly-audit';
/* @hub @watchdog @clock — an ISO time as the shop reads it */
function shopTime(iso) {
  try { return new Date(iso).toLocaleString('en-US', { timeZone: SHOP.TIMEZONE, month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return String(iso); }
}
/* @hub @watchdog — the owner's words for one line's alert */
function sayLine(r, kind) {
  const when = shopTime(r.at), what = r.detail ? ': ' + r.detail : '', k = r.kernel ? ' (kernel ' + r.kernel + ')' : '';
  if (kind === OPEN_KIND) return '🔓 The server\'s weekly security look at ' + when + ' found the shop\'s files open to other programs on the server' + what + '. The shop works and the updates are a separate step; it needs closing again this week. The steps are below.';
  if (kind === FAILED_KIND) return '🐧 The server\'s weekly updates FAILED at ' + when + ' — step ' + r.step + what + k + '. The shop may still be running. The steps are below. (os-updates.last.log on the server says why.)';
  if (r.step === 'security-changed') return '🐧 The server\'s weekly security look at ' + when + ' found a change since last week' + what + k + '. If nobody changed the server on purpose, have it looked at this week. The steps are below.';
  return '🐧 The server\'s weekly updates gave a warning at ' + when + what + k + '. Nothing stopped, and nothing is needed today. The steps are below.';
}
/* @hub @watchdog — the weekly-updates watch over one data folder */
function oswatchFor(o) {
  o = o || {};
  const nowFn = typeof o.now === 'function' ? o.now : Date.now;
  const file = o.dataDir ? pathO.join(o.dataDir, 'os-updates.jsonl') : null, toldFile = o.dataDir ? pathO.join(o.dataDir, 'os-updates.told.json') : null;
  let told = null, last = { at: 0, lines: 0, newest: null, raised: 0 };
  /* @hub @watchdog — the keys already told, from os-updates.told.json */
  function toldKeys() {
    if (told) return told; told = [];
    try { const j = JSON.parse(fsO.readFileSync(toldFile, 'utf8')); if (Array.isArray(j)) told = j.map(String).slice(-TOLD_KEEP); } catch (e) {   }
    return told;
  }
  /* @hub @watchdog — keeps the told keys */
  function keepTold() {
    told = told.slice(-TOLD_KEEP);
    try { const tmp = toldFile + '.tmp'; fsO.writeFileSync(tmp, JSON.stringify(told)); fsO.renameSync(tmp, toldFile); } catch (e) {   }
  }
  /* @hub @watchdog — the log's lines */
  function readLines() {
    if (!file) return null;
    let text; try { const st = fsO.statSync(file); if (!st.isFile()) return null;
      if (st.size > READ_MAX) { const fd = fsO.openSync(file, 'r'); try { const b = Buffer.alloc(READ_MAX); fsO.readSync(fd, b, 0, READ_MAX, st.size - READ_MAX); text = b.toString('utf8'); text = text.slice(text.indexOf('\n') + 1); } finally { fsO.closeSync(fd); } }
      else text = fsO.readFileSync(file, 'utf8');
    } catch (e) { return null; }
    return text.split('\n').map(parseLine).filter(Boolean);
  }
  /* @hub @watchdog — one look */
  function tick() {
    const rows = readLines(), t = nowFn(); last.at = t;
    if (!rows) { last.lines = 0; last.newest = null; return 0; }
    const keys = toldKeys(), out = [];
    rows.forEach(function (r) { const kind = kindOf(r.step); if (!kind) return; const key = 'os-update:' + r.at + ':' + r.step; if (keys.indexOf(key) >= 0) return; out.push({ key: key, kind: kind, note: sayLine(r, kind) }); keys.push(key); });
    const newest = rows.reduce(function (m, r) { const x = Date.parse(r.at); return x > m ? x : m; }, 0);
    if (newest && t - newest > OVERDUE_MS) { const key = 'os-updates-overdue:' + new Date(newest).toISOString(); if (keys.indexOf(key) < 0) { keys.push(key);
      out.push({ key: key, kind: OVERDUE_KIND, note: '🐧 The server\'s weekly updates have not run for ' + Math.floor((t - newest) / 86400000) + ' days (the last line in os-updates.jsonl is from ' + shopTime(new Date(newest).toISOString()) + '). They run Sundays 3:30 AM; the job may be switched off. The steps are below.' }); } }
    last.lines = rows.length; last.newest = newest || null;
    if (out.length) { keepTold(); out.forEach(function (a) { try { if (typeof o.notify === 'function') o.notify(a); } catch (e) {   } }); last.raised += out.length; }
    return out.length;
  }
  /* @hub @watchdog @audit */
  function auditTick() {
    let j = null; try { j = JSON.parse(fsO.readFileSync(pathO.join(o.dataDir, 'weekly-audit.json'), 'utf8')); } catch (e) { return 0; }
    const at = Number(j && j.at) || 0, t = nowFn(); if (!at) return 0;
    const say = function (key, note) { const keys = toldKeys(); if (keys.indexOf(key) >= 0) return 0; keys.push(key); keepTold(); try { if (typeof o.notify === 'function') o.notify({ key: key, kind: AUDIT_KIND, note: note }); } catch (e) {   } last.raised++; return 1; };
    const day = shopTime(new Date(at).toISOString());
    if (t - at > 9 * 86400000) return say('weekly-audit-late:' + at, '🔎 The weekly audit has not finished since ' + day + '. It runs by itself on the office computer, Sundays at 5 AM, or when that computer is next turned on. Leave it signed in on Sunday. The steps are below.');
    if (String(j.status) === 'FAIL') return say('weekly-audit:' + at, '🔎 The weekly audit of ' + day + ' FAILED: ' + String(j.why || '').slice(0, 300) + '. The shop works. The steps are below.');
    if (String(j.status) === 'COULD NOT RUN') return say('weekly-audit:' + at, '🔎 The weekly audit of ' + day + ' could not run: ' + String(j.why || '').slice(0, 300) + '. Nothing is known to be wrong. The steps are below.');
    return 0;
  }
  /* @hub @watchdog — numbers only */
  function state() { return { at: last.at, lines: last.lines, newest: last.newest, raised: last.raised }; }
  return { tick: tick, auditTick: auditTick, state: state, file: file };
}
module.exports = { oswatchFor: oswatchFor, parseLine: parseLine, kindOf: kindOf, OVERDUE_MS: OVERDUE_MS, FAILED_KIND: FAILED_KIND, NOTE_KIND: NOTE_KIND, OVERDUE_KIND: OVERDUE_KIND, OPEN_KIND: OPEN_KIND, AUDIT_KIND: AUDIT_KIND };
