/* @rack @route @fact — the camera for alterations, its buttons, and its link to the records (src/vanscan/02-alterations.js) */
/* @render @scan @route */
function rkAltModalHtml(){
  return '<div id="rkalttop">'+rkAltTopHtml()+'</div>'+
    '<div style="position:relative"><video id="rkvid" autoplay playsinline muted onclick="rkRefocus()" title="tap to refocus" style="width:100%;max-height:300px;background:#111;border-radius:8px;object-fit:cover"></video><div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:66%;aspect-ratio:1.9/1;border:3px solid #7af7ee;border-radius:10px;box-shadow:0 0 0 3px rgba(0,0,0,.25);pointer-events:none"></div><div id="rkokflash" style="position:absolute;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;background:rgba(20,140,70,.85);color:#fff;border-radius:8px;opacity:0;transition:opacity .15s;pointer-events:none;text-align:center"></div></div>'+
    '<div class="row" style="margin-top:6px;gap:6px;align-items:center"><button class="back" id="rktorch" onclick="rkToggleTorch()" style="display:none">🔦</button><span id="rkzoom" style="display:none;white-space:nowrap"><button class="back" onclick="rkZoom(-1)">－</button> <span id="rkzoomlbl" style="font-weight:700;font-size:13px">2×</span> <button class="back" onclick="rkZoom(1)">＋</button></span><span id="rkmsg" class="muted" style="flex:1;font-size:13px;text-align:right">Aim at a ticket…</span></div>'+
    '<div class="row" style="margin-top:8px"><button class="btn green" style="flex:1;font-size:16px;padding:13px;font-weight:800" onclick="rkSnapInPage()">📸 Snap — instant</button></div>'+
    '<input type="file" id="rksnap" accept="image/*" capture="environment" style="display:none" onchange="rkSnapDecode(this.files&&this.files[0])">'+
    '<div id="rkdiag" class="muted" style="margin-top:4px;font-size:11px;text-align:center;color:#98a2ad"></div>'+
    '<div style="margin-top:8px;font-size:12px;color:#8a5a12">Or type the last 4 of the ticket # (or the whole #) and hit Enter:</div>'+
    '<input id="rkin" autocomplete="off" inputmode="text" placeholder="type ticket # + Enter" style="margin-top:2px;font-size:17px;padding:11px" onkeydown="if(event.key===\'Enter\'){routeAltStopDo(this.value);this.value=\'\';}">'+
    '<div id="rklist" style="margin-top:12px">'+rkAltListHtml()+'</div>'+
    '<div id="rkaltbtns" class="row end" style="margin-top:8px;gap:8px">'+rkAltBtnsHtml()+'</div>';
}
/* @route @scan */
function rkAltPh(){ var p=(window.__rkAlt||{}).phase; return (p==='out'||p==='back')?p:''; }
/* @render @scan @route */
function rkAltTopHtml(){ var a=window.__rkAlt||{}, ph=rkAltPh(), ex=function(t){ return '<p class="muted" style="margin:0 0 8px;font-size:13px">Expected: '+t+'</p>'; };
  if(ph==='out') return '<h2 style="margin:0 0 4px">🧵 Dropping off — '+esc(a.name||'')+'</h2><p class="muted" style="margin:0 0 6px"><b>Step 1 of 2.</b> Scan each ticket you are LEAVING at the tailor. Then tap Next to scan what comes back.</p>'+(a.going!=null?ex((+a.going||0)+' to drop off'):'');
  if(ph==='back') return '<h2 style="margin:0 0 4px">🏠 Picking up — '+esc(a.name||'')+'</h2><p class="muted" style="margin:0 0 6px"><b>Step 2 of 2.</b> Scan each ticket you are BRINGING BACK from the tailor. Tap Done when you have them all.</p>'+(a.at!=null?ex((+a.at||0)+' at the tailor'):'');
  return '<h2 style="margin:0 0 4px">🧵 Alterations — '+esc(a.name||'')+'</h2><p class="muted" style="margin:0 0 6px">Scan each alterations ticket — dropping off or picking up. Nothing to answer.</p>'+(a.going!=null?ex((+a.going||0)+' to drop off · '+(+a.at||0)+' at the tailor'):''); }
