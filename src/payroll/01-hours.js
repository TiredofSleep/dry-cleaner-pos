/* @payroll @timeclock @money — hours, overtime, holidays and vacation (src/payroll/01-hours.js) */
'use strict';
function kit(env) {
  var DB = env.DB, state = env.state, can = env.can || function () { return false; }, S = env.S || function () { return {}; }, modal = env.modal || function () {}, toast = env.toast || function () {}, val = env.val || function () { return ''; }, window = env.window || { open: function () {} }, document = env.document || { createElement: function () { return { click: function () {} }; } }, logEvent = env.logEvent || function () {}, hlcNow = function () { return 0; }, saveDB = env.saveDB || function () {}, denyMsg = env.denyMsg || function () {}, empName = env.empName || function () { return ''; }, go = env.go || function () {};
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
var LONG_OPEN_MS=24*3600000;
var TC_EPOCH=Date.parse('2026-09-01T00:00:00-05:00');
/* @payroll @timeclock — is this punch ARCHIVED pre-launch history */
function tcPreLaunch(e){ return !!e && (+e.in||0) < TC_EPOCH; }
/* @payroll @timeclock — when a shift ended, or now if it is still running */
function clockEnd(e){ return e.out || ((DB.employees||[]).some(function(x){ return x.id===e.empId&&x.active===false; })?e.in:Date.now()); }
/* @payroll @employee */
function isGone(empId){ var e=(DB.employees||[]).find(function(x){ return x.id===empId; }); return !!e&&e.active===false; }
/* @payroll @timeclock */
function neverOut(p){ return (DB.timeclock||[]).filter(function(x){ return !x.out&&!x.voided&&x.in>=p.start&&x.in<=p.end&&isGone(x.empId); }); }
/* @payroll @timeclock @render */
function neverOutWords(p){ return neverOut(p).map(function(x){ var e=DB.employees.find(function(y){ return y.id===x.empId; })||{}; return String(e.name||'')+' clocked in '+new Date(x.in).toLocaleString([],{month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'})+' and was never clocked out. Those hours are not counted.'; }).join(' '); }
/* @payroll @timeclock — a shift still clocked in after 24 hours, which the owner is told about */
function isStaleOpen(e){ return !e.out && !e.voided && !tcPreLaunch(e) && (Date.now()-(e.in||0))>LONG_OPEN_MS; }    
/* @payroll @timeclock — this person’s open shift, if any */
function openClock(empId){ return (DB.timeclock||[]).find(e=>e.empId===empId&&!e.out&&!e.voided); }
/* @payroll — which twice-monthly period a moment falls in */
function payPeriodOf(ref){ const d=ref?new Date(ref):new Date(); const y=d.getFullYear(),m=d.getMonth(),day=d.getDate(); if(day<=15) return {start:new Date(y,m,1,0,0,0,0).getTime(),end:new Date(y,m,15,23,59,59,999).getTime(),label:(m+1)+'-1 – '+(m+1)+'-15-'+String(y).slice(2)}; const last=new Date(y,m+1,0).getDate(); return {start:new Date(y,m,16,0,0,0,0).getTime(),end:new Date(y,m,last,23,59,59,999).getTime(),label:(m+1)+'-16 – '+(m+1)+'-'+last+'-'+String(y).slice(2)}; }
/* @payroll — the moment that picks the pay period on screen */
function ppRef(){ return state.params.ppRef?Number(state.params.ppRef):Date.now(); }
/* @payroll @timeclock — the Sunday that starts this moment's week, for the 40-hour overtime line */
function weekStart(ts){ var d=new Date(ts); d.setHours(0,0,0,0); d.setDate(d.getDate()-d.getDay()); return d.getTime(); }
/* @payroll @timeclock — one person's regular and overtime hours in a pay period, over 40 a week is overtime */
function periodRegOT(empId,p){ var wk={}; (DB.timeclock||[]).forEach(function(e){ if(e.empId!==empId||e.voided) return;   var o=clockEnd(e); var a=Math.max(e.in,p.start), b=Math.min(o,p.end); if(b>a){ var k=weekStart(e.in); wk[k]=(wk[k]||0)+(b-a)/3600000; } });
  var reg=0,ot=0; Object.keys(wk).forEach(function(k){ var hh=wk[k]; if(hh>40){ reg+=40; ot+=hh-40; } else reg+=hh; }); return {reg:Math.round(reg*100)/100, ot:Math.round(ot*100)/100}; }
/* @payroll — the pay period being looked at */
function payrollRange(p){ function f(ts){ var d=new Date(ts); return (d.getMonth()+1)+'-'+d.getDate()+'-'+String(d.getFullYear()).slice(-2); } return f(p.start)+' – '+f(p.end); }
/* @payroll @timeclock — the key a person's vacation hours for one pay period are kept under */
function vacKey(empId,p){ return empId+'|'+p.start; }
/* @payroll @timeclock — the ONE list of the 5 paid company holidays */
function holidaysForYear(y){
  function nth(month,weekday,n){ var d=new Date(y,month,1); d.setDate(1+((weekday-d.getDay()+7)%7)+(n-1)*7); return d; }
  return [ {name:"New Year's Day",d:new Date(y,0,1)}, {name:"July 4th",d:new Date(y,6,4)}, {name:"Labor Day",d:nth(8,1,1)}, {name:"Thanksgiving",d:nth(10,4,4)}, {name:"Christmas",d:new Date(y,11,25)} ];
}
/* @payroll @report — which holidays fall in a period, for pay and for closures */
function holidaysInRange(start,end){ if((env.payRules||[]).length) return ruledHolidays(env.payRules,holidaysForYear,start,end);   var out=[]; for(var y=new Date(start).getFullYear(); y<=new Date(end).getFullYear(); y++){ holidaysForYear(y).forEach(function(h){ var t=h.d.getTime(); if(t>=start && t<=end) out.push({name:h.name,ts:t}); }); } return out; }
/* @payroll @timeclock — a person's average hours per day worked over the two weeks before a date, for holiday pay */
function avgDailyHours(empId,beforeTs){ var win=beforeTs-14*86400000, byDay={}; (DB.timeclock||[]).forEach(function(e){ if(e.empId!==empId||e.voided) return;   var o=clockEnd(e); var a=Math.max(e.in,win), b=Math.min(o,beforeTs); if(b>a){ var k=new Date(e.in); k.setHours(0,0,0,0); byDay[k.getTime()]=(byDay[k.getTime()]||0)+(b-a)/3600000; } });
  var days=Object.keys(byDay).length; if(!days) return 0; var tot=0; Object.keys(byDay).forEach(function(k){ tot+=byDay[k]; }); return Math.round(tot/days*100)/100; }
/* @payroll @timeclock — holiday hours owed in a period */
function holidayHoursAuto(empId,p){ var e=DB.employees.find(x=>x.id===empId); if(SHOP.HOLIDAY_PAY_OVER===false||!e||(Number(e.rate)||0)<=SHOP.HOLIDAY_PAY_OVER) return 0;
  var sum=0; holidaysInRange(p.start,p.end).forEach(function(h){ sum+=Math.min(8, avgDailyHours(empId,h.ts)); }); return Math.round(sum*100)/100; }
/* @payroll @timeclock */
function holTyped(e,P){ var h=e&&e.holUsed&&e.holUsed[String(P.start)]; return h==null?null:(Number(h)||0); }
/* @payroll @timeclock */
function shiftParts(e,p){ var out=[]; (DB.timeclock||[]).forEach(function(x){ if(x.empId!==e.id||x.voided) return; var a=Math.max(x.in,p.start), b=Math.min(clockEnd(x),p.end); if(b>a) out.push({in:x.in,hrs:(b-a)/3600000,rate:rateOn(e,x.in)}); }); return out; }
/* @payroll @timeclock */
function holidayParts(e,p){ var out=[], t=p.start, n=0;
  while(t<=p.end&&n++<400){ var P=payPeriodOf(t), days=holidaysInRange(P.start,P.end), typed=holTyped(e,P);
    if(typed!=null){ var at=days.length?days[days.length-1].ts:new Date(P.end).setHours(0,0,0,0); if(typed>0&&at>=p.start&&at<=p.end) out.push({hours:typed,rate:rateOn(e,at),ts:at}); }
    else days.forEach(function(h){ if(h.ts<p.start||h.ts>p.end) return; var rule=payRuleAt(env.payRules,h.ts), r=rateOn(e,h.ts); if(rule.over===false||r<=rule.over) return;
      if(e.active===false&&!(DB.timeclock||[]).some(function(x){ return x.empId===e.id&&!x.voided&&clockEnd(x)>=h.ts; })) return;
      var hrs=Math.min(rule.cap,avgDailyHours(e.id,h.ts)); if(hrs>0) out.push({hours:hrs,rate:r,ts:h.ts}); });
    t=P.end+1; }
  return out; }
/* @payroll */
function payPlain(e){ return !e.rates && !(e.holUsed&&Object.keys(e.holUsed).length) && !(env.payRules||[]).length && e.active!==false; }
/* @payroll @timeclock @money */
function payDays(e,p){
  var P=payPeriodOf(p.start), hol=holidayParts(e,p), parts=shiftParts(e,p), vac=vacUsedHrs(e.id,p), vr=rateOn(e,P.end), pr=rateOn(e,p.start), used={}, order=[];
  var payout=e.active===false&&!shiftParts(e,P).length?0:vacPayout(e.id,p);
  var use=function(r){ if(!used[r]){ used[r]=true; order.push(r); } };
  parts.sort(function(a,b){ return a.in-b.in; }).forEach(function(x){ use(x.rate); }); hol.forEach(function(h){ use(h.rate); }); if(vac) use(vr); if(payout) use(pr);
  var out={holiday:Math.round(hol.reduce(function(s,h){ return s+h.hours; },0)*100)/100, payout:payout, typed:holTyped(e,P)!=null, rate:order.length===1?order[0]:rateOn(e,p.end)};
  if(order.length<2) return out;
  var ro=periodRegOT(e.id,p), byRate={}, wk={}; parts.forEach(function(x){ byRate[x.rate]=(byRate[x.rate]||0)+x.hrs; var w=wk[weekStart(x.in)]||(wk[weekStart(x.in)]={hrs:0,pay:0}); w.hrs+=x.hrs; w.pay+=x.hrs*x.rate; });
  var rk=order.map(String).filter(function(r){ return byRate[r]; }), weeks=Object.keys(wk).sort(), over={}, avg={}; weeks.forEach(function(k){ over[k]=Math.max(0,wk[k].hrs-40); avg[k]=wk[k].pay/wk[k].hrs; });
  var hrs=cutWhole(Math.round((ro.reg+ro.ot)*100),rk,byRate,rk[0]), oth=cutWhole(Math.round(ro.ot*100),weeks,over,weeks[0]), side=hol.reduce(function(s,h){ return s+h.hours*h.rate; },0)+vac*vr, paid=payout*pr*1.5, sum=side+paid;
  rk.forEach(function(r){ sum+=hrs[r]/100*Number(r); }); weeks.forEach(function(k){ if(oth[k]) sum+=oth[k]/100*avg[k]/2; });
  out.gross=Math.round(sum*100+1e-6)/100;
  out.used=order; out.rates=rk.map(function(r){ return {rate:Number(r),hours:hrs[r]/100}; }); out.hol=hol; if(vac) out.vacAt={hours:vac,rate:vr}; if(payout) out.payoutAt={hours:payout,rate:pr}; out.over=weeks.filter(function(k){ return oth[k]; }).map(function(k){ return {week:Number(k),hours:oth[k]/100,avg:avg[k]}; });
  out.mix={avg:avg, side:side, paid:paid}; return out; }
/* @payroll @render */
function rowRate(r){ return r.used?r.used.map(money).join(' / '):money(r.rate); }
/* @payroll @render */
function rowStory(name,r){ if(!r.mix) return ''; var avg=function(x){ var c=Math.round(x*1e4)/1e4; return '$'+(Math.abs(c*100-Math.round(c*100))<1e-9?c.toFixed(2):c.toFixed(4)); };
  var at=function(h,x){ return h.toFixed(2)+' h '+x; }, L=r.rates.map(function(x){ return at(x.hours,'at '+money(x.rate)); });
  r.over.forEach(function(o){ L.push('overtime '+at(o.hours,'at half of '+avg(o.avg)+' more (that week\'s average rate)')); }); r.hol.forEach(function(h){ L.push('holiday '+at(h.hours,'at '+money(h.rate))); });
  if(r.vacAt) L.push('vacation '+at(r.vacAt.hours,'at '+money(r.vacAt.rate))); if(r.payoutAt) L.push('unused vacation '+at(r.payoutAt.hours,'at one and a half times '+money(r.payoutAt.rate)));
  return name+': '+L.join(' + ')+' = '+money(r.gross)+'. '; }
/* @payroll @timeclock */
function holidayAuto(empId,p){ var e=DB.employees.find(function(x){ return x.id===empId; }); if(!e) return 0; var t=Object.assign({},e); delete t.holUsed; return payPlain(t)?holidayHoursAuto(empId,p):Math.round(holidayParts(t,p).reduce(function(s,h){ return s+h.hours; },0)*100)/100; }
/* @payroll */
function onPay(e,p){ return e.active!==false||payrollRow(e.id,p).total>0; }
/* @payroll @render — who holiday pay is for, in the pay run's words */
function overWords(){ return SHOP.HOLIDAY_PAY_OVER>0?'; only employees over $'+SHOP.HOLIDAY_PAY_OVER+'/hr':''; }
/* @payroll @timeclock — vacation hours used in this pay period, as entered by hand */
function vacUsedHrs(empId,p){ var e=(DB.employees||[]).find(function(x){ return x.id===empId; });
  if(e&&e.vacUsed&&e.vacUsed[String(p.start)]!=null) return Number(e.vacUsed[String(p.start)])||0;
  return Number((DB.payVac||{})[vacKey(empId,p)])||0; }
/* @payroll @timeclock — vacation hours used so far this year, before a date */
function vacUsedYTD(empId,asOf){ var y=new Date(asOf).getFullYear(),sum=0,seen={};
  var e=(DB.employees||[]).find(function(x){ return x.id===empId; });
  Object.keys((e&&e.vacUsed)||{}).forEach(function(k){ var ps=Number(k); if(isNaN(ps)) return; seen[k]=1; var d=new Date(ps); if(d.getFullYear()===y && ps<asOf) sum+=Number(e.vacUsed[k])||0; });
  Object.keys(DB.payVac||{}).forEach(function(k){ var pr=k.split('|'); if(pr[0]!==empId||seen[pr[1]]) return; var ps=Number(pr[1]); if(isNaN(ps)) return; var d=new Date(ps); if(d.getFullYear()===y && ps<asOf) sum+=Number(DB.payVac[k])||0; });
  return Math.round(sum*100)/100; }
/* @payroll @timeclock — vacation hours left this year */
function vacBalance(empId,asOf){ var e=DB.employees.find(x=>x.id===empId)||{}; return Math.round(((Number(e.vacAnnual)||0)-vacUsedYTD(empId,asOf))*100)/100; }
/* @payroll @timeclock — is this the December 16-31 pay period, when unused vacation is paid out */
function isYearEndPeriod(p){ var d=new Date(p.start); return d.getMonth()===11 && d.getDate()===16; }
/* @payroll @timeclock — unused vacation paid out in the year-end period only, as overtime hours */
function vacPayout(empId,p){ if(!isYearEndPeriod(p)||!vacPaidIn(env.vacPaid,new Date(p.start).getFullYear())) return 0; return Math.max(0,vacBalance(empId,p.start)); }
/* @payroll @render — one line of the pay run */
function payrollRow(empId,p){ var e=DB.employees.find(x=>x.id===empId)||{}, d=e.id==null||payPlain(e)?null:payDays(e,p);   var rate=d?d.rate:Number(e.rate)||0; var ro=periodRegOT(empId,p); var holiday=d?d.holiday:holidayHoursAuto(empId,p); var vac=vacUsedHrs(empId,p); var payout=d?d.payout:vacPayout(empId,p);
  var ot=Math.round((ro.ot+payout)*100)/100; var total=Math.round((ro.reg+ot+holiday+vac)*100)/100; var gross=d&&d.mix?d.gross:Math.round((ro.reg*rate+ot*rate*1.5+holiday*rate+vac*rate)*100)/100;
  var row={rate:rate,reg:ro.reg,otClock:ro.ot,payout:payout,ot:ot,holiday:holiday,vac:vac,total:total,gross:gross,bal:vacBalance(empId,p.end)}; if(d&&d.typed) row.typed=true; if(d&&d.mix) ['used','rates','over','hol','vacAt','payoutAt','mix'].forEach(function(k){ if(d[k]) row[k]=d[k]; }); return row; }
/* @screen @admin @payroll — the twice-monthly pay run */
function adminPayroll(){
  const ref=ppRef(); const p=payPeriodOf(ref); const editable=can('payroll');
  let h='<div class="row between"><h2 style="margin:0">⏱ Payroll — hours</h2><div><button class="back" onclick="go(\'admin\',{tab:\'payroll\',ppRef:'+(p.start-1)+'})">‹ Prev</button> <b>'+p.label+'</b> <button class="back" onclick="go(\'admin\',{tab:\'payroll\',ppRef:'+(p.end+1000)+'})">Next ›</button></div></div>';
  h+='<div class="panel" style="background:#eef4fb;border:1px solid #bcd4ec;padding:8px 12px;margin:8px 0"><b>🔒 Official payroll record.</b> '+(editable?'You may edit — <b>every change asks for your PIN</b> and is logged under your name, forever. Entries are <b>voided, never deleted</b>.':'View only. Time entries &amp; pay rates are edited by <b>an owner</b> only.')+'</div>';
  h+='<p class="help">Pay periods are <b>1–15</b> and <b>16–end of month</b>. Clock-in/out is automatic at sign-in/out'+(editable?'; fix hours under <b>Time entries</b> below, and tap <b>✏ Rate &amp; details</b> on a row to change a pay rate (fresh PIN required)':'')+'. <b>Every payroll edit is logged in Admin → Activity</b> and on the hub\'s permanent archive.</p>';
  h+='<div class="row" style="justify-content:flex-end;gap:8px;flex-wrap:wrap"><button class="back" onclick="exportPayroll('+ref+')">⬇ CSV</button><button class="btn" onclick="payrollPDF('+ref+')">🖨 Payroll PDF</button><button class="btn green" onclick="emailPayroll('+ref+')">📧 Email to accountant</button></div>';
  const _hol=holidaysInRange(p.start,p.end); if(_hol.length&&payRuleAt(env.payRules,_hol[0].ts).over!==false) h+='<div class="panel" style="background:#fff8e6;border-color:#f0d488;margin:8px 0;padding:10px">🎉 <b>'+_hol.map(function(x){return esc(x.name);}).join(', ')+'</b> falls in this pay period — holiday pay is auto-set to their average daily hours from the prior two weeks (paid at their rate).'+(editable?' Tap <b>✏</b> beside someone\'s holiday hours to correct them.':'')+'</div>';
  h+='<div style="overflow-x:auto"><table><tr><th>Employee</th><th>Dept/Store</th><th class="right">Rate</th><th class="right">Reg</th><th class="right">OT</th><th class="right">Holiday</th><th class="right">Vacation</th><th class="right">Total</th><th class="right">Gross</th><th></th></tr>';
  let tReg=0,tOt=0,tHol=0,tVac=0,tPay=0,tH=0,_mix='';
  DB.employees.filter(e=>onPay(e,p)).forEach(e=>{ const r=payrollRow(e.id,p); _mix+=esc(rowStory(e.name,r)); tReg+=r.reg;tOt+=r.ot;tHol+=r.holiday;tVac+=r.vac;tPay+=r.gross;tH+=r.total; const on=!!openClock(e.id);
    h+='<tr><td>'+esc(e.name)+(on?' <span class="pill asm" style="font-size:10px">in</span>':'')+(e.active===false?' <span class="muted" style="font-size:10px">no longer active</span>':'')+'</td><td>'+esc(e.dept||e.role)+'</td><td class="right">'+(r.rate||r.mix?rowRate(r):'<span class="muted">—</span>')+'</td><td class="right">'+r.reg.toFixed(2)+'</td><td class="right">'+(r.ot?r.ot.toFixed(2):'—')+(r.payout>0?'<br><span class="pill ready" style="font-size:9px">+'+r.payout.toFixed(2)+' vac</span>':'')+'</td><td class="right">'+(r.holiday||r.typed?r.holiday.toFixed(2)+'<br><span class="muted" style="font-size:9px">'+(r.typed?'✏ typed':'🎉 auto')+'</span>':'—')+(editable&&(_hol.length||r.typed)?' <button class="back" onclick="payrollHol(\''+e.id+'\','+ref+')">✏</button>':'')+'</td><td class="right"><input type="number" min="0" step="0.5" value="'+(r.vac||'')+'" placeholder="0" onchange="setVacUsed(\''+e.id+'\','+ref+',this.value)" style="width:54px;text-align:right;padding:4px" '+(editable?'':'disabled')+'>'+((Number(e.vacAnnual)||0)>0?'<div style="font-size:9px" class="muted">bal '+r.bal.toFixed(1)+'/'+(Number(e.vacAnnual)||0)+'</div>':'')+'</td><td class="right"><b>'+r.total.toFixed(2)+'</b></td><td class="right">'+(r.rate||r.mix?money(r.gross):'<span class="muted">set rate</span>')+'</td><td class="right"><button class="back" onclick="payrollEmp(\''+e.id+'\','+ref+')">entries</button></td></tr>'; });
  h+='<tr style="font-weight:800;border-top:2px solid #1f5fa8"><td>Bi-monthly total</td><td></td><td></td><td class="right">'+tReg.toFixed(2)+'</td><td class="right">'+tOt.toFixed(2)+'</td><td class="right">'+(tHol?tHol.toFixed(2):'—')+'</td><td class="right">'+(tVac?tVac.toFixed(2):'—')+'</td><td class="right">'+tH.toFixed(2)+'</td><td class="right">'+money(tPay)+'</td><td></td></tr></table></div>';
  if(neverOut(p).length) h+='<div class="panel" style="border:2px solid #c0392b;background:#fdeaea;margin:8px 0;padding:10px"><b style="color:#b5302a">⏰ '+esc(neverOutWords(p))+'</b> Set the time they left: <b>Time entries</b> below, their name, then <b>Fix</b>.</div>';
  if(_mix) h+='<p class="help">💲 <b>Two pay rates in this period.</b> '+MIX_WORDS+' '+_mix+'</p>';
  h+='<p class="help">OT = over 40/week. '+((env.payRules||[]).length?'<b>Holiday</b> '+esc(payRuleWords(payRuleAt(env.payRules,p.end)))+' ':SHOP.HOLIDAY_PAY_OVER===false?'':'<b>Holiday</b> auto-fills on the 5 holidays (avg of prior 2 weeks, capped at 8h per holiday'+overWords()+'). ')+'Type <b>Vacation</b> hours used; set each person\'s annual vacation and pay rate with <b>✏ Rate &amp; details</b> on their row'+(vacPaidIn(env.vacPaid,new Date(p.end).getFullYear())?' — any balance left on 12/16 is auto-paid as overtime':'')+'. Gross includes holiday + vacation. 📧 Email sends it to the accountant.</p>';
  return h;
}
/* @payroll @timeclock @render — the pay-run table for a period */
function payrollBody(ref){
  var p=payPeriodOf(ref); var rows='', tReg=0,tOt=0,tHol=0,tVac=0,tH=0,tPay=0,anyPayout=false,mix='';
  DB.employees.filter(function(e){return onPay(e,p);}).forEach(function(e){ var r=payrollRow(e.id,p); mix+=esc(rowStory(e.name,r)); tReg+=r.reg;tOt+=r.ot;tHol+=r.holiday;tVac+=r.vac;tH+=r.total;tPay+=r.gross; if(r.payout>0) anyPayout=true;
    rows+='<tr><td>'+esc(e.name)+'</td><td>'+esc(e.dept||e.role||'')+'</td><td class="r">'+(r.rate||r.mix?rowRate(r):'')+'</td><td class="r">'+r.reg.toFixed(2)+'</td><td class="r">'+(r.ot?r.ot.toFixed(2):'')+(r.payout>0?' *':'')+'</td><td class="r">'+(r.holiday?r.holiday.toFixed(2):'')+'</td><td class="r">'+(r.vac?r.vac.toFixed(2):'')+'</td><td class="r">'+r.total.toFixed(2)+'</td><td class="r">'+(r.rate||r.mix?money(r.gross):'')+'</td></tr>'; });
  var hol=holidaysInRange(p.start,p.end);
  return '<h1>'+SHOP.NAME+' — Payroll</h1><div class="sub">'+STORES.counterNames(' &amp; ')+' store location'+(STORES.counterIds.length===1?'':'s')+' &nbsp;&middot;&nbsp; Pay period: <b>'+payrollRange(p)+'</b></div>'+
    '<table><tr><th>Employee (Last, First)</th><th>Department / Store</th><th class="r">Rate</th><th class="r">Regular</th><th class="r">Overtime</th><th class="r">Holiday</th><th class="r">Vacation</th><th class="r">Total Hours</th><th class="r">Gross Pay</th></tr>'+rows+
    '<tr class="tot"><td>Bi-monthly payroll total</td><td></td><td></td><td class="r">'+tReg.toFixed(2)+'</td><td class="r">'+tOt.toFixed(2)+'</td><td class="r">'+(tHol?tHol.toFixed(2):'')+'</td><td class="r">'+(tVac?tVac.toFixed(2):'')+'</td><td class="r">'+tH.toFixed(2)+'</td><td class="r">'+money(tPay)+'</td></tr></table>'+
    '<p class="note">Hours from the time clock (overtime = over 40/week). '+((env.payRules||[]).length?'Holiday '+esc(payRuleWords(payRuleAt(env.payRules,p.end)))+' Holiday &amp; ':SHOP.HOLIDAY_PAY_OVER===false?'':'Holiday (auto = avg of the prior 2 weeks'+overWords()+') &amp; ')+'Vacation are paid at the regular rate and included in Gross.'+(mix?' '+MIX_WORDS+' '+mix:'')+(hol.length?' Holiday this period: '+hol.map(function(x){return esc(x.name);}).join(', ')+'.':'')+(anyPayout?' * Overtime includes year-end vacation payout (unused vacation paid at 1.5×).':'')+(neverOut(p).length?' '+esc(neverOutWords(p)):'')+' Generated '+new Date().toLocaleString()+'.</p>';
}
/* @payroll — time changes this employee has not yet signed off on */
function pendingTimeAcks(empId){ return (DB.timeAcks||[]).filter(function(a){ return a.empId===empId && !a.ackedAt && !((+a.inNow||+a.inWas) && (+a.inNow||+a.inWas)<TC_EPOCH); }); }
/* @payroll @render — one time change said in the owner's exact words */
function timeAckSentence(a){
  var fD=function(ts){ try{ return new Date(ts).toLocaleDateString([],{weekday:'short',month:'numeric',day:'numeric'}); }catch(e){ return ''; } };
  var fT=function(ts){ try{ return new Date(ts).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}); }catch(e){ return ''; } };
  var fH=function(i,o){ return (i&&o)?(Math.round((o-i)/36000)/100+' hours'):null; };
  if(a.inWas&&a.inNow){
    var hw=fH(a.inWas,a.outWas), hn=fH(a.inNow,a.outNow);
    return 'You clocked in and out on <b>'+fD(a.inWas)+'</b> at <b>'+fT(a.inWas)+' – '+(a.outWas?fT(a.outWas):'(never clocked out)')+'</b>'+(hw?' ('+hw+')':'')+'.<br>'
      +'Your time has been <b>adjusted</b> to <b>'+fD(a.inNow)+'</b> at <b>'+fT(a.inNow)+' – '+(a.outNow?fT(a.outNow):'(open)')+'</b>'+(hn?' <b>('+hn+')</b>':'')+'.';
  }
  if(a.kind==='delete' && a.inWas) return 'Your shift on <b>'+fD(a.inWas)+'</b> at <b>'+fT(a.inWas)+' – '+(a.outWas?fT(a.outWas):'(open)')+'</b> has been <b>voided</b> (it stays on record, but it will not be paid).';
  return esc(a.was||'')+(a.now?'  ⇒  '+esc(a.now):'');
}
