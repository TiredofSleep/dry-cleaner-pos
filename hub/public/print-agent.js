const http = require('http');
const fs   = require('fs');
const os   = require('os');
const path = require('path');
const cp   = require('child_process');
const crypto = require('crypto');

const AGENT_VERSION = 8;

let CFG = { port: 8091, printers: {} };
function localCfgCandidates() {
  const c = [];
  if (process.env.LOCALAPPDATA) c.push(path.join(process.env.LOCALAPPDATA, 'DcposPrintAgent'));
  try { c.push(path.join(os.homedir(), 'AppData', 'Local', 'DcposPrintAgent')); } catch (e) {}
  try { const u = os.userInfo().username; if (u) c.push(path.join('C:', 'Users', u, 'AppData', 'Local', 'DcposPrintAgent')); } catch (e) {}
  try { c.push(path.join(os.homedir(), '.dcpos-print-agent')); } catch (e) {}
  return c;
}
const LOCALCFGDIR = (function () {
  if (process.env.DCPOS_SMOKE === '1' && process.env.DCPOS_AGENT_LOCALCFG_DIR) return process.env.DCPOS_AGENT_LOCALCFG_DIR;
  const cands = localCfgCandidates();
  for (const d of cands) { try { if (fs.existsSync(path.join(d, 'print-agent.config.json'))) return d; } catch (e) {} }
  return cands[0] || path.join(os.homedir(), '.dcpos-print-agent');
})();
const LOCALCFG  = path.join(LOCALCFGDIR, 'print-agent.config.json');
const STARTLOG = path.join(os.tmpdir(), 'dcpos-print-agent-start.log');
function startLog(obj) { try { fs.appendFileSync(STARTLOG, new Date().toISOString() + ' ' + JSON.stringify(obj) + String.fromCharCode(10)); } catch (e) {} }
startLog({ pid: process.pid, cwd: process.cwd(), dirname: __dirname, LOCALAPPDATA: process.env.LOCALAPPDATA || null, USERPROFILE: process.env.USERPROFILE || null, homedir: (function(){ try { return os.homedir(); } catch (e) { return 'ERR ' + e.message; } })(), user: (function(){ try { return os.userInfo().username; } catch (e) { return 'ERR ' + e.message; } })(), candidates: localCfgCandidates(), chosen: LOCALCFGDIR, localExists: fs.existsSync(LOCALCFG) });
const SYNCEDCFG = path.join(__dirname, 'print-agent.config.json');
let CFGFROM = '';
try {
  if (fs.existsSync(LOCALCFG)) {
    Object.assign(CFG, JSON.parse(fs.readFileSync(LOCALCFG, 'utf8')));
    CFGFROM = LOCALCFG;
    console.log('Loaded printer config from ' + LOCALCFG + '  (local to this PC — sync cannot touch it)');
  } else {
    Object.assign(CFG, JSON.parse(fs.readFileSync(SYNCEDCFG, 'utf8')));
    CFGFROM = SYNCEDCFG;
    console.log('Loaded print-agent.config.json from the synced folder.');
    console.log('   ⚠ That file is SHARED — a OneDrive sync or git pull can overwrite this PC\'s printer names.');
    console.log('   To make this PC\'s settings permanent, copy it somewhere only this PC can see:');
    console.log('       mkdir "' + LOCALCFGDIR + '"');
    console.log('       copy "' + SYNCEDCFG + '" "' + LOCALCFG + '"');
    console.log('   then edit that copy. The agent prefers it automatically from the next restart.');
  }
} catch (e) {
  console.log('⚠ No printer config found — create one with your printer name(s) (see setup/PRINTING.md).');
  console.log('   Preferred location (safe from sync): ' + LOCALCFG);
}
setTimeout(function(){
  const ph = cfgPlaceholders();
  if (ph.length) {
    console.log('');
    console.log('⚠⚠  print-agent.config.json IS NOT FINISHED — these are still template text, not printer names:');
    ph.forEach(p => console.log('      ' + p));
    console.log('    Jobs for those stores will fall back to another printer (wrong coloured paper) until you');
    console.log('    put the real Windows printer name in. Run  Get-Printer | Select Name  to see the names.');
    console.log('');
  }
}, 0);

const PS1 = path.join(__dirname, 'print-text.ps1');

