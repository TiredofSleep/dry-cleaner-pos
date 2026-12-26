'use strict';
function kit(env) {
  var DB = env.DB, state = env.state || { params: {} }, can = env.can || function () { return false; }, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, val = env.val || function () { return ''; }, toast = env.toast || function () {}, saveDB = env.saveDB || function () {}, logEvent = env.logEvent || function () {}, empHub = env.empHub || function () {}, go = env.go || function () {}, uid = env.uid || function () { return 'to-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }, localStorage = env.localStorage || { getItem: function () { return null; }, setItem: function () {} }, empName = env.empName || function () { return ''; }, hlcNow = env.hlcNow || function () { return Date.now(); }, denyMsg = env.denyMsg || function () {}, printText = env.printText || function () {}, homeStore = env.homeStore || function () { return 1; }, hlcNow = function () { return 0; }, window = env.window || {}, document = env.document || { getElementById: function () { return null; } }, logoHdr = env.logoHdr || function () { return ''; }, BIBLE_VERSES = require('./verses').BIBLE_VERSES, BIBLE_VERSES_ES = require('./verses').BIBLE_VERSES_ES
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @print @receipt — the verse on a ticket */
function bibleVerse(seed,lang){ var a=(lang==='es'&&typeof BIBLE_VERSES_ES!=='undefined'&&BIBLE_VERSES_ES.length)?BIBLE_VERSES_ES:BIBLE_VERSES; if(!a||!a.length) return null; var idx; if(seed){ seed=String(seed); var h=0; for(var i=0;i<seed.length;i++){ h=(h*31+seed.charCodeAt(i))>>>0; } idx=h%a.length; } else { idx=Math.floor(Math.random()*a.length); } return a[idx]; }
/* @payroll @timeclock — the clock-in welcome in the employee's own language */
function clockInWelcome(e,s){
  var L=ehLangFor(e), T=EH_T[L];
  var bv=(env.verse!==false&&typeof bibleVerse==='function')?bibleVerse(null,L):null;
  var hr=new Date().getHours(); var greet=hr<12?T.gm:(hr<17?T.ga:T.ge);
  var first=String(e.name||'').trim().split(/\s+/)[0]||e.name||'';
  var t=new Date().toLocaleTimeString(L==='es'?'es':[],{hour:'2-digit',minute:'2-digit'});
  var _pay=nextPaydayInfo();
  modal('<div style="text-align:center">'+logoHdr(150)+
    '<h2 style="margin:8px 0 2px">'+greet+', '+esc(first)+'! 👋</h2>'+
    '<p class="muted" style="margin:0 0 6px">🕐 '+t+' · '+esc(fmtHrs(periodHours(e.id)))+' '+T.period+' · '+T.glad+'</p>'+
    '<p class="muted" style="margin:0 0 14px">💵 '+T.payday+': <b>'+T.by+' '+esc(fmtPayDate(_pay.by,L))+'</b></p>'+
    (bv?'<div style="background:linear-gradient(160deg,#f4f8fd,#eaf3ff);border:1px solid #cfe0f3;border-radius:14px;padding:18px 20px;max-width:440px;margin:0 auto;box-shadow:0 2px 10px rgba(31,95,168,.08)">'+
        '<div style="font-size:26px;line-height:1">📖</div>'+
        '<p style="font-style:italic;font-size:15.5px;line-height:1.55;margin:8px 0 6px;color:#243447">&ldquo;'+esc(bv.t)+'&rdquo;</p>'+
        '<p style="font-weight:700;color:#1f5fa8;margin:0">&mdash; '+esc(bv.r)+' <span class="muted" style="font-weight:400;font-size:11px">('+(L==='es'?'RVR':'BSB')+')</span></p>'+
      '</div>':'')+
    '<label style="display:flex;align-items:center;justify-content:center;gap:8px;margin-top:14px;font-size:13.5px;cursor:pointer"><input type="checkbox" '+(e.printSlip?'checked':'')+' onchange="setPrintSlip(\''+e.id+'\',this.checked)"> '+T.printCk+'</label>'+
    '<div class="row mid"><button id="ehStartBtn" class="btn green big" onclick="clockInCommit(\''+e.id+'\',\''+(s||'home')+'\')">'+T.start+'</button></div>'+
    '<div class="row mid" style="margin-top:6px"><button class="back" style="font-size:12.5px" onclick="closeModal()">'+T.notYet+'</button></div>'+
    '</div>');
  window.__ehArmAt=Date.now();

  var _sb=document.getElementById('ehStartBtn'); if(_sb) _sb.focus();
}
/* @payroll @timeclock — the end-of-shift summary a clocked-in punch opens */
function clockOutScreen(empId){ var e=DB.employees.find(function(x){return x.id===empId;}); if(!e) return;
  var oc=openClock(e.id); if(!oc){ empHub(); return; }
  var L=ehLangFor(e), T=EH_T[L], first=String(e.name||'').trim().split(/\s+/)[0]||e.name||'';
  var shiftH=(Date.now()-(oc.in||Date.now()))/3600000, periodH=periodHours(e.id);
  window.__ehOutArmAt=Date.now();
  closeModal();
  modal('<div style="text-align:center"><div style="font-size:44px">🕐</div>'+
    '<h2 style="margin:4px 0 12px">'+T.bye+' '+esc(first)+'!</h2>'+
    '<div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin:0 0 4px">'+
      '<div style="border:1px solid var(--line,#cfe0f3);border-radius:12px;padding:12px 18px;min-width:132px"><div style="font-size:30px;font-weight:800;font-variant-numeric:tabular-nums">'+esc(fmtHrs(shiftH))+'</div><div class="muted" style="font-size:12.5px">'+T.shift+'</div></div>'+
      '<div style="border:1px solid var(--line,#cfe0f3);border-radius:12px;padding:12px 18px;min-width:132px"><div style="font-size:30px;font-weight:800;font-variant-numeric:tabular-nums">'+esc(fmtHrs(periodH))+'</div><div class="muted" style="font-size:12.5px">'+T.soFar+'</div></div>'+
    '</div>'+
    '<div class="row mid" style="margin-top:14px"><button id="ehEndBtn" class="btn green big" onclick="clockOutCommit(\''+e.id+'\')">'+T.endShift+'</button></div>'+
    '<div class="row mid" style="margin-top:8px"><button class="back" onclick="closeDayStart(\''+e.id+'\')" title="For the closing employee: checklist, then the drawer count, then every slip prints, then you are clocked out">🌙 Close the day &amp; clock out — checklist · drawer · slips</button></div>'+
    '<div class="row mid" style="margin-top:6px"><button class="back" style="font-size:12.5px" onclick="closeModal()">'+T.notYet+'</button></div>'+
    '</div>','wide');
  var _eb=document.getElementById('ehEndBtn'); if(_eb) _eb.focus(); }
var EH_T={
 en:{hub:'Employee Hub',enterPin:'Enter your PIN',punch:'🕐 CLOCK IN / OUT',myinfo:'📊 My hours & pay',rights:'⚖ My rights',onclock:'On the clock now',nobody:'Nobody is clocked in right now.',close:'Close',inAt:'in',thisPeriod:'this period',
  gm:'Good morning',ga:'Good afternoon',ge:'Good evening',clockedIn:'Clocked in',period:'this pay period',glad:'so glad you\'re here',payday:'Expected payday',by:'by',printCk:'🖨 Print my time slip when I clock out',start:'Start my shift →',
  bye:'Good work,',soFar:'so far this period',week:'this week',since:'On the clock since',shift:'this shift',acksNeed:'time edit(s) need your sign-off',myReq:'🏖 My time-off requests',reqBtn:'🏖 Request time off',printBtn:'🖨 Print my time slip',printEvery:'print slip at every clock-out',payRule16:'(within 2 business days of the 16th)',payRule1:'(within 2 business days of the 1st)',
  stPending:'⏳ pending',stApproved:'✅ approved',stDenied:'✖ denied',
  toTitle:'🏖 Request time off',toSub:'your manager sees this right away and you\'ll see the answer here in the hub.',toFrom:'First day off',toTo:'Last day off',toSame:'(same day = leave blank)',toWhy:'Reason',toWhyHint:'(optional — "personal" is a complete answer)',toPh:'e.g. family trip · appointment · personal',cancel:'Cancel',send:'Send request',
  sent:'🏖 Request sent — your manager will see it',pickDay:'Pick the first day',badRange:'Last day is before the first day',badPin:'PIN not recognized',pinFirst:'Enter your PIN first, then tap 📊',
  slipOn:'🖨 Will print your time slip at clock-out',slipOff:'Time slip printing off',slipGo:'🖨 Time slip printing',slipNo:'Could not print the slip',done:'Done',endShift:'End my shift →',notYet:'✕ Not yet',back:'← Employee Hub',
  cfmInQ:'Start your shift now?',cfmInNot:'You are NOT on the clock right now.',cfmInLast:'Your last shift today ended at',cfmInOk:'OK = clock IN · Cancel = nothing changes',cfmInNo:'Nothing changed — you are still clocked out.'},
 es:{hub:'Portal del Empleado',enterPin:'Ingresa tu PIN',punch:'🕐 MARCAR ENTRADA / SALIDA',myinfo:'📊 Mis horas y pago',rights:'⚖ Mis derechos',onclock:'Trabajando ahora',nobody:'Nadie está trabajando ahora.',close:'Cerrar',inAt:'entró',thisPeriod:'este período',
  gm:'Buenos días',ga:'Buenas tardes',ge:'Buenas noches',clockedIn:'Entrada marcada',period:'este período de pago',glad:'qué bueno tenerte aquí',payday:'Día de pago esperado',by:'antes del',printCk:'🖨 Imprimir mi comprobante de horas al marcar salida',start:'Comenzar mi turno →',
  bye:'¡Buen trabajo,',soFar:'en este período',week:'esta semana',since:'Trabajando desde',shift:'este turno',acksNeed:'edición(es) de tu tiempo esperan tu firma',myReq:'🏖 Mis solicitudes de días libres',reqBtn:'🏖 Solicitar días libres',printBtn:'🖨 Imprimir mi comprobante',printEvery:'imprimir al marcar salida',payRule16:'(dentro de 2 días hábiles después del día 16)',payRule1:'(dentro de 2 días hábiles después del día 1º)',
  stPending:'⏳ pendiente',stApproved:'✅ aprobado',stDenied:'✖ negado',
  toTitle:'🏖 Solicitar días libres',toSub:'tu gerente lo verá de inmediato y la respuesta aparecerá aquí en el portal.',toFrom:'Primer día libre',toTo:'Último día libre',toSame:'(mismo día = dejar vacío)',toWhy:'Motivo',toWhyHint:'(opcional — «personal» es una respuesta completa)',toPh:'ej. viaje familiar · cita · personal',cancel:'Cancelar',send:'Enviar solicitud',
  sent:'🏖 Solicitud enviada — tu gerente la verá',pickDay:'Elige el primer día',badRange:'El último día es antes del primero',badPin:'PIN no reconocido',pinFirst:'Primero ingresa tu PIN y luego toca 📊',
  slipOn:'🖨 Tu comprobante se imprimirá al marcar salida',slipOff:'Impresión de comprobante apagada',slipGo:'🖨 Imprimiendo tu comprobante',slipNo:'No se pudo imprimir el comprobante',done:'Listo',endShift:'Terminar mi turno →',notYet:'✕ Ahora no',back:'← Portal del Empleado',
  cfmInQ:'¿Empezar tu turno ahora?',cfmInNot:'AHORA NO estás trabajando.',cfmInLast:'Tu último turno de hoy terminó a las',cfmInOk:'Aceptar = marcar ENTRADA · Cancelar = no cambia nada',cfmInNo:'No cambió nada — sigues sin marcar entrada.'}
};
/* @employee @settings — this device's language for the employee hub */
function ehDevLang(){ try{ return localStorage.getItem('dcpos_ehlang')==='es'?'es':'en'; }catch(e){ return 'en'; } }
/* @employee @settings — which language to show an employee */
function ehLangFor(e){ return (e&&e.lang==='es')?'es':ehDevLang(); }
/* @payroll @timeclock — this person’s open shift, if any */
function openClock(empId){ return (DB.timeclock||[]).find(e=>e.empId===empId&&!e.out&&!e.voided); }
/* @payroll — which twice-monthly period a moment falls in */
function payPeriodOf(ref){ const d=ref?new Date(ref):new Date(); const y=d.getFullYear(),m=d.getMonth(),day=d.getDate(); if(day<=15) return {start:new Date(y,m,1,0,0,0,0).getTime(),end:new Date(y,m,15,23,59,59,999).getTime(),label:(m+1)+'-1 – '+(m+1)+'-15-'+String(y).slice(2)}; const last=new Date(y,m+1,0).getDate(); return {start:new Date(y,m,16,0,0,0,0).getTime(),end:new Date(y,m,last,23,59,59,999).getTime(),label:(m+1)+'-16 – '+(m+1)+'-'+last+'-'+String(y).slice(2)}; }
/* @payroll @timeclock — when a shift ended, or now if it is still running */
function clockEnd(e){ return e.out || ((DB.employees||[]).some(function(x){ return x.id===e.empId&&x.active===false; })?e.in:Date.now()); }
/* @payroll — hours in a period, in milliseconds, before any rounding */
function periodHoursMs(empId,p){ let ms=0; (DB.timeclock||[]).forEach(e=>{ if(e.empId!==empId||e.voided) return; const o=clockEnd(e); const a=Math.max(e.in,p.start),b=Math.min(o,p.end); if(b>a) ms+=b-a; }); return ms; }
/* @payroll — hours worked in a pay period */
function periodHours(empId,ref){ return Math.round(periodHoursMs(empId,payPeriodOf(ref))/3600000*100)/100; }
/* @payroll @render — hours to two decimals with an h, so every payroll column reads the same */
function fmtHrs(h){ return (Math.round(h*100)/100).toFixed(2)+'h'; }
/* @input @render — a punch time as hours and minutes */
function fmtClockT(ts){ try{ return new Date(ts).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}); }catch(e){ return ''; } }
/* @payroll @render — a pay-period date */
function fmtPayDate(ts,L){ try{ return new Date(ts).toLocaleDateString(L==='es'?'es':[],{weekday:'short',month:'short',day:'numeric'}); }catch(e){ return new Date(ts).toDateString(); } }
/* @payroll — when the next payday falls and what it covers */
function nextPaydayInfo(ref){ var p=payPeriodOf(ref); var d=new Date(p.end+1); var bd=0;
  while(true){ var dw=d.getDay(); if(dw!==0&&dw!==6){ bd++; if(bd>=2) break; } d=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1); }
  return { period:p, by:d.getTime(), label:d.toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'}) }; }
/* @payroll @timeclock — hours this person has worked this week, Sunday to Saturday */
function weekHours(empId){ var n=new Date(); var ws=new Date(n.getFullYear(),n.getMonth(),n.getDate()-n.getDay()).getTime();
  return Math.round(periodHoursMs(empId,{start:ws,end:ws+7*86400000-1})/3600000*100)/100; }
var TC_EPOCH=Date.parse('2026-09-01T00:00:00-05:00');
/* @payroll — time changes this employee has not yet signed off on */
function pendingTimeAcks(empId){ return (DB.timeAcks||[]).filter(function(a){ return a.empId===empId && !a.ackedAt && !((+a.inNow||+a.inWas) && (+a.inNow||+a.inWas)<TC_EPOCH); }); }
/* @payroll @render — a punch as a date and time a person can check against their own memory */
function fmtClockDT(ts){ try{ return new Date(ts).toLocaleString([],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}); }catch(e){ return ''; } }
/* @permission @owner — the ONE place a void or refund request is approved or denied, so who decided and when is recorded the same way every time */
function reqDecide(r,status,decider,extra){ if(!r) return r; r.status=status; r.decidedBy=decider||empName()||'—'; r.decidedAt=Date.now(); if(extra) Object.assign(r,extra); r._t=hlcNow(); return r; }
/* @employee @render — who is on the clock right now, as a block */
function empHubSnapshotHTML(e){
  var L=ehLangFor(e), T=EH_T[L];
  var p=payPeriodOf(), pay=nextPaydayInfo(), oc=openClock(e.id), wk=weekHours(e.id);
  var mine=(DB.timeOff||[]).filter(function(t){ return t.empId===e.id; }).sort(function(a,b){ return (b.ts||0)-(a.ts||0); }).slice(0,4);
  var chip=function(st){ return st==='approved'?'<span style="color:#2f7a45;font-weight:700">'+T.stApproved+'</span>':st==='denied'?'<span style="color:#c0392b;font-weight:700">'+T.stDenied+'</span>':'<span style="color:#a86412;font-weight:700">'+T.stPending+'</span>'; };
  var h='<div style="border:1px solid var(--line,#ccd);border-radius:10px;padding:10px 12px;text-align:left">';
  h+='<b>'+esc(String(e.name||'').split(' ')[0])+'</b> — '+(L==='es'?'período de pago':'pay period')+' '+esc(p.label)+'<br>';
  h+='<span style="font-size:26px;font-weight:800">'+esc(fmtHrs(periodHours(e.id)))+'</span> <span class="muted">'+T.soFar+'</span>';
  h+=' · <span class="muted">'+T.week+'</span> <b>'+esc(fmtHrs(wk))+'</b>'+(wk>40?' <span style="color:#c0392b;font-weight:700">OT</span>':'')+'<br>';
  if(oc) h+='🟢 '+T.since+' '+esc(fmtClockT(oc.in))+' — '+T.shift+' '+esc(fmtHrs((Date.now()-oc.in)/3600000))+'<br>';
  h+='💵 <b>'+T.payday+': '+esc(T.by||'')+' '+esc(fmtPayDate(pay.by,L))+'</b> <span class="muted">'+((new Date(p.end+1).getDate()===16)?T.payRule16:T.payRule1)+'</span>';
  var acks=pendingTimeAcks(e.id).length; if(acks) h+='<br>✍️ <b>'+acks+'</b> '+T.acksNeed;
  if(mine.length){ h+='<div style="margin-top:6px;font-size:13px"><b>'+T.myReq+'</b>';
    mine.forEach(function(t){ h+='<div>'+esc(t.from)+(t.to&&t.to!==t.from?' → '+esc(t.to):'')+' · '+chip(t.status)+(t.reason?' <span class="muted">· '+esc(t.reason)+'</span>':'')+(t.note?' <span class="muted">— '+esc(t.note)+'</span>':'')+'</div>'; }); h+='</div>'; }
  h+='<div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">'+
     '<button class="back" onclick="empTimeOffModal(\''+e.id+'\')">'+T.reqBtn+'</button>'+
     '<button class="back" onclick="printTimeSlip(DB.employees.find(function(x){return x.id===\''+e.id+'\';}),openClock(\''+e.id+'\'))">'+T.printBtn+'</button>'+
     '<button class="back" onclick="empRights(\''+L+'\')">'+T.rights+'</button>'+
     '<label style="display:flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer"><input type="checkbox" '+(e.printSlip?'checked':'')+' onchange="setPrintSlip(\''+e.id+'\',this.checked)"> '+T.printEvery+'</label></div>';
  return h+'</div>';
}
/* @employee — the time-off request dialog, in the employee's language */
function empTimeOffModal(empId){ var e=DB.employees.find(function(x){return x.id===empId;}); if(!e) return; var T=EH_T[ehLangFor(e)];
  modal('<h2>'+T.toTitle+'</h2><p class="muted" style="margin:0 0 8px">'+esc(e.name)+' — '+T.toSub+'</p>'+
    '<label>'+T.toFrom+'</label><input id="toFrom" type="date">'+
    '<label>'+T.toTo+' <span class="muted">'+T.toSame+'</span></label><input id="toTo" type="date">'+
    '<label>'+T.toWhy+' <span class="muted">'+T.toWhyHint+'</span></label><input id="toWhy" placeholder="'+T.toPh+'">'+
    '<div class="row end"><button class="back" onclick="empHub()">'+T.cancel+'</button><button class="btn green" onclick="empTimeOffSave(\''+empId+'\')">'+T.send+'</button></div>'); }
