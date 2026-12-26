'use strict';
function kit(env) {
  var window = env.window || {}, document = env.document || { getElementById: function () { return null; }, createElement: function () { return { setAttribute: function () {} }; } }, navigator = env.navigator || {}, state = env.state || { screen: '' }, empName = env.empName || function () { return ''; }, SYNC = env.SYNC || { on: false, apiBase: '' }, hubKey = function () { return ''; }, syncDev = env.syncDev || function () { return ''; }, posDormant = function () { return false; }, fetch = env.fetch, modal = env.modal || function () {}, toast = env.toast || function () {}, isOwner = env.isOwner || function () { return false; }, can = env.can || function () { return false; }, denyMsg = env.denyMsg || function () {}, rowClose = function () { return '<div class="row end"><button class="back" onclick="closeModal()">Close</button></div>'; }, PAGE_AT = env.pageAt || Date.now(), Blob = env.Blob;
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @log @render — when an activity row happened */
function actTime(ts){ try{ return new Date(ts).toLocaleString([],{year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}); }catch(_e){ return ''; } }
var ERR_MAX = 20;
/* @error — a fault's fingerprint */
function errSig(msg, src, line){ return String(msg||'').slice(0,200)+'|'+String(src||'').slice(0,120)+':'+(line==null?'?':line); }
/* @error */
function errNote(kind, msg, src, line, col, stack){
  if(window.__errBusy) return;
  window.__errBusy = true;
  try{
    window.__errs = window.__errs || {};
    var sig = errSig(msg, src, line);
    var e = window.__errs[sig];
    if(e){ e.n++; e.ts = Date.now(); }
    else {
      if(Object.keys(window.__errs).length >= ERR_MAX) return;
      window.__errs[sig] = { ts:Date.now(), kind:String(kind||'error'), msg:String(msg||'').slice(0,400),
        src:String(src||'').slice(0,200), line:(line==null?null:+line), col:(col==null?null:+col),
        stack:String(stack||'').slice(0,1200), n:1,
        screen:(typeof state!=='undefined'?String(state.screen||''):''), emp:(function(){ try{ return empName()||''; }catch(_e){ return ''; } })(),
        appRev:(function(){ try{ return SYNC.appRev||''; }catch(_e){ return ''; } })(), pageAt:(typeof PAGE_AT!=='undefined'?PAGE_AT:0) };
    }
    try{ if(kind!=='resource' && window.__errs[sig] && window.__errs[sig].n===1) errBadgeShow(); }catch(_e){}
  }catch(_e){}
  finally{ window.__errBusy = false; }

}
/* @error @render — the red corner badge telling staff something on this screen did not finish */
function errBadgeShow(){
  try{
    if(document.getElementById('errBadge')) return;
    var d=document.createElement('div'); d.id='errBadge';
    d.setAttribute('style','position:fixed;bottom:10px;right:10px;z-index:99999;background:#c0392b;color:#fff;'+
      'padding:8px 12px;border-radius:8px;font:600 13px system-ui,sans-serif;box-shadow:0 2px 10px rgba(0,0,0,.35);cursor:pointer');
    d.textContent='\u26a0 Something on this screen did not finish \u2014 tap to hide';
    d.onclick=function(){ try{ d.parentNode.removeChild(d); }catch(_e){} };
    (document.body||document.documentElement).appendChild(d);
  }catch(_e){}
}
/* @error — send the batched faults to the hub, cleared first so a failed send never replays forever */
function errFlush(useBeacon){
  try{
    if(!SYNC.on||!SYNC.apiBase||posDormant()) return;
    var map=window.__errs||{}; var sigs=Object.keys(map); if(!sigs.length) return;
    window.__errs={};
    var rows=sigs.map(function(k){ return map[k]; });
    var body=JSON.stringify({rows:rows});
    if(useBeacon && navigator.sendBeacon){
      try{ navigator.sendBeacon(SYNC.apiBase+'/api/client-error?k='+encodeURIComponent(hubKey()), new Blob([body],{type:'text/plain'})); }catch(e){}
      return;
    }
    fetch(SYNC.apiBase+'/api/client-error',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey(),'x-dcpos-device':syncDev()},body:body}).catch(function(){});
  }catch(e){}
}
/* @error @report — the Errors report */
function errReport(){
  if(!isOwner() && !can('admin')){ denyMsg(); return; }
  modal('<h2>🩹 Errors reported by the stations</h2><p class="muted">Loading\u2026</p>');
  var url=(SYNC.apiBase||'')+'/api/client-errors?limit=60';
  fetch(url,{headers:{'x-dcpos-key':hubKey(),'x-dcpos-device':syncDev()}}).then(function(r){ return r.json(); }).then(function(j){
    var g=(j&&j.groups)||[];
    var h='<h2>🩹 Errors reported by the stations</h2>';
    if(!g.length){ h+='<div class="panel" style="background:#f2f9f4;border:1px solid #b6d8c0"><b>\u2713 Nothing reported.</b>'+
      '<div class="muted" style="font-size:13px;margin-top:3px">No station has thrown an error since this record began.</div></div>'+rowClose(); modal(h); return; }
    h+='<p class="muted">'+g.length+' distinct problem'+(g.length===1?'':'s')+' \u00b7 newest first. One row can mean hundreds of occurrences \u2014 read the count.</p>';
    h+='<div style="max-height:60vh;overflow:auto">';
    g.forEach(function(x){
      var devs=Object.keys(x.devices||{}), scr=Object.keys(x.screens||{}), revs=Object.keys(x.appRevs||{});
      h+='<div class="list-item" style="display:block">'+
        '<div class="row between"><b style="color:#c0392b">'+esc(String(x.msg||'(no message)').slice(0,160))+'</b>'+
        '<span class="muted" style="white-space:nowrap">\u00d7'+x.count+'</span></div>'+
        '<div class="muted" style="font-size:12px;margin-top:2px">'+
          (scr.length?'screen: <b>'+esc(scr.join(', '))+'</b> \u00b7 ':'')+
          (devs.length?'station: <b>'+esc(devs.join(', '))+'</b> \u00b7 ':'')+
          (revs.length?'build: '+esc(revs.join(', '))+' \u00b7 ':'')+
          'last '+actTime(x.last)+'</div>'+
        (x.src?'<div class="muted" style="font-size:11px">'+esc(String(x.src).replace(/^.*\//,''))+(x.line!=null?':'+x.line:'')+'</div>':'')+
        (x.stack?'<details style="margin-top:4px"><summary class="muted" style="font-size:12px;cursor:pointer">stack</summary><pre style="font-size:11px;white-space:pre-wrap;margin:4px 0">'+esc(String(x.stack).slice(0,900))+'</pre></details>':'')+
        '</div>';
    });
    h+='</div><p class="help">This list is the answer to "it\u2019s acting funny".</p>'+rowClose();
    modal(h);
  }).catch(function(e){
    modal('<h2>🩹 Errors reported by the stations</h2><div class="panel" style="background:#fdf3f2;border:1px solid #e5b6b2">'+
      '<b>\u26a0 Could not reach the hub to read the error record.</b><div class="muted" style="font-size:13px;margin-top:3px">'+
      'This is NOT the same as "no errors" \u2014 we simply could not ask. '+esc(String(e&&e.message||e))+'</div></div>'+
      '<div class="row end"><button class="btn" onclick="errReport()">Retry</button></div>'+rowClose());
  });
}
  return { errNote: errNote, errFlush: errFlush, errReport: errReport };
}
/* @error @hub @port */
function kitFor(ctx) {
  const c0 = ctx || {};
  const fetchV2 = function (url, init) {
    const u = String(url), answer = function (j) { return { json: function () { return Promise.resolve(j); } }; };
    if (/\/api\/client-errors/.test(u)) return Promise.resolve(c0.post ? c0.post('/v2/client-errors', { limit: 60 }) : { ok: false, error: 'no hub' }).then(answer);
    if (/\/api\/client-error/.test(u)) { let p = {}; try { p = JSON.parse((init && init.body) || '{}'); } catch (e) {} return Promise.resolve(c0.post ? c0.post('/v2/client-error', { rows: p.rows || [] }, true) : { ok: false }).then(answer); }
    return Promise.reject(new Error('not a hub path'));
  };
  return kit({ window: c0.window, document: c0.document, navigator: {}, state: c0.state, empName: c0.empName, SYNC: { on: !!c0.post, apiBase: c0.post ? 'v2' : '', appRev: c0.appRev || '' }, syncDev: c0.syncDev, fetch: fetchV2,
    modal: c0.modal, toast: c0.toast, isOwner: c0.isOwner, can: c0.can, denyMsg: c0.denyMsg, pageAt: c0.pageAt });
}
module.exports = { kit: kit, kitFor: kitFor };
