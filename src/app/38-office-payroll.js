/* @payroll @timeclock @report — the office: payroll, time entries, and labor by store (src/app/38-office-payroll.js) */
  /* @payroll @email @switch */
  window.emailPayrollSend = function (how) { var v = views(); V2.payroll.kitFor(v.staff, v.clock, logFold('punches'), null, function (r) { return admCan(v, r); }, null, V2.stafftime.hubMailUi(payUi(v), hubPost)).emailPayrollSend(how); };
  /* @payroll @print */
  window.payrollPDF = function () { admPayPrint(views()); };
  /* @payroll @render — the Payroll page */
  function admPayroll(v) {
    var ref = adm.ppRef || Date.now(), k = payrollKit(v, ref), p = k.payPeriodOf(ref), html = k.adminPayroll();
    var cut = html.indexOf('<div class="panel"'); if (cut > 0) html = html.slice(cut);
    html = html.replace(/<button class="back" onclick="payrollEmp\('([^']+)',[^)]*\)">entries<\/button>/g, function (m, id) { return admCan(v, 'employees') ? '<keepbtn class="back" data-act="adm-edit" data-kind="emp" data-id="' + esc(id) + '">✏ Rate &amp; details</button>' : m; });    
    html = html.replace(/<button class="back" onclick="payrollHol\('([^']+)',([0-9]+)\)">✏<\/button>/g, function (m, id, r) { return '<keepbtn class="back" title="Correct the holiday hours" data-act="adm-hol" data-id="' + esc(id) + '" data-ref="' + esc(r) + '">✏</button>'; });
    html = html.replace(/onchange="setVacUsed\(/g, 'data-keep-onchange="setVacUsed(');
    html = html.replace(/<button ([^>]*)onclick="(exportPayroll|emailPayroll)\(/g, '<keepbtn $1data-keep-onclick="$2(');
    html = html.replace(/<button[^>]*>[\s\S]*?<\/button>/g, '').replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/gi, '').replace(/data-keep-onchange="/g, 'onchange="');
    html = html.replace(/<keepbtn /g, '<button ').replace(/data-keep-onclick="/g, 'onclick="');
    return '<div class="card"><div class="row between"><h2 style="margin:0">Payroll · ' + esc(p.label) + '</h2><div class="chips"><button class="chip" data-act="adm-pp" data-to="' + (p.start - 1) + '">‹ Earlier</button><button class="chip" data-act="adm-pp" data-to="now">This period</button><button class="chip" data-act="adm-pp" data-to="' + (p.end + 1000) + '">Later ›</button><button class="chip" data-act="adm-payprint">Print the payroll</button>' + (admCan(v, 'employees') ? '<button class="chip" data-act="adm-new" data-kind="emp">➕ Add employee</button>' : '') + '</div></div>' +
      '<p class="muted" style="margin-top:8px">The shop\'s own payroll code, over ' + (V2.shop.SWITCHED ? 'the time clock history copied in at the ' + V2.shop.SWITCHED + ' switch and every shift since' : 'every shift') + '.</p></div>' +
      '<div class="card v1rep">' + html + '</div>' + admEntries(v, p);
  }
  /* @payroll @timeclock */
  function dtLocal(ts) { var d = new Date(ts), p2 = function (n) { return ('0' + n).slice(-2); }; return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  /* @payroll @timeclock */
  function fromLocal(s) { if (!s) return null; var t = new Date(String(s)).getTime(); return isNaN(t) ? null : t; }
  /* @payroll @timeclock */
  function entriesOf(v, empId, p) {
    var pf = logFold('punches'), now = Date.now(), gone = (V2.employees.emp(v.staff, empId) || {}).active === false;
    return V2.payroll.v1Timeclock(pf, v.clock).filter(function (x) { return x.empId === empId && (x.out || (x.voided || gone ? x.in : now)) >= p.start && x.in <= p.end; })
      .sort(function (a, b) { return a.in - b.in; }).map(function (x) { x.v1 = pf.rowById.has(x.id); return x; });
  }
  /* @payroll @timeclock @render — Time entries */
  function admEntries(v, p) {
    var here = {}, nowT = Date.now(), off = {}; v.staff.employees.forEach(function (e) { if (e.active === false) off[e.id] = 1; });     V2.payroll.v1Timeclock(logFold('punches'), v.clock).forEach(function (x) { if ((x.out || (x.voided || off[x.empId] ? x.in : nowT)) >= p.start && x.in <= p.end) here[x.empId] = 1; });
    var emps = v.staff.employees.filter(function (e) { return e.active !== false || here[e.id]; }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
    var sel = emps.some(function (e) { return e.id === adm.ppEmp; }) ? adm.ppEmp : null;
    var h = '<div class="card"><h2>Time entries</h2><div class="chips">' + emps.map(function (e) { return '<button class="chip' + (sel === e.id ? ' on' : '') + '" data-act="adm-ppemp" data-id="' + esc(e.id) + '">' + esc(e.name) + (e.active === false ? ' <span class="muted">no longer active</span>' : '') + '</button>'; }).join('') + '</div>';
    if (!sel) return h + '<p class="muted" style="margin-top:8px">Pick a person to see their shifts this period.</p></div>';
    var list = entriesOf(v, sel, p), canPay = admCan(v, 'payroll'), ed = adm.ppEdit, x = ed && ed.id ? list.filter(function (e) { return e.id === ed.id; })[0] : null;
    var sob = staffKit(v, { me: adm.emp, can: function (r) { return admCan(v, r); } }).signOffBanner(V2.employees.emp(v.staff, sel), sel); if (sob) h += '<div class="v1rep" style="margin-top:8px">' + sob + '</div>';
    if (ed && (x || !ed.id)) {
      var inV = x ? dtLocal(x.in) : dtLocal(p.start + 8 * 3600000), outV = x ? staffKit(v).coDefault(x) : dtLocal(p.start + 9 * 3600000);
      h += '<form data-form="adm-ppsave" data-id="' + esc(x ? x.id : '') + '" class="adm-form" style="margin-top:12px"><label>Clock in<input name="in" type="datetime-local" value="' + inV + '" required></label><label>Clock out <span class="muted">clear it to leave the shift open' + (V2.shop.SWITCHED ? ' (only a shift from before the ' + V2.shop.SWITCHED + ' switch)' : '') + '</span><input name="out" type="datetime-local" value="' + outV + '"></label>' +
        '<label class="wide check"><input type="checkbox" name="long"> Yes — this shift really is over 24 hours</label><div class="row wide"><button class="go">' + (x ? 'Save the change' : 'Add the shift') + '</button><button type="button" class="plain" data-act="adm-ppcancel">Cancel</button></div></form>';
      if (x && !x.voided) h += laborMoveForm(v, x);
    }
    var rowK = staffKit(v);
    h += '<table style="margin-top:10px"><thead><tr><th>Clock in</th><th>Clock out</th><th class="num">Hours</th><th></th></tr></thead><tbody>' +
      (list.length ? list.map(function (e) {
        var acts = e.voided ? (canPay && e.out ? '<button class="plain" data-act="adm-ppback" data-id="' + esc(e.id) + '">Bring it back</button>' : '')   : canPay ? '<button class="plain" data-act="adm-ppfix" data-id="' + esc(e.id) + '">Fix</button> ' + (adm.arm === 'pp:' + e.id ? '<button class="danger" data-act="adm-ppvoid" data-id="' + esc(e.id) + '">Tap again — void it (kept on record, never paid)</button>' : '<button class="plain" data-act="adm-pparm" data-id="' + esc(e.id) + '">Void</button>') : '';
        if (!e.voided) acts = laborShiftTag(v, e) + acts;
        return rowK.entryRowHtml(e, p.start).replace(/<\/tr>$/, '<td>' + (e.v1 ? '<span class="muted">v1</span> ' : '') + acts + '</td></tr>');
      }).join('') : '<tr><td colspan="4" class="muted">No entries this period.</td></tr>') + '</tbody></table>';
    h += canPay ? '<div class="row" style="margin-top:10px"><button class="plain" data-act="adm-ppadd">+ Add a shift the clock missed</button></div>' : '<p class="muted" style="margin-top:8px">Fixing time needs someone allowed payroll.</p>';
    return h + '</div>';
  }
  /* @payroll @timeclock @fact — a shift added, changed or voided */
  function ppWrite(kind, empId, x, ni, no, pe, why) {
    var at = Date.now(), pf = logFold('punches'), ack = null, ok = false, r = x && x.v1 ? Object.assign({}, pf.rowById.get(x.id)) : null; if (r) delete r.src;
    if (kind === 'add') { ok = rec('clock.manual', empId, { empId: empId, in: ni, out: no }, pe.id); ack = V2.payroll.ackFor('add', empId, pe, '', V2.payroll.shiftWords(ni, no), { inNow: ni, outNow: no }, at, uid('ta')); }
    else if (kind === 'edit') {
      ok = r ? rec('punch.row', x.id, Object.assign(r, { in: ni, out: no || null, edited: true, editBy: pe.name, editAt: at }), pe.id) : rec('clock.edit', empId, no ? { empId: empId, shiftId: x.id, in: ni, out: no } : { empId: empId, shiftId: x.id, in: ni }, pe.id);
      ack = V2.payroll.ackFor('edit', empId, pe, V2.payroll.shiftWords(x.in, x.out), V2.payroll.shiftWords(ni, no), { inWas: x.in, outWas: x.out, inNow: ni, outNow: no }, at, uid('ta'));
    } else if (kind === 'back') {
      if (r) { delete r.voidBy; delete r.voidAt; }
      ok = r ? rec('punch.row', x.id, Object.assign(r, { voided: false, edited: true, editBy: pe.name, editAt: at }), pe.id) : rec('clock.void', empId, { empId: empId, shiftId: x.id, undo: true, reason: why }, pe.id);
      if (ok && r) rec('audit.logged', 'station', { job: 'station', type: 'PAYROLL EDIT', detail: (empName(views(), empId) + ' · a voided shift brought back · ' + V2.payroll.shiftWords(x.in, x.out) + ' · ' + why).slice(0, 600) }, pe.id);
      ack = V2.payroll.ackFor('add', empId, pe, 'VOIDED', V2.payroll.shiftWords(ni, no) + ' — brought back: it counts again', { inNow: ni, outNow: no }, at, uid('ta'));
    } else {
      ok = r ? rec('punch.row', x.id, Object.assign(r, { voided: true, voidBy: pe.name, voidAt: at, edited: true }), pe.id) : rec('clock.void', empId, { empId: empId, shiftId: x.id }, pe.id);
      ack = V2.payroll.ackFor('delete', empId, pe, V2.payroll.shiftWords(x.in, x.out), 'VOIDED — kept on record', { inWas: x.in, outWas: x.out }, at, uid('ta'));
    }
    if (!ok) return false;
    if (ack) rec('punch.ack', ack.ackId, ack, pe.id);
    adm.ppEdit = null; adm.arm = null; toast((kind === 'add' ? 'Shift added' : kind === 'edit' ? 'Time changed' : kind === 'back' ? 'Shift brought back — it counts again' : 'Shift voided — kept on record') + (ack && !ack.self ? ' · they sign off at their next clock-in' : '')); render(); syncNow(); return true;
  }
  /* @payroll @print */
  function admPayPrint(v) {
    var ref = adm.ppRef || Date.now(), k = payrollKit(v, ref), p = k.payPeriodOf(ref), w = window.open('', '_blank');
    if (!w) { toast('The browser blocked the print window — allow pop-ups for this page', true); return; }
    w.document.write('<!doctype html><title>' + V2.shop.SHORT + ' Payroll ' + esc(k.payrollRange(p)) + '</title><style>@page{size:landscape;margin:12mm}body{font:12px Arial,Helvetica,sans-serif;margin:24px;color:#111;background:#fff}h1{font-size:18px;margin:0 0 2px}.sub{font-size:13px;color:#333;margin:0 0 12px}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #ccc;padding:5px 6px;text-align:left}.r{text-align:right}.tot td{font-weight:800;border-top:2px solid #000}.note{color:#444;font-size:11px}</style>' + k.payrollBody(ref));
    w.document.close(); w.focus(); w.print();
  }
  /* @store @timeclock */
  function laborRules(v) {
    var pb = v.pricebook || {}, mv = logFold('punches').moves || new Map();
    return V2.timeclock.storeRules({ factOf: function (id) { return S && S.log ? S.log.get(id) : null; }, stations: pb.stations || {}, stores: pb.stores || {}, names: pb.storeNames || null,
      empOf: function (id) { return V2.employees.emp(v.staff, id); }, movedOf: function (id) { return mv.get(id) || null; } });
  }
  /* @store @timeclock */
  function laborStoreOf(v) { return laborRules(v).storeOf; }
  /* @store @report @payroll */
  function laborSplit(v, p) { var R = laborRules(v); return V2.payroll.laborByStore(v.staff, v.clock, logFold('punches'), p, R.storeOf, R.mainAt, Object.keys((v.pricebook && v.pricebook.stores) || {}), (v.pricebook && v.pricebook.payRules) || null, (v.pricebook && v.pricebook.vacPaid) || null); }
  /* @store @render */
  function laborH(h) { return (Math.round(Number(h) || 0) / 100).toFixed(2); }
  /* @store @render */
  function laborStoreSel(v, name, cur, first) {
    var bk = (v.pricebook && v.pricebook.stores) || {};
    return '<select name="' + esc(name) + '">' + (first ? opt(first[0], first[1], cur) : '') + Object.keys(bk).filter(function (id) { return id === String(cur) || !(bk[id] && bk[id].retired); }).map(function (id) { return opt(id, (bk[id] && bk[id].name) || ('Store ' + id), cur); }).join('') + '</select>';
  }
  /* @store @report @render */
  function laborDay(s, end) { var m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(String(s || '')); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), end ? 23 : 0, end ? 59 : 0, end ? 59 : 0, end ? 999 : 0).getTime() : null; }
  /* @admin @store @report @payroll @render */
  function admLabor(v) {
    var r = admRange(), a = laborDay(r.rfrom, false), b = laborDay(r.rto, true); if (a == null || b == null || b < a) return '';
    var L = laborSplit(v, { start: a, end: b }), paySeen = admCan(v, 'reports'), cols = paySeen ? 3 : 2;
    var row = function (label, x, cls) { return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + label + '</td><td class="num">' + laborH(x.hours) + '</td>' + (paySeen ? '<td class="num">' + money(x.cents) + '</td>' : '') + '</tr>'; };
    var h = '<div class="card"><h2>⏱ Labor by store</h2><p class="muted">' + esc(V2.usdates.usDay(r.rfrom)) + ' to ' + esc(V2.usdates.usDay(r.rto)) + ' · hours' + (paySeen ? ' and wages (gross)' : '') + ' from the pay run, filed by where each shift was clocked in: the station\'s home, else the store its name names — a station (not a phone) whose name says assembly or plant is the plant, under the store it names, else where the saved plant stands — else (a phone, or a name naming no store) the person\'s main store.</p>';
    h += '<table><thead><tr><th>Store</th><th class="num">Hours</th>' + (paySeen ? '<th class="num">Wages</th>' : '') + '</tr></thead><tbody>';
    L.stores.forEach(function (s) { h += row('<b>' + esc(storeName(s.store)) + '</b>', s);
      if (s.plantHours || s.plantCents) h += row('<span class="muted">↳ of which the plant (assembly) — it cleans for every store</span>', { hours: s.plantHours, cents: s.plantCents }); });
    if (L.none.hours || L.none.cents) h += row('<span class="warn">No store yet</span>', L.none);
    if (!L.stores.length && !(L.none.hours || L.none.cents)) h += '<tr><td colspan="' + cols + '" class="muted">No hours in these days.</td></tr>';
    h += row('<b>Total</b> <span class="muted">— as the Payroll page counts these days, pay period by pay period</span>', L.total, 'tot') + '</tbody></table>';
    var lost = L.people.filter(function (pp) { return pp.parts.some(function (q) { return !q.store && q.hours; }); });
    if (lost.length) h += '<p class="warn" style="margin-top:8px">No store yet for ' + lost.map(function (pp) { var hh = pp.parts.reduce(function (t, q) { return t + (q.store ? 0 : q.hours); }, 0); return esc(pp.name) + ' (' + laborH(hh) + ' h)'; }).join(', ') + ' —' +
      lost.map(function (pp) { var n = esc(pp.name), f = esc(String(pp.name || '').trim().split(/\s+/)[0] || pp.name) + '\'s', lo = pp.lost || {}, e = V2.employees.emp(v.staff, pp.empId);
        var saved = !!(e && (e.mainStoreLog || (e.mainStore ? [{ store: e.mainStore }] : [])).some(function (l) { return l && l.store; })), fix = 'move each shift to its store under Payroll &amp; Staff → Time entries → Fix';
        return saved ? (lo.shifts ? ' ' + n + '\'s main store does not cover these days: ' + fix + '.' : ' ' + n + ' has no main store in force on the last day of their pay period — holiday, vacation and payout hours go to the one in force then; one set now on ' + f + ' form (Payroll &amp; Staff → Staff) counts from today, so it files them only for a pay period not yet over.')    
          : ' ' + n + ' has no main store saved: an owner can set ' + f + ' main store on their form under Payroll &amp; Staff → Staff, and every hour of ' + f + ' with no store yet files there.' + (lo.shifts ? ' Or ' + fix + '.' : ''); }).join('') + '</p>';
    return h + '<p class="muted" style="margin-top:6px">Overtime counts with the store whose shift went past 40 hours that week; holiday, vacation and payout hours go to the person\'s main store (an owner sets it on their form under Payroll &amp; Staff → Staff). A shift moved by a payroll edit stays where it was moved (Payroll &amp; Staff → Time entries → Fix).</p></div>';
  }
  var laborColMemo = { k: '', at: 0, L: null };
  /* @store @payroll */
  function laborCol(v, empId, p) {
    var k = p.start + '|' + p.end; if (laborColMemo.k !== k || Date.now() - laborColMemo.at > 10000) laborColMemo = { k: k, at: Date.now(), L: laborSplit(v, p) };
    var pp = laborColMemo.L.people.filter(function (x) { return x.empId === empId; })[0]; if (!pp) return '';
    var by = {}, order = []; pp.parts.forEach(function (q) { if (!(q.store in by)) { by[q.store] = 0; order.push(q.store); } by[q.store] += q.hours; });
    var nm = function (s) { return s ? storeName(s) : 'No store yet'; };
    return order.length === 1 ? nm(order[0]) : order.map(function (s) { return nm(s) + ' ' + laborH(by[s]); }).join(' / ');
  }
  /* @store @payroll @render */
  function laborWhy(v, at, x, here) {
    var first = String(empName(v, x.empId) || '').trim().split(/\s+/)[0], his = first ? first + '\'s' : 'their';
    return at.why === 'moved' ? 'moved there by a payroll edit' : at.why === 'station' ? 'clocked in at ' + at.station
      : at.why === 'name' ? (at.plant ? 'the plant, by its station\'s name (' + at.station + ')' + (at.plantHome ? ', under ' + storeName(at.store) + ' where the saved plant stands' : '') : 'filed by its station\'s name (' + at.station + ')')
      : at.why === 'main' ? 'by ' + his + ' main store'
      : here ? 'no store yet — pick one here' : 'no store yet — move it under Fix';
  }
  /* @store @payroll @render */
  function laborShiftTag(v, e) { var at = laborStoreOf(v)(e); return '<span class="muted" title="' + esc(laborWhy(v, at, e, false)) + '">🏪 ' + (at.store ? esc(storeName(at.store)) : '—') + '</span> '; }
  /* @store @payroll @render */
  function laborMoveForm(v, x) {
    var at = laborStoreOf(v)(x), why = laborWhy(v, at, x, true);
    return '<form data-form="lab-move" data-id="' + esc(x.id) + '" class="row" style="gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px"><span>🏪 This shift\'s store: <b>' + (at.store ? esc(storeName(at.store)) : 'none yet') + '</b> <span class="muted">(' + esc(why) + ')</span></span>' +
      laborStoreSel(v, 'store', at.store, at.why === 'moved' ? ['', 'Back to the rules'] : null) + '<button class="plain">Move it</button></form>';
  }
