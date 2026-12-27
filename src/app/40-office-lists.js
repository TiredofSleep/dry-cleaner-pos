/* @screen @owner @audit — the office: customer tools, the activity log, theft watch, checklists, graphs (src/app/40-office-lists.js) */
  /* @customer @admin @render @screen @owner — Admin → Customers */
  function admCusts(v) {
    v = withAll(v);
    var e = admEmp(v), own = !!(e && e.role === 'owner'), mc = v.money.customers || {}, q = admC.q.toLowerCase().trim();
    var sto = function (c) { var s = v.pricebook.stores[String(c.store)]; return s ? s.name : ''; }, oc = function (id) { return V2.custadmin.orderCount(v.orders, id); };
    if (admC.dupe) {
      var d = v.customers.filter(function (c) { return c.id === admC.dupe; })[0]; if (!d) { admC.dupe = null; return admCusts(v); }
      if (admC.keep) { var k = v.customers.filter(function (c) { return c.id === admC.keep; })[0], da = mc[d.id] || {};
        var mpl = k ? V2.custadmin.mergePlan(Object.assign({}, v, { collections: logFold('collections') }), d.id, k.id, {}) : {};
        return '<div class="card"><h2>🔀 Confirm merge</h2><p>Merge <b>' + esc(admCustName(d)) + '</b> into <b>' + esc(admCustName(k)) + '</b>?</p><p class="muted">' + oc(d.id) + ' order(s), balance ' + money(da.balance || 0) + ', credit ' + money(da.credit || 0) + ' move to the kept customer. The duplicate is kept on file, pointing at them — never deleted — and it can’t be merged again.</p>' +
          ((mpl.takes || []).length ? '<p>' + esc(admCustName(k)) + ' also gets: <b>' + esc(mpl.takes.join(', ')) + '</b>.</p>' : '') +
          ((mpl.leaves || []).length ? '<p class="muted">' + esc(admCustName(d)) + ': ' + esc(mpl.leaves.join(', ')) + '.</p>' : '') +
          '<div class="row"><button class="plain" data-act="adm-mback">← Back</button><button class="go" data-act="adm-mdo">🔀 Merge</button></div></div>'; }
      var mF = admCustFinder(), mq = admC.mq.toLowerCase().trim(), cand = v.customers.filter(function (c) { return c.id !== d.id && !c.retired && mF.find(c, mq); }).sort(function (a, b) { return oc(b.id) - oc(a.id); }).slice(0, 50);
      return '<div class="card"><h2>🔀 Merge customer</h2><p class="muted">Move <b>' + esc(admCustName(d)) + ((d.phones || [])[0] ? ' · ' + esc(fmtPh((d.phones || [])[0].number)) : '') + '</b> <b>INTO</b> another customer. Its orders, balance and credit move over. Pick the customer to <b>KEEP</b>:</p>' +
        '<form data-form="adm-mq" class="row"><input id="admmq" name="mq" value="' + esc(admC.mq) + '" placeholder="🔎 search the customer to keep…" autocomplete="off" style="flex:1"><button class="plain">Search</button><button type="button" class="plain" data-act="adm-mcancel">Cancel</button></form><div class="list" style="margin-top:8px">' +
        (cand.map(function (c) { return '<div class="item"><span><b>' + esc(admCustName(c)) + '</b> <span class="muted">' + esc(fmtPh(((c.phones || [])[0] || {}).number || '')) + ' · ' + oc(c.id) + ' orders' + ((mc[c.id] || {}).balance ? ' · bal ' + money(mc[c.id].balance) : '') + '</span></span><button class="plain" data-act="adm-mkeep" data-id="' + esc(c.id) + '">keep ▸</button></div>'; }).join('') || '<p class="muted">No match.</p>') + '</div></div>';
    }
    var cF = admCustFinder(), list = v.customers.filter(function (c) { return !c.retired && cF.scope(c) && cF.find(c, q); }).sort(function (a, b) { return admCustName(a).toLowerCase().localeCompare(admCustName(b).toLowerCase()); });
    var shown = list.slice(0, 300);
    return (own && cin ? cinHtml(v) : '') + admCreditProposals(v, e) + admDayFlow(v) + '<div class="card"><div class="row between"><h2 style="margin:0">👥 Customers (' + v.customers.filter(function (c) { return !c.retired && cF.scope(c); }).length + ')' + (allStores() ? '' : ' <span class="muted" style="font-size:14px;font-weight:400">· ' + esc(cF.short) + '</span>') + '</h2><span class="muted">' + v.customers.filter(function (c) { return c.isAccount && !c.retired; }).length + ' accounts</span>' + (admCan(v, 'customers') ? ' <button class="plain" onclick="exportCustomersCSV()">⬇ CSV</button>' : '') + (own && !cin ? ' ' + cinHtml(v) : '') + '</div>' +
      '<form data-form="adm-cq" class="row" style="margin-top:8px"><input id="admcq" name="cq" value="' + esc(admC.q) + '" placeholder="🔎 Search name or phone…" autocomplete="off" style="flex:1"><button class="plain">Search</button></form>' +
      '<div class="pk-scroll"><table style="margin-top:8px"><thead><tr><th>Name</th><th>Phone</th><th>Main store</th><th>Account</th><th class="num">Balance</th>' + (own ? '<th class="num">Store credit</th>' : '') + '<th></th></tr></thead><tbody>' +
      (shown.map(function (c) { var a = mc[c.id] || {}, empty = !V2.custadmin.hasHistory(v, c);
        return '<tr><td><button class="plain" data-act="adm-copen" data-id="' + esc(c.id) + '"><b>' + esc(admCustName(c)) + '</b> ▸</button></td><td class="num">' + esc(fmtPh(((c.phones || [])[0] || {}).number || '')) + '</td><td>' + esc(sto(c)) + '</td><td>' + (c.isAccount ? 'Yes' : '—') + '</td><td class="num">' + money(a.balance || 0) + '</td>' + (own ? '<td class="num">' + money(a.credit || 0) + '</td>' : '') +
          '<td style="white-space:nowrap">' + (own ? '<button class="plain" data-act="adm-credit" data-id="' + esc(c.id) + '" title="Set store credit (owner)">🎟</button> <button class="plain" data-act="adm-merge" data-id="' + esc(c.id) + '" title="Merge this duplicate INTO another customer">🔀 merge</button>' + (empty ? ' <button class="plain" data-act="adm-cretire" data-id="' + esc(c.id) + '" title="Retire (no orders on file)">🗑 retire</button>' : '') : '') + '</td></tr>'; }).join('') ||
        '<tr><td colspan="7" class="muted">No customer matches that search.</td></tr>') + (list.length > 300 ? '<tr><td colspan="7" class="muted">Showing the first 300 of ' + list.length + ' — type to narrow.</td></tr>' : '') + '</tbody></table></div>' + (own ? admCustOld(v, q, cF) : '') + '</div>';
  }
  /* @customer @admin @owner @render */
  function admCustOld(v, q, cF) {
    var all = v.customers.filter(function (c) { return c.retired && !c.mergedInto; }), hit = all.filter(function (c) { return cF.find(c, q); }).slice(0, 100); if (!all.length) return '';
    return '<div style="margin-top:12px"><button class="plain" data-act="adm-cold">' + (admC.old ? '▾' : '▸') + ' 🗑 Retired customers (' + all.length + ')</button>' + (!admC.old ? '' : '<p class="muted">Kept on file, not offered anywhere. The search box above looks here too.</p><div class="list">' +
      (hit.map(function (c) { return '<div class="item"><span><b>' + esc(admCustName(c)) + '</b> <span class="muted">' + esc(fmtPh(((c.phones || [])[0] || {}).number || '')) + ' · ' + esc(c.retiredReason || '') + '</span></span><button class="plain" data-act="adm-cback" data-id="' + esc(c.id) + '">↩ Bring back</button></div>'; }).join('') || '<p class="muted">No retired customer matches that search.</p>') + '</div>') + '</div>';
  }
  var admA = { fe: '', fw: '', ft: '', fd1: '', fd2: '', q: '', v1: false }, admTW = {}, actCache = { n: -1, rows: [] };
  var actFcat = '';
  /* @log @trail @admin */
  window.actToggleTrail = function (on) { tlKit().actToggleTrail(on); };
  /* @log @admin */
  window.actGo = function (p) { p = p || {}; if ('fcat' in p) actFcat = String(p.fcat || ''); if ('ft' in p) admA.ft = String(p.ft || ''); if ('fe' in p) admA.fe = String(p.fe || ''); render(); };
  /* @log @admin */
  function actRows(v) { if (actCache.n === S.log.size()) return actCache.rows; var ev = S.log.all(), oN = {}, oS = {}, cN = {}; v.orders.forEach(function (o) { oN[o.id] = o.number; oS[o.id] = o.store; }); v.customers.forEach(function (c) { cN[c.id] = admCustName(c); });
    actCache = { n: ev.length, rows: V2.activity.rowsOf(ev, { staffName: function (id) { var e = id ? V2.employees.emp(v.staff, id) : null; return e ? e.name : ''; }, orderNo: function (id) { return oN[id] || id; }, orderStore: function (id) { return oS[id] || null; }, custName: function (id) { return cN[id] || id || ''; }, late: V2.activity.lateOf(foldOnce('orders').notes) }) }; return actCache.rows; }
  /* @log @admin — the Activity rows the filters leave, newest first */
  function actList(v) { var t0 = admA.fd1 ? Date.parse(admA.fd1 + 'T00:00:00') : -Infinity, t1 = admA.fd2 ? Date.parse(admA.fd2 + 'T23:59:59.999') : Infinity, q = admA.q.toLowerCase();
    var out = actRows(v).filter(function (a) { if (actFcat === 'timeclock' && V2.trail.TIMECLOCK_TYPES.indexOf(a.type) < 0) return false; if (!admA.v1 && a.src === 'v1') return false; if (admA.fe && a.emp !== admA.fe) return false; if (admA.fw && a.ws !== admA.fw) return false; if (admA.ft && a.type !== admA.ft) return false; if (a.ts < t0 || a.ts > t1) return false; if (q && (a.type + ' ' + a.detail + ' ' + a.emp).toLowerCase().indexOf(q) < 0) return false; return true; }).slice().sort(function (x, y) { return (y.ts || 0) - (x.ts || 0); });
    return window.__actTrail ? tlKit().actMergeTrail(out) : out; }
  /* @log @admin @screen — Admin → Activity */
  function admActivity(v) {
    var all = actRows(v).filter(function (a) { return admA.v1 || a.src !== 'v1'; }), list = actList(v), uniq = function (k) { var s = {}; all.forEach(function (a) { if (a[k]) s[a[k]] = 1; }); return Object.keys(s).sort(); };
    var sel = function (name, cur, vals, lab) { return '<label>' + lab + '<select name="' + name + '"><option value="">all</option>' + vals.map(function (x) { return '<option' + (x === cur ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></label>'; };
    var sn = function (s) { var x = s != null ? v.pricebook.stores[String(s)] : null; return x ? x.name : (s == null ? '' : String(s)); };
    return '<div class="card"><div class="row between"><h2 style="margin:0">🧾 Activity</h2><button class="plain" data-act="adm-actcsv">⬇ CSV of what is shown</button></div>' +
      '<p class="muted" style="margin:4px 0 8px">Every action, with who did it, when and on which tablet — read straight from the records, so nothing is ever trimmed or lost. Newest first.</p>' +
      tlKit().trailBoxHTML() + tlKit().timeclockBtnHTML(admA.ft) +
      '<form data-form="adm-act" class="row" style="flex-wrap:wrap">' + sel('fe', admA.fe, uniq('emp'), 'Employee') + sel('fw', admA.fw, uniq('ws'), 'Tablet') + sel('ft', admA.ft, uniq('type'), 'Action') +
      '<label>From<input type="date" name="fd1" value="' + esc(admA.fd1) + '"></label><label>To<input type="date" name="fd2" value="' + esc(admA.fd2) + '"></label><label style="flex:1">Search<input name="q" value="' + esc(admA.q) + '" autocomplete="off"></label>' +
      (V2.shop.SWITCHED ? '<label class="check"><input type="checkbox" name="v1"' + (admA.v1 ? ' checked' : '') + '> show what was copied from v1</label>' : '') + '<button class="go">Show</button><button type="button" class="plain" data-act="adm-actreset">Reset</button></form>' +
      '<p class="muted" style="margin:8px 0 4px">' + list.length + ' event' + (list.length === 1 ? '' : 's') + (list.length > 500 ? ' · the newest 500 shown — narrow it down, or take the CSV' : '') + '</p>' +
      '<div class="pk-scroll"><table><thead><tr><th>When</th><th>Employee</th><th>Tablet</th><th>Store</th><th>Action</th><th>Details</th></tr></thead><tbody>' +
      list.slice(0, 500).map(function (a) { return '<tr' + (a._trail ? ' style="background:#faf6ef"' : '') + '><td class="num" style="white-space:nowrap">' + esc(new Date(a.ts).toLocaleString([], { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + '</td><td>' + esc(a.emp) + '</td><td class="muted">' + esc(a.ws) + '</td><td>' + esc(sn(a.store)) + '</td><td><b>' + esc(a.type) + '</b></td><td>' + esc(a.detail) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
  }
  /* @log @admin — the Activity rows shown, downloaded as a CSV */
  function admActCsv(v) { var list = actList(v), q = function (x) { return '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"'; };
    var csv = [['Time', 'Employee', 'Workstation', 'Store', 'Action', 'Details']].concat(list.map(function (a) { return [new Date(a.ts).toLocaleString(), a.emp, a.ws, a.store == null ? '' : a.store, a.type, a.detail]; })).map(function (r) { return r.map(q).join(','); }).join('\n');
    try { var url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), a = document.createElement('a'); a.href = url; a.download = V2.stores.slug + '-v2-activity.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 2000); } catch (e) { toast('Could not make the CSV', true); } }
  /* @audit @admin — Admin → Theft Watch */
  function admTheft(v) { return '<div class="card v1rep">' + V2.theft.kitFor(withAll(v), logFold('till'), actRows(v), { params: admTW, can: function (r) { return admCan(v, r); } }).adminTheftWatch() + '</div>'; }
  /* @audit @admin */
  window.twQuick = function (which) { var t = new Date(), iso = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }, to = iso(t);
    if (which === 'today') admTW = { twfrom: to, twto: to }; else if (which === '7') admTW = { twfrom: iso(new Date(Date.now() - 6 * 86400000)), twto: to }; else if (which === 'month') admTW = { twfrom: iso(new Date(t.getFullYear(), t.getMonth(), 1)), twto: to }; adm.sub = 'theft'; render(); };
  /* @audit @card @money */
  window.twReconRun = function (from, to) { V2.recon.kitFor({ document: document, post: function (path, body) { return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken }, body)) }).then(function (r) { return r.json(); }); } }).twReconRun(from, to); };
  /* @checklist @admin */
  function ckAdmKit(v) { var e = admEmp(v); return V2.checklistKit.kitFor(logFold('checklist'), v.staff, v.pricebook, { store: store(), empId: e && e.id, window: window, document: document, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); },
    val: function (id) { var el = document.getElementById(id); return el ? String(el.value || '') : ''; }, alert: function (m) { toast(m, true); }, confirm: function (m) { return window.confirm(m); }, go: function (sc, p) { window.go(sc, p); }, toast: function (m) { toast(m); },
    onSave: saveAs(function () { var who = admEmp(views()); return who && who.id; }) }); }
  /* @checklist @admin @screen — Admin → Checklists */
  function admChecklistTab(v) { return '<div class="card v1rep">' + ckAdmKit(v).adminChecklist() + '</div>'; }
  ['editTask', 'saveTask', 'delTask', 'reassignTask', 'ckModeChange'].forEach(function (fn) { window[fn] = function () { var v = views(); if (!admEmp(v)) return; var k = ckAdmKit(v); return k[fn].apply(null, arguments); }; });
  var admG = {};
  /* @report @admin @screen — Admin → Graphs */
  function admGraphs(v) { return '<div class="card v1rep">' + V2.graphs.kitFor(v, logFold('till'), logFold('punches'), { batches: logFold('production_').list, params: admG, can: function (r) { return admCan(v, r); } }).adminGraphs() + '</div>'; }
  /* @owner @admin — the owner's flags above every Admin screen */
  function admFlags(v) {
    var e = admEmp(v); if (!e) return ''; var own = e.role === 'owner', h = '', flag = function (tone, text, sub, act) { return '<div class="card" style="border:2px solid var(--' + tone + ');margin-bottom:8px' + (act ? ';cursor:pointer' : '') + '"' + (act ? ' data-act="' + act + '"' : '') + '><b>' + text + '</b>' + (sub ? ' <span class="muted">' + sub + '</span>' : '') + '</div>'; };
    var punches = logFold('punches'), pk = V2.payroll.kitFor(v.staff, v.clock, punches, null, null);
    var signF = staffKit(v, { me: e.id, isOwner: function () { return own; }, can: function (r) { return admCan(v, r); } }).adminFlagsHtml(); if (signF) h += '<div class="v1rep">' + signF + '</div>';
    if (own) {
      var open24 = V2.payroll.v1Timeclock(punches, v.clock).filter(function (x) { return pk.isStaleOpen(x); }), long = open24.filter(function (x) { return !pk.isGone(x.empId); }), left = open24.filter(function (x) { return pk.isGone(x.empId); });
      if (left.length) h += '<div class="card" style="border:2px solid var(--bad);margin-bottom:8px"><b style="color:var(--bad)">⏰ Never clocked out before their PIN was switched off</b> <span class="muted">— that shift counts no hours until you set the time they left.</span>' +
        left.map(function (x) { var em = V2.employees.emp(v.staff, x.empId); return '<div class="row" style="margin-top:6px"><span><b>' + esc(em ? em.name : x.empId) + '</b> <span class="muted">in ' + when(x.in) + '</span></span><button class="plain" data-act="adm-sub" data-sub="payroll">✎ Fix time</button></div>'; }).join('') + '</div>';
      if (long.length) h += '<div class="card" style="border:2px solid var(--bad);margin-bottom:8px"><b style="color:var(--bad)">⏰ ' + long.length + ' employee' + (long.length > 1 ? 's' : '') + ' clocked in over 24 hours</b> <span class="muted">— likely a forgotten clock-out. Hours are never auto-capped: clock them out now, or set the real time on Payroll.</span>' +
        long.map(function (x) { var em = V2.employees.emp(v.staff, x.empId); return '<div class="row" style="margin-top:6px"><span><b>' + esc(em ? em.name : x.empId) + '</b> <span class="muted">in ' + when(x.in) + ' · ' + ((Date.now() - x.in) / 3600000).toFixed(1) + 'h and counting</span></span><button class="plain" data-act="adm-sub" data-sub="payroll">✎ Fix time</button><button class="danger" data-act="adm-longout" data-id="' + esc(x.empId) + '">Clock out now</button></div>'; }).join('') + '</div>';
      h += ownerQueue(v, { void: true, refund: true, discount: true });

      var pnp = pnpKit(v).pending(); if (pnp.length && admIsOwner(v)) h += flag('warn', '🛍 ' + pnp.length + ' PNP release' + (pnp.length > 1 ? 's' : '') + ' to review', '— tap to review', 'adm-flag-pnp');
    }
    h += boardFlag(v);
    if (admCan(v, 'payroll')) { var tfN = logFold('timefix').list.filter(function (f) { return f.status === 'pending'; }).length; if (tfN) h += flag('warn', '⏱ ' + tfN + ' time clock fix request' + (tfN > 1 ? 's' : '') + ' waiting', '— tap to decide them on Payroll & Staff', 'adm-flag-fix'); }
    h += supportFlag(v, e);
    if (admCan(v, 'reports') && new Date().getDate() >= (Number(v.pricebook.billingDay) || 1)) { var mc = v.money.customers || {}, ne = v.customers.filter(function (c) { return c.isAccount && !c.retired && ((mc[c.id] || {}).balance || 0) > 0 && !(String(c.email || '').trim() && /.+@.+\..+/.test(c.email)); }); if (ne.length) h += flag('warn', '🖨 ' + ne.length + ' account statement' + (ne.length > 1 ? 's' : '') + ' to print', '— no e-mail on file; Money owed prints them', 'adm-flag-owed'); }
    return h;
  }
  var hubStat = { at: 0, data: null, err: null, busy: false };
