/* @screen @permission @hub — connecting a tablet to the hub, choosing its store, and the Home screen (src/app/04-connect-and-home.js) */
  /* @store @station */
  function setupStoreOptions() { return '<option value="">Work it out from the name</option>' + V2.stores.counterIds.filter(function (id) { return !storeShut(id); }).map(function (id) { return '<option value="' + id + '">' + esc(V2.stores.name(id)) + '</option>'; }).join('') + '<option value="all">🏢 All stores</option>'; }
  /* @store */
  function storeShut(id) { try { var x = views().pricebook.stores[String(id)]; return !!(x && x.retired); } catch (e) { return false; } }
  /* @store @station */
  function storePick(sp) { V2.asmextras.kitFor([], [], {}).setScope(sp, store(), function (k2, val) { if (k2 === 'dcpos_store') ls(KEY.store, val); if (k2 === 'dcpos_allstores') ls('dcpos-v2-allstores', val === '1' ? '1' : null); }); ls(STORE_HOW, 'picked'); }
  /* @store @station */
  function storePicked() { if (ls(STORE_HOW) === 'adopted') return null; var s = ls(KEY.store), a = ls('dcpos-v2-allstores') === '1'; return (s || a) ? { store: s ? Number(s) : null, all: a } : null; }
  /* @store @sync */
  function scopeInfo() { var p = storePicked(); return p ? (p.all ? 'all' : (p.store || undefined)) : undefined; }
  /* @store @station */
  function storeAdopt(rec) {
    if (!S) return; var bk = views().pricebook.stores || {}, stores = Object.keys(bk).map(function (id) { return { id: Number(id), name: bk[id].name || '' }; });
    var r = V2.asmextras.adoptScope({ picked: storePicked(), record: rec, name: S.id, stores: stores }); if (!r.said) return;
    var was = (ls('dcpos-v2-allstores') === '1' ? 'all' : ls(KEY.store)) + '|' + ls(STORE_HOW), now = (r.allStores ? 'all' : String(r.store)) + '|adopted';
    ls(STORE_HOW, 'adopted'); if (r.allStores) ls('dcpos-v2-allstores', '1'); else { ls(KEY.store, String(r.store)); ls('dcpos-v2-allstores', null); }
    if (was !== now) setTimeout(function () { toast('🏪 This station was not set up — using ' + r.said + '. Change it any time from the store picker.'); }, 900);
  }
  /* @store @sync */
  function storeHeard(j) { if (!j || !S || (j.scope !== 'all' && !Number.isInteger(j.scope)) || storePicked()) return; storeAdopt({ scope: j.scope }); }
  /* @store @admin */
  function devScope(x) { return x.scope === 'all' ? '<br><span class="muted" style="font-weight:400">🏢 All stores</span>' : x.scope ? '<br><span class="muted" style="font-weight:400">' + esc(storeName(x.scope)) + '</span>' : ''; }
  /* @station @identity @screen — the connect-to-hub screen for a tablet not enrolled yet */
  function renderEnroll() {
    renderTabs(); renderSync();
    main('<div class="card"><h2>Connect this tablet to the hub</h2><p>This tablet (<b>' + esc(S.id) + '</b>) is not enrolled yet. An operator enrolls it and gives you a one-time code to paste here.</p>' +
      setupCodeDoor() +
      '<form data-form="token" class="row"><label>Code from the operator<input name="token" autocomplete="off" required></label><button class="go">Connect</button></form>' +
      '<p class="muted" style="margin-top:14px">On a local test hub only: <button class="plain" data-act="dev-enroll">Enroll on this test hub</button></p></div>');
    try { setupKit().setupFromHash(); } catch (e) {}
  }
  var SETUPK = null, setupWho = null;
  /* @hub @sync @identity */
  function setupKit() {
    return SETUPK || (SETUPK = V2.setupcode.kitFor({ token: function () { return (S && S.accessToken) || ''; }, stationId: S ? S.id : '',
      post: function (p, body) { var go = function (g) { return fetch(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(g ? Object.assign({}, body, { grant: g }) : body) }).then(function (r) { return r.json(); }); };
        var said = function (j) { if (p === '/v2/setup-code' && j && j.ok) rec('audit.logged', 'station', { job: 'station', type: 'Setup code made', detail: String('a code to connect a new device').slice(0, 600) }, setupWho ? setupWho.id : (op ? op.empId : null)); return j; };
        return (p === '/v2/setup-code' && setupWho ? grantNow(setupWho.id).then(go) : go(null)).then(said); },
      setAccess: function (t) { return !!(S && S.setAccess(t)); }, connected: function () { window.closeModal(); if (S && S.accessToken) { toast('Connected'); startSync(); render(); } else renderEnroll(); },
      modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); },
      empName: function () { if (setupWho) return setupWho.name || ''; var v = views(), e = op ? V2.employees.emp(v.staff, op.empId) : null; return e ? e.name : ''; },
      document: document, location: location, history: history, setTimeout: function (f, ms) { return setTimeout(f, ms); }, navigator: navigator,
      deviceType: function () { return /Mobi|Android|iPhone/i.test(navigator.userAgent || '') ? 'phone' : 'computer'; }, qr: qrPngDataURL }));
  }
  /* @hub @admin @permission */
  window.setupMakeCode = function () { pinAsk({ title: '📱 Set up a phone', sub: 'A manager\'s PIN makes a one-time code that connects a new phone or tablet to the shop.', ok: 'Make a code', need: 'admin', gate: 'set up a device', go: function (emp) { setupWho = emp; setupKit().setupMakeCode(); } }); };
  /* @hub */
  window.setupClaimAsk = function (pre) { setupKit().setupClaimAsk(pre); };
  /* @hub */
  window.setupClaimDo = function () { setupKit().setupClaimDo(); };
  /* @hub @identity */
  function setupCodeDoor() {
    return '<div class="row" style="gap:8px;flex-wrap:wrap;margin:6px 0 12px"><button class="go" onclick="setupClaimAsk()">📱 Set up this device</button><span class="muted">with the 6-character code from a connected tablet (Admin → Devices → 📱 Set up a phone)</span></div>' +
      '<p class="muted" style="font-size:13px">Wrong name? <button class="plain" data-act="setup-rename">Start over under another name</button></p>';
  }

  /* @scan @nav @permission — a garment tag or order / bag ticket scanned on Home */
  function homeScan(q) { if (!q) return; if (hbHomeScan(q)) return; var fo = V2.search.kitFor(views(), { store: store(), window: window }).findByScan(q);
    if (!fo || !fo.order) { toast('“' + q + '” not found — scan a garment tag or an order/bag ticket', true); return; }
    var cid = fo.order.customerId, oid = fo.order.id;
    pinAsk({ title: 'Scanned ' + fo.order.number + ' — your PIN', sub: 'What you do here is written down under your name.', ok: 'Open', gate: 'home scan',
      go: function scanGo(emp) { if (tileGate('customers', emp, function () { scanGo(emp); })) return; leaveTab('customers'); op = { empId: emp.id, tab: 'customers' }; tab = 'customers'; pick.cust = cid; pick.q = ''; pick.order = null; render(); ovGo(oid); bumpMaybe(cid); } }); }
  var homeDrawn = null, HOME_AUDIT = 1000;
  /* @render @station — Home redraws on a sync tick only when something it shows changed */
  function homeDue() { return !homeDrawn || !S || homeDrawn.log !== S.log || homeDrawn.n !== S.log.size() || homeDrawn.st !== homeState() || homeDrawn.day !== isoDate(new Date()) || Date.now() - homeDrawn.at >= 60000; }
  /* @station — what Home's "This tablet" card says about the tablet itself, as one string */
  function homeState() { return [S.halted, S.readOnly, S.log.dirty, S.log.pending ? S.log.pending() : 0, !!S.accessToken, S.accessRefused, S.epoch, S.cursor, S.effectsFailed.length, S.effectsUnknown].join('|'); }
  /* @render @station @audit — Home's health line */
  function homeHealth() { homeDrawn = { log: S.log, n: S.log.size(), st: homeState(), day: isoDate(new Date()), at: Date.now() }; return S.selfCheck({ rehash: HOME_AUDIT }); }
  /* @station @audit — the whole audit when someone asks */
  function homeAudit() { if (!S) return; var t0 = Date.now(), c = S.selfCheck(); toast(c.ok ? '✅ Every fact on this tablet matches its hash (' + c.events + ' facts, ' + Math.round((Date.now() - t0) / 100) / 10 + ' s)' : '⚠ ' + c.problems.join(' · '), !c.ok); }
  /* @render @screen @money @print — Home */
  function renderHome() {
    if (newShop()) { if (!document.querySelector('#main form[data-form="newshop"]')) main(V2.firstday.pageHtml()); return; }
    var v = views(), t0 = today(), sc = homeHealth();
    var lgH = S.log, nH = lgH.size(), oc = renderHome.own; if (!oc || oc.log !== lgH || oc.id !== S.id || oc.n > nH) oc = renderHome.own = { log: lgH, id: S.id, n: 0, c: 0 };
    if (oc.n < nH) { (lgH.since ? lgH.since(oc.n) : lgH.all().slice(oc.n)).forEach(function (e) { if (e.station === oc.id) oc.c++; }); oc.n = nH; }
    var own = oc.c;
    var recvToday = v.orders.filter(function (o) { return o.receivedAt >= t0; }).length;
    var ready = v.orders.filter(function (o) { return o.status === 'ready' && !o.voided; }).length;
    var picked = v.orders.filter(function (o) { return o.pickedAt >= t0; }).length;
    var cash = v.money.payments.filter(function (p) { return p.method === 'cash' && !p.voided && p.at >= t0 && p.store === store(); }).reduce(function (s, p) { return s + p.cents; }, 0);
    var hp = homeParts(v);
    var seen = homeMoneySeen(v);
    main(accessCard() + staleFlag() + paBanner() + clockStripHtml(v) + ownerQueue(v, { discount: seen }) + hp.flags + dropFlag() + hubAlertFlag() + supportFlag(v)   + boardFlag(v)   + creditProposalFlag(v, seen) + hp.stmt + homeTilesHtml() + '<div class="card"><form data-form="homescan" class="row" style="gap:8px;align-items:center"><span style="font-size:22px">📷</span><input name="code" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Scan a garment tag or an order / bag ticket" style="flex:1"><button class="go">Find</button></form></div>' +
      hp.kpi + '<div class="card"><h2>Today at ' + esc(storeName(store())) + '</h2><div class="row" style="gap:28px">' +
      stat('Received', recvToday) + stat('Ready to go', ready) + stat('Picked up', picked) + (seen ? stat('Cash taken', money(cash)) : '') + '</div></div>' +
      (function () { try { var pk = prodKit(v), x = pk.expectedProductionHtml(); return x ? '<div class="card v1rep">' + x + '</div>' : ''; } catch (e) { return ''; } })() +
      hp.overdue + hp.loose + hp.owed +
      '<div class="card"><h2>This tablet</h2><table><tbody>' +
      '<tr><th>Tablet</th><td>' + esc(S.id) + ' · ' + esc(storeName(store())) + ' · tax ' + pct(taxRate(v)) + '</td></tr>' +
      '<tr><th>Price book</th><td class="num">' + v.pricebook.items.filter(function (i) { return !i.retired; }).length + ' items · ' + v.pricebook.upcharges.filter(function (u) { return !u.retired; }).length + ' upcharges</td></tr>' +
      '<tr><th>Hub</th><td class="num">' + esc(S.epoch || '—') + ' · read up to ' + S.cursor + '</td></tr>' +
      '<tr><th>Build</th><td class="num">' + esc(pageBuild() || '—') + '</td></tr>' +
      '<tr><th>Facts held</th><td class="num">' + S.log.size() + ' (' + own + ' made here)</td></tr>' +
      '<tr><th>Health</th><td>' + (sc.ok ? '<span class="good">All good</span>' : '<span class="warn">' + esc(sc.problems.join(' · ')) + '</span>') + ' <button class="plain" data-act="home-audit">🔎 Check every fact</button></td></tr>' +
      '</tbody></table></div>');
  }
  /* @screen @nav */
  function homeTilesHtml() {
    var kk, tiles; try { kk = keysKit(); tiles = kk.homeTiles().filter(function (t) { return t[1] !== 'routehome' || V2.stores.routeStoreId != null; });   } catch (e) { return ''; }
    if (!tiles || !tiles.length || typeof kk.tileGo !== 'function') return '';
    var trw = function (s) { try { var k = hdrKit(); return k.ehDevLang() === 'es' ? k.tr(s) : s; } catch (e) { return s; } };
    return '<div class="home-grid">' + tiles.map(function (t) {
      var b = t[1] === 'messages' || t[1] === 'checklist' ? tabBadge(t[1]) : '';
      return '<button type="button" class="tile" data-tile="' + esc(t[1]) + '" onclick="homeTile(' + jsArg(t[1]) + ')"><span class="num">' + esc(t[0]) + '</span>' + (b ? '<span class="tile-badge">' + b + '</span>' : '') +
        '<span class="ico">' + t[2] + '</span><span class="lbl">' + esc(trw(t[3])) + '</span><span class="sub">' + esc(trw(t[4])) + '</span></button>';
    }).join('') + '</div>';
  }
  /* @timeclock @screen @employee */
  function clockStripHtml(v) {
    var trw = function (s) { try { var k = hdrKit(); return k.ehDevLang() === 'es' ? k.tr(s) : s; } catch (e) { return s; } };
    var open = {}; try { open = openShifts(v); } catch (e) { open = {}; }
    var seen = {}, names = Object.keys(open).map(function (id) { return String(empName(v, id) || '?').split(' ')[0]; })
      .filter(function (n) { return !seen[n] && (seen[n] = 1); }).sort();
    return '<div class="card clock-strip" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 16px">' +
      '<div style="font-size:15px">🕐 <b>' + esc(trw('On the clock:')) + '</b> ' + (names.length ? '<span class="good" style="font-weight:700">' + esc(names.join(', ')) + '</span>' : '<span class="muted">' + esc(trw('nobody clocked in')) + '</span>') + '</div>' +
      '<button type="button" class="go" data-tab="clock" style="background:var(--good);color:var(--good-ink)">' + esc(trw('👤 Employee Hub')) + '</button></div>';
  }
  /* @nav — a tap on a Home tile */
  window.homeTile = function (s) { try { if (!keysKit().tileGo(s)) toast('That screen is not on this tablet', true); } catch (e) { toast('That screen could not open: ' + e.message, true); } };
  var HOME_DOOR = { drawer: 'drawer', statements: 'owed', messages: 'messages' };
  /* @money @permission */
  function homeMoneySeen(v) { if (!homeWho(v)) return false; try { return !!homeKit(v).canClearCollection(); } catch (e) { return false; } }
  /* @ar @collections @nav — Home's 💰 Money owed doors */
  var owedDoor = { view: null, at: 0 };
  /* @ar @collections @nav — notes which Money owed list a Home door asked for */
  function owedDoorSet(screen) { owedDoor = { view: screen === 'pnp' || screen === 'statements' ? screen : null, at: Date.now() }; }
  /* @ar @collections @nav @permission — a tap on a Money owed door */
  window.homeOwedDoor = function (screen) { owedDoorSet(screen); openTab('owed'); };
  /* @ar @collections @nav — the view the Money owed tab opens on */
  function owedDoorTake() { var d = owedDoor; owedDoor = { view: null, at: 0 }; return d.view && Date.now() - d.at < 60000 ? d.view : null; }
  /* @screen @employee — who works Home now */
  function homeWho(v) { var e = op && op.tab === 'home' ? V2.employees.emp(v.staff, op.empId) : null; return e && e.active !== false ? e : null; }
  /* @render @ar */
  function homeKit(v) { return V2.homescreen.kitFor(v, logFold('inbox'), { texts: logFold('textLog'), store: store(), who: homeWho(v), localStorage: window.localStorage, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); },
    looseCount: function () { return V2.dash.kitFor({ orders: v.orders, money: v.money, customers: v.customers, pricebook: v.pricebook }, logFold('till'), {}).looseCount(); },
    arKit: function () { return owedKit(v); } }); }
  /* @backup @owner @screen */
  function homeBackupLine(v) { var e = homeWho(v); if (!(e && e.role === 'owner')) return ''; return backupKit(true).backupTroubleHtml(); }
  /* @screen */
  function homeParts(v) {
    var hp = { flags: '', stmt: '', kpi: '', overdue: '', loose: '', owed: '' }, k = null, wrap = function (cls, x) { return x ? '<div class="' + cls + '">' + x + '</div>' : ''; };
    try { k = homeKit(v); } catch (e) { return hp; }
    try { hp.flags = wrap('home-flags', k.homeFlagsHtml()); } catch (e) {}
    try { hp.stmt = wrap('home-flags', k.statementsFlagHtml()); } catch (e) {}
    try { hp.kpi = wrap('card v1rep', k.homeKpiHtml()); } catch (e) {}
    try { hp.overdue = wrap('card v1rep', k.homeOverdueHtml()); } catch (e) {}
    try { hp.loose = wrap('home-flags', k.homeLooseHtml(k.canClearCollection())); } catch (e) {}
    try { hp.loose += wrap('home-flags', homeBackupLine(v)); } catch (e) {}
    try { hp.owed = wrap('home-flags', k.homeOwedHtml(k.canClearCollection())); } catch (e) { hp.owed = ''; }
    return hp;
  }
  var tbMemo = { key: '', v: {} };
  /* @render @nav — the red count bubble on the Messages and Checklist tabs */
  function tabBadge(t) {
    if ((t !== 'messages' && t !== 'checklist') || !S) return '';
    var key = S.log.size() + '|' + isoDate(new Date()) + '|' + store();
    if (tbMemo.key !== key) { tbMemo.key = key; try { var k = V2.homescreen.kitFor({ customers: logFold('customers').customers }, logFold('inbox'), { texts: logFold('textLog'), store: store() });
      tbMemo.v = { messages: k.tabBubble(k.msgUnreadCount()), checklist: k.tabBubble(V2.checklistKit.kitFor(logFold('checklist'), null, null, { store: store() }).ckOpenBadge()) }; } catch (e) { tbMemo.v = {}; } }
    return tbMemo.v[t] || '';
  }
  /* @nav @permission — a Home work board asks who is looking */
  window.navBoard = function (key) { if (tab !== 'home') return; pinAsk({ title: 'Home — your PIN', sub: 'What you do here is written down under your name.', ok: 'Open', gate: 'home board ' + String(key).slice(0, 20),
    go: function (emp) { op = { empId: emp.id, tab: 'home' }; render(); homeKit(views()).homeBoard(String(key)); } }); };
  /* @nav @permission — a Home tile opens its screen */
  window.navTile = function (s) { if (HOME_DOOR[s]) openTab(HOME_DOOR[s]); };
  /* @account @print @log — ONE STATEMENT ON SCREEN */
  function stmtKit(v) { return V2.homescreen.kitFor(v, null, { store: store(), modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, printPage: stmtPagePrint, arKit: function () { return owedKit(v); }, toast: function (m) { toast(m, /^⚠/.test(String(m))); }, confirm: function (q) { return window.confirm(q); },
    onSave: saveAs(function () { return op ? op.empId : null; }) }); }
  /* @print @switch @account — a statement page printed in its own window only while this tablet's printing is on */
  function stmtPagePrint(html) { if (!printOn()) { toast('🖨 Printing is off on this tablet (Settings → printing). Not marked sent.', true); throw new Error('printing is off'); }
    var w = window.open('', '_blank'); if (!w) { toast('Allow pop-ups to print the statement', true); throw new Error('no print window'); } w.document.write(html); w.document.close(); setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 300); }
  /* @account @render — one customer's statement on screen */
  window.showStatement = function (cid, opts) { stmtKit(views()).showStatement(String(cid), opts); };
  /* @account @print — prints one customer's statement and stamps it sent */
  window.printStatementPage = function (cid, opts) { stmtHubAsk1053(function () { try { stmtKit(views()).printStatementPage(String(cid), opts); } catch (e) {} }); };    
  /* @bag @report — the production-commitment kit */
  function prodKit(v, by) { var who = op ? V2.employees.emp(v.staff, op.empId) : (by || null); return V2.production.kitFor(v, logFold('production_'), { store: Number(store()) || 1, allStores: allStores(), window: window, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); }, go: function () { window.closeModal(); render(); },
    empName: function () { return who ? who.name : ''; }, wsName: function () { return S.id; }, val: function (id) { var el = document.getElementById(id); return el ? String(el.value || '') : ''; }, localStorage: window.localStorage,
    askText: function (o, cb) { askBox(o, cb); },
    printRaw: function (text, w, fpx, copies, a, b, storeId) { var t = { text: text, rack: '', qr: '', store: Number(storeId || store()) || 1, copies: 1 }; setTimeout(function () { sendToPrinter(t, true); }, 30); },
    onSave: saveAs(function () { return op ? op.empId : (who && who.id) || null; }) }); }
  ['dailyProdAsk', 'dailyProdPrint', 'closeBagsHistory', 'reprintCommitment', 'batchRename', 'batchSetDayAsk', 'batchSetDay', 'batchMergeAsk', 'batchMergeDo'].forEach(function (fn) {
    window[fn] = function () { var k = prodKit(views()), r = k[fn].apply(null, arguments); render(); return r; }; });
  /* @bag @drawer @employee — who closed this store's drawer a moment ago */
  var drawerCloser = null;
  /* @bag @drawer @employee — the drawer's closer, for two minutes after the PIN */
  function closerNow() { return drawerCloser && Date.now() - drawerCloser.at < 120000 ? drawerCloser : null; }
