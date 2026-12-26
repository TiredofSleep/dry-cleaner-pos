'use strict';
function kit(env) {
  var DB = env.DB, S = env.S, state = env.state || { params: {} }, window = env.window || {}, can = env.can || function () { return false; }, denyMsg = env.denyMsg || function () {};
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @order @report — a date as YYYY-MM-DD in the SHOP’s timezone */
function isoLocal(d){ return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @price — look a price-book item up by id */
function priceItem(id){ return DB.prices.find(p=>p.id==id); }
/* @order — look an order up by id, resolving the in-memory draft too so an unsaved ticket is still editable */
function order(id){ var d=window.__draftOrder; if(d && d.id==id) return d; return DB.orders.find(o=>o.id==id); }
/* @customer — look a customer up by id—the single resolver every screen shares */
function cust(id){
  var c=DB.customers.find(x=>x.id==id);
  if(c && c.mergedInto && c.mergedInto!==id){ var k=DB.customers.find(x=>x.id==c.mergedInto); if(k) return k; }
  return c;
}
/* @customer — a name for a person to read, business first when there is one */
function custName(c){ if(!c) return ''; var nm=((c.first||'')+' '+(c.last||'')).trim(); if(c.isBusiness&&(c.business||'').trim()) return c.business.trim()+(nm?' ('+nm+')':''); return nm; }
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
/* @press — is this piece a BOTTOM for press-STATION purposes */
function pressBottom(p){ var nm=(((p&&p.name)||'')+' '+((p&&p.cat)||'')).toLowerCase(); var sv=((p&&p.service)||'').toLowerCase();
  if(/skirt|coverall|overall|jumpsuit/.test(nm)) return false;
  if(/pant|short|cargo|jean|trouser|slack/.test(nm)) return true;
  if(/bottom/.test(sv)) return true;
  return false; }
/* @press @assemble — which of the four press stations a piece belongs to—the rule the close-bags slip counts against */
function stationFor(p){ var sv=(p&&p.service)||'';
  if(/wash|fold|household|bedding|comforter|drape|linen/i.test(sv)) return '';
  return (/wet\s*press/i.test(sv)?'W':'D')+(pressBottom(p)?'P':'T'); }
/* @press @assemble — which of the four press stations a piece is owed to */
function pieceStation(l){ if(!l||l.wf) return ''; var pi=l.priceId?priceItem(l.priceId):null; if(!pi) return ''; var st=pi.station?(pi.station==='none'?'':pi.station):stationFor(pi); return (st==='WT'||st==='WP'||st==='DT'||st==='DP')?st:''; }
/* @assemble @store — which COUNTER's production schedule an order belongs to */
function orderRungStore(o){ var r=Number((o&&o.rungStore!=null)?o.rungStore:((o&&o.storeId)!=null?o.storeId:1)); return STORES.counterOf(r); }
/* @assemble @store — WHERE THE PIECES WERE DETAILED */
function orderDetailStore(o){ var d=Number((o&&o.detailStore!=null)?o.detailStore:orderRungStore(o)); return STORES.counterOf(d); }
/* @render @report — a vertical bar chart from [{l,v}] for the owner's graphs, each bar labelled, money shown as dollars */
function gBars(title,rows,opts){ opts=opts||{}; var max=1; rows.forEach(function(r){ if(r.v>max) max=r.v; });
  var bars=rows.map(function(r){ var px=Math.max(r.v>0?3:1, Math.round(r.v/max*120));
    return '<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;min-width:0;height:150px" title="'+esc(r.l+': '+(opts.money?money(r.v):r.v))+'">'+
      '<div style="font-size:9px;color:#5a6b7b;white-space:nowrap;overflow:hidden;max-width:100%">'+(r.v?(opts.money?('$'+(r.v>=100?Math.round(r.v):r.v.toFixed(0))):r.v):'')+'</div>'+
      '<div style="width:68%;max-width:26px;background:'+(r.c||'#1666b0')+';border-radius:3px 3px 0 0;height:'+px+'px"></div>'+
      '<div style="font-size:8.5px;color:#8a97a5;white-space:nowrap;overflow:hidden;max-width:100%">'+esc(r.l)+'</div></div>'; }).join('');
  return '<div class="panel" style="margin:0"><b style="font-size:14px">'+title+'</b><div style="display:flex;align-items:flex-end;gap:2px;margin-top:6px">'+bars+'</div></div>'; }
/* @render @report — a horizontal bar list from [{l,v}], for top-N slices */
function gRows(title,rows,opts){ opts=opts||{}; var max=1; rows.forEach(function(r){ if(r.v>max) max=r.v; });
  var body=rows.map(function(r){ var pc=Math.max(2,Math.round(r.v/max*100));
    return '<div style="display:flex;align-items:center;gap:8px;margin-top:4px" title="'+esc(r.l+': '+(opts.money?money(r.v):r.v))+'">'+
      '<span style="width:38%;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(r.l)+'</span>'+
      '<div style="flex:1;background:#eef2f7;border-radius:4px"><div style="width:'+pc+'%;background:'+(r.c||'#1666b0')+';border-radius:4px;height:15px"></div></div>'+
      '<span style="font-size:12px;font-weight:700;min-width:52px;text-align:right">'+(opts.money?money(r.v):r.v)+'</span></div>'; }).join('');
  return '<div class="panel" style="margin:0"><b style="font-size:14px">'+title+'</b>'+(rows.length?body:'<p class="muted">nothing yet</p>')+'</div>'; }
/* @screen @admin @report — every slice of the shop the data supports, over a chosen window */
function adminGraphs(){ if(!can('reports')){ denyMsg(); return ''; }
  var days=Number(state.params.gdays)||30; var now=new Date(); var from=new Date(now.getFullYear(),now.getMonth(),now.getDate()-(days-1));
  var dayKeys=[]; for(var i=0;i<days;i++){ var d=new Date(from.getFullYear(),from.getMonth(),from.getDate()+i); dayKeys.push(isoLocal(d)); }
  var lbl=function(iso){ return String(Number(iso.slice(5,7)))+'/'+String(Number(iso.slice(8,10))); };
  var inRange=function(ts){ var d=isoLocal(new Date(ts||0)); return d>=dayKeys[0] && d<=dayKeys[days-1]; };
  var dayOf=function(ts){ return isoLocal(new Date(ts||0)); };
  var regDay={},meth={},store={},payer={};
  (DB.payments||[]).forEach(function(p){ if(!p||p.voided) return; var ts=Number(p.date)||0; if(!inRange(ts)) return; var amt=Number(p.amount)||0;
    var dk=dayOf(ts); regDay[dk]=(regDay[dk]||0)+amt;
    var m=/cash/i.test(p.method||'')?'💵 Cash':(/check/i.test(p.method||'')?'🧾 Check':'💳 Card'); meth[m]=(meth[m]||0)+amt;
    var sid=(p.takenStore!=null?p.takenStore:p.storeId); var sn=(storeById(Number(sid))||{}).name||('Store '+sid); store[sn]=(store[sn]||0)+amt;
    var cid=p.customerId||((order(p.orderId)||{}).customerId); var c=cid?cust(cid):null; if(c&&amt>0){ var nm=custName(c); payer[nm]=(payer[nm]||0)+amt; } });
  var ordDay={},pcsDay={},tickSum={},tickN={},hrHist={},items={},stations={WT:0,WP:0,DP:0,DT:0},firstOrder={},newDay={};
  (DB.orders||[]).forEach(function(o){ if(!o||o.status==='Void') return;
    var f=firstOrder[o.customerId]; if(f==null||((o.createdAt||0)<f)) firstOrder[o.customerId]=o.createdAt||0; });
  (DB.orders||[]).forEach(function(o){ if(!o||o.status==='Void'||o.splitFrom) return; var ts=o.createdAt||0; if(!inRange(ts)) return;
    var dk=dayOf(ts); ordDay[dk]=(ordDay[dk]||0)+1; var pcs=o.pieceCount||(o.lines||[]).length||0; pcsDay[dk]=(pcsDay[dk]||0)+pcs;
    try{ var t=computeTotals(o).total; tickSum[dk]=(tickSum[dk]||0)+t; tickN[dk]=(tickN[dk]||0)+1; }catch(e){}
    var dt=new Date(ts); hrHist[dt.getHours()]=(hrHist[dt.getHours()]||0)+1;
    (o.lines||[]).forEach(function(l){ var pi=l.priceId?priceItem(l.priceId):null; if(pi) items[pi.name]=(items[pi.name]||0)+1; var st=pieceStation(l); if(st) stations[st]++; }); });
  Object.keys(firstOrder).forEach(function(cid){ if(inRange(firstOrder[cid])){ var dk=dayOf(firstOrder[cid]); newDay[dk]=(newDay[dk]||0)+1; } });
  var labor={}; (DB.timeclock||[]).forEach(function(t){ if(!t||t.voided||!t.in) return; if(!inRange(t.in)) return; var dk=dayOf(t.in); labor[dk]=(labor[dk]||0)+((t.out||((DB.employees||[]).some(function(e){ return e.id===t.empId&&e.active===false; })?t.in:Date.now())  )-t.in)/3600000; });
  var mk=function(map,round){ return dayKeys.map(function(k){ var v=map[k]||0; return {l:lbl(k), v:round?Math.round(v*10)/10:Math.round(v)}; }); };
  var topN=function(map,n,moneyv){ return Object.keys(map).map(function(k){ return {l:k, v:moneyv?Math.round(map[k]*100)/100:map[k]}; }).sort(function(a,b){ return b.v-a.v; }).slice(0,n); };
  var gstore=state.params.gstore||'all';
  var DAY3=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], prodWd={}, ownPD=S().plantDays||null; (ownPD||STORES.plantDays).forEach(function(d){ prodWd[d]=0; });
  (DB.batches||[]).forEach(function(b){ if(!b||b.status==='merged') return; if(!inRange(b.closedAt||0)) return; var ed=b.expectedDay; if(!ed) return; var wday=new Date(ed+'T12:00:00').getDay(); if(prodWd[wday]==null){ if(!ownPD) return; prodWd[wday]=0; } prodWd[wday]+=((b.counts||{}).total||0); });
  var detDay={};
  (DB.orders||[]).forEach(function(o){ if(!o||o.status==='Void'||o.splitFrom) return; if(!inRange(o.createdAt||0)) return; if(gstore!=='all' && String(orderDetailStore(o))!==String(gstore)) return; var n=(o.lines||[]).filter(function(l){ return pieceStation(l); }).length; if(n){ var dk=dayOf(o.createdAt||0); detDay[dk]=(detDay[dk]||0)+n; } });
  var chip=function(n,txt){ return '<span class="chip '+(days===n?'on':'')+'" onclick="go(\'admin\',{tab:\'graphs\',gdays:'+n+',gstore:\''+gstore+'\'})">'+txt+'</span>'; };
  var h='<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap"><h2 style="margin:0">📊 Graphs — last '+days+' days</h2><div>'+chip(7,'7 days')+' '+chip(30,'30 days')+' '+chip(90,'90 days')+'</div></div>';
  h+='<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px">';
  h+=gBars('💵 Money through the register, by day', mk(regDay), {money:true});
  h+=gBars('📥 Orders taken, by day', mk(ordDay));
  h+=gBars('🧺 Pieces taken in, by day', mk(pcsDay));
  h+=gBars('🎫 Average ticket, by day', dayKeys.map(function(k){ return {l:lbl(k), v:tickN[k]?Math.round(tickSum[k]/tickN[k]):0}; }), {money:true});
  h+=gBars('🎒 Production commitment — pieces by press day', Object.keys(prodWd).sort().map(function(d){ return [d,DAY3[d]]; }).map(function(p){ return {l:p[1], v:prodWd[p[0]]||0, c:'#1f7a4d'}; }));
  h+=gBars('🕐 When orders walk in — by hour', Object.keys(hrHist).sort(function(a,b){return a-b;}).map(function(hh){ return {l:(hh%12||12)+(hh<12?'a':'p'), v:hrHist[hh]}; }));
  h+=gBars('🆕 First-time customers, by day', mk(newDay), {});
  h+=gBars('⏱ Labor hours on the clock, by day', mk(labor,true));
  h+=gRows('💳 How they pay', topN(meth,5,true), {money:true});
  h+=gRows('🏪 Register by store', topN(store,6,true), {money:true});
  h+=gRows('👕 Press-station mix (pieces)', [{l:'Wet Press Shirts',v:stations.WT},{l:'Wet Press Pants',v:stations.WP},{l:'Dry Press Pants',v:stations.DP},{l:'Dry Press (other)',v:stations.DT}]);
  h+=gRows('🏆 Top items', topN(items,10));
  h+=gRows('👑 Top customers by money taken', topN(payer,10,true), {money:true});
  h+=gRows('💰 Balances on the books (A/R)', (DB.customers||[]).filter(function(c){ return (c.balance||0)>0.004; }).map(function(c){ return {l:custName(c), v:Math.round(c.balance*100)/100, c:'#c47f17'}; }).sort(function(a,b){ return b.v-a.v; }).slice(0,10), {money:true});
  h+='</div>';
  var gschip=function(v,txt){ return '<span class="chip '+(gstore===v?'on':'')+'" onclick="go(\'admin\',{tab:\'graphs\',gdays:'+days+',gstore:\''+v+'\'})">'+txt+'</span>'; };
  var _stName=(gstore==='all')?'all stores':String(((storeById(Number(gstore))||{}).name||('store '+gstore))).split('–').pop().trim();
  h+='<div style="margin-top:10px">'+gBars('🧵 Pieces detailed, by day — '+esc(_stName), mk(detDay), {})+
     '<div class="row" style="gap:6px;margin-top:6px;align-items:center;flex-wrap:wrap"><span class="muted" style="font-size:12px">Store:</span>'+gschip('all','All stores')+STORES.counterIds.map(function(id){ return gschip(String(id),STORES.name(id)); }).join('')+'</div></div>';
  h+='<p class="muted" style="font-size:11.5px;margin-top:8px">Production commitment counts each closed group’s pieces on the press day it’s committed to ('+Object.keys(prodWd).sort().map(function(d){ return DAY3[d]; }).join('/')+'). Pieces detailed counts garments given an item type, by the day taken in, for the chosen store. Register slices are recorded payments. Average ticket asks computeTotals — the same math the counter uses. Hover any bar for the exact number.</p>';
  return h; }
  return { adminGraphs: adminGraphs };
}
const STORES = require('./stores');
const reportsM = require('./reports'), routeM = require('./route'), payrollM = require('./payroll'), adminM = require('./admin');
/* @report @port */
function kitFor(v, till, punches, ctx) {
  const c0 = ctx || {}, book = v.pricebook || {};
  const byId = function (a, b) { const x = String(a && a.id), y = String(b && b.id); return x < y ? -1 : (x > y ? 1 : 0); };
  const os = (v.orders || []).map(function (o) { const x = routeM.v1Order(o, v.money); x.pieceCount = (o.lines && o.lines.length) || o.pieces || 0; if (o.splitFrom) x.splitFrom = o.splitFrom; return x; }).sort(byId), oById = Object.create(null); os.forEach(function (o) { oById[o.id] = o; });
  const settings = { stores: Object.keys(book.stores || {}).map(function (id) { return adminM.v1Store(book.stores[id]); }), plantDays: book.plantDays || null };
  return kit({ DB: { payments: reportsM.v1Payments(till, v.money, oById).slice().sort(byId), orders: os, timeclock: payrollM.v1Timeclock(punches, v.clock), employees: (v.staff && v.staff.employees) || []  , batches: JSON.parse(JSON.stringify(c0.batches || [])), customers: (v.customers || []).map(function (c) { return routeM.v1Cust(c, v.money); }).filter(Boolean).sort(byId), prices: (book.items || []).map(adminM.v1Item) },
    S: function () { return settings; }, state: { params: c0.params || {} }, can: c0.can || function () { return true; }, denyMsg: c0.denyMsg });
}
module.exports = { kit: kit, kitFor: kitFor };
