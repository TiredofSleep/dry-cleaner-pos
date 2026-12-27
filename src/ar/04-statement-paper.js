/* @email @money @print — the statement as an e-mail and on paper (src/ar/04-statement-paper.js) */
  function dsc(e){ if(e.note) return e.note; var o=order(e.orderId); if(o) return o.kind==='washfold'?'Wash & Fold':o.kind==='express'?'Happy Bag':((o.pieceCount||0)>0?((o.pieceCount||0)+'-piece order'):'Cleaning'); return 'Charge'; }
  function ref(e){ var o=order(e.orderId); return o?o.number:''; }
  var rows='', sumHtml='';
  if(simple){
    var mon=stmtMonth(new Date(periodStart)).replace(/ [0-9]{4}$/,''), ow=stmtOwed(c, periodStart, openInv, balDue), mi=stmtMoneyIn(c, act, periodStart, periodEnd), pl=mi.lines;
    if(pl.length){ rows+='<tr><td colspan="4" class="sec">'+esc(stmtSinceHead())+'</td></tr>';
      pl.forEach(function(p){ rows+='<tr><td>'+p.date+'</td><td>'+esc(p.ref)+'</td><td>'+esc(p.desc)+'</td><td class="r">'+smoney(p.amt)+'</td></tr>'; });
      rows+='<tr class="sub"><td colspan="3" class="r">Total payments received since last statement:</td><td class="r">'+smoney(pl.reduce(function(t,p){ return t+p.amt; },0))+'</td></tr>'; }
    if(mi.after.length){ rows+='<tr><td colspan="4" class="sec">'+esc(stmtAfterHead(mi))+'</td></tr>';
      mi.after.forEach(function(p){ rows+='<tr><td>'+p.date+'</td><td>'+esc(p.ref)+'</td><td>'+esc(p.desc)+'</td><td class="r">'+smoney(p.amt)+'</td></tr>'; });
      rows+='<tr class="sub"><td colspan="3" class="r">Total received after '+stmtDay(mi.closeAt)+':</td><td class="r">'+smoney(mi.after.reduce(function(t,p){ return t+p.amt; },0))+'</td></tr>'; }
    stmtAutoList(c, mi).forEach(function(a){ rows+='<tr><td colspan="4" class="sec">'+esc(stmtAutoHead(a.ln))+'</td></tr>';
      a.paid.forEach(function(x){ rows+='<tr><td>'+(x.credit?'':stmtDay(x.date))+'</td><td>'+esc(x.credit?'':ref(x))+'</td><td>'+esc(stmtAutoWhat(x, dsc))+'</td><td class="r">'+money(x.amt)+'</td></tr>'; });
      rows+='<tr class="sub"><td colspan="3" class="r">Total paid by this auto-charge:</td><td class="r">'+money(a.paid.reduce(function(t,x){ return t+x.amt; },0))+'</td></tr>'; });
    rows+='<tr><td colspan="4" class="sec">Open invoices — from before '+esc(mon)+', still unpaid</td></tr>';
    if(ow.open.length) ow.open.forEach(function(e){ var days=Math.floor(((asOf||Date.now())-(e.date||Date.now()))/86400000);
      rows+='<tr><td>'+stmtDay(e.date)+'</td><td>'+esc(ref(e))+'</td><td>'+esc(dsc(e))+' <span style="color:#b00">('+days+' days)</span>'+(stmtNewOnThis(c, e, periodEnd)?' <b>— new on this statement</b>':'')+'</td><td class="r">'+money(e.amt)+'</td></tr>'; });
    else rows+='<tr><td></td><td></td><td class="muted">None</td><td class="r">'+money(0)+'</td></tr>';
    rows+='<tr class="sub"><td colspan="3" class="r">Open invoices total:</td><td class="r">'+money(ow.openTot)+'</td></tr>';
    rows+='<tr><td colspan="4" class="sec">New charges — '+esc(mon)+'</td></tr>';
    if(ow.fresh.length) ow.fresh.forEach(function(e){ rows+='<tr><td>'+stmtDay(e.date)+'</td><td>'+esc(ref(e))+'</td><td>'+esc(dsc(e))+'</td><td class="r">'+money(e.amt)+'</td></tr>'; });
    else rows+='<tr><td></td><td></td><td class="muted">No new charges</td><td class="r">'+money(0)+'</td></tr>';
    rows+='<tr class="sub"><td colspan="3" class="r">New charges total:</td><td class="r">'+money(ow.newTot)+'</td></tr>';
    sumHtml='<table class="summary"><tr><td>Open invoices:</td><td class="r">'+money(ow.openTot)+'</td></tr><tr><td>New charges:</td><td class="r">'+money(ow.newTot)+'</td></tr>'
      +(ow.other?'<tr><td>'+(ow.other<0?'Credit on account:':'Other balance on account:')+'</td><td class="r">'+smoney(ow.other)+'</td></tr>':'')
      +'<tr class="due"><td>BALANCE DUE:</td><td class="r">'+smoney(balDue)+'</td></tr></table>';
  } else {
  var pastDue=openInv.filter(function(e){ return (e.date||0)<periodStart; });
  var pastTot=Math.round(pastDue.reduce(function(t,e){ return t+(e.amt||0); },0)*100)/100;
  if(pastDue.length){
    rows+='<tr><td colspan="4" class="sec">Past due — earlier invoices still unpaid</td></tr>';
    pastDue.forEach(function(e){
      var days=Math.floor(((asOf||Date.now())-(e.date||Date.now()))/86400000);
      rows+='<tr><td>'+stmtDay(e.date)+'</td><td>'+esc(ref(e))+'</td><td>'+esc(dsc(e))+
        ' <span style="color:#b00">('+days+' days)</span></td><td class="r">'+money(e.amt)+'</td></tr>';
    });
    rows+='<tr class="sub"><td colspan="3" class="r">Past due total:</td><td class="r">'+money(pastTot)+'</td></tr>';
  }
  if(pPays.length){ rows+='<tr><td colspan="4" class="sec">Payments</td></tr>'; pPays.forEach(function(e){ rows+='<tr><td>'+stmtDay(e.date)+'</td><td></td><td>'+esc(e.note||'Payment')+'</td><td class="r">'+(e.type==='refund'?money(e.amount):'-'+money(stmtRecvAmt(e)))+'</td></tr>'; }); }
  rows+='<tr><td colspan="4" class="sec">'+esc(cName(c)||'New Charges')+'</td></tr>';
  if(pChgs.length) pChgs.forEach(function(e){ var paidMark=(e.orderId && !openBy[e.orderId])?'* ':''; rows+='<tr><td>'+stmtDay(e.date)+'</td><td>'+esc(paidMark+ref(e))+'</td><td>'+esc(dsc(e))+'</td><td class="r">'+money(e.amount)+'</td></tr>'; });
  else rows+='<tr><td></td><td></td><td class="muted">No new charges this period</td><td class="r">'+money(0)+'</td></tr>';
  rows+='<tr class="sub"><td colspan="3" class="r">Subtotal:</td><td class="r">'+money(newChg)+'</td></tr>';
  sumHtml='<table class="summary"><tr><td>Previous Balance:</td><td class="r">'+money(prevBal)+'</td></tr><tr><td>Total Payments:</td><td class="r">'+money(totPay)+'</td></tr><tr><td>New Charges:</td><td class="r">'+money(newChg)+'</td></tr><tr class="due"><td>BALANCE DUE:</td><td class="r">'+money(balDue)+'</td></tr></table>';
  }
  var bill=(c.isBusiness&&c.business&&String(c.business).trim()&&String(c.business).trim()!==cName(c)?'<b>'+esc(String(c.business).trim())+'</b><br>'+esc(cName(c)):'<b>'+esc(cName(c))+'</b>');     if(c.address) bill+='<br>'+esc(c.address); if(c.attn) bill+='<br>ATTN: '+esc(c.attn); if(c.email) bill+='<br>'+esc(c.email);
  return '<style>.stmt{font-family:"Times New Roman",Georgia,serif;color:#000;max-width:760px;margin:0 auto;font-size:13px}.stmt .title{text-align:center;font-size:24px;font-weight:bold;letter-spacing:1px;margin:0 0 2px}.stmt .per{text-align:center;font-size:12px;color:#333;margin:0 0 12px}.stmt .top{display:flex;justify-content:space-between;gap:24px;margin-bottom:10px}.stmt .lbl{font-weight:bold}.stmt .meta td{padding:0 4px}.stmt .meta td:first-child{text-align:right;color:#333}.stmt .remit{border-top:1px solid #000;border-bottom:1px solid #000;padding:5px 2px;margin:8px 0;font-size:12px}.stmt table.lines{width:100%;border-collapse:collapse;margin-top:6px}.stmt table.lines th{border-bottom:1px solid #000;text-align:left;padding:3px 4px;font-size:12px}.stmt table.lines td{padding:2px 4px}.stmt .r{text-align:right}.stmt .sec{font-weight:bold;padding-top:6px}.stmt .muted{color:#777}.stmt tr.sub td{border-top:1px solid #000;font-weight:bold;padding-top:4px}.stmt .summary{margin:14px 0 6px;margin-left:auto;width:260px;border-collapse:collapse}.stmt .summary td{padding:2px 4px}.stmt .summary tr.due td{border-top:2px solid #000;font-weight:bold;font-size:14px;padding-top:4px}.stmt table.aging{width:100%;border-collapse:collapse;margin-top:10px;font-size:12px}.stmt table.aging th{border-top:1px solid #000;border-bottom:1px solid #000;padding:3px 4px;text-align:center}.stmt table.aging td{text-align:center;padding:3px 4px}.stmt .foot{margin-top:14px;font-size:11px;color:#333;text-align:center}</style>'
    +'<div class="stmt"><div class="title">'+esc(titleTxt)+'</div>'+(opts.periodLabel?'<div class="per">'+esc(opts.periodLabel)+'</div>':'<div style="height:12px"></div>')
    +'<div class="top"><div><span class="lbl">Bill To:</span><br>'+bill+'</div>'
      +'<table class="meta"><tr><td>Page:</td><td>1</td></tr><tr><td>Closing Date:</td><td>'+stmtDay(closingD)+'</td></tr><tr><td>Due Date:</td><td>'+stmtDay(dueD)+'</td></tr><tr><td>Account #:</td><td>'+esc(String(c.spotId||c.accountNo||c.id||''))+'</td></tr></table></div>'
    +'<div class="remit"><span class="lbl">Remit To:</span> '+esc(stmtRemitTo())+'</div>'
    +'<table class="lines"><thead><tr><th>DATE</th><th>REFERENCE</th><th>DESCRIPTION</th><th class="r">AMOUNT</th></tr></thead><tbody>'+rows
      +'</tbody></table>'
    +sumHtml
    +((isClosed && !opts.monthly)?'':'<table class="aging"><tr><th>CURRENT</th><th>30 DAYS</th><th>60 DAYS</th><th>90 DAYS</th><th class="r">BALANCE DUE</th></tr><tr><td>'+money(ag.current)+'</td><td>'+money(ag.d30)+'</td><td>'+money(ag.d60)+'</td><td>'+money(ag.d90)+'</td><td class="r">'+smoney(balDue)+'</td></tr></table>')
    +'<div class="foot">'+(simple?'':'* indicates a paid invoice &nbsp;·&nbsp; ')+'Please remit payment to '+SHOP.NAME+'. Thank you for your business!</div></div>';
}
var STMT_DUE_DAYS=30;
/* @money @ar @account — a statement's due date */
function stmtDueFrom(ts){ var d=new Date(ts||Date.now()); d.setDate(d.getDate()+STMT_DUE_DAYS); return d.getTime(); }
/* @money @ar @account — the last calendar month that has actually FINISHED */
function stmtLastClosedMonth(now){ var d=new Date(now||Date.now()); return new Date(d.getFullYear(), d.getMonth()-1, 1); }
/* @email @account — the month name a statement is headed with */
function stmtMonth(d){ d=d||new Date(); return ['January','February','March','April','May','June','July','August','September','October','November','December'][d.getMonth()]+' '+d.getFullYear(); }
/* @money @ar @account — the statement's period */
function stmtPeriod(opts){
  opts=opts||{}; var now=new Date();
  if(opts.yearEnd){ var y=opts.year||now.getFullYear(); var start=new Date(y,0,1).getTime(); var end=(y>=now.getFullYear())?now.getTime():new Date(y,11,31,23,59,59,999).getTime();
    return {start:start,end:end,closing:end,due:stmtDueFrom(Date.now()),title:'YEAR-END STATEMENT',periodLabel:'January 1 – December 31, '+y,year:y,tag:'YE'+y}; }
  if(opts.monthToDate){
    return {start:new Date(now.getFullYear(),now.getMonth(),1).getTime(), end:Infinity, closing:now.getTime(),
            due:stmtDueFrom(Date.now()), title:'STATEMENT', periodLabel:'For '+stmtMonth(now)+' so far (not closed)', tag:'mtd'}; }
  var ref=(opts.month!=null&&opts.year!=null)?new Date(opts.year,opts.month,1):stmtLastClosedMonth(now);
  var y2=ref.getFullYear(), m2=ref.getMonth();
  var start=new Date(y2,m2,1,0,0,0,0).getTime();
  var end=new Date(y2,m2+1,0,23,59,59,999).getTime();
  return {start:start, end:end, closing:end, due:stmtDueFrom(Date.now()), monthly:true,
          title:'STATEMENT', periodLabel:'For '+stmtMonth(ref), tag:'m'+y2+'-'+(m2+1)};
}
/* @email @account — the orders charged to an account inside a statement's period, oldest first, to attach as invoices */
function stmtInvoiceOrders(c,start,end){ var e2=(end==null||end===Infinity)?Infinity:end; var seen={},orders=[];
  (DB.ledger||[]).forEach(function(e){ if(e.customerId!==c.id||e.type!=='charge'||!e.orderId) return; var d=e.date||0; if(d<start||d>e2) return; if(seen[e.orderId]) return; seen[e.orderId]=1; var o=order(e.orderId); if(o) orders.push(o); });
  orders.sort(function(a,b){ return (a.createdAt||0)-(b.createdAt||0); }); return orders;
}
/* @email @account — the statement page for one account and the period chosen, ready to print or e-mail */
function stmtBodyFor(c,opts){ var P=stmtPeriod(opts||{}); return statementHTML(c,{due:P.due,monthly:!!P.monthly,periodStart:P.start,periodEnd:P.end,closing:P.closing,title:P.title,periodLabel:P.periodLabel}); }
/* @email — send through the hub, which holds the mailbox password */
function hubEmail(payload){
  if(!(typeof SYNC!=='undefined' && SYNC.apiBase)) return Promise.resolve({ok:false,error:'not-connected'});
  return fetch(SYNC.apiBase+'/api/email',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey()},body:JSON.stringify(payload||{})})
    .then(function(r){ return r.json(); }).catch(function(e){ return {ok:false,error:String((e&&e.message)||e)}; });
}
/* @money @email @account — the balance a statement's e-mail names in its words and its subject line */
function stmtDueWords(c, P){ return (P && P.monthly) ? stmtBilled(c, P.end, true).balDue : Math.round(((c && c.balance)||0)*100)/100; }
/* @money @ar @account — what an account owes on its MONTHLY bill */
function stmtBillDue(c){ if(!c) return 0; return stmtBilled(c, stmtPeriod({}).end, true).balDue; }
/* @money @ar @account @render — the e-mail version of an account's statement */
function statementEmailHTML(c, P){
  P=P||stmtPeriod({});
  var st=storeById(c.mainStore)||(S().stores||[])[0]||{}; var ph=st.phone||STORES.phoneIn(S().stores,STORES.plantId);
  var yearEnd=(P.title==='YEAR-END STATEMENT');
  return '<div style="font-family:Arial,Helvetica,sans-serif;color:#222;font-size:14px;max-width:760px;margin:0 auto 4px">'
    +'<p>Hello '+esc(c.first||cName(c))+',</p>'
    +'<p>Here is your '+(yearEnd?('year-end account statement for '+P.year):'account statement')+' from <b>'+SHOP.FULL_NAME+'</b>. Your balance due is <b>'+smoney(stmtDueWords(c, P))+'</b> — the detail is below.</p></div>'
    + statementHTML(c, {periodStart:P.start, periodEnd:P.end, closing:P.closing, title:P.title, periodLabel:P.periodLabel, monthly:!!P.monthly, due:P.due})
    +'<div style="font-family:Arial,Helvetica,sans-serif;color:#555;font-size:12px;max-width:760px;margin:14px auto 0;text-align:center">Questions about your account? Call us at '+esc(ph)+'. Thank you for your business!</div>';
}
/* @email @account — an account's statement as plain data */
function stmtStructured(c,P){
  var st=storeById(c.mainStore)||(S().stores||[])[0]||{};
  var periodStart=P.start, periodEnd=(P.end==null||P.end===Infinity)?Infinity:P.end;
  var act=stmtActivity(c, periodStart, periodEnd), prevBal=act.prevBal, pPays=act.pPays, pChgs=act.pChgs, totPay=act.totPay, newChg=act.newChg;
  var isClosed=(periodEnd!==Infinity), simple=!(isClosed && !P.monthly);
  var sb=stmtBilled(c, periodEnd, !!P.monthly), balDue=sb.balDue;
  function dsc(e){ if(e.note) return e.note; var o=order(e.orderId); if(o) return o.kind==='washfold'?'Wash & Fold':o.kind==='express'?'Happy Bag':((o.pieceCount||0)>0?((o.pieceCount||0)+'-piece order'):'Cleaning'); return 'Charge'; }
  function ref(e){ var o=order(e.orderId); return o?o.number:''; }
  var rows=[], summary=null, ag=null;
  if(simple){
    var openInv=sb.inv, ow=stmtOwed(c, periodStart, openInv, balDue), mi=stmtMoneyIn(c, act, periodStart, periodEnd), pl=mi.lines, mon=stmtMonth(new Date(periodStart)).replace(/ [0-9]{4}$/,'');
    if(pl.length){ rows.push({sec:stmtSinceHead()}); pl.forEach(function(p){ rows.push({date:p.date,ref:p.ref,desc:p.desc,amt:p.amt}); });
      rows.push({sub:'Total payments received since last statement:',amt:Math.round(pl.reduce(function(t,p){ return t+p.amt; },0)*100)/100}); }
    if(mi.after.length){ rows.push({sec:stmtAfterHead(mi)}); mi.after.forEach(function(p){ rows.push({date:p.date,ref:p.ref,desc:p.desc,amt:p.amt}); });
      rows.push({sub:'Total received after '+stmtDay(mi.closeAt)+':',amt:Math.round(mi.after.reduce(function(t,p){ return t+p.amt; },0)*100)/100}); }
    stmtAutoList(c, mi).forEach(function(a){ rows.push({sec:stmtAutoHead(a.ln)});
      a.paid.forEach(function(x){ rows.push({date:x.credit?'':stmtDay(x.date),ref:x.credit?'':ref(x),desc:stmtAutoWhat(x, dsc),amt:x.amt}); });
      rows.push({sub:'Total paid by this auto-charge:',amt:Math.round(a.paid.reduce(function(t,x){ return t+x.amt; },0)*100)/100}); });
    rows.push({sec:'Open invoices — from before '+mon+', still unpaid'});
    if(ow.open.length) ow.open.forEach(function(e){ rows.push({date:stmtDay(e.date),ref:ref(e),desc:dsc(e)+' ('+Math.floor((Date.now()-(e.date||Date.now()))/86400000)+' days)'+(stmtNewOnThis(c, e, periodEnd)?' — new on this statement':''),amt:e.amt}); });
    else rows.push({date:'',ref:'',desc:'None',amt:0});
    rows.push({sub:'Open invoices total:',amt:ow.openTot});
    rows.push({sec:'New charges — '+mon});
    if(ow.fresh.length) ow.fresh.forEach(function(e){ rows.push({date:stmtDay(e.date),ref:ref(e),desc:dsc(e),amt:e.amt}); });
    else rows.push({date:'',ref:'',desc:'No new charges',amt:0});
    rows.push({sub:'New charges total:',amt:ow.newTot});
    summary=[['Open invoices:',ow.openTot],['New charges:',ow.newTot]]; if(ow.other) summary.push([ow.other<0?'Credit on account:':'Other balance on account:',ow.other]);
    ag=stmtAging(openInv, Date.now());
  } else {
  if(pPays.length){ rows.push({sec:'Payments'}); pPays.forEach(function(e){ rows.push({date:stmtDay(e.date),ref:'',desc:e.note||'Payment',amt:e.type==='refund'?(e.amount||0):-stmtRecvAmt(e)}); }); }
  rows.push({sec:cName(c)||'New Charges'});
  if(pChgs.length) pChgs.forEach(function(e){ rows.push({date:stmtDay(e.date),ref:ref(e),desc:dsc(e),amt:(e.amount||0)}); });
  else rows.push({date:'',ref:'',desc:'No new charges this period',amt:0});
  }
  var billTo=(c.isBusiness&&c.business&&String(c.business).trim()&&String(c.business).trim()!==cName(c)?[String(c.business).trim(),cName(c)]:[cName(c)]);     if(c.address) billTo.push(c.address); if(c.attn) billTo.push('ATTN: '+c.attn); if(c.email) billTo.push(c.email);
  if(!simple) ag=isClosed?null:acctAging(c);
  var perTag=stmtFileTag(P);
  return { title:P.title||'STATEMENT', periodLabel:P.periodLabel||'', billTo:billTo, accountNo:String(c.spotId||c.accountNo||c.id||''),
    closing:stmtDay(P.closing||Date.now()), due:(P.due?stmtDay(P.due):''), remit:stmtRemitTo(),
    rows:rows, prevBal:prevBal, totPay:totPay, newChg:newChg, balDue:balDue, summary:summary,
    aging: ag?{current:ag.current,d30:ag.d30,d60:ag.d60,d90:ag.d90}:null,
    fileBase:'Statement - '+cName(c)+' - '+perTag };
}
/* @email */
function stmtFileTag(P){ if(P.year!=null) return String(P.year); return String(P.periodLabel||'').replace(/^For /,'').replace(/ \(not closed\)$/,'').trim(); }
/* @email @print @account */
function stmtInvPaper(o, c){ try{ return receiptText(o, cust(o.customerId)||c, null, false)||''; }catch(e){ return ''; } }
/* @email @print @account — the invoices a statement carries, each as the paper Assembly prints */
function stmtInvPapers(c, P){ var simpleP=!(P.end!=null && P.end!==Infinity && !P.monthly), seenO={};
  var listed=[]; if(simpleP){ var pEnd=(P.end==null||P.end===Infinity)?Infinity:P.end, mi=stmtMoneyIn(c, stmtActivity(c, P.start, pEnd), P.start, pEnd);
    stmtAutoList(c, mi).forEach(function(a){ a.paid.forEach(function(x){ listed.push(x); }); }); listed=listed.concat(stmtBilled(c, pEnd, !!P.monthly).inv); }
  var orders=simpleP?listed.map(function(x){ return x.orderId && !seenO[x.orderId] && (seenO[x.orderId]=1) && order(x.orderId); }).filter(Boolean):stmtInvoiceOrders(c,P.start,P.end);
  return orders.map(function(o){ return {num:String(o.number||o.id), filename:'Invoice-'+String(o.number||o.id).replace(/[^A-Za-z0-9._-]/g,'-'), text:stmtInvPaper(o, c)}; }).filter(function(x){ return !!x.text; }).slice(0, 200); }    