let lastPrintAt = 0;
(function watchSelf(){
  const WATCH_MS = Number(process.env.DCPOS_AGENT_WATCH_MS || 60000);
  const files = [__filename, PS1, CFGFROM].filter(Boolean);
  const boot = {};
  files.forEach(function(f){ try { boot[f] = fs.statSync(f).mtimeMs; } catch (e) { boot[f] = 0; } });
  setInterval(function(){
    try {
      for (const f of files) {
        const m = fs.statSync(f).mtimeMs;
        if (boot[f] && m && m !== boot[f]) {
          if (Date.now() - lastPrintAt < 10000) return;
          console.log('↻ agent code updated on disk — restarting to load it (keep-alive loop respawns me)');
          process.exit(0);
        }
      }
    } catch (e) {}
  }, WATCH_MS);
})();

const UPDATE_KEYS = [];
const SIG_FILE = 'print-agent.sig.json';
const HUB_ALLOW = [].concat(CFG.hubs || []).map(function (h) { try { return new URL(String(h)).origin; } catch (e) { return ''; } }).filter(Boolean);
const HUB_RETIRED = {};
const POKE_HEADER = 'x-dcpos-agent';
const LOCAL_HOST = /^(127\.0\.0\.1|localhost|\[::1\]):\d+$/i;
const UPDATE_FILES = ['print-agent.js', 'print-text.ps1'];
/* @print @hub — the one place an update may come from, as an origin */
function hubOrigin(u, anyPath) {
  try {
    const x = new URL(String(u == null ? '' : u));
    if (x.username || x.password || x.search || x.hash || (!anyPath && x.pathname && x.pathname !== '/')) return '';
    if (process.env.DCPOS_SMOKE === '1' && process.env.DCPOS_AGENT_TEST_HUB && x.origin === new URL(process.env.DCPOS_AGENT_TEST_HUB).origin) return x.origin;
    return HUB_ALLOW.indexOf(x.origin) >= 0 ? x.origin : '';
  } catch (e) { return ''; }
}
/* @print @hub — the hub address remembered in the config, read once at start */
function rememberedHub(u) {
  const s = String(u || '').trim(); if (!s) return '';
  let host = ''; try { host = new URL(s).hostname; } catch (e) { host = ''; }
  if (HUB_RETIRED[host]) return HUB_RETIRED[host];
  return hubOrigin(s, true);
}
/* @print @hub — may an update come from this address */
function hubAllowed(u) { return !!hubOrigin(u); }
/* @print @permission — may this request change the agent */
function pokeRefusal(req) {
  const h = (req && req.headers) || {};
  if (String(h[POKE_HEADER] || '') !== '1') return 'only the POS may ask this: the X-Dcpos-Agent header is missing (from a terminal on this PC: curl -H "X-Dcpos-Agent: 1" ...)';
  if (!LOCAL_HOST.test(String(h.host || ''))) return 'only this PC may ask this: the request was addressed to ' + String(h.host || 'no host').slice(0, 80) + ', not to 127.0.0.1 or localhost (a web page that renamed itself to this PC is refused)';
  if (h.origin !== undefined && !hubOrigin(String(h.origin))) return 'only a page of the shop\'s hub may ask this: ' + String(h.origin).slice(0, 80) + ' is not on the allowlist';
  return null;
}
/* @print @permission */
function pageRefusal(req) {
  const h = (req && req.headers) || {};
  if (h.origin !== undefined) return hubOrigin(String(h.origin)) ? null : 'only a page of the shop\'s hub may print here: ' + String(h.origin).slice(0, 80) + ' is not on the allowlist';
  const site = String(h['sec-fetch-site'] || '');
  return (site && site !== 'none') ? 'only a page of the shop\'s hub may print here: a web page asked without saying which' : null;
}
let UPDATE_HUB = rememberedHub(CFG.hubUrl);
if (CFG.hubUrl && UPDATE_HUB !== String(CFG.hubUrl).replace(/\/+$/, '')) console.log('🛰 the remembered hub ' + String(CFG.hubUrl).slice(0, 120) + ' → ' + (UPDATE_HUB || 'not used (not on the allowlist)'));
let updateBusy = false, lastUpdateCheck = 0, updatePausedUntil = 0;
const MAX_FILE = 2e6;
const FETCH_MS = 60000;
/* @print @hub */
function fetchText(u, cb0) {
  let told = false, rq = null;
  const limit = setTimeout(() => { cb(new Error('took too long')); if (rq) rq.destroy(); }, FETCH_MS);
  const cb = function (e, b) { if (told) return; told = true; clearTimeout(limit); cb0(e, b); };
  const lib = u.indexOf('https:') === 0 ? require('https') : http;
  rq = lib.get(u, { timeout: 15000 }, r => {
    r.on('error', cb);
    if (r.statusCode !== 200) { cb(new Error('HTTP ' + r.statusCode)); rq.destroy(); return; }
    const ch = []; let n = 0; r.on('data', c => { n += c.length; if (n > MAX_FILE) { cb(new Error('too large')); rq.destroy(); return; } ch.push(c); });
    r.on('end', () => { if (r.complete) cb(null, Buffer.concat(ch)); else cb(new Error('cut off')); });
    r.on('close', () => cb(new Error('cut off')));
  });
  rq.on('timeout', () => { cb(new Error('timeout')); rq.destroy(); });
  rq.on('error', cb);
}
/* @print @hub */
function newestHere() {
  try { const m = /^const AGENT_VERSION = (\d+);/m.exec(fs.readFileSync(__filename, 'utf8')); return Math.max(AGENT_VERSION, m ? Number(m[1]) : 0); } catch (e) { return AGENT_VERSION; }
}
/* @print @hub */
function putFiles(names, got) {
  const dir = __dirname, order = names.slice().sort(function (a, b) { return (a === 'print-agent.js') - (b === 'print-agent.js'); }), was = {}, put = [];
  try {
    order.forEach(function (n) { const f = path.join(dir, n); try { fs.closeSync(fs.openSync(f, 'r+')); fs.renameSync(f, f); was[n] = fs.readFileSync(f); } catch (e) { if (e.code !== 'ENOENT') throw e; } });
    order.forEach(function (n) { fs.writeFileSync(path.join(dir, n + '.new'), got[n]); });
    order.forEach(function (n) { fs.renameSync(path.join(dir, n + '.new'), path.join(dir, n)); put.push(n); });
  } catch (e) {
    put.forEach(function (n) { try { if (was[n]) fs.writeFileSync(path.join(dir, n), was[n]); } catch (e2) {} });
    order.forEach(function (n) { try { fs.unlinkSync(path.join(dir, n + '.new')); } catch (e2) {} });
    throw e;
  }
}
function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
/* @print @hub @permission */
function readSigned(buf) {
  let j; try { j = JSON.parse(buf.toString('utf8')); } catch (e) { throw new Error('the signed list cannot be read'); }
  if (!j || typeof j.signed !== 'string' || typeof j.sig !== 'string') throw new Error('the signed list is missing its signature');
  const good = UPDATE_KEYS.some(function (k) {
    try { return crypto.verify(null, Buffer.from(j.signed, 'utf8'), crypto.createPublicKey({ key: Buffer.from(k, 'base64'), format: 'der', type: 'spki' }), Buffer.from(j.sig, 'base64')); } catch (e) { return false; }
  });
  if (!good) throw new Error('NOT SIGNED BY THE SHOP — refused');
  let m; try { m = JSON.parse(j.signed); } catch (e) { m = null; }
  if (!m || m.what !== 'dcpos-print-agent' || !Number.isInteger(m.v) || m.v < 1 || !m.files || !UPDATE_FILES.every(function (n) { return /^[0-9a-f]{64}$/.test(String(m.files[n])); })) throw new Error('the signed list is not a print agent release');
  return m;
}
/* @print @hub */
function trialRun(files, v, cb) {
  const dir = path.join(LOCALCFGDIR, 'trial-' + process.pid + '-' + Date.now()), cfgDir = path.join(dir, 'cfg');
  let child = null, over = false, why = '';
  try { fs.readdirSync(LOCALCFGDIR).filter(function (n) { return /^trial-\d+-\d+$/.test(n); }).forEach(function (n) { fs.rmSync(path.join(LOCALCFGDIR, n), { recursive: true, force: true }); }); } catch (e) {}
  const said = function () { return ((/^\S*Error\b.*$/m.exec(why) || [why])[0]).replace(/\s+/g, ' ').slice(0, 160); };
  const end = function (err) {
    if (over) return; over = true; clearTimeout(limit);
    try { if (child) child.kill(); } catch (e) {}
    setTimeout(function () { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} cb(err); }, 300);
  };
  const limit = setTimeout(function () { end(new Error('it did not start here within 20 s' + (why ? ' (' + said() + ')' : ''))); }, 20000);
  const probe = http.createServer(); probe.on('error', end);
  probe.listen(0, '127.0.0.1', function () {
    const port = probe.address().port;
    probe.close(function () {
      try {
        fs.mkdirSync(cfgDir, { recursive: true });
        UPDATE_FILES.forEach(function (n) { fs.writeFileSync(path.join(dir, n), files[n]); });
        fs.writeFileSync(path.join(cfgDir, 'print-agent.config.json'), JSON.stringify({ port: port, printers: {} }));
        const env = Object.assign({}, process.env, { DCPOS_SMOKE: '1', DCPOS_AGENT_LOCALCFG_DIR: cfgDir }); delete env.DCPOS_AGENT_TEST_HUB;
        child = cp.spawn(process.execPath, [path.join(dir, 'print-agent.js')], { cwd: dir, env: env, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
      } catch (e) { return end(e); }
      child.stderr.on('data', function (d) { why = (why + d).slice(0, 4000); });
      child.on('error', end);
      child.on('exit', function (code) { end(new Error('it stopped by itself (' + code + ') ' + said())); });
      const ask = function () {
        if (over) return;
        const rq = http.get({ host: '127.0.0.1', port: port, path: '/health', timeout: 2000 }, function (r) {
          let t = ''; r.on('data', function (d) { t += d; }); r.on('end', function () {
            let h = null; try { h = JSON.parse(t); } catch (e) {}
            if (h && h.ok && h.version === v && h.ps1 === true) return end(null);
            end(new Error('it answered as version ' + (h && h.version) + ', not ' + v));
          });
        });
        rq.on('timeout', function () { rq.destroy(); }); rq.on('error', function () { setTimeout(ask, 250); });
      };
      setTimeout(ask, 250);
    });
  });
}
let LAST_UPDATE = null;
/* @print @hub — asks the hub for its signed list, then for the files only when they differ from what is here */
function checkHubUpdate(why, done0) {
  const done = function (e, r) { if (r && !r.skipped) LAST_UPDATE = { at: new Date().toISOString(), why: why, result: r.error ? 'not updated: ' + String(r.error).slice(0, 220) : (r.updated ? 'updated to v' + r.v : (r.waiting || 'current')) }; if (done0) done0(e, r); };
  const base = hubOrigin(UPDATE_HUB);
  if (!base || updateBusy) return done(null, { skipped: true });
  if (Date.now() < updatePausedUntil) return done(null, { skipped: 'paused', pausedUntil: updatePausedUntil });
  if (Date.now() - lastPrintAt < 10000) return done(null, { skipped: 'printing' });
  updateBusy = true; lastUpdateCheck = Date.now();
  const dir = __dirname;
  const fail = function (m) { updateBusy = false; console.log('🛰 hub update check (' + why + '): ' + m + ' — nothing changed here'); done(null, { error: m }); };
  fetchText(base + '/' + SIG_FILE, function (err, buf) {
    if (err) return fail(SIG_FILE + ': ' + err.message);
    let m; try { m = readSigned(buf); } catch (e) { return fail(e.message); }
    if (m.v < newestHere()) return fail('the signed release is v' + m.v + ', older than this agent (v' + newestHere() + ')');
    if (Array.isArray(m.only) && m.only.length && m.only.map(function (x) { return String(x).toLowerCase(); }).indexOf(os.hostname().toLowerCase()) < 0) { updateBusy = false; return done(null, { waiting: 'v' + m.v + ' goes to another counter first' }); }
    const changed = UPDATE_FILES.filter(function (n) { let cur = null; try { cur = fs.readFileSync(path.join(dir, n)); } catch (e) {} return !cur || sha256(cur) !== m.files[n]; });
    if (!changed.length) { updateBusy = false; return done(null, { current: true }); }
    const got = {}; let left = UPDATE_FILES.length, bad = null;
    UPDATE_FILES.forEach(function (name) {
      fetchText(base + '/' + name, function (err2, b2) {
        if (err2) bad = bad || (name + ': ' + err2.message);
        else if (sha256(b2) !== m.files[name]) bad = bad || (name + ' is not the file that was signed — refused');
        else got[name] = b2;
        if (--left) return;
        if (bad) return fail(bad);
        trialRun(got, m.v, function (err3) {
          if (err3) return fail('v' + m.v + ' was tried out and not taken: ' + err3.message);
          if (Date.now() - lastPrintAt < 10000 || Date.now() < updatePausedUntil) { updateBusy = false; return done(null, { skipped: 'printing' }); }
          if (m.v < newestHere()) return fail('the signed release is v' + m.v + ', older than this agent (v' + newestHere() + ')');
          try { putFiles(changed, got); } catch (e) { return fail('could not write the update: ' + e.message); }
          updateBusy = false;
          console.log('🛰 updated from the hub to v' + m.v + ' (signed): ' + changed.join(', ') + ' — restarting to load it (the loop/supervisor respawns me)');
          done(null, { updated: changed, v: m.v });
          setTimeout(function () { process.exit(0); }, 300);
        });
      });
    });
  });
}
/* @print @hub — a poke named this hub */
function rememberHub(u) {
  u = hubOrigin(u);
  if (!u) return false;
  if (u !== UPDATE_HUB) {
    UPDATE_HUB = u;
    try { if (!fs.existsSync(LOCALCFGDIR)) fs.mkdirSync(LOCALCFGDIR, { recursive: true });
      let j = null; try { j = JSON.parse(fs.readFileSync(LOCALCFG, 'utf8')); } catch (e) { j = null; }
      if (!j) j = JSON.parse(JSON.stringify(CFG));
      j.hubUrl = u; fs.writeFileSync(LOCALCFG, JSON.stringify(j, null, 2));
      console.log('🛰 will keep myself current from ' + u + '  (remembered in ' + LOCALCFG + ')');
    } catch (e) { console.log('🛰 could not remember the hub address: ' + e.message); }
  }
  return true;
}
setInterval(function () { checkHubUpdate('timer'); }, Number(process.env.DCPOS_AGENT_HUB_MS || 10 * 60000));
if (UPDATE_HUB) setTimeout(function () { checkHubUpdate('startup'); }, 5000);

/* @print @permission */
function cors(res) {
  if (res.shopPage) res.setHeader('Access-Control-Allow-Origin', res.shopPage);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Dcpos-Agent');
  res.setHeader('Access-Control-Allow-Methods', 'POST,GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
}
function send(res, code, obj) { cors(res); res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); }

function withHeader(storeId, text) {
  const h = CFG.headers && CFG.headers[String(storeId)];
  let headLines = [];
  if (Array.isArray(h)) headLines = h.slice();
  else if (typeof h === 'string' && h) headLines = h.split('\n');
  if (!headLines.length) return text || '';

  const bodyLines = (text || '').split('\n');
  let maxLen = 0;
  for (const l of headLines.concat(bodyLines)) if (l.length > maxLen) maxLen = l.length;

  const centered = headLines.map(function (l) {
    const pad = Math.max(0, Math.floor((maxLen - l.length) / 2));
    return ' '.repeat(pad) + l;
  });
  return centered.join('\n') + '\n' + (text || '');
}

function orderNumberFrom(text) {
  if (!text) return '';
  if (/^[ \t]*PICKUP RECEIPT[ \t]*$/m.test(text)) return '';
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].trim().match(/^\*([0-9A-Za-z][0-9A-Za-z\-\. ]*)\*$/);
    if (m) return m[1].trim();
  }
  let m = text.match(/Order:\s*([0-9A-Za-z][0-9A-Za-z\-]*)/);  if (m) return m[1];
  m = text.match(/BAG\s+([0-9A-Za-z][0-9A-Za-z\-]*)/);          if (m) return m[1];
  m = text.match(/\b(\d{1,2}-\d{2}-\d{2}-\d{2}-\d{3,4}(?:-\d+)?)\b/); if (m) return m[1];
  return '';
}

