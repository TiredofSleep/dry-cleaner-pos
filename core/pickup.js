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
/* @order @money @rack — an order's history, its store, prepaying, and marking it ready (src/pickup/02-order-history.js) */
/* @order @money — what has actually been PAID on this order */
function orderPaidTotal(o){ var _v=payVoidedIds(); return (DB.payments||[]).filter(function(p){ return p.orderId===o.id && p.amount>0 && p.method!=='Card fee' && /card|cash|check/i.test(p.method) && !_v[p.id]; }).reduce(function(s,p){ return s+p.amount; },0); }
/* @money @refund — the payments that were VOIDED */
function payVoidedIds(){ var P=DB.payments||[]; var k=P.length+'|'+((P[P.length-1]||{}).id||'');
  if(window.__pvDB===DB && window.__pvKey===k && window.__pvSet) return window.__pvSet;
  var s={}; P.forEach(function(p){ if(p && p.reversalOf && (Number(p.amount)||0)<0 && /void/i.test(p.method||'')) s[p.reversalOf]=1; });
  window.__pvDB=DB; window.__pvKey=k; window.__pvSet=s; return s; }
/* @assemble @store — which COUNTER's production schedule an order belongs to */
function orderRungStore(o){ var r=Number((o&&o.rungStore!=null)?o.rungStore:((o&&o.storeId)!=null?o.storeId:1)); return STORES.counterOf(r); }
/* @assemble @store — where the pieces were detailed */
function orderDetailStore(o){ var d=Number((o&&o.detailStore!=null)?o.detailStore:orderRungStore(o)); return STORES.counterOf(d); }
/* @assemble @store — the counter's name for headers */
function counterLabel(sid){ var s=storeById(Number(sid)); return 'Detailed in '+((s&&s.name)?String(s.name).split('–').pop().trim():('store '+sid)); }
/* @render — a time as a date and time a person can check against their own memory */
function fmtClockDT(ts){ try{ return new Date(ts).toLocaleString([],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}); }catch(e){ return ''; } }
/* @order @log @render */
function orderHistoryHtml(o){
  if(!o) return '';
  var num=String(o.number||''); if(!num) return '';
  var base=String(o.splitFrom||'').trim();
  if(!base){ var _m=num.match(/^(.*\d)-\d{2}$/); base=_m?_m[1]:num; }
  var _id='ohist:'+num;
  var connected=(typeof SYNC!=='undefined' && SYNC.apiBase && hubKey());
  var cache=window.__ohHub[base];
  var local=(DB.activity||[]).filter(function(a){ var d=a&&String(a.detail||''); return d && (d.indexOf(num)>=0 || (base!==num && d.indexOf(base)>=0)); })
    .sort(function(a,b){ return (a.ts||0)-(b.ts||0); });
  var events = cache ? cache.events : local;
  var source = cache ? 'hub' : (connected ? 'loading' : 'local');
  var h='<div class="panel" style="margin-top:14px;padding:0;overflow:hidden">';
  h+='<div style="background:#11314f;color:#fff;padding:8px 12px;font-weight:800;font-size:15px;text-align:center;cursor:pointer;user-select:none" onclick="discToggle('+jsArg(_id)+')">'+
     discCaret(_id)+' 📜 History · '+esc(num)+' — '+esc(o.status||'')+(String(o.rackLoc||'').trim()?' · '+esc(o.rackLoc):'')+
     '<span style="font-weight:400;font-size:12px;opacity:.85"> · '+events.length+' event'+(events.length!==1?'s':'')+
     ' — tap to '+(discOpen(_id)?'hide':'open')+'</span></div>';
  if(!discOpen(_id)) return h+'</div>';
  h+='<div id="ohbody-'+esc(base)+'">'+orderHistoryBody(events, base, o, source)+'</div>';
  h+='</div>';
  if(connected && (!cache || (Date.now()-(cache.at||0))>12000)) orderHistoryLoad(base, o);
  return h;
}
/* @order @log @render — the History table */
function orderHistoryBody(events, base, o, source){
  var t=computeTotals(o), paid=Math.round((orderPaidTotal(o)+(o.cashRounded||0))*100)/100, cr=Math.round((o.creditApplied||0)*100)/100;    
  var dueO=Math.max(0, Math.round((t.total-cr-paid)*100)/100); paid=Math.round((paid+cr)*100)/100;
  var pcs=(pricing.wfQty(o)?pricing.wfPieces(o):orderPieces(o)), bgs=orderBags(o);
  var h='';
  var _dl=(o.lines||[]).map(function(l,ix){ if(!l||l.happyBag) return null; var pi=l.priceId?priceItem(l.priceId):null; if(!pi) return null;
    var stId=(l.detailStore!=null)?Number(l.detailStore):orderDetailStore(o); var stName=String(counterLabel(stId)).replace('Detailed in ','').trim()+(l.detailStore==null?' ~':'');
    var who=l.detailByName?esc(l.detailByName):'<span class="muted">not recorded</span>';
    var when2=l.detailAt?esc(fmtClockDT(l.detailAt)):'<span class="muted">—</span>';
    return '<tr><td>'+(ix+1)+'</td><td>'+esc(prefsM.typedName(l,pi)||pi.name)+'</td><td>'+esc(stName)+'</td><td>'+who+'</td><td>'+when2+'</td></tr>'; }).filter(Boolean).join('');
  if(_dl) h+='<div style="padding:8px 12px;border-bottom:1px solid #e3e7ea"><b style="font-size:13px">🧵 Who detailed each piece</b> <span class="muted" style="font-size:11px">(~ = station estimated · "not recorded" = detailed before who-logging began)</span><div style="overflow-x:auto"><table style="font-size:13px;margin:4px 0"><tr><th>#</th><th>Item</th><th>Station</th><th>By</th><th>When</th></tr>'+_dl+'</table></div></div>';
  if(!events.length){ h+='<p class="muted" style="padding:12px;margin:0">'+(source==='loading'?'Loading this order’s history from the hub…':'Nothing logged against this order yet.')+'</p>'; }
  else {
    h+='<div style="overflow-x:auto"><table style="font-size:13.5px;margin:0"><tr><th>Date/Time</th><th>Event</th><th>User</th><th>Station</th><th>Detail</th></tr>';
    events.forEach(function(a){ var d=a.ts?new Date(a.ts):null;
      var when=d?(d.toLocaleDateString(undefined,{month:'numeric',day:'numeric'})+' '+d.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})):'—';
      var det=String(a.detail||'').split(base).join('').replace(/^[\s·—-]+/,'').trim();
      h+='<tr><td style="white-space:nowrap">'+esc(when)+'</td><td><b>'+esc(a.type||'—')+'</b></td><td>'+esc(a.emp||'—')+'</td><td>'+esc(a.ws||'—')+'</td><td>'+esc(det||'—')+'</td></tr>'; });
    h+='<tr style="border-top:2px solid #333;font-weight:800;background:#f4f6f8"><td colspan="3">'+pcs+' piece'+(pcs!==1?'s':'')+' · '+bgs+' bag'+(bgs!==1?'s':'')+'</td><td class="right">'+money(t.total)+'</td><td class="right">'+(dueO>0?'due '+money(dueO):(paid>0?'paid':'—'))+'</td></tr>';
    h+='</table></div>';
  }
  h+='<div class="muted" style="padding:7px 12px;font-size:12px;border-top:1px solid #e3e7ea">'+
     (source==='hub'?'✓ the complete record from the hub — every step, never trimmed.'
      :source==='loading'?'showing this device’s recent log — pulling the complete record from the hub…'
      :'✓ every fact this tablet holds for it — the system keeps every step, never trimmed.')+'</div>';
  return h;
}
/* @store — a store's plain name for people */
function storeLabel(sid){ var s=storeById(Number(sid)); return (s&&s.name)?String(s.name).split('–').pop().trim():('Store '+sid); }
/* @order @store — is this order living at a different counter than the one that rang it in AND off its customer's assignment? */
function orderCrossCounter(o){ if(!o||o.rungStore==null) return false; var s=Number(o.storeId); if(!STORES.isCounter(s)) return false;
  if(orderRungStore(o)===STORES.counterOf(s)) return false;
  var c=cust(o.customerId); if(c&&Number(c.mainStore)===s) return false;
  return true; }
/* @order @store @render */
function orderStorePill(o){
    return '<p class="muted" style="margin:4px 0">🏪 '+esc(storeLabel(o.storeId))+' order'+(orderCrossCounter(o)?' <span style="background:#fde0c2;color:#8a5a12;border-radius:4px;padding:1px 6px;font-size:12px">⚠ rung in at '+esc(storeLabel(orderRungStore(o)))+' — check the store is right</span>':'')+'</p>';
}
/* @order @store @render — 🏪 Move store, outlined amber when the order is cross-counter */
function orderMoveStoreBtn(o, active){
  var h=''; if(active) h+='<button class="btn" '+(orderCrossCounter(o)?'style="border-color:#c47f17;color:#8a5a12" ':'')+'type="submit">🏪 Move store</button>'; return h;
}
/* @customer @account @render — the card's line under the name */
function custCardHead(c){
  return '<span class="muted">'+(c.isBusiness?'🏢 Business · ':'')+fmtPhone(c.phone)+(c.email?' · '+esc(c.email):'')+'<br>'+esc((storeById(c.mainStore)||{name:'—'}).name.split('–')[0].trim())+(c.isAccount?' · ACCOUNT'+(c.accountNo?' #'+esc(String(c.accountNo)):''):'')+(c.route?' · '+esc(c.route):'')+'</span>';
}
/* @money @input — a tapped chip puts its amount in the prepay box, to the cent */
function setPpAmt(v){ var e=document.getElementById('ppamt'); if(e) e.value=(Math.round(Number(v)*100)/100).toFixed(2); }
/* @money @render — the prepay box's one-tap chips */
function prepayChips(o, due){
  var c=cust(o.customerId)||{}; var half=Math.round(due*50)/100;
  return ''+


    '<div class="row" style="gap:6px;margin:2px 0 6px"><button class="chip" type="button" data-act="pp-chip" data-v="'+half+'">½ deposit '+money(half)+'</button><button class="chip" type="button" data-act="pp-chip" data-v="'+due.toFixed(2)+'">Full '+money(due)+'</button></div>';
}
/* @rack — is this a place a person can put a hand on the clothes */
function rackLocReal(loc){ var s=String(loc||'').trim();
  if(!s) return false;
  if(s==='#') return false;
  if(/^ABC:\s*$/i.test(s)) return false;
  return true; }
/* @rack @order — the ONE gate into Ready */
function markReady(o, after){ const c=cust(o.customerId);
  if(!rackLocReal(o.rackLoc)){ toast('⚠ Scan it onto the rack first — "Ready" has to say where the clothes are'); return; }
  o.status='Ready'; o.readyAt=Date.now(); o._t=hlcNow(); saveDB();
  logEvent('Rack/Ready', o.number+' @ '+(o.rackLoc||'?')+(o.rackNote?' ('+o.rackNote+')':''));
  if(!readyHold(o)) readyTextSend(o,c);
  if(typeof after==='function'){ after(o,c); return; }
  toast('✓ '+o.number+' ready · '+(o.rackLoc||'(no loc)')+(o.rackNote?' — '+o.rackNote:'')+' · 📲 '+(c?c.first:'')); go('rack');
}
/* @order @rack — ✅ Mark ready from the order screen */
function orderMarkReady(oid){ var o=order(oid); if(!o) return; if(!state.employeeId){ toast('Sign in first'); return; }
  if(!rackLocReal(o.rackLoc)) return orderReadyWhere(oid);
  markReady(o, function(){ toast('✅ '+o.number+' marked ready'); go('order',{orderId:oid}); }); }
/* @order @rack @render — "Where are these clothes?" */
function orderReadyWhere(oid){ var o=order(oid); if(!o) return;
  modal('<h2>📍 Where are these clothes?</h2>'+
    '<p style="font-size:16px;line-height:1.45;margin:.2em 0"><b>'+esc(o.number)+'</b> doesn\'t have a location yet. "Ready" has to say where they are, so nobody is ever sent to an empty spot.</p>'+
    '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:14px;flex-wrap:wrap">'+
      '<button class="back" onclick="closeModal()">Cancel</button>'+
      '<button class="btn" onclick="closeModal();rackManual(\''+oid+'\')">📍 Putting it on the rack</button>'+
      '<button class="btn green" onclick="orderReadyAtCounter(\''+oid+'\')">🧍 In my hands — selling it now ▶</button>'+
    '</div>'); }
/* @order @pickup — in someone's hands */
function orderReadyAtCounter(oid){ var o=order(oid); if(!o) return;
  o.rackLoc='AT COUNTER'; o._t=hlcNow(); closeModal();
  markReady(o, function(){ logEvent('Sold from hand', o.number+' — found, finished and sold without a rack stop · by '+(empName()||'—'));
    toast('✅ '+o.number+' ready — take payment'); go('pickup',{customerId:o.customerId}); }); }
