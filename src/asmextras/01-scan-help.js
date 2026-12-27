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
