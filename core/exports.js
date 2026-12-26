'use strict';
function kit(env) {
  var DB = env.DB, S = env.S, window = env.window || {}, isOwner = env.isOwner || function () { return false; }, denyMsg = env.denyMsg || function () {}, logEvent = env.logEvent || function () {}, empName = env.empName || function () { return ''; }, toast = env.toast || function () {}, dlBlob = env.dlBlob || function () {};
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @customer — look a customer up by id—the single resolver every screen shares */
function cust(id){
  var c=DB.customers.find(x=>x.id==id);
  if(c && c.mergedInto && c.mergedInto!==id){ var k=DB.customers.find(x=>x.id==c.mergedInto); if(k) return k; }
  return c;
}
/* @order — look an order up by id, resolving the in-memory draft too so an unsaved ticket is still editable */
function order(id){ var d=window.__draftOrder; if(d && d.id==id) return d; return DB.orders.find(o=>o.id==id); }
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
/* @order @tax — the part of an order that is taxed */
function orderTaxable(o){ return orderSubtotal(o); }
/* @order @tax — the order-level charges that are taxed */
function orderUpchargeTaxable(o,sub){ let t=0; (o.orderUpcharges||[]).forEach(u=>{ if(u.basis==='percent') t+=sub*(Number(u.amt)/100); else t+=Number(u.amt)||0; }); return t; }
/* @money @order @price — what an order is worth */
function computeTotals(o){
  const rate=orderTaxRate(o);
  if(o&&o.comp){ return {sub:0,tax:0,total:0,rate:rate}; }
  const sub=orderSubtotal(o);
  const up=orderUpchargeTotal(o,sub);
  const taxable=orderTaxable(o)+orderUpchargeTaxable(o,sub);
  const tax=taxable*rate;
  return {sub:sub+up, tax, total:sub+up+tax, rate:rate};
}
/* @order @tax */
function orderTaxRate(o){ if(o&&typeof o.taxRate==='number') return o.taxRate; const st=o?storeById(o.storeId):null; return st?(st.tax||0):0; }
/* @order @money — what has actually been PAID on this order */
function orderPaidTotal(o){ var _v=payVoidedIds(); return (DB.payments||[]).filter(function(p){ return p.orderId===o.id && p.amount>0 && p.method!=='Card fee' && /card|cash|check/i.test(p.method) && !_v[p.id]; }).reduce(function(s,p){ return s+p.amount; },0); }
/* @money @refund — the payments that were VOIDED */
function payVoidedIds(){ var P=DB.payments||[]; var k=P.length+'|'+((P[P.length-1]||{}).id||'');
  if(window.__pvDB===DB && window.__pvKey===k && window.__pvSet) return window.__pvSet;
  var s={}; P.forEach(function(p){ if(p && p.reversalOf && (Number(p.amount)||0)<0 && /void/i.test(p.method||'')) s[p.reversalOf]=1; });
  window.__pvDB=DB; window.__pvKey=k; window.__pvSet=s; return s; }
/* @storage @report — one spreadsheet cell, quoted when it holds a comma, a quote or a line break */
function csvEsc(v){ v=(v==null?'':String(v)); return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v; }
/* @storage @report — rows into spreadsheet text, marked so Excel reads accented names right */
function csvOf(rows){ return '﻿'+rows.map(function(r){ return r.map(csvEsc).join(','); }).join('\r\n'); }
/* @storage — the date-and-time stamp in an export's file name */
function _expStamp(){ var d=new Date(),p=function(n){return String(n).padStart(2,'0');}; return ''+d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'-'+p(d.getHours())+p(d.getMinutes()); }
/* @storage @owner — the owner’s data export—five kinds through one function */
function exportCSV(kind){ if(!isOwner()){ denyMsg(); return; }
  var sName=function(id){ var s=(S().stores||[]).find(function(x){ return x.id==id; }); return s?s.name:(id==null?'':id); };
  var nameById=function(id){ var c=cust(id); return c?((c.first||'')+' '+(c.last||'')).trim():''; };
  var oNum=function(id){ var o=id?order(id):null; return o?o.number:''; };
  var dt=function(ts){ return ts?new Date(ts).toLocaleString():''; };
  var rows=[];
  if(kind==='customers'){ rows.push(['First','Last','Phone','Email','Store','Route','Account','Balance','Store credit','Cards on file','Created']);
    DB.customers.forEach(function(c){ rows.push([c.first||'',c.last||'',fmtPhone(c.phone||''),c.email||'',sName(c.mainStore),c.route||'',c.isAccount?'yes':'',(c.balance||0).toFixed(2),(c.credit||0).toFixed(2),(c.cards||[]).map(function(k){ return (k.brand||'Card')+' ····'+(k.last4||''); }).join(' | '),dt(c.createdAt)]); }); }
  else if(kind==='orders'){ rows.push(['Order #','Customer','Store','Status','Pieces','Total','Paid','Pay method','Created','Promised','Picked up/Delivered']);
    DB.orders.forEach(function(o){ var t={total:0}; try{ t=computeTotals(o); }catch(e){} var paid=0; try{ paid=orderPaidTotal(o); }catch(e){} rows.push([o.number||'',nameById(o.customerId),sName(o.storeId),o.status||'',o.pieceCount!=null?o.pieceCount:(o.lines||[]).length,(t.total||0).toFixed(2),paid.toFixed(2),o.payMethod||'',dt(o.createdAt),o.promised?new Date(o.promised).toLocaleDateString():'',dt(o.pickedAt||o.deliveredAt)]); }); }
  else if(kind==='items'){ rows.push(['Order #','Customer','Item','Price','HSL tag','Bag','Starch','Notes/flags']);
    DB.orders.forEach(function(o){ (o.lines||[]).forEach(function(l){ rows.push([o.number||'',nameById(o.customerId),l.item||'',(l.price||0).toFixed(2),l.hsl||'',l.bag||'',l.starch||'',[(l.note||''),(l.issue&&l.issue.note)?('⚠ '+l.issue.note):''].filter(Boolean).join(' · ')]); }); }); }
  else if(kind==='payments'){ rows.push(['Date','Order #','Customer','Amount','Method','Card','Auth','Ref/Txn','Order store','Taken at','Flags']);
    (DB.payments||[]).forEach(function(p){ rows.push([dt(p.date),oNum(p.orderId),nameById(p.customerId||((order(p.orderId)||{}).customerId)),(p.amount||0).toFixed(2),p.method||'',p.last4?((p.brand||'Card')+' ····'+p.last4):'',p.auth||'',p.ref||p.txn||'',sName(p.storeId),sName(p.takenStore),[p.account?'account':'',p.collected?'collected':'',p.prepay?'prepay':'',p.mailed?'mailed':'',p.arCollect?'A/R':'',p.rounding?'cash rounding':''].filter(Boolean).join(' ')]); }); }
  else if(kind==='ledger'){ rows.push(['Date','Customer','Order #','Type','Amount','Note']);
    (DB.ledger||[]).forEach(function(l){ rows.push([dt(l.date),nameById(l.customerId),oNum(l.orderId),l.type||'',(l.amount||0).toFixed(2),l.note||'']); }); }
  else { toast('Unknown export'); return; }
  dlBlob(STORES.slug+'-'+kind+'-'+_expStamp()+'.csv', csvOf(rows), 'text/csv;charset=utf-8');
  logEvent('Data export', kind+'.csv · by '+(empName()||'—')); toast('⬇ '+kind+' downloaded'); }
  return { exportCSV: exportCSV, csvOf: csvOf, _expStamp: _expStamp };
}
const STORES = require('./stores');
const routeM = require('./route'), reportsM = require('./reports'), adminM = require('./admin');
/* @storage @owner @port */
function kitFor(v, till, ctx) {
  const c0 = ctx || {}, book = v.pricebook || {};
  const os = (v.orders || []).map(function (o) { const x = routeM.v1Order(o, v.money); x.pieceCount = (o.lines && o.lines.length) || o.pieces || 0; if (o.pickedAt) x.pickedAt = o.pickedAt; return x; }), oById = Object.create(null); os.forEach(function (o) { oById[o.id] = o; });
  const cs = (v.customers || []).map(function (c) { const x = routeM.v1Cust(c, v.money); if (x) { const a = (v.money && v.money.customers && v.money.customers[c.id]) || {}; x.credit = (a.credit || 0) / 100; if (c.createdAt) x.createdAt = c.createdAt; x.email = c.email || ''; x.route = c.route || ''; x.isAccount = !!c.isAccount; if (x.mainStore == null && c.store != null) x.mainStore = Number(c.store); } return x; }).filter(Boolean);
  const settings = { stores: Object.keys(book.stores || {}).map(function (id) { return adminM.v1Store(book.stores[id]); }) };
  return kit({ DB: { customers: cs, orders: os, payments: reportsM.v1Payments(till, v.money, oById), ledger: routeM.v1Ledger(v.money) }, S: function () { return settings; }, window: c0.window,
    isOwner: c0.isOwner, denyMsg: c0.denyMsg, logEvent: c0.logEvent, empName: c0.empName, toast: c0.toast, dlBlob: c0.dlBlob });
}
module.exports = { kit: kit, kitFor: kitFor };
