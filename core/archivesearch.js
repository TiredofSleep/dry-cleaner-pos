'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @archive @port */
function kit(env) {
  var DB = env.DB, SYNC = env.SYNC, hubKey = env.hubKey, fetch = env.fetch, Promise = env.Promise, window = env.window, modal = env.modal, closeModal = env.closeModal, toast = env.toast, isOwner = env.isOwner, can = env.can, searchCustList = env.searchCustList, order = env.order, routeOrder = env.routeOrder, hlcNow = env.hlcNow, logEvent = env.logEvent, saveDB = env.saveDB;
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @render */
function rowClose(label){ return '<div class="row end"><button class="btn" onclick="closeModal()">'+(label||'Close')+'</button></div>'; }
/* @customer */
function cust(id){
  var c=DB.customers.find(x=>x.id==id);
  if(c && c.mergedInto && c.mergedInto!==id){ var k=DB.customers.find(x=>x.id==c.mergedInto); if(k) return k; }
  return c;
}
/* @customer — a customer's name as a list shows it */
function custListLabel(c){ if(!c) return ''; if(c.isBusiness&&(c.business||'').trim()){ var nm=((c.first||'')+' '+(c.last||'')).trim(); return c.business.trim()+(nm?' — '+nm:''); } return (c.last||'')+', '+(c.first||''); }
/* @archive @order @hub */
function archiveSearch(q){ q=String(q||'').trim(); if(!(typeof SYNC!=='undefined'&&SYNC.apiBase)){ toast('The archive lives on the hub — this station is not connected'); return; }
  modal('<h2>🗄 The archive</h2><p class="muted">Looking…</p>');
  var calls=[], seen={}, H={'x-dcpos-key':hubKey()};
  if(/^[\d-]{3,}$/.test(q)) calls.push(fetch(SYNC.apiBase+'/api/archive/find?number='+encodeURIComponent(q),{headers:H}).then(function(r){return r.json();}));
  (searchCustList(q)||[]).slice(0,5).forEach(function(c){
    var endsAtC=function(x){ var k=x, n=0; while(k && k.mergedInto && k.mergedInto!==k.id && n<5){ if(k.mergedInto===c.id) return true; var to=k.mergedInto; k=DB.customers.find(function(y){ return y.id==to; }); n++; } return false; };
    [c.id].concat(DB.customers.filter(function(x){ return x.id!==c.id && endsAtC(x); }).map(function(x){ return x.id; })).forEach(function(id){
      calls.push(fetch(SYNC.apiBase+'/api/archive/find?cid='+encodeURIComponent(id),{headers:H}).then(function(r){return r.json();})); }); });
  if(!calls.length){ modal('<h2>🗄 The archive</h2><p class="muted">Type an order number or a customer name first.</p>'+rowClose()); return; }
  Promise.all(calls).then(function(rs){ var list=[]; rs.forEach(function(j){ ((j&&j.orders)||[]).forEach(function(o){ if(o&&o.id&&!seen[o.id]){ seen[o.id]=1; list.push(o); } }); });
    if(!list.length){ modal('<h2>🗄 The archive</h2><p class="muted">Nothing retired matches “'+esc(q)+'”. (Orders are retired a year after they are settled.)</p>'+rowClose()); return; }
    list.sort(function(a,b){ return (b.createdAt||0)-(a.createdAt||0); });
    var h='<h2>🗄 The archive — '+list.length+' retired order(s)</h2><p class="muted">Kept forever on the hub. Pulling one back makes it a live order on every station again.</p>';
    window.__archFound={}; list.forEach(function(o){ window.__archFound[o.id]=o; var c=cust(o.customerId);
      h+='<div class="list-item"><div style="flex:1"><b>'+esc(o.number||o.id)+'</b> · '+esc(o.status||'')+' · '+(c?esc(custListLabel(c)):'<span class="muted">(customer no longer on file)</span>')+'<br><span class="muted">'+esc(new Date(o.createdAt||0).toLocaleDateString())+' · '+((o.lines||[]).length)+' piece(s)</span></div>'+
        ((isOwner()||can('reports'))?'<button class="btn" onclick="archiveRestore('+jsArg(o.id)+')">↩ Pull back</button>':'')+'</div>'; });
    modal(h+rowClose()); }).catch(function(){ modal('<h2>🗄 The archive</h2><p class="muted">Could not reach the hub — try again in a moment.</p>'+rowClose()); }); }
/* @archive @order */
function archiveRestore(id){ var o=(window.__archFound||{})[id]; if(!o) return;
  if(order(id)){ toast('That order is already live'); closeModal(); routeOrder(id); return; }
  o._t=hlcNow(); o.archiveHold=Date.now(); delete o._seq;
  DB.orders.push(o); logEvent('Order restored from archive', (o.number||id)+' pulled back into the shop');
  saveDB(); closeModal(); toast('↩ '+(o.number||id)+' is a live order again'); routeOrder(id); }
/* @archive @hub — the hub's /api/archive/find door */
function findArch(qq, aidx, readArch){
      const num = String(qq.get('number') || '').trim(), cid = String(qq.get('cid') || '').trim();
      const hits = [];
      if (num || cid) for (const id in aidx) { const e = aidx[id];
        if ((num && String(e.num || '').indexOf(num) === 0) || (cid && e.cid === cid)) { hits.push(id); if (hits.length >= 25) break; } }
      return { ok:true, orders: hits.map(readArch).filter(Boolean) };
}
  return { archiveSearch: archiveSearch, archiveRestore: archiveRestore, findArch: findArch, esc: esc, rowClose: rowClose, cust: cust, custListLabel: custListLabel };
}
const printM = require('./print'), textsM = require('./texts');
/* @archive @order @port */
function archOrder(o) { const x = printM.v1Order(o); x.status = textsM.v1Status(o); x.createdAt = o.receivedAt || 0; return x; }
/* @archive @customer @port */
function archCust(c) { const x = textsM.v1CustFull(c); if (c.mergedInto) x.mergedInto = c.mergedInto; return x; }
/* @archive @port — a promise already settled */
function settled(ok, v) {
  return { then: function (f, r) { const h = ok ? f : r; if (typeof h !== 'function') return this; try { const x = h(v); return x && typeof x.then === 'function' ? x : settled(true, x); } catch (e) { return settled(false, e); } },
    catch: function (r) { return this.then(null, r); } };
}
/* @archive @port */
const SETTLED = { all: function (list) { const out = []; let bad = null, failed = false;
  (list || []).forEach(function (p, i) { if (failed) return; if (p && typeof p.then === 'function') p.then(function (x) { out[i] = x; }, function (e) { failed = true; bad = e; }); else out[i] = p; });
  return failed ? settled(false, bad) : settled(true, out); } };
