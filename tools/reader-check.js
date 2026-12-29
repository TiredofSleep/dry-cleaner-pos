#!/usr/bin/env node
/* @card @audit — checks setup/card-reader.js against a pretend card company on this computer: what each wrong answer is called, that a check never charges
   and never takes a reader from a sale, that a key is never shown, and that a failed start puts everything back. Also setup/change-key.sh for a shop with more counters. node tools/reader-check.js
   With --server it turns a pretend reader on and off on the real server it runs on: only for a server made to be thrown away (.github/workflows/check.yml) */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), cp = require('child_process'), R = require('../setup/card-reader.js'), ROOT = path.join(__dirname, '..');
let bad = 0; const say = function (ok, what, got) { if (!ok) bad++; console.log((ok ? '  ok    ' : '  WRONG ') + what + (ok || got === undefined ? '' : ': ' + JSON.stringify(got).slice(0, 400))); };
const KEY = 'aB3+/kEy=\'x"$y', PASS = 'p"a$s\\w\'d `z', A = { site: 'fts', mid: '496160873888', user: 'maple', pass: PASS }, T = { host: 'bolt.cardpointe.com', mid: '496160873888', hsn: '18060SC8123456', authkey: KEY };

/* @card @audit — the pretend card company: a gateway and a reader */
function pretend() {
  const S = { calls: [], on: true, busy: '', open: false, enabled: true, mode: '' }, srv = http.createServer(function (q, r) {
    let b = ''; q.on('data', function (d) { b += d; }); q.on('end', function () {
      const j = b ? JSON.parse(b) : {}, out = function (c, o, h) { r.writeHead(c, Object.assign({ 'content-type': 'application/json' }, h || {})); r.end(typeof o === 'string' ? o : JSON.stringify(o)); };
      S.calls.push({ m: q.method, u: q.url, j: j });
      if (S.mode === 'html') return out(200, '<h1>Sign in to the shop wi-fi</h1>'); if (S.mode === 'away') { r.writeHead(302, { location: '/elsewhere' }); return r.end(); }
      if (q.url.indexOf('/cardconnect/rest/') === 0) {
        if (q.headers.authorization !== 'Basic ' + Buffer.from(A.user + ':' + A.pass).toString('base64')) return out(401, 'Unauthorized');
        const m = q.url.split('/').pop(); return m === A.mid || m === S.mid2 ? out(200, { site: 'fts', merchid: m, enabled: S.enabled }) : out(200, {}); }
      if (q.headers.authorization !== KEY || (j.merchantId !== T.mid && j.merchantId !== S.mid2)) return out(401, 'Unauthorized');
      if (!(j.hsn === T.hsn && j.merchantId === T.mid) && !(j.hsn === S.two && j.merchantId === (S.mid2 || T.mid))) return out(403, { errorCode: 403, errorMessage: 'Invalid HSN for MerchantID' });
      if (/connect$/.test(q.url) && !/disconnect$/.test(q.url)) { if (S.busy) return out(500, S.busy === 'use' ? { errorCode: 7, errorMessage: 'Terminal is already in use' } : { errorCode: 1, errorMessage: 'Session exists for hsn' }); S.open = true; return out(200, {}, { 'X-CardConnect-SessionKey': 'sess1;expires=2099-01-01T00:00:00.000Z' }); }
      if (q.headers['x-cardconnect-sessionkey'] !== 'sess1') return out(500, { errorCode: 1, errorMessage: 'Session key was not valid' });
      if (/ping$/.test(q.url)) return S.on === 'code' ? out(500, { errorCode: 6, errorMessage: 'Terminal not connected' }) : out(200, { connected: S.on });
      if (/disconnect$/.test(q.url)) { S.open = false; return out(200, {}); }
      out(404, {}); }); });
  return new Promise(function (ok) { srv.listen(0, '127.0.0.1', function () { S.base = function () { return 'http://127.0.0.1:' + srv.address().port; }; S.port = srv.address().port; S.close = function () { srv.closeAllConnections(); srv.close(); }; ok(S); }); });
}
const made = [];
/* @audit — a made-up shop's folder and its settings file */
function shop(stores) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dcpos-reader-')); made.push(d); fs.mkdirSync(path.join(d, 'core'));
  let s = fs.readFileSync(path.join(ROOT, 'core/shop.js'), 'utf8').replace(/CARDS: '\w+'/, "CARDS: 'own'"); if (stores) s = s.replace(/STORES: \[[\s\S]*?\n {2}\]/, 'STORES: ' + JSON.stringify(stores));
  fs.writeFileSync(path.join(d, 'core/shop.js'), s); fs.copyFileSync(path.join(ROOT, 'core/stores.js'), path.join(d, 'core/stores.js'));
  fs.writeFileSync(path.join(d, 'shop.env'), '# the shop\'s keys\nDCPOS_V2_ADMIN_KEY=abc\nDCPOS_V2_CARDS=off\nDCPOS_V2_SMS=on\n', { mode: 0o600 }); return d;
}
/* @audit — a person at a window: waits for each question, then types */
const PTY = 'import os,pty,sys,json,select,time\nsteps=json.loads(sys.argv[1]); pid,fd=pty.fork()\nif pid==0: os.execvp(sys.argv[2],sys.argv[2:])\nout=b"";i=0;at=0;end=time.time()+float(os.environ.get("PTY_FOR","30"))\nwhile time.time()<end:\n  r,_,_=select.select([fd],[],[],0.2)\n  if r:\n    try: b=os.read(fd,4096)\n    except OSError: break\n    if not b: break\n    out+=b\n  if i<len(steps):\n    p=out.find(steps[i][0].encode(),at)\n    if p>=0:\n      at=p+1; time.sleep(0.05); i+=1\n      if steps[i-1][1]=="HANG": os.close(fd); out+=b"HUNG"; break\n      for x in steps[i-1][1].split("|SPLIT|"): os.write(fd,x.encode()); time.sleep(0.03)\nif time.time()>=end: os.kill(pid,9)\n_,st=os.waitpid(pid,0)\nsys.stdout.buffer.write(out+("\\nEXIT %d STEPS %d"%(os.waitstatus_to_exitcode(st),i)).encode())\n';
/* @audit — runs the helper in a real window on a made-up shop */
function sit(d, S, steps, o) {
  const code = o && o.code ? o.code : 'require(' + JSON.stringify(path.join(ROOT, 'setup/card-reader.js')) + ').main(' + JSON.stringify((o && o.args) || []) + ',{root:' + JSON.stringify(d) + ',envFile:' + JSON.stringify(path.join(d, 'shop.env')) + ',anyone:true,base:()=>"http://127.0.0.1:' + S.port +
    '",check:()=>' + !(o && o.broken) + ',running:()=>(' + ((o && o.running) || 'null') + '||require(' + JSON.stringify(path.join(d, 'core/shop.js')) + ')),mark:()=>"1",said:()=>"",ended:(w)=>console.log("ENDED "+w),alone:()=>' + !(o && o.busy) + ',deploy:(n)=>{require("fs").appendFileSync(' + JSON.stringify(path.join(d, 'did.txt')) + ',"DEPLOY "+n+"\\n");console.log("DEPLOY "+n);' + ((o && o.during) || '') + ';return ' + !(o && o.fail) + '},restart:(n,c)=>{console.log("RESTART "+c);return true},stopped:()=>' + !!(o && o.stopped) + '}).then((c)=>process.exit(c))';
  return new Promise(function (ok) { cp.execFile('python3', ['-c', PTY, JSON.stringify(steps), process.execPath, '-e', code], { maxBuffer: 1e8, env: Object.assign({}, process.env, o && o.code ? { PTY_FOR: '900' } : {}) }, function (e, so, se) { ok(String(so) + (e ? String(se) : '')); }); });
}
/* @audit @deploy — the same visit on a real server: the hub itself must have the keys and the tablets the reader's screens, and a start that fails must leave neither */
async function onServer(S) {
  const envFile = '/opt/dcpos/dcpos.env', keepEnv = fs.readFileSync(envFile), hub = function () { const pid = cp.execFileSync('systemctl', ['show', '-p', 'MainPID', '--value', 'dcpos-hub']).toString().trim(); return fs.readFileSync('/proc/' + pid + '/environ', 'utf8').split('\0'); };
  const app = function () { return fs.readFileSync('/opt/dcpos/app/station/v2.bundle.js', 'utf8').search(/^\s*CARDS: 'reader'/m) >= 0; }, go = function (args, steps) { return sit('', S, steps, { args: args, code: 'require(' + JSON.stringify(path.join(ROOT, 'setup/card-reader.js')) + ').main(' + JSON.stringify(args) + ',{base:()=>"http://127.0.0.1:' + S.port + '"}).then((c)=>process.exit(c))' }); }, y = [['(y or n)', 'y\r']];
  try {
    let t = await go([], ask1.concat(y)), h = hub(); say(/EXIT 0/.test(t) && app() && h.indexOf('DCPOS_V2_CARDS=on') >= 0 && h.indexOf('DCPOS_CPTERM_AUTHKEY=' + KEY) >= 0 && h.indexOf('DCPOS_CARDPOINTE_PASS=' + PASS) >= 0 && h.indexOf('DCPOS_CARDPOINTE_ENV=prod') >= 0, 'the hub runs with the reader, and has exactly what was typed', t.slice(-900));
    t = await go(['--own-machine'], y); say(/EXIT 0/.test(t) && !app(), 'and goes back to the shop\'s own machine', t.slice(-900)); fs.writeFileSync(envFile, keepEnv);
    const f = path.join(ROOT, 'setup/Caddyfile'), was = fs.readFileSync(f);
    fs.writeFileSync(f, '# dry-cleaner-pos\nthis is not a Caddyfile {{{\n'); t = await go([], ask1.concat(y)); fs.writeFileSync(f, was);
    say(/EXIT 1/.test(t) && /not back to normal/.test(t) && !app() && hub().every(function (l) { return l.indexOf('CPTERM') < 0; }) && fs.readFileSync(envFile, 'utf8') === String(keepEnv), 'a web server that does not start: the running copy goes back too, and it says the server needs a look', t.slice(-1500));
    t = await go([], ask1.concat(y, [['leave this window open', 'HANG']])); for (let i = 0; i < 240 && (!app() || hub().indexOf('DCPOS_V2_CARDS=on') < 0); i++) await new Promise(function (ok) { setTimeout(ok, 1000); });
    say(/HUNG/.test(t) && app() && hub().indexOf('DCPOS_CPTERM_AUTHKEY=' + KEY) >= 0 && /CARDS: 'reader'/.test(fs.readFileSync(path.join(ROOT, 'core/shop.js'), 'utf8')), 'a window closed in the middle: the switch is finished all the same', t.slice(-600));
    t = await go(['--own-machine'], y); say(/EXIT 0/.test(t) && !app(), 'and back', t.slice(-900));
  } finally { fs.writeFileSync(envFile, keepEnv); }
}
const ask1 = [['Site name', 'fts\r'], ['Merchant ID', A.mid + '\r'], ['user name', A.user + '\r'], ['password', PASS + '\r'], ['web address', T.host + '\r'], ['Serial number', T.hsn + '\r'], ['reader\'s key', KEY + '\r']];

