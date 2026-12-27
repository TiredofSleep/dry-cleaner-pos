/* @assemble @order @rack — assembly: happy bags, tags seen before, a missed scan (src/asmextras/01-scan-help.js) */
'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @assemble @port */
function kit(env) {
  var DB = env.DB || { orders: [] }, cust = env.cust || function () { return null; }, order = env.order || function (id) { return (DB.orders || []).find(function (o) { return o.id === id; }); }, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, toast = env.toast || function () {}, hlcNow = env.hlcNow || function () { return 0; }, saveDB = env.saveDB || function () {}, logEvent = env.logEvent || function () {}, state = env.state || {}, go = env.go || function () {}, can = env.can || function () { return false; }, denyMsg = env.denyMsg || function () {}, empName = env.empName || function () { return ''; }, curRole = env.curRole || function () { return ''; }, setRackLoc = env.setRackLoc || function (o, loc) { o.rackLoc = loc; }, S = env.S || function () { return { stores: [] }; }, readyHold = env.readyHold || function () { return false; }, asmHoldReadyText = env.asmHoldReadyText || function () { return false; }, readyTextSend = env.readyTextSend || function () {}, confirm = env.confirm || function () { return false; }, window = env.window || {}, SpeechSynthesisUtterance = env.SpeechSynthesisUtterance || function (t) { this.text = t; }, setTimeout = env.setTimeout || function (f, ms) { return globalThis.setTimeout(f, ms); }, localStorage = env.localStorage || { setItem: function () {}, getItem: function () { return null; } }, stationRemember = env.stationRemember || function () {}, render = env.render || function () {}, stationRecord = env.stationRecord || function () { return null; }, wsName = env.wsName || function () { return ''; }, document = env.document || { getElementById: function () { return null; } }, val = env.val || function () { return ''; }, asmRepromise = env.asmRepromise || function () {};
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @route @customer — is this a route customer */
function custIsRoute(c){ return !!(c && c.route && String(c.route).trim()); }
/* @route @order — does THIS ORDER leave on the van? The order's own o.fulfill */
function orderIsRoute(o){ if(!o) return false; if(o.fulfill==='counter') return false; if(o.fulfill==='route') return true; return custIsRoute(cust(o.customerId)||{}); }
/* @bag @order — does this order travel in the customer's own reusable bag */
function orderHasHappyBag(o){ if(!o) return false; var c=cust(o.customerId)||{}; return o.kind==='express' || o.happyBag===true || orderIsRoute(o); }
/* @bag @assemble @print — does this order's Happy-Bag-back instruction PRINT on the invoice */
function happyBagBackByPrint(o){ return !!(o && STORES.bagBack(o.storeId) && !orderIsRoute(o)); }
/* @bag — the click-OK "put the Happy Bag back" popup */
function happyBagReminder(o){ var c=cust(o.customerId)||{};
  modal('<div style="text-align:center"><div style="font-size:46px">📦</div>'+
    '<h2 style="margin:.3em 0">Happy Bag order</h2>'+
    '<p style="font-size:17px;line-height:1.4">A <b>Happy Bag</b> piece was added to this order (no charge) — it now shows <b>'+o.pieceCount+' pieces</b>.<br>Put the customer’s <b>Happy Bag</b> back in <b>with this order</b> so it goes home with them.</p>'+
    '<p class="muted">'+esc(o.number)+' · '+esc(((c.first||'')+' '+(c.last||'')).trim())+'</p>'+
    '<div class="row" style="justify-content:center;margin-top:14px"><button class="btn green big" onclick="closeModal()">Got it 👍</button></div></div>'); }
/* @bag @assemble */
function asmHappyBagRemind(o,made){
  try{ if(orderHasHappyBag(o) && !happyBagBackByPrint(o)){
    for(var _hbi=0;_hbi<made.length;_hbi++){ var _hbc=order(made[_hbi].childId);
      if(_hbc && !_hbc.happyBagReminded && (_hbc.lines||[]).some(function(l){ return l&&l.happyBag; })){ _hbc.happyBagReminded=true; _hbc._t=hlcNow(); saveDB(); happyBagReminder(_hbc); break; } } }
  }catch(e){}
}
/* @garment — is this a real heat-seal number—eight digits starting 1 or 2 */
function validHsl(h){ return /^[12][0-9]{7}$/.test(String(h||'').trim()); }
/* @customer — a name for a person to read, business first when there is one */
function custName(c){ if(!c) return ''; var nm=((c.first||'')+' '+(c.last||'')).trim(); if(c.isBusiness&&(c.business||'').trim()) return c.business.trim()+(nm?' ('+nm+')':''); return nm; }
/* @customer — the same name sorted for a list—and the reason a business is no longer printed as a bare comma */
function custListLabel(c){ if(!c) return ''; if(c.isBusiness&&(c.business||'').trim()){ var nm=((c.first||'')+' '+(c.last||'')).trim(); return c.business.trim()+(nm?' — '+nm:''); } return (c.last||'')+', '+(c.first||''); }
/* @garment — find a garment by its heat-seal tag */
function garmentByHsl(hsl){ hsl=(hsl||'').trim(); if(!hsl) return null; return (DB.garments||[]).find(g=>g.hsl===hsl)||null; }
/* @customer @garment — the tag's last-seen order AND owner, with VOID orders as the LAST-RESORT witness */
function hslLastSeen(code){ code=String(code||'').trim(); if(!validHsl(code)) return null;
  var g=garmentByHsl(code); if(g&&g.customerId&&cust(g.customerId)) return {c:cust(g.customerId),o:null,voided:false};
  var best=null, bestVoid=null;
  (DB.orders||[]).forEach(function(o){ if(!(o.lines||[]).some(function(l){ return String(l.hsl||'')===code; })) return;
    if(o.status==='Void'){ if(!bestVoid||(o.createdAt||0)>(bestVoid.createdAt||0)) bestVoid=o; }
    else if(!best||(o.createdAt||0)>(best.createdAt||0)) best=o; });
  var o=best||bestVoid; if(!o) return null; var c=cust(o.customerId); if(!c) return null;
  return {c:c, o:o, voided:!best}; }
/* @assemble @scan @garment — a scanned tag on no current order */
function asmMissedMsg(code){
    var _g=garmentByHsl(code); var _gd=_g?[_g.color,_g.brand,_g.desc].filter(Boolean).join(' ').replace(/\s+/g,' ').trim():'';
    var _tr=hslLastSeen(code);
    var _m='Heat-seal '+code+' isn’t on a current order.';
    if(_gd) _m+=' Last seen: '+_gd+'.';
    if(_tr){ var _how=''; if(_tr.o){ _how=' — last on '+_tr.o.number; if(_tr.voided) _how+=' (that ticket was VOIDED)'; else if(_tr.o.status==='PickedUp') _how+=' (picked up)'; }
      _m+=' It belongs to '+custName(_tr.c)+_how+'. Add it to a detail for them below.'; }
    else _m+=' Looks like it was missed at intake — quick it in when you get a chance.';
    state.asmError={code:code,msg:_m,forgot:true, hsl:code, ownerCid:(_tr?_tr.c.id:''), ownerName:(_tr?custListLabel(_tr.c):'')}; go('assemble'); return;
}
/* @assemble @scan @render — the loud scan-error panel at assembly and its doors */
function asmErrorPanel(){
  var h=''; if(state.asmError){ var _ae=state.asmError; h+='<div class="panel" style="background:#fdeaea;border:3px solid #c0392b;text-align:center;padding:14px;margin-top:8px"><div style="font-size:40px">'+(_ae.forgot?'📥':'⚠️')+'</div><h2 style="color:#c0392b;margin:2px 0">'+(_ae.forgot?'Missed at intake?':'Didn’t scan')+'</h2><p style="font-size:17px;margin:0;font-weight:600">'+esc(_ae.msg)+'</p>'+(_ae.detailOid?'<div class="row" style="justify-content:center;margin-top:10px"><button class="btn" onclick="go(\'detail\',{orderId:\''+_ae.detailOid+'\'})">Open to detail ▶</button></div>':'')+
    (_ae.ownerCid?'<div class="row" style="justify-content:center;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn green" onclick="newDetailOrder(\''+_ae.ownerCid+'\')">👕 Add to a detail — '+esc(_ae.ownerName||'')+' ▶</button><button class="btn" onclick="customerCard(\''+_ae.ownerCid+'\')">👤 Their card</button>'+(_ae.hsl?'<button class="back" onclick="go(\'garment\',{hsl:'+jsArg(_ae.hsl)+'})">🏷️ Garment</button>':'')+'</div>':(_ae.hsl?'<div class="row" style="justify-content:center;margin-top:10px"><button class="back" onclick="go(\'garment\',{hsl:'+jsArg(_ae.hsl)+'})">🏷️ Garment card</button></div>':''))+
    '<p class="muted" style="margin:6px 0 0">Scan the next tag to clear this.</p></div>'; } return h;
}
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @order @report — today, in the shop’s timezone—the one string every date field, promise date and checklist bucket is keyed on */
function todayISO(){ const d=new Date(); return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @input @render — an ISO date to the US order a person reads */
function fmtDate(d){ if(!d) return ''; var s=String(d).slice(0,10).split('-'); return s.length===3?(s[1].replace(/^0+(?=\d)/,'')+'-'+s[2].replace(/^0+(?=\d)/,'')+'-'+s[0].slice(-2)):String(d); }
/* @order — is this order still work in the shop */
function isActive(o){ return o.status!=='PickedUp'&&o.status!=='Void'&&o.status!=='Split'; }
/* @order @render — the coloured badge for an order’s status, and the one place Split is written out as "Split into bags"—a bare status a customer would otherwise read as an error */
function statusPill(s){ const m={Received:'rec',Detailed:'det',Assembled:'asm',Racked:'rack',Ready:'ready',PickedUp:'done',Void:'void',Split:'done'}; return '<span class="pill '+(m[s]||'rec')+'">'+(s==='Split'?'Split into bags':s)+'</span>'; }
/* @render — the Close footer almost every dialog ends with—one definition, so they cannot drift apart by a few pixels the way eight hand-written copies had */
function rowClose(label){ return '<div class="row end"><button class="btn" onclick="closeModal()">'+(label||'Close')+'</button></div>'; }
/* @assemble — how many pieces due today or overdue are still not assembled */
function asmDueRemainingCount(){ const t=todayISO(); return DB.orders.filter(o=>o.promise<=t && ['Received','Detailed','In Process'].includes(o.status) && !o.asmComplete).reduce((n,o)=>n+((pricing.wfQty(o)?pricing.wfPieces(o):o.pieceCount)-(o.asmFound||0)),0); }
/* @assemble — the orders due today or overdue with pieces still to assemble, each tappable */
function asmDueToday(){ const t=todayISO(); const list=DB.orders.filter(o=>o.promise<=t && ['Received','Detailed','In Process'].includes(o.status) && !o.asmComplete).sort((a,b)=>(a.promise||'').localeCompare(b.promise||''));
  let h='<h2>📅 Remaining pieces due today or overdue</h2><p class="muted" style="margin-top:0">Tap a row to open the order.</p>';
  if(!list.length) h+='<p class="muted">Nothing due — all caught up!</p>';
  else { h+='<table><tr><th>Promise</th><th>Invoice</th><th>Customer</th><th>Left</th><th>Status</th></tr>'; list.forEach(o=>{ const c=cust(o.customerId)||{}; h+='<tr style="cursor:pointer'+(o.promise<t?';background:#fde7e7':'')+'" onclick="closeModal();go(\'order\',{orderId:\''+o.id+'\'})"><td>'+esc(o.promise?fmtDate(o.promise):'—')+'</td><td><b>'+o.number+'</b></td><td>'+esc(custListLabel(c))+'</td><td>'+(pricing.wfQty(o)?esc(pricing.wfQty(o,'pc')):'<b>'+(o.pieceCount-(o.asmFound||0))+'</b> of '+o.pieceCount)+'</td><td>'+statusPill(o.status)+'</td></tr>'; }); h+='</table>'; }
  h+=rowClose(); modal(h,'wide');
}
/* @assemble — how many rush orders are still in the shop */
function asmRushTodayCount(){ return DB.orders.filter(o=>o.rush && isActive(o)).length; }
/* @assemble — every rush order still in the shop, soonest promise first, each tappable */
/* @assemble — the rank of a status, so a DROP-OFF is only as far along as its least-advanced bag */
const ASM_RANK={Received:0,Detailed:1,'In Process':2,Assembled:3,Racked:4,Ready:5,PickedUp:6};
/* @assemble — every rush drop-off still in the shop as ONE row */
function asmFamilyRows(all){
  const fam={}; all.forEach(function(o){ const r=o.bagOf||o.number; (fam[r]=fam[r]||[]).push(o); });
  return Object.keys(fam).map(function(r){
    const ms=fam[r], live=ms.filter(function(o){ return o.status!=='Split'; });
    const use=live.length?live:ms, head=use.filter(function(o){ return (o.bagOf||o.number)===o.number; })[0]||use[0];
    let pcs=0, done=0, bay=null, worst=null, promise=null;
    use.forEach(function(o){
      const q=pricing.wfQty(o)?pricing.wfPieces(o):o.pieceCount; pcs+=q;
      const rank=ASM_RANK[o.status]; if(worst==null||(rank!=null&&rank<worst)) worst=(rank==null?worst:rank);
      done+=(rank!=null&&rank>=ASM_RANK.Assembled)?q:(o.asmFound||0);
      if(bay==null&&(o.asmFound||0)>0&&o.bay!=null) bay=o.bay;
      if(o.promise&&(promise==null||o.promise<promise)) promise=o.promise;
    });
    const name=Object.keys(ASM_RANK).filter(function(k){ return ASM_RANK[k]===worst; })[0]||head.status;
    const x=Object.assign({},head,{number:r,promise:promise||head.promise,pieceCount:pcs,status:name});
    x.famNote=(done>0&&done<pcs)?(' <small class="muted">'+done+'/'+pcs+' on'+(bay!=null?' bay '+bay:' a bay')+'</small>'):'';
    return x;
  });
}
/* @assemble @render — every rush drop-off still in the shop, soonest promise first, each tappable */
function asmRushToday(){ const t=todayISO(); const list=asmFamilyRows(DB.orders.filter(o=>o.rush && isActive(o))).sort((a,b)=>(a.promise||'').localeCompare(b.promise||''));
  let h='<h2>⚡ Rush orders in the shop ('+list.length+')</h2><p class="muted" style="margin-top:0">Everything flagged rush that hasn’t been picked up — soonest promise first. Tap a row to open the order.</p>';
  if(!list.length) h+='<p class="muted">No rush orders in the shop right now. 🎉</p>';
  else { h+='<table><tr><th>Promise</th><th>Invoice</th><th>Customer</th><th>Pcs</th><th>Status</th></tr>'; list.forEach(o=>{ const c=cust(o.customerId)||{}; var late=(o.promise||'')<t && o.status!=='Ready' && o.status!=='Racked'; var bg=late?'#fde7e7':((o.promise||'')<=t?'#fff6e5':'#fff'); h+='<tr style="cursor:pointer;background:'+bg+'" onclick="closeModal();routeOrder(\''+o.id+'\')"><td>'+fmtDate(o.promise)+(late?' <span style="color:#c0392b;font-weight:700">late</span>':'')+'</td><td><b>'+o.number+'</b></td><td>'+esc((custListLabel(c)).replace(/^, $/,'—'))+'</td><td>'+(pricing.wfQty(o)?esc(pricing.wfQty(o,'pcs')):'<b>'+o.pieceCount+'</b> pcs')+'</td><td>'+statusPill(o.status)+(o.famNote||'')+'</td></tr>'; }); h+='</table>'; }
  h+=rowClose(); modal(h,'wide');
}
/* @input — strip angle brackets and cap the length of stored text */
function clean(s){ return String(s==null?'':s).replace(/[<>]/g,'').slice(0,200); }
/* @rack — ask why a ready order goes back into production for a fix */
function unrackOrder(oid){ if(!can('unrack')){ denyMsg(); return; } var o=order(oid); if(!o) return;
  if(o.status!=='Ready' && o.status!=='Racked'){ toast('Only a racked order can be un-racked'); return; }
  var c=cust(o.customerId)||{};
  modal('<h2>↩️ Un-rack '+esc(o.number)+'</h2>'+
    '<p class="muted">Send '+esc(((c.first||'')+' '+(c.last||'')).trim()||'this order')+'\'s order back into production for a fix. It leaves the rack and the "ready" status clears until it\'s re-racked (scan to re-rack as usual).</p>'+
    '<label>Reason</label><div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:8px">'+
      ['Spot found','Touch-up','Wrinkled','Damage','Re-clean'].map(function(r){ return '<button class="chip" onclick="unrackDo(\''+oid+'\',\''+r+'\')">'+r+'</button>'; }).join('')+
    '</div><label>Or a note</label><input id="unrknote" placeholder="optional note" onkeydown="if(event.key===\'Enter\')unrackDo(\''+oid+'\',(this.value||\'Un-racked\'))">'+
    '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn" onclick="unrackDo(\''+oid+'\',(val(\'unrknote\')||\'Un-racked\'))">Send back</button></div>');
}
/* @rack @permission — take something back off the rack, which needs the unrack permission */
function unrackDo(oid, reason){ if(!can('unrack')){ denyMsg(); return; } var o=order(oid); if(!o) return;
  o.status='In Process'; o.unracked={ by:empName()||'—', role:curRole()||'', at:Date.now(), reason:clean(reason||'') };
  setRackLoc(o,'',{mode:'clear'}); o.readyAt=null; o.asmAtPlant=false;
  saveDB(); logEvent('Un-rack', o.number+' → production'+(reason?' ('+clean(reason)+')':''));
  toast('↩️ '+o.number+' sent back to production'); closeModal(); go('order',{orderId:oid});
}
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @store — is this the plant */
function isPlantStore(storeId){ var s=storeById(storeId); return STORES.isPlant(storeId,s&&s.name); }
/* @screen @order @store — one order in full—its pieces, its money, its history, and every button that can change it */
function storeLabel(sid){ var s=storeById(Number(sid)); return (s&&s.name)?String(s.name).split('–').pop().trim():('Store '+sid); }
/* @rack — the SHOP's filing scheme from Admin → Settings */
function rackModeShop(){ return S().rackMode||'last2'; }
/* @rack @invariant — is this an actual location */
function rackLocReal(loc){ var s=String(loc||'').trim();
  if(!s) return false;
  if(s==='#') return false;
  if(/^ABC:\s*$/i.test(s)) return false;
  return true; }
/* @rack — propose a rack spot in the chosen scheme, or NOTHING - it must never invent a junk location */
function rackAutoLoc(c,mode){ c=c||{};
  var loc = mode==='abc'   ? 'ABC: '+((c.last||'').toUpperCase())
          : mode==='last2' ? '#'+((c.phone||'').slice(-2))
          : '';
  return rackLocReal(loc) ? loc : ''; }
/* @assemble @rack — shelve a finished order automatically—and refuse to call it Ready, or text anybody, without a real location */
function asmAutoRack(o){ var c=cust(o.customerId)||{};
  if(isPlantStore(o.storeId)){ var mode=rackModeShop();   var loc=rackAutoLoc(c,mode);
    if(!loc){ o.asmNeedsRack=true; o._t=hlcNow(); logEvent('Assembled — needs a rack scan', o.number+' · no automatic spot ('+custName(c)+' has no '+(mode==='abc'?'last name':'phone number')+' on file) — scan it onto the rack'); return false; }
    setRackLoc(o,loc,{mode:'locOnly'}); o.status='Ready'; o.readyAt=Date.now(); if(!readyHold(o) && !asmHoldReadyText(o)) readyTextSend(o,c); logEvent('Auto-rack ('+STORES.plantName+')', o.number+' Ready @ '+(loc||'(set manually)')); return true; }
  o.asmAtPlant=true; o._t=hlcNow(); logEvent('Assembled at plant', o.number+' ('+STORES.name(STORES.routeCounter)+' — rack on return)'); return false; }
/* @order @store @log — move an order to another store, logged */
function orderMoveStoreDo(oid,sid){ var o=order(oid); if(!o){ closeModal(); return; } sid=Number(sid); var from=Number(o.storeId); if(sid===from){ closeModal(); return; }
  o.storeId=sid; o._t=hlcNow();
  logEvent('Order store moved', o.number+' · '+storeLabel(from)+' → '+storeLabel(sid)+' · by '+(empName()||'—'));
  var extra='';
  if(isPlantStore(sid) && o.status==='Assembled' && !o.rackLoc){ delete o.asmAtPlant; if(asmAutoRack(o)) extra=' · racked here + ready-text sent'; }
  else if(!isPlantStore(sid) && (o.status==='Ready'||o.status==='Racked') && o.rackLoc){ extra=' · ⚠ pull '+o.rackLoc+' for the '+storeLabel(sid)+' shipment'; }
  saveDB(); closeModal(); toast('🏪 '+o.number+' → '+storeLabel(sid)+extra+' — reprint the ticket'); go('order',{orderId:oid}); }
/* @assemble — a line no scan can ever reach - the Happy Bag placeholder */
function asmNoScan(l){ return !!(l && l.happyBag); }
/* @assemble — is this piece physically in the bay, ready to bag? Scanned in, OR something nobody can scan */
function asmOnBoard(l){ return !!(l && (l.assembled || asmNoScan(l))); }
/* @assemble — free the bay when an order is finished, keeping asmBayWas so it can still print which bay it came from */
function asmReleaseBay(o){ if(!o||!o.asmBay) return; o.asmBayWas=o.asmBay; o.asmBay=null; o._t=hlcNow(); }
/* @assemble @log — clear every bay after a confirm */
function asmReset(){
  var inBays=(DB.orders||[]).filter(function(o){ return o.asmBay && o.status==='In Process'; });
  var pieces=0; inBays.forEach(function(o){ pieces+=(o.lines||[]).filter(function(l){ return l.assembled&&!l.bag&&!asmNoScan(l); }).length; });
  if(inBays.length && typeof confirm==='function' && !confirm('↺ Reset assembly?\n\nThis clears ALL '+inBays.length+' bay(s) - '+pieces+' scanned piece(s) go back to In Process and must be scanned again.\n(Bags already printed & bagged are NOT affected.)')) return;
  inBays.forEach(function(o){
    (o.lines||[]).forEach(function(l){ if(l.assembled&&!l.bag&&!asmNoScan(l)) l.assembled=false; });
    o.asmFound=(o.lines||[]).filter(function(l){ return asmOnBoard(l); }).length;
    asmReleaseBay(o); o._t=hlcNow(); });
  if(inBays.length){ try{ logEvent('Assembly reset', inBays.length+' bay(s) cleared · '+pieces+' piece(s) back to In Process · by '+(empName()||'—')); }catch(e){} saveDB(); }
  state.asmLast=null; state.asmProcessed=0; state.asmLoc=null; state.asmError=null; state.asmInfo=null;
  toast(inBays.length?('↺ '+inBays.length+' bay(s) cleared — rescan the pieces'):'↺ Assembly view reset');
  go('assemble'); }
/* @assemble — recently completed bays, newest first, each tappable to check a mis-sort */
function asmHistory(){ const list=DB.orders.filter(o=>o.asmComplete).slice().sort((a,b)=>(b.asmAt||b.readyAt||b.createdAt||0)-(a.asmAt||a.readyAt||a.createdAt||0));
  let h='<h2>🕘 Assembly history</h2><p class="help">Recently completed bays — check here if something was mis-sorted. <b>Tap a row to open the order</b> (its pieces + who detailed each).</p>';
  if(!list.length) h+='<p class="muted">Nothing assembled yet.</p>';
  else { h+='<table><tr><th>Order</th><th>Customer</th><th>Bay</th><th>Pcs</th><th>Bags</th><th>When</th><th>Status</th></tr>'; list.slice(0,80).forEach(o=>{ const c=cust(o.customerId); h+='<tr style="cursor:pointer" onclick="closeModal();go(\'order\',{orderId:\''+o.id+'\'})" title="Open the order — pieces + history"><td><b>'+o.number+'</b></td><td>'+(c?esc(c.last+', '+c.first):'')+'</td><td>'+(o.asmBay||'—')+'</td><td>'+o.pieceCount+'</td><td>'+((o.splits||[]).length||1)+'</td><td>'+(o.asmAt?new Date(o.asmAt).toLocaleString([],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'—')+'</td><td>'+statusPill(o.status)+'</td></tr>'; }); h+='</table>'; if(list.length>80) h+='<p class="help">Showing the first 80 of '+list.length+' — the rest exist; use search to reach a specific order.</p>'; }
  h+=rowClose(); modal(h); }
/* @assemble — say the bay number aloud, so the assembler never has to look up from the garment */
function asmSpeak(text){ try{
  var v=S().asmVoice; if(v==='off'||v===false) return;
  if(!window.speechSynthesis) return;
  var ss=window.speechSynthesis;
/* @assemble @bag @rack — assembly: bays, dates, the rack session, and its link to the records (src/asmextras/02-bays.js) */
  function say(){
    try{ ss.resume(); }catch(e){}
    var u=new SpeechSynthesisUtterance(text);
    if(typeof v==='string'&&v&&v!=='off'){ var vs=ss.getVoices()||[]; var pick=vs.filter(function(x){return x.name===v;})[0]; if(pick) u.voice=pick; }
    u.rate=1; u.pitch=1; u.volume=1;
    ss.speak(u);
    try{ ss.resume(); }catch(e){}
  }
  if(ss.speaking||ss.pending){ ss.cancel(); setTimeout(say,110); }
  else say();
}catch(e){} }
/* @assemble @settings — the bay-callout voice picker */
function asmVoiceSelect(){
  var v=S().asmVoice; var muted=(v==='off'||v===false); var cur=(typeof v==='string'&&v!=='off')?v:'';
  var vs=(window.speechSynthesis&&window.speechSynthesis.getVoices)?(window.speechSynthesis.getVoices()||[]):[];
  var o='<option value="off"'+(muted?' selected':'')+'>🔇 Mute</option>';
  o+='<option value=""'+(!muted&&!cur?' selected':'')+'>🔊 Default voice</option>';
  vs.forEach(function(x){ o+='<option value="'+esc(x.name)+'"'+(cur===x.name?' selected':'')+'>'+esc(x.name)+(x.lang?' ('+esc(x.lang)+')':'')+'</option>'; });
  if(!vs.length) o+='<option value="" disabled>(loading system voices…)</option>';
  return '<select title="Bay-callout voice" onchange="asmSetVoice(this.value)" style="max-width:230px;background:#11314f;color:#fff;border:1px solid #2c4a6b;border-radius:6px;padding:8px;font-size:13px">'+o+'</select>';
}
/* @assemble @settings — keep the chosen bay-callout voice and say a sample */
function asmSetVoice(val){ S().asmVoice=val; S()._t=hlcNow(); saveDB(); if(val!=='off') asmSpeak('Bay seven'); toast(val==='off'?'🔇 Bay callouts muted':'🔊 Voice set'); go('assemble'); }
/* @store — set this station's store, or all stores, remembered on the tablet and on its synced record */
function setStore(id){ if(id==='all'){ state.allStores=true; try{localStorage.setItem('dcpos_allstores','1');}catch(e){} } else { state.store=Number(id); state.allStores=false; try{localStorage.setItem('dcpos_store',String(state.store)); localStorage.setItem('dcpos_allstores','0');}catch(e){} }
  try{ stationRemember(); saveDB(); }catch(e){}
  render(); }
/* @store — the owner's rule, by station name, so a new station is right before anyone configures it */
var STATION_DEFAULTS=STORES.stationRules;
/* @store — the store a station's NAME says it serves */
function stationDefaultScope(nm){
  nm=String(nm||'');
  for(var i=0;i<STATION_DEFAULTS.length;i++){ if(STATION_DEFAULTS[i].re.test(nm)) return STATION_DEFAULTS[i].scope; }
  return null;
}
/* @store — a station that was never told which store it is */
function stationAdopt(){
  try{
    var picked=null; try{ picked=localStorage.getItem('dcpos_store'); }catch(e){}
    var allSet=null; try{ allSet=localStorage.getItem('dcpos_allstores'); }catch(e){}
    if(picked || allSet==='1') return '';
    var d=stationRecord();
    var sc=(d && d.scope!=null) ? d.scope : stationDefaultScope((d&&d.name)||wsName());
    if(sc==null) sc=(function(){ var p=(S().stores||[]).filter(function(x){return isPlantStore(x.id);})[0]; return p?p.id:1; })();
    if(sc==='all'){ state.allStores=true; try{ localStorage.setItem('dcpos_allstores','1'); }catch(e){} }
    else { state.store=Number(sc); state.allStores=false;
      try{ localStorage.setItem('dcpos_store',String(state.store)); localStorage.setItem('dcpos_allstores','0'); }catch(e){} }
    return (sc==='all')?'all stores':(((storeById(Number(sc))||{}).name)||('store '+sc));
  }catch(e){ return ''; }
}
/* @assemble @error @render — the big red NO BAY panel shown in place of the bay number when a scan went wrong */
function asmNoBayHero(){
  var h=''; if(state.asmError){ state.asmLoc=null;
    h+='<div class="panel" style="background:#c0392b;border-color:#c0392b;color:#fff;text-align:center;padding:20px;margin-top:8px"><div style="font-size:46px">🛑</div><div style="font-size:28px;font-weight:800;letter-spacing:1px">NO BAY — set this piece aside</div><div style="font-size:16px;opacity:.92;margin-top:4px">It does not go in a bay until the flag above is handled. The next good scan brings the bay number back.</div></div>';
  } return h;
}
/* @order @report — a date as YYYY-MM-DD in the SHOP's timezone */
function isoLocal(d){ return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @route — the next N Wednesdays—which is what a route day IS here */
function routeWeds(n){ var out=[],d=new Date(); d.setDate(d.getDate()+((3-d.getDay()+7)%7)); for(var i=0;i<(n||5);i++){ var x=new Date(d.getTime()); x.setDate(d.getDate()+i*7); out.push(isoLocal(x)); } return out; }
/* @assemble @bag */
function asmBagBayDate(oid,rest){
  var o=order(oid); if(!o) return;
  if(orderIsRoute(o)){
    var t=todayISO(), from=(o.promise&&o.promise>t)?o.promise:t, w0=new Date(from+'T12:00:00'), weds=[];
    do{ w0.setDate(w0.getDate()+1); }while(w0.getDay()!==3);
    for(var wi=0;wi<8;wi++){ var wx=new Date(w0.getTime()); wx.setDate(w0.getDate()+wi*7); weds.push(isoLocal(wx)); }
    modal('<h2>📅 New promise for the remaining '+rest+'</h2>'+
      '<p class="muted">'+esc(o.number)+' is promised '+esc(fmtDate(o.promise))+' today. The '+rest+' piece'+(rest===1?'':'s')+' still in production will move to the Wednesday you pick — route orders go out on the Wednesday run. The bag you are making now is unaffected.</p>'+
      '<label>🚚 Route Wednesday</label><select id="asmnd">'+weds.map(function(x,i){ return '<option value="'+x+'"'+(i===0?' selected':'')+'>'+(i===0?'next route Wed · ':'Wed · ')+esc(fmtDate(x))+'</option>'; }).join('')+'</select>'+
      '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="asmBagBayGo(\''+oid+'\')">🛍 Bag the bay &amp; re-promise ▶</button></div>');
    window.__asmBagOid=oid;
    var we=document.getElementById('asmnd'); if(we){ we.value=weds[0]; we.focus(); }
    return true;
  }
  var d7=isoLocal(new Date(Date.now()+7*86400000)), d14=isoLocal(new Date(Date.now()+14*86400000));
  var wed=(typeof routeWeds==='function')?(routeWeds(2)[1]||d7):d7;
  modal('<h2>📅 New promise for the remaining '+rest+'</h2>'+
    '<p class="muted">'+esc(o.number)+' is promised '+esc(fmtDate(o.promise))+' today. The '+rest+' piece'+(rest===1?'':'s')+' still in production will move to the date you pick — the bag you are making now is unaffected.</p>'+
    '<div class="row" style="gap:6px;flex-wrap:wrap;margin:8px 0">'+
      '<button class="back" onclick="asmBagBaySet(\''+d7+'\')">+1 week · '+esc(fmtDate(d7))+'</button>'+
      '<button class="back" onclick="asmBagBaySet(\''+d14+'\')">+2 weeks · '+esc(fmtDate(d14))+'</button>'+
      '<button class="back" onclick="asmBagBaySet(\''+wed+'\')">next route Wed · '+esc(fmtDate(wed))+'</button>'+
    '</div>'+
    '<label>Or pick a date</label><input id="asmnd" type="date" value="'+esc(d7)+'" onkeydown="if(event.key===\'Enter\')asmBagBayGo(\''+oid+'\')">'+
    '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="asmBagBayGo(\''+oid+'\')">🛍 Bag the bay &amp; re-promise ▶</button></div>');
  window.__asmBagOid=oid;
  var e=document.getElementById('asmnd'); if(e) e.focus();
}
/* @assemble @bag — one of the quick dates tapped */
function asmBagBaySet(d){ var e=document.getElementById('asmnd'); if(e) e.value=d; asmBagBayGo(window.__asmBagOid); }
/* @assemble @bag — bag the bay and re-promise the rest on the date in the box */
function asmBagBayGo(oid){
  oid=oid||window.__asmBagOid; var nd=(val('asmnd')||'').trim();
  if(!nd){ toast('Pick a date for the remaining pieces'); return; }
  window.__asmBagOid=null; closeModal(); asmRepromise(oid,nd);
}
/* @rack @employee — the orders racked in THIS session, keyed by number */
function rackSess(){ var e=empName()||''; if(!window.__rackSess || window.__rackSess.emp!==e){ window.__rackSess={emp:e, at:Date.now(), ids:{}}; } return window.__rackSess; }
/* @rack — one rack into this session */
function rackSessAdd(num, cid, loc){ if(!num) return; var s=rackSess(); s.ids[num]={num:num, name:custListLabel(cust(cid))||'', loc:loc||'', at:Date.now()}; }
/* @rack */
function rackSessReset(){ window.__rackSess={emp:empName()||'', at:Date.now(), ids:{}}; try{ toast('↺ Rack count reset'); }catch(e){} go('rack'); }
  return { orderIsRoute: orderIsRoute, orderHasHappyBag: orderHasHappyBag, happyBagBackByPrint: happyBagBackByPrint, happyBagReminder: happyBagReminder, asmHappyBagRemind: asmHappyBagRemind, validHsl: validHsl, custName: custName, custListLabel: custListLabel, garmentByHsl: garmentByHsl, hslLastSeen: hslLastSeen, asmMissedMsg: asmMissedMsg, asmErrorPanel: asmErrorPanel, asmNoBayHero: asmNoBayHero, todayISO: todayISO, fmtDate: fmtDate, statusPill: statusPill, asmDueRemainingCount: asmDueRemainingCount, asmDueToday: asmDueToday, asmRushTodayCount: asmRushTodayCount, asmRushToday: asmRushToday, clean: clean, unrackOrder: unrackOrder, unrackDo: unrackDo, isPlantStore: isPlantStore, storeLabel: storeLabel, rackAutoLoc: rackAutoLoc, asmAutoRack: asmAutoRack, orderMoveStoreDo: orderMoveStoreDo, asmReset: asmReset, asmHistory: asmHistory, asmSpeak: asmSpeak, asmVoiceSelect: asmVoiceSelect, asmSetVoice: asmSetVoice, setStore: setStore, STATION_DEFAULTS: STATION_DEFAULTS, stationDefaultScope: stationDefaultScope, stationAdopt: stationAdopt, routeWeds: routeWeds, asmBagBayDate: asmBagBayDate, asmBagBaySet: asmBagBaySet, asmBagBayGo: asmBagBayGo, rackSess: rackSess, rackSessAdd: rackSessAdd, rackSessReset: rackSessReset };
}
const STORES = require('./stores');
const printM = require('./print'), pricing = require('./pricing');
const V1_STATUS = { received: 'Received', detailed: 'Detailed', inprocess: 'In Process', assembled: 'Assembled', ready: 'Ready', pickedup: 'PickedUp', split: 'Split' };
/* @assemble @port */
function v1Status(o) { return o.voided ? 'Void' : (V1_STATUS[o.status] || o.status); }
/* @assemble @port */
function v1AsmOrder(o) {
  const x = printM.v1Order(o);
  x.status = v1Status(o); x.kind = o.kind || ''; x.rush = !!o.rush; x.createdAt = o.receivedAt || 0;
  x.rackLoc = o.where || ''; x.readyAt = o.readyAt || null; x.bay = (o.bay == null ? null : o.bay);
  if (!o.promise) delete x.promise;
  x.asmComplete = !!o.assembledAt; x.asmFound = (o.lines || []).filter(function (l) { return l.happyBag || (o.scanned || []).indexOf(l.lineId) >= 0; }).length;
  if (o.happyBag === true) x.happyBag = true; if (o.happyBagReminded) x.happyBagReminded = true;
  (o.lines || []).forEach(function (l, i) { const y = x.lines[i]; if (!y) return; y.id = l.lineId || null; y.assembled = !!l.lineId && (o.scanned || []).indexOf(l.lineId) >= 0; y.bag = null; });
  return x;
}
/* @customer @port */
function v1AsmCust(c) { if (!c) return null; const x = printM.v1Cust(c); x.business = c.business || ''; x.isBusiness = !!c.isBusiness; return x; }
/* @garment @port */
function v1Garment(g) { return { hsl: g.hsl, customerId: g.custId || '', color: g.color || '', brand: g.brand || '', desc: g.desc || '', pattern: g.pattern || '' }; }
/* @assemble @port */
function kitFor(orders, customers, ctx) {
  const c0 = ctx || {}, byC = Object.create(null); let byO = null, os = null, gs = null;
  (customers || []).forEach(function (c) { byC[c.id] = c; });
  const all = function () { if (!os) { byO = Object.create(null); os = (orders || []).map(function (o) { const x = v1AsmOrder(o); byO[x.id] = x; return x; }); } return os; };
  const one = function (id) { all(); return byO[id] || null; };
  const DB = {};
  Object.defineProperty(DB, 'orders', { get: all });
  Object.defineProperty(DB, 'garments', { get: function () { if (!gs) gs = c0.garments && c0.garments.byHsl ? Array.from(c0.garments.byHsl.values()).map(v1Garment) : []; return gs; } });
  const saved = { n: 0 }, state = {};
  const book = c0.book || {}, sets = { stores: Object.keys(book.stores || {}).map(function (id) { return { id: Number(id), name: book.stores[id].name || '' }; }), rackMode: book.rackMode || null };
  if (book.asmVoice != null) sets.asmVoice = book.asmVoice;
  const S = function () { return sets; };
  /* @order @store @tax @money — Move store's sales tax */
  const moveRetax = function (oid, sid) {
    const v2o = (orders || []).filter(function (q) { return q.id === oid; })[0], st = book.stores && book.stores[String(sid)], rate = st && typeof st.taxRate === 'number' ? st.taxRate : null;
    if (!v2o || v2o.voided || v2o.status === 'split' || v2o.status === 'pickedup' || !(v2o.lines || []).length || rate == null || rate === v2o.taxRate) return null;
    if ((v2o.adjustments || []).some(function (a) { return /^No charge \(comp\)/.test(String(a.name || '')); })) return null;
    const mo = (c0.money && c0.money.orders && c0.money.orders[oid]) || {};
    if (['paid', 'deposit', 'credit', 'drawn', 'forgiven'].some(function (f) { return (Number(mo[f]) || 0) > 0; })) return { rate: rate, held: 'paid', wasRate: v2o.taxRate };
    if (v2o.status === 'detailed' || v2o.status === 'inprocess' || v2o.bay || (v2o.scanned || []).length || (v2o.childOrders || []).length) return { rate: rate, held: 'assembly', wasRate: v2o.taxRate };
    const pl = Object.assign({ orderId: oid }, pricing.buildDetailed(pricing.draftFromOrder(v2o), rate).payload); if (v2o.status === 'received') pl.atIntake = true;
    return { rate: rate, was: v2o.taxCents || 0, now: pl.taxCents, fact: { type: 'order.detailed', key: oid, payload: pl } };
  };
  const k = kit({ DB: DB, cust: function (id) { return byC[id] ? v1AsmCust(byC[id]) : null; }, order: one,
    modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, saveDB: function () { saved.n++; }, state: state, S: S,
    window: c0.window, SpeechSynthesisUtterance: c0.SpeechSynthesisUtterance, setTimeout: c0.setTimeout });
  return {
    k: k, v1Order: one,
    bagBay: function () { return kit({ order: one, cust: function (id) { return byC[id] ? v1AsmCust(byC[id]) : null; }, modal: c0.modal,     closeModal: c0.closeModal, toast: c0.toast, window: c0.window, document: c0.document, asmRepromise: c0.asmRepromise,
      val: function (id) { const e = c0.document && c0.document.getElementById ? c0.document.getElementById(id) : null; return e ? String(e.value == null ? '' : e.value) : ''; } }); },
    rackSession: function (holder) { return kit({ window: holder || {}, empName: c0.empName, cust: function (id) { return byC[id] ? v1AsmCust(byC[id]) : null; }, toast: c0.toast, go: c0.go }); },
    setScope: function (id, cur, put) { const st = { store: Number(cur) || 1, allStores: false }; kit({ state: st, localStorage: { setItem: function (key, v) { if (put) put(key, v); } } }).setStore(id === 'all' ? 'all' : String(id)); return st; },
    speak: function (text) { k.asmSpeak(String(text == null ? '' : text)); },
    voiceSelect: function () { return k.asmVoiceSelect(); },
    setVoice: function (val) { const copy = Object.assign({}, sets); let said = '';
      kit({ S: function () { return copy; }, window: c0.window, SpeechSynthesisUtterance: c0.SpeechSynthesisUtterance, setTimeout: c0.setTimeout, toast: function (m) { said = m; } }).asmSetVoice(String(val == null ? '' : val).slice(0, 120));
      return { fact: { asmVoice: copy.asmVoice }, said: said }; },
    missed: function (code) { state.asmError = null; k.asmMissedMsg(String(code || '').trim()); return state.asmError; },
    errorHtml: function (err) { state.asmError = err || null; return k.asmErrorPanel() + k.asmNoBayHero(); },
    happyBagRemind: function (parent, made) {
      const p = v1AsmOrder(parent), bags = (made || []).filter(function (b) { return b && b.kind !== 'remainder'; }).map(function (b) { return { childId: b.orderId, number: b.number, count: (b.lines || []).length }; });
      const was = Object.create(null); bags.forEach(function (b) { const x = one(b.childId); if (x) was[b.childId] = !!x.happyBagReminded; });
      k.asmHappyBagRemind(p, bags);
      return bags.filter(function (b) { const x = one(b.childId); return x && x.happyBagReminded && !was[b.childId]; }).map(function (b) { return { type: 'order.happyBagReminded', key: b.childId, payload: { orderId: b.childId } }; });
    },
    unrackAsk: function (oid) { kit({ DB: DB, cust: function (id) { return byC[id] ? v1AsmCust(byC[id]) : null; }, order: one, modal: c0.modal, toast: c0.toast, denyMsg: c0.denyMsg, can: c0.can || function () { return true; } }).unrackOrder(oid); },
    unrackReason: function (oid, reason) {
      const o = one(oid); if (!o) return null; let drew = false, said = '';
      kit({ DB: DB, cust: function () { return null; }, order: one, modal: function () { drew = true; }, can: function () { return true; } }).unrackOrder(oid);
      if (!drew) return null;
      const x = JSON.parse(JSON.stringify(o));
      kit({ DB: { orders: [x] }, order: function (id) { return id === x.id ? x : null; }, can: function () { return true; }, toast: function (m) { said = m; } }).unrackDo(oid, reason);
      return x.status === 'In Process' && x.unracked ? { fact: { orderId: oid, reason: x.unracked.reason }, said: said } : null;
    },
    moveStore: function (oid, sid) {
      const o = one(oid); if (!o) return null; const x = JSON.parse(JSON.stringify(o)); let said = '', text = false;
      kit({ DB: { orders: [x] }, order: function (id) { return id === x.id ? x : null; }, cust: function (id) { return byC[id] ? v1AsmCust(byC[id]) : null; }, S: S,
        toast: function (m) { said = m; }, readyTextSend: function () { text = true; } }).orderMoveStoreDo(oid, sid);
      if (Number(x.storeId) === Number(o.storeId)) return null;
      const facts = [{ type: 'order.set', key: oid, payload: { orderId: oid, set: { store: String(x.storeId) } } }];
      if (x.status === 'Ready' && o.status !== 'Ready' && x.rackLoc) facts.push({ type: 'order.ready', key: oid, payload: { orderId: oid, where: String(x.rackLoc).slice(0, 40) } });
      return { facts: facts, text: text && facts.length > 1, said: said, retax: moveRetax(oid, x.storeId) };
    },
    reset: function (ask) {
      const xs = all().map(function (o) { return JSON.parse(JSON.stringify(o)); }), was = Object.create(null); let said = '', logged = '', asked = false, no = false;
      xs.forEach(function (x) { was[x.id] = { bay: x.asmBay, on: (x.lines || []).map(function (l) { return !!l.assembled; }) }; });
      kit({ DB: { orders: xs }, confirm: function (m) { asked = true; const yes = !!(ask && ask(m)); no = !yes; return yes; }, toast: function (m) { said = m; }, logEvent: function (t, d) { logged = t + ': ' + d; }, empName: c0.empName, state: {} }).asmReset();
      if (asked && no) return null;
      const facts = [];
      xs.forEach(function (x) { (x.lines || []).forEach(function (l, i) { if (was[x.id].on[i] && !l.assembled && l.id) facts.push({ type: 'order.unscanned', key: x.id, payload: { orderId: x.id, lineId: l.id } }); }); });
      xs.forEach(function (x) { if (was[x.id].bay && !x.asmBay) facts.push({ type: 'order.bay', key: x.id, payload: { orderId: x.id, bay: 0 } }); });
      return { facts: facts, said: said, logged: logged };
    }
  };
}
/* @store @station */
function adoptScope(o) {
  const x = o || {}, st = { store: 1, allStores: false }, pk = x.picked || null;
  const said = kit({ state: st, S: function () { return { stores: x.stores || [] }; }, stationRecord: function () { return x.record || null; }, wsName: function () { return String(x.name || '').replace(/[-_]+/g, ' '); },
    localStorage: { getItem: function (k) { if (!pk) return null; return k === 'dcpos_store' ? (pk.store == null ? null : String(pk.store)) : (pk.all ? '1' : '0'); }, setItem: function () {} } }).stationAdopt();
  return { said: said, store: st.store, allStores: st.allStores };
}
module.exports = { kit: kit, kitFor: kitFor, v1AsmOrder: v1AsmOrder, v1AsmCust: v1AsmCust, v1Garment: v1Garment, v1Status: v1Status, adoptScope: adoptScope };
