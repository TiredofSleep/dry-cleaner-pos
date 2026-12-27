/* @order @owner @screen — the office: labor changes, credit proposals, the day at a glance (src/app/39-office-customers.js) */
  /* @admin @store @permission @fact */
  function laborSubmit(kind, d, id) {
    var v = views(), e = admEmp(v), bk = (v.pricebook && v.pricebook.stores) || {}, store = String(d.get('store') || '');
    if (!e) { admLock(); render(); return; }
    if (store && !Object.prototype.hasOwnProperty.call(bk, store)) { toast('That store is not in the price book', true); return; }
    if (kind === 'lab-move') {
      if (!admCan(v, 'payroll')) { toast('🔒 Moving a shift to a store needs someone allowed payroll', true); return; }
      var x = shiftById(v, id); if (!x || x.voided) { toast('That shift is no longer here', true); return; }
      var at = laborStoreOf(v)(x); if (store === at.store && (store || at.why !== 'moved')) { toast('It is already filed there'); return; }
      pinAsk({ title: 'Move this shift — ' + empName(v, x.empId), sub: V2.payroll.shiftWords(x.in, x.out) + ' → ' + (store ? storeName(store) : 'back to the store the rules say'), ok: 'Move it', need: 'payroll', gate: 'shift store',
        go: function (pe) { if (rec('punch.store', x.id, { shiftId: x.id, empId: x.empId, store: store || null }, pe.id)) { adm.ppEdit = null; admDone('Shift moved to ' + (store ? storeName(store) : 'the store the rules say')); } } });
    }
  }
  /* @owner @admin — whether the person Admin is open for is the owner */
  function admIsOwner(v) { var e = admEmp(v); return !!(e && e.role === 'owner'); }
  /* @owner @collections */
  function pnpKit(v) {
    return V2.pnpreview.kitFor(v.orders, v.customers, { v1Cust: V2.print.v1Cust, nameOf: function (id) { var e = V2.employees.emp(v.staff, id); return e ? e.name : ''; }, isOwner: function () { return admIsOwner(v); }, empName: function () { var e = admEmp(v); return e ? e.name : ''; },
      denyMsg: function () { toast('🔒 Only the owner reviews these', true); }, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); } }); }
  /* @owner @collections */
  window.pnpReviewOk = function (oid) { var v = views(), f = pnpKit(v).ok(oid); if (f && rec('order.unpaidReviewed', oid, f, admEmp(v).id)) { syncNow(); render(); } };
  /* @admin @permission — Admin locked */
  function admLock() { adm = { emp: null, sub: adm.sub, edit: null, arm: null, range: adm.range, ppRef: adm.ppRef, ppEmp: adm.ppEmp, ppEdit: null }; }
  /* @admin @employee — the person Admin is open for */
  function admEmp(v) { var e = adm.emp ? V2.employees.emp(v.staff, adm.emp) : null; return e && e.active !== false ? e : null; }
  /* @admin @permission — whether the person Admin is open for has this right */
  function admCan(v, a) { var e = admEmp(v); return !!e && V2.staff.can(e, a, v.staff.rolePerms); }
  /* @render — one option for a picker, selected when it is the current value */
  function opt(val, label, cur) { return '<option value="' + esc(val) + '"' + (String(cur) === String(val) ? ' selected' : '') + '>' + esc(label) + '</option>'; }
  /* @admin @screen @backup */
  function dashKit(v) { var e = admEmp(v); return V2.dash.kitFor({ orders: v.orders, money: v.money, customers: v.customers, pricebook: v.pricebook }, logFold('till'), { isOwner: function () { return !!(e && e.role === 'owner'); }, can: function (r) { return admCan(v, r); }, modal: function (h) { window.__v1modal(h); }, backupBoxFace: function () { return backupKit(false).backupBoxFace(); } }); }
  /* @backup @admin @screen */
  function backupKit(owner) { loadHubStatus(false); return V2.backupbox.kitFor(hubStat.data ? hubStat.data.backup : null, { modal: function (h) { window.__v1modal(h); }, isOwner: function () { return !!owner; } }); }
  /* @admin @screen — Admin → Dashboard */
  function admDash(v) { return '<div class="card v1rep">' + dashKit(v).adminDash() + '</div>'; }
  /* @admin @order — Admin → Loose ends */
  function admLoose(v) { return '<div class="card v1rep">' + dashKit(v).renderLoose() + '</div>'; }
  /* @render */
  window.__v1modal = function (h) { var box = document.getElementById('formbox'); if (!box) { box = document.createElement('div'); box.id = 'formbox'; document.body.appendChild(box); } box.className = 'pin-back'; box.innerHTML = '<div class="card pin-card v1rep cf-card" role="dialog" aria-modal="true">' + h + '</div>';
    var af = box.querySelector('[autofocus]'); if (af) setTimeout(function () { if (document.body.contains(af)) af.focus(); }, 0); };
  /* @ar @admin */
  window.arOpenList = function () { var v = views(); if (!admEmp(v)) return; dashKit(v).arOpenList(); };
  /* @admin @order — an owner or manager takes one order off Loose ends */
  window.looseClear = function (id) {
    var v = views(), e = admEmp(v), o = v.orders.filter(function (x) { return x.id === id; })[0]; if (!o || !e) return;
    if (!(e.role === 'owner' || admCan(v, 'reports') || admCan(v, 'drawer'))) { toast('🔒 Owners and managers clear loose ends', true); return; }
    var c = v.customers.filter(function (x) { return x.id === o.custId; })[0], nm = c ? admCustName(c) : '';
    if (!window.confirm('Clear ' + o.number + (nm ? ' — ' + nm : '') + ' from the loose-ends list? The order stays exactly as it is; this only stops it flagging here as unaccounted-for. Use it for a known or intentional placeholder.')) return;
    if (rec('order.set', id, { orderId: id, set: { looseOk: { at: Date.now(), by: String(e.name || '—').slice(0, 60) } } }, e.id)) toast('✓ Cleared from loose ends');
    adm.sub = 'loose'; render(); };
  /* @order @money @owner */
  window.looseMergeAsk = function (oid, keepId) {
    var v = views(), o = orderById(v, oid), keep = orderById(v, keepId); if (!o || !keep) return;
    var pre = V2.split.mergePlan(o, keep, v.money, logFold('collections'), taxRate(v, keep.store)); if (pre.refused) { toast(pre.refused, true); return; }
    pinAsk({ title: '🔗 Merge ' + o.number + ' → ' + keep.number, sub: 'Everything on ' + o.number + ' (' + (pre.moved.pieces ? pre.moved.pieces + ' piece' + (pre.moved.pieces === 1 ? '' : 's') : 'nothing recorded') + (pre.moved.cents ? ' · ' + money(pre.moved.cents) + ' paid ahead' : '') + ') moves onto ' + keep.number + ', then ' + o.number + ' is voided — kept on file, marked "merged into ' + keep.number + '".', ok: '🔗 Confirm merge', ownerOnly: true, ownerMsg: 'An owner PIN is required to merge', gate: 'owner gate — MERGE ' + o.number,
      go: function (owner, v2) { var o2 = orderById(v2, oid), k2 = orderById(v2, keepId), pl = V2.split.mergePlan(o2, k2, v2.money, logFold('collections'), taxRate(v2, k2 && k2.store)); if (pl.refused) { toast(pl.refused, true); render(); return; }
        var ok = pl.facts.every(function (f) { return rec(f.type, f.key, f.payload, owner.id); }); if (ok) toast('🔗 ' + o2.number + ' merged into ' + k2.number); render(); syncNow(); } });
  };
  /* @order @nav */
  window.voidOrder = function (id) { window.routeOrder(id); };
  /* @backup @admin @screen */
  window.backupReport = function () { loadHubStatus(true); var tries = 0; (function show() { if (hubStat.data || hubStat.err || tries++ > 40) { backupKit(false).backupReport(); return; } setTimeout(show, 100); })(); };
  var admC = { q: '', dupe: null, keep: null, mq: '', old: false };
  /* @customer @admin — the name in a list */
  function admCustName(c) { return nameKit().custListLabel(c).replace(/^, |, $/g, '').trim() || c.business || '(no name)'; }
  /* @customer @store @admin */
  function admCustFinder() {
    var sk = searchKit(), by = {}; sk.DB.customers.forEach(function (x) { by[x.id] = x; }); sk.scope(store(), allStores());
    return { find: function (c, q) { return !q || (!!by[c.id] && sk.custMatches(by[c.id], q)); }, scope: function (c) { return !by[c.id] || sk.inStoreScope(by[c.id]); }, short: sk.storeScopeShort() };
  }
  /* @customer @admin @search — Admin → Customers finds as you type */
  var admCqT = null;
  document.addEventListener('input', function (ev) {
    var t = ev.target; if (!t || (t.id !== 'admcq' && t.id !== 'admmq' && t.id !== 'ovcq')) return;
    var id = t.id; if (id === 'admcq') admC.q = t.value; else if (id === 'ovcq') ovCust.q = t.value; else admC.mq = t.value;
    clearTimeout(admCqT); admCqT = setTimeout(function () { var cur = document.getElementById(id), pos = cur ? cur.selectionStart : null; render(); var n = document.getElementById(id); if (n) { n.focus(); try { if (pos != null) n.setSelectionRange(pos, pos); } catch (e) {} } }, 120);
  });
  /* @report @admin @order @store */
  var admDayOpen = {};
  document.addEventListener('toggle', function (ev) { var t = ev.target; if (t && t.classList && t.classList.contains('dayflow') && t.dataset.day) admDayOpen[t.dataset.day] = t.open; }, true);
  /* @report @admin @order @store */
  function admDayFlow(v) {
    var DAYS = 14, t0 = new Date(); t0.setHours(0, 0, 0, 0); var start = t0.getTime() - (DAYS - 1) * 86400000;
    var fam = function (o) { return 's' + V2.stores.familyOf(o.store); }, cell = function () { return { n: 0, pcs: 0, c: 0, wf: 0 }; }, B = {};
    var side = function () { var x = { all: cell() }; V2.stores.counterIds.forEach(function (id) { x['s' + id] = cell(); }); return x; };
    var wfOf = function (o) { return o.kind === 'washfold' || (o.lines || []).some(function (l) { return l.wfLbs != null || l.wfLoad; }) ? 1 : 0; };
    var slot = function (ms) { var k = isoDate(new Date(ms)); return B[k] || (B[k] = { drop: side(), pick: side() }); };
    var add = function (x, o, pcs, c, wf) { [x.all, x[fam(o)]].forEach(function (k) { k.n++; k.pcs += pcs; k.c += c; k.wf += wf || 0; }); };
    var bagsOf = {}; v.orders.forEach(function (o) { if (o && !o.voided && o.bagOf) (bagsOf[o.bagOf] = bagsOf[o.bagOf] || []).push(o); });
    v.orders.forEach(function (o) {
      if (!o || o.voided) return;
      if (!o.bagOf && o.receivedAt >= start) { var bg = o.status === 'split' ? (bagsOf[o.number] || []) : null;
        add(slot(o.receivedAt).drop, o, bg ? bg.reduce(function (s, x) { return s + pkPcs(x); }, 0) : pkPcs(o), bg ? bg.reduce(function (s, x) { return s + (x.total || 0); }, 0) : (o.total || 0), bg ? bg.reduce(function (s, x) { return s + wfOf(x); }, 0) : wfOf(o)); }
      if (o.pickedAt && o.pickedAt >= start) add(slot(o.pickedAt).pick, o, pkPcs(o), o.total || 0, wfOf(o));
    });
    var line = function (d, p) { return '<span>📥 <b class="num">' + d.n + '</b> drop-off' + (d.n !== 1 ? 's' : '') + ' · <span class="num">' + d.pcs + '</span> pcs' + (d.wf ? ' · 🧺 <span class="num">' + d.wf + '</span> W&amp;F' : '') + ' · <b class="num">' + money(d.c) + '</b></span><span>📤 <b class="num">' + p.n + '</b> pickup' + (p.n !== 1 ? 's' : '') + (p.wf ? ' · 🧺 <span class="num">' + p.wf + '</span> W&amp;F' : '') + ' · <b class="num">' + money(p.c) + '</b></span>'; };
    var rows = '', T = { drop: cell(), pick: cell() };
    for (var i = 0; i < DAYS; i++) { var dm = t0.getTime() - i * 86400000, k = isoDate(new Date(dm)), b = B[k] || { drop: side(), pick: side() };
      ['drop', 'pick'].forEach(function (w) { T[w].n += b[w].all.n; T[w].pcs += b[w].all.pcs; T[w].c += b[w].all.c; T[w].wf += b[w].all.wf; });
      rows += '<details class="dayflow" data-day="' + k + '"' + (admDayOpen[k] ? ' open' : '') + '><summary><b style="min-width:110px">' + esc(new Date(k + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })) + (i === 0 ? ' · today' : '') + '</b>' + line(b.drop.all, b.pick.all) + '</summary>' +
        '<div class="dayflow-split">' + V2.stores.counterIds.map(function (id) { return '<div><b>' + esc(V2.stores.name(id)) + '</b> ' + (V2.stores.routeStoreId != null && id === V2.stores.routeCounter ? '<span class="muted">(with the route)</span> ' : '') + '&nbsp; ' + line(b.drop['s' + id], b.pick['s' + id]) + '</div>'; }).join('') + '</div></details>'; }
    return '<div class="card"><h2 style="margin:0 0 4px">📅 Drop-offs &amp; pickups by day</h2><p class="muted" style="margin:0 0 6px;font-size:13px">The last 14 days. Tap a day for ' + esc(V2.stores.counterNames()) + '. By the order\'s store; a split drop-off counts once.</p>' + rows +
      '<div class="dayflow" style="padding:8px 4px;font-weight:700;display:flex;flex-wrap:wrap;gap:4px 16px"><span style="min-width:110px">14 days</span>' + line(T.drop, T.pick) + '</div></div>';
  }
  /* @credit @money — the suggested store credits still waiting, oldest first */
  function creditProposalsOpen(v) { return ((v.money && v.money.creditProposals) || []).filter(function (x) { return x.status === 'open'; }); }
  /* @credit @render @admin — Admin → Customers' top box */
  function admCreditProposals(v, e) {
    var open = creditProposalsOpen(v); if (!open.length) return '';
    var own = !!(e && e.role === 'owner'), tot = open.reduce(function (s, x) { return s + x.cents; }, 0), cn = function (id) { var c = v.customers.filter(function (x) { return x.id === id; })[0]; return c ? admCustName(c) : id; };
    return '<div class="card" id="adm-credit-props" style="border:2px solid #2e7d32"><div class="row between"><h2 style="margin:0">🎟 Store credit suggested — ' + open.length + ' · ' + money(tot) + '</h2>' +
      (own ? '<button class="go" data-act="adm-prop-all">✓ Approve all ' + open.length + ' — ' + money(tot) + '</button>' : '') + '</div>' +
      '<p class="muted" style="margin:4px 0 8px">Nothing is given until the owner approves it. Approving gives the store credit under your name, with its reason, as 🎟 does; declining gives nothing.' + (own ? '' : ' <b>Owner only.</b>') + '</p>' +
      '<div class="list">' + open.map(function (x) {
        return '<div class="item"><span><b>' + esc(cn(x.custId)) + '</b> · <b>' + money(x.cents) + '</b><br><span class="muted">' + esc(x.reason) + ' · suggested by ' + esc(x.by || '—') + ' · ' + esc(new Date(x.at).toLocaleDateString()) + '</span>' + (x.cpOrder && x.copy ? '<br><span class="muted">💳 CardPointe order ' + esc(x.cpOrder) + ' was booked twice — another booking of it already gave or suggested this ' + money(x.cents) + ' left-over to this customer (two tablets probably pressed before they synced). This is the second booking\'s copy of that left-over: ✗ Decline it — the other store credit stands, so declining keeps nothing of theirs.</span>' : x.cpOrder ? '<br><span class="muted">💳 The card took more than it can pay for now (CardPointe order ' + esc(x.cpOrder) + ') — owed back to the customer as store credit, waiting for the owner: ✓ Approve gives it; it is never declined.</span>' : '')         + '</span>' +
          (own ? '<span class="row" style="gap:6px"><button class="plain" data-act="adm-prop-ok" data-id="' + esc(x.id) + '">✓ Approve</button>' + (x.cpOrder && !x.copy ? '' : '<button class="plain" data-act="adm-prop-no" data-id="' + esc(x.id) + '">✗ Decline</button>') + '</span>' : '') + '</div>'; }).join('') + '</div></div>';
  }
  /* @credit @money — the owner's approval */
  function creditProposalsApprove(v, pe, ids) {
    var n = 0, cents = 0; creditProposalsOpen(views()).filter(function (x) { return ids.indexOf(x.id) >= 0; }).forEach(function (x) {
      if (rec('credit.issued', x.custId, { custId: x.custId, cents: x.cents, reason: (x.reason + ' (suggested by ' + (x.by || '—') + ')').slice(0, 200), proposalId: x.id }, pe.id)) { n++; cents += x.cents; } });
    return { n: n, cents: cents };
  }
