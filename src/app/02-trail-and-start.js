/* @sync @screen @customer — the trail of what somebody pressed, reserved work, and starting the tablet and its sync (src/app/02-trail-and-start.js) */
  /* @trail — the tap trail's kit on this tablet */
  function tlKit() { return TL || (TL = V2.trail.kitFor({ window: window, token: function () { return (S && S.accessToken) || ''; }, online: function () { return !!(S && S.accessToken && !S.readOnly); },
    fetch: function (u, o) { return fetch(u, o); }, sendBeacon: function (u, text) { try { return navigator.sendBeacon(u, new Blob([text], { type: 'text/plain' })); } catch (e) { return false; } },
    empName: (function () { var memo = null; return function () { if (!S || !op) return ''; if (memo && memo.id === op.empId) return memo.name; var e = V2.employees.emp(views().staff, op.empId); if (e) memo = { id: op.empId, name: e.name }; return e ? e.name : ''; }; })(),     wsName: function () { return S ? S.id : ''; }, store: function () { return store(); }, screen: function () { return tab; },
    filters: function () { return { fe: admA.fe, fd1: admA.fd1, fd2: admA.fd2, ft: admA.ft, fcat: actFcat }; }, go: function () { render(); }, toast: function (m) { toast(m, /^⚠/.test(m)); },
    setTimeout: function (f, ms) { return setTimeout(f, ms); }, clearTimeout: function (t) { clearTimeout(t); } })); }
  /* @trail — adds one tap to the trail */
  function trail(kind, what, ctx) { try { tlKit().trailAdd(kind, what, ctx); } catch (e) {} }
  /* @trail @customer — puts an opened customer on the tap trail with their name */
  function trailCust(cid) { var c = S ? views().customers.filter(function (x) { return x.id === cid; })[0] : null; if (c) trail('customer', tlKit().custListLabel(c).trim(), { cid: cid, who: ((c.first || '') + ' ' + (c.last || '')).trim() }); }
  var pathAt = { screen: null, act: null, actAt: 0, tap: null, tapAt: 0, key: null, box: {}, boxAt: {}, words: null };
  var PATH_QUIET = { pinPadKey: 1, discToggle: 1, srchFold: 1, event: 1 }, PATH_CODE = /^[A-Za-z][\w-]{0,23}$/, PATH_BOXES = ['formbox', 'cardbox', 'pinbox', 'ticketbox'];
  /* @trail */
  function pathStep(kind, what, ctx) { var k = pathAt.key; if (k && !k.did) k.did = ({ screen: '>', box: 'box:', 'box-x': 'x:', saved: 'saved:' }[kind] || kind + ':') + what; trail(kind, what, ctx); }
  /* @trail @nav */
  function pathScreenOf() { if (tab === 'qlook') return 'quicksearch:' + qsCode();   if (tab === 'customers') return 'customers:' + (pick.order ? 'order' : pick.cust ? 'card' : 'list'); if (tab === 'detail') return det ? 'detail:order' : 'detail:list'; if (tab === 'search') return srch.hsl ? 'search:garment' : 'search'; if (tab === 'route') return rt.door ? 'route:door' : rt.cid ? 'route:stop' : 'route'; if (tab === 'owed') return owed.collect ? 'owed:collect' : 'owed'; return String(tab || ''); }
  /* @trail @nav */
  function pathScreen() { try { var s = pathScreenOf(); if (!s || s === pathAt.screen) return; pathAt.screen = s; pathStep('screen', s); } catch (e) {} }
  /* @trail @input */
  function pathCode(b) {
    var d = b.dataset || {};
    if (d.act) { if (!PATH_CODE.test(d.act)) return null; return d.act + (PATH_CODE.test(d.mode || '') ? ':' + d.mode : '') + (PATH_CODE.test(d.how || '') ? ':' + d.how : ''); }
    var m = /^\s*(?:return\s+)?(?:window\.)?([A-Za-z_$][\w$]*)\s*\(/.exec(String((b.getAttribute && b.getAttribute('onclick')) || ''));
    return m && !PATH_QUIET[m[1]] && PATH_CODE.test(m[1]) ? 'on:' + m[1] : null;
  }
  /* @trail @input */
  function pathTap(ev) {
    try {
      var t = ev.target, b = t && t.closest ? t.closest('[data-act],[data-tab],[onclick]') : null; if (!b || (b.dataset && b.dataset.tab)) return;
      var code = pathCode(b), now = Date.now(); if (!code) return;
      pathAt.act = code; pathAt.actAt = now;
      if (pathAt.key) { if (!pathAt.key.did) pathAt.key.did = code; return; }
      if (ev.isTrusted === false) return;
      if (code === pathAt.tap && now - pathAt.tapAt < 400) return;
      pathAt.tap = code; pathAt.tapAt = now; trail('tap', code);
    } catch (e) {}
  }
  /* @trail @input */
  function pathSubmit(ev) {
    try {
      var f = ev.target, df = f && f.dataset ? String(f.dataset.form || '') : ''; if (!PATH_CODE.test(df)) return;
      var code = 'submit:' + df; pathAt.act = code; pathAt.actAt = Date.now(); if (df === 'pin') return;
      if (pathAt.key) { if (!pathAt.key.did) pathAt.key.did = code; return; }
      trail('tap', code);
    } catch (e) {}
  }
  /* @trail @keyboard */
  function pathKey(ev) {
    try {
      if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
      var k = String(ev.key || ''), t = ev.target, field = /^(INPUT|TEXTAREA|SELECT)$/.test((t && t.tagName) || '') || !!(t && t.isContentEditable);
      var name = /^F([1-9]|1[0-2])$/.test(k) ? k : k === 'Escape' ? 'Esc' : k === 'Enter' ? 'Enter' : (!field && /^[0-9]$/.test(k)) ? k : null; if (!name) return;
      trail('key', name); var q = window.__trail || [], ref = q[q.length - 1]; if (!ref || ref.kind !== 'key' || ref.what !== name) ref = null;
      var row = { did: null }; pathAt.key = row; pathAt.act = name; pathAt.actAt = Date.now();
      setTimeout(function () {
        try {
          if (pathAt.key === row) pathAt.key = null; if (!ref) return;
          if (row.did || (ev.defaultPrevented && !/^[0-9]$/.test(name))) { ref.what = (name + ':' + (row.did || 'none')).slice(0, 120); return; }
          var w = window.__trail || [], i = w.indexOf(ref); if (i >= 0) w.splice(i, 1);
        } catch (e) {}
      }, 0);
    } catch (e) {}
  }
  /* @trail @screen */
  function pathWords() { if (pathAt.words) return pathAt.words; var o = Object.create(null); ((V2.trail && V2.trail.BOX_WORDS) || []).forEach(function (w) { o[w] = 1; }); pathAt.words = o; return o; }
  /* @trail @screen */
  function pathBoxCode(id, el) {
    if (id === 'ticketbox') return 'ticket';
    var pre = { cardbox: 'card:', pinbox: 'pin:' }[id] || '', h = el.querySelector ? el.querySelector('h1,h2,h3,b,strong') : null, ok = pathWords(), words = [], seen = 0;
    String((h && h.textContent) || '').replace(/["“”][^"“”]*["“”]?/g, ' ').split(/[^A-Za-z]+/).forEach(function (w) { if (!w) return; var first = !seen++; if (words.length >= 5 || !ok[w.toLowerCase()] || (!first && /^[A-Z][a-z]/.test(w))) return; words.push(w.toLowerCase()); });
    if (words.length) return pre + words.join('-');
    var f = el.querySelector ? el.querySelector('[data-form]') : null, a = el.querySelector ? el.querySelector('[data-act],[onclick]') : null, c = f ? 'form-' + f.getAttribute('data-form') : a ? pathCode(a) : '';
    return pre + (c && /^[\w:-]{1,40}$/.test(c) ? c : 'box');
  }
  /* @trail @screen */
  function pathBoxes() {
    try {
      PATH_BOXES.forEach(function (id) {
        var el = document.getElementById(id), code = el && el.innerHTML ? pathBoxCode(id, el) : null, was = pathAt.box[id] || null, now = Date.now();
        if (code === was) return;
        if (was) { var by = pathAt.act && pathAt.actAt > (pathAt.boxAt[id] || 0) && now - pathAt.actAt < 2000 ? pathAt.act : 'auto'; pathStep('box-x', was + '>' + (/cancel|close|^Esc$/i.test(by) ? 'cancel' : by)); }
        pathAt.box[id] = code; pathAt.boxAt[id] = now;
        if (code) pathStep('box', code);
      });
    } catch (e) {}
  }
  /* @trail @fact */
  function pathSaved(type, payload) { try { var cid = payload && typeof payload.custId === 'string' ? payload.custId.slice(0, 40) : '', ty = String(type || '').slice(0, 40), row = function () { try { pathStep('saved', ty, cid ? { cid: cid } : null); } catch (e) {} }; if (typeof window.queueMicrotask === 'function') window.queueMicrotask(row); else row(); } catch (e) {} }
  /* @trail @screen */
  function pathWatch() {
    try {
      var MO = window.MutationObserver; if (!MO || !document.body) return;
      var seen = [], boxes = new MO(function () { pathBoxes(); }), hook = function () { PATH_BOXES.forEach(function (id) { var el = document.getElementById(id); if (el && seen.indexOf(el) < 0) { seen.push(el); boxes.observe(el, { childList: true }); } }); };
      new MO(function () { hook(); pathBoxes(); }).observe(document.body, { childList: true });
      var m = document.getElementById('main'); if (m) new MO(function () { pathScreen(); }).observe(m, { childList: true });
      hook();
    } catch (e) {}
  }
  window.addEventListener('click', pathTap, true); window.addEventListener('submit', pathSubmit, true); window.addEventListener('keydown', pathKey, true); pathWatch();
  setInterval(function () { try { tlKit().trailFlush(false); } catch (e) {} }, 45000);
  window.addEventListener('pagehide', function () { try { tlKit().trailFlush(true); } catch (e) {} });
  var RSV = null;
  /* @sync @screen @customer */
  function resvWhere() {
    if (tab === 'qlook') { var t0 = tab; tab = (ql && ql.from && ql.from !== 'qlook') ? ql.from : 'home'; try { return resvWhere(); } finally { tab = t0; } }
    if (tab === 'customers' && pick.order) return { screen: 'pickup', params: { orderId: pick.order } };
    if (tab === 'customers' && pick.cust) return { screen: 'pickup', params: { cid: pick.cust } };
    if (tab === 'detail' && det && det.orderId) return { screen: 'detail', params: { orderId: det.orderId } };
    if (tab === 'route' && rt.door) return { screen: 'routeConfirm', params: { cid: rt.door } };
    if (tab === 'owed' && owed.collect) return { screen: 'arcollect', params: { cid: owed.collect } };
    return { screen: tab, params: {} };
  }
  /* @sync @customer — the hold's kit on this tablet */
  function resvKit() {
    return RSV || (RSV = V2.reserve.kitFor({ where: resvWhere, on: function () { return !!(S && S.accessToken && !S.readOnly); }, dormant: function () { return !!(S && S.readOnly); },
      localDirty: function () { return ownOwed() > 0; }, syncOk: function () { return !syncErr && lastSync > 0; }, pushing: function () { return !!(syncing || (S && S.inFlight)); }, syncNow: function () { syncNow(); },
      post: function (p, body) { return fetch(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.json(); }); },
      token: function () { return (S && S.accessToken) || ''; }, stationId: function () { return S ? S.id : ''; }, trail: function (kind, what, ctx) { trail(kind, what, ctx); },
      window: window, setTimeout: function (f, ms) { return setTimeout(f, ms); }, render: function () { render(); },
      orderById: function (id) { return views().orders.filter(function (o) { return o.id === id; })[0] || null; }, custById: function (id) { return views().customers.filter(function (c) { return c.id === id; })[0] || null; } }));
  }
  /* @sync @screen @customer */
  function resvGate() { var g = ''; try { g = resvKit().resvGateHtml(); } catch (e) {} return g ? '<div class="v1rep">' + g + '</div>' : ''; }
  /* @sync @screen @customer — VIEW ONLY */
  function resvHeldBy() { if (!resvGate()) return null; var r = window.__resv; return (r && r.by) || 'another station'; }
  /* @sync @customer — the innermost control under the finger when it sits on a view-only card, else null */
  function voEl(t) { var el = t && t.closest ? t.closest(V2.viewonly.INTERACTIVE) : null; return el && el.closest('.viewonly') ? el : null; }
  /* @sync @customer — refuse a change on a view-only card, before any handler */
  function voRefuse(ev) { ev.preventDefault(); ev.stopImmediatePropagation(); var r = window.__resv; if ((window.__qlook && document.querySelector('#main .qlook')) || (ev.target && ev.target.closest && ev.target.closest('.qsearch, .qlook'))) { toast('🔎 Quick search is read only — nothing here can be changed. Open it and tap 🔑 Sign in to work on this.', true); return; }     toast('🔒 View only — ' + ((r && r.by) || 'another station') + ' has this customer pulled up. You can look; tap ↻ Check again when they\'re done.', true); }
  window.addEventListener('click', function (ev) { var el = voEl(ev.target); if (el && !V2.viewonly.lookOnly({ tag: el.tagName, act: el.getAttribute('data-act'), onclick: el.getAttribute('onclick'), quick: !!el.closest('.qsearch, .qlook') })) voRefuse(ev); }, true);
  window.addEventListener('submit', function (ev) { if (ev.target && ev.target.closest && ev.target.closest('.viewonly')) voRefuse(ev); }, true);
  window.addEventListener('keydown', function (ev) { if (!document.querySelector('#main .viewonly')) return; var top = keysTopBox(); if (top && top !== keysInlineBox()) return;   var inVo =ev.target && ev.target.closest && ev.target.closest('.viewonly'); if (ev.key === 'F12' || ev.keyCode === 123 || (inVo && ev.key === 'Enter')) voRefuse(ev); }, true);
  var voWas = null;
  /* @sync @screen */
  window.resvRetryNow = function () { try { resvKit().resvRetryNow(); } catch (e) {} };
  setInterval(function () { try { resvKit().resvTick(); } catch (e) {} }, 5000);
  /* @money @render — an amount already in dollars */
  function dollars(d) { return '$' + (Number(d) || 0).toFixed(2); }
  /* @money @fold @order — how much has been paid toward one order */
  function paidOn(v, o) { return V2.prepay.orderMoney(v.money, o.id).paid; }
  /* @price @order — is this order line a discount */
  function isDisc(u) { return u && u.name === 'Discount' && (u.basis === 'percent' ? Number(u.percent) < 0 : Number(u.cents) < 0); }
  /* @tax @price — the store's sales-tax rate from the price book */
  function taxRate(v, st) { return V2.pricebook.taxRateOf(v.pricebook, st == null ? store() : st); }
  /* @tax @render — a rate shown as a percent */
  function pct(rate) { return rate == null ? '—' : (Math.round(rate * 10000) / 100) + '%'; }

  /* @startup @sync @station — opens this tablet's store and log, enrolls or resumes it, starts the sync */
  function boot() {
    var id = ls(KEY.id);
    keysKit().install();
    boxesKit().install();
    if (!id) { renderSetup(); return; }
    V2.store.openBrowserStore(id).then(function (store_) {
      P = store_;
      S = V2.station.makeStation({ id: id, persist: P, clockGuardMs: V2.station.CLOCK_GUARD_MS });
      remote = V2.http.httpHub(location.origin, { timeoutMs: 20000, pullTimeoutMs: 45000, info: pullInfo, onAnswer: hubAnswered });
      (function (rcv0) { remote.receive = function (b) { try { var g = grantsFor(b && b.events); if (g) b.grants = g; } catch (e) {} return rcv0.apply(remote, arguments); }; })(remote.receive);
      V2.http.attach(S, remote);
      mintHub();
      storeAdopt(null);
      window.addEventListener('pagehide', function () { try { S.close(); } catch (e) {} try { P.close(); } catch (e) {} });
      window.addEventListener('pageshow', function (ev) { if (ev && ev.persisted) location.reload(); });
      storageCare();
      if (!S.accessToken) { renderEnroll(); return; }
      startSync(); var resumed = keysResume(); render();
      if (!resumed && ls(ROUTE_PHONE_KEY) === '1') setTimeout(function () { openTab('route'); }, 0);
      if (resumed) setTimeout(function () { try { if (vsCamera() && vsKit(views()).rkLoadState()) window.routeRack(); } catch (e) {} }, 500);
      if (resumed) setTimeout(function () { try { var ra = vsKit(views()).rkAltLoadState(); if (ra && ra.alt && !(vsCamera() && vsKit(views()).rkLoadState())) window.routeAltStop(ra.alt.cid); } catch (e) {} }, 600);
    }, function (e) { main('<div class="card"><h2 class="bad">This tablet\'s store could not be opened</h2><p>' + esc(e.message) + '</p></div>'); });
  }
  var lastAct = Date.now(), ASM_IDLE_HOME_MS = 15 * 60000;
  ['pointerdown', 'keydown'].forEach(function (evn) { document.addEventListener(evn, function () { lastAct = Date.now(); }, true); });
  /* @assemble @log */
  function asmIdleLog() { var held = asmHeld().length; return rec('audit.logged', 'assembly', { job: 'assembly', type: 'Assembly closed (idle)', detail: 'No activity on the Assembly screen for 15 minutes — returned to Home' + (held ? ' and sent the ready texts it was holding' : '') }); }
  /* @assemble — an Assemble screen left alone 15 minutes */
  function asmIdleTick() { if (tab !== 'assemble' || Date.now() - lastAct < ASM_IDLE_HOME_MS) return; var fb = document.getElementById('formbox'); if ((fb && fb.innerHTML) || pinQ) return;
    asmIdleLog(); leaveTab('home'); tab = 'home'; render(); toast('Assembly was idle for 15 minutes — back to Home, and its held ready texts were sent'); }
  var syncTimer = null;
  /* @sync @startup — starts the 5-second sync once, and shortly after asks the hub for its status and whether card-on-file is on */
  function startSync() { if (syncTimer) return; syncNow(); syncTimer = setInterval(syncNow, 5000); setTimeout(function () { loadHubStatus(true); loadCardsHub(); }, 1500); }   /* @card — whether card-on-file is ON at the hub */    
  /* @sync @render @hub — one sync tick every 5 s */
  function syncNow() {
    if (!S || syncing || S.readOnly || !S.accessToken) { renderSync(); try { pickInboxTick(); } catch (e) {} return; }
    try { asmFlushTexts(false); } catch (e) {} try { asmIdleTick(); } catch (e) {}
    try { tfAuto(); } catch (e) {}
    try { if (Date.now() - cardsHub.at > 600000) loadCardsHub(); else if (cardsHub.on && tab === 'home') payLinkPollV2(); } catch (e) {}   /* @card — cards ON or OFF */
    syncing = true;
    V2.sync.homeAsync(S, remote, 'tick').then(function (r) {
      syncing = false; syncErr = (r && r.pull && r.pull.ok === false) ? (r.pull.error || 'pull failed') : ''; if (!syncErr) lastSync = Date.now();
      try { if (!syncErr) scKit().stationCfgPoll(); } catch (e) {}
      if (/no valid access token/.test(syncErr) && S.dropUnissuedAccess()) { syncErr = ''; if (syncTimer) { clearInterval(syncTimer); syncTimer = null; } toast('This device is not connected yet — tap 📱 Set up this device and type the setup code', true); renderEnroll(); return; }
      renderSync(); updSeen(); try { pickInboxTick(); } catch (e) {} try { rtTextTick(); } catch (e) {}
      if (r && r.pull && r.pull.added > 0) syncRepaint(); else if (!typing() && tab === 'home' && homeDue()) render();
    }, function (e) { syncing = false; syncErr = String((e && e.message) || e); renderSync(); try { pickInboxTick(); } catch (e2) {} });
  }

  /* @render @screen — draw the screen */
  function main(html) { try { resvKit().sync(); if (tab !== 'customers' && tab !== 'qlook') { var rg = resvGate(); if (rg) html = rg; } } catch (e) {}     var m = document.getElementById('main'), bx = boxesKit(); html = bx.withBar(html);   if (!bx.mainNeeds(m, html)) return; var bk = bx.keep(m); m.innerHTML = html; bx.mainDrawn(m, html); bx.put(bk); }
