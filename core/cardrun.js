'use strict';
function kit(env) {
  var Date = env.Date || globalThis.Date, DB = env.DB || { payments: [] }, window = env.window || {}, document = env.document || { getElementById: function () { return null; } }, cust = env.cust || function () { return null; }, modal = env.modal || function () {}, toast = env.toast || function () {}, confirm = env.confirm || function () { return false; }, logEvent = env.logEvent || function () {}, saveDB = env.saveDB || function () {}, homeStore = env.homeStore || function () { return 1; }, uid = env.uid || function () { return Math.random().toString(36).slice(2, 11); }, payProviderId = env.payProviderId || function () { return 'cardpointe'; }, payChargePresent = env.payChargePresent || function () { return Promise.resolve({ status: 'error', message: 'Card payments are switched off on the hub — nothing was charged. Ask the owner to turn them back on.' }); }, _payHub = env._payHub || function () { return Promise.resolve({ ok: false }); }, _payHubRaw = env._payHubRaw || function () { return Promise.resolve({ ok: true, unknownRun: true }); }, payCardOther = env.payCardOther || function () {}, scanBoxRefocus = env.scanBoxRefocus || function () {}, setTimeout = env.setTimeout || globalThis.setTimeout;
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @customer — a name for a person to read, business first when there is one */
function custName(c){ if(!c) return ''; var nm=((c.first||'')+' '+(c.last||'')).trim(); if(c.isBusiness&&(c.business||'').trim()) return c.business.trim()+(nm?' ('+nm+')':''); return nm; }
/* @money @card — the "working..." panel shown while the processor thinks */
function _payWaitHtml(label){ return '<div style="text-align:center;font-size:18px;padding:20px 8px;color:#1f5fa8;font-weight:700">'+esc(label||'Working…')+'</div>'; }
/* @money @card — a 1.5-second debounce against a double tap */
function chargeGuard(){ var now=Date.now(); if(window.__lastChargeAt && (now-window.__lastChargeAt)<1500) return false; window.__lastChargeAt=now; return true; }
/* @money @card — say plainly that no reader is configured, rather than leaving a button that does nothing */
function payCardUnavailable(cid){ modal('<div style="text-align:center"><div style="font-size:40px">💳</div><h2 style="margin:6px 0">Card reader isn\'t connected</h2><p class="muted" style="max-width:360px;margin:0 auto">Card payments go through the reader only — there is <b>no manual card entry</b>. Take <b>cash</b> or <b>check</b>, or try the card again once the reader is back.</p></div><div class="row" style="justify-content:center;margin-top:14px"><button class="btn" onclick="closeModal()">OK</button></div>'); }
/* @money @error — the red alarm the shop cannot miss—raised when money and the record disagree */
function moneyAlarm(a){ a=a||{};
  logEvent(a.logLabel||'⚠ CHARGE CAPTURED, FLOW BROKE', (a.who?a.who+' · ':'')+(a.detail||'')+' · auth '+((a.res&&a.res.auth)||'—')+' · ref '+((a.res&&a.res.ref)||'—')+' — manager: '+(a.manager||'void/refund with this ref if needed')+(/void/i.test(a.manager||'void')?' (after a void in CardPointe, 🔎 Look it up in Admin → Devices → 💳 Card answers being checked frees the customer\'s card)':''));
  modal('<div style="text-align:center"><div style="font-size:44px">⚠️</div><h2 style="color:#c0392b;margin:4px 0">'+esc(a.title||'Card WAS charged — this screen could not finish')+'</h2><p class="muted" style="max-width:420px;margin:0 auto">'+(a.bodyHtml||esc(a.detail||''))+' <b>Tell a manager</b> — it is logged with the reference (auth '+esc((a.res&&a.res.auth)||'—')+').</p></div><div class="row mid"><button class="btn" onclick="'+(a.okJs||'closeModal()')+'">OK</button></div>'); }
var DUP_CHARGE_MIN = 180;
/* @money @card — the same customer's card payment of the same amount within the last few minutes, if any */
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
/* @money @card — an unclear card answer */
function cardUnclear(res){ if(!res) return true; if(res.status==='approved' || res.cardHeld || res.duplicateBlocked || res.requestRejected || res.safeRetry || res.off || res.notSent || res.neverSent) return false; return res.status!=='declined'; }
/* @money @card */
function cardHeldWords(res){ if(res&&res.alreadyBooked) return 'This card charge is already on the books — nothing was charged again. Give this tablet a few seconds to catch up, then re-open it.'; if(res&&res.bookingNow) return 'The office is booking this card charge right now — nothing was charged again. Give it a minute, then re-open it.'; var m=String((res&&res.message)||'').replace(/\s*—?\s*[Nn]othing was sent this time\.?\s*$/,'.').replace(/\.\.$/,'.'); if((res&&res.heldState==='inflight') || /Do NOT charge the card again/.test(m)) return 'Not charged — nothing was sent. '+m; return 'Not charged — nothing was sent. This customer has an earlier card charge being checked: '+(m||'an earlier card charge has no confirmed answer.')+' Settle it in Admin → Devices → 💳 Card answers being checked (or its ⚠ record on the chase list), then try again.'; }
/* @money @card @render */
function payHeldModal(res){ logEvent((res&&(res.alreadyBooked||res.bookingNow))?'Card not charged again':'Card not charged', cardHeldWords(res));
  modal('<div style="text-align:center"><div style="font-size:44px">↩️</div><h2 style="margin:4px 0;color:#1f5fa8">'+((res&&res.alreadyBooked)?'Already on the books — nothing charged again':(res&&res.bookingNow)?'Being booked by the office — nothing charged again':'Not charged — nothing was sent')+'</h2><p style="font-size:15px;max-width:440px;margin:6px auto">'+esc(cardHeldWords(res))+'</p><div class="row mid" style="margin-top:10px;gap:10px"><button class="back" onclick="closeModal()">Close</button></div></div>'); }
/* @money @card — the decline screen */
function payDeclineModal(res, title, retryHtml){ if(res && res.cardHeld){ payHeldModal(res); return; } if(cardUnclear(res)){ payUnclearModal(Object.assign({},res||{},{status:'unknown'}),{}); return; } if(res&&res.safeRetry){ payUnclearModal(res,{declineRetryHtml:retryHtml}); return; }
  var _ours=!!(res&&res.requestRejected);
  if(_ours){ title='Not the card — our system'; }
  var msg=(res&&res.message)?esc(res.message):'Card declined'; var sub=_ours?'⚠ This was NOT declined by the bank and the customer was NOT charged. The POS sent the payment company something it would not accept, so the charge never reached the card. Try again — if it repeats, this needs fixing in the software, not another card.':(res&&res.status==='declined')?'The bank declined this card. No money was taken.':'No money was taken.';
  modal('<div style="text-align:center"><div style="font-size:44px">❌</div><h2 style="color:#c0392b;margin:4px 0">'+esc(title||'Declined')+'</h2><p style="font-size:16px;font-weight:700;color:#c0392b;margin:2px 0">'+msg+'</p><p class="muted" style="max-width:360px;margin:4px auto 0">'+sub+'</p></div><div class="row" style="justify-content:center;gap:8px;margin-top:14px">'+(retryHtml||'')+'<button class="back" onclick="closeModal()">Close</button></div>'); }
/* @money @card — a card physically at the reader—the other of exactly two funnels money can leave through */
function runPresentCharge(cents, opts){ opts=opts||{}; if(!chargeGuard()) return;
  if(!dupChargeOK(opts.cid||'', cents, {})){ closeModal(); toast('Cancelled — nothing was sent to the card'); return; }
  var pid=payProviderId();
  if(pid!=='cardpointe' && pid!=='sim'){ closeModal(); payCardUnavailable(opts.cid); return; }
  if(pid==='sim' && opts.simHtml){ modal(opts.simHtml); return; }
  var store=homeStore(); var runId=uid(); window.__cardRun={id:runId,store:store};
  var entry=(opts.entry==='keyed')?'keyed':'present';
  var wait=entry==='keyed' ? '⌨️ Key the card number + expiration on the terminal…' : '📲 Follow the prompts on the reader…';
  modal('<h2>💳 '+(opts.title||(entry==='keyed'?'Key in card':'Card on reader'))+'</h2>'+_payWaitHtml(wait)+(opts.detail||'')+(opts.cancelRow||('<div class="row" style="justify-content:center;margin-top:8px"><button class="back" onclick="payReaderCancel(\''+(opts.cid||'')+'\')">Cancel</button></div>')));
  payChargePresent(cents,{cid:opts.cid,store:store,entry:entry,who:opts.who||'',orderId:opts.orderId||'',runId:runId}).then(function(res){ return (res&&res.netFail)?payRunResult(runId):res; }).then(function(res){
    if(!window.__cardRun||window.__cardRun.id!==runId){
      if(res&&res.status==='approved'){ moneyAlarm({ logLabel:'⚠ LATE TERMINAL APPROVAL ignored', who:opts.who||'', detail:money(cents/100)+' was captured on the terminal AFTER this screen was cancelled — nothing was recorded', res:res, manager:'void with this ref', title:'Terminal approved AFTER cancel' }); }
      return; }
    window.__cardRun=null;
    if(res && res.recordedByHub && res.status==='approved'){ payRecordedByHubModal(res, opts); return; }
    if(res && (res.status==='unknown' || res.safeRetry)){ payUnclearModal(res, opts); return; }
    if(res && res.cardHeld){ payHeldModal(res); return; }
    if(!res||res.status!=='approved'){
      if(res && /already in use|CancellableTask/i.test(res.message||'')){ window.__cardRun=null;
        modal('<div style="text-align:center"><div style="font-size:40px">🛑</div><h2 style="margin:.2em 0">The reader is stuck on an EARLIER read</h2>'+
          '<p class="muted" style="max-width:400px;margin:0 auto 10px">Usually a window that closed mid-charge. <b>Nothing was declined and this attempt charged nothing</b> — but if a card is dipped while it is stuck, that stuck read CAN capture. Free it, then run the charge again — and check CardPointe for a capture you did not record.</p>'+
          '<div class="row mid"><button class="btn green big" onclick="payReaderFree('+JSON.stringify(store)+')">🛑 Free the reader</button></div>'+
          '<div class="row mid" style="margin-top:6px"><button class="back" onclick="closeModal()">Close</button></div></div>');
        logEvent('Reader stuck', (opts.who||'')+' · terminal busy with an earlier read — freed by staff'); return; }
      if(opts.onDeclined){ opts.onDeclined(res); return; }
      logEvent('Card declined',(opts.who?opts.who+' · ':'')+(opts.declineLabel||'reader')+(res&&res.message?' · '+res.message:''));
      payDeclineModal(res,'Card declined',opts.declineRetryHtml||''); return; }
    opts.onApproved(res);
  }); }
/* @money @card — an answer that is NOT a bank decline */
function payUnclearModal(res, opts){ opts=opts||{}; var unk=res.status==='unknown';
  logEvent(unk?'⚠ Card charge UNCONFIRMED':'Card not charged', (opts.who?opts.who+' · ':'')+(res.message||'')+(res.orderid?' · CardPointe order '+res.orderid:''));
  modal('<div style="text-align:center"><div style="font-size:44px">'+(unk?'⚠️':'↩️')+'</div>'+
    '<h2 style="margin:4px 0;color:'+(unk?'#c0392b':'#1f5fa8')+'">'+(unk?'Do NOT run the card again':res.short?'Not enough on this card — nothing was charged':'Not charged — safe to try again')+'</h2>'+
    '<p style="font-size:15px;max-width:440px;margin:6px auto">'+esc(res.message||'')+'</p>'+
    (unk?'<p class="muted" style="max-width:440px;margin:6px auto">The card may or may not have been charged. Check CardPointe (or call the office) before taking any other payment for this.</p>':'')+
    (res.orderid?'<p class="muted" style="font-size:12px;margin:2px">CardPointe order '+esc(res.orderid)+'</p>':'')+
    '<div class="row mid" style="margin-top:10px;gap:10px">'+((!unk&&opts.declineRetryHtml)?opts.declineRetryHtml:'')+'<button class="back" onclick="closeModal()">Close</button></div></div>'); }
/* @money @card — the connection died mid-charge and the HUB booked the approval itself */
function payRecordedByHubModal(res, opts){ opts=opts||{};
  logEvent('Card approved (booked by the server)', (opts.who?opts.who+' · ':'')+'ref '+(res.ref||'—')+(res.orderid?' · CardPointe order '+res.orderid:''));
  modal('<div style="text-align:center"><div style="font-size:44px">✅</div><h2 style="margin:4px 0">Approved — already recorded</h2>'+
    '<p style="max-width:440px;margin:6px auto">The connection dropped during the charge, so the server recorded this payment itself. <b>Do not charge again.</b> Open the order to finish it.</p>'+
    '<div class="row mid" style="margin-top:10px"><button class="btn" onclick="closeModal()">OK</button></div></div>'); }
/* @money @card — the answer to a reader charge never reached this screen */
function payRunResult(runId){ var until=Date.now()+240000;
  try{ if(window.__cardRun&&window.__cardRun.id===runId) modal('<div style="text-align:center"><div style="font-size:40px">📡</div><h2 style="margin:4px 0">Checking with CardPointe…</h2><p class="muted" style="max-width:420px;margin:6px auto">The connection dropped while the card was running. Finding out what happened. <b>Do not run the card again.</b></p></div>'); }catch(e){}
  return new Promise(function(done){ (function tick(){ _payHubRaw('run-result',{provider:'cardpointe',runId:runId}).then(function(j){
      if(j&&j.ok&&j.result){ done(j.result); return; }
      if((j&&j.ok&&j.unknownRun)||Date.now()>until){ done({status:'unknown',message:'Could not find out from the server whether this charged. Do NOT run the card again. Check CardPointe (or call the office) first.'}); return; }
      setTimeout(tick,3000); }); })(); }); }
/* @money @card — free a reader stuck on an orphaned earlier read */
function payReaderFree(store){ modal('<div style="text-align:center"><div style="font-size:34px">⏳</div><p>Freeing the reader…</p></div>');
  payCancelPresent(store).then(function(){ closeModal(); toast('✅ Reader freed — run the charge again'); logEvent('Reader freed','stuck terminal read cancelled at the processor'); }); }
/* @money @card — tell the counter's card reader to stop waiting for a card */
function payCancelPresent(store){ if(payProviderId()!=='cardpointe') return Promise.resolve(); try{ return _payHub('cancel',{provider:'cardpointe',store:store}); }catch(e){ return Promise.resolve(); } }
/* @money @card — abandon an in-flight terminal read and void the attempt, optionally rolling into the other-card path - closing the reader must never read as a decline */
function payReaderCancel(cid,toOther){ var cr=window.__cardRun; window.__cardRun=null; if(cr) payCancelPresent(cr.store); if(toOther) payCardOther(cid); else closeModal(); }
/* @render @card — closes the dialog AND cancels a card reader left waiting, which is why a silent cancel once read as a decline */
function closeModal(){ if(window.__cardRun){ var _cr=window.__cardRun; window.__cardRun=null;
    try{ payCancelPresent(_cr.store); }catch(e){}
    try{ if(typeof toast==='function') toast(ownM.own()?'⛔ The card box closed before you answered it — nothing was recorded. If your card machine approved it, press Card again and say so.':'⛔ Card reader stopped — the screen closed before the card was read. Nothing was charged.'); }catch(e){}
    try{ logEvent(ownM.own()?'Card box closed with no answer':'Card reader cancelled by leaving the screen', ownM.own()?'The counter was told to run the card on the shop\'s own machine and the screen closed before anybody said what it answered. Nothing was recorded: if the machine approved it, that money is not on the books.'+(_cr.cid?' · '+_cr.cid:''):'The reader was waiting for a card and the screen closed, so the app told the terminal to stop. NOT a decline and NOT the card — nothing was charged. Start the charge again and stay on that screen until it reads.'+(_cr.cid?' · '+_cr.cid:'')); saveDB(); }catch(e){}
  }
  document.getElementById('modalRoot').innerHTML='';
  try{ scanBoxRefocus([0,60]); }catch(e){} }
  return { esc: esc, money: money, custName: custName, chargeGuard: chargeGuard, moneyAlarm: moneyAlarm, recentSameCharge: recentSameCharge, dupChargeOK: dupChargeOK, payDeclineModal: payDeclineModal, runPresentCharge: runPresentCharge, payUnclearModal: payUnclearModal, payHeldModal: payHeldModal, cardHeldWords: cardHeldWords, payRecordedByHubModal: payRecordedByHubModal, payRunResult: payRunResult, payReaderFree: payReaderFree, payCancelPresent: payCancelPresent, payReaderCancel: payReaderCancel, closeModal: closeModal };
}

