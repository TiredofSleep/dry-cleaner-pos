#!/usr/bin/env node
/* @card @install @owner — turns on a card reader the hub runs itself. The shop's owner runs it in their own window on the server and types the keys: they are
   not shown, and go nowhere but this server and the card company. It asks the company whether each is right, charges nothing, and only then turns it on.
     /opt/dcpos/node/bin/node setup/card-reader.js                 in the folder that holds this code
     /opt/dcpos/node/bin/node setup/card-reader.js --own-machine   back to a card machine of the shop's own */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const D = '/opt/dcpos', WAIT = 30000;
const PRINT = /^[\x21-\x7e]+$/, HOSTNAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/, UAT = /(^|-)uat(-|$)/, TESTSIDE = 'That is the card company\'s TEST side, where an approval moves no money. Ask them for the live one.';
/* @input — a web address cut down to its name */
function hostOf(v) { return v.replace(/^https?:\/\//i, '').replace(/[/?#].*$/, '').toLowerCase(); }
/* @card @input — what is asked, in the owner's words: fix cuts what was pasted to what is needed, no says what is wrong with it */
const FIELDS = {
  site: { ask: 'Site name (the first word of their address, before .cardconnect.com)', fix: function (v) { return hostOf(v).replace(/\.cardconnect\.com$/, ''); }, no: function (v) { return UAT.test(v) ? TESTSIDE : HOSTNAME.test(v) ? '' : 'A site name is one word of letters and numbers.'; } },
  mid: { ask: 'Merchant ID', fix: String, no: function (v) { return /^[0-9A-Za-z]{6,16}$/.test(v) ? '' : 'A merchant ID is 6 to 16 numbers, with no spaces or dashes.'; } },
  user: { ask: 'The API user name', fix: String, no: function (v) { return PRINT.test(v) && v.indexOf(':') < 0 ? '' : 'A user name has no spaces.'; } },
  pass: { ask: 'The API password', secret: true, fix: String, no: function (v) { return v ? '' : 'Nothing was typed.'; } },
  host: { ask: 'The reader\'s web address (it ends in .cardpointe.com)', fix: hostOf, no: function (v) { const n = v.replace(/\.cardpointe\.com$/, ''); return n === v || !HOSTNAME.test(n) ? 'The address must end in .cardpointe.com: the key is sent nowhere else.' : UAT.test(n) ? TESTSIDE : ''; } },
  hsn: { ask: 'Serial number, from the label on the reader\'s back', fix: String, no: function (v) { return /^[A-Za-z0-9-]{6,40}$/.test(v) ? '' : 'A serial number is letters and numbers only.'; } },
  authkey: { ask: 'The reader\'s key', secret: true, fix: String, no: function (v) { return PRINT.test(v) ? '' : 'A key has no spaces.'; } }
};
const ACCOUNT = { site: 'DCPOS_CARDPOINTE_SITE', mid: 'DCPOS_CARDPOINTE_MID', user: 'DCPOS_CARDPOINTE_USER', pass: 'DCPOS_CARDPOINTE_PASS' }, READER = { host: 'DCPOS_CPTERM_HOST', hsn: 'DCPOS_CPTERM_HSN', authkey: 'DCPOS_CPTERM_AUTHKEY' };

/* @card — one question to the card company: it always comes back, and a key never follows to another address */
async function call(o, method, host, where, headers, body) {
  try {
    const r = await fetch((o && o.base ? o.base(host) : 'https://' + host) + where, { method: method, redirect: 'manual', headers: Object.assign({ 'content-type': 'application/json' }, headers), body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(WAIT) });
    let j = null; try { j = JSON.parse(await r.text()); } catch (e) { j = null; }
    return { status: r.status, json: j && typeof j === 'object' ? j : null, headers: r.headers };
  } catch (e) { return { status: 0, json: null, headers: new Headers() }; }
}
/* @card — an answer that is not one of the known ones, in the company's own words */
function odd(who, r) { const m = String((r.json && (r.json.errorMessage || r.json.message)) || '').replace(/[^\x20-\x7e]/g, ' ').slice(0, 120); return r.status ? who + ' gave an answer this helper does not know (' + r.status + (m ? ': ' + m : '') + ').' : who + ' did not answer. Look at the address for a typing mistake, and at the server\'s internet.'; }
/* @card — is the card account's login right, and is the account on. It reads the account's own settings and moves nothing */
async function checkAccount(a, o) {
  const r = await call(o, 'GET', a.site + '.cardconnect.com', '/cardconnect/rest/inquireMerchant/' + encodeURIComponent(a.mid), { authorization: 'Basic ' + Buffer.from(a.user + ':' + a.pass).toString('base64') });
  if (r.status === 401) return { why: 'The card company refused the user name or the password. It says the same while an account is not approved yet for live cards: if you typed them right, ask the card company whether this login is approved for production, and do not make a new password.' };
  if (r.status !== 200 || !r.json) return { why: odd('The card company', r) };
  if (String(r.json.merchid || '') !== a.mid) return { why: 'The login is right, but it does not know that merchant ID.' };
  if (!/^(true|y|yes)$/i.test(String(r.json.enabled))) return { why: 'The login is right, but the card company does not say this account is turned on. Call them.' };
  return { ok: true };
}
/* @card — does the reader answer to this key and serial number, and is it on. It says hello and lets go: no charge, no card, and never a reader in use */
async function checkReader(t, o) {
  const go = function (what, sess, more) { return call(o, 'POST', t.host, '/api/v2/' + what, Object.assign({ authorization: t.authkey }, sess ? { 'x-cardconnect-sessionkey': sess } : {}), Object.assign({ merchantId: t.mid, hsn: t.hsn }, more)); };
  const OFF = 'The key is right, but the reader is not connected. Is it turned on, on the shop\'s internet, and showing its ready screen?';
  const said = function (r) { const j = r.json || {}, c = Number(j.errorCode), m = String(j.errorMessage || '');
    if (r.status === 401) return 'The card company refused the reader\'s key for this merchant ID. The reader must be on the same merchant ID as the card account: if it is on another one, ask them to move it.';
    if (r.status === 403) return 'The key is right, but that serial number is not on this merchant ID. Read the label again, or ask the card company to put the reader on the account.';
    if (c === 6) return OFF; if (c === 7 || /session exists|in use/i.test(m)) return 'The reader is busy: a sale is on it, or another screen has it. Nothing was touched. Wait ten minutes and try again.';
    return ''; };
  const r = await call(o, 'POST', t.host, '/api/v2/connect', { authorization: t.authkey }, { merchantId: t.mid, hsn: t.hsn, force: false });
  const sess = String(r.headers.get('x-cardconnect-sessionkey') || '').split(';')[0].trim();
  if (r.status !== 200 || !sess) return { why: said(r) || odd('The reader\'s address', r) };
  const p = await go('ping', sess); await go('disconnect', sess);
  if (p.status === 200 && p.json && p.json.connected === true) return { ok: true };
  return { why: p.status === 200 && p.json && p.json.connected === false ? OFF : said(p) || odd('The reader\'s address', p) };
}

/* @settings — a value as the service and the shell both read it */
function quoted(v) { return v.indexOf('\'') < 0 ? '\'' + v + '\'' : '"' + v.replace(/[\\"$`]/g, '\\$&') + '"'; }
/* @settings — the settings file's names and values */
function envRead(text) {
  const o = {}; text.split('\n').forEach(function (l) { const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(l); if (!m) return; const v = m[2];
    o[m[1]] = /^'.*'$/.test(v) ? v.slice(1, -1) : /^".*"$/.test(v) ? v.slice(1, -1).replace(/\\([\\"$`])/g, '$1') : v; }); return o;
}
/* @settings — the settings file with these names set (null: gone), each once, and every other line as it was. What does not read back is refused */
function envWith(text, set) {
  const done = {}, out = []; text.replace(/\n+$/, '').split('\n').forEach(function (l) { const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(l), k = m && m[1]; if (!k || !Object.prototype.hasOwnProperty.call(set, k)) { out.push(l); return; } if (!done[k] && set[k] !== null) out.push(k + '=' + quoted(set[k])); done[k] = 1; });
  Object.keys(set).forEach(function (k) { if (!done[k] && set[k] !== null) out.push(k + '=' + quoted(set[k])); });
  const t = out.join('\n') + '\n', now = envRead(t), open = out.find(function (l) { const v = (/^\s*[A-Za-z_]\w*\s*=\s*(.*?)\s*$/.exec(l) || [])[1] || ''; return /^'[^']*$/.test(v) || /^"([^"\\]|\\.)*$/.test(v) || (!/^['"]/.test(v) && /\\$/.test(v)); });
  if (open || Object.keys(set).some(function (k) { return set[k] === null ? k in now : now[k] !== set[k]; })) throw new Error('The settings file has a line that does not end properly' + (open ? ' (' + open.split('=')[0].trim() + ')' : '') + '. Have it put right first.'); return t;
}
/* @storage @settings — a whole new file or the old one, never half, with the old one's owner and rights */
function put(file, text) { const st = fs.statSync(file), n = file + '.new'; fs.rmSync(n, { force: true }); fs.writeFileSync(n, text, { mode: 0o600, flush: true }); fs.chmodSync(n, st.mode & 0o777); if (process.getuid && process.getuid() === 0) fs.chownSync(n, st.uid, st.gid); fs.renameSync(n, file); }

/* @input — the owner's window. Nothing typed is shown but an answer that is no secret; what comes between two questions (the rest of a paste) is thrown away */
const W = { on: false, last: 0, now: null, stop: false };
/* @input — what arrives from the keyboard */
function heard(s) {
  W.last = Date.now(); for (const c of s.replace(/\x1b(\[[0-9;]*[A-Za-z~]|O.)/g, '')) {
    if (c === '\x03' || c === '\x04') { W.stop = true; if (W.now) W.now.end(); else process.stdout.write(' Stopping... '); return; }
    const q = W.now; if (!q) continue; if (c === '\r' || c === '\n') { q.end(); continue; }
    if (c === '\x7f' || c === '\b') { if (q.v) { q.v = q.v.slice(0, -1); if (!q.secret) process.stdout.write('\b \b'); } } else if (c >= ' ') { q.v += c; if (!q.secret) process.stdout.write(c); } }
}
/* @input — opens the window for the visit, and gives it back at the end */
function windowOpen(on) { const I = process.stdin; if (on === W.on) return; W.on = on; W.stop = false; I.setRawMode(on); if (on) { I.setEncoding('utf8'); I.on('data', heard); I.on('error', function () {}); I.resume(); } else { I.removeListener('data', heard); I.pause(); } }
/* @input — one answer. The question waits until the keyboard has been quiet for a moment */
async function typed(q, secret) {
  W.last = Date.now(); while (Date.now() - W.last < 250 && !W.stop) await new Promise(function (ok) { setTimeout(ok, 30); });
  if (W.stop) throw new Error('Stopped.'); process.stdout.write(q);
  const v = await new Promise(function (ok) { W.now = { v: '', secret: secret, end: function () { const x = W.now.v; W.now = null; process.stdout.write('\n'); ok(x.trim()); } }; });
  if (W.stop) throw new Error('Stopped.'); return v;
}
/* @input — yes or no, asked until it is one of them */
async function yes(q) { for (;;) { const a = (await typed(q + ' (y or n): ')).toLowerCase(); if (/^(y|yes)$/.test(a)) return true; if (/^(n|no)$/.test(a)) return false; } }
/* @card @input — a group of lines, each asked until it can be right. Enter keeps the one there now */
async function askFor(keys, had) {
  const out = {}; for (const k of keys) { const f = FIELDS[k], old = had[k] && !f.no(had[k]) ? had[k] : '';
    for (;;) { const t = await typed('  ' + f.ask + (old ? (f.secret ? ' [Enter keeps the one there now]' : ' [Enter: ' + old + ']') : '') + (f.secret ? ' (nothing shows): ' : ': '), f.secret), v = t ? f.fix(t) : old, no = v ? f.no(v) : 'Nothing was typed.'; if (!no) { out[k] = v; if (f.secret) console.log('  ' + (t ? v.length + ' characters.' : 'Kept.')); break; } console.log('  ' + no); } } return out;
}
/* @card @input — asks for a group and has the card company check it, again and again until it is right or the owner stops */
async function until(title, keys, had, look, more) {
  for (;;) { console.log('\n' + title); const v = Object.assign(await askFor(keys, had), more); process.stdout.write('  Asking the card company... '); const r = await look(v); if (r.ok) { console.log('good.'); return v; }
    console.log('no.\n  ' + r.why); if (!await yes('  Try again?')) throw new Error('Stopped.'); had = Object.assign({}, had, v); }
}
/* @card @store — every counter's account and reader, checked, as lines for the settings file */
async function collect(shop, had, o) {
  const set = {}, seen = {}, by = {}, counters = shop.STORES.filter(function (s) { return s.routeOf == null; }), route = shop.STORES.filter(function (s) { return s.routeOf != null; })[0], first = counters[0], NAMES = Object.values(ACCOUNT).concat(Object.values(READER), 'DCPOS_CPTERM_MID', 'DCPOS_CARDPOINTE_ENV');
  const old = function (names, end) { const x = {}; Object.keys(names).forEach(function (k) { x[k] = had[names[k] + end]; }); return x; }, clear = function (id) { NAMES.forEach(function (n) { set[n + '_' + id] = null; }); };
  /* the hub charges on the reader's merchant ID and looks an unclear charge up on the account's: they are always one. A counter that shares the first one's account keeps only its serial number, and the rest falls back */
  const keep = function (end, x) { set[READER.hsn + end] = x.t.hsn; if (x.shared) return; Object.keys(ACCOUNT).forEach(function (k) { set[ACCOUNT[k] + end] = x.a[k]; }); set[READER.host + end] = x.t.host; set[READER.authkey + end] = x.t.authkey; set['DCPOS_CPTERM_MID' + end] = x.a.mid; set['DCPOS_CARDPOINTE_ENV' + end] = 'prod'; };
  const look = async function (t) { if (seen[t.hsn.toUpperCase()]) return { why: 'That is ' + seen[t.hsn.toUpperCase()] + '\'s reader. Two counters cannot share one: this is the serial number of another counter.' }; return checkReader(t, o); };
  for (const s of counters) {
    const end = s === first ? '' : '_' + s.id, at = counters.length > 1 ? ' at ' + s.name : ''; let a, t; clear(s.id);
    if (s !== first && !await yes('\nHas ' + s.name + ' a reader of its own?')) throw new Error('Every counter needs its own reader before this is turned on: without one, a sale at ' + s.name + ' would ring on the reader at ' + first.name + '.');
    const shared = s !== first && await yes('Does it use the same merchant ID as ' + first.name + '? Most shops have one for each store'), f = by[first.id];
    const from = function (x, own) { const y = Object.assign({}, x); delete y.mid; delete y.hsn; Object.keys(own).forEach(function (k) { if (own[k]) y[k] = own[k]; }); return y; };   /* the login and the key are often one for every store: Enter takes the first counter's */
    if (shared) { a = f.a; t = await until('The reader' + at, ['hsn'], old(READER, end), look, { host: f.t.host, mid: a.mid, authkey: f.t.authkey }); }
    else { a = await until('The card account' + at, Object.keys(ACCOUNT), from(f ? f.a : {}, old(ACCOUNT, end)), function (x) { return checkAccount(x, o); }); t = await until('The reader' + at, Object.keys(READER), from(f ? f.t : {}, old(READER, end)), look, { mid: a.mid }); }
    seen[t.hsn.toUpperCase()] = s.name; by[s.id] = { a: a, t: t, shared: shared }; keep(end, by[s.id]);
  }
  if (route) { clear(route.id); if (route.routeOf !== first.id) keep('_' + route.id, by[route.routeOf]); }
  set.DCPOS_CARDPOINTE_HOST = null;
  set.DCPOS_V2_CARDS = 'on'; return set;
}

const LOG = D + '/reader-setup.log', APP = D + '/app', BUSY = D + '/reader-setup.pid';
/* @hub @deploy — one visit at a time: an earlier one may still be finishing after its window was closed */
function alone() {
  try { const pid = fs.readFileSync(BUSY, 'utf8').trim(); if (/^\d+$/.test(pid) && fs.readFileSync('/proc/' + pid + '/cmdline', 'utf8').indexOf('card-reader') >= 0) return false; } catch (e) { /* nobody */ }
  fs.writeFileSync(BUSY, String(process.pid), { mode: 0o600 }); return true;
}
/* @hub @deploy — one program of the server's, out of this window's reach: closing the window or Ctrl+C cannot cut it in half. What it says is kept in LOG */
function run(cmd, args) { const fd = fs.openSync(LOG, 'a', 0o600); try { return cp.spawnSync('setsid', ['-w', cmd].concat(args), { stdio: ['ignore', fd, fd] }).status === 0; } finally { fs.closeSync(fd); } }
const ENDED = 'ENDED: ';
/* @hub @deploy — how a visit ended, said here and kept in LOG for when the window is gone */
function ended(why) { try { fs.appendFileSync(LOG, '\n' + ENDED + why + '\n', { mode: 0o600 }); } catch (e) { /* the disk */ } }
/* @hub @deploy — does this folder's code pass its own check, after a word on how the last visit ended */
function check() { const last = (said().split('\n').filter(function (l) { return l.indexOf(ENDED) === 0; })[0] || '').slice(ENDED.length); if (last) console.log('(The last visit ended like this: ' + last + ')'); fs.rmSync(LOG, { force: true }); return run(process.execPath, [path.join(__dirname, '../tools/bundle.js')]) && run(process.execPath, [path.join(__dirname, '../tools/check.js')]); }
/* @hub @deploy — this folder's code goes live the usual way, with its own way back */
function deploy(name) { return run(process.execPath, [path.join(__dirname, '../tools/bundle.js')]) && run('bash', [path.join(__dirname, 'server.sh'), name]); }
/* @card @settings — how a shop's file says its cards are taken */
function cardsIn(text) { return (/^\s*CARDS:\s*'(own|reader)'/m.exec(text) || [])[1]; }
/* @hub @startup — the hub runs again with the files as they were; true when it, and the web server, are well */
function restart(name, cards) {
  const live = function () { try { return cardsIn(fs.readFileSync(APP + '/core/shop.js', 'utf8')) === cards; } catch (e) { return false; } };
  if (live()) { run(process.execPath, [path.join(__dirname, '../tools/bundle.js')]); run('systemctl', ['restart', 'dcpos-hub']); } else deploy(name);
  return live() && run('systemctl', ['is-active', '-q', 'caddy']) && run('curl', ['-fsS', '--retry', '30', '--retry-delay', '2', '--retry-all-errors', '-m', '3', '-o', '/dev/null', 'http://127.0.0.1:8790/v2/health/live']);
}
/* @hub @deploy — what tells one running copy from the next */
function mark() { try { return fs.statSync(APP).ino + ''; } catch (e) { return ''; } }
/* @hub @settings — the running copy's own details, or null */
function running() { try { return require(APP + '/core/shop.js'); } catch (e) { return null; } }
/* @hub @switch — did the owner stop card charges from a tablet */
function stopped() { try { const e = { DCPOS_V2_CARDS: 'on' }; require('../hub/ownerdoors').applyStopped(e, D + '/data'); return e.DCPOS_V2_CARDS !== 'on'; } catch (e) { return false; } }
/* @card @settings @deploy — both files changed and the hub started with them, or both as they were. From here a closed window or Ctrl+C no longer stops it */
function apply(o, set, cards) {
  const shopFile = path.join(o.root, 'core/shop.js'), was = { env: fs.readFileSync(o.envFile, 'utf8'), shop: fs.readFileSync(shopFile, 'utf8') }, line = /^(\s*CARDS:\s*)'(?:own|reader)'/m, quiet = function () {};
  if (!line.test(was.shop)) throw new Error('core/shop.js has no CARDS line to change.');
  const name = require(shopFile).HUB_URL.replace('https://', ''), env = envWith(was.env, set), at = o.mark(); put(o.envFile + '.before-change', was.env);
  ['SIGINT', 'SIGHUP', 'SIGTERM'].forEach(function (s) { process.on(s, quiet); }); [process.stdout, process.stderr].forEach(function (s) { s.on('error', quiet); });
  console.log('\nWorking on it. This takes a minute or two: leave this window open.');
  try { put(o.envFile, env); put(shopFile, was.shop.replace(line, '$1\'' + cards + '\'')); if (o.deploy(name)) { o.ended(cards === 'reader' ? 'the reader is on.' : 'the shop is on its own card machine.'); return true; } } catch (e) { console.log('  ' + e.message); }
  const kept = []; [[o.envFile, was.env], [shopFile, was.shop]].forEach(function (x) { try { if (fs.readFileSync(x[0], 'utf8') !== x[1]) put(x[0], x[1]); } catch (e) { kept.push(x[0] + ' (' + e.message + ')'); } });
  if (kept.length) { o.ended('it did not work, and some settings could not be put back.'); console.log('\nThat did not work, and this could NOT be put back: ' + kept.join(', ') + '.\nTake no card on the reader. Call the person who looks after the server: the old settings are in ' + o.envFile + '.before-change.'); return false; }
  let well = false; try { well = o.restart(name, cardsIn(was.shop)); } catch (e) { well = false; } const last = o.said();
  o.ended(well ? 'it did not work; the settings are as they were.' : 'it did not work, and the hub is not back to normal.');
  console.log((last ? '\nThe last lines it said (all of them are in ' + LOG + '):\n' + last + '\n' : '') + '\nThat did not work. The settings are as they were' + (well ? ', and the hub is well.' : ', but the hub is not back to normal: call the person who looks after the server, and take no card on the reader.') + (o.mark() !== at ? ' The code of this folder is the one in place now.' : '')); return false;
}
/* @hub @deploy — the last words of the server's programs, for the person who helps */
function said() { try { return fs.readFileSync(LOG, 'utf8').trim().split('\n').slice(-6).join('\n'); } catch (e) { return ''; } }
/* @card @owner @install — the whole visit; o is the server itself, or a made-up shop in tools/reader-check.js */
async function main(args, opts) {
  const o = Object.assign({ root: path.join(__dirname, '..'), envFile: D + '/dcpos.env', check: check, deploy: deploy, restart: restart, stopped: stopped, running: running, mark: mark, said: said, ended: ended, alone: alone }, opts), stop = function (why) { console.error(why); return 1; };
  if (!process.stdin.isTTY || !process.stdout.isTTY) return stop('The shop\'s owner runs this in their own window on the server and types the answers. Keys are never handed to a helper or a program.');
  if (!o.anyone && !(process.getuid && process.getuid() === 0)) return stop('Run this on the server, as root.');
  if (!fs.existsSync(o.envFile)) return stop('The hub is not set up on this server yet: SETUP.md, step 3 first.');
  if (path.resolve(o.root) === D + '/app') return stop('Run it from the folder you edit (like /root/dry-cleaner-pos), not from the running copy.');
  if (!fs.existsSync(o.envFile + '.before-change')) fs.writeFileSync(o.envFile + '.before-change', '', { mode: 0o600 });
  const shop = require(path.join(o.root, 'core/shop.js')), bad = require(path.join(o.root, 'core/stores.js')).wrong; if (bad && bad(shop)) return stop('core/shop.js: ' + bad(shop));
  const live = o.running(), same = function (k) { return JSON.stringify(shop[k]) === JSON.stringify(live[k]); };
  if (!live || !same('HUB_URL') || !same('STORES')) return stop('This folder\'s core/shop.js does not have the web address and the stores of the shop that is running here. Use the folder the shop was set up from, or put this one live first with setup/server.sh.');
  const LIVE = 'The hub is away for a minute, and any other change in this folder goes live with it. Do it when nobody is paying.';
  if (!o.alone()) return stop('The last change is still being finished. Wait two minutes, then start this again.');
  try {
    windowOpen(true); envWith(fs.readFileSync(o.envFile, 'utf8'), {});
    console.log('\nLooking at this folder\'s code first...'); if (!o.check()) return stop('This folder\'s code does not pass its own check, so nothing was changed. What it said is in ' + LOG + '.');
    if (args[0] === '--own-machine') {
      console.log('\nBack to a card machine of the shop\'s own: the screen asks for its approval code again. What the reader took can still be refunded.\n' + LIVE); if (!await yes('Change it now?')) throw new Error('Stopped.');
      if (!apply(o, {}, 'own')) return 1; console.log('\nDONE. Open the app again on every tablet.'); return 0; }
    if (args.length) return stop('It knows only --own-machine.');
    console.log('\nA card reader the hub runs itself\n\nFor the shop\'s owner. Have the card company\'s papers and the reader in front of you, turned on.\nWhat you type stays on this server and is sent only to the card company. Do not read a key or a password to\nanyone, and do not send it to whoever is helping you: they do not need it. Nothing is charged here.');
    const set = await collect(shop, envRead(fs.readFileSync(o.envFile, 'utf8')), o);
    console.log('\nEverything answered. From here on a sale on the reader takes REAL money.\n' + LIVE); if (!await yes('Turn it on now?')) throw new Error('Stopped.');
    if (!apply(o, set, 'reader')) return 1;
    console.log('\nDONE. Now, at ' + (shop.STORES.length > 1 ? 'each counter' : 'the counter') + ':\n  1. Open the app again on every tablet.\n  2. Make a ticket for one dollar and pay it on the reader with your own card.\n  3. Refund it.\n  4. Find both on the card company\'s web site. If one is missing, stop using the reader and call them.\n  5. Copy ' + o.envFile + ' to your safe place again: it has new keys in it.\nIf the reader ever fails:  /opt/dcpos/node/bin/node setup/card-reader.js --own-machine');
    if (o.stopped()) console.log('\nCard charges are STOPPED on this hub. Press Start beside Card charges, in Admin, Integrations.');
    return 0;
  } catch (e) { console.log('\n' + e.message.replace(/ ?Nothing was changed\.$/, '') + ' Nothing was changed.'); return 1; } finally { windowOpen(false); }
}
module.exports = { FIELDS: FIELDS, checkAccount: checkAccount, checkReader: checkReader, envRead: envRead, envWith: envWith, main: main };
if (require.main === module) main(process.argv.slice(2)).then(function (c) { process.exit(c); });