/* @print @account — a line cut into rows of the paper's width, by character */
function stmtInvRows(s, wide){ var cp=Array.from(String(s)), out=[]; if(!cp.length) return ['']; for(var i=0;i<cp.length;i+=wide) out.push(cp.slice(i, i+wide).join('')); return out; }
/* @print @account */
function stmtInvCells(papers){ var COLW=159, COLH=496, LH=1.15, MAXF=9, MINF=7, BIGF=1.3, out=[];
  (papers||[]).forEach(function(x){ var L=String(x.text||'').replace(/\r/g,'').replace(/\n+$/,'').split('\n').filter(function(ln){ return !/[▀-▟]/.test(ln); });
    var rule=L.filter(function(ln){ return /^=+$/.test(ln); })[0]||'', wide=Math.max(8, rule.length||L.reduce(function(w, ln){ return ln.indexOf('*BIG*')===0 ? w : Math.max(w, ln.length); }, 8)), fs=Math.min(MAXF, COLW/(wide*0.6));
    L=[].concat.apply([], L.map(function(ln){ return ln.indexOf('*BIG*')===0 ? [ln] : stmtInvRows(ln, wide); }));
    var units=function(ln){ return ln.indexOf('*BIG*')===0 ? BIGF*Math.max(1, Math.ceil(Array.from(ln.slice(5).trim()).length*BIGF/wide)) : 1; }, all=L.reduce(function(u, ln){ return u+units(ln); }, 0), head='#'+x.num+' continued';
    if(all*fs*LH<=COLH){ out.push({num:x.num, lines:L, fs:fs, wide:wide, cont:false}); return; }
    var fsH=COLH/(all*LH); if(fsH>=MINF){ out.push({num:x.num, lines:L, fs:fsH, wide:wide, cont:false}); return; }
    var cap=Math.floor(COLH/(fs*LH))-stmtInvRows(head, wide).length, run=[], ru=0, cont=false;
    L.forEach(function(ln){ var u=units(ln); if(run.length && ru+u>cap){ out.push({num:x.num, lines:run, fs:fs, wide:wide, cont:cont, head:head}); run=[]; ru=0; cont=true; } run.push(ln); ru+=u; });
    if(run.length) out.push({num:x.num, lines:run, fs:fs, wide:wide, cont:cont, head:head}); });
  return out; }
