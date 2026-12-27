/* @order @money @rack — an order's history, its store, prepaying, and marking it ready (src/pickup/02-order-history.js) */
/* @order @money — what has actually been PAID on this order */
function orderPaidTotal(o){ var _v=payVoidedIds(); return (DB.payments||[]).filter(function(p){ return p.orderId===o.id && p.amount>0 && p.method!=='Card fee' && /card|cash|check/i.test(p.method) && !_v[p.id]; }).reduce(function(s,p){ return s+p.amount; },0); }
/* @money @refund — the payments that were VOIDED */
function payVoidedIds(){ var P=DB.payments||[]; var k=P.length+'|'+((P[P.length-1]||{}).id||'');
  if(window.__pvDB===DB && window.__pvKey===k && window.__pvSet) return window.__pvSet;
  var s={}; P.forEach(function(p){ if(p && p.reversalOf && (Number(p.amount)||0)<0 && /void/i.test(p.method||'')) s[p.reversalOf]=1; });
  window.__pvDB=DB; window.__pvKey=k; window.__pvSet=s; return s; }
/* @assemble @store — which COUNTER's production schedule an order belongs to */
function orderRungStore(o){ var r=Number((o&&o.rungStore!=null)?o.rungStore:((o&&o.storeId)!=null?o.storeId:1)); return STORES.counterOf(r); }
/* @assemble @store — where the pieces were detailed */
function orderDetailStore(o){ var d=Number((o&&o.detailStore!=null)?o.detailStore:orderRungStore(o)); return STORES.counterOf(d); }
/* @assemble @store — the counter's name for headers */
function counterLabel(sid){ var s=storeById(Number(sid)); return 'Detailed in '+((s&&s.name)?String(s.name).split('–').pop().trim():('store '+sid)); }
/* @render — a time as a date and time a person can check against their own memory */
function fmtClockDT(ts){ try{ return new Date(ts).toLocaleString([],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}); }catch(e){ return ''; } }
/* @order @log @render */
function orderHistoryHtml(o){
  if(!o) return '';
  var num=String(o.number||''); if(!num) return '';
  var base=String(o.splitFrom||'').trim();
  if(!base){ var _m=num.match(/^(.*\d)-\d{2}$/); base=_m?_m[1]:num; }
  var _id='ohist:'+num;
  var connected=(typeof SYNC!=='undefined' && SYNC.apiBase && hubKey());
  var cache=window.__ohHub[base];
  var local=(DB.activity||[]).filter(function(a){ var d=a&&String(a.detail||''); return d && (d.indexOf(num)>=0 || (base!==num && d.indexOf(base)>=0)); })
    .sort(function(a,b){ return (a.ts||0)-(b.ts||0); });
  var events = cache ? cache.events : local;
  var source = cache ? 'hub' : (connected ? 'loading' : 'local');
  var h='<div class="panel" style="margin-top:14px;padding:0;overflow:hidden">';
  h+='<div style="background:#11314f;color:#fff;padding:8px 12px;font-weight:800;font-size:15px;text-align:center;cursor:pointer;user-select:none" onclick="discToggle('+jsArg(_id)+')">'+
     discCaret(_id)+' 📜 History · '+esc(num)+' — '+esc(o.status||'')+(String(o.rackLoc||'').trim()?' · '+esc(o.rackLoc):'')+
     '<span style="font-weight:400;font-size:12px;opacity:.85"> · '+events.length+' event'+(events.length!==1?'s':'')+
     ' — tap to '+(discOpen(_id)?'hide':'open')+'</span></div>';
  if(!discOpen(_id)) return h+'</div>';
  h+='<div id="ohbody-'+esc(base)+'">'+orderHistoryBody(events, base, o, source)+'</div>';
  h+='</div>';
  if(connected && (!cache || (Date.now()-(cache.at||0))>12000)) orderHistoryLoad(base, o);
  return h;
}
/* @order @log @render — the History table */
function orderHistoryBody(events, base, o, source){
  var t=computeTotals(o), paid=Math.round((orderPaidTotal(o)+(o.cashRounded||0))*100)/100, cr=Math.round((o.creditApplied||0)*100)/100;    
  var dueO=Math.max(0, Math.round((t.total-cr-paid)*100)/100); paid=Math.round((paid+cr)*100)/100;
  var pcs=(pricing.wfQty(o)?pricing.wfPieces(o):orderPieces(o)), bgs=orderBags(o);
  var h='';
  var _dl=(o.lines||[]).map(function(l,ix){ if(!l||l.happyBag) return null; var pi=l.priceId?priceItem(l.priceId):null; if(!pi) return null;
    var stId=(l.detailStore!=null)?Number(l.detailStore):orderDetailStore(o); var stName=String(counterLabel(stId)).replace('Detailed in ','').trim()+(l.detailStore==null?' ~':'');
    var who=l.detailByName?esc(l.detailByName):'<span class="muted">not recorded</span>';
    var when2=l.detailAt?esc(fmtClockDT(l.detailAt)):'<span class="muted">—</span>';
    return '<tr><td>'+(ix+1)+'</td><td>'+esc(prefsM.typedName(l,pi)||pi.name)+'</td><td>'+esc(stName)+'</td><td>'+who+'</td><td>'+when2+'</td></tr>'; }).filter(Boolean).join('');
  if(_dl) h+='<div style="padding:8px 12px;border-bottom:1px solid #e3e7ea"><b style="font-size:13px">🧵 Who detailed each piece</b> <span class="muted" style="font-size:11px">(~ = station estimated · "not recorded" = detailed before who-logging began)</span><div style="overflow-x:auto"><table style="font-size:13px;margin:4px 0"><tr><th>#</th><th>Item</th><th>Station</th><th>By</th><th>When</th></tr>'+_dl+'</table></div></div>';
  if(!events.length){ h+='<p class="muted" style="padding:12px;margin:0">'+(source==='loading'?'Loading this order’s history from the hub…':'Nothing logged against this order yet.')+'</p>'; }
  else {
    h+='<div style="overflow-x:auto"><table style="font-size:13.5px;margin:0"><tr><th>Date/Time</th><th>Event</th><th>User</th><th>Station</th><th>Detail</th></tr>';
    events.forEach(function(a){ var d=a.ts?new Date(a.ts):null;
      var when=d?(d.toLocaleDateString(undefined,{month:'numeric',day:'numeric'})+' '+d.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})):'—';
      var det=String(a.detail||'').split(base).join('').replace(/^[\s·—-]+/,'').trim();
      h+='<tr><td style="white-space:nowrap">'+esc(when)+'</td><td><b>'+esc(a.type||'—')+'</b></td><td>'+esc(a.emp||'—')+'</td><td>'+esc(a.ws||'—')+'</td><td>'+esc(det||'—')+'</td></tr>'; });
    h+='<tr style="border-top:2px solid #333;font-weight:800;background:#f4f6f8"><td colspan="3">'+pcs+' piece'+(pcs!==1?'s':'')+' · '+bgs+' bag'+(bgs!==1?'s':'')+'</td><td class="right">'+money(t.total)+'</td><td class="right">'+(dueO>0?'due '+money(dueO):(paid>0?'paid':'—'))+'</td></tr>';
    h+='</table></div>';
  }
  h+='<div class="muted" style="padding:7px 12px;font-size:12px;border-top:1px solid #e3e7ea">'+
     (source==='hub'?'✓ the complete record from the hub — every step, never trimmed.'
      :source==='loading'?'showing this device’s recent log — pulling the complete record from the hub…'
      :'✓ every fact this tablet holds for it — the system keeps every step, never trimmed.')+'</div>';
  return h;
}
/* @store — a store's plain name for people */
function storeLabel(sid){ var s=storeById(Number(sid)); return (s&&s.name)?String(s.name).split('–').pop().trim():('Store '+sid); }
/* @order @store — is this order living at a different counter than the one that rang it in AND off its customer's assignment? */
function orderCrossCounter(o){ if(!o||o.rungStore==null) return false; var s=Number(o.storeId); if(!STORES.isCounter(s)) return false;
  if(orderRungStore(o)===STORES.counterOf(s)) return false;
  var c=cust(o.customerId); if(c&&Number(c.mainStore)===s) return false;
  return true; }
