'use strict';
function kit(env) {
  var DB = env.DB, S = env.S, window = env.window || {}, can = env.can || function () { return false; }, denyMsg = env.denyMsg || function () {}, logEvent = env.logEvent || function () {}, empName = env.empName || function () { return ''; }, document = env.document || { createElement: function () { return { click: function () {} }; } };
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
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
/* @order — the part of an order that is taxed */
function orderTaxable(o){ return orderSubtotal(o); }
/* @order — the taxable part of the order-wide upcharges */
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
/* @screen @admin @money @refund — the queue of refund requests waiting on an owner, which needs a fresh PIN to approve */
function adminRefundReq(){
  var reqs=(DB.refundRequests||[]).slice().sort(function(a,b){ return (b.ts||0)-(a.ts||0); });
  var pending=reqs.filter(function(r){ return r.status==='pending'; });
  var approved=reqs.filter(function(r){ return r.status==='approved'; });
  var h='<h2>↩ Refund requests</h2><p class="help">Staff and managers request refunds here; you approve or decline. After you <b>approve</b>, staff finish it at the order — the money goes back and they choose to <b>void</b> the order or <b>redo</b> it at no charge. Both are no-charge, so nothing happens without your approval.</p>';
  if(!pending.length) h+='<p class="muted">No pending requests. 🎉</p>';
  else { h+='<table><tr><th>Order</th><th>Customer</th><th>Amount</th><th>Reason</th><th>Requested by</th><th></th></tr>';
    pending.forEach(function(r){ var o=order(r.orderId); var gone=!o;
      h+='<tr><td><b>'+esc(r.orderNum)+'</b></td><td>'+esc(r.customer||'')+'</td><td>'+money(r.amount||0)+' <span class="muted" style="font-size:11px">('+(r.mode==='items'?((r.itemCount||(r.lineIds||[]).length)+' item'+(((r.itemCount||(r.lineIds||[]).length))>1?'s':'')):'whole order')+')</span></td><td>'+esc(r.reason||'')+'</td><td>'+esc(r.by||'')+' <span class="muted">('+esc(r.role||'')+')</span><br><span class="muted" style="font-size:11px">'+new Date(r.ts).toLocaleString([],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})+'</span></td><td style="white-space:nowrap">'+
        (gone? '<span class="muted">order gone</span> <button class="back" onclick="refundReqDecline(\''+r.id+'\')">Clear</button>'
             : '<button class="btn" style="background:#2e8b57;color:#fff" onclick="refundReqApproveAsk(\''+r.id+'\')">✓ Approve</button> <button class="back" onclick="refundReqDecline(\''+r.id+'\')">✕ Decline</button>')+'</td></tr>'; });
    h+='</table>'; }
  if(approved.length){ h+='<h3 style="margin-top:16px">Approved — waiting for staff to complete at the order</h3><table><tr><th>Order</th><th>Amount</th><th>Approved by</th></tr>'; approved.forEach(function(r){ h+='<tr><td>'+esc(r.orderNum)+'</td><td>'+money(r.amount||0)+'</td><td>'+esc(r.decidedBy||'')+'</td></tr>'; }); h+='</table>'; }
  var decided=reqs.filter(function(r){ return r.status==='declined'||r.status==='done'; }).slice(0,15);
  if(decided.length){ h+='<h3 style="margin-top:16px">Recent decisions</h3><table><tr><th>Order</th><th>Amount</th><th>Reason</th><th>Result</th></tr>'; decided.forEach(function(r){ h+='<tr><td>'+esc(r.orderNum)+'</td><td>'+money(r.amount||0)+'</td><td>'+esc(r.reason||'')+'</td><td>'+(r.status==='done'?'<span style="color:#2e8b57">refunded · '+(r.disposition==='redo'?'redo':(r.disposition==='void'?'voided':'kept'))+'</span>':'<span class="muted">declined</span>')+(r.decidedBy?' <span class="muted">· '+esc(r.decidedBy)+'</span>':'')+'</td></tr>'; }); h+='</table>'; }
  return h;
}
/* @price @report — downloads the whole price book as a CSV file */
function exportPriceListCSV(){
  let csv='Service,Category,Item,Pieces,Taxable,Rack,Price\n';
  DB.prices.forEach(p=>csv+=[p.service,p.cat,'"'+p.name+'"',p.pieces,p.taxable,p.rack,p.price].join(',')+'\n');
  const a=document.createElement('a'); a.href='data:text/csv,'+encodeURIComponent(csv); a.download=STORES.slug+'-pricelist.csv'; a.click();
}
/* @customer @report @audit — downloads every customer as a CSV with their balance and total spent */
function exportCustomersCSV(){ if(!can('customers')){ denyMsg(); return; } logEvent('Customer export', DB.customers.length+' customers downloaded (CSV) · by '+(empName()||'—')); let csv='First,Last,Phone,Email,MainStore,Account,Balance,Credit,Route,TotalSpent\n';
  DB.customers.forEach(c=>{ let spent=0; DB.orders.filter(o=>o.customerId===c.id&&o.status==='PickedUp').forEach(o=>spent+=computeTotals(o).total); csv+=['"'+c.first+'"','"'+c.last+'"',c.phone,c.email||'',(storeById(c.mainStore)||{}).name||'',c.isAccount?'Y':'N',(c.balance||0).toFixed(2),(c.credit||0).toFixed(2),'"'+(c.route||'')+'"',spent.toFixed(2)].join(',')+'\n'; });
  const a=document.createElement('a'); a.href='data:text/csv,'+encodeURIComponent(csv); a.download=STORES.slug+'-customers.csv'; a.click(); }

  return { computeTotals: computeTotals, adminRefundReq: adminRefundReq, exportPriceListCSV: exportPriceListCSV, exportCustomersCSV: exportCustomersCSV };
}
const STORES = require('./stores');
const routeM = require('./route'), adminM = require('./admin'), hlc = require('./hlc');
/* @customer — a customer's name as the refunds page shows it */
function nameOf(c) { if (!c) return ''; const nm = ((c.first || '') + ' ' + (c.last || '')).trim(); return (c.isBusiness && String(c.business || '').trim()) ? String(c.business).trim() + (nm ? ' (' + nm + ')' : '') : nm; }
/* @refund @fold — every refund request from the facts, oldest first */
function refundRequestsOf(events, orders, customers, staffRole) {
  const oById = Object.create(null), cById = Object.create(null), cur = Object.create(null), out = [];
  (orders || []).forEach(function (o) { oById[o.id] = o; }); (customers || []).forEach(function (c) { cById[c.id] = c; });
  (events || []).filter(function (e) { return e && /^order\.refund(Requested|Decided|Paid|Done)$/.test(e.type); }).slice().sort(hlc.compareEvents).forEach(function (e) {
    const p = e.payload || {}, o = oById[p.orderId], r = cur[p.orderId], at = Number(p.happenedAt) || e.at || 0;
    if (e.type === 'order.refundRequested') { const x = { id: String(p.reqId || e.id).replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 64), orderId: p.orderId, orderNum: o ? o.number : String(p.orderId), customer: o ? nameOf(cById[o.custId]) : '', amount: (Number(p.cents) || 0) / 100, mode: p.mode || 'order', itemCount: p.itemCount || 0, lineIds: (p.lineIds || []).slice(), reason: p.reason || '', by: p.by || '', role: (staffRole && p.byId) ? (staffRole(p.byId) || '') : '', ts: at, status: 'pending' }; cur[p.orderId] = x; out.push(x); return; }
    if (!r) return;
    if (e.type === 'order.refundDecided' && r.status === 'pending') { r.status = p.status === 'approved' ? 'approved' : 'declined'; r.decidedBy = p.by || ''; r.decidedAt = at; return; }
    if (e.type === 'order.refundPaid' && r.status === 'approved') { r.paid = true; return; }
    if (e.type === 'order.refundDone' && r.status === 'approved' && r.paid) { r.status = 'done'; r.disposition = p.disposition || ''; }
  });
  return out;
}
/* @refund @admin @port */
function kitFor(v, events, ctx) {
  const c0 = ctx || {}, book = v.pricebook || {};
  const staffRole = function (id) { const e = ((v.staff && v.staff.employees) || []).filter(function (x) { return x.id === id; })[0]; return e ? e.role || '' : ''; };
  const os = (v.orders || []).map(function (o) { return routeM.v1Order(o, v.money); });
  const cs = (v.customers || []).map(function (c) { const x = routeM.v1Cust(c, v.money); if (!x) return null; const a = (v.money && v.money.customers && v.money.customers[c.id]) || {}; x.credit = (a.credit || 0) / 100; x.email = c.email || ''; x.route = c.route || ''; x.isAccount = !!c.isAccount; return x; }).filter(Boolean);
  const settings = { stores: Object.keys(book.stores || {}).map(function (id) { return adminM.v1Store(book.stores[id]); }) };
  const reqs = refundRequestsOf(events, v.orders, v.customers, staffRole);
  const k = kit({ DB: { refundRequests: reqs, orders: os, customers: cs, prices: (book.items || []).map(adminM.v1Item), upcharges: (book.upcharges || []).map(adminM.v1Up) }, S: function () { return settings; },
    can: c0.can, denyMsg: c0.denyMsg, logEvent: c0.logEvent, empName: c0.empName, document: c0.document });
  k.requests = reqs;
  k.orderOfReq = function (reqId) { const r = reqs.filter(function (x) { return x.id === String(reqId); })[0]; return r ? r.orderId : null; };
  return k;
}
module.exports = { kit: kit, kitFor: kitFor, refundRequestsOf: refundRequestsOf };
