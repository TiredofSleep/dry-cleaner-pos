/* @money @ar @collections — what a customer owes, and why a statement waits (src/ar/02-owed.js) */
/* @money @ar — what this order alone put on the account—the exact figure a reversal may take back, never a penny more */
function orderARnet(o){ if(!o) return 0; var c=cust(o.customerId); if(!c) return 0; c=billCust(c); return Math.round((DB.ledger||[]).filter(function(e){ return e.customerId===c.id && e.orderId===o.id; }).reduce(function(s,e){ return s+((e.type==='charge'?1:-1)*(e.amount||0)); },0)*100)/100; }
/* @money @collections — the chase list that is still open */
function openCollections(){ return (DB.collections||[]).filter(function(x){ return x && x.status==='open'; }); }
/* @money @collections — what a chase record is worth RIGHT NOW, not what it was worth when it was raised—somebody may have collected in between */
function collectionOwedNow(rec){ var c=cust(rec.customerId); var o=rec.orderId?order(rec.orderId):null;
  var owed;
  if(o){ var hasLed=(DB.ledger||[]).some(function(e){ return e.orderId===o.id; });
    owed=hasLed?Math.max(0,orderARnet(o)):((o.paymentStatus==='paid'||o.paymentStatus==='waived'||o.status==='Void')?0:orderOpenBalance(o));
    if(hasLed&&c) owed=Math.min(owed, Math.max(0,Math.round((((billCust(c)||{}).balance)||0)*100)/100)); }
  else owed=Math.max(0,Math.round((((billCust(c)||{}).balance)||0)*100)/100);
  var _hc=collectionHeldCap(rec); if(_hc>0.004) owed=Math.min(owed, Math.max(0, Math.round(((((billCust(c)||{}).balance)||0)-_hc)*100)/100));
  return Math.min(Math.round((rec.amount||0)*100)/100, Math.round(owed*100)/100); }
/* @money @collections @ar — for payers with no account balance, the open chase-list money their people still owe, per payer */
function custExtraMap(){ var m={}; openCollections().forEach(function(x){ if(x.reason==='card-unconfirmed') return;   var oc=cust(x.customerId), p=oc?billCust(oc):null; if(!p) return; if(Math.round((p.balance||0)*100)>0) return; m[p.id]=(m[p.id]||0)+collectionOwedNow(x); }); Object.defineProperty(m,'__held',{value:heldMap()}); return m; }
/* @money @collections @card @ar */
function heldMap(){ var m={}; openCollections().forEach(function(x){ if(x.reason!=='card-unconfirmed') return; var oc=cust(x.customerId), p=oc?billCust(oc):null; if(!p) return; var o=x.orderId?order(x.orderId):null;
  if(o && !(DB.ledger||[]).some(function(e){ return e.orderId===o.id && e.type==='charge'; })) return;
  if(x.cpOrder && cpBooked(x.cpOrder)) return;
  m[p.id]=Math.round(((m[p.id]||0)+collectionOwedNow(x))*100)/100; }); return m; }
/* @money @collections @card @ar */
function heldBilled(c, hm){ if(!c) return 0; var h=(hm||heldMap())[c.id]||0; return Math.round(Math.min(Math.max(0,Math.round((c.balance||0)*100)/100), h)*100)/100; }
/* @money @collections @card @ar */
function collectionHeldCap(rec){ if(!rec || rec.reason==='card-unconfirmed') return 0; if(!openCollections().some(function(x){ return x.reason==='card-unconfirmed'; })) return 0;
  var c=cust(rec.customerId), p=c?billCust(c):null; if(!p) return 0; var o=rec.orderId?order(rec.orderId):null;
  if(o && !(DB.ledger||[]).some(function(e){ return e.orderId===o.id && e.type==='charge'; })) return 0;
  return heldBilled(p); }
