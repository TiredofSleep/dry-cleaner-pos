/* @ar @money @refund — what was on a statement, what was sent, and which payment paid what (src/ar/03-statement-book.js) */
/* @email @account — a date in the format the statement format expects */
function stmtMDY(d){ d=new Date(d); return ('0'+(d.getMonth()+1)).slice(-2)+'/'+('0'+d.getDate()).slice(-2)+'/'+d.getFullYear(); }
/* @render @account — a statement's day as the shop writes it, M-D-YY */
function stmtDay(d){ d=new Date(d); return (d.getMonth()+1)+'-'+d.getDate()+'-'+String(d.getFullYear()).slice(-2); }
/* @money @ar @account — an account's unpaid charges sorted by age */
function acctAging(c, asOf){ var b={current:0,d30:0,d60:0,d90:0,total:0}, now=(asOf!=null?asOf:Date.now());
  arOpenCharges(c, asOf).forEach(function(x){ var days=Math.floor((now-(x.date||now))/86400000); if(days<30)b.current+=x.amt; else if(days<60)b.d30+=x.amt; else if(days<90)b.d60+=x.amt; else b.d90+=x.amt; b.total+=x.amt; });
  ['current','d30','d60','d90','total'].forEach(function(k){ b[k]=Math.round(b[k]*100)/100; }); return b; }
/* @customer @account — ⚠️ A THIRD WAY TO BUILD A CUSTOMER NAME, used in 18 places */
function cName(c){ if(!c) return '';
  var nm=(c.last||'')+((c.last&&c.first)?', ':'')+(c.first||'');
  return nm.trim() ? nm : String(c.business||'').trim(); }
/* @money @ar @account — every ledger entry through a cutoff, netted */
function ledgerBalanceAsOf(c, asOfTs){ if(!c) return 0; var net=0;
  (DB.ledger||[]).forEach(function(e){ if(e.customerId!==c.id) return; if((e.date||0)>asOfTs) return;
    net += (e.type==='charge') ? (e.amount||0) : -(e.amount||0); (e.backs||[]).forEach(function(b){ if((b.at||0)>asOfTs) net-=(b.amt||0); }); });
  return Math.round(net*100)/100; }
var STMT_KEEP=6;
/* @money @ar @account — record a sent statement's amount + open invoices on the customer, and how it went out */
function stmtRecordSent(c,opts,via){ if(!c || (opts&&opts.yearEnd)) return null;
  var P=stmtPeriod(opts||{}); var end=(P.end==null||P.end===Infinity)?null:P.end;
  var amt=(end==null)?Math.round((c.balance||0)*100)/100:ledgerBalanceAsOf(c,end);
  var ids=arOpenOrders(c.id).filter(function(r){ return end==null || arOrderChargedAt(c,r.o)<=end; }).map(function(r){ return r.o.id; });
  var rec={at:Date.now(), amt:amt, end:end, label:P.periodLabel||'', orderIds:ids}; if(via==='email'||via==='print') rec.via=via;
  c.stmts=(c.stmts||[]).concat([rec]).slice(-STMT_KEEP); c._t=hlcNow(); return rec; }
/* @ar @account @render */
function stmtSentWords(s, full, who){ var MN=['January','February','March','April','May','June','July','August','September','October','November','December'];
  var m=/^For ([A-Za-z]+) ([0-9]{4})/.exec(s.label||''), d=new Date(s.end!=null?s.end:s.at), mon=m?m[1]:MN[d.getMonth()], yr=m?m[2]:String(d.getFullYear()), at=new Date(s.at||0);
  var month=(full?mon+' '+yr:mon.slice(0,3))+(s.end==null?(full?' so far':' to date'):''), verb=s.via==='email'?'emailed':s.via==='print'?'printed':'sent';
  var h=at.getHours(), when=(at.getMonth()+1)+'-'+at.getDate()+'-'+String(at.getFullYear()).slice(-2)+(full?(' '+((h%12)||12)+':'+two(at.getMinutes())+' '+(h<12?'AM':'PM')):'');
  var nm=!full||!s.by?'':s.by==='hub'?'the hub (automatic)':String((who&&who(s.by))||'').trim().split(/\s+/)[0];
  return month+' — '+verb+' '+when+(nm?' by '+nm:''); }