/* @store — the counter a store belongs to */
function storeFamily(sid){ var s=storeById(Number(sid)); if(s && STORES.isRoute(s.id,s.name)) return (s.parentStore!=null?Number(s.parentStore):STORES.routeCounter); return Number(sid); }
/* @store — is this store in this station's scope */
function scopeMatch(sid){ return state.allStores || storeFamily(sid)===storeFamily(state.store); }
/* @money @order — what is still open on one order */
function orderOpenBalance(o){ return Math.max(0, Math.round((computeTotals(o).total-(o.creditApplied||0)-orderPaidTotal(o))*100)/100); }
/* @pickup @customer — the pickup search, per customer */
function pickupGroups(q, statuses, screen){
  var useStatuses=statuses;
  if(screen==='pickup' && q){ useStatuses=['Ready','Racked','Received','Detailed','In Process','Assembled','PickedUp']; }
  let list=DB.orders.filter(o=>useStatuses.includes(o.status) && scopeMatch(o.storeId));
  if(screen==='pickup') list=list.filter(function(o){ return o.status!=='PickedUp' || (['paid','waived'].indexOf(o.paymentStatus)<0 && orderOpenBalance(o)>0.004); });
  if(q){ list=list.filter(o=>{ const c=cust(o.customerId);
    return (c && custMatches(c,q)) || String(o.number||'').toLowerCase().indexOf(q.toLowerCase().trim())>=0; }); }
  if(screen==='pickup'){
    var pnpBy=Object.create(null), pnpOpen=Object.create(null), _xm=custExtraMap();
    list.forEach(function(o){ if(o.status==='PickedUp') (pnpBy[o.customerId]=pnpBy[o.customerId]||[]).push({o:o, open:orderOpenBalance(o)}); });
    Object.keys(pnpBy).forEach(function(cid){ pnpOwedRows(cust(cid), pnpBy[cid], _xm).forEach(function(r){ pnpOpen[r.o.id]=r.open; }); });
    list=list.filter(function(o){ return o.status!=='PickedUp' || (o.id in pnpOpen); });
    var byC={}, seq=[];
    list.forEach(function(o){ var cid=o.customerId; if(!byC[cid]){ byC[cid]={cid:cid, c:cust(cid), ready:0, proc:0, pnp:0, owed:0, pcs:0, paid:0}; seq.push(cid); } var g=byC[cid];
      if(['Ready','Racked'].indexOf(o.status)>=0 && !o.laterPickup){ g.ready++; if(o.paymentStatus==='paid') g.paid++;   g.pcs+=(pricing.wfQty(o)?pricing.wfPieces(o):orderPieces(o));   }
      else if(['Received','Detailed','In Process','Assembled'].indexOf(o.status)>=0){ g.proc++; }
      else if(o.status==='PickedUp'){ g.pnp++; g.owed=Math.round((g.owed+pnpOpen[o.id])*100)/100; } });
    var groups=seq.map(function(cid){ return byC[cid]; }).filter(function(g){ return g.c; });
    groups.sort(function(a,b){ var r=(b.ready>0?1:0)-(a.ready>0?1:0); if(r) return r; return String((a.c.last||'')+' '+(a.c.first||'')).toLowerCase().localeCompare(String((b.c.last||'')+' '+(b.c.first||'')).toLowerCase()); });
    return groups; }
}
/* @pickup @render — one customer's pickup summary */
function pickupGroupBits(g){
      var bits=[]; if(g.ready) bits.push('<b style="color:#1e8449">'+g.ready+' ready</b>'); if(g.paid) bits.push('<b style="color:#1e8449">✓ '+(g.paid===g.ready?'paid':g.paid+' paid')+'</b>');     if(g.proc) bits.push('<span class="muted">'+g.proc+' in process</span>'); if(g.pnp && !(g.c && custOnAccount(g.c))) bits.push('<b style="color:#c0392b">🛍 owes '+money(g.owed)+'</b>'); return bits.join(' · ');
}
/* @pickup @money @receipt — the pickup screen: what is ready, held, monthly (src/pickup/03-panel.js) */
/* @pickup — what this customer can collect right now */
function pickupReady(cid){ return DB.orders.filter(o=>o.customerId===cid && ['Ready','Racked'].includes(o.status) && !o.laterPickup); }
/* @pickup @money — the ready orders the counter is actually selling this visit */
function pickupSelected(cid){ var ex=window.__pickExcl[cid]||{}; var pre=pickupPrepayMap(cid); return pickupReady(cid).filter(function(o){ return !ex[o.id]; }).concat(pickupNotReady(cid).filter(function(o){ return !!pre[o.id]; })).concat(pickupHeld(cid).filter(function(o){ return pre[o.id]==='later' && !ex[o.id]; })); }
/* @pickup @money — the not-ready orders ticked to prepay on this visit */
function pickupPrepayMap(cid){ window.__pickPre=window.__pickPre||{}; return window.__pickPre[cid]||{}; }
/* @pickup @order — this customer's orders still being worked on, not ready to go home */
function pickupNotReady(cid){ return DB.orders.filter(o=>o.customerId===cid && ['Received','Detailed','In Process','Assembled'].includes(o.status)); }
/* @pickup @order — this customer's ready orders set aside for a later pickup, not in today's total */
function pickupHeld(cid){ return DB.orders.filter(o=>o.customerId===cid && o.laterPickup && ['Ready','Racked'].includes(o.status)); }
/* @pickup @order @log — bring a held order into this pickup, logged */
function releaseHeldPickup(oid){ var o=order(oid); if(!o) return; o.laterPickup=false; o._t=hlcNow(); saveDB(); logEvent('Held → pickup', o.number); toast('↩ '+o.number+' brought to this pickup'); go('pickup',{customerId:o.customerId}); }
/* @pickup @ar @render — the orange PNP banner when a customer not on account owes from earlier pickups */
function pickupPnpBanner(c){
  var h=''; if((c.balance||0)>0 && !custOnAccount(c)){ var _pnpCard=defaultCard(c); h+='<div style="background:#fff4e0;border:2px solid #e08a00;border-radius:8px;padding:9px;margin-top:8px;font-size:13.5px">🛍 <b>PNP — owes '+money(Math.max(0,Math.round(((c.balance||0)-heldBilled(c))*100)/100))+'</b> from a prior pickup/delivery.'+(heldBilled(c)>0.004?' <b style="color:#c0392b">'+money(heldBilled(c))+' is HELD</b> — a card charge being checked; do NOT collect it.':'')+(_pnpCard?' 💳 Card on file '+esc(payCardBrandMask(_pnpCard))+' — run it from the Collect screen.':'')+' <button class="btn green" style="padding:4px 10px;font-size:13px;margin-left:6px" onclick="go(\'arcollect\',{cid:\''+c.id+'\'})">💵 Collect ▶</button></div>'; } return h;
}
/* @pickup @account @render — the monthly-billing tender */
function pickupMonthlyHtml(c, due){ return pickupMonthlyNote(c)+pickupMonthlyBtns(c, due); }
/* @pickup @account @render */
function pickupMonthlyNote(c){
    var h=''; if(billsMonthly(c)){ var _mc=defaultCard(c);
      h+='<div style="background:#eef6ff;border:1px solid #bcd8f5;border-radius:8px;padding:10px;margin-top:12px;font-size:14px">📅 <b>Monthly billing</b> — held for '+esc(c.first||'the account')+'. Posted to their account now; '+(_mc?'card '+esc(payCardBrandMask(_mc))+' auto-charged with the monthly statement.':'<span style="color:#b5302a">no card on file — add one so the monthly run can auto-charge it.</span>')+'</div>'; } return h;
}
/* @pickup @account @card @render */
function pickupMonthlyBtns(c, due){
    var h=''; if(billsMonthly(c)){ var _mc=defaultCard(c);
      h=h+((_mc&&payActive().vault)?cardWarnHtml(_mc):'')+
        '<div class="row" style="margin-top:8px;justify-content:flex-end;flex-wrap:wrap;gap:6px"><button class="btn big" data-act="pk-pay" data-how="account" data-id="'+esc(c.id)+'">Post '+money(due)+' to ACCOUNT ▶</button>'+((_mc&&payActive().vault)?'<button class="btn green" onclick="payCardOnFileAtPickup(\''+c.id+'\',\''+_mc.id+'\','+paySurcharge(due)+')">💳 Charge now instead</button>':'')+'</div>'; } return h;
}
/* @pickup @account @card @render */
function pickupMonthlyNoCard(c){ return (billsMonthly(c) && !defaultCard(c)) ? '<div class="pk-nocard">📅 <b>Monthly billing</b> — no card on file — add one so the monthly run can auto-charge it.</div>' : ''; }
/* @pickup @owner @render — the Add discount button, shown to the owner only */
function pickupDiscountBtn(c){
    return '<div class="row" style="margin-top:8px;justify-content:flex-end">'+(isOwner()?'<button class="back" onclick="addPickupDiscount(\''+c.id+'\')">🏷️ Add discount</button>':'')+'</div>';
}
/* @pickup @split @render — the Split invoice button on a ready order with more than one piece */
function pickupSplitBtn(o, oid){
  var h=''; if((o.status==='Ready'||o.status==='Racked') && o.lines.length>1) h+='<button class="btn" style="border-color:#1f5fa8;color:#1f5fa8" onclick="pickupSplit(\''+oid+'\')" title="Customer taking only some pieces now — split the rest onto their own invoice for later">✂️ Split invoice</button>'; return h;
}
/* @pickup @render — the Held for a later pickup list, each with Pick up now */
function pickupHeldHtml(c){
  var h=''; var held=pickupHeld(c.id), _kpre=pickupPrepayMap(c.id);
  if(held.length){
    h+='<h3 style="margin-top:16px">🕒 Held for a later pickup ('+held.length+') <span class="muted" style="font-weight:400;font-size:13px">— split off earlier · not in the total</span></h3>';
    held.slice().sort((a,b)=>(a.number||'').localeCompare(b.number||'')).forEach(function(o){ var _ht=computeTotals(o).total;
      var _kb=_kpre[o.id]==='later'?'<label style="margin-right:8px;font-weight:700"><input type="checkbox" data-act="pk-keep" data-id="'+esc(o.id)+'" checked> 💵 In this payment — paid now, stays held</label>':o.paymentStatus!=='paid'?'<label style="margin-right:8px"><input type="checkbox" data-act="pk-keep" data-id="'+esc(o.id)+'"> 💵 Pay now — keep for later</label>':'<span class="pill ready" style="margin-right:8px">✓ paid</span>';
      h+='<div class="list-item" style="background:#eef4fb"><div><b>🟦 '+esc(o.number)+'</b> <span class="muted">'+esc(pricing.wfQty(o,'pcs')||(o.pieceCount+' pcs'))+' · '+money(_ht)+(o.rackLoc?' · 📍 '+esc(o.rackLoc):'')+'</span>'+(o.splitFrom?' <span style="background:#e6eefb;color:#1f5fa8;border-radius:4px;padding:1px 6px;font-size:11px">split from #'+esc(o.splitFrom)+'</span>':'')+'</div><div class="right">'+_kb+'<button class="btn" style="padding:3px 10px;font-size:12px" onclick="releaseHeldPickup(\''+o.id+'\')">↩ Pick up now</button></div></div>'; }); } return h;
}
/* @pickup @ar @render — earlier pickups taken home unpaid, with Collect */
function pickupPnpOrdersHtml(c){
  var h=''; var _pnpO=custOnAccount(c)?[]:pnpOwedRows(c, arOpenOrders(c.id));
  if(_pnpO.length){
    h+='<h3 style="margin-top:16px">🛍 PNP — picked up, not paid ('+_pnpO.length+') <span class="muted" style="font-weight:400;font-size:13px">— already went home · collect below</span></h3>';
    _pnpO.forEach(function(r){ var o=r.o;
      h+='<div class="list-item" style="background:#fff4e0"><div style="flex:1"><b>🛍 '+esc(o.number)+'</b> <span class="muted">'+esc(pricing.wfQty(o,'pcs')||((o.pieceCount||((o.lines||[]).length))+' pcs'))+' · '+(o.deliveredAt?('delivered '+fmtDate(isoLocal(new Date(o.deliveredAt)))):('picked up '+fmtDate(isoLocal(new Date(o.pickedAt||o.createdAt||Date.now())))))+(o.payMethod?' · '+esc(o.payMethod):'')+'</span></div><div style="white-space:nowrap"><b>'+money(r.open)+'</b> <button class="back" style="padding:2px 8px;margin-left:6px" onclick="go(\'order\',{orderId:\''+o.id+'\'})" title="Open this order — pieces, payments, full history">👁</button></div></div>'; });
    h+='<div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn green" onclick="go(\'arcollect\',{cid:\''+c.id+'\'})">💵 Collect '+money(Math.max(0,Math.round(((c.balance||0)-heldBilled(c))*100)/100))+' ▶</button></div>'; } return h;
}
/* @pickup @ar @money */
function pickupPnpSum(c){ if(!c || custOnAccount(c)) return null; var mine=arOpenOrders(c.id), rows=pnpOwedRows(c, mine), bal=(c.balance||0)>0, hb=heldBilled(c); if(!bal && !rows.length) return null;
  var owed=bal?Math.max(0,Math.round(((c.balance||0)-hb)*100)/100):Math.round(rows.reduce(function(t,r){ return t+r.open; },0)*100)/100;
  return { owed:owed, held:hb>0.004?Math.round(hb*100)/100:0, n:rows.length }; }
/* @money @credit @price @pickup @owner — the owner's discount at pickup, with a reason */
function addPickupDiscount(cid){ if(!ownerGate('🔒 Price changes after detailing are owner-only')) return; const ready=pickupSelected(cid); if(!ready.length) return;
  askText({title:'💰 Discount', label:'Discount amount $', value:'0', numeric:true, required:true, ok:'Next ▶'}, function(_a){
   const amt=Math.abs(Number(_a)||0); if(amt<=0){ toast('No discount applied'); return; }
   askText({title:'💰 Discount — '+money(amt), label:'Reason for discount', placeholder:'why this customer, in a few words', required:true, ok:'Apply'}, function(_r){
    const reason=String(_r||'').trim()||'Discount'; const o=ready.slice().sort((a,b)=>computeTotals(b).total-computeTotals(a).total)[0]; o.orderUpcharges=o.orderUpcharges||[]; o.orderUpcharges.push({name:'Discount',basis:'flat',amt:-amt,reason:reason}); ready.forEach(x=>{ x.creditApplied=0; x._t=hlcNow(); }); saveDB(); logEvent('Discount', o.number+' -'+money(amt)+' ('+reason+')'); go('pickup',{customerId:cid}); }); }); }
