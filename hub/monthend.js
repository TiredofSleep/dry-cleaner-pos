'use strict';
function kit(env) {
  var fetchDb = env.fetchDb, loadSandbox = env.loadSandbox, YEAR = env.YEAR || null, MONTH = env.MONTH || null, ALERT = !!env.ALERT, http = env.http, ownerEmail = env.ownerEmail || function () { return ''; }, console = env.console || { log: function () {}, error: function () {} }, process = { env: {} };
let pass = 0, warn = 0, fail = 0;
const LOG = [];
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
const say = l => { LOG.push(l); console.log(l); };
const ok   = (m, d) => { pass++; say('  ✅ ' + m + (d ? '   ' + d : '')); };
const note = (m, d) => { warn++; say('  ⓘ  ' + m + (d ? '   ' + d : '')); };
const bad  = (m, d) => { fail++; say('  ❌ ' + m + (d ? ' — ' + d : '')); };
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
const fmt = t => new Date(t).toLocaleString('en-US', { timeZone: SHOP.TIMEZONE, month: 'short', day: 'numeric', year: 'numeric' });
/* @email @ar @report */
function emailBroken(periodLabel){
  return new Promise(res => {
    const broken = LOG.filter(l => l.indexOf('❌') >= 0);
    const body = '<div style="font-family:Arial,Helvetica,sans-serif;color:#111">'
      + '<h2 style="margin:0 0 6px">📅 Month-end rehearsal FAILED</h2>'
      + '<p style="color:#555">' + esc(periodLabel) + ' — run before the real month-end. Nothing was sent or charged.</p>'
      + '<ul>' + broken.map(r => '<li>' + esc(r.trim()) + '</li>').join('') + '</ul>'
      + '<p style="color:#777;font-size:12px">A broken line means a customer would have received that. '
      + 'Run <code>node month-end-check.js</code> on the hub for the full report.</p></div>';
    let k = '';
    const d = Buffer.from(JSON.stringify({ to: ownerEmail(), subject: SHOP.SHORT+' POS — month-end rehearsal failed (' + fail + ')', html: body }));
    const rq = http.request({ host: '127.0.0.1', port: (process.env.DCPOS_PORT || 8090), path: '/api/email', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': d.length, 'x-dcpos-key': k, 'x-dcpos-device': 'month-end-check' } },
      r => { let b = ''; r.on('data', c => b += c); r.on('end', () => { console.log('alert email: ' + r.statusCode); res(); }); });
    rq.on('error', e => { console.log('alert email failed: ' + e.message); res(); });
    rq.write(d); rq.end();
  });
}
/* @ar @report @proof */
async function monthEndMain(){
  const db = await fetchDb();
  const { sandbox, vm } = loadSandbox();
  sandbox.__LIVE = db;
  vm.runInContext('DB = __LIVE;', sandbox);
  vm.runInContext("fetch = function(){ throw new Error('month-end-check is READ-ONLY: something tried to send'); };"
    + "saveDB = function(){}; toast = function(){}; go = function(){}; closeModal = function(){};", sandbox);

  sandbox.__POPTS = (YEAR && MONTH) ? { year: Number(YEAR), month: Number(MONTH) } : {};
  const P = JSON.parse(vm.runInContext('JSON.stringify(stmtPeriod(__POPTS))', sandbox));

  console.log('\n📅 MONTH-END REHEARSAL — nothing is sent, charged or written');
  console.log('   period : ' + P.periodLabel);
  console.log('   covers : ' + fmt(P.start) + ' → ' + fmt(P.end));
  console.log('   due    : ' + fmt(P.due) + '  (' + Math.round((P.due - Date.now()) / 86400000) + ' days out)\n');

  const endD = new Date(P.end), nextMonth = new Date(endD.getFullYear(), endD.getMonth() + 1, 1);
  (nextMonth - endD) === 1 ? ok('the period closes on the last day of its month')
                           : bad('the period does NOT close on a month boundary', fmt(P.end));
  Math.round((P.due - Date.now()) / 86400000) === 30 ? ok('the due date is 30 days out from today')
                                                     : bad('the due date is not 30 days out', fmt(P.due));

  const need = JSON.parse(vm.runInContext('JSON.stringify(statementsNeeded().map(function(c){ return {id:c.id, n:(c.business||((c.first||"")+" "+(c.last||""))).trim(), bal:c.balance||0, email:c.email||"" }; }))', sandbox));
  const run  = JSON.parse(vm.runInContext('JSON.stringify(statementsRunThisMonth())', sandbox));
  console.log('  — who is waiting —');
  need.length ? need.forEach(c => console.log('     ' + c.n.slice(0, 26).padEnd(28) + money(c.bal).padStart(10) + '   ' + (c.email ? 'email' : 'PRINT (no email)')))
              : console.log('     nobody');
  run.ran ? ok('the month reads DONE', run.how) : note(need.length + ' account(s) still waiting', run.how);

  console.log('  — every statement, actually rendered —');
  const accts = JSON.parse(vm.runInContext('JSON.stringify((DB.customers||[]).filter(function(c){ return c.isAccount && (c.balance||0)>0.005; })'
    + '.map(function(c){ return {id:c.id, n:(c.business||((c.first||"")+" "+(c.last||""))).trim(), bal:c.balance||0}; }))', sandbox));
  if (!accts.length) note('no account carries a balance — nothing to bill this month');
  accts.forEach(a => {
    sandbox.__CID = a.id;
    let html = '';
    try { html = vm.runInContext('stmtBodyFor(cust(__CID), __POPTS)', sandbox); }
    catch (e) { bad(a.n + ' — the statement THROWS', String((e && e.message) || e).slice(0, 140)); return; }
    const txt = String(html).replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ');
    if (!html || html.length < 500) { bad(a.n + ' — the statement rendered almost nothing', html.length + ' chars'); return; }
    const leaks = ['undefined', 'NaN', '[object Object]', 'Infinity'].filter(w => txt.indexOf(w) >= 0);
    if (leaks.length) { bad(a.n + ' — a customer would read raw ' + leaks.join(', ')); return; }
    if (/(^|[^0-9])0-piece order/.test(txt)) { bad(a.n + ' — a customer would read "0-piece order"'); return; }
    const dates = txt.match(/\d\d\/\d\d\/\d{4}|(?<![\d-])\d{1,2}-\d{1,2}-\d\d(?![\d-])/g) || [];
    if (dates.length < 2) { bad(a.n + ' — no closing AND due date on the page', dates.join(' ')); return; }
    ok(a.n.slice(0, 26).padEnd(28) + money(a.bal).padStart(10) + '   renders' + (/Past due/.test(txt) ? ', past-due itemised' : ''));
  });

  console.log('  — aging vs balance —');
  accts.forEach(a => {
    sandbox.__CID = a.id;
    const r = JSON.parse(vm.runInContext('JSON.stringify((function(){ var c=cust(__CID); var g=acctAging(c); return {total:g.total, bal:Math.round((c.balance||0)*100)/100}; })())', sandbox));
    Math.abs(r.total - r.bal) < 0.02
      ? ok(a.n.slice(0, 26).padEnd(28) + 'aging ' + money(r.total) + ' = balance ' + money(r.bal))
      : bad(a.n + ' — the aging table and the balance DISAGREE', 'aging ' + money(r.total) + ' vs balance ' + money(r.bal));
  });

  sandbox.__PEND = P.end;
  const targets = JSON.parse(vm.runInContext('JSON.stringify((DB.customers||[]).filter(function(c){ return typeof billsMonthly==="function" && billsMonthly(c) && (c.balance||0)>0.005; })'
    + '.map(function(c){ return {n:(c.business||((c.first||"")+" "+(c.last||""))).trim(), bal:c.balance||0, due:(typeof acctBilledDue==="function" ? acctBilledDue(c, __PEND) : (c.balance||0)), card:(typeof hasCardOnFile==="function" && hasCardOnFile(c)), chk:!!c.statementOnly}; }))', sandbox));
  console.log('  — the card step, rehearsed —');
  if (!targets.length) note('no monthly customer carries a balance, so no card would be charged');
  targets.forEach(t => console.log('     ' + (t.chk ? '✉️ pays by check' : t.card ? '💳' : '⚠️ NO CARD') + ' ' + t.n.slice(0, 26).padEnd(28) + money(t.due) + (Math.abs(t.due - t.bal) > 0.005 ? '   billed, of ' + money(t.bal) + ' (the rest is current)' : '')));
  const noCard = targets.filter(t => !t.card && !t.chk);
  if (noCard.length) note(noCard.length + ' monthly customer(s) would be billed but have NO card on file', noCard.map(t => t.n).join(', '));
  else if (targets.length) ok('every monthly customer with a balance has a card on file or pays by check');

  console.log('\n══ ' + pass + ' ok · ' + warn + ' to look at · ' + fail + ' broken ══');
  if (fail && ALERT) await emailBroken(P.periodLabel);
  if (fail) console.log('⚠️ A BROKEN LINE MEANS A CUSTOMER WOULD HAVE RECEIVED THAT. Fix before the real month-end.\n');
  else console.log('The month-end would produce sound documents.\n');
  return { pass: pass, warn: warn, fail: fail, log: LOG.slice(), period: P.periodLabel };
}
  return { monthEndMain: monthEndMain, emailBroken: emailBroken };
}
const SHOP = require('../core/shop');
const nodeVm = require('vm');
const pad2 = function (n) { return String(n).padStart(2, '0'); };
/* @clock — the shop's calendar day */
function localDay(t) { return t.getFullYear() + '-' + pad2(t.getMonth() + 1) + '-' + pad2(t.getDate()); }
/* @ar @report @hub */
function monthEndFor(o) {
  const nowFn = o.now || Date.now, need = function (m) { return require('../' + m); };
  const mailOk = function () { return !!(o.mail && o.mail.on && o.mail.configured && o.mail.configured()); };
  /* @ar @report — one month-end rehearsal on the facts as they are now */
  function run(alert) {
    const ev = o.events(), book = need('aggregates/pricebook').fold(ev), orders = need('aggregates/orders').fold(ev).orders, customers = need('aggregates/customers').fold(ev).customers;
    const arK = need('core/ar').kitFor(book, orders, customers, need('aggregates/money').fold(ev), need('aggregates/till').fold(ev), need('aggregates/collections').fold(ev), {});
    const lines = []; let mailed = null;
    const deliver = function (j) { if (!j || !j.to) return Promise.resolve({ ok: false, error: 'no owner address on the hub (DCPOS_SMTP_BCC)' }); if (!o.mail) return Promise.resolve({ ok: false, off: true, error: 'no mail' });
      return Promise.resolve(o.mail.send({ to: [j.to], subject: j.subject, html: j.html })); };
    const k = kit({ ALERT: !!alert, console: { log: function (l) { lines.push(String(l)); }, error: function (l) { lines.push(String(l)); } },
      ownerEmail: function () { return String((o.mail && o.mail.kit && o.mail.kit.GM && o.mail.kit.GM.bcc) || ''); },
      fetchDb: function () { return Promise.resolve({ customers: Object.keys(arK.custById).map(function (id) { return arK.custById[id]; }) }); },
      loadSandbox: function () { return { vm: nodeVm, sandbox: nodeVm.createContext({ stmtPeriod: arK.stmtPeriod, statementsNeeded: arK.statementsNeeded, statementsRunThisMonth: arK.statementsRunThisMonth,
        stmtBodyFor: arK.stmtBodyFor, acctAging: arK.acctAging, billsMonthly: arK.billsMonthly, acctBilledDue: arK.acctBilledDue,     cust: function (id) { return arK.custById[id] || null; } }) }; },
      http: { request: function (opts, cb) { let body = ''; const rq = { on: function () { return rq; }, write: function (d) { body += String(d); },
        end: function () { let j = {}; try { j = JSON.parse(body); } catch (e) {}
          deliver(j).then(function (r) { mailed = Object.assign({ to: j.to || '', subject: j.subject || '' }, r || {}); const resp = { statusCode: r && r.ok ? 200 : 502, on: function (evn, f) { if (evn === 'end') setImmediate(f); return resp; } }; cb(resp); }); } };
        return rq; } } });
    return k.monthEndMain().then(function (r) { return Object.assign({ lines: lines, mailed: mailed }, r || {}); });
  }
  const log = function (type, detail) { if (o.record) o.record('audit.logged', 'monthend', { job: 'monthend', type: type, detail: String(detail).slice(0, 600) }); };
  /* @email @report */
  async function check() {
    if (!o.on) return { ran: false, why: 'the automatic work is switched off on the hub (the owner turns it back on)' };
    if (!mailOk()) return { ran: false, why: 'e-mail is switched off on the hub (the owner turns it back on)' };
    const now = nowFn(), t = new Date(now), day = localDay(t), mins = t.getHours() * 60 + t.getMinutes(), d = t.getDate();
    if (!((d === 1 || d === 25) && mins >= 8 * 60 + 30)) return { ran: false, why: 'not the 1st or the 25th from 8:30 AM' };
    if (o.claims.get('monthend') === day) return { ran: false, why: 'already ran today' };
    o.claims.set('monthend', day);
    const r = await run(true);
    log('Month-end rehearsal', r.pass + ' ok · ' + r.warn + ' to look at · ' + r.fail + ' broken' + (r.mailed ? (r.mailed.ok ? ' → the owner' : ' · the alarm e-mail did not go: ' + (r.mailed.error || 'no answer')) : ''));
    return Object.assign({ ran: true, day: day }, r);
  }
  /* @ar @report — the month-end rehearsal now, e-mailing nobody */
  function report() { return run(false); }
  return { check: check, report: report };
}
module.exports = { kit: kit, monthEndFor: monthEndFor };