/* @ar @account @render */
function stmtSentLine(c){ var l=((c&&c.stmts)||[]).slice().sort(function(a,b){ return (b.at||0)-(a.at||0); }).slice(0,2); return l.length?'📄 '+l.map(function(s){ return stmtSentWords(s,false); }).join(' · '):''; }
/* @ar @account @render */
function stmtSentAll(c, who){ return ((c&&c.stmts)||[]).slice().sort(function(a,b){ return (b.at||0)-(a.at||0); }).map(function(s){ return stmtSentWords(s,true,who); }); }
/* @money @ar — when an order went on the books */
function arOrderChargedAt(c,o){ var t=null; (DB.ledger||[]).forEach(function(e){ if(e.customerId===c.id && e.orderId===o.id && e.type==='charge' && (t==null || (e.date||0)<t)) t=e.date||0; });
  return (t!=null)?t:(o.deliveredAt||o.createdAt||0); }
/* @money @ar @account — every invoice still owed, ONE row per invoice */
function stmtOpenInvoices(c, asOf, recv){ if(!c) return [];
  var fullRf={}; (DB.ledger||[]).forEach(function(e){ if(e.customerId===c.id && e.refund && e.rf && (asOf==null || (e.date||0)<=asOf)) fullRf[e.rf]=Math.round(((fullRf[e.rf]||0)+(e.amount||0))*100)/100; });
  var first={}; (DB.ledger||[]).forEach(function(e){ if(e.customerId===c.id && e.type==='charge' && e.orderId && !e.refund && (asOf==null || (e.date||0)<=asOf)){ var f=first[e.orderId]; if(!f || (e.date||0)<f.date) first[e.orderId]={ date:e.date||0, note:(e.reversalOf || /^reversal of payment /i.test(e.note||''))?'':(e.note||'') }; } });
  var by={}, out=[], byRf={};
  stmtFifo(stmtBook(c, asOf, recv)).forEach(function(x){     if(!x.orderId || x.refund){ if(x.refund && x.rf && byRf[x.rf]){ byRf[x.rf].amt=Math.round((byRf[x.rf].amt+(x.amt||0))*100)/100; return; } var o1={ orderId:'', date:x.date, amt:x.amt, note:x.note||'' }; if(x.refund){ o1.rf=x.rf||''; if(x.rf) byRf[x.rf]=o1; } out.push(o1); return; }
    var r=by[x.orderId]; if(!r){ var f=first[x.orderId]||{}; r=by[x.orderId]={ orderId:x.orderId, date:(f.date!=null?f.date:x.date), amt:0, note:f.note||'' }; out.push(r); }
    r.amt=Math.round((r.amt+(x.amt||0))*100)/100; });
  out.forEach(function(o){ if(o.rf && (fullRf[o.rf]||0)>(o.amt||0)+0.005) o.note=(o.note?o.note+' ':'')+'(of '+money(fullRf[o.rf])+')'; });
  return out.sort(function(a,b){ return (a.date||0)-(b.date||0); });
}
/* @money @ar @account — the book a statement reads its invoices from */
function stmtBook(c, asOf, recv){
  var L=(DB.ledger||[]).filter(function(e){ return e.customerId===c.id && (asOf==null || (e.date||0)<=asOf); }).slice().sort(function(a,b){ return (a.date||0)-(b.date||0); });
  var gone={};
  L.forEach(function(ch,i){ if(ch.type!=='charge' || !stmtIsRev(ch)) return; for(var j=0;j<L.length;j++){ var p=L[j]; if(gone[j] || p.type!=='payment') continue; if(stmtRevMatch(p,ch)){ gone[j]=1; gone[i]=1; return; } } });
  return L.filter(function(e,i){ return !gone[i]; }).map(function(e){
    if(!recv || asOf==null || e.type!=='payment' || !e.backs) return e;
    var later=e.backs.reduce(function(t,b){ return t+((b.at||0)>asOf?Math.round((b.amt||0)*100):0); },0);
    return later>0 ? Object.assign({}, e, { amount:(Math.round((e.amount||0)*100)+later)/100 }) : e; });
}
/* @money @ar — the open charges' reading of a book handed to it, line for line */
function stmtFifo(L){
  var pool=L.filter(function(e){ return (e.type==='payment'||e.type==='credit') && !e.orderId; }).reduce(function(s2,e){ return s2+(e.amount||0); },0);
  var scoped={}; L.forEach(function(e){ if((e.type==='payment'||e.type==='credit') && e.orderId){ scoped[e.orderId]=(scoped[e.orderId]||0)+(e.amount||0); } });
  var chgBy={}; L.forEach(function(e){ if(e.type==='charge'&&e.orderId){ chgBy[e.orderId]=Math.round(((chgBy[e.orderId]||0)+(e.amount||0))*100)/100; } });
  Object.keys(scoped).forEach(function(oid){ var spill=Math.round((scoped[oid]-(chgBy[oid]||0))*100)/100; if(spill>0){ pool=Math.round((pool+spill)*100)/100; scoped[oid]=chgBy[oid]||0; } });
  var out=[]; L.filter(function(e){return e.type==='charge';}).forEach(function(e){ var amt=e.amount||0;
    if(e.orderId && scoped[e.orderId]>0){ var use=Math.min(scoped[e.orderId],amt); scoped[e.orderId]=Math.round((scoped[e.orderId]-use)*100)/100; amt=Math.round((amt-use)*100)/100; }
    if(amt<=0.005) return;
    if(pool>=amt-0.005){ pool=Math.round((pool-amt)*100)/100; return; }
    var rem=Math.round((amt-Math.max(0,pool))*100)/100; pool=0; var row={date:e.date||0, amt:rem, orderId:e.orderId||null, note:e.note||''}; if(e.refund){ row.refund=true; row.rf=e.rf||''; } out.push(row);
  });
  return out; }
