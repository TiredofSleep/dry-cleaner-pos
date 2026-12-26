'use strict';
function kit(env) {
  var document = env.document, window = env.window || {}, state = env.state || { screen: 'home', params: {} }, SYNC = env.SYNC || {}, toast = env.toast || function () {}, location = env.location || { reload: function () {} }, sessionStorage = env.sessionStorage || { setItem: function () {} }, saveSession = env.saveSession || function () {}, setTimeout = env.setTimeout || function () {}, setInterval = env.setInterval || function () { return null; }, clearInterval = env.clearInterval || function () {}, confirm = env.confirm || function () { return false; }, fetch = env.fetch || function () { return Promise.reject(new Error('no hub')); }, hubKey = env.hubKey || function () { return ''; }, syncDev = env.syncDev || function () { return ''; }, empName = env.empName || function () { return ''; }, wsName = env.wsName || function () { return ''; }, logEvent = env.logEvent || function () {}, saveDB = env.saveDB || function () {}, PAGE_AT = env.PAGE_AT || Date.now(), DB = env.DB || { devices: [] }, can = env.can || function () { return false; }, isOwner = env.isOwner || function () { return false; }, getWS = env.getWS || function () { return {}; }, navigator = env.navigator || {}, trailAdd = env.trailAdd || function () {};
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @price — is this price-book record retired—marked, never deleted */
function isRetired(r){ return !!(r && r.retired); }
/* @startup — may this window reload into a newer build RIGHT NOW? It says no by default and refuses while a dialog is open or somebody is mid-job, because a reload lands on */
function updateSafe(){
  var mo=((document.getElementById('modalRoot')||{}).innerHTML||'').trim();
  if(mo) return false;
  var _idleNow=Date.now()-(window.__lastAct||0);
  if(['quickform','detail','assemble','quote','driver','routeStop','routeConfirm'].indexOf(state.screen)>=0 && _idleNow<120000) return false;
  var waited=window.__updSince?(Date.now()-window.__updSince):0;
  if(waited<900000 && (SYNC.pushing || SYNC.localDirty)) return false;
  var idle=Date.now()-(window.__lastAct||0);
  return (state.screen==='home') ? (idle>4000) : (idle>10000);
}
/* @startup — reload deliberately, keeping whoever is signed in */
function doAppReload(){
  try{ if(window.__updWatch){ clearInterval(window.__updWatch); window.__updWatch=null; } }catch(e){}
  try{ saveSession(); if(state.employeeId){ sessionStorage.setItem('dcpos_resume',JSON.stringify({screen:state.screen,params:state.params||{}})); } }catch(e){}
  try{ if(typeof toast==='function') toast('🔄 Updating to the latest version…'); }catch(e){}
  setTimeout(function(){ try{ location.reload(); }catch(e){} }, 350);
}
/* @sync @startup — a new build was seen */
function appUpdateMaybe(){
  SYNC.updateReady=true;
  if(!window.__updSince) window.__updSince=Date.now();
  if(!document.getElementById('updBar')){
    var b=document.createElement('div'); b.id='updBar';
    b.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#1f5fa8;color:#fff;padding:9px 14px;text-align:center;font-weight:700;box-shadow:0 -2px 10px rgba(0,0,0,.25);cursor:pointer;font-size:14px';
    b.textContent='🔄 New version ready — TAP HERE to update now (or it installs itself the moment this station is free)';
    b.onclick=function(){ doAppReload(); };
    document.body.appendChild(b);
  }
  if(!window.__updWatch){ window.__updWatch=setInterval(function(){ if(SYNC.updateReady && updateSafe()) doAppReload(); }, 3000); }
  if(updateSafe()) doAppReload();
}
/* @sync @startup — the build the hub serves, seen on an answer */
function buildSeen(j){
        if(j.appRev){ if(!SYNC.appRev){ SYNC.appRev=j.appRev; } else if(j.appRev!==SYNC.appRev){ appUpdateMaybe(); } }
}
/* @sync @startup — the owner's "update every station now" */
function forcedReloadMaybe(j){
        if(j.reloadAt && j.reloadAt>PAGE_AT && !SYNC.forcedReload){
          var _mo=((document.getElementById('modalRoot')||{}).innerHTML||'').trim();
          if(!_mo){ SYNC.forcedReload=true;
            try{ logEvent('Update forced from another station','This station was asked to reload and is doing it now. It had been open since '+new Date(PAGE_AT).toLocaleString([], {month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'})+'.'); }catch(e){}
            try{ toast('🔄 Updating now — asked for from another station'); }catch(e){}
            doAppReload(); return true; }
        }
}
/* @sync @startup — how long ago a station was last seen, in words */
function staleBuildAgo(t){ var m=Math.round((Date.now()-(t||0))/60000); if(m<2) return 'just now'; if(m<60) return m+'m ago'; if(m<1440) return Math.round(m/60)+'h ago'; return Math.round(m/1440)+'d ago'; }
/* @sync @startup @admin — the owner's 'ask every station to update now' */
function forceReloadAll(){
  if(!SYNC.apiBase){ toast('No hub on this device'); return; }
  if(!confirm('Ask every station to update to the newest version right now?\n\nEach one reloads as soon as it is not in the middle of a dialog. Anything already typed and saved is kept.\n\nA station that does not hear this has to be closed and reopened on the machine itself.')) return;
  fetch(SYNC.apiBase+'/api/reload-all',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey(),'x-dcpos-device':syncDev()},
    body:JSON.stringify({by:(empName()||wsName()||'—')})})
  .then(function(r){ return r.json(); }).then(function(j){
    if(j&&j.ok){ try{ logEvent('Update requested for every station',(empName()||'—')+' asked every station to reload'); saveDB(); }catch(e){}
      toast('🔄 Asked — stations update within a few seconds'); }
    else toast('Could not ask the hub'+((j&&j.error)?': '+j.error:''));
  }).catch(function(e){ toast('Could not reach the hub'); });
}
/* @sync @startup — how long a station's page has been open, in words */
function pageOpenFor(d){
  if(!d||!d.pageAt) return '';
  var mins=Math.floor((Date.now()-d.pageAt)/60000);
  var when=new Date(d.pageAt).toLocaleString([], {month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'});
  if(mins>=1440) return 'that window has been open since '+when+' ('+Math.floor(mins/1440)+' days) and has never reloaded — look for a second POS window on that PC, or restart it';
  if(mins>=60) return 'that window has been open since '+when+' ('+Math.floor(mins/60)+'h)';
  return 'that window opened '+when;
}
var STALE_LIVE_MS=30*60000;
/* @sync @startup — which stations are running a build old enough to be a data risk */
function staleBuildList(){ var cut=Date.now()-24*3600000; return (DB.devices||[]).filter(function(d){ return d && d.oldBuild && !isRetired(d) && (d.lastSeen||0)>cut; })    .sort(function(a,b){ return (b.lastSeen||0)-(a.lastSeen||0); }); }
/* @sync @startup — the old-build stations heard from in the last 30 minutes */
function staleBuildLive(){ var cut=Date.now()-STALE_LIVE_MS; return staleBuildList().filter(function(d){ return (d.lastSeen||0)>cut; }); }
/* @sync @startup — the old-build stations not heard from since */
function staleBuildQuiet(){ var cut=Date.now()-STALE_LIVE_MS; return staleBuildList().filter(function(d){ return (d.lastSeen||0)<=cut; }); }
/* @sync @startup @admin — the owner's red alarm for stations on old software, with the fix */
function staleBuildBanner(){
  try{
    if(!(can('admin')||isOwner())) return '';
    var list=staleBuildLive(), quiet=staleBuildQuiet();
    if(!list.length){
      if(!quiet.length) return '';
      return '<div class="panel" style="background:#f6f8fb;border:1px solid #dde4ec;margin-bottom:10px">'+
        '<div class="muted" style="font-size:13px">\u24d8 '+quiet.map(function(d){ return '<b>'+esc(d.name||d.id)+'</b> was on older software when it last checked in, '+esc(staleBuildAgo(d.lastSeen)); }).join('; ')+
        '. It has not been heard from since, so there is nothing to do — this clears itself the next time that station connects.</div></div>';
    }
    var w=(typeof getWS==='function')?getWS():{}; var me=list.filter(function(d){ return d.id===w.id || (w.name && d.name===w.name); })[0];
    var h='<div class="panel" style="border:2px solid #b5302a;background:#fdeaea;margin-bottom:10px">';
    h+='<b style="color:#b5302a">🚨 '+list.length+' station'+(list.length===1?' is':'s are')+' running OLD software</b>';
    h+='<div class="muted" style="font-size:13px;margin:4px 0 6px">An out-of-date station can quietly undo other stations’ work and send card charges the bank rejects.</div>';
    h+='<div class="row" style="gap:8px;flex-wrap:wrap;margin:0 0 6px"><button class="btn" onclick="forceReloadAll()">🔄 Ask every station to update now</button></div>';
    h+='<div class="muted" style="font-size:12px;margin:0 0 6px">If a station keeps showing up here after that, its software is older than the update request itself and cannot hear it — close the POS <b>on that computer</b> and open it again. Check the taskbar: a second POS window left open is the usual culprit.</div>';
    list.forEach(function(d){ h+='<div class="list-item" style="padding:6px 8px"><div style="flex:1;min-width:0"><b>'+esc(d.name||d.id)+'</b>'+(d.store!=null?' <span class="muted" style="font-size:12px">store '+esc(String(d.store))+'</span>':'')+'<br><span class="muted" style="font-size:12px">'+esc(d.oldBuildWhy||'out of date')+' <i>(as of its last check-in, '+esc(staleBuildAgo(d.lastSeen))+')</i>'+(pageOpenFor(d)?'<br>'+esc(pageOpenFor(d)):'')+'</span></div><span class="muted" style="font-size:12px;white-space:nowrap">'+staleBuildAgo(d.lastSeen)+'</span></div>'; });
    if(me) h+='<div class="row" style="justify-content:center;margin-top:8px"><button class="btn red" onclick="location.reload(true)">↻ THIS station is the out-of-date one — reload it now</button></div>';
    return h+'</div>';
  }catch(e){ return ''; }
}
/* @storage @startup */
function storagePersist(){
  try{ if(navigator.storage && navigator.storage.persist){ navigator.storage.persisted().then(function(p){ if(p){ try{ trailAdd('storage','already persistent'); }catch(e){} return; } navigator.storage.persist().then(function(g){ try{ trailAdd('storage', g?'persistence GRANTED':'persistence denied — this device can still be evicted'); }catch(e){} }); }); } }catch(e){}
}
/* @sync @startup @admin */
function devBuildCell(d, srvRev){
    var revCell=d.appRev?('<code style="font-size:11px">'+esc(String(d.appRev).slice(0,6))+'</code>'+(srvRev?(d.appRev===srvRev?' <span style="color:#1d7a3e;font-weight:700">✓ current</span>':' <span style="color:#c47f17;font-weight:700">⟳ updating…</span>'):'')):'<span class="muted">—</span>';
    if(d.oldBuild) revCell='<span style="color:#b5302a;font-weight:800">🚨 OLD</span><br><span class="muted" style="font-size:11px">'+esc(d.oldBuildWhy||'')+'</span>';
    return revCell;
}
/* @sync @startup @admin */
function devStalePanel(){
  var h='';
  var stale=staleBuildList();
  if(stale.length){ h+='<div class="panel" style="border:2px solid #b5302a;background:#fdeaea;margin:8px 0"><b style="color:#b5302a">🚨 '+stale.length+' station'+(stale.length===1?' is':'s are')+' running OLD software right now</b><div class="muted" style="font-size:13px;margin-top:3px">An out-of-date station can quietly undo other stations’ work and send card charges the bank rejects. <b>Close the POS on that computer and open it again.</b></div></div>'; }
  else h+='<div class="panel" style="border:1px solid #bfe3c8;background:#f2fbf5;margin:8px 0;color:#1d7a3e"><b>✅ Every station that checked in recently is on the current build.</b></div>';
  return h;
}
  return { esc: esc, updateSafe: updateSafe, doAppReload: doAppReload, appUpdateMaybe: appUpdateMaybe, buildSeen: buildSeen, forcedReloadMaybe: forcedReloadMaybe, staleBuildAgo: staleBuildAgo, forceReloadAll: forceReloadAll, pageOpenFor: pageOpenFor, STALE_LIVE_MS: STALE_LIVE_MS, staleBuildList: staleBuildList, staleBuildLive: staleBuildLive, staleBuildQuiet: staleBuildQuiet, staleBuildBanner: staleBuildBanner, storagePersist: storagePersist, devBuildCell: devBuildCell, devStalePanel: devStalePanel };
}
const SCREEN = { detailPick: 'detail', detailPiece: 'detail', assembleAsk: 'assemble', routehome: 'driver' };
/* @sync @startup */
function screenFor(s) { return SCREEN[s] || s || 'home'; }
/* @sync @startup @station */
function kitFor(ctx) {
  let ready = false;
  const SYNC = { appRev: String(ctx.build || ''), apiBase: '' };
  Object.defineProperty(SYNC, 'apiBase', { get: function () { return ctx.enrolled && ctx.enrolled() ? 'v2' : ''; }, enumerable: true });
  Object.defineProperty(SYNC, 'updateReady', { get: function () { return ready && (ctx.setWhole ? !!ctx.setWhole() : true); }, set: function (v) { ready = !!v; }, enumerable: true });
  Object.defineProperty(SYNC, 'pushing', { get: function () { return !!(ctx.pushing && ctx.pushing()); }, enumerable: true });
  Object.defineProperty(SYNC, 'localDirty', { get: function () { return !!(ctx.dirty && ctx.dirty()); }, enumerable: true });
  const win = { __updSince: 0, __updWatch: null };
  Object.defineProperty(win, '__lastAct', { get: function () { return ctx.lastAct ? ctx.lastAct() : 0; }, enumerable: true });
  const realDoc = ctx.document || null;
  const doc = {
    getElementById: function (id) {
      if (id === 'modalRoot') { const b = ctx.topBox ? ctx.topBox() : null; return { innerHTML: b ? (String(b.innerHTML || '').trim() || 'open') : '' }; }
      return realDoc ? realDoc.getElementById(id) : null;
    },
    createElement: function (t) { return realDoc.createElement(t); },
    get body() { return realDoc ? realDoc.body : null; }
  };
  const state = { params: {} };
  Object.defineProperty(state, 'screen', { get: function () { return screenFor(ctx.screen ? ctx.screen() : 'home'); }, enumerable: true });
  Object.defineProperty(state, 'employeeId', { get: function () { return ctx.who ? ctx.who() : null; }, enumerable: true });
  const storage = { persist: '' };
  const DB = {}; Object.defineProperty(DB, 'devices', { get: function () { return ctx.devices ? ctx.devices() : []; }, enumerable: true });
  const k = kit({ document: doc, window: win, state: state, SYNC: SYNC, PAGE_AT: ctx.pageAt, DB: DB,
    toast: ctx.toast, location: { reload: function () { if (ctx.reload) ctx.reload(); } }, sessionStorage: { setItem: function () {} },
    saveSession: ctx.saveSession, setTimeout: ctx.setTimeout, setInterval: ctx.setInterval, clearInterval: ctx.clearInterval,
    confirm: ctx.confirm, logEvent: function (t, d) { if (ctx.trail) ctx.trail('update', t + ' — ' + d); }, saveDB: function () {},
    empName: ctx.empName, wsName: function () { return ctx.stationId || ''; }, can: ctx.can, isOwner: ctx.isOwner,
    navigator: ctx.navigator || {}, trailAdd: function (kind, what) { if (kind === 'storage') storage.persist = String(what || ''); if (ctx.trail) ctx.trail(kind, what); },
    getWS: function () { return { id: ctx.stationId, name: ctx.stationId }; }, hubKey: function () { return ''; }, syncDev: function () { return ctx.stationId || ''; },
    fetch: function (url, init) {
      if (!/\/api\/reload-all$/.test(String(url))) return Promise.reject(new Error('no such hub path'));
      let body = {}; try { body = JSON.parse((init && init.body) || '{}'); } catch (e) {}
      return Promise.resolve(ctx.post ? ctx.post('/v2/reload-all', body) : { ok: false, error: 'no hub' }).then(function (j) { return { json: function () { return j; } }; });
    } });
  /* @sync @startup — what an answer from the hub says about builds */
  function seen(info) {
    if (!info || typeof info !== 'object') return null;
    if (info.reloadAt && k.forcedReloadMaybe({ reloadAt: Number(info.reloadAt) || 0 })) return 'forced';
    if (typeof info.build === 'string' && info.build) k.buildSeen({ appRev: info.build });
    return SYNC.updateReady || win.__updSince ? 'update' : null;
  }
  return Object.assign({}, k, { seen: seen, SYNC: SYNC, window: win, state: state, storage: storage });
}
/* @storage @sync @station — what the always-visible sync badge must say about this tablet's own disk */
function storageWords(health, est) {
  const h = health || {};
  if (h.lastError) return '💾 NOT SAVING ON THIS TABLET — its storage refuses writes (' + String(h.lastError).slice(0, 80) + ')' + (h.pending ? '; ' + h.pending + ' waiting in memory' : '') + ' — free space on this device and keep this page open';
  if (h.stale) return '💾 another tab wrote to this tablet — reload this page';
  if (est && Number(est.quota) > 0 && Number(est.usage) / Number(est.quota) >= 0.9) return '💾 this tablet\'s storage is ' + Math.round(100 * Number(est.usage) / Number(est.quota)) + '% full — free space on this device';
  return null;
}
/* @sync @admin — the hub's per-station record */
function devicesOf(stations) {
  const out = [];
  Object.keys(stations || {}).forEach(function (id) {
    const x = stations[id] || {}; if (x.enrolled === false) return;
    out.push({ id: id, name: id, lastSeen: Number(x.lastSeen || x.lastPull) || 0, appRev: x.appRev || '', pageAt: Number(x.pageAt) || 0, oldBuild: !!x.oldBuild, oldBuildWhy: x.oldBuildWhy || '', updatingSince: Number(x.updatingSince) || 0, store: x.store == null ? null : x.store });
  });
  return out;
}
module.exports = { kit: kit, kitFor: kitFor, screenFor: screenFor, devicesOf: devicesOf, storageWords: storageWords };
