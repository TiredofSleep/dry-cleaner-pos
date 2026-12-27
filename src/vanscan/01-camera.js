/* @rack @route @storage — the driver's camera reads tags in the van (src/vanscan/01-camera.js) */
'use strict';
function kit(env) {
  var window = env.window || {}, document = env.document || { getElementById: function () { return null; }, createElement: function () { return {}; } }, navigator = env.navigator || {}, localStorage = env.localStorage || { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} }, setTimeout = env.setTimeout || function () { return 0; }, clearTimeout = env.clearTimeout || function () {}, setInterval = env.setInterval || function () { return 0; }, clearInterval = env.clearInterval || function () {}, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, toast = env.toast || function () {}, DB = env.DB || { orders: [] }, cust = env.cust || function () { return null; }, custListLabel = env.custListLabel || function (c) { return ((c && c.last) || '') + ', ' + ((c && c.first) || ''); }, findByScan = env.findByScan || function () { return null; }, truckVan = env.truckVan || function () { return 'Van 1'; }, setRackLoc = env.setRackLoc || function (o, loc) { o.rackLoc = loc; }, saveDB = env.saveDB || function () {}, logEvent = env.logEvent || function () {}, hlcNow = function () { return 0; }, routeAltDo = env.routeAltDo || function () {}, routeRackDo = env.routeRackDo || routeRackDo, routeAltStopDo = env.routeAltStopDo || function () {}, altStopDone = env.altStopDone || function () {}, hold = env.hold || function () { return ''; };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @scan — load the barcode decoder only when a camera actually needs it */
function loadZXing(){ if(window.ZXing&&window.ZXing.BrowserMultiFormatReader) return Promise.resolve(true); if(window.__zxP) return window.__zxP;
  window.__zxP=new Promise(function(res){ var s=document.createElement('script'); s.src='/zxing.js'; s.async=true; s.onload=function(){ res(!!(window.ZXing&&window.ZXing.BrowserMultiFormatReader)); }; s.onerror=function(){ res(false); }; (document.head||document.documentElement).appendChild(s); });
  return window.__zxP; }
/* @storage @render @scan — loads the ZBar decoder */
function loadZBar(){ if(window.zbarWasm&&window.zbarWasm.scanImageData) return Promise.resolve(true); if(window.__zbP) return window.__zbP;
  window.__zbP=new Promise(function(res){ var s=document.createElement('script'); s.src='/zbar.js'; s.async=true; s.onload=function(){ res(!!(window.zbarWasm&&window.zbarWasm.scanImageData)); }; s.onerror=function(){ res(false); }; (document.head||document.documentElement).appendChild(s); });
  return window.__zbP; }
/* @scan @rack — decode a barcode out of a still photo, when the live camera cannot read it */
function rkZbarFile(file,cb){ var url=URL.createObjectURL(file); var im=new Image(); im.onload=function(){ try{
    var nw=im.naturalWidth||im.width, nh=im.naturalHeight||im.height, sc=Math.min(1,1600/nw), w=Math.round(nw*sc)||nw, h=Math.round(nh*sc)||nh;
    var cv=document.createElement('canvas'); cv.width=w; cv.height=h; var ctx=cv.getContext('2d',{willReadFrequently:true}); ctx.drawImage(im,0,0,w,h);
    var img=ctx.getImageData(0,0,w,h);
    window.zbarWasm.scanImageData(img).then(function(syms){ try{URL.revokeObjectURL(url);}catch(e){} var t=''; if(syms) for(var i=0;i<syms.length&&!t;i++){ try{ t=syms[i].decode(); }catch(e){} } cb(t||''); }).catch(function(){ try{URL.revokeObjectURL(url);}catch(e){} cb(''); });
  }catch(e){ try{URL.revokeObjectURL(url);}catch(e){} cb(''); } };
  im.onerror=function(){ try{URL.revokeObjectURL(url);}catch(e){} cb(''); }; im.src=url; }