/* @money @collections @card @ar */
function collectionOwedAll(recs){ var out={}, room={}, hm=heldMap();
  (recs||[]).filter(function(r){ return !!r; }).sort(function(a,b){ return (a.ts||0)-(b.ts||0); }).forEach(function(r){
    if(r.reason==='card-unconfirmed'){ out[r.id]=0; return; }
    var owed=Math.round((collectionOwedNow(r)||0)*100)/100, c=cust(r.customerId), p=c?billCust(c):null, o=r.orderId?order(r.orderId):null;
    if(p && (!o || (DB.ledger||[]).some(function(e){ return e.orderId===o.id && e.type==='charge'; }))){
      if(!(p.id in room)) room[p.id]=Math.max(0, Math.round(((p.balance||0)-heldBilled(p, hm))*100)/100);
      owed=Math.round(Math.min(owed, room[p.id])*100)/100; room[p.id]=Math.round((room[p.id]-owed)*100)/100; }
    out[r.id]=owed; });
  return out; }
/* @money @collections @card @email */
function stmtRunHeld(c){ var r=S().statementRun; if(!c || !r || !Array.isArray(r.heldIds) || r.heldIds.indexOf(c.id)<0) return false; var n=new Date(); return r.month===(n.getFullYear()+'-'+(n.getMonth()+1)) && !stmtSentThisMonth(c); }
/* @money @collections @card @email */
function stmtHeld(c){ return stmtCardHeld(c) || stmtRunHeld(c); }
/* @money @card @email */
function stmtCardHeld(c){ return heldBilled(c)>0.004 || !!hubCardWords(c); }
/* @money @card @email */
function hubCardWords(c){ var w=''; try{ w=c?String(cardHeldOf(c.id)||''):''; if(c && !w && env.cardHeldOf){ var g=payerGroupsNow()[c.id]||[]; for(var i=0;i<g.length && !w;i++){ w=String(cardHeldOf(g[i])||''); var mc=w?cust(g[i]):null; if(w && mc && mc.id!==c.id) w='for '+cName(mc)+' (billed to this account): '+w; } } }catch(e){ w=''; }     return w.replace(/\s*—?\s*[Nn]othing was sent this time\.?\s*$/,'.').replace(/\.\.$/,'.'); }
/* @money @customer @ar */
var _pg=null, _pgN=-1; function payerGroupsNow(){ var L=DB.customers||[]; if(!_pg || _pgN!==L.length){ _pg=payerGroups(L); _pgN=L.length; } return _pg; }
/* @money @collections @card */
function cardOpenFor(c){ if(!c) return false; if(hubCardWords(c)) return true; return openCollections().some(function(x){ if(x.reason!=='card-unconfirmed') return false; var oc=cust(x.customerId), p=oc?billCust(oc):null; return !!p && p.id===c.id; }); }
/* @money @card @email */
function stmtWhyNow(c, runHeld, hubHeld){ if(runHeld) return 'run'; if(!c) return ''; if(heldBilled(c)>0.004) return 'card'; if(hubHeld || hubCardWords(c)) return 'hub'; return stmtRunHeld(c)?stmtRunWhy(c):''; }
/* @money @card @email */
function stmtRunWhy(c){ var r=S().statementRun; if(!c || !r || !Array.isArray(r.heldIds) || !Array.isArray(r.heldWhy)) return ''; var i=r.heldIds.indexOf(c.id); return i>=0?String(r.heldWhy[i]||''):''; }
/* @money @collections @card @email */
function stmtHeldWords(c){ var hb=heldBilled(c); if(hb>0.004) return '⚠ Statement HELD — '+money(hb)+' of '+cName(c)+'’s balance is a card charge being checked. Settle the ⚠ record on the chase list first.';
  var hw=hubCardWords(c); if(hw) return '⚠ Statement HELD — '+cName(c)+' has a card charge the hub is still checking: '+hw;
  if(!stmtRunHeld(c)) return '';
  var why=stmtRunWhy(c), what={ run:': their card charge could not be finished', card:': part of their balance was a card charge being checked', hub:' while the hub was checking a card payment for them' }[why]||' while a card payment was being checked';
  return '⚠ Statement HELD — the billing day held '+cName(c)+'’s statement'+what+(cardOpenFor(c)?(why==='run'?' (an earlier card charge is being checked, or its answer was lost)':'')+'. Settle it first (its ⚠ record on the chase list, or Admin → Devices → 💳 Card answers being checked).':'. Nothing is open for it now — send it on purpose from its statement (📑 Open statements).'); }
