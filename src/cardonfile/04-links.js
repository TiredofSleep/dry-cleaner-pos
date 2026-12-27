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