/* @employee — saves a time-off request as pending for a manager, logged */
function empTimeOffSave(empId){ var e=DB.employees.find(function(x){return x.id===empId;}); if(!e) return; var T=EH_T[ehLangFor(e)];
  var f=val('toFrom'), t=val('toTo')||f, why=(val('toWhy')||'').trim();
  if(!f){ toast(T.pickDay); return; }
  if(t<f){ toast(T.badRange); return; }
  DB.timeOff.push({id:uid(),empId:empId,from:f,to:t,reason:why,status:'pending',ts:Date.now()});
  logEvent('Time off requested', e.name+' · '+f+(t!==f?' → '+t:'')+(why?' · '+why:''));
  saveDB(true); toast(T.sent); empHub(); }
/* @payroll @timeclock — a manager approves or denies a pending time-off request */
function timeOffDecide(id,ok){ if(!can('employees')){ denyMsg(); return; } var t=(DB.timeOff||[]).find(function(x){return x.id===id;}); if(!t||t.status!=='pending') return;
  reqDecide(t, ok?'approved':'denied');
  var e=DB.employees.find(function(x){return x.id===t.empId;});
  logEvent('Time off '+t.status,(e?e.name:'?')+' · '+t.from+(t.to!==t.from?' → '+t.to:'')+' · by '+(empName()||'—'));
  saveDB(true); toast(ok?'✅ Approved':'Denied'); go('messages'); }
