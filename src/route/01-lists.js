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
