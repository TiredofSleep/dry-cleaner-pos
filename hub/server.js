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
  let doorRefunds = null;
  /* @permission @hub @fold — the hub's own staff list and refund approvals for the risky doors */
  function doorFolds() { if (!doorRefunds) doorRefunds = require('./authority').refundsFollow(hub.readings); return { staff: hub.readings.view('staff'), refunds: doorRefunds() }; }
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
/* @hub @permission @sms — who may call the hub, and sending a text (src/server/02-doors-and-texts.js) */
  /* @hub @permission — the operator key, compared in constant time */
  function adminOk(req) {
    if (!adminKey) return false;
    if (fromInternet(req)) return false;
    const got = Buffer.from(String(req.headers['x-dcpos-admin'] || '')), want = Buffer.from(adminKey);
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  }
  const door = Object.assign({}, DOOR, opts.door || {}), inflight = { all: 0, preauth: 0, peakAll: 0, peakPreauth: 0, refusedEarly: 0 };
  /* @hub @permission — a refusal made before the body was kept */
  function refuseEarly(req, res, code, obj) {
    inflight.refusedEarly++; send(res, code, obj);
    const s = req.socket; if (!s || s.destroyed || req.complete) return;
    const t = setTimeout(function () { letGo(); if (!req.complete && !s.destroyed) s.destroy(); }, door.LINGER_MS);
    const letGo = function () { clearTimeout(t); req.removeListener('end', letGo); s.removeListener('close', letGo); };
    req.once('end', letGo); s.once('close', letGo);
  }
  /* @hub @permission — is this a device key the hub issued and has not revoked? */
  function knownKey(tok) { const d = (typeof tok === 'string' && tok) ? hub.handInDevice(tok) : null; return !!d; }
  /* @hub @permission — an older tablet page carries its key only in the body, FIRST */
  function keyInHead(buf, url) { const m = new RegExp('"' + (url.indexOf('/v2/pay/') === 0 ? 'access' : 'token') + '"\\s*:\\s*"([^"\\\\]{1,200})"').exec(buf.toString('utf8')); return m ? m[1] : ''; }
  /* @hub @permission — THE FRONT DOOR */
  function frontDoor(req, res, url) {
    return new Promise(function (resolve) {
      const admin = url.indexOf('/v2/admin/') === 0;
      if (admin && !adminOk(req)) { refuseEarly(req, res, 403, { refused: 'an operator key is required' }); resolve({ answered: true }); return; }
      if (url === '/v2/dev/enroll' && !dev) { refuseEarly(req, res, 404, { refused: 'no such route' }); resolve({ answered: true }); return; }
      let known = admin || knownKey(String(req.headers['x-dcpos-token'] || '')), pre = !known, done = false, n = 0, held = 0;
      const chunks = [];
      function stop() {
        if (done) return false; done = true; clearTimeout(t1); clearTimeout(t2); req.removeListener('data', onData);
        inflight.all -= held; if (pre) inflight.preauth -= held; held = 0; chunks.length = 0; return true;
      }
      function answer(code, obj) { if (stop()) { refuseEarly(req, res, code, obj); syncRefusedEarly(url, req, obj);   resolve({ answered: true }); } }
      const t1 = pre ? setTimeout(function () { answer(408, { refused: 'too slow: a device that has not shown its key must send its body within ' + door.PREAUTH_MS / 1000 + ' s' }); }, door.PREAUTH_MS) : null;
      const t2 = setTimeout(function () { answer(408, { refused: 'too slow: a body must arrive within ' + door.BODY_MS / 1000 + ' s' }); }, door.BODY_MS);
      function onData(c) {
        if (done) return;
        n += c.length;
        if (!known && n - c.length < DOOR_PEEK && knownKey(keyInHead(Buffer.concat(chunks.concat([c])).subarray(0, DOOR_PEEK), url))) { known = true; pre = false; inflight.preauth -= held; clearTimeout(t1); }
        if (!known && n > door.PREAUTH_MAX) {
          if (!knownKey(keyInHead(Buffer.concat(chunks.concat([c])).subarray(0, door.PREAUTH_MAX), url))) { answer(401, { refused: 'only an enrolled device may send more than ' + door.PREAUTH_MAX + ' bytes — its key goes first (x-dcpos-token)' }); return; }
          known = true; pre = false; inflight.preauth -= held; clearTimeout(t1);
        }
        if (n > MAX_BODY) { answer(413, { refused: 'too large: the hub takes ' + MAX_BODY + ' bytes at a time' }); return; }
        if (inflight.all + c.length > door.INFLIGHT_MAX || (pre && inflight.preauth + c.length > door.PREAUTH_TOTAL)) { answer(503, { refused: 'busy: the hub is reading too much at once — retry in a moment' }); return; }
        chunks.push(c); held += c.length; inflight.all += c.length; if (pre) inflight.preauth += c.length;
        if (inflight.all > inflight.peakAll) inflight.peakAll = inflight.all; if (inflight.preauth > inflight.peakPreauth) inflight.peakPreauth = inflight.preauth;
      }
      req.on('data', onData);
      req.on('end', function () {
        if (done) return; const buf = Buffer.concat(chunks); stop();
        let j; try { j = JSON.parse(buf.toString('utf8') || '{}'); } catch (e) { resolve({ bad: true }); return; }
        resolve({ json: j });
      });
      req.on('error', function () { if (stop()) resolve({ bad: true, aborted: true }); });
      req.on('close', function () { if (stop()) resolve({ answered: true }); });
    });
  }
  const API_SMS_MAX = require('./services').FORM.smsMax;
  /* @hub @permission */
  function apiStranger(req, url) {
    if (url.indexOf('/api/') !== 0 || req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return false;
    return !knownKey(String(req.headers['x-dcpos-token'] || req.headers['x-dcpos-key'] || ''));
  }
  /* @hub @permission @sms */
  function apiUnsigned(req, res, url) {
    if (!/^\/api\/sms\/(inbound|status)$/.test(url) || !(services && services.on && services.on.texts) || req.headers['x-twilio-signature']) return false;
    const pub = String((opts.env || process.env).DCPOS_V2_PUBLIC_URL || SHOP.HUB_URL).replace(/\/+$/, '');
    console.log('📵🔏 REFUSED a Twilio webhook POST to ' + url + ' — bad or missing X-Twilio-Signature (none was sent; nothing was read). If this is REAL Twilio traffic, the webhook URL in the Twilio console does not match a host this hub answers on (fix the console URL to ' + pub + url + ' — there is no switch that turns this check off).');
    refuseEarly(req, res, 403, { ok: false, error: 'signature' }); return true;
  }
  /* @hub @permission */
  function apiBody(req, res, url) {
    return new Promise(function (resolve) {
      const cap = /^\/api\/sms\/(inbound|status)$/.test(url) ? Math.min(API_SMS_MAX, door.PREAUTH_MAX) : door.PREAUTH_MAX, parts = [];
      let held = 0, done = false;
      function stop() { if (done) return false; done = true; clearTimeout(t1); req.removeListener('data', onData); inflight.all -= held; inflight.preauth -= held; held = 0; return true; }
      function answer(code, obj) { if (stop()) { parts.length = 0; refuseEarly(req, res, code, obj); resolve({ answered: true }); } }
      const t1 = setTimeout(function () { answer(408, { ok: false, error: 'Too slow: the hub takes a whole request within ' + door.PREAUTH_MS / 1000 + ' seconds. Nothing was taken — please try again.' }); }, door.PREAUTH_MS);
      function onData(c) {
        if (done) return; const n = Buffer.byteLength(c);
        if (held + n > cap) { answer(413, { ok: false, error: 'Too large: the hub takes ' + cap + ' bytes here. Nothing was taken.' }); return; }
        if (inflight.all + n > door.INFLIGHT_MAX || inflight.preauth + n > door.PREAUTH_TOTAL) { answer(503, { ok: false, error: 'Busy: the hub is reading too much at once. Nothing was taken — please try again in a moment.' }); return; }
        parts.push(c); held += n; inflight.all += n; inflight.preauth += n;
        if (inflight.all > inflight.peakAll) inflight.peakAll = inflight.all; if (inflight.preauth > inflight.peakPreauth) inflight.peakPreauth = inflight.preauth;
      }
      req.on('data', onData);
      req.on('end', function () { if (!stop()) return; const text = parts.join(''); parts.length = 0; resolve({ text: text }); });
      req.on('error', function () { if (stop()) resolve({ answered: true }); });
      req.on('close', function () { if (stop()) resolve({ answered: true }); });
    });
  }
  /* @hub @permission */
  function apiReplay(req, text) {
    const r = Object.create(req), fns = { data: [], end: [] }; let played = false, cut = false;
    const fire = function (ev, fn) { process.nextTick(function () { if (cut) return; if (ev === 'data') { if (text) fn(text); } else fn(); }); };
    r.on = r.addListener = r.once = function (ev, fn) { if (fns[ev]) { fns[ev].push(fn); if (played) fire(ev, fn); return r; } req.on(ev, fn); return r; };
    r.removeListener = r.off = function (ev, fn) { if (fns[ev]) { const i = fns[ev].indexOf(fn); if (i >= 0) fns[ev].splice(i, 1); return r; } req.removeListener(ev, fn); return r; };
    r.resume = r.pause = r.setEncoding = function () { return r; }; r.destroy = function () { cut = true; try { req.destroy(); } catch (e) {} return r; };
    process.nextTick(function () { played = true; fns.data.slice().forEach(function (fn) { if (text && !cut) fn(text); }); if (!cut) fns.end.slice().forEach(function (fn) { fn(); }); });
    return r;
  }
  const sms = opts.sms || { on: process.env.DCPOS_V2_SMS === 'on', sid: process.env.DCPOS_V2_TWILIO_SID || '', token: process.env.DCPOS_V2_TWILIO_TOKEN || '', from: process.env.DCPOS_V2_TWILIO_FROM || '' };
  const SMS_OFF = (opts.env || process.env).DCPOS_V2_SMS_STOPPED ? 'texting is switched off on the hub (stopped from a tablet) — nothing was sent. Ask the owner to turn it back on.' : 'texting is switched off on the hub — nothing was sent. Ask the owner to turn it back on.';
  /* @sms @switch */
  function twSend(to, body) {
    let data = 'To=' + encodeURIComponent(to) + '&From=' + encodeURIComponent(sms.from) + '&Body=' + encodeURIComponent(body);
    data += '&StatusCallback=' + encodeURIComponent(String((opts.env || process.env).DCPOS_V2_PUBLIC_URL || SHOP.HUB_URL).replace(/\/+$/, '') + '/api/sms/status');
    return new Promise(function (resolve) {
      const o = { method: 'POST', host: sms.host || 'api.twilio.com', port: sms.port || undefined, path: '/2010-04-01/Accounts/' + encodeURIComponent(sms.sid) + '/Messages.json',
        headers: { 'Authorization': 'Basic ' + Buffer.from(sms.sid + ':' + sms.token).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(data) } };
      const rq = (sms.http ? http : require('https')).request(o, function (resp) { let buf = ''; resp.on('data', function (d) { buf += d; }); resp.on('end', function () { let j = null; try { j = JSON.parse(buf); } catch (e) {} resolve({ status: resp.statusCode, json: j }); }); });
      rq.on('error', function (e) { resolve({ status: 0, error: e.message }); }); rq.setTimeout(20000, function () { rq.destroy(); resolve({ status: 0, error: 'timeout' }); });
      rq.write(data); rq.end();
    });
  }
  const smsTries = new Map(), SMS_TRY_KEEP_MS = 48 * 3600000, SMS_TRY_MAX = 5000;
  /* @sms @hub */
  function smsTo10(v) { return String(v == null ? '' : v).replace(/[^0-9]/g, '').slice(-10); }
  /* @sms @hub */
  function smsTid(v) { const t = String(v == null ? '' : v); return /^[A-Za-z0-9_-]{6,40}$/.test(t) ? t : ''; }
  /* @sms @switch @hub — a tablet's text */
  function smsRoute(j, reply, d) {
    smsTryRoute(j, d.station).then(function (a) { reply(a.code, a.obj); }, function (e) { reply(500, { refused: 'hub error: ' + String((e && e.message) || e).slice(0, 160) }); });
  }
  /* @sms @hub */
  function smsTryRoute(j, station) {
    const tid = smsTid(j.tid), key = tid ? String(station) + '|' + tid : '', to = smsTo10(j.to), was = key ? smsTries.get(key) : null;
    if (was && was.to === to) return was.p.then(function (a) { return { code: a.code, obj: Object.assign({}, a.obj, { again: true }) }; });
    const fault = function (e) { return { code: 500, obj: { ok: false, refused: 'hub error: ' + String((e && e.message) || e).slice(0, 160) } }; };
    const p = new Promise(function (res) { try { smsSendRoute(j, station, tid, function (code, obj) { res({ code: code, obj: obj || {} }); }); } catch (e) { res(fault(e)); } }).then(null, fault);
    if (key) {
      const nowT = Date.now(), mine = { at: nowT, p: p, to: to }; smsTries.delete(key); smsTries.set(key, mine);
      for (const [k, v] of smsTries) { if (smsTries.size <= SMS_TRY_MAX && nowT - v.at < SMS_TRY_KEEP_MS) break; smsTries.delete(k); }
      p.then(function (a) { const o = a.obj || {}; if (!(o.ok || o.blocked || o.off) && smsTries.get(key) === mine) smsTries.delete(key); });
    }
    return p;
  }
  /* @sms @hub */
  function smsTidKept(tid, station, to, since) {
    let kept = null; if (!tid) return null;
    const look = function (e) {
      if (e.hubAt && e.hubAt < since) return true;
      const p = e.payload; if (!p || p.tid !== tid || e.station !== 'hub-services') return false;
      if (e.type === 'audit.logged' && p.job === 'door' && p.type === 'Text sent' && p.ws === station) { kept = { ok: true, sid: String(p.sid || '') }; return true; }
      if (e.type === 'text.held' && smsTo10(p.to) === to && p.ws === station) { kept = p.combineUntil ? { ok: true, queued: true, combined: true, heldId: p.heldId } : { ok: true, queued: true, heldId: p.heldId }; return true; }
      return false;
    };
    try { hub.readings.back(look, 50000); } catch (e) { return null; }
    return kept;
  }
  /* @sms @hub */
  function smsKept(w) {
    const tid = smsTid(w && w.wait), st = String((w && w.station) || ''), to = smsTo10(w && w.to);
    if (!tid || !st) return Promise.resolve(null);
    const was = smsTries.get(st + '|' + tid);
    if (was && was.to === to) return was.p.then(function (a) { const o = a.obj || {}; return (o.ok || o.blocked || o.off) ? Object.assign({ status: a.code }, o, { again: true }) : null; });
    const hit = smsTidKept(tid, st, to, (+w.hubAt || Date.now()) - SMS_TRY_KEEP_MS);
    return Promise.resolve(hit ? Object.assign({ again: true }, hit) : null);
  }
  /* @sms @hub */
  function smsRetry(w) {
    const tid = smsTid(w && w.wait);
    return smsKept(w).then(function (hit) {
      if (hit) return hit;
      const j = { to: w.to, body: w.body, kind: w.kind, custId: w.custId || null, orderIds: Array.isArray(w.orderIds) && w.orderIds.length ? w.orderIds : undefined, tid: tid };
      return smsTryRoute(j, String((w && w.station) || 'hub')).then(function (a) { return Object.assign({ status: a.code }, a.obj); });
    });
  }
  /* @sms @switch @hub — the text door itself */
  function smsSendRoute(j, station, tid, reply) {
    const d = { station: station };
    if (!sms.on) { reply(200, { ok: false, off: true, refused: SMS_OFF }); return; }
    if (!(sms.sid && sms.token && sms.from)) { reply(200, { ok: false, refused: 'Twilio is not set up on the hub' }); return; }
    const to = String(j.to || '').replace(/[^0-9]/g, '').slice(-10), body = String(j.body || '').slice(0, 1000);
    if (to.length !== 10 || !body) { reply(400, { refused: 'a text needs a 10-digit number and words' }); return; }
    const many = doors.textsThisHour(d.station) >= doors.TEXT_CAP_PER_HOUR;
    const td = many ? doors.check('text-many', j.grant, d.station, {}) : textOnFile(to) ? { ok: true } : doors.check('text-new', j.grant, d.station, {});
    if (!td.ok) { reply(200, { ok: false, refused: td.refused, pin: true, door1093: many ? 'text-many' : 'text-new' }); return; }
    doors.noteSingle(d.station);
    doors.noteTexts(d.station, 1);
    const kind = String(j.kind || 'text').slice(0, 32), cid = j.custId ? String(j.custId).slice(0, 64) : null;
    gatedOut(to, body, kind, cid, Array.isArray(j.orderIds) ? j.orderIds.slice(0, 50) : null, tid, d.station).then(function (r) {
      if (r && r.ok && r.sid && !r.queued) doorLog('Text sent', kind + ' · to ···' + to.slice(-4), { ws: d.station, custId: cid, sid: String(r.sid), tid: tid });
      reply(200, r); }, function (e) { reply(200, { ok: false, error: 'the text could not be sent: ' + String((e && e.message) || e).slice(0, 160) }); });
  }
  /* @sms @customer @permission */
  function textOnFile(to10) {
    const ten = function (n) { return String(n == null ? '' : n).replace(/[^0-9]/g, '').slice(-10); };
    const view = function (a) { try { return hub.view ? hub.view(a) : null; } catch (e) { return null; } };
    const cs = (view('customers') || {}).customers || [];
    for (let i = 0; i < cs.length; i++) { const c = cs[i]; if (!c) continue; if (ten(c.phone) === to10) return true;
      const ps = c.phones || []; for (let k = 0; k < ps.length; k++) if (ps[k] && ten(ps[k].number) === to10) return true; }
    if (((view('supplies') || {}).suppliers || []).some(function (x) { return x && ten(x.phone) === to10; })) return true;
    return ((view('inbox') || {}).messages || []).some(function (m) { return m && ten(m.from) === to10; });
  }
  /* @portal @store @hub */
  function storesNow() { try { return (hub.view('pricebook') || {}).stores || null; } catch (e) { console.error('the customer pages could not read the stores: ' + ((e && e.message) || e)); return null; } }
  /* @email @settings */
  function savedAddrs() { try { const pb = hub.view('pricebook') || {}; return [pb.accountantEmail, pb.taxEmail, pb.payrollCc].filter(function (a) { return typeof a === 'string' && a.trim(); }); } catch (e) { return []; } }
  /* @email @customer @permission */
  function emailNotOnFile(j, saved) {
    const norm = function (a) { return String(a == null ? '' : a).trim().toLowerCase(); };
    const want = [].concat(j.to || [], j.cc || []).reduce(function (a, x) { return a.concat(String(x == null ? '' : x).split(/[,;\s]+/)); }, []).map(norm).filter(Boolean);     if (!want.length) return null;
    const ok = new Set([mail.kit && mail.kit.GM ? mail.kit.GM.bcc : ''].map(norm).filter(Boolean));
    [].concat(saved || []).forEach(function (s) { String(s).split(/[,;\s]+/).forEach(function (a) { if (a) ok.add(norm(a)); }); });
    let cs = []; try { cs = ((hub.view ? hub.view('customers') : null) || {}).customers || []; } catch (e) { cs = []; }
    for (let i = 0; i < cs.length; i++) { const em = cs[i] && cs[i].email; if (em) String(em).split(/[,;\s]+/).forEach(function (a) { if (a) ok.add(norm(a)); }); }
    for (let i = 0; i < want.length; i++) if (!ok.has(want[i])) return want[i];
    return null;
  }
  const optoutMemo = { head: -1, oo: null };
/* @sms @rack @fact — people who said stop, texts that wait for opening hours, and broadcasts (src/server/03-texts-held.js) */
  /* @sms @fold — the STOP list, folded again only when the INBOX moved */
  function optoutNow() { if (hub.view) return hub.view('inbox').optout; const k = hub.aggHead ? hub.aggHead('inbox') : hub.head; if (optoutMemo.head !== k) { optoutMemo.oo = require('../aggregates/inbox').fold(require('./services').readFacts(hub)).optout; optoutMemo.head = k; } return optoutMemo.oo; }
  /* @sms @customer @owner */
  function ownerSaysTexts(ph) { let cs = []; try { cs = ((hub.view ? hub.view('customers') : null) || {}).customers || []; } catch (e) { return false; }
    for (let i = 0; i < cs.length; i++) if (cs[i] && cs[i].textsOk && cs[i].textsOk.indexOf(ph) >= 0) return true; return false; }
  const gate = require('./smsgate').gateFor({ sms: sms, twSend: function (to, body) { return work.during('text', twSend(to, body)); }  , optout: optoutNow, quiet: opts.quiet, saysOk: ownerSaysTexts,
    https: sms.host ? { request: function (op, cb) { return (sms.http ? http : require('https')).request(Object.assign({}, op, { host: sms.host, port: sms.port }), cb); } } : undefined });
  const lookupRoute = require('../core/smscheck').lookupRoute({ on: !!sms.on, sid: sms.sid, token: sms.token, send: send, twLookup: function (ph) { return gate.lookup(ph); }, isOptedOut: function (ph) { return gate.optedOut(ph); } });
  const READY_COMBINE_MS = opts.readyCombineMs != null ? Math.max(0, Number(opts.readyCombineMs) || 0) : require('./smsgate').READY_COMBINE_MS;
  const READY_COMBINE_TICK_MS = Math.max(10, Number(opts.readyCombineTickMs) || require('./smsgate').READY_COMBINE_TICK_MS);
  const nowH = opts.now || Date.now;
  const textsMemo = { head: -1, tf: null };
  /* @sms @fold — the texts fold as the hub holds it now, folded again only when a text fact moved */
  function textsNow() { if (hub.view) return hub.view('texts'); const k = hub.aggHead ? hub.aggHead('texts') : hub.head; if (textsMemo.head !== k || !textsMemo.tf) { textsMemo.tf = require('../aggregates/texts').fold(require('./services').readFacts(hub)); textsMemo.head = k; } return textsMemo.tf; }
  /* @sms @fact — holds one text as a fact, answering the fact */
  function hold(to10, body, kind, custId, extra) { const id = 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), p = { heldId: id, to: to10, body: body, kind: kind || 'text', queuedAt: Date.now() }; if (custId) p.custId = custId;
    if (extra && extra.combineUntil) p.combineUntil = Math.round(extra.combineUntil); if (extra && extra.orderIds && extra.orderIds.length) p.orderIds = extra.orderIds.slice(0, 50); if (extra && extra.tid) p.tid = String(extra.tid).slice(0, 40); if (extra && extra.tid && extra.ws) p.ws = String(extra.ws).slice(0, 64);
    return services.record('text.held', id, p); }
  /* @sms @rack — the orders a ready text names when the hub may combine it */
  function combineIds(kind, custId, orderIds) {
    if (kind !== 'ready' || !custId || !Array.isArray(orderIds)) return null;
    const seen = Object.create(null), ids = orderIds.map(function (x) { return String(x == null ? '' : x).slice(0, 64); }).filter(function (x) { if (!x || seen[x]) return false; seen[x] = 1; return true; }).slice(0, 50);
    return ids.length ? ids : null;
  }
  const ordersMemo = { head: -1, by: null, v: null };
  /* @sms @rack @fold — the hub's orders by id, folded again only when an order fact moved */
  function ordersNow() {
    if (hub.view) { const v = hub.view('orders'); if (ordersMemo.v !== v || !ordersMemo.by) { const by = Object.create(null); v.orders.forEach(function (o) { by[o.id] = o; }); ordersMemo.by = by; ordersMemo.v = v; } return ordersMemo.by; }
    const k = hub.aggHead ? hub.aggHead('orders') : hub.head; if (ordersMemo.head !== k || !ordersMemo.by) { const by = Object.create(null); require('../aggregates/orders').fold(require('./services').readFacts(hub)).orders.forEach(function (o) { by[o.id] = o; }); ordersMemo.by = by; ordersMemo.head = k; } return ordersMemo.by; }
  /* @sms @rack */
  function orderGone(id, since) {
    const o = ordersNow()[id]; if (!o) return false;
    if (o.voided || o.status === 'pickedup') return true;
    if (o.status === 'ready') return false;
    const back = Math.max((o.unracked && +o.unracked.at) || 0, (o.backToProcess && +o.backToProcess.at) || 0);
    return back > 0 && back >= (since || 0);
  }
  /* @sms @rack — the orders a held ready text names that still wait on the rack */
  function stillNamed(h) { return (h.orderIds || []).filter(function (id) { return !orderGone(id, h.queuedAt); }); }
  /* @sms @rack */
  function coversAll(g, h) {
    if (!g || !h || g.heldId === h.heldId || g.kind !== 'ready' || h.kind !== 'ready' || !h.custId || g.custId !== h.custId || g.to !== h.to) return false;
    if (!(h.orderIds && h.orderIds.length && g.orderIds && g.orderIds.length)) return false;
    const need = stillNamed(h);
    return need.length > 0 && need.every(function (x) { return g.orderIds.indexOf(x) >= 0; });
  }
  /* @sms @rack */
  function standIn(h, tf) {
    const all = tf.holds || tf.held, rel = tf.released || new Map(); let i = -1;
    for (let k = 0; k < all.length; k++) if (all[k].heldId === h.heldId) { i = k; break; }
    if (i < 0) return null;
    for (let k = all.length - 1; k >= 0; k--) {
      const g = all[k], r = rel.get(g.heldId); if (k === i || !coversAll(g, h)) continue;
      if (k > i ? (!r || r.status === 'sent') : (!r && !coversAll(h, g))) return g.heldId;
    }
    return null;
  }
  /* @sms @rack @fact */
  function fullerHeld(id) {
    const tf = textsNow(), me = tf.held.filter(function (x) { return x.heldId === id; })[0], by = me ? standIn(me, tf) : null;
    if (by) services.record('text.released', id, { heldId: id, status: 'replaced', by: String(by).slice(0, 40) });
    return by;
  }
  /* @sms @rack @fact */
  function replaceOlder(g) {
    let n = 0;
    textsNow().held.forEach(function (h) {
      if (releasing.has(h.heldId) || sentNow.has(h.heldId) || !coversAll(g, h)) return;
      services.record('text.released', h.heldId, { heldId: h.heldId, status: 'replaced', by: String(g.heldId).slice(0, 40) }); n++;
    });
    return n;
  }
  /* @sms @fact — how a held text went, as its text.released payload */
  function releaseOf(heldId, r) { const p = { heldId: heldId, status: r && r.ok ? 'sent' : r && r.blocked ? 'blocked-' + r.blocked : 'failed' }; if (r && r.sid) p.sid = String(r.sid).slice(0, 64); if (!(r && r.ok) && r && r.error) p.error = String(r.error).slice(0, 300); return p; }
  /* @sms @clock — the hold said in words */
  function combineWords() { const m = Math.max(1, Math.round(READY_COMBINE_MS / 60000)); return m + ' minute' + (m === 1 ? '' : 's'); }
  /* @sms @fact */
  function holdMany(list, body, kind) {
    const facts = list.map(function (to10) { const id = 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); return { type: 'text.held', key: id, payload: { heldId: id, to: to10, body: body, kind: kind || 'text', queuedAt: Date.now() } }; });
    let i = 0;
    return new Promise(function (ok, no) { (function next() { try { if (i >= facts.length) { ok(facts.length); return; } services.recordBatch(facts.slice(i, i + 200)); i += 200; setImmediate(next); } catch (e) { no(e); } })(); });
  }
  /* @sms @clock @store — THE KINDS THAT WAIT FOR THE COUNTER TO OPEN */
  const HOURS_KINDS = { ready: 1, reminder: 1 };
  /* @sms @clock @store */
  function heldSince(h) {
    if (!HOURS_KINDS[h.kind]) return h.queuedAt;
    const st = storeOfText(h.custId, h.orderIds); if (st == null) return h.queuedAt;
    let F = null; try { F = services.automation.folds(); } catch (e) { return h.queuedAt; }
    const pb = require('../aggregates/pricebook');
    const t0 = Math.max(h.queuedAt, Number(h.combineUntil) || 0);
    if (pb.storeOpenAt(F.book, st, t0)) return h.queuedAt;
    const t = pb.storeNextOpen(F.book, st, t0);
    return t && t > h.queuedAt ? t : h.queuedAt;
  }
  /* @sms @clock @store — the store a text belongs to */
  function storeOfText(custId, orderIds) {
    let F = null; try { F = services.automation.folds(); } catch (e) { return null; }
    const id = (orderIds || [])[0];
    if (id) { const o = (F.orders || []).filter(function (x) { return x.id === id; })[0]; if (o && o.store != null) return String(o.store); }
    const c = (F.customers || []).filter(function (x) { return x.id === custId; })[0];
    return c && c.store != null ? String(c.store) : null;
  }
  /* @sms @clock @store — when this text's counter next opens, or null when it may go now */
  function shutUntil(kind, custId, orderIds) {
    if (!HOURS_KINDS[kind]) return null;
    const st = storeOfText(custId, orderIds); if (st == null) return null;
    let F = null; try { F = services.automation.folds(); } catch (e) { return null; }
    const pb = require('../aggregates/pricebook'), at = nowH();
    if (pb.storeOpenAt(F.book, st, at)) return null;
    const t = pb.storeNextOpen(F.book, st, at);
    return t && t > at ? t : null;
  }
  /* @sms @clock — when a held text will go, in the shop's own words */
  function openWords(t) { return new Date(t).toLocaleString('en-US', { timeZone: SHOP.TIMEZONE, weekday: 'long', hour: 'numeric', minute: '2-digit' }); }
  /* @sms @rack — every text the hub sends */
  function gatedOut(to10, body, kind, custId, orderIds, tid, ws) {
    const withTid = function (x) { if (!tid) return x; const y = Object.assign({}, x || {}); y.tid = tid; if (ws) y.ws = ws; return y; };
    if (gate.optedOut(to10)) return Promise.resolve({ ok: false, blocked: 'optout', error: 'This number replied STOP — texting is off for them.' });
    const ids = READY_COMBINE_MS > 0 ? combineIds(kind, custId, orderIds) : null;
    const shutT = shutUntil(kind, custId, orderIds);
    if (gate.quiet() || shutT) { const e = hold(to10, body, kind, custId, withTid(ids ? { orderIds: ids } : (kind === 'reminder' && Array.isArray(orderIds) && orderIds.length ? { orderIds: orderIds.map(String) } : null))  ), q = { ok: true, queued: true, error: shutT && !gate.quiet() ? ('The counter is closed — held; sends ' + openWords(shutT) + '.') : 'Quiet hours — held; sends automatically after 8am.', heldId: e && e.payload ? e.payload.heldId : undefined };
      if (ids && q.heldId && services.held(e)) { q.replaced = replaceOlder({ heldId: q.heldId, to: to10, custId: custId, kind: 'ready', orderIds: ids }); const fb = fullerHeld(q.heldId); if (fb) q.replacedBy = fb; }
      return Promise.resolve(q); }
    if (ids && !storeProblem()) {
      return gate.lookup(to10).then(function (lt) {
        if (lt === 'landline' || storeProblem()) return gate.send(to10, body);
        const e = hold(to10, body, kind, custId, withTid({ combineUntil: nowH() + READY_COMBINE_MS, orderIds: ids })), id = e && e.payload ? e.payload.heldId : null;
        if (id && services.held(e)) {
          const n = replaceOlder({ heldId: id, to: to10, custId: custId, kind: 'ready', orderIds: ids }), fb = fullerHeld(id);
          const a = { ok: true, queued: true, combined: true, heldId: id, waitMs: READY_COMBINE_MS, replaced: n, error: 'Held ' + combineWords() + ' so they get one ready text — a newer ready text to them replaces this one.' };
          if (fb) a.replacedBy = fb;
          return a; }
        if (id) sentNow.add(id);
        return gate.send(to10, body).then(function (r) { if (id) services.record('text.released', id, releaseOf(id, r)); return r; });
      });
    }
    return gate.send(to10, body);
  }
  const releasing = new Set(), sentNow = new Set();
  /* @hub @storage */
  function storeProblem() { if (hub.persistError && hub.retrySave) hub.retrySave(); return hub.storeUnreadable || hub.readError ? 'the hub store cannot be read' : hub.persistError ? 'the hub store refuses writes (' + String(hub.persistError).slice(0, 120) + ')' : null; }
  /* @sms @storage @clock — the held texts, once quiet hours end */
  function flushHeld(atMs, combinedOnly) {
    if (combinedOnly && !textsNow().held.some(function (h) { return h.combineUntil; })) return Promise.resolve(0);
    if (storeProblem() || work.closing()) return Promise.resolve(0);
    if (!sms.on || !(sms.sid && sms.token && sms.from) || gate.quiet()) return Promise.resolve(0);
    try { if (services.flushOwed) services.flushOwed(); } catch (e) { stepFailed('the hub\'s own records still owed, looked at before the held texts', e, false); }    
    const tf = textsNow(), cut = Date.now() - 24 * 3600 * 1000, now = atMs || nowH();
    const stale = function (h) { return heldSince(h) <= cut; };
    const due = function (h) { if (shutUntil(h.kind, h.custId, h.orderIds)) return false;
      return h.combineUntil ? h.combineUntil <= now : !combinedOnly; };
    tf.held.filter(function (h) { return stale(h) && !releasing.has(h.heldId) && !sentNow.has(h.heldId); }).forEach(function (h) { services.record('text.released', h.heldId, { heldId: h.heldId, status: 'stale' }); });
    const batch = tf.held.filter(function (h) { return !stale(h) && !releasing.has(h.heldId) && !sentNow.has(h.heldId) && due(h); }).slice(0, 40);
    return Promise.all(batch.map(function (h) {
      if ((h.kind === 'ready' || h.kind === 'reminder'  ) && h.orderIds && h.orderIds.length && !stillNamed(h).length) { services.record('text.released', h.heldId, { heldId: h.heldId, status: 'withdrawn' }); return 'withdrawn'; }
      const by = standIn(h, tf); if (by) { services.record('text.released', h.heldId, { heldId: h.heldId, status: 'replaced', by: String(by).slice(0, 40) }); return 'replaced'; }
      releasing.add(h.heldId); return gate.send(h.to, h.body).then(function (r) { const p = releaseOf(h.heldId, r); services.record('text.released', h.heldId, p); releasing.delete(h.heldId);
        if (h.combineUntil && h.custId) services.automation.followUp(r, { to: h.to, body: h.body }, h.kind, h.custId);
        return p.status; }); }));
  }
  /* @sms @switch @startup */
  function letGoHeld() { if (sms.on || !(opts.env || process.env).DCPOS_V2_SMS_STOPPED || storeProblem()) return 0; const l = textsNow().held.slice(); l.forEach(function (h) { services.record('text.released', h.heldId, { heldId: h.heldId, status: 'withdrawn', error: SMS_OFF.slice(0, 120) }); }); return l.length; }
  /* @sms @switch @customer */
  function broadcastRoute(j, reply, d) {
    if (!sms.on) { reply(200, { ok: false, off: true, error: 'texting is switched off on the hub — no group text was sent. Ask the owner to turn it back on.' }); return; }
    if (!(sms.sid && sms.token && sms.from)) { reply(200, { ok: false, error: 'Twilio is not set up on the hub' }); return; }
    const dc = doors.check('broadcast', j.grant, d.station, {}); if (!dc.ok) { reply(200, { ok: false, refused: true, pin: true, error: dc.refused }); return; }
    const text = String(j.body || '').slice(0, 1000); const seen = {}; let nums = [].concat(j.numbers || []).map(function (n) { return String(n || '').replace(/[^0-9]/g, '').slice(-10); }).filter(function (n) { if (n.length !== 10 || seen[n]) return false; seen[n] = 1; return true; });
    if (!text) { reply(200, { ok: false, error: 'empty message' }); return; } if (!nums.length) { reply(200, { ok: false, error: 'no recipients' }); return; } if (nums.length > 2000) nums = nums.slice(0, 2000);
    doors.noteTexts(d.station, nums.length);
    let sent = 0, skipped = 0, queued = 0; const quiet = gate.quiet(), held = [], endWork = work.begin('group', nums.length + ' numbers', true);
    Promise.all(nums.map(function (to) { if (gate.optedOut(to)) { skipped++; return Promise.resolve(); } if (quiet) { held.push(to); queued++; return Promise.resolve(); } return gate.send(to, text).then(function (r) { if (r && r.ok) sent++; else skipped++; }); }))
      .then(function () { return holdMany(held, text, 'broadcast'); })
      .then(function () { endWork(); reply(200, { ok: true, sent: sent, skipped: skipped, queued: queued, total: nums.length }); }, function (e) { endWork(); reply(200, { ok: false, sent: sent, skipped: skipped, queued: 0, total: nums.length, error: 'the held texts could not be recorded: ' + String((e && e.message) || e) }); });
  }
  const cardsCfg = opts.cards || { on: process.env.DCPOS_V2_CARDS === 'on' && SHOP.CARDS === 'reader', back: process.env.DCPOS_V2_CARDS === 'on' };
  const CARD_BACK = { refund: 1, 'void': 1, inquire: 1, resolve: 1, settle: 1, held: 1, intent: 1 };
  const CARD_WORK = { charge: 1, refund: 1, 'void': 1, 'save-card': 1, 'stored-check': 1, verify: 1 };
  const CARD_DATA = opts.dataDir || process.env.DCPOS_V2_DATA || (opts.db ? path.dirname(opts.db) : process.cwd());
  /* @card @storage — THE VAULT */
  const vault = opts.vault || require('./cardvault').vaultFor({ dataDir: CARD_DATA });
  try { const vaultWhy = typeof vault.check === 'function' ? vault.check() : null; if (vaultWhy) stepFailed('the card vault (card-vault.json)', new Error(vaultWhy), true, '💳 The hub cannot use its card vault (card-vault.json): ' + vaultWhy + '. No saved card can be charged and no new card is saved until it is fixed — the file is NOT written over, so every saved card is still in it. Fix on the server: chown -R -h dcpos:dcpos /opt/dcpos/data, then systemctl restart dcpos-hub (or restore the file from the backups: SETUP.md). The steps are below.'); } catch (e) {   }
  const cardsM = require('../aggregates/cards');
  const cardsMemo = { head: -1, cf: null };
