'use strict';
function kit(env) {
  var DB = env.DB, window = env.window || {}, state = env.state || { params: {} }, can = env.can || function () { return false; }, denyMsg = env.denyMsg || function () {}, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, val = env.val || function () { return ''; }, toast = env.toast || function () {}, go = env.go || function () {}, saveDB = env.saveDB || function () {}, hlcNow = env.hlcNow || function () { return 0; }, S = env.S || function () { return { stores: [] }; }, cust = env.cust || function () { return null; }, isOwner = env.isOwner || function () { return false; }, empName = env.empName || function () { return ''; }, logEvent = env.logEvent || function () {};
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @price — look a price-book item up by id */
function priceItem(id){ return DB.prices.find(p=>p.id==id); }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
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
/* @price — the bulk price change box */
function bulkPrice(){ if(!can('prices')){ denyMsg(); return; }
  modal('<h2>↕ Bulk price change</h2><p class="help">Applies to every item currently shown.</p>'+
    '<label>Change by</label><select id="bm"><option value="pct">Percent %</option><option value="amt">Dollar amount $</option></select>'+
    '<label>Value (use negative to lower)</label><input id="bv" type="number" step="0.01" value="5">'+
    '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="applyBulk()">Apply</button></div>');
}
/* @price @log — apply the bulk change to every item shown, never below zero, and log it */
function applyBulk(){ if(!can('prices')){ denyMsg(); return; }
  const m=val('bm'),v=Number(val('bv'))||0; const f=(state.params.pf||'').toLowerCase();
  DB.prices.filter(p=>!f||(p.name+p.service+p.cat).toLowerCase().includes(f)).forEach(p=>{ var was=Number(p.price)||0; p.price=Math.max(0,Math.round((m==='pct'?p.price*(1+v/100):p.price+v)*100)/100); p._t=hlcNow();
    if(Math.round(was*100)!==Math.round(p.price*100)) logEvent('Price change', (p.service||'')+' · '+p.name+': '+money(was)+' → '+money(p.price)+' (bulk '+(m==='pct'?v+'%':money(v))+') · new tickets only · by '+(empName()||'—')); });
  saveDB(); closeModal(); toast('Prices updated'); go('admin',{tab:'prices'});
}
/* @price @order — the pieces on one order whose price differs from the book today, and the old and new totals */
function _reprChanges(o){
  var changed=[];
  (o.lines||[]).forEach(function(l,i){ if(l.wf||!l.priceId) return; var pi=priceItem(l.priceId); if(!pi) return;
    var bp=Number(pi.price)||0, cur=Number(l.price)||0; if(Math.round(bp*100)!==Math.round(cur*100)) changed.push({i:i,name:pi.name,old:cur,nu:bp}); });
  var oldTotal=computeTotals(o).total;
  if(!changed.length) return {changed:changed,oldTotal:oldTotal,newTotal:oldTotal,delta:0,paid:orderPaidTotal(o)};
  var clone=JSON.parse(JSON.stringify(o)); clone.taxRate=null;     changed.forEach(function(c){ clone.lines[c.i].price=c.nu; });
  var newTotal=computeTotals(clone).total;
  return {changed:changed,oldTotal:oldTotal,newTotal:newTotal,delta:newTotal-oldTotal,paid:orderPaidTotal(o)};
}
/* @price @order — the orders still open */
function _reprOpen(){ return (DB.orders||[]).filter(function(o){ return o.status!=='PickedUp' && o.status!=='Void' && !o.voided && !o.comp; }); }
/* @price @owner — preview re-pricing open orders to the current book, unpaid and fully paid shown apart */
function repriceOpenPreview(){ if(!isOwner()){ denyMsg(); return; }
  var open=_reprOpen(); var unpaid=[], paid=[]; var totU=0, totP=0;
  open.forEach(function(o){ var ch=_reprChanges(o); if(!ch.changed.length) return; var fully=ch.paid>0.005 && ch.paid>=ch.oldTotal-0.005; if(fully){ paid.push({o:o,ch:ch}); totP+=ch.delta; } else { unpaid.push({o:o,ch:ch}); totU+=ch.delta; } });
  if(!unpaid.length && !paid.length){
    modal('<h2>🔄 Re-price open orders</h2><p>Every open order already matches the current Price Book — <b>nothing to change</b>.</p><p class="help">If you expected changes, first make sure the <b>Price Book</b> itself shows the new prices. This tool copies the book onto open invoices; it doesn\'t invent prices.</p><div class="row" style="justify-content:flex-end"><button class="btn" onclick="closeModal()">OK</button></div>');
    return; }
  function tbl(list){ var h='<div style="max-height:250px;overflow:auto;border:1px solid #e2e2e2;border-radius:8px;margin-top:6px"><table style="margin:0"><tr><th>Order</th><th>Customer</th><th>Status</th><th>Pcs</th><th class="right">Now</th><th class="right">New</th><th class="right">Δ</th></tr>';
    list.forEach(function(x){ var c=cust(x.o.customerId)||{}; h+='<tr><td>'+esc(x.o.number)+'</td><td>'+esc(((c.first||'')+' '+(c.last||'')).trim()||'—')+'</td><td>'+esc(x.o.status||'')+'</td><td>'+x.ch.changed.length+'</td><td class="right">'+money(x.ch.oldTotal)+'</td><td class="right"><b>'+money(x.ch.newTotal)+'</b></td><td class="right" style="color:'+(x.ch.delta>=0?'#1e8449':'#c0392b')+'">'+(x.ch.delta>=0?'+':'')+money(x.ch.delta)+'</td></tr>'; });
    return h+'</table></div>'; }
  var h='<h2>🔄 Re-price open orders to the current book</h2>';
  h+='<p class="help">Copies each item\'s <b>current Price Book</b> price onto open (not-picked-up) invoices. Custom "Describe &amp; Price" pieces and Wash &amp; Fold are left alone. Every change is logged in Activity.</p>';
  h+='<div class="panel" style="background:#eef6ff;padding:10px;margin:0"><b>'+unpaid.length+'</b> unpaid order(s) will change · net <b style="color:'+(totU>=0?'#1e8449':'#c0392b')+'">'+(totU>=0?'+':'')+money(totU)+'</b></div>';
  h+=tbl(unpaid);
  if(paid.length){ h+='<div class="panel" style="background:#fff6e5;padding:10px;margin-top:12px">⚠ <b>'+paid.length+'</b> already-paid order(s) would also change (net '+(totP>=0?'+':'')+money(totP)+'). Re-pricing these can leave a new balance the customer owes — usually skip them.</div>'+tbl(paid); }
  h+='<div class="row" style="justify-content:space-between;margin-top:14px"><button class="back" onclick="closeModal()">Cancel</button><div>'+
     (paid.length?'<button class="back" onclick="repriceOpenApply(true)" title="Includes already-paid orders">Re-price ALL '+(unpaid.length+paid.length)+' (incl. paid)</button> ':'')+
     '<button class="btn green" onclick="repriceOpenApply(false)">Re-price '+unpaid.length+' unpaid ▶</button></div></div>';
  modal(h);
}
/* @price @owner @log — re-price open orders to the current book, paid ones only when asked */
function repriceOpenApply(includePaid){ if(!isOwner()){ denyMsg(); return; }
  var open=_reprOpen(); var n=0, tot=0, now=Date.now();
  open.forEach(function(o){ var ch=_reprChanges(o); if(!ch.changed.length) return; var fully=ch.paid>0.005 && ch.paid>=ch.oldTotal-0.005; if(fully && !includePaid) return;
    ch.changed.forEach(function(c){ o.lines[c.i].price=c.nu; }); o._t=now; n++; tot+=ch.delta;
    logEvent('Re-price to book', o.number+' · '+ch.changed.length+' pc · '+money(ch.oldTotal)+' → '+money(ch.newTotal)+(fully?' (was paid)':'')+' · by '+(empName()||'—')); });
  saveDB(); closeModal(); toast('🔄 Re-priced '+n+' order(s) · net '+(tot>=0?'+':'')+money(tot)); go('admin',{tab:'prices'});
}
/* @price — is this price-book record retired—marked, never deleted */
function isRetired(r){ return !!(r && r.retired); }
/* @price — the price book minus retired items - retired stays on old orders but is never offered again */
function activePrices(){ return (DB.prices||[]).filter(function(p){ return !isRetired(p); }); }
/* @price @garment — the price-book item a garment's description names, longest name wins */
function itemFromDesc(desc){
  var d=String(desc||'').trim(); if(!d) return null;
  var hits=activePrices().filter(function(p){
    var n=String(p.name||'').trim(); if(!n || p.rack==='manual') return false;
    var rx=new RegExp('(^|[^a-z0-9])'+n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'([^a-z0-9]|$)','i');
    return rx.test(d);
  });
  if(!hits.length) return null;
  var mx=Math.max.apply(null,hits.map(function(p){ return String(p.name).length; }));
  hits=hits.filter(function(p){ return String(p.name).length===mx; });
  return hits.length===1 ? hits[0] : null;
}
  return { bulkPrice: bulkPrice, applyBulk: applyBulk, computeTotals: computeTotals, _reprChanges: _reprChanges, _reprOpen: _reprOpen, repriceOpenPreview: repriceOpenPreview, repriceOpenApply: repriceOpenApply, itemFromDesc: itemFromDesc };
}
const admin = require('./admin');
/* @price @admin — the price book items whose name, service or category holds the words typed */
function shown(items, pf) { const f = String(pf || '').toLowerCase(); return (items || []).filter(function (x) { const p = admin.v1Item(x); return !f || (p.name + p.service + p.cat).toLowerCase().includes(f); }); }
/* @price @admin @port */
function kitFor(book, ctx) {
  const c0 = ctx || {}, prices = ((book && book.items) || []).map(admin.v1Item), was = prices.map(function (p) { return p.price; });
  const k = kit({ DB: { prices: prices }, state: { params: { pf: c0.pf || '' } }, can: c0.can, denyMsg: c0.denyMsg, modal: c0.modal, closeModal: c0.closeModal, val: c0.val, toast: c0.toast });
  return {
    open: function () { k.bulkPrice(); },
    apply: function () { k.applyBulk(); return prices.map(function (p, i) { return p.price !== was[i] ? admin.itemOf(p) : null; }).filter(Boolean); }
  };
}
/* @price @order @owner @port */
function repriceFor(v, till, ctx) {
  const reports = require('./reports'), route = require('./route'), c0 = ctx || {};
  const src = (v.orders || []).filter(function (o) { return o.status !== 'split'; }), os = src.map(function (o) { return reports.v1OrderR(o, v.money); }), oById = Object.create(null);
  const ask = Object.create(null); ((v.pricebook && v.pricebook.items) || []).forEach(function (it) { if (it.askPrice) ask[it.itemId] = 1; });
  src.forEach(function (o, n) { (o.lines || []).forEach(function (l, i) { if (c0.isWF && c0.isWF(o, l) && os[n].lines[i]) os[n].lines[i].wf = true; if (l.priceId && ask[l.priceId] && os[n].lines[i]) delete os[n].lines[i].priceId; if (Number.isInteger(l.typedWas) && os[n].lines[i]) delete os[n].lines[i].priceId;   }); oById[o.id] = os[n]; });
  const cs = Object.create(null); (v.customers || []).forEach(function (c) { cs[c.id] = route.v1Cust(c, v.money); });
  const settings = reports.v1Settings(v.pricebook), before = os.map(function (o) { return (o.lines || []).map(function (l) { return l.price; }); });
  const k = kit({ DB: { orders: os, payments: reports.v1Payments(till, v.money, oById), prices: ((v.pricebook && v.pricebook.items) || []).map(admin.v1Item) }, S: function () { return settings; }, cust: function (id) { return cs[id] || null; },
    isOwner: c0.isOwner, empName: c0.empName, denyMsg: c0.denyMsg, modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, logEvent: c0.logEvent });
  return {
    preview: function () { k.repriceOpenPreview(); },
    apply: function (includePaid) {
      k.repriceOpenApply(includePaid);
      return os.map(function (o, n) { const ch = []; (o.lines || []).forEach(function (l, i) { if (l.price !== before[n][i]) ch.push({ i: i, cents: Math.round(l.price * 100) }); }); return ch.length ? { orderId: o.id, lines: ch } : null; }).filter(Boolean);
    }
  };
}
/* @price @detail — the one item a returning garment's description names, for the station to offer with one tap */
function suggestItem(book, desc) {
  const p = kit({ DB: { prices: ((book && book.items) || []).map(admin.v1Item) } }).itemFromDesc(desc);
  return p ? { itemId: p.id, name: p.name, cents: Math.round((Number(p.price) || 0) * 100) } : null;
}
module.exports = { kit: kit, kitFor: kitFor, shown: shown, repriceFor: repriceFor, suggestItem: suggestItem };

