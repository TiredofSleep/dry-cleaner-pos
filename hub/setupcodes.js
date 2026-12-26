'use strict';
function kit(env) {
  var fs = env.fs || require('fs'), path = env.path || require('path'), crypto = env.crypto || require('crypto'), DATADIR = env.DATADIR, console = env.console || global.console, onBrake = env.onBrake || function () {};
/* @hub @storage — write a file whole or not at all */
function writeAtomic(file, text){
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}
const SETUPFILE = path.join(DATADIR, 'setup-codes.json');
const SETUP_TTL_MS = 15 * 60 * 1000;
const SETUP_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
let SETUPS = [];
(function loadSetups(){ try { SETUPS = JSON.parse(fs.readFileSync(SETUPFILE, 'utf8')) || []; } catch (e) { SETUPS = []; } })();
/* @hub @identity — keep the open codes */
function saveSetups(){ try { writeAtomic(SETUPFILE, JSON.stringify(SETUPS, null, 2)); } catch (e) {} }
/* @hub @identity — a code as the hub keeps it */
function setupHash(code){ return crypto.createHash('sha256').update(String(code || '').trim().toUpperCase()).digest('hex'); }
/* @hub @identity — a new code for `by`, good for 15 minutes */
function setupMint(by, ttlSec){
  const ttl = Math.min(SETUP_TTL_MS, Math.max(1000, Math.floor(Number(ttlSec) * 1000) || SETUP_TTL_MS));
  return setupMintTtl(by, ttl);
}
/* @hub @identity — draw 6 of the 31 glyphs without bias, keep only its hash */
function setupMintTtl(by, ttl){
  const A = SETUP_ALPHABET, lim = Math.floor(256 / A.length) * A.length;
  let code = '';
  while (code.length < 6) { const b = crypto.randomBytes(1)[0]; if (b < lim) code += A[b % A.length]; }
  const now = Date.now();
  SETUPS = SETUPS.filter(s => s.exp > now && !s.used).slice(-40);
  SETUPS.push({ h: setupHash(code), exp: now + ttl, by: String(by || '').slice(0, 40), madeAt: now, used: false });
  saveSetups();
  return code;
}
let __setupFails = {}, __setupGlobal = { n: 0, t: 0 };
const SETUP_GLOBAL_MAX = 1000;
/* @hub @identity — may this IP try a code now? No after 5 wrong in 10 minutes, and nobody after SETUP_GLOBAL_MAX wrong anywhere */
function setupClaimOk(req){
  const ip = String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '?').split(',')[0].trim();
  const now = Date.now();
  if (now - __setupGlobal.t > 600000) __setupGlobal = { n: 0, t: now };
  if (__setupGlobal.n >= SETUP_GLOBAL_MAX) { if (!__setupGlobal.told) { __setupGlobal.told = true; try { onBrake(__setupGlobal.n); } catch (e) {} } return false; }
  const w = __setupFails[ip];
  if (!w || now - w.t > 600000) { __setupFails[ip] = { t: now, n: 0 }; return true; }
  return w.n < 5;
}
/* @hub @identity — count a wrong code against its IP and the whole hub */
function setupFailed(req){
  const ip = String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '?').split(',')[0].trim();
  const now = Date.now();
  const w = __setupFails[ip] || (__setupFails[ip] = { t: now, n: 0 });
  w.n++; __setupGlobal.n++;
  if (__setupGlobal.n === 20) console.log('  🚨 SETUP CODES: 20 wrong guesses in 10 minutes — somebody is guessing at /api/setup-claim');
}
  return { SETUP_GLOBAL_MAX: SETUP_GLOBAL_MAX, setupMint: setupMint, setupHash: setupHash, setupClaimOk: setupClaimOk, setupFailed: setupFailed, saveSetups: saveSetups, SETUP_TTL_MS: SETUP_TTL_MS, SETUPS: function () { return SETUPS; } };
}
const SHOP = require('../core/shop');
const cryptoS = require('crypto');
const RESERVED = ['v1-shadow', 'hub-services'];
RESERVED.push('__proto__', 'constructor', 'prototype');
/* @hub @sync @identity */
function setupFor(o) {
  try { require('fs').mkdirSync(o.dataDir, { recursive: true }); } catch (e) {}
  const k = kit({ DATADIR: o.dataDir, console: o.console, onBrake: function (n) { if (typeof o.notify === 'function') o.notify({ key: 'setup-brake:' + new Date().toLocaleDateString('en-CA', { timeZone: SHOP.TIMEZONE }), kind: 'setup-codes', note: n + ' wrong setup codes in 10 minutes from the internet — someone is guessing at the codes that connect a new phone. The hub stopped taking codes for ten minutes (codes are one of 887 million and live 15 minutes, so a guess still almost never lands). If a new device cannot be set up, wait ten minutes or use the operator\'s enrol (SETUP.md, step 4); tell whoever looks after the hub if it keeps happening.' }); } }), log = o.console || console;
  const ipOf = function (req) { return String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '?').split(',')[0].trim(); };
  /* @hub @identity */
  function mint(j, res) {
    const dv = o.hub.allowedDevice(j.token);
    if (!dv || dv.revoked || dv.rescue) { o.send(res, 403, { ok: false, error: 'this device is not enrolled at the hub — only a connected tablet can hand out a setup code' }); return; }
    const by = String(j.by || dv.station || '').slice(0, 40), code = k.setupMint(by, j.ttlSec);
    log.log('  📱 setup code minted' + (by ? ' by ' + by : '') + ' — 15 min, single use');
    o.send(res, 200, { ok: true, code: code, ttlSec: Math.floor(k.SETUP_TTL_MS / 1000) });
  }
  /* @hub @identity */
  function claim(j, req, res) {
    if (!k.setupClaimOk(req)) { o.send(res, 429, { ok: false, error: 'Too many tries. Wait ten minutes, then ask for a fresh code.' }); return; }
    const want = k.setupHash(j.code), now = Date.now();
    const hit = k.SETUPS().filter(function (s) { return !s.used && s.exp > now; }).find(function (s) { try { return cryptoS.timingSafeEqual(Buffer.from(s.h, 'hex'), Buffer.from(want, 'hex')); } catch (e) { return false; } });
    if (!hit) { k.setupFailed(req); o.send(res, 200, { ok: false, error: 'That code is not right, or it has expired or already been used. Ask for a fresh one.' }); return; }
    const station = String(j.station || '');
    if (!/^[A-Za-z0-9_-]{2,32}$/.test(station)) { o.send(res, 200, { ok: false, error: 'This device needs a name first (2 to 32 letters, numbers, - or _).' }); return; }
    if (RESERVED.indexOf(station.toLowerCase()) >= 0) { o.send(res, 200, { ok: false, error: 'That name belongs to the hub itself — give this device another name.' }); return; }
    if (o.hub.enrolled(station)) { o.send(res, 200, { ok: false, error: 'A tablet named ' + station + ' is still connected — start this one over under another name. Replacing a tablet is the operator\'s job.' }); return; }
    const token = o.hub.enroll(station, { by: 'setup-code' + (hit.by ? ' from ' + hit.by : '') });
    if (!token) { o.send(res, 503, { ok: false, error: 'The hub could not save the new device — try again.' }); return; }
    hit.used = true; hit.usedAt = now; hit.usedIp = ipOf(req); hit.usedDevice = String(j.device || '').slice(0, 60); hit.usedStation = station; k.saveSetups();
    log.log('  📱 setup code CLAIMED from ' + hit.usedIp + ' as ' + station + (hit.usedDevice ? ' (' + hit.usedDevice + ')' : '') + ' — that code is now spent');
    if (typeof o.logged === 'function') { try { o.logged('New device connected', station + ' joined with a setup code' + (hit.by ? ' made by ' + hit.by : '') + (hit.usedDevice ? ' · ' + hit.usedDevice : ''), { ws: station }); } catch (e) {   } }
    o.send(res, 200, { ok: true, token: token, station: station });
  }
  return { mint: mint, claim: claim, kit: k };
}
module.exports = { kit: kit, setupFor: setupFor };
