'use strict';
function kit(env) {
  var Date = env.Date || global.Date, DB = env.DB, S = env.S, SYNC = env.SYNC || { apiBase: '' }, hubKey = env.hubKey || function () { return ''; }, autoAllowed = env.autoAllowed || function () { return false; }, can = env.can || function () { return false; }, hlcNow = env.hlcNow || function () { return 0; }, saveDB = env.saveDB || function () {}, logEvent = env.logEvent || function () {}, billsMonthly = env.billsMonthly, money = env.money, doEmailStatement = env.doEmailStatement, monthlyAutoChargeRun = env.monthlyAutoChargeRun, hubEmail = env.hubEmail, salesTaxReportBody = env.salesTaxReportBody, salesTaxFiling = env.salesTaxFiling || function () { return null; }, salesTaxBase = env.salesTaxBase || function () { return null; }, taxKept = env.taxKept || function () {},   stmtHeld = env.stmtHeld || function () { return false; }, stmtBillDue = env.stmtBillDue || function (c) { return (c && c.balance) || 0; },   stmtHeldWords = env.stmtHeldWords || function () { return ''; },   stmtHeldWhy = env.stmtHeldWhy || function () { return ''; };
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @order @report — a date as YYYY-MM-DD in the SHOP’s timezone */
function isoLocal(d){ return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @email */
function emailSalesTaxToAccountant(from,to,plain){ var acc=(S().taxEmail||S().accountantEmail||'').trim();     if(!acc) return Promise.resolve({ok:false,error:'no accountant email'});
  return hubEmail({ to:acc, ccOwner:true  , subject:SHOP.NAME+' — Sales & Sales Tax · '+from+' to '+to, html:'<div style="font-family:Arial,Helvetica,sans-serif;color:#111">'+salesTaxReportBody(from,to,false,plain)+'<p style="font-size:11px;color:#666">Automated monthly sales-tax report — '+STORES.counterNames(' &amp; ')+' broken out, with a grand-total line.</p></div>' })
    .then(function(j){ logEvent('Sales-tax report emailed', acc+' · '+from+' → '+to+(j&&j.ok?'':' · FAILED'+((j&&j.error)?' ('+j.error+')':''))); return j; }); }
/* @email @account — does this account get its statement by EMAIL? A valid address AND not marked 📮 mail-only */
function stmtEmailable(c){ return !!c && !c.stmtMail && String(c.email||'').split(/[,;\s]+/).some(function(a){ return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a); }); }
/* @tax @email */
function taxMonthsToFile(month){ var last=Object.keys(S().taxFiled||{}).sort().pop(), out=[]; if(last) for(var d=new Date(Number(last.slice(0,4)),Number(last.slice(5,7)),1), m=isoLocal(d).slice(0,7); m<month&&out.length<240; d.setMonth(d.getMonth()+1), m=isoLocal(d).slice(0,7)) out.push(m); return out.slice(-11).concat([month]); }
/* @tax @email */
function fileTaxMonth(mo){ var from=mo+'-01', to=isoLocal(new Date(Number(mo.slice(0,4)),Number(mo.slice(5,7)),0)), kept=null, base=null;
  try{ kept=salesTaxFiling(from,to); }catch(e){ try{ base=salesTaxBase(mo); }catch(e2){ base=null; }
    logEvent('Sales-tax figures not kept', from+' → '+to+' · '+String((e&&e.message)||e)+(base?'':' · what its tickets change by from now on will NOT go on a later report: compare it by hand')); }
  try{ emailSalesTaxToAccountant(from,to,!kept); }catch(e){}
  var _tf=S().taxFiled=S().taxFiled||{}; _tf[mo]=Date.now();
  taxKept(kept||base); }
/* @money @card */
function autoBillingRun(){
  var monthlyTargets=DB.customers.filter(function(c){ return billsMonthly(c) && (c.balance||0)>0.005 && stmtBillDue(c)>0.005; });    
  monthlyAutoChargeRun().then(function(sum){
    var okEmail=stmtEmailable;
    var recips={}; DB.customers.forEach(function(c){ if(c.isAccount && !billsMonthly(c) && (c.balance||0)>0.005 && stmtBillDue(c)>0.005) recips[c.id]=c; });     monthlyTargets.forEach(function(c){ recips[c.id]=c; });
    var list=Object.keys(recips).map(function(k){ return recips[k]; });
    var heldL=list.filter(function(c){ return stmtHeld(c); }), withEmail=list.filter(function(c){ return okEmail(c) && !stmtHeld(c); }), noEml=list.filter(function(c){ return !okEmail(c) && !stmtHeld(c); });
    heldL.forEach(function(c){ var _w=String(stmtHeldWords(c)||'').replace(/^⚠ Statement HELD — /,''); logEvent('Statement HELD', (((c.first||'')+' '+(c.last||'')).trim()||c.id)+' — '+(_w||'a card charge on the account has no confirmed answer, so a statement saying they still owe could make them pay twice. Settle it (its ⚠ record on the chase list, or Admin → Devices → 💳 Card answers being checked), then send it from A/R.')); });
    withEmail.forEach(function(c){ try{ doEmailStatement(c.id, {}); }catch(e){} });
    var now=new Date(); var from=isoLocal(new Date(now.getFullYear(), now.getMonth()-1, 1)), to=isoLocal(new Date(now.getFullYear(), now.getMonth(), 0));
    taxMonthsToFile(from.slice(0,7)).forEach(fileTaxMonth);
    S().statementRun={at:Date.now(), month:(new Date().getFullYear()+'-'+(new Date().getMonth()+1)), emailed:withEmail.length, printed:0, toPrint:noEml.length, autoCharged:sum.charged, autoTotal:sum.total, autoDeclined:sum.declined, autoUnconfirmed:sum.unconfirmed||0, autoNotCharged:sum.notCharged||0, autoHeld:sum.heldCard||0, held:heldL.length, heldIds:heldL.map(function(c){ return String(c.id); }).slice(0,60), heldWhy:heldL.map(function(c){ return String(stmtHeldWhy(c)||''); }).slice(0,60), by:'Auto · '+require('../core/usdates').nth(S().billingDay)+' of month', auto:true};     S()._t=hlcNow();
    logEvent('Auto billing', withEmail.length+' statement(s) emailed · '+noEml.length+' to print · auto-charged '+sum.charged+' card(s) '+money(sum.total)+(sum.declined?' · '+sum.declined+' DECLINED → Needs Collection':'')+(sum.unconfirmed?' · '+sum.unconfirmed+' UNCONFIRMED (held — look it up on the chase list)':'')+(sum.notCharged?' · '+sum.notCharged+' NOT CHARGED (nothing was taken — still owed)':'')+(sum.heldCard?' · '+sum.heldCard+' HELD (an earlier card charge is unsettled — nothing sent)':'')+(heldL.length?' · '+heldL.length+' statement'+(heldL.length===1?'':'s')+' HELD':'')+(sum.skipped?' · '+sum.skipped+' SKIPPED (already charged this month — a second run was blocked)':'')+(sum.blocked?' · ⛔ '+sum.blocked+' BLOCKED as a probable duplicate — nothing sent to those cards':'')+' · sales-tax → accountant');
    saveDB();
  });
}
/* @money @card */
function autoBillingCheck(){ if(!autoAllowed()) return;     try{
  if(!(typeof SYNC!=='undefined' && SYNC.apiBase && hubKey())) return;
  if(!can('reports')) return;
  var now=new Date(); var day=now.getDate(); var bill=Number(S().billingDay)||1; var mk=now.getFullYear()+'-'+two(now.getMonth()+1);
  if(day<bill || day>bill+4) return;
  if(now.getHours()<8 || now.getHours()>=20) return;
  if(S().autoBillMonth===mk) return;
  S().autoBillMonth=mk; S()._t=hlcNow(); saveDB();
  autoBillingRun();
}catch(e){} }
  return { two: two, isoLocal: isoLocal, emailSalesTaxToAccountant: emailSalesTaxToAccountant, autoBillingRun: autoBillingRun, autoBillingCheck: autoBillingCheck };
}
const SHOP = require('../core/shop');
const STORES = require('../core/stores');
const J = function (v) { return JSON.stringify(v == null ? null : v); };
const NO_CHARGE = { charged: 0, total: 0, declined: 0, skipped: 0, blocked: 0 };
/* @clock @hub — a Date that reads the hub's clock */
function clockDate(nowFn) {
  const R = global.Date;
  function D() { return arguments.length ? new R(...arguments) : new R(nowFn()); }
  D.now = function () { return nowFn(); }; D.parse = R.parse; D.UTC = R.UTC; D.prototype = R.prototype;
  return D;
}
/* @ar @email @hub */
function billingFor(o) {
  const nowFn = o.now || Date.now, need = function (m) { return require('../' + m); };
  const mailOk = function () { return !!(o.mail && o.mail.on && o.mail.configured && o.mail.configured()); };
  let busy = false, lateMonth = null;
  /* @ar @email @storage — the month is claimed FIRST */
  async function check() {
    if (!o.on) return { ran: false, why: 'the automatic work is switched off on the hub (the owner turns it back on)' };
    if (!mailOk()) return { ran: false, why: 'e-mail is switched off on the hub (the owner turns it back on)' };
    if (busy) return { ran: false, why: 'a run is still going' };
    busy = true; const ends = [];
    try {
      const AGGS = ['pricebook', 'orders', 'customers', 'money', 'till', 'collections', 'cards'], take = function () { return require('./readings').foldsHeld(o.events(), AGGS); };
      let ev = take(); const book = ev('pricebook');
      const started = [], sentBefore = [];
      const log = function (type, detail) { o.record('audit.logged', 'billing', { job: 'billing', type: String(type).slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }); };
      const post = function (p) { const pr = Promise.resolve(o.mail.post(p)); started.push(pr); return pr; };
      let ark = null, rpk = null, F = null, custs = null, paper = null, paperO = null;
      const folds = function () { if (!F) F = { orders: ev('orders').orders, customers: ev('customers').customers, money: ev('money'), till: ev('till'), coll: ev('collections') }; return F; };
      const arK = function () { if (!ark) { const f = folds(); ark = need('core/ar').kitFor(book, f.orders, f.customers, f.money, f.till, f.coll, { Date: clockDate(nowFn), post: function (path, p) { return post(p); }, empName: function () { return 'the hub (billing day)'; }, logEvent: log, cardHeldOf: function (cid) { return hubHeld[cid] || ''; },
        receiptText: function (o0) { if (!paper) paper = need('core/print').paperKit(book, f.customers, f.money, typeof o.view === 'function' ? o.view('cards') : null); if (!paperO) { paperO = Object.create(null); (f.orders || []).forEach(function (x) { if (x && x.id) paperO[x.id] = x; }); } return paper((o0 && paperO[o0.id]) || null); },
        onSave: function (facts) { facts.forEach(function (x) { o.record(x.type, x.key, x.payload); }); } }); } return ark; };
      const hadTax = (book.taxFiledAs && book.taxFiledAs.months) || {}; let taxBook = Object.assign({}, book, { taxFiledAs: require('./taxfiled').withEarlier(book.taxFiled, book.taxFiledAs) });
      const repK = function () { if (!rpk) { const f = folds(); rpk = need('core/reports').kitFor(taxBook, f.orders, f.customers, f.money, f.till, {}, {}); } return rpk; };
      /* @tax @fact */
      const taxChecked = function (x) { const why = x && need('core/registry').typeDef('pricebook.settings.set').validate({ taxFiledAs: x }); if (why) throw new Error(why); return x; };
      const DBlazy = { get customers() { if (!custs) custs = Object.keys(arK().custById).map(function (id) { return arK().custById[id]; }); return custs; } };
      const S0 = { billingDay: book.billingDay != null ? book.billingDay : 1, accountantEmail: book.accountantEmail || '', taxEmail: book.taxEmail || '' };
      if (book.autoBillMonth) S0.autoBillMonth = book.autoBillMonth; if (book.taxFiled) S0.taxFiled = JSON.parse(J(book.taxFiled)); if (book.statementRun) S0.statementRun = JSON.parse(J(book.statementRun));
      if (lateMonth && S0.autoBillMonth === lateMonth) delete S0.autoBillMonth;
      const KEYS = ['autoBillMonth', 'taxFiled', 'taxFiledAs', 'statementRun'], was = {}; KEYS.forEach(function (key) { was[key] = J(S0[key]); });
      const saveDB = function () { const set = {}; KEYS.forEach(function (key) { const v = J(S0[key]); if (S0[key] != null && v !== was[key]) { set[key] = JSON.parse(v); was[key] = v; } }); if (Object.keys(set).length) { const cl = o.record('pricebook.settings.set', 'settings', set); if (set.autoBillMonth && o.held && !o.held(cl)) { claimLost = true; lateMonth = set.autoBillMonth; throw new Error('the month\'s claim did not land (the hub store refused it)'); } if (set.autoBillMonth) { lateMonth = null; if (o.work && !endWork) { endWork = o.work.begin('billing', 'the run for ' + set.autoBillMonth, true); ends.push(endWork); } } } };   /* @hub @storage */
      let endWork = null;
      let charge = null, runDone = null, runErr = null, claimLost = false, heldIds = new Set(), heldCardIds = new Set(), hubHeld = Object.create(null);
      const noCharge = function () { const p = Promise.resolve(Object.assign({}, NO_CHARGE)); charge = { then: function (cb) { runDone = p.then(cb).then(null, function (e) { runErr = e; }); return runDone; } }; return charge; };
      /* @card @money — THE MONTHLY AUTO-CHARGE */
      const cardRun = function () {
        const f = folds(), cf = ev('cards');
        const ck = need('core/cardonfile').kitFor({ pricebook: book, orders: f.orders, customers: f.customers, money: f.money, cards: cf }, { till: f.till, collections: f.coll, store: '1', isOwner: true, can: function () { return true; },
          empName: function () { return 'the hub (monthly auto-charge)'; }, window: {}, Date: clockDate(nowFn), logEvent: log, autoAllowed: function () { return true; }, cardsOn: true, eager: true,
          hub: function (action, body) { return o.cards.pay(action, body); }, onSave: function (facts) { facts.forEach(function (x) { o.record(x.type, x.key, x.payload); }); } });
        const p = Promise.resolve(ck.monthlyAutoChargeRun()).then(function (sum) { ev = take(); ark = null; rpk = null; F = null; custs = null; paper = null; paperO = null; ((sum && sum.held) || []).forEach(function (id) { heldIds.add(String(id)); }); ((sum && sum.heldCardIds) || []).forEach(function (id) { heldCardIds.add(String(id)); }); return hubHolds().then(function () { return sum || Object.assign({}, NO_CHARGE); }); });
        charge = { then: function (cb) { runDone = p.then(cb).then(null, function (e) { runErr = e; }); return runDone; } }; return charge; };
      /* @card @email */
      const hubHolds = function () { return Promise.resolve().then(function () { return o.cards.pay('held', {}); }).then(function (j) { const mny = folds().money, mm = need('aggregates/money'); ((j && j.ok && j.held) || []).forEach(function (x) { if (x && x.cid && !hubHeld[x.cid] && !(x.orderid && mm.cpPaymentsOf(mny, x.orderid).length)) hubHeld[x.cid] = String(x.words || ('a card charge of $' + ((x.cents || 0) / 100).toFixed(2) + ' is being checked (CardPointe order ' + (x.orderid || '?') + ')')); }); }, function () {}); };
      const failed = function (why) { log('Auto billing FAILED', 'the run for ' + (S0.autoBillMonth || '') + ' stopped: ' + why + ' — check A/R and send what is missing with 📧 Send all'); };
      const k = kit({ Date: clockDate(nowFn), DB: DBlazy, S: function () { return S0; },
        SYNC: { apiBase: 'hub' }, hubKey: function () { return 'hub'; }, autoAllowed: function () { return true; }, can: function () { return true; }, hlcNow: nowFn, saveDB: saveDB, logEvent: log,
        billsMonthly: function (c) { return arK().billsMonthly(c); }, money: function (n) { return arK().money(n); }, salesTaxReportBody: function (a, b, c, d) { return repK().salesTaxReportBody(a, b, c, d); }, hubEmail: post,
        salesTaxFiling: function (a, b) { return taxChecked(repK().salesTaxFiling(a, b)); }, salesTaxBase: function (m) { return taxChecked(repK().salesTaxBase(m)); },
        taxKept: function (x) { const of = (taxBook.taxFiledAs && taxBook.taxFiledAs.months) || {}, more = {}; Object.keys(of).forEach(function (m) { if (!hadTax[m]) more[m] = of[m]; });
          if (x) S0.taxFiledAs = { months: Object.assign({}, more, x.months), now: x.now };
          taxBook = Object.assign({}, taxBook, { taxFiled: JSON.parse(J(S0.taxFiled)) }, x ? { taxFiledAs: { months: Object.assign({}, x.months, (taxBook.taxFiledAs && taxBook.taxFiledAs.months) || {}), now: x.now } } : {}); rpk = null; },
        monthlyAutoChargeRun: (o.cards && o.cards.on && o.cards.pay) ? cardRun : noCharge,   /* @card — cards OFF */
        stmtHeld: function (c) { if (heldIds.has(String(c.id))) return true; const kc = arK().custById[c.id]; return !!(kc && arK().stmtHeld(kc)); },
        stmtHeldWords: function (c) { const kc = arK().custById[c.id]; return kc ? arK().stmtHeldWords(kc) : ''; },
        stmtBillDue: function (c) { const kc = arK().custById[c.id]; return kc ? arK().stmtBillDue(kc) : (c.balance || 0); },    
        stmtHeldWhy: function (c) { const kc = arK().custById[c.id], id = String(c.id); return arK().stmtWhyNow(kc || c, heldIds.has(id) && !heldCardIds.has(id), heldCardIds.has(id)); },    
        doEmailStatement: function (cid, opts) { const c = arK().custById[cid]; if (c && arK().stmtSentThisMonth(c)) { sentBefore.push(c); return Promise.resolve(null); }
          if (heldIds.has(String(cid))) { log('Statement HELD', ((c && ((c.first || '') + ' ' + (c.last || '')).trim()) || cid) + ' — the monthly card charge has no confirmed answer, so a statement saying they still owe could make them pay twice. Settle the ⚠ record on the chase list, then send it from A/R.'); return Promise.resolve(null); }     const pr = Promise.resolve(arK().doEmailStatement(cid, opts)); started.push(pr); return pr; } });
      const month0 = S0.autoBillMonth || null;
      k.autoBillingCheck();
      if (!charge && claimLost) return { ran: false, why: 'the month\'s claim did not land (the hub store refused it) — nothing was sent; the next look tries again' };
      if (!charge) { const claimed = (S0.autoBillMonth || null) !== month0; if (claimed) failed('before any statement went (the billing run caught an error)'); return { ran: false, why: claimed ? 'the month was claimed but the run stopped' : 'not the billing window, or this month already ran' }; }
      if (runDone) await runDone;
      await Promise.all(started.map(function (p) { return p.catch(function () {}); }));
      await new Promise(function (r) { setImmediate(r); });
      sentBefore.forEach(function (c) { log('Statement already sent', ((c.first || '') + ' ' + (c.last || '')).trim() + ' — had this month\'s statement already; not e-mailed a second time'); });
      if (runErr) failed(String((runErr && runErr.message) || runErr).slice(0, 200));
      return { ran: true, month: S0.autoBillMonth, statementRun: S0.statementRun || null, taxFiled: S0.taxFiled || null, alreadySent: sentBefore.length, error: runErr ? String((runErr && runErr.message) || runErr) : undefined };
    } finally { busy = false; ends.forEach(function (end) { end(); }); }
  }
  return { check: check, on: !!o.on };
}
module.exports = { kit: kit, billingFor: billingFor, clockDate: clockDate };
