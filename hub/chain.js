'use strict';
function kit(env) {
  var fs = env.fs || require('fs'), path = env.path || require('path'), crypto = env.crypto || require('crypto'), console = env.console || { log: function () {} };
  var DATADIR = env.DATADIR, HEADS = path.join(DATADIR, 'chain-heads.json'), FILES = env.FILES || [];
const GENESIS = '0'.repeat(64);
/* @audit @archive */
function canon(line){
  try { const o = JSON.parse(line); return JSON.stringify(o, Object.keys(o).sort()); }
  catch (e) { return line; }
}
/* @audit @archive */
function link(prev, line){ return crypto.createHash('sha256').update(prev + '\n' + canon(line)).digest('hex'); }
/* @audit @archive */
function lines(file){
  try { return fs.readFileSync(file, 'utf8').split('\n').filter(l => l.length > 0); }
  catch (e) { return null; }
}
/* @audit @archive */
function readHeads(){ try { return JSON.parse(fs.readFileSync(HEADS, 'utf8')); } catch (e) { return {}; } }
/* @audit @archive */
function seal(){
  const heads = readHeads();
  let sealed = 0, added = 0;
  for (const name of FILES) {
    const src = path.join(DATADIR, name);
    const L = lines(src);
    if (L === null) continue;
    const chainFile = src + '.chain';
    let chain = lines(chainFile) || [];
    if (chain.length > L.length) {
      console.log('  ⛔ ' + name + ': the chain has MORE links (' + chain.length + ') than the record has lines (' +
                  L.length + '). The record has been TRUNCATED. Not sealing — investigate first.');
      continue;
    }
    let prev = chain.length ? chain[chain.length - 1] : GENESIS;
    const start = chain.length;
    for (let i = start; i < L.length; i++) { prev = link(prev, L[i]); chain.push(prev); }
    if (L.length > start) {
      fs.writeFileSync(chainFile, chain.join('\n') + '\n');
      added += (L.length - start);
    }
    heads[name] = { head: prev, lines: L.length, sealedAt: Date.now(),
                    since: (heads[name] && heads[name].since) || start };
    sealed++;
  }
  heads.__sealedAt = new Date().toISOString();
  fs.writeFileSync(HEADS, JSON.stringify(heads, null, 2) + '\n');
  console.log('sealed ' + sealed + ' record(s), ' + added + ' new line(s) chained');
  console.log('heads written to ' + HEADS);
  console.log('\n⚠️  COMMIT chain-heads.json TO GIT. Without an anchor off this machine, anyone who can rewrite');
  console.log('    the log can recompute every link and this proves nothing.');
  return 0;
}
/* @audit @archive */
function verify(){
  const heads = readHeads();
  let bad = 0, checked = 0, unproven = 0;
  for (const name of FILES) {
    const src = path.join(DATADIR, name);
    const L = lines(src);
    if (L === null) continue;
    const chain = lines(src + '.chain');
    if (!chain) { console.log('  ⓘ ' + name + ' — not sealed yet, so nothing can be proven about it'); unproven++; continue; }
    if (chain.length > L.length) {
      console.log('  ❌ ' + name + ' — TRUNCATED: ' + chain.length + ' links but only ' + L.length + ' lines. ' +
                  (chain.length - L.length) + ' line(s) were removed from the end.');
      bad++; continue;
    }
    let prev = GENESIS, firstBad = -1;
    for (let i = 0; i < chain.length; i++) {
      prev = link(prev, L[i]);
      if (prev !== chain[i]) { firstBad = i; break; }
    }
    if (firstBad >= 0) {
      console.log('  ❌ ' + name + ' — line ' + (firstBad + 1) + ' does not match its hash. It was CHANGED after sealing.');
      console.log('       ' + String(L[firstBad]).slice(0, 160));
      bad++;
    } else {
      const tail = L.length - chain.length;
      console.log('  ✅ ' + name + ' — ' + chain.length + ' line(s) verified' +
                  (tail ? '  (+' + tail + ' appended since the last seal, not yet chained)' : '') +
                  (heads[name] && heads[name].since ? '   [chain begins at line ' + (heads[name].since + 1) + ']' : ''));
      checked++;
    }
  }
  console.log('');
  if (bad) console.log('❌ ' + bad + ' record(s) FAILED — the named line was altered or removed after it was sealed.');
  else console.log('✅ every sealed record is intact' + (unproven ? '  (' + unproven + ' not sealed yet)' : ''));
  console.log('⚠️  This proves nobody edited a LINE. It cannot prove nobody rewrote the WHOLE file unless the');
  console.log('    head hash in chain-heads.json is anchored off this machine (git). Check it matches.');
  return bad ? 1 : 0;
}
  return { GENESIS: GENESIS, canon: canon, link: link, readHeads: readHeads, seal: seal, verify: verify };
}
const CHUNK = 64 * 1024, NL = 0x0A;
/* @audit @storage — a record's non-empty lines counted without decoding one */
function countLines(fs, file) {
  let fd; try { fd = fs.openSync(file, 'r'); } catch (e) { return null; }
  const buf = Buffer.allocUnsafe(CHUNK); let n = 0, bytes = 0, lineBytes = 0, run = 0, r;
  try {
    while ((r = fs.readSync(fd, buf, 0, CHUNK, null)) > 0) {
      const b = buf.subarray(0, r); let s = 0, i; bytes += r;
      while ((i = b.indexOf(NL, s)) >= 0) { run += i - s; if (run > 0) { n++; lineBytes += run; } run = 0; s = i + 1; }
      run += r - s;
    }
    if (run > 0) { n++; lineBytes += run; }
  } finally { fs.closeSync(fd); }
  return { n: n, bytes: bytes, lineBytes: lineBytes };
}
/* @audit @storage — a record's non-empty lines one at a time */
function lineReader(fs, file) {
  const fd = fs.openSync(file, 'r'), buf = Buffer.allocUnsafe(CHUNK); let q = [], qi = 0, carry = null, done = false;
  const fill = function () {
    const r = fs.readSync(fd, buf, 0, CHUNK, null); q = []; qi = 0;
    if (r <= 0) { done = true; if (carry && carry.length) q.push(carry.toString('utf8')); carry = null; return; }
    const b = buf.subarray(0, r); let s = 0, i;
    while ((i = b.indexOf(NL, s)) >= 0) { const piece = carry ? Buffer.concat([carry, b.subarray(s, i)]) : b.subarray(s, i); carry = null; if (piece.length) q.push(piece.toString('utf8')); s = i + 1; }
    if (s < r) carry = carry ? Buffer.concat([carry, b.subarray(s)]) : Buffer.from(b.subarray(s));
  };
  return { next: function () { while (qi >= q.length) { if (done) return null; fill(); } return q[qi++]; }, close: function () { try { fs.closeSync(fd); } catch (e) {} } };
}
/* @audit @archive */
function chainFor(o) {
  const said = [], FILES = (o.files || []).slice(), fs = o.fs || require('fs'), path = require('path'), DATADIR = o.dataDir;
  const log = function () { said.push(Array.prototype.join.call(arguments, ' ')); };
  const k = kit({ DATADIR: DATADIR, FILES: FILES, fs: o.fs, console: { log: log } });
  const HEADS = path.join(DATADIR, 'chain-heads.json'), BATCH = 4096, RETRY_MS = 3600e3, refusedAt = Object.create(null);
  const writeHeads = function (heads) { fs.writeFileSync(HEADS, JSON.stringify(heads, null, 2) + '\n'); };
  /* @audit */
  function run(fn) { said.length = 0; let code; try { code = fn(); } catch (e) { code = 2; said.push('failed: ' + String((e && e.message) || e)); } return { code: code, ok: code === 0 && !said.some(function (l) { return /⛔|❌/.test(l); }), said: said.slice() }; }
  /* @audit @archive */
  function seal() {
    const heads = k.readHeads();
    let sealed = 0, added = 0;
    for (const name of FILES) {
      const src = path.join(DATADIR, name), chainFile = src + '.chain';
      const rec = countLines(fs, src);
      if (rec === null) continue;
      const ch = countLines(fs, chainFile), start = ch ? ch.n : 0;
      if (start > rec.n) {
        log('  ⛔ ' + name + ': the chain has MORE links (' + start + ') than the record has lines (' +
            rec.n + '). The record has been TRUNCATED. Not sealing — investigate first.');
        continue;
      }
      let prev = k.GENESIS;
      if (start) { const C = lineReader(fs, chainFile); try { for (let l = C.next(); l !== null; l = C.next()) prev = l; } finally { C.close(); } }
      if (rec.n > start) {
        if (ch && ch.bytes !== ch.lineBytes + ch.n) {
          const old = [], C = lineReader(fs, chainFile); try { for (let l = C.next(); l !== null; l = C.next()) old.push(l); } finally { C.close(); }
          fs.writeFileSync(chainFile, old.length ? old.join('\n') + '\n' : '');
        }
        const R = lineReader(fs, src); let fresh = [];
        try {
          for (let i = 0; i < rec.n; i++) { const l = R.next(); if (i < start) continue; prev = k.link(prev, l); fresh.push(prev);
            if (fresh.length >= BATCH) { fs.appendFileSync(chainFile, fresh.join('\n') + '\n'); fresh = []; } }
        } finally { R.close(); }
        if (fresh.length) fs.appendFileSync(chainFile, fresh.join('\n') + '\n');
        added += (rec.n - start);
      }
      heads[name] = { head: prev, lines: rec.n, sealedAt: Date.now(),
                      since: (heads[name] && heads[name].since) || start };
      sealed++;
    }
    heads.__sealedAt = new Date().toISOString();
    writeHeads(heads);
    log('sealed ' + sealed + ' record(s), ' + added + ' new line(s) chained');
    log('heads written to ' + HEADS);
    log('\n⚠️  COMMIT chain-heads.json TO GIT. Without an anchor off this machine, anyone who can rewrite');
    log('    the log can recompute every link and this proves nothing.');
    return 0;
  }
  /* @audit @archive */
  function verify() {
    const heads = k.readHeads();
    let bad = 0, checked = 0, unproven = 0;
    for (const name of FILES) {
      const src = path.join(DATADIR, name), chainFile = src + '.chain';
      const rec = countLines(fs, src);
      if (rec === null) continue;
      const ch = countLines(fs, chainFile);
      if (!ch) { log('  ⓘ ' + name + ' — not sealed yet, so nothing can be proven about it'); unproven++; continue; }
      if (ch.n > rec.n) {
        log('  ❌ ' + name + ' — TRUNCATED: ' + ch.n + ' links but only ' + rec.n + ' lines. ' +
            (ch.n - rec.n) + ' line(s) were removed from the end.');
        bad++; continue;
      }
      let prev = k.GENESIS, firstBad = -1, badLine = '';
      const R = lineReader(fs, src), C = lineReader(fs, chainFile);
      try { for (let i = 0; i < ch.n; i++) { const l = R.next(); prev = k.link(prev, l); if (prev !== C.next()) { firstBad = i; badLine = l; break; } } }
      finally { R.close(); C.close(); }
      if (firstBad >= 0) {
        log('  ❌ ' + name + ' — line ' + (firstBad + 1) + ' does not match its hash. It was CHANGED after sealing.');
        log('       ' + String(badLine).slice(0, 160));
        bad++;
      } else {
        const tail = rec.n - ch.n;
        log('  ✅ ' + name + ' — ' + ch.n + ' line(s) verified' +
            (tail ? '  (+' + tail + ' appended since the last seal, not yet chained)' : '') +
            (heads[name] && heads[name].since ? '   [chain begins at line ' + (heads[name].since + 1) + ']' : ''));
        checked++;
      }
    }
    log('');
    if (bad) log('❌ ' + bad + ' record(s) FAILED — the named line was altered or removed after it was sealed.');
    else log('✅ every sealed record is intact' + (unproven ? '  (' + unproven + ' not sealed yet)' : ''));
    log('⚠️  This proves nobody edited a LINE. It cannot prove nobody rewrote the WHOLE file unless the');
    log('    head hash in chain-heads.json is anchored off this machine (git). Check it matches.');
    return bad ? 1 : 0;
  }
  /* @audit @archive @storage — one sealed record set aside whole as `aside` */
  function rotate(name, aside) {
    if (FILES.indexOf(name) < 0) return null;
    if (!fs.existsSync(path.join(DATADIR, name))) return { ok: false, why: 'no such record' };
    const nowMs = o.now ? o.now() : Date.now(), was = refusedAt[name];
    if (was && nowMs - was.at < RETRY_MS) return { ok: false, why: was.why + ' (asked again within the hour: not walked again)' };
    const one = chainFor({ dataDir: DATADIR, files: [name], fs: o.fs }), s = one.seal(), v = one.verify();
    if (!s.ok || !v.ok) { const why = s.said.concat(v.said).filter(function (l) { return /⛔|❌/.test(l); }).join(' | ') || 'the seal or its check did not finish'; refusedAt[name] = { at: nowMs, why: why }; return { ok: false, why: why }; }
    delete refusedAt[name];
    const src = path.join(DATADIR, name), to = path.join(DATADIR, aside), hadChain = fs.existsSync(src + '.chain');
    if (hadChain) fs.renameSync(src + '.chain', to + '.chain');
    try { fs.renameSync(src, to); } catch (e) { if (hadChain) fs.renameSync(to + '.chain', src + '.chain'); throw e; }
    const heads = k.readHeads(); if (heads[name]) heads[aside] = Object.assign({}, heads[name], { setAsideAt: Date.now() }); delete heads[name]; writeHeads(heads);
    return { ok: true, aside: aside };
  }
  return { seal: function () { return run(seal); }, verify: function () { return run(verify); }, heads: function () { return k.readHeads(); }, files: FILES.slice(), rotate: rotate,
    v1: { seal: function () { return run(k.seal); }, verify: function () { return run(k.verify); } } };
}
module.exports = { kit: kit, chainFor: chainFor, countLines: countLines, lineReader: lineReader };
