'use strict';
/* @supplies @port */
function kit(env) {
  var DB = env.DB, S = env.S, state = env.state || { params: {} }, window = env.window || { __disc: {} }, document = env.document || { getElementById: function () { return null; } }, can = env.can || function () { return false; }, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, toast = env.toast || function () {}, go = env.go || function () {}, saveDB = env.saveDB || function () {}, logEvent = env.logEvent || function () {}, uid = env.uid || function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }, hlcNow = env.hlcNow || function () { return Date.now(); }, empName = env.empName || function () { return ''; }, wsName = env.wsName || function () { return ''; }, val = env.val || function () { return ''; }, askText = env.askText || function () {}, confirm = env.confirm || function () { return false; }, smsSend = env.smsSend || function () {};
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @render — is this collapsible section open */
function discOpen(id){ return !!window.__disc[id]; }
/* @render — the little arrow, from the same state the section itself reads—so they cannot disagree */
function discCaret(id){ return discOpen(id)?'▾':'▸'; }
/* @supplies — a supplier's name with only letters and digits, for naming its on-screen counter */
function supSlug(name){ return (name||'').replace(/[^a-z0-9]/gi,''); }
/* @supplies — the quantities being ordered right now—screen state, not saved until it is actually sent */
function supOrderState(){ if(!state.supplyOrder) state.supplyOrder={}; return state.supplyOrder; }
/* @supplies — the supplies still in use */
function supLive(){ return (DB.supplies||[]).filter(function(x){ return x && !x.gone; }); }
/* @supplies — one supplier's items in the owner's walk-around order, then by name */
function supSorted(name){ return supLive().filter(function(x){ return x.supplier===name; }).sort(function(a,b){ return ((a.sort!=null)?a.sort:1e9)-((b.sort!=null)?b.sort:1e9) || String(a.name||'').localeCompare(String(b.name||'')); }); }
/* @supplies — keep one supplier’s list in a sane order after a move */
function supNormalize(name){ var list=supSorted(name); list.forEach(function(x,k){ if(x.sort!==k){ x.sort=k; x._t=hlcNow(); } }); return list; }
/* @supplies — move an item one place up or down its supplier's list */
function supMove(id,dir){ var it=(DB.supplies||[]).find(function(x){ return x.id===id; }); if(!it) return;
  var list=supNormalize(it.supplier); var i=list.findIndex(function(x){ return x.id===id; }); var j=i+dir; if(j<0||j>=list.length) return;
  var t=list[i].sort; list[i].sort=list[j].sort; list[j].sort=t; list[i]._t=hlcNow(); list[j]._t=hlcNow();
  saveDB(); go('admin',{tab:'supplies'}); }
/* @supplies — how many of a supplier's items have a quantity set to order */
function supOrderCount(name){ var o=supOrderState(); return supLive().filter(function(x){return x.supplier===name&&(o[x.id]||0)>0;}).length; }
/* @supplies — add an item to a supplier's list at the bottom */
function supAddItem(){ var name=(val('supNewName')||'').trim(); var par=Number(val('supNewPar'))||0; var supplier=val('supNewSup')||((S().suppliers||[])[0]||{}).name||'';
  if(!name){ toast('Type the item name'); return; }
  if(supLive().some(function(x){ return x.name.toLowerCase()===name.toLowerCase() && x.supplier===supplier; })){ toast('Already on '+supplier+'\'s list'); return; }
  var list=supNormalize(supplier);
  DB.supplies=DB.supplies||[]; DB.supplies.push({id:uid(),name:name,par:par,supplier:supplier,sort:list.length,_t:hlcNow()});
  var _nb=document.getElementById('supNewName'); if(_nb) _nb.value=''; var _pb=document.getElementById('supNewPar'); if(_pb) _pb.value='0';
  saveDB(); logEvent('Supply item added', name+' ('+supplier+')'); toast('➕ '+name+' added'); go('admin',{tab:'supplies'}); }