/* @pickup @split — the Split this invoice box */
function pickupSplit(oid){
  var o=order(oid); if(!o) return;
  if((o.lines||[]).length<2){ toast('Only one piece on this order — nothing to split.'); return; }
  var rows=o.lines.map(function(l,i){ var pi=l.priceId?priceItem(l.priceId):null; var nm=pi?(prefsM.typedName(l,pi)||pi.name):(l.desc||('Piece '+(i+1)));
    return '<label style="display:flex;align-items:center;gap:9px;padding:8px 9px;border:1px solid #e2e2e2;border-radius:8px;margin-bottom:6px"><input type="checkbox" id="pk'+i+'" checked><span><b>Piece '+(i+1)+'</b> · '+esc(nm)+(l.hsl?' <span class="muted" style="font-size:11px">'+esc(l.hsl)+'</span>':'')+' <span class="muted" style="font-size:12px">'+money(lineTotal(l))+'</span></span></label>';
  }).join('');
  modal('<h2>✂️ Split this invoice for pickup</h2>'+
    '<p class="muted">Checked = <b>taking &amp; paying now</b>. <b>Uncheck</b> the pieces the customer is <b>leaving to pick up later</b> — those move to their own ready invoice, held out of today\'s total. — '+esc(o.number)+'</p>'+
    rows+
    '<div class="row" style="justify-content:flex-end;margin-top:12px;gap:8px"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="pickupSplitDo(\''+o.id+'\')">✂️ Split ▶</button></div>');
}
/* @pickup @split @log — the unticked pieces go to their own ready ticket held for later */
function pickupSplitDo(oid){
  var o=order(oid); if(!o) return;
  var takeIdx=[]; o.lines.forEach(function(l,i){ var b=document.getElementById('pk'+i); if(b&&b.checked) takeIdx.push(i); });
  if(!takeIdx.length){ toast('Check at least one piece the customer is taking now'); return; }
  if(takeIdx.length>=o.lines.length){ toast('All pieces checked — nothing to hold. Just take the whole order.'); return; }
  var leftIdx=[]; o.lines.forEach(function(l,i){ if(takeIdx.indexOf(i)<0) leftIdx.push(i); });
  var moved=leftIdx.map(function(i){return o.lines[i];});
  moved.forEach(function(l){ l.bag=null; });
  var num=genOrderNumber(o.storeId);
  var child={id:uid(),number:num,customerId:o.customerId,storeId:o.storeId,status:(o.status==='Racked'?'Racked':'Ready'),kind:o.kind,fulfill:o.fulfill,pieceCount:moved.length,quickCount:0,pressType:o.pressType||'',promise:isoLocal(new Date()),comments:'Held for a later pickup — split from #'+o.number,orderUpcharges:[],splits:[],paymentStatus:'unpaid',rackLoc:o.rackLoc||'',rush:false,alterations:false,createdAt:Date.now(),lines:moved,splitFrom:o.number,laterPickup:true,asmComplete:true,asmAt:o.asmAt||Date.now()};
  leftIdx.slice().sort(function(a,b){return b-a;}).forEach(function(i){ o.lines.splice(i,1); });
  o.pieceCount=o.lines.length; o._t=hlcNow();
  rebuildSplits(o);
  o.splitTo=(o.splitTo||[]).concat(num);
  DB.orders.push(child);
  saveDB();
  logEvent('Pickup split', o.number+' → taking '+takeIdx.length+'pc now; held '+moved.length+'pc as '+num+' for later');
  var _pc=cust(o.customerId)||{};
  try{ printBagInvoice(child,null,{noHB:true}); }catch(e){}
  try{ printBagInvoice(o,null,{noHB:true}); }catch(e){}
  closeModal();
  toast('✂️ Held '+moved.length+' piece'+(moved.length>1?'s':'')+' as '+num+' for later — now ring up the '+takeIdx.length+' being taken.');
  go('pickup',{customerId:o.customerId});
}
/* @pickup @receipt @render — the screen after money is taken */
function pickupPaidHtml(method, totalDue, nums, txn, __cm, __sc, creditUsed, rec, cashRnd, qkc, later){
  return ('<div style="text-align:center"><div style="font-size:40px">✅</div><h2>'+(method==='Account'?'Posted to account':method==='Store credit'?'Paid by store credit':(method==='Prepaid'&&!(totalDue>0))?'Handed over — already paid':'Paid '+money(totalDue))+(later?' — to be picked up':'')+'</h2>'+(later?'<p class="pk-later-paid" style="margin:0 0 4px;font-weight:700">💳 '+esc(later)+' — nothing was handed over: the clothes stay where they hang and read paid. Whoever picks them up gets “Complete — already paid”.</p>':'')+'<p class="muted">'+esc(nums.join(', '))+' · '+method+(txn?(/check/i.test(method)?' · check #'+txn:' · txn '+txn):'')+(__cm&&__cm.last4?' · '+(__cm.brand||'Card')+' ····'+__cm.last4:'')+(__sc>0?' · +fee '+money(__sc):'')+(creditUsed?' · credit '+money(creditUsed):'')+'</p>'+(cashRnd?'<p class="pk-round" style="margin:0;font-weight:700">🪙 Cash rounding '+(cashRnd<0?'−':'+')+money(Math.abs(cashRnd))+' <span class="muted" style="font-weight:400">(the Common Cents Act — '+money(Math.round((totalDue-cashRnd)*100)/100)+' owed, '+money(totalDue)+' in cash)</span></p>':'')+'</div>'+
    ((method==='Cash'&&window.__cashChange!=null)?'<div style="text-align:center;margin:2px 0 8px"><span style="font-size:30px;font-weight:800;color:#2e8b57">'+moneyM.changeWords(Math.round(window.__cashChange*100),Math.round((window.__cashGot||0)*100))+'</span><br><span class="muted">cash '+money(window.__cashGot)+' · paid '+money(totalDue)+'</span></div>':'')+
    logoHdr()+
    '<div class="receipt">'+esc(rec)+'</div>'+
    '<div class="row mid"><button class="btn" id="pkPrint" onclick="pickupPrintReceipt()">🖨 Print receipt <span style="opacity:.8;font-size:11px">F9</span></button>'+pickupQuickBtn(qkc)+'<button class="btn green big" id="pkDone" onclick="pickupFinish()">✓ Continue <span style="opacity:.8;font-size:11px">F12</span></button></div>');

}
/* @pickup @ar @render — the Released, NOT paid screen */
function unpaidReleasedHtml(nums, totalOwed, _own, rec, qkc){
  return ('<div style="text-align:center"><div style="font-size:40px">⚠</div><h2>Released — NOT paid</h2><p class="muted">'+esc(nums.join(', '))+' · <b>'+money(totalOwed)+' owed</b> (added to balance)<br>'+(_own?'released by the owner':'the owner will review this release')+'</p></div>'+
    logoHdr()+
    '<div class="receipt">'+esc(rec)+'</div>'+
    '<div class="row mid"><button class="btn green" onclick="pickupPrintReceipt()">🖨 Print invoice</button>'+pickupQuickBtn(qkc)+'<button class="btn" onclick="pickupFinish()">Done</button></div>');
}
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @pickup @quick @render */
function pickupQuickBtn(c){ if(!c||!c.id) return ''; var nm=String(c.first||'').trim()||custName(c); return '<button class="btn" id="pkQuick" onclick="pickupQuick('+jsArg(c.id)+')">🧾 Quick drop-off'+(nm?' for '+esc(nm):'')+'</button>'; }
/* @pickup @quick @nav */
function pickupQuick(cid){ if(window.__pkKeys){ try{ document.removeEventListener('keydown',window.__pkKeys,true); }catch(e){} window.__pkKeys=null; } closeModal(); go('quickform',{cid:cid}); }
/* @money @receipt @render — the screen after a prepayment or deposit */
function prepayPaidHtml(oid, amt, method, txn, openNow, o, cashRnd){
  return ('<div style="text-align:center"><div style="font-size:40px">✅</div><h2>'+(openNow<=0?'Prepaid':'Deposit')+' '+money(amt)+'</h2><p class="muted">'+esc(o.number)+' · '+esc(method)+(txn?' · '+esc(txn):'')+(openNow>0?' · balance '+money(openNow)+' at pickup':' · picked up later')+'</p>'+(cashRnd?'<p class="muted pk-round">🪙 Cash rounding '+(cashRnd<0?'−':'+')+money(Math.abs(cashRnd))+' — owed '+money(amt-cashRnd)+'; the Common Cents Act rounds cash to the nickel</p>':'')+'</div>'+logoHdr()+'<div class="receipt">'+esc(window.__rcptText)+'</div>'+
    '<div class="row mid"><button class="btn green" onclick="pickupPrintReceipt()">🖨 Print receipt</button><button class="btn" onclick="closeModal();go(\'order\',{orderId:\''+oid+'\'})">Done</button></div>');
}
/* @receipt @print @pickup — print the receipt the screen is showing, only when asked */
function pickupPrintReceipt(){ try{ printText(window.__rcptText,window.__rcptDoc,window.__rcptStore,window.__rcptRack); }catch(e){ toast('Could not print the receipt'); } }
/* @pickup @nav — leave the paid screen */
function pickupFinish(){ if(window.__pkKeys){ try{ document.removeEventListener('keydown',window.__pkKeys,true); }catch(e){} window.__pkKeys=null; } closeModal(); go('home'); }
/* @pickup @receipt — the invoices for orders released unpaid, kept ready for Print */
function unpaidInvoicesText(ready, c){
  var rec=ready.map(function(o){ return receiptText(o,c,null); }).join('\n\n- - - - - - - - - - - -\n\n'); rcptStash(rec,'receipt',(ready[0]?ready[0].storeId:null),''); return rec;
}
/* @money @receipt — a prepaid order's receipt kept ready for Print */
function prepayStash(o, c, cashRnd, paid){
  var t=receiptText(o,c,null);
  if(cashRnd){ var L=t.split('\n'), rule=L.filter(function(x){ return /^=+$/.test(x); })[0]||'', W=rule.length||32, at=-1, pd=function(l,r){ return l+' '.repeat(Math.max(1,W-l.length-r.length))+r; }, add=[pd('Cash rounding',(cashRnd<0?'-':'+')+money(Math.abs(cashRnd))), pd('PAID CASH',money(paid))];
    L.forEach(function(x,i){ if(/^\s*(BAG )?TOTAL\b/.test(x)) at=i; }); if(at>=0) L.splice.apply(L,[at+1,0].concat(add)); else L=L.concat(add); t=L.join('\n'); }
  rcptStash(t,'receipt',o.storeId||null,'');
}
/* @money @card — every payment a customer made, order-linked or not, newest first */
function payAllFor(cid){
  return (DB.payments||[]).filter(function(p){
    if(!p) return false;
    if(p.customerId===cid) return true;
    var o=p.orderId?order(p.orderId):null;
    return !!(o && o.customerId===cid);
  }).slice().sort(function(a,b){ return ((b.date||b.ts||0)-(a.date||a.ts||0)); });
}
/* @money @collections @refund — credit, reversing a payment, and closing what was owed (src/pickup/04-credit-and-reversal.js) */
/* @money @refund — how much of a payment has been reversed, from the ledger */
function payReversedAmt(pid){
  return Math.round((DB.ledger||[]).filter(function(l){ return l && l.reversalOf===pid; })
    .reduce(function(t,l){ return t+Math.abs(+l.amount||0); },0)*100)/100;
}
/* @money @refund — has a payment been reversed in full */
function payIsReversed(pid, amt){ return payReversedAmt(pid) >= (Math.round((+amt||0)*100)/100) - 0.005; }
/* @money @ar — what a customer owes according to the append-only ledger */
function ledgerNet(cid){
  return Math.round((DB.ledger||[]).filter(function(l){ return l && l.customerId===cid; })
    .reduce(function(t,l){
      var a=+l.amount||0, ty=String(l.type||'').toLowerCase();
      return t + ((ty==='credit'||ty==='payment'||ty==='writeoff'||ty==='write-off') ? -a : a);
    },0)*100)/100;
}
/* @credit @customer @render — the customer's store credit */
function custCreditHtml(c){
  if(!c) return '';
  var purse=Math.round((+c.credit||0)*100)/100;
  var marked=0, on=[];
  (DB.orders||[]).forEach(function(o){
    if(!o || o.customerId!==c.id) return;
    if(o.status==='Void'||o.voided) return;
    var ca=Math.round((+o.creditApplied||0)*100)/100;
    if(ca>0.004 && !o.creditConsumed){ marked=Math.round((marked+ca)*100)/100; on.push(o.number+' '+money(ca)); }
  });
  var free=Math.round((purse-marked)*100)/100;
  if(purse<=0.004 && marked<=0.004) return '';
  var h='<div class="panel" style="background:#eef7f0;border-left:4px solid #2e8b57">';
  h+='<div class="row between"><b>💰 Store credit we hold for them</b><b style="font-size:18px">'+money(purse)+'</b></div>';
  if(marked>0.004){
    h+='<div class="muted" style="margin-top:4px">'+money(marked)+' is already attached to '+esc(on.join(' \u00b7 '))+
       ' \u2014 it comes off at checkout, so nothing is charged for that.</div>';
    h+='<div class="muted">'+money(free<0?0:free)+' is free to spend on anything else.</div>';
  }
  if(marked>purse+0.004){
    h+='<div style="color:#c0392b;margin-top:4px"><b>\u26a0\ufe0f More is attached to orders ('+money(marked)+
       ') than the purse holds ('+money(purse)+').</b> The difference is being given away rather than paid from their own money.</div>';
  }
  h+='<p class="help" style="margin:6px 0 0">Credit is not the same as their balance. The balance is what they owe us and comes from the ledger; this is money of theirs we are holding.</p>';
  h+='</div>';
  return h;
}
/* @money @refund @owner — every payment a customer made, order-linked or not, which is the only way an account collection can be reversed at all */
function payPortal(cid){
  var c=cust(cid); if(!c){ toast('Customer not found'); return; }
  if(!isOwner()){ toast('🔒 Owners only'); return; }
  var list=payAllFor(cid);
  var h='<h2>💳 Payments — '+esc(((c.first||'')+' '+(c.last||'')).trim())+'</h2>';
  h+='<div class="panel"><div class="row between"><span class="muted">'+list.length+' payment'+(list.length===1?'':'s')+' on record</span>'+
     '<span class="muted">balance '+money(c.balance||0)+' · ledger says '+money(ledgerNet(cid))+
     (Math.abs((c.balance||0)-ledgerNet(cid))>0.005?' <b style="color:#c0392b">(they disagree)</b>':'')+'</span></div></div>';
  h+=custCreditHtml(c);
  if(!list.length){ h+='<div class="panel"><p class="muted">No payments on record yet.</p></div>'+rowClose(); modal(h); return; }
  h+='<div class="panel">';
  list.forEach(function(p){
    var o=p.orderId?order(p.orderId):null;
    var done=payIsReversed(p.id,p.amount);
    var ref=p.ref||p.txn||'';
    h+='<div class="list-item" style="padding:7px 8px"><div style="flex:1;min-width:0">'+
      '<b>'+money(p.amount)+'</b> <span class="muted">'+esc(p.method||'—')+'</span>'+
      (done?' <span class="pill" style="background:#6b7a8c;color:#fff">reversed</span>':'')+
      '<br><span class="muted" style="font-size:12px">'+
        (p.date||p.ts?new Date(p.date||p.ts).toLocaleString([], {month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'}):'—')+
        ' · '+(o?esc(o.number)+' <span class="pill">'+esc(o.status)+'</span>':'<b>no order — account payment</b>')+
        (ref?' · ref '+esc(ref):'')+(p.by?' · '+esc(p.by):'')+'</span></div>'+
      '<div style="text-align:right;white-space:nowrap">'+
      (done?'<span class="muted" style="font-size:12px">'+money(payReversedAmt(p.id))+' back</span>'
           :((ref&&isOwner())?'<button class="back" onclick="payReverseAsk(\''+cid+'\',\''+p.id+'\')">↩ Reverse…</button>'
                :'<span class="muted" style="font-size:12px">'+(ref?'':'no reference — reverse on the terminal')+'</span>'))+
      '</div></div>';
  });
  h+='</div>';
  h+='<div class="panel"><p class="help">Reversing one payment does <b>not</b> change the order — it stays sold and picked up, because it was. The original payment is never edited or deleted; a reversing entry is added beside it and the balance is recalculated from the ledger.</p></div>';
  h+=rowClose();
  modal(h);
}
/* @money @card @refund — the owner's ask before reversing a payment through its transaction */
function payReverseAsk(cid, pid){
  var c=cust(cid), p=(DB.payments||[]).find(function(x){ return x.id===pid; });
  if(!c||!p) return;
  if(!isOwner()){ toast('Owners only'); return; }
  var ref=p.ref||p.txn||''; if(!ref){ toast('No transaction reference to reverse'); return; }
  var st=(p.storeId!=null?p.storeId:(c.mainStore!=null?c.mainStore:homeStore()));
  modal('<h2>💳↩ Reverse '+money(p.amount)+'</h2>'+_payWaitHtml('Asking the processor whether this has settled yet'));
  payInquire(ref, st).then(function(q){
    var canVoid=!!(q&&q.canVoid), known=!!(q&&q.ok);
    var o=p.orderId?order(p.orderId):null;
    var netNow=ledgerNet(cid), netAfter=Math.round((netNow+(+p.amount||0))*100)/100;
    var h='<h2>💳↩ Reverse '+money(p.amount)+'</h2>';
    h+='<div class="panel"><div style="font-size:15px"><b>'+(canVoid?'VOID':'REFUND')+'</b> — '+
      (canVoid?'this has not settled yet, so it can be cancelled outright: no processing fee, and it never appears on their statement.'
             :'this has already settled, so it must be refunded — a second transaction that will show on their statement in a few days.')+
      (known?'':' <b>The processor did not answer</b>, so this will be attempted as a refund, which always works.')+'</div></div>';
    h+='<div class="panel"><div class="muted" style="font-size:13px">'+
      esc(((c.first||'')+' '+(c.last||'')).trim())+' · '+esc(p.method||'')+' · ref '+esc(ref)+'<br>'+
      (o?'Order '+esc(o.number)+' stays <b>'+esc(o.status)+'</b> and stays paid — only the money comes back.'
        :'This payment is not attached to an order, so no order changes.')+'</div></div>';
    h+='<div class="panel"><div style="font-weight:700;margin-bottom:3px">What will change</div>'+
      '<div class="muted" style="font-size:13px">Ledger: '+money(netNow)+' → <b>'+money(netAfter)+'</b><br>'+
      'Balance: '+money(c.balance||0)+' → <b>'+money(Math.max(0,netAfter))+'</b> (recalculated from the ledger)<br>'+
      'The original payment stays on file, with a reversing entry beside it.</div></div>';
    h+='<div class="row between"><button class="back" onclick="closeModal()">Cancel</button>'+
      '<button class="btn danger" onclick="payReverseGo(\''+cid+'\',\''+pid+'\','+(canVoid?'true':'false')+')">'+
      (canVoid?'↩ Void it':'↩ Refund it')+'</button></div>';
    modal(h);
  });
}
/* @money @refund @owner — actually reverses one payment, owner PIN required */
function payReverseRun(cid, pid, asVoid){
  var e=empByPin(val('pin'),{logLabel:'wrong PIN at a payment reversal'});
  if(!e||e.role!=='owner'){ toast('Owner PIN required'); return; }
  var c=cust(cid), p=(DB.payments||[]).find(function(x){ return x.id===pid; });
  if(!c||!p){ closeModal(); return; }
  var ref=p.ref||p.txn||'', amt=Math.round((+p.amount||0)*100)/100;
  var st=(p.storeId!=null?p.storeId:(c.mainStore!=null?c.mainStore:homeStore()));
  modal('<h2>💳↩ '+(asVoid?'Voiding':'Refunding')+' '+money(amt)+'</h2>'+_payWaitHtml('Sending it to the processor'));
  (asVoid?payVoidTxn(ref,st):payRefund(ref,Math.round(amt*100),{store:st})).then(function(res){
    if(!res||res.status!=='approved'){
      var msg=(res&&(res.message||res.status))||'no answer';
      try{ logEvent('Payment reversal FAILED', ((c.first||'')+' '+(c.last||'')).trim()+' · '+money(amt)+' · '+(asVoid?'void':'refund')+' · ref '+ref+' · '+msg); saveDB(); }catch(_e){}
      var _notSettled=/not\s*settled|unsettled|queued/i.test(msg);
      var _alreadySettled=/already\s*settled|settled/i.test(msg) && !_notSettled;
      var _other='';
      if(!asVoid && _notSettled) _other='<div class="row mid" style="margin-top:8px"><button class="btn green" onclick="payReverseGo(\''+cid+'\',\''+pid+'\',true)">↩ Void it instead</button></div>'+
        '<p class="muted" style="font-size:13px">It has not settled yet, so a void is the right one — and better: no fee, and it never reaches their statement.</p>';
      else if(asVoid && _alreadySettled) _other='<div class="row mid" style="margin-top:8px"><button class="btn green" onclick="payReverseGo(\''+cid+'\',\''+pid+'\',false)">↩ Refund it instead</button></div>'+
        '<p class="muted" style="font-size:13px">The batch has already settled, so it has to be a refund.</p>';
      modal('<h2>💳↩ Not reversed</h2><div class="panel"><p><b>The processor refused it:</b> '+esc(msg)+'</p>'+
        '<p class="muted">Nothing changed here — no money moved.</p>'+_other+'</div>'+rowClose());
      return;
    }
    DB.ledger=DB.ledger||[];
    DB.ledger.push({ id:uid(), customerId:cid, orderId:p.orderId||null, type:'charge', amount:amt, date:Date.now(),
      reversalOf:pid, note:(asVoid?'Voided — ':'Refunded — ')+(p.method||'card')+' · ref '+(res.ref||res.retref||ref),
      by:(e.name||'—'), _t:hlcNow() });
    payRow({ orderId:p.orderId||null, customerId:cid, amount:-amt, method:(p.method||'Card')+(asVoid?' void':' refund'),
      storeId:st, reversalOf:pid, by:(e.name||'—') }, res, null);
    var before=c.balance||0, net=ledgerNet(cid);
    c.balance=Math.max(0, net); arStamp(c);
    logEvent((asVoid?'Payment VOIDED':'Payment REFUNDED'),
      ((c.first||'')+' '+(c.last||'')).trim()+' · '+money(amt)+' · '+(p.method||'card')+' · original ref '+ref+
      ' · new ref '+((res.ref||res.retref)||'—')+' · balance '+money(before)+' → '+money(c.balance)+
      ' · the order was not changed · by '+(e.name||'—'));
    saveDB();
    modal('<div style="text-align:center"><div style="font-size:42px">✅</div><h2>'+(asVoid?'Voided':'Refunded')+' '+money(amt)+'</h2>'+
      '<p class="muted">'+esc(((c.first||'')+' '+(c.last||'')).trim())+' · balance '+money(c.balance)+
      (asVoid?'<br>It never reaches their statement.':'<br>It shows on their statement in a few days.')+'</p></div>'+
      '<div class="row mid"><button class="btn" onclick="payPortal(\''+cid+'\')">See their payments</button>'+
      '<button class="back" onclick="closeModal()">Done</button></div>');
  });
}
/* @money @owner @render — the Payments and reversals button on a customer, owner only */
function payPortalBtn(cid){
  var h=''; if(isOwner()) h+='<div style="margin-top:10px"><button class="btn" onclick="payPortal(\''+cid+'\')">💳 Payments &amp; reversals ('+payAllFor(cid).length+')</button></div>'; return h;
}
var COLLECT_REASON={'card-declined':'💳 Card declined','deferred':'🛍 PNP — picked up, not paid','link-sent':'🔗 Card link sent','account':'🧾 On account','no-card':'💳 No card on file','not-charged':'💳 Card not charged','card-unconfirmed':'⚠️ Card answer lost — HELD, do NOT collect'};
/* @permission @collections — who may settle money owed */
function canClearCollection(){ return isOwner()||can('reports')||can('drawer'); }
/* @money @collections — the chase list that is still open */
function openCollections(){ return (DB.collections||[]).filter(function(x){ return x && x.status==='open'; }); }
/* @money @collections — the total still owed across the open chase records */
function openCollectionsTotal(){ var all=collectionOwedAll(openCollections()); return Math.round(openCollections().reduce(function(s,x){ return s+(x.reason==='card-unconfirmed'?0:(all[x.id]||0)); },0)*100)/100; }
/* @money @collections — close a chase record once the money is in—the one place that decides a debt is finished */
function collectionClose(rec,status,how,ts){ if(!rec) return; var now=ts||Date.now(); rec.status=status; rec.clearedBy=empName()||'—'; rec.clearedAt=now; rec.clearedHow=how; rec._t=now; }
/* @money @collections @render — the Needs collection list, newest first, or everyone paid up */
function collectionsInboxHtml(){ var list=openCollections().sort(function(a,b){ return (b.ts||0)-(a.ts||0); });
  if(!list.length) return '<div style="font-weight:700;margin-bottom:4px">💳 Needs collection</div><p class="muted">✓ Everyone\'s paid up — nothing to collect.</p>';
  var COL_CAP=4, _colAll=discOpen('colsall'), _alloc=collectionOwedAll(list);
  var _shown=_colAll?list:list.slice(0,COL_CAP), _colHid=list.length-_shown.length;
  var html='<div style="font-weight:700;margin-bottom:6px;color:#b5302a">💳 Needs collection ('+list.length+') · '+money(openCollectionsTotal())+'</div>';
  _shown.forEach(function(x){
    var _own=collectionHeldCap(x)>0.004?(_alloc[x.id]||0):collectionOwedNow(x), _rec=Math.round((x.amount||0)*100)/100, _done=_own<=0.004, _waits=_done && collectionHeldCap(x)>0.004;
    var _c=cust(x.customerId), _payer=_c?billCust(_c):null;
    var _via=(_payer && _c && _payer.id!==_c.id) ? ' · billed to <b>'+esc(custName(_payer))+'</b>' : '';
    var _held=x.reason==='card-unconfirmed';
    html+='<div class="list-item" style="align-items:flex-start'+(_done&&!_held?';opacity:.72':'')+(_held?';background:#fff4e0':'')+'"><div style="flex:1;cursor:pointer" onclick="'+(x.customerId?'customerCard(\''+x.customerId+'\')':'')+'">'+
      '<div style="font-weight:700">'+esc(x.customerName||'—')+' <span class="muted" style="font-weight:400;font-size:12px">'+fmtPhone(x.phone||'')+'</span></div>'+
      '<div>'+esc(x.orderNumber||'')+' · '+(x.pieces||0)+' pc · '+
        (_held ? '<b>'+money(_rec)+'</b> <span style="background:#fdeaea;color:#c0392b;border-radius:4px;padding:1px 6px;font-weight:700">HELD — do NOT collect</span>' : _waits ? '<b>'+money(_rec)+'</b> <span style="background:#fff4e0;color:#8a5a12;border-radius:4px;padding:1px 6px;font-weight:700">waits — the rest of the balance is a card charge being checked</span>' : _done ? '<span style="background:#e6f4ea;color:#1e7c3a;border-radius:4px;padding:1px 6px;font-weight:700">✓ already paid</span>'
               : '<b>'+money(_own)+'</b>'+(_own<_rec-0.004?' <span class="muted" style="font-size:12px">of '+money(_rec)+' — the rest came in already</span>':''))+
        _via+'</div>'+
      '<div class="muted" style="font-size:12px">'+(COLLECT_REASON[x.reason]||esc(x.reason||''))+' · '+new Date(x.ts).toLocaleDateString(undefined,{month:'numeric',day:'numeric'})+(x.detail?' · '+esc(x.detail):'')+'</div></div>'+
      '<div style="white-space:nowrap">'+(_held ? ((x.cpOrder && cpPaymentsOf(x.cpOrder).length && canClearCollection()) ? '<button class="btn green" onclick="heldAlreadyClose(\''+x.id+'\')">✓ already on the books — close it</button> ' : '')+'<button class="btn" style="background:#e08a00;color:#fff" onclick="collectionResolve(\''+x.id+'\')">🔎 Look it up ▸</button>' : canClearCollection()
        ? (_waits ? '<span class="muted" style="font-size:11px">waits for the held charge</span>' : _done ? '<button class="btn" onclick="collectionClearSettled(\''+x.id+'\')">✓ Clear it</button>'
                 : '<button class="btn green" onclick="collectionResolve(\''+x.id+'\')">💵 Collect '+money(_own)+' ▸</button>')
        : '<span class="muted" style="font-size:11px">manager settles</span>')+'</div></div>'; });
  if(_colHid>0) html+='<div style="cursor:pointer;user-select:none;padding:7px 2px;font-weight:600;font-size:13.5px" onclick="discToggle(\'colsall\')">▸ show '+_colHid+' more · '+money(_colHid?Math.round(list.slice(COL_CAP).reduce(function(s,x){return s+(_alloc[x.id]||0);},0)*100)/100:0)+'</div>';
  else if(_colAll && list.length>COL_CAP) html+='<div style="cursor:pointer;user-select:none;padding:7px 2px;font-weight:600;font-size:13.5px" onclick="discToggle(\'colsall\')">▾ show fewer</div>';
  return html; }
/* @money @collections @log — close a chase record already paid elsewhere */
function collectionClearSettled(id){ if(!canClearCollection()){ denyMsg(); return; }
  var rec=(DB.collections||[]).find(function(x){ return x.id===id; });
  if(!rec || rec.status!=='open'){ toast('Already handled'); return; }
  if(rec.reason==='card-unconfirmed'){ toast('⚠ This card answer is HELD — look it up first; it is never cleared by hand'); return; }
  var owed=collectionOwedNow(rec);
  if(owed>0.004){ toast('⚠ Still owes '+money(owed)+' — use Collect, not Clear'); return; }
  if(collectionHeldCap(rec)>0.004){ toast('⚠ Nothing to collect on this now — the rest of '+(rec.customerName||'this customer')+'’s balance is a card charge being checked (HELD). It stays on the list, and is owed again if that charge was not taken.'); return; }
  collectionClose(rec,'collected','Already collected elsewhere — cleared from the report');
  logEvent('Collection cleared', (rec.orderNumber||'')+' · '+(rec.customerName||'')+' · '+money(rec.amount)+
    ' was already collected by another route; the chase record is closed · by '+(empName()||'—'));
  saveDB(); toast('✓ Cleared — it was already paid');
  if(state.screen==='messages') go('messages'); else render(); }
/* @money @collections — the Collect box for a chase record */
function collectionResolve(id){ if(!canClearCollection()){ denyMsg(); return; }
  var rec=(DB.collections||[]).find(function(x){ return x.id===id; }); if(!rec||rec.status!=='open'){ toast('Already handled'); return; }
  if(rec.reason==='card-unconfirmed'){ heldBox(rec); return; }
  var c=cust(rec.customerId); var card=defaultCard(c); var owedNow=collectionOwedNow(rec);
  if(owedNow<=0.004 && collectionHeldCap(rec)>0.004){ toast('⚠ Nothing to collect on this now — the rest of '+(rec.customerName||'this customer')+'’s balance is a card charge being checked (HELD). It stays on the list, and is owed again if that charge was not taken.'); return; }
  modal('<h2>💳 Collect '+money(owedNow)+'</h2><p class="help">'+esc(rec.customerName||'')+' · '+esc(rec.orderNumber||'')+' · '+(rec.pieces||0)+' pc — how was it collected?</p>'+
    (owedNow<Math.round((rec.amount||0)*100)/100-0.004?'<p class="help">Recorded at '+money(rec.amount)+' — '+money(Math.round((rec.amount-owedNow)*100)/100)+' was already collected elsewhere; only the rest is due.</p>':'')+
    ((card&&card.token)?cardWarnHtml(card):'')+
    '<div class="col">'+
    '<button class="btn green" onclick="collectionDo(\''+id+'\',\'Cash\')">💵 Cash</button>'+
    '<button class="btn green" onclick="collectionDo(\''+id+'\',\'Check\')">🧾 Check</button>'+
    ((card&&card.token)?'<button class="btn" onclick="collectionDo(\''+id+'\',\'Card\')">💳 Charge card on file '+esc(payCardBrandMask(card))+'</button>':'')+
    (isOwner()?'<button class="back" onclick="collectionDo(\''+id+'\',\'Waive\')">🚫 Write off (owner)</button>':'')+
    '</div><div class="row end"><button class="back" onclick="closeModal()">Cancel</button></div>'); }
/* @money @collections — settle a chase record */
function collectionSettle(rec,c,o,how,payLabel,res,card){
  if(rec.status!=='open'){ closeModal(); return; }
  if(rec.reason==='card-unconfirmed' && !(res && res.heldSettle)){ closeModal(); toast('⚠ HELD — the card’s answer was lost and it may have been charged. Nothing was collected: look it up first.'); return; }
  var amt=rec.amount||0;
  var billed=!o || (DB.ledger||[]).some(function(e){ return e.orderId===o.id && e.type==='charge'; });
  if(rec.reason==='card-unconfirmed' && how==='Card' && collectionHeldBooked(rec,o,res,amt)) return;
  if(c && billed) recordAccountPayment(c, amt, {ledgerType:'credit', note:(how==='Waive'?'Written off — ':'Collected — ')+payLabel, method:payLabel, orderId:(o&&o.id)||null, flag:'collected', storeId:rec.storeId||homeStore(), res:res, card:card, pushPayment:(how!=='Waive')});
  else if(how!=='Waive'){ payRow({orderId:(o&&o.id)||null,customerId:(c&&c.id)||'',amount:amt,method:payLabel,storeId:rec.storeId||homeStore(),collected:true},res,card); }
  if(how!=='Waive'){ if(o){ o.paymentStatus='paid'; o.payMethod=payLabel; o._t=hlcNow(); } }
  else if(o){ o.paymentStatus='waived'; o.payMethod='Written off'; o._t=hlcNow(); }
  collectionClose(rec,'collected',(how==='Waive'?'Waived':payLabel));
  logEvent('Collection settled', (rec.orderNumber||'')+' · '+money(amt)+' · '+(how==='Waive'?'WRITTEN OFF':payLabel)+' · by '+(empName()||'—'));
  saveDB(); closeModal(); toast(how==='Waive'?'✓ Written off':'✓ Collected '+money(amt)+' · '+payLabel); if(state.screen==='messages') go('messages'); }
/* @money @card @pickup — a card that gave no answer, pay-later customers, and the receipt (src/pickup/05-hold-and-receipt.js) */
/* @money @collections @card */
function collectionHeldBooked(rec,o,res,amt){ var cpo=String((res&&res.orderid)||''), had=cpo?cpPaymentsOf(cpo):[];
  var onOrder=function(p){ return !!o && (p.orderId===o.id || (p.rows||[]).some(function(w){ return w.orderId===o.id; })); }, bare=function(p){ return !p.orderId && !(p.rows||[]).some(function(w){ return !!w.orderId; }) && !p.voided && !p.refunded; };
  if(had.length && !(o && had.every(bare))){ collectionClose(rec,'collected','Card — already on the books (CardPointe order '+cpo+')'); logEvent('Collection settled', (rec.orderNumber||'')+' · '+money(amt)+' · CardPointe order '+cpo+' is already on the books'+(had.some(onOrder)||!o?'':' (not for this order — check it)')+' — closed, nothing booked again · by '+(empName()||'—')); saveDB(); closeModal(); toast('✓ CardPointe order '+cpo+' is already on the books — closed, nothing booked again'); if(state.screen==='messages') go('messages'); return true; }
  var c=cust(rec.customerId), p=c?(billCust(c)||c):null, bal=p?Math.max(0,Math.round((p.balance||0)*100)/100):0, billed=!o || (DB.ledger||[]).some(function(e){ return e.orderId===o.id && e.type==='charge'; });
  if(!had.length && p && billed && bal<Math.round((amt||0)*100)/100-0.004) heldAlarm({cid:p.id, title:'⚠ CARD TOOK MORE THAN IS OWED', detail:(custName(p)+' · the card took '+money(amt)+' (CardPointe order '+cpo+') for '+(rec.orderNumber||'a held chase record')+', but the balance held only '+money(bal)+' — '+money(Math.round((amt-bal)*100)/100)+' of it '+((res&&res.suggest1056)?'is SUGGESTED to the owner as the customer\'s store credit (🎟 Admin → Customers → Store credit suggested) in a manager\'s settle — it waits for the owner\'s approval; nothing is given until then':'is given to the customer as store credit (🎟) in the owner\'s settle')+': do NOT give it again'+((res&&res.suggest1056)?'.':'; a card refund only if the owner chooses.')).slice(0,600)});    
  return false; }
/* @money @collections @drawer — settle a chase record by a chosen method */
function collectionDo(id,how){ var rec=(DB.collections||[]).find(function(x){ return x.id===id; }); if(!rec||rec.status!=='open'){ closeModal(); return; }
  if(rec.reason==='card-unconfirmed'){ closeModal(); toast('⚠ HELD — the card\u2019s answer was lost and it may have been charged. Nothing was collected: look it up first.'); return; }
  if(how==='Waive' && !ownerGate('🔒 Write-offs are OWNER-only — money is either paid or cleared by the owner')) return;
  var c=cust(rec.customerId); var o=rec.orderId?order(rec.orderId):null;
  if(c && creditToDebts(c)>0){ saveDB(); if(rec.status!=='open'){ closeModal(); toast('✓ Paid from store credit — nothing charged'); if(state.screen==='messages') go('messages'); return; } }
  if(how!=='Waive' && !requireDrawer()) return;
  var _chg=collectionOwedNow(rec);
  if(_chg<=0.004 && collectionHeldCap(rec)>0.004){ closeModal(); toast('⚠ Nothing to collect on this now — the rest of '+(rec.customerName||'this customer')+'’s balance is a card charge being checked (HELD). It stays on the list, and is owed again if that charge was not taken.'); return; }
  if(_chg<=0.004){ collectionClose(rec,'collected','Already collected elsewhere'); saveDB(); closeModal(); toast('✓ Already collected elsewhere — nothing charged'); if(state.screen==='messages') go('messages'); return; }
  if(_chg<Math.round((rec.amount||0)*100)/100-0.004){ logEvent('Collection amount adjusted', (rec.orderNumber||'')+' '+money(rec.amount)+' → '+money(_chg)+' (rest already collected)'); rec.amount=_chg; rec._t=hlcNow(); }
  if(how==='Card'){ if(!chargeGuard()) return; var card=defaultCard(c); if(!card){ toast('No card on file'); return; }
    window.__colInFlight=window.__colInFlight||{}; var _ck=rec.customerId||rec.id;
    if(window.__colInFlight[_ck]){ toast('⏳ A card charge for this customer is already in progress'); return; }
    window.__colInFlight[_ck]=1;
    toast('💳 Charging '+money(rec.amount)+'…');
    var _ckey=idemKey('collect',[rec.id,Math.round((rec.amount||0)*100)]);
    chargeSavedCard(c,card,Math.round((rec.amount||0)*100),{cof:'M',cofscheduled:'N', store:(card.store!=null?card.store:homeStore()), orderIds:(rec.orderId?[rec.orderId]:[]), idem:_ckey}).then(function(res){
      delete window.__colInFlight[_ck];
      c=cust(rec.customerId)||c; o=rec.orderId?(order(rec.orderId)||o):o;
      if(!res||res.status!=='approved'){
        if(cardUnclear(res)){ collectionHoldUnclear(rec, res, _ckey); return; }
        if(res && res.cardHeld){ logEvent('Card not charged', (rec.customerName||'')+' · collection charge '+money(rec.amount||0)+' · '+cardHeldWords(res)); toast('↩️ '+cardHeldWords(res)); return; }
        var _bk=cardBankDeclined(res);
        logEvent(_bk?'Card declined':'Card not charged', (rec.customerName||'')+' · collection charge '+money(rec.amount||0)+((res&&res.message)?' · '+res.message:'')); toast((_bk?'❌ Card declined':'↩️ Card NOT charged — nothing was taken')+((res&&res.message)?' — '+res.message:'')+' — still owed'); return; }
      collectionSettle(rec,c,o,'Card','Card ····'+(card.last4||''),res,card); }).catch(function(e){ delete window.__colInFlight[_ck]; collectionHoldUnclear(rec, {status:'unknown', thrown:true, message:'the card’s answer was lost ('+String((e&&e.message)||e||'no answer').slice(0,80)+')'}, _ckey); });
    return; }
  collectionSettle(rec,c,o,how,how); }
/* @money @card — a real bank refusal */
function cardBankDeclined(res){ return !!(res && res.status==='declined' && !res.duplicateBlocked && !res.requestRejected && !res.safeRetry && !res.notSent); }
/* @money @card */
function cardHeldWords(res){ if(res&&res.alreadyBooked) return 'This card charge is already on the books — nothing was charged again. Give this tablet a few seconds to catch up, then re-open it.'; if(res&&res.bookingNow) return 'The office is booking this card charge right now — nothing was charged again. Give it a minute, then re-open it.'; var m=String((res&&res.message)||'').replace(/\s*—?\s*[Nn]othing was sent this time\.?\s*$/,'.').replace(/\.\.$/,'.'); if((res&&res.heldState==='inflight') || /Do NOT charge the card again/.test(m)) return 'Not charged — nothing was sent. '+m; return 'Not charged — nothing was sent. This customer has an earlier card charge being checked: '+(m||'an earlier card charge has no confirmed answer.')+' Settle it in Admin → Devices → 💳 Card answers being checked (or its ⚠ record on the chase list), then try again.'; }
/* @money @card — an unclear card answer */
function cardUnclear(res){ if(!res) return true; if(res.status==='approved' || res.cardHeld || res.duplicateBlocked || res.requestRejected || res.safeRetry || res.off || res.notSent || res.neverSent) return false; return res.status!=='declined'; }
/* @money @collections @card */
function collectionHoldUnclear(rec, res, key){ var r=(DB.collections||[]).find(function(x){ return x.id===rec.id; })||rec;
  r.reason='card-unconfirmed'; r.idem=String(key||''); if(res&&res.orderid) r.cpOrder=String(res.orderid).slice(0,24); else delete r.cpOrder;     r.detail=('Card answer lost at the counter — '+((res&&res.message)||'no answer came back')+((res&&res.orderid)?' · CardPointe order '+res.orderid:'')).slice(0,300); r._t=hlcNow();
  logEvent('⚠ Card charge UNCONFIRMED', (r.customerName||'')+' · collection charge '+money(r.amount||0)+' · '+((res&&res.message)||'no answer came back')+((res&&res.orderid)?' · CardPointe order '+res.orderid:'')+' — HELD on the chase list; do NOT run the card again or take cash for it until it is looked up · by '+(empName()||'—'));
  saveDB(); closeModal(); heldBox(r); if(state.screen==='messages') go('messages'); }
/* @money @collections @card @render */
function heldBox(rec){ var c=cust(rec.customerId), vid='heldv-'+String(rec.id).replace(/[^\w-]/g,'');
  modal('<h2 style="color:#c0392b">⚠️ Card answer lost — HELD</h2><p class="help">'+esc(rec.customerName||custName(c)||'')+(rec.orderNumber?' · '+esc(rec.orderNumber):'')+' · <b>'+money(rec.amount||0)+'</b></p>'+
    '<div class="panel" style="background:#fff4e0;border-left:4px solid #e08a00"><p style="margin:0;font-weight:700">The card may or may not have been charged. Do NOT collect this, take cash for it, or charge the card again until it is looked up.</p>'+(rec.detail?'<p class="muted" style="margin:6px 0 0;font-size:13px">'+esc(rec.detail)+'</p>':'')+'</div>'+
    '<div class="col"><button class="btn green" onclick="heldLookUp(\''+rec.id+'\')">🔎 Look it up with CardPointe</button><div id="'+vid+'">'+heldVerdictHtml(rec,null,null)+'</div>'+
    '</div><div class="row end"><button class="back" onclick="closeModal()">Close</button></div>');
  var paint=function(it, err){ var el=document.getElementById(vid); if(el) el.innerHTML=heldVerdictHtml(rec,it,err); };
  if(!rec.idem){ paint(null,'this held record kept no charge key — the owner or a manager checks CardPointe by hand'); return; }
  Promise.resolve(cardIntent(rec.idem)).then(function(j){ paint(j&&j.intent?j.intent:null, j&&j.intent?null:((j&&(j.error||j.refused))||(j&&j.netFail?'the hub could not be reached':'no answer'))); }, function(e){ paint(null, String((e&&e.message)||e||'no answer')); }); }
/* @money @collections @card @render */
function heldVerdictHtml(rec, it, err){
  var oid=(it&&it.orderid)?' (CardPointe order '+esc(it.orderid)+')':'', st=it&&it.state, r=(it&&it.result)||{}, v=[], say;
  if(!it) say=err?'⚠ The hub could not be asked ('+esc(err)+') — nothing can be settled until it answers. Do NOT charge the card or take money for it.':'Asking the hub what it knows…';
  else if(it.settled) { say='Settled by '+esc(it.settled.by||'a person')+': '+(it.settled.verdict==='charged'?'it CHARGED':'it was NOT charged')+oid+'.'; v=[it.settled.verdict]; }
  else if(st==='approved') { say='CardPointe answered APPROVED'+oid+' — it charged. Book it.'; v=['charged']; }
  else if(st==='declined') { say=(r.status==='declined' && !r.safeRetry && !r.notSent)?'CardPointe answered: the bank DECLINED it'+(r.message?' ('+esc(r.message)+')':'')+oid+' — nothing was taken.':'CardPointe has no charge for it'+oid+' — it was NOT charged.'; v=['not-charged']; }
  else if(st==='inflight') say='It is going through at CardPointe right now'+oid+' — wait a moment, then look again.';
  else if(st==='none') say='The hub has no record of this charge reaching CardPointe — 🔎 Look it up books it as NOT charged.';
  else if(st==='open') { say='The hub sent it to CardPointe'+oid+' and never heard back — CardPointe never answered. Check CardPointe, then settle it.'; v=['charged','not-charged']; }
  else if(st==='unknown') { say='CardPointe could not confirm it'+oid+'. Check CardPointe, then settle it.'; v=['charged','not-charged']; }
  else say='The hub said: '+esc(st||'nothing');
  var btn={ charged:'<button class="btn" onclick="heldSettle(\''+rec.id+'\',\'charged\')">✓ CardPointe shows it CHARGED — book it paid (owner or manager)</button>', 'not-charged':'<button class="back" onclick="heldSettle(\''+rec.id+'\',\'not-charged\')">✗ CardPointe shows it was NOT charged — bill it (owner or manager)</button>' };
  return '<p style="margin:6px 0">'+say+'</p>'+(settler1056()?v.map(function(x){ return btn[x]||''; }).join(''):(v.length?'<p class="help" style="margin:4px 0 0">The owner or a manager settles it here (their PIN).</p>':'')); }
/* @screen @route @money @ar — picked up, not paid */
function renderPNP(){
  if(!canClearCollection()) return backBar('🛍 PNP')+'<div class="panel"><p>🔒 Owners &amp; managers only.</p></div>';
  var list=owedLists().pnp;
  var tot=Math.round(list.reduce(function(s,r){ return s+r.owed; },0)*100)/100;
  var _recN=openCollections().length, _recOpen=discOpen('pnprec');
  var _recHtml=_recN?('<div class="panel"><div style="cursor:pointer;user-select:none;font-weight:600" onclick="discToggle(\'pnprec\')">'+discCaret('pnprec')+' 📋 Collection records ('+_recN+') — reasons &amp; housekeeping</div>'+(_recOpen?'<div style="margin-top:8px">'+collectionsInboxHtml()+'</div>':'')+'</div>'):'';
  var h=backBar('🛍 PNP — off-account balances to collect');
  h+='<div class="panel" style="background:#fdf3f2;border:1px solid #e5b6b2"><div style="font-weight:800;font-size:17px">'+list.length+' customer'+(list.length===1?'':'s')+' · '+money(tot)+' to collect</div><div class="muted" style="font-size:13px;margin-top:3px">Everyone off-account who owes — picked up or delivered without full payment. Tap a name to collect (cash, check, reader, or card on file) or send a card link. Monthly accounts are on the 🧾 A/R screen.</div></div>';
  if(!list.length){ h+='<div class="panel"><p class="muted">✓ Nobody off-account owes — every pickup is paid.</p></div>'+_recHtml; return h; }
  h+='<div class="panel">';
  list.forEach(function(r){ var x=r.c; var d=arDaysOverdue(x); var card=defaultCard(x);
    var recs=openCollections().filter(function(k){ var oc=cust(k.customerId), p=oc?billCust(oc):null; return !!(p&&p.id===x.id); });
    var why=recs.length?(COLLECT_REASON[recs[0].reason]||recs[0].reason||''):'';
    h+='<div class="list-item" style="cursor:pointer" onclick="go(\'arcollect\',{cid:\''+x.id+'\'})">'+
      '<div style="flex:1"><b>'+esc(custListLabel(x))+(x.business?' <span class="muted" style="font-weight:400">· '+esc(x.business)+'</span>':'')+'</b><br>'+
      '<span class="muted" style="font-size:12px">'+fmtPhone(x.phone||'')+(x.route?' · 🚚 '+esc(x.route):'')+(card?' · 💳 card on file':' · no card')+(why?' · '+esc(why):'')+'</span></div>'+
      '<div style="text-align:right;white-space:nowrap"><b style="font-size:16px">'+money(r.owed)+'</b><br><span class="muted" style="font-size:12px;'+(d>=30?'color:#c0392b;font-weight:700':d>=14?'color:#e08a00':'')+'">'+(d?d+' days':'new')+'</span></div>'+
      '<div style="margin-left:10px;white-space:nowrap">'+
      (payActive().vault?'<button class="btn" onclick="event.stopPropagation();payLinkAsk(\''+x.id+'\')" title="Text or email a link to pay what they owe — they type the card into the processor\'s secure page, charged once">💵 Pay link</button> ':'')+
      '<button class="btn green" onclick="event.stopPropagation();go(\'arcollect\',{cid:\''+x.id+'\'})">💵 Collect ▶</button> <button class="back" onclick="event.stopPropagation();customerCard(\''+x.id+'\')" title="Customer card">👤</button></div></div>'; });
  h+='<p class="help">💳-badge customers can be charged on file from their Collect screen. Every row has a 💵 <b>Pay link</b> button — the customer pays what they owe on the card processor page, charged once, and it records itself here. You never see the number.</p></div>';
  h+=_recHtml;
  return h;
}
  return { pickupReady: pickupReady, pickupSelected: pickupSelected, pickupHeld: pickupHeld, releaseHeldPickup: releaseHeldPickup, pickupPnpBanner: pickupPnpBanner, pickupMonthlyHtml: pickupMonthlyHtml, pickupMonthlyNote: pickupMonthlyNote, pickupMonthlyBtns: pickupMonthlyBtns, pickupMonthlyNoCard: pickupMonthlyNoCard, pickupDiscountBtn: pickupDiscountBtn, pickupSplitBtn: pickupSplitBtn, pickupHeldHtml: pickupHeldHtml, pickupPnpOrdersHtml: pickupPnpOrdersHtml, pickupPnpSum: pickupPnpSum, addPickupDiscount: addPickupDiscount, pickupSplit: pickupSplit, pickupSplitDo: pickupSplitDo, rcptStash: rcptStash, pickupPaidHtml: pickupPaidHtml, unpaidReleasedHtml: unpaidReleasedHtml, prepayPaidHtml: prepayPaidHtml, pickupPrintReceipt: pickupPrintReceipt, pickupFinish: pickupFinish, pickupQuick: pickupQuick, pickupQuickBtn: pickupQuickBtn, unpaidInvoicesText: unpaidInvoicesText, prepayStash: prepayStash, payAllFor: payAllFor, payReversedAmt: payReversedAmt, payIsReversed: payIsReversed, ledgerNet: ledgerNet, custCreditHtml: custCreditHtml, payPortal: payPortal, payReverseAsk: payReverseAsk, payReverseRun: payReverseRun, payPortalBtn: payPortalBtn, canClearCollection: canClearCollection, openCollections: openCollections, collectionsInboxHtml: collectionsInboxHtml, collectionClearSettled: collectionClearSettled, collectionResolve: collectionResolve, collectionSettle: collectionSettle, collectionDo: collectionDo, heldBox: heldBox, heldVerdictHtml: heldVerdictHtml, collectionHoldUnclear: collectionHoldUnclear, renderPNP: renderPNP, computeTotals: computeTotals, custName: custName, money: money, esc: esc, orderBags: orderBags, orderPieces: orderPieces, pickupItemsHtml: pickupItemsHtml, custOrderHistoryHtml: custOrderHistoryHtml, custOrdToggle: custOrdToggle, custOrdShowAll: custOrdShowAll, orderHistoryHtml: orderHistoryHtml, orderCrossCounter: orderCrossCounter, orderStorePill: orderStorePill, orderMoveStoreBtn: orderMoveStoreBtn, custCardHead: custCardHead, setPpAmt: setPpAmt, prepayChips: prepayChips, rackLocReal: rackLocReal, markReady: markReady, orderMarkReady: orderMarkReady, orderReadyWhere: orderReadyWhere, orderReadyAtCounter: orderReadyAtCounter, orderOpenBalance: orderOpenBalance, pickupGroups: pickupGroups, pickupGroupBits: pickupGroupBits };
}
const SHOP = require('./shop');
const STORES = require('./stores');
const arM = require('./ar'), splitM = require('./split'), pricing = require('./pricing'), printM = require('./print'), refundM = require('./refund'), cardsM = require('../aggregates/cards');
const moneyM = require('../aggregates/money');
const cofM = require('./cardonfile');
const prefsM = require('./prefs');
/* @pickup @keyboard */
function rcptDoc(d, w) {
  if (!d) return d;
  return { getElementById: function (id) { return d.getElementById(id); }, querySelectorAll: function (s) { return d.querySelectorAll ? d.querySelectorAll(s) : []; },
    removeEventListener: function (t, fn, cap) { if (d.removeEventListener) d.removeEventListener(t, fn, cap); if (cap === true && w && w.removeEventListener) w.removeEventListener(t, fn, true); } };
}
/* @order — a piece's id, or its place on the order when it has none */
function lineIdOf(l, i) { return (l && l.lineId) || ('#' + i); }
/* @pickup @port */
function readyKit(orders) { return kit({ DB: { orders: (orders || []).filter(function (o) { return o && !o.voided; }).map(function (o) { return { id: o.id, customerId: o.custId, status: o.status === 'ready' ? 'Ready' : o.status, laterPickup: !!o.laterPickup }; }) } }); }
/* @pickup — the ready orders in today's sale, leaving out tickets held for a later visit */
function pickupReadyIds(orders, cid) { return readyKit(orders).pickupReady(cid).map(function (o) { return o.id; }); }
/* @pickup — the ready orders held for a later visit */
function pickupHeldIds(orders, cid) { return readyKit(orders).pickupHeld(cid).map(function (o) { return o.id; }); }
/* @pickup @money */
/* @pickup @money @port */
function kitFor(v, ctx) {
  const c0 = ctx || {}, pending = [], w = c0.window || { __disc: {} }, book = (v && v.pricebook) || {};
  w.__pickExcl = w.__pickExcl || {}; w.__pickPre = w.__pickPre || {}; w.__disc = w.__disc || {};
  const arK = arM.kitFor(book, v.orders, v.customers, v.money, c0.till, c0.collections, { isOwner: !!c0.isOwner, empName: c0.empName, window: w, store: c0.store,
    onSave: function (f) { f.forEach(function (x) { pending.push(x); }); } });
  const DB = arK.DB, v2o = Object.create(null), payById = Object.create(null);
  (v.orders || []).forEach(function (o) { v2o[o.id] = o; });
  ((v.money && v.money.payments) || []).forEach(function (p) { payById[p.id] = p; moneyM.payRows(p).forEach(function (w) { payById[w.id] = p; }); });
  DB.prices = (book.items || []).map(function (i) { return { id: i.itemId, name: i.name, taxable: i.taxable !== false, askPrice: !!i.askPrice }; });
  DB.orders.forEach(function (x) { const o = v2o[x.id]; if (!o) return; x.laterPickup = !!o.laterPickup; x.splitFrom = o.splitFrom || null; x.pickedAt = o.pickedAt || null; x.kind = o.kind || x.kind || '';
    (x.lines || []).forEach(function (l, i) { l.id = lineIdOf((o.lines || [])[i], i); }); });
  DB.orders.forEach(function (x) { const o = v2o[x.id]; if (!o) return; const whole = !!(o.bagOf || o.assembledAt);
    (x.lines || []).forEach(function (l, i) { const vl = (o.lines || [])[i]; if (whole || (vl && vl.lineId && (o.scanned || []).indexOf(vl.lineId) >= 0)) l.assembled = true; }); });
  DB.orders.forEach(function (x) { const o = v2o[x.id]; if (o && o.childOrders && o.childOrders.length) x.childOrders = o.childOrders.map(function (id) { return v2o[id] ? v2o[id].number : null; }).filter(Boolean); });
  DB.orders.forEach(function (x) { const o = v2o[x.id]; if (!o) return; if (o.rungStore != null) x.rungStore = Number(o.rungStore); if (o.detailStore != null) x.detailStore = Number(o.detailStore); });
  const v2cu = Object.create(null); (v.customers || []).forEach(function (c) { v2cu[c.id] = c; });
  (DB.customers || []).forEach(function (c) { const x = v2cu[c.id]; if (x && x.accountNo) c.accountNo = x.accountNo; });
  (DB.customers || []).forEach(function (c) { const a = v.money && v.money.customers && v.money.customers[c.id]; c.credit = a ? (a.credit || 0) / 100 : 0; });
  DB.orders.forEach(function (x) { const em = v.money && v.money.earmarks && v.money.earmarks[x.id]; if (em && em.cents > 0 && em.drawn >= em.cents) x.creditConsumed = true; });
  (DB.collections || []).forEach(function (r) { const c = arK.custById[r.customerId]; if (c && r.customerName == null) r.customerName = ((c.first || '') + ' ' + (c.last || '')).trim() || c.business || ''; if (c && r.phone == null) r.phone = c.phone || ''; });
  (DB.payments || []).forEach(function (p) { const m = payById[p.id]; if (!m) { if (p.amount > 0) p.ref = ''; return; } if (m.method === 'card' && m.cp && m.cp.retref) p.ref = m.cp.retref; });
/* @card @refund @money — connects pickup to the records, and refunds (src/pickup/06-kit.js) */
  /* @card */
  if (c0.cards) (DB.customers || []).forEach(function (c) { c.cards = (c0.cards.byCust[c.id] || []).map(cardsM.v1Card); });
  const okAt1049 = c0.cardOkAt || cofM.cardOkAtOf(v.money, c0.cards || v.cards, v.customers);
  /* @card @render */
  const warn1049 = function (card) { return cofM.cardWarnHtml(card, function () { return okAt1049(card); }); };
  const snap = Object.create(null); DB.orders.forEach(function (x) { snap[x.id] = { later: !!x.laterPickup, ups: JSON.stringify(x.orderUpcharges || []), credit: x.creditApplied || 0, pay: x.paymentStatus || '', st: x.status || '' }; });
  const n0 = DB.orders.length;
  const store = function () { return c0.store == null ? '1' : String(c0.store); };
  const cents = function (d) { return Math.round((Number(d) || 0) * 100); };
  /* @card — a card collection */
  const cardCp = function (method, res, card) { if (!/card/i.test(method || '')) return null; return { orderid: String((res && res.orderid) || '').slice(0, 24), retref: String((res && (res.ref || res.retref)) || '').slice(0, 40), last4: String((res && res.last4) || (card && card.last4) || '').replace(/\D/g, '').slice(-4) }; };
  const recordAccountPayment = function (c, amt, o) { o = o || {}; const cn = cents(amt), before = c.balance || 0; c.balance = Math.round((before - amt) * 100) / 100;
    const cp = o.pushPayment !== false ? cardCp(o.method, o.res, o.card) : null; if (cp && !cp.orderid) { if (c0.toast) c0.toast('⚠ The card answer carried no CardPointe order id — the payment was NOT recorded. A manager should check CardPointe.'); return { before: before, after: before }; }
    if (o.pushPayment !== false) { const p = { custId: c.id, cents: cn, method: cp ? 'card' : /check/i.test(o.method || '') ? 'check' : 'cash', ar: true, note: String(o.note || 'Account payment').slice(0, 200), store: store() }; if (cp) p.cp = cp; if (o.orderId) p.orderId = o.orderId; pending.push({ type: 'payment.taken', key: c.id, payload: p }); }
    else { const a = { custId: c.id, cents: cn, reason: String(o.note || 'Credit').slice(0, 200) }; if (o.orderId) a.orderId = o.orderId; pending.push({ type: 'charge.adjusted', key: c.id, payload: a }); }
    return { before: before, after: c.balance }; };
  /* @money @refund */
  const payRow = function (f, res) {
    if (f.reversalOf) { const pid = f.reversalOf, p = payById[pid]; if (!p) { if (c0.toast) c0.toast('⚠ That payment is not one the shop\'s records hold — the reversal was NOT recorded. Ask the owner.'); return; }
      const led = (DB.ledger || []).filter(function (l) { return l && l.reversalOf === pid; }).slice(-1)[0], why = String((led && led.note) || 'Reversed').slice(0, 200), amt = Math.abs(cents(f.amount));
      if (/void$/i.test(f.method || '')) (rev.whole && rev.pid === pid ? chargeParts(pid) : [p]).forEach(function (x) { pending.push({ type: 'payment.voided', key: x.custId, payload: { paymentId: x.id, reason: why, reversal: true, store: store() } }); });   /* @card */
      else { const pl = { paymentId: p.id, cents: amt, reason: why, reversal: true, store: store() }, w = rowOf(pid); if (p.rows && w && w.orderId) pl.orderId = w.orderId;
        if (res && (res.ref || res.retref)) pl.cp = { retref: String(res.ref || res.retref).slice(0, 40) }; pending.push({ type: 'payment.refunded', key: p.custId, payload: pl }); }
      return; }
    const cid = f.customerId || '', amt = cents(f.amount); if (!cid || !(amt > 0)) return; const o = f.orderId ? arK.orderById[f.orderId] : null;
    const cp = cardCp(f.method, res, arguments[2]); if (cp && !cp.orderid) { if (c0.toast) c0.toast('⚠ The card answer carried no CardPointe order id — the payment was NOT recorded. A manager should check CardPointe.'); return; }
    pending.push({ type: 'charge.posted', key: cid, payload: { custId: cid, cents: amt, orderId: f.orderId || undefined, what: (String((o && o.number) || '').slice(0, 60) + ' — collected').slice(0, 80) } });
    const pt = { custId: cid, cents: amt, method: cp ? 'card' : /check/i.test(f.method || '') ? 'check' : 'cash', orderId: f.orderId || undefined, store: store() }; if (cp) pt.cp = cp;
    pending.push({ type: 'payment.taken', key: cid, payload: pt });
  };
  /* @card @money @refund — THE REVERSAL IN FLIGHT */
  const rev = { pid: null, whole: false };
  const escA = function (s) { return String(s == null ? '' : s).replace(/[^A-Za-z0-9_\-.:/]/g, ''); };
  const dol = function (c) { return '$' + ((Number(c) || 0) / 100).toFixed(2); };
  /* @card @money — every live part of the card charge a payment belongs to */
  const chargeParts = function (pid) { const p = payById[pid]; if (!p) return []; if (!(p.method === 'card' && p.cp && p.cp.orderid)) return [p];
    return ((v.money && v.money.payments) || []).filter(function (x) { return x.method === 'card' && x.cp && String(x.cp.orderid) === String(p.cp.orderid) && !x.voided; }); };
  /* @card @money */
  const rowOf = function (pid) { const p = payById[pid]; if (!p) return null; const ws = moneyM.payRows(p), w = ws.filter(function (x) { return x.id === pid; })[0] || ws[0];
    return { id: w.id, custId: p.custId, cents: w.cents, refunded: w.row ? w.row.refunded : (p.refunded || 0), orderId: w.orderId }; };
  /* @card @money */
  const chargeRows = function (pid) { return chargeParts(pid).reduce(function (a, x) { return a.concat(moneyM.payRows(x).map(function (w) { return rowOf(w.id); })); }, []); };
  /* @card @money — the card account that took a payment */
  const midStoreOf = function (pid, st) { const p = payById[pid]; if (p && p.cp && p.cp.store != null) return String(p.cp.store); if (p && p.store != null) return String(p.store); return String(st != null ? st : store()); };
  const askHub = function (action, body) { return c0.pay ? c0.pay(action, body) : Promise.resolve({ ok: false, error: 'no card path' }); };
  const resOf = function (j) { return (j && j.result) || { status: 'error', message: (j && j.error) || 'no answer' }; };
  const later = function (ms) { return new Promise(function (r) { (c0.setTimeout || setTimeout)(r, ms); }); };
  /* @card @refund */
  const settle = function (action, body, tries) { return askHub(action, body).then(function (j) { if (j && j.off) rev.off = true;
    if (!(j && j.netFail)) { const r = resOf(j); if (r.idempotentRefusal && tries > 1) return later(1500).then(function () { return settle(action, body, tries - 1); }); return r.idempotentRefusal ? { status: 'unknown', message: r.message } : r; }
    return tries > 1 ? later(600).then(function () { return settle(action, body, tries - 1); }) : { status: 'unknown', message: 'Could not hear back from the card processor' }; }); };
  /* @card @refund @audit */
  const unclear = function (kind, p, why) {
    const cid = p ? p.custId : '', amt = p ? p.cents - (p.refunded || 0) : 0;
    if (c0.onSave && cid) c0.onSave([{ type: 'audit.card', key: cid, payload: { type: 'Payment reversal UNCONFIRMED', detail: ('The ' + kind + ' of ' + dol(amt) + ' · ref ' + ((p && p.cp && p.cp.retref) || '—') + ' — ' + (why || 'no answer from the card processor') + '. Nothing was recorded; check the card events or CardPointe before trying again.').slice(0, 600), custId: cid, cents: amt } }]);
    if (c0.modal) c0.modal('<h2>💳↩ Not confirmed</h2><div class="panel"><p><b>Could not hear back from the card processor</b> — the ' + kind + ' of ' + dol(amt) + ' may or may not have gone through.</p><p class="muted">Nothing was recorded here. <b>Do not try it again</b> until the card events or CardPointe show what happened.</p></div><div class="row end"><button class="btn" onclick="closeModal()">Close</button></div>');
    return new Promise(function () {});
  };
  /* @card @refund */
  const refuseVoidPart = function (parts, p) {
    const tot = parts.reduce(function (s, x) { return s + x.cents - (x.refunded || 0); }, 0), cid = escA(p.custId), pid = escA(p.id);
    if (c0.modal) c0.modal('<h2>💳↩ Not voided</h2><div class="panel"><p>This card charge paid <b>' + parts.length + ' orders</b> (' + dol(tot) + ' in all). A void cancels the <b>whole</b> charge — every order on it — so it is not sent for one part.</p><p class="muted">Nothing was sent; no money moved.</p>' +
      '<div class="row mid" style="margin-top:8px;gap:8px"><button class="btn" onclick="payReverseGo(\'' + cid + '\',\'' + pid + '\',false)">↩ Refund this part (' + dol(p.cents - (p.refunded || 0)) + ')</button><button class="btn danger" onclick="payReverseWhole(\'' + cid + '\',\'' + pid + '\')">↩ Void the WHOLE charge (' + dol(tot) + ')</button></div>' +
      '<p class="muted" style="font-size:13px">A refund of one part goes through once the charge has settled (overnight).</p></div><div class="row end"><button class="btn" onclick="closeModal()">Close</button></div>');
    return new Promise(function () {});
  };
  /* @card @refund */
  const revInquire = function (ref, st) { return askHub('inquire', { ref: ref, store: midStoreOf(rev.pid, st) }).then(function (j) { return j || { ok: false }; }); };
  const revVoid = function (ref, st) {
    const p = payById[rev.pid], parts = chargeRows(rev.pid);
    if (p && parts.length > 1 && !rev.whole) return refuseVoidPart(parts, rowOf(rev.pid));
    const body = { ref: ref, store: midStoreOf(rev.pid, st), idem: 'void|' + String(rev.pid || ref) };
    return settle('void', body, 3).then(function (r) {
      if (r.status !== 'unknown') return r;
      return askHub('inquire', { ref: ref, store: body.store }).then(function (q) {
        if (q && q.ok && /void/i.test(String(q.setlstat || ''))) return { status: 'approved', ref: ref, message: 'CardPointe shows it voided' };
        return unclear('void', p, r.message); });
    });
  };
  const revRefund = function (ref, cn, o) {
    const p = payById[rev.pid];
    const body = { ref: ref, amount: cn, store: midStoreOf(rev.pid, o && o.store), idem: 'reverse|' + String(rev.pid || ref) + '|' + cn + '|' + (p ? (p.refunded || 0) : 0) };
    return settle('refund', body, 3).then(function (r) { return r.status === 'unknown' ? unclear('refund', p, r.message) : r; });
  };
  /* @card @refund @audit */
  const revLog = function (type, detail) {
    const p = rev.pid ? payById[rev.pid] : null;
    if (p && type === 'Payment reversal FAILED' && !rev.off) pending.push({ type: 'audit.card', key: p.custId, payload: { type: type, detail: String(detail || '').slice(0, 600), custId: p.custId, cents: Math.max(0, p.cents - (p.refunded || 0)) } });
    if (c0.logEvent) c0.logEvent(type, detail);
  };
  const rateOf = function (st) { const s = book.stores && book.stores[String(st)]; return s ? s.taxRate : null; };
  const saveDB = function () {
    const facts = [];
    DB.orders.slice(n0).forEach(function (child) {
      const parent = child.splitFrom ? DB.orders.filter(function (x) { return x.number === child.splitFrom; })[0] : null, po = parent ? v2o[parent.id] : null;
      if (!po) { if (c0.toast) c0.toast('⚠ The split could not be matched to its ticket — nothing was recorded'); return; }
      const ids = (child.lines || []).map(function (l) { return l.id; }), idxs = [];
      (po.lines || []).forEach(function (l, i) { if (ids.indexOf(lineIdOf(l, i)) >= 0) idxs.push(i); });
      const plan = splitM.splitPlan(po, idxs, { mode: 'finished', why: 'Held for a later pickup', promise: child.promise, newId: child.id, number: child.number, rate: rateOf(po.store), today: child.promise, money: v.money });
      if (plan.refused || plan.ask || !plan.finished) { if (c0.toast) c0.toast('⚠ ' + (plan.refused || 'Only a finished (ready) ticket is split for a later pickup') + ' — nothing was recorded'); DB.orders.splice(DB.orders.indexOf(child), 1); return; }
      plan.facts.forEach(function (f) { if (f.type === 'order.received' && f.key === child.id) f.payload.promise = child.promise; facts.push(f); });
      facts.push({ type: 'order.set', key: child.id, payload: { orderId: child.id, set: { laterPickup: true } } });
    });
    DB.orders.slice(0, n0).forEach(function (x) {
      const s0 = snap[x.id], o = v2o[x.id]; if (!s0 || !o) return;
      if (x.status === 'Ready' && s0.st !== 'Ready' && x.rackLoc && String(x.rackLoc).trim()) { const rp = { orderId: x.id, where: String(x.rackLoc).trim().slice(0, 40) }; if (rp.where === 'AT COUNTER') rp.note = 'sold from hand'; facts.push({ type: 'order.ready', key: x.id, payload: rp }); s0.st = 'Ready'; }
      if (!!x.laterPickup !== s0.later) { facts.push({ type: 'order.set', key: x.id, payload: { orderId: x.id, set: { laterPickup: !!x.laterPickup } } }); s0.later = !!x.laterPickup; }
      const ups = JSON.stringify(x.orderUpcharges || []);
      if (ups !== s0.ups) {
        const was = JSON.parse(s0.ups), rate = rateOf(o.store), draft = pricing.draftFromOrder(o);
        if (rate == null) { if (c0.toast) c0.toast('⚠ No sales tax for this store in the price book — the discount was NOT recorded'); return; }
        (x.orderUpcharges || []).slice(was.length).forEach(function (u) { const d = { name: String(u.name || 'Discount').slice(0, 80), basis: 'flat', cents: cents(u.amt) }; if (u.reason) d.reason = String(u.reason).slice(0, 200); draft.orderUpcharges.push(d); });
        facts.push({ type: 'order.detailed', key: x.id, payload: Object.assign({ orderId: x.id }, pricing.repriceKeep(o, draft, rate).payload) }); s0.ups = ups;
      }
      if ((x.creditApplied || 0) === 0 && s0.credit > 0) {
        const em = v.money && v.money.earmarks && v.money.earmarks[x.id], undrawn = em ? em.cents - em.drawn : 0;
        if (undrawn > 0) facts.push({ type: 'credit.earmarkReleased', key: em.custId, payload: { custId: em.custId, orderId: x.id, cents: undrawn, reason: 'discount at pickup — applied again at checkout' } });
        s0.credit = 0;
      }
    });
    DB.orders.slice(0, n0).forEach(function (x) { const s0 = snap[x.id]; if (!s0 || x.paymentStatus !== 'waived' || s0.pay === 'waived') return; s0.pay = 'waived';
      if (pending.some(function (f) { return f.type === 'charge.adjusted' && f.payload.orderId === x.id; })) return;
      const rec = (DB.collections || []).filter(function (r) { return r.orderId === x.id && r.clearedHow === 'Waived'; }).slice(-1)[0], cn = rec ? cents(rec.amount) : 0, cid = x.customerId; if (!(cn > 0) || !cid) return;
      facts.push({ type: 'charge.posted', key: cid, payload: { custId: cid, cents: cn, orderId: x.id, what: (String(x.number || '') + ' — written off').slice(0, 80), onAccount: true } });
      facts.push({ type: 'charge.adjusted', key: cid, payload: { custId: cid, cents: cn, orderId: x.id, reason: 'Written off — Waive' } }); });
    arK.saveDB();
    pending.splice(0, pending.length).forEach(function (f) { facts.push(f); });
    facts.forEach(function (f) { if (f.payload) Object.keys(f.payload).forEach(function (k) { if (f.payload[k] === undefined) delete f.payload[k]; }); });
    if (facts.length && c0.onSave) c0.onSave(facts);
  };
  const k = kit({ DB: DB, S: function () { return { stores: Object.keys(book.stores || {}).map(function (id) { const s = book.stores[id]; return { id: Number(s.storeId), name: s.name, tax: s.taxRate }; }) }; },
    state: c0.state || { params: {}, screen: '' }, window: w, document: rcptDoc(c0.document, w), isOwner: function () { return !!c0.isOwner; }, settler1056: function () { return !!c0.isOwner || !!c0.mgr1056; }, can: c0.can, toast: c0.toast, denyMsg: c0.denyMsg, modal: c0.modal, closeModal: c0.closeModal, go: c0.go, render: c0.render,
    saveDB: saveDB, logEvent: revLog, empName: c0.empName, uid: c0.uid, askText: c0.askText, val: c0.val,
    cust: function (id) { const c = arK.custById[id]; return (c && c.mergedInto && arK.custById[c.mergedInto]) || c; }, order: function (id) { return arK.orderById[id] || DB.orders.filter(function (o) { return o.id === id; })[0]; },
    billCust: arK.billCust, custOnAccount: arK.custOnAccount, billsMonthly: arK.billsMonthly, acctOnHold: arK.acctOnHold, acctOldestUnpaidDays: arK.acctOldestUnpaidDays, arOpenOrders: arK.arOpenOrders, pnpOwedRows: arK.pnpOwedRows, custExtraMap: arK.custExtraMap  , heldBilled: arK.heldBilled, collectionHeldCap: arK.collectionHeldCap, arDaysOverdue: arK.arDaysOverdue, owedLists: arK.owedLists, collectionOwedNow: arK.collectionOwedNow, collectionOwedAll: arK.collectionOwedAll,
    creditToDebts: function (c) { return arK.creditToDebts(c); }, requireDrawer: c0.requireDrawer,
    cpPaymentsOf: function (orderid) { return moneyM.cpPaymentsOf(v.money, orderid); },
    heldAlarm: function (a) { a = a || {}; const p = { title: String(a.title || '⚠ CARD ANSWER').slice(0, 80), detail: String(a.detail || '').slice(0, 600), alarm: true }; if (a.cid) p.custId = String(a.cid).slice(0, 64); pending.push({ type: 'money.logged', key: a.cid ? String(a.cid).slice(0, 64) : 'cards', payload: p }); },     recordAccountPayment: recordAccountPayment, payRow: payRow, homeStore: function () { return Number(store()) || 1; },
    genOrderNumber: function (sid) { return c0.number ? c0.number(sid) : ''; }, printBagInvoice: function (o) { if (o && c0.printBagInvoice) c0.printBagInvoice(o.id); },
    payInquire: revInquire, payVoidTxn: revVoid, payRefund: revRefund,   /* @card */
    empByPin: function () { return c0.empByPin ? c0.empByPin() : null; }, backBar: c0.backBar, printText: c0.printText, customerCard: c0.customerCard, readyHold: c0.readyHold, readyTextSend: c0.readyTextSend, rackManual: c0.rackManual, custMatches: c0.custMatches,        
    payActive: c0.payActive, paySurcharge: c0.paySurcharge, cardWarnHtml: warn1049, cardIntent: function (idem) { return askHub('intent', { idem: idem }); }, chargeGuard: c0.chargeGuard, chargeSavedCard: c0.chargeSavedCard, idemKey: c0.idemKey,   /* @card — the saved card */
    receiptText: function (o) { const vo = o && v2o[o.id], pk = printM.kitFor(book, v.customers), vc = (v.customers || []).filter(function (c) { return vo && c.id === vo.custId; })[0]; return vo ? pk.receiptText(printM.v1Order(vo), printM.v1Cust(vc), null) : ''; } });    
  /* @card @refund */
  const ask0 = k.payReverseAsk, run0 = k.payReverseRun;
  k.payReverseAsk = function (cid, pid) { rev.pid = pid; rev.whole = false; return ask0(cid, pid); };
  k.payReverseRun = function (cid, pid, asVoid) { rev.pid = pid; rev.whole = !!(c0.whole && asVoid);
    if (rev.whole) { const ps = chargeParts(pid), row = (DB.payments || []).filter(function (x) { return x.id === pid; })[0]; if (row && ps.length > 1) row.amount = ps.reduce(function (t, x) { return t + x.cents; }, 0) / 100; }
    return run0(cid, pid, asVoid); };
  /* @pickup @split @money */
  const splitDo0 = k.pickupSplitDo;
  k.pickupSplitDo = function (oid) {
    const po = v2o[oid], o1 = DB.orders.filter(function (x) { return x.id === oid; })[0], doc = c0.document;
    if (po && o1 && doc && doc.getElementById) {
      const left = [], idxs = []; (o1.lines || []).forEach(function (l, i) { const b = doc.getElementById('pk' + i); if (!(b && b.checked)) left.push(l.id); });
      (po.lines || []).forEach(function (l, i) { if (left.indexOf(lineIdOf(l, i)) >= 0) idxs.push(i); });
      if (idxs.length && idxs.length < (o1.lines || []).length) {
        const plan = splitM.splitPlan(po, idxs, { mode: 'finished', why: 'Held for a later pickup', promise: new Date().toISOString().slice(0, 10), newId: '(split)', number: '(split)', rate: rateOf(po.store), today: new Date().toISOString().slice(0, 10), money: v.money });
        if (plan.refused || plan.ask || !plan.finished) { if (c0.toast) c0.toast('⚠ ' + (plan.refused || 'Only a finished (ready) ticket is split for a later pickup') + ' — nothing was recorded'); return; }
      }
    }
    return splitDo0(oid); };
  k.saveDB = saveDB; k.DB = DB; k.ar = arK; k.custById = arK.custById; k.orderById = arK.orderById;
  k.billCust = arK.billCust; k.custOnAccount = arK.custOnAccount; k.billsMonthly = arK.billsMonthly; k.acctOnHold = arK.acctOnHold; k.acctOldestUnpaidDays = arK.acctOldestUnpaidDays;
  /* @order @log @render */
  k.orderHistoryOf = function (oid, rows, stamps) {
    const vo = arK.orderById[oid]; if (!vo) return '';
    w.__ohHub = w.__ohHub || {}; DB.activity = (rows || []).slice();
    (vo.lines || []).forEach(function (l, i) { const s = stamps && stamps[i]; if (!s) return; if (s.name) l.detailByName = s.name; if (s.at) l.detailAt = s.at; if (s.store != null) l.detailStore = s.store; });
    return k.orderHistoryHtml(vo);
  };
  return k;
}
/* @refund @owner @fact — the owner's own refund, by piece or whole order, worked out from the ticket, never typed */
function directRefundPlan(o, x) {
  x = x || {}; if (!o) return { refused: 'No such order' };
  if (refundM.inProgress(o)) return { refused: 'A refund for ' + o.number + ' is already in progress — finish it first' };
  const pl = refundM.requestPlan(Object.assign({}, o, { refundReq: null }), x); if (pl.refused) return pl;
  const q = pl.fact.payload, p = { orderId: o.id, direct: true, reqId: String(x.reqId || '').slice(0, 64), cents: q.cents, mode: q.mode, lineIds: q.lineIds, reason: q.reason, by: q.by };
  if (x.byId) p.byId = x.byId;
  return { cents: q.cents, fact: { type: 'order.refundPaid', key: o.id, payload: p } };
}
module.exports = { kit: kit, kitFor: kitFor, pickupReadyIds: pickupReadyIds, pickupHeldIds: pickupHeldIds, lineIdOf: lineIdOf, directRefundPlan: directRefundPlan };
