'use strict';
function kit(env) {
  var S = env.S, DB = env.DB, state = env.state || { params: {}, screen: 'route' }, window = env.window || {}, document = env.document, localStorage = env.localStorage, SYNC = env.SYNC || {}, hubKey = env.hubKey || function () { return ''; }, fetch = env.fetch, toast = env.toast || function () {}, go = env.go || function () {}, uid = env.uid || function () { return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }, empName = env.empName || function () { return ''; }, routeChanged = env.routeChanged || function () {}, saveDB = env.saveDB || function () {}, hlcNow = function () { return 0; }, loadMessages = env.loadMessages || function () {};
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @portal @pickup — keeps the last list the hub gave */
function pickInboxRemember(reqs){ try{ localStorage.setItem('dcpos_pickcache',JSON.stringify({at:Date.now(),reqs:reqs||[]})); }catch(e){} }
/* @portal @pickup — the last known list for the warning, or nothing when it was empty */
function pickInboxLast(){ try{ var s=localStorage.getItem('dcpos_pickcache'); var j=s?JSON.parse(s):null; return (j&&j.reqs&&j.reqs.length)?j:null; }catch(e){ return null; } }
/* @portal @pickup — ⚠️ say the pickup inbox FAILED rather than showing an empty list */
function pickInboxWarn(box,msg){ if(!box) return; var last=pickInboxLast(), reqs=(last&&last.reqs)||[];
  window.__pickCache={}; reqs.forEach(function(p){ window.__pickCache[p.id]=p; });
  var h='<div style="background:#fdeaea;border:1px solid #e0a0a0;border-radius:6px;padding:9px 11px"><b>⚠ Couldn’t check online pickup requests</b> <button class="back" onclick="loadPickupInbox()">↻ Retry</button><br><span class="muted">'+esc(msg||'no hub')+'</span></div>';
  if(reqs.length){ h+='<h3 style="margin-top:10px">🌐 Last known requests ('+reqs.length+') <span class="pill" style="background:#e8a13a;color:#fff">may be out of date</span></h3><p class="help">Checked '+new Date(last.at).toLocaleString()+'.</p>';
    reqs.forEach(function(p){ h+='<div class="list-item"><div><b>'+esc(p.name||'')+'</b> <span class="muted">'+fmtPhone(p.phone||'')+'</span>'+(p.address?'<br><span class="muted">📍 '+esc(p.address)+'</span>':'')+(p.notes?'<br><span class="muted">📝 '+esc(p.notes)+'</span>':'')+'</div><div style="white-space:nowrap"><button class="btn green" onclick="acceptPickup(\''+p.id+'\')">＋ Add to route</button></div></div>'; }); }
  box.innerHTML=h; box.style.display=''; }
/* @storage — fetch the website pickup queue into the panel - an error WARNS and keeps the last list, because an empty inbox and a broken one must never look alike */
function loadPickupInbox(){ var box=document.getElementById('pickupInbox'); if(!box) return; if(!(typeof SYNC!=='undefined' && SYNC.apiBase)){ pickInboxWarn(box,'this device is not connected to the hub'); return; }
  fetch(SYNC.apiBase+'/api/pickup',{headers:{'x-dcpos-key':hubKey()}}).then(function(r){ return r.json(); }).then(function(j){
    if(j&&j.ok===false){ pickInboxWarn(box,j.error||'hub error'); return; }
    var reqs=(j&&j.requests)||[]; window.__pickCache={}; reqs.forEach(function(p){ window.__pickCache[p.id]=p; }); pickInboxRemember(reqs);
    if(!reqs.length){ box.style.display='none'; box.innerHTML=''; return; }
    var html='<h3>🌐 Online pickup requests ('+reqs.length+') <span class="pill ready">new</span></h3><p class="help">Submitted from the website — add to a route (finds an existing customer by phone, or makes a new one) or dismiss.</p>';
    reqs.forEach(function(p){ html+='<div class="list-item"><div><b>'+esc(p.name||'')+'</b> <span class="muted">'+fmtPhone(p.phone||'')+'</span>'+(p.address?'<br><span class="muted">📍 '+esc(p.address)+'</span>':'')+(p.day?'<br><span class="muted">📅 '+esc(p.day)+'</span>':'')+(p.notes?'<br><span class="muted">📝 '+esc(p.notes)+'</span>':'')+'<br><span class="muted" style="font-size:11px">'+new Date(p.ts).toLocaleString()+'</span></div><div style="white-space:nowrap"><button class="btn green" onclick="acceptPickup(\''+p.id+'\')">＋ Add to route</button> <button class="back" onclick="dismissPickup(\''+p.id+'\')">Dismiss</button></div></div>'; });
    box.innerHTML=html; box.style.display='';
  }).catch(function(e){ pickInboxWarn(box,(e&&e.message)||'no hub — check the signal'); });
}
/* @pickup @delivery — marks a request handled at the hub under the person's name */
function pickupResolve(id){ if(!(typeof SYNC!=='undefined' && SYNC.apiBase)) return Promise.resolve(); return fetch(SYNC.apiBase+'/api/pickup/resolve',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey()},body:JSON.stringify({id:id,by:empName()||''})}).then(function(r){ return r.json(); }).catch(function(){}); }
/* @route — dismisses a request without adding anyone */
function dismissPickup(id){ pickupResolve(id).then(function(){ toast('Request dismissed'); refreshPickupViews(); }); }
/* @portal @pickup @route — accept a website pickup request onto a route day */
function acceptPickup(id){ var p=(window.__pickCache||{})[id]; if(!p){ toast('Request not found — refresh'); return; }
  var p10=String(p.phone||'').replace(/\D/g,'').slice(-10);
  var c=DB.customers.filter(function(x){ return pickHolds(x, p10, p.name); })[0];
  var routes=(S().routes&&S().routes.length)?S().routes:[SHOP.ROUTE.name]; var sel=(state.params&&state.params.route)||routes[0];
  var note=[]; if(p.day) note.push('wants: '+p.day); if(p.notes) note.push(p.notes); note=note.join(' · ');
  if(c){ c.needsPickup=true; if(!c.route) c.route=sel; if(p.address&&!c.address) c.address=p.address; if(note) c.routeNotes=(c.routeNotes?c.routeNotes+' · ':'')+note; c._t=hlcNow(); }
  else { var nm=String(p.name||'').trim().split(/\s+/); var first=nm.shift()||(p.name||'Customer'); var last=nm.join(' ');
    c={id:uid(),first:first,last:last,phone:String(p.phone||'').replace(/\D/g,''),email:'',mainStore:state.store||null,prefs:{starch:'Light',pants:'Dry-press all',spotting:'Always call'},reminder:'',isAccount:false,balance:0,credit:0,route:sel,address:(p.address||''),routeNotes:note,needsPickup:true,noRushCharge:false,stop:0,alwaysPickup:false,createdAt:Date.now()};
    DB.customers.push(c); }
  routeChanged(); saveDB(); pickupResolve(id).then(function(){ toast('✓ Added '+((c.first||'')+' '+(c.last||'')).trim()+' to '+sel); var cur=state.screen||'route'; go(cur,(cur==='route'||cur==='driver')?{route:sel}:(state.params||{})); });
}
/* @portal @pickup — redraws whichever pickup list is on the screen after a change */
function refreshPickupViews(){ if(document.getElementById('msgInbox')) loadMessages(); else if(document.getElementById('pickupInbox')) loadPickupInbox(); }
  return { esc: esc, fmtPhone: fmtPhone, pickInboxRemember: pickInboxRemember, pickInboxLast: pickInboxLast, pickInboxWarn: pickInboxWarn, loadPickupInbox: loadPickupInbox, pickupResolve: pickupResolve, dismissPickup: dismissPickup, acceptPickup: acceptPickup, refreshPickupViews: refreshPickupViews };
}
const SHOP = require('./shop');
const printM = require('./print');
/* @pickup @sync — how long a good sync counts as a check */
const PICK_STALE_MS = 2 * 60000;
/* @pickup @portal */
function openRequests(inbox) {
  return ((inbox && typeof inbox.open === 'function') ? inbox.open('request') : []).slice(-200).reverse().map(function (p) {
    const x = { id: p.id, ts: p.ts, name: p.name || '', phone: p.phone || '' }; if (p.address) x.address = p.address; if (p.day) x.day = p.day; if (p.notes) x.notes = p.notes; return x; });
}
/* @pickup @sync — refuses to call a failed, stale or never-run sync an answer */
function hubAnswer(inbox, sync, now) {
  const sy = sync || {};
  if (sy.err) return { err: String(sy.err) };
  if (!sy.at) return { err: 'this tablet has not heard from the hub yet' };
  if (now - sy.at > PICK_STALE_MS) return { err: 'no answer from the hub since ' + new Date(sy.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) };
  return { requests: openRequests(inbox) };
}
const PICK_FIELDS = ['needsPickup', 'route', 'address', 'routeNotes'];
const custAggM = require('../aggregates/customers');
/* @pickup @customer */
function pickHolds(x, p10, name) {
  const d = function (n) { return String(n || '').replace(/\D/g, '').slice(-10); };
  p10 = String(p10 || ''); if (!x || p10.length < 7) return false;
  const nm = String(name || '').trim().split(/\s+/), who = custAggM.twinName({ first: nm[0] || '', last: nm.slice(1).join(' ') });
  const theirs = !!who && custAggM.twinName(x) === who;
  if (d(x.phone) === p10 && (p10.length >= 10 || theirs)) return true;
  return theirs && (x.phones || []).some(function (q) { return d(q && q.number) === p10; });
}
/* @pickup @customer */
function holdersOf(customers, phone, name) {
  const p10 = String(phone || '').replace(/\D/g, '').slice(-10);
  return (customers || []).filter(function (c) { return c && !c.retired && !c.mergedInto && pickHolds(v1PickCust(c), p10, name); });
}
/* @customer @route */
function v1PickCust(c) { const x = printM.v1Cust(c); x.phones = (c.phones || []).map(function (p) { return { number: String((p && p.number) || '') }; });     x.address = c.address || ''; x.routeNotes = c.routeNotes || ''; x.needsPickup = !!c.needsPickup; x.mainStore = c.store == null ? null : c.store; return x; }
/* @pickup @route @customer @fact */
function kitFor(customers, inbox, ui) {
  const u = ui || {}, now = u.now || Date.now, sync = function () { return (u.sync && u.sync()) || {}; };
  const cs = (customers || []).filter(function (c) { return c && !c.retired; }).map(v1PickCust), snap = Object.create(null); let n0 = cs.length;
  const pick = function (c) { const o = {}; PICK_FIELDS.forEach(function (f2) { o[f2] = c[f2] == null ? '' : c[f2]; }); return o; };
  cs.forEach(function (c) { snap[c.id] = JSON.stringify(pick(c)); });
  const DBv = { customers: cs }; let refused = false;
  const cut = function (v, n) { return String(v == null ? '' : v).slice(0, n); };
  const saveDB = function () { const facts = [];
    cs.slice(0, n0).forEach(function (c) { const now2 = pick(c), was = JSON.parse(snap[c.id]), set = {}; PICK_FIELDS.forEach(function (f2) { if (now2[f2] === was[f2]) return; set[f2] = f2 === 'needsPickup' ? !!now2[f2] : cut(now2[f2], f2 === 'routeNotes' ? 500 : f2 === 'route' ? 60 : 200); });
      snap[c.id] = JSON.stringify(now2); if (Object.keys(set).length) facts.push({ type: 'customer.edited', key: c.id, payload: { custId: c.id, set: set } }); });
    cs.slice(n0).forEach(function (c) { const pl = { custId: c.id, first: cut(c.first, 60), last: cut(c.last, 60), route: cut(c.route, 60), needsPickup: true }, d = String(c.phone || '').replace(/\D/g, '');
      if (d.length >= 7 && d.length <= 15) pl.phones = [{ number: d, primary: true, text: true }]; if (c.mainStore != null && c.mainStore !== '') pl.store = String(c.mainStore);
      if (c.address) pl.address = cut(c.address, 200); if (c.routeNotes) pl.routeNotes = cut(c.routeNotes, 500);
      const pr = {}; ['starch', 'pants', 'spotting'].forEach(function (f2) { const pv = String((c.prefs || {})[f2] || '').trim(); if (pv) pr[f2] = pv.slice(0, 60); }); if (Object.keys(pr).length) pl.prefs = pr;
      facts.push({ type: 'customer.created', key: c.id, payload: pl }); snap[c.id] = JSON.stringify(pick(c)); });
    n0 = cs.length; if (facts.length && u.onSave && u.onSave(facts) === false) refused = true; };
  const fetchV2 = function (url, opts) {
    if (/\/api\/pickup\/resolve$/.test(url)) {
      if (refused) return Promise.reject(new Error('the customer was not saved — the request stays open'));
      const b = JSON.parse((opts && opts.body) || '{}'), pl = { id: String(b.id || ''), kind: 'request' }; if (b.by) pl.by = String(b.by).slice(0, 60);
      const ok = !!(u.onSave && u.onSave([{ type: 'inbox.resolved', key: pl.id, payload: pl }]) !== false);
      return Promise.resolve({ json: function () { return ok ? { ok: true } : { ok: false, error: 'not recorded' }; } });
    }
    const a = hubAnswer(inbox, sync(), now());
    return a.err ? Promise.reject(new Error(a.err)) : Promise.resolve({ json: function () { return { ok: true, requests: a.requests }; } });
  };
  const lsV2 = { getItem: function (key) { return key === 'dcpos_pickcache' ? JSON.stringify({ at: sync().at || now(), reqs: openRequests(inbox) }) : null; }, setItem: function () {}, removeItem: function () {} };
  const W = u.window || {};
  const k = kit({ S: function () { return { routes: (u.routes || []).slice() }; }, DB: DBv, state: u.state || { params: {}, screen: 'route' }, window: W, document: u.document,
    localStorage: lsV2, SYNC: { apiBase: sync().paired ? 'v2' : '' }, fetch: fetchV2, toast: u.toast, go: u.go, uid: u.uid, empName: u.empName, saveDB: saveDB, loadMessages: u.loadMessages });
  k.hubAnswer = function () { return hubAnswer(inbox, sync(), now()); };
  const accept0 = k.acceptPickup;
  /* @pickup @customer @route */
  k.acceptPickup = function (id) { const p = (W.__pickCache || {})[id], p10 = p ? String(p.phone || '').replace(/\D/g, '').slice(-10) : '';
    const same = p ? cs.filter(function (x) { return pickHolds(x, p10, p.name); }) : [];
    if (same.length > 1) { (u.toast || function () {})('⚠ ' + same.length + ' customers share ' + k.fmtPhone(p10) + ' — open the right one on the route (👥 Everyone) and add the pickup there. The request stays open.'); return false; }
    accept0(id); return true; };
  return k;
}
module.exports = { kit: kit, kitFor: kitFor, hubAnswer: hubAnswer, openRequests: openRequests, holdersOf: holdersOf, PICK_STALE_MS: PICK_STALE_MS };
