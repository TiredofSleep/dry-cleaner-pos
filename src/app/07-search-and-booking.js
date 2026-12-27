/* @customer @order @permission — the search screen, a new customer, and booking a pickup (src/app/07-search-and-booking.js) */
  /* @nav @keyboard — Back, Esc or the phone's back gesture */
  window.goBack = function () { keysKit().goBack(); };
  /* @nav @customer — the Search kit */
  function searchKit() {
    var n = S.log.size();
    if (!srchKit || srchN !== n) { var vS = views(), cById = Object.create(null); vS.customers.forEach(function (c) { cById[c.id] = c; });
      srchKit = V2.search.kitFor(vS, { store: store(), window: window, newCustomerForm: searchNewForm, custPrefs: function (id) { return custPrefsLine(cById[id]); },     navFrom: 'search', screenLabel: function (s) { return s === 'search' ? 'Search' : String(s || ''); }, photoThumbRef: function (ref, hsl, px) { return intakeKit().photoThumbRef(ref, hsl, px); } });     srchN = n; }
    srchKit.scope(store(), false); return srchKit;
  }
  /* @render @nav — redraws only Search's results for what is typed, never the box */
  function searchResults() { var el = document.getElementById('searchResults'); if (el) el.innerHTML = searchKit().searchResultsHTML(srch.q.trim()); }
  var searchT = null;
  /* @input @render — the Search list redrawn once typing pauses */
  function searchSoon() { if (searchT) clearTimeout(searchT); searchT = setTimeout(function () { searchT = null; searchResults(); }, 150); }
  /* @render @screen @nav — the Search screen */
  function renderSearch() {
    if (srch.hsl) { main('<div class="card v1rep v1search">' + searchKit().garmentCard(srch.hsl) + '</div>'); return; }    
    if (document.getElementById('sq')) { searchResults(); return; }
    main('<div class="card v1rep v1search"><h2>🔎 Search</h2><label>Search orders, customers, or garments<input id="sq" value="' + esc(srch.q) + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="scan barcode / HSL · order # · name · phone · or words"></label>' +
      '<div id="searchResults">' + searchKit().searchResultsHTML(srch.q.trim()) + '</div></div>');
    var qi = document.getElementById('sq');
    qi.addEventListener('input', function () { srch.q = qi.value; window.__sqHi = null; searchSoon(); });
    qi.addEventListener('keydown', searchNav);
    qi.addEventListener('input', function () { tlKit().trailSearch(qi.value); });
    qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length);
  }
  /* @keyboard @nav @scan — Search's keys */
  function searchNav(e) {
    var q = srch.q.trim(), k = searchKit();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      var list = k.searchCustShown(q); if (!list.length) return; e.preventDefault();
      var hi = window.__sqHi == null ? -1 : window.__sqHi;
      window.__sqHi = e.key === 'ArrowDown' ? Math.min(hi + 1, list.length - 1) : Math.max(hi - 1, 0);
      searchResults(); var row = document.getElementById('sqhi'); if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' }); return;
    }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    var h2 = window.__sqHi; if (h2 != null && h2 >= 0) { var l2 = k.searchCustShown(q); if (l2[h2]) { window.__sqHi = null; searchOpenCust(l2[h2].id); return; } }
    keysKit().searchScan(srch.q);
  }
  /* @nav @customer — a customer opened */
  function searchOpenCust(cid) { trailCust(cid); var am = tab === 'admin' ? admEmp(views()) : null;     if (tab !== 'customers') leaveTab('customers');   qkFresh(cid);   pick.fromSearch = tab === 'search' || (tab === 'customers' && pick.fromSearch === cid) ? cid : null;   if (am) op = { empId: am.id, tab: 'customers' }; else if (op && op.tab === tab) op.tab = 'customers'; tab = 'customers'; pick.cust = cid; pick.q = ''; pick.order = null; render(); bumpMaybe(cid); }
  /* @customer @nav — opens the new-customer form on the Customers screen with what was typed filled in */
  function searchNewForm(p) { if (tab !== 'customers') leaveTab('customers'); if (op && op.tab === tab) op.tab = 'customers'; tab = 'customers'; pick.cust = null; pick.q = ''; pick.pre = p || null; render(); cfOpen('__new', p || {}); }
  /* @customer @nav — opens a customer's card, replacing whatever box is open */
  window.customerCard = function (id) { if (window.closeModal) window.closeModal(); searchOpenCust(id); };
  /* @order @nav — opens an order from a Search result */
  window.routeOrder = function (id, from) { var o = views().orders.filter(function (x) { return x.id === id; })[0]; if (o) { trail('order', o.number + ' · ' + o.status, { order: o.number, cid: o.custId, who: (function (c) { return c ? ((c.first || '') + ' ' + (c.last || '')).trim() : ''; })(views().customers.filter(function (x) { return x.id === o.custId; })[0]) });
    if (tab === 'home' && HOME_FROM[from] && !o.voided && o.status !== 'split' && !resvHeldBy()) { ovGo(o.id); if (det && det.orderId === o.id && from !== 'home') det.board = from; return; }
    searchOpenCust(o.custId); ovGo(o.id); } };
  /* @nav */
  var HOME_FROM = { received: 1, toweigh: 1, today: 1, overdue: 1, home: 1 };
  /* @nav */
  function homeBoardAgain(key) { if (!key || key === 'home' || !HOME_FROM[key] || tab !== 'home') return; try { homeKit(views()).homeBoard(String(key)); } catch (e) {} }
  /* @customer @quick @nav */
  window.startQuick = function (cid) { searchOpenCust(cid); custQk = { cid: cid, v: true }; render(); };
  /* @detail @order — starts Detail on a draft order for a customer */
  window.newDetailOrder = function (cid) { intakeKit().newDetailOrder(cid); };
  window.__disc = window.__disc || {};
  /* @render — opens or shuts one fold on a result or screen */
  window.discToggle = function (id) { window.__disc = window.__disc || {}; window.__disc[id] = !window.__disc[id]; if (tab === 'search') searchResults(); else { render(); if (document.getElementById('spResults')) qsListRedraw(); } };
  /* @nav @render — a Search section's heading tapped */
  window.srchFold = function (key, dflt) { window.__disc = window.__disc || {}; var d = window.__disc; d[key] = !((key in d) ? !!d[key] : !!dflt); if (tab === 'search') searchResults(); else { render(); if (document.getElementById('spResults')) qsListRedraw(); } };
  /* @input @nav */
  window.searchInput = function (v) { keysKit().searchInput(v); };
  /* @customer — Search's New customer button */
  window.searchNewCustomer = function () { var k = searchKit(); k.state.params.cq = srch.q.trim(); k.newCustomerPrompt(); };
  /* @archive @order @customer */
  function asKit() {
    var v = views(), a = viewsAll(), me = op ? V2.employees.emp(v.staff, op.empId) : null;
    return V2.archivesearch.kitFor({ orders: a.orders, customers: v.customers, money: a.money, pricebook: v.pricebook }, { window: window,
      modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m, /^🔒/.test(m)); },
      isOwner: function () { return !!(me && me.role === 'owner'); }, can: function (r) { return !!me && V2.staff.can(me, r, v.staff.rolePerms); },
      routeOrder: function (id) { window.routeOrder(id); }, searchCustList: function (q) { return searchKit().searchCustList(q); },
      live: function (id) { return views().orders.some(function (o) { return o.id === id; }); },
      onSave: saveAs(function () { return me ? me.id : null; }) });
  }
  /* @archive @order */
  window.archiveSearch = function (q) { asKit().archiveSearch(q); };
  /* @archive @order @permission */
  window.archiveRestore = function (id) { asKit().archiveRestore(id); };
  /* @order @garment @nav @scan */
  function routePiece(id, hsl) { var o = orderById(views(), id), h = String(hsl || '').trim(), li = -1; if (!o || !h || (tab === 'home' && !(op && op.tab === 'home'))) return false;
    (o.lines || []).forEach(function (l, k) { if (li < 0 && String(l.hsl || '').trim() === h) li = k; }); if (li < 0) return false;
    searchOpenCust(o.custId); itemCard(o.id, li); return true; }
  /* @nav */
  window.go = function (screen, p) { if (screen === 'msglog' || screen === 'messages') { if (tab !== 'messages') { leaveTab('messages'); if (op && op.tab === tab) op.tab = 'messages'; tab = 'messages'; } mlView = screen === 'msglog' ? { cid: (p && p.cid) || null } : null; window.scrollTo(0, 0); render(); return; } if (screen === 'checklist') { ckDate = (p && p.date) || null; renderChecklistTab(); return; } if (screen === 'arcollect' && p && p.cid) { owedCollect(p.cid); return; } if (screen === 'pnp') { owed.view = 'pnp'; owed.collect = null; renderOwed(); return; } if (screen === 'statements' && tab === 'owed') { owed.view = 'statements'; owed.collect = null; window.scrollTo(0, 0); renderOwed(); return; }   if (screen === 'admin' || screen === 'loose') { if (tab !== 'admin') { leaveTab('admin'); tab = 'admin'; } adm.sub = screen === 'loose' ? 'loose' : ((p && p.tab) || 'dash'); if (p && p.tab === 'graphs') admG = { gdays: p.gdays, gstore: p.gstore }; if (p && p.tab === 'theft') { if ('twfrom' in p) admTW.twfrom = p.twfrom; if ('twto' in p) admTW.twto = p.twto; } if (p && p.tab === 'hsl') admHslQ = String(p.hslq || ''); adm.edit = null; render(); return; } if (screen === 'ardash') { leaveTab('owed'); tab = 'owed'; render(); return; } if (screen === 'garment' && p && p.hsl) { srch.hsl = String(p.hsl); window.scrollTo(0, 0); renderSearch(); } else if (screen === 'order' && p && p.orderId) { if (!(p.hsl && routePiece(p.orderId, p.hsl))) window.routeOrder(p.orderId); } };
  (function () { var go0 = window.go, ro0 = window.routeOrder;
    /* @nav @permission — Home's doors */
    window.go = function (screen, p) { if (tab === 'home' && HOME_DOOR[screen] && !(screen === 'messages' && op && op.tab === 'home')) { openTab(HOME_DOOR[screen]); return; } var r = go0(screen, p); if (tab !== 'home' && op && op.tab === 'home') op = null; return r; };
    /* @order @nav @permission — an order opened from a Home board or the Overdue table asks who is looking first, then opens under that person */
    window.routeOrder = function (id, from) { if (tab === 'home' && !(op && op.tab === 'home')) { pinAsk({ title: 'Open the order — your PIN', sub: 'What you do here is written down under your name.', ok: 'Open', gate: 'home order', go: function (emp) { op = { empId: emp.id, tab: 'home' }; ro0(id, from); } }); return; } return ro0(id, from); }; })();
  /* @ar @nav — Home's statements door */
  (function () { var nt0 = window.navTile, go1 = window.go;
    /* @ar @nav — Home's statements tile notes which list before Money owed asks its PIN */
    window.navTile = function (s) { if (s === 'statements') owedDoorSet('statements'); return nt0.apply(null, arguments); };
    /* @ar @nav — go('statements') from Home notes which list before Money owed asks its PIN */
    window.go = function (screen) { if (screen === 'statements' && tab === 'home') owedDoorSet('statements'); return go1.apply(null, arguments); }; })();
  /* @garment @nav */
  (function (goV2) { window.go = function (screen, p) { if (screen === 'garment' && p && p.hsl && tab !== 'search') { leaveTab('search'); if (op && op.tab === tab) op.tab = 'search'; tab = 'search'; } return goV2(screen, p); }; })(window.go);

  var cfKit = null;
  /* @customer @keyboard */
  function cfOpen(id, pre) {
    pre = pre || {};
    if (id === '__new' && (pre.mainStore == null || pre.mainStore === '') && !allStores()) pre = Object.assign({}, pre, { mainStore: Number(store()) || null });
    cfMake().editCustomer(id, pre);
    if (id !== '__new') { var fi = document.getElementById('efirst'); if (fi) fi.focus(); }
  }
  /* @customer @intake */
  function bumpMaybe(cid) { if (!cid) return; var k = cfMake(); if (k.bumpDue(cid)) { window.__bumperThen = function () { intakeReadFirst(cid); }; k.custBumper(cid); } else intakeReadFirst(cid); }
  /* @customer — the customer-form kit */
  function cfMake() {
    var v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null;
    cfKit = V2.custform.kitFor(v.customers, v.pricebook, { window: window, document: document,
      syncOn: function () { return !!(S && S.accessToken); }, hubKey: function () { return 'v2'; }, SYNC: { apiBase: location.origin }, fetch: function (u) { return fetch(u, { headers: { 'x-dcpos-token': (S && S.accessToken) || '' } }); },     uid: function () { return uid('c'); }, homeStore: function () { return Number(store()) || 1; },
      printBagTag: function (id) { hbKit(views()).printBagTag(id); },
      modal: function (h) { var box = document.getElementById('formbox'); if (!box) { box = document.createElement('div'); box.id = 'formbox'; document.body.appendChild(box); } box.className = 'pin-back'; box.innerHTML = '<div class="card pin-card v1rep cf-card" role="dialog" aria-modal="true">' + h + '</div>'; },
      closeModal: function () { var box = document.getElementById('formbox'); if (box) { box.className = ''; box.innerHTML = ''; } },
      toast: function (t) { toast(t, true); }, can: function (r) { return !!(me && V2.staff.can(me, r, v.staff.rolePerms)); }, isOwner: function () { return !!(me && me.role === 'owner'); }, empName: function () { return me ? me.name : ''; },
      textsOk: function () { custTextsOk.apply(null, arguments); },     phoneLookup: function (n) { return tfKit().phoneLookup(n); }, autoCheckLines: function (c) { tfKit().autoCheckLines(c); },
      done: function (facts, newId) {
        var box = document.getElementById('formbox'); if (box) { box.className = ''; box.innerHTML = ''; }
        for (var i = 0; i < facts.length; i++) { if (!rec(facts[i].type, facts[i].key, facts[i].payload)) { render(); return; } }
        if (facts.length) toast(facts[0].type === 'customer.created' ? '✓ Customer added' : '✓ Saved');
        if (newId) { pick.cust = newId; pick.q = ''; pick.pre = null; pick.order = null; if (tab !== 'customers') { if (op && op.tab === tab) op.tab = 'customers'; tab = 'customers'; } }
        render(); syncNow();
      } });
    return cfKit;
  }
  /* @customer @sms @owner @fact */
  function custTextsOk(cid, d, on, done) {
    pinAsk({ title: (on ? '📲 ' : '☎ ') + fmtPh(d) + (on ? ' takes texts?' : ' — go by the phone company again?'), sub: on ? 'The phone company calls it a landline, so texts are off for it. Say yes only if texts really reach it: a text that does not arrive still costs, and shows on Messages. A STOP from it still counts.' : 'If the next check says landline, texts are turned off for it again.', ok: on ? 'It takes texts' : 'Go by the check', ownerOnly: true, ownerMsg: 'Only the owner can say a landline takes texts', gate: 'owner gate — landline takes texts',
      go: function (own, v2) { var c = v2.customers.filter(function (x) { return x.id === cid; })[0]; if (!c) return; var was = c.textsOk || [], list = was.filter(function (x) { return x !== d; }), set = { textsOk: list }; if (on) { if (list.length >= 20) { toast('This customer already has 20 such numbers', true); return; } list.push(d);
          set.phones = (c.phones || []).map(function (p) { if (String(p.number || '').replace(/\D/g, '').slice(-10) !== d) return p; var y = Object.assign({}, p, { text: true }); delete y.type; return y; }); }
        if (rec('customer.edited', cid, { custId: cid, set: set, log: { type: on ? 'Landline takes texts' : 'Landline goes by the check', detail: (admCustName(c) + ' · ' + fmtPh(d) + (on ? ' · texts off → texts on: the owner says it takes texts' : ' · the owner’s word is taken back')).slice(0, 300) } }, own.id)) { toast(on ? '📲 Texts go to ' + fmtPh(d) + ' now' : 'Done'); done(list); syncNow(); } } });
  }
  ['saveCustomer', 'ephAdd', 'ephDel', 'ephPrimary', 'ephFlag', 'ephSay', 'ephCheck', 'ephLook', 'bmpPhoneCheck', 'acctToggle', 'eRemAdd', 'eRemDel', 'renderEphones', 'renderEReminders', 'custBumperSave', 'custBumperSkip', 'addrType'].forEach(function (n) { window[n] = function () { if (cfKit) return cfKit[n].apply(null, arguments); }; });
  var inK = null, inKN = -1, inKOp = '';
  /* @intake @detail @order — the intake kit */
  function intakeKit(v) { var n = S.log.size(), who = op ? op.empId : ''; if (inK && inKN === n && inKOp === who) return inK; var vv = v || views(), me = op ? V2.employees.emp(vv.staff, op.empId) : null, minted = [];
    inK = V2.intake.kitFor(vv, { window: window, document: document, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, pickCustomer: function (id) { window.pickCustomer(id); }, newCustomerForm: function (pre) { cfOpen('__new', pre || {}); },
      toast: function (m) { toast(m); }, go: function (s2, p) { window.go(s2, p); }, store: Number(store()) || 1, uid: function () { return uid('o'); }, custBumper: function (cid) { cfMake().custBumper(cid); }, printMany: function (list) { intakePrintMany(list); },
      showPhotos: function (refs, title) { phKit({})._showPhotoModal(refs, title); }, photoFetch: function (ref) { return phKit({})._photoFetch(ref); },
      number: function (sid) { var num = V2.numbers.kitFor(vv.orders.concat(minted), { band: numBand(), v1: vv.pricebook.numbering === 'v1', logEvent: function (a, b) { toast(a + ' — ' + b, true); } }).next(sid); minted.push({ number: num }); return num; },
      onSave: saveAs(function () { return me ? me.id : null; }), trailAdd: function (kind, what, ctx) { trail(kind, what, ctx); }, xStoreAsk: function (cid, st, again) { if (tab === 'assemble') { window.__xStorePick = { cid: cid, store: Number(st) }; again(cid); return; } dnPick = cid; pickupAskBox(st, 'dn-store'); } });
    inKN = n; inKOp = who; return inK; }
  ['custBizToggle', 'toggleRouteFields', 'useExistingCustomer', 'editNewUnique'].forEach(function (n) { window[n] = function () { return intakeKit()[n].apply(null, arguments); }; });
  /* @assemble @nav */
  var goAsmV1 = window.go; window.go = function (screen, p) { if (tab === 'assemble' && (screen === 'detail' || screen === 'garment')) { if (screen === 'detail' && p && p.orderId) { window.closeModal(); leaveTab('detail'); detOpen(p.orderId); return; } if (screen === 'garment' && p && p.hsl) { window.closeModal(); leaveTab('search'); if (op && op.tab === tab) op.tab = 'search'; tab = 'search'; goAsmV1(screen, p); renderTabs(); renderWho(); return; } } return goAsmV1(screen, p); };
  /* @scan */
  window.closeModal = function () { var box = document.getElementById('formbox'); if (box) { box.className = ''; box.innerHTML = ''; } try { boxesKit().scanBoxRefocus([0, 60]); } catch (e) {}
    if (attnQ.length) setTimeout(function () { try { attnShow(); } catch (e) {} }, 0); };
  /* @customer @nav — a customer chosen in a popup */
  window.pickCustomer = function (id) { window.closeModal(); searchOpenCust(id); };

