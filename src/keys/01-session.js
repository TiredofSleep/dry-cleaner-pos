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