/* @payroll @timeclock @render — the pending time-off requests panel, with Approve and Deny for those allowed to decide */
function timeOffQueueHTML(){ var pend=(DB.timeOff||[]).filter(function(t){return t.status==='pending';}).sort(function(a,b){return (a.ts||0)-(b.ts||0);});
  if(!pend.length) return '';
  var h='<div class="panel"><h2 style="margin:0 0 6px">🏖 Time-off requests ('+pend.length+')</h2>';
  pend.forEach(function(t){ var e=DB.employees.find(function(x){return x.id===t.empId;});
    h+='<div class="list-item"><div><b>'+esc(e?e.name:'?')+'</b> · '+esc(t.from)+(t.to&&t.to!==t.from?' → '+esc(t.to):'')+(t.reason?' <span class="muted">· '+esc(t.reason)+'</span>':'')+'<br><span class="muted" style="font-size:12px">asked '+new Date(t.ts).toLocaleDateString([],{month:'numeric',day:'numeric'})+'</span></div>'+
      (can('employees')?'<div style="white-space:nowrap"><button class="btn green" onclick="timeOffDecide(\''+t.id+'\',true)">✅ Approve</button> <button class="back" onclick="timeOffDecide(\''+t.id+'\',false)">✖ Deny</button></div>':'<span class="muted">manager decides</span>')+'</div>'; });
  return h+'</div>'; }
