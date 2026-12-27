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