/* @supplies — rename an item on the ordering list */
function supRenameItem(id){ var it=(DB.supplies||[]).find(function(x){return x.id===id;}); if(!it) return;
  askText({title:'✏️ Rename supply item', label:'Item name', value:it.name||'', required:true, ok:'Rename'}, function(nm){
    nm=(nm||'').trim(); if(!nm||nm===it.name) return;
    if(supLive().some(function(x){ return x.id!==id && x.name.toLowerCase()===nm.toLowerCase() && x.supplier===it.supplier; })){ toast('Already on '+it.supplier+'\'s list'); return; }
    var was=it.name; it.name=nm; it._t=hlcNow(); saveDB();
    logEvent('Supply item renamed', was+' → '+nm+' ('+(it.supplier||'')+')'); toast('✏️ '+nm); go('admin',{tab:'supplies'}); }); }
/* @supplies — take an item off the ordering list after a confirm */
function supRemoveItem(id){ var it=(DB.supplies||[]).find(function(x){return x.id===id;}); if(!it) return;
  if(!confirm('Remove "'+it.name+'" from the ordering list? (It can be restored from Removed items below.)')) return;
  it.gone=true; it._t=hlcNow(); var o=supOrderState(); delete o[id];
  saveDB(); logEvent('Supply item removed', it.name+' ('+(it.supplier||'')+')'); toast('✕ '+it.name+' removed'); go('admin',{tab:'supplies'}); }
/* @supplies — bring a removed item back onto the ordering list */
function supRestoreItem(id){ var it=(DB.supplies||[]).find(function(x){return x.id===id;}); if(!it) return;
  if((S().suppliers||[]).length && !(S().suppliers||[]).some(function(x){ return x.name===it.supplier; })) it.supplier=S().suppliers[0].name;
  delete it.gone; it._t=hlcNow(); saveDB(); logEvent('Supply item restored', it.name); toast('↩ '+it.name+' restored'); go('admin',{tab:'supplies'}); }
/* @supplies — set an item's par */
function supSetPar(id,v){ var it=(DB.supplies||[]).find(function(x){return x.id===id;}); if(it){ it.par=Math.max(0,Number(v)||0); it._t=hlcNow(); saveDB(); } }
/* @supplies — the + and − buttons */
function supBump(id,d){ var o=supOrderState(); o[id]=Math.max(0,(o[id]||0)+d); var el=document.getElementById('sq_'+id); if(el) el.textContent=o[id]; var it=(DB.supplies||[]).find(function(x){return x.id===id;}); if(it){ var c=document.getElementById('supcount_'+supSlug(it.supplier)); if(c) c.textContent=supOrderCount(it.supplier); } }
/* @supplies — move an item to another supplier, landing at the bottom of that list */
function supSetSupplier(id,v){ var it=(DB.supplies||[]).find(function(x){return x.id===id;}); if(it){ var dest=supNormalize(v); it.supplier=v; it.sort=dest.length; it._t=hlcNow(); saveDB(); go('admin',{tab:'supplies'}); } }
/* @supplies — set the number a supplier's orders are texted to */
function supSetPhone(i,v){ var sp=(S().suppliers||[])[i]; if(!sp) return; var n=(v||'').replace(/[^0-9]/g,'').replace(/^1(?=[0-9]{10}$)/,''), was=sp.phone||''; if(n===was) return;
  if(n&&n.length!==10){ toast('A text number is ten digits. '+sp.name+' still has '+(was?fmtPhone(was):'none')); return; }
  sp.phone=n; S()._t=hlcNow(); saveDB(); logEvent('Supplier text number', sp.name+': '+(was?fmtPhone(was):'none')+' ⇒ '+(n?fmtPhone(n):'none')); }
