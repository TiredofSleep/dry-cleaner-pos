'use strict';
/* @timeclock @payroll @port */
function kit(env) {
  var DB = env.DB || { employees: [], timeclock: [], timeAcks: [] }, state = env.state || {}, can = env.can || function () { return false; }, isOwner = env.isOwner || function () { return false; }, toast = env.toast || function () {}, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, val = env.val || function () { return ''; }, document = env.document || { getElementById: function () { return null; } }, logEvent = env.logEvent || function () {}, saveDB = env.saveDB || function () {}, hlcNow = env.hlcNow || function () { return 0; }, go = env.go || function () {}, empByPin = env.empByPin || function () { return null; }, timeAckGate = env.timeAckGate || function () {}, saveSession = env.saveSession || function () {}, registerDevice = env.registerDevice || function () {}, screenLabel = env.screenLabel || function (s) { return String(s || ''); }, openClock = env.openClock || function () { return null; }, clockInProceed = env.clockInProceed || function () {}, clockOutScreen = env.clockOutScreen || function () {}, clockInWelcome = env.clockInWelcome || function () {}, EH_T = env.EH_T || { en: {} }, ehDevLang = env.ehDevLang || function () { return 'en'; }, S = env.S || function () { return {}; }, window = env.window || {}, clockInCommit = env.clockInCommit || function () {}, overLongClocks = function () { return []; }, pendingVoidReqs = function () { return []; }, pendingPnpReviews = function () { return []; }, pendingRefundReqs = function () { return []; }, noEmailOwing = function () { return []; };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @payroll @render — a punch as a date and time a person can check against their own memory */
function fmtClockDT(ts){ try{ return new Date(ts).toLocaleString([],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}); }catch(e){ return ''; } }
/* @payroll @render — hours to two decimals with an h, so every payroll column reads the same */
function fmtHrs(h){ return (Math.round(h*100)/100).toFixed(2)+'h'; }
/* @payroll @timeclock — a ms timestamp → the exact "YYYY-MM-DDTHH:MM" a datetime-local input wants, in the viewer's LOCAL wall-clock */
function tsToLocal(ts){ const d=new Date(ts); const p=n=>('0'+n).slice(-2); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes()); }
var LONG_OPEN_MS=24*3600000;
var TC_EPOCH=Date.parse('2026-09-01T00:00:00-05:00');
/* @payroll @timeclock — is this punch ARCHIVED pre-launch history */
function tcPreLaunch(e){ return !!e && (+e.in||0) < TC_EPOCH; }
/* @payroll @timeclock — when a shift ended, or now if it is still running */
function clockEnd(e){ return e.out || ((DB.employees||[]).some(function(x){ return x.id===e.empId&&x.active===false; })?e.in:Date.now()); }
/* @payroll @timeclock — is someone still clocked in after 24 hours */
function isStaleOpen(e){ return !e.out && !e.voided && !tcPreLaunch(e) && (Date.now()-(e.in||0))>LONG_OPEN_MS; }    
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
/* @payroll @permission — let an employee sign off changes made to their own time, with their own PIN */
function reviewTimeChanges(empId){ var e=DB.employees.find(function(x){ return x.id===empId; }); if(!e) return; var list=pendingTimeAcks(empId);
  if(!list.length){ toast('No time changes to sign off'); return; }
  var kindLbl={edit:'✎ Time edited',add:'＋ Entry added',delete:'🗑 Entry removed'};
  var rows=list.map(function(a){ return '<div class="list-item" style="align-items:flex-start"><div><div style="font-weight:700">'+(kindLbl[a.kind]||'Time changed')+'</div><div class="muted" style="font-size:12px">'+timeAckSentence(a)+'</div><div class="muted" style="font-size:11px">by '+esc(a.byName||'—')+' · '+esc(fmtClockDT(a.at))+'</div></div></div>'; }).join('');
  modal('<div style="text-align:center"><div style="font-size:34px">✍️</div><h2 style="margin:.2em 0">Sign off — '+esc(e.name)+'</h2><p class="muted" style="margin:0 0 8px">Please review the change'+(list.length>1?'s':'')+' to your time, then confirm with your PIN.</p></div>'+
    rows+
    '<label style="margin-top:10px">Your PIN to sign off</label><input id="tackpin" type="password" inputmode="numeric" onkeydown="if(event.key===\'Enter\')signTimeChanges(\''+empId+'\')" placeholder="PIN">'+
    '<div class="row" style="justify-content:space-between;margin-top:12px"><button class="back" onclick="closeModal()">Later</button><button class="btn green" onclick="signTimeChanges(\''+empId+'\')">✓ I agree — sign off</button></div>');
  var el=document.getElementById('tackpin'); if(el) el.focus(); }
