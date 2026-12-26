'use strict';
const VERSES = require('./verses');
const splitM = require('./split');
/* @print @receipt @port */
function kit(env) {
  var S = env.S, DB = env.DB, cust = env.cust, BIBLE_VERSES = VERSES.BIBLE_VERSES, BIBLE_VERSES_ES = VERSES.BIBLE_VERSES_ES, typedOf = env.typedOf || function () { return null; }, custPaper = env.custPaper || function () { return null; };    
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
/* @render @print — a stand-in barcode drawn in block characters, where the real barcode prints */
function fauxBar(n){ var p=['█','▏','█▏','▎','█▎','▏█','█ ']; var s=''; while(s.length<n) s+=p[s.length%p.length]; return s.slice(0,n); }
/* @print @scan — the barcode a printed ticket carries, read back from its text */
function bcFromText(text){ if(!text) return '';
  if(/^[ \t]*PICKUP RECEIPT[ \t]*$/m.test(text)) return '';
  var lines=text.split(/\r?\n/),m,i;
  for(i=0;i<lines.length;i++){ m=lines[i].trim().match(/^\*([0-9A-Za-z][0-9A-Za-z\-\. ]*)\*$/); if(m) return m[1].trim(); }
  m=text.match(/Order:\s*([0-9A-Za-z][0-9A-Za-z\-]*)/); if(m) return m[1];
  m=text.match(/BAG\s+([0-9A-Za-z][0-9A-Za-z\-]*)/); if(m) return m[1];
  m=text.match(/\b(\d{1,2}-\d{2}-\d{2}-\d{2}-\d{3,4}(?:-\d+)?)\b/); if(m) return m[1];
  return ''; }
var ALT_QR_NOTE='ROUTE: SCAN QR = OUT TO ALTER.';
/* @print @scan — which QR a printed ticket carries */
function printQrPayload(text,rack){ var bc=bcFromText(text); if(!bc) return ''; if(/^stop\b/i.test(rack||'')) return bc; if(String(text||'').indexOf(ALT_QR_NOTE)>=0) return 'ALT-'+bc; return ''; }
/* @print — centre text in a fixed-width receipt column, truncating rather than wrapping */
function centerLine(s,w){ s=String(s==null?'':s); if(s.length>=w) return s.slice(0,w); return rep(' ',Math.floor((w-s.length)/2))+s; }
/* @print — pad right to a fixed column width, truncating anything longer—the left-hand side of every receipt row */
function padR(s,w){ s=String(s==null?'':s); return s.length>=w?s.slice(0,w):s+rep(' ',w-s.length); }
/* @print — pad left, for the money column, where the digits have to line up under each other */
function padL(s,w){ s=String(s==null?'':s); return s.length>=w?s.slice(0,w):rep(' ',w-s.length)+s; }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @price — look a price-book item up by id */
function priceItem(id){ return DB.prices.find(p=>p.id==id); }
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @input @render — an ISO date to the US order a person reads */
function fmtDate(d){ if(!d) return ''; var s=String(d).slice(0,10).split('-'); return s.length===3?(s[1].replace(/^0+(?=\d)/,'')+'-'+s[2].replace(/^0+(?=\d)/,'')+'-'+s[0].slice(-2)):String(d); }
/* @route @customer — is this a route customer */
function custIsRoute(c){ return !!(c && c.route && String(c.route).trim()); }
/* @route @order — does THIS ORDER leave on the van? The order's own o.fulfill */
function orderIsRoute(o){ if(!o) return false; if(o.fulfill==='counter') return false; if(o.fulfill==='route') return true; return custIsRoute(cust(o.customerId)||{}); }
/* @store @print — the store name on a ticket */
function storeLabelFor(o,c){ c=c||cust(o.customerId)||{}; if(orderIsRoute(o)) return SHOP.ROUTE.label; var st=storeById(o.storeId)||{}; var n=String(st.name||'').split('–').pop().trim(); if(STORES.isRoute(o.storeId,n)) return SHOP.ROUTE.label; return n||SHOP.NAME; }
/* @store */
function storeFamily(sid){ var s=storeById(Number(sid)); if(s && STORES.isRoute(s.id,s.name)) return (s.parentStore!=null?Number(s.parentStore):STORES.routeCounter); return Number(sid); }
/* @store @print */
function printStore(sid){ var s=storeById(Number(sid)); return (s && s.parentStore!=null) ? Number(s.parentStore) : storeFamily(sid); }
/* @assemble — the bay number an order should still DISPLAY */
function asmBayNo(o){ return (o && (o.asmBay || o.asmBayWas)) || ''; }
/* @bag @assemble @print — does this order's Happy-Bag-back instruction PRINT on the invoice */
function happyBagBackByPrint(o){ return !!(o && STORES.bagBack(o.storeId) && !orderIsRoute(o)); }
/* @price — a piece’s price INCLUDING its own upcharges */
function lineTotal(line){
  let t=Number(line.price)||0;
  (line.upcharges||[]).forEach(u=>{ t+=Number(u.amt)||0; });
  return t;
}
/* @money @order — what the pieces come to, before tax and before anything charged to the order as a whole */
function orderSubtotal(o){
  let t=0; (o.lines||[]).forEach(l=>t+=lineTotal(l));
  return t;
}
/* @money @order — charges on the ORDER rather than on a piece */
function orderUpchargeTotal(o,sub){
  let t=0; (o.orderUpcharges||[]).forEach(u=>{
    if(u.basis==='percent') t+=sub*(Number(u.amt)/100); else t+=Number(u.amt)||0;
  });
  return t;
}
/* @order @tax — the part of an order that is taxed */
function orderTaxable(o){ return orderSubtotal(o); }
/* @order @tax — the order-level charges that are taxed */
function orderUpchargeTaxable(o,sub){ let t=0; (o.orderUpcharges||[]).forEach(u=>{ if(u.basis==='percent') t+=sub*(Number(u.amt)/100); else t+=Number(u.amt)||0; }); return t; }
/* @money @order @price — what an order is worth */
function computeTotals(o){
  const rate=orderTaxRate(o);
  if(o&&o.comp){ return {sub:0,tax:0,total:0,rate:rate}; }
  const sub=orderSubtotal(o);
  const up=orderUpchargeTotal(o,sub);
  const taxable=orderTaxable(o)+orderUpchargeTaxable(o,sub);
  const tax=taxable*rate;
  return {sub:sub+up, tax, total:sub+up+tax, rate:rate};
}
/* @order @tax */
function orderTaxRate(o){ if(o&&typeof o.taxRate==='number') return o.taxRate; const st=o?storeById(o.storeId):null; return st?(st.tax||0):0; }
/* @money @print @order */
function paperTotals(o){ const t=computeTotals(o); if(!(o&&o.cents)||o.comp) return t; return {sub:o.cents.sub/100, tax:o.cents.tax/100, total:o.cents.total/100, rate:t.rate, adj:o.cents.adj}; }
/* @print @receipt — the verse on a ticket */
function bibleVerse(seed,lang){ var a=(lang==='es'&&typeof BIBLE_VERSES_ES!=='undefined'&&BIBLE_VERSES_ES.length)?BIBLE_VERSES_ES:BIBLE_VERSES; if(!a||!a.length) return null; var idx; if(seed){ seed=String(seed); var h=0; for(var i=0;i<seed.length;i++){ h=(h*31+seed.charCodeAt(i))>>>0; } idx=h%a.length; } else { idx=Math.floor(Math.random()*a.length); } return a[idx]; }
/* @print — centre-wrap a run of text into a fixed-width ticket */
function wrapCenter(s,W){ var words=String(s).split(/\s+/); var line='',out=''; for(var i=0;i<words.length;i++){ var w=words[i]; if(line && (line+' '+w).length>W){ out+=centerLine(line,W)+'\n'; line=w; } else { line=line?line+' '+w:w; } } if(line) out+=centerLine(line,W)+'\n'; return out; }
/* @print — left-wrap a note for the thermal printer */
function wrapL(s,W){ s=String(s||'').replace(/\s+/g,' ').trim(); if(!s) return ''; var out='',ln=''; s.split(' ').forEach(function(w){ if(ln && (ln.length+1+w.length)>W){ out+=ln+'\n'; ln=w; } else { ln=ln?ln+' '+w:w; } }); if(ln) out+=ln+'\n'; return out; }
/* @print — a describe-&-price piece's typed words as paper rows */
function typedRows(s,first,rest){ var w=String(s||'').replace(/\s+/g,' ').trim().split(' ').filter(Boolean), out=[], ln='', lim=Math.max(1,first); if(!w.length) w=['(piece)'];
  for(var i=0;i<w.length;i++){ var x=w[i]; while(x){ if(!ln && x.length>lim){ out.push(x.slice(0,lim)); x=x.slice(lim); lim=Math.max(1,rest); continue; } if(ln && ln.length+1+x.length>lim){ out.push(ln); ln=''; lim=Math.max(1,rest); continue; } ln=ln?ln+' '+x:x; x=''; } }
  if(ln) out.push(ln); return out; }
/* @print @assemble — when an order was assembled, as the ticket prints it */
function fmtAsmTime(ts){ if(!ts) return ''; var d=new Date(ts); var h=d.getHours(),ap=h<12?'AM':'PM',h12=(h%12)||12,mm=('0'+d.getMinutes()).slice(-2); return (d.getMonth()+1)+'.'+d.getDate()+'.'+String(d.getFullYear()).slice(-2)+' @ '+h12+':'+mm+ap; }
/* @print @receipt — the printed ticket, built as fixed-width text */
function receiptText(o,c,split,quick){
  const st=storeById(o.storeId); const t=paperTotals(o);
  let lines=o.lines; let head=o.number;
  if(split){ lines=split.lineIdx.map(i=>o.lines[i]); head=split.number; }
  const _priced=(t.total>0.005); const _drop=(quick && !_priced);
  const cfg=PC(split?'bag':'receipt'); const W=Math.max(20,cfg.width||30); const showP=_drop?false:(cfg.showPrices!==false);
  var _bi=(showP&&split)?bagInvoice(o,split):null, _adjAmt=function(u,_ui){ return t.adj?t.adj[_ui]/100:(u.basis==='percent'?orderSubtotal(o)*u.amt/100:u.amt); };
  const MW=showP?moneyCol(lines.map(l=>money(lineTotal(l))).concat(_bi?_bi.ups.map(u=>money(u.share)).concat([money(_bi.sub),money(_bi.tax),money(_bi.total)]):(o.orderUpcharges||[]).map((u,_ui)=>money(_adjAmt(u,_ui))).concat([money(t.sub),money(t.tax),money(t.total)]))):7; const NW=W-MW;
  let r=centerLine(cfg.header||SHOP.NAME.toUpperCase(),W)+'\n';
  if(cfg.tagline) r+=centerLine(cfg.tagline,W)+'\n';
  if(cfg.showStore!==false){ r+=centerLine(storeLabelFor(o,c),W)+'\n'; if(!custIsRoute(c) && st.zip) r+=centerLine(st.zip,W)+'\n'; }
  r+=rep('=',W)+'\n';
  if(quick && o.alterations) r+=centerLine('** ALTERATIONS **',W)+'\n'+centerLine(ALT_QR_NOTE,W)+'\n';
  if(cfg.showBarcode!==false) r+=centerLine(fauxBar(Math.min(W-2,24)),W)+'\n';
  r+='Order: '+head+'\n';
  if(!split && o.bagOf){ var _bn=(String(o.number).indexOf(o.bagOf+'-')===0)?String(o.number).slice(o.bagOf.length+1):''; r+='part of drop-off '+o.bagOf+(_bn?'  · bag '+_bn:'')+'\n'; }
  var _nmU=String(((c.first||'')+' '+(c.last||'')).trim()).toUpperCase();
  if(_nmU) r+='*BIG*'+_nmU.slice(0,W)+'\n'; if(c.business&&c.isBusiness){ if(_nmU) r+=centerLine(String(c.business).slice(0,W),W)+'\n'; else r+='*BIG*'+String(c.business).toUpperCase().slice(0,W)+'\n'; }
  if(c.phone) r+=centerLine(fmtPhone(c.phone),W)+'\n';
  if(cfg.showPromise!==false) r+='Promise: '+fmtDate(o.promise)+'\n';
  if(o.alterations) r+=centerLine('✂ ALTERATIONS',W)+'\n';
  if(split) r+='BAG '+split.number+'  ('+lines.length+' pcs)\n';
  var _cp=custPaper((c&&c.id)||o.customerId);
  if(_cp && _cp.rows.length){ r+=rep('-',W)+'\n'+centerLine('** CUSTOMER **',W)+'\n'; _cp.rows.forEach(function(_rw){ typedRows(_rw.label+': '+_rw.text,W,W-2).forEach(function(_tl,_ti){ r+=(_ti?'  ':'')+_tl+'\n'; }); }); }
  {

    var _oc=splitM.splitNoteOff(o.comments||'').trim();
    if(/^(happy bag|express bag)/i.test(_oc)){ var _di=_oc.indexOf(' · '); _oc=(_di>=0)?_oc.slice(_di+3).trim():''; }
    if(_oc){ r+=rep('-',W)+'\n'+centerLine('** ORDER NOTE **',W)+'\n'+wrapL(_oc,W); }
  }
  var _rems=[], _remSeen={}, _remKey=function(s){ return String(s).replace(/\s+/g,' ').trim().toLowerCase(); }; if(_cp) _cp.reminders.forEach(function(_rt){ _remSeen[_remKey(_rt)]=1; _rems.push('CUSTOMER: '+_rt); }); else if((c.reminder||'').trim()) _rems.push('CUSTOMER: '+c.reminder.trim()); (o.asmReminders||[]).forEach(function(rm){ if(!rm.done && (rm.text||'').trim()){ if(_cp){ var _rk=_remKey(rm.text); if(_remSeen[_rk]) return; _remSeen[_rk]=1; if(_cp.said && _cp.said(rm.text)) return; } _rems.push(rm.text.trim()); } });    
  if(_rems.length){ r+=rep('*',W)+'\n'+centerLine('** REMINDERS **',W)+'\n'; _rems.forEach(function(rt){ wrapL(rt,W-2).split('\n').filter(Boolean).forEach(function(ln,i){ r+=(i===0?'! ':'  ')+ln+'\n'; }); r+='   initial: ______\n'; }); r+=rep('*',W)+'\n'; }
  r+=rep('-',W)+'\n';
  var _wfR=function(l){ var rt=S().washFoldRate||0, lb=Number(l.wfLbs)||0, pr=Number(l.price)||0; if(lb>0 && Math.abs(Math.round(lb*rt*100)/100-pr)>0.005) rt=Math.round(pr/lb*100)/100; return rt; };
  var _wfL=lines.filter(function(l){ return l && l.wf; }), _wfQ=(function(){ var lb=0,ld=0; _wfL.forEach(function(l){ if(l.wfLoad) ld++; else lb+=Number(l.wfLbs)||0; }); lb=Math.round(lb*10)/10; var b=[]; if(lb>0) b.push(lb+' lb'); if(ld) b.push(ld+' load'+(ld===1?'':'s')); return b.join(' + ')||'to weigh'; })();
  if(_drop){ if(o.kind==='washfold'){ r+='Wash & Fold (weighed at detail)\n'; } else { var _pc=o.quickCount||o.pieceCount||lines.length; r+=(o.pressType?o.pressType+' · ':'')+_pc+' piece'+(_pc===1?'':'s')+'\n'; } }
  else { lines.forEach(l=>{ const pi=l.priceId?priceItem(l.priceId):null; const nm=(pi?pi.name:(l.happyBag?'Happy Bag (no charge)':(((l.desc||'').trim())||'(piece)'))); const _ty=typedOf(l); if(_ty!=null){ var _tr=typedRows(_ty,showP?NW-1:W,W-2); r+=(showP?padR(_tr[0],NW)+padL(money(lineTotal(l)),MW):_tr[0])+'\n'; _tr.slice(1).forEach(function(_tl){ r+='  '+_tl+'\n'; }); } else r+= showP ? (padR(nm,NW)+padL(money(lineTotal(l)),MW)+'\n') : (nm.slice(0,W)+'\n');    
    if(l.redo){ wrapL('REDO - NO CHARGE'+(String(l.redoWhy||'').trim()?': '+String(l.redoWhy).trim():''),W-2).split('\n').filter(Boolean).forEach(function(_ln){ r+='  '+_ln+'\n'; }); }
    if(l.wf){ var _wt=l.wfLoad?'one load':((Number(l.wfLbs)||0)>0?(Math.round(l.wfLbs*10)/10)+' lb @ '+money(_wfR(l))+'/lb':''); if(_wt) r+='  '+_wt+'\n'; if((l.wfNote||'').trim()) wrapL(String(l.wfNote).trim(),W-2).split('\n').filter(Boolean).forEach(function(_ln){ r+='  '+_ln+'\n'; }); }
    var _cp=[l.color||'',l.pattern||''].filter(Boolean).join(' '); var _dl=[_cp,(l.hsl?'HSL '+l.hsl:'')].filter(Boolean).join(' · '); if(_dl){ wrapL(_dl,W-2).split('\n').filter(Boolean).forEach(function(_ln){ r+='  '+_ln+'\n'; }); }
    if(showP){ var _ups=(l.upcharges||[]).filter(function(u){ var d=DB.upcharges.find(function(x){return x.id===u.id;}); return !(d&&d.auto); }).map(function(u){ return (u.name||'')+(u.qty>1?' x'+u.qty:''); }).filter(Boolean).join(', '); if(_ups){ wrapL(_ups,W-4).split('\n').filter(Boolean).forEach(function(line,idx){ r+=(idx===0?'  + ':'    ')+line+'\n'; }); } }
    (l.stains||[]).forEach(function(s){ var tx=(s.note||'spot/damage')+(s.notRemoved?' - DID NOT COME OUT':''); var pre=s.notRemoved?'!! ':'> '; var pad='  '+rep(' ',pre.length); wrapL(tx,W-2-pre.length).split('\n').filter(Boolean).forEach(function(line,idx){ r+=(idx===0?'  '+pre:pad)+line+'\n'; }); });
  }); }
  if(happyBagBackByPrint(o) && lines.some(function(l){ return l && l.happyBag; })){ r+=rep('*',W)+'\n'+centerLine('** ADD THE HAPPY BAG **',W)+'\n'+wrapL("Put the customer's Happy Bag back IN with these clothes so it goes home with them.",W)+'   initial: ______\n'+rep('*',W)+'\n'; }
  if(showP){
    if(split){
      _bi.ups.forEach(function(u){ r+=padR((u.name||'')+' (bag share)',NW)+padL(money(u.share),MW)+'\n'; var _rz=(u.reason||'').trim(); if(_rz && _rz.toLowerCase()!==(u.name||'').toLowerCase().trim()){ wrapL(_rz,W-4).split('\n').filter(Boolean).forEach(function(_zl,_zi){ r+=(_zi===0?'  · ':'    ')+_zl+'\n'; }); } });
      r+=rep('-',W)+'\n'; r+=padR('Bag pieces',NW)+padL(String(_bi.pcs),MW)+'\n'; r+=padR('Subtotal',NW)+padL(money(_bi.sub),MW)+'\n'; r+=padR('Tax '+(_bi.rate*100).toFixed(2)+'%',NW)+padL(money(_bi.tax),MW)+'\n'; r+=padR('BAG TOTAL',NW)+padL(money(_bi.total),MW)+'\n';
    } else {
      (o.orderUpcharges||[]).forEach((u,_ui)=>{ r+=padR(u.name,NW)+padL(money(_adjAmt(u,_ui)),MW)+'\n';     var _rz=(u.reason||'').trim(); if(_rz && _rz.toLowerCase()!==(u.name||'').toLowerCase().trim()){ wrapL(_rz,W-4).split('\n').filter(Boolean).forEach(function(_zl,_zi){ r+=(_zi===0?'  · ':'    ')+_zl+'\n'; }); } });
      r+=rep('-',W)+'\n'; if(!_wfL.length) r+=padR('Total pieces',NW)+padL(String(o.pieceCount||lines.length),MW)+'\n'; else { var _gp=(o.pieceCount||lines.length)-_wfL.length; if(_gp>0) r+=padR('Total pieces',NW)+padL(String(_gp),MW)+'\n'; r+=padR('W&F',W-_wfQ.length)+_wfQ+'\n'; }     r+=padR('Subtotal',NW)+padL(money(t.sub),MW)+'\n'; r+=padR('Tax '+(t.rate*100).toFixed(2)+'%',NW)+padL(money(t.tax),MW)+'\n'; r+=padR('TOTAL',NW)+padL(money(t.total),MW)+'\n';
    }
  }
  r+=rep('=',W)+'\n';
  if(o.payCard){ r+=centerLine('PAID · '+(o.payCard.brand||'Card')+' ····'+o.payCard.last4,W)+'\n'; if(o.payCard.auth) r+=centerLine('Auth '+o.payCard.auth,W)+'\n'; }
  if(_drop&&TEXTS_ON){ r+=wrapCenter('We will text your total to '+(c.phone?fmtPhone(c.phone):'you')+' when your order is ready.',W); }
  if(cfg.footer){ r+=centerLine(cfg.footer,W)+'\n'; }
  if(!quick && o.asmAt){ r+=centerLine('Assembled '+fmtAsmTime(o.asmAt),W)+'\n'; if(asmBayNo(o)) r+=centerLine('Bay '+asmBayNo(o),W)+'\n'; }
  if(!quick && S().bibleVerse!==false){ var bv=bibleVerse(head); if(bv){ r+=rep('-',W)+'\n'+wrapCenter('"'+bv.t+'"',W)+centerLine('- '+bv.r,W)+'\n'; } }
  if(_cp){ var _rl=function(x){ return x.length===W && (x===rep('-',W)||x===rep('*',W)||x===rep('=',W)); }, _out=[]; r.split('\n').forEach(function(_ln){ if(_out.length && _ln!==rep('=',W) && _rl(_ln) && _rl(_out[_out.length-1])) return; _out.push(_ln); }); r=_out.join('\n'); }
  return r;
}
/* @store — the phone number a customer should see for a store */
function storePhone(id){ return STORES.phoneIn(S().stores,id); }    
/* @receipt @pickup @print — the pickup receipt as fixed-width text */
function pickupReceiptText(c, orders, method, txn, paid, sc, creditUsed, change, cashGot, arPaid, cashRnd){    
  var cfg=PC('receipt'); var W=Math.max(24,cfg.width||32); var st=storeById((orders[0]||{}).storeId)||{};
  var pad=function(l,r){ l=String(l); r=String(r); var sp=W-l.length-r.length; return l+rep(' ',Math.max(1,sp))+r; };
  var r=centerLine(cfg.header||SHOP.NAME.toUpperCase(),W)+'\n';
  r+=centerLine(storeLabelFor(orders[0]||{},c),W)+'\n';
  r+=centerLine(storePhone((orders[0]||{}).storeId),W)+'\n'+rep('=',W)+'\n';
  r+=centerLine('PICKUP RECEIPT',W)+'\n'+centerLine(new Date().toLocaleString([], {month:'numeric',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}),W)+'\n'+rep('-',W)+'\n';
  var nm=String(((c.first||'')+' '+(c.last||'')).trim()).toUpperCase(); if(nm) r+=centerLine(nm.slice(0,W),W)+'\n'; if(c.business&&c.isBusiness) r+=centerLine((nm?String(c.business):String(c.business).toUpperCase()).slice(0,W),W)+'\n';
  if(c.phone) r+=centerLine(fmtPhone(c.phone),W)+'\n';
  r+=rep('-',W)+'\n'+pad('Order','Pcs   Amount')+'\n';
  var sub=0,tax=0,pcs=0;
  var _wfR=function(l){ var rt=S().washFoldRate||0, lb=Number(l.wfLbs)||0, pr=Number(l.price)||0; if(lb>0 && Math.abs(Math.round(lb*rt*100)/100-pr)>0.005) rt=Math.round(pr/lb*100)/100; return rt; }, _wlb=0, _wld=0, _wany=false;
  orders.forEach(function(o){ var t=paperTotals(o);   var p=(o.pieceCount!=null?o.pieceCount:(o.lines||[]).length);
    var _wf=(o.lines||[]).filter(function(l){ return l && l.wf; }), _isWF=_wf.length>0 || o.kind==='washfold'; if(_isWF){ _wany=true; p=(o.lines||[]).length?p-_wf.length:0; }
    sub+=t.sub; tax+=t.tax; pcs+=p;
    r+=pad(String(o.number), (_isWF&&!p?'W&F':String(p))+'   '+money(t.total))+'\n'; if(o.prepaid && o.status!=='PickedUp') r+=(o.payLater?'  PAID - to be picked up\n':'  PREPAID - ready later\n');
    _wf.forEach(function(l){ if(l.wfLoad){ _wld++; r+='  W&F one load\n'; } else if((Number(l.wfLbs)||0)>0){ var lb=Math.round(l.wfLbs*10)/10; _wlb+=lb; r+='  W&F '+lb+' lb @ '+money(_wfR(l))+'/lb\n'; } }); });
  r+=rep('-',W)+'\n';
  var _wq=(function(){ var lb=Math.round(_wlb*10)/10, b=[]; if(lb>0) b.push(lb+' lb'); if(_wld) b.push(_wld+' load'+(_wld===1?'':'s')); return b.join(' + ')||'to weigh'; })();
  r+=(pcs>0||!_wany?pad('Pieces', String(pcs))+'\n':'')+(_wany?pad('W&F', _wq)+'\n':'')+pad('Subtotal', money(Math.round(sub*100)/100))+'\n'+pad('Tax', money(Math.round(tax*100)/100))+'\n';
  if(sc>0) r+=pad('Card fee', money(sc))+'\n';
  if(creditUsed>0) r+=pad('Store credit', '-'+money(creditUsed))+'\n';
  (arPaid||[]).forEach(function(x){ r+=pad(String(x[0]).slice(0,W-11), money(x[1]))+'\n'; });
  if(cashRnd) r+=pad('Cash rounding', (cashRnd<0?'-':'+')+money(Math.abs(cashRnd)))+'\n';
  r+=pad('TOTAL PAID', money(paid))+'\n'+rep('-',W)+'\n';
  var how=method+(txn?(/check/i.test(method)?'  check #'+txn:'  txn '+txn):'');
  r+=pad('Paid by', how.slice(0,W-9))+'\n';
  if(change!=null){ r+=pad('Cash given', money(cashGot||0))+'\n'+pad('Change', money(change))+'\n'; }
  r+=rep('=',W)+'\n'+centerLine(cfg.footer||'Thank you!',W)+'\n';
  return r; }
/* @print @receipt — the wash & fold bag ticket as fixed-width text */
function wfTicketText(o){
  var c=cust(o.customerId)||{}; var st=storeById(o.storeId)||{name:'',zip:''}; var cfg=PC('bag'); var W=Math.max(20,cfg.width||32);
  var wfs=(o.lines||[]).filter(function(x){return x.wf;}); var lbs=0,price=0,note='',_lds=0; wfs.forEach(function(l){ if(l.wfLoad) _lds++; else lbs+=Number(l.wfLbs)||0; price+=Number(l.price)||0; if(l.wfNote&&!note) note=l.wfNote; });
  var rate=S().washFoldRate||0; lbs=Math.round(lbs*10)/10; price=Math.round(price*100)/100;
  var r=centerLine('WASH & FOLD',W)+'\n'+centerLine('SHOP TICKET',W)+'\n';
  if(cfg.showStore!==false) r+=centerLine((String(st.name).split('–')[1]||st.name||'').trim(),W)+'\n';
  r+=rep('=',W)+'\n';
  r+='Order: '+o.number+'\n'+((c.first||'')+' '+(c.last||'')).trim()+'  '+fmtPhone(c.phone)+'\n';
  if(c.route&&String(c.route).trim()) r+='DELIVERY: '+String(c.route).trim()+'\n';
  r+='Promise: '+fmtDate(o.promise)+'\n'+rep('-',W)+'\n';
  if(lbs>0||!_lds) r+='Weight:  '+lbs+' lb  @ '+money(rate)+'/lb\n'; if(_lds) r+='Load:    '+(_lds===1?'one load':_lds+' loads')+' (flat)\n';
  r+='Price:   '+money(price)+'\n';
  if(note) r+=rep('-',W)+'\n'+wrapCenter(note,W);
  r+=rep('-',W)+'\n'+centerLine('^ scan to rack / pick up ^',W)+'\n';
  return r;
}
  return { receiptText: receiptText, pickupReceiptText: pickupReceiptText, computeTotals: computeTotals, bcFromText: bcFromText, printQrPayload: printQrPayload, storeFamily: printStore  , PC: PC, money: money, ALT_QR_NOTE: ALT_QR_NOTE, orderIsRoute: orderIsRoute, wfTicketText: wfTicketText };
}
const SHOP = require('./shop');
const STORES = require('./stores');
const COMP = 'No charge (comp)';
const prefsM = require('./prefs');
/* @print @money */
function moneyCol(amts) { let w = 7; (amts || []).forEach(function (s) { const n = String(s == null ? '' : s).length; if (n > w) w = n; }); return w; }
/* @money @port */
function dollarsOf(c) { return (Number(c) || 0) / 100; }
/* @money @card @receipt */
function payCardOf(o, money) {
  if (!o || !money || !money.payments) return null; let best = null;
  const list = Array.isArray(money.payments) ? money.payments : Array.from(money.payments.values ? money.payments.values() : []);
  list.forEach(function (p) {
    if (!p || p.voided || p.method !== 'card' || !(p.cp && p.cp.last4)) return;
    if (!(p.orderId === o.id || (p.alloc && p.alloc[o.id] > 0))) return;
    if (p.prepay && !p.full) return;
    if (!best || (p.at || 0) >= (best.at || 0)) best = p; });
  if (!best) return null;
  const x = { last4: String(best.cp.last4).slice(-4) }; if (best.cp.brand) x.brand = String(best.cp.brand).slice(0, 20); if (best.cp.auth) x.auth = String(best.cp.auth).slice(0, 40);
  return x;
}
/* @order @port */
function v1Order(o, money) {
  const adj = (o.adjustments || []).filter(function (a) { return a.name !== COMP; });
  const pc = money ? payCardOf(o, money) : null;
  const out = {
    id: o.id, number: o.number, customerId: o.custId, storeId: Number(o.store), promise: o.promise || '', alterations: !!o.alterations, comments: o.note || '',
    bagOf: o.bagOf || null, pieceCount: (o.lines || []).length || o.pieces || 0, comp: (o.adjustments || []).some(function (a) { return a.name === COMP; }),
    asmAt: o.assembledAt || null, asmBay: o.bay || null, asmBayWas: o.bayWas || null, fulfill: o.fulfill || undefined,
    asmReminders: (o.reminders || []).map(function (r) { return { id: r.id, text: r.text, done: !!r.done, auto: !!r.auto }; }),
    lines: (o.lines || []).map(function (l) {
      const x = { priceId: l.priceId || null, desc: l.desc || '', price: dollarsOf(l.baseCents != null ? l.baseCents : l.cents),
        upcharges: (l.upcharges || []).map(function (u) { const y = { id: u.upId || null, name: u.name, amt: dollarsOf(u.cents) }; if (u.qty) y.qty = u.qty; return y; }),
        color: l.color || '', pattern: l.pattern || '', hsl: l.hsl || '' };
      if (l.happyBag) x.happyBag = true; if (l.stains) x.stains = l.stains;
      if (l.redo === true) { x.redo = true; if (l.redoWhy) x.redoWhy = l.redoWhy; if (l.detailAt) x.redoAt = l.detailAt; if (l.redoByName || l.detailByName) x.redoBy = l.redoByName || l.detailByName; }    
      if (l.wfLbs != null || l.wfLoad) { x.wf = true; if (l.wfLbs != null) x.wfLbs = l.wfLbs; if (l.wfLoad) x.wfLoad = true; if (l.wfNote) x.wfNote = l.wfNote; }
      return x;
    }),
    orderUpcharges: adj.map(function (a) { return { id: a.upId || null, name: a.name, basis: a.basis === 'percent' ? 'percent' : (a.basis === 'manual' ? 'manual' : 'flat'), amt: a.basis === 'percent' ? a.percent : dollarsOf(a.cents), reason: a.reason || null }; })
  };
  if (pc) out.payCard = pc;
  if (typeof o.taxRate === 'number') out.taxRate = o.taxRate;   /* @tax */
  if (!out.comp && [o.subtotal, o.taxCents, o.total].every(Number.isInteger) && adj.every(function (a) { return Number.isInteger(a.cents); })) out.cents = { sub: o.subtotal, tax: o.taxCents, total: o.total, adj: adj.map(function (a) { return a.cents; }) };
  if (o.kind) out.kind = o.kind; if (PRESS_TYPE[o.kind]) out.pressType = PRESS_TYPE[o.kind];
  return out;
}
const PRESS_TYPE = { press: 'Press', household: 'Household', washfold: 'Wash & Fold', express: 'Happy Bag' };
/* @receipt @money @print */
function paidLines(o, money) {
  if (!o || !money) return [];
  const vals = function (x) { return Array.isArray(x) ? x : (x && x.values ? Array.from(x.values()) : []); };
  const when = function (t) { const d = new Date(t || 0); return d.toLocaleDateString([], { timeZone: SHOP.TIMEZONE, month: 'numeric', day: 'numeric', year: '2-digit' }) + ' @ ' + d.toLocaleTimeString([], { timeZone: SHOP.TIMEZONE, hour: 'numeric', minute: '2-digit' }); };
  const rows = [];
  vals(money.payments).forEach(function (p) {
    if (!p || p.voided || !(p.orderId === o.id || (p.alloc && p.alloc[o.id] > 0)) || (p.prepay && !p.full)) return;
    if (p.note === 'Cash rounding' && p.method === 'cash') return;
    const m = p.method === 'cash' ? 'CASH' : p.method === 'check' ? 'CHECK' + (p.checkNo ? ' #' + p.checkNo : '') : p.method === 'card' ? ((p.cp && p.cp.brand ? String(p.cp.brand).toUpperCase() : 'CARD') + (p.cp && p.cp.last4 ? ' ····' + String(p.cp.last4).slice(-4) : '')) : String(p.method || 'PAID').toUpperCase();
    rows.push({ at: p.at || 0, text: 'PAID ' + m + ' ' + when(p.at) }); });
  vals(money.charges).forEach(function (c) { if (c && !c.voided && c.onAccount && c.orderId === o.id && !/written off/i.test(c.note || '')) rows.push({ at: c.at || 0, text: 'CHARGED TO ACCOUNT ' + when(c.at) }); });
  return rows.sort(function (a, b) { return a.at - b.at; }).map(function (r) { return r.text; });
}
/* @receipt @print — a ticket's text with this order's paid lines */
function withPaid(text, o, money) {
  const pl = paidLines(o, money); if (!pl.length || !text) return text;
  const L = String(text).split('\n'), rule = L.filter(function (x) { return /^=+$/.test(x); })[0] || '', W = rule.length || 32;
  const center = function (s) { s = s.slice(0, W); const pad = Math.max(0, Math.floor((W - s.length) / 2)); return ' '.repeat(pad) + s; };
  const fit = function (s) { if (s.length <= W) return [center(s)]; const d = s.search(/\d{1,2}[-\/]\d{1,2}[-\/]\d{2} @ /); return d > 0 ? [center(s.slice(0, d).trim()), center(s.slice(d).trim())] : [center(s)]; };
  const add = pl.reduce(function (a, s) { return a.concat(fit(s)); }, []), at = L.findIndex(function (x) { return /^\s*PAID · /.test(x); });
  if (at >= 0) { L.splice.apply(L, [at, 1].concat(add)); return L.join('\n'); }
  let t = -1; for (let i = 0; i < L.length; i++) if (/^\s*(BAG )?TOTAL\b/.test(L[i])) t = i;
  if (t < 0) return text;
  for (let j = t + 1; j < L.length; j++) if (/^=+$/.test(L[j])) { L.splice.apply(L, [j + 1, 0].concat(add)); return L.join('\n'); }
  return text;
}
/* @customer @port */
function v1Cust(c) {
  if (!c) return {};
  const ph = (c.phones || []).filter(function (p) { return p.primary; })[0] || (c.phones || [])[0];
  return { id: c.id, first: c.first || '', last: c.last || '', business: String(c.business || '').trim(), isBusiness: !!c.isBusiness, phone: ph ? ph.number : '', reminder: (c.reminders || []).join('\n'), route: c.route || '', stop: c.stop || 0 };
}
/* @print @price @port */
function kitFor(book, customers, extra, work) {
  const stores = Object.keys((book && book.stores) || {}).map(function (k) { const s = book.stores[k], x = { id: Number(s.storeId), name: s.name, tax: s.taxRate }; if (s.zip != null) x.zip = s.zip; if (s.parentStore != null) x.parentStore = Number(s.parentStore); if (s.phone) x.phone = s.phone; return x; });
  const settings = { stores: stores }; if (book && book.print) settings.print = book.print; if (book && book.bibleVerse != null) settings.bibleVerse = book.bibleVerse;
  if (book && book.washFoldCents != null) settings.washFoldRate = book.washFoldCents / 100;
  if (extra) Object.assign(settings, extra);
  const byId = Object.create(null); (customers || []).forEach(function (c) { byId[c.id] = c; });
  const ask = Object.create(null); ((book && book.items) || []).forEach(function (i) { if (i && i.askPrice) ask[i.itemId] = i; });
  return kit({ S: function () { return settings; }, DB: { prices: ((book && book.items) || []).filter(function (i) { return !i.askPrice; }).map(function (i) { return { id: i.itemId, name: i.name }; }), upcharges: ((book && book.upcharges) || []).map(function (u) { return { id: u.upId, auto: !!u.auto }; }) },
    cust: function (id) { return v1Cust(byId[id]); }, custPaper: work ? prefsM.paperLookup(customers, work.cards) : null,
    typedOf: function (l) { const it = l && l.priceId ? ask[l.priceId] : null; return it ? prefsM.typedName(l, it) || String(l.desc || '').trim() || '(piece)' : null; } });
}
/* @print @receipt */
function ticket(o, book, customers, quick, money) {
  const k = kitFor(book, customers), c = (customers || []).filter(function (x) { return x.id === o.custId; })[0];
  return withPaid(k.receiptText(v1Order(o, money), v1Cust(c), null, !!quick), o, money);
}
/* @pickup @receipt @money — the customer's proof of payment */
function pickupReceipt(orders, book, customers, how, paidCents, creditCents, changeCents, givenCents, txn, feeCents, prepaidIds, arRows, roundCents) {    
  const k = kitFor(book, customers), c = (customers || []).filter(function (x) { return x.id === (orders[0] || {}).custId; })[0];
  const os = orders.map(function (o) { const x = v1Order(o); if (prepaidIds && prepaidIds[o.id]) { x.prepaid = true; x.status = 'Ready later'; if (prepaidIds[o.id] === 'later') x.payLater = true; } return x; });
  return k.pickupReceiptText(v1Cust(c), os, how, txn || '', (paidCents || 0) / 100, (feeCents || 0) / 100, (creditCents || 0) / 100, changeCents == null ? null : changeCents / 100, givenCents == null ? null : givenCents / 100, (arRows || []).map(function (r) { return [r.label, r.cents / 100]; }), (roundCents || 0) / 100);
}
/* @print — the wash and fold shop slip */
function wfSlip(o, book, customers, isWF) {
  const k = kitFor(book, customers, { washFoldRate: ((book && book.washFoldCents) || 0) / 100 }), x = v1Order(o);
  (o.lines || []).forEach(function (l, i) { if (!isWF(l)) return; x.lines[i].wf = true; if (l.wfLbs != null) x.lines[i].wfLbs = l.wfLbs; if (l.wfNote) x.lines[i].wfNote = l.wfNote; });
  return k.wfTicketText(x);
}
/* @print @receipt @email */
function paperKit(book, customers, money, cards) {
  let k = null; const byId = Object.create(null); (customers || []).forEach(function (c) { if (c && c.id) byId[c.id] = c; });
  return function (o) { if (!o) return ''; if (!k) k = kitFor(book, customers, null, { cards: cards || null });
    return withPaid(k.receiptText(v1Order(o, money), v1Cust(byId[o.custId]), null, false), o, money); };
}
let TEXTS_ON = true;
/* @print @sms @switch */
function textsAre(on) { TEXTS_ON = on !== false; }
/* @print @sms — does a slip promise a text */
function textsOn() { return TEXTS_ON; }
module.exports = { textsAre: textsAre, textsOn: textsOn, kit: kit, kitFor: kitFor, v1Order: v1Order, v1Cust: v1Cust, ticket: ticket, paperKit: paperKit, paidLines: paidLines, withPaid: withPaid, pickupReceipt: pickupReceipt, wfSlip: wfSlip, PRESS_TYPE: PRESS_TYPE, moneyCol: moneyCol };
