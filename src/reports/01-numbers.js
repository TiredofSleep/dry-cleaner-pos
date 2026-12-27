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