/* @payroll @timeclock — an employee signs off, with their own PIN, every change made to their time */
function signTimeChanges(empId){ var e=DB.employees.find(function(x){ return x.id===empId; }); if(!e) return; var pin=(val('tackpin')||'').trim();
  if(pin!==e.pin){ toast('That PIN doesn\'t match '+String(e.name||'').split(' ')[0]); var el=document.getElementById('tackpin'); if(el){ el.value=''; el.focus(); } return; }
  var list=pendingTimeAcks(empId), n=list.length; list.forEach(function(a){ a.ackedBy=e.name; a.ackedAt=Date.now(); a._t=hlcNow(); });
  logEvent('PAYROLL SIGN-OFF', e.name+' signed off on '+n+' time change'+(n===1?'':'s')); saveDB(); closeModal(); toast('✅ '+String(e.name||'').split(' ')[0]+' signed off on '+n+' change'+(n===1?'':'s'));
  try{ if(state.screen==='home'||state.screen==='admin') go(state.screen,state.params); }catch(_e){} }
/* @payroll @timeclock — the gate's PIN check */
function timeAckGateSign(empId,s){ var e=DB.employees.find(function(x){return x.id===empId;}); if(!e) return;
  var pin=(val('tackpin')||'').trim();
  if(pin!==e.pin){ toast('That PIN doesn\'t match '+String(e.name||'').split(' ')[0]); var el=document.getElementById('tackpin'); if(el){ el.value=''; el.focus(); } return; }
  var list=pendingTimeAcks(empId), n=list.length; list.forEach(function(a){ a.ackedBy=e.name; a.ackedAt=Date.now(); a._t=hlcNow(); });
  logEvent('PAYROLL SIGN-OFF', e.name+' signed off on '+n+' time change'+(n===1?'':'s')+' at clock-in'); saveDB(); closeModal();
  window.__tackPass=empId; clockInCommit(empId,s||'home'); }
/* @permission — PIN sign-in from a tile */
function doLogin(s){ const pin=val('pin'); const e=empByPin(pin,{logLabel:'wrong/disabled PIN entered for '+screenLabel(s)}); if(!e){ toast('PIN not recognized (or that login is disabled)'); return; }
  if(pendingTimeAcks(e.id).length){ closeModal(); timeAckGate(e.id, s); return; }
  state.employeeId=e.id; saveSession(); try{ registerDevice(); saveDB(); }catch(_e){}
  try{ logEvent('Signed in', screenLabel(s)); }catch(_e){}
  if(!openClock(e.id)){ try{ toast('⏰ Heads up: you\'re not clocked in — tap 👤 Employee Hub on Home'); }catch(_e){} }
  closeModal(); clockInProceed(s); }
