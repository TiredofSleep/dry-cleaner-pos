'use strict';
const fsM = require('fs'), pathM = require('path'), cryptoM = require('crypto');
const ID = /^[A-Za-z0-9_.:-]{1,64}$/;
/* @card @storage — the hub's card vault */
function vaultFor(o) {
  o = o || {};
  const fs = o.fs || fsM, file = o.file || (o.dataDir ? pathM.join(o.dataDir, 'card-vault.json') : null);
  let mem = null;
  /* @card @storage — the vault as it is on disk, read now */
  function readDisk() {
    let j = null, why = null;
    if (file) { let txt = null; try { txt = fs.readFileSync(file, 'utf8'); } catch (e) { txt = null; if (!e || e.code !== 'ENOENT') why = 'it cannot be read (' + String((e && e.code) || 'error') + ')'; }
      if (txt != null) { try { j = JSON.parse(txt); } catch (e) { j = null; } if (!(j && typeof j === 'object' && j.cards && typeof j.cards === 'object')) why = 'it is not a whole vault (torn or changed)'; } }
    return why ? { v: 1, cards: {}, erased: {}, damaged: true, why: why } : (j ? { v: 1, cards: j.cards, erased: (j.erased && typeof j.erased === 'object') ? j.erased : {} } : { v: 1, cards: {}, erased: {} });
  }
  /* @card @storage — the vault as this process holds it */
  function load() { if (!mem) mem = readDisk(); return mem; }
  /* @card @storage — write it whole, atomically */
  function save(next) {
    if (load().damaged) return false;
    if (!file) { mem = next; return true; }
    try {
      fs.mkdirSync(pathM.dirname(file), { recursive: true });
      const tmp = file + '.tmp-' + process.pid + '-' + Date.now().toString(36);
      fs.writeFileSync(tmp, JSON.stringify(next), { mode: 0o600 });
      fs.renameSync(tmp, file);
      mem = next; return true;
    } catch (e) { return false; }
  }
  function copy() { const m = load(); return { v: 1, cards: Object.assign({}, m.cards), erased: Object.assign({}, m.erased) }; }
  /* @card — keep a card's token */
  function put(cardId, rec) {
    if (!ID.test(String(cardId || '')) || !rec || typeof rec.token !== 'string' || !rec.token || rec.token.length > 200 || /^vault:/.test(rec.token)) return false;
    const next = copy();
    next.cards[cardId] = { token: rec.token, exp: String(rec.exp || '').replace(/\D/g, '').slice(0, 4), custId: String(rec.custId || '').slice(0, 64), store: rec.store == null ? '' : String(rec.store).slice(0, 8), at: Date.now() };
    delete next.erased[cardId];
    return save(next);
  }
  /* @card — the token and expiry for one card, or null */
  function get(cardId) { const r = load().cards[String(cardId || '')]; return r ? { token: r.token, exp: r.exp || '', custId: r.custId || '', store: r.store || '' } : null; }
  function has(cardId) { return !!load().cards[String(cardId || '')]; }
  /* @card — a removed card */
  function erase(cardId) {
    const id = String(cardId || ''); if (!load().cards[id]) return false;
    const next = copy(); delete next.cards[id]; next.erased[id] = Date.now();
    return save(next);
  }
  /* @card */
  function hashOf(cardId) { const r = load().cards[String(cardId || '')]; return r ? cryptoM.createHash('sha256').update(r.token, 'utf8').digest('hex') : null; }
  function hashes() { const out = {}; Object.keys(load().cards).sort().forEach(function (id) { out[id] = hashOf(id); }); return out; }
  function ids() { return Object.keys(load().cards).sort(); }
  function count() { return Object.keys(load().cards).length; }
  /* @card — erase every token whose card the facts say was removed */
  function sweep(cf) {
    const gone = ((cf && cf.removed) || []).map(function (c) { return c.id; }).filter(function (id) { return !!load().cards[id]; });
    if (!gone.length) return 0;
    const next = copy(); gone.forEach(function (id) { delete next.cards[id]; next.erased[id] = Date.now(); });
    return save(next) ? gone.length : 0;
  }
  /* @card — forget what this process read, so the next look reads the file */
  function reload() { mem = null; }
  function damaged() { return !!load().damaged; }
  /* @card @storage @error */
  function check() { const d = readDisk(); return d.damaged ? d.why : null; }
  return { put: put, get: get, has: has, erase: erase, hashOf: hashOf, hashes: hashes, ids: ids, count: count, sweep: sweep, reload: reload, damaged: damaged, check: check, file: file };
}
/* @card */
function tokenHash(token) { return cryptoM.createHash('sha256').update(String(token || ''), 'utf8').digest('hex'); }
/* @card @permission */
function looksLikeCardNumber(t) {
  const s = String(t == null ? '' : t).trim(); if (!/^[0-9 -]+$/.test(s)) return false;
  const d = s.replace(/[ -]/g, ''); if (d.length < 13 || d.length > 19 || d.charAt(0) === '9') return false;
  let sum = 0; for (let i = 0; i < d.length; i++) { let n = d.charCodeAt(d.length - 1 - i) - 48; if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; } sum += n; }
  return sum % 10 === 0;
}
module.exports = { vaultFor: vaultFor, tokenHash: tokenHash, looksLikeCardNumber: looksLikeCardNumber };
