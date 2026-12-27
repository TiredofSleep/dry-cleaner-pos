/* @tax @report @money — the numbers behind the reports (src/reports/01-numbers.js) */
'use strict';
function kit(env) {
  var S = env.S, DB = env.DB, cust = env.cust, order = env.order, state = env.state, window = env.window || {}, homeStore = env.homeStore || function () { return 1; }, empName = env.empName || function () { return ''; }, printHTMLDoc = env.printHTMLDoc || function () {};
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
/* @order @render — the coloured badge for an order’s status, and the one place Split is written out as "Split into bags"—a bare status a customer would otherwise read as an error */
function statusPill(s){ const m={Received:'rec',Detailed:'det',Assembled:'asm',Racked:'rack',Ready:'ready',PickedUp:'done',Void:'void',Split:'done'}; return '<span class="pill '+(m[s]||'rec')+'">'+(s==='Split'?'Split into bags':s)+'</span>'; }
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
/* @route @customer — is this a route customer */
function custIsRoute(c){ return !!(c && c.route && String(c.route).trim()); }
/* @customer — the same name sorted for a list—and the reason a business is no longer printed as a bare comma */
function custListLabel(c){ if(!c) return ''; if(c.isBusiness&&(c.business||'').trim()){ var nm=((c.first||'')+' '+(c.last||'')).trim(); return c.business.trim()+(nm?' — '+nm:''); } return (c.last||'')+', '+(c.first||''); }
/* @store */
function storeFamily(sid){ var s=storeById(Number(sid)); if(s && STORES.isRoute(s.id,s.name)) return (s.parentStore!=null?Number(s.parentStore):STORES.routeCounter); return Number(sid); }
/* @press — is this piece a BOTTOM for press-STATION purposes */
function pressBottom(p){ var nm=(((p&&p.name)||'')+' '+((p&&p.cat)||'')).toLowerCase(); var sv=((p&&p.service)||'').toLowerCase();
  if(/skirt|coverall|overall|jumpsuit/.test(nm)) return false;
  if(/pant|short|cargo|jean|trouser|slack/.test(nm)) return true;
  if(/bottom/.test(sv)) return true;
  return false; }
/* @press @assemble — is this item a pant-type piece */
function isPantItem(name){ return /pant|short|skirt|cargo|trouser|jean|slack|coverall|overall|jumpsuit/.test((name||'').toLowerCase()); }
/* @press @assemble — which of the four press stations a piece belongs to—the rule the close-bags slip counts against */
function stationFor(p){ var sv=(p&&p.service)||'';
  if(/wash|fold|household|bedding|comforter|drape|linen/i.test(sv)) return '';
  return (/wet\s*press/i.test(sv)?'W':'D')+(pressBottom(p)?'P':'T'); }
/* @report — whole days since an order was ready */
function daysSinceReady(o){ return Math.floor((Date.now()-(o.readyAt||o.createdAt))/86400000); }
/* @report — the date range Reports is looking at */
function rRange(){ var _t=new Date();
  const from=state.params.rfrom||isoLocal(new Date(_t.getFullYear(),_t.getMonth(),1));
  const to=state.params.rto||isoLocal(_t);
  return {from:from,to:to}; }
/* @report @tax */
function rSplitOn(){ return state.params.rsplit==='1'; }
/* @report @tax @money @store — the stores the sales-tax report shows */
function salesTaxReportGroups(split,seen){
  var stores=(S().stores||[]);
  var ratesOf=function(g){ var r={}; g.forEach(function(s){ Object.keys((seen||{})[s.id]||{}).forEach(function(k){ r[k]=1; }); }); var l=Object.keys(r).map(Number).sort(function(a,b){ return a-b; }); return l.length?l:[(g[0]&&g[0].tax)||0]; };
  if(split) return stores.map(function(s){ var r=ratesOf([s]); return {name:s.name, id:s.id, ids:[s.id], rate:r[r.length-1], rates:r, mixed:false}; });
  var by={};
  stores.forEach(function(s){ var f=storeFamily(s.id); (by[f]=by[f]||[]).push(s); });
  var out=[];
  Object.keys(by).forEach(function(f){
    var g=by[f];
    var sellers=g.filter(function(s){ return Object.keys((seen||{})[s.id]||{}).length>0; }), differ;
    if(sellers.length>1) differ=sellers.some(function(a){ return sellers.some(function(b){ return !Object.keys(seen[a.id]).some(function(k){ return seen[b.id][k]; }); }); });
    else { var rates={}; g.forEach(function(s){ rates[String(s.tax||0)]=1; }); differ=Object.keys(rates).length>1; }
    if(differ){ g.forEach(function(s){ var r1=ratesOf([s]); out.push({name:s.name, id:s.id, ids:[s.id], rate:r1[r1.length-1], rates:r1, mixed:true}); }); return; }
    var head=g.filter(function(s){ return Number(s.id)===Number(f); })[0]||g[0];
    var r=ratesOf([head].concat(g.filter(function(s){ return s!==head; })));
    out.push({name:head.name, id:head.id, ids:g.map(function(s){ return s.id; }), rate:r[r.length-1], rates:r, mixed:false});
  });
  return out.sort(function(a,b){ return a.id-b.id; });
}
var TAX_BY_TICKET_FROM=SHOP.TAX_BY_TICKET_FROM;
/* @report @tax @money */
function saleTotals(o){ if(o&&!o.comp&&o.cents&&o.pickedAt&&isoLocal(new Date(o.pickedAt))>=TAX_BY_TICKET_FROM) return {sub:o.cents.sub/100, tax:o.cents.tax/100, total:o.cents.total/100, rate:orderTaxRate(o)}; return computeTotals(o); }
/* @refund @tax */
function isRefundRow(p){ return !!p&&(p.amount||0)<0&&!p.reversal&&/^Refund/i.test(p.method||''); }
/* @refund @tax */
function refundRate(ro){ if(!ro) return 0; if(typeof ro.taxRate==='number') return ro.taxRate; var k=DB.orders.filter(function(o){ return o.parentId===ro.id&&typeof o.taxRate==='number'; })[0]; return k?k.taxRate:0; }
/* @refund @tax @money */
function refundTaxCents(p,ro){ var c=ro&&ro.cents; if(!c||!(c.total>0)){ if(isoLocal(new Date(p.date||0))<TAX_BY_TICKET_FROM) return null; var r=refundRate(ro); return Math.round(Math.round(-(p.amount||0)*100)*(r/(1+r))); } var P=DB.payments||[], mine=P.indexOf(p);
  var me=Math.round(-(p.amount||0)*100), was=0; P.forEach(function(q,i){ if(i===mine||q.orderId!==p.orderId||!isRefundRow(q)) return; var dq=q.date||0, dp=p.date||0; if(dq<dp||(dq===dp&&i<mine)) was+=Math.round(-(q.amount||0)*100); });
  var share=function(x){ return Math.round(c.tax*Math.min(x,c.total)/c.total); }; return share(was+me)-share(was); }
/* @report @tax */
function wholeMonth(from,to){ var m=String(from||'').slice(0,7); return (String(from)===m+'-01'&&to===isoLocal(new Date(Number(m.slice(0,4)),Number(m.slice(5,7)),0)))?m:''; }
/* @report @tax */
function asFiled(m){ var F=S().taxFiledAs, x=m&&F&&F.months&&F.months[m]; if(!x) return null; var d=function(c){ return (c||0)/100; };
  return x.map(function(r){ return {name:r.name,id:r.id,ids:r.ids.slice(),rate:r.rates[r.rates.length-1]||0,rates:r.rates.slice(),mixed:!!r.mixed,orders:r.orders,sub:d(r.gross[0]),tax:d(r.gross[1]),tot:d(r.gross[2]),
    route:{orders:r.route[0],sub:d(r.route[1]),tax:d(r.route[2])},counter:{orders:r.counter[0],sub:d(r.counter[1]),tax:d(r.counter[2])},refunds:d(r.refunds),since:{sub:d(r.since[0]),tax:d(r.since[1])},netSub:d(r.net[0]),netTax:d(r.net[1]),netTot:d(r.net[2])}; }); }
/* @report @tax @money */
function monthNets(){ var out={}; var put=function(at,st,sub,tax){ if(!storeById(st)) return;   var m=isoLocal(new Date(at)).slice(0,7), M=out[m]||(out[m]={}), x=M[st]||(M[st]=[0,0]); x[0]+=sub; x[1]+=tax; };
  DB.orders.forEach(function(o){ if(o.status!=='PickedUp'||!o.pickedAt||o.comp) return; if(o.cents) return put(o.pickedAt,o.storeId,o.cents.sub,o.cents.tax); var t=computeTotals(o), tx=Math.round(t.tax*100); put(o.pickedAt,o.storeId,Math.round(t.total*100)-tx,tx); });
  (DB.payments||[]).forEach(function(p){ if(!isRefundRow(p)) return; var ro=p.orderId?order(p.orderId):null; if(ro&&ro.status==='Void') return; var c=Math.round(-p.amount*100), tx=refundTaxCents(p,ro);
    if(tx==null){ var r=refundRate(ro); tx=Math.round(c*(r/(1+r))); } put(p.date||0,p.storeId,-(c-tx),-tx); });
  return out; }
/* @report @tax @money */
function changesSince(){ var F=S().taxFiledAs, out={}; if(!F||!F.now) return out; var live=monthNets();
  Object.keys(F.now).sort().forEach(function(m){ var was=F.now[m]||{}, is=live[m]||{}, ids={}; Object.keys(was).concat(Object.keys(is)).forEach(function(k){ ids[k]=1; });
    Object.keys(ids).forEach(function(k){ var a=was[k]||[0,0], b=is[k]||[0,0]; if(a[0]!==b[0]||a[1]!==b[1]) (out[m]=out[m]||{})[k]=[b[0]-a[0],b[1]-a[1]]; }); });
  return out; }
/* @report @tax */
function nextToFile(){ var last=Object.keys(S().taxFiled||{}).sort().pop(); return last?isoLocal(new Date(Number(last.slice(0,4)),Number(last.slice(5,7)),1)).slice(0,7):''; }
/* @report @tax @money @email */
function salesTaxFiling(from,to){ var m=wholeMonth(from,to); if(!m||!(S().stores||[]).length) return null; var d=salesTaxReportData(from,to,false), live=monthNets(), c=function(x){ return Math.round((x||0)*100); }, months={}, now={};
  months[m]=d.stores.map(function(s){ var ch=s.since||{sub:0,tax:0}; return {name:String(s.name||'').slice(0,80),id:s.id,ids:s.ids.slice(),rates:(s.rates&&s.rates.length?s.rates:[s.rate||0]).slice(0,12),mixed:!!s.mixed,orders:s.orders,gross:[c(s.sub),c(s.tax),c(s.tot)],
    route:[s.route.orders,c(s.route.sub),c(s.route.tax)],counter:[s.counter.orders,c(s.counter.sub),c(s.counter.tax)],refunds:c(s.refunds),since:[c(ch.sub),c(ch.tax)],net:[c(s.netSub),c(s.netTax),c(s.netTot)]}; });
  var next=nextToFile(), was=(S().taxFiledAs||{}).now||{};
  if(!next||next===m) Object.keys(S().taxFiled||{}).concat([m]).sort().slice(-36).forEach(function(k){ now[k]=live[k]||{}; });
  else { Object.keys(was).forEach(function(k){ now[k]=was[k]; }); if(!now[m]) now[m]=live[m]||{}; }
  return {months:months, now:now}; }
/* @report @tax @money */
function salesTaxBase(m){ var now={}, was=(S().taxFiledAs||{}).now||{}; Object.keys(was).forEach(function(k){ now[k]=was[k]; }); now[m]=monthNets()[m]||{}; return {months:{}, now:now}; }
/* @render @report @tax */
function sinceWords(x){ var w=function(n){ return (n<0?'−':'+')+money(Math.abs(n)); }; return w(x.sub)+' sales, '+w(x.tax)+' tax'; }
/* @render @report @tax */
function rateWords(s){ return ((s.rates&&s.rates.length)?s.rates:[s.rate||0]).map(function(r){ return ((r||0)*100).toFixed(2)+'%'; }).join(' &amp; '); }
/* @report @tax @money — sales and sales tax per store for orders picked up in a date range */
function salesTaxReportData(from,to,split,plain){ var sold=DB.orders.filter(function(o){ return o.status==='PickedUp'&&o.pickedAt&&isoLocal(new Date(o.pickedAt))>=from&&isoLocal(new Date(o.pickedAt))<=to; });
  var month=wholeMonth(from,to), kept=split?null:asFiled(month), next=nextToFile(), carry=!kept&&!!next&&from===next+'-01'&&to>=from&&String(to).slice(0,7)===next, since=(carry&&!plain)?changesSince():{};
  var seen={}; sold.forEach(function(o){ if(typeof o.taxRate==='number') (seen[o.storeId]=seen[o.storeId]||{})[o.taxRate]=1; });
  var stores=salesTaxReportGroups(split,seen).map(function(s){ var sub=0,tax=0,tot=0,cnt=0;
    var rSub=0,rTax=0,rCnt=0,cSub=0,cTax=0,cCnt=0;
    sold.filter(function(o){return s.ids.indexOf(o.storeId)>=0;}).forEach(function(o){ var t=saleTotals(o); sub+=t.sub; tax+=t.tax; tot+=t.total; cnt++;
      var _c=cust(o.customerId)||{};
      if(custIsRoute(_c)){ rSub+=t.sub; rTax+=t.tax; rCnt++; } else { cSub+=t.sub; cTax+=t.tax; cCnt++; } });
    var refT=0,refTC=0,refByRate={}; (DB.payments||[]).forEach(function(p){ if(isRefundRow(p) && s.ids.indexOf(p.storeId)>=0){ var ro=p.orderId?order(p.orderId):null; if(ro&&ro.status==='Void'){ var _sd=ro.pickedAt||ro.pickedAtWas; var _sp=_sd?isoLocal(new Date(_sd)):null; if(!_sp||(_sp>=from&&_sp<=to)) return; if(carry&&((S().taxFiledAs||{}).now||{})[_sp.slice(0,7)]) return;   var _vAt=ro.voided&&ro.voided.at, _fAt=(S().taxFiled||{})[_sp.slice(0,7)]; if(_vAt&&_fAt&&_vAt<_fAt) return; } var rdd=isoLocal(new Date(p.date||0)); if(rdd>=from&&rdd<=to){ refT+=-p.amount; var _tc=refundTaxCents(p,ro); if(_tc!=null) refTC+=_tc; else { var _rr=(ro&&typeof ro.taxRate==='number')?ro.taxRate:(s.rate||0); refByRate[_rr]=(refByRate[_rr]||0)-p.amount; } } } }); refT=Math.round(refT*100)/100;
    var rate=s.rate||0; Object.keys(refByRate).forEach(function(k){ var q=Number(k); refTC+=Math.round(refByRate[k]*(q/(1+q))*100); }); var refTax=refTC/100;     var refSub=Math.round((refT-refTax)*100)/100;
    sub=Math.round(sub*100)/100; tax=Math.round(tax*100)/100; tot=Math.round(tot*100)/100;
    var ch={sub:0,tax:0}; Object.keys(since).forEach(function(m){ s.ids.forEach(function(i){ var x=since[m][i]; if(x){ ch.sub+=x[0]; ch.tax+=x[1]; } }); }); ch.sub/=100; ch.tax/=100;
    return {name:s.name,id:s.id,ids:s.ids,rate:rate,rates:s.rates,mixed:!!s.mixed,orders:cnt,sub:sub,tax:tax,tot:tot,
      route:{orders:rCnt,sub:Math.round(rSub*100)/100,tax:Math.round(rTax*100)/100},
      counter:{orders:cCnt,sub:Math.round(cSub*100)/100,tax:Math.round(cTax*100)/100},refunds:refT,since:ch,netSub:Math.round((sub-refSub+ch.sub)*100)/100,netTax:Math.round((tax-refTax+ch.tax)*100)/100,netTot:Math.round((tot-refT+ch.sub+ch.tax)*100)/100}; });
  if(kept) stores=kept;
  var g={orders:0,sub:0,tax:0,tot:0,refunds:0,netSub:0,netTax:0,netTot:0}; stores.forEach(function(s){ g.orders+=s.orders; g.sub+=s.sub; g.tax+=s.tax; g.tot+=s.tot; g.refunds+=s.refunds; g.netSub+=s.netSub; g.netTax+=s.netTax; g.netTot+=s.netTot; });
  return {stores:stores,combined:g,sold:sold,filed:kept?((S().taxFiled||{})[month]||1):0,live:!!(split&&asFiled(month)),sinceMonths:Object.keys(since),moved:kept?(changesSince()[month]||null):null}; }
/* @render @report @tax */
function filedWords(d){ var mo=function(m){ return new Date(Number(m.slice(0,4)),Number(m.slice(5,7))-1,15).toLocaleString('en-US',{month:'long',year:'numeric'}); }, day=function(t){ var x=new Date(t); return (x.getMonth()+1)+'-'+x.getDate()+'-'+String(x.getFullYear()).slice(2); };
  if(d.filed){ var ch={sub:0,tax:0}; Object.keys(d.moved||{}).forEach(function(k){ ch.sub+=d.moved[k][0]/100; ch.tax+=d.moved[k][1]/100; });
    return ' These are the figures filed'+(d.filed>1?' '+day(d.filed):'')+'.'+(d.moved?' Its tickets have changed since: '+sinceWords(ch)+'. That goes on the next report, never on this one.':''); }
  if(d.live) return ' This view is worked out from the tickets as they stand now. The figures filed are on the one that is not split.';
  return d.sinceMonths.length?' NET includes what tickets of months already filed have changed by since ('+d.sinceMonths.map(mo).join(', ')+').':''; }
/* @render @report @tax — the Sales and Sales Tax report page for a date range */
function salesTaxReportBody(from,to,split,plain){ var d=salesTaxReportData(from,to,split,plain);
  var sinceCell=function(s){ return (s.since&&(s.since.sub||s.since.tax))?'<div class="note" style="font-size:10.5px">changes to months already filed: '+sinceWords(s.since)+'</div>':''; };
  return '<h1>'+SHOP.NAME+' — Sales &amp; Sales Tax</h1><div class="sub">'+from+' &nbsp;&rarr;&nbsp; '+to+'</div>'+
    '<table><tr><th>Store</th><th class="r">Rate</th><th class="r">Orders</th><th class="r">Gross Sales</th><th class="r">Gross Tax</th><th class="r">Refunds</th><th class="r">NET Sales</th><th class="r">NET Tax</th><th class="r">NET Total</th></tr>'+
    d.stores.map(function(s){ return '<tr><td>'+esc(s.name)+(s.ids&&s.ids.length>1?' (incl. delivery)':'')+((s.route&&s.route.orders&&s.counter&&s.counter.orders)?('<div class="note" style="font-size:10.5px">of which — route '+s.route.orders+' · '+money(s.route.sub)+' (tax '+money(s.route.tax)+') · counter '+s.counter.orders+' · '+money(s.counter.sub)+' (tax '+money(s.counter.tax)+')</div>'):((s.route&&s.route.orders&&!(s.counter&&s.counter.orders))?'<div class="note" style="font-size:10.5px">all of it delivered on the route</div>':''))+sinceCell(s)+'</td><td class="r">'+rateWords(s)+'</td><td class="r">'+s.orders+'</td><td class="r">'+money(s.sub)+'</td><td class="r">'+money(s.tax)+'</td><td class="r">'+(s.refunds?('−'+money(s.refunds)):'—')+'</td><td class="r">'+money(s.netSub)+'</td><td class="r">'+money(s.netTax)+'</td><td class="r">'+money(s.netTot)+'</td></tr>'; }).join('')+
    '<tr class="tot"><td>GRAND TOTAL — all stores</td><td></td><td class="r">'+d.combined.orders+'</td><td class="r">'+money(d.combined.sub)+'</td><td class="r">'+money(d.combined.tax)+'</td><td class="r">'+(d.combined.refunds?('−'+money(d.combined.refunds)):'—')+'</td><td class="r">'+money(d.combined.netSub)+'</td><td class="r">'+money(d.combined.netTax)+'</td><td class="r">'+money(d.combined.netTot)+'</td></tr></table>'+
    '<p class="note">Counted when an order is picked up / delivered in the range. Refunds returned in the range are netted per store (tax portion backed out at that store&rsquo;s rate) — file the NET columns.'+(to>=TAX_BY_TICKET_FROM?(TAX_BY_TICKET_FROM?' For sales since '+Number(TAX_BY_TICKET_FROM.slice(5,7))+'-'+Number(TAX_BY_TICKET_FROM.slice(8))+'-'+TAX_BY_TICKET_FROM.slice(2,4)+', tax':' Tax')+' is the tax charged on each ticket, added up to the cent.':'')+filedWords(d)+' Generated '+new Date().toLocaleString()+'.</p>'; }
/* @report — the alterations taken in during a date range */
function alterationsData(from,to){ var out=[],tot=0;
  DB.orders.filter(function(o){ return o.status!=='Void' && o.status!=='Split' && o.createdAt && isoLocal(new Date(o.createdAt))>=from && isoLocal(new Date(o.createdAt))<=to; }).forEach(function(o){
    var amt=0, notes=[];
    (o.lines||[]).forEach(function(l){ (l.upcharges||[]).forEach(function(u){ if(/alterat/i.test(u.name||'')){ amt+=Number(u.amt)||0; var pi=l.priceId?priceItem(l.priceId):null; notes.push((pi?pi.name:'piece')+((u.reason&&u.reason!==u.name)?' — '+u.reason:'')); } }); });
    (o.orderUpcharges||[]).forEach(function(u){ if(/alterat/i.test(u.name||'')){ amt+=Number(u.amt)||0; notes.push('Alterations'); } });
    if(!o.alterations && amt===0 && !notes.length) return;
    var c=cust(o.customerId)||{}; tot+=amt;
    out.push({order:o.number,cust:(custListLabel(c)),item:(notes.length?notes.join('; '):'✂ alterations — to price at detail'),date:isoLocal(new Date(o.createdAt)),status:o.status,amt:amt,flagged:!!o.alterations}); });
  out.sort(function(a,b){ return (a.date||'').localeCompare(b.date||''); });
  return {rows:out,total:Math.round(tot*100)/100,count:out.length}; }
/* @print @report @settings — the reports in the office (src/reports/02-screens.js) */
/* @report @print — the alterations report as a page to print or save for the date range shown */
function altReportPDF(){ var R=rRange(); var d=alterationsData(R.from,R.to);
  var body='<h1>'+SHOP.NAME+' — Alterations</h1><div class="sub">'+require('./usdates').usDay(R.from)+' → '+require('./usdates').usDay(R.to)+' &nbsp;·&nbsp; '+d.count+' item(s)</div>'+
    '<table><tr><th>Order</th><th>Customer</th><th>Item / note</th><th>Taken in</th><th>Status</th><th class="r">Amount</th></tr>'+
    d.rows.map(function(r){ return '<tr><td>'+esc(r.order)+'</td><td>'+esc(r.cust)+'</td><td>'+esc(r.item)+'</td><td>'+r.date+'</td><td>'+esc(r.status||'')+'</td><td class="r">'+money(r.amt)+'</td></tr>'; }).join('')+
    '<tr class="tot"><td colspan="5">Total alterations</td><td class="r">'+money(d.total)+'</td></tr></table>'+
    '<p class="note">Alteration charges on orders taken in during this range (sub-contractor work). Generated '+new Date().toLocaleString()+'.</p>';
  printHTMLDoc(SHOP.SHORT+' Alterations '+require('./usdates').usDay(R.from)+' to '+require('./usdates').usDay(R.to), body, false); }
/* @report @render */
function adminReports(){
  const R=rRange();
  let h='<h2>📈 Reports</h2>';
  h+='<div class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap"><div><label>From</label><input type="date" id="rf" value="'+esc(R.from)+'" onchange="setRange(this.value,document.getElementById(\'rt\').value)"></div><div><label>To</label><input type="date" id="rt" value="'+esc(R.to)+'" onchange="setRange(document.getElementById(\'rf\').value,this.value)"></div>'+
    '<button class="back" onclick="qr(\'today\')">Today</button><button class="back" onclick="qr(\'7\')">7 days</button><button class="back" onclick="qr(\'month\')">This month</button><button class=\"btn\" onclick=\"qr(\'lastmonth\')\">📅 Last month</button><button class="back" onclick="qr(\'next14\')">Next 14</button></div>';
  h+='<div class="row" style="justify-content:space-between;align-items:center;margin-top:14px"><h3 style="margin:0">💵 Sales by store · '+require('./usdates').usDay(R.from)+' → '+require('./usdates').usDay(R.to)+'</h3><button class="btn" onclick="salesTaxReportPDF()">🖨 Print / PDF</button></div>';
  const _tx=salesTaxReportData(R.from,R.to,rSplitOn());
  const sold=_tx.sold;
  h+='<table><tr><th>Store</th><th class="right">Rate</th><th class="right">Orders</th><th class="right">Net Sales</th><th class="right">Net TAX</th><th class="right">Net Total</th></tr>';
  _tx.stores.forEach(function(s){ h+='<tr><td>'+esc(s.name||'')+(s.ids&&s.ids.length>1?' <span class="muted" style="font-size:11px">+ delivery</span>':'')+((s.since&&(s.since.sub||s.since.tax))?'<div class="muted" style="font-size:11px">changes to months already filed: '+sinceWords(s.since)+'</div>':'')+'</td><td class="right">'+rateWords(s)+'</td><td class="right">'+s.orders+'</td><td class="right">'+money(s.netSub)+'</td><td class="right">'+money(s.netTax)+'</td><td class="right">'+money(s.netTot)+'</td></tr>'; });
  h+='<tr style="font-weight:800;border-top:2px solid #1f5fa8"><td>GRAND TOTAL</td><td></td><td class="right">'+_tx.combined.orders+'</td><td class="right">'+money(_tx.combined.netSub)+'</td><td class="right">'+money(_tx.combined.netTax)+'</td><td class="right">'+money(_tx.combined.netTot)+'</td></tr></table>';
  if(filedWords(_tx)) h+='<p class="muted" style="font-size:12px;margin:6px 0 0">'+filedWords(_tx).trim()+'</p>';
  if(STORES.routeStoreId) h+='<label style="cursor:pointer;display:block;margin-top:6px;font-size:13px"><input type="checkbox" style="width:auto" '+(rSplitOn()?'checked ':'')+'onchange="rSplitToggle(this.checked)"> Show '+STORES.name(STORES.routeStoreId)+' as its own line <span class="muted">(one permit per address, so it is folded into '+STORES.name(STORES.routeCounter)+' by default)</span></label>';
  h+='<h3 style="margin-top:18px">👔 Pieces to press — by station &amp; promise date</h3>';
  const inProd=DB.orders.filter(o=>['Received','Detailed','In Process','Assembled','Racked','Ready'].indexOf(o.status)>=0 && o.promise>=R.from && o.promise<=R.to);
  const byDate={}, tot={DT:0,DP:0,WT:0,WP:0};
  inProd.forEach(o=>{ o.lines.forEach(l=>{ const pi=l.priceId?priceItem(l.priceId):null; if(!pi) return; let st=pi.station?(pi.station==='none'?'':pi.station):stationFor(pi); if(!st) return; (byDate[o.promise]=byDate[o.promise]||{DT:0,DP:0,WT:0,WP:0})[st]++; tot[st]++; }); });
  const dts=Object.keys(byDate).sort();
  if(!dts.length) h+='<p class="muted">No pressing items promised in this range.</p>';
  else{ h+='<table><tr><th>Promise</th><th class="right">Dry Tops</th><th class="right">Dry Pants</th><th class="right">Wet Tops</th><th class="right">Wet Pants</th><th class="right">Total</th></tr>';
    dts.forEach(d=>{ const r=byDate[d]; h+='<tr><td>'+d+'</td><td class="right">'+r.DT+'</td><td class="right">'+r.DP+'</td><td class="right">'+r.WT+'</td><td class="right">'+r.WP+'</td><td class="right"><b>'+(r.DT+r.DP+r.WT+r.WP)+'</b></td></tr>'; });
    h+='<tr style="font-weight:800;border-top:2px solid #1f5fa8"><td>Total</td><td class="right">'+tot.DT+'</td><td class="right">'+tot.DP+'</td><td class="right">'+tot.WT+'</td><td class="right">'+tot.WP+'</td><td class="right">'+(tot.DT+tot.DP+tot.WT+tot.WP)+'</td></tr></table>'; }
  let rushT=0,rushN=0,manT=0,manN=0,stoT=0,decT=0,discT=0,discN=0,stnT=0,stnN=0; const cat={}, spend={};
  sold.forEach(o=>{ const t=saleTotals(o);
    (o.orderUpcharges||[]).forEach(u=>{ const amt=u.basis==='percent'?orderSubtotal(o)*u.amt/100:(u.amt||0); if(u.name==='Rush'){rushT+=amt;rushN++;} else if(/manual/i.test(u.name)){manT+=amt;manN++;} else if(/storage/i.test(u.name))stoT+=amt; else if(/decon/i.test(u.name))decT+=amt; else if(/discount/i.test(u.name)){discT+=amt;discN++;} });
    o.lines.forEach(l=>{ (l.upcharges||[]).forEach(u=>{ if(/manual/i.test(u.name||'')){manT+=(u.amt||0);manN++;} if(/stain (treatment|pretreat)/i.test(u.name||'')){stnT+=(u.amt||0);stnN++;} }); const pi=l.priceId?priceItem(l.priceId):null; let k='(other)'; if(pi){ k = pi.service==='Wet Press' ? 'Wet Press / '+(isPantItem(pi.name+' '+(pi.cat||''))?'Pants & Coveralls':'Shirts') : pi.service+' / '+(pi.cat||''); } (cat[k]=cat[k]||{pcs:0,sales:0}).pcs++; cat[k].sales+=lineTotal(l); });
    spend[o.customerId]=(spend[o.customerId]||0)+t.total; });
  const voids=DB.orders.filter(o=>o.status==='Void'&&o.voided&&isoLocal(new Date(o.voided.at))>=R.from&&isoLocal(new Date(o.voided.at))<=R.to);
  const voidT=Math.round(voids.reduce((s,o)=>s+(o.voided.value||0),0)*100)/100;
  const rnd=(DB.cashRounding||[]).filter(x=>{ const d=isoLocal(new Date(x.date||0)); return d>=R.from&&d<=R.to; }), rUp=rnd.filter(x=>x.amount>0), rDn=rnd.filter(x=>x.amount<0), rSum=l=>Math.round(l.reduce((s,x)=>s+x.amount,0)*100)/100;
  const rdo=[]; DB.orders.forEach(o=>{ if(o.status==='Void'||o.status==='Split') return; (o.lines||[]).forEach(l=>{ if(!l||!l.redo) return;     const d=isoLocal(new Date(l.redoAt||o.createdAt||0)); if(d>=R.from&&d<=R.to) rdo.push({o:o,l:l}); }); });
  const rdoName=x=>{ const pi=x.l.priceId?priceItem(x.l.priceId):null; return (pi?pi.name:'')||String(x.l.desc||'').trim()||'piece'; }, rdoBook=Math.round(rdo.reduce((s,x)=>{ const pi=x.l.priceId?priceItem(x.l.priceId):null; return s+(pi?Number(pi.price)||0:0); },0)*100)/100;
  h+='<h3 style="margin-top:18px">💲 Fees &amp; adjustments</h3><table><tr><th>Type</th><th class="right">Count</th><th class="right">Total</th></tr>'+
     '<tr><td>Rush fees</td><td class="right">'+rushN+'</td><td class="right">'+money(rushT)+'</td></tr>'+
     '<tr><td>Manual upcharges</td><td class="right">'+manN+'</td><td class="right">'+money(manT)+'</td></tr>'+
     '<tr><td>Storage fees</td><td class="right">—</td><td class="right">'+money(stoT)+'</td></tr>'+
     '<tr><td>Decontamination</td><td class="right">—</td><td class="right">'+money(decT)+'</td></tr>'+
     '<tr><td>Discounts</td><td class="right">'+discN+'</td><td class="right">'+money(discT)+'</td></tr>'+
     '<tr><td>🟡 Stain pretreat</td><td class="right">'+stnN+'</td><td class="right">'+money(stnT)+'</td></tr>'+
     '<tr><td>⛔ Voided orders</td><td class="right">'+voids.length+'</td><td class="right">'+money(voidT)+'</td></tr>'+
     (rnd.length?'<tr><td>🪙 Cash rounding up (Common Cents)</td><td class="right">'+rUp.length+'</td><td class="right">+'+money(rSum(rUp))+'</td></tr>'+
     '<tr><td>🪙 Cash rounding down (Common Cents)</td><td class="right">'+rDn.length+'</td><td class="right">-'+money(Math.abs(rSum(rDn)))+'</td></tr>'+
     '<tr style="font-weight:700"><td>🪙 Cash rounding, net</td><td class="right">'+rnd.length+'</td><td class="right">'+(rSum(rnd)<0?'-':'+')+money(Math.abs(rSum(rnd)))+'</td></tr>':'')+(rdo.length?'<tr><td>🔁 Redo — no charge</td><td class="right">'+rdo.length+'</td><td class="right">'+money(0)+'</td></tr>':'')+'</table>'+    
     (rnd.length?'<p class="help">Cash rounding: cash sales and cash account payments rounded to the nickel (the Common Cents Act). The orders and the tax stay exact; the cash taken differs from them by the net above.</p>':'')+
     (voids.length?'<p class="help">Voids: '+voids.slice(0,12).map(o=>esc(o.number)+' ('+money(o.voided.value)+(o.voided.reason?' — '+esc(o.voided.reason):'')+')').join(' · ')+'</p>':'')+
     (rdo.length?'<p class="help">🔁 Redos, no charge ('+money(rdoBook)+' at the book prices today): '+rdo.slice(0,12).map(x=>esc(x.o.number)+' ('+esc(rdoName(x))+(x.l.redoWhy?' — '+esc(x.l.redoWhy):'')+(x.l.redoBy?' · by '+esc(x.l.redoBy):'')+')').join(' · ')+(rdo.length>12?' · and '+(rdo.length-12)+' more':'')+'</p>':'');
  var altd=alterationsData(R.from,R.to);
  h+='<div class="row" style="justify-content:space-between;margin-top:18px"><h3 style="margin:0">✂ Alterations</h3>'+(altd.count?'<button class="btn" onclick="altReportPDF()">🖨 Print / PDF</button>':'')+'</div>';
  if(!altd.count) h+='<p class="muted">No alterations taken in this range.</p>';
  else{ h+='<p class="help">Alteration charges on orders taken in during this range ('+altd.count+' item'+(altd.count>1?'s':'')+') — use it to reconcile / pay the sub-contractor.</p><table><tr><th>Order</th><th>Customer</th><th>Item / note</th><th>Taken in</th><th>Status</th><th class="right">Amount</th></tr>';
    altd.rows.forEach(function(r){ h+='<tr><td>'+esc(r.order)+'</td><td>'+esc(r.cust)+'</td><td>'+esc(r.item)+'</td><td>'+r.date+'</td><td>'+statusPill(r.status)+'</td><td class="right">'+money(r.amt)+'</td></tr>'; });
    h+='<tr style="font-weight:800;border-top:2px solid #1f5fa8"><td colspan="5">Total alterations</td><td class="right">'+money(altd.total)+'</td></tr></table>'; }
  h+='<h3 style="margin-top:18px">🧾 Sales by category (pieces &amp; sales)</h3><table><tr><th>Service / Category</th><th class="right">Pieces</th><th class="right">Sales</th></tr>';
  const ckeys=Object.keys(cat).sort();
  if(!ckeys.length) h+='<tr><td class="muted" colspan=3>No sales in range.</td></tr>';
  else{ let curSvc=null,svcP=0,svcS=0,gP=0,gS=0;
    function svcRow(svc,p,s){ return '<tr style="font-weight:700;background:#eef3fa"><td>↳ '+esc(svc)+' total</td><td class="right">'+p+'</td><td class="right">'+money(s)+'</td></tr>'; }
    ckeys.forEach(k=>{ const svc=k.split(' / ')[0];
      if(curSvc!==null && svc!==curSvc){ h+=svcRow(curSvc,svcP,svcS); svcP=0;svcS=0; }
      curSvc=svc;
      h+='<tr><td style="padding-left:14px">'+esc(k)+'</td><td class="right">'+cat[k].pcs+'</td><td class="right">'+money(cat[k].sales)+'</td></tr>';
      svcP+=cat[k].pcs; svcS+=cat[k].sales; gP+=cat[k].pcs; gS+=cat[k].sales; });
    if(curSvc!==null) h+=svcRow(curSvc,svcP,svcS);
    h+='<tr style="font-weight:800;border-top:2px solid #1f5fa8"><td>All categories</td><td class="right">'+gP+'</td><td class="right">'+money(gS)+'</td></tr>';
  }
  h+='</table>';
  h+='<h3 style="margin-top:18px">👤 Top 50 customers (by spend, this range)</h3><table><tr><th>#</th><th>Customer</th><th class="right">Total</th></tr>';
  const _sk=Object.keys(spend).sort((a,b)=>spend[b]-spend[a]);
  if(!_sk.length) h+='<tr><td class="muted" colspan=3>None.</td></tr>';
  _sk.slice(0,50).forEach((cid,i)=>{ const c=cust(cid); h+='<tr><td>'+(i+1)+'</td><td>'+esc(c?c.last+', '+c.first:cid)+'</td><td class="right">'+money(spend[cid])+'</td></tr>'; });
  h+='</table>';
  h+='<h3 style="margin-top:18px">💳 Aged A/R (account customers)</h3><table><tr><th>Customer</th><th class="right">Balance</th></tr>';
  const ar=DB.customers.filter(c=>c.isAccount&&(c.balance||0)>0);
  if(!ar.length) h+='<tr><td class="muted" colspan=2>No open balances</td></tr>'; else ar.forEach(c=>h+='<tr><td>'+esc(c.first||'')+' '+esc(c.last||'')+'</td><td class="right">'+money(c.balance)+'</td></tr>');
  h+='</table><p class="help">Statements run automatically on the '+require('./usdates').nth(S().billingDay)+' — printed + emailed.</p>';
  h+='<div class="row" style="justify-content:space-between;margin-top:18px"><h3 style="margin:0">📦 Uncollected orders (Ready, not picked up)</h3><button class="btn" onclick="runReminders()">▶ Run reminders now</button></div>';
  h+='<p class="help">Texts at <b>'+(S().reminderDays||[]).join(' / ')+' days</b>; '+(S().storagePct===0?'no storage charge':'the <b>'+(S().storageDays||[]).join(' & ')+'-day</b> marks also add a <b>'+(S().storagePct||10)+'% storage charge</b>')+'. (Auto-runs daily once Twilio is live.)</p>';
  const unc=DB.orders.filter(o=>['Ready','Racked'].indexOf(o.status)>=0).map(o=>({o:o,days:daysSinceReady(o)})).sort((a,b)=>b.days-a.days);
  if(!unc.length) h+='<p class="muted">None — all caught up.</p>';
  else{ h+='<table><tr><th>Order</th><th>Customer</th><th class="right">Total</th><th class="right">Waiting</th><th>Reminders</th><th>Storage</th><th></th></tr>';
    unc.forEach(x=>{ const c=cust(x.o.customerId); const rs=(x.o.remindersSent||[]), st=(x.o.storageApplied||[]); h+='<tr><td>'+x.o.number+'</td><td>'+(c?esc(c.last+', '+c.first):'')+'</td><td class="right">'+money(computeTotals(x.o).total)+'</td><td class="right" style="'+(x.days>=60?'color:#c0392b;font-weight:700':x.days>=14?'color:#e08a00':'')+'">'+x.days+'d</td><td>'+(rs.length?rs.join(','):'—')+'</td><td>'+(st.length?st.map(m=>m+'d').join(','):'—')+'</td><td class="right"><button class="back" onclick="remindUncollected(\''+x.o.id+'\')">remind</button></td></tr>'; });
    h+='</table>'; }
  return h;
}
/* @print @input — repeat a character to pad a receipt column */
function rep(ch,w){ w=Math.max(0,Math.floor(w)); var s=''; for(var i=0;i<w;i++) s+=ch; return s; }
/* @print — centre text in a fixed-width receipt column, truncating rather than wrapping */
function centerLine(s,w){ s=String(s==null?'':s); if(s.length>=w) return s.slice(0,w); return rep(' ',Math.floor((w-s.length)/2))+s; }
var PRINT_DEFAULTS={
  receipt:{label:'🧾 Receipt / Ticket',header:SHOP.NAME.toUpperCase(),tagline:'',footer:'Thank you!',width:32,fontPx:13,copies:1,showLogo:true,showStore:true,showPromise:true,showPhone:true,showBarcode:true,showPrices:true},
  bag:{label:'👜 Bag / split ticket',header:SHOP.NAME.toUpperCase(),tagline:'',footer:'',width:32,fontPx:13,copies:1,showLogo:true,showStore:true,showPromise:true,showPhone:false,showBarcode:true,showPrices:true},
  quote:{label:'🧮 Quote',header:SHOP.NAME.toUpperCase()+' — QUOTE',tagline:'',footer:'Estimate only — thank you!',width:30,fontPx:13,showLogo:true},
  statement:{label:'📑 Statement',header:SHOP.NAME.toUpperCase()+' — STATEMENT',tagline:'',footer:'Please remit. Thank you!',width:30,fontPx:13,showLogo:true},
  manifest:{label:'🚚 Route manifest',header:'ROUTE MANIFEST',tagline:'',footer:'',width:42,fontPx:13,showLogo:true},
  priceList:{label:'📋 Price list',header:SHOP.NAME.toUpperCase()+' — PRICE LIST',tagline:'',footer:'Prices subject to change. Sales tax added at checkout.',width:40,fontPx:13,showLogo:true}
};
/* @print @settings — the print settings for ONE document type, defaults merged under whatever the shop has changed—so a per-document tweak never has to be repeated at a call site */
function PC(doc){ var d=PRINT_DEFAULTS[doc]||{}; var cfg=(S().print&&S().print[doc])||{}; return Object.assign({},d,cfg); }
/* @payroll @render — a punch as a date and time a person can check against their own memory */
function fmtClockDT(ts){ try{ return new Date(ts).toLocaleString([],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}); }catch(e){ return ''; } }
/* @money @drawer @report — the drawer's closing slip, deposits and history (src/reports/03-drawer.js) */
/* @money @drawer — the float every drawer starts the day with */
function drawerFloatTarget(){ var v=Number((S()||{}).drawerFloat)||0; return v>0?Math.round(v*100)/100:SHOP.DRAWER_FLOAT; }
/* @money @drawer — the drawer’s store, named the short way a person says it out loud */
function drawerStoreName(){ var st=storeById(homeStore())||{}; return (String(st.name||'').split('–').pop().trim())||('store '+homeStore()); }
/* @money @drawer @print — the drawer check-out slip */
function drawerCloseSlip(dr,cs,chks,chkTot,cardTot,tot,exp,os,since){ var W=(PC('receipt').width)||32; var L=rep('-',W); var o=[]; var P=function(s){ o.push(s); };
  P(centerLine('* DRAWER CHECK-OUT *',W)); P(centerLine(drawerStoreName(),W)); P(L);
  P('Opened : '+fmtClockDT(since)); P('Closed : '+fmtClockDT(Date.now())); P('By     : '+(empName()||'—')); P(L);
  P('Opening float : '+money(dr.open.total)); if(dr.open.counted!=null&&Math.abs(dr.open.counted-dr.open.total)>=0.005) P('Morning count : '+money(dr.open.counted)); P('Cash sales    : '+money(cs)); if(dr.rounding) P('  incl. cash rounding '+(dr.rounding<0?'-':'+')+money(Math.abs(dr.rounding)));     P('Expected cash : '+money(exp)); P('Counted cash  : '+money(tot));
  if(dr.close&&dr.close.matched===true) P('Counted to the expected amount');
  P(Math.abs(os)<0.005?'** BALANCED **':('** '+(os>=0?'OVER ':'SHORT ')+money(Math.abs(os))+' **'));
  P(L); P(centerLine('- MONEY TAKEN THIS DRAWER -',W));
  P('Cash   : '+money(cs));
  P('Checks : '+money(chkTot)+'  ('+chks.length+')');
  P('Cards  : '+money(cardTot)+'  (not in drawer)');
  P('Total  : '+money(Math.round((cs+chkTot+cardTot)*100)/100));
  P(L); P(centerLine('- CHECKS IN THIS DEPOSIT -',W));
  if(!chks.length) P('(none)');
  chks.forEach(function(c,i){
    P((i+1)+'. '+(c.who||'(no name)')+(c.n>1?' ('+c.n+' tickets)':''));
    P('   '+(c.ref?'#'+c.ref:'#____')+'   '+money(c.amount));
    P('   Initials: ________'); });
  P(L); P(centerLine('- TAKE OUT FOR DEPOSIT -',W));
  var _pull=(dr.close&&dr.close.pullCash!=null)?dr.close.pullCash:cs, _left=(dr.close&&dr.close.leaveFloat!=null)?dr.close.leaveFloat:dr.open.total;
  P('Cash to pull : '+money(_pull)); P('Leave float  : '+money(_left));
  var _tg=(dr.close&&dr.close.target!=null)?dr.close.target:null;
  if(_tg!=null){ if(_left<_tg-0.004) P('Counted below the float: nothing to pull'); else { P('Whole dollars out; coins stay'); P('Starts next at: '+money(_left)); } }
  else if(Math.abs(_pull-cs)>=0.005) P(_left<drawerFloatTarget()-0.004 ? 'Counted below the float: nothing to pull' : ('Pull differs from cash sales by '+money(Math.abs(_pull-cs))+' so the drawer goes back to '+money(drawerFloatTarget())));
  P('Put the cash + all checks in an'); P('envelope and turn it in.');
  P('Write your initials, the date,'); P('and the store, on the envelope.'); P('');
  return o.join('\n'); }