/* @supplies @admin */
function supTaken(nm,i){ return (S().suppliers||[]).some(function(x,k){ return k!==i && String(x.name||'').trim().toLowerCase()===nm.toLowerCase(); }); }
/* @supplies @admin */
function supAddSupplier(){ askText({title:'➕ Add a supplier', label:'Supplier name', required:true, ok:'Add this supplier'}, function(nm){ nm=(nm||'').trim(); if(!nm) return;
  if(nm.length>80){ toast('A supplier name is up to 80 letters. Nothing was added.'); return; } if(supTaken(nm,-1)){ toast(nm+' is already on the list'); return; } if((S().suppliers||[]).length>=30){ toast('The list holds 30 suppliers. Take one off first.'); return; }
  S().suppliers=S().suppliers||[]; S().suppliers.push({name:nm,phone:''}); S()._t=hlcNow(); saveDB(); logEvent('Supplier added', nm); toast('➕ '+nm+' added. Set its text number, then add its items.'); go('admin',{tab:'supplies'}); }); }
/* @supplies @admin */
function supRenameSupplier(i){ var sp=(S().suppliers||[])[i]; if(!sp) return; askText({title:'✏️ Rename supplier', label:'Supplier name', value:sp.name||'', required:true, ok:'Save the new name'}, function(nm){ nm=(nm||'').trim(); if(!nm||nm===sp.name) return;
  if(nm.length>80){ toast('A supplier name is up to 80 letters. Nothing was changed.'); return; } if(supTaken(nm,i)){ toast(nm+' is already on the list'); return; }
  var was=sp.name, mine=(DB.supplies||[]).filter(function(x){ return x && x.supplier===was; }); mine.forEach(function(x){ x.supplier=nm; x._t=hlcNow(); }); sp.name=nm; S()._t=hlcNow(); saveDB();
  var live=mine.filter(function(x){ return !x.gone; }).length; logEvent('Supplier renamed', was+' ⇒ '+nm+' · '+live+' item'+(live===1?'':'s')+' moved with it'); toast('✏️ '+nm); go('admin',{tab:'supplies'}); }); }
/* @supplies @admin */
function supRetireSupplier(i){ var sp=(S().suppliers||[])[i]; if(!sp) return; var n=supSorted(sp.name).length;
  if(n){ toast(sp.name+' still has '+n+' item'+(n===1?'':'s')+'. Move them to another supplier or remove them first.'); return; } if((S().suppliers||[]).length<2){ toast('The list needs at least one supplier. Rename this one instead.'); return; }
  if(!confirm('Take '+sp.name+' off the supplier list? Its past orders stay on file, and you can add it again later.')) return;
  S().suppliers.splice(i,1); S()._t=hlcNow(); saveDB(); logEvent('Supplier taken off', sp.name+(sp.phone?' · '+fmtPhone(sp.phone):'')); toast('✕ '+sp.name+' is off the list'); go('admin',{tab:'supplies'}); }