/* @money @ar @account — is this payments line the billing day's monthly auto-charge */
function stmtIsAuto(ln){ return /^Monthly auto-charge/i.test((ln && ln.desc)||''); }
/* @money @ar @account — WHAT ONE MONTHLY AUTO-CHARGE PAID FOR, invoice by invoice */
function stmtAutoPaid(c, ln){
  var left=Math.round(((ln && (ln.net!=null?ln.net:ln.amt))||0)*100)/100, out=[], at=(ln && ln.at)||0;
  if(left<=0.005) return out;
  var key=function(x){ return x.rf?'r|'+x.rf:x.orderId?'o|'+x.orderId:'n|'+(x.date||0)+'|'+(x.note||''); },     sum=function(l){ var by={}, keys=[]; l.forEach(function(x){ var k=key(x); if(!(k in by)){ by[k]={x:x, amt:0}; keys.push(k); } by[k].amt=Math.round((by[k].amt+(x.amt||0))*100)/100; }); return {by:by, keys:keys}; };
  var was=sum(stmtOpenInvoices(c, at-1)), now=sum(stmtOpenInvoices(c, at));
  was.keys.forEach(function(k){ if(left<=0.005) return; var w=was.by[k], use=Math.round(Math.min(left, w.amt-((now.by[k] && now.by[k].amt)||0))*100)/100; if(use<=0.005) return;
    left=Math.round((left-use)*100)/100; out.push({orderId:w.x.orderId, date:w.x.date, note:w.x.note||'', amt:use, of:w.amt}); });
  if(left>0.005) out.push({credit:true, orderId:'', amt:left});
  return out;
}
/* @money @ar @account — the auto-charges a statement lists */
function stmtAutoList(c, mi){ var kept=stmtBook(c).filter(function(e){ return e.type==='payment'; });
  return mi.lines.concat(mi.after).filter(stmtIsAuto).filter(function(ln){ return kept.some(function(e){ return (e.date||0)===ln.at && (e.note||'')===ln.desc; }); })
    .map(function(ln){ return { ln:ln, paid:stmtAutoPaid(c, ln) }; }).filter(function(a){ return a.paid.length>0; }); }