/* @money @collections @ar — what a customer owes right now */
function custOwedNow(c, xm){ if(!c) return 0; var bal=Math.max(0, Math.round((c.balance||0)*100)/100); var extra=(bal<=0.004)?((xm||custExtraMap())[c.id]||0):0; var hb=heldBilled(c, xm&&xm.__held); bal=Math.round((bal-hb)*100)/100; if(hb>0.004) extra=offBalOwed(c); return Math.round((bal+extra)*100)/100; }
/* @money @pickup @ar @customer */
function pnpOwedRows(c, rows, xm){ if(!c) return []; var p=billCust(c); if(p && p.id!==c.id) return [];
  var room=Math.round(custOwedNow(c, xm)*100)/100;
  if(Math.round((c.balance||0)*100)>0 && !(heldBilled(c, xm&&xm.__held)>0.004)) room=Math.round((room+offBalOwed(c))*100)/100;
  if(room<=0.004) return [];
  var list=(rows||[]).filter(function(r){ return r && r.o && r.open>0.004; }).map(function(r,i){ return {r:r,i:i}; }).sort(function(a,b){ return ((a.r.o.deliveredAt||a.r.o.createdAt||0)-(b.r.o.deliveredAt||b.r.o.createdAt||0)) || (a.i-b.i); }).map(function(x){ return x.r; });
  var keep=[]; for(var i=list.length-1; i>=0 && room>0.004; i--){ var a=Math.round(Math.min(list[i].open, room)*100)/100; keep.unshift({o:list[i].o, open:a}); room=Math.round((room-a)*100)/100; }
  return keep; }
/* @money @collections @card @ar */
function offBalOwed(p){ var mine=openCollections().filter(function(x){ if(x.reason==='card-unconfirmed') return false; var oc=cust(x.customerId), q=oc?billCust(oc):null, o=x.orderId?order(x.orderId):null; return !!q && q.id===p.id && !!o && !(DB.ledger||[]).some(function(e){ return e.orderId===o.id && e.type==='charge'; }); }); if(!mine.length) return 0;
  var all=collectionOwedAll(mine); return Math.round(mine.reduce(function(t,x){ return t+(all[x.id]||0); },0)*100)/100; }
/* @money @collections @ar — the two non-overlapping buckets */
function owedLists(scope){ var xm=custExtraMap(); var ar=[], pnp=[], arTot=0, pnpTot=0;
  (DB.customers||[]).forEach(function(c){ if(scope&&scope!=='all'&&String(storeFamily(c.mainStore))!==scope) return;
    var owed=custOwedNow(c,xm);
    if(custOnAccount(c)){ ar.push({c:c,owed:owed}); arTot+=owed; }
    else if(owed>0.004){ pnp.push({c:c,owed:owed}); pnpTot+=owed; } });
  ar.sort(function(a,b){ return b.owed-a.owed; }); pnp.sort(function(a,b){ return b.owed-a.owed; });
  return { ar:ar, pnp:pnp, arTotal:Math.round(arTot*100)/100, pnpTotal:Math.round(pnpTot*100)/100, total:Math.round((arTot+pnpTot)*100)/100 }; }
