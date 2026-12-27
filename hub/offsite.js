'use strict';
const fsM = require('fs'), pathM = require('path'), cryptoM = require('crypto');
const ARTIFACT = 'dcpos-hub.enc', FORMAT = 'dcpos-hub-snapshot', VERSION = 1;
const HOUR = 3600e3, DAY = 24 * HOUR;

/* @backup */
function sha256(buf) { return cryptoM.createHash('sha256').update(buf).digest('hex'); }

/* @backup @storage — which files go into the copy beside the database */
function sideFiles(dataDir, dbFile, photoDir) {
  const out = [], dbAbs = dbFile ? pathM.resolve(dbFile) : null;
  const skip = new Set([pathM.join(dataDir, 'backups'), pathM.join(dataDir, 'offsite'), photoDir || pathM.join(dataDir, 'photos'), pathM.join(dataDir, 'files'), pathM.join(dataDir, 'shelf')].map(function (p) { return pathM.resolve(p); }));
  (function walk(rel) {
    let names = []; try { names = fsM.readdirSync(pathM.join(dataDir, rel), { withFileTypes: true }); } catch (e) { return; }
    names.sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; }).forEach(function (d) {
      const r = rel ? rel + '/' + d.name : d.name, abs = pathM.resolve(pathM.join(dataDir, r));
      if (d.isDirectory()) { if (skip.has(abs) || /^\.(offsite|restore|drill)-/.test(d.name)) return; walk(r); return; }
      if (!d.isFile() || /\.(tmp|part)$/.test(d.name)) return;
      if (dbAbs && (abs === dbAbs || abs.indexOf(dbAbs + '-') === 0)) return;
      out.push(r);
    });
  })('');
  return out;
}
/* @backup @garment — the photo files the hub holds */
function listPhotos(photoDir) {
  let names = []; try { names = fsM.readdirSync(photoDir); } catch (e) { return []; }
  return names.filter(function (n) { return n && n[0] !== '.'; }).sort().map(function (n) { try { const st = fsM.statSync(pathM.join(photoDir, n)); return st.isFile() ? { name: n, bytes: st.size } : null; } catch (e) { return null; } }).filter(Boolean);
}
/* @backup @storage — what a database copy holds */
function countDb(file) {
  const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(file);
  try {
    const facts = db.prepare('SELECT COUNT(*) AS n FROM events').get().n; let devices = 0, epoch = null, head = 0;
    db.prepare('SELECT k, v FROM meta').all().forEach(function (r) { try { const v = JSON.parse(r.v); if (r.k === 'devices' && Array.isArray(v)) devices = v.filter(function (p) { return p && p[1] && !p[1].revoked; }).length; if (r.k === 'epoch') epoch = v; if (r.k === 'head') head = Number(v) || 0; } catch (e) {} });
    return { facts: Number(facts) || 0, devices: devices, epoch: epoch, head: head };
  } finally { try { db.close(); } catch (e) {} }
}

