'use strict';
function kit(env) {
  var onFault = env.onFault || function () {};
  var process = { env: env.ENV || {} }, fs = env.fs || require('fs'), path = env.path || require('path'), http = env.http || require('http'), https = env.https || require('https'), DATADIR = env.DATADIR, readDB = env.readDB, emailConfigured = env.emailConfigured || function () { return false; }, GM = env.GM || {}, sendEmail = env.sendEmail || function () { return Promise.resolve({ ok: false }); }, send = env.send || function () {}, reqKeyOk = function () { return true; }, keyErr = function () { return ''; };
const CP = {
  site: process.env.DCPOS_CARDPOINTE_SITE || '',
  mid:  process.env.DCPOS_CARDPOINTE_MID  || '',
  user: process.env.DCPOS_CARDPOINTE_USER || '',
  pass: process.env.DCPOS_CARDPOINTE_PASS || '',
  env:  (process.env.DCPOS_CARDPOINTE_ENV || 'uat').toLowerCase()
};
/* @card @store — a store's own gateway credentials, each falling back to the shop-wide value when the store sets none */
function cpForStore(store){ store = String(store||''); return {
  site: process.env['DCPOS_CARDPOINTE_SITE_'+store] || CP.site,
  mid:  process.env['DCPOS_CARDPOINTE_MID_'+store]  || CP.mid,
  user: process.env['DCPOS_CARDPOINTE_USER_'+store] || CP.user,
  pass: process.env['DCPOS_CARDPOINTE_PASS_'+store] || CP.pass,
  env:  (process.env['DCPOS_CARDPOINTE_ENV_'+store] || CP.env) }; }
/* @email — text made safe to sit inside the alarm's e-mail HTML */
function escH(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
/* @card @hub — one JSON call over HTTPS that always resolves */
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
/* @storage — a file written whole to a .tmp and renamed over the old one, so a crash never leaves it half-written */
function writeAtomic(file, text){
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}
/* @report — the asked-for date range when both ends are real dates, else the last full calendar month */
function qbPeriod(start, end){
  const iso = d => d.toISOString().slice(0,10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(start||'')) && /^\d{4}-\d{2}-\d{2}$/.test(String(end||''))) return { start, end };
  const now = new Date();
  return { start: iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth()-1, 1))),
           end:   iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0))) };
}
/* @card @report — a store's funding-feed login and merchant */
function cpFund(store){ store = String(store == null ? '' : store); const cp = cpForStore(store); return {
  user: process.env['DCPOS_CPFUND_USER_' + store] || process.env.DCPOS_CPFUND_USER || cp.user,
  pass: process.env['DCPOS_CPFUND_PASS_' + store] || process.env.DCPOS_CPFUND_PASS || cp.pass,
  mid:  process.env['DCPOS_CPFUND_MID_' + store]  || cp.mid,
  env:  (process.env.DCPOS_CPFUND_ENV || cp.env || 'uat').toLowerCase() }; }
/* @card @store — the stores with a funding merchant set, read from the hub's settings */
function cpFundStores(){ const s = new Set();
  Object.keys(process.env).forEach(function(k){ const m = /^DCPOS_(?:CPFUND|CARDPOINTE)_MID_(\d+)$/.exec(k); if (m && process.env[k]) s.add(m[1]); });
  if (process.env.DCPOS_CPFUND_MID || CP.mid) s.add('1');
  return Array.from(s).sort(); }
/* @card @report — whether any store has a complete funding login */
function cpFundConfigured(){ return cpFundStores().some(function(st){ const f = cpFund(st); return !!(f.user && f.pass && f.mid); }); }
/* @card — the funding feed's host */
function cpFundHost(env){ if (process.env.DCPOS_CPFUND_HOST) return process.env.DCPOS_CPFUND_HOST;
  return (String(env).toLowerCase() === 'prod') ? 'fts.cardconnect.com' : 'fts-uat.cardconnect.com'; }