const cofM = require('./cardonfile'), ownM = require('./owncard');
/* @card @money */
function v1CardRows(money) {
  const by = new Map(), perOrder = [];
  ((money && money.payments) || []).forEach(function (p) {
    if (!p || p.method !== 'card' || p.voided || (p.refunded || 0) >= p.cents) return;
    const row = { id: p.id, customerId: p.custId, amount: p.cents / 100, method: 'Card', date: p.at || 0, ref: (p.cp && p.cp.retref) || '' };
    if (p.rows && p.rows.length > 1) p.rows.forEach(function (r) { perOrder.push(Object.assign({}, row, { amount: r.cents / 100 })); });
    else if (p.cp && p.cp.part) perOrder.push(Object.assign({}, row));
    const k = (p.cp && p.cp.orderid) ? 'cp:' + String(p.cp.orderid) : 'id:' + p.id, r = by.get(k);
    if (r) { r.amount = Math.round(r.amount * 100 + p.cents) / 100; if ((p.at || 0) > r.date) r.date = p.at || 0; return; }
    by.set(k, row);
  });
  return Array.from(by.values()).concat(perOrder);
}
/* @card @screen */
function boxHtml(h) {
  return String(h == null ? '' : h).split('onclick="closeModal()"').join('data-act="card-close"')
    .replace(/onclick="payReaderCancel\('[^']*'\)"/g, 'data-act="card-cancel"').replace(/onclick="payReaderFree\([^)]*\)"/g, 'data-act="card-free"');
}
/* @card @audit */
function cardLine(type, detail, run) {
  const r = run || {}, p = { type: String(type || '').slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) };
  if (r.cid) p.custId = String(r.cid).slice(0, 64); if (r.orderId) p.orderId = String(r.orderId).slice(0, 64);
  if (Number.isInteger(r.cents) && r.cents >= 0) p.cents = r.cents;
  const res = r.res || {}, cp = {}; if (res.orderid) cp.orderid = String(res.orderid).slice(0, 40); if (res.ref || res.retref) cp.retref = String(res.ref || res.retref).slice(0, 40); if (res.auth) cp.auth = String(res.auth).slice(0, 40);
  if (Object.keys(cp).length) p.cp = cp;
  return { type: 'audit.card', key: p.custId || 'counter', payload: p };
}
/* @card @money */
function kitFor(v, ctx) {
  const c0 = ctx || {}, w = c0.window || {}, tabletStore = c0.store == null ? '' : String(c0.store);
  const cur = function () { return w.__cardCur || {}; };
  const custs = Object.create(null); ((v && v.customers) || []).forEach(function (c) { custs[c.id] = c; });
  const log = function (type, detail) { if (c0.onLog) c0.onLog(cardLine(type, detail, cur())); };
  const hub = c0.hub || function () { return Promise.resolve({ ok: false, off: true, error: 'Card payments are switched off on the hub — nothing was charged. Ask the owner to turn them back on.' }); };
  const payChargePresent = function (cents, pctx) {
    const x = pctx || {}; if (w.__cardRun && w.__cardRun.id === x.runId) w.__cardRun.cid = x.cid || '';
    const context = { runId: x.runId, cid: x.cid || '', orderId: x.orderId || '', who: x.who || '', store: tabletStore }; if (x.entry === 'keyed') context.entry = 'keyed';
    const mine = cur(); if (Array.isArray(mine.parts) && mine.parts.length) context.parts = mine.parts;
    return hub('charge', { amount: cents, present: true, store: tabletStore, context: context }).then(function (j) {
      if (j && j.off) { if (w.__cardRun && w.__cardRun.id === x.runId) w.__cardRun = null; if (c0.off) c0.off(j.error || 'Card payments are switched off on the hub — nothing was charged. Ask the owner to turn them back on.'); return new Promise(function () {}); }
      const r = (j && j.netFail) ? { status: 'error', netFail: true, message: j.error || 'Could not reach the hub' } : cofM.resultOf(j);
      mine.res = r; return r;
    });
  };
  const k = kit({ Date: c0.Date, DB: { payments: v1CardRows(v && v.money) }, window: w,
    document: { getElementById: function (id) { return id === 'modalRoot' ? { set innerHTML(x) { if (c0.clearBox) c0.clearBox(); } } : null; } },
    cust: function (id) { const c = custs[id]; return c ? { id: c.id, first: c.first || '', last: c.last || '', business: c.business || '', isBusiness: !!c.isBusiness } : null; },
    modal: c0.modal, toast: c0.toast, confirm: c0.confirm, logEvent: log, saveDB: function () {},
    homeStore: function () { return Number(tabletStore) || 1; }, uid: function () { return 'run' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); },
    payProviderId: function () { return 'cardpointe'; }, payChargePresent: payChargePresent,
    _payHub: function (action) { return hub(action, { store: tabletStore }).then(function (j) { return cofM.resultOf(j); }); },
    _payHubRaw: function (action, payload) { return hub(action, { runId: (payload && payload.runId) || '' }); },
    setTimeout: c0.setTimeout });
  /* @card @money */
  k.run = function (cents, opts) {
    const o = opts || {};
    if (w.__cardRun && (!c0.boxOpen || c0.boxOpen())) { if (c0.toast) c0.toast('⛔ A card is already on the reader — finish or cancel it first. Nothing was sent to the card.'); return false; }
    w.__cardCur = { cid: o.cid || '', orderId: o.orderId || '', cents: Math.round(Number(cents) || 0), parts: o.parts || null };
    k.runPresentCharge(cents, o); return true;
  };
  /* @card @money @audit */
  k.alarm = function (a, run) { w.__cardCur = Object.assign({}, run || {}, { res: (a && a.res) || (run && run.res) || null }); k.moneyAlarm(a); };
  return k;
}
module.exports = { kit: kit, kitFor: kitFor, v1CardRows: v1CardRows, boxHtml: boxHtml, cardLine: cardLine };