var ROUTE_DRAWER_STORE = STORES.routeCounter;
/* @money @drawer — which store's drawer a payment physically lands in */
function drawerStoreFor(p){
  if(!p) return null;
  if(p.route) return ROUTE_DRAWER_STORE;
  return (p.takenStore!=null ? p.takenStore : p.storeId);
}
/* @money @drawer — cash taken since a moment */
function cashSalesSince(store, since){ var t=0, _v=payVoidedIds(); (DB.payments||[]).forEach(function(p){ var ps=drawerStoreFor(p); if(ps!==store||(p.date||0)<(since||0)) return; if(_v[p.id]) return;         if(/cash/i.test(p.method||'') && (p.amount||0)>0) t+=p.amount; else if(/^Refund-Cash/i.test(p.method||'') && (p.amount||0)<0) t+=p.amount; }); return Math.round(t*100)/100; }
/* @money @drawer — the checks taken at this store since the drawer opened, mailed ones left out */
function checksSince(store, since){ var out=[]; (DB.payments||[]).forEach(function(p){ var ps=drawerStoreFor(p); if(ps===store && /check/i.test(p.method||'') && (p.date||0)>=(since||0) && (p.amount||0)>0 && !p.mailed){     var c=cust(p.customerId||((order(p.orderId)||{}).customerId));     out.push({ amount:p.amount, ref:String(p.ref||p.checkNo||p.txn||''), who:(c?(custListLabel(c)).trim():''), date:p.date, cid:(c&&c.id)||'' }); } }); out.sort(function(a,b){ return (a.date||0)-(b.date||0); });
  var one=[], byNo={};
  out.forEach(function(r){ var who=r.cid||r.who, k=r.ref?who+'|#'+r.ref:'', last=one[one.length-1], g=k?byNo[k]:((last&&!last.ref&&(last.cid||last.who)===who&&Math.abs((r.date||0)-(last.date||0))<=2000)?last:null);
    if(g){ g.amount=Math.round((g.amount+r.amount)*100)/100; g.n++; return; }
    g={ amount:r.amount, ref:r.ref, who:r.who, date:r.date, cid:r.cid, n:1 }; one.push(g); if(k) byNo[k]=g; });
  return one; }