/* @payroll @timeclock — punch in or out from the employee hub, by PIN */
function empHubPunch(){ var pin=(val('tcpin')||'').trim(); var e=empByPin(pin,{logLabel:'time clock'});
  if(!e){ toast(EH_T[ehDevLang()].badPin); var el=document.getElementById('tcpin'); if(el){ el.value=''; el.focus(); } return; }
  if(openClock(e.id)){ var entry=openClock(e.id);
    if(Date.now()-(entry.in||0)<15000){ closeModal(); toast('✅ '+String(e.name||'').split(' ')[0]+' is CLOCKED IN (that punch just went through — no need to punch twice)'); return; }
    clockOutScreen(e.id); }
  else { var lastOut=(DB.timeclock||[]).filter(function(t){ return t.empId===e.id && t.out && !t.voided; }).sort(function(a,b){ return (b.out||0)-(a.out||0); })[0];
    if(lastOut && Date.now()-(lastOut.out||0)<15000){ closeModal(); toast('👋 '+String(e.name||'').split(' ')[0]+' is CLOCKED OUT (that punch just went through — no need to punch twice)'); return; }
    clockInWelcome(e,'home'); }
}
/* @admin @timeclock @render — Admin's flags */
function adminFlagsHtml(){
  var f='';
  try{
    if(state.employeeId){ var _mypa=pendingTimeAcks(state.employeeId); if(_mypa.length) f+='<div class="panel" style="border:2px solid #e8a13a;background:#fff4e0;cursor:pointer;margin-bottom:8px" onclick="reviewTimeChanges(\''+state.employeeId+'\')"><b>✍️ '+_mypa.length+' change'+(_mypa.length>1?'s':'')+' to YOUR time need your sign-off</b> <span class="muted">— tap to review</span></div>'; }
    if(isOwner()||can('employees')){ var _allA=(DB.employees||[]).filter(function(e){ return e.active!==false && e.id!==state.employeeId && pendingTimeAcks(e.id).length; });
      if(_allA.length) f+='<div class="panel" style="border:1px solid #e8a13a;background:#fff9ec;margin-bottom:8px"><b>✍️ Time-change sign-offs waiting:</b> '+_allA.map(function(e){ return '<button class="back" style="margin:2px" onclick="reviewTimeChanges(\''+e.id+'\')">'+esc(e.name)+' ('+pendingTimeAcks(e.id).length+')</button>'; }).join('')+' <span class="muted" style="font-size:12px">— have them sign at their next punch</span></div>'; }
    if(isOwner()){ var _ol=overLongClocks(); if(_ol.length) f+='<div class="panel" style="border:2px solid #c0392b;background:#fdeaea;cursor:pointer;margin-bottom:8px" onclick="reviewLongClocks()"><b style="color:#b5302a">⏰ '+_ol.length+' employee'+(_ol.length>1?'s':'')+' clocked in over 24 hours</b> <span class="muted">— likely a forgotten punch-out; tap to review &amp; fix</span></div>'; }
    if(isOwner()){ var _vr=pendingVoidReqs(); if(_vr.length) f+='<div class="panel" style="border:2px solid #c0392b;background:#fdeaea;cursor:pointer;margin-bottom:8px" onclick="go(\'admin\',{tab:\'voidreq\'})"><b style="color:#b5302a">🗑 '+_vr.length+' void request'+(_vr.length>1?'s':'')+' awaiting your approval</b> <span class="muted">— tap to review</span></div>'; }
    if(isOwner()){ var _pr=pendingPnpReviews(); if(_pr.length) f+='<div class="panel" style="border:2px solid #e08a00;background:#fff4e0;cursor:pointer;margin-bottom:8px" onclick="pnpReviewList()"><b style="color:#8a5a12">🛍 '+_pr.length+' PNP release'+(_pr.length>1?'s':'')+' to review</b> <span class="muted">— '+money(_pr.reduce(function(t,o){ return t+(o.pnpReview.amount||0); },0))+' went out unpaid · tap to review</span></div>'; }
    if(isOwner()){ var _rr=pendingRefundReqs(); if(_rr.length) f+='<div class="panel" style="border:2px solid #c0392b;background:#fdeaea;cursor:pointer;margin-bottom:8px" onclick="go(\'admin\',{tab:\'refundreq\'})"><b style="color:#b5302a">↩ '+_rr.length+' refund request'+(_rr.length>1?'s':'')+' awaiting your approval</b> <span class="muted">— tap to review</span></div>'; }
    if(can('reports')){ var _nes=noEmailOwing(); if(_nes.length && new Date().getDate()>=(Number(S().billingDay)||1)) f+='<div class="panel" style="border:2px solid #c47f17;background:#fff7e8;cursor:pointer;margin-bottom:8px" onclick="printNoEmailStatements()"><b style="color:#8a5a12">🖨 '+_nes.length+' account statement'+(_nes.length>1?'s':'')+' to print &amp; mail</b> <span class="muted">— no email on file · tap to print ('+STORES.name(STORES.routeCounter)+' station)</span></div>'; }
  }catch(e){}
  return f; }