const B64_PIECE = 3 * 1024 * 1024;
/* @backup @storage */
function writeFileLine(fd, rel, buf) {
  fsM.writeSync(fd, '{"path":' + JSON.stringify(rel) + ',"bytes":' + JSON.stringify(buf.length) + ',"sha256":' + JSON.stringify(sha256(buf)) + ',"b64":"');
  for (let i = 0; i < buf.length; i += B64_PIECE) fsM.writeSync(fd, buf.subarray(i, i + B64_PIECE).toString('base64'));
  fsM.writeSync(fd, '"}\n');
}
const B64_SMALL = 48 * 1024;
/* @backup @storage */
function writeFileLineFrom(fd, rel, file) {
  const src = fsM.openSync(file, 'r');
  try {
    const size = fsM.fstatSync(src).size, piece = Buffer.alloc(B64_PIECE), h = cryptoM.createHash('sha256');
    for (let at = 0; at < size;) { const n = fsM.readSync(src, piece, 0, Math.min(B64_PIECE, size - at), at); if (n <= 0) throw new Error('the copy of ' + rel + ' was cut short while it was read'); h.update(piece.subarray(0, n)); at += n; }
    fsM.writeSync(fd, '{"path":' + JSON.stringify(rel) + ',"bytes":' + JSON.stringify(size) + ',"sha256":' + JSON.stringify(h.digest('hex')) + ',"b64":"');
    for (let at = 0; at < size;) { const n = fsM.readSync(src, piece, 0, Math.min(B64_SMALL, size - at), at); if (n <= 0) throw new Error('the copy of ' + rel + ' was cut short while it was read'); fsM.writeSync(fd, piece.subarray(0, n).toString('base64')); at += n; }
    fsM.writeSync(fd, '"}\n');
    return size;
  } finally { fsM.closeSync(src); }
}
/* @backup @storage */
function snapshotInto(work, o) {
  o.store.copyTo(pathM.join(work, 'hub.db'));
  const files = [];
  sideFiles(o.dataDir, o.dbFile, o.photoDir).forEach(function (rel) {
    const dest = pathM.join(work, 'files', rel);
    try { fsM.mkdirSync(pathM.dirname(dest), { recursive: true, mode: 0o700 }); fsM.copyFileSync(pathM.join(o.dataDir, rel), dest); files.push(rel); } catch (e) {}
  });
  return files;
}
/* @backup @storage */
function packFrom(o) {
  const C = require('./backupcrypto').cryptoFor({}), b = bundleFrom(o);
  const tmpOut = pathM.join(o.work, ARTIFACT);
  C.encrypt(b.bundle, tmpOut, b.pass);
  const back = readArtifact(tmpOut, b.pass);
  if (back.header.facts !== b.db.facts || back.files.length !== b.files) throw new Error('the copy did not read back whole');
  return packDone(o, b, tmpOut);
}
/* @backup @storage */
function bundleFrom(o) {
  const pass = String(o.pass || ''), now = o.now || Date.now(), work = o.work;
  if (!pass) throw new Error('no DCPOS_V2_BACKUP_KEY on the hub — nothing leaves the server until the owner sets it');
  const dbCopy = pathM.join(work, 'hub.db');
  const db = countDb(dbCopy), photos = listPhotos(o.photoDir), bundle = pathM.join(work, 'bundle.jsonl');
  const fd = fsM.openSync(bundle, 'w', 0o600); let files = 0, bytes = 0;
  const put = function (rel, buf) { writeFileLine(fd, rel, buf); files++; bytes += buf.length; };
  try {
    fsM.writeSync(fd, JSON.stringify({ format: FORMAT, v: VERSION, at: now, epoch: db.epoch, head: db.head, facts: db.facts, devices: db.devices, photos: photos }) + '\n');
    bytes += writeFileLineFrom(fd, 'hub.db', dbCopy); files++;
    (o.files || []).forEach(function (rel) {
      let buf; try { buf = fsM.readFileSync(pathM.join(work, 'files', rel)); } catch (e) { return; }
      if (/\.jsonl$/.test(rel)) { const k = buf.lastIndexOf(10); buf = k >= 0 ? buf.subarray(0, k + 1) : Buffer.alloc(0); }
      put(rel, buf);
    });
    fsM.writeSync(fd, JSON.stringify({ end: true, files: files }) + '\n');
  } finally { fsM.closeSync(fd); }
  return { pass: pass, now: now, db: db, photos: photos, bundle: bundle, files: files, bytes: bytes };
}
/* @backup @storage */
function packDone(o, b, tmpOut) {
  const outDir = pathM.join(o.dataDir, 'offsite'); fsM.mkdirSync(outDir, { recursive: true, mode: 0o700 });
  fsM.renameSync(tmpOut, pathM.join(outDir, ARTIFACT));
  return { ok: true, at: b.now, file: pathM.join(outDir, ARTIFACT), bytes: fsM.statSync(pathM.join(outDir, ARTIFACT)).size, plainBytes: b.bytes, files: b.files, facts: b.db.facts, head: b.db.head, epoch: b.db.epoch, devices: b.db.devices, photos: b.photos.length };
}
/* @backup @storage */
async function packFromSoft(o) {
  const b = bundleFrom(o), tmpOut = pathM.join(o.work, ARTIFACT);
  await encryptSoft(b.bundle, tmpOut, b.pass);
  await checkSoft(tmpOut, b.bundle, b.pass);
  return packDone(o, b, tmpOut);
}
const ENC_N = 1 << 15, ENC_R = 8, ENC_P = 1, ENC_MAGIC = 'DCPOSENC1', ENC_HDR = 81;
/* @backup @storage */
function encryptSoft(inFile, outFile, pass) {
  const zlib = require('zlib'), { pipeline, Writable } = require('stream');
  const salt = cryptoM.randomBytes(32), iv = cryptoM.randomBytes(12);
  const key = cryptoM.scryptSync(String(pass || ''), salt, 32, { N: ENC_N, r: ENC_R, p: ENC_P, maxmem: 512 * 1024 * 1024 });
  const c = cryptoM.createCipheriv('aes-256-gcm', key, iv), head = Buffer.alloc(ENC_HDR), tmp = outFile + '.part';
  head.write(ENC_MAGIC, 0, 'ascii'); head.writeUInt32LE(ENC_N, 9); head.writeUInt32LE(ENC_R, 13); head.writeUInt32LE(ENC_P, 17); salt.copy(head, 21); iv.copy(head, 53);
  const fd = fsM.openSync(tmp, 'w', 0o600); let closed = false;
  const close = function () { if (!closed) { closed = true; fsM.closeSync(fd); } };
  return new Promise(function (resolve, reject) {
    try { fsM.writeSync(fd, head); } catch (e) { close(); try { fsM.unlinkSync(tmp); } catch (_) {} reject(e); return; }
    const sink = new Writable({ write: function (chunk, enc, cb) { try { fsM.writeSync(fd, chunk); cb(); } catch (e) { cb(e); } } });
    pipeline(fsM.createReadStream(inFile, { highWaterMark: 1 << 20 }), zlib.createGzip({ level: 9 }), c, sink, function (err) {
      try { if (err) throw err; fsM.writeSync(fd, c.getAuthTag(), 0, 16, 65); close(); fsM.renameSync(tmp, outFile); resolve({ out: fsM.statSync(outFile).size }); }
      catch (e) { close(); try { fsM.unlinkSync(tmp); } catch (_) {} reject(e); }
    });
  });
}
/* @backup @storage */
function checkSoft(encFile, plainFile, pass) {
  const zlib = require('zlib'), { pipeline, Writable } = require('stream');
  return new Promise(function (resolve, reject) {
    let pf = null; const shut = function () { if (pf !== null) { try { fsM.closeSync(pf); } catch (_) {} pf = null; } };
    try {
      const h = Buffer.alloc(ENC_HDR), ef = fsM.openSync(encFile, 'r'); let got = 0; try { got = fsM.readSync(ef, h, 0, ENC_HDR, 0); } finally { fsM.closeSync(ef); }
      if (got < ENC_HDR || h.subarray(0, 9).toString('ascii') !== ENC_MAGIC) throw new Error('not one of the hub\'s encrypted backups (bad magic) — is this the right file?');
      const key = cryptoM.scryptSync(String(pass || ''), h.subarray(21, 53), 32, { N: h.readUInt32LE(9), r: h.readUInt32LE(13), p: h.readUInt32LE(17), maxmem: 512 * 1024 * 1024 });
      const d = cryptoM.createDecipheriv('aes-256-gcm', key, h.subarray(53, 65)); d.setAuthTag(h.subarray(65, 81));
      pf = fsM.openSync(plainFile, 'r'); const size = fsM.fstatSync(pf).size; let at = 0, buf = Buffer.alloc(0);
      const cmp = new Writable({ write: function (chunk, enc, cb) {
        try {
          if (at + chunk.length > size) throw new Error('the copy reads back longer than what was packed');
          if (buf.length < chunk.length) buf = Buffer.alloc(chunk.length);
          const n = fsM.readSync(pf, buf, 0, chunk.length, at);
          if (n !== chunk.length || Buffer.compare(buf.subarray(0, n), chunk) !== 0) throw new Error('the copy does not read back as what was packed (byte ' + at + ')');
          at += n; cb();
        } catch (e) { cb(e); }
      } });
      pipeline(fsM.createReadStream(encFile, { start: ENC_HDR, highWaterMark: 1 << 20 }), d, zlib.createGunzip(), cmp, function (err) {
        shut();
        if (err) { reject(/unsupported state|authenticate/i.test(String(err.message)) || /^Z_/.test(String(err.code || '')) ? new Error('could not decrypt — wrong passphrase, or the file has been altered') : err); return; }
        if (at !== size) { reject(new Error('the copy is cut short (' + at + ' of ' + size + ' bytes read back)')); return; }
        resolve(size);
      });
    } catch (e) { shut(); reject(e); }
  });
}
/* @backup @hub */
function lowPriority(osStub) { try { (osStub || require('os')).setPriority(19); return true; } catch (e) { return false; } }
/* @backup @storage — ONE COPY OF THE WHOLE HUB, encrypted */
function pack(o) {
  const pass = String(o.pass || ''), now = o.now || Date.now();
  if (!pass) throw new Error('no DCPOS_V2_BACKUP_KEY on the hub — nothing leaves the server until the owner sets it');
  if (!o.store || typeof o.store.copyTo !== 'function') throw new Error('this hub has no database to copy');
  fsM.mkdirSync(o.dataDir, { recursive: true });
  const work = fsM.mkdtempSync(pathM.join(o.dataDir, '.offsite-'));
  try {
    const files = snapshotInto(work, o);
    return packFrom({ work: work, files: files, dataDir: o.dataDir, photoDir: o.photoDir, pass: pass, now: now });
  } finally { try { fsM.rmSync(work, { recursive: true, force: true }); } catch (e) {} }
}

