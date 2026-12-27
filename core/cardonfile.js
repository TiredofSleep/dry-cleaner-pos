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
/* @card @money @customer — a declined card, its warnings, and adding a card (src/cardonfile/02-decline.js) */
/* @money @card — the decline screen */
function payDeclineModal(res, title, retryHtml){ if(res && res.cardHeld){ payHeldModal(res); return; } if(cardUnclear(res)){ payUnclearModal(Object.assign({},res||{},{status:'unknown'}),{}); return; } if(res&&res.safeRetry){ payUnclearModal(res,{declineRetryHtml:retryHtml}); return; }
  var _ours=!!(res&&res.requestRejected);
  if(_ours){ title='Not the card — our system'; }
  var msg=(res&&res.message)?esc(res.message):'Card declined'; var sub=_ours?'⚠ This was NOT declined by the bank and the customer was NOT charged. The POS sent the payment company something it would not accept, so the charge never reached the card. Try again — if it repeats, this needs fixing in the software, not another card.':(res&&res.status==='declined')?'The bank declined this card. No money was taken.':'No money was taken.';
  modal('<div style="text-align:center"><div style="font-size:44px">❌</div><h2 style="color:#c0392b;margin:4px 0">'+esc(title||'Declined')+'</h2><p style="font-size:16px;font-weight:700;color:#c0392b;margin:2px 0">'+msg+'</p><p class="muted" style="max-width:360px;margin:4px auto 0">'+sub+'</p></div><div class="row" style="justify-content:center;gap:8px;margin-top:14px">'+(retryHtml||'')+'<button class="back" onclick="closeModal()">Close</button></div>'); }
/* @money @card — an answer that is NOT a bank decline */
function payUnclearModal(res, opts){ opts=opts||{}; var unk=res.status==='unknown';
  logEvent(unk?'⚠ Card charge UNCONFIRMED':'Card not charged', (opts.who?opts.who+' · ':'')+(res.message||'')+(res.orderid?' · CardPointe order '+res.orderid:''));
  modal('<div style="text-align:center"><div style="font-size:44px">'+(unk?'⚠️':'↩️')+'</div>'+
    '<h2 style="margin:4px 0;color:'+(unk?'#c0392b':'#1f5fa8')+'">'+(unk?'Do NOT run the card again':res.short?'Not enough on this card — nothing was charged':'Not charged — safe to try again')+'</h2>'+
    '<p style="font-size:15px;max-width:440px;margin:6px auto">'+esc(res.message||'')+'</p>'+
    (unk?'<p class="muted" style="max-width:440px;margin:6px auto">The card may or may not have been charged. Check CardPointe (or call the office) before taking any other payment for this.</p>':'')+
    (res.orderid?'<p class="muted" style="font-size:12px;margin:2px">CardPointe order '+esc(res.orderid)+'</p>':'')+
    '<div class="row mid" style="margin-top:10px;gap:10px">'+((!unk&&opts.declineRetryHtml)?opts.declineRetryHtml:'')+'<button class="back" onclick="closeModal()">Close</button></div></div>'); }
/* @money @card — a card that just went through is no longer unverified */
function cardMarkVerified(c,card){ try{ if(card&&card.unverified){ delete card.unverified; card.verifiedAt=Date.now(); if(c) c._t=hlcNow(); logEvent('Card verified by charge', (c?c.first+' '+c.last:'')+' · ····'+(card.last4||'')); } }catch(e){} }
/* @money @card — a real bank refusal */
function cardBankDeclined(res){ return !!(res && res.status==='declined' && !res.duplicateBlocked && !res.requestRejected && !res.safeRetry && !res.notSent); }
/* @money @card — an unclear card answer */
function cardUnclear(res){ if(!res) return true; if(res.status==='approved' || res.cardHeld || res.duplicateBlocked || res.requestRejected || res.safeRetry || res.off || res.notSent || res.neverSent) return false; return res.status!=='declined'; }
/* @money @card — stamps a bank refusal onto the CARD record itself, once per retref however many hands report it */
function cardMarkDeclined(c, card, res){
  if(!c || !card) return;
  var _ref = String((res && (res.ref||res.retref)) || '');
  if(_ref && card.lastDeclineRef === _ref) return;
  if(_ref) card.lastDeclineRef = _ref;
  card.declines = (Number(card.declines)||0) + 1;
  card.lastDeclineAt = Date.now();
  card.lastDeclineWhy = String((res && (res.message||res.resptext)) || 'Decline').slice(0,80);
  delete card.unverified;
  c._t = hlcNow();
  try{ saveDB(); }catch(e){}
}
/* @money @card @render */
function cardWarnHtml(card, okAt){
  var n=Math.floor(Number(card&&card.declines)||0); if(!(n>0)) return '';
  if(!cardRefusedSince(card, okAt)) return '';
  var at=Math.round(Number(card.lastDeclineAt)||0), day='';
  if(at>0){ try{ var p=new Date(at).toLocaleDateString('en-US',{timeZone:SHOP.TIMEZONE,year:'numeric',month:'2-digit',day:'2-digit'}).split('/'); day=p.length===3?fmtDate(p[2]+'-'+p[0]+'-'+p[1]):'';   }catch(e){ day=''; } if(!day) day=fmtDate(isoLocal(new Date(at))); }
  var box='<div class="cof-warn" style="background:#fdeaea;border:1px solid #e3b6b3;border-radius:6px;padding:7px 9px;margin-top:6px;font-size:13px;color:#8a2f28">';
  if(cardDeclineLost(card)) return box+
    '⚠️ The answer to this card\'s last try'+(day?', on '+esc(day)+',':'')+' was lost (a connection problem) — the bank did not say no. '+
    'Check the card\'s charges before charging it again.</div>';
  return box+
    '⚠️ This card was declined '+esc(n)+' time'+(n>1?'s':'')+(day?', last on '+esc(day):'')+' — "'+esc(card.lastDeclineWhy||'Decline')+'". '+
    'A saved card only proves the account exists; the bank decides each charge. Ask them to check with their bank, '+
    'or take another way to pay.</div>';
}
/* @money @card — whether a saved card's last stamped answer was lost on the way */
function cardDeclineLost(card){ return /failed to execute|json|networkerror|failed to fetch|timeout|timed out|abort|load failed|could not reach|expected pattern|network|processor not ready/i.test(String((card&&card.lastDeclineWhy)||'')); }
/* @money @card */
function cardRefusedSince(card, okAt){
  if(typeof okAt==='function') okAt=okAt();
  var ok=Number(okAt); if(okAt==null||!(ok>0)) return true;
  var at=Number(card&&card.lastDeclineAt)||0; return !(at>0)||at>ok;
}
/* @card @customer @render */
function cardDeclinePill(card, okAt){
  var n=Math.floor(Number(card&&card.declines)||0);
  return (n>0&&cardRefusedSince(card, okAt))?' <span class="pill cof-declined" style="background:#c0392b;color:#fff">⚠ '+(cardDeclineLost(card)?'last answer lost':'declined '+esc(n)+'×')+'</span>':'';
}
/* @money @card — the decline screen at the COUNTER */
function cardOnFileDeclined(cid,res){ var c=cust(cid); if(!c) return;
  if(cardBankDeclined(res)){ try{ cardMarkDeclined(c, defaultCard(c), res); }catch(e){} }
  logEvent('Card on file declined', custName(c)+(res&&res.message?' · '+res.message:''));
  modal('<div style="text-align:center"><div style="font-size:40px">❌</div><h2 style="color:#c0392b;margin:4px 0">Card on file declined</h2><p class="muted" style="max-width:410px;margin:0 auto">'+((res&&res.message)?esc(res.message):'The bank declined this card')+'. No money was taken.</p></div>'+
    '<div style="display:flex;flex-direction:column;gap:8px;margin-top:14px">'+
      '<button class="btn" style="background:#c0392b;color:#fff;border-color:#c0392b;padding:13px;font-size:16px" onclick="pickupDeclineToAR(\''+cid+'\')">📋 Send to A/R — bill them &amp; hand off</button>'+
      '<button class="btn green" style="padding:12px" onclick="closeModal();payCashCalc(\''+cid+'\')">💵 Take cash instead</button>'+
      '<button class="btn" style="padding:12px" onclick="closeModal();payCard(\''+cid+'\')">💳 Try another card (reader)</button>'+
    '</div>'+
    '<div class="row end"><button class="back" onclick="closeModal();go(\'pickup\',{customerId:\''+cid+'\'})">Cancel</button></div>'); }
/* @card @customer @render — the customer card's Cards on file panel */
function custCardsHtml(c, cid){
  var h=''; h+='<div style="margin-top:12px;border-top:1px solid #e6ebf2;padding-top:10px"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><h3 style="margin:0">💳 Cards on file ('+(c.cards||[]).length+')</h3>'+(payActive().vault?'<div class="row" style="gap:6px">'+((custOwedNow(billCust(c)||c)>0.004||openCollections().some(function(x){ return x.customerId===c.id; }))?'<button class="btn green" onclick="payLinkAsk(\''+cid+'\')" title="Text or email a link to pay what they owe, once">💵 Pay link</button>':'')+'<button class="btn" onclick="cardLinkRequest(\''+cid+'\')" title="Text or email the customer a secure link to add their own card — they type it into the processor\'s secure page, never seen by us">🔗 Send a link</button><button class="btn" onclick="addCardOnFile(\''+cid+'\')">➕ Add card</button></div>':'')+'</div>';
  if(!(c.cards||[]).length) h+='<p class="muted">'+(payActive().vault?'None saved — add one to bill fast'+(c.isAccount?' or run the account balance.':'.'):'None saved. Turn on Simulator or a live processor in Settings → Card processing to save cards.')+'</p>';
  else { (c.cards||[]).forEach(function(card){ var ok1049=function(){ return cardOkAt(card, c.id); };   h+='<div class="list-item"><div>'+esc(payCardBrandMask(card))+(card.label?' <b>'+esc(card.label)+'</b>':'')   +(card.exp?' <span class="muted">exp '+esc(card.exp)+'</span>':'')+(card.default?' <span class="pill ready">default</span>':'')+(card.unverified?' <span class="pill" style="background:#e8a13a;color:#fff" title="Saved without a bank test (their bank refuses typed-in test charges) — the first real charge is the test">⚠ unverified</span>':'')+(card.verifiedAt?' <span class="pill ready" title="Verified '+esc(new Date(card.verifiedAt).toLocaleDateString())+' — $0, no charge">✓ valid</span>':'')+cardDeclinePill(card,ok1049)+cardWarnHtml(card,ok1049)+'</div><div class="right">'+(payProviderId()==='cardpointe'||payProviderId()==='sim'?'<button class="btn" onclick="verifyCardOnFile(\''+cid+'\',\''+card.id+'\')" title="Ask the bank if this card is valid — $0, no charge, nothing to void">🔍 Test</button> '+'<button class="btn" onclick="cofPreflight(\''+cid+'\',\''+card.id+'\')" title="Check that BOTH ways of charging a saved card are accepted — attended, and the monthly auto-charge. Two $0 checks, no money moves.">🔒 Setup</button> ':'')+((c.isAccount||((c.balance||0)>0.005))?'<button class="btn" onclick="chargeCardOnFile(\''+cid+'\',\''+card.id+'\')">Charge balance</button> ':'')+(can('admin')?'<button class="back" onclick="removeCardOnFile(\''+cid+'\',\''+card.id+'\')">🗑</button>':'')+'</div></div>'; }); }
  h+='<p class="help">🔒 Only a secure token is stored here — never the real card number.</p></div>'; return h;
}
/* @money @card — save a card for this customer, by whichever method the shop is set up for */
function addCardOnFile(cid){ var c=cust(cid); if(!c) return; var prov=payActive();
  if(payProviderId()==='cardpointe'){ addCardChoose(cid); return; }
  if(!prov.vault){ toast('Switch to Simulator or a live processor (Settings → Card processing) to save cards'); return; }
  modal('<h2>💾 Save a card on file</h2><p class="help">'+(payProviderId()==='sim'?'🧪 Simulator — pretends to capture a card.':'Customer taps/inserts on the reader, or enters it on a secure link. Only a token comes back.')+'</p>'+_payWaitHtml('📲 Capturing card…')+'<div class="row" style="justify-content:flex-end"><button class="back" onclick="customerCard(\''+cid+'\')">Cancel</button></div>');
  paySaveCard({cid:cid}).then(function(res){
    c=cust(cid)||c;
    if(!res || res.status==='error' || !res.token){ toast('⚠ '+((res&&res.message)||'Could not save card')); customerCard(cid); return; } c.cards=c.cards||[]; var card={id:uid(),token:res.token,brand:res.brand,last4:res.last4,exp:res.exp||'',addedBy:empName()||'—',addedAt:Date.now(),default:!c.cards.length}; c.cards.push(card); logEvent('Card saved',c.first+' '+c.last+' · '+payCardBrandMask(card)+' · '+payProviderLabel()); saveDB(); toast('💳 Card saved'); customerCard(cid); }); }
