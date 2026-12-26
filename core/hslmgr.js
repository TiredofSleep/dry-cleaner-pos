'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @garment @admin @port */
function kit(env) {
  var DB = env.DB, state = env.state || { params: {} }, window = env.window || {}, document = env.document || { getElementById: function () { return null; } }, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, toast = env.toast || function () {}, go = env.go || function () {}, customerCard = env.customerCard || function () {}, detailLine = env.detailLine || function () {}, can = env.can || function () { return false; }, denyMsg = env.denyMsg || function () {}, empName = env.empName || function () { return ''; }, wsName = env.wsName || function () { return ''; }, logEvent = function () {}, saveDB = env.saveDB || function () {}, hlcNow = function () { return Date.now(); };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @input — read a form field by id without exploding when that field is not on the screen any more */
function val(id){ const e=document.getElementById(id); return e?e.value:''; }
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @customer — how many single-letter edits turn one word into another, so a misspelt name still matches */
function lev(a,b){ a=a||'';b=b||''; var m=a.length,n=b.length; if(!m)return n; if(!n)return m; var d=[],i,j; for(i=0;i<=m;i++){ d[i]=[]; d[i][0]=i; } for(j=0;j<=n;j++) d[0][j]=j; for(i=1;i<=m;i++){ for(j=1;j<=n;j++){ var cost=a.charAt(i-1)===b.charAt(j-1)?0:1; d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+cost); if(i>1&&j>1&&a.charAt(i-1)===b.charAt(j-2)&&a.charAt(i-2)===b.charAt(j-1)) d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1); } } return d[m][n]; }
/* @customer — how well a typed query matches a name, so a near-miss or a transposition still finds the person */
function fuzzyScore(hay,q){ hay=(hay||'').toLowerCase().replace(/[,.]+/g,' '); q=(q||'').toLowerCase().replace(/[,.]+/g,' ').trim(); if(!q) return -1; var idx=hay.indexOf(q); if(idx>=0) return 1000-idx;
  var qt=q.split(/\s+/).filter(Boolean).sort(function(a,b){ return b.length-a.length; });
  var ht=hay.split(/\s+/).filter(Boolean), total=0, used={};
  for(var i=0;i<qt.length;i++){
    var t=qt[i], best=-1, bestJ=-1;
    for(var j=0;j<ht.length;j++){
      if(used[j]) continue;
      var h=ht[j], s;
      if(h.indexOf(t)>=0) s=10;
      else if(h.charAt(0)===t.charAt(0)){ var d=lev(t,h), tol=t.length<=4?1:2; s=(d<=tol)?(8-d):-1; }
      else s=-1;
      if(s>best){ best=s; bestJ=j; }
    }
    if(best<0) return -1;
    used[bestJ]=1; total+=best;
  }
  return total; }