/* @rack @scan — keep this phone's scan list */
function rkSaveState(){ try{ localStorage.setItem(rkKey(), JSON.stringify({open:true, session:window.__rkSession||[], at:Date.now(), alt:window.__rkAlt||undefined, ask:(window.__rkAlt && window.__rkAltAsk && window.__rkAltAsk.length)?window.__rkAltAsk:undefined})); }catch(e){} }
/* @rack @scan — the scanner left OPEN within 3 hours */
function rkLoadState(){ try{ var s=JSON.parse(localStorage.getItem(rkKey())||'null'); if(s&&s.open&&(Date.now()-(s.at||0)<3*3600000)) return s; }catch(e){} return null; }
/* @rack @scan — the session list within 3 hours, open or closed */
function rkLoadSession(){ try{ var s=JSON.parse(localStorage.getItem(rkKey())||'null'); if(s&&(Date.now()-(s.at||0)<3*3600000)) return s; }catch(e){} return null; }
/* @route @rack @scan — scan orders onto the van */
function routeRack(){ var _sv=rkLoadSession(); if(window.__rkAlt && !(_sv && _sv.open && _sv.alt && _sv.alt.cid===window.__rkAlt.cid)) _sv=null;
  if(window.__rkAlt && _sv && _sv.alt && (_sv.alt.phase==='out'||_sv.alt.phase==='back')) window.__rkAlt.phase=_sv.alt.phase;    
  window.__rkSession=(_sv&&_sv.session)||[]; window.__rkAltAsk=(window.__rkAlt && _sv && Array.isArray(_sv.ask))?_sv.ask:[]; window.__rkAltLeft={}; window.__rkLast={};
  window.__rkTorch=false; window.__rkStartAt=Date.now(); window.__rkLastHit=0; rkSaveState();
  try{ if(!window.__rkAudio){ window.__rkAudio=new (window.AudioContext||window.webkitAudioContext)(); } if(window.__rkAudio.state==='suspended') window.__rkAudio.resume(); }catch(e){}
  modal(rkModalHtml()); if(_sv&&_sv.session&&_sv.session.length) toast(window.__rkAlt?('↩ Back at the alterations stop — '+_sv.session.length+' scanned already'):('↩ Back in the scanner — '+_sv.session.length+' still racked this session'));
  if(window.__rkAlt && window.__rkAltAsk.length) toast('❓ Back at the alterations stop — '+(window.__rkAltAsk.length===1?'1 ticket is':window.__rkAltAsk.length+' tickets are')+' waiting for your answer on this screen');
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||(window.__rkAlt&&window.__rkAlt.typed)){ rkFlash('No camera here — type the order # below.',false); return; }
  rkFlash('Starting scanner…',true);
  loadZBar().then(function(ok){ if(!window.__rkSession) return;
    if(ok&&window.zbarWasm){ rkDiag('engine: ZBar ✓ · starting camera…'); routeRackZbar(); return; }
    rkDiag('ZBar didn’t load — trying backup engine…');
    loadZXing().then(function(z){ if(!window.__rkSession) return;
      if(z&&window.ZXing){ rkDiag('engine: ZXing (backup)'); routeRackZX(); }
      else if('BarcodeDetector' in window){ rkDiag('engine: native (backup)'); routeRackCam(); }
      else { rkDiag('no live engine — use 📸 Snap or type the #'); rkFlash('Live scan unavailable — snap a photo or type the order # below.',false); } }); }); }