/* @card @hub @money — what a card did and whether it is on the books (src/server/04-card-watch.js) */
  /* @card — the saved cards' public faces as the hub holds them now */
  function cardsFold() { if (hub.view) return hub.view('cards'); if (cardsMemo.head !== hub.head) { cardsMemo.cf = cardsM.fold(require('./services').readFacts(hub)); cardsMemo.head = hub.head; } return cardsMemo.cf; }
  let cards = null;
  /* @card */
  /* @card @hub */
  function cardKit() {
    if (!cards) cards = require('./cardpointe').kit({ fs: fs, path: path, http: http, https: require('https'), dataDir: CARD_DATA,
      send: cardSend, deviceOf: function (req) { return req.v2station || 'device'; }, onRecovered: cardRecovered, booked: cardBooked,
      onResolved: function (key, r) { if (/^paylink\|/.test(String(key || ''))) links.lookedUp(String(key).slice(8), r); }, payLinkState: function (lk) { return links.payLinkState(lk); }, linkAtCounter: function (q) { return links.counterCard(q); }, linkNames: function (lk, q) { return links.linkNames(lk, q); },
      ordersOut: function (ids) { const by = ordersNow(); return ids.every(function (id) { const o = by[id]; return !!o && (o.voided || o.status === 'pickedup'); }); },
      recOpen: function (key) { const cv = hub.view ? hub.view('collections') : null; return ((cv && cv.open) || []).some(function (r) { return !!r && r.reason === 'card-unconfirmed' && r.idem === key; }); },
      customers: function () { return ((hub.view ? hub.view('customers') : null) || {}).customers || []; },
      onFault: function (where, e) { stepFailed(where, e, true); } });
    return cards;
  }
  /* @card @money @hub */
  /* @card @money @hub */
  function unmarkRecorded(runId) {
    const run = (cards && runId) ? cards.runs.get(String(runId).slice(0, 64)) : null;
    if (run && run.result && run.result.recordedByHub) delete run.result.recordedByHub;
  }
  /* @card @money @audit — a card the bank approved after its register window died */
  function cardRecovered(rec) {
    const x = rec.ctx || {}, cid = String(x.cid || '').slice(0, 64), parts = x.parts || null, cents = rec.amountCents;
    let booked = false, why = '';
    if (cid && cents > 0 && rec.orderid) {
      const p = { custId: cid, cents: cents, method: 'card', hubRecovered: true, note: 'Recovered by the hub — the register window died mid-read', cp: { orderid: String(rec.orderid).slice(0, 24), retref: String(rec.ref || '').slice(0, 40), last4: String(rec.last4 || '').replace(/\D/g, '').slice(-4) } };
      if (rec.store) { p.store = String(rec.store).slice(0, 8); p.cp.store = p.store; }
      const shopP = (parts || []).filter(function (q) { return !q.ar && !q.fee; }), arP = (parts || []).filter(function (q) { return q.ar && !q.offBal; }),
        obP = (parts || []).filter(function (q) { return q.ar && q.offBal; }), feeP = (parts || []).filter(function (q) { return q.fee; }), ps = [];
      const sum = function (l) { return l.reduce(function (s, q) { return s + q.cents; }, 0); }, cp0 = function () { return JSON.parse(JSON.stringify(p)); };
      if (arP.length || obP.length || feeP.length) {
        if (shopP.length) { const sp = cp0(); sp.cents = sum(shopP); sp.prepay = true; sp.orderId = shopP[0].orderId; if (shopP.length > 1) sp.alloc = shopP.map(function (q) { return { orderId: q.orderId, cents: q.cents }; }); ps.push({ type: 'payment.taken', payload: sp }); }
        if (arP.length) { const ap = cp0(); ap.cents = sum(arP);
          if (arP.length > 1) { ap.alloc = arP.map(function (q) { const r = { cents: q.cents, ar: true, note: 'A/R collected (Card) — recovered by the hub' }; if (q.orderId) r.orderId = q.orderId; return r; }); const wo = arP.filter(function (q) { return q.orderId; })[0]; if (wo) ap.orderId = wo.orderId; }
          else { ap.ar = true; if (arP[0].orderId) ap.orderId = arP[0].orderId; }
          ps.push({ type: 'payment.taken', payload: ap }); }
        if (obP.length) { obP.forEach(function (q) { ps.push({ type: 'charge.posted', payload: { custId: cid, cents: q.cents, orderId: q.orderId, what: 'Collected (Card) — recovered by the hub' } }); });
          const op = cp0(); op.cents = sum(obP); op.orderId = obP[0].orderId; if (obP.length > 1) op.alloc = obP.map(function (q) { return { orderId: q.orderId, cents: q.cents }; }); ps.push({ type: 'payment.taken', payload: op }); }
        if (feeP.length) { ps.push({ type: 'charge.posted', payload: { custId: cid, cents: sum(feeP), what: 'Card fee' } }); const fp = cp0(); fp.cents = sum(feeP); ps.push({ type: 'payment.taken', payload: fp }); }
        const pays = ps.filter(function (q) { return q.type === 'payment.taken'; }); if (pays.length > 1) pays.forEach(function (q, i) { q.payload.cp.part = i + 1; });
      }
      else if (parts && parts.length) { p.prepay = true; p.orderId = parts[0].orderId; if (parts.length > 1) p.alloc = parts.map(function (q) { return { orderId: q.orderId, cents: q.cents }; }); ps.push({ type: 'payment.taken', payload: p }); }
      else if (x.orderId) { p.prepay = true; p.orderId = String(x.orderId).slice(0, 64); ps.push({ type: 'payment.taken', payload: p }); }
      else { p.ar = true; ps.push({ type: 'payment.taken', payload: p }); }
      let n = 0;
      try { const reg = require('../core/registry'); ps.forEach(function (q) { const d = reg.typeDef(q.type), bad = d && d.validate ? d.validate(q.payload) : null; if (bad) throw new Error('a ' + q.type + ' would be refused: ' + bad); });
        ps.forEach(function (q) { services.record(q.type, cid, q.payload); n++; }); booked = true; }
      catch (e) { why = String((e && e.message) || e) + (n ? ' (' + n + ' of ' + ps.length + ' records were written — the rest were NOT)' : ''); if (n) booked = true; }
    } else why = !cid ? 'the charge named no customer' : 'the answer carried no CardPointe order id';
    if (!booked) unmarkRecorded(x.runId);   /* @card */
    const detail ='$' + (cents / 100).toFixed(2) + ' · ' + (x.who || x.cid || 'unknown customer') + ' · ref ' + (rec.ref || '?') +
      ' · the register window died mid-read; the dip beat the cancel and the bank APPROVED. ' + (booked && !why ? 'The hub recorded this payment — verify the order shows paid, and do NOT charge it again.' : booked ? 'The hub recorded only PART of it (' + why + ') — record the rest by hand from orphan-captures.jsonl, and do NOT charge it again.' : 'The hub could NOT record it (' + why + ') — record it by hand from orphan-captures.jsonl, and do NOT charge it again.');
    const line = { type: '⚠ Terminal capture recovered', detail: detail.slice(0, 600), cents: cents, cp: { orderid: String(rec.orderid || '').slice(0, 40), retref: String(rec.ref || '').slice(0, 40), auth: String(rec.auth || '').slice(0, 40) } };
    if (cid) line.custId = cid; if (x.orderId) line.orderId = String(x.orderId).slice(0, 64);
    try { services.record('audit.card', cid || 'counter', line); } catch (e) { console.log('  💳🚨 the recovered capture could not be written on the log (' + ((e && e.message) || e) + ') — ref ' + (rec.ref || '?')); stepFailed('the recovered card capture\'s line on the activity log (ref ' + String(rec.ref || '?').slice(0, 40) + ')', e, true); }
    console.log('  💳🚨 orphan capture ' + (booked ? 'RECORDED' : 'NOT recorded (' + why + ')') + ' ($' + (cents / 100).toFixed(2) + ' ref ' + (rec.ref || '?') + ')');
    hubNotify({ key: 'card-recovered:' + String(rec.ref || rec.orderid || '?').slice(0, 40), kind: 'card-recovered', note: 'a card the bank approved after its window died: $' + (cents / 100).toFixed(2) + ' ref ' + (rec.ref || '?') + (booked ? ' — recorded by the hub; check the order shows paid;' : ' — NOT recorded (' + why + ');') + ' do NOT charge it again' });
    if (opts.onCardRecovered) opts.onCardRecovered(rec);
  }
  const bookedMemo = new WeakMap(), watchTold = new Map(), watchTried = new Map();
  /* @card @money @hub */
  function cardBooked(orderid) {
    const pays = moneyNow().payments || []; let s = bookedMemo.get(pays);
    if (!s) { s = new Set(); pays.forEach(function (p) { if (p && p.cp && p.cp.orderid) s.add(String(p.cp.orderid)); }); bookedMemo.set(pays, s); }
    return s.has(String(orderid || ''));
  }
  /* @card @money @audit */
  function custLabel1053(cid, byId) { try { const c = byId ? byId.get(cid) : null; const nm = c ? ((c.business ? c.business + ' — ' : '') + ((c.first || '') + ' ' + (c.last || '')).trim()) : ''; return nm || String(cid); } catch (e) { return String(cid); } }
  /* @card @money @hub @audit */
  function cardWatchTick() {
    if (!cardsCfg.on && !cardsCfg.back) return;
    const K = cardKit(), now = Date.now(), jobs = [], seen = new Set(), ADM = 'Admin → Devices → 💳 Card answers being checked'; let byId = null;
    const whoOf = function (cid) { if (!byId) { byId = new Map(); try { ((hub.view ? hub.view('customers').customers : null) || []).forEach(function (c) { if (c && c.id) byId.set(c.id, c); }); } catch (e) {} } return custLabel1053(cid, byId); };
    K.idemWatched().forEach(function (x) {
      const r = x.rec, amt = '$' + ((r.amount || 0) / 100).toFixed(2), door = String(x.key).split('|')[0], where = (door === 'delivery' || door === 'monthly' || door === 'collect') ? 'its ⚠ record on the chase list, or ' + ADM : ADM;
      const tell = function (state, note) { const k = state + ':' + x.key + ':' + (r.orderid || ''); const ak = 'card-' + state + ':' + (r.orderid || String(x.key).slice(0, 80)); if (watchTold.has(k)) { if (now - watchTold.get(k) > 864e5) { watchTold.set(k, now); alertList.keep(ak, 'card-' + state, r.orderid); } return; } watchTold.set(k, now); if (alertList.keep(ak, 'card-' + state, r.orderid)) return;         hubNotify({ key: ak, kind: 'card-' + state, note: note() }); };
      seen.add(x.key);
      if (r.state === 'started') {
        if (x.inflight || now - (r.ts || 0) < 2 * 60 * 1000) return;
        const unconfirmed = function (why) { tell('unconfirmed', function () { return '💳 A card charge of ' + amt + ' for ' + whoOf(r.cid) + ' has NO confirmed answer (CardPointe order ' + r.orderid + (why ? '; ' + why : '') + '). Do NOT charge the card again — look it up in CardPointe, then settle it (the owner\'s or a manager\'s PIN): ' + where + '. The hub refuses any other card charge for this customer until then.'; }); };
        if (!K.cpConfigured()) { unconfirmed('CardPointe is not set up on this hub'); return; }
        if (now - (watchTried.get(x.key) || 0) < 10 * 60 * 1000) return;
        watchTried.set(x.key, now);
        jobs.push(K.cardResolve(x.key, 'the hub (card watch)').then(function (out) { const st = out && out.result && out.result.status; if (st !== 'approved' && st !== 'declined' && !(out && out.result && out.result.safeRetry)) unconfirmed(String((out && out.result && out.result.message) || '').slice(0, 120)); }));
        return;
      }
      if (now - (r.ts || 0) < 60 * 60 * 1000 || cardBooked(r.orderid)) return;
      const ref = r.result && (r.result.ref || r.result.retref) ? ', ref ' + (r.result.ref || r.result.retref) : '';
      const pl = door === 'paylink' ? links.payLinkState(String(x.key).slice(8)) : null;
      if (pl && pl.paid && !pl.prepay && !pl.resolved) {
        if (now - (r.ts || 0) < 24 * 60 * 60 * 1000) return;
        tell('waiting', function () { return '💳 A pay link payment of ' + amt + ' for ' + whoOf(r.cid) + ' (CardPointe order ' + r.orderid + ref + ') is paid and marked paid on its link, and still not on the books a day later. A balance link records itself while a counter tablet shows Home — open Home on one. Do NOT charge the card again: the hub refuses any other card charge for this customer until it is booked.'; }); return; }
      const fin = function () { const w = K.heldWhere({ key: x.key, state: 'unbooked', settled: r.settled || null, cid: r.cid || '' }, pl); return w.charAt(0).toUpperCase() + w.slice(1); };
      if (r.settled) { tell('unbooked', function () { return '💳 A card charge of ' + amt + ' for ' + whoOf(r.cid) + ' was settled by ' + (r.settled.by || 'a person') + ' as CHARGED (CardPointe order ' + r.orderid + ref + ') and is still not on the hub\'s books an hour later. ' + fin() + '. Do NOT charge the card again: the hub refuses any other card charge for this customer until it is booked.'; }); return; }
      if (door === 'term') { tell('unbooked', function () { return '💳 A card payment of ' + amt + ' for ' + whoOf(r.cid) + ' taken at the card READER (CardPointe order ' + r.orderid + ref + ') is still not on the hub\'s books an hour later — the counter\'s screen may have closed or lost its connection before it recorded it. Do NOT charge the customer again: the hub refuses their saved card and the card reader until it is booked. The owner or a manager books it on what the sale paid for (' + ADM + '); or — if the sale did not happen — the owner voids it in CardPointe, then 🔎 Look it up there: the hub asks CardPointe again and frees the customer\'s card.'; }); return; }
      if (door === 'paylink' && pl && pl.paid && pl.prepay) { tell('unbooked', function () { return '💳 A card link prepayment of ' + amt + ' for ' + whoOf(r.cid) + ' (CardPointe order ' + r.orderid + ref + ') is still not on the hub\'s books an hour later: ' + K.heldWhere({ key: x.key, state: 'unbooked' }, pl) + '. Do NOT charge the card again: the hub refuses any other card charge for this customer until it is booked.'; }); return; }
      if (door === 'paylink') {
        tell('unbooked', function () { return '💳 A pay link payment of ' + amt + ' for ' + whoOf(r.cid) + ' was APPROVED (CardPointe order ' + r.orderid + ref + ') and is still not on the hub\'s books an hour later. A balance link records itself while a tablet shows Home — open one; a prepay link the hub books itself. If it still is not booked, the owner or a manager books it (' + ADM + '). Do NOT charge the card again: the hub refuses any other card charge for this customer until it is booked.'; }); return; }
      tell('unbooked', function () { return '💳 A card payment of ' + amt + ' for ' + whoOf(r.cid) + ' was APPROVED (CardPointe order ' + r.orderid + ref + ') and is still not on the hub\'s books an hour later. A tablet or route phone that lost its connection sends it when it reconnects — check the device that ran it. Do NOT charge the card again: the hub refuses any other card charge for this customer until it is booked. If it never arrives: ' + K.heldWhere({ key: x.key, state: 'unbooked', cid: r.cid || '' }, pl) + '.'; });
    });
    watchTried.forEach(function (v, k) { if (!seen.has(k)) watchTried.delete(k); });
    return Promise.all(jobs.map(function (p) { return p.catch(function () {}); }));
  }
  /* @card — NO TOKEN LEAVES THE HUB */
  function noTokens(x, d) {
    if (!x || typeof x !== 'object' || (d || 0) > 5) return x;
    if (Array.isArray(x)) return x.map(function (y) { return noTokens(y, (d || 0) + 1); });
    const o = {}; Object.keys(x).forEach(function (k) { if (/^(token|account|cvv2?)$/i.test(k)) return; o[k] = noTokens(x[k], (d || 0) + 1); }); return o;
  }
  /* @card @hub — every card answer to a tablet */
  function cardSend(res, code, obj) {
    let o = obj;
    if (res && typeof res.__cardFilter === 'function') { try { o = res.__cardFilter(o); } catch (e) { o = { ok: false, error: 'The card was read, but the hub could not keep it safely — nothing was saved. Try again.' }; } }
    send(res, code, noTokens(o));
  }
  /* @card — a new card's id */
  /* @card @storage — a card read at the terminal */
  function vaultIn(ctx) {
    return function (obj) {
      const r = obj && obj.result;
      if (!(obj && obj.ok && r && r.token)) return obj;
      const id = newCardId();
      if (!vault.put(id, { token: String(r.token), exp: r.exp || '', custId: ctx.cid || ctx.custId || '', store: ctx.store == null ? '' : ctx.store })) return { ok: false, error: 'The card was read, but the hub could not keep it safely — nothing was saved. Try again.' };
      return { ok: true, result: { status: 'approved', cardId: id, last4: String(r.last4 || '').replace(/\D/g, '').slice(-4), brand: r.brand || 'Card', exp: r.exp || '' } };
    };
  }
  /* @card — the CardSecure frame at the counter */
  function frameSave(j, ctx, req, res) {
    const tok = String(j.frameToken || '').slice(0, 120), exp = String(j.exp || ctx.exp || '').replace(/\D/g, '').slice(0, 4);
    if (!tok || /^vault:/.test(tok)) { send(res, 200, { ok: false, error: 'Enter the card first' }); return; }
    if (require('./cardvault').looksLikeCardNumber(tok)) { send(res, 200, { ok: false, error: 'That is a card number, not the secure card box\'s token — the hub never keeps a card number. Nothing was saved. Type the card into the card box again.' }); return; }
    const keep = function (r, unverified) {
      const id = newCardId();
      if (!vault.put(id, { token: tok, exp: exp, custId: ctx.cid || '', store: ctx.store == null ? '' : ctx.store })) { send(res, 200, { ok: false, error: 'The hub could not keep the card safely — nothing was saved. Try again.' }); return; }
      send(res, 200, { ok: true, result: { status: 'approved', cardId: id, brand: (r && r.brand) || 'Card', last4: String((r && r.last4) || tok.slice(-4)).replace(/\D/g, '').slice(-4), exp: exp, unverified: !!unverified } });
    };
    if (j.saveAnyway === true) { keep(null, true); return; }
    const K = cardKit();
    if (!K.cpConfigured()) { send(res, 200, { ok: false, error: 'CardPointe is selected but the hub has no credentials yet. Set DCPOS_CARDPOINTE_SITE / MID / USER / PASS (and _ENV) on the hub, then restart it. Until then, use the Simulator.' }); return; }
    const cvv = String(j.cvv || '').replace(/\D/g, '').slice(0, 4);
    K.cpAuthCapture(tok, 0, { store: ctx.store, capture: 'N', expiry: exp, cvv2: cvv || undefined, cof: 'C', cofscheduled: 'N', ecomind: 'E', name: ctx.name || undefined, postal: ctx.postal || undefined, cid: ctx.cid || '' }).then(function (r) {
      K.cardLog('save-card', req.v2station || 'device', ctx, r, { via: 'frame save', cid: ctx.cid });
      if (r && r.status === 'approved') { keep(r, false); return; }
      send(res, 200, noTokens({ ok: false, result: { status: (r && r.status) || 'error', message: (r && r.message) || '', requestRejected: r && r.requestRejected }, error: (r && r.message) || 'declined' }));
    });
  }
  const moneyMemo = { head: -1, mf: null };
  /* @money @hub — the hub's money as its facts fold now */
  function moneyNow() { if (hub.view) return hub.view('money'); if (moneyMemo.head !== hub.head) { moneyMemo.mf = require('../aggregates/money').fold(hub.facts());     moneyMemo.head = hub.head; } return moneyMemo.mf; }