/* @order @store @render */
function orderStorePill(o){
    return '<p class="muted" style="margin:4px 0">🏪 '+esc(storeLabel(o.storeId))+' order'+(orderCrossCounter(o)?' <span style="background:#fde0c2;color:#8a5a12;border-radius:4px;padding:1px 6px;font-size:12px">⚠ rung in at '+esc(storeLabel(orderRungStore(o)))+' — check the store is right</span>':'')+'</p>';
}
/* @order @store @render — 🏪 Move store, outlined amber when the order is cross-counter */
function orderMoveStoreBtn(o, active){
  var h=''; if(active) h+='<button class="btn" '+(orderCrossCounter(o)?'style="border-color:#c47f17;color:#8a5a12" ':'')+'type="submit">🏪 Move store</button>'; return h;
}
/* @customer @account @render — the card's line under the name */
function custCardHead(c){
  return '<span class="muted">'+(c.isBusiness?'🏢 Business · ':'')+fmtPhone(c.phone)+(c.email?' · '+esc(c.email):'')+'<br>'+esc((storeById(c.mainStore)||{name:'—'}).name.split('–')[0].trim())+(c.isAccount?' · ACCOUNT'+(c.accountNo?' #'+esc(String(c.accountNo)):''):'')+(c.route?' · '+esc(c.route):'')+'</span>';
}
/* @money @input — a tapped chip puts its amount in the prepay box, to the cent */
function setPpAmt(v){ var e=document.getElementById('ppamt'); if(e) e.value=(Math.round(Number(v)*100)/100).toFixed(2); }
/* @money @render — the prepay box's one-tap chips */
function prepayChips(o, due){
  var c=cust(o.customerId)||{}; var half=Math.round(due*50)/100;
  return ''+


    '<div class="row" style="gap:6px;margin:2px 0 6px"><button class="chip" type="button" data-act="pp-chip" data-v="'+half+'">½ deposit '+money(half)+'</button><button class="chip" type="button" data-act="pp-chip" data-v="'+due.toFixed(2)+'">Full '+money(due)+'</button></div>';
}
/* @rack — is this a place a person can put a hand on the clothes */
function rackLocReal(loc){ var s=String(loc||'').trim();
  if(!s) return false;
  if(s==='#') return false;
  if(/^ABC:\s*$/i.test(s)) return false;
  return true; }
