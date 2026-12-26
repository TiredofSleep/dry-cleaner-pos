'use strict';
const fsM = require('fs'), pathM = require('path'), cryptoM = require('crypto');
const { openSqliteStore } = require('./sqlite-store');
const { makeHub } = require('./hub');
const offsite = require('./offsite');
fsM.readdirSync(pathM.join(__dirname, '..', 'aggregates')).filter(function (n) { return /\.js$/.test(n); }).sort().forEach(function (n) { require(pathM.join(__dirname, '..', 'aggregates', n)); });

const NAME_MAX = 400, PART_MAX = 255, WIN_DEVICE = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i;
/* @backup @storage — a path from inside a copy, made safe to write under --to */
function safeRel(rel) {
  const s = String(rel || '');
  const bad = function (p) { return !p || p === '.' || p === '..' || /^[a-zA-Z]:/.test(p) || /[. ]$/.test(p) || WIN_DEVICE.test(p) || p.length > PART_MAX; };
  if (!s || s.length > NAME_MAX || /^[a-zA-Z]:|^[\\/]/.test(s) || s.indexOf('\\') >= 0 || /[\u0000-\u001f\u007f]/.test(s) || s.split('/').some(bad)) throw new Error('the copy names a file outside its folder: ' + JSON.stringify(s));
  return s;
}
/* @backup @storage */
function namesSafe(paths, to) {
  const root = pathM.resolve(to), seen = new Map(), files = new Set(), dirs = new Set();
  paths.forEach(function (p) {
    let rel;
    try { rel = safeRel(p); } catch (e) { throw new Error('refusing the whole copy — nothing was written: ' + e.message); }
    const dest = pathM.resolve(root, rel);
    if (dest === root || dest.indexOf(root + pathM.sep) !== 0) throw new Error('refusing the whole copy — nothing was written: the copy names a file outside its folder: ' + JSON.stringify(rel));
    const low = rel.toLowerCase();
    if (seen.has(low)) throw new Error('refusing the whole copy — nothing was written: the copy names one file twice (' + JSON.stringify(seen.get(low)) + ' and ' + JSON.stringify(rel) + ')');
    seen.set(low, rel); files.add(low);
    const parts = low.split('/'); for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
  });
  dirs.forEach(function (d) { if (files.has(d)) throw new Error('refusing the whole copy — nothing was written: the copy names ' + JSON.stringify(seen.get(d)) + ' as a file and as a folder'); });
  return true;
}
/* @backup @storage */
function noLinkUnder(root, rel) {
  let at = pathM.resolve(root); const parts = rel.split('/');
  for (let i = 0; i < parts.length; i++) {
    at = pathM.join(at, parts[i]); let st = null; try { st = fsM.lstatSync(at); } catch (e) { st = null; }
    if (st && (st.isSymbolicLink() || (i < parts.length - 1 && !st.isDirectory()) || (i === parts.length - 1 && !st.isFile()))) throw new Error('refusing to write ' + JSON.stringify(rel) + ': ' + JSON.stringify(parts.slice(0, i + 1).join('/')) + ' in the restore folder is a link or not a plain file or folder');
  }
  return true;
}
/* @backup @fact — the facts in a tablet's ⬇ Full backup file */
function factsOfExport(file) {
  const j = JSON.parse(fsM.readFileSync(file, 'utf8'));
  const list = Array.isArray(j) ? j : (j && Array.isArray(j.facts)) ? j.facts : (j && Array.isArray(j.events)) ? j.events : null;
  if (!list) throw new Error(pathM.basename(file) + ' is not a tablet\'s full backup (no facts in it)');
  return list;
}
/* @backup @garment — photos back from the shop PC's copies */
function restorePhotos(dir, photoDir, pass, listed) {
  const out = { restored: 0, failed: [], missing: [] }; if (!dir) { out.missing = (listed || []).map(function (p) { return p.name; }); return out; }
  const C = require('./backupcrypto').cryptoFor({}); fsM.mkdirSync(photoDir, { recursive: true, mode: 0o700 });
  let names = []; try { names = fsM.readdirSync(dir); } catch (e) { throw new Error('the photos folder cannot be read: ' + dir); }
  names.sort().forEach(function (n) {
    const enc = /\.enc$/.test(n), name = enc ? n.slice(0, -4) : n;
    if (!/^[A-Za-z0-9_.-]+\.(jpg|jpeg|png)$/i.test(name)) return;
    const dest = pathM.join(photoDir, name); if (fsM.existsSync(dest)) return;
    let st = null; try { st = fsM.lstatSync(pathM.join(dir, n)); } catch (e) { st = null; }
    if (!st || !st.isFile()) { out.failed.push(n + ': not a plain file (a link or a folder is never followed)'); return; }
    try { if (enc) C.decrypt(pathM.join(dir, n), dest, pass); else fsM.copyFileSync(pathM.join(dir, n), dest); out.restored++; }
    catch (e) { try { fsM.unlinkSync(dest); } catch (_) {} out.failed.push(n + ': ' + String((e && e.message) || e)); }
  });
  (listed || []).forEach(function (p) { const nm = String((p && p.name) || ''); if (!/^[A-Za-z0-9_.-]+$/.test(nm) || nm === '.' || nm === '..' || !fsM.existsSync(pathM.join(photoDir, nm))) out.missing.push(nm); });
  return out;
}
/* @backup @hub @storage — THE RESTORE */
function restore(o) {
  o = o || {};
  const pass = String(o.pass || ''), to = pathM.resolve(String(o.to || ''));
  if (!o.to) throw new Error('say where the restored hub goes: --to <an empty folder>');
  if (fsM.existsSync(to) && fsM.readdirSync(to).length) throw new Error('refusing: ' + to + ' is not empty — a restore never writes over a hub\'s data; give it a new folder');
  const reseedFiles = [].concat(o.reseed || []).filter(Boolean);
  if (!o.from && !reseedFiles.length) throw new Error('nothing to restore from: give --from (the off-site copy) and/or --reseed (a tablet\'s ⬇ Full backup)');
  if (o.from && !pass) throw new Error('no passphrase: set DCPOS_V2_BACKUP_KEY (the owner keeps it somewhere safe)');
  const art = o.from ? offsite.readArtifact(o.from, pass) : null;
  if (art) namesSafe(art.files.map(function (f) { return f.path; }), to);
  const reseedLists = reseedFiles.map(function (f) { return { file: f, facts: factsOfExport(f) }; });
  fsM.mkdirSync(to, { recursive: true, mode: 0o700 });
  const rep = { to: to, copyAt: art ? art.header.at : null, files: 0, reseeded: [] };
  if (art) art.files.forEach(function (f) {
    const rel = safeRel(f.path), dest = pathM.join(to, rel); noLinkUnder(to, rel); fsM.mkdirSync(pathM.dirname(dest), { recursive: true, mode: 0o700 });
    noLinkUnder(to, rel); fsM.writeFileSync(dest, f.buf, { mode: 0o600, flag: 'wx' }); rep.files++;
  });
  rep.photos = restorePhotos(o.photos || null, pathM.join(to, 'photos'), pass, art ? art.header.photos : []);
  const store = openSqliteStore(pathM.join(to, 'hub.db'));
  try {
    const hub = makeHub({ persist: store, now: o.now ? function () { return o.now; } : undefined });
    if (hub.storeUnreadable) throw new Error('the restored database cannot be read: ' + hub.storeUnreadable);
    const w0 = hub.watch(); rep.quarantined = w0.quarantinedRows || 0; rep.head = hub.head;
    rep.digest = (function () { const h = cryptoM.createHash('sha256'); hub.facts().forEach(function (e) { h.update(e.pos + '|' + e.id + '|' + e.hash + '\n'); }); return h.digest('hex'); })();
    reseedLists.forEach(function (r) {
      const x = hub.reseed(r.facts, { by: 'restore --reseed ' + pathM.basename(r.file) });
      if (x.refused) throw new Error('the reseed from ' + pathM.basename(r.file) + ' was refused: ' + x.refused);
      rep.reseeded.push({ file: pathM.basename(r.file), admitted: x.admitted, held: x.held, refused: x.refusedCount || 0, why: (x.rejected || []).slice(0, 5) });
    });
    const was = hub.epoch;
    const ne = hub.takeNewEpoch('restored', 'Restored ' + (art ? 'from the off-site copy made ' + new Date(art.header.at).toISOString() + ' (it held ' + art.header.facts + ' facts)' : 'from tablet copies only') + (reseedLists.length ? ', with ' + rep.reseeded.reduce(function (n, x) { return n + x.admitted; }, 0) + ' fact(s) put back from tablets' : '') + '.');
    if (!ne) throw new Error('the restored database refused its new identity — nothing is served from it');
    rep.epoch = { was: was, now: ne }; rep.facts = hub.head;
    const all = hub.facts();
    rep.customers = require('../aggregates/customers').fold(all).customers.length;
    rep.orders = require('../aggregates/orders').fold(all).orders.length;
    rep.stations = hub.stations; rep.devices = hub.stations.filter(function (s) { return hub.enrolled(s); }).length;
  } finally { store.close(); }
  return rep;
}
module.exports = { restore: restore, restorePhotos: restorePhotos, factsOfExport: factsOfExport, safeRel: safeRel, namesSafe: namesSafe, noLinkUnder: noLinkUnder };