/* @card @money @refund — payments: refusals, the log of card work, and the routes to the card machine (src/server/05-card-doors.js) */
  /* @card @money @refund */
  function cardRefRefusal(action, j) {
    const ref = String(j.ref || '').trim(); if (!ref) return null;
    const parts = moneyNow().payments.filter(function (p) { return p.method === 'card' && p.cp && String(p.cp.retref || '') === ref; });
    if (!parts.length) return 'The hub holds no card payment with reference ' + ref.slice(0, 24) + ' — nothing was sent to the card. Ask the owner about it.';
    const live = parts.filter(function (p) { return !p.voided; });
    if (!live.length) return 'That card charge was already voided — nothing was sent to the card.';
    if (action === 'refund') { const left = live.reduce(function (s, p) { return s + p.cents - (p.refunded || 0); }, 0), amt = Math.round(Number(j.amount) || 0);
      if (amt > left) return 'A refund of $' + (amt / 100).toFixed(2) + ' is more than the $' + (left / 100).toFixed(2) + ' left on that card charge — nothing was sent to the card.'; }
    const p0 = live[0], st = (p0.cp && p0.cp.store != null) ? String(p0.cp.store) : (p0.store != null ? String(p0.store) : null);
    if (st != null) { j.store = st; if (j.context && typeof j.context === 'object') j.context.store = st; }
    return null;
  }
  /* @card @refund */
  function refOrdersOf(ref) {
    const r0 = String(ref || '').trim(), out = []; if (!r0) return out;
    const add = function (o) { if (typeof o === 'string' && o && out.indexOf(o) < 0) out.push(o); };
    moneyNow().payments.forEach(function (p) { if (p.method !== 'card' || !p.cp || String(p.cp.retref || '') !== r0 || p.voided) return;
      add(p.orderId); (p.rows || []).forEach(function (w) { add(w && w.orderId); }); Object.keys(p.alloc || {}).forEach(add); });
    return out;
  }
  /* @card @audit */
  function cardLogAfter(kind, j, ctx, req, res) {
    const prev = res.__cardFilter;
    res.__cardFilter = function (o) { const out = prev ? prev(o) : o;
      try { const r = (out && out.result) || { status: out && out.ok ? 'approved' : 'error', message: (out && out.error) || '' };
        cardKit().cardLog(kind, req.v2station || 'device', Object.assign({}, ctx, { store: j.store != null ? j.store : ctx.store }), r, { amount: j.amount != null ? j.amount : null, cid: ctx.cid, via: (kind === 'keyed' ? 'keyed charge' : 'ref ' + String(j.ref || '').slice(0, 24)) + (r.idempotentReplay ? ' · replay' : '') }); } catch (e) { stepFailed('the card log line of a ' + kind, e, true); }
      return out; };
  }
  /* @card @refund */
  function voidByKey(j, req, res) {
    const key = String(j.idem || '').trim().slice(0, 120); if (!key) return false;
    const K = cardKit(), g = K.idemCheck(key, { amount: 0, cid: '' });
    if (g.replay) { cardSend(res, 200, { ok: g.replay.status === 'approved', result: Object.assign({}, g.replay, { idempotentReplay: true }), error: g.replay.status !== 'approved' ? (g.replay.message || g.replay.status) : undefined }); return true; }
    if (g.refuse) { cardSend(res, 200, { ok: false, result: { status: 'error', message: g.refuse, idempotentRefusal: true }, error: g.refuse }); return true; }
    const prev = res.__cardFilter;
    res.__cardFilter = function (o) { const out = prev ? prev(o) : o; try { const r = out && out.result; if (r && (r.status === 'approved' || r.status === 'declined')) K.idemFinish(key, r); } catch (e) { stepFailed('keeping a void\'s answer for its retry', e, true); } return out; };
    return false;
  }
  /* @card @refund */
  function unheardIsUnknown(action, res) {
    const prev = res.__cardFilter;
    res.__cardFilter = function (o) { const out = prev ? prev(o) : o; const r = out && out.result;
      if (r && r.status === 'error' && !r.message && !r.respcode && !r.ref && !r.idempotentRefusal) { r.status = 'unknown'; r.message = 'No answer from CardPointe — the ' + action + ' may or may not have gone through. Check CardPointe before trying again.'; out.ok = false; out.error = r.message; }
      return out; };
  }
  /* @audit @log @hub */
  function doorLog(type, detail, x) {
    try {
      const p = { job: 'door', type: String(type || '').slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }, o = x || {};
      [['by', 80], ['ws', 64], ['custId', 64], ['sid', 64], ['tid', 40]].forEach(function (f) { const v = o[f[0]] == null ? '' : String(o[f[0]]).slice(0, f[1]); if (v) p[f[0]] = v; });
      if (Array.isArray(o.twin) && o.twin.length) p.twin = o.twin.slice(0, 4).map(function (s) { return String(s).slice(0, 60); });
      return services.record('audit.logged', 'door', p);
    } catch (e) { stepFailed('putting "' + String(type || '').slice(0, 60) + '" on the Activity log', e, false); return null; }
  }
  /* @audit @log @hub */
  function opLog(type, detail, j) { return doorLog(type, detail, { by: 'operator' + (j && j.by ? ': ' + String(j.by).slice(0, 60) : ''), ws: 'operator' }); }
  /* @card @money @audit */
  function settleLogged(res, j, ws) {
    const key = String(j.idem || '').trim().slice(0, 120), verdict = String(j.verdict || ''), by = j.by, prev = res.__cardFilter;
    res.__cardFilter = function (o) { const out = prev ? prev(o) : o;
      if (out && out.ok && !out.again) { let lk = {}; try { lk = cardKit().idemLook(key) || {}; } catch (e) { lk = {}; }
        doorLog('Card answer settled', (verdict === 'charged' ? 'CHARGED' : 'NOT charged') + ' · $' + ((Number(lk.cents) || 0) / 100).toFixed(2) + ' · at ' + (key.split('|')[0] || 'a card door') + (lk.orderid ? ' · CardPointe order ' + lk.orderid : '') + (out.alreadyBooked ? ' · already on the books' : ''), { by: by, ws: ws, custId: lk.cid || null }); }
      return out; };
  }
  /* @card @money @refund */
  function wholeCentsRefusal(action, j, res) {
    if (action !== 'charge' && action !== 'refund' && action !== 'void') return false;
    if (action === 'void' && j.amount == null) return false;
    const a = Number(j.amount); if (Number.isInteger(a) && a >= 1) return false;
    send(res, 200, { ok: false, result: { status: 'error', message: 'Invalid amount: a card amount is a whole number of cents, at least 1¢. Nothing was sent to the card.', refused: true }, error: 'Invalid amount: a card amount is a whole number of cents, at least 1¢. Nothing was sent to the card.' });
    return true;
  }
  /* @card @money @switch — a tablet's card action */
  function payRoute(action, j, req, res, d) {
    delete j.access;
    const look = action === 'held' && SHOP.CARDS === 'own';
    if (!cardsCfg.on && !look && !(cardsCfg.back && Object.prototype.hasOwnProperty.call(CARD_BACK, action))) { send(res, 200, { ok: false, off: true, error: SHOP.CARDS === 'own' && (action === 'refund' || action === 'void') ? 'This card was run on the reader, and the hub\'s line to that card company is off, so nothing was given back. The owner can turn that line on at the server (DCPOS_V2_CARDS=on), or give the money back another way.' : 'Card payments are switched off on the hub — nothing was charged. Ask the owner to turn them back on.' }); return; }
    if (work.closing() && CARD_WORK[action]) { send(res, 200, { ok: false, off: true, error: 'The hub is starting again, so nothing was sent to the card. Try again in half a minute.' }); return; }
    if ((j.provider || 'cardpointe') !== 'cardpointe') { send(res, 400, { ok: false, error: 'v2 takes cards through CardPointe only' }); return; }
    if (wholeCentsRefusal(action, j, res)) return;
    req.v2station = d.station || 'device';
    const grant = j.grant; delete j.grant;
    if (action === 'settle') {
      delete j.by; if (j.context && typeof j.context === 'object') delete j.context.by;
      const ds = doors.check('card-settle', grant, req.v2station, {});
      if (!ds.ok) { send(res, 200, { ok: false, result: { status: 'error', message: ds.refused, refused: true, pin: true }, error: ds.refused }); return; }
      j.by = String((ds.who && ds.who.name) || 'the owner').slice(0, 60);
      settleLogged(res, j, req.v2station);
    }
    if (action === 'cancel') doorLog('Card reader told to stop', 'store ' + String(j.store == null ? (j.context && j.context.store) || '—' : j.store).slice(0, 8) + ' · nothing was charged', { ws: req.v2station, twin: ['Card reader cancelled by leaving the screen', 'Reader freed'] });
    if (action === 'refund' || action === 'void') {
      const cx = (j.context && typeof j.context === 'object' && !Array.isArray(j.context)) ? j.context : {};
      const dc = doors.check(action, grant, req.v2station, { orderId: typeof cx.orderId === 'string' ? cx.orderId : null, cents: j.amount, refOrders: refOrdersOf(j.ref), key: String(j.idem || '').trim().slice(0, 120) });
      if (!dc.ok) { try { cardKit().cardLog(action, req.v2station, cx, { status: 'refused', message: dc.refused }, { amount: j.amount != null ? j.amount : null, cid: cx.cid, via: 'PIN door · ref ' + String(j.ref || '').slice(0, 16) }); } catch (e) {}
        send(res, 200, { ok: false, result: { status: 'error', message: dc.refused, refused: true, pin: true }, error: dc.refused }); return; }
      req.v2tablet = true;
    }
    payCore(action, j, req, res);
  }
  /* @card @money — THE HUB'S OWN CARD DOOR */
  function payInternal(action, body) {
    return new Promise(function (resolve) {
      if (!cardsCfg.on) { resolve({ ok: false, off: true, error: 'Card payments are switched off on the hub — nothing was charged.' }); return; }
      const res = { statusCode: 0, writeHead: function (c) { this.statusCode = c; }, setHeader: function () {}, end: function (b) { let a = null; try { a = JSON.parse(String(b || '')); } catch (e) { a = null; } resolve(a || { ok: false, error: 'no answer' }); }, on: function () {}, once: function () {} };
      const req = { headers: {}, on: function () {}, once: function () {}, socket: { remoteAddress: '127.0.0.1' }, v2station: 'the hub (billing day)' };
      try { payCore(String(action || ''), JSON.parse(JSON.stringify(body || {})), req, res); } catch (e) { resolve({ ok: false, error: String((e && e.message) || e) }); }
    });
  }
  /* @card @money — every card action from a tablet or the hub's own work */
  function payCore(action, j, req, res) {
    /* @card — A TABLET NEVER HOLDS A CARD TOKEN */
    const ctx = j.context = (j.context && typeof j.context === 'object' && !Array.isArray(j.context)) ? j.context : {};
    const named = [j.token, ctx.token].filter(function (t) { return t != null && t !== ''; });
    if (named.some(function (t) { return !cardsM.cardIdOf(t); })) { send(res, 400, { ok: false, error: 'A tablet never holds a card token — a saved card is charged by its card id. Nothing was sent to the card.' }); return; }
    const cardId = String(ctx.cardId || (named[0] ? cardsM.cardIdOf(named[0]) : '') || '');
    delete j.token; delete ctx.token;
    if (action === 'frame-save') { frameSave(j, ctx, req, res); return; }
    /* @card */
    if (action === 'status') { const envS = opts.env || process.env; send(res, 200, { ok: true, on: true, cardpointe: cardKit().cpConfigured(), site: envS.DCPOS_CARDPOINTE_SITE || null, env: String(envS.DCPOS_CARDPOINTE_ENV || 'uat').toLowerCase() }); return; }
    /* @card — a saved card is never "saved" again */
    if (cardId && action === 'save-card') { send(res, 400, { ok: false, error: 'That card is already on file — nothing was saved again.' }); return; }
    if (cardId) {
      const face = cardsFold().byId.get(cardId);
      if (face && face.removed) { vault.erase(cardId); send(res, 200, { ok: false, error: 'That card was removed from file — nothing was charged. Take the card another way.' }); return; }
      const vr = vault.get(cardId);
      if (!vr) { send(res, 200, { ok: false, error: 'That saved card is not in the hub\'s vault (removed, or never copied from the older system) — nothing was charged. Take the card another way.' }); return; }
      j.token = vr.token; ctx.cardId = cardId;
      if (face && face.expAt && face.exp) { ctx.exp = String(face.exp).replace(/\D/g, '').slice(0, 4); ctx.expiry = ctx.exp; }
      if (!ctx.exp && !ctx.expiry) { ctx.exp = vr.exp; ctx.expiry = vr.exp; }
      if (j.store == null && ctx.store == null && vr.store) ctx.store = vr.store;
    }
    if (action === 'refund' || action === 'void' || action === 'inquire') { const no = cardRefRefusal(action, j); if (no) { if (action !== 'inquire') cardKit().cardLog(action, req.v2station || 'device', ctx, { status: 'refused', message: no }, { amount: j.amount != null ? j.amount : null, cid: ctx.cid, via: 'ref ' + String(j.ref || '').slice(0, 24) }); send(res, 200, { ok: false, result: { status: 'error', message: no, refused: true }, error: no }); return; } }   /* @card */
    if (req.v2tablet && (action === 'refund' || action === 'void')) {
      const ref0 = String(j.ref || '').trim(), back = action === 'refund' ? Math.round(Number(j.amount) || 0) : moneyNow().payments.filter(function (p) { return p.method === 'card' && p.cp && String(p.cp.retref || '') === ref0 && !p.voided; }).reduce(function (s, p) { return s + p.cents - (p.refunded || 0); }, 0);
      doors.noteRefund(req.v2station, back, String(j.idem || '').trim() || (action + '|' + ref0 + '|' + back));
    }
    if (action === 'void' || action === 'refund') unheardIsUnknown(action, res);   /* @card */
    if (action === 'void' && voidByKey(j, req, res)) return;   /* @card */
    if (action === 'refund' || (action === 'charge' && ctx.entry === 'keyed')) cardLogAfter(action === 'refund' ? 'refund' : 'keyed', j, ctx, req, res);   /* @card */
    if (action === 'save-card' || (action === 'verify' && j.present && !cardId)) res.__cardFilter = vaultIn(ctx);
    if (CARD_WORK[action]) { const back = action === 'refund' || action === 'void'; work.untilAnswered(back ? 'refund' : 'card', res, back ? ((action === 'void' ? 'a void' : '$' + (Math.round(Number(j.amount) || 0) / 100).toFixed(2)) + (ctx.orderId ? ' on ticket ' + String(ctx.orderId).slice(0, 40) : '')) : '', back); }
    cardKit().payAction(action, j, req, res);
  }
  /* @sms @switch @hub — the hub's own texts */
  function smsInternal(to, body, kind, custId, orderIds) { if (!sms.on) return Promise.resolve({ ok: false, off: true, refused: SMS_OFF }); if (!(sms.sid && sms.token && sms.from)) return Promise.resolve({ ok: false, error: 'Twilio is not set up on the hub' });
    const t10 = String(to || '').replace(/[^0-9]/g, '').slice(-10), b = String(body || '').slice(0, 1000); if (t10.length !== 10 || !b) return Promise.resolve({ ok: false, error: 'a text needs a 10-digit number and words' });
    const keep = !!HOURS_KINDS[kind] && !!custId;
    return gatedOut(t10, b, keep ? kind : 'auto', keep ? String(custId).slice(0, 64) : null, keep ? orderIds : null); }
  const armed = {}, timedJobs = {};
  /* @hub @watchdog */
  function timed(name, fn, periodMs) {
    if (!Object.prototype.hasOwnProperty.call(TIMERS, name)) throw new Error('the timer "' + name + '" is not in the hub\'s registry (TIMERS, hub/server.js) — add it there so the heartbeat watches it');
    const def = TIMERS[name], period = Number(periodMs) || def.every || 60000, quiet = period < 60000; armed[name] = { every: period };
    const failed = function (e) { if (!def.self) beat(name, { error: OBS.scrub(e) }, quiet); console.log('  ⚠ the hub\'s timer for ' + (def.what || name) + ' stopped: ' + OBS.scrub(e)); stepFailed('the timer for ' + (def.what || name), e, !!def.money); };
    const job = function () {
      let r; try { r = fn(); } catch (e) { failed(e); return; }
      if (r && typeof r.then === 'function') { r.then(function () { if (!def.self) beat(name, 'ran', quiet); }, failed); return; }
      if (!def.self) beat(name, 'ran', quiet);
    };
    timedJobs[name] = job; return job;
  }
  const services = require('./services').servicesFor(hub, { work: work, textsOn: function () { return !!sms.on || !(opts.env || process.env).DCPOS_V2_SMS_STOPPED; }  , env: opts.env || process.env, dataDir: opts.dataDir || process.env.DCPOS_V2_DATA || (opts.db ? path.dirname(opts.db) : null), send: send, now: opts.now, sendText: smsInternal, retryText: function (w) { return smsRetry(w); }  , retryKept: function (w) { return smsKept(w); }  , stationTrust: function (st, at) { return hub.stationTrust(st, at); }, notify: hubNotify  ,
    onFault: function (where, e) { stepFailed(where, e, false); },
    journalDir: opts.dataDir ? path.join(opts.dataDir, 'hub-services') : (opts.db ? opts.db + '.services' : null) });
  const autoTimer = (services.automation.on || services.automation.shop()) && !opts.noTimer ? every(timed('automation', function () { return services.automation.tick(); }), TIMERS.automation.every, 0) : null;
  const PHOTO_DIR = opts.photoDir || path.join(opts.dataDir || process.env.DCPOS_V2_DATA || (opts.db ? path.dirname(opts.db) : require('os').tmpdir()), 'photos');
  const V1_PHOTO_DIR = opts.v1PhotoDir !== undefined ? opts.v1PhotoDir : (process.env.DCPOS_V2_V1_PHOTOS || '');
  const BOARD_DIR = path.join(path.dirname(PHOTO_DIR), 'files'), BOARD_FILE_MAX = 5 * 1024 * 1024, supportA = require('../aggregates/support');
  const SHELF_DIR = path.join(path.dirname(PHOTO_DIR), 'shelf'), shelfA = require('../aggregates/shelf');
  const uploads = require('./uploadcap').capsFor({ disk: function () { return (opts.diskNow || diskNow)(); }, now: opts.now, tell: tellOnce, limits: opts.uploadLimits });
  let boardSwept = 0; const BOARD_SWEEP_MS = opts.boardSweepMs != null ? Number(opts.boardSweepMs) : 10 * 60 * 1000;
