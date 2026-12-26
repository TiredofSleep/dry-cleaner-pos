'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @quote @price @port */
function kit(env) {
  var DB = env.DB, state = env.state, S = env.S, window = env.window || {}, document = env.document, toast = env.toast || function () {}, askText = env.askText || function () {}, receiptModal = env.receiptModal || function () {}, backBar = env.backBar || function (t) { return '<h2>' + t + '</h2>'; };
  var startUps = env.startUps || function () { return []; };
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @order @report — today, in the shop’s timezone—the one string every date field, promise date and checklist bucket is keyed on */
function todayISO(){ const d=new Date(); return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @print @input — repeat a character to pad a receipt column */
function rep(ch,w){ w=Math.max(0,Math.floor(w)); var s=''; for(var i=0;i<w;i++) s+=ch; return s; }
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
/* @print — centre text in a fixed-width receipt column, truncating rather than wrapping */
function centerLine(s,w){ s=String(s==null?'':s); if(s.length>=w) return s.slice(0,w); return rep(' ',Math.floor((w-s.length)/2))+s; }
/* @print — pad right to a fixed column width, truncating anything longer—the left-hand side of every receipt row */
function padR(s,w){ s=String(s==null?'':s); return s.length>=w?s.slice(0,w):s+rep(' ',w-s.length); }
/* @print — pad left, for the money column, where the digits have to line up under each other */
function padL(s,w){ s=String(s==null?'':s); return s.length>=w?s.slice(0,w):rep(' ',w-s.length)+s; }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @price — is this price-book record retired—marked, never deleted */
function isRetired(r){ return !!(r && r.retired); }
/* @price — the price book minus retired items - retired stays on old orders but is never offered again */
function activePrices(){ return (DB.prices||[]).filter(function(p){ return !isRetired(p); }); }
/* @price — the upcharges still in use—retired ones stay on old orders but are not offered again */
function activeUpcharges(){ return (DB.upcharges||[]).filter(function(u){ return !isRetired(u); }); }
/* @price — look a price-book item up by id */
function priceItem(id){ return DB.prices.find(p=>p.id==id); }
/* @press @garment @price @detail — is this item pants-like */
function creasable(p){ var nm=(((p&&p.name)||'')+' '+((p&&p.cat)||'')).toLowerCase(); return /pant|short|cargo|jean|trouser|slack|overall|jumpsuit/.test(nm); }
/* @detail @render — highlight the picked category chip and re-filter the item grid to it */
function setPickSv(sv){ window.__pickSv=sv||''; var row=document.getElementById('svChips'); if(row){ Array.prototype.forEach.call(row.querySelectorAll('.chip'),function(c){ c.classList.toggle('on',(c.getAttribute('data-sv')||'')===window.__pickSv); }); } filterItems(); }
/* @detail @price — narrow the price book as she types at Detail */
function filterItems(){ var si=document.getElementById('itemSearch'); var q=(si?si.value:'').toLowerCase(); var sv=window.__pickSv||'';
  Array.prototype.forEach.call(document.querySelectorAll('#itemPick .pickitem'),function(b){ var okSv=!sv||b.getAttribute('data-sv')===sv; var okQ=!q||(b.getAttribute('data-name')||'').indexOf(q)>=0; b.style.display=(okSv&&okQ)?'':'none'; });
  Array.prototype.forEach.call(document.querySelectorAll('#itemPick .pickgroup'),function(g){ var any=Array.prototype.some.call(g.querySelectorAll('.pickitem'),function(b){return b.style.display!=='none';}); g.style.display=any?'':'none'; });
}
/* @quote @price @render — the Quote screen */
function renderQuote(){
  state.quoteLines=state.quoteLines||[];
  const st=storeById(state.store)||S().stores[0]; const rate=st.tax||0;
  let h=backBar('🧮 Quote');
  h+='<div class="row" style="margin-bottom:8px"><button class="btn" onclick="previewPriceList()">📋 Email price list to a customer</button></div>';
  const byCat={}; activePrices().filter(p=>p.rack!=='manual'&&!p.askPrice).forEach(p=>{     (byCat[p.service]=byCat[p.service]||[]).push(p); });
  window.__pickSv='';
  let svChips='<span class="chip on" data-sv="" onclick="setPickSv(\'\')">All</span>'+Object.keys(byCat).map(sv=>'<span class="chip" data-sv="'+esc(sv)+'" onclick="setPickSv('+jsArg(sv)+')">'+esc(sv)+'</span>').join('');
  let grid=''; Object.keys(byCat).forEach(sv=>{ grid+='<div class="pickgroup" data-sv="'+esc(sv)+'"><div style="font-size:11px;font-weight:700;color:#5a6b7b;margin:6px 2px 2px">'+esc(sv).toUpperCase()+'</div>'+byCat[sv].map(p=>'<button type="button" class="pickitem" data-name="'+esc(p.name.toLowerCase())+'" data-sv="'+esc(sv)+'" onclick="addQuoteLine(\''+p.id+'\')">'+esc(p.name)+' <span class="muted">'+money(p.price)+'</span></button>').join('')+'</div>'; });
  h+='<div class="panel"><div class="row between"><h2 style="margin:0">Price estimate</h2><span class="muted">'+esc((st.name.split('–')[1]||st.name).trim())+' · tax '+(rate*100).toFixed(2)+'%</span></div>';
  h+='<label>Tap items to add — same list &amp; upcharges as detailing</label>';
  h+='<input id="itemSearch" placeholder="🔎 filter items…" oninput="filterItems()" style="margin-bottom:4px">';
  h+='<div id="svChips" style="margin-bottom:4px">'+svChips+'</div>';
  h+='<div id="itemPick" style="max-height:230px;overflow:auto;border:1px solid #d8dee6;border-radius:8px;padding:4px">'+grid+'</div>';
  h+='<div class="row" style="gap:8px;margin:8px 0 2px;flex-wrap:wrap;align-items:center"><b>🧺 Wash &amp; Fold</b>'+
     '<input id="qwf" type="number" step="0.1" min="0" placeholder="lb" style="width:90px" onkeydown="if(event.key===\'Enter\')addQuoteWF()">'+
     '<span class="muted">lb × '+money(quoteWFRate())+'/lb</span>'+
     '<button class="btn" onclick="addQuoteWF()">Add by the pound</button>'+
     '<button class="btn" onclick="addQuoteWFLoad()">One load · '+money(quoteWFLoadAmt())+'</button></div>';
  h+='<div id="quoteLines">'+renderQuoteLines()+'</div>';
  h+='</div>'; return h;
}
/* @screen @quote @render — the quote’s lines, redrawn on their own so changing a quantity does not repaint the whole screen under the person typing */
function renderQuoteLines(){
  const st=storeById(state.store)||S().stores[0]; const rate=st.tax||0; let h=''; const q=quoteCents(rate);
  if(!state.quoteLines.length){ h+='<p class="muted" style="margin-top:10px">Tap items above to build the estimate.</p>'; }
  else state.quoteLines.forEach((ql,i)=>{
    if(ql.wf){ const w=quoteWFLine(ql);
      h+='<div class="list-item" style="display:block;margin-top:8px"><div class="row between"><div><b>🧺 '+esc(w.name)+'</b> <span class="muted">'+(ql.load?money(w.each)+' a load':money(quoteWFRate())+'/lb')+'</span></div><div>'+
        (ql.load?'Loads <input type="number" min="1" value="'+ql.qty+'" style="width:54px" onchange="setQuoteQty('+i+',this.value)">':'lb <input type="number" min="0.1" step="0.1" value="'+ql.lbs+'" style="width:70px" onchange="setQuoteLbs('+i+',this.value)">')+
        ' <b>'+money(q.rowCents[i]/100)+'</b> <button class="back" onclick="removeQuoteLine('+i+')">✕</button></div></div></div>';
      return; }
    const p=priceItem(ql.priceId); if(!p) return; const press=/wet/i.test(p.service)?'wet':'dry';
    h+='<div class="list-item" style="display:block;margin-top:8px">';
    h+='<div class="row between"><div><b>'+esc(p.name)+'</b> <span class="muted">'+money(p.price)+'</span></div><div>Qty <input type="number" min="1" value="'+ql.qty+'" style="width:54px" onchange="setQuoteQty('+i+',this.value)"> <b>'+money(q.rowCents[i]/100)+'</b> <button class="back" onclick="removeQuoteLine('+i+')">✕</button></div></div>';
    let chips=''; pricing.offeredForPiece({upcharges:activeUpcharges()},p).forEach(u=>{   const ap=(ql.upcharges||[]).find(x=>x.id===u.id); const on=!!ap; let lbl=u.name; if(u.basis==='flat'&&u.amount) lbl+=' '+money(u.amount); else if(u.basis==='manual') lbl+=' ✎'; else if(u.basis==='stack') lbl+=' +'+money(u.amount)+(ap?' ×'+ap.qty:''); chips+='<span class="chip '+(on?'on':'')+'" onclick="toggleQuoteUp('+i+',\''+u.id+'\')">'+lbl+'</span>'; });
    h+='<div style="margin-top:4px">'+chips+'</div></div>';
  });
  h+='<div style="text-align:right;margin-top:10px">Subtotal '+money(q.subCents/100)+'<br>Tax ('+(rate*100).toFixed(2)+'%) '+money(q.taxCents/100)+'<br><span class="big-num">Total '+money(q.totalCents/100)+'</span></div>';
  h+='<div class="row end"><button class="back" onclick="clearQuote()">Clear</button><button class="btn" onclick="printQuote()">🖨 Print quote</button></div>';
  return h;
}
/* @quote @render — redraw only the quote lines, so a quantity change does not repaint under the person typing */
function refreshQuoteLines(){ const el=document.getElementById('quoteLines'); if(el) el.innerHTML=renderQuoteLines(); }
/* @quote — adds an item to the quote, or one more of it when it is already there with no extras */
function addQuoteLine(pid){ if(!pid)return; state.quoteLines=state.quoteLines||[]; const start=quoteStartUps(priceItem(pid)); const ex=state.quoteLines.find(q=>q.priceId===pid&&quoteFresh(q,start));   if(ex){ ex.qty++; quoteCap(ex);   } else state.quoteLines.push({priceId:pid,qty:1,upcharges:start}); refreshQuoteLines(); }
/* @quote @price @garment */
function quoteStartUps(p){ return startUps(p).map(function(id){ return DB.upcharges.find(function(u){ return u.id===id; }); }).filter(Boolean).map(function(u){ return {id:u.id,name:u.name,amt:u.amount,taxable:u.taxable}; }); }
/* @quote */
function quoteFresh(q,start){ const u=q.upcharges||[]; return u.length===start.length && start.every(function(s,i){ return u[i].id===s.id && Number(u[i].amt)===Number(s.amt) && !u[i].qty; }); }
var QUOTE_MAX=500;
/* @quote @input */
function quoteCap(ql){ if(!ql||!(ql.qty>QUOTE_MAX)) return false; ql.qty=QUOTE_MAX; toast('One quote line holds at most '+QUOTE_MAX+' '+(ql.load?'loads':'pieces')+' — as many as one ticket holds'); return true; }
/* @quote — sets how many of a quote line */
function setQuoteQty(i,v){ if(!state.quoteLines[i])return; state.quoteLines[i].qty=Math.max(1,Math.round(Number(v))||1);   quoteCap(state.quoteLines[i]);   refreshQuoteLines(); }
/* @input — read a form field by id without exploding when that field is not on the screen any more */
function val(id){ const e=document.getElementById(id); return e?e.value:''; }
/* @quote @price — the shop's wash-and-fold price per pound, the same setting Detail prices a weighed bag at */
function quoteWFRate(){ return Number(S().washFoldRate)||0; }
/* @quote @price — the flat one-load price, the same setting */
function quoteWFLoadAmt(){ return Math.round(Number(S().washFoldLoad!=null?S().washFoldLoad:30)*100)/100; }
/* @quote @price — one wash-and-fold quote line, priced exactly as Detail prices it */
function quoteWFLine(ql){ if(ql.load){ const each=quoteWFLoadAmt(); return {name:'Wash & Dry — one load', print:'Wash & Dry load', each:each, total:Math.round(each*(ql.qty||1)*100)/100}; }
  const t=Math.round((Number(ql.lbs)||0)*quoteWFRate()*100)/100, nm=(Number(ql.lbs)||0)+' lb Wash & Fold'; return {name:nm, print:nm, each:t, total:t}; }
/* @quote @price @tax @money */
function quoteCents(rate){ var lines=[], rows=[];
  (state.quoteLines||[]).forEach(function(ql,i){ var n=Math.min(QUOTE_MAX,Math.max(1,Math.round(Number(ql.qty))||1)), one;
    if(ql.wf){ var w=quoteWFLine(ql); if(ql.load) one={baseCents:Math.round(w.each*100),upcharges:[]}; else { one={baseCents:Math.round(w.total*100),upcharges:[]}; n=1; } }
    else { var p=priceItem(ql.priceId); if(!p) return; one={baseCents:Math.round((Number(p.price)||0)*100),upcharges:(ql.upcharges||[]).map(function(u){ return {cents:Math.round((Number(u.amt)||0)*100)}; })}; }
    rows[i]={from:lines.length,n:n}; for(var j=0;j<n;j++) lines.push(one); });
  var pr=pricing.priceOrder({lines:lines,orderUpcharges:[]},rate);
  pr.rowCents=(state.quoteLines||[]).map(function(ql,i){ var r=rows[i], c=0; if(r) for(var j=r.from;j<r.from+r.n;j++) c+=pr.lineCents[j]; return c; });
  return pr; }
/* @quote — add wash and fold by the pound from the weight box */
function addQuoteWF(){ const lb=Math.round((Number(val('qwf'))||0)*10)/10; if(lb<=0){ toast('Enter the weight in pounds'); const e=document.getElementById('qwf'); if(e) e.focus(); return; }
  state.quoteLines=state.quoteLines||[]; state.quoteLines.push({wf:true,lbs:lb,qty:1}); const e=document.getElementById('qwf'); if(e) e.value=''; refreshQuoteLines(); }
/* @quote — add one flat wash-and-fold load */
function addQuoteWFLoad(){ state.quoteLines=state.quoteLines||[]; const ex=state.quoteLines.find(q=>q.wf&&q.load); if(ex){ ex.qty++; quoteCap(ex);   } else state.quoteLines.push({wf:true,load:true,qty:1}); refreshQuoteLines(); }
/* @quote — change a by-the-pound line's weight in place */
function setQuoteLbs(i,v){ const ql=state.quoteLines[i]; if(!ql||!ql.wf) return; const lb=Math.round((Number(v)||0)*10)/10; if(lb>0) ql.lbs=lb; refreshQuoteLines(); }
/* @quote — takes one line off the quote */
function removeQuoteLine(i){ state.quoteLines.splice(i,1); refreshQuoteLines(); }
/* @quote — empties the quote */
function clearQuote(){ state.quoteLines=[]; refreshQuoteLines(); }
/* @quote — adds or removes an upcharge on a quote line */
function toggleQuoteUp(i,uid_){ const ql=state.quoteLines[i]; if(!ql)return; ql.upcharges=ql.upcharges||[]; const u=DB.upcharges.find(x=>x.id===uid_); const ex=ql.upcharges.find(x=>x.id===uid_);
  if(!ex&&u.basis!=='manual') quoteOneOf(ql,u);
  if(u.basis==='stack'){ if(!ex){ ql.upcharges.push({id:u.id,name:u.name,qty:1,amt:u.amount,taxable:u.taxable}); } else { ex.qty=(ex.qty||1)+1; if(ex.qty>(u.maxStack||4)){ ql.upcharges.splice(ql.upcharges.indexOf(ex),1); } else { ex.amt=ex.qty*u.amount; } } }
  else if(ex){ ql.upcharges.splice(ql.upcharges.indexOf(ex),1); }
  else if(u.basis==='manual'){ quoteAskAmount(ql,u,'0',false); return; }
  else { let amt=u.amount; ql.upcharges.push({id:u.id,name:u.name,amt:amt,taxable:u.taxable}); }
  refreshQuoteLines();
}
/* @quote @price @garment */
function quoteOneOf(ql,u){ const g=pricing.exclusiveGroup(u.name); if(!g||!ql.upcharges.some(x=>pricing.exclusiveGroup(x.name)===g)) return; ql.upcharges=ql.upcharges.filter(x=>pricing.exclusiveGroup(x.name)!==g); toast(pricing.ONE_OF_NOTE); }
/* @quote @input @money */
function quoteTypedCents(v){ var s=String(v==null?'':v).replace(/[^0-9.]/g,''); if(!s) return NaN; var n=Number(s); return Number.isFinite(n)?Math.round(n*100):NaN; }
/* @quote @input @money */
function quoteAskAmount(ql,u,typed,again){ askText({title:'💰 '+u.name, message:again?pricing.TYPED_AMOUNT_WHY+' — nothing was added':'', label:'Amount $ (charges only)', value:typed, numeric:true, required:true, ok:'Add'}, function(_v){ var c=quoteTypedCents(_v); if(!(c>0&&c<=pricing.TYPED_MAX_CENTS)){ toast(pricing.TYPED_AMOUNT_WHY); quoteAskAmount(ql,u,String(_v==null?'':_v),true); return; } quoteOneOf(ql,u); ql.upcharges.push({id:u.id,name:u.name,amt:c/100,taxable:u.taxable}); refreshQuoteLines(); }); }
/* @quote @price — the quote as receipt text */
function quoteText(){ const cfg=PC('quote'); const W=Math.max(22,cfg.width||28); const st=storeById(state.store)||S().stores[0]; const rate=st.tax||0; const q=quoteCents(rate);
  const MW=printM.moneyCol(q.rowCents.map(c=>money(c/100)).concat([money(q.subCents/100),money(q.taxCents/100),money(q.totalCents/100)])), NW=W-MW;
  let t=centerLine(cfg.header||SHOP.NAME.toUpperCase()+' — QUOTE',W)+'\n'+centerLine(todayISO().replace(/^\d\d(\d\d)-0?(\d+)-0?(\d+)$/,'$2-$3-$1'),W)+'\n'+rep('=',W)+'\n';
  (state.quoteLines||[]).forEach((ql,i)=>{ if(ql.wf){ const w=quoteWFLine(ql); t+=padR((ql.load?ql.qty+'x ':'')+w.print,NW)+padL(money(q.rowCents[i]/100),MW)+'\n'; return; }
    const p=priceItem(ql.priceId); if(!p)return; t+=padR(ql.qty+'x '+p.name,NW)+padL(money(q.rowCents[i]/100),MW)+'\n'; if(ql.upcharges&&ql.upcharges.length) t+='   + '+ql.upcharges.map(u=>u.name).join(', ')+'\n'; });
  t+=rep('-',W)+'\n'+padR('Subtotal',NW)+padL(money(q.subCents/100),MW)+'\n'+padR('Tax '+(rate*100).toFixed(2)+'%',NW)+padL(money(q.taxCents/100),MW)+'\n'+padR('TOTAL',NW)+padL(money(q.totalCents/100),MW)+'\n'+rep('=',W)+'\n'+(cfg.footer?centerLine(cfg.footer,W):''); return t; }
/* @print — shows the quote as a receipt to print */
function printQuote(){ const t=quoteText(); receiptModal('Quote', t, 'quote'); }
  return { renderQuote: renderQuote, renderQuoteLines: renderQuoteLines, refreshQuoteLines: refreshQuoteLines, addQuoteLine: addQuoteLine, setQuoteQty: setQuoteQty, removeQuoteLine: removeQuoteLine, clearQuote: clearQuote, toggleQuoteUp: toggleQuoteUp, quoteText: quoteText, printQuote: printQuote, setPickSv: setPickSv, filterItems: filterItems, quoteWFRate: quoteWFRate, quoteWFLoadAmt: quoteWFLoadAmt, quoteWFLine: quoteWFLine, addQuoteWF: addQuoteWF, addQuoteWFLoad: addQuoteWFLoad, setQuoteLbs: setQuoteLbs };
}
const SHOP = require('./shop');
const adminM = require('./admin'), pricing = require('./pricing');
const prefs = require('./prefs'), printM = require('./print');
/* @quote @price @garment */
function quoteStartIds(b, p) {
  const it = (b.items || []).filter(function (i) { return !!p && i.itemId === p.id; })[0]; if (!it) return [];
  const piece = { upcharges: [] }; if (pricing.isWashFold(it)) piece.wfLbs = 0;
  return prefs.onPick(piece, it, null, b, { hslFree: b.hslFree }).line.upcharges.map(function (u) { return u.upId; });
}
/* @quote @price @port */
function kitFor(book, ctx) {
  const b = book || {}, c0 = ctx || {};
  const settings = { stores: Object.keys(b.stores || {}).map(function (id) { return adminM.v1Store(b.stores[id]); }) }; if (b.print) settings.print = b.print;
  settings.washFoldRate = (Number(b.washFoldCents) || 0) / 100; if (b.washFoldLoadCents != null) settings.washFoldLoad = b.washFoldLoadCents / 100;
  const state = { store: Number(c0.store) || 1, quoteLines: c0.lines || [] };
  const k = kit({ DB: { prices: (b.items || []).map(adminM.v1Item), upcharges: (b.upcharges || []).map(adminM.v1Up) }, state: state, S: function () { return settings; },
    window: c0.window, document: c0.document, toast: c0.toast, askText: c0.askText, receiptModal: c0.receiptModal, startUps: function (p) { return quoteStartIds(b, p); } });
  k.state = state; keepPad(k, state, c0); return k;
}
/* @quote */
function keepPad(k, state, c0) {
  if (!Array.isArray(c0.lines)) return; const clear0 = k.clearQuote;
  k.clearQuote = function () { clear0(); c0.lines.length = 0; state.quoteLines = c0.lines; };
}
module.exports = { kit: kit, kitFor: kitFor };
