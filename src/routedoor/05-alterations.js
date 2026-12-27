/* @route @money @card — alterations picked up and handed over, and stops the office pushed (src/routedoor/05-alterations.js) */
/* @route @scan — an ALTERATIONS QR read by the route scanner */
function routeAltDo(code){ var f=findByScan(code), o=f&&f.order; if(!o){ rkFlash('Not found: '+code,false); return; }
  if(o.status==='PickedUp'||o.status==='Void'){ rkFlash(o.number+' is '+(o.status==='Void'?'void':'already picked up')+'. Not sent to alterations.',false); return; }
  if(o.status==='Split'){ rkFlash(o.number+' was split into bags. Mark it from the order screen.',false); return; }
  if(isOutToAlter(o)){ var _ao=(o.outToAlter&&o.outToAlter.at)||0;
    if(_ao && shopDay(_ao)===shopDay(Date.now())){ rkFlash('🧵 '+o.number+' went out to alterations today — scan it again the day it comes back',true); return; }
    if(!(o.outToAlter&&o.outToAlter.via==='route scan')){ var _n=String(o.number||'').replace(/[^0-9A-Za-z-]/g,'');
      modal('<h2>🧵 '+esc(o.number)+' — going out, or coming back?</h2><p>It was marked <b>out to alterations</b> at the counter'+(_ao?' on '+esc(shopDayText(_ao)):'')+', not by the van — so it may never have left.</p>'+
        '<div class="row end" style="gap:8px;flex-wrap:wrap"><button class="btn green big" onclick="routeAltChoice(\''+_n+'\',\'out\')">🧵 Going out now</button><button class="btn big" onclick="routeAltChoice(\''+_n+'\',\'back\')">🏠 It came back</button></div>');
      return; }
    routeAltBack(o); return; }
  if(o.altBackAt && shopDay(o.altBackAt)===shopDay(Date.now())){ rkFlash('🏠 '+o.number+' came back from alterations today — nothing changed (to send it out again today: its order card → 🧵 Out to alterations)',true); return; }
  routeAltOut(o); }
/* @route @scan — the piece is home from alterations */
function routeAltBack(o){ backFromAlterationsDo(o,'route scan'); var cb=cust(o.customerId)||{};
  window.__rkSession=window.__rkSession||[]; window.__rkSession.push({key:'altback:'+o.id,id:o.id,number:o.number,name:(custListLabel(cb)).replace(/(^, )|(, $)/,'').trim(),rack:'🏠 Back from alterations',at:Date.now()}); rkSaveState();
  rkFlash('🏠 '+o.number+' ← back from alterations — in the shop ✓',true); try{ rkRefreshList(); }catch(e){} }
/* @route @scan — the piece leaves on the van for alterations */
function routeAltOut(o){ outToAlterationsDo(o,'route scan'); var c=cust(o.customerId)||{};
  window.__rkSession=window.__rkSession||[]; window.__rkSession.push({key:'alt:'+o.id,id:o.id,number:o.number,name:(custListLabel(c)).replace(/(^, )|(, $)/,'').trim(),rack:'🧵 Out to Alterations',at:Date.now()}); rkSaveState();
  rkFlash('🧵 '+o.number+' → out to alterations ✓',true); try{ rkRefreshList(); }catch(e){} }
/* @route @scan — the person's answer to "going out, or coming back?" for a piece the counter */
function routeAltDecide(code, choice){ closeModal(); var f=findByScan(code), o=f&&f.order; if(!o){ rkFlash('Not found: '+code,false); return; }
  if(o.status==='PickedUp'||o.status==='Void'||o.status==='Split'){ rkFlash(o.number+' is no longer in the shop\'s flow — nothing changed',false); return; }
  if(choice==='back'){ if(!isOutToAlter(o)){ rkFlash(o.number+' is not marked out — nothing changed',false); return; } routeAltBack(o); return; }
  routeAltOut(o); }
/* @route @scan */
function altStopSendable(o){ return !!o && !!o.alterations && !o.altBackAt && (o.status==='Received'||o.status==='Detailed'); }
/* @route @stop */
function altDoorOnly(c, paused){ if(!c) return false; var at=[c].concat(stopMembers(c)||[]).filter(function(p){ return p && p.altVendor; })[0]; if(!at) return false;
  if(wizPeopleAt(c.id).length) return false;
  return !(paused && (paused.people||[]).some(function(pid){ return pid!==at.id; })); }