/* @supplies — clear the order being built */
function supClear(){ state.supplyOrder={}; go('admin',{tab:'supplies'}); }
/* @supplies — the order text for one supplier */
function supOrderText(name){ var o=supOrderState(); var items=supLive().filter(function(x){return x.supplier===name&&(o[x.id]||0)>0;}); if(!items.length) return ''; return 'Supply order for '+name+':\n'+items.map(function(it){return '- '+it.name+' x '+o[it.id];}).join('\n'); }
/* @screen @admin @supplies — what we stock, what we are short of, and the order to send each supplier */
function adminSupplies(){
  if(!can('reports')) return '<p class="muted">Managers and owners only.</p>';
  var sups=(S().suppliers||[]); var o=supOrderState();
  var h='<div class="row between"><h2 style="margin:0">🧴 Supplies Ordering</h2><button class="back" onclick="supClear()">Clear order</button></div>';
  h+='<p class="help">Tap <b>+</b> and <b>&minus;</b> to set how many to order, then <b>Text order</b> sends the list to that supplier. Set each supplier&rsquo;s text number below; move an item to the other supplier with the dropdown.</p>';
  h+='<div class="panel" style="margin:8px 0"><b>Supplier text numbers</b><div class="grid2" style="margin-top:6px">';
  sups.forEach(function(sp,i){ h+='<div><label>'+esc(sp.name)+' <button class="back" style="padding:1px 6px;font-size:12px" title="Rename this supplier" onclick="supRenameSupplier('+i+')">✏️ Rename</button> <button class="back" style="padding:1px 6px;font-size:12px" title="Take this supplier off the list" onclick="supRetireSupplier('+i+')">✕ Take off</button></label><input value="'+esc(sp.phone||'')+'" placeholder="text number" onchange="supSetPhone('+i+',this.value)"></div>'; });
  h+='</div><button class="back" style="margin-top:8px" onclick="supAddSupplier()">➕ Add a supplier</button></div>';
  h+=supplyOrderHistoryHtml();
  sups.forEach(function(sp,si){
    var items=supSorted(sp.name);
    h+='<h3 style="margin-top:14px;border-bottom:1px solid var(--line);padding-bottom:3px">'+esc(sp.name)+' <span class="muted" style="font-size:12px;font-weight:400">'+(sp.phone?esc(sp.phone):'no number set')+'</span></h3>';
    h+='<table><tr><th style="width:58px"></th><th>Item</th><th>Par</th><th>Order</th><th>Supplier</th><th></th></tr>';
    items.forEach(function(it,ix){ var q=o[it.id]||0;
      h+='<tr><td style="white-space:nowrap">'+(ix>0?'<button class="back" title="Move up" onclick="supMove(\''+it.id+'\',-1)">⬆</button>':'<span style="display:inline-block;width:28px"></span>')+(ix<items.length-1?'<button class="back" title="Move down" onclick="supMove(\''+it.id+'\',1)">⬇</button>':'')+'</td><td>'+esc(it.name)+' <button class="back" style="padding:1px 6px;font-size:12px" title="Rename this item" onclick="supRenameItem(\''+it.id+'\')">✏️</button></td><td><input type="number" min="0" value="'+(it.par||0)+'" style="width:56px" onchange="supSetPar(\''+it.id+'\',this.value)"></td><td style="white-space:nowrap"><button class="back" onclick="supBump(\''+it.id+'\',-1)">&minus;</button> <b id="sq_'+it.id+'" style="display:inline-block;min-width:24px;text-align:center">'+q+'</b> <button class="back" onclick="supBump(\''+it.id+'\',1)">+</button></td><td><select onchange="supSetSupplier(\''+it.id+'\',this.value)">'+sups.map(function(x){return '<option '+(x.name===it.supplier?'selected':'')+'>'+esc(x.name)+'</option>';}).join('')+'</select></td><td><button class="back" title="Remove from the list" onclick="supRemoveItem(\''+it.id+'\')">✕</button></td></tr>';
    });
    h+='</table>';
    h+='<div class="row" style="margin:6px 0 4px"><button class="btn green" onclick="textSupplyOrder('+si+')">📲 Text order to '+esc(sp.name)+' (<span id="supcount_'+supSlug(sp.name)+'">'+supOrderCount(sp.name)+'</span> items)</button></div>';
  });
  if(!supLive().length) h+='<p class="muted">No supply items yet — add one below.</p>';
  h+='<div class="panel" style="margin-top:14px"><b>➕ Add an item</b><div class="row" style="gap:8px;margin-top:6px;flex-wrap:wrap;align-items:flex-end">'+
    '<div style="flex:2;min-width:160px"><label>Item name</label><input id="supNewName" placeholder="e.g. Poly bags 20x30" onkeydown="if(event.key===\'Enter\')supAddItem()"></div>'+
    '<div style="width:80px"><label>Par</label><input id="supNewPar" type="number" min="0" value="0"></div>'+
    '<div style="min-width:140px"><label>Supplier</label><select id="supNewSup">'+sups.map(function(x){return '<option>'+esc(x.name)+'</option>';}).join('')+'</select></div>'+
    '<button class="btn green" onclick="supAddItem()">➕ Add</button></div></div>';
  var goneItems=(DB.supplies||[]).filter(function(x){ return x && x.gone; });
  if(goneItems.length){ h+='<details style="margin-top:10px"><summary class="muted" style="cursor:pointer">↩ Removed items ('+goneItems.length+') — click to restore</summary><div style="margin-top:6px">'+goneItems.map(function(it){ return '<div class="list-item"><div>'+esc(it.name)+' <span class="muted" style="font-size:12px">('+esc(it.supplier||'')+')</span></div><button class="back" onclick="supRestoreItem(\''+it.id+'\')">↩ Restore</button></div>'; }).join('')+'</div></details>'; }
  return h;
}
/* @sms — show the order text for a supplier before it goes */
function textSupplyOrder(si){ var sp=(S().suppliers||[])[si]; if(!sp) return; var body=supOrderText(sp.name);
  if(!body){ toast('Nothing to order for '+sp.name+' yet - tap + on some items.'); return; }
  if(!sp.phone){ toast('Set '+sp.name+"'s text number first (top of this screen)."); return; }
  modal('<h2>Text order to '+esc(sp.name)+'</h2><p class="muted">To: '+esc(sp.phone)+'</p><pre style="white-space:pre-wrap;background:#f4f6f9;padding:10px;border-radius:8px;font-size:13px">'+esc(body)+'</pre><div class="row" style="justify-content:flex-end;gap:8px"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="supplyOrderSend('+si+')">📲 Send text</button></div>');
}
/* @supplies @inventory — keep an order on file */
function supplyOrderRecord(supplier, body, to, via){
  DB.supplyOrders = DB.supplyOrders || [];
  var st = supOrderState();
  var items = supLive().filter(function(x){ return x.supplier === supplier && (st[x.id] || 0) > 0; })
    .map(function(x){ return { id:x.id, name:x.name, qty:(st[x.id] || 0), par:(x.par || 0) }; });
  var r = { id:'so'+uid(), ts:Date.now(), supplier:supplier, to:String(to || '').replace(/\D/g,''),
    by:(empName() || '—'), ws:wsName(), store:state.store,
    items:items, count:items.length, pieces:items.reduce(function(a,x){ return a + (x.qty || 0); }, 0),
    body:body, via:(via || 'text'), _t:hlcNow() };
  DB.supplyOrders.push(r);
  return r;
}
/* @supplies @inventory — ask which number to send a copy of a past order to */
function supplyOrderResend(id){
  var r = (DB.supplyOrders || []).find(function(x){ return x.id === id; });
  if(!r){ toast('That order is not on file'); return; }
  askText({title:'🧴 Resend to '+r.supplier, message:r.count+' items, ordered '+new Date(r.ts).toLocaleDateString([], {month:'numeric', day:'numeric'}), label:'Send a copy to which number?', value:r.to||'', numeric:true, required:true, ok:'Send'}, function(who){ supplyOrderResendGo(id, r, who); }); }
