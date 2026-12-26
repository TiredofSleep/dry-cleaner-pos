'use strict';
function kit(env) {
  var SYNC = env.SYNC || {}, posDormant = env.posDormant || function () { return false; }, order = env.order || function () { return null; }, fetch = env.fetch || function () { return Promise.reject(new Error('no hub')); },
    syncDev = env.syncDev || function () { return ''; }, hubKey = env.hubKey || function () { return ''; }, wsName = env.wsName || function () { return ''; }, syncPush = env.syncPush || function () {},
    trailAdd = env.trailAdd || function () {}, window = env.window || {}, setTimeout = env.setTimeout || function () {}, state = env.state || { screen: 'home', params: {} }, render = env.render || function () {},
    cust = env.cust || function () { return null; };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @customer — the same name sorted for a list—and the reason a business is no longer printed as a bare comma */
function custListLabel(c){ if(!c) return ''; if(c.isBusiness&&(c.business||'').trim()){ var nm=((c.first||'')+' '+(c.last||'')).trim(); return c.business.trim()+(nm?' — '+nm:''); } return (c.last||'')+', '+(c.first||''); }
var RESV_SCREENS=['quickform','detail','pickup','routeConfirm','arcollect'];
/* @sync — is the customer reservation live right now */
function resvOn(){ try{ return !!(typeof SYNC!=='undefined' && SYNC.on && SYNC.apiBase && !posDormant()); }catch(e){ return false; } }
/* @sync @screen — which customer is THIS screen transacting? null = not a reservation screen */
function screenCust(screen,params){ try{ if(RESV_SCREENS.indexOf(screen)<0) return null; params=params||{};
  if(params.cid) return params.cid; if(params.customerId) return params.customerId;
  var oid=params.orderId||params.oid; if(oid){ var o=order(oid); if(o&&o.customerId) return o.customerId; } return null; }catch(e){ return null; } }
/* @sync — one POST to /api/reserve */
function resvPost(cid,action,cb){ if(!resvOn()){ if(cb) cb({ok:true,mine:true}); return; }
  try{ fetch(SYNC.apiBase+'/api/reserve',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-device':syncDev(),'x-dcpos-key':hubKey()},body:JSON.stringify({cid:cid,action:action,name:wsName()})})
    .then(function(r){ return r.json(); }).then(function(j){ if(cb) cb(j||{ok:true,mine:true}); })
    .catch(function(){ if(cb) cb({ok:true,mine:true}); }); }
  catch(e){ if(cb) cb({ok:true,mine:true}); } }
/* @sync — leaving a customer */
function resvLeave(cid){ try{
  if(!resvOn()) return;
  if(!SYNC.localDirty){ resvPost(cid,'release',null); return; }
  try{ syncPush(); }catch(e){}
  try{ resvPost(cid,'renew',null); }catch(e){}
  try{ trailAdd('reserve-push','posted the last transaction; holding this customer until the hub confirms it landed',{cid:cid}); }catch(e){}
  window.__resvDrain=window.__resvDrain||{}; window.__resvDrain[cid]={at:Date.now()};
  resvConfirmRelease(cid);
}catch(e){ try{ resvPost(cid,'release',null); }catch(_e){} } }
/* @sync — the confirmation double-check, in the background */
function resvConfirmRelease(cid){ try{
  var d=window.__resvDrain&&window.__resvDrain[cid]; if(!d) return;
  if(!SYNC.localDirty && SYNC.status==='ok' && !SYNC.pushing){
    delete window.__resvDrain[cid]; resvPost(cid,'release',null);
    try{ trailAdd('reserve-confirmed','the hub confirmed the transaction — hold released, customer handed off clean',{cid:cid}); }catch(e){} return; }
  if(Date.now()-d.at>15000){
    delete window.__resvDrain[cid]; resvPost(cid,'release',null);
    try{ trailAdd('reserve-release','pushed but the hub did not confirm in time — released; the work keeps retrying',{cid:cid}); }catch(e){} return; }
  setTimeout(function(){ resvConfirmRelease(cid); },400);
}catch(e){ try{ resvPost(cid,'release',null); }catch(_e){} } }
/* @sync @screen — called from go() on EVERY real navigation */
function resvReconcile(screen,params){ try{
  if(!resvOn()){ window.__resv=null; return; }
  var incoming=screenCust(screen,params); var cur=window.__resv;
  if(cur && cur.cid!==incoming){ resvLeave(cur.cid); window.__resv=null; }
  if(incoming && (!window.__resv || window.__resv.cid!==incoming)){
    window.__resv={cid:incoming,state:'mine'}; window.__resvRenewAt=Date.now();
    resvPost(incoming,'take',function(j){ if(!window.__resv||window.__resv.cid!==incoming) return;
      if(j&&j.mine){ window.__resv={cid:incoming,state:'mine'}; window.__resvRenewAt=Date.now(); }
      else if(j){ window.__resv={cid:incoming,state:'blocked',by:j.by||'another station'}; if(screenCust(state.screen,state.params)===incoming){ try{ render(); }catch(e){} } }
    });
  }
}catch(e){} }
/* @sync @screen — the WAIT panel, drawn IN PLACE of a transaction screen the moment its customer is held elsewhere */
function resvGateHtml(){ try{ var r=window.__resv; if(!r||r.state!=='blocked') return '';
  if(screenCust(state.screen,state.params)!==r.cid) return '';
  var c=cust(r.cid)||{}, who=r.by||'another station';
  return '<div class="panel" style="margin:18px;text-align:center"><div style="font-size:44px">🔒</div>'
    +'<h2>'+esc(custListLabel(c)||'This customer')+' is in use</h2>'
    +'<p class="muted" style="max-width:390px;margin:0 auto 6px">Another station (<b>'+esc(who)+'</b>) is working this customer right now. To keep their transaction from being disturbed, please <b>wait</b> — this opens the moment they finish.</p>'
    +'<p class="muted" style="font-size:12px;margin:0 auto 12px">It clears on its own if that station steps away.</p>'
    +'<div class="row" style="justify-content:center;gap:8px"><button class="btn green" onclick="go(\'home\')">🏠 Home</button><button class="btn" onclick="resvRetryNow()">↻ Try again</button></div></div>'; }catch(e){ return ''; } }
/* @sync @screen — the WAIT panel's "Try again" button */
function resvRetryNow(){ window.__resvRetryAt=0; try{ resvTick(); }catch(e){} }
/* @sync — the only periodic part */
function resvTick(){ try{ if(!window.__resv||!resvOn()) return; var r=window.__resv, now=Date.now();
  if(r.state==='mine'){ if(now-(window.__resvRenewAt||0)>20000){ window.__resvRenewAt=now;
    resvPost(r.cid,'renew',function(j){ if(!window.__resv||window.__resv.cid!==r.cid) return; if(j&&j.mine===false){ window.__resv={cid:r.cid,state:'blocked',by:j.by||'another station'}; if(screenCust(state.screen,state.params)===r.cid){ try{ render(); }catch(e){} } } }); } }
  else if(r.state==='blocked'){ if(now-(window.__resvRetryAt||0)>6000){ window.__resvRetryAt=now;
    resvPost(r.cid,'take',function(j){ if(!window.__resv||window.__resv.cid!==r.cid) return; if(j&&j.mine){ window.__resv={cid:r.cid,state:'mine'}; window.__resvRenewAt=Date.now(); if(screenCust(state.screen,state.params)===r.cid){ try{ render(); }catch(e){} } } else if(j&&j.by){ window.__resv.by=j.by; } }); } }
}catch(e){} }
  return { RESV_SCREENS: RESV_SCREENS, resvOn: resvOn, screenCust: screenCust, resvPost: resvPost, resvLeave: resvLeave, resvConfirmRelease: resvConfirmRelease, resvReconcile: resvReconcile, resvGateHtml: resvGateHtml, resvRetryNow: resvRetryNow, resvTick: resvTick };
}
/* @sync @screen @customer — the hold's kit on this tablet */
function kitFor(ctx) {
  const c = ctx || {}, where = c.where || function () { return { screen: 'home', params: {} }; }, yes = function (f) { return !!(f && f()); };
  const state = {}; Object.defineProperty(state, 'screen', { get: function () { return where().screen; } }); Object.defineProperty(state, 'params', { get: function () { return where().params || {}; } });
  const SYNC = { apiBase: 'hub' };
  Object.defineProperty(SYNC, 'on', { get: function () { return yes(c.on); } }); Object.defineProperty(SYNC, 'localDirty', { get: function () { return yes(c.localDirty); } });
  Object.defineProperty(SYNC, 'pushing', { get: function () { return yes(c.pushing); } }); Object.defineProperty(SYNC, 'status', { get: function () { return yes(c.syncOk) ? 'ok' : 'error'; } });
  const post = c.post || function () { return Promise.reject(new Error('no hub')); };
  const win = c.window || {};
  /* @sync @customer — what one ask heard */
  const heard = function (b, j) {
    if (j && typeof j === 'object' && typeof j.mine === 'boolean') return j;
    const r = win.__resv;
    if (r && r.state === 'blocked' && r.cid === b.cid) return { ok: true, mine: false, by: r.by || 'another station', failOpen: true };
    return { ok: true, mine: true, failOpen: true };
  };
  /* @sync @hub */
  const fetchV2 = function (url, init) {
    let b = {}, p; try { b = JSON.parse((init && init.body) || '{}'); } catch (e) {}
    try { p = post('/v2/reserve', { token: c.token ? c.token() : '', cid: b.cid, action: b.action, name: b.name }); } catch (e) { p = Promise.reject(e); }
    return Promise.resolve(p).then(function (j) { return { json: function () { return heard(b, j); } }; }, function () { return { json: function () { return heard(b, null); } }; });
  };
  const k = kit({ SYNC: SYNC, posDormant: function () { return yes(c.dormant); }, fetch: fetchV2, syncDev: function () { return c.stationId ? c.stationId() : ''; },
    wsName: function () { return c.name ? c.name() : (c.stationId ? c.stationId() : ''); }, syncPush: c.syncNow || function () {}, trailAdd: c.trail || function () {},
    window: win, setTimeout: c.setTimeout || function (f, ms) { return setTimeout(f, ms); }, state: state, render: c.render || function () {},
    order: function (id) { const o = c.orderById ? c.orderById(id) : null; return o ? { id: o.id, customerId: o.custId } : null; }, cust: c.custById || function () { return null; } });
  /* @sync @screen — take or hand off the hold for what the tablet shows now */
  k.sync = function () { const r = win.__resv, w = where(); if (r) delete r.look; k.resvReconcile(w.screen, w.params || {}); };
  const tick = k.resvTick;
  /* @sync @screen @customer */
  k.resvTick = function () { const r = win.__resv; if (r && r.state === 'blocked' && r.look) return; tick(); };
  return k;
}
module.exports = { kit: kit, kitFor: kitFor };
