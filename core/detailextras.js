'use strict';
function kit(env) {
  var DB = env.DB, S = env.S, order = env.order, val = env.val || function () { return ''; }, toast = env.toast || function () {}, go = env.go || function () {}, saveDB = env.saveDB || function () {}, logEvent = env.logEvent || function () {}, hlcNow = env.hlcNow || function () { return 0; }, detailLine = env.detailLine || function () {}, window = env.window || {}, captureDetail = env.captureDetail || function () {}, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, confirm = env.confirm || function () { return false; }, alert = env.alert || function () {}, camStop = env.camStop || function () {}, cust = env.cust || function () { return null; }, setRackLoc = env.setRackLoc || function () {}, markReady = env.markReady || function () {}, printBagInvoice = env.printBagInvoice || function () {}, printWFTicket = env.printWFTicket || function () {}, document = env.document || { getElementById: function () { return null; } };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @storage — a new record id, unique without having to ask the hub */
function uid(){ return Math.random().toString(36).slice(2,9); }
/* @price — look a price-book item up by id */
function priceItem(id){ return DB.prices.find(p=>p.id==id); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @input — strip angle brackets and cap the length of stored text */
function clean(s){ return String(s==null?'':s).replace(/[<>]/g,'').slice(0,200); }
/* @press @garment — the price of one stain-treatment minute, read from the LIVE book */
function stainUnit(){ var u=DB.upcharges.find(x=>x.name==='Stain treatment'); return u?u.amount:0.5; }
/* @detail @price — the paid minutes of stain pretreat */
function pretreatExtra(sec){ var free=S().stainSeconds||60; return sec>free ? Math.ceil((sec-free)/60) : 0; }
/* @detail @price — put the stain pretreat charge on a piece for the time spent, replacing any earlier one */
function applyPretreat(l,sec){ var u=DB.upcharges.find(x=>x.name==='Stain treatment'); var unit=u?u.amount:0.5; var extra=pretreatExtra(sec);
  l.upcharges=(l.upcharges||[]).filter(function(x){ return !(u&&x.id===u.id); });
  if(extra>0&&u){ l.upcharges.push({id:u.id,name:'Stain pretreat ('+Math.round(sec)+'s · '+extra+'×'+money(unit)+')',amt:Math.round(extra*unit*100)/100,qty:extra,taxable:u.taxable}); }
  return extra;
}
/* @detail @price — stop a piece's spot timer and charge the pretreat time, saying what it came to */
function spotStop(oid,i){ var o=order(oid),l=o.lines[i]; var sec=l.spotStart?(Date.now()-l.spotStart)/1000:0; l.spotStart=null; var extra=applyPretreat(l,sec);
  toast(extra>0 ? ('🟡 Pretreat '+Math.round(sec)+'s → +'+money(extra*stainUnit())+' ('+extra+' min after the 1st)') : ('Pretreat '+Math.round(sec)+'s — within the free first minute'));
  o._t=hlcNow(); saveDB(); detailLine(oid,i);
}
/* @detail @render — seconds shown as minutes:seconds for the spot timer */
function spotFmt(s){ s=Math.floor(s); return Math.floor(s/60)+':'+('0'+(s%60)).slice(-2); }
/* @press @garment — the running spot-treatment timer's half-second repaint */
function spotTick(){ var l=window.__spotLine; if(!l||!l.spotStart){ return; } var sec=(Date.now()-l.spotStart)/1000; var e=document.getElementById('spotelapsed'); if(e) e.textContent=spotFmt(sec);
  var free=S().stainSeconds||60; var extra=pretreatExtra(sec); var w=document.getElementById('spotwarn');
  if(w) w.textContent = extra>0 ? (' → +'+money(extra*stainUnit())+' (after free first min)') : (' first minute free · '+Math.max(0,Math.ceil(free-sec))+'s left'); }
/* @detail — save a wash-and-fold weight without leaving the screen */
function saveWFInline(oid,i){ var o=order(oid); if(!o) return; var l=o.lines[i]; if(!l) return; var lb=Math.round((Number(val('wfw'))||0)*10)/10; var note=clean((val('wfnote')||'').trim()); if(lb<=0){ toast('Enter the weight in pounds'); var e=document.getElementById('wfw'); if(e) e.focus(); return; } l.wf=true; delete l.wfLoad; l.wfLbs=lb; l.wfNote=note; l.price=Math.round(lb*(S().washFoldRate||0)*100)/100; l.desc=lb+' lb Wash & Fold'+(note?' — '+note:''); o._t=hlcNow(); saveDB(); logEvent('Wash & Fold weight', o.number+' · '+lb+' lb · '+money(l.price)+(note?' · '+note:'')); toast('🧺 '+lb+' lb · '+money(l.price)); go('detail',{orderId:oid}); }
/* @money @press — the flat one-load option */
function saveWFLoad(oid,i){ var o=order(oid); if(!o) return; var l=o.lines[i]; if(!l) return;
  var amt=Math.round((Number(S().washFoldLoad!=null?S().washFoldLoad:30))*100)/100;
  var note=clean((val('wfnote')||'').trim());
  l.wf=true; l.wfLoad=true; delete l.wfLbs; l.wfNote=note; l.price=amt; l.desc='Wash & Dry — one load'+(note?' — '+note:'');
  o._t=hlcNow(); saveDB(); logEvent('Wash & Fold one-load', o.number+' · '+money(amt)+' flat'+(note?' · '+note:''));
  toast('🧺 One load · '+money(amt)); go('detail',{orderId:oid}); }
/* @detail @garment — note a stain on a piece */
function addStain(oid,i,notRemoved){ const o=order(oid); const l=o.lines[i]; captureDetail(l); let note=(val('dlstain')||'').trim(); if(!note){ note=notRemoved?'stain (didn\'t come out)':'stain'; } l.stains=l.stains||[];
  l.stains.push({note:note,notRemoved:!!notRemoved}); o._t=hlcNow(); saveDB();     toast(notRemoved?'🚫 Logged stain that didn\'t come out':'🟡 Stain logged'); detailLine(oid,i);
}
/* @detail @garment — take a stain note off a piece, stamped so a sync cannot bring it back */
function removeStain(oid,i,si){ const o=order(oid); o.lines[i].stains.splice(si,1); o._t=hlcNow(); saveDB(); detailLine(oid,i); }
/* @detail @price — set the order's alterations charge, replacing any earlier one */
function setAlterationPrice(oid,v){ var o=order(oid); if(!o) return; var amt=Math.max(0,Math.round((Number(v)||0)*100)/100); o.orderUpcharges=(o.orderUpcharges||[]).filter(function(u){ return !/alterat/i.test(u.name||''); }); if(amt>0) o.orderUpcharges.push({name:'Alterations',basis:'flat',amt:amt,taxable:false,reason:'Alterations'}); o.alterations=true; o._t=hlcNow(); saveDB(); logEvent('Alterations price', o.number+' '+money(amt)); toast('✂ Alterations price set: '+money(amt)); go('detail',{orderId:oid});
}
/* @detail @intake — the bulk add box for big untagged orders */
function bulkAddItems(oid){ var o=order(oid); if(!o) return; window.__baPick=null;
  modal('<h2>📦 Bulk add — no tags</h2><p class="help">Big pressing/linen orders: pick the item, type how many. Each piece is priced from the price book; no heat-seals. At the plant, turn <b>Bulk mode ON</b> at Assembly and scan the <b>order ticket once</b> to assemble the whole thing.</p>'
   +'<input id="baq" placeholder="🔎 search the price book… (napkin, tablecloth…)" autofocus oninput="baFilter(this.value)">'
   +'<div id="baList" style="max-height:220px;overflow:auto;margin-top:6px">'+baRows('')+'</div>'
   +'<label>How many?</label><input id="ban" type="number" min="1" step="1" value="10" style="font-size:22px;font-weight:800;width:130px" onkeydown="if(event.key===\'Enter\')bulkAddGo(\''+oid+'\')">'
   +'<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="bulkAddGo(\''+oid+'\')">➕ Add ▶</button></div>');
}
/* @render @detail — the price-book items matching the bulk add search, up to 40 */
function baRows(q){ q=(q||'').toLowerCase().trim(); var items=(DB.prices||[]).filter(function(p){ return !q || ((p.name||'')+' '+(p.cat||'')+' '+(p.service||'')).toLowerCase().indexOf(q)>=0; }).slice(0,40);
  if(!items.length) return '<p class="muted">No matches.</p>';
  return items.map(function(p){ return '<button type="button" class="pickitem'+(window.__baPick===p.id?' on':'')+'" onclick="window.__baPick=\''+p.id+'\';baFilter((document.getElementById(\'baq\')||{}).value||\'\')">'+esc(p.name)+' <span class="muted">'+money(p.price)+'</span></button>'; }).join(''); }
/* @detail — redraw the bulk add list as the search is typed */
function baFilter(v){ var el=document.getElementById('baList'); if(el) el.innerHTML=baRows(v); }
/* @detail @log — add that many untagged pieces of the picked item at the book price, logged */
function bulkAddGo(oid){ var o=order(oid); if(!o) return; var pi=window.__baPick?priceItem(window.__baPick):null; if(!pi){ toast('Pick an item first'); return; }
  var n=Math.max(1,Math.min(500,Math.round(Number(val('ban'))||0)));
  for(var k=0;k<n;k++) o.lines.push({id:uid(),priceId:pi.id,desc:'',upcharges:[],price:pi.price,assembled:false,bag:null,noHsl:true});
  o.pieceCount=o.lines.length; o._t=hlcNow(); saveDB();
  logEvent('Bulk add', n+'× '+pi.name+' → '+o.number+' (no tags)'); closeModal();
  toast('➕ '+n+'× '+pi.name+' added — '+o.lines.length+' piece'+(o.lines.length!==1?'s':'')+' on the ticket'); go('detail',{orderId:oid}); }
/* @detail @bag — turn a Happy Bag into a Wash & Fold ticket to weigh */
function detailBagIsWF(oid){ var o=order(oid); if(!o) return; if(o.kind==='washfold'){ go('detail',{orderId:oid}); return; }
  if((o.lines||[]).some(function(l){ return l.priceId||l.hsl; })){ toast('This bag already has detailed pieces — use 🆕 New separate order for the W&F part'); return; }
  if(!confirm('🧺 Turn '+o.number+' into a Wash & Fold ticket?\n\nNo piece counting — just weigh the bag. It prices at '+money(S().washFoldRate||2.75)+'/lb and prints the W&F shop ticket when you finish.')) return;
  var wfItem=DB.prices.find(function(p){ return p.rack==='manual'; });
  o.kind='washfold'; o.pressType='Wash & Fold'; o.uncounted=false; o.pieceCount=1; o.quickCount=1; o.happyBag=false;
  o.lines=[{id:uid(),priceId:wfItem?wfItem.id:null,desc:'Wash & Fold — weigh at detail',upcharges:[],price:0,assembled:false,bag:null,wf:true}];
  o.comments=((o.comments||'')?o.comments+' · ':'')+'was a Happy Bag — contents are Wash & Fold';
  o._t=hlcNow(); saveDB(); logEvent('Happy Bag → Wash & Fold', o.number+' — weigh at detail');
  toast('🧺 '+o.number+' is now Wash & Fold — enter the weight'); go('detail',{orderId:oid}); }
/* @garment — is this a real heat-seal number—eight digits starting 1 or 2 */
function validHsl(h){ return /^[12][0-9]{7}$/.test(String(h||'').trim()); }
/* @detail @order — is there anything on this ticket worth keeping? THE one definition, asked both to promote a draft into a real order and to decide whether it may be finished */
function draftHasContent(o){
  if(!o) return false;
  return ((o.lines||[]).length > 0) || ((o.orderUpcharges||[]).length > 0) ||
         !!String(o.comments||'').trim() || (+o.pieceCount > 0) || (+o.quickCount > 0) || !!o.wfWeight ||
         !!o.alterations;

}
/* @detail @order — is this ticket still only on screen? A draft has no number, no record and no sync, so nothing may be said to an employee that implies it exists */
function isDraftOrder(o){ return !!(o && o.draft); }
/* @rack @invariant — is this an actual location */
function rackLocReal(loc){ var s=String(loc||'').trim();
  if(!s) return false;
  if(s==='#') return false;
  if(/^ABC:\s*$/i.test(s)) return false;
  return true; }
/* @detail @order — finish detailing an order */
function finishDetail(oid){
  camStop();
  const o=order(oid);
  if(!o || !draftHasContent(o)){
    var _real = !!(o && !isDraftOrder(o) && o.number);
    alert('There is nothing on this ticket yet.\n\nAdd a piece, or a whole-order charge, before finishing.\n\n'+
          (_real ? ('This ticket is '+o.number+'.') : 'Picked the wrong name? Just go back — nothing has been saved.'));
    return;
  }
  const qc=(o.quickCount!=null?o.quickCount:o.pieceCount);
  if(o.lines.length!==qc && !o.uncounted){ if(!confirm('⚠ Piece-count check\n\nQuick Receive counted '+qc+' piece(s), but '+o.lines.length+' have been detailed.\n\nPlease double-check that nothing was missed or added. Continue with '+o.lines.length+' piece(s)?')) return; }
  if(o.lines.some(l=>!l.priceId)){ if(!confirm('Some pieces have no item type yet. Continue anyway?')) return; }
  const noHsl=o.lines.filter(l=>!l.wf&&!l.noHsl&&(!l.hsl||!validHsl(l.hsl))).length; if(noHsl){ if(!confirm('⚠ '+noHsl+' piece(s) have no valid heat-seal (must be 8 digits starting with 1 or 2). Fix them first, or continue anyway?')) return; }
  const noWt=o.lines.filter(l=>l.wf&&!(Number(l.wfLbs)>0)).length; if(noWt){ if(!confirm('🧺 '+noWt+' Wash & Fold bag(s) have no weight entered yet (that would be $0). Enter the weight first, or continue anyway?')) return; }
  if(o.alterations){ var _alt=(o.orderUpcharges||[]).filter(u=>/alterat/i.test(u.name||'')).reduce((s,u)=>s+(Number(u.amt)||0),0); var _la=(o.lines||[]).some(l=>(l.upcharges||[]).some(u=>/alterat/i.test(u.name||''))); if(_alt===0 && !_la){ if(!confirm('✂ This is an ALTERATIONS order, but no alteration price was entered. Continue without it?')) return; } }
  o.status='Detailed'; o._t=hlcNow(); saveDB(); logEvent('Detail', o.number);
  if(o.kind==='washfold'){ wfRackAsk(oid); return; }
  toast('Detailed ✓ — assemble it later by scanning its heat-seals'); go('home');
}
/* @detail @rack @print — the W&F finish */
function wfRackAsk(oid){ var o=order(oid); if(!o) return; var c=cust(o.customerId)||{};
  var wfs=(o.lines||[]).filter(function(x){return x.wf;}); var lbs=0,price=0,_lds=0; wfs.forEach(function(l){ if(l.wfLoad) _lds++; else lbs+=Number(l.wfLbs)||0; price+=Number(l.price)||0; });
  modal('<div style="text-align:center"><div style="font-size:38px">🧺</div><h2 style="margin:.2em 0">Wash &amp; Fold — where is it going?</h2>'+
    '<p class="muted" style="margin:0 0 8px">'+esc(o.number)+' · '+esc(((c.first||'')+' '+(c.last||'')).trim())+' · <b>'+[(lbs>0||!_lds)?(Math.round(lbs*10)/10)+' lb':'',_lds?(_lds===1?'one load':_lds+' loads'):''].filter(Boolean).join(' + ')+'</b> · '+money(Math.round(price*100)/100)+'</p></div>'+
    '<label>Rack location <span style="color:#c0392b">*</span></label><input id="wfrack" value="" placeholder="e.g. W12" autocomplete="off" onkeydown="if(event.key===&quot;Enter&quot;){event.preventDefault();wfRackGo(&quot;'+oid+'&quot;);}">'+
    '<div class="row mid" style="margin-top:12px"><button class="btn green big" onclick="wfRackGo(&quot;'+oid+'&quot;)">📍 Rack it — mark Ready &amp; print the invoice</button></div>'+
    '<div class="row mid" style="margin-top:6px"><button class="back" style="font-size:12.5px" onclick="wfSlipOnly(&quot;'+oid+'&quot;)">🧼 Not washed yet — keep it Detailed, print the shop slip</button></div>');
  var el=document.getElementById('wfrack'); if(el){ el.focus(); try{ el.select(); }catch(e){} } }
/* @detail @rack — commit the W&F finish */
function wfRackGo(oid){ var o=order(oid); if(!o) return; var loc=(val('wfrack')||'').trim();
  if(!rackLocReal(loc)){ toast('⚠ Enter a real rack spot — Ready has to say where the clothes are'); var el=document.getElementById('wfrack'); if(el) el.focus(); return; }
  setRackLoc(o,loc,{mode:'locOnly'});
  markReady(o);
  if(o.status!=='Ready'){ toast('⚠ Could not mark Ready — check the rack spot'); return; }
  closeModal();
  try{ printBagInvoice(o,null,{noHB:true}); }catch(e){}
  logEvent('W&F final invoice', o.number+' @ '+loc);
  toast('🧺 Ready @ '+loc+' — invoice printing'); go('home'); }
/* @detail @print — the OLD path, kept on purpose */
function wfSlipOnly(oid){ closeModal(); var o=order(oid); if(!o) return;
  try{ printWFTicket(oid); }catch(e){} logEvent('W&F ticket printed', o.number); toast('🧺 Detailed ✓ — shop slip printing'); go('home'); }
/* @detail @garment — mark a piece as having no heat-seal tag, so only its item type is picked */
function dlNoTag(oid,i){ var o=order(oid); if(!o||!o.lines[i]) return; var l=o.lines[i]; l.noHsl=true; l.hsl='';
  window.__dlStep=Math.max(window.__dlStep||0,1); o._t=hlcNow(); saveDB();
  toast('📦 No tag — just pick the item type'); detailLine(oid,i); }
  return { stainUnit: stainUnit, pretreatExtra: pretreatExtra, applyPretreat: applyPretreat, spotStop: spotStop, spotFmt: spotFmt, spotTick: spotTick, saveWFInline: saveWFInline, saveWFLoad: saveWFLoad, addStain: addStain, removeStain: removeStain, setAlterationPrice: setAlterationPrice, bulkAddItems: bulkAddItems, baRows: baRows, baFilter: baFilter, bulkAddGo: bulkAddGo, detailBagIsWF: detailBagIsWF, validHsl: validHsl, draftHasContent: draftHasContent, rackLocReal: rackLocReal, finishDetail: finishDetail, wfRackAsk: wfRackAsk, wfRackGo: wfRackGo, wfSlipOnly: wfSlipOnly, dlNoTag: dlNoTag };
}
const pricingX = require('./pricing');
/* @detail @port */
function toV1(l) {
  const x = { price: (Number(l.baseCents) || 0) / 100, desc: l.desc || '', upcharges: (l.upcharges || []).map(function (u) { const y = { id: u.upId, name: u.name, amt: (Number(u.cents) || 0) / 100 }; if (u.qty) y.qty = u.qty; if (u.reason) y.reason = u.reason; if (u.byPref) y.byPref = true; return y; }) };
  ['wfLbs', 'wfLoad', 'wfNote', 'spotStart'].forEach(function (k) { if (l[k] != null) x[k] = l[k]; });
  if (l.stains) x.stains = l.stains.map(function (s) { return Object.assign({}, s); });
  x.hsl = l.hsl || ''; if (l.noTag) x.noHsl = true;
  return x;
}
/* @detail @port */
function fromV1(x, l) {
  l.baseCents = Math.round(x.price * 100); l.desc = String(x.desc || '').slice(0, 120);
  l.upcharges = (x.upcharges || []).map(function (u) { const y = { name: String(u.name).slice(0, 80), cents: Math.round(u.amt * 100) }; if (u.id) y.upId = u.id; if (u.qty) y.qty = u.qty; if (u.reason) y.reason = u.reason; if (u.byPref) y.byPref = true; return y; });
  if (x.wfLbs != null) l.wfLbs = x.wfLbs; else delete l.wfLbs;
  if (x.wfLoad) l.wfLoad = true; else delete l.wfLoad;
  if (x.wfNote) l.wfNote = String(x.wfNote).slice(0, 200); else delete l.wfNote;
  if (x.spotStart) l.spotStart = x.spotStart; else delete l.spotStart;
  if (x.stains && x.stains.length) l.stains = x.stains.slice(0, 20).map(function (s) { return { note: String(s.note || '').slice(0, 300), notRemoved: !!s.notRemoved }; }); else delete l.stains;
  if (x.hsl) l.hsl = String(x.hsl).slice(0, 16); else delete l.hsl;
  if (x.noHsl) l.noTag = true; else delete l.noTag;
  return l;
}
/* @price @port */
function chargesToV1(list) { return (list || []).map(function (u, i) { return { __i: i, id: u.upId, name: u.name, basis: u.basis, amt: u.basis === 'percent' ? Number(u.percent) : (Number(u.cents) || 0) / 100, reason: u.reason }; }); }
/* @price @port */
function chargesFromV1(xs, list) { return xs.map(function (u) { if (u.__i != null) return list[u.__i]; const y = { name: String(u.name || 'Charge').slice(0, 80), basis: u.basis === 'percent' ? 'percent' : 'flat' }; if (y.basis === 'percent') y.percent = Number(u.amt); else y.cents = Math.round((Number(u.amt) || 0) * 100); if (u.id) y.upId = u.id; if (u.reason) y.reason = String(u.reason).slice(0, 200); return y; }); }
/* @price @detail — what the alterations work is priced at now */
function alterationsCents(draft) { return ((draft && draft.orderUpcharges) || []).filter(function (u) { return /alterat/i.test(u.name || '') && u.basis !== 'percent'; }).reduce(function (s, u) { return s + (Number(u.cents) || 0); }, 0); }
/* @price @port */
function v1Prices(b) { return ((b && b.items) || []).filter(function (i) { return !i.retired; }).map(function (i) { return { id: i.itemId, name: i.name || '', price: (Number(i.cents) || 0) / 100, cat: i.cat || '', service: i.service || '', pieces: i.pieces || 1, rack: i.rack || '' }; }); }
/* @detail @price */
function bulkLine(x, it) { const l = { desc: x.desc || '', baseCents: Math.round((Number(x.price) || 0) * 100), upcharges: [], priceId: x.priceId, lineId: 'p' + x.id }; if (x.noHsl) l.noTag = true; if (it) { if (it.service) l.service = it.service; if (it.pieces) l.pieces = it.pieces; } return l; }
/* @detail @port */
function finishOrder(o2, draft, isWF) {
  const lines = ((draft && draft.lines) || []).filter(function (l) { return !(l && l.happyBag); }).map(function (l) {
    const x = { priceId: l.priceId || null, hsl: l.hsl || '', price: (Number(l.baseCents) || 0) / 100, upcharges: (l.upcharges || []).map(function (u) { return { name: u.name, amt: (Number(u.cents) || 0) / 100 }; }) };
    if (isWF && isWF(l)) { x.wf = true; if (l.wfLbs != null) x.wfLbs = l.wfLbs; if (l.wfLoad) x.wfLoad = true; }
    if (l.noTag) x.noHsl = true; if (l.happyBag) x.happyBag = true; return x; });
  return { id: o2.id, number: o2.number || '', customerId: o2.custId, kind: o2.kind || '', alterations: !!o2.alterations, uncounted: o2.pieces === 0, quickCount: o2.pieces, pieceCount: o2.pieces,
    status: 'Received', comments: o2.note || '', lines: lines, orderUpcharges: chargesToV1((draft && draft.orderUpcharges) || []) };
}
/* @detail @press @port */
function kitFor(book, ctx) {
  const b = book || {}, c0 = ctx || {};
  const settings = { stainSeconds: b.stainSeconds != null ? b.stainSeconds : 60, washFoldRate: (b.washFoldCents != null ? b.washFoldCents : (c0.rateCents || 0)) / 100, washFoldLoad: b.washFoldLoadCents != null ? b.washFoldLoadCents / 100 : 30 };
  const ups = (b.upcharges || []).filter(function (u) { return !u.retired; }).map(function (u) { return { id: u.upId, name: u.name, amount: (Number(u.cents) || 0) / 100 }; });
  const run = function (l, vals, fn) {
    const x = toV1(l), msgs = [], o = { id: 'o', number: c0.number || '', lines: [x] };
    const k = kit({ DB: { upcharges: ups }, S: function () { return settings; }, order: function () { return o; }, val: function (id) { return (vals || {})[id]; }, toast: function (m) { msgs.push(m); } });
    const r = fn(k, x); fromV1(o.lines[0], l); return { result: r, msg: msgs[msgs.length - 1] || '' };
  };
  const k0 = kit({ DB: { upcharges: ups }, S: function () { return settings; }, order: function () { return null; } });
  const prices = v1Prices(b), byId = Object.create(null); ((b.items) || []).forEach(function (i) { byId[i.itemId] = i; });
  const kw = function (o, vals, msgs) { return kit({ DB: { upcharges: ups, prices: prices }, S: function () { return settings; }, order: function () { return o; }, val: function (id) { return (vals || {})[id]; }, toast: function (m) { if (msgs) msgs.push(m); else if (c0.toast) c0.toast(m); }, window: c0.window, document: c0.document, modal: c0.modal, closeModal: c0.closeModal }); };
  return {
    settings: settings,
    unitCents: function () { return Math.round(k0.stainUnit() * 100); },
    extra: function (sec) { return k0.pretreatExtra(sec); },
    fmt: function (sec) { return k0.spotFmt(sec); },
    money: function (d) { return '$' + (Number(d) || 0).toFixed(2); },
    spotStop: function (l) { return run(l, null, function (k) { k.spotStop('o', 0); }).msg; },
    pretreat: function (l, sec) { return run(l, null, function (k, x) { return k.applyPretreat(x, sec); }).result; },
    wfWeight: function (l, lbs, note) { return run(l, { wfw: lbs, wfnote: note }, function (k) { k.saveWFInline('o', 0); }).msg; },
    wfLoad: function (l, note) { return run(l, { wfnote: note }, function (k) { k.saveWFLoad('o', 0); }).msg; },
    addStain: function (l, note, notRemoved) { return run(l, { dlstain: note }, function (k) { k.addStain('o', 0, notRemoved); }).msg; },
    tick: function (l, doc) { if (!l || !l.spotStart) return; kit({ DB: { upcharges: ups }, S: function () { return settings; }, order: function () { return null; }, window: { __spotLine: toV1(l) }, document: doc }).spotTick(); },
    removeStain: function (l, si) { return run(l, null, function (k) { k.removeStain('o', 0, si); }).msg; },
    noTag: function (l) { return run(l, null, function (k) { k.dlNoTag('o', 0); }).msg; },
    bulkOpen: function () { kw({ id: 'o', lines: [] }).bulkAddItems('o'); },
    bulkFilter: function (q) { kw(null).baFilter(q); },
    bulkAdd: function (draft, n) {
      const msgs = [], o = { id: 'o', number: c0.number || '', lines: (draft.lines || []).map(function () { return {}; }) }, had = o.lines.length;
      kw(o, { ban: n }, msgs).bulkAddGo('o');
      const made = o.lines.slice(had); made.forEach(function (x) { draft.lines.push(bulkLine(x, byId[x.priceId])); });
      return { added: made.length, msg: msgs[msgs.length - 1] || '' };
    },
    bagIsWF: function (o2, draft, ask) {
      const msgs = [], o = { id: 'o', number: o2.number || '', kind: o2.kind || '', comments: o2.note || '', lines: (draft.lines || []).map(function (l) { return { priceId: l.priceId || null, hsl: l.hsl || '' }; }) };
      kit({ DB: { upcharges: ups, prices: prices }, S: function () { return settings; }, order: function () { return o; }, toast: function (m) { msgs.push(m); }, confirm: ask }).detailBagIsWF('o');
      const msg = msgs[msgs.length - 1] || '';
      if (o.kind !== 'washfold' || o2.kind === 'washfold') return { msg: msg };
      const x = o.lines[0], it = x.priceId ? byId[x.priceId] : null, line = { desc: x.desc, baseCents: 0, upcharges: [], lineId: 'p' + x.id };
      if (x.priceId) line.priceId = x.priceId; if (it && it.service) line.service = it.service;
      return { msg: msg, kind: 'washfold', note: String(o.comments).slice(0, 2000), line: line };
    },
    finishCheck: function (o2, draft, ui) {
      let wf = false; const o = finishOrder(o2, draft, ui.isWF);
      const noWtReal = o.lines.filter(function (l) { return l.wf && !l.wfLoad && !(Number(l.wfLbs) > 0); }).length;
      const ask = function (m) { if (/^🧺 \d+ Wash & Fold bag\(s\) have no weight/.test(String(m)) && !noWtReal) return true; return ui.confirm(m); };
      kit({ DB: { upcharges: ups, prices: prices }, S: function () { return settings; }, order: function (id) { return id === o.id ? o : null; }, confirm: ask, alert: ui.alert, modal: function () { wf = true; } }).finishDetail(o.id);
      return { ok: o.status === 'Detailed', wf: wf };
    },
    wfAsk: function (o2, ui) {
      const o = finishOrder(o2, { lines: o2.lines || [] }, ui.isWF);
      kit({ DB: { upcharges: ups, prices: prices }, S: function () { return settings; }, order: function (id) { return id === o.id ? o : null; }, cust: ui.cust, modal: ui.modal, document: ui.document }).wfRackAsk(o.id);
    },
    wfGo: function (o2, ui) {
      const o = finishOrder(o2, { lines: o2.lines || [] }, ui.isWF); o.status = 'Detailed';
      kit({ DB: { upcharges: ups, prices: prices }, S: function () { return settings; }, order: function (id) { return id === o.id ? o : null; }, val: ui.val, toast: ui.toast, document: ui.document, closeModal: ui.closeModal, go: ui.go,
        setRackLoc: function (x, loc) { x.rackLoc = loc; }, markReady: function (x) { if (ui.ready(x.rackLoc)) x.status = 'Ready'; }, printBagInvoice: function () { ui.printInvoice(); } }).wfRackGo(o.id);
      return o.status === 'Ready';
    },
    wfSlipOnly: function (o2, ui) {
      const o = finishOrder(o2, { lines: o2.lines || [] }, ui.isWF);
      kit({ DB: { upcharges: ups, prices: prices }, S: function () { return settings; }, order: function (id) { return id === o.id ? o : null; }, toast: ui.toast, closeModal: ui.closeModal, go: ui.go, printWFTicket: function () { ui.printSlip(); } }).wfSlipOnly(o.id);
    },
    alterationsPrice: function (draft, dollars) {
      if (Math.round(Math.max(0, Math.round((Number(dollars) || 0) * 100) / 100) * 100) > pricingX.TYPED_MAX_CENTS) return pricingX.TYPED_AMOUNT_WHY;
      const msgs = [], o = { id: 'o', number: c0.number || '', alterations: true, orderUpcharges: chargesToV1(draft.orderUpcharges) };
      kit({ DB: { upcharges: ups }, S: function () { return settings; }, order: function () { return o; }, toast: function (m) { msgs.push(m); } }).setAlterationPrice('o', dollars);
      draft.orderUpcharges = chargesFromV1(o.orderUpcharges, draft.orderUpcharges || []); return msgs[msgs.length - 1] || '';
    }
  };
}
module.exports = { kit: kit, kitFor: kitFor, toV1: toV1, fromV1: fromV1, alterationsCents: alterationsCents, v1Prices: v1Prices };