/* @timeclock @log */
function longShiftClosed(e,_shiftH){
  if(_shiftH>14){ logEvent('⚠️ Long shift closed', e.name+' · '+fmtHrs(_shiftH)+' in one shift — likely a forgotten clock-out; review it on the payroll screen before paying'); }
}
/* @timeclock @input — the clock-out time an editor starts with */
function coDefault(x){
  var _coDef;
  if(x.out){ _coDef=tsToLocal(x.out); }
  else { var _din=new Date(x.in), _now=new Date(); var _d=new Date(_din.getFullYear(),_din.getMonth(),_din.getDate(),_now.getHours(),_now.getMinutes(),0,0); if(_d.getTime()<x.in) _d=new Date(x.in); _coDef=tsToLocal(_d.getTime()); } return _coDef;
}
/* @timeclock @payroll @render — one punch row on the payroll screen */
function entryRowHtml(x,ref){
    const o=x.out; const hrs=(clockEnd(x)-x.in)/3600000; const stale=isStaleOpen(x);
      if(x.voided){ return '<tr style="opacity:.55"><td style="text-decoration:line-through">'+new Date(x.in).toLocaleString([],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})+'</td><td><span style="text-decoration:line-through">'+(o?new Date(o).toLocaleString([],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'—')+'</span> <span class="pill" style="background:#888;color:#fff">VOID'+(x.voidBy?' · '+esc(x.voidBy):'')+'</span></td><td class="right" style="text-decoration:line-through">'+(o?hrs.toFixed(2):'—')+'</td>'+(can('employees')?'<td></td>':'')+'</tr>'; }
      return '<tr'+(stale?' style="background:#fff4e0"':'')+'><td>'+new Date(x.in).toLocaleString([],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})+'</td><td>'+(o?new Date(o).toLocaleString([],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):(stale?'<span class="pill" style="background:#c0392b;color:#fff">⚠ over 24h — never clocked out</span>':'<span class="pill asm">open</span>'))+(x.edited?' <span class="muted">✎</span>':'')+'</td><td class="right">'+hrs.toFixed(2)+'</td>'+(can('employees')?'<td class="right"><button class="back" onclick="editClock(\''+x.id+'\','+ref+')">edit</button></td>':'')+'</tr>';
}
/* @timeclock @payroll @render — the banner on a person's hours */
function signOffBanner(e,empId){
  var _pa=pendingTimeAcks(empId);
  if(_pa.length) return '<div style="background:#fff4e0;border:1px solid #e8a13a;border-radius:8px;padding:8px 10px;margin:2px 0 8px;font-size:13px"><b>⏳ '+_pa.length+' change'+(_pa.length>1?'s':'')+' awaiting '+esc(String(e.name||'').split(' ')[0])+'\'s sign-off.</b> '+(can('employees')?'<button class="btn" style="padding:3px 10px;margin-left:4px" onclick="reviewTimeChanges(\''+empId+'\')">✍️ Have them sign off</button>':'')+'</div>';
}
  return { pendingTimeAcks: pendingTimeAcks, timeAckSentence: timeAckSentence, reviewTimeChanges: reviewTimeChanges, signTimeChanges: signTimeChanges, timeAckGateSign: timeAckGateSign, doLogin: doLogin, empHubPunch: empHubPunch, adminFlagsHtml: adminFlagsHtml, longShiftClosed: longShiftClosed, coDefault: coDefault, entryRowHtml: entryRowHtml, signOffBanner: signOffBanner, fmtHrs: fmtHrs, isStaleOpen: isStaleOpen, tsToLocal: tsToLocal };
}
const STORES = require('./stores');
const payrollM = require('./payroll');
/* @timeclock @fact @port */
function kitFor(staff, tc, punches, ctx) {
  const c0 = ctx || {};
  const emps = ((staff && staff.employees) || []).map(function (e) { const x = payrollM.v1Emp(e); if (e.lang) x.lang = e.lang; const p = c0.pinOf ? c0.pinOf(e.id) : null; if (p) x.pin = p; return x; });
  const acks = payrollM.v1Acks(punches), was = Object.create(null); acks.forEach(function (a) { was[a.id] = a.ackedAt || null; });
  const saveDB = function () { const facts = [];
    acks.forEach(function (a) { if (a.ackedAt && a.ackedAt !== was[a.id]) { const x = payrollM.signed([a], a.ackedBy, a.ackedAt)[0]; delete x._t; facts.push({ type: 'punch.ack', key: x.ackId, payload: x }); was[a.id] = a.ackedAt; } });
    if (facts.length && c0.onSave) c0.onSave(facts); };
  const toast = function (m) { if (c0.toast) c0.toast(String(m).replace('tap 👤 Employee Hub on Home', 'tap Clock at the top')); };
  return kit({ DB: { employees: emps, timeclock: payrollM.v1Timeclock(punches, tc), timeAcks: acks }, state: { employeeId: c0.me || null, screen: c0.screen || '', params: {} },
    can: c0.can, isOwner: c0.isOwner, toast: toast, modal: c0.modal, closeModal: c0.closeModal, val: c0.val, document: c0.document, saveDB: saveDB, go: c0.go, logEvent: c0.logEvent,
    empByPin: function () { return c0.emp ? emps.filter(function (e) { return e.id === c0.emp.id; })[0] || null : null; },
    timeAckGate: c0.timeAckGate, clockInProceed: c0.clockInProceed, openClock: c0.openClock, clockOutScreen: c0.clockOutScreen, clockInWelcome: c0.clockInWelcome });
}
/* @timeclock @log */
function longShiftLine(name, shiftH) { let out = null; kit({ logEvent: function (t, d) { out = { type: t, detail: d }; } }).longShiftClosed({ name: name }, shiftH); return out; }
/* @payroll @log */
function signOffLine(name, n, atClockIn) { let out = null; const acks = [];
  for (let i = 0; i < Math.min(500, Math.max(1, Math.round(Number(n) || 1))); i++) acks.push({ id: 'k' + i, empId: 'x' });
  const k = kit({ DB: { employees: [{ id: 'x', name: String(name || ''), pin: '-' }], timeclock: [], timeAcks: acks }, val: function () { return '-'; }, logEvent: function (t, d) { out = { type: t, detail: d }; } });
  if (atClockIn) k.timeAckGateSign('x'); else k.signTimeChanges('x'); return out; }