/* @render @scan @route */
function rkAltBtnsHtml(){ var ph=rkAltPh();
  if(ph==='out') return '<button class="btn green" style="flex:1;font-size:16px;padding:12px;font-weight:800" onclick="rkAltPhase(\'back\')">Next: picking up →</button>';
  if(ph==='back') return '<button class="back" onclick="rkAltPhase(\'out\')">← Dropping off</button><button class="btn green" onclick="rkAltDone()">Done</button>';
  return '<button class="btn green" onclick="routeRackStop()">Done</button>'; }
/* @route @scan */
function rkAltPhase(p){ var a=window.__rkAlt; if(!a || (p!=='out' && p!=='back')) return; a.phase=p; window.__rkLast={}; window.__rkAltLeft={}; rkSaveState();
  var t=document.getElementById('rkalttop'), b=document.getElementById('rkaltbtns'); if(t) t.innerHTML=rkAltTopHtml(); if(b) b.innerHTML=rkAltBtnsHtml(); rkRefreshList();
  rkFlash(p==='back'?'Step 2 — scan what comes BACK from the tailor…':'Step 1 — scan what you are dropping off…',true); }
/* @route @scan */
function rkAltDone(){ var n=(window.__rkAltAsk||[]).filter(Boolean).length; if(n){ rkFlash('❓ Answer the '+(n===1?'question':n+' questions')+' on this screen first — or tap Leave it',false); rkBeep(false); return; } routeRackStop(); }
/* @render @scan @route */
function rkAltAskHtml(){ var ask=(window.__rkAltAsk||[]).filter(Boolean), say={back:'🏠 Picking it up', out:'🧵 Dropping it off', leave:'Leave it'};
  if(!ask.length) return '';
  return '<div style="border:2px solid #d68910;background:#fef5e7;border-radius:8px;padding:8px 10px;margin-top:6px"><div style="font-weight:800">❓ '+(ask.length===1?'1 ticket needs':ask.length+' tickets need')+' an answer — nothing is recorded until you tap one</div>'+
    ask.map(function(a){ return '<div style="margin-top:8px"><b>'+esc(a.number)+'</b> <span style="color:#5d6a79">'+esc(a.name||'')+'</span><div style="font-size:13px;margin:2px 0 6px">'+esc(a.why||'')+'</div><div class="row" style="gap:6px;flex-wrap:wrap">'+
      (a.choices||[]).map(function(c){ return '<button class="'+(c==='leave'?'back':'btn green')+'" data-id="'+esc(a.id)+'" data-v="'+esc(c)+'" onclick="rkAltAnswer(this.dataset.id,this.dataset.v)">'+esc(say[c]||c)+'</button>'; }).join('')+'</div></div>'; }).join('')+'</div>'; }
/* @rack @scan @render */
function rkAltListHtml(){ var sess=window.__rkSession||[], row=function(s){ return '<div class="list-item" style="padding:6px 9px"><div><b>'+esc(s.number)+'</b> <span class="muted">'+esc(s.name||'')+'</span></div><span style="color:#1e8449;font-weight:800">✓</span></div>'; };
  var box=function(t,l){ return '<div style="font-weight:800;margin-top:6px">'+t+' ('+l.length+')</div><div style="max-height:130px;overflow:auto;margin-top:4px;border:1px solid #e2e6ec;border-radius:8px">'+(l.length?l.map(row).join(''):'<div class="muted" style="padding:8px">None yet.</div>')+'</div>'; };
  var d=box('🧵 Dropped off',sess.filter(function(s){ return !!s && /^alt:/.test(s.key||''); }).reverse()), b=box('🏠 Picked up',sess.filter(function(s){ return !!s && /^altback:/.test(s.key||''); }).reverse());
  return rkAltAskHtml()+(rkAltPh()==='back'?b+d:d+b); }