/* @route @order */
function routePushedOrders(cid){ var run=routeWeds(1)[0]; return (DB.orders||[]).filter(function(o){ return !!o && o.customerId===cid && orderIsRoute(o) && ['Ready','Racked'].indexOf(o.status)>=0 && !!o.deliverAfter && o.deliverAfter>run; }).sort(function(a,b){ return String(a.number||'').localeCompare(String(b.number||'')); }); }
/* @route @stop @log */
function routePushedToday(sel){ var d=new Date(); d.setHours(0,0,0,0); var t=d.getTime(), seen={}, out=[];
  (DB.routeLog||[]).forEach(function(r){ if(!r || r.type!=='deferred' || (+r.ts||0)<t || seen[r.custId]) return; var c=cust(r.custId); if(!c || String(c.route||'').trim()!==sel) return; seen[r.custId]=1;
    var ords=routePushedOrders(c.id); if(ords.length) out.push({c:c, orders:ords, when:ords[0].deliverAfter}); });
  return out.sort(function(a,b){ return (a.c.stop||999)-(b.c.stop||999); }); }
/* @route @scan */
function altStopLists(){ var today=shopDay(Date.now()), going=[], at=[];
  (DB.orders||[]).forEach(function(o){ if(!o || !o.alterations || o.status==='Void' || o.status==='PickedUp' || o.status==='Split') return;
    if(isOutToAlter(o)){ var t=(o.outToAlter&&o.outToAlter.at)||0, van=!!(o.outToAlter&&o.outToAlter.via==='route scan');
      if(van && !(t && shopDay(t)===today)) at.push(o); else going.push(o); return; }
    if(altStopSendable(o)) going.push(o); });
  var byNum=function(a,b){ return String(a.number||'').localeCompare(String(b.number||'')); };
  return {going:going.sort(byNum), at:at.sort(byNum)}; }
/* @route @stop @log */
function altStopClosedToday(cid){ var d=new Date(); d.setHours(0,0,0,0); var t=d.getTime(); return (DB.routeLog||[]).some(function(r){ return !!r && r.custId===cid && r.type==='alterations' && (+r.ts||0)>=t; }); }
/* @route @scan */
function routeAltStopDo(code, how){ var _typed=!!(how && how.typed); code=String(code||'').trim().replace(/^ALT-/i,''); if(!code) return;
  var f=findByScan(code), o=f&&f.order;
  if(!o && /^\d{2,6}$/.test(code)){ var _ta=(DB.orders||[]).filter(function(x){ return !!x && x.alterations && x.status!=='PickedUp' && x.status!=='Void' && x.status!=='Split' && String(x.number||'').replace(/\D/g,'').endsWith(code); }), _te=_ta.filter(function(x){ return isOutToAlter(x) || altStopSendable(x); }), _tc=_te.length?_te:_ta;
    if(_tc.length>1){ rkFlash(_tc.length+' alterations tickets end in '+code+' — type more digits',false); return; } o=_tc[0]||null; }
  if(!o){ rkFlash('Not found: '+code,false); return; }
  if(o.status==='PickedUp'||o.status==='Void'){ rkFlash(o.number+' is '+(o.status==='Void'?'void':'already picked up')+' — nothing changed',false); return; }
  if(o.status==='Split'){ rkFlash(o.number+' was split into bags. Mark it from the order screen.',false); return; }
  if(!o.alterations){ rkFlash(o.number+' is not an alterations ticket — nothing changed',false); return; }
  var _s=window.__rkSession=window.__rkSession||[];
  if(_s.some(function(x){ return !!x && (x.key==='alt:'+o.id || x.key==='altback:'+o.id); })){ rkFlash(o.number+' already scanned ✓',true); return; }
  if((window.__rkAltAsk||[]).some(function(x){ return !!x && x.id===o.id; })){ routeAltWaitSay(o,'❓ '+o.number+' is waiting for your answer on this screen — tap one of its buttons.',_typed); return; }
  if((window.__rkAltLeft||{})[o.id]){ if(_typed) delete window.__rkAltLeft[o.id]; else { routeAltWaitSay(o,o.number+' — you chose Leave it on this step. Type its number to be asked again.',false); return; } }
  var _today=shopDay(Date.now()), _ph=(window.__rkAlt && (window.__rkAlt.phase==='out' || window.__rkAlt.phase==='back'))?window.__rkAlt.phase:'';
  if(isOutToAlter(o)){ var _ao=(o.outToAlter&&o.outToAlter.at)||0, _van=!!(o.outToAlter&&o.outToAlter.via==='route scan');
    if(_van && _ao && shopDay(_ao)===_today && _ph==='back'){ routeAltAsk(o,'went out on the van this morning — it is on the drop-off list, not the pickups.',['out','back']); return; }
    if(_van && _ao && shopDay(_ao)===_today){ routeAltHanded(o); return; }
    if(_van){ if(_ph==='out'){ routeAltAsk(o,'has been at the tailor'+(_ao?' since '+shopDayText(_ao):'')+' — it is not on the drop-off list.',['back']); return; } routeAltBack(o); return; }
    if(_ph==='back'){ routeAltAsk(o,'was marked out to alterations at the counter'+(_ao?' on '+shopDayText(_ao):'')+', not by the van — it may never have left.',['back','out']); return; }
    routeAltOut(o); rkFlash('🧵 '+o.number+' → out to alterations ✓ (it was only marked at the counter)',true); return; }
  if(o.altBackAt && shopDay(o.altBackAt)===_today){ rkFlash('🏠 '+o.number+' came back from alterations today — nothing changed',true); return; }
  if(!altStopSendable(o)){ rkFlash('🧵 '+o.number+(o.altBackAt?' already came back from alterations':(o.status==='Ready'||o.status==='Racked')?' is finished — it goes out on a delivery, not to the tailor':' is past alterations ('+o.status+')')+' — nothing changed. To send it again, use 🧵 Out to alterations on its order screen.',false); return; }
  if(_ph==='back'){ routeAltAsk(o,'has not gone out to the tailor yet — it is on the drop-off list, not the pickups.',['out']); return; }    
  routeAltOut(o); }
