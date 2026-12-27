/* @money @ar @order — accounts: who is on one, how old a debt is, and an order's totals (src/ar/01-basics.js) */
'use strict';
function kit(env) {
  var Date = env.Date || globalThis.Date, DB = env.DB, S = env.S, state = env.state || { params: {} }, isOwner = env.isOwner || function () { return false; }, window = env.window || {}, SYNC = env.SYNC || { apiBase: '' }, hubKey = function () { return ''; }, fetch = env.fetch, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, toast = env.toast || function () {}, alert = env.alert || function () {}, confirm = env.confirm || function () { return false; }, document = env.document || { querySelector: function () { return null; } }, hlcNow = function () { return 0; }, payActive = env.payActive || function () { return { id: 'manual', vault: false, present: false }; }, saveDB = env.saveDB || function () {}, logEvent = env.logEvent || function () {}, empName = env.empName || function () { return ''; }, receiptText = env.receiptText || function () { return ''; }, go = env.go || function () {}, monthlyAutoChargeRun = env.monthlyAutoChargeRun || function () { return null; }, hasCardOnFile = env.hasCardOnFile || function () { return false; }, can = env.can || function () { return false; }, denyMsg = env.denyMsg || function () {}, printStatementPage = env.printStatementPage || function () {}, smsGreetName = env.smsGreetName || function (c) { return (c && c.first) || 'there'; }, ownerGate = env.ownerGate || function () { return false; }, requireDrawer = env.requireDrawer || function () { return false; }, drawerCheckedIn = env.drawerCheckedIn || function () { return false; }, recordAccountPayment = env.recordAccountPayment, val = env.val || function () { return ''; }, creditFree = env.creditFree || function () { return 0; }, cpBooked = env.cpBooked || function () { return false; }  , cardHeldOf = env.cardHeldOf || function () { return ''; }  , consumeCredit = env.consumeCredit || function () {}, custName = env.custName || function (c) { return ((c && c.first) || '') + ' ' + ((c && c.last) || ''); }, backBar = env.backBar || function (t) { return '<h2>' + t + '</h2>'; };
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @ar @print @email */
function stmtRemitTo(){ var ss=(S().stores||[]).slice().sort(function(x,y){ return Number(x.id)-Number(y.id); }), s=(S().plantStore!=null&&storeById(S().plantStore))||ss[0]||{}; return [SHOP.NAME, String(s.addr||'').trim(), s.zip?(s.name||'')+', '+SHOP.STATE+' '+s.zip:''].filter(Boolean).join(' · '); }
/* @store */
function storeFamily(sid){ var s=storeById(Number(sid)); if(s && STORES.isRoute(s.id,s.name)) return (s.parentStore!=null?Number(s.parentStore):STORES.routeCounter); return Number(sid); }
/* @route @customer — is this a route customer */
function custIsRoute(c){ return !!(c && c.route && String(c.route).trim()); }
/* @customer — look a customer up by id—the single resolver every screen shares */
function cust(id){
  var c=DB.customers.find(x=>x.id==id);
  if(c && c.mergedInto && c.mergedInto!==id){ var k=DB.customers.find(x=>x.id==c.mergedInto); if(k) return k; }
  return c;
}
/* @order — look an order up by id, resolving the in-memory draft too so an unsaved ticket is still editable */
function order(id){ var d=window.__draftOrder; if(d && d.id==id) return d; return DB.orders.find(o=>o.id==id); }
/* @money @ar @account — who PAYS for this customer */
function billCust(c){ if(!c) return c; if(c.billTo){ var p=cust(c.billTo); if(p && p.id!==c.id) return p; } return c; }
/* @money @account — treat this customer as an account */
function custOnAccount(c){ if(!c) return false; return !!(c.isAccount || (c.billTo && (billCust(c)||{}).isAccount)); }
/* @money @account — is this customer on the monthly cycle—one switch, with the legacy field mirrored so every reader agrees */
function billsMonthly(c){ return !!(c && (custOnAccount(c) || c.billMonthly)); }
/* @money @ar @account — how many days past due an account may run before it is put on hold */
function acctHoldDays(){ var v=S().acctHoldDays; return (v==null||v==='')?0:Math.max(0,Number(v)||0); }
/* @money @ar — the charges on an account that are still unpaid, oldest first—payments cover the oldest first */
function arOpenCharges(c, asOf){ if(!c) return []; return stmtFifo(arOpenBook(c, asOf)); }
/* @money @ar */
function arOpenBook(c, asOf){ var L=stmtBook(c, asOf), at=Object.create(null), less=Object.create(null), gone=Object.create(null);
  L.forEach(function(e,i){ if(e.type==='payment' && e.rowId && !(e.rowId in at)) at[e.rowId]=i; });
  L.forEach(function(ch,i){ if(ch.type!=='charge' || !ch.reversalOf || ch.refund || !(ch.reversalOf in at)) return; var j=at[ch.reversalOf], back=Math.round((ch.amount||0)*100);
    if(back<=0 || Math.round((L[j].amount||0)*100)-(less[j]||0)<back) return; less[j]=(less[j]||0)+back; gone[i]=1; });
  return L.map(function(e,i){ return less[i] ? Object.assign({}, e, { amount:(Math.round((e.amount||0)*100)-less[i])/100 }) : e; }).filter(function(e,i){ return !gone[i]; }); }
/* @money @ar */
function arReopened(c){ var out={}; if(!c) return out;
  var raw=(DB.ledger||[]).filter(function(e){ return e.customerId===c.id; }).slice().sort(function(a,b){ return (a.date||0)-(b.date||0); });
  var ob=arOpenBook(c), kept=ob.filter(function(e){ return e.type==='charge'; }), k=0;
  var whole=raw.filter(function(e){ if(e.type!=='charge') return true; if(kept[k]===e){ k++; return true; } return false; });
  var owed=function(L){ var m={}; stmtFifo(L).forEach(function(x){ if(x.orderId) m[x.orderId]=Math.round(((m[x.orderId]||0)+x.amt)*100)/100; }); return m; };
  var now=owed(ob), nb=owed(whole), was=null;
  Object.keys(now).forEach(function(id){ if(now[id]>0.005 && !(nb[id]>0.005)){ if(!was) was=owed(raw); out[id]=(was[id]>0.005)?'row':'lump'; } });
  return out; }
/* @money @ar — how old the oldest unpaid charge is—the number a credit hold is judged on */
function acctOldestUnpaidDays(c){ if(!c||!c.isAccount) return 0; if(Math.round((c.balance||0)*100)/100<=0) return 0;
  var oc=arOpenCharges(c); return oc.length?Math.floor((Date.now()-(oc[0].date||Date.now()))/86400000):0; }
/* @money @ar — an account far enough past due to stop delivering */
function acctOnHold(c){ var d=acctHoldDays(); if(!d) return false;
  return !!(c&&c.isAccount&&(c.balance||0)>0&&acctOldestUnpaidDays(c)>=d); }
/* @money @ar @account — how many days the OLDEST still-unpaid charge on an account has been open */
function arDaysOverdue(c){ if(!(c.balance>0)) return 0; var oc=arOpenCharges(c); if(!oc.length) return 0; return Math.floor((Date.now()-(oc[0].date||Date.now()))/86400000); }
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
/* @order — the part of an order that is taxed */
function orderTaxable(o){ return orderSubtotal(o); }
/* @order — the taxable part of the order-wide upcharges */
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
/* @order @money — what has actually been PAID on this order */
function orderPaidTotal(o){ var _v=payVoidedIds(); return (DB.payments||[]).filter(function(p){ return p.orderId===o.id && p.amount>0 && p.method!=='Card fee' && /card|cash|check/i.test(p.method) && !_v[p.id]; }).reduce(function(s,p){ return s+p.amount; },0); }
/* @money @refund — the payments that were VOIDED */
function payVoidedIds(){ var P=DB.payments||[]; var k=P.length+'|'+((P[P.length-1]||{}).id||'');
  if(window.__pvDB===DB && window.__pvKey===k && window.__pvSet) return window.__pvSet;
  var s={}; P.forEach(function(p){ if(p && p.reversalOf && (Number(p.amount)||0)<0 && /void/i.test(p.method||'')) s[p.reversalOf]=1; });
  window.__pvDB=DB; window.__pvKey=k; window.__pvSet=s; return s; }
/* @money @order — what is still open on ONE order once payments and applied credit are taken off */
function orderOpenBalance(o){ return Math.max(0, Math.round((computeTotals(o).total-(o.creditApplied||0)-orderPaidTotal(o))*100)/100); }
