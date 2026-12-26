'use strict';
function kit(env) {
  var getWS = env.getWS || function () { return { id: '', name: '' }; }, localStorage = env.localStorage || { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {}, key: function () { return null; }, length: 0 }, state = env.state || { store: STORES.routeCounter, allStores: false, screen: '' }, setStore = env.setStore || function () {}, useAgentHere = env.useAgentHere || function () { return false; }, setUseAgent = env.setUseAgent || function () {}, agentPoke = env.agentPoke || function () { return false; }, window = env.window || {}, SYNC = env.SYNC || { on: false }, PAGE_AT = env.PAGE_AT || 0, navigator = env.navigator || {}, posDormant = env.posDormant || function () { return false; }, hubKey = env.hubKey || function () { return ''; }, ehDevLang = env.ehDevLang || function () { return ''; }, empName = env.empName || function () { return ''; }, DB = env.DB || { orders: [], customers: [], activity: [] }, fetch = env.fetch || function () { return Promise.reject(new Error('no hub')); }, setTimeout = env.setTimeout || function () { return 0; }, clearTimeout = env.clearTimeout || function () {}, syncDev = env.syncDev || function () { return ''; }, logEvent = env.logEvent || function () {};
/* @sync @hub @settings — apply the hub's settings row through the app's own setters */
function stationCfgApply(want){
  var applied={}, refused=[];
  Object.keys(want||{}).forEach(function(k){
    var v=want[k];
    if(k==='stationName'){ try{ var w=getWS(); if(v && w.name!==String(v)){ w.name=String(v); localStorage.setItem('dcpos_ws',JSON.stringify(w)); applied.stationName=String(v); } }catch(e){} return; }
    if(k==='storeScope'){ var cur=state.allStores?'all':String(state.store); var nv=(v==='all')?'all':String(Number(v)||''); if(nv && nv!==cur){ setStore(nv==='all'?'all':Number(nv)); applied.storeScope=nv; } return; }
    if(k==='printAgent'){ var on=!!v; if(useAgentHere()!==on){ setUseAgent(on); applied.printAgent=on; } return; }
    if(k==='numBand'){

      try{ var nb=String(Number(v)||''); var curb=localStorage.getItem('dcpos_numband')||''; if(nb && nb!==curb){ localStorage.setItem('dcpos_numband',nb); applied.numBand=nb; } else if(!nb && curb){ localStorage.removeItem('dcpos_numband'); applied.numBand='(cleared)'; } }catch(e){} return; }
    refused.push(k);
  });
  return {applied:applied, refused:refused};
}
/* @sync @hub @error — this station's own account of itself, sent to the hub ON REQUEST so a support ticket is worked from the production desk instead of by asking the employee to */
function stationDiagPayload(){
  var names=[]; try{ for(var i=0;i<localStorage.length;i++) names.push(localStorage.key(i)); }catch(e){}
  var errs=[]; try{ var m=window.__errs||{}; Object.keys(m).slice(-5).forEach(function(k){ errs.push({msg:String(m[k].msg||'').slice(0,160), n:m[k].n||1, screen:m[k].screen||''}); }); }catch(e){}
  return {
    build: (typeof SYNC!=='undefined'&&SYNC.appRev)||'', pageAt: (typeof PAGE_AT!=='undefined')?PAGE_AT:0, ua: navigator.userAgent||'', online: navigator.onLine!==false,
    sync: { rev: SYNC.rev, seq: SYNC.seq, status: SYNC.status, lastOk: SYNC.lastOk, lastErr: SYNC.lastErr||'', localDirty: !!SYNC.localDirty, pushing: !!SYNC.pushing, dormant: (typeof posDormant==='function')&&posDormant(), apiBase: SYNC.apiBase||'' },
    settings: { store: state.store, allStores: !!state.allStores, useAgent: (typeof useAgentHere==='function')&&useAgentHere(), ws: getWS(), hubKeyPresent: !!hubKey(), lang: (typeof ehDevLang==='function')?ehDevLang():'' },
    storageKeys: names, screen: state.screen||'', emp: (typeof empName==='function')?(empName()||''):'', errors: errs,
    sw: !!(navigator.serviceWorker && navigator.serviceWorker.controller),
    counts: { orders:(DB.orders||[]).length, customers:(DB.customers||[]).length, activity:(DB.activity||[]).length }
  };
}
/* @sync @hub @error — gather the payload, ask the local print agent for its own /health */
function stationDiagSend(id){
  var d=stationDiagPayload();
  var post=function(){ try{ fetch(SYNC.apiBase+'/api/diag',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey(),'x-dcpos-device':syncDev()},body:JSON.stringify({id:id, diag:d})}).catch(function(){}); }catch(e){} };
  var done=false, to=setTimeout(function(){ if(done) return; done=true; d.agent={ok:false, why:'no answer on this PC within 3s'}; post(); },3000);
  try{ fetch('http://localhost:8091/health').then(function(r){ return r.json(); }).then(function(j){ if(done) return; done=true; clearTimeout(to); d.agent=j||{ok:false,why:'empty answer'}; post(); }).catch(function(e){ if(done) return; done=true; clearTimeout(to); d.agent={ok:false, why:'not reachable: '+(e&&e.message||e)}; post(); }); }
  catch(e){ if(!done){ done=true; clearTimeout(to); d.agent={ok:false, why:String(e&&e.message||e)}; post(); } }
}
/* @print @sync @hub */
function stationAgentAsk(id, askAt){
  try{ if(!askAt || Number(askAt)<=Number(localStorage.getItem('dcpos_agentasked')||0)) return; localStorage.setItem('dcpos_agentasked',String(askAt)); }catch(e){ return; }
  Promise.resolve().then(function(){
    var said='asked'; try{ if(agentPoke()===false) said='not asked: this PC does not print through the agent'; }catch(e){ said='not asked: '+String(e&&e.message||e); }
    return fetch(SYNC.apiBase+'/api/station-config',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey(),'x-dcpos-device':syncDev()},body:JSON.stringify({id:id, applied:{agentUpdate:said}, by:'page:'+syncDev()})});
  }).catch(function(){});
}
/* @sync @hub @settings — ask the hub for this station's settings row and apply it, once a minute at most */
function stationCfgPoll(){
  try{
    if(!SYNC.on||!SYNC.apiBase||posDormant()) return;
    if(Date.now()-(window.__cfgPollAt||0)<60000) return;
    window.__cfgPollAt=Date.now();
    var id=getWS().id; if(!/^WS-/.test(String(id))) return;
    fetch(SYNC.apiBase+'/api/station-config?id='+encodeURIComponent(id),{headers:{'x-dcpos-key':hubKey(),'x-dcpos-device':syncDev()}})
    .then(function(r){ return r.json(); }).then(function(j){
      if(!j||!j.ok) return;
      try{ var _dl=Number(localStorage.getItem('dcpos_diagsent')||0); if(j.diagAt && Number(j.diagAt)>_dl){ localStorage.setItem('dcpos_diagsent',String(j.diagAt)); stationDiagSend(id); } }catch(e){}
      stationAgentAsk(id, j.agentAskAt);
      if(!j.want) return;
      var stamp=String(j.cfgAt||0)+'|'+JSON.stringify(j.want);
      var last=''; try{ last=localStorage.getItem('dcpos_cfgapplied')||''; }catch(e){}
      if(stamp===last) return;
      var r=stationCfgApply(j.want);
      try{ localStorage.setItem('dcpos_cfgapplied',stamp); }catch(e){}
      var changed=Object.keys(r.applied).length;
      if(changed||r.refused.length){
        fetch(SYNC.apiBase+'/api/station-config',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey(),'x-dcpos-device':syncDev()},
          body:JSON.stringify({id:id, applied:r.applied, by:'page:'+syncDev(), error:(r.refused.length?('refused by the page (not settable from a browser station): '+r.refused.join(', ')):'')})}).catch(function(){});
      }
      if(changed){ try{ logEvent('Station settings applied', syncDev()+' · '+JSON.stringify(r.applied)+' (set from the hub)'); }catch(e){} }
    }).catch(function(){});
  }catch(e){}
}
  return { stationCfgApply: stationCfgApply, stationDiagPayload: stationDiagPayload, stationDiagSend: stationDiagSend, stationCfgPoll: stationCfgPoll };
}
const STORES = require('./stores');
/* @station @sync @settings */
function v2Fetch(ui) {
  return function (url, opt) {
    const u = String(url || ''), o = opt || {}, base = String(ui.apiBase || '');
    if (u.indexOf('http://localhost:8091/health') === 0) return (ui.agentFetch || function () { return Promise.reject(new Error('no print agent')); })(u, o);
    const p = base && u.indexOf(base) === 0 ? u.slice(base.length) : u; let body = null; try { body = o.body ? JSON.parse(o.body) : null; } catch (e) { body = null; }
    const post = ui.post || function () { return Promise.reject(new Error('not enrolled')); };
    if (p.indexOf('/api/station-config?') === 0 && String(o.method || 'GET').toUpperCase() === 'GET') return post({ op: 'get' });
    if (p === '/api/station-config' && String(o.method).toUpperCase() === 'POST' && body && body.applied) return post({ op: 'applied', applied: body.applied, error: String(body.error || '') });
    if (p === '/api/diag' && String(o.method).toUpperCase() === 'POST' && body && body.diag) return post({ op: 'diag', diag: body.diag });
    return Promise.reject(new Error('not a door this system opens: ' + p.slice(0, 60)));
  };
}
/* @station @settings @sync — the kit on this tablet, cheap enough for every sync tick */
function kitFor(ui) {
  const u = ui || {}, ls = u.ls || function () { return null; }, once = function (f) { let x = null; return function () { return x || (x = (f && f()) || {}); }; }, sy = once(u.sync), cn = once(u.counts);
  const V1KEY = { dcpos_cfgapplied: 'cfgapplied', dcpos_diagsent: 'diagsent', dcpos_agentasked: 'agentasked' };
  const getWS = function () { return { id: 'WS-' + String(u.id || ''), name: ls('wsname') || String(u.id || '') }; };
  const names = once(function () { return (u.keyNames && u.keyNames()) || []; });
  const store = {
    getItem: function (k) { if (k === 'dcpos_ws') return JSON.stringify(getWS()); return V1KEY[k] ? ls(V1KEY[k]) : null; },
    setItem: function (k, v) { if (k === 'dcpos_ws') { let w = null; try { w = JSON.parse(v); } catch (e) { w = null; } if (w && w.name) ls('wsname', String(w.name).slice(0, 40)); return; } if (V1KEY[k]) ls(V1KEY[k], String(v)); },
    removeItem: function (k) { if (V1KEY[k]) ls(V1KEY[k], null); }, key: function (i) { const n = names(); return n[i] == null ? null : n[i]; }, get length() { return names().length; } };
  const count = function (n) { return { length: Number(n) || 0 }; };
  return kit({ getWS: getWS, localStorage: store, state: { store: Number(u.store && u.store()) || u.store && u.store(), allStores: !!(u.allStores && u.allStores()), screen: u.screen || '' },
    setStore: function (x) { if (u.setStore) u.setStore(x === 'all' ? 'all' : String(x)); }, useAgentHere: function () { return !!(u.printOn && u.printOn()); }, setUseAgent: function (on) { if (u.setPrint) u.setPrint(!!on); }, agentPoke: function () { return u.agentPoke ? u.agentPoke() : false; },
    window: u.window || {}, SYNC: { on: !(u.readOnly && u.readOnly()), apiBase: u.apiBase || '', appRev: u.build || '', get rev() { return sy().cursor; }, get seq() { return sy().events; }, get status() { return sy().ok === false ? 'problem' : 'ok'; },
      get lastOk() { return sy().lastOk || 0; }, get lastErr() { return sy().lastErr || ''; }, get localDirty() { return (sy().pending || 0) > 0; }, get pushing() { return !!sy().pushing; } },
    PAGE_AT: u.pageAt || 0, navigator: u.navigator || {}, posDormant: function () { return !!(u.readOnly && u.readOnly()); }, hubKey: function () { return u.post ? 'enrolled' : ''; },
    ehDevLang: function () { return u.lang || ''; }, empName: u.empName || function () { return ''; }, DB: { get orders() { return count(cn().orders); }, get customers() { return count(cn().customers); }, get activity() { return count(cn().activity); } },
    fetch: v2Fetch(u), setTimeout: u.setTimeout, clearTimeout: u.clearTimeout, syncDev: function () { return String(u.id || ''); }, logEvent: u.logEvent });
}
module.exports = { kit: kit, kitFor: kitFor, v2Fetch: v2Fetch };