/* @money @ar @account — the A/R screen's last-sent line */
function statementRunLine(){ var r=S().statementRun; if(!r||!r.at) return '<span class="muted">Statements not sent yet</span>'; return '<span class="muted">Last sent <b>'+new Date(r.at).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+'</b> — '+r.emailed+' emailed · '+r.printed+' printed'+(r.autoCharged?' · 💳 '+r.autoCharged+' auto-charged '+money(r.autoTotal||0):'')+(r.autoDeclined?' · <b style="color:#c0392b">'+r.autoDeclined+' declined</b>':'')+(r.autoUnconfirmed?' · <b style="color:#c0392b">'+r.autoUnconfirmed+' unconfirmed (held)</b>':'')+(r.autoNotCharged?' · <b style="color:#c0392b">'+r.autoNotCharged+' not charged</b>':'')+(r.autoHeld?' · <b style="color:#c0392b">'+r.autoHeld+' held by the hub</b>':'')+(r.held?' · <b style="color:#c0392b">'+r.held+' statement'+(r.held===1?'':'s')+' HELD</b>':'')+(r.by?' · '+esc(r.by):'')+'</span>'; }
/* @money @ar @account @render — the A/R dashboard */
function arDashBody(){
  const scope=state.params.arStore||'all';
  let h='';
  var _ow=owedLists(scope);
  h+='<div class="panel" style="background:#f4f8fd;border:1px solid #cfe0f3"><div style="font-weight:800;font-size:17px">💰 Total owed: '+money(_ow.total)+'</div><div class="muted" style="font-size:13px;margin-top:3px">🧾 A/R accounts '+money(_ow.arTotal)+' + 🛍 PNP — off-account '+money(_ow.pnpTotal)+' <button class="back" style="padding:2px 8px;font-size:12px" onclick="go(\'pnp\')">open PNP ▶</button></div><div class="muted" style="font-size:12px;margin-top:2px">These two add up to the total — no overlap. This screen is the accounts; off-account balances are on 🛍 PNP.</div></div>';
  h+='<div class="panel"><div class="row" style="flex-wrap:wrap;align-items:center"><b>View:</b> <span class="chip '+(scope==='all'?'on':'')+'" onclick="arScope(\'all\')">All stores</span>'+S().stores.map(s=>'<span class="chip '+(scope===String(s.id)?'on':'')+'" onclick="arScope(\''+s.id+'\')">'+esc(s.name.split('–')[0].trim())+'</span>').join('')+'</div>';
  let accts=DB.customers.filter(c=>c.isAccount); if(scope!=='all') accts=accts.filter(c=>String(storeFamily(c.mainStore))===scope);
  const withBal=accts.filter(c=>(c.balance||0)>0.005); const total=withBal.reduce((a,c)=>a+(c.balance||0),0);
  h+='<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><p class="muted" style="margin:6px 0">'+withBal.length+' account(s) owing · total <b>'+money(total)+'</b>'+(accts.length-withBal.length>0?' · '+(accts.length-withBal.length)+' paid up':'')+'</p><span class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" onclick="go(\'statements\')">📑 Account Statements</button><button class="btn green big" onclick="sendAllStatements()">📤 Send statements</button></span></div>';
  h+='<div style="margin:2px 0 4px;font-size:13px">'+statementRunLine()+'</div>';
  h+='<table><tr><th>Customer</th><th>Store</th><th class="right">Balance</th><th class="right">Days</th><th>Actions</th></tr>';
  if(!accts.length) h+='<tr><td colspan=5 class="muted">No account customers in this view.</td></tr>';
  accts.slice().sort((a,b)=>(b.balance||0)-(a.balance||0)).forEach(c=>{ const d=arDaysOverdue(c); const st=storeById(c.mainStore)||{name:'—'};
    h+='<tr><td><span style="cursor:pointer;color:var(--blue);font-weight:700" onclick="customerCard(\''+c.id+'\')">'+esc(c.last+', '+c.first)+'</span><br><span class="muted" style="font-size:12px">'+esc(c.email||'no email')+' · '+fmtPhone(c.phone)+'</span>'+(stmtSentLine(c)?'<br><span class="muted" style="font-size:12px">'+esc(stmtSentLine(c))+'</span>':'')+'</td>'+
      '<td>'+esc(st.name.split('–')[0].trim())+'</td>'+
      '<td class="right"><b>'+money(c.balance||0)+'</b></td>'+
      '<td class="right" style="'+(d>=30?'color:#c0392b;font-weight:700':d>=14?'color:#e08a00':'')+'">'+((c.balance||0)>0?d+'d':'—')+'</td>'+
      '<td style="white-space:nowrap">'+((c.balance||0)>0.005?'<button class="btn green" onclick="go(\'arcollect\',{cid:\''+c.id+'\'})" title="Collect — pickup-style: apply the payment to the orders, through the drawer">💵 Collect ▶</button> '+(payActive().vault?'<button class="btn" onclick="payLinkAsk(\''+c.id+'\')" title="Text or email a link to pay their balance — they type the card into the processor\'s secure page, charged once, never saved">💵 Pay link</button> ':''):'')+'<button class="back" onclick="printStatement(\''+c.id+'\')" title="Print statement">🖨</button> <button class="back" onclick="emailStatement(\''+c.id+'\')" title="Email statement">📧</button> <button class="back" onclick="textCustomer(\''+c.id+'\')" title="Text">📲</button>'+(isOwner()?' <button class="back" onclick="accountCredit(\''+c.id+'\')" title="Courtesy credit / adjustment (owner)">💳</button>':'')+' <button class="back" onclick="editCustomer(\''+c.id+'\')" title="Edit customer">✎</button></td></tr>'; });
  h+='</table><p class="help">Tap a name or ✎ to open the customer; 🖨/📧 statement, 📲 a balance reminder. Statements auto-send on the '+require('./usdates').nth(S().billingDay)+'. Off-account balances are on the 🛍 PNP screen.</p></div>';
  return h;
}
/* @money @ar @account — the picked-up or delivered orders a customer PAYS for that still have money open, each with what is left to pay */
function arOpenOrders(cid){
  var me=cust(cid), pay=me?billCust(me):null; if(pay && pay.id!==cid) return [];
  var merged={}; (DB.customers||[]).forEach(function(x){ if(x && x.mergedInto) merged[x.id]=x.mergedInto; });
  var root=function(id){ for(var n=0; merged[id] && n<10; n++) id=merged[id]; return id; };
  var members={}; (DB.customers||[]).forEach(function(x){ if(x && x.billTo && x.id!==cid && !x.mergedInto && root(x.billTo)===cid) members[x.id]=1; });
  var fifo={}; if(me) arOpenCharges(me).forEach(function(x){ if(x.orderId) fifo[x.orderId]=Math.round(((fifo[x.orderId]||0)+x.amt)*100)/100; });
  var heldO={}; (DB.collections||[]).forEach(function(k){ if(k && k.status==='open' && k.reason==='card-unconfirmed' && k.orderId) heldO[k.orderId]=1; });
  return (DB.orders||[]).filter(function(o){ if(o.customerId!==cid && !members[o.customerId]) return false; if(o.status==='Void') return false; if(!(o.status==='PickedUp'||o.delivered)) return false; if(o.paymentStatus==='paid'||o.paymentStatus==='waived') return false; if(heldO[o.id]) return false; return true; })
  .map(function(o){ var t=computeTotals(o);
    var payOpen=Math.round((t.total-(o.creditApplied||0)-orderPaidTotal(o))*100)/100;
    var hasLedger=(DB.ledger||[]).some(function(e){ return e.orderId===o.id; });
    var cap=hasLedger?Math.max(0,orderARnet(o)):payOpen;
    if(hasLedger) cap=Math.min(cap, fifo[o.id]||0);
    return {o:o, open:Math.round(Math.min(payOpen,cap)*100)/100};
  })
  .filter(function(r){ return r.open>0.005; })
  .sort(function(a,b){ return (a.o.deliveredAt||a.o.createdAt||0)-(b.o.deliveredAt||b.o.createdAt||0); }); }
