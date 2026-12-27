/* @email @ar @print — sending statements, one or all of them (src/ar/05-statement-send.js) */
/* @email @account — e-mail one account its statement through the hub, with the subject naming the month and the balance */
function sendStatementEmail(c, opts){
  opts=opts||{}; var P=stmtPeriod(opts);
  if(opts.yearEnd && (opts.withInvoices||opts.combine)) opts=Object.assign({}, opts, {withInvoices:false, combine:false});
  if(!('withInvoices' in opts) && !opts.yearEnd && !(P.end!=null && P.end!==Infinity && !P.monthly)) opts=Object.assign({}, opts, {withInvoices:true, combine:true});
  var subj=(P.title==='YEAR-END STATEMENT'?'Your '+SHOP.NAME+' year-end statement — '+P.year:'Your '+SHOP.NAME+' statement — '+stmtMonth(new Date()))+' (balance '+smoney(stmtDueWords(c, P))+')';
  var payload={to:String(c.email||'').split(/[,;\s]+/).filter(function(a){ return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a); }).join(', ')  , custId:c.id  , subject:subj, html:statementEmailHTML(c,P), statement:stmtStructured(c,P), combine:!!opts.combine};
  var invCount=0;
  if(opts.withInvoices){ payload.invoices=stmtInvPapers(c, P).map(function(x){ return {filename:x.filename, text:x.text}; }); invCount=payload.invoices.length;
    if(opts.combine && invCount) payload.statement.fileBase='Statement + Invoices - '+cName(c)+' - '+stmtFileTag(P); else payload.combine=false; }
  return hubEmail(payload).then(function(j){ if(j) j.__inv=invCount; return j; });
}
/* @email @account — send one account its statement */
function emailStatement(cid){ emailStatementModal(cid); }
/* @email @render — one option row on the statement dialog */
function stmtRadio(nm,v,txt,chk){ return '<label style="display:block;padding:6px 2px;cursor:pointer"><input type="radio" name="'+nm+'" value="'+v+'"'+(chk?' checked':'')+'> '+txt+'</label>'; }
/* @email — the dialog to e-mail one account its statement, choosing the period and invoices */
function emailStatementModal(cid){
  var c=cust(cid); if(!c) return;
  if(!c.email){ alert('No email on file for '+cName(c)+'. Add an email on the customer, or print the statement instead.'); return; }
  if(!(typeof SYNC!=='undefined' && SYNC.apiBase)){ toast('⚠ Open the app FROM the hub to email statements'); return; }
  var y=new Date().getFullYear(), mP=stmtPeriod({}), mDue=stmtBilled(c, mP.end, true).balDue, mName=stmtMonth(stmtLastClosedMonth());
  modal('<h2>📧 Email statement</h2><p class="muted" style="margin:0 0 10px">'+esc(cName(c))+' · '+esc(c.email)+' · balance <b>'+money(c.balance||0)+'</b>'+(Math.abs(mDue-Math.round((c.balance||0)*100)/100)>0.004?' · the statement for '+esc(mName)+' <b>'+smoney(mDue)+'</b>':'')+'</p>'
    +'<div style="border:1px solid var(--line,#ccd);border-radius:8px;padding:8px 10px;margin-bottom:10px"><b>Period</b>'
      +stmtRadio('stmtper','cur','<b>'+mName+'</b> <span class="muted">(the monthly bill — the invoices through '+stmtDay(mP.end)+'; anything picked up since goes on next month’s statement; due in '+STMT_DUE_DAYS+' days)</span>',true)
      +stmtRadio('stmtper','mtd','This month so far <span class="muted">(an interim look — the month has not closed)</span>',false)
      +stmtRadio('stmtper','ye','Year-end '+y+' <span class="muted">(all of '+y+' — the statement only, no invoices)</span>',false)
      +stmtRadio('stmtper','yeL','Year-end '+(y-1)+' <span class="muted">(all of '+(y-1)+' — the statement only, no invoices)</span>',false)+'</div>'
    +'<div style="border:1px solid var(--line,#ccd);border-radius:8px;padding:8px 10px"><b>Attachments</b> <span class="muted">(the statement PDF is always attached)</span>'
      +stmtRadio('stmtinv','list','Statement PDF only <span class="muted">— invoices listed as lines on it</span>',false)
      +stmtRadio('stmtinv','files','Statement PDF + each invoice as its own PDF <span class="muted">— download individually</span>',false)
      +stmtRadio('stmtinv','onefile','One combined PDF <span class="muted">— statement + all invoices in a single file</span>',true)    +'</div>'
    +'<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="emailStatementGo(\''+cid+'\')">📧 Send</button></div>');
}
/* @email @account — reads the period and invoice choices off a statement dialog */
function stmtReadOpts(perName,invName){
  var per=(document.querySelector('input[name='+perName+']:checked')||{}).value||'cur';
  var inv=(document.querySelector('input[name='+invName+']:checked')||{}).value||'list';
  var y=new Date().getFullYear();
  return { yearEnd:(per==='ye'||per==='yeL'), monthToDate:(per==='mtd'), year:(per==='yeL'?y-1:y), withInvoices:(inv==='files'||inv==='onefile'), combine:(inv==='onefile') };
}
/* @email — the statement dialog's Send button */
function emailStatementGo(cid){ var opts=stmtReadOpts('stmtper','stmtinv'); closeModal(); doEmailStatement(cid, opts); }
/* @email @account — email one account its statement, with the invoices attached */
function doEmailStatement(cid, opts){
  var c=cust(cid); if(!c||!c.email) return;
  if(heldBilled(c)>0.004){ var _hb=heldBilled(c); logEvent('Statement HELD', cName(c)+' — '+money(_hb)+' of the balance is a card charge with no confirmed answer, so a statement saying they still owe could make them pay twice. Settle the ⚠ record on the chase list, then send it.'); toast(stmtHeldWords(c)); return Promise.resolve({ok:false, held:true, error:'held — a card charge being checked'}); }
  var _hw=hubCardWords(c); if(_hw){ logEvent('Statement HELD', cName(c)+' — '+_hw); toast(stmtHeldWords(c)); return Promise.resolve({ok:false, held:true, error:'held — a card charge being checked'}); }
  if(stmtRunHeld(c) && !confirm(stmtHeldWords(c).replace(/^⚠ /,'')+'\n\nSend this statement anyway?')){ logEvent('Statement HELD', cName(c)+' — the billing day held it (its card charge could not be finished); not sent'); toast(stmtHeldWords(c)); return Promise.resolve({ok:false, held:true, error:'held — the billing day held it'}); }
  toast('📧 Emailing '+(!(opts&&opts.yearEnd)&&(!opts||!('withInvoices' in opts)||opts.withInvoices)?'statement + invoices':'statement')+' to '+c.email+'…');
  return sendStatementEmail(c, opts).then(function(j){
    if(j&&j.ok){ var _rec=stmtRecordSent(c,opts,'email'); c.lastStatementSent=Date.now(); c._t=hlcNow(); saveDB(); var inv=j.__inv||0;     logEvent('Statement emailed',(opts&&opts.yearEnd?'year-end ':'')+cName(c)+' '+money(_rec?_rec.amt:(c.balance||0))+(inv?(' +'+inv+' inv'):'')+' → '+c.email); saveDB(true); toast('✅ Emailed to '+c.email+(inv?(' · '+inv+' invoice'+(inv===1?'':'s')):'')); }
    else if(j&&j.error==='not-connected'){ toast('⚠ Open the app FROM the hub to email statements'); }
    else if(j&&j.held){ logEvent('Statement HELD', cName(c)+' — '+String(j.error||'a card charge for them is being checked')); toast('⚠ Statement HELD — '+String(j.error||'a card charge for them is being checked')); }
    else { var em=(j&&j.error)||'failed'; logEvent('Statement email failed', cName(c)+' — '+em); toast('⚠ Email failed: '+em); if(/not set up/i.test(em)) alert('The hub has no mailbox password, so it cannot send e-mail.\n\nThe owner puts it in: Admin → Devices → 📖 Owner\'s guide, "Change a password the server uses". Until then, print it.'); }
    return j;
  });
}
/* @account @ar @email — the accounts that owe money and have not been sent a statement yet this calendar month */
function statementsDueList(){
  var now=new Date();
  return (DB.customers||[]).filter(function(c){
    if(!c.isAccount) return false;
    if((c.balance||0)<=0.005) return false;
    if(c.lastStatementSent){ var d=new Date(c.lastStatementSent); if(d.getFullYear()===now.getFullYear() && d.getMonth()===now.getMonth()) return false; }
    return stmtBillDue(c)>0.005;
  });
}
/* @email @account — does this account get its statement by EMAIL? A valid address AND not marked 📮 mail-only */
function stmtEmailable(c){ return !!c && !c.stmtMail && String(c.email||'').split(/[,;\s]+/).some(function(a){ return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a); }); }
/* @account @ar @print — of those, the ones that must be PRINTED and posted */
function statementsPrintList(){ return statementsDueList().filter(function(c){ return !stmtEmailable(c) && !stmtHeld(c); }); }
/* @account @ar @email — has this account already been sent a statement this calendar month */
function stmtSentThisMonth(c){
  if(!c || !c.lastStatementSent) return false;
  var d=new Date(c.lastStatementSent), n=new Date();
  return d.getFullYear()===n.getFullYear() && d.getMonth()===n.getMonth();
}
/* @email @account — who still needs a statement this month, and is the job therefore finished? */
function statementsNeeded(){
  return (DB.customers||[]).filter(function(c){
    return c.isAccount && (c.balance||0)>0.005 && !stmtSentThisMonth(c) && stmtBillDue(c)>0.005;
  });
}
/* @email @account — has the monthly statement run gone out this month */
function statementsRunThisMonth(){
  var need=statementsNeeded();
  var sent=(DB.customers||[]).filter(function(c){ return c.isAccount && stmtSentThisMonth(c); }).length;
  if(!need.length) return { ran:true, how:(sent?sent+' account'+(sent===1?'':'s')+' have this month\'s statement, and nobody with a balance is still waiting':'no account has a balance to bill'), n:sent, remaining:0 };
  return { ran:false, n:sent, remaining:need.length,
           how:need.length+' account'+(need.length===1?'':'s')+' still waiting'+(sent?' ('+sent+' already done)':'') };
}
/* @email @account — email every account with a balance and an address their statement, with a period to choose */
function emailAllStatements(){
  var _ran=statementsRunThisMonth();
  if(_ran.ran){
    alert('Nothing to send — '+_ran.how+'.\n\n'+
          'Nobody with a balance is still waiting on this month\'s statement. To send ONE customer another '+
          'copy, open that customer and use the statement button on their card.');
    return;
  }
  if(!(typeof SYNC!=='undefined' && SYNC.apiBase)){ toast('⚠ Open the app FROM the hub to email statements'); return; }
  var tg=emailAllTargets(false), accts=tg.send, done=tg.already;
  var noEmail=DB.customers.filter(function(c){ return c.isAccount && !stmtEmailable(c) && Math.round((c.balance||0)*100)!==0 && Math.round(stmtBillDue(c)*100)!==0; }).length;
  if(!accts.length){ alert((done.length?('Everyone with an email already has this month\'s statement ('+done.map(cName).join(', ')+').'):'No account customers with both an email address and a balance to send.')+(noEmail?('\n\n'+noEmail+' account(s) have a balance but no email on file — add an email, or print those.'):'')+(done.length?'\n\nTo send ONE customer another copy, open that customer and use the statement button on their card. A year-end statement goes from that card too.':'')); return; }
  var y=new Date().getFullYear();
  modal('<h2>📧 Email all statements</h2><p class="muted" style="margin:0 0 10px">'+accts.length+' account'+(accts.length===1?'':'s')+' with a balance + email still need this month\'s statement'+(noEmail?(' · '+noEmail+' more owe but have no email'):'')+'</p>'
    +(done.length?'<p style="margin:0 0 10px"><b>Skipped — already sent this month:</b> '+done.map(function(c){ return esc(cName(c)); }).join(', ')+'</p>':'')
    +'<div style="border:1px solid var(--line,#ccd);border-radius:8px;padding:8px 10px;margin-bottom:10px"><b>Period</b>'
      +stmtRadio('allper','cur','This month',true)+stmtRadio('allper','ye','Year-end '+y+' <span class="muted">(statement only)</span>',false)+stmtRadio('allper','yeL','Year-end '+(y-1)+' <span class="muted">(statement only)</span>',false)+'</div>'
    +'<div style="border:1px solid var(--line,#ccd);border-radius:8px;padding:8px 10px"><b>Attachments</b> <span class="muted">(statement PDF always attached)</span>'
      +stmtRadio('allinv','list','Statement PDF only',false)
      +stmtRadio('allinv','files','Statement PDF + each invoice as its own PDF',false)
      +stmtRadio('allinv','onefile','One combined PDF per customer',true)    +'</div>'
    +'<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="emailAllGo()">📧 Send '+accts.length+'</button></div>');
}
/* @email — the send-all dialog's Send button */
function emailAllGo(){ var opts=stmtReadOpts('allper','allinv'); closeModal(); emailAllRun(opts); }
/* @email @account — who "Email all statements" sends to */
function emailAllTargets(yearEnd){
  var all0=DB.customers.filter(function(c){ return c.isAccount && stmtEmailable(c) && Math.round((c.balance||0)*100)!==0 && (yearEnd || Math.round(stmtBillDue(c)*100)!==0); });
  var held=all0.filter(stmtHeld), all=all0.filter(function(c){ return !stmtHeld(c); });
  if(yearEnd) return { send:all, already:[], held:held };
  return { send:all.filter(function(c){ return !stmtSentThisMonth(c); }), already:all.filter(stmtSentThisMonth), held:held };
}
/* @email — e-mails every account that has a balance and an address */
function emailAllRun(opts){
  var _et=emailAllTargets(!!(opts&&opts.yearEnd)), accts=_et.send, _held=(_et.held||[]).length;
  (_et.held||[]).forEach(function(hc){ logEvent('Statement HELD', stmtHeldWords(hc).replace(/^⚠ Statement HELD — /,'')); });
  if(!accts.length){ toast(_held?'⚠ Nothing sent — '+_held+' statement'+(_held===1?' is':'s are')+' HELD (a card charge being checked)':'✅ Everyone with an email already has this month\'s statement — nothing sent'); return; }
  toast('📧 Sending '+accts.length+' statement'+(accts.length===1?'':'s')+(!opts.yearEnd&&opts.withInvoices?' + invoices':'')+'…');
  var i=0, ok=0, fail=0, failNames=[], held2=0, invN=0;
  (function next(){
    if(i>=accts.length){
      if(ok) saveDB(true);
      logEvent('Statements emailed',(opts.yearEnd?'year-end ':'')+ok+' sent'+(held2?(', '+held2+' HELD (a card charge being checked)'):'')+(fail?(', '+fail+' failed'):'')+(invN?(' (+'+invN+' invoice'+(invN===1?'':'s')+')'):''));
      toast('✅ '+ok+' statement'+(ok===1?'':'s')+' emailed'+(held2?(' · ⚠ '+held2+' HELD'):'')+(fail?(' · ⚠ '+fail+' failed'):''));
      if(fail) alert('Emailed '+ok+', failed '+fail+':\n\n'+failNames.join('\n')+(failNames.some(function(n){return /not set up/i.test(n);})?'\n\nSet up email: Admin → Integrations → 📧 Email.':''));
      return;
    }
    var c=accts[i++];
    sendStatementEmail(c, opts).then(function(j){ if(j&&j.ok){ ok++; invN+=(j.__inv||0); stmtRecordSent(c,opts,'email'); c.lastStatementSent=Date.now(); c._t=hlcNow(); saveDB(); } else if(j&&j.held){ held2++; logEvent('Statement HELD', cName(c)+' — '+String(j.error||'a card charge for them is being checked')); } else { fail++; failNames.push(cName(c)+' — '+((j&&j.error)||'failed')); } setTimeout(next, 1100); });
  })();
}