/* @money @card — asks how the customer is giving the card */
function addCardChoose(cid){ var c=cust(cid); if(!c) return;
  modal('<h2>💾 Save a card on file</h2><p class="muted">How is '+esc((c.first||'the customer'))+' giving you the card?</p>'+
    '<div style="display:flex;flex-direction:column;gap:10px;margin-top:8px">'+
      '<button class="btn green" style="padding:14px" onclick="addCardOnFileTerminal(\''+cid+'\',\'present\')">🧍 Customer is here — <b>tap / insert</b> on the reader</button>'+
      '<button class="btn" style="padding:14px" onclick="addCardOnFileTerminal(\''+cid+'\',\'keyed\')">📞 Over the phone — <b>key it in</b> on the terminal</button>'+
    '</div>'+
    '<p class="help">Either way, the card number is entered <b>on the terminal</b>, never typed into this app. Saving a card does <b>not</b> charge it.</p>'+
    '<div class="row" style="justify-content:flex-end;margin-top:6px"><button class="back" onclick="customerCard(\''+cid+'\')">Cancel</button></div>'); }
/* @money @card — asks the card's BILLING zip first, then hands off to the terminal read */
function addCardOnFileTerminal(cid, entry){ var c=cust(cid); if(!c) return;
  askText({title:'💳 Billing ZIP for this card', message:'The ZIP where THIS card\'s statement goes — it may not match the home address on file. Leave blank if they don\'t know it; the card still saves.', label:'Billing ZIP', value:custZip(c), ok:'Continue ▶'}, function(zp){
    zp=String(zp||'').trim(); window.__cardZip=(/^\d{5}(-\d{4})?$/.test(zp))?zp:'';
    _addCardOnFileTerminalGo(cid, entry); }); }
/* @money @card — reads the card on this station's terminal */
function _addCardOnFileTerminalGo(cid, entry){ var c=cust(cid); if(!c) return; var pid=payProviderId(); entry=(entry==='keyed')?'keyed':'present';
  if(pid==='sim'){ modal('<h2>💾 Save a card on file</h2>'+_payWaitHtml('🧪 Simulator — capturing…')); paySaveCard({cid:cid}).then(function(res){ _saveCardResult(cid,res); }); return; }
  if(pid!=='cardpointe'){ toast('Card-on-file needs the CardPointe terminal'); return; }
  var store=homeStore(); var runId=uid(); window.__cardRun={id:runId,store:store};
  var wait = entry==='keyed' ? '⌨️ Key the card number + expiration on the terminal…' : '📲 Tap / insert the card on the reader…';
  modal('<h2>💾 Save a card on file</h2>'+_payWaitHtml(wait)+'<p class="help" style="text-align:center">'+(entry==='keyed'?'Enter the card <b>on the terminal keypad</b>.':'Read on the terminal.')+' Only a secure token is stored, never the number. <b>No charge.</b></p><div class="row" style="justify-content:center;margin-top:8px"><button class="back" onclick="payReaderCancel(\''+cid+'\')">Cancel</button></div>');
  _payHub('save-card',{provider:'cardpointe',present:true,context:{store:store,entry:entry}}).then(function(r){ if(!window.__cardRun||window.__cardRun.id!==runId) return; window.__cardRun=null;
    var res=(r&&r.result)||r; if(!res||res.status!=='approved'||!res.token){
      modal('<div style="text-align:center"><div style="font-size:38px">⚠️</div><h2 style="margin:4px 0">Card not saved</h2><p class="muted">'+esc((res&&res.message)||(r&&r.error)||'Could not read the card')+'</p></div>'+
      (entry==='keyed'?'<div style="background:#fff6e6;border:1px solid #c47f17;border-radius:8px;padding:9px 11px;margin:8px 0;font-size:13px"><b>Typed-in cards get refused by some banks</b> (Mastercard especially) — that is the bank, not the card. What works instead:<br>• <b>Tap / insert the physical card</b> — a chip read is never refused this way<br>• <b>🔗 Text them a card link</b> — they enter it on their own phone</div>':'')+
      '<div style="display:flex;flex-direction:column;gap:8px;margin-top:6px">'+
        (entry==='keyed'?'<button class="btn green" style="padding:11px" onclick="closeModal();cardLinkSend(\''+cid+'\')">🔗 Send them a card link</button>':'')+
        '<div class="row" style="justify-content:center;gap:8px"><button class="back" onclick="customerCard(\''+cid+'\')">Close</button><button class="btn" onclick="addCardChoose(\''+cid+'\')">↻ Try again</button></div></div>'); return; }
    _saveCardResult(cid,res,store); }); }
/* @money @card — keeps the token the terminal returned as a saved card with its billing zip, then asks the bank to check it with $0 */
function _saveCardResult(cid,res,store){ var c=cust(cid); if(!c) return; if(!res||res.status==='error'||!res.token){ toast('⚠ '+((res&&res.message)||'Could not save card')); customerCard(cid); return; } c.cards=c.cards||[]; var card={id:uid(),token:res.token,brand:res.brand,last4:res.last4,exp:res.exp||'',store:(store!=null?store:homeStore()),addedBy:empName()||'—',addedAt:Date.now(),unverified:true,default:!c.cards.length};
  if(window.__cardZip){ card.zip=window.__cardZip; if(!c.zip) c.zip=window.__cardZip; window.__cardZip=null; }
  c.cards.push(card); logEvent('Card saved',c.first+' '+c.last+' · '+payCardBrandMask(card)+' · '+payProviderLabel()); saveDB();
  if(!String(card.exp||'').replace(/\D/g,'')){ card.noExp=true; logEvent('⚠ Card saved with NO expiry', c.first+' '+c.last+' · ····'+(card.last4||'')+' — cannot be charged until re-saved on the terminal'); toast('⚠ Card saved but the terminal sent no expiry — re-save it before charging'); }
  else toast('💳 Card saved — checking it with the bank…');
  try{
    if(card && card.token && payActive().verify){
      payVerify({token:card.token, cid:cid, store:(card.store!=null?card.store:(c.mainStore!=null?c.mainStore:homeStore())),
                 brand:card.brand, last4:card.last4, exp:card.exp,
                 name:(((c.first||'')+' '+(c.last||'')).trim())||undefined,
                 postal:(card.zip||custZip(c))||undefined}).then(function(vr){
        var cc=cust(cid); if(!cc) return;
        var cd=(cc.cards||[]).filter(function(x){ return x && x.token===card.token; })[0]; if(!cd) return;
        if(vr && vr.status==='approved'){
          cd.unverified=false; cd.verifiedAt=Date.now(); cd.verifiedBy=(vr.via||'$0 account check');
          logEvent('Card verified', custName(cc)+' · '+payCardBrandMask(cd)+' · '+(vr.via||'$0 account check'));
        } else {
          delete cd.verifiedAt;
          cd.unverified=true;
          cd.lastVerifyWhy=String((vr&&vr.message)||'the bank would not confirm it').slice(0,80);
          logEvent('⚠ Card saved UNVERIFIED', custName(cc)+' · '+payCardBrandMask(cd)+' · '+cd.lastVerifyWhy);
        }
        cc._t=hlcNow(); try{ saveDB(); }catch(e){}
        if(state.screen==='pickup'||document.getElementById('custCardBody')) try{ customerCard(cid); }catch(e){}
      }).catch(function(){});
    }
  }catch(e){}
  customerCard(cid); }
/* @money @card — keeps a typed-in card as UNVERIFIED because the bank refuses test charges on those */
function cardSaveUnverified(cid,tok,exp){ var c=cust(cid); if(!c||!tok) return; c.cards=c.cards||[];
  var card={id:uid(),token:tok,brand:'Card',last4:String(tok).slice(-4),exp:(exp?exp.slice(0,2)+'/'+exp.slice(-2):''),addedBy:empName()||'—',addedAt:Date.now(),default:!c.cards.length,unverified:true};
  c.cards.push(card); c._t=hlcNow();
  logEvent('Card saved UNVERIFIED', c.first+' '+c.last+' · ····'+card.last4+' — bank refuses typed-in test charges (3DS); first real charge is the test');
  saveDB(); closeModal(); toast('💳 Card saved (unverified) — the first real charge proves it'); customerCard(cid); }
/* @money @card — the address of the processor's secure card-entry box, on the hub's live or test site */
function cpTokenizerUrl(){ var ph=window.__payHub||{}, cp=payCfg().cardpointe||{}; var site=ph.site||cp.site||'fts'; var prod=(String(ph.env||cp.env||'uat').toLowerCase()==='prod'); var host=site+(prod?'':'-uat')+'.cardconnect.com';
  var css='body{margin:0;font-family:Segoe UI,Arial,sans-serif}input{width:100%;box-sizing:border-box;font-size:16px;padding:11px;border:1px solid #cfd8e3;border-radius:8px;margin:3px 0;-webkit-appearance:none}';
  return 'https://'+host+'/itoke/ajax-tokenizer.html?useexpiry=true&usecvv=true&cardnumbernumericonly=true&formatinput=true&enhancedresponse=true&tokenizewheninactive=true&inactivityto=800&css='+encodeURIComponent(css); }
