/* @hub @sync @startup — limits, the files a tablet loads, and the first part of starting the hub (src/server/01-start.js) */
'use strict';
const SHOP = require('../core/shop');
const GUIDE = require('../core/ownerguide');
const pages = require('./pages');
const http = require('http');
require('../core/usdates');
const crypto = require('crypto');
const { makeHub } = require('./hub');
const { openSqliteStore } = require('./sqlite-store');

const MAX_BODY = 8 * 1024 * 1024;
const DOOR = { PREAUTH_MAX: 64 * 1024, PREAUTH_TOTAL: 8 * 1024 * 1024, INFLIGHT_MAX: 64 * 1024 * 1024, PREAUTH_MS: 10000, BODY_MS: 60000, LINGER_MS: 2000 };
const DOOR_PEEK = 4096;
const fs = require('fs');
const path = require('path');
const STATION_DIR = path.join(__dirname, '..', 'station');
const PUBLIC_DIR = path.join(__dirname, 'public'), PUBLIC_FILES = { 'track.html': 'text/html; charset=utf-8', 'dcpos-mark.jpg': 'image/jpeg', 'card.html': 'text/html; charset=utf-8', 'pay.html': 'text/html; charset=utf-8',
  'print-agent.js': 'text/plain; charset=utf-8', 'print-text.ps1': 'text/plain; charset=utf-8',
  'print-agent.sig.json': 'application/json; charset=utf-8' };
/* @card @portal */
const CARD_PAGE_HEADERS = { 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-src https://*.cardconnect.com; connect-src 'self'; img-src data:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
  'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()' };
/* @hub @render */
const STATION_HEADERS = { 'Content-Security-Policy': "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; connect-src 'self' http://localhost:8091; object-src 'none'; base-uri 'none'; form-action 'self'", 'X-Content-Type-Options': 'nosniff' };
const STATION_FILES = { 'index.html': 'text/html; charset=utf-8', 'app.js': 'text/javascript; charset=utf-8', 'v2.bundle.js': 'text/javascript; charset=utf-8', 'style.css': 'text/css; charset=utf-8', 'qrcode.js': 'text/javascript; charset=utf-8', 'sw.js': 'text/javascript; charset=utf-8',
  'manifest.webmanifest': 'application/manifest+json', 'dcpos-icon-192.png': 'image/png', 'dcpos-icon-512.png': 'image/png' };    