/* @money @ar — which charges a collection is being applied to */
function arCollectSel(cid){ var rows=arOpenOrders(cid); var c=cust(cid)||{};
  rows.forEach(function(r){ r.chased=(DB.collections||[]).some(function(k){ return !k.resolved && k.orderId===r.o.id; });
    r.offBal=r.chased && !(DB.ledger||[]).some(function(e){ return e.orderId===r.o.id && e.type==='charge'; }); });
  var bal0=Math.max(0,Math.round((c.balance||0)*100)/100), held=heldBilled(c), bal=Math.max(0,Math.round((bal0-held)*100)/100);
  var onBalOpen=Math.round(rows.filter(function(r){return !r.offBal;}).reduce(function(s,r){return s+r.open;},0)*100)/100;
  var otherAll=Math.max(0, Math.round((bal-onBalOpen)*100)/100);
  var covered=Math.max(0, Math.round((onBalOpen-bal0)*100)/100);
  var remaining=bal;
  rows.forEach(function(r){ r.sel=((window.__arcSel||{})[r.o.id]!==false);
    if(r.offBal){ r.take=r.sel?r.open:0; return; }
    r.take=r.sel?Math.round(Math.min(r.open,Math.max(0,remaining))*100)/100:0;
    if(r.sel) remaining=Math.round((remaining-r.take)*100)/100; });
  var incOther=otherAll>0.005 && ((window.__arcSel||{})['__other']!==false);
  var otherTake=incOther?Math.round(Math.min(otherAll,Math.max(0,remaining))*100)/100:0;
  var sel=rows.filter(function(r){ return r.sel && r.take>0.005; });
  var total=Math.round((sel.reduce(function(s,r){return s+r.take;},0)+otherTake)*100)/100;
  return {rows:rows, sel:sel, other:otherTake, otherAll:otherAll, total:total, balance:bal, covered:covered, held:held}; }
