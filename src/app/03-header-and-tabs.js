/* @sync @startup @screen — the header, the tabs, reloading for a new version, drawing the page, and a new shop's first day (src/app/03-header-and-tabs.js) */
  /* @input @render — is someone typing in a box on the screen right now? A sync never redraws under their fingers */
  function typing() { var a = document.activeElement; return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && document.getElementById('main').contains(a)); }
  var boxesK = null;
  /* @scan @route — the one boxes kit */
  function boxesKit() { return boxesK || (boxesK = V2.boxes.kitFor({ document: document, window: window, nav: boxesNav, topBox: function () { return keysTopBox(); },
    rackScan: function (v) { rackScanNow(v); }, asmScan: function (v) { asmScanNow(v); }, detailScan: detScanRescue, errNote: function (m) { try { errK().errNote(m); } catch (e) {} }, detOrderScan: detOrderScan,
    SYNC: holdSync, render: function () { render(); } })); }
  /* @input — a form's fields read by their own names through the boxes kit */
  function formRead(f) { return boxesKit().formRead(f); }
  /* @input — one field of a form found by its own name through the boxes kit */
  function byName(root, n) { return boxesKit().byName(root, n); }
  /* @scan @route — what is open on this tablet in the shape core/boxes.js reads */
  function boxesNav() { return Object.assign({ tab: tab, detMode: det ? det.mode : null, orderId: det ? det.orderId : null, asking: (tab === 'rack' && !!(rk.manual || rk.unrack)) || (tab === 'assemble' && !!(asmS.ask || asmS.pick)) }, holdNav()); }
  /* @nav @render */
  var hdrK = null;
  /* @nav @render */
  function hdrKit() { return hdrK || (hdrK = V2.homescreen.kit({ document: document, window: window, localStorage: window.localStorage, toast: function (m) { toast(m); }, render: function () { render(); }, wsName: function () { return S ? S.id : ''; } })); }
  /* @nav @render */
  window.homeToggleLang = function () { hdrKit().homeToggleLang(); };
  /* @nav @render @clock */
  function renderHeader() { try { var k = hdrKit(); k.headerLangBtn(); k.headerWhoBox(); k.headerClockTick(); } catch (e) {} }
  /* @nav @render */
  function tabsLang(tabs) { var k; try { k = hdrKit(); } catch (e) { return tabs; }   if (k.ehDevLang() !== 'es') return tabs; return tabs.map(function (t) { var key = t[1] === 'Money owed' ? 'Money Owed' : t[1], es = k.tr(key); return es === key ? t : [t[0], es]; }); }
  /* @route @render @sync — THE SCREENS THAT HOLD STILL */
  function holdNav() { return { door: rt.door || null, cid: rt.cid || null, driver: rt.screen === 'driver', msglog: !!mlView, owedView: owed.view || null }; }
  /* @route @sync */
  var holdSync = { pendingView: false };
  /* @route @render @sync — another tablet's change arrived */
  function syncRepaint() { if (boxesKit().park()) return false; if (!typing()) render(); return true; }
  /* @route @render — the badge's tap */
  window.routeRefreshNow = function () { mlShown = null; boxesKit().routeRefreshNow(); };
  /* @nav @render — the tab bar */
  function renderTabs() {
    var tabs = S && S.accessToken ? [['home', 'Home'], ['clock', 'Clock'], ['search', 'Search'], ['customers', 'Customers'], ['quote', 'Quote'], ['checklist', 'Checklist'], ['messages', 'Messages'], ['owed', 'Money owed'], ['detail', 'Detail'], ['assemble', 'Assemble'], ['rack', 'Rack'], ['route', 'Route'], ['drawer', 'Drawer'], ['admin', 'Admin'], ['settings', 'Settings']] : [];
    tabs = tabsForDevice(tabs);
    tabs = tabsLikeV1(tabs);
    tabs = tabsLang(tabs);
    var dg = tab === 'home' && tabs.length ? keysKit().tabKeys() : {};
    var html = tabsMenuHtml(tabs) + tabs.map(function (t) { return '<button data-tab="' + t[0] + '"' + (tab === t[0] ? ' aria-current="page"' : '') + '>' + (dg[t[0]] ? '<span class="tabkey" title="Press ' + dg[t[0]].join(' or ') + ' on Home" style="display:inline-block;min-width:18px;height:18px;line-height:18px;padding:0 4px;margin-right:5px;border-radius:9px;background:var(--brand);color:var(--brand-ink);font-size:11px;font-weight:700;text-align:center">' + dg[t[0]].join('·') + '</span>' : '') + t[1] + tabBadge(t[0]) + '</button>'; }).join('') + (tabs.length ? '<button type="button" onclick="supportModal()" style="background:#ffe0e0;color:#c0392b">🆘 Support</button>' : '');
    var nav = document.getElementById('tabs'); if (nav.innerHTML !== html) nav.innerHTML = html;
    nav.className = tabsOpen !== null ? 'open' : '';
  }
  /* @nav @screen @route — the tab bar on a phone */
  var tabsOpen = null;
  /* @nav @route — on the driver's phone the tab bar lists only Route, Clock and Settings */
  function tabsForDevice(tabs) { if (V2.stores.routeStoreId == null) tabs = tabs.filter(function (t) { return t[0] !== 'route'; }); if (ls(ROUTE_PHONE_KEY) !== '1') return tabs; return tabs.filter(function (t) { return t[0] === 'route' || t[0] === 'clock' || t[0] === 'settings' || t[0] === tab; }); }
  /* @nav @screen */
  var TILE_TABS = ['customers', 'detail', 'assemble', 'rack', 'quote', 'search', 'checklist', 'route', 'messages', 'owed'];
  /* @nav @screen */
  function tabsLikeV1(tabs) { return tabs.filter(function (t) { return t[0] === tab || TILE_TABS.indexOf(t[0]) < 0; }); }
  /* @nav @screen — the ☰ Screens button */
  function tabsMenuHtml(tabs) { if (tabsOpen !== null && tabsOpen !== tab) tabsOpen = null; return tabs.length ? '<button type="button" class="tabs-menu" aria-expanded="' + (tabsOpen !== null) + '" onclick="tabsMenu()">☰ Screens</button>' : ''; }
  /* @nav — a tap on ☰ opens the list of screens, or folds it again */
  window.tabsMenu = function () { tabsOpen = tabsOpen === null ? tab : null; renderTabs(); };
  /* @sync — this tablet's own facts not yet at the hub */
  function ownOwed() { return S ? S.log.outbox(S.epoch).filter(function (e) { return e.station === S.id; }).length : 0; }
  /* @sync @screen — the header's hub line */
  function renderSync() {
    var el = document.getElementById('sync'); if (!el) return;
    if (!S || !S.accessToken) { el.className = 'sync off'; el.innerHTML = '<span class="dot"></span>not connected'; return; }
    var owed = ownOwed();
    var age = lastSync ? Math.round((Date.now() - lastSync) / 1000) : null;
    el.className = 'sync' + (syncErr ? ' off' + (syncLong() ? ' long' : '') : (age == null || age > 20 ? ' late' : ''));
    el.innerHTML = '<span class="dot"></span>' + (syncErr ? syncOffText(owed) : (age == null ? 'syncing…' : 'synced ' + age + 's ago') + (owed ? ' · ' + owed + ' waiting to send' : '')) + (S.readOnly ? ' · READ-ONLY' : '');
    el.title = syncErr ? 'Tap for the details' : ''; el.onclick = syncErr ? window.syncDetail : null;
    syncWarn(el);
  }
  /* @sync @clock @storage @screen — what the always-visible sync badge must also say */
  function syncWarn(el) {
    var w = [];
    try { if (S && S.clockWrong) w.push('⏰ ' + S.clockWrong); } catch (e) {}
    if (accessWhy()) w.push('🔌 the hub refused this tablet — its work is kept here; reconnect it on Home');
    try { var rf = S ? S.refusedOwed : 0; if (rf) w.push('⛔ the hub refuses ' + rf + ' record(s) from this tablet — kept here, the rest still send; the reasons are under Home › This tablet › Health'); } catch (e) {}
    try { var sw9 = V2.update.storageWords(P && P.health ? P.health() : null, storEst); if (sw9) w.push(sw9); } catch (e) {}
    if (!w.length) return;
    el.className = 'sync off'; el.innerHTML += ' · <b>' + w.map(esc).join(' · ') + '</b>';
  }
  /* @sync @station @identity — why the hub refuses this tablet */
  function accessWhy() { if (!S || !S.accessToken) return ''; return S.accessRefused || (/revoked|not enrolled|hand in its offline work is over/.test(syncErr) ? syncErr : ''); }
  /* @sync @station @identity @screen */
  function accessCard() {
    var why = accessWhy(), owed = S ? S.log.outbox(S.epoch).filter(function (e) { return e.station === S.id; }).length : 0;
    if (why) return '<div class="card" style="border:2px solid var(--bad,#b5302a)"><h2 class="bad">🔌 The hub refused this tablet</h2><p>' + esc(why) + '</p><p><b>' + owed + ' record(s) made here have not reached the hub yet — they are kept on this tablet. Do not clear it.</b></p>' +
      '<p class="muted">Ask the operator for a <b>reconnect code</b> for <b>' + esc(S.id) + '</b> (it lets this tablet hand in its work without replacing the new one), and paste it here.</p>' +
      '<form data-form="token" class="row"><label>Reconnect code<input name="token" autocomplete="off" required></label><button class="go">Reconnect</button></form>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px"><button class="go" type="button" onclick="setupClaimAsk()">📱 Use a setup code</button><span class="muted">the 6 characters from a connected tablet or phone (Admin → Devices → 📱 Set up a phone) — it reconnects this tablet as <b>' + esc(S.id) + '</b></span></div></div>';
    var ru = hubStat.data && hubStat.data.rescueUntil;
    if (ru) return '<div class="card"><h2 class="warn">🛟 Connected only to hand in its offline work</h2><p>Another tablet now works as <b>' + esc(S.id) + '</b>. This one sends what it holds until ' + esc(when(ru)) + ' — ' + (owed ? '<b>' + owed + ' record(s) still to send</b>.' : '<b>everything has reached the hub</b>; it can be retired.') + '</p></div>';
    return '';
  }
  /* @sync @clock @station — what this page tells the hub about itself on every pull */
  function pullInfo() { return { sentAt: Date.now(), build: PAGE_BUILD, pageAt: PAGE_AT, persist: storageAnswer(), scope: scopeInfo() }; }
  /* @storage @startup */
  var storEst = null;
  /* @storage @startup — asks the browser never to evict this tablet's store, and checks how full its storage is every 10 minutes for the sync badge */
  function storageCare() {
    try { updKit().storagePersist(); } catch (e) {}
    var est = function () { try { if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(function (x) { storEst = x || null; renderSync(); }, function () {}); } catch (e) {} };
    est(); setInterval(est, 600000);
  }
  /* @storage @sync — the browser's answer, for the hub's Devices list */
  function storageAnswer() { var a = UPD ? UPD.storage.persist : ''; return /GRANTED|already persistent/.test(a) ? 'kept' : /denied/.test(a) ? 'denied' : ''; }

  var PAGE_AT = Date.now(), PAGE_BUILD = (function () { try { var m = document.querySelector('meta[name="dcpos-build"]'); return (m && m.getAttribute('content')) || ''; } catch (e) { return ''; } })();
  if (V2 && PAGE_BUILD && !V2.build) V2.build = PAGE_BUILD;
  var UPD = null, updInfo = null, swState = { want: '', whole: false, asked: 0, checking: false }, swWait = null;
  /* @sync @startup @station */
  function updKit() {
    return UPD || (UPD = V2.update.kitFor({ build: PAGE_BUILD, pageAt: PAGE_AT, stationId: S ? S.id : '', document: document,
      topBox: function () { return keysTopBox() || dayTyped(); }, screen: function () { return V2.keys.screenOf(keysNav()); }, who: function () { return op && op.tab === tab ? op.empId : null; },
      lastAct: function () { return lastAct; }, pushing: function () { return !!(S && S.inFlight); }, dirty: function () { return !!S && S.log.outbox(S.epoch).some(function (e) { return e.station === S.id; }); },
      navigator: navigator, setWhole: swWhole, reload: swReload, saveSession: function () { try { keysKit().save(); } catch (e) {} }, toast: function (m) { toast(m); }, trail: function (k, w) { trail(k, w); },
      enrolled: function () { return !!(S && S.accessToken); }, confirm: function (m) { return window.confirm(m); },
      post: function (p, body) { var ae = admEmp(views()); return grantNow(ae && ae.id).then(function (g) { return fetch(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({}, body, { token: S.accessToken }, g ? { grant: g } : {})) }); }).then(function (r) { return r.json(); }).then(function (j) { return j && j.pin && j.door1093 ? pinRetry1093(j, p, body) : j; }); },
      devices: function () { return V2.update.devicesOf(hubStat.data ? hubStat.data.stations : {}); },
      can: function (r) { var v = views(), e = homeWho(v) || (op && op.tab === tab ? V2.employees.emp(v.staff, op.empId) : null); return !!(e && V2.staff.can(e, r, v.staff.rolePerms)); },
      isOwner: function () { var v = views(), e = homeWho(v) || (op && op.tab === tab ? V2.employees.emp(v.staff, op.empId) : null); return !!(e && e.role === 'owner'); },
      empName: function () { var v = views(), e = op ? V2.employees.emp(v.staff, op.empId) : null; return e ? e.name : ''; },
      setTimeout: function (f, ms) { return setTimeout(f, ms); }, setInterval: function (f, ms) { return setInterval(f, ms); }, clearInterval: function (t) { clearInterval(t); } }));
  }
  /* @sync @startup — the build and the owner's reload request, read off every hub answer */
  function hubAnswered(j) { numBandHeard(j); storeHeard(j); if (j && (typeof j.build === 'string' || typeof j.reloadAt === 'number')) updInfo = { build: typeof j.build === 'string' ? j.build : '', reloadAt: Number(j.reloadAt) || 0 }; }
  /* @sync @startup — after each sync */
  function updSeen() { if (!S || !updInfo) return; try { updKit().seen(updInfo); } catch (e) {} }
  /* @sync @startup @admin */
  window.forceReloadAll = function () { updKit().forceReloadAll(); };
  /* @sync @startup @storage — is the build the hub serves WHOLE in this tablet's offline copy */
  function swWhole() {
    var want = (updInfo && updInfo.build) || '', sw = navigator.serviceWorker;
    if (!sw || !sw.controller || typeof caches === 'undefined') return true;
    if (swState.want !== want) { swState.want = want; swState.whole = false; }
    if (!swState.whole && !swState.checking && want) {
      swState.checking = true;
      caches.open('dcpos-v2-sw-current').then(function (c) { return c.match(new URL('__current__', sw.controller.scriptURL).href); }).then(function (r) { return r ? r.text() : ''; })
        .then(function (cur) { swState.checking = false; swState.whole = cur === swState.want; }, function () { swState.checking = false; });
      if (Date.now() - swState.asked > 60000) { swState.asked = Date.now(); try { sw.controller.postMessage({ type: 'prepare' }); } catch (e) {} }
    }
    return swState.whole;
  }
  /* @sync @startup */
  function swReload() {
    var go = function () { if (dayTyped()) { toast('The update waits until this form is saved'); return; } location.reload(); };
    if (swWhole()) { go(); return; }
    if (swWait) return; var t0 = Date.now();
    swWait = setInterval(function () { if (swWhole()) { clearInterval(swWait); swWait = null; go(); } else if (Date.now() - t0 > 120000) { clearInterval(swWait); swWait = null; } }, 2000);
  }
  /* @sync @startup @screen — a page that cannot start */
  function bootFailed(e) {
    try { if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ type: 'prepare' }); } catch (x) {}
    var m = document.getElementById('main'); if (m) m.innerHTML = '<div class="card"><h2 class="warn">This tablet\'s copy of the app did not start</h2><p>It is part-way through an update (' + esc(String((e && e.message) || e)) + '). Nothing recorded on it is lost.</p><p><button class="go" onclick="location.reload()">↻ Reload to finish updating</button></p></div>';
  }
  /* @sync @screen — the header while the hub does not answer, in plain words */
  function syncOffText(owed) { return '🔴 Hub offline — your work is saved on this tablet' + (owed ? ' · ' + owed + ' waiting to send when it\'s back' : ''); }
  /* @sync — offline for over 5 minutes */
  function syncLong() { return !lastSync || Date.now() - lastSync > 300000; }
  /* @sync @hub — a tap on the offline header */
  window.syncDetail = function () {
    var owed = S && S.log ? S.log.outbox(S.epoch).filter(function (e) { return e.station === S.id; }).length : 0;
    window.__v1modal('<h2>🔌 Plant hub</h2><div class="panel"><p><b>' + (syncErr ? '🔴 Offline — working locally, will re-sync when the hub returns' : '🟢 Connected') + '</b></p><p class="muted">Last sync: ' + (lastSync ? when(lastSync) : 'not since this page opened') + '<br>Waiting to send from this tablet: ' + owed + (syncErr ? '<br>Last note: ' + esc(syncErr) : '') + '</p></div><div class="row end"><button class="back" onclick="closeModal()">Close</button></div>');
  };
  document.addEventListener('keydown', function (ev) { if (ev.key !== ' ' && ev.code !== 'Space') return; var t = ev.target, tg = (t && t.tagName) || ''; if (/^(INPUT|TEXTAREA|SELECT|BUTTON|A|LABEL)$/.test(tg) || (t && t.isContentEditable)) return; ev.preventDefault(); });
  var homeDrawnLast = false;
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
  /* @render @screen — the whole screen for the tab */
  function render() {
    holdSync.pendingView = false;
    var toHome = tab === 'home' && !homeDrawnLast; homeDrawnLast = tab === 'home'; if (toHome) { try { window.scrollTo(0, 0); } catch (e) {} }
    renderTabs(); renderSync(); renderWho(); renderHeader();
    if (!S) return;
    if (S.readOnly) { main('<div class="card"><h2 class="warn">This tablet is read-only here</h2><p>' + esc(S.halted || 'Another tab holds this tablet.') + '</p><p class="muted">Close the other tab, then reload this page.</p></div>'); return; }
    if (tab === 'clock') renderClock(); else if (tab === 'search') renderSearch(); else if (tab === 'owed') renderOwed(); else if (tab === 'quote') renderQuote(); else if (tab === 'checklist') renderChecklistTab(); else if (tab === 'messages') renderMessages(); else if (tab === 'route') renderRoute(); else if (tab === 'customers') renderCustomers(); else if (tab === 'detail') renderDetail(); else if (tab === 'assemble') renderAssemble(); else if (tab === 'rack') renderRack(); else if (tab === 'drawer') renderDrawer(); else if (tab === 'admin') renderAdmin(); else if (tab === 'settings') renderSettings(); else if (tab === 'qlook') renderQuickLook();   else renderHome();
  }

  /* @startup @owner */
  function newShop() { return !!(hubStat.data && hubStat.data.newShop) && !views().staff.employees.length; }
  /* @startup @input */
  function dayTyped() { var f = document.querySelector('form[data-form="newshop"]'); return f && [].some.call(f.elements, function (x) { return x.type !== 'submit' && !!String(x.value || '').trim(); }) ? f : null; }
  /* @startup @owner @price @store @hub */
  function newShopSave(d) {
    if (newShopSave.busy) return; var p = V2.firstday.dayPlan(function (n) { return d.get(n); }); if (p.refused) { toast(p.refused, true); return; }
    newShopSave.busy = true; toast('Opening the shop…');
    V2.staff.pinRecord(p.pin).then(function (pr) { return fetch('/v2/first-day', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, facts: p.facts(pr) }) }); }).then(function (r) { return r.json(); }).then(function (j) {
      newShopSave.busy = false; if (!(j && (j.ok || j.open))) { toast((j && j.refused) || 'The hub did not take it. Nothing was saved: press Open the shop again', true); return; }
      if (hubStat.data) hubStat.data.newShop = false; toast(j.ok ? '✓ ' + V2.shop.NAME + ' is open. ' + p.name + ' is the owner, ' + p.items + ' item' + (p.items === 1 ? '' : 's') + ' on the price list' : j.refused, !j.ok); render(); syncNow();
    }).catch(function () { newShopSave.busy = false; toast('The hub did not answer. What you typed is still here: press Open the shop again', true); });
  }
  /* @startup @station @screen — the first-run screen */
  function renderSetup() {
    renderTabs(); renderSync();
    var ph = /Mobi|Android|iPhone/i.test(navigator.userAgent || ''), fromQr = /[#&]setup=/.test(location.hash || ''), dev = ph ? 'phone' : 'tablet';
    main('<div class="card setup-card"><h2>Set up this ' + dev + '</h2><p class="muted">Give it a name the operator will recognise (one word, no spaces' + (ph ? ' — whose phone it is, e.g. <b>DriverPhone</b>' : '') + ') and the store it ' + (ph ? 'works from' : 'sits in') + '.</p>' +
      (fromQr ? '<p class="good" style="margin:0 0 8px">✓ The setup code from the QR is already in — name it, Save, then tap <b>📡 Connect this device</b>.</p>' : '') +
      '<form data-form="setup" class="row"><label>' + (ph ? 'Phone name' : 'Tablet name') + '<input name="id" required pattern="[A-Za-z0-9_\\-]{2,32}" placeholder="' + (ph ? 'DriverPhone' : 'counter-1') + '"></label>' +
      '<label>Store<select name="store">' + setupStoreOptions() + '</select></label><button class="go">Save</button></form>' +
      '<p class="muted" style="font-size:13px;margin-top:8px">"Work it out from the name": Assembly → all stores · a name with ' + V2.stores.counterNames(' or ') + ' in it → that store · anything else → the plant.</p></div>');
  }
  var STORE_HOW = 'dcpos-v2-store-how';
