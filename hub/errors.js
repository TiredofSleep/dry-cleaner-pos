'use strict';
function kit(env) {
  var fs = env.fs || require('fs'), path = env.path || require('path'), DATADIR = env.DATADIR, ERR_COUNT = 0;
/* @error — a file-name stamp */
function stamp(ts){ const d = new Date(ts); const p = n => String(n).padStart(2,'0');
  return d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'-'+p(d.getHours())+p(d.getMinutes())+p(d.getSeconds()); }
const ERRFILE = path.join(DATADIR, 'client-errors.jsonl');
/* @error — up to 50 of a tablet's error reports appended, each field length-capped and never data */
function errAppend(rows, dev){
  if (!Array.isArray(rows) || !rows.length) return 0;
  let n = 0, out = '';
  for (const r of rows.slice(0, 50)) {
    if (!r || typeof r !== 'object') continue;
    const e = { ts: +r.ts || Date.now(), dev: String(dev || '').slice(0, 60),
      msg: String(r.msg || '').slice(0, 400), src: String(r.src || '').slice(0, 200),
      line: (r.line != null ? +r.line : null), col: (r.col != null ? +r.col : null),
      stack: String(r.stack || '').slice(0, 1200), kind: String(r.kind || 'error').slice(0, 24),
      screen: String(r.screen || '').slice(0, 24), emp: String(r.emp || '').slice(0, 60),
      appRev: String(r.appRev || '').slice(0, 40), pageAt: (+r.pageAt || 0), n: (+r.n || 1) };
    out += JSON.stringify(e) + '\n'; n++;
  }
  if (!out) return 0;
  try {
    if (fs.existsSync(ERRFILE) && fs.statSync(ERRFILE).size > 32 * 1024 * 1024) {
      fs.renameSync(ERRFILE, path.join(DATADIR, 'client-errors-' + stamp(Date.now()) + '.jsonl'));
    }
    fs.appendFileSync(ERRFILE, out);
    ERR_COUNT += n;
  } catch (e) { return 0; }
  return n;
}
/* @error @admin — the newest error reports */
function errRead(opts){
  opts = opts || {};
  const limit = Number(opts.limit) || 200;
  let txt = ''; try { txt = fs.readFileSync(ERRFILE, 'utf8'); } catch (e) { return { rows: [], groups: [], total: 0 }; }
  const rows = [];
  const lines = txt.split('\n');
  for (let i = lines.length - 1; i >= 0 && rows.length < 4000; i--) {
    const ln = lines[i].trim(); if (!ln) continue;
    try { rows.push(JSON.parse(ln)); } catch (e) {}
  }
  const since = Number(opts.since) || 0;
  const kept = rows.filter(r => r && (+r.ts || 0) >= since);
  const g = {};
  for (const r of kept) {
    const sig = (r.msg || '') + '|' + (r.src || '') + ':' + (r.line == null ? '?' : r.line);
    if (!g[sig]) g[sig] = { sig: sig, msg: r.msg, src: r.src, line: r.line, kind: r.kind, count: 0,
      first: r.ts, last: r.ts, devices: {}, screens: {}, appRevs: {}, stack: r.stack };
    const x = g[sig];
    x.count += (+r.n || 1);
    if (r.ts < x.first) x.first = r.ts;
    if (r.ts > x.last) x.last = r.ts;
    if (r.dev) x.devices[r.dev] = (x.devices[r.dev] || 0) + 1;
    if (r.screen) x.screens[r.screen] = (x.screens[r.screen] || 0) + 1;
    if (r.appRev) x.appRevs[r.appRev] = (x.appRevs[r.appRev] || 0) + 1;
  }
  const groups = Object.keys(g).map(k => g[k]).sort((a, b) => b.last - a.last).slice(0, limit);
  return { rows: kept.slice(0, limit), groups: groups, total: kept.length };
}
  return { errAppend: errAppend, errRead: errRead };
}
/* @error @hub */
function errorsFor(o) {
  const fs = require('fs'), path = require('path'); try { fs.mkdirSync(o.dataDir, { recursive: true }); } catch (e) {}
  const fsx = Object.create(fs); let wrote = 0;
  fsx.appendFileSync = function (f, d) { const r = fs.appendFileSync(f, d); wrote += Buffer.byteLength(String(d)); return r; };
  const counted = function (k) { k.wrote = function () { return wrote; }; return k; };
  if (!o.rotate) return counted(kit({ DATADIR: o.dataDir, fs: fsx }));
  const ERRFILE = path.join(o.dataDir, 'client-errors.jsonl');
  fsx.renameSync = function (from, to) { if (path.resolve(from) !== path.resolve(ERRFILE)) return fs.renameSync(from, to);
    const r = o.rotate('client-errors.jsonl', path.relative(o.dataDir, to).split(path.sep).join('/')); if (r === null) return fs.renameSync(from, to);
    if (!r.ok) console.log('  ⚠ the error record was not set aside: ' + r.why); };
  return counted(kit({ DATADIR: o.dataDir, fs: fsx }));
}
module.exports = { kit: kit, errorsFor: errorsFor };