/* @route @scan */
function routeAltWaitSay(o, msg, typed){ rkFlash(msg,false,!typed); }
/* @route @scan */
function routeAltHanded(o){ var c=cust(o.customerId)||{}, _s=window.__rkSession=window.__rkSession||[];
  _s.push({key:'alt:'+o.id,id:o.id,number:o.number,name:(custListLabel(c)).replace(/(^, )|(, $)/,'').trim(),rack:'🧵 Out to Alterations',at:Date.now()}); rkSaveState();
  rkFlash('🧵 '+o.number+' dropped off ✓ — it went out on the van this morning',true); try{ rkRefreshList(); }catch(e){} }
/* @route @scan */
function routeAltAsk(o, why, ch){ var a=window.__rkAltAsk=window.__rkAltAsk||[];
  if(a.some(function(x){ return !!x && x.id===o.id; })) return;
  var c=cust(o.customerId)||{};
  a.push({id:o.id, number:o.number, name:(custListLabel(c)).replace(/(^, )|(, $)/,'').trim(), why:why, choices:ch.concat(['leave'])});
  rkFlash('❓ '+o.number+' '+why+' Answer on this screen — nothing is recorded until you do.',false); try{ rkRefreshList(); }catch(e){} }
/* @route @scan */
function routeAltStopAnswer(id, choice){ var a=window.__rkAltAsk||[], q=a.filter(function(x){ return !!x && x.id===id; })[0];
  window.__rkAltAsk=a.filter(function(x){ return !!x && x.id!==id; });
  var o=order(id); if(!q || !o){ rkFlash('That question is gone — scan the ticket again',false); return; }
  if((q.choices||[]).indexOf(choice)<0) choice='leave';
  if(choice==='leave'){ window.__rkAltLeft=window.__rkAltLeft||{}; window.__rkAltLeft[o.id]=1; rkFlash(o.number+' left as it was — nothing changed',true); return; }
  if(o.status==='PickedUp'||o.status==='Void'||o.status==='Split'||!o.alterations){ rkFlash(o.number+' is picked up, void or split now — nothing changed',false); return; }
  var _s=window.__rkSession=window.__rkSession||[], _was=_s.filter(function(x){ return !!x && (x.key==='alt:'+o.id || x.key==='altback:'+o.id); })[0];
  if(_was){ var _wb=String(_was.key).indexOf('altback:')===0; if(_wb===(choice==='back')){ rkFlash(o.number+' already scanned ✓',true); return; }
    rkFlash(o.number+' was already recorded as '+(_wb?'PICKED UP':'DROPPED OFF')+' on this stop — nothing changed. To change it, use its order screen.',false); return; }
  if(choice==='back'){ if(!isOutToAlter(o)){ rkFlash(o.number+' is not out at the tailor — nothing changed',false); return; } routeAltBack(o); return; }
  if(isOutToAlter(o)){ var _ao=(o.outToAlter&&o.outToAlter.at)||0, _van=!!(o.outToAlter&&o.outToAlter.via==='route scan');
    if(_van && _ao && shopDay(_ao)===shopDay(Date.now())){ routeAltHanded(o); return; }
    if(_van){ rkFlash(o.number+' is already at the tailor — nothing changed',false); return; }
    routeAltOut(o); rkFlash('🧵 '+o.number+' → out to alterations ✓ (it was only marked at the counter)',true); return; }
  if(!altStopSendable(o)){ rkFlash(o.number+' cannot go to the tailor from the van now ('+o.status+') — nothing changed',false); return; }
  routeAltOut(o); }