/* @archive @order @customer */
function kitFor(full, ctx) {
  ctx = ctx || {};
  const fn = function (f, dflt) { return typeof f === 'function' ? f : dflt; }, none = function () {}, no = function () { return false; };
  const aidx = {}, held = Object.create(null), ever = [];
  ((full && full.orders) || []).forEach(function (o, i) { if (o && o.id && (o.archived || o.archFirst) && !held[o.id]) { held[o.id] = o; ever.push({ o: o, at: o.archFirst ? o.archFirst.at : (o.archived.at || 0), n: o.archFirst ? o.archFirst.n : Infinity, i: i }); } });
  ever.sort(function (a, b) { return (a.at - b.at) || (a.n === b.n ? 0 : a.n < b.n ? -1 : 1) || (a.i - b.i); }).forEach(function (x) { aidx[x.o.id] = { num: x.o.number, cid: x.o.custId }; });
  const readArch = function (id) { const o = held[id]; return o ? archOrder(o) : null; };
  const SYNC = { apiBase: 'v2' }, DB = { orders: [], customers: ((full && full.customers) || []).map(archCust) }, noted = [];
  let k = null;
  const door = function (url) {
    const u = String(url || ''), p = u.indexOf(SYNC.apiBase) === 0 ? u.slice(SYNC.apiBase.length) : u;
    if (p.indexOf('/api/archive/find?') !== 0) return settled(false, new Error('unknown archive door'));
    const j = k.findArch(new URLSearchParams(p.slice(p.indexOf('?') + 1)), aidx, readArch);
    return settled(true, { ok: true, status: 200, json: function () { return j; } });
  };
  k = kit({ DB: DB, SYNC: SYNC, hubKey: function () { return ''; }, fetch: door, Promise: SETTLED, window: ctx.window || {},
    modal: fn(ctx.modal, none), closeModal: fn(ctx.closeModal, none), toast: fn(ctx.toast, none), isOwner: fn(ctx.isOwner, no), can: fn(ctx.can, no),
    searchCustList: fn(ctx.searchCustList, function () { return []; }), order: function (id) { return fn(ctx.live, no)(id) ? { id: id } : null; }, routeOrder: fn(ctx.routeOrder, none),
    hlcNow: function () { return Date.now(); },
    logEvent: function (type, detail) { noted.push({ type: String(type || '').slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }); },
    saveDB: function () {
      const facts = DB.orders.splice(0).map(function (o) { const p = { orderId: o.id, reason: 'pulled back from the archive' }; if (Number.isInteger(o.archiveHold)) p.hold = o.archiveHold; return { type: 'order.unarchived', key: o.id, payload: p }; })
        .concat(noted.splice(0).map(function (n) { return { type: 'audit.noted', key: 'noted', payload: n }; }));
      if (facts.length) fn(ctx.onSave, none)(facts);
    } });
  const mayPull = function () { return !!(fn(ctx.isOwner, no)() || fn(ctx.can, no)('reports')); };
  return { archiveSearch: k.archiveSearch, archiveRestore: function (id) { if (!mayPull()) { fn(ctx.toast, none)('🔒 Not allowed for your role'); return; } return k.archiveRestore(id); },
    find: function (number, cid) { const qq = new URLSearchParams(); if (number) qq.set('number', number); if (cid) qq.set('cid', cid); return k.findArch(qq, aidx, readArch).orders; },
    door: door, aidx: aidx, mayPull: mayPull, kit: k };
}
module.exports = { kit: kit, kitFor: kitFor, archOrder: archOrder, archCust: archCust, settled: settled };