/* @card — the funding feed's Basic login header */
function cpFundAuth(f){ return 'Basic ' + Buffer.from(f.user + ':' + f.pass).toString('base64'); }
/* @card @report — a day as the funding feed's MMDD date */
function cpFundMMDD(d){ return ('0' + (d.getUTCMonth() + 1)).slice(-2) + ('0' + d.getUTCDate()).slice(-2); }
const cpNum = v => { if (v == null) return 0; const n = parseFloat(String(v).replace(/[$,]/g, '')); return isFinite(n) ? n : 0; };
const cpSumField = v => Array.isArray(v) ? v.reduce((n, x) => n + cpNum(x && typeof x === 'object' ? (x.amount != null ? x.amount : x.amt) : x), 0) : cpNum(v);
/* @card @report — one funding day's deposits as {date, sales, fees, adjustments, funded}, read from the real shape first and the older provisional names after */
function cpFundNormalize(j){
  if (!j) return [];
  const topDate = String(j.fundingdate || j.datefunded || j.date || '');
  const arr = Array.isArray(j.fundings) ? j.fundings : (Array.isArray(j.funding) ? j.funding : (Array.isArray(j) ? j : []));
  return arr.map(function(f){ if (!f || typeof f !== 'object') return null;
    const date  = String(f.fundingdate || f.datefunded || f.date || f.datef || topDate || '');
    const sales = cpNum(f.netsales != null ? f.netsales : (f.sales != null ? f.sales : (f.salesamount != null ? f.salesamount : (f.grosssales != null ? f.grosssales : f.amountsubmitted))));
    const realFees = (f.interchangefee != null || f.servicecharge != null || f.thirdparty != null);
    const fees  = realFees ? Math.round((cpNum(f.interchangefee) + cpNum(f.servicecharge) + cpNum(f.fee) + cpNum(f.thirdparty)) * 100) / 100
                           : cpSumField(f.fees != null ? f.fees : f.fee);
    const realAdj = (f.adjustment != null || f.otheradjustment != null || f.reversal != null);
    const adj   = realAdj ? Math.round((cpNum(f.adjustment) + cpNum(f.otheradjustment) + cpNum(f.reversal)) * 100) / 100
                          : cpSumField(f.adjustments != null ? f.adjustments : f.adjustment);
    const funded = (f.totalfunding != null) ? cpNum(f.totalfunding)
      : (f.netdeposit != null || f.amountfunded != null || f.funded != null || f.amount != null)
        ? cpNum(f.netdeposit != null ? f.netdeposit : (f.amountfunded != null ? f.amountfunded : (f.funded != null ? f.funded : f.amount)))
        : Math.round((sales - Math.abs(fees) + adj) * 100) / 100;
    return { date: date, sales: sales, fees: fees, adjustments: adj, funded: funded };
  }).filter(Boolean); }
/* @card @report — the settled transactions behind a day's deposit, each with its retref */
function cpFundTxns(j){
  const arr = (j && Array.isArray(j.txns)) ? j.txns : [];
  return arr.map(function(t){ if (!t || typeof t !== 'object') return null;
    return { retref: String(t.retref || ''), last4: String(t.cardnumber || '').replace(/\D/g, '').slice(-4),
      brand: String(t.cardbrand || ''), type: String(t.cardtype || ''), amount: cpNum(t.amount), status: String(t.status || ''),
      authcode: String(t.authcode || ''), invoice: String(t.invoicenumber || ''), authdate: (t.authdate != null ? String(t.authdate) : ''),
      fundingid: (t.fundingid != null ? String(t.fundingid) : '') };
  }).filter(Boolean); }