/* @rack @order — the ONE gate into Ready */
function markReady(o, after){ const c=cust(o.customerId);
  if(!rackLocReal(o.rackLoc)){ toast('⚠ Scan it onto the rack first — "Ready" has to say where the clothes are'); return; }
  o.status='Ready'; o.readyAt=Date.now(); o._t=hlcNow(); saveDB();
  logEvent('Rack/Ready', o.number+' @ '+(o.rackLoc||'?')+(o.rackNote?' ('+o.rackNote+')':''));
  if(!readyHold(o)) readyTextSend(o,c);
  if(typeof after==='function'){ after(o,c); return; }
  toast('✓ '+o.number+' ready · '+(o.rackLoc||'(no loc)')+(o.rackNote?' — '+o.rackNote:'')+' · 📲 '+(c?c.first:'')); go('rack');
}
/* @order @rack — ✅ Mark ready from the order screen */
function orderMarkReady(oid){ var o=order(oid); if(!o) return; if(!state.employeeId){ toast('Sign in first'); return; }
  if(!rackLocReal(o.rackLoc)) return orderReadyWhere(oid);
  markReady(o, function(){ toast('✅ '+o.number+' marked ready'); go('order',{orderId:oid}); }); }
/* @order @rack @render — "Where are these clothes?" */
function orderReadyWhere(oid){ var o=order(oid); if(!o) return;
  modal('<h2>📍 Where are these clothes?</h2>'+
    '<p style="font-size:16px;line-height:1.45;margin:.2em 0"><b>'+esc(o.number)+'</b> doesn\'t have a location yet. "Ready" has to say where they are, so nobody is ever sent to an empty spot.</p>'+
    '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:14px;flex-wrap:wrap">'+
      '<button class="back" onclick="closeModal()">Cancel</button>'+
      '<button class="btn" onclick="closeModal();rackManual(\''+oid+'\')">📍 Putting it on the rack</button>'+
      '<button class="btn green" onclick="orderReadyAtCounter(\''+oid+'\')">🧍 In my hands — selling it now ▶</button>'+
    '</div>'); }