/* @money @card — stop listening to the tokenizer iframe */
function cpIframeClose(){ if(window.__cpMsg){ try{ window.removeEventListener('message',window.__cpMsg,false); }catch(e){} window.__cpMsg=null; } }
/* @money @card — listens to the processor's secure card box for the token, expiry and CVV, trusting only that site's messages */
function cpIframeListen(){ cpIframeClose(); window.__cpTok=null; window.__cpExp=''; window.__cpCvv='';
  window.__cpMsg=function(ev){ if(String(ev.origin||'').indexOf('cardconnect.com')<0) return;
    var d=ev.data; if(typeof d==='string'){ try{ d=JSON.parse(d); }catch(e){ return; } } if(!d||typeof d!=='object') return;
    var tok=d.token||d.message||''; var st=document.getElementById('cpstatus'); var btn=document.getElementById('cpgo');
    var err=d.validationError||((d.errorCode&&d.errorCode!=='0')?(d.errorMessage||''):'');
    if(tok && !d.validationError){ window.__cpTok=tok; window.__cpExp=d.expiry||''; window.__cpCvv=d.cvv||d.cvv2||''; if(btn)btn.disabled=false; if(st){ st.textContent='✓ Card captured — ready'; st.style.color='#1d7a3e'; } }
    else { window.__cpTok=null; if(btn)btn.disabled=true; if(st){ st.textContent=err?('⏳ '+err):'Enter the card above…'; st.style.color='#a86412'; } } };
  window.addEventListener('message',window.__cpMsg,false); }
/* @money @card — the secure card box with name-on-card and billing zip fields under it */
function cpCardFields(c){ return '<iframe id="cpiframe" src="'+cpTokenizerUrl()+'" style="width:100%;height:172px;border:0;background:#fff;border-radius:8px" title="Secure card entry"></iframe>'+
  '<div class="grid2"><div><label>Name on card</label><input id="cpname" value="'+esc(((smsGreetName(c)||'')+' '+((c&&c.last)||'')).trim())+'"></div><div><label>ZIP (AVS)</label><input id="cpzip" inputmode="numeric" value="'+esc(custZip(c))+'"></div></div>'+
  '<div id="cpstatus" class="help" style="margin-top:6px">Enter the card above…</div>'; }
/* @money @card — the dialog to type a card into the processor's secure box and save it on file */
function addCardOnFileIframe(cid){ var c=cust(cid); if(!c) return;
  modal('<h2>💾 Save a card on file</h2><p class="help">Typed into Fiserv\'s secure box — only a token is stored, never the card number.</p>'+cpCardFields(c)+
    '<div class="row end"><button class="back" onclick="cpIframeClose();customerCard(\''+cid+'\')">Cancel</button><button class="btn green" id="cpgo" disabled onclick="addCardOnFileIframeRun(\''+cid+'\')">💾 Save card</button></div>');
  cpIframeListen(); }
/* @money @card @sms — checking a new card, charging it, removing it (src/cardonfile/03-add-and-charge.js) */
/* @money @card — saves the card typed into the secure box */
function addCardOnFileIframeRun(cid){ var c=cust(cid); if(!c) return; var tok=window.__cpTok; if(!tok){ toast('Enter the card first'); return; } var exp=window.__cpExp||''; var cvv=window.__cpCvv||'';
  var _nm=(val('cpname')||'').trim(); var _zp=(val('cpzip')||'').trim();
  if(/^\d{5}(-\d{4})?$/.test(_zp) && c.zip!==_zp){ c.zip=_zp; c._t=hlcNow(); }
  cpIframeClose();
  function store(brand,last4){ c.cards=c.cards||[]; var card={id:uid(),token:tok,brand:brand||'Card',last4:last4||String(tok).slice(-4),exp:(exp?exp.slice(0,2)+'/'+exp.slice(-2):''),addedBy:empName()||'—',addedAt:Date.now(),default:!c.cards.length};
    if(/^\d{5}(-\d{4})?$/.test(_zp)) card.zip=_zp;     c.cards.push(card); logEvent('Card saved',c.first+' '+c.last+' · ····'+(last4||String(tok).slice(-4))); saveDB(); toast('💳 Card saved'); customerCard(cid); }
  if(payProviderId()==='cardpointe'){
    modal('<h2>💾 Saving card…</h2>'+_payWaitHtml('Verifying the card (CVV) before saving'));
    payChargeToken(tok,0,{exp:exp,expiry:exp,cvv2:cvv,capture:'N',cof:'C',cofscheduled:'N',ecomind:'E',cid:cid,store:payStore(cid),name:_nm||undefined,postal:(_zp?_zp.replace(/[^0-9A-Za-z]/g,'').slice(0,9):undefined)}).then(function(res){
      if(res && res.status==='approved'){ store(res.brand,res.last4); }
      else { var _vm=(res&&res.message)||'declined'; try{ logEvent('Card save declined', c.first+' '+c.last+' · '+_vm); }catch(_e){}
        modal('<h2>⚠ Card not verified</h2><p class="muted" style="margin:0 0 8px">The bank said: <b>'+esc(_vm)+'</b></p>'
          +(function(){
             var _t=String(_vm||'').toLowerCase();
             var _testRefusal=/3ds|3-d|secure|authentic|not\s*permitted|cvv|verification|zero|\$0/.test(_t);
             if(_testRefusal) return '<p class="help">This bank refuses <b>test</b> charges, not the card. The number is already safely tokenized, so you can <b>save it anyway</b> — the first real charge (delivery or balance) becomes the test.</p>';
             return '<p class="help"><b>The bank declined the card itself</b>, so saving it would only move the problem to a delivery. They need to give you a <b>different card</b> — send them a <b>🔗 link</b> and they enter it themselves (that page can also satisfy a bank that wants the cardholder to confirm). If they happen to be standing in front of you, tapping it on the terminal works too.</p>';
           })()
          +'<div style="display:flex;flex-direction:column;gap:8px;margin-top:6px">'
          +'<button class="btn green" style="padding:14px" onclick="cardSaveUnverified(\''+cid+'\','+jsArg(tok)+','+jsArg(exp)+')">💾 Save anyway — first real charge is the test</button>'
          +'<button class="btn" onclick="closeModal();addCardOnFileIframe(\''+cid+'\')">↻ Try typing it again</button>'
          +'<button class="back" onclick="closeModal();customerCard(\''+cid+'\')">Cancel</button></div>'); }
    });
    return;
  }
  store('Card',String(tok).slice(-4)); }
/* @money @card — tests a saved card with the bank for $0.00 */
function verifyCardOnFile(cid,cardId){ if(!chargeGuard()) return; var c=cust(cid); if(!c) return; var card=(c.cards||[]).find(function(x){return x.id===cardId;}); if(!card){ toast('Card not found'); return; }
  modal('<h2>🔍 Testing card…</h2>'+_payWaitHtml('Checking with the bank — $0.00, no charge'));
  payVerify({token:card.token, cid:cid, store:(card.store!=null?card.store:(c.mainStore!=null?c.mainStore:homeStore())), brand:card.brand, last4:card.last4, exp:card.exp}).then(function(res){
    if(res && res.status==='approved'){ card.verifiedAt=Date.now(); logEvent('Card verified ($0)', c.first+' '+c.last+' · '+payCardBrandMask(card)+' · valid, no charge'); saveDB();
      modal('<div style="text-align:center"><div style="font-size:46px">✅</div><h2 style="color:#2e8b57;margin:4px 0">Card is valid</h2><p class="muted" style="max-width:360px;margin:0 auto">'+esc(payCardBrandMask(card))+' — the bank approved a <b>$0.00</b> check. Nothing was charged and there is <b>nothing to void</b>.</p></div><div class="row" style="justify-content:center;margin-top:14px"><button class="btn green" onclick="customerCard(\''+cid+'\')">Done</button></div>'); return; }
    logEvent('Card test failed', c.first+' '+c.last+' · '+payCardBrandMask(card)+(res&&res.message?' · '+res.message:''));
    payDeclineModal(res,'Card did not pass','<button class="btn" onclick="customerCard(\''+cid+'\')">Back</button>'); }); }
/* @money @card — two $0 checks that the processor accepts both kinds of saved-card charge */
function cofPreflight(cid, cardId){
  var c=cust(cid); if(!c) return;
  var card=(c.cards||[]).find(function(x){ return x.id===cardId; }); if(!card){ toast('Card not found'); return; }
  var exp=String(card.exp||'').replace(/[^0-9]/g,'');
  var st=(card.store!=null?card.store:((c.mainStore!=null)?c.mainStore:homeStore()));
  var nm=((c.first||'')+' '+(c.last||'')).trim();
  var base={expiry:exp, exp:exp, capture:'N', ecomind:'E', cid:cid, store:st, name:nm,
    postal:(c.zip?String(c.zip).replace(/[^0-9A-Za-z]/g,'').slice(0,9):undefined)};
  modal('<h2>💳🔒 Checking the card-on-file setup</h2>'+_payWaitHtml('Two $0 checks — no money moves, nothing to void'));
  function row(label,note,r){
    var ok=r&&r.status==='approved';
    return '<div class="list-item"><div style="flex:1"><b>'+esc(label)+'</b><br><span class="muted" style="font-size:12px">'+esc(note)+'</span></div>'+
      '<div style="text-align:right;white-space:nowrap">'+(ok?'<b style="color:#1d7a3e">✓ accepted</b>':'<b style="color:#c0392b">✕ '+esc((r&&(r.message||r.status))||'no answer')+'</b>')+'</div></div>';
  }
  Promise.all([
    payStoredCheck(card.token, Object.assign({}, base, {cof:'C', cofscheduled:'N'})),
    payStoredCheck(card.token, Object.assign({}, base, {cof:'M', cofscheduled:'Y'}))
  ]).then(function(res){
    var rc=res[0], rm=res[1];
    return (function(){
      var bothOk=!!(rc&&rc.status==='approved')&&!!(rm&&rm.status==='approved');
      var h='<h2>💳🔒 Card-on-file setup</h2>';
      h+='<div class="panel" style="background:'+(bothOk?'#e7f6ec;border:1px solid #bfe6cd':'#fdeaea;border:1px solid #f3c4c1')+'">'+
        '<b>'+(bothOk?'✓ Both ways of charging a saved card are accepted':'⚠ One of them was refused — the reason is below')+'</b>'+
        '<div class="muted" style="font-size:13px;margin-top:2px">'+esc(payCardBrandMask(card))+' · '+esc(nm)+' · store '+esc(String(st))+' · $0.00 both times, nothing captured</div></div>';
      h+='<div class="panel">';
      h+=row('At the counter / on the route','Customer initiated · cof C · unscheduled — what every attended charge sends',rc);
      h+=row('Monthly auto-charge','Merchant initiated · cof M · scheduled — what runs when nobody is present',rm);
      h+='</div>';
      h+='<div class="panel"><p class="help">'+(bothOk
        ? 'Both sets of flags are accepted by the processor on this merchant account, so a real charge will not be refused for carrying them. Correctly flagged stored credentials also rate better and get declined less than plain online charges.'
        : 'A refusal here means the processor did not like those fields on this account. It does NOT mean the card is bad, and nothing was charged. Send me the exact wording above and I will change what we send.')+
        '</p></div>'+rowClose();
      modal(h);
      try{ logEvent('Card-on-file setup checked', nm+' · '+payCardBrandMask(card)+
        ' · counter: '+((rc&&rc.status)||'?')+' · monthly: '+((rm&&rm.status)||'?')+' · $0.00, nothing captured'); saveDB(); }catch(e){}
    })();
  }).catch(function(e){
    modal('<h2>💳🔒 Card-on-file setup</h2><div class="panel"><p>Could not complete the check: '+esc((e&&e.message)||'no answer from the hub')+'</p><p class="muted">Nothing was charged.</p></div>'+rowClose());
  });
}
/* @money @card — the dialog to charge a saved card against an account balance, store credit used first */
function chargeCardOnFile(cid,cardId){ var c=cust(cid); if(!c) return;
  var billed0=acctBilledOwed(c), credit0=creditToDebts(c); if(credit0>0) saveDB();     var card=(c.cards||[]).find(function(x){return x.id===cardId;}); if(!card) return; var held=heldBilled(c), bal=Math.max(0,Math.round(((c.balance||0)-held)*100)/100);
  var due=(billed0==null)?bal:Math.max(0, Math.min(bal, Math.round((billed0-credit0)*100)/100));
  modal('<h2>💳 Charge card on file</h2><p>'+esc(payCardBrandMask(card))+'</p>'+cardWarnHtml(card,function(){ return cardOkAt(card, c.id); })+'<label>Amount $</label><input id="cofamt" type="number" step="0.01" min="0" value="'+due.toFixed(2)+'" autofocus><p class="help">'+(billed0==null?'Pays down the account balance ('+money(bal)+' due).':'Billed (on a sent statement): <b>'+money(due)+'</b> of the '+money(bal)+' balance — current invoices stay on the account. Type more to pay them too.')+'</p>'+(held>0.004?'<p class="help" style="color:#c0392b">⚠ '+money(held)+' of the balance is HELD — a card charge with no confirmed answer (the chase list’s ⚠ record). It is not in this amount; do NOT charge it until it is looked up.</p>':'')+'<div class="row end"><button class="back" onclick="customerCard(\''+cid+'\')">Cancel</button><button class="btn green" onclick="chargeCardOnFileRun(\''+cid+'\',\''+cardId+'\')">Charge ▶</button></div>'); }