if (require.main === module && process.argv[2] === '--child') {
  /* @backup @storage */
  require('./offsite').lastToKeep();
  require('./offsite').lowPriority();
  let out;
  try {
    const a = JSON.parse(fsM.readFileSync(0, 'utf8') || '{}');
    const r = restore({ from: a.from, to: a.to, pass: a.pass, photos: a.photos || null, now: a.now });
    out = { to: r.to, copyAt: r.copyAt, files: r.files, photos: r.photos, quarantined: r.quarantined, head: r.head, digest: r.digest, epoch: r.epoch, facts: r.facts, customers: r.customers, orders: r.orders, devices: r.devices };
  } catch (e) { out = { error: String((e && e.message) || e).slice(0, 300) }; }
  try { out.priority = require('os').getPriority(); } catch (e) {}
  process.stdout.write(require('./offsite').REPORT + JSON.stringify(out) + '\n');
} else if (require.main === module) {
  const argv = process.argv.slice(2), one = function (k) { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
  const all = function (k) { const out = []; argv.forEach(function (a, i) { if (a === k && argv[i + 1]) out.push(argv[i + 1]); }); return out; };
  const pass = one('--pass') || process.env.DCPOS_V2_BACKUP_KEY || '';
  try {
    if (one('--check')) {
      if (!pass) throw new Error('no passphrase: set DCPOS_V2_BACKUP_KEY');
      const a = offsite.readArtifact(one('--check'), pass);
      namesSafe(a.files.map(function (f) { return f.path; }), require('os').tmpdir());
      console.log('✅ the copy opens and every file matches its SHA-256 — made ' + new Date(a.header.at).toISOString() + ' · ' + a.header.facts + ' facts · ' + a.header.devices + ' enrolled device(s) · ' + (a.header.photos || []).length + ' photo(s) listed');
      a.files.forEach(function (f) { console.log('   ' + f.path + '  ' + f.bytes + ' bytes'); });
      process.exit(0);
    }
    if (!one('--to') || (!one('--from') && !all('--reseed').length)) { console.error('usage: node hub/restore.js --from <copy.enc> --to <empty folder> [--photos <folder>] [--reseed <tablet backup.json> ...]\n       node hub/restore.js --check <copy.enc>          (DCPOS_V2_BACKUP_KEY in the environment)'); process.exit(2); }
    const r = restore({ from: one('--from'), to: one('--to'), pass: pass, photos: one('--photos'), reseed: all('--reseed') });
    console.log('✅ restored into ' + r.to);
    console.log('   copy made ' + (r.copyAt ? new Date(r.copyAt).toISOString() : '(none — tablet copies only)') + ' · ' + r.files + ' file(s)');
    console.log('   facts ' + r.facts + ' · customers ' + r.customers + ' · orders ' + r.orders + ' · enrolled devices ' + r.devices + (r.quarantined ? ' · ⚠ ' + r.quarantined + ' fact(s) did not verify and were set aside' : ''));
    r.reseeded.forEach(function (x) { console.log('   reseed ' + x.file + ': ' + x.admitted + ' put back · ' + x.held + ' already there · ' + x.refused + ' refused' + (x.why.length ? ' (' + x.why.map(function (w) { return w.reason; }).join('; ') + ')' : '')); });
    console.log('   photos ' + r.photos.restored + ' put back' + (r.photos.missing.length ? ' · ⚠ ' + r.photos.missing.length + ' listed in the copy and not found' : '') + (r.photos.failed.length ? ' · ⚠ ' + r.photos.failed.length + ' would not open' : ''));
    console.log('   new identity ' + r.epoch.now + ' (was ' + r.epoch.was + '): every tablet reads it again from the start and re-offers what it holds');
    process.exit(0);
  } catch (e) { console.error('❌ ' + e.message); process.exit(1); }
}
