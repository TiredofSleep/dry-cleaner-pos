'use strict';
function kit(env) {
  var DB = env.DB, state = env.state || { params: {} }, S = env.S, window = env.window || {}, document = env.document, val = env.val, alert = env.alert || function () {}, toast = env.toast || function () {}, homeStore = env.homeStore, xStoreAsk = env.xStoreAsk || function () {}, genOrderNumber = env.genOrderNumber, uid = env.uid, saveDB = function () {}, logEvent = function () {}, custNotify = env.custNotify || function () { return { sent: false, reason: 'texts are sent by the hub' }; }, receiptText = function () { return ''; }, modal = function () {};
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @order @report — a date as YYYY-MM-DD in the SHOP’s timezone */
function isoLocal(d){ return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @order @report — today, in the shop’s timezone—the one string every date field, promise date and checklist bucket is keyed on */
function todayISO(){ const d=new Date(); return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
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
/* @order — the next day the shop is actually open, skipping holidays and closures */
function nextOpenDay(d){ d=new Date(d); var g=0; while(isClosedDay(d) && g++<20){ d.setDate(d.getDate()+1); } return d; }
/* @order — is this a day the plant cleans */
function isProcessingDay(d){ d=new Date(d); var g=d.getDay(); return (S().plantDays||STORES.plantDays).indexOf(g)>=0 && !isClosedDay(d); }
/* @order — the next day the plant cleans after this one */
function nextProcessingDay(d){ d=new Date(d); var g=0; do { d.setDate(d.getDate()+1); } while(!isProcessingDay(d) && g++<30); return d; }
/* @payroll @render — a date with its weekday, so a punch can be checked against memory */
function fmtDayDate(s){ try{ var d=new Date(String(s)+'T12:00:00'); return d.toLocaleDateString([], {weekday:'long', month:'short', day:'numeric'}); }catch(e){ return s; } }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @store — is this the plant */
function isPlantStore(storeId){ var s=storeById(storeId); return STORES.isPlant(storeId,s&&s.name); }
var HS_RUSH_READY=SHOP.RUSH_READY;
/* @order — the next date after this one that falls on the given weekday */
function nextWeekday(d, dow){ d=new Date(d); do { d.setDate(d.getDate()+1); } while(d.getDay()!==dow); return d; }
/* @order — when a rush order can really be ready, which differs by store */
function rushReady(storeId){ var today=new Date(); if(isPlantStore(storeId)){ var _pd=nextProcessingDay(today); for(var _n=1;_n<(S().rushPlantDays||1);_n++) _pd=nextProcessingDay(_pd); return _pd; } return nextOpenDay(nextWeekday(today, HS_RUSH_READY[today.getDay()])); }
var PLANT_CLOSED_DOW=STORES.plantClosed;
var STORE_CLOSED_DOW=STORES.closedById;
/* @order @store — the weekdays THIS store is closed for pickup */
function storeClosedDow(storeId){ var _s=storeById(storeId); if(_s&&Array.isArray(_s.closed)) return _s.closed;     if(isPlantStore(storeId)) return PLANT_CLOSED_DOW; return STORE_CLOSED_DOW[storeId]||[]; }
/* @order @store — is this store closed on this date, for ANY reason */
function isStoreClosedDay(d,storeId){ d=new Date(d); return isClosedDay(d) || storeClosedDow(storeId).indexOf(d.getDay())>=0; }
/* @order @store — the default promise */
function promiseDefault(storeId){ var d=new Date(); d.setDate(d.getDate()+(S().promiseDays==null?7:S().promiseDays)); return promiseOpenISO(holidayDueFloor(isoLocal(d),storeId), storeId); }
/* @order @store — no promise may land on a day the shop is closed */
function promiseClosedName(iso,storeId){ if(!iso) return ''; var d=new Date(iso+'T12:00:00');
  if(isClosedDay(d)){ var hs=holidaysForYear(d.getFullYear()); for(var i=0;i<hs.length;i++){ if(hs[i].d.getMonth()===d.getMonth()&&hs[i].d.getDate()===d.getDate()) return hs[i].name; } var _hc=holidayClosedOn(d); return (_hc&&_hc.name)||'a closed day'; }
  if(storeClosedDow(storeId).indexOf(d.getDay())>=0){ var _wd=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][d.getDay()]; var _s=storeById(storeId); return _wd+' ('+((_s&&_s.name)||'the shop')+' is closed)'; }
  return ''; }
/* @order @store — the same ISO date if the store is open that day, else the next open day */
function promiseOpenISO(iso,storeId){ if(!iso) return iso; var d=new Date(iso+'T12:00:00'); var g=0; while(isStoreClosedDay(d,storeId) && g++<20){ d.setDate(d.getDate()+1); } return isoLocal(d); }
/* @order — the promise date for alterations */
function alterationsPromise(storeId){ var d=new Date(); d.setDate(d.getDate()+1); while(d.getDay()!==3) d.setDate(d.getDate()+1); d.setDate(d.getDate()+7); d.setDate(d.getDate()+2); var _f=holidayDueFloor(isoLocal(d),storeId,true); if(_f!==isoLocal(d)) d=new Date(_f+'T12:00:00'); return isoLocal(nextOpenDay(d)); }
/* @route — the next route day */
function nextRouteWed(){ var d=new Date(); while(d.getDay()!==3) d.setDate(d.getDate()+1); return isoLocal(d); }
/* @route @order — the promise date for route work */
function routePromise(storeId){ var d=new Date(); d.setDate(d.getDate()+(S().promiseDays==null?7:S().promiseDays)); var _f=holidayDueFloor(isoLocal(d),storeId); if(_f!==isoLocal(d)) d=new Date(_f+'T12:00:00'); while(d.getDay()!==3) d.setDate(d.getDate()+1); var _g=0; while(isClosedDay(d) && _g++<60) d.setDate(d.getDate()+7); return isoLocal(d); }
/* @route — any date moved to that day or the next Wednesday, the route day */
function snapToWed(iso){ var d=new Date((iso||'')+'T00:00:00'); if(isNaN(d)) d=new Date(nextRouteWed()+'T00:00:00'); while(d.getDay()!==3) d.setDate(d.getDate()+1); var g=0; while(isClosedDay(d) && g++<60) d.setDate(d.getDate()+7); return isoLocal(d); }
/* @route @customer — is this a route customer */
function custIsRoute(c){ return !!(c && c.route && String(c.route).trim()); }
/* @customer — look a customer up by id—the single resolver every screen shares */
function cust(id){
  var c=DB.customers.find(x=>x.id==id);
  if(c && c.mergedInto && c.mergedInto!==id){ var k=DB.customers.find(x=>x.id==c.mergedInto); if(k) return k; }
  return c;
}
/* @price — is this price-book record retired—marked, never deleted */
function isRetired(r){ return !!(r && r.retired); }
/* @price — the upcharges still in use—retired ones stay on old orders but are not offered again */
function activeUpcharges(){ return (DB.upcharges||[]).filter(function(u){ return !isRetired(u); }); }
/* @price @detail — the LIVE order-level upcharge of that name */
function liveOrderUp(name){ return activeUpcharges().find(u=>u.level==='order'&&u.name===name)||null; }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @sms @customer — the name used inside a text message */
function smsGreetName(c){ if(!c) return '';
  return String(c.first||'').trim() || String(c.business||'').trim() || String(c.last||'').trim(); }
/* @sms @render — the drop-off text */
function smsDropoffBody(c, orders){ var pc=0, wf=false; (orders||[]).forEach(function(o){ if(o.kind==='washfold'||o.kind==='express') { if(o.kind==='washfold') wf=true; } else pc+=(o.pieceCount||0); }); var items=[]; if(pc>0) items.push(pc+' item'+(pc>1?'s':'')); if(wf) items.push('wash & fold'); var promise=(orders&&orders[0]&&orders[0].promise)||promiseDefault(orders&&orders[0]&&orders[0].storeId); var _w=TW.own(S(),'dropoff'); if(_w) return TW.fill(_w,{name:smsGreetName(c),items:items.join(' + ')||'your items',day:require('./usdates').usDay(promise)});   return SHOP.NAME+': Got it, '+smsGreetName(c)+'! We received '+(items.join(' + ')||'your items')+'. Expected ready by '+require('./usdates').usDay(promise)+'. We\'ll text you when they\'re done - thank you! Reply STOP to opt out.'; }
/* @sms @render — the rush text */
function smsRushBody(c, orders){ var o=orders&&orders[0]; var storeId=o?o.storeId:state.store; var promise=(o&&o.promise)||isoLocal(rushReady(storeId)); var when=isPlantStore(storeId)?((SHOP.RUSH_BY?'by '+SHOP.RUSH_BY+' ':'')+'on '+fmtDayDate(promise)):('when we open on '+fmtDayDate(promise));     var _w=TW.own(S(),'rush'); if(_w) return TW.fill(_w,{name:smsGreetName(c),when:when});   return SHOP.NAME+': Got your RUSH order, '+smsGreetName(c)+'! We\'ll have it ready '+when+'. Thank you!'; }
/* @quick @order — redraw the promise date when the store or the service changes under it */
function updatePromise(){ const el=document.getElementById('qpd'); if(!el) return; var c=cust(state.params.cid); var _store=(c&&c.mainStore)||state.store;
  const _ctr=(document.getElementById('qcounter')||{}).checked;
  if(c&&custIsRoute(c)&&_ctr) _store=homeStore();
  if(c&&custIsRoute(c)&&!_ctr){ var _rp=routePromise(_store); const _ra=document.getElementById('qalt'); if(_ra&&_ra.checked){ var _rf=holidayDueFloor(_rp,_store,true); if(_rf!==_rp) _rp=snapToWed(_rf); } el.value=_rp; return; }    
  const a=document.getElementById('qalt'); if(a&&a.checked){ el.value=alterationsPromise(_store); return; }
  const r=document.getElementById('qrush'); if((r&&r.checked) || (c&&c.noRushCharge)){ el.value=promiseOpenISO(isoLocal(rushReady(_store)),_store); return; }
  el.value=promiseDefault(_store); }
/* @intake @order @quick — a ticket from the counter */
function createOrder(cid){
  const c=cust(cid);
  const atCounter=custIsRoute(c) && !!(document.getElementById('qcounter')||{}).checked;
  if(!atCounter && !(c && c.mainStore)){ alert('🏪 This customer has no main store — open their card, pick their store and Save, then take it in'); return; }
  var _ms=storeById(atCounter?homeStore():c.mainStore); if(_ms&&_ms.retired){ alert('🏪 '+_ms.name+' is closed — '+(atCounter?'this tablet is still set to it: pick its store in Settings':'open their card, pick the store they use now and Save, then take it in')); return; }
  let ostore=atCounter?homeStore():c.mainStore;
  if(window.__xStorePick && window.__xStorePick.cid===cid){ ostore=window.__xStorePick.store; window.__xStorePick=null; }
  else if(STORES.isCounter(ostore) && STORES.isCounter(homeStore()) && ostore!==homeStore()){ xStoreAsk(cid, ostore, createOrder); return; }
  const press=Math.max(0,Number(val('qpress'))||0);
  const hh=Math.max(0,Number(val('qhh'))||0);
  let wf=Math.max(0,Number(val('qwf'))||0); if(wf>1) wf=1;
  if(press+hh+wf<=0){ alert('Enter a quantity:  1 = Press · 2 = Household · 3 = Wash & Fold'); return; }
  const rushEl=document.getElementById('qrush'); const isRush=(!!(rushEl&&rushEl.checked) || !!(c&&c.noRushCharge)) && (!custIsRoute(c) || atCounter);
  const altEl=document.getElementById('qalt'); const isAlt=!!(altEl&&altEl.checked);
  const isHappy=(custIsRoute(c) && !atCounter);
  let promise=val('qpd')||promiseDefault(ostore);
  if(promise < todayISO()){ promise=promiseDefault(ostore); toast('📅 That date is already past — promised '+fmtDayDate(promise)+' instead'); }
  { const _hn=promiseClosedName(promise,ostore); if(_hn){ promise=promiseOpenISO(promise,ostore); toast('📅 '+_hn+' — promised '+fmtDayDate(promise)+' instead'); } }
  if(custIsRoute(c) && !atCounter) promise=snapToWed(promise);
  else if(c && c.noRushCharge && !isAlt) promise=promiseOpenISO(isoLocal(rushReady(ostore)),ostore);
  const comments=val('qcm');
  const created=[];
  function mk(kind,count,label){
    const num=genOrderNumber(ostore);
    const lines=[]; for(let i=0;i<count;i++) lines.push({id:uid(),priceId:null,desc:'',upcharges:[],price:0,assembled:false,bag:null});
    const o={id:uid(),number:num,customerId:cid,storeId:ostore,rungStore:homeStore(),status:'Received',kind:kind,pieceCount:count,quickCount:count,fulfill:(custIsRoute(c)?(atCounter?'counter':'route'):undefined),
      pressType:label,promise:promise,comments:comments,orderUpcharges:[],splits:[],paymentStatus:'unpaid',rackLoc:'',rush:isRush,alterations:isAlt,happyBag:(isHappy&&kind!=='washfold'),createdAt:Date.now(),lines:lines};
    if(isRush && !c.noRushCharge){ const ru=liveOrderUp('Rush'); if(ru) o.orderUpcharges.push({id:ru.id,name:ru.name,basis:ru.basis,amt:ru.amount,reason:'Rush'}); }
    DB.orders.push(o); created.push(o); return o;
  }
  if(press>0) mk('press',press,'Press');
  if(hh>0) mk('household',hh,'Household');
  if(wf>0){
    const wfItem=DB.prices.find(p=>p.rack==='manual'); const o=mk('washfold',1,'Wash & Fold');
    o.lines=[{id:uid(),priceId:wfItem?wfItem.id:null,desc:'Wash & Fold — weigh at detail',upcharges:[],price:0,assembled:false,bag:null,wf:true}];
  }
  saveDB();
  logEvent('Quick', created.map(o=>o.number+' ('+(o.kind==='washfold'?'W&F':o.pieceCount+'pc')+')').join(', ')+(isRush?' RUSH':'')+(isAlt?' ✂ALT':''));
  var _nt={sent:false,reason:'no customer'}; if(c){ var _rush=(isRush&&!isAlt); _nt=custNotify(c, _rush?'dropoff-rush':'dropoff', _rush?smsRushBody(c,created):smsDropoffBody(c,created), {custId:cid}); }
  if(window.__quickKey){ document.removeEventListener('keydown',window.__quickKey); window.__quickKey=null; }
  const shopT=created.map(o=>receiptText(o,c,null,true)).join('\n\n- - - - - - - - - - - -\n\n');
  let h='<div style="text-align:center"><div style="font-size:38px">✅</div><h2>'+(isRush?'⚡ RUSH · ':'')+(isAlt?'✂ ALTERATIONS · ':'')+created.length+' ticket'+(created.length>1?'s':'')+' created</h2>'+
    '<p class="muted">'+created.map(o=>o.number+' ('+o.kind+')').join(' · ')+'</p>'+
    '<p>📲 '+(_nt.sent?('Text sent to '+esc(c.first)+' '+esc(c.last)):('No text — '+esc(_nt.reason)))+'</p></div>'+
    '<div class="muted" style="text-align:center;font-size:11px">— our copy (goes in the bag) —</div><div class="receipt">'+esc(shopT)+'</div>'+
    '<div class="row" style="justify-content:center;margin-top:12px;flex-wrap:wrap">'+
      '<button class="btn" onclick="quickFinish([\''+created.map(o=>o.id).join("','")+'\'],true)">🧾 Customer copy + bags</button>'+
      '<button class="btn green big" onclick="quickFinish([\''+created.map(o=>o.id).join("','")+'\'],false)">✅ Finished — print bags</button></div>';
  modal(h);
}
  return { isoLocal: isoLocal, todayISO: todayISO, holidaysForYear: holidaysForYear, isClosedDay: isClosedDay, nextOpenDay: nextOpenDay, isProcessingDay: isProcessingDay, nextProcessingDay: nextProcessingDay, isPlantStore: isPlantStore, rushReady: rushReady, storeClosedDow: storeClosedDow, isStoreClosedDay: isStoreClosedDay, promiseDefault: promiseDefault, promiseClosedName: promiseClosedName, promiseOpenISO: promiseOpenISO, alterationsPromise: alterationsPromise, routePromise: routePromise, snapToWed: snapToWed, custIsRoute: custIsRoute, fmtDayDate: fmtDayDate, smsDropoffBody: smsDropoffBody, smsRushBody: smsRushBody, updatePromise: updatePromise, createOrder: createOrder, liveOrderUp: liveOrderUp };
}
const SHOP = require('./shop');
const STORES = require('./stores');
const adminM = require('./admin'), printM = require('./print');
const TW = require('./textwords');
/* @customer @quick @port */
function v1QuickCust(c) {
  if (!c) return null;
  const x = printM.v1Cust(c), n = Number(c.store);
  x.mainStore = (c.store == null || c.store === '' || !isFinite(n)) ? null : n; x.noRushCharge = !!c.noRushCharge; x.route = c.route || '';
  if (c.mergedInto) x.mergedInto = c.mergedInto;
  return x;
}
/* @intake @quick @order @port */
function kitFor(book, customers, ctx) {
  const b = book || {}, c0 = ctx || {};
  const settings = { stores: Object.keys(b.stores || {}).map(function (k) { return adminM.v1Store(b.stores[k]); }), promiseDays: b.promiseDays == null ? 7 : b.promiseDays, holidays: b.holidays || null, plantDays: b.plantDays || null, rushPlantDays: b.rushPlantDays, textWords: b.textWords || null   };
  const DB = { customers: (customers || []).map(v1QuickCust).filter(Boolean), orders: [], upcharges: (b.upcharges || []).filter(function (u) { return !u.retired; }).map(adminM.v1Up),
    prices: (b.items || []).filter(function (i) { return !i.retired; }).map(adminM.v1Item) };
  const els = {}, vals = {}, state = { params: {}, store: Number(c0.store || 1) }, w = c0.window || {}, out = { ask: null, refused: null, notes: [], notify: null };
  const ticks = function (f) { els.qrush = { checked: !!f.rush }; els.qalt = { checked: !!f.alt }; els.qcounter = { checked: !!f.counter }; };
  const k = kit({ DB: DB, state: state, S: function () { return settings; }, window: w, document: { getElementById: function (id) { return els[id] || null; }, removeEventListener: function () {} },
    val: function (id) { return vals[id] == null ? '' : String(vals[id]); }, alert: function (m) { out.refused = String(m); }, toast: function (m) { out.notes.push(String(m)); },
    homeStore: function () { return state.store; }, xStoreAsk: function (cid, st) { out.ask = { store: st }; },
    genOrderNumber: function (sid) { return c0.number(sid); }, uid: function () { return c0.uid(); },
    custNotify: function (c, kind, body, opts) { out.notify = { kind: kind, body: body, custId: (opts && opts.custId) || (c && c.id) || '' }; return { sent: false, reason: 'the texting gate decides (core/texts.js)' }; } });
  k.promiseFor = function (cid, f) { state.params.cid = cid; els.qpd = { value: '' }; ticks(f || {}); k.updatePromise(); return els.qpd.value; };
  k.take = function (cid, f, pickStore) {
    DB.orders.length = 0; out.ask = null; out.refused = null; out.notes = []; out.notify = null; ticks(f || {});
    vals.qpress = f.press || 0; vals.qhh = f.hh || 0; vals.qwf = f.wf || 0; vals.qpd = f.promise || ''; vals.qcm = f.comment || '';
    w.__xStorePick = pickStore != null ? { cid: cid, store: Number(pickStore) } : null;
    k.createOrder(cid);
    return { orders: DB.orders.slice(), ask: out.ask, refused: out.refused, notes: out.notes.slice(), notify: out.notify };
  };
  k.formDefaults = function (cid) { const c = DB.customers.filter(function (x) { return x.id === cid; })[0]; return k.custIsRoute(c) ? { counter: true } : {}; };
  return k;
}
module.exports = { kit: kit, kitFor: kitFor, v1QuickCust: v1QuickCust };
