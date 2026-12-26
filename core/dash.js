'use strict';
function kit(env) {
  var DB = env.DB, S = env.S, state = env.state || { params: {} }, window = env.window || {}, backBar = env.backBar || function (t) { return '<h2>' + t + '</h2>'; }, backupBoxFace = env.backupBoxFace || function () { return '—'; }, modal = env.modal || function () {}, isOwner = env.isOwner || function () { return false; }, can = env.can || function () { return false; };
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @order @report — a date as YYYY-MM-DD in the SHOP’s timezone */
function isoLocal(d){ return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @order @report — today, in the shop’s timezone—the one string every date field, promise date and checklist bucket is keyed on */
function todayISO(){ const d=new Date(); return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @customer — look a customer up by id—the single resolver every screen shares */
function cust(id){
  var c=DB.customers.find(x=>x.id==id);
  if(c && c.mergedInto && c.mergedInto!==id){ var k=DB.customers.find(x=>x.id==c.mergedInto); if(k) return k; }
  return c;
}
/* @customer — a name for a person to read, business first when there is one */
function custName(c){ if(!c) return ''; var nm=((c.first||'')+' '+(c.last||'')).trim(); if(c.isBusiness&&(c.business||'').trim()) return c.business.trim()+(nm?' ('+nm+')':''); return nm; }
/* @customer — the same name sorted for a list—and the reason a business is no longer printed as a bare comma */
function custListLabel(c){ if(!c) return ''; if(c.isBusiness&&(c.business||'').trim()){ var nm=((c.first||'')+' '+(c.last||'')).trim(); return c.business.trim()+(nm?' — '+nm:''); } return (c.last||'')+', '+(c.first||''); }
/* @order — is this order still work in the shop */
function isActive(o){ return o.status!=='PickedUp'&&o.status!=='Void'&&o.status!=='Split'; }
/* @report — did this moment fall on today */
function sameDay(ts){ const d=new Date(ts),n=new Date(); return d.toDateString()===n.toDateString(); }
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
/* @invariant @money — what a loose end is worth */
function looseWorth(o){ var sub=orderSubtotal(o); return Math.round((sub+orderUpchargeTotal(o,sub))*100)/100; }
/* @invariant @render — how long ago a loose end was taken in, in words */
function looseAge(t){ if(!t) return '—'; var a=new Date(t); a.setHours(0,0,0,0); var b=new Date(); b.setHours(0,0,0,0);
  var d=Math.round((b-a)/86400000); return d<=0?'today':(d===1?'yesterday':d+' days ago'); }
/* @invariant @order — the same customer's other tickets from within TWO BUSINESS DAYS of a loose end */
function looseNeighbours(o){
  return (DB.orders||[]).filter(function(x){
    return x && x.id!==o.id && x.customerId===o.customerId && x.status!=='Split' &&
      bizDaysBetween(x.createdAt, o.createdAt) <= LOOSE_MATCH_DAYS && (looseWorth(x)>0.005 || (x.lines||[]).length>0);
  }).sort(function(a,b){ return (a.createdAt||0)-(b.createdAt||0); });
}
var LOOSE_MATCH_DAYS=2, LOOSE_ALERT_DAYS=3;
/* @invariant @order @clock — how many business days lie between two moments' days */
function bizDaysBetween(a, b){ if(!a||!b) return Infinity; var lo=new Date(Math.min(a,b)), hi=new Date(Math.max(a,b)); lo.setHours(0,0,0,0); hi.setHours(0,0,0,0);
  var n=0; for(lo.setDate(lo.getDate()+1); lo<=hi; lo.setDate(lo.getDate()+1)){ if(lo.getDay()!==0 && !isClosedDay(lo)) n++; } return n; }
/* @permission @collections — who may settle money owed */
function canClearCollection(){ return isOwner()||can('reports')||can('drawer'); }
/* @order @invariant — the three classes of clothes taken in with no work recorded */
function looseEnds(){
  var O=DB.orders||[], out={noPrice:[],noCount:[],lostChild:[]};
  var DAY=86400000, now=Date.now();
  O.forEach(function(o){
    if(!o) return;
    if(o.looseOk) return;
    if(o.status==='Split'){
      (o.childOrders||[]).forEach(function(n){
        if(!O.some(function(x){ return x && x.number===n; })) out.lostChild.push({o:o,missing:n});
      });
      return;
    }
    if(!isActive(o)) return;
    var pcs=(o.lines||[]).length;
    if(o.createdAt && bizDaysBetween(o.createdAt, Date.now())<LOOSE_ALERT_DAYS) return;
    if(o.alterations && o.promise && o.promise>=todayISO()) return;
    if(o.kind==='household' && o.promise){ var _hd=new Date(o.promise+'T12:00:00'); _hd.setDate(_hd.getDate()-1); if(isoLocal(_hd)>todayISO()) return; }
    if(pcs===0 && o.manualPriced) return;
    if(o.promise && o.createdAt){ var _lp=new Date(o.createdAt); _lp.setDate(_lp.getDate()+(Number(S().promiseDays)||7)+3); if(o.promise>isoLocal(_lp)){ var _ld=new Date(o.promise+'T12:00:00'); _ld.setDate(_ld.getDate()-1); if(isoLocal(_ld)>todayISO()) return; } }
    if(pcs>0 && looseWorth(o)<=0.005) out.noPrice.push(o);
    else if(pcs===0) out.noCount.push(o);
  });
  var byAge=function(a,b){ return (a.createdAt||0)-(b.createdAt||0); };
  out.noPrice.sort(byAge); out.noCount.sort(byAge);
  out.total=out.noPrice.length+out.noCount.length+out.lostChild.length;
  return out;
}
/* @invariant — how many loose ends there are, zero if working them out fails */
function looseCount(){ try{ return looseEnds().total; }catch(_e){ return 0; } }
/* @invariant @render — one loose end's row */
function looseRow(o){
  var c=cust(o.customerId), nb=looseNeighbours(o);
  var h='<div class="list-item"><div style="flex:1">'+
    '<b>'+esc(c?(custListLabel(c)):'(no customer)')+'</b> <span class="muted">· '+esc(o.number)+'</span><br>'+
    '<span class="muted" style="font-size:12px">'+((o.lines||[]).length)+' piece'+((o.lines||[]).length===1?'':'s')+
      ' · '+esc(o.status)+' · taken in '+looseAge(o.createdAt)+'</span>';
  if(nb.length){
    h+='<div style="font-size:12px;margin-top:4px;color:#1d6f42">↳ same customer, within 2 business days: '+
      nb.map(function(x){ return '<b>'+esc(x.number)+'</b> ('+((x.lines||[]).length)+' pcs · '+esc(x.status)+
        (looseWorth(x)>0.005?' · '+money(looseWorth(x)):'')+' · taken in '+looseAge(x.createdAt)+')'; }).join(' · ')+
      ' — check whether these are the same clothes</div>';
  } else {
    h+='<div style="font-size:12px;margin-top:4px;color:#c0392b">↳ nothing else for this customer within 2 business days — the clothes may be under another name</div>';
  }
  var keep=nb.length?nb.slice().sort(function(a,b){ var la=(a.lines||[]).length, lb=(b.lines||[]).length; if(lb!==la) return lb-la; return looseWorth(b)-looseWorth(a); })[0]:null;
  h+='</div><div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;align-items:center">'+
     '<button class="btn" onclick="routeOrder(\''+o.id+'\')">Open ▸</button>'+
     ((keep&&isOwner())?'<button class="btn" style="background:#1d6f42;color:#fff" onclick="looseMergeAsk(\''+o.id+'\',\''+keep.id+'\')" title="Same clothes — fold this ticket into '+esc(keep.number)+' and void it">🔗 Merge → '+esc(keep.number)+'</button>':'')+
     ((keep&&isOwner())?'<button class="back" style="border-color:#c0392b;color:#c0392b" onclick="voidOrder(\''+o.id+'\')" title="Cancel this ticket (owner PIN)">⛔ Void</button>':'')+
     '<button class="back" onclick="looseClear(\''+o.id+'\')" title="Reviewed — this is known/intentional, remove it from the list">✓ Clear</button>'+
     (c?'<button class="back" onclick="customerCard(\''+c.id+'\')" title="Customer card">👤</button>':'')+'</div></div>';
  return h;
}
/* @render @report — one number tile on the dashboard, tappable when it is given an action */
function box(n,l,onclick){ return '<div class="box"'+(onclick?' style="cursor:pointer" onclick="'+onclick+'"':'')+'><div class="n">'+n+'</div><div class="l">'+l+'</div></div>'; }
/* @screen @admin @report — the numbers at a glance, for somebody who only has a moment */
function adminDash(){
  const open=DB.orders.filter(isActive).length;
  const today=DB.payments.filter(p=>sameDay(p.date)).reduce((a,b)=>a+b.amount,0);
  const ar=DB.customers.reduce((a,c)=>a+(c.balance||0),0);
  return '<div class="kpi">'+
    box(DB.orders.length,'Orders',"go('admin',{tab:'reports'})")+box(open,'Open',"arOpenList()")+box(money(today),'Paid today',"go('admin',{tab:'reports'})")+box(money(ar),'A/R balance',"go('ardash')")+
    box(looseCount(),'🔎 Loose ends',"go('loose')")+
    box('🩹','Errors',"errReport()")+
    box(backupBoxFace(),'💾 Backups',"backupReport()")+
    '</div><p class="help" style="margin-top:14px">Tap any box. Everything here is editable — prices, upcharges, taxes, preferences, employees, permissions, print layouts. Nothing is hard-coded.</p>'+
    '<p class="muted">Price book items: '+DB.prices.length+' · Customers: '+DB.customers.length+' · Stores: '+S().stores.length+'</p>';
}
/* @screen @invariant @order — clothes we cannot account for */
function renderLoose(){
  if(!canClearCollection()) return backBar('🔎 Loose ends')+'<div class="panel"><p>🔒 Owners &amp; managers only.</p></div>';
  var L=looseEnds();
  var h=backBar('🔎 Loose ends — clothes we cannot account for');
  if(!L.total){
    h+='<div class="panel" style="background:#f2f9f4;border:1px solid #b6d8c0"><div style="font-weight:800;font-size:17px">✓ Nothing loose</div>'+
      '<div class="muted" style="font-size:13px;margin-top:3px">Every garment in the shop is attached to a name with work recorded against it, and every drop-off that was split into bags can say where each bag went.</div></div>';
    return h;
  }
  h+='<div class="panel" style="background:#fdf3f2;border:1px solid #e5b6b2"><div style="font-weight:800;font-size:17px">'+L.total+' loose end'+(L.total===1?'':'s')+'</div>'+
    '<div class="muted" style="font-size:13px;margin-top:3px">A ticket exists under a name with no work recorded against it. Either those clothes were never processed — or they were processed <b>under someone else\'s name</b>. Each row shows that customer\'s other orders from within 2 business days ('+STORES.plantName+'\'s intake is often detailed in '+STORES.name(STORES.routeCounter)+' the next day), because that neighbour is usually where the clothes actually went.</div></div>';
  if(L.noPrice.length){
    h+='<div class="panel"><div style="font-weight:800;margin-bottom:2px">💵 Taken in, never priced ('+L.noPrice.length+')</div>'+
      '<p class="help" style="margin:0 0 8px">Pieces were counted onto a ticket and nothing was ever charged. Price it, or void it if the work was done on the order beside it.</p>';
    L.noPrice.forEach(function(o){ h+=looseRow(o); });
    h+='</div>';
  }
  if(L.noCount.length){
    h+='<div class="panel"><div style="font-weight:800;margin-bottom:2px">📦 Taken in, nothing counted ('+L.noCount.length+')</div>'+
      '<p class="help" style="margin:0 0 8px">A ticket was started more than 2 business days ago and not one piece was ever recorded on it.</p>';
    L.noCount.forEach(function(o){ h+=looseRow(o); });
    h+='</div>';
  }
  if(L.lostChild.length){
    h+='<div class="panel"><div style="font-weight:800;margin-bottom:2px">🔗 A drop-off naming a bag we do not have ('+L.lostChild.length+')</div>'+
      '<p class="help" style="margin:0 0 8px">This order was split into bags and one of those bags is not in the system. Those pieces have no record at all — this is the most serious row on the page.</p>';
    L.lostChild.forEach(function(x){
      var c=cust(x.o.customerId);
      h+='<div class="list-item"><div style="flex:1"><b>'+esc(c?(custListLabel(c)):'(no customer)')+'</b> <span class="muted">· '+esc(x.o.number)+'</span><br>'+
        '<span class="muted" style="font-size:12px">names bag <b>'+esc(x.missing)+'</b>, which is not in the system</span></div>'+
        '<div style="white-space:nowrap"><button class="btn" onclick="routeOrder(\''+x.o.id+'\')">Open ▸</button></div></div>';
    });
    h+='</div>';
  }
  h+='<p class="help">This list is empty when the shop is clean. It is worth reading whenever a customer says a garment is missing: the answer is usually a name on this page.</p>';
  return h;
}
/* @order @render — the coloured badge for an order’s status, and the one place Split is written out as "Split into bags"—a bare status a customer would otherwise read as an error */
function statusPill(s){ const m={Received:'rec',Detailed:'det',Assembled:'asm',Racked:'rack',Ready:'ready',PickedUp:'done',Void:'void',Split:'done'}; return '<span class="pill '+(m[s]||'rec')+'">'+(s==='Split'?'Split into bags':s)+'</span>'; }
/* @render — the Close footer almost every dialog ends with—one definition, so they cannot drift apart by a few pixels the way eight hand-written copies had */
function rowClose(label){ return '<div class="row end"><button class="btn" onclick="closeModal()">'+(label||'Close')+'</button></div>'; }
/* @order @report — every order still open in the shop, newest first */
function arOpenList(){ const list=DB.orders.filter(isActive).slice().reverse(); let h='<h2>📋 Open orders ('+list.length+')</h2>'; if(!list.length) h+='<p class="muted">None.</p>'; else { h+='<table><tr><th>Order</th><th>Customer</th><th>Promise</th><th>Status</th></tr>'; list.slice(0,120).forEach(o=>{ const c=cust(o.customerId); h+='<tr><td><b>'+o.number+'</b></td><td>'+(c?esc(c.last+', '+c.first):'')+'</td><td>'+esc(o.promise?require('./usdates').usDay(o.promise):'—')+'</td><td>'+statusPill(o.status)+'</td></tr>'; }); h+='</table>'; } h+=rowClose(); modal(h); }
  return { adminDash: adminDash, looseEnds: looseEnds, looseCount: looseCount, renderLoose: renderLoose, arOpenList: arOpenList, bizDaysBetween: bizDaysBetween };
}
const STORES = require('./stores');
const routeM = require('./route'), reportsM = require('./reports'), adminM = require('./admin');
const byId = function (a, b) { const x = String(a && a.id), y = String(b && b.id); return x < y ? -1 : (x > y ? 1 : 0); };
/* @order @port */
function v1DashOrder(o, money, numOf) {
  const x = routeM.v1Order(o, money);
  x.kind = o.kind || ''; x.alterations = !!o.alterations; if (o.looseOk) x.looseOk = o.looseOk;
  if (!(o.lines || []).length && (o.adjustments || []).some(function (a) { return a.basis === 'manual' && (a.cents || 0) > 0; })) x.manualPriced = true;
  if (o.status === 'split') x.childOrders = o.childNumbers ? o.childNumbers.slice() : (o.childOrders && o.childOrders.length ? o.childOrders : (o.splitInto || [])).map(function (id) { return numOf[id] || id; });
  return x;
}
/* @admin @screen */
function kitFor(v, till, ctx) {
  const c0 = ctx || {}, book = v.pricebook || {}, numOf = Object.create(null); (v.orders || []).forEach(function (o) { numOf[o.id] = o.number; });
  const os = (v.orders || []).map(function (o) { return v1DashOrder(o, v.money, numOf); }).sort(byId), oById = Object.create(null); os.forEach(function (o) { oById[o.id] = o; });
  const settings = { stores: Object.keys(book.stores || {}).map(function (id) { return adminM.v1Store(book.stores[id]); }), holidays: book.holidays || null, promiseDays: book.promiseDays };
  const k = kit({ DB: { orders: os, payments: reportsM.v1Payments(till, v.money, oById).slice().sort(byId), customers: (v.customers || []).map(function (c) { return routeM.v1Cust(c, v.money); }).filter(Boolean).sort(byId), prices: (book.items || []).map(function (i) { return { id: i.itemId, name: i.name }; }) },
    S: function () { return settings; }, window: c0.window, isOwner: c0.isOwner, can: c0.can, modal: c0.modal, backupBoxFace: c0.backupBoxFace });
  k.orderById = oById; return k;
}
module.exports = { kit: kit, kitFor: kitFor, v1DashOrder: v1DashOrder };
