/* @print @settings @rack — tickets, tags and receipts to the printer, and the tablet's own settings (src/app/36-printing.js) */
  /* @print @switch @settings — whether this tablet sends tickets to a printer */
  function printOn() { return ls(PRINT_KEY) === 'on'; }
  var AGENT_KEY = 'dcpos-v2-useagent';
  /* @print @agent @settings */
  function useAgentHere() { return ls(AGENT_KEY) === '1'; }
  var ROUTE_PHONE_KEY = 'dcposv2_route';
  /* @print */
  function qrPngDataURL(text) { try {
    if (!window.qrcode || !text) return ''; var qr = window.qrcode(0, 'M'); qr.addData(String(text)); qr.make(); var n = qr.getModuleCount(), q = 4, sz = n + q * 2;
    var cv = document.createElement('canvas'); cv.width = sz; cv.height = sz; var ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, sz, sz); ctx.fillStyle = '#000';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) { if (qr.isDark(r, c)) ctx.fillRect(q + c, q + r, 1, 1); } return cv.toDataURL('image/png'); } catch (e) { return ''; } }
  /* @rack @print */
  function ticketRackFor(c, v) { var md = (v.pricebook && v.pricebook.rackMode) || 'last2'; return V2.assembly.rackSpot(c, md) || V2.assembly.rackSpot(c, md === 'last2' ? 'abc' : 'last2') || 'SCAN TO RACK'; }
  /* @print @receipt @rack */
  function ticketFor(o, v, quick) {
    var kit = V2.print.kitFor(v.pricebook, v.customers, null, { cards: v.cards }), c = v.customers.filter(function (x) { return x.id === o.custId; })[0], vo = V2.print.v1Order(o, v.money);    
    var text = V2.print.withPaid(kit.receiptText(vo, V2.print.v1Cust(c), null, !!quick), o, v.money);
    var rack = kit.orderIsRoute(vo) ? ((c && c.stop) ? 'STOP ' + c.stop : 'STOP —') : (o.where || ticketRackFor(c, v));
    var qd = kit.printQrPayload(text, rack), qr = qd ? qrPngDataURL(qd) : '';
    return { text: text, rack: rack, qr: qr, qrData: qd, store: kit.storeFamily(Number(o.store)), copies: (kit.PC(quick ? 'receipt' : (o.bagOf ? 'bag' : 'receipt')).copies || 1), doc: quick ? 'receipt' : (o.bagOf ? 'bag' : 'receipt') };
  }
  /* @print @receipt — an order's ticket printed, or shown when printing is off and a person pressed Print */
  function printTicket(o, v, quick, asked) { sendToPrinter(ticketFor(o, v, quick), asked); }
  /* @order @fact */
  function ovNoteEdit(o) {
    var was = String(o.note || '');
    askBox({ title: '📝 Note for ' + o.number, message: 'It prints on every ticket for this order. Leave it blank to remove it.', label: 'The note', value: was, ok: 'Save' }, function (t) {
      var note = String(t == null ? '' : t).trim().slice(0, 2000); if (note === was) return;
      if (rec('order.noted', o.id, { orderId: o.id, note: note })) { toast(note ? '📝 Note saved' : 'Note removed'); render(); syncNow(); }
    });
  }
  /* @print @scan */
  function printAltTags(o, v) { intakePrintMany([{ text: ticketFor(o, v, true).text, store: o.store, copies: 1 }]); }
  /* @print @switch @agent — the one door to paper */
  function sendToPrinter(t, asked) {
    if (!printOn()) { if (asked) showTicket(t, 'Printing is OFF on this tablet — turn it on in Settings. This is the ticket it would print.'); return; }
    if (!useAgentHere()) { pagePrint(t); return; }
    paKit().printViaAgent(t.store, t.text, t.rack, t.copies, function () { pagePrint(t); }, t.qr ? t.qr.replace('data:image/png;base64,', '') : '');
  }
  var paW = {}, paK = null;
  /* @print @switch — one agent watch per tablet */
  function paKit() { return paK || (paK = V2.printagent.kitFor({ window: paW, document: document, fetch: function (u, o) { return window.fetch(u, o); }, setTimeout: function (fn, ms) { return setTimeout(fn, ms); }, clearTimeout: function (x) { clearTimeout(x); },
    toast: function (m) { toast(m, /^[⚠⚪]|off on this tablet/.test(m)); }, printOn: printOn, useAgent: useAgentHere,   wsName: function () { return S ? S.id : ''; }, homeStore: function () { return Number(store()) || V2.stores.routeCounter; },
    logEvent: function (type, detail) { if (S) rec('audit.logged', 'station', { job: 'station', type: String(type).slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }); },
    storeFamily: function (s) { return Number(s); }, storePrintTag: function (s) { return String(storeName(String(s))).toUpperCase() + ' printer'; }, state: { get screen() { return tab === 'assemble' ? 'assemble' : tab; } } })); }
  /* @print @screen */
  function paBanner() { try { return paKit().agentDownBanner(); } catch (e) { return ''; } }
  /* @print @switch */
  window.agentTestPrint = function () { paKit().agentTestPrint(); };
  setTimeout(function () { paKit().agentPing(); }, 25000); setInterval(function () { paKit().agentPing(); }, 120000);
  /* @print */
  function pagePrint(t) { try { V2.printpage.printTicket(views().pricebook, t, { document: document, toast: function (m) { toast(m, true); }, qrPngDataURL: qrPngDataURL }); } catch (e) { toast('The print box did not open: ' + e.message, true); showTicket(t, 'Not printed.'); } }
  /* @print @render — the ticket shown on screen with why it was not printed */
  function showTicket(t, why) {
    var box = document.getElementById('ticketbox'); if (!box) { box = document.createElement('div'); box.id = 'ticketbox'; document.body.appendChild(box); }
    var body = esc(t.text).split('\n').map(function (l) { return l.indexOf('*BIG*') === 0 ? '<b class="tk-big">' + l.slice(5) + '</b>' : l; }).join('\n');
    box.className = 'pin-back'; box.innerHTML = '<div class="card pin-card tk-card" role="dialog" aria-modal="true" aria-label="Ticket"><p class="muted" style="margin:0 0 8px">' + esc(why) + '</p><pre class="tk">' + body + '</pre>' +
      (t.qr ? '<div style="text-align:center"><img src="' + t.qr + '" alt="QR ' + esc(t.qrData) + '" width="150" height="150" style="image-rendering:pixelated"><div class="muted" style="font-size:12px">' + (/^ALT-/.test(t.qrData) ? 'route: scan = out to alterations' : 'scan to rack') + '</div></div>' : '') +
      (t.rack ? '<p style="text-align:center;font-weight:800;font-size:22px;margin:6px 0">' + esc(t.rack) + '</p>' : '') + '<div class="row" style="margin-top:10px"><button class="go" data-act="tk-close">Close</button></div></div>';
  }
  /* @settings @store — the Settings store picker's choices */
  function setStoreOpts(v) { var sts = v.pricebook.stores || {}, ids = Object.keys(sts).sort(function (a, b) { return Number(a) - Number(b); }); if (!ids.length) ids = V2.stores.counterIds.map(String); ids = ids.filter(function (k) { return k === store() || !storeShut(k); }); if (ids.indexOf(store()) < 0) ids.push(store());
    return ids.map(function (k) { return opt(k, sts[k] ? sts[k].name : storeName(k), allStores() ? '' : store()); }).join(''); }
  /* @screen @settings @print @agent — this tablet's store, its printing switch */
  function renderSettings() {
    var v = views();
    main('<div class="card"><h2>Settings</h2><form data-form="settings" class="row"><label>Store<select name="store"><option value="all"' + (allStores() ? ' selected' : '') + '>🏢 All stores</option>' + setStoreOpts(v) + '</select></label>' +
      '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="print"' + (printOn() ? ' checked' : '') + '> Send tickets to the printer on this PC</label>' +
      '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="useAgent"' + (useAgentHere() ? ' checked' : '') + '> 🖨 Local Print Agent on this PC — auto-print to the store\'s printer (unticked: the browser\'s print box)</label>' +
      '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="routePhone"' + (ls(ROUTE_PHONE_KEY) === '1' ? ' checked' : '') + '> 📌 This is the driver\'s phone — open straight to the route</label>' +
      '<button class="go">Save</button></form>' +
      '<p class="' + (printOn() ? 'warn' : 'muted') + '" style="margin-top:12px">' + (printOn() ? 'Printing is ON: this tablet prints tickets through ' + (useAgentHere() ? 'its print agent' : 'the browser\'s print box') + '.' : 'Printing is off on this tablet: tickets are shown on screen, never sent to a printer. Tick the box above to turn it on.') + '</p>' +
      '<p id="agStatus" style="margin:2px 0 2px 22px"><span class="muted">checking this PC\'s print agent…</span></p>' +
      '<p style="margin:0 0 6px 22px"><button class="back" type="button" onclick="agentTestPrint()">🖨 Print a test ticket (real barcode)</button> <span class="help">Prints a self-test with a scannable barcode via this PC\'s agent. If it errors or the barcode looks blocky: ' + esc(V2.printagent.GUIDE) + '.</span></p>' +
      '<p class="muted" style="margin-top:12px">Sales tax here: <b>' + pct(taxRate(v)) + '</b>, from the price book (the shop\'s own rate, set per store in Admin; it is not a tablet setting).</p>' +
      '<p class="muted">Tablet <b>' + esc(S.id) + '</b>' + (ls('dcpos-v2-sc-wsname') ? ' · ' + esc(ls('dcpos-v2-sc-wsname')) : '') + '. Its log lives in this browser and on the hub; nothing here deletes it.</p></div>');
    setTimeout(function () { paKit().agentStatusCheck(); }, 120);
  }

  var scW = {}; try { Object.defineProperty(scW, '__errs', { get: function () { return window.__errs; } }); } catch (e) {}
  /* @station @settings @sync — the kit on this tablet, cheap each tick */
  function scKit() {
    return V2.stationcfg.kitFor({ id: S.id, apiBase: location.origin, window: scW,
      post: S.accessToken ? function (body) { return fetch('/v2/station-config', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken }, body)) }); } : null,
      agentFetch: function (u2, o2) { return window.fetch(u2, o2); },
      agentPoke: function () { return paKit().agentPoke(); },
      ls: function (k2, x) { return x === undefined ? ls('dcpos-v2-sc-' + k2) : ls('dcpos-v2-sc-' + k2, x); },
      keyNames: function () { var out = []; try { for (var i = 0; i < localStorage.length; i++) out.push(localStorage.key(i)); } catch (e) {} return out; },
      store: store, allStores: allStores,
      setStore: function (x) { V2.asmextras.kitFor([], [], {}).setScope(String(x), store(), function (k2, val) { if (k2 === 'dcpos_store') ls(KEY.store, val); if (k2 === 'dcpos_allstores') ls('dcpos-v2-allstores', val === '1' ? '1' : null); }); if (!typing()) render(); },
      printOn: useAgentHere, setPrint: function (on) { ls(AGENT_KEY, on ? '1' : null); if (tab === 'settings' && !typing()) render(); },
      sync: function () { var sc = {}; try { sc = S.selfCheck(); } catch (e) {} return { cursor: sc.cursor, events: sc.events, ok: sc.ok !== false && !syncErr, lastOk: lastSync, lastErr: syncErr, pending: sc.pending, pushing: syncing }; },
      build: (window.V2 && V2.build) || '', navigator: navigator, screen: tab || '',
      empName: function () { var v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null; return (me && me.name) || ''; },
      counts: function () { var v = views(); return { orders: v.orders.length, customers: v.customers.length, activity: S.log.size() }; }, readOnly: function () { return !!S.readOnly; },
      logEvent: function (type, detail) { rec('audit.logged', 'station', { job: 'station', type: String(type).slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }); },
      setTimeout: function (fn, ms) { return setTimeout(fn, ms); }, clearTimeout: function (x) { clearTimeout(x); } }); }

  var adm = { emp: null, sub: 'dash', edit: null, arm: null, range: null };
  var ADM_SUBS = [['dash', 'Dashboard', 'admin'], ['graphs', 'Graphs', 'reports'], ['loose', 'Loose ends', 'admin'], ['custs', 'Customers', 'customers'], ['production', 'Production', 'admin'],['supplies', 'Supplies', 'reports'], ['inventory', 'Inventory', 'reports'], ['checklist', 'Checklists', 'admin'], ['activity', 'Activity', 'reports'], ['devices', 'Devices', 'reports'], ['integ', 'Integrations', 'settings'], ['printing', 'Printing', 'settings'], ['theft', 'Theft Watch', 'reports'], ['refunds', '↩ Refunds', 'reset'], ['hsl', 'HSL Manager', 'reports'], ['reports', 'Reports', 'reports'], ['payroll', 'Payroll & Staff', 'reports', 'employees'], ['prices', 'Prices', 'prices'], ['upcharges', 'Upcharges', 'prices'], ['stores', 'Stores & rules', 'settings']];
  /* @admin @permission */
  function admSubOk(v, s) { return s.slice(2).some(function (a) { return admCan(v, a); }); }
  var ADM_STATIONS = [['', 'Auto'], ['DT', 'Dry Press Tops'], ['DP', 'Dry Press Pants'], ['WT', 'Wet Press Tops'], ['WP', 'Wet Press Pants'], ['none', 'Not a pressed item']];