/* @route @stop @log */
function routeAltStopClose(cid, sess){ var c=cust(cid); if(!c) return '';
  var _s=sess||[], d=_s.filter(function(x){ return !!x && /^alt:/.test(x.key||''); }).length, b=_s.filter(function(x){ return !!x && /^altback:/.test(x.key||''); }).length, w=altStopLists();
  if(!(d+b) && altStopClosedToday(cid)) return '🧵 Nothing scanned — '+custName(c)+' was already closed today';
  routeLogAdd('alterations', cid);
  if(c.needsPickup){ c.needsPickup=false; c.pickupDate=''; c._t=hlcNow(); }
  saveDB();
  return (d+b)?('🧵 '+d+' dropped off · 🏠 '+b+' picked up — '+custName(c)+' closed'):('🧵 Nothing scanned — '+custName(c)+' closed for today'+(w.at.length?' ('+w.at.length+' still at the tailor)':'')); }
/* @route @scan — typed last digits find the one live order they end */
function routeTailMatch(v,f){
  if((!f||!f.order) && /^\d{2,6}$/.test(v)){
    var suf=v; var cands=(DB.orders||[]).filter(function(o){ return o.status!=='PickedUp' && o.status!=='Void' && String(o.number||'').replace(/-/g,'').replace(/\D/g,'').endsWith(suf); });
    if(cands.length===1){ f={order:cands[0],line:null}; }
    else if(cands.length>1){ rkFlash(cands.length+' orders end in '+suf+' — type more digits',false); return; }
  } return f;
}
/* @route @log @render — a stop's last 15 route visits */
function routeHistory(cid){
  var h=''; var _rlog=(DB.routeLog||[]).filter(function(x){ return x.custId===cid; }).sort(function(a,b){ return (b.ts||0)-(a.ts||0); });
  h+='<div class="panel"><div class="row between"><h3 style="margin:0">📜 History</h3><button class="back" onclick="customerCard(\''+cid+'\')">Order history ▸</button></div>';
  if(!_rlog.length) h+='<p class="muted" style="margin:6px 0 0">No route visits logged yet.</p>';
  else { var _lbl={happybag:'🛍 Picked up a bag',nopickup:'🚫 No pickup',pickup:'📥 Picked up',delivery:'🚚 Delivered',deferred:'📅 Delivery → next week',undeferred:'↩ Delivered this week after all',alterations:'🧵 Alterations — dropped off / picked up'}; h+='<div style="margin-top:6px">'; _rlog.slice(0,15).forEach(function(x){ var oo=x.orderId?order(x.orderId):null; h+='<div class="list-item" style="padding:6px 10px"><div>'+(_lbl[x.type]||esc(x.type))+(oo?' <span class="muted">'+esc(oo.number)+'</span>':'')+'</div><span class="muted" style="font-size:12px">'+new Date(x.ts).toLocaleDateString([],{month:'numeric',day:'numeric'})+'</span></div>'; }); h+='</div>'; }
  h+='</div>'; return h;
}
  return { deliverStopCard: deliverStopCard, deliverChargeCardOnFile: deliverChargeCardOnFile, defaultCard: defaultCard, payCardBrandMask: payCardBrandMask, esc: esc, money: money, fmtDate: fmtDate, custName: custName, orderPieces: orderPieces, PNP_PROMISE: PNP_PROMISE, pnpFollowUpBy: pnpFollowUpBy, pnpFlagForReview: pnpFlagForReview, billsMonthly: billsMonthly, collectionAdd: collectionAdd, finishRouteBatch: finishRouteBatch, routeCheckout: routeCheckout, todayISO: todayISO, fmtDayDate: fmtDayDate, snapToWed: snapToWed, routeWedButtons: routeWedButtons, setDetailPromise: setDetailPromise, routePushWeek: routePushWeek, routeLogAdd: routeLogAdd, routeBagToday: routeBagToday, routeNoPickup: routeNoPickup, routeBag: routeBag, custIsBiz: custIsBiz, stopMembers: stopMembers, stopKeyOf: stopKeyOf, stopHeadOf: stopHeadOf, statusPill: statusPill, dayChipLabel: dayChipLabel, routeToggleStop: routeToggleStop, renderDriver: renderDriver, wizPeopleAt: wizPeopleAt, wizWho: wizWho, wizMe: wizMe, wizGet: wizGet, wizSave: wizSave, wizClear: wizClear, wizPausedAll: wizPausedAll, wizStart: wizStart, wizPrime: wizPrime, wizPhaseNext: wizPhaseNext, wizStepTo: wizStepTo, wizBump: wizBump, wizAbandon: wizAbandon, wizCountNote: wizCountNote, wizStampCount: wizStampCount, wizConfirmed: wizConfirmed, wizBag: wizBag, wizFinish: wizFinish, wizBar: wizBar, wizHead: wizHead, wizBack: wizBack, wizRenderConfirm: wizRenderConfirm, wizRenderNewOrder: wizRenderNewOrder, wizRenderNextStop: wizRenderNextStop, zeroDueWhy: zeroDueWhy, routeSplitOn: routeSplitOn, routeSplitOff: routeSplitOff, stopNoteAsk: stopNoteAsk, routeDoneToday: routeDoneToday, routeHistory: routeHistory, routeHomeRows: routeHomeRows, rhFilter: rhFilter, addStopDay: addStopDay, unplacedJointOrders: unplacedJointOrders, unplacedJointHtml: unplacedJointHtml, outToAlterationsDo: outToAlterationsDo, isOutToAlter: isOutToAlter, routeAltDo: routeAltDo, routeAltDecide: routeAltDecide, routeTailMatch: routeTailMatch, altStopLists: altStopLists, altStopClosedToday: altStopClosedToday, routeAltStopDo: routeAltStopDo, routeAltStopAnswer: routeAltStopAnswer, routeAltStopClose: routeAltStopClose, altStopSendable: altStopSendable, altDoorOnly: altDoorOnly, routePushedOrders: routePushedOrders, routePushedToday: routePushedToday, wizExpected: wizExpected, collectionClose: collectionClose, spotTotalRow: spotTotalRow, wizRenderDeclined: wizRenderDeclined, wizDeclineLink: wizDeclineLink, wizDeclinePnp: wizDeclinePnp, routeOwedNow: routeOwedNow, routeTenderAsk: routeTenderAsk, routeTenderCalc: routeTenderCalc, routeTenderDo: routeTenderDo };
}
const TW = require('./textwords');
const SHOP = require('./shop');
const STORES = require('./stores');
const pricing = require('./pricing');
const routeM = require('./route'), prepayM = require('./prepay'), textsM = require('./texts'), quickM = require('./quick'), assemblyM = require('./assembly'), searchM = require('./search'), cardsM = require('../aggregates/cards');
const moneyM = require('../aggregates/money');
const ROUTE_DRAWER_STORE = String(STORES.routeCounter);
/* @collections @fact */
function collectionFact(r) {
  const x = { id: String(r.id).slice(0, 64), ts: Math.max(0, Math.round(+r.ts || 0)), customerId: String(r.customerId || '').slice(0, 64), cents: Math.max(0, Math.min(10000000, Math.round((+r.amount || 0) * 100))), status: 'open' };
  if (r.storeId != null && r.storeId !== '') x.storeId = String(r.storeId).slice(0, 8);
  if (r.orderId) x.orderId = String(r.orderId).slice(0, 64); if (r.orderNumber) x.orderNumber = String(r.orderNumber).slice(0, 40);
  if (r.pieces != null && isFinite(+r.pieces)) x.pieces = Math.max(0, Math.min(9999, Math.round(+r.pieces)));
  [['method', 40], ['reason', 60], ['detail', 300], ['by', 60], ['idem', 120], ['cpOrder', 24]].forEach(function (k) { if (r[k[0]] != null && String(r[k[0]]) !== '') x[k[0]] = String(r[k[0]]).slice(0, k[1]); });
  return x;
}
const DOOR_LOG = ['Delivery card declined', 'Delivery charged', 'PNP after decline', 'Route part-payment refused', 'Store credit from route overpayment', 'Change given on the route', 'Delivery card not charged'];
const DOOR_ALARM = ['⚠ CARD ANSWER LOST AT THE DOOR'];
/* @money @route @log */
function doorLogFact(title, detail, custId, alarm) {
  const p = { title: String(title || '').slice(0, 80), detail: String(detail || '').slice(0, 600) }; if (custId) p.custId = String(custId).slice(0, 64); if (alarm) p.alarm = true;
  return { type: 'money.logged', key: custId ? String(custId).slice(0, 64) : 'route', payload: p };
}
/* @card @money @route — the stop's hand-over facts with the card's own rows */
function cardRows(planFacts, shares) {
  const left = shares.slice(), out = [];
  const take = function (oid) { left.filter(function (x) { return x.orderId === oid; }).forEach(function (x) { left.splice(left.indexOf(x), 1); out.push({ type: 'payment.taken', key: x.custId, payload: { custId: x.custId, cents: x.cents, method: 'card', orderId: x.orderId } }); }); };
  planFacts.forEach(function (f) { if (f.type === 'payment.taken') return; if (f.type === 'order.pickedup') take(f.payload.orderId); out.push(f); });
  left.slice().forEach(function (x) { take(x.orderId); });
  return out;
}
/* @route @driver @stop */
/* @route @money @card @port */
function kitFor(book, orders, customers, money, routeLog, ui) {
  const u = ui || {};
  const rk = routeM.kitFor(book, orders, customers, money, routeLog);
  const cs = (customers || []).map(function (c) { return rk.custById[c.id]; }).filter(Boolean);
  if (u.cards) cs.forEach(function (c) { c.cards = (u.cards.byCust[c.id] || []).map(cardsM.v1Card); });   /* @card — the saved cards */
  const os = (orders || []).map(function (o) { return rk.orderById[o.id]; }).filter(Boolean);
  os.forEach(function (o) { if (o.status === 'Ready' && rk.onTheVan(o)) o.status = 'Racked'; });
  const v2o = Object.create(null); (orders || []).forEach(function (o) { v2o[o.id] = o; });
  os.forEach(function (o) { const x = v2o[o.id]; if (x && x.status === 'received' && !x.voided && !(x.lines || []).length && !(x.pieces > 0)) o.uncounted = true; });
  const DB = { customers: cs, orders: os, routeLog: (routeLog || []).map(function (r) { return (r.by || !r.actor || !u.nameOf) ? r : Object.assign({}, r, { by: u.nameOf(r.actor) || '' }); }), collections: [] };
  const W = u.window || {}, pending = [];
  let done = { ids: [], bill: {}, pay: {}, hold: {} }, lastIds = [], qk0 = null, sk0 = null;
  const v2c = Object.create(null); (customers || []).forEach(function (c) { v2c[c.id] = c; });
  const qk = function () { return qk0 || (qk0 = quickM.kitFor(book, customers, { store: Number(u.store) || STORES.routeCounter })); };
  const p0 = Object.create(null); os.forEach(function (o) { p0[o.id] = o.promise || ''; });
  const CF = ['needsPickup', 'pickupDate', 'bagPicked', 'bagOrderId'], cf = function (c) { return JSON.stringify(CF.map(function (f) { return (f === 'bagPicked' || f === 'needsPickup') ? !!c[f] : String(c[f] == null ? '' : c[f]); })); };
  const c0 = Object.create(null); cs.forEach(function (c) { c0[c.id] = cf(c); });
  const o0 = new Set(os.map(function (o) { return o.id; })), log0 = new Set(DB.routeLog), dc0 = Object.create(null); os.forEach(function (o) { dc0[o.id] = o.driverCount ? JSON.stringify(o.driverCount) : ''; });
  const st0 = Object.create(null), sn0 = Object.create(null), rl0 = Object.create(null), ota0 = Object.create(null); os.forEach(function (o) { st0[o.id] = o.status; sn0[o.id] = o.stopNote || ''; rl0[o.id] = o.rackLoc || ''; ota0[o.id] = (o.outToAlter && o.outToAlter.at) || 0; });
  let mismatch = null;