/* @money @card — charges a saved card against the account balance */
function chargeCardOnFileRun(cid,cardId){ if(!chargeGuard()) return;
  var _cc=cust(cid); if(_cc && creditToDebts(_cc)>0){ saveDB(); if((_cc.balance||0)<=0.005){ closeModal(); toast('✓ Paid from store credit — nothing charged'); customerCard(cid); return; } }
  if(!collectOK(cid, Math.round((Number(val('cofamt'))||0)*100))) return; var c=cust(cid); var card=(c.cards||[]).find(function(x){return x.id===cardId;}); if(!card) return; var amt=Math.round((Number(val('cofamt'))||0)*100)/100; if(amt<=0){ toast('Enter an amount'); return; }
  modal('<h2>💳 Charging…</h2>'+_payWaitHtml('📲 '+payCardBrandMask(card)));
  chargeSavedCard(c,card,Math.round(amt*100),{cof:'M',cofscheduled:'N', idem:idemKey('arpay',[cid, Math.round(amt*100), Math.round((c.balance||0)*100), payNonce(cid)])}).then(function(res){   if(!res || res.status!=='approved'){ if(!(res&&res.cardHeld)) logEvent(cardUnclear(res)?'⚠ Card charge UNCONFIRMED':(res&&res.safeRetry)?'Card not charged':'Card declined',c.first+' '+c.last+' · card on file '+payCardBrandMask(card)+(res&&res.message?' · '+res.message:'')); payDeclineModal(res,'Card on file declined','<button class="btn" onclick="chargeCardOnFile(\''+cid+'\',\''+cardId+'\')">↻ Try again</button>'); return; } var r=recordAccountPayment(c, amt, {clamp:false, note:'Card on file '+payCardBrandMask(card)+(res.auth?' · auth '+res.auth:''), method:'Card', flag:'account', res:res, card:card}); logEvent('Card on file charge',c.first+' '+c.last+' '+money(amt)+' · '+payCardBrandMask(card)+' · balance '+money(r.before)+' → '+money(r.after)); saveDB(); toast('✅ Charged '+money(amt)); customerCard(cid); }); }
/* @money @card — removes a saved card from a customer */
function removeCardOnFile(cid,cardId){ if(!can('admin')){ denyMsg(); return; } var c=cust(cid); if(!c) return; var card=(c.cards||[]).find(function(x){return x.id===cardId;}); if(!confirm('Remove this saved card?')) return; c.cards=(c.cards||[]).filter(function(x){return x.id!==cardId;}); c._t=hlcNow(); if(card) logEvent('Card removed',c.first+' '+c.last+' · '+payCardBrandMask(card)); saveDB(); customerCard(cid); }
/* @money @card — charge a card on file at the counter, recomputing the amount at CLICK time—a background sync between drawing and tapping could otherwise charge a stale figure */
function payCardOnFileAtPickup(cid,cardId,_scIgnored){ var c=cust(cid); var card=(c.cards||[]).find(function(x){return x.id===cardId;}); if(!card){ toast('Card not found'); return; }
  if(creditToOrders(c,pickupSelected(cid))>0) saveDB();
  var due=pickupDue(cid); if(due<=0.005){ toast('Nothing due — the screen refreshed'); go('pickup',{customerId:cid}); return; }
  var sc=paySurcharge(due); var charge=Math.round((due+sc)*100)/100;
  modal('<h2>💳 Charge card on file</h2><p style="text-align:center;font-size:17px">'+esc(payCardBrandMask(card))+(card.unverified?' <span class="pill" style="background:#e8a13a;color:#fff">⚠ unverified — this is its first real test</span>':'')+'</p><p style="text-align:center">Charging <b class="big-num">'+money(charge)+'</b>'+(sc>0?' <span class="muted">(incl '+money(sc)+' fee)</span>':'')+'</p><div class="row" style="justify-content:center;gap:8px;margin-top:10px"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green big" onclick="payCardOnFileAtPickupGo(\''+cid+'\',\''+cardId+'\')">💳 Charge '+money(charge)+' ▶</button></div>');
}
/* @money @card — charges the saved card at pickup for what is due plus the card fee, re-checking the amount just before the money moves */
function payCardOnFileAtPickupGo(cid,cardId){ if(!chargeGuard()) return; var c=cust(cid); var card=(c.cards||[]).find(function(x){return x.id===cardId;}); if(!card){ toast('Card not found'); return; }
  if(creditToOrders(c,pickupSelected(cid))>0) saveDB();
  var due=pickupDue(cid); if(due<=0.005){ closeModal(); toast('Nothing due — the screen refreshed'); go('pickup',{customerId:cid}); return; }
  var sc=paySurcharge(due); var charge=Math.round((due+sc)*100)/100;
  modal('<h2>💳 Charging…</h2>'+_payWaitHtml('📲 '+payCardBrandMask(card)+' · '+money(charge)));
  chargeSavedCard(c,card,Math.round(charge*100),{store:(card.store!=null?card.store:payStore(cid)),
    orderIds:pickupSelected(cid).map(function(o){return o.id;}), arCents:pickupArCents(cid,Math.round(charge*100)),
    idem:idemKey('pickup',[cid, pickupSelected(cid).map(function(o){return o.id;}).sort().join(','), Math.round(charge*100)])}).then(function(res){
    if(res && res.status==='approved'){ payCardResult(cid,res,sc);
      if(pickupSelected(cid).length){
        moneyAlarm({ logLabel:'⚠ CHARGE CAPTURED, PICKUP NOT COMPLETED', who:custName(c), detail:money(charge)+' was captured on '+payCardBrandMask(card)+' but the pickup could not finish (the drawer or the orders changed)', res:res, manager:'void/refund with this ref if needed', title:'Card WAS charged — pickup did not complete', okJs:"closeModal();go('pickup',{customerId:'"+cid+"'})" });
      }
    } else { window.__cofDeclineMsg=(res&&res.message)||'declined'; cardOnFileDeclined(cid,res); }
  }); }
/* @money @card @sms — send the customer a one-time link to enter their own card, so nobody here ever handles the number */
function cardLinkRequest(cid){ var c=cust(cid); if(!c){ toast('Customer not found'); return; }
  if(!(typeof SYNC!=='undefined' && SYNC.apiBase && hubKey())){ toast('Connect this device to the hub first'); return; }
  var num=smsToNum(c), em=String(c.email||'').split(/[,;\s]+/).filter(Boolean)[0]||'';
  if(!num && !em){ toast('No text-enabled mobile number or email for this customer — add one under ✎ Edit, or use ➕ Add card on the terminal'); return; }
  var opts='';
  if(num) opts+='<label style="display:block;padding:6px 2px;cursor:pointer"><input type="radio" name="clvia" value="sms" checked> 📲 Text it to <b>'+fmtPhone(num)+'</b></label>';
  if(em)  opts+='<label style="display:block;padding:6px 2px;cursor:pointer"><input type="radio" name="clvia" value="email"'+(num?'':' checked')+'> 📧 Email it to <b>'+esc(em)+'</b></label>';
  if(num&&em) opts+='<label style="display:block;padding:6px 2px;cursor:pointer"><input type="radio" name="clvia" value="both"> 📲 + 📧 Send both</label>';
  modal('<h2>🔗 Send a secure card link</h2><p>Send <b>'+esc(custName(c))+'</b> a link to add their <b>own</b> card. They type it into the card processor\'s secure page — <b>never seen by us or your staff</b>, and nothing is charged. It shows up here as a saved card once they finish.</p>'
    +'<div style="border:1px solid var(--line,#ccd);border-radius:8px;padding:8px 10px;margin:10px 0"><b>How should we send it?</b>'+opts+'</div>'
    +'<p class="muted">Link expires in 2 hours · single use</p>'
    +'<div class="row end"><button class="back" onclick="customerCard(\''+cid+'\')">Cancel</button><button class="btn green" onclick="cardLinkSend(\''+cid+'\')">Send link ▶</button></div>'); }
/* @money @card — sends the customer a secure link */
function cardLinkSend(cid){ var c=cust(cid); if(!c) return;
  var via=((document.querySelector('input[name=clvia]:checked')||{}).value)||'sms';
  var num=smsToNum(c)||'', em=String(c.email||'').split(/[,;\s]+/).filter(Boolean)[0]||'';
  modal('<h2>Sending…</h2>'+_payWaitHtml(via==='email'?'Emailing the secure link…':via==='both'?'Sending the secure link…':'Texting the secure link…'));
  fetch(SYNC.apiBase+'/api/cardlink/create',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey()},body:JSON.stringify({cid:cid,name:(c.first||''),phone:num,email:em,via:via,store:(c.mainStore!=null?c.mainStore:homeStore())})})
    .then(function(r){ return r.json(); }).then(function(j){ if(!j||!j.ok){ toast('⚠ '+((j&&j.error)||'Could not send the link')); customerCard(cid); return; }
      var bits=[]; if(j.sms) bits.push('text '+j.sms); if(j.email) bits.push('email '+j.email);
      logEvent('Card link sent', c.first+' '+c.last+' · '+bits.join(' · '));
      var notes=[];
      if(j.sms==='sent') notes.push('The text is on its way.');
      else if(j.sms==='simulated') notes.push('⚠ Texting is <b>simulated</b> until the Twilio key is on the hub — the text did <b>not</b> actually send.');
      else if(j.sms==='optout') notes.push('⚠ That number replied STOP, so we can\'t text it.');
      else if(j.sms) notes.push('⚠ The text may not have sent ('+esc(String(j.sms))+').');
      if(j.email==='sent') notes.push('The email is on its way.');
      else if(j.email==='not-set-up') notes.push('⚠ Email isn\'t set up on the hub yet — Admin → Integrations → 📧 Email.');
      else if(j.email) notes.push('⚠ Email problem: '+esc(String(j.email)));
      modal('<div style="text-align:center"><div style="font-size:44px">🔗</div><h2 style="margin:4px 0">Link sent</h2><p class="muted" style="max-width:390px;margin:0 auto">'+notes.join('<br>')+'<br><br>'+esc(custName(c))+'\'s card will appear here automatically once they finish.</p></div><div class="row mid"><button class="btn" onclick="customerCard(\''+cid+'\')">Done</button></div>'); })
    .catch(function(){ toast('⚠ Hub unreachable — link not sent'); customerCard(cid); }); }
