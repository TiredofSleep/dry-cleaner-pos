'use strict';
function kit(env) {
  var hubKey = env.hubKey || function () { return ''; }, toast = env.toast || function () {}, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, fetch = env.fetch || function () { return Promise.reject(new Error('no hub')); }, SYNC = env.SYNC || { apiBase: '' }, syncDev = env.syncDev || function () { return ''; }, empName = env.empName || function () { return ''; }, wsName = env.wsName || function () { return ''; }, location = env.location || { origin: '', pathname: '/', search: '', hash: '', reload: function () {} }, document = env.document || { getElementById: function () { return null; } }, qrPngDataURL = env.qrPngDataURL || function () { return Promise.resolve(''); }, localStorage = env.localStorage || { setItem: function () {}, getItem: function () { return null; } }, history = env.history || { replaceState: function () {} }, setTimeout = env.setTimeout || function (f) { f(); }, navigator = env.navigator || {}, deviceType = env.deviceType || function () { return ''; };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @render — the Close footer almost every dialog ends with—one definition, so they cannot drift apart by a few pixels the way eight hand-written copies had */
function rowClose(label){ return '<div class="row end"><button class="btn" onclick="closeModal()">'+(label||'Close')+'</button></div>'; }
/* @hub @admin — mint a code on a station that is already connected */
function setupMakeCode(){
  if(!hubKey()){ toast('Connect THIS device first — it needs the key before it can hand one out'); return; }
  modal('<div style="text-align:center;padding:6px"><div style="font-size:34px">📱</div><h2 style="margin:6px 0">Asking the hub…</h2></div>');
  fetch(SYNC.apiBase+'/api/setup-code',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey(),'x-dcpos-device':syncDev()},
    body:JSON.stringify({by:empName()||wsName()||''})})
    .then(function(r){ return r.json(); })
    .then(function(j){
      if(!j||!j.ok){ modal('<h2>📱 Couldn\'t make a code</h2><p>'+esc((j&&j.error)||'The hub didn\'t answer.')+'</p>'+rowClose()); return; }
      var url=(location.origin&&location.origin.indexOf('http')===0?location.origin:'')+location.pathname+'#setup='+encodeURIComponent(j.code);
      var mins=Math.max(1,Math.round((j.ttlSec||900)/60));
      modal('<div style="text-align:center"><div style="font-size:34px">📱</div><h2 style="margin:6px 0">Set up a phone</h2>'+
        '<p class="muted" style="max-width:420px;margin:0 auto 10px">On the new phone, open the POS and tap <b>Set up this device</b>, then type this code.</p>'+
        '<div style="font-family:ui-monospace,Consolas,monospace;font-size:40px;font-weight:800;letter-spacing:6px;color:#1666b0;margin:10px 0">'+esc(String(j.code).slice(0,3))+' '+esc(String(j.code).slice(3))+'</div>'+
        '<div id="setupqr" style="margin:6px 0"></div>'+
        '<div style="background:#fff4e0;border:1px solid #e8a13a;border-radius:8px;padding:9px 11px;margin:10px auto 0;max-width:430px;text-align:left;font-size:13px">'+
        '⏳ Good for <b>'+mins+' minutes</b> and <b>one phone</b>. After that it is useless — get another.<br>'+
        '<span class="muted">Nobody needs to see the hub key. Don\'t read it out and don\'t text it.</span></div>'+
        '</div>'+rowClose());
      try{ qrPngDataURL(url,160).then(function(src){ var el=document.getElementById('setupqr');
        if(el&&src) el.innerHTML='<img alt="Scan to open the POS with this code" src="'+src+'" style="width:160px;height:160px;border:1px solid #d8dee6;border-radius:8px;background:#fff">'+
          '<div class="muted" style="font-size:12px;margin-top:4px">or scan this with a phone camera</div>'; }).catch(function(){}); }catch(e){}
    })
    .catch(function(){ modal('<h2>📱 Couldn\'t reach the hub</h2><p>Check this device is online, then try again.</p>'+rowClose()); });
}
/* @hub — on the NEW device */
function setupClaimAsk(prefill){
  modal('<div style="text-align:center"><div style="font-size:34px">📱</div><h2 style="margin:6px 0">Set up this device</h2>'+
    '<p class="muted" style="max-width:400px;margin:0 auto 10px">Ask for a setup code on a computer that is already connected — Admin → Devices → <b>Set up a phone</b>.</p></div>'+
    '<label>Setup code</label><input id="setupcode" value="'+esc(prefill||'')+'" placeholder="e.g. K7M P4X" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" style="font-size:26px;letter-spacing:4px;text-align:center;font-family:ui-monospace,Consolas,monospace" onkeydown="if(event.key===\'Enter\')setupClaimDo()">'+
    '<div id="setupmsg" style="min-height:20px;margin-top:6px;font-size:14px"></div>'+
    '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="setupClaimDo()">📡 Connect this device</button></div>');
  var e=document.getElementById('setupcode'); if(e) e.focus();
}
/* @hub — send the typed code with this device's name */
function setupClaimDo(){
  var el=document.getElementById('setupcode'); var msg=document.getElementById('setupmsg');
  var code=String((el&&el.value)||'').replace(/[^0-9a-z]/gi,'').toUpperCase();
  if(code.length<6){ if(msg){ msg.style.color='#c0392b'; msg.textContent='That code is 6 characters — check it and try again.'; } return; }
  if(msg){ msg.style.color=''; msg.textContent='Asking the hub…'; }
  fetch(SYNC.apiBase+'/api/setup-claim',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({code:code,device:(typeof deviceType==='function'?deviceType():'')+' · '+(navigator.platform||'')})})
    .then(function(r){ return r.json(); })
    .then(function(j){
      if(!j||!j.ok||!j.key){ if(msg){ msg.style.color='#c0392b'; msg.textContent=(j&&j.error)||'That didn\'t work. Ask for a fresh code.'; } return; }
      try{ localStorage.setItem('dcpos_huk',j.key); }catch(e){}
      if(msg){ msg.style.color='#1d7a3e'; msg.textContent='✅ Connected — loading the shop…'; }
      try{ if(location.hash.indexOf('setup=')>=0) history.replaceState(null,'',location.pathname+location.search); }catch(e){}
      setTimeout(function(){ try{ location.reload(); }catch(e){} },600);
    })
    .catch(function(){ if(msg){ msg.style.color='#c0392b'; msg.textContent='Couldn\'t reach the hub — check the phone is online.'; } });
}
/* @hub — a QR/link arrives as #setup=CODE */
function setupFromHash(){
  try{
    var m=/[#&]setup=([0-9A-Za-z]{4,12})/.exec(location.hash||''); if(!m) return;
    if(hubKey()) return;
    setupClaimAsk(m[1].toUpperCase());
  }catch(e){}
}
  return { setupMakeCode: setupMakeCode, setupClaimAsk: setupClaimAsk, setupClaimDo: setupClaimDo, setupFromHash: setupFromHash };
}
/* @hub @sync @identity */
function kitFor(ctx) {
  const c = ctx || {}, L = function () { return c.location || {}; };
  const post = function (p, body) { return c.post ? Promise.resolve(c.post(p, body)) : Promise.reject(new Error('no hub')); };
  const answer = function (j) { return { json: function () { return j; } }; };
  return kit({
    hubKey: function () { return c.token ? (c.token() || '') : ''; }, toast: c.toast, modal: c.modal, closeModal: c.closeModal,
    SYNC: { apiBase: '' }, syncDev: function () { return c.stationId || ''; }, empName: c.empName, wsName: function () { return c.stationId || ''; },
    location: { get origin() { return L().origin || ''; }, get pathname() { return L().pathname || '/'; }, get search() { return L().search || ''; }, get hash() { return L().hash || ''; }, reload: function () { if (c.connected) c.connected(); } },
    document: c.document, history: c.history, setTimeout: c.setTimeout, navigator: c.navigator, deviceType: c.deviceType,
    qrPngDataURL: function (text) { return Promise.resolve(c.qr ? c.qr(text) : ''); },
    localStorage: { getItem: function () { return null; }, setItem: function (k, v) { if (k === 'dcpos_huk' && c.setAccess) c.setAccess(String(v)); } },
    fetch: function (url, init) {
      let body = {}; try { body = JSON.parse((init && init.body) || '{}'); } catch (e) {}
      const u = String(url);
      if (/\/api\/setup-code$/.test(u)) return post('/v2/setup-code', { by: body.by, token: c.token ? c.token() : '' }).then(answer);
      if (/\/api\/setup-claim$/.test(u)) return post('/v2/setup-claim', { code: body.code, device: body.device, station: c.stationId || '' }).then(function (j) { return answer(j && j.ok && j.token ? { ok: true, key: j.token } : j); });
      return Promise.reject(new Error('no such hub path'));
    } });
}
module.exports = { kit: kit, kitFor: kitFor };
