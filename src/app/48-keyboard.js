/* @screen @card @pickup — working without a mouse, and the quick look's search (src/app/48-keyboard.js) */
  /* @card */
  window.payReaderCancel = function (cid) { var cr = window.__cardRun; window.__cardRun = null; if (cr) payHub('cancel', { store: cr.store }); window.closeModal(); if (cid) window.customerCard(cid); };
  /* @pickup @money */
  window.payCashCalc = function (cid) { window.closeModal(); pkCashBox(cid); };
  /* @pickup @card */
  window.payCard = function (cid) { window.closeModal(); pkAct('pk-pay', { dataset: { how: 'card', id: cid } }); };
  /* @card @collections */
  window.pickupDeclineToAR = function (cid) {
    var v = views(), c = v.customers.filter(function (x) { return x.id === cid; })[0]; if (!c) return;
    var p = pkFor(cid); if (p.later || pkLists(c, v).later) { toast('💳 Pay now — pick up later is on: nothing goes out today, so nothing is billed to the account — the orders stay owed', true); return; }
    if (Object.keys(p.pre).length) { toast('💵 Untick the prepay first — billing the account is for clothes going out today', true); return; }
    var L = pkLists(c, v); if (!L.sel.length) { window.closeModal(); render(); return; }
    var msg = window.__cofDeclineMsg || 'declined'; window.__cofDeclineMsg = null;
    var plan = V2.prepay.pickupPlanMany(L.sel, v.money, v.orders, 'account', {}, { note: 'Card on file declined — billed to A/R', payer: pkPayer(v, c) });
    if (plan.refused) { toast(plan.refused, true); return; }
    for (var i = 0; i < plan.facts.length; i++) { var fx = plan.facts[i]; if (!rec(fx.type, fx.key, fx.payload)) { render(); return; } }
    var k = cofKit(views()), kc = k.custById[cid];
    plan.per.forEach(function (x) { if (x.open > 0) k.collectionAdd(k.ar.orderById[x.orderId] || null, kc, x.open / 100, 'card', 'card-declined', msg); });
    k.saveDB();
    pk = { cid: null, excl: {}, pre: {}, mode: null }; window.closeModal();
    toast('📋 ' + money(plan.open) + ' → A/R (card declined) — on the Needs-Collection list'); render(); syncNow();
  };
  /* @card @collections */
  var plNext = 0;
  /* @card @collections @switch */
  function payLinkPollV2() { var t = Date.now(); if (t < plNext || !S || !S.accessToken) return; plNext = t + 15000;
    hubFetch('/api/paylink/pending', {}).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok || !j.paid || !j.paid.length) return; var n = 0;
      j.paid.forEach(function (rec) { var k = cofKit(); window.__payLinkRec = rec; try { if (k.payLinkRecord(rec)) n++; } catch (e) { plBroke(rec, e); } finally { window.__payLinkRec = null; } });
      if (n) { toast('💵 ' + n + ' payment' + (n > 1 ? 's' : '') + ' received by link'); if (tab === 'home' && !typing()) render(); }
    }).catch(function () {}); }
  var plBrokeSeen = {};
  /* @card @collections @error — a paid link this tablet could not book */
  function plBroke(rec, e) {
    var key = String((rec && rec.k) || ''); if (plBrokeSeen[key]) return; plBrokeSeen[key] = 1;
    var what = money(Math.round(Number(rec && rec.amount) || 0)) + ' · ref ' + ((rec && rec.ref) || '—');
    try { trail('money', '⚠ PAID LINK NOT BOOKED · ' + what + ' · ' + String((e && e.message) || e).slice(0, 120), { cid: (rec && rec.cid) || '' }); } catch (x) {}
    toast('⚠ A payment received by link could not be booked here (' + what + ') — the money WAS taken; a manager should check it', true);
  }
  var keysK = null, keysCq = { q: null, n: 0, at: -1 };
  /* @keyboard @nav */
  function keysKit() {
    if (keysK) return keysK;
    keysK = V2.keys.kitFor({ document: document, window: window, history: window.history, sessionStorage: (function () { try { return window.sessionStorage; } catch (e) { return null; } })(),
      nav: keysNav, employees: function () { return S ? views().staff.employees : []; }, topBox: keysTopBox, closeTop: keysCloseTop, appRoot: keysAppRoot,
      quickForm: function () { return document.querySelector('#main form[data-form="neworder"]'); }, inQuickForm: function (el) { return !!(el && el.closest && el.closest('form[data-form="neworder"]')); },
      modal: function (h) { window.__v1modal(h); }, toast: function (m) { toast(m, /^(🏷️ No HSL|No |")/.test(m)); }, navigate: keysGo, render: render, openTab: openTab,
      setQuery: function (k, v) { if (k === 'q') pick.q = String(v == null ? '' : v); else srch.q = String(v == null ? '' : v); },
      search: function () { return S ? Object.assign({}, searchKit(), { quickMatches: cqMatches }) : null; },     orders: function () { return S ? views().orders : []; }, reprint: keysReprint, createOrder: keysCreateOrder,
      updatePromise: function () { keysQuickKeep(true); }, quickKeep: function () { keysQuickKeep(false); }, quickFindHi: keysCustRedraw,
      pickCustomer: function (id) { window.pickCustomer(id); }, startQuick: function (id, o) { if (o && o.hb) hbOpenQuick(id, o); else window.startQuick(id); }, customerCard: function (id) { window.customerCard(id); }, goV1: function (s, p) { window.go(s, p); },
      matchBagCode: function (q) { return S && hbTagLike(q) ? hbKit(views()).matchBagCode(q) : null; }, openBagOrder: function (cid) { return S ? hbKit(views()).openBagOrder(cid) : null; },
      trailSearch: function (v) { try { tlKit().trailSearch(v); } catch (e) {} },
      wizGet: function () { return S && tab === 'route' && rt.door ? doorKit(views()).wizGet() : null; }, wizBack: function () { doorKit(views()).wizBack(); },
      bagSecondAsk: function (cid, ex, mode) { hbKit(views()).bagSecondAsk(cid, ex, mode); }, createExpressBag: function (cid) { hbKit(views()).createExpressBag(cid); render(); }, newDetailOrder: function (id) { window.newDetailOrder(id); },
      newCustomerPrompt: function () { var k = searchKit(); k.state.params.cq = pick.q.trim(); k.newCustomerPrompt(); },
      cust: function (id) { return S ? views().customers.filter(function (x) { return x.id === id; })[0] || null : null; },
      can: function (r) { var v = views(), e = op && op.tab === tab ? V2.employees.emp(v.staff, op.empId) : null; return !!(e && V2.staff.can(e, r, v.staff.rolePerms)); },
      signedOut: function () { if (tab === 'home' && op) { op = null; render(); } },
      askPerson: function (key, then) { if (!S || !S.accessToken) return; pinAsk({ title: '🖨 Reprint a ticket — your PIN', sub: 'What you do here is written down under your name.', ok: 'Reprint', gate: 'F9 reprint',
        go: function (emp) { op = { empId: emp.id, tab: tab }; renderWho(); then(); } }); } });
    return keysK;
  }
  /* @nav @screen @keyboard — where the station is, in plain data */
  function keysNav() {
    if (!S || !S.accessToken) return { tab: 'setup' };
    if (tab === 'qlook') return qsNav();
    var ae = document.activeElement, inside = function (sel) { return !!(ae && ae.closest && ae.closest(sel)); };
    var n = { tab: tab, emp: op && op.tab === tab ? op.empId : null, q: pick.q || '', sq: srch.q || '' };
    if (tab === 'customers') { n.cust = pick.cust || null; n.order = pick.order || null; n.door = keysK ? keysK.doorOf(op) : null; if (n.door === 'quick' && n.cust && !n.order && !document.querySelector('#main form[data-form="neworder"]')) n.door = null;   n.focus = inside('#main form[data-form="neworder"]') ? 'quick' : inside('#main .pk-zone') ? 'pickup' : null; n.tender = !!document.querySelector('#main .pk-zone .pk-tender');   n.hb = !!(qk.hb && pick.cust && qk.cid === pick.cust); if (pick.fromSearch && pick.fromSearch === pick.cust) n.from = 'search';   }
    if (tab === 'search') n.hsl = srch.hsl || null;
    if (tab === 'detail') n.det = det ? { orderId: det.orderId, mode: det.mode, from: det.from } : null;
    if (tab === 'assemble') { n.asm = asmS.pick ? 'pick' : asmS.ask ? 'ask' : null; n.asmLast = asmS.last || null; }
    if (tab === 'route') n.rt = { route: rt.route, day: rt.day, cid: rt.cid, door: rt.door || null };
    if (tab === 'messages') { n.ml = !!mlView; n.mlCid = (mlView && mlView.cid) || null; }
    if (tab === 'owed') n.owedSub = !!(owed.collect || owed.view);
    return n;
  }
  /* @keyboard */
  function keysTopBox() { var top = null; ['formbox', 'ticketbox', 'cardbox', 'pinbox'].forEach(function (id) { var b = document.getElementById(id); if (b && b.innerHTML && (!top || (top.compareDocumentPosition(b) & 4))) top = b; }); if (!top && tab === 'detail' && det && det.typed) top = document.querySelector('#main .det-typed.card');   return top || keysInlineBox(); }
  /* @keyboard @pickup */
  function keysInlineBox() { if (tab !== 'customers' && tab !== 'owed') return null; return document.querySelector('#main form[data-form="pkcash"], #main form[data-form="pkcheck"], #main form[data-form="pkpnp"], #main form[data-form="owcheck"]'); }
  /* @keyboard @card */
  function keysCloseTop() {
    var b = keysTopBox(); if (!b) return;
    if (b.id === 'pinbox') { var pq0 = pinQ; pinQ = null; renderPin(); if (pq0 && typeof pq0.cancel === 'function') pq0.cancel(); return; }
    if (b.id === 'cardbox') { if (window.__cardRun && b.querySelector('[data-act="card-cancel"]')) { cardRunK().closeModal(); return; }   /* @card */
      var x = b.querySelector('[data-act="card-cancel"], [data-act="card-close"]'); if (x) x.click(); return; }
    if (b.id === 'ticketbox') { b.className = ''; b.innerHTML = ''; return; }
    if (b === keysInlineBox()) { var bk = b.querySelector('[data-act="pk-mode"]:not([data-mode]), [data-act="ow-mode"]:not([data-mode])'); if (bk) bk.click(); return; }
    if (tab === 'detail' && det && det.typed) { var tx = b.querySelector('[data-act="det-typed-x"]'); if (tx) { tx.click(); return; } }
    if (b.querySelector && b.querySelector('.qsearch')) qsLatch();
    window.closeModal();
  }
  /* @keyboard */
  function keysAppRoot() { var s = V2.keys.screenOf(keysNav()), m = document.getElementById('main'); if (s === 'pickup') return document.querySelector('#main .pk-zone') || m;   if (s === 'home') return document.querySelector('#main form[data-form="homescan"]') || m; return m; }
  /* @keyboard @nav */
  function keysGo(t) {
    if (!S || !S.accessToken) return false;
    var p = (t && t.params) || {};
    if (p.step) { keysStep(p.step); return true; }
    if (p.v2 && p.v2.tab && p.v2.tab !== 'home') { keysResumeTo(p.v2, t.employeeId || null); return true; }
    if (t && t.screen === 'home') { if (tab !== 'home') openTab('home'); else render(); return true; }
    render(); return false;
  }
  /* @nav @keyboard — one step back, done by the screen's own back action */
  function keysStep(step) {
    if (step === 'cust-list') { pick.cust = null; pick.order = null; render(); return; }
    if (step === 'sr-cust-back') { pick.cust = null; pick.order = null; pick.fromSearch = null; leaveTab('search'); if (op && op.tab === 'customers') op.tab = 'search'; tab = 'search'; render(); return; }
    if (step === 'sr-back') { srch.hsl = null; renderSearch(); return; }
    if (step === 'ml-back') { mlView = null; render(); return; }
    if (step === 'rt-out') { window.rtGoBack(); return; }
    if (step === 'qs-back') { qsBack(); return; }
    var b = document.querySelector('#main [data-act="' + step + '"]'); if (b) b.click(); else render();
  }
  /* @nav @startup @permission */
  function keysResumeTo(n, empId) {
    if (n.tab === 'owed' && empId) { var ov0 = views(), oe0 = V2.employees.emp(ov0.staff, empId); if (!oe0 || !(V2.staff.can(oe0, 'reports', ov0.staff.rolePerms) || V2.staff.can(oe0, 'customers', ov0.staff.rolePerms))) return false; }
    leaveTab(n.tab); tab = n.tab; op = empId && TILE_PIN[n.tab] ? { empId: empId, tab: n.tab } : null;
    if (n.tab === 'customers') { pick.cust = n.cust || null; pick.order = n.order || null; pick.q = n.q || ''; pick.card = null; }
    else if (n.tab === 'search') { srch.q = n.sq || ''; srch.hsl = n.hsl || null; }
    else if (n.tab === 'route' && n.rt) { rt.route = n.rt.route || null; rt.day = n.rt.day || null; rt.cid = n.rt.cid || null; rt.door = n.rt.door || null; }
    else if (n.tab === 'messages' && n.ml) mlView = { cid: n.mlCid || null };
    else if (n.tab === 'assemble') asmS.last = n.asmLast || null;
    if (n.tab === 'detail' && n.det && n.det.orderId) detOpen(n.det.orderId);
  }
  /* @nav @startup */
  function keysResume() { var r = keysKit().resume(); if (!r || !r.params || !r.params.v2) return false; return keysResumeTo(r.params.v2, r.employeeId) !== false; }
  /* @route @permission */
  function keysStaySkip(q) { var w = keysKit().stayWho(); if (!w || !S || !/ screen$/.test(String(q.gate || ''))) return false; var v = views(), e = V2.employees.emp(v.staff, w); if (!e || e.active === false) return false; q.go(e, v); return true; }
  /* @print @keyboard */
  function keysReprint(id) { var v = views(), o = orderById(v, id); if (o) printTicket(o, v, o.status === 'received' && !o.total, true); }
  /* @quick @keyboard */
  function keysCreateOrder(cid) { var f = document.querySelector('#main form[data-form="neworder"]'); if (!f || f.dataset.id !== cid) return; if (f.requestSubmit) f.requestSubmit(); else { var b = f.querySelector('button.go'); if (b) b.click(); } }
  /* @quick @keyboard — what a key put in the Quick form is kept for the next redraw */
  function keysQuickKeep(again) { var f = document.querySelector('#main form[data-form="neworder"]'); if (!f || qk.cid !== f.dataset.id) return; var nf = quickKeepRead(f); nf.promise = again ? '' : (qk.f.promise || ''); qk.f = nf; if (again) render(); }
  /* @customer @keyboard — the customer list redrawn as the box is typed, the caret and the highlighted row kept in view */
  function keysCustRedraw() { var qi = document.getElementById('q'), pos = qi ? qi.selectionStart : null; renderCustomers(); var n = document.getElementById('q'); if (n) { n.focus(); if (pos != null) n.setSelectionRange(pos, pos); } var hi = document.getElementById('cqhi'); if (hi && hi.scrollIntoView) hi.scrollIntoView({ block: 'nearest' }); }
  /* @customer @keyboard — which row of the customer box is highlighted */
  function keysCqAt(q) { if (!q) return -1; var n = S.log.size(); if (keysCq.q !== q || keysCq.at !== n || keysCq.both !== !!pick.both) keysCq = { q: q, n: cqMatches(q).length, at: n, both: !!pick.both }; return V2.keys.quickHi(window.__cqHi, keysCq.n); }
  /* @customer @keyboard @render — the outline on the highlighted customer row */
  function keysCqRow(q, i) { return keysCqAt(q) === i ? ' id="cqhi" style="outline:2px solid var(--brand);outline-offset:-2px"' : ''; }
  /* @customer @keyboard @render — the outline on New customer when it is the highlighted row */
  function keysCqNew(q) { return q && keysCqAt(q) === keysCq.n ? ' id="cqhi" style="outline:3px solid var(--focus);outline-offset:2px"' : ''; }
  /* @keyboard @input */
  window.pinPadKey = function (id, k) { keysKit().pinPadKey(id, k); };
  /* @keyboard @render */
  function keysPad(id) { return keysKit().pinPadHTML(id, "var f=document.getElementById('" + id + "').form;if(f.requestSubmit)f.requestSubmit();else{var b=f.querySelector('button:not([type=button])');if(b)b.click();}"); }
  /* @keyboard @nav */
  window.searchPopupNav = function (e) { keysKit().searchPopupNav(e); };
  /* @print @scan */
  window.reprintScan = function (v) { keysKit().reprintScan(v); };

  var qsDrawing = 0;
  var ql = null, qsJust = false;
  /* @screen @customer */
  function qsOn() { return tab === 'qlook' || qsJust || !!document.querySelector('#formbox .qsearch'); }
  /* @screen */
  function qsLatch() { qsJust = true; Promise.resolve().then(function () { qsJust = false; }); }
  /* @render @nav */
  function qsListRedraw() { var el = document.getElementById('spResults'), q = document.getElementById('spq'); if (el && q) el.innerHTML = searchKit().searchResultsHTML(String(q.value || '').trim()); }
  /* @trail @nav */
  function qsCode() { return !ql ? '' : ql.card ? 'piece' : ql.order ? 'order' : ql.cust ? 'card' : 'garment'; }
  /* @nav @keyboard */
  function qsNav() { var t = tab, n; tab = ql ? ql.from : 'home'; try { n = keysNav(); } finally { tab = t; } n.look = qsCode() || 'card'; return n; }
  /* @screen @customer @order @garment */
  function qsOpen(t) {
    var v = views(), L = { cust: t.cust || null, order: t.order || null, card: t.card || null, hsl: t.hsl || null };
    if (L.order) { var o = orderById(v, L.order); if (!o) { toast('🔎 That order is not on this tablet', true); return; } L.cust = o.custId;
      if (L.hsl && !L.card) (o.lines || []).forEach(function (l, i) { if (!L.card && String(l.hsl || '').trim() === String(L.hsl).trim()) L.card = { order: o.id, line: l.lineId || null, i: i, hsl: String(l.hsl).trim() }; });
      L.hsl = null; }
    var fb = document.getElementById('formbox'); if (fb && fb.querySelector && fb.querySelector('.qsearch')) window.closeModal();
    if (tab === 'qlook' && ql) ql.back.push({ cust: ql.cust, order: ql.order, card: ql.card, hsl: ql.hsl });
    else { ql = { from: tab, back: [], folds: qsFoldsNow() }; tab = 'qlook'; }
    ql.cust = L.cust; ql.order = L.order; ql.card = L.card; ql.hsl = L.hsl; window.__qlook = qsCode();
    window.scrollTo(0, 0); render();
  }
  /* @garment @screen */
  function qsItem(oid, i) {
    var v = views(), o = orderById(v, oid), n = Number(i), l = o && (o.lines || [])[n]; if (!l) return;
    var h = String(l.hsl || '').trim();
    if (o.voided || o.status === 'split') { if (V2.pricing.validHsl(h)) qsOpen({ hsl: h }); else toast(o.number + ' was ' + (o.voided ? 'voided' : 'split into its bags') + ' — nothing on it changes', true); return; }
    qsOpen({ order: o.id, card: { order: o.id, line: l.lineId || null, i: n, hsl: h } });
  }
  /* @nav @screen */
  function qsUp() { if (!ql) return; var t = { cust: ql.cust, order: ql.card ? ql.order : null }, b = ql.back[ql.back.length - 1];
    if (b && b.cust === t.cust && b.order === t.order && !b.card && !b.hsl) ql.back.pop();
    ql.order = t.order; ql.card = null; ql.hsl = null; window.__qlook = qsCode(); render(); }
  /* @nav @keyboard */
  function qsBack() { if (!ql) return; var b = ql.back.pop(); if (!b) { qsClose(); return; } ql.cust = b.cust; ql.order = b.order; ql.card = b.card; ql.hsl = b.hsl; window.__qlook = qsCode(); render(); }
  /* @nav @screen */
  function qsDrop() { if (tab === 'qlook') tab = (ql && ql.from) || 'home'; if (ql && ql.folds) qsFoldsBack(ql.folds);   ql = null; window.__qlook = null; }
  /* @nav @screen */
  function qsClose() { qsDrop(); render(); }
  /* @permission @nav */
  function qsSignIn() {
    if (!ql) return; var L = { cust: ql.cust, order: ql.order, hsl: ql.hsl }, t = L.cust || L.order ? 'customers' : 'search';
    pinAsk({ title: '🔑 ' + TILE_PIN[t] + ' — your PIN', sub: 'Sign in to work on this. What you do here is written down under your name.', ok: 'Sign in', gate: TILE_PIN[t].toLowerCase() + ' screen',
      go: function qsGo(emp) { if (tileGate(t, emp, function () { qsGo(emp); })) return;
        qsDrop(); if (det && !detSaveOnLeave()) { render(); return; }
        keysKit().opBegan(emp.id, t, false); leaveTab(t); op = { empId: emp.id, tab: t }; tileFresh(t); tab = t;
        if (L.order) window.routeOrder(L.order); else if (L.cust) searchOpenCust(L.cust); else { window.__searchOther = false; srch.hsl = String(L.hsl || ''); window.scrollTo(0, 0); render(); } } });
  }
  /* @screen @pickup */
  function qsKeepNow() { return { pk: pk, hold: pkHold, qk: qk, custQk: custQk, card: pick.card, excl: window.__pickExcl, pre: window.__pickPre, arc: pkArW.__arcSel }; }
  /* @screen @pickup */
  function qsPutBack(k) { pk = k.pk; pkHold = k.hold; qk = k.qk; custQk = k.custQk; pick.card = k.card; window.__pickExcl = k.excl; window.__pickPre = k.pre; pkArW.__arcSel = k.arc; }
  /* @screen @render @money */
  /* @screen @pickup */
  function qsDraw(draw) { var k = qsKeepNow(); pk = { cid: null, excl: {}, pre: {}, mode: null }; pkHold = {}; Object.keys(k.hold).forEach(function (c) { pkHold[c] = Object.assign({}, k.hold[c]); }); var cur = k.pk; if (cur && cur.cid && !pkHold[cur.cid] && (cur.later || Object.keys(cur.keep || {}).length)) pkHold[cur.cid] = Object.assign({}, cur, { excl: Object.assign({}, cur.excl), pre: Object.assign({}, cur.pre), keep: Object.assign({}, cur.keep || {}) }); qk = { cid: null, f: {} }; custQk = { cid: null, v: null }; qsDrawing++;
    try { return draw(); } finally { qsDrawing--; qsPutBack(k); } }
  /* @screen @render */
  function qsFoldsNow() { return { disc: Object.assign({}, window.__disc || {}), garm: Object.assign({}, custGarm), prf: Object.assign({}, custPrf) }; }
  /* @screen @render */
  function qsFoldsBack(f) { var put = function (o, was) { Object.keys(o).forEach(function (k) { delete o[k]; }); Object.assign(o, was); }; window.__disc = window.__disc || {}; put(window.__disc, f.disc); put(custGarm, f.garm); put(custPrf, f.prf); }
  /* @garment @render */
  function qsGarment(o, v, card) { var was = pick.card; pick.card = card; try { return garmentLook(o, v); } finally { pick.card = was; } }
