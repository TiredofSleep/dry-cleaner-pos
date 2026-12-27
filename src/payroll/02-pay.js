/* @payroll @timeclock @money — pay rates, the printed payroll, and long shifts (src/payroll/02-pay.js) */
/* @render — the Cancel footer, the twin of rowClose */
function rowCancel(label){ return '<div class="row end"><button class="back" onclick="closeModal()">'+(label||'Cancel')+'</button></div>'; }
/* @storage @payroll — the pay run for a period as a spreadsheet file */
function exportPayroll(ref){ const p=payPeriodOf(ref), sc=env.storeCol; let csv='Employee,Dept/Store,Rate,Regular,Overtime,Holiday,Vacation,Total Hours,Gross Pay,Period'+(sc?',Store':'')+'\n'; DB.employees.filter(e=>onPay(e,p)).forEach(e=>{ const r=payrollRow(e.id,p); csv+=['"'+e.name+'"','"'+(e.dept||e.role||'')+'"',r.mix?'"'+rowRate(r).replace(/\$/g,'')+'"':r.rate.toFixed(2),r.reg.toFixed(2),r.ot.toFixed(2),r.holiday.toFixed(2),r.vac.toFixed(2),r.total.toFixed(2),r.gross.toFixed(2),'"'+p.label+'"'].concat(sc?['"'+String(sc(e.id,p)||'').replace(/"/g,'')+'"']:[]).join(',')+'\n'; });     const a=document.createElement('a'); a.href='data:text/csv,'+encodeURIComponent(csv); a.download=STORES.slug+'-payroll.csv'; a.click(); }
/* @email @payroll — the pay run for a period as plain text for the accountant's e-mail */
function emailPayrollText(ref){ const p=payPeriodOf(ref); const L=[SHOP.NAME+' — Payroll','Pay period: '+payrollRange(p),'']; let tReg=0,tOt=0,tHol=0,tVac=0,tH=0,tPay=0;
  const mix=[]; DB.employees.filter(e=>onPay(e,p)).forEach(e=>{ const r=payrollRow(e.id,p); if(r.mix) mix.push(rowStory(e.name,r).trim()); tReg+=r.reg;tOt+=r.ot;tHol+=r.holiday;tVac+=r.vac;tH+=r.total;tPay+=r.gross;
    L.push(e.name+' ('+(e.dept||e.role||'')+') — '+(r.mix?rowRate(r):'$'+r.rate.toFixed(2))+'/hr · Reg '+r.reg.toFixed(2)+' · OT '+r.ot.toFixed(2)+(r.payout>0?' (incl '+r.payout.toFixed(2)+' vac payout)':'')+' · Hol '+r.holiday.toFixed(2)+' · Vac '+r.vac.toFixed(2)+' · Total '+r.total.toFixed(2)+'h · GROSS $'+r.gross.toFixed(2)); });
  L.push(''); L.push('TOTALS — Reg '+tReg.toFixed(2)+' · OT '+tOt.toFixed(2)+' · Hol '+tHol.toFixed(2)+' · Vac '+tVac.toFixed(2)+' · Hours '+tH.toFixed(2)+' · GROSS $'+tPay.toFixed(2));
  if(mix.length){ L.push(''); L.push('Two pay rates in this period: '+MIX_WORDS); mix.forEach(function(x){ L.push(x); }); }
  if(neverOut(p).length){ L.push(''); L.push(neverOutWords(p)); }
  L.push(''); L.push('(OT = over 40/week + any year-end vacation payout at 1.5x. Holiday/vacation paid at regular rate. Formatted sheet attached as PDF if included.)'); L.push('— '+SHOP.NAME+' POS');
  return L.join('\n');
}
/* @email @payroll — the e-mail-the-accountant box */
function emailPayroll(ref){ const p=payPeriodOf(ref); const to=S().accountantEmail||SHOP.ACCOUNTANT_EMAIL; const subj=SHOP.NAME+' Payroll — '+payrollRange(p); const body=emailPayrollText(ref);
  modal('<h2>📧 Email payroll to the accountant</h2>'+
    '<label>To</label><input id="acctTo" value="'+esc(to)+'" onchange="S().accountantEmail=this.value.trim();S()._t=hlcNow();saveDB()">'+
    '<label>CC (me)</label><input id="acctCc" value="'+esc(S().payrollCc||S().senderEmail||'')+'" placeholder="your email" onchange="S().payrollCc=this.value.trim();S()._t=hlcNow();saveDB()">'+
    '<label>Subject</label><input id="acctSubj" value="'+esc(subj)+'">'+
    '<label>Message</label><textarea id="acctBody" style="min-height:190px;font-family:monospace;font-size:12px">'+esc(body)+'</textarea>'+
    '<p class="help">To attach the formatted sheet, click <b>Print / Save PDF</b> first, then send and attach the PDF.</p>'+
    '<div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:10px"><button class="back" onclick="payrollPDF('+ref+')">🖨 Print / Save PDF</button>'+
    '<span><button class="btn green" onclick="emailPayrollSend(\'gmail\')">📧 Open in Gmail</button> <button class="btn" onclick="emailPayrollSend(\'mailto\')">✉ Mail app</button></span></div>'+
    rowCancel('Close')); }
/* @email @payroll — open the payroll e-mail in Gmail or the mail app, and log it */
function emailPayrollSend(how){ const to=(val('acctTo')||'').trim(), cc=(val('acctCc')||'').trim(), su=val('acctSubj'), bo=val('acctBody'); if(!to){ toast('Enter the accountant email'); return; }
  if(how==='gmail'){ window.open('https://mail.google.com/mail/?view=cm&fs=1&to='+encodeURIComponent(to)+(cc?'&cc='+encodeURIComponent(cc):'')+'&su='+encodeURIComponent(su)+'&body='+encodeURIComponent(bo),'_blank'); }
  else { const a=document.createElement('a'); a.href='mailto:'+encodeURIComponent(to)+'?'+(cc?'cc='+encodeURIComponent(cc)+'&':'')+'subject='+encodeURIComponent(su)+'&body='+encodeURIComponent(bo); a.click(); }
  logEvent('Payroll emailed','to '+to+(cc?' cc '+cc:'')+' ('+how+')'); toast('Opening email to '+to+(cc?' (cc '+cc+')':'')); }
/* @payroll @timeclock @log — set a person's vacation hours used for a period */
function setVacUsed(empId,ref,v){ if(!can('employees')){ denyMsg(); return; } const p=payPeriodOf(ref); const emp=DB.employees.find(e=>e.id===empId); if(!emp){ toast('No such employee'); return; } v=(v==null?'':String(v).trim());
  emp.vacUsed=emp.vacUsed||{}; const k=String(p.start);
  if(v===''||Number(v)===0){ delete emp.vacUsed[k]; } else { emp.vacUsed[k]=Math.max(0,Math.round((Number(v)||0)*100)/100); }
  if(DB.payVac) delete DB.payVac[vacKey(empId,p)];
  emp._t=hlcNow();
  logEvent('PAYROLL EDIT','Vacation used set to '+((emp.vacUsed[k])||0)+'h for '+emp.name+' ('+p.label+') · by '+(empName()||'—')); saveDB(); go('admin',{tab:'payroll',ppRef:ref}); }
  return { weekStart: weekStart  , setVacUsed: setVacUsed, adminPayroll: adminPayroll, payrollBody: payrollBody, payrollRow: payrollRow, onPay: onPay, holidayAuto: holidayAuto, holidaysIn: holidaysInRange  , payPeriodOf: payPeriodOf, periodRegOT: periodRegOT, payrollRange: payrollRange, holidaysInRange: holidaysInRange, vacBalance: vacBalance, pendingTimeAcks: pendingTimeAcks, timeAckSentence: timeAckSentence, openClock: openClock, isGone: isGone, isStaleOpen: isStaleOpen, TC_EPOCH: TC_EPOCH, exportPayroll: exportPayroll, emailPayrollText: emailPayrollText, emailPayroll: emailPayroll, emailPayrollSend: emailPayrollSend };
}
const SHOP = require('./shop');
const STORES = require('./stores');
const MIX_WORDS = 'Each shift is paid at the rate of the day it began. Overtime in a week with two rates is paid at one and a half times that week\'s average rate.';
/* @payroll @clock */
function dayStart(iso) { const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(String(iso || '')); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d.getTime() : null; }
/* @payroll @clock */
function shopDateOf(t) { return new Date(t).toLocaleDateString('en-CA', { timeZone: SHOP.TIMEZONE }); }
/* @payroll @employee @money */
function addRate(list, rate, from) {
  const keep = (list || []).filter(function (x) { return x.from == null || (from != null && x.from < from); });
  if (from == null || !keep.some(function (x) { return Number(x.rate) > 0; })) return [{ rate: rate, from: null }];
  if (Number(keep[keep.length - 1].rate) === rate) return keep;
  return keep.concat([{ rate: rate, from: from }]);
}
/* @payroll @employee @money */
function rateDays(e) {
  const L = (e && e.rates) || null; if (!L || !L.length) return [{ rate: Number(e && e.rate) || 0, from: null }];
  return L.reduce(function (a, x, i) { return addRate(a, Number(x.rate) || 0, i === 0 ? null : x.from || shopDateOf(x.at || 0)); }, []);
}
/* @payroll @employee @money */
function rateOn(e, ts) { if (!(e && e.rates)) return Number(e && e.rate) || 0; const L = rateDays(e); let r = L[0].rate; L.forEach(function (x) { if (x.from != null && ts >= dayStart(x.from)) r = x.rate; }); return r; }
const nthDay = function (y, month, weekday, n) { const d = new Date(y, month, 1); d.setDate(1 + ((weekday - d.getDay() + 7) % 7) + (n - 1) * 7); return d; };
const PAID_DAYS = [['newyear', "New Year's Day", function (y) { return new Date(y, 0, 1); }], ['memorial', 'Memorial Day', function (y) { const d = new Date(y, 4, 31); d.setDate(31 - (d.getDay() + 6) % 7); return d; }], ['july4', 'July 4th', function (y) { return new Date(y, 6, 4); }],
  ['labor', 'Labor Day', function (y) { return nthDay(y, 8, 1, 1); }], ['thanks', 'Thanksgiving', function (y) { return nthDay(y, 10, 4, 4); }], ['thanksfri', 'The Friday after Thanksgiving', function (y) { const d = nthDay(y, 10, 4, 4); d.setDate(d.getDate() + 1); return d; }],
  ['xmaseve', 'Christmas Eve', function (y) { return new Date(y, 11, 24); }], ['xmas', 'Christmas', function (y) { return new Date(y, 11, 25); }], ['nyeve', "New Year's Eve", function (y) { return new Date(y, 11, 31); }]];
const PAID_FIVE = ['newyear', 'july4', 'labor', 'thanks', 'xmas'];
/* @payroll @settings */
function payRuleAt(rules, ts) { let r = null; (rules || []).forEach(function (x) { const s = dayStart(x.from); if (s != null && ts >= s) r = x; }); return r || { from: null, over: SHOP.HOLIDAY_PAY_OVER, cap: 8, days: PAID_FIVE, own: [] }; }
/* @payroll @settings */
function ruledHolidays(rules, base, start, end) {
  const out = []; for (let y = new Date(start).getFullYear(); y <= new Date(end).getFullYear(); y++) [null].concat(rules).forEach(function (R) {
    const list = !R ? base(y) : PAID_DAYS.filter(function (d) { return (R.days || []).indexOf(d[0]) >= 0; }).map(function (d) { return { name: d[1], d: d[2](y) }; }).concat((R.own || []).map(function (o) { const iso = o.date.length === 5 ? y + '-' + o.date : o.date, t = dayStart(iso); return { name: o.name || 'Holiday', d: new Date(t == null || iso.slice(0, 4) !== String(y) ? NaN : t) }; }));
    list.forEach(function (h) { const t = h.d.getTime(), at = payRuleAt(rules, t); if (t >= start && t <= end && (R ? at === R : at.from == null) && !out.some(function (x) { return x.ts === t; })) out.push({ name: h.name, ts: t }); }); });
  return out.sort(function (a, b) { return a.ts - b.ts; });
}
/* @payroll @settings */
function vacPaidIn(byYear, year) { let on = SHOP.VACATION_PAID_OUT; Object.keys(byYear || {}).sort().forEach(function (y) { if (Number(y) <= Number(year)) on = byYear[y]; }); return on; }
/* @payroll @settings @render */
function payRuleWords(r) {
  if (r.over === false) return 'is not paid by itself.';
  const n = (r.days || []).length + (r.own || []).length;
  return 'auto-fills on ' + (n === 1 ? 'the 1 paid holiday' : 'the ' + n + ' paid holidays') + ' (avg of prior 2 weeks, capped at ' + r.cap + 'h per holiday' + (r.over > 0 ? '; only employees over $' + r.over + '/hr' : '') + ').';
}
const byId = function (a, b) { const x = String(a && a.id), y = String(b && b.id); return x < y ? -1 : (x > y ? 1 : 0); };
/* @payroll @employee @port */
function v1Emp(e) { const x = { id: e.id, name: e.name, role: e.role, active: e.active, rate: e.rate || 0, dept: e.dept || '', vacAnnual: e.vacAnnual || 0, vacUsed: JSON.parse(JSON.stringify(e.vacUsed || {})), perms: e.perms || {} }; if (e.rates) x.rates = e.rates; if (e.holUsed) x.holUsed = e.holUsed;   return x; }
/* @timeclock @payroll @port */
function v1Timeclock(punches, tc) {
  const out = ((punches && punches.rows) || []).map(function (r) {
    const x = { id: r.rowId, empId: r.empId, in: r.in, out: r.out == null ? null : r.out };
    ['voided', 'edited', 'manual'].forEach(function (k) { if (r[k]) x[k] = true; }); ['voidBy', 'voidAt', 'editBy', 'editAt'].forEach(function (k) { if (r[k] != null) x[k] = r[k]; });
    return x;
  });
  ((tc && tc.shifts) || []).forEach(function (s) { const x = { id: s.id, empId: s.empId, in: s.in, out: s.out == null ? null : s.out }; if (s.voided) x.voided = true; if (s.edits && s.edits.length) x.edited = true; out.push(x); });
  return out.sort(byId);
}
/* @timeclock @payroll @port — the time-change sign-offs owed */
function v1Acks(punches, own) {
  return ((punches && punches.acks) || []).map(function (a) { const x = Object.assign({ id: a.ackId }, a); delete x.ackId; delete x.src; return x; }).concat((own || []).map(function (a) { return Object.assign({}, a); })).sort(byId);
}
/* @payroll @timeclock @port */
function kitFor(staff, tc, punches, ref, canFn, ownAcks, ui) {
  const st = { params: { tab: 'payroll' } }; if (ref != null) st.params.ppRef = ref; const u = ui || {};
  const settings = { accountantEmail: u.accountantEmail || '', payrollCc: u.payrollCc || '' };
  const emps = ((staff && staff.employees) || []).map(v1Emp).sort(byId), payVac = JSON.parse(JSON.stringify((punches && punches.payVac) || {})), vacWas = Object.create(null);
  emps.forEach(function (e) { vacWas[e.id] = JSON.stringify(e.vacUsed || {}); });
  const vacSave = function () { const facts = [], before = (punches && punches.payVac) || {};
    emps.forEach(function (e) { const vu = e.vacUsed || {};
      Object.keys(before).forEach(function (key) { const bar = key.lastIndexOf('|'), pk = key.slice(bar + 1); if (key.slice(0, bar) === e.id && !(key in payVac) && vu[pk] == null) vu[pk] = 0; });
      e.vacUsed = vu; const now = JSON.stringify(vu); if (now !== vacWas[e.id]) { facts.push({ type: 'employee.set', key: e.id, payload: { empId: e.id, set: { vacUsed: JSON.parse(now) } } }); vacWas[e.id] = now; } });
    if (facts.length && u.onSave) u.onSave(facts); };
  const k = kit({ DB: { employees: emps, timeclock: v1Timeclock(punches, tc), timeAcks: v1Acks(punches, ownAcks), payVac: payVac }, state: st, can: canFn,
    storeCol: u.storeCol  , payRules: u.payRules || null  , vacPaid: u.vacPaid || null  , S: function () { return settings; }, modal: u.modal, toast: u.toast, window: u.window, document: u.document, logEvent: u.logEvent, saveDB: vacSave, denyMsg: u.denyMsg, empName: u.empName, go: u.go,
    val: function (id) { const e = u.document && u.document.getElementById ? u.document.getElementById(id) : null; return e ? e.value : ''; } });
  k.setPeriod = function (r) { st.params = { tab: 'payroll' }; if (r != null) st.params.ppRef = r; };
  return k;
}
/* @timeclock @payroll */
function clockEditCheck(ni, no, now) {
  if (!ni) return 'Enter a clock-in time';
  if (no && no < ni) return 'Clock-out is before clock-in';
  const fut = now + 2 * 3600000;
  if (ni > fut || (no && no > fut)) return 'That time is in the future — check the date';
  return null;
}
/* @timeclock — a shift over 24 hours, which the station asks about before it saves */
function longShift(ni, no) { return !!(no && (no - ni) > 24 * 3600000); }
/* @timeclock @render — a shift as "in → out" */
function shiftWords(i, o) { return new Date(i).toLocaleString() + ' → ' + (o ? new Date(o).toLocaleString() : 'open'); }
/* @timeclock @payroll — the sign-off a time change owes the employee */
function ackFor(kind, empId, editor, was, now, times, at, ackId) {
  const pd = times ? (+times.inNow || +times.inWas || 0) : 0; if (pd && pd < Date.parse('2026-09-01T00:00:00-05:00')) return null;
  const a = { ackId: ackId, empId: empId, kind: kind, byId: (editor && editor.id) || '', byName: (editor && editor.name) || '—', at: at, was: String(was || '').slice(0, 200), now: String(now || '').slice(0, 200), ackedBy: null, ackedAt: null };
  if (times) { a.inWas = times.inWas || null; a.outWas = times.outWas || null; a.inNow = times.inNow || null; a.outNow = times.outNow || null; }
  if (a.byId && a.byId === empId) { a.ackedBy = a.byName; a.ackedAt = at; a.self = true; }
  return a;
}
/* @timeclock @payroll — every sign-off still owed, marked signed by the employee at that moment, as new copies */
function signed(acks, name, at) { return acks.map(function (a) { const x = Object.assign({}, a); x.ackId = a.ackId || a.id; delete x.id; x.ackedBy = name; x.ackedAt = at; return x; }); }
/* @payroll @money @store — whole units */
function cutWhole(total, keys, w, fallback) {
  const out = {}; keys.forEach(function (k) { out[k] = 0; });
  const W = keys.reduce(function (s, k) { return s + Math.max(0, w[k] || 0); }, 0);
  if (!total) return out;
  if (!(W > 0)) { out[fallback] = (out[fallback] || 0) + total; return out; }
  const sign = total < 0 ? -1 : 1, T = Math.abs(total), rem = []; let used = 0;
  keys.forEach(function (k, i) { const x = T * Math.max(0, w[k] || 0) / W, f = Math.floor(x); out[k] = f; used += f; rem.push({ k: k, r: x - f, i: i }); });
  rem.sort(function (a, b) { return b.r - a.r || a.i - b.i; });
  for (let j = 0; j < T - used; j++) out[rem[j % rem.length].k]++;
  if (sign < 0) keys.forEach(function (k) { out[k] = -out[k]; });
  return out;
}
/* @payroll @report */
function payPieces(k, p) { const out = []; let t = p.start; while (t <= p.end && out.length < 400) { const P = k.payPeriodOf(t); out.push({ start: Math.max(P.start, p.start), end: Math.min(P.end, p.end) }); t = P.end + 1; } return out; }
/* @payroll @report @money */
function grossFor(k, empId, p) { return Math.round(payPieces(k, p).reduce(function (s, q) { return s + (Number(k.payrollRow(empId, q).gross) || 0); }, 0) * 100) / 100; }
/* @payroll @timeclock @store @report */
function laborByStore(staff, tc, punches, p, storeOf, mainAt, storeIds, payRules, vacPaid) {
  const k = kitFor(staff, tc, punches, p.start, function () { return false; }, null, { payRules: payRules, vacPaid: vacPaid }), clock = v1Timeclock(punches, tc), now = Date.now();
  const key = function (s, plant) { return (s ? String(s) : '') + (s && plant ? '|plant' : ''); };
  const byKey = Object.create(null), total = { hours: 0, cents: 0 }, people = [], pieces = payPieces(k, p);
  ((staff && staff.employees) || []).forEach(function (e) {
    const acc = Object.create(null), lost = {}; let hT = 0, cT = 0;
    pieces.forEach(function (q) {
      const r = k.payrollRow(e.id, q), wk = Object.create(null);
      clock.forEach(function (x) { if (x.empId !== e.id || x.voided) return; const a = Math.max(x.in, q.start), b = Math.min(x.out || (e.active === false ? x.in : now)  , q.end); if (!(b > a)) return;
        const st = storeOf(x) || {}, w = k.weekStart(x.in); (wk[w] = wk[w] || []).push({ in: x.in, id: String(x.id), hrs: (b - a) / 3600000, key: key(st.store, st.plant) }); });
      const reg = Object.create(null), ot = Object.create(null), earned = Object.create(null);
      Object.keys(wk).forEach(function (w) { let run = 0;
        wk[w].sort(function (a, b) { return a.in - b.in || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); }).forEach(function (s) { const rp = Math.max(0, Math.min(s.hrs, 40 - run)); reg[s.key] = (reg[s.key] || 0) + rp; ot[s.key] = (ot[s.key] || 0) + (s.hrs - rp); if (r.mix) earned[s.key] = (earned[s.key] || 0) + s.hrs * rateOn(e, s.in) + (s.hrs - rp) * (r.mix.avg[w] || 0) / 2; run += s.hrs; }); });
      const main = key(mainAt(e, k.payPeriodOf(q.start).end) || '', false),     keys = Object.keys(reg).concat(Object.keys(ot), [main]).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort();
      const wH = Object.create(null), wC = Object.create(null), rate = Number(r.rate) || 0, side = (Number(r.holiday) || 0) + (Number(r.vac) || 0), pay = Number(r.payout) || 0;
      keys.forEach(function (x) { wH[x] = (reg[x] || 0) + (ot[x] || 0) + (x === main ? side + pay : 0); wC[x] = r.mix ? (earned[x] || 0) + (x === main ? r.mix.side + r.mix.paid : 0) : rate * ((reg[x] || 0) + 1.5 * (ot[x] || 0)) + (x === main ? rate * side + rate * 1.5 * pay : 0); });
      const qH = Math.round((Number(r.total) || 0) * 100), qC = Math.round((Number(r.gross) || 0) * 100), hs = cutWhole(qH, keys, wH, main), cs = cutWhole(qC, keys, wC, main);
      keys.forEach(function (x) { if (!hs[x] && !cs[x]) return; const b = acc[x] || (acc[x] = { hours: 0, cents: 0 }); b.hours += hs[x]; b.cents += cs[x]; });
      if (reg[''] || ot['']) lost.shifts = true;
      if (!main && side + pay > 0) lost.side = true;
      hT += qH; cT += qC;
    });
    const parts = Object.keys(acc).sort().map(function (x) { const bar = x.indexOf('|'); return { store: bar < 0 ? x : x.slice(0, bar), plant: bar >= 0, hours: acc[x].hours, cents: acc[x].cents }; });
    parts.forEach(function (q) { const kk = key(q.store, q.plant), b = byKey[kk] || (byKey[kk] = { hours: 0, cents: 0 }); b.hours += q.hours; b.cents += q.cents; });
    total.hours += hT; total.cents += cT;
    if (hT || cT) { const row = { empId: e.id, name: e.name || '', hours: hT, cents: cT, parts: parts }; if (parts.some(function (q) { return !q.store && (q.hours || q.cents); })) row.lost = lost; people.push(row); }
  });
  const seen = Object.keys(byKey).map(function (x) { const bar = x.indexOf('|'); return bar < 0 ? x : x.slice(0, bar); }).filter(function (x) { return x; });
  const order = (storeIds || []).map(String).filter(function (x) { return seen.indexOf(x) >= 0; }).concat(seen.filter(function (x, i, a) { return a.indexOf(x) === i && (storeIds || []).map(String).indexOf(x) < 0; }).sort());
  const stores = order.filter(function (x, i, a) { return a.indexOf(x) === i; }).map(function (sid) { const a = byKey[sid] || { hours: 0, cents: 0 }, pl = byKey[sid + '|plant'] || { hours: 0, cents: 0 };
    return { store: sid, hours: a.hours + pl.hours, cents: a.cents + pl.cents, plantHours: pl.hours, plantCents: pl.cents }; });
  return { stores: stores, none: byKey[''] ? { hours: byKey[''].hours, cents: byKey[''].cents } : { hours: 0, cents: 0 }, total: total, people: people };
}
module.exports = { grossFor: grossFor, addRate: addRate, rateDays: rateDays, rateOn: rateOn, dayStart: dayStart, shopDateOf: shopDateOf, PAID_DAYS: PAID_DAYS, payRuleAt: payRuleAt, payRuleWords: payRuleWords, vacPaidIn: vacPaidIn,
  laborByStore: laborByStore, cutWhole: cutWhole, kit: kit, kitFor: kitFor, v1Emp: v1Emp, v1Timeclock: v1Timeclock, v1Acks: v1Acks, clockEditCheck: clockEditCheck, longShift: longShift, shiftWords: shiftWords, ackFor: ackFor, signed: signed };

