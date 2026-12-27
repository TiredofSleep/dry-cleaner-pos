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
