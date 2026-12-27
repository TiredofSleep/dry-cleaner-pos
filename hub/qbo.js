'use strict';
function kit(env) {
  var process = { env: env.ENV || {} }, fs = env.fs || require('fs'), path = env.path || require('path'), http = env.http || require('http'), https = env.https || require('https'), crypto = env.crypto || require('crypto'), DATADIR = env.DATADIR, readDB = env.readDB, send = env.send || function () {}, reqKeyOk = function () { return true; }, keyErr = function () { return ''; }, HUBKEY = '', console = env.console || { log: function () {} };
/* @hub @report */
function httpsJson(method, host, reqPath, headers, bodyObj, timeoutMs){
  return new Promise((resolve) => {
    const data = bodyObj ? JSON.stringify(bodyObj) : null;
    const _local = /^127\.0\.0\.1:(\d+)$/.exec(String(host||''));
    const opts = { method, host: _local ? '127.0.0.1' : host, port: _local ? Number(_local[1]) : undefined, path: reqPath, headers: Object.assign({ 'Content-Type':'application/json', 'Accept':'application/json' }, headers || {}) };
    if (data) opts.headers['Content-Length'] = Buffer.byteLength(data);
    const rq = (_local ? http : https).request(opts, (resp) => { let buf=''; resp.on('data', d => buf += d); resp.on('end', () => { let j=null; try { j = JSON.parse(buf); } catch(e){} resolve({ status: resp.statusCode, json: j, raw: buf }); }); });
    rq.on('error', (e) => resolve({ status:0, json:null, error: e.message }));
    rq.setTimeout(timeoutMs || 20000, () => { rq.destroy(); resolve({ status:0, json:null, error:'timeout' }); });
    if (data) rq.write(data);
    rq.end();
  });
}
/* @hub @report */
function httpsForm(method, host, reqPath, headers, formObj){
  return new Promise((resolve) => {
    const data = Object.keys(formObj||{}).map(k => encodeURIComponent(k)+'='+encodeURIComponent(formObj[k])).join('&');
    const _local = /^127\.0\.0\.1:(\d+)$/.exec(String(host||''));
    const opts = { method, host: _local ? '127.0.0.1' : host, port: _local ? Number(_local[1]) : undefined, path: reqPath,
      headers: Object.assign({ 'Content-Type':'application/x-www-form-urlencoded', 'Accept':'application/json', 'Content-Length': Buffer.byteLength(data) }, headers||{}) };
    const rq = (_local ? http : https).request(opts, (resp) => { let buf=''; resp.on('data', d => buf += d); resp.on('end', () => { let j=null; try { j = JSON.parse(buf); } catch(e){} resolve({ status: resp.statusCode, json: j, raw: buf }); }); });
    rq.on('error', (e) => resolve({ status:0, json:null, error: e.message }));
    rq.setTimeout(20000, () => { rq.destroy(); resolve({ status:0, json:null, error:'timeout' }); });
    rq.write(data); rq.end();
  });
}
/* @storage @hub */
function writeAtomic(file, text){
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}
const QB = {
  clientId: process.env.DCPOS_QBO_CLIENT_ID || '',
  secret:   process.env.DCPOS_QBO_CLIENT_SECRET || '',
  env:      (process.env.DCPOS_QBO_ENV || 'production').toLowerCase(),
  redirect: process.env.DCPOS_QBO_REDIRECT || ''
};
/* @report @settings */
function qbConfigured(){ return !!(QB.clientId && QB.secret && QB.redirect); }
/* @report @settings */
function qbAuthHost(){  return process.env.DCPOS_QBO_AUTH_HOST  || 'appcenter.intuit.com'; }
/* @report @settings */
function qbTokenHost(){ return process.env.DCPOS_QBO_TOKEN_HOST || 'oauth.platform.intuit.com'; }
/* @report @settings */
function qbApiHost(){   return process.env.DCPOS_QBO_API_HOST   || (QB.env === 'sandbox' ? 'sandbox-quickbooks.api.intuit.com' : 'quickbooks.api.intuit.com'); }
const QBTOKFILE = path.join(DATADIR, 'qbo-tokens.json');
let QBTOK = {}, QBTOK_UNREADABLE = null; try { QBTOK = JSON.parse(fs.readFileSync(QBTOKFILE, 'utf8')) || {}; } catch (e) { QBTOK = {}; if (e && e.code && e.code !== 'ENOENT') QBTOK_UNREADABLE = String(e.code); }
if (QBTOK_UNREADABLE) console.log('⚠ QuickBooks tokens file cannot be read (qbo-tokens.json: ' + QBTOK_UNREADABLE + ') — the hub will not write over it; give it back to the hub\'s user (chown dcpos:dcpos) and restart');
/* @report @storage */
function qbSaveTok(){ if (QBTOK_UNREADABLE) { console.log('⚠ QuickBooks tokens file cannot be read (qbo-tokens.json: ' + QBTOK_UNREADABLE + ') — not written over'); return; } try { writeAtomic(QBTOKFILE, JSON.stringify(QBTOK)); } catch (e) {} }
const QBSTATE = Object.create(null);
/* @report */
function qbBasicAuth(){ return 'Basic ' + Buffer.from(QB.clientId + ':' + QB.secret).toString('base64'); }
/* @report */
function qbAuthUrl(state){ return 'https://' + qbAuthHost() + '/connect/oauth2?client_id=' + encodeURIComponent(QB.clientId) +
  '&response_type=code&scope=' + encodeURIComponent('com.intuit.quickbooks.accounting') +
  '&redirect_uri=' + encodeURIComponent(QB.redirect) + '&state=' + encodeURIComponent(state); }
/* @report @storage */
function qbStoreTokens(t, realmId){
  if (!t || !t.access_token) return false;
  QBTOK.access_token = t.access_token;
  if (t.refresh_token) QBTOK.refresh_token = t.refresh_token;
  QBTOK.expires_at = Date.now() + ((+t.expires_in || 3600) - 60) * 1000;
  if (t.x_refresh_token_expires_in) QBTOK.refresh_expires_at = Date.now() + (+t.x_refresh_token_expires_in) * 1000;
  if (realmId) QBTOK.realmId = String(realmId);
  QBTOK.connected_at = QBTOK.connected_at || Date.now();
  qbSaveTok(); return true;
}
/* @report */
async function qbRefresh(){
  if (!QBTOK.refresh_token) return { ok:false, error:'not connected' };
  const r = await httpsForm('POST', qbTokenHost(), '/oauth2/v1/tokens/bearer', { 'Authorization': qbBasicAuth() },
    { grant_type:'refresh_token', refresh_token: QBTOK.refresh_token });
  if (r.json && r.json.access_token) { qbStoreTokens(r.json, QBTOK.realmId); return { ok:true }; }
  return { ok:false, error:(r.json && (r.json.error_description || r.json.error)) || ('http ' + r.status) };
}
/* @report */
async function qbAccessToken(){
  if (!QBTOK.access_token || !QBTOK.realmId) return null;
  if (Date.now() >= (QBTOK.expires_at || 0)) { const r = await qbRefresh(); if (!r.ok) return null; }
  return QBTOK.access_token;
}
/* @report */
async function qbApiGet(reqPath){
  const tok = await qbAccessToken(); if (!tok) return { status:0, json:null, error:'not connected' };
  return httpsJson('GET', qbApiHost(), reqPath, { 'Authorization':'Bearer ' + tok }, null);
}
/* @report @money */
function qbReportGroup(rep, group){
  let found = null;
  (function walk(rows){ if (!rows) return; const arr = Array.isArray(rows) ? rows : (rows.Row || []);
    for (const r of arr) { if (!r) continue;
      if (r.group === group) { const sd = (r.Summary && r.Summary.ColData) || r.ColData; if (sd && sd.length) { const v = parseFloat(sd[sd.length-1].value); if (isFinite(v)) found = v; } }
      if (r.Rows) walk(r.Rows); } })(rep && rep.Rows);
  return found;
}
/* @report @money */
async function qbPull(startISO, endISO){
  if (!qbConfigured()) return { ok:false, error:'not configured' };
  if (!QBTOK.realmId) return { ok:false, error:'not connected' };
  const r = await qbApiGet('/v3/company/' + encodeURIComponent(QBTOK.realmId) + '/reports/ProfitAndLoss?start_date=' + startISO + '&end_date=' + endISO + '&minorversion=73');
  if (!r.json || r.status !== 200) { const m = (r.json && r.json.Fault && r.json.Fault.Error && r.json.Fault.Error[0] && r.json.Fault.Error[0].Message); return { ok:false, error: m || r.error || ('http ' + r.status), status:r.status }; }
  const out = { ok:true, start:startISO, end:endISO,
    income: qbReportGroup(r.json, 'Income'), expenses: qbReportGroup(r.json, 'Expenses'),
    grossProfit: qbReportGroup(r.json, 'GrossProfit'), net: qbReportGroup(r.json, 'NetIncome'),
    pulledAt: Date.now() };
  try { const dir = path.join(DATADIR, 'books'); fs.mkdirSync(dir, { recursive:true }); writeAtomic(path.join(dir, 'qbo-' + startISO + '_' + endISO + '.json'), JSON.stringify(out, null, 2)); } catch (e) {}
  QBTOK.last_pull = Date.now(); qbSaveTok();
  return out;
}
/* @report @money */
function posCollectedRange(startISO, endISO){
  const raw = readDB(); const db = raw && raw.db; if (!db) return 0;
  const s = Date.parse(startISO + 'T00:00:00'), e = Date.parse(endISO + 'T23:59:59'); let sum = 0;
  for (const pm of (db.payments || [])) { if (!(pm.amount > 0) || /^account$/i.test(pm.method || '')) continue;
    const t = +pm.date || Date.parse(pm.date) || 0; if (t >= s && t <= e) sum += pm.amount; }
  return Math.round(sum * 100) / 100;
}
/* @report */
function qbPeriod(start, end){
  const iso = d => d.toISOString().slice(0,10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(start||'')) && /^\d{4}-\d{2}-\d{2}$/.test(String(end||''))) return { start, end };
  const now = new Date();
  return { start: iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth()-1, 1))),
           end:   iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0))) };
}

  function qbRoute(u, req, res) {
  if (u.indexOf('/api/qb/callback') === 0 && req.method === 'GET') {
    let q; try { q = new URL(u, 'http://h').searchParams; } catch(e){ q = null; }
    const code = q ? (q.get('code')||'') : '', realmId = q ? (q.get('realmId')||'') : '', st = q ? (q.get('state')||'') : '';
    const okState = !!(st && QBSTATE[st] && QBSTATE[st] > Date.now()); if (st) delete QBSTATE[st];
    const page = (title, msg) => { res.writeHead(200, { 'Content-Type':'text/html' }); res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:56px auto;padding:0 22px;text-align:center;color:#1c2b27"><div style="font-size:44px">📗</div><h2 style="margin:.2em 0">'+title+'</h2><p style="color:#4a5a55;line-height:1.5">'+msg+'</p></body>'); };
    if (!qbConfigured()) { page('QuickBooks is not set up yet', 'The hub has no QuickBooks credentials. Add them in dcpos.env and try again.'); return; }
    if (!code || !okState) { page('That link did not check out', 'The connection link expired or was already used. Start it again from the POS and finish within a few minutes.'); return; }
    if (QBTOK.realmId && String(realmId || '') !== String(QBTOK.realmId)) { console.log('  📕 QuickBooks link refused — the callback named a different company (realm ' + String(realmId || 'none').slice(0, 40) + ')'); page('A different QuickBooks company', 'This POS is already linked to another QuickBooks company, so nothing was changed. To link a different company, the operator clears the old link first.'); return; }
    httpsForm('POST', qbTokenHost(), '/oauth2/v1/tokens/bearer', { 'Authorization': qbBasicAuth() }, { grant_type:'authorization_code', code:code, redirect_uri:QB.redirect }).then(r => {
      if (r.json && r.json.access_token && qbStoreTokens(r.json, realmId)) { console.log('  📗 QuickBooks connected — realm ' + realmId); page('✅ QuickBooks connected', SHOP.NAME+' is linked to QuickBooks, read-only. You can close this tab.'); }
      else { page('Could not connect', 'QuickBooks did not return a token. Please start the connection again.'); }
    }).catch(() => page('Could not connect', 'Something went wrong reaching QuickBooks. Please try again.'));
    return;
  }
  if (u.indexOf('/api/qb/connect') === 0 && req.method === 'GET') {
    let q; try { q = new URL(u, 'http://h').searchParams; } catch(e){ q = null; }
    const qk = q ? String(q.get('key')||'') : '';
    let keyOk = reqKeyOk(req);
    if (!keyOk && qk && HUBKEY) { const a = Buffer.from(qk,'utf8'), b = Buffer.from(HUBKEY,'utf8'); keyOk = a.length===b.length && (function(){ try { return crypto.timingSafeEqual(a,b); } catch(e){ return false; } })(); }
    if (!keyOk) { send(res, 401, { ok:false, error:keyErr() }); return; }
    if (!qbConfigured()) { send(res, 200, { ok:false, error:'QuickBooks is not set up on the hub yet — add DCPOS_QBO_CLIENT_ID, _SECRET and _REDIRECT to dcpos.env.' }); return; }
    for (const k in QBSTATE) if (QBSTATE[k] < Date.now()) delete QBSTATE[k];
    const state = crypto.randomBytes(16).toString('hex'); QBSTATE[state] = Date.now() + 600000;
    const url = qbAuthUrl(state);
    if (/text\/html/.test(req.headers['accept'] || '')) { res.writeHead(302, { Location: url }); res.end(); return; }
    send(res, 200, { ok:true, url: url });
    return;
  }
  if (u === '/api/qb/status' && req.method === 'GET') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    send(res, 200, { ok:true, configured: qbConfigured(), connected: !!(QBTOK.access_token && QBTOK.realmId), env: QB.env,
      realmId: QBTOK.realmId || null, connectedAt: QBTOK.connected_at || null, tokenExpiresAt: QBTOK.expires_at || null,
      refreshExpiresAt: QBTOK.refresh_expires_at || null, lastPull: QBTOK.last_pull || null });
    return;
  }
  if (u.indexOf('/api/qb/pull') === 0 && req.method === 'GET') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    let q; try { q = new URL(u, 'http://h').searchParams; } catch(e){ q = null; }
    const per = qbPeriod(q && q.get('start'), q && q.get('end'));
    qbPull(per.start, per.end).then(r => send(res, 200, r)).catch(e => send(res, 200, { ok:false, error:String((e&&e.message)||e) }));
    return;
  }
  if (u.indexOf('/api/qb/reconcile') === 0 && req.method === 'GET') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    let q; try { q = new URL(u, 'http://h').searchParams; } catch(e){ q = null; }
    const per = qbPeriod(q && q.get('start'), q && q.get('end'));
    qbPull(per.start, per.end).then(r => {
      if (!r.ok) { send(res, 200, { ok:false, error:r.error, period:per }); return; }
      const pos = posCollectedRange(per.start, per.end);
      const qbIncome = (r.income != null ? r.income : null);
      const variance = (qbIncome != null) ? Math.round((qbIncome - pos)*100)/100 : null;
      const pct = (qbIncome) ? Math.round((pos / qbIncome) * 1000)/10 : null;
      send(res, 200, { ok:true, period:per, qbIncome:qbIncome, qbExpenses:r.expenses, qbNet:r.net, posCollected:pos, variance:variance, posPctOfQb:pct });
    }).catch(e => send(res, 200, { ok:false, error:String((e&&e.message)||e) }));
    return;
  }
    return false;
  }
  /* @report @owner */
  function qbForget() { const had = !!(QBTOK.realmId || QBTOK.access_token); QBTOK = {}; qbSaveTok(); return had; }
  return { qbConfigured: qbConfigured, qbPull: qbPull, qbRoute: qbRoute, posCollectedRange: posCollectedRange, qbPeriod: qbPeriod, qbForget: qbForget };
}
const SHOP = require('../core/shop');
/* @report @hub */
function qbFor(o) {
  const caught = new Map();
  const catchOne = function (key, json) { caught.delete(key); caught.set(key, json); while (caught.size > CAUGHT_MAX) caught.delete(caught.keys().next().value); };
  const keep = function (mod) { return Object.assign({}, mod, { request: function (opts, cb) { return mod.request(opts, function (resp) {
    const m = /\/reports\/ProfitAndLoss\?start_date=([0-9-]{10})&end_date=([0-9-]{10})/.exec(String((opts && opts.path) || ''));
    if (m && resp.statusCode === 200) { let b = ''; resp.on('data', function (d) { b += d; }); resp.on('end', function () { try { catchOne(m[1] + '|' + m[2], JSON.parse(b)); } catch (e) {} }); }
    cb(resp); }); } }); };
  const qbConsole = { log: function (m) { if (String(m).indexOf('QuickBooks tokens file cannot be read') >= 0 && typeof o.alert === 'function') { try { o.alert({ key: 'qb-tokens-unreadable:' + new Date().toISOString().slice(0, 10), kind: 'hub-step', note: '📕 ' + String(m).replace(/^⚠ /, '') + '. Until then QuickBooks reads "not connected". Fix on the server: chown dcpos:dcpos /opt/dcpos/data/qbo-tokens.json, then systemctl restart dcpos-hub. The steps are below.' }); } catch (e) {   } }
    if (String(m).indexOf('QuickBooks link refused') >= 0 && typeof o.alert === 'function') { try { o.alert({ key: 'qb-realm:' + new Date().toISOString().slice(0, 10), kind: 'qb-realm-refused', note: '📕 Someone finished a QuickBooks connection for a DIFFERENT company than the one the POS reads; the hub refused it and nothing changed. If that was not the owner, a tablet may be misused (Admin → Devices).' }); } catch (e) {   } }
    if (String(m).indexOf('QuickBooks connected') >= 0 && typeof o.logged === 'function') { try { o.logged('QuickBooks connected', 'read-only — the hub now holds its QuickBooks key (nothing is ever written to the books)', {}); } catch (e) {   } } } };
  const k = kit({ ENV: o.env || {}, DATADIR: o.dataDir, console: qbConsole, http: keep(o.http || require('http')), https: keep(o.https || require('https')), send: function (res, code, obj) { if (obj && typeof obj.error === 'string') obj.error = obj.error.replace('dcpos.env', 'dcpos.env'); o.send(res, code, obj); },
    readDB: function () { const m = require('./readings').foldNow(o.events(), 'money'); return { db: { payments: m.payments.filter(function (p) { return !p.voided; }).map(function (p) { return { method: p.method, amount: p.cents / 100, date: p.at }; }) } }; } });
  k.qbLines = function (start, end) { const per = k.qbPeriod(start, end);
    return k.qbPull(per.start, per.end).then(function (r) { const key = per.start + '|' + per.end, j = caught.get(key); caught.delete(key); return r && r.ok ? Object.assign({}, r, { lines: j ? pnlLines(j) : null }) : r; }); };
  k.qbCaught = function () { return caught.size; };
  return k;
}
const CAUGHT_MAX = 4;
/* @report @money */
function pnlLines(json) {
  const out = [];
  const walk = function (rows, group) { (rows || []).forEach(function (r) {
    const head = r.Header && r.Header.ColData && r.Header.ColData[0] ? String(r.Header.ColData[0].value || '') : '';
    if (r.ColData && r.ColData[0]) { const v = Number(r.ColData[1] && r.ColData[1].value); if (isFinite(v)) out.push({ group: group, account: String(r.ColData[0].value || ''), amount: v }); }
    if (r.Rows && r.Rows.Row) walk(r.Rows.Row, group || head); }); };
  walk(json && json.Rows && json.Rows.Row, '');
  return out;
}
module.exports = { kit: kit, qbFor: qbFor, pnlLines: pnlLines, CAUGHT_MAX: CAUGHT_MAX };