/* @card @report — one store's funding for one day */
async function cpFundingDay(store, mmdd){
  const f = cpFund(store); if (!(f.user && f.pass && f.mid)) return { ok:false, store:store, error:'not configured' };
  const r = await httpsJson('GET', cpFundHost(f.env), '/cardconnect/rest/funding?date=' + encodeURIComponent(mmdd) + '&merchid=' + encodeURIComponent(f.mid),
    { 'Authorization': cpFundAuth(f) }, null);
  const rawText = (r.raw != null) ? String(r.raw).slice(0, 2000) : null;
  if (!r.json || r.status !== 200) return { ok:false, store:store, mmdd:mmdd, status:r.status, error:(r.error || ('http ' + r.status)), raw:rawText };
  if (r.json.errormsg && !r.json.fundings && !r.json.funding) return { ok:true, store:store, mmdd:mmdd, noData:true, msg:String(r.json.errormsg), raw:rawText, rows:[] };
  return { ok:true, store:store, mid:f.mid, mmdd:mmdd, raw:rawText, json:r.json, rows: cpFundNormalize(r.json), txns: cpFundTxns(r.json) };
}
/* @card @report — every configured store's funding over a range of up to 62 days, totalled and saved to the books folder */
async function cpFundingPull(startISO, endISO, debug){
  const stores = cpFundStores(); if (!stores.length || !cpFundConfigured()) return { ok:false, error:'not configured' };
  const s = new Date(startISO + 'T12:00:00Z'), e = new Date(endISO + 'T12:00:00Z');
  if (!(s <= e)) return { ok:false, error:'bad date range' };
  const days = Math.round((e - s) / 86400000) + 1; if (days > 62) return { ok:false, error:'range too wide (max 62 days) — pull a month at a time' };
  const out = { ok:true, start:startISO, end:endISO, sales:0, fees:0, adjustments:0, funded:0, daysQueried:days, daysWithData:0, daysNoData:0, stores:{}, errors:[], pulledAt:Date.now() };
  if (debug) out.debug = {};
  for (const store of stores){ const f = cpFund(store); if (!(f.user && f.pass && f.mid)) continue;
    const rec = out.stores[store] = { mid:f.mid, sales:0, fees:0, adjustments:0, funded:0, daysWithData:0, daysNoData:0, rows:[], txns:[] };
    for (let i = 0; i < days; i++){ const day = new Date(s.getTime() + i * 86400000);
      const got = await cpFundingDay(store, cpFundMMDD(day));
      if (debug && out.debug[store] == null && (got.raw != null || got.error)) out.debug[store] = { mmdd: cpFundMMDD(day), status: got.status, error: got.error || null, raw: got.raw != null ? got.raw : null };
      if (!got.ok){ if (got.error && got.error !== 'not configured' && got.status !== 404) out.errors.push('store ' + store + ' ' + cpFundMMDD(day) + ': ' + got.error); continue; }
      if (got.noData){ rec.daysNoData++; out.daysNoData++; continue; }
      if (got.rows.length){ rec.daysWithData++; out.daysWithData++; }
      got.rows.forEach(function(row){ rec.rows.push(row); rec.sales += row.sales; rec.fees += row.fees; rec.adjustments += row.adjustments; rec.funded += row.funded; });
      (got.txns || []).forEach(function(t){ rec.txns.push(t); });
    }
    ['sales','fees','adjustments','funded'].forEach(function(k){ rec[k] = Math.round(rec[k] * 100) / 100; out[k] = Math.round((out[k] + rec[k]) * 100) / 100; });
  }
  out.processorReturnedNoData = (out.daysWithData === 0);
  try { const dir = path.join(DATADIR, 'books'); fs.mkdirSync(dir, { recursive:true }); writeAtomic(path.join(dir, 'cpfunding-' + startISO + '_' + endISO + '.json'), JSON.stringify(out, null, 2)); } catch (e) {}
  return out;
}
/* @card @money @report — what the register says it took on cards in a window */
function posCardCollectedRange(startISO, endISO, store){
  const raw = readDB(); const db = raw && raw.db; if (!db) return 0;
  const s = Date.parse(startISO + 'T00:00:00'), e = Date.parse(endISO + 'T23:59:59'); let sum = 0;
  for (const pm of (db.payments || [])){ const m = pm.method || ''; if (!/card/i.test(m) || /fee/i.test(m)) continue;
    if (store != null && String(pm.storeId != null ? pm.storeId : pm.takenStore) !== String(store)) continue;
    const t = +pm.date || Date.parse(pm.date) || 0; if (t >= s && t <= e) sum += (Number(pm.amount) || 0); }
  return Math.round(sum * 100) / 100;
}
/* @card @money @report — the processor's gross card sales against the register's card total for a range, the variance, and a warning when the feed had no data */
async function cpFundReconcile(startISO, endISO){
  const pull = await cpFundingPull(startISO, endISO); if (!pull.ok) return pull;
  const posCard = posCardCollectedRange(startISO, endISO);
  const procGross = (pull.sales > 0) ? pull.sales : Math.round((pull.funded + Math.abs(pull.fees)) * 100) / 100;
  return { ok:true, start:startISO, end:endISO, processorSales:pull.sales, processorFunded:pull.funded,
    fees:pull.fees, adjustments:pull.adjustments, procGrossUsed:procGross, posCardCollected:posCard,
    variance: Math.round((procGross - posCard) * 100) / 100,
    daysWithData:pull.daysWithData, daysNoData:pull.daysNoData, processorReturnedNoData:pull.processorReturnedNoData,
    note: pull.processorReturnedNoData ? 'CardConnect returned no deposit data for this range — do NOT read the variance as reconciled; the Funding API had nothing for these dates.' : null,
    stores:pull.stores, errors:pull.errors };
}
const CP_SETTLE_GRACE_MS = 4 * 24 * 3600 * 1000;
/* @card @money @audit — charge by charge against the settlement feed */
async function cpFundTxReconcile(startISO, endISO){
  const pull = await cpFundingPull(startISO, endISO); if (!pull.ok) return pull;
  const raw = readDB(); const db = raw && raw.db; const pays = (db && db.payments) || [];
  const norm = function(v){ return String(v == null ? '' : v).replace(/\D/g, ''); };
  const s = Date.parse(startISO + 'T00:00:00'), e = Date.parse(endISO + 'T23:59:59');
  const posByRef = {}; const posInWindow = [];
  pays.forEach(function(pm){
    const m = pm.method || ''; if (!/card/i.test(m) || /fee/i.test(m)) return;
    const r = norm(pm.ref) || norm(pm.txn); if (r) (posByRef[r] = posByRef[r] || []).push(pm);
    const t = +pm.date || Date.parse(pm.date) || 0;
    if (t >= s && t <= e && Number(pm.amount) > 0 && !/void|refund/i.test(m)) posInWindow.push(pm);
  });
  const settled = [];
  Object.keys(pull.stores || {}).forEach(function(st){ (pull.stores[st].txns || []).forEach(function(t){ settled.push(Object.assign({ store: st }, t)); }); });
  const txnsUnavailable = (settled.length === 0 && pull.daysWithData > 0);
  const processed = settled.filter(function(t){ return /process|settle|captur|approv/i.test(t.status) && t.amount > 0; });
  const groups = {};
  processed.forEach(function(t){ const k = t.last4 + '|' + t.amount.toFixed(2); (groups[k] = groups[k] || []).push(t); });
  const doubles = Object.keys(groups).map(function(k){ return groups[k]; })
    .filter(function(g){ return new Set(g.map(function(t){ return t.retref; })).size > 1; })
    .map(function(g){ const n = new Set(g.map(function(t){ return t.retref; })).size;
      return { last4: g[0].last4, brand: g[0].brand, amount: g[0].amount, distinctCharges: n, retrefs: g.map(function(t){ return t.retref; }), stores: g.map(function(t){ return t.store; }), overcharge: Math.round((n - 1) * g[0].amount * 100) / 100 }; });
  const equalBags = [];
  const realDoubles = doubles.filter(function(d){
    const oids = []; let allMatched = true;
    d.retrefs.forEach(function(r){ const hits = posByRef[norm(r)]; if (!hits || !hits.length){ allMatched = false; return; } hits.forEach(function(pm){ oids.push(pm.orderId || null); }); });
    const distinct = allMatched && oids.length >= 2 && oids.every(function(o){ return o != null; }) && new Set(oids).size === oids.length;
    if (distinct){ equalBags.push(Object.assign({}, d, { kind: 'equal-priced-bags', overcharge: 0, orderIds: oids })); return false; }
    return true;
  });
  doubles.length = 0; realDoubles.forEach(function(d){ doubles.push(d); });
  const inDouble = new Set(); doubles.forEach(function(d){ d.retrefs.forEach(function(r){ inDouble.add(r); }); });
  const matchedTx = [], unmatched = [], mismatches = [];
  processed.forEach(function(t){
    const hits = posByRef[norm(t.retref)];
    if (!hits || !hits.length){ unmatched.push(t); return; }
    matchedTx.push(t);
    const posAmt = Math.round(hits.reduce(function(n, pm){ return n + (Number(pm.amount) || 0); }, 0) * 100) / 100;
    if (Math.abs(posAmt - t.amount) >= 0.01) mismatches.push({ retref: t.retref, last4: t.last4, settled: t.amount, register: posAmt, store: t.store });
  });
  const orphans = unmatched.filter(function(t){ return !inDouble.has(t.retref); });
  let feedFrom = null;
  Object.keys(pull.stores || {}).forEach(function(st){ (pull.stores[st].rows || []).forEach(function(row){ if (row.date && (!feedFrom || row.date < feedFrom)) feedFrom = row.date; }); });
  const feedFromMs = feedFrom ? Date.parse(feedFrom + 'T00:00:00') : null;
  const settledRefs = new Set(processed.map(function(t){ return norm(t.retref); }));
  const unsettled = [], pendingSettlement = [], beforeFeedCoverage = [];
  if (!txnsUnavailable) posInWindow.forEach(function(pm){
    const r = norm(pm.ref) || norm(pm.txn); if (!r || settledRefs.has(r)) return;
    const t = +pm.date || Date.parse(pm.date) || 0;
    const row = { id: pm.id, amount: Number(pm.amount) || 0, last4: pm.last4 || '', ref: pm.ref || pm.txn || '', date: pm.date, orderId: pm.orderId || null, store: pm.storeId };
    if (feedFromMs != null && t < feedFromMs) beforeFeedCoverage.push(row);
    else if (t > e - CP_SETTLE_GRACE_MS) pendingSettlement.push(row);
    else unsettled.push(row);
  });
  const sum = function(a, k){ return Math.round(a.reduce(function(n, x){ return n + (Number(x[k]) || 0); }, 0) * 100) / 100; };
  return { ok:true, start:startISO, end:endISO, settledTxns:processed.length, matched:matchedTx.length, unmatched:unmatched.length,
    orphans:orphans, orphansTotal:sum(orphans, 'amount'), doubles:doubles, doublesOvercharge:sum(doubles, 'overcharge'), equalBags:equalBags,
    mismatches:mismatches, posUnsettled:unsettled, posUnsettledTotal:sum(unsettled, 'amount'), pendingSettlement:pendingSettlement.length,
    feedCoverageFrom:feedFrom, beforeFeedCoverage:beforeFeedCoverage.length, beforeFeedCoverageTotal:sum(beforeFeedCoverage, 'amount'),
    txnsUnavailable:txnsUnavailable, daysWithData:pull.daysWithData, daysNoData:pull.daysNoData, processorReturnedNoData:pull.processorReturnedNoData,
    note: pull.processorReturnedNoData ? 'CardConnect returned no deposit data for this range — nothing here is reconciled.'
        : (txnsUnavailable ? 'Deposits came back but with no transaction detail — the unsettled lens is withheld.'
        : (beforeFeedCoverage.length ? ('The settlement feed has no data before ' + feedFrom + '; ' + beforeFeedCoverage.length + ' POS card payment(s) dated earlier are outside its coverage, not unsettled — check those against the bank statement.') : null)),
    errors:pull.errors };
}