/* @storage @backup @hub — timed cleaning, the money check, backups, and the anchor of the record (src/server/06-sweeps.js) */
  /* @storage @admin — the board's files the hub no longer needs, deleted */
  function boardSweep(force) {
    const now = Date.now(); if (!force && now - boardSwept < BOARD_SWEEP_MS) return null; boardSwept = now;
    const shN = shelfSweep(now);
    let names; try { names = fs.readdirSync(BOARD_DIR).filter(function (n) { return supportA.FILE.test(n); }); } catch (e) { return null; }
    if (!names.length) return { deleted: shN };
    let sv; try { sv = hub.view('support'); } catch (e) { return null; }
    const live = new Set(), posted = new Set();
    (sv.list || []).forEach(function (t) { supportA.liveFiles(t).forEach(function (id) { live.add(id); }); (t.posts || []).forEach(function (x) { (x.files || []).forEach(function (f) { posted.add(f.id); }); }); });
    let n = 0;
    names.forEach(function (id) { let st; try { st = fs.statSync(path.join(BOARD_DIR, id)); } catch (e) { return; } const age = now - st.mtimeMs;
      if (posted.has(id) ? (!live.has(id) || age > 45 * 86400000) : age > 86400000) { try { fs.unlinkSync(path.join(BOARD_DIR, id)); n++; } catch (e) {   } } });
    return { deleted: n + shN };
  }
  /* @storage */
  function dataUrlParts(data, headRe, bad) {
    const s = String(data || ''), c = s.indexOf(',');
    if (c < 0 || c > 64) return null;
    const h = headRe.exec(s.slice(0, c)), body = s.slice(c + 1);
    return (h && body.length && !bad.test(body)) ? { type: h[1], body: body } : null;
  }
  const FILE_HEAD = /^data:(application\/pdf|image\/png|image\/jpeg|image\/jpg);base64$/i, FILE_BAD = /[^A-Za-z0-9+\/=\r\n]/;
  const PHOTO_HEAD = /^data:image\/(jpeg|jpg|png);base64$/i, PHOTO_BAD = /[\n\r\u2028\u2029]/;
  /* @storage @admin — a file sent as a data URL */
  function fileFromData(data) {
    if (String(data || '').length > Math.ceil(BOARD_FILE_MAX * 4 / 3 * 1.05) + 200) return { error: 'too large: at most ' + Math.round(BOARD_FILE_MAX / 1048576) + ' MB' };
    const dp = dataUrlParts(data, FILE_HEAD, FILE_BAD); if (!dp) return { error: 'a PDF, PNG or JPEG file, base64' };
    const m = [null, dp.type, dp.body];
    const buf = Buffer.from(m[2], 'base64'); if (!buf.length || buf.length > BOARD_FILE_MAX) return { error: buf.length ? 'too large: at most ' + Math.round(BOARD_FILE_MAX / 1048576) + ' MB' : 'the file is empty' };
    const ext = /pdf/i.test(m[1]) ? 'pdf' : /png/i.test(m[1]) ? 'png' : 'jpg';
    if (ext === 'pdf' && buf.slice(0, 5).toString('latin1') !== '%PDF-') return { error: 'not a PDF' };
    return { buf: buf, ext: ext };
  }
  /* @storage @admin — a read file kept on the hub under a new id */
  function fileKeep(fd, shelf) { const dir = shelf ? SHELF_DIR : BOARD_DIR, id = (shelf ? 'sh_' : 'fl_') + Date.now().toString(36) + crypto.randomBytes(6).toString('hex') + '.' + fd.ext; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, id), fd.buf); return id; }
  /* @storage @admin */
  function shelfSweep(now) {
    let names; try { names = fs.readdirSync(SHELF_DIR).filter(function (n) { return shelfA.SHELF_FILE.test(n); }); } catch (e) { return 0; }
    if (!names.length) return 0;
    let shv; try { shv = hub.view('shelf'); } catch (e) { return 0; }
    const live = new Set(shelfA.shelfFiles(shv)), named = new Set((shv.list || []).map(function (it) { return it.fileId; }));
    let n = 0;
    names.forEach(function (id) { if (live.has(id)) return; let st; try { st = fs.statSync(path.join(SHELF_DIR, id)); } catch (e) { return; }
      if (named.has(id) || now - st.mtimeMs > 86400000) { try { fs.unlinkSync(path.join(SHELF_DIR, id)); n++; } catch (e) {   } } });
    return n;
  }
  /* @garment @storage */
  const photoLedger = require('./photometa').ledgerFor({ dataDir: path.dirname(PHOTO_DIR), photoDir: PHOTO_DIR, send: send, reqKeyOk: adminOk, keyErr: function () { return 'an operator key is required'; } });
  const mail = require('./mail').mailFor({ env: opts.env || process.env, send: send, tls: opts.tls, https: opts.mailHttps });
  ['post', 'send'].forEach(function (k) { const f = mail[k]; mail[k] = function () { return work.during('mail', f.apply(mail, arguments)); }; });
  /* @card @portal */
  const links = require('./links').linksFor({ work: work, hub: hub, send: send, dataDir: CARD_DATA, env: opts.env || process.env, cardsOn: function () { return !!cardsCfg.on; }, vault: vault, cardKit: cardKit, cardsFold: cardsFold,
    /* @sms @permission */
    textDoor: function (d, cid, to10, dry) {
      if (!d) return 'not sent: this device is not enrolled at the hub';
      if (String(to10).length !== 10 || !textOnFile(String(to10))) return 'not sent: that number is not on file for a customer yet (a link is texted only to a customer\'s own number)';
      if (doors.textsThisHour(d.station) >= doors.TEXT_CAP_PER_HOUR) return 'not sent: this tablet sent ' + doors.TEXT_CAP_PER_HOUR + ' texts this hour — the hub texts no more links from it this hour (e-mail the link, or wait)';
      if (!dry) { doors.noteSingle(d.station); doors.noteTexts(d.station, 1); } return null; },
    /* @email @permission */
    emailDoor: function (d, cid, addr) {
      if (!d) return 'not sent: this device is not enrolled at the hub';
      if (emailNotOnFile({ to: [String(addr || '').trim()] }, savedAddrs())) return 'not sent: that address is not on file for a customer yet (a link is e-mailed only to a customer\'s own address)';
      if (doors.emailsThisHour(d.station) >= doors.EMAIL_CAP_PER_HOUR) return 'not sent: this tablet sent ' + doors.EMAIL_CAP_PER_HOUR + ' e-mails this hour — the hub e-mails no more links from it this hour (text the link, or wait)';
      doors.noteEmail(d.station); return null; },
    payState: function (lk) { return cardKit().idemLook('paylink|' + lk).state; },
    record: services.record, recordBatch: services.recordBatch, held: services.held, reoffer: services.reoffer, smsOn: function () { return !!(sms.on && sms.sid && sms.token && sms.from); }, optedOut: function (ph) { return gate.optedOut(ph); },
    textOut: function (to10, body, kind, custId) { if (!sms.on) return Promise.resolve({ ok: false, off: true, error: 'texting is switched off on the hub — nothing was sent' }); if (String(to10 || '').length !== 10) return Promise.resolve({ ok: false, error: 'a text needs a 10-digit number' }); return gatedOut(to10, String(body || '').slice(0, 1000), String(kind || 'link').slice(0, 32), custId ? String(custId).slice(0, 64) : null); },
    mail: mail, trackRateOk: function (req) { return services.kit.trackRateOk(req); }, notify: hubNotify, now: opts.now, carryDelayMs: opts.linkCarryMs, logged: doorLog  ,
    onFault: function (where, e, money) { stepFailed(where, e, money !== false); } });    
  /* @card @money @sync */
  (function (rcv0) { hub.receive = function (b) { const r = rcv0.apply(hub, arguments); try { links.afterReceive(b, r); } catch (e) { console.log('  💳 the carry of a card link stopped: ' + ((e && e.message) || e)); stepFailed('the card link look after a tablet\'s records landed', e, true); } return r; }; })(hub.receive);
  (function (rcv1) { hub.receive = function (b) { const r = rcv1.apply(hub, arguments); try { if (b && Array.isArray(b.events) && b.events.some(function (e) { return e && (e.type === 'support.printed' || e.type === 'support.resolved'); })) setImmediate(function () { try { boardSweep(true); } catch (e) {   } }); } catch (e) {   } return r; }; })(hub.receive);
  /* @card @money — every 2 minutes with cards ON */
  const linkTimer = cardsCfg.on && !opts.noTimer ? every(timed('links', function () { links.tick(); }), TIMERS.links.every, TIMER_TURNS.links, true) : null;    
  /* @card @money @error */
  function moneyCheckFailed(label, why, r, again) {
    const found = r && r.found ? Number(r.found) || 0 : 0, mailFailed = !!(r && r.emailError && found);
    if (r && r.ok !== false && !r.emailError && r.pullErrors) { stepFailed(label + ' (days not read)', why, false, 'The ' + label + ' ran, but CardPointe did not answer for ' + r.pullErrors + ' of the days it reads (the last week\'s settlements). What it could read was checked; tomorrow\'s check reads the whole week again. If this comes back every day, call the card company. The steps are below.'); return; }
    stepFailed(label, why, true, 'The ' + label + ' ' + (mailFailed ? 'found ' + found + ' item' + (found === 1 ? '' : 's') + ' for the owner but could not e-mail ' + (found === 1 ? 'it' : 'them') : 'could not finish') + ': ' + OBS.scrub(why) + '. ' + again + ' Until then nobody is warned of what it watches. The steps are below.');
  }
  /* @hub @fact */
  function readingsNow() { return hub.readings; }
  const dupAlarm = require('./dupalarm').alarmFor({ dataDir: path.dirname(PHOTO_DIR), events: readingsNow, mail: mail, now: opts.now, logged: doorLog  ,
    onFault: function (where, why, r) { moneyCheckFailed('7 PM duplicate-charge check', why, r, 'It tries again every 10 minutes until midnight.'); } });
  const funding = require('./funding').fundingFor({ env: opts.env || process.env, dataDir: path.dirname(PHOTO_DIR), events: readingsNow, mail: mail, send: send, http: opts.fundHttp, https: opts.fundHttps, logged: doorLog  ,
    onFault: function (where, why, r) { moneyCheckFailed('7 AM card settlement check', why, r, r && r.found && !r.emailed ? 'It tries again every 10 minutes inside the 7 AM hour.' : 'It does not try again until tomorrow at 7 AM.'); } });
  const drop = require('./dropbox').dropFor({ env: opts.env || process.env, send: send, events: readingsNow, record: services.record });
  const setup = require('./setupcodes').setupFor({ dataDir: path.dirname(PHOTO_DIR), hub: hub, send: send, logged: doorLog  , notify: hubNotify   });
  const holds = require('./reserve').holdsFor({ now: opts.now, env: opts.env || process.env });
  const mint = require('./mint').mintFor({ dataDir: path.dirname(PHOTO_DIR), since: function (p) { return hub.readings.ofTypes(require('./mint').TYPES, p); }, head: function () { return hub.head; }, epoch: function () { return hub.epoch; }, deviceOf: hub.allowedDevice, send: send, now: opts.now });
  const backups = require('./backups').backupsFor({ dir: path.join(path.dirname(PHOTO_DIR), 'backups'), hub: hub });
  /* @backup @hub — the off-site leg */
  /* @backup @error */
  function offsiteFailed(step, x) {
    x = x || {}; const day = OBS.dayOf(Date.now()), why = OBS.scrub(x.error);
    if (step === 'copy') {
      tellOnce({ key: 'offsite:' + day, kind: 'offsite', note: 'The off-site copy of the hub (the encrypted copy the shop PC pulls each night) was not written: ' + why + '. The hub tries again within the hour.' });
      if (x.streak >= 2) tellOnce({ key: 'offsite-failing:' + day, kind: 'offsite-failing', note: 'The off-site copy of the hub has failed ' + x.streak + ' times in a row (' + why + '). Until it works no fresh copy of the shop leaves the server — if the server were lost, the newest work would be lost with it. A person should look today. The steps are below.' });
    } else if (step === 'restore-check') tellOnce({ key: 'restore-check:' + day, kind: 'restore-check', note: 'The weekly restore check FAILED: the newest off-site copy could not be restored and proven to be the shop\'s own (' + why + '). A copy that cannot be restored is not a backup. A person should look today. The steps are below.' });
    else if (step === 'no-key') tellOnce({ key: 'offsite:no-key:' + day, kind: 'offsite', note: 'No copy of the hub leaves the server: the backup key (DCPOS_V2_BACKUP_KEY) is not set in dcpos.env. The steps are below.' });
    else if (step === 'not-collected') tellOnce({ key: 'offsite-not-collected:' + Math.floor((Number(x.at) || 0) / 86400000), kind: 'offsite-not-collected', note: 'The locked copies of the shop have not been collected for ' + x.days + ' days: the office computer that takes them away from the server is off, asleep or signed out. Nothing is lost while the server is well, but the newest copy kept anywhere else is ' + x.days + ' days old. The steps are below.' });
    else if (step === 'photos') tellOnce({ key: 'offsite:photos:' + day, kind: 'offsite', note: (Number(x.failed) || 0) + ' garment photo(s) could not be copied for the off-site backup (' + why + '). The hub tries again in 10 minutes.' });
  }
  const offsite = require('./offsite').offsiteFor({ dataDir: path.dirname(PHOTO_DIR), dbFile: opts.db || null, photoDir: PHOTO_DIR, store: store, hub: hub, env: opts.env || process.env, now: opts.now, alert: offsiteFailed, limits: opts.offsiteLimits   });
  const chain = require('./chain').chainFor({ dataDir: path.dirname(PHOTO_DIR), files: chainFilesFor(path.dirname(PHOTO_DIR), opts.dataDir ? path.join(opts.dataDir, 'hub-services') : (opts.db ? opts.db + '.services' : null)) });
  let chainLast = null;
  try { const jr = services.rotateJournal(function (from, to) { const rel = function (p) { return path.relative(path.dirname(PHOTO_DIR), p).split(path.sep).join('/'); }; return chain.rotate(rel(from), rel(to)); }, opts.journalAsideBytes); if (jr && jr.asideTo) console.log('  🗄 the hub\'s own journal set aside as ' + jr.asideTo + ' (' + jr.facts + ' facts the hub holds, ' + jr.bytes + ' bytes)'); } catch (e) { console.error('  the hub\'s own journal could not be set aside: ' + e.message); }
  /* @backup @audit @hub — every 10 minutes */
  function backupTick(now) {
    now = now || Date.now(); const out = {};
    if (!chainLast || now - chainLast.at >= 3600e3) sealNow(now); out.chain = chainLast;
    const snap = Promise.resolve(backups.tick(now)).then(function (n) { out.snapshot = n; }, function () { out.snapshot = null; });
    const lookFailed = function (e) { console.error('  ⚠ backup: ' + ((e && e.message) || e)); stepFailed('the off-site copy\'s 10-minute look', e, false); return snap.then(function () { return out; }); };
    let off; try { off = offsite.tick(now); } catch (e) { return Promise.resolve(lookFailed(e)); }
    return Promise.resolve(off).then(function (r) { out.offsite = r; return snap.then(function () { return out; }); }, lookFailed);
  }
  let snapFails = 0;
  /* @backup @error */
  function snapshotFailed(err) {
    snapFails++; const day = OBS.dayOf(Date.now()), why = OBS.scrub(err);
    tellOnce({ key: 'backup:' + day, kind: 'backup', note: 'The hourly snapshot of every fact on the hub failed: ' + why + '. The hub tries again in 10 minutes; every tablet still holds its own copy.' });
    if (snapFails >= 2) tellOnce({ key: 'backup-failing:' + day, kind: 'backup-failing', note: 'The hourly snapshot of the hub has failed ' + snapFails + ' times in a row (' + why + ') — new work is in no snapshot on the server. The disk may be full. A person should look today. The steps are below.' });
  }
  /* @audit @archive */
  function sealNow(now) {
    now = now || Date.now();
    try { const s = chain.seal(), v = chain.verify(); chainLast = { at: now, ok: s.ok && v.ok, problems: s.said.concat(v.said).filter(function (l) { return /⛔|❌/.test(l); }).slice(0, 8) }; if (!chainLast.ok) console.error('  ⚠ tamper seal: ' + chainLast.problems.join(' | ')); }
    catch (e) { chainLast = { at: now, ok: false, problems: ['the seal could not run: ' + e.message] }; console.error('  ⚠ tamper seal: ' + e.message); }
    if (!chainLast.ok) tellOnce({ key: 'seal:' + OBS.dayOf(Date.now()), kind: 'seal', note: 'The tamper seal over the hub\'s own records (the card log, the error record, the tap trail) found a problem: ' + chainLast.problems.slice(0, 2).map(OBS.scrub).join(' | ') + '. A record may have been changed or cut short. The steps are below.' });
    return chainLast;
  }
  const bkTimer = opts.db && !opts.noTimer ? every(timed('backups', function () { return backupTick(); }), TIMERS.backups.every, TIMER_TURNS.backup) : null;
  /* @backup @hub */
  /* @hub @backup @permission — the state for the PUBLIC health answer */
  function publicWords(x) { if (Array.isArray(x)) return x.map(publicWords); if (!x || typeof x !== 'object') return x; const o = {};
    Object.keys(x).forEach(function (k) { if (k === 'error' || k === 'reason' || k === 'path' || k === 'file' || k === 'dir') return; o[k] = k === 'problems' && Array.isArray(x[k]) ? x[k].map(function (p) { return typeof p === 'string' ? noPaths(p) : publicWords(p); }) : publicWords(x[k]); }); return o; }  function backupHealth() { return { snapshot: backups.state(), offsite: offsite.health(), seal: chainLast ? { ok: chainLast.ok, at: chainLast.at, problems: chainLast.problems } : { ok: null } }; }
  /* @audit @archive @backup */
  const anchorMemo = { epoch: null, pos: 0, hash: '0'.repeat(64), last: null, n: 0, marks: [] };
  /* @audit @archive — the keyless tamper anchor */
  function anchor(at) {
    if (anchorMemo.epoch !== hub.epoch) { anchorMemo.epoch = hub.epoch; anchorMemo.pos = 0; anchorMemo.hash = '0'.repeat(64); anchorMemo.last = null; anchorMemo.n = 0; anchorMemo.marks = []; }
    const chainOn = function (e) { if (e.hash == null) { anchorMemo.pos = e.pos; return; } anchorMemo.hash = crypto.createHash('sha256').update(anchorMemo.hash + '\n' + e.pos + '|' + e.id + '|' + e.hash).digest('hex'); anchorMemo.pos = e.pos; anchorMemo.last = e.hash; if (++anchorMemo.n % 256 === 0) anchorMemo.marks.push({ pos: e.pos, hash: anchorMemo.hash }); };
    for (;;) { const rows = hub.hashesAfter(anchorMemo.pos, hub.head, 5000); rows.forEach(chainOn); if (rows.length < 5000) break; }
    const heads = chain.heads(), records = {};
    Object.keys(heads).forEach(function (k) { if (k !== '__sealedAt' && heads[k] && heads[k].head) records[k] = { head: heads[k].head, lines: heads[k].lines, since: heads[k].since || 0 }; });
    return { ok: true, epoch: hub.epoch, head: hub.head, headHash: anchorMemo.last, factsChain: anchorMemo.hash, factsChainAt: anchorMemo.pos, sealedAt: heads.__sealedAt || null, records: records, sealOk: chainLast ? chainLast.ok : null, at: at == null ? undefined : at, atChain: at == null ? undefined : anchorChainAt(at) };
  }
  /* @audit @archive — the running hash over the facts up to position `at`, from the nearest mark below it */
  function anchorChainAt(at) {
    if (!Number.isInteger(at) || at < 1 || at > anchorMemo.pos) return null;
    if (at === anchorMemo.pos) return anchorMemo.hash;
    const mk = anchorMemo.marks; let lo = 0, hi = mk.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (mk[mid].pos <= at) lo = mid + 1; else hi = mid; }
    const from = lo > 0 ? mk[lo - 1] : { pos: 0, hash: '0'.repeat(64) }; let h = from.hash, lastPos = from.pos;
    hub.hashesAfter(from.pos, at, 5000).forEach(function (e) { if (e.hash == null) return; h = crypto.createHash('sha256').update(h + '\n' + e.pos + '|' + e.id + '|' + e.hash).digest('hex'); lastPos = e.pos; });
    return lastPos === at ? h : null;
  }
  const errs = require('./errors').errorsFor({ dataDir: path.dirname(PHOTO_DIR), rotate: chain.rotate });
  /* @hub @station @settings — the desk's settings rows and the tablets' reports */
  const stCfg = require('./stationcfg').storeFor({ dataDir: path.dirname(PHOTO_DIR), now: opts.now, known: function (id) { const x = hub.watch().stations[id]; return !!(x && x.enrolled); },
    storeOk: function (s) { const b = hub.readings.view('pricebook'); return !!(b.stores && b.stores[s]); } });
  const trail = require('./trail').trailFor({ dataDir: path.dirname(PHOTO_DIR), rotate: chain.rotate });
  /* @storage @trail @error @permission */
  function tabletLog(station, log, write, wrote) {
    const lc = uploads.logCheck(station, log); if (!lc.ok) return { why: lc.why };
    const w0 = wrote(); try { return { out: write() }; } finally { uploads.logKept(station, log, Math.max(0, wrote() - w0)); }
  }
  /* @trail @storage */
  function tabletTrail(rows, station) { const t = tabletLog(station, 'trail', function () { return trail.trailAppend(rows, station); }, trail.wrote); return t.why ? 0 : t.out; }
  /* @hub @owner @switch */
  const ownerDoors = require('./ownerdoors').ownerDoorsFor({ work: work, dataDir: path.dirname(PHOTO_DIR), env: opts.env || process.env, doors: doors, log: doorLog, revoke: hub.revoke, stations: function () { return hub.watch().stations; }, waitMs: opts.restartWaitMs,
    cardBusy: function () { try { return cardKit().cardHeldList().some(function (x) { return x.state === 'inflight'; }); } catch (e) { return false; } }, restart: typeof opts.restart === 'function' ? opts.restart : null });
  /* @hub @station @storage */
  function cfgLogBytes() { try { return fs.statSync(path.join(path.dirname(PHOTO_DIR), 'station-config-log.jsonl')).size; } catch (e) { return 0; } }
  const qbo = require('./qbo').qbFor({ env: opts.env || process.env, dataDir: path.dirname(PHOTO_DIR), events: readingsNow, send: send, http: opts.fundHttp, https: opts.fundHttps, logged: doorLog  , alert: function (a) { hubNotify(a); }   });
  const fundTimer = mail.on && !opts.noTimer ? every(timed('settlementAlarm', function () { funding.fundAlarmTick(); }), TIMERS.settlementAlarm.every, TIMER_TURNS.alarms) : null;
  const dupTimer = mail.on && !opts.noTimer ? every(timed('dupChargeAlarm', function () { dupAlarm.dupAlarmTick(); return dupAlarm.dupAlarmCatchUp(); }), TIMERS.dupChargeAlarm.every, TIMER_TURNS.alarms) : null;