/* @money @drawer — card takings for this store since the drawer opened, NET of voids/refunds */
function cardSalesSince(store, since){ var t=0; (DB.payments||[]).forEach(function(p){ var ps=drawerStoreFor(p); if(ps!==store||(p.date||0)<(since||0)) return; if(/card/i.test(p.method||'')) t+=(p.amount||0); }); return Math.round(t*100)/100; }
/* @money @refund — the payments that were VOIDED */
function payVoidedIds(){ var P=DB.payments||[]; var k=P.length+'|'+((P[P.length-1]||{}).id||'');
  if(window.__pvDB===DB && window.__pvKey===k && window.__pvSet) return window.__pvSet;
  var s={}; P.forEach(function(p){ if(p && p.reversalOf && (Number(p.amount)||0)<0 && /void/i.test(p.method||'')) s[p.reversalOf]=1; });
  window.__pvDB=DB; window.__pvKey=k; window.__pvSet=s; return s; }
  return { adminReports: adminReports, salesTaxReportData: salesTaxReportData, salesTaxReportBody: salesTaxReportBody, salesTaxFiling: salesTaxFiling, salesTaxBase: salesTaxBase, salesTaxReportGroups: salesTaxReportGroups, alterationsData: alterationsData, altReportPDF: altReportPDF, rRange: rRange, cashSalesSince: cashSalesSince, checksSince: checksSince, cardSalesSince: cardSalesSince, drawerCloseSlip: drawerCloseSlip, drawerStoreFor: drawerStoreFor, computeTotals: computeTotals, isoLocal: isoLocal, money: money };
}
const SHOP = require('./shop');
const STORES = require('./stores');
const routeM = require('./route');
const adminM = require('./admin');
const moneyM = require('../aggregates/money');
const V1_METHOD ={ cash: 'Cash', card: 'Card', check: 'Check' };
/* @money @port */
function dollars(c) { return Math.round(Number(c) || 0) / 100; }
/* @order @report @port */
function v1OrderR(o, money) {
  const x = routeM.v1Order(o, money);
  x.pickedAt = o.pickedAt || null; x.readyAt = o.readyAt || null; x.parentId = o.parentId || null;
  if (o.voided) x.voided = (o.voidNoted && o.voidedAt == null) ? true : { at: o.voidedAt || null, value: o.voidValue == null ? undefined : dollars(o.voidValue), reason: o.voidReason || '' };
  x.remindersSent = (o.remindersSent || []).slice(); x.storageApplied = (o.storageApplied || []).slice();
  return x;
}
/* @money @report */
function v1Payments(till, money, orderById) {
  const att = Object.create(null), pays = (money && money.payments) || [];
  if (pays.some(function (p) { return p && p.attached && p.store == null; })) { const tr = moneyM.ledgerTillRows(pays, (till && till.rows) || []); pays.forEach(function (p) { const r = (p && p.attached && p.store == null && !p.voided && p.rows) ? tr[p.id] : null; if (r && !r.orderId && r.cents === p.cents) att[r.rowId] = p; }); }
  const out = [];
  ((till && till.rows) || []).forEach(function (r) {
    const x = { id: r.rowId, amount: dollars(r.cents), method: r.method, date: r.at, storeId: r.store == null ? null : r.store, takenStore: r.takenStore == null ? null : r.takenStore, orderId: r.orderId || null, customerId: r.custId || '' };
    ['route', 'prepay', 'collected', 'arCollect', 'mailed'].forEach(function (k) { if (r[k]) x[k] = true; }); if (r.ref) x.ref = r.ref;
    const ap = att[r.rowId]; if (!ap) { out.push(x); return; }
    const ws = moneyM.payRows(ap); ws.forEach(function (w, i) { out.push(Object.assign({}, x, { id: ws.length > 1 ? r.rowId + '.r' + (i + 1) : r.rowId, amount: dollars(w.cents), orderId: w.orderId || null })); });
  });
  const mine = ((money && money.payments) || []).filter(function (p) { return p.store != null; }), byId = Object.create(null);
  mine.forEach(function (p) {
    byId[p.id] = p;
    moneyM.payRows(p).forEach(function (w) {
      const o = w.orderId ? orderById[w.orderId] : null, st = (o && !p.attached) ? o.storeId : Number(p.store);
      const x = { id: w.id, amount: dollars(w.cents), method: p.auto === 'monthly' ? 'Card (monthly auto)' : (V1_METHOD[p.method] || p.method), date: p.at, storeId: st, takenStore: Number(p.store), orderId: w.orderId || null, customerId: p.custId };   /* @card */
      if (p.prepay) x.prepay = true; if (p.route) x.route = true; if (p.checkNo) x.ref = String(p.checkNo); if (p.note === moneyM.CASH_ROUND) x.rounding = true;
      out.push(x);
    });
  });
  ((money && money.returns) || []).forEach(function (r) {
    const p = byId[r.paymentId]; if (!p) return; const m = V1_METHOD[p.method] || p.method;
    const rows = (r.void && p.rows) ? moneyM.payRows(p) : [{ id: p.id, orderId: r.orderId || p.orderId || null, cents: r.cents }];
    rows.forEach(function (w) {
      const o = w.orderId ? orderById[w.orderId] : null;
      const x = { id: w.id + ':' + r.at, amount: -dollars(w.cents), method: r.void ? m + ' void' : 'Refund-' + m, date: r.at, storeId: (o && !p.attached) ? o.storeId : Number(p.store)  , takenStore: Number(r.store != null ? r.store : p.store), orderId: w.orderId || null, customerId: p.custId };
      if (p.route) x.route = true; if (r.reversal && !r.void) x.reversal = true;     out.push(x);
    });
  });
  return out;
}
/* @store @settings @port */
function v1Settings(book) {
  const b = book || {};
  const s = { stores: Object.keys(b.stores || {}).map(function (k) { const x = b.stores[k], y = { id: Number(x.storeId), name: x.name, tax: x.taxRate }; if (x.zip != null) y.zip = x.zip; if (x.parentStore != null) y.parentStore = Number(x.parentStore); return y; }) };
  ['billingDay', 'reminderDays', 'storageDays', 'storagePct', 'taxFiled', 'taxFiledAs'].forEach(function (k) { if (b[k] != null) s[k] = JSON.parse(JSON.stringify(b[k])); });
  ['reminderDays', 'storageDays'].forEach(function (k) { if (Array.isArray(s[k]) && !s[k].length) s[k] = require('./uncollected').STANDARD[k].slice(); });
  return s;
}
/* @report @port */
function kitFor(book, orders, customers, money, till, params, ctx) {
  const settings = v1Settings(book);
  const cs = (customers || []).map(function (c) { return routeM.v1Cust(c, money); }), cById = Object.create(null); cs.forEach(function (c) { cById[c.id] = c; });
  const os = (orders || []).map(function (o) { return v1OrderR(o, money); }), oById = Object.create(null); os.forEach(function (o) { oById[o.id] = o; });
  const prices = ((book && book.items) || []).map(adminM.v1Item), st = { params: Object.assign({ tab: 'reports' }, params || {}) };
  const byId = function (a, b) { const x = String(a && a.id), y = String(b && b.id); return x < y ? -1 : (x > y ? 1 : 0); };
  const k = kit({ S: function () { return settings; }, DB: { orders: os.slice().sort(byId), customers: cs.slice().sort(byId), payments: v1Payments(till, money, oById).sort(byId), prices: prices.sort(byId), cashRounding: moneyM.cashRoundings(money).map(function (x) { return { id: x.id, amount: dollars(x.cents), date: x.at, orderId: x.orderId, customerId: x.custId, store: x.store }; }) }, cust: function (id) { return cById[id] || null; }, order: function (id) { return oById[id] || null; }, state: st,
    homeStore: function () { return (ctx && ctx.store != null) ? Number(ctx.store) : 1; }, empName: function () { return (ctx && ctx.who) || ''; }, printHTMLDoc: ctx && ctx.printHTMLDoc });
  k.setRange = function (p) { st.params = Object.assign({ tab: 'reports' }, p || {}); };
  return k;
}
/* @drawer @money @print */
function depositSlip(k, d) {
  const since = d.openedAt || 0, st = Number(d.store), chks = k.checksSince(st, since);
  const chkTot = Math.round(chks.reduce(function (s, c) { return s + c.amount; }, 0) * 100) / 100, cardTot = k.cardSalesSince(st, since);
  const dr = { open: { total: d.float / 100, counted: d.morningCount / 100 }, close: { pullCash: d.pull / 100, leaveFloat: d.leaves / 100, matched: d.matched === true } };
  if (d.target != null) dr.close.target = d.target / 100; if (d.rounding) dr.rounding = d.rounding / 100;    
  return k.drawerCloseSlip(dr, (d.cashIn - d.cashOut) / 100, chks, chkTot, cardTot, d.counted / 100, d.expected / 100, d.overShort / 100, since);
}
/* @drawer @report — every drawer, newest first, in cents */
function drawerHistory(till, money) {
  const out = ((till && till.drawers) || []).map(function (d) { const c = d.close || null; return { key: d.key, store: d.store, v1: true, open: d.status === 'open', openedAt: d.open.at, by: d.open.by || '', float: d.open.total, closedAt: c ? c.at : null, closedBy: c ? c.by : '', counted: c ? c.total : null, expected: c ? c.expected : null, overShort: c ? c.overShort : null, cash: c ? c.cashSales : null, checks: c ? c.checkTotal : null, cards: c ? c.cardTotal : null }; });
  ((money && money.drawers) || []).forEach(function (d) { out.push({ key: d.id, store: Number(d.store), v1: false, open: d.open, openedAt: d.openedAt || null, by: '', float: d.float, closedAt: d.closedAt || null, closedBy: '', closedById: d.closedBy || null, counted: d.counted, expected: d.expected, overShort: d.overShort, cash: d.open ? null : d.cashIn - d.cashOut, checks: null, cards: null }); });
  return out.sort(function (a, b) { return (b.openedAt || 0) - (a.openedAt || 0); });
}
/* @drawer @report @money — the over/short's running tab */
function drawerMonths(hist, opts) {
  opts = opts || {}; const tz = opts.tz || SHOP.TIMEZONE, alert = opts.alertCents == null ? 100 : opts.alertCents;
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  const ymd = function (ms) { const p = fmt.formatToParts(new Date(ms)), g = function (t) { return (p.filter(function (x) { return x.type === t; })[0] || {}).value; }; return g('year') + '-' + g('month') + '-' + g('day'); };
  const by = {}, nowMonth = ymd(opts.now || Date.now()).slice(0, 7);
  (hist || []).filter(function (d) { return !d.open && d.closedAt && Number.isFinite(d.overShort); }).sort(function (a, b) { return a.closedAt - b.closedAt; }).forEach(function (d) {
    const day = ymd(d.closedAt), month = day.slice(0, 7), key = month + '|' + d.store;
    const m = by[key] || (by[key] = { month: month, store: d.store, current: month === nowMonth, closes: 0, over: 0, short: 0, net: 0, off: 0, days: [] });
    m.closes++; if (d.overShort > 0) m.over += d.overShort; else m.short += d.overShort; m.net += d.overShort; if (Math.abs(d.overShort) >= alert) m.off++;
    m.days.push({ day: day, closedAt: d.closedAt, by: d.closedBy || '', byId: d.closedById || null, overShort: d.overShort, running: m.net, v1: !!d.v1 });
  });
  return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return a.month !== b.month ? (a.month < b.month ? 1 : -1) : Number(a.store) - Number(b.store); });
}
/* @report @owner @money — the owner's month */
function monthTake(inp) {
  inp = inp || {}; const r2 = function (x) { return Math.round(x * 100) / 100; }, pct = inp.empTaxPct == null ? 0.09 : inp.empTaxPct;
  const pay = inp.payroll || [], own = pay.filter(function (p) { return p.owner; }), staff = pay.filter(function (p) { return !p.owner; });
  const sum = function (a) { return a.reduce(function (s, p) { return s + (Number(p.gross) || 0); }, 0); };
  const costs = (inp.qbLines || []).filter(function (l) { return /expense|cost of goods/i.test(l.group || '') && !/sales tax/i.test(l.account || ''); });
  const ownerWages = r2(sum(own)), staffWages = r2(sum(staff)), empTax = r2((ownerWages + staffWages) * pct), fixed = r2(costs.reduce(function (s, l) { return s + (Number(l.amount) || 0); }, 0));
  const sales = r2(Number(inp.sales) || 0), left = r2(sales - staffWages - ownerWages - empTax - fixed);
  return { sales: sales, staffWages: staffWages, ownerWages: ownerWages, empTax: empTax, empTaxPct: pct, fixed: fixed, costs: costs.slice().sort(function (a, b) { return b.amount - a.amount; }),
    left: left, take: r2(ownerWages + left), margin: sales ? r2(left / sales * 100) : null, staff: staff.slice().sort(function (a, b) { return b.gross - a.gross; }) };
}
module.exports = { kit: kit, kitFor: kitFor, v1OrderR: v1OrderR, v1Payments: v1Payments, v1Settings: v1Settings, drawerHistory: drawerHistory, drawerMonths: drawerMonths, monthTake: monthTake, depositSlip: depositSlip };