/* @route @scan — the primary engine */
function routeRackZbar(){ try{ window.__rkEngine='ZBar'; window.__rkScan=true; window.__rkBusyF=false; window.__rkBusyS=false; window.__rkMode='live'; rkFlash('Scanning… hold over a barcode',true);
  navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080},focusMode:{ideal:'continuous'}}}).then(function(st){
    if(!window.__rkScan){ st.getTracks().forEach(function(t){t.stop();}); return; }
    window.__rkStream=st; var v=document.getElementById('rkvid'); if(!v){ st.getTracks().forEach(function(t){t.stop();}); return; }
    v.srcObject=st; try{ v.play(); }catch(e){}
    window.__rkWireTries=0; setTimeout(rkWireTrack,700);
    rkFrameLoop();
    var track=st.getVideoTracks&&st.getVideoTracks()[0]; window.__rkIC=null; try{ if('ImageCapture' in window && track) window.__rkIC=new ImageCapture(track); }catch(e){ window.__rkIC=null; }
    if(window.__rkIC&&window.__rkIC.takePhoto) setTimeout(rkStillLoop,1000);
  }).catch(function(e){ rkDiag('camera blocked: '+(e&&e.name||'?')); rkFlash('Camera blocked ('+(e&&e.name||'')+') — snap a photo or type the #',false); });
}catch(e){ loadZXing().then(function(z){ if(z&&window.ZXing) routeRackZX(); else if('BarcodeDetector' in window) routeRackCam(); else rkFlash('Scanner error — snap a photo or type the #',false); }); } }
/* @rack @scan */
function rkFrameLoop(){ if(window.__rkInt){ try{clearInterval(window.__rkInt);}catch(e){} } var cv=document.createElement('canvas'); var ctx=cv.getContext('2d',{willReadFrequently:true});
  window.__rkInt=setInterval(function(){ if(!window.__rkScan) return;
    if(window.__rkBusyF){ if(Date.now()-(window.__rkBusyFAt||0)>3000){ window.__rkBusyF=false; } else return; }
    var vid=document.getElementById('rkvid'); if(!vid||!vid.videoWidth) return;
    var now=Date.now(); if(now-(window.__rkLastHit||window.__rkStartAt||now)>20000){ window.__rkLastHit=now; rkFlash('Still looking… get CLOSE so the barcode FILLS the frame — or 📸 Snap a photo / type the # below',false); }
    var vw=vid.videoWidth, vh=vid.videoHeight, sc=Math.min(1,1280/vw), w=Math.round(vw*sc), h=Math.round(vh*sc); if(cv.width!==w||cv.height!==h){ cv.width=w; cv.height=h; }
    try{ ctx.drawImage(vid,0,0,w,h); }catch(e){ return; } var img; try{ img=ctx.getImageData(0,0,w,h); }catch(e){ return; }
    window.__rkBusyF=true; window.__rkBusyFAt=Date.now();
    try{ window.zbarWasm.scanImageData(img).then(function(syms){ window.__rkBusyF=false; if(!window.__rkScan||!syms||!syms.length) return; for(var i=0;i<syms.length;i++){ var t=''; try{ t=syms[i].decode(); }catch(e){} if(t) rkOnCode(t); } }).catch(function(){ window.__rkBusyF=false; }); }catch(e){ window.__rkBusyF=false; }
  }, 150); }
/* @rack @scan — keep asking the camera for a frame while the scanner is open */
function rkStillLoop(){ if(!window.__rkScan||!window.__rkIC) return; if(window.__rkBusyS){ setTimeout(rkStillLoop,150); return; }
  window.__rkBusyS=true; var done=false;
  var wd=setTimeout(function(){ if(done) return; done=true; window.__rkBusyS=false; if(window.__rkScan) setTimeout(rkStillLoop,200); }, 2500);
  try{ window.__rkIC.takePhoto().then(function(blob){ if(done) return; done=true; clearTimeout(wd); rkZbarFile(blob,function(txt){ window.__rkBusyS=false; if(!window.__rkScan) return; if(txt) rkOnCode(txt); setTimeout(rkStillLoop, txt?900:350); }); })
    .catch(function(){ if(done) return; done=true; clearTimeout(wd); window.__rkBusyS=false; if(window.__rkScan) setTimeout(rkStillLoop,500); }); }
  catch(e){ if(!done){ done=true; clearTimeout(wd); window.__rkBusyS=false; if(window.__rkScan) setTimeout(rkStillLoop,500); } } }
