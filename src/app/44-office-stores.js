/* @employee @payroll @settings — the office: stores, shop settings, refunds, staff pay (src/app/44-office-stores.js) */
  /* @store @tax @settings @screen — Admin → Stores & rules */
  function admStores(v) {
    var pb = v.pricebook, ed = adm.edit && adm.edit.kind === 'store' ? adm.edit : null, h = '', ids = Object.keys(pb.stores).sort(function (a, b) { return Number(a) - Number(b); });
    if (ed) {
      var s = ed.id ? pb.stores[ed.id] : { name: '', zip: '', taxRate: 0.095 };
      h += '<div class="card"><h2>' + (ed.id ? 'Edit store' : 'Add store') + (s.retired ? ' <span class="pill voided">closed for good</span>' : '') + '</h2><form data-form="adm-store" data-id="' + esc(ed.id || '') + '" class="adm-form">' +
        '<label class="wide">Name<input name="name" value="' + esc(s.name) + '" placeholder="e.g. Main Street" required></label>' +
        '<label class="wide">Street address <span class="muted">(the plant\'s is the Remit To on every statement)</span><input name="addr" value="' + esc(s.addr || '') + '" placeholder="e.g. 100 Main St"></label>' +
        '<label>ZIP<input name="zip" value="' + esc(s.zip || '') + '"></label>' +
        '<label>Sales tax %<input name="tax" type="number" step="0.01" value="' + (Math.round(s.taxRate * 1e6) / 1e4) + '"></label>' + V2.shopform.storeHtml(ed.id ? s : null, ids.map(function (k) { return pb.stores[k]; })) +
        '<div class="row wide"><button class="go">Save the store</button><button type="button" class="plain" data-act="adm-cancel">Cancel</button>' + (ed.id ? armBtn('store:' + ed.id, s.retired ? 'Bring this store back' : 'Close this store for good', s.retired ? 'Tap again to bring it back' : 'Tap again — no new work is taken there') : '') + '</div>' + (ed.id ? V2.shopform.closeWords(s) : '') + '</form>' +
        '<p class="muted">The printer paper (its width, copies and footer) is set on Admin → Printing.</p></div>';
    }
    h += '<div class="card"><div class="row between"><h2 style="margin:0">Stores and sales tax</h2><button class="go" data-act="adm-new" data-kind="store">Add store</button></div><table><tbody>' +
      ids.map(function (k) { var s = pb.stores[k]; return '<tr class="clickable" data-act="adm-edit" data-kind="store" data-id="' + esc(k) + '"><td>' + esc(s.name) + (s.retired ? ' <span class="pill voided">closed for good</span>' : '') + (s.parentStore != null && pb.stores[s.parentStore] ? ' <span class="muted">· prints at ' + esc(pb.stores[s.parentStore].name) + '</span>' : '') + '</td><td class="num">' + pct(s.taxRate) + '</td><td class="muted">' + esc(s.zip || '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    h += '<div class="card"><h2>Shop rules</h2><form data-form="adm-rules" class="adm-form">' +
      '<label>Garments per bag<input name="splitSize" type="number" value="' + (pb.splitSize || 5) + '"></label>' +
      '<label>Wash &amp; fold $ per pound<input name="washFold" type="number" step="0.01" value="' + ((pb.washFoldCents || 0) / 100) + '"></label>' +
      '<label>Hold an account after (days unpaid, 0 = never)<input name="acctHoldDays" type="number" value="' + (pb.acctHoldDays || 0) + '"></label>' +
      '<label>Bags rack by<select name="rackMode">' + opt('last2', 'Phone last-2', pb.rackMode || 'last2') + opt('abc', 'ABC by last name', pb.rackMode) + opt('manual', 'Manual', pb.rackMode) + '</select></label>' +
      '<label>Promise days<input name="promiseDays" type="number" min="0" value="' + (pb.promiseDays == null ? 7 : pb.promiseDays) + '"></label>' +
      '<label>Statement day (1-28)<input name="billingDay" type="number" min="1" max="28" value="' + (pb.billingDay || 1) + '"></label>' +
      '<label>📧 Sales-tax report goes to<input name="taxEmail" type="email" autocomplete="off" value="' + esc(pb.taxEmail || '') + '" placeholder="' + esc(pb.accountantEmail ? 'blank = ' + pb.accountantEmail : 'the accountant who files sales tax') + '"></label>' +
      '<label>🎒 The day\'s bags close at<input name="autoCloseTime" type="time" value="' + esc((pb.autoClose || {}).time || '21:00') + '"></label>' +
      '<label>Reminder days<input name="reminderDays" value="' + esc((pb.reminderDays || []).join(', ')) + '" placeholder="blank = 7, 14, 28, 60, 90"></label>' +
      '<label>Storage-fee days<input name="storageDays" value="' + esc((pb.storageDays || []).join(', ')) + '" placeholder="blank = 60, 90"></label>' +
      '<label>Storage fee %<input name="storagePct" type="number" value="' + (pb.storagePct == null ? 10 : pb.storagePct) + '"></label>' +
      '<label>W&amp;F one-load flat $<input name="washFoldLoad" type="number" step="0.5" value="' + (pb.washFoldLoadCents == null ? 30 : pb.washFoldLoadCents / 100) + '"></label>' +
      '<label>Free spotting seconds<input name="stainSeconds" type="number" value="' + (pb.stainSeconds == null ? 60 : pb.stainSeconds) + '"></label>' +
      V2.shopform.rulesHtml(pb) +
      admHolidayHtml(pb) +
      '<div class="row wide"><button class="go">Save the rules</button></div></form></div>' +
      '<div class="card"><h2>Preference lists <span class="muted" style="font-size:13px;font-weight:400">(comma-separated — the customer form offers these; an emptied box goes back to the standard list)</span></h2><form data-form="adm-lists" class="adm-form">' + ['starch', 'pants', 'spotting'].map(function (k) { return '<label class="wide">' + k.charAt(0).toUpperCase() + k.slice(1) + ' options<input name="' + k + '" value="' + esc(((pb.prefLists && pb.prefLists[k]) || V2.prefs[k.toUpperCase()] || []).join(', ')) + '"></label>'; }).join('') +
      deListFields(pb) + '<div class="row wide"><button class="go">Save lists</button></div></form></div>' +
      ssAdminHtml(v) +
      (admEmp(v) && admEmp(v).role === 'owner' ? '<div class="card"><h2>💾 Export my data <span class="muted" style="font-size:13px;font-weight:400">(own it, move it)</span></h2><p class="muted">Files land in this device\'s Downloads. The full backup is every record the system holds, in one restorable file; the spreadsheets open in Excel, in the columns the shop\'s exports have always had. Each export is written on the activity log.</p><div class="row" style="flex-wrap:wrap"><button class="go" data-act="adm-export" data-kind="facts">⬇ Full backup (everything)</button>' + ['customers', 'orders', 'items', 'payments', 'ledger'].map(function (k) { return '<button class="plain" data-act="adm-export" data-kind="' + k + '">⬇ ' + ({ customers: 'Customers', orders: 'Orders', items: 'Order items', payments: 'Payments', ledger: 'A/R ledger' })[k] + '</button>'; }).join('') + '</div></div>' : '<div class="card"><p class="muted">🔒 Exports are owner-only.</p></div>');
    return h;
  }
  /* @settings @sms @card */
  function ssKit(v) { var me = admEmp(v); return V2.shopsettings.kitFor(v.pricebook, { can: function (r) { return admCan(v, r); }, denyMsg: function () { toast('🔒 Not allowed — this needs the settings right', true); },
    askText: function (o, cb) { askBox({ title: o.title, message: o.message, label: o.label, value: o.value, numeric: o.numeric, ok: o.ok || 'OK' }, cb); }, toast: function (m) { toast(m, /^⚠/.test(m)); }, document: document,
    val: function (id) { var e = document.getElementById(id); return e ? e.value : ''; }, go: function () { render(); },
    smsSend: function (to, body, kind, cid) { return new Promise(function (res) { textOut(kind || 'test', cid || null, { sent: true, to: String(to).replace(/[^0-9]/g, '').slice(-10), body: String(body).slice(0, 1000) }, [], function (st, why) { res(st === 'sent' || st === 'queued' ? { ok: true } : { ok: false, error: why || st }); }); }); },
    save: function (p) { if (rec('pricebook.settings.set', 'settings', p, me ? me.id : null)) syncNow(); } }); }
  /* @settings @render */
  function ssAdminHtml(v) { var k = ssKit(v);
    return '<div class="card v1rep">' + k.supportLinkHTML() + '</div><div class="card v1rep">' + k.smsSettingsHTML() + '<p class="muted" style="margin-top:8px">Texting itself is the hub\'s switch (Admin → Integrations): while the owner has it off, nothing is sent, whatever is ticked here. Uncollected reminders go out by themselves once a day, on the "Reminder days" above. With that box unticked no reminder goes out, but the storage fee is still added on its own days. To stop the fee, put 0 in "Storage fee %".</p></div>' + V2.textwords.formHtml(v.pricebook, !!(adm.edit && adm.edit.kind === 'textwords'))   +
      '<div class="card v1rep"><h3 style="margin-top:0">💳 Card fee</h3>' + k.cardFeeHTML() + '</div>'; }
  ['saveSmsSettings', 'smsTest', 'saveCardSettings', 'setSupportUrl'].forEach(function (fn) { window[fn] = function () { var k = ssKit(views()); return k[fn].apply(null, arguments); }; });
  /* @refund @admin @report */
  function alKit(v) { var me = admEmp(v); return V2.adminlists.kitFor(withAll(v), S.log.all(), {     can: function (r) { return admCan(v, r); }, denyMsg: function () { toast('🔒 Not allowed for ' + roleLabel(me) + ' — ask a manager or owner', true); }, empName: function () { return me ? me.name : ''; }, document: document,
    logEvent: function (type) { if (type === 'Customer export' && me && rec('audit.export', 'customers', { kind: 'customers', rows: v.customers.length, by: String(me.name).slice(0, 80) }, me.id)) syncNow(); } }); }
  /* @refund @admin @screen — Admin → Refunds */
  function admRefunds(v) { return '<div class="card v1rep">' + alKit(v).adminRefundReq() + '</div>'; }
  /* @refund @owner — a refund request approved with the owner's PIN, as on Home */
  window.refundReqApproveAsk = function (reqId) { var oid = alKit(views()).orderOfReq(reqId); if (oid) queueAct('q-rok', oid); };
  /* @refund @owner — a refund request declined with the owner's PIN, as on Home */
  window.refundReqDecline = function (reqId) { var oid = alKit(views()).orderOfReq(reqId); if (oid) queueAct('q-rno', oid); };
  /* @price @admin @permission */
  window.exportPriceListCSV = function () { var v = views(); if (!admCan(v, 'prices')) { toast('🔒 The price book needs the prices right', true); return; } alKit(v).exportPriceListCSV(); };
  /* @customer @admin @audit */
  window.exportCustomersCSV = function () { alKit(views()).exportCustomersCSV(); };
  /* @detail @settings @render — the Detail colors and patterns lists on Stores & rules */
  function deListFields(pb) { var L = V2.detailedit.lists(pb); return '<label class="wide">Detail colors<input name="colors" value="' + esc(L.colors.join(', ')) + '"></label><label class="wide">Detail patterns<input name="patterns" value="' + esc(L.patterns.join(', ')) + '"></label>'; }
  /* @employee @permission @admin @screen — Admin → Staff */
  /* @admin @screen @payroll @employee */
  function admPayStaff(v) {
    var st = admCan(v, 'employees');
    return (st ? admStaffForm(v) : '') + (admCan(v, 'payroll') ? admFixQueue(v) : '') + (admCan(v, 'reports') ? admPayroll(v) : '') + admPayMore(v)   + (st ? admStaffList(v) : '');
  }
  /* @admin @payroll @employee @render */
  function admPayMore(v) {
    return (admIsOwner(v) ? V2.paydesk.rulesCard((v.pricebook && v.pricebook.payRules) || null, !!(adm.edit && adm.edit.kind === 'payrules'), isoDay(new Date())) + V2.paydesk.yearCard(v.pricebook, !!(adm.edit && adm.edit.kind === 'payyear'), isoDay(new Date()))   : '') +
      (admCan(v, 'employees') ? V2.paydesk.offCard(logFold('timeoff').list, { nameOf: function (id) { return empName(v, id); } }) : '');
  }
  /* @payroll @timeclock */
  function shiftById(v, sid) { var pf = logFold('punches'), x = V2.payroll.v1Timeclock(pf, v.clock).filter(function (e) { return e.id === sid; })[0]; if (!x) return null; x.v1 = pf.rowById.has(x.id); return x; }
  /* @payroll @timeclock @render */
  function admFixQueue(v) {
    return V2.myhours.queueHTML(logFold('timefix').list.filter(function (f) { return f.status === 'pending'; }), { nameOf: function (id) { return empName(v, id); }, shiftNow: function (sid) { return shiftById(v, sid); } });
  }
  /* @payroll @timeclock @permission */
  function admFixDecide(v, id, fxOk) {
    var o = arguments[3] || {};
    var fx = logFold('timefix').byId.get(id); if (!fx || fx.status !== 'pending') { render(); return; }
    if (!admCan(v, 'payroll')) { toast('🔒 Deciding a time fix needs someone allowed payroll', true); return; }
    var fxs = fx.shiftId ? shiftById(v, fx.shiftId) : null;
    if (fxOk && fx.shiftId && (!fxs || fxs.voided)) { toast('That shift is no longer on file — deny the ask, or set the time by hand under Time entries', true); return; }
    var moved = !!o.in && (o.in !== fx.in || o.out !== fx.out), note = (moved ? 'saved as ' + V2.myhours.shiftLine(o.in, o.out) : '') + (o.note ? (moved ? ' — ' : '') + o.note : ''); if (moved) fx = Object.assign({}, fx, { in: o.in, out: o.out });
    if (fxOk) { var fxBad = V2.payroll.clockEditCheck(fx.in, fx.out, Date.now()); if (fxBad) { toast(fxBad, true); return; } }
    pinAsk({ title: (fxOk ? 'Approve the time fix — ' : 'Deny the time fix — ') + empName(v, fx.empId), sub: fxOk ? (fxs ? V2.payroll.shiftWords(fxs.in, fxs.out) + '  ⇒  ' : 'Add ') + V2.payroll.shiftWords(fx.in, fx.out) + (o.note ? '. They see: ' + o.note : '') : 'Their time stays as it is. They see it was denied in the Employee Hub' + (note ? ': ' + note : '.'),
      ok: fxOk ? 'Approve and fix it' : 'Deny it', need: 'payroll', gate: 'time fix', go: function (pe) {
        if (fxOk && !ppWrite(fxs ? 'edit' : 'add', fx.empId, fxs, fx.in, fx.out, pe)) return;
        if (rec('timefix.decided', fx.id, Object.assign({ id: fx.id, status: fxOk ? 'approved' : 'denied', by: String(pe.name || '—').slice(0, 80) }, note ? { note: note.slice(0, 300) } : {}), pe.id)) { if (o.in) window.closeModal(); if (!fxOk) toast('Denied — their time stays as it is'); render(); syncNow(); } } });
  }
  /* @employee @admin @render — the Add / Edit employee form, when one is open */
  function admStaffForm(v) {
    var sf = v.staff, ed = adm.edit && adm.edit.kind === 'emp' ? adm.edit : null, h = '', abil = V2.staff.ABILITIES;
    if (ed) {
      var e = ed.id ? V2.employees.emp(sf, ed.id) : { name: '', role: 'staff', active: true, perms: {} };
      h += '<div class="card"><h2>' + (ed.id ? 'Edit employee' : 'Add employee') + '</h2><form data-form="adm-emp" data-id="' + esc(ed.id || '') + '" class="adm-form">' +
        '<label class="wide">Name<input name="name" value="' + esc(e.name) + '" placeholder="Full name" required></label>' +
        '<label>Role<select name="role">' + opt('staff', 'Staff — counter only', e.role) + opt('manager', 'Manager — + drawer, voids, discounts, reports', e.role) + opt('owner', 'Owner — full access', e.role) + '</select></label>' +
        '<label>' + (ed.id ? 'New PIN (blank keeps their PIN)' : 'PIN (4+ digits, used to sign in)') + '<input name="pin" type="password" inputmode="numeric" autocomplete="new-password"' + (ed.id ? '' : ' required') + '></label>' +
        '<label>Hourly pay rate ($) <span class="muted">for payroll</span><input name="rate" type="number" min="0" max="1000" step="0.01" value="' + (e.rate ? e.rate : '') + '" placeholder="e.g. 15.50"></label>' + V2.paydesk.rateBox(e, isoDay(new Date()))   +
        '<label>Department / store<input name="dept" value="' + esc(e.dept || '') + '" placeholder="' + esc(V2.stores.counterNames(' / ')) + ' / Both"></label>' +
        '<label>Annual vacation hours <span class="muted">resets 1/1' + (V2.payroll.vacPaidIn(v.pricebook && v.pricebook.vacPaid, new Date().getFullYear()) ? '; left on 12/16 is paid as overtime' : '') + '</span><input name="vacAnnual" type="number" min="0" step="any" value="' + (e.vacAnnual ? e.vacAnnual : '') + '" placeholder="e.g. 40"></label>' +
        '<label>Language / Idioma<select name="lang">' + opt('', 'English', e.lang || '') + opt('es', 'Español', e.lang || '') + '</select></label>' + admMainStorePick(v, e) +
        '<label class="wide check"><input type="checkbox" name="printSlip"' + (e.printSlip ? ' checked' : '') + '> Print their time slip every time they clock out</label>' +
        (ed.id ? '<label class="wide check"><input type="checkbox" name="active"' + (e.active !== false ? ' checked' : '') + '> Active — allowed to sign in (unticked, their PIN stops working; they stay on file)</label>' : '') +
        '<div class="wide"><div class="group">Just for this person <span class="muted">(Default = use the role)</span></div><div class="adm-perms">' +
        abil.map(function (a) { var cur = e.perms && e.perms[a[0]] === true ? 'allow' : e.perms && e.perms[a[0]] === false ? 'block' : ''; return '<label>' + esc(a[1]) + '<select name="perm_' + a[0] + '">' + opt('', 'Default', cur) + opt('allow', '✓ Allow', cur) + opt('block', '✕ Block', cur) + '</select></label>'; }).join('') + '</div></div>' +
        '<div class="row wide"><button class="go">Save</button><button type="button" class="plain" data-act="adm-cancel">Cancel</button></div></form>' +
        '<p class="muted">A change of pay rate or vacation hours is a payroll edit: it asks for a fresh PIN from someone allowed payroll.' + (admIsOwner(v) ? ' A main store picked or changed asks for an owner PIN.' : '') + '</p></div>';
    }
    return h;
  }
  /* @employee @store @admin @render */
  function admMainStorePick(v, e) {
    var bk = (v.pricebook && v.pricebook.stores) || {}, log = (e && (e.mainStoreLog || (e.mainStore ? [{ store: e.mainStore }] : []))) || [], cur = log.length ? String((log[log.length - 1] && log[log.length - 1].store) || '') : '';
    if (!admIsOwner(v)) return '<div class="wide">Main store: <b>' + (cur ? esc(storeName(cur)) : 'not set') + '</b> <span class="muted">— an owner sets it</span></div>';
    return '<label class="wide">Main store <span class="muted">(labor by store) — their phone shifts, shifts added by hand, and their holiday, vacation and payout hours are filed here (a station with a home, a store in its name, or a name saying assembly or plant files its own). Set it when they start: it files every day of theirs. A later change counts from that day on: the shifts before it keep their store, and the holiday, vacation and payout hours of the pay period it falls in go to the new one.</span>' +
      laborStoreSel(v, 'mainStore', cur, !cur ? ['', 'Not set'] : Object.prototype.hasOwnProperty.call(bk, cur) ? null : [cur, storeName(cur)]) + '</label>';
  }