/* @print @account — one column of the printed invoices */
function stmtInvCellHTML(x){ var fs=Math.round(x.fs*100)/100, w=Math.ceil((x.wide*0.6*fs+0.5)*100)/100, h='<div class="sinv-tk" style="font-size:'+fs+'pt;width:'+w+'pt">';
  if(x.cont) stmtInvRows(x.head||('#'+x.num+' continued'), x.wide).forEach(function(r){ h+='<div class="sinv-cont">'+esc(r)+'</div>'; });
  x.lines.forEach(function(ln){ h+=ln.indexOf('*BIG*')===0 ? '<div class="sinv-big">'+esc(ln.slice(5).trim())+'</div>' : '<div class="sinv-l">'+(esc(ln)||'&nbsp;')+'</div>'; });
  return h+'</div>'; }
/* @print @account */
function stmtInvPrintHTML(c, opts){ opts=opts||{}; var P=stmtPeriod(opts);
  if(opts.yearEnd || (P.end!=null && P.end!==Infinity && !P.monthly)) return '';
  var cells=stmtInvCells(stmtInvPapers(c, P)), per=4; if(!cells.length) return '';
  var pages=Math.ceil(cells.length/per), nm=esc(cName(c)), h='<style>.sinv-pg{break-before:page;page-break-before:always;width:7.3in;height:9.8in;position:relative;overflow:hidden}'
    +'.sinv-rot{position:absolute;left:0;top:0;width:9.8in;height:7.3in;transform-origin:0 0;transform:translateY(9.8in) rotate(-90deg);color:#000;background:#fff}'
    +'.sinv-hd{display:flex;justify-content:space-between;font:bold 9pt Arial,Helvetica,sans-serif;height:14pt;border-bottom:1pt solid #000;margin-bottom:8pt}'
    +'.sinv-row{display:flex;gap:12pt}.sinv-cell{flex:0 0 167.4pt;height:500pt;overflow:hidden;box-sizing:border-box;padding:0 4pt;border-right:1pt dashed #888}.sinv-cell:last-child{border-right:0}'
    +'.sinv-tk{font-family:"Courier New",Courier,monospace;margin:0 auto}.sinv-l{white-space:pre;line-height:1.15}.sinv-big{text-align:center;font-weight:bold;font-size:1.3em;line-height:1.15;word-break:break-all}.sinv-cont{font-style:italic;white-space:pre;line-height:1.15}</style>';
  for(var p=0;p<pages;p++){ h+='<div class="sinv-pg"><div class="sinv-rot"><div class="sinv-hd"><span>'+SHOP.NAME+' · invoices on this statement · '+nm+'</span><span>page '+(p+1)+' of '+pages+'</span></div><div class="sinv-row">';
    cells.slice(p*per, p*per+per).forEach(function(x){ h+='<div class="sinv-cell">'+stmtInvCellHTML(x)+'</div>'; });
    h+='</div></div></div>'; }
  return h; }
