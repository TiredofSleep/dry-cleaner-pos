'use strict';
function kit(env) {
  var DB = env.DB || { orders: [], customers: [] }, S = env.S, state = env.state || { screen: '', params: {} }, order = env.order || function () { return null; }, cust = env.cust || function () { return null; }, toast = env.toast || function () {}, closeModal = env.closeModal || function () {}, go = env.go || function () {}, saveDB = env.saveDB || function () {}, logEvent = env.logEvent || function () {}, hlcNow = function () { return 0; };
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
/* @payroll @render — a date with its weekday, so a punch can be checked against memory */
function fmtDayDate(s){ try{ var d=new Date(String(s)+'T12:00:00'); return d.toLocaleDateString([], {weekday:'long', month:'short', day:'numeric'}); }catch(e){ return s; } }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @store — is this the plant */
function isPlantStore(storeId){ var s=storeById(storeId); return STORES.isPlant(storeId,s&&s.name); }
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
/* @order @store @print */
function holidayNamesIn(fromIso,backIso,storeId){ var out=[], d=new Date(String(fromIso)+'T12:00:00'), g=0; if(isNaN(d)) return out; while(isoLocal(d)<String(backIso||'') && g++<400){ if(isClosedDay(d)){ var nm=promiseClosedName(isoLocal(d),storeId); if(nm && nm!=='a closed day' && out.indexOf(nm)<0) out.push(nm); } d.setDate(d.getDate()+1); } return out; }
/* @order @store @print */
function closedRun(fromIso,storeId){ var d=new Date(String(fromIso)+'T12:00:00'), g=0; if(isNaN(d)) return null; while(!isClosedDay(d) && g++<400) d.setDate(d.getDate()+1); if(!isClosedDay(d)) return null;
  var first=isoLocal(d), last=first, h=0; while(isStoreClosedDay(d,storeId) && h++<60){ last=isoLocal(d); d.setDate(d.getDate()+1); } return { first:first, last:last, back:isoLocal(d), names:holidayNamesIn(first,isoLocal(d),storeId) }; }
/* @route — the next route day */
function nextRouteWed(){ var d=new Date(); while(d.getDay()!==3) d.setDate(d.getDate()+1); return isoLocal(d); }
/* @route — any date moved to that day or the next Wednesday, the route's day */
function snapToWed(iso){ var d=new Date((iso||'')+'T00:00:00'); if(isNaN(d)) d=new Date(nextRouteWed()+'T00:00:00'); while(d.getDay()!==3) d.setDate(d.getDate()+1); var g=0; while(isClosedDay(d) && g++<60) d.setDate(d.getDate()+7); return isoLocal(d); }
/* @route @customer — is this a route customer */
function custIsRoute(c){ return !!(c && c.route && String(c.route).trim()); }
/* @route @order — does THIS ORDER leave on the van? The order's own o.fulfill */
function orderIsRoute(o){ if(!o) return false; if(o.fulfill==='counter') return false; if(o.fulfill==='route') return true; return custIsRoute(cust(o.customerId)||{}); }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @route @order — four Wednesday chips that re-promise a route order */
function routeWedButtons(oid,stay){ var o=order(oid); if(!o) return ''; var d=new Date(); while(d.getDay()!==3) d.setDate(d.getDate()+1); var out=[]; for(var i=0;out.length<4 && i<64;i++){ if(!isClosedDay(d)){ var iso=isoLocal(d); out.push('<button class="'+(o.promise===iso?'btn green':'back')+'" onclick="setDetailPromise(\''+oid+'\',\''+iso+'\''+(stay?',1':'')+')">'+(i===0?'This Wed · ':'')+fmtDayDate(iso)+'</button>'); } d.setDate(d.getDate()+7); } return out.join(' '); }
/* @order — `stay` */
function setDetailPromise(oid,v,stay){ var o=order(oid); if(!o) return; v=(v||'').trim(); if(!v) return; var c=cust(o.customerId)||{};
  if(v < todayISO()){ v=promiseDefault(o.storeId); toast('📅 That date is already past — set to '+fmtDayDate(v)+' instead'); }
  if(orderIsRoute(o)){ var snapped=snapToWed(v); if(snapped!==v){ var _w=new Date(v+'T12:00:00'), _g=0; while(!isNaN(_w) && _w.getDay()!==3 && _g++<7) _w.setDate(_w.getDate()+1); var _wi=isNaN(_w)?'':isoLocal(_w); toast((_wi && _wi!==snapped) ? '📅 '+promiseClosedName(_wi,o.storeId)+' ('+fmtDayDate(_wi)+') — the route delivers '+fmtDayDate(snapped)+' instead' : '🚚 The route only delivers Wednesdays — set to '+fmtDayDate(snapped)); } v=snapped; }
  else { var _hn=promiseClosedName(v,o.storeId); if(_hn){ v=promiseOpenISO(v,o.storeId); toast('📅 '+_hn+' — promised '+fmtDayDate(v)+' instead'); } }
  var _was=o.promise||''; o.promise=v; o._t=hlcNow(); saveDB(); logEvent('Promise changed', o.number+' → '+v+(_was&&_was!==v?' (was '+_was+')':''));
  if(stay){ try{ closeModal(); }catch(e){} toast('📆 '+o.number+' → '+fmtDayDate(v)); go(state.screen||'route', state.params||{}); return; }
  go('detail',{orderId:oid}); }
/* @order @detail @render — Detail's promise box */
function detailPromiseBox(o,c){
  var _isRoute=custIsRoute(c);
  return '<div style="background:#f6f9fd;border:1px solid #cdd8e6;border-radius:8px;padding:8px 10px;margin:6px 0"><div class="row" style="align-items:center;gap:8px;flex-wrap:wrap"><b>📅 Promise / ready</b>'+
    '<input id="dpromise" type="date" value="'+esc(o.promise||'')+'" onchange="setDetailPromise(\''+o.id+'\',this.value)" style="font-size:15px;padding:6px">'+
    '<span class="muted" style="font-size:13px">'+(o.promise?esc(fmtDayDate(o.promise)):'no date yet')+'</span>'+
    (_isRoute?' <span class="pill asm">🚚 Route delivers Wednesdays</span>':'')+'</div>'+
    (_isRoute?'<div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">'+routeWedButtons(o.id)+'</div>':'')+'</div>';
}
/* @order @render — the words above the order's promise dialog */
function orderPromiseHelp(o,rt,oid){
  return '<p class="help">Promised now: <b>'+(o.promise?esc(fmtDayDate(o.promise)):'none set')+'</b>. '+(rt?'Route orders deliver on Wednesdays, so any date lands on the Wednesday on or after it.':'A day the store is closed rolls to the next day it is open.')+' The change is logged.</p>'+
    (rt?'<div class="row" style="flex-wrap:wrap;gap:6px;margin:6px 0 10px">'+routeWedButtons(oid,1)+'</div>':'');
}
  return { todayISO: todayISO, fmtDayDate: fmtDayDate, promiseDefault: promiseDefault, promiseClosedName: promiseClosedName, promiseOpenISO: promiseOpenISO, snapToWed: snapToWed, custIsRoute: custIsRoute, orderIsRoute: orderIsRoute, routeWedButtons: routeWedButtons, setDetailPromise: setDetailPromise, detailPromiseBox: detailPromiseBox, orderPromiseHelp: orderPromiseHelp, closedRun: closedRun, holidayNamesIn: holidayNamesIn };
}
const STORES = require('./stores');
const adminM = require('./admin');
/* @order @port — an order as the promise rules read it */
function v1PdOrder(o) { const x = { id: o.id, number: o.number || '', customerId: o.custId, storeId: Number(o.store) || 1, promise: o.promise || '' }; if (o.fulfill) x.fulfill = o.fulfill; return x; }
/* @customer @route @port — a customer as the promise rules read one */
function v1PdCust(c) { return c ? { id: c.id, first: c.first || '', last: c.last || '', route: c.route || '' } : null; }
let bare0 = null;
/* @order — today in the station's own calendar, the earliest date a promise box offers */
function today() { return (bare0 || (bare0 = kit({ S: function () { return { stores: [] }; } }))).todayISO(); }
/* @order @route @port */
function kitFor(v, ctx) {
  const c0 = ctx || {}, b = (v && v.pricebook) || {};
  const settings = { stores: Object.keys(b.stores || {}).map(function (k) { return adminM.v1Store(b.stores[k]); }).filter(Boolean), promiseDays: b.promiseDays == null ? 7 : b.promiseDays, holidays: b.holidays || null };
  const orders = (v && v.orders) || [], customers = (v && v.customers) || [], seen = Object.create(null);
  const order = function (id) { if (seen[id]) return seen[id].o; const o2 = orders.filter(function (o) { return o.id === id; })[0]; if (!o2 || o2.voided) return null; const x = v1PdOrder(o2); seen[id] = { o: x, was: x.promise }; return x; };
  const cust = function (id) { return v1PdCust(customers.filter(function (c) { return c.id === id; })[0]); };
  let said = null, typed = '';
  const saveDB = function () { Object.keys(seen).forEach(function (id) { const s = seen[id]; if (s.o._t !== 0) return; delete s.o._t;
    const p = s.o.promise, was = s.was; s.was = p; if (c0.record) c0.record(id, p, (was && was !== p) ? was : null); if (typed && c0.moved && typed >= k.todayISO()) c0.moved(id, typed, p, k.promiseClosedName(typed, s.o.storeId)); }); };
  const k = kit({ S: function () { return settings; }, order: order, cust: cust, saveDB: saveDB, closeModal: c0.closeModal, go: c0.go,
    toast: function (m) { if (said) said.push(String(m)); else if (c0.toast) c0.toast(String(m)); } });
  return {
    today: k.todayISO,
    setPromise: function (oid, date, stay) { said = []; typed = String(date || ''); try { k.setDetailPromise(oid, date, stay); } finally { const m = said; said = null; typed = ''; if (m.length && c0.toast) c0.toast(m.join(' · ')); } },
    put: function (oid, date, was, how) { return c0.record ? c0.record(oid, date, was || null, how) : false; },
    isRoute: function (oid) { return k.orderIsRoute(order(oid)); },
    wedChips: function (oid, stay) { return k.routeWedButtons(oid, stay); },
    askHelp: function (oid) { const o = order(oid); return o ? k.orderPromiseHelp(o, k.orderIsRoute(o), oid) : ''; },
    box: function (o2) { const o = o2 && order(o2.id); return o ? k.detailPromiseBox(o, cust(o.customerId) || {}) : ''; },
    closedRun: function (storeId, from) { return k.closedRun(from || k.todayISO(), Number(storeId)); },
    holidaysIn: function (from, back, storeId) { return k.holidayNamesIn(from, back, Number(storeId)); }
  };
}
module.exports = { kit: kit, kitFor: kitFor, today: today };
