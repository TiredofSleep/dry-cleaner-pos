'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @admin @feedback @port */
function kit(env) {
  var S = env.S || function () { return {}; }, can = env.can || function () { return false; }, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, toast = env.toast || function () {}, document = env.document || { getElementById: function () { return null; } }, window = env.window || {}, SYNC = env.SYNC || { apiBase: '' }, hubKey = function () { return ''; }, fetch = env.fetch, photoUpload = env.photoUpload || function () { return Promise.resolve(null); }, _photoFetch = env.photoFetch || function () { return Promise.resolve(''); }, wsName = env.wsName || function () { return ''; }, empName = env.empName || function () { return ''; }, state = env.state || { store: '', screen: '' }, logEvent = env.logEvent || function () {}, denyMsg = env.denyMsg || function () {}, val = env.val || function () { return ''; }, FileReader = env.FileReader, Image = env.Image, URL = env.URL;
  var SUP_TEXT_MAX = env.textMax || 2000, SUP_PIC_PX = 1600, SUP_PIC_MAX = env.picMax || 1500000, SUP_PIC_FILE_MAX = 30 * 1048576;
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @input @admin */
function supClean(s){ return String(s==null?'':s).replace(/[<>]/g,'').slice(0,SUP_TEXT_MAX); }
/* @render */
function supN(n){ return String(Math.round(Number(n)||0)).replace(/\B(?=(\d{3})+(?!\d))/g,','); }
/* @render */
function supMB(b){ return (Math.round((Number(b)||0)/104857.6)/10)+' MB'; }
/* @admin @render — the remote-support dialog */
function supportModal(){ const url=S().supportUrl; var owner=can('reports');
  modal('<div style="text-align:center"><div style="font-size:38px">🆘</div><h2>Report a problem</h2></div>'+
    '<label>What\'s going wrong? <span class="muted">— be specific: what you did, what you expected, what happened</span></label>'+
    '<textarea id="supText" rows="4" maxlength="'+SUP_TEXT_MAX+'" style="width:100%" onpaste="supShotPaste(event)" oninput="supCount()" placeholder="e.g. On pickup the total showed $0 for a 3-piece order"></textarea>'+
    '<p id="supCount" class="help" style="margin:2px 0 0;text-align:right">Up to '+supN(SUP_TEXT_MAX)+' characters</p>'+
    '<div id="supShots"></div>'+
    '<div class="row" style="gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px"><label class="back" style="display:inline-block;cursor:pointer;border:1px solid var(--line,#cfd8e3);border-radius:8px;padding:10px 14px;background:var(--panel,#fff);color:var(--brand,#1f5fa8);font-weight:600">📷 Add a picture<input type="file" id="supPic" accept="image/*" onchange="supPicPick(this)" style="display:none"></label><span class="muted" style="font-size:13px">a screenshot or a photo from this phone or tablet</span></div>'+
    '<div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn green big" onclick="submitSupport()">📨 Send to support</button></div>'+
    '<p class="help" style="text-align:center;margin-top:4px">From workstation <b>'+esc(wsName())+'</b></p>'+
    (url?'<div class="row" style="justify-content:center;margin-top:4px"><button class="back" onclick="window.open('+jsArg(url)+',\'_blank\')">▶ Start remote support</button></div>':'')+
    (owner?'<div id="supInbox" style="margin-top:14px;border-top:1px solid #e1e6ec;padding-top:8px"><p class="muted" style="font-size:13px">Loading open tickets…</p></div>':'')+
    '<div class="row mid"><button class="back" onclick="closeModal()">Close</button></div>');
  setTimeout(supShotsInit,20);
  if(owner) setTimeout(loadSupportInbox,20); }
/* @admin @render — a ticket's screenshots as small pictures, each loaded from the hub's photo store, marked missing when gone */
function supTicketShots(t){
  var refs=(t&&t.shots)||[]; if(!refs.length) return '';
  var ids=refs.map(function(r,i){ return 'sup_sh_'+t.id+'_'+i; });
  setTimeout(function(){ refs.forEach(function(r,i){
    _photoFetch(r).then(function(u){ var el=document.getElementById(ids[i]); if(!el) return;
      if(u) el.innerHTML='<img src="'+u+'" style="width:100%;height:100%;object-fit:cover">';
      else el.innerHTML='<span style="font:600 10px system-ui;color:#b5302a">missing</span>';
    }).catch(function(){});
  }); }, 10);
  return '<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">'+refs.map(function(r,i){
    return '<div id="'+ids[i]+'" title="screenshot from the person who reported this" style="width:104px;height:78px;border:1px solid #cfd8e3;border-radius:6px;overflow:hidden;background:#f4f7fb;display:flex;align-items:center;justify-content:center;font:600 10px system-ui;color:#7a8899">loading…</div>'; }).join('')+'</div>';
}
/* @admin @render — the open tickets, for whoever can actually fix them */
function loadSupportInbox(){ var box=document.getElementById('supInbox'); if(!box) return;
  if(!(typeof SYNC!=='undefined' && SYNC.apiBase)){ box.innerHTML='<p class="muted" style="font-size:13px">Connect to the hub to see support tickets.</p>'; return; }
  fetch(SYNC.apiBase+'/api/support',{headers:{'x-dcpos-key':hubKey()}}).then(function(r){return r.json();}).then(function(j){
    var s=(j&&j.support)||[];
    var html='<div style="font-weight:700;font-size:13px;margin-bottom:4px">📋 Open tickets ('+s.length+') — waiting to be fixed</div>';
    html+= s.length ? s.slice(0,30).map(function(t){ return '<div class="list-item" style="align-items:flex-start"><div style="font-size:13px"><b>'+esc(t.ws||'device')+'</b> <span class="muted">'+esc(new Date(t.ts).toLocaleString())+(t.by?' · '+esc(t.by):'')+(t.screen?' · '+esc(t.screen):'')+'</span><br>'+esc(t.text)+supTicketShots(t)+'</div><button class="back" onclick="resolveSupport(\''+t.id+'\')">✓ fixed</button></div>'; }).join('') : '<p class="help">No open tickets. 🎉</p>';
    box.innerHTML=html;
  }).catch(function(){ box.innerHTML='<p class="muted" style="font-size:13px">Could not load tickets.</p>'; }); }
/* @admin @input — a screenshot pasted into the support box is picked up and sent to be uploaded */
function supShotPaste(ev){
  try{
    var items=(ev.clipboardData&&ev.clipboardData.items)||[];
    for(var i=0;i<items.length;i++){
      if(String(items[i].type||'').indexOf('image')!==0) continue;
      ev.preventDefault();
      var f=items[i].getAsFile(); if(!f) return;
      var rd=new FileReader();
      rd.onload=function(){ supShotAdd(rd.result); };
      rd.readAsDataURL(f);
      return;
    }
  }catch(e){}
}
/* @admin @input — upload one pasted screenshot */
function supShotAdd(dataUrl, slot){
  window.__supShots=window.__supShots||[];
  var sh=slot;
  if(!sh){ if(window.__supShots.length>=4){ toast('Four screenshots is plenty'); return; } sh={ref:null, thumb:dataUrl, busy:true}; window.__supShots.push(sh); }
  else { sh.thumb=dataUrl; sh.busy=true; sh.shrinking=false; }
  supShotsRender();
  photoUpload(dataUrl).then(function(ref){
    if(!ref){ sh.busy=false; sh.failed=true; supShotsRender(); if(photoUpload.no) toast('⚠ Picture n'+String(photoUpload.no).slice(1)); return; }
    sh.ref=ref; sh.busy=false; supShotsRender();
  }).catch(function(){ sh.busy=false; sh.failed=true; supShotsRender(); });
}
/* @admin @input @storage */
function supPicPick(inp){ var f=inp&&inp.files&&inp.files[0]; try{ if(inp) inp.value=''; }catch(e){} if(!f) return;
  window.__supShots=window.__supShots||[];
  if(window.__supShots.length>=4){ toast('Four screenshots is plenty'); return; }
  if(f.type && !/^image\//i.test(String(f.type))){ toast('⚠ That is not a picture — choose a photo or a screenshot. Nothing was sent.'); return; }
  if(Number(f.size)>SUP_PIC_FILE_MAX){ toast('⚠ That picture is too big to open here ('+supMB(f.size)+') — take a screenshot of it instead. Nothing was sent.'); return; }
  var slot={ref:null, thumb:'', busy:true, shrinking:true}; window.__supShots.push(slot); supShotsRender();
  var drop=function(){ var list=window.__supShots||[], at=list.indexOf(slot); if(at<0) return false; list.splice(at,1); supShotsRender(); return true; };
  supPicShrink(f).then(function(d){
    if((window.__supShots||[]).indexOf(slot)<0) return;
    if(!d || String(d).length>SUP_PIC_MAX){ drop(); toast('⚠ That picture is still too big once made smaller — take a screenshot of it instead. Nothing was sent.'); return; }
    supShotAdd(d, slot);
  }, function(){ if(drop()) toast('⚠ Could not read that picture — try a screenshot, or a JPEG or PNG photo. Nothing was sent.'); });
}
/* @admin @input */
function supPicShrink(f){ return new Promise(function(ok,no){
  var img=new Image(), url=null, free=function(){ if(url){ try{ URL.revokeObjectURL(url); }catch(e){} url=null; } };
  img.onload=function(){ try{
    var w=img.naturalWidth||img.width, h=img.naturalHeight||img.height; if(!(w>0 && h>0)){ free(); no(new Error('no size')); return; }
    var sc=Math.min(1,SUP_PIC_PX/Math.max(w,h)), cw=Math.max(1,Math.round(w*sc)), ch=Math.max(1,Math.round(h*sc));
    var cv=document.createElement('canvas'); cv.width=cw; cv.height=ch; var cx=cv.getContext('2d'); cx.fillStyle='#fff'; cx.fillRect(0,0,cw,ch); cx.drawImage(img,0,0,cw,ch);
    var d='', qs=[0.8,0.6,0.45]; for(var i=0;i<qs.length;i++){ d=cv.toDataURL('image/jpeg',qs[i]); if(String(d).length<=SUP_PIC_MAX) break; }
    free(); cv.width=cv.height=0; ok(d); }catch(e){ free(); no(e); } };
  img.onerror=function(){ free(); no(new Error('not a picture')); };
  if(URL && URL.createObjectURL){ url=URL.createObjectURL(f); img.src=url; }
  else { var rd=new FileReader(); rd.onload=function(){ img.src=rd.result; }; rd.onerror=function(){ no(new Error('unreadable')); }; rd.readAsDataURL(f); }
}); }
/* @admin @render */
function supCount(){ supCountIn(document, SUP_TEXT_MAX); }
/* @admin @input — take a screenshot back off the ticket before it is sent */
function supShotDrop(i){ (window.__supShots||[]).splice(i,1); supShotsRender(); }
/* @admin @render — the thumbnail tray under the support box */
function supShotsRender(){
  var box=document.getElementById('supShots'); if(!box) return;
  var list=window.__supShots||[];
  if(!list.length){ box.innerHTML='<p class="help" style="margin:4px 0 0">Tip: press Ctrl+V here to paste a screenshot of what you are seeing, or tap 📷 Add a picture.</p>'; return; }
  box.innerHTML='<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px">'+list.map(function(sh,i){
    return '<div style="position:relative;width:92px;height:70px;border:1px solid #cfd8e3;border-radius:6px;overflow:hidden;background:#f4f7fb">'+
      (sh.thumb?'<img src="'+sh.thumb+'" style="width:100%;height:100%;object-fit:cover">':'')+
      (sh.busy?'<span style="position:absolute;inset:0;background:rgba(255,255,255,.75);font:600 11px system-ui;display:flex;align-items:center;justify-content:center">'+(sh.shrinking?'getting it ready…':'sending…')+'</span>':'')+
      (sh.failed?'<span style="position:absolute;inset:0;background:rgba(181,48,42,.85);color:#fff;font:600 11px system-ui;display:flex;align-items:center;justify-content:center;text-align:center">did not send</span>':'')+
      '<button class="back" title="Remove" onclick="supShotDrop('+i+')" style="position:absolute;top:2px;right:2px;padding:0 6px;line-height:18px;font-size:12px">×</button>'+
      '</div>';
  }).join('')+'</div>';
}
/* @admin @input — empty the tray for a NEW report, so the last person’s screen is never attached to this one */
function supShotsInit(){ window.__supShots=[]; try{ supShotsRender(); }catch(e){} }
/* @admin — send a support ticket */
function submitSupport(){ var raw=String(val('supText')||'');
  if(raw.length>SUP_TEXT_MAX){ toast('⚠ The note is '+supN(raw.length)+' characters — one ticket takes up to '+supN(SUP_TEXT_MAX)+'. Shorten it, or send the rest as a second ticket. Nothing was sent.'); return; }
  var t=supClean(raw); if(!t){ toast('Type the problem first'); return; }
  var _shots=(window.__supShots||[]).filter(function(x){ return x && x.ref; }).map(function(x){ return x.ref; });
  var _pending=(window.__supShots||[]).some(function(x){ return x && x.busy; });
  if(_pending){ toast('A screenshot is still sending — one moment'); return; }
  if(!(typeof SYNC!=='undefined' && SYNC.apiBase)){ toast('⚠ Connect to the hub to send a ticket'); return; }
  fetch(SYNC.apiBase+'/api/support',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey()},body:JSON.stringify({shots:_shots,ws:wsName(),by:empName()||'',store:state.store,screen:state.screen||'',text:t})})
    .then(function(r){return r.json();}).then(function(j){ if(j&&j.ok){ logEvent('Support issue', t.slice(0,80)+(_shots.length?(' · '+_shots.length+' screenshot'+(_shots.length>1?'s':'')):'')); window.__supShots=[]; closeModal(); toast('✅ Sent to support — thank you'); } else { toast('⚠ '+((j&&j.error)||'Could not send — try again')); } })
    .catch(function(){ toast('⚠ Could not reach the hub'); }); }
