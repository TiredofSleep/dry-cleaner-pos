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