/* @customer — all of a customer's phone numbers in one string, for searching */
function custPhonesStr(c){ return (Array.isArray(c.phones)&&c.phones.length)?c.phones.map(function(p){return p.number;}).join(' '):(c.phone||''); }
/* @customer — a name for a person to read, business first when there is one */
function custName(c){ if(!c) return ''; var nm=((c.first||'')+' '+(c.last||'')).trim(); if(c.isBusiness&&(c.business||'').trim()) return c.business.trim()+(nm?' ('+nm+')':''); return nm; }
/* @customer — the same name sorted for a list—and the reason a business is no longer printed as a bare comma */
function custListLabel(c){ if(!c) return ''; if(c.isBusiness&&(c.business||'').trim()){ var nm=((c.first||'')+' '+(c.last||'')).trim(); return c.business.trim()+(nm?' — '+nm:''); } return (c.last||'')+', '+(c.first||''); }
/* @quick @intake — everything a customer can be searched by, run together */
function custHay(c){
  if(!c) return '';
  return (c.first||'')+' '+(c.last||'')+' '+(c.business||'')+' '+custListLabel(c)+' '+custName(c)+' '+
         custPhonesStr(c)+' '+(c.email||'')+' '+(c.acctNum||'')+' '+(c.spotId||'');
}
/* @customer @input — does this customer answer that query, and how well? Below zero means no */
function custScore(c,q){ return fuzzyScore(custHay(c), q); }
/* @customer — look a customer up by id—the single resolver every screen shares */
function cust(id){
  var c=DB.customers.find(x=>x.id==id);
  if(c && c.mergedInto && c.mergedInto!==id){ var k=DB.customers.find(x=>x.id==c.mergedInto); if(k) return k; }
  return c;
}
/* @order — look an order up by id, resolving the in-memory draft too so an unsaved ticket is still editable */
function order(id){ var d=window.__draftOrder; if(d && d.id==id) return d; return DB.orders.find(o=>o.id==id); }
/* @price — look a price-book item up by id */
function priceItem(id){ return DB.prices.find(p=>p.id==id); }
/* @garment — is this a real heat-seal number—eight digits starting 1 or 2 */
function validHsl(h){ return /^[12][0-9]{7}$/.test(String(h||'').trim()); }
/* @render — the Cancel footer, the twin of rowClose */
function rowCancel(label){ return '<div class="row end"><button class="back" onclick="closeModal()">'+(label||'Cancel')+'</button></div>'; }
/* @garment — every visit one heat-sealed garment has made to this shop, newest first */
function _garmentVisits(hsl){ var hist=[]; (DB.orders||[]).forEach(function(o){ (o.lines||[]).forEach(function(l){ if(l.hsl===hsl) hist.push({o:o,l:l}); }); }); hist.sort(function(a,b){ return (b.o.createdAt||0)-(a.o.createdAt||0); }); return hist; }
/* @garment — who owns a heat-sealed garment */
function garmentOwner(hsl){ var g=(DB.garments||[]).find(function(x){return x.hsl===hsl;});
  if(g && g.customerId && cust(g.customerId)) return cust(g.customerId);
  var hist=_garmentVisits(hsl); return hist.length?cust(hist[0].o.customerId):null; }
/* @garment — logs a tag number change */
function recordHslChange(o,oldH,newH,l){ DB.hslLog=DB.hslLog||[]; DB.hslLog.push({ts:Date.now(),orderId:o.id,orderNum:o.number,old:oldH,new:newH,desc:(l&&l.desc)||'',by:empName()||'—',ws:wsName(),store:state.store}); if(DB.hslLog.length>3000) DB.hslLog=DB.hslLog.slice(-3000); logEvent('HSL changed', o.number+': '+oldH+' → '+newH+(l&&l.desc?' ('+l.desc+')':'')+' · by '+(empName()||'—')); }
/* @garment — the heat-seal manager's Find */
function hslMgrFind(){ go('admin',{tab:'hsl',hslq:(val('hslmq')||'').trim()}); }
/* @garment @render — asks for a tag's new number */
function hslRetagAsk(hsl, back){ window.__hslRetagBack=back||null;
  modal('<h2>✏️ Change tag — 🏷️ '+esc(hsl)+'</h2><p class="help">Updates this heat-seal <b>everywhere</b> (every past order line + the garment record). Use when a tag was typed wrong or a garment was re-sealed — its history and its one-time setup fee travel to the new number, so the customer is never charged the fee again. Every affected order is written to the HSL change log.</p>'+
  '<label>New heat-seal (8 digits, starts 1 or 2)</label><input id="hslNew" inputmode="numeric" placeholder="new tag number" onkeydown="if(event.key===\'Enter\')hslRetagDo('+jsArg(hsl)+')" autofocus>'+
  '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="hslRetagDo('+jsArg(hsl)+')">✏️ Re-tag ▶</button></div>'); }
