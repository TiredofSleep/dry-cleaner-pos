/* @pickup @customer @order — the customer list and page, and the first half of the pickup screen's helpers (src/app/12-customers.js) */
  /* @ar @store — which store's accounts Money owed shows, or all */
  window.arScope = function (s) { owed.scope = String(s || 'all'); renderOwed(); };
  /* @ar @customer */
  window.editCustomer = function (id) { window.customerCard(id); };
  /* @customer */
  window.custEditOpen = function (id) { if (id) cfOpen(String(id)); };
  /* @ar @sms — shows the balance-reminder text for an account */
  window.textCustomer = function (id) { owedKit(views()).textCustomer(id); };
  /* @ar @credit @owner — the owner's mailed check, courtesy credit or adjustment box for an account */
  window.accountCredit = function (id) { owedKit(views()).accountCredit(id); };
  /* @ar @credit — saves that account credit or adjustment */
  window.applyAccountCredit = function (id) { owedKit(views()).applyAccountCredit(id); };
  /* @account @print */
  window.printStatement = function (id) { stmtKit(views()).printStatement(String(id)); };
  /* @account @email — the e-mail statement box */
  window.emailStatement = function (id) { owedKit(views()).emailStatement(id); };
  /* @account @email @switch — sends that statement e-mail through the hub */
  window.emailStatementGo = function (id) { owedKit(views()).emailStatementGo(id); };
  /* @account @email — e-mail every account's statement */
  window.emailAllStatements = function () { owedKit(views()).emailAllStatements(); }; window.emailAllGo = function () { owedKit(views()).emailAllGo(); };
  /* @account @print @switch — prints the statements of accounts with no e-mail address */
  window.printNoEmailStatements = function () { if (!printOn()) { toast('🖨 Printing is off on this tablet (Settings → printing). None were marked sent.', true); return; } stmtHubAsk1053(function () { owedKit(views()).printNoEmailStatements(); }, true); };    
  /* @account @email @print */
  window.sendAllStatements = function () { stmtHubAsk1053(function () { owedKit(views()).sendAllStatements(); }, true); };    
  /* @account @print — the last closed month's statement for one account on letter paper, through the statement print */
  function owedStatement(cid, mode) {
    var v = views(), k = owedKit(v), c = k.custById[cid]; if (!c) return;
    var nm = ((c.last || '') + ((c.last && c.first) ? ', ' : '') + (c.first || '')) || c.business || '';
    stmtPagePrint('<html><head><meta charset="utf-8"><title>Statement ' + esc(nm) + '</title><style>@page{size:letter;margin:0.55in}body{margin:0}</style></head><body>' + k.stmtBodyFor(c, {}) + k.stmtInvPrintHTML(c, {}) + '</body></html>');
  }

  /* @customer — a name for a person to read */
  function custName(c) { return c ? (nameKit().custName(c) || c.business || c.id) : ''; }
  /* @customer */
  var nmKit = null;
  /* @customer */
  function nameKit() { return nmKit || (nmKit = V2.search.kit({ DB: { customers: [], orders: [], garments: [], prices: [] }, state: { params: {} }, S: function () { return { stores: [] }; }, window: {} })); }
  /* @order @screen */
  function statusWord(o) { return V2.texts.v1Status(o); }
  /* @pickup @customer */
  function pkFind(v, q) {
    var k = pkKit(v, { state: { params: {}, screen: 'pickup', store: Number(store()) || 1, allStores: allStores() }, custMatches: function (c, qq) { var sk = searchKit(), sc = sk.cust(c.id); return !!sc && sk.custMatches(sc, qq); } });
    var gs = k.pickupGroups(q, ['Ready', 'Racked'], 'pickup') || [], by = {}, byC = {}; gs.forEach(function (g) { by[g.cid] = g; }); v.customers.forEach(function (c) { byC[c.id] = c; });
    return { k: k, groups: gs, by: by, waiting: gs.map(function (g) { return byC[g.cid]; }).filter(Boolean) };
  }
  /* @pickup @render — one row's pickup summary */
  function pkFindRow(pf, cid) { var g = pf.by[cid]; if (!g) return ''; var b = pf.k.pickupGroupBits(g); return (g.pcs ? ' <span class="muted">· ' + g.pcs + ' pc' + (g.pcs !== 1 ? 's' : '') + ' ready</span>' : '') + (b ? ' · ' + b : ''); }
  /* @pickup @render — a customer the typed box found only through an order number */
  function pkFindExtra(v, pf, list, q) { if (!q) return ''; var shown = {}, byC = {}; list.forEach(function (x) { shown[x.id] = 1; }); v.customers.forEach(function (c) { byC[c.id] = c; });
    return pf.groups.filter(function (g) { return !shown[g.cid] && byC[g.cid]; }).map(function (g) { var x = byC[g.cid]; return '<div class="item" data-act="pick" data-id="' + esc(x.id) + '"><span><b>' + esc(custName(x)) + '</b> <span class="muted">' + esc(((x.phones || [])[0] || {}).number || '') + '</span>' + pkFindRow(pf, x.id) + '</span></div>'; }).join(''); }
  /* @customer @keyboard — the counter's customer matches EXACTLY as the list draws them */
  function cqMatches(q) {
    q = String(q || '').trim(); if (!q) return [];
    var byC = {}; views().customers.forEach(function (c) { byC[c.id] = 1; });
    var skq = searchKit(), scoped = !allStores() && !pick.both;
    return skq.quickMatches(q).filter(function (x) { return byC[x.id] && (!scoped || skq.inStoreScope(x)); });
  }
  /* @customer @render — the counter screen */
  function renderCustomers() {
    var v = views(), q = pick.q.trim();
    var byC = {}; v.customers.forEach(function (c) { byC[c.id] = c; });
    var skq = searchKit(), scoped = !allStores() && !pick.both, away = q && scoped ? skq.quickMatches(q).filter(function (x) { return !skq.inStoreScope(x); }).length : 0;
    var qm = q ? cqMatches(q) : null;
    var pf = pkFind(v, q), list = (q ? qm.map(function (x) { return byC[x.id]; }) : pf.waiting).filter(Boolean).slice(0, q ? 30 : 500), pfx = pkFindExtra(v, pf, list, q);
    var c = pick.cust ? v.customers.filter(function (x) { return x.id === pick.cust; })[0] : null;
    var hereName = storeName(store()), scopeSel = allStores() || !V2.stores.allWord ? '' : '<label>Customers<select id="cq-scope"><option value=""' + (pick.both ? '' : ' selected') + '>' + esc(hereName) + ' only</option><option value="both"' + (pick.both ? ' selected' : '') + '>' + V2.stores.allWord + ' stores</option></select></label>';
    var html = '<div class="card"><h2>Find a customer</h2><div class="row"><label style="flex:1">Name or phone<input id="q" value="' + esc(pick.q) + '" autocomplete="off" placeholder="type to search"></label>' + scopeSel + '</div>' +
      (q && away ? '<p class="muted" style="margin:6px 0 0"><button class="plain" data-act="cq-both">+ ' + away + ' more at the other store — show both stores</button></p>' : '') +
      '<div class="list" style="margin-top:10px">' + (list.length ? list.map(function (x, i) { var a = v.money.customers[x.id] || { balance: 0 };
        return '<div class="item" data-act="pick" data-id="' + esc(x.id) + '" aria-selected="' + (x.id === pick.cust) + '"' + keysCqRow(q, i) + '><span><b>' + esc(custName(x)) + '</b> <span class="muted">' + esc(((x.phones || [])[0] || {}).number || '') + '</span>' + pkFindRow(pf, x.id) + '</span><span class="num' + (a.balance > 0 ? ' warn' : '') + '">' + (a.balance ? money(a.balance) : '') + '</span></div>'; }).join('') : pfx ? '' : q ? '<p class="muted">No customers match. Add one below.</p>' : '<p class="muted">No one waiting for pickup.</p>') + pfx + '</div></div>' +
      '<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">New customer</h2><button class="go" data-act="cf-new"' + keysCqNew(q) + '>➕ New customer</button></div></div>';
    var ovO = pick.order ? v.orders.filter(function (x) { return x.id === pick.order; })[0] : null;
    var by = (ovO || c) ? resvHeldBy() : null, shownCid = ovO ? ovO.custId : (c ? c.id : null);
    if (ovO) { html = pick.card && pick.card.order === ovO.id ? garmentLook(ovO, v) : ''; if (!html) { pick.card = null; html = orderView(ovO, v); } }
    else if (c) html = '<div class="row" style="margin:0 0 8px">' + (pick.fromSearch === c.id ? '<button class="plain" data-act="sr-cust-back">← Search</button>' : '<button class="plain" data-act="cust-back">← Back to search</button>') + '</div>' + customerCard(c, v);    
    if (by) html = V2.viewonly.wrap(html, by, custName(c || v.customers.filter(function (x) { return x.id === shownCid; })[0] || {}));
    var rh = window.__resv; if (!by && voWas && voWas === shownCid && rh && rh.cid === shownCid && rh.state === 'mine') toast('🔓 This customer is yours now — the other station let go, so changes are open.');
    voWas = by ? shownCid : null;
    main(html); rh = window.__resv; if (by && rh && rh.cid === shownCid) rh.look = true;
    Array.prototype.forEach.call(document.querySelectorAll('#main .viewonly input, #main .viewonly select, #main .viewonly textarea'), function (x) { x.disabled = true; });
    var cqk = document.getElementById('q'); if (cqk && !cqk.__keys) { cqk.__keys = 1; cqk.addEventListener('input', function () { window.__cqHi = -1; }); cqk.addEventListener('keydown', function (e) { keysKit().custNav(e); }); }
    var qi = document.getElementById('q'); if (qi) { qi.addEventListener('input', function () { pick.q = qi.value; var pos = qi.selectionStart; renderCustomers(); var n = document.getElementById('q'); n.focus(); n.setSelectionRange(pos, pos); }); }
    var qsc = document.getElementById('cq-scope'); if (qsc) qsc.addEventListener('change', function () { pick.both = qsc.value === 'both'; renderCustomers(); var n = document.getElementById('q'); if (n) n.focus(); });
  }
  var pk = { cid: null, excl: {}, pre: {}, mode: null }, pkHold = {};
  /* @pickup — this visit's pickup ticks for one customer */
  function pkFor(cid) { if (pk.cid !== cid) { if (pk.cid && (pk.later || Object.keys(pk.keep || {}).length)) pkHold[pk.cid] = pk; pk = pkHold[cid] || { cid: cid, excl: {}, pre: {}, mode: null }; delete pkHold[cid]; pk.mode = null; pk.debtsDone = false; } return pk; }
  var PK_PROD = { received: 1, detailed: 1, inprocess: 1, assembled: 1 };
  /* @pickup @nav */
  function pkGo(s, prm) { if (s === 'pickup') { if (tab === 'detail' && !detLeaveTo('customers')) return; pick.cust = (prm && prm.customerId) || pick.cust; pick.order = null; render(); return; } if (s === 'home') { window.closeModal(); openTab('home'); return; } if (s === 'quickform' && prm && prm.cid) { window.closeModal(); pkQuickOpen(prm.cid); return; }   window.go(s, prm); }
  /* @pickup @money @card */
  function pkKit(v, extra) {
    var me = op ? V2.employees.emp(v.staff, op.empId) : null;
    window.__pickExcl = {}; window.__pickPre = {}; if (pk.cid) { window.__pickExcl[pk.cid] = pk.excl; window.__pickPre[pk.cid] = pk.pre; }
    return V2.pickup.kitFor(v, Object.assign({ till: logFold('till'), collections: logFold('collections'), isOwner: !!(me && me.role === 'owner'), mgr1056: !!(me && me.role === 'manager'),   store: store(), window: window, document: document,
      can: function (r) { return !!me && V2.staff.can(me, r, v.staff.rolePerms); }, empName: function () { return (me && me.name) || ''; },
      modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m, /^(⚠|🔒|❌)/.test(m)); }, denyMsg: function () { toast('🔒 Not allowed for your role', true); },
      go: pkGo, render: function () { render(); }, val: function (id) { var el = document.getElementById(id); return el ? String(el.value || '') : ''; },
      askText: function (o, cb) { pkAskText(o, cb); },
      requireDrawer: function () { if (pkDrawer(v)) return true; toast('💵 Count a drawer in first — cash goes in the drawer', true); return false; },
      uid: function () { return uid('o'); }, number: function () { return nextNumber(views()); }, printBagInvoice: function (id) { var v4 = views(), o4 = orderById(v4, id); if (o4) printTicket(o4, v4, false, false); },
      pay: payHub, onSave: saveAs(function () { return me ? me.id : null; }, { after: function () { render(); } }),
      /* @card */
      cards: cardsHub.on ? v.cards : null,   payActive: function () { return V2.cardonfile.payActiveFor(cardsHub.on); }, paySurcharge: function (due) { return cardFeeOf(v, Math.round((Number(due) || 0) * 100)) / 100; },
      chargeGuard: function () { return cofPure().chargeGuard(); }, idemKey: function (p, parts) { return cofPure().idemKey(p, parts); },
      cardOkAt: function (card, cid) { return cofOkAt(v)(card, cid); },
      chargeSavedCard: function (c, card, cents, extra) { var k = cofKit(views()), kc = k.custById[c.id] || c, kd = ((kc && kc.cards) || []).filter(function (x) { return x.id === card.id; })[0] || card;
        return k.chargeSavedCard(kc, kd, cents, extra).then(function (res) { k.saveDB(); return res; }); },
      printText: function (text, doc, sid, rack) { var kp = V2.print.kitFor(v.pricebook, v.customers); sendToPrinter({ text: String(text || ''), rack: rack || '', qr: '', store: sid != null ? kp.storeFamily(Number(sid)) : Number(store()), copies: kp.PC(doc || 'receipt').copies || 1 }, true); } }, extra || {}));
  }
  /* @pickup @input */
  function pkAskText(o, cb) { askBox({ title: o.title, label: o.label, value: o.value, numeric: o.numeric, ok: o.ok, placeholder: o.placeholder, message: o.blank ? 'That can\'t be blank.' : '' }, function (t) { if (o.required && !String(t || '').trim()) { pkAskText(Object.assign({}, o, { blank: true }), cb); return; } cb(t); }); }
  /* @pickup @account — who pays a customer's pickup */
  function pkPayer(v, c) { var k = pkKit(v), pc = k.custById[c.id], p = pc ? k.billCust(pc) : null; return (p && p.id) || c.id; }
  /* @pickup @order — one customer's orders for this visit */
  function pkLists(c, v) {
    var p = pkFor(c.id), mine = v.orders.filter(function (o) { return o.custId === c.id && !o.voided; }).sort(function (a, b) { return String(a.number).localeCompare(String(b.number)); });
    var rids = V2.pickup.pickupReadyIds(v.orders, c.id), ready = mine.filter(function (o) { return rids.indexOf(o.id) >= 0; }), prod = mine.filter(function (o) { return PK_PROD[o.status]; });
    var kp = p.keep || {}, hids = Object.keys(kp).length ? V2.pickup.pickupHeldIds(v.orders, c.id) : [], keepH = mine.filter(function (o) { return kp[o.id] && !p.excl[o.id] && hids.indexOf(o.id) >= 0; });
    var on1076 = {}; if (p.later) ready.forEach(function (o) { if (!p.excl[o.id]) on1076[o.id] = 1; }); ready.concat(keepH).forEach(function (o) { if (kp[o.id] && !p.excl[o.id]) on1076[o.id] = 1; }); Object.keys(p.pre).forEach(function (k) { if (p.pre[k] === 'later' && !on1076[k]) delete p.pre[k]; }); Object.keys(on1076).forEach(function (k) { p.pre[k] = 'later'; });
    var sel = ready.filter(function (o) { return !p.excl[o.id]; }).concat(prod.filter(function (o) { return p.pre[o.id]; })).concat(keepH), ask = '';
    sel.forEach(function (o) { var a = !ask && p.pre[o.id] === 'later' ? V2.prepay.ownerAsked(o) : ''; if (a) ask = 'order ' + o.number + ' has ' + a + ' waiting on the owner'; });
    return { sel: sel, desel: ready.filter(function (o) { return p.excl[o.id]; }),
      prod: prod.filter(function (o) { return !p.pre[o.id]; }), choice: ready.length + prod.length > 1 || Object.keys(p.pre).length > 0,
      ask: ask, later: sel.length > 0 && sel.every(function (o) { return !!p.pre[o.id]; }) && sel.some(function (o) { return p.pre[o.id] === 'later'; }) };
  }
  var PNP_PROMISE = 'I released these clothes unpaid and I will follow up with the customer to collect within 60 days. Honor system — I do not owe this money myself.';
  /* @collections @pickup — the date 60 days out by which a clerk's unpaid */
  function pnpFollowUpBy() { var d = new Date(); d.setDate(d.getDate() + 60); return isoDate(d); }
  /* @owner @permission — is the person working this screen the owner? */
  function pkIsOwner(v) { var e = op ? V2.employees.emp(v.staff, op.empId) : null; return !!(e && e.role === 'owner'); }
  /* @pickup @collections @ar */
  function pkUnpaid(cid, reason, initials) {
    var v = views(), c = v.customers.filter(function (x) { return x.id === cid; })[0]; if (!c) return;
    var p = pkFor(cid); if (p.later || pkLists(c, v).later) { toast('💳 Pay now — pick up later is on: nothing goes out today, so nothing is released unpaid — tap ↩ Hand them over now first', true); return; }
    if (Object.keys(p.pre).length) { toast('💵 Untick the prepay first — PNP is for clothes going out today', true); return; }
    var L = pkLists(c, v), own = pkIsOwner(v), plan = V2.prepay.pickupPlanMany(L.sel, v.money, v.orders, 'account', {}, { note: 'UNPAID PICKUP — ' + reason, payer: pkPayer(v, c) });
    if (plan.refused) { toast(plan.refused, true); return; }
    for (var i = 0; i < plan.facts.length; i++) { var fx = plan.facts[i]; if (!rec(fx.type, fx.key, fx.payload)) { render(); return; } }
    plan.per.forEach(function (x) { var pl = { orderId: x.orderId, cents: x.open, reason: reason.slice(0, 200) }; if (!own) { pl.initials = initials.slice(0, 6); pl.followUpBy = pnpFollowUpBy(); pl.review = 'pending'; } rec('order.unpaidRelease', x.orderId, pl); });
    pk = { cid: null, excl: {}, pre: {}, mode: null };
    render(); syncNow();
    pkPaidScreen(function (k) { var inv = k.unpaidInvoicesText(L.sel.map(function (o) { return k.orderById[o.id]; }).filter(Boolean), k.custById[cid]); return k.unpaidReleasedHtml(L.sel.map(function (o) { return o.number; }), plan.open / 100, own, inv, c); }, false);    
  }
  /* @drawer @pickup — is a cash drawer counted in at this store? No cash hand-over without one */
  function pkDrawer(v) { var st = store(); return v.money.drawers.some(function (d) { return d.store === st && d.open; }); }
  /* @pickup @order @render — an order's piece count */
  function pkPcs(o) { var unit = arguments[1], wf = function (x) { return x.kind === 'washfold' || (x.lines || []).some(function (l) { return l.wfLbs != null || l.wfLoad; }); }; if (Array.isArray(o)) { var n = o.reduce(function (s, x) { return s + pkPcs(x); }, 0), q = o.some(wf) ? V2.pricing.wfQty(o) : null; return (n || !q ? n + (unit === 'pcs' ? ' pcs' : ' piece' + (n !== 1 ? 's' : '')) : '') + (q ? (n ? ' · ' : '') + q : ''); } return wf(o) ? V2.pricing.wfPieces(o) : ((o.lines && o.lines.length) || o.pieces || 0); }
  /* @pickup @bag — the bags going out */
  function pkBags(pkK, sel) { return sel.reduce(function (s, o) { var x = pkK.orderById[o.id]; return s + (x ? pkK.orderBags(x) : 1); }, 0); }
  /* @order @render */
  function pkStatus(o) { return '<span class="pill ' + o.status + '">' + esc(statusWord(o)) + '</span>'; }
  /* @pickup @order @assemble — where an order still in production is NOW, in the counter's words */
  function pkWhere(o) {
    var n = (o.lines || []).length, sc = (o.scanned || []).length, w;
    if (o.status === 'assembled') w = '🎒 bagged — waiting to be racked';
    else if (o.bay) w = '📦 ON ASSEMBLY · bay ' + o.bay + (n ? ' · ' + sc + ' of ' + n + ' pcs in the bay' : '');
    else if (o.status === 'inprocess') w = '🧺 in cleaning / pressing';
    else if (o.status === 'detailed') w = '🧺 detailed — in cleaning';
    else if (o.status === 'received' && o.kind === 'washfold') w = '🧺 taken in — waiting to be weighed';
    else if (o.status === 'received') w = '📥 taken in — waiting for Detail';
    else w = statusWord(o);
    return w + (String(o.store) !== String(store()) ? ' · ' + storeName(o.store) + ' ticket' : '');
  }
  /* @pickup @order @render */
  function pkStillTop(L) {
    if (!L.prod.length) return '';
    var list = L.prod.slice().sort(function (a, b) { return (b.bay ? 1 : 0) - (a.bay ? 1 : 0) || String(a.promise || '').localeCompare(String(b.promise || '')); });
    var onBay = list.filter(function (o) { return o.bay; }).length;
    return '<div class="pk-alsoin"><div class="pk-alsoin-h">⚠ ALSO IN THE SHOP — NOT READY: ' + list.length + ' order' + (list.length !== 1 ? 's' : '') + ' · ' + esc(pkPcs(list)) + (onBay ? ' · ' + onBay + ' on assembly now' : '') + '</div>' +
      list.map(function (o) { return '<div class="pk-alsoin-row">' + pkOrdLink(o) + ' <span>' + esc(pkWhere(o)) + '</span> <span class="muted">' + esc(pkPcs([o], 'pcs')) + (o.promise ? ' · promised ' + esc(V2.usdates.usDay(o.promise)) : '') + '</span></div>'; }).join('') +
      '<div class="muted" style="font-size:13px;margin-top:4px">Not in today\'s sale — tell the customer. Prepay or ✅ Check out now is under STILL WITH US below.</div></div>';
  }
  /* @pickup @order @nav — an order number that opens its order screen */
  function pkOrdLink(o) { return '<b class="num pk-ordlink" role="button" tabindex="0" data-act="ov-open" data-id="' + esc(o.id) + '" title="Open this order — change its promise date, see its pieces">' + esc(o.number) + ' ▸</b>'; }