/* @money @collections @sms — payment links, and the monthly automatic charge (src/cardonfile/04-links.js) */
/* @money @collections — what a pay link charges now */
function payLinkAmount(c, sel){ if(!c) return {owed:0, fee:0, total:0, ids:[], other:false, picked:false};
  try{ if(creditToDebts(c)>0) saveDB(); }catch(e){}
  var was=window.__arcSel; window.__arcSel=sel||{}; var S1=null; try{ S1=arCollectSel(c.id); }catch(e){} window.__arcSel=was;
  var owed=Math.round(((S1&&S1.total)||0)*100)/100, fee=paySurcharge(owed);
  return {owed:owed, fee:fee, total:Math.round((owed+fee)*100)/100, ids:S1?S1.sel.map(function(r){ return r.o.id; }):[], other:!!(S1&&S1.other>0.004), picked:!!sel}; }
/* @money @collections — the A/R Collect selection a pay link was made from, rebuilt from the invoice ids the hub kept */
function payLinkSel(c, rec){ var sel={}; if(!rec || !Array.isArray(rec.orderIds)) return sel;
  arOpenOrders(c.id).forEach(function(r){ if(rec.orderIds.indexOf(r.o.id)<0) sel[r.o.id]=false; });
  if(!rec.other) sel.__other=false; return sel; }
/* @money @collections */
function payLinkSelOther(c, rec){ if(!c || !rec || !rec.other || !Array.isArray(rec.orderIds)) return null; var sel=payLinkSel(c, rec), re=arReopened(c)||{}, n=0;
  Object.keys(sel).forEach(function(id){ if(id!=='__other' && sel[id]===false && re[id]==='lump'){ delete sel[id]; n++; } }); return n?sel:null; }
/* @money @collections — an ACCOUNT payer's billed-only selection */
function acctBilledSel(c){ if(!c || !custOnAccount(c)) return null;
  var was=window.__arcSel; window.__arcSel={}; try{ arcSeedStmtDefault(c); return window.__arcSel; } finally { window.__arcSel=was; } }
/* @money @collections — what an account payer's billed invoices come to */
function acctBilledOwed(c){ var bs=acctBilledSel(c); if(!bs) return null;
  var was=window.__arcSel; window.__arcSel=bs; var S1=null; try{ S1=arCollectSel(c.id); }catch(e){} window.__arcSel=was;
  return Math.round(((S1&&S1.total)||0)*100)/100; }
/* @money @collections @sms — the "text a pay link" dialog */
function payLinkAsk(cid, fromCollect, whole){ var c0=cust(cid); if(!c0){ toast('Customer not found'); return; } var c=billCust(c0)||c0;
  if(!(typeof SYNC!=='undefined' && SYNC.apiBase && hubKey())){ toast('Connect this device to the hub first'); return; }
  var _fc=!!(fromCollect && window.__arcCid===c.id);
  window.__plSel=_fc ? Object.assign({}, window.__arcSel||{}) : (whole ? null : acctBilledSel(c));
  window.__plBilled=(!_fc && window.__plSel) ? c.id : null;
  var a=payLinkAmount(c, window.__plSel); if(a.owed<=0.004){
    if(window.__plBilled && custOwedNow(c)>0.004){ toast('🧾 Nothing billed is owed — '+custName(c)+'\'s open invoices are all current (not on a sent statement yet), so they stay on the account. To send a link for some of them, open 💵 Collect in Money owed and tick them.'); return; }
    toast((window.__plSel && !window.__plBilled)?'Tick at least one invoice to send a link for':'✓ '+custName(c)+' owes nothing — no pay link needed'); return; }
  var num=smsToNum(c)||smsToNum(c0), em=String(c.email||c0.email||'').split(/[,;\s]+/).filter(Boolean)[0]||'';
  if(!num && !em){ toast('No text-enabled mobile number or email for this customer — add one under ✎ Edit'); return; }
  var opts='';
  if(num) opts+='<label style="display:block;padding:6px 2px;cursor:pointer"><input type="radio" name="plvia" value="sms" checked> 📲 Text it to <b>'+fmtPhone(num)+'</b></label>';
  if(em)  opts+='<label style="display:block;padding:6px 2px;cursor:pointer"><input type="radio" name="plvia" value="email"'+(num?'':' checked')+'> 📧 Email it to <b>'+esc(em)+'</b></label>';
  if(num&&em) opts+='<label style="display:block;padding:6px 2px;cursor:pointer"><input type="radio" name="plvia" value="both"> 📲 + 📧 Send both</label>';
  modal('<h2>💵 Text a pay link</h2><p><b>'+esc(custName(c))+'</b> pays <b class="big-num">'+money(a.total)+'</b>'+(a.fee>0?' <span class="muted">(includes the '+money(a.fee)+' card fee)</span>':'')+'</p>'+
    (a.picked?'<p class="muted" style="margin-top:-6px">'+(window.__plBilled
      ? 'For '+(a.ids.length?'the <b>'+a.ids.length+' billed invoice'+(a.ids.length===1?'':'s')+'</b> (on a sent statement)'+(a.other?' + the older balance':''):'the <b>older balance</b> a statement billed')+' — current invoices stay on the account.'
      : 'For the <b>'+a.ids.length+' invoice'+(a.ids.length===1?'':'s')+'</b> ticked on the Collect screen'+(a.other?' + the older balance':'')+' — anything left unticked stays owed.')+'</p>':'')+
    '<p class="muted">They open the link and type their card into the card processor\'s secure page — <b>never seen by us, never saved</b> — and it is charged that amount once. It records itself on their account here when they pay. Expires in 7 days; sending a new link replaces this one.</p>'+
    '<div style="border:1px solid var(--line,#ccd);border-radius:8px;padding:8px 10px;margin:10px 0"><b>How should we send it?</b>'+opts+'</div>'+
    '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="payLinkSend(\''+c.id+'\',\''+c0.id+'\')">Send pay link ▶</button></div>'); }
/* @money @collections @sms — sends the customer a pay link for what they owe now, by text or e-mail, through the hub */
function payLinkSend(cid,fromCid){ var c=cust(cid), c0=cust(fromCid)||c; if(!c) return;
  var via=((document.querySelector('input[name=plvia]:checked')||{}).value)||'sms';
  var _billed=!!(window.__plBilled && window.__plBilled===c.id);
  var a=payLinkAmount(c, _billed ? acctBilledSel(c) : window.__plSel); if(a.owed<=0.004){ closeModal(); toast(_billed?'🧾 Nothing billed is owed any more — no link sent':'✓ Nothing owed any more — no link sent'); return; }
  var num=smsToNum(c)||smsToNum(c0)||'', em=String(c.email||c0.email||'').split(/[,;\s]+/).filter(Boolean)[0]||'';
  modal('<h2>Sending…</h2>'+_payWaitHtml(via==='email'?'Emailing the pay link…':'Sending the pay link…'));
  var _body={cid:c.id,name:(c.first||c.business||''),phone:num,email:em,via:via,store:(c.mainStore!=null?c.mainStore:homeStore()),amountCents:Math.round(a.total*100),feeCents:Math.round(a.fee*100),desc:a.picked?SHOP.NAME+' invoices':SHOP.NAME+' balance'};
  if(a.picked){ _body.orderIds=a.ids; _body.other=a.other; }
  fetch(SYNC.apiBase+'/api/paylink/create',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey()},body:JSON.stringify(_body)})
    .then(function(r){ return r.json(); }).then(function(j){ if(!j||!j.ok){ closeModal(); toast('⚠ '+((j&&j.error)||'Could not send the pay link')); return; }
      var bits=[]; if(j.sms) bits.push('text '+j.sms); if(j.email) bits.push('email '+j.email);
      logEvent('Pay link sent', custName(c)+' · '+money(a.total)+(a.fee>0?' (incl. '+money(a.fee)+' fee)':'')+(a.picked?' · '+a.ids.length+(_billed?' billed':' ticked')+' invoice'+(a.ids.length===1?'':'s'):' · whole balance')+' · '+bits.join(' · ')+' · by '+(empName()||'—'));
      var notes=[];
      if(j.sms==='sent') notes.push('The text is on its way.'); else if(j.sms==='simulated') notes.push('⚠ Texting is <b>simulated</b> — the text did <b>not</b> actually send.'); else if(j.sms==='optout') notes.push('⚠ That number replied STOP, so we can\'t text it.'); else if(j.sms) notes.push('⚠ The text may not have sent ('+esc(String(j.sms))+').');
      if(j.email==='sent') notes.push('The email is on its way.'); else if(j.email==='not-set-up') notes.push('⚠ Email isn\'t set up on the hub yet.'); else if(j.email) notes.push('⚠ The email may not have sent ('+esc(String(j.email))+').');
      modal('<div style="text-align:center"><div style="font-size:40px">💵</div><h2>Pay link sent — '+money(a.total)+'</h2><p class="muted">'+notes.join('<br>')+'</p><p class="muted">When they pay, it records itself on their account.</p></div>'+rowClose('Done'));
    }).catch(function(){ closeModal(); toast('⚠ Could not reach the hub — no link was sent'); }); }
/* @money @collections — tell the hub a paid link is recorded so it leaves the queue */
function payLinkResolve(k){ try{ fetch(SYNC.apiBase+'/api/paylink/resolve',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey()},body:JSON.stringify({k:k})}).catch(function(){}); }catch(e){} }
/* @money @collections — record the ONE charge a paid link made */
function payLinkRecord(rec){ var ref=String(rec&&rec.ref||'');
  if(rec && (rec.prepay || rec.bookedByHub)) return false;
  if(ref && (DB.payments||[]).some(function(pm){ return String(pm.ref||pm.txn||'')===ref; })){ payLinkResolve(rec.k); return false; }
  var amt=Math.round(Number(rec.amount)||0)/100, c=cust(rec.cid);
  var res={status:'approved', ref:ref, retref:ref, auth:rec.auth||'', last4:rec.last4||'', brand:rec.brand||'Card', provider:'cardpointe'};
  var mask=(res.brand||'Card')+' ····'+(res.last4||'');
  if(!c){ logEvent('⚠ PAY LINK — CUSTOMER NOT FOUND', money(amt)+' paid by link on '+mask+' · ref '+ref+' — record it by hand'); try{ errNote('pay link paid for a missing customer '+rec.cid+' ref '+ref); }catch(e){} payLinkResolve(rec.k); return true; }
  var was=window.__arcSel; window.__arcSel=payLinkSel(c,rec); var S1=arCollectSel(c.id); window.__arcSel=was;
  var owed=Math.round((S1.total||0)*100)/100, fee=Math.round((amt-owed)*100)/100;
  if(!(owed>0.004 && fee>=-0.005 && fee<=Math.round(paySurcharge(owed)*100)/100+0.01)){ var selO=payLinkSelOther(c,rec); if(selO){ window.__arcSel=selO; var S2=arCollectSel(c.id); window.__arcSel=was;
    var owed2=Math.round((S2.total||0)*100)/100, fee2=Math.round((amt-owed2)*100)/100; if(owed2>0.004 && fee2>=-0.005 && fee2<=Math.round(paySurcharge(owed2)*100)/100+0.01){ S1=S2; owed=owed2; fee=fee2; } } }
  if(owed>0.004 && fee>=-0.005 && fee<=Math.round(paySurcharge(owed)*100)/100+0.01){
    arCollectRecord(c.id,S1,'Card',res,ref,Math.max(0,fee),{quiet:true});
    logEvent('Paid by link', custName(c)+' · '+money(amt)+' · '+mask+' · ref '+ref);
  } else {
    payRow({orderId:null, customerId:c.id, amount:amt, method:'Card', storeId:(c.mainStore!=null?c.mainStore:homeStore()), payLink:true, needsAllocation:true}, res);
    logEvent('⚠ PAID BY LINK — NEEDS ALLOCATION', custName(c)+' paid '+money(amt)+' on '+mask+' (ref '+ref+') but owes '+money(owed)+' now — their balance changed after the link was sent. The money is booked; apply it to the right orders by hand'+(amt>owed+0.01?', and refund or credit the '+money(amt-owed)+' over':'')+'.');
    try{ errNote('pay link needs allocation: '+custName(c)+' paid '+amt+' owes '+owed); }catch(e){}
  }
  saveDB(); payLinkResolve(rec.k); return true; }
