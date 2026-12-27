/* @route @order @money — who is on the route, which day, and the printed list (src/route/01-lists.js) */
'use strict';
/* @route @stop @port */
function kit(env) {
  var S = env.S, DB = env.DB, cust = env.cust, order = env.order, saveDB = env.saveDB || function () {}, go = env.go || function () {}, toast = env.toast || function () {}, confirm = env.confirm || function () { return false; }, modal = env.modal || function () {}, askText = env.askText || function () {}, ownerGate = env.ownerGate || function () { return false; }, routeBag = env.routeBag || function () {}, document = env.document || { getElementById: function () { return null; } }, logEvent = env.logEvent || function () {}, empName = env.empName || function () { return ''; }, uid = env.uid || function () { return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }, hlcNow = function () { return 0; }, routeChanged = function () {}, custName = env.custName || function (c) { return ((c && c.first) || '') + ' ' + ((c && c.last) || ''); }, state = env.state || { screen: 'route' };
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @order @report — a date as YYYY-MM-DD in the SHOP’s timezone */
function isoLocal(d){ return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @order @report — today, in the shop’s timezone—the one string every date field, promise date and checklist bucket is keyed on */
function todayISO(){ const d=new Date(); return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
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
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @print — left-wrap a note for the thermal printer */
function wrapL(s,W){ s=String(s||'').replace(/\s+/g,' ').trim(); if(!s) return ''; var out='',ln=''; s.split(' ').forEach(function(w){ if(ln && (ln.length+1+w.length)>W){ out+=ln+'\n'; ln=w; } else { ln=ln?ln+' '+w:w; } }); if(ln) out+=ln+'\n'; return out; }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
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
  const rate=orderTaxRate(o);
  if(o&&o.comp){ return {sub:0,tax:0,total:0,rate:rate}; }
  const sub=orderSubtotal(o);
  const up=orderUpchargeTotal(o,sub);
  const taxable=orderTaxable(o)+orderUpchargeTaxable(o,sub);
  const tax=taxable*rate;
  return {sub:sub+up, tax, total:sub+up+tax, rate:rate};
}
/* @order @tax */
function orderTaxRate(o){ if(o&&typeof o.taxRate==='number') return o.taxRate; const st=o?storeById(o.storeId):null; return st?(st.tax||0):0; }
/* @route @customer — is this a route customer */
function custIsRoute(c){ return !!(c && c.route && String(c.route).trim()); }
/* @route @order — does THIS ORDER leave on the van? The order's own o.fulfill */
function orderIsRoute(o){ if(!o) return false; if(o.fulfill==='counter') return false; if(o.fulfill==='route') return true; return custIsRoute(cust(o.customerId)||{}); }
/* @order — is this order still work in the shop */
function isActive(o){ return o.status!=='PickedUp'&&o.status!=='Void'&&o.status!=='Split'; }
/* @route @bag — how many bags a delivery is */
function orderBags(o){ return Math.max(1, (o&&o.splits&&o.splits.length)||0); }
/* @customer — the same name sorted for a list—and the reason a business is no longer printed as a bare comma */
function custListLabel(c){ if(!c) return ''; if(c.isBusiness&&(c.business||'').trim()){ var nm=((c.first||'')+' '+(c.last||'')).trim(); return c.business.trim()+(nm?' — '+nm:''); } return (c.last||'')+', '+(c.first||''); }
/* @rack @render — is this order on the van */
function onTheVan(o){ return /🚚/u.test(String((o&&o.rackLoc)||'')); }
/* @route — the next N Wednesdays—which is what a route day IS here */
function routeWeds(n){ var out=[],d=new Date(); d.setDate(d.getDate()+((3-d.getDay()+7)%7)); for(var i=0;i<(n||5);i++){ var x=new Date(d.getTime()); x.setDate(d.getDate()+i*7); out.push(isoLocal(x)); } return out; }
/* @route — the run day a new pickup goes on */
function defaultRouteDay(){ var weds=routeWeds(5); var d=new Date(); if(d.getDay()===3 && d.getHours()>=20 && weds.length>1) return weds[1]; return weds[0]; }
/* @route @stop — does a missed pickup request carry onto this run */
function stopCarried(c,day,cur){ if(!(cur && c && c.needsPickup && c.pickupDate && String(c.pickupDate)<String(day))) return false;
  try{ var _pd=new Date(String(c.pickupDate)+'T12:00:00'); var _dy=new Date(String(day)+'T12:00:00');
    if(Math.round((_dy.getTime()-_pd.getTime())/86400000)>7) return false; }catch(e){}    
  return true; }
/* @route @stop — is this a stop TODAY—one rule, shared by the board, the driver list and the printed manifest */
function stopOnRun(c,day,cur){ if(!c) return false; return (c.pickupDate===day) || (!!cur && !c.pickupDate && (c.needsPickup||c.alwaysPickup) && c.skipPickup!==day && !(c.alwaysPickup && !c.needsPickup && day===todayISO() && routeStandingServed(c))) || stopCarried(c,day,cur); }
/* @route @stop — was this ★ standing customer already served on today's run? */
function routeStandingServed(c){ if(!c) return false; if(routeBagToday(c)) return true; var d=new Date(); d.setHours(0,0,0,0); var t=d.getTime(); return (DB.routeLog||[]).some(function(r){ return r.custId===c.id && (r.type==='nopickup'||r.type==='alterations') && (+r.ts||0)>=t; }); }
/* @route @bag — did this customer's bag get picked up on TODAY's run? */
function routeBagToday(c){ if(!c || !c.bagPicked || !c.bagOrderId) return false; var o=order(c.bagOrderId); if(!o) return false; var d=new Date(); d.setHours(0,0,0,0); return (o.createdAt||0)>=d.getTime(); }
/* @route — everyone assigned to a route, before any question of what is happening today */
function routeCustomersOn(route){ return DB.customers.filter(c=>c.route===route).sort((a,b)=>((a.stop||999)-(b.stop||999))||a.last.localeCompare(b.last)); }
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
/* @money @ar @account */
function stmtBook(c, asOf, recv){
  var L=(DB.ledger||[]).filter(function(e){ return e.customerId===c.id && (asOf==null || (e.date||0)<=asOf); }).slice().sort(function(a,b){ return (a.date||0)-(b.date||0); });
  var gone={};
  L.forEach(function(ch,i){ if(ch.type!=='charge' || !stmtIsRev(ch)) return; for(var j=0;j<L.length;j++){ var p=L[j]; if(gone[j] || p.type!=='payment') continue; if(stmtRevMatch(p,ch)){ gone[j]=1; gone[i]=1; return; } } });
  return L.filter(function(e,i){ return !gone[i]; }).map(function(e){
    if(!recv || asOf==null || e.type!=='payment' || !e.backs) return e;
    var later=e.backs.reduce(function(t,b){ return t+((b.at||0)>asOf?Math.round((b.amt||0)*100):0); },0);
    return later>0 ? Object.assign({}, e, { amount:(Math.round((e.amount||0)*100)+later)/100 }) : e; });
}
/* @money @ar */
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
/* @money @ar */
function stmtIsRev(ch){ return !!ch.reversalOf || String(ch.note||'').toLowerCase().indexOf('reversal of payment ')===0; }
/* @money @ar */
function stmtRevMatch(p, ch){ if(ch.refund) return false; if(ch.reversalOf && p.rowId) return p.rowId===ch.reversalOf && Math.abs((p.amount||0)-(ch.amount||0))<0.005;
  return (p.orderId||'')===(ch.orderId||'') && Math.abs((p.amount||0)-(ch.amount||0))<0.005 && (p.date||0)<=(ch.date||0); }
/* @money @ar — how old the oldest unpaid charge is—the number a credit hold is judged on */
function acctOldestUnpaidDays(c){ if(!c||!c.isAccount) return 0; if(Math.round((c.balance||0)*100)/100<=0) return 0;
  var oc=arOpenCharges(c); return oc.length?Math.floor((Date.now()-(oc[0].date||Date.now()))/86400000):0; }
/* @money @ar — an account far enough past due to stop delivering */
function acctOnHold(c){ var d=acctHoldDays(); if(!d) return false;
  return !!(c&&c.isAccount&&(c.balance||0)>0&&acctOldestUnpaidDays(c)>=d); }
/* @route @rack — the day loading for the run counts from */
function routeLoadCutoff(){ var cut=todayISO(); try{ var w=(routeWeds(1)||[])[0]; if(w && w>cut) cut=w; }catch(e){} return cut; }
/* @order — the piece count, falling back to the number of lines when nothing was counted */
function orderPieces(o){ return (o && o.pieceCount!=null) ? o.pieceCount : ((o&&o.lines||[]).length); }
/* @order @render — the coloured badge for an order’s status, and the one place Split is written out as "Split into bags"—a bare status a customer would otherwise read as an error */
function statusPill(s){ const m={Received:'rec',Detailed:'det',Assembled:'asm',Racked:'rack',Ready:'ready',PickedUp:'done',Void:'void',Split:'done'}; return '<span class="pill '+(m[s]||'rec')+'">'+(s==='Split'?'Split into bags':s)+'</span>'; }
/* @input @render — an ISO date to the US order a person reads */
function fmtDate(d){ if(!d) return ''; var s=String(d).slice(0,10).split('-'); return s.length===3?(s[1].replace(/^0+(?=\d)/,'')+'-'+s[2].replace(/^0+(?=\d)/,'')+'-'+s[0].slice(-2)):String(d); }
/* @screen @render @route @rack — what is due for the run being loaded and is NOT on the van yet */
function notRackedDueHTML(route){
  var cut=routeLoadCutoff();
  var ids={}; routeCustomersOn(route).forEach(function(c){ ids[c.id]=1; });
  var due=(DB.orders||[]).filter(function(o){ return ids[o.customerId] && isActive(o) && orderIsRoute(o) && (o.promise||'')<=cut && orderPieces(o)>0; });    
  var nr=due.filter(function(o){ return !onTheVan(o); }).sort(function(a,b){ return (a.promise||'').localeCompare(b.promise||''); });
  if(!nr.length){
    if(!due.length) return '';
    return '<div class="panel" style="background:#eaf6ec;border:1px solid #b7ddc0"><b style="color:#1e7a34">✅ All '+due.length+' order'+(due.length===1?'':'s')+' due through '+esc(fmtDate(cut))+' are on the van.</b></div>';
  }
  var h='<div class="panel" style="background:#fdeaea;border:1px solid #e3b6b3"><h3 style="margin:0 0 4px;color:#c0392b">⚠ Due but NOT racked ('+nr.length+' of '+due.length+' due through '+esc(fmtDate(cut))+')</h3><p class="help" style="margin:0 0 6px">Racked = loaded on the van. Find these and rack them before the run.</p>';
  nr.forEach(function(o){ var c=cust(o.customerId); h+='<div class="list-item"><div><b>'+esc(o.number)+'</b> · '+(c?esc(custListLabel(c)):'')+'<br>'+statusPill(o.status)+' · due '+fmtDate(o.promise)+'</div><div style="white-space:nowrap"><button class="back" onclick="routePushWeek(\''+o.id+'\')" title="push it to a later Wednesday">📆</button> <button class="btn" onclick="routeOrder(\''+o.id+'\')">Find ▸</button></div></div>'; });
  return h+'</div>';
}
/* @route @driver — the printed route manifest */
function manifestText(route, day){
  route=route||(S().routes&&S().routes[0])||'';
  const rc=routeCustomersOn(route); var _day=day||routeWeds(1)[0]; var _cur=(_day===routeWeds(1)[0]);
  const pickups=rc.filter(c=> stopOnRun(c,_day,_cur) ).sort((a,b)=>((a.stop||999)-(b.stop||999)));
  const deliveries=_cur ? DB.orders.filter(o=>{ const c=cust(o.customerId); return c&&c.route===route&&['Ready','Racked'].includes(o.status); }).sort((a,b)=>((cust(a.customerId).stop||999)-(cust(b.customerId).stop||999))) : [];
  const _mc=PC('manifest'); const _mw=Math.max(24,_mc.width||40);
  let t=(_mc.header||'ROUTE MANIFEST')+' — '+route+'\n     '+_day+(_cur?' (this run)':' (scheduled)')+'\n'+rep('=',_mw)+'\nPICKUPS ('+pickups.length+') — stop order\n';
  var _noteW=function(txt){ if(!(txt||'').trim()) return ''; return wrapL(String(txt).trim(),_mw-5).split('\n').filter(Boolean).map(function(ln){ return '     '+ln; }).join('\n')+'\n'; };
  pickups.forEach(c=>{ t+='[ ] '+(c.stop||'–')+'. '+c.last+', '+c.first+'  '+fmtPhone(c.phone)+(c.alwaysPickup?'  (always)':'')+'\n'+_noteW(c.routeNotes); });
  t+='\nDELIVERIES ('+deliveries.length+') — stop order\n';
  deliveries.forEach(o=>{ const c=cust(o.customerId); t+=(acctOnHold(c)?'!!! DO NOT DELIVER — COLLECT '+money(c.balance||0)+' (acct '+acctOldestUnpaidDays(c)+'d overdue) !!!\n':'')+'[ ] '+(c.stop||'–')+'. '+o.number+'  '+c.last+', '+c.first+'  '+money(computeTotals(o).total)+'\n'+_noteW(c.routeNotes)+_noteW(o.stopNote?('📝 '+o.stopNote):''); });
  t+=rep('=',_mw)+(_mc.footer?'\n'+_mc.footer:''); return t;
}
/* @payroll @timeclock — the ONE list of the 5 paid company holidays */
function holidaysForYear(y){
  function nth(month,weekday,n){ var d=new Date(y,month,1); d.setDate(1+((weekday-d.getDay()+7)%7)+(n-1)*7); return d; }
  return [ {name:"New Year's Day",d:new Date(y,0,1)}, {name:"July 4th",d:new Date(y,6,4)}, {name:"Labor Day",d:nth(8,1,1)}, {name:"Thanksgiving",d:nth(10,4,4)}, {name:"Christmas",d:new Date(y,11,25)} ];
}
/* @payroll @timeclock @order — is the shop closed this date */
function isClosedDay(d){ d=new Date(d); var mo=d.getMonth(),da=d.getDate(); var hs=holidaysForYear(d.getFullYear()); var op=(S().holidays||{}).open||[]; if(op.length){ var _oi=isoLocal(d); if(op.some(function(x){ return x&&x.date===_oi; })) hs=[]; }
  for(var i=0;i<hs.length;i++){ var h=hs[i]; if(h.d.getMonth()===mo && h.d.getDate()===da) return true; if(h.name==='Thanksgiving'){ var fri=new Date(h.d); fri.setDate(fri.getDate()+1); if(fri.getMonth()===mo && fri.getDate()===da) return true; } } return !!holidayClosedOn(d); }
/* @order @store @settings */
function holidayClosedOn(d){ var h=S().holidays, c=(h&&h.closed)||[], iso=isoLocal(new Date(d)); for(var i=0;i<c.length;i++){ if(c[i]&&c[i].date===iso) return c[i]; } return null; }
/* @order @store @settings */
function holidayDueFloor(iso,storeId,alt){ var h=S().holidays, r=(h&&h.due)||[], t=todayISO(), sid=String(storeId); for(var i=0;i<r.length;i++){ var x=r[i]; if(x && !x.alt===!alt && (x.stores||[]).map(String).indexOf(sid)>=0 && x.from<=t && t<=x.to && x.due>iso) iso=x.due; } return iso; }
/* @route @order — the promise date for route work */
function routePromise(storeId){ var d=new Date(); d.setDate(d.getDate()+(S().promiseDays==null?7:S().promiseDays)); var _f=holidayDueFloor(isoLocal(d),storeId); if(_f!==isoLocal(d)) d=new Date(_f+'T12:00:00'); while(d.getDay()!==3) d.setDate(d.getDate()+1); var _g=0; while(isClosedDay(d) && _g++<60) d.setDate(d.getDate()+7); return isoLocal(d); }
/* @money @ar @account — who PAYS for this customer */
function billCust(c){ if(!c) return c; if(c.billTo){ var p=cust(c.billTo); if(p && p.id!==c.id) return p; } return c; }
/* @money @account — treat this customer as an account */
function custOnAccount(c){ if(!c) return false; return !!(c.isAccount || (c.billTo && (billCust(c)||{}).isAccount)); }
/* @route — what is going out to this customer NOW, on the van or finished and waiting */
function routeConfirmOrders(cid){ var _now=routeWeds(1)[0]; return DB.orders.filter(function(o){ return o.customerId===cid && orderIsRoute(o) && ['Ready','Racked'].indexOf(o.status)>=0 && (!o.deliverAfter||o.deliverAfter<=_now); }).sort(function(a,b){ return String(a.number||'').localeCompare(String(b.number||'')); }); }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @route @log — record what happened at a stop */
function routeLogAdd(type,custId,orderId){ DB.routeLog=DB.routeLog||[]; DB.routeLog.push({id:uid(),ts:Date.now(),type:type,custId:custId,orderId:orderId||'',by:(empName()||'—'),route:(cust(custId)||{}).route||''}); if(DB.routeLog.length>1000) DB.routeLog=DB.routeLog.slice(-1000); }
/* @route @render — the stop list for one route */
function routeStopRows(rt){
  var rc=routeCustomersOn(rt);
  if(!rc.length) return '<p class="muted">No customers on this route yet \u2014 assign a route on a customer in Admin.</p>';
  var h='', _door=Object.create(null); routeDoors(rc).forEach(function(d){ if(d.length<2) return;
    var ad=d.filter(function(x){ return !!stopAddrKey(x.address); }), one=ad.every(function(x){ return stopSamePlace(x.address, ad[0].address)==='same'; });
    d.forEach(function(x){ _door[x.id]=one?'share':'differ'; }); });
  rc.forEach(function(c){
    h+='<div class="list-item"><div><input type="number" style="width:48px" value="'+(c.stop||0)+'" onchange="setStop(\''+c.id+'\',this.value)"> '+
       '<b style="cursor:pointer;color:var(--blue)" onclick="customerCard(\''+c.id+'\')">'+esc(custListLabel(c))+' \u25b8</b>'+
       (_door[c.id]==='share'?' <span class="muted" title="The same stop number: one stop, they move together">\ud83d\udeaa shared stop</span>':'')+
       (_door[c.id]==='differ'?' <span class="muted" title="One stop number, but the cards give different addresses. If they are not one door, type a number to give one a stop of their own.">\ud83d\udeaa shared stop \u00b7 \u26a0 addresses differ</span>':'')+
       (c.needsPickup?' <span class="pill ready">pickup</span>':'')+'</div>'+
       '<div style="white-space:nowrap">'+
       '<button class="back" onclick="moveStop(\''+c.id+'\',-1)">\u2b06</button> '+
       '<button class="back" onclick="moveStop(\''+c.id+'\',1)">\u2b07</button> '+
       '<button class="'+(c.alwaysPickup?'btn':'back')+'" onclick="toggleAlways(\''+c.id+'\')">'+(c.alwaysPickup?'\u2605':'\u2606')+'</button> '+
       (c.alwaysPickup?'<button class="'+(c.skipPickup===defaultRouteDay()?'btn danger':'back')+'" onclick="toggleSkipWeek(\''+c.id+'\')" title="sit this standing stop out of one run">'+(c.skipPickup===defaultRouteDay()?'\ud83d\udeab skipping '+String(c.skipPickup).slice(5):'\ud83d\udeab skip a run')+'</button> ':'')+
       '<button class="'+(c.needsPickup?'back':'btn green')+'" onclick="'+(c.needsPickup?'clearPickup':'requestPickup')+'(\''+c.id+'\')">'+(c.needsPickup?'\u2013 pickup':'+ pickup')+'</button> '+
       '<button class="back" onclick="removeFromRoute(\''+c.id+'\')">\u2715</button></div></div>';
  });
  return h;
}
/* @route @customer @money — the order of the stops, adding, skipping and removing (src/route/02-stops.js) */
/* @route @stop — an address read as the route app's rdSameStop reads it */
function stopAddrKey(s){ return String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(); }
/* @route @stop — the house number in an address */
function stopHouseNo(s){ var t=stopAddrKey(s).split(' '); for(var i=0;i<t.length;i++){ if(/[0-9]/.test(t[i])) return t[i]; } return ''; }
/* @route @stop — are two addresses one place? 'same' when they read the same, or one is the other with more after it */
function stopSamePlace(a,b){ var x=stopAddrKey(a), y=stopAddrKey(b); if(!x||!y) return '';
  var t=(x.length<=y.length?x:y).split(' '), i=t.findIndex(function(w){ return /[0-9]/.test(w); });
  if(i>=0 && i<t.length-1 && (x===y || (x+' ').indexOf(y+' ')===0 || (y+' ').indexOf(x+' ')===0)) return 'same';
  var h=stopHouseNo(x); return (h && h===stopHouseNo(y)) ? 'maybe' : ''; }
/* @route @stop — a route's customers as STOPS, in the order given */
function routeDoors(list){ var doors=[], at=Object.create(null);
  (list||[]).forEach(function(c){ if(!c) return; var s=Number(c.stop)||0, k=s>0?String(s):'';
    if(k && at[k]){ at[k].push(c); return; }
    var d=[c]; doors.push(d); if(k) at[k]=d; });
  return doors; }
/* @route @stop — numbers the stops 1..N in the order given */
function routeNumberDoors(doors){ var moved=0;
  doors.forEach(function(d,i){ d.forEach(function(c){ if(c.stop!==i+1){ c.stop=i+1; c._t=hlcNow(); moved++; } }); });
  return moved; }
/* @route @stop — renumber the stops 1..N after a move */
function routeRenumber(route, orderedIds){
  var rc=routeCustomersOn(route);
  var seq=(orderedIds&&orderedIds.length)?orderedIds:rc.map(function(c){ return c.id; });
  var list=[];
  seq.forEach(function(id){ var c=cust(id); if(c) list.push(c); });
  rc.forEach(function(c){ if(seq.indexOf(c.id)<0) list.push(c); });
  return routeNumberDoors(routeDoors(list));
}
/* @route @render — redraw just the stop list, so re-ordering does not jump the screen back to the top */
function routeRedrawStops(route){
  var box=document.getElementById('rtStopList');
  if(box){ box.innerHTML=routeStopRows(route); return true; }
  return false;
}
/* @route — sets a customer's stop number, then renumbers the route 1..N around it */
function setStop(id,v){ var c=cust(id); if(!c||!c.route) return; var n=Math.max(0,Math.round(Number(v)||0));
  var rc=routeCustomersOn(c.route), old=Number(c.stop)||0, alone=old>0 && !rc.some(function(x){ return x.id!==c.id && (Number(x.stop)||0)===old; });
  var doors=routeDoors(rc.filter(function(x){ return x.id!==c.id; })), p=stopAddrKey(c.address);
  var hit=n>0?(doors.filter(function(d){ return (Number(d[0].stop)||0)===n; })[0]||null):null;
  var how='', join=false;
  if(hit && p) hit.forEach(function(x){ var m=stopSamePlace(c.address, x.address); if(m==='same') how='same'; else if(m==='maybe' && !how) how='maybe'; });
  if(how==='same') join=true;
  else if(how==='maybe'){ var wh=hit.filter(function(x){ return !!stopAddrKey(x.address); })[0];
    try{ join=!!confirm('Stop '+n+' is '+custListLabel(hit[0])+(hit.length>1?' and '+(hit.length-1)+' more':'')+' — '+wh.address+'.\n'+custListLabel(c)+'’s card says '+c.address+'.\n\nOK: the same door — share stop '+n+'.\nCancel: a stop of their own at '+n+'.'); }catch(e){ join=false; } }
  if(join) hit.push(c);
  else if(n>0){ var down=alone && old<n;
    var i=doors.findIndex(function(d){ var s=Number(d[0].stop)||0; return s===0 || (down ? s>n : s>=n); });
    doors.splice(i<0?doors.length:i,0,[c]); }
  else doors.push([c]);
  if(routeNumberDoors(doors)){ try{
    if(join){ if(old!==n) toast('🚪 '+custListLabel(c)+' now shares stop '+c.stop+' with '+custListLabel(hit[0])); }
    else if(hit) toast('📍 '+custListLabel(c)+' is stop '+c.stop+', a stop of their own — '+(!p?'their card has no address to match (add it to share a stop)':!hit.some(function(x){ return !!stopAddrKey(x.address); })?custListLabel(hit[0])+' has no address to match':how==='maybe'?'not the same door as '+custListLabel(hit[0]):custListLabel(hit[0])+' is at another address')); }catch(e){} }
  routeChanged(); saveDB();
  if(!routeRedrawStops(c.route)) go('route',{route:c.route});
}
/* @route — moves a customer one stop up or down the route */
function moveStop(id,dir){
  var c0=cust(id); if(!c0||!c0.route) return; var route=c0.route;
  var doors=routeDoors(routeCustomersOn(route)), i=doors.findIndex(function(d){ return d.some(function(c){ return c.id===id; }); });
  var j=i+dir; if(i<0||j<0||j>=doors.length) return;
  doors.splice(j,0,doors.splice(i,1)[0]);
  routeNumberDoors(doors);
  routeChanged(); saveDB();
  if(!routeRedrawStops(route)) go('route',{route:route});
}
/* @route — turns a customer's standing */
function toggleAlways(id){ const c=cust(id); c.alwaysPickup=!c.alwaysPickup; c._t=hlcNow(); routeChanged(); saveDB(); go('route',{route:c.route}); }
/* @route @stop — sit a ★ standing customer out of ONE run */
function toggleSkipWeek(id){ const c=cust(id); var day=defaultRouteDay();
  c.skipPickup=(c.skipPickup===day)?'':day; c._t=hlcNow();
  logEvent(c.skipPickup?'Route skip':'Route skip cleared', custListLabel(c)+(c.skipPickup?' — sitting out the '+c.skipPickup+' run (asked us not to come)':' — back on the run'));
  routeChanged(); saveDB(); go('route',{route:c.route}); }
/* @route — puts a customer on the manifest for a pickup */
function requestPickup(id){ var c=cust(id); c.needsPickup=true; c._t=hlcNow(); routeChanged(); saveDB(); toast('Pickup added to manifest'); go('route',{route:cust(id).route}); }
/* @route — marks a customer's pickup done */
function clearPickup(id){ const c=cust(id); c.needsPickup=false; c.pickupDate=''; c._t=hlcNow(); routeLogAdd('pickup', id); saveDB(); toast('✓ Pickup logged '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})); go(state.screen==='driver'?'driver':'route',{route:c.route}); }
/* @route — takes a customer off the route */
function removeFromRoute(id){ var c=cust(id); if(!c) return;
  if(!confirm('Remove '+custName(c)+' from this route?')) return;
  var was=c.route;
  c.route=''; c.needsPickup=false; c.pickupDate=''; c.stop=0;
  if(c.mainStore!==STORES.routeCounter){ c.mainStore=STORES.routeCounter; }
  c._t=hlcNow();
  if(was) routeRenumber(was);
  try{ logEvent('Off the route', custName(c)+' — back to the '+STORES.name(STORES.routeCounter)+' counter'); }catch(e){}
  routeChanged(); saveDB(); toast('Removed from the route · now a '+STORES.name(STORES.routeCounter)+' counter customer');
  if(!routeRedrawStops(was)) go('route',{route:was||''});
}
/* @render — the Close footer almost every dialog ends with—one definition, so they cannot drift apart by a few pixels the way eight hand-written copies had */
function rowClose(label){ return '<div class="row end"><button class="btn" onclick="closeModal()">'+(label||'Close')+'</button></div>'; }
/* @route — removes an empty route */
function removeRoute(name){
  name=String(name||'').trim(); if(!name) return;
  if(!ownerGate('🔒 Removing a route is owner-only')) return;
  var on=(DB.customers||[]).filter(function(c){ return String(c.route||'').trim()===name; });
  if(on.length){
    modal('<h2>\u26d4 Still '+on.length+' customer'+(on.length===1?'':'s')+' on "'+esc(name)+'"</h2>'+
      '<p class="help">A route name cannot be removed while anyone is on it \u2014 they would keep the route on their '+
      'record and vanish from every board. Take them off the route first (the \u2715 on each stop sends them back to '+
      'the '+STORES.name(STORES.routeCounter)+' counter).</p>'+
      '<div class="panel">'+on.slice(0,12).map(function(c){ return '<div class="list-item"><div>'+esc(custListLabel(c))+'</div></div>'; }).join('')+
      (on.length>12?('<p class="muted">\u2026and '+(on.length-12)+' more</p>'):'')+'</div>'+rowClose());
    return;
  }
  if(!confirm('Remove the empty route "'+name+'"? No customer is on it.')) return;
  S().routes=(S().routes||[]).filter(function(r){ return String(r||'').trim()!==name; });
  S()._t=hlcNow();
  try{ logEvent('Route removed', name+' \u2014 it had no customers on it'); }catch(e){}
  routeChanged(); saveDB(); toast('Removed the empty route "'+name+'"');
  go('route',{route:(S().routes&&S().routes[0])||''});
}
/* @route — adds a new route by name */
function addRoute(){ askText({title:'🚚 New route', label:'Route name', required:true, ok:'Create'}, function(n){ if(n&&n.trim()){ S().routes=S().routes||[]; if(S().routes.some(function(r){ return String(r||'').trim().toLowerCase()===n.trim().toLowerCase(); })){ toast('There is already a route named '+n.trim()); return; }   S().routes.push(n.trim()); S()._t=hlcNow(); logEvent('Route added', n.trim()); routeChanged(); saveDB(); go('route',{route:n.trim()}); } }); }
/* @route — the next route day */
function nextRouteWed(){ var d=new Date(); while(d.getDay()!==3) d.setDate(d.getDate()+1); return isoLocal(d); }
/* @route — holds a customer's deliveries for next week's run instead of today, logged, and still records a bag picked up */
function routeDeliverNextWeek(cid){ var c=cust(cid); if(!c) return; var ords=routeConfirmOrders(cid); if(!ords.length){ go('driver'); return; }
  var when=(routeWeds(2)[1])||nextRouteWed();
  ords.forEach(function(o){ o.deliverAfter=when; o._t=hlcNow(); });
  try{ if(window.__bagAsk) window.__bagAsk.delete(cid); }catch(_e){}
  logEvent('Delivery → next week', ords.map(function(o){return o.number;}).join(', ')+' → '+fmtDate(when)+' · '+(custListLabel(c))); try{ routeLogAdd('deferred', cid); }catch(_e){}
  var bag=((state.params&&state.params.bag)==='yes');
  saveDB(); toast('📅 '+ords.length+' order'+(ords.length>1?'s':'')+' → deliver '+fmtDate(when));
  if(bag){ routeBag(cid); } else { go('driver'); }
}
/* @route — the address the driver actually navigates to */
function driverAddr(c){ return ((c&&c.address)||'').trim(); }
/* @route — a maps link for an address */
function mapsUrl(addr){ return 'https://maps.google.com/?q='+encodeURIComponent(addr); }
  return { routeStopRows: routeStopRows, routeRenumber: routeRenumber, setStop: setStop, moveStop: moveStop, toggleAlways: toggleAlways, toggleSkipWeek: toggleSkipWeek, requestPickup: requestPickup, clearPickup: clearPickup, removeFromRoute: removeFromRoute, routeWeds: routeWeds, defaultRouteDay: defaultRouteDay, stopOnRun: stopOnRun, stopCarried: stopCarried, routeStandingServed: routeStandingServed, routeCustomersOn: routeCustomersOn, manifestText: manifestText, acctOnHold: acctOnHold, acctOldestUnpaidDays: acctOldestUnpaidDays, arOpenCharges: arOpenCharges, orderIsRoute: orderIsRoute, custIsRoute: custIsRoute, isActive: isActive, orderBags: orderBags, custListLabel: custListLabel, onTheVan: onTheVan, routeLoadCutoff: routeLoadCutoff, todayISO: todayISO, money: money, fmtPhone: fmtPhone, computeTotals: computeTotals, routePromise: routePromise, billCust: billCust, custOnAccount: custOnAccount, routeConfirmOrders: routeConfirmOrders, notRackedDueHTML: notRackedDueHTML, addRoute: addRoute, removeRoute: removeRoute, routeDeliverNextWeek: routeDeliverNextWeek, nextRouteWed: nextRouteWed, driverAddr: driverAddr, mapsUrl: mapsUrl };
}
const SHOP = require('./shop');
const STORES = require('./stores');
const textsM = require('./texts');
const moneyM = require('../aggregates/money');
const ROUTE_FIELDS = ['route', 'stop', 'alwaysPickup', 'needsPickup', 'pickupDate', 'skipPickup', 'routeNotes', 'bagPicked', 'bagOrderId', 'isAccount', 'billTo', 'altVendor'];
/* @route @customer @port */
function v1Cust(c, money) {
  const x = textsM.v1CustFull(c); if (!x) return null;
  ROUTE_FIELDS.forEach(function (k) { if (c[k] != null) x[k] = c[k]; });
  x.stop = c.stop || 0; x.last = c.last || ''; x.first = c.first || ''; x.address = c.address || '';     const ms = Number(c.store); x.mainStore = (c.store == null || c.store === '' || !isFinite(ms)) ? null : ms;
  const a = money && money.customers && money.customers[c.id]; x.balance = a ? a.balance / 100 : 0;
  return x;
}
/* @route @order @port */
function v1Order(o, money) {
  const x = textsM.v1OrderFull(o, money);
  x.createdAt = o.receivedAt || null; x.rackLoc = o.where || '';
  if (o.where === '🧵 Out to Alterations') x.outToAlter = { at: o.altOutAt || 0, via: /· route scan/.test(String(o.whereNote || '')) ? 'route scan' : '' };
  if (o.stopNote) x.stopNote = o.stopNote; if (o.fulfill) x.fulfill = o.fulfill; if (o.deliverAfter) x.deliverAfter = o.deliverAfter;
  if (o.altBackAt) x.altBackAt = o.altBackAt;
  return x;
}
/* @money @ar @report */
function v1Ledger(money) {
  const L = [], fromV1 = function (r) { return !!(r && r.src && /^v1ledger:/.test(r.src)); };
  const offBook = Object.create(null); ((money && money.creditUses) || []).forEach(function (u) { if (!fromV1(u) && !u.ar && u.orderId) offBook[u.custId + '|' + u.orderId] = (offBook[u.custId + '|' + u.orderId] || 0) + u.cents; });
  ((money && money.charges) || []).forEach(function (c) { if (c.voided || !(fromV1(c) || c.onAccount || c.src == null && c.note === undefined)) return; let cents = c.cents; const ob = c.custId + '|' + c.orderId;
    if (!fromV1(c) && c.orderId && offBook[ob]) { const use = Math.min(cents, offBook[ob]); cents -= use; offBook[ob] -= use; }
    if (cents > 0) L.push({ customerId: c.custId, type: 'charge', amount: cents / 100, date: c.at || 0, orderId: c.orderId || '', note: c.note || '' }); });
  ((money && money.payments) || []).forEach(function (p) { if ((!p.voided || p.reversed) && !p.prepay) moneyM.payRows(p).forEach(function (w) { const r = w.row || p; if (moneyM.payRowOnBook(p, w.row)  ) L.push({ customerId: p.custId, type: 'payment', amount: (w.cents - Math.max(0, (r.refunded || 0) - (r.reversed || 0))) / 100, date: p.at || 0, orderId: w.orderId || '', note: r.note || '',
    method: p.method || '', checkNo: p.checkNo || '', payId: p.id || '', rowId: w.id, last4: (p.cp && p.cp.last4) || '' }); }); });
  ((money && money.payments) || []).forEach(function (p) { if (p.reversed > 0  ) moneyM.payRows(p).forEach(function (w) { const r = w.row || p; if (r.reversed > 0) { const rv = { customerId: p.custId, type: 'charge', amount: r.reversed / 100, date: r.reversedAt || p.reversedAt || p.at || 0, orderId: w.orderId || '', note: r.reversedNote || p.reversedNote || '', reversalOf: w.id }; if (!p.voided && !/^check/i.test(p.method || '')) { rv.refund = true; rv.rf = w.id + '~1'; }
    const revs = rv.refund && Array.isArray(r.revs) && r.revs.length && r.revs.reduce(function (t, x) { return t + (x.cents || 0); }, 0) === r.reversed ? r.revs : null;
    if (revs) revs.forEach(function (x, i) { L.push(Object.assign({}, rv, { amount: x.cents / 100, date: x.at || rv.date, note: x.note || rv.note, rf: x.id ? 'rf|' + x.id : w.id + '~' + (i + 1) })); }); else L.push(rv); }         }); });
  ((money && money.creditUses) || []).forEach(function (u) { if (fromV1(u) || u.ar || u.note === undefined || !u.orderId) L.push({ customerId: u.custId, type: 'credit', amount: u.cents / 100, date: u.at || 0, orderId: u.orderId || '', note: u.note || '' }); });
  const offRef = refundsOffBook(money);
  ((money && money.adjustments) || []).forEach(function (a, i) { const cents = a.cents - (offRef[i] || 0); if (cents > 0) L.push({ customerId: a.custId, type: a.kind === 'writeoff' ? 'writeoff' : 'credit', amount: cents / 100, date: a.at || 0, orderId: a.orderId || '', note: a.note || '' }); });
  return L;
}
const REFUNDED = 'refunded — ';
/* @money @ar */
function refundsOffBook(money) {
  const out = [], adj = (money && money.adjustments) || [], left = Object.create(null);
  const take = function (k, want) { const t = Math.min(want, left[k] || 0); if (t > 0) left[k] -= t; return t; }, mine = function (a) { return a.custId + '|' + (a.orderId || ''); };
  ((money && money.payments) || []).forEach(function (p) { if (p.prepay) return; moneyM.payRows(p).forEach(function (w) { const r = w.row || p, back = Math.max(0, (r.refunded || 0) - (r.reversed || 0));
    if (back > 0 && !moneyM.payRowOnBook(p, w.row)) { const k = p.custId + '|' + (w.orderId || ''); left[k] = (left[k] || 0) + back; left[p.custId] = (left[p.custId] || 0) + back; } }); });
  const old = function (a) { return a.offBook == null && !a.src && a.kind !== 'writeoff' && String(a.note || '').indexOf(REFUNDED) === 0; };
  adj.forEach(function (a, i) { if (a.offBook === true && !a.src) { out[i] = a.cents; if (a.kind !== 'rounding') { take(mine(a), a.cents); take(a.custId, a.cents); } } });
  adj.forEach(function (a, i) { if (!old(a)) return; const t = Math.min(a.cents, left[mine(a)] || 0, left[a.custId] || 0); if (t > 0) { take(mine(a), t); take(a.custId, t); out[i] = t; } });
  adj.forEach(function (a, i) { if (!old(a) || (out[i] || 0) >= a.cents) return; const t = take(a.custId, a.cents - (out[i] || 0)); if (t > 0) out[i] = (out[i] || 0) + t; });
  return out;
}
/* @route @fact @port */
function kitFor(book, orders, customers, money, routeLog, ui) {
  const u = ui || {};
  const settings = { stores: Object.keys((book && book.stores) || {}).map(function (k) { const s = book.stores[k]; return { id: Number(s.storeId), name: s.name, tax: s.taxRate }; }) };
  if (book && book.routes) settings.routes = book.routes.slice(); if (book && book.acctHoldDays != null) settings.acctHoldDays = book.acctHoldDays; if (book && book.print) settings.print = book.print;
  if (book && book.holidays) settings.holidays = book.holidays;
  const cs = (customers || []).map(function (c) { return v1Cust(c, money); }), cById = Object.create(null); cs.forEach(function (c) { cById[c.id] = c; });
  const os = (orders || []).map(function (o) { return v1Order(o, money); }), oById = Object.create(null); os.forEach(function (o) { oById[o.id] = o; });
  const DBv = { customers: cs, orders: os, ledger: v1Ledger(money), routeLog: (routeLog || []).slice() };
  const RF = ROUTE_FIELDS.concat(['mainStore']), snap = Object.create(null); cs.forEach(function (c) { if (!c) return; const o = {}; RF.forEach(function (f) { o[f] = c[f] == null ? null : c[f]; }); snap[c.id] = JSON.stringify(o); });
  let routeLine = null, logN = DBv.routeLog.length, routes0 = JSON.stringify(settings.routes || null); const da0 = Object.create(null); os.forEach(function (o) { da0[o.id] = o.deliverAfter || null; });
  const saveDB = function () { const facts = [];
    if (JSON.stringify(settings.routes || null) !== routes0 && Array.isArray(settings.routes)) { facts.push({ type: 'pricebook.settings.set', key: 'settings', payload: { routes: settings.routes.map(function (r) { return String(r).trim().slice(0, 60); }).filter(Boolean).slice(0, 20) } }); if (routeLine) { facts[facts.length - 1].payload.log = routeLine; routeLine = null; }   routes0 = JSON.stringify(settings.routes); }
    cs.forEach(function (c) { if (!c) return; const o = {}; RF.forEach(function (f) { o[f] = c[f] == null ? null : c[f]; }); const now = JSON.stringify(o); if (now === snap[c.id]) return; const was = JSON.parse(snap[c.id]), set = {}; snap[c.id] = now;
      RF.forEach(function (f) { if (JSON.stringify(o[f]) === JSON.stringify(was[f])) return; if (f === 'mainStore') set.store = o[f] == null ? '' : String(o[f]); else if (f === 'stop') set.stop = Number(o[f]) || 0; else if (typeof was[f] === 'boolean' || typeof o[f] === 'boolean') set[f] = !!o[f]; else set[f] = o[f] == null ? '' : o[f]; });
      if (Object.keys(set).length) facts.push({ type: 'customer.edited', key: c.id, payload: { custId: c.id, set: set } }); });
    os.forEach(function (o) { const d = o.deliverAfter || null; if (d !== da0[o.id]) { facts.push({ type: 'order.set', key: o.id, payload: { orderId: o.id, set: { deliverAfter: d } } }); da0[o.id] = d; } });
    DBv.routeLog.slice(logN).forEach(function (e) { const p = { type: e.type, custId: e.custId, route: e.route || '' }; if (e.orderId) p.orderId = e.orderId; facts.push({ type: 'route.logged', key: e.custId, payload: p }); }); logN = DBv.routeLog.length;
    if (facts.length && u.onSave) u.onSave(facts); };
  const k = kit({ S: function () { return settings; }, DB: DBv, cust: function (id) { return cById[id] || null; }, order: function (id) { return oById[id] || null; },
    saveDB: saveDB, go: u.go, toast: u.toast, confirm: u.confirm, document: u.document, logEvent: function (t, d) { if (/^Route (added|removed)$/.test(t)) routeLine = { type: t, detail: String(d || '').slice(0, 300) };     if (u.logEvent) u.logEvent.apply(null, arguments); }, empName: u.empName, custName: u.custName, modal: u.modal, askText: u.askText, ownerGate: u.ownerGate });
  k.custById = cById; k.orderById = oById; k.routes = (book && book.routes && book.routes.length) ? book.routes.slice() : [SHOP.ROUTE.name];
  const aR = k.addRoute, rR = k.removeRoute; k.addRoute = function () { if (!settings.routes) settings.routes = k.routes.slice(); return aR.apply(null, arguments); }; k.removeRoute = function () { if (!settings.routes) settings.routes = k.routes.slice(); return rR.apply(null, arguments); };
  /* @route @customer @admin */
  k.renameRoute = function (name) {
    name = String(name || '').trim(); if (!name || !u.askText) return; if (!(u.ownerGate && u.ownerGate('🔒 Renaming a route is owner-only'))) return;
    const on = function () { return cs.filter(function (c) { return c && String(c.route || '').trim() === name; }); }, say = u.toast || function () {};
    u.askText({ title: '✏️ Rename "' + name + '"', message: on().length + ' customer' + (on().length === 1 ? '' : 's') + ' on it move to the new name with their stop numbers.', label: 'Route name', value: name, required: true, ok: 'Save the new name' }, function (t) {
      const to = String(t || '').trim(), list = (settings.routes || k.routes).slice(); if (!to || to === name) return;
      if (to.length > 60) { say('A route name is up to 60 letters. Nothing was changed.'); return; }
      if (list.some(function (r) { return String(r).trim() !== name && String(r).trim().toLowerCase() === to.toLowerCase(); })) { say('There is already a route called "' + to + '". Nothing was changed.'); return; }
      const who = on(); settings.routes = list.map(function (r) { return String(r).trim() === name ? to : r; }); who.forEach(function (c) { c.route = to; });
      routeLine = { type: 'Route renamed', detail: name + ' ⇒ ' + to + ' · ' + who.length + ' customer' + (who.length === 1 ? '' : 's') + ' moved with it' }; saveDB(); routeLine = null;
      say('✏️ The route is now "' + to + '"'); if (u.go) u.go('route', { route: to }); });
  };
  return k;
}
module.exports = { kit: kit, kitFor: kitFor, v1Cust: v1Cust, v1Order: v1Order, v1Ledger: v1Ledger };
