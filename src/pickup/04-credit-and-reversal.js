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