/* @rack @scan — the scanner’s one-line status, so a camera that is not working says so */
function rkDiag(msg){ var d=document.getElementById('rkdiag'); if(d) d.textContent=msg||''; }
/* @rack @scan — 📸 Snap */
function rkSnapInPage(){ try{
  if(window.__rkIC && window.__rkIC.takePhoto){ rkFlash('📸 Snapping…',true); window.__rkIC.takePhoto().then(function(blob){ rkZbarFile(blob,function(txt){ if(txt){ rkOnCode(txt); } else { rkFlash('No code in that shot — get CLOSER (fill the frame) and snap again',false); } }); }).catch(function(){ rkSnapFrame(); }); return; }
  rkSnapFrame();
}catch(e){ var s=document.getElementById('rksnap'); if(s) s.click(); } }
/* @rack @scan — 📸 Snap without a still-capture camera */
function rkSnapFrame(){ try{ var vid=document.getElementById('rkvid');
  if(!(vid&&vid.videoWidth&&window.zbarWasm)){ var s=document.getElementById('rksnap'); if(s) s.click(); return; }
  rkFlash('📸 Snapping…',true); var cv=document.createElement('canvas'); cv.width=vid.videoWidth; cv.height=vid.videoHeight; var ctx=cv.getContext('2d',{willReadFrequently:true}); ctx.drawImage(vid,0,0); var img=ctx.getImageData(0,0,cv.width,cv.height);
  window.zbarWasm.scanImageData(img).then(function(syms){ var t=''; if(syms) for(var i=0;i<syms.length&&!t;i++){ try{ t=syms[i].decode(); }catch(e){} } if(t){ rkOnCode(t); } else { rkFlash('No code in that shot — get CLOSER (fill the frame) and snap again',false); } }).catch(function(){ rkFlash('Snap failed — try again, or use the camera-app link below',false); });
}catch(e){ var s=document.getElementById('rksnap'); if(s) s.click(); } }
/* @rack @scan — the last resort */
function rkSnapDecode(file){ var s=document.getElementById('rksnap'); if(s) s.value=''; if(!file) return; rkFlash('Reading photo…',true);
  loadZBar().then(function(ok){
    if(ok&&window.zbarWasm){ rkZbarFile(file,function(txt){ if(txt){ rkOnCode(txt); } else { rkSnapZXFallback(file); } }); }
    else { rkSnapZXFallback(file); } }); }
/* @rack @scan — ZXing's look at a photo ZBar could not read, before saying so */
function rkSnapZXFallback(file){ loadZXing().then(function(ok){ if(!ok||!window.ZXing){ rkFlash('No barcode read — hold so the barcode FILLS the frame (get close), keep it straight, snap again',false); return; }
    var hints=new Map(); try{ hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS,[ZXing.BarcodeFormat.CODE_128,ZXing.BarcodeFormat.CODE_39,ZXing.BarcodeFormat.QR_CODE,ZXing.BarcodeFormat.ITF]); hints.set(ZXing.DecodeHintType.TRY_HARDER,true); }catch(e){}
    var reader=new ZXing.BrowserMultiFormatReader(hints); var url=URL.createObjectURL(file);
    reader.decodeFromImageUrl(url).then(function(res){ try{URL.revokeObjectURL(url);}catch(e){} try{reader.reset();}catch(e){}
      if(res&&res.getText){ rkOnCode(res.getText()); } else { rkFlash('No barcode read — get closer so the barcode FILLS the frame, keep it straight, snap again',false); } })
      .catch(function(){ try{URL.revokeObjectURL(url);}catch(e){} try{reader.reset();}catch(e){} rkFlash('No barcode read — get closer so the barcode FILLS the frame, keep it straight, snap again',false); }); }); }