/* @money @card — has this customer's card already been auto-charged for this month's bill */
function autoChargedThisCycle(c){
  if(!c) return false;
  var now=new Date(), mk=now.getFullYear()+'-'+two(now.getMonth()+1);
  return (DB.payments||[]).some(function(p){
    if(!p || p.customerId!==c.id) return false;
    if(!/monthly auto/i.test(p.method||'')) return false;
    var t=p.date||p.ts||0; if(!t) return false;
    var d=new Date(t);
    return (d.getFullYear()+'-'+two(d.getMonth()+1))===mk;
  });
}
/* @money @card @report — the monthly auto-charge */
function monthlyAutoChargeRun(){
  if(!autoAllowed()){ try{ logEvent('Monthly auto-charge not run here', 'This station is not the one the hub appointed for automatic work, so it did not charge anybody.'); }catch(e){} return null; }
  if(window.__monthlyRunBusy){ try{ logEvent('Monthly auto-charge not started', 'a monthly charge run is already in progress on this station — nothing was sent to any card twice'); }catch(e){} return Promise.resolve({charged:0,total:0,declined:0,skipped:0,blocked:0,busy:true}); }
  window.__monthlyRunBusy=true;
  var _bn=new Date(), _bEnd=new Date(_bn.getFullYear(), _bn.getMonth(), 0, 23, 59, 59, 999).getTime();
  var targets=DB.customers.filter(function(c){ return billsMonthly(c) && !c.statementOnly && hasCardOnFile(c) && (c.balance||0)>0.005; });
  var _toCharge=targets.filter(function(c){ return acctBilledDue(c,_bEnd)>0.005; });
  var charged=0, total=0, declined=0, skipped=0, blocked=0, unconfirmed=0, notCharged=0, heldCard=0, held=[], heldCardIds=[];    
  var monthlyUnclear=function(c, amt, res, mk){ unconfirmed++; held.push(c.id);
    var oid=(res&&res.orderid)||'', key=(res&&res.heldKey)||idemKey('monthly',[c.id,mk]), n0=(DB.collections||[]).length;
    try{ collectionAdd(null,c,amt,'card','card-unconfirmed',('Monthly auto-charge — the card’s answer was lost'+(res&&res.message?': '+res.message:'')+(oid?' · CardPointe order '+oid:'')).slice(0,300)); var r1=(DB.collections||[])[n0]; if(r1){ r1.idem=key; if(oid) r1.cpOrder=String(oid).slice(0,24); }     }catch(e){}
    logEvent('⚠ Monthly auto-charge UNCONFIRMED', custName(c)+' '+money(amt)+' — CardPointe may or may not have charged it'+(oid?' (CardPointe order '+oid+')':'')+(res&&res.message?' · '+res.message:'')+'. Do NOT run the card again: held on the chase list until a person looks it up; this month’s statement waits for it.');
    try{ cardAlarm({ title:'⚠ Monthly auto-charge UNCONFIRMED', cid:c.id, detail:custName(c)+' · '+money(amt)+(oid?' · CardPointe order '+oid:'')+' — may or may not have charged. Do NOT run the card again; look it up on the chase list’s ⚠ record (the owner or a manager settles it).' }); }catch(e){}
  };
  try{ logEvent('Auto billing · plan', _toCharge.length===0 ? 'nothing to charge'
    : _toCharge.length+' card(s) to charge, '+money(_toCharge.reduce(function(t,c){ return t+acctBilledDue(c,_bEnd); },0))+' total (what each statement bills, through '+fmtDate(isoLocal(new Date(_bEnd)))+'; store credit comes off first): '+
      _toCharge.map(function(c){ return custName(c)+' '+money(acctBilledDue(c,_bEnd)); }).join(' · ')); }catch(e){}
  return targets.reduce(function(chain,c){ return chain.then(function(){
    if(autoChargedThisCycle(c)){ skipped++; logEvent('Monthly auto-charge SKIPPED', custName(c)+' — already auto-charged this month; not charging the card again'); return; }
    var _due=acctBilledDue(c,_bEnd), _cr=creditToDebts(c); if(_cr>0) saveDB();
    var card=defaultCard(c); if(!card||!card.token) return; var amt=Math.max(0, Math.min(Math.round(((c.balance||0)-heldBilled(c))*100)/100, Math.round((_due-_cr)*100)/100)); if(amt<=0.005) return;
    if(!collectOK(c.id, Math.round(amt*100), {unattended:true})){
      skipped++; logEvent('Monthly auto-charge SKIPPED', custName(c)+' — the ledger says they owe '+money(owedByRecord(c.id))+', not '+money(amt)+'. Left for a human rather than charging a card on a balance the records do not support.');
      return; }
    var _mk=(function(){ var n=new Date(); return n.getFullYear()+'-'+two(n.getMonth()+1); })();
    return chargeSavedCard(c,card,Math.round(amt*100),{unattended:true, idem:idemKey('monthly',[c.id,_mk])}).then(function(res){
      if(res && res.status==='approved'){
        var r=recordAccountPayment(c, amt, {note:'Monthly auto-charge ('+payCardBrandMask(card)+')', method:'Card (monthly auto)', flag:'account', storeId:(c.mainStore!=null?c.mainStore:homeStore()), takenStore:(c.mainStore!=null?c.mainStore:homeStore()), res:res, card:card});
        logEvent('Monthly auto-charge', custName(c)+' '+money(amt)+' → balance '+money(r?r.after:(c.balance||0))+' · auth '+(res.auth||'—')); charged++; total=Math.round((total+amt)*100)/100;
      } else if(res && res.duplicateBlocked){ blocked++;
        logEvent('⛔ Monthly auto-charge BLOCKED', custName(c)+' '+money(amt)+' — the same amount was charged to this card minutes ago. Nothing was sent. Check the payment before charging again.');
      } else if(cardBankDeclined(res)){ declined++; try{ collectionAdd(null,c,amt,'card','card-declined','Monthly auto-charge declined'+(res&&res.message?' — '+res.message:'')); }catch(e){} logEvent('Monthly auto-charge DECLINED', custName(c)+' '+money(amt)+(res&&res.message?' · '+res.message:'')); }
      else if(cardUnclear(res)){ monthlyUnclear(c, amt, res, _mk); }
      else if(res && (res.alreadyBooked || res.bookingNow)){ skipped++; logEvent('Monthly auto-charge SKIPPED', custName(c)+' '+money(amt)+' — this month’s card charge '+(res.alreadyBooked?'is already on the books':'is being booked by the office right now')+(res.orderid?' (CardPointe order '+res.orderid+')':'')+'; nothing was charged again'); }
      else if(res && res.cardHeld){ heldCard++; held.push(c.id); heldCardIds.push(c.id); var _hm=String(res.message||'').replace(/\s*—?\s*[Nn]othing was sent this time\.?\s*$/,'.').replace(/\.\.$/,'.'); logEvent('⚠ Monthly auto-charge HELD', custName(c)+' '+money(amt)+' — nothing was sent: '+(_hm||('an earlier card charge for this customer has no settled answer'+(res.orderid?' (CardPointe order '+res.orderid+')':'')+'.'))+' Their statement waits until that charge is settled.'); }    
      else { notCharged++; logEvent('Monthly auto-charge NOT CHARGED', custName(c)+' '+money(amt)+' — nothing was taken'+(res&&res.message?' ('+res.message+')':'')+'. The statement still goes and a person may charge it.'); }
    }).catch(function(e){ monthlyUnclear(c, amt, {status:'unknown', thrown:true, message:'the run lost the card’s answer ('+String((e&&e.message)||e||'').slice(0,80)+')'}, _mk); });
  }); }, Promise.resolve()).then(function(){ window.__monthlyRunBusy=false; if(charged||declined||skipped||blocked||unconfirmed||notCharged||heldCard) saveDB(); return {charged:charged,total:total,declined:declined,skipped:skipped,blocked:blocked,unconfirmed:unconfirmed,notCharged:notCharged,heldCard:heldCard,held:held,heldCardIds:heldCardIds}; });
}
  return { esc: esc, money: money, custName: custName, payCardBrandMask: payCardBrandMask, hasCardOnFile: hasCardOnFile, defaultCard: defaultCard, idemKey: idemKey, custZip: custZip, chargeSavedCard: chargeSavedCard, recentSameCharge: recentSameCharge, dupChargeOK: dupChargeOK, ledgerNet: ledgerNet, owedByRecord: owedByRecord, collectGuard: collectGuard, collectOK: collectOK, payDeclineModal: payDeclineModal, payUnclearModal: payUnclearModal, payHeldModal: payHeldModal, cardHeldWords: cardHeldWords, cardMarkVerified: cardMarkVerified, cardMarkDeclined: cardMarkDeclined, cardWarnHtml: cardWarnHtml, cardOnFileDeclined: cardOnFileDeclined, custCardsHtml: custCardsHtml, addCardOnFile: addCardOnFile, addCardChoose: addCardChoose, addCardOnFileTerminal: addCardOnFileTerminal, _addCardOnFileTerminalGo: _addCardOnFileTerminalGo, _saveCardResult: _saveCardResult, cardSaveUnverified: cardSaveUnverified, cpTokenizerUrl: cpTokenizerUrl, cpIframeClose: cpIframeClose, cpIframeListen: cpIframeListen, cpCardFields: cpCardFields, addCardOnFileIframe: addCardOnFileIframe, addCardOnFileIframeRun: addCardOnFileIframeRun, verifyCardOnFile: verifyCardOnFile, cofPreflight: cofPreflight, chargeCardOnFile: chargeCardOnFile, chargeCardOnFileRun: chargeCardOnFileRun, removeCardOnFile: removeCardOnFile, payCardOnFileAtPickup: payCardOnFileAtPickup, payCardOnFileAtPickupGo: payCardOnFileAtPickupGo, cardLinkRequest: cardLinkRequest, cardLinkSend: cardLinkSend, payLinkAmount: payLinkAmount, payLinkAsk: payLinkAsk, payLinkSend: payLinkSend, payLinkResolve: payLinkResolve, payLinkRecord: payLinkRecord, autoChargedThisCycle: autoChargedThisCycle, monthlyAutoChargeRun: monthlyAutoChargeRun, moneyAlarm: moneyAlarm, chargeGuard: chargeGuard, collectionAdd: collectionAdd, cardUnclear: cardUnclear, cardBankDeclined: cardBankDeclined, payNonce: payNonce };
}
const SHOP = require('./shop');
const arM = require('./ar'), cardsM = require('../aggregates/cards'), routeDoorM = require('./routedoor');
const moneyM = require('../aggregates/money');
/* @card @money @collections — connects saved cards to the records (src/cardonfile/05-kit.js) */
/* @card */
function payActiveFor(on) { return on ? { id: 'cardpointe', label: 'CardPointe / Fiserv', present: true, vault: true, link: true, verify: true } : { id: 'manual', label: 'Manual terminal', present: false, vault: false, link: false }; }
/* @card @money */
function arcSameIntent1053(heldKey, key) { const h = String(heldKey || ''), k = String(key || ''), nonce = /\|p\d+$/, cut = function (s) { return s.replace(nonce, ''); };
  return h !== k && h.indexOf('arcollect|') === 0 && k.indexOf('arcollect|') === 0 && nonce.test(h) && nonce.test(k) && cut(h) === cut(k); }