/* @admin — marks a support ticket fixed */
function resolveSupport(id){ if(!can('reports')){ denyMsg(); return; } if(!(typeof SYNC!=='undefined' && SYNC.apiBase)) return;
  fetch(SYNC.apiBase+'/api/support/resolve',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey()},body:JSON.stringify({id:id,by:empName()||''})})
    .then(function(r){return r.json();}).then(function(){ loadSupportInbox(); }).catch(function(){ toast('⚠ Could not update'); }); }
  return { supportModal: supportModal, loadSupportInbox: loadSupportInbox, supShotPaste: supShotPaste, supShotAdd: supShotAdd, supShotDrop: supShotDrop, submitSupport: submitSupport, resolveSupport: resolveSupport, supPicPick: supPicPick, supCount: supCount };
}
const supM = require('../aggregates/support');
/* @admin @render @input */
function supCountIn(doc, max) {
  const el = doc && doc.getElementById ? doc.getElementById('supCount') : null; if (!el) return;
  const box = doc.getElementById('supText'), n = String((box && box.value) || '').length, m = max || supM.TEXT_MAX, num = function (x) { return String(Math.round(Number(x) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
  el.textContent = n >= m ? 'The box is full — ' + num(m) + ' characters is the most one ticket takes; send the rest as a second ticket' : n ? num(n) + ' of ' + num(m) + ' characters' : 'Up to ' + num(m) + ' characters';
}
/* @admin @feedback @fact @port */
function kitFor(events, ctx) {
  const c0 = ctx || {};
  const answer = function (j) { return Promise.resolve({ json: function () { return Promise.resolve(j); } }); };
  const fetchV2 = function (url, init) {
    const u = String(url); let p = {}; try { p = JSON.parse((init && init.body) || '{}'); } catch (e) {}
    if (/\/api\/support$/.test(u) && !(init && init.method === 'POST')) return answer({ ok: true, support: supM.fold(c0.events ? c0.events() : events).open.filter(supM.isReport) });
    if (/\/api\/support$/.test(u)) {
      const text = String(p.text || '').trim(); if (!text) return answer({ ok: false, error: 'Type the problem first.' });
      if (text.length > supM.TEXT_MAX) return answer({ ok: false, error: 'The note is ' + text.length + ' characters — one ticket takes up to ' + supM.TEXT_MAX + '. Shorten it, or send the rest as a second ticket. Nothing was sent.' });
      const shots = (Array.isArray(p.shots) ? p.shots : []).map(function (x) { return String(x || ''); }).filter(function (x) { return supM.SHOT.test(x); }).slice(0, 4);
      const id = 'sup' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const ok = c0.record ? c0.record('support.opened', id, { id: id, text: text, shots: shots, ws: String(p.ws || '').slice(0, 60), by: String(p.by || '').slice(0, 60), store: p.store != null ? String(p.store).slice(0, 8) : '', screen: String(p.screen || '').slice(0, 40) }) : false;
      return answer(ok ? { ok: true, id: id } : { ok: false, error: 'Could not save the ticket' });
    }
    if (/\/api\/support\/resolve$/.test(u)) { const ok = c0.record ? c0.record('support.resolved', String(p.id || ''), { id: String(p.id || ''), by: String(p.by || '').slice(0, 60) }) : false; return answer({ ok: !!ok }); }
    return Promise.reject(new Error('not a hub path'));
  };
  return kit({ S: function () { return { supportUrl: c0.supportUrl || '' }; }, can: c0.can, modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, document: c0.document, window: c0.window,
    SYNC: { apiBase: 'v2' }, fetch: fetchV2, photoUpload: c0.photoUpload, photoFetch: c0.photoFetch, wsName: c0.wsName, empName: c0.empName, state: c0.state, denyMsg: c0.denyMsg, FileReader: c0.FileReader,
    Image: c0.Image, URL: c0.URL, textMax: supM.TEXT_MAX,
    val: function (id) { const e = c0.document && c0.document.getElementById ? c0.document.getElementById(id) : null; return e ? e.value : ''; } });
}
module.exports = { kit: kit, kitFor: kitFor, supCountIn: supCountIn };
