/* @permission @employee — the office: the staff list, rights, and what its buttons do (src/app/45-office-staff.js) */
  /* @employee @admin @render — the staff list */
  function admStaffList(v) {
    var sf = v.staff, h = '', abil = V2.staff.ABILITIES;
    var list = sf.employees.slice().sort(function (a, b) { return (a.active === false) - (b.active === false) || String(a.name).localeCompare(String(b.name)); });
    h += '<div class="card"><div class="row between"><h2 style="margin:0">Staff · ' + list.filter(function (x) { return x.active !== false; }).length + ' active</h2><button class="go" data-act="adm-new" data-kind="emp">Add employee</button></div><table><tbody>' +
      list.map(function (x) { var n = Object.keys(x.perms || {}).length; return '<tr class="clickable" data-act="adm-edit" data-kind="emp" data-id="' + esc(x.id) + '"><td' + (x.active === false ? ' class="muted"' : '') + '>' + esc(x.name) + '</td><td>' + roleLabel(x) + '</td><td class="muted">' + (x.active === false ? 'disabled' : V2.staff.hasPin(x) ? 'PIN set' : '<span class="warn">no PIN</span>') + (n ? ' · ' + n + ' personal ' + (n === 1 ? 'setting' : 'settings') : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    h += '<div class="card"><h2>Role permissions</h2><p class="muted">What every Manager and every Staff member can do. The owner always has full access; one person can be set apart under their edit screen.</p>' +
      ['manager', 'staff'].map(function (role) { var have = V2.staff.rolePerms(sf.rolePerms, role); return '<div class="group">' + role.charAt(0).toUpperCase() + role.slice(1) + '</div><div class="chips">' + abil.filter(function (a) { return a[0] !== 'reset' || admIsOwner(v);   }).map(function (a) { var on = have.indexOf(a[0]) >= 0; return '<button class="chip' + (on ? ' on' : '') + '" data-act="adm-role" data-role="' + role + '" data-ab="' + a[0] + '" aria-pressed="' + on + '">' + (on ? '✓ ' : '') + esc(a[1]) + '</button>'; }).join('') + '</div>'; }).join('') + '</div>';
    return h;
  }
  /* @admin @permission @log — whether the Admin person may do this */
  function admMay(v, need, gate) {
    var e = admEmp(v); if (!e) { admLock(); render(); return null; }
    if (V2.staff.can(e, need, v.staff.rolePerms)) return e;
    rec('staff.refused', 'refused', { gate: ('admin: ' + gate).slice(0, 120), why: 'not-allowed', empId: e.id }, e.id); toast('🔒 Not allowed for ' + roleLabel(e) + ' — ask the owner', true); return null;
  }
  /* @admin — an Admin edit finished */
  function admDone(msg) { adm.edit = null; adm.arm = null; toast(msg); render(); syncNow(); }
  /* @admin @permission — Admin's buttons */
  function admAct(act, b) {
    var v = views();
    if (act === 'adm-hol' || act === 'adm-hol-auto') { admHol(v, act, b.dataset.id, Number(b.dataset.ref)); return; }
    if (act === 'adm-off') { var ofT = b.dataset.id ? logFold('timeoff').byId.get(b.dataset.id) : null; if (!admCan(v, 'employees') || (b.dataset.id && !ofT)) { render(); return; }
      window.__v1modal(V2.paydesk.offBox(ofT, v.staff.employees.filter(function (x) { return x.active !== false; }).sort(function (x, y) { return String(x.name).localeCompare(String(y.name)); }), function (id) { return empName(v, id); }, isoDay(new Date()))); return; }
    if (act === 'adm-fixas') { var fa = logFold('timefix').byId.get(b.dataset.id); if (!fa || fa.status !== 'pending') { render(); return; } window.__v1modal(V2.paydesk.fixBox(fa, empName(v, fa.empId), V2.myhours.boxTime)); return; }
    if (act === 'adm-ppback') { admBack(v, adm.ppEmp, b.dataset.id); return; }
    if (act === 'adm-take') { admTake.month = String(b.dataset.m || ''); admTake.err = ''; render(); return; }
    if (act === 'adm-take-load') { admTakeLoad(String(b.dataset.m || ''), String(b.dataset.to || ''), String(b.dataset.pm || ''), String(b.dataset.pto || '')); return; }
    if (act === 'adm-unlock') { pinAsk({ title: 'Open Admin', sub: 'Prices, stores and staff. It locks again when you leave it.', ok: 'Open Admin', need: 'admin', gate: 'admin', go: function admGo(emp) { if (tileGate('admin', emp, function () { leaveTab('admin'); tab = 'admin'; admGo(emp); })) return; adm.emp = emp.id; adm.edit = null; render(); } }); return; }
    if (act === 'adm-lock') { admLock(); render(); return; }
    if (act === 'adm-actcsv') { admActCsv(v); return; }
    if (act === 'adm-actreset') { admA = { fe: '', fw: '', ft: '', fd1: '', fd2: '', q: '', v1: false }; actFcat = ''; render(); return; }
    if (act === 'adm-flag-clock') { leaveTab('clock'); tab = 'clock'; render(); return; }
    if (act === 'adm-flag-home') { leaveTab('home'); tab = 'home'; render(); return; }
    if (act === 'adm-flag-pnp') { pnpKit(views()).list(); return; }
    if (act === 'adm-flag-owed') { leaveTab('owed'); tab = 'owed'; render(); return; }
    if (act === 'adm-longout') {
      var le = admEmp(v), lid = b.dataset.id, lon = openShifts(v)[lid], lat = Date.now(); if (!le || le.role !== 'owner' || !lon) { render(); return; }
      if ((V2.employees.emp(v.staff, lid) || {}).active === false) { toast('Their PIN is switched off, so nobody knows when they left. Set the time under Payroll → Time entries.', true); render(); return; }
      var okL = lon.v2 ? rec('clock.out', lid, { empId: lid, at: lat, shiftId: lon.v2 }, le.id) : (function () { var r1 = logFold('punches').rowById.get(lon.v1), done = Object.assign({}, r1, { out: lat, edited: true, editBy: String(le.name).slice(0, 80), editAt: lat }); delete done.src; return rec('punch.row', lon.v1, done, le.id); })();
      if (okL) toast('Clocked out — review the time on Payroll'); render(); return;
    }
    if (act === 'adm-export') {
      var xe = admEmp(v), xk = b.dataset.kind; if (!xe || xe.role !== 'owner') { toast('🔒 Exports are owner-only', true); return; }
      var dl = function (name, text, mime) { try { var bl = new Blob([text], { type: mime || 'text/plain;charset=utf-8' }), a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e2) {} }, 1500); } catch (e3) { toast('Could not make the file', true); } };
      if (xk === 'facts') { var all = S.log.all(); dl(V2.stores.slug + '-v2-facts-' + V2.exports.kitFor(v, logFold('till'), {})._expStamp() + '.json', JSON.stringify({ station: S.id, exportedAt: Date.now(), facts: all }), 'application/json'); rec('audit.export', 'facts', { kind: 'facts', rows: all.length, by: String(xe.name).slice(0, 80) }, xe.id); toast('⬇ Full backup downloaded'); return; }
      V2.exports.kitFor(withAll(v), logFold('till'), { isOwner: function () { return true; }, empName: function () { return xe.name; }, toast: function (m) { toast(m); }, dlBlob: dl,
        logEvent: function () { rec('audit.export', xk, { kind: xk, by: String(xe.name).slice(0, 80) }, xe.id); syncNow(); } }).exportCSV(xk);
      return;
    }
    if (act === 'adm-status') { loadHubStatus(true); return; }
    if (act === 'adm-cutoff') { cutOffAsk(b.dataset.id); return; }
    if (act === 'adm-switch') { switchAsk(b.dataset.id, !b.dataset.on); return; }
    if (act === 'adm-cardholds') { cardHolds.msg = ''; loadCardHolds(true); return; }
    if (act === 'adm-cardlook') { admCardLook(b.dataset.key); return; }
    if (act === 'adm-cardrec') { window.collectionResolve(b.dataset.id); return; }
    if (act === 'adm-cardset') { var ce = admEmp(v); if (!ce || (ce.role !== 'owner' && ce.role !== 'manager')) { toast('🔒 The owner or a manager settles a card charge', true); return; } admCardSettle(b.dataset.key, b.dataset.verdict); return; }
    if (act === 'adm-alert-allseen') { var aa = admEmp(v); if (!aa || aa.role !== 'owner') { toast('🔒 Owners only', true); return; }
      var openKeys = ((hubStat.data && hubStat.data.alerts && hubStat.data.alerts.list) || []).filter(function (r) { return !r.seen; }).map(function (r) { return r.key; });
      if (!openKeys.length) { toast('No open alerts'); return; }
      var seenOne = function (i, okN) { if (i >= openKeys.length) { toast('✓ ' + okN + ' of ' + openKeys.length + ' alert(s) marked seen', okN < openKeys.length); loadHubStatus(true); return; }
        fetch('/v2/alerts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, op: 'seen', key: String(openKeys[i]), by: String(aa.name || '').slice(0, 60) }) }).then(function (r) { return r.json(); })
          .then(function (j) { seenOne(i + 1, okN + (j && j.ok ? 1 : 0)); }, function () { seenOne(i + 1, okN); }); };
      seenOne(0, 0); return; }
    if (act === 'adm-alert-seen') { var ae = admEmp(v); if (!ae || ae.role !== 'owner') { toast('🔒 Owners only', true); return; }
      fetch('/v2/alerts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, op: 'seen', key: String(b.dataset.key || ''), by: String(ae.name || '').slice(0, 60) }) }).then(function (r) { return r.json(); }).then(function (j) { if (!(j && j.ok)) toast('The hub did not take it: ' + ((j && (j.refused || j.error)) || 'no answer'), true); loadHubStatus(true); }, function () { toast('The hub did not answer', true); }); return; }
    if (act === 'adm-mailcheck') { var me3 = admEmp(v); if (!me3 || me3.role !== 'owner') { toast('🔒 Owners only', true); return; } admMailCheck(); return; }
    if (act === 'adm-qbcheck' || act === 'adm-qbconnect') { var me4 = admEmp(v); if (!me4 || me4.role !== 'owner') { toast('🔒 Owners only', true); return; } admQbCheck(act === 'adm-qbconnect', me4.id); return; }
    if (act === 'adm-numbering') {
      var ne = admEmp(v); if (!ne || ne.role !== 'owner') { toast('🔒 Owners only', true); return; }
      var toV1 = v.pricebook.numbering !== 'v1';
      if (!window.confirm(toV1 ? 'Use the shop\'s store-mm-dd-yy order numbers from now on?\n\nOnly while no other system is taking orders — otherwise two systems could hand out the same number.' : 'Go back to V2-… numbers?\n\nOnly for a flip-back, when the old system is taking orders again.')) return;
      if (rec('pricebook.settings.set', 'settings', { numbering: toV1 ? 'v1' : 'v2' }, ne.id)) toast(toV1 ? '🔢 New orders now take the shop\'s store-mm-dd-yy numbers' : '🔢 New orders take V2-… numbers');
      render(); syncNow(); return;
    }
    if (act === 'adm-copen') { window.customerCard(b.dataset.id); return; }
    if (act === 'adm-prop-ok' || act === 'adm-prop-all') {
      var pe = admEmp(v); if (!pe || pe.role !== 'owner') { toast('🔒 Only the owner approves suggested store credit', true); return; }
      var pOpen = creditProposalsOpen(v), pIds = act === 'adm-prop-all' ? pOpen.map(function (x) { return x.id; }) : [String(b.dataset.id || '')], pList = pOpen.filter(function (x) { return pIds.indexOf(x.id) >= 0; });
      if (!pList.length) { toast('Nothing waiting — it was already decided', true); render(); return; }
      var pTot = pList.reduce(function (s, x) { return s + x.cents; }, 0);
      if (!window.confirm('Give ' + pList.length + ' store credit' + (pList.length === 1 ? '' : 's') + ', ' + money(pTot) + ' in all, under your name (' + pe.name + ')?\n\nEach keeps its reason; it comes off what they owe at pickup.')) return;
      var pDone = creditProposalsApprove(v, pe, pList.map(function (x) { return x.id; }));
      toast(pDone.n === pList.length ? '🎟 ' + pDone.n + ' store credit' + (pDone.n === 1 ? '' : 's') + ' given — ' + money(pDone.cents) : '⚠ ' + pDone.n + ' of ' + pList.length + ' given — the rest were refused (see the red line)', pDone.n !== pList.length);
      render(); syncNow(); return;
    }
    if (act === 'adm-prop-no') {
      var de = admEmp(v), dId = String(b.dataset.id || ''), dx = creditProposalsOpen(v).filter(function (x) { return x.id === dId; })[0];
      if (!de || de.role !== 'owner') { toast('🔒 Only the owner declines suggested store credit', true); return; }
      if (!dx) { toast('Nothing waiting — it was already decided', true); render(); return; }
      if (dx.cpOrder && !dx.copy) { toast('✗ Not declined: the card took this ' + money(dx.cents) + ' more than it can pay for now (CardPointe order ' + dx.cpOrder + ') — it is owed back to the customer as store credit, so declining it would keep their money. ✓ Approve gives it to them as store credit.', true); return; }
      askBox({ title: '✗ Decline ' + money(dx.cents) + ' store credit', message: 'Nothing is given. Activity keeps that you declined it.', label: 'Why (optional)', value: '', required: false, ok: 'Decline' }, function (said) {
        var why = String(said || '').trim().split(/\s+/).join(' ').slice(0, 200), pl = { proposalId: dx.id }; if (why) pl.reason = why;
        if (!creditProposalsOpen(views()).some(function (x) { return x.id === dx.id; })) { toast('It was already decided', true); render(); return; }
        if (rec('credit.declined', dx.custId, pl, de.id)) toast('✗ Declined — nothing given'); render(); syncNow(); });
      return;
    }
    if (act === 'adm-credit') {
      var ce = admEmp(v), cid = b.dataset.id, cc = v.customers.filter(function (x) { return x.id === cid; })[0], have = ((v.money.customers || {})[cid] || {}).credit || 0; if (!ce || ce.role !== 'owner' || !cc) { toast('🔒 Store credit is owner-only', true); return; }
      askBox({ title: '🎟 Store credit — ' + admCustName(cc), message: 'Now ' + money(have) + '. Applied automatically at pickup toward what they owe. This is the only place to change it (owner-only, logged).', label: 'Set store credit $', value: (have / 100).toFixed(2), numeric: true, ok: 'Save' }, function (val) {
        var nv = Math.max(0, Math.round((Number(val) || 0) * 100)), vv = views(), h2 = ((vv.money.customers || {})[cid] || {}).credit || 0;
        if (nv === h2) { toast('No change'); return; }
        askBox({ title: '🎟 Why? — ' + admCustName(cc), message: (nv > h2 ? 'Adding ' + money(nv - h2) : 'Taking away ' + money(h2 - nv)) + '. The pickup screen shows these words to whoever hands back their clothes, so they can tell the customer why the credit is there.', label: 'Why (the counter reads this to the customer)', value: '', required: nv > h2, ok: 'Save' }, function (said) {
          var w = String(said || '').trim().split(/\s+/).join(' '), why = (w || ('Store credit set by ' + ce.name + ': ' + money(h2) + ' → ' + money(nv))).slice(0, 200);
          var h3 = ((views().money.customers || {})[cid] || {}).credit || 0; if (h3 !== h2) { toast('Their store credit changed while you typed — open 🎟 again', true); render(); return; }
          if (nv > h2 ? rec('credit.issued', cid, { custId: cid, cents: nv - h2, reason: why }, ce.id) : rec('credit.removed', cid, { custId: cid, cents: h2 - nv, reason: why }, ce.id)) toast('🎟 Store credit set to ' + money(nv));
          render(); syncNow(); });
      });
      return;
    }
    if (act === 'adm-merge') { admC.dupe = b.dataset.id; admC.keep = null; admC.mq = ''; render(); window.scrollTo(0, 0); return; }
    if (act === 'adm-mkeep') { admC.keep = b.dataset.id; render(); return; }
    if (act === 'adm-mback') { admC.keep = null; render(); return; }
    if (act === 'adm-mcancel') { admC.dupe = null; admC.keep = null; render(); return; }
    if (act === 'adm-mdo') {
      var dId = admC.dupe, kId = admC.keep, pre = V2.custadmin.mergePlan(Object.assign({}, withAll(v), { collections: logFold('collections') }), dId, kId, {}); if (pre.refused) { toast(pre.refused, true); return; }
      pinAsk({ title: '🔀 Merge — owner PIN', sub: pre.moved + ' order(s) and the money move to the kept customer.', ok: '🔀 Merge', ownerOnly: true, ownerMsg: 'Merging customers is owner-only', gate: 'owner gate — MERGE customer',
        go: function (owner, v2) { var pl = V2.custadmin.mergePlan(Object.assign({}, withAll(v2), { collections: logFold('collections') }), dId, kId, { by: owner.name }); if (pl.refused) { toast(pl.refused, true); return; }
          var ok = pl.facts.every(function (f) { return rec(f.type, f.key, f.payload, owner.id); }); admC.dupe = null; admC.keep = null; if (ok) toast('🔀 Merged — ' + pl.moved + ' order' + (pl.moved === 1 ? '' : 's') + ' moved'); render(); } });
      return;
    }
    if (act === 'adm-cold') { admC.old = !admC.old; render(); return; }
    if (act === 'adm-cback') { var bid = b.dataset.id, bpl = V2.custadmin.backPlan(v, bid, {}); if (bpl.refused) { toast(bpl.refused, true); return; }
      pinAsk({ title: 'Bring back ' + bpl.name + '?', sub: 'They can be found and rung up again. If they were on the route, put them back on it by hand.', ok: 'Bring back', ownerOnly: true, ownerMsg: 'Bringing a customer back is owner-only', gate: 'owner gate — BRING BACK customer',
        go: function (owner, v2) { var bp = V2.custadmin.backPlan(v2, bid, { by: owner.name }); if (bp.refused) { toast(bp.refused, true); return; } if (bp.facts.every(function (f) { return rec(f.type, f.key, f.payload, owner.id); })) toast('↩ ' + bp.name + ' is back'); render(); } });
      return; }
    if (act === 'adm-cretire') {
      var rid = b.dataset.id, rpre = V2.custadmin.retirePlan(withAll(v), rid, {}); if (rpre.refused) { toast(rpre.refused, true); return; }
      pinAsk({ title: 'Retire this customer?', sub: 'No orders are on file. The record is kept, just no longer offered.' + ((rpre.leaves || []).length ? ' Also: ' + rpre.leaves.join(', ') + '.' : ''), ok: 'Retire',     ownerOnly: true, ownerMsg: 'Retiring a customer is owner-only', gate: 'owner gate — RETIRE customer',
        go: function (owner, v2) { var rp = V2.custadmin.retirePlan(withAll(v2), rid, { by: owner.name }); if (rp.refused) { toast(rp.refused, true); return; } if (rp.facts.every(function (f) { return rec(f.type, f.key, f.payload, owner.id); })) toast('Retired'); render(); } });
      return;
    }
    if (act === 'adm-qr') { if (!admCan(v, 'reports')) return; admQuick(b.dataset.q); render(); return; }
    if (act === 'adm-ppemp') { adm.ppEmp = b.dataset.id; adm.ppEdit = null; adm.arm = null; render(); return; }
    if (act === 'adm-ppfix') { adm.ppEdit = { id: b.dataset.id }; adm.arm = null; render(); return; }
    if (act === 'adm-ppadd') { adm.ppEdit = { id: null }; adm.arm = null; render(); return; }
    if (act === 'adm-ppcancel') { adm.ppEdit = null; render(); return; }
    if (act === 'adm-pparm') { adm.arm = 'pp:' + b.dataset.id; render(); return; }
    if (act === 'adm-ppvoid') {
      var vx = entriesOf(v, adm.ppEmp, { start: 0, end: Infinity }).filter(function (e) { return e.id === b.dataset.id; })[0]; adm.arm = null; if (!vx) { render(); return; }
      pinAsk({ title: 'Void this shift — ' + empName(v, adm.ppEmp), sub: V2.payroll.shiftWords(vx.in, vx.out) + '. It stays on the record, marked VOID, and is never paid.', ok: 'Void the shift', need: 'payroll', gate: 'entry void', go: function (pe) { ppWrite('void', adm.ppEmp, vx, null, null, pe); } }); return;
    }
    if (act === 'adm-pp') { if (!admCan(v, 'reports')) return; adm.ppRef = b.dataset.to === 'now' ? null : Number(b.dataset.to); render(); return; }
    if (act === 'adm-payprint') { if (!admCan(v, 'reports')) return; admPayPrint(v); return; }
    if (act === 'adm-taxprint') { if (!admCan(v, 'reports')) return; admTaxPrint(v); return; }
    if (act === 'adm-sub') { adm.sub = b.dataset.sub; adm.edit = null; adm.arm = null; render(); return; }
    if (act === 'adm-flag-fix') { adm.sub = 'payroll'; adm.edit = null; adm.arm = null; render(); return; }
    if (act === 'adm-fix') { if (b.dataset.ok === '1') { admFixDecide(v, b.dataset.id, true); return; }
      askBox({ title: '✖ Deny the time fix', message: 'Their time stays as it is. They read your words in the Employee Hub.', label: 'Why', value: '', required: true, ok: 'Next' }, function (said) { admFixDecide(views(), b.dataset.id, false, { note: String(said || '').trim().slice(0, 200) }); }); return; }
    if (act === 'adm-reprice') { var vr = views(); if (!admIsOwner(vr)) { toast('🔒 Only the owner re-prices open orders', true); return; } repriceKit(vr).preview(); return; }
    if (act === 'adm-bulk') { var vb = views(); if (!admMay(vb, 'prices', 'change prices')) return; bulkKitP(vb).open(); return; }
    if (act === 'adm-new' || act === 'adm-edit') { adm.edit = { kind: b.dataset.kind, id: act === 'adm-edit' ? b.dataset.id : null }; adm.arm = null; render(); window.scrollTo(0, 0); var i = document.querySelector('.adm-form input'); if (i) i.focus(); return; }
    if (act === 'adm-cancel') { adm.edit = null; adm.arm = null; render(); return; }
    if (act === 'adm-arm') { adm.arm = b.dataset.key; render(); return; }
    if (act === 'adm-retire' && String(b.dataset.key).indexOf('store:') === 0) { admStoreClose(v, String(b.dataset.key).slice(6)); return; }
    if (act === 'adm-retire') {
      var k = String(b.dataset.key), isUp = k.indexOf('up:') === 0, id = k.slice(k.indexOf(':') + 1), e = admMay(v, 'prices', isUp ? 'retire an upcharge' : 'retire an item'); if (!e) return;
      var was = isUp ? v.pricebook.upcharges.filter(function (x) { return x.upId === id; })[0] : V2.pricebook.item(v.pricebook, id);
      var r = isUp ? V2.admin.delUpcharge(was) : V2.admin.delPrice(was); adm.arm = null;
      if (r.refused) { toast(r.refused, true); render(); return; }
      if (rec(isUp ? 'pricebook.upcharge.set' : 'pricebook.item.set', id, r.payload, e.id)) admDone(r.back ? '↩ ' + was.name + ' is back' : '📦 ' + was.name + ' retired — history keeps its name'); else render();
      return;
    }
    if (act === 'adm-role') {
      var e2 = admMay(v, 'employees', 'role permissions'); if (!e2) return;
      var rpN = V2.admin.toggleRolePerm(v.staff.rolePerms, b.dataset.role, b.dataset.ab), rpA = V2.staff.ABILITIES.filter(function (a) { return a[0] === b.dataset.ab; })[0], rpOn = V2.staff.rolePerms(rpN, b.dataset.role).indexOf(b.dataset.ab) >= 0;
      if (b.dataset.ab === 'reset' && !admIsOwner(v)) { toast('🔒 Only the owner gives or takes the right to reset data', true); return; }
      if (rec('staff.roles', 'roles', { rolePerms: rpN, log: { type: 'Role perms', detail: 'Every ' + b.dataset.role + ' · ' + (rpA ? rpA[1] : b.dataset.ab) + ': ' + (rpOn ? 'off ⇒ on' : 'on ⇒ off') } }, e2.id)) { toast('Role permissions saved'); render(); syncNow(); }
    }
  }
  /* @store @admin @permission */
  function admStoreClose(v, id) {
    var e = admMay(v, 'settings', 'close or bring back a store'); if (!e) return; var st = v.pricebook.stores, was = st[id];
    var r = V2.admin.closeStore(was, Object.keys(st).map(function (k) { return st[k]; })); adm.arm = null;
    if (r.refused) { toast(r.refused, true); render(); return; }
    if (rec('pricebook.store.set', id, r.payload, e.id)) admDone(r.back ? '↩ ' + was.name + ' is open again' : was.name + ' is closed for good — everything it did is kept'); else render();
  }