const FUNDALARMFILE = path.join(DATADIR, 'funding-alarm.json');
/* @card @email — which settlement items the owner was already told of and the day the alarm last ran */
function fundAlarmState(){ try { return JSON.parse(fs.readFileSync(FUNDALARMFILE, 'utf8')); } catch(e){ return { seen:[], lastRunDay:'' }; } }
/* @card @email — saves the settlement alarm's state, written whole */
function fundAlarmSave(s){ try { writeAtomic(FUNDALARMFILE, JSON.stringify(s)); } catch(e){} }
/* @card @email — the owner's morning e-mail */
function fundAlarmEmailHtml(r){
  const td = function(c){ return '<td style="padding:6px 10px;border-bottom:1px solid #eee">' + c + '</td>'; };
  const row = function(cells){ return '<tr>' + cells.map(td).join('') + '</tr>'; };
  let h = '<div style="font-family:Arial,Helvetica,sans-serif;color:#222;font-size:15px;max-width:680px;margin:0 auto">';
  if (r.doubles.length){
    h += '<p style="font-size:17px"><b>⚠️ ' + r.doubles.length + ' double charge' + (r.doubles.length > 1 ? 's' : '') + ' SETTLED — $' + r.doublesOvercharge.toFixed(2) + ' to refund</b></p>'
      + '<p>Same card, same amount, settled under two different transaction numbers. These have already batched, so they are <b>refunds</b> (or store credit), not voids.</p>'
      + '<table style="border-collapse:collapse;width:100%;font-size:14px">' + r.doubles.map(function(d){ return row(['••' + escH(d.last4) + ' ' + escH(d.brand), '$' + d.amount.toFixed(2) + ' ×' + d.distinctCharges, escH(d.retrefs.join(' / '))]); }).join('') + '</table>';
  }
  if (r.orphans.length){
    h += '<p style="font-size:17px;margin-top:18px"><b>⚠️ ' + r.orphans.length + ' settled charge' + (r.orphans.length > 1 ? 's' : '') + ' with NO ticket in '+SHOP.SHORT+' — $' + r.orphansTotal.toFixed(2) + '</b></p>'
      + '<p>Money the processor settled that no POS payment carries. Find out what these were.</p>'
      + '<table style="border-collapse:collapse;width:100%;font-size:14px">' + r.orphans.map(function(o){ return row([escH(o.retref), '••' + escH(o.last4) + ' ' + escH(o.brand), '$' + o.amount.toFixed(2), 'store ' + escH(o.store)]); }).join('') + '</table>';
  }
  h += '<p style="color:#777;font-size:12px;margin-top:18px">Automatic morning check from the '+SHOP.SHORT+' hub against CardConnect’s settlement feed · read-only, nothing was changed.</p></div>';
  return h;
}
const FUND_RESOLVED_BY_OWNER = ['265066764773', '265554264760'];
/* @card @money @email — the last week's settlement checked for new doubles and unticketed charges and e-mailed to the owner */
function fundAlarmRun(opts){
  opts = opts || {};
  const iso = function(d){ return d.toISOString().slice(0, 10); };
  const end = new Date(Date.now() - 24*3600*1000), start = new Date(Date.now() - 8*24*3600*1000);
  return cpFundTxReconcile(iso(start), iso(end)).then(function(r){
    if (!r.ok) return r;
    const state = fundAlarmState(); const seen = {}; (state.seen || []).concat(FUND_RESOLVED_BY_OWNER).forEach(function(k){ seen[k] = 1; });
    const fresh = { ok:true, start:r.start, end:r.end, pullErrors: (r.errors || []).length,
      doubles: r.doubles.filter(function(d){ return !d.retrefs.every(function(x){ return seen[x]; }); }),
      orphans: r.orphans.filter(function(o){ return !seen[o.retref]; }) };
    fresh.doublesOvercharge = Math.round(fresh.doubles.reduce(function(n, d){ return n + d.overcharge; }, 0) * 100) / 100;
    fresh.orphansTotal = Math.round(fresh.orphans.reduce(function(n, o){ return n + o.amount; }, 0) * 100) / 100;
    fresh.found = fresh.doubles.length + fresh.orphans.length;
    if (!fresh.found || opts.dryRun) return fresh;
    const mark = function(){
      fresh.doubles.forEach(function(d){ d.retrefs.forEach(function(x){ state.seen.push(x); }); });
      fresh.orphans.forEach(function(o){ state.seen.push(o.retref); });
      if (state.seen.length > 2000) state.seen = state.seen.slice(-2000);
      fundAlarmSave(state); fresh.marked = true; };
    if (!(emailConfigured() && GM.bcc)) { fresh.emailError = 'email not configured (need DCPOS_SMTP_* and DCPOS_SMTP_BCC) — NOT marked seen; reported again next run'; return fresh; }
    return Promise.resolve()
      .then(function(){ return sendEmail({ to:[GM.bcc], subject:'⚠ '+SHOP.SHORT+' settlement check: ' + fresh.doubles.length + ' double, ' + fresh.orphans.length + ' unticketed', html: fundAlarmEmailHtml(fresh) }); })
      .then(function(r){ if (r && r.ok === false) throw new Error(r.error || 'send failed'); fresh.emailed = GM.bcc; mark(); return fresh; })
      .catch(function(e){ fresh.emailError = String((e && e.message) || e) + ' — NOT marked seen; reported again next run'; console.log('  ⚠ settlement alarm e-mail FAILED: ' + fresh.emailError); return fresh; });
  });
}
/* @card @email — in the 7 AM Central hour, once a day */
function fundAlarmTick(){
  try {
    if (!cpFundConfigured()) return;
    const now = new Date();
    const h = parseInt(now.toLocaleString('en-US', { timeZone:SHOP.TIMEZONE, hour12:false, hour:'2-digit' }), 10);
    if (h !== 7) return;
    const day = now.toLocaleDateString('en-CA', { timeZone:SHOP.TIMEZONE });
    const state = fundAlarmState(); if (state.lastRunDay === day) return;
    state.lastRunDay = day; fundAlarmSave(state);
    fundAlarmRun({}).then(function(r){
        if (r && r.found && !r.emailed) { const st = fundAlarmState(); if (st.lastRunDay === day) { delete st.lastRunDay; fundAlarmSave(st); } }
        console.log('  🌅 settlement alarm ran (' + day + ' 7am CT) — ' + ((r && r.found) || 0) + ' new item(s)' + (r && r.emailed ? ' · emailed ' + r.emailed : '') + (r && r.emailError ? ' · ⚠ ' + r.emailError : ''));
          if (r && (r.ok === false || r.emailError || r.pullErrors)) onFault('settlementAlarm', r.error || r.emailError || (r.pullErrors + ' day(s) of CardPointe\'s settlement feed could not be read'), r); })
      .catch(function(e){ console.log('  ⚠ settlement alarm error: ' + ((e && e.message) || e)); onFault('settlementAlarm', e, null); });
  } catch(e){ console.log('  ⚠ settlement alarm error: ' + ((e && e.message) || e)); onFault('settlementAlarm', e, null); }
}
  function fundingRoute(u, req, res) {
  if (u === '/api/cp/funding/status' && req.method === 'GET') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    const stores = cpFundStores(); const st = {};
    stores.forEach(function(s){ const f = cpFund(s); st[s] = { configured: !!(f.user && f.pass && f.mid), mid: f.mid }; });
    send(res, 200, { ok:true, configured: cpFundConfigured(), host: cpFundHost((cpFund(stores[0] || '')).env),
      env: (process.env.DCPOS_CPFUND_ENV || CP.env), stores: st });
    return;
  }
  if (u.indexOf('/api/cp/funding/pull') === 0 && req.method === 'GET') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    let q; try { q = new URL(u, 'http://h').searchParams; } catch(e){ q = null; }
    const per = qbPeriod(q && q.get('start'), q && q.get('end'));
    cpFundingPull(per.start, per.end, !!(q && q.get('debug'))).then(r => send(res, 200, r)).catch(e => send(res, 200, { ok:false, error:String((e&&e.message)||e) }));
    return;
  }
  if (u.indexOf('/api/cp/funding/reconcile') === 0 && req.method === 'GET') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    let q; try { q = new URL(u, 'http://h').searchParams; } catch(e){ q = null; }
    const per = qbPeriod(q && q.get('start'), q && q.get('end'));
    cpFundReconcile(per.start, per.end).then(r => send(res, 200, r)).catch(e => send(res, 200, { ok:false, error:String((e&&e.message)||e) }));
    return;
  }
  if (u.indexOf('/api/cp/funding/txreconcile') === 0 && req.method === 'GET') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    let q; try { q = new URL(u, 'http://h').searchParams; } catch(e){ q = null; }
    const runMode = q && q.get('run');
    if (runMode) { fundAlarmRun({ dryRun: runMode !== 'email' }).then(r => send(res, 200, r)).catch(e => send(res, 200, { ok:false, error:String((e&&e.message)||e) })); return; }
    const per = qbPeriod(q && q.get('start'), q && q.get('end'));
    cpFundTxReconcile(per.start, per.end).then(r => send(res, 200, r)).catch(e => send(res, 200, { ok:false, error:String((e&&e.message)||e) }));
    return;
  }
    return false;
  }
  return { cpFundConfigured: cpFundConfigured, cpFundingPull: cpFundingPull, cpFundReconcile: cpFundReconcile, cpFundTxReconcile: cpFundTxReconcile, fundAlarmRun: fundAlarmRun, fundAlarmTick: fundAlarmTick, fundingRoute: fundingRoute, posCardCollectedRange: posCardCollectedRange };
}
const SHOP = require('../core/shop');
/* @card @hub @switch */
function fundingFor(o) {
  const mk = o.mail && o.mail.kit;
  return kit({ ENV: o.env || {}, DATADIR: o.dataDir, http: o.http, https: o.https, send: o.send,
    readDB: function () { return { db: require('./dupalarm').v1DbFrom(o.events()) }; },
    emailConfigured: function () { return !!(o.mail && o.mail.on && mk && mk.emailConfigured()); }, GM: mk ? mk.GM : {}, sendEmail: require('./dupalarm').mailedRow(o, 'Settlement check emailed')  ,
    onFault: function (where, why, r) { if (typeof o.onFault === 'function') { try { o.onFault(where, why, r); } catch (_) {} } } });
}
module.exports = { kit: kit, fundingFor: fundingFor };
