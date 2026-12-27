'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const NAME = /^dcpos-v2-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})\.json\.gz$/;
/* @backup — a snapshot's name stamp */
function stamp(ts) { const d = new Date(ts), p = function (n) { return String(n).padStart(2, '0'); }; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }
const TMPNAME = /^dcpos-v2-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})\.json\.gz\.tmp$/;
/* @backup @storage — a half-written snapshot */
function sweepTmp(dir, now) {
  const swept = []; let names = []; try { names = fs.readdirSync(dir); } catch (e) { return swept; }
  names.forEach(function (f) { const s = TMPNAME.exec(f); if (!s) return; const ts = new Date(+s[1], +s[2] - 1, +s[3], +s[4], +s[5], +s[6]).getTime(); if (now - ts > 3600e3) { try { fs.unlinkSync(path.join(dir, f)); swept.push(f); } catch (e) {} } });
  return swept;
}
/* @backup @storage */
function rotate(dir, now, keepHour) {
  const KEEP = keepHour || 60, kept = [], dropped = [];
  sweepTmp(dir, now);
  let files = []; try { files = fs.readdirSync(dir).filter(function (f) { return NAME.test(f); }).sort().reverse(); } catch (e) { return { kept: kept, dropped: dropped }; }
  const keptHour = {}, keptDay = {}; let recentKept = 0;
  files.forEach(function (f, i) {
    if (i < 30) { recentKept++; kept.push(f); return; }
    const s = NAME.exec(f), ts = new Date(+s[1], +s[2] - 1, +s[3], +s[4], +s[5], +s[6]).getTime(), age = now - ts; let keep = false;
    if (age <= 3600e3 && recentKept < KEEP) { recentKept++; keep = true; }
    else if (age <= 48 * 3600e3) { const b = Math.floor(ts / 3600e3); if (!keptHour[b]) { keptHour[b] = 1; keep = true; } }
    else if (age <= 30 * 86400e3) { const b = Math.floor(ts / 86400e3); if (!keptDay[b]) { keptDay[b] = 1; keep = true; } }
    if (keep) kept.push(f); else { try { fs.unlinkSync(path.join(dir, f)); dropped.push(f); } catch (e) {} }
  });
  return { kept: kept, dropped: dropped };
}
/* @backup @hub @storage */
function heldFacts(hub) { const R = hub.readings; return R ? factPages(hub, R, R.head(), hub.epoch) : (typeof hub.facts === 'function' ? hub.facts() : hub.master || []); }
/* @backup @hub @storage — those facts, a page at a time, up to position `to` under identity `ep` */
function* factPages(hub, R, to, ep) {
  let at = 0;
  while (at < to) { const page = [], upTo = Math.min(to, at + 1000); R.each(at, upTo, function (e) { page.push(e); }); if (hub.epoch !== ep) throw new Error('the hub took a new identity while its snapshot was written'); at = upTo; yield* page; }
}
/* @backup @storage — one snapshot of every fact, written whole then renamed */
function snapshot(dir, hub, now) {
  fs.mkdirSync(dir, { recursive: true });
  const name = 'dcpos-v2-' + stamp(now) + '.json.gz', tmp = path.join(dir, name + '.tmp');
  const facts = heldFacts(hub);   /* @backup — the hub's own facts, a page at a time */
  try { fs.writeFileSync(tmp, zlib.gzipSync(snapshotBytes(hub.epoch, hub.head, now, facts))); fs.renameSync(tmp, path.join(dir, name)); }
  catch (e) { try { fs.unlinkSync(tmp); } catch (_) {} throw e; }
  return name;
}
const SNAP_PIECE = 1 << 20;
/* @backup @storage */
function* snapshotPieces(epoch, head, at, facts) {
  const top = JSON.stringify({ epoch: epoch, head: head, at: at });
  let s = top.slice(0, -1) + (top === '{}' ? '' : ',') + '"facts":[';
  let i = 0; for (const f of facts) { const j = JSON.stringify(f); s += (i++ ? ',' : '') + (j === undefined ? 'null' : j); if (s.length >= SNAP_PIECE) { yield Buffer.from(s, 'utf8'); s = ''; } }
  yield Buffer.from(s + ']}', 'utf8');
}
/* @backup @storage — the snapshot's JSON whole */
function snapshotBytes(epoch, head, at, facts) { return Buffer.concat(Array.from(snapshotPieces(epoch, head, at, facts))); }
/* @backup @storage @hub */
function snapshotSoft(dir, hub, now) {
  return new Promise(function (resolve, reject) {
    let tmp = null, gz = null, out = null, done = false;
    const fail = function (e) {
      if (done) return; done = true; try { if (gz) gz.destroy(); } catch (_) {}
      const t = tmp; let gone = false; const fin = function () { if (gone) return; gone = true; try { if (t) fs.unlinkSync(t); } catch (_) {} reject(e); };
      if (out && !out.closed) { out.once('close', fin); const w = setTimeout(fin, 5000); if (w.unref) w.unref(); try { out.destroy(); } catch (_) { fin(); } } else setImmediate(fin);
    };
    try {
      fs.mkdirSync(dir, { recursive: true });
      const name = 'dcpos-v2-' + stamp(now) + '.json.gz', facts = heldFacts(hub);
      tmp = path.join(dir, name + '.tmp');
      const pieces = snapshotPieces(hub.epoch, hub.head, now, facts);
      gz = zlib.createGzip(); out = fs.createWriteStream(tmp);
      gz.on('error', fail); out.on('error', fail);
      out.on('finish', function () { if (done) return; try { fs.renameSync(tmp, path.join(dir, name)); done = true; resolve(name); } catch (e) { fail(e); } });
      gz.pipe(out);
      const next = function () {
        if (done) return;
        try { const p = pieces.next(); if (p.done) { gz.end(); return; } if (gz.write(p.value)) setImmediate(next); else gz.once('drain', function () { setImmediate(next); }); }
        catch (e) { fail(e); }
      };
      next();
    } catch (e) { fail(e); }
  });
}
/* @backup @hub — at most once an hour, and only when the hub has something new since the last one */
function backupsFor(o) {
  const dir = o.dir, log = o.log || function (m) { try { console.error(m); } catch (e) {} }; let lastHead = -1, lastAt = 0, last = null, lastOk = null, running = null;
  return {
    dir: dir,
    tick: function (now) {
      now = now || Date.now(); if (running || o.hub.head === lastHead || now - lastAt < 3600e3) return null;
      const head = o.hub.head;
      const p = snapshotSoft(dir, o.hub, now).then(function (n) { lastHead = head; lastAt = now; last = lastOk = { at: now, ok: true, name: n }; rotate(dir, now); return n; },
        function (e) { last = { at: now, ok: false, error: String((e && e.message) || e).slice(0, 300) }; log('  ⚠ backup: the hourly snapshot FAILED — ' + last.error); return null; });
      running = p.then(function (n) { running = null; return n; }); return running;
    },
    /* @backup @hub */
    busy: function () { return !!running; },
    /* @backup @hub — the last try and the last good snapshot, with its age in hours */
    state: function (now) { now = now || Date.now(); return { last: last, lastOkAt: lastOk ? lastOk.at : null, ageHours: lastOk ? Math.round((now - lastOk.at) / 360e3) / 10 : null }; },
    rotate: function (now) { return rotate(dir, now || Date.now()); },
    snapshot: function (now) { return snapshot(dir, o.hub, now || Date.now()); }
  };
}
module.exports = { backupsFor: backupsFor, rotate: rotate, snapshot: snapshot, snapshotSoft: snapshotSoft, snapshotBytes: snapshotBytes, snapshotPieces: snapshotPieces, sweepTmp: sweepTmp, NAME: NAME };