/* @money @ar @account — the heading over what one auto-charge paid for */
function stmtAutoHead(ln){ return 'What your monthly auto-charge of '+ln.date+' paid for ('+ln.ref+')'; }
/* @money @ar @account — one invoice an auto-charge paid, in the statement's words */
function stmtAutoWhat(x, dsc){ return x.credit?'Left on your account as credit':dsc(x)+((x.of!=null && x.amt<x.of-0.005)?' (part — '+money(x.of)+' was owed on it)':''); }
/* @money @ar @account — one account's book for a statement period */
function stmtActivity(c, periodStart, periodEnd){
  var L=(DB.ledger||[]).filter(function(e){return e.customerId===c.id;}).slice().sort(function(a,b){return (a.date||0)-(b.date||0);});
  var prevBal=0; L.forEach(function(e){ if((e.date||0)<periodStart){ if(e.type==='charge') prevBal+=(e.amount||0); else prevBal-=(e.amount||0); (e.backs||[]).forEach(function(b){ if((b.at||0)>=periodStart) prevBal-=(b.amt||0); }); } });
  prevBal=Math.round(prevBal*100)/100;
  function inPeriod(e){ var d=e.date||0; return d>=periodStart && d<=(periodEnd==null?Infinity:periodEnd); }
  var pPays=L.filter(function(e){return inPeriod(e)&&(e.type==='payment'||e.type==='credit');});
  var pChgs=L.filter(function(e){return inPeriod(e)&&e.type==='charge';});
  (function(){ var used={}, drop={};
    pChgs.forEach(function(ch,i){ if(!stmtIsRev(ch)) return; for(var j=0;j<pPays.length;j++){ var p=pPays[j]; if(used[j]||p.type!=='payment') continue;
      if(stmtRevMatch(p,ch)){ used[j]=1; drop[i]=1; return; } } });
    pPays=pPays.filter(function(p,j){ return !used[j]; }); pChgs=pChgs.filter(function(ch,i){ return !drop[i]; }); })();
  var kept={}; pPays.forEach(function(p){ if(p.type==='payment' && p.rowId) kept[p.rowId]=1; });
  L.forEach(function(e){ if(e.type!=='payment' || !e.backs || (inPeriod(e) && !kept[e.rowId])) return; e.backs.forEach(function(b){ if(inPeriod({date:b.at})) pPays.push(stmtRefundRow(e, b)); }); });
  pPays.sort(function(a,b){ return ((a.date||0)-(b.date||0)) || ((a.type==='refund'?0:1)-(b.type==='refund'?0:1)); });
  var totPay=Math.round(pPays.reduce(function(s,e){return s+(e.type==='refund'?-(e.amount||0):stmtRecvAmt(e));},0)*100)/100;
  var newChg=Math.round(pChgs.reduce(function(s,e){return s+(e.amount||0);},0)*100)/100;
  return { L:L, prevBal:prevBal, pPays:pPays, pChgs:pChgs, totPay:totPay, newChg:newChg };
}
/* @money @ar @refund */
function stmtRecvAmt(e){ return Math.round(((e.amount||0)+(e.type==='payment'?(e.back||0):0))*100)/100; }
/* @money @ar @refund */
function stmtRefundRow(e, b){ return {customerId:e.customerId, type:'refund', amount:b.amt||0, date:b.at||0, orderId:e.orderId||'', note:'Refunded to you', method:e.method||'', checkNo:e.checkNo||'', payId:e.payId||'', rowId:e.rowId, last4:e.last4||''}; }
var STMT_REFUND_FIX='refunded — ';
/* @money @ar — a reversing charge */
function stmtIsRev(ch){ return !!ch.reversalOf || String(ch.note||'').toLowerCase().indexOf('reversal of payment ')===0; }
/* @money @ar — is this payment row the one this reversal reverses */
function stmtRevMatch(p, ch){ if(ch.refund) return false; if(ch.reversalOf && p.rowId) return p.rowId===ch.reversalOf && Math.abs((p.amount||0)-(ch.amount||0))<0.005;
  return (p.orderId||'')===(ch.orderId||'') && Math.abs((p.amount||0)-(ch.amount||0))<0.005 && (p.date||0)<=(ch.date||0); }