const BIG_LINE = 1 << 20, B64_READ = 4 * 1024 * 1024;
/* @backup @storage — a big file line */
function bigFileLine(plain, r) {
  const s = r[0], e = r[1], head = plain.toString('utf8', s, Math.min(e, s + 4096)), k = head.indexOf(',"b64":"');
  if (head.indexOf('{"path":') !== 0 || k < 0 || plain[e - 2] !== 0x22 || plain[e - 1] !== 0x7d) return null;
  let meta = null; try { meta = JSON.parse(head.slice(0, k) + '}'); } catch (x) { return null; }
  const a = s + Buffer.byteLength(head.slice(0, k + 8), 'utf8'), z = e - 2;
  if (plain.indexOf(0x22, a) !== z) return null; const bs = plain.indexOf(0x5c, a); if (bs >= 0 && bs < z) return null;
  const parts = []; for (let i = a; i < z; i += B64_READ) parts.push(Buffer.from(plain.toString('latin1', i, Math.min(z, i + B64_READ)), 'base64'));
  return { path: meta.path, bytes: meta.bytes, sha256: meta.sha256, buf: Buffer.concat(parts) };
}
/* @backup @storage — open a copy and prove it is whole */
function readArtifact(file, pass) {
  const C = require('./backupcrypto').cryptoFor({});
  const plain = C.decrypt(file, null, String(pass || ''));
  const L = []; for (let s = 0; s < plain.length;) { let e = plain.indexOf(10, s); if (e < 0) e = plain.length; L.push([s, e]); s = e + 1; }
  const text = function (r) { return plain.toString('utf8', r[0], r[1]); };
  let header = null; try { header = JSON.parse(text(L[0])); } catch (e) { header = null; }
  if (!header || header.format !== FORMAT) throw new Error('this is not a copy of a hub (no ' + FORMAT + ' header)');
  if (!(Number(header.v) <= VERSION)) throw new Error('this copy was made by a newer version (format ' + header.v + ') — restore it with that version');
  const files = [], seen = new Set(); let end = null;
  for (let i = 1; i < L.length; i++) {
    let r = L[i][1] - L[i][0] > BIG_LINE ? bigFileLine(plain, L[i]) : null, buf = null;
    if (r) buf = r.buf; else { try { r = JSON.parse(text(L[i])); } catch (e) { throw new Error('line ' + (i + 1) + ' of the copy is not whole'); } }
    if (r && r.end) { end = r; break; }
    if (!r || typeof r.path !== 'string' || (buf === null && typeof r.b64 !== 'string')) throw new Error('line ' + (i + 1) + ' of the copy is not a file');
    if (buf === null) buf = Buffer.from(r.b64, 'base64');
    if (buf.length !== r.bytes || sha256(buf) !== r.sha256) throw new Error('the copy of ' + r.path + ' does not match its SHA-256');
    if (seen.has(r.path)) throw new Error('the copy names ' + r.path + ' twice'); seen.add(r.path);
    files.push({ path: r.path, bytes: buf.length, sha256: r.sha256, buf: buf });
  }
  if (!end || end.files !== files.length) throw new Error('the copy is cut short (' + files.length + ' file(s) read, the end mark ' + (end ? 'says ' + end.files : 'is missing') + ')');
  if (!seen.has('hub.db')) throw new Error('the copy holds no database');
  return { header: header, files: files };
}