/* @rack @scan @render — the scanner's one message line */
function rkFlash(msg,ok){ var m=document.getElementById('rkmsg'); if(m) m.innerHTML='<b style="color:'+(ok?'#1e8449':'#c0392b')+'">'+esc(msg)+'</b>'; }
/* @rack @scan — a high beep for a load, a low one for a refusal, so the driver never has to watch the screen */
function rkBeep(ok){ try{ var a=window.__rkAudio; if(!a){ a=window.__rkAudio=new (window.AudioContext||window.webkitAudioContext)(); } if(a.state==='suspended') a.resume();
  var o=a.createOscillator(), g=a.createGain(); o.type='sine'; o.frequency.value=ok?920:300; o.connect(g); g.connect(a.destination); var t=a.currentTime;
  g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(0.35,t+0.01); g.gain.exponentialRampToValueAtTime(0.0001,t+(ok?0.16:0.28)); o.start(t); o.stop(t+(ok?0.18:0.3)); }catch(e){} }
/* @rack @scan — the big green ✓ over the camera with the order # and where it went */
function rkBigOK(num,rack){ var box=document.getElementById('rkokflash'); if(!box) return; box.innerHTML='<div style="font-size:44px;line-height:1">✓</div><div style="font-size:22px;font-weight:900;margin-top:4px">'+esc(num)+'</div>'+(rack?'<div style="font-size:17px;margin-top:2px">📍 '+esc(rack)+'</div>':''); box.style.display='flex'; box.style.opacity='1'; clearTimeout(window.__rkOkT); window.__rkOkT=setTimeout(function(){ box.style.opacity='0'; setTimeout(function(){ if(box) box.style.display='none'; },200); },850); }
/* @rack @scan — refuses a misread */
function rkLooksValid(raw){ var f=String(raw||'').replace(/\s/g,''); if(/^ALT-/i.test(f)) return rkLooksValid(altOrderCode(f));     return /^\d{1,2}-\d{2}-\d{2}-\d{2}-\d{3,}(-\d+)?$/.test(f) || /^[12]\d{7}$/.test(f.replace(/-/g,'')); }
/* @rack @scan — act on a scan the FIRST time it reads clean */
function rkOnCode(raw){ raw=(raw||'').trim(); if(!raw) return;
  if(!rkLooksValid(raw)) return;
  var now=Date.now(); window.__rkLast=window.__rkLast||{}; if(window.__rkLast[raw]&&(now-window.__rkLast[raw])<2500) return; window.__rkLast[raw]=now; window.__rkLastHit=now; if(window.__rkAlt){ routeAltStopDo(raw.replace(/^ALT-/i,'')); return; } if(/^ALT-/i.test(raw)){ routeAltDo(raw.replace(/^ALT-/i,'')); return; } routeRackDo(raw,true); }
/* @rack @scan — the 🔦 flashlight on and off where the phone lets the browser */
function rkToggleTorch(){ try{ var st=window.__rkStream; if(!st) return; var tr=st.getVideoTracks()[0]; if(!tr) return; var want=!window.__rkTorch;
  tr.applyConstraints({advanced:[{torch:want}]}).then(function(){ var on=false; try{ on=!!(tr.getSettings&&tr.getSettings().torch); }catch(e){} window.__rkTorch=on; var b=document.getElementById('rktorch'); if(b){ b.textContent=on?'🔦 ON':'🔦'; b.className=on?'btn':'back'; } if(want&&!on) toast('This phone won’t let the browser control the flashlight — swipe down and turn on the phone’s own flashlight.'); })
    .catch(function(){ window.__rkTorch=false; var b=document.getElementById('rktorch'); if(b){ b.textContent='🔦'; b.className='back'; } toast('This phone won’t let the browser control the flashlight — use the phone’s own flashlight (swipe down).'); }); }catch(e){} }
