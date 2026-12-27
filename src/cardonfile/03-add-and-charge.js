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
