/* @money @ar @order — accounts: who is on one, how old a debt is, and an order's totals (src/ar/01-basics.js) */
'use strict';
function kit(env) {
  var Date = env.Date || globalThis.Date, DB = env.DB, S = env.S, state = env.state || { params: {} }, isOwner = env.isOwner || function () { return false; }, window = env.window || {}, SYNC = env.SYNC || { apiBase: '' }, hubKey = function () { return ''; }, fetch = env.fetch, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, toast = env.toast || function () {}, alert = env.alert || function () {}, confirm = env.confirm || function () { return false; }, document = env.document || { querySelector: function () { return null; } }, hlcNow = function () { return 0; }, payActive = env.payActive || function () { return { id: 'manual', vault: false, present: false }; }, saveDB = env.saveDB || function () {}, logEvent = env.logEvent || function () {}, empName = env.empName || function () { return ''; }, receiptText = env.receiptText || function () { return ''; }, go = env.go || function () {}, monthlyAutoChargeRun = env.monthlyAutoChargeRun || function () { return null; }, hasCardOnFile = env.hasCardOnFile || function () { return false; }, can = env.can || function () { return false; }, denyMsg = env.denyMsg || function () {}, printStatementPage = env.printStatementPage || function () {}, smsGreetName = env.smsGreetName || function (c) { return (c && c.first) || 'there'; }, ownerGate = env.ownerGate || function () { return false; }, requireDrawer = env.requireDrawer || function () { return false; }, drawerCheckedIn = env.drawerCheckedIn || function () { return false; }, recordAccountPayment = env.recordAccountPayment, val = env.val || function () { return ''; }, creditFree = env.creditFree || function () { return 0; }, cpBooked = env.cpBooked || function () { return false; }  , cardHeldOf = env.cardHeldOf || function () { return ''; }  , consumeCredit = env.consumeCredit || function () {}, custName = env.custName || function (c) { return ((c && c.first) || '') + ' ' + ((c && c.last) || ''); }, backBar = env.backBar || function (t) { return '<h2>' + t + '</h2>'; };
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @ar @print @email */
function stmtRemitTo(){ var ss=(S().stores||[]).slice().sort(function(x,y){ return Number(x.id)-Number(y.id); }), s=(S().plantStore!=null&&storeById(S().plantStore))||ss[0]||{}; return [SHOP.NAME, String(s.addr||'').trim(), s.zip?(s.name||'')+', '+SHOP.STATE+' '+s.zip:''].filter(Boolean).join(' · '); }
/* @store */
function storeFamily(sid){ var s=storeById(Number(sid)); if(s && STORES.isRoute(s.id,s.name)) return (s.parentStore!=null?Number(s.parentStore):STORES.routeCounter); return Number(sid); }
/* @route @customer — is this a route customer */
function custIsRoute(c){ return !!(c && c.route && String(c.route).trim()); }
/* @customer — look a customer up by id—the single resolver every screen shares */
function cust(id){
  var c=DB.customers.find(x=>x.id==id);
  if(c && c.mergedInto && c.mergedInto!==id){ var k=DB.customers.find(x=>x.id==c.mergedInto); if(k) return k; }
  return c;
}
/* @order — look an order up by id, resolving the in-memory draft too so an unsaved ticket is still editable */
function order(id){ var d=window.__draftOrder; if(d && d.id==id) return d; return DB.orders.find(o=>o.id==id); }
/* @money @ar @account — who PAYS for this customer */
function billCust(c){ if(!c) return c; if(c.billTo){ var p=cust(c.billTo); if(p && p.id!==c.id) return p; } return c; }
/* @money @account — treat this customer as an account */
function custOnAccount(c){ if(!c) return false; return !!(c.isAccount || (c.billTo && (billCust(c)||{}).isAccount)); }
/* @money @account — is this customer on the monthly cycle—one switch, with the legacy field mirrored so every reader agrees */
function billsMonthly(c){ return !!(c && (custOnAccount(c) || c.billMonthly)); }
/* @money @ar @account — how many days past due an account may run before it is put on hold */
function acctHoldDays(){ var v=S().acctHoldDays; return (v==null||v==='')?0:Math.max(0,Number(v)||0); }
/* @money @ar — the charges on an account that are still unpaid, oldest first—payments cover the oldest first */
function arOpenCharges(c, asOf){ if(!c) return []; return stmtFifo(arOpenBook(c, asOf)); }
/* @money @ar */
function arOpenBook(c, asOf){ var L=stmtBook(c, asOf), at=Object.create(null), less=Object.create(null), gone=Object.create(null);
  L.forEach(function(e,i){ if(e.type==='payment' && e.rowId && !(e.rowId in at)) at[e.rowId]=i; });
  L.forEach(function(ch,i){ if(ch.type!=='charge' || !ch.reversalOf || ch.refund || !(ch.reversalOf in at)) return; var j=at[ch.reversalOf], back=Math.round((ch.amount||0)*100);
    if(back<=0 || Math.round((L[j].amount||0)*100)-(less[j]||0)<back) return; less[j]=(less[j]||0)+back; gone[i]=1; });
  return L.map(function(e,i){ return less[i] ? Object.assign({}, e, { amount:(Math.round((e.amount||0)*100)-less[i])/100 }) : e; }).filter(function(e,i){ return !gone[i]; }); }
/* @money @ar */
function arReopened(c){ var out={}; if(!c) return out;
  var raw=(DB.ledger||[]).filter(function(e){ return e.customerId===c.id; }).slice().sort(function(a,b){ return (a.date||0)-(b.date||0); });
  var ob=arOpenBook(c), kept=ob.filter(function(e){ return e.type==='charge'; }), k=0;
  var whole=raw.filter(function(e){ if(e.type!=='charge') return true; if(kept[k]===e){ k++; return true; } return false; });
  var owed=function(L){ var m={}; stmtFifo(L).forEach(function(x){ if(x.orderId) m[x.orderId]=Math.round(((m[x.orderId]||0)+x.amt)*100)/100; }); return m; };
  var now=owed(ob), nb=owed(whole), was=null;
  Object.keys(now).forEach(function(id){ if(now[id]>0.005 && !(nb[id]>0.005)){ if(!was) was=owed(raw); out[id]=(was[id]>0.005)?'row':'lump'; } });
  return out; }
/* @money @ar — how old the oldest unpaid charge is—the number a credit hold is judged on */
function acctOldestUnpaidDays(c){ if(!c||!c.isAccount) return 0; if(Math.round((c.balance||0)*100)/100<=0) return 0;
  var oc=arOpenCharges(c); return oc.length?Math.floor((Date.now()-(oc[0].date||Date.now()))/86400000):0; }
/* @money @ar — an account far enough past due to stop delivering */
function acctOnHold(c){ var d=acctHoldDays(); if(!d) return false;
  return !!(c&&c.isAccount&&(c.balance||0)>0&&acctOldestUnpaidDays(c)>=d); }
/* @money @ar @account — how many days the OLDEST still-unpaid charge on an account has been open */
function arDaysOverdue(c){ if(!(c.balance>0)) return 0; var oc=arOpenCharges(c); if(!oc.length) return 0; return Math.floor((Date.now()-(oc[0].date||Date.now()))/86400000); }
/* @price — a piece’s price INCLUDING its own upcharges */
function lineTotal(line){
  let t=Number(line.price)||0;
  (line.upcharges||[]).forEach(u=>{ t+=Number(u.amt)||0; });
  return t;
}
/* @money @order — what the pieces come to, before tax and before anything charged to the order as a whole */
function orderSubtotal(o){
  let t=0; (o.lines||[]).forEach(l=>t+=lineTotal(l));
  return t;
}
/* @money @order — charges on the ORDER rather than on a piece */
function orderUpchargeTotal(o,sub){
  let t=0; (o.orderUpcharges||[]).forEach(u=>{
    if(u.basis==='percent') t+=sub*(Number(u.amt)/100); else t+=Number(u.amt)||0;
  });
  return t;
}
/* @order — the part of an order that is taxed */
function orderTaxable(o){ return orderSubtotal(o); }
/* @order — the taxable part of the order-wide upcharges */
function orderUpchargeTaxable(o,sub){ let t=0; (o.orderUpcharges||[]).forEach(u=>{ if(u.basis==='percent') t+=sub*(Number(u.amt)/100); else t+=Number(u.amt)||0; }); return t; }
/* @money @order @price — what an order is worth */
function computeTotals(o){
  if(o&&o.comp){ const _st=storeById(o.storeId); return {sub:0,tax:0,total:0,rate:_st?_st.tax:0}; }
  if(o&&o.cents&&Array.isArray(o.cents.adj)&&o.cents.adj.length===(o.orderUpcharges||[]).length){ const _sc=storeById(o.storeId); return {sub:o.cents.sub/100, tax:o.cents.tax/100, total:o.cents.total/100, rate:_sc?_sc.tax:0}; }
  const sub=orderSubtotal(o);
  const up=orderUpchargeTotal(o,sub);
  const st=storeById(o.storeId);
  const taxable=orderTaxable(o)+orderUpchargeTaxable(o,sub);
  const tax=taxable*(st?st.tax:0);
  return {sub:sub+up, tax, total:sub+up+tax, rate:st?st.tax:0};
}
/* @order @money — what has actually been PAID on this order */
function orderPaidTotal(o){ var _v=payVoidedIds(); return (DB.payments||[]).filter(function(p){ return p.orderId===o.id && p.amount>0 && p.method!=='Card fee' && /card|cash|check/i.test(p.method) && !_v[p.id]; }).reduce(function(s,p){ return s+p.amount; },0); }
/* @money @refund — the payments that were VOIDED */
function payVoidedIds(){ var P=DB.payments||[]; var k=P.length+'|'+((P[P.length-1]||{}).id||'');
  if(window.__pvDB===DB && window.__pvKey===k && window.__pvSet) return window.__pvSet;
  var s={}; P.forEach(function(p){ if(p && p.reversalOf && (Number(p.amount)||0)<0 && /void/i.test(p.method||'')) s[p.reversalOf]=1; });
  window.__pvDB=DB; window.__pvKey=k; window.__pvSet=s; return s; }
/* @money @order — what is still open on ONE order once payments and applied credit are taken off */
function orderOpenBalance(o){ return Math.max(0, Math.round((computeTotals(o).total-(o.creditApplied||0)-orderPaidTotal(o))*100)/100); }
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
/* @ar @fact @collections — connects accounts to the records, and collecting from a group (src/ar/07-kit.js) */
/* @ar @account @fact */
function v2Stmts(list) { return (list || []).slice(-6).map(function (s) { const x = { at: Math.round(+s.at || 0), cents: Math.round((+s.amt || 0) * 100), end: (s.end == null || s.end === Infinity) ? null : Math.round(+s.end), label: String(s.label || '').slice(0, 60), orderIds: (s.orderIds || []).map(String).filter(function (id) { return id && id.length <= 64; }).slice(0, 300) }; if (s.via === 'email' || s.via === 'print') x.via = s.via; return x; }); }
/* @ar @refund @port — the A/R book's payment rows with each plain refund beside them */
function stmtBacks(L, money) {
  const byId = Object.create(null), rets = Object.create(null), pieces = Object.create(null);
  ((money && money.payments) || []).forEach(function (p) { byId[p.id] = p; });
  ((money && money.returns) || []).forEach(function (r) { const p = byId[r.paymentId]; if (!r.void && r.cents > 0 && p && !p.prepay) (rets[r.paymentId] = rets[r.paymentId] || []).push(r); });
  Object.keys(rets).forEach(function (pid) { const W = moneyM.payRows(byId[pid]), used = W.map(function () { return 0; });
    rets[pid].forEach(function (r) { let owe = r.cents; const put = function (w, i) { const t = Math.min(owe, w.cents - used[i]); if (t > 0) { used[i] += t; owe -= t; if (!r.reversal) (pieces[w.id] = pieces[w.id] || []).push({ at: r.at || 0, cents: t }); } };
      W.forEach(function (w, i) { if (r.orderId && w.orderId === r.orderId) put(w, i); });
      if (r.reversal && !r.orderId) W.forEach(function (w, i) { if (owe > 0 && !w.orderId) put(w, i); });
      W.forEach(function (w, i) { if (owe > 0) put(w, i); }); }); });
  (L || []).forEach(function (e) { const b = e.type === 'payment' && e.rowId ? pieces[e.rowId] : null; if (!b) return;
    e.back = b.reduce(function (t, x) { return t + x.cents; }, 0) / 100; e.backs = b.map(function (x) { return { at: x.at, amt: x.cents / 100 }; }); });
  return L;
}
/* @ar @customer @port */
function v1ArCust(c, money) {
  const x = routeM.v1Cust(c, money); if (!x) return null;
  const n = Number(c.store); x.mainStore = (c.store == null || c.store === '' || !isFinite(n)) ? null : n;
  x.email = c.email || ''; x.address = c.address || ''; x.attn = c.attn || ''; x.spotId = c.spotId || ''; if (c.accountNo) x.accountNo = c.accountNo;   x.acctNum = c.acctNum || ''; x.isAccount = !!c.isAccount; x.billMonthly = !!c.billMonthly; x.lastStatementSent = c.lastStatementSent || 0; if (c.billTo) x.billTo = c.billTo; if (c.mergedInto) x.mergedInto = c.mergedInto;
  if (c.stmtMail) x.stmtMail = true;
  x.stmts = v1Stmts(c.stmts);
  return x;
}
/* @ar @order @port */
function v1ArOrder(o, money) { const x = routeM.v1Order(o, money); x.kind = o.kind || '';     if (o.status !== 'split' && !o.voided && (o.total || 0) > 0 && prepayM.payState(o, money) === 'paid') x.paymentStatus = 'paid'; const mr = money && money.orders && money.orders[o.id], cr1071 = mr ? (mr.roundDown || 0) - (mr.roundUp || 0) : 0; if (cr1071) x.cashRounded = cr1071 / 100;     return x; }
/* @collections @port */
function v1Collection(r) {
  const x = { id: r.id, ts: r.ts, customerId: r.customerId || '', storeId: r.storeId == null ? null : (isFinite(Number(r.storeId)) ? Number(r.storeId) : r.storeId), orderId: r.orderId || '', orderNumber: r.orderNumber || '',
    pieces: r.pieces || 0, amount: (r.cents || 0) / 100, method: r.method || '', reason: r.reason || '', detail: r.detail || '', by: r.by || '', status: r.status };
  if (r.idem) x.idem = r.idem;
  if (r.cpOrder) x.cpOrder = r.cpOrder;
  if (r.reason === 'card-unconfirmed' && r.status !== 'open') x.resolved = true;
  if (r.clearedBy != null) x.clearedBy = r.clearedBy; if (r.clearedAt != null) x.clearedAt = r.clearedAt; if (r.clearedHow != null) x.clearedHow = r.clearedHow;
  return x;
}
/* @ar @email @port */
function kitFor(book, orders, customers, money, till, collections, ctx) {
  const b = book || {}, c0 = ctx || {};
  const settings = { stores: Object.keys(b.stores || {}).map(function (k) { return adminM.v1Store(b.stores[k]); }) };
  if (b.print) settings.print = b.print;
  { const pl = b.stations ? Object.keys(b.stations).map(function (k) { return b.stations[k]; }).filter(function (x) { return x && x.plant && x.store != null && x.store !== ''; })[0] : null; if (pl) settings.plantStore = Number(pl.store); }
  if (b.acctHoldDays != null) settings.acctHoldDays = b.acctHoldDays; settings.billingDay = b.billingDay != null ? b.billingDay : 1;     if (b.statementRun) settings.statementRun = b.statementRun;
  const cs = (customers || []).map(function (c) { return v1ArCust(c, money); }).filter(Boolean).sort(byId), cById = Object.create(null); cs.forEach(function (c) { cById[c.id] = c; });
  const os = (orders || []).map(function (o) { return v1ArOrder(o, money); }).sort(byId), oById = Object.create(null); os.forEach(function (o) { oById[o.id] = o; });
  const pays = reportsM.v1Payments(till, money, oById).slice().sort(byId);
  const state = { params: { arStore: c0.arStore || 'all' } }, w = c0.window || {};
  const stamp0 = Object.create(null), stmts0 = Object.create(null); cs.forEach(function (c) { stamp0[c.id] = c.lastStatementSent || 0; stmts0[c.id] = JSON.stringify(v2Stmts(c.stmts)); }); let run0 = JSON.stringify(settings.statementRun || null);
  const pending = [];
  const recordAccountPayment = function (c, amt, o) { o = o || {}; const cn = Math.round(amt * 100), before = c.balance || 0; c.balance = Math.round((before - amt) * 100) / 100;
    if (o.method === 'Store credit') { const cu = { custId: c.id, cents: cn, note: String(o.note || 'Paid from store credit').slice(0, 200) }; if (o.orderId) cu.orderId = o.orderId; pending.push({ type: 'credit.used', key: c.id, payload: cu }); return { before: before, after: c.balance }; }
    if (o.pushPayment) { const p = { custId: c.id, cents: cn, method: String(o.method || '').toLowerCase() === 'cash' ? 'cash' : 'check', ar: true, note: String(o.note || 'Payment').slice(0, 200) }; if (c0.store != null) p.store = String(c0.store); pending.push({ type: 'payment.taken', key: c.id, payload: p }); }
    else pending.push({ type: 'charge.adjusted', key: c.id, payload: { custId: c.id, cents: cn, reason: String(o.note || 'Credit').slice(0, 200) } });
    return { before: before, after: c.balance }; };
  const DBv = { customers: cs, orders: os, ledger: stmtBacks(routeM.v1Ledger(money), money)  , payments: pays, collections: ((collections && collections.list) || []).map(v1Collection).sort(byId) };
  const flushOrders = function (facts) { os.forEach(function (o) { const ca = Math.round((+o.creditApplied || 0) * 100), was = ca0[o.id] || 0; if (o.creditConsumed && !cc0[o.id] && ca > was) { const d = ca - was; cc0[o.id] = true; ca0[o.id] = ca;
      facts.push({ type: 'charge.posted', key: o.customerId, payload: { custId: o.customerId, cents: d, orderId: o.id, what: (String(o.number || '') + ' — store credit').slice(0, 80) } });
      facts.push({ type: 'credit.used', key: o.customerId, payload: { custId: o.customerId, cents: d, orderId: o.id, note: ('Paid from store credit — ' + (o.number || '')).slice(0, 200) } }); } });
  };
  const saveDB = function () { flushOrders(pending); const facts = pending.splice(0, pending.length);
    (DBv.collections || []).forEach(function (rec) { const orig = collById[rec.id]; if (!orig) return;
      if (rec.status !== orig.status) { orig.status = rec.status; facts.push({ type: 'collection.set', key: rec.id, payload: Object.assign({}, orig, { status: rec.status, clearedBy: String(rec.clearedBy || '—').slice(0, 60), clearedAt: rec.clearedAt || Date.now(), clearedHow: rec.clearedHow || '', src: undefined }) }); }
      else if (Math.round(rec.amount * 100) !== orig.cents || (rec.reason || '') !== (orig.reason || '') || (rec.idem || '') !== (orig.idem || '') || (rec.cpOrder || '') !== (orig.cpOrder || '') || (rec.detail || '') !== (orig.detail || '')) {
        orig.cents = Math.round(rec.amount * 100); orig.reason = rec.reason || ''; orig.detail = String(rec.detail || '').slice(0, 300); if (rec.idem) orig.idem = String(rec.idem).slice(0, 120); else delete orig.idem; if (rec.cpOrder) orig.cpOrder = String(rec.cpOrder).slice(0, 24); else delete orig.cpOrder; if (!orig.reason) delete orig.reason; if (!orig.detail) delete orig.detail;
        facts.push({ type: 'collection.set', key: rec.id, payload: Object.assign({}, orig, { src: undefined }) }); } });
    facts.forEach(function (f) { if (f.payload && f.payload.src === undefined) delete f.payload.src; });
    cs.forEach(function (c) { const set = {}, t = c.lastStatementSent || 0, sj = JSON.stringify(v2Stmts(c.stmts));
      if (t && t !== stamp0[c.id]) { stamp0[c.id] = t; set.lastStatementSent = t; }
      if (sj !== stmts0[c.id] && (c.stmts || []).length) { stmts0[c.id] = sj; set.stmts = JSON.parse(sj); }
      if (Object.keys(set).length) facts.push({ type: 'customer.edited', key: c.id, payload: { custId: c.id, set: set } }); });
    const r = JSON.stringify(settings.statementRun || null); if (r !== run0 && settings.statementRun) { run0 = r; facts.push({ type: 'pricebook.settings.set', key: 'settings', payload: { statementRun: JSON.parse(r) } }); }
    if (facts.length && c0.onSave) c0.onSave(facts); };
  const fetchV2 = function (url, init) { if (!/\/api\/email$/.test(String(url))) return Promise.reject(new Error('not a hub path')); let p = {}; try { p = JSON.parse((init && init.body) || '{}'); } catch (e) {}
    return Promise.resolve(c0.post ? c0.post('/v2/email', p) : { ok: false, error: 'no hub' }).then(function (j) { return { json: function () { return Promise.resolve(j); } }; }); };
  const k = kit({ S: function () { return settings; }, state: state, window: w, isOwner: function () { return !!c0.isOwner; },
    SYNC: { apiBase: c0.post ? 'v2' : '' }, fetch: fetchV2, modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, alert: c0.alert, confirm: c0.confirm, document: c0.document, saveDB: saveDB,
    empName: c0.empName, receiptText: c0.receiptText, go: c0.go, can: c0.can, denyMsg: c0.denyMsg, backBar: c0.backBar,
    printStatementPage: c0.printStatementPage ? function (cid, opts) { c0.printStatementPage(cid, opts); const kc = cById[cid]; if (kc) k.stmtRecordSent(kc, opts || {}, 'print'); } : undefined,
    creditFree: function (c) { return prepayM.creditFree(c.id, money, orders) / 100; }, cpBooked: function (oid) { return !!oid && moneyM.cpPaymentsOf(money, oid).length > 0; },     cardHeldOf: c0.cardHeldOf,     custName: c0.custName, consumeCredit: function () { flushOrders(pending); },
    smsGreetName: c0.smsGreetName, ownerGate: function (m) { if (c0.isOwner) return true; if (c0.toast) c0.toast(m); return false; }, requireDrawer: c0.requireDrawer, drawerCheckedIn: c0.drawerCheckedIn, recordAccountPayment: recordAccountPayment,
    val: function (id) { const e = c0.document && c0.document.getElementById ? c0.document.getElementById(id) : null; return e ? e.value : ''; },
    Date: c0.Date,
    payActive: c0.payActive,
    logEvent: c0.logEvent,
    DB: DBv });
  const ca0 = Object.create(null), cc0 = Object.create(null); os.forEach(function (o) { ca0[o.id] = Math.round((+o.creditApplied || 0) * 100); cc0[o.id] = !!o.creditConsumed; });
  const collById = Object.create(null); ((collections && collections.list) || []).forEach(function (r) { collById[r.id] = Object.assign({}, r); });
  k.saveDB = saveDB;
  k.DB = DBv;
  k.scope = function (s) { state.params.arStore = s || 'all'; }; k.custById = cById; k.orderById = oById; k.coll = collections || { list: [] }; k.sel = w;
  return k;
}
/* @money @customer @ar */
function payerGroups(customers) {
  const by = Object.create(null), out = Object.create(null); (customers || []).forEach(function (x) { if (x && x.id != null) by[x.id] = x; });
  const keep = function (id) { for (let n = 0; n < 10 && by[id] && by[id].mergedInto && by[id].mergedInto !== id; n++) id = by[id].mergedInto; return id; };
  (customers || []).forEach(function (x) { if (!x || x.id == null) return; const k = keep(x.id), c = by[k], p0 = c && c.billTo ? keep(c.billTo) : null, p = (p0 && p0 !== k && by[p0]) ? p0 : k;
    if (String(p) !== String(x.id)) (out[p] || (out[p] = [])).push(String(x.id)); });
  return out;
}
/* @ar @collections @fact — takes exactly what this one order adds to the account off the payer's books, never a penny more, and voids its open chase records */
function clearOrderPlan(k, orderId, x) {
  x = x || {}; const o = k.orderById[orderId]; if (!o) return { arCents: 0, facts: [] };
  const net = Math.max(0, k.orderARnet(o)), cents = Math.round(net * 100), facts = [], c = k.custById[o.customerId], payer = k.billCust(c) || c;
  if (cents > 0 && payer) facts.push({ type: 'charge.adjusted', key: payer.id, payload: { custId: payer.id, cents: cents, reason: ('Removed from A/R — ' + o.number).slice(0, 200), orderId: o.id } });
  ((k.coll && k.coll.list) || []).forEach(function (rec) { if (rec.status === 'open' && rec.orderId === o.id && rec.reason !== 'card-unconfirmed') facts.push({ type: 'collection.set', key: rec.id, payload: Object.assign({}, rec, { status: 'void', clearedBy: String(x.by || '—').slice(0, 60), clearedAt: x.at || Date.now(), clearedHow: 'Removed from A/R', src: undefined }) }); });
  return { arCents: cents, facts: facts };
}
/* @ar @money @collections @fact */
function collectPlan(k, cid, how, x) {
  const S1 = k.arCollectSel(cid), c = k.custById[cid]; x = x || {};
  if (!c || !(S1.total > 0.005)) return { refused: 'Nothing selected to collect' };
  const cents = function (d) { return Math.round((Number(d) || 0) * 100); }, label = how === 'card' ? 'Card' : how === 'check' ? 'Check' : 'Cash';
  const facts = [], pays = [];
  S1.sel.forEach(function (r) {
    const o = r.o, amt = cents(r.take);
    if (r.offBal) facts.push({ type: 'charge.posted', key: cid, payload: { custId: cid, cents: amt, orderId: o.id, what: String(o.number || '').slice(0, 60) + ' — collected' } });
    pays.push(r.offBal ? { custId: cid, cents: amt, method: how, orderId: o.id } : { custId: cid, cents: amt, method: how, orderId: o.id, ar: true, note: ('A/R collected (' + label + ') — ' + (o.number || '')).slice(0, 200) });
    if (amt >= cents(r.open)) ((k.coll && k.coll.list) || []).forEach(function (rec) { if (rec.status === 'open' && rec.orderId === o.id && rec.reason !== 'card-unconfirmed') facts.push({ type: 'collection.set', key: rec.id, payload: Object.assign({}, rec, { status: 'collected', clearedBy: String(x.by || '—').slice(0, 60), clearedAt: x.at || Date.now(), clearedHow: label, src: undefined }) }); });
  });
  if (S1.other > 0.005) pays.push({ custId: cid, cents: cents(S1.other), method: how, ar: true, note: 'A/R collected (' + label + ') — older balance' });
  const fee = how === 'card' ? (x.fee || 0) : 0;
  const cpOf = function () { return { orderid: String((x.cp && x.cp.orderid) || '').slice(0, 24), retref: (x.cp && x.cp.retref) || '', last4: (x.cp && x.cp.last4) || '' }; };
  pays.forEach(function (p) { if (x.store != null) p.store = String(x.store); if (x.checkNo) p.checkNo = String(x.checkNo).slice(0, 40); if (how === 'card') p.cp = cpOf(); facts.push({ type: 'payment.taken', key: cid, payload: p }); });
  if (fee > 0) { facts.push({ type: 'charge.posted', key: cid, payload: { custId: cid, cents: fee, what: 'Card fee' } }); const fp = { custId: cid, cents: fee, method: 'card', cp: cpOf() }; if (x.store != null) fp.store = String(x.store); facts.push({ type: 'payment.taken', key: cid, payload: fp }); }
  facts.forEach(function (f) { if (f.payload && f.payload.src === undefined) delete f.payload.src; });
  return { facts: how === 'card' ? moneyM.oneChargeFacts(facts) : facts, total: cents(S1.total), sel: S1 };
}
module.exports = { clearOrderPlan: clearOrderPlan, kit: kit, kitFor: kitFor, payerGroups: payerGroups, v1ArCust: v1ArCust, v1ArOrder: v1ArOrder, v1Collection: v1Collection, collectPlan: collectPlan, v1Stmts: v1Stmts, v2Stmts: v2Stmts, stmtBacks: stmtBacks };
