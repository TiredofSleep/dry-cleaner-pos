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