function piecesFrom(text) {
  if (!text) return '';
  let m = text.match(/\((\d+)\s*pcs?\)/i);
  if (m) return m[1];
  m = text.match(/Total pieces\D+(\d+)/i);
  if (m) return m[1];
  return '';
}

function injectBarcodeMarker(text, bc) {
  if (!bc) return text;
  const marker = '[[BARCODE]]';
  const blockRe = /[▀-▟]/;
  const starRe  = /^\s*\*[0-9A-Za-z].*\*\s*$/;
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (blockRe.test(lines[i])) {
      lines[i] = marker;
      if (i > 0 && starRe.test(lines[i - 1])) lines.splice(i - 1, 1);
      return lines.join('\n');
    }
  }
  for (let i = 0; i < lines.length; i++) { if (/scan barcode/i.test(lines[i])) { lines[i] = marker; return lines.join('\n'); } }
  for (let i = 0; i < lines.length; i++) { if (starRe.test(lines[i]))          { lines[i] = marker; return lines.join('\n'); } }
  lines.push(marker);
  return lines.join('\n');
}

function isPlaceholder(v) {
  return /replace\s*with|your\s.*printer\s*name|printer\s*name\s*here|^<.*>$/i.test(String(v || '').trim());
}
function printerFor(storeId) {
  const exact = CFG.printers[String(storeId)];
  if (exact && !isPlaceholder(exact)) return { name: exact, via: '' };
  const why = exact ? ' (store ' + storeId + ' is still the unfilled template line)' : '';
  if (CFG.printers.default && !isPlaceholder(CFG.printers.default)) return { name: CFG.printers.default, via: ' (default)' + why };
  const uniq = Array.from(new Set(Object.values(CFG.printers).filter(v => v && !isPlaceholder(v))));
  if (uniq.length === 1) return { name: uniq[0], via: ' (only printer)' + why };
  return null;
}
function cfgPlaceholders() {
  return Object.keys(CFG.printers || {}).filter(k => isPlaceholder(CFG.printers[k]))
    .map(k => k + ' = "' + CFG.printers[k] + '"');
}