/* @garment — re-tags a garment everywhere */
function hslRetagDo(oldH){ var nh=(val('hslNew')||'').trim();
  if(!validHsl(nh)){ toast('⚠ HSL must be 8 digits starting with 1 or 2'); return; }
  if(nh===oldH){ closeModal(); return; }
  var clash=(DB.garments||[]).some(function(g){return g.hsl===nh;}) || (DB.orders||[]).some(function(o){return (o.lines||[]).some(function(l){return l.hsl===nh;});});
  if(clash){ toast('⚠ '+nh+' is already another garment\'s tag — pick a different number'); return; }
  var touched=0;
  (DB.orders||[]).forEach(function(o){ var hit=false; (o.lines||[]).forEach(function(l){ if(l.hsl===oldH){ l.hsl=nh; hit=true; } }); if(hit){ o._t=hlcNow(); touched++; recordHslChange(o,oldH,nh,null); } });
  var g=(DB.garments||[]).find(function(x){return x.hsl===oldH;}); if(g){ g.hsl=nh; g._t=hlcNow(); }
  saveDB(); closeModal(); logEvent('HSL re-tagged', oldH+' → '+nh+' · '+touched+' order(s) updated · by '+(empName()||'—')); toast('🏷️ '+oldH+' → '+nh+' ('+touched+' orders updated)');
  var _bk=window.__hslRetagBack; window.__hslRetagBack=null;
  if(_bk && order(_bk.oid)){ detailLine(_bk.oid,_bk.i); return; }
  go('admin',{tab:'hsl',hslq:nh}); }
/* @garment @customer @render — asks whose a tag is */
function hslReassignAsk(hsl){ modal('<h2>👤 Who owns 🏷️ '+esc(hsl)+'?</h2><p class="help">Points this heat-seal at the right customer. Past orders stay exactly as they were — from now on the tag belongs to them, and a detail scan into anyone else\'s order will warn.</p>'+
  '<label>Find the customer</label><input id="hslRq" placeholder="name / phone" oninput="hslReassignSearch('+jsArg(hsl)+')" autofocus><div id="hslRlist" style="max-height:40vh;overflow:auto;margin-top:6px"><p class="help">Type 2+ characters.</p></div>'+
  rowCancel()); }
/* @garment @customer @render — the people a tag could go to, as the name is typed */
function hslReassignSearch(hsl){ var q=(val('hslRq')||'').trim(); var box=document.getElementById('hslRlist'); if(!box) return;
  if(q.length<2){ box.innerHTML='<p class="help">Type 2+ characters.</p>'; return; }
  var m=DB.customers.map(function(c){ return {c:c,s:custScore(c,q)}; }).filter(function(x){return x.s>=0;}).sort(function(a,b){return b.s-a.s;}).slice(0,8);
  box.innerHTML=m.length?m.map(function(x){ return '<div class="list-item" style="cursor:pointer" onclick="hslReassignDo('+jsArg(hsl)+',\''+x.c.id+'\')"><div><b>'+esc(custListLabel(x.c))+'</b> <span class="muted">'+fmtPhone(x.c.phone||'')+'</span></div><button class="btn green">Set owner</button></div>'; }).join(''):'<p class="muted">No matches.</p>'; }
/* @garment — makes a customer the owner of a heat-sealed garment, creating its record from the latest visit when there is none, logged */
function hslReassignDo(hsl,cid){ var c=cust(cid); if(!c) return; DB.garments=DB.garments||[];
  var g=DB.garments.find(function(x){return x.hsl===hsl;});
  var hist=_garmentVisits(hsl); var latest=hist.length?hist[0].l:{};
  if(!g){ g={hsl:hsl,desc:latest.desc||'',brand:latest.brand||'',color:latest.color||'',pattern:latest.pattern||'',priceId:latest.priceId||null,follows:[],lastSeen:Date.now()}; DB.garments.push(g); }
  var before=(g.customerId&&cust(g.customerId))?custName(cust(g.customerId)):'(from visit history)';
  g.customerId=cid; g._t=hlcNow();
  saveDB(); closeModal(); logEvent('HSL owner set', hsl+' → '+custName(c)+' (was '+before+') · by '+(empName()||'—')); toast('👤 '+hsl+' now belongs to '+custName(c)); go('admin',{tab:'hsl',hslq:hsl}); }
