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
