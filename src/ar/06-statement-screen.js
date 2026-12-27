/* @print @money @ar — the statements screen, credit on account, and the printed text (src/ar/06-statement-screen.js) */
/* @print — prints a statement for every owing account with no e-mail */
function printNoEmailStatements(){ if(!can('reports')){ denyMsg(); return; } var list=noEmailOwing(); if(!list.length){ toast('No account statements need printing'); return; }
  if(!confirm('Print '+list.length+' account statement'+(list.length>1?'s':'')+' (no email on file, or marked 📮 mail) to mail?\n\n⚠ Run from the '+STORES.name(STORES.routeCounter)+' station so they land on the full-size printer.')) return;
  var i=0; (function nx(){ if(i>=list.length) return; try{ printStatementPage(list[i].id); list[i].lastStatementSent=Date.now(); list[i]._t=hlcNow(); saveDB(); }catch(e){} i++; setTimeout(nx,1800); })();
  logEvent('Statements printed', list.length+' (no email, or 📮 mail) for mailing'); saveDB(); toast('🖨 Printing '+list.length+' statement(s) to mail'); }
/* @sms — the balance-reminder text for one customer */
function textCustomer(cid){ const c=cust(cid); const msg=SHOP.NAME+': Hi '+smsGreetName(c)+', your account balance is '+money(c.balance||0)+'. Thank you!'; logEvent('Text (sim)', c.first+' '+c.last+' — balance reminder'); modal('<h2>📲 Text '+esc(c.first)+'</h2><div class="receipt">'+esc(msg)+'</div><p class="help">Sends via Twilio once the hub is wired.</p><div class="row" style="justify-content:flex-end"><button class="btn" onclick="closeModal()">Close</button></div>'); }
/* @money @credit @ar — put credit on an account */
function accountCredit(cid){ if(!ownerGate('🔒 Account credits are owner-only')) return; const c=cust(cid); if(!c) return;
  modal('<h2>💳 Credit account — '+esc(c.first+' '+c.last)+'</h2>'+
    '<p class="muted">Current balance: <b>'+money(c.balance||0)+'</b>'+(!c.isAccount?' <span class="pill ready">not an account customer</span>':'')+'</p>'+
    '<div class="grid2"><div><label>Amount $</label><input id="acamt" type="number" step="0.01" min="0" placeholder="0.00"></div>'+
    '<div><label>Type</label><select id="actype"><option value="payment">Payment received</option><option value="credit">Courtesy credit</option><option value="adjust">Adjustment</option></select></div></div>'+
    '<div class="grid2"><div><label>How received <span class="muted">(payments only)</span></label><select id="achow"><option>Check</option><option>Cash</option></select></div><div></div></div>'+
    '<p class="help" style="margin:4px 0">💡 Collecting in person? Use <b>💵 Collect ▶</b> instead — it applies the payment to the orders, pickup-style. This tool is for mailed checks, courtesy credits &amp; adjustments.</p>'+
    '<label>Note (optional)</label><input id="acnote" placeholder="e.g. check #1234 / goodwill credit">'+
    '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="applyAccountCredit(\''+cid+'\')">Apply ▶</button></div>');
  var e=document.getElementById('acamt'); if(e) e.focus(); }
/* @money @credit — the owner-only credit dialog's save */
function applyAccountCredit(cid){ if(!ownerGate('🔒 Account credits are owner-only')) return; const c=cust(cid); if(!c) return; const amt=Math.round((Number(val('acamt'))||0)*100)/100; if(amt<=0){ toast('Enter an amount'); return; }
  const type=val('actype')||'credit'; const note=(val('acnote')||'').trim(); const how=val('achow')||'Check';
  if(type==='payment' && how==='Cash' && !requireDrawer()) return;
  var r=recordAccountPayment(c, amt, {clamp:false, ledgerType:(type==='payment'?'payment':'credit'), note:note||(type==='payment'?'Payment ('+how+')':type==='adjust'?'Adjustment':'Credit'), method:how, flag:'account', pushPayment:(type==='payment'), extras:((type==='payment'&&how==='Check'&&!drawerCheckedIn())?{mailed:true}:null)});
  logEvent('Account '+(type==='payment'?'payment ('+how+')':'credit'), c.first+' '+c.last+' '+money(amt)+(note?' ('+note+')':'')+' · balance '+money(r.before)+' → '+money(r.after)+' · by '+(empName()||'—'));
  saveDB(); closeModal(); toast('💳 '+money(amt)+' applied — balance now '+money(c.balance)); go(state.screen||'home', state.params||{}); }
