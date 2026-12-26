'use strict';
const SHOP = require('./shop');
const DAY_MS = 86400000, HOUR_MS = 3600000;
/* @payroll — which twice-monthly period a moment falls in */
function periodOf(ref) {
  const d = new Date(ref), y = d.getFullYear(), m = d.getMonth(), day = d.getDate();
  if (day <= 15) return { start: new Date(y, m, 1, 0, 0, 0, 0).getTime(), end: new Date(y, m, 15, 23, 59, 59, 999).getTime(), label: (m + 1) + '-1 – ' + (m + 1) + '-15-' + String(y).slice(2) };
  const last = new Date(y, m + 1, 0).getDate();
  return { start: new Date(y, m, 16, 0, 0, 0, 0).getTime(), end: new Date(y, m, last, 23, 59, 59, 999).getTime(), label: (m + 1) + '-16 – ' + (m + 1) + '-' + last + '-' + String(y).slice(2) };
}
/* @payroll — a shift's time inside a period, cut at its edges */
function msIn(s, p, now) { if (s.voided) return 0; const a = Math.max(s.in, p.start), b = Math.min(s.out || now, p.end); return b > a ? b - a : 0; }
/* @payroll @render — hours to two decimals with an h */
function hrs(ms) { return (Math.round(ms / HOUR_MS * 100) / 100).toFixed(2) + 'h'; }
/* @employee @payroll — one person's pay periods, newest first */
function history(shifts, now) {
  const own = (shifts || []).filter(function (s) { return s && s.in > 0; }).slice().sort(function (a, b) { return a.in - b.in; }), byStart = Object.create(null), out = [];
  const at = function (ref) { const p = periodOf(ref); if (!byStart[p.start]) { byStart[p.start] = { start: p.start, end: p.end, label: p.label, ms: 0, shifts: [] }; out.push(byStart[p.start]); } return byStart[p.start]; };
  at(now);
  own.forEach(function (s) { at(s.in).shifts.push(s); let p = periodOf(s.in); const end = s.out || (s.voided ? s.in : now);
    while (p.start <= end) { const P = at(p.start); P.ms += msIn(s, P, now); p = periodOf(p.end + 1); } });
  return out.sort(function (a, b) { return b.start - a.start; });
}
const T = {
  en: { title: 'My time — every pay period', open: '📜 All my history · print · ask for a fix', waiting: 'fix request(s) waiting for payroll', pick: 'Pay periods', total: 'Total', none: 'No shifts in this period.', inn: 'In', outt: 'Out', hours: 'Hours', still: 'on the clock', voided: 'VOID — kept on record, never paid',
    edited: 'edited', manual: 'added by payroll', ask: '✏️ Ask to fix', asked: '⏳ fix asked', missed: '➕ I missed a shift', print: '🖨 Print this period', back: 'Close', reqs: '⏱ My time clock fix requests', noReqs: 'No fix requests yet.',
    stPending: '⏳ waiting for payroll', stApproved: '✅ approved — fixed', stDenied: '✖ denied', was: 'was', asks: 'asked for', addShift: 'add a missed shift', by: 'by',
    fixTitle: '✏️ Ask to fix this shift', addTitle: '➕ Ask to add a shift I missed', fixSub: 'Payroll sees this and makes the change with their own PIN. Your time does not change until they approve it.', now: 'Right now it reads',
    cin: 'Clock in should be', cout: 'Clock out should be', why: 'What happened?', whyPh: 'e.g. forgot to clock out · tablet was down · clocked in late but was here at 8', send: 'Send to payroll', cancel: 'Cancel',
    eWhy: 'Say what happened, so payroll can check it', eTimes: 'Enter both times', eOrder: 'The clock-out must be after the clock-in', eFuture: 'That time has not happened yet', eLong: 'A shift of 24 hours or less — ask payroll in person for anything longer',
    eSame: 'Those are the times it already has — nothing to fix', eWait: 'A fix for this shift is already waiting for payroll', sent: '⏱ Sent — payroll will see it. You will see the answer here.',
    rptTitle: 'Employee time report', rptPeriod: 'Pay period', rptPrinted: 'Printed', rptFoot: 'Your time as payroll holds it. A time that looks wrong: ask for a fix in the Employee Hub.', rptPend: 'fix waiting for payroll' },
  es: { title: 'Mi tiempo — todos los períodos de pago', open: '📜 Todo mi historial · imprimir · pedir corrección', waiting: 'solicitud(es) de corrección esperando a nómina', pick: 'Períodos de pago', total: 'Total', none: 'No hay turnos en este período.', inn: 'Entrada', outt: 'Salida', hours: 'Horas', still: 'trabajando', voided: 'ANULADO — queda en el registro, nunca se paga',
    edited: 'editado', manual: 'agregado por nómina', ask: '✏️ Pedir corrección', asked: '⏳ corrección pedida', missed: '➕ Olvidé marcar un turno', print: '🖨 Imprimir este período', back: 'Cerrar', reqs: '⏱ Mis solicitudes de corrección de tiempo', noReqs: 'Todavía no hay solicitudes.',
    stPending: '⏳ esperando a nómina', stApproved: '✅ aprobada — corregido', stDenied: '✖ negada', was: 'decía', asks: 'pidió', addShift: 'agregar un turno olvidado', by: 'por',
    fixTitle: '✏️ Pedir corrección de este turno', addTitle: '➕ Pedir agregar un turno que olvidé marcar', fixSub: 'Nómina lo verá y hará el cambio con su propio PIN. Tu tiempo no cambia hasta que lo aprueben.', now: 'Ahora dice',
    cin: 'La entrada debe ser', cout: 'La salida debe ser', why: '¿Qué pasó?', whyPh: 'ej. olvidé marcar salida · la tableta no funcionaba · marqué tarde pero llegué a las 8', send: 'Enviar a nómina', cancel: 'Cancelar',
    eWhy: 'Explica qué pasó, para que nómina lo revise', eTimes: 'Escribe las dos horas', eOrder: 'La salida debe ser después de la entrada', eFuture: 'Esa hora todavía no pasa', eLong: 'Un turno de 24 horas o menos — para algo más largo habla con nómina',
    eSame: 'Esas son las horas que ya tiene — no hay nada que corregir', eWait: 'Ya hay una corrección de este turno esperando a nómina', sent: '⏱ Enviado — nómina lo verá. La respuesta aparecerá aquí.',
    rptTitle: 'Reporte de tiempo del empleado', rptPeriod: 'Período de pago', rptPrinted: 'Impreso', rptFoot: 'Tu tiempo como lo tiene nómina. Si una hora parece mal, pide una corrección en el Portal del Empleado.', rptPend: 'corrección esperando a nómina' }
};
/* @employee — the words in the person's language */
function words(lang) { return T[lang === 'es' ? 'es' : 'en']; }
/* @render — html-safe text */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @render */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @render — a shift's day, as a person remembers it */
function shiftDay(ts, lang) { try { return new Date(ts).toLocaleDateString(lang === 'es' ? 'es' : [], { weekday: 'short', month: 'numeric', day: 'numeric' });     } catch (e) { return new Date(ts).toDateString(); } }
/* @render — a punch's time of day */
function shiftTime(ts, lang) { try { return new Date(ts).toLocaleTimeString(lang === 'es' ? 'es' : [], { hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } }
/* @render — a shift in one line */
function shiftLine(i, o, lang) { const W = words(lang); if (!i) return ''; return shiftDay(i, lang) + ' · ' + shiftTime(i, lang) + ' – ' + (o ? (new Date(o).toDateString() === new Date(i).toDateString() ? '' : shiftDay(o, lang) + ' ') + shiftTime(o, lang) : W.still); }
/* @input — a time as the date-time box's local text */
function boxTime(ts) { const d = new Date(ts), p2 = function (n) { return ('0' + n).slice(-2); }; return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
/* @employee @timeclock — the person's asks waiting on payroll, by the shift they name */
function waitingByShift(fixes) { const w = Object.create(null); (fixes || []).forEach(function (f) { if (f.status === 'pending' && f.shiftId) w[f.shiftId] = f; }); return w; }
/* @employee @timeclock — a shift that may be asked about */
function askable(s, fixes) { return !!(s && s.out && !s.voided && !waitingByShift(fixes)[s.id]); }
/* @employee @render — a fix request's status chip in the person's words */
function chip(st, W) { const c = st === 'approved' ? '#2f7a45' : st === 'denied' ? '#c0392b' : '#a86412'; return '<span style="color:' + c + ';font-weight:700">' + (st === 'approved' ? W.stApproved : st === 'denied' ? W.stDenied : W.stPending) + '</span>'; }
/* @employee @render — one fix request in one line */
function fixLine(f, lang) { const W = words(lang);
  return '<div style="margin:4px 0">' + (f.shiftId ? esc(W.was) + ' ' + esc(shiftLine(f.wasIn, f.wasOut, lang)) + ' → ' + esc(W.asks) + ' ' : esc(W.addShift) + ': ') + '<b>' + esc(shiftLine(f.in, f.out, lang)) + '</b> · ' + chip(f.status, W) +
    (f.decidedBy ? ' <span class="muted">' + esc(W.by) + ' ' + esc(f.decidedBy) + '</span>' : '') + '<br><span class="muted">' + esc(f.reason) + (f.note ? ' — ' + esc(f.note) : '') + '</span></div>'; }
/* @employee @render — the whole history */
function historyHTML(emp, shifts, fixes, o) {
  const opt = o || {}, lang = opt.lang, W = words(lang), now = opt.now || Date.now(), per = history(shifts, now), id = esc(emp.id), wait = waitingByShift(fixes);
  const sel = per.filter(function (p) { return p.start === opt.sel; })[0] || per[0];
  let h = '<h2 style="margin:0 0 6px">📜 ' + esc(W.title) + '</h2><div class="muted" style="margin-bottom:8px">' + esc(emp.name) + '</div>';
  h += '<div class="group">' + esc(W.pick) + '</div><div class="chips" style="max-height:120px;overflow:auto">' + per.map(function (p) {
    return '<button class="chip' + (p === sel ? ' on' : '') + '" onclick="empHistory(\'' + id + '\',' + p.start + ')">' + esc(p.label) + ' · ' + hrs(p.ms) + '</button>'; }).join('') + '</div>';
  h += '<table style="margin-top:10px;width:100%"><thead><tr><th>' + esc(W.inn) + '</th><th>' + esc(W.outt) + '</th><th class="num">' + esc(W.hours) + '</th><th></th></tr></thead><tbody>';
  h += sel.shifts.length ? sel.shifts.map(function (s) {
    const marks = s.voided ? ' <span class="warn">' + esc(W.voided) + '</span>' : (s.edited ? ' <span class="muted">✎ ' + esc(W.edited) + '</span>' : '') + (s.manual ? ' <span class="muted">' + esc(W.manual) + '</span>' : '');
    const act = wait[s.id] ? '<span class="muted">' + esc(W.asked) + '</span>' : askable(s, fixes) ? '<button class="plain" onclick="empFixAsk(\'' + id + '\',' + jsArg(s.id) + ')">' + esc(W.ask) + '</button>' : '';
    return '<tr' + (s.voided ? ' style="text-decoration:line-through;opacity:.6"' : '') + '><td>' + esc(shiftDay(s.in, lang)) + ' ' + esc(shiftTime(s.in, lang)) + '</td><td>' + (s.out ? esc(shiftTime(s.out, lang)) : s.voided ? '—' : '<b>' + esc(W.still) + '</b>') + '</td><td class="num">' + hrs(s.voided ? 0 : (s.out || now) - s.in) + '</td><td>' + marks + ' ' + act + '</td></tr>';
  }).join('') : '<tr><td colspan="4" class="muted">' + esc(W.none) + '</td></tr>';
  h += '</tbody><tfoot><tr><td colspan="2"><b>' + esc(W.total) + ' · ' + esc(sel.label) + '</b></td><td class="num"><b>' + hrs(sel.ms) + '</b></td><td></td></tr></tfoot></table>';
  h += '<div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button class="plain" onclick="empHistPrint(\'' + id + '\',' + sel.start + ')">' + esc(W.print) + '</button><button class="plain" onclick="empFixAsk(\'' + id + '\',\'\')">' + esc(W.missed) + '</button><button class="plain" onclick="closeModal()">' + esc(W.back) + '</button></div>';
  const mine = (fixes || []).slice().sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
  h += '<div class="group" style="margin-top:12px">' + esc(W.reqs) + '</div>' + (mine.length ? mine.slice(0, 12).map(function (f) { return fixLine(f, lang); }).join('') : '<div class="muted">' + esc(W.noReqs) + '</div>');
  return h;
}
/* @employee @render — the ask */
function fixFormHTML(emp, shift, o) {
  const opt = o || {}, lang = opt.lang, W = words(lang), now = opt.now || Date.now(), id = esc(emp.id), sid = shift ? esc(shift.id) : '';
  const d0 = new Date(now); d0.setHours(8, 0, 0, 0); const inV = shift ? boxTime(shift.in) : boxTime(d0.getTime() - DAY_MS), outV = shift ? boxTime(shift.out) : boxTime(d0.getTime() - DAY_MS + 8 * HOUR_MS);
  return '<h2 style="margin:0 0 4px">' + esc(shift ? W.fixTitle : W.addTitle) + '</h2><p class="muted" style="margin:0 0 8px">' + esc(W.fixSub) + '</p>' +
    (shift ? '<p>' + esc(W.now) + ': <b>' + esc(shiftLine(shift.in, shift.out, lang)) + '</b></p>' : '') +
    '<label>' + esc(W.cin) + '<input id="tfIn" type="datetime-local" value="' + inV + '"></label>' +
    '<label>' + esc(W.cout) + '<input id="tfOut" type="datetime-local" value="' + outV + '"></label>' +
    '<label>' + esc(W.why) + '<textarea id="tfWhy" rows="2" maxlength="300" placeholder="' + esc(W.whyPh) + '"></textarea></label>' +
    '<div class="row" style="gap:8px;margin-top:10px"><button class="go" onclick="empFixSend(\'' + id + '\',\'' + sid + '\')">' + esc(W.send) + '</button><button class="plain" onclick="empHistory(\'' + id + '\')">' + esc(W.cancel) + '</button></div>';
}
/* @employee @timeclock — why an ask cannot be sent */
function checkFix(shift, ni, no, reason, fixes, now, lang) {
  const W = words(lang);
  if (!ni || !no || isNaN(ni) || isNaN(no)) return W.eTimes; if (no <= ni) return W.eOrder; if (no > now + 5 * 60000) return W.eFuture; if (no - ni > DAY_MS) return W.eLong;
  if (!String(reason || '').trim()) return W.eWhy;
  if (shift && shift.in === ni && shift.out === no) return W.eSame;
  if (shift && waitingByShift(fixes)[shift.id]) return W.eWait;
  return null;
}
/* @employee @fact — the ask as a timefix.requested payload */
function fixPayload(id, empId, shift, ni, no, reason) {
  const p = { id: id, empId: empId, in: ni, out: no, reason: String(reason).trim().slice(0, 300) };
  if (shift) { p.shiftId = shift.id; p.wasIn = shift.in; if (shift.out) p.wasOut = shift.out; }
  return p;
}
/* @employee @print — one pay period as a page the person prints */
function reportHTML(emp, shifts, fixes, o) {
  const opt = o || {}, lang = opt.lang, W = words(lang), now = opt.now || Date.now(), per = history(shifts, now), wait = waitingByShift(fixes);
  const sel = per.filter(function (p) { return p.start === opt.sel; })[0] || per[0];
  const rows = sel.shifts.map(function (s) {
    return '<tr' + (s.voided ? ' class="void"' : '') + '><td>' + esc(shiftDay(s.in, lang)) + '</td><td>' + esc(shiftTime(s.in, lang)) + '</td><td>' + (s.out ? esc((new Date(s.out).toDateString() === new Date(s.in).toDateString() ? '' : shiftDay(s.out, lang) + ' ') + shiftTime(s.out, lang)) : s.voided ? '—' : esc(W.still)) + '</td><td class="r">' + hrs(s.voided ? 0 : (s.out || now) - s.in) + '</td><td>' +
      [s.voided ? W.voided : '', s.edited ? W.edited : '', s.manual ? W.manual : '', wait[s.id] ? W.rptPend : ''].filter(Boolean).map(esc).join(' · ') + '</td></tr>'; }).join('');
  return '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(W.rptTitle + ' — ' + emp.name + ' — ' + sel.label) + '</title><style>body{font:13px Arial,Helvetica,sans-serif;margin:24px;color:#111;background:#fff}h1{font-size:18px;margin:0 0 2px}.sub{color:#333;margin:0 0 12px}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #ccc;padding:5px 6px;text-align:left}.r{text-align:right}tfoot td{font-weight:800;border-top:2px solid #000}.void td{text-decoration:line-through;color:#777}.foot{margin-top:14px;color:#444;font-size:12px}</style></head><body>' +
    '<h1>'+SHOP.NAME+' — ' + esc(W.rptTitle) + '</h1><div class="sub"><b>' + esc(emp.name) + '</b> · ' + esc(W.rptPeriod) + ' ' + esc(sel.label) + ' · ' + esc(W.rptPrinted) + ' ' + esc(new Date(now).toLocaleString(lang === 'es' ? 'es' : [])) + '</div>' +
    '<table><thead><tr><th></th><th>' + esc(W.inn) + '</th><th>' + esc(W.outt) + '</th><th class="r">' + esc(W.hours) + '</th><th></th></tr></thead><tbody>' + (rows || '<tr><td colspan="5">' + esc(W.none) + '</td></tr>') + '</tbody>' +
    '<tfoot><tr><td colspan="3">' + esc(W.total) + '</td><td class="r">' + hrs(sel.ms) + '</td><td></td></tr></tfoot></table><div class="foot">' + esc(W.rptFoot) + '</div></body></html>';
}
/* @payroll @render — the payroll desk's list */
function queueHTML(pending, o) {
  const opt = o || {}, nameOf = opt.nameOf || function (id) { return id; }, nowOf = opt.shiftNow || function () { return null; };
  if (!pending.length) return '';
  return '<div class="card"><h2 style="margin:0 0 6px">⏱ Time clock fix requests · ' + pending.length + '</h2><p class="muted" style="margin:0 0 8px">Asked by the employee from the Employee Hub. Approving makes the payroll edit with your PIN (they sign off at their next clock-in, as for any payroll edit); denying changes nothing and asks you why, so they can see it.</p>' +
    pending.slice().sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); }).map(function (f) {
      const cur = f.shiftId ? nowOf(f.shiftId) : null, gone = f.shiftId && (!cur || cur.voided);
      return '<div style="border-top:1px solid var(--line,#ccd);padding:8px 0"><b>' + esc(nameOf(f.empId)) + '</b> <span class="muted">asked ' + esc(new Date(f.ts).toLocaleString([], { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + '</span><br>' +
        (f.shiftId ? 'Shift now: ' + (cur ? esc(shiftLine(cur.in, cur.out)) + (cur.voided ? ' <span class="warn">(voided)</span>' : '') : '<span class="warn">no longer on file</span>') + '<br>Asks for: <b>' + esc(shiftLine(f.in, f.out)) + '</b>' : 'Missed shift — add: <b>' + esc(shiftLine(f.in, f.out)) + '</b>') +
        ' <span class="muted">(' + hrs(f.out - f.in) + ')</span><br><span class="muted">“' + esc(f.reason) + '”</span>' +
        '<div class="row" style="gap:8px;margin-top:6px">' + (gone ? '' : '<button class="go" data-act="adm-fix" data-ok="1" data-id="' + esc(f.id) + '">✅ Approve and fix it</button><button class="plain" data-act="adm-fixas" data-id="' + esc(f.id) + '">✏️ Approve with other times</button>'  ) + '<button class="plain" data-act="adm-fix" data-ok="0" data-id="' + esc(f.id) + '">✖ Deny</button></div></div>';
    }).join('') + '</div>';
}
module.exports = { periodOf: periodOf, msIn: msIn, hrs: hrs, history: history, words: words, shiftLine: shiftLine, boxTime: boxTime, askable: askable, waitingByShift: waitingByShift,
  historyHTML: historyHTML, fixFormHTML: fixFormHTML, checkFix: checkFix, fixPayload: fixPayload, reportHTML: reportHTML, queueHTML: queueHTML };
