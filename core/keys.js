/* @permission @screen @customer — staying signed in, the PIN pad, and the tiles of Home (src/keys/01-session.js) */
'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @keyboard @port */
function kit(env) {
  var state = env.state, DB = env.DB || { employees: [] }, window = env.window || {}, f2Search = env.f2Search || function () { searchPopup(); }, document = env.document, sessionStorage = env.sessionStorage, history = env.history || (env.window && env.window.history), toast = env.toast || function () {}, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, render = env.render || function () {}, go = env.go || function () {}, navTile = env.navTile || function () {}, ckOpenBadge = env.ckOpenBadge || function () { return 0; }, msgUnreadCount = env.msgUnreadCount || function () { return 0; }, can = env.can || function () { return false; }, createOrder = env.createOrder || function () {}, order = env.order || function () { return null; }, asmPrintBag = env.asmPrintBag || function () {}, reprintOrder = env.reprintOrder || function () {}, reprintBag = env.reprintBag || function () {}, splitByScan = env.splitByScan || function () { return null; }, findByScan = env.findByScan || function () { return null; }, searchResultsHTML = env.searchResultsHTML || function () { return ''; }, searchCustShown = env.searchCustShown || function () { return []; }, customerCard = env.customerCard || function () {}, validHsl = env.validHsl || function () { return false; }, hslOwner = env.hslOwner || function () { return null; }, quickMatches = env.quickMatches || function () { return []; }, quickFindHi = env.quickFindHi || function () {}, pickCustomer = env.pickCustomer || function () {}, newCustomerPrompt = env.newCustomerPrompt || function () {}, startQuick = env.startQuick || function () {}, newDetailOrder = env.newDetailOrder || function () {}, matchBagCode = env.matchBagCode || function () { return null; }, openBagOrder = env.openBagOrder || function () { return null; }, bagSecondAsk = env.bagSecondAsk || function () {}, custListLabel = env.custListLabel || function (c) { return (c && (c.first || c.last)) || ''; }, cust = env.cust || function () { return null; }, garmentByHsl = env.garmentByHsl || function () { return null; }, fmtPhone = env.fmtPhone || function (p) { return String(p || ''); }, updatePromise = env.updatePromise || function () {}, createExpressBag = env.createExpressBag || function () {}, wizGet = env.wizGet || function () { return null; }, wizBack = env.wizBack || function () {}, pickupFinish = env.pickupFinish || function () {}, pickupPrintReceipt = env.pickupPrintReceipt || function () {}, trailAdd = env.trailAdd || function () {}, trailSearch = env.trailSearch || function () {}, errNote = env.errNote || function () {};
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @input — read a form field by id without exploding when that field is not on the screen any more */
function val(id){ const e=document.getElementById(id); return e?e.value:''; }
/* @input @keyboard — the attributes that keep a browser */
function noHist(){ return 'autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore data-form-type="other" name="nh'+Math.random().toString(36).slice(2,9)+'"'; }
var STAY_MS=12*3600*1000;
/* @permission @route — begin a driving run */
function stayBegin(){ window.__stayLoggedIn=true; window.__stayUntil=Date.now()+STAY_MS; try{ saveSession(); }catch(e){} }
/* @permission @route — end the driver's stay-signed-in, so the next person must sign in */
function stayEnd(){ window.__stayLoggedIn=false; window.__stayUntil=0; }
/* @permission @startup — keep the signed-in operator across a reload */
function saveSession(){ try{ if(state.employeeId){ sessionStorage.setItem('dcpos_sess',JSON.stringify({e:state.employeeId,stay:!!window.__stayLoggedIn,until:(window.__stayUntil||0)})); } else { sessionStorage.removeItem('dcpos_sess'); } }catch(e){} }
/* @startup @permission — after a reload, sign the same person back in and land them on the screen they were on */
function restoreSession(){ try{ var s=JSON.parse(sessionStorage.getItem('dcpos_sess')||'null'); if(s&&s.e){ var e=(DB.employees||[]).find(function(x){ return x.id===s.e && x.active!==false; }); if(e){ state.employeeId=e.id; window.__stayLoggedIn=!!s.stay; window.__stayUntil=Number(s.until)||0; }     else { sessionStorage.removeItem('dcpos_sess'); } }
  var r=JSON.parse(sessionStorage.getItem('dcpos_resume')||'null'); sessionStorage.removeItem('dcpos_resume'); if(state.employeeId && r && r.screen && r.screen!=='home'){ state.screen=r.screen; state.params=r.params||{}; }
  }catch(e){} }
/* @permission @render — the tap-a-PIN number pad under a PIN box */
function pinPadHTML(inputId,submitJs){ var d=function(n){ return '<button type="button" onclick="pinPadKey(\''+inputId+'\',\''+n+'\')">'+n+'</button>'; };
  return '<div class="pinpad">'+d(1)+d(2)+d(3)+d(4)+d(5)+d(6)+d(7)+d(8)+d(9)+'<button type="button" onclick="pinPadKey(\''+inputId+'\',\'back\')">⌫</button>'+d(0)+'<button type="button" class="go" onclick="'+submitJs+'">✔</button></div>'; }
/* @permission @input — one PIN pad key */
function pinPadKey(id,k){ var el=document.getElementById(id); if(!el) return; if(k==='back') el.value=String(el.value||'').slice(0,-1); else el.value=String(el.value||'')+k; try{ el.focus(); }catch(_e){} }
/* @input — the prompt() replacement */
function askText(opts, onOk){
  opts=opts||{};
  window.__askOk=function(){
    var v=val('askv'); if(v===null) return;
    if(opts.required && !String(v).trim()){ var w=document.getElementById('askwarn'); if(w) w.textContent='That can\'t be blank.'; return; }
    closeModal();
    try{ onOk(String(v)); }catch(e){ try{ errNote&&errNote('askText handler: '+(e&&e.message||e)); }catch(_){} }
  };
  modal('<h2 style="margin:0 0 6px">'+esc(opts.title||'Enter a value')+'</h2>'+
    (opts.message?'<p class="muted" style="white-space:pre-line;margin:0 0 8px">'+esc(opts.message)+'</p>':'')+
    '<label>'+esc(opts.label||'')+'</label>'+
    '<input id="askv"'+(opts.password?' type="password"':'')+(opts.numeric?' inputmode="numeric"':'')+
      ' value="'+esc(opts.value==null?'':String(opts.value))+'" placeholder="'+esc(opts.placeholder||'')+
      '" autocomplete="off" autocorrect="off" spellcheck="false" onkeydown="if(event.key===\'Enter\'){event.preventDefault();window.__askOk();}">'+
    '<div id="askwarn" style="color:#c0392b;font-size:13px;min-height:16px"></div>'+
    '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button>'+
    '<button class="btn green" onclick="window.__askOk()">'+esc(opts.ok||'OK')+'</button></div>');
  var el=document.getElementById('askv'); if(el){ el.focus(); try{ el.select(); }catch(e){} }
}
/* @screen @nav — the tiles on Home, and the ONE source of the keyboard shortcuts—the digit printed on a tile IS its key */
function homeTiles(){
  const tiles=[
    ['1','quick','🧾','Quick','Receive & piece count'],
    ['2','detail','👕','Detail','Item type · upcharges · photo'],
    ['3','assemble','📦','Assemble','Scan-sort into bays'],
    ['4','rack','🗄️','Rack','Mark ready · location'],
    ['5','pickup','💵','Pickup','Pay & hand off'],
    ['6','quote','🧮','Quote','Price estimate'],
    ['7','search','🔎','Search','Find any order or customer'],
    ['✓','checklist','✅','Checklist','Shift tasks to check off', ckOpenBadge()],
    ['🚚','routehome','📋','Route','Choose route + day, see everyone'],
    ['📨','messages','📨','Messages','Texts · pickup requests · flagged issues', msgUnreadCount()]
  ];
  if(!state.employeeId||can('reports')||can('customers')) tiles.push(['💳','ardash','💳','Money Owed','A/R · collections · statements']);
  return tiles;
}
/* @keyboard @customer @garment @render */
function quickResultsHTML(q){
  q=q||'';
  if(!q) return '<p class="help">Type a name or phone, then press ↓ to highlight and Enter to open. (Try "Jane" or "Country")</p>';
  if(validHsl(q)){ var _ho=hslOwner(q);
    if(_ho) return '<div class="list-item" style="background:#e7f1fb;outline:2px solid #1666b0" onclick="pickCustomer(\''+_ho.id+'\')"><div>🏷️ <b>'+esc(custListLabel(_ho))+'</b> <span class="muted">owns heat-seal '+esc(q)+'</span></div><button class="btn">Select ▶</button></div>';
    var _hgq=garmentByHsl(q);
    if(_hgq) return '<div class="list-item" onclick="go(\'garment\',{hsl:'+jsArg(q)+'})" style="cursor:pointer"><div>🏷️ Tag '+esc(q)+' is <b>on file</b> — '+esc([_hgq.color,_hgq.brand,_hgq.desc].filter(Boolean).join(' '))+' — but <b>no order names its owner</b>. Open the garment card ▸</div></div>';
    return '<div class="list-item"><div>🏷️ <b>No HSL definition</b> — tag '+esc(q)+' is not on any garment or order.</div></div>'; }
  const matches=quickMatches(q);
  const hi=(window.__cqHi==null||window.__cqHi<0)?(matches.length?0:-1):window.__cqHi;
  const hiS=' style="background:#e7f1fb;outline:2px solid #1666b0"';
  let h='';
  matches.forEach((c,idx)=>{ h+='<div class="list-item"'+(idx===hi?hiS:'')+' onclick="pickCustomer(\''+c.id+'\')"><div><b>'+esc(custListLabel(c))+'</b> <span class="muted">'+(c.isBusiness?'🏢 · ':'')+fmtPhone(c.phone)+'</span>'+(c.isAccount?' <span class="pill rack">ACCOUNT</span>':'')+'</div><button class="btn">Select ▶</button></div>'; });
  h+='<div class="list-item"'+(hi===matches.length?hiS:'')+' onclick="newCustomerPrompt()"><div>➕ <b>New customer</b> "'+esc(q)+'"</div><button class="btn green">Add ▶</button></div>';
  return h;
}
/* @quick @nav — the keyboard path through Quick, so an intake can be done without the mouse */
function quickNav(e){
  const q=state.params.cq||''; if(!q) return;
  if(e.key==='Enter'){ var _bc=matchBagCode(q); if(_bc){ e.preventDefault();
      var _ex=openBagOrder(_bc.id);
      if(window.__custPickMode==='detail'){
        if(_ex){ toast('🛍 '+_ex.number+' — already quicked, opening it'); go('detail',{orderId:_ex.id}); }
        else newDetailOrder(_bc.id);
      } else {
        if(_ex){ bagSecondAsk(_bc.id,_ex,'form'); }
        else startQuick(_bc.id,{hb:true});
      }
      return; }
    if(/\d/.test(q) && q.replace(/\D/g,'').length>=6){ var _f=findByScan(q.trim());
      if(_f && _f.order){ e.preventDefault();
        if(_f.line){ if(window.__custPickMode==='detail') newDetailOrder(_f.order.customerId); else startQuick(_f.order.customerId); }
        else { if(window.__custPickMode==='detail') go('detail',{orderId:_f.order.id}); else startQuick(_f.order.customerId); }
        return; } }
  }
  const matches=quickMatches(q); const last=matches.length;
  if(e.key==='ArrowDown'){ e.preventDefault(); window.__cqHi=Math.min((window.__cqHi==null?-1:window.__cqHi)+1,last); quickFindHi(q); }
  else if(e.key==='ArrowUp'){ e.preventDefault(); window.__cqHi=Math.max((window.__cqHi==null?last+1:window.__cqHi)-1,0); quickFindHi(q); }
  else if(e.key==='Enter'){ e.preventDefault(); let hi=window.__cqHi;
    if(hslPick(q,pickCustomer)) return;
    if((hi==null||hi<0)&&matches.length) hi=0;
    if(hi==null||hi<0){ newCustomerPrompt(); return; }
    if(hi<matches.length) pickCustomer(matches[hi].id); else newCustomerPrompt(); }
}
/* @scan @customer */
function hslPick(q,pick){ if(!validHsl(q)) return false; var _ho=hslOwner(q); if(_ho){ pick(_ho.id); } else toast('🏷️ No HSL definition — tag '+q+' is not on any garment or order'); return true; }
/* @quick @intake @keyboard — the Quick form's keys for this customer */
function armQuickForm(cid){
  if(!cust(cid)) return;
  window.__qkState='cat'; window.__qkArmed=null;
  if(window.__quickKey) document.removeEventListener('keydown',window.__quickKey);
  window.__quickKey=function(e){
    if(state.params.hb && (e.key==='F12'||e.keyCode===123)){ e.preventDefault(); e.stopPropagation(); createExpressBag(cid); return; }
    const t=e.target;
    if(t && (t.tagName==='INPUT'||t.tagName==='TEXTAREA')){
      window.__qkState='cat'; quickArmHi(null);
      if(e.key==='Enter' && t.id!=='qcm'){ e.preventDefault(); createOrder(cid); }
      return;
    }
    const k=e.key;
    if(k==='Enter'){ e.preventDefault(); createOrder(cid); return; }
    if(k==='r'||k==='R'){ const r=document.getElementById('qrush'); if(r){ e.preventDefault(); r.checked=!r.checked; updatePromise(); } return; }
    if(k==='a'||k==='A'){ const aa=document.getElementById('qalt'); if(aa){ e.preventDefault(); aa.checked=!aa.checked; updatePromise(); } return; }
    if(window.__qkState!=='qty'){
      if(k==='1'||k==='2'||k==='3'){ e.preventDefault();
        if(k==='3'){ const w=document.getElementById('qwf'); if(w) w.value='1'; window.__qkArmed=null; window.__qkState='cat'; quickArmHi('qwf'); }
        else { window.__qkArmed=(k==='1'?'qpress':'qhh'); window.__qkState='qty'; quickArmHi(window.__qkArmed); }
      }
    } else {
      if(/^[0-9]$/.test(k)){ e.preventDefault(); const el=document.getElementById(window.__qkArmed); if(el) el.value=String(Number(k)); window.__qkState='cat'; quickArmHi(null); }
    }
  };
  document.addEventListener('keydown',window.__quickKey);
}
/* @quick @render — show which service the next scan at Quick will use */
function quickArmHi(id){ ['qpress','qhh','qwf'].forEach(x=>{ const el=document.getElementById(x); if(el) el.style.outline=(x===id?'3px solid #1666b0':''); }); }
/* @nav @screen — ONE step back and never more */
function goBack(){
  var mr=document.getElementById('modalRoot'); if(mr && mr.innerHTML.trim()){ closeModal(); return; }
  try{ if(state.screen==='routeConfirm' && typeof wizGet==='function' && wizGet()){ wizBack(); return; } }catch(e){}
  if(window.__quickKey){ document.removeEventListener('keydown',window.__quickKey); window.__quickKey=null; }
  state.navStack=state.navStack||[];
  var prev=state.navStack.pop();
  if(prev && prev.screen && prev.screen!==state.screen){ state.screen=prev.screen; state.params=prev.params||{}; }
  else if(state.screen!=='home'){ state.screen='home'; state.params={}; state.navStack=[]; }
  else return;
  window.scrollTo(0,0); render(); }
/* @screen @input — redraw ONLY the results as the query changes */
function searchInput(v){ window.__sqHi=null;     try{ trailSearch(v); }catch(e){} state.params.sq=v; const el=document.getElementById('searchResults')||document.getElementById('spResults');     if(el) el.innerHTML=searchResultsHTML((v||'').trim()); }
/* @scan @customer — a scan in the search box */
function searchScan(v){ var bc=matchBagCode(v); if(bc){
    var ex=openBagOrder(bc.id);
    toast(ex ? ('🛍 '+custListLabel(bc)+' · bag '+ex.number+' is already logged') : ('🛍 '+custListLabel(bc)+' · no bag logged yet'));
    customerCard(bc.id); return; }
  var sp=splitByScan(v); if(sp){ go('order',{orderId:sp.order.id,splitNum:sp.split.number}); toast(window.__qlook ? ('Bag '+sp.split.number+' — '+(sp.split.lineIdx||[]).length+' pc · 🔎 Quick search is read only — nothing prints from here. Tap 🔑 Sign in to work on this, then F9 reprints just these.') : ('Bag '+sp.split.number+' — F9 reprints just these '+(sp.split.lineIdx||[]).length+' pc')); return; }    
  const f=findByScan(v); if(f&&f.order){ go('order',{orderId:f.order.id,hsl:(f.line&&f.line.hsl)||null}); return; }
  if(validHsl(v.trim())){ var _ho=hslOwner(v.trim()); if(_ho){ customerCard(_ho.id); return; } toast('🏷️ No HSL definition — tag '+v.trim()+' is not on any garment or order'); }
  searchInput(v); }
/* @screen @nav @keyboard */
function searchPopup(){
  if(state.screen==='search'){ var b=document.getElementById('sq'); if(b){ b.focus(); try{ b.select(); }catch(e){} } return; }
  var root=document.getElementById('modalRoot');
  if(root && root.innerHTML) return;
  window.__sqHi=null;
  modal('<h2 style="margin:.1em 0 .4em">🔎 Quick search — read only</h2>'+
    '<input id="spq" autofocus '+noHist()+' placeholder="scan a tag · order # · name · phone · or words" oninput="searchInput(this.value)" onkeydown="searchPopupNav(event)">'+
    '<div id="spResults" class="viewonly qsearch" style="max-height:58vh;overflow:auto;margin-top:6px">'+searchResultsHTML('')+'</div>'+
    '<p class="help" style="margin:8px 0 0">No PIN — looking only · opening anything shows it read only (🔑 Sign in on it to work on it) · Esc closes this</p>','wide');
  var res=document.getElementById('spResults');
  if(res) res.addEventListener('click', function(ev){
    var el=ev.target && ev.target.closest ? ev.target.closest('[onclick]') : null;
    var code=el?String(el.getAttribute('onclick')||''):'';
    if(!code || /searchInput\(|discToggle\(|srchFold\(|__searchOther/.test(code)) return;
    closeModal();
  });
  setTimeout(function(){ var el=document.getElementById('spq'); if(el) el.focus(); },0);
}
/* @screen @nav @keyboard */
function searchPopupNav(e){
  var box=document.getElementById('spq'); var v=box?box.value:''; var q=v.trim();
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    var list=searchCustShown(q); if(!list.length) return;
    e.preventDefault();
    var hi=(window.__sqHi==null?-1:window.__sqHi);
    hi=(e.key==='ArrowDown')?Math.min(hi+1,list.length-1):Math.max(hi-1,0);
    window.__sqHi=hi;
    var el=document.getElementById('spResults'); if(el) el.innerHTML=searchResultsHTML(q);
    try{ var row=document.getElementById('sqhi'); if(row&&row.scrollIntoView) row.scrollIntoView({block:'nearest'}); }catch(_e){}
    return;
  }
  if(e.key==='Enter'){
    e.preventDefault();
    var hi=window.__sqHi;
    if(hi!=null && hi>=0){ var l=searchCustShown(q); if(l[hi]){ window.__sqHi=null; closeModal(); customerCard(l[hi].id); return; } }
    closeModal(); searchScan(v);
  }
}
/* @pickup @keyboard */
function pickupReceiptKeys(){
  if(window.__pkKeys){ try{ document.removeEventListener('keydown',window.__pkKeys,true); }catch(e){} }
  window.__pkKeys=function(ev){
    if(!document.getElementById('pkDone')){ document.removeEventListener('keydown',window.__pkKeys,true); window.__pkKeys=null; return; }
    if(ev.key==='F12'||ev.keyCode===123){ ev.preventDefault(); ev.stopPropagation(); pickupFinish(); }
    else if(ev.key==='F9'||ev.keyCode===120){ ev.preventDefault(); ev.stopPropagation(); pickupPrintReceipt(); }
    else if(ev.key==='Enter'){ ev.preventDefault(); ev.stopPropagation(); pickupFinish(); }
  };
  document.addEventListener('keydown',window.__pkKeys,true);
  try{ var b=document.getElementById('pkDone'); if(b) b.focus(); }catch(e){}
}
/* @keyboard @print */
function f9Reprint(){
  if(state.screen==='assemble' && state.asmLast){ var ao=order(state.asmLast); if(ao){ if((ao.splits||[]).length){ ao.splits.forEach(function(s){ asmPrintBag(ao,s); }); toast('🖨 Reprinting '+ao.number+' — '+(ao.splits||[]).length+' bag ticket'+((ao.splits||[]).length>1?'s':'')); } else { reprintOrder(ao.id); } return; } }
  var oid=(state.params&&state.params.orderId)?state.params.orderId:null; if(oid){ var _o=order(oid); var _sn=state.params&&state.params.splitNum; if(_o&&_sn){ var _sp=(_o.splits||[]).find(function(s){return s.number===_sn;}); if(_sp){ reprintBag(_o,_sp); return; } } reprintOrder(oid); return; }
  reprintPrompt(); }
/* @print @order — the Reprint a ticket box */
function reprintPrompt(){ modal('<h2>🖨 Reprint a ticket</h2><label>Scan a barcode / heat-seal, or type an order #</label><input id="rpq" autofocus '+noHist()+' placeholder="scan or type, then Enter" onkeydown="if(event.key===\'Enter\')reprintScan(this.value)"><div class="row end"><button class="back" onclick="closeModal()">Cancel</button></div>'); var e=document.getElementById('rpq'); if(e) e.focus(); }
/* @print @order — reprint what the scan names */
function reprintScan(v){ v=(v||'').trim(); if(!v) return; var sp=splitByScan(v); if(sp){ closeModal(); reprintBag(sp.order,sp.split); return; } var f=findByScan(v); if(!f||!f.order){ toast('"'+v+'" not found'); return; } closeModal(); reprintOrder(f.order.id); }
/* @keyboard */
function f12Complete(){
  var mr=document.getElementById('modalRoot');
  if(mr && mr.innerHTML){ var mb=mr.querySelector('.btn.green')||mr.querySelector('.btn:not(.gray)')||mr.querySelector('.btn'); if(mb) mb.click(); return; }
  if(state.screen==='quickform'){ createOrder(state.params.cid); return; }
  if(state.screen==='quick'){ quickNav({key:'Enter',preventDefault:function(){}}); return; }
  var app=document.getElementById('app'); if(!app) return;
  var b=app.querySelector('.btn.green.big')||app.querySelector('.btn.green'); if(b) b.click();
}
/* @keyboard */
function v1Keys(){
document.addEventListener('keydown',function(e){
  if(state.screen!=='home') return;
  if(document.getElementById('modalRoot').innerHTML) return;
  const ae=document.activeElement; if(ae&&['INPUT','TEXTAREA','SELECT'].indexOf(ae.tagName)>=0) return;
  var _t=homeTiles().filter(function(x){ return x[0]===e.key; })[0];
  if(_t){ e.preventDefault(); navTile(_t[1]); }
});
var PICKUP_TENDER=[
  { key:'1', label:'Cash',  sel:'button[onclick*="payCashCalc"]' },
  { key:'2', label:'Check', sel:'button[onclick*="payCheck"]' },
  { key:'3', label:'Card',  sel:'button[onclick*="payCardOnFileAtPickup"], button[onclick*="payCard("]' }
];
document.addEventListener('keydown',function(e){
  if(state.screen!=='pickup') return;
  if(document.getElementById('modalRoot').innerHTML) return;
  var ae=document.activeElement; if(ae&&['INPUT','TEXTAREA','SELECT'].indexOf(ae.tagName)>=0) return;
  if(e.ctrlKey||e.altKey||e.metaKey) return;
  var t=PICKUP_TENDER.filter(function(x){ return x.key===e.key; })[0]; if(!t) return;
  var b=document.querySelector(t.sel);
  e.preventDefault();
  if(!b){ toast('No '+t.label.toLowerCase()+' option on this screen'); return; }
  b.click();
});
document.addEventListener('keydown',function(e){ if(e.key!=='F12') return; e.preventDefault(); try{ f12Complete(); }catch(err){} });
document.addEventListener('keydown',function(e){ if(e.key!=='Escape') return; e.preventDefault(); try{ goBack(); }catch(err){} });
document.addEventListener('keydown',function(e){ if(e.key!=='F9') return; e.preventDefault(); try{ f9Reprint(); }catch(err){} });
document.addEventListener('keydown',function(e){ if(e.key!=='F2') return; e.preventDefault(); try{ f2Search(); }catch(err){} });
}
/* @screen @startup @quick — back, tabs and fields by key, and signing out (src/keys/02-moves.js) */
/* @keyboard @screen — counter hardening */
function hardenUI(){
(function hardenUI(){ try{
  document.addEventListener('contextmenu',function(e){ var t=e.target; if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable)) return; e.preventDefault(); },false);
  document.addEventListener('keydown',function(e){ var k=(e.key||'').toLowerCase();
    if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&(k==='u'||k==='s')){ e.preventDefault(); }
    else if((e.ctrlKey||e.metaKey)&&e.shiftKey&&(k==='i'||k==='j'||k==='c')){ e.preventDefault(); }
  },false);
  var st=document.createElement('style'); st.textContent='body{-webkit-user-select:none;-ms-user-select:none;user-select:none}input,textarea,[contenteditable],.selectable{-webkit-user-select:text;-ms-user-select:text;user-select:text}'; document.head.appendChild(st);
}catch(e){} })();
}
/* @nav — the phone's back gesture steps back one screen inside the app instead of leaving it */
function backGesture(){
    if(!(window.history && history.pushState)) return;
    var armed=function(){ try{ return !!(history.state && history.state.posTop); }catch(e){ return false; } };
    var arm=function(){ try{ if(!armed()) history.pushState({posTop:1}, ''); }catch(e){} };
    window.addEventListener('popstate', function(ev){ if(ev && ev.state && ev.state.posTop) return; arm(); try{ goBack(); }catch(e){} });
    document.addEventListener('pointerdown', arm, true); document.addEventListener('keydown', arm, true);
}
/* @nav @startup — remember the screen someone is on when the app is hidden or closed, so a reload lands them back there */
function keepScreenArm(){
  (function(){ function keepScreen(){ try{ if(state.employeeId && state.screen && state.screen!=='home'){ sessionStorage.setItem('dcpos_resume', JSON.stringify({screen:state.screen, params:state.params||{}})); } }catch(e){} }
    try{ window.addEventListener('pagehide', keepScreen); document.addEventListener('visibilitychange', function(){ if(document.hidden) keepScreen(); }); }catch(e){} })();
}
/* @pickup @keyboard @render — the '1 Cash · 2 Check · 3 Card' hint under the tender buttons when money is due */
function tenderHint(due){
  var h=''; if(due>0) h+='<div class="muted" style="margin-top:10px;text-align:right;font-size:12.5px;letter-spacing:.3px">⌨ press <b>1</b> Cash · <b>2</b> Check · <b>3</b> Card</div>'; return h;
}
  return { esc: esc, noHist: noHist, STAY_MS: STAY_MS, stayBegin: stayBegin, stayEnd: stayEnd, saveSession: saveSession, restoreSession: restoreSession, pinPadHTML: pinPadHTML, pinPadKey: pinPadKey, askText: askText, homeTiles: homeTiles, quickResultsHTML: quickResultsHTML, quickNav: quickNav, hslPick: hslPick, armQuickForm: armQuickForm, quickArmHi: quickArmHi, goBack: goBack, searchInput: searchInput, searchScan: searchScan, searchPopup: searchPopup, searchPopupNav: searchPopupNav, pickupReceiptKeys: pickupReceiptKeys, f9Reprint: f9Reprint, reprintPrompt: reprintPrompt, reprintScan: reprintScan, f12Complete: f12Complete, v1Keys: v1Keys, hardenUI: hardenUI, backGesture: backGesture, keepScreenArm: keepScreenArm, tenderHint: tenderHint };
}
const TILE_TAB = { quick: ['customers', 'quick'], detail: ['detail'], assemble: ['assemble'], rack: ['rack'], pickup: ['customers', 'pickup'], quote: ['quote'], search: ['search'], checklist: ['checklist'], routehome: ['route'], messages: ['messages'], ardash: ['owed'] };
/* @nav */
function tileTab(s) { const t = TILE_TAB[s]; return t ? { tab: t[0], door: t[1] || null } : null; }
const SEL = {
  '.btn.green': '.btn.green, button.go',
  '.btn.green.big': '.btn.green.big, button.go.big, [data-act="det-save"]:not([disabled]), [data-act="det-piece-done"]',
  'button[onclick*="payCashCalc"]': '[data-act="pk-mode"][data-mode="cash"]',
  'button[onclick*="payCheck"]': '[data-act="pk-mode"][data-mode="check"]',
  'button[onclick*="payCardOnFileAtPickup"], button[onclick*="payCard("]': '[data-act="pk-pay"][data-how="card"]'
};
/* @keyboard @port */
function selFor(s) { return SEL[s] || s; }
const QUICK = { qpress: 'press', qhh: 'hh', qwf: 'wf', qrush: 'rush', qalt: 'alt', qcm: 'note' };
/* @quick @keyboard @port */
function quickField(form, id) {
  const name = QUICK[id]; if (!form || !name) return null;
  const el = require('./boxes.js').byName(form, name); if (!el || el.disabled) return null;    
  if (id !== 'qwf' || el.type !== 'checkbox') return el;
  return { get value() { return el.checked ? '1' : ''; }, set value(v) { el.checked = Number(v) > 0; }, get style() { return (el.parentNode && el.parentNode.style) || el.style; } };
}
/* @nav @keyboard */
function cardSide(n) { const s = n.focus || (n.hb ? 'quick' : null) || n.door || (n.tender ? 'pickup' : 'quick'); return s === 'pickup' ? 'pickup' : 'quickform'; }
/* @nav @port */
function screenOf(n) {
  n = n || {}; const t = n.tab || 'home';
  if (n.look) return 'quicklook';
  if (t === 'customers') return n.order ? 'order' : n.cust ? cardSide(n) : 'quick';
  if (t === 'search') return n.hsl ? 'garment' : 'search';
  if (t === 'detail') return !n.det ? 'detailList' : n.det.mode === 'pick' ? 'detailPick' : n.det.mode === 'piece' ? 'detailPiece' : 'detail';
  if (t === 'assemble') return n.asm ? 'assembleAsk' : 'assemble';
  if (t === 'route') return n.rt && n.rt.door ? 'routeConfirm' : n.rt && n.rt.cid ? 'routeStop' : 'routehome';
  if (t === 'messages') return n.ml ? 'msglog' : 'messages';
  if (t === 'owed') return n.owedSub ? 'arcollect' : 'ardash';
  if (t === 'clock') return 'timeclock';
  return t;
}
/* @nav @keyboard — the one screen behind this one */
function backStep(n) {
  n = n || {}; const t = n.tab || 'home';
  if (n.look) return { screen: screenOf(Object.assign({}, n, { look: null })), step: 'qs-back' };
  if (t === 'customers') return n.order ? { screen: 'customer', step: 'ov-back' } : n.cust ? (n.from === 'search' ? { screen: 'search', step: 'sr-cust-back' } : { screen: 'quick', step: 'cust-list' }) : null;
  if (t === 'search') return n.hsl ? { screen: 'search', step: 'sr-back' } : null;
  if (t === 'detail') return !n.det ? null : n.det.mode === 'pick' ? { screen: 'detailPiece', step: 'det-back' } : n.det.mode === 'piece' ? { screen: 'detail', step: 'det-piece-done' } : { screen: n.det.from === 'detail' ? 'detailList' : 'customer', step: 'det-close' };
  if (t === 'assemble') return n.asm ? { screen: 'assemble', step: n.asm === 'pick' ? 'as-pick-cancel' : 'as-ask-cancel' } : null;
  if (t === 'route') return n.rt && n.rt.door ? { screen: n.rt.cid ? 'routeStop' : 'driver', step: 'rt-out' } : n.rt && n.rt.cid ? { screen: 'routehome', step: 'rt-back' } : null;
  if (t === 'messages') return n.ml ? { screen: 'messages', step: 'ml-back' } : null;
  if (t === 'owed') return n.owedSub ? { screen: 'ardash', step: 'ow-back' } : null;
  return null;
}
/* @nav @port */
function stackOf(n) { const b = backStep(n); return b ? [{ screen: 'home', params: {} }, { screen: b.screen, params: { step: b.step } }] : []; }
/* @nav @port */
function paramsOf(n, ctx) {
  const p = { cid: n.cust || null, orderId: n.order || (n.det && n.det.orderId) || null, v2: n };
  if (n.hb) p.hb = true;
  Object.defineProperty(p, 'cq', { enumerable: true, get: function () { return n.q || ''; }, set: function (v) { if (ctx.setQuery) ctx.setQuery('q', v); } });
  Object.defineProperty(p, 'sq', { enumerable: true, get: function () { return n.sq || ''; }, set: function (v) { if (ctx.setQuery) ctx.setQuery('sq', v); } });
  return p;
}
/* @quick @keyboard — the highlighted row in the customer box */
function quickHi(hi, n) { return (hi == null || hi < 0) ? (n ? 0 : -1) : hi; }
/* @print @bag @port */
function v1Bagged(orders, id) {
  const all = orders || [], o = all.filter(function (x) { return x.id === id; })[0]; if (!o) return null;
  const bags = (o.childOrders || []).map(function (cid) { return all.filter(function (x) { return x.id === cid; })[0]; }).filter(function (b) { return b && !b.voided; });
  return { id: o.id, number: o.number, customerId: o.custId, splits: bags.map(function (b) { return { id: b.id, number: b.number, lineIdx: (b.lines || []).map(function (l, i) { return i; }) }; }) };
}
/* @startup @storage */
function v2Session(ss) { const P = 'dcpos-v2:'; return { getItem: function (k) { return ss ? ss.getItem(P + k) : null; }, setItem: function (k, v) { if (ss) ss.setItem(P + k, v); }, removeItem: function (k) { if (ss) ss.removeItem(P + k); } }; }
/* @nav @port */
function liveState(ctx, stayWho) {
  let held = null;
  const nav = function () { return (ctx.nav && ctx.nav()) || { tab: 'home' }; };
  const hold = function () { if (!held) { held = {}; Promise.resolve().then(function () { held = null; }); } return held; };
  const st = {};
  const prop = function (name, read) { Object.defineProperty(st, name, { enumerable: true, get: function () { return held && name in held ? held[name] : read(nav()); }, set: function (v) { hold()[name] = v; } }); };
  prop('screen', screenOf); prop('params', function (n) { return paramsOf(n, ctx); }); prop('navStack', stackOf);
  prop('employeeId', function (n) { return n.emp || stayWho() || null; }); prop('asmLast', function (n) { return n.asmLast || null; });
  return { state: st, take: function () { const h = held; held = null; return h; }, reset: function () { held = null; } };
}
/* @keyboard — the first button a selector names that a person can see and press */
function liveFirst(root, sel) {
  if (!root.querySelectorAll) return root.querySelector(sel);
  const all = root.querySelectorAll(sel);
  for (let i = 0; i < all.length; i++) { const el = all[i]; if (el.disabled) continue; if (el.closest && el.closest('details:not([open])')) continue; if (el.closest && el.closest('.det-step, .ret-card')) continue; if (el.getAttribute && el.getAttribute('data-entry') === 'keyed') continue; return el; }
  return null;
}
/* @keyboard @port */
function docShim(ctx, quick) {
  const d = ctx.document, w = ctx.window || {}, none = { innerHTML: '', querySelector: function () { return null; } };
  const scope = function (root) { return root ? { get innerHTML() { return root.innerHTML; }, querySelector: function (s) { return liveFirst(root, selFor(s)); } } : null; };
  const popupResults = function (el) {
    if (!el) return null;
    return { get innerHTML() { return el.innerHTML; }, set innerHTML(h) { el.innerHTML = h; },
      addEventListener: function (type, fn, cap) { el.addEventListener(type, function (ev) { const top = ctx.topBox && ctx.topBox(); if (!top || !top.querySelector || !top.querySelector('#spResults')) return; fn(ev); }, cap); } };
  };
  const shim = {
    getElementById: function (id) {
      if (id === 'modalRoot') return scope(ctx.topBox && ctx.topBox()) || none;
      if (id === 'app') return scope(ctx.appRoot ? ctx.appRoot() : d.getElementById('main'));
      if (QUICK[id]) return quickField(ctx.quickForm && ctx.quickForm(), id);
      if (id === 'spResults') return popupResults(d.getElementById(id));
      return d.getElementById(id);
    },
    querySelector: function (s) { return d.querySelector(selFor(s)); },
    createElement: function (t) { return d.createElement(t); },
    addEventListener: function (type, fn, cap) { if (quick.arming && type === 'keydown') { quick.fn = fn; return; } if (cap === true && w.addEventListener) w.addEventListener(type, fn, true); else d.addEventListener(type, fn, true); },
    removeEventListener: function (type, fn, cap) { if (fn && fn === quick.fn) { quick.fn = null; return; } if (cap === true && w.removeEventListener) w.removeEventListener(type, fn, true); else d.removeEventListener(type, fn, true); }
  };
  ['activeElement', 'head', 'body', 'hidden', 'visibilityState'].forEach(function (k) { Object.defineProperty(shim, k, { get: function () { return d[k]; } }); });
  return shim;
}
/* @keyboard @nav */
function kitFor(ctx) {
  const win = ctx.window || {}, quick = { fn: null, cid: null, arming: false };
  let who = null, door = null, doorWant = null, installed = false;
  const stayOn = function () { return !!(win.__stayLoggedIn && win.__stayUntil && Date.now() < win.__stayUntil); };
  const st = liveState(ctx, function () { return stayOn() ? who : null; });
  const sk = function (name, dflt) { return function () { const k = ctx.search && ctx.search(); return k && k[name] ? k[name].apply(null, arguments) : dflt; }; };
  const call = function (name) { return function () { if (ctx[name]) return ctx[name].apply(null, arguments); }; };
  const DB = {}; Object.defineProperty(DB, 'employees', { get: function () { return ctx.employees ? ctx.employees() : []; } });
  /* @nav @keyboard */
  const navTile = function (s) { const t = tileTab(s); if (!t) return false; doorWant = t.door ? { door: t.door, tab: t.tab, at: Date.now() } : null; if (ctx.openTab) ctx.openTab(t.tab); return true; };
  const k = kit({ state: st.state, DB: DB, window: win, document: docShim(ctx, quick), sessionStorage: v2Session(ctx.sessionStorage), history: ctx.history || win.history,
    toast: call('toast'), modal: call('modal'), closeModal: call('closeTop'),
    render: function () { const h = st.take(); if (h && ('screen' in h || 'params' in h)) { if (ctx.navigate) ctx.navigate({ screen: h.screen, params: h.params || {} }); } else if (ctx.render) ctx.render(); },
    go: call('goV1'), navTile: navTile,
    can: call('can'), createOrder: call('createOrder'), order: function (id) { return v1Bagged(ctx.orders ? ctx.orders() : [], id); },
    asmPrintBag: function (o, s) { if (ctx.reprint) ctx.reprint(s.id); }, reprintOrder: function (id) { if (ctx.reprint) ctx.reprint(id); }, reprintBag: function (o, s) { if (ctx.reprint) ctx.reprint(s.id); },
    findByScan: sk('findByScan', null), searchResultsHTML: sk('searchResultsHTML', ''), searchCustShown: sk('searchCustShown', []), validHsl: sk('validHsl', false), hslOwner: sk('hslOwner', null),
    quickMatches: sk('quickMatches', []), custListLabel: sk('custListLabel', ''), garmentByHsl: sk('garmentByHsl', null), fmtPhone: sk('fmtPhone', ''),
    customerCard: call('customerCard'), pickCustomer: call('pickCustomer'), startQuick: call('startQuick'), newDetailOrder: call('newDetailOrder'), newCustomerPrompt: call('newCustomerPrompt'),
    quickFindHi: call('quickFindHi'), cust: call('cust'), updatePromise: call('updatePromise'),
    wizGet: ctx.wizGet, wizBack: ctx.wizBack, trailSearch: ctx.trailSearch,    
    matchBagCode: ctx.matchBagCode, openBagOrder: ctx.openBagOrder, bagSecondAsk: ctx.bagSecondAsk, createExpressBag: ctx.createExpressBag,
    pickupFinish: function () { const b = ctx.document.getElementById('pkDone'); if (b) b.click(); }, pickupPrintReceipt: function () { const b = ctx.document.getElementById('pkPrint'); if (b) b.click(); } });
  const K = {}; Object.keys(k).forEach(function (n) { K[n] = typeof k[n] === 'function' ? function () { st.reset(); return k[n].apply(null, arguments); } : k[n]; });
  const topBox = function () { return ctx.topBox ? ctx.topBox() : null; };
  /* @keyboard @permission */
  function gateKeys(e) {
    if (e.key !== 'F2' && e.key !== 'F9') return;
    const box = topBox();
    if (st.state.screen === 'setup') { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (e.key === 'F2') return;
    if (box && !(box.querySelector && box.querySelector('#pkDone'))) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (st.state.screen === 'quicklook') { e.preventDefault(); e.stopImmediatePropagation(); if (ctx.toast) ctx.toast('🔎 Quick search is read only — nothing prints from here. Tap 🔑 Sign in to work on this.'); return; }
    if (box || st.state.employeeId) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (ctx.askPerson) ctx.askPerson(e.key, function () { K.f9Reprint(); });
  }
  function quickKeys(e) {
    if (st.state.screen !== 'quickform' || topBox()) return;
    const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t.tagName || '') && !(ctx.inQuickForm && ctx.inQuickForm(t))) return;
    const cid = st.state.params.cid; if (!cid) return;
    if (quick.cid !== cid || !quick.fn) { quick.arming = true; try { st.reset(); k.armQuickForm(cid); } finally { quick.arming = false; } quick.cid = cid; }
    const hb = !!st.state.params.hb;
    if (quick.fn) { quick.fn(e); if (ctx.quickKeep) ctx.quickKeep(); }
    if (hb && (e.key === 'F12' || e.keyCode === 123) && e.defaultPrevented && e.stopImmediatePropagation) e.stopImmediatePropagation();
  }
  function signOut() { st.reset(); who = null; door = null; st.state.employeeId = null; k.stayEnd(); k.saveSession(); st.reset(); }
  return Object.assign(K, {
    state: st.state,
    install: function () {
      if (installed) return; installed = true; const d = ctx.document;
      K.hardenUI();
      d.addEventListener('keydown', gateKeys, true); d.addEventListener('keydown', quickKeys, true);
      K.v1Keys(); K.backGesture(); K.keepScreenArm();
      const saveNow = function () { st.reset(); k.saveSession(); };
      if (win.addEventListener) win.addEventListener('pagehide', saveNow);
      d.addEventListener('visibilitychange', function () { if (d.hidden) saveNow(); }, true);
      d.addEventListener('click', function (e) { const t = e.target; if (t && t.closest && t.closest('[data-act="op-done"]')) { signOut(); if (ctx.signedOut) ctx.signedOut(); } }, true);
    },
    resume: function () { st.reset(); k.restoreSession(); const h = st.take(); if (!h || !h.employeeId) return null; if (stayOn()) who = h.employeeId; return { employeeId: h.employeeId, screen: h.screen || null, params: h.params || null }; },
    save: function () { st.reset(); k.saveSession(); },
    opBegan: function (empId, tab, routePhone) {
      door = doorWant && doorWant.tab === tab && Date.now() - doorWant.at < 120000 ? { door: doorWant.door, empId: empId } : null; doorWant = null;
      if (tab === 'route' && routePhone && !stayOn()) { who = empId; st.reset(); k.stayBegin(); }
    },
    doorOf: function (op) { return door && op && op.tab === 'customers' && op.empId === door.empId ? door.door : null; },
    /* @nav @screen */
    doorAsked: function (tab) { if (!doorWant || doorWant.tab !== tab || Date.now() - doorWant.at >= 120000) return null; const t = K.homeTiles().filter(function (x) { return x[1] === doorWant.door; })[0]; return t ? { door: doorWant.door, icon: t[2], label: t[3] } : null; },
    stayWho: function () { return stayOn() ? who : null; },
    signOut: signOut,
    quickHi: quickHi,
    tabKeys: function () { const m = {}; K.homeTiles().forEach(function (t) { const tt = /^\d$/.test(t[0]) ? tileTab(t[1]) : null; if (tt) (m[tt.tab] = m[tt.tab] || []).push(t[0]); }); return m; },
    /* @nav @keyboard */
    tileGo: function (s) { st.reset(); return navTile(s); },
    custNav: function (e) { if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; win.__custPickMode = 'quick'; st.reset(); k.quickNav(e); }
  });
}
module.exports = { kit: kit, kitFor: kitFor, screenOf: screenOf, backStep: backStep, stackOf: stackOf, tileTab: tileTab, selFor: selFor, SEL: SEL, QUICK: QUICK, quickField: quickField, quickHi: quickHi, v1Bagged: v1Bagged, v2Session: v2Session, cardSide: cardSide, liveFirst: liveFirst };