/* @money @ar — the checkbox groups at the top of A/R Collect */
function arcStmtGroups(c){ var rows=arOpenOrders(c.id), open={}, onAny={}, seen={}, groups=[];
  rows.forEach(function(r){ open[r.o.id]=r; });
  var first=null, chargedAt=function(o){
    if(!first){ first={}; (DB.ledger||[]).forEach(function(e){ if(e.customerId===c.id && e.orderId && e.type==='charge' && (first[e.orderId]==null || (e.date||0)<first[e.orderId])) first[e.orderId]=e.date||0; }); }
    return (first[o.id]!=null)?first[o.id]:(o.deliveredAt||o.createdAt||0); };
  var last=null, back=null, owedAt=function(o){
    if(!last){ last={}; arOpenCharges(c).forEach(function(x){ if(x.orderId && (last[x.orderId]==null || (x.date||0)>last[x.orderId])) last[x.orderId]=x.date||0; }); }
    return (last[o.id]!=null)?last[o.id]:null; };
  (c.stmts||[]).slice().reverse().forEach(function(s){ var ids=(s.orderIds||[]).filter(function(id){ return open[id]; });
    var thru=(s.end!=null)?s.end:s.at; if(thru!=null) rows.forEach(function(r){ if(r.o.customerId!==c.id && ids.indexOf(r.o.id)<0 && chargedAt(r.o)<=thru) ids.push(r.o.id); });
    var upto=(s.end!=null)?s.end:s.at; if(upto!=null) rows.forEach(function(r){ if(r.o.customerId!==c.id || ids.indexOf(r.o.id)>=0 || chargedAt(r.o)>upto) return;
      var t=owedAt(r.o); if(t==null || t>upto || (s.at!=null && t>s.at)) return; if(!back) back=arReopened(c); if(back[r.o.id]) ids.push(r.o.id); });
    if(!ids.length) return; var sig=ids.slice().sort().join(','); ids.forEach(function(id){ onAny[id]=1; });
    if(seen[sig]) return; seen[sig]=1; groups.push({key:String(s.at), rec:s, ids:ids}); });
  var cur=rows.filter(function(r){ return !onAny[r.o.id]; }).map(function(r){ return r.o.id; });
  return {stmts:groups, current:cur}; }
/* @money @ar — first look at a customer */
function arcSeedStmtDefault(c){ var g=arcStmtGroups(c);
  if(custOnAccount(c)){ g.current.forEach(function(id){ window.__arcSel[id]=false; }); if(!(c.stmts||[]).length || arcOtherAllLater(c)) window.__arcSel.__other=false; return; }
  if(!g.stmts.length || !g.current.length) return;
  g.current.forEach(function(id){ window.__arcSel[id]=false; }); }
/* @money @ar */
function arcOtherAllLater(c){ var end=null, listed={}; (c.stmts||[]).forEach(function(s){ var t=(s.end!=null)?s.end:s.at; if(t!=null && (end==null || t>end)) end=t; (s.orderIds||[]).forEach(function(id){ listed[id]=1; }); }); if(end==null) return false;
  var rows={}; arOpenOrders(c.id).forEach(function(r){ rows[r.o.id]=1; });
  var lump=arOpenCharges(c).filter(function(x){ return !x.orderId || x.refund || !rows[x.orderId]; });
  return lump.length>0 && lump.every(function(x){ return (x.date||0)>end && (x.refund || !x.orderId || !listed[x.orderId]); }); }
/* @money @ar @account — what a statement closing at `end` bills that is still owed */
function acctBilledDue(c, end){ if(!c) return 0;
  var bal=Math.max(0,Math.round((c.balance||0)*100)/100);
  var due=arOpenCharges(c).filter(function(x){ return (x.date||0)<=end; }).reduce(function(s,x){ return s+(x.amt||0); },0);
  return Math.max(0, Math.min(bal, Math.round(due*100)/100)); }
