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
/* @route @money @collections — at the door: a declined card, cash and check, finishing the stop, the next Wednesday (src/routedoor/02-door-pay.js) */
/* @render — the bold rule-off total row, shared so every screen's total looks the same */
function spotTotalRow(cells){
  return '<tr style="border-top:2px solid #333;font-weight:800;background:#f4f6f8">'+
    (cells||[]).map(function(x){
      return '<td'+(x.colspan?' colspan="'+x.colspan+'"':'')+(x.right?' class="right"':'')+
        (x.big?' style="font-size:17px"':'')+'>'+(x.t==null?'':x.t)+'</td>';
    }).join('')+'</tr>';
}
/* @route @wizard @card — the door after a declined card */
function wizRenderDeclined(cid){
  var c=cust(cid), w=wizGet();
  var ds=(w&&w.per&&w.per[cid]&&w.per[cid].declines)||[];
  var tot=ds.reduce(function(a,d){ return a+(+d.amt||0); },0);
  var h=wizHead(c,'checkout');
  var _uc=ds.filter(function(d){ return d && d.kind==='unclear'; }), _nc=ds.length && ds.every(function(d){ return d && d.kind==='notcharged'; });
  if(_uc.length){
    h+='<div class="panel" style="background:#fff4e0;border-left:4px solid #e08a00">'+
       '<div style="font-weight:800;font-size:18px">⚠️ The card’s answer was lost</div>'+
       '<div style="margin-top:4px">'+esc((_uc[0]&&_uc[0].card)||'the card on file')+' — '+esc((_uc[0]&&_uc[0].msg)||'no answer came back')+'</div>'+
       '<p style="margin:6px 0 0;font-weight:700">Do NOT charge this card again, and do not take cash or a check for it. The office will check CardPointe.</p>'+
       '<p class="help" style="margin:6px 0 0">The card may or may not have been charged. The clothes are delivered; nothing is billed until the office finds out.</p></div>';
    h+='<div class="panel"><table><tbody>';
    _uc.forEach(function(d){ h+='<tr><td>'+esc(d.order)+'</td><td class="right"><b>'+money(d.amt)+'</b> <span class="muted" style="font-size:12px">held</span></td></tr>'; });
    h+='</tbody></table></div>';
    h+='<div class="panel"><div class="col"><button class="btn green" style="padding:16px;font-size:16px" onclick="wizPhaseNext()">Next ▶</button></div></div>';
    return h;
  }
  h+='<div class="panel" style="background:#fdeaea;border-left:4px solid #c0392b">'+
     (_nc ? '<div style="font-weight:800;font-size:18px">↩️ Card NOT charged</div>'+
            '<div style="margin-top:4px">'+esc((ds[0]&&ds[0].card)||'the card on file')+' — <b>'+esc((ds[0]&&ds[0].msg)||'not charged')+'</b></div>'+
            '<p class="help" style="margin:6px 0 0">Nothing was taken.</p></div>'
          : '<div style="font-weight:800;font-size:18px">❌ '+(ds.length>1?ds.length+' cards declined':'Card declined')+'</div>'+
     '<div style="margin-top:4px">'+esc((ds[0]&&ds[0].card)||'the card on file')+' — the bank said <b>'+esc((ds[0]&&ds[0].msg)||'declined')+'</b></div>'+
     '<p class="help" style="margin:6px 0 0">Nothing was taken. This is the bank\u2019s decision, not a problem with the card reader.</p></div>');
  h+='<div class="panel"><table><tbody>';
  ds.forEach(function(d){ h+='<tr><td>'+esc(d.order)+'</td><td class="right"><b>'+money(d.amt)+'</b></td></tr>'; });
  h+='</tbody></table>'+(ds.length?spotTotalRow([{t:'Still owed',colspan:1},{t:money(tot),right:true,big:true}]):'<p class="help">This screen lost its copy of the amounts (a reloaded phone) — they are safe on the office’s Needs Collection list.</p>')+'</div>';
  h+='<div class="panel"><div style="font-weight:700;margin-bottom:6px">What do you want to do?</div><div class="col">'+
     '<button class="btn green" style="padding:16px;font-size:16px" onclick="routeTenderAsk(\''+cid+'\',\'Cash\')">💵 They are paying cash</button>'+
     '<button class="btn" style="padding:16px;font-size:16px" onclick="routeTenderAsk(\''+cid+'\',\'Check\')">🧾 They are writing a check</button>'+
     ((typeof payActive==='function'&&payActive().vault)?'<button class="btn" style="padding:16px;font-size:16px" onclick="wizDeclineLink(\''+cid+'\')">💵 Text them a pay link</button>':'')+
     '<button class="back" style="padding:16px;font-size:16px" onclick="wizDeclinePnp()">📋 Leave it — picked up, not paid</button>'+
     '</div><p class="help" style="margin:8px 0 0">Either way the clothes are delivered and the '+(ds.length?money(tot):'amount owed')+
     ' is already on the office\u2019s <b>Needs Collection</b> list — nothing is lost.</p></div>';
  return h;
}
/* @route @wizard @card — after a decline */
function wizDeclineLink(cid){
  try{ payLinkAsk(cid); }catch(e){ toast('Could not send the link \u2014 it stays on the collection list'); }
  wizPhaseNext();
}
/* @route @wizard @collections — after a decline */
function wizDeclinePnp(){
  var w=wizGet();
  if(w){ try{ logEvent('PNP after decline', custName(wizWho()||cust(w.cid))+' · driver accepted picked-up-not-paid at the door'); saveDB(); }catch(e){} }
  wizPhaseNext();
}
/* @route @collections @money — what this customer's open chase records are owed NOW */
function routeOwedNow(cid){
  var recs=(DB.collections||[]).filter(function(r){ return r && r.customerId===cid && r.status==='open' && r.reason!=='card-unconfirmed'; });
  var tot=0, live=[], all=collectionOwedAll(recs);
  recs.forEach(function(r){
    var owed=Math.round((all[r.id]||0)*100)/100;
    if(owed>0.004){ tot=Math.round((tot+owed)*100)/100; live.push({rec:r, owed:owed}); }
    else if(collectionOwedNow(r)<=0.004 && collectionHeldCap(r)<=0.004) collectionClose(r,'collected','Already collected elsewhere');
  });
  return {total:tot, items:live};
}
/* @route @money @collections — the cash / check box at the door, for exactly what is owed now */
function routeTenderAsk(cid, how){
  var c=cust(cid); if(!c) return;
  var st=routeOwedNow(cid);
  if(!(st.total>0.004)){ saveDB(); toast('Nothing left to collect'); wizPhaseNext(); return; }
  modal('<h2>'+(how==='Cash'?'💵 Cash':'🧾 Check')+' at the door</h2>'+
    '<p class="muted">'+esc(custName(c))+' \u00b7 owed <b>'+money(st.total)+'</b></p>'+
    '<label>How much were you handed? $</label>'+
    '<input id="rtTender" type="tel" inputmode="decimal" value="'+st.total.toFixed(2)+'" '+
      'oninput="routeTenderCalc('+st.total+')" style="font-size:22px;font-weight:800;padding:10px;width:100%">'+
    '<div id="rtChange" class="muted" style="margin-top:8px;font-size:15px"></div>'+
    '<div id="rtExtra" style="margin-top:8px"></div>'+
    '<div class="row mid" style="margin-top:12px"><button class="btn green" style="flex:1;padding:15px;font-size:16px" '+
      'onclick="routeTenderDo(\''+cid+'\',\''+how+'\','+st.total+')">\u2713 Take it</button>'+
      '<button class="back" style="flex:1;padding:15px" onclick="closeModal()">Cancel</button></div>');
  routeTenderCalc(st.total);
}
/* @route @money — the change owed at the door, or what would go on account as credit instead */
function routeTenderCalc(owed){
  var el=document.getElementById('rtTender'); if(!el) return;
  var got=Math.round((parseFloat(String(el.value).replace(/[^0-9.]/g,''))||0)*100)/100;
  var extra=Math.round((got-owed)*100)/100;
  var box=document.getElementById('rtChange'), ex=document.getElementById('rtExtra');
  if(box) box.innerHTML = extra>0.004 ? ('Over by <b>'+money(extra)+'</b>')
    : (extra<-0.004 ? ('<b style="color:#c0392b">Short by '+money(-extra)+'</b> \u2014 a part payment cannot be taken here. Take the full amount, or leave it as picked-up-not-paid.')
    : 'Exact \u2014 no change');
  if(ex) ex.innerHTML = extra>0.004
    ? ('<div style="font-weight:600;margin-bottom:5px">What about the extra '+money(extra)+'?</div><div class="row" style="gap:8px">'+
       '<button class="btn'+(window.__rtKeep?'':' green')+'" style="flex:1" onclick="window.__rtKeep=false;routeTenderCalc('+owed+')">💵 Give change</button>'+
       '<button class="btn'+(window.__rtKeep?' green':'')+'" style="flex:1" onclick="window.__rtKeep=true;routeTenderCalc('+owed+')">🎟 Keep as credit</button></div>')
    : '';
}
/* @route @money @collections @credit — take cash / check at the door */
function routeTenderDo(cid, how, owed){
  var c=cust(cid); if(!c) return;
  var el=document.getElementById('rtTender');
  var _raw=String((el&&el.value)||'');
  if(/-/.test(_raw)){ toast('That looks like a negative amount — type what you were handed'); return; }
  var got=Math.round((parseFloat(_raw.replace(/[^0-9.]/g,''))||0)*100)/100;
  if(!(got>0.004)){ toast('Enter what you were handed'); return; }
  if(window.__rtBusy) return; window.__rtBusy=true;
  try{
    var st=routeOwedNow(cid);
    if(got < st.total - 0.004){
      toast('⚠️ That is '+money(st.total-got)+' short of the '+money(st.total)+' owed — take the full amount, or leave it as picked-up-not-paid');
      logEvent('Route part-payment refused', custName(c)+' · offered '+money(got)+' against '+money(st.total)+' owed');
      window.__rtBusy=false; return;
    }
    st.items.sort(function(a,b){ return (a.rec.ts||0)-(b.rec.ts||0); });
    st.items.forEach(function(it){
      if(Math.abs(it.rec.amount-it.owed)>0.004){ it.rec.amount=it.owed; it.rec._t=hlcNow(); }
      collectionSettle(it.rec, c, (it.rec.orderId?order(it.rec.orderId):null), how, how);
    });
    var extra=Math.round((got-st.total)*100)/100;
    if(extra>0.004){
      if(window.__rtKeep){ c.credit=Math.round(((c.credit||0)+extra)*100)/100; c._t=hlcNow();
        logEvent('Store credit from route overpayment', custName(c)+' \u00b7 +'+money(extra)+' \u00b7 kept as credit at her request');
        toast('🎟 '+money(extra)+' kept as credit'); }
      else { logEvent('Change given on the route', custName(c)+' \u00b7 '+money(extra)+' back'); toast('💵 Give '+money(extra)+' change'); }
    }
    saveDB();
  } finally { window.__rtBusy=false; window.__rtKeep=false; }
  closeModal();
  wizPhaseNext();
}
/* @route @money — close a batched route checkout once every order in it has answered */
function finishRouteBatch(bat){ var c=cust(bat.cid); saveDB();
  if(bat.count>0){ var _bt=custNotify(c,'delivered',TW.own(S(),'delivered')?TW.fill(TW.own(S(),'delivered'),{name:smsGreetName(c),orders:bat.count===1?'order has':bat.count+' orders have',total:money(bat.total)})  :SHOP.NAME+': '+(smsGreetName(c)||'')+', your '+(bat.count===1?'order has':bat.count+' orders have')+' been delivered. Total '+money(bat.total)+'. Thank you!',{custId:bat.cid,quiet:true});
    logEvent(_bt.sent?'Delivery receipt sent':'Delivery receipt NOT texted',(c?(c.email||fmtPhone(c.phone)):'—')+' · '+bat.count+' order(s) '+money(bat.total)+(_bt.sent?'':' — '+_bt.reason)); }
  var _m={card:'💳 charged to card',cash:'💵 Cash',check:'🧾 Check',link:'🔗 card link sent — awaiting payment',none:'✓ nothing was due',account:(c&&c.isAccount?'🧾 on account':'📋 collect later'),declined:'❌ card declined — owed, on the Needs-Collection list',notcharged:'↩️ card NOT charged — owed, on the Needs-Collection list',unclear:'⚠️ card answer lost — held for the office, do NOT charge again'}[bat.cardOutcome||bat.method||'card']||'';
  toast('✅ Delivered '+bat.count+' order'+(bat.count>1?'s':'')+(_m?' · '+_m:''));
  var _wz=(typeof wizGet==='function')?wizGet():null;
  var _wzWho=(_wz&&_wz.people)?_wz.people[_wz.pi||0]:(_wz&&_wz.cid);
  if(_wz && _wzWho===bat.cid){
    var _pm=(_wz.per=_wz.per||{})[bat.cid]=(_wz.per[bat.cid]||{});
    _pm.count=bat.count; _pm.total=bat.total; _pm.methodLabel=_m||''; wizSave();
    if(_pm.declines&&_pm.declines.length) wizStepTo('declined'); else wizPhaseNext(); return; }
  if(bat.alsoBag){ routeBag(bat.cid); return; }
  go('driver',{route:(c&&c.route)||''});
}
/* @route */
function _routeBatchDrop(){ var b=window.__routeBatch; if(b){ b.remaining--; if(b.remaining<=0){ window.__routeBatch=null; finishRouteBatch(b); } } }
/* @route @money — the only money door on the route */
function routeCheckout(cid, method){ var c=cust(cid); if(!c) return;
  if(typeof acctOnHold==='function' && acctOnHold(billCust(c))){ toast('⛔ On hold — collect '+money(billCust(c).balance||0)+' first'); return; }
  if(method==='account' && !custOnAccount(c) && !isOwner() && !(window.__pnpInit && window.__pnpInit.cid===cid)){
    askText({title:'🛍 PNP — your initials', message:PNP_PROMISE+' Follow up by '+fmtDate(pnpFollowUpBy())+'.', label:'Your initials', required:true, ok:'Initial & release'}, function(_v){
      var _i=String(_v||'').trim().toUpperCase().slice(0,6); if(!_i){ toast('🤝 Initial the follow-up promise to release unpaid'); return; }
      window.__pnpInit={cid:cid, initials:_i}; try{ routeCheckout(cid, method); }finally{ window.__pnpInit=null; }
    });
    return; }
  if(window.__routeBatch){
    var _bAge=Date.now()-(window.__routeBatch.at||0);
    if(_bAge<90000){ toast('⏳ Still finishing the last checkout — give it a second'); return; }
    try{ logEvent('Route batch abandoned', 'a checkout batch was left in flight for '+Math.round(_bAge/1000)+'s — starting a fresh one'); }catch(e){}
    window.__routeBatch=null;
  }
  var ords=routeConfirmOrders(cid);
  if(!ords.length){ toast('Nothing to deliver'); go('driver'); return; }
  creditToDebts(c); creditToOrders(c,ords);
  var bag=((state.params&&state.params.bag)==='yes');
  window.__routeBatch={cid:cid,remaining:ords.length,count:0,total:0,alsoBag:bag,method:method,at:Date.now()};
  if(method==='card'){
    try{ deliverStopCard(cid, ords.map(function(o){ return o.id; })); }catch(e){ ords.forEach(function(){ _routeBatchDrop(); }); }
    return;
  }
  ords.slice().forEach(function(o){ try{
    var t=computeTotals(o); var open=Math.max(0,Math.round((t.total-(o.creditApplied||0)-orderPaidTotal(o))*100)/100);
    if(open>0){
      if(method==='cash'||method==='check'){ var lbl=(method==='cash'?'Cash':'Check'); payRow({orderId:o.id,customerId:c.id,amount:open,method:lbl,storeId:o.storeId,route:true}); o.paymentStatus='paid'; o.payMethod=lbl; }
      else if(method==='link'){ o.paymentStatus='unpaid'; o.payMethod='Pay link (pending)'; collectionAdd(o,c,open,'link','link-sent','Pay link texted — awaiting payment'); }
      else if(method==='account'){ var _onAcct=custOnAccount(c); arBill(c,o,open,(_onAcct?'Account (route delivery)':'Owed on delivery (PNP)'),(_onAcct?null:{kind:'account',reason:'deferred',msg:'Driver marked PNP — picked up, not paid'})); if(_onAcct){ o.paymentStatus='on account'; o.payMethod='Account'; } else { o.paymentStatus='unpaid'; o.payMethod='PNP'; pnpFlagForReview(o,'Route delivery — driver marked PNP',open,(window.__pnpInit&&window.__pnpInit.cid===c.id)?window.__pnpInit.initials:''); } }
    } else { o.paymentStatus='paid'; }
    o._t=hlcNow(); finishDelivered(o,c,t,{from:state.screen});
  }catch(e){ _routeBatchDrop(); } });
  if(method==='link'){ try{ payLinkAsk(cid); }catch(e){} }
}
/* @order @report — today, in the shop’s timezone—the one string every date field, promise date and checklist bucket is keyed on */
function todayISO(){ const d=new Date(); return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @payroll @render — a date with its weekday, so a punch can be checked against memory */
function fmtDayDate(s){ try{ var d=new Date(String(s)+'T12:00:00'); return d.toLocaleDateString([], {weekday:'long', month:'short', day:'numeric'}); }catch(e){ return s; } }
/* @route — the next route day */
function nextRouteWed(){ var d=new Date(); while(d.getDay()!==3) d.setDate(d.getDate()+1); return isoLocal(d); }
/* @route — any date moved to that day or the next Wednesday, the route's day */
function snapToWed(iso){ var d=new Date((iso||'')+'T00:00:00'); if(isNaN(d)) d=new Date(nextRouteWed()+'T00:00:00'); while(d.getDay()!==3) d.setDate(d.getDate()+1); var g=0; while(isClosedDay(d) && g++<60) d.setDate(d.getDate()+7); return isoLocal(d); }
/* @render — the Cancel footer, the twin of rowClose */
function rowCancel(label){ return '<div class="row end"><button class="back" onclick="closeModal()">'+(label||'Cancel')+'</button></div>'; }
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
/* @route @order — the loading-board door to re-promise a straggler */
function routePushWeek(oid){ var o=order(oid); if(!o) return; var c=cust(o.customerId)||{};
  modal('<h2>📆 Re-promise '+esc(o.number)+'</h2><p class="muted">'+esc(custListLabel(c)||'')+' · '+(pricing.wfQty(o)?esc(pricing.wfQty(o,'pc')):orderPieces(o)+' pc')+' · currently due '+esc(fmtDate(o.promise||''))+'.<br>Pick the Wednesday it should ride — it moves off this run\'s loading list.</p>'+
    '<div class="row" style="gap:8px;flex-wrap:wrap">'+routeWedButtons(oid,1)+'</div>'+rowCancel()); }
/* @route @log — record what happened at a stop */
function routeLogAdd(type,custId,orderId){ DB.routeLog=DB.routeLog||[]; DB.routeLog.push({id:uid(),ts:Date.now(),type:type,custId:custId,orderId:orderId||'',by:(empName()||'—'),route:(cust(custId)||{}).route||''}); if(DB.routeLog.length>1000) DB.routeLog=DB.routeLog.slice(-1000); }
/* @route @bag — did this customer's bag get picked up on TODAY's run? */
function routeBagToday(c){ if(!c || !c.bagPicked || !c.bagOrderId) return false; var o=order(c.bagOrderId); if(!o) return false; var d=new Date(); d.setHours(0,0,0,0); return (o.createdAt||0)>=d.getTime(); }
/* @route @stop @log — no pickup at this door today */
function routeNoPickup(cid){ var c=cust(cid); if(!c) return; try{ if(window.__bagAsk) window.__bagAsk.delete(cid); }catch(_e){} c.needsPickup=false; c.bagPicked=false; c.pickupDate=''; c._t=hlcNow(); logEvent('No pickup', (custListLabel(c))); routeLogAdd('nopickup', cid); saveDB(); toast('✓ Stop closed — no pickup'); go('driver'); }
/* @route @bag @pickup — record a bag picked up at a door */
function routeBag(cid, opts){ var c=cust(cid); if(!c) return; opts=opts||{}; try{ if(window.__bagAsk) window.__bagAsk.delete(cid); }catch(_e){}
  var _note=String(opts.note==null?'':opts.note).trim().slice(0,500);
  if(opts.ensure){
    var _d0=new Date(); _d0.setHours(0,0,0,0); var _st=_d0.getTime();
    var _dupe=(DB.orders||[]).filter(function(o){ return o && o.customerId===cid && o.uncounted &&
        o.status==='Received' && (o.createdAt||0)>=_st; })[0];
    if(_dupe){ if(_note){ _dupe.bagNote1074=_note; saveDB(); }
      toast('🛍 Already recorded · '+_dupe.number+(_note?' — your 🔔 reminder is on it':'')); go('driver'); return; }
  }
  else if(routeBagToday(c)){ var ex=order(c.bagOrderId);
    if(ex && ex.uncounted && ex.status==='Received' && !(ex.lines||[]).length){ DB.orders=DB.orders.filter(function(x){ return x.id!==c.bagOrderId; }); logEvent('Happy Bag undone', (ex.number||'')+' · '+custListLabel(c)); c.bagPicked=false; c.bagOrderId=null; c._t=hlcNow(); saveDB(); toast('Bag pickup removed'); go('routeStop',{cid:cid}); return; }
    toast('That happy bag is already being processed — leaving it.'); return; }
  if(!c.mainStore){ toast('🏪 '+custName(c)+' has no main store — set it on their card, then take the bag'); return; }
  var _shut=(S().shutStores||{})[String(c.mainStore)]; if(_shut){ toast('🏪 '+_shut+' is closed — open '+custName(c)+'\'s card, pick the store they use now and Save, then take the bag'); return; }
  var store=c.mainStore; var num=genOrderNumber(store);
  var o={id:uid(),number:num,customerId:cid,storeId:store,rungStore:homeStore(),status:'Received',kind:'express',pieceCount:0,quickCount:0,uncounted:true,pressType:'Happy Bag',promise:(custIsRoute(c)?routePromise(store):promiseDefault(store)),comments:'Happy Bag picked up on route — uncounted, count at plant',orderUpcharges:[],splits:[],paymentStatus:'unpaid',rackLoc:'',rush:false,alterations:false,createdAt:Date.now(),lines:[]};
  if(_note) o.bagNote1074=_note;
  DB.orders.push(o); c.bagPicked=true; c.bagOrderId=o.id; c.needsPickup=false; c.pickupDate=''; c._t=hlcNow();
  logEvent('Happy Bag (route)', num+' · '+custListLabel(c)+' — picked up, uncounted'); routeLogAdd('happybag', cid);
  custNotify(c,'route-pickup', TW.own(S(),'taken')?TW.fill(TW.own(S(),'taken'),{name:smsGreetName(c)})  :SHOP.NAME+': We just picked up your laundry, '+smsGreetName(c)+'! We\'ll bring it back clean and text you when it\'s delivered. Thank you!', {custId:cid});
  saveDB(); toast('🛍 Happy bag created · '+num+(_note?' · 🔔 reminder on it':'')+' — stop closed'); go('driver'); }
/* @customer — is this record a place of business—an identity question, deliberately not a billing flag */
function custIsBiz(c){ return !!(c && (c.isBusiness || String(c.business||'').trim())); }
/* @route @order @customer — the list of stops, the driver's walk through them, and pausing (src/routedoor/03-stops.js) */
/* @route @stop — everyone behind one door, by the same definition the board and the wizard both use */
function stopMembers(sc){ if(!sc) return [];
  var key=stopKeyOf(sc);
  return (DB.customers||[]).filter(function(x){ return x && x.id!==sc.id && stopKeyOf(x)===key; }); }
/* @route @stop — the one identity of a physical door */
function stopKeyOf(c){ if(!c) return '';
  var rt=String(c.route||'').trim().toLowerCase();
  var sn=(c.stop==null||c.stop==='')?null:Number(c.stop);
  if(rt && sn!=null && !isNaN(sn) && sn>0) return 'p|'+rt+'|'+sn;
  return 'c|'+c.id; }
/* @route @stop — which record NAMES a door, so the driver reads the name that is on the building */
function stopHeadOf(list){ if(!list || !list.length) return null;
  var biz=list.filter(custIsBiz);
  return (biz.length?biz:list).slice().sort(function(a,b){
    return String(custListLabel(a)).localeCompare(String(custListLabel(b))) || String(a.id).localeCompare(String(b.id));
  })[0]; }
/* @order @render — the coloured badge for an order’s status, and the one place Split is written out as "Split into bags"—a bare status a customer would otherwise read as an error */
function statusPill(s){ const m={Received:'rec',Detailed:'det',Assembled:'asm',Racked:'rack',Ready:'ready',PickedUp:'done',Void:'void',Split:'done'}; return '<span class="pill '+(m[s]||'rec')+'">'+(s==='Split'?'Split into bags':s)+'</span>'; }
/* @route @render — a route day as a short label */
function dayChipLabel(iso){ var p=iso.split('-'); var dt=new Date(+p[0],+p[1]-1,+p[2]); var lbl=dt.toLocaleDateString([],{month:'short',day:'numeric'}); if(iso===isoLocal(new Date())) return 'Today · '+lbl; if(iso===defaultRouteDay()) return 'Next run · '+lbl; return lbl; }
/* @route — ⚠️ Deliberately returns false */
function routeMode(){ return false; }
/* @route @render — the parked-repaint badge every HOLD screen renders */
function routeNewInfoBar(){ return '<div id="routeNewInfo" onclick="routeRefreshNow()" style="display:'+(SYNC.pendingView?'':'none')+';cursor:pointer;background:#11314f;color:#ffd98a;border:1px solid #e6a92e;border-radius:9px;padding:9px 11px;margin-bottom:8px;font-size:13.5px;text-align:center">'+(SYNC.pendingView?'⟳ New info came in from the shop — tap to refresh <b>(your work is already saved)</b>':'')+'</div>'; }
/* @route @stop — open or close one stop on the driver's list */
function routeToggleStop(stopKey){ window.__routeOpen=window.__routeOpen||{}; window.__routeOpen[stopKey]=!window.__routeOpen[stopKey]; try{ render(); }catch(e){} }
/* @route @customer @driver */
function rtCustLink(x, label){ return '<span role="button" class="rt-cust" data-cid="'+esc(x.id)+'" style="color:#1f5fa8;text-decoration:underline;text-underline-offset:3px;cursor:pointer" onclick="routeCustCard(this.dataset.cid,event)">'+esc(label)+'</span>'; }
/* @route @driver @stop @render — the driver's list */
function renderDriver(){
  const routes=S().routes&&S().routes.length?S().routes:[SHOP.ROUTE.name];
  let sel=state.params.route; if(!sel||routes.indexOf(sel)<0){ sel=routes.filter(function(r){return routeCustomersOn(r).some(function(c){return c.needsPickup;});})[0]||routes[0]; }
  let h=hubConnectBanner();
  if(routeMode()){ var _me=(DB.employees.find(function(x){return x.id===state.employeeId;})||{}); var _fn=((_me.name||'')+'').split(' ')[0]; h+='<div class="panel" style="background:#11314f;color:#fff;padding:14px 16px;margin-bottom:10px"><div style="font-size:20px;font-weight:800">🚐 '+(_fn?esc(_fn)+'’s Route':'My Route')+'</div><div style="opacity:.85;font-size:13px">'+esc(fmtDate(todayISO()))+'</div></div>'; }
  else { h+=backBar('🧭 Driver'); }
  h+='<div class="panel"><div class="row between"><div>Route: <select onchange="go(\'driver\',{route:this.value})">'+routes.map(rt=>'<option '+(rt===sel?'selected':'')+'>'+esc(rt)+'</option>').join('')+'</select></div><button class="back" onclick="go(\'driver\',{route:'+jsArg(sel)+'})">↻ Refresh</button></div></div>';
  SYNC.pendingView=false;
  h+=routeNewInfoBar();
  h+='<div class="panel" id="pickupInbox" style="display:none"></div>';
  h+='<button class="btn" style="width:100%;background:#2e8b57;margin-bottom:6px" onclick="routeRack()">📷 Scan an order to rack</button>';
  h+='<button class="btn" style="width:100%;margin-bottom:8px" onclick="go(\'routeList\',{route:'+jsArg(sel)+'})">👥 Everyone on the route — add a stop</button>';
  h+=notRackedDueHTML(sel);
  h+=unplacedJointHtml();
  const rc=routeCustomersOn(sel); const stopMap={};
  var _day=state.params.day||routeWeds(1)[0]; var _cur=(_day===routeWeds(1)[0]);
  var _stopAt=function(c){ var k=stopKeyOf(c); var st=stopMap[k]; if(!st) st=stopMap[k]={key:k,c:c,pickup:false,orders:[],who:[],pickers:[]}; if(st.who.indexOf(c)<0) st.who.push(c); return st; };
  rc.filter(c=> stopOnRun(c,_day,_cur) ).forEach(c=>{ var st=_stopAt(c); st.pickup=true; if(st.pickers.indexOf(c)<0) st.pickers.push(c); if(stopCarried(c,_day,_cur)){ st.carried=c.pickupDate; } });
  if(_cur){ var _altW=altStopLists(); if(_altW.going.length+_altW.at.length>0) rc.filter(function(c){ return c.altVendor && !altStopClosedToday(c.id) && c.skipPickup!==_day; }).forEach(function(c){ _stopAt(c); }); }
  if(_cur) DB.orders.filter(o=>{ const c=cust(o.customerId); return c&&String(c.route||'').trim()===sel&&['Ready','Racked'].includes(o.status)&&(!o.deliverAfter||o.deliverAfter<=_day); }).forEach(o=>{ const c=cust(o.customerId); if(!c) return; _stopAt(c).orders.push(o); });
  if(_cur){ var _pz=wizPausedAll(), _aw=wizGet(); if(_aw && _aw.moved && !_pz[_aw.cid]) _pz[_aw.cid]=_aw;
    Object.keys(_pz).forEach(function(k){ var pc=cust(k); if(pc && String(pc.route||'').trim()===sel) _stopAt(pc).paused=_pz[k]; }); }
  if(_cur && window.__bagAsk && window.__bagAsk.size){ Array.from(window.__bagAsk).forEach(function(cid){ var c=cust(cid); if(c && c.route===sel){ _stopAt(c).bagAsk=true; } }); }
  Object.keys(stopMap).forEach(function(k){ var st=stopMap[k];
    var all=rc.filter(function(x){ return stopKeyOf(x)===k; });
    var hd=stopHeadOf(all.length?all:st.who); if(hd) st.c=hd; });
  const stops=Object.keys(stopMap).map(k=>stopMap[k]).sort((a,b)=>((a.c.stop||999)-(b.c.stop||999)));
  h+='<h3 style="margin:14px 4px 8px">'+(routeMode()?(stops.length?'📍 '+stops.length+' stop'+(stops.length!==1?'s':'')+' to go':'✓ Route complete'):'🚐 Today\'s run — '+stops.length+' stop'+(stops.length!==1?'s':''))+'</h3>';
  if(!stops.length) h+='<div class="panel" style="text-align:center;padding:22px"><div style="font-size:40px">'+(routeMode()?'🎉':'✓')+'</div><p class="muted">'+(routeMode()?'All stops done — nice work!':'No pickups or ready deliveries on this route yet.')+'</p></div>';
  stops.forEach(s=>{ const c=s.c;
    var addr=driverAddr(c); if(!addr){ for(var _ai=0;_ai<s.who.length && !addr;_ai++) addr=driverAddr(s.who[_ai]); }
    var _held=s.who.filter(function(x){ return (typeof acctOnHold==='function') && acctOnHold(x); });
    const hold=_held.length>0;
    var _open=!!(window.__routeOpen&&window.__routeOpen[s.key]); var _pcs=s.orders.reduce(function(t,o){return t+(pricing.wfQty(o)?pricing.wfPieces(o):orderPieces(o));},0)  , _bags=s.orders.reduce(function(t,o){return t+orderBags(o);},0);
    var _altC=[c].concat(s.who).filter(function(x){ return x && x.altVendor; })[0]||null, _altN=_altC?altStopLists():null;
    var _altOnly=!!_altC && altDoorOnly(c, s.paused), _pk=_altC?s.pickers.filter(function(x){ return !x.altVendor; }):s.pickers;
    h+='<div class="panel" style="padding:14px'+(hold?';background:#fdeaea':'')+'">';
    h+='<div style="font-size:18px;font-weight:800;cursor:pointer" onclick="routeToggleStop('+jsArg(s.key)+')">'+rtCustLink(c, (c.stop?c.stop+'. ':'')+custListLabel(c))+' <span class="muted" style="font-size:14px">'+(_open?'▾':'▸')+'</span></div>';
    if(s.who.length>1) h+='<div class="muted" style="margin:2px 0;font-size:13px">🧑 '+s.who.length+' customers here: '+s.who.map(function(x){ return rtCustLink(x, custName(x)); }).join(' · ')+'</div>';
    if(addr) h+='<div class="muted" style="margin:2px 0">📍 '+esc(addr)+'</div>';
    if(c.routeNotes) h+='<div style="margin:4px 0;font-size:14px">📝 '+esc(c.routeNotes)+'</div>';
    var _pkWho=(s.who.length>1 && _pk.length && _pk.length<s.who.length) ? ' <span class="muted" style="font-size:12px">('+_pk.map(function(x){ return esc(custName(x)); }).join(', ')+')</span>' : '';
    h+='<div style="margin:6px 0;cursor:pointer" onclick="routeToggleStop('+jsArg(s.key)+')">'+(_altC?'<span class="pill" style="background:#6b3fa0;color:#fff">🧵 ALTERATIONS · '+_altN.going.length+' to drop off · '+_altN.at.length+' at the tailor</span> <span class="muted" style="font-size:12px">'+(_open?'▾ collapse':'▸ pieces')+'</span> ':'')+(s.pickup&&_pk.length?'<span class="pill ready">📥 PICKUP</span>'+_pkWho+' ':'')+(s.carried?'<span class="pill" style="background:#e8a13a;color:#fff" title="Was flagged for '+esc(s.carried)+' and never collected — carried onto today\'s run">⏭ CARRIED OVER from '+esc(dayChipLabel(s.carried))+'</span> ':'')+(s.orders.length?'<span class="pill rack">📤 '+s.orders.length+' order'+(s.orders.length>1?'s':'')+' · '+_bags+' bag'+(_bags>1?'s':'')+' · '+(pricing.wfQty(s.orders)?esc(pricing.wfQty(s.orders,'pc')):_pcs+' pc')+'</span> <span class="muted" style="font-size:12px">'+(_open?'▾ collapse':'▸ orders + splits')+'</span>':'')+'</div>';
    if(_open && s.orders.length){ h+='<div style="margin:0 0 8px;border-left:3px solid #cfe0f3;padding-left:8px">';
      s.orders.forEach(function(o){ var t=computeTotals(o); var loaded=(o.status==='Racked');
        var _own=cust(o.customerId); var _whose=(_own && _own.id!==c.id) ? ' <span class="pill" style="background:#e8f0fa;color:#2b5f96">🧑 '+esc(custName(_own))+'</span>' : '';
        h+='<div class="list-item" style="cursor:pointer" onclick="go(\'order\',{orderId:\''+o.id+'\'})"><div style="flex:1;min-width:0"><b>'+esc(o.number)+'</b>'+_whose+' · '+orderBags(o)+' bag'+(orderBags(o)>1?'s':'')+' · '+(pricing.wfQty(o)?esc(pricing.wfQty(o,'pc')):orderPieces(o)+' pc')+' · '+money(t.total)+'<br>'+statusPill(o.status)+(loaded?' <span class="pill rack">on the van</span>':' <span class="pill" style="background:#e8a13a;color:#fff">not loaded</span>')+(o.rackLoc?' <span class="muted" style="font-size:12px">'+esc(o.rackLoc)+'</span>':'')+'</div><span class="muted" style="white-space:nowrap">pieces ✂️ ›</span></div>'; });
      h+='<p class="help" style="margin:3px 0 0">Tap an order to open its pieces and split something off.</p></div>'; }
    if(_open && _altC){ h+='<div style="margin:0 0 8px;border-left:3px solid #d9c8ee;padding-left:8px">';
      [['🧵 To drop off',_altN.going],['🏠 At the tailor',_altN.at]].forEach(function(g){ h+='<div style="font-weight:700;font-size:13px;margin:4px 0 2px">'+g[0]+' ('+g[1].length+')</div>';
        if(!g[1].length) h+='<div class="muted" style="font-size:12.5px">none</div>';
        g[1].forEach(function(o){ var _ow=cust(o.customerId); h+='<div class="muted" style="font-size:12.5px"><b>'+esc(o.number)+'</b>'+(_ow?' · '+esc(custName(_ow)):'')+'</div>'; }); });
      h+='</div>'; }
    if(s.bagAsk && !s.orders.length && !s.pickup) h+='<div style="margin:0 0 6px;font-weight:700;color:#2f7a45">✅ Delivered — pick up a bag here too?</div>';
    if(s.paused && !_altOnly){ var _pw=s.paused, _pp=cust((_pw.people||[])[_pw.pi||0]); var _stl={count:'the count',confirm:'the count',checkout:'checkout',declined:'the declined card',neworder:'the bag question',nextstop:'the last screen'}[_pw.step]||'part-way';
      h+='<div style="margin:0 0 8px;padding:8px 10px;border-radius:6px;background:#fff6e6;border:2px solid #c47f17;font-weight:700">⏸ Unfinished — you left at '+esc(_stl)+(_pp?' for '+esc(custName(_pp)):'')+'. Tap below to pick up where you left off.</div>'; }
    _held.forEach(function(x){ h+='<div class="pill" style="background:#c0392b;color:#fff;margin-bottom:6px;display:block">⛔ DO NOT DELIVER to '+esc(custName(x))+' · collect '+money(x.balance||0)+'</div>'; });
    h+='<div class="row" style="gap:8px;flex-wrap:wrap">';
    if(c.phone) h+='<a class="btn" href="tel:'+esc(c.phone)+'" style="flex:1;text-align:center;min-width:90px">📞 Call</a>';
    if(c.phone) h+='<a class="btn" href="sms:'+esc(c.phone)+'" style="flex:1;text-align:center;min-width:90px">💬 Text</a>';
    if(addr) h+='<a class="btn" href="'+esc(mapsUrl(addr))+'" target="_blank" rel="noopener" style="flex:1;text-align:center;min-width:90px">🧭 Navigate</a>';
    h+='</div><div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">';
    if(_altC) h+='<button class="btn green" style="flex:1;min-width:150px;font-weight:700;padding:14px" onclick="routeAltStop('+jsArg(_altC.id)+')">🧵 Scan alterations in &amp; out →</button>';
    if(_altOnly){   }
    else if(s.orders.length){
      h+='<button class="btn green" style="flex:1;min-width:150px;font-weight:700;padding:14px" onclick="wizStart(\''+(s.paused?s.paused.cid:c.id)+'\')">'+(s.paused?'▶ Finish this stop':'📦 Start this stop')+' →</button>';
    } else {
      h+='<button class="btn green" style="flex:1;min-width:150px;font-weight:700;padding:14px" onclick="wizStart(\''+(s.paused?s.paused.cid:c.id)+'\')">'+(s.paused?'▶ Finish this stop':'📦 Start this stop')+' →</button>';

    }
    h+='</div></div>';
  });
  if(_cur){ var _pu=routePushedToday(sel); if(_pu.length){ h+='<div class="panel" style="background:#fff6e6;border:1px solid #e3b464;padding:10px 12px"><div style="font-weight:800;margin-bottom:4px">📅 Pushed to next week today ('+_pu.length+')</div>';
    _pu.forEach(function(p){ h+='<div class="list-item" style="padding:6px 8px"><div style="flex:1;min-width:0">'+(p.c.stop?p.c.stop+'. ':'')+esc(custListLabel(p.c))+' <span class="muted" style="font-size:12.5px">· '+p.orders.length+' order'+(p.orders.length>1?'s':'')+' → '+esc(fmtDate(p.when))+'</span></div><button class="back" style="white-space:nowrap" onclick="routeUndoDefer('+jsArg(p.c.id)+')">↩ Deliver today after all</button></div>'; });
    h+='</div>'; } }
  if(routeMode()){ h+='<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:20px;justify-content:center">'+'<button class="back" onclick="signOut()">🔓 Clock out</button>'+(can('admin')?'<button class="back" onclick="openFullApp()">⚙ Full app</button>':'')+'<button class="back" onclick="setRoutePhone('+(isRoutePhonePinned()?'false':'true')+')">'+(isRoutePhonePinned()?'📌 Unpin this phone':'📌 Pin as route phone')+'</button>'+'</div>'; }
  setTimeout(loadPickupInbox,30); return h;
}
var WIZ_STEPS=['confirm','checkout','neworder','nextstop'];
/* @route @wizard @stop — who the wizard will walk here */
function wizPeopleAt(stopCid){
  var sc=cust(stopCid); if(!sc) return [];
  var here=[sc].concat((typeof stopMembers==='function'?stopMembers(sc):[]) || []);
  var seen={}, out=[];
  here.forEach(function(c){
    if(!c || seen[c.id]) return; seen[c.id]=1;
    var hasOut=routeConfirmOrders(c.id).length>0;
    var wants=!!c.needsPickup || !!c.alwaysPickup;
    if(c.altVendor && !hasOut) return;
    if(hasOut || wants || c.id===stopCid || custIsBiz(c)) out.push(c);
  });
  var first=out.filter(function(c){ return c.id===stopCid; });
  var rest=out.filter(function(c){ return c.id!==stopCid; })
              .sort(function(a,b){ return String(custListLabel(a)).localeCompare(String(custListLabel(b))); });
  var all=first.concat(rest);
  if(all.length>1){
    var s0=all[0];
    if(!routeConfirmOrders(s0.id).length && !s0.needsPickup && !s0.alwaysPickup && !custIsBiz(s0)) all=all.slice(1);
  }
  return all;
}
/* @route @wizard — which customer at this door the wizard is on right now */
function wizWho(){ var w=wizGet(); if(!w) return null; var id=(w.people||[])[w.pi||0]; return id?cust(id):null; }
/* @route @wizard — the slice of the wizard belonging to the customer in hand, created on first touch so no caller has to check for it */
function wizMe(){ var w=wizGet(); if(!w) return null; var id=(w.people||[])[w.pi||0]; if(!id) return null;
  w.per=w.per||{}; if(!w.per[id]) w.per[id]={bags:0,pieces:0,expBags:0,expPieces:0,method:'',methodLabel:'',bag:null,count:0,total:0,declines:[]};
  return w.per[id]; }
/* @route @wizard — the delivery wizard’s state, from memory or from localStorage after a phone discarded the backgrounded tab */
function wizGet(){
  if(window.__wiz) return window.__wiz;
  try{ var raw=localStorage.getItem('dcpos_wiz'); if(raw){ var w=JSON.parse(raw);
    if(w && w.cid && (Date.now()-(w.at||0))<6*3600*1000){ window.__wiz=w; return w; } } }catch(e){}
  return null;
}
/* @route @wizard — mirror the wizard to localStorage so a phone that discards a backgrounded tab returns her to the step she left */
function wizSave(){ try{ if(window.__wiz){ window.__wiz.at=Date.now(); localStorage.setItem('dcpos_wiz', JSON.stringify(window.__wiz)); } else localStorage.removeItem('dcpos_wiz'); }
  catch(e){

    if(!window.__wizSaveWarned){ window.__wizSaveWarned=true;
      try{ toast('⚠️ This phone will not save your place — finish the stop before switching apps'); }catch(_e){} } } }
/* @route @wizard — end the wizard and forget its state, in memory and on disk */
function wizClear(){ var w=window.__wiz||wizGet(); if(w && w.cid) wizPausedSet(w.cid,null); window.__wiz=null; wizSave(); }
/* @route @wizard — every parked stop on this device, stale ones */
function wizPausedAll(){ try{ var m=JSON.parse(localStorage.getItem('dcpos_wizPaused')||'{}')||{}, now=Date.now(), out={};
    Object.keys(m).forEach(function(k){ var w=m[k]; if(w && w.cid===k && (now-(w.at||0))<6*3600*1000) out[k]=w; }); return out; }catch(e){ return {}; } }
/* @route @wizard — park */
function wizPausedSet(cid,w){ try{ var m=wizPausedAll(); if(w) m[cid]=w; else delete m[cid]; localStorage.setItem('dcpos_wizPaused', JSON.stringify(m)); }catch(e){} }
/* @route @wizard — park a stop that has made progress */
function wizPark(w){ if(!w || !w.cid || !w.moved) return false; w.at=Date.now(); wizPausedSet(w.cid,w); return true; }
/* @route @wizard — the first screen at or after person pi in round st, walking on through the later rounds */
function wizSeek(w, st, pi){
  var phases=['confirm','checkout','neworder']; var ppl=w.people||[];
  for(;;){
    while(pi<ppl.length && !wizPhaseEligible(ppl[pi],st)) pi++;
    if(pi<ppl.length){ w.pi=pi; w.step=st; return; }
    var ni=phases.indexOf(st)+1;
    if(ni<=0 || ni>=phases.length){ w.pi=0; w.step='nextstop'; return; }
    st=phases[ni]; pi=0;
  }
}
/* @route @wizard — pick a parked stop back up */
function wizResume(w){
  var ppl=(w.people||[]).slice(); wizPeopleAt(w.cid).forEach(function(c){ if(ppl.indexOf(c.id)<0) ppl.push(c.id); }); w.people=ppl;
  w.per=w.per||{};
  ppl.forEach(function(pid){ var e=wizExpected(pid); var m=(w.per[pid]=w.per[pid]||{}); m.expBags=e.bags; m.expPieces=e.pieces; if(!m.touched){ m.bags=e.bags; m.pieces=e.pieces; } });
  var st=(w.step==='count')?'confirm':w.step;
  if(st==='confirm' || st==='checkout' || st==='neworder') wizSeek(w, st, Math.max(0, w.pi||0));
  else w.step=st;
  wizSave();
}
/* @route @wizard — the bags and pieces the system expects to hand over to this customer */
function wizExpected(cid){
  var ords=routeConfirmOrders(cid), bags=0, pcs=0;
  ords.forEach(function(o){ bags+=orderBags(o); pcs+=(pricing.wfQty(o)?pricing.wfPieces(o):(o.pieceCount||0)); });
  return {orders:ords.length, bags:bags, pieces:pcs};
}
/* @route @wizard — the single door into a stop */
function wizStart(cid, quiet){
  var c=cust(cid); if(!c) return;
  var _altAt=[c].concat(stopMembers(c)||[]).filter(function(p){ return p && p.altVendor; })[0], _wz0=wizGet();
  if(_altAt && altDoorOnly(c, (_wz0 && _wz0.cid===cid) ? _wz0 : wizPausedAll()[cid])){
    wizPausedSet(_altAt.id,null); if(c.id!==_altAt.id) wizPausedSet(c.id,null); var _cw=wizGet(); if(_cw && (_cw.cid===c.id || _cw.cid===_altAt.id)){ window.__wiz=null; wizSave(); }
    routeAltStop(_altAt.id); return; }
  var cur=wizGet();
  if(cur && cur.cid!==cid){ wizPark(cur); cur=null; }
  var parked=cur || wizPausedAll()[cid] || null;
  if(parked){
    window.__wiz=parked; wizPausedSet(cid,null); wizResume(parked);
    try{ trailAdd('stop-resumed', custName(c)||'', {cid:cid, step:parked.step, person:(parked.people||[])[parked.pi||0]}); }catch(e){}
  } else {
    var people=wizPeopleAt(cid);
    if(!people.length) people=[c];
    window.__wiz={ cid:cid, people:people.map(function(x){ return x.id; }), pi:0, per:{}, step:'count', at:Date.now() };
    wizPrime();
  }
  wizSave();
  if(!quiet) go('routeConfirm',{cid:cid});
}
/* @route @wizard — set up the person in hand, and skip them straight to the bag question when nothing of theirs is on the van */
function wizPrime(){
  var w=wizGet(); if(!w) return;
  (w.people||[]).forEach(function(pid){ var e=wizExpected(pid); var m=(w.per[pid]=w.per[pid]||{});
    m.expBags=e.bags; m.expPieces=e.pieces; if(!m.touched){ m.bags=e.bags; m.pieces=e.pieces; } });
  var ppl=w.people||[]; var i=0; while(i<ppl.length && !wizPhaseEligible(ppl[i],'confirm')) i++;
  if(i<ppl.length){ w.pi=i; w.step='confirm'; } else { w.pi=0; w.step='neworder'; }
  wizSave();
}
/* @route @wizard — does this person get a screen in this phase? Deliveries only for people with something on the van */
function wizPhaseEligible(pid,step){ if(step==='neworder'||step==='nextstop') return true; return routeConfirmOrders(pid).length>0; }
/* @route @wizard — advance within the CURRENT phase to the next eligible person */
function wizPhaseNext(){
  var w=wizGet(); if(!w) return; w.moved=true;
  wizSeek(w, (w.step==='declined'?'checkout':w.step), (w.pi||0)+1);
  wizSave(); try{ render(); }catch(e){}
}
/* @route @wizard — move to a named step and repaint */
function wizStepTo(step){ var w=wizGet(); if(!w) return; w.step=step; w.moved=true; wizSave(); try{ render(); }catch(e){} }
/* @route @wizard — one-tap ± on the driver's count */
function wizBump(field,by){ var w=wizGet(); if(!w) return; var me=wizMe(); if(!me) return;
  me[field]=Math.max(0,(+me[field]||0)+by); me.touched=true; w.moved=true; wizSave(); try{ render(); }catch(e){} }
/* @route @order @rack — the driver's walk: counting bags, confirming, skipping, and stops of the day (src/routedoor/04-walk.js) */
/* @route @wizard — leave a stop without finishing it */
function wizAbandon(){ var w=wizGet();
  if(w){ var _parked=wizPark(w);
    try{ trailAdd(_parked?'stop-paused':'stop-left', custName(cust(w.cid))||'', {cid:w.cid, step:w.step, person:(w.people||[])[w.pi||0]}); }catch(e){}
    if(_parked){ try{ toast('⏸ '+(custName(cust(w.cid))||'Stop')+' paused — it stays on your route; tap it to pick up where you left off'); }catch(e){} } }
  window.__wiz=null; wizSave();
  try{ state.navStack=(state.navStack||[]).filter(function(e){ return !(e && e.screen==='routeConfirm'); }); }catch(e){}
  go('driver'); }
/* @route @wizard — how the driver's count differs from what the system expected, in words */
function wizCountNote(){
  var w=wizGet(); if(!w) return ''; var me=wizMe(); if(!me) return '';
  var db=(+me.bags||0)-(+me.expBags||0), dp=(+me.pieces||0)-(+me.expPieces||0);
  if(!db && !dp) return '';
  var bits=[];
  if(db) bits.push(Math.abs(db)+' '+(Math.abs(db)===1?'bag':'bags')+' '+(db>0?'MORE':'FEWER')+' than the system expected');
  if(dp) bits.push(Math.abs(dp)+' '+(Math.abs(dp)===1?'piece':'pieces')+' '+(dp>0?'MORE':'FEWER')+' than the system expected');
  return bits.join(' \u00b7 ');
}
/* @route @wizard — stamp the driver's bag and piece count on each order being handed over */
function wizStampCount(w){
  var who=wizWho(); var me=wizMe(); if(!who||!me) return;
  routeConfirmOrders(who.id).forEach(function(o){
    o.driverCount={bags:(+me.bags||0),pieces:(+me.pieces||0),at:Date.now(),by:empName()||''};
    o._t=hlcNow();
  });
  saveDB();
}
/* @route @wizard @log — the count is confirmed */
function wizConfirmed(){
  var w=wizGet(); if(!w) return;
  var note=wizCountNote(); var _who=wizWho(), _me=wizMe();
  if(note && _who && _me){
    logEvent('Delivery count mismatch', custName(_who)+' \u00b7 driver counted '+(_me.bags||0)+' bag(s) / '+(_me.pieces||0)+
             ' piece(s); system expected '+(_me.expBags||0)+' / '+(_me.expPieces||0)+' \u2014 '+note);
  }
  wizStampCount(w);
  wizPhaseNext();
}
/* @route @wizard @bag — the did-they-give-you-a-bag answer for this customer */
function wizBag(val){ var w=wizGet(); if(!w) return; var me=wizMe(); if(!me) return;
  me.bag=(val==='yes');
  var _nb=document.getElementById('wizBagNote'); if(_nb) me.bagNote=String(_nb.value||'').trim().slice(0,500); if(!me.bag) me.bagNote='';
  wizSave();
  wizPhaseNext();
}
/* @route @wizard — close the stop for real */
function wizFinish(){
  var w=wizGet(); if(!w) return;
  var cid=w.cid;
  if(window.__wizFinishing) return; window.__wizFinishing=true;
  try{
    var _done=false;
    try{
      (w.people||[cid]).forEach(function(pid){
        var pm=(w.per||{})[pid]||{};
        if(pm.bag) routeBag(pid,{ensure:true,note:pm.bagNote||''}); else routeNoPickup(pid);
      });
      _done=true; }
    catch(e){ try{ errNote&&errNote('wizFinish: '+(e&&e.message||e)); }catch(_e){}
      try{ toast('⚠️ Trouble saving that stop — retrying'); }catch(_e){}
      try{ saveDB(true,{full:true}); }catch(_e){} }
    wizClear();
    (w.people||[cid]).forEach(function(pid){
      var pc=cust(pid);
      if(pc && pc.needsPickup){ pc.needsPickup=false; pc.pickupDate=''; pc._t=hlcNow();
        try{ logEvent('Stop closed', custName(pc)+' \u00b7 bag already on file or no pickup'); }catch(e){} }
    });
    saveDB();
  } finally {
    window.__wizFinishing=false;
    try{ state.navStack=(state.navStack||[]).filter(function(e){ return !(e && e.screen==='routeConfirm'); }); }catch(e){}
    try{ go('driver',{route:(cust(cid)||{}).route||''}); }catch(e){ try{ go('driver'); }catch(_e){} }
  }
}
/* @route @wizard @render — the step bar across the wizard */
function wizBar(step){
  var lbl={count:'Count',confirm:'Confirm',checkout:'Checkout',neworder:'New order?',nextstop:'Next stop'};
  var i=WIZ_STEPS.indexOf(step); if(i<0) i=0;
  var h='<div class="row" style="gap:4px;margin:0 0 8px">';
  WIZ_STEPS.forEach(function(k,n){
    var done=n<i, now=n===i;
    h+='<div style="flex:1;text-align:center;font-size:11px;font-weight:'+(now?'800':'400')+';padding:5px 2px;border-radius:5px;'+
       (now?'background:#11314f;color:#fff':(done?'background:#d8ece0;color:#2e6b45':'background:#eef1f5;color:#8a97a6'))+'">'+
       (done?'\u2713 ':'')+lbl[k]+'</div>';
  });
  return h+'</div>';
}
/* @route @wizard — the banner on every wizard screen */
function wizHead(c,step){
  var w=wizGet(); var n=((w&&w.people)||[]).length, i=((w&&w.pi)||0)+1;
  var many=(n>1);
  return '<div class="row between"><button class="back" onclick="wizBack()">\u2190 Back</button>'+
         '<h2 style="margin:0;font-size:17px">🚚 '+esc(custName(c))+'</h2>'+
         '<button class="back" onclick="wizAbandon()">\u2715</button></div>'+
         (many?('<div style="text-align:center;font-weight:700;font-size:13px;background:#11314f;color:#fff;border-radius:5px;padding:4px;margin:0 0 6px">'+
                'Customer '+i+' of '+n+' at this stop</div>'):'')+
         wizBar(step);
}
/* @route @wizard — step back exactly ONE step—and at the first step of a later customer, back to the previous customer rather than out of the stop */
function wizBack(){
  var w=wizGet(); if(!w){ go('driver'); return; }
  var phases=['confirm','checkout','neworder']; var ppl=w.people||[];
  var st=(w.step==='declined')?'checkout':w.step;
  if(w.step==='nextstop'){
    var j=ppl.length-1; w.pi=Math.max(0,j); w.step='neworder'; wizSave(); try{ render(); }catch(e){} return; }
  var pi=(w.pi||0)-1;
  while(pi>=0 && !wizPhaseEligible(ppl[pi],st)) pi--;
  if(pi>=0){ w.pi=pi; w.step=st; wizSave(); try{ render(); }catch(e){} return; }
  var prev=phases.indexOf(st)-1;
  while(prev>=0){ var st2=phases[prev]; var k=ppl.length-1;
    while(k>=0 && !wizPhaseEligible(ppl[k],st2)) k--;
    if(k>=0){ w.pi=k; w.step=st2; wizSave(); try{ render(); }catch(e){} return; }
    prev--; }
  var _rec=(w.people||[]).some(function(pid){ var m=(w.per||{})[pid]||{}; return (+m.count>0) || !!m.methodLabel || !!(m.declines&&m.declines.length); });
  if(_rec){ try{ toast('✓ The delivery is already recorded — answer this question, or ✕ to come back to this stop later'); }catch(e){} try{ render(); }catch(e){} return; }
  wizAbandon();
}
/* @route @wizard @render — the confirm screen */
function wizRenderConfirm(cid){
  var w=wizGet(); var c=wizWho()||cust(cid); var me=wizMe()||{};
  var note=wizCountNote();
  var h=wizHead(c,'confirm');
  h+='<div class="panel" style="text-align:center;padding:18px">'+
     '<div class="muted">You are handing over</div>'+
     '<div style="font-size:40px;font-weight:800;line-height:1.1;margin:6px 0">'+(+me.pieces||0)+'</div>'+
     '<div style="font-weight:600">piece'+((+me.pieces||0)===1?'':'s')+' in '+(+me.bags||0)+' bag'+((+me.bags||0)===1?'':'s')+'</div>'+
     '<div class="muted" style="margin-top:4px">for <b>'+esc(custName(c))+'</b></div>'+
     '</div>';
  routeConfirmOrders(c.id).forEach(function(o){ if(o.stopNote) h+='<div class="panel" style="background:#fff3cd;border:1px solid #c47f17"><b>\ud83d\udcdd '+esc(o.number)+':</b> '+esc(o.stopNote)+'</div>'; });
  if(note) h+='<div class="panel" style="background:#fdeaea;border-left:4px solid #c0392b"><b>\u26a0\ufe0f '+esc(note)+'</b>'+
     '<p class="help" style="margin:5px 0 0">That is fine \u2014 your count is what we record. It is flagged for the office to look into.</p></div>';
  h+='<div class="panel"><div class="row" style="justify-content:center;gap:14px;align-items:center">'+
     '<span class="muted" style="font-size:13px">Count wrong?</span>'+
     '<button class="back" style="padding:8px 14px;font-size:18px;font-weight:700" onclick="wizBump(\'pieces\',-1)">\u2212</button>'+
     '<span style="font-weight:700">pieces</span>'+
     '<button class="back" style="padding:8px 14px;font-size:18px;font-weight:700" onclick="wizBump(\'pieces\',1)">+</button>'+
     '<button class="back" style="padding:8px 14px;font-size:18px;font-weight:700" onclick="wizBump(\'bags\',-1)">\u2212</button>'+
     '<span style="font-weight:700">bags</span>'+
     '<button class="back" style="padding:8px 14px;font-size:18px;font-weight:700" onclick="wizBump(\'bags\',1)">+</button>'+
     '</div></div>';
  h+='<div class="panel"><button class="btn green" style="width:100%;padding:16px;font-size:17px;font-weight:700" onclick="wizConfirmed()">\u2713 That is right \u2192</button></div>';
  var _nw=routeWeds(2)[1]||nextRouteWed(), _pay=billCust(c);
  if(routeConfirmOrders(c.id).length && !acctOnHold(_pay)) h+='<div class="panel" style="text-align:center;padding:12px;margin-top:26px;background:#fff6e6;border:2px solid #c47f17"><div class="muted" style="font-size:13px;margin:0 0 8px">Customer can’t take it this week?</div><button class="btn" style="width:100%;padding:16px;font-size:17px;font-weight:700;background:#c47f17;color:#fff;border-color:#c47f17" onclick="wizDeferNextWeek('+jsArg(c.id)+')">\ud83d\udcc5 Not ready \u2014 deliver next week ('+esc(fmtDate(_nw))+')</button></div>';
  return h;
}
/* @route @wizard @render — the new-order question */
function wizRenderNewOrder(cid){
  var c=wizWho()||cust(cid);
  var h=wizHead(c,'neworder');
  h+='<div class="panel" style="text-align:center;padding:16px">'+
     '<div style="font-weight:700;font-size:18px">🛍 Did <b>'+esc(custName(c))+'</b> have a new order for you?</div>'+
     '<p class="help" style="margin:6px 0 0">A bag going back to the plant. Nothing to count \u2014 it is weighed and counted there.</p></div>';
  var _bm=wizMe()||{};
  h+='<div class="panel"><div class="col">'+
     '<label for="wizBagNote" style="font-weight:700;font-size:15px">🔔 A note for this bag? <span class="muted" style="font-weight:400;font-size:13px">(optional \u2014 it goes on their new order as a reminder)</span></label>'+
     '<textarea id="wizBagNote" rows="2" maxlength="500" style="font-size:16px" placeholder="e.g. heavy starch this time \u00b7 the stain is on the blue shirt">'+esc(_bm.bagNote||'')+'</textarea>'+
     '<button class="btn green" style="padding:18px;font-size:18px;font-weight:700" onclick="wizBag(\'yes\')">🛍 Yes \u2014 picked up a bag</button>'+
     '<button class="back" style="padding:16px;font-size:17px" onclick="wizBag(\'no\')">🚫 No \u2014 nothing to pick up</button>'+
     '</div></div>';
  var _dm=wizMe()||{};
  if(_dm.deferred) h+='<div class="panel" style="text-align:center;background:#fff6e6;border:1px solid #e3b464"><div class="muted" style="font-size:13px;margin:0 0 6px">📅 '+esc(custName(c))+' was pushed to next week ('+esc(fmtDate(_dm.deferred))+')</div><button class="back" style="padding:11px 14px;font-size:15px" onclick="wizUndoDefer('+jsArg(c.id)+')">↩ Deliver today after all</button></div>';
  return h;
}
/* @route @wizard @render — the read-back before closing a stop */
function wizRenderNextStop(cid){
  var c=cust(cid), w=wizGet();
  var h=wizHead(c,'nextstop');
  h+='<div class="panel"><div style="font-weight:700;font-size:16px;margin-bottom:8px">📋 Closing this stop</div>';
  (w.people||[]).forEach(function(pid){
    var pc=cust(pid); var pm=(w.per||{})[pid]||{};
    h+='<div style="border-top:1px solid #e6ebf2;padding:7px 0"><div style="font-weight:700">'+esc(custName(pc)||pid)+'</div><table><tbody>'+
       (pm.deferred?('<tr><td class="muted">\ud83d\udcc5 Deliver next week</td><td class="right"><b>'+esc(fmtDate(pm.deferred))+'</b></td></tr>'):
       ('<tr><td class="muted">Handed over</td><td class="right"><b>'+(+pm.pieces||0)+'</b> piece'+((+pm.pieces||0)===1?'':'s')+' \u00b7 '+(+pm.bags||0)+' bag'+((+pm.bags||0)===1?'':'s')+'</td></tr>'))+
       (pm.count?('<tr><td class="muted">Delivered</td><td class="right"><b>'+pm.count+'</b> order'+(pm.count===1?'':'s')+'</td></tr>'):'')+
       (pm.methodLabel?('<tr><td class="muted">Paid</td><td class="right"><b>'+esc(pm.methodLabel)+'</b></td></tr>'):'')+
       '<tr><td class="muted">Picked up a bag</td><td class="right"><b>'+(pm.bag?'YES':'No')+'</b></td></tr>'+
       ((pm.bag&&pm.bagNote)?('<tr><td class="muted">🔔 Reminder on it</td><td class="right"><b>'+esc(pm.bagNote)+'</b></td></tr>'):'')+
       '</tbody></table>'+(pm.deferred?'<button class="back" style="margin-top:4px;font-size:13px" onclick="wizUndoDefer('+jsArg(pid)+')">↩ Deliver today after all</button>':'')+'</div>';
  });
  h+='</div>';
  h+='<div class="panel"><div class="col">'+
     '<button class="btn green" style="padding:18px;font-size:18px;font-weight:800" onclick="wizFinish()">\u2192 Next stop</button>'+
     '<button class="back" style="padding:13px;font-size:15px" onclick="wizBack()">\u2190 Back</button>'+
     '</div><p class="help" style="margin:8px 0 0">Nothing else closes this stop \u2014 tapping <b>Next stop</b> is what records it.</p></div>';
  return h;
}
/* @route @money — why nothing is due at the door, in words */
function zeroDueWhy(c,ords){
  var cred=0, paid=0, zero=0, rnd=0;
  (ords||[]).forEach(function(o){
    var t=computeTotals(o);
    cred+=Math.round((+o.creditApplied||0)*100)/100;
    paid+=Math.round((typeof orderPaidTotal==='function'?orderPaidTotal(o):0)*100)/100;
    rnd+=Math.round((typeof orderCashRounding==='function'?orderCashRounding(o):0)*100)/100;
    if(Math.round(t.total*100)/100<=0) zero++;
  });
  var bits=[];
  if(cred>0.004) bits.push(money(cred)+' came off their store credit');
  if(paid>0.004) bits.push(money(Math.round((paid+rnd)*100)/100)+' was already paid'+(Math.abs(rnd)>0.004?' · 🪙 Cash rounding '+(rnd<0?'−':'+')+money(Math.abs(rnd))+' (the Common Cents Act: '+money(paid)+' owed)':''));
  if(zero) bits.push(zero+' '+(zero===1?'order has':'orders have')+' nothing priced on '+(zero===1?'it':'them'));
  if(!bits.length) bits.push('there is no balance on these orders');
  return bits.join(' \u00b7 ')+'. Hand the clothes over and close the stop.';
}
/* @route @order @log — put an order on the route */
function routeSplitOn(oid){ var o=order(oid); if(!o) return; if(o.alterations && o.status!=='Ready'){ toast('🧵 '+o.number+' is alterations — it is racked at the store, never from the driver app'); return; }
  o.status='Ready'; setRackLoc(o,(o.rackLoc||rackForOrder(o)),{mode:'fillEmpty'}); o.delivered=false; saveDB(); logEvent('Split onto route', o.number+' -> Ready'+(o.rackLoc?' @ '+o.rackLoc:'')); toast('🚚 '+o.number+' on the route — Ready'); go('routeStop',{cid:o.customerId}); }
/* @route @order @log — leave an order with us */
function routeSplitOff(oid){ var o=order(oid); if(!o) return; o.status='Detailed'; o.delivered=false; o.deliveredAt=null; o._t=hlcNow(); saveDB(); logEvent('Split off route', o.number+' -> back to processing'); toast('↩ '+o.number+' back to processing'); go('routeStop',{cid:o.customerId}); }
/* @route @order — one tap to put a note on a route ORDER for the driver */
function stopNoteAsk(oid){ var o=order(oid); if(!o) return;
  askText({title:'📝 Stop note — '+o.number, message:'For the driver at the door. Prints on the manifest. Leave empty to clear.', label:'Note', value:o.stopNote||'', ok:'Save note'}, function(v){
    v=String(v||'').trim().slice(0,200);
    if(v) o.stopNote=v; else delete o.stopNote;
    o._t=hlcNow(); saveDB();
    logEvent('Stop note', o.number+(v?(' — '+v):' — cleared')+' · by '+(empName()||'—'));
    toast(v?'📝 Note saved — it rides the manifest':'📝 Note cleared'); try{ render(); }catch(e){} }); }
/* @route @log */
function routeDoneToday(sel){
  var h='';
  const today=todayISO(); const log=(DB.routeLog||[]).filter(x=>isoLocal(new Date(x.ts))===today && (cust(x.custId)||{}).route===sel).slice().reverse();
  h+='<h3 style="margin-top:14px">✅ Done this run today ('+log.length+')</h3>';
  if(!log.length) h+='<p class="muted">Nothing checked off yet today.</p>';
  log.slice(0,40).forEach(x=>{ const c=cust(x.custId); h+='<div class="list-item" style="padding:6px 10px"><div>'+(x.type==='delivery'?'🚚':x.type==='alterations'?'🧵':x.type==='deferred'?'📅':x.type==='undeferred'?'↩':'📥')+' '+(c?esc(String(custListLabel(c)||'').replace(/(^, )|(, $)/,'').trim()):'')+(x.type==='deferred'?' <span class="muted">→ next week</span>':x.type==='undeferred'?' <span class="muted">— delivering today after all</span>':'')+(x.orderId&&order(x.orderId)?' <span class="muted">'+order(x.orderId).number+'</span>':'')+'</div><span class="muted">'+new Date(x.ts).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+' · '+esc(x.by)+'</span></div>'; }); return h;
}
/* @route @render — the route list, filtered by day and search */
function routeHomeRows(sel,day,filt,q){
  q=(q||'').toLowerCase().trim(); var cur=routeWeds(1)[0];
  var rows=routeCustomersOn(sel).map(function(c){ var ords=DB.orders.filter(function(o){return o.customerId===c.id && isActive(o) && orderIsRoute(o);});
    var ready=ords.filter(function(o){return ['Ready','Racked'].indexOf(o.status)>=0;});
    var going=ords.filter(function(o){ return (o.promise && o.promise<=day) || ['Ready','Racked'].indexOf(o.status)>=0; });
    var goingBags=going.reduce(function(s,o){return s+orderBags(o);},0), readyBags=ready.reduce(function(s,o){return s+orderBags(o);},0), totBags=ords.reduce(function(s,o){return s+orderBags(o);},0), pcs=ords.reduce(function(s,o){return s+(pricing.wfQty(o)?pricing.wfPieces(o):(o.pieceCount||0));},0), wfq=pricing.wfQty(ords);
    var pick=stopOnRun(c,day,day===cur); return {c:c,ords:ords,ready:ready,going:going,goingBags:goingBags,readyBags:readyBags,totBags:totBags,pcs:pcs,wfq:wfq,pick:pick}; });
  if(filt==='pickup') rows=rows.filter(function(r){return r.pick;}); else if(filt==='delivery') rows=rows.filter(function(r){return r.going.length;}); else if(filt==='items') rows=rows.filter(function(r){return r.ords.length;});
  if(q) rows=rows.filter(function(r){return custMatches(r.c,q);});
  rows.sort(function(a,b){return (a.c.stop||999)-(b.c.stop||999);});
  if(!rows.length) return '<p class="muted">No matches.</p>';
  var html='<p class="muted" style="font-size:12px;margin:4px 0">'+rows.length+' customer(s)</p>';
  rows.forEach(function(r){ var c=r.c; var notReadyBags=r.goingBags-r.readyBags;
    html+='<div class="list-item"><div style="flex:1;cursor:pointer;min-width:0" onclick="go(\'routeStop\',{cid:\''+c.id+'\'})"><b>'+esc(custListLabel(c))+'</b> '+(r.pick?'<span class="pill ready">pickup</span> ':'')+(r.goingBags?'<span class="pill rack">'+r.goingBags+' bag'+(r.goingBags>1?'s':'')+' to deliver</span> ':'')+(notReadyBags>0?'<span class="pill" style="background:#e8a13a;color:#fff">'+notReadyBags+' not racked yet</span>':'')+'<br><span class="muted" style="font-size:12px">'+(r.ords.length?(r.totBags+' bag'+(r.totBags>1?'s':'')+' · '+(r.wfq?esc(pricing.wfQty(r.ords,'pc')):r.pcs+' pc'+(r.pcs===1?'':'s'))):'no open orders')+'</span></div>'+(r.pick?'<span class="muted" style="font-size:12px">on ✓</span>':'<button class="btn green" onclick="addStopDay(\''+c.id+'\',\''+day+'\')">➕ Add</button>')+'</div>';
  });
  return html;
}
/* @route @input — redraw the route home list as the search is typed */
function rhFilter(v){ state.params.q=v; var b=document.getElementById('rhList'); if(b) b.innerHTML=routeHomeRows(state.params.route,state.params.day,state.params.filt||'all',v); }
/* @route @stop — add a pickup stop for this customer on that day */
function addStopDay(cid,day){ var c=cust(cid); if(!c) return; c.needsPickup=true; c.pickupDate=day; c._t=hlcNow(); routeChanged(); saveDB(); var b=document.getElementById('rhList'); if(b) b.innerHTML=routeHomeRows(state.params.route||c.route,day,state.params.filt||'all',state.params.q||''); if(typeof toast==='function') toast('➕ '+(((c.first||'')+' '+(c.last||'')).trim()||'Customer')+' → '+dayChipLabel(day)); }
/* @route @stop @invariant — finished clothes belonging to somebody with no door, named out loud instead of guessed onto whoever pays their bill */
function unplacedJointOrders(){ var out=[];
  (DB.orders||[]).forEach(function(o){
    if(['Ready','Racked'].indexOf(o.status)<0) return;
    var c=cust(o.customerId); if(!c) return;
    if(String(c.route||'').trim() && c.stop!=null && c.stop!=='') return;
    if(!c.billTo) return;
    var p=cust(c.billTo); if(!p || p.id===c.id || !custIsRoute(p)) return;
    out.push({o:o,c:c,p:p}); });
  return out; }
/* @route @stop @render — the red list of finished orders with no stop to go to */
function unplacedJointHtml(){ var rows=unplacedJointOrders(); if(!rows.length) return '';
  var h='<div class="panel" style="background:#fdeaea;border:1px solid #e3b6b3"><h3 style="margin:0 0 4px;color:#c0392b">⚠ '+rows.length+' order'+(rows.length>1?'s':'')+' with no stop to go to</h3><p class="help" style="margin:0 0 6px">These are finished and waiting, and the bill goes to a route account — but the person has no stop of their own, so there is no door to knock on. Give them a stop number and they join the run.</p>';
  rows.forEach(function(r){ h+='<div class="list-item"><div><b>'+esc(r.o.number)+'</b> · '+esc(custListLabel(r.c))+'<br><span class="muted">billed to '+esc(custName(r.p))+' · needs a stop on '+esc(r.p.route||'the route')+'</span></div><button class="btn" onclick="customerCard(\''+r.c.id+'\')">Fix ▸</button></div>'; });
  return h+'</div>'; }
/* @order @rack — the one place an order goes out to alterations */
function outToAlterationsDo(o,via){ setRackLoc(o,'🧵 Out to Alterations',{mode:'locOnly'});
  o.outToAlter={ by:empName()||'—', at:Date.now(), via:via||'' }; o._t=hlcNow();
  saveDB(); logEvent('Out to alterations', o.number+(via?' · '+via:'')); }
/* @order @rack */
function backFromAlterationsDo(o,via){ o.rackLoc=''; o.outToAlter=null; o.altBack={ by:empName()||'—', at:Date.now(), via:via||'' }; o._t=hlcNow();
  saveDB(); logEvent('Back from alterations', o.number+(via?' · '+via:'')); }
/* @order @route — the shop's calendar day of a moment */
function shopDay(t){ try{ return new Date(t).toLocaleDateString('en-US',{timeZone:SHOP.TIMEZONE}); }catch(e){ return new Date(t).toDateString(); } }
/* @render @route — the shop's day of a moment as the driver reads it, M-D-YY */
function shopDayText(t){ try{ return fmtDate(new Date(t).toLocaleDateString('en-CA',{timeZone:SHOP.TIMEZONE})); }catch(e){ return shopDay(t); } }
/* @order @rack — is this order at the alterations vendor right now? */
function isOutToAlter(o){ return !!o && o.rackLoc==='🧵 Out to Alterations'; }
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
/* @card — connects the door to the records, part 1 of 3 (src/routedoor/06-kit-1.js) */
  let doorCid = null;
  const credUsed = Object.create(null), credDone = Object.create(null), cr0 = Object.create(null), colIds = new Set(); cs.forEach(function (c) { cr0[c.id] = Math.round((+c.credit || 0) * 100); });
  const doorCredit = function (c, ords) { if (!c) return 0; const list = (ords || []).filter(function (o) { return o && !credDone[o.id]; }).map(function (o) { credDone[o.id] = 1; return v2o[o.id]; }).filter(Boolean); if (!list.length) return 0;
    const a = (money && money.customers && money.customers[c.id]) || { credit: 0 }, mv = Object.assign({}, money, { customers: Object.assign({}, (money && money.customers) || {}) }); mv.customers[c.id] = Object.assign({}, a, { credit: Math.max(0, (a.credit || 0) - (credUsed[c.id] || 0)) });
    let used = 0; prepayM.creditToOrders(c.id, list, mv, orders).forEach(function (f) { const vo = rk.orderById[f.payload.orderId]; if (!vo) return; vo.creditApplied = Math.round(((vo.creditApplied || 0) + f.payload.cents / 100) * 100) / 100; used += f.payload.cents; });
    credUsed[c.id] = (credUsed[c.id] || 0) + used; return used / 100; };
  let pk0 = null; const pk = function () { if (!pk0 && u.pickupKit) pk0 = u.pickupKit({ store: ROUTE_DRAWER_STORE, onSave: function (f) { f.forEach(function (x) { if (x.type === 'payment.taken') { x.payload.store = ROUTE_DRAWER_STORE; x.payload.route = true; } }); return u.onSave ? u.onSave(f) : undefined; } }); return pk0; };
  const loadChase = function (cid) { const p = pk(); if (!p) return; (p.DB.collections || []).forEach(function (r) { if (r && r.customerId === cid && r.status === 'open' && DB.collections.indexOf(r) < 0) { DB.collections.push(r); colIds.add(r.id); } }); };
  const flush = function () {
    DB.orders.forEach(function (o) { if (o0.has(o.id)) return; o0.add(o.id); p0[o.id] = o.promise || '';
      const pl = { orderId: o.id, number: String(o.number), custId: String(o.customerId), store: String(o.storeId), pieces: Math.max(0, Math.min(999, o.pieceCount | 0)) }; if (o.promise) pl.promise = o.promise; if (o.kind) pl.kind = String(o.kind).slice(0, 20);
      pending.push({ type: 'order.received', key: o.id, payload: pl }); if (o.comments) pending.push({ type: 'order.noted', key: o.id, payload: { orderId: o.id, note: String(o.comments).slice(0, 2000) } }); });
    DB.orders.forEach(function (o) { const t = String(o.bagNote1074 || '').trim().slice(0, 500); if (!t || o.bagNote1074Sent) return; o.bagNote1074Sent = true; const x = v2o[o.id];
      if (x && (x.reminders || []).some(function (r) { return r && !r.done && r.text === t; })) return;
      pending.push({ type: 'order.reminder', key: o.id, payload: { orderId: o.id, reminderId: String((u.uid && u.uid()) || ('rm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7))).slice(0, 40), text: t } }); });
    const live = new Set(DB.orders.map(function (o) { return o.id; })); Array.from(o0).forEach(function (id) { if (live.has(id)) return; o0.delete(id); pending.push({ type: 'order.voided', key: id, payload: { orderId: id, reason: 'Bag pickup removed' } }); });
    cs.forEach(function (c) { const now = cf(c); if (now === c0[c.id]) return; const was = JSON.parse(c0[c.id]), is = JSON.parse(now), set = {}; c0[c.id] = now;
      CF.forEach(function (f, i) { if (JSON.stringify(is[i]) === JSON.stringify(was[i])) return; set[f] = (f === 'bagPicked' || f === 'needsPickup') ? !!is[i] : (is[i] == null ? '' : String(is[i])); });
      if (Object.keys(set).length) pending.push({ type: 'customer.edited', key: c.id, payload: { custId: c.id, set: set } }); });
    DB.routeLog.forEach(function (e) { if (log0.has(e)) return; log0.add(e); const p = { type: e.type, custId: e.custId, route: e.route || '' }; if (e.orderId) p.orderId = e.orderId; if (e.by && e.by !== '—') p.by = String(e.by).slice(0, 80); pending.push({ type: 'route.logged', key: e.custId, payload: p }); });
    DB.orders.forEach(function (o) { const p = o.promise || ''; if (p !== p0[o.id] && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(p)) { pending.push({ type: 'order.promised', key: o.id, payload: { orderId: o.id, promise: p } }); p0[o.id] = p; } });
    const who = mismatch; mismatch = null; let first = true;
    DB.orders.forEach(function (o) { const d = o.driverCount; if (!d || JSON.stringify(d) === dc0[o.id]) return; dc0[o.id] = JSON.stringify(d);
      const pl = { orderId: o.id, bags: Math.max(0, Math.min(999, d.bags | 0)), pieces: Math.max(0, Math.min(9999, d.pieces | 0)) }; if (d.by) pl.by = String(d.by).slice(0, 80); if (d.at > 0) pl.happenedAt = Math.round(d.at);
      if (who && first && who.cid === o.customerId) { pl.expBags = who.expBags; pl.expPieces = who.expPieces; pl.note = String(who.note).slice(0, 300); first = false; }
      pending.push({ type: 'order.driverCounted', key: o.id, payload: pl }); });
    DB.orders.forEach(function (o) { if (sn0[o.id] == null || (o.stopNote || '') === sn0[o.id]) return; sn0[o.id] = o.stopNote || ''; pending.push({ type: 'order.set', key: o.id, payload: { orderId: o.id, set: { stopNote: String(o.stopNote || '').slice(0, 300) } } }); });
    DB.orders.forEach(function (o) { const was = st0[o.id]; if (was == null || o.status === was) return; st0[o.id] = o.status;
      if (o.status === 'Detailed' && (was === 'Ready' || was === 'Racked')) pending.push({ type: 'order.unassembled', key: o.id, payload: { orderId: o.id, reason: 'Split off route — back to processing', by: String((u.empName && u.empName()) || '—').slice(0, 80) } });
      else if (o.status === 'Ready' && was !== 'Racked') pending.push({ type: 'order.ready', key: o.id, payload: { orderId: o.id, where: String(o.rackLoc || 'SCAN TO RACK').slice(0, 40) } }); });
    DB.orders.forEach(function (o) { if (rl0[o.id] == null) return; const was = rl0[o.id], now = o.rackLoc || '';
      if (now === was && now === '🧵 Out to Alterations' && o.outToAlter && (o.outToAlter.at || 0) !== ota0[o.id]) { ota0[o.id] = o.outToAlter.at || 0; pending.push({ type: 'order.moved', key: o.id, payload: { orderId: o.id, where: now, from: was, note: String('out to alterations' + (o.outToAlter.via ? ' · ' + o.outToAlter.via : '')).slice(0, 200) } }); return; }
      if (now === was) return; rl0[o.id] = now; if (st0[o.id] === 'Ready' && now && pending.some(function (x) { return x.type === 'order.ready' && x.key === o.id; })) return;
      if (!now) { if (was === '🧵 Out to Alterations' && o.altBack) { const ab = { orderId: o.id, via: String(o.altBack.via || '').slice(0, 80) }; if (o.altBack.by && o.altBack.by !== '—') ab.by = String(o.altBack.by).slice(0, 80); pending.push({ type: 'order.altBack', key: o.id, payload: ab }); } return; }
      const mv = { orderId: o.id, where: String(now).slice(0, 40) }; if (was) mv.from = String(was).slice(0, 40); if (o.outToAlter && now === '🧵 Out to Alterations') mv.note = String('out to alterations' + (o.outToAlter.via ? ' · ' + o.outToAlter.via : '')).slice(0, 200);
      pending.push({ type: 'order.moved', key: o.id, payload: mv }); });
    cs.forEach(function (c) { const now = Math.round((+c.credit || 0) * 100); if (!(now > (cr0[c.id] || 0))) return; pending.push({ type: 'credit.issued', key: c.id, payload: { custId: c.id, cents: now - (cr0[c.id] || 0), reason: 'Store credit from route overpayment — kept at her request' } }); cr0[c.id] = now; });
    if (!pending.length) return; const f = pending.splice(0); if (u.onSave) return u.onSave(f); };
  const commit = function (b) {
    const ids = done.ids.filter(function (id, i, a) { return a.indexOf(id) === i; });
    const list = ids.map(function (id) { return v2o[id]; }).filter(Boolean); if (!list.length) return true; lastIds = ids.slice();
    /* @card */
    const cardCp = b.method === 'card' ? done.cp : null, held = b.method === 'card' && !cardCp && ids.some(function (id) { return done.hold[id]; });
    if (held) { const hf = [], hper = Object.create(null);
      const freeL = ids.filter(function (id) { return !done.hold[id] && v2o[id]; }).map(function (id) { return v2o[id]; });
      if (freeL.length) { const fp = prepayM.pickupPlanMany(freeL, money, orders, 'cash', {}); if (!fp.refused && !(fp.open > 0)) fp.facts.forEach(function (f) { pending.push(f); }); else freeL.forEach(function (o) { const x = (fp.per || []).filter(function (q) { return q.orderId === o.id; })[0]; done.hold[o.id] = { cents: (x && x.open) || 0, idem: (ids.map(function (id) { return done.hold[id]; }).filter(Boolean)[0] || {}).idem || '', orderid: '', msg: 'held with the stop\'s card charge' }; }); }
      ids.forEach(function (id) { if (!v2o[id] || !done.hold[id]) return; hf.push({ type: 'order.pickedup', key: id, payload: { orderId: id } }); hper[id] = done.hold[id].cents || 0; });
      hf.forEach(function (f) { pending.push(f); });
      ids.forEach(function (id) { const vo = rk.orderById[id]; if (!vo) return; const c = rk.custById[vo.customerId] || null, hd = done.hold[id];
        const rl = { type: 'delivery', custId: vo.customerId, orderId: id, route: (c && c.route) || '' }, byN = (u.empName && u.empName()) || ''; if (byN) rl.by = String(byN).slice(0, 80); pending.push({ type: 'route.logged', key: vo.customerId, payload: rl });
        if (hd && hper[id] > 0) { const n0 = DB.collections.length; k.collectionAdd(vo, c, hper[id] / 100, 'card', 'card-unconfirmed', ('Card answer lost at the door — ' + hd.msg + (hd.orderid ? ' · CardPointe order ' + hd.orderid : '')).slice(0, 300)); const r1 = DB.collections[n0]; if (r1) { r1.idem = hd.idem; if (hd.orderid) r1.cpOrder = String(hd.orderid).slice(0, 24); }     } });
      DB.collections.splice(0).forEach(function (r) { if (colIds.has(r.id)) return; pending.push({ type: 'collection.set', key: String(r.id).slice(0, 64), payload: collectionFact(r) }); });
      done = { ids: [], bill: {}, pay: {}, cp: null, hold: {} }; flush(); return true; }
    const how = cardCp ? 'card' : b.method === 'card' ? 'account' : (b.method === 'cash' || b.method === 'check' || b.method === 'account') ? b.method : 'cash';
    const billed = ids.filter(function (id) { return done.bill[id]; })[0], note = billed ? done.bill[billed].note : null;
    const groups = []; list.forEach(function (o) { let g = groups.filter(function (x) { return x.custId === o.custId; })[0]; if (!g) groups.push(g = { custId: o.custId, list: [] }); g.list.push(o); });
    const plan = { facts: [], open: 0, per: [] };
    for (let gi = 0; gi < groups.length; gi++) { const g = groups[gi], vc = rk.custById[g.custId] || null, pay = how === 'account' && vc ? rk.billCust(vc) : null, o2 = {};
      if (how === 'account' && note) o2.note = note; if (pay && pay.id && pay.id !== g.custId) o2.payer = pay.id;
      const p = prepayM.pickupPlanMany(g.list, money, orders, how, {}, Object.keys(o2).length ? o2 : undefined); if (p.refused) { plan.refused = p.refused; break; }
      if (how === 'cash' && p.open > 0) { const rr = moneyM.cashRoundSale(p.open, p.facts); if (rr.roundCents) {     p.facts = moneyM.cashRoundFacts(p.facts, { roundCents: rr.roundCents, owed: p.open, custId: g.custId, orderId: g.list[0].id, store: ROUTE_DRAWER_STORE, route: true }); p.open = rr.payCents; } }
      plan.facts = plan.facts.concat(p.facts); plan.open += p.open; plan.per = plan.per.concat(p.per || []); }
    if (cardCp && plan.refused) throw new Error(plan.refused);
    if (plan.refused) { if (u.toast) u.toast(plan.refused); return false; }
    if (b.method === 'none' && plan.open > 0) { if (u.toast) u.toast('Something is still owed — take the payment'); return false; }
    const per = Object.create(null); (plan.per || []).forEach(function (x) { per[x.orderId] = x.open; });
    let facts = plan.facts;
    if (cardCp) { const took = plan.facts.filter(function (f) { return f.type === 'payment.taken'; }).reduce(function (s, f) { return s + f.payload.cents; }, 0), shares = done.shares || [], got = shares.reduce(function (s, x) { return s + x.cents; }, 0);
      facts = cardRows(plan.facts, shares);
      if (took !== got) { const who = rk.custById[b.cid] || null;
        pending.push(doorLogFact('⚠ CARD CHARGE ≠ WHAT THE STOP CAME TO', k.custName(who) + ' · the card took ' + k.money(got / 100) + ' (CardPointe order ' + cardCp.orderid + ', ref ' + (cardCp.retref || '—') + ') but the stop came to ' + k.money(took / 100) + ' when it was recorded — ' + (got > took ? k.money((got - took) / 100) + ' more than was owed is on the account as credit: refund it with this ref, or keep it as credit' : k.money((took - got) / 100) + ' is still owed'), b.cid, true)); } }
    facts.forEach(function (f) { if (f.type === 'payment.taken') { f.payload.store = ROUTE_DRAWER_STORE; f.payload.route = true; if (cardCp) f.payload.cp = Object.assign({}, cardCp); } });
    if (cardCp) facts = moneyM.oneChargeFacts(facts);
    facts.forEach(function (f) { pending.push(f); });
    ids.forEach(function (id) {
      const vo = rk.orderById[id]; if (!vo) return; const c = rk.custById[vo.customerId] || null;
      const rl = { type: 'delivery', custId: vo.customerId, orderId: id, route: (c && c.route) || '' }, byN = (u.empName && u.empName()) || ''; if (byN) rl.by = String(byN).slice(0, 80); pending.push({ type: 'route.logged', key: vo.customerId, payload: rl });
      if (vo.pnpReview) { const pr = vo.pnpReview, pl = { orderId: id, cents: per[id] || 0, reason: String(pr.reason || 'Route delivery').slice(0, 200), review: 'pending' };
        if (pr.initials) pl.initials = String(pr.initials).slice(0, 6); if (pr.followUpBy) pl.followUpBy = pr.followUpBy; pending.push({ type: 'order.unpaidRelease', key: id, payload: pl }); }
      const bl = done.bill[id]; if (bl && bl.collect && per[id] > 0) k.collectionAdd(vo, c, per[id] / 100, bl.collect.kind, bl.collect.reason, bl.collect.msg);
    });
    DB.collections.splice(0).forEach(function (r) { if (colIds.has(r.id)) return; pending.push({ type: 'collection.set', key: String(r.id).slice(0, 64), payload: collectionFact(r) }); });
    done = { ids: [], bill: {}, pay: {}, cp: null, hold: {} }; const saved = flush(); if (cardCp && saved === false) throw new Error('this tablet could not record the delivery'); return true;
  };
  const deferred = function (o) { if (u.trailAdd && o) u.trailAdd('receipt-deferred', o.number + ' — combined text at stop close', { order: o.number, cid: o.customerId }); };
  const settings = { stores: [], textWords: (book && book.textWords) || null   }; if (book && book.routes) settings.routes = book.routes.slice();
  Object.keys((book && book.stores) || {}).forEach(function (id) { const s = book.stores[id]; if (s && s.retired) (settings.shutStores = settings.shutStores || {})[String(id)] = s.name || ('Store ' + id); });
  const k = kit({ S: function () { return settings; }, DB: DB, cust: function (id) { return rk.custById[id] || null; }, order: function (id) { return rk.orderById[id] || null; },
    state: u.state || { params: {}, screen: 'driver' }, window: W, toast: u.toast, go: u.go, askText: u.askText, isOwner: u.isOwner, empName: u.empName, uid: u.uid, homeStore: u.homeStore, render: u.render,
    saveDB: flush, acctOnHold: rk.acctOnHold, billCust: rk.billCust, custOnAccount: rk.custOnAccount, routeConfirmOrders: rk.routeConfirmOrders,
    computeTotals: function (o) { const x = v2o[o.id]; if (!x) return rk.computeTotals(o); return { sub: ((x.total || 0) - (x.taxCents || 0)) / 100, tax: (x.taxCents || 0) / 100, total: (x.total || 0) / 100, rate: x.taxRate || 0 }; },
    orderPaidTotal: function (o) { const m = prepayM.orderMoney(money, o.id); return (m.paid + (m.roundDown || 0) - (m.roundUp || 0)) / 100; },
    orderCashRounding: function (o) { const m = prepayM.orderMoney(money, o.id); return ((m.roundUp || 0) - (m.roundDown || 0)) / 100; },
    arBill: function (c, o, amt, note, collect) { done.bill[o.id] = { note: note, collect: collect || null }; return amt; },
    cardHold: function (c, o, amt, info) { done.hold[o.id] = { cents: Math.round((+amt || 0) * 100), idem: String((info && info.idem) || ''), orderid: String((info && info.orderid) || ''), msg: String((info && info.msg) || '') }; },
    payRow: function (r, res, card) { done.pay[r.orderId] = String(r.method || '').toLowerCase();   /* @card */
      if (res && res.status === 'approved' && /card/i.test(r.method || '') && (+r.amount || 0) > 0) (done.shares = done.shares || []).push({ orderId: String(r.orderId || ''), custId: String(r.customerId || ''), cents: Math.round((+r.amount || 0) * 100) });
      if (res && res.status === 'approved' && /card/i.test(r.method || '')) { done.cp = { orderid: String(res.orderid || '').slice(0, 24), retref: String(res.ref || res.retref || '').slice(0, 40), last4: String(res.last4 || (card && card.last4) || '').replace(/\D/g, '').slice(-4) };
        if (card && card.brand) done.cp.brand = String(card.brand).slice(0, 20); if (res.auth) done.cp.auth = String(res.auth).slice(0, 40); } },
    chargeSavedCard: u.chargeSavedCard, idemKey: u.idemKey, cardMarkDeclined: u.cardMarkDeclined, payProviderId: function () { return u.cardsOn ? 'cardpointe' : 'manual'; }, payLinkAsk: u.payLinkAsk,
    finishDelivered: function (o, c, t) { done.ids.push(o.id); const b = W.__routeBatch;
      if (b && c && b.cid === c.id) { deferred(o); b.count++; b.total += (t ? t.total : 0); b.remaining--; if (b.remaining <= 0) { W.__routeBatch = null; if (commit(b)) k.finishRouteBatch(b); } } },
    custNotify: function (c, kind, body, opts) { const cid = (opts && opts.custId) || (c && c.id); const d = textsM.notifyText(kind, body, cid, book, orders, customers, money);
      if (u.onText) u.onText(kind, cid, d, (opts && opts.orderIds) || lastIds.slice()); return { sent: d.sent, reason: d.reason }; },
    smsGreetName: function (c) { return textsM.kitFor(book, [], [], null).smsGreetName(c); },
    moneyAlarm: function (a) { a = a || {}; const r = a.res || {}, bat = W.__routeBatch, f = doorLogFact(a.logLabel || '⚠ CHARGE CAPTURED, FLOW BROKE', (a.who ? a.who + ' · ' : '') + (a.detail || '') + ' · auth ' + (r.auth || '—') + ' · ref ' + (r.ref || r.retref || '—') + ' — manager: ' + (a.manager || 'void/refund with this ref if needed'), (bat && bat.cid) || doorCid, true);
      const held = (bat && bat.cid) || doorCid; if (held) (W.__cardHeld = W.__cardHeld || {})[held] = Date.now();
      try { if (u.onSave) u.onSave([f]); } catch (e) {} if (u.moneyAlarm) u.moneyAlarm(a); },
    creditToOrders: doorCredit, collectionOwedNow: function (r) { const p = pk(); return p ? p.ar.collectionOwedNow(r) : 0; }, collectionHeldCap: function (r) { const p = pk(); return p ? p.ar.collectionHeldCap(r) : 0; },     collectionOwedAll: function (rs) { const p = pk(); return p ? p.ar.collectionOwedAll(rs) : {}; },     payActive: function () { return { vault: !!u.cardsOn }; },
    collectionSettle: function (rec, c, o, how, lbl, res, card) { const p = pk(); if (!p) return; return p.collectionSettle(rec, (c && p.custById[c.id]) || c, o ? (p.orderById[o.id] || o) : null, how, lbl, res, card); },
    logEvent: function (title, detail) { if (DOOR_ALARM.indexOf(title) >= 0) { const w1 = W.__routeBatch, wz1 = k.wizWho ? k.wizWho() : null, cid1 = (wz1 && wz1.id) || (w1 && w1.cid) || doorCid || null; pending.push(doorLogFact(title, detail, cid1, true)); if (cid1) (W.__cardLost = W.__cardLost || {})[cid1] = Date.now(); return; }
      if (DOOR_LOG.indexOf(title) >= 0) { const w0 = W.__routeBatch, wz = k.wizWho ? k.wizWho() : null; pending.push(doorLogFact(title, detail, (wz && wz.id) || (w0 && w0.cid) || null)); return; }
      if (title !== 'Delivery count mismatch') return; const w = k.wizWho(), me = k.wizMe() || {}; if (w) mismatch = { cid: w.id, expBags: Math.max(0, +me.expBags || 0), expPieces: Math.max(0, +me.expPieces || 0), note: k.wizCountNote() }; },
    modal: u.modal, closeModal: u.closeModal, orderIsRoute: rk.orderIsRoute, custListLabel: rk.custListLabel,
    setRackLoc: function (o, loc, opts) { if (opts && opts.mode === 'fillEmpty' && String(o.rackLoc || '').trim()) return; o.rackLoc = loc; },
    rackForOrder: function (o) { if (o.rackLoc) return o.rackLoc; const c = (customers || []).filter(function (x) { return x.id === o.customerId; })[0], mode = (book && book.rackMode) === 'abc' ? 'abc' : 'last2';
      return assemblyM.rackSpot(c, mode) || assemblyM.rackSpot(c, mode === 'abc' ? 'last2' : 'abc') || 'SCAN TO RACK'; },
    document: u.document, isActive: rk.isActive, rkFlash: u.rkFlash, trailAdd: u.trailAdd,
    loadPickupInbox: u.loadPickupInbox, setTimeout: u.setTimeout || function (fn, ms) { return setTimeout(fn, ms); },
    routeAltStop: u.routeAltStop,
    findByScan: function (code) { const sk = searchM.kitFor({ pricebook: book, customers: customers, orders: orders, money: money }, {}), r = sk.findByScan(code); if (!r || !r.order) return r; return { order: rk.orderById[r.order.id] || null, line: r.line || null }; },
    custMatches: function (c, q) { const sk = sk0 || (sk0 = searchM.kitFor({ pricebook: book, customers: [], orders: [] }, {})), x = v2c[c.id]; return !!x && sk.custMatches(searchM.v1SearchCust(x, money), q); },
    localStorage: u.localStorage, backBar: u.backBar, routeCustomersOn: rk.routeCustomersOn, stopOnRun: rk.stopOnRun, stopCarried: rk.stopCarried, routeWeds: rk.routeWeds, defaultRouteDay: rk.defaultRouteDay,
    notRackedDueHTML: rk.notRackedDueHTML, driverAddr: rk.driverAddr, mapsUrl: rk.mapsUrl, orderBags: rk.orderBags,
    genOrderNumber: function (sid) { return u.genOrderNumber ? u.genOrderNumber(sid, DB.orders) : ''; },     custIsRoute: rk.custIsRoute, routePromise: function (sid) { return qk().routePromise(sid); },
    promiseDefault: function (sid) { return qk().promiseDefault(sid); }, promiseClosedName: function (iso, sid) { return qk().promiseClosedName(iso, sid); }, promiseOpenISO: function (iso, sid) { return qk().promiseOpenISO(iso, sid); }, isClosedDay: function (d) { return qk().isClosedDay(d); } });
  const rc = k.routeCheckout;
/* @money @card @route — connects the door to the records, part 2 of 3: card and cash at the door, and what is left over (src/routedoor/07-kit-2.js) */
  /* @card — the card at the door */
  /* @route @money @card @switch */
  k.routeCheckout = function (cid, method) {
    const vc = rk.custById[cid], card = vc ? k.defaultCard(vc) : null;
    if (method === 'card' && !u.cardsOn) { if (u.toast) u.toast('💳 Card payments are switched off on the hub — nothing was charged. Take cash or a check, or leave it picked up, not paid; ask the owner to turn cards back on.'); return; }
    if (method === 'card' && !(card && card.token)) { if (u.toast) u.toast('💳 No card on file for ' + k.custName(vc) + ' — take cash or a check, or leave it picked up, not paid'); return; }
    if (method === 'link' && !u.cardsOn) { if (u.toast) u.toast('💵 Pay links are switched off on the hub (card payments) — nothing was sent. Take cash or a check, or leave it picked up, not paid; ask the owner to turn cards back on.'); return; }
    if (method === 'card' && W.__cardLost && W.__cardLost[cid]) { if (u.toast) u.toast('⚠ The card\'s answer was lost at this stop — do NOT run it again. It is held on the chase list until the office looks it up.'); return; }
    if (method === 'card' && W.__cardHeld && W.__cardHeld[cid]) { if (u.toast) u.toast('⚠ The card WAS charged at this stop and the books did not finish — do NOT run it again. Tell a manager: it is on the alarm list with the reference.'); return; }
    doorCid = cid; done = { ids: [], bill: {}, pay: {}, cp: null, hold: {} }; return rc(cid, method); };
  const rta = k.routeTenderAsk, rtd = k.routeTenderDo;
  /* @route @money @collections */
  k.routeTenderAsk = function (cid, how) { loadChase(cid); const r = rta(cid, how); const p = pk(); if (p) p.saveDB(); return r; };
  /* @route @money @collections */
  k.routeTenderDo = function (cid, how, owed) { loadChase(cid); const r = rtd(cid, how, owed); flush(); const p = pk(); if (p) p.saveDB(); return r; };
  /* @route @wizard */
  k.wizDeferNextWeek = function (cid) {
    const w = k.wizGet(), who = k.wizWho(), id = String(cid || (who && who.id) || ''); if (!rk.custById[id]) return;
    const ords = rk.routeConfirmOrders(id), when = rk.routeWeds(2)[1] || rk.nextRouteWed();
    if (!ords.length) { if (u.render) u.render(); return; }
    routeM.kitFor(book, orders, customers, money, routeLog, { onSave: u.onSave, toast: u.toast, go: function () {}, empName: u.empName }).routeDeliverNextWeek(id);
    ords.forEach(function (o) { o.deliverAfter = when; });
    if (!w || !who || who.id !== id) { if (u.go) u.go('driver'); return; }
    const me = k.wizMe(); me.deferred = when; me.deferredIds = ords.map(function (o) { return o.id; }); me.pieces = 0; me.bags = 0; me.touched = true; w.moved = true; k.wizSave();
    k.wizPhaseNext(); };
  /* @route @wizard */
  k.routeUndoDefer = function (cid, ids) {
    const id = String(cid || ''), c = rk.custById[id]; if (!c) return 0;
    const ords = k.routePushedOrders(id).filter(function (o) { return !Array.isArray(ids) || ids.indexOf(o.id) >= 0; });
    if (!ords.length) { if (u.toast) u.toast('Nothing of ' + k.custName(c) + ' is held for next week'); if (u.render) u.render(); return 0; }
    const facts = ords.map(function (o) { o.deliverAfter = null; return { type: 'order.set', key: o.id, payload: { orderId: o.id, set: { deliverAfter: null } } }; });
    const rl = { type: 'undeferred', custId: id, route: c.route || '' }, byN = (u.empName && u.empName()) || ''; if (byN) rl.by = String(byN).slice(0, 80);
    facts.push({ type: 'route.logged', key: id, payload: rl });
    if (u.onSave) u.onSave(facts);
    if (u.toast) u.toast('↩ ' + ords.length + ' order' + (ords.length > 1 ? 's' : '') + ' back on today\'s run — deliver ' + (ords.length > 1 ? 'them' : 'it'));
    if (u.render) u.render();
    return ords.length; };
  /* @route @wizard */
  k.wizUndoDefer = function (cid) {
    const w = k.wizGet(), id = String(cid || ''), pm = w && w.per && w.per[id];
    const n = k.routeUndoDefer(id, pm && pm.deferred ? pm.deferredIds : undefined);
    if (!w || !pm || !pm.deferred) { if (u.render) u.render(); return; }
    delete pm.deferred; delete pm.deferredIds; pm.touched = false;
    const e = k.wizExpected(id); pm.expBags = e.bags; pm.expPieces = e.pieces; pm.bags = e.bags; pm.pieces = e.pieces;
    const pi = (w.people || []).indexOf(id); if (n && pi >= 0) { w.pi = pi; w.step = 'confirm'; } w.moved = true; k.wizSave(); if (u.render) u.render(); };
  k.route = rk; k.custById = rk.custById; k.orderById = rk.orderById; k.DB = DB;
  return k;
}
/* @card @money */
function cpOf1053(res) { const r = res || {}, cp = { orderid: String(r.orderid || '').slice(0, 24), retref: String(r.ref || r.retref || '').slice(0, 40), last4: String(r.last4 || '').replace(/\D/g, '').slice(-4) }; if (r.brand && r.brand !== 'Card') cp.brand = String(r.brand).slice(0, 20); if (r.auth) cp.auth = String(r.auth).slice(0, 40); return cp; }
/* @route @card @money @collections */
function heldSettlePlan(v, recs, verdict, res, o) {
  const out = { facts: [], close: [], convert: [] };
  const live = (recs || []).filter(function (r) { return r && r.status === 'open' && r.reason === 'card-unconfirmed'; });
  if (!live.length) return { refused: 'Nothing is held any more — it was already settled.' };
  if (['charged', 'declined', 'not-charged'].indexOf(verdict) < 0) return { refused: 'Say whether it charged — nothing was recorded.' };
  const key = String(live[0].idem || ''), origin = key.split('|')[0], cid = live[0].customerId, msg = String((res && res.message) || '').slice(0, 120), cp = cpOf1053(res);
  if (live.some(function (r) { return r.idem !== key || r.customerId !== cid; })) return { refused: 'These held records are not one charge — settle each on its own.' };
  if (verdict === 'charged' && !cp.orderid) return { refused: 'The answer carried no CardPointe order id — nothing was booked. Check CardPointe.' };
  const had = (verdict === 'charged' && (origin === 'monthly' || origin === 'delivery')) ? moneyM.cpPaymentsOf(v.money, cp.orderid) : [];
  if (had.length && !(origin === 'delivery' && had.every(function (p) { return !p.voided && !p.refunded && !p.orderId && !(p.rows || []).some(function (w) { return !!w.orderId; }); }))) {
    live.forEach(function (r) { out.close.push({ id: r.id, how: 'Card — CardPointe order ' + cp.orderid + ' already on the books' }); });
    out.facts.push(doorLogFact('Card charge already on the books', 'CardPointe order ' + cp.orderid + ' (' + money1053(live.reduce(function (s, r) { return s + (r.cents || 0); }, 0)) + ') is already on the books — the held record' + (live.length > 1 ? 's' : '') + ' closed, nothing booked again', cid));
    out.already = true; return out; }
  if (origin === 'monthly') {
    const r = live[0];
    if (verdict === 'charged') { const b = bookOnce1053(v, cid, r.cents, cp, String(r.storeId || '1'), 'Monthly auto-charge — confirmed with CardPointe after its answer was lost', (o && o.by) || '', (o && o.at) || Date.now(), { bal: true, auto: 'monthly', fee: 0, what: 'the monthly auto-charge', door: 'monthly', owner: !!(o && o.owner), since: r.ts, suggest: !!(o && o.suggest) });    
      if (b.refused) return { refused: b.refused }; out.facts = b.facts; if (b.credit) out.said = b.said; out.close.push({ id: r.id, how: 'Card — confirmed with CardPointe' }); }
    else if (verdict === 'declined') out.convert.push({ id: r.id, reason: 'card-declined', cents: r.cents, detail: ('Monthly auto-charge declined' + (msg ? ' — ' + msg : '')).slice(0, 300) });
    else out.close.push({ id: r.id, how: 'Not charged — nothing was taken; the account still owes it' });
    return out;
  }
  if (origin !== 'delivery') return { refused: 'This held answer is settled from the chase list on its own screen.' };
  const byId = Object.create(null); (v.orders || []).forEach(function (o) { byId[o.id] = o; });
  const list = live.map(function (r) { return byId[r.orderId]; }).filter(Boolean);
  if (list.length !== live.length) return { refused: 'An order it holds is no longer in this tablet\'s working set — settle it from a counter.' };
  const rk = routeM.kitFor(v.pricebook, v.orders, v.customers, v.money, []), vc = rk.custById[cid] || null, pay = vc ? rk.billCust(vc) : null;
  const payer = pay && pay.id && pay.id !== cid ? pay.id : undefined, onAcct = !!(pay && (rk.custOnAccount(pay) || pay.billMonthly));
  if (verdict === 'charged') {
    const vx = v.coll ? Object.assign({}, v, { coll: { list: (v.coll.list || []).filter(function (r) { return !(r && r.status === 'open' && r.reason === 'card-unconfirmed' && r.idem === key && ((v.money && v.money.charges) || []).some(function (c) { return !!c && !c.voided && c.orderId === r.orderId; })); }) } }) : v;
    const b = bookOnce1053(vx, cid, live.reduce(function (s, r) { return s + (r.cents || 0); }, 0), cp, ROUTE_DRAWER_STORE, '', (o && o.by) || '', (o && o.at) || Date.now(), { known: true, shop: live.map(function (r) { return { id: r.orderId, cents: r.cents }; }), fee: 0, what: 'the route stop', door: 'delivery', route: true, owner: !!(o && o.owner), suggest: !!(o && o.suggest) });
    if (b.refused) return { refused: b.refused };
    out.facts = b.facts; if (b.credit || b.short) out.said = b.said; live.forEach(function (r) { out.close.push({ id: r.id, how: 'Card — confirmed with CardPointe' }); });
    return out;
  }
  const bank = verdict === 'declined', o2 = { note: bank ? 'Owed on delivery (card declined)' : 'Owed on delivery (card not charged)' }; if (payer) o2.payer = payer;
  const p = prepayM.pickupPlanMany(list, v.money, v.orders, 'account', {}, o2); if (p.refused) return { refused: p.refused };
  out.facts = p.facts.filter(function (f) { return f.type !== 'order.pickedup'; });
  const per = Object.create(null); (p.per || []).forEach(function (x) { per[x.orderId] = x.open; });
  live.forEach(function (r) { const owe = per[r.orderId] != null ? per[r.orderId] : r.cents;
    if (!bank && onAcct) out.close.push({ id: r.id, how: 'Not charged — billed on the account' });
    else if (owe > 0) out.convert.push({ id: r.id, reason: bank ? 'card-declined' : 'not-charged', cents: owe, detail: ((bank ? 'Card declined at the door' : 'Card not charged at the door') + (msg ? ' — ' + msg : '')).slice(0, 300) });
    else out.close.push({ id: r.id, how: 'Nothing left to collect (store credit covered it)' }); });
  return out;
}
/* @money */
function money1053(c) { return '$' + ((Math.round(Number(c) || 0)) / 100).toFixed(2); }
/* @money @card @audit */
function tookMore1053(cid, took, extra, orderid, what, sug) { return doorLogFact('⚠ CARD TOOK MORE THAN IS OWED', 'the card took ' + money1053(took) + ' (CardPointe order ' + orderid + ') for ' + what + ' — ' + money1053(extra) + ' of it, which nothing it paid can take any more, ' + (sug ? 'is SUGGESTED to the owner as the customer\'s store credit in a manager\'s settle (🎟 Admin → Customers → Store credit suggested) — it waits for the owner\'s approval; nothing is given until then' : 'is given to the customer as store credit (🎟)') + ': do NOT give it again' + (sug ? '' : '; a card refund only if the owner chooses'), cid, true); }
/* @card @money @credit @owner */
function sugLeft1056(facts, n0, root, extra, tag, by, orderid) {
  for (let i = n0; i < facts.length; i++) { const f = facts[i], p = f.payload || {}; if (p.custId !== root || p.cents !== extra) continue;
    if (f.type === 'charge.posted') p.what = ('Owed back — store credit suggested, waiting for the owner (' + tag + ')').slice(0, 200);
    else if (f.type === 'payment.taken') p.note = ('Card overpayment — store credit suggested, waiting for the owner (' + tag + ')').slice(0, 200);
    else if (f.type === 'credit.issued') facts[i] = { type: 'credit.proposed', key: root, payload: { custId: root, cents: extra, reason: ('The card took ' + money1053(extra) + ' more than it could pay (' + tag + ') — owed back to the customer as store credit; booked by ' + (by || 'a manager')).slice(0, 200), by: String(by || 'a manager').slice(0, 60), cpOrder: String(orderid || '').slice(0, 40) } }; }
}
/* @card @money @owner @admin */
function adminCardBookPlan(v, x, res, o) {
  x = x || {}; o = o || {}; const key = String(x.key || ''), door = key.split('|')[0], cid = String(x.cid || '').slice(0, 64), cents = Math.round(Number(x.cents) || 0), by = String(o.by || 'the owner').slice(0, 60);
  const cp = cpOf1053(Object.assign({ orderid: x.orderid, ref: x.ref }, res || {})), store = String(o.store == null ? '1' : o.store).slice(0, 8), what = { arpay: 'Charge balance', monthly: 'monthly auto-charge', pickup: 'a pickup', term: 'the card reader', arcollect: 'Money owed' }[door] || door;
  if (!cid || !(cents > 0)) return { refused: 'This charge names no customer or amount — nothing was booked.' };
  if (!cp.orderid) return { refused: 'This charge kept no CardPointe order id — nothing was booked. Check CardPointe.' };
  const sug = !!o.suggest;
  if (door === 'paylink') return { settle: true, facts: [], said: 'the pay link is marked paid — it books itself (a balance link while a tablet shows Home; a prepay link the hub books)' };
  if (moneyM.cpPaymentsOf(v.money, cp.orderid).length) return { settle: true, facts: [], said: 'CardPointe order ' + cp.orderid + ' is already on the books — nothing booked again' };
  const note = ('Card charge confirmed with CardPointe (' + what + ') — booked from Admin by ' + by).slice(0, 200);
  const held = ((v.coll && v.coll.list) || []).some(function (r) { return r && r.status === 'open' && r.reason === 'card-unconfirmed' && r.idem === key; }), rec1053 = held || !!(x.settled && x.settled.rec);
  if (door === 'arcollect' && sug) return arcBook1053(v, key, keeper1053(v, cid), cents, cp, store, by, o.at, undefined, true);
  if (door === 'arcollect') return arcBook1053(v, key, keeper1053(v, cid), cents, cp, store, by, o.at);
  const crec = door === 'collect' && !held && x.state === 'unbooked' ? (((v.coll && v.coll.byId) ? v.coll.byId.get(key.split('|')[1]) : null) || null) : null;
  if (door === 'delivery' && !held && x.state === 'unbooked') { const kp = key.split('|'), ids = String((kp.length >= 4 ? kp[2] : kp[1]) || '').split(',').filter(Boolean), qs = ids.map(function (id) { return ((v.orders || []).filter(function (q) { return q && q.id === id; })[0]) || null; });
    if (ids.length && qs.every(function (q) { return !!q && (q.voided || q.status === 'pickedup'); })) return saleBook1053(v, cid, cents, cp, store, note, by, o.at, { shop: ids, what: what, fee: 0, suggest: sug }); }
  if (crec && crec.status !== 'open') return credit1053(v, keeper1053(v, cid), cents, cp, store, note, 'the chase list\'s 💳', crec.clearedHow === 'Waived' ? { why: 'its chase record' + (crec.orderNumber ? ' (' + crec.orderNumber + ')' : '') + ' was written off by the owner since' } : { why: 'its chase record' + (crec.orderNumber ? ' (' + crec.orderNumber + ')' : '') + ' was settled another way since' + (crec.clearedHow ? ' (' + String(crec.clearedHow).slice(0, 60) + ')' : ''), twice: true }, by, o.at, sug);
  if (door === 'delivery' || door === 'collect' || (door === 'monthly' && held)) return { settle: true, facts: [], said: (x.state === 'unbooked' && door === 'delivery') ? (rec1053 ? 'settled at the hub — nothing booked here: the card APPROVED it, and it books from its ⚠ record on the chase list (🔎 Look it up there)' : 'settled at the hub — nothing booked here: the card APPROVED it — if the route phone lost the answer, its ⚠ record on the chase list books it (🔎 Look it up there); a stop the phone heard approved books from that phone when it reconnects (open the app on it)')
    : (x.state === 'unbooked' && door === 'collect') ? (rec1053 ? 'settled at the hub — nothing booked here: the card APPROVED it, and it books from its ⚠ record on the chase list (🔎 Look it up there)' : 'settled at the hub — nothing booked here: the card APPROVED it — if the tablet that ran it lost the answer, its ⚠ record on the chase list books it (🔎 Look it up there); one the tablet heard approved books from that tablet when it reconnects, or finish it from its record on the chase list (its 💳 for the same amount hands back this approval and charges nothing)')
    : 'settled at the hub — it books from its ⚠ record on the chase list when that reaches this tablet' + (door === 'delivery' ? ' (a stop the card approved books from the route phone\'s own records when it reconnects)' : '') + '; nothing booked here' };
  if (door === 'arpay' || door === 'monthly') return bookOnce1053(v, cid, cents, cp, store, note, by, o.at, { bal: true, auto: door === 'monthly' ? 'monthly' : undefined, fee: 0, what: what, door: door, since: x.at, suggest: sug });
  if (door !== 'pickup' && door !== 'term') return { refused: 'This charge is settled from the screen that ran it — nothing was booked here.' };
  const root = keeper1053(v, cid), mineQ = function (q) { return q.custId === cid || q.custId === root; };
  const byId = Object.create(null), byNo = Object.create(null); (v.orders || []).forEach(function (q) { if (q) { byId[q.id] = q; if (mineQ(q)) byNo[String(q.number || '')] = q; } });
  if (door === 'pickup') { const ids = (key.split('|')[2] || '').split(',').filter(Boolean), list = ids.map(function (id) { return byId[id] || null; });
    const prod = { received: 1, detailed: 1, inprocess: 1, assembled: 1 };
    if (list.every(Boolean)) list.sort(function (a, b) { return ((prod[a.status] ? 1 : 0) - (prod[b.status] ? 1 : 0)) || String(a.number).localeCompare(String(b.number)); });
    return saleBook1053(v, cid, cents, cp, store, note, by, o.at, { shop: list.every(Boolean) ? list.map(function (q) { return q.id; }) : ids, what: what, hand: 'finish it from the pickup screen with the same orders (they hand back this approval and charge nothing)', suggest: sug }); }
  const parts = Array.isArray(x.parts) ? x.parts.filter(function (q) { return q && typeof q === 'object'; }) : [];
  if (parts.length) { const fp = parts.filter(function (q) { return q.fee && !q.ar; }), op = parts.filter(function (q) { return q.ar && !q.orderId; });
    return bookOnce1053(v, cid, cents, cp, store, note, by, o.at, { known: true, shop: parts.filter(function (q) { return !q.ar && !q.fee && q.orderId; }), ar: parts.filter(function (q) { return q.ar && q.orderId; }), other: op.length ? { cents: op.reduce(function (s, q) { return s + q.cents; }, 0) } : null,
      fee: fp.length ? fp.reduce(function (s, q) { return s + q.cents; }, 0) : 'solve', feeIn: !fp.length, what: what, door: 'sale', suggest: sug }); }
  const typed = String(o.orderNo || '').split(/[\s,;]+/).filter(Boolean);
  if (!typed.length) return { refused: 'A card-READER sale is booked only on the order it paid for — type every order number it paid for (several: "A, B"). Nothing was booked.' };
  const miss = typed.filter(function (n) { return !byNo[n]; })[0]; if (miss) return { refused: 'Order ' + miss + ' is not one of this customer\'s on this tablet — nothing was booked.' };
  return saleBook1053(v, cid, cents, cp, store, note, by, o.at, { shop: typed.filter(function (n, i) { return typed.indexOf(n) === i; }).map(function (n) { return byNo[n].id; }), typed: true, what: what, suggest: sug });
}
/* @card @money @owner @admin */
function saleBook1053(v, cid, cents, cp, store, note, by, at, sale) {
  return bookOnce1053(v, cid, cents, cp, store, note, by, at, Object.assign({ fee: 'solve', door: 'sale' }, sale, { shop: (sale.shop || []).map(function (id) { return { id: String(id) }; }), ar: (sale.ar || []).map(function (id) { return { id: String(id) }; }), other: sale.other ? {} : null }));
}
/* @card @money @owner @admin */
function credit1053(v, cid, cents, cp, store, note, what, gone, by, at, sug) {
  return bookOnce1053(v, cid, cents, cp, store, note, by, at, { gone: [gone], what: what, fee: 0, door: 'collect', suggest: !!sug });
}
/* @money */
function part1053(x) { if (x && typeof x === 'object') { const c = Number(x.cents); return { id: String(x.id || x.orderId || ''), cents: Number.isInteger(c) && c >= 0 ? c : null }; } return { id: String(x || ''), cents: null }; }
/* @money @card @owner — connects the door to the records, part 3 of 3: a sale is booked once (src/routedoor/08-kit-3.js) */
/* @money @card */
function feeOf1053(cf, cents) { if (!cf || !cf.enabled) return 0; for (let f = 0; f <= Math.ceil(cents * 0.031) + 1; f++) if (prepayM.cardFeeCents(cf, cents - f) === f) return f; return 0; }
/* @card @money @owner @admin @credit */
function bookOnce1053(v, cid, cents, cp, store, note, by, at, sale) {
  const root = keeper1053(v, cid), mineQ = function (q) { return q.custId === cid || q.custId === root; }, arM = require('./ar'), byId = Object.create(null); (v.orders || []).forEach(function (q) { if (q) byId[q.id] = q; });
  const num = function (id) { return String((byId[id] && byId[id].number) || id); }, cf = v.pricebook && v.pricebook.cardFee, known = !!sale.known, owner = sale.owner !== false, dlv = sale.door === 'delivery';
  const kitW = function (sel) { return arM.kitFor(v.pricebook, v.orders, v.customers, v.money, v.till || null, v.coll || { list: [] }, { window: { __arcSel: sel } }); };
  const shopP = (sale.shop || []).map(part1053), arP = (sale.ar || []).map(part1053).filter(function (x, i, l) { return l.map(function (y) { return y.id; }).indexOf(x.id) === i; });
  let fee0 = sale.fee === 'solve' ? feeOf1053(cf, cents) : Math.max(0, Math.round(Number(sale.fee) || 0));
  if (known && sale.feeIn && fee0 > 0) { if (shopP.length && shopP[0].cents > fee0) shopP[0].cents -= fee0; else fee0 = 0; }
  if (!shopP.length && !arP.length && !sale.other && !sale.bal && !(sale.gone || []).length) return { refused: 'This card charge names nothing it paid for — nothing was booked.' };
  if (shopP.concat(arP).some(function (x) { return !byId[x.id]; })) return { refused: 'An order this card charge paid is not on this tablet — nothing was booked. Book it here from a tablet that has it' + (sale.hand ? ', or ' + sale.hand : '') + '.' };
  const k0 = kitW({}), c0 = k0.custById[root], pay0 = c0 ? (k0.billCust(c0) || c0) : null, payer = pay0 && pay0.id ? pay0.id : root;
  const owedOn = function (pid) { const o = Object.create(null), S = kitW({}).arCollectSel(pid); S.rows.forEach(function (r) { if (r.take > 0.005) o[r.o.id] = true; }); o.__other = S.otherAll > 0.005; return o; };
  const owP = owedOn(payer), owR = payer === root ? owP : owedOn(root), rack = [], held = [], arT = [], why = (sale.gone || []).map(function (g) { return g.why; }); let twice = (sale.gone || []).some(function (g) { return g.twice; }), moved = false, owedNot = (sale.gone || []).some(function (g) { return !g.twice; });
  const handed = function (id) { return ((v.money && v.money.charges) || []).some(function (c) { return !!c && !c.voided && c.orderId === id; }); };
  const goneOf = function (id, shop) { const q = byId[id], x = prepayM.orderMoney(v.money, id), own = q.voided ? 0 : prepayM.orderOpen(q, v.money);
    if (shop && !mineQ(q)) { moved = true; return num(id) + ' is not this customer\'s any more'; }
    if (q.voided) { owedNot = true; return num(id) + ' was voided'; }
    if (own > 0) { moved = true; return num(id) + (shop && q.status === 'pickedup' ? ' was handed over and is not on this customer\'s Money owed list' : ' is no longer on this customer\'s Money owed list'); }
    if (x.paid > 0 || x.drawn > 0) { twice = true; return num(id) + (shop ? ' was handed over and paid another way' : ' was paid another way since'); }
    owedNot = true; return num(id) + ' was written off since'; };
  shopP.forEach(function (x) { const q = byId[x.id];
    if (!mineQ(q) || q.voided) why.push(goneOf(x.id, true));
    else if (dlv && !handed(q.id)) held.push({ q: q, cap: x.cents });
    else if (q.status !== 'pickedup' && !q.unpaid) rack.push({ q: q, cap: x.cents });
    else if (owP[x.id] || owR[x.id]) arT.push({ id: x.id, cap: x.cents, pid: owP[x.id] ? payer : root });
    else why.push(goneOf(x.id, true)); });
  arP.forEach(function (x) { if (arT.some(function (y) { return y.id === x.id; })) return; if (owP[x.id] || owR[x.id]) arT.push({ id: x.id, cap: x.cents, pid: owP[x.id] ? payer : root }); else why.push(goneOf(x.id, false)); });
  const other = sale.other && owR.__other ? { cap: sale.other.cents == null ? null : sale.other.cents } : null; if (sale.other && !other) { owedNot = true; why.push('the older balance is no longer owed'); }
  const pre = Object.create(null); rack.forEach(function (r) { pre[r.q.id] = true; });
  const sp = rack.length ? prepayM.pickupPlanMany(rack.map(function (r) { return r.q; }), v.money, v.orders, 'card', pre) : { facts: [], per: [] }; if (sp.refused) return { refused: sp.refused + ' — nothing was booked.' };
  const due = Object.create(null), cut = Object.create(null); (sp.per || []).forEach(function (x) { due[x.orderId] = x.open; });
  let rackB = 0; rack.forEach(function (r) { const d = due[r.q.id] || 0, b = known && r.cap != null ? Math.min(d, r.cap) : d; cut[r.q.id] = b; rackB += b;
    if (known && r.cap != null && r.cap > d) { why.push(num(r.q.id) + ' owes ' + money1053(d) + ' now, not the ' + money1053(r.cap) + ' the card paid for it'); const m = prepayM.orderMoney(v.money, r.q.id); if (m.paid > 0) twice = true; } });
  const hp = held.length ? prepayM.pickupPlanMany(held.map(function (r) { return r.q; }), v.money, v.orders, 'card', {}) : { facts: [], per: [] }; if (hp.refused) return { refused: hp.refused + ' — nothing was booked.' };
  const hdue = Object.create(null), hcut = Object.create(null), hcr = Object.create(null); (hp.per || []).forEach(function (x) { hdue[x.orderId] = x.open; }); hp.facts.forEach(function (f) { if (f.type === 'credit.used') hcr[f.payload.orderId] = (hcr[f.payload.orderId] || 0) + f.payload.cents; });
  let heldB = 0; const short = []; held.forEach(function (r) { const d = hdue[r.q.id] || 0, b = r.cap == null ? d : Math.min(d, r.cap); hcut[r.q.id] = b; heldB += b;
    if (r.cap != null && r.cap < d) short.push({ id: r.q.id, cents: d - r.cap });
    if (r.cap != null && r.cap > d) { why.push(num(r.q.id) + ' owes ' + money1053(d) + ' now' + (hcr[r.q.id] ? ' (after ' + money1053(hcr[r.q.id]) + ' of store credit)' : '') + ', not the ' + money1053(r.cap) + ' the card paid for it'); if (prepayM.orderMoney(v.money, r.q.id).paid > 0) twice = true; } });
  const arFacts = [], arNames = []; let arB = 0, otherB = 0;
  const pids = arT.map(function (t) { return t.pid; }).concat(other ? [root] : []).filter(function (p, i, l) { return l.indexOf(p) === i; });
  for (let i = 0; i < pids.length; i++) { const pid = pids[i], mine = arT.filter(function (t) { return t.pid === pid; }), ids = mine.map(function (t) { return t.id; }), sel = Object.create(null), withOther = !!other && pid === root;
    kitW({}).arCollectSel(pid).rows.forEach(function (r) { if (ids.indexOf(r.o.id) < 0) sel[r.o.id] = false; }); if (!withOther) sel.__other = false;
    const part = [];
    if (dlv) kitW(sel).arCollectSel(pid).sel.forEach(function (r) { const t = mine.filter(function (y) { return y.id === r.o.id; })[0]; if (t && t.cap != null && Math.round(r.take * 100) > t.cap && !r.offBal) { part.push({ id: t.id, cap: t.cap, cents: Math.round(r.take * 100) - t.cap }); sel[t.id] = false; } });
    const k = kitW(sel), S1 = k.arCollectSel(pid);
    for (let j = 0; j < S1.sel.length; j++) { const r = S1.sel[j], t = mine.filter(function (y) { return y.id === r.o.id; })[0], take = Math.round(r.take * 100);
      if (!t) return { refused: num(r.o.id) + ' could not be booked as Money owed books it — nothing was booked.' };
      if (known && t.cap != null && take > t.cap) return { refused: 'The card paid ' + money1053(t.cap) + ' for ' + num(t.id) + ' but it is owed ' + money1053(take) + ' now — nothing was booked (not one cent off).' };
      if (known && t.cap != null && t.cap > take) why.push(num(t.id) + ' is owed ' + money1053(take) + ' now, not the ' + money1053(t.cap) + ' the card paid for it'); arNames.push(num(t.id)); }
    if (withOther) { const ot = Math.round(S1.other * 100); if (known && other.cap != null && ot > other.cap) return { refused: 'The card paid ' + money1053(other.cap) + ' toward the older balance but it is ' + money1053(ot) + ' now — nothing was booked (not one cent off).' }; if (known && other.cap != null && other.cap > ot) why.push('the older balance is ' + money1053(ot) + ' now, not the ' + money1053(other.cap) + ' the card paid toward it'); otherB = ot; }
    part.forEach(function (x) { arFacts.push({ type: 'payment.taken', key: pid, payload: { custId: pid, cents: x.cap, method: 'card', orderId: x.id, ar: true, note: ('A/R collected (Card) — ' + num(x.id)).slice(0, 200), store: store, cp: Object.assign({}, cp) } }); arB += x.cap; arNames.push(num(x.id)); short.push({ id: x.id, cents: x.cents }); });
    if (!(S1.total > 0.005)) continue;
    const ap = arM.collectPlan(k, pid, 'card', { store: store, by: by, at: at || Date.now(), cp: cp, fee: 0 }); if (ap.refused) return { refused: ap.refused + ' — nothing was booked.' };
    ap.facts.forEach(function (f) { arFacts.push(f); }); arB += Math.round(S1.total * 100); }
  let balB = 0; if (sale.bal) { const owe = Math.max(0, Math.round((((v.money && v.money.customers && v.money.customers[root]) || {}).balance) || 0)); balB = Math.min(owe, Math.max(0, cents - fee0 - rackB - arB)); if (balB < cents - fee0 - rackB - arB) { why.push('the balance holds only ' + money1053(owe) + ' now'); if (balB < cents) { if (!sale.since || paidDrop1053(v, root, sale.since) > 0) twice = true; else if (!balB) owedNot = true; } } }
  if (!known && rackB + arB > cents - fee0) { const over = rackB + arB - (cents - fee0), many = shopP.length + arP.length + (sale.other ? 1 : 0) > 1;
    return { refused: 'The card took ' + money1053(cents) + ' but ' + shopP.concat(arP).map(function (x) { return num(x.id); }).concat(sale.other ? ['the older balance'] : []).join(', ') + ' come' + (many ? '' : 's') + ' to ' + money1053(rackB + arB + (fee0 > 0 ? prepayM.cardFeeCents(cf, rackB + arB) : 0)) + (fee0 ? ' with the card fee' : '') + ' now — ' + money1053(over) + ' more than the card paid for ' + (many ? 'them' : 'it') + ' (a price went up, or store credit counted at the tap was spent since) — nothing was booked (not one cent off).' + (sale.typed ? ' Type every order this sale paid for, and only those.' : '') + (rack.length && !arT.length && !other ? ' To book it: take the ' + money1053(over) + ' at the pickup screen first (➗ Split payment — cash or check), then book it here.' : '') }; }
  const ear = sp.facts.filter(function (f) { return f.type === 'credit.earmarked'; }).reduce(function (s, f) { return s + f.payload.cents; }, 0);
  if (sale.typed && !why.length && rackB + arB + fee0 + ear < cents && !rack.some(function (r) { const m = prepayM.orderMoney(v.money, r.q.id); return m.paid > 0 || m.credit > 0; })) return { refused: 'The card took ' + money1053(cents) + ' but ' + shopP.map(function (x) { return num(x.id); }).join(', ') + ' come' + (shopP.length > 1 ? '' : 's') + ' to ' + money1053(rackB + arB + fee0) + ' — nothing was booked. Type every order this sale paid for.' };
  const goods = rackB + arB + balB + heldB, fee = fee0 > 0 ? Math.min(fee0, prepayM.cardFeeCents(cf, goods)) : 0, extra = cents - goods - fee;
  if (extra < 0) return { refused: 'What this card charge paid comes to more than the ' + money1053(cents) + ' it took — nothing was booked (not one cent off).' };
  if (extra > 0 && !why.length) { const nm = shopP.concat(arP).map(function (x) { return num(x.id); }).concat(sale.other ? ['the older balance'] : []); why.push((nm.length ? nm.join(', ') + (nm.length > 1 ? ' come' : ' comes') : 'what it paid comes') + ' to ' + money1053(goods + fee) + ' now'); }
  if (extra > 0 && !owner) return { refused: 'CardPointe shows it charged ' + money1053(cents) + ', but ' + why.join('; ') + ' — the owner or a manager books it (✓ It charged, their PIN): what it paid on what it paid, and the ' + money1053(extra) + ' left over as the customer\'s store credit (the owner\'s press gives it; a manager\'s suggests it for the owner to approve). Nothing was booked; do NOT charge the card again.' };
  const hFacts = hp.facts.filter(function (f) { return f.type !== 'order.pickedup' && f.type !== 'payment.taken'; }).map(function (f) { return { type: f.type, key: f.key, payload: Object.assign({}, f.payload) }; })
    .concat(held.filter(function (r) { return hcut[r.q.id] > 0; }).map(function (r) { return { type: 'payment.taken', key: r.q.custId, payload: { custId: r.q.custId, cents: hcut[r.q.id], method: 'card', orderId: r.q.id, store: store, cp: Object.assign({}, cp) } }; }));
  let facts = hFacts.concat(sp.facts.filter(function (f) { return f.type !== 'order.pickedup'; }).map(function (f) { return { type: f.type, key: f.key, payload: Object.assign({}, f.payload) }; }).filter(function (f) {
    if (f.type !== 'payment.taken') return true; const b = cut[f.payload.orderId] || 0; if (!(b > 0)) return false; if (b < f.payload.cents) { f.payload.cents = b; delete f.payload.full; }
    f.payload.cp = Object.assign({}, cp); f.payload.note = note; f.payload.store = store; return true; })).concat(arFacts);
  if (balB > 0) { const p = { custId: root, cents: balB, method: 'card', ar: true, note: note, store: store, cp: Object.assign({}, cp) }; if (sale.auto) p.auto = sale.auto; facts.push({ type: 'payment.taken', key: root, payload: p }); }
  facts = moneyM.oneChargeFacts(facts);
  if (fee > 0) { facts.push({ type: 'charge.posted', key: root, payload: { custId: root, cents: fee, what: String((cf && cf.label) || 'Card fee').slice(0, 80) } }); facts.push({ type: 'payment.taken', key: root, payload: { custId: root, cents: fee, method: 'card', store: store, cp: Object.assign({}, cp) } }); }
  if (extra > 0) { const tag = 'CardPointe order ' + cp.orderid, n0 = facts.length;
    facts.push({ type: 'charge.posted', key: root, payload: { custId: root, cents: extra, what: ('Owed back — given as store credit (' + tag + ')').slice(0, 200) } });
    facts.push({ type: 'payment.taken', key: root, payload: { custId: root, cents: extra, method: 'card', note: ('Card overpayment — given as store credit (' + tag + ')').slice(0, 200), store: store, cp: Object.assign({}, cp) } });
    facts.push({ type: 'credit.issued', key: root, payload: { custId: root, cents: extra, reason: ('The card took ' + money1053(extra) + ' more than it could pay (' + tag + ') — owed back as store credit, booked by ' + (by || 'the owner')).slice(0, 200) } });
    if (owner && sale.suggest) sugLeft1056(facts, n0, root, extra, tag, by, cp.orderid); }
  const pays = facts.filter(function (f) { return f.type === 'payment.taken' && !f.payload.prepay; }).concat(facts.filter(function (f) { return f.type === 'payment.taken' && f.payload.prepay; }));
  if (pays.length > 1 || extra > 0) pays.forEach(function (f, i) { const pl = f.payload; pl.cp = Object.assign({}, pl.cp); pl.cp.part = i + 1; });
  if (sale.route) pays.forEach(function (f) { f.payload.route = true; });
  if (short.length) facts.push(doorLogFact('⚠ CARD CHARGE ≠ WHAT THE STOP CAME TO', 'the card took ' + money1053(cents) + ' (CardPointe order ' + cp.orderid + ', ref ' + (cp.retref || '—') + ') but ' + short.map(function (x) { return num(x.id) + ' owes ' + money1053(x.cents) + ' more than the card paid for it'; }).join('; ') + ' now — ' + money1053(short.reduce(function (s, x) { return s + x.cents; }, 0)) + ' is still owed', root, true));
  if (extra > 0) facts.push(tookMore1053(root, cents, extra, cp.orderid, sale.what || 'a card charge', owner && !!sale.suggest));
  const sold = dlv ? held : rack, cutOf = dlv ? hcut : cut, dueOf = dlv ? hdue : due;
  const shortW = short.length ? ' — ' + short.map(function (x) { return num(x.id) + ' still owes ' + money1053(x.cents); }).join('; ') + ' (a price went up, or store credit counted at the door was spent since)' : '';
  return { settle: true, credit: extra > 0, left: extra, short: short.length > 0, facts: facts, said: said1053(sale, cents, sold.filter(function (r) { return cutOf[r.q.id] > 0; }).map(function (r) { return num(r.q.id); }), sold.every(function (r) { return cutOf[r.q.id] >= (dueOf[r.q.id] || 0); }), dlv ? heldB : rackB, arNames, otherB, arB, balB, fee, extra, why, twice, moved, owedNot) + shortW };
}
/* @card @money @owner @admin */
function said1053(sale, cents, rackN, rackAll, rackB, arN, otherB, arB, balB, fee, extra, why, twice, moved, owedNot) {
  const arWords = arN.concat(otherB > 0 ? ['the older balance'] : []).join(', ');
  if (!extra) { const also = why.length ? ' (' + why.join('; ') + ')' : '';
    if (sale.door === 'arcollect') return money1053(cents) + ' booked on ' + (arN.length ? arN.join(', ') + (otherB > 0 ? ' and the older balance' : '') : 'the older balance') + ', as Money owed books it' + also;
    if (sale.bal && !rackB && !arB) return money1053(cents) + ' booked on the account' + also;
    if (sale.door === 'delivery') return money1053(cents) + ' booked as paid on ' + rackN.concat(arN).join(', ') + also;
    return money1053(cents) + (rackB ? ' booked as prepaid on ' + rackN.join(', ') + (arB ? ' and' : (rackAll ? ' — its hand-over charges nothing more' : ' — its hand-over charges only what it still owes')) : ' booked') + (arB ? ' on ' + arWords + ', as Money owed books it' : '') + also;
  }
  const got = [].concat(rackB ? [money1053(rackB) + (sale.door === 'delivery' ? ' is booked as paid on ' : ' is booked as prepaid on ') + rackN.join(', ')] : [], arB ? [money1053(arB) + ' is booked on ' + arWords + ', as Money owed books it'] : [], balB ? [money1053(balB) + ' is booked on the account'] : [], fee ? ['the card fee ' + money1053(fee) + ' is booked'] : []);
  return (twice ? 'The customer paid for this twice: ' : moved ? 'What this charge paid moved since: ' : owedNot ? 'What this charge paid is no longer owed: ' : 'What this charge paid costs less now: ') + why.join('; ') + ' — ' + (got.length ? 'of the ' + money1053(cents) + ' the card took, ' + got.join('; ') + '; the other ' : 'the ') + money1053(extra) + (got.length ? '' : ' the card took') + ((sale.suggest && sale.owner !== false) ? ' is SUGGESTED to the owner as the customer\'s store credit (🎟 Admin → Customers → Store credit suggested) — nothing is given until the owner approves it; do NOT give it again' : ' is given to the customer as store credit (🎟; credit first spends it at their next hand-over) — do NOT give it again; a card refund only if you choose');
}
/* @money @ar @card */
function paidDrop1053(v, cid, since) { const t = Number(since) || 0, m = (v && v.money) || {}, mine = function (x) { return !!x && x.custId === cid && (x.at || 0) >= t; }, inv = Object.create(null);
  (m.charges || []).forEach(function (c) { if (c && c.custId === cid && !c.voided && c.onAccount && c.orderId && (c.at || 0) <= t) inv[c.orderId] = true; });
  return (m.payments || []).filter(function (p) { return mine(p) && !p.voided && !p.prepay && p.ar; }).reduce(function (s, p) { return s + p.cents - (p.refunded || 0); }, 0)
    + (m.creditUses || []).filter(function (u) { return mine(u) && (!u.orderId || inv[u.orderId]); }).reduce(function (s, u) { return s + u.cents; }, 0); }
/* @customer */
function keeper1053(v, cid) { const by = Object.create(null); ((v && v.customers) || []).forEach(function (c) { if (c && c.id != null) by[c.id] = c; }); let id = cid; for (let n = 0; n < 10 && by[id] && by[id].mergedInto && by[id].mergedInto !== id; n++) id = by[id].mergedInto; return id; }
/* @card @money @owner @admin @ar */
function arcBook1053(v, key, cid, cents, cp, store, by, at, note, sug) {
  const parts = String(key).split('|'), ids = String(parts[2] || ''), arM = require('./ar'), byId = Object.create(null); (v.orders || []).forEach(function (o) { if (o) byId[o.id] = o; });
  let named = ids === 'other' ? [] : ids.split(',').filter(Boolean);
  const nt = note || ('Card charge confirmed with CardPointe (Money owed) — booked from Admin by ' + by).slice(0, 200), sale = { fee: 'solve', what: 'Money owed', door: 'arcollect', suggest: !!sug };
  const kitW = function (sel) { return arM.kitFor(v.pricebook, v.orders, v.customers, v.money, v.till || null, v.coll || { list: [] }, { window: { __arcSel: sel } }); };
  const owedNow = function () { const o = Object.create(null); kitW({}).arCollectSel(cid).rows.forEach(function (r) { if (r.take > 0.005) o[r.o.id] = true; }); return o; };
  if (parts.length < 4 || parts[3] !== String(cents)) {
    named = named.filter(function (id) { return !!byId[id]; }); const ow = owedNow();
    if (named.some(function (id) { return !ow[id]; })) return bookOnce1053(v, cid, cents, cp, store, nt, by, at, Object.assign(sale, { ar: named }));
    return { refused: 'This Money owed charge named more invoices than its record keeps, so it cannot be booked here — finish it from Money owed with the same invoices ticked (they hand back this approval and charge nothing). Nothing was booked.' }; }
  if (named.some(function (id) { return !byId[id]; })) return { refused: 'An invoice this Money owed charge names is not on this tablet — nothing was booked. Finish it from Money owed with the same invoices ticked (they hand back this approval and charge nothing), or book it here from a tablet that has it.' };
  const withOther = ids === 'other' || (function () { const sel = Object.create(null); kitW({}).arCollectSel(cid).rows.forEach(function (r) { if (named.indexOf(r.o.id) < 0) sel[r.o.id] = false; });
    const S1 = kitW(sel).arCollectSel(cid), tot = Math.round(S1.total * 100); return S1.other > 0.005 && tot + prepayM.cardFeeCents(v.pricebook && v.pricebook.cardFee, tot) === cents; })();
  return bookOnce1053(v, cid, cents, cp, store, nt, by, at, Object.assign(sale, { ar: named, other: withOther ? {} : null }));
}
module.exports = { kit: kit, kitFor: kitFor, collectionFact: collectionFact, heldSettlePlan: heldSettlePlan, adminCardBookPlan: adminCardBookPlan };
