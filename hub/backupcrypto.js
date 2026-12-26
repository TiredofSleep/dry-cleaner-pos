'use strict';
function kit(env) {
  var fs = env.fs || require('fs'), path = env.path || require('path'), zlib = env.zlib || require('zlib'), crypto = env.crypto || require('crypto'), console = env.console || { log: function () {}, error: function () {} };
  var PHOTOS = env.PHOTOS || '', OUTBOX = env.OUTBOX || '', LEDGER = env.LEDGER || '';
  var bc = { passphrase: function () { return String(env.pass || ''); }, encrypt: function (a, b, c) { return encrypt(a, b, c); }, decrypt: function (a, b, c) { return decrypt(a, b, c); } };
const MAGIC = 'DCPOSENC1';
const N = 1 << 15, R = 8, P = 1;
const HDR = MAGIC.length + 12 + 32 + 12 + 16;
/* @backup @storage */
function encrypt(inFile, outFile, pass) {
  const plain = fs.readFileSync(inFile);
  const gz = zlib.gzipSync(plain, { level: 9 });
  const salt = crypto.randomBytes(32), iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(pass, salt, 32, { N, r: R, p: P, maxmem: 512 * 1024 * 1024 });
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(gz), c.final()]);
  const head = Buffer.alloc(HDR);
  head.write(MAGIC, 0, 'ascii');
  head.writeUInt32LE(N, 9); head.writeUInt32LE(R, 13); head.writeUInt32LE(P, 17);
  salt.copy(head, 21); iv.copy(head, 53); c.getAuthTag().copy(head, 65);
  const tmp = outFile + '.part';
  fs.writeFileSync(tmp, Buffer.concat([head, ct]));
  fs.renameSync(tmp, outFile);
  return { plain: plain.length, out: fs.statSync(outFile).size };
}
/* @backup @storage */
function decrypt(inFile, outFile, pass) {
  const b = fs.readFileSync(inFile);
  if (b.length < HDR || b.subarray(0, MAGIC.length).toString('ascii') !== MAGIC) {
    throw new Error('not one of the hub\'s encrypted backups (bad magic) — is this the right file?');
  }
  const n = b.readUInt32LE(9), r = b.readUInt32LE(13), p = b.readUInt32LE(17);
  const salt = b.subarray(21, 53), iv = b.subarray(53, 65), tag = b.subarray(65, 81), ct = b.subarray(81);
  const key = crypto.scryptSync(pass, salt, 32, { N: n, r, p, maxmem: 512 * 1024 * 1024 });
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
  d.setAuthTag(tag);
  let gz;
  try { gz = Buffer.concat([d.update(ct), d.final()]); }
  catch (e) { throw new Error('could not decrypt — wrong passphrase, or the file has been altered'); }
  const plain = zlib.gunzipSync(gz);
  if (outFile) fs.writeFileSync(outFile, plain);
  return plain;
}
/* @backup @garment */
function outboxCount() { try { return fs.readdirSync(OUTBOX).filter(f => f.slice(-4) === '.enc').length; } catch (e) { return 0; } }
/* @backup @garment */
function run() {
  const pass = bc.passphrase();
  if (!pass) { console.error('REFUSING: no passphrase. Set DCPOS_BACKUP_KEY in dcpos.env.'); return 2; }
  fs.mkdirSync(OUTBOX, { recursive: true });

  const done = new Set();
  try { fs.readFileSync(LEDGER, 'utf8').split(/\r?\n/).forEach(l => { l = l.trim(); if (l) done.add(l); }); } catch (e) {}

  let files = [];
  try { files = fs.readdirSync(PHOTOS).filter(f => f && f[0] !== '.'); } catch (e) {   }

  let made = 0, skipped = 0, failed = 0;
  files.forEach(f => {
    if (done.has(f)) { skipped++; return; }
    const src = path.join(PHOTOS, f), enc = path.join(OUTBOX, f + '.enc');
    try {
      const st = fs.statSync(src);
      if (!st.isFile()) return;
      bc.encrypt(src, enc, pass);
      const back = bc.decrypt(enc, null, pass);
      const orig = fs.readFileSync(src);
      if (Buffer.compare(back, orig) !== 0) throw new Error('round-trip mismatch — refusing to record it as backed up');
      fs.appendFileSync(LEDGER, f + '\n');
      done.add(f);
      made++;
    } catch (e) {
      failed++;
      try { fs.unlinkSync(enc); } catch (_e) {}
      console.error('  ✗ ' + f + ': ' + e.message);
    }
  });

  console.log('📸 photo backup: ' + made + ' new encrypted+verified · ' + skipped + ' already backed up · ' +
    failed + ' failed · outbox ' + outboxCount() + ' waiting for the pull · ledger ' + done.size + ' total');
  return failed > 0 ? 1 : 0;
}
  return { MAGIC: MAGIC, HDR: HDR, encrypt: encrypt, decrypt: decrypt, outboxCount: outboxCount, run: run };
}
/* @backup @storage */
function cryptoFor(o) {
  const k = kit({ pass: o && o.pass });
  return { MAGIC: k.MAGIC, HDR: k.HDR, encrypt: k.encrypt, decrypt: k.decrypt };
}
/* @backup @storage */
function photosFor(o) {
  const fs = o.fs || require('fs'), PHOTOS = o.photoDir, OUTBOX = o.outbox, LEDGER = o.ledger;
  /* @backup @storage — the photo names the ledger already holds */
  function ledger() { const s = new Set(); try { fs.readFileSync(LEDGER, 'utf8').split(/\r?\n/).forEach(function (l) { l = l.trim(); if (l) s.add(l); }); } catch (e) {} return s; }
  /* @backup @storage */
  function runOnce(cap) {
    const said = [], errs = [], limit = Math.max(1, Number(cap) || 10);
    const capFs = Object.assign({}, fs, { readdirSync: function (p) { const all = fs.readdirSync.apply(fs, arguments); if (String(p) !== String(PHOTOS)) return all; const done = ledger(); return all.filter(function (f) { return !done.has(f); }).slice(0, limit); } });
    const k = kit({ fs: capFs, PHOTOS: PHOTOS, OUTBOX: OUTBOX, LEDGER: LEDGER, pass: o.pass, console: { log: function () { said.push(Array.prototype.join.call(arguments, ' ')); }, error: function () { errs.push(Array.prototype.join.call(arguments, ' ')); } } });
    const before = ledger().size; let code;
    try { code = k.run(); } catch (e) { code = 1; errs.push(String((e && e.message) || e)); }
    return { code: code, made: ledger().size - before, failed: errs.filter(function (l) { return /✗/.test(l); }).length, outbox: k.outboxCount(), said: said, errors: errs };
  }
  return { run: runOnce, ledger: ledger };
}
module.exports = { kit: kit, cryptoFor: cryptoFor, photosFor: photosFor };
