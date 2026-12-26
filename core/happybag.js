'use strict';
function kit(env) {
  var DB = env.DB, state = env.state || { params: {} }, S = env.S, window = env.window || {}, document = env.document || { getElementById: function () { return null; }, removeEventListener: function () {} }, toast = env.toast || function () {}, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, go = env.go || function () {}, startQuick = env.startQuick || function () {}, newDetailOrder = env.newDetailOrder || function () {}, customerCard = env.customerCard || function () {}, genOrderNumber = env.genOrderNumber, uid = env.uid, homeStore = env.homeStore || function () { return 1; }, routePromise = env.routePromise, promiseDefault = env.promiseDefault, isoLocal = env.isoLocal, todayISO = env.todayISO, rushReady = env.rushReady, promiseClosedName = env.promiseClosedName, promiseOpenISO = env.promiseOpenISO, liveOrderUp = env.liveOrderUp || function () { return null; }, val = env.val || function (id) { var e = document.getElementById(id); return e ? e.value : ''; }, saveDB = env.saveDB || function () {}, logEvent = env.logEvent || function () {}, printText = env.printText || function () {}, receiptText = env.receiptText || function () { return ''; }, custNotify = env.custNotify || function () { return { sent: false, reason: 'texts are sent by the hub' }; }, hlcNow = env.hlcNow || function () { return Date.now(); }, printRaw = env.printRaw || function () {}, findByScan = env.findByScan || function () { return null; }, BIBLE_VERSES = (env.verses || {}).BIBLE_VERSES, BIBLE_VERSES_ES = (env.verses || {}).BIBLE_VERSES_ES, custPaper = env.custPaper || function () { return null; };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @render */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @customer — a name for a person to read, business first when there is one */
function custName(c){ if(!c) return ''; var nm=((c.first||'')+' '+(c.last||'')).trim(); if(c.isBusiness&&(c.business||'').trim()) return c.business.trim()+(nm?' ('+nm+')':''); return nm; }
/* @customer — the same name sorted for a list—and the reason a business is no longer printed as a bare comma */
function custListLabel(c){ if(!c) return ''; if(c.isBusiness&&(c.business||'').trim()){ var nm=((c.first||'')+' '+(c.last||'')).trim(); return c.business.trim()+(nm?' — '+nm:''); } return (c.last||'')+', '+(c.first||''); }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @customer — look a customer up by id—the single resolver every screen shares */
function cust(id){
  var c=DB.customers.find(x=>x.id==id);
  if(c && c.mergedInto && c.mergedInto!==id){ var k=DB.customers.find(x=>x.id==c.mergedInto); if(k) return k; }
  return c;
}
/* @route @customer — is this a route customer */
function custIsRoute(c){ return !!(c && c.route && String(c.route).trim()); }
/* @sms @customer — the name used inside a text message */
function smsGreetName(c){ if(!c) return '';
  return String(c.first||'').trim() || String(c.business||'').trim() || String(c.last||'').trim(); }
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
/* @bag — the customer's short bag number, minted once */
function bagNoFor(c){ if(!c) return ''; if(!c.bagNo){ var used={}; (DB.customers||[]).forEach(function(x){ if(x&&x.bagNo) used[x.bagNo]=1; }); var n; do { n=String(10000+Math.floor(Math.random()*89999)); } while(used[n]); c.bagNo=n; c._t=hlcNow(); try{ saveDB(); }catch(e){} } return c.bagNo; }
/* @bag — the code printed on a customer's durable bag tag */
function bagCodeFor(c){ return c ? ('HB'+bagNoFor(c)) : ''; }
/* @quick @intake — which customer a scanned HB bag code belongs to */
function matchBagCode(raw){ raw=(raw||'').trim().toUpperCase().replace(/[\s\-]/g,''); if(!/^HB\d{4,}$/.test(raw)) return null; var no=raw.slice(2); var m=null; (DB.customers||[]).forEach(function(c){ if(c && c.bagNo && String(c.bagNo)===no) m=c; }); return m; }
/* @bag @intake — this customer's bag that is still in the shop, so a durable tag scanned a second time cannot mint a second ticket */
function openBagOrder(cid){
  if(!cid) return null;
  var live=(DB.orders||[]).filter(function(o){
    return o && o.customerId===cid && o.uncounted
        && ['PickedUp','Void','Split'].indexOf(o.status)<0 && !o.voided;
  });
  live.sort(function(a,b){ return (b.createdAt||0)-(a.createdAt||0); });
  return live[0]||null;
}
/* @bag @detail @scan */
function bagToDetail(cid){
  if(!cid) return null;
  var live=(DB.orders||[]).filter(function(x){ return x && x.customerId===cid && x.uncounted && x.status==='Received' && !x.voided; });
  live.sort(function(a,b){ return (b.createdAt||0)-(a.createdAt||0); });
  return live[0]||null;
}
/* @bag @detail @scan */
function bagDetailNext(cid, ex){
  if(ex && ex.status==='Detailed'){ bagDetailAsk(cid,ex); return; }
  if(ex) toast('🛍 '+ex.number+' was detailed already — starting a new order for this bag');
  newDetailOrder(cid);
}
/* @bag @detail @scan @render */
function bagDetailAsk(cid, ex){
  var c=cust(cid)||{}; var when=ex.createdAt?new Date(ex.createdAt).toLocaleDateString([],{weekday:'short',month:'numeric',day:'numeric'}):'';
  var pcs=(ex.lines||[]).length, pw=pcs+' piece'+(pcs===1?'':'s')+' detailed';
  modal('<div style="text-align:center"><div style="font-size:38px">🛍</div><h2>Carry on with this bag, or a new one?</h2>'+
    '<p class="muted" style="margin:6px 0 2px">'+esc(custListLabel(c))+' has a bag part-way through Detail:</p>'+
    '<p style="margin:0 0 4px"><b>'+esc(ex.number)+'</b> · logged '+esc(when)+' · '+esc(pw)+(ex.rackLoc?(' · '+esc(ex.rackLoc)):'')+'</p>'+
    '<p class="muted" style="font-size:13px;margin:8px 0 12px">If this is that bag, carry on detailing it. If they handed you another bag, start an order for it.</p>'+
    '<div class="row" style="justify-content:center;gap:8px;flex-wrap:wrap">'+
    '<button class="btn green" onclick="closeModal();go(\'detail\',{orderId:\''+ex.id+'\',scan:true})">▶ Carry on '+esc(ex.number)+' ('+esc(pw)+') <small>F12</small></button>'+
    '<button class="btn" onclick="closeModal();newDetailOrder(\''+cid+'\')">🛍 A new bag — start an order</button>'+
    '</div></div>');
}
/* @store — the phone number a customer should see for a store */
function storePhone(id){ return STORES.phoneIn(S().stores,id); }    
var TAG_LINES=17;
/* @bag @print — the words on a durable bag tag, always TAG_LINES lines of at most W characters */
function bagTagText(c,W){
  W=Math.max(24,W||32); var st=storeById(c.mainStore)||{}, N=TAG_LINES, isRoute=!!(c.route&&String(c.route).trim());
  var cp=custPaper(c.id,W)||{ pays:null, tag:[], reminders:String(c.reminder||'').split('\n').map(function(s){ return s.trim(); }).filter(Boolean) };
  var rowsOf=function(s,w,pf,rp,max){ pf=pf||''; rp=rp||''; var ws=String(s||'').replace(/\s+/g,' ').trim().split(' ').filter(Boolean), out=[], ln='', lim=w-pf.length;
    for(var i=0;i<ws.length;i++){ var x=ws[i]; while(x){ if(!ln && x.length>lim){ out.push(x.slice(0,lim)); x=x.slice(lim); lim=w-rp.length; continue; } if(ln && ln.length+1+x.length>lim){ out.push(ln); ln=''; lim=w-rp.length; continue; } ln=ln?ln+' '+x:x; x=''; } }
    if(ln) out.push(ln); out=out.map(function(t,k){ return (k?rp:pf)+t; });
    if(max && out.length>max){ out=out.slice(0,max); var z=out[max-1]; out[max-1]=(z.length>=w?z.slice(0,w-1):z)+'…'; } return out; };
  var tt=' EXPRESS HAPPY BAG ', side=Math.max(0,W-tt.length);
  var hd=[centerLine(SHOP.NAME.toUpperCase(),W), centerLine(((st.name||'')+'  '+storePhone(c.mainStore)).trim(),W), (rep('=',Math.floor(side/2))+tt+rep('=',Math.ceil(side/2))).slice(0,W)];
  var ph=c.phone?fmtPhone(c.phone).slice(0,W):'', ac=c.isAccount?'ACCOUNT':'', phl=(ph||ac)?[ph&&ac&&ph.length+1+ac.length<=W ? ph+rep(' ',W-ph.length-ac.length)+ac : (ph||ac)]:[];
  var rtl=[]; if(isRoute){ var rt=String(c.route).trim().toUpperCase(), sn=Number(c.stop)||0, rl=rt+(sn?' · STOP '+sn:'');
    rtl.push(centerLine('*** DELIVERY ***',W)); if(rl.length<=W) rtl.push(centerLine(rl,W)); else { rtl.push(centerLine(rt,W)); if(sn) rtl.push(centerLine('STOP '+sn,W)); } }
  var tg=cp.tag||[], used={}, pr=[];
  for(var i=0;i<tg.length;i++){ if(used[i]) continue; used[i]=1; var a=tg[i], j=-1; if(a.length<=W) for(var q=i+1;q<tg.length;q++){ if(!used[q] && a.length+2+tg[q].length<=W){ j=q; break; } }
    if(j>=0){ used[j]=1; pr.push(a+rep(' ',W-a.length-tg[j].length)+tg[j]); } else pr=pr.concat(rowsOf(a,W,'','  ',2)); }
  var mx={ name:2, pays:2, addr:3 }, custL=function(){ return hd.concat(rowsOf(custName(c),W,'','',mx.name), phl, cp.pays?rowsOf(cp.pays.short,W,'','  ',mx.pays):[], rtl, isRoute?rowsOf(c.address,W,'','',mx.addr).map(function(x){ return centerLine(x,W); }):[], pr); };
  mx={ name:99, pays:99, addr:99 };
  var rem=cp.reminders||[], fitIn=N-(rem.length?1:0), L=custL(), cc=0, bl=rem.map(function(t){ return rowsOf(t,W,'! ','  '); }), all=bl.reduce(function(t,b){ return t+b.length; },0);
  var shows=function(n){ var room=N-1-n, got=0, k=0; if(n+all<=N) return all; for(;k<bl.length;k++){ if(bl[k].length<=room-got) got+=bl[k].length; else break; } return k?got:Math.max(0,room); };
  var m0=mx; mx={ name:1, pays:1, addr:1 }; var best=shows(custL().length); mx=m0;
  var over=function(){ return L.length>fitIn || (L.length+all>N && shows(L.length)<best); };
  if(over()){ mx={ name:2, pays:2, addr:3 }; L=custL(); }
  ['name','pays','addr'].forEach(function(k){ if(over()){ mx[k]=1; L=custL(); } });
  ['addr','pays','name'].forEach(function(k){ var m=mx[k]; while(m<99){ mx[k]=m+1; var L2=custL(); if(L2.length===L.length){ mx[k]=99; break; } if(L2.length>fitIn || shows(L2.length)<best){ mx[k]=m; break; } L=L2; m++; } });
  ['name','pays'].forEach(function(k){ while(L.length<=fitIn && mx.addr<99){ var s=mx[k], a=mx.addr; mx[k]=1; var n1=custL().length; mx[k]=s; var rk=1+L.length-n1; if(rk<2) break; mx[k]=rk-1; mx.addr=a+1; var L3=custL(); if(L3.length!==L.length){ mx[k]=s; mx.addr=a; break; } L=L3; } });
  if(L.length>fitIn){ cc=L.length-(N-1); L=L.slice(0,N-1); }
  var more=function(n,cut,cw){ var s=(cw?cw+(n?' +'+n+' reminder'+(n===1?'':'s'):''):cut?'(continued)'+(n?' +'+n+' more':''):'+'+n+' more reminder'+(n===1?'':'s'))+' - see screen', s2=(cw?cw+(n?' +'+n:''):n?'+'+n+' more':'(continued)')+' - see screen'; return centerLine(s.length<=W?s:s2.length<=W?s2:'see screen',W); };
  if(cc) L.push(more(rem.length,false,cc<=pr.length?'+prefs':'+more'));
  else if(rem.length){ var left=N-L.length;
    if(all+1<=left){ if(left-all-1>=1) L.push(' '); L.push(centerLine(rem.length>1?'*** REMINDERS ***':'*** REMINDER ***',W)); bl.forEach(function(b){ L=L.concat(b); }); }
    else if(all<=left) bl.forEach(function(b){ L=L.concat(b); });
    else { var room=left-1, shown=0, got=[], cut=false; for(var b=0;b<bl.length;b++){ if(bl[b].length<=room-got.length){ got=got.concat(bl[b]); shown++; } else break; }
      if(!shown && room>=1){ got=bl[0].slice(0,room); var z=got[room-1]; got[room-1]=(z.length>=W?z.slice(0,W-1):z)+'…'; cut=true; }
      L=L.concat(got); while(L.length<N-1) L.push(' '); L.push(more(rem.length-shown-(cut?1:0),cut,'')); } }
  var vl=[]; if(!isRoute && L.length<N && S().bibleVerse!==false && BIBLE_VERSES && BIBLE_VERSES.length){ var lf=N-L.length, fit=BIBLE_VERSES.filter(function(v){ return 2+wrapCenter('"'+v.t+'"',W).split('\n').length-1<=lf-1; });
    if(fit.length){ var bv=fit[Math.floor(Math.random()*fit.length)]; vl=[rep('-',W)].concat(wrapCenter('"'+bv.t+'"',W).split('\n').filter(Boolean), [centerLine('- '+bv.r,W)]); } }
  while(L.length+vl.length<N) L.push(' ');
  return L.concat(vl).join('\n')+'\n';
}
/* @print — prints a customer's durable bag tag with its barcode on their own store's printer, logged */
function printBagTag(cid){
  var c=cust(cid); if(!c){ toast('Customer not found'); return; }
  var code=bagCodeFor(c), cfg=PC('bag'), W=Math.max(24,cfg.width||32);
  var txt='*'+code+'*'+String.fromCharCode(10)+centerLine(code,W)+String.fromCharCode(10)+bagTagText(c,W);
  printRaw(txt, W, (cfg.fontPx||13)+2, 1, false, '', (c.mainStore)||homeStore(), '');
  try{ logEvent('Bag tag printed', custName(c)+' · '+code); }catch(e){}
}
/* @bag @intake — start a Happy Bag */
function createExpressBag(cid,opts){ opts=opts||{};
  const c=cust(cid); if(!c){ toast('Customer not found'); return; }
  var _ex=openBagOrder(cid);
  if(_ex && !opts.second){ bagSecondAsk(cid,_ex,'create'); return; }
  if(!c.mainStore){ toast('🏪 This customer has no main store — open their card, pick their store and Save, then take the bag'); return; }
  var _ms=storeById(c.mainStore); if(_ms&&_ms.retired){ toast('🏪 '+_ms.name+' is closed — open their card, pick the store they use now and Save, then take the bag'); return; }
  let _hbStore=c.mainStore;
  const num=genOrderNumber(_hbStore);
  var _qe=document.getElementById('qcm'); var _cm=(_qe && typeof _qe.value==='string')?String(_qe.value).trim():'';
  const _rushEl=document.getElementById('qrush'); const _isRush=!!(_rushEl&&_rushEl.checked) || !!c.noRushCharge;
  let _promise=val('qpd')||promiseDefault(_hbStore);
  if(_promise<todayISO()) _promise=promiseDefault(_hbStore);
  { const _hn=promiseClosedName(_promise,_hbStore); if(_hn) _promise=promiseOpenISO(_promise,_hbStore); }
  if(custIsRoute(c)) _promise=routePromise(_hbStore);
  else if(c.noRushCharge) _promise=promiseOpenISO(isoLocal(rushReady(_hbStore)),_hbStore);
  const o={id:uid(),number:num,customerId:cid,storeId:_hbStore,rungStore:homeStore(),status:'Received',kind:'express',pieceCount:0,quickCount:0,uncounted:true,pressType:'Happy Bag',promise:_promise,comments:'Happy Bag — uncounted, counted at the plant'+(_cm?' · '+_cm:''),orderUpcharges:[],splits:[],paymentStatus:'unpaid',rackLoc:'',rush:_isRush,alterations:false,createdAt:Date.now(),lines:[]};
  if(_isRush && !c.noRushCharge){ const _ru=liveOrderUp('Rush'); if(_ru) o.orderUpcharges.push({id:_ru.id,name:_ru.name,basis:_ru.basis,amt:_ru.amount,reason:'Rush'}); }
  DB.orders.push(o); saveDB();
  logEvent('Happy Bag', num+' · '+c.first+' '+c.last+(opts.second?' — SECOND open bag, confirmed at the counter':'')+(_isRush?' · RUSH':'')+(_cm?' (uncounted, ticket printed — comment: '+_cm+')':' (uncounted, no ticket)'));
  if(_cm){ try{ printText(receiptText(o,c,null,true),'receipt',o.storeId,''); }catch(e){} }
  if(window.__quickKey){ document.removeEventListener('keydown',window.__quickKey); window.__quickKey=null; }
  var _nt=custNotify(c,'dropoff-express',TW.own(S(),'happybag')?TW.fill(TW.own(S(),'happybag'),{name:smsGreetName(c),day:require('./usdates').usDay(o.promise)})  :SHOP.NAME+': Got your Happy Bag, '+smsGreetName(c)+'! We\'ll count and process it, ready by '+require('./usdates').usDay(o.promise)+'. We\'ll text you when it\'s done - thank you!',{custId:cid});
  var _rd=typeof env.pickupOffer==='function'?env.pickupOffer(cid):null;
  modal('<div style="text-align:center"><div style="font-size:38px">📦</div><h2>'+(_isRush?'⚡ RUSH · ':'')+'Happy Bag logged</h2><p class="muted">'+esc(c.first+' '+c.last)+' · '+num+' · ready '+require('./usdates').usDay(o.promise)+'</p><p>'+(_cm?'🖨 Ticket printed — it carries your comment.':'No ticket printed.')+' 📲 '+(_nt.sent?'Text sent to '+esc(c.first):'No text — '+esc(_nt.reason))+'.</p>'+(_rd?'<p style="font-size:17px">🛎 '+esc(c.first)+' already has <b>'+_rd.orders+' order'+(_rd.orders>1?'s':'')+' ready</b> ('+_rd.pieces+' pcs · '+esc(_rd.due)+').</p>':'')+'</div><div class="row mid">'+(_rd?'<button class="btn green big" onclick="closeModal();quickCloseNav();go(\'pickup\',{customerId:'+jsArg(cid)+'})">🛎 Run pickup ▶ <small>F12</small></button><button class="btn gray" onclick="closeModal();go(\'home\')">Not now</button>':'<button class="btn gray" onclick="closeModal();go(\'home\')">🏠 Done</button>')+'</div>');
}
/* @bag @intake — ask whether this is the bag already on file or a genuinely new one */
function bagSecondAsk(cid, ex, mode){
  var c=cust(cid)||{}; var when=ex.createdAt?new Date(ex.createdAt).toLocaleDateString([],{weekday:'short',month:'numeric',day:'numeric'}):'';
  var pcs=(ex.lines||[]).length;
  modal('<div style="text-align:center"><div style="font-size:38px">🛍</div><h2>Same bag, or another one?</h2>'+
    '<p class="muted" style="margin:6px 0 2px">'+esc(custListLabel(c))+' already has a bag in the shop:</p>'+
    '<p style="margin:0 0 4px"><b>'+esc(ex.number)+'</b> · logged '+esc(when)+' · '+esc(ex.status||'')+(pcs?(' · '+pcs+' pc detailed'):' · not counted yet')+(ex.rackLoc?(' · '+esc(ex.rackLoc)):'')+'</p>'+
    '<p class="muted" style="font-size:13px;margin:8px 0 12px">If this is that same bag scanned again, open it. If they handed you a second bag, log it as its own.</p>'+
    '<div class="row" style="justify-content:center;gap:8px;flex-wrap:wrap">'+
    '<button class="btn green" onclick="closeModal();go(\'order\',{orderId:\''+ex.id+'\'})">📂 Same bag — open '+esc(ex.number)+'</button>'+
    '<button class="btn" onclick="bagSecondGo(\''+cid+'\',\''+(mode||'create')+'\')">🛍 A second bag — log it</button>'+
    '</div></div>');
}
/* @bag @intake — the answer */
function bagSecondGo(cid, mode){ closeModal();
  if(mode==='form'){ startQuick(cid,{hb:true}); return; }
  createExpressBag(cid,{second:true});
}
/* @bag @scan @quick */
function quickNavBag(q){
  var _bc=matchBagCode(q); if(_bc){
      var _ex=openBagOrder(_bc.id);
      if(window.__custPickMode==='detail'){
        var _dt=bagToDetail(_bc.id);
        if(_dt){ toast('🛍 '+_dt.number+' — already quicked, opening it'); go('detail',{orderId:_dt.id,scan:true}); }
        else bagDetailNext(_bc.id,_ex);
      } else {
        if(_ex){ bagSecondAsk(_bc.id,_ex,'form'); }
        else startQuick(_bc.id,{hb:true});
      }
      return; }
}
/* @bag @scan @customer */
function searchScanBag(v){
var bc=matchBagCode(v); if(bc){
    var ex=openBagOrder(bc.id);
    toast(ex ? ('🛍 '+custListLabel(bc)+' · bag '+ex.number+' is already logged') : ('🛍 '+custListLabel(bc)+' · no bag logged yet'));
    customerCard(bc.id); return; }
}
/* @scan @detail @quick */
function quickNavScan(q){
    if(/\d/.test(q) && q.replace(/\D/g,'').length>=6){ var _f=findByScan(q.trim());
      if(_f && _f.order){
        if(_f.line){ if(window.__custPickMode==='detail') newDetailOrder(_f.order.customerId); else startQuick(_f.order.customerId); }
        else { if(window.__custPickMode==='detail') go('detail',{orderId:_f.order.id}); else startQuick(_f.order.customerId); }
        return true; } }
}
  return { custName: custName, custListLabel: custListLabel, starchLabel: starchLabel, bagNoFor: bagNoFor, bagCodeFor: bagCodeFor, matchBagCode: matchBagCode, openBagOrder: openBagOrder, bagToDetail: bagToDetail, bagDetailNext: bagDetailNext, bagDetailAsk: bagDetailAsk, storePhone: storePhone, bagTagText: bagTagText, printBagTag: printBagTag, createExpressBag: createExpressBag, bagSecondAsk: bagSecondAsk, bagSecondGo: bagSecondGo, quickNavBag: quickNavBag, searchScanBag: searchScanBag, quickNavScan: quickNavScan };
}
const TW = require('./textwords');
const SHOP = require('./shop');
const STORES = require('./stores');
const quickM = require('./quick'), printM = require('./print'), routeM = require('./route'), adminM = require('./admin'), searchM = require('./search'), VERSES = require('./verses'), prefsM = require('./prefs');
/* @bag @customer @port */
function v1BagCust(c) {
  const x = quickM.v1QuickCust(c); if (!x) return null;
  x.business = c.business || ''; x.isBusiness = !!c.isBusiness; x.isAccount = !!c.isAccount; x.address = c.address || ''; x.prefs = Object.assign({}, c.prefs || {});
  if (c.bagNo) x.bagNo = String(c.bagNo);
  return x;
}
/* @bag @order @port */
function v1BagOrder(o, money) {
  const x = routeM.v1Order(o, money); x.kind = o.kind || '';
  if (o.kind === 'express' || (o.pieces === 0 && !o.parentId && !o.bagOf)) x.uncounted = true;
  return x;
}
/* @bag @fact @port */
function kitFor(v, ctx) {
  const c0 = ctx || {}, book = (v && v.pricebook) || {}, home = Number(c0.store || 1), W = c0.window || {};
  const settings = { stores: Object.keys(book.stores || {}).map(function (k) { return adminM.v1Store(book.stores[k]); }), promiseDays: book.promiseDays == null ? 7 : book.promiseDays, textWords: book.textWords || null   };
  if (book.print) settings.print = book.print; if (book.bibleVerse != null) settings.bibleVerse = book.bibleVerse;
  const qk = quickM.kitFor(book, v.customers, { store: home }), pk = printM.kitFor(book, v.customers, null, { cards: v.cards });
  const cs = (v.customers || []).map(v1BagCust).filter(Boolean), DB = { customers: cs, orders: (v.orders || []).map(function (o) { return v1BagOrder(o, v.money); }) };
  const n0 = DB.orders.length, bag0 = Object.create(null); let sent = n0; cs.forEach(function (c) { bag0[c.id] = c.bagNo || ''; });
  const out = { facts: [], texts: [], printed: [], log: [] }; let sk = null;
  const saveDB = function () {
    const facts = [];
    DB.orders.slice(sent).forEach(function (o) {
      const pl = { orderId: o.id, number: String(o.number), custId: o.customerId, store: String(o.storeId), pieces: 0, kind: String(o.kind || 'express').slice(0, 20) }; if (o.promise) pl.promise = o.promise; if (o.rush) pl.rush = true;
      facts.push({ type: 'order.received', key: o.id, payload: pl });
      if (String(o.comments || '').trim()) facts.push({ type: 'order.noted', key: o.id, payload: { orderId: o.id, note: String(o.comments).slice(0, 2000) } });
      if (o.rungStore != null && Number(o.rungStore) !== Number(o.storeId)) facts.push({ type: 'order.set', key: o.id, payload: { orderId: o.id, set: { rungStore: Number(o.rungStore) } } });
    });
    sent = DB.orders.length;
    cs.forEach(function (c) { const b = c.bagNo ? String(c.bagNo) : ''; if (b === bag0[c.id]) return; bag0[c.id] = b; facts.push({ type: 'customer.edited', key: c.id, payload: { custId: c.id, set: { bagNo: b.slice(0, 12) } } }); });
    if (!facts.length) return; pending = pending.concat(facts);
  };
  let pending = [];
  const flush = function () { if (!pending.length) return; const facts = pending; pending = []; out.facts = out.facts.concat(facts); if (c0.onSave) c0.onSave(facts); };
  const logLine = function (a, b) { const line = { type: String(a).slice(0, 60), detail: String(b).slice(0, 300) };
    if (a === 'Happy Bag') for (let i = pending.length - 1; i >= 0; i--) if (pending[i].type === 'order.received') { pending[i].payload.log = line; break; }
    flush(); };
  const k = kit({ DB: DB, state: { params: {}, store: home }, S: function () { return settings; }, window: W, verses: VERSES, custPaper: prefsM.paperLookup(v.customers, v.cards),
    document: { getElementById: function (id) { if (id === 'qcm' && typeof c0.comment === 'string') return { value: c0.comment }; if (id === 'qrush' && c0.rush != null) return { checked: !!c0.rush }; if (id === 'qpd' && typeof c0.promise === 'string') return { value: c0.promise }; return null; }, removeEventListener: function () {} },
    isoLocal: qk.isoLocal, todayISO: qk.todayISO, rushReady: qk.rushReady, promiseClosedName: qk.promiseClosedName, promiseOpenISO: qk.promiseOpenISO, liveOrderUp: qk.liveOrderUp,
    toast: c0.toast, modal: c0.modal, closeModal: c0.closeModal, go: c0.go, startQuick: c0.startQuick, customerCard: c0.customerCard, newDetailOrder: c0.newDetailOrder,
    pickupOffer: c0.pickupOffer,
    genOrderNumber: function (sid) { return c0.number(sid); }, uid: function () { return c0.uid(); }, homeStore: function () { return home; },
    routePromise: qk.routePromise, promiseDefault: qk.promiseDefault, receiptText: pk.receiptText, saveDB: saveDB, logEvent: function (a, b) { out.log.push(a + ' — ' + b); logLine(a, b); },
    findByScan: function (q) { if (!sk) sk = searchM.kitFor(v, { store: home, window: W }); return sk.findByScan(q); },
    printText: function (text, doc, sid) { out.printed.push({ text: String(text), store: sid }); if (c0.printText) c0.printText(String(text), sid); },
    printRaw: function (text, W2, px, copies, bold, title, sid) { out.printed.push({ text: String(text), store: sid, tag: true }); if (c0.printRaw) c0.printRaw(String(text), sid); },
    custNotify: function (c, kind, body, opts) { const cid = (opts && opts.custId) || (c && c.id) || ''; out.texts.push({ kind: kind, body: body, custId: cid });
      return c0.notify ? c0.notify(kind, body, cid, DB.orders.slice(n0).map(function (o) { return o.id; })) : { sent: false, reason: 'the texting gate decides (core/texts.js)' }; } });
  Object.keys(k).forEach(function (n) { const f = k[n]; if (typeof f === 'function') k[n] = function () { try { return f.apply(null, arguments); } finally { flush(); } }; });
  k.bagScan = function (code, mode) { if (!k.matchBagCode(code)) return false; const was = W.__custPickMode; W.__custPickMode = mode === 'detail' ? 'detail' : ''; try { k.quickNavBag(code); } finally { W.__custPickMode = was; } return true; };
  k.detailScan = function (code) { const was = W.__custPickMode; W.__custPickMode = 'detail'; try { return !!k.quickNavScan(String(code || '')); } finally { W.__custPickMode = was; } };
  k.lookScan = function (code) { if (!k.matchBagCode(code)) return false; k.searchScanBag(code); return true; };
  k.out = out; k.DB = DB;
  return k;
}
module.exports = { kit: kit, kitFor: kitFor, v1BagCust: v1BagCust, v1BagOrder: v1BagOrder };