function printJob(storeId, text, rack, copies, qrB64, cb) {
  lastPrintAt = Date.now();
  const pick = printerFor(storeId);
  if (!pick) return cb(new Error('No printer configured for store ' + storeId + ' and no default (check print-agent.config.json — see setup/PRINTING.md)'));
  const printer = pick.name;
  if (pick.via) console.log('… store ' + storeId + ' has no exact printer — using "' + printer + '"' + pick.via);

  const bc = orderNumberFrom(text);
  const pcs = piecesFrom(text);
  const prepared = injectBarcodeMarker(withHeader(storeId, text), bc);

  const tmp = path.join(os.tmpdir(), 'dcpos-' + process.pid + '-' + Date.now() + '.txt');
  try { fs.writeFileSync(tmp, prepared, 'utf8'); } catch (e) { return cb(e); }

  let qrFile = '';
  if (qrB64) { try { qrFile = path.join(os.tmpdir(), 'dcpos-qr-' + process.pid + '-' + Date.now() + '.png'); fs.writeFileSync(qrFile, Buffer.from(qrB64, 'base64')); } catch (e) { qrFile = ''; } }

  const args = [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', PS1,
    '-TextFile', tmp, '-Printer', printer, '-Rack', (rack || ''), '-Copies', String(copies || 1),
    '-Barcode', (bc || ''), '-Pieces', (pcs || '')
  ];
  if (qrFile) args.push('-QRFile', qrFile);
  cp.execFile('powershell.exe', args, { timeout: 20000 }, function (err, stdout, stderr) {
    setTimeout(function () { try { fs.unlinkSync(tmp); } catch (e) {} if (qrFile) { try { fs.unlinkSync(qrFile); } catch (e) {} } }, 5000);
    if (err) return cb(new Error('print failed: ' + ((stderr || err.message || '').toString().trim())));
    cb(null, printer);
  });
}