const REPORT = 'RESTORE-REPORT ';
const CHILD_ENV = ['PATH', 'TZ', 'HOME', 'USERPROFILE', 'TEMP', 'TMP', 'TMPDIR', 'LANG', 'LC_ALL', 'SYSTEMROOT', 'WINDIR', 'SYSTEMDRIVE', 'COMSPEC', 'PATHEXT'];
/* @backup @storage — the restore check's own environment */
function childEnv(src) { const out = {}; Object.keys(src || {}).forEach(function (k) { if (CHILD_ENV.indexOf(k.toUpperCase()) >= 0 && src[k] != null) out[k] = String(src[k]); }); return out; }
/* @backup @hub */
function lastToKeep(file) { if (!file && process.platform !== 'linux') return false; try { fsM.writeFileSync(file || '/proc/self/oom_score_adj', '1000'); return true; } catch (e) { return false; } }
const LIMITS = { pack: 10 * 60 * 1000, drill: 15 * 60 * 1000 };
const ANSWER_MAX = 8 * 1024 * 1024;
/* @backup @storage — a time limit in words */
function limitWords(ms) { return ms >= 60000 ? Math.round(ms / 60000) + ' minute' + (Math.round(ms / 60000) === 1 ? '' : 's') : (Math.round(ms / 100) / 10) + ' seconds'; }
/* @backup @storage @hub */
function runApart(script, args, what, limitMs, onChild) {
  return new Promise(function (resolve, reject) {
    let child = null, out = '', err = '', late = false, done = false, timer = null;
    const finish = function (e, rep) { if (done) return; done = true; if (timer) clearTimeout(timer); if (e) reject(e); else resolve(rep); };
    try { child = require('child_process').spawn(process.execPath, [script, '--child'], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env: childEnv(process.env) }); }
    catch (e) { finish(new Error(what + ' could not start its own process: ' + e.message)); return; }
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
    child.stdout.on('data', function (d) { if (out.length < ANSWER_MAX) out += d; });
    child.stderr.on('data', function (d) { err = (err + d).slice(-4096); });
    child.on('error', function (e) { finish(new Error(what + ' could not start its own process: ' + e.message)); });
    child.on('close', function (code, signal) {
      if (late) { finish(new Error(what + '\'s own process took longer than ' + limitWords(limitMs) + ' and was stopped')); return; }
      const line = out.split('\n').filter(function (l) { return l.indexOf(REPORT) === 0; }).pop();
      if (!line) { finish(new Error(what + '\'s own process gave no answer (exit ' + code + (signal ? ', ' + signal : '') + ')' + (err.trim() ? ': ' + err.trim().split('\n').slice(-1)[0].slice(0, 200) : ''))); return; }
      let rep = null; try { rep = JSON.parse(line.slice(REPORT.length)); } catch (e) { finish(new Error(what + '\'s own process gave an answer that is not whole')); return; }
      if (rep && rep.error) { finish(new Error(rep.error)); return; }
      finish(null, rep);
    });
    timer = setTimeout(function () { late = true; try { child.kill('SIGKILL'); } catch (e) {} }, Math.max(1, Number(limitMs) || LIMITS.pack));
    child.stdin.on('error', function () {});
    child.stdin.end(JSON.stringify(args || {}));
    if (typeof onChild === 'function') { try { onChild(child); } catch (e) {} }
  });
}
/* @backup @storage */
function restoreApart(args, limitMs, onChild) {
  return runApart(pathM.join(__dirname, 'restore.js'), args, 'the restore check', limitMs || LIMITS.drill, onChild);
}
/* @backup @storage */
function packApart(args, limitMs, onChild) {
  return runApart(__filename, args, 'the off-site copy', limitMs || LIMITS.pack, onChild);
}
/* @backup @hub @storage — the hub's off-site leg */
function offsiteFor(o) {
  const dataDir = o.dataDir, stateFile = pathM.join(dataDir, 'offsite-state.json'), verifyFile = pathM.join(dataDir, 'backup-verify.json');
  const nowFn = o.now || Date.now, log = o.log || function (m) { try { console.error(m); } catch (e) {} };
  const pass = function () { return String(((o.env || process.env).DCPOS_V2_BACKUP_KEY) || ''); };
  /* @backup @storage — what the last attempts said, read back from disk */
  function readJ(f) { try { const j = JSON.parse(fsM.readFileSync(f, 'utf8')); return (j && typeof j === 'object') ? j : null; } catch (e) { return null; } }
  let st = readJ(stateFile) || {};
  /* @backup @error */
  function tellFail(step, info) { if (typeof o.alert !== 'function') return; try { o.alert(step, info || {}); } catch (e) {} }
  /* @backup @storage — the state written whole */
  function saveState() { try { fsM.mkdirSync(dataDir, { recursive: true }); const t = stateFile + '.tmp'; fsM.writeFileSync(t, JSON.stringify(st, null, 1)); fsM.renameSync(t, stateFile); } catch (e) { log('  ⚠ backup: could not write ' + stateFile + ': ' + e.message); } }
  /* @backup @hub — how long a child may run */
  function limitOf(k) { return (o.limits && Number(o.limits[k]) > 0) ? Number(o.limits[k]) : LIMITS[k]; }
  let running = null, current = null, closed = false;
  /* @backup @hub — the one slot taken for job and its run started */
  function exclusive(job, now, run) {
    if (closed) return Promise.resolve({ ok: false, closed: true, error: 'the hub is closing — nothing new is started' });
    if (running) return Promise.resolve(busyAnswer(now));
    running = { job: job, since: now, child: null, dir: null };
    let p; try { p = Promise.resolve(run()); } catch (e) { p = Promise.reject(e); }
    p = p.finally(function () { if (current === p) { running = null; current = null; } });
    current = p; return p;
  }
  /* @backup @hub — the answer while a run is going */
  function busyAnswer(now) {
    const mins = Math.max(0, Math.round(((now || nowFn()) - running.since) / 60000));
    return { ok: false, busy: { job: running.job, since: running.since }, error: 'the ' + running.job + ' started ' + (mins ? mins + ' minute' + (mins === 1 ? '' : 's') + ' ago' : 'less than a minute ago') + ' is still running — one at a time; nothing else was started' };
  }
  /* @backup @storage — the running child's process and scratch folder, for close() and the sweep */
  function holding(dir) { return function (child) { if (running) { running.child = child; running.dir = dir; } }; }
  /* @backup @storage — one copy now */
  function packNow(now) { now = now || nowFn(); return exclusive('off-site copy', now, function () { return packRun(now); }); }
  /* @backup @storage */
  async function packRun(now) {
    let work = null;
    try {
      const p = pass();
      if (!p) throw new Error('no DCPOS_V2_BACKUP_KEY on the hub — nothing leaves the server until the owner sets it');
      if (!o.store || typeof o.store.copyTo !== 'function') throw new Error('this hub has no database to copy');
      fsM.mkdirSync(dataDir, { recursive: true }); work = fsM.mkdtempSync(pathM.join(dataDir, '.offsite-'));
      if (running) running.dir = work;
      const files = snapshotInto(work, { store: o.store, dataDir: dataDir, dbFile: o.dbFile, photoDir: o.photoDir }), headAtCopy = o.hub ? o.hub.head : null;
      const r = await module.exports.packApart({ work: work, files: files, dataDir: dataDir, photoDir: o.photoDir, pass: p, now: now }, limitOf('pack'), holding(work));
      if (closed) throw new Error('the hub closed');
      st.last = { at: now, ok: true, bytes: r.bytes, files: r.files, facts: r.facts, head: r.head, devices: r.devices, photos: r.photos }; st.lastOk = st.last; st.lastHead = headAtCopy == null ? r.head : headAtCopy; st.failStreak = 0; saveState(); return r;
    } catch (e) {
      if (closed) return { ok: false, closed: true, error: 'the hub closed while the copy was being made — nothing was kept; the next start tries again' };
      st.last = { at: now, ok: false, error: String((e && e.message) || e).slice(0, 300) }; st.failStreak = (Number(st.failStreak) || 0) + 1; saveState();
      log('  ⚠ backup: the off-site copy was NOT written — ' + st.last.error); tellFail('copy', { error: st.last.error, streak: st.failStreak }); return { ok: false, error: st.last.error };
    } finally { if (work) { try { fsM.rmSync(work, { recursive: true, force: true }); } catch (e) {} } }
  }
  /* @backup @garment — new photos into the outbox */
  function photosNow(now, cap) {
    if (!pass()) return { code: 2, made: 0, failed: 0 };
    const r = require('./backupcrypto').photosFor({ photoDir: o.photoDir, outbox: pathM.join(dataDir, 'offsite', 'photos'), ledger: pathM.join(dataDir, 'photos-backed.txt'), pass: pass() }).run(cap || 10);
    st.photos = { at: now || nowFn(), code: r.code, made: r.made, failed: r.failed, outbox: r.outbox, error: r.errors.length ? r.errors.slice(-1)[0].slice(0, 300) : null }; saveState();
    if (r.failed || r.code === 1) { log('  ⚠ backup: ' + r.failed + ' photo(s) were not backed up — ' + (st.photos.error || '')); tellFail('photos', { failed: r.failed, error: st.photos.error }); }
    return r;
  }
  /* @backup @storage — THE RESTORE CHECK */
  function drill(now) { now = now || nowFn(); return exclusive('restore check', now, function () { return drillRun(now); }); }
  /* @backup @storage — the restore check's run */
  async function drillRun(now) {
    const art = pathM.join(dataDir, 'offsite', ARTIFACT), res = { at: now, ok: false };
    let scratch = null;
    try {
      fsM.mkdirSync(dataDir, { recursive: true }); scratch = fsM.mkdtempSync(pathM.join(dataDir, '.drill-'));
      if (running) running.dir = scratch;
      if (!fsM.existsSync(art)) throw new Error('no off-site copy has been written yet');
      const rep = await module.exports.restoreApart({ from: art, to: pathM.join(scratch, 'data'), pass: pass(), now: now }, limitOf('drill'), holding(scratch));
      if (closed) throw new Error('the hub closed');
      res.artifactAt = rep.copyAt; res.counts = { facts: rep.facts, customers: rep.customers, orders: rep.orders, devices: rep.devices, files: rep.files };
      if (o.hub) {
        res.live = { head: o.hub.head, facts: o.hub.head };
        res.prefixMatches = factsDigest(o.hub, rep.head) === rep.digest;
        if (!res.prefixMatches) throw new Error('the restored facts are NOT the live hub\'s first ' + rep.head + ' (a copy of another hub, or the live store was changed)');
      }
      res.ok = true; res.invariants = 'every fact verified; the first ' + rep.head + ' are the live hub\'s own, in order';
    } catch (e) {
      if (closed) return { at: now, ok: false, closed: true, error: 'the hub closed while the restore check ran — nothing was kept; the next start tries again' };
      res.ok = false; res.error = String((e && e.message) || e).slice(0, 300); log('  ⚠ backup: the restore check FAILED — ' + res.error); tellFail('restore-check', { error: res.error });
    }
    finally { if (scratch) { try { fsM.rmSync(scratch, { recursive: true, force: true }); } catch (e) {} } }
    try { fsM.writeFileSync(verifyFile, JSON.stringify(res, null, 1)); } catch (e) { log('  ⚠ backup: could not write ' + verifyFile); }
    return res;
  }
  /* @backup @storage — a pack's or a restore check's scratch folder */
  function sweepScratch(now) {
    const gone = [], mine = running && running.dir ? pathM.resolve(running.dir) : null; let names = []; try { names = fsM.readdirSync(dataDir, { withFileTypes: true }); } catch (e) { return gone; }
    names.forEach(function (d) { if (!d.isDirectory() || !/^\.(offsite|drill)-/.test(d.name)) return; const p = pathM.join(dataDir, d.name); if (mine && pathM.resolve(p) === mine) return; try { if (now - fsM.statSync(p).mtimeMs > HOUR) { fsM.rmSync(p, { recursive: true, force: true }); gone.push(d.name); } } catch (e) {} });
    return gone;
  }
  /* @backup @hub — every 10 minutes from the hub's timer */
  /* @backup @watchdog */
  function noteCollected(now) {
    let s; try { s = fsM.statSync(pathM.join(dataDir, 'offsite', ARTIFACT)); } catch (e) { return; }
    const v = readJ(verifyFile), own = v && s.atimeMs >= (v.at || 0) - 60000 && s.atimeMs <= (v.at || 0) + 30 * 60000;
    if (s.atimeMs > s.mtimeMs + 2 * 60000 && !own && s.atimeMs > (st.collectedAt || 0)) { st.collectedAt = Math.round(s.atimeMs); saveState(); }
    if (st.collectedAt && now - st.collectedAt > 3 * DAY) tellFail('not-collected', { at: st.collectedAt, days: Math.floor((now - st.collectedAt) / DAY) });
  }
  function tick(now) {
    now = now || nowFn(); sweepScratch(now); noteCollected(now);
    const last = st.last && st.last.at || 0, head = o.hub ? o.hub.head : 0;
    if (!pass()) { if (!st.last || st.last.error !== 'no key') { st.last = { at: now, ok: false, error: 'no key' }; saveState(); log('  ⚠ backup: DCPOS_V2_BACKUP_KEY is not set — no copy of the shop leaves the server'); } tellFail('no-key'); return Promise.resolve({ off: true }); }
    if (closed) return Promise.resolve({ closed: true });
    if (running) { const b = busyAnswer(now); log('  ⓘ backup: this 10-minute look is skipped — ' + b.error); return Promise.resolve({ busy: b.busy }); }
    const due = (head !== st.lastHead && now - last >= HOUR) || now - last >= DAY || (st.last && !st.last.ok && now - last >= HOUR);
    return exclusive(due ? 'off-site copy' : 'photo copy', now, async function () {
      const out = {};
      if (due) out.pack = await packRun(now);
      if (closed) return out;
      if (running) { running.job = 'photo copy'; running.child = null; running.dir = null; }
      try { out.photos = photosNow(now); } catch (e) { log('  ⚠ backup: photos — ' + e.message); }
      const v = readJ(verifyFile);
      if (!closed && fsM.existsSync(pathM.join(dataDir, 'offsite', ARTIFACT)) && (!v || now - (v.at || 0) >= 7 * DAY)) { if (running) running.job = 'restore check'; out.drill = await drillRun(now); }
      return out;
    });
  }
  /* @backup @hub */
  function close() {
    closed = true;
    if (!running) return Promise.resolve();
    const r = running, waitFor = current;
    if (r.child) { try { r.child.kill('SIGKILL'); } catch (e) {} }
    return Promise.race([Promise.resolve(waitFor).catch(function () {}), new Promise(function (ok) { const t = setTimeout(ok, 5000); if (t.unref) t.unref(); })])
      .then(function () { if (r.dir) { try { fsM.rmSync(r.dir, { recursive: true, force: true }); } catch (e) {} } });
  }
  /* @backup @hub */
  function health(now) {
    now = now || nowFn();
    const art = pathM.join(dataDir, 'offsite', ARTIFACT), v = readJ(verifyFile), out = { keySet: !!pass() };
    try { const s = fsM.statSync(art); out.artifactAt = Math.round(s.mtimeMs); out.artifactAgeHours = Math.round((now - s.mtimeMs) / HOUR * 10) / 10; out.artifactStale = now - s.mtimeMs > DAY + 2 * HOUR; out.artifactBytes = s.size; } catch (e) { out.artifactAt = null; }
    if (st.last) out.lastTry = { at: st.last.at, ok: !!st.last.ok, error: st.last.error || null };
    if (st.photos) out.photos = { outbox: st.photos.outbox || 0, failed: st.photos.failed || 0, error: st.photos.error || null };
    out.verify = v ? { ok: !!v.ok, at: v.at || 0, ageDays: Math.round((now - (v.at || 0)) / DAY * 10) / 10, stale: now - (v.at || 0) > 9 * DAY, error: v.error || null } : { ok: null, never: true };
    if (running) out.running = { job: running.job, since: running.since, minutes: Math.max(0, Math.round((now - running.since) / 60000)) };
    return out;
  }
  /* @backup @hub @admin */
  function backupState(now) {
    now = now || nowFn(); const v = readJ(verifyFile); let out;
    if (v) { const days = (now - (v.at || 0)) / DAY; out = { ok: !!v.ok, at: v.at || 0, ageDays: Math.round(days * 10) / 10, stale: days > 9, customers: (v.counts && v.counts.customers) || 0, orders: (v.counts && v.counts.orders) || 0, invariants: v.invariants || '', error: v.error || undefined }; }
    else out = { ok: null, never: true };
    try { const s = fsM.statSync(pathM.join(dataDir, 'offsite', ARTIFACT)); const a = (now - s.mtimeMs) / DAY; out.artifactAt = Math.round(s.mtimeMs); out.artifactAgeDays = Math.round(a * 10) / 10; out.artifactStale = a > 2; out.artifactBytes = s.size; } catch (e) {   }
    if (st.collectedAt) { out.collectedAt = st.collectedAt; out.collectedDays = Math.floor((now - st.collectedAt) / DAY); }
    if (!pass()) { out.ok = false; out.error = 'DCPOS_V2_BACKUP_KEY is not set on the hub, so no copy of the shop leaves the server'; }
    else if (st.last && !st.last.ok) { out.ok = false; out.error = 'the last copy was not written: ' + st.last.error; }
    return out;
  }
  return { tick: tick, pack: packNow, photos: photosNow, drill: drill, health: health, backupState: backupState, sweepScratch: sweepScratch, close: close, busy: function () { return running ? { job: running.job, since: running.since, pid: running.child ? running.child.pid : null } : null; }, file: pathM.join(dataDir, 'offsite', ARTIFACT) };
}