(async function () {
  const S = await pretend(); if (process.argv[2] === '--server') { console.log('\nOn this server'); await onServer(S); S.close(); console.log(bad ? '\n' + bad + ' WRONG' : '\nAll good.'); process.exit(bad ? 1 : 0); }
  const o = { base: S.base }, acct = function (x) { return R.checkAccount(Object.assign({}, A, x), o); }, rd = function (x) { return R.checkReader(Object.assign({}, T, x), o); };
  console.log('\nThe card account');
  say((await acct()).ok === true, 'the right login is good'); say(/user name or the password[^]*not approved yet/.test((await acct({ pass: 'no' })).why), 'a wrong password is called that'); say(/merchant ID/.test((await acct({ mid: '111111111111' })).why), 'a merchant ID the login does not know');
  S.enabled = false; const e0 = (await acct()).why; S.enabled = undefined; say(/does not say this account is turned on/.test(e0) && /does not say/.test((await acct()).why), 'an account the company does not call turned on'); S.enabled = true;
  S.mode = 'html'; say(!(await acct()).ok && !(await rd()).ok, 'a wi-fi sign-in page is not a yes'); S.mode = 'away'; S.calls.length = 0; const aw = [await acct(), await rd()]; say(!aw[0].ok && !aw[1].ok && !S.calls.some(function (c) { return c.u === '/elsewhere'; }), 'a key does not follow to another address', S.calls); S.mode = '';
  const gone = await pretend(), goneAt = gone.base(); gone.close(); say(/did not answer/.test((await R.checkAccount(A, { base: function () { return goneAt; } })).why), 'no answer is called no answer');

  console.log('\nThe reader');
  S.calls.length = 0; say((await rd()).ok === true, 'a reader that is on and connected is good'); say(S.open === false, 'and it is let go again');
  say(S.calls.length === 3 && S.calls.every(function (c) { return /\/api\/v2\/(connect|ping|disconnect)$/.test(c.u) && !('amount' in c.j); }), 'the check only says hello: nothing is charged and no card is asked for', S.calls); say(S.calls[0].j.force === false, 'it never pushes a sale off the reader', S.calls[0]);
  say(/same merchant ID as the card account/.test((await rd({ authkey: 'zzz' })).why), 'a wrong key'); say(/serial number/.test((await rd({ hsn: 'NOPE123' })).why), 'a serial number that is not on the account');
  S.on = false; const off = await rd(); say(/turned on/.test(off.why) && !S.open, 'a reader that is off, and it is let go', off); S.on = 'code'; say(/turned on/.test((await rd()).why), '   also when the company says it with a code'); S.on = true;
  S.busy = 'use'; S.calls.length = 0; say(/busy/.test((await rd()).why) && S.calls.length === 1, 'a reader in a sale is left alone', S.calls); S.busy = 'held'; say(/busy/.test((await rd()).why), 'and one another screen holds'); S.busy = '';

  console.log('\nWhat may be typed');
  const f = R.FIELDS; say(f.host.fix('https://Bolt.cardpointe.com/api/') === 'bolt.cardpointe.com' && f.site.fix('https://fts.cardconnect.com/') === 'fts', 'a pasted web address is cut to what is needed');
  say(['bolt.cardpointe.com.evil.example', 'evil.example', 'cardpointe.com', '127.0.0.1:80', 'x@bolt.cardpointe.com'].every(function (h) { return !!f.host.no(f.host.fix(h)); }), 'a key goes only to the card company\'s own address'); say(/TEST/.test(f.host.no('bolt-uat.cardpointe.com')) && /TEST/.test(f.site.no('fts-uat')), 'the test side is refused by name');
  say(!f.site.no('quattro') && !f.host.no('aquatics.cardpointe.com'), 'a name that only sounds like the test side is taken'); say(!!f.mid.no('12') && !f.mid.no(A.mid) && !!f.hsn.no('ab c') && !!f.authkey.no('a b') && !f.authkey.no(KEY), 'the other lines');

  console.log('\nThe settings file');
  const was = '# x\nDCPOS_V2_CARDS=off\nDCPOS_CPTERM_HSN=old\nDCPOS_CPTERM_HSN=older\nKEEP=\'a b\'\n', now = R.envWith(was, { DCPOS_V2_CARDS: 'on', DCPOS_CPTERM_HSN: 'new', DCPOS_CPTERM_AUTHKEY: KEY, DCPOS_CARDPOINTE_PASS: PASS });
  say(now.split('\n').filter(function (l) { return /HSN=/.test(l); }).length === 1 && now.indexOf('# x\n') === 0 && now.indexOf("KEEP='a b'") > 0, 'each name is there once, and the rest is as it was', now);
  const odd = R.envWith(' DCPOS_CPTERM_HSN_1=OLD\nDCPOS_CPTERM_HSN_1 =OLD\nA=1\n', { DCPOS_CPTERM_HSN_1: null }); say(odd === 'A=1\n', 'a line written with spaces is found too', odd);
  let no = ''; try { R.envWith('A=\'open\nB=2\n', { C: 'x' }); } catch (e) { no = e.message; } say(/does not end properly \(A\)/.test(no), 'a file with an open quote is refused, by the name of its line', no);
  const back = R.envRead(now); say(back.DCPOS_CPTERM_AUTHKEY === KEY && back.DCPOS_CARDPOINTE_PASS === PASS && back.KEEP === 'a b', 'a key with odd signs is read back exactly', back);
  if (process.platform !== 'win32') { const e = path.join(os.tmpdir(), 'dcpos-envcheck-' + process.pid); fs.writeFileSync(e, now); const b = cp.execFileSync('bash', ['-c', 'set -a; . "$1"; printf "%s\\n%s" "$DCPOS_CPTERM_AUTHKEY" "$DCPOS_CARDPOINTE_PASS"', '-', e]).toString(); fs.unlinkSync(e); say(b === KEY + '\n' + PASS, 'and the server\'s shell reads it the same', b); }

  if (process.platform === 'linux') {
    console.log('\nA person at the window');
    const env = function (d) { return R.envRead(fs.readFileSync(path.join(d, 'shop.env'), 'utf8')); }, cards = function (d) { return /CARDS: '(\w+)'/.exec(fs.readFileSync(path.join(d, 'core/shop.js'), 'utf8'))[1]; };
    const text = function (d, f) { return fs.readFileSync(path.join(d, f), 'utf8'); }, y = [['(y or n)', 'y\r']], blank = shop(), was1 = text(blank, 'shop.env'), shop1 = text(blank, 'core/shop.js');
    const two = [{ id: 1, name: 'Main Street', phone: '(555) 555-0100', plant: true, closed: [0] }, { id: 2, name: 'Second Street', phone: '(555) 555-0101', closed: [0] }, { id: 3, name: 'Delivery', phone: '(555) 555-0100', routeOf: 2, closed: [0] }];
    const untouched = function (d) { return text(d, 'shop.env') === was1 && text(d, 'core/shop.js') === shop1 && !fs.existsSync(path.join(d, 'did.txt')); }, hidden = function (t) { return t.indexOf(KEY) < 0 && t.indexOf(PASS) < 0 && t.indexOf('kEy') < 0; };
    const second = function (hsn) { return ask1.concat([['reader of its own', 'y\r'], ['same merchant ID', 'y\r'], ['Serial number', hsn + '\r']]); }, S2 = await pretend(); S2.two = '18060SC8999999';
    await Promise.all([
      async function () {
        const d = shop(); let t = await sit(d, S, ask1.concat(y)), e = env(d);
        say(/EXIT 0/.test(t) && /DEPLOY hub\.example\.com/.test(t) && cards(d) === 'reader' && e.DCPOS_V2_CARDS === 'on' && e.DCPOS_CARDPOINTE_ENV === 'prod' && e.DCPOS_CPTERM_HOST === T.host && e.DCPOS_CPTERM_AUTHKEY === KEY && e.DCPOS_CARDPOINTE_PASS === PASS && e.DCPOS_V2_SMS === 'on', 'everything right: the reader is on, for real money', [t, e]);
        say(e.DCPOS_CPTERM_MID === A.mid && e.DCPOS_CARDPOINTE_MID === A.mid, 'the reader charges on the merchant ID an unclear charge is looked up on', e);
        say(hidden(t), 'the key and the password never show', t); say((fs.statSync(path.join(d, 'shop.env')).mode & 0o777) === 0o600 && (fs.statSync(path.join(d, 'shop.env.before-change')).mode & 0o777) === 0o600 && !fs.readdirSync(d).some(function (n) { return /\.new$/.test(n); }), 'only the server can read the file', fs.readdirSync(d));
        t = await sit(d, S, [['Site name', '\r'], ['Merchant ID', '\r'], ['user name', '\r'], ['password', '\r'], ['web address', '\r'], ['Serial number', '\r'], ['reader\'s key', '\r'], ['(y or n)', 'n\r']]); say(/Nothing was changed/.test(t) && /STEPS 8/.test(t) && !/DEPLOY/.test(t) && hidden(t), 'a second run: Enter keeps what is there, and "no" changes nothing', t);
        t = await sit(d, S, y, { args: ['--own-machine'] }); say(/EXIT 0/.test(t) && cards(d) === 'own' && env(d).DCPOS_V2_CARDS === 'on' && env(d).DCPOS_CPTERM_AUTHKEY === KEY, 'back to the shop\'s own card machine; what the reader took can still be refunded', t); },
      async function () { const d = shop(), t = await sit(d, S, ask1.concat(y), { fail: true }); say(/EXIT 1/.test(t) && /RESTART own/.test(t) && text(d, 'shop.env') === was1 && text(d, 'core/shop.js') === shop1, 'a start that fails puts everything back', t); },
      async function () { const d = shop(), t = await sit(d, S, ask1.concat(y), { fail: true, during: 'require("fs").writeFileSync=()=>{throw new Error("the disk is full")}' }); say(/EXIT 1/.test(t) && /could NOT be put back/.test(t) && !/Nothing was changed/.test(t), 'and when it cannot put them back it says so', t); },
      async function () { const d = shop(); await sit(d, S, ask1.concat(y, [['leave this window open', 'HANG']]), { fail: true, during: 'require("child_process").spawnSync("sleep",["1.5"])' }); for (let i = 0; i < 80 && text(d, 'core/shop.js') !== shop1; i++) await new Promise(function (ok) { setTimeout(ok, 100); }); say(fs.existsSync(path.join(d, 'did.txt')) && text(d, 'shop.env') === was1 && text(d, 'core/shop.js') === shop1, 'a window closed in the middle: it still puts everything back', text(d, 'shop.env')); },
      async function () { const d = shop(), t = await sit(d, S, ask1.slice(0, 3).concat([['password', 'wrong-one\r'], ['Try again', 'n\r']])); say(/EXIT 1/.test(t) && untouched(d) && t.indexOf('wrong-one') < 0, 'a wrong password changes nothing and is not shown', t); },
      async function () { const d = shop(), t = await sit(d, S, ask1.slice(0, 3).concat([['password', 'wrong-one\r'], ['Try again', 'y\r'], ['Site name', '\r'], ['Merchant ID', '\r'], ['user name', '\r'], ['password', PASS + '\r']], ask1.slice(4), y)); say(/EXIT 0/.test(t) && env(d).DCPOS_CARDPOINTE_PASS === PASS, 'and a second try goes on', t); },
      async function () { const d = shop(), t = await sit(d, S, ask1.slice(0, 3).concat([['password', PASS + '\r|SPLIT|SECRET-|SPLIT|KEY\r']], ask1.slice(4), y)); say(/EXIT 0/.test(t) && env(d).DCPOS_CARDPOINTE_PASS === PASS && env(d).DCPOS_CPTERM_HOST === T.host && !/SECRET|KEY/.test(t), 'the rest of a paste, in pieces, is neither shown nor taken as an answer', t); },
      async function () { const d = shop(), t = await sit(d, S, ask1.slice(0, 6).concat([['reader\'s key', '\x1b[D' + KEY + '\x1b[C\r']], y)); say(/EXIT 0/.test(t) && env(d).DCPOS_CPTERM_AUTHKEY === KEY, 'an arrow key does not get into a key', t); },
      async function () { const d = shop(), t = await sit(d, S, ask1.slice(0, 4).concat([['web address', '\x03']])); say(/EXIT 1/.test(t) && untouched(d), 'Ctrl+C stops it with nothing changed', t); },
      async function () { const d = shop(), t = await sit(d, S, ask1.concat(y), { stopped: true }); say(/Card charges/.test(t) && /Integrations/.test(t), 'cards the owner stopped from a tablet are said to be stopped', t); },
      async function () { const d = shop(), t = await sit(d, S, [], { broken: true }); say(/EXIT 1/.test(t) && /does not pass its own check/.test(t) && !/Site name/.test(t) && untouched(d), 'code that fails its own check stops it before any question', t); },
      async function () { const d = shop(), t = await sit(d, S, [], { busy: true }); say(/EXIT 1/.test(t) && /still being finished/.test(t) && untouched(d), 'a second visit waits for the first', t); },
      async function () { const d = shop(); fs.appendFileSync(path.join(d, 'shop.env'), 'DCPOS_SMTP_FROM=\'open\n'); const t = await sit(d, S, []); say(/EXIT 1/.test(t) && /DCPOS_SMTP_FROM/.test(t) && !/Site name/.test(t), 'a settings file with a fault is found before any question', t); },
      async function () { const d = shop(), t = await sit(d, S, [], { running: '{HUB_URL:"https://hub.realshop.com",STORES:[]}' }); say(/EXIT 1/.test(t) && /web address and the stores/.test(t) && !/Site name/.test(t) && untouched(d), 'another shop\'s folder is refused', t); },
      async function () { const d = shop(two), t = await sit(d, S, ask1.concat([['reader of its own', 'n\r']])); say(/EXIT 1/.test(t) && !/DEPLOY/.test(t) && cards(d) === 'own', 'a counter without a reader stops it: its sales would ring at another counter', t); },
      async function () { const d = shop(two); fs.appendFileSync(path.join(d, 'shop.env'), 'DCPOS_CPTERM_HSN_1=OLD111\nDCPOS_CPTERM_AUTHKEY_2=old\nDCPOS_CARDPOINTE_HOST=elsewhere.example\n'); const t = await sit(d, S2, second(S2.two).concat(y)), e = env(d);
        say(/EXIT 0/.test(t) && e.DCPOS_CPTERM_HSN === T.hsn && e.DCPOS_CPTERM_HSN_2 === S2.two && e.DCPOS_CPTERM_HSN_3 === S2.two, 'two counters, each with its reader, and the route with its counter\'s', [t, e]); say(!Object.keys(e).some(function (k) { return /_[123]$/.test(k) && !/HSN_[23]$/.test(k); }) && !('DCPOS_CARDPOINTE_HOST' in e), 'an old line cannot send a sale elsewhere, and a shared account is written once', e); },
      async function () { const d = shop(two), S3 = await pretend(); S3.two = '18060SC8999999'; S3.mid2 = '496160873999';
        const t = await sit(d, S3, ask1.concat([['reader of its own', 'y\r'], ['same merchant ID', 'n\r'], ['Site name', '\r'], ['Merchant ID', S3.mid2 + '\r'], ['user name', '\r'], ['password', '\r'], ['web address', '\r'], ['Serial number', T.hsn.replace('3456', '9999') + '\r'], ['reader\'s key', '\r'], ['not on this merchant ID', ''], ['Try again', 'y\r'], ['web address', '\r'], ['Serial number', S3.two + '\r'], ['reader\'s key', '\r']], y)), e = env(d); S3.close();
        say(/EXIT 0/.test(t) && hidden(t) && e.DCPOS_CARDPOINTE_MID === A.mid && e.DCPOS_CARDPOINTE_MID_2 === S3.mid2 && e.DCPOS_CPTERM_MID_2 === S3.mid2 && e.DCPOS_CPTERM_HSN_2 === S3.two && e.DCPOS_CARDPOINTE_PASS_2 === PASS && e.DCPOS_CPTERM_AUTHKEY_2 === KEY && e.DCPOS_CPTERM_MID_3 === S3.mid2, 'two stores with a merchant ID each and one login: Enter takes the login, never the merchant ID', [t, e]); },
      async function () { const d = shop(two), t = await sit(d, S, second(T.hsn.toLowerCase()).concat([['Try again', 'n\r']])); say(/EXIT 1/.test(t) && cards(d) === 'own', 'one reader is not two counters\'', t); say(/Two counters cannot share one/.test(t), '   and it says why', t); }
    ].map(function (f) { return f(); })); S2.close();
    console.log('\nsetup/change-key.sh, when a shop has more than one counter');
    const kd = shop(), bin = path.join(kd, 'bin'); [bin, path.join(kd, 'app/core'), path.join(kd, 'node/bin')].forEach(function (x) { fs.mkdirSync(x, { recursive: true }); }); fs.symlinkSync(process.execPath, path.join(kd, 'node/bin/node')); fs.writeFileSync(path.join(kd, 'app/core/shop.js'), 'module.exports = { STORES: ' + JSON.stringify(two) + ' };');
    fs.writeFileSync(path.join(bin, 'systemctl'), '#!/bin/sh\nexit 0\n', { mode: 0o755 }); fs.writeFileSync(path.join(bin, 'curl'), '#!/bin/sh\necho \'{"ok":true}\'\n', { mode: 0o755 }); fs.writeFileSync(path.join(kd, 'ck.sh'), text(ROOT, 'setup/change-key.sh').replace('D=/opt/dcpos;', 'D=' + kd + ';').replace('[ "$(id -u)" = 0 ]', 'true'));
    /* @audit — one change of a key on a made-up file: what it said, and the file after */
    const change = function (lines, n, v) { fs.writeFileSync(path.join(kd, 'dcpos.env'), Object.keys(lines).map(function (k) { return k + '=\'' + lines[k] + '\'\n'; }).join('')); const o = cp.spawnSync('bash', [path.join(kd, 'ck.sh')], { input: n + '\n' + v + '\ny\n', env: Object.assign({}, process.env, { PATH: bin + ':' + process.env.PATH }) }); return { t: String(o.stdout), e: R.envRead(text(kd, 'dcpos.env')) }; };
    let c = change({ DCPOS_CPTERM_HSN: 'SER111', DCPOS_CPTERM_HSN_2: 'SER222', DCPOS_CPTERM_HSN_3: 'SER222' }, 9, 'NEW999'); say(/7\. .*store 1 \(Main Street\) - now SER111/.test(c.t) && /9\. .*store 2 \(Second Street\)/.test(c.t) && c.e.DCPOS_CPTERM_HSN === 'SER111' && c.e.DCPOS_CPTERM_HSN_2 === 'NEW999' && c.e.DCPOS_CPTERM_HSN_3 === 'NEW999', 'each counter by its name; a new reader goes to its own counter and its route', c);
    const P2 = { DCPOS_CARDPOINTE_SITE: 'fts', DCPOS_CARDPOINTE_MID: '1', DCPOS_CARDPOINTE_PASS: 'same', DCPOS_CARDPOINTE_PASS_2: 'same' }; c = change(P2, 3, 'it\'s "$x"'); say(c.e.DCPOS_CARDPOINTE_PASS_2 === 'it\'s "$x"' && c.e.DCPOS_CARDPOINTE_PASS === 'it\'s "$x"', 'one account\'s password changes wherever it is written', c.e);
    c = change(Object.assign({ DCPOS_CARDPOINTE_SITE_2: 'bcc' }, P2), 3, 'new'); say(c.e.DCPOS_CARDPOINTE_PASS === 'new' && c.e.DCPOS_CARDPOINTE_PASS_2 === 'same', 'another account with the same password keeps its own', c.e);
    const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'setup/card-reader.js')], { input: 'fts\n' }); say(r.status === 1 && /own window/.test(String(r.stderr)), 'it does not take answers from a program: the owner types them', String(r.stderr));
  }
  S.close(); made.forEach(function (d) { fs.rmSync(d, { recursive: true, force: true }); }); console.log(bad ? '\n' + bad + ' WRONG' : '\nAll good.'); process.exit(bad ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