/* @route @scan — the first backup engine */
function routeRackZX(){ try{ window.__rkEngine='ZXing';
  var hints=new Map(); try{ hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS,[ZXing.BarcodeFormat.CODE_128,ZXing.BarcodeFormat.CODE_39,ZXing.BarcodeFormat.QR_CODE,ZXing.BarcodeFormat.ITF]); hints.set(ZXing.DecodeHintType.TRY_HARDER,true); }catch(e){}
  var reader=new ZXing.BrowserMultiFormatReader(hints,200); window.__rkZx=reader; window.__rkScan=true; rkFlash('Scanning… aim at a barcode',true);
  var constraints={audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}};
  reader.decodeFromConstraints(constraints, document.getElementById('rkvid'), function(result,err){ if(result&&window.__rkScan){ try{ rkOnCode(result.getText()); }catch(e){} } })
    .catch(function(e){ rkFlash('Camera blocked ('+(e&&e.name||'')+') — allow the camera, or type the #',false); });
  window.__rkWireTries=0; setTimeout(rkWireTrack,700);
}catch(e){ if('BarcodeDetector' in window){ routeRackCam(); } else rkFlash('Scanner error — type the order #',false); } }
/* @rack @scan — finds the running camera track for the 🔦 flashlight and zoom buttons, and says which engine and size are live */
function rkWireTrack(){ try{ var v=document.getElementById('rkvid'); if(!v||!v.srcObject){ if((window.__rkWireTries=(window.__rkWireTries||0)+1)<5) setTimeout(rkWireTrack,600); return; }
  var tr=v.srcObject.getVideoTracks&&v.srcObject.getVideoTracks()[0]; if(!tr) return; window.__rkStream=v.srcObject; window.__rkTrack=tr; var caps=tr.getCapabilities?tr.getCapabilities():{};
  try{ var _s=(tr.getSettings&&tr.getSettings())||{}; rkDiag((window.__rkEngine||'scan')+' ✓ · '+(window.__rkIC?'auto-snap+live · ':'live · ')+'camera '+(_s.width||v.videoWidth||'?')+'×'+(_s.height||v.videoHeight||'?')+(caps.torch?' · torch ok':' · no web-torch')); }catch(e){}
  var tb=document.getElementById('rktorch'); if(tb) tb.style.display='';
  tr.applyConstraints({advanced:[{torch:true}]}).then(function(){ var on=false; try{ on=!!(tr.getSettings&&tr.getSettings().torch); }catch(e){} window.__rkTorch=on; if(tb){ tb.textContent=on?'🔦 ON':'🔦'; tb.className=on?'btn':'back'; } }).catch(function(){ if(tb){ tb.textContent='🔦'; tb.className='back'; } });
  if(caps.zoom){ window.__rkZoomCaps=caps.zoom; var zb=document.getElementById('rkzoom'); if(zb) zb.style.display=''; window.__rkZoom=caps.zoom.min||1; var zl=document.getElementById('rkzoomlbl'); if(zl) zl.textContent=(window.__rkZoom).toFixed(1)+'×'; }
}catch(e){} }
/* @render @scan — the scanner screen */
function rkModalHtml(){ if(window.__rkAlt) return rkAltModalHtml(); var sess=window.__rkSession||[];
  return '<h2 style="margin:0 0 4px">📷 Rack orders</h2>'+
    '<p class="muted" style="margin:0 0 8px">Just hold the camera over each ticket’s barcode — it snaps &amp; racks automatically, one after another. Turn on the 🔦 flashlight if it’s dark on the truck.</p>'+
    '<div style="position:relative"><video id="rkvid" autoplay playsinline muted onclick="rkRefocus()" title="tap to refocus" style="width:100%;max-height:300px;background:#111;border-radius:8px;object-fit:cover"></video><div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:66%;aspect-ratio:1.9/1;border:3px solid #7af7ee;border-radius:10px;box-shadow:0 0 0 3px rgba(0,0,0,.25);pointer-events:none"></div><div id="rkokflash" style="position:absolute;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;background:rgba(20,140,70,.85);color:#fff;border-radius:8px;opacity:0;transition:opacity .15s;pointer-events:none;text-align:center"></div></div>'+
    '<div class="row" style="margin-top:6px;gap:6px;align-items:center"><button class="back" id="rktorch" onclick="rkToggleTorch()" style="display:none">🔦</button><span id="rkzoom" style="display:none;white-space:nowrap"><button class="back" onclick="rkZoom(-1)">－</button> <span id="rkzoomlbl" style="font-weight:700;font-size:13px">2×</span> <button class="back" onclick="rkZoom(1)">＋</button></span><span id="rkmsg" class="muted" style="flex:1;font-size:13px;text-align:right">Aim at a barcode…</span></div>'+
    '<div class="row" style="margin-top:8px"><button class="btn green" style="flex:1;font-size:16px;padding:13px;font-weight:800" onclick="rkSnapInPage()">📸 Snap to rack — instant</button></div>'+
    '<div class="muted" style="font-size:12px;margin-top:2px;text-align:center">Stubborn code? Tap 📸 Snap — it reads instantly, right here, no camera app. <span style="text-decoration:underline;cursor:pointer" onclick="var s=document.getElementById(\'rksnap\');if(s)s.click();">Use the phone\'s camera app instead</span></div>'+
    '<input type="file" id="rksnap" accept="image/*" capture="environment" style="display:none" onchange="rkSnapDecode(this.files&&this.files[0])">'+
    '<div id="rkdiag" class="muted" style="margin-top:4px;font-size:11px;text-align:center;color:#98a2ad"></div>'+
    '<div style="margin-top:8px;font-size:12px;color:#8a5a12">Or type the last 4 of the order # (or the whole #) and hit Enter:</div>'+
    '<input id="rkin" autocomplete="off" inputmode="text" placeholder="type order # + Enter" style="margin-top:2px;font-size:17px;padding:11px" onkeydown="if(event.key===\'Enter\'){routeRackDo(this.value,true);this.value=\'\';}">'+
    '<div style="margin-top:12px;font-weight:800">Racked this session (<span id="rkcount">'+sess.length+'</span>)</div>'+
    '<div id="rklist" style="max-height:170px;overflow:auto;margin-top:4px;border:1px solid #e2e6ec;border-radius:8px">'+rkListHtml()+'</div>'+
    '<div class="row end"><button class="btn green" onclick="routeRackStop()">Done</button></div>';
}
/* @rack @scan @render — the scanner's list of what this session loaded, newest first */
function rkListHtml(){ if(window.__rkAlt) return rkAltListHtml(); var sess=window.__rkSession||[]; if(!sess.length) return '<div class="muted" style="padding:8px">Nothing racked yet — scan a ticket.</div>';
  return sess.slice().reverse().map(function(s){ return '<div class="list-item" style="padding:6px 9px"><div><b>'+esc(s.number)+'</b> <span class="muted">'+esc(s.name||'')+(s.rack?' · 📍 '+esc(s.rack):'')+'</span></div><span style="color:#1e8449;font-weight:800">✓</span></div>'; }).join('');
}
/* @rack @scan @render — redraws the loaded list and its count after each load */
function rkRefreshList(){ var l=document.getElementById('rklist'); if(l) l.innerHTML=rkListHtml(); var c=document.getElementById('rkcount'); if(c) c.textContent=(window.__rkSession||[]).length; }
/* @rack @scan @route */
function rkKey(){ return window.__rkAlt?'dcpos_rkalt':'dcpos_rk'; }
/* @rack @scan @route */
function rkAltLoadState(){ try{ var s=JSON.parse(localStorage.getItem('dcpos_rkalt')||'null'); if(s&&s.open&&s.alt&&s.alt.cid&&(Date.now()-(s.at||0)<3*3600000)) return s; }catch(e){} return null; }