/* @money @render — an amount with its sign in front */
function smoney(n){ n=Math.round((Number(n)||0)*100)/100; return n<0?'-'+money(-n):money(n); }
/* @money @ar @account — the closing date of the customer's last statement before this period */
function stmtLastEnd(c, periodStart){ var end=null; (c.stmts||[]).forEach(function(s){ if(s && s.end!=null && s.end<periodStart && (end==null || s.end>end)) end=s.end; }); return end; }
/* @money @ar — the group a payment was received in, as stmtPayLines makes it */
function stmtRecvKey(p){ var arNote=/^A\/R collected \((Check|Cash|Card)\)/.exec(p.note||''), how=String(p.method||(arNote?arNote[1]:'')).toLowerCase();
  return p.checkNo?'chk|'+p.checkNo+'|'+stmtMDY(p.date):(how==='card' && p.payId)?'pay|'+p.payId:arNote?'ar|'+how+'|'+Math.floor((p.date||0)/60000):'pay|'+(p.payId||p.rowId||''); }
/* @money @ar @account — the money received between two moments, each by its own date */
function stmtReceived(act, from, to, owed){
  var byRow={}, pays=[], revs=[];
  act.L.forEach(function(e){ if(e.type==='payment' && e.rowId) byRow[e.rowId]=e; });
  act.L.forEach(function(e){ var d=e.date||0; if(d<=from || d>to) return; if(e.type==='payment'||(e.type==='credit' && String(e.note||'').indexOf(STMT_REFUND_FIX)!==0)) pays.push(e); else if(e.type==='charge' && stmtIsRev(e) && (!e.refund || (owed && !owed[e.rf]))) revs.push(e); });    
  var used={}; revs=revs.filter(function(ch){ for(var j=0;j<pays.length;j++){ var p=pays[j]; if(used[j]||p.type!=='payment') continue; if(stmtRevMatch(p,ch)){ used[j]=1; return false; } } return true; });
  var gone={}, rf={}, rfl=[]; pays.forEach(function(p,j){ if(used[j] && p.rowId) gone[p.rowId]=1; });
  act.L.forEach(function(e){ if(e.type!=='payment' || !e.backs || gone[e.rowId]) return; e.backs.forEach(function(b){ var d=b.at||0; if(d<=from || d>to) return; var k=(e.payId||e.rowId)+'|'+d, line=rf[k];
    if(!line){ line=rf[k]={date:stmtDay(d), ref:stmtPayLines([e])[0].ref, desc:stmtRefundRow(e, b).note, amt:0, at:d}; rfl.push(line); } line.amt=Math.round((line.amt-(b.amt||0))*100)/100; }); });
  var lines=stmtPayLines(pays.filter(function(p,j){ return !used[j]; }).map(function(p){ return (p.type==='payment' && p.back) ? Object.assign({}, p, {amount:stmtRecvAmt(p), net:p.amount}) : p; })).concat(rfl), back={};
  revs.forEach(function(ch){
    var p=ch.reversalOf?byRow[ch.reversalOf]:null, day=stmtMDY(ch.date), k=(ch.refund && ch.rf)?'rf|'+ch.rf:(p?stmtRecvKey(p):'rev')+'|'+day+'|'+(ch.note||''), line=back[k];
    if(!line){ line=back[k]={date:stmtDay(ch.date), ref:p?stmtPayLines([p])[0].ref:'Reversed', desc:ch.note||'Payment reversed', amt:0, at:ch.date||0}; lines.push(line); }
    line.amt=Math.round((line.amt-(ch.amount||0))*100)/100; });
  return lines.sort(function(a,b){ return (a.at||0)-(b.at||0); });
}
/* @money @ar @account — THE PAYMENTS RECEIVED SINCE THE LAST STATEMENT */
function stmtMoneyIn(c, act, periodStart, periodEnd){
  var last=stmtLastEnd(c, periodStart), from=(last!=null?last:periodStart-1), closed=(periodEnd!=null && periodEnd!==Infinity), now=Date.now(), upto=closed?periodEnd:now, owed={};
  stmtFifo(stmtBook(c, upto, closed)).forEach(function(x){ if(x.refund && x.rf) owed[x.rf]=1; });
  return { lines:stmtReceived(act, from, upto, owed), after:(closed && now>periodEnd)?stmtReceived(act, periodEnd, now, null):[], closeAt:closed?periodEnd:null };
}
/* @money @ar @account — the payments sections' headings and totals, in the owner's words */
function stmtSinceHead(){ return 'Payments received since your last statement'; }
/* @money @ar @account — the heading of what was received after a statement's close */
function stmtAfterHead(mi){ return 'Received after '+stmtDay(mi.closeAt)+' — also on your next statement'; }
/* @money @ar @account — a statement's payments, ONE LINE PER PAYMENT RECEIVED */
function stmtPayLines(pays){
  var out=[], at={};
  pays.forEach(function(e){
    var arNote=/^A\/R collected \((Check|Cash|Card)\)/.exec(e.note||''), how=String(e.method||(arNote?arNote[1]:'')).toLowerCase(), day=stmtMDY(e.date), d=e.date||0, k=null, line=null;
    if(e.type==='payment'){ if(e.checkNo) k='chk|'+e.checkNo+'|'+day; else if(how==='card' && e.payId) k='pay|'+e.payId; else if(!arNote && e.payId) k='pay|'+e.payId; }
    if(k!=null) line=at[k]||null;
    else if(e.type==='payment' && arNote) line=out.filter(function(l){ return l.arHow===how && Math.abs(d-l.last)<=60000; })[0]||null;
    if(!line){
      var plain=!e.note || !!arNote || e.note==='Payment';
      var ref=(e.type!=='payment')?'Credit':how==='check'?('Check'+(e.checkNo?' #'+e.checkNo:'')):how==='card'?('Card'+(e.last4?' ····'+e.last4:'')):how==='cash'?'Cash':'Payment';
      line={date:stmtDay(e.date), ref:ref, desc:(e.type!=='payment')?(e.note||'Credit'):(plain?'Payment received — thank you':e.note), amt:0, at:d};
      if(k!=null) at[k]=line; else if(e.type==='payment' && arNote) line.arHow=how;
      out.push(line);
    }
    line.last=d; line.amt=Math.round((line.amt+(e.amount||0))*100)/100; line.net=Math.round(((line.net||0)+(e.net!=null?e.net:(e.amount||0)))*100)/100;
  });
  out.forEach(function(l){ delete l.arHow; delete l.last; if(Math.abs(l.net-l.amt)<0.005) delete l.net; });
  return out;
}
/* @money @ar @account — WHAT A STATEMENT BILLS */
function stmtBilled(c, periodEnd, monthly){
  var closed=(periodEnd!=null && periodEnd!==Infinity), sum=function(l){ return Math.round(l.reduce(function(t,x){ return t+(x.amt||0); },0)*100)/100; };
  if(closed && !monthly) return { inv:stmtOpenInvoices(c, periodEnd, true), balDue:ledgerBalanceAsOf(c, periodEnd), later:0 };
  var all=stmtOpenInvoices(c), bal=Math.round((c.balance||0)*100)/100;
  if(!closed) return { inv:all, balDue:bal, later:0 };
  var lateBy={}, later=0; arOpenCharges(c).forEach(function(x){ if((x.date||0)<=periodEnd) return; later=Math.round((later+(x.amt||0))*100)/100; if(x.orderId && !x.refund) lateBy[x.orderId]=Math.round(((lateBy[x.orderId]||0)+(x.amt||0))*100)/100; });
  var inv=[]; all.forEach(function(x){ if(!x.orderId){ if((x.date||0)<=periodEnd) inv.push(x); return; }
    var off=Math.min(x.amt||0, lateBy[x.orderId]||0), keep=Math.round(((x.amt||0)-off)*100)/100; if(keep>0.005) inv.push(off>0.005?Object.assign({}, x, { amt:keep }):x); });
  return { inv:inv, balDue:Math.round((bal-later)*100)/100, later:later };
}
/* @money @ar @account — what a monthly or current statement says is owed */
function stmtOwed(c, periodStart, openInv, balDue){
  var open=[], fresh=[]; openInv.forEach(function(x){ (((x.date||0)<periodStart)?open:fresh).push(x); });
  var sum=function(l){ return Math.round(l.reduce(function(t,x){ return t+(x.amt||0); },0)*100)/100; };
  balDue=Math.round(((balDue!=null)?balDue:(c.balance||0))*100)/100; var openTot=sum(open), newTot=sum(fresh), other=Math.round((balDue-openTot-newTot)*100)/100;
  return { open:open, fresh:fresh, openTot:openTot, newTot:newTot, other:(Math.abs(other)<0.005?0:other), balDue:balDue };
}
var STMT_RECORDED_FROM=1790830800000;
/* @money @ar @account */
function stmtNewOnThis(c, e, periodEnd){
  if(!c || !e || !e.orderId) return false; var d=e.date||0; if(d<STMT_RECORDED_FROM) return false;
  var recs=c.stmts||[]; if(recs.length>=STMT_KEEP && !(Math.min.apply(null, recs.map(function(s){ return s.at||0; }))<=d)) return false;
  var thisEnd=(periodEnd==null||periodEnd===Infinity)?null:periodEnd;
  return !recs.some(function(s){ return !(thisEnd!=null && s.end===thisEnd) && (s.orderIds||[]).indexOf(e.orderId)>=0; });
}
/* @money @ar — the aging of a statement's own open invoices, by the day each was billed, as of `at` */
function stmtAging(openInv, at){ var ag={current:0,d30:0,d60:0,d90:0};
  openInv.forEach(function(x){ var days=Math.floor((at-(x.date||at))/86400000); if(days<30)ag.current+=x.amt; else if(days<60)ag.d30+=x.amt; else if(days<90)ag.d60+=x.amt; else ag.d90+=x.amt; });
  ['current','d30','d60','d90'].forEach(function(k){ ag[k]=Math.round(ag[k]*100)/100; }); return ag; }
