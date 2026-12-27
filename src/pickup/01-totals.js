/* @order @money @customer — an order's totals, and the small helpers (src/pickup/01-totals.js) */
'use strict';
function kit(env) {
  var DB = env.DB, S = env.S, state = env.state || { params: {} }, window = env.window || { __disc: {} }, document = env.document || { getElementById: function () { return null; }, querySelectorAll: function () { return []; }, addEventListener: function () {}, removeEventListener: function () {} }, isOwner = env.isOwner || function () { return false; }, can = env.can || function () { return false; }, curRole = env.curRole || function () { return ''; }, toast = env.toast || function () {}, denyMsg = env.denyMsg || function () {}, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, go = env.go || function () {}, render = env.render || function () {}, saveDB = env.saveDB || function () {}, logEvent = env.logEvent || function () {}, empName = env.empName || function () { return ''; }, hlcNow = env.hlcNow || function () { return Date.now(); }, uid = env.uid || function () { return Math.random().toString(36).slice(2, 9); }, askText = env.askText || function () {}, val = env.val || function () { return ''; }, cust = env.cust, order = env.order, billCust = env.billCust, custOnAccount = env.custOnAccount, billsMonthly = env.billsMonthly, acctOnHold = env.acctOnHold, acctOldestUnpaidDays = env.acctOldestUnpaidDays, arOpenOrders = env.arOpenOrders, arDaysOverdue = env.arDaysOverdue, owedLists = env.owedLists, collectionOwedNow = env.collectionOwedNow, creditToDebts = env.creditToDebts || function () { return 0; }, requireDrawer = env.requireDrawer || function () { return false; }, recordAccountPayment = env.recordAccountPayment, payRow = env.payRow || function () {}, arStamp = function () {}, homeStore = env.homeStore || function () { return 1; }, genOrderNumber = env.genOrderNumber, printBagInvoice = env.printBagInvoice || function () {}, payActive = env.payActive || function () { return { vault: false }; }, paySurcharge = env.paySurcharge || function () { return 0; },   cardWarnHtml = env.cardWarnHtml || function () { return ''; }, chargeGuard = env.chargeGuard || function () { return false; }, chargeSavedCard = env.chargeSavedCard || function () { return Promise.resolve(null); }, payInquire = env.payInquire || function () { return Promise.resolve({ ok: false }); }, payVoidTxn = env.payVoidTxn || function () { return Promise.resolve(null); }, payRefund = env.payRefund || function () { return Promise.resolve(null); }, empByPin = env.empByPin || function () { return null; }, backBar = env.backBar || function (t) { return '<h2>' + t + '</h2>'; }, screenLabel = env.screenLabel || function (s) { return s; }, idemKey = env.idemKey || function () { return ''; }, printText = env.printText || function () {}, receiptText = env.receiptText || function () { return ''; }, customerCard = env.customerCard || function () {}, SYNC = env.SYNC, hubKey = env.hubKey || function () { return ''; }, orderHistoryLoad = env.orderHistoryLoad || function () {}, readyHold = env.readyHold || function () { return false; }, readyTextSend = env.readyTextSend || function () {}, rackManual = env.rackManual || function () {}, custMatches = env.custMatches || function () { return false; },   cardIntent = env.cardIntent || function () { return Promise.resolve({ ok: false, error: 'this screen cannot ask the hub' }); },   heldBilled = env.heldBilled || function () { return 0; },   collectionHeldCap = env.collectionHeldCap || function () { return 0; },   collectionOwedAll = env.collectionOwedAll || function (rs) { var o = {}; (rs || []).forEach(function (r) { o[r.id] = r.reason === 'card-unconfirmed' ? 0 : collectionOwedNow(r); }); return o; },   cpPaymentsOf = env.cpPaymentsOf || function () { return []; },   heldAlarm = env.heldAlarm || function () {},   settler1056 = env.settler1056 || function () { return isOwner(); }, pnpOwedRows = env.pnpOwedRows || function () { return []; }, custExtraMap = env.custExtraMap || function () { return {}; };
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @order @report — a date as YYYY-MM-DD in the SHOP’s timezone */
function isoLocal(d){ return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @input @render — an ISO date to the US order a person reads */
function fmtDate(d){ if(!d) return ''; var s=String(d).slice(0,10).split('-'); return s.length===3?(s[1].replace(/^0+(?=\d)/,'')+'-'+s[2].replace(/^0+(?=\d)/,'')+'-'+s[0].slice(-2)):String(d); }
/* @customer — a name for a person to read, business first when there is one */
function custName(c){ if(!c) return ''; var nm=((c.first||'')+' '+(c.last||'')).trim(); if(c.isBusiness&&(c.business||'').trim()) return c.business.trim()+(nm?' ('+nm+')':''); return nm; }
/* @customer — the same name sorted for a list—and the reason a business is no longer printed as a bare comma */
function custListLabel(c){ if(!c) return ''; if(c.isBusiness&&(c.business||'').trim()){ var nm=((c.first||'')+' '+(c.last||'')).trim(); return c.business.trim()+(nm?' — '+nm:''); } return (c.last||'')+', '+(c.first||''); }
/* @render — the Close footer almost every dialog ends with—one definition, so they cannot drift apart by a few pixels the way eight hand-written copies had */
function rowClose(label){ return '<div class="row end"><button class="btn" onclick="closeModal()">'+(label||'Close')+'</button></div>'; }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @price — look a price-book item up by id */
function priceItem(id){ return DB.prices.find(p=>p.id==id); }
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
  if(o&&o.comp){ const _st=storeById(o.storeId); return {sub:0,tax:0,total:0,rate:_st?_st.tax:0}; }
  if(o&&o.cents&&Array.isArray(o.cents.adj)&&o.cents.adj.length===(o.orderUpcharges||[]).length){ const _sc=storeById(o.storeId); return {sub:o.cents.sub/100, tax:o.cents.tax/100, total:o.cents.total/100, rate:_sc?_sc.tax:0}; }
  const sub=orderSubtotal(o);
  const up=orderUpchargeTotal(o,sub);
  const st=storeById(o.storeId);
  const taxable=orderTaxable(o)+orderUpchargeTaxable(o,sub);
  const tax=taxable*(st?st.tax:0);
  return {sub:sub+up, tax, total:sub+up+tax, rate:st?st.tax:0};
}
/* @money @card — how a saved card is named to a human */
function payCardBrandMask(card){ return (card.brand||'Card')+' ····'+(card.last4||'????'); }
/* @money @card — is there a CHARGEABLE card—one with a token */
function hasCardOnFile(c){ return !!(c && (c.cards||[]).some(function(x){ return x && x.token; })); }
/* @money @card — which saved card to charge */
function defaultCard(c){ if(!c) return null; var cs=(c.cards||[]).filter(function(x){ return x && x.token; }); return cs.find(function(x){ return x.default; })||cs[0]||null; }
/* @money @card — the "working..." panel shown while the processor thinks */
function _payWaitHtml(label){ return '<div style="text-align:center;font-size:18px;padding:20px 8px;color:#1f5fa8;font-weight:700">'+esc(label||'Working…')+'</div>'; }
/* @print @render — the shop’s logo block */
function logoHdr(px){ return '<div style="text-align:center;margin:2px 0 10px">'+STORES.logo('alt="'+SHOP.FULL_NAME+'" style="width:'+(px||260)+'px;max-width:88%;height:auto"')+'</div>'; }
/* @print @receipt — hold a receipt AND all four of its print settings together */
function rcptStash(text,doc,storeId,rack){ window.__rcptText=text; window.__rcptDoc=doc||'receipt'; window.__rcptStore=(storeId!=null?storeId:null); window.__rcptRack=(rack||''); }
/* @permission @owner — owner-only, WITH the refusal logged */
function ownerGate(msg){ if(isOwner()) return true; if(msg){ toast(msg); try{ logEvent('Access denied', msg+' · '+(empName()||'—')+' ('+(curRole()||'')+')'); }catch(e){} } else denyMsg(); return false; }
/* @render — is this collapsible section open */
function discOpen(id){ return !!window.__disc[id]; }
/* @render — the little arrow, from the same state the section itself reads—so they cannot disagree */
function discCaret(id){ return discOpen(id)?'▾':'▸'; }
/* @order @bag — rebuild an order’s bags from which bag each piece is in, keeping the rack location a bag already had */
function rebuildSplits(o){
  const map={}; o.lines.forEach((l,ix)=>{ if(l.bag){ (map[l.bag]=map[l.bag]||[]).push(ix); } });
  const prev={}; (o.splits||[]).forEach(s=>prev[s.number]=s.rackLoc);
  o.splits=Object.keys(map).sort().map(num=>({number:num,lineIdx:map[num],rackLoc:prev[num]||o.rackLoc||''}));
}
/* @route @bag — how many bags a delivery is */
function orderBags(o){ return Math.max(1, (o&&o.splits&&o.splits.length)||0); }
/* @order — the piece count, falling back to the number of lines when nothing was counted */
function orderPieces(o){ return (o && o.pieceCount!=null) ? o.pieceCount : ((o&&o.lines||[]).length); }
/* @order @render — the coloured badge for an order’s status, and the one place Split is written out as "Split into bags"—a bare status a customer would otherwise read as an error */
function statusPill(s){ const m={Received:'rec',Detailed:'det',Assembled:'asm',Racked:'rack',Ready:'ready',PickedUp:'done',Void:'void',Split:'done'}; return '<span class="pill '+(m[s]||'rec')+'">'+(s==='Split'?'Split into bags':s)+'</span>'; }
/* @assemble — a line no scan can ever reach - the Happy Bag placeholder */
function asmNoScan(l){ return !!(l && l.happyBag); }
/* @assemble — is this piece physically in the bay, ready to bag? Scanned in, OR something nobody can scan */
function asmOnBoard(l){ return !!(l && (l.assembled || asmNoScan(l))); }
/* @money @pickup @order */
function chargedDollars(o,i){ return (o&&!o.comp&&o.cents&&Array.isArray(o.cents.adj)&&o.cents.adj.length===(o.orderUpcharges||[]).length&&Number.isInteger(o.cents.adj[i]))?o.cents.adj[i]/100:null; }
/* @pickup @bag @render @garment */
function pickupItemsHtml(ready, _hoPcs){
    var h=''; h+='<h3 style="margin-top:14px;cursor:pointer;user-select:none" onclick="discToggle(\'pickitems\')">'+
       discCaret('pickitems')+' Items <span class="muted" style="font-weight:400;font-size:12.5px">('+(pricing.wfQty(ready)?esc(pricing.wfQty(ready,'piece')):_hoPcs+
       ' piece'+(_hoPcs!==1?'s':''))+' — tap to '+(discOpen('pickitems')?'hide':'see each one')+')</span></h3>';
    h+='<div'+(discOpen('pickitems')?'':' style="display:none"')+'>';
    h+='<table><tr><th>Order</th><th>Item</th><th class="right">Price</th></tr>';
    ready.forEach(o=>{
      var _na=o.lines.filter(function(l){return !asmOnBoard(l) && !l.wf;}).length;
      var _bg=(o.splits||[]); var _bgN=orderBags(o);
      var _bgTxt=(_bg.length>1)? (' · <b>'+_bgN+' bags</b> <span class="muted">('+_bg.map(function(s){ return ((s.lineIdx||[]).length||'?')+' pc'; }).join(' + ')+')</span>') : ' · <b>1 bag</b>';
      h+='<tr><td colspan="3" style="background:#e9f6ec"><b>🟢 '+esc(o.number)+'</b> '+statusPill(o.status)+(o.promise?' <span class="muted" style="font-size:12px">promised '+esc(fmtDate(o.promise))+'</span>':'')+_bgTxt+' <span class="muted">'+esc(o.kind||'')+' · '+esc(pricing.wfQty(o,'pcs')||(o.pieceCount+' pcs'))+(o.rackLoc?' · 📍 '+esc(o.rackLoc):'')+(o.rackNote?' ('+esc(o.rackNote)+')':'')+'</span>'+(o.splitFrom?' <span style="background:#e6eefb;color:#1f5fa8;border-radius:4px;padding:1px 6px;font-size:11px">↪ rest of #'+esc(o.splitFrom)+'</span>':'')+(_na?' <span style="background:#fde0c2;color:#8a5a12;border-radius:4px;padding:1px 6px;font-size:12px">⚠ '+_na+' piece'+(_na>1?'s':'')+' not assembled — check it\'s here before handoff</span>':'')+(o.stopNote?' <span style="background:#fff3cd;color:#7a5b00;border-radius:4px;padding:1px 6px;font-size:12px">📝 '+esc(o.stopNote)+'</span>':'')+'</td></tr>';
      o.lines.forEach((l,_li)=>{ const pi=l.priceId?priceItem(l.priceId):null; h+='<tr><td></td><td style="cursor:pointer" data-act="item-card" data-id="'+esc(o.id)+'" data-i="'+_li+'" title="Tap for this garment’s card">'+esc(pi?(prefsM.typedName(l,pi)||pi.name):(l.desc||'—'))+(l.upcharges&&l.upcharges.length?' <span class="muted">+'+esc(l.upcharges.map(u=>u.name).join(', '))+'</span>':'')+(l.hsl?' <span class="muted" style="font-size:11px">'+esc(l.hsl)+'</span>':'')+(l.assembled||l.wf?'':' <span style="color:#c47f17;font-size:11px">⚠ at spotting?</span>')+'</td><td class="right">'+money(lineTotal(l))+'</td></tr>'; });
      (o.orderUpcharges||[]).forEach((u,_ui)=>{ const _cd=chargedDollars(o,_ui);   h+='<tr><td></td><td><i>'+esc(u.name)+(u.reason&&u.reason!==u.name?' ('+esc(u.reason)+')':'')+'</i></td><td class="right">'+money(_cd!=null?_cd:(u.basis==='percent'?orderSubtotal(o)*u.amt/100:u.amt))+'</td></tr>'; });
    });
    h+='</table></div>'; return h;
}
/* @order @bag — a Split drop-off's children by number */
function splitKids(o){ var bags=[],rem=[],remDone=[]; ((o&&o.childOrders)||[]).forEach(function(n){ var ch=(DB.orders||[]).find(function(x){ return x.number===n; }); if(ch && !ch.bagOf){ (['Assembled','Racked','Ready','PickedUp','Split','Void'].indexOf(ch.status)>=0?remDone:rem).push(n); } else bags.push(n); }); return {bags:bags,rem:rem,remDone:remDone}; }
/* @customer @order — one order's line in the customer's history opens to its pieces, or shuts */
function custOrdToggle(cid, oid){
  window.__disc=window.__disc||{};
  var k='custord:'+oid; window.__disc[k]=!window.__disc[k];
  customerCard(cid);
}
/* @customer @order — the customer's history shows every order, or only the latest 25 */
function custOrdShowAll(cid){
  window.__disc=window.__disc||{};
  var k='custall:'+cid; window.__disc[k]=!window.__disc[k];
  customerCard(cid);
}
/* @customer @order @render @garment */
function custOrderHistoryHtml(cid, orders){
  var h=''; if(!orders.length) h+='<p class="muted">No orders.</p>'; else {
    var _ocap=25, _oall=discOpen('custall:'+cid);
    var _olist=_oall?orders:orders.slice(0,_ocap);
    h+='<div style="max-height:46vh;overflow:auto"><table style="font-size:13px;margin:0"><tr>'+
       '<th>Date</th><th>Order #</th><th class="right">Pcs</th><th>Status</th><th>Loc</th><th class="right">Total</th><th></th></tr>';
    _olist.forEach(function(o){
      var _t=computeTotals(o), _pcs=(o.lines||[]).length, _oid='custord:'+o.id, _op=discOpen(_oid);
      var _dt=o.createdAt?new Date(o.createdAt).toLocaleDateString([],{month:'numeric',day:'numeric'}):'—';
      h+='<tr style="cursor:pointer'+(_op?';background:#eef6ff':'')+'" onclick="custOrdToggle(\''+cid+'\',\''+o.id+'\')">'+
        '<td style="white-space:nowrap">'+esc(_dt)+'</td>'+
        '<td><b style="color:var(--blue)">'+(_op?'▾':'▸')+' '+esc(o.number)+'</b></td>'+
        '<td class="right">'+(pricing.wfQty(o)?esc(pricing.wfQty(o,'pc')):_pcs)+'</td>'+
        '<td>'+statusPill(o.status)+(['PickedUp','Void','Split'].indexOf(o.status)<0&&o.paymentStatus==='paid'?' <span class="pill ready">✓ paid</span>':'')+'</td>'+
        '<td>'+(String(o.rackLoc||'').trim()?esc(o.rackLoc):'<span class="muted">—</span>')+'</td>'+
        '<td class="right">'+money(_t.total)+'</td>'+
        '<td style="white-space:nowrap"><button class="back" style="padding:2px 7px" title="Open this order — void, reprint, back into process" onclick="event.stopPropagation();closeModal();routeOrder(\''+o.id+'\')">Open ▸</button></td></tr>';
      if(!_op) return;
      var _bags=(o.splits||[]);
      var _rowOf=function(l,ix,bagNo){
        var _pi=l.priceId?priceItem(l.priceId):null;
        var _nm=_pi?(prefsM.typedName(l,_pi)||_pi.name):(l.desc||'piece');
        var _up=(l.upcharges||[]).map(function(u){ return u.name; }).join(', ');
        var _clk=' style="cursor:pointer" data-act="cust-garment" data-id="'+esc(l.hsl||'')+'" data-oid="'+esc(o.id)+'" data-i="'+ix+'"';
        return '<tr'+_clk+' style="background:#f7fafd">'+
          '<td></td>'+
          '<td colspan="2" style="padding-left:14px">'+(l.hsl?'<span class="muted">⤷</span> ':'')+esc(_nm)+
            (_up?' <span class="muted" style="font-size:11.5px">+'+esc(_up)+'</span>':'')+'</td>'+
          '<td colspan="2" class="muted" style="font-size:11.5px">'+(bagNo?esc(bagNo)+' · ':'')+
            (l.hsl?'<b>'+esc(l.hsl)+'</b> ▸ history':'<i>no tag</i>')+'</td>'+
          '<td class="right">'+money(l.price||0)+'</td></tr>';
      };
      if(_bags.length){
        var _shown={};
        _bags.forEach(function(s){ (s.lineIdx||[]).forEach(function(ix){
          if(_shown[ix]) return; _shown[ix]=1;
          var l=(o.lines||[])[ix]; if(l) h+=_rowOf(l,ix,s.number); }); });
        (o.lines||[]).forEach(function(l,ix){ if(!_shown[ix]) h+=_rowOf(l,ix,''); });
      } else { (o.lines||[]).forEach(function(l,ix){ h+=_rowOf(l,ix,''); }); }
      if(o.status==='Split'){ var _sk=splitKids(o);
        h+='<tr style="background:#f7fafd"><td></td><td colspan="5" class="muted" style="padding-left:14px;font-size:12px">✂️ split into '+_sk.bags.length+' bag invoice'+(_sk.bags.length===1?'':'s')+'</td></tr>'; }
      h+='<tr style="background:#f7fafd"><td></td><td colspan="5" style="padding-left:14px">'+
        '<button class="back" style="padding:3px 9px;font-size:12px" onclick="event.stopPropagation();closeModal();routeOrder(\''+o.id+'\')">🧾 Open the order</button> '+
        '<button class="back" style="padding:3px 9px;font-size:12px" data-act="tk-print" data-id="'+esc(o.id)+'">🖨 Reprint</button></td></tr>';
    });
    h+='</table></div>';
    if(orders.length>_ocap) h+='<div style="cursor:pointer;user-select:none;padding:6px 2px;font-weight:600;font-size:13px" onclick="custOrdShowAll(\''+cid+'\')">'+
      (_oall?'▾ show only the latest '+_ocap:'▸ show all '+orders.length+' orders')+'</div>'; } return h;
}