/* @payroll @email @switch */
function hubMailUi(ui, post) {
  const u = Object.assign({}, ui || {}), realDoc = (ui && ui.document) || null, say = (ui && ui.toast) || function () {};
  const q = function (s) { const p = new URLSearchParams(s || ''); return { to: p.get('to') || '', cc: p.get('cc') || '', subject: p.get('su') || p.get('subject') || '', text: p.get('body') || '' }; };
  const addrs = function (s) { const a = String(s || '').split(/[,;]/).map(function (x) { return x.trim(); }).filter(Boolean); return a.length > 1 ? a : (a[0] || ''); };
  const send = function (m) { if (!post) { say('⚠ Not sent: no hub'); return; } const b = { to: addrs(m.to), subject: m.subject, text: m.text, ccOwner: true   }; if (addrs(m.cc).length) b.cc = addrs(m.cc);
    post('/v2/email', b).then(function (j) { say(j && j.ok ? '📧 Payroll sent to ' + m.to : j && j.off ? 'Not sent — e-mail is switched off on the hub, so nothing went. Use ⬇ CSV instead, and ask the owner to turn e-mail back on.' : '⚠ Not sent: ' + ((j && j.error) || 'no answer')); }, function () { say('⚠ Could not reach the hub'); }); };
  u.window = { open: function (url) { const s = String(url || ''), i = s.indexOf('?'); if (s.indexOf('https://mail.google.com/') === 0 && i > 0) send(q(s.slice(i + 1))); return null; } };
  u.document = { getElementById: function (id) { return realDoc && realDoc.getElementById ? realDoc.getElementById(id) : null; },
    createElement: function (tag) { const a = { href: '', download: '', click: function () { const s = String(a.href || '');
      if (s.indexOf('mailto:') === 0) { const i = s.indexOf('?'), m = q(i < 0 ? '' : s.slice(i + 1)); m.to = decodeURIComponent(i < 0 ? s.slice(7) : s.slice(7, i)); send(m); return; }
      if (realDoc && realDoc.createElement) { const r = realDoc.createElement(tag); r.href = a.href; if (a.download) r.download = a.download; r.click(); } } }; return a; } };
  u.toast = function (m) { say(String(m).replace(/^Opening email to /, 'Sending through the hub to ')); };
  return u;
}
module.exports = { kit: kit, kitFor: kitFor, longShiftLine: longShiftLine, signOffLine: signOffLine, hubMailUi: hubMailUi };