/* @hub @watchdog @card — the timed jobs, their heartbeats, and the hub's health (src/server/07-jobs.js) */
  /* @card @money @watchdog */
  const alarmBoot = (fundTimer || dupTimer) ? setTimeout(function () { try { if (fundTimer) funding.fundAlarmTick(); if (dupTimer) { dupAlarm.dupAlarmTick(); dupAlarm.dupAlarmCatchUp(); } } catch (e) { stepFailed('the money checks\' first look after the start', e, true); } }, opts.alarmBootMs || 15000) : null;
  if (!opts.noTimer || opts.openWork) { work.leftOver().forEach(function (x) { tellOnce({ key: 'work-cut-off:' + x.kind + ':' + x.at, kind: 'work-cut-off', note: x.note }); }); try { letGoHeld(); } catch (e) { stepFailed('letting go of the texts that waited when texting was stopped', e, false); } }
  const flushTimer = sms.on && !opts.noTimer ? every(timed('heldTexts', function () { return flushHeld(); }), TIMERS.heldTexts.every, 0) : null;    
  const combineTimer = sms.on && !opts.noTimer ? every(timed('readyCombine', function () { return flushHeld(null, true); }, READY_COMBINE_TICK_MS), READY_COMBINE_TICK_MS, 0) : null;        
  const jobs = require('./hubjobs').jobsFor({ work: work  , on: services.automation.on, mail: mail, dataDir: path.dirname(PHOTO_DIR), events: readingsNow, record: services.record, held: services.held, storeProblem: storeProblem, now: opts.now,
    cards: { on: !!cardsCfg.on, pay: payInternal },   /* @card — the billing day's monthly auto-charge */
    view: hub.view ? function (agg) { return hub.view(agg); } : null, tell: tellOnce });
  const jobsTimer = jobs.on && !opts.noTimer ? every(timed('jobs', function () { return jobs.tick(); }), TIMERS.jobs.every, TIMER_TURNS.jobs) : null, jobsBoot = jobsTimer ? setTimeout(timed('jobs', function () { return jobs.tick(); }), 8000) : null;
  /* @card — every 10 minutes */
  const watchCardTimer = (cardsCfg.on || cardsCfg.back) && !opts.noTimer ? every(timed('cardWatch', function () { return cardWatchTick(); }), TIMERS.cardWatch.every, TIMER_TURNS.cardWatch, true) : null;
  const sweepTimer = !opts.noTimer ? every(timed('cardSweep', function () { vault.sweep(cardsFold()); }), TIMERS.cardSweep.every, TIMER_TURNS.cardSweep, true) : null;    
  /* @hub @watchdog */
  const memWatchOn = opts.memWatch === true || (opts.memWatch !== false && String((opts.env || process.env).DCPOS_V2_MEMWATCH || '') === 'on');
  const memWatch = require('./memwatch').memwatchFor({ read: opts.memNow || undefined, notify: function (a) { hubNotify(a); }, dataDir: memWatchOn ? path.dirname(PHOTO_DIR) : null, markerDir: path.dirname(PHOTO_DIR), now: opts.now, useMachine: memWatchOn, topOther: opts.memTopOther || undefined });
  const memTimer = memWatchOn && !opts.noTimer ? every(timed('memory', function () { memWatch.tick(); }), TIMERS.memory.every, 0, true) : null;
  if (memWatchOn) memWatch.checkCeiling();
  /* @hub @watchdog */
  const osWatchOn = opts.osWatch === true || (opts.osWatch !== false && String((opts.env || process.env).DCPOS_V2_MEMWATCH || '') === 'on');
  const osWatch = require('./oswatch').oswatchFor({ dataDir: path.dirname(PHOTO_DIR), notify: function (a) { hubNotify(a); }, now: opts.now });
  const osTimer = osWatchOn && !opts.noTimer ? every(timed('osUpdates', function () { osWatch.tick(); osWatch.auditTick(); }), TIMERS.osUpdates.every, 0, true) : null;
  if (osWatchOn) { try { osWatch.tick(); osWatch.auditTick(); } catch (e) { console.log('  🐧 the updates watch could not read its log: ' + ((e && e.message) || e)); } }
  /* @hub @error @email — AN ALERT GOES OUT */
  const URGENT = ['store-unreadable', 'store-inconsistent', 'witness-lost', 'store-refusing', 'revoked-use', 'id-collision', 'card-recovered', 'card-unconfirmed', 'card-unbooked', 'paylink-billed', 'crash', 'memory-high', 'memory-critical'], mailedAt = [];
  URGENT.push.apply(URGENT, OBS.URGENT_KINDS);
  /* @hub @email @error */
  function alertMailFailed(a, why, capped) {
    const day = OBS.dayOf(Date.now());
    if (capped) { tellOnce({ key: 'alert-email:limit:' + day, kind: 'alert-email', note: 'More than 12 urgent alerts came in one hour, so the hub stopped e-mailing them to the owner for the rest of that hour (the latest: "' + String(a.kind || 'alert') + '"). Every one is on this list — something big is wrong; look now.' }); return; }
    tellOnce({ key: 'alert-email:' + day, kind: 'alert-email', note: 'The hub could not e-mail the owner about the urgent alert "' + String(a.kind || 'alert') + '" (' + OBS.scrub(why) + '). It is on this list instead. The e-mail settings may need a look. The steps are below.' });
  }
  URGENT.push('refund-volume');
  URGENT.push('store-rewound');
  URGENT.push('text-volume');
  URGENT.push('email-volume');
  URGENT.push('os-update-failed');
  URGENT.push('offsite-not-collected');
  URGENT.push('weekly-audit');
  URGENT.push('shop-files-open');
  URGENT.push('money-on-voided');
  URGENT.push('guard-fault');
  /* @hub @email @error — one urgent alert to the owner */
  function mailOwner(a) {
    const to = String((mail.kit && mail.kit.GM && mail.kit.GM.bcc) || ''); if (!mail.on || !to) return null;
    const t = Date.now(); while (mailedAt.length && t - mailedAt[0] > 3600e3) mailedAt.shift(); if (mailedAt.length >= 12) { alertMailFailed(a, null, true); return null; } mailedAt.push(t);
    const e = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    return Promise.resolve(mail.send({ to: [to], subject: '⚠ '+SHOP.SHORT+' hub: ' + String(a.kind || 'alert') + ' — a person should look today', html: '<p><b>' + e(a.kind) + '</b></p><p>' + e(a.note) + '</p>' + (function (p) { return '<p><b>What to do: ' + e(p.title) + '</b></p>' + GUIDE.stepsHtml(p, e); })(GUIDE.pageFor(a.kind))   + '<p>It is listed on a tablet: Admin → Devices → Hub alerts, until someone marks it seen.</p>' })).then(function (r) { if (r && r.ok === false && !r.off) alertMailFailed(a, r.error || 'the mail server said no'); return r; }, function (err) { alertMailFailed(a, err); return null; });
  }
  alertFan = function (a, r) {
    if (TF.LIST_ONLY_KINDS.indexOf(String(a.kind)) < 0) { try { errs.errAppend([{ ts: Number(a.ts) || Date.now(), msg: '[hub] ' + String(a.kind || 'alert') + ': ' + String(a.note || '').slice(0, 380), src: 'hub', kind: 'invariant', screen: 'hub' }], 'hub'); } catch (e) {} }
    if (r && (r.isNew || r.reopened) && URGENT.indexOf(String(a.kind)) >= 0) mailOwner(a);
  };
  alertEarly.splice(0).forEach(function (x) { alertFan(x[0], x[1]); });
  switchSummary(opts.env || process.env).problems.forEach(function (p) { hubNotify({ key: 'config:' + p.slice(0, 60), kind: 'config', note: p }); });
  const runFile = sideFile(opts, 'running.json'); startRun();
  /* @hub @watchdog @error */
  function startRun() {
    if (!runFile) return;
    let prev = null; try { prev = JSON.parse(fs.readFileSync(runFile, 'utf8')); } catch (e) { prev = null; }
    if (prev && prev.at) hubNotify({ key: 'crash:' + new Date().toLocaleDateString('en-CA', { timeZone: SHOP.TIMEZONE }), kind: 'crash', note: 'The hub stopped without closing (a crash, an out-of-memory kill or a power cut) — the run that started ' + new Date(prev.at).toLocaleString([], { timeZone: SHOP.TIMEZONE }) + ' (build ' + String(prev.build || '?').slice(0, 40) + ') — and has started again. More than one today means it keeps falling over: journalctl -u dcpos-hub -n 50.' });
    try { fs.writeFileSync(runFile, JSON.stringify({ at: Date.now(), build: BUILD, pid: process.pid })); } catch (e) {}
  }
  /* @hub @watchdog */
  function endRun() { if (runFile) { try { fs.unlinkSync(runFile); } catch (e) {} } }
  /* @hub @watchdog */
  const beatFile = sideFile(opts, 'heartbeat.json'), bootAt = Date.now(); let beats = {};
  if (beatFile) { try { beats = JSON.parse(fs.readFileSync(beatFile, 'utf8')) || {}; } catch (e) { beats = {}; } }
  /* @hub @watchdog — one run of one job */
  function beat(name, outcome, memOnly) { let s = ''; try { s = typeof outcome === 'string' ? outcome : JSON.stringify(outcome === undefined ? 'ran' : outcome); } catch (e) { s = String(outcome); }
    beats[name] = { at: Date.now(), outcome: String(s).slice(0, 300) }; if (beatFile && !memOnly) { try { fs.writeFileSync(beatFile + '.tmp', JSON.stringify(beats)); fs.renameSync(beatFile + '.tmp', beatFile); } catch (e) {} } }
  /* @hub @watchdog — a job's function that also beats */
  function beatWrap(obj, fn, name) { if (!obj || typeof obj[fn] !== 'function') return; const f0 = obj[fn];
    obj[fn] = function () { let r; try { r = f0.apply(obj, arguments); } catch (e) { beat(name, { error: String((e && e.message) || e) }); throw e; }
      if (r && typeof r.then === 'function') return r.then(function (v) { beat(name, v); return v; }, function (e) { beat(name, { error: String((e && e.message) || e) }); throw e; });
      beat(name, r); return r; }; }
  let bkHead = hub.head, bkWaitSince = null;
  /* @hub @backup @watchdog */
  function bkWaiting(t) { if (hub.head > bkHead) { if (bkWaitSince == null) bkWaitSince = t; } else bkWaitSince = null; return bkWaitSince; }
  if (backups && typeof backups.tick === 'function') { const bt0 = backups.tick; backups.tick = function () { const t0 = Number(arguments[0]) || Date.now(), h0 = hub.head; let r; try { r = bt0.apply(backups, arguments); } catch (e) { bkWaiting(t0); beat('backups', { error: String((e && e.message) || e) }); snapshotFailed(e); throw e; }
    const after = function (r) { const st = !r && typeof backups.state === 'function' ? backups.state(t0) : null;
      if (st && st.last && st.last.ok === false && st.last.at >= t0) { bkWaiting(t0); beat('backups', { error: String(st.last.error || 'the snapshot failed') }); snapshotFailed(st.last.error || 'the snapshot failed'); return r; }
      if (r) { bkHead = h0; bkWaitSince = null; if (hub.head > h0) bkWaiting(t0); snapFails = 0; }     else bkWaiting(t0); beat('backups', r || 'nothing new to keep'); return r; };
    return r && typeof r.then === 'function' ? r.then(after) : after(r); }; }
  beatWrap(services.automation, 'tick', 'automation'); beatWrap(jobs, 'tick', 'jobs'); beatWrap(funding, 'fundAlarmTick', 'settlementAlarm'); beatWrap(dupAlarm, 'dupAlarmTick', 'dupChargeAlarm');
  /* @hub @watchdog — each timer of THE ONE REGISTRY */
  function jobsNow() { const out = {}, t = Date.now(); Object.keys(TIMERS).forEach(function (k) { const b = beats[k] || null, a = armed[k] || null, on = !!a, every = a ? a.every : TIMERS[k].every;
    out[k] = { on: on, every: every, what: TIMERS[k].what, money: !!TIMERS[k].money, last: b ? b.at : null, outcome: b ? b.outcome : null, late: !!(on && t - Math.max(bootAt, b ? b.at : 0) > Math.max(3 * every, 180000)) }; }); return out; }
  /* @hub @watchdog */
  function jobsPublic(jb) { const out = {}; Object.keys(jb).forEach(function (k) { const x = jb[k]; out[k] = { on: x.on, last: x.last, late: x.late, failed: !!(x.outcome && /^\{"error":/.test(x.outcome)) }; }); return out; }
  /* @hub @watchdog */
  const watchOn = opts.watch === true;
  const watch = OBS.watchFor({ tell: tellOnce, now: opts.now, loop: opts.loop, disk: opts.diskNow || diskNow, timers: jobsNow, stallMs: opts.stallMs, deploy: function () { return memWatch.deploy(); } });
  const watchTimer = watchOn && !opts.noTimer ? every(timed('watch', function () { watch.tick(); }), TIMERS.watch.every, 0, true) : null;
  let bootInfo = null;
  /* @hub @backup @watchdog — the backups */
  function backupNow() {
    if (!bkTimer) return { on: false };
    let newest = 0; try { fs.readdirSync(backups.dir).forEach(function (n) { const m = require('./backups').NAME.exec(n); if (m) { const t = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime(); if (t > newest) newest = t; } }); } catch (e) {}
    const b = beats.backups, failed = !!(b && b.at >= bootAt && /"error"/.test(b.outcome)), t = Date.now(), w = bkWaiting(t);
    return { on: true, last: newest || null, ageMin: newest ? Math.round((t - newest) / 60000) : null, waitingMin: w == null ? null : Math.round((t - w) / 60000), behind: w != null && t - w > 2 * 3600e3, failed: failed };
  }
  /* @hub @watchdog — free space where the hub keeps its data, in MB */
  function diskNow() { if (typeof fs.statfsSync !== 'function') return null; try { const s = fs.statfsSync(path.dirname(PHOTO_DIR)); return Math.round(Number(s.bavail) * Number(s.bsize) / 1048576); } catch (e) { return null; } }
  /* @shadow @watchdog */
  function feedNow() {
    const dir = path.dirname(PHOTO_DIR); if (fs.existsSync(path.join(dir, 'SWITCHED'))) return { off: 'the copy from the older system is off after the switch' };
    let j = null; try { j = JSON.parse(fs.readFileSync(path.join(dir, 'feed-last.json'), 'utf8')); } catch (e) { return null; }
    const c = (j && j.compare) || {}, at = Date.parse(j.at || '') || null;
    return { at: j.at || null, ok: !!j.ok, differences: c.differences == null ? null : c.differences, stopped: j.stopped ? noPaths(String(j.stopped)).slice(0, 160) : null,     stillOwed: j.stillOwed == null ? null : j.stillOwed, refused: (j.refused || []).length, old: !!(at && Date.now() - at > 3 * 3600e3) };
  }
  const noPaths = function (s) { return String(s || '').replace(/[A-Za-z]:\\[^\s'"]+|\/[^\s'"]*\/[^\s'"]+/g, '…').slice(0, 200); };
  /* @hub @watchdog @backup */
  function healthNow() {
    const problems = [], warnings = [], bk = backupNow(), mb = diskNow(), fd = feedNow(), jb = jobsNow(), kinds = {};
    if (hub.storeUnreadable) problems.push('the hub store cannot be read — nothing is witnessed until an operator restores it');
    if (!hub.storeUnreadable && hub.readError) problems.push('the hub store cannot be read just now: ' + noPaths(hub.readError));
    if (hub.persistError) problems.push('the hub store refuses writes' + (hub.persistErrorSince ? ' since ' + new Date(hub.persistErrorSince).toISOString() : '') + ': ' + noPaths(hub.persistError));
    if (bk.on && bk.behind) problems.push('the backups are falling behind: facts have waited ' + bk.waitingMin + ' minutes for a snapshot and the newest is ' + (bk.ageMin == null ? 'missing' : bk.ageMin + ' minutes old'));
    if (bk.on && bk.failed) problems.push('the last backup attempt failed');
    if (mb != null && mb < 100) problems.push('the disk is nearly full: ' + mb + ' MB free');
    else if (mb != null && mb < 500) warnings.push('the disk is getting full: ' + mb + ' MB free');
    const open = alertList.list({ open: true, limit: 200 }); open.forEach(function (r) { kinds[r.kind] = (kinds[r.kind] || 0) + 1; });
    if (open.length) warnings.push(open.length + ' hub alert(s) for a person to look at (Admin → Devices)');
    if (alertList.saveError) warnings.push('the alert list could not be written to disk (kept in memory)');
    if (fd && !fd.off && (!fd.ok || fd.old)) warnings.push('the hourly compare: ' + (fd.stopped ? 'stopped' : fd.differences ? fd.differences + ' difference(s)' : !fd.ok ? 'not clean' : 'no run for 3 hours'));
    Object.keys(jb).forEach(function (k) { if (jb[k].late) warnings.push('the ' + k + ' timer has not run in 3 of its intervals'); });
    const lp = watch.loopState();
    if (lp.stallsToday >= OBS.STALLS_TO_ALERT) warnings.push('the hub froze for more than ' + Math.round(lp.stallMs / 1000) + ' s in ' + lp.stallsToday + ' minutes today (the longest ' + ((lp.worstToday ? lp.worstToday.maxMs : 0) / 1000).toFixed(1) + ' s) — no tablet is answered while it is frozen');
    if (bootInfo && bootInfo.slow) warnings.push('the hub took ' + (bootInfo.ms / 1000).toFixed(1) + ' s to start — over ' + Math.round(bootInfo.share * 100) + '% of the ' + Math.round(bootInfo.windowMs / 1000) + ' s a deploy waits for a new build');
    const mem = opts.memNow ? opts.memNow() : memNow(), mj = memWatch.judge(mem);
    const dep = memWatch.deploy(); if (dep) warnings.push('a deploy is running (build ' + (dep.rev || '?') + ', since ' + new Date(dep.at).toLocaleTimeString('en-US', { timeZone: SHOP.TIMEZONE, hour: 'numeric', minute: '2-digit' }) + '): the server\'s memory is shown but not judged until it ends — the hub\'s own memory still is');
    if (mj.pct >= 70) warnings.push(require('./memwatch').memoryWords(mem, mj) + ' (alerts at 70, 80 and 90%)');
    return { ok: problems.length === 0, live: true, build: servedBuild(), epoch: hub.epoch, head: hub.head, storeUnreadable: hub.storeUnreadable || null,
      store: { writable: !hub.persistError && !hub.storeUnreadable, refusingSince: hub.persistErrorSince || null }, backup: bk, diskFreeMB: mb, loop: lp, boot: bootInfo, memory: Object.assign({}, mem, { pct: mj.pct, by: mj.by, watch: memWatch.state() }), alerts: { open: open.length, kinds: kinds }, feed: fd, jobs: jobsPublic(jb), problems: problems, warnings: warnings };
  }
  /* @hub @watchdog — the hub's own memory */
  function memNow() { return require('./memwatch').readNow(); }
  /* @shadow @switch */
  function feedClosedHub() { return fs.existsSync(path.join(path.dirname(PHOTO_DIR), 'SWITCHED')) ? 'this system is the shop (the switch marker is there) — the copy from the older system is closed' : services.automation.on ? 'this system is the shop (the automatic work is on) — the copy from the older system is closed' : null; }
/* @hub @permission @sync — who may use which address, and the first part of the list of addresses (src/server/08-routes-1.js) */
  /* @hub @permission — THE ONE AUTH CHECK */
  function authorize(r, req, res, j) {
    if (r.auth === 'none' || r.auth === 'own') return { who: null };
    if (r.auth === 'operator') { if (adminOk(req)) return { who: { station: 'operator' } }; send(res, 403, { refused: 'an operator key is required' }); return null; }
    let d = null, tk = null;
    if (r.auth === 'device|operator' && adminOk(req)) d = { station: 'operator' };
    else if (r.key === 'header') { const lt = String(req.headers['x-dcpos-token'] || ''); tk = lt; d = lt ? doorDevice(r, lt) : null; }
    else { tk = j ? j[r.key || 'token'] : undefined; d = doorDevice(r, tk); }
    if (d) return { who: d };
    const no = (tk && hub.handInDevice(tk)) ? RESCUE_REFUSED : (r.refuse || DEVICE_REFUSED); send(res, no[0], no[1]); return null;
  }
  const DEVICE_REFUSED = [403, { refused: 'this device is not enrolled at the hub' }];
  const RESCUE_REFUSED = [403, { refused: 'this tablet is connected only to hand in its offline work (a reconnect code) — once it has handed everything in, connect it properly (Admin → Devices → 📱 Set up a phone, or the operator) for everything else' }];
  /* @hub @permission @sync */
  function doorDevice(r, tok) { return r.rescue ? hub.handInDevice(tok) : hub.allowedDevice(tok); }
  /* @hub — does door r answer this method and path */
  function doorMatches(r, method, url) {
    if (r.method !== 'ANY' && r.method !== method) return false;
    return (r.path != null && [].concat(r.path).indexOf(url) >= 0) || (r.prefix != null && [].concat(r.prefix).some(function (p) { return url.indexOf(p) === 0; })) || (typeof r.match === 'function' && r.match(url));
  }
  /* @hub @permission — a door that takes a JSON body */
  function bodyDoor(r, url, req, res) {
    frontDoor(req, res, url).then(function (b) {
      if (b.answered) return;
      const j = b.json;
      if (b.bad || !j || typeof j !== 'object' || Array.isArray(j)) { const mb = { refused: 'malformed: the body is not a JSON object' }; if (!b.aborted) syncRefusedEarly(url, req, mb);   send(res, 400, mb); return; }
      const ok = authorize(r, req, res, j); if (!ok) return;
      r.handler(url, req, res, j, ok.who);
    }).catch(function (e) { try { send(res, 500, { refused: 'hub error: ' + String((e && e.message) || e) }); } catch (_) {} });
  }
  /* @hub @permission — no door of the table answers */
  function unknownRoute(req, res) { if (req.method === 'GET' || req.method === 'HEAD') { req.resume(); send(res, 404, { refused: 'no such route' }); } else refuseEarly(req, res, 404, { refused: 'no such route' }); }
  const ROUTES = [
    { method: 'POST', prefix: '/api/dropbox/', auth: 'own', passOn: true, judge: 'the drop box\'s own key (hub/dropbox.js)', handler: function (url, req, res) { return drop.dropRoute(url, req, res) !== false; } },
    { method: 'POST', path: '/api/mint', auth: 'own', passOn: true, judge: 'the mint: a tablet\'s own key in x-dcpos-key, never a rescue key (hub/mint.js)', handler: function (url, req, res) { return mint.mintRoute(url, req, res) !== false; } },
    { method: 'GET', path: '/api/qb/callback', auth: 'own', judge: 'QuickBooks: the state the one-time connect handed Intuit (hub/qbo.js)', handler: function (url, req, res) { qbo.qbRoute(String(req.url), req, res); return; } },
    { method: 'GET', path: '/api/sms/lookup', auth: 'device', key: 'header', refuse: [401, { ok: false, error: 'this device is not enrolled at the hub' }], handler: function (url, req, res) { lookupRoute(String(req.url || ''), res); return; } },
    { method: 'ANY', prefix: ['/api/cardlink/', '/api/paylink/'], auth: 'own', passOn: true, judge: 'the card and pay links: a customer\'s link, and a tablet\'s key for the pending lists (hub/links.js)', handler: function (url, req, res) { return !!links.route(String(req.url || ''), req, res); } },   /* @card @portal */
    { method: 'ANY', prefix: '/api/', auth: 'own', passOn: true, judge: 'the website\'s doors, each behind its switch; Twilio\'s signature on texts in (hub/services.js)', handler: function (url, req, res) { return !!services.route(url, req, res); } },
    { method: 'GET', path: ['/v2/health', '/api/health'], auth: 'none', handler: function (url, req, res) { const h = healthNow(); h.hangups = hangups; h.reloadAt = RELOAD.at || 0; h.backup = Object.assign({}, h.backup, publicWords(backupHealth()));     send(res, h.ok ? 200 : 503, h); return; } },
    { method: 'GET', path: '/v2/health/live', auth: 'none', handler: function (url, req, res) { send(res, 200, { ok: true, live: true, build: servedBuild(), epoch: hub.epoch, head: hub.head, storeUnreadable: !!hub.storeUnreadable }); return; } },
    { method: 'GET', path: '/v2/anchor', auth: 'none', handler: function (url, req, res) { const qa = /[?&]at=(\d{1,12})(?:&|$)/.exec(String(req.url || '')); send(res, 200, anchor(qa ? Number(qa[1]) : null)); return; } },   /* @audit — the keyless witness head */
    { method: 'GET', path: '/v2/admin/photos/stats', auth: 'operator', handler: function (url, req, res) { photoLedger.photoStatsRoute('/api/photos/stats', req, res); return; } },   /* @garment */
    { method: 'GET', path: '/station', prefix: '/station/', auth: 'none', handler: function (url, req, res) {
      const name = url === '/station' || url === '/station/' ? 'index.html' : url.slice('/station/'.length);
      if (!Object.prototype.hasOwnProperty.call(STATION_FILES, name)) { send(res, 404, { refused: 'no such station file' }); return; }
      const b0 = BUILD_SET.indexOf(name) >= 0 ? servedBuild() : '', h0 = b0 ? stationBuild() : '';
      if (b0 && h0) {
        wireOf(name, b0, h0, function (err, w) {
          if (err) { if (err.code === 503) send(res, 503, { refused: 'the station is being updated this moment — try again' }); else send(res, 404, { refused: 'no such station file' }); return; }
          stationSendWire(req, res, name, w, { 'x-dcpos-build': b0 });
        });
        return;
      }
      fs.readFile(path.join(stationDir, name), function (err, buf) {
        if (err) { send(res, 404, { refused: 'no such station file' }); return; }
        if (b0) { if (h0 && stationBuild() !== h0) { send(res, 503, { refused: 'the station is being updated this moment — try again' }); return; } }
        buf = stationFile(name, buf, b0);
        stationSend(req, res, name, buf, b0 ? { 'x-dcpos-build': b0 } : null);
      });
      return;
    } },
    /* @scan @hub */
    { method: 'GET', match: function (url) { return Object.prototype.hasOwnProperty.call(SCANNER_FILES, url); }, auth: 'none', handler: function (url, req, res) {
      fs.readFile(path.join(STATION_DIR, SCANNER_FILES[url]), function (err, buf) {
        if (err) { send(res, 404, { refused: 'no such station file' }); return; }
        res.writeHead(200, Object.assign({ 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'max-age=86400', 'content-length': buf.length }, STATION_HEADERS)); res.end(buf);
      });
      return;
    } },
    { method: 'GET', match: function (url) { return Object.prototype.hasOwnProperty.call(PUBLIC_FILES, url.slice(1)); }, auth: 'none', handler: function (url, req, res) {
      const pname = url.slice(1);
      fs.readFile(path.join(PUBLIC_DIR, pname), function (err, buf) {
        if (err) { send(res, 404, { refused: 'no such page' }); return; }
        if (/\.html$/.test(pname)) buf = pages.fill(buf, storesNow());    
        res.writeHead(200, Object.assign({ 'content-type': PUBLIC_FILES[pname], 'cache-control': 'no-store', 'content-length': buf.length }, (pname === 'card.html' || pname === 'pay.html') ? CARD_PAGE_HEADERS : {})); res.end(buf);
      });
      return;
    } },
    { method: 'GET', path: '/v2/admin/watch', auth: 'operator', handler: function (url, req, res) { send(res, 200, hub.watch()); return; } },
    { method: 'GET', path: '/v2/admin/board', auth: 'operator', handler: function (url, req, res) {
        boardSweep(); const since = Date.now() - 14 * 86400000;
        const list = hub.view('support').list.filter(function (t) { return t.status === 'open' || (t.lastAt || t.ts) >= since; }).sort(function (a, b) { return (b.lastAt || b.ts) - (a.lastAt || a.ts); });
        const stv = function (t0) { return (t0.with || []).length ? hub.view('staff') : null; }, nm = function (sv, id) { const e = sv && sv.byId ? sv.byId.get(String(id)) : null; return e ? String(e.name || '').trim() || String(id) : String(id); };
        send(res, 200, { ok: true, shelf: (hub.view('shelf').live || []).map(function (it) { return { id: it.id, title: it.title, name: it.name, by: it.by, at: it.at }; }), threads: list.map(function (t) { const sv = stv(t), priv = supportA.isPrivate(t); return { id: t.id, status: t.status, to: t.to || 'owner', private: priv, people: (t.with || []).map(function (id) { return nm(sv, id); }), by: t.by, store: t.store, ws: t.ws, at: t.ts, lastAt: t.lastAt || t.ts, resolvedBy: t.resolvedBy || '',
          posts: (t.posts || []).map(function (x) { return { at: x.at, by: x.by, ws: x.ws, store: x.store, desk: x.desk, text: priv ? '(private — the words are theirs)' : x.text, shots: x.shots.length, files: priv ? [] : x.files.map(function (f) { return { name: f.name, copies: f.copies, printed: !!(t.printed && t.printed[f.id]) }; }) }; }) }; }) }); return; } },
    { method: 'POST', path: '/v2/admin/board', auth: 'operator', body: true, handler: function (url, req, res, j) {
        const desk = String(j.desk || ''), act = String(j.action || ''), by = ('Claude · ' + desk + ' desk').slice(0, 60);
        if (!/^[a-z0-9-]{1,30}$/.test(desk)) { send(res, 400, { ok: false, error: 'desk is the Claude desk\'s name (letters, digits, -)' }); return; }
        const sv = hub.view('support'), t = j.id ? sv.list.filter(function (x) { return x.id === String(j.id); })[0] : null;
        let type, key, p;
        if ((act === 'open' || act === 'reply') && String(j.text || '').length > supportA.TEXT_MAX) { send(res, 400, { ok: false, error: 'the words are ' + String(j.text || '').length + ' characters — a post takes up to ' + supportA.TEXT_MAX + '; send them as two posts (nothing was posted)' }); return; }
        if (act === 'open') { key = 'sup' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'); type = 'support.opened'; p = { id: key, text: String(j.text || ''), to: String(j.to || 'owner'), by: by, ws: 'Claude', desk: desk }; }
        else if (act === 'reply' || act === 'done') { if (!t) { send(res, 404, { ok: false, error: 'no thread ' + String(j.id || '') }); return; } key = t.id;
          if (supportA.isPrivate(t)) { send(res, 403, { ok: false, error: 'a private thread is between its people and the owner — a desk does not post on it' }); return; }
          if (act === 'reply') { type = 'support.replied'; p = { id: t.id, replyId: 'r' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), text: String(j.text || ''), by: by, ws: 'Claude', desk: desk }; }
          else { type = 'support.resolved'; p = { id: t.id, by: by }; } }
        else if (act === 'shelf-add') {
          const title = String(j.title || '').trim().slice(0, 80); if (!title) { send(res, 400, { ok: false, error: 'a title is required' }); return; }
          const fd = fileFromData(j.data); if (fd.error) { send(res, 400, { ok: false, error: fd.error }); return; }
          let fid; try { fid = fileKeep(fd, true); } catch (e) { send(res, 500, { ok: false, error: String(e.message) }); return; }
          key = 'sf' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'); type = 'shelf.added'; p = { id: key, title: title, fileId: fid, name: String(j.name || fid).slice(0, 120), by: by }; }
        else if (act === 'shelf-off') { const it = (hub.view('shelf').live || []).filter(function (x) { return x.id === String(j.id || ''); })[0];
          if (!it) { send(res, 404, { ok: false, error: 'nothing on the shelf is ' + String(j.id || '') }); return; } key = it.id; type = 'shelf.removed'; p = { id: it.id, title: it.title, by: by };
          if (it.hlc) services.observe(it.hlc); }
        else { send(res, 400, { ok: false, error: 'action is open, reply, done, shelf-add or shelf-off' }); return; }
        const why = require('../core/registry').typeDef(type).validate(p); if (why) { send(res, 400, { ok: false, error: why }); return; }
        if (t && t.lastHlc) services.observe(t.lastHlc);
        const kept = services.recordKept(type, key, p); send(res, kept ? 200 : 503, { ok: !!kept, id: key, error: kept ? undefined : 'the hub did not keep it — its store refuses writes' }); return; } },
    /* @hub @error @admin */
    { method: 'POST', path: '/v2/feed/alert', auth: 'device', body: true, handler: function (url, req, res, j, d) { if (d.station !== 'v1-shadow') { send(res, 403, { refused: 'only the copy from the older system posts the compare\'s alert' }); return; }
        hubNotify({ key: 'feed:' + String(j.key || 'compare').slice(0, 80), kind: 'compare', station: d.station, note: String(j.note || '').slice(0, 400) }); send(res, 200, { ok: true, open: alertList.openCount() }); return; } },
    { method: 'POST', path: '/v2/alerts', auth: 'device', body: true, handler: function (url, req, res, j, d) { const ok = j.op === 'seen' ? alertList.seen(String(j.key || ''), String(j.by || d.station).slice(0, 60)) : true; if (j.op === 'seen' && ok) { const ar = alertList.list({ limit: 500 }).filter(function (x) { return x.key === String(j.key || ''); })[0]; doorLog('Alert marked seen', ((ar && (ar.kind + (ar.note ? ' · ' + String(ar.note).slice(0, 160) : ''))) || String(j.key || '').slice(0, 80)) + ' · by ' + String(j.by || d.station).slice(0, 60), { ws: d.station }); }     send(res, 200, { ok: !!ok, open: alertList.openCount(), list: alertList.list({ limit: 50 }) }); return; } },
/* @hub @card @money — the rest of the list of addresses the hub answers (src/server/09-routes-2.js) */
    /* @card @money @hub @admin */
    { method: 'POST', path: '/v2/card-log', auth: 'device|operator', refuse: [403, { refused: 'an enrolled tablet or the operator key is required' }], body: true, handler: function (url, req, res, j) { const r = cardKit().cardLogRead({ status: j.status, last4: j.last4, brand: j.brand, dev: j.dev, since: j.since, limit: j.limit }); send(res, 200, { ok: true, rows: noTokens(r.rows || []), exists: !!r.exists, truncated: !!r.truncated, error: r.error }); return; } },
    { method: 'POST', path: '/v2/dupscan', auth: 'device|operator', refuse: [403, { refused: 'an enrolled tablet or the operator key is required' }], body: true, handler: function (url, req, res, j) {
      if (j.run) { Promise.resolve(dupAlarm.dupChargeAlarmRun({ dryRun: String(j.run) !== 'email', recentDays: Math.min(60, Number(j.days) || 0) || undefined })).then(function (r) { send(res, 200, r); }, function (e) { send(res, 200, { ok: false, error: String((e && e.message) || e) }); }); return; }
      const db = require('./dupalarm').v1DbFrom(hub.readings), full = dupAlarm.dupChargeScanFull(db);
      send(res, 200, { ok: true, allDuplicates: full.dupes, equalBags: full.equalBags, newLast2Days: dupAlarm.dupChargeNew(db, dupAlarm.dupAlarmState(), 2) });
    } },
    { method: 'POST', path: '/v2/receive', auth: 'own', judge: 'the hub itself: hub.receive answers an unknown, revoked or ended key with its refusal (the sync\'s own words, which the tablet reads)', body: true, handler: function (url, req, res, j) {
      if (url === '/v2/receive' && j.station === 'v1-shadow' && feedClosedHub()) { send(res, 200, { epoch: hub.epoch, refused: feedClosedHub() }); return; }
      if (url === '/v2/receive') { let rr; try { rr = hub.receive(j); } catch (e) { syncSeen('push', j.token, null); throw e; } syncSeen('push', j.token, rr);   send(res, 200, rr); return; }
    } },
    { method: 'POST', path: '/v2/setup-code', auth: 'own', door: 'setup-code', judge: 'setup.mint: a connected tablet, never a rescue key (hub/setupcodes.js); and the PIN door, which the operator\'s key stands in for', body: true, handler: function (url, req, res, j) {
        const ds = hub.allowedDevice(j.token), gs = j.grant; delete j.grant;
        if (ds && !ds.rescue && !adminOk(req)) {
          const dc = doors.check('setup-code', gs, ds.station, {}); if (!dc.ok) { send(res, 403, { ok: false, refused: true, pin: true, error: dc.refused }); return; }
          if (dc.who) j.by = dc.who.name;
        }
        setup.mint(j, res); return;
    } },
    { method: 'POST', path: '/v2/setup-claim', auth: 'none', body: true, handler: function (url, req, res, j) { setup.claim(j, req, res); return; } },
    { method: 'POST', path: '/v2/pull', auth: 'own', judge: 'the hub itself: hub.pull answers an unknown, revoked or ended key with its refusal', body: true, handler: function (url, req, res, j) { let pa; try { pa = hub.pull(j.token, j.cursor, j.epoch, j.limit, typeof j.at === 'string' ? j.at : undefined, j.info); } catch (e) { syncSeen('pull', j.token, null); throw e; } syncSeen('pull', j.token, pa);
        sendZ(req, res, 200, Object.assign(pa, { build: servedBuild(), reloadAt: RELOAD.at || 0, band: bandFor(j.token), scope: scopeFor(j.token) })); return; } },
    { method: 'POST', path: '/v2/owner/restart', auth: 'grant', door: 'hub-restart', body: true, handler: function (url, req, res, j, dr) { send(res, 200, ownerDoors.restart(j, dr)); return; } },
    { method: 'POST', path: '/v2/owner/cut-off', auth: 'grant', door: 'device-off', body: true, handler: function (url, req, res, j, dr) { send(res, 200, ownerDoors.cutOff(j, dr)); return; } },
    { method: 'POST', path: '/v2/owner/switch', auth: 'grant', door: 'switch', body: true, handler: function (url, req, res, j, dr) { send(res, 200, ownerDoors.stop(j, dr)); return; } },
    { method: 'POST', path: '/v2/customers-in', auth: 'grant', door: 'customers-in', body: true, handler: function (url, req, res, j, dr) { send(res, 200, require('./customersin').add(j, dr, { hub: hub, doors: doors, record: services.recordWhole, log: doorLog })); return; } },
    { method: 'POST', path: '/v2/customers-back', auth: 'grant', door: 'customers-in', body: true, handler: function (url, req, res, j, dr) { send(res, 200, require('./customersin').back(j, dr, { hub: hub, doors: doors, record: services.recordWhole, log: doorLog })); return; } },
    { method: 'POST', path: '/v2/reload-all', auth: 'grant', door: 'reload', body: true, handler: function (url, req, res, j, dr) {
        const rd = doors.check('reload', j.grant, dr.station, {}); if (!rd.ok) { send(res, 200, { ok: false, refused: rd.refused, error: rd.refused, pin: true, door1093: 'reload' }); return; }
        RELOAD = { at: Date.now(), by: String((rd.who && rd.who.name) || j.by || dr.station || '').slice(0, 60), note: String(j.note || '').slice(0, 200) };
        if (!saveReload()) { send(res, 500, { ok: false, error: 'the hub could not keep the request' }); return; }
        console.log('  🔄 RELOAD REQUESTED by ' + (RELOAD.by || '?') + ' — every station whose page is older than now will update on its next sync'); send(res, 200, { ok: true, at: RELOAD.at }); return;
    } },
    { method: 'POST', path: '/v2/sms', auth: 'device', door: ['text-new', 'text-many'], body: true, handler: function (url, req, res, j, d) { smsRoute(j, function (code, obj) { send(res, code, obj); }, d); return; } },
    { method: 'POST', path: '/v2/sms/broadcast', auth: 'grant', door: 'broadcast', body: true, handler: function (url, req, res, j, d) { broadcastRoute(j, function (code, obj) { send(res, code, obj); }, d); return; } },
    { method: 'POST', path: ['/v2/photo', '/v2/photo/get'], auth: 'device', body: true, handler: function (url, req, res, j, dp) {
        if (url === '/v2/photo') {
          const pd = dataUrlParts(j.data, PHOTO_HEAD, PHOTO_BAD); if (!pd) { send(res, 200, { ok: false, error: 'not a base64 image' }); return; }
          const m = [null, pd.type, pd.body];
          const ext = /png/i.test(m[1]) ? 'png' : 'jpg', id = 'ph_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9) + '.' + ext;
          const pbuf = Buffer.from(m[2], 'base64'), uc = uploads.check(dp.station, 'photo', pbuf.length);
          if (!uc.ok) { send(res, 200, { ok: false, error: uc.error, refused: uc.error, cap1095: uc.why }); return; }
          try { fs.mkdirSync(PHOTO_DIR, { recursive: true }); fs.writeFileSync(path.join(PHOTO_DIR, id), pbuf); uploads.kept(dp.station, 'photo', pbuf.length); photoLedger.photoMetaAdd(id, pbuf.length, dp.station); /* @garment */ send(res, 200, { ok: true, id: id }); } catch (e) { send(res, 500, { ok: false, error: String(e.message) }); }
          return;
        }
        const pid = path.basename(String(j.id || '')); if (!/^(ph_[a-z0-9]+|[0-9a-f]{32})\.(jpg|png)$/i.test(pid)) { send(res, 404, { ok: false, error: 'not found' }); return; }
        const tryRead = function (dirs) { const d = dirs.shift(); if (!d) { send(res, 404, { ok: false, error: 'not found' }); return; } fs.readFile(path.join(d, pid), function (err, data) { if (err) { tryRead(dirs); return; } send(res, 200, { ok: true, type: /png$/i.test(pid) ? 'image/png' : 'image/jpeg', data: data.toString('base64') }); }); };
        tryRead([PHOTO_DIR].concat(V1_PHOTO_DIR ? [V1_PHOTO_DIR] : [])); return;
    } },
    { method: 'POST', path: ['/v2/file', '/v2/file/get'], auth: 'device', body: true, handler: function (url, req, res, j, dp) {
        boardSweep();
        if (url === '/v2/file') {
          const fd = fileFromData(j.data); if (fd.error) { send(res, 200, { ok: false, error: fd.error }); return; }
          const fc = uploads.check(dp.station, 'file', fd.buf.length); if (!fc.ok) { send(res, 200, { ok: false, error: fc.error, refused: fc.error, cap1095: fc.why }); return; }
          try { const id = fileKeep(fd, j.shelf === true); uploads.kept(dp.station, 'file', fd.buf.length); send(res, 200, { ok: true, id: id, bytes: fd.buf.length }); } catch (e) { send(res, 500, { ok: false, error: String(e.message) }); }
          return;
        }
        const sid = path.basename(String(j.id || ''));
        if (shelfA.SHELF_FILE.test(sid)) {
          const on = (hub.view('shelf').live || []).filter(function (it) { return it.fileId === sid; })[0];
          try { tabletTrail([{ kind: 'board-file', what: ((on ? 'read ' : 'refused ') + sid + ' · shelf' + (on ? ' ' + on.id : '')).slice(0, 120), ws: dp.station }], dp.station); } catch (e) {   }
          if (!on) { send(res, 404, { ok: false, error: 'not found — it is not on 📄 Signs & forms (taken off, or never put on)' }); return; }
          fs.readFile(path.join(SHELF_DIR, sid), function (err, data) { if (err) { send(res, 404, { ok: false, error: 'not found — the file is not on the hub' }); return; } send(res, 200, { ok: true, type: /pdf$/.test(sid) ? 'application/pdf' : /png$/.test(sid) ? 'image/png' : 'image/jpeg', data: data.toString('base64') }); });
          return;
        }
        const fid = path.basename(String(j.id || '')); if (!supportA.FILE.test(fid)) { send(res, 404, { ok: false, error: 'not found' }); return; }
        let holder = null, fpost = null; const hlcM = require('../core/hlc');
        (hub.view('support').list || []).forEach(function (t) { (t.posts || []).forEach(function (x) { if ((x.files || []).some(function (f) { return f.id === fid; }) && (!fpost || (x.hlc && fpost.hlc && hlcM.compare(x.hlc, fpost.hlc) < 0))) { holder = t; fpost = x; } }); });
        if (!holder) { send(res, 404, { ok: false, error: 'not found — printed, its thread marked done, or never sent' }); return; }
        const to = holder.to || 'owner', stv = j.grant && pinGrants ? hub.view('staff') : null;
        let who = null; if (stv && stv.byId) { const w = stv.byId.get(String(j.grant.emp)) || null; if (w && w.active !== false && !pinGrants.door(j.grant, dp.station, w)) who = w; }
        const reports = !!(who && require('../core/staff').can(who, 'reports', stv.rolePerms));
        let sc = hub.scopeOf(dp.station); if (sc == null) { const cs = String(j.store == null ? '' : j.store); if (cs === 'all') sc = 'all'; else if (/^[1-9][0-9]?$/.test(cs)) sc = Number(cs); }
        const own = function (x) { return !!x && !!x.actor && !!who && x.actor === String(who.id); };
        const tabletPosted = holder.ws === dp.station || fpost.ws === dp.station, ticket = to === 'owner' && !holder.desk;
        const named = !!who && supportA.inThread(holder, who.id), withIds = holder.with || [];
        const mayRead = reports || to === 'all' || (ticket ? (own((holder.posts || [])[0]) || own(fpost) || (withIds.length > 0 && named)) : to === 'owner' ? false : (!!who && withIds.indexOf(String(who.id)) >= 0) || (/^claude/.test(to) ? tabletPosted : (tabletPosted || sc === 'all' || String(sc) === to.slice(6))));
        const byWho = who ? ' · ' + String(who.name || who.id).slice(0, 40) : '';
        if (!mayRead) { try { tabletTrail([{ kind: 'board-file', what: ('refused ' + fid + ' · thread ' + holder.id + byWho).slice(0, 120), ws: dp.station }], dp.station); } catch (e) {   }
          if (!who) { send(res, 404, { ok: false, need: 'pin', error: 'This file opens with a PIN typed now — the person who wrote the ticket, a person in the thread, or the owner or a manager' }); return; }
          send(res, 404, { ok: false, error: 'This file is not for ' + String(who.name || 'you') + ' — it opens for the person who wrote the ticket, the people in the thread, the store it was sent to, or the owner or a manager' }); return; }
        try { tabletTrail([{ kind: 'board-file', what: ('read ' + fid + ' · thread ' + holder.id + byWho).slice(0, 120), ws: dp.station }], dp.station); } catch (e) {   }
        fs.readFile(path.join(BOARD_DIR, fid), function (err, data) { if (err) { send(res, 404, { ok: false, error: 'not found — printed, or its thread was marked done' }); return; } send(res, 200, { ok: true, type: /pdf$/.test(fid) ? 'application/pdf' : /png$/.test(fid) ? 'image/png' : 'image/jpeg', data: data.toString('base64') }); });
        return;
    } },
    { method: 'POST', path: '/v2/dropbox/boxes', auth: 'device', body: true, handler: function (url, req, res, j) { send(res, 200, { ok: true, boxes: drop.DROPBOXES }); return; } },
    { method: 'POST', path: '/v2/reprice-check', auth: 'device', judge: 'hub/authority.js repriceWhy: the tablet\'s own re-price rule (core/detailedit.js setFixWhy) on the hub\'s floor, the person\'s un-rack right, the total it was priced from', body: true, handler: function (url, req, res, j) {
        if (!hub.view) { send(res, 200, { ok: false, refused: true, error: 'the hub cannot read its floor right now — nothing was changed; re-price later, or choose Garment card only' }); return; }
        const why = require('./authority').repriceWhy({ orderId: String(j.orderId || '').slice(0, 64), was: Number(j.was), readyAt: j.readyAt == null ? null : Number(j.readyAt), actor: String(j.actor || '').slice(0, 64) }, null, { live: function (a) { return hub.view(a); }, view: function (a) { return hub.view(a); } }, hub.view('staff'));
        send(res, 200, why ? { ok: false, refused: true, error: why } : { ok: true }); return;
    } },
    { method: 'POST', path: '/v2/reminders/run', auth: 'device', judge: 'hub/services.js remindersBy: the person named has the reports right; texting on and not stopped, an open day; what is due is the hub\'s own plan, each mark used once', body: true, handler: function (url, req, res, j) {
        send(res, 200, services.automation.remindersBy({ actor: String(j.actor || '').slice(0, 64), look: j.look === true, smsOn: !!sms.on })); return; } },
    { method: 'POST', path: ['/v2/client-error', '/v2/client-errors'], auth: 'device', body: true, handler: function (url, req, res, j, de) {
        if (url === '/v2/client-error') { const er = Array.isArray(j.rows) ? j.rows : [], tl = tabletLog(de.station, 'errors', function () { return errs.errAppend(er, de.station); }, errs.wrote), stored = tl.why ? 0 : tl.out; if (faults) { try { faults.errors(de.station, er); } catch (e) {} }
          send(res, 200, tl.why ? { ok: true, stored: 0, kept: 0, refused1095: tl.why } : { ok: true, stored: stored }); return; }
        const out = errs.errRead({ limit: Number(j.limit) || 100, since: Number(j.since) || 0 }); send(res, 200, { ok: true, total: out.total, groups: out.groups }); return;
    } },
    { method: 'POST', path: '/v2/trail', auth: 'device', body: true, handler: function (url, req, res, j, dt) {
        if (j.op === 'read') { const tr = trail.trailRead({ hsl: j.hsl, order: j.order, cid: j.cid, emp: j.emp, kind: j.kind, q: j.q, since: j.since, limit: j.limit, path: j.path === true });     send(res, 200, { ok: true, rows: tr.rows, exists: !!tr.exists, truncated: !!tr.truncated, error: tr.error }); return; }
        const tl = tabletLog(dt.station, 'trail', function () { return trail.trailAppend(Array.isArray(j.rows) ? j.rows : [], dt.station); }, trail.wrote);
        send(res, 200, tl.why ? { ok: true, kept: 0, refused1095: tl.why } : { ok: true, kept: tl.out }); return;
    } },
    { method: 'POST', path: '/v2/qb', auth: 'device|operator', door: 'qb-connect', body: true, handler: function (url, req, res, j, dq) {
        if (String(j.what) === 'connect' && !(dq && dq.station === 'operator')) { const qc = doors.check('qb-connect', j.grant, dq.station, {}); if (!qc.ok) { send(res, 200, { ok: false, refused: qc.refused, error: qc.refused, pin: true, door1093: 'qb-connect' }); return; } }
        if (String(j.what) === 'lines') {
          const okd = function (x) { return x != null && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(x)) ? String(x) : null; };
          qbo.qbLines(okd(j.start), okd(j.end)).then(function (r) { send(res, 200, r); }).catch(function (e) { send(res, 200, { ok: false, error: String((e && e.message) || e) }); }); return;
        }
        const wq = ['connect', 'status', 'pull', 'reconcile'].indexOf(String(j.what)) >= 0 ? String(j.what) : 'status', qq = [];
        ['start', 'end'].forEach(function (k) { if (j[k] != null && /^[0-9-]{10}$/.test(String(j[k]))) qq.push(k + '=' + j[k]); });
        if (qbo.qbRoute('/api/qb/' + wq + (qq.length ? '?' + qq.join('&') : ''), { method: 'GET', headers: { accept: 'application/json' } }, res) === false) send(res, 404, { refused: 'no such QuickBooks view' }); return;
    } },
    { method: 'POST', path: '/v2/funding', auth: 'device', body: true, handler: function (url, req, res, j) {
        const which = ['status', 'pull', 'reconcile', 'txreconcile'].indexOf(String(j.what)) >= 0 ? String(j.what) : 'status', qs = [];
        ['start', 'end', 'run'].forEach(function (k) { if (j[k] != null && /^[0-9a-z-]{1,12}$/i.test(String(j[k]))) qs.push(k + '=' + encodeURIComponent(String(j[k]))); });
        if (funding.fundingRoute('/api/cp/funding/' + which + (qs.length ? '?' + qs.join('&') : ''), { method: 'GET' }, res) === false) send(res, 404, { refused: 'no such funding view' }); return;
    } },
    { method: 'POST', path: '/v2/email', auth: 'device', door: ['email-new', 'email-many'], body: true, handler: function (url, req, res, j, dp) {
        if (j.op === 'verify') { mail.verify().then(function (r) { send(res, 200, r); }); return; }
        if (j && j.statement && j.custId && cardsCfg.on) { let hw = null; try { const cid0 = String(j.custId).slice(0, 64), ids = [cid0].concat(require('../core/ar').payerGroups(((hub.view ? hub.view('customers') : null) || {}).customers || [])[cid0] || []); for (let i = 0; i < ids.length && !hw; i++) { hw = cardKit().cardHeldFor(ids[i], ''); if (hw && i > 0) hw = Object.assign({}, hw, { message: 'For a customer this account pays for (or a duplicate merged into it): ' + hw.message }); } } catch (e) { hw = null; } if (hw) { send(res, 200, { ok: false, held: true, error: hw.message }); return; } }
        const saved = savedAddrs();
        const nE = require('./riskdoors').emailAddrCount(j), manyE = mail.on && doors.emailsThisHour(dp.station) + nE > doors.EMAIL_CAP_PER_HOUR;
        if (manyE) { const em = doors.check('email-many', j.grant, dp.station, {}); if (!em.ok) { send(res, 200, { ok: false, error: em.refused, pin: true, door1093: 'email-many' }); return; } }
        else if (mail.on && !j.toOwner && emailNotOnFile(j, saved)) { const ed = doors.check('email-new', j.grant, dp.station, {}); if (!ed.ok) { send(res, 200, { ok: false, error: ed.refused, pin: true, door1093: 'email-new' }); return; } }
        if (mail.on) doors.noteEmail(dp.station, nE);
        mail.route(j, res, { saved: saved, onCcOff: function (n) { try { tabletTrail([{ kind: 'email', what: 'the owner\'s Cc left off (blind copy kept) — ' + n + ' address(es), not all saved for the accountant or payroll', ws: dp.station }], dp.station); } catch (e) {   } } }); return;
    } },
    { method: 'POST', path: '/v2/station-config', auth: 'device', body: true, handler: function (url, req, res, j, dc) {
        if (j.op === 'applied' || j.op === 'diag') { const tc = tabletLog(dc.station, 'config', function () { return j.op === 'applied' ? stCfg.applied(dc.station, j) : stCfg.diag(dc.station, j.diag); }, cfgLogBytes);
          send(res, 200, tc.why ? { ok: true, kept: 0, refused1095: tc.why } : tc.out); return; }
        send(res, 200, stCfg.mine(dc.station)); return;
    } },
    { method: 'POST', path: '/v2/admin/station-config', auth: 'operator', body: true, handler: function (url, req, res, j) {
        if (j.op === 'read') { send(res, 200, stCfg.read(j.id ? String(j.id) : '')); return; }
        const sw = stCfg.want(j.id, j, j.by);
        if (sw && sw.ok) opLog('Station settings set', String(sw.id || '').slice(0, 64) + (j.want && typeof j.want === 'object' ? ' · ' + Object.keys(j.want).join(', ').slice(0, 200) : '') + (j.diag ? ' · a report asked for' : ''), j);
        send(res, 200, sw); return;
    } },
      /* @permission @hub @employee */
    { method: 'POST', path: '/v2/pin-grant', auth: 'device', rescue: true, body: true, handler: function (url, req, res, j, dg) {
        if (!pinGrants) { send(res, 200, { ok: false, refused: 'this hub checks no PINs' }); return; }
        if (j.grant) { const st0 = doorFolds().staff, who0 = (j.grant && typeof j.grant === 'object' && st0 && st0.byId) ? (st0.byId.get(String(j.grant.emp)) || null) : null; send(res, 200, pinGrants.renew(j.grant, dg.station, who0)); return; }
        const staffRules = require('../core/staff'), staffNow = hub.readings.view('staff');
        pinGrants.check(dg.station, String(j.empId || '').slice(0, 64), String(j.pin || '').slice(0, 32), staffNow, staffRules.pinHash, staffRules.pinIter)
          .then(function (r) { send(res, 200, r); }, function () { send(res, 500, { ok: false, refused: 'the PIN could not be checked' }); });
        return;
    } },
      /* @hub @sync @customer */
    { method: 'POST', path: '/v2/reserve', auth: 'device', body: true, handler: function (url, req, res, j, dr) {
        const ans = holds.act(j.cid, j.action, dr.station, j.name); send(res, ans.ok === false ? 400 : 200, ans); return;
    } },
    { method: 'POST', path: '/v2/status', auth: 'device', rescue: true, body: true, handler: function (url, req, res, j, dv) {
        if (dv.rescue) { send(res, 200, { ok: true, build: servedBuild(), you: dv.station, rescueUntil: dv.until || 0, head: hub.head }); return; }
        const envS = opts.env || process.env, w = hub.watch(), st = {};
        Object.keys(w.stations).forEach(function (k) { const x = w.stations[k]; st[k] = { enrolled: !!x.enrolled, lastPull: x.lastPull || 0, behind: x.behind || 0, facts: x.facts || 0, refusing: (x.refusedLast || 0) > 0 }; if (x.clockAt) { st[k].clockSkew = x.clockSkew || 0; st[k].clockWrong = !!x.clockWrong; } if (x.strandedOwes) { st[k].stranded = x.strandedOwes; st[k].strandedMore = !!x.strandedMore; } if (x.rescueUntil) st[k].rescueUntil = x.rescueUntil; });
        Object.keys(w.stations).forEach(function (k) { buildOf(st[k], w.stations[k]); });
        send(res, 200, { ok: true, build: servedBuild(), alerts: { open: alertList.openCount(), list: alertList.list({ limit: 50 }) }, jobs: jobsNow(), you: dv.station, rescueUntil: dv.rescue ? (dv.until || 0) : 0, band: hub.bandOf(dv.station), head: w.head, stations: st, backup: offsite.backupState() /* @backup — the Admin 💾 box */, switches: { texting: !!sms.on, twilioSet: !!(sms.sid && sms.token && sms.from), cards: !!cardsCfg.on,
          cardpointeSet: !!(envS.DCPOS_CARDPOINTE_SITE && envS.DCPOS_CARDPOINTE_MID && envS.DCPOS_CARDPOINTE_USER && envS.DCPOS_CARDPOINTE_PASS), email: !!mail.on, emailSet: mail.configured(), fundingSet: !!funding.cpFundConfigured(), quickbooksSet: !!qbo.qbConfigured(), dropboxSet: !!String(envS.DCPOS_DROPBOX_KEY || ''), automation: !!services.automation.on, publicForms: !!services.on.forms, inboundTexts: !!services.on.texts }, owner: ownerDoors.state()  , newShop: hub.view('staff').employees.length ? undefined : true   });
        return;
    } },
    { method: 'POST', path: '/v2/first-day', auth: 'device', judge: 'nobody on the hub\'s own record, and a form that is whole (core/firstday.js notWhole): after the first owner every form is refused', body: true, handler: function (url, req, res, j) {
        const day1 = require('../core/firstday'); if (hub.view('staff').employees.length) { send(res, 200, { ok: false, open: true, refused: 'This shop is already set up. Sign in with a PIN that was made for it.' }); return; }
        const why = day1.notWhole(j.facts); if (why) { send(res, 200, { ok: false, refused: 'Nothing was saved: ' + why }); return; }
        const not = services.recordWhole(j.facts.map(function (f) { return { type: f.type, key: f.key, payload: f.payload }; }));
        if (not) { send(res, 200, { ok: false, refused: not === 'disk' ? 'Nothing was saved: the hub could not write to its disk. Look at the server, then press Open the shop again.' : 'Nothing was saved: ' + not }); return; }
        send(res, 200, { ok: true, facts: j.facts.length }); return;
    } },
    { method: 'POST', prefix: '/v2/pay/', auth: 'device', key: 'access', door: ['refund', 'void', 'card-settle'], body: true, handler: function (url, req, res, j, d) { payRoute(url.slice('/v2/pay/'.length).replace(/[^a-z-]/g, ''), j, req, res, d); return; } },
      /* @card — a card taken off file */
    { method: 'POST', path: '/v2/cards/erase', auth: 'grant', door: 'card-erase', body: true, handler: function (url, req, res, j, dk) {
        const cid9 = String(j.cardId || ''); if (!/^[A-Za-z0-9_.:-]{1,64}$/.test(cid9)) { send(res, 400, { ok: false, error: 'name the card' }); return; }
        const dce = doors.check('card-erase', j.grant, dk.station, {}); if (!dce.ok) { send(res, 403, { ok: false, refused: true, pin: true, error: dce.refused, erased: false, held: vault.has(cid9) }); return; }
        send(res, 200, { ok: true, erased: vault.erase(cid9), held: vault.has(cid9) }); return;
    } },
    { method: 'POST', path: '/v2/dev/enroll', auth: 'none', devOnly: true, body: true, handler: function (url, req, res, j) {
        if (!dev) { send(res, 404, { refused: 'no such route' }); return; }
        let t = null; try { t = hub.enroll(j.station, { by: 'dev-page' }); } catch (e) { send(res, 400, { refused: String(e.message) }); return; }
        send(res, t ? 200 : 503, t ? { ok: true, station: j.station, token: t, dev: true } : { refused: 'could not save the enrolment' }); return;
    } },
/* @hub @card @backup — finding the address, answering, and closing down (src/server/10-serve.js) */
    /* @card @storage — THE SHADOW FEED'S DOOR INTO THE VAULT */
    { method: 'POST', path: '/v2/admin/cards/vault', auth: 'operator', body: true, handler: function (url, req, res, j) {
      if (url === '/v2/admin/cards/vault' && feedClosedHub()) { send(res, 409, { refused: feedClosedHub() }); return; }
      if (url === '/v2/admin/cards/vault') {
        const out = { ok: true, put: 0, erased: 0, refused: [] };
        (Array.isArray(j.put) ? j.put : []).slice(0, 20000).forEach(function (x) { if (x && vault.put(String(x.cardId || ''), { token: x.token, exp: x.exp, custId: x.custId, store: x.store })) out.put++; else out.refused.push(String((x && x.cardId) || '?').slice(0, 64)); });
        (Array.isArray(j.erase) ? j.erase : []).slice(0, 20000).forEach(function (id) { if (vault.erase(String(id || ''))) out.erased++; });
        if (out.put || out.erased || out.refused.length) opLog('Card vault copied in', out.put + ' card(s) put in · ' + out.erased + ' erased · ' + out.refused.length + ' refused (counts only — never a card)', j);
        send(res, 200, out); return;
      }
    } },
    /* @card — the hourly compare's question */
    { method: 'POST', path: '/v2/admin/cards/hashes', auth: 'operator', body: true, handler: function (url, req, res, j) { send(res, 200, { ok: true, hashes: vault.hashes(), damaged: vault.damaged() }); return; } },
    /* @backup @hub — an OPERATOR runs a backup step now */
    { method: 'POST', path: '/v2/admin/offsite', auth: 'operator', body: true, handler: function (url, req, res, j) {
        const op = String(j.op || 'state');
        if (op === 'pack' || op === 'drill') {
          (op === 'pack' ? offsite.pack() : offsite.drill()).then(function (r) { send(res, 200, r); }, function (e) { send(res, 500, { ok: false, error: String((e && e.message) || e).slice(0, 300) }); }); return;
        }
        if (op === 'seal') { send(res, 200, { ok: true, seal: sealNow() }); return; }
        send(res, 200, { ok: true, health: backupHealth(), backup: offsite.backupState() }); return;
    } },
    /* @backup @fact — RESEED */
    { method: 'POST', path: '/v2/admin/reseed', auth: 'operator', body: true, handler: function (url, req, res, j) { const rs = hub.reseed(Array.isArray(j.facts) ? j.facts : Array.isArray(j.events) ? j.events : [], { by: String(j.by || 'operator').slice(0, 80) }); if (!rs.refused && (rs.admitted || rs.held || (rs.rejected || []).length)) opLog('Facts put back (reseed)', (rs.admitted || 0) + ' admitted · ' + (rs.held || 0) + ' held · ' + ((rs.rejected || []).length) + ' refused', j); send(res, rs.refused ? 503 : 200, Object.assign({ ok: !rs.refused }, rs)); return; } },
    { method: 'POST', path: '/v2/admin/enroll', auth: 'operator', body: true, handler: function (url, req, res, j) {
        let t = null; try { t = hub.enroll(j.station, { by: j.by || 'operator', rescue: j.rescue === true }); } catch (e) { send(res, 400, { refused: String(e.message) }); return; }
        if (!t) { send(res, 503, { refused: 'the hub could not make the enrolment durable — retry' }); return; }
        if (j.by) opLog(j.rescue === true ? 'Device rescue key made' : 'Device enrolled', String(j.station) + (j.rescue === true ? ' · it hands in its offline work; nobody is switched off' : ' · a new key (any older key of that name is switched off)'), j);
        send(res, 200, Object.assign({ ok: true, station: j.station, token: t }, j.rescue === true ? { rescue: true } : {})); return;
    } },
    { method: 'POST', path: '/v2/admin/qb-forget', auth: 'operator', body: true, handler: function (url, req, res, j) { const had = qbo.qbForget(); if (had) opLog('QuickBooks link cleared', 'the hub forgot its QuickBooks company and key — the next connect may name another company', j); send(res, 200, { ok: true, cleared: had }); } },
    { method: 'POST', path: '/v2/admin/revoke', auth: 'operator', body: true, handler: function (url, req, res, j) { const n = hub.revoke(j.station); if (n) opLog('Device revoked', String(j.station || '').slice(0, 64) + ' · ' + n + ' key' + (n === 1 ? '' : 's') + ' switched off', j); send(res, 200, { ok: true, revoked: n }); } }
  ];
  const server = http.createServer(function (req, res) {
    const url = String(req.url || '').split('?')[0];
    if (url.indexOf('/api/') === 0) {

      res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-dcpos-token');
      req.setEncoding('utf8');
      if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
      if (apiStranger(req, url)) {
        if (apiUnsigned(req, res, url)) return;
        apiBody(req, res, url).then(function (b) { if (!b.answered) dispatch(apiReplay(req, b.text), res, url); }).catch(function (e) { try { send(res, 500, { ok: false, error: 'hub error: ' + String((e && e.message) || e) }); } catch (_) {} });
        return;
      }
    }
    dispatch(req, res, url);
  });
  /* @hub @permission — the door table, in its order */
  function dispatch(req, res, url) {
    for (let i = 0; i < ROUTES.length; i++) {
      const r = ROUTES[i]; if (!doorMatches(r, req.method, url)) continue;
      if (r.body) { bodyDoor(r, url, req, res); return; }
      const ok = authorize(r, req, res, null); if (!ok) return;
      const answered = r.handler(url, req, res, null, ok.who);
      if (r.passOn && answered === false) continue;
      return;
    }
    unknownRoute(req, res);
  }
  /* @hub @sync */
  server.keepAliveTimeout = 130000;
  server.headersTimeout = 135000;
  server.requestTimeout = 140000;
  return new Promise(function (resolve, reject) {
    server.once('error', function (e) { if (store && !opts.store) store.close(); reject(e); });
    server.listen(opts.port || 0, opts.host || '127.0.0.1', function () {
      const host = opts.host || '127.0.0.1', port = server.address().port;
      bootInfo = OBS.bootFor(bootStart, Date.now());
      if (bootInfo.slow) tellOnce({ key: 'boot-slow:' + OBS.dayOf(Date.now()), kind: 'boot-slow', note: OBS.sayBoot(bootInfo) });
      resolve({ url: 'http://' + host + ':' + port, port: port, work: work, hub: hub, store: store, server: server, automation: services.automation, flushHeld: flushHeld, gate: gate, mail: mail, dupAlarm: dupAlarm, funding: funding, qbo: qbo, backups: backups, offsite: offsite, chain: chain, backupTick: backupTick, sealNow: sealNow, anchor: anchor, jobs: jobs, vault: vault, cardsFold: cardsFold, reads: { texts: textsNow, orders: ordersNow, money: moneyNow, optout: optoutNow, track: services.reads.track, books: services.reads.books }  , cardPay: payInternal, cardWatch: cardWatchTick  , links: links, doorStats: function () { return Object.assign({}, inflight); }, doorTable: ROUTES  ,
        notify: hubNotify, tabletFaults: faults  , watch: watch, timers: jobsNow, runTimer: function (n) { const f = timedJobs[n]; if (f) f(); return !!f; }, boot: function () { return bootInfo; }, health: healthNow, cardKit: cardKit, cardRecovered: cardRecovered,
        close: function () { conflictsBeforeStop(); endRun(); if (alarmBoot) clearTimeout(alarmBoot); if (jobsBoot) clearTimeout(jobsBoot);
          [autoTimer, linkTimer, bkTimer, fundTimer, dupTimer, flushTimer, combineTimer, jobsTimer, sweepTimer, watchCardTimer, memTimer, osTimer, watchTimer].forEach(stopEvery);
          links.stop(); return offsite.close().then(function () { return new Promise(function (ok) {
          server.close(function () { if (store && !opts.store) store.close(); ok(); });
          if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
        }); }); } });
    });
  });
}