/* @money @ar @account @render — the printable statement page for one account */
function statementHTML(c, opts){
  opts=opts||{};
  var st=storeById(c.mainStore)||(S().stores||[])[0]||{}; var now=new Date();
  var periodStart=(opts.periodStart!=null)?opts.periodStart:new Date(now.getFullYear(),now.getMonth(),1).getTime();
  var periodEnd=(opts.periodEnd!=null)?opts.periodEnd:Infinity;
  var closingD=(opts.closing!=null)?new Date(opts.closing):now;
  var titleTxt=opts.title||'STATEMENT'; var isClosed=(periodEnd!==Infinity && periodEnd!=null);
  var dueD=new Date(opts.due!=null?opts.due:(opts.closing!=null?opts.closing:now.getTime()));
  var act=stmtActivity(c, periodStart, periodEnd), L=act.L, prevBal=act.prevBal, pPays=act.pPays, pChgs=act.pChgs, totPay=act.totPay, newChg=act.newChg;
  var simple=!(isClosed && !opts.monthly);
  var openAt=(isClosed && !opts.monthly)?periodEnd:undefined, sb=stmtBilled(c, periodEnd, !!opts.monthly), openInv=sb.inv, balDue=sb.balDue, openBy={}; openInv.forEach(function(x){ if(x.orderId) openBy[x.orderId]=x.amt; });
  var agAt=(openAt!=null?openAt:Date.now()), ag=stmtAging(openInv, agAt);
  var asOf=openAt;