/* @order @pickup — in someone's hands */
function orderReadyAtCounter(oid){ var o=order(oid); if(!o) return;
  o.rackLoc='AT COUNTER'; o._t=hlcNow(); closeModal();
  markReady(o, function(){ logEvent('Sold from hand', o.number+' — found, finished and sold without a rack stop · by '+(empName()||'—'));
    toast('✅ '+o.number+' ready — take payment'); go('pickup',{customerId:o.customerId}); }); }
/* @store — the counter a store belongs to */
function storeFamily(sid){ var s=storeById(Number(sid)); if(s && STORES.isRoute(s.id,s.name)) return (s.parentStore!=null?Number(s.parentStore):STORES.routeCounter); return Number(sid); }
/* @store — is this store in this station's scope */
function scopeMatch(sid){ return state.allStores || storeFamily(sid)===storeFamily(state.store); }
/* @money @order — what is still open on one order */
function orderOpenBalance(o){ return Math.max(0, Math.round((computeTotals(o).total-(o.creditApplied||0)-orderPaidTotal(o))*100)/100); }
/* @pickup @customer — the pickup search, per customer */
function pickupGroups(q, statuses, screen){
  var useStatuses=statuses;
  if(screen==='pickup' && q){ useStatuses=['Ready','Racked','Received','Detailed','In Process','Assembled','PickedUp']; }
  let list=DB.orders.filter(o=>useStatuses.includes(o.status) && scopeMatch(o.storeId));
  if(screen==='pickup') list=list.filter(function(o){ return o.status!=='PickedUp' || (['paid','waived'].indexOf(o.paymentStatus)<0 && orderOpenBalance(o)>0.004); });
  if(q){ list=list.filter(o=>{ const c=cust(o.customerId);
    return (c && custMatches(c,q)) || String(o.number||'').toLowerCase().indexOf(q.toLowerCase().trim())>=0; }); }
  if(screen==='pickup'){
    var pnpBy=Object.create(null), pnpOpen=Object.create(null), _xm=custExtraMap();
    list.forEach(function(o){ if(o.status==='PickedUp') (pnpBy[o.customerId]=pnpBy[o.customerId]||[]).push({o:o, open:orderOpenBalance(o)}); });
    Object.keys(pnpBy).forEach(function(cid){ pnpOwedRows(cust(cid), pnpBy[cid], _xm).forEach(function(r){ pnpOpen[r.o.id]=r.open; }); });
    list=list.filter(function(o){ return o.status!=='PickedUp' || (o.id in pnpOpen); });
    var byC={}, seq=[];
    list.forEach(function(o){ var cid=o.customerId; if(!byC[cid]){ byC[cid]={cid:cid, c:cust(cid), ready:0, proc:0, pnp:0, owed:0, pcs:0, paid:0}; seq.push(cid); } var g=byC[cid];
      if(['Ready','Racked'].indexOf(o.status)>=0 && !o.laterPickup){ g.ready++; if(o.paymentStatus==='paid') g.paid++;   g.pcs+=(pricing.wfQty(o)?pricing.wfPieces(o):orderPieces(o));   }
      else if(['Received','Detailed','In Process','Assembled'].indexOf(o.status)>=0){ g.proc++; }
      else if(o.status==='PickedUp'){ g.pnp++; g.owed=Math.round((g.owed+pnpOpen[o.id])*100)/100; } });
    var groups=seq.map(function(cid){ return byC[cid]; }).filter(function(g){ return g.c; });
    groups.sort(function(a,b){ var r=(b.ready>0?1:0)-(a.ready>0?1:0); if(r) return r; return String((a.c.last||'')+' '+(a.c.first||'')).toLowerCase().localeCompare(String((b.c.last||'')+' '+(b.c.first||'')).toLowerCase()); });
    return groups; }
}
/* @pickup @render — one customer's pickup summary */
function pickupGroupBits(g){
      var bits=[]; if(g.ready) bits.push('<b style="color:#1e8449">'+g.ready+' ready</b>'); if(g.paid) bits.push('<b style="color:#1e8449">✓ '+(g.paid===g.ready?'paid':g.paid+' paid')+'</b>');     if(g.proc) bits.push('<span class="muted">'+g.proc+' in process</span>'); if(g.pnp && !(g.c && custOnAccount(g.c))) bits.push('<b style="color:#c0392b">🛍 owes '+money(g.owed)+'</b>'); return bits.join(' · ');
}