http.createServer(function (req, res) {
  res.shopPage = hubOrigin(String(req.headers.origin || ''));
  if (!LOCAL_HOST.test(String(req.headers.host || ''))) return send(res, 403, { ok: false, error: 'this PC answers only to its own name (localhost or 127.0.0.1)' });
  if (req.method === 'OPTIONS') return send(res, 200, { ok: true });
  if (req.url === '/health')    return send(res, 200, { ok: true, agent: 'dcpos-print', version: AGENT_VERSION, station: os.hostname(), printers: CFG.printers, ps1: fs.existsSync(PS1), unconfigured: cfgPlaceholders(), updatePaused: (Date.now() < updatePausedUntil ? new Date(updatePausedUntil).toISOString() : false), hub: UPDATE_HUB || null  , signed: true, node: process.version, lastUpdate: LAST_UPDATE   });
  if (req.url.indexOf('/test') === 0 || req.url === '/print') { const no = pageRefusal(req); if (no) { console.log('🔒 refused ' + req.url.split('?')[0] + ': ' + no); return send(res, 403, { ok: false, error: no }); } }
  if (req.url.indexOf('/test') === 0) {
    let sid = '1';
    try { sid = new URL(req.url, 'http://x').searchParams.get('store') || Object.keys(CFG.printers).filter(k => k !== 'default')[0] || '1'; } catch (e) {}
    const t = '   PRINT AGENT SELF-TEST\n================================\n' +
              'Station: ' + os.hostname() + '\nAgent:   v' + AGENT_VERSION + '\nStore:   ' + sid + '\n' +
              'Order: TEST-1234\n*TEST-1234*\n--------------------------------\nBAG TEST  (5 pcs)\n--------------------------------\n' +
              'A REAL barcode must show above.\nScan it — it should read\nTEST-1234. If you see blocky\ncharacters instead, the agent\ndid not draw it: see\nsetup/PRINTING.md\n';
    printJob(sid, t, 'STOP 7', 1, '', function (err, printer) {
      if (err) { console.log('✗ self-test:', err.message); return send(res, 500, { ok: false, version: AGENT_VERSION, error: err.message }); }
      console.log('✓ self-test → "' + printer + '"');
      send(res, 200, { ok: true, version: AGENT_VERSION, printer: printer });
    });
    return;
  }
  if (req.url.indexOf('/update') === 0) { const no = pokeRefusal(req); if (no) { console.log('🔒 refused ' + req.url.split('?')[0] + ': ' + no); return send(res, 403, { ok: false, error: no }); } }
  if (req.url.indexOf('/update/pause') === 0) {
    const ra = String(req.socket.remoteAddress || '');
    if (ra !== '127.0.0.1' && ra !== '::1' && ra !== '::ffff:127.0.0.1') return send(res, 403, { ok: false, error: 'pause is loopback-only' });
    let min = 15; try { min = Number(new URL(req.url, 'http://x').searchParams.get('min')) || 15; } catch (e) {}
    if (min > 60) min = 60; if (min < 1) min = 1;
    updatePausedUntil = Date.now() + min * 60000;
    console.log('🛑 self-update PAUSED for ' + min + ' min (until ' + new Date(updatePausedUntil).toLocaleTimeString() + ') — auto-resumes');
    return send(res, 200, { ok: true, pausedUntil: updatePausedUntil, minutes: min });
  }
  if (req.url.indexOf('/update/resume') === 0) {
    const ra = String(req.socket.remoteAddress || '');
    if (ra !== '127.0.0.1' && ra !== '::1' && ra !== '::ffff:127.0.0.1') return send(res, 403, { ok: false, error: 'resume is loopback-only' });
    updatePausedUntil = 0; console.log('▶️ self-update resumed');
    return send(res, 200, { ok: true });
  }
  if (req.url.indexOf('/update') === 0) {
    let hub = ''; try { hub = new URL(req.url, 'http://x').searchParams.get('hub') || ''; } catch (e) {}
    if (hub && !rememberHub(hub)) return send(res, 400, { ok: false, error: 'that hub address is not on the allowlist (an https address of a listed name, with no port or path)', allow: HUB_ALLOW });
    if (!UPDATE_HUB) return send(res, 400, { ok: false, error: 'no hub address known yet — poke with ?hub=' });
    return checkHubUpdate('poke', function (e, r) { send(res, 200, Object.assign({ ok: true, hub: UPDATE_HUB, version: AGENT_VERSION }, r || {})); });
  }
  if (req.url === '/print' && req.method === 'POST') {
    let body = '';
    req.on('data', d => { body += d; if (body.length > 4e6) req.destroy(); });
    req.on('end', function () {
      let j; try { j = JSON.parse(body); } catch (e) { return send(res, 400, { ok: false, error: 'bad JSON' }); }
      printJob(j.storeId, j.text || '', j.rack || '', Number(j.copies) || 1, j.qr || '', function (err, printer) {
        if (err) { console.log('✗', err.message); return send(res, 500, { ok: false, error: err.message }); }
        console.log('✓ store ' + j.storeId + ' -> "' + printer + '"' + (j.rack ? '  RACK ' + j.rack : ''));
        send(res, 200, { ok: true, printer: printer });
      });
    });
    return;
  }
  send(res, 404, { ok: false, error: 'not found' });
}).listen(CFG.port, '127.0.0.1', function () {
  console.log('🖨  Print agent on http://localhost:' + CFG.port + '  (plain + fast)');
  console.log('    Printers:', JSON.stringify(CFG.printers));
});
