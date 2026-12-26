'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @inventory @port */
function kit(env) {
  var DB = env.DB, S = env.S, state = env.state || { params: {} }, window = env.window || { __disc: {} }, can = env.can || function () { return false; }, go = env.go || function () {}, toast = env.toast || function () {}, saveDB = env.saveDB || function () {}, logEvent = env.logEvent || function () {}, uid = env.uid || function () { return 'inv-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }, empName = env.empName || function () { return ''; }, backBar = env.backBar || function (t) { return '<h2>' + t + '</h2>'; }, localStorage = env.localStorage || { getItem: function () { return null; } }, printText = env.printText || function () {};
/* @input @keyboard — the attributes that keep a browser */
function noHist(){ return 'autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore data-form-type="other" name="nh'+Math.random().toString(36).slice(2,9)+'"'; }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @store — is this the plant */
function isPlantStore(storeId){ var s=storeById(storeId); return STORES.isPlant(storeId,s&&s.name); }
/* @store — the default store for anything created on THIS device */
function homeStore(){ try{ var h=localStorage.getItem('dcpos_homestore'); if(h) return Number(h); }catch(e){}
  if(!state.allStores) return state.store;
  var plant=(S().stores||[]).filter(function(s){return isPlantStore(s.id);})[0]; return plant?plant.id:((S().stores[0]||{id:state.store}).id); }
/* @store */
function storeFamily(sid){ var s=storeById(Number(sid)); if(s && STORES.isRoute(s.id,s.name)) return (s.parentStore!=null?Number(s.parentStore):STORES.routeCounter); return Number(sid); }
/* @order — look an order up by id, resolving the in-memory draft too so an unsaved ticket is still editable */
function order(id){ var d=window.__draftOrder; if(d && d.id==id) return d; return DB.orders.find(o=>o.id==id); }
/* @customer — look a customer up by id—the single resolver every screen shares */
function cust(id){
  var c=DB.customers.find(x=>x.id==id);
  if(c && c.mergedInto && c.mergedInto!==id){ var k=DB.customers.find(x=>x.id==c.mergedInto); if(k) return k; }
  return c;
}
/* @customer — a name for a person to read, business first when there is one */
function custName(c){ if(!c) return ''; var nm=((c.first||'')+' '+(c.last||'')).trim(); if(c.isBusiness&&(c.business||'').trim()) return c.business.trim()+(nm?' ('+nm+')':''); return nm; }
/* @customer — the same name sorted for a list—and the reason a business is no longer printed as a bare comma */
function custListLabel(c){ if(!c) return ''; if(c.isBusiness&&(c.business||'').trim()){ var nm=((c.first||'')+' '+(c.last||'')).trim(); return c.business.trim()+(nm?' — '+nm:''); } return (c.last||'')+', '+(c.first||''); }
/* @print — centre text in a fixed-width receipt column, truncating rather than wrapping */
function centerLine(s,w){ s=String(s==null?'':s); if(s.length>=w) return s.slice(0,w); return rep(' ',Math.floor((w-s.length)/2))+s; }
/* @print @input — repeat a character to pad a receipt column */
function rep(ch,w){ w=Math.max(0,Math.floor(w)); var s=''; for(var i=0;i<w;i++) s+=ch; return s; }
/* @render — is this collapsible section open */
function discOpen(id){ return !!window.__disc[id]; }
/* @render — the little arrow, from the same state the section itself reads—so they cannot disagree */
function discCaret(id){ return discOpen(id)?'▾':'▸'; }
/* @scan @order — resolve a scanned code to something real—an order number, a bag tag or a garment tag */
function findByScan(code){ code=altOrderCode((code||'').trim()); if(!code) return null;     var flat=code.replace(/-/g,'');
  var _act=function(o){ return o.status!=='PickedUp' && o.status!=='Void' && o.status!=='Split'; };
  var hslHit=null;
  for(var i=0;i<DB.orders.length;i++){ var o=DB.orders[i]; for(var j=0;j<o.lines.length;j++){ var l=o.lines[j]; if(l.hsl && (l.hsl===code || l.hsl.replace(/-/g,'')===flat)){ if(_act(o)) return {order:o,line:l}; if(!hslHit) hslHit={order:o,line:l}; } } }
  if(hslHit) return hslHit;
  var ord=DB.orders.filter(function(x){ return x.number===code||x.number.replace(/-/g,'')===flat; }); if(ord.length) return {order:(ord.filter(_act)[0]||ord[0]),line:null};
  var spHit=null;
  for(var k2=0;k2<DB.orders.length;k2++){ var o3=DB.orders[k2]; var s3=(o3.splits||[]).find(function(s){ return s.number===code||(s.number||'').replace(/-/g,'')===flat; });
    if(s3){ if(_act(o3)) return {order:o3,line:null,split:s3}; if(!spHit) spHit={order:o3,line:null,split:s3}; } }
  if(spHit) return spHit;
  var base=code.replace(/-\d+$/,''); if(base && base!==code){ var bflat=base.replace(/-/g,''); var ob=DB.orders.filter(function(x){ return x.number===base||x.number.replace(/-/g,'')===bflat; });
    if(ob.length){ var _o4=(ob.filter(_act)[0]||ob[0]); return {order:_o4,line:null,split:((_o4.splits||[]).find(function(s){ return s.number===code||(s.number||'').replace(/-/g,'')===flat; })||null)}; } }
  return null; }
var IN_STORE=['Ready','Racked'];
/* @inventory — which store this count belongs to */
function invStoreName(id){ var s=storeById(id); return s?s.name.split('–')[0].trim():('Store '+id); }
/* @inventory @store — WHICH physical store's rack this count is for */
function invStoreId(){ var s=(state.inv&&state.inv.storeId); return s!=null?Number(s):storeFamily(homeStore()); }
/* @inventory @store — the stores you can inventory */
function invStores(){ return (S().stores||[]).filter(function(s){ return !STORES.isRoute(s.id,s.name); }).map(function(s){ return {id:Number(s.id), name:s.name}; }); }
/* @inventory — what SHOULD be on THIS store's pickup rack, ONE ROW PER BAG */
function invExpected(){
  var sid=invStoreId(), out=[];
  (DB.orders||[]).forEach(function(o){ if(IN_STORE.indexOf(o.status)<0) return; if(Number(o.storeId)!==sid) return;
    var c=cust(o.customerId)||{}; var num=o.number||'';
    out.push({ orderId:o.id, number:num, last2:(num.slice(-2)||'—'), cust:custListLabel(c),
      lastName:((c.last||c.business||'').trim()||'—'), loc:(o.rackLoc||''), status:o.status, bagOf:(o.bagOf||''), pieces:(o.lines||[]).length }); });
  return out;
}
/* @inventory — how the rack list is grouped */
function invGroup(){ return state.invGroup||'loc'; }
/* @inventory — choose how the rack list is grouped */
function invSetGroup(g){ state.invGroup=g; go('inventory'); }
/* @inventory — the group a row falls in for the current grouping */
function invGroupOf(x){ var g=invGroup();
  if(g==='last2'){ var d=x.last2||'—'; return {sort:d, id:'l2_'+d, label:'Ends in '+d}; }
  if(g==='name'){ var L=((x.lastName||'').charAt(0)||'—').toUpperCase(); return {sort:L, id:'nm_'+L, label:L}; }
  var loc=x.loc||''; return {sort:(loc||'~~~~'), id:'lc_'+(loc||'none'), label:(loc||'No location yet')}; }
/* @inventory @store — pick which store's rack to count */
function invSetStore(id){ state.inv=state.inv||{}; state.inv.storeId=Number(id); go('inventory'); }
/* @inventory — begin a new rack count for this store */
function invStart(){ state.inv={active:true,done:false,storeId:invStoreId(),found:{},unexpected:[],last:null,started:Date.now()}; go('inventory'); }
/* @inventory — throw away the count in progress */
function invReset(){ state.inv=null; go('inventory'); }
/* @inventory — check a bagged order off the rack list by HAND */
function invToggle(orderId){ if(!state.inv||!state.inv.active) return;
  if(state.inv.found[orderId]){ delete state.inv.found[orderId]; }
  else { var o=order(orderId); state.inv.found[orderId]=1; state.inv.last={ok:true, number:(o&&o.number)||'', cust:o?custListLabel(cust(o.customerId)||{}):''}; }
  go('inventory'); }
/* @inventory — a scan checks off a BAGGED ORDER */
function invScan(code){ code=(code||'').trim(); if(!code) return;
  var f=findByScan(code), sid=invStoreId();
  if(f && f.order && IN_STORE.indexOf(f.order.status)>=0 && Number(f.order.storeId)===sid){
    var o=f.order; if(state.inv.found[o.id]){ toast('Already counted '+o.number); }
    else { state.inv.found[o.id]=1; state.inv.last={ok:true, number:o.number, cust:custListLabel(cust(o.customerId)||{})}; } }
  else { var reason=(!f||!f.order)?'not in the system':(f.order.status==='PickedUp'?'already picked up':(f.order.status==='Void'?'void order':(Number(f.order.storeId)!==sid?'a different store':'not on the pickup rack')));
    if(!state.inv.unexpected.some(function(u){ return u.code===code; })) state.inv.unexpected.push({code:code, reason:reason, number:(f&&f.order)?f.order.number:''});
    state.inv.last={ok:false, code:code, reason:reason}; }
  go('inventory');
}
/* @inventory @log — finish the count */
function invFinish(){
  var exp=invExpected(); var missing=exp.filter(function(x){ return !state.inv.found[x.orderId]; }); var foundCount=exp.length-missing.length;
  logEvent('Inventory count',invStoreName(invStoreId())+' · '+foundCount+'/'+exp.length+' orders present · '+missing.length+' MISSING'+(state.inv.unexpected.length?' · '+state.inv.unexpected.length+' unexpected':''));
  DB.inventoryLog=DB.inventoryLog||[]; DB.inventoryLog.unshift({id:uid(),ts:Date.now(),by:empName()||'—',storeId:invStoreId(),expected:exp.length,found:foundCount,missing:missing,unexpected:state.inv.unexpected.slice()}); DB.inventoryLog=DB.inventoryLog.slice(0,50);
  saveDB(); state.inv.done=true; state.inv.result={missing:missing,found:foundCount,total:exp.length}; go('inventory');
}
/* @inventory — the printable/savable "what is missing" list, one line per BAG not accounted for */
function invMissingText(missing){ var W=40; var r=centerLine('INVENTORY — MISSING',W)+'\n'+centerLine(invStoreName(invStoreId()),W)+'\n'+rep('=',W)+'\n';
  if(!missing.length){ r+=centerLine('None missing — all accounted for!',W)+'\n'; return r; }
  missing.forEach(function(m){ r+=m.number+(m.bagOf?'  (part of '+m.bagOf+')':'')+'\n  '+String(m.cust||'').slice(0,34)+'\n  '+(m.loc?'@'+m.loc:'(no location)')+'  ['+m.pieces+' pc · '+m.status+']\n'; });
  r+=rep('=',W)+'\n'+missing.length+' MISSING\n'; return r;
}
/* @inventory @rack @render — the rack count's list, grouped by last digits, letter or location */
function invListHtml(active){
  var exp=invExpected();
  var groups={}; exp.forEach(function(x){ var g=invGroupOf(x); (groups[g.id]=groups[g.id]||{label:g.label, sort:g.sort, rows:[]}).rows.push(x); });
  var ids=Object.keys(groups).sort(function(a,b){ return String(groups[a].sort).localeCompare(String(groups[b].sort),undefined,{numeric:true}); });
  var GL=[['last2','Last 2 digits'],['name','Last name'],['loc','Location']];
  var doneN=active?Object.keys(state.inv.found).length:0;
  var h='<div class="panel"><div class="row between" style="align-items:baseline"><label style="margin:0">Group by</label><span class="muted" style="font-size:12px">'+(active?(doneN+' of '+exp.length+' checked off'):(exp.length+' bag'+(exp.length===1?'':'s')+' on the rack'))+'</span></div>'+
    '<div class="row" style="margin-top:4px;flex-wrap:wrap">'+GL.map(function(g){ return '<button class="chip '+(invGroup()===g[0]?'on':'')+'" onclick="invSetGroup(\''+g[0]+'\')">'+g[1]+'</button>'; }).join('')+'</div></div>';
  if(!exp.length){ return h+'<div class="panel"><p class="muted">Nothing ready on '+esc(invStoreName(invStoreId()))+'\'s rack right now.</p></div>'; }
  h+='<div class="panel">';
  ids.forEach(function(id){ var G=groups[id]; var did='inv:'+invGroup()+':'+id;
    var gDone=active?G.rows.filter(function(x){ return state.inv.found[x.orderId]; }).length:0;
    var open=active||discOpen(did);
    if(active){ h+='<div style="font-weight:700;padding:7px 2px;border-bottom:1px solid var(--line)">'+esc(G.label)+' <span class="muted" style="font-weight:400;font-size:13px">('+gDone+'/'+G.rows.length+')</span></div>'; }
    else { h+='<div style="cursor:pointer;user-select:none;font-weight:700;padding:7px 2px;border-bottom:1px solid var(--line)" onclick="discToggle('+jsArg(did)+')">'+discCaret(did)+' '+esc(G.label)+' <span class="muted" style="font-weight:400;font-size:13px">('+G.rows.length+')</span></div>'; }
    if(open){ G.rows.sort(function(a,b){ return String(a.number).localeCompare(String(b.number),undefined,{numeric:true}); });
      G.rows.forEach(function(x){ var got=active&&state.inv.found[x.orderId];
        var tap=active?('invToggle(\''+x.orderId+'\')'):('routeOrder(\''+x.orderId+'\')');
        h+='<div class="list-item" onclick="'+tap+'" style="cursor:pointer'+(got?';opacity:.45':'')+'"><div style="flex:1">'+
          (active?'<span style="font-size:20px;vertical-align:middle">'+(got?'☑':'⬜')+'</span> ':'')+
          '<b'+(got?' style="text-decoration:line-through"':'')+'>'+esc(x.number)+'</b> <span class="muted">· '+esc(x.cust)+'</span>'+
          '<br>'+
          '<span class="muted" style="font-size:12px">'+(x.loc?'📍 '+esc(x.loc):'no location yet')+' · '+x.pieces+' pc'+(x.pieces===1?'':'s')+(x.bagOf?' · part of '+esc(x.bagOf):'')+' · '+esc(x.status)+'</span>'+
          '</div></div>'; });
    }
  });
  h+='</div>'; return h;
}
/* @screen @inventory — the physical count at the BAG level */
function renderInventory(){
  if(!can('reports')) return backBar('📋 Inventory')+'<div class="panel"><p>🔒 Inventory is for <b>managers and owners</b>.</p></div>';
  var inv=state.inv;
  var h='<div class="row between"><button class="back" onclick="go(\'admin\',{tab:\'inventory\'})">← Admin</button><h2 style="margin:0">📋 Inventory</h2><span style="width:80px"></span></div>';
  if(inv&&inv.done){ var m=inv.result.missing;
    h+='<div class="panel" style="text-align:center;background:'+(m.length?'#fdeaea':'#e7f6ec')+';border-color:'+(m.length?'#f3c4c1':'#bfe6cd')+'"><div style="font-size:clamp(40px,9vw,82px);font-weight:900;color:'+(m.length?'#b5302a':'#1d7a3e')+';line-height:1">'+(m.length?m.length+' MISSING':'✓ ALL HERE')+'</div><div style="margin-top:4px">'+inv.result.found+' of '+inv.result.total+' bags present'+(inv.unexpected.length?' · '+inv.unexpected.length+' unexpected':'')+'</div></div>';
    if(m.length){ h+='<div class="panel"><h3 style="margin:0 0 6px">❗ Missing — on the rack per the system, never checked off</h3><table><tr><th>Bag</th><th>Customer</th><th>Pieces</th><th>From</th><th>Where</th></tr>';
      m.forEach(function(x){ h+='<tr><td><b>'+esc(x.number)+'</b></td><td>'+esc(x.cust)+'</td><td>'+x.pieces+'</td><td>'+esc(x.bagOf||'—')+'</td><td>'+esc(x.loc||'—')+'</td></tr>'; });
      h+='</table><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn" onclick="printText(invMissingText(state.inv.result.missing),\'receipt\')">🖨 Print / save missing list</button></div></div>'; }
    if(inv.unexpected.length){ h+='<div class="panel"><h3 style="margin:0 0 6px">⚠ Unexpected scans</h3><table><tr><th>Scanned</th><th>Order</th><th>Why</th></tr>'+inv.unexpected.map(function(u){return '<tr><td>'+esc(u.code||'')+'</td><td>'+esc(u.number||'—')+'</td><td>'+esc(u.reason||'')+'</td></tr>';}).join('')+'</table></div>'; }
    h+='<div class="row" style="justify-content:center;margin-top:8px"><button class="btn green" onclick="invReset()">Done</button> <button class="back" onclick="invStart()">↻ New count</button></div>';
    return h;
  }
  if(inv&&inv.active){ var exp=invExpected(); var foundN=Object.keys(inv.found).length; var miss=exp.length-foundN; var last=inv.last;
    h+='<div class="panel" style="background:#eef4fa;border-color:#cfe0ef;text-align:center;padding:8px">Counting <b>'+esc(invStoreName(invStoreId()))+'</b>\'s rack · scan each bag\'s invoice (or tap it below) to check it off</div>';
    h+='<div class="panel" style="background:#11314f;border-color:#11314f"><label style="margin:0 0 4px;color:#cfe2f7;font-size:15px">Scan a bag invoice or garment tag → Enter</label><input id="invscan" autofocus '+noHist()+' placeholder="scan / type an order # or tag" onkeydown="if(event.key===\'Enter\')invScan(this.value)" style="font-size:22px;padding:14px;background:#7af7ee;border:2px solid #29c0b3;font-weight:700;color:#0a2233"></div>';
    if(last){ h+='<div class="panel" style="text-align:center;background:'+(last.ok?'#e7f6ec':'#fdeaea')+';border-color:'+(last.ok?'#bfe6cd':'#f3c4c1')+'">'+(last.ok?'<b style="color:#1d7a3e">✓ CHECKED OFF</b> · '+esc(last.number)+(last.cust?' · '+esc(last.cust):''):'<b style="color:#b5302a">⚠ '+esc(String(last.reason||'').toUpperCase())+'</b> · '+esc(last.code||''))+'</div>'; }
    h+='<div class="kpi" style="margin-top:4px"><div class="box"><div class="n">'+foundN+'</div><div class="l">Checked off</div></div><div class="box" style="background:'+(miss>0?'#fdeaea':'#e7f6ec')+'"><div class="n">'+miss+'</div><div class="l">Still to find</div></div><div class="box"><div class="n">'+exp.length+'</div><div class="l">On the rack</div></div><div class="box"><div class="n">'+inv.unexpected.length+'</div><div class="l">Unexpected</div></div></div>';
    h+='<div class="row mid"><button class="btn green big" onclick="invFinish()">✓ Finish &amp; show missing</button> <button class="back" onclick="invReset()">Cancel</button></div>';
    h+=invListHtml(true);
    return h;
  }
  h+='<div class="panel"><div class="row between" style="align-items:center;flex-wrap:wrap;gap:8px"><div><label style="margin:0">Which store\'s rack?</label><div class="row" style="margin-top:4px;flex-wrap:wrap">'+invStores().map(function(st){ return '<button class="chip '+(invStoreId()===st.id?'on':'')+'" onclick="invSetStore('+st.id+')">'+esc(st.name)+'</button>'; }).join('')+'</div></div><button class="btn green big" onclick="invStart()">▶ Scan inventory</button></div>'+
     '<p class="muted" style="font-size:12px;margin:8px 0 0">Browse every <b>bag</b> that should be on this store\'s rack below. Tap <b>Scan inventory</b> and each bag falls off the list as you scan its invoice (or tap it); Finish shows what is missing — your loss/theft check. A count is always ONE store.</p></div>';
  h+=invListHtml(false);
  var log=DB.inventoryLog||[];
  if(log.length){ h+='<div class="panel"><h3 style="margin:0 0 6px">🕘 Recent counts</h3><table><tr><th>When</th><th>By</th><th>Store</th><th>Present</th><th>Missing</th></tr>'+log.slice(0,15).map(function(s){ return '<tr><td>'+new Date(s.ts).toLocaleString([],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})+'</td><td>'+esc(s.by)+'</td><td>'+esc(invStoreName(s.storeId))+'</td><td>'+s.found+'/'+s.expected+'</td><td>'+(s.missing.length?'<b style="color:#c0392b">'+s.missing.length+'</b>':'0')+'</td></tr>'; }).join('')+'</table></div>'; }
  return h;
}
  return { renderInventory: renderInventory, invSetGroup: invSetGroup, invSetStore: invSetStore, invStart: invStart, invReset: invReset, invToggle: invToggle, invScan: invScan, invFinish: invFinish, invMissingText: invMissingText, invExpected: invExpected };
}
const STORES = require('./stores');
const routeM = require('./route'), adminM = require('./admin');
const altOrderCode = require('./altpieces').altOrderCode;
/* @inventory @fact */
function kitFor(v, counts, ctx) {
  const c0 = ctx || {}, book = v.pricebook || {};
  const os = (v.orders || []).map(function (o) { const x = routeM.v1Order(o, v.money); x.rackLoc = o.where || ''; return x; });
  const settings = { stores: Object.keys(book.stores || {}).map(function (id) { return adminM.v1Store(book.stores[id]); }) };
  const log = JSON.parse(JSON.stringify((counts && counts.list) || [])), seen = Object.create(null); log.forEach(function (x) { seen[x.id] = 1; });
  const DB = { orders: os, customers: (v.customers || []).map(function (c) { return routeM.v1Cust(c, v.money); }).filter(Boolean), inventoryLog: log };
  const saveDB = function () { const facts = []; DB.inventoryLog.forEach(function (x) { if (!seen[x.id]) { const p = {}; ['id', 'ts', 'by', 'storeId', 'expected', 'found', 'missing', 'unexpected'].forEach(function (kk) { if (x[kk] != null) p[kk] = JSON.parse(JSON.stringify(x[kk])); }); facts.push({ type: 'inventory.count', key: x.id, payload: p }); seen[x.id] = 1; } }); if (facts.length && c0.onSave) c0.onSave(facts); };
  const state = { store: Number(c0.store) || 1, inv: c0.inv || null, invGroup: c0.invGroup || null, params: {} };
  const kk = kit({ DB: DB, S: function () { return settings; }, state: state, window: c0.window, can: c0.can, go: c0.go, toast: c0.toast, saveDB: saveDB, empName: c0.empName, backBar: c0.backBar, localStorage: c0.localStorage, printText: c0.printText });
  kk.state = state; kk.DB = DB; return kk;
}
module.exports = { kit: kit, kitFor: kitFor };
