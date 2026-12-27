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