/* @employee — the rights sheet in the employee's language */
function empRights(lang){
  var L=(lang==='es'||lang==='en')?lang:ehDevLang(), T=EH_T[L];
  var body = rightsPage(L, env.minWage);
  modal(body+'<div class="row end"><button class="back" onclick="empHub()">'+T.back+'</button><button class="btn" onclick="closeModal()">'+T.close+'</button></div>','wide');
}
/* @print @input — repeat a character to pad a receipt column */
function rep(ch,w){ w=Math.max(0,Math.floor(w)); var s=''; for(var i=0;i<w;i++) s+=ch; return s; }
/* @print — centre text in a fixed-width receipt column, truncating rather than wrapping */
function centerLine(s,w){ s=String(s==null?'':s); if(s.length>=w) return s.slice(0,w); return rep(' ',Math.floor((w-s.length)/2))+s; }
/* @print — pad right to a fixed column width, truncating anything longer—the left-hand side of every receipt row */
function padR(s,w){ s=String(s==null?'':s); return s.length>=w?s.slice(0,w):s+rep(' ',w-s.length); }
/* @print — pad left, for the money column, where the digits have to line up under each other */
function padL(s,w){ s=String(s==null?'':s); return s.length>=w?s.slice(0,w):rep(' ',w-s.length)+s; }
/* @print — left-wrap a note for the thermal printer */
function wrapL(s,W){ s=String(s||'').replace(/\s+/g,' ').trim(); if(!s) return ''; var out='',ln=''; s.split(' ').forEach(function(w){ if(ln && (ln.length+1+w.length)>W){ out+=ln+'\n'; ln=w; } else { ln=ln?ln+' '+w:w; } }); if(ln) out+=ln+'\n'; return out; }
/* @print — centre-wrap a run of text into a fixed-width ticket */
function wrapCenter(s,W){ var words=String(s).split(/\s+/); var line='',out=''; for(var i=0;i<words.length;i++){ var w=words[i]; if(line && (line+' '+w).length>W){ out+=centerLine(line,W)+'\n'; line=w; } else { line=line?line+' '+w:w; } } if(line) out+=centerLine(line,W)+'\n'; return out; }
/* @payroll @timeclock — an employee's time slip for the receipt printer */
function timeSlipText(e,entry){
  var W=32, p=payPeriodOf(), pay=nextPaydayInfo(), wk=weekHours(e.id), L=ehLangFor(e);
  var S16=(new Date(p.end+1).getDate()===16);
  var SL=(L==='es')?{title:'COMPROBANTE DE HORAS',printed:'Impreso: ',sh:'Este turno:',tin:'  Entrada: ',tout:'  Salida:  ',open:'(aún trabajando)',shh:'  Horas del turno',pp:'Período de pago ',so:'  Horas hasta ahora',wkl:'  Esta semana',pd:'Día de pago: antes del ',ack1:'! ',ack2:' edición(es) de tu tiempo esperan tu firma (PIN)',foot:'Cambios a tu tiempo siempre requieren tu firma. ¿Preguntas? Habla con '+SHOP.OWNER+'.'}
                   :{title:'EMPLOYEE TIME SLIP',printed:'Printed: ',sh:'This shift:',tin:'  In:  ',tout:'  Out: ',open:'(still on the clock)',shh:'  Shift hours',pp:'Pay period ',so:'  Hours so far',wkl:'  This week',pd:'Expected payday: by ',ack1:'! ',ack2:' time edit(s) await your PIN sign-off',foot:'Edits to your time always require your sign-off. Questions? Ask '+SHOP.OWNER+'.'};
  var r=centerLine(SHOP.NAME.toUpperCase(),W)+'\n'+centerLine(SL.title,W)+'\n'+rep('=',W)+'\n';
  r+=e.name+'\n'+SL.printed+new Date().toLocaleString(L==='es'?'es':[],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})+'\n'+rep('-',W)+'\n';
  if(entry){ r+=SL.sh+'\n'+SL.tin+fmtClockDT(entry.in)+'\n'+SL.tout+(entry.out?fmtClockDT(entry.out):SL.open)+'\n'
    +padR(SL.shh,W-8)+padL(fmtHrs(((entry.out||Date.now())-entry.in)/3600000),8)+'\n'+rep('-',W)+'\n'; }
  r+=SL.pp+p.label+'\n'+padR(SL.so,W-8)+padL(fmtHrs(periodHours(e.id)),8)+'\n';
  r+=padR(SL.wkl,W-8)+padL(fmtHrs(wk),8)+(wk>40?'  *OT*':'')+'\n'+rep('-',W)+'\n';
  r+=SL.pd+fmtPayDate(pay.by,L)+'\n'+wrapL(EH_T[L][S16?'payRule16':'payRule1'],W);
  var acks=pendingTimeAcks(e.id).length; if(acks) r+=rep('-',W)+'\n'+wrapL(SL.ack1+acks+SL.ack2,W);
  r+=rep('=',W)+'\n'+wrapCenter(SL.foot,W);
  return r; }