module.exports = { newCardId: newCardId, TIMER_TURNS: TIMER_TURNS, every: every, stopEvery: stopEvery, startHubServer: startHubServer, MAX_BODY: MAX_BODY, DOOR: DOOR, switchSummary: switchSummary, readBuild: readBuild, stationSend: stationSend, stationSendWire: stationSendWire };

if (require.main === module) {
  /* @hub @error */
  const BOOT_AT = Date.now() - Math.round(process.uptime() * 1000);
  const guard = require('./obswatch').processGuard().install(process);
  process.env.TZ = SHOP.TIMEZONE;
  const arg = function (k, d) { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const db = arg('--db', null), port = Number(arg('--port', 8790)), host = arg('--host', '127.0.0.1'), devMode = process.argv.indexOf('--dev') >= 0;
  const noTimer = process.argv.indexOf('--no-timer') >= 0;
  /* @hub @startup */
  (function () {
    const env = process.env, limit = Math.round(require('v8').getHeapStatistics().heap_size_limit / 1048576), con = typeof process.constrainedMemory === 'function' ? process.constrainedMemory() : 0;
    const mb = Math.round(Math.min(require('os').totalmem(), con > 0 ? con : Infinity) / 1048576);
    if (env.DCPOS_V2_MEMWATCH !== 'on' || env.DCPOS_V2_HEAP_SET || noTimer || typeof process.execve !== 'function' || mb * 0.75 <= limit) return;
    const want = Math.floor(mb * 0.93); console.log('  this server has ' + mb + ' MB and the hub was started with ' + limit + ' MB: starting again with ' + want + ' MB');
    try { process.execve(process.execPath, [process.execPath, '--max-old-space-size=' + want].concat(process.execArgv.filter(function (a) { return a.indexOf('--max-old-space-size') !== 0; }), process.argv.slice(1)), Object.assign({}, env, { DCPOS_V2_HEAP_SET: '1' })); } catch (e) { console.log('  ⚠ it could not start itself again: ' + e.message); }
  })();
  if (db) { const st = require('./ownerdoors').applyStopped(process.env, process.env.DCPOS_V2_DATA || path.dirname(db)), off = Object.keys(st); if (off.length) console.log('  ⏸ stopped from a tablet (Admin → Integrations turns it on again): ' + (st.unreadable ? 'the list of stopped switches cannot be read (' + st.unreadable + '), so all four are off' : off.join(', '))); }
  let stop = null;
  if (!db) { console.error('usage: node hub/server.js --db <file.db> [--port 8790] [--host 127.0.0.1] [--no-timer]   (admin key: DCPOS_V2_ADMIN_KEY)'); process.exit(2); }
  startHubServer({ db: db, port: port, host: host, dev: devMode, noTimer: noTimer, restart: process.env.INVOCATION_ID && !noTimer ? function () { if (stop) stop(); } : null, notify: function (a) { console.log('  ⚠ ' + a.kind + ': ' + (a.note || '')); },
    bootStartAt: BOOT_AT, watch: process.env.DCPOS_V2_WATCH !== 'off' })
    .then(function (s) {
      guard.attach(s.notify);
      console.log('v2 hub on ' + s.url + ' · store ' + db + ' · epoch ' + s.hub.epoch + ' · head ' + s.hub.head + (noTimer ? ' · timers off (a trial start: no backup, alarm, job or sweep runs)' : '') + (process.env.DCPOS_V2_ADMIN_KEY ? '' : ' · ⚠ no DCPOS_V2_ADMIN_KEY: operator routes closed'));
      const bt = s.boot(); if (bt) console.log('  started in ' + (bt.ms / 1000).toFixed(1) + ' s (a deploy waits ' + Math.round(bt.windowMs / 1000) + ' s; said as an alert past ' + Math.round(bt.limitMs / 1000) + ' s)');
      const sw = switchSummary(process.env); console.log('  build ' + readBuild() + ' · switches: ' + sw.line); sw.problems.forEach(function (p) { console.log('  ⚠ ' + p); });
      let going = false; stop = function () { if (going) return; going = true; s.work.close(); s.work.idle(20000).then(function (all) { if (!all) console.log('  ⚠ stopped with work still open'); return s.close(); }).then(function () { process.exit(0); }); };
      process.on('SIGTERM', stop); process.on('SIGINT', stop);
    })
    .catch(function (e) { console.error('v2 hub did not start: ' + e.message); process.exit(1); });
}