/* @email @account — the monthly run */
function sendAllStatements(){
  var accts=DB.customers.filter(function(c){ return c.isAccount && (c.balance||0)>0.005 && stmtBillDue(c)>0.005; });
  var chargeTargets=DB.customers.filter(function(c){ return billsMonthly(c) && hasCardOnFile(c) && (c.balance||0)>0.005 && stmtBillDue(c)>0.005; });
  if(!accts.length && !chargeTargets.length){ alert('No account balances to bill yet.\n\nCharges post automatically as you deliver route orders (card on file) or ring up "on account" — then come back and Send.'); return; }
  var monthlyList=DB.customers.filter(function(c){ return billsMonthly(c) && (c.balance||0)>0.005 && stmtBillDue(c)>0.005; });
  var okEmail=stmtEmailable;
  if(!confirm('Run monthly billing now?'+(chargeTargets.length?('\n\n💳 AUTO-CHARGE '+chargeTargets.length+' monthly customer'+(chargeTargets.length===1?'':'s')+'’ card on file — '+money(chargeTargets.reduce(function(s,c){return s+stmtBillDue(c);},0))+' (a decline goes to Needs Collection).'):'')+'\n\n📧 + 🖨 statements to '+accts.length+' account'+(accts.length===1?'':'s')+' owing '+money(accts.reduce(function(s,c){return s+stmtBillDue(c);},0))+'.\n\n⚠ Run from the '+STORES.name(STORES.routeCounter)+' station so any prints land on the full-page printer.')) return;
  var _chargeStep = monthlyAutoChargeRun();
  var _notHere = !_chargeStep;
  Promise.resolve(_chargeStep || {charged:0,total:0,declined:0,blocked:0}).then(function(sum){
    sum = sum || {charged:0,total:0,declined:0,blocked:0};
    var recips={}; DB.customers.forEach(function(c){ if(c.isAccount && !billsMonthly(c) && (c.balance||0)>0.005 && stmtBillDue(c)>0.005) recips[c.id]=c; }); monthlyList.forEach(function(c){ recips[c.id]=c; });
    Object.keys(recips).forEach(function(k){ if(stmtSentThisMonth(recips[k])) delete recips[k]; });
    var list=Object.keys(recips).map(function(k){ return recips[k]; });
    if(!list.length){ toast('✅ Every account with a balance already has a statement this month'); return; }
    var _hs={}, _hc={}; (sum.held||[]).forEach(function(id){ _hs[id]=1; }); (sum.heldCardIds||[]).forEach(function(id){ _hc[id]=1; }); var isHeld=function(c){ return !!_hs[c.id] || stmtHeld(c); }, heldL=list.filter(isHeld);
    var byEmail=list.filter(function(c){ return okEmail(c) && !isHeld(c); }), toPrint=list.filter(function(c){ return !okEmail(c) && !isHeld(c); });
    if(byEmail.length && !(typeof SYNC!=='undefined' && SYNC.apiBase)){ toast('⚠ Not opened from the hub — can only PRINT right now; open from the hub to also email.'); }
    else byEmail.forEach(function(c){ try{ doEmailStatement(c.id, {}); }catch(e){} });
    var i=0; (function printNext(){ if(i>=toPrint.length) return; var c=toPrint[i]; try{ printStatementPage(c.id); c.lastStatementSent=Date.now(); c._t=hlcNow(); saveDB(); }catch(e){} i++; setTimeout(printNext, 1800); })();    
    S().statementRun={at:Date.now(), month:(new Date().getFullYear()+'-'+(new Date().getMonth()+1)), emailed:byEmail.length, printed:toPrint.length, autoCharged:sum.charged, autoTotal:sum.total, autoDeclined:sum.declined, autoUnconfirmed:sum.unconfirmed||0, autoNotCharged:sum.notCharged||0, autoHeld:sum.heldCard||0, held:heldL.length, heldIds:heldL.map(function(c){ return String(c.id); }).slice(0,60), heldWhy:heldL.map(function(c){ return stmtWhyNow(c, !!_hs[c.id] && !_hc[c.id], !!_hc[c.id]); }).slice(0,60), by:(empName()||'')};         S()._t=hlcNow();
    var _not=(sum.unconfirmed?' · '+sum.unconfirmed+' UNCONFIRMED (held)':'')+(sum.notCharged?' · '+sum.notCharged+' NOT CHARGED':'')+(sum.heldCard?' · '+sum.heldCard+' HELD':'')+(heldL.length?' · '+heldL.length+' statement'+(heldL.length===1?'':'s')+' HELD ('+heldL.map(cName).join(', ')+')':'');
    logEvent('Statements sent', byEmail.length+' emailed · '+toPrint.length+' printed'+(sum.charged?' · 💳 auto-charged '+sum.charged+' '+money(sum.total):'')+(sum.declined?' · '+sum.declined+' declined':'')+_not+(_notHere?' · ⚠ cards NOT charged from this station (it is not the one the hub appointed for automatic work)':''));
    saveDB(); toast('📤 '+byEmail.length+' emailed · '+toPrint.length+' printing'+(sum.charged?' · 💳 '+sum.charged+' charged '+money(sum.total):'')+(sum.declined?' · '+sum.declined+' declined':'')+_not);
    if(_notHere){ var _owe=DB.customers.filter(function(c){ return billsMonthly(c) && hasCardOnFile(c) && (c.balance||0)>0.005; }).length;
      if(_owe) setTimeout(function(){ alert('Statements went out, but NO CARDS WERE CHARGED from this station.\n\n'+_owe+' monthly customer'+(_owe===1?'':'s')+' still need charging. The hub appoints one station for automatic money work so several tills cannot charge the same card at once — this is not that station.\n\nIt will happen automatically, or run this again from the appointed station.'); }, 900); }
    setTimeout(function(){ go('ardash'); }, 600);
  });
}
/* @email @account — the accounts owing money with no usable e-mail address, or marked 📮 mail-only, whose statements must be mailed */
function noEmailOwing(){ return DB.customers.filter(function(c){ return c.isAccount && (c.balance||0)>0.005 && !stmtEmailable(c) && !stmtHeld(c) && stmtBillDue(c)>0.005; }); }    
