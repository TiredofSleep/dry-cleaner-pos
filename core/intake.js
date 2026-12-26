'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @intake @port */
function kit(env) {
  var S = env.S, DB = env.DB || { customers: [], orders: [] }, state = env.state || { params: {}, navStack: [] }, document = env.document || { getElementById: function () { return null; } }, window = env.window || {}, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, pickCustomer = env.pickCustomer || function () {}, newCustomerForm = env.newCustomerForm || function () {}, canClearIssue = env.canClearIssue || function () { return false; }, toast = env.toast || function () {}, go = env.go || function () {}, uid = env.uid, homeStore = env.homeStore || function () { return 1; }, genOrderNumber = env.genOrderNumber, hlcNow = env.hlcNow || function () { return Date.now(); }, logEvent = env.logEvent || function () {}, trailAdd = env.trailAdd || function () {}, custBumper = env.custBumper || function () {}, xStoreAsk = env.xStoreAsk || null, routePromise = env.routePromise, isoLocal = env.isoLocal, rushReady = env.rushReady, promiseDefault = env.promiseDefault, promiseOpenISO = env.promiseOpenISO, order = env.order || function () { return null; }, receiptText = env.receiptText || function () { return ''; }, printRaw = env.printRaw || function () {}, pickupDue = env.pickupDue || function () { return 0; }, BIBLE_VERSES = (env.verses || {}).BIBLE_VERSES, BIBLE_VERSES_ES = (env.verses || {}).BIBLE_VERSES_ES, _showPhotoModal = env._showPhotoModal || function () {}, _photoFetch = env._photoFetch || function () { return Promise.resolve(''); };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @store @route — is this the delivery pseudo-store */
function isRouteStore(storeId){ var s=storeById(Number(storeId)); return !!(s && STORES.isRoute(s.id,s.name)); }
/* @customer — the Business box */
function custBizToggle(pfx){ var cb=document.getElementById(pfx+'biz'), w=document.getElementById(pfx+'bizwrap'); if(!cb||!w) return; var on=cb.checked; w.style.display=on?'':'none'; var fl=document.getElementById(pfx+'flab'), ll=document.getElementById(pfx+'llab'); if(fl) fl.textContent=on?'Contact first name':'First name'; if(ll) ll.textContent=on?'Contact last name':'Last name'; if(on){ var bn=document.getElementById(pfx+'bn'); if(bn){ try{ bn.focus(); }catch(e){} } } }
/* @route @customer — show the route fields when the customer's store is the delivery store */
function toggleRouteFields(pfx){ var sel=document.getElementById(pfx+'ms'); var wrap=document.getElementById(pfx+'routeWrap'); if(sel&&wrap) wrap.style.display=isRouteStore(sel.value)?'':'none'; }
/* @customer — take the customer already on file instead of adding a same-name new one */
function useExistingCustomer(id){ closeModal(); pickCustomer(id); }
/* @customer — reopen the full new-customer form with everything the person typed, to differentiate from the dupe */
function editNewUnique(){ newCustomerForm(window.__newCustPending||{}); }
var STARCH_SPLITS=[
  {k:'HPLS', pants:'Heavy', shirts:'Light'},
  {k:'HPNS', pants:'Heavy', shirts:'None'},
  {k:'LPHS', pants:'Light', shirts:'Heavy'},
  {k:'LPNS', pants:'Light', shirts:'None'},
  {k:'NPHS', pants:'None',  shirts:'Heavy'},
  {k:'NPLS', pants:'None',  shirts:'Light'}
];
/* @press @garment — this customer’s split-starch setting, if they have one */
function starchSplitOf(c){
  var k=String((((c||{}).prefs)||{}).starchSplit||'').trim(); if(!k) return null;
  for(var i=0;i<STARCH_SPLITS.length;i++){ if(STARCH_SPLITS[i].k===k) return STARCH_SPLITS[i]; }
  return null;
}
/* @press @garment — the ONE place starch is written on a screen or a ticket, including the split shirts-and-pants case */
function starchLabel(c){
  var sp=starchSplitOf(c);
  if(!sp) return (((c||{}).prefs)||{}).starch||'—';
  return sp.pants+' on pants · '+sp.shirts+' on shirts';
}
/* @press @garment — does this customer want different starch on shirts than on pants */
function hasStarchSplit(c){ return !!starchSplitOf(c); }
/* @order — is this order still work in the shop */
function isActive(o){ return o.status!=='PickedUp'&&o.status!=='Void'&&o.status!=='Split'; }
/* @garment — the flagged pieces on one order that are still open */
function lineIssues(o){ var out=[]; ((o&&o.lines)||[]).forEach(function(l,i){ if(l&&l.issue&&!l.issue.done) out.push({i:i,l:l,issue:l.issue}); }); return out; }
/* @garment @customer — every flagged piece this customer has in the shop right now */
function customerOpenIssues(cid){ var out=[]; (DB.orders||[]).filter(function(o){ return o.customerId===cid && (isActive(o)||o.status==='Ready'||o.status==='Racked'); }).forEach(function(o){ lineIssues(o).forEach(function(x){ out.push({o:o,i:x.i,l:x.l,issue:x.issue}); }); }); return out; }
/* @customer @render — the customer's standing reminder as a popup, then on to what was next */
function modalReminder(c,then){
  modal('<div style="text-align:center"><div style="font-size:40px">⚠️</div><h2>Reminder — '+esc(c.first+' '+c.last)+'</h2></div>'+
    '<div style="background:#fff8e6;border:1px solid #f0d488;border-radius:8px;padding:14px;font-size:16px;line-height:1.5">'+esc(c.reminder).replace(/\n+/g,'<br>')+'</div>'+
    '<div class="row" style="margin-top:16px;justify-content:center"><button class="btn big" onclick="closeModal();window._then&&window._then()">OK, got it</button></div>','reminder-modal');
  window._then=then;
}
/* @render @customer @order — every reminder and flag about this customer in one panel, because four hand-written copies had already drifted apart */
function staffNotesHtml(c, o){
  if(!c) return '';
  var bits=[];
  var _r=(c.reminder||'').trim();
  if(_r) bits.push('<div style="margin:2px 0"><b>⭐ '+esc(_r).replace(/\n+/g,'<br>⭐ ')+'</b></div>');
  if(c.phoneFix) bits.push('<div style="margin:2px 0;color:#b5302a"><b>📵 PHONE NUMBER WRONG</b> — '+esc(fmtPhone(c.phoneFix.number||''))+' was rejected by the carrier. Ask for the right number (✏️ edit the customer to fix &amp; clear).</div>');
  if(hasStarchSplit(c)) bits.push('<div style="margin:2px 0">🌾 <b>Starch: '+esc(starchLabel(c))+'</b> <span class="muted">— not their usual single setting</span></div>');
  ((o&&o.asmReminders)||[]).forEach(function(r){
    if(r && !r.done && (r.text||'').trim()) bits.push('<div style="margin:2px 0">🔔 '+esc(r.text.trim())+'</div>');
  });
  var iss = o ? lineIssues(o).map(function(x){ return {n:'Piece '+(x.i+1), issue:x.issue, l:x.l, oid:o.id, idx:x.i}; })
              : customerOpenIssues(c.id).map(function(x){ return {n:(x.o?x.o.number+' · ':'')+'Piece '+(x.i+1), issue:x.issue, l:x.l, oid:(x.o||{}).id, idx:x.i}; });
  iss.forEach(function(x){
    var _clr=(x.oid && typeof canClearIssue==='function' && canClearIssue())
      ? ' <button class="back" style="padding:1px 8px;font-size:12px;border-color:#c0392b;color:#c0392b" onclick="flagItemClear(\''+x.oid+'\','+x.idx+')">✓ Clear</button>' : '';
    bits.push('<div style="margin:2px 0;color:#b5302a"><b>⚠️ '+esc(x.n)+':</b> '+esc(x.issue.note||'')+
      ' <span class="muted" style="font-size:12px">— flagged by '+esc(x.issue.by||'')+'</span>'+_clr+'</div>');
  });
  if(!bits.length) return '';
  return '<div style="background:#fff4e0;border:2px solid #e8a13a;border-radius:8px;padding:10px 12px;margin:8px 0;font-size:15.5px;line-height:1.4">'+
    '<div style="font-weight:800;color:#8a5a12;font-size:12.5px;letter-spacing:.5px;margin-bottom:3px">SPECIAL NOTES — READ BEFORE YOU START</div>'+
    bits.join('')+'</div>';
}
/* @pickup @customer — the CUSTOMER ISSUE popup when their pickup opens, shown once per customer */
function pickupIssuePopup(cid){ window.__pickIssueAck=window.__pickIssueAck||{}; if(window.__pickIssueAck[cid]) return; var iss=customerOpenIssues(cid); if(!iss.length) return; window.__pickIssueAck[cid]=1;
  modal('<div style="text-align:center"><div style="font-size:42px">⚠️</div><h2 style="margin:.2em 0;color:#c0392b">CUSTOMER ISSUE</h2><div style="background:#fdeaea;border:2px solid #c0392b;border-radius:10px;padding:14px;margin:8px 0 14px;text-align:left;font-size:16px;line-height:1.5">'+iss.map(function(x){ return '⚠️ <b>'+esc(x.o.number)+' · Piece '+(x.i+1)+'</b>: '+esc(x.issue.note)+' <span class="muted" style="font-size:12px">— '+esc(x.issue.by||'')+'</span>'; }).join('<br>')+'</div><button class="btn green big" onclick="closeModal()">✓ Got it — continue</button></div>'); }
/* @customer — look a customer up by id—the single resolver every screen shares */
function cust(id){
  var c=DB.customers.find(x=>x.id==id);
  if(c && c.mergedInto && c.mergedInto!==id){ var k=DB.customers.find(x=>x.id==c.mergedInto); if(k) return k; }
  return c;
}
/* @customer — a name for a person to read, business first when there is one */
function custName(c){ if(!c) return ''; var nm=((c.first||'')+' '+(c.last||'')).trim(); if(c.isBusiness&&(c.business||'').trim()) return c.business.trim()+(nm?' ('+nm+')':''); return nm; }
/* @customer — does this record have a REAL name */
function custNameOK(c){
  var hasLetter=function(v){ return /[a-z]/i.test(String(v||'')); };
  return !!(c && hasLetter(c.first) && hasLetter(c.last));
}
/* @route @customer — is this a route customer */
function custIsRoute(c){ return !!(c && c.route && String(c.route).trim()); }
/* @order @render — the coloured badge for an order’s status, and the one place Split is written out as "Split into bags"—a bare status a customer would otherwise read as an error */
function statusPill(s){ const m={Received:'rec',Detailed:'det',Assembled:'asm',Racked:'rack',Ready:'ready',PickedUp:'done',Void:'void',Split:'done'}; return '<span class="pill '+(m[s]||'rec')+'">'+(s==='Split'?'Split into bags':s)+'</span>'; }
/* @render — the Cancel footer, the twin of rowClose */
function rowCancel(label){ return '<div class="row end"><button class="back" onclick="closeModal()">'+(label||'Cancel')+'</button></div>'; }
/* @detail @order — is there anything on this ticket worth keeping? THE one definition, asked both to promote a draft into a real order and to decide whether it may be finished */
function draftHasContent(o){
  if(!o) return false;
  return ((o.lines||[]).length > 0) || ((o.orderUpcharges||[]).length > 0) ||
         !!String(o.comments||'').trim() || (+o.pieceCount > 0) || (+o.quickCount > 0) || !!o.wfWeight ||
         !!o.alterations;

}
/* @detail @order — is this ticket still only on screen? A draft has no number, no record and no sync, so nothing may be said to an employee that implies it exists */
function isDraftOrder(o){ return !!(o && o.draft); }
/* @detail @order — turn the in-memory draft into a real ticket at the moment the first piece is recorded, so there is no gap where work exists and the ticket does not */
function draftPromote(){
  var d = window.__draftOrder;
  if(!d || window.__draftBusy) return false;
  if(!draftHasContent(d)) return false;
  window.__draftBusy = true;
  try{
    window.__draftOrder = null;
    delete d.draft;
    d.number = genOrderNumber(d.storeId);
    d.createdAt = d.createdAt || Date.now();
    d._t = hlcNow();
    DB.orders.push(d);
    var c = cust(d.customerId) || {};
    logEvent('New order at detail', d.number+' · '+(c.first||'')+' '+(c.last||''));
    try{ trailAdd('order-created', d.number, {cid:d.customerId, who:((c.first||'')+' '+(c.last||'')).trim(), order:d.number}); }catch(_e){}
    try{ toast('🆕 '+d.number+' created'); }catch(_e){}
  } finally { window.__draftBusy = false; }
  return true;
}
/* @detail @order — open the detail screen on a DRAFT held in memory—no record, no number, no log line—so backing out of a mis-clicked name leaves nothing behind */
function newDetailOrder(cid){
  var c=cust(cid); if(!c){ toast('Customer not found'); return; }
  if(!(c&&c.mainStore)){ toast('🏪 This customer has no main store — open their card, pick their store and Save, then detail'); return; }
  var _ms=storeById(c.mainStore); if(_ms&&_ms.retired){ toast('🏪 '+_ms.name+' is closed — open their card, pick the store they use now and Save, then detail'); return; }
  var store=c.mainStore;
  if(window.__xStorePick && window.__xStorePick.cid===cid){ store=window.__xStorePick.store; window.__xStorePick=null; }
  else if(xStoreAsk && STORES.isCounter(store) && STORES.isCounter(homeStore()) && store!==homeStore()){ xStoreAsk(cid, store, newDetailOrder); return; }
  try{ var pd=window.__draftOrder; if(pd && !draftHasContent(pd)){ var pc=cust(pd.customerId)||{};
    trailAdd('detail-abandoned', ((pc.first||'')+' '+(pc.last||'')).trim(), {cid:pd.customerId}); } }catch(_e){}
  var o={id:uid(),number:'',draft:true,customerId:cid,storeId:store,rungStore:homeStore(),status:'Received',kind:'press',pieceCount:0,quickCount:0,uncounted:true,pressType:'New order',promise:(custIsRoute(c)?routePromise(store):(c.noRushCharge?promiseOpenISO(isoLocal(rushReady(store)),store):promiseDefault(store))),comments:'',orderUpcharges:[],splits:[],paymentStatus:'unpaid',rackLoc:'',rush:!!(c.noRushCharge&&!custIsRoute(c)),alterations:false,createdAt:Date.now(),lines:[]};
  window.__draftOrder=o;
  try{ trailAdd('detail-open', ((c.first||'')+' '+(c.last||'')).trim(), {cid:cid}); }catch(_e){}
  go('detail',{orderId:o.id});
}
/* @detail @customer — the door into detailing a picked customer */
function detailChoose(cid, asked){ var c=cust(cid); if(!c){ toast('Customer not found'); return; }
  if(!asked && (c.imported || !custNameOK(c)) && !(window.__bumperSkip&&window.__bumperSkip[cid])){ window.__bumperThen=function(){ detailChoose(cid, true); }; custBumper(cid); return; }
  var mine=(DB.orders||[]).filter(function(o){ return o.customerId===cid && ['Received','Detailed','In Process'].indexOf(o.status)>=0; });
  if(!mine.length){ newDetailOrder(cid); return; }
  mine.sort(function(a,b){ return (b.createdAt||0)-(a.createdAt||0); });
  var quicks=mine.filter(function(o){ var qc=(o.quickCount||0); return !o.uncounted && qc>0 && (o.lines||[]).length < qc; });
  var others=mine.filter(function(o){ return quicks.indexOf(o)<0; });
  var h='<h2>👕 '+esc(custName(c))+'</h2><p class="muted">'+mine.length+' order'+(mine.length===1?'':'s')+' in progress — pick one to detail, or start fresh.</p>';
  h+='<button class="btn green" style="width:100%;padding:14px;font-size:16px;margin:2px 0 12px" onclick="closeModal();newDetailOrder(\''+cid+'\')">➕ Start a new order</button>';
  if(quicks.length){ h+='<label>📦 Quick orders waiting to be detailed</label><div style="display:flex;flex-direction:column;gap:6px;margin:2px 0 12px">'+quicks.map(function(o){ var qc=o.quickCount||o.pieceCount||0; return '<button class="btn" style="text-align:left;padding:11px" onclick="closeModal();go(\'detail\',{orderId:\''+o.id+'\'})">'+statusPill(o.status)+' <b>'+esc(o.number)+'</b> · '+esc(o.pressType||o.kind||'')+' · <b>quick counted '+qc+'</b>, '+(o.lines||[]).length+' detailed ▶</button>'; }).join('')+'</div>'; }
  if(others.length){ h+='<label>✏️ Orders in progress — re-detail</label><div style="display:flex;flex-direction:column;gap:6px">'+others.map(function(o){ return '<button class="btn" style="text-align:left;padding:11px" onclick="closeModal();go(\'detail\',{orderId:\''+o.id+'\'})">'+statusPill(o.status)+' <b>'+esc(o.number)+'</b> · '+esc(o.pressType||o.kind||'')+' · '+(o.lines||[]).length+' pc'+((o.lines||[]).length===1?'':'s')+' ▶</button>'; }).join('')+'</div>'; }
  h+=rowCancel();
  modal(h); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
var PRINT_DEFAULTS={
  receipt:{label:'🧾 Receipt / Ticket',header:SHOP.NAME.toUpperCase(),tagline:'',footer:'Thank you!',width:32,fontPx:13,copies:1,showLogo:true,showStore:true,showPromise:true,showPhone:true,showBarcode:true,showPrices:true},
  bag:{label:'👜 Bag / split ticket',header:SHOP.NAME.toUpperCase(),tagline:'',footer:'',width:32,fontPx:13,copies:1,showLogo:true,showStore:true,showPromise:true,showPhone:false,showBarcode:true,showPrices:true},
  quote:{label:'🧮 Quote',header:SHOP.NAME.toUpperCase()+' — QUOTE',tagline:'',footer:'Estimate only — thank you!',width:30,fontPx:13,showLogo:true},
  statement:{label:'📑 Statement',header:SHOP.NAME.toUpperCase()+' — STATEMENT',tagline:'',footer:'Please remit. Thank you!',width:30,fontPx:13,showLogo:true},
  manifest:{label:'🚚 Route manifest',header:'ROUTE MANIFEST',tagline:'',footer:'',width:42,fontPx:13,showLogo:true},
  priceList:{label:'📋 Price list',header:SHOP.NAME.toUpperCase()+' — PRICE LIST',tagline:'',footer:'Prices subject to change. Sales tax added at checkout.',width:40,fontPx:13,showLogo:true}
};
/* @print @settings — the print settings for ONE document type, defaults merged under whatever the shop has changed—so a per-document tweak never has to be repeated at a call site */
function PC(doc){ var d=PRINT_DEFAULTS[doc]||{}; var cfg=(S().print&&S().print[doc])||{}; return Object.assign({},d,cfg); }
/* @print @input — repeat a character to pad a receipt column */
function rep(ch,w){ w=Math.max(0,Math.floor(w)); var s=''; for(var i=0;i<w;i++) s+=ch; return s; }
/* @print — centre text in a fixed-width receipt column, truncating rather than wrapping */
function centerLine(s,w){ s=String(s==null?'':s); if(s.length>=w) return s.slice(0,w); return rep(' ',Math.floor((w-s.length)/2))+s; }
/* @print @receipt — the verse on a ticket */
function bibleVerse(seed,lang){ var a=(lang==='es'&&typeof BIBLE_VERSES_ES!=='undefined'&&BIBLE_VERSES_ES.length)?BIBLE_VERSES_ES:BIBLE_VERSES; if(!a||!a.length) return null; var idx; if(seed){ seed=String(seed); var h=0; for(var i=0;i<seed.length;i++){ h=(h*31+seed.charCodeAt(i))>>>0; } idx=h%a.length; } else { idx=Math.floor(Math.random()*a.length); } return a[idx]; }
/* @print — centre-wrap a run of text into a fixed-width ticket */
function wrapCenter(s,W){ var words=String(s).split(/\s+/); var line='',out=''; for(var i=0;i<words.length;i++){ var w=words[i]; if(line && (line+' '+w).length>W){ out+=centerLine(line,W)+'\n'; line=w; } else { line=line?line+' '+w:w; } } if(line) out+=centerLine(line,W)+'\n'; return out; }
/* @input @render — an ISO date to the US order a person reads */
function fmtDate(d){ if(!d) return ''; var s=String(d).slice(0,10).split('-'); return s.length===3?(s[1].replace(/^0+(?=\d)/,'')+'-'+s[2].replace(/^0+(?=\d)/,'')+'-'+s[0].slice(-2)):String(d); }
/* @print — print through the settings for THAT document type, so a receipt and a bag tag can differ in width, font and copies without any caller knowing */
function printText(text,doc,storeId,rack){ var c=PC(doc||'receipt'); printRaw(text,c.width||32,c.fontPx||13,c.copies||1,c.showLogo!==false,null,storeId,rack); }
/* @quick @intake @print */
function quickDoneCard(created,c,isRush,isAlt,_nt){
  const shopT=created.map(o=>receiptText(o,c,null,true)).join('\n\n- - - - - - - - - - - -\n\n');
  let h='<div style="text-align:center"><div style="font-size:38px">✅</div><h2>'+(isRush?'⚡ RUSH · ':'')+(isAlt?'✂ ALTERATIONS · ':'')+created.length+' ticket'+(created.length>1?'s':'')+' created</h2>'+
    '<p class="muted">'+created.map(o=>o.number+' ('+o.kind+')').join(' · ')+'</p>'+
    '<p>📲 '+(_nt.sent?('Text sent to '+esc(c.first)+' '+esc(c.last)):('No text — '+esc(_nt.reason)))+'</p></div>'+
    '<div class="muted" style="text-align:center;font-size:11px">— our copy (goes in the bag) —</div><div class="receipt">'+esc(shopT)+'</div>'+
    '<div class="row" style="justify-content:center;margin-top:12px;flex-wrap:wrap">'+
      '<button class="btn" onclick="quickFinish([\''+created.map(o=>o.id).join("','")+'\'],true)">🧾 Customer copy + bags</button>'+
      '<button class="btn green big" onclick="quickFinish([\''+created.map(o=>o.id).join("','")+'\'],false)">✅ Finished — print bags</button></div>';
  modal(h);
}
/* @quick @nav — take the Quick screens out of the back history once a Quick is finished */
function quickCloseNav(){ try{ state.navStack=(state.navStack||[]).filter(function(e){ return !(e && (e.screen==='quickform' || e.screen==='quick')); }); window.__quickClosed=true; }catch(e){} }
/* @pickup — what this customer can collect right now */
function pickupReady(cid){ return DB.orders.filter(o=>o.customerId===cid && ['Ready','Racked'].includes(o.status) && !o.laterPickup); }
/* @quick @print @intake — finish a quick */
function quickFinish(ids, withCustomer){ ids=(ids||[]).filter(Boolean); if(!ids.length){ closeModal(); go('home'); return; }
  var first=order(ids[0]);
  if(withCustomer){ printText(combinedCustomerText(ids),'receipt',(first&&first.storeId)||homeStore(),''); }
  ids.forEach(function(id){ var o=order(id); if(o) printText(receiptText(o,cust(o.customerId)||{},null,true),'receipt',o.storeId,''); });
  var cid=first&&first.customerId; var rdy=cid?pickupReady(cid):[];
  if(rdy.length){ var pc=cust(cid)||{}; var pcs=rdy.reduce(function(a,o){return a+(o.pieceCount||0);},0);
    modal('<div style="text-align:center"><div style="font-size:40px">🛎</div><h2>Run a pickup?</h2><p>'+esc(((pc.first||'')+' '+(pc.last||'')).trim())+' already has <b>'+rdy.length+' order'+(rdy.length>1?'s':'')+' ready</b> ('+pcs+' pcs · '+money(pickupDue(cid))+' due).</p><div class="row" style="justify-content:center;margin-top:12px;flex-wrap:wrap"><button class="btn green big" onclick="closeModal();quickCloseNav();go(\'pickup\',{customerId:\''+cid+'\'})">🛎 Run pickup ▶</button><button class="btn gray" onclick="closeModal();go(\'home\')">Not now</button></div></div>'); return; }
  quickCloseNav(); closeModal(); go('home'); }
/* @print @receipt */
function combinedCustomerText(ids){
  if(!ids||!ids.length) return '';
  var first=order(ids[0]); var c=cust(first.customerId)||{}; var st=storeById(first.storeId)||{name:'',zip:''}; var cfg=PC('receipt'); var W=Math.max(20,cfg.width||30);
  var r=centerLine(cfg.header||SHOP.NAME.toUpperCase(),W)+'\n';
  if(cfg.tagline) r+=centerLine(cfg.tagline,W)+'\n';
  if(cfg.showStore!==false) r+=centerLine((String(st.name).split('–')[1]||st.name||'').trim(),W)+'\n'+centerLine(st.zip||'',W)+'\n';
  r+=rep('=',W)+'\n'+centerLine('CUSTOMER COPY',W)+'\n'+rep('-',W)+'\n';
  r+=(c.first||'')+' '+(c.last||'')+(cfg.showPhone!==false?'  '+fmtPhone(c.phone):'')+'\n';
  var pr={}; ids.forEach(function(id){ pr[order(id).promise]=1; });
  r+='Promise: '+Object.keys(pr).map(fmtDate).join(', ')+'\n'+rep('-',W)+'\n';
  ids.forEach(function(id){ var o=order(id); if(o.kind==='washfold'){ r+='Wash & Fold (weighed at detail)\n'; } else { var n=o.quickCount||o.pieceCount||o.lines.length; r+=(o.pressType||o.kind)+': '+n+' piece'+(n===1?'':'s')+'\n'; } });
  r+=rep('-',W)+'\n';
  if(require('./print').textsOn()) r+=wrapCenter('We will text your total to '+(c.phone?fmtPhone(c.phone):'you')+' when your order is ready.',W);
  if(cfg.footer) r+=centerLine(cfg.footer,W)+'\n';
  if(S().bibleVerse!==false){ var bv=bibleVerse(ids.join('-')); if(bv){ r+=rep('-',W)+'\n'+wrapCenter('"'+bv.t+'"',W)+centerLine('- '+bv.r,W)+'\n'; } }
  return r;
}
/* @garment — every visit one heat-sealed garment has made to this shop, newest first */
function _garmentVisits(hsl){ var hist=[]; (DB.orders||[]).forEach(function(o){ (o.lines||[]).forEach(function(l){ if(l.hsl===hsl) hist.push({o:o,l:l}); }); }); hist.sort(function(a,b){ return (b.o.createdAt||0)-(a.o.createdAt||0); }); return hist; }
/* @garment @scan — the most recent photos of one garment across all its visits */
function _garmentPhotos(hist){ for(var k=0;k<hist.length;k++){ if((hist[k].l.photos||[]).length) return hist[k].l.photos; } return []; }
/* @garment — open every photo of a tagged piece, from all its visits */
function openPhotosForGarment(hsl){ _showPhotoModal(_garmentPhotos(_garmentVisits((hsl||'').trim())), '🏷️ '+hsl); }
/* @garment @render — a piece's photo thumbnail that opens the tag's photos */
function photoThumbRef(ref,hsl,px){ ref=String(ref||''); if(!ref) return ''; px=px||46;
  try{ if(typeof setTimeout==='function') setTimeout(photoHydrate,30); }catch(e){}
  return '<span class="gthumb" data-pref="'+esc(ref)+'" onclick="event.stopPropagation();openPhotosForGarment('+jsArg(String(hsl||''))+')" title="What this piece looks like — tap to enlarge" style="display:inline-flex;width:'+px+'px;height:'+px+'px;border-radius:8px;background:#eef2f8;border:1px solid #d7e0ec;align-items:center;justify-content:center;font-size:'+Math.round(px*0.45)+'px;cursor:pointer;overflow:hidden;flex:none">👕</span>'; }
/* @garment @render — fill every waiting thumbnail with its real image */
function photoHydrate(){ var els; try{ els=document.querySelectorAll('span.gthumb[data-pref]'); }catch(e){ return; }
  Array.prototype.forEach.call(els,function(el){ if(el.getAttribute('data-done')) return; el.setAttribute('data-done','1');
    _photoFetch(el.getAttribute('data-pref')).then(function(src){ if(!src) return; var img=document.createElement('img'); img.src=src; img.style.cssText='width:100%;height:100%;object-fit:cover'; el.textContent=''; el.appendChild(img); }); }); }
/* @garment @render — the reference thumbnail for a garment by heat-seal */
function garmentPhotoThumb(hsl,px){ hsl=String(hsl||'').trim(); if(!hsl) return ''; var refs=_garmentPhotos(_garmentVisits(hsl)); return refs.length?photoThumbRef(refs[0],hsl,px):''; }
  return { garmentPhotoThumb: garmentPhotoThumb, isRouteStore: isRouteStore, custBizToggle: custBizToggle, toggleRouteFields: toggleRouteFields, useExistingCustomer: useExistingCustomer, editNewUnique: editNewUnique, starchLabel: starchLabel, hasStarchSplit: hasStarchSplit, customerOpenIssues: customerOpenIssues, modalReminder: modalReminder, staffNotesHtml: staffNotesHtml, pickupIssuePopup: pickupIssuePopup, custNameOK: custNameOK, draftHasContent: draftHasContent, isDraftOrder: isDraftOrder, draftPromote: draftPromote, newDetailOrder: newDetailOrder, detailChoose: detailChoose, quickDoneCard: quickDoneCard, quickFinish: quickFinish, quickCloseNav: quickCloseNav, combinedCustomerText: combinedCustomerText, pickupReady: pickupReady, openPhotosForGarment: openPhotosForGarment, photoThumbRef: photoThumbRef, photoHydrate: photoHydrate };
}
const SHOP = require('./shop');
const STORES = require('./stores');
const adminM = require('./admin'), printM = require('./print'), quickM = require('./quick'), prepayM = require('./prepay'), searchM = require('./search'), VERSES = require('./verses');
/* @customer @port */
function v1NotesCust(c) {
  if (!c) return null; const x = quickM.v1QuickCust(c);
  x.prefs = Object.assign({}, c.prefs || {}); x.business = c.business || ''; x.isBusiness = !!c.isBusiness; x.imported = !!c.imported;
  if (c.phoneFix && typeof c.phoneFix === 'object') x.phoneFix = JSON.parse(JSON.stringify(c.phoneFix));
  return x;
}
/* @order @port */
function v1NotesOrder(o, money) {
  const x = searchM.v1SearchOrder(o, money);
  x.lines.forEach(function (l, i) { const s = (o.lines || [])[i] || {}; if (s.issue) l.issue = JSON.parse(JSON.stringify(s.issue)); });
  x.kind = o.kind || ''; x.quickCount = o.pieces || 0; if (o.kind === 'express' || (o.pieces === 0 && !o.parentId && !o.bagOf)) x.uncounted = true;
  if (PRESS_TYPE[o.kind]) x.pressType = PRESS_TYPE[o.kind];
  if (o.laterPickup) x.laterPickup = true;
  return x;
}
const PRESS_TYPE = printM.PRESS_TYPE;
/* @detail @order — the Detail-now draft as the Detail screen reads an order */
function v2DraftOrder(d) {
  return { id: d.id, number: '', custId: d.customerId, store: String(d.storeId), pieces: 0, promise: d.promise || null, rush: !!d.rush, alterations: !!d.alterations, parentId: null, status: 'received', voided: false, where: null,
    lines: [], adjustments: [], subtotal: 0, taxCents: 0, total: 0, taxRate: null, receivedAt: d.createdAt || null, reminders: [], scanned: [], childOrders: [], bagOf: null, kind: d.kind || 'press', draft: true,
    redoAll: d.redoAll || null, redoReq: d.redoReq ? Object.assign({ status: 'pending' }, d.redoReq) : null };
}
/* @intake @fact */
function kitFor(v, ctx) {
  const c0 = ctx || {}, book = (v && v.pricebook) || {}, home = Number(c0.store || 1);
  const settings = { stores: Object.keys(book.stores || {}).map(function (k) { return adminM.v1Store(book.stores[k]); }), promiseDays: book.promiseDays == null ? 7 : book.promiseDays };
  if (book.print) settings.print = book.print; if (book.bibleVerse != null) settings.bibleVerse = book.bibleVerse;
  const cs = ((v && v.customers) || []).map(v1NotesCust).filter(Boolean), os = ((v && v.orders) || []).map(function (o) { return v1NotesOrder(o, v.money); });
  const cById = Object.create(null), oById = Object.create(null); cs.forEach(function (c) { cById[c.id] = c; }); os.forEach(function (o) { oById[o.id] = o; });
  const qk = quickM.kitFor(book, (v && v.customers) || [], { store: home }), pk = printM.kitFor(book, (v && v.customers) || [], null, { cards: v && v.cards }), out = { facts: [], log: [], printed: [] };
  const v2o = Object.create(null); ((v && v.orders) || []).forEach(function (o) { v2o[o.id] = o; });
  let sink = null;
  const k = kit({ S: function () { return settings; }, DB: { customers: cs, orders: os }, document: c0.document, window: c0.window, modal: c0.modal, closeModal: c0.closeModal, pickCustomer: c0.pickCustomer, newCustomerForm: c0.newCustomerForm,
    canClearIssue: function () { return true; }, toast: c0.toast, go: c0.go, uid: function () { return c0.uid ? c0.uid() : 'o-' + Date.now().toString(36); }, homeStore: function () { return home; },
    genOrderNumber: function (sid) { return c0.number(sid); }, logEvent: function (a, b) { out.log.push(a + ' — ' + b); }, custBumper: c0.custBumper, trailAdd: c0.trailAdd, xStoreAsk: c0.xStoreAsk || null,    
    routePromise: qk.routePromise, isoLocal: qk.isoLocal, rushReady: qk.rushReady, promiseDefault: qk.promiseDefault, promiseOpenISO: qk.promiseOpenISO,
    order: function (id) { return oById[id] || null; }, receiptText: pk.receiptText, verses: VERSES, state: { params: {}, navStack: [] },
    _showPhotoModal: function (refs, title) { if (c0.showPhotos) c0.showPhotos(refs, title); }, _photoFetch: function (ref) { return c0.photoFetch ? c0.photoFetch(ref) : Promise.resolve(''); },
    printRaw: function (text, W2, px, copies, logo, title, sid) { const p = { text: String(text), store: sid, copies: copies || 1 }; out.printed.push(p); if (sink) sink.push(p); else if (c0.printMany) c0.printMany([p]); },
    pickupDue: function (cid) { return k.pickupReady(cid).reduce(function (t, o) { return t + (v2o[o.id] ? prepayM.orderOpen(v2o[o.id], v.money) : 0); }, 0) / 100; } });
  k.custById = cById; k.orderById = oById; k.out = out;
  k.quickDone = function (created, cid, nt) { const c = cById[cid] || {}; const first = (created || [])[0] || {}; k.quickDoneCard(created, c, !!first.rush, !!first.alterations, nt || { sent: false, reason: 'no customer' }); };
  k.finish = function (ids, withCustomer) { const got = []; sink = got; try { k.quickFinish(ids, withCustomer); } finally { sink = null; } if (got.length && c0.printMany) c0.printMany(got); return got; };
  k.promote = function (d, content) {
    if (!d) return false; const W = c0.window || {};
    if (content) { d.lines = (content.lines || []).slice(); d.orderUpcharges = (content.orderUpcharges || []).slice(); }
    const prev = W.__draftOrder; W.__draftOrder = d; const n = os.length, ok = k.draftPromote(); d.lines = []; d.orderUpcharges = [];
    if (prev !== d) W.__draftOrder = prev || null;
    if (!ok) return false;
    const facts = [];
    os.slice(n).forEach(function (o) {
      const pl = { orderId: o.id, number: String(o.number), custId: o.customerId, store: String(o.storeId), pieces: 0, kind: String(o.kind || 'press').slice(0, 20) }; if (o.promise) pl.promise = o.promise; if (o.rush) pl.rush = true;
      facts.push({ type: 'order.received', key: o.id, payload: pl });
      if (o.rungStore != null && Number(o.rungStore) !== Number(o.storeId)) facts.push({ type: 'order.set', key: o.id, payload: { orderId: o.id, set: { rungStore: Number(o.rungStore) } } });
    });
    out.facts = out.facts.concat(facts); if (c0.onSave) c0.onSave(facts); return true;
  };
  k.remindThen = function (cid, then) { const c = cById[cid]; if (c && c.reminder && c.reminder.trim()) k.modalReminder(c, then); else if (then) then(); };
  k.orderNotesFor = function (cid, orderIds) { const c = cById[cid]; if (!c) return ''; const bare = { id: c.id, first: c.first, last: c.last };
    return (orderIds || []).filter(function (id) { return oById[id]; }).map(function (id) { return k.staffNotesHtml(bare, Object.assign({}, oById[id], { lines: [] })); }).join(''); };
  k.notesFor = function (cid, orderIds) { const c = cById[cid]; if (!c) return ''; const ids = (orderIds || []).filter(function (id) { return oById[id]; }); return ids.length ? ids.map(function (id) { return k.staffNotesHtml(c, oById[id]); }).join('') : k.staffNotesHtml(c); };
  return k;
}
module.exports = { kit: kit, kitFor: kitFor, v1NotesCust: v1NotesCust, v1NotesOrder: v1NotesOrder, v2DraftOrder: v2DraftOrder };
