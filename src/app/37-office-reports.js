/* @report @permission @payroll — the office: reports, taking the drawer, payroll's start, passwords (src/app/37-office-reports.js) */
  /* @report — a day as YYYY-MM-DD in local time */
  function isoDay(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  /* @report — the Reports date range */
  function admRange() { var t = new Date(); if (!adm.range) adm.range = { rfrom: isoDay(new Date(t.getFullYear(), t.getMonth(), 1)), rto: isoDay(t), rsplit: '' }; return adm.range; }
  /* @report @money @archive */
  function reportKit(v) { var a = viewsAll(); return V2.reports.kitFor(v.pricebook, a.orders, v.customers, a.money, logFold('till'), admRange(), { printHTMLDoc: printDoc }); }
  /* @print @report */
  function printDoc(title, body) { var w = window.open('', '_blank'); if (!w) { toast('The browser blocked the print window — allow pop-ups for this page', true); return; }
    w.document.write('<!doctype html><title>' + esc(title) + '</title><style>body{font:13px system-ui,sans-serif;margin:24px;color:#000;background:#fff}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #ccc;padding:5px 6px;text-align:left}.r{text-align:right}.tot td{font-weight:800;border-top:2px solid #000}.sub,.note{color:#444}</style>' + body);
    w.document.close(); w.focus(); w.print(); }
  /* @report @permission */
  window.altReportPDF = function () { var v = views(); if (!admCan(v, 'reports')) { toast('🔒 Needs the reports right', true); return; } reportKit(v).altReportPDF(); };
  var admTake = { month: null, qb: {}, busy: false, err: '' };
  /* @report @owner */
  function admTakeLoad(mo, to, pm, pto) {
    if (!/^\d{4}-\d{2}$/.test(mo) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return; admTake.busy = true; admTake.err = ''; render();
    var want = [[mo, to]].concat(/^\d{4}-\d{2}$/.test(pm || '') && /^\d{4}-\d{2}-\d{2}$/.test(pto || '') ? [[pm, pto]] : []);
    var one = function (i) { if (i >= want.length) { admTake.busy = false; render(); return; }
      fetch('/v2/qb', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, what: 'lines', start: want[i][0] + '-01', end: want[i][1] }) }).then(function (r) { return r.json(); })
        .then(function (j) { if (j && j.ok && j.lines) { admTake.qb[want[i][0] + '|' + want[i][1]] = j; one(i + 1); } else { admTake.busy = false; admTake.err = (j && (j.error || j.refused)) || 'QuickBooks did not answer'; render(); } })
        .catch(function (e) { admTake.busy = false; admTake.err = String((e && e.message) || e); render(); }); };
    one(0);
  }
  /* @report @owner @money — this month at LAST month's cost pace */
  function admTakePace(prevQb, t, now) {
    if (!prevQb || !prevQb.lines) return '';
    var full = V2.reports.monthTake({ sales: 0, payroll: [], qbLines: prevQb.lines }).fixed, days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(), pace = Math.round(full * now.getDate() / days * 100) / 100, more = Math.round((pace - t.fixed) * 100) / 100;
    if (!(more > 0)) return '';
    var d = function (x) { return money(Math.round(x * 100)); };
    return '<tr><td colspan="2" class="muted" style="padding-top:10px">At last month\'s costs (' + d(full) + ' for the month, ' + now.getDate() + ' of ' + days + ' days = ' + d(pace) + '), ' + d(more) + ' more is still to come:</td></tr>' +
      '<tr><td>Left over at that pace</td><td class="num">' + d(t.left - more) + '</td></tr><tr><td><b>Your take at that pace</b></td><td class="num"><b>' + d(t.take - more) + '</b></td></tr>';
  }
  /* @report @owner @render — the owner's month card on Reports */
  function admTakeCard(v) {
    if (!admIsOwner(v)) return '';
    var now = new Date(), cur = isoDay(now).slice(0, 7), last = isoDay(new Date(now.getFullYear(), now.getMonth() - 1, 15)).slice(0, 7), mo = admTake.month || last;
    var y = Number(mo.slice(0, 4)), mi = Number(mo.slice(5, 7)) - 1, from = isoDay(new Date(y, mi, 1)), isCur = mo === cur, to = isCur ? isoDay(now) : isoDay(new Date(y, mi + 1, 0));
    var lbl = new Date(y, mi, 15).toLocaleString('en-US', { month: 'long', year: 'numeric' }) + (isCur ? ' (so far)' : '');
    var h = '<div class="card"><h2>📈 Your month</h2><div class="chips">' + [[last, 'Last month'], [cur, 'This month so far']].map(function (x) { return '<button class="chip' + (x[0] === mo ? ' on' : '') + '" data-act="adm-take" data-m="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
    var qb = admTake.qb[mo + '|' + to], lastTo = isoDay(new Date(now.getFullYear(), now.getMonth(), 0)), pace = isCur ? ' data-pm="' + last + '" data-pto="' + lastTo + '"' : '';
    if (!qb) return h + '<p style="margin-top:10px"><button class="go" data-act="adm-take-load" data-m="' + mo + '" data-to="' + to + '"' + pace + (admTake.busy ? ' disabled' : '') + '>' + (admTake.busy ? '📗 Reading QuickBooks…' : '📗 Read ' + esc(lbl) + ' from QuickBooks') + '</button></p>' + (admTake.err ? '<p class="warn">⚠ ' + esc(admTake.err) + '</p>' : '') + '</div>';
    var sales = reportKit(v).salesTaxReportData(from, to, false).stores.reduce(function (s, r) { return s + (r.netSub != null ? r.netSub : r.sub) - ((r.since && r.since.sub) || 0); }, 0);
    var me = admEmp(v), pk = payrollKit(v), per = { start: new Date(y, mi, 1).getTime(), end: isCur ? now.getTime() : new Date(y, mi + 1, 0, 23, 59, 59, 999).getTime(), label: lbl };
    var rows = (v.staff.employees || []).map(function (e) { return { name: e.name || '', gross: V2.payroll.grossFor(pk, e.id, per), owner: !!me && e.id === me.id }; }).filter(function (r) { return r.gross > 0; });
    var t = V2.reports.monthTake({ sales: sales, payroll: rows, qbLines: qb.lines, empTaxPct: 0.09 }), d = function (x) { return money(Math.round(x * 100)); };
    var line = function (k, x, bold, note) { return '<tr><td>' + (bold ? '<b>' + k + '</b>' : k) + (note ? ' <span class="muted">' + note + '</span>' : '') + '</td><td class="num">' + (bold ? '<b>' + d(x) + '</b>' : d(x)) + '</td></tr>'; };
    h += '<p class="muted" style="margin-top:8px">' + esc(lbl) + ' · sales are what was picked up (before tax); costs are QuickBooks\' as booked (cash basis), less the sales tax it pays over.</p><table><tbody>' +
      line('Sales', t.sales) + line('− Staff payroll', t.staffWages) + line('− Your payroll', t.ownerWages) + line('− Employer payroll taxes', t.empTax, false, '(estimate, ' + Math.round(t.empTaxPct * 100) + '%)') +
      line('− Costs in QuickBooks', t.fixed) + line('= Left over', t.left, true, t.margin == null ? '' : '(' + t.margin + '% of sales)') +
      '<tr><td><b>Your take</b> <span class="muted">(your payroll + left over)</span></td><td class="num"><b class="' + (t.take < 0 ? 'warn' : '') + '" style="font-size:20px">' + d(t.take) + '</b></td></tr>' + admTakePace(isCur ? admTake.qb[last + '|' + lastTo] : null, t, now) + '</tbody></table>' +
      '<details style="margin-top:8px"><summary>The costs, by account</summary><table><tbody>' + (t.costs.length ? t.costs.map(function (c) { return '<tr><td>' + esc(c.account) + '</td><td class="num">' + d(c.amount) + '</td></tr>'; }).join('') : '<tr><td class="muted">Nothing booked yet</td><td></td></tr>') + '</tbody></table></details>' +
      '<details><summary>Payroll, by person</summary><table><tbody>' + rows.map(function (r) { return '<tr><td>' + esc(r.name) + (r.owner ? ' <span class="muted">(you)</span>' : '') + '</td><td class="num">' + d(r.gross) + '</td></tr>'; }).join('') + '</tbody></table></details>' +
      '<p class="muted" style="margin-top:6px">' + (V2.shop.OLD_SYSTEM ? 'Sales rung in ' + V2.shop.OLD_SYSTEM + ' are not counted here (September still had some). ' : '') + 'Bank deposits lag card payouts by a few days, so this month\'s costs fill in as QuickBooks catches up. <button class="plain" data-act="adm-take-load" data-m="' + mo + '" data-to="' + to + '"' + pace + '>↻ Read again</button></p></div>';
    return h;
  }
  /* @report @render — the Reports page */
  function admReports(v) {
    var r = admRange(), k = reportKit(v), html = k.adminReports();
    var cut = html.indexOf('<div class="row" style="justify-content:space-between;align-items:center;margin-top:14px">'); if (cut > 0) html = html.slice(cut);
    html = html.replace(/<button[^>]*>[\s\S]*?<\/button>/g, '').replace(/<label style="cursor:pointer;display:block;margin-top:6px;font-size:13px">[\s\S]*?<\/label>/, '').replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/gi, '');
    html = html.replace('✂ Alterations</h3>', '✂ Alterations</h3>' + (reportKit(v).alterationsData(r.rfrom, r.rto).count ? '<button class="btn" onclick="altReportPDF()">🖨 Print / PDF</button>' : ''));
    html = html.replace('📦 Uncollected orders (Ready, not picked up)</h3>', '📦 Uncollected orders (Ready, not picked up)</h3><button class="btn" onclick="runReminders()">▶ Run reminders now</button>');
    var dh = V2.reports.drawerHistory(logFold('till'), v.money).slice(0, 12), sn = function (s) { var x = v.pricebook.stores[String(s)]; return x ? x.name : 'Store ' + s; };
    var h = '<div class="card"><h2>Reports</h2><form data-form="adm-range" class="row"><label>From<input type="date" name="rfrom" value="' + esc(r.rfrom) + '"></label><label>To<input type="date" name="rto" value="' + esc(r.rto) + '"></label>' +
      (V2.stores.routeStoreId ? '<label class="check" style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="rsplit"' + (r.rsplit === '1' ? ' checked' : '') + '> ' + esc(V2.stores.name(V2.stores.routeStoreId)) + ' as its own line</label>' : '') + '<button class="go">Show</button></form>' +
      '<div class="chips" style="margin-top:10px">' + [['today', 'Today'], ['7', '7 days'], ['month', 'This month'], ['lastmonth', 'Last month']].map(function (q) { return '<button class="chip" data-act="adm-qr" data-q="' + q[0] + '">' + q[1] + '</button>'; }).join('') +
      '<button class="chip" data-act="adm-taxprint">Print the sales &amp; tax page</button></div>' +
      '<p class="muted" style="margin-top:8px">The shop\'s own report code, over ' + (V2.shop.SWITCHED ? 'the till history copied in at the ' + V2.shop.SWITCHED + ' switch and every payment since' : 'every payment') + '.</p></div>';
    h += '<div class="card v1rep">' + html + '</div>';
    h += '<div class="card"><h2>Drawers</h2><table><thead><tr><th>Store</th><th>Opened</th><th>Closed</th><th class="num">Counted</th><th class="num">Expected</th><th class="num">Over / short</th></tr></thead><tbody>' +
      (dh.length ? dh.map(function (d) { return '<tr><td>' + esc(sn(d.store)) + (d.v1 ? ' <span class="muted">v1</span>' : '') + '</td><td>' + when(d.openedAt) + (d.by ? ' · ' + esc(d.by) : '') + '</td><td>' + (d.open ? '<span class="pill ready">open</span>' : when(d.closedAt) + (d.closedBy ? ' · ' + esc(d.closedBy) : '')) + '</td><td class="num">' + (d.counted == null ? '—' : money(d.counted)) + '</td><td class="num">' + (d.open ? money(d.float + Math.round(k.cashSalesSince(d.store, d.openedAt || 0) * 100)) + ' <span class="muted">so far</span>' : d.expected == null ? '—' : money(d.expected)) + '</td><td class="num' + (d.overShort ? ' warn' : '') + '">' + (d.overShort == null ? '—' : money(d.overShort)) + '</td></tr>'; }).join('') : '<tr><td colspan="6" class="muted">No drawers yet.</td></tr>') + '</tbody></table></div>';
    var dmo = V2.reports.drawerMonths(V2.reports.drawerHistory(logFold('till'), v.money)).slice(0, 24);
    var dmWho = function (x) { var e = x.byId ? V2.employees.emp(v.staff, x.byId) : null; return e ? e.name : (x.by || ''); }, dmSg = function (c) { return '<span class="' + (c < 0 ? 'warn' : '') + '">' + (c > 0 ? '+' : '') + money(c) + '</span>'; };
    h += '<div class="card"><h2>📒 Drawer over / short — by month</h2><p class="muted">Every check-out, kept to the cent. "Off by $1+" counts the days that send an alert. Tap a month for its days and the running tab.</p>' +
      (dmo.length ? dmo.map(function (m) { var lbl = new Date(m.month + '-15T12:00:00').toLocaleString('en-US', { month: 'long', year: 'numeric' });
        return '<details style="margin-top:8px"><summary><b>' + esc(lbl) + '</b> · ' + esc(sn(m.store)) + (m.current ? ' <span class="pill">so far</span>' : '') + ' — net ' + dmSg(m.net) + ' <span class="muted">(' + m.closes + ' close' + (m.closes !== 1 ? 's' : '') + ' · over ' + money(m.over) + ' · short ' + money(-m.short) + ' · ' + m.off + ' off by $1+)</span></summary>' +
          '<table><thead><tr><th>Day</th><th>Closed by</th><th class="num">Over / short</th><th class="num">Running tab</th></tr></thead><tbody>' +
          m.days.map(function (x) { return '<tr><td>' + esc(x.day) + (x.v1 ? ' <span class="muted">v1</span>' : '') + '</td><td>' + esc(dmWho(x) || '—') + '</td><td class="num">' + dmSg(x.overShort) + '</td><td class="num">' + dmSg(x.running) + '</td></tr>'; }).join('') + '</tbody></table></details>'; }).join('')
        : '<p class="muted">No closed drawers yet.</p>') + '</div>';
    h += admTakeCard(v);
    return h;
  }
  /* @report */
  function admQuick(q) {
    var t = new Date(), to = isoDay(t), r = admRange();
    if (q === 'today') { r.rfrom = to; r.rto = to; } else if (q === '7') { r.rfrom = isoDay(new Date(Date.now() - 6 * 86400000)); r.rto = to; }
    else if (q === 'month') { r.rfrom = isoDay(new Date(t.getFullYear(), t.getMonth(), 1)); r.rto = to; } else if (q === 'lastmonth') { r.rfrom = isoDay(new Date(t.getFullYear(), t.getMonth() - 1, 1)); r.rto = isoDay(new Date(t.getFullYear(), t.getMonth(), 0)); }
  }
  /* @report @tax @print */
  function admTaxPrint(v) {
    var r = admRange(), body = reportKit(v).salesTaxReportBody(r.rfrom, r.rto, r.rsplit === '1'), w = window.open('', '_blank');
    if (!w) { toast('The browser blocked the print window — allow pop-ups for this page', true); return; }
    w.document.write('<!doctype html><title>' + V2.shop.SHORT + ' Sales &amp; Tax ' + esc(V2.usdates.usDay(r.rfrom)) + ' to ' + esc(V2.usdates.usDay(r.rto)) + '</title><style>body{font:13px system-ui,sans-serif;margin:24px;color:#000;background:#fff}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #ccc;padding:5px 6px;text-align:left}.r{text-align:right}.tot td{font-weight:800;border-top:2px solid #000}.sub,.note{color:#444}</style>' + body);
    w.document.close(); w.focus(); w.print();
  }
  /* @payroll */
  function payrollKit(v, ref) { return V2.payroll.kitFor(v.staff, v.clock, logFold('punches'), ref, function (r) { return admCan(v, r); }, null, payUi(v)); }
  /* @payroll @permission */
  window.setVacUsed = function (empId, ref, val) { var v = views(); if (!admCan(v, 'employees')) { toast('🔒 Vacation hours need the employees right', true); return; } savePass(admEmp(v), function () { payrollKit(views(), ref).setVacUsed(empId, ref, val); }); };
  /* @payroll @email — the payroll kit's doors */
  function payUi(v) { var pb = v.pricebook || {}; return { payRules: pb.payRules || null  , vacPaid: pb.vacPaid || null  , storeCol: function (id, p) { return laborCol(v, id, p); }  , accountantEmail: pb.accountantEmail || '', payrollCc: pb.payrollCc || '', window: window, document: document, toast: function (m) { toast(m); },
    onSave: saveAs(function () { var e = admEmp(views()); return e ? e.id : null; }), denyMsg: function () { toast('🔒 Not allowed — ask a manager', true); }, empName: function () { var e = admEmp(views()); return e ? e.name : ''; },
    logEvent: function (type, detail) { var e = admEmp(views()); rec('audit.logged', 'station', { job: 'station', type: String(type).slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }, e ? e.id : null); },
    go: function (s2, p) { if (p && p.ppRef) adm.ppRef = p.ppRef; render(); },
    modal: function (h) { window.__v1modal(h); ['acctTo', 'acctCc'].forEach(function (id) { var el = document.getElementById(id); if (el) { el.removeAttribute('onchange'); el.addEventListener('change', function () { payAddrSave(id, el.value.trim().slice(0, 200)); }); } }); } }; }
  var ADM_PASS = { 'adm-item': 1, 'adm-up': 1, 'adm-store': 1, 'adm-lists': 1, 'adm-rules': 1, 'adm-retire': 1, 'adm-role': 1, 'adm-credit': 1, 'adm-prop-ok': 1, 'adm-prop-all': 1, 'adm-prop-no': 1, 'adm-numbering': 1 }, passFree = {};
  /* @permission @hub @admin */
  function savePass(me, go) {
    if (!me) return; var id = String(me.id), g = grantsHeld()[id], ms = g ? Number(g.exp) - Date.now() : -1;
    if (ms > 60000 || Number(passFree[id]) > Date.now()) { go(); return; }
    var fin = function (g2) { if (g2) { go(); return; } passFree[id] = Date.now() + 10 * 60000; go();
      setTimeout(function () { toast('Kept on this tablet — the hub could not check the PIN just now. It is saved for the shop once ' + me.name + ' types their PIN here with the internet back', true); }, 0); };
    var ask = function () { pinAsk({ title: 'Your PIN again', sub: 'Admin has been open more than 30 minutes, and a change like this needs a fresh PIN. What you typed is still here.', ok: 'Save it', need: 'admin', gate: 'admin save, PIN again',
      cancel: function () { toast('Not saved. What you typed is still here — press Save again when you are ready', true); },
      go: function (emp) { if (String(emp.id) !== id) { toast('🔒 That PIN is ' + emp.name + '\'s — Admin is open for ' + me.name + '. Nothing was saved.', true); return; } grantNow(emp.id).then(fin, function () { fin(null); }); } }); };
    if (ms > 0) { grantAsk({ grant: g }).then(function (g2) { if (g2) go(); else ask(); }, ask); return; }
    ask();
  }
  /* @permission @admin */
  function passFirst(name, go) { var me = ADM_PASS[name] ? admEmp(views()) : null; if (me) savePass(me, go); else go(); }
  var addrPassing = false;
  /* @permission @hub @settings @email */
  function addrPass(me, what, go) {
    if (addrPassing) { toast('📧 A moment — the hub is checking the PIN', true); return; }
    var g = grantsHeld()[String(me.id)], ms = g ? Number(g.exp) - Date.now() : -1;
    if (ms > 60000) { go(); return; }
    var fin = function () { addrPassing = false; go(); };
    var later = function () { setTimeout(function () { toast('📧 Kept on this tablet — the hub has not checked the PIN yet; the address is saved once ' + me.name + ' types their PIN here again', true); }, 0); };
    var pinFirst = function () { addrPassing = false;
      pinAsk({ title: what + ' — your PIN', sub: 'A saved accountant, sales-tax or payroll address is changed only with a PIN the hub checks, and ' + me.name + '\'s was typed here too long ago.', ok: what, need: 'admin', gate: 'saved address pass',
        go: function (emp) { if (String(emp.id) !== String(me.id)) { toast('🔒 That PIN is ' + emp.name + '\'s — Admin is open for ' + me.name + '. The address was not changed.', true); return; }
          addrPassing = true; grantNow(emp.id).then(function (g2) { fin(); if (!g2) later(); }, function () { fin(); later(); }); } });
      var box = document.getElementById('pinbox'); if (box && box.parentNode) box.parentNode.appendChild(box); };
    if (ms > 0) { addrPassing = true; grantAsk({ grant: g }).then(function (g2) { if (g2) fin(); else pinFirst(); }, pinFirst); return; }
    pinFirst();
  }
  /* @payroll @email @permission */
  function payAddrSave(box, typed) {
    var v = views(), e = admEmp(v), k = box === 'acctTo' ? 'accountantEmail' : 'payrollCc', was = (v.pricebook || {})[k] || '', what = k === 'accountantEmail' ? 'accountant\'s address' : 'CC address';
    if (typed === was) return;
    if (!e || !V2.staff.can(e, 'admin', v.staff.rolePerms)) { toast('📧 This payroll e-mail still goes to what you typed. The saved ' + what + ' stays ' + (was || 'empty') + ' — changing it needs the admin right (ask the owner).', true); return; }
    var p = {}; p[k] = typed;
    addrPass(e, '📧 Save the ' + what, function () { if (rec('pricebook.settings.set', 'settings', p, e.id)) syncNow(); });
  }
  /* @settings @admin @email @permission */
  function admRulesSave(v, e, payload) {
    var parts = V2.admin.addressSplit(payload);
    if (parts.rest && !rec('pricebook.settings.set', 'settings', parts.rest, e.id)) return;
    if (!parts.addr) { admDone('Rules saved'); return; }
    if (!V2.staff.can(e, 'admin', v.staff.rolePerms)) { if (parts.rest) admDone('Rules saved'); else render(); toast('🔒 The sales-tax e-mail was not changed — a saved accountant, sales-tax or payroll address is changed only by someone with the admin right (ask the owner).' + (parts.rest ? ' The other rules were saved.' : ''), true); return; }
    if (parts.rest) toast('Rules saved');
    addrPass(e, '📧 Save the sales-tax e-mail', function () { if (rec('pricebook.settings.set', 'settings', parts.addr, e.id)) admDone(parts.rest ? 'Rules saved, and the sales-tax e-mail' : 'Sales-tax e-mail saved'); });
  }
  /* @payroll */
  window.exportPayroll = function (ref) { payrollKit(views(), ref).exportPayroll(ref); };
  /* @payroll @email */
  window.emailPayroll = function (ref) { payrollKit(views(), ref).emailPayroll(ref); };
  /* @hub — a POST to the hub carrying this tablet's key, answered as JSON */
  function hubPost(path, body) { return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken }, body)) }).then(function (r) { return r.json(); }).then(function (j) { return j && j.pin && j.door1093 ? pinRetry1093(j, path, body) : j; }); }