/* @backup @audit @hub — a hub's facts up to position `to` as one hash */
function factsDigest(hub, to) {
  const h = cryptoM.createHash('sha256'); let at = 0;
  for (;;) { const rows = hub.hashesAfter(at, to, 5000); rows.forEach(function (x) { h.update(x.pos + '|' + x.id + '|' + x.hash + '\n'); }); if (rows.length < 5000) return h.digest('hex'); at = rows[rows.length - 1].pos; }
}
module.exports = { offsiteFor: offsiteFor, factsDigest: factsDigest, restoreApart: restoreApart, packApart: packApart, runApart: runApart, childEnv: childEnv, lastToKeep: lastToKeep, lowPriority: lowPriority, packFromSoft: packFromSoft, encryptSoft: encryptSoft, checkSoft: checkSoft, writeFileLineFrom: writeFileLineFrom, CHILD_ENV: CHILD_ENV, REPORT: REPORT, LIMITS: LIMITS, pack: pack, snapshotInto: snapshotInto, packFrom: packFrom, readArtifact: readArtifact, sideFiles: sideFiles, writeFileLine: writeFileLine, bigFileLine: bigFileLine, ARTIFACT: ARTIFACT, FORMAT: FORMAT };

if (require.main === module && process.argv[2] === '--child') {
  /* @backup @storage */
  lastToKeep();
  lowPriority();
  let a = {};
  (async function () {
    let out;
    try {
      a = JSON.parse(fsM.readFileSync(0, 'utf8') || '{}');
      out = await packFromSoft({ work: a.work, files: a.files, dataDir: a.dataDir, photoDir: a.photoDir, pass: a.pass, now: a.now });
      try { out.priority = require('os').getPriority(); } catch (e) {}
    } catch (e) { out = { error: String((e && e.message) || e).slice(0, 300) }; }
    finally { if (a && a.work && /^\.offsite-/.test(pathM.basename(String(a.work)))) { try { fsM.rmSync(String(a.work), { recursive: true, force: true }); } catch (e) {} } }
    process.stdout.write(REPORT + JSON.stringify(out) + '\n');
  })();
}
