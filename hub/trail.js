'use strict';
function kit(env) {
  var fs = env.fs || require('fs'), path = env.path || require('path'), DATADIR = env.DATADIR;
const TRAILFILE = path.join(DATADIR, 'trail.jsonl');
/* @trail @storage */
function trailAppend(rows, dev){
  if (!Array.isArray(rows) || !rows.length) return 0;
  let n = 0, out = '';
  for (const r of rows.slice(0, 500)) {
    if (!r || typeof r !== 'object') continue;
    const e = { ts: +r.ts || Date.now(), dev: String(dev || '').slice(0, 60), kind: String(r.kind || '').slice(0, 24),
      what: String(r.what || '').slice(0, 120), emp: String(r.emp || '').slice(0, 60),
      ws: String(r.ws || '').slice(0, 60), store: (r.store != null ? r.store : ''), screen: String(r.screen || '').slice(0, 24) };
    if (r.cid)   e.cid   = String(r.cid).slice(0, 40);
    if (r.who)   e.who   = String(r.who).slice(0, 60);
    if (r.order) e.order = String(r.order).slice(0, 24);
    if (r.hsl)   e.hsl   = String(r.hsl).slice(0, 24);
    if (r.n != null) e.n = +r.n;
    out += JSON.stringify(e) + '\n'; n++;
  }
  if (!out) return 0;
  try { fs.appendFileSync(TRAILFILE, out); } catch (e) { console.log('  ⚠ could not append the trail: ' + e.message); return 0; }
  return n;
}
/* @trail */
function trailRead(opts){
  opts = opts || {};
  const want = k => String(opts[k] || '').trim().toLowerCase();
  const wHsl = want('hsl'), wOrder = want('order'), wCid = want('cid'), wEmp = want('emp'), wKind = want('kind'), wQ = want('q');
  const since = +opts.since || 0, limit = Math.min(2000, Math.max(1, +opts.limit || 300));
  const rows = [];
  try {
    if (!fs.existsSync(TRAILFILE)) return { rows: [], exists: false };
    const lines = fs.readFileSync(TRAILFILE, 'utf8').split('\n');
    for (let i = lines.length - 1; i >= 0; i--) {
      const l = lines[i]; if (!l) continue;
      let r = null; try { r = JSON.parse(l); } catch (e) { continue; }
      if (since && (r.ts || 0) < since) break;
      if (wHsl   && String(r.hsl   || '').toLowerCase() !== wHsl) continue;
      if (wOrder && String(r.order || '').toLowerCase() !== wOrder) continue;
      if (wCid   && String(r.cid   || '').toLowerCase() !== wCid) continue;
      if (wEmp   && String(r.emp   || '').toLowerCase().indexOf(wEmp) < 0) continue;
      if (wKind  && String(r.kind  || '').toLowerCase() !== wKind) continue;
      if (wQ && (String(r.what || '') + ' ' + String(r.who || '') + ' ' + String(r.order || '') + ' ' + String(r.hsl || ''))
                 .toLowerCase().indexOf(wQ) < 0) continue;
      rows.push(r);
      if (rows.length >= limit) return { rows: rows, exists: true, truncated: true };
    }
  } catch (e) { return { rows: rows, exists: true, error: e.message }; }
  return { rows: rows, exists: true, truncated: false };
}
  return { trailAppend: trailAppend, trailRead: trailRead };
}
const TRAIL_ASIDE = 8 * 1024 * 1024, CHUNK = 64 * 1024;
const PATH_KINDS = require('../core/trail').PATH_KINDS;
const PATH_LINE = new RegExp('"kind":"(?:' + PATH_KINDS.join('|') + ')"');
/* @trail @storage — a file's non-empty lines from its END, one at a time */
function eachLineBack(fs, file, each) {
  const fd = fs.openSync(file, 'r');
  try {
    let pos = fs.fstatSync(fd).size, carry = null;
    while (pos > 0) {
      const n = Math.min(CHUNK, pos); pos -= n;
      const piece = Buffer.allocUnsafe(n); fs.readSync(fd, piece, 0, n, pos);
      const b = carry ? Buffer.concat([piece, carry]) : piece; let end = b.length;
      while (end > 0) { const i = b.lastIndexOf(0x0A, end - 1); if (i < 0) break; if (end > i + 1 && each(b.toString('utf8', i + 1, end))) return true; end = i; }
      carry = Buffer.from(b.subarray(0, end));
    }
    if (carry && carry.length && each(carry.toString('utf8'))) return true;
  } finally { fs.closeSync(fd); }
  return false;
}
/* @trail @storage */
function storeCapped(rows) {
  if (!Array.isArray(rows)) return rows;
  return rows.slice(0, 500).map(function (r) {
    if (!r || typeof r !== 'object' || r.store == null || typeof r.store === 'number') return r;
    return Object.assign({}, r, { store: typeof r.store === 'string' ? r.store.slice(0, 24) : '' });
  });
}
/* @trail @hub */
function trailFor(o) {
  const fs = o.fs || require('fs'), path = require('path'), dir = o.dataDir, file = path.join(dir, 'trail.jsonl');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
  const baseFs = o.fs || require('fs'), cfs = Object.create(baseFs); let wrote = 0;
  cfs.appendFileSync = function (f, d) { const r = baseFs.appendFileSync(f, d); wrote += Buffer.byteLength(String(d)); return r; };
  const k = kit({ DATADIR: dir, fs: cfs }), aside = o.asideBytes > 0 ? o.asideBytes : TRAIL_ASIDE;
  const stampOf = function (t) { const d = new Date(t), p = function (n) { return String(n).padStart(2, '0'); }; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); };
  /* @trail @storage */
  function setAside() {
    let size = 0; try { size = fs.statSync(file).size; } catch (e) { return null; }
    if (size <= aside) return null;
    let name = 'trail-' + stampOf(Date.now()) + '.jsonl'; for (let i = 2; fs.existsSync(path.join(dir, name)); i++) name = 'trail-' + stampOf(Date.now()) + '-' + i + '.jsonl';
    const r = o.rotate ? o.rotate('trail.jsonl', name) : null;
    if (r === null) { fs.renameSync(file, path.join(dir, name)); return { ok: true, aside: name }; }
    if (!r.ok) console.log('  ⚠ the tap trail was not set aside: ' + r.why);
    return r;
  }
  /* @trail — the trails set aside, newest first */
  function asides() { let l = []; try { l = fs.readdirSync(dir).filter(function (n) { return /^trail-\d{8}-\d{6}(-\d+)?\.jsonl$/.test(n); }); } catch (e) {}
    const key = function (n) { const m = /^trail-(\d{8}-\d{6})(?:-(\d+))?\.jsonl$/.exec(n); return [m[1], Number(m[2] || 1)]; };
    return l.sort(function (a, b) { const x = key(a), y = key(b); return x[0] < y[0] ? 1 : x[0] > y[0] ? -1 : y[1] - x[1]; }).map(function (n) { return path.join(dir, n); }); }
  /* @trail */
  function trailRead(opts) {
    opts = opts || {};
    const want = function (key) { return String(opts[key] || '').trim().toLowerCase(); };
    const wHsl = want('hsl'), wOrder = want('order'), wCid = want('cid'), wEmp = want('emp'), wKind = want('kind'), wQ = want('q');
    const noPath = !opts.path && !wKind;
    const since = +opts.since || 0, limit = Math.min(2000, Math.max(1, +opts.limit || 300));
    const rows = []; let stop = false, full = false;
    try {
      if (!fs.existsSync(file)) return { rows: [], exists: false };
      const look = function (l) {
        if (noPath && PATH_LINE.test(l)) return false;
        let r = null; try { r = JSON.parse(l); } catch (e) { return false; }
        if (noPath && PATH_KINDS.indexOf(r && r.kind) >= 0) return false;
        if (since && (r.ts || 0) < since) { stop = true; return true; }
        if (wHsl   && String(r.hsl   || '').toLowerCase() !== wHsl) return false;
        if (wOrder && String(r.order || '').toLowerCase() !== wOrder) return false;
        if (wCid   && String(r.cid   || '').toLowerCase() !== wCid) return false;
        if (wEmp   && String(r.emp   || '').toLowerCase().indexOf(wEmp) < 0) return false;
        if (wKind  && String(r.kind  || '').toLowerCase() !== wKind) return false;
        if (wQ && (String(r.what || '') + ' ' + String(r.who || '') + ' ' + String(r.order || '') + ' ' + String(r.hsl || '')).toLowerCase().indexOf(wQ) < 0) return false;
        rows.push(r);
        if (rows.length >= limit) { full = true; return true; }
        return false;
      };
      const files = [file].concat(asides());
      for (let i = 0; i < files.length && !stop && !full; i++) { if (i === 0 || fs.existsSync(files[i])) eachLineBack(fs, files[i], look); }
      if (full) return { rows: rows, exists: true, truncated: true };
    } catch (e) { return { rows: rows, exists: true, error: e.message }; }
    return { rows: rows, exists: true, truncated: false };
  }
  return { trailAppend: function (rows, dev) { try { setAside(); } catch (e) { console.log('  ⚠ the tap trail could not be set aside: ' + e.message); } return k.trailAppend(storeCapped(rows), dev); },
    trailRead: trailRead, setAside: setAside, v1: k, wrote: function () { return wrote; } };
}
module.exports = { kit: kit, storeCapped: storeCapped, trailFor: trailFor, eachLineBack: eachLineBack, TRAIL_ASIDE: TRAIL_ASIDE };