/* @money @collections — close a chase record once the money is in—the one place that decides a debt is finished */
function collectionClose(rec,status,how,ts){ if(!rec) return; var now=ts||Date.now(); rec.status=status; rec.clearedBy=empName()||'—'; rec.clearedAt=now; rec.clearedHow=how; rec._t=now; }
/* @money @credit @collections @ar — pay debts the customer ALREADY owes from free credit, oldest chase first, then any remaining balance */
function creditToDebts(c){ var free=creditFree(c); if(free<=0.004||billCust(c)!==c) return 0; var used=0, nums=[];
  openCollections().filter(function(x){ return x.customerId===c.id && x.reason!=='card-unconfirmed'; }).sort(function(a,b){ return (a.ts||0)-(b.ts||0); }).forEach(function(rec){
    if(free<=0.004) return; var o=rec.orderId?order(rec.orderId):null;
    var owed=collectionOwedNow(rec); var use=Math.round(Math.min(free,owed)*100)/100; if(use<=0.004) return;
    var billed=!o || (DB.ledger||[]).some(function(e){ return e.orderId===o.id && e.type==='charge'; });
    if(!billed && ((o.creditApplied||0)>0.004 && !o.creditConsumed)) return;
    if(billed) recordAccountPayment(c, use, {ledgerType:'credit', orderId:(o&&o.id)||null, note:'Paid from store credit'+(o?' — '+o.number:''), method:'Store credit', pushPayment:false});
    else { o.creditApplied=Math.round(((o.creditApplied||0)+use)*100)/100; o.creditConsumed=true; }
    consumeCredit(c,use);
    if(use>=owed-0.004){ if(o){ o.paymentStatus='paid'; o.payMethod='Store credit'; } collectionClose(rec,'collected','Store credit'); }
    else { rec.amount=Math.round(((rec.amount||0)-use)*100)/100; rec._t=hlcNow(); }
    if(o) o._t=hlcNow();
    free=Math.round((free-use)*100)/100; used=Math.round((used+use)*100)/100; nums.push((rec.orderNumber||'balance')+' '+money(use)); });
  var bal=Math.max(0, Math.round(((c.balance||0)-heldBilled(c))*100)/100);
  if(free>0.004 && bal>0.004){ var u2=Math.round(Math.min(free,bal)*100)/100;
    recordAccountPayment(c, u2, {ledgerType:'credit', note:'Paid from store credit — balance', method:'Store credit', pushPayment:false}); consumeCredit(c,u2);
    free=Math.round((free-u2)*100)/100; used=Math.round((used+u2)*100)/100; nums.push('balance '+money(u2)); }
  if(used>0) logEvent('Store credit applied', custName(c)+' · paid '+nums.join(', ')+' · '+money(free)+' credit left');
  return used; }
