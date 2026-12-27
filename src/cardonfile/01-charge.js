/* @money @card @ar — charging a saved card, and the guard against charging twice (src/cardonfile/01-charge.js) */
'use strict';
function kit(env) {
  var Date = env.Date || globalThis.Date, DB = env.DB,S = env.S || function () { return {}; }, state = env.state || { params: {}, screen: '' }, window = env.window || {}, document = env.document || { getElementById: function () { return null; }, querySelector: function () { return null; }, addEventListener: function () {}, removeEventListener: function () {} }, cust = env.cust, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, toast = env.toast || function () {}, confirm = env.confirm || function () { return false; }, logEvent = env.logEvent || function () {}, saveDB = env.saveDB || function () {}, empName = env.empName || function () { return ''; }, homeStore = env.homeStore || function () { return 1; }, uid = env.uid || function () { return Math.random().toString(36).slice(2, 11); }, hlcNow = env.hlcNow || function () { return Date.now(); }, val = env.val || function () { return ''; }, askText = env.askText || function () {}, go = env.go || function () {}, can = env.can || function () { return false; }, denyMsg = env.denyMsg || function () {}, customerCard = env.customerCard || function () {}, payActive = env.payActive || function () { return { vault: false }; }, payProviderId = env.payProviderId || function () { return 'manual'; }, payProviderLabel = env.payProviderLabel || function () { return 'Manual terminal'; }, paySurcharge = env.paySurcharge || function () { return 0; }, payChargeToken = env.payChargeToken || function () { return Promise.resolve({ status: 'error', message: 'Card payments are switched off on the hub — nothing was charged. Ask the owner to turn them back on.' }); }, payVerify = env.payVerify || function () { return Promise.resolve({ status: 'error', message: 'Card payments are switched off on the hub — nothing was charged. Ask the owner to turn them back on.' }); }, payStoredCheck = env.payStoredCheck || function () { return Promise.resolve({ status: 'error', message: 'Card payments are switched off on the hub — nothing was charged. Ask the owner to turn them back on.' }); }, paySaveCard = env.paySaveCard || function () { return Promise.resolve({ status: 'error', message: 'Card payments are switched off on the hub — nothing was charged. Ask the owner to turn them back on.' }); }, _payHub = env._payHub || function () { return Promise.resolve({ status: 'error', message: 'Card payments are switched off on the hub — nothing was charged. Ask the owner to turn them back on.' }); }, payCfg = env.payCfg || function () { return { cardpointe: {} }; }, SYNC = env.SYNC || { apiBase: '' }, hubKey = env.hubKey || function () { return ''; }, fetch = env.fetch || function () { return Promise.reject(new Error('no hub')); }, smsToNum = env.smsToNum || function () { return ''; }, smsGreetName = env.smsGreetName || function (c) { return (c && c.first) || ''; }, billCust = env.billCust || function (c) { return c; }, custOwedNow = env.custOwedNow || function () { return 0; }, openCollections = env.openCollections || function () { return []; }, creditToDebts = env.creditToDebts || function () { return 0; }, creditToOrders = env.creditToOrders || function () { return 0; }, pickupSelected = env.pickupSelected || function () { return []; }, pickupDue = env.pickupDue || function () { return 0; }, pickupArCents = env.pickupArCents || function () { return undefined; }, payStore = env.payStore || function () { return 1; }, payCardResult = env.payCardResult || function () {}, recordAccountPayment = env.recordAccountPayment || function () { return null; }, payRow = env.payRow || function () {}, arCollectSel = env.arCollectSel || function () { return { total: 0, sel: [] }; }, arCollectRecord = env.arCollectRecord || function () {}, errNote = env.errNote || function () {}, billsMonthly = env.billsMonthly || function () { return false; }, autoAllowed = env.autoAllowed || function () { return false; },
      custOnAccount = env.custOnAccount || function () { return false; }, arcSeedStmtDefault = env.arcSeedStmtDefault, acctBilledDue = env.acctBilledDue,   arReopened = env.arReopened || function () { return {}; },
      cardOkAt = env.cardOkAt || function () { return null; },
      cardAlarm = env.cardAlarm || function () {},
      heldBilled = env.heldBilled || function () { return 0; },
    arOpenOrders = env.arOpenOrders;
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @order @report — a date as YYYY-MM-DD in the SHOP’s timezone */
function isoLocal(d){ return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @render */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @input @render — an ISO date to the US order a person reads */
function fmtDate(d){ if(!d) return ''; var s=String(d).slice(0,10).split('-'); return s.length===3?(s[1].replace(/^0+(?=\d)/,'')+'-'+s[2].replace(/^0+(?=\d)/,'')+'-'+s[0].slice(-2)):String(d); }
/* @customer — a name for a person to read, business first when there is one */
function custName(c){ if(!c) return ''; var nm=((c.first||'')+' '+(c.last||'')).trim(); if(c.isBusiness&&(c.business||'').trim()) return c.business.trim()+(nm?' ('+nm+')':''); return nm; }
/* @render — the Close footer almost every dialog ends with—one definition, so they cannot drift apart by a few pixels the way eight hand-written copies had */
function rowClose(label){ return '<div class="row end"><button class="btn" onclick="closeModal()">'+(label||'Close')+'</button></div>'; }
/* @money @card — how a saved card is named to a human */
function payCardBrandMask(card){ return (card.brand||'Card')+' ····'+(card.last4||'????'); }
/* @money @card — is there a CHARGEABLE card—one with a token */
function hasCardOnFile(c){ return !!(c && (c.cards||[]).some(function(x){ return x && x.token; })); }
/* @money @card — which saved card to charge */
function defaultCard(c){ if(!c) return null; var cs=(c.cards||[]).filter(function(x){ return x && x.token; }); return cs.find(function(x){ return x.default; })||cs[0]||null; }
/* @money @card — the "working..." panel shown while the processor thinks */
function _payWaitHtml(label){ return '<div style="text-align:center;font-size:18px;padding:20px 8px;color:#1f5fa8;font-weight:700">'+esc(label||'Working…')+'</div>'; }
/* @money @card — a 1.5-second debounce against a double tap */
function chargeGuard(){ var now=Date.now(); if(window.__lastChargeAt && (now-window.__lastChargeAt)<1500) return false; window.__lastChargeAt=now; return true; }
/* @money @error — the red alarm the shop cannot miss—raised when money and the record disagree */
function moneyAlarm(a){ a=a||{};
  logEvent(a.logLabel||'⚠ CHARGE CAPTURED, FLOW BROKE', (a.who?a.who+' · ':'')+(a.detail||'')+' · auth '+((a.res&&a.res.auth)||'—')+' · ref '+((a.res&&a.res.ref)||'—')+' — manager: '+(a.manager||'void/refund with this ref if needed')+(/void/i.test(a.manager||'void')?' (after a void in CardPointe, 🔎 Look it up in Admin → Devices → 💳 Card answers being checked frees the customer\'s card)':''));
  modal('<div style="text-align:center"><div style="font-size:44px">⚠️</div><h2 style="color:#c0392b;margin:4px 0">'+esc(a.title||'Card WAS charged — this screen could not finish')+'</h2><p class="muted" style="max-width:420px;margin:0 auto">'+(a.bodyHtml||esc(a.detail||''))+' <b>Tell a manager</b> — it is logged with the reference (auth '+esc((a.res&&a.res.auth)||'—')+').</p></div><div class="row mid"><button class="btn" onclick="'+(a.okJs||'closeModal()')+'">OK</button></div>'); }
var DUP_CHARGE_MIN = 180;
/* @money @card — the most recent card payment of this same amount for this customer within the last few minutes, the double-charge check's evidence */
function recentSameCharge(cid, cents, withinMin){
  if(!cid) return null;
  var amt=Math.round(Number(cents)||0)/100;
  var cut=Date.now()-((withinMin||DUP_CHARGE_MIN)*60000);
  var hit=null;
  (DB.payments||[]).forEach(function(p){
    if(!p || p.customerId!==cid) return;
    if(!/card/i.test(p.method||'')) return;
    if(Math.abs((Number(p.amount)||0)-amt)>0.005) return;
    var t=p.date||p.ts||0; if(!t || t<cut) return;
    if(!hit || t>(hit.date||hit.ts||0)) hit=p;
  });
  return hit;
}
/* @money @card — asks the payments record whether we already took this amount recently */
function dupChargeOK(cid, cents, opts){
  opts=opts||{};
  var prior=recentSameCharge(cid, cents, opts.withinMin);
  if(!prior) return true;
  var c=(typeof cust==='function')?cust(cid):null;
  var when=prior.date||prior.ts||0;
  var mins=Math.max(1, Math.round((Date.now()-when)/60000));
  var amtTxt=money(Math.round(Number(cents)||0)/100);
  var what=amtTxt+' was already charged to '+((c&&custName(c))||'this customer')+' '+mins+' minute'+(mins===1?'':'s')+
           ' ago at '+new Date(when).toLocaleTimeString()+(prior.ref?' · ref '+prior.ref:'')+'.';
  if(opts.unattended){
    try{ logEvent('⛔ DUPLICATE CHARGE BLOCKED (automatic run)', what+' The automatic run tried to charge it again and was stopped. Nothing was sent to the card.'); }catch(e){}
    return false;
  }
  return confirm('⚠️ POSSIBLE DOUBLE CHARGE\n\n'+what+
    '\n\nCharge this card AGAIN for '+amtTxt+'?\n\n'+
    'Choose Cancel unless you are certain this is a second, separate sale.');
}
/* @money @card — the key that makes a charge safe to retry */
function idemKey(purpose, parts){
  var bits = [String(purpose||'')].concat((parts||[]).map(function(x){ return String(x==null?'':x); }));
  if (bits.slice(1).some(function(b){ return !b; })) return '';
  return bits.join('|').replace(/\s+/g,'').slice(0,120);
}
/* @money @card */
function payNonce(cid){ return 'p'+(DB.payments||[]).filter(function(p){ return p && p.customerId===cid; }).length; }
/* @money @card — the customer's best-known billing zip for AVS */
function custZip(c){ if(!c) return ''; var z=(c.zip||c.postal||''); if(z) return String(z);
  var m=String(c.address||'').match(/(\d{5})(?:-\d{4})?\s*$/); return m?m[1]:''; }
/* @money @card — the ONE path for charging a card on file */
function chargeSavedCard(c, card, cents, extra){
  extra=extra||{};
  var unattended=!!extra.unattended; if('unattended' in extra){ extra=Object.assign({},extra); delete extra.unattended; }
  var handBack=!!extra.handBack1053; if('handBack1053' in extra){ extra=Object.assign({},extra); delete extra.handBack1053; }
  if(!handBack && !dupChargeOK((c&&c.id)||'', cents, {unattended:unattended}))
    return Promise.resolve({status:'declined', message:'Blocked — this card was just charged the same amount. Nothing was sent to the card.', duplicateBlocked:true});
  var _avs=(card&&card.zip)||custZip(c);
  var ctx=Object.assign({ brand:card.brand, last4:card.last4,
    exp:String(card.exp||'').replace(/\D/g,''), expiry:String(card.exp||'').replace(/\D/g,''),
    cof:(unattended?'M':'C'), cofscheduled:(unattended?'Y':'N'),
    name:((c&&((c.first||'')+' '+(c.last||'')).trim())||undefined), postal:(_avs?String(_avs).replace(/[^0-9A-Za-z]/g,'').slice(0,9):undefined),
    cid:(c&&c.id)||'', store:(card.store!=null?card.store:((c&&c.mainStore!=null)?c.mainStore:homeStore())) }, extra||{});
  return payChargeToken(card.token, cents, ctx).then(function(res){
    if(res&&res.status==='approved'){ try{ cardMarkVerified(c,card); }catch(e){} }
    else if(cardBankDeclined(res)){ try{ cardMarkDeclined(c,card,res); }catch(e){} }
    return res; });
}
/* @order — the piece count, falling back to the number of lines when nothing was counted */
function orderPieces(o){ return (o && o.pieceCount!=null) ? o.pieceCount : ((o&&o.lines||[]).length); }
var COLLECT_REASON={'card-declined':'💳 Card declined','deferred':'🛍 PNP — picked up, not paid','link-sent':'🔗 Card link sent','account':'🧾 On account','no-card':'💳 No card on file','not-charged':'💳 Card not charged','card-unconfirmed':'⚠️ Card answer lost — HELD, do NOT collect'};
var CHASE_ANYWAY=['card-declined','link-sent','card-unconfirmed'];
/* @money @collections — raise a labelled chase record, so no order can end as a silent zero */
function collectionAdd(o,c,amount,method,reason,detail){ try{
  DB.collections=DB.collections||[]; var amt=Math.round((Number(amount)||0)*100)/100;
  var _payer=c?billCust(c):null;
  if(_payer && billsMonthly(_payer) && CHASE_ANYWAY.indexOf(reason||'')<0){
    logEvent('On account — not chased', (o&&o.number||'')+' · '+money(amt)+' → '+custName(_payer)+
      "'s account. Billed on the monthly statement, so it is not added to the chase list.");
    return;
  }
  DB.collections.push({ id:uid(), ts:Date.now(), customerId:(c&&c.id)||'', customerName:(c?custName(c):''), phone:(c&&c.phone)||'', storeId:(o&&o.storeId)||(c&&c.mainStore)||homeStore(), orderId:(o&&o.id)||'', orderNumber:(o&&o.number)||'', pieces:(o?orderPieces(o):0), amount:amt, method:method||'', reason:reason||'', detail:detail||'', by:(empName()||'—'), status:'open' });
  logEvent('Needs collection', (o&&o.number||'')+' · '+money(amt)+' · '+(COLLECT_REASON[reason]||reason||'')+(detail?' ('+detail+')':''));
}catch(e){} }
/* @money @ar — what a customer owes according to the append-only ledger */
function ledgerNet(cid){
  return Math.round((DB.ledger||[]).filter(function(l){ return l && l.customerId===cid; })
    .reduce(function(t,l){
      var a=+l.amount||0, ty=String(l.type||'').toLowerCase();
      return t + ((ty==='credit'||ty==='payment'||ty==='writeoff'||ty==='write-off') ? -a : a);
    },0)*100)/100;
}
/* @money @ar — what the ledger says a customer owes, never below zero */
function owedByRecord(cid){
  return Math.max(0, ledgerNet(cid));
}
/* @money @ar @invariant — refuses a charge bigger than the ledger says is owed, and says so when the balance field and the ledger disagree */
function collectGuard(cid, cents, opts){
  opts = opts || {};
  var amt = Math.round((Number(cents) || 0)) / 100;
  if (!(amt > 0)) return { ok:true };
  var c = cust(cid); if (!c) return { ok:true };
  var led = (DB.ledger || []).filter(function(l){ return l && l.customerId === cid; });
  if (!led.length) return { ok:true };
  var owed = owedByRecord(cid);
  var field = Math.max(0, Math.round(((c.balance || 0)) * 100) / 100);
  if (amt <= owed + 0.005) return { ok:true, owed:owed };
  var why = 'The ledger says ' + esc(((c.first||'')+' '+(c.last||'')).trim()) + ' owes ' + money(owed) +
    ', but this would charge ' + money(amt) + '.' +
    (Math.abs(field - owed) > 0.005 ? ' Their balance says ' + money(field) + ' — the two disagree, which is how a paid debt gets collected twice.' : '');
  return { ok:false, owed:owed, field:field, why:why };
}
/* @money @ar — asks the append-only ledger whether a debt is already settled, because a balance field can lie and once did */
function collectOK(cid, cents, opts){
  opts = opts || {};
  var g = collectGuard(cid, cents, opts);
  if (g.ok) return true;
  try{ logEvent('Collection blocked — the records say it is already paid',
    g.why + ' · ' + (opts.unattended ? 'unattended, refused outright' : 'asked the operator first') + ' · by ' + (empName()||'—')); saveDB(); }catch(e){}
  if (opts.unattended) return false;
  return confirm('⚠ ' + g.why.replace(/<[^>]+>/g,'') + '\n\nThe ledger is append-only and cannot be rolled back by a sync, so it is the more reliable of the two.\n\nCharge it anyway?');
}
/* @money @card */
function cardHeldWords(res){ if(res&&res.alreadyBooked) return 'This card charge is already on the books — nothing was charged again. Give this tablet a few seconds to catch up, then re-open it.'; if(res&&res.bookingNow) return 'The office is booking this card charge right now — nothing was charged again. Give it a minute, then re-open it.'; var m=String((res&&res.message)||'').replace(/\s*—?\s*[Nn]othing was sent this time\.?\s*$/,'.').replace(/\.\.$/,'.'); if((res&&res.heldState==='inflight') || /Do NOT charge the card again/.test(m)) return 'Not charged — nothing was sent. '+m; return 'Not charged — nothing was sent. This customer has an earlier card charge being checked: '+(m||'an earlier card charge has no confirmed answer.')+' Settle it in Admin → Devices → 💳 Card answers being checked (or its ⚠ record on the chase list), then try again.'; }
/* @money @card @render */
function payHeldModal(res){ logEvent((res&&(res.alreadyBooked||res.bookingNow))?'Card not charged again':'Card not charged', cardHeldWords(res));
  modal('<div style="text-align:center"><div style="font-size:44px">↩️</div><h2 style="margin:4px 0;color:#1f5fa8">'+((res&&res.alreadyBooked)?'Already on the books — nothing charged again':(res&&res.bookingNow)?'Being booked by the office — nothing charged again':'Not charged — nothing was sent')+'</h2><p style="font-size:15px;max-width:440px;margin:6px auto">'+esc(cardHeldWords(res))+'</p><div class="row mid" style="margin-top:10px;gap:10px"><button class="back" onclick="closeModal()">Close</button></div></div>'); }
