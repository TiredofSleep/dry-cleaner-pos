/* @route @pickup @sms — the driver's screen: stops, scanning in the van, texts, adding a stop (src/app/34-route-screen.js) */
  /* @store @route — the delivery store */
  function routeStoreId(v) { var st = (v.pricebook && v.pricebook.stores) || {}, k = Object.keys(st).filter(function (id) { return !st[id].retired && V2.stores.isRoute(id, st[id].name); })[0]; return k ? Number(k) : null; }
  /* @route @driver @pickup — the pickup inbox kit on this tablet */
  function pickKit(v) { var me = op ? V2.employees.emp(v.staff, op.empId) : null;
    return V2.pickinbox.kitFor(v.customers, logFold('inbox'), { routes: (v.pricebook.routes && v.pricebook.routes.length) ? v.pricebook.routes : [V2.shop.ROUTE.name],
      state: { params: { route: rt.route }, screen: rt.screen === 'driver' ? 'driver' : 'route', store: routeStoreId(v) }, window: pkW, document: document, sync: pickSync,
      toast: function (m) { toast(m, /^⚠|not found|not saved/.test(m)); }, go: function (scr, p) { routeGo(scr, p); }, uid: function () { return uid('c'); }, empName: function () { return (me && me.name) || ''; },
      onSave: saveAs(function () { return me ? me.id : null; }, { stop: true, ok: true }) }); }
  /* @pickup @sync — what the inbox counts as the hub's answer */
  function pickSync() { return { paired: !!(S && S.accessToken), err: syncErr, at: lastSync }; }
  /* @route @driver @pickup — fills #pickupInbox when the screen has one */
  function pickInboxLoad() { if (!S || !document.getElementById('pickupInbox')) return; pickKit(views()).loadPickupInbox(); }
  /* @pickup @sync — after a sync, the box is refilled only when what it would say changed */
  function pickInboxTick() { if (!S || !document.getElementById('pickupInbox')) return; var a = V2.pickinbox.hubAnswer(logFold('inbox'), pickSync(), Date.now());
    var sig = a.err ? 'err:' + a.err : 'ok:' + a.requests.map(function (p) { return p.id; }).join(','); if (sig === pkSig) return; pkSig = sig; pickInboxLoad(); }
  /* @pickup @sync */
  window.loadPickupInbox = function () { pkSig = null; syncNow(); pickInboxLoad(); };
  /* @pickup @route @customer */
  window.acceptPickup = function (id) { pickKit(views()).acceptPickup(id); };
  /* @pickup @route */
  window.dismissPickup = function (id) { pickKit(views()).dismissPickup(id); };
  /* @rack @route @scan */
  function rackAltScan(v, cust, code) { var said = null, num = V2.altpieces.altOrderCode(code), before = findScan(v, num);
    doorKit(v, { rkFlash: function (m, ok) { said = { kind: ok ? 'ok' : 'bad', text: m }; } }).routeAltDo(num);
    var after = findScan(views(), num); if (before && after && after.order.where !== before.order.where) rackSessAdd(after.order, cust[after.order.custId], after.order.where || '🏠 Back from alterations');
    rk.msg = said; render(); syncNow(); }
  /* @rack @route @scan */
  function rackTailScan(v, code) { if (!/^\d{2,6}$/.test(code)) return null; var said = null, t = doorKit(v, { rkFlash: function (m) { said = m; } }).routeTailMatch(code, null);
    if (t && t.order) return { order: orderById(v, t.order.id), line: null };
    if (said) { rk.msg = { kind: 'bad', text: said }; render(); return false; } return null; }
  /* @route @order */
  window.routePushWeek = function (oid) { doorKit(views()).routePushWeek(oid); };
  /* @route @customer @driver */
  window.routeCustCard = function (cid, ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); var k = cfMake(); cid = String(cid || ''); if (!k.customers.some(function (c) { return c.id === cid; })) { toast('⚠ That card is not on this phone yet — tap ↻ Refresh and try again', true); return; } k.editCustomer(cid); };
  var rtLS = { getItem: function (k2) { try { return localStorage.getItem('dcpos-v2-' + k2); } catch (e) { return null; } }, setItem: function (k2, x) { try { localStorage.setItem('dcpos-v2-' + k2, x); } catch (e) {} }, removeItem: function (k2) { try { localStorage.removeItem('dcpos-v2-' + k2); } catch (e) {} } };
  var RT_SCREENS = { route: 1, routehome: 1, routeList: 1, driver: 1, routeStop: 1, routeConfirm: 1 };
  /* @route @nav */
  function routeGo(scr, p) { p = p || {};
    if (p.route) rt.route = p.route; if (p.day) rt.day = p.day;
    if (scr === 'routeConfirm') rt.door = p.cid || rt.door; else if (scr === 'routeStop') { rt.door = null; rt.cid = p.cid || rt.cid; } else { rt.door = null; rt.cid = null; rt.screen = scr === 'driver' ? 'driver' : 'home'; }
    if (tab !== 'route') { openTab('route'); return; }
    render(); window.scrollTo(0, 0); }
  /* @route @nav */
  (function () { var go0 = window.go; window.go = function (scr, p) { if (RT_SCREENS[scr]) { routeGo(scr, p); return; } return go0.apply(this, arguments); }; })();
  /* @route @nav — the route's back */
  window.rtGoBack = function () { if (rt.door && rt.cid) routeGo('routeStop', { cid: rt.cid }); else routeGo(rt.door ? 'driver' : 'route'); };
  /* @route @render */
  function rtBackBar(title) { return '<div class="row between"><button class="back" onclick="rtGoBack()">← ' + (rt.door ? (rt.cid ? 'Route stop' : 'Driver route') : 'Route home') + '</button><h2 style="margin:0">' + title + '</h2><span style="width:80px"></span></div>'; }
  ['wizStart', 'wizBump', 'wizConfirmed', 'wizDeferNextWeek', 'wizBack', 'wizAbandon', 'wizBag', 'wizFinish', 'wizStepTo', 'routeToggleStop', 'routeSplitOff', 'routeSplitOn', 'stopNoteAsk', 'rhFilter', 'addStopDay', 'routeTenderAsk', 'wizDeclineLink', 'wizDeclinePnp', 'routeUndoDefer', 'wizUndoDefer', 'wizPhaseNext'].forEach(function (fn) { window[fn] = function () { var k2 = doorKit(views()); return k2[fn].apply(null, arguments); }; });
  /* @route @press */
  window.routeSplitOn = function (oid) { var o = orderById(views(), oid); if (o && o.status !== 'ready' && spotGate(oid)) return; return doorKit(views()).routeSplitOn(oid); };
  /* @route @wizard */
  window.wizDeferNextWeek = function (cid) { var t = Date.now(); if (t - (window.__wizDeferAt || 0) < 1500) return; window.__wizDeferAt = t; return doorKit(views()).wizDeferNextWeek(cid); };
  /* @route @money @credit */
  ['routeTenderCalc', 'routeTenderDo'].forEach(function (fn) { window[fn] = function () { rtW.__rtKeep = !!window.__rtKeep; var r = doorKit(views())[fn].apply(null, arguments); window.__rtKeep = !!rtW.__rtKeep; return r; }; });
  /* @route @rack */
  window.routeRack = function () { leaveTab('rack'); if (op && op.tab === tab) op.tab = 'rack'; tab = 'rack'; ls('dcpos-v2-ontruck', '1'); ls('dcpos-v2-ontruck-off', null); toast('🚚 ON-TRUCK mode — scans load onto ' + truckVan()); render(); };
  /* @scan @route — a touch device with a camera the browser may use */
  function vsCamera() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && ((navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window); }
  /* @scan @rack @route — the scanner on this tablet */
  function vsKit(v, fresh) { var me = op ? V2.employees.emp(v.staff, op.empId) : null;
    return V2.vanscan.kitFor(v.pricebook, v.orders, v.customers, v.money, { window: window, document: document, navigator: navigator, localStorage: rtLS,
      setTimeout: function (fn, ms) { return setTimeout(fn, ms); }, clearTimeout: function (x) { clearTimeout(x); }, setInterval: function (fn, ms) { return setInterval(fn, ms); }, clearInterval: function (x) { clearInterval(x); },
      modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m, /^[⚠⛔]|not found|won’t/.test(m)); }, truckVan: function () { return truckVan(); },
      onSave: saveAs(function () { return me ? me.id : null; }),
      routeAltDo: function (code) { var v2 = views(); doorKit(v2, { window: window, rkFlash: function (m, ok) { vsKit(v2, true).rkFlash(m, ok); } }).routeAltDo(code); var k2 = vsKit(views(), true); k2.rkSaveState(); k2.rkRefreshList(); },
      routeAltStopDo: function (code) { vsAltStopDo(code); }, altStopDone: function (alt, sess) { vsAltStopDone(alt, sess); },
      hold: function (o) { return o.status === 'ready' ? '' : spotHoldWhy(o); },
      routeRackDo: fresh ? undefined : function (x, kg) { return vsKit(views(), true).routeRackDo(x, kg); } }); }
  /* @route @scan */
  (function () { var typed = window.routeRack; window.routeRack = function () { window.__rkAlt = null; if (!vsCamera()) return typed.apply(this, arguments); vsKit(views()).routeRack(); }; })();
  ['rkRefocus', 'rkToggleTorch', 'rkZoom', 'rkSnapInPage', 'rkSnapDecode', 'routeRackStop', 'rkAltPhase'].forEach(function (fn) { window[fn] = function () { var k2 = vsKit(views()); return k2[fn].apply(null, arguments); }; });
  /* @route @scan */
  window.routeAltChoice = function (code, choice) { var v2 = views(), said = null;
    doorKit(v2, { window: window, rkFlash: function (m, ok) { said = { kind: ok ? 'ok' : 'bad', text: m }; try { vsKit(v2, true).rkFlash(m, ok); } catch (e) {} } }).routeAltDecide(String(code || ''), choice === 'back' ? 'back' : 'out');
    try { var k2 = vsKit(views(), true); k2.rkSaveState(); k2.rkRefreshList(); } catch (e) {}
    if (said) { rk.msg = said; toast(said.text, said.kind !== 'ok'); } render(); syncNow(); };
  /* @route @rack @scan — the scanner's typed box */
  window.routeRackDo = function (x, kg) { return vsKit(views(), true).routeRackDo(x, kg); };
  /* @route @scan */
  window.routeAltStop = function (cid) { var v = views(), dk = doorKit(v), c = dk.custById[cid]; if (!c) return; var n = dk.altStopLists();
    window.__rkAlt = { cid: c.id, name: dk.custName(c), going: n.going.length, at: n.at.length, typed: !vsCamera(), phase: 'out' }; vsKit(v).routeRack(); };
  /* @route @scan — one read at the alterations stop */
  function vsAltStopDo(code) { var v2 = views(), s0 = (window.__rkSession || []).length;
    var dk = doorKit(v2, { window: window, rkFlash: function (m, ok, quiet) { var k1 = vsKit(v2, true); k1.rkFlash(m, ok); if (!quiet) k1.rkBeep(!!ok); } });
    if (code && code.answer) dk.routeAltStopAnswer(String(code.id || ''), String(code.answer)); else if (code && code.typed != null) dk.routeAltStopDo(String(code.typed), { typed: true }); else dk.routeAltStopDo(String(code || ''));
    var k2 = vsKit(views(), true), s = window.__rkSession || []; k2.rkSaveState(); k2.rkRefreshList();
    if (s.length > s0) { k2.rkBigOK(s[s.length - 1].number, s[s.length - 1].rack); try { if (navigator.vibrate) navigator.vibrate([60, 40, 60]); } catch (e) {} } }
  /* @route @scan — the alterations stop's typed box */
  window.routeAltStopDo = function (code) { vsAltStopDo({ typed: String(code == null ? '' : code) }); };
  /* @route @scan */
  window.rkAltAnswer = function (id, choice) { var t = Date.now(); if (t - (window.__rkAltAnsAt || 0) < 1500) return; window.__rkAltAnsAt = t; vsAltStopDo({ id: String(id || ''), answer: String(choice || '') }); };     window.rkAltDone = function () { return vsKit(views()).rkAltDone(); };
  /* @route @stop @log — Done at the alterations stop */
  function vsAltStopDone(alt, sess) { var said = doorKit(views()).routeAltStopClose(alt && alt.cid, sess || []); if (said) toast(said); syncNow(); render(); }
  /* @route @driver @screen */
  function renderRouteDriver(v, weds) {
    main('<div id="rtTexts">' + rtTextBox(v) + '</div>' + '<div class="card"><div class="chips">' + weds.map(function (d) { return '<button class="chip' + (d === rt.day ? ' on' : '') + '" data-act="rt-day" data-v="' + esc(d) + '">' + esc((d === weds[0] ? 'This run · ' : '') + V2.usdates.usDay(d)) + '</button>'; }).join('') + '</div></div>' + rdCardHtml(v) + '<div class="v1rep">' + doorKit(v).renderDriver() + '</div>'); }
  var rtBuzzed = null;
  /* @route @sms @driver — the texts this phone has marked ✓ Got it */
  function rtTextSeen() { var m = {}; try { m = JSON.parse(rtLS.getItem('rtTextSeen') || '{}') || {}; } catch (e) { m = {}; } var cut = Date.now() - 3 * 86400000; Object.keys(m).forEach(function (k) { if (!(m[k] > cut)) delete m[k]; }); return m; }
  /* @route @sms @driver — mark one text seen on this phone */
  function rtTextSee(id) { var m = rtTextSeen(); m[id] = Date.now(); rtLS.setItem('rtTextSeen', JSON.stringify(m)); }
  /* @route @sms @driver — the texts the driver should see now, on the route being looked at */
  function rtTextAlertsNow(v) { if (!rt.route) return []; try { return V2.messagesKit.routeTextAlerts(logFold('inbox').messages, v.customers, rt.route, Date.now(), rtTextSeen()); } catch (e) { try { errK().errNote('error', 'The route texts on the driver screen could not be read: ' + String((e && e.message) || e).slice(0, 200), 'rtTextAlertsNow', null); } catch (e2) {} return []; } }
  /* @route @sms @driver @render — the box atop the driver's manifest */
  function rtTextBox(v) { var a = rtTextAlertsNow(v); rtTextBuzz(a); return V2.messagesKit.routeTextsHtml(a, Date.now()); }
  /* @route @sms @driver — a text this phone has not buzzed for yet */
  function rtTextBuzz(a) { if (!rtBuzzed) { rtBuzzed = {}; try { rtBuzzed = JSON.parse(rtLS.getItem('rtTextBuzzed') || '{}') || {}; } catch (e) { rtBuzzed = {}; } }
    var fresh = a.filter(function (x) { return !rtBuzzed[x.id]; }); if (!fresh.length) return;
    fresh.forEach(function (x) { rtBuzzed[x.id] = Date.now(); }); var cut = Date.now() - 3 * 86400000; Object.keys(rtBuzzed).forEach(function (k) { if (!(rtBuzzed[k] > cut)) delete rtBuzzed[k]; }); rtLS.setItem('rtTextBuzzed', JSON.stringify(rtBuzzed));
    try { if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 400]); } catch (e) {}
    var x = fresh[0], who = x.people.map(function (p) { return (p.stop ? 'stop ' + p.stop + ' ' : '') + p.name; }).join(' / ');
    toast((x.cancel ? '🚫 ' : '💬 ') + 'Text from ' + who + ': “' + x.body.slice(0, 80) + '”' + (fresh.length > 1 ? ' (+' + (fresh.length - 1) + ' more)' : ''), x.cancel); }
  /* @route @sms @driver @sync — after every sync */
  function rtTextTick() { if (!S || tab !== 'route' || !(rt.screen === 'driver' || rt.door || rt.cid)) return; var v = views(), a = rtTextAlertsNow(v); rtTextBuzz(a);
    var box = document.getElementById('rtTexts'); if (box) { var h = V2.messagesKit.routeTextsHtml(a, Date.now()); if (box.innerHTML !== h) box.innerHTML = h; } }
  var rdT = null;
  /* @route @pickup @render — the ＋ Add a stop card */
  function rdCardHtml(v) {
    return '<div class="card"><div class="row between" style="align-items:center;flex-wrap:wrap;gap:6px"><b>＋ Add a stop · ' + esc(rt.route) + ' · ' + esc(V2.usdates.usDay(rt.day)) + '</b><button class="plain" data-act="rt-newcust">＋ New customer</button></div>' +
      '<input id="rd-q" placeholder="🔎 Did not text in? Name or phone…" autocomplete="off" value="' + esc(rd.q) + '" style="margin-top:6px">' +
      '<div id="rd-res">' + rdResults(v) + '</div>' + (rd.form ? rdFormHtml() : '') + '</div>';
  }
  /* @route @customer @render — up to 8 customers matching what is typed */
  function rdResults(v) {
    var q = String(rd.q || '').trim(); if (q.length < 2) return '';
    var sk = searchKit(), k = routeKit(v), cur = rt.day === k.routeWeds(5)[0], rows = [];
    v.customers.forEach(function (c) { if (!c || c.retired || c.mergedInto) return; var sc = sk.cust(c.id), s = sc ? sk.custScore(sc, q) : -1; if (s >= 0) rows.push({ c: c, s: s }); });
    rows.sort(function (a, b) { return b.s - a.s; });
    if (!rows.length) return '<p class="muted" style="margin:6px 0">Nobody matches — ＋ New customer makes their card.</p>';
    return rows.slice(0, 8).map(function (r) {
      var c = r.c, c1 = k.custById[c.id], on = !!(c1 && c.route === rt.route && k.stopOnRun(c1, rt.day, cur)), other = !!(c.route && c.route !== rt.route);
      var ph = ((c.phones || []).filter(function (p) { return p && p.primary; })[0] || (c.phones || [])[0] || {}).number || '';
      return '<div class="list-item" style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><div><b>' + esc(custName(c)) + '</b> <span class="muted">' + esc(sk.fmtPhone(ph)) + '</span>' +
        (c.address ? '<br><span class="muted">📍 ' + esc(c.address) + '</span>' : '') + (other ? '<br><span class="muted">On ' + esc(c.route) + ' — add them on that route</span>' : '') + '</div><div class="row" style="gap:6px">' +
        (on ? '<span class="pill">✓ on this run</span><button class="back" data-act="rt-open" data-id="' + esc(c.id) + '">Open</button>' : other ? '' :
          '<button class="go" data-act="rt-addrun" data-id="' + esc(c.id) + '">' + (c.route ? '＋ Add' : '＋ Put on route') + '</button><button class="go" data-act="rt-addbag" data-id="' + esc(c.id) + '">🛍 Bag picked up</button>') + '</div></div>';
    }).join('');
  }
  /* @route @customer @render — the new customer's form */
  function rdFormHtml() {
    var f = rd.form || {}, inp = function (id, lab, val, extra) { return '<label>' + lab + '<input id="rd-f-' + id + '" value="' + esc(val || '') + '" autocomplete="off"' + (extra || '') + '></label>'; };
    return '<div class="card note" style="margin-top:8px"><b>＋ New customer on ' + esc(rt.route) + '</b><div class="row" style="flex-wrap:wrap;gap:6px;margin-top:6px">' +
      inp('first', 'First name', f.first) + inp('last', 'Last name', f.last) + inp('phone', 'Cell phone', f.phone, ' inputmode="tel" maxlength="14"') + '</div>' +
      inp('address', 'Address (for the route)', f.address, ' style="width:100%"') + inp('note', 'Note for the driver (optional)', f.note, ' style="width:100%"') +
      '<div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><button class="go" data-act="rt-newsave">✓ Save &amp; add to this run</button><button class="go" data-act="rt-newbag">🛍 Save &amp; bag picked up</button><button class="plain" data-act="rt-newcancel">Cancel</button></div></div>';
  }
  /* @route @stop — the stop number of anyone on this route at the same address */
  function rdSameStop(v, addr, selfId) {
    var norm = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }, a = norm(addr); if (!a) return 0;
    var hit = v.customers.filter(function (x) { return x && !x.retired && !x.mergedInto && x.id !== selfId && x.route === rt.route && x.stop > 0 && norm(x.address) === a; })[0];
    return hit ? hit.stop : 0;
  }
  /* @route @pickup — a yes/no asked of the driver */
  function rdAsk(m) { try { return !!window.confirm(m); } catch (e) { return false; } }
  /* @route @pickup @fact — onto this run */
  function rdAdd(v, c, bag, ex) {
    ex = ex || {};
    if (c.route && c.route !== rt.route) { toast(custName(c) + ' is on ' + c.route + ' — add them on that route', true); return false; }
    var addr = c.address || String(ex.address || '').trim();
    if (!c.route && !addr) { var p0 = ((c.phones || []).filter(function (p) { return p && p.primary; })[0] || (c.phones || [])[0] || {}).number || ''; rd.form = { forId: c.id, first: c.first || '', last: c.last || '', phone: p0, address: '', note: '' }; toast('Type the address for ' + custName(c) + ' — the route needs it', true); render(); return false; }
    if (!c.route && !rdAsk('Put ' + custName(c) + ' on ' + rt.route + '? Their orders will go out on the van, and they are texted on delivery.')) return false;
    var set = { needsPickup: true, pickupDate: rt.day };
    if (!c.address && addr) set.address = addr.slice(0, 200);
    if (ex.note) set.routeNotes = ((c.routeNotes ? c.routeNotes + ' · ' : '') + String(ex.note)).slice(0, 500);
    if (!c.route) { set.route = rt.route; var ss = c.stop ? 0 : rdSameStop(v, addr, c.id); if (ss) set.stop = ss; }
    if (!c.store) { var sid = routeStoreId(v); if (sid) set.store = String(sid); }
    if (!rec('customer.edited', c.id, { custId: c.id, set: set })) { toast('Not saved — try again', true); return false; }
    rd.q = ''; rd.form = null; toast('＋ ' + custName(c) + (ex.known ? ' (already a customer)' : '') + ' is on the ' + V2.usdates.usDay(rt.day) + ' run' + (set.stop ? ' · stop ' + set.stop + ' (same address)' : ''));
    if (bag) doorKit(views()).routeBag(c.id, { ensure: true });
    render(); syncNow(); return true;
  }
  /* @route @customer @fact — the new customer */
  function rdNew(v, bag) {
    var f = rd.form || {}, first = String(f.first || '').trim(), last = String(f.last || '').trim(), ph = String(f.phone || '').replace(/[^0-9]/g, ''), addr = String(f.address || '').trim(), note = String(f.note || '').trim();
    if (ph.length === 11 && ph.charAt(0) === '1') ph = ph.slice(1);
    if (!first) { toast('Type their first name', true); return false; }
    if (ph.length !== 10) { toast('Type their 10-digit cell phone — it is how they get the pickup text', true); return false; }
    if (!addr) { toast('Type their address — the route needs it', true); return false; }
    var known = f.forId ? v.customers.filter(function (x) { return x.id === f.forId && !x.retired && !x.mergedInto; }) : V2.customers.twinsOf(v.customers, { first: first, last: last, phones: [{ number: ph }] }, null);
    if (known.length > 1) { toast('⚠ ' + known.length + ' cards already carry this name and phone — find the right one in the search above', true); return false; }
    if (known.length === 1) return rdAdd(v, known[0], bag, { address: addr, note: note, known: true });
    var sid = routeStoreId(v); if (!sid) { toast('No route store in the price book (a store named Delivery or Route) — ask the owner', true); return false; }
    var cid = uid('c'), pl = { custId: cid, first: first.slice(0, 60), last: last.slice(0, 60), phones: [{ number: ph, primary: true, text: true }], store: String(sid), route: rt.route, address: addr.slice(0, 200), needsPickup: true, pickupDate: rt.day };
    var ss = rdSameStop(v, addr, null); if (ss) pl.stop = ss;
    if (note) pl.routeNotes = note.slice(0, 500);
    if (!rec('customer.created', cid, pl)) { toast('Not saved — try again', true); return false; }
    rd.form = null; rd.q = ''; toast('✓ ' + (first + ' ' + last).trim() + ' added to ' + rt.route + ' · on the ' + V2.usdates.usDay(rt.day) + ' run' + (ss ? ' · stop ' + ss + ' (same address)' : ''));
    if (bag) doorKit(views()).routeBag(cid, { ensure: true });
    render(); syncNow(); return true;
  }