var PRINT_DEFAULTS={
  receipt:{label:'🧾 Receipt / Ticket',header:SHOP.NAME.toUpperCase(),tagline:'',footer:'Thank you!',width:32,fontPx:13,copies:1,showLogo:true,showStore:true,showPromise:true,showPhone:true,showBarcode:true,showPrices:true},
  bag:{label:'👜 Bag / split ticket',header:SHOP.NAME.toUpperCase(),tagline:'',footer:'',width:32,fontPx:13,copies:1,showLogo:true,showStore:true,showPromise:true,showPhone:false,showBarcode:true,showPrices:true},
  quote:{label:'🧮 Quote',header:SHOP.NAME.toUpperCase()+' — QUOTE',tagline:'',footer:'Estimate only — thank you!',width:30,fontPx:13,showLogo:true},
  statement:{label:'📑 Statement',header:SHOP.NAME.toUpperCase()+' — STATEMENT',tagline:'',footer:'Please remit. Thank you!',width:30,fontPx:13,showLogo:true},
  manifest:{label:'🚚 Route manifest',header:'ROUTE MANIFEST',tagline:'',footer:'',width:42,fontPx:13,showLogo:true},
  priceList:{label:'📋 Price list',header:SHOP.NAME.toUpperCase()+' — PRICE LIST',tagline:'',footer:'Prices subject to change. Sales tax added at checkout.',width:40,fontPx:13,showLogo:true}
};
/* @print @settings — the print settings for ONE document type, defaults merged under whatever the shop has changed—so a per-document tweak never has to be repeated at a call site */
function PC(doc){ var d=PRINT_DEFAULTS[doc]||{}; var cfg=(S().print&&S().print[doc])||{}; return Object.assign({},d,cfg); }
/* @print @input — repeat a character to pad a receipt column */
function rep(ch,w){ w=Math.max(0,Math.floor(w)); var s=''; for(var i=0;i<w;i++) s+=ch; return s; }
/* @print — centre text in a fixed-width receipt column, truncating rather than wrapping */
function centerLine(s,w){ s=String(s==null?'':s); if(s.length>=w) return s.slice(0,w); return rep(' ',Math.floor((w-s.length)/2))+s; }
/* @print — pad right to a fixed column width, truncating anything longer—the left-hand side of every receipt row */
function padR(s,w){ s=String(s==null?'':s); return s.length>=w?s.slice(0,w):s+rep(' ',w-s.length); }
/* @print — pad left, for the money column, where the digits have to line up under each other */
function padL(s,w){ s=String(s==null?'':s); return s.length>=w?s.slice(0,w):rep(' ',w-s.length)+s; }
/* @order @report — today, in the shop’s timezone—the one string every date field, promise date and checklist bucket is keyed on */
function todayISO(){ const d=new Date(); return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @money @ar @account — an account's recent activity as a receipt-printer statement, the last 30 lines with the balance */
function statementText(c){ const cfg=PC('statement'); const W=Math.max(22,cfg.width||28);
  let t=centerLine(cfg.header||SHOP.NAME.toUpperCase()+' — STATEMENT',W)+'\n'+centerLine(todayISO().replace(/^\d\d(\d\d)-0?(\d+)-0?(\d+)$/,'$2-$3-$1'),W)+'\n'+rep('=',W)+'\n'+c.first+' '+c.last+'\n'+(c.email||'')+'\n'+rep('-',W)+'\n';
  const led=(DB.ledger||[]).filter(l=>l.customerId===c.id).slice(-30);
  if(!led.length) t+='(no recent activity)\n'; else led.forEach(l=>{ const o=order(l.orderId); const credit=/payment|credit/.test(l.type); t+=padR(new Date(l.date).toLocaleDateString()+' '+(o?o.number:(l.note||(credit?'Credit':''))),W-9)+padL((credit?'-':'')+money(l.amount),9)+'\n'; });
  t+=rep('-',W)+'\n'+padR('BALANCE DUE',W-9)+padL(money(c.balance||0),9)+'\n'+rep('=',W)+'\n'+(cfg.footer?centerLine(cfg.footer,W):''); return t; }
/* @render — is this collapsible section open */
function discOpen(id){ return !!window.__disc[id]; }
/* @render — the little arrow, from the same state the section itself reads, so they cannot disagree */
function discCaret(id){ return discOpen(id)?'▾':'▸'; }
/* @screen @account @email — the 📑 Account Statements list */
function renderStatements(){
  let h=backBar('📑 Account Statements');
  const accts=DB.customers.filter(c=>c.isAccount);
  h+='<div class="panel"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><h2 style="margin:0">Account customers ('+accts.length+')</h2><button class="btn green big" onclick="sendAllStatements()">📤 Send statements</button></div>';
  h+='<div style="margin:4px 0">'+statementRunLine()+'</div>';
  (function(){ var _r=statementsRunThisMonth();
    h+='<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px">'+
       '<button class="btn'+(_r.ran?'':' green')+'"'+(_r.ran?' title="Already sent this month"':'')+
       ' onclick="emailAllStatements()">📧 Email all statements</button>'+
       '<span class="muted" style="font-size:12px;align-self:center">'+
       (_r.ran?('✓ done this month — '+esc(_r.how)):('⚠ '+esc(_r.how)))+'</span></div>';
  })();
  h+='<p class="help">Print or email any statement below. When you email, you pick the <b>period</b> (this month or a <b>year-end</b> full year) and the <b>attachments</b>: the statement always rides along as a PDF, and invoices can be skipped, attached <b>individually</b>, or merged with the statement into <b>one combined PDF</b> (our assembly invoices, ready to download and file). <b>📧 Email all</b> does the same for every account with an email <i>and</i> a balance owed. Email sends through the hub — setup lives under <b>Admin → Integrations → 📧 Email</b>.</p>';
  if(!accts.length) h+='<p class="muted">No account customers.</p>';
  const __arZero=function(c){ return Math.abs(+c.balance||0)<0.005; };
  const __arRow=function(c){ var _sl=stmtSentLine(c); return '<div class="list-item"><div><b>'+esc(c.last+', '+c.first)+'</b> <span class="muted">'+esc(c.email||'no email')+'</span> · <b>'+money(c.balance||0)+'</b>'+(_sl?'<div class="muted" style="font-size:12px">'+esc(_sl)+'</div>':'')+'</div><div><button class="back" onclick="printStatement(\''+c.id+'\')">🖨 Print</button> <button class="btn" onclick="emailStatement(\''+c.id+'\')">📧 Email</button></div></div>'; };
  accts.filter(function(c){ return !__arZero(c); }).forEach(function(c){ h+=__arRow(c); });
  (function(){ var z=accts.filter(__arZero); if(!z.length) return;
    h+='<div class="muted" style="margin:10px 4px 4px;cursor:pointer;user-select:none;font-weight:600" onclick="discToggle(\'arzero\')">'+discCaret('arzero')+' '+z.length+' account'+(z.length!==1?'s':'')+' with no balance'+(discOpen('arzero')?' · tap to hide':' · tap to show')+'</div>';
    if(discOpen('arzero')) z.forEach(function(c){ h+=__arRow(c); }); })();
  h+='</div>'; return h;
}
  return { stmtBillDue: stmtBillDue, money: money, billCust: billCust, custOnAccount: custOnAccount, billsMonthly: billsMonthly, arOpenCharges: arOpenCharges, acctOldestUnpaidDays: acctOldestUnpaidDays, acctOnHold: acctOnHold, arDaysOverdue: arDaysOverdue, computeTotals: computeTotals, orderPaidTotal: orderPaidTotal, orderOpenBalance: orderOpenBalance, orderARnet: orderARnet, openCollections: openCollections, collectionOwedNow: collectionOwedNow, custExtraMap: custExtraMap, custOwedNow: custOwedNow, pnpOwedRows: pnpOwedRows  , heldMap: heldMap, heldBilled: heldBilled, stmtHeld: stmtHeld, collectionHeldCap: collectionHeldCap, collectionOwedAll: collectionOwedAll, stmtRunHeld: stmtRunHeld, stmtCardHeld: stmtCardHeld  , stmtHeldWords: stmtHeldWords, stmtWhyNow: stmtWhyNow, owedLists: owedLists, statementRunLine: statementRunLine, arDashBody: arDashBody, arOpenOrders: arOpenOrders, arCollectSel: arCollectSel, acctAging: acctAging, statementHTML: statementHTML, stmtPeriod: stmtPeriod, stmtInvoiceOrders: stmtInvoiceOrders, stmtBodyFor: stmtBodyFor, stmtInvPapers: stmtInvPapers, stmtInvCells: stmtInvCells, stmtInvPrintHTML: stmtInvPrintHTML, stmtMonth: stmtMonth, emailStatement: emailStatement, emailStatementModal: emailStatementModal, emailStatementGo: emailStatementGo, doEmailStatement: doEmailStatement, statementsRunThisMonth: statementsRunThisMonth, statementsNeeded: statementsNeeded, stmtEmailable: stmtEmailable, noEmailOwing: noEmailOwing, statementsPrintList: statementsPrintList, emailAllStatements: emailAllStatements, emailAllGo: emailAllGo, emailAllTargets: emailAllTargets, emailAllRun: emailAllRun, sendAllStatements: sendAllStatements, printNoEmailStatements: printNoEmailStatements, stmtStructured: stmtStructured, statementEmailHTML: statementEmailHTML, stmtPayLines: stmtPayLines, stmtAutoPaid: stmtAutoPaid, stmtOpenInvoices: stmtOpenInvoices, stmtFifo: stmtFifo, stmtBook: stmtBook, arOpenBook: arOpenBook, arReopened: arReopened, stmtSentThisMonth: stmtSentThisMonth, textCustomer: textCustomer, accountCredit: accountCredit, applyAccountCredit: applyAccountCredit, creditToDebts: creditToDebts, statementText: statementText, renderStatements: renderStatements, stmtRecordSent: stmtRecordSent, stmtSentWords: stmtSentWords, stmtSentLine: stmtSentLine, stmtSentAll: stmtSentAll, arcStmtGroups: arcStmtGroups, arcSeedStmtDefault: arcSeedStmtDefault, acctBilledDue: acctBilledDue };
}
const SHOP = require('./shop');
const STORES = require('./stores');
const routeM = require('./route'), reportsM = require('./reports'), prepayM = require('./prepay'), adminM = require('./admin');
const moneyM = require('../aggregates/money');
const byId = function (a, b) { const x = String(a && a.id), y = String(b && b.id); return x < y ? -1 : (x > y ? 1 : 0); };
/* @ar @account @port — the statement records */
function v1Stmts(list) { return (list || []).map(function (s) { const x = { at: s.at, amt: (s.cents || 0) / 100, end: s.end == null ? null : s.end, label: s.label || '', orderIds: (s.orderIds || []).slice() }; if (s.via) x.via = s.via; if (s.by) x.by = s.by; return x; }); }
