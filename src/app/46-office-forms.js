/* @payroll @timeclock @fact — the office: saving its forms (src/app/46-office-forms.js) */
  /* @payroll @timeclock @admin @fact */
  function admHol(v, act, empId, ref, hrs, why) {
    var e = V2.employees.emp(v.staff, empId); if (!e || !(ref > 0)) { render(); return; }
    if (!admCan(v, 'payroll')) { toast('🔒 Holiday hours need someone allowed payroll', true); return; }
    var k = payrollKit(v, ref), p = k.payPeriodOf(ref), auto = k.holidayAuto(empId, p), have = (e.holUsed || {})[String(p.start)], now = have == null ? auto : have;
    if (act === 'adm-hol') { window.__v1modal(V2.paydesk.holBox({ empId: empId, name: e.name, label: k.payrollRange(p), start: p.start, days: k.holidaysIn(p.start, p.end).map(function (h) { return h.name; }), auto: auto, now: now, typed: have != null })); return; }
    var clear = act === 'adm-hol-auto', r = V2.paydesk.holOf(e, p.start, clear ? null : hrs, why); if (r.refused) { toast(r.refused, true); return; }
    var said = 'holiday hours ' + now.toFixed(2) + ' ⇒ ' + (clear ? auto.toFixed(2) + ' (automatic)' : r.now.toFixed(2)) + ' for ' + k.payrollRange(p);
    pinAsk({ title: 'Payroll edit — ' + e.name, sub: said.charAt(0).toUpperCase() + said.slice(1) + '. ' + (clear ? '' : r.why), ok: 'Save the payroll edit', need: 'payroll', gate: 'holiday hours', go: function (pe, v2) {
      var r2 = V2.paydesk.holOf(V2.employees.emp(v2.staff, empId) || e, p.start, clear ? null : hrs, why); if (r2.refused) { toast(r2.refused, true); return; }
      if (rec('employee.set', empId, { empId: empId, set: r2.set, why: r2.why, log: { type: 'PAYROLL EDIT', detail: e.name + ' · ' + said + ' · ' + r2.why } }, pe.id)) { window.closeModal(); admDone('Holiday hours saved'); } } });
  }
  /* @payroll @timeclock @admin */
  function admBack(v, empId, sid) {
    if (!admCan(v, 'payroll')) { toast('🔒 Fixing time needs someone allowed payroll', true); return; }
    var all = entriesOf(v, empId, { start: 0, end: Infinity }), x = all.filter(function (e) { return e.id === sid; })[0]; if (!x || !x.voided) { render(); return; }
    if (!x.out) { toast('That shift never had a clock-out — use + Add a shift the clock missed, with its times', true); return; }
    var over = all.filter(function (e) { return e.id !== sid && !e.voided && e.in < x.out && (e.out || Date.now()) > x.in; })[0]; if (over) { toast('It would overlap another shift of theirs (' + V2.payroll.shiftWords(over.in, over.out) + ') — fix or void that one first', true); return; }
    askBox({ title: 'Bring this shift back — ' + empName(v, empId), message: V2.payroll.shiftWords(x.in, x.out) + '. It counts and is paid again.', label: 'Why (it goes on the Activity log)', value: '', required: true, ok: 'Next' }, function (said) {
      pinAsk({ title: 'Bring this shift back — ' + empName(v, empId), sub: V2.payroll.shiftWords(x.in, x.out) + '. It counts and is paid again.', ok: 'Bring it back', need: 'payroll', gate: 'entry void taken back', go: function (pe) { ppWrite('back', empId, x, x.in, x.out, pe, String(said || '').trim().slice(0, 200)); } }); });
  }
  /* @admin @permission @input — every Admin form */
  function admSubmit(kind, d, id) {
    var v = views(), r, e;
    if (kind === 'adm-hol') { admHol(v, 'save', id, Number(d.get('ref')), d.get('hrs'), d.get('why')); return; }
    if (kind === 'adm-fixas') { var fx2 = logFold('timefix').byId.get(id), fIn = fromLocal(d.get('in')), fOut = fromLocal(d.get('out')); if (!fx2) return;
      if (!fIn || !fOut) { toast('Enter both times', true); return; } if (fOut <= fIn) { toast('The clock-out comes after the clock-in', true); return; } if (V2.payroll.longShift(fIn, fOut)) { toast('That is more than 24 hours — fix it under Time entries', true); return; }
      admFixDecide(v, id, true, { in: fIn, out: fOut, note: String(d.get('note') || '').trim().slice(0, 200) }); return; }
    if (kind === 'adm-off') {
      if (!(e = admMay(v, 'employees', 'time off'))) return; var offT = id ? logFold('timeoff').byId.get(id) : null; if (id && !offT) { window.closeModal(); render(); return; }
      var offF = { emp: d.get('emp'), from: d.get('from'), to: d.get('to'), status: d.get('status'), why: d.get('why') }, offN = function (x) { return empName(v, x); }, offI = uid('to');
      r = V2.paydesk.offOf(offF, offT, offI, e.name, offN); if (r.refused) { toast(r.refused, true); return; }
      pinAsk({ title: offT ? 'Change this time off' : 'Enter this time off', sub: r.words, ok: 'Save', need: 'employees', gate: 'time off by hand', go: function (pe) {
        if (V2.paydesk.offOf(offF, offT, offI, pe.name, offN).facts.every(function (f) { return rec(f.type, f.key, f.payload, pe.id); })) { window.closeModal(); admDone(offT ? 'Time off changed' : 'Time off saved'); } } }); return;
    }
    if (kind === 'adm-payrules') {
      if (!admIsOwner(v)) { toast('🔒 Only the owner changes the holiday pay rules', true); return; }
      r = V2.paydesk.rulesOf({ prDay: d.getAll('prDay'), prOwn: d.getAll('prOwn'), prNew: d.get('prNew'), prNewName: d.get('prNewName'), prNewYear: d.get('prNewYear'), prWho: d.get('prWho'), prOver: d.get('prOver'), prCap: d.get('prCap'), prFrom: d.get('prFrom') }, v.pricebook.payRules, isoDay(new Date()));
      if (r.refused) { toast(r.refused, r.refused !== 'Nothing changed'); return; } var prR = r;
      pinAsk({ title: 'Holiday pay rules', sub: prR.words + '.' + (prR.past ? V2.paydesk.PAST_PAY : ''), ok: 'Save the rules', ownerOnly: true, gate: 'holiday pay rules', go: function (o) { if (rec('pricebook.settings.set', 'settings', { payRules: prR.payRules, log: { type: 'Holiday pay rules', detail: prR.words } }, o.id)) admDone('Holiday pay rules saved'); } }); return;
    }
    if (kind === 'adm-payyear') {
      if (!admIsOwner(v)) { toast('🔒 Only the owner changes these', true); return; }
      r = V2.paydesk.yearOf({ pyVac: d.get('pyVac'), pyWage: d.get('pyWage'), pyMonth: d.get('pyMonth') }, v.pricebook, isoDay(new Date())); if (r.refused) { toast(r.refused, r.refused !== 'Nothing changed'); return; } var pyR = r;
      pinAsk({ title: 'Vacation and minimum wage', sub: pyR.words.join('. ') + '.', ok: 'Save these', ownerOnly: true, gate: 'year-end vacation', go: function (o) { if (rec('pricebook.settings.set', 'settings', Object.assign({}, pyR.set, { log: { type: 'Pay settings', detail: V2.paydesk.fit('', pyR.words, 300) } }), o.id)) admDone('Saved'); } }); return;
    }
    if (kind === 'adm-textwords') {
      if (!(e = admMay(v, 'settings', 'change what the texts say'))) return;
      r = V2.textwords.read(function (n) { return d.get(n); }, v.pricebook); if (r.refused) { toast(r.refused, r.refused !== 'Nothing changed'); return; } var twR = r;
      pinAsk({ title: 'What the texts say', sub: 'A customer would read: ' + twR.show.join(' · '), ok: 'Save the words', need: 'settings', gate: 'words of the texts', go: function (o) { if (rec('pricebook.settings.set', 'settings', { textWords: twR.textWords, log: { type: 'Words of the texts', detail: V2.paydesk.fit('', twR.words, 1500) } }, o.id)) admDone('The words are saved'); } }); return;
    }
    if (kind === 'adm-item') {
      if (!(e = admMay(v, 'prices', 'save an item'))) return;
      r = V2.admin.savePrice({ name: d.get('name'), service: d.get('service'), cat: d.get('cat'), price: d.get('price'), pieces: d.get('pieces'), rack: d.get('rack'), station: d.get('station'), askPrice: d.get('askPrice') === 'on', warn: d.get('warn') || '' }, id ? V2.pricebook.item(v.pricebook, id) : null, uid('i'));
      if (r.refused) { toast(r.refused, true); return; }
      if (rec('pricebook.item.set', r.payload.itemId, r.payload, e.id)) admDone(id ? 'Item updated' : 'Item added ✓'); return;
    }
    if (kind === 'adm-up') {
      if (!(e = admMay(v, 'prices', 'save an upcharge'))) return;
      var upWas = id ? v.pricebook.upcharges.filter(function (x) { return x.upId === id; })[0] : null, hasAuto = d.get('hasAuto') === '1';
      r = V2.admin.saveUpcharge({ name: d.get('name'), level: d.get('level'), basis: d.get('basis'), amount: d.get('amount'), press: d.get('press'), creaseOnly: !!d.get('creaseOnly'), follows: !!d.get('follows'), auto: hasAuto ? !!d.get('auto') : null, maxStack: d.get('maxStack') || '' }, upWas, uid('u'), v.pricebook.upcharges);
      if (r.refused) { toast(r.refused, true); return; }
      if (rec('pricebook.upcharge.set', r.payload.upId, r.payload, e.id)) {
        if (hasAuto && !!(upWas && upWas.auto) !== !!r.payload.auto && !!v.pricebook.hslFree !== !r.payload.auto) rec('pricebook.settings.set', 'settings', { hslFree: !r.payload.auto }, e.id);
        admDone('✓ Saved' + (hasAuto && !!r.payload.auto !== !!(upWas && upWas.auto) ? (r.payload.auto ? ' — ' + r.payload.name + ' is automatic on new tags now' : ' — ' + r.payload.name + ' is by hand again') : ''));
      }
      return;
    }
    if (kind === 'adm-store') {
      if (!(e = admMay(v, 'settings', 'save a store'))) return;
      r = V2.admin.saveStore(Object.assign({ name: d.get('name'), tax: d.get('tax'), zip: d.get('zip'), addr: d.get('addr') }, V2.shopform.readStore(d)), id ? v.pricebook.stores[id] : null, Object.keys(v.pricebook.stores).map(function (k) { return v.pricebook.stores[k]; }));
      if (r.refused) { toast(r.refused, true); return; }
      if (rec('pricebook.store.set', r.payload.storeId, r.payload, e.id)) admDone(r.payload.name + ' saved · sales tax ' + pct(r.payload.taxRate)); return;
    }
    if (kind === 'adm-ppsave') {
      if (!admCan(v, 'payroll')) { toast('🔒 Fixing time needs someone allowed payroll', true); return; }
      var ni = fromLocal(d.get('in')), no = fromLocal(d.get('out')), pbad = V2.payroll.clockEditCheck(ni, no, Date.now()); if (pbad) { toast(pbad, true); return; }
      if (V2.payroll.longShift(ni, no) && !d.get('long')) { toast('That shift is over 24 hours long — tick the box if that is right', true); return; }
      var pEmp = adm.ppEmp, px = id ? entriesOf(v, pEmp, { start: 0, end: Infinity }).filter(function (e) { return e.id === id; })[0] : null;
      if (id && !px) { toast('That shift is no longer here', true); return; }
      if (!px && !no) { toast('A shift added by hand needs its clock-out', true); return; }
      if (px && !px.v1 && px.out && !no) { toast('A shift that ended cannot be reopened — void it and add the right one', true); return; }
      pinAsk({ title: 'Payroll edit — ' + empName(v, pEmp), sub: (px ? V2.payroll.shiftWords(px.in, px.out) + '  ⇒  ' : 'Add ') + V2.payroll.shiftWords(ni, no), ok: 'Save the payroll edit', need: 'payroll', gate: 'time edit', go: function (pe) { ppWrite(px ? 'edit' : 'add', pEmp, px, ni, no, pe); } }); return;
    }
    if (kind === 'adm-act') { admA = { fe: String(d.get('fe') || ''), fw: String(d.get('fw') || ''), ft: String(d.get('ft') || ''), fd1: String(d.get('fd1') || ''), fd2: String(d.get('fd2') || ''), q: String(d.get('q') || ''), v1: !!d.get('v1') }; render(); return; }
    if (kind === 'adm-cq') { admC.q = String(d.get('cq') || ''); render(); return; }
    if (kind === 'adm-mq') { admC.mq = String(d.get('mq') || ''); render(); return; }
    if (kind === 'adm-range') { if (!admCan(v, 'reports')) return; var rr = admRange(), fr = String(d.get('rfrom') || ''), tt = String(d.get('rto') || ''); if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(fr)) rr.rfrom = fr; if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(tt)) rr.rto = tt; rr.rsplit = d.get('rsplit') ? '1' : ''; render(); return; }
    if (kind === 'adm-lists') {
      if (!(e = admMay(v, 'settings', 'save the preference lists'))) return;
      r = V2.admin.savePrefLists({ starch: d.get('starch'), pants: d.get('pants'), spotting: d.get('spotting'), colors: d.get('colors'), patterns: d.get('patterns') }, v.pricebook, Object.assign({ starch: V2.prefs.STARCH, pants: V2.prefs.PANTS, spotting: V2.prefs.SPOTTING }, V2.detailedit.lists(null)));
      if (r.refused) { toast(r.refused, r.refused !== 'Nothing changed'); return; }
      if (rec('pricebook.settings.set', 'settings', r.payload, e.id)) admDone('Lists saved'); return;
    }
    if (kind === 'adm-rules') {
      if (!(e = admMay(v, 'settings', 'save the shop rules'))) return;
      r = V2.admin.saveRules(Object.assign(V2.shopform.readRules(d, v.pricebook), { splitSize: d.get('splitSize'), washFold: d.get('washFold'), acctHoldDays: d.get('acctHoldDays'), rackMode: d.get('rackMode'), promiseDays: d.get('promiseDays'), billingDay: d.get('billingDay'), reminderDays: d.get('reminderDays'), storageDays: d.get('storageDays'), autoCloseOn: d.get('autoCloseOn'), autoCloseTime: d.get('autoCloseTime'), storagePct: d.get('storagePct'), washFoldLoad: d.get('washFoldLoad'), stainSeconds: d.get('stainSeconds'), taxEmail: d.get('taxEmail'),
        holDueAlt: d.get('holDueAlt'), holRemove: d.getAll ? d.getAll('holRemove') : null, holClosedDate: d.get('holClosedDate'), holClosedName: d.get('holClosedName'), holDueStores: d.getAll ? d.getAll('holDueStores') : null, holDueFrom: d.get('holDueFrom'), holDueTo: d.get('holDueTo'), holDueDate: d.get('holDueDate'), holDueName: d.get('holDueName') }), v.pricebook);
      if (r.refused) { toast(r.refused, r.refused !== 'Nothing changed'); return; }
      admRulesSave(v, e, r.payload); return;
    }
    if (kind === 'adm-emp') {
      if (!(e = admMay(v, 'employees', 'save an employee'))) return;
      var emps = v.staff.employees, was = id ? V2.employees.emp(v.staff, id) : null, perms = {};
      V2.staff.ABILITIES.forEach(function (a) { perms[a[0]] = String(d.get('perm_' + a[0]) || ''); });
      var change = V2.admin.employeeChange({ name: d.get('name'), role: d.get('role'), pin: d.get('pin'), active: !!d.get('active'), perms: perms, rate: d.get('rate'), dept: d.get('dept'), vacAnnual: d.get('vacAnnual'), lang: d.get('lang'), slip: !!d.get('printSlip')  , mainStore: admIsOwner(v) ? d.get('mainStore') : null }, was);
      var who = e.id, empId = id || uid('e'), raise = V2.paydesk.raiseOf({ rate: d.get('rate'), rateFrom: d.get('rateFrom'), rateDay: d.get('rateDay') }, was, isoDay(new Date())); if (raise.refused) { toast(raise.refused, true); return; }
      (change.pin != null && V2.staff.pinValid(change.pin) ? V2.staff.pinTaken(change.pin, emps, id || null) : Promise.resolve(null)).then(function (taken) {
        var bad = V2.staff.employeeSaveCheck(emps, id || null, change, taken); if (bad) { toast(bad, true); return; }
        return (change.pin != null ? V2.staff.pinRecord(change.pin) : Promise.resolve(null)).then(function (pr) {
          var set = V2.admin.employeeSet(change, was, pr, isoDay(new Date())); if (raise.rates) set.rate = raise.rates[raise.rates.length - 1].rate; if (!Object.keys(set).length) { toast('Nothing changed'); return; }
          if (set.mainStore != null && !Object.prototype.hasOwnProperty.call((v.pricebook && v.pricebook.stores) || {}, set.mainStore)) { toast('That store is not in the price book', true); return; }
          var line = V2.paydesk.fit(change.name + ' · ' + (was ? '' : 'added · '), V2.paydesk.staffWords(was, set, { abilities: V2.staff.ABILITIES, storeName: storeName, rate: raise.words }), 900);
          var openWas = was && was.active === false && set.active === true ? V2.payroll.v1Timeclock(logFold('punches'), v.clock).filter(function (x) { return x.empId === empId && !x.out && !x.voided; })[0] : null;
          if (openWas) { toast('Not saved. ' + change.name + ' never clocked out on ' + new Date(openWas.in).toLocaleDateString([], { month: 'numeric', day: 'numeric', year: '2-digit' }) + ', and switched on again that shift would count every hour since. Set the time they left first, under Time entries (or void it there), then tick Active', true); return; }
          var still = set.active === false ? V2.payroll.v1Timeclock(logFold('punches'), v.clock).filter(function (x) { return x.empId === empId && !x.out && !x.voided && Date.now() - x.in < 45 * 86400000; })[0] : null;
          var save = function (by) { if (rec('employee.set', empId, Object.assign({ empId: empId, set: set, log: { type: 'Employee', detail: line } }, raise.rates ? { rates: raise.rates } : {}), by)) admDone('Employee ' + (id ? 'updated' : 'added') + ': ' + change.name + ' (' + change.role + ')' + (still ? '. ⏰ They are still clocked in since ' + new Date(still.in).toLocaleString([], { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ': set the time they left under Time entries, or those hours are not paid' : '')); };
          var payW = raise.rates || V2.admin.payChanged(change, was) ? (raise.rates ? raise.words.charAt(0).toUpperCase() + raise.words.slice(1) + '.' + (raise.past ? V2.paydesk.PAST_PAY : '') + ' ' : change.rate !== (was.rate || 0) ? 'Pay rate ' + dollars(was.rate || 0) + ' ⇒ ' + dollars(change.rate) + '. ' : '') + (change.vacAnnual !== (was.vacAnnual || 0) ? 'Vacation hours ' + (was.vacAnnual || 0) + ' ⇒ ' + change.vacAnnual + '.' : '') : '';
          if (set.mainStore != null) {
            pinAsk({ title: 'Main store — ' + change.name, sub: storeName(set.mainStore) + (set.mainStoreSince ? ', from today (' + set.mainStoreSince + '): the shifts before today keep their store; the holiday, vacation and payout hours of this pay period go to ' + storeName(set.mainStore) + '.' : ': every day of theirs.') + (payW ? ' ' + payW : ''),
              ok: 'Save', ownerOnly: true, gate: 'main store', go: function (o) { save(o.id); } }); return;
          }
          if (!payW) { savePass(e, function () { save(who); }); return; }
          pinAsk({ title: 'Payroll edit — ' + change.name, sub: payW,
            ok: 'Save the payroll edit', need: 'payroll', gate: 'payroll edit', go: function (pe) { save(pe.id); } });
        });
      }).catch(function (x) { toast('Not saved: ' + x.message, true); });
    }
  }

