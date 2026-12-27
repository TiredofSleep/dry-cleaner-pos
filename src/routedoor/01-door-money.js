/* @money @card @pickup — the driver at the door: who owes what, and a card on file (src/routedoor/01-door-money.js) */
'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @route @port */
function kit(env) {
  var S = env.S, DB = env.DB, cust = env.cust, order = env.order, state = env.state || { params: {}, screen: 'route' }, window = env.window || {}, toast = env.toast || function () {}, go = env.go || function () {}, askText = env.askText || function () {}, isOwner = env.isOwner || function () { return false; }, logEvent = env.logEvent || function () {}, empName = env.empName || function () { return ''; }, uid = env.uid || function () { return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }, homeStore = env.homeStore || function () { return 2; }, saveDB = env.saveDB || function () {}, hlcNow = function () { return 0; }, acctOnHold = env.acctOnHold, billCust = env.billCust, custOnAccount = env.custOnAccount, routeConfirmOrders = env.routeConfirmOrders, computeTotals = env.computeTotals, orderPaidTotal = env.orderPaidTotal || function () { return 0; }, orderCashRounding = env.orderCashRounding || function () { return 0; }, creditToDebts = env.creditToDebts || function () {}, creditToOrders = env.creditToOrders || function () {}, payRow = env.payRow || function () {}, arBill = env.arBill || function () { return 0; }, finishDelivered = env.finishDelivered || function () {}, chargeSavedCard = env.chargeSavedCard || function () { return Promise.resolve({ status: 'error', message: 'Card payments are switched off on the hub — nothing was charged. Ask the owner to turn them back on.' }); }, idemKey = env.idemKey || function () { return ''; }, cardMarkDeclined = env.cardMarkDeclined || function () {}, cardHold = env.cardHold || function () {}, moneyAlarm = env.moneyAlarm || function () {}, payProviderId = env.payProviderId || function () { return 'manual'; }, payLinkAsk = env.payLinkAsk || function () {}, custNotify = env.custNotify || function () { return { sent: false, reason: 'texts are sent by the hub' }; }, smsGreetName = env.smsGreetName || function (c) { return (c && c.first) || ''; }, render = env.render || function () {}, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, orderIsRoute = env.orderIsRoute, custListLabel = env.custListLabel, promiseDefault = env.promiseDefault, promiseClosedName = env.promiseClosedName, promiseOpenISO = env.promiseOpenISO, isClosedDay = env.isClosedDay, genOrderNumber = env.genOrderNumber, custIsRoute = env.custIsRoute, routePromise = env.routePromise, localStorage = env.localStorage || { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} }, trailAdd = env.trailAdd || function () {}, errNote = env.errNote || function () {}, backBar = env.backBar || function (t) { return '<h2>' + t + '</h2>'; }, hubConnectBanner = env.hubConnectBanner || function () { return ''; }, SYNC = env.SYNC || {}, setTimeout = env.setTimeout || function () {}, loadPickupInbox = env.loadPickupInbox || function () {}, routeCustomersOn = env.routeCustomersOn, stopOnRun = env.stopOnRun, stopCarried = env.stopCarried, routeWeds = env.routeWeds, defaultRouteDay = env.defaultRouteDay, notRackedDueHTML = env.notRackedDueHTML || function () { return ''; }, driverAddr = env.driverAddr, mapsUrl = env.mapsUrl, orderBags = env.orderBags, isRoutePhonePinned = env.isRoutePhonePinned || function () { return false; }, can = env.can || function () { return false; }, setRackLoc = env.setRackLoc || function () {}, rackForOrder = env.rackForOrder || function (o) { return (o && o.rackLoc) || ''; }, document = env.document || { getElementById: function () { return null; } }, routeChanged = env.routeChanged || function () {}, isActive = env.isActive, custMatches = env.custMatches || function () { return false; }, findByScan = env.findByScan || function () { return null; }, rkFlash = env.rkFlash || function () {}, collectionOwedNow = env.collectionOwedNow || function () { return 0; },   collectionHeldCap = env.collectionHeldCap || function () { return 0; },   collectionOwedAll = env.collectionOwedAll || function (rs) { var o = {}; (rs || []).forEach(function (r) { o[r.id] = collectionOwedNow(r); }); return o; }, collectionSettle = env.collectionSettle || function () {}, payActive = env.payActive || function () { return {}; }, rkSaveState = function () {}, rkRefreshList = function () {}, routeAltStop = env.routeAltStop || function () {};
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @order @report — a date as YYYY-MM-DD in the SHOP’s timezone */
function isoLocal(d){ return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @input @render — an ISO date to the US order a person reads */
function fmtDate(d){ if(!d) return ''; var s=String(d).slice(0,10).split('-'); return s.length===3?(s[1].replace(/^0+(?=\d)/,'')+'-'+s[2].replace(/^0+(?=\d)/,'')+'-'+s[0].slice(-2)):String(d); }
/* @customer — a name for a person to read, business first when there is one */
function custName(c){ if(!c) return ''; var nm=((c.first||'')+' '+(c.last||'')).trim(); if(c.isBusiness&&(c.business||'').trim()) return c.business.trim()+(nm?' ('+nm+')':''); return nm; }
/* @order — the piece count, falling back to the number of lines when nothing was counted */
function orderPieces(o){ return (o && o.pieceCount!=null) ? o.pieceCount : ((o&&o.lines||[]).length); }
var PNP_PROMISE='I released these clothes unpaid and I will follow up with the customer to collect within 60 days. Honor system — I do not owe this money myself.';
/* @pickup @money — the follow-up date a PNP's initials promise */
function pnpFollowUpBy(ts){ var d=new Date(ts||Date.now()); d.setDate(d.getDate()+60); return isoLocal(d); }
/* @pickup @owner @money — flag a PNP a non-owner released so it waits on the owner's Home screen */
function pnpFlagForReview(o,reason,amount,initials){ if(!o||isOwner()) return; var _now=Date.now(); o.pnpReview={status:'pending', at:_now, by:empName()||'—', reason:String(reason||''), amount:Math.round((Number(amount)||0)*100)/100, initials:String(initials||'').slice(0,6), followUpBy:pnpFollowUpBy(_now)}; o._t=hlcNow(); }
/* @money @account — is this customer on the monthly cycle—one switch, with the legacy field mirrored so every reader agrees */
function billsMonthly(c){ return !!(c && (custOnAccount(c) || c.billMonthly)); }
/* @money @card — how a saved card is named to a human */
function payCardBrandMask(card){ return (card.brand||'Card')+' ····'+(card.last4||'????'); }
/* @money @card — which saved card to charge */
function defaultCard(c){ if(!c) return null; var cs=(c.cards||[]).filter(function(x){ return x && x.token; }); return cs.find(function(x){ return x.default; })||cs[0]||null; }
/* @route @money @card — ONE stop, ONE charge */
function deliverStopCard(cid, oids){ var c=cust(cid); if(!c) return;
  creditToOrders(c,(oids||[]).map(function(id){ return order(id); }).filter(Boolean));
  var owed=[], free=[];
  (oids||[]).forEach(function(id){ var o=order(id);
    if(!o){ try{ _routeBatchDrop(); }catch(_e){} return; }
    if(o.status==='PickedUp'){ finishDelivered(o,c,computeTotals(o),{from:state.screen}); return; }
    var t=computeTotals(o); var open=Math.max(0, Math.round((t.total-(o.creditApplied||0)-orderPaidTotal(o))*100)/100);
    if(open>0) owed.push({id:id, open:open}); else free.push(o); });
  free.forEach(function(o){ o.paymentStatus='paid'; finishDelivered(o,c,computeTotals(o),{from:state.screen}); });
  if(!owed.length) return;
  var total=Math.round(owed.reduce(function(s,x){ return s+x.open; },0)*100)/100;
  var card=defaultCard(c);
  if(card && card.token && (payProviderId()==='cardpointe'||payProviderId()==='sim')) return deliverChargeCardOnFile(owed.map(function(x){ return x.id; }), total, card);
  owed.forEach(function(x){ var o=order(x.id); if(!o) return; var _onA=custOnAccount(c);
    arBill(c,o,x.open,(_onA?'Account (route delivery)':'Owed on delivery'),(_onA?null:{kind:'route',reason:'no-card',msg:'Delivered with no card charged — collect'})); o.paymentStatus=_onA?'on account':'unpaid';
    finishDelivered(o,c,computeTotals(o),{from:state.screen}); });
}
/* @money @card — a real bank refusal */
function cardBankDeclined(res){ return !!(res && res.status==='declined' && !res.duplicateBlocked && !res.requestRejected && !res.safeRetry && !res.notSent); }
/* @money @card — an unclear card answer */
function cardUnclear(res){ if(!res) return true; if(res.status==='approved' || res.cardHeld || res.duplicateBlocked || res.requestRejected || res.safeRetry || res.off || res.notSent || res.neverSent) return false; return res.status!=='declined'; }
/* @money @card @pickup @delivery — charge the saved card ONCE for one or many orders */
function deliverChargeCardOnFile(oid, amt, card){
  var oids=Array.isArray(oid)?oid.slice():[oid]; oid=oids[0];
  var o=order(oid); if(!o) return;
  window.__delivering=window.__delivering||{};
  if(window.__delivering[oid] || oids.some(function(id){ return window.__delivering[id]; })) return;
  oids.forEach(function(id){ window.__delivering[id]=Date.now(); });
  var c=cust(o.customerId); var cents=Math.round((+amt||0)*100);
  var shares=oids.map(function(id){ var so=order(id); var st=so?computeTotals(so):{total:0}; return {id:id, open:(so?Math.max(0,Math.round((st.total-(so.creditApplied||0)-orderPaidTotal(so))*100)/100):0)}; });
  if(oids.length===1) shares[0].open=Math.round((+amt||0)*100)/100;
  else { var _sum=Math.round(shares.reduce(function(s,x){ return s+x.open; },0)*100)/100, _d=Math.round(((+amt||0)-_sum)*100)/100; if(_d) shares[shares.length-1].open=Math.round((shares[shares.length-1].open+_d)*100)/100; }
  toast('💳 Charging '+money(amt)+' to '+payCardBrandMask(card)+'…');
  var _idem=(oids.length===1 ? idemKey('delivery',[oid,cents])
                             : idemKey('delivery',[o.customerId, oids.slice().sort().join(','), cents]));
  var onAnswer=function(res){ oids.forEach(function(id){ delete window.__delivering[id]; });
    o=order(oid)||o; c=cust(o.customerId)||c; var t=computeTotals(o);
    var numbers=shares.map(function(x){ var so=order(x.id); return so?so.number:x.id; }).join(', ');
    var each=function(fn){ shares.forEach(function(x){ var so=order(x.id); if(so) fn(so,x); }); };
    if(!res || res.status!=='approved'){
      if(res && res.cardHeld && res.linkPrepay){
        var _now=!res.linkPaid && res.heldState==='inflight';
        try{ var _lb=window.__routeBatch; if(_lb && _lb.cid===o.customerId) window.__routeBatch=null; }catch(_e){}
        logEvent('Delivery card not charged', numbers+' · '+payCardBrandMask(card)+' · '+(res.message||'their pay link has these tickets')+' → nothing recorded, the stop is checked out again'); saveDB();
        toast('🔗 Card NOT charged — '+(res.linkPaid?'they already paid on their pay link':_now?'they are paying on their pay link right now':'they paid on their pay link and the office is still checking it: do NOT take other money')+'. Nothing is marked delivered yet: '+((res.linkPaid||_now)?'wait '+(res.linkPaid?'a few seconds':'a minute')+' for this phone to catch up, then check out again.':'check out again in a few minutes, or leave it picked up, not paid.')); return;
      }
      var _bank=cardBankDeclined(res), _unclear=!_bank && cardUnclear(res), _kind=_bank?'declined':(_unclear?'unclear':'notcharged');
      var _msg=(res&&res.message)||(_unclear?'no answer came back':'declined');
      try{ var _bt=window.__routeBatch; if(_bt && _bt.cid===o.customerId) _bt.cardOutcome=_kind; }catch(_e){}
      if(_unclear){
        each(function(so,x){ cardHold(c,so,x.open,{idem:((res&&res.heldKey)||_idem), orderid:((res&&res.orderid)||''), msg:_msg}); so.paymentStatus='held'; });
        logEvent('⚠ CARD ANSWER LOST AT THE DOOR', numbers+' · '+money(amt)+' · '+payCardBrandMask(card)+' · '+_msg+((res&&res.orderid)?' · CardPointe order '+res.orderid:'')+' — delivered, NOT billed: held on the chase list until a person looks it up. Do NOT charge the card again.');
        toast('⚠️ The card’s answer was lost — do NOT charge this card again. The office will check CardPointe. Still delivered.');
      } else {
        each(function(so,x){ arBill(c,so,x.open,(_bank?'Owed on delivery (card declined)':'Owed on delivery (card not charged)'),{kind:'card',reason:(_bank?'card-declined':'not-charged'),msg:_msg}); so.paymentStatus=custOnAccount(c)?'on account':'unpaid'; });
        if(_bank){ logEvent('Delivery card declined', numbers+' · '+payCardBrandMask(card)+' · '+_msg+' → owed '+money(amt)); toast('❌ Card declined — '+money(amt)+' owed. On the Needs-Collection list. Still delivered.'); }
        else { logEvent('Delivery card not charged', numbers+' · '+payCardBrandMask(card)+' · '+_msg+' → owed '+money(amt)); toast('↩️ Card NOT charged — nothing was taken ('+_msg+'). '+money(amt)+' owed — on the Needs-Collection list. Still delivered.'); }
      }
      try{ var _dw=(typeof wizGet==='function')?wizGet():null;
        if(_dw){ var _dpm=(_dw.per=_dw.per||{})[o.customerId]=(_dw.per[o.customerId]||{});
          if(cardBankDeclined(res)){ try{ cardMarkDeclined(c, card, res); }catch(_e){} }
          _dpm.declines=(_dpm.declines||[]);
          _dpm.declines.push({order:numbers, amt:Math.round((+amt||0)*100)/100, card:payCardBrandMask(card), msg:_msg, kind:_kind});
          wizSave(); } }catch(_e){}
      each(function(so){ finishDelivered(so,c,computeTotals(so),{from:state.screen}); }); return;
    }
    try{
      each(function(so,x){ payRow({orderId:so.id,customerId:so.customerId,amount:x.open,method:'Card',storeId:so.storeId,takenStore:(card.store!=null?card.store:homeStore())},res,card);
        so.paymentStatus='paid'; so.payMethod='Card ····'+(card.last4||''); so.payCard={brand:card.brand,last4:card.last4,auth:res.auth}; });
      logEvent('Delivery charged', numbers+' · '+money(amt)+' · '+payCardBrandMask(card)+(res.auth?' auth '+res.auth:'')+(shares.length>1?' · one charge for '+shares.length+' orders':'')); toast('✅ Charged '+money(amt)+' to '+payCardBrandMask(card)+' · delivered');
      each(function(so){ finishDelivered(so,c,computeTotals(so),{from:state.screen}); });
    }catch(_bk){
      try{ moneyAlarm({logLabel:'⚠ CHARGE CAPTURED, DELIVERY BOOKKEEPING FAILED', who:custName(c), res:res, detail:money(amt)+' on '+payCardBrandMask(card)+' for '+numbers+' — '+((_bk&&_bk.message)||_bk), manager:'check each order shows paid + delivered; void with this ref only if the money must come back'}); }catch(_e2){}
      try{ var _hb=window.__routeBatch; if(_hb && _hb.cid===o.customerId) window.__routeBatch=null; }catch(_e3){}
    } };
  chargeSavedCard(c,card,cents,{cof:'M',cofscheduled:'N', cid:o.customerId, orderIds:oids.slice(), store:(card.store!=null?card.store:homeStore()), idem:_idem})
  .then(onAnswer, function(e){ onAnswer({status:'unknown', thrown:true, message:'the card’s answer was lost ('+String((e&&e.message)||e||'no answer').slice(0,80)+')'}); }); }

var COLLECT_REASON={'card-declined':'💳 Card declined','deferred':'🛍 PNP — picked up, not paid','link-sent':'🔗 Card link sent','account':'🧾 On account','no-card':'💳 No card on file','not-charged':'💳 Card not charged','card-unconfirmed':'⚠️ Card answer lost — HELD, do NOT collect'};
var CHASE_ANYWAY=['card-declined','link-sent','card-unconfirmed'];
/* @money @collections — raise a labelled chase record, so no order can end as a silent zero */
function collectionAdd(o,c,amount,method,reason,detail){ try{
  DB.collections=DB.collections||[]; var amt=Math.round((Number(amount)||0)*100)/100;
  var _payer=c?billCust(c):null;
  if(_payer && billsMonthly(_payer) && CHASE_ANYWAY.indexOf(reason||'')<0){
    logEvent('On account — not chased', (o&&o.number||'')+' · '+money(amt)+' → '+custName(_payer)+
      "'s account. Billed on the monthly statement, so it is not added to the chase list.");
    return;
  }
  DB.collections.push({ id:uid(), ts:Date.now(), customerId:(c&&c.id)||'', customerName:(c?custName(c):''), phone:(c&&c.phone)||'', storeId:(o&&o.storeId)||(c&&c.mainStore)||homeStore(), orderId:(o&&o.id)||'', orderNumber:(o&&o.number)||'', pieces:(o?orderPieces(o):0), amount:amt, method:method||'', reason:reason||'', detail:detail||'', by:(empName()||'—'), status:'open' });
  logEvent('Needs collection', (o&&o.number||'')+' · '+money(amt)+' · '+(COLLECT_REASON[reason]||reason||'')+(detail?' ('+detail+')':''));
}catch(e){} }
/* @money @collections — close a chase record once the money is in—the one place that decides a debt is finished */
function collectionClose(rec,status,how,ts){ if(!rec) return; var now=ts||Date.now(); rec.status=status; rec.clearedBy=empName()||'—'; rec.clearedAt=now; rec.clearedHow=how; rec._t=now; }
