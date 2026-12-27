/* @timeclock @employee @permission — the time clock and a person's own page: shifts, breaks, corrections (src/app/06-time-clock.js) */
  /* @timeclock @employee — who the Clock screen is talking to */
  function clkWho(v) { if (!clk || Date.now() - clk.at > 60000) { clk = null; return null; } return V2.employees.emp(v.staff, clk.empId); }
  /* @timeclock @render — a length of time shown as hours with two decimals, e.g */
  function hrsOf(ms) { return (Math.round(ms / 36000) / 100).toFixed(2) + 'h'; }
  /* @timeclock @fold — who is on the clock now */
  function openShifts(v) {
    var open = {}, o2 = v.clock.open || {}; Object.keys(o2).forEach(function (emp) { open[emp] = { in: o2[emp].in, v2: o2[emp].id }; });
    logFold('punches').rows.forEach(function (r) { if (!r.out && !r.voided && !open[r.empId]) open[r.empId] = { in: r.in, v1: r.rowId }; });
    return open;
  }
  /* @timeclock @payroll — the changes to one person's time still waiting on their own PIN sign-off */
  function pendingAcks(v, empId) { return V2.payroll.kitFor(v.staff, v.clock, logFold('punches'), null, null).pendingTimeAcks(empId); }
  /* @timeclock @employee — the staff-time kit */
  function staffKit(v, ctx) { return V2.stafftime.kitFor(v.staff, v.clock, logFold('punches'), Object.assign({ openClock: function (id) { return openShifts(views())[id] || null; }, toast: function (m) { toast(m); },
    modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, document: document }, ctx || {})); }
  /* @permission @timeclock @audit */
  function tileGate(t, emp, then) {
    var sent = false;
    staffKit(views(), { emp: emp, timeAckGate: function (empId) { sent = true; leaveTab('clock'); op = null; tab = 'clock'; clk = { empId: empId, at: Date.now(), gate: true, then: then }; render(); },
      logEvent: function (type, detail) { if (type === 'Signed in') { rec('staff.signedIn', 'signin', { gate: String(detail || '').slice(0, 120) }, emp.id); bdHereNote(emp.id); } } }).doLogin(TILE_PIN[t] || (t ? t.charAt(0).toUpperCase() + t.slice(1) : '?'));
    return sent;
  }
  /* @timeclock @admin — from Admin, one person's changed time entries opened for them to sign with their own PIN */
  window.reviewTimeChanges = function (empId) { var v = views(); if (!admEmp(v)) return; staffKit(v, { me: adm.emp }).reviewTimeChanges(empId); };
  /* @timeclock @permission */
  window.signTimeChanges = function (empId) {
    var v = views(), e = V2.employees.emp(v.staff, empId), el = document.getElementById('tackpin'), typed = V2.staff.pinText(el ? el.value : ''); if (!admEmp(v) || !e) return;
    if (!V2.staff.hasPin(e)) { toast('No PIN on file for ' + e.name, true); return; }
    if (pinLocked()) return;
    V2.staff.pinHash(typed, e.pin.salt, V2.staff.pinIter(e.pin)).then(function (hh) {
      staffKit(views(), { me: adm.emp, screen: tab, pinOf: function (id) { return id === empId ? e.pin.hash : null; }, val: function (id) { return id === 'tackpin' ? hh : ''; }, go: function () { render(); },
        onSave: saveAs(function () { return empId; }) }).signTimeChanges(empId);
      if (hh === e.pin.hash) pinRehash(e, typed); else pinWrong(typed);
    }, function (er) { toast('The PIN could not be checked: ' + er.message, true); });
  };
  /* @timeclock @render @screen — the Clock screen */
  function renderClock() {
    var v = views(), open = openShifts(v), who = clkWho(v), on = who ? open[who.id] : null, since = function (s) { return s && s.in; };
    var rows = Object.keys(open).sort().map(function (emp) { var s = open[emp]; return '<tr><td>' + esc(empName(v, emp)) + '</td><td class="num">' + when(since(s)) + '</td><td class="num">' + hrsOf(Date.now() - (since(s) || Date.now())) + '</td></tr>'; }).join('');
    var owed = (who && (!on || clk.gate)) ? pendingAcks(v, who.id) : [], k0 = owed.length ? V2.payroll.kitFor(v.staff, v.clock, logFold('punches'), null, null) : null;
    var me = !who ? '' : (on && !owed.length)
      ? '<div class="card clock-me"><h2>Bye for now, ' + esc(String(who.name).split(' ')[0]) + '</h2><p><span class="big num">' + hrsOf(Date.now() - (since(on) || Date.now())) + '</span> <span class="muted">this shift · on since ' + when(since(on)) + '</span></p><div class="row"><button class="go" data-act="clk-out">End my shift</button><button class="plain" data-act="clk-cancel">Not yet</button></div>' +
        '<div class="row" style="margin-top:8px"><button class="plain" data-act="clk-closeday" title="For the closing employee: checklist, then the drawer count, then every slip prints, then you are clocked out">🌙 Close the day &amp; clock out — checklist · drawer · slips</button></div></div>'
      : owed.length
      ? '<div class="card clock-me attn"><h2>Your timeclock has been changed</h2>' + (who.lang === 'es' ? '<p><b>Su reloj de horas fue corregido — revise el cambio y firme con su PIN antes de marcar entrada.</b></p>' : '') +
        '<p class="muted">Read the change' + (owed.length > 1 ? 's' : '') + ' below, then type <b>your PIN</b> to accept — this is required before you can clock in.</p>' +
        owed.map(function (a) { return '<div class="note" style="margin:8px 0">' + k0.timeAckSentence(a) + '<div class="muted" style="font-size:12px;margin-top:6px">changed by ' + esc(a.byName || '—') + ' · ' + when(a.at) + '</div></div>'; }).join('') +
        '<form data-form="clkack" class="row"><label>' + (who.lang === 'es' ? 'Su PIN / Your PIN' : 'Your PIN') + '<input id="clkack-pin" name="pin" type="password" inputmode="numeric" autocomplete="off" required></label>' + keysPad('clkack-pin') + '<button class="go">I have read this — accept &amp; clock in</button><button type="button" class="plain" data-act="clk-cancel">Not now (you stay clocked out)</button></form>' +
        '<p class="muted" style="margin-top:8px">Think it\'s wrong? Accept records that you SAW it, not that you agree — then talk to ' + V2.shop.OWNER + '.</p></div>'
      : '<div class="card clock-me"><h2>Welcome, ' + esc(String(who.name).split(' ')[0]) + '</h2><div class="row"><button class="go" data-act="clk-in">Start my shift</button><button class="plain" data-act="clk-cancel">Cancel</button></div></div>';
    var ehRows = Object.keys(open).sort(function (a, b) { return String(empName(v, a)).localeCompare(String(empName(v, b))); }).map(function (emp) { var s = open[emp];
      return '<div class="list-item eh-row"><div>🟢 <b>' + esc(empName(v, emp)) + '</b> <span class="muted">in at ' + new Date(since(s) || Date.now()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ' · ' + hrsOf(Date.now() - (since(s) || Date.now())) + ' this shift</span></div></div>'; }).join('');
    main(me + '<div class="card emp-hub"><h2 style="margin:0 0 4px">👤 Employee Hub</h2>' +
      '<div class="eh-clock" id="ehClock">' + ehClockNow().t + '</div><div class="eh-date muted" id="ehDate">' + ehClockNow().d + '</div>' +
      '<form data-form="clock"><label class="eh-pin-l">Enter your PIN<input id="clk-pin" name="pin" type="password" inputmode="numeric" autocomplete="off" required placeholder="PIN"></label>' + keysPad('clk-pin') +
      '<button class="go eh-punch">🕐 CLOCK IN / OUT</button></form>' +
      '<div class="row eh-two"><button class="plain" data-act="hub-me">📊 My hours &amp; pay</button><button class="plain" data-act="hub-rights">⚖ My rights</button></div>' +
      (v.staff.employees.length ? '' : '<p class="warn" style="margin:10px 0 0">No employees have reached this tablet yet.</p>') +
      '<div class="eh-on"><b>On the clock</b>' + (ehRows || '<p class="muted" style="margin:6px 0 0">Nobody is clocked in.</p>') + '</div></div>');
    ehClockTick();
    setTimeout(function () { var el = document.getElementById('clkack-pin') || document.getElementById('clk-pin'); if (el && document.activeElement !== el && !typing()) el.focus(); }, 0);
  }
  /* @timeclock @keyboard — on the Employee Hub a number typed with the cursor anywhere else goes into the PIN box */
  document.addEventListener('keydown', function (e) {
    if (tab !== 'clock' || e.ctrlKey || e.altKey || e.metaKey || !/^[0-9]$/.test(e.key)) return;
    var ae = document.activeElement; if (ae && ['INPUT', 'TEXTAREA', 'SELECT'].indexOf(ae.tagName) >= 0) return;
    if (document.querySelector('.cf-card, #modalRoot > *')) return;
    var el = document.getElementById('clkack-pin') || document.getElementById('clk-pin'); if (!el) return;
    e.preventDefault(); el.focus(); el.value = String(el.value || '') + e.key;
  });
  /* @timeclock @render */
  function ehClockNow() { var n = new Date(); return { t: n.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), d: n.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) }; }
  /* @timeclock @render */
  function ehClockTick() {
    if (window.__ehT) return;
    window.__ehT = setInterval(function () { var c = document.getElementById('ehClock'); if (!c) { clearInterval(window.__ehT); window.__ehT = null; return; } var x = ehClockNow(); c.textContent = x.t; var d = document.getElementById('ehDate'); if (d) d.textContent = x.d; }, 1000);
  }
  var hubEmp = null;
  var hubAt = 0;
  /* @employee @permission — whether this person opened My hours & pay with their own PIN in the last 15 minutes */
  function hubOwn(id) { return !!id && id === hubEmp && Date.now() - hubAt < 15 * 60000; }
  /* @employee @payroll */
  function myShifts(v, id) { return entriesOf(v, id, { start: 0, end: Infinity }); }
  /* @employee @timeclock — one person's time clock fix requests */
  function myFixes(id) { return logFold('timefix').list.filter(function (f) { return f.empId === id; }); }
  /* @employee @settings — the person's language, as the hub chooses it */
  function myLang(v, id) { var k = hubKit(v, V2.employees.emp(v.staff, id)); return k.ehLangFor(k.emp(id)); }
  /* @employee @render — under My hours & pay */
  function hubMoreHtml(v, id) { var W = V2.myhours.words(myLang(v, id)), n = myFixes(id).filter(function (f) { return f.status === 'pending'; }).length;
    return '<div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button class="go" onclick="empHistory(' + jsArg(id) + ')">' + esc(W.open) + '</button>' + (n ? '<span class="muted">⏱ ' + n + ' ' + esc(W.waiting) + '</span>' : '') + '</div>'; }
  /* @employee @render — the person's whole history */
  window.empHistory = function (id, sel) { var v = views(); if (!hubOwn(id)) { toast('Open My hours & pay with your PIN first', true); return; }
    window.__v1modal(V2.myhours.historyHTML(V2.employees.emp(v.staff, id), myShifts(v, id), myFixes(id), { lang: myLang(v, id), sel: sel == null ? null : Number(sel) })); };
  /* @employee @timeclock — the ask box for one shift */
  window.empFixAsk = function (id, sid) { var v = views(); if (!hubOwn(id)) { toast('Open My hours & pay with your PIN first', true); return; }
    var sh = sid ? myShifts(v, id).filter(function (x) { return x.id === sid; })[0] : null; if (sid && !V2.myhours.askable(sh, myFixes(id))) { toast(V2.myhours.words(myLang(v, id)).eWait, true); return; }
    window.__v1modal(V2.myhours.fixFormHTML(V2.employees.emp(v.staff, id), sh, { lang: myLang(v, id) })); };
  /* @employee @timeclock @fact — sends the ask as timefix.requested under the person's own name */
  window.empFixSend = function (id, sid) { var v = views(); if (!hubOwn(id)) { toast('Open My hours & pay with your PIN first', true); return; }
    var lang = myLang(v, id), W = V2.myhours.words(lang), sh = sid ? myShifts(v, id).filter(function (x) { return x.id === sid; })[0] : null; if (sid && !sh) { toast(W.eWait, true); return; }
    var val = function (k) { var el = document.getElementById(k); return el ? String(el.value || '') : ''; }, ni = fromLocal(val('tfIn')), no = fromLocal(val('tfOut')), why = val('tfWhy');
    var bad = V2.myhours.checkFix(sh, ni, no, why, myFixes(id), Date.now(), lang); if (bad) { toast(bad, true); return; }
    var rid = uid('tf'); if (!rec('timefix.requested', rid, V2.myhours.fixPayload(rid, id, sh, ni, no, why), id)) return;
    toast(W.sent); syncNow(); window.empHistory(id, V2.myhours.periodOf(ni).start); };
  /* @employee @print — one pay period as a page of its own, printed from the browser */
  window.empHistPrint = function (id, sel) { var v = views(); if (!hubOwn(id)) { toast('Open My hours & pay with your PIN first', true); return; }
    var w = window.open('', '_blank'); if (!w) { toast('The browser blocked the print window — allow pop-ups for this page', true); return; }
    w.document.write(V2.myhours.reportHTML(V2.employees.emp(v.staff, id), myShifts(v, id), myFixes(id), { lang: myLang(v, id), sel: Number(sel) })); w.document.close(); w.focus(); w.print(); };
  /* @employee @timeclock @payroll — the Employee Hub kit */
  function hubKit(v, who) { return V2.emphub.kitFor(v.staff, v.clock, logFold('punches'), logFold('timeoff'), { can: function (r) { return !!(who && V2.staff.can(who, r, v.staff.rolePerms)); }, empName: function () { return who ? who.name : ''; }, printText: function (t) { window.printText(t); }, homeStore: function () { return Number(store()) || 1; },
    verse: !(v.pricebook && v.pricebook.bibleVerse === false), minWage: (v.pricebook && v.pricebook.minWage) || null  , modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, val: function (id) { var el = document.getElementById(id); return el ? String(el.value || '') : ''; }, toast: function (m) { toast(m); }, localStorage: window.localStorage,
    empHub: function () { window.closeModal(); render(); }, go: function () { window.closeModal(); render(); }, window: window, document: document, logoHdr: function (w) { return V2.stores.logo('alt="' + V2.shop.NAME + '" style="max-width:' + (w || 150) + 'px;height:auto"'); }, onSave: saveAs(function () { return who && who.id; }) }); }
  window.DB = window.DB || { employees: [] }; window.openClock = window.openClock || function () { return null; };
  /* @timeclock @print — a person's own hours on a time slip */
  window.printTimeSlip = function () { var v = views(), k = hubKit(v, hubEmp ? V2.employees.emp(v.staff, hubEmp) : null), e = hubEmp ? k.emp(hubEmp) : null; if (!e) return; k.printTimeSlip(e, k.openClock(e.id)); };
  /* @timeclock @print @settings — a person's choice of a time slip at every clock-out */
  window.setPrintSlip = function (empId, on) { var v = views(); hubKit(v, hubEmp ? V2.employees.emp(v.staff, hubEmp) : null).setPrintSlip(hubEmp || empId, on); };
  /* @employee @docs — the employee rights sheet in the chosen language */
  window.empRights = function (lang) { var v = views(); hubKit(v, hubEmp ? V2.employees.emp(v.staff, hubEmp) : null).empRights(lang); };
  /* @employee @timeclock — opens a person's time-off request box */
  window.empTimeOffModal = function (id) { var v = views(); hubKit(v, V2.employees.emp(v.staff, id)).empTimeOffModal(id); };
  /* @employee @timeclock — saves a time-off request */
  window.empTimeOffSave = function (id) { var v = views(); if (id !== hubEmp) { toast('Open My hours & pay with your PIN first', true); return; } hubKit(v, V2.employees.emp(v.staff, id)).empTimeOffSave(id); };
  /* @employee @permission — a manager or the owner approves or denies a time-off request with a PIN holding the employees right */
  window.timeOffDecide = function (id, ok) { pinAsk({ title: (ok ? 'Approve' : 'Deny') + ' time off', sub: 'A manager or the owner decides.', ok: ok ? '✅ Approve' : '✖ Deny', need: 'employees', gate: 'time off ' + id, go: function (emp, v) { hubKit(v, emp).timeOffDecide(id, ok); render(); } }); };
  /* @checklist @drawer @timeclock */
  function cdKit(v, who) {
    var ckF = logFold('checklist'), ck = V2.checklistKit.kitFor(ckF, v.staff, v.pricebook, { store: store(), empId: who && who.id, window: window });
    var stores = Object.keys(v.pricebook.stores || {}).map(function (k) { return V2.admin.v1Store(v.pricebook.stores[k]); });
    return V2.closeday.kitFor(ckF, ck, v.staff, stores, { window: window, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); },
      go: function (t) { clk = null; leaveTab(t); tab = t; render(); }, empName: function () { return who ? who.name : ''; }, homeStore: function () { return Number(store()) || 1; },
      getOpenDrawer: function () { return views().money.drawers.filter(function (d) { return d.open && String(d.store) === String(store()); })[0] || null; },
      drawerProdDo: function () { window.drawerProdDo(); }, openClock: function (id) { return openShifts(views())[id] || null; },
      clockOutCommit: function (id) { clk = { empId: id, at: Date.now() }; clockAct('clk-out'); },
      onMarks: function (facts) { facts.forEach(function (f) { rec(f.type, f.key, f.payload, who && who.id); }); syncNow(); } });
  }
  /* @timeclock @employee — who is partway through Close the Day on this tablet, or nobody */
  function cdWho() { var cd = window.__closeDay, v = views(); return cd ? V2.employees.emp(v.staff, cd.empId) : null; }
  /* @checklist — ticks one of today's checklist tasks inside the Close the Day wizard */
  window.closeDayTick = function (tid) { var w = cdWho(); if (w) cdKit(views(), w).closeDayTick(tid); };
  /* @drawer @checklist — Close the Day's step onto the ordinary drawer count and close */
  window.closeDayDrawer = function () { var w = cdWho(); if (w) cdKit(views(), w).closeDayDrawer(); else window.closeModal(); };
  /* @drawer @timeclock — after the drawer closes, Close the Day picks back up */
  window.closeDayAfterDrawer = function () { var w = cdWho(); if (w) cdKit(views(), w).closeDayAfterDrawer(); else window.__closeDay = null; };
  /* @timeclock @render — the good-morning card */
  function clockWelcome(v, who) { var hk = hubKit(v, who), e = hk.emp(who.id); if (e) hk.clockInWelcome(e, 'home'); }
  /* @timeclock @render — the goodbye card */
  function clockGoodbye(v, who) { hubKit(v, who).clockOutScreen(who.id); }
  /* @timeclock */
  window.clockOutCommit = function (empId) { if (window.__ehOutArmAt && Date.now() - window.__ehOutArmAt < 400) return; window.closeModal(); clk = { empId: empId, at: Date.now() }; clockAct('clk-out'); };
  /* @timeclock @checklist — starts Close the Day for someone on the clock */
  window.closeDayStart = function (empId) { var v = views(), w = V2.employees.emp(v.staff, empId); if (w && openShifts(v)[empId]) cdKit(v, w).closeDayStart(empId); else window.closeModal(); };
  /* @timeclock */
  window.clockInCommit = function (empId) { if (window.__ehArmAt && Date.now() - window.__ehArmAt < 400) return; window.closeModal(); clk = { empId: empId, at: Date.now() }; clockAct('clk-in'); };
  /* @timeclock — clocks the person on the Clock screen in or out, or starts Close the Day */
  function clockAct(act) {
    var v = views(), who = clkWho(v); if (act === 'clk-cancel' || !who) { clk = null; render(); return; }
    var at = Date.now(), on = openShifts(v)[who.id];
    if (act === 'clk-in') { if (on) toast(who.name + ' is already on the clock'); else if (pendingAcks(v, who.id).length) { toast('Sign off the change to your time first', true); render(); return; } else if (rec('clock.in', who.id, { empId: who.id, at: at }, who.id)) { toast(who.name + ' — shift started'); bdHereNote(who.id, who.name + ' — shift started'); } }
    if (act === 'clk-closeday') { if (!on) { toast(who.name + ' is not on the clock'); clk = null; render(); return; } cdKit(v, who).closeDayStart(who.id); return; }
    if (act === 'clk-out') {
      if (!on) toast(who.name + ' is not on the clock');
      else if (on.v2) { if (rec('clock.out', who.id, { empId: who.id, at: at, shiftId: on.v2 }, who.id)) toast(who.name + ' — shift ended'); }
      else { var r1 = logFold('punches').rowById.get(on.v1), done = Object.assign({}, r1, { out: at }); delete done.src; if (rec('punch.row', on.v1, done, who.id)) toast(who.name + ' — shift ended'); }
      if (on && who.printSlip) { try { var hk = hubKit(views(), who), he = hk.emp(who.id); if (he) hk.printTimeSlip(he, { in: on.in || at, out: at }); } catch (_e) {} }
      if (on) { try { drawerReminder(who); } catch (_e) {} }
    }
    clk = null; if ((act === 'clk-in' || act === 'clk-out') && tab !== 'home') openTab('home'); else render(); syncNow();
  }

  var srch = { q: '', hsl: null }, srchKit = null, srchN = -1;
