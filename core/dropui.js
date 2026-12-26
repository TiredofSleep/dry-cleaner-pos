'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @intake @render @port */
function kit(env) {
  var modal = env.modal || function () {}, toast = env.toast || function () {}, document = env.document || { getElementById: function () { return null; } }, SYNC = env.SYNC || { apiBase: '' }, hubKey = function () { return ''; }, syncDev = env.syncDev || function () { return ''; }, fetch = env.fetch, empName = env.empName || function () { return ''; }, wsName = env.wsName || function () { return ''; }, rowClose = function () { return '<div class="row end"><button class="back" onclick="closeModal()">Close</button></div>'; };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @log @render — when an activity row happened */
function actTime(ts){ try{ return new Date(ts).toLocaleString([],{year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}); }catch(_e){ return ''; } }
/* @intake @render — the overnight drop box's drops waiting at the counter */
function dropboxReview(){
  modal('<h2>📦 Overnight drop box</h2><p class="muted" id="dbxBody">Asking the hub…</p>'+rowClose());
  fetch(SYNC.apiBase+'/api/dropbox',{headers:{'x-dcpos-key':hubKey(),'x-dcpos-device':syncDev()}})
    .then(function(r){ return r.json(); })
    .then(function(j){
      var el=document.getElementById('dbxBody'); if(!el) return;
      if(!j||j.ok===false){ el.innerHTML='<span style="color:#b5302a">⚠ The hub did not answer — the drops are still there, this screen just cannot see them.</span> <button class="back" onclick="dropboxReview()">Retry</button>'; return; }
      var rows=(j.requests||[]);
      if(!rows.length){ el.innerHTML='Nothing waiting — every drop has been logged in.'; return; }
      var h='';
      rows.forEach(function(r){
        var who=r.first?('<b>'+esc(r.first)+'</b> <span class="muted">'+esc(fmtPhone(r.phone))+'</span>')
               :r.hb?('<b>🏷️ '+esc(r.hb)+'</b> <span class="muted">bag tag</span>')
               :r.phone?('<b>'+esc(fmtPhone(r.phone))+'</b> <span class="muted">new number</span>')
               :'<b>Guest ticket</b> <span class="muted">no ID — check the camera at this time</span>';
        var act=(r.customerIds&&r.customerIds[0])
          ? '<button class="btn green" onclick="closeModal();startQuick('+jsArg(r.customerIds[0])+')">🧾 Quick</button>'
          : (r.phone?'<button class="btn" onclick="closeModal();newCustomerForm({phone:'+jsArg(r.phone)+'})">➕ New customer</button>':'');
        h+='<div class="list-item"><div>'+who+'<br><span class="muted">'+esc(r.claim||'')+' · '+r.bags+' bag'+(r.bags===1?'':'s')+' · '+esc(actTime(r.ts))+(r.store?' · store '+r.store:'')+'</span></div>'+
           '<div style="white-space:nowrap">'+act+' <button class="back" onclick="dropboxResolve('+jsArg(r.id)+')">✓ Done</button></div></div>';
      });
      var bx=j.boxes||{}; Object.keys(bx).forEach(function(s){ var b=bx[s]; var age=(Date.now()-(b.at||0))/60000;
        if(age>20) h+='<div class="muted" style="color:#b5302a;margin-top:6px">⚠ The store-'+esc(s)+' box has not checked in for '+Math.round(age)+' min — is it powered?</div>';
        else if(b.paper===false) h+='<div class="muted" style="color:#b5302a;margin-top:6px">⚠ The store-'+esc(s)+' box says its ticket paper is low.</div>'; });
      el.innerHTML=h;
    })
    .catch(function(){ var el=document.getElementById('dbxBody'); if(el) el.innerHTML='<span style="color:#b5302a">⚠ Could not reach the hub — the drops are safe, retry in a moment.</span> <button class="back" onclick="dropboxReview()">Retry</button>'; });
}
/* @intake @hub — mark one drop-box check-in logged-in */
function dropboxResolve(id){
  fetch(SYNC.apiBase+'/api/dropbox/resolve',{method:'POST',headers:{'x-dcpos-key':hubKey(),'content-type':'application/json'},body:JSON.stringify({id:id,by:empName()||wsName()})})
    .then(function(){ if((SYNC.dropOpen||0)>0) SYNC.dropOpen--; dropboxReview(); })
    .catch(function(){ toast('⚠ Could not reach the hub — try again'); });
}
  return { dropboxReview: dropboxReview, dropboxResolve: dropboxResolve };
}
const dropM = require('../aggregates/dropbox');
/* @intake @fact @port */
function kitFor(ctx) {
  const c0 = ctx || {}, answer = function (j) { return { json: function () { return Promise.resolve(j); } }; };
  const fetchV2 = function (url, init) {
    const u = String(url);
    if (/\/api\/dropbox\/resolve$/.test(u)) { let p = {}; try { p = JSON.parse((init && init.body) || '{}'); } catch (e) {} const ok = c0.record ? c0.record('dropbox.resolved', String(p.id || ''), { id: String(p.id || ''), by: String(p.by || '').slice(0, 40) }) : false; return Promise.resolve(answer({ ok: !!ok })); }
    if (/\/api\/dropbox$/.test(u)) return Promise.resolve(c0.post ? c0.post('/v2/dropbox/boxes', {}) : { ok: true, boxes: {} }).then(function (j) { return answer({ ok: true, requests: dropM.fold(c0.events ? c0.events() : []).open, boxes: (j && j.boxes) || {} }); });
    return Promise.reject(new Error('not a hub path'));
  };
  return kit({ modal: c0.modal, toast: c0.toast, document: c0.document, SYNC: c0.SYNC || { apiBase: 'v2', dropOpen: 0 }, fetch: fetchV2, empName: c0.empName, wsName: c0.wsName });
}
module.exports = { kit: kit, kitFor: kitFor };