/* @garment @admin @render — Admin → HSL */
function adminHslLog(){ if(!can('reports')){ denyMsg(); return ''; } var log=(DB.hslLog||[]).slice().reverse();
  var q=(state.params.hslq||'').trim();
  var h='<h2 style="margin:0 0 4px">🏷️ HSL Manager</h2>';
  h+='<p class="help">A garment\'s heat-seal (HSL) is its permanent ID. Scan or type one to <b>fix its tag number</b> or <b>set who it belongs to</b>. Every change lands in the log below + the activity trail.</p>';
  h+='<div class="row" style="gap:8px;flex-wrap:wrap"><input id="hslmq" placeholder="🔎 scan / type a heat-seal (8 digits)" value="'+esc(q)+'" onkeydown="if(event.key===\'Enter\')hslMgrFind()" style="max-width:280px" autofocus><button class="btn" onclick="hslMgrFind()">Look up</button></div>';
  if(q){
    var hist=_garmentVisits(q); var g=(DB.garments||[]).find(function(x){return x.hsl===q;});
    if(!hist.length && !g){ h+='<p class="muted" style="margin-top:8px">No garment found with heat-seal <b>'+esc(q)+'</b>. (Tags are created when a piece is detailed.)</p>'; }
    else { var owner=garmentOwner(q); var latest=hist.length?hist[0].l:(g||{}); var pi=(latest.priceId||g&&g.priceId)?priceItem(latest.priceId||g.priceId):null;
      h+='<div class="panel" style="margin-top:10px"><div style="font-size:18px;font-weight:800">🏷️ '+esc(q)+'</div>'+
        '<p style="margin:4px 0">'+esc([latest.color||'',latest.pattern||'',(pi?(prefsM.typedName(latest,pi)||pi.name):'')].filter(Boolean).join(' ')||latest.desc||(g&&g.desc)||'(no description)')+' · '+hist.length+' visit'+(hist.length===1?'':'s')+'</p>'+
        '<p style="margin:4px 0">👤 Belongs to: '+(owner?('<b style="color:var(--blue);cursor:pointer" onclick="customerCard(\''+owner.id+'\')">'+esc(custName(owner))+' ▸</b>'+((g&&g.customerId)?'':' <span class="muted" style="font-size:12px">(from visit history — not set)</span>')):'<span class="muted">unknown</span>')+'</p>'+
        '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn" onclick="go(\'garment\',{hsl:'+jsArg(q)+'})">👕 Garment card</button><button class="btn" onclick="hslRetagAsk('+jsArg(q)+')">✏️ Change tag #</button><button class="btn green" onclick="hslReassignAsk('+jsArg(q)+')">👤 Reassign owner</button></div></div>'; }
  }
  h+='<h3 style="margin-top:16px">Change log ('+log.length+')</h3>';
  if(!log.length){ h+='<p class="muted">No HSL changes recorded yet.</p>'; return h; }
  h+='<table><tr><th>When</th><th>Order</th><th>Old seal</th><th>New seal</th><th>Item</th><th>By</th><th>Station</th></tr>';
  log.slice(0,300).forEach(function(x){ h+='<tr><td>'+new Date(x.ts).toLocaleString([],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})+'</td><td><b>'+esc(x.orderNum||'')+'</b></td><td>'+esc(x.old||'')+'</td><td><b>'+esc(x.new||'')+'</b></td><td>'+esc(x.desc||'')+'</td><td>'+esc(x.by||'')+'</td><td>'+esc(x.ws||'')+'</td></tr>'; });
  h+='</table>'; return h; }
  return { adminHslLog: adminHslLog, hslMgrFind: hslMgrFind, hslRetagAsk: hslRetagAsk, hslRetagDo: hslRetagDo, hslReassignAsk: hslReassignAsk, hslReassignSearch: hslReassignSearch, hslReassignDo: hslReassignDo, garmentOwner: garmentOwner };
}
const searchM = require('./search');
const prefsM = require('./prefs');
/* @garment @log @fold */
function logOf(events, orders) {
  const num = Object.create(null); (orders || []).forEach(function (o) { num[o.id] = o.number; });
  return (events || []).filter(function (e) { return e && e.type === 'order.retagged'; }).map(function (e) { const p = e.payload || {};
    return { ts: (Number.isInteger(p.happenedAt) && p.happenedAt > 0) ? p.happenedAt : e.at, orderId: p.orderId, orderNum: p.orderNum || num[p.orderId] || '', old: p.old, new: p.new, desc: p.desc || '', by: p.by || '', ws: p.ws || '', store: p.store == null ? null : p.store }; })
    .sort(function (a, b) { return a.ts - b.ts; });
}
/* @garment @fact @port */
function kitFor(v, ctx) {
  const c0 = ctx || {}, byH = (v.garments && v.garments.byHsl) || new Map();
  const DB = { customers: (v.customers || []).map(function (c) { return searchM.v1SearchCust(c, v.money); }),
    orders: (v.orders || []).map(function (o) { return searchM.v1SearchOrder(o, v.money); }),
    garments: Array.from(byH.values()).map(searchM.v1Garment),
    prices: ((v.pricebook && v.pricebook.items) || []).map(function (i) { return { id: i.itemId, name: i.name, askPrice: !!i.askPrice }; }) };
  DB.hslLog = logOf(c0.events ? c0.events() : [], DB.orders);
  const was = new Map(); DB.garments.forEach(function (g) { was.set(g, { hsl: g.hsl, customerId: g.customerId }); });
  let logAt = DB.hslLog.length;
  const S = function (x, n) { return String(x == null ? '' : x).slice(0, n); };
  const changes = function () {
    const out = [];
    DB.hslLog.slice(logAt).forEach(function (r) { const p = { orderId: S(r.orderId, 64), old: S(r.old, 16), new: S(r.new, 16), orderNum: S(r.orderNum, 40) };
      if (r.desc) p.desc = S(r.desc, 200); if (r.by) p.by = S(r.by, 80); if (r.ws) p.ws = S(r.ws, 80); if (r.store != null && r.store !== '') p.store = S(r.store, 8);
      out.push({ type: 'order.retagged', key: p.orderId, payload: p }); });
    logAt = DB.hslLog.length;
    DB.garments.forEach(function (g) { const w = was.get(g);
      if (w && w.hsl !== g.hsl) out.push({ type: 'garment.retagged', key: g.hsl, payload: { old: w.hsl, new: g.hsl } });
      if (!w || (w.customerId || null) !== (g.customerId || null)) {
        const base = byH.get(w ? w.hsl : g.hsl) || {}, p = { hsl: S(g.hsl, 16) };
        [['desc', 200], ['brand', 80], ['color', 80], ['pattern', 80], ['priceId', 64]].forEach(function (f) { const x = base[f[0]] != null ? base[f[0]] : g[f[0]]; if (x) p[f[0]] = S(x, f[1]); });
        if (base.follows && base.follows.length) p.follows = JSON.parse(JSON.stringify(base.follows)); if (base.prefOff && base.prefOff.length) p.prefOff = base.prefOff.slice();
        if (g.customerId) p.custId = S(g.customerId, 64);
        out.push({ type: 'garment.set', key: p.hsl, payload: p }); }
      was.set(g, { hsl: g.hsl, customerId: g.customerId }); });
    return out;
  };
  const k = kit({ DB: DB, state: { params: { hslq: c0.hslq || '' } }, window: c0.window, document: c0.document, modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, go: c0.go,
    customerCard: c0.customerCard, detailLine: c0.detailLine, can: c0.can, denyMsg: c0.denyMsg, empName: c0.empName, wsName: c0.wsName,
    saveDB: function () { const f = changes(); if (f.length && c0.done) c0.done(f); } });
  k.DB = DB; k.changes = changes;
  return k;
}
module.exports = { kit: kit, kitFor: kitFor, logOf: logOf };