/* @card — a hub answer */
function resultOf(j) {
  if (j && j.ok && j.result) return j.result;
  if (j && j.off) return { status: 'error', message: j.error || 'Card payments are switched off on the hub — nothing was charged. Ask the owner to turn them back on.', off: true, safeRetry: true };
  if (j && j.netFail) return { status: 'error', message: j.error || 'Could not reach the hub', netFail: true };
  if (j && j.ok === false && !j.result) return { status: 'error', message: j.error || j.refused || 'The hub refused the charge — nothing was sent to the card.', notSent: true };
  return (j && j.result && j.result.status) ? j.result : { status: 'error', message: (j && (j.error || j.refused)) || 'Processor not ready' };
}
/* @card @money */
function kitFor(v, ctx) {
  const c0 = ctx || {}, w = c0.window || {}, pending = [], book = (v && v.pricebook) || {};
  const arK = arM.kitFor(book, v.orders, v.customers, v.money, c0.till, c0.collections, { isOwner: !!c0.isOwner, empName: c0.empName, window: w, store: c0.store,
    onSave: function (f) { f.forEach(function (x) { pending.push(x); }); } });
  const DB = arK.DB, cf = v.cards || cardsM.fold([]);
  (DB.customers || []).forEach(function (c) { c.cards = (cf.byCust[c.id] || []).map(cardsM.v1Card); });
  const v2c = Object.create(null); (v.customers || []).forEach(function (c) { v2c[c.id] = c; });
  (DB.customers || []).forEach(function (c) { const x = v2c[c.id]; if (x && x.statementOnly) c.statementOnly = true; });
  const payById = Object.create(null); ((v.money && v.money.payments) || []).forEach(function (p) { payById[p.id] = p; moneyM.payRows(p).forEach(function (w) { payById[w.id] = p; }); });
  (DB.payments || []).forEach(function (p) { const m = payById[p.id]; if (m && m.method === 'card' && m.cp && m.cp.retref) p.ref = m.cp.retref; if (m && m.auto === 'monthly') p.method = 'Card (monthly auto)'; });
  const colls0 = new Set((DB.collections || []).map(function (r) { return r.id; }));
  const snap = Object.create(null); (DB.customers || []).forEach(function (c) { snap[c.id] = JSON.stringify(c.cards); });
  const vaultIds = w.__vaultIds = w.__vaultIds || Object.create(null);
  const store = function () { return c0.store == null ? '1' : String(c0.store); };
  const cents = function (d) { return Math.round((Number(d) || 0) * 100); };
  const idOf = function (k) { return cardsM.cardIdOf(k && k.token) || (k && k.token && vaultIds[k.token]) || ''; };
  const now = function () { return c0.Date ? c0.Date.now() : Date.now(); };
  const cpOf = function (res, card) { const ref = String((res && (res.ref || res.retref)) || ''), pl = w.__payLinkRec;
    const oid = (res && res.orderid) || (pl && pl.orderid && String(pl.ref || '') === ref ? pl.orderid : '');
    return { orderid: String(oid || '').slice(0, 24), retref: ref.slice(0, 40), last4: String((res && res.last4) || (card && card.last4) || '').replace(/\D/g, '').slice(-4) }; };
  /* @card @money */
  const recordAccountPayment = function (c, amt, o) { o = o || {}; amt = Math.round((Number(amt) || 0) * 100) / 100; if (!c || !(amt > 0)) return null;
    const res = o.res || {}, cp = cpOf(res, o.card);
    if (!cp.orderid) { if (c0.toast) c0.toast('⚠ The card answer carried no CardPointe order id — the payment was NOT recorded. A manager should check CardPointe (ref ' + (cp.retref || '—') + ').'); return null; }
    const before = c.balance || 0; let after = Math.round((before - amt) * 100) / 100; if (o.clamp !== false && after < 0) after = 0; c.balance = after;
    const p = { custId: c.id, cents: cents(amt), method: 'card', ar: true, note: String(o.note || 'Account payment').slice(0, 200), store: String(o.takenStore != null ? o.takenStore : (o.storeId != null ? o.storeId : store())), cp: cp };
    if (/monthly auto/i.test(o.method || '')) p.auto = 'monthly';
    pending.push({ type: 'payment.taken', key: c.id, payload: p });
    (DB.ledger = DB.ledger || []).push({ customerId: c.id, type: 'payment', amount: amt, date: now(), note: p.note });
    (DB.payments = DB.payments || []).push({ id: 'new:' + cp.orderid, customerId: c.id, amount: amt, method: o.method || 'Card', date: now(), ref: cp.retref });
    if (c0.eager) saveDB();
    return { before: before, after: after }; };
  /* @card @money */
  const payRow = function (f, res) { const amt = cents(f.amount), cid = f.customerId || ''; if (!cid || !(amt > 0)) return; const cp = cpOf(res); if (!cp.orderid) return;
    pending.push({ type: 'payment.taken', key: cid, payload: { custId: cid, cents: amt, method: 'card', ar: true, note: (f.needsAllocation ? 'Paid by link — NEEDS ALLOCATION' : 'Paid by link').slice(0, 200), store: String(f.storeId != null ? f.storeId : store()), cp: cp } });
    (DB.payments = DB.payments || []).push({ id: 'new:' + cp.orderid, customerId: cid, amount: amt / 100, method: 'Card', date: now(), ref: cp.retref }); };
  /* @card @collections */
  const arCollectRecord = function (cid, S1, label, res, txn, sc) {
    const sel = {}; ((S1 && S1.rows) || []).forEach(function (r) { if (!r.sel) sel[r.o.id] = false; }); if (!(S1 && S1.other > 0.005)) sel.__other = false;
    const was = w.__arcSel; w.__arcSel = sel; let pl;
    try { pl = arM.collectPlan(arK, cid, 'card', { store: store(), by: String((c0.empName && c0.empName()) || 'pay link'), cp: cpOf(res), fee: cents(sc) }); } finally { w.__arcSel = was; }
    if (pl.refused) { if (c0.toast) c0.toast('⚠ ' + pl.refused); return; }
    pl.facts.forEach(function (f) { pending.push(f); });
    (DB.payments = DB.payments || []).push({ id: 'new:' + ((res && res.orderid) || ''), customerId: cid, amount: (pl.total + cents(sc)) / 100, method: 'Card', date: now(), ref: (res && res.ref) || '' }); };
  /* @card */
  const saveDB = function () {
    const facts = [], erased = [];
    (DB.customers || []).forEach(function (c) {
      const nowCards = c.cards || [];
      /* @card */
      nowCards.forEach(function (k0) { const vid = k0 && k0.token && !cardsM.cardIdOf(k0.token) ? vaultIds[k0.token] : ''; if (vid) { delete vaultIds[k0.token]; k0.token = cardsM.handleOf(vid); } });
      if (JSON.stringify(nowCards) === snap[c.id]) return;
      const was = JSON.parse(snap[c.id] || '[]'), wasBy = Object.create(null), nowBy = Object.create(null);
      was.forEach(function (k) { const id = idOf(k); if (id) wasBy[id] = k; }); nowCards.forEach(function (k) { const id = idOf(k); if (id) nowBy[id] = k; });
      Object.keys(nowBy).forEach(function (id) {
        const f = cardsM.faceOfV1(nowBy[id]), old = wasBy[id];
        if (!old) { const p = Object.assign({ custId: c.id, cardId: id }, f); if (!p.addedAt) p.addedAt = now(); facts.push({ type: 'card.added', key: c.id, payload: p }); return; }
        const f0 = cardsM.faceOfV1(old), set = {};
        Object.keys(f).concat(Object.keys(f0)).forEach(function (x) { if (x === 'default' || x in set) return; if (JSON.stringify(f[x]) !== JSON.stringify(f0[x])) set[x] = f[x] == null ? null : f[x]; });
        if (Object.keys(set).length) facts.push({ type: 'card.edited', key: c.id, payload: { custId: c.id, cardId: id, set: set } });
        if (f.default && !f0.default) facts.push({ type: 'card.defaulted', key: c.id, payload: { custId: c.id, cardId: id } });
      });
      Object.keys(wasBy).forEach(function (id) { if (nowBy[id]) return; facts.push({ type: 'card.removed', key: c.id, payload: { custId: c.id, cardId: id, reason: 'Removed from file on the customer card', by: String((c0.empName && c0.empName()) || '—').slice(0, 80) } }); erased.push(id); });
      snap[c.id] = JSON.stringify(nowCards);
    });
    (DB.collections || []).forEach(function (r) { if (colls0.has(r.id)) return; colls0.add(r.id); facts.push({ type: 'collection.set', key: String(r.id).slice(0, 64), payload: routeDoorM.collectionFact(r) }); });
    arK.saveDB();
    pending.splice(0, pending.length).forEach(function (f) { facts.push(f); });
    facts.forEach(function (f) { if (f.payload) Object.keys(f.payload).forEach(function (x) { if (f.payload[x] === undefined) delete f.payload[x]; }); });
    if (facts.length && c0.onSave) c0.onSave(facts);
    if (erased.length && c0.onErase) c0.onErase(erased);
  };
  const on = !!c0.cardsOn, hub = c0.hub || function () { return Promise.resolve({ ok: false, off: true, error: 'Card payments are switched off on the hub — nothing was charged. Ask the owner to turn them back on.' }); };
  /* @card */
  const payChargeToken = function (tok, amt, pctx) {
    const x = Object.assign({}, pctx || {});
    if (!cardsM.cardIdOf(tok) && Number(amt) === 0 && x.capture === 'N') {
      return hub('frame-save', { frameToken: tok, exp: x.exp || x.expiry || '', cvv: x.cvv2 || '', context: { cid: x.cid || '', store: x.store, name: x.name, postal: x.postal } }).then(function (j) {
        const r = resultOf(j); if (r.status === 'approved' && r.cardId) { vaultIds[tok] = r.cardId; r.token = cardsM.handleOf(r.cardId); } return r; });
    }
    delete x.token; return hub('charge', { amount: amt, token: tok, context: x }).then(resultOf).then(function (r) { return lookUpUnclear(r, x); }).then(function (r) { return bookedOnce(r, x); }).then(function (r) { return unclearAtPickup(r, x); }); };
  /* @card @money */
  const LOOK_WAITS = (c0.lookWaits && c0.lookWaits.slice()) || [1000, 2000, 3000, 5000, 8000, 10000, 15000, 15000];
  function lookUpUnclear(r, x) {
    const key = String((x && x.idem) || '');
    if (!key || !k.cardUnclear(r) || (r && r.status === 'unknown')) return Promise.resolve(r);
    const waits = LOOK_WAITS.slice(), sleep = c0.sleep || function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    let nones = 0, resolved = false;
    const settle = function (v) { return Object.assign({}, v, { lookedUp: true }); };
    const again = function () { if (!waits.length) return Promise.resolve(r); return sleep(waits.shift()).then(ask); };
    const ask = function () {
      return Promise.resolve(hub('intent', { idem: key })).then(function (j) {
        const it = j && j.intent;
        if (!it) return again();
        if (it.state === 'approved') return settle(Object.assign({}, (j.result || it.result || {}), { idempotentReplay: true }, it.booked ? { alreadyBooked: true } : {}));
        if (it.state === 'declined') return settle(it.result || { status: 'declined', message: 'declined' });
        if (it.state === 'inflight') return again();
        if (it.state === 'none') { if (++nones < 2) return again(); return settle({ status: 'error', message: 'The charge never reached the hub — the card was NOT charged. Safe to try again.', safeRetry: true, neverSent: true }); }
        if (resolved) return settle(Object.assign({ status: 'unknown', message: it.message || 'Could not confirm with CardPointe whether this charged. Do NOT run the card again.' }, it.orderid ? { orderid: it.orderid } : {}));
        resolved = true;
        return Promise.resolve(hub('resolve', { idem: key })).then(resultOf).then(function (rr) {
          if (rr && rr.fromLookUp && (rr.status === 'approved' || rr.status === 'declined' || rr.safeRetry || rr.status === 'unknown')) return settle(rr);
          return again(); });
      }, function () { return again(); });
    };
    return ask();
  }

  /* @card @money */
  function bookedOnce(r, x) {
    const key = String((x && x.idem) || '');
    if (!r || r.status !== 'approved' || !(r.alreadyBooked || r.bookingNow) || /^delivery\|/.test(key)) return r;
    const out = { status: 'error', cardHeld: true, heldKey: key, orderid: String(r.orderid || ''), ref: String(r.ref || r.retref || '') }; if (r.alreadyBooked) out.alreadyBooked = true; else out.bookingNow = true;
    out.message = k.cardHeldWords(out); return out;
  }
  /* @card @pickup */
  function unclearAtPickup(r, x) {
    if (!/^pickup\|/.test(String((x && x.idem) || '')) || !r || r.status === 'approved' || (r.status === 'declined' && !r.safeRetry)) return r;
    if (r.cardHeld) { k.payHeldModal(r); return new Promise(function () {}); }
    const unk = r.status === 'unknown' || !!r.idempotentRefusal || !!r.netFail;
    k.payUnclearModal(unk ? Object.assign({}, r, { status: 'unknown' }) : r, { who: String((x && x.name) || '') });
    return new Promise(function () {});
  }
  const payVerify = function (pctx) { const x = Object.assign({}, pctx || {}), t = x.token; delete x.token; return hub('verify', { token: t, present: !!x.present, context: x }).then(resultOf); };
  const payStoredCheck = function (tok, pctx) { const x = Object.assign({}, pctx || {}); delete x.token; return hub('stored-check', { token: tok, context: x }).then(resultOf); };
  const payHubV1 = function (action, payload) {
    const p = Object.assign({}, payload || {}); delete p.provider; p.context = Object.assign({}, p.context || {}); if (action === 'save-card' && !p.context.cid && w.__cofCid) p.context.cid = w.__cofCid;
    return hub(action, p).then(function (j) { const r = resultOf(j); if (r && r.cardId) r.token = cardsM.handleOf(r.cardId); return j && j.ok ? { ok: true, result: r } : Object.assign({}, j || {}, { result: r }); }); };
  const site = function () { return { site: (c0.payHub && c0.payHub.site) || '', env: (c0.payHub && c0.payHub.env) || 'uat' }; };
  const k = kit({ DB: DB, S: function () { return { payment: { provider: on ? 'cardpointe' : 'manual', cardpointe: site() } }; }, Date: c0.Date,
    state: c0.state || { params: {}, screen: '' }, window: w, document: c0.document,
    cust: function (id) { const c = arK.custById[id]; return (c && c.mergedInto && arK.custById[c.mergedInto]) || c || null; },
    modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, confirm: c0.confirm, logEvent: c0.logEvent, saveDB: saveDB, empName: c0.empName,
    homeStore: c0.homeStore || function () { return Number(store()) || 1; }, uid: c0.uid, hlcNow: now, val: c0.val, askText: c0.askText, go: c0.go, can: c0.can, denyMsg: c0.denyMsg, customerCard: c0.customerCard,
    payActive: function () { return payActiveFor(on); }, payProviderId: function () { return on ? 'cardpointe' : 'manual'; }, payProviderLabel: function () { return payActiveFor(on).label; },
    paySurcharge: function (due) { const f = book.cardFee; if (!f || !f.enabled) return 0; const pct = Math.min(3, Math.max(0, Number(f.pct) || 0)); return Math.round((Number(due) || 0) * pct) / 100; },
    payChargeToken: payChargeToken, payVerify: payVerify, payStoredCheck: payStoredCheck, paySaveCard: function (pctx) { return payHubV1('save-card', { present: true, context: pctx || {} }).then(function (r) { return r.result; }); }, _payHub: payHubV1,
    payCfg: function () { return { cardpointe: site() }; },
    SYNC: { apiBase: c0.fetch ? 'hub:' : '' }, hubKey: function () { return c0.fetch ? 'tablet' : ''; },
    fetch: function (url, init) { if (!c0.fetch) return Promise.reject(new Error('no hub')); return c0.fetch(String(url).replace(/^hub:/, ''), init); },
    smsToNum: c0.smsToNum, smsGreetName: c0.smsGreetName, billCust: arK.billCust, custOwedNow: function (c) { return arK.custOwedNow(c); }, openCollections: arK.openCollections,
    creditToDebts: function (c) { return arK.creditToDebts(c); }, creditToOrders: c0.creditToOrders, pickupSelected: c0.pickupSelected, pickupDue: c0.pickupDue, pickupArCents: c0.pickupArCents, payStore: c0.payStore, payCardResult: c0.payCardResult,
    recordAccountPayment: recordAccountPayment, payRow: payRow, arCollectSel: arK.arCollectSel, arCollectRecord: arCollectRecord, errNote: c0.errNote, billsMonthly: arK.billsMonthly, autoAllowed: c0.autoAllowed,
      custOnAccount: arK.custOnAccount, arcSeedStmtDefault: arK.arcSeedStmtDefault, acctBilledDue: arK.acctBilledDue,   arReopened: arK.arReopened,
      cardOkAt: c0.cardOkAt || cardOkAtOf(v.money, cf, v.customers),
      heldBilled: arK.heldBilled, cardAlarm: function (a) { a = a || {}; const p = { title: String(a.title || '⚠ CARD ANSWER UNCONFIRMED').slice(0, 80), detail: String(a.detail || '').slice(0, 600), alarm: true }; if (a.cid) p.custId = String(a.cid).slice(0, 64); pending.push({ type: 'money.logged', key: a.cid ? String(a.cid).slice(0, 64) : 'cards', payload: p }); },
    arOpenOrders: arK.arOpenOrders });
  k.saveDB = saveDB; k.DB = DB; k.custById = arK.custById; k.ar = arK;
  return k;
}
let pureKit1049 = null;
/* @card @render */
function warnHtmlOf(card, okAt) { return (pureKit1049 || (pureKit1049 = kit({}))).cardWarnHtml(card, okAt); }
const okIndex1049 = new WeakMap();
/* @card — the last four digits of a card or a card answer, as text */
function last4Of(x) { return String(x == null ? '' : x).replace(/\D/g, '').slice(-4); }
/* @card @money @fold */
function okIndexOf(money) {
  const pays = money && money.payments; if (!pays || typeof pays !== 'object') return null;
  let ix = okIndex1049.get(pays); if (ix) return ix;
  ix = new Map();
  for (let i = 0; i < pays.length; i++) {
    const p = pays[i]; if (!p || p.method !== 'card' || !p.cp || p.custId == null) continue;
    const l4 = last4Of(p.cp.last4), at = Number(p.at) || 0; if ((l4.length !== 4 && l4 !== '') || !(at > 0)) continue;
    const k = String(p.custId) + '|' + l4; if (!(ix.get(k) >= at)) ix.set(k, at);
  }
  okIndex1049.set(pays, ix); return ix;
}
/* @card @money */
function cardOkAtOf(money, cards, customers) {
  const merged = (money && money.merged) || {};
  const root = function (id) { let x = String(id), g = 0; while (merged[x] != null && g++ < 50) x = String(merged[x]); return x; };
  let only = null;
  const onlyCard = function () {
    if (only) return only; only = new Map();
    const billsTo = new Map(); (customers || []).forEach(function (x) { if (x && x.billTo) billsTo.set(String(x.id), String(x.billTo)); });
    const put = function (q, id) { if (!only.has(q)) only.set(q, id); else if (only.get(q) !== id) only.set(q, ''); };
    cards.byId.forEach(function (x) { if (!x || x.custId == null) return;
      const h = root(x.custId), b = billsTo.get(String(x.custId)) || billsTo.get(h); put(h, String(x.id)); if (b && root(b) !== h) put(root(b), String(x.id)); });
    return only;
  };
  return function (card, cid) {
    const ix = okIndexOf(money); if (!ix || !card) return null;
    const held = (card.id != null && cards && cards.byId && typeof cards.byId.get === 'function') ? cards.byId.get(card.id) : null;
    const who = (held && held.custId) || cid; if (who == null || who === '') return null;
    const l4 = last4Of(card.last4); if (l4.length !== 4) return 0;
    const c = (customers || []).find(function (x) { return x && String(x.id) === String(who); }), payer = (c && c.billTo) ? String(c.billTo) : '';
    let ok = ix.get(root(who) + '|' + l4) || 0;
    if (payer) ok = Math.max(ok, ix.get(root(payer) + '|' + l4) || 0);
    if (held) {
      const one = onlyCard(), id = String(card.id);
      if (one.get(root(who)) === id) ok = Math.max(ok, ix.get(root(who) + '|') || 0);
      if (payer && one.get(root(payer)) === id) ok = Math.max(ok, ix.get(root(payer) + '|') || 0);
    }
    return ok;
  };
}
module.exports = { kit: kit, kitFor: kitFor, payActiveFor: payActiveFor, resultOf: resultOf, cardWarnHtml: warnHtmlOf, cardOkAtOf: cardOkAtOf, arcSameIntent1053: arcSameIntent1053 };
