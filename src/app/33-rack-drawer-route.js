/* @drawer @money @rack — the rack screen, the cash drawer, and the start of the route (src/app/33-rack-drawer-route.js) */
  /* @rack @screen — the Rack screen */
  function renderRack() {
    var v = views(), cust = custOf(v), mode = rackModeNow(v), shop = v.pricebook.rackMode || 'last2', m = rk.msg, html = '', vans = V2.stores.routeStoreId != null || V2.stores.counterIds.length > 1;
    html += '<div class="card' + (truckOn() ? ' queue' : '') + '"><div class="row between"><h2 style="margin:0">' + (truckOn() ? '🚚 Loading ' + esc(truckVan()) : 'Shelves') + '</h2><div class="row">' +
      (!vans ? '' : '<button class="' + (truckOn() ? 'go' : 'plain') + '" data-act="rk-truck">' + (truckOn() ? '🚚 On-truck mode: ON — tap to go back to the shelves' : '🚚 Load the van') + '</button>' +
      VANS.map(function (x) { return '<button class="chip' + (x === truckVan() ? ' on' : '') + '" data-act="rk-van" data-v="' + esc(x) + '">' + esc(x) + '</button>'; }).join('')) + '</div></div></div>';
    if (truckOn()) html += '<div class="card" style="background:#fff3cd;border:2px solid #b8860b;font-weight:800;color:#7a5b00">🚚 ON-TRUCK MODE — every scan loads onto <b>' + esc(truckVan()) + '</b> (not a rack bin). Turn this OFF when the route is loaded.</div>';
    else {
      html += '<div class="card" style="background:#eef3f8;border:1px solid #c3d2e0;font-weight:700;color:#33506b">🗄 Scans go to <b>SHELVES</b>' + (vans ? ' · not the van' : '') + '</div>';
      var offAt = Number(ls('dcpos-v2-ontruck-off')) || 0;
      if (offAt && (Date.now() - offAt) < 20 * 60000) html += '<div class="card" style="background:#fff3cd;border:2px solid #b8860b;color:#7a5b00"><b>🚚 Still loading ' + esc(truckVan()) + '?</b> ON-TRUCK switched off ' + Math.max(1, Math.round((Date.now() - offAt) / 60000)) + ' min ago when you left this screen. <button class="go" data-act="rk-truck">🚚 Resume loading the van</button></div>';
    }
    html += '<div class="card"><div class="row between"><h2 style="margin:0">Scan to rack</h2><label>Mode<select id="rk-mode">' + V2.rack.MODES.map(function (x) { return '<option value="' + x + '"' + (x === mode ? ' selected' : '') + '>' + V2.rack.MODE_LABEL[x] + (x === shop ? ' (shop default)' : '') + '</option>'; }).join('') + '</select></label></div>' +
      '<form data-form="rackscan" class="row" style="margin-top:10px"><label style="flex:1">Scan a bag ticket or any tag in the bag<input name="code" id="rackscan" autocomplete="off" placeholder="scan, then Enter"></label><button class="go">Enter</button></form>' +
      '<p class="muted" style="margin:8px 0 0">Racking always takes a scan. The first scan marks it <b>Ready</b> at ' + (mode === 'manual' ? 'the spot you type' : V2.rack.MODE_LABEL[mode].toLowerCase()) + '; a second scan moves it there. ' + (mode !== shop ? '<b>Back to ' + V2.rack.MODE_LABEL[shop].toLowerCase() + ' when you leave this screen.</b>' : '') + '</p></div>';
    if (m) html += '<div class="card note' + (m.kind === 'bad' ? ' asm-bad' : m.kind === 'warn' ? ' warn' : m.kind === 'ok' ? ' good' : '') + '" style="font-size:17px;font-weight:700">' + esc(m.text) + '</div>';
    if (rk.manual) { var mo = orderById(v, rk.manual.orderId);
      html += '<div class="card"><h2>Where did you put ' + esc(mo ? mo.number : '') + '?</h2><p class="muted">' + esc(rk.manual.why) + '</p><div class="row"><label style="flex:1">Location (required)<input id="rk-loc" autocomplete="off" value="' + esc(mo && mo.where || '') + '" placeholder="e.g. Back wall · shelf 3"></label>' +
        '<label style="flex:2">A note for this spot<input id="rk-note" autocomplete="off" value="' + esc(mo && mo.whereNote || '') + '" placeholder="e.g. oversized comforter, folded on top"></label><button class="go" data-act="rk-manual-save">Save and mark Ready</button><button class="plain" data-act="rk-manual-cancel">Cancel</button></div></div>'; }
    html += rackUndoHtml(v, cust);
    if (rk.unrack && !rk.undo) { var uo = orderById(v, rk.unrack);
      html += '<div class="card"><h2>Un-rack ' + esc(uo ? uo.number : '') + '</h2><p class="muted">Send it back to production for a fix. It leaves the rack; scan it again when it is ready.</p><div class="chips">' +
        ['Spot found', 'Touch-up', 'Wrinkled', 'Damage', 'Re-clean'].map(function (r) { return '<button class="chip" data-act="rk-unrack-do" data-reason="' + esc(r) + '">' + esc(r) + '</button>'; }).join('') + '<button class="plain" data-act="rk-unrack-cancel">Cancel</button></div></div>'; }
    var rs = rkSess().rackSess().ids, sess = Object.keys(rs).map(function (k) { return rs[k]; }).sort(function (a, b) { return b.at - a.at; });
    html += '<div class="card"><div class="row between"><h2 style="margin:0">This session — ' + sess.length + ' racked</h2>' + (sess.length ? '<button class="plain" data-act="rk-sess-reset">Start a new count</button>' : '') + '</div>' +
      (sess.length ? '<div class="list" style="margin-top:8px">' + sess.map(function (s) { return '<div class="item"><span><b class="num">' + esc(s.num) + '</b> ' + esc(s.name) + '</span><span class="num">' + esc(s.loc) + '</span></div>'; }).join('') + '</div>' : '<p class="muted" style="margin:8px 0 0">Every order you rack now is listed here, so you can check the whole set at a glance.</p>') + '</div>';
    var waiting = v.orders.filter(function (o) { return !o.voided && o.status === 'assembled'; }).sort(function (a, b) { return (a.assembledAt || 0) - (b.assembledAt || 0); });
    html += '<div class="card"><h2>Waiting to rack — assembled (' + waiting.length + ')</h2>' + (waiting.length ? '<div class="list">' + waiting.slice(0, 40).map(function (o) { return '<div class="item" data-act="rk-focus"><span><b class="num">' + esc(o.number) + '</b> ' + esc(custName(cust[o.custId])) + ' <span class="muted">' + o.lines.length + ' pc</span></span><span class="muted">' + (V2.assembly.isPlant(o.store) ? 'scan to rack' : esc(V2.stores.familyName(o.store)) + ' — rack when it arrives') + ' <button class="plain" data-act="rk-undo-open" data-id="' + esc(o.id) + '" title="Send it back to production">↩ Un-assemble</button></span></div>'; }).join('') + '</div>' : '<p class="muted">None.</p>') + '</div>';
    var ready = v.orders.filter(function (o) { return !o.voided && o.status === 'ready'; }).sort(function (a, b) { return (b.readyAt || 0) - (a.readyAt || 0); }).slice(0, 8);
    html += '<div class="card"><h2>Just racked</h2>' + (ready.length ? '<table><tbody>' + ready.map(function (o) { return '<tr><td class="num"><b>' + esc(o.number) + '</b></td><td>' + esc(custName(cust[o.custId])) + (V2.prepay.payState(o, v.money) === 'paid' ? ' <span class="pill ready">✓ paid</span>' : '')   + '</td><td class="num">' + esc(o.where || '') + (o.whereNote ? ' <span class="muted">— ' + esc(o.whereNote) + '</span>' : '') + '</td><td><button class="plain" data-act="rk-unrack" data-id="' + esc(o.id) + '">Un-rack</button></td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">Nothing yet.</p>') + '</div>';
    main(html);
    if (!rk.manual && !rk.unrack && !rk.undo) setTimeout(function () { var s = document.getElementById('rackscan'); if (s && document.activeElement !== s && !typing() && !keysTopBox()) s.focus(); }, 0);
  }
  /* @rack */
  function unrackAsk(oid) { asmXKit(views()).unrackAsk(oid); }
  /* @rack @permission */
  window.unrackDo = function (oid, reason) {
    var v = views(), uo = orderById(v, oid), r = uo && asmXKit(v).unrackReason(oid, reason); window.closeModal(); if (!r) { toast('Only a racked order can be un-racked', true); return; }
    pinAsk({ title: 'Un-rack ' + uo.number, sub: 'Back to production: ' + r.fact.reason + '. Its spot (' + (uo.where || '—') + ') is freed.', ok: 'Un-rack it', need: 'unrack', gate: 'un-rack ' + uo.number,
      go: function (emp) { if (rec('order.unracked', oid, r.fact, emp.id)) { rk.msg = { kind: 'info', text: uo.number + ' sent back to production (' + r.fact.reason + ') — ' + emp.name }; toast(r.said || '↩️ sent back'); } render(); syncNow(); } });
  };
  /* @input */
  if (!window.val) window.val = function (id) { var e = document.getElementById(id); return e ? e.value : ''; };
  /* @rack @input — every Rack button */
  function rackAct(act, b) {
    if (act === 'rk-manual-save') { rackManualSave(); return; }
    if (act === 'rk-manual-cancel') { rk.manual = null; render(); return; }
    if (act === 'rk-truck') { var wasOn = truckOn(); ls('dcpos-v2-ontruck', wasOn ? null : '1'); ls('dcpos-v2-ontruck-off', wasOn ? String(Date.now()) : null); toast(truckOn() ? '🚚 ON-TRUCK mode — scans load onto ' + truckVan() : '🗄️ Back to normal racking (shelves)'); render(); return; }
    if (act === 'rk-van') { ls('dcpos-v2-van', b.dataset.v); render(); return; }
    if (act === 'rk-unrack') { unrackAsk(b.dataset.id); return; }
    if (act === 'rk-unrack-cancel') { rk.unrack = null; render(); return; }
    if (act === 'rk-undo-open') { rackUndoOpen(b.dataset.id); return; }
    if (act === 'rk-undo-cancel') { rk.undo = null; rk.unrack = null; render(); return; }
    if (act === 'rk-unrack-do') {
      var id = rk.unrack, why = b.dataset.reason, uo = orderById(views(), id); if (!uo) { rk.unrack = null; render(); return; }
      pinAsk({ title: 'Un-rack ' + uo.number, sub: 'Back to production: ' + why + '. Its spot (' + (uo.where || '—') + ') is freed.', ok: 'Un-rack it', need: 'unrack', gate: 'un-rack ' + uo.number,
        go: function (emp) { rk.unrack = null; rk.undo = null; if (rec('order.unracked', id, { orderId: id, reason: why }, emp.id)) rk.msg = { kind: 'info', text: uo.number + ' sent back to production (' + why + ') — ' + emp.name }; render(); } });
      return;
    }
    if (act === 'rk-sess-reset') { rkSess().rackSessReset(); rkSessKeep(); render(); return; }
    if (act === 'rk-focus') { var s = document.getElementById('rackscan'); if (s) s.focus(); return; }
  }
  document.addEventListener('change', function (ev) { var t = ev.target; if (t && t.id === 'rk-mode') { var shop = views().pricebook.rackMode || 'last2'; rk.pick = t.value === shop ? null : t.value; toast('Racking by ' + V2.rack.MODE_LABEL[t.value].toLowerCase() + (rk.pick ? ' — until you leave this screen' : ' (the shop default)')); render(); } });

  var drawerSt = { drawerCounts: {} };
  /* @drawer @employee — the person whose PIN opened the Drawer tab, else nobody */
  function drawerWho(v) { return op && op.tab === 'drawer' ? V2.employees.emp(v.staff, op.empId) : null; }
  /* @drawer @money */
  function drawerKit(v, who, modalFn) {
    if (who === undefined) who = drawerWho(v); drawerSt.employeeId = who ? who.id : null;
    return V2.drawer.kitFor(v.pricebook, v.orders, v.customers, v.money, logFold('till'), { store: store(), storeName: storeName(store()), state: drawerSt, window: window, document: document,
      can: function (r) { return !!(who && V2.staff.can(who, r, v.staff.rolePerms)); }, empName: function () { return who ? who.name : ''; }, empRole: function () { return who ? who.role : ''; }, nameOf: function (id) { return empName(v, id); },
      rolePerms: function (role) { return V2.staff.rolePerms(v.staff.rolePerms, role); }, denyMsg: function () { toast('🔒 Not allowed — ask a manager or owner', true); },
      toast: function (m) { toast(m, /^(💵 Count|A drawer is already|No open drawer|🚐|This drawer)/.test(m)); }, go: function (t) { openTab(t || 'home'); }, redraw: function () { render(); },
      modal: modalFn || function (h) { window.__v1modal(String(h).split("loginThen('drawer')").join('drawerLogin()')); }, closeModal: function () { window.closeModal(); },
      printText: function (text) { sendToPrinter({ text: text, rack: '', qr: '', store: Number(store()), copies: 1 }, true); },
      closeDayAfterDrawer: function () { if (who) drawerCloser = { id: who.id, name: who.name, at: Date.now() }; window.closeDayAfterDrawer(); }, drawerProdAsk: function () { if (who) drawerCloser = { id: who.id, name: who.name, at: Date.now() }; window.drawerProdAsk(); },
      onSave: saveAs(function () { return who ? who.id : null; }, { ok: true }) });
  }
  /* @drawer @timeclock */
  function drawerReminder(who) {
    drawerKit(views(), null, function (h) { cardBox('<div class="v1rep">' + String(h).split('onclick="closeModal();loginThen(\'drawer\')"').join('onclick="drawerLogin()" data-act="card-close"').split('onclick="closeModal()"').join('data-act="card-close"') + '</div>'); }).drawerClockoutReminder(who);
  }
  /* @drawer @input */
  window.drawerInput = function (key, value) { drawerKit(views()).drawerInput(key, value); };
  /* @drawer @money */
  window.checkInDrawer = function () { drawerKit(views()).checkInDrawer(); };
  /* @drawer @money @print */
  window.checkOutDrawer = function () { drawerKit(views()).checkOutDrawer(); };
  /* @drawer @money @print */
  window.checkOutDrawerMatched = function (shown) { drawerKit(views()).checkOutDrawer(true, shown); };
  /* @drawer @permission — the Drawer's PIN door */
  window.drawerLogin = function () { pinAsk({ title: 'Drawer — your PIN', sub: 'What you do here is written down under your name.', ok: 'Open Drawer', need: 'drawer', gate: 'drawer screen',
    go: function drawerGo(emp) { if (tileGate('drawer', emp, function () { drawerGo(emp); })) return; window.closeModal(); leaveTab('drawer'); op = { empId: emp.id, tab: 'drawer' }; tab = 'drawer'; render(); } }); };
  /* @drawer @screen — the Drawer screen */
  function renderDrawer() {
    var v = views(), who = drawerWho(v), st = store(), ds = v.money.drawers.filter(function (d) { return d.store === st; }), last = ds.filter(function (d) { return !d.open; }).slice(-1)[0];
    var html = '<div class="card v1rep">' + drawerKit(v, who).renderDrawer().split("loginThen('drawer')").join('drawerLogin()') + '</div>';
    if (!(who && V2.staff.can(who, 'drawer', v.staff.rolePerms))) last = null;
    if (last) html += '<div class="card"><h2>Last close</h2><table><tbody><tr><th>Counted</th><td class="num">' + money(last.counted) + (last.matched ? ' — counted to the expected amount' : '') + ' (expected ' + money(last.expected) + ')</td></tr><tr><th>Over / short</th><td class="num ' + (last.overShort ? 'bad' : 'good') + '">' + (last.overShort ? (last.overShort < 0 ? 'short ' : 'over ') + money(Math.abs(last.overShort)) : 'balanced') + '</td></tr><tr><th>Deposit</th><td class="num">' + money(last.pull) + ' — leaves ' + money(last.leaves) + '</td></tr></tbody></table></div>';
    main(html);
  }

  var rt = { route: null, day: null, cid: null, screen: 'home', door: null, p: { filt: 'all', q: '' } };
  var rd = { q: '', form: null };
  /* @route */
  function routeKit(v) { return V2.route.kitFor(v.pricebook, v.orders, v.customers, v.money, logFold('routeLog').log); }
  /* @route @render @screen @pickup — the Route board, the route's home */
  function renderRoute() {
    var v = views(), k = routeKit(v), routes = k.routes, weds = k.routeWeds(5);
    if (!rt.route || routes.indexOf(rt.route) < 0) rt.route = routes[0];
    if (!rt.day || weds.indexOf(rt.day) < 0) rt.day = k.defaultRouteDay();
    if (rt.door) { renderRouteDoor(v); return; }
    if (rt.screen === 'driver' && !rt.cid) { renderRouteDriver(v, weds); return; }
    if (rt.cid) { renderRouteStop(v, k); return; }
    var cur = rt.day === weds[0], dk = doorKit(v);
    var chips = function (list, curV, act, lab) { return list.map(function (x) { return '<button class="chip' + (x === curV ? ' on' : '') + '" data-act="' + act + '" data-v="' + esc(x) + '">' + esc(lab ? lab(x) : x) + '</button>'; }).join(''); };
    main('<div class="card"><h2>Route</h2><div class="chips">' + chips(routes, rt.route, 'rt-route') + ' <button class="chip" onclick="addRoute()">＋ route</button> <button class="chip" onclick="renameRoute(' + jsArg(rt.route) + ')">✏️ Rename this route</button></div>' +
      (k.routeCustomersOn(rt.route).length ? '' : '<div class="panel" style="background:#fff7e0;border:1px solid #f0d98a;color:#1d232b"><div><b>⚠️ "' + esc(rt.route) + '" has no customers on it.</b></div><p class="help" style="margin:4px 0 8px">An empty route still shows in this picker and opens to a blank board, which is confusing to click.</p><button class="back" onclick="removeRoute(' + jsArg(rt.route) + ')">✕ Remove this empty route</button></div>') +

      '<div class="chips" style="margin-top:8px">' + chips(weds, rt.day, 'rt-day', function (d) { return (d === weds[0] ? 'This run · ' : '') + V2.usdates.usDay(d); }) + '</div>' +
      '<div class="row" style="margin-top:10px"><button class="go" data-act="rt-driver">📱 Driver app</button><button class="go" data-act="rt-manifest">🖨 Manifest</button></div></div>' +
      '<div class="v1rep"><div class="panel" id="pickupInbox" style="display:none"></div></div>' +
      '<div class="v1rep">' + k.notRackedDueHTML(rt.route) + dk.unplacedJointHtml() + '</div>' + rdCardHtml(v) +        
      '<div class="card v1rep"><h2 style="margin:0 0 6px">' + (cur ? 'This run' : 'Scheduled') + ' · ' + esc(V2.usdates.usDay(rt.day)) + '</h2><div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:8px">' + [['all', 'Everybody'], ['pickup', '📥 Pickups'], ['delivery', '📤 Deliveries'], ['items', '🧺 Has items']].map(function (f2) { return '<button class="chip' + ((rt.p.filt || 'all') === f2[0] ? ' on' : '') + '" data-act="rt-filt" data-v="' + f2[0] + '">' + f2[1] + '</button>'; }).join('') + '</div>' +
        '<input id="rhq" placeholder="🔎 search name or phone…" value="' + esc(rt.p.q || '') + '" oninput="rhFilter(this.value)"><div id="rhList">' + dk.routeHomeRows(rt.route, rt.day, rt.p.filt || 'all', rt.p.q || '') + '</div></div>' +
      '<div class="card v1rep"><h3 style="margin:0">📍 Stops on ' + esc(rt.route) + ' (' + k.routeCustomersOn(rt.route).length + ')</h3><p class="help" style="margin:4px 0 8px">Keep the stops in driving order — ⬆ ⬇ or type a number; ★ a standing stop; + pickup for this run. 🚪 People who share a stop number are one stop and move together. Type the number of a stop at the same street address to join it (when only the house number matches, you are asked); any other number moves them there.</p><div id="rtStopList">' + rtStopKit(v).routeStopRows(rt.route) + '</div></div>' + '<div class="card v1rep">' + dk.routeDoneToday(rt.route) + '</div>');
    setTimeout(pickInboxLoad, 30);
  }
  /* @route @stop @customer */
  function rtStopKit(v) { var me = op ? V2.employees.emp(v.staff, op.empId) : null;
    return V2.route.kitFor(v.pricebook, v.orders, v.customers, v.money, logFold('routeLog').log, { go: function (s2, p) { routeGo(s2, p); },     toast: function (m) { toast(m); }, confirm: function (m) { return window.confirm(m); }, document: document,
      empName: function () { return (me && me.name) || ''; }, custName: function (c) { var c2 = v.customers.filter(function (x) { return x.id === c.id; })[0]; return c2 ? custName(c2) : ''; },
      modal: function (h) { window.__v1modal(h); }, askText: function (o, cb) { askBox({ title: o.title, message: o.message, label: o.label, value: o.value, ok: o.ok || 'OK' }, function (t) { if (o.required && !String(t || '').trim()) return; cb(t); }); },
      ownerGate: function (msg) { if (me && me.role === 'owner') return true; toast(msg, true); return false; },
      onSave: saveAs(function () { return me ? me.id : null; }) }); }
  ['setStop', 'moveStop', 'toggleAlways', 'toggleSkipWeek', 'requestPickup', 'clearPickup', 'removeFromRoute', 'addRoute', 'removeRoute', 'renameRoute'].forEach(function (fn) { window[fn] = function () { var k = rtStopKit(views()); return k[fn].apply(null, arguments); }; });
  var rtW = {};
  /* @route @money @card @switch @driver @stop — the route door kit on what this tablet holds */
  function doorKit(v, more) { var me = op ? V2.employees.emp(v.staff, op.empId) : null;
    return V2.routedoor.kitFor(v.pricebook, v.orders, v.customers, v.money, logFold('routeLog').log, Object.assign({ window: rtW, state: { params: Object.assign(rt.p, { route: rt.route, day: rt.day }), screen: rt.screen === 'driver' ? 'driver' : 'route', store: Number(store()) || V2.stores.routeCounter }, localStorage: rtLS, document: document, backBar: function (t) { return rtBackBar(t); },
      genOrderNumber: function (sid, list) { return V2.numbers.kitFor(list || v.orders, { band: numBand(), v1: v.pricebook.numbering === 'v1', logEvent: function (a, b) { toast(a + ' — ' + b, true); } }).next(Number(sid) || Number(store()) || V2.stores.routeCounter); },
      toast: function (m) { toast(m, /^[⚠⛔]/.test(m)); }, go: function (scr, p) { routeGo(scr, p); }, render: function () { render(); },     uid: function () { return uid('rc'); }, homeStore: function () { return Number(store()) || V2.stores.routeCounter; }, store: store(),
      modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); },
      askText: function (o, cb) { askBox({ title: o.title, message: o.message, label: o.label, ok: o.ok || 'OK', value: o.value }, function (t) { if (o.required && !String(t || '').trim()) { toast('That can\'t be blank.', true); return; } cb(t); }); },
      isOwner: function () { return !!(me && me.role === 'owner'); }, empName: function () { return (me && me.name) || ''; }, nameOf: function (id) { var e2 = id ? V2.employees.emp(v.staff, id) : null; return (e2 && e2.name) || ''; },
      onSave: saveAs(function () { return me ? me.id : null; }, { ok: true }),
      pickupKit: function (x) { return pkKit(v, x); },
      loadPickupInbox: function () { pickInboxLoad(); },
      setTimeout: function (fn, ms) { return setTimeout(fn, ms); },
      onText: function (kind, cid, d, ids) { textOut(kind, cid, d, ids); }, trailAdd: function (kind, what, ctx) { trail(kind, what, ctx); },
      /* @card */
      cards: cardsHub.on ? v.cards : null, cardsOn: cardsHub.on, idemKey: function (p, parts) { return cofPure().idemKey(p, parts); }, moneyAlarm: function (a) { cofPure().moneyAlarm(a); },
      chargeSavedCard: function (c, card, cents, extra) { var k = cofKit(views()), kc = k.custById[c.id] || c, kd = ((kc && kc.cards) || []).filter(function (x) { return x.id === card.id; })[0] || card;
        return k.chargeSavedCard(kc, kd, cents, extra).then(function (res) { k.saveDB(); return res; }); },
      cardMarkDeclined: function (c, card, res) { var k = cofKit(views()), kc = k.custById[c.id], kd = kc && (kc.cards || []).filter(function (x) { return x.id === card.id; })[0]; if (kd) { k.cardMarkDeclined(kc, kd, res); k.saveDB(); } },
      routeAltStop: function (cid) { window.routeAltStop(cid); },
      payLinkAsk: function (cid) { window.payLinkAsk(cid, false, true); } }, more || {})); }
  var pkW = {}, pkSig = null;
