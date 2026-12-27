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