/* @supplies — do the resend once a number is given */
function supplyOrderResendGo(id, r, who){
  var num = String(who).replace(/\D/g,'');
  if(num.length < 10){ toast('That does not look like a 10-digit number'); return; }
  smsSend(num, r.body, 'supply-order-copy', null);
  r.resends = (r.resends || []).concat([{ ts:Date.now(), to:num, by:(empName() || '—') }]);
  r._t = hlcNow(); saveDB();
  logEvent('Supply order re-sent', r.supplier + ' · ' + r.count + ' items · copy to ' + fmtPhone(num) +
    ' · originally sent ' + new Date(r.ts).toLocaleString([], {month:'numeric', day:'numeric', hour:'numeric', minute:'2-digit'}));
  closeModal(); toast('📲 Copy sent to ' + fmtPhone(num));
  go('admin', {tab:'supplies'});
}
/* @supplies @inventory — one past order's details */
function supplyOrderView(id){
  var r = (DB.supplyOrders || []).find(function(x){ return x.id === id; });
  if(!r) return;
  var h = '<h2>🧴 ' + esc(r.supplier) + ' order</h2>';
  h += '<div class="panel"><div class="muted" style="font-size:13px">' +
    new Date(r.ts).toLocaleString([], {weekday:'short', month:'numeric', day:'numeric', hour:'numeric', minute:'2-digit'}) +
    ' · ' + r.count + ' item' + (r.count === 1 ? '' : 's') + ' · ' + (r.pieces || 0) + ' total' +
    ' · by ' + esc(r.by || '—') + ' on ' + esc(r.ws || '—') +
    (r.to ? '<br>Sent to ' + esc(fmtPhone(r.to)) : '<br>Not texted — no number was set') + '</div></div>';
  if((r.resends || []).length){
    h += '<div class="panel"><b>Copies sent since</b>';
    r.resends.forEach(function(x){ h += '<div class="muted" style="font-size:13px">' + esc(fmtPhone(x.to)) + ' · ' +
      new Date(x.ts).toLocaleString([], {month:'numeric', day:'numeric', hour:'numeric', minute:'2-digit'}) +
      ' · ' + esc(x.by || '—') + '</div>'; });
    h += '</div>';
  }
  h += '<div class="panel"><pre style="white-space:pre-wrap;background:#f4f6f9;padding:10px;border-radius:8px;font-size:13px;margin:0">' +
    esc(r.body || '(no text recorded)') + '</pre></div>';
  h += '<div class="row between"><button class="btn" onclick="supplyOrderResend(\'' + r.id + '\')">📲 Send a copy…</button>' +
    '<button class="back" onclick="closeModal()">Close</button></div>';
  modal(h);
}
/* @supplies @inventory @render — the collapsible list of orders already placed, latest 40, each tappable to view or re-send */
function supplyOrderHistoryHtml(){
  var list = (DB.supplyOrders || []).slice().sort(function(a,b){ return (b.ts || 0) - (a.ts || 0); });
  var open = discOpen('suphist');
  var h = '<div class="panel"><div style="cursor:pointer;user-select:none;font-weight:700" onclick="discToggle(\'suphist\')">' +
    discCaret('suphist') + ' 📜 Orders already placed (' + list.length + ')' +
    (open ? '' : ' <span class="muted" style="font-weight:400;font-size:12px">— tap to re-send a copy to anybody</span>') + '</div>';
  if(open){
    if(!list.length) h += '<p class="muted" style="margin:6px 0 0">Nothing on file yet. Every order placed from here is kept from now on — what was ordered, who placed it, and the exact words that went out.</p>';
    else list.slice(0, 40).forEach(function(r){
      h += '<div class="list-item" style="padding:6px 8px;cursor:pointer" onclick="supplyOrderView(\'' + r.id + '\')">' +
        '<div style="flex:1;min-width:0"><b>' + esc(r.supplier) + '</b> <span class="muted">· ' + r.count + ' items</span>' +
        '<br><span class="muted" style="font-size:12px">' + new Date(r.ts).toLocaleString([], {month:'numeric', day:'numeric', hour:'numeric', minute:'2-digit'}) +
        ' · ' + esc(r.by || '—') + (r.to ? ' · ' + esc(fmtPhone(r.to)) : ' · not texted') +
        ((r.resends || []).length ? ' · ' + r.resends.length + ' copy' + (r.resends.length === 1 ? '' : 'ies') + ' sent' : '') + '</span></div>' +
        '<span class="muted">▸</span></div>';
    });
    if(list.length > 40) h += '<p class="muted" style="font-size:12px;margin:4px 0 0">Showing the latest 40 of ' + list.length + '.</p>';
  }
  return h + '</div>';
}
/* @supplies @inventory — send a supplier's order */
function supplyOrderSend(si){ var sp=(S().suppliers||[])[si]; if(!sp) return; var body=supOrderText(sp.name); if(!body){ closeModal(); return; }
  var r=supplyOrderRecord(sp.name, body, sp.phone||'', sp.phone?'text':'none');
  var n=r.count;
  if(sp.phone) smsSend(sp.phone, body, 'supply-order', null);
  saveDB();
  logEvent('Supply order', sp.name+' - '+n+' items'+(sp.phone?' - texted '+fmtPhone(sp.phone):' - NOT texted (no number set for '+sp.name+')')+' - kept on file, can be re-sent');
  closeModal();
  toast(sp.phone?('Order sent to '+sp.name):('Order saved — set '+sp.name+"'s number to text it"));
  go('admin',{tab:'supplies'}); }