if (SHOP.LOGO) STATION_FILES[SHOP.LOGO] = /\.png$/i.test(SHOP.LOGO) ? 'image/png' : 'image/jpeg';
/* @hub @watchdog */
const TIMER_TURNS = { backup: 0, links: 70 * 1000, alarms: 150 * 1000, jobs: 300 * 1000, cardSweep: 450 * 1000, cardWatch: 40 * 1000 };
/* @hub @watchdog */
const TIMERS = {
  automation: { every: 60 * 1000, what: 'the automatic work (the day\'s bags, the evening texts, the archive)', self: true },
  links: { every: 2 * 60 * 1000, what: 'the card links (a paid link booked, its money carried to the bags)', money: true },
  backups: { every: 10 * 60 * 1000, what: 'the backups (the hourly snapshot, the off-site copy, the weekly restore check, the tamper seal)', self: true },
  settlementAlarm: { every: 10 * 60 * 1000, what: 'the 7 AM card settlement check', money: true, self: true },
  dupChargeAlarm: { every: 10 * 60 * 1000, what: 'the 7 PM duplicate-charge check', money: true, self: true },
  heldTexts: { every: 5 * 60 * 1000, what: 'the texts held for quiet hours' },
  readyCombine: { every: require('./smsgate').READY_COMBINE_TICK_MS, what: 'the ready texts held 2 minutes so one customer\'s tickets go in one text' },
  jobs: { every: 10 * 60 * 1000, what: 'the scheduled jobs (the billing day, the morning digest, the month-end and evening ready-text checks, the nightly books check)', self: true },
  cardSweep: { every: 10 * 60 * 1000, what: 'the card vault sweep (a removed card\'s token erased)' },
  cardWatch: { every: 5 * 60 * 1000, what: 'the card watch (a card charge with no confirmed answer looked up by its CardPointe order; one approved and not on the books told)', money: true },
  memory: { every: 60 * 1000, what: 'the memory watch' },
  osUpdates: { every: 60 * 60 * 1000, what: 'the weekly server updates log (a failed step e-mailed, a changed security look or a warning listed, a missed week said)' },
  watch: { every: 60 * 1000, what: 'the watch (the event loop, the disk and these timers)' },
};
/* @hub @watchdog — a repeating timer that starts at its turn */
function every(fn, periodMs, offsetMs, unref) {
  const t = { to: null, iv: null };
  t.to = setTimeout(function () { t.to = null; t.iv = setInterval(fn, periodMs); if (unref && t.iv.unref) t.iv.unref(); }, offsetMs || 0);
  if (unref && t.to.unref) t.to.unref();
  return t;
}
/* @hub @watchdog — stops a timer from every() */
function stopEvery(t) { if (!t) return; if (t.to !== undefined || t.iv !== undefined) { if (t.to) clearTimeout(t.to); if (t.iv) clearInterval(t.iv); } else clearInterval(t); }
/* @card @hub — a saved card's id in the vault and on its facts */
function newCardId() { return 'cd' + Date.now().toString(36) + '-' + crypto.randomBytes(8).toString('hex').replace(/[0-9]/g, function (d) { return 'ghijklmnop'.charAt(Number(d)); }); }
const stationGz = new Map();
/* @hub @startup — a station file on the wire */
function stationSend(req, res, name, buf, extra) {
  const type = STATION_FILES[name];
  if (name === 'sw.js') { res.writeHead(200, Object.assign({ 'content-type': type, 'cache-control': 'no-store', 'content-length': buf.length }, STATION_HEADERS)); res.end(buf); return; }
  const tag = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 40), text = /^text\//.test(type);
  const accepts = acceptsGzip(req);
  const head =Object.assign({ 'content-type': type, 'cache-control': 'no-cache', 'vary': 'Accept-Encoding' }, STATION_HEADERS, extra || {});
  const inm = String((req.headers && req.headers['if-none-match']) || '');
  if (inm && inm.split(',').some(function (t) { return t.trim().replace(/^W\//, '').replace(/-gz"$/, '"') === '"' + tag + '"'; })) { res.writeHead(304, Object.assign(head, { etag: '"' + tag + (text && accepts ? '-gz' : '') + '"' })); res.end(); return; }
  const plain = function () { res.writeHead(200, Object.assign(head, { etag: '"' + tag + '"', 'content-length': buf.length })); res.end(buf); };
  if (!text || !accepts || buf.length < 1024) { plain(); return; }
  const done = function (gz) { res.writeHead(200, Object.assign(head, { etag: '"' + tag + '-gz"', 'content-encoding': 'gzip', 'content-length': gz.length })); res.end(gz); };
  const kept = stationGz.get(name); if (kept && kept.tag === tag) { done(kept.gz); return; }
  require('zlib').gzip(buf, { level: 9 }, function (err, gz) { if (err) { plain(); return; } stationGz.set(name, { tag: tag, gz: gz }); done(gz); });
}
/* @hub @startup — does the request take gzip */
function acceptsGzip(req) {
  return String((req.headers && req.headers['accept-encoding']) || '').split(',').some(function (c) { const p = c.trim().split(';'), q = /q=([0-9.]+)/.exec(p.slice(1).join(';')); return p[0].trim().toLowerCase() === 'gzip' && (!q || Number(q[1]) > 0); });
}
/* @hub @startup @sync */
function stationSendWire(req, res, name, w, extra) {
  const type = STATION_FILES[name], text = /^text\//.test(type), accepts = acceptsGzip(req);
  const head = Object.assign({ 'content-type': type, 'cache-control': 'no-cache', 'vary': 'Accept-Encoding' }, STATION_HEADERS, extra || {});
  const inm = String((req.headers && req.headers['if-none-match']) || '');
  if (inm && inm.split(',').some(function (t) { return t.trim().replace(/^W\//, '').replace(/-gz"$/, '"') === '"' + w.tag + '"'; })) { res.writeHead(304, Object.assign(head, { etag: '"' + w.tag + (text && accepts ? '-gz' : '') + '"' })); res.end(); return; }
  if (!w.gz) { res.writeHead(200, Object.assign(head, { etag: '"' + w.tag + '"', 'content-length': w.small.length })); res.end(w.small); return; }
  if (text && accepts) { res.writeHead(200, Object.assign(head, { etag: '"' + w.tag + '-gz"', 'content-encoding': 'gzip', 'content-length': w.gz.length })); res.end(w.gz); return; }
  res.writeHead(200, Object.assign(head, { etag: '"' + w.tag + '"', 'content-length': w.len }));
  const un = require('zlib').createGunzip();
  require('stream').pipeline(un, res, function () {});
  un.end(w.gz);
}
const SCANNER_FILES = { '/zbar.js': 'zbar.js', '/zxing.js': 'zxing.js' };
fs.readdirSync(path.join(__dirname, '..', 'aggregates')).filter(function (n) { return /\.js$/.test(n); }).sort().forEach(function (n) { require(path.join(__dirname, '..', 'aggregates', n)); });

/* @audit @archive — the hub's append-only records the tamper seal covers */
function chainFilesFor(dataDir, servicesDir) {
  const out = ['card-events.jsonl', 'idempotency.jsonl', 'orphan-captures.jsonl', 'trail.jsonl', 'client-errors.jsonl', 'bot-drops.jsonl'];
  if (servicesDir) { const rel = path.relative(dataDir, path.join(servicesDir, 'journal.jsonl')).split(path.sep).join('/'); if (rel && rel.indexOf('..') !== 0 && !path.isAbsolute(rel)) out.push(rel); }
  return out;
}

/* @hub @storage — a small file of the hub's own beside its data */
function sideFile(opts, name) { const d = opts.dataDir || process.env.DCPOS_V2_DATA; return d ? path.join(d, 'hub-' + name) : (opts.db ? opts.db + '.' + name : null); }
/* @hub @deploy */
function readBuild() { try { const b = fs.readFileSync(path.join(__dirname, '..', 'REVISION'), 'utf8').trim(); return /^[0-9A-Za-z._-]{1,40}$/.test(b) ? b : 'dev'; } catch (e) { return 'dev'; } }
/* @hub @switch @startup */
function switchSummary(env) {
  env = env || {}; const SW = ['DCPOS_V2_SMS', 'DCPOS_V2_CARDS', 'DCPOS_V2_EMAIL', 'DCPOS_V2_AUTOMATION', 'DCPOS_V2_PUBLIC_FORMS'], on = {}, problems = [];
  const has = function (k) { return !!String(env[k] || '').trim(); };
  SW.forEach(function (k) { const v = env[k]; on[k] = v === 'on'; if (v != null && v !== '' && v !== 'on' && v !== 'off') problems.push(k + '="' + String(v).slice(0, 12) + '" is not on or off — the hub reads it as OFF'); });
  if (on.DCPOS_V2_SMS && !(has('DCPOS_V2_TWILIO_SID') && has('DCPOS_V2_TWILIO_TOKEN') && has('DCPOS_V2_TWILIO_FROM'))) problems.push('texting is ON but the Twilio line (DCPOS_V2_TWILIO_SID / _TOKEN / _FROM) is not all there: nothing will be texted');
  if (on.DCPOS_V2_EMAIL && !((has('DCPOS_SMTP_USER') || has('DCPOS_GMAIL_USER')) && (has('DCPOS_SMTP_PASS') || has('DCPOS_GMAIL_APP_PW')))) problems.push(    'e-mail is ON but the mailbox (DCPOS_SMTP_USER / _PASS) is not there: nothing will be e-mailed');
  if (on.DCPOS_V2_EMAIL && !has('DCPOS_SMTP_BCC')) problems.push('e-mail is ON but DCPOS_SMTP_BCC is missing: the owner\'s alarms (the 7 AM and 7 PM card alarms, the digest, month-end, the hub\'s alerts) will go nowhere');
  if (on.DCPOS_V2_CARDS && !(has('DCPOS_CARDPOINTE_SITE') && has('DCPOS_CARDPOINTE_MID') && has('DCPOS_CARDPOINTE_USER') && has('DCPOS_CARDPOINTE_PASS'))) problems.push('cards are ON but the CardPointe keys are not all there: no card will be charged');
  if (on.DCPOS_V2_CARDS && SHOP.CARDS === 'reader' && (String(env.DCPOS_CARDPOINTE_ENV || '').toLowerCase() !== 'prod' || !Object.keys(env).some(function (k) { return /^DCPOS_CPTERM_HOST(_\d+)?$/.test(k) && env[k]; }))) problems.push('cards are ON but on the card company\'s TEST side: an approval there moves no real money. It needs DCPOS_CARDPOINTE_ENV=prod and DCPOS_CPTERM_HOST, the reader\'s live address');
  if (on.DCPOS_V2_CARDS && SHOP.CARDS !== 'reader') problems.push('cards are ON here, but core/shop.js says the shop takes cards on its own machine (CARDS): this hub charges no card, and only gives back what the old reader took');
  if (on.DCPOS_V2_AUTOMATION && !on.DCPOS_V2_EMAIL) problems.push('the automatic work is ON but e-mail is off: the billing day, the ready check, the digest and month-end will not run');
  return { on: on, problems: problems, line: SW.map(function (k) { return k.replace('DCPOS_V2_', '').toLowerCase().replace('_', ' ') + ' ' + (on[k] ? 'ON' : 'off'); }).join(' · ') };
}
const FILLED = { 'index.html': 1, 'manifest.webmanifest': 1, 'sw.js': 1 };
/* @sync @startup — the page as a tablet gets it */
function stationFile(name, buf, build) {
  if (FILLED[name]) buf = pages.fill(buf);
  if (name !== 'index.html' || !build) return buf;
  const s = buf.toString('utf8'), meta = '<meta name="dcpos-build" content="' + String(build).replace(/[^0-9A-Za-z._-]/g, '') + '">';
  return Buffer.from(s.indexOf('<meta name="dcpos-build" content="">') >= 0 ? s.replace('<meta name="dcpos-build" content="">', meta) : s.replace('<meta charset="utf-8">', '<meta charset="utf-8">' + meta), 'utf8');
}
/* @hub @startup @watchdog @station @switch */
function startHubServer(opts) {
  opts = opts || {};
  try { pages.check(Object.keys(PUBLIC_FILES).filter(function (n) { return /\.html$/.test(n); }).map(function (n) { return path.join(PUBLIC_DIR, n); }).concat(Object.keys(FILLED).map(function (n) { return path.join(STATION_DIR, n); }))); } catch (e) { return Promise.reject(e); }
  const bootStart = Number(opts.bootStartAt) || Date.now();
  const dev = !!opts.dev;
  if (dev && (opts.host || '127.0.0.1') !== '127.0.0.1') return Promise.reject(new Error('dev mode serves 127.0.0.1 only'));
  let store = null;
  try { store = opts.store || (opts.db ? openSqliteStore(opts.db) : null); }
  catch (e) { return Promise.reject(e); }
  const stationDir = opts.stationDir || STATION_DIR, BUILD_SET = ['index.html', 'app.js', 'v2.bundle.js', 'style.css', 'qrcode.js'], buildMemo = { key: '', id: '' };
  /* @sync @startup @hub — THE BUILD */
  function stationBuild() {
    try {
      const k = BUILD_SET.map(function (n) { const s = fs.statSync(path.join(stationDir, n)); return n + ':' + s.mtimeMs + ':' + s.size; }).join('|');
      if (k !== buildMemo.key) { const h = crypto.createHash('sha1'); BUILD_SET.forEach(function (n) { h.update(n + '\u0000'); h.update(fs.readFileSync(path.join(stationDir, n))); h.update('\u0000'); }); buildMemo.key = k; buildMemo.id = h.digest('hex').slice(0, 12); }
    } catch (e) {}
    return buildMemo.id;
  }
  const buildWire = new Map(), wirePending = new Map();
  /* @hub @startup @sync */
  function wireOf(name, b0, h0, cb) {
    const key = b0 + '|' + h0, w = buildWire.get(name);
    if (w && w.key === key) { cb(null, w); return; }
    const p = wirePending.get(name);
    if (p && p.key === key) { p.waiters.push(cb); return; }
    const me = { key: key, waiters: [cb] }; wirePending.set(name, me);
    const finish = function (err, made) { if (wirePending.get(name) === me) wirePending.delete(name); if (made && stationBuild() === h0) buildWire.set(name, made); me.waiters.forEach(function (f) { f(err, made); }); };
    fs.readFile(path.join(stationDir, name), function (err, buf) {
      if (err) { finish({ code: 404 }); return; }
      if (stationBuild() !== h0) { finish({ code: 503 }); return; }
      buf = stationFile(name, buf, b0);
      const tag = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 40), len = buf.length;
      if (len < 1024) { finish(null, { key: key, tag: tag, len: len, small: buf, gz: null }); return; }
      require('zlib').gzip(buf, { level: 9 }, function (e, gz) { finish(null, e ? { key: key, tag: tag, len: len, small: buf, gz: null } : { key: key, tag: tag, len: len, small: null, gz: gz }); });
    });
  }
  const BUILD = String(opts.build || readBuild());
  /* @sync @startup @hub @deploy */
  function servedBuild() { return BUILD !== 'dev' ? BUILD : stationBuild(); }
  /* @sync @startup @hub */
  const RELOADFILE = path.join(opts.dataDir || process.env.DCPOS_V2_DATA || (opts.db ? path.dirname(opts.db) : require('os').tmpdir()), 'reload-request.json');
  let RELOAD = { at: 0, by: '', note: '' };
  try { if (fs.existsSync(RELOADFILE)) { const rr = JSON.parse(fs.readFileSync(RELOADFILE, 'utf8')); if (rr && rr.at) RELOAD = rr; } } catch (e) {}
  /* @sync @hub — the reload request, written whole or not at all */
  function saveReload() { try { fs.mkdirSync(path.dirname(RELOADFILE), { recursive: true }); const tmp = RELOADFILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(RELOAD)); fs.renameSync(tmp, RELOADFILE); return true; } catch (e) { return false; } }
  /* @hub @error */
  const alertList = require('./alerts').alertsFor({ file: sideFile(opts, 'alerts.json'), now: opts.now });
  const alertEarly = []; let alertFan = null;
  /* @hub @error — the hub's notify */
  function hubNotify(a) { let r = null; try { r = alertList.add(a); } catch (e) {} if (alertFan) { try { alertFan(a, r); } catch (e) {} } else alertEarly.push([a, r]); if (opts.notify) { try { opts.notify(a); } catch (e) {} } }
  const OBS = require('./obswatch'), tellOnce = OBS.tellerFor(hubNotify);
  /* @hub @startup */
  const work = require('./openwork').openWorkFor({ dataDir: opts.dataDir || process.env.DCPOS_V2_DATA || (opts.db ? path.dirname(opts.db) : null), now: opts.now });
  /* @hub @error @money */
  function stepFailed(where, e, money, note) {
    const why = OBS.scrub(e), kind = money ? 'money-step' : 'hub-step';
    tellOnce({ key: kind + ':' + String(where).slice(0, 80) + ':' + OBS.dayOf(Date.now()), kind: kind, note: note || (money ?
      'A card or money step on the hub failed — ' + where + ': ' + why + '. A person should look today: check the card log and the customer\'s account before charging or refunding anything again. The steps are below.' :
      'A step of the hub failed — ' + where + ': ' + why + '. The hub kept running and tries again at its next turn; if this keeps coming back, restart the hub tonight. The steps are below.') });
  }
  /* @permission @hub */
  const pinGrants = opts.pinGrants === false ? null : require('./pingrant').grantsFor({ dataDir: opts.dataDir || process.env.DCPOS_V2_DATA || (opts.db ? path.dirname(opts.db) : null), secret: opts.pinGrantSecret, now: opts.now, alert: function (a) { hubNotify(a); } });
  const hub = makeHub({ persist: store, notify: hubNotify, now: opts.now, build: servedBuild, authority: opts.authority === false ? null : require('./authority').judgeFor(Object.assign(pinGrants ? { grantCheck: pinGrants.verify } : {}, { scopeOf: function (st) { return hub.scopeOf(st); }   })), conflictDelayMs: opts.conflictDelayMs != null ? opts.conflictDelayMs : (opts.noTimer ? 0 : 3000), sharedViews: opts.sharedViews });            
  const doorMemo = { head: -1, staff: null, refunds: null };
  /* @permission @hub @fold — the hub's own staff list and refund approvals for the risky doors, folded again only when a fact arrived */
  function doorFolds() { if (doorMemo.head !== hub.head) { const all = hub.facts(), A = require('./authority'); doorMemo.staff = require('../aggregates/staff').fold(all); doorMemo.refunds = A.refundLookup(A.refundsIndex(all), []); doorMemo.head = hub.head; } return doorMemo; }
  /* @permission @hub @card @sms @identity */
  const doors = require('./riskdoors').doorsFor({ grants: pinGrants, staff: function () { return doorFolds().staff; }, refunds: function () { return doorFolds().refunds; }, now: opts.now, notify: function (a) { hubNotify(a); }, limits: opts.riskLimits });
  const TF = require('./tabletfaults'), faults = opts.tabletFaults === false ? null : TF.faultsFor(Object.assign({ notify: hubNotify }, opts.tabletFaults || {}));
  /* @hub @sync @watchdog — a tablet's push or pull as the hub answered it */
  function syncSeen(dir, token, answer) { if (!faults) return; try { faults.answered(hub.callerOf(token), dir, answer); } catch (e) {} }
  /* @hub @sync @watchdog — a push or pull refused before the hub read it */
  function syncRefusedEarly(url, req, answer) { if (url === '/v2/receive' || url === '/v2/pull') syncSeen(url === '/v2/receive' ? 'push' : 'pull', String(req.headers['x-dcpos-token'] || ''), answer); }
  /* @hub @audit — a hub about to stop runs the conflict checks still waiting */
  function conflictsBeforeStop() { try { if (typeof hub.flushConflicts === 'function') hub.flushConflicts(); } catch (e) { console.log('  ⚠ the waiting conflict check stopped: ' + String((e && e.message) || e)); } }
  const adminKey = String(opts.adminKey != null ? opts.adminKey : (process.env.DCPOS_V2_ADMIN_KEY || ''));
  let hangups = 0;
  /* @hub @error */
  function send(res, code, obj) {
    if (!res || res.writableEnded || res.destroyed || (res.socket && res.socket.destroyed)) { hangups++; if (res && res.__workEnd) res.__workEnd();   return; }
    const b = JSON.stringify(obj);
    try {
    res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(b) });
    res.end(b);
    } catch (e) { hangups++; }
  }
  /* @hub @permission */
  function fromInternet(req) { return req.headers['x-forwarded-for'] != null || req.headers['forwarded'] != null; }
  /* @sync @hub */
  function sendZ(req, res, code, obj) {
    const b = Buffer.from(JSON.stringify(obj), 'utf8');
    if (b.length < 8192 || !/\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) { send(res, code, obj); return; }
    if (!res || res.writableEnded || res.destroyed || (res.socket && res.socket.destroyed)) { hangups++; return; }
    const z = require('zlib').gzipSync(b);
    try { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', 'content-encoding': 'gzip', 'vary': 'accept-encoding', 'content-length': z.length }); res.end(z); } catch (e) { hangups++; }
  }
  /* @order @sync @hub */
  function bandFor(token) { const d = hub.handInDevice(token); return d ? hub.bandOf(d.station) : undefined; }
  /* @store @sync @hub */
  function scopeFor(token) { const d = hub.handInDevice(token); return d ? hub.scopeOf(d.station) : undefined; }
  /* @sync @startup @admin */
  function buildOf(to, x) { if (to && x && x.scope != null) to.scope = x.scope;
    if (!to || !x || x.appRev === undefined) return; to.appRev = x.appRev; to.pageAt = x.pageAt; to.lastSeen = x.lastSeen; to.oldBuild = x.oldBuild; to.oldBuildWhy = x.oldBuildWhy; to.updatingSince = x.updatingSince; to.persist = x.persist; }