/* @rack @scan — the phone's own BarcodeDetector for the formats asked, or any, or none */
function makeRkDet(fmts){ try{ return new window.BarcodeDetector(fmts&&fmts.length?{formats:fmts}:undefined); }catch(e){ try{ return new window.BarcodeDetector(); }catch(e2){ return null; } } }
/* @route @rack @scan — the camera version of that */
function routeRackCam(){ try{ window.__rkEngine='native';
  var prefer=['code_128','code_39','qr_code'];
  function begin(fmts){
    try{ if(window.__rkInt){ clearInterval(window.__rkInt); window.__rkInt=null; } if(window.__rkStream){ window.__rkStream.getTracks().forEach(function(t){t.stop();}); window.__rkStream=null; } }catch(e){}
    var det=makeRkDet(fmts); if(!det){ rkFlash('Scanner unavailable — type the order #',false); return; }
    navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080},focusMode:{ideal:'continuous'}}}).then(function(st){
      window.__rkStream=st; var v=document.getElementById('rkvid'); if(!v){ st.getTracks().forEach(function(t){t.stop();}); return; }
      v.srcObject=st; try{ v.play(); }catch(e){}
      try{ var tr=st.getVideoTracks()[0]; window.__rkTrack=tr; if(tr){ var caps=tr.getCapabilities?tr.getCapabilities():{};
        var tb=document.getElementById('rktorch'); if(tb) tb.style.display='';
        tr.applyConstraints({advanced:[{torch:true}]}).then(function(){ var on=false; try{ on=!!(tr.getSettings&&tr.getSettings().torch); }catch(e){} window.__rkTorch=on; if(tb){ tb.textContent=on?'🔦 ON':'🔦'; tb.className=on?'btn':'back'; } }).catch(function(){ window.__rkTorch=false; if(tb){ tb.textContent='🔦'; tb.className='back'; } });
        if(caps.zoom){ window.__rkZoomCaps=caps.zoom; var zb=document.getElementById('rkzoom'); if(zb) zb.style.display=''; window.__rkZoom=caps.zoom.min||1; var zl=document.getElementById('rkzoomlbl'); if(zl) zl.textContent=(window.__rkZoom).toFixed(1)+'×'; }
        if(tr.applyConstraints&&caps.focusMode&&caps.focusMode.indexOf&&caps.focusMode.indexOf('continuous')>=0) tr.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(function(){});
      } }catch(e){}
      var cv=document.createElement('canvas'); window.__rkCanvas=cv; var ctx=cv.getContext('2d',{willReadFrequently:true});
      window.__rkScan=true; rkFlash('Scanning… aim at a barcode',true);
      var busy=false, busyAt=0, stalls=0;
      window.__rkInt=setInterval(function(){
        if(!window.__rkScan) return; var v2=document.getElementById('rkvid'); if(!v2){ routeRackStop(); return; }
        if(v2.readyState<2 || !v2.videoWidth) return;
        try{ if(v2.paused) v2.play(); }catch(e){}
        if(busy){ if(Date.now()-busyAt<800) return; busy=false; stalls++;
          if(stalls>=2){ stalls=0; rkFlash('Restarting camera…',true); begin(fmts); return; }
          det=makeRkDet(fmts)||det; }
        var vw=v2.videoWidth, vh=v2.videoHeight; var cw=Math.round(vw*0.92), chh=Math.round(vh*0.5); var cx=Math.round((vw-cw)/2), cy=Math.round((vh-chh)/2);
        if(cv.width!==cw) cv.width=cw; if(cv.height!==chh) cv.height=chh;
        try{ ctx.drawImage(v2, cx,cy,cw,chh, 0,0,cw,chh); }catch(e){ return; }
        busy=true; busyAt=Date.now();
        det.detect(cv).then(function(codes){ busy=false; stalls=0; if(codes&&codes.length){ for(var i=0;i<codes.length;i++) rkOnCode(codes[i].rawValue); } }).catch(function(){ busy=false; });
      }, 150);
    }).catch(function(e){ rkFlash('Camera blocked ('+(e&&e.name||'')+') — allow the camera, or type the #',false); });
  }
  if(window.BarcodeDetector.getSupportedFormats){ window.BarcodeDetector.getSupportedFormats().then(function(sf){ var use=prefer.filter(function(f){return sf.indexOf(f)>=0;}); begin(use.length?use:null); }).catch(function(){ begin(prefer); }); }
  else begin(prefer);
}catch(e){ rkFlash('This browser can’t scan — type the order #',false); } }
/* @rack @scan — zoom the camera in or out where the phone allows */
function rkZoom(dir){ try{ var tr=window.__rkTrack, caps=window.__rkZoomCaps; if(!tr||!caps){ toast('Zoom not available on this camera'); return; } var step=(caps.step&&caps.step>0)?caps.step:((caps.max-(caps.min||1))/10||1); var z=(window.__rkZoom||caps.min||1)+(dir>0?step*3:-step*3); z=Math.max(caps.min||1, Math.min(caps.max, z)); window.__rkZoom=z; tr.applyConstraints({advanced:[{zoom:z}]}).catch(function(){}); var lbl=document.getElementById('rkzoomlbl'); if(lbl) lbl.textContent=z.toFixed(1)+'×'; }catch(e){} }
/* @rack @scan — a tap on the picture asks the camera to focus again */
function rkRefocus(){ try{ var tr=window.__rkTrack; if(tr&&tr.applyConstraints){ tr.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(function(){}); rkFlash('Refocusing…',true); } }catch(e){} }
/* @route @scan — Done */
function routeRackStop(){ var _alt=window.__rkAlt||null; window.__rkScan=false; window.__rkMode=null; window.__rkIC=null; window.__rkBusyF=false; window.__rkBusyS=false; try{ localStorage.setItem(rkKey(), JSON.stringify({open:false, session:window.__rkSession||[], at:Date.now(), alt:_alt||undefined})); }catch(e){} try{ if(window.__rkZx){ window.__rkZx.reset(); window.__rkZx=null; } }catch(e){} try{ if(window.__rkInt){ clearInterval(window.__rkInt); window.__rkInt=null; } if(window.__rkStream){ window.__rkStream.getTracks().forEach(function(t){t.stop();}); window.__rkStream=null; } }catch(e){} window.__rkCanvas=null; window.__rkTrack=null; window.__rkZoom=null; window.__rkZoomCaps=null; window.__rkPending=null; var _n=(window.__rkSession||[]).length, _ss=(window.__rkSession||[]).slice(); window.__rkSession=null; window.__rkAltAsk=null; window.__rkLast=null; window.__rkTorch=false; closeModal(); if(_alt){ window.__rkAlt=null; altStopDone(_alt,_ss); return; } if(_n) toast('✓ Racked '+_n+' order'+(_n>1?'s':'')+' this session'); }
/* @route @rack @scan — loads one order onto the van */
function routeRackDo(v,keepGoing){ v=(v||'').trim(); if(!v) return; var f=findByScan(v);
  if((!f||!f.order) && /^\d{2,6}$/.test(v)){
    var suf=v; var cands=(DB.orders||[]).filter(function(o){ return o.status!=='PickedUp' && o.status!=='Void' && String(o.number||'').replace(/-/g,'').replace(/\D/g,'').endsWith(suf); });
    if(cands.length===1){ f={order:cands[0],line:null}; }
    else if(cands.length>1){ rkFlash(cands.length+' orders end in '+suf+' — type more digits',false); return; }
  }
  if(!f||!f.order){ if(keepGoing) rkFlash('“'+v+'” — not found, try again',false); else toast('Order "'+v+'" not found'); return; }
  var o=f.order, sp=f.split||null;
  var skey=o.id+(sp?'#'+sp.number:''); var dispNum=sp?sp.number:o.number;
  if((window.__rkSession||[]).some(function(s){return (s.key||s.id)===skey;})){ rkFlash(dispNum+' already scanned',true); return; }
  if(o.status==='PickedUp'||o.status==='Void'){ rkFlash(o.number+' — '+o.status+', skipped',false); return; }
  if(o.status==='Split'){ rkFlash(o.number+' became bag invoices — scan each BAG ticket instead',false); return; }
  if(o.alterations && o.status!=='Ready' && o.status!=='Racked'){
    if(o.rackLoc==='🧵 Out to Alterations' || (!o.altBackAt && (o.status==='Received'||o.status==='Detailed'))){ routeAltDo(o.number); return; }
    rkFlash('🧵 '+o.number+' is alterations — it is racked at the store, never on the van (to send it out, scan its ALT- code)',false); return; }
  var held=hold(o); if(held){ if(keepGoing) rkFlash(held,false); else toast(held); return; }
  var loc='🚚 '+truckVan(); var allLoaded=true, bagsDone=0, bagsTotal=0;
  if(sp){ sp.rackLoc=loc; o.rackLoc=loc;
    bagsTotal=(o.splits||[]).length; bagsDone=(o.splits||[]).filter(function(s){ return s.rackLoc; }).length; allLoaded=(bagsDone>=bagsTotal);
    if(allLoaded) o.status='Racked';
    o._t=hlcNow(); saveDB();
    logEvent('Racked (route)', dispNum+' @ '+(sp.rackLoc||loc)+' · '+bagsDone+'/'+bagsTotal+' bags'+(allLoaded?' — ALL LOADED':''));
  } else { setRackLoc(o,loc,{mode:'overwrite'}); o.status='Racked'; saveDB(); logEvent('Racked (route)', o.number+(o.rackLoc?' @ '+o.rackLoc:'')); }
  var c=cust(o.customerId)||{}; window.__rkSession=window.__rkSession||[]; window.__rkSession.push({key:skey,id:o.id,number:dispNum,name:(custListLabel(c)).replace(/(^, )|(, $)/,'').trim(),rack:(sp?sp.rackLoc:o.rackLoc)||'',at:Date.now()}); rkSaveState();
  try{ if(navigator.vibrate) navigator.vibrate([60,40,60]); }catch(e){}
  var okMsg='✓ '+(sp?('Bag '+dispNum+' — '+bagsDone+'/'+bagsTotal+' loaded'+(allLoaded?' · ORDER COMPLETE':'')):('Racked '+o.number+(o.rackLoc?' @ '+o.rackLoc:'')));
  if(keepGoing){ rkFlash(okMsg,true); rkRefreshList(); rkBeep(true); rkBigOK(dispNum,(sp&&!allLoaded)?(bagsDone+'/'+bagsTotal+' bags'):o.rackLoc); }
  else { routeRackStop(); toast(okMsg); }
}
  return { esc: esc, loadZXing: loadZXing, loadZBar: loadZBar, rkZbarFile: rkZbarFile, rkSaveState: rkSaveState, rkLoadState: rkLoadState, rkLoadSession: rkLoadSession, routeRack: routeRack, routeRackZbar: routeRackZbar, rkFrameLoop: rkFrameLoop, rkStillLoop: rkStillLoop, rkDiag: rkDiag, rkSnapInPage: rkSnapInPage, rkSnapFrame: rkSnapFrame, rkSnapDecode: rkSnapDecode, rkSnapZXFallback: rkSnapZXFallback, routeRackZX: routeRackZX, rkWireTrack: rkWireTrack, rkModalHtml: rkModalHtml, rkListHtml: rkListHtml, rkRefreshList: rkRefreshList, rkFlash: rkFlash, rkBeep: rkBeep, rkBigOK: rkBigOK, rkLooksValid: rkLooksValid, rkOnCode: rkOnCode, rkToggleTorch: rkToggleTorch, makeRkDet: makeRkDet, routeRackCam: routeRackCam, rkZoom: rkZoom, rkRefocus: rkRefocus, routeRackStop: routeRackStop, routeRackDo: routeRackDo, rkKey: rkKey, rkAltLoadState: rkAltLoadState, rkAltModalHtml: rkAltModalHtml, rkAltListHtml: rkAltListHtml, rkAltPh: rkAltPh, rkAltTopHtml: rkAltTopHtml, rkAltBtnsHtml: rkAltBtnsHtml, rkAltPhase: rkAltPhase, rkAltDone: rkAltDone, rkAltAskHtml: rkAltAskHtml };
}
const routeM = require('./route'), searchM = require('./search');
const altOrderCode = require('./altpieces').altOrderCode;
/* @rack @route @fact */
function loadFacts(os, st0, rl0) {
  const facts = [];
  os.forEach(function (o) { const was = st0[o.id], wasLoc = rl0[o.id] || '', loc = o.rackLoc || '';
    if (was == null || (o.status === was && loc === wasLoc)) return; st0[o.id] = o.status; rl0[o.id] = loc; if (!loc) return;
    if (was === 'Ready' || was === 'Racked') { if (loc === wasLoc) return; const mv = { orderId: o.id, where: loc.slice(0, 40) }; if (wasLoc) mv.from = wasLoc.slice(0, 40); facts.push({ type: 'order.moved', key: o.id, payload: mv }); }
    else facts.push({ type: 'order.ready', key: o.id, payload: { orderId: o.id, where: loc.slice(0, 40) } }); });
  return facts;
}
/* @rack @scan @route */
function kitFor(book, orders, customers, money, ui) {
  const u = ui || {}, rk = routeM.kitFor(book, orders, customers, money, []);
  const v2o = Object.create(null); (orders || []).forEach(function (o) { v2o[o.id] = o; });
  const hold = u.hold ? function (o) { return (v2o[o.id] && u.hold(v2o[o.id])) || ''; } : null;
  const os = (orders || []).map(function (o) { return rk.orderById[o.id]; }).filter(Boolean);
  os.forEach(function (o) { if (o.status === 'Ready' && rk.onTheVan(o)) o.status = 'Racked'; });
  const st0 = Object.create(null), rl0 = Object.create(null); os.forEach(function (o) { st0[o.id] = o.status; rl0[o.id] = o.rackLoc || ''; });
  let sk0 = null;
  const findByScan = function (code) { const sk = sk0 || (sk0 = searchM.kitFor({ pricebook: book, customers: customers, orders: orders, money: money }, {})), r = sk.findByScan(code); if (!r || !r.order) return r; return { order: rk.orderById[r.order.id] || null, line: r.line || null }; };
  const saveDB = function () { const facts = loadFacts(os, st0, rl0); if (facts.length && u.onSave) u.onSave(facts); };
  return kit({ window: u.window, document: u.document, navigator: u.navigator, localStorage: u.localStorage, setTimeout: u.setTimeout, clearTimeout: u.clearTimeout, setInterval: u.setInterval, clearInterval: u.clearInterval,
    modal: u.modal, closeModal: u.closeModal, toast: u.toast, DB: { orders: os }, cust: function (id) { return rk.custById[id] || null; }, custListLabel: rk.custListLabel, findByScan: findByScan,
    truckVan: u.truckVan, setRackLoc: function (o, loc) { o.rackLoc = loc; }, saveDB: saveDB, routeAltDo: u.routeAltDo, routeRackDo: u.routeRackDo, routeAltStopDo: u.routeAltStopDo, altStopDone: u.altStopDone, hold: hold });
}
module.exports = { kit: kit, kitFor: kitFor, loadFacts: loadFacts };