/* @render — the Close footer almost every dialog ends with—one definition, so they cannot drift apart by a few pixels the way eight hand-written copies had */
function rowClose(label){ return '<div class="row end"><button class="btn" onclick="closeModal()">'+(label||'Close')+'</button></div>'; }
  return { adminSupplies: adminSupplies, supMove: supMove, supAddItem: supAddItem, supRenameItem: supRenameItem, supRemoveItem: supRemoveItem, supRestoreItem: supRestoreItem, supSetPar: supSetPar, supBump: supBump, supSetSupplier: supSetSupplier, supSetPhone: supSetPhone, supAddSupplier: supAddSupplier, supRenameSupplier: supRenameSupplier, supRetireSupplier: supRetireSupplier, supClear: supClear, supOrderText: supOrderText, textSupplyOrder: textSupplyOrder, supplyOrderResend: supplyOrderResend, supplyOrderResendGo: supplyOrderResendGo, supplyOrderView: supplyOrderView, supplyOrderSend: supplyOrderSend, supOrderState: supOrderState };
}
const activityM = require('./activity');
/* @supplies @log */
function kitFor(sup, ctx) {
  const c0 = ctx || {}, F = sup || { items: [], suppliers: [], orders: [] };
  const items = JSON.parse(JSON.stringify(F.items || [])), orders = JSON.parse(JSON.stringify(F.orders || [])), settings = { suppliers: JSON.parse(JSON.stringify(F.suppliers || [])) };
  const key = function (x) { const y = Object.assign({}, x); delete y._t; return JSON.stringify(y); }, snapI = Object.create(null), snapO = Object.create(null); let snapS = JSON.stringify(settings.suppliers);
  items.forEach(function (x) { snapI[x.id] = key(x); }); orders.forEach(function (x) { snapO[x.id] = key(x); });
  const strip = function (x) { const y = Object.assign({}, x); delete y._t; return y; };
  const DB = { supplies: items, supplyOrders: orders };
  const hold = activityM.logHold(c0, ['supply.item', 'supply.order', 'supply.suppliers']);
  const saveDB = function () { const facts = [];
    DB.supplies.forEach(function (x) { const k2 = key(x); if (snapI[x.id] !== k2) { const p = strip(x); if (p.gone === undefined) delete p.gone; facts.push({ type: 'supply.item', key: x.id, payload: p }); snapI[x.id] = k2; } });
    const s2 = JSON.stringify(settings.suppliers.map(function (s) { return { name: s.name, phone: String(s.phone || '') }; })); if (s2 !== snapS) { facts.push({ type: 'supply.suppliers', key: 'suppliers', payload: { list: JSON.parse(s2) } }); snapS = s2; }
    DB.supplyOrders.forEach(function (x) { const k2 = key(x); if (snapO[x.id] !== k2) { facts.push({ type: 'supply.order', key: x.id, payload: strip(x) }); snapO[x.id] = k2; } });
    hold.save(facts); };
  const state = { store: Number(c0.store) || 1, supplyOrder: c0.orderState || {}, params: {} };
  const k = kit({ DB: DB, S: function () { return settings; }, state: state, window: c0.window, document: c0.document, can: c0.can, modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, go: hold.pass(c0.go), saveDB: saveDB, logEvent: hold.log, empName: c0.empName, wsName: c0.wsName, val: c0.val, askText: hold.ask(c0.askText), confirm: c0.confirm, smsSend: c0.smsSend });
  hold.wrap(k); k.DB = DB; k.settings = settings; return k;
}
module.exports = { kit: kit, kitFor: kitFor };