/* @payroll @print — a printed slip of somebody’s hours */
function printTimeSlip(e,entry){ var T=EH_T[ehLangFor(e)]; try{ printText(timeSlipText(e,entry),'receipt',homeStore(),''); toast(T.slipGo); }catch(_e){ toast(T.slipNo); } }
/* @print — turns on or off the printed time slip for an employee at clock-out */
function setPrintSlip(empId,on){ var e=DB.employees.find(function(x){return x.id===empId;}); if(!e) return; var T=EH_T[ehLangFor(e)]; e.printSlip=!!on; e._t=hlcNow(); saveDB(true); toast(on?T.slipOn:T.slipOff); }
  return { empHubSnapshotHTML: empHubSnapshotHTML, empTimeOffModal: empTimeOffModal, empTimeOffSave: empTimeOffSave, timeOffDecide: timeOffDecide, timeOffQueueHTML: timeOffQueueHTML, empRights: empRights, periodHours: periodHours, weekHours: weekHours, nextPaydayInfo: nextPaydayInfo, payPeriodOf: payPeriodOf, ehLangFor: ehLangFor, timeSlipText: timeSlipText, printTimeSlip: printTimeSlip, setPrintSlip: setPrintSlip, openClock: openClock, clockInWelcome: clockInWelcome, clockOutScreen: clockOutScreen };
}
const SHOP = require('./shop');
const payrollM = require('./payroll');
const MONTHS = { en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] };
/* @employee @docs @settings */
function rightsPage(lang, minWage) { const l = lang === 'es' ? 'es' : 'en', w = minWage || SHOP.MIN_WAGE; if (!w) return SHOP.RIGHTS[l]; const d = String(w.asOf).split('-'); return SHOP.RIGHTS[l].split('{wage}').join('$' + (w.cents / 100).toFixed(2)).split('{asof}').join(MONTHS[l][Number(d[1]) - 1] + (l === 'es' ? ' de ' : ' ') + d[0]); }
/* @employee @timeclock @fact @port */
function kitFor(staff, clock, punches, timeoff, ctx) {
  const c0 = ctx || {}, emps = ((staff && staff.employees) || []).map(function (e) { const x = payrollM.v1Emp(e); x.lang = e.lang || ''; x.printSlip = !!e.printSlip; return x; });
  const offs = JSON.parse(JSON.stringify((timeoff && timeoff.list) || [])), seen = Object.create(null); offs.forEach(function (t) { seen[t.id] = t.status; });
  const slip0 = Object.create(null); emps.forEach(function (e) { slip0[e.id] = !!e.printSlip; });
  const saveDB = function () { const facts = [];
    emps.forEach(function (e) { if (!!e.printSlip !== slip0[e.id]) { slip0[e.id] = !!e.printSlip; facts.push({ type: 'employee.set', key: e.id, payload: { empId: e.id, set: { printSlip: !!e.printSlip } } }); } });
    offs.forEach(function (t) {
      if (!(t.id in seen)) { const p = { id: t.id, empId: t.empId, from: t.from, to: t.to }; if (t.reason) p.reason = String(t.reason).slice(0, 300); facts.push({ type: 'timeoff.requested', key: t.id, payload: p }); seen[t.id] = 'pending'; }
      if (t.status !== seen[t.id] && (t.status === 'approved' || t.status === 'denied')) { facts.push({ type: 'timeoff.decided', key: t.id, payload: { id: t.id, status: t.status, by: String(t.decidedBy || '—').slice(0, 80) } }); seen[t.id] = t.status; } });
    if (facts.length && c0.onSave) c0.onSave(facts); };
  const k = kit({ DB: { employees: emps, timeclock: payrollM.v1Timeclock(punches, clock), timeAcks: payrollM.v1Acks(punches), timeOff: offs }, can: c0.can, modal: c0.modal, closeModal: c0.closeModal, val: c0.val, toast: c0.toast, saveDB: saveDB, empHub: c0.empHub, go: c0.go, localStorage: c0.localStorage, empName: c0.empName, denyMsg: c0.denyMsg, printText: c0.printText, homeStore: c0.homeStore, window: c0.window, document: c0.document, logoHdr: c0.logoHdr, verse: c0.verse, minWage: c0.minWage || null });
  k.emp = function (id) { return emps.filter(function (e) { return e.id === id; })[0] || null; };
  return k;
}
module.exports = { kit: kit, kitFor: kitFor, rightsPage: rightsPage };
