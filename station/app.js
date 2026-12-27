/* @permission @employee @fold — escaping, money, stores, toasts, recording a fact, moving between screens, and signing in with a PIN (src/app/01-basics.js) */
(function () {
  'use strict';
  var V2 = window.V2;
  var KEY = { id: 'dcpos-v2-station-id', store: 'dcpos-v2-store' };
  var S = null, P = null, remote = null, tab = 'home', pick = { cust: null, q: '' }, lastSync = 0, syncing = false, syncErr = '';

  /* @storage — this tablet's own browser storage */
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  /* @render — makes any text safe to put on screen */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /* @render */
  function jsArg(s) { s = String(s == null ? '' : s); return /^[\w .,:|@#\/+-]*$/.test(s) ? "'" + s + "'" : esc(JSON.stringify(s)); }
  /* @money @render — cents shown as dollars */
  function money(c) { c = Number(c) || 0; return (c < 0 ? '-' : '') + '$' + (Math.abs(c) / 100).toFixed(2); }
  /* @money @input — what a clerk typed as dollars, read into whole cents */
  function toCents(v) { var s = String(v == null ? '' : v).replace(/[^0-9.]/g, ''); if (!s) return NaN; var n = Number(s); return Number.isFinite(n) ? Math.round(n * 100) : NaN; }
  /* @fact — a fresh id for a new record */
  function uid(p) { return p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  /* @store @station — which store this tablet belongs to */
  function store() { return ls(KEY.store) || '1'; }
  /* @store @owner — is this tablet */
  function allStores() { return ls('dcpos-v2-allstores') === '1'; }
  /* @store */
  function storeName(s) { var bk = storeBook(), st = bk && bk.stores ? bk.stores[String(s)] : null; return (st && st.name) || ('Store ' + s); }
  /* @store @fold — the price book as logFold follows it */
  function storeBook() { return logFold('pricebook'); }
  /* @clock — midnight today on this tablet's clock */
  function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
  /* @startup @deploy */
  function pageBuild() { try { var m = document.querySelector('meta[name="dcpos-build"]'); return (m && m.getAttribute('content')) || ''; } catch (e) { return ''; } }
  try { if (window.V2 && !V2.build) V2.build = pageBuild(); } catch (e) {}
  /* @clock — a date written YYYY-MM-DD on the tablet's own calendar */
  function isoDate(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  /* @render @clock — a moment shown short for the screen */
  function when(ms) { return ms ? new Date(ms).toLocaleString([], { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'; }
  /* @render @keyboard */
  function toast(msg, bad) { toast.gun = false; var t = document.getElementById('toast'); t.textContent = msg; t.className = 'toast show' + (bad ? ' err' : ''); t.title = 'tap to dismiss'; t.onclick = toastClear; clearTimeout(toast.t); toast.t = setTimeout(toastClear, 60000); }
  /* @render — the message goes */
  function toastClear() { var t = document.getElementById('toast'); if (t) t.className = 'toast'; clearTimeout(toast.t); }
  /* @render — a refusal a tag gun's scan caused */
  function toastGun(msg) { toast(msg, true); toast.gun = true; }
  document.addEventListener('keydown', function () { var t = document.getElementById('toast'), g = toast.gun, e0 = arguments[0]; toast.gun = false; if (g && e0 && e0.key === 'Enter') return; if (t && /\bshow\b/.test(t.className)) toastClear(); }, true);
  /* @fact @employee — records one fact on this tablet under the person whose PIN authorised it */
  function rec(type, key, payload, actor) { if (typeof qsDrawing !== 'undefined' && qsDrawing) return false;     var ok = V2.record.put(S, type, key, payload, actor || (op && op.tab === tab ? op.empId : null), function (m) { toast(m, true); }); if (ok) { try { pathSaved(type, payload); } catch (e) {} } return ok; }
  /* @fact @sync @employee — a kit's onSave */
  function saveAs(who, o) {
    return function (facts) { return V2.record.saver(rec, syncNow, who, o)(facts); };
  }
  /* @fold @archive — every figure the screens read */
  function views() {
    var f = S ? S.log.all() : [], of = V2.orders.fold(f);
    return { money: V2.money.working(V2.money.fold(f), of), orders: of.working, customers: V2.customers.fold(f).customers, clock: V2.timeclock.fold(f), pricebook: V2.pricebook.fold(f), garments: V2.garments.fold(f), staff: V2.employees.fold(f),
      cards: V2.cards.fold(f) };   /* @card — the saved cards' public faces */
  }

  var viewsFresh = views;
  var TABLET_FOLLOW = { lazy: true, keep: 2 };
  var VW = V2.views.make({ V2: V2, log: function () { return S ? S.log : null; }, follow: TABLET_FOLLOW, checkOn: function () { return ls('dcpos-v2-freeze-views') === '1'; }, say: function (w) { try { console.error(w); } catch (e) {} try { errK().errNote('error', w, 'screen check', null, null, ''); } catch (e) {} }, setTimeout: typeof setTimeout === 'function' ? setTimeout : null, clearTimeout: typeof clearTimeout === 'function' ? clearTimeout : null });
  /* @render @fold — views() once per new fact */
  views = VW.memo(function viewsOnce() {
    return { money: V2.money.working(foldOnce('money'), foldOnce('orders')), orders: foldOnce('orders').working, customers: foldOnce('customers').customers, clock: foldOnce('timeclock'), pricebook: foldOnce('pricebook'), garments: foldOnce('garments'), staff: foldOnce('employees'), cards: foldOnce('cards') };
  });
  V2.money.cashRule(function () { try { return views().pricebook.cashRound; } catch (e) { return null; } });
  /* @render @fold — one aggregate's answer over this tablet's whole log */
  function logFold(name) { return VW.logFold(name); }
  /* @fold — one aggregate's answer over the whole log, worked out once per new fact */
  function foldOnce(name) { return VW.foldOnce(name); }
  /* @proof @error — the screen check's differences said once each, after the memo holds the answer */
  function checkSay() { VW.checkSay(); }
  /* @render — a fold's answer with its own top-level lists */
  function freshTop(o) { return V2.views.freshTop(o); }
  var viewsAllMemo = { log: null, n: -1, v: null };
  /* @render @fold @archive — the archive step */
  function viewsAll() {
    var lg = S ? S.log : null, n = lg ? lg.size() : 0;
    if (!viewsAllMemo.v || viewsAllMemo.log !== lg || viewsAllMemo.n !== n) { viewsAllMemo = { log: lg, n: n, v: Object.assign({}, views(), { orders: foldOnce('orders').orders, money: foldOnce('money') }) }; checkSay(); }
    return freshTop(viewsAllMemo.v);
  }
  /* @render @fold @archive — a screen's views with every order and the whole money */
  function withAll(v) { var a = viewsAll(); return Object.assign({}, v, { orders: a.orders, money: a.money }); }

  var op = null;
  var TILE_PIN = { search: 'Search', quote: 'Quote', checklist: 'Checklist', messages: 'Messages', owed: 'Money owed', customers: 'Customers', detail: 'Detail', assemble: 'Assemble', rack: 'Rack', route: 'Route' };
  TILE_PIN.drawer = 'Drawer'; var TILE_NEED = { drawer: 'drawer' };
  /* @nav @screen — leaving a screen tidies what it held */
  function leaveTab(t) { if (tab === 'qlook') qsDrop(); if (det && t !== 'detail') { detSaveOnLeave(); detPutAway(); }         if (window.__cardRun && t !== tab) { try { cardRunK().closeModal(); } catch (e) {} }     mlView = null; quoteLeave(t); if (tab === 'admin' && t !== 'admin') admLock(); if (tab === 'rack' && t !== 'rack') { rk.pick = null; if (truckOn()) { ls('dcpos-v2-ontruck', null); ls('dcpos-v2-ontruck-off', String(Date.now())); toast('🚚 ON-TRUCK turned off — you left the Rack screen. Scans go to SHELVES again.'); } }     if (tab === 'messages' && t !== 'messages') sh.arm = null;     if (tab === 'assemble' && t !== 'assemble') asmFlushTexts(true); if (tab === 'route' && t !== 'route') { rd.q = ''; rd.form = null; } }    
  /* @nav @permission — a tab opens */
  function openTab(t) {
    if (det && tab === 'qlook' && t !== tab) { qsDrop(); render(); }
    if (det && t !== tab && !detSaveOnLeave()) { if (tab !== 'detail') detBack(); return; }
    if (t !== tab) trail('home-tile', t);
    if (t === tab) { if (t === 'messages' && mlView) { mlView = null; render(); } return; }
    if (!TILE_PIN[t]) { leaveTab(t); op = null; tab = t; render(); return; }
    pinAsk({ title: tileName(t) + ' — your PIN', sub: 'What you do here is written down under your name.', ok: 'Open ' + tileName(t), gate: TILE_PIN[t].toLowerCase() + ' screen', need: TILE_NEED[t],
      go: function tileGo(emp) { if (tileGate(t, emp, function () { tileGo(emp); })) return;
        if (t === 'owed' && !(V2.staff.can(emp, 'reports', views().staff.rolePerms) || V2.staff.can(emp, 'customers', views().staff.rolePerms))) { toast('🔒 Managers/owners only', true); return; }
        keysKit().opBegan(emp.id, t, ls(ROUTE_PHONE_KEY) === '1');
        leaveTab(t); op = { empId: emp.id, tab: t }; tileFresh(t); if (t === 'search') { window.__searchOther = false; srch.hsl = null; } if (t === 'owed') owed = { scope: 'all', collect: null, view: owedDoorTake(), mode: null }; tab = t; render(); tileFocus(t); } });
  }
  /* @detail @nav */
  function detPutAway() { var o = det && !det.fresh ? detOrder(views()) : null; if (o && !V2.detailedit.canEdit(o) && JSON.stringify([det.draft.lines, det.draft.orderUpcharges]) !== det.open) { window.closeModal(); detKeep(); det = null; } }
  /* @detail @nav @permission */
  function detBack() {
    window.closeModal(); var o = orderById(views(), det.orderId);
    pinAsk({ title: '👕 ' + (o ? o.number : 'A ticket') + ' is still open on Detail', sub: 'Something on it is not finished. Your PIN goes back to it: finish it, or tap Discard my changes.', ok: 'Open Detail', gate: 'detail screen',
      go: function detBackGo(emp) { if (tileGate('detail', emp, function () { detBackGo(emp); })) return; leaveTab('detail'); op = { empId: emp.id, tab: 'detail' }; tab = 'detail'; render(); } });
  }
  /* @nav @screen — the name a PIN box gives the screen */
  function tileName(t) { var d = null; try { d = keysKit().doorAsked(t); } catch (e) {} return d ? d.icon + ' ' + d.label : TILE_PIN[t]; }
  /* @nav @screen @customer — a PIN that opens Customers, Search or Detail opens it CLEAN */
  function tileFresh(t) {
    if (t === 'customers') { pick.cust = null; pick.q = ''; pick.order = null; pick.pre = null; pick.both = false; }
    if (t === 'search') srch.q = '';
    if (t === 'messages') { bd.view = null; bd.draft = { to: 'owner', with: [], text: '', files: [] }; bd.replyText = ''; bd.replyFiles = []; bd.arm = null; bd.who = ''; bd.fold = {}; sh.draft = { title: '', file: null, auto: false, sending: '' }; sh.arm = null; sh.gen++; sh.busy = 0; }
    if (t === 'detail') { inDet.q = ''; if (det && !det.fresh) { detSaveOnLeave(); if (det) { detKeep(); window.closeModal(); } det = null; } }
  }
  /* @nav @screen @input — after a real navigation the caret goes to the screen's search box */
  function tileFocus(t) {
    var id = { customers: 'q', search: 'sq', detail: 'indq' }[t]; if (!id) return;
    setTimeout(function () { if (tab !== t || pinQ || typing()) return; var fb = document.getElementById('formbox'); if (fb && fb.innerHTML) return;
      var el = document.getElementById(id); if (!el) return; try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }, 0);
  }
  /* @render @employee — the header's "Working */
  function renderWho() {
    var el = document.getElementById('who'); if (!el) return; var e = op && op.tab === tab && S ? V2.employees.emp(views().staff, op.empId) : null;
    var h = e ? '<span class="muted">Working:</span> <b>' + esc(e.name) + '</b> <button class="plain" data-act="op-done">Done</button>' : ''; if (el.innerHTML !== h) el.innerHTML = h;
  }
  var pinQ = null;
  /* @permission @screen — opens the PIN box for an action */
  function pinAsk(q) { if (keysStaySkip(q)) return; var pqWas = pinQ; pinQ = q; renderPin(); if (pqWas && pqWas !== q && typeof pqWas.cancel === 'function') pqWas.cancel();
    setTimeout(function () { var i = document.getElementById('pin-in'); if (i) i.focus(); }, 0); }
  /* @render @permission — draws the PIN box with its number pad, or clears it when nothing is asking */
  function renderPin() {
    var box = document.getElementById('pinbox'); if (!box) { box = document.createElement('div'); box.id = 'pinbox'; document.body.appendChild(box); }
    if (!pinQ) { box.innerHTML = ''; box.className = ''; return; }
    if (box.parentNode && box.parentNode.lastChild !== box) box.parentNode.appendChild(box);
    box.className = 'pin-back';
    box.innerHTML = '<form data-form="pin" class="card pin-card" role="dialog" aria-modal="true" aria-labelledby="pin-t"><h2 id="pin-t">' + esc(pinQ.title) + '</h2>' + (pinQ.sub ? '<p class="muted">' + esc(pinQ.sub) + '</p>' : '') +
      '<label>' + (pinQ.ownerOnly ? 'The owner\'s PIN' : 'Your PIN') + '<input id="pin-in" name="pin" type="password" inputmode="numeric" autocomplete="off" required></label>' + keysPad('pin-in') +
      '<div class="row" style="margin-top:12px"><button class="go">' + esc(pinQ.ok || 'OK') + '</button><button type="button" class="plain" data-act="pin-cancel">Cancel</button></div></form>';
  }
  /* @employee @render — a person's role written for a message */
  function roleLabel(e) { var r = e && e.role; return r ? r.charAt(0).toUpperCase() + r.slice(1) : '—'; }
  /* @permission @employee */
  var PIN_GUARD_KEY = 'dcpos.v2.pinGuard', pinGuardMem = null;
  /* @permission @employee */
  function pinGuard() { var g = null; try { g = JSON.parse(ls(PIN_GUARD_KEY) || 'null'); } catch (e) { g = null; } return (g && (!pinGuardMem || g.at >= pinGuardMem.at)) ? g : pinGuardMem; }
  /* @permission @employee */
  function pinLocked() { var left = V2.staff.pinLockLeft(pinGuard(), Date.now()); if (!left) return false; toast('🔒 Too many wrong PINs on this tablet — try again in ' + Math.ceil(left / 1000) + ' s', true); return true; }
  /* @permission @employee */
  function pinWrong(typed) {
    if (!V2.staff.pinText(typed)) return; var g = V2.staff.pinGuardWrong(pinGuard(), Date.now()); pinGuardMem = g; ls(PIN_GUARD_KEY, JSON.stringify(g));
    if (g.lockMs) toast('🔒 ' + g.n + ' wrong PINs on this tablet — PIN entry is locked for ' + Math.round(g.lockMs / 1000) + ' s', true);
  }
  var rehashWaiting = {};
  /* @employee @permission */
  function pinRehash(emp, typed) {
    if (!emp || !V2.staff.pinStale(emp.pin)) return; var was = emp.pin, pin = V2.staff.pinText(typed);
    V2.staff.pinRecord(pin).then(function (pr) {
      var write = function () { var cur = V2.employees.emp(views().staff, emp.id);
        if (cur && cur.active !== false && cur.pin && cur.pin.salt === was.salt && cur.pin.hash === was.hash) rec('employee.set', emp.id, { empId: emp.id, set: { pin: pr } }, emp.id); };
      var g = grantsHeld()[emp.id];
      if (g && Number(g.exp) > Date.now()) { write(); return; }
      rehashWaiting[emp.id] = write; grantAsk({ empId: emp.id, pin: pin });
    }, function () {});
  }
  var GRANT_KEY = 'dcpos.v2.pinGrants', grantMem = null, grantRenewing = {};
  /* @permission @hub — this tablet's grants by person */
  function grantsHeld() {
    if (!grantMem) { try { grantMem = JSON.parse(ls(GRANT_KEY) || '{}') || {}; } catch (e) { grantMem = {}; } }
    var t = Date.now(); Object.keys(grantMem).forEach(function (k) { var g = grantMem[k]; if (!g || !(Number(g.exp) + 2 * 3600000 > t)) delete grantMem[k]; }); return grantMem;
  }
  /* @permission @hub — a grant the hub gave, kept for its person */
  function grantKeep(g) { grantsHeld()[g.emp] = g; try { ls(GRANT_KEY, JSON.stringify(grantMem)); } catch (e) {} var w = typeof rehashWaiting === 'object' && rehashWaiting[g.emp]; if (w) { delete rehashWaiting[g.emp]; try { w(); } catch (e) {} } }
  var grantWait = {};
  /* @permission @hub — ask the hub */
  function grantAsk(body) {
    try {
      if (!S || !S.accessToken || typeof fetch !== 'function') return Promise.resolve(null); body.token = S.accessToken;
      var p = fetch('/v2/pin-grant', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.json(); })
        .then(function (j) { if (j && j.ok && j.grant) { grantKeep(j.grant); if (ownOwed() > 0) syncNow(); return j.grant; } return null; }).then(null, function () { return null; });
      if (body.empId) { var k = String(body.empId); grantWait[k] = p; p.then(function () { if (grantWait[k] === p) delete grantWait[k]; }); }
      return p;
    } catch (e) { return Promise.resolve(null); }
  }
  /* @permission @hub */
  function grantNow(empId) {
    var k = String(empId || ''), w = grantWait[k];
    return Promise.resolve(w || null).then(function () { var g = k ? grantsHeld()[k] : null; return g && Number(g.exp) > Date.now() ? g : null; }, function () { return null; });
  }
  var pin1093 = null, pass1093 = {};
  var PIN1093 = { 'text-new': 'Text a number that is not on file', 'text-many': 'More texts than one hour allows', 'email-new': 'E-mail an address that is not on file', 'email-many': 'More e-mails than one hour allows', reload: 'Reload every tablet', 'qb-connect': 'Connect QuickBooks' };
  /* @permission @hub */
  function pinRetry1093(j, path, body) {
    if (!j || !j.pin || !j.door1093 || !S || !S.accessToken) return Promise.resolve(j);
    var again = function (g) { return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({}, body, { token: S.accessToken, grant: g })) }).then(function (r) { return r.json(); }).then(null, function () { return body && body.tid ? Object.assign({}, j, { noAnswer: true }) : j; }); };
    var door = String(j.door1093);
    return grantNow(pass1093[door]).then(function (g0) {
      if (g0 && !j.passTried) return again(g0).then(function (j2) { return j2 && j2.pin && j2.door1093 && !j2.noAnswer ? pinRetry1093(Object.assign({}, j2, { passTried: true }), path, body) : j2; });
      return new Promise(function (res) {
        var w = { j: j, again: again, res: res };
        if (pin1093 && pinQ === pin1093.q) { pin1093.waiting.push(w); return; }
        var box = { waiting: [w] };
        var done = function (g, emp) { var ws = box.waiting; box.waiting = []; if (pin1093 === box) pin1093 = null; if (g && emp) pass1093[door] = emp.id;
          ws.forEach(function (x) { if (!g) x.res(x.j); else x.again(g).then(x.res); }); };
        box.q = { title: '🔒 ' + (PIN1093[door] || 'A PIN is needed'), sub: String(j.refused || j.error || '').slice(0, 300), ok: 'Continue', gate: 'PIN pass: ' + door,
          cancel: function () { done(null); }, go: function (emp) { grantNow(emp.id).then(function (g) { done(g || null, emp); }, function () { done(null); }); } };
        pin1093 = box; pinAsk(box.q);
        if (typeof document !== 'undefined' && document.getElementById) { var pb93 = document.getElementById('pinbox'); if (pb93 && pb93.parentNode) pb93.parentNode.appendChild(pb93); }
      });
    });
  }
  /* @permission @hub @sync — the grants one bundle carries */
  function grantsFor(events) {
    var out = null, all = grantsHeld(), t = Date.now();
    (events || []).forEach(function (e) {
      if (!e || !e.actor || !V2.staff.pinChecked(e.type, e.payload)) return; var g = all[e.actor]; if (!g) return; (out = out || {})[e.actor] = g;
      if (g.exp > t && g.exp - t < 10 * 60000 && !grantRenewing[e.actor]) { grantRenewing[e.actor] = true; setTimeout(function () { grantRenewing[e.actor] = false; }, 60000); grantAsk({ grant: g }); }
    });
    return out;
  }
  /* @permission @employee — the PIN box's check */
  function pinCheck(pin) {
    var q = pinQ; if (!q) return; var v = views();
    if (pinLocked()) { var i0 = document.getElementById('pin-in'); if (i0) { i0.value = ''; i0.focus(); } return; }
    V2.staff.empByPin(pin, v.staff.employees, { ownerOnly: !!q.ownerOnly }).then(function (emp) {
      if (pinQ !== q) return;
      if (emp) pinRehash(emp, pin);
      if (!emp) {
        rec('staff.refused', 'refused', { gate: String(q.gate).slice(0, 120), why: 'pin' });
        toast(q.ownerOnly ? '🔒 ' + (q.ownerMsg || 'An owner PIN is required') : 'PIN not recognized (or that login is disabled)', true);
        pinWrong(pin);
        var i = document.getElementById('pin-in'); if (i) { i.value = ''; i.focus(); } return;
      }
      if (q.roles && q.roles.indexOf(emp.role) < 0) { rec('staff.refused', 'refused', { gate: String(q.gate).slice(0, 120), why: 'not-allowed', empId: emp.id }, emp.id); toast('🔒 ' + (q.rolesMsg || 'Not allowed for ' + roleLabel(emp)), true); pinQ = null; renderPin(); return; }
      if ((q.need && !V2.staff.can(emp, q.need, v.staff.rolePerms)) || (q.needAny && !(emp.role === 'owner' || q.needAny.some(function (r) { return V2.staff.can(emp, r, v.staff.rolePerms); })))) {
        rec('staff.refused', 'refused', { gate: String(q.gate).slice(0, 120), why: 'not-allowed', empId: emp.id }, emp.id);
        toast('🔒 Not allowed for ' + roleLabel(emp) + ' — ask a manager or owner', true); pinQ = null; renderPin(); return;
      }
      grantAsk({ empId: emp.id, pin: V2.staff.pinText(pin) });
      pinQ = null; renderPin(); trail('pin', q.gate || 'signed in', { who: emp.name }); q.go(emp, views()); syncNow();
    }, function (e) { toast('The PIN could not be checked: ' + e.message, true); });
  }
  /* @employee — a person's name by id, or the id itself when nobody on file has it */
  function empName(v, id) { var e = V2.employees.emp(v.staff, id); return e ? e.name : id; }
  var TL = null;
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
/* @owner @bag @permission — inventory, supplies, and the owner's list of things to decide (src/app/05-stock-and-supplies.js) */
  /* @bag @drawer */
  window.drawerProdDo = function () { var k = prodKit(views(), closerNow()), r = k.drawerProdDo(); render(); return r; };
  /* @bag @permission */
  window.closeGroupAsk = window.recordDayOpenAsk = function () { toast('🎒 Bags close by themselves now — when the drawer closes here, or at night. To change a set: Admin → Production (merge, or move its day).'); };
  /* @bag @drawer @print */
  window.drawerProdAsk = function () { var k = prodKit(views(), closerNow()), today = isoDate(new Date());
    var waiting = Object.keys(k.pendingBatchCounters()).length > 0, closedToday = (k.DB.batches || []).some(function (b) { return b && b.closedAt && isoDate(new Date(b.closedAt)) === today; });
    if (!waiting && !closedToday) return; k.drawerProdDo(); render(); };
  var supOrder = {};
  var invState = { inv: null, invGroup: null };
  /* @inventory — the rack-count kit */
  function invKit(v) { var e = admEmp(v); var k = V2.inventory.kitFor(v, logFold('inventory_'), { store: Number(store()) || 1, inv: invState.inv, invGroup: invState.invGroup, window: window, can: function (r) { return admCan(v, r); }, empName: function () { return e ? e.name : ''; }, localStorage: window.localStorage,
    go: function () { invState.inv = k.state.inv; invState.invGroup = k.state.invGroup; adm.sub = 'inventory'; render(); setTimeout(function () { var s = document.getElementById('invscan'); if (s) s.focus(); }, 0); }, toast: function (m) { toast(m); }, backBar: function (t) { return '<h2>' + t + '</h2>'; },
    printText: function (text) { sendToPrinter({ text: text, rack: '', qr: '', store: Number(store()) || 1, copies: 1 }, true); },
    onSave: saveAs(function () { return e ? e.id : null; }) }); return k; }
  ['invSetGroup', 'invSetStore', 'invStart', 'invReset', 'invToggle', 'invScan', 'invFinish'].forEach(function (fn) { window[fn] = function () { var v = views(); if (!admEmp(v)) return; var k = invKit(v); return k[fn].apply(null, arguments); }; });
  /* @inventory @print @switch */
  window.invMissingText = function (m) { return invKit(views()).invMissingText(m); }; window.printText = function (t) { invKit(views()); window.__v1modal('<pre style="white-space:pre;font:13px/1.35 ui-monospace,monospace">' + esc(t) + '</pre><div class="row"><button class="plain" onclick="closeModal()">Close</button></div>'); };
  Object.defineProperty(window, 'state', { configurable: true, get: function () { return { inv: invState.inv }; } });
  /* @input */
  function askBox(o, cb) { keysKit().askText(o, cb); }
  /* @supplies — the supplies kit */
  function supKit(v) { var e = admEmp(v); return V2.supplies.kitFor(logFold('supplies_'), { store: Number(store()) || 1, orderState: supOrder, window: window, document: document, can: function (r) { return admCan(v, r); }, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); }, go: function () { render(); },
    empName: function () { return e ? e.name : ''; }, wsName: function () { return S.id; }, val: function (id) { var el = document.getElementById(id); return el ? String(el.value || '') : ''; }, askText: askBox, confirm: function (m) { return window.confirm(m); },
    smsSend: function (to, body, kind) { textOut(kind || 'supply-order', 'supplier', { sent: true, to: String(to || '').replace(/\D/g, '').slice(-10), body: body }, [], function (st, why) { supOwnerCopy(to, body, kind, st, why, e ? e.name : ''); if (st === 'waiting') toast('📶 No internet — the text to the supplier goes by itself once this tablet is back online; the order is kept on file'); else if (st !== 'sent') toast(st === 'off' ? 'Texting is switched off on the hub — the order is kept on file here; text it once texting is back on' : 'The text did not go: ' + (why || st) + ' — the order is kept on file', true); }); },
    onSave: saveAs(function () { return e ? e.id : null; }) }); }
  /* @supplies @email */
  /* @supplies @email @error — a supply order's owner copy that did not go, reported */
  function supCopyNote(x) { try { errK().errNote('error', 'The owner e-mail copy of a supply order did not go: ' + String((x && x.message) || x || 'no answer').slice(0, 200), 'supOwnerCopy', null, null, ''); } catch (e) {} }
  /* @supplies @email — the supply order */
  function supOwnerCopy(to, body, kind, st, why, who) {
    var first = String(body || '').split('\n')[0].replace(/^Supply order for /, '').replace(/:$/, '').trim(), num = String(to || '').replace(/\D/g, '').slice(-10);
    var how = st === 'sent' ? 'Texted to ' : st === 'queued' || st === 'held' ? 'Waiting to text (quiet hours) to ' : st === 'waiting' ? 'Waiting for the internet (it goes once the tablet is back online) to ' : 'NOT texted (' + (st === 'off' ? 'texting is switched off on the hub' : (why || st || 'no answer')) + ') to ';
    var text = String(body || '') + '\n\n' + how + (num.length === 10 ? '(' + num.slice(0, 3) + ') ' + num.slice(3, 6) + '-' + num.slice(6) : num) + (who ? ' · by ' + who : '') + ' · ' + (S && S.id ? S.id : '') + (kind === 'supply-order-copy' ? ' · a copy of an earlier order, re-sent' : '');
    try { fetch('/v2/email', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, toOwner: true, subject: V2.shop.SHORT + ' supply order' + (kind === 'supply-order-copy' ? ' (copy re-sent)' : '') + (first ? ' — ' + first : ''), text: text }) })
      .then(function (r) { return r.json(); }).then(function (j) { if (!j || !j.ok) supCopyNote(j && (j.error || (j.off ? 'e-mail is switched off on the hub' : ''))); }, function (x) { supCopyNote(x); }); } catch (x) { supCopyNote(x); }
  }
  ['supMove', 'supAddItem', 'supRenameItem', 'supRemoveItem', 'supRestoreItem', 'supSetPar', 'supBump', 'supSetSupplier', 'supSetPhone', 'supAddSupplier', 'supRenameSupplier', 'supRetireSupplier', 'supClear', 'textSupplyOrder', 'supplyOrderResend', 'supplyOrderView', 'supplyOrderSend'].forEach(function (fn) {
    window[fn] = function () { var v = views(); if (!admEmp(v)) return; var k = supKit(v); if (fn === 'supClear') { Object.keys(supOrder).forEach(function (x) { delete supOrder[x]; }); render(); return; } return k[fn].apply(null, arguments); }; });
  /* @render — one small figure with its label on a Home card */
  function stat(label, value) { return '<div><div class="muted">' + esc(label) + '</div><div class="big num">' + esc(value) + '</div></div>'; }
  /* @owner @permission @money — the requests waiting on the owner, the kinds `show` names */
  function ownerQueue(v, show) {
    show = show || {}; var pd = show.discount ? V2.discountvoid.pendingDiscounts(v.orders) : [], pv = show.void ? V2.discountvoid.pendingVoids(v.orders) : [], pr = show.refund ? V2.refund.pendingRefunds(v.orders) : [];
    var px = show && show.discount && V2.discountvoid.pendingRedos ? V2.discountvoid.pendingRedos(v.orders) : [];
    if (!pd.length && !pv.length && !pr.length && !px.length) return '';
    var cust = {}; v.customers.forEach(function (c) { cust[c.id] = c; });
    var row = function (o, what, ok, no) { return '<div class="item"><span><b class="num">' + esc(o.number) + '</b> ' + esc(custName(cust[o.custId])) + '<br><span class="muted">' + what + '</span></span>' +
      '<span class="row" style="flex-wrap:nowrap"><button class="go" data-act="' + ok + '" data-id="' + esc(o.id) + '">Approve</button><button class="plain" data-act="' + no + '" data-id="' + esc(o.id) + '">Decline</button></span></div>'; };
    return '<div class="card queue"><h2>' + (pv.length || pr.length || px.length ? 'Waiting on the owner' : '🎟 Discount requests waiting on an owner') + ' (' + (pd.length + pv.length + pr.length + px.length) + ')</h2><div class="list">' +
      px.map(function (o) { var r = o.redoReq; return row(o, '🔁 Redo — the whole order, no charge (now ' + money(o.total || 0) + ') · ' + esc(r.reason) + ' · asked by ' + esc(r.by) + ' · ' + when(r.at), 'q-xok', 'q-xno'); }).join('') +
      pr.map(function (o) { var r = o.refundReq; return row(o, '↩ Refund ' + money(r.cents) + ' (' + (r.mode === 'items' ? (r.itemCount || r.lineIds.length) + ' item' + ((r.itemCount || r.lineIds.length) !== 1 ? 's' : '') : 'whole order') + ') · ' + esc(r.reason) + ' · asked by ' + esc(r.by) + ' · ' + when(r.at), 'q-rok', 'q-rno'); }).join('') +
      pd.map(function (o) { var r = o.discountReq; return row(o, 'Discount ' + esc(V2.discountvoid.discountLabel(r, dollars)) + (r.reason && r.reason !== 'Discount' ? ' · ' + esc(r.reason) : '') + ' · asked by ' + esc(r.by) + ' · ' + when(r.at), 'q-dok', 'q-dno'); }).join('') +
      pv.map(function (o) { var r = o.voidReq; return row(o, 'Void · ' + money(o.total) + ' · ' + esc(r.reason) + ' · asked by ' + esc(r.by) + ' · ' + when(r.at), 'q-vok', 'q-vno'); }).join('') + '</div></div>';
  }
  /* @money @refund @owner — an approved refund completed at the counter by PIN */
  function refundStep(act, id) {
    var v = views(), o = orderById(v, id), r = o && o.refundReq; if (!r) return;
    if (act === 'rf-complete') {
      if (r.status !== 'approved') { toast('This refund is not approved (or already done)', true); render(); return; }
      var rp = (r.payId && (v.money.payments || []).filter(function (p) { return p.id === r.payId && !p.voided; })[0]) || refundPay(v, o); if (!rp) { toast('Original payment not found', true); return; }
      var amt = Math.min(r.cents, V2.refund.orderBack(v.money.payments, rp, o.id, v.orders  ).cents);   if (!(amt > 0)) { toast('Nothing left to refund on ' + o.number, true); return; }
      pinAsk({ title: 'Complete the refund — ' + o.number, sub: money(amt) + ' back to the original ' + (rp.method === 'card' ? 'card ····' + ((rp.cp && rp.cp.last4) || '????') : rp.method) + ' — approved by ' + (r.decidedBy || 'the owner') + '.', ok: '↩ Refund ' + money(amt), gate: 'complete refund ' + o.number,
        go: function (emp) { refundMoneyGo(o, rp, amt, r.reason, emp, function (cp) { var pp = { orderId: o.id, reqId: r.reqId, cents: amt, by: String(emp.name || '—').slice(0, 80), byId: emp.id }; if (cp && cp.retref) pp.txn = cp.retref; if (rec('order.refundPaid', o.id, pp, emp.id)) toast('↩ Refunded ' + money(amt) + ' — now choose what happens to ' + o.number); render(); syncNow(); }); } });
      return;
    }
    if (r.status !== 'completed') { toast('Finish the refund first', true); render(); return; }
    var disp = act === 'rf-void' ? 'void' : act === 'rf-redo' ? 'redo' : 'keep';
    pinAsk({ ownerOnly: !!r.direct, ownerMsg: 'The owner\'s own refund — the owner decides what happens to the order', title: (disp === 'void' ? '⛔ Void ' : disp === 'redo' ? '🔁 Redo ' : 'Keep ') + o.number,     sub: disp === 'void' ? 'The order is cancelled and kept for the record.' : disp === 'redo' ? 'The same items go back into the work as a brand-new no-charge order.' : 'The refund is recorded; the order stays as it is.', ok: disp === 'void' ? 'Void it' : disp === 'redo' ? 'Make the redo' : 'Leave it', gate: 'refund ' + disp + ' ' + o.number,
      go: function (emp, v2) { var o2 = orderById(v2, id); if (!o2 || !o2.refundReq || o2.refundReq.status !== 'completed') { toast('Already done'); render(); return; }
        var by = String(emp.name || '—').slice(0, 80), ok = rec('order.refundDone', id, { orderId: id, reqId: o2.refundReq.reqId, disposition: disp, by: by, byId: emp.id }, emp.id); if (!ok) return;
        if (disp === 'void' && !o2.voided) {
          var kk = V2.ar.kitFor(v2.pricebook, v2.orders, v2.customers, v2.money, logFold('till'), logFold('collections'), {}), cl = V2.ar.clearOrderPlan(kk, id, { by: by, at: Date.now() });
          cl.facts.forEach(function (f) { rec(f.type, f.key, f.payload, emp.id); });
          if (rec('order.voided', id, { orderId: id, reason: ('refunded — ' + o2.refundReq.reason).slice(0, 200), afterPickup: o2.status === 'pickedup', value: o2.refundReq.cents }, emp.id)) toast('⛔ ' + o2.number + ' refunded & voided');
        } else if (disp === 'redo') {
          var pd = null; try { pd = V2.quick.kitFor(v2.pricebook, v2.customers, { store: Number(o2.store) || 1 }).promiseDefault(Number(o2.store) || 1); } catch (e) { pd = null; }
          var fx = V2.refund.redoPlan(o2, { newId: uid('o'), number: nextNumber(v2), promise: pd, reason: o2.refundReq.reason, rate: taxRate(v2, o2.store) });
          if (fx.every(function (f) { return rec(f.type, f.key, f.payload, emp.id); })) toast('🔁 ' + fx[0].payload.number + ' created — no charge, back in the workflow');
        } else toast('↩ Refund recorded — order kept');
        render(); syncNow(); } });
  }
  /* @owner @detail @price */
  function redoDecide(ok, id) {
    var o = orderById(views(), id), r = o && o.redoReq; if (!r || r.status !== 'pending') { toast('Already decided'); render(); return; }
    pinAsk({ title: (ok ? 'Approve Redo — ' : 'Decline Redo — ') + o.number, sub: 'The whole order, no charge (now ' + money(o.total || 0) + ') · ' + r.reason + ' · asked by ' + r.by, ok: ok ? '🔁 Approve the Redo' : 'Decline', ownerOnly: true, ownerMsg: 'An owner PIN is required to ' + (ok ? 'approve' : 'decline') + ' a Redo', gate: 'owner gate — REDO ' + (ok ? 'APPROVAL ' : 'DECLINE ') + o.number,
      go: function (owner, v2) {
        var o2 = orderById(v2, id), q2 = o2 && o2.redoReq; if (!q2 || q2.status !== 'pending') { toast('Already decided'); render(); return; }
        if (!ok) { if (rec('order.redoDecided', id, { orderId: id, status: 'declined', by: String(owner.name || '—').slice(0, 80), byId: owner.id }, owner.id)) toast('Declined — ' + o2.number + ' is charged as it was'); render(); return; }
        var q0 = Object.assign({}, o2, { redoReq: null }), no = V2.detailedit.redoAllNo(q0, paidOn(v2, o2)); if (no) { toast(no + ' — nothing approved; decline it, or settle that first', true); return; }
        if (!rec('order.redoDecided', id, { orderId: id, status: 'approved', by: String(owner.name || '—').slice(0, 80), byId: owner.id }, owner.id)) return;
        var v3 = views(), o3 = orderById(v3, id) || o2, said = '🔁 Redo approved — ' + o3.number + ' is no charge — ' + owner.name;
        if ((o3.lines || []).length) {
          var rate3 = taxRate(v3, o3.store); if (rate3 == null) { toast('⚠ The Redo is approved, but there is no sales tax for this store in the price book — open '+o3.number+' on Detail and save it', true); render(); return; }
          var d3 = V2.pricing.draftFromOrder(o3); V2.detailedit.redoAllApply(d3, o3.redoAll);
          var b3 = V2.pricing.repriceKeep(o3, d3, rate3);
          if (!rec('order.detailed', id, Object.assign({ orderId: id }, b3.payload), owner.id)) { toast('⚠ The Redo is approved, but the $0.00 price did not save — open ' + o3.number + ' on Detail and save it', true); render(); return; }
          if (det && det.orderId === id) { ls(detKey(id), null); det = null; if (tab === 'detail') tab = 'home'; }
        }
        toast(said); render();
      } });
  }
  /* @owner @permission @refund — the owner decides a waiting refund, discount or void request with a fresh owner PIN */
  function queueAct(act, id) {
    var o = orderById(views(), id); if (!o) return;
    if (act === 'q-rok' || act === 'q-rno') {
      var rok = act === 'q-rok', rq = o.refundReq; if (!rq || rq.status !== 'pending') { toast('Already decided'); render(); return; }
      pinAsk({ title: (rok ? 'Approve refund — ' : 'Decline refund — ') + o.number, sub: money(rq.cents) + ' · requested by ' + rq.by + ' — ' + rq.reason, ok: rok ? '✓ Approve refund' : '✕ Decline', ownerOnly: true, ownerMsg: 'An owner PIN is required to ' + (rok ? 'approve' : 'decline') + ' a refund', gate: 'owner gate — REFUND ' + (rok ? 'APPROVAL ' : 'DECLINE ') + o.number,
        go: function (owner, v2) { var o2 = orderById(v2, id), q2 = o2 && o2.refundReq; if (!q2 || q2.status !== 'pending') { toast('Already decided'); render(); return; }
          if (rec('order.refundDecided', id, { orderId: id, reqId: q2.reqId, status: rok ? 'approved' : 'declined', by: owner.name.slice(0, 80), byId: owner.id }, owner.id)) toast(rok ? '✓ Approved — staff can now complete ' + o2.number : 'Declined — ' + o2.number); render(); } });
      return;
    }
    if (act === 'q-xok' || act === 'q-xno') { redoDecide(act === 'q-xok', id); return; }
    var disc = act === 'q-dok' || act === 'q-dno', ok = act === 'q-dok' || act === 'q-vok', r = disc ? o.discountReq : o.voidReq; if (!r) return;
    pinAsk({ title: (ok ? 'Approve ' : 'Decline ') + (disc ? 'discount' : 'void') + ' — ' + o.number, sub: (disc ? V2.discountvoid.discountLabel(r, dollars) : 'Void ' + money(o.total)) + ' · ' + r.reason + ' · asked by ' + r.by,
      ok: ok ? (disc ? 'Approve discount' : 'Confirm void') : 'Decline', ownerOnly: true, ownerMsg: 'An owner PIN is required to ' + (ok ? 'approve' : 'decline') + ' a ' + (disc ? 'discount' : 'void'),
      gate: 'owner gate — ' + (disc ? 'DISCOUNT' : 'VOID') + (ok ? ' APPROVAL ' : ' DECLINE ') + o.number,
      go: function (owner, v) {
        var o2 = orderById(v, id), q = o2 && (disc ? o2.discountReq : o2.voidReq); if (!q || q.status !== 'pending') { toast('Already decided'); render(); return; }
        var decided = { orderId: id, status: ok ? 'approved' : 'declined', by: owner.name.slice(0, 80), byId: owner.id };
        if (!ok) { if (rec(disc ? 'order.discountDecided' : 'order.voidDecided', id, decided, owner.id)) toast('Declined — ' + o2.number + (disc ? '' : ' stays active')); render(); return; }
        if (disc) {
          if (o2.voided || o2.status === 'pickedup') { toast('That order is already closed — can\'t discount it now. Decline clears the request (it takes nothing off the ticket)', true); return; }
          var rate = taxRate(v, o2.store); if (rate == null) { toast('No sales tax for this store in the price book yet', true); return; }
          var draft = V2.pricing.draftFromOrder(o2), why = V2.discountvoid.discountCheck(draft, q.amt, q.isPct);
          if (why) { toast(why + ' — the request stays waiting', true); return; }
          var b = V2.pricing.repriceKeep(o2, V2.discountvoid.applyDiscount(draft, q.amt, q.isPct, q.reason, v.pricebook), rate);
          if (rec('order.detailed', id, Object.assign({ orderId: id }, b.payload), owner.id) && rec('order.discountDecided', id, decided, owner.id)) { toast('🎟 Discount approved on ' + o2.number + ' — now ' + money(b.priced.totalCents)); }
        } else if (o2.voided || o2.status === 'pickedup') { if (rec('order.voidDecided', id, decided, owner.id)) toast('Void request cleared — ' + o2.number + ' is already ' + (o2.voided ? 'voided' : 'picked up')); }
        else {
          var bad = V2.discountvoid.voidCheck(o2, paidOn(v, o2));
          if (bad) { toast(bad === 'Refund the money first' ? '💵 Money landed on ' + o2.number + ' after the request — refund it first; the request stays pending' : bad, true); return; }
          if (rec('order.voided', id, { orderId: id, reason: ('approved: ' + q.reason).slice(0, 200) }, owner.id) && rec('order.voidDecided', id, decided, owner.id)) toast('⛔ ' + o2.number + ' voided');
        }
        render();
      } });
  }

  var clk = null;
/* @timeclock @employee @permission — the time clock and a person's own page: shifts, breaks, corrections (src/app/06-time-clock.js) */
  /* @timeclock @employee — who the Clock screen is talking to */
  function clkWho(v) { if (!clk || Date.now() - clk.at > 60000) { clk = null; return null; } return V2.employees.emp(v.staff, clk.empId); }
  /* @timeclock @render — a length of time shown as hours with two decimals, e.g */
  function hrsOf(ms) { return (Math.round(ms / 36000) / 100).toFixed(2) + 'h'; }
  /* @timeclock @fold — who is on the clock now */
  function openShifts(v) {
    var open = {}, o2 = v.clock.open || {}; Object.keys(o2).forEach(function (emp) { open[emp] = { in: o2[emp].in, v2: o2[emp].id }; });
    logFold('punches').rows.forEach(function (r) { if (!r.out && !r.voided && !open[r.empId]) open[r.empId] = { in: r.in, v1: r.rowId }; });
    return open;
  }
  /* @timeclock @payroll — the changes to one person's time still waiting on their own PIN sign-off */
  function pendingAcks(v, empId) { return V2.payroll.kitFor(v.staff, v.clock, logFold('punches'), null, null).pendingTimeAcks(empId); }
  /* @timeclock @employee — the staff-time kit */
  function staffKit(v, ctx) { return V2.stafftime.kitFor(v.staff, v.clock, logFold('punches'), Object.assign({ openClock: function (id) { return openShifts(views())[id] || null; }, toast: function (m) { toast(m); },
    modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, document: document }, ctx || {})); }
  /* @permission @timeclock @audit */
  function tileGate(t, emp, then) {
    var sent = false;
    staffKit(views(), { emp: emp, timeAckGate: function (empId) { sent = true; leaveTab('clock'); op = null; tab = 'clock'; clk = { empId: empId, at: Date.now(), gate: true, then: then }; render(); },
      logEvent: function (type, detail) { if (type === 'Signed in') { rec('staff.signedIn', 'signin', { gate: String(detail || '').slice(0, 120) }, emp.id); bdHereNote(emp.id); } } }).doLogin(TILE_PIN[t] || (t ? t.charAt(0).toUpperCase() + t.slice(1) : '?'));
    return sent;
  }
  /* @timeclock @admin — from Admin, one person's changed time entries opened for them to sign with their own PIN */
  window.reviewTimeChanges = function (empId) { var v = views(); if (!admEmp(v)) return; staffKit(v, { me: adm.emp }).reviewTimeChanges(empId); };
  /* @timeclock @permission */
  window.signTimeChanges = function (empId) {
    var v = views(), e = V2.employees.emp(v.staff, empId), el = document.getElementById('tackpin'), typed = V2.staff.pinText(el ? el.value : ''); if (!admEmp(v) || !e) return;
    if (!V2.staff.hasPin(e)) { toast('No PIN on file for ' + e.name, true); return; }
    if (pinLocked()) return;
    V2.staff.pinHash(typed, e.pin.salt, V2.staff.pinIter(e.pin)).then(function (hh) {
      staffKit(views(), { me: adm.emp, screen: tab, pinOf: function (id) { return id === empId ? e.pin.hash : null; }, val: function (id) { return id === 'tackpin' ? hh : ''; }, go: function () { render(); },
        onSave: saveAs(function () { return empId; }) }).signTimeChanges(empId);
      if (hh === e.pin.hash) pinRehash(e, typed); else pinWrong(typed);
    }, function (er) { toast('The PIN could not be checked: ' + er.message, true); });
  };
  /* @timeclock @render @screen — the Clock screen */
  function renderClock() {
    var v = views(), open = openShifts(v), who = clkWho(v), on = who ? open[who.id] : null, since = function (s) { return s && s.in; };
    var rows = Object.keys(open).sort().map(function (emp) { var s = open[emp]; return '<tr><td>' + esc(empName(v, emp)) + '</td><td class="num">' + when(since(s)) + '</td><td class="num">' + hrsOf(Date.now() - (since(s) || Date.now())) + '</td></tr>'; }).join('');
    var owed = (who && (!on || clk.gate)) ? pendingAcks(v, who.id) : [], k0 = owed.length ? V2.payroll.kitFor(v.staff, v.clock, logFold('punches'), null, null) : null;
    var me = !who ? '' : (on && !owed.length)
      ? '<div class="card clock-me"><h2>Bye for now, ' + esc(String(who.name).split(' ')[0]) + '</h2><p><span class="big num">' + hrsOf(Date.now() - (since(on) || Date.now())) + '</span> <span class="muted">this shift · on since ' + when(since(on)) + '</span></p><div class="row"><button class="go" data-act="clk-out">End my shift</button><button class="plain" data-act="clk-cancel">Not yet</button></div>' +
        '<div class="row" style="margin-top:8px"><button class="plain" data-act="clk-closeday" title="For the closing employee: checklist, then the drawer count, then every slip prints, then you are clocked out">🌙 Close the day &amp; clock out — checklist · drawer · slips</button></div></div>'
      : owed.length
      ? '<div class="card clock-me attn"><h2>Your timeclock has been changed</h2>' + (who.lang === 'es' ? '<p><b>Su reloj de horas fue corregido — revise el cambio y firme con su PIN antes de marcar entrada.</b></p>' : '') +
        '<p class="muted">Read the change' + (owed.length > 1 ? 's' : '') + ' below, then type <b>your PIN</b> to accept — this is required before you can clock in.</p>' +
        owed.map(function (a) { return '<div class="note" style="margin:8px 0">' + k0.timeAckSentence(a) + '<div class="muted" style="font-size:12px;margin-top:6px">changed by ' + esc(a.byName || '—') + ' · ' + when(a.at) + '</div></div>'; }).join('') +
        '<form data-form="clkack" class="row"><label>' + (who.lang === 'es' ? 'Su PIN / Your PIN' : 'Your PIN') + '<input id="clkack-pin" name="pin" type="password" inputmode="numeric" autocomplete="off" required></label>' + keysPad('clkack-pin') + '<button class="go">I have read this — accept &amp; clock in</button><button type="button" class="plain" data-act="clk-cancel">Not now (you stay clocked out)</button></form>' +
        '<p class="muted" style="margin-top:8px">Think it\'s wrong? Accept records that you SAW it, not that you agree — then talk to ' + V2.shop.OWNER + '.</p></div>'
      : '<div class="card clock-me"><h2>Welcome, ' + esc(String(who.name).split(' ')[0]) + '</h2><div class="row"><button class="go" data-act="clk-in">Start my shift</button><button class="plain" data-act="clk-cancel">Cancel</button></div></div>';
    var ehRows = Object.keys(open).sort(function (a, b) { return String(empName(v, a)).localeCompare(String(empName(v, b))); }).map(function (emp) { var s = open[emp];
      return '<div class="list-item eh-row"><div>🟢 <b>' + esc(empName(v, emp)) + '</b> <span class="muted">in at ' + new Date(since(s) || Date.now()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ' · ' + hrsOf(Date.now() - (since(s) || Date.now())) + ' this shift</span></div></div>'; }).join('');
    main(me + '<div class="card emp-hub"><h2 style="margin:0 0 4px">👤 Employee Hub</h2>' +
      '<div class="eh-clock" id="ehClock">' + ehClockNow().t + '</div><div class="eh-date muted" id="ehDate">' + ehClockNow().d + '</div>' +
      '<form data-form="clock"><label class="eh-pin-l">Enter your PIN<input id="clk-pin" name="pin" type="password" inputmode="numeric" autocomplete="off" required placeholder="PIN"></label>' + keysPad('clk-pin') +
      '<button class="go eh-punch">🕐 CLOCK IN / OUT</button></form>' +
      '<div class="row eh-two"><button class="plain" data-act="hub-me">📊 My hours &amp; pay</button><button class="plain" data-act="hub-rights">⚖ My rights</button></div>' +
      (v.staff.employees.length ? '' : '<p class="warn" style="margin:10px 0 0">No employees have reached this tablet yet.</p>') +
      '<div class="eh-on"><b>On the clock</b>' + (ehRows || '<p class="muted" style="margin:6px 0 0">Nobody is clocked in.</p>') + '</div></div>');
    ehClockTick();
    setTimeout(function () { var el = document.getElementById('clkack-pin') || document.getElementById('clk-pin'); if (el && document.activeElement !== el && !typing()) el.focus(); }, 0);
  }
  /* @timeclock @keyboard — on the Employee Hub a number typed with the cursor anywhere else goes into the PIN box */
  document.addEventListener('keydown', function (e) {
    if (tab !== 'clock' || e.ctrlKey || e.altKey || e.metaKey || !/^[0-9]$/.test(e.key)) return;
    var ae = document.activeElement; if (ae && ['INPUT', 'TEXTAREA', 'SELECT'].indexOf(ae.tagName) >= 0) return;
    if (document.querySelector('.cf-card, #modalRoot > *')) return;
    var el = document.getElementById('clkack-pin') || document.getElementById('clk-pin'); if (!el) return;
    e.preventDefault(); el.focus(); el.value = String(el.value || '') + e.key;
  });
  /* @timeclock @render */
  function ehClockNow() { var n = new Date(); return { t: n.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), d: n.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) }; }
  /* @timeclock @render */
  function ehClockTick() {
    if (window.__ehT) return;
    window.__ehT = setInterval(function () { var c = document.getElementById('ehClock'); if (!c) { clearInterval(window.__ehT); window.__ehT = null; return; } var x = ehClockNow(); c.textContent = x.t; var d = document.getElementById('ehDate'); if (d) d.textContent = x.d; }, 1000);
  }
  var hubEmp = null;
  var hubAt = 0;
  /* @employee @permission — whether this person opened My hours & pay with their own PIN in the last 15 minutes */
  function hubOwn(id) { return !!id && id === hubEmp && Date.now() - hubAt < 15 * 60000; }
  /* @employee @payroll */
  function myShifts(v, id) { return entriesOf(v, id, { start: 0, end: Infinity }); }
  /* @employee @timeclock — one person's time clock fix requests */
  function myFixes(id) { return logFold('timefix').list.filter(function (f) { return f.empId === id; }); }
  /* @employee @settings — the person's language, as the hub chooses it */
  function myLang(v, id) { var k = hubKit(v, V2.employees.emp(v.staff, id)); return k.ehLangFor(k.emp(id)); }
  /* @employee @render — under My hours & pay */
  function hubMoreHtml(v, id) { var W = V2.myhours.words(myLang(v, id)), n = myFixes(id).filter(function (f) { return f.status === 'pending'; }).length;
    return '<div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button class="go" onclick="empHistory(' + jsArg(id) + ')">' + esc(W.open) + '</button>' + (n ? '<span class="muted">⏱ ' + n + ' ' + esc(W.waiting) + '</span>' : '') + '</div>'; }
  /* @employee @render — the person's whole history */
  window.empHistory = function (id, sel) { var v = views(); if (!hubOwn(id)) { toast('Open My hours & pay with your PIN first', true); return; }
    window.__v1modal(V2.myhours.historyHTML(V2.employees.emp(v.staff, id), myShifts(v, id), myFixes(id), { lang: myLang(v, id), sel: sel == null ? null : Number(sel) })); };
  /* @employee @timeclock — the ask box for one shift */
  window.empFixAsk = function (id, sid) { var v = views(); if (!hubOwn(id)) { toast('Open My hours & pay with your PIN first', true); return; }
    var sh = sid ? myShifts(v, id).filter(function (x) { return x.id === sid; })[0] : null; if (sid && !V2.myhours.askable(sh, myFixes(id))) { toast(V2.myhours.words(myLang(v, id)).eWait, true); return; }
    window.__v1modal(V2.myhours.fixFormHTML(V2.employees.emp(v.staff, id), sh, { lang: myLang(v, id) })); };
  /* @employee @timeclock @fact — sends the ask as timefix.requested under the person's own name */
  window.empFixSend = function (id, sid) { var v = views(); if (!hubOwn(id)) { toast('Open My hours & pay with your PIN first', true); return; }
    var lang = myLang(v, id), W = V2.myhours.words(lang), sh = sid ? myShifts(v, id).filter(function (x) { return x.id === sid; })[0] : null; if (sid && !sh) { toast(W.eWait, true); return; }
    var val = function (k) { var el = document.getElementById(k); return el ? String(el.value || '') : ''; }, ni = fromLocal(val('tfIn')), no = fromLocal(val('tfOut')), why = val('tfWhy');
    var bad = V2.myhours.checkFix(sh, ni, no, why, myFixes(id), Date.now(), lang); if (bad) { toast(bad, true); return; }
    var rid = uid('tf'); if (!rec('timefix.requested', rid, V2.myhours.fixPayload(rid, id, sh, ni, no, why), id)) return;
    toast(W.sent); syncNow(); window.empHistory(id, V2.myhours.periodOf(ni).start); };
  /* @employee @print — one pay period as a page of its own, printed from the browser */
  window.empHistPrint = function (id, sel) { var v = views(); if (!hubOwn(id)) { toast('Open My hours & pay with your PIN first', true); return; }
    var w = window.open('', '_blank'); if (!w) { toast('The browser blocked the print window — allow pop-ups for this page', true); return; }
    w.document.write(V2.myhours.reportHTML(V2.employees.emp(v.staff, id), myShifts(v, id), myFixes(id), { lang: myLang(v, id), sel: Number(sel) })); w.document.close(); w.focus(); w.print(); };
  /* @employee @timeclock @payroll — the Employee Hub kit */
  function hubKit(v, who) { return V2.emphub.kitFor(v.staff, v.clock, logFold('punches'), logFold('timeoff'), { can: function (r) { return !!(who && V2.staff.can(who, r, v.staff.rolePerms)); }, empName: function () { return who ? who.name : ''; }, printText: function (t) { window.printText(t); }, homeStore: function () { return Number(store()) || 1; },
    verse: !(v.pricebook && v.pricebook.bibleVerse === false), minWage: (v.pricebook && v.pricebook.minWage) || null  , modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, val: function (id) { var el = document.getElementById(id); return el ? String(el.value || '') : ''; }, toast: function (m) { toast(m); }, localStorage: window.localStorage,
    empHub: function () { window.closeModal(); render(); }, go: function () { window.closeModal(); render(); }, window: window, document: document, logoHdr: function (w) { return V2.stores.logo('alt="' + V2.shop.NAME + '" style="max-width:' + (w || 150) + 'px;height:auto"'); }, onSave: saveAs(function () { return who && who.id; }) }); }
  window.DB = window.DB || { employees: [] }; window.openClock = window.openClock || function () { return null; };
  /* @timeclock @print — a person's own hours on a time slip */
  window.printTimeSlip = function () { var v = views(), k = hubKit(v, hubEmp ? V2.employees.emp(v.staff, hubEmp) : null), e = hubEmp ? k.emp(hubEmp) : null; if (!e) return; k.printTimeSlip(e, k.openClock(e.id)); };
  /* @timeclock @print @settings — a person's choice of a time slip at every clock-out */
  window.setPrintSlip = function (empId, on) { var v = views(); hubKit(v, hubEmp ? V2.employees.emp(v.staff, hubEmp) : null).setPrintSlip(hubEmp || empId, on); };
  /* @employee @docs — the employee rights sheet in the chosen language */
  window.empRights = function (lang) { var v = views(); hubKit(v, hubEmp ? V2.employees.emp(v.staff, hubEmp) : null).empRights(lang); };
  /* @employee @timeclock — opens a person's time-off request box */
  window.empTimeOffModal = function (id) { var v = views(); hubKit(v, V2.employees.emp(v.staff, id)).empTimeOffModal(id); };
  /* @employee @timeclock — saves a time-off request */
  window.empTimeOffSave = function (id) { var v = views(); if (id !== hubEmp) { toast('Open My hours & pay with your PIN first', true); return; } hubKit(v, V2.employees.emp(v.staff, id)).empTimeOffSave(id); };
  /* @employee @permission — a manager or the owner approves or denies a time-off request with a PIN holding the employees right */
  window.timeOffDecide = function (id, ok) { pinAsk({ title: (ok ? 'Approve' : 'Deny') + ' time off', sub: 'A manager or the owner decides.', ok: ok ? '✅ Approve' : '✖ Deny', need: 'employees', gate: 'time off ' + id, go: function (emp, v) { hubKit(v, emp).timeOffDecide(id, ok); render(); } }); };
  /* @checklist @drawer @timeclock */
  function cdKit(v, who) {
    var ckF = logFold('checklist'), ck = V2.checklistKit.kitFor(ckF, v.staff, v.pricebook, { store: store(), empId: who && who.id, window: window });
    var stores = Object.keys(v.pricebook.stores || {}).map(function (k) { return V2.admin.v1Store(v.pricebook.stores[k]); });
    return V2.closeday.kitFor(ckF, ck, v.staff, stores, { window: window, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); },
      go: function (t) { clk = null; leaveTab(t); tab = t; render(); }, empName: function () { return who ? who.name : ''; }, homeStore: function () { return Number(store()) || 1; },
      getOpenDrawer: function () { return views().money.drawers.filter(function (d) { return d.open && String(d.store) === String(store()); })[0] || null; },
      drawerProdDo: function () { window.drawerProdDo(); }, openClock: function (id) { return openShifts(views())[id] || null; },
      clockOutCommit: function (id) { clk = { empId: id, at: Date.now() }; clockAct('clk-out'); },
      onMarks: function (facts) { facts.forEach(function (f) { rec(f.type, f.key, f.payload, who && who.id); }); syncNow(); } });
  }
  /* @timeclock @employee — who is partway through Close the Day on this tablet, or nobody */
  function cdWho() { var cd = window.__closeDay, v = views(); return cd ? V2.employees.emp(v.staff, cd.empId) : null; }
  /* @checklist — ticks one of today's checklist tasks inside the Close the Day wizard */
  window.closeDayTick = function (tid) { var w = cdWho(); if (w) cdKit(views(), w).closeDayTick(tid); };
  /* @drawer @checklist — Close the Day's step onto the ordinary drawer count and close */
  window.closeDayDrawer = function () { var w = cdWho(); if (w) cdKit(views(), w).closeDayDrawer(); else window.closeModal(); };
  /* @drawer @timeclock — after the drawer closes, Close the Day picks back up */
  window.closeDayAfterDrawer = function () { var w = cdWho(); if (w) cdKit(views(), w).closeDayAfterDrawer(); else window.__closeDay = null; };
  /* @timeclock @render — the good-morning card */
  function clockWelcome(v, who) { var hk = hubKit(v, who), e = hk.emp(who.id); if (e) hk.clockInWelcome(e, 'home'); }
  /* @timeclock @render — the goodbye card */
  function clockGoodbye(v, who) { hubKit(v, who).clockOutScreen(who.id); }
  /* @timeclock */
  window.clockOutCommit = function (empId) { if (window.__ehOutArmAt && Date.now() - window.__ehOutArmAt < 400) return; window.closeModal(); clk = { empId: empId, at: Date.now() }; clockAct('clk-out'); };
  /* @timeclock @checklist — starts Close the Day for someone on the clock */
  window.closeDayStart = function (empId) { var v = views(), w = V2.employees.emp(v.staff, empId); if (w && openShifts(v)[empId]) cdKit(v, w).closeDayStart(empId); else window.closeModal(); };
  /* @timeclock */
  window.clockInCommit = function (empId) { if (window.__ehArmAt && Date.now() - window.__ehArmAt < 400) return; window.closeModal(); clk = { empId: empId, at: Date.now() }; clockAct('clk-in'); };
  /* @timeclock — clocks the person on the Clock screen in or out, or starts Close the Day */
  function clockAct(act) {
    var v = views(), who = clkWho(v); if (act === 'clk-cancel' || !who) { clk = null; render(); return; }
    var at = Date.now(), on = openShifts(v)[who.id];
    if (act === 'clk-in') { if (on) toast(who.name + ' is already on the clock'); else if (pendingAcks(v, who.id).length) { toast('Sign off the change to your time first', true); render(); return; } else if (rec('clock.in', who.id, { empId: who.id, at: at }, who.id)) { toast(who.name + ' — shift started'); bdHereNote(who.id, who.name + ' — shift started'); } }
    if (act === 'clk-closeday') { if (!on) { toast(who.name + ' is not on the clock'); clk = null; render(); return; } cdKit(v, who).closeDayStart(who.id); return; }
    if (act === 'clk-out') {
      if (!on) toast(who.name + ' is not on the clock');
      else if (on.v2) { if (rec('clock.out', who.id, { empId: who.id, at: at, shiftId: on.v2 }, who.id)) toast(who.name + ' — shift ended'); }
      else { var r1 = logFold('punches').rowById.get(on.v1), done = Object.assign({}, r1, { out: at }); delete done.src; if (rec('punch.row', on.v1, done, who.id)) toast(who.name + ' — shift ended'); }
      if (on && who.printSlip) { try { var hk = hubKit(views(), who), he = hk.emp(who.id); if (he) hk.printTimeSlip(he, { in: on.in || at, out: at }); } catch (_e) {} }
      if (on) { try { drawerReminder(who); } catch (_e) {} }
    }
    clk = null; if ((act === 'clk-in' || act === 'clk-out') && tab !== 'home') openTab('home'); else render(); syncNow();
  }

  var srch = { q: '', hsl: null }, srchKit = null, srchN = -1;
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

/* @sms @customer @screen — customer texts in and out, the text log, heat-seal tags, and texts that wait (src/app/08-messages-and-tags.js) */
  /* @sms @render @screen — the Messages screen */
  function renderMessages() {
    if (mlView) { renderMsgLogView(); return; }
    var v = views(), ib = logFold('inbox'), mk = V2.messagesKit.kitFor(v.orders), me = op ? V2.employees.emp(v.staff, op.empId) : null, owner = !!(me && me.role === 'owner');
    var cOf = function (ph) { return V2.messagesKit.custByPhone10(v.customers, ph); }, when = function (t) { return esc(new Date(t || 0).toLocaleString([], { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })); };
    var h = '<div class="card v1rep"><h2>📨 Messages</h2>';
    if (me && (V2.staff.can(me, 'reports', v.staff.rolePerms) || V2.staff.can(me, 'customers', v.staff.rolePerms))) h += '<div class="row" style="justify-content:flex-end;margin-bottom:6px"><button class="back" onclick="go(\'msglog\')">💬 Full message log (sent + received)</button></div>';
    h += V2.emphub.kitFor(v.staff, v.clock, logFold('punches'), logFold('timeoff'), { can: function () { return true; } }).timeOffQueueHTML();
    var failed = tfKit().failedRows();
    if (failed.length) h += '<div class="panel" style="border:2px solid var(--bad)"><div class="row between"><b style="color:var(--bad)">📪 ' + failed.length + ' text' + (failed.length === 1 ? '' : 's') + ' never reached the customer</b><button class="back" data-act="ms-failseen" data-id="">✓ Mark all seen</button></div>' +
      '<p class="muted" style="margin:4px 0 8px">They were not told. Call them, or try another number on their card.</p>' +
      failed.map(function (m) { var c = m.cid ? v.customers.filter(function (x) { return x.id === m.cid; })[0] : cOf(m.to), body = String(m.body || '');
        return '<div class="list-item"><div style="flex:1"><b>' + esc(c ? custName(c) : fmtPh(m.to)) + '</b> <span class="muted">' + esc(fmtPh(m.to)) + '</span><div style="font-size:13px">' + esc(body.slice(0, 90)) + (body.length > 90 ? '…' : '') + '</div><div style="font-size:12px;color:var(--bad)">⚠ ' + esc(m.err || m.status || 'failed') + ' · ' + when(m.ts) + '</div></div>' +
          '<div>' + (c ? '<button class="back" data-act="ms-cust" data-id="' + esc(c.id) + '">Open</button> ' : '') + '<button class="back" data-act="ms-failseen" data-id="' + esc(m.id) + '" data-src="' + esc(m.src) + '">✓ Seen</button></div></div>'; }).join('') + '</div>';
    var msgs = ib.open('message').slice().reverse(), row = function (m) { var c = m.custId ? v.customers.filter(function (x) { return x.id === m.custId; })[0] : cOf(m.from);
      return '<div class="list-item"' + (c && !m.internal ? ' data-act="ml-open" data-id="' + esc(c.id) + '" title="Open the whole conversation" style="align-items:flex-start;cursor:pointer"' : ' style="align-items:flex-start"') + '><div><b>' + (m.internal ? '📞 ' : '💬 ') + esc(c ? custName(c) : (m.from || 'unknown number')) + '</b> <span class="muted">' + esc(m.from || '') + ' · ' + when(m.ts) + '</span><br>' + esc(m.body) + (m.order ? ' <span class="muted">· ' + esc(m.order) + '</span>' : '') + '</div><div style="white-space:nowrap">' +
        (c ? '<button class="back" data-act="ms-cust" data-id="' + esc(c.id) + '">Open ▸</button> ' : '') + (m.internal ? (m.from ? '<a class="btn green" href="tel:' + esc(m.from) + '" style="text-decoration:none">📞 Call ' + esc(fmtPh(m.from)) + '</a> ' : '<span class="muted">No phone number on file</span> ') + '<span class="muted" style="font-size:11px">no textable number — give them a call, then ✓ Done</span> ' : '<button class="back" data-act="ms-reply" data-id="' + esc(m.id) + '">Reply</button> ') + '<button class="btn" data-act="ms-done" data-kind="message" data-id="' + esc(m.id) + '">✓ Done</button></div></div>'; };
    var pos = [], neg = [], unk = [], other = [];
    msgs.forEach(function (m) { var c = cOf(m.from); if (m.internal || !(c && String(c.route || '').trim())) { other.push(m); return; } if (mk.routeYesPositive(m.body)) pos.push(m); else if (mk.routeNoNegative(m.body)) neg.push(m); else unk.push(m); });
    h += '<div class="panel"><div style="font-weight:700;margin-bottom:4px">💬 Customer messages</div>' + (msgs.length ? '' : '<p class="muted">📭 No new messages from customers.</p>');
    if (pos.length + neg.length + unk.length) h += '<div style="font-weight:700;margin:6px 0">🚚 Route replies (' + (pos.length + neg.length + unk.length) + ')</div>' +
      [['✅ Yes', pos], ['❌ No', neg], ['❓ A person answers', unk]].map(function (g) { return g[1].length ? '<div class="panel"><b>' + g[0] + ' (' + g[1].length + ')</b>' + g[1].map(row).join('') + '</div>' : ''; }).join('');
    h += other.map(row).join('') + '</div>';
    h += bdHeld() + bdPanel(v);
    var autoAdds = v.customers.filter(function (c2) { if (c2.retired || !((+c2.routeYesAt || 0) > 0) || !c2.needsPickup || (+c2.routeYesReviewed || 0) === (+c2.routeYesAt || 0)) return false;
      return !msgs.some(function (m) { if (m.internal) return false; var mc = cOf(m.from); return mc && mc.id === c2.id; }); }).sort(function (a, b) { return (+b.routeYesAt || 0) - (+a.routeYesAt || 0); });
    if (autoAdds.length) h += '<div class="panel" style="border-left:4px solid var(--good)"><div class="row between" style="margin-bottom:4px"><div style="font-weight:800">🚐 ' + esc(V2.stores.name(V2.stores.routeStoreId)) + ' — auto-added to the route (' + autoAdds.length + ')</div><button class="go" data-act="ms-yesall">✓ Confirm all</button></div>' +
      '<p class="help" style="margin:0 0 8px">These replied <b>YES</b> to the reminder and are on the manifest automatically. Confirm each as you check it — this only clears the line, the pickup stays.</p>' +
      autoAdds.map(function (c2) { var pd = String(c2.pickupDate || ''); return '<div class="list-item"><div style="flex:1"><b>' + esc(custName(c2)) + '</b> <span class="muted" style="font-size:12px">replied YES · pickup ' + esc(pd ? pd.slice(5, 7) + '-' + pd.slice(8) + '-' + pd.slice(0, 4) : '') + '</span></div><button class="back" data-act="ms-yesok" data-id="' + esc(c2.id) + '">✓ Confirm</button></div>'; }).join('') + '</div>';
    h += bcKit(v, me).msgTextCustomerHtml();
    var reqs = ib.open('request').slice().reverse();
    h += '<div class="panel"><p class="help" style="margin:0 0 6px">Online <b>pickup requests</b> from the website land here. Add one to a route stop anytime, or dismiss it.</p>' + (reqs.length ? reqs.map(function (p) {
      return '<div class="list-item" style="align-items:flex-start"><div><div style="font-weight:700">📥 Pickup request <span class="muted" style="font-weight:400;font-size:11px">' + when(p.ts) + '</span></div><div><b>' + esc(p.name) + '</b> <span class="muted">' + esc(p.phone) + '</span></div>' + (p.address ? '<div class="muted">📍 ' + esc(p.address) + '</div>' : '') + (p.day ? '<div class="muted">📅 ' + esc(p.day) + '</div>' : '') + (p.notes ? '<div class="muted">📝 ' + esc(p.notes) + '</div>' : '') +
        '</div><div style="white-space:nowrap"><button class="btn green" data-act="ms-accept" data-id="' + esc(p.id) + '">＋ Route stop</button> <button class="back" data-act="ms-done" data-kind="request" data-id="' + esc(p.id) + '">Dismiss</button></div></div>'; }).join('') : '<p class="muted">📭 No new messages.</p>') + '</div>';
    var fbs = ib.open('feedback').slice().reverse();
    if (fbs.length) h += '<div class="panel"><div style="font-weight:700;margin-bottom:4px">⭐ Reviews (' + fbs.length + ')</div>' + fbs.map(function (fb) { var c = cOf(fb.phone), recent = c && c.feedbackRewardedAt && (Date.now() - c.feedbackRewardedAt < 90 * 86400000);
      return '<div class="list-item"><div><b>' + esc(fb.name) + '</b> <span style="color:#e6a92e">' + '★'.repeat(fb.stars) + '</span><span class="muted">' + '☆'.repeat(5 - fb.stars) + ' ' + esc(fb.phone) + '</span>' + (fb.comment ? '<br>“' + esc(fb.comment) + '”' : '') + '<br><span class="muted" style="font-size:11px">' + when(fb.ts) + ' · ' + (c ? 'matched: ' + esc(custName(c)) + (recent ? ' — already rewarded recently' : '') : '<i>not in system yet</i>') + '</span></div>' +
        '<div style="white-space:nowrap">' + (owner ? '<button class="btn green" data-act="ms-credit" data-id="' + esc(fb.id) + '">$' + V2.shopform.reviewCents(v.pricebook) / 100 + ' credit</button> ' : '') + '<button class="back" data-act="ms-done" data-kind="feedback" data-id="' + esc(fb.id) + '">Close</button></div></div>'; }).join('') + '</div>';
    var iss = mk.allOpenIssues();
    h += '<div class="panel"><div style="font-weight:700;margin-bottom:4px">⚠️ Flagged pieces</div>' + (iss.length ? iss.map(function (x) { var c = v.customers.filter(function (y) { return y.id === x.o.customerId; })[0];
      return '<div class="list-item"><div><b>' + esc(x.o.number) + '</b> · ' + esc(c ? custName(c) : '') + ' · piece ' + (x.i + 1) + ' ' + esc(x.l.desc || '') + '<br><span style="color:var(--bad)">⚠️ ' + esc(x.issue.note || '') + '</span></div><button class="back" data-act="ms-order" data-id="' + esc(x.o.id) + '">Open ▸</button></div>'; }).join('') : '<p class="muted">✓ No pieces flagged.</p>') + '</div>';
    if (me && V2.staff.can(me, 'customers', v.staff.rolePerms)) h += '<div class="panel"><div id="bcPanel">' + bcKit(v, me).bcPanelInner() + '</div></div>';
    main(h + '</div>');
  }
  var mlView = null, mlShown = null;
  /* @sms @log — the message-log kit */
  function mlKit(v, me) { return V2.msglog.kitFor(v, { cid: mlView && mlView.cid, events: function () { return S.log.all(); }, window: window, document: document, toast: function (m) { toast(m, /^(⚠|No |Type )/.test(m)); }, go: window.go,
    backBar: function (t) { return '<div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">' + t + '</h2><button class="back" onclick="go(\'messages\')">← Messages</button></div>'; },
    smsSend: function (to, body, kind, cid) { stationSend(to, body, kind, cid); } }); }
  /* @sms @render — draws the message log */
  function renderMsgLogView() {
    var v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null, key = String(mlView.cid || '') + '|' + !!window.__mlAll_full;
    if (mlShown === key && document.getElementById('mlList')) { mlKit(v, me).loadMsgLog(); return; }
    mlShown = key; window.__mlQ = '';
    var m = document.getElementById('main'); m.innerHTML = '<div class="card v1rep">' + mlKit(v, me).renderMsgLog() + '</div>';
  }
  ['mlSendNow', 'mlFilter', 'mlToggleFull'].forEach(function (fn) { window[fn] = function () { var v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null; if (fn === 'mlToggleFull') mlShown = null; return mlKit(v, me)[fn].apply(null, arguments); }; });
  /* @sms @price @report @hub — Reports' Run reminders */
  window.runReminders = function () { var v = views(), me = admEmp(v); if (!admCan(v, 'reports')) { toast('🔒 Run reminders needs the reports right', true); return; }
    var by = me ? me.id : '', asked = false; syncNow();
    return hubPost('/v2/reminders/run', { actor: by, look: true }).then(function (x) {
      if (!x || !x.ok) { toast((x && x.refused) || 'The hub said no. Nothing was sent.', true); return; } var n = x.texts, m = x.fees;
      if (!x.marked) { toast('📦 No reminder is due' + (x.waiting ? ' (' + x.waiting + ' customer' + (x.waiting === 1 ? ' was' : 's were') + ' told of their clothes in the last 3 days)' : '')); return; }
      if (!confirm('Send ' + n + ' reminder text' + (n === 1 ? '' : 's') + ' and add ' + m + ' storage fee' + (m === 1 ? '' : 's') + ' now?')) return; asked = true;
      return hubPost('/v2/reminders/run', { actor: by }).then(function (r) { if (!r || !r.ok) { toast((r && r.refused) || 'The hub said no. Nothing was sent.', true); return; }
        toast(r.problems.length ? '⚠ ' + r.problems.join(' · ') : '📲 ' + r.said, !!r.problems.length); render(); syncNow(); });
    }).catch(function () { toast(asked ? '⚠ The hub\'s answer did not arrive. Activity says if they went (Uncollected reminders). Pressing it again never texts anyone twice.' : '⚠ The hub cannot be reached, so nothing was sent and no storage fee was added. The hub sends the reminders by itself each morning.', true); }); };
  var admHslQ = '', hslPend = null;
  /* @garment @admin — the HSL Manager kit */
  function hslKit(v, who) { var me = who || admEmp(v);
    return V2.hslmgr.kitFor(v, { events: function () { return S.log.all(); }, hslq: admHslQ, window: window, document: document, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); },
      toast: function (m) { toast(m, /^⚠/.test(m)); }, go: window.go, customerCard: window.customerCard, detailLine: function (oid) { var pd = hslPend; hslPend = null; if (det && det.orderId === oid && det.draft && pd && /^[12][0-9]{7}$/.test(pd.new)) det.draft.lines.forEach(function (l) { if (String(l.hsl || '').trim() === pd.old) l.hsl = pd.new; }); render(); },
      denyMsg: function () { toast('🔒 Not allowed — ask a manager', true); }, empName: function () { return me ? me.name : ''; }, wsName: function () { return S.id; },
      done: function (facts) { for (var i = 0; i < facts.length; i++) { if (!rec(facts[i].type, facts[i].key, facts[i].payload, me ? me.id : null)) { render(); return; } } syncNow(); } }); }
  ['hslMgrFind', 'hslRetagAsk', 'hslRetagDo', 'hslReassignAsk', 'hslReassignSearch', 'hslReassignDo'].forEach(function (fn) { window[fn] = function () { var v = views(), fromDet = !!(window.__hslRetagBack && det && det.mode === 'piece');
    if (!fromDet && !admCan(v, 'reports')) { toast('🔒 The HSL Manager needs the reports right', true); return; }
    if (fn === 'hslRetagDo') { var nb = document.getElementById('hslNew'); hslPend = { old: String(arguments[0] || ''), new: String(nb ? nb.value : '').trim() }; }
    return hslKit(v, fromDet ? (op ? V2.employees.emp(v.staff, op.empId) : null) : null)[fn].apply(null, arguments); }; });
  /* @sms @customer — the failed-text kit */
  function tfKit(sayOnly) { return V2.textfollow.kitFor({ customers: function () { return logFold('customers').customers; }, texts: function () { return logFold('textLog'); }, inbox: function () { return logFold('inbox'); },
    record: sayOnly ? null : function (t, k, p) { rec(t, k, p); }, toast: function (m) { toast(m, /^⚠/.test(m)); }, setTimeout: function (f, ms) { return setTimeout(f, ms); }, apiBase: location.origin,
    fetch: function (u) { return fetch(u, { headers: { 'x-dcpos-token': (S && S.accessToken) || '' } }); },
    empName: function () { var v = views(), e = op ? V2.employees.emp(v.staff, op.empId) : null; return e ? e.name : ''; }, wsName: function () { return S ? S.id : ''; } }); }
  /* @sms — hands the hub's answer on a sent text to the follow-up */
  function tfAfter(j, d, kind, custId) { try { if (j && j.combined && j.heldId) heldWatch(String(j.heldId), d, kind, custId, Date.now() + (+j.waitMs || 120000) + 180000); else tfKit().followUp(j, d, kind, custId); } catch (e) {} }
  /* @sms @rack */
  function heldWatch(hid, d, kind, custId, until) {
    var r = null; try { r = logFold('textLog').released.get(hid) || null; } catch (e) {}
    if (!r) { if (Date.now() < until) setTimeout(function () { heldWatch(hid, d, kind, custId, until); }, 5000); return; }
    if (r.status === 'replaced' || r.status === 'withdrawn' || r.status === 'stale') return;
    var j = r.status === 'sent' ? { ok: true, sid: r.sid } : /^blocked-/.test(r.status) ? { ok: false, blocked: r.status.slice(8), error: r.error || '' } : { ok: false, error: r.error || 'failed' };
    try { tfKit(true).followUp(j, d, kind, custId); } catch (e) {}
  }
  var tfAutoAt = 0;
  /* @sms @sync */
  function tfAuto() { if (!S || S.readOnly || !S.accessToken || Date.now() - tfAutoAt < 25000) return; tfAutoAt = Date.now(); if (tfKit().autoHandle()) syncRepaint(); }
  /* @sms @switch */
  function stationSend(to, body, kind, cid) { textOut(kind || 'manual', cid || null, { sent: true, to: String(to).replace(/[^0-9]/g, '').slice(-10), body: String(body).slice(0, 1000) }, [], function (st, why) { toast(st === 'sent' ? '📲 Text sent' : st === 'queued' ? '🌙 Quiet hours — it goes after 8 AM' : st === 'waiting' ? TEXT_WAIT_WORDS : st === 'off' ? 'Not sent — texting is switched off on the hub. Ask the owner to turn it back on.' : 'Not sent: ' + (why || st), !(st === 'sent' || st === 'queued' || st === 'waiting')); }); }
  /* @sms @customer — the group-text kit */
  function bcKit(v, me) { return V2.broadcast.kitFor(Object.assign({}, v, { lastBroadcast: logFold('textLog').lastBroadcast }), { window: window, document: document, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m, /^⚠/.test(m)); },
    empName: function () { return (me && me.name) || ''; }, go: function () { renderMessages(); }, fmtPhone: fmtPh, customerCard: window.customerCard,
    custListLabel: function (c) { var c2 = v.customers.filter(function (x) { return x.id === c.id; })[0]; return c2 ? custName(c2) : ((c.first || '') + ' ' + (c.last || '')).trim(); },
    askText: function (o, cb) { askBox({ title: o.title, label: o.label, ok: o.ok || 'OK' }, cb); },
    smsSend: function (to, body, kind, cid) { stationSend(to, body, kind, cid); },
    post: function (path, body) { return grantNow(me && me.id).then(function (g) { return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken }, body, g ? { grant: g } : {})) }); }).then(function (r) { return r.json(); }); },
    onSave: saveAs(function () { return me ? me.id : null; }) }); }
  /* @sms @customer — Messages' text-a-customer box */
  window.msgCustSearch = function (q) { var v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null; return bcKit(v, me).msgCustSearch(q); };
  /* @sms @customer — opens the box to text one chosen customer */
  window.custTextCompose = function (cid) { var v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null; return bcKit(v, me).custTextCompose(cid); };
  ['bcSet', 'bcReview', 'bcRefresh'].forEach(function (fn) { window[fn] = function () { var v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null; if (!me || !V2.staff.can(me, 'customers', v.staff.rolePerms)) { toast('🔒 Group texts need the customers right', true); return; } var k = bcKit(v, me); return k[fn].apply(null, arguments); }; });
  /* @sms @permission */
  window.bcDoSend = function () { var v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null; if (!me || !V2.staff.can(me, 'customers', v.staff.rolePerms)) { toast('🔒 Group texts need the customers right', true); return; }
    var n = (window.__bcNums || []).length;
    pinAsk({ title: '📣 Send the group text', sub: n + ' customer' + (n === 1 ? '' : 's') + ' — a manager\'s PIN sends it. It can\'t be undone once sent.', ok: '📣 Send now', need: 'customers', gate: 'group text', go: function (emp, v2) { bcKit(v2 || views(), emp).bcDoSend(); } }); };
  var bd = { view: null, draft: { to: 'owner', with: [], text: '', files: [] }, replyText: '', replyFiles: [], busy: 0, who: '', arm: null, fold: {} };
  var sh = { draft: { title: '', file: null, auto: false, sending: '' }, busy: 0, arm: null, gen: 0, pick: 0, hol: null };
/* @print @fact @fold — the staff board: threads, files, pictures and printing (src/app/09-staff-board.js) */
  /* @admin @feedback — who is on this tablet for the board */
  function bdMe(v) { return admEmp(v) || (op ? V2.employees.emp(v.staff, op.empId) : null); }
  /* @admin @feedback — the board's context on this tablet */
  function bdCtx(v) { var me = bdMe(v), book = v.pricebook || {}; return { ws: S.id || '', store: String(store()), all: !!(me && V2.staff.can(me, 'reports', v.staff.rolePerms)), me: me ? String(me.id) : '', arm: bd.arm, now: Date.now(), storeName: storeName,
    stores: Object.keys(book.stores || {}).filter(function (k) { return !(book.stores[k] && book.stores[k].retired); }).map(function (k) { return { id: k, name: (book.stores[k] && book.stores[k].name) || ('Store ' + k) }; }), draft: bd.draft, draftReply: bd.replyText, replyFiles: bd.replyFiles, fold: bd.fold,
    shelfAdmin: !!(me && V2.staff.can(me, 'admin', v.staff.rolePerms)), shelfDraft: sh.draft, shelfArm: sh.arm,
    people: ((v.staff && v.staff.employees) || []).filter(function (e) { return e && e.active !== false && String(e.name || '').trim() && (!me || String(e.id) !== String(me.id)); }).map(function (e) { return { id: String(e.id), name: String(e.name).trim(), note: e.role === 'owner' ? 'owner' : e.role === 'manager' ? 'manager' : '' }; }).sort(function (a, b) { return a.name.localeCompare(b.name); }),
    nameOf: function (id) { var e = V2.employees.emp(v.staff, String(id)); return e ? String(e.name || '').trim() : ''; } }; }
  /* @admin @feedback — what this tablet has read on the board */
  function bdSeen() { try { return JSON.parse(ls('v2.board.seen') || '{}') || {}; } catch (e) { return {}; } }
  /* @admin @feedback — this tablet */
  function bdSaw(t, me) { var s = bdSeen(); s[V2.board.seenKey(t, me)] = Number(t.n) || 1; ls('v2.board.seen', JSON.stringify(s)); }
  /* @admin @employee */
  function bdHereNote(empId, said) { if (empId == null) return; var h = {}, id = String(empId); try { h = JSON.parse(ls('v2.board.here') || '{}') || {}; } catch (e) { h = {}; } var now = Date.now();
    Object.keys(h).forEach(function (k) { if (!(now - Number(h[k]) < 30 * 86400000)) delete h[k]; }); h[id] = now; ls('v2.board.here', JSON.stringify(h));
    try { var tl = {}; try { tl = JSON.parse(ls('v2.board.told') || '{}') || {}; } catch (e) { tl = {}; } var seen = bdSeen();
      var hit = (bdThreads().list || []).filter(function (t) { return V2.board.people(t) && t.status === 'open' && V2.board.newFor(t, seen, id) && (Number(tl[t.id + '|' + id]) || 0) < (Number(t.n) || 1); });
      if (hit.length) { hit.forEach(function (t) { tl[t.id + '|' + id] = Number(t.n) || 1; }); ls('v2.board.told', JSON.stringify(tl)); toast((said ? said + ' · ' : '') + '📨 ' + (hit.length === 1 ? 'A private message is' : hit.length + ' private messages are') + ' waiting for you on the board — open 📨 Messages'); }
    } catch (e) {   } }
  /* @admin @storage @fold */
  function shelfNow() { try { return logFold('shelfLog'); } catch (e) { return { list: [], live: [] }; } }
  /* @admin @fold — the board's threads as this tablet folds them */
  function bdThreads() { try { return logFold('supportLog'); } catch (e) { return { list: [] }; } }
  /* @admin @sync @screen */
  function bdHeld() {
    try { if (!S || !S.refusedOwed) return ''; var why = {}; (S.failures || []).forEach(function (f) { if (f && f.kind === 'hub-refused' && f.id) why[f.id] = String(f.reason || ''); });
      var mine = S.log.outbox(S.epoch).filter(function (e) { return e.station === S.id && /^support\./.test(e.type) && why[e.id]; }); if (!mine.length) return '';
      return '<div class="panel" style="border:2px solid var(--bad,#b5302a);margin-bottom:8px"><b class="bad">⛔ ' + mine.length + ' board post' + (mine.length === 1 ? '' : 's') + ' from this tablet ' + (mine.length === 1 ? 'has' : 'have') + ' not gone in yet</b> — kept on this tablet, offered to the hub again with every sync.<br><span class="muted">The hub said: ' + esc(why[mine[mine.length - 1].id].replace(/^not allowed: /, '')) + '</span></div>';
    } catch (e) { return ''; } }
  var bdPassing = false;
  /* @permission @hub @admin */
  function bdPass(me, what, go, anon) {
    if (!me) { if (anon) { go(); return; } toast('🔒 ' + what + ' is signed with a PIN — open Messages from its tile with your PIN', true); return; }
    if (bdPassing) { toast('📨 A moment — the hub is checking the PIN', true); return; }
    var g = grantsHeld()[String(me.id)], left = g ? Number(g.exp) - Date.now() : -1;
    if (left > 60000) { go(); return; }
    var run = function () { bdPassing = false; go(); };
    var ask = function () { bdPassing = false;
      pinAsk({ title: what + ' — your PIN', sub: 'What you do on the board is signed with a PIN the hub checks (a form on it can carry a Social Security number), and ' + me.name + '\'s was typed here too long ago.', ok: what, gate: 'board pass',
        go: function (emp) { if (String(emp.id) !== String(me.id)) { toast('🔒 That PIN is ' + emp.name + '\'s — this is ' + me.name + '\'s. Nothing was sent.', true); return; }
          var kept = function () { setTimeout(function () { toast('📨 Kept on this tablet — the hub has not checked the PIN yet; it goes in with ' + me.name + '\'s next PIN here', true); }, 0); };
          bdPassing = true; grantNow(emp.id).then(function (g2) { run(); if (!g2) kept(); }, function () { run(); kept(); }); } });
      var pb = document.getElementById('pinbox'); if (pb && pb.parentNode) pb.parentNode.appendChild(pb); };
    if (left > 0) { bdPassing = true; grantAsk({ grant: g }).then(function (g2) { if (g2) run(); else ask(); }, ask); return; }
    ask();
  }
  /* @admin @render — the board's panel on Messages */
  function bdPanel(v) {
    var me0 = bdMe(v), mid = me0 ? String(me0.id) : ''; if (bd.who && bd.who !== mid) { bd.view = null; bd.draft = { to: 'owner', with: [], text: '', files: [] }; bd.replyText = ''; bd.replyFiles = []; bd.arm = null; bd.who = ''; bd.fold = {}; sh.draft = { title: '', file: null, auto: false, sending: '' }; sh.arm = null; sh.gen++; sh.busy = 0; }
    if (mid) bd.who = mid;
    var ctx = bdCtx(v), sv = bdThreads(), t = bd.view && bd.view !== 'new' ? sv.list.filter(function (x) { return x.id === bd.view; })[0] : null; if (t && !V2.board.sees(t, ctx)) t = null;
    if (bd.view === 'new') return '<div class="panel" style="border:2px solid #1f5fa8">' + V2.board.composeHtml(ctx) + '</div>';
    if (t) { bdSaw(t, ctx.me); return '<div class="panel" style="border:2px solid #1f5fa8">' + V2.board.threadHtml(t, ctx) + '</div>'; }
    var th = V2.board.threadsFor(sv, ctx), seenL = bdSeen();
    if (bd.fold.reports == null && th.some(function (x) { return V2.board.report(x) && x.status === 'open' && V2.board.isNew(x, seenL, ctx); })) bd.fold.reports = true;
    bd.view = null; return '<div class="panel" style="border:2px solid #1f5fa8">' + V2.board.listHtml(th, seenL, ctx) + V2.board.shelfHtml(shelfNow().live, ctx) + '</div>';
  }
  /* @admin @render — Home's line when something is new on the board for this tablet */
  function boardFlag(v) { var n = 0, names = [], msgFor = []; try { var sv = bdThreads(), seen = bdSeen(), ctx = bdCtx(v), here = {}; n = V2.board.newCount(sv, seen, ctx); names = V2.board.answersFor(sv, seen, ctx);
      try { here = JSON.parse(ls('v2.board.here') || '{}') || {}; } catch (e) { here = {}; } var nowH = Date.now();
      msgFor = V2.board.messagesFor(sv, seen, Object.keys(here).filter(function (k) { return nowH - Number(here[k]) < 30 * 86400000 && k !== ctx.me; }), ctx.nameOf, (function () { try { return JSON.parse(ls('v2.board.told') || '{}') || {}; } catch (e) { return {}; } })()); } catch (e) { return ''; } if (!n && !names.length && !msgFor.length) return '';
    var said = [n ? n + ' new on the board' : '', names.length ? 'an answer for ' + names.map(V2.board.esc).join(', ') : '', msgFor.length ? 'a message for ' + msgFor.map(V2.board.esc).join(', ') : ''].filter(Boolean).join(' · ');
    return '<div class="panel" role="button" tabindex="0" data-act="bd-home" style="border:2px solid #1f5fa8;background:#e8f0fb;margin-bottom:10px;cursor:pointer"><b style="color:#174a85">📨 ' + said + '</b> <span class="muted">— Messages ▸</span></div>'; }
  /* @store @station — this tablet's store as the hub's file door reads it */
  function bdScope() { if (ls('dcpos-v2-allstores') === '1') return 'all'; var s = ls(KEY.store); return s ? String(s) : undefined; }
  /* @admin @print — a file the hub keeps, as a Blob URL */
  function bdFile(id, then, as) { var me = as || bdMe(views()); grantNow(me && me.id).then(function (g) { var body = { id: id }, sc = bdScope(); if (sc) body.store = sc; if (g) body.grant = g; return hubPost('/v2/file/get', body); }).then(function (r) {
    if (r && r.need === 'pin' && !as) { pinAsk({ title: '📄 Open the file — your PIN', sub: 'A file on a 🆘 ticket, or one sent to another store, opens with a PIN typed now — it may carry a Social Security number.', ok: '📄 Open', gate: 'board file',
      go: function (emp) { bdFile(id, then, emp); } }); return; }
    if (!r || !r.ok) { toast('📄 ' + ((r && r.error) || 'The file could not be read'), true); return; }
    var bin = atob(r.data), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); then(URL.createObjectURL(new Blob([a], { type: r.type })), r.type); }, function () { toast('📄 The hub did not answer — try again', true); }); }
  /* @admin @print — a picture as a page of its own */
  function bdPicPage(url) { return '<!doctype html><title>print</title><style>@page{margin:10mm}html,body{margin:0;height:100%}img{display:block;max-width:100%;max-height:100vh;width:auto;height:auto;margin:0 auto;object-fit:contain}</style><img alt="" src="' + String(url).replace(/"/g, '') + '">'; }
  /* @print — a page printed on this PC's own printer through the browser's print box, from a frame nobody sees */
  function framePrint(src, html, done) { var fr = document.createElement('iframe'); fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
    fr.onload = function () { setTimeout(function () { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { if (src) window.open(src, '_blank'); else { var w = window.open('', '_blank'); if (w) { w.document.write(html); w.document.close(); } } } setTimeout(function () { fr.remove(); if (done) done(); }, 60000); }, 300); };
    if (html != null) fr.srcdoc = html; else fr.src = src;
    document.body.appendChild(fr); }
  /* @admin @print — the file printed on this PC's own printer */
  function bdPrint(id, copies, shelf) { bdFile(id, function (url, type) {
    framePrint(url, /^image\//.test(String(type || '')) ? bdPicPage(url) : null, function () { try { URL.revokeObjectURL(url); } catch (e) {   } });
    toast(shelf ? '🖨 The print box opens — print as many as you need; it stays on 📄 Signs & forms' : '🖨 The print box opens — set Copies to ' + (copies || 1) + ', then ✓ Printed'); }); }
  /* @admin @fact — files chosen in a picker go to the hub */
  function bdAttach(input) { var list = input.id === 'bd-reply-file' ? bd.replyFiles : bd.draft.files, files = Array.prototype.slice.call(input.files || []); input.value = '';
    files.forEach(function (f) { if (f.size > 5 * 1048576) { toast('📄 ' + f.name + ' is over 5 MB — not attached', true); return; } var rd = new FileReader(); bd.busy++;
      rd.onload = function () { hubPost('/v2/file', { data: String(rd.result || ''), name: f.name }).then(function (r) { bd.busy--; if (!r || !r.ok) { toast('📄 ' + f.name + ': ' + ((r && r.error) || 'not kept'), true); render(); return; } list.push({ id: r.id, name: String(f.name || 'file').slice(0, 120), copies: 1 }); render(); }, function () { bd.busy--; toast('📄 ' + f.name + ': the hub did not answer', true); render(); }); };
      rd.onerror = rd.onabort = function () { bd.busy--; toast('📄 ' + f.name + ' could not be read — pick it again', true); render(); };
      rd.readAsDataURL(f); }); }
  /* @admin @fact — the files of a post as its fact carries them */
  function bdFilesOut(list) { return list.map(function (f) { var x = { id: f.id, name: f.name }; if (f.copies > 1) x.copies = Math.min(20, f.copies); return x; }); }
  /* @admin @fact @feedback — the board's buttons */
  function bdAct(act, b) {
    var v = views(), me = bdMe(v), who = (me && me.name) || '', id = b.dataset.id;
    if (act === 'bd-home') { bd.view = null; if (tab === 'admin') openTab('messages'); else window.go('messages'); return; }
    if (act === 'bd-open') { bd.view = id; bd.replyText = ''; bd.replyFiles = []; bd.arm = null; sh.arm = null; bd.who = me ? String(me.id) : ''; render(); return; }
    if (act === 'bd-back') { bd.view = null; bd.replyText = ''; bd.replyFiles = []; bd.arm = null; sh.arm = null; render(); return; }
    if (act === 'bd-new') { bd.view = 'new'; bd.replyText = ''; bd.replyFiles = []; bd.arm = null; sh.arm = null; bd.who = me ? String(me.id) : ''; render(); setTimeout(function () { var x = document.getElementById('bd-text'); if (x) x.focus(); }, 0); return; }
    if (act === 'bd-unattach') { var lst = b.dataset.list === 'bd-reply-file' ? bd.replyFiles : bd.draft.files; lst.splice(Number(b.dataset.i), 1); render(); return; }
    if (act === 'bd-file-open') { bdFile(id, function (url) { if (!window.open(url, '_blank')) toast('📄 This window would not open a new one — use 🖨 Print', true); }); return; }
    if (act === 'bd-shot') { hubPost('/v2/photo/get', { id: id }).then(function (r) { if (!r || !r.ok) { toast('🖼 The screenshot could not be read', true); return; } window.__v1modal('<img alt="screenshot" style="max-width:100%" src="data:' + r.type + ';base64,' + r.data + '">'); }); return; }
    if (act === 'bd-print') { bdPrint(id, Number(b.dataset.copies) || 1); return; }
    if (bd.busy && (act === 'bd-send-new' || act === 'bd-send-reply')) { toast('📎 A file is still going to the hub — a moment', true); return; }
    if (act === 'bd-send-new') { var text = String(bd.draft.text || '').trim(); if (!text) { toast('Write the message first', true); return; }
      if (/^claude/.test(bd.draft.to || '') && bd.draft.files.length) { toast('📎 Claude\'s desks cannot open files yet — send the files to a store, everyone or the owner, or take them off', true); return; }
      var to0 = bd.draft.to || 'owner', staffIds = ((v.staff && v.staff.employees) || []).filter(function (e) { return e && e.active !== false; }).map(function (e) { return String(e.id); });
      var with0 = to0 === 'all' ? [] : (bd.draft.with || []).map(String).filter(function (x, i, a) { return a.indexOf(x) === i && staffIds.indexOf(x) >= 0 && (!me || x !== String(me.id)); }).slice(0, 30);
      if (to0 === 'owner' && with0.length && with0.every(function (x) { var eo = V2.employees.emp(v.staff, x); return !!eo && eo.role === 'owner'; })) with0 = [];
      if (to0 === 'owner' && with0.length && !me) { toast('👥 A private message is signed by name — sign in with your PIN first', true); return; }
      var tid = 'sup' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), p = { id: tid, text: text.slice(0, 2000), to: to0, ws: String(S.id || '').slice(0, 60), by: who.slice(0, 60), store: String(store()).slice(0, 8) };
      if (with0.length) p.with = with0;
      if (bd.draft.files.length) p.files = bdFilesOut(bd.draft.files);
      bdPass(me, '📨 Send', function () { if (rec('support.opened', tid, p, me ? me.id : null)) { bd.draft = { to: 'owner', with: [], text: '', files: [] }; bd.replyText = ''; bd.replyFiles = []; bd.view = tid; toast('📨 Sent'); syncNow(); } render(); }, V2.supportLog.anonOk(p)); return; }
    if (act === 'bd-send-reply') { var rt = String(bd.replyText || '').trim(); if (!rt) { toast('Write the reply first', true); return; }
      var rp = { id: id, replyId: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: rt.slice(0, 2000), ws: String(S.id || '').slice(0, 60), by: who.slice(0, 60), store: String(store()).slice(0, 8) };
      if (bd.replyFiles.length) rp.files = bdFilesOut(bd.replyFiles);
      bdPass(me, '📨 Reply', function () { if (rec('support.replied', id, rp, me ? me.id : null)) { bd.replyText = ''; bd.replyFiles = []; toast('📨 Replied'); syncNow(); } render(); }); return; }
    var t = bdThreads().list.filter(function (x) { return x.id === (b.dataset.thread || id); })[0], ctx = bdCtx(v);
    if (act === 'bd-done') { if (!t || !V2.board.mayClose(t, ctx)) { toast('🔒 Marked done by someone with the reports right' + (V2.board.report(t || {}) ? '' : V2.board.people(t || {}) ? ', or the person who started it' : ', or the tablet that started it'), true); return; }
      if (V2.board.unprinted(t) && (!b.dataset.sure || bd.arm !== t.id + '|' + t.n)) { bd.arm = t.id + '|' + t.n; render(); return; }    
      bdPass(me, '✓ Mark done', function () { bd.arm = null; if (rec('support.resolved', id, { id: id, by: who.slice(0, 60) }, me ? me.id : null)) { toast('✓ Done — its files leave the hub'); syncNow(); } render(); }); return; }
    if (act === 'bd-printed') { if (!t || !V2.board.mayPrint(t, ctx)) { toast('🔒 Marked printed where it was sent', true); return; }
      bdPass(me, '✓ Printed', function () { if (rec('support.printed', t.id, { id: t.id, fileId: id, by: who.slice(0, 60), ws: String(S.id || '').slice(0, 60), store: String(store()).slice(0, 8) }, me ? me.id : null)) { toast('✓ Printed — the file leaves the hub'); syncNow(); } render(); }); return; }
  }
  /* @admin @fact */
  function shAttach(input) { var f = (input.files || [])[0], gen = sh.gen; input.value = ''; if (!f) return;
    if (f.size > 5 * 1048576) { toast('📄 ' + f.name + ' is over 5 MB — not kept', true); return; }
    var pk = ++sh.pick, rd = new FileReader(); sh.busy++; sh.draft.file = null; sh.draft.sending = String(f.name || 'file').slice(0, 120); render();
    var settle = function () { if (gen !== sh.gen) return false; sh.busy = Math.max(0, sh.busy - 1); if (pk !== sh.pick) return false; sh.draft.sending = ''; return true; };
    rd.onload = function () { hubPost('/v2/file', { data: String(rd.result || ''), name: f.name, shelf: true }).then(function (r) { if (!settle()) return;
        if (!r || !r.ok) { toast('📄 ' + f.name + ': ' + ((r && r.error) || 'not kept'), true); render(); return; }
        sh.draft.file = { id: r.id, name: String(f.name || 'file').slice(0, 120) }; if (!String(sh.draft.title || '').trim() || sh.draft.auto) { sh.draft.title = String(f.name || '').replace(/\.[a-z0-9]{2,4}$/i, '').slice(0, 80); sh.draft.auto = true; } render(); },
      function () { if (!settle()) return; toast('📄 ' + f.name + ': the hub did not answer', true); render(); }); };
    rd.onerror = rd.onabort = function () { if (!settle()) return; toast('📄 ' + f.name + ' could not be read — pick it again', true); render(); };
    rd.readAsDataURL(f); }
  /* @store @print */
  function holStores(v) { var st = (v.pricebook && v.pricebook.stores) || {}, ph = V2.ccofslip.kit({ S: function () { return { stores: st }; } }).storePhone;
    return Object.keys(st).filter(function (k) { return st[k] && !st[k].retired && (st[k].parentStore == null || !V2.stores.isRoute(k, st[k].name)  ); }).sort(function (a, b) { return Number(a) - Number(b); }).map(function (k) { return { id: String(k), name: String(st[k].name || ('Store ' + k)), phone: ph(Number(k)) }; }); }
  /* @store @print */
  function holFill(v, h) { var pd = V2.promisedate.kitFor({ pricebook: v.pricebook });
    h.run = pd.closedRun(Number(h.store)); if (!h.picked) { h.close = h.run ? h.run.first : ''; h.back = h.run ? h.run.back : ''; }
    if (!h.lineTyped) h.line = V2.board.holGreeting(V2.board.holCheck(h.close, h.back) ? [] : pd.holidaysIn(h.close, h.back, Number(h.store))); }
  /* @store @print */
  function holStart(v) { var l = holStores(v), mine = String(store()), bk = (v.pricebook && v.pricebook.stores) || {}; if (bk[mine] && bk[mine].parentStore != null && V2.stores.isRoute(mine, bk[mine].name)) mine = String(bk[mine].parentStore);
    var h = { store: l.some(function (s) { return s.id === mine; }) ? mine : (l[0] ? l[0].id : ''), close: '', back: '', line: '', run: null, picked: false, lineTyped: false }; holFill(v, h); return h; }
  /* @render */
  function holCtx(v) { var h = sh.hol || {}; return { close: h.close, back: h.back, store: h.store, stores: holStores(v), line: h.line, run: h.run, picked: h.picked }; }
  /* @input @print */
  function holChange(t) { var h = sh.hol; if (!h || !t) return; var v = views();
    if (t.id === 'sh-hol-line') { h.line = String(t.value || '').slice(0, 80); h.lineTyped = true; }
    else if (t.id === 'sh-hol-close' || t.id === 'sh-hol-back') { h[t.id === 'sh-hol-close' ? 'close' : 'back'] = String(t.value || ''); h.picked = true; holFill(v, h); }
    else if (t.id === 'sh-hol-store') { h.store = String(t.value || ''); holFill(v, h); }
    else return;
    holSaid(v); }
  /* @render @input */
  function holSaid(v) { var h = sh.hol; if (!h) return; var set = function (id, val) { var el = document.getElementById(id); if (el && String(el.value) !== String(val)) el.value = val; };
    set('sh-hol-close', h.close); set('sh-hol-back', h.back); set('sh-hol-line', h.line);
    var said = document.getElementById('sh-hol-said'); if (said) said.innerHTML = V2.board.holSaidHtml(holCtx(v)); }
  /* @print */
  function holPrint(v) { var h = sh.hol; if (!h) return; var rd = function (k) { var el = document.getElementById('sh-hol-' + k); return el && el.value != null ? String(el.value) : String(h[k] == null ? '' : h[k]); };
    var close = rd('close'), back = rd('back'), sid = rd('store'), line = rd('line'), why = V2.board.holCheck(close, back);
    if (why) { toast('🎄 ' + why + ' — nothing was printed', true); return; }
    var st = holStores(v).filter(function (s) { return s.id === sid; })[0]; if (!st) { toast('🎄 Pick the store — nothing was printed', true); return; }
    framePrint(null, V2.board.holPageHtml({ close: close, back: back, line: line, storeName: st.name, phone: st.phone }));
    toast('🖨 The print box opens — the sign for ' + st.name + ', one letter page; print as many as you need'); }
/* @fact @print @screen — the daily checklists, the quote screen, and who owes (src/app/10-checklists-and-quote.js) */
  /* @admin @fact @print */
  function shAct(act, b) {
    var v = views(), me = bdMe(v), id = b.dataset.id, adm = !!(me && V2.staff.can(me, 'admin', v.staff.rolePerms));
    if (act === 'sh-open') { bdFile(id, function (url) { if (!window.open(url, '_blank')) toast('📄 This window would not open a new one — use 🖨 Print', true); }); return; }
    if (act === 'sh-print') { bdPrint(id, 1, true); return; }
    if (act === 'sh-hol') { sh.hol = holStart(v); window.__v1modal(V2.board.holFormHtml(holCtx(v))); return; }
    if (act === 'sh-hol-print') { holPrint(v); return; }
    if (act === 'sh-hol-shut') { sh.hol = null; window.closeModal(); return; }
    if (act === 'sh-keep') { sh.arm = null; render(); return; }
    if (!adm) { toast('🔒 Signs & forms is changed by the owner or a manager — open Messages with their PIN', true); return; }
    if (act === 'sh-add') { if (sh.busy) { toast('📎 The file is still going to the hub — a moment', true); return; }
      var f = sh.draft.file; if (!f) { toast('📎 Choose the file first', true); return; }
      var title = String(sh.draft.title || '').trim().slice(0, 80) || String(f.name).replace(/\.[a-z0-9]{2,4}$/i, '').trim().slice(0, 80) || 'File';
      var sid = 'sf' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), p = { id: sid, title: title, fileId: f.id, name: f.name, by: String(me.name || '').slice(0, 60), ws: String(S.id || '').slice(0, 60), store: String(store()).slice(0, 8) };
      if (rec('shelf.added', sid, p, me.id)) { sh.draft = { title: '', file: null, auto: false, sending: '' }; bd.fold.shelf = true; toast('📄 On the shelf: ' + title + ' — every counter can open and print it'); syncNow(); } render(); return; }
    if (act === 'sh-rename') { var ir = (shelfNow().live || []).filter(function (x) { return x.id === id; })[0]; if (!ir) { toast('That file is already off the shelf'); render(); return; }
      askBox({ title: '✏️ Rename this sign', label: 'Its name on the shelf (up to 80 letters)', value: ir.title, required: true, ok: 'Save the new name' }, function (t) { var nt = String(t || '').trim(); if (!nt || nt === ir.title) return; if (nt.length > 80) { toast('A name is up to 80 letters. Nothing was changed.', true); return; }
        if (rec('shelf.retitled', id, { id: id, title: nt, was: String(ir.title).slice(0, 80), by: String(me.name || '').slice(0, 60) }, me.id)) { toast('✏️ Now called ' + nt); syncNow(); } render(); }); return; }
    if (act === 'sh-remove') { var it = (shelfNow().live || []).filter(function (x) { return x.id === id; })[0]; if (!it) { sh.arm = null; toast('That file is already off the shelf'); render(); return; }
      if (!b.dataset.sure || sh.arm !== id) { sh.arm = id; render(); return; }
      sh.arm = null; if (rec('shelf.removed', id, { id: id, title: String(it.title).slice(0, 80), by: String(me.name || '').slice(0, 60) }, me.id)) { toast('Taken off the shelf: ' + it.title + ' — the file leaves the hub'); syncNow(); } render(); return; }
  }
  document.addEventListener('input', function (bev) { var t = bev.target; if (!t) return; if (t.id === 'bd-text') bd.draft.text = t.value; else if (t.id === 'bd-reply') bd.replyText = t.value; else if (t.id === 'sh-title') { sh.draft.title = t.value; sh.draft.auto = false; } else if (t.id === 'sh-hol-line') holChange(t);     else if (t.id === 'rd-q') { rd.q = t.value; clearTimeout(rdT); rdT = setTimeout(function () { var rr = document.getElementById('rd-res'); if (rr) rr.innerHTML = rdResults(views()); }, 120); } else if (t.id && t.id.indexOf('rd-f-') === 0 && rd.form) rd.form[t.id.slice(5)] = t.value;     else if (t.dataset && t.dataset.bdCopies != null) { var l = t.dataset.bdList === 'bd-reply-file' ? bd.replyFiles : bd.draft.files, f = l[Number(t.dataset.bdCopies)]; if (f) f.copies = Math.max(1, Math.min(20, Math.round(Number(t.value) || 1))); } }, true);
  document.addEventListener('change', function (bev) { var t = bev.target; if (!t) return;
    if (t.id === 'bd-to' || t.name === 'bd-to') { bd.draft.to = t.value; if (t.value === 'all') bd.draft.with = []; render(); }
    else if (t.dataset && t.dataset.bdWith != null) { var wid = String(t.dataset.bdWith), wl = (bd.draft.with || []).filter(function (x) { return x !== wid; });
      if (t.checked) { if ((bd.draft.to || 'owner') === 'owner' && !wl.length) { var vO = views(), meO = bdMe(vO); ((vO.staff && vO.staff.employees) || []).forEach(function (e) { if (e && e.role === 'owner' && e.active !== false && (!meO || String(e.id) !== String(meO.id)) && String(e.id) !== wid && wl.indexOf(String(e.id)) < 0) wl.push(String(e.id)); }); } if (wl.indexOf(wid) < 0) wl.push(wid); }
      bd.draft.with = wl; render(); }
    else if (t.id === 'bd-new-file' || t.id === 'bd-reply-file') bdAttach(t);
    else if (t.id === 'sh-file') shAttach(t);
    else if (t.id && t.id.indexOf('sh-hol-') === 0) holChange(t); }, true);
  document.addEventListener('click', function (bev) { var s = bev.target && bev.target.closest ? bev.target.closest('summary') : null, d = s && s.parentElement; if (d && d.dataset && d.dataset.bdFold) bd.fold[d.dataset.bdFold] = !d.open; }, true);
  /* @sms @route @feedback @credit — Messages' buttons */
  function msgAct(act, b) {
    var id = b.dataset.id, v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null, who = (me && me.name) || '—';
    if (act === 'ms-failseen') { var fsrc = b.dataset.src || '', fok = true;
      if (!id || fsrc === 'delivery') { var fp = { by: who }; if (id) fp.sid = id; fok = rec('inbox.deliverySeen', id || 'all', fp); }
      if (fok && (!id || fsrc === 'text')) { var tp = { by: who }; if (id) tp.id = id; fok = rec('text.failSeen', id || 'all', tp); }
      if (fok) toast(id ? '✓ Seen' : '✓ All marked seen'); renderMessages(); syncNow(); return; }
    if (act === 'ms-yesok' || act === 'ms-yesall') {
      var ids = act === 'ms-yesok' ? [id] : v.customers.filter(function (c2) { return !c2.retired && (+c2.routeYesAt || 0) > 0 && c2.needsPickup && (+c2.routeYesReviewed || 0) !== (+c2.routeYesAt || 0); }).map(function (c2) { return c2.id; });
      var n = 0; ids.forEach(function (cid2) { var c2 = v.customers.filter(function (x) { return x.id === cid2; })[0]; if (c2 && rec('customer.edited', cid2, { custId: cid2, set: { routeYesReviewed: +c2.routeYesAt || Date.now() } })) n++; });
      if (act === 'ms-yesall' && n) toast('✓ ' + n + ' confirmed — they stay on the manifest'); renderMessages(); syncNow(); return; }
    if (act === 'ms-done' && b.dataset.kind === 'message') {
      var mm = logFold('inbox').byId.message.get(id), cc = mm && !mm.internal ? V2.messagesKit.custByPhone10(v.customers, mm.from) : null;
      if (cc && (+cc.routeYesAt || 0) > 0 && (+cc.routeYesReviewed || 0) !== (+cc.routeYesAt || 0)) rec('customer.edited', cc.id, { custId: cc.id, set: { routeYesReviewed: +cc.routeYesAt } }); }
    if (act === 'ms-done') { if (rec('inbox.resolved', id, { id: id, kind: b.dataset.kind, by: who })) toast(b.dataset.kind === 'request' ? 'Request dismissed' : '✓ Done'); renderMessages(); syncNow(); return; }
    if (act === 'ms-cust') { searchOpenCust(id); return; }
    if (act === 'ms-order') { window.routeOrder(id); return; }
    if (act === 'ms-reply') {
      var rm = logFold('inbox').byId.message.get(id); if (!rm) return;
      var rc = rm.custId ? v.customers.filter(function (x) { return x.id === rm.custId; })[0] : V2.messagesKit.custByPhone10(v.customers, rm.from);
      var to10 = String(rm.from || '').replace(/[^0-9]/g, '').slice(-10); if (to10.length !== 10) { toast('No mobile number to reply to', true); return; }
      askBox({ title: '📲 Reply to ' + (rc ? custName(rc) : to10), message: '“' + String(rm.body || '').slice(0, 300) + '”', label: 'Your reply', ok: 'Send' }, function (txt) {
        txt = String(txt || '').trim(); if (txt.length < 1) { toast('Type a reply first', true); return; }
        textOut('reply', rc ? rc.id : null, { sent: true, to: to10, body: (V2.shop.NAME+': ' + txt).slice(0, 1000) }, [], function (st, why) {
          if (st === 'sent' || st === 'queued' || st === 'waiting') { rec('inbox.resolved', id, { id: id, kind: 'message', by: who }); toast(st === 'queued' ? '🌙 Quiet hours — your reply goes after 8 AM' : st === 'waiting' ? '📶 No internet — your reply goes by itself once this tablet is back online' : '📲 Reply sent'); }
          else if (st === 'off') toast('Not sent — texting is switched off on the hub. Ask the owner to turn it back on.', true);
          else toast('Not sent: ' + (why || st), true);
          renderMessages(); });
      });
      return;
    }
    if (act === 'ms-accept') {
      var ib = logFold('inbox'), p = ib.byId.request.get(id); if (!p) return;
      var hs = V2.pickinbox.holdersOf(v.customers, p.phone, p.name);
      if (hs.length > 1) { toast('⚠ ' + hs.length + ' customers share ' + String(p.phone || '') + ' — open the right one on the route (👥 Everyone) and add the pickup there. The request stays open.', true); return; }
      var c = hs[0] || null, routes = (v.pricebook.routes && v.pricebook.routes.length) ? v.pricebook.routes : [V2.shop.ROUTE.name], sel = routes[0];
      var note = []; if (p.day) note.push('wants: ' + p.day); if (p.notes) note.push(p.notes); note = note.join(' · ');
      var ok;
      if (c) { var set = { needsPickup: true }; if (!c.route) set.route = sel; if (p.address && !c.address) set.address = p.address.slice(0, 200); if (note) set.routeNotes = ((c.routeNotes ? c.routeNotes + ' · ' : '') + note).slice(0, 500); ok = rec('customer.edited', c.id, { custId: c.id, set: set }); }
      else { var nm = String(p.name || '').trim().split(/\s+/), first = nm.shift() || (p.name || 'Customer'), cid = uid('c'); c = { id: cid, first: first, last: nm.join(' '), route: sel };
        var pl = { custId: cid, first: first.slice(0, 60), last: nm.join(' ').slice(0, 60), phones: [{ number: p.phone, primary: true, text: true }], store: String(routeStoreId(v) || ''), route: sel, needsPickup: true };     if (p.address) pl.address = p.address.slice(0, 200); if (note) pl.routeNotes = note.slice(0, 500);
        ok = rec('customer.created', cid, pl); }
      if (ok && rec('inbox.resolved', id, { id: id, kind: 'request', by: who })) toast('✓ Added ' + custName(c) + ' to ' + (c.route || sel));
      renderMessages(); syncNow(); return;
    }
    if (act === 'ms-credit') {
      if (!(me && me.role === 'owner')) { toast('🔒 The owner gives the review credit', true); return; }
      var ib2 = logFold('inbox'), fb = ib2.byId.feedback.get(id), rvC = V2.shopform.reviewCents(v.pricebook); if (!fb) return;
      var c2 = V2.messagesKit.custByPhone10(v.customers, fb.phone);
      if (!c2 && !b.dataset.s) {
        var sts2 = Object.keys(v.pricebook.stores || {}).filter(function (k) { return !v.pricebook.stores[k].retired && !V2.stores.isRoute(k, v.pricebook.stores[k].name); });
        cardBox('<div style="font-size:36px">🏪</div><h2>' + esc(fb.name || 'This reviewer') + ' isn\'t in the system yet</h2><p>Add them, and give the $' + rvC / 100 + ' credit? <b>Which store is theirs?</b></p><div class="row" style="justify-content:center">' +
          sts2.map(function (k) { return '<button class="go" data-act="ms-credit" data-id="' + esc(id) + '" data-s="' + esc(k) + '">' + esc(storeName(k)) + '</button>'; }).join('') + '<button class="plain" data-act="card-close">Cancel</button></div>'); return; }
      if (!c2) { cardBox(''); var nm2 = String(fb.name || '').trim().split(/\s+/), f2 = nm2.shift() || (fb.name || 'Customer'), cid2 = uid('c'); if (!rec('customer.created', cid2, { custId: cid2, first: f2.slice(0, 60), last: nm2.join(' ').slice(0, 60), phones: [{ number: fb.phone, primary: true, text: true }], store: String(b.dataset.s) })) return; c2 = { id: cid2, first: f2 }; }
      if (c2.feedbackRewardedAt && (Date.now() - c2.feedbackRewardedAt < 90 * 86400000) && !confirm((c2.first || '') + ' was already rewarded in the last 90 days. Give another $' + rvC / 100 + ' anyway?')) return;
      if (rec('credit.issued', c2.id, { custId: c2.id, cents: rvC, reason: 'Feedback $' + rvC / 100 + ' credit (' + fb.stars + '★)' }) && rec('customer.edited', c2.id, { custId: c2.id, set: { feedbackRewardedAt: Date.now() } }) && rec('inbox.resolved', id, { id: id, kind: 'feedback', by: who, credited: true })) toast('✓ $' + rvC / 100 + ' credit added for ' + (c2.first || ''));
      renderMessages(); syncNow();
    }
  }

  var ckDate = null;
  /* @checklist — the checklist kit */
  function ckKit(v) { return V2.checklistKit.kitFor(logFold('checklist'), v.staff, v.pricebook, { store: store(), empId: op && op.empId, date: ckDate, window: window }); }
  /* @checklist @render @screen */
  function renderChecklistTab() { var v = views(), k = ckKit(v); main('<div class="card v1rep v1ck">' + k.renderChecklist() + '</div>'); }
  /* @checklist @fact — writes a checklist task back whole with a change applied */
  function ckTaskFact(t, change) { var x = JSON.parse(JSON.stringify(t)); Object.keys(change).forEach(function (key) { if (change[key] === undefined) delete x[key]; else x[key] = change[key]; }); return rec('checklist.task', x.id, x); }
  /* @checklist — ticks or unticks one task for its day under the person working */
  window.toggleTask = function (tid, iso) {
    var v = views(), k = ckKit(v), t = logFold('checklist').taskById.get(tid); if (!t) return;
    var b = k.ckBucket(t, iso), was = k.ckDone(t, iso);
    rec('checklist.mark', b, was ? { bucket: b, taskId: tid, done: false } : { bucket: b, taskId: tid, done: true, by: (k.me && k.me.name) || 'Front Counter', at: Date.now() }); renderChecklistTab(); syncNow();
  };
  /* @checklist @input */
  var ckSign = null;
  /* @checklist @timeclock */
  window.signOffShift = function () {
    var v = views(), me = op ? op.empId : null;
    ckSign = V2.checklistKit.kitFor(logFold('checklist'), v.staff, v.pricebook, { store: store(), empId: me, date: ckDate, window: window, askText: askBox,
      modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); }, go: function () { ckSign = null; renderChecklistTab(); },
      logEvent: function (type, detail) { rec('audit.noted', 'noted', { type: String(type || '').slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }, me); },
      onSave: saveAs(function () { return me; }) });
    ckSign.signOffShift();
  };
  /* @checklist */
  window.signoffMark = function (i, complete) { if (ckSign) ckSign.signoffMark(i, complete); };
  /* @checklist — sets or clears a weekday a task is off */
  window.ckSkipDay = function (tid, wd) { var t = logFold('checklist').taskById.get(tid); if (!t) return; var off = (t.off || []).slice(), i = off.indexOf(wd); if (i >= 0) off.splice(i, 1); else off.push(wd); ckTaskFact(t, { off: off.length ? off : undefined }); renderChecklistTab(); syncNow(); };
  /* @checklist @archive — retires a task or brings it back, with who and when */
  window.ckRetireToggle = function (tid) { var t = logFold('checklist').taskById.get(tid); if (!t) return; var v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null; ckTaskFact(t, { retired: t.retired ? undefined : { at: Date.now(), by: (me && me.name) || '—' } }); renderChecklistTab(); syncNow(); };
  /* @checklist @permission */
  window.loginThen = function () { toast('Open the Checklist tab with your PIN', true); };

  var qtLines = [], qtKit = null;
  /* @quote @render @screen — the Quote screen */
  function renderQuote() {
    var v = views();
    qtKit = V2.quote.kitFor(v.pricebook, { store: store(), lines: qtLines, window: window, document: document,
      toast: function (m) { toast(m); },
      askText: function (o, cb) { askBox(o, cb); },
      receiptModal: function (title, text) { var pk = V2.print.kitFor(v.pricebook, v.customers), pq = pk.PC('quote') || {}; sendToPrinter({ text: text, rack: '', qr: '', store: pk.storeFamily(Number(store()) || 1), copies: pq.copies || 1, doc: 'quote' }, true); } });
    if (document.getElementById('quoteLines')) { qtKit.refreshQuoteLines(); return; }
    main('<div class="card v1rep v1quote">' + qtKit.renderQuote() + '</div>');
  }
  /* @quote @nav — the quote pad clears itself on the way out */
  function quoteLeave(t) { if (tab !== 'quote' || t === 'quote' || !qtLines.length) return; qtLines.length = 0; toast('🧮 Quote cleared — fresh pad for the next one'); }
  ['setPickSv', 'filterItems', 'addQuoteLine', 'setQuoteQty', 'removeQuoteLine', 'clearQuote', 'toggleQuoteUp', 'printQuote', 'addQuoteWF', 'addQuoteWFLoad', 'setQuoteLbs'].forEach(function (n) { window[n] = function () { if (qtKit) return qtKit[n].apply(null, arguments); }; });
  /* @price @print — the price list */
  window.previewPriceList = function () { V2.pricelist.kitFor(views().pricebook, { modal: function (h) { window.__v1modal(h); }, window: window, logoHdr: function () { return '<div style="text-align:center;margin:4px 0">' + V2.stores.logo('alt="" style="max-width:220px"') + '</div>'; } }).previewPriceList(); };
  /* @price @email @switch — e-mails the price list to an address typed in, through the hub's mail */
  window.emailPriceList = function () { askBox({ title: '📋 Email the price list', label: 'Which address?', ok: 'Send' }, function (to) { to = String(to || '').trim(); if (!to) return; if (!/.+@.+\..+/.test(to)) { toast('That doesn\'t look like an email address', true); return; }
    var text = V2.pricelist.kitFor(views().pricebook, {}).priceListText(); window.closeModal();
    fetch('/v2/email', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, to: to, subject: V2.shop.NAME+' — price list', text: text }) }).then(function (r) { return r.json(); }).then(function (j) { return j && j.pin && j.door1093 ? pinRetry1093(j, '/v2/email', { to: to, subject: V2.shop.NAME+' — price list', text: text }) : j; })
      .then(function (j) { if (j && j.ok) rec('audit.logged', 'station', { job: 'station', type: 'Price list emailed', detail: String('to ' + to).slice(0, 600) }, op ? op.empId : null);
        toast(j && j.ok ? '📋 Price list sent to ' + to : j && j.off ? 'Not sent — e-mail is switched off on the hub. Ask the owner to turn it back on.' : '⚠ Not sent: ' + ((j && j.error) || 'no answer'), !(j && j.ok)); }, function () { toast('⚠ Could not reach the hub', true); }); }); };

  var owed = { scope: 'all', collect: null, view: null, mode: null }, owedW = {};
  /* @ar @collections — the Money owed kit */
  function owedKit(v) { var me = op ? V2.employees.emp(v.staff, op.empId) : null, ppk = null;
    return V2.ar.kitFor(v.pricebook, v.orders, v.customers, v.money, logFold('till'), logFold('collections'), { arStore: owed.scope, window: owedW, isOwner: !!(me && me.role === 'owner'),
      logEvent: function (type, detail) { if (String(type).indexOf('Statement') === 0) rec('audit.logged', 'station', { job: 'station', type: String(type).slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }, me ? me.id : null); },
      payActive: function () { return V2.cardonfile.payActiveFor(cardsHub.on); },
      cardHeldOf: typeof hubHeldOf1053 === 'function' ? hubHeldOf1053 : undefined,
      modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m, /^⚠/.test(m)); }, alert: function (m) { window.alert(m); }, confirm: function (m) { return window.confirm(m); }, document: document,
      empName: function () { return (me && me.name) || ''; }, go: function () { render(); }, can: function (r) { return !!me && V2.staff.can(me, r, v.staff.rolePerms); }, denyMsg: function () { toast('🔒 Not allowed for your role', true); },
      receiptText: function (o) { var o2 = orderById(v, o.id); return o2 ? (ppk || (ppk = V2.print.paperKit(v.pricebook, v.customers, v.money, v.cards)))(o2) : ''; },
      printStatementPage: function (cid) { owedStatement(cid, 'print'); }, store: store(),
      smsGreetName: function (c) { var tk = V2.texts.kitFor(v.pricebook, v.orders, v.customers, v.money); return tk.smsGreetName(tk.custById[c.id] || c); },
      drawerCheckedIn: function () { return pkDrawer(v); }, requireDrawer: function () { if (pkDrawer(v)) return true; toast('💵 Count a drawer in first — cash goes in the drawer', true); return false; },
      post: function (path, body) { return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken }, body)) }).then(function (r) { return r.json(); }).then(function (j) { return j && j.pin && j.door1093 ? pinRetry1093(j, path, body) : j; }); },
      onSave: saveAs(function () { return me ? me.id : null; }) }); }
/* @collections @money @card — collecting what is owed: statements, credit first, cash, card on file (src/app/11-money-owed.js) */
  /* @ar @render */
  function owedStatementsHtml(v) {
    owedW.__disc = window.__disc = window.__disc || {};
    var k = V2.ar.kitFor(v.pricebook, v.orders, v.customers, v.money, logFold('till'), logFold('collections'), { arStore: owed.scope, window: owedW, backBar: function (t) { return '<div class="row"><button class="plain" data-act="ow-back">← Money owed</button></div><h2>' + t + '</h2>'; } });
    return '<div class="card v1rep">' + k.renderStatements() + '</div>';
  }
  /* @ar @collections @render — the Money owed tab */
  function renderOwed() {
    var v = views(), k = owedKit(v);
    if (owed.collect) { main(owedCollectHtml(v, k, owed.collect)); return; }
    if (owed.view === 'pnp') {
      main('<div class="card v1rep">' + pkKit(v, { backBar: function (t) { return '<div class="row"><button class="plain" data-act="ow-back">← Money owed</button></div><h2>' + t + '</h2>'; } }).renderPNP() + '</div>');
      return;
    }
    if (owed.view === 'statements') { main(owedStatementsHtml(v)); return; }
    main('<div class="card v1rep"><h2>🧾 A/R — monthly accounts</h2>' + k.arDashBody() + '</div>');
  }
  /* @money @collections */
  function owedCreditFirst(cid) { var ak = owedKit(views()), ac = ak.custById[cid]; if (ac && ak.creditToDebts(ac) > 0) { ak.saveDB(); return true; } return false; }
  /* @money @collections — open Money owed → 💵 Collect for one customer */
  function owedCollect(cid) { var fresh = owed.collect !== cid; if (fresh) { owedW.__arcSel = {}; owed.mode = null; owed.shown = null; } owedCreditFirst(cid); /* @money */
    if (fresh) { try { var k0 = owedKit(views()), c0 = k0.custById[cid]; if (c0) k0.arcSeedStmtDefault(c0); } catch (e) {} }
    owed.collect = cid; if (tab !== 'owed') { leaveTab('owed'); if (op && op.tab === tab) op.tab = 'owed'; tab = 'owed'; } render(); window.scrollTo(0, 0); }
  /* @ar @collections @render */
  function owedCollectHtml(v, k, cid) {
    var c = k.custById[cid]; if (!c) return '<div class="card"><p class="muted">Customer not found.</p></div>';
    var S1 = k.arCollectSel(cid), h = '<div class="card v1rep"><div class="row"><button class="plain" data-act="ow-back">← Money owed</button></div><h2>💵 Collect · ' + custNameLink(c) + '</h2>' + custPrefsLine(c) + '<div class="muted">' + esc(c.phone || '') + (c.isAccount ? ' · ACCOUNT' : '') + '</div>';
    if (!S1.rows.length && S1.otherAll <= 0.005) return h + '<p class="muted" style="margin-top:10px">✓ Nothing owed — all caught up.</p></div>';
    var g = k.arcStmtGroups(c), selG = owedW.__arcSel || {}, allOn = function (ids) { return ids.length > 0 && ids.every(function (id) { return selG[id] !== false; }); };
    var grp = function (key, on, label, sub) { return '<div class="list-item" data-act="ow-grp" data-key="' + esc(key) + '" style="cursor:pointer;background:' + (on ? '#eaf3ff' : '#f6f7f9') + '"><div><b>' + (on ? '☑' : '☐') + ' ' + label + '</b> <span class="muted">' + sub + '</span></div></div>'; };
    if (g.stmts.length) {
      h += '<h3>📄 Pick by statement</h3>';
      g.stmts.forEach(function (s) { var r = s.rec; h += grp(s.key, allOn(s.ids), 'Statement' + (r.label ? ' — ' + esc(r.label) : ''), 'sent ' + owedDay(r.at) + ' · billed ' + money(Math.round((r.amt || 0) * 100)) + ' · ' + s.ids.length + ' invoice' + (s.ids.length === 1 ? '' : 's') + ' still open'); });
    }
    if (g.current.length && (g.stmts.length || c.isAccount)) h += grp('cur', allOn(g.current), 'Current — not on a statement yet', g.current.length + ' invoice' + (g.current.length === 1 ? '' : 's'));
    var allIds = S1.rows.map(function (r) { return r.o.id; }).concat(S1.otherAll > 0.005 ? ['__other'] : []);
    h += '<div class="row" style="justify-content:space-between;align-items:center"><h3>🧾 Owed — tap to include / leave out</h3><button class="plain" data-act="ow-grp" data-key="all">' + (allOn(allIds) ? '☐ Uncheck all' : '✓ Check all') + '</button></div>';
    if (S1.covered > 0.005) h += '<div class="pk-warn">⚠ ' + money(Math.round(S1.covered * 100)) + ' of these orders is <b>already covered by payments on file</b>. Only the true balance — <b>' + money(Math.round(S1.balance * 100)) + '</b> — can be collected.</div>';
    if (S1.held > 0.005) h += '<div class="pk-warn">⚠ ' + money(Math.round(S1.held * 100)) + ' of the balance is <b>HELD</b> — a card charge with no confirmed answer (its ⚠ record on the chase list). It is not collected here until it is looked up.</div>';
    S1.rows.forEach(function (r) { var on = r.sel, amt = !on ? money(Math.round(r.open * 100)) : (r.take <= 0.005 ? '<span class="muted">covered ✓</span>' : (r.take < r.open - 0.005 ? money(Math.round(r.take * 100)) + ' <span class="muted">of ' + money(Math.round(r.open * 100)) + '</span>' : money(Math.round(r.take * 100))));
      h += '<div class="list-item" data-act="ow-tick" data-id="' + esc(r.o.id) + '" style="cursor:pointer' + (on && r.take > 0.005 ? '' : ';opacity:.45') + '"><div><b>' + (on ? '☑' : '☐') + ' ' + esc(r.o.number) + '</b> <span class="muted">' + (r.o.kind === 'washfold' ? esc(V2.pricing.wfQty(r.o, 'pc')) : (((r.o.lines || []).length || r.o.pieceCount || 0) + ' pc')) + owedWhen(v, r.o) + (r.offBal ? ' · on the chase list' : '') + '</span></div><b class="num">' + amt + '</b></div>'; });
    if (S1.otherAll > 0.005) { var oOn = (owedW.__arcSel || {}).__other !== false; h += '<div class="list-item" data-act="ow-tick" data-id="__other" style="cursor:pointer' + (oOn ? '' : ';opacity:.45') + '"><div><b>' + (oOn ? '☑' : '☐') + ' Older balance</b> <span class="muted">not tied to a listed order</span></div><b class="num">' + money(Math.round(S1.otherAll * 100)) + '</b></div>'; }
    var tot = Math.round(S1.total * 100), fee = cardFeeOf(v, tot);
    h += '<div class="pk-sum"><b class="big num">Collect ' + money(tot) + '</b></div>';
    if (!(tot > 0)) return h + '<p class="muted" style="margin-top:6px">Nothing ticked — tick what they are paying, or ✓ Check all.' + (c.isAccount ? ' An account starts with only what a statement billed.' : '') + '</p></div>';
    if (owed.mode === 'check') return h + '<form data-form="owcheck" data-id="' + esc(cid) + '" class="pk-tender"><p style="margin:4px 0"><b>🧾 Check — ' + money(tot) + '</b> <span class="muted">' + esc(owedWhat(S1)) + '</span></p>' +
      '<div class="row"><label>Check number — required<input name="no" inputmode="numeric" autocomplete="off" required style="width:140px"></label></div>' +
      '<label style="cursor:pointer"><input type="checkbox" name="idnoted" style="width:auto"> Customer is here — I wrote the DL #, DOB &amp; expiration on the check</label><p class="help" style="margin:2px 0 6px">A check that came in the mail: leave the box unticked.</p>' +
      '<button class="go">Complete ' + money(tot) + '</button> <button type="button" class="plain" data-act="ow-mode">Back</button></form></div>';
    var drawer = pkDrawer(v), cof = owedCof(v, cid);
    if (!drawer) h += '<div class="pk-warn"><b>💵 No cash drawer checked in — ' + esc(storeName(store())) + '</b><br>Cash and checks need the drawer counted in. <b>A card still works.</b></div>';
    if (cof) h += V2.cardonfile.cardWarnHtml(cof.card, function () { return cofOkAt(v)(cof.card, cid); });
    h += '<div class="row pk-tender">' + (drawer ? '<button class="go" data-act="ow-cash" data-id="' + esc(cid) + '">💵 Cash ' + money(tot) + '</button><button class="plain" data-act="ow-mode" data-mode="check">🧾 Check</button>' : '') +
      '<button class="plain" data-act="ow-cardask" data-how="reader" data-id="' + esc(cid) + '">💳 Card ' + (V2.owncard.own() ? '' : '(reader) ') + money(tot + fee) + '</button>' + (V2.owncard.own() ? '' : '<button class="plain" data-act="ow-cardask" data-how="keyed" data-id="' + esc(cid) + '" title="A card read over the phone — keyed on the reader\'s own keypad, charged once, never saved">⌨️ Card over the phone ' + money(tot + fee) + '</button>') +
      (cof ? '<button class="plain" style="background:#11314f;color:#fff" data-act="ow-cardask" data-how="cof" data-id="' + esc(cid) + '">💳 On file ' + esc(cof.mask) + (cof.card.unverified ? ' ⚠' : '') + ' ' + money(tot + fee) + '</button>' : '') + '</div>' +
      (fee ? '<p class="help" style="text-align:right">Card total includes the ' + money(fee) + ' card fee.</p>' : '');
    if (cardsHub.on) h += '<div class="row" style="justify-content:flex-end;margin-top:8px"><button class="plain" data-act="ow-paylink" data-id="' + esc(cid) + '" title="They pay on the card processor\'s secure page — charged once, the card is never saved">💵 Text / email a pay link — ' + money(tot) + ' ticked</button></div>';
    return h + '</div>';
  }
  /* @render — a moment as M-D-YY for the Collect screen's rows and statements */
  function owedDay(ms) { var d = new Date(ms); return isNaN(d) ? '' : (d.getMonth() + 1) + '-' + d.getDate() + '-' + String(d.getFullYear()).slice(-2); }
  /* @render @order — a Collect row's date */
  function owedWhen(v, o1) { var o2 = orderById(v, o1.id); return (o2 && o2.pickedAt) ? ' · picked up ' + owedDay(o2.pickedAt) : (o1.createdAt ? ' · taken ' + owedDay(o1.createdAt) : ''); }
  /* @ar @collections — what a tender is paying, in words */
  function owedWhat(S1) { var n = (S1.sel || []).length; return n + ' invoice' + (n === 1 ? '' : 's') + (S1.other > 0.004 ? ' + older balance' : ''); }
  /* @card @collections — the customer's default saved card for Collect's 💳 On file */
  function owedCof(v, cid) { if (!cardsHub.on) return null; try { var k = cofKit(v), kc = k.custById[cid], card = kc ? k.defaultCard(kc) : null; return (card && card.token) ? { k: k, kc: kc, card: card, mask: k.payCardBrandMask(card) } : null; } catch (e) { return null; } }
  /* @money @collections — every tender's first step */
  function owedReady(cid, how) {
    var v = views(); if (owedCreditFirst(cid)) { v = views(); if (!(owedKit(v).arCollectSel(cid).total > 0.005)) { toast('✅ Paid from store credit — nothing left to collect'); owedW.__arcSel = {}; owed.collect = null; owed.mode = null; render(); syncNow(); return null; } }
    if ((how === 'cash' || how === 'check') && !pkDrawer(v)) { toast('💵 Count a drawer in first — cash and checks go in the drawer', true); return null; }
    var k = owedKit(v), S1 = k.arCollectSel(cid), tot = Math.round(S1.total * 100);
    if (!(tot > 0)) { toast('Nothing selected to collect', true); render(); return null; }
    owed.shown = tot; return { v: v, k: k, S1: S1, tot: tot, fee: cardFeeOf(v, tot), c: k.custById[cid] || {}, what: owedWhat(S1) };
  }
  /* @money @collections — the Complete step's guard */
  function owedMoved(cid) { var tot = Math.round(owedKit(views()).arCollectSel(cid).total * 100); if (owed.shown != null && tot === owed.shown) return false; window.closeModal(); owed.mode = null; owed.shown = null; toast('⚠ The amount changed since you opened it — check the screen and try again', true); render(); return true; }
  /* @money @collections @drawer */
  function owedCashRnd(cid) { var pl = V2.ar.collectPlan(owedKit(views()), cid, 'cash', { store: store() }); return pl.refused ? { payCents: 0, roundCents: 0 } : V2.money.cashRoundSale(pl.total, pl.facts); }
  /* @money @collections @drawer — the cash box's Complete */
  window.owedCashDone = function () { var cid = owed.collect; if (!cid) return; var orr0 = owedCashRnd(cid), due = orr0.payCents,     el = document.getElementById('cashin'), got = Math.round(cashKit().cashParse(el ? el.value : '', due / 100) * 100);
    due = V2.money.cashTendered(orr0.payCents - orr0.roundCents, got, orr0).payCents;
    if (got < due) { toast('Cash received is less than the total', true); return; }
    if (!pkDrawer(views())) { toast('Count the drawer in first', true); return; }
    if (owedMoved(cid)) return;
    window.closeModal(); owed.got = got; var okR = owedRecord(cid, 'cash'); owed.got = null; if (!okR) return;
    if (got > due) window.__v1modal('<div style="text-align:center"><div style="font-size:40px">💵</div><h2>Collected ' + money(due) + ' cash</h2>' + (owed.lastRound ? V2.drawer.cashRoundLine(owed.lastOwed, owed.lastRound) : '') + '<div style="font-size:34px;font-weight:800;color:#2e8b57">' + V2.money.changeWords(got - due, got) + '</div><p class="muted">cash ' + money(got) + ' · due ' + money(due) + '</p></div><div class="row end"><button class="btn" onclick="closeModal()">Done</button></div>');
  };
  /* @money @collections @card — the card's Go after "charge $X?" */
  window.owedCardGo = function (how) { var cid = owed.collect; if (!cid) return; if (owedMoved(cid)) return; window.closeModal(); owedCardRun(cid, how === 'cof' ? 'cof' : how === 'keyed' ? 'keyed' : 'reader'); };
  /* @money @collections @card — runs the card for what is ticked now */
  function owedCardRun(cid, how) {
    var v = views(), k = owedKit(v), S1 = k.arCollectSel(cid), tot = Math.round(S1.total * 100), fee = cardFeeOf(v, tot), c = k.custById[cid] || {};
    if (!(tot > 0)) { toast('Nothing to collect — nothing was charged'); render(); return; }   /* @money */
    var pre = planRefusal(V2.ar.collectPlan(k, cid, 'card', { store: store(), cp: { orderid: 'PREFLIGHT', retref: 'PREFLIGHT', last4: '0000' }, fee: fee }).facts || []);   /* @card */
    if (pre) { toast('❌ This collection could not be recorded (' + pre + ') — nothing was charged', true); return; }
    if (how !== 'cof') { runCard(tot + fee, { cid: cid, orderId: '', who: (c.first || '') + ' ' + (c.last || ''), entry: how === 'keyed' ? 'keyed' : undefined, parts: owedParts1053(S1, fee) }).then(function (res) { if (!res) return; owedRecord(cid, 'card', { cp: { orderid: res.orderid, retref: res.ref, last4: res.last4 }, fee: fee, expect: tot }); }); return; }
    var cf = owedCof(v, cid); if (!cf) { toast('No card on file', true); return; } if (!cf.k.chargeGuard()) return;
    window.__v1modal('<h2>💳 Charging…</h2><p style="text-align:center">📲 ' + esc(cf.mask) + ' · ' + money(tot + fee) + '</p>');
    var ids = S1.sel.map(function (r) { return r.o.id; }).sort().join(',') || 'other', named = S1.sel.map(function (r) { return 'ar:' + r.o.id; }).concat(S1.other > 0.005 ? ['ar:other'] : []);
    var go = function (key, again) { cf.k.chargeSavedCard(cf.kc, cf.card, tot + fee, Object.assign({ orderIds: named }, again ? { cof: 'M', cofscheduled: 'N', idem: key, handBack1053: true } : { cof: 'M', cofscheduled: 'N', idem: key })).then(function (res) {    
      if (!again && res && res.cardHeld && !res.alreadyBooked && !res.bookingNow && V2.cardonfile.arcSameIntent1053(res.heldKey, key)) { go(res.heldKey, true); return; }
      try { cf.k.saveDB(); } catch (e) {}
      window.closeModal();
      if (res && res.status === 'approved') { owedRecord(cid, 'card', { cp: { orderid: res.orderid, retref: res.ref || res.retref, last4: res.last4 || cf.card.last4 }, fee: fee, expect: tot, auth: res.auth }); return; }
      cf.k.payDeclineModal(res, 'Card on file declined', '<button class="btn" onclick="closeModal()">Back</button>');
    }, function () { window.closeModal(); toast('⚠ The card answer was lost — check the card log before charging again', true); }); };
    go(cf.k.idemKey('arcollect', [cid, ids, tot + fee, cf.k.payNonce(cid)]), false);
  }
  /* @card @money @ar */
  function owedParts1053(S1, fee) { var c2 = function (d) { return Math.round((Number(d) || 0) * 100); }, ar = (S1.sel || []).map(function (r) { var q = { orderId: r.o.id, cents: c2(r.take), ar: true }; if (r.offBal) q.offBal = true; return q; });
    if (S1.other > 0.005) ar.push({ cents: c2(S1.other), ar: true });
    return pkCardParts({ per: [], arParts: ar.filter(function (q) { return q.cents > 0; }) }, fee); }
  /* @money @collections @card — record a collection */
  function owedRecord(cid, how, extra) {
    var v = views(), k = owedKit(v), who = op ? V2.employees.emp(v.staff, op.empId) : null;
    var plan = V2.ar.collectPlan(k, cid, how, Object.assign({ store: store(), by: who ? who.name : '—', at: Date.now() }, extra || {}));
    if (plan.refused) { toast(plan.refused, true); return false; }
    var rnd = how === 'cash' ? V2.money.cashRoundSale(plan.total, plan.facts) : { payCents: plan.total, roundCents: 0 }; if (how === 'cash' && owed.got != null) rnd = V2.money.cashTendered(plan.total, owed.got, rnd); owed.lastOwed = plan.total; owed.lastRound = rnd.roundCents;
    if (rnd.roundCents) plan = Object.assign({}, plan, { facts: V2.money.cashRoundFacts(plan.facts, { roundCents: rnd.roundCents, owed: plan.total, custId: cid, store: store() }) });
    if (extra && extra.expect != null && extra.expect !== plan.total) { cardFlowBroke(cid, '', { orderid: extra.cp && extra.cp.orderid, ref: extra.cp && extra.cp.retref, auth: extra.auth, cents: extra.expect + (extra.fee || 0) }, 'The amount changed while the card was running — ' + money(extra.expect + (extra.fee || 0)) + ' was charged, ' + money(plan.total) + ' is owed now. Nothing was recorded'); return false; }   /* @card */
    if (how === 'card' && extra && extra.cp) { if (!recCardSale(cid, '', plan.facts, { orderid: extra.cp.orderid, ref: extra.cp.retref, auth: extra.auth, cents: plan.total + (extra.fee || 0) })) { render(); return false; } }   /* @card */
    else for (var i = 0; i < plan.facts.length; i++) { var fx = plan.facts[i]; if (!rec(fx.type, fx.key, fx.payload)) { render(); return false; } }
    owedW.__arcSel = {}; owed.collect = null; owed.mode = null; owed.shown = null;
    toast('✅ Collected ' + money(rnd.payCents) + ' · ' + (how === 'card' ? 'Card' : how === 'check' ? 'Check' : 'Cash') + (rnd.roundCents ? ' · 🪙 cash rounding ' + (rnd.roundCents < 0 ? '−' : '+') + money(Math.abs(rnd.roundCents)) + ' (' + money(plan.total) + ' owed)' : ''));
    render(); syncNow(); return true;
  }
  /* @money @collections — the Collect screen's buttons */
  function owedAct(act, b) {
    if (act === 'ow-back') { if (owed.collect) owed.collect = null; else owed.view = null; owed.mode = null; render(); return; }
    if (act === 'ow-collect') { owedCollect(b.dataset.id); return; }
    if (act === 'ow-tick') { owedW.__arcSel = owedW.__arcSel || {}; var key = b.dataset.id; if (owedW.__arcSel[key] === false) delete owedW.__arcSel[key]; else owedW.__arcSel[key] = false; owed.mode = null; render(); return; }
    if (act === 'ow-grp') {
      var kg = owedKit(views()), cg = kg.custById[owed.collect]; if (!cg) return; var gg = kg.arcStmtGroups(cg), gk = b.dataset.key; owedW.__arcSel = owedW.__arcSel || {};
      var gids = gk === 'all' ? (function () { var S2 = kg.arCollectSel(owed.collect); return S2.rows.map(function (r) { return r.o.id; }).concat(S2.otherAll > 0.005 ? ['__other'] : []); })() : gk === 'cur' ? gg.current : ((gg.stmts.filter(function (s) { return s.key === gk; })[0] || {}).ids || []);
      var gon = gids.length > 0 && gids.every(function (id) { return owedW.__arcSel[id] !== false; });
      gids.forEach(function (id) { if (gon) owedW.__arcSel[id] = false; else delete owedW.__arcSel[id]; }); owed.mode = null; render(); return; }
    if (act === 'ow-mode') { if (b.dataset.mode === 'check' && !owedReady(owed.collect, 'check')) return; owed.mode = b.dataset.mode || null; if (!owed.mode) owed.shown = null; render(); var ci = byName(document.querySelector('form[data-form=owcheck]'), 'no'); if (ci) ci.focus(); return; }
    if (act === 'ow-cash') {
      var rc = owedReady(b.dataset.id, 'cash'); if (!rc) return; var orr = owedCashRnd(b.dataset.id), due = orr.payCents / 100; cashSt.__cashDue = due; cashSt.__cashOwed = orr.roundCents ? (orr.payCents - orr.roundCents) / 100 : null; cashW.__cashGot = null; cashW.__cashChange = null;
      window.__v1modal('<h2>💵 Cash — ' + esc(custName(rc.c)) + '</h2><p class="muted" style="margin-top:-6px">' + esc(rc.what) + '</p><p>Amount due: <b class="big-num">' + money(orr.payCents) + '</b></p>' + V2.drawer.cashRoundLine(rc.tot, orr.roundCents) +
        '<label>Cash received</label><input id="cashin" inputmode="decimal" autofocus oninput="cashCalc()" placeholder="e.g. 20.00" style="font-size:22px;padding:12px">' +
        '<div class="row" style="flex-wrap:wrap;margin-top:8px">' + cashKit().cashQuickButtons(due) + '</div>' +
        '<div id="changeBox" class="muted" style="text-align:center;margin-top:14px;font-size:16px">Enter cash received to see the change</div>' +
        '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green big" id="cashDone" onclick="owedCashDone()">Complete ▶</button></div>');
      var cin = document.getElementById('cashin'); if (cin) cin.focus(); return; }
    if (act === 'ow-cardask') {
      var cid3 = b.dataset.id, how3 = b.dataset.how === 'cof' ? 'cof' : b.dataset.how === 'keyed' ? 'keyed' : 'reader', rk = owedReady(cid3, how3); if (!rk) return;
      var cf = how3 === 'cof' ? owedCof(rk.v, cid3) : null; if (how3 === 'cof' && !cf) { toast('No card on file', true); return; }
      var chg = rk.tot + rk.fee;
      window.__v1modal('<h2>' + (how3 === 'cof' ? '💳 Charge the card on file?' : how3 === 'keyed' ? '⌨️ Key the card on the reader?' : (V2.owncard.own() ? '💳 Take the card?' : '💳 Run the card on the reader?')) + '</h2>' + (how3 === 'keyed' ? '<p class="muted" style="margin-top:-6px">Over the phone: type the card number and expiration on the <b>reader\'s keypad</b> — never on this screen. Charged once, not saved.</p>' : '') + '<p><b>' + esc(custName(rk.c)) + '</b>' + (cf ? ' · ' + esc(cf.mask) + (cf.card.unverified ? ' ⚠' : '') : '') + '</p><p class="muted" style="margin-top:-6px">' + esc(rk.what) + '</p>' +
        '<p>Charge <b class="big-num">' + money(chg) + '</b>' + (rk.fee ? ' <span class="muted">(includes the ' + money(rk.fee) + ' card fee)</span>' : '') + '</p>' +
        '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green big" onclick="owedCardGo(\'' + how3 + '\')">💳 Charge ' + money(chg) + ' ▶</button></div>'); return; }
    if (act === 'ow-paylink') {
      var cid5 = b.dataset.id; if (!cardsHub.on) { toast('💳 Cards are off on the hub', true); return; } window.__arcCid = cid5; window.__arcSel = Object.assign({}, owedW.__arcSel || {}); window.payLinkAsk(cid5, true); return; }
    if (act === 'ow-pay') {
      var how = b.dataset.how, cid = b.dataset.id, v = views();
      if (owedCreditFirst(cid)) { v = views(); if (!(owedKit(v).arCollectSel(cid).total > 0.005)) { toast('✅ Paid from store credit — nothing left to collect'); owedW.__arcSel = {}; owed.collect = null; owed.mode = null; render(); syncNow(); return; } }   /* @money */
      if (how !== 'card') { if (!pkDrawer(v)) { toast('Count the drawer in first', true); return; } owedRecord(cid, how); return; }
      owedCardRun(cid, 'reader');
    }
  }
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
/* @pickup @money @card — pickup: which pieces, account customers, the payment plan and payment links (src/app/13-pickup-pieces.js) */
  /* @pickup @assemble @garment — where ONE piece of an order still with us is now */
  function pkPieceWhere(o, l) {
    if (o.status === 'ready') return { ok: true, w: '✅ on the rack' + (o.where ? ' · 📍 ' + o.where : '') };
    if (o.where === '🧵 Out to Alterations') return { ok: false, w: '🧵 out to alterations' };
    if (o.status === 'assembled') return { ok: true, w: '🎒 bagged at assembly ✓' };
    if (l.lineId && (o.scanned || []).indexOf(l.lineId) >= 0) return { ok: true, w: '📦 at assembly ✓' + (o.bay ? ' · bay ' + o.bay : '') };
    if (l.happyBag && o.bay) return { ok: true, w: '🛍 at assembly ✓ (Happy Bag, no scan)' + ' · bay ' + o.bay };
    if (o.bay) return { ok: false, w: '⏳ not in the bay yet — bay ' + o.bay + ' has the others' };
    if (o.status === 'inprocess') return { ok: false, w: '🧺 in cleaning / pressing' };
    if (o.status === 'detailed') return { ok: false, w: '🧺 detailed — in cleaning' };
    if (o.status === 'received') return { ok: false, w: '📥 taken in — waiting for Detail' };
    return { ok: false, w: statusWord(o) };
  }
  /* @pickup @assemble @render */
  function pkStillItemsHtml(list, key) {
    var dk = key || 'stillitems', open = !!(window.__disc && window.__disc[dk]), os = list.slice().sort(function (a, b) { return String(a.promise || '').localeCompare(String(b.promise || '')); });
    var at = 0;
    os.forEach(function (o) { (o.lines || []).forEach(function (l) { if (pkPieceWhere(o, l).ok) at++; }); });
    var h = '<div class="pk-stillitems"><div class="pk-stillitems-h" role="button" data-act="pk-stillitems" data-k="' + esc(dk) + '">' + (open ? '▾' : '▸') + ' Items <span class="muted">(' + esc(pkPcs(os)) + (at ? ' · ' + at + ' ready at assembly' : '') + ' — tap to ' + (open ? 'hide' : 'see each one') + ')</span></div>';
    if (!open) return h + '</div>';
    h += '<div class="pk-scroll"><table class="pk-grid"><tr><th>Order</th><th>Piece</th><th>Tag</th><th>Where it is</th></tr>';
    os.forEach(function (o) {
      if (!(o.lines || []).length) { h += '<tr><td>' + pkOrdLink(o) + '</td><td colspan="2" class="muted">' + (o.kind === 'washfold' ? esc(V2.pricing.wfQty(o)) + ' — not weighed yet' : pkPcs(o) + ' piece' + (pkPcs(o) !== 1 ? 's' : '') + ' — not detailed yet') + '</td><td>' + esc(pkWhere(o)) + '</td></tr>'; return; }
      o.lines.forEach(function (l, i) { var w = pkPieceWhere(o, l);
        h += '<tr><td>' + (i === 0 ? pkOrdLink(o) : '') + '</td><td class="clickable" data-act="item-card" data-id="' + esc(o.id) + '" data-i="' + i + '" title="Tap for this garment’s card">' + esc(l.desc || 'Piece ' + (i + 1)) + (l.brand ? ' <span class="muted">· ' + esc(l.brand) + '</span>' : '') + '</td><td class="num">' + (l.hsl ? '🏷️ ' + esc(l.hsl) : '<span class="muted">—</span>') + '</td><td class="' + (w.ok ? 'pk-si-ok' : 'pk-si-no') + '">' + esc(w.w) + '</td></tr>'; }); });
    return h + '</table></div></div>';
  }
  var pkArW = { __arcSel: {} };
  /* @pickup @ar — this visit's ticks on the account invoices */
  function pkArSelMap(cid) { var p = pkFor(cid); return p.ar || (p.ar = {}); }
  /* @pickup @ar @money — the A/R kit reading the pickup's ticks */
  function pkArKit(v, cid) { pkArW.__arcSel = pkArSelMap(cid); return V2.ar.kitFor(v.pricebook, v.orders, v.customers, v.money, logFold('till'), logFold('collections'), { window: pkArW }); }
  /* @pickup @ar @money — the customer's account invoices as the pickup sells them */
  function pkArSel(c, v) {
    var k = pkArKit(v, c.id), kc = k.custById[c.id]; if (!kc) return null;
    var pay = k.billCust(kc); if (pay && pay.id !== kc.id) return { k: k, kc: kc, payer: pay, S1: null, cents: 0 };
    if (!k.custOnAccount(kc)) { var lk = pkArSelMap(c.id); Object.keys(lk).forEach(function (x) { delete lk[x]; }); }
    if (k.custOnAccount(kc)) { var am = pkArSelMap(c.id); if (!am.seeded) { Object.defineProperty(am, 'seeded', { value: true }); k.arcSeedStmtDefault(kc); } }
    var S1 = k.arCollectSel(c.id); return { k: k, kc: kc, payer: null, S1: S1, cents: Math.round(S1.total * 100) };
  }
  /* @pickup @ar @render — the pickup's 🧾 ON THEIR ACCOUNT group */
  function pkArGroupHtml(c, v, A) {
    if (!A) return '';
    if (A.payer) { var pb = Number(A.payer.balance) || 0; return pb > 0.005 ? '<div class="pk-note">🧾 Their account invoices are billed to <b>' + esc(A.payer.business || ((A.payer.first || '') + ' ' + (A.payer.last || '')).trim()) + '</b> (owes ' + money(Math.round(pb * 100)) + ') — collect those on that account. Their own clothes can be paid here, or posted there.</div>' : ''; }
    var S1 = A.S1; if (!S1 || (!S1.rows.length && S1.otherAll <= 0.005)) return '';
    var sel = pkArSelMap(c.id), ids = S1.rows.map(function (r) { return r.o.id; }).concat(S1.otherAll > 0.005 ? ['__other'] : []), allOn = ids.every(function (id) { return sel[id] !== false; });
    var onAcct = A.k.custOnAccount(A.kc), owe = S1.rows.reduce(function (s, r) { return s + r.open; }, 0) + S1.otherAll;
    var h = '<div class="pk-ar"><div class="pk-ar-h"><span>🧾 ON THEIR ACCOUNT — PICKED UP, ' + (onAcct ? 'MOVED TO ACCOUNT' : 'NOT PAID') + ' <span class="muted">(' + S1.rows.length + ' invoice' + (S1.rows.length !== 1 ? 's' : '') + (S1.otherAll > 0.005 ? ' + older balance' : '') + ' · balance ' + money(Math.round(S1.balance * 100)) + ')</span></span>' + (onAcct ? '<button class="plain" data-act="pk-argrp" data-key="all">' + (allOn ? '☐ Uncheck all' : '✓ Check all') + '</button>' : '<span class="muted" style="font-weight:400">paid with the clothes</span>') + '</div>';
    var g = A.k.arcStmtGroups(A.kc), gOn = function (gids) { return gids.length > 0 && gids.every(function (id) { return sel[id] !== false; }); };
    if (g.stmts.length) {
      g.stmts.forEach(function (s) { var r = s.rec, on = gOn(s.ids); h += '<div class="pk-line pk-ar-grp" data-act="pk-argrp" data-key="' + esc(s.key) + '" style="cursor:pointer"><span><b>' + (on ? '☑' : '☐') + ' 📄 Statement' + (r.label ? ' — ' + esc(r.label) : '') + '</b> <span class="muted">sent ' + owedDay(r.at) + ' · billed ' + money(Math.round((r.amt || 0) * 100)) + ' · ' + s.ids.length + ' invoice' + (s.ids.length === 1 ? '' : 's') + ' still open</span></span></div>'; });
      if (g.current.length) h += '<div class="pk-line pk-ar-grp" data-act="pk-argrp" data-key="cur" style="cursor:pointer"><span><b>' + (gOn(g.current) ? '☑' : '☐') + ' Current — not on a statement yet</b> <span class="muted">' + g.current.length + ' invoice' + (g.current.length === 1 ? '' : 's') + '</span></span></div>';
    }
    if (S1.covered > 0.005) h += '<div class="pk-warn">⚠ ' + money(Math.round(S1.covered * 100)) + ' of these invoices is <b>already covered by payments on file</b> — only the true balance, <b>' + money(Math.round(S1.balance * 100)) + '</b>, can be collected.</div>';
    if (S1.held > 0.005) h += '<div class="pk-warn">⚠ ' + money(Math.round(S1.held * 100)) + ' of the balance is <b>HELD</b> — a card charge with no confirmed answer (its ⚠ record on the chase list). It is not collected here until it is looked up.</div>';
    S1.rows.forEach(function (r) { var on = r.sel, amt = !on ? money(Math.round(r.open * 100)) : (r.take <= 0.005 ? '<span class="muted">covered ✓</span>' : (r.take < r.open - 0.005 ? money(Math.round(r.take * 100)) + ' <span class="muted">of ' + money(Math.round(r.open * 100)) + '</span>' : money(Math.round(r.take * 100))));
      h += '<div class="pk-line"' + (onAcct ? ' data-act="pk-ar" data-id="' + esc(r.o.id) + '" role="button" tabindex="0" style="cursor:pointer' : ' style="') + (on && r.take > 0.005 ? '' : ';opacity:.5') + '"><span><b>' + (on ? '☑' : '☐') + ' <span class="num">' + esc(r.o.number) + '</span></b> <span class="pill pickedup">picked up · ' + (onAcct ? 'moved to account' : 'not paid') + '</span> <span class="muted">' + (r.o.kind === 'washfold' ? esc(V2.pricing.wfQty(r.o, 'pc')) : (((r.o.lines || []).length || r.o.pieceCount || 0) + ' pc')) + owedWhen(v, r.o) + (r.offBal ? ' · on the chase list' : '') + '</span></span><b class="num">' + amt + '</b></div>'; });
    if (S1.otherAll > 0.005) { var oOn = sel.__other !== false; h += '<div class="pk-line"' + (onAcct ? ' data-act="pk-ar" data-id="__other" role="button" tabindex="0" style="cursor:pointer' : ' style="') + (oOn ? '' : ';opacity:.5') + '"><span><b>' + (oOn ? '☑' : '☐') + ' Older balance</b> <span class="muted">not tied to a listed invoice</span></span><b class="num">' + money(Math.round(S1.otherAll * 100)) + '</b></div>'; }
    h += '<div class="pk-ar-sum">Account invoices ticked: <b class="num">' + money(A.cents) + '</b>' + (owe * 100 - A.cents > 0.5 ? ' <span class="muted">of ' + money(Math.round(owe * 100)) + ' open</span>' : '') + '</div></div>';
    var nOn = ids.filter(function (id) { return sel[id] !== false; }).length, fk = 'pkar:' + c.id, fOpen = !!(window.__disc && window.__disc[fk]);
    var fsum = '🧾 ' + (onAcct ? 'Account invoices: <b>' + nOn + ' of ' + ids.length + '</b> ticked to pay today' : 'Picked up, not paid: <b>' + S1.rows.length + ' invoice' + (S1.rows.length !== 1 ? 's' : '') + (S1.otherAll > 0.005 ? ' + older balance' : '') + '</b> in today\'s payment') + ' · <b class="num">' + money(A.cents) + '</b> <span class="muted">(balance ' + money(Math.round(S1.balance * 100)) + ')</span>' +
      (S1.covered > 0.005 ? ' · <b class="pk-fold-warn">⚠ ' + money(Math.round(S1.covered * 100)) + ' already covered</b>' : '') + (S1.held > 0.005 ? ' · <b class="pk-fold-warn">⚠ ' + money(Math.round(S1.held * 100)) + ' HELD</b>' : '');
    return '<details class="pk-fold pk-arfold"' + (fOpen ? ' open' : '') + ' data-hk="' + esc(fk) + '" ontoggle="window.__disc=window.__disc||{};window.__disc[this.dataset.hk]=this.open"><summary>' + fsum + ' <span class="muted pk-fold-tap">— tap to open</span></summary>' + h + '</details>';
  }
  /* @pickup @money @ar — the pickup's ONE sale */
  function pkPlan(c, v, how, opts) {
    var L = pkLists(c, v), plan = V2.prepay.pickupPlanMany(L.sel, v.money, v.orders, how, pkFor(c.id).pre, opts);
    if (L.ask) return { refused: L.ask + ' — it is not paid ahead until the owner decides; untick it to take the rest' };
    if (plan.refused || !(how === 'cash' || how === 'check' || how === 'card')) return plan;
    if (L.later) return plan;
    var A = pkArSel(c, v); if (!A || !A.S1 || !(A.cents > 0)) return plan;
    var who = op ? V2.employees.emp(v.staff, op.empId) : null, ap = V2.ar.collectPlan(A.k, c.id, how, { store: store(), by: who ? who.name : '—', at: Date.now() });
    if (ap.refused) return plan;
    var c2 = function (d) { return Math.round((Number(d) || 0) * 100); }, rows = ap.sel.sel.map(function (r) { return { orderId: r.o.id, label: 'Account ' + r.o.number, cents: c2(r.take), offBal: !!r.offBal }; });
    if (ap.sel.other > 0.005) rows.push({ orderId: null, label: 'Account older balance', cents: c2(ap.sel.other) });
    return Object.assign({}, plan, { open: plan.open + ap.total, facts: plan.facts.concat(ap.facts), ar: ap.total, arRows: rows,
      arParts: rows.map(function (r) { var q = { cents: r.cents, ar: true }; if (r.orderId) q.orderId = r.orderId; if (r.offBal) q.offBal = true; return q; }) });
  }
  /* @pickup @card @money — the "Charge $X?" box's Go for a sale with account invoices */
  window.pkPayGo = function (cid, entry, cents) { pkAct('pk-pay', { dataset: { how: 'card', id: cid, entry: entry || undefined, ok: String(cents) } }); };
  /* @card @money @pickup — what ONE card charge pays */
  function pkCardParts(pl, fee) {
    var ps = cardParts(pl.per, 0) || [], ar = (pl.arParts || []).map(function (q) { return Object.assign({}, q); });
    if (ps.length + ar.length + 1 > 50) { var led = ar.filter(function (q) { return !q.offBal; }), ob = ar.filter(function (q) { return q.offBal; }); ar = ob.concat(led.length ? [{ cents: led.reduce(function (s, q) { return s + q.cents; }, 0), ar: true }] : []); }
    if (fee > 0) { if (ps.length) ps[0].cents += fee; else ar.push({ cents: fee, fee: true }); }
    ps = ps.concat(ar); return ps.length && ps.length <= 50 ? ps : null;
  }
  /* @pickup @card @money — the card link for the shop orders ticked in this sale */
  function pkLinkPlan(c, v) {
    var L = pkLists(c, v), list = L.sel.filter(function (o) { return V2.prepay.orderOpen(o, v.money) > 0; }); if (!list.length) return null;
    var pl = V2.prepay.linkPlan(c.id, list, v.money, v.orders, v.pricebook.cardFee); if (pl.refused) return { refused: pl.refused };
    var A = pkArSel(c, v);
    return { ids: list.map(function (o) { return o.id; }), nums: list.map(function (o) { return String(o.number); }), plan: pl, arC: (A && A.cents) || 0 };
  }
  /* @pickup @sms — the customer's number a card link is texted to */
  function pkLinkPhone(v, c) { var cc = Object.assign({}, c, { phones: (c.phones || []).map(function (p) { return Object.assign({}, p); }) }); return V2.texts.kitFor(v.pricebook, [], [], null).smsToNum(cc) || ''; }
  /* @pickup @card @render — the pickup's 💵 Text a card link button */
  function pkLinkBtn(c, v) {
    if (!cardsHub.on) return ''; var lk = pkLinkPlan(c, v); if (!lk) return '';
    var why = lk.refused ? String(lk.refused) : !(lk.plan.total >= 50) ? 'a card link of ' + money(lk.plan.total) + ' is under the $0.50 a link can charge' : lk.plan.total > 500000 ? 'a card link of ' + money(lk.plan.total) + ' is over the $5,000 a link can charge' : '';
    if (why) return '<div class="row pk-tender"><button class="plain" disabled title="' + esc(why) + '">💵 Text a card link — not for these orders</button> <span class="muted">' + esc(why) + '</span></div>';
    var n = lk.ids.length;
    return '<div class="row pk-tender"><button class="plain" data-act="pk-link" data-id="' + esc(c.id) + '" title="They pay on the card processor\'s secure page — charged once, the card is never saved; the order' + (n === 1 ? ' reads' : 's read') + ' prepaid here when they pay">💵 Text a card link — ' + money(lk.plan.total) + ' for the ' + n + ' selected order' + (n === 1 ? '' : 's') + '</button></div>';
  }
  /* @pickup @card @sms — 💵 Text a card link */
  function pkLinkAsk(cid) {
    var v = views(), c = v.customers.filter(function (x) { return x.id === cid; })[0]; if (!c) return;
    if (!cardsHub.on) { toast('💳 Card payments are switched off on the hub — no card link was sent. Ask the owner to turn them back on.', true); return; }
    var lk = pkLinkPlan(c, v); if (!lk) { toast('Tick at least one order that still owes something', true); return; } if (lk.refused) { toast('❌ ' + lk.refused, true); return; }
    var num = pkLinkPhone(v, c); if (!num) { toast('No text-enabled mobile number for this customer — add one under ✎ Edit', true); return; }
    var pl = lk.plan, n = lk.ids.length, cr = pl.facts.filter(function (f) { return f.type === 'credit.earmarked'; }).reduce(function (s, f) { return s + f.payload.cents; }, 0);
    window.__v1modal('<h2>💵 Text a card link</h2><p>To <b>' + esc(fmtPh(num)) + '</b> — ' + esc(custName(c)) + ' prepays <b class="big-num">' + money(pl.total) + '</b>' + (pl.fee ? ' <span class="muted">(includes the ' + money(pl.fee) + ' card fee)</span>' : '') + '</p>' +
      '<p>For order' + (n === 1 ? ' ' : 's ') + '<b>' + lk.nums.map(function (x) { return esc(x); }).join(', ') + '</b>' + (cr ? ' <span class="muted">· store credit ' + money(cr) + ' used first</span>' : '') + '</p>' +
      (lk.arC > 0 ? '<div class="pk-warn">⚠ The ticked account invoices (' + money(lk.arC) + ') are <b>NOT</b> in this link — A/R Collect has its own pay link.</div>' : '') +
      '<p class="muted">They open the link and type their card into the card processor\'s secure page — never seen by us, never saved — and it is charged that amount once. When they pay, the order' + (n === 1 ? ' reads' : 's read') + ' prepaid here (nothing is handed over) and they get a text saying so. Nothing is recorded until they pay. Expires in 7 days; a newer card link replaces this one.</p>' +
      '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green big" data-cid="' + esc(cid) + '" data-cents="' + pl.total + '" onclick="closeModal();pkLinkGo(this.dataset.cid,Number(this.dataset.cents))">📲 Text the link — ' + money(pl.total) + ' ▶</button></div>');
  }
  /* @pickup @card @sms — ▶ on the card link's box */
  window.pkLinkGo = function (cid, cents) {
    var v = views(), c = v.customers.filter(function (x) { return x.id === cid; })[0]; if (!c) return;
    var lk = pkLinkPlan(c, v); if (!lk || lk.refused || lk.plan.total !== Number(cents)) { toast('⚠ The amount changed since you opened it — check the screen and try again', true); render(); return; }
    var num = pkLinkPhone(v, c), pl = lk.plan, n = lk.ids.length; if (!num) { toast('No text-enabled mobile number for this customer — add one under ✎ Edit', true); return; }
    window.__v1modal('<h2>Sending…</h2><p class="muted" style="text-align:center">Texting the card link…</p>');
    return hubFetch('/api/paylink/create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cid: c.id, name: c.first || c.business || '', phone: num, via: 'sms', store: store(),
      amountCents: pl.total, feeCents: pl.fee, desc: 'Prepay for order' + (n === 1 ? ' ' : 's ') + lk.nums.join(', '), orderIds: lk.ids, prepay: true }) })
      .then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok) { window.closeModal(); toast('⚠ ' + ((j && j.error) || 'Could not send the card link'), true); return; }
        var texted = j.sms === 'sent' || j.sms === 'queued';
        rec('audit.logged', 'station', { job: 'station', type: 'Prepay link sent', detail: (custName(c) + ' · ' + money(pl.total) + ' · order' + (n === 1 ? ' ' : 's ') + lk.nums.join(', ') + ' · text ' + String(j.sms || 'no answer')).slice(0, 600) }, op ? op.empId : null); syncNow();
        var note = j.sms === 'sent' ? 'The text is on its way.' : j.sms === 'queued' ? 'Quiet hours: the text is <b>held</b> and goes out after 8 AM.' : j.sms === 'simulated' ? '⚠ Texting is <b>simulated</b> — the text did <b>not</b> actually send.' : j.sms === 'optout' ? '⚠ That number replied STOP, so we can\'t text it.' : '⚠ The text may not have sent (' + esc(String(j.sms || 'no answer')) + ').';
        window.__v1modal('<div style="text-align:center"><div style="font-size:40px">💵</div><h2>' + (texted ? 'Card link sent — ' : 'Card link made — NOT texted — ') + money(pl.total) + '</h2><p class="muted">' + note + '</p><p class="muted">' + (texted ? 'When they pay, order' + (n === 1 ? ' ' : 's ') + lk.nums.map(function (x) { return esc(x); }).join(', ') + (n === 1 ? ' reads' : ' read') + ' prepaid here and they get a text saying so.' : 'They have nothing to pay with yet — take their payment another way, or send the link again once texting works.') + '</p></div><div class="row mid"><button class="btn" onclick="closeModal()">Done</button></div>');
      }).catch(function () { window.closeModal(); toast('⚠ Could not reach the hub — no link was sent', true); });
  };
  /* @garment @pickup — the flagged pieces not yet cleared on open orders, read before anyone starts at assembly and pickup */
  function openIssues(os) { var out = []; os.forEach(function (o) { if (o.voided || o.status === 'pickedup' || o.status === 'split') return; (o.lines || []).forEach(function (l, i) { if (l.issue && !l.issue.done) out.push({ o: o, i: i, l: l }); }); }); return out; }
  /* @garment @render — the red CUSTOMER ISSUE note listing flagged pieces, read before you start */
  function issuesNote(list, withNum) { if (!list.length) return ''; return '<div class="pk-note" style="border-color:var(--bad)"><b style="color:var(--bad)">⚠️ CUSTOMER ISSUE — read before you start</b>' + list.map(function (x) { return '<br>⚠️ <b>' + (withNum ? esc(x.o.number) + ' · ' : '') + 'Piece ' + (x.i + 1) + '</b>: ' + esc(x.l.issue.note || '') + (x.l.issue.by ? ' <span class="muted">— flagged by ' + esc(x.l.issue.by) + '</span>' : '') + ' <button class="plain" data-act="ov-flagclear" data-id="' + esc(x.o.id) + '" data-i="' + x.i + '">✓ Clear</button>'; }).join('') + '</div>'; }
  /* @pickup @credit @render */
  function pkCreditWhy(c, v) {
    var gs = ((v.money && v.money.creditGrants) || []).filter(function (g) { return g.custId === c.id; }); if (!gs.length) return '';
    var tot = gs.reduce(function (t, g) { return t + g.left; }, 0);
    return '<div class="pk-note pk-credit"><b>🎟 Store credit ' + money(tot) + ' on file (used automatically toward what they owe). Tell the customer why it is there:</b>' + gs.map(function (g) {
      return '<br>• <b class="num">' + money(g.left) + '</b> — ' + esc(g.reason || 'no reason was written') + ' <span class="muted">(' + esc(g.by ? empName(v, g.by) : 'the shop') + (g.at ? ', ' + esc(new Date(g.at).toLocaleDateString([], { month: 'numeric', day: 'numeric' })) : '') + ')</span>'; }).join('') + '</div>';
  }
/* @pickup @money @card — pickup: the panel with the tickets to hand over (src/app/14-pickup-panel.js) */
  /* @pickup @money @bag @render — the counter's hand-over for one customer */
  function pickupPanel(c, v, qkOpen, alarmed) {
    var p0 = pkFor(c.id);
    if (!p0.debtsDone && !(typeof qsDrawing !== 'undefined' && qsDrawing)) { p0.debtsDone = true; var ak = owedKit(v), ac = ak.custById[c.id]; if (ac && ak.creditToDebts(ac) > 0) { ak.saveDB(); v = views(); } }
    var L = pkLists(c, v), p = pkFor(c.id), pkK = pkKit(v), pkC = pkK.custById[c.id] || { id: c.id };
    var pkHeld = pkK.pickupHeldHtml(pkC);
    var pkPnpB = pkK.pickupPnpBanner(pkC), pkPnpL = pkK.pickupPnpOrdersHtml(pkC);
    var pkA = pkArSel(c, v), arH = pkArGroupHtml(c, v, pkA), arC = (pkA && pkA.cents) || 0;
    if (arH) pkPnpL = '';
    if (L.later) { arC = 0; if (arH) arH = '<div class="pk-note">🧾 Their account invoices and earlier pickups are <b>not in this payment</b> — it pays for the clothes only. They are collected on their own, or when the clothes are picked up.</div>'; }
    if (!L.sel.length && !L.desel.length && !L.prod.length && !pkHeld && !pkPnpB && !pkPnpL && !arH) return '';
    var plan = L.sel.length ? V2.prepay.pickupPlanMany(L.sel, v.money, v.orders, 'cash', p.pre) : null, due = plan && !plan.refused ? plan.open : 0, dueOf = {};
    if (plan && plan.per) plan.per.forEach(function (x) { dueOf[x.orderId] = x.open; });
    var h = '<h2>💵 Pickup</h2>';
    var foot = '';
    h += intakePickupNotes(c, v, L);
    h += pkStillTop(L);
    if (pkPnpB || pkPnpL) { var pnS = pkK.pickupPnpSum(pkC) || { owed: 0, held: 0, n: 0 }, pnK = 'pkpnp:' + c.id, pnOpen = !!(window.__disc && window.__disc[pnK]);
      h += '<details class="pk-fold pk-pnpfold"' + (pnOpen ? ' open' : '') + ' data-hk="' + esc(pnK) + '" ontoggle="window.__disc=window.__disc||{};window.__disc[this.dataset.hk]=this.open"><summary>🛍 Owes <b class="num">' + money(Math.round(pnS.owed * 100)) + '</b> from earlier pickups' + (pnS.held ? ' · <b class="pk-fold-warn">⚠ ' + money(Math.round(pnS.held * 100)) + ' HELD</b>' : '') + ' <span class="muted pk-fold-tap">— tap to open</span></summary>' +
        (pkPnpB ? '<div class="v1rep pk-v1">' + pkPnpB + '</div>' : '') + (pkPnpL ? '<div class="v1rep pk-v1">' + pkPnpL + '</div>' : '') + '</details>'; }
    if (L.sel.length) {
      var nP = L.sel.reduce(function (s, o) { return s + pkPcs(o); }, 0), sub = 0, tax = 0, tot = 0, paid = 0;
      L.sel.forEach(function (o) { var mo = V2.prepay.orderMoney(v.money, o.id); sub += o.subtotal || 0; tax += o.taxCents || 0; tot += o.total || 0; paid += mo.paid + mo.forgiven + (mo.roundDown || 0) - (mo.roundUp || 0); });
      var credit = Math.max(0, tot - paid - due);
      var nB = pkBags(pkK, L.sel);
      var kept = L.later ? [] : L.sel.filter(function (o) { return p.pre[o.id] === 'later'; }), out = kept.length ? L.sel.filter(function (o) { return p.pre[o.id] !== 'later'; }) : L.sel, nBo = kept.length ? pkBags(pkK, out) : nB;
      h += '<div class="pk-bar' + (L.later ? ' pk-bar-later' : '') + '"><span>' + (L.later ? 'PAYING NOW — PICKED UP LATER' : 'HANDING OFF') + '</span><b>' + out.length + ' order' + (out.length !== 1 ? 's' : '') + ' · ' + nBo + ' bag' + (nBo !== 1 ? 's' : '') + ' · ' + esc(pkPcs(out)) + '</b><span class="pk-sub">' + (L.later ? 'nothing goes out today — the clothes stay where they hang' : 'count the bags with the customer before they leave') + (kept.length ? ' · 💳 also paid now and KEPT for later (not handed over): ' + esc(kept.map(function (o) { return o.number; }).join(', ')) : '') + '</span></div>';    
      h += '<div class="pk-scroll"><table class="pk-grid"><tr>' + (L.choice ? '<th>Sell</th>' : '') + '<th>Status</th><th>Order #</th><th>Location</th><th>Promised</th><th class="right">Pieces</th><th class="right">Due</th></tr>';
      L.sel.forEach(function (o) { var isPre = !!p.pre[o.id], kk = !p.later && o.status === 'ready' && (p.keep || {})[o.id] ? ' checked' : !p.later && L.sel.length > 1 && o.status === 'ready' && !isPre && (dueOf[o.id] || 0) > 0 && !V2.prepay.ownerAsked(o) ? '' : null;
        h += '<tr>' + (L.choice ? '<td><input type="checkbox" checked data-act="' + (o.laterPickup ? 'pk-keep' : 'pk-tick') + '" data-id="' + esc(o.id) + '" aria-label="Selling ' + esc(o.number) + '"></td>' : '') +
          '<td>' + pkStatus(o) + (isPre ? (p.pre[o.id] === 'later' ? ' <span class="pill ready">💳 paid now · stays where it hangs</span>' : ' <span class="pill ready">💵 prepay · stays in production</span>') : ((dueOf[o.id] || 0) <= 0 && V2.prepay.payState(o, v.money) === 'paid' ? ' <span class="pill ready">✓ paid</span>' : '')) + (kk != null ? ' <label class="pk-keep" title="They pay for it now, in this payment — it is NOT handed over: it stays where it hangs and reads paid for whoever picks it up later"><input type="checkbox" data-act="pk-keep" data-id="' + esc(o.id) + '"' + kk + '> 💵 Pay now — keep for later</label>' : '') + '</td><td><b class="num">'     + esc(o.number) + '</b>' + (V2.detailedit.canEdit(o) ? ' <button class="plain" data-act="det-open" data-id="' + esc(o.id) + '" style="padding:2px 8px;font-size:12px">✏️ Edit</button>' : '') + (isPre || !pkK.orderById[o.id] ? '' : ' <span class="v1rep pk-v1">' + pkK.pickupSplitBtn(pkK.orderById[o.id], o.id) + '</span>') + '</td><td>' + (o.where ? esc(o.where) : '<span class="muted">—</span>') + '</td>' +
          '<td>' + (o.promise ? esc(V2.usdates.usDay(o.promise)) : '<span class="muted">—</span>') + '</td><td class="right num"><b>' + (o.kind === 'washfold' ? esc(V2.pricing.wfQty(o, 'pc')) : pkPcs(o)) + '</b></td><td class="right num">' + money(dueOf[o.id] || 0) + '</td></tr>'; });
      h += '<tr class="pk-total"><td colspan="' + (L.choice ? 5 : 4) + '">' + L.sel.length + ' order' + (L.sel.length !== 1 ? 's' : '') + ' · ' + nB + ' bag' + (nB !== 1 ? 's' : '') + '</td><td class="right num">' + (L.sel.some(function (o) { return o.kind === 'washfold'; }) ? esc(pkPcs(L.sel, 'pcs')) : nP) + '</td><td class="right num">' + money(due) + '</td></tr></table></div>';
      h += '<div class="v1rep pk-v1">' + pkK.pickupItemsHtml(L.sel.map(function (o) { return pkK.orderById[o.id]; }).filter(Boolean), nP) + '</div>';
      h += pkCreditWhy(c, v);
      h += arH; var shopDue = due; due = shopDue + arC; var pkCR = null, cashR = function () { return pkCR || (pkCR = V2.money.cashRoundSale(due, ((plan && plan.facts) || []).concat(arC > 0 ? [{ type: 'payment.taken', payload: { method: 'cash', cents: arC } }] : []))); };    
      if (pkIsOwner(v)) h += '<div class="v1rep pk-v1">' + pkK.pickupDiscountBtn(pkC) + '</div>';
      if (pkDrawer(v) && !p.mode) h += keysKit().tenderHint(due);
      var body = h; h = '';
      h += '<div class="pk-sum"><span class="muted">Subtotal ' + money(sub) + ' · Tax ' + money(tax) + (paid ? ' · Paid −' + money(paid) : '') + (credit ? ' · Store credit −' + money(credit) : '') + (arC ? ' · Clothes ' + money(shopDue) + ' + account invoices ' + money(arC) : '') + '</span> <b class="big num">' + ((paid || credit || arC) ? 'Due ' : 'Total ') + money(due) + '</b></div>';
      if (!pkDrawer(v)) h += '<div class="pk-warn"><b>💵 No cash drawer checked in — ' + esc(storeName(store())) + '</b><br>A drawer must be counted in before this tablet can run pickups. <button class="plain" data-tab="drawer">Open the drawer</button></div>';
      else if (p.mode === 'cash') h += '<form data-form="pkcash" data-id="' + esc(c.id) + '" class="row pk-tender"><label>Cash given $<input name="got" inputmode="decimal" autocomplete="off" required style="width:120px" value="' + (cashR().payCents / 100).toFixed(2) + '"></label>' +
        [2000, 5000, 10000].filter(function (x) { return x >= cashR().payCents; }).slice(0, 2).map(function (x) { return '<button type="button" class="plain" data-act="pk-got" data-c="' + x + '">' + money(x) + '</button>'; }).join('') +
        '<button class="go">Complete ' + money(cashR().payCents) + '</button>' + V2.drawer.cashRoundLine(due, cashR().roundCents) + '<button type="button" class="plain" data-act="pk-mode">Back</button></form>';
      else if (p.mode === 'check') h += '<form data-form="pkcheck" data-id="' + esc(c.id) + '" class="row pk-tender"><label>Check number — required<input name="no" inputmode="numeric" autocomplete="off" required placeholder="e.g. 1042" style="width:140px"></label>' +
        '<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="idok"> I wrote the DL #, DOB &amp; expiration on the check</label><button class="go">Complete ' + money(due) + '</button><button type="button" class="plain" data-act="pk-mode">Back</button></form>';
      else if (L.ask) h += '<div class="pk-warn" role="alert">❌ <b>' + esc(L.ask) + '</b> — it is not paid ahead until the owner decides (nothing was charged). Untick its 💵 Pay now — keep for later' + (L.later ? ', or hand them over now instead,' : '') + ' to take the rest.</div>' + (L.later ? '<div class="row pk-tender"><button class="plain" data-act="pk-later" data-id="' + esc(c.id) + '">↩ Hand them over now instead</button></div>' : '');
      else if (due <= 0 && L.later) h += '<div class="pk-later-on">💳 Nothing to take — these are paid. They stay where they hang until someone picks them up.</div><div class="row pk-tender"><button class="plain" data-act="pk-later" data-id="' + esc(c.id) + '">↩ Back — hand them over now</button></div>';
      else if (due <= 0) h += '<div class="row pk-tender"><button class="go big" data-act="pk-pay" data-how="cash" data-id="' + esc(c.id) + '">Complete — ' + (paid ? 'already paid' : 'paid by credit') + ' ▶</button></div>';
      else if (L.later) h += pkLaterFoot(c, v, due, cashR().payCents);
      else { var pkMon = pkK.billsMonthly(pkC) && shopDue > 0;
        if (pkMon) body += '<div class="v1rep pk-v1">' + pkK.pickupMonthlyNote(pkC) + '</div>';
        if (pkMon) h += '<div class="v1rep pk-v1">' + pkK.pickupMonthlyNoCard(pkC) + pkK.pickupMonthlyBtns(pkC, shopDue / 100) + '</div><div class="muted pk-or">or pay now — their own money, not the account' + (arC ? ' (with the account invoices ticked above)' : '') + ':</div>';
        var cofMain = pkMon ? '' : cofTenderBtn(c, v, due, true);
        h += (cofMain ? '<div class="row pk-tender">' + cofMain + '</div><div class="muted pk-or">or take it another way:</div>' : '') +
        '<div class="row pk-tender"><button class="' + (cofMain || pkMon ? 'plain' : 'go') + '" data-act="pk-mode" data-mode="cash">💵 Cash ' + money(cashR().payCents) + '</button><button class="plain" data-act="pk-mode" data-mode="check">🧾 Check</button><button class="plain" data-act="pk-pay" data-how="card" data-id="' + esc(c.id) + '">💳 Card' + (cardFeeOf(v, due) ? ' ' + money(due + cardFeeOf(v, due)) : '') + '</button>' + (V2.owncard.own() ? '' : '<button class="plain" data-act="pk-pay" data-how="card" data-entry="keyed" data-id="' + esc(c.id) + '" title="A card read over the phone — keyed on the reader\'s own keypad, charged once, never saved">⌨️ Card over the phone</button>') + (pkDrawer(v) && !arC ? '<button class="plain" data-act="pk-split" data-id="' + esc(c.id) + '" title="Part cash and/or check now — then finish the rest with card (or any tender)">➗ Split payment</button>' : '') + '</div>' +
          (L.sel.some(function (o) { return o.status === 'ready' && !p.pre[o.id] && (dueOf[o.id] || 0) > 0; }) ? '<div class="row pk-tender pk-later-row"><button class="plain" data-act="pk-later" data-id="' + esc(c.id) + '" title="They pay now — a card over the phone, the card on file, or here — and someone picks the clothes up later: nothing is handed over, the orders stay where they hang and read paid">💳 Pay now — pick up later</button></div>' : ''); }       /* @card */
      foot = h; h = body;
      if (shopDue > 0 && p.mode !== 'cash' && p.mode !== 'check' && p.mode !== 'pnp') h += pkLinkBtn(c, v);
      if (shopDue > 0 && pkDrawer(v) && p.mode !== 'pnp' && !L.later) h += '<div class="row pk-tender"><button class="plain" style="color:var(--bad)" data-act="pk-mode" data-mode="pnp">⚠ Pickup not paid</button></div>';    
      if (shopDue > 0 && pkDrawer(v) && p.mode === 'pnp') { var own = pkIsOwner(v);
        h += '<form data-form="pkpnp" data-id="' + esc(c.id) + '" class="pk-pnp"><h3>⚠ Pickup — NOT paid</h3><div class="pk-warn" style="text-align:left">Hands the clothes over <b>without collecting payment</b>. <b>' + money(shopDue) + '</b> will be added to ' + esc(custName(c)) + ' as an owed balance. A <b>comment</b> is required.' + (own ? '' : ' The owner reviews it after.') + '</div>' +
          '<label>Comment — required (why are they not paying?)<input name="reason" required autocomplete="off" placeholder="e.g. forgot wallet, will pay Friday"></label>' +
          (own ? '' : '<p class="muted">🤝 ' + esc(PNP_PROMISE) + '<br>Follow up by ' + esc(pnpFollowUpBy()) + '.</p><label>Your initials — required<input name="initials" required maxlength="6" autocomplete="off" style="width:110px;text-transform:uppercase"></label>') +
          '<div class="row pk-tender"><button type="button" class="plain" data-act="pk-mode">Cancel</button><button class="danger">Release unpaid ▶</button></div></form>'; }
    } else { h += '<p class="muted">' + (L.desel.length ? 'Every ready order is <b>un-checked</b> — check one below to sell it.' : 'Nothing ready to hand off yet.') + '</p>';
      if (arH) h += arH;
      if (arH && arC > 0) foot = '<div class="row pk-arcollect" style="justify-content:flex-end;margin-top:10px"><button class="go" data-act="pk-arcollect" data-id="' + esc(c.id) + '">💵 Collect ' + money(arC) + ' on their account ▶</button></div>';
    }
    if (L.desel.length) h += '<div class="pk-held"><b>🛒 Held back this visit (' + L.desel.length + ') — not in the total. Check to add to the sale.</b>' + L.desel.map(function (o) {
      return '<label class="pk-line"><span><input type="checkbox" data-act="pk-tick" data-id="' + esc(o.id) + '"> <b class="num">' + esc(o.number) + '</b> ' + pkStatus(o) + (o.where ? ' <span class="muted">📍 ' + esc(o.where) + '</span>' : '') + '</span><span class="muted num">' + esc(V2.pricing.wfQty(o, 'pc') || pkPcs(o) + ' pc') + ' · ' + money(o.total || 0) + '</span></label>'; }).join('') + '</div>';
    if (L.prod.length) {
      var nrP = L.prod.reduce(function (s, o) { return s + pkPcs(o); }, 0), soon = L.prod.map(function (o) { return o.promise || ''; }).filter(Boolean).sort()[0];
      h += '<div class="pk-still"><div class="pk-sub">STILL WITH US — TELL THE CUSTOMER</div><b>' + L.prod.length + ' order' + (L.prod.length !== 1 ? 's' : '') + ' · ' + esc(pkPcs(L.prod)) + '</b>' + (soon ? '<div class="pk-sub">soonest promised ' + esc(V2.usdates.usDay(soon)) + '</div>' : '') + '</div>';
      h += L.prod.slice().sort(function (a, b) { return String(a.promise || '').localeCompare(String(b.promise || '')); }).map(function (o) {
        return '<div class="pk-line"><span>' + pkOrdLink(o) + ' ' + pkStatus(o) + ' <span>' + esc(pkWhere(o)) + '</span> <span class="muted">' + esc(pkPcs([o], 'pcs')) + ' · ' + money(o.total || 0) + (o.promise ? ' · promised ' + esc(V2.usdates.usDay(o.promise)) : '') + '</span></span><span>' +
          (V2.prepay.orderOpen(o, v.money) > 0 ? '<label style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" data-act="pk-pre" data-id="' + esc(o.id) + '"> 💵 Prepay today</label> ' : '') +
          '<button class="plain" data-act="pk-now" data-id="' + esc(o.id) + '">✅ Check out now</button>'     + '</span></div>'; }).join('');
      h += pkStillItemsHtml(L.prod, 'stillitems');
    }
    if (pkHeld) h += '<div class="v1rep pk-v1">' + pkHeld + '</div>';
    if (foot && alarmed) foot = '<div class="pk-warn pk-foot-alarm" role="alert">⚠ <b>Card alarm</b> — read it before taking money</div>' + foot;
    if (foot && qkOpen) return '<div class="pk-zone"><div class="card pk pk-footin">' + h + '<div class="pk-foot" role="group" aria-label="Take payment">' + foot + '</div></div></div>';
    return '<div class="pk-zone"><div class="card pk' + (foot ? ' pk-hasfoot' : '') + '">' + h + '</div>' + (foot ? '<div class="pk-foot" role="group" aria-label="Take payment">' + foot + '</div>' : '') + '</div>';
  }
  /* @pickup @money @card */
  function pkLaterFoot(c, v, due, cash) {
    var id = esc(c.id), fee = cardFeeOf(v, due), cof = cofTenderBtn(c, v, due, false);
    return '<div class="pk-later-on">💳 <b>Pay now — pick up later</b> · nothing is handed over: the orders stay where they hang and read paid — whoever picks them up gets <b>Complete — already paid</b></div>' +
      '<div class="row pk-tender"><button class="plain" data-act="pk-mode" data-mode="cash">💵 Cash ' + money(cash) + '</button><button class="plain" data-act="pk-mode" data-mode="check">🧾 Check</button><button class="plain" data-act="pk-pay" data-how="card" data-later="1" data-id="' + id + '">💳 Card' + (V2.owncard.own() ? '' : ' on the reader') + (fee ? ' ' + money(due + fee) : '') + '</button>' +
      (V2.owncard.own() ? '' : '<button class="go" data-act="pk-pay" data-how="card" data-entry="keyed" data-later="1" data-id="' + id + '" title="A card read over the phone — keyed on the reader\'s own keypad, charged once, never saved">⌨️ Card over the phone ' + money(due + fee) + '</button>') + cof + '</div>' +
      '<div class="row pk-tender"><button class="plain" data-act="pk-later" data-id="' + id + '">↩ Hand them over now instead</button></div>';
  }
  /* @pickup */
  window.releaseHeldPickup = function (oid) { if (pk.keep) delete pk.keep[oid];   pkKit(views()).releaseHeldPickup(oid); };
  /* @pickup @split */
  window.pickupSplit = function (oid) { if (detDoorWait()) return; pkKit(views()).pickupSplit(oid); };
  /* @customer @order @nav — the customer card's history folds */
  window.custOrdToggle = function (cid, oid) { pkKit(views(), { customerCard: function () { render(); } }).custOrdToggle(cid, oid); };
  /* @customer @order @nav — "▸ show all N orders" / "▾ show only the latest 25" on the customer card */
  window.custOrdShowAll = function (cid) { pkKit(views(), { customerCard: function () { render(); } }).custOrdShowAll(cid); };
  /* @pickup @split */
  window.pickupSplitDo = function (oid) { pkKit(views()).pickupSplitDo(oid); };
  /* @pickup @price @owner — the owner's discount at pickup */
  window.addPickupDiscount = function (cid) { pkKit(views()).addPickupDiscount(cid); };
/* @card @collections @money — pickup: a card payment whose answer never came, refusals, and booking a card sale (src/app/15-pickup-cards.js) */
  /* @collections — opens a PNP chase record's Collect box */
  window.collectionResolve = function (id) { pkKit(views()).collectionResolve(id); };
  /* @collections @drawer — records a chase record's collection the chosen way */
  window.collectionDo = function (id, how) { pkKit(views()).collectionDo(id, how); };
  /* @collections — clears a chase record whose money is already settled */
  window.collectionClearSettled = function (id) { pkKit(views()).collectionClearSettled(id); };
  /* @collections @card */
  function heldRecs1053(id) { var cl = logFold('collections'), r0 = cl.byId.get(id); if (!r0 || r0.status !== 'open' || r0.reason !== 'card-unconfirmed') return null; var key = String(r0.idem || '');
    return { key: key, r0: r0, recs: cl.list.filter(function (r) { return r && r.status === 'open' && r.reason === 'card-unconfirmed' && (key ? r.idem === key : r.id === id); }) }; }
  /* @collections @card */
  window.heldLookUp = function (id) { var h = heldRecs1053(id); if (!h) { window.closeModal(); toast('Already settled'); render(); return; }
    if (!h.key) { toast('⚠ This held record kept no charge key — the owner or a manager checks CardPointe and settles it', true); return; }
    window.__v1modal('<h2>🔎 Looking it up…</h2><p class="muted">The hub asks CardPointe by the order id it kept. Nothing is charged.</p>');
    payHub('resolve', { idem: h.key }).then(function (j) { heldApply1053(id, heldLookAns1053(j), null); }); };
  /* @collections @card */
  window.heldAlreadyClose = function (id) { var h = heldRecs1053(id); if (!h) { window.closeModal(); toast('Already settled'); render(); return; }
    var oid = String(h.r0.cpOrder || ''), had = oid ? V2.money.cpPaymentsOf(views().money, oid) : [], bare = function (p) { return !p.orderId && !(p.rows || []).some(function (w) { return !!w.orderId; }); };
    if (!had.length || (h.r0.orderId && had.every(bare))) { toast('⚠ CardPointe order ' + (oid || '—') + ' is not on the books for this on this tablet — use 🔎 Look it up', true); return; }
    heldApply1053(id, { status: 'approved', orderid: oid, fromLookUp: true, message: 'CardPointe order ' + oid + ' is already on the books' }, null); };
  /* @collections @card */
  function heldLookAns1053(j) { var r = j && j.result; if (r && r.fromLookUp) return r;
    return { status: 'unknown', noLookUp: true, message: 'The hub could not look it up (' + ((j && j.off) ? 'card payments are switched off on the hub' : (j && j.netFail) ? 'the hub could not be reached' : String((j && (j.error || j.refused || (r && r.message))) || 'no answer')).slice(0, 160) + ') — nothing about this charge is known yet.', orderid: (r && r.orderid) || '' }; }
  /* @collections @card @owner */
  window.heldSettle = function (id, verdict) { var h = heldRecs1053(id); if (!h) { window.closeModal(); toast('Already settled'); render(); return; }
    var amt = h.recs.reduce(function (s, r) { return s + (r.cents || 0); }, 0), yes = verdict === 'charged', hubOid = arguments[2];
    var v0 = yes ? views() : null, cpo = String(h.r0.cpOrder || (h.recs.filter(function (r) { return !!r.cpOrder; })[0] || {}).cpOrder || hubOid || ''), pre = !yes ? '' : h.key.split('|')[0] === 'collect' ? (((pkKit(v0).DB.collections || []).some(function (x) { return x.id === h.r0.id; })) ? '' : 'The chase record is not on this tablet — nothing was recorded')
      : (!cpo && h.recs.some(function (r) { return !!r.orderId && ((v0.money && v0.money.payments) || []).some(function (p) { return !!(p && p.cp && (p.orderId === r.orderId || (p.rows || []).some(function (w) { return w && w.orderId === r.orderId; }))); }); }) && hubOid == null) ? null
      : (V2.routedoor.heldSettlePlan(v0, h.recs, 'charged', { status: 'approved', orderid: cpo || 'pre-check' }, { owner: true, by: '', at: Date.now() }).refused || '');
    if (pre === null) { payHub('intent', { idem: h.key }).then(function (j) { window.heldSettle(id, verdict, String((j && j.ok && j.intent && j.intent.orderid) || '')); }); return; }
    if (pre) { toast('⚠ ' + pre, true); return; }
    pinAsk({ title: yes ? '✓ CardPointe shows it CHARGED' : '✗ CardPointe shows it was NOT charged', sub: money(amt) + ' · ' + (yes ? 'it is booked as paid by card' : 'it is billed as owed — nothing was taken') + '. Only after you checked CardPointe' + ((h.r0.detail || '').indexOf('CardPointe order') >= 0 ? ' (' + String(h.r0.detail).slice(String(h.r0.detail).indexOf('CardPointe order')) + ')' : '') + '.' + (yes ? ' If the card took more than is owed now: the owner\'s PIN gives the rest as store credit; a manager\'s PIN suggests it to the owner (Admin → Customers) — nothing is given until the owner approves it.' : ''),
      ok: yes ? 'It charged — book it' : 'Not charged — bill it', roles: ['owner', 'manager'], rolesMsg: 'Only the owner or a manager settles a card charge CardPointe could not confirm', gate: 'owner or manager gate — SETTLE A HELD CARD ANSWER',
      go: function (owner) { payHub('settle', { idem: h.key, verdict: verdict, books: yes }, owner).then(function (j) {
        if (!j || !j.ok) { toast('⚠ ' + ((j && j.netFail) ? (yes ? 'The hub\'s answer did not reach this tablet — nothing was booked here. The hub may already have settled it for THIS tablet: press it again here once this tablet is back online (it then books once; another tablet is refused meanwhile).' : 'The hub\'s answer did not reach this tablet — nothing was recorded here. The hub may already have settled it: press it again here once this tablet is back online.') : ((j && (j.error || (j.result && j.result.message))) || 'The hub did not record it — nothing was changed')), true); return; }
        var oid = String((j.result && j.result.orderid) || h.r0.cpOrder || '');
        if (yes && j.alreadyBooked && !V2.money.cpPaymentsOf(views().money, oid).length) { window.closeModal(); syncNow(); render(); toast('✓ CardPointe order ' + oid + ' is already on the hub\'s books — nothing was booked here. This tablet has not caught up yet: give it a few seconds, then look again — it reads as already settled, or press it again and it closes as already on the books. Nothing is booked twice.'); return; }
        heldApply1053(id, j.result, owner); }); } }); };
  /* @collections @card @money */
  function heldApply1053(id, res, who) { var h = heldRecs1053(id); if (!h) { window.closeModal(); toast('Already settled'); render(); return; }
    if (res && res.bookedThere) { window.closeModal(); toast('⚠ ' + (res.message || 'Not booked here: the hub told another tablet to book it. Wait for that tablet to sync, then look again.'), true); return; }
    /* @collections @card @money @credit */
    function heldLeft1053(k, v, r, o, res) { var c1 = k.custById[r.customerId] || null, p1 = c1 ? (k.billCust(c1) || c1) : null, took = Math.round((Number(r.amount) || 0) * 100), bal = p1 ? Math.max(0, Math.round((Number(p1.balance) || 0) * 100)) : 0;
      var billed = !o || (k.DB.ledger || []).some(function (e) { return e.orderId === o.id && e.type === 'charge'; }), had = res && res.orderid ? ((v.money && v.money.payments) || []).filter(function (x) { return !!(x && x.cp && String(x.cp.orderid) === String(res.orderid)); }).length : 0;
      return (!had && p1 && billed && bal < took) ? { cid: p1.id, cents: took - bal, took: took, bal: bal } : null; }
    var kc = cofPure(), verdict = (res && res.status === 'approved') ? 'charged' : kc.cardBankDeclined(res) ? 'declined' : kc.cardUnclear(res) ? null : 'not-charged';
    if (!verdict) { window.__v1modal('<h2 style="color:#c0392b">⚠️ Still no answer</h2><p>' + esc((res && res.message) || 'CardPointe could not confirm it.') + '</p><p class="muted">Do NOT charge the card or take money for it. Ask again later — or the owner or a manager checks CardPointe' + (res && res.orderid ? ' for order ' + esc(res.orderid) : '') + ' and settles it here.</p><div class="row end"><button class="btn" onclick="closeModal()">OK</button></div>'); return; }
    var v = views(), me2 = who || (op ? V2.employees.emp(v.staff, op.empId) : null), by = me2 ? me2.id : null, k = pkKit(v), origin = h.key.split('|')[0], name = (me2 && me2.name) || '—';
    var mg = !!(who && who.role === 'manager');
    var recOf = function (rid) { return (k.DB.collections || []).filter(function (x) { return x.id === rid; })[0] || null; };
    if (origin === 'collect') {
      var r = recOf(h.r0.id); if (!r) { toast('⚠ The chase record is not on this tablet — nothing was recorded', true); return; }
      var c = k.custById[r.customerId] || null, o = r.orderId ? (k.orderById[r.orderId] || null) : null, left = verdict === 'charged' ? heldLeft1053(k, v, r, o, res) : null;
      if (left && !who) { toast('⚠ CardPointe shows it charged ' + money(left.took) + ', but the balance holds only ' + money(left.bal) + ' now — the owner or a manager books it (✓ It charged, their PIN): the balance paid and the ' + money(left.cents) + ' left over as the customer\'s store credit (a manager\'s press suggests it for the owner to approve). Nothing was booked; do NOT charge the card again.', true); return; }
      if (verdict === 'charged') { k.collectionSettle(r, c, o, 'Card', 'Card ····' + (String(res.last4 || '').replace(/\D/g, '').slice(-4) || '????'), Object.assign({}, res, { heldSettle: true }, mg ? { suggest1056: true } : {}), null);
        if (String(r.clearedHow || '').indexOf('already on the books') >= 0) { window.closeModal(); syncNow(); render(); return; } }
      else { r.reason = verdict === 'declined' ? 'card-declined' : 'not-charged'; delete r.idem; delete r.cpOrder; r.detail = ((verdict === 'declined' ? 'Card declined — ' : 'Card not charged — ') + ((res && res.message) || '')).slice(0, 300); r._t = Date.now(); k.saveDB(); }
      if (left && mg) { var tagM = 'CardPointe order ' + String(res.orderid || '');
        if (!rec('charge.posted', left.cid, { custId: left.cid, cents: left.cents, onAccount: true, what: ('Owed back — store credit suggested, waiting for the owner (' + tagM + ')').slice(0, 200) }, by) || !rec('credit.proposed', left.cid, { custId: left.cid, cents: left.cents, reason: ('The card took ' + money(left.cents) + ' more than the balance held (' + tagM + ') — owed back to the customer as store credit; booked by ' + name).slice(0, 200), by: String(name).slice(0, 60), cpOrder: String(res.orderid || '').slice(0, 40) }, by)) toast('⚠ The store credit suggested for the ' + money(left.cents) + ' left over could not be recorded — tell the owner', true); }
      else if (left) { var tag = 'CardPointe order ' + String(res.orderid || '');
        if (!rec('charge.posted', left.cid, { custId: left.cid, cents: left.cents, onAccount: true, what: ('Owed back — given as store credit (' + tag + ')').slice(0, 200) }, by) || !rec('credit.issued', left.cid, { custId: left.cid, cents: left.cents, reason: ('The card took ' + money(left.cents) + ' more than the balance held (' + tag + ') — owed back as store credit, booked by ' + name).slice(0, 200) }, by)) toast('⚠ The store credit for the ' + money(left.cents) + ' left over could not be recorded — tell the owner', true); }
    } else {
      var plan = V2.routedoor.heldSettlePlan(v, h.recs, verdict, res, { owner: !!who, by: name, at: Date.now(), suggest: mg });
      if (plan.refused) { toast('⚠ ' + plan.refused, true); return; }
      for (var i = 0; i < plan.facts.length; i++) { var fx = plan.facts[i]; if (!rec(fx.type, fx.key, fx.payload, by)) { toast('⚠ It could not all be recorded — the held record stays; nothing more was changed', true); render(); return; } }
      plan.close.forEach(function (x) { var r1 = recOf(x.id); if (!r1) return; r1.status = 'collected'; r1.clearedBy = name; r1.clearedAt = Date.now(); r1.clearedHow = x.how; r1._t = r1.clearedAt; });
      plan.convert.forEach(function (x) { var r1 = recOf(x.id); if (!r1) return; r1.reason = x.reason; delete r1.idem; delete r1.cpOrder; r1.detail = x.detail; r1.amount = x.cents / 100; r1._t = Date.now(); });
      k.saveDB();
      if (plan.already) { window.closeModal(); syncNow(); render(); toast('✓ CardPointe order ' + (res.orderid || '') + ' is already on the books — the held record closed, nothing booked again'); return; }
    }
    window.closeModal(); syncNow(); render();
    toast((plan && plan.said) ? '✓ ' + plan.said : (left && mg) ? '✓ CardPointe shows it charged — booked as paid; the ' + money(left.cents) + ' left over is SUGGESTED to the owner as the customer\'s store credit (Admin → Customers → Store credit suggested) — nothing is given until the owner approves it' : verdict === 'charged' ? '✓ CardPointe shows it charged — booked as paid' :     verdict === 'declined' ? '❌ The bank declined it — billed, on the Needs-Collection list' : '↩️ Not charged — billed as owed' + (origin === 'monthly' ? ' (its statement was held: send it from A/R)' : ''));
  }
  /* @money @card @owner — the owner's Payments & reversals */
  window.payPortal = function (cid) { pkKit(viewsAll()).payPortal(cid); };
  /* @refund @card @owner — for one payment asks void or refund and shows the arithmetic before the owner's PIN */
  window.payReverseAsk = function (cid, pid) { pkKit(viewsAll()).payReverseAsk(cid, pid); };
  /* @archive @money @refund — the archive step */
  function archBack(pid, facts, actor) {
    if (!facts || !facts.length) return;
    var a = viewsAll(), pids = {}, ids = {}; pids[String(pid || '')] = 1; pids[String(pid || '').replace(/\.r\d+$/, '')] = 1;
    facts.forEach(function (f) { var q = f.payload || {}; if (q.paymentId) pids[q.paymentId] = 1; if (q.orderId) ids[q.orderId] = 1; });
    a.money.payments.forEach(function (p) { if (!pids[p.id]) return; if (p.rows) p.rows.forEach(function (r) { if (r.orderId) ids[r.orderId] = 1; }); else { Object.keys(p.alloc || {}).forEach(function (k) { ids[k] = 1; }); if (p.orderId) ids[p.orderId] = 1; } });
    a.orders.forEach(function (o) { if (ids[o.id] && o.archived) rec('order.unarchived', o.id, { orderId: o.id, reason: 'money moved on it' }, actor); });
  }
  /* @refund @card @permission — with a fresh owner PIN, voids or refunds one payment */
  window.payReverseGo = function (cid, pid, asVoid) {
    pinAsk({ title: '💳↩ ' + (asVoid ? 'Void' : 'Refund') + ' — owner PIN', sub: 'Owner PIN to release the money', ok: asVoid ? '↩ Void it' : '↩ Refund it', ownerOnly: true, ownerMsg: 'Owner PIN required', gate: 'payment reversal',
      go: function (owner) { pkKit(viewsAll(), { empByPin: function () { return owner; }, onSave: saveAs(function () { return owner.id; }, { before: function (facts) { archBack(pid, facts, owner.id); }, after: function () { render(); } }), pay: function (a, b) { return payHub(a, b, owner); } }).payReverseRun(cid, pid, !!asVoid); } });
  };
  /* @card @money */
  function cardParts(per, fee) { var ps = (per || []).filter(function (x) { return x && x.open > 0; }).map(function (x) { return { orderId: x.orderId, cents: x.open }; }); if (fee > 0 && ps.length) ps[0].cents += fee; return ps.length && ps.length <= 50 ? ps : null; }
  /* @card @money @audit */
  function cardFlowBroke(cid, orderId, res, detail) { var c = views().customers.filter(function (x) { return x.id === cid; })[0];
    cardRunK().alarm({ who: c ? custName(c) : '', detail: detail, res: res }, { cid: cid, orderId: orderId || '', cents: Math.round(Number(res && res.cents) || 0) }); }
  /* @card @money */
  function planRefusal(facts) {
    for (var i = 0; i < facts.length; i++) { var f = facts[i], d = V2.registry.typeDef(f.type), bad = !d ? 'no such record' : (d.validate ? d.validate(f.payload || {}) : null); if (bad) return 'invalid ' + f.type + ': ' + bad; }
    return null;
  }
  /* @card @money */
  function cardPlanRefusal(facts, fee, cid) {
    var cpOf = function () { return { orderid: 'PREFLIGHT', retref: 'PREFLIGHT', last4: '0000' }; };
    var all = facts.map(function (f) { var p = JSON.parse(JSON.stringify(f.payload || {})); if (f.type === 'payment.taken') { p.store = store(); p.cp = cpOf(); } return { type: f.type, key: f.key, payload: p }; });
    if (fee > 0) all.push({ type: 'payment.taken', key: cid, payload: { custId: cid, cents: fee, method: 'card', store: store(), cp: cpOf() } });
    return planRefusal(V2.money.oneChargeFacts(all));
  }
  /* @card @money @audit */
  function recCardSale(cid, orderId, facts, res) {
    var no = planRefusal(facts), dol = money(Math.round(Number(res && res.cents) || 0)); var cpo = res && res.orderid ? String(res.orderid).slice(0, 24) : ''; if (!no && cpo && (((views() || {}).money || {}).payments || []).some(function (p) { return p.cp && String(p.cp.orderid) === cpo && !p.voided; })) no = 'this card charge is already on the books — the hub recorded it when the register window died; nothing is recorded twice';
    if (no) { cardFlowBroke(cid, orderId, res, 'The card was charged ' + dol + ' but the sale could not be recorded (' + no.slice(0, 160) + '). Nothing was recorded'); return false; }
    for (var i = 0; i < facts.length; i++) { var f = facts[i];
      if (!rec(f.type, f.key, f.payload)) { cardFlowBroke(cid, orderId, res, 'The card was charged ' + dol + ' but only ' + i + ' of the sale\'s ' + facts.length + ' records were written — the rest were NOT recorded'); return false; } }
    return true;
  }
  /* @card @refund */
  window.payReverseWhole = function (cid, pid) {
    pinAsk({ title: '💳↩ Void the whole card charge — owner PIN', sub: 'Every order this card charge paid gets its money back', ok: '↩ Void it all', ownerOnly: true, ownerMsg: 'Owner PIN required', gate: 'payment reversal',
      go: function (owner) { pkKit(viewsAll(), { whole: true, empByPin: function () { return owner; }, onSave: saveAs(function () { return owner.id; }, { before: function (facts) { archBack(pid, facts, owner.id); }, after: function () { render(); } }), pay: function (a, b) { return payHub(a, b, owner); } }).payReverseRun(cid, pid, true); } });
  };
  /* @money @card @pickup — a card CAPTURED at the reader whose pickup could not be recorded */
  function pkCardAlarm(c, card, detail) {
    trail('money', '⚠ CHARGE CAPTURED, PICKUP NOT COMPLETED · ' + money(card.cents) + ' · ref ' + (card.ref || '—'), { cid: c.id, who: custName(c) });
    cardFlowBroke(c.id, ((pkLists(c, views()).sel || [])[0] || {}).id || '', card, detail);
  }
/* @pickup @money @drawer — pickup: finishing, cash and change, splitting a payment, the paid screen (src/app/16-pickup-pay.js) */
  /* @pickup @money @card — the hand-over's one sale */
  function pkComplete(cid, how, card, fee, extra) {
    var v = views(), c = v.customers.filter(function (x) { return x.id === cid; })[0]; if (!c) return;
    var L = pkLists(c, v), p = pkFor(cid), plan = pkPlan(c, v, how, { payer: pkPayer(v, c) });
    if (plan.refused) { if (card) { pkCardAlarm(c, card, plan.refused + ' — the orders changed on another tablet while the card was running.'); return; } toast(plan.refused, true); return; }
    if (card && plan.open + fee !== card.cents) { pkCardAlarm(c, card, 'The amount changed while the card was running — ' + money(card.cents) + ' was charged, ' + money(plan.open + fee) + ' is due now. Nothing was recorded: a manager should check CardPointe.'); return; }   /* @card */
    var first = L.sel[0], cpId = card ? String(card.orderid || ('V2' + uid('x'))).slice(0, 24) : '';
    var rnd = (how === 'cash' && !card && plan.open > 0) ? V2.money.cashRoundSale(plan.open, plan.facts) : { payCents: plan.open, roundCents: 0 };    
    if (rnd.roundCents && extra && extra.got != null) rnd = V2.money.cashTendered(plan.open, extra.got, rnd);
    if (extra && extra.got != null && extra.got < rnd.payCents) { toast('Cash received is less than the ' + money(rnd.payCents) + ' due — nothing was recorded', true); render(); return; }
    if (rnd.roundCents) plan = Object.assign({}, plan, { facts: V2.money.cashRoundFacts(plan.facts, { roundCents: rnd.roundCents, owed: plan.open, custId: cid, orderId: first.id, store: store() }), open: rnd.payCents, owed: plan.open });
    var cpOf = function () { var x = { orderid: cpId, retref: card.ref || '', last4: card.last4 || '' }; if (card.brand) x.brand = String(card.brand).slice(0, 20); if (card.auth) x.auth = String(card.auth).slice(0, 40); return x; };
    var note1076 = L.sel.some(function (o) { return p.pre[o.id] === 'later'; }) ? ((card && (card.entry === 'keyed' || (card.entry !== 'reader' && L.later))) ? 'Paid by phone — to be picked up' : 'Paid now — to be picked up') : '', later1076 = L.later ? note1076 : '';
    for (var i = 0; i < plan.facts.length; i++) { var f = plan.facts[i];
      if (f.type === 'payment.taken') { f.payload.store = store(); if (extra && extra.checkNo) f.payload.checkNo = String(extra.checkNo).slice(0, 40); if (card) f.payload.cp = cpOf(); if (note1076 && f.payload.prepay && p.pre[f.payload.orderId] === 'later') f.payload.note = note1076; }
      if (card) continue;   /* @card */
      if (!rec(f.type, f.key, f.payload)) { render(); return; } }
    if (fee > 0) {
      plan.facts.push({ type: 'charge.posted', key: cid, payload: { custId: cid, cents: fee, orderId: first.id, what: ((v.pricebook.cardFee && v.pricebook.cardFee.label) || 'Card fee').slice(0, 80) } });
      plan.facts.push({ type: 'payment.taken', key: cid, payload: { custId: cid, cents: fee, method: 'card', orderId: first.id, store: store(), cp: cpOf() } });
    }
    if (card) plan.facts = V2.money.oneChargeFacts(plan.facts);
    if (card && !recCardSale(cid, first.id, plan.facts, card)) { render(); return; }   /* @card */
    var method = how === 'account' ? 'Account' : how === 'check' ? 'Check' : how === 'card' ? 'Card' : (plan.open > 0 || rnd.roundCents ? 'Cash' : (L.sel.some(function (o) { return V2.prepay.orderMoney(v.money, o.id).paid > 0; }) ? 'Prepaid' : 'Store credit'));
    var nums = L.sel.map(function (o) { return o.number + (!L.later && p.pre[o.id] === 'later' ? ' (paid now — KEPT for later, not handed over)' : '');   }).concat((plan.arRows || []).map(function (r) { return r.label; })), chg = extra && extra.got != null ? extra.got - plan.open : null, txn = esc((extra && extra.checkNo) || (card && card.ref) || '');
    var rcpt = V2.print.pickupReceipt(L.sel, v.pricebook, v.customers, method, plan.open, plan.credit,     chg, chg != null ? extra.got : null, (extra && extra.checkNo) || (card && card.ref) || '', fee || 0, p.pre, plan.arRows, rnd.roundCents);        
    pk = { cid: null, excl: {}, pre: {}, mode: null };
    render(); syncNow();
    pkPaidScreen(function (k) { window.__cashChange = chg != null ? chg / 100 : null; window.__cashGot = chg != null ? extra.got / 100 : null;
      k.rcptStash(rcpt, 'receipt', Number(first.store), '');
      return k.pickupPaidHtml(method, plan.open / 100, nums, txn, card && card.last4 ? { brand: card.brand || 'Card', last4: card.last4 } : null, (fee || 0) / 100, plan.credit / 100, rcpt, rnd.roundCents / 100, c, later1076); }, true);
    return true;
  }
  var cashSt = {}, cashW = {};
  /* @pickup @money — what a customer's pickup owes in cash right now */
  function pkDueNow(cid) { var v = views(), c = v.customers.filter(function (x) { return x.id === cid; })[0]; if (!c) return null; var pl = pkPlan(c, v, 'cash'); if (pl.refused) return { refused: pl.refused }; var r = pkCashRnd(pl, cid); return { open: pl.open, ar: pl.ar || 0, pay: r.payCents, round: r.roundCents }; }
  /* @drawer @money @pickup */
  function pkCashRnd(pl, cid) { return (pl && !pl.refused && pl.open > 0) ? V2.money.cashRoundSale(pl.open, pl.facts) : { payCents: (pl && pl.open) || 0, roundCents: 0 }; }    
  /* @drawer @money @pickup */
  function cashKit() { return V2.drawer.cashKit({ state: cashSt, window: cashW, document: document, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m, true); },
    pickupDue: function (cid) { var d = pkDueNow(cid); return d && d.open ? d.pay / 100 : 0; },
    cashRoundNote: function (cid) { var d = pkDueNow(cid); return d && d.open ? V2.drawer.cashRoundLine(d.open, d.round) : ''; },
    cashOwed: function (cid) { var d = pkDueNow(cid); return d && d.open && d.round ? d.open / 100 : null; },
    payPickup: function (cid) { window.closeModal(); pkComplete(cid, 'cash', null, 0, { got: Math.round((Number(cashW.__cashGot) || 0) * 100) }); } }); }
  /* @drawer @pickup — opens the cash box for a pickup */
  function pkCashBox(cid) { var d = pkDueNow(cid); if (!d) return; if (d.refused) { toast(d.refused, true); return; } pk.mode = null; cashW.__cashGot = null; cashKit().payCashCalc(cid); }
  /* @pickup @money — the split's pieces */
  function pkSplitPlan(cid) {
    var v = views(), c = v.customers.filter(function (x) { return x.id === cid; })[0]; if (!c) return null;
    var L = pkLists(c, v); if (L.ask) return { refused: L.ask + ' — it is not paid ahead until the owner decides; untick it to take the rest' };
    var pl = V2.prepay.pickupPlanMany(L.sel, v.money, v.orders, 'cash', pkFor(cid).pre);
    return pl.refused ? { refused: pl.refused } : { open: pl.open, per: (pl.per || []).filter(function (x) { return x.open > 0; }), c: c };
  }
  /* @pickup @money — the ➗ Split payment box */
  window.pkSplitAsk = function (cid) {
    var sp = pkSplitPlan(cid); if (!sp) return; if (sp.refused) { toast(sp.refused, true); return; }
    if (!pkDrawer(views())) { toast('💵 Count a drawer in first — cash and checks go in the drawer', true); return; }
    if (!(sp.open > 0)) { toast('Nothing is owed on this pickup', true); return; }
    window.__v1modal('<h2>➗ Split payment</h2><p>Due now: <b class="big num">' + money(sp.open) + '</b></p>' +
      '<form data-form="pksplit" data-id="' + esc(cid) + '" data-due="' + sp.open + '"><div class="grid3">' +
      '<label>💵 Cash $<input name="cash" inputmode="decimal" autocomplete="off" placeholder="0.00" oninput="pkSplitCalc(this.form)"></label>' +
      '<label>🧾 Check $<input name="check" inputmode="decimal" autocomplete="off" placeholder="0.00" oninput="pkSplitCalc(this.form)"></label>' +
      '<label>Check #<input name="no" autocomplete="off" placeholder="number"></label></div>' +
      '<p id="pksplit-left" style="font-size:18px;margin:12px 0">Left to pay: <b>' + money(sp.open) + '</b></p>' +
      '<p class="muted" style="margin:0 0 10px">The cash and check are recorded now. The pickup screen then shows what is left — press 💳 Card (or any tender) to finish.</p>' +
      '<div class="row end"><button type="button" class="back" onclick="closeModal()">Cancel</button><button class="btn green">Take cash &amp; check now ▶</button></div></form>');
    setTimeout(function () { var i = (document.querySelector('[data-form="pksplit"] [data-field="cash"]') || document.querySelector('[data-form="pksplit"] input')); if (i) i.focus(); }, 0);
  };
  /* @pickup @money — the split box's live "left to pay" */
  window.pkSplitCalc = function (f) {
    var due = Number(f.dataset.due) || 0, cents = function (n) { var el = f.querySelector('[data-field="' + n + '"]') || f.elements[n]; return Math.round((Number(String((el && el.value) || '').replace(/[^0-9.]/g, '')) || 0) * 100); };
    var chk = cents('check'), sc = V2.money.cashFinish(due - chk, cents('cash')), left = due - sc.owes - chk, el = document.getElementById('pksplit-left'), rest = due - chk, rr = rest > 0 ? V2.money.cashTake(rest) : null;
    var rw = function (c) { return '🪙 cash rounding ' + (c < 0 ? '−' : '+') + money(Math.abs(c)); };
    if (el) el.innerHTML = left < 0 ? '<span class="bad">That is ' + money(-left) + ' more than is due</span>' : sc.round ? 'Left ' + (chk ? 'after the check' : 'to pay') + ': <b>' + money(rest) + '</b> <span class="good">— ' + money(sc.cash) + ' in cash finishes it at the nickel (' + rw(sc.round) + ', the Common Cents Act): ' + (chk ? 'the check is taken now, then ' : '') + 'press Complete ' + money(sc.cash) + ' to take the cash with the hand-over</span>' : 'Left to pay: <b>' + money(left) + '</b>' + (left > 0 ? ' <span class="muted">— finish it with 💳 Card or any tender' + (rr && rr.roundCents ? ' · or ' + money(rr.payCents) + ' in cash (' + rw(rr.roundCents) + ')' : '') + '</span>' : ' <span class="good">— paid in full</span>');
  };
  /* @pickup @money — takes the split's cash and check parts */
  function pkSplitTake(cid, d) {
    var sp = pkSplitPlan(cid); if (!sp) return; if (sp.refused) { toast(sp.refused, true); return; }
    if (!pkDrawer(views())) { toast('💵 Count a drawer in first', true); return; }
    var cents = function (n) { return Math.round((Number(String(d.get(n) || '').replace(/[^0-9.]/g, '')) || 0) * 100); };
    var cash = cents('cash'), chk = cents('check'), no = String(d.get('no') || '').trim(), sc = V2.money.cashFinish(sp.open - chk, cash), atNickel = !!sc.round;
    if (cash < 0 || chk < 0 || cash + chk <= 0) { toast('Enter a cash or check amount', true); return; }
    if (sc.owes + chk > sp.open) { toast('That is more than the ' + money(sp.open) + ' due — nothing was taken', true); return; }
    if (chk > 0 && !no) { toast('Enter the check number', true); return; }
    var left = sp.per.map(function (x) { return { orderId: x.orderId, open: x.open }; }), facts = [];
    (atNickel ? [['check', chk]] : [['cash', cash], ['check', chk]]).forEach(function (part) { var rest = part[1];
      left.forEach(function (x) { if (rest <= 0 || x.open <= 0) return; var take = Math.min(rest, x.open); x.open -= take; rest -= take;
        var pp = { custId: cid, cents: take, method: part[0], orderId: x.orderId, prepay: true, full: x.open === 0, store: store() }; if (part[0] === 'check') pp.checkNo = no.slice(0, 40);
        facts.push(pp); }); });
    for (var i = 0; i < facts.length; i++) if (!rec('payment.taken', cid, facts[i])) { toast('⚠ Only ' + i + ' of ' + facts.length + ' parts were recorded — check this customer\'s payments before taking more', true); render(); syncNow(); return; }
    window.closeModal(); pk.mode = atNickel ? 'cash' : null; render(); syncNow();
    if (atNickel) { toast((chk ? '➗ Took ' + money(chk) + ' check #' + no + ' — the ' : '➗ The ') + money(sp.open - chk) + ' left is ' + money(sc.cash) + ' in cash at the nickel (🪙 cash rounding ' + (sc.round < 0 ? '−' : '+') + money(Math.abs(sc.round)) + '): press Complete ' + money(sc.cash) + ' to take it with the hand-over'); return; }
    var rest = sp.open - cash - chk;
    toast('➗ Took ' + [cash ? money(cash) + ' cash' : '', chk ? money(chk) + ' check #' + no : ''].filter(Boolean).join(' + ') + (rest > 0 ? ' — ' + money(rest) + ' left: press 💳 Card (or any tender) to finish' : ' — paid in full: press Complete'));
  }
  /* @drawer — the cash box works the change out again as the amount handed over is typed */
  window.cashCalc = function () { cashKit().cashCalc(); };
  /* @drawer — a quick-amount button on the cash box */
  window.setCash = function (x) { cashKit().setCash(x); };
  /* @drawer @pickup @money — Complete on the cash box */
  window.cashDone = function (cid) { var d = pkDueNow(cid); if (!d) return; if (d.refused) { toast(d.refused, true); return; } cashSt.__cashDue = d.pay / 100; cashSt.__cashOwed = d.open && d.round ? d.open / 100 : null; cashKit().cashDone(cid); };    
  /* @pickup @receipt — the screen after money is taken */
  function pkPaidScreen(draw, keys) { var k = pkKit(views()); window.__v1modal('<div class="v1rep">' + draw(k) + '</div>'); if (keys) keysKit().pickupReceiptKeys(); }
  /* @receipt @print — prints the pickup receipt through the tablet's gated print */
  window.pickupPrintReceipt = function () { pkKit(views()).pickupPrintReceipt(); };
  /* @pickup @nav — Continue after a pickup */
  window.pickupFinish = function () { pkKit(views()).pickupFinish(); };
  /* @pickup @quick @nav — the paid screen's 🧾 Quick drop-off */
  window.pickupQuick = function (cid) { pkKit(views()).pickupQuick(cid); };
  /* @pickup @quick @nav */
  function pkQuickOpen(cid) {
    if (tab === 'customers' && pick.cust === cid && !pick.order) { custQk = { cid: cid, v: true }; render(); } else window.startQuick(cid);
    setTimeout(function () { var qf = keysTopBox() ? null : document.querySelector('#main form[data-form="neworder"]'); if (qf) { qf.setAttribute('tabindex', '-1'); qf.focus(); } }, 0);
  }
  /* @pickup @quick @keyboard */
  function pkQuickEnter(ev) {
    if (ev.key !== 'Enter' && ev.keyCode !== 13) return;
    var b = document.activeElement; if (!b || b.id !== 'pkQuick' || !document.getElementById('pkDone')) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); b.click();
  }
  window.addEventListener('keydown', pkQuickEnter, true);
  var qk = { cid: null, f: {} }, qkPick = null, qkSecond = null, dnPick = null;
/* @quick @intake @bag — the quick drop: taking bags in, adding to a ticket, rush dates, happy bags (src/app/17-quick-drop.js) */
  /* @quick @intake */
  function quickKit(v) { var minted = []; return V2.quick.kitFor(v.pricebook, v.customers, { store: Number(store()) || 1, window: window, uid: function () { return uid('o'); },
    number: function (sid) { var num = V2.numbers.kitFor(v.orders.concat(minted), { band: numBand(), v1: v.pricebook.numbering === 'v1', logEvent: function (a, b) { toast(a + ' — ' + b, true); } }).next(sid); minted.push({ number: num }); return num; } }); }
  /* @quick @intake @render — the Quick intake form on a customer's card */
  function quickForm(c, v) {
    if (qk.cid !== c.id) qk = { cid: c.id, f: quickKit(v).formDefaults(c.id) };
    var f = qk.f, route = !!(c.route && String(c.route).trim()), pd = f.promise || quickKit(v).promiseFor(c.id, f);
    return intakeQuickNotes(c, v) + '<form data-form="neworder" data-id="' + esc(c.id) + '" class="quick">' + intakeQuickBar(c) + '<div class="qk-grid">' +
      '<label>① 👕 Press<input name="press" type="number" min="0" max="999" inputmode="numeric" value="' + esc(f.press == null ? '' : f.press) + '" placeholder="0"></label>' +
      '<label>② 🏠 Household<input name="hh" type="number" min="0" max="99" inputmode="numeric" value="' + esc(f.hh == null ? '' : f.hh) + '" placeholder="0"></label>' +
      '<label class="qk-wf">③ 🧺 Wash &amp; Fold<span class="qk-wfbox"><input name="wf" type="checkbox"' + (f.wf ? ' checked' : '') + ' data-act="qk-tick"> a bag to weigh</span></label></div><div class="row qk-ticks">' +
      '<label class="tick"><input name="rush" type="checkbox"' + (f.rush || c.noRushCharge ? ' checked' : '') + (c.noRushCharge ? ' disabled' : '') + ' data-act="qk-tick"> ⚡ Rush' + (c.noRushCharge ? ' <span class="pill ready">free rush</span>' : '') + '</label>' +
      '<label class="tick"><input name="alt" type="checkbox"' + (f.alt ? ' checked' : '') + ' data-act="qk-tick"> ✂ Alterations</label>' +
      (route ? '<label class="tick"><input name="counter" type="checkbox"' + (f.counter ? ' checked' : '') + ' data-act="qk-tick"> 🏪 They\'ll collect it here</label>' : '') + '</div>' +
      '<div class="row"><label>📅 Promise date' + (route && !f.counter ? ' <span class="pill">🚚 the Wednesday run</span>' : '') + '<input name="promise" type="date" value="' + esc(pd) + '"></label>' +
      '<label style="flex:1">Comment (prints on every ticket)<input name="note" autocomplete="off" value="' + esc(f.comment || '') + '" placeholder="e.g. hem the left leg 1/2 inch"></label><button class="go">Take in</button></div></form>';
  }
  /* @quick @input — reads the Quick form's counts and ticks into numbers and yes / no */
  function quickRead(form) { var d = formRead(form); return { press: Math.max(0, parseInt(d.get('press'), 10) || 0), hh: Math.max(0, parseInt(d.get('hh'), 10) || 0), wf: d.get('wf') ? 1 : 0, rush: !!d.get('rush'), alt: !!d.get('alt'), counter: !!d.get('counter'), promise: String(d.get('promise') || ''), comment: String(d.get('note') || '').trim().slice(0, 2000) }; }
  /* @quick @input — the form as it stands, to draw it again */
  function quickKeepRead(form) { var d = formRead(form), nf = quickRead(form); if (String(d.get('press') || '') === '') nf.press = null; if (String(d.get('hh') || '') === '') nf.hh = null; return nf; }
  /* @quick @intake @input — the Quick form keeps what is typed, keystroke by keystroke, where every redraw draws it from */
  function quickKeepTyped(e) {
    var t = e && e.target, f = t && t.closest ? t.closest('form[data-form="neworder"]') : null; if (!f || qk.cid !== f.dataset.id) return;
    var d = formRead(f), nf = quickKeepRead(f);
    nf.comment = String(d.get('note') || '').slice(0, 2000); nf.promise = t === byName(f, 'promise') ? nf.promise : (qk.f.promise || '');
    qk.f = nf;
  }
  document.addEventListener('input', quickKeepTyped, true); document.addEventListener('change', quickKeepTyped, true);
  /* @store @intake @tax — the 🏪 pickup-store ask */
  function pickupAskBox(theirs, act) {
    cardBox('<div style="font-size:36px">🏪</div><h2>' + esc(storeName(theirs)) + ' customer at the ' + esc(storeName(store())) + ' counter</h2><p><b>Make ' + esc(storeName(store())) + ' their store, or which store will they pick this one up at?</b></p>' +
      '<p class="muted">The order goes to the store they pick it up at: its sales tax and invoice, and at assembly its tickets print for that store so the clothes go there.</p><div class="row" style="justify-content:center;flex-wrap:wrap;gap:8px">' +
      '<button class="go" data-act="' + act + '" data-s="' + esc(store()) + '" data-main="1">🏠 Make ' + esc(storeName(store())) + ' their store</button>' +
      '<button class="plain" data-act="' + act + '" data-s="' + esc(store()) + '">Just this order here</button><button class="plain" data-act="' + act + '" data-s="' + esc(theirs) + '">' + esc(storeName(theirs)) + ' — their store</button><button class="plain" data-act="card-close">Cancel</button></div>');
  }
  /* @customer @store @fact — the 🏪 box's "Make <here> their store" */
  function mainStoreHere(cid) { var st = String(store()); if (!rec('customer.edited', cid, { custId: cid, set: { store: st }, log: { type: 'Customer edited', detail: 'Main store changed to ' + storeName(st) + ' at the counter' } })) return false; toast('🏠 ' + storeName(st) + ' is now their store'); syncNow(); return true; }
  /* @quick @intake @store — the Quick ask taken in */
  function quickTake(cid, f, pickStore) {
    var v = views(), k = quickKit(v), same = f && !f.second && !qk.hb ? quickSameDay(v, cid, f) : null;
    if (same) { qkSecond = { cid: cid, f: f, pickStore: pickStore }; quickSecondAsk(v, same, f); return; }
    var r = k.take(cid, f, pickStore);
    if (r.refused) { toast(r.refused, true); return; }
    if (r.ask) {
      qkPick = { cid: cid, f: f };
      pickupAskBox(r.ask.store, 'qk-store');
      return;
    }
    var made = [];
    r.orders.forEach(function (o) {
      var pl = { orderId: o.id, number: o.number, custId: cid, store: String(o.storeId), pieces: o.pieceCount, promise: o.promise, rush: !!o.rush, kind: o.kind };
      if (o.alterations) pl.alterations = true;
      if (!rec('order.received', o.id, pl)) return;
      if (o.fulfill) rec('order.set', o.id, { orderId: o.id, set: { fulfill: o.fulfill } });
      if (o.rungStore != null && Number(o.rungStore) !== Number(o.storeId)) rec('order.set', o.id, { orderId: o.id, set: { rungStore: Number(o.rungStore) } });
      if (o.comments) rec('order.noted', o.id, { orderId: o.id, note: String(o.comments).slice(0, 2000) });
      made.push(o);
    });
    r.notes.forEach(function (t) { toast(t); });
    if (!made.length) { render(); return; }
    qk = { cid: null, f: {} };
    qkFoldAfterTakeIn(cid);
    var nt = r.notify ? intakeText(r.notify.kind, r.notify.body, cid, made.map(function (o) { return o.id; })) : { sent: false, reason: 'no customer' };
    render(); intakeKit(views()).quickDone(made, cid, nt); syncNow();
  }
  /* @quick @order */
  function quickSameDay(v, cid, f) {
    var day = new Date().toDateString(), here = String(store()), kinds = [];
    if (f) { if (f.press > 0) kinds.push('press'); if (f.hh > 0) kinds.push('household'); if (f.wf) kinds.push('washfold'); }
    var mine = (v.orders || []).filter(function (o) { return o && o.custId === cid && !o.voided && o.status === 'received' && o.kind !== 'express' && o.receivedAt && new Date(o.receivedAt).toDateString() === day &&
      String(o.rungStore != null ? o.rungStore : o.store) === here && (!kinds.length || kinds.indexOf(o.kind || 'press') >= 0) && !(f && f.counter && o.fulfill === 'route'); });
    mine.sort(function (a, b) { return (b.receivedAt || 0) - (a.receivedAt || 0); });
    return mine[0] || null;
  }
  /* @quick @render — the Happy Bag's question for a counted drop-off */
  function quickSecondAsk(v, o, f) {
    f = f || {}; var c = (v.customers || []).filter(function (x) { return x.id === o.custId; })[0] || {}, at = o.receivedAt ? new Date(o.receivedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
    var n = (f.press || 0) + (f.hh || 0), typed = [n ? n + ' piece' + (n === 1 ? '' : 's') : '', f.wf ? '🧺 a bag to weigh' : '', f.alt ? '✂ alterations' : '', f.rush ? '⚡ rush' : '', f.comment ? '“' + esc(String(f.comment).slice(0, 80)) + '”' : ''].filter(Boolean).join(' · ');
    var carries = (f.comment ? 'the note typed here' : '') + (f.alt && !o.alterations ? (f.comment ? ' and ' : '') + 'the ✂ alterations mark' : ''), stays = 'its piece count' + (f.rush && !o.rush ? ', ⚡ rush' : '') + ' and promise stay as they are';
    cardBox('<div style="font-size:38px">🧾</div><h2>Same ticket, or a new one?</h2><p class="muted" style="margin:6px 0 2px">' + esc(((c.first || '') + ' ' + (c.last || '')).trim() || c.business || 'This customer') + ' already has a ticket taken in today, not detailed yet:</p>' +
      '<p style="margin:0 0 4px"><b>' + esc(o.number) + '</b> · taken in ' + esc(at) + ' · ' + (o.pieces || 0) + ' piece' + (o.pieces === 1 ? '' : 's') + (o.alterations ? ' · ✂ alterations' : '') + (o.rush ? ' · ⚡ rush' : '') + (o.note ? ' · “' + esc(String(o.note).slice(0, 80)) + '”' : '') + '</p>' +
      (typed ? '<p style="margin:0 0 4px">Typed here: ' + typed + '</p>' : '') +
      '<p class="muted" style="font-size:13px;margin:8px 0 12px">A separate drop-off gets its own ticket. <b>Same ticket</b> adds ' + (carries || 'nothing typed here') + ' to ' + esc(o.number) + ' — ' + stays + ', and Detail counts every piece.</p>' +
      '<div class="row" style="justify-content:center;gap:8px;flex-wrap:wrap"><button class="go" data-act="qk-new">🧾 A new ticket — take it in</button>' +
      '<button class="plain" data-act="qk-same" data-id="' + esc(o.id) + '">📂 Same ticket — add to ' + esc(o.number) + '</button><button class="plain" data-act="card-close">Cancel</button></div>');
  }
  /* @quick @order @fact — "📂 Same ticket" */
  function quickAddToTicket(o, f) {
    var did = [], typed = String((f && f.comment) || '').trim();
    if (typed && rec('order.noted', o.id, { orderId: o.id, note: ((o.note ? String(o.note) + ' · ' : '') + typed).slice(0, 2000) })) did.push('note');
    if (f && f.alt && !o.alterations && rec('order.set', o.id, { orderId: o.id, set: { alterations: true } })) did.push('alterations');
    return did;
  }
  /* @quick @customer — a customer's card opened FRESH */
  function qkFresh(cid) { if (tab === 'customers' && pick.cust === cid) return; if (qk.hb && qk.cid === cid) return; qk = { cid: null, f: {} }; if (custQk.auto) custQk = { cid: null, v: null }; }
  /* @quick @print @bag */
  window.quickFinish = function (ids, withCustomer) { intakeKit(views()).finish(ids, withCustomer); };
  /* @print @switch @intake */
  function intakePrintMany(list) {
    var v = views(), pk = V2.print.kitFor(v.pricebook, v.customers);
    var out = []; list.forEach(function (x) { var qd = pk.printQrPayload(x.text, ''), o = /^ALT-/i.test(qd || '') ? v.orders.filter(function (y) { return y && y.number === qd.slice(4) && y.alterations; })[0] : null;
      if (o && Number(o.pieces) > 1) V2.altpieces.altPieceTickets(x.text, o.number, o.pieces).forEach(function (t) { out.push({ text: t.text, qrData: t.qrData, store: x.store, copies: 1 }); });
      else out.push({ text: x.text, qrData: qd, store: x.store, copies: x.copies || 1 }); });
    if (!printOn()) { showTicket({ text: out.map(function (x) { return x.text; }).join('\n\n- - - - - - - - - - - -\n\n'), rack: '', qr: '' }, 'Printing is OFF on this tablet — nothing was sent to a printer; turn it on in Settings. This is what it would print.'); return; }
    out.forEach(function (x) { sendToPrinter({ text: x.text, rack: '', qr: x.qrData ? qrPngDataURL(x.qrData) : '', qrData: x.qrData, store: pk.storeFamily(Number(x.store)), copies: x.copies }, true); });
  }
  /* @render */
  function intakeModal(h) { window.__v1modal(/onclick="closeModal\(\)"/.test(h) ? h : h + '<div class="row" style="justify-content:flex-end;margin-top:10px"><button class="plain" onclick="closeModal()">Close</button></div>'); }
  /* @quick @input — the Quick form's Comments text */
  function intakeComment() { var n = byName(document.querySelector('form[data-form=neworder]'), 'note'); return n ? String(n.value || '').trim().slice(0, 2000) : undefined; }
  /* @bag @intake — the Quick form's Rush tick and promise date, for the 📦 Happy Bag */
  function intakeRushDate() { var f = document.querySelector('form[data-form=neworder]'), r = byName(f, 'rush'), p = byName(f, 'promise'); return { rush: r ? !!r.checked : undefined, promise: p ? String(p.value || '') : undefined }; }
  /* @bag @intake — the Happy Bag kit */
  function hbKit(v, extra) {
    var x = extra || {}, me = op ? V2.employees.emp(v.staff, op.empId) : null, minted = [], rd = intakeRushDate();
    return V2.happybag.kitFor(v, { store: Number(store()) || 1, window: window, comment: x.comment !== undefined ? x.comment : intakeComment(), rush: rd.rush, promise: rd.promise, uid: function () { return uid('o'); },
      number: function (sid) { var num = V2.numbers.kitFor(v.orders.concat(minted), { band: numBand(), v1: v.pricebook.numbering === 'v1', logEvent: function (a, b) { toast(a + ' — ' + b, true); } }).next(sid); minted.push({ number: num }); return num; },
      modal: function (h) { intakeModal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); }, go: function (s, p) { window.go(s, p); },
      startQuick: function (cid, opts) { hbOpenQuick(cid, opts); }, customerCard: function (cid) { searchOpenCust(cid); }, newDetailOrder: function (cid) { window.newDetailOrder(cid); },
      pickupOffer: function (cid) { return hbPickupOffer(cid); },
      onSave: saveAs(function () { return me ? me.id : null; }, { then: function (facts) { var tf = facts.filter(function (f) { return f.type === 'order.received'; })[0]; if (tf) { qk = { cid: null, f: {} }; qkFoldAfterTakeIn((tf.payload || {}).custId); } } }),
      notify: function (kind, body, cid, oids) { return intakeText(kind, body, cid, oids); },
      printText: function (text, sid) { sendToPrinter({ text: text, rack: '', qr: '', store: V2.print.kitFor(v.pricebook, v.customers).storeFamily(Number(sid)), copies: 1 }, false); },
      printRaw: function (text, sid) { sendToPrinter({ text: text, rack: '', qr: '', store: V2.print.kitFor(v.pricebook, v.customers).storeFamily(Number(sid)), copies: 1 }, true); } });
  }
  /* @bag @pickup */
  function hbPickupOffer(cid) {
    var v = views(), ids = V2.pickup.pickupReadyIds(v.orders, cid); if (!ids.length) return null;
    var pcs = 0; v.orders.forEach(function (o) { if (ids.indexOf(o.id) >= 0) pcs += (o.lines || []).length || Number(o.pieces) || 0; });
    var d = pkDueNow(cid); return { orders: ids.length, pieces: pcs, due: d && d.open > 0 ? money(d.pay) + ' due' : 'nothing due now' };
  }
  /* @sms @intake — the drop-off */
  function intakeText(kind, body, cid, oids) {
    var v4 = views(), d = V2.texts.notifyText(kind, body, cid, v4.pricebook, v4.orders, v4.customers, v4.money), c4 = v4.customers.filter(function (x) { return x.id === cid; })[0];
    textOut(kind, cid, d, oids, function (st, why) { intakeTextSaid(st === 'sent' ? 'Text sent to ' + ((c4 && c4.first) || '') : st === 'queued' ? '🌙 Quiet hours — the text goes after 8 AM' : st === 'waiting' ? TEXT_WAIT_WORDS : st === 'off' ? 'No text — texting is switched off on the hub. Ask the owner to turn it back on.' : 'No text — ' + (why || st)); });
    return d.sent ? { sent: false, reason: 'sending…' } : { sent: false, reason: d.reason };
  }
  /* @sms @render — writes what happened to the text into the intake popup's 📲 line */
  function intakeTextSaid(said) { var box = document.getElementById('formbox'); if (!box) return; var ps = box.querySelectorAll('p'); for (var i = 0; i < ps.length; i++) { var h = ps[i].innerHTML, at = h.indexOf('📲'); if (at < 0) continue; ps[i].innerHTML = h.slice(0, at) + '📲 ' + esc(said) + (/\.\s*$/.test(h) ? '.' : ''); return; } }
  /* @bag @quick @nav — opens a customer's Quick form, the Happy Bag already chosen when they came in by a bag tag */
  function hbOpenQuick(cid, opts) { window.closeModal(); qk = { cid: cid, f: quickKit(views()).formDefaults(cid), hb: !!(opts && opts.hb) }; searchOpenCust(cid); window.scrollTo(0, 0); }
  /* @bag @intake */
  window.bagSecondGo = function (cid, mode) { hbKit(views()).bagSecondGo(cid, mode); };
  /* @quick @bag @render — the line above Quick's counts */
  function intakeQuickBar(c) {
    if (qk.cid === c.id && qk.hb) return '<div class="row between" style="margin:0 0 8px;background:#eef6ff;border:2px solid #1666b0;border-radius:8px;padding:10px 12px;gap:8px;color:#11497f"><div><b style="font-size:17px">🎒 Happy Bag</b> <span class="muted">— scanned from their tag · no count, no ticket, we text them</span></div><button type="button" class="go" data-act="in-hb" data-id="' + esc(c.id) + '">Finish <span style="opacity:.85;font-size:11px">F12</span></button></div>';
    return '<div class="row" style="margin:0 0 8px;gap:8px;flex-wrap:wrap"><button type="button" class="go" data-act="in-detnow" data-id="' + esc(c.id) + '">👕 Detail now (skip counting)</button><button type="button" class="go" data-act="in-hb" data-id="' + esc(c.id) + '">📦 Happy Bag — no count, no ticket (just text them)</button></div>';
  }
  /* @bag @scan — could this text be an HB bag tag */
  function hbTagLike(q) { return /h[\s-]*b/i.test(String(q || '')); }
  /* @bag @scan @permission — a bag tag scanned on Home */
  function hbHomeScan(q) { if (!hbTagLike(q)) return false; var k = hbKit(views()), c = k.matchBagCode(q); if (!c) return false;
    pinAsk({ title: 'Bag tag ' + String(q).toUpperCase() + ' — your PIN', sub: 'What you do here is written down under your name.', ok: 'Open', gate: 'home scan',
      go: function (emp) { leaveTab('customers'); op = { empId: emp.id, tab: 'customers' }; tab = 'customers'; hbKit(views()).bagScan(q, 'quick'); } });
    return true; }
/* @detail @customer @intake — what the take-in buttons do, drafts, and the customer's notes and alarms (src/app/18-intake-actions.js) */
  /* @intake @bag @detail — the intake buttons */
  function intakeAct(act, b) {
    if (act === 'in-hb') { hbKit(views()).createExpressBag(b.dataset.id); render(); return; }
    if (act === 'in-detnow') { var rdn = intakeRushDate(); qkCarry = { cid: b.dataset.id, rush: !!rdn.rush, promise: rdn.promise || '', at: Date.now() }; window.newDetailOrder(b.dataset.id); return; }
    if (act === 'in-detnew') { qkCarry = null; window.newDetailOrder(b.dataset.id); return; }    
    if (act === 'in-dpick') { inDet.q = ''; intakeKit().detailChoose(b.dataset.id); return; }
    if (act === 'in-dnew') { var nk = searchKit(); nk.state.params.cq = inDet.q.trim(); inDet.q = ''; nk.newCustomerPrompt(); return; }
  }
  var inDet = { q: '', hi: -1 };
  var qkCarry = null;
  /* @detail @intake @order */
  function draftPromKit(d, quiet) { var vv = views(); return V2.promisedate.kitFor({ orders: [V2.intake.v2DraftOrder(d)], customers: vv.customers, pricebook: vv.pricebook }, { toast: function (m) { toast(m); }, closeModal: function () { window.closeModal(); }, go: function () { if (!quiet) render(); }, record: function (oid, promise) { d.promise = promise; return true; } }); }
  /* @detail @intake @quick — the Quick form's Rush tick and date onto the draft Detail now just made for that customer */
  function draftFromQuick(d, q, c) {
    if (!q || q.cid !== d.customerId || Date.now() - q.at > 10 * 60000 || !c || (c.route && String(c.route).trim())) return;
    if (q.rush) d.rush = true;
    if (/^\d{4}-\d{2}-\d{2}$/.test(q.promise)) draftPromKit(d, true).setPromise(d.id, q.promise, 0);
  }
  /* @detail @intake — Detail opens on a Detail-now DRAFT for a customer */
  function intakeDetOpenDraft(d) {
    intakeDraftLeave(); if (det && !det.fresh) detKeep();
    var v = views(), c = v.customers.filter(function (x) { return x.id === d.customerId; })[0];
    draftFromQuick(d, qkCarry, c); qkCarry = null;
    var o = V2.intake.v2DraftOrder(d);
    det = { orderId: d.id, draft: V2.pricing.draftFromOrder(o), mode: 'order', piece: null, sv: '', q: '', pending: null, from: tab === 'detail' ? 'detail' : tab,
      attn: V2.prefs.attention(c, o, 'detail'), attnAck: false, newRem: [], fresh: d, freshRem: [] };
    detCarryRush(v, o);
    if (op && op.tab === tab) op.tab = 'detail';
    tab = 'detail'; render(); window.scrollTo(0, 0);
    detAttnGate(o, c);
    setTimeout(function () { dwKit().refocus(); }, 0);
  }
  /* @detail @intake @order */
  function intakePromote(force) {
    if (!det || !det.fresh) return true; var d = det.fresh;
    if (!intakeKit(views()).promote(d, force ? { lines: [{ desc: 'Wash & Fold' }] } : det.draft)) return false;
    det.fresh = null; (det.freshRem || []).forEach(function (t) { rec('order.reminder', d.id, { orderId: d.id, reminderId: uid('r'), text: t.slice(0, 500) }); }); det.freshRem = [];
    if (det.freshNote) rec('order.noted', d.id, { orderId: d.id, note: det.freshNote }); det.freshNote = '';
    if (d.redoAll) rec('order.redoSet', d.id, { orderId: d.id, on: true, reason: d.redoAll.reason, by: d.redoAll.by, byId: d.redoAll.byId }, d.redoAll.byId);
    else if (d.redoReq) rec('order.redoRequested', d.id, { orderId: d.id, reason: d.redoReq.reason, by: d.redoReq.by, byId: d.redoReq.byId }, d.redoReq.byId);
    det.base = V2.detailedit.draftBase(detOrder(views())); syncNow(); return true;
  }
  /* @detail @intake — leaving a Detail-now draft with pieces makes its ticket and keeps the pieces on this tablet */
  function intakeDraftLeave() { if (!det || !det.fresh || !det.draft || !(det.draft.lines.length || det.draft.orderUpcharges.length)) return; if (intakePromote(false)) { detKeep(); toast('🆕 Kept — the pieces are on ' + ((orderById(views(), det.orderId) || {}).number || 'the new ticket') + ', not saved yet'); } }
  /* @detail @intake — a Detail-now draft's buttons */
  function intakeDraftAct(act) {
    if (act === 'det-rem-add') { var t = String((document.getElementById('det-rem') || {}).value || '').trim(); if (!t) { toast('Type the reminder first', true); return true; } det.freshRem.push(t.slice(0, 500)); toast('Reminder kept — it goes on the ticket when the detail is saved'); render(); return true; }
    if (act === 'det-bagwf') { if (!intakePromote(true)) { toast('That bag could not be started — try again', true); return true; } return false; }
    if (act === 'det-disc') { if (!intakePromote(false)) { toast('Put the first piece on — a discount goes on a ticket, and this one is not made yet', true); return true; } return false; }
    return false;
  }
  /* @detail @render — the Not saved yet note on a Detail-now draft */
  function intakeDraftNote() { if (!det || !det.fresh) return ''; return '<div class="card note"><span class="pill">✏️ Not saved yet</span> Nothing is saved yet — the ticket and its number are created the moment the detail is saved (or when you leave it with a piece on it). Picked the wrong name? Go back before putting a piece on; nothing is written.' + ((det.freshRem || []).length ? '<div class="muted" style="margin-top:6px">🔔 ' + det.freshRem.map(esc).join(' · 🔔 ') + ' (goes on with the ticket)</div>' : '') + '</div>'; }
  /* @detail @customer @render — the Detail tab's customer search to start a new order */
  function intakeDetailPick(v) {
    var q = inDet.q.trim(), k = q ? searchKit() : null, list = inDetList(q), hi = q ? V2.keys.quickHi(inDet.hi, list.length) : -1;
    return '<div class="card"><h2>Start a new order — find or add a customer</h2><p class="muted" style="margin:0 0 8px">Pick a customer (or add a new one) to start detailing right away — no quick count needed.</p>' +
      '<input id="indq" value="' + esc(inDet.q) + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Search name or phone… (or scan their bag tag)" style="width:100%">' +
      (q ? '<div class="list" style="margin-top:8px">' + list.map(function (x, i) { return '<div class="item" data-act="in-dpick" data-id="' + esc(x.id) + '"' + inDetHiAttr(i === hi) + '><span><b>' + esc(k.custListLabel(x)) + '</b> <span class="muted">' + esc(k.fmtPhone(x.phone)) + '</span></span><span>Select ▶</span></div>'; }).join('') +
        '<div class="item" data-act="in-dnew"' + inDetHiAttr(hi === list.length) + '><span>➕ <b>New customer</b> "' + esc(q) + '"</span><span>Add ▶</span></div></div>' : '') + '</div>';
  }
  /* @detail @customer @keyboard */
  function inDetList(q) { q = String(q || '').trim(); return q ? searchKit().quickMatches(q).slice(0, 12) : []; }
  /* @detail @keyboard @render */
  function inDetHiAttr(on) { return on ? ' id="dqhi" style="outline:2px solid var(--brand);outline-offset:-2px"' : ''; }
  /* @detail @keyboard */
  function inDetKey(ev) {
    var q = String(inDet.q || '').trim(); if (!q) return; ev.preventDefault();
    var last = inDetList(q).length; inDet.hi = ev.key === 'ArrowDown' ? Math.min((inDet.hi == null ? -1 : inDet.hi) + 1, last) : Math.max((inDet.hi == null ? last + 1 : inDet.hi) - 1, 0);
    var b = document.getElementById('indq'), pos = b ? b.selectionStart : null; renderDetail();
    var n = document.getElementById('indq'); if (n) { n.focus(); if (pos != null) { try { n.setSelectionRange(pos, pos); } catch (e) {} } }
    var r = document.getElementById('dqhi'); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'nearest' });
  }
  /* @detail @scan @keyboard — wires Detail's customer search */
  function intakeDetailPickWire() {
    var i = document.getElementById('indq'); if (!i || i.__inWired) return; i.__inWired = true;
    i.addEventListener('input', function () { inDet.q = i.value; inDet.hi = -1;   var pos = i.selectionStart; renderDetail(); var n = document.getElementById('indq'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } });
    i.addEventListener('keydown', function (ev) { if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { inDetKey(ev); return; } if (ev.key !== 'Enter') return; ev.preventDefault(); var q = String(i.value || '').trim(); if (!q) return;
      if (hbTagLike(q) && hbKit(views()).bagScan(q, 'detail')) { inDet.q = ''; inDet.hi = -1; return; }
      if (hbKit(views()).detailScan(q)) { inDet.q = ''; inDet.hi = -1; return; }
      if (keysKit().hslPick(q, function (id) { inDet.q = ''; inDet.hi = -1; intakeKit().detailChoose(id); })) return;
      var l = inDetList(q), hi = V2.keys.quickHi(inDet.hi, l.length); inDet.hi = -1;
      if (hi >= 0 && hi < l.length) { inDet.q = ''; intakeKit().detailChoose(l[hi].id); return; }
      intakeAct('in-dnew', null); });
  }
  /* @customer @intake — a customer opened at the counter */
  function intakeReadFirst(cid) { intakeKit(views()).remindThen(cid, function () { intakeKit(views()).pickupIssuePopup(cid); }); }
  /* @pickup @render — the special-notes panel for each order in the pickup sale */
  function intakePickupNotes(c, v, L) { return intakeKit(v).orderNotesFor(c.id, L.sel.map(function (o) { return o.id; })); }
  /* @quick @customer @render */
  function intakeQuickNotes(c, v) {
    var k = intakeKit(v), x = k.custById[c.id]; if (!x) return ''; var p = c.prefs || {}, note = String(x.reminder || '').trim();
    return '<div class="v1rep" style="background:#eef6ff;border:1px solid #cfe0f5;border-radius:8px;padding:10px;margin:8px 0;color:#1d2733"><div style="font-size:13px;font-weight:700;color:#1666b0;margin-bottom:4px">🧺 Confirm at drop-off</div>' +
      '<div style="font-size:15px">Starch: <b>' + esc(k.starchLabel(x)) + '</b> &nbsp;·&nbsp; Pants: <b>' + esc(p.pants || '—') + '</b> &nbsp;·&nbsp; Spotting: <b>' + esc(p.spotting || '—') + '</b></div>' +
      (note ? '<div style="margin-top:6px;background:#fff8e6;border:1px solid #f0d488;border-radius:6px;padding:8px;font-size:14px"><b>📌 Note:</b> ' + esc(note) + '</div>' : '') + k.staffNotesHtml(x) + '</div>';
  }
  /* @garment — the garment card's View photos */
  window.openPhotosForGarment = function (hsl) { intakeKit().openPhotosForGarment(hsl); };
  /* @garment @permission */
  window.flagItemClear = function (oid, i) { var t = document.createElement('button'); t.type = 'button'; t.style.display = 'none'; t.dataset.act = 'ov-flagclear'; t.dataset.id = oid; t.dataset.i = String(i); document.body.appendChild(t); t.click(); t.remove(); };
  /* @pickup @nav — after a Quick, the customer's card at the pickup, and the flagged-piece popup once */
  function intakeOpenPickup(cid) { if (op && op.tab === tab) op.tab = 'customers'; tab = 'customers'; pick.cust = cid; pick.q = ''; pick.order = null; render(); intakeKit(views()).pickupIssuePopup(cid); }
  /* @quick @nav */
  window.quickCloseNav = function () { intakeKit().quickCloseNav(); };
  /* @nav */
  (function () { var go0 = window.go; window.go = function (screen, p) {
    if (screen === 'home') { window.closeModal(); leaveTab('home'); op = null; tab = 'home'; render(); window.scrollTo(0, 0); return; }
    if (screen === 'pickup' && p && p.customerId) { window.closeModal(); intakeOpenPickup(p.customerId); setTimeout(function () { var pe = document.querySelector('.card.pk'); if (pe && pe.scrollIntoView) pe.scrollIntoView({ block: 'start' }); }, 0); return; }
    if (screen === 'detail' && p && p.orderId) { window.closeModal(); if (tab !== 'detail') leaveTab('detail');   if (p.scan) delete detRemAck[p.orderId];   var dr = window.__draftOrder; intakeDraftLeave(); if (dr && dr.id === p.orderId) intakeDetOpenDraft(dr); else detOpen(p.orderId); return; }
    return go0(screen, p); }; })();
  /* @card @customer @audit */
  var CARD_ALARMS = ['⚠ Terminal capture recovered', '⚠ CHARGE CAPTURED, FLOW BROKE', '⚠ LATE TERMINAL APPROVAL ignored', '⚠ Card charge UNCONFIRMED'];
  /* @card @audit @render — this customer's card alarms of the last 7 days on top of their card, so nobody takes a second payment before looking */
  function cardAlarmsHtml(c) { var cut = Date.now() - 7 * 86400000, ls = logFold('audit').cards.filter(function (l) { return l.custId === c.id && l.at >= cut && CARD_ALARMS.indexOf(l.type) >= 0; });
    return ls.length ? '<div class="pk-warn">' + ls.map(function (l) { return '<div><b>' + esc(l.type) + '</b> · ' + when(l.at) + '<br><span class="muted">' + esc(l.detail) + '</span></div>'; }).join('') + '</div>' : ''; }
  /* @customer @order @render — the customer card's 🕘 Order history */
  function custHistoryHtml(c, v, mine) { var k = pkKit(v), ids = {}, nums = {}; mine.forEach(function (o) { ids[o.id] = 1; nums[o.number] = 1; });
    var real = mine.filter(function (o) { return !(o.status === 'split' && ((o.childOrders || []).length || (o.splitInto || []).some(function (id) { return ids[id]; }) || (o.childNumbers || []).some(function (n) { return nums[n]; }))); });
    var hk = 'custhist:' + c.id, hOpen = !!(window.__disc && window.__disc[hk]);
    return '<details class="card v1rep cust-hist"' + (hOpen ? ' open' : '') + ' data-hk="' + esc(hk) + '" ontoggle="window.__disc=window.__disc||{};window.__disc[this.dataset.hk]=this.open"><summary><h2 style="display:inline">🕘 Order history (' + real.length + ')</h2> <span class="muted">tap to open</span></summary>' + k.custOrderHistoryHtml(c.id, real.map(function (o) { return k.orderById[o.id]; }).filter(Boolean)) + '</details>';
  }
  /* @customer @account @render */
  function custHeadHtml(c, v) { var k = pkKit(v), x = k.custById[c.id]; return x ? '<div class="v1rep" style="margin:2px 0 6px">' + k.custCardHead(x) + '</div>' : ''; }
  var custQk = { cid: null, v: null }, custPrf = {};
  var QK_FOLD_MS = 20 * 60000;
  /* @quick @customer @pickup */
  function qkFoldAfterTakeIn(cid) { if (cid) custQk = { cid: cid, v: false, auto: Date.now() }; }
  /* @customer @quick — is this customer's Quick form open */
  function custQkOpen(c, v) {
    if (typeof qsDrawing !== 'undefined' && qsDrawing) return false;
    if (qk.cid === c.id && (qk.hb || (qk.f && (qk.f.press || qk.f.hh || qk.f.wf || qk.f.comment)))) return true;
    if (custQk.cid === c.id && custQk.v != null && !(custQk.auto && Date.now() - custQk.auto > QK_FOLD_MS)) return !!custQk.v;
    var d = null; try { d = keysKit().doorOf(op); } catch (e) {}
    return d === 'quick';
  }
  /* @customer @quick @detail @render — the hub's two intake doors */
  function custDoorsHtml(c, v, open) { return '<div class="card cust-doors"><div class="row" style="gap:8px;flex-wrap:wrap"><button class="' + (open ? 'plain' : 'go') + '" data-act="cust-qk" data-id="' + esc(c.id) + '">' + (open ? '▾' : '▸') + ' 🧾 Quick drop-off</button><button class="go" data-act="in-detnow" data-id="' + esc(c.id) + '">👕 Detail</button></div>' + (open ? quickForm(c, v) : '') + '</div>'; }
  /* @customer @render — Preferences and reminders folded at the bottom */
  function prefFoldHtml(c) { return custPrf[c.id] ? prefForm(c).replace('<h2>Preferences and reminders</h2>', '<h2 style="cursor:pointer" data-act="cust-prf" data-id="' + esc(c.id) + '">▾ ⚙ Preferences and reminders</h2>') : '<div class="card"><div style="cursor:pointer;user-select:none;font-weight:700" data-act="cust-prf" data-id="' + esc(c.id) + '">▸ ⚙ Preferences and reminders <span class="muted" style="font-weight:400;font-size:12px">— tap to change (or tap their name)</span></div></div>'; }
  /* @customer @screen @render — the customer hub, top to bottom */
  function customerCard(c, v) {
    var a = v.money.customers[c.id] || { balance: 0, credit: 0 };
    var mine = v.orders.filter(function (o) { return o.custId === c.id; }).sort(function (x, y) { return (y.receivedAt || 0) - (x.receivedAt || 0); });
    var qkOpen = custQkOpen(c, v), alarms = cardAlarmsHtml(c);
    return '<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">' + custNameLink(c) + '</h2><span><button class="plain" data-act="ml-open" data-id="' + esc(c.id) + '">💬 Messages</button> <button class="plain" data-act="cf-edit" data-id="' + esc(c.id) + '">✎ Edit</button></span></div>' + custPrefsLine(c) + custHeadHtml(c, v) + '<p>' + (c.store ? '<span class="pill">🏪 ' + esc(storeName(c.store)) + ' customer</span> · ' : '<span class="pill" style="color:var(--bad)">🏪 No main store — tap their name to pick one</span> · ') + '<span class="muted">Owes</span> <b class="num">' + money(a.balance) + '</b> · <span class="muted">Store credit</span> <b class="num">' + money(a.credit || 0) + '</b></p>' + alarms +
      '</div>' + custDoorsHtml(c, v, qkOpen) + pickupPanel(c, v, qkOpen, !!alarms) + cardsPanel(c, v) +
      (pkIsOwner(v) ? '<div class="card v1rep pk-v1">' + pkKit(v).payPortalBtn(c.id) + '</div>' : '') +
      custHistoryHtml(c, v, mine) + custGarmentsHtml(c, mine, v) + prefFoldHtml(c);
  }
  var custGarm = {};
  /* @customer @garment @render — the card's folded Their garments list */
  function custGarmentsHtml(c, mine, v) {
    var gmap = {}; mine.forEach(function (o) { (o.lines || []).forEach(function (l, li) { var k = l.hsl || l.desc; if (!k || l.wfLbs != null || l.wfLoad) return;     if (!gmap[k]) gmap[k] = { hsl: l.hsl, desc: l.desc, brand: l.brand, count: 0 }; gmap[k].count++;
      if (l.hsl && !o.voided && o.status !== 'split' && (!gmap[k].o || (o.receivedAt || 0) > (gmap[k].o.receivedAt || 0))) { gmap[k].o = o; gmap[k].li = li; }     if (l.desc && !gmap[k].desc) gmap[k].desc = l.desc; if (l.brand && !gmap[k].brand) gmap[k].brand = l.brand; }); });
    var g = Object.keys(gmap).map(function (k) { return gmap[k]; }), open = !!custGarm[c.id];
    if (v && v.garments) g.forEach(function (x) { var gc = x.hsl ? V2.garments.of(v.garments, x.hsl) : null; if (!gc || (gc.custId && gc.custId !== c.id)) return; if (gc.desc) x.desc = gc.desc; if (gc.brand != null) x.brand = gc.brand; });
    var h = '<div class="card"><div style="cursor:pointer;user-select:none;font-weight:700" data-act="cust-garm" data-id="' + esc(c.id) + '">' + (open ? '▾' : '▸') + ' 👕 Their garments (' + g.length + ')' + (open ? '' : ' <span class="muted" style="font-weight:400;font-size:12px">— tap to look up a tagged piece</span>') + '</div>';
    if (open) { if (!g.length) h += '<p class="muted" style="margin:6px 0 0">No detailed garments yet.</p>';
      else { h += '<div class="list" style="max-height:30vh;overflow:auto;margin-top:6px">' + g.slice(0, 60).map(function (x) { return '<div class="item"' + (x.hsl ? ' data-act="cust-garment" data-id="' + esc(x.hsl) + '"' + (x.o ? ' data-oid="' + esc(x.o.id) + '" data-i="' + x.li + '"' : '') + ' style="cursor:pointer"' : '') + '><span>' + (x.hsl ? '<span class="chip">🏷️ ' + esc(x.hsl) + '</span> ' : '') + esc(x.desc || '(garment)') + (x.brand ? ' · <b>' + esc(x.brand) + '</b>' : '') + '</span><span class="muted">×' + x.count + '</span></div>'; }).join('') + '</div>';
        if (g.length > 60) h += '<p class="muted" style="font-size:12px;margin:4px 0 0">Showing the first 60 of ' + g.length + '.</p>'; } }
    return h + '</div>';
  }
  /* @customer @render — the Preferences and reminders form on a customer's card */
  function prefForm(c) {
    var p = c.prefs || {}, sel = function (name, opts, cur, labels) { if (cur && opts.indexOf(cur) < 0) opts = opts.concat([cur]); return '<select name="' + name + '">' + opts.map(function (x, i) { return '<option value="' + esc(x) + '"' + (x === (cur || '') ? ' selected' : '') + '>' + esc((labels && labels[i]) || x || '—') + '</option>'; }).join('') + '</select>'; };
    var splits = [''].concat(V2.prefs.STARCH_SPLITS.map(function (x) { return x.k; })), splitLab = ['one setting for all'].concat(V2.prefs.STARCH_SPLITS.map(function (x) { return x.pants + ' pants, ' + x.shirts + ' shirts'; }));
    return '<div class="card"><h2>Preferences and reminders</h2><form data-form="custprefs" data-id="' + esc(c.id) + '">' +
      '<div class="row"><label>Starch' + sel('starch', V2.prefs.STARCH, p.starch || 'None') + '</label><label>Different on shirts and pants' + sel('starchSplit', splits, p.starchSplit || '', splitLab) + '</label>' +
      '<label>Pants' + sel('pants', [''].concat(V2.prefs.PANTS), p.pants || '') + '</label><label>Spotting' + sel('spotting', [''].concat(V2.prefs.SPOTTING), p.spotting || '') + '</label><label>Shirts (wet press)' + sel('shirt', V2.prefs.SHIRT_PREFS, p.shirt || '', ['nothing special']) + '</label><label>Pants crease' + sel('jeans', V2.prefs.JEANS_PREFS, p.jeans === 'Crease' ? '' : (p.jeans || ''), ['Crease (default)', 'No crease — flat press']) + '</label></div>' +
      '<label style="margin-top:10px">Special-attention reminders — one per line; shown at Detail and every time a bag is made<textarea name="reminders" rows="3" style="font:inherit;padding:8px;border-radius:8px;border:1px solid var(--line);background:var(--ground);color:var(--ink)">' + esc((c.reminders || []).join('\n')) + '</textarea></label>' +
      '<div class="row" style="margin-top:10px"><button class="go">Save preferences</button></div></form></div>';
  }
  /* @money @render */
  function ppChipsHtml(o, v, open) { var k = pkKit(v), x = k.orderById[o.id]; return x && open > 0 ? '<span class="v1rep">' + k.prepayChips(x, open / 100) + '</span>' : ''; }
  /* @money @drawer @render */
  function ppCashHint(open) { var r = V2.money.cashTake(open); return r.roundCents ? '<span class="muted pk-round" style="font-size:13px">💵 Cash pays it all with ' + money(r.payCents) + ' (🪙 Cash rounding ' + (r.roundCents < 0 ? '−' : '+') + money(Math.abs(r.roundCents)) + ', the Common Cents Act) · a card or check is exact</span>' : ''; }
/* @order @press @split — a ticket's own page: history, family of split tickets, spot checks, ready (src/app/19-order-page.js) */
  /* @order @money @render — one order on the customer card */
  function orderBlock(o, v, inDet) {
    var st = o.voided ? 'voided' : o.status;
    var mo = V2.prepay.orderMoney(v.money, o.id), open = V2.prepay.orderOpen(o, v.money), ps = V2.prepay.payState(o, v.money);
    var h = '<div style="padding:12px 0;border-bottom:1px solid var(--line)">' + (inDet ? '' : '<div class="row" style="justify-content:space-between"><div><b class="num">' + esc(o.number) + '</b>' + (pick.order !== o.id ? ' <button class="plain" data-act="ov-open" data-id="' + esc(o.id) + '" style="padding:3px 10px">Open ▸</button>' : '') + ' <span class="pill ' + st + '">' + esc(statusWord(o)) + '</span>' + (o.bagOf ? ' <span class="muted">bag of ' + esc(o.bagOf) + '</span>' : '') + ' <span class="muted">' + (o.kind === 'washfold' ? esc(V2.pricing.wfQty(o, 'pc')) : o.pieces + ' pc') + (o.promise ? ' · promised ' + esc(V2.usdates.usDay(o.promise)) : '') + (o.where ? ' · at ' + esc(o.where) : '') + '</span></div><div class="big num" style="font-size:20px">' + (o.total ? money(o.total) : '') + '</div></div>');
    if (o.note) h += '<div style="margin-top:6px;font-size:14px"><span class="muted">Note:</span> ' + esc(o.note) + '</div>';
    if (!o.voided && st !== 'split') h += '<div class="row" style="margin-top:6px"><button class="plain" data-act="tk-print" data-id="' + esc(o.id) + '">🖨 ' + (st === 'received' && !o.total ? 'Drop-off ticket' : 'Ticket') + '</button>' + (o.alterations && Number(o.pieces) > 1 && st !== 'pickedup' ? ' <button class="plain" data-act="tk-alt-tags" data-id="' + esc(o.id) + '">🏷 Piece tags (' + Number(o.pieces) + ')</button>' : '') + (st !== 'pickedup' ? ' <button class="plain" data-act="ov-note" data-id="' + esc(o.id) + '">' + (o.note ? '✎ Note' : '📝 Add a note') + '</button>' : '') + '</div>';
    if (o.voided || st === 'pickedup' || st === 'split') { var rpD = st === 'pickedup' ? refundPay(v, o) : null; return h + refundArea(v, o, rpD) + '</div>'; }
    if (mo.paid || mo.credit || mo.forgiven) h += '<div style="margin-top:6px;font-size:14px">' + (ps === 'paid' ? '<span class="pill ready">paid</span>' : '<span class="pill detailed">deposit</span>') + ' <span class="muted">' + [mo.paid ? money(mo.paid) + ' paid' : '', mo.credit ? money(mo.credit) + ' store credit' : '', mo.forgiven ? money(mo.forgiven) + ' rounding forgiven' : ''].filter(Boolean).join(' · ') + ' · ' + (open ? money(open) + ' due at pickup' : 'nothing due at pickup') + '</span></div>';
    if (!inDet && o.lines && o.lines.length) h += '<div class="muted" style="margin-top:6px;font-size:14px">' + o.lines.map(function (l, i) { return '<span class="clickable" data-act="item-card" data-id="' + esc(o.id) + '" data-i="' + i + '" title="Tap for this garment’s card">' + esc(l.desc) + (l.hsl ? ' <span class="num">#' + esc(l.hsl) + '</span>' : '') + ' ' + money(l.cents) + '</span>'; }).join(' · ') + '</div>';
    if (!inDet && (st === 'received' || st === 'detailed')) h += '<div class="row" style="margin-top:8px"><button class="plain" data-act="det-open" data-id="' + esc(o.id) + '">' + (st === 'detailed' ? (o.kind === 'washfold' ? '🧺 Change the weight' : 'Change the detail') : (o.kind === 'washfold' ? '🧺 Weigh it' : 'Detail it from the price book')) + '</button></div>';
    if (!inDet && st !== 'received' && st !== 'detailed' && V2.detailedit.canEdit(o)) h += '<div class="row" style="margin-top:8px"><button class="plain" data-act="det-open" data-id="' + esc(o.id) + '">👕 Detail / edit</button></div>';
    if (st === 'inprocess') h += '<div class="row" style="margin-top:8px"><span class="muted">On bay ' + (o.bay || '—') + ' · ' + o.scanned.length + ' in the bay</span><button class="plain" data-tab="assemble">Open Assemble</button></div>';
    if (st === 'detailed' || st === 'assembled' || (ovWhere === o.id && !o.voided && (st === 'received' || st === 'inprocess'))) h += '<form data-form="ready" data-id="' + esc(o.id) + '" class="row" style="margin-top:8px"><label>Where are the clothes?<input name="where" required placeholder="rack spot, or counter"></label><button class="plain">Mark ready</button></form>';
    if (st === 'ready') h += inDet ? '<div class="row" style="margin-top:8px"><button class="go" data-act="det-pickup" data-id="' + esc(o.id) + '">💵 Pickup / Pay</button></div>' : pick.order === o.id ? '<div class="row" style="margin-top:8px"><button class="go" data-act="ov-back">💵 Pickup / Pay</button></div>' : '<div class="muted" style="margin-top:8px;font-size:14px">Hand it over in <b>💵 Pickup</b> above — with anything else of theirs that is ready, in one payment.</div>';
    if (open > 0 && st !== 'pickedup') h += '<form data-form="prepay" data-id="' + esc(o.id) + '" class="row" style="margin-top:8px"><label>Prepay / deposit $<input name="amt" inputmode="decimal" autocomplete="off" value="' + (open / 100).toFixed(2) + '" style="width:110px"></label>' + ppChipsHtml(o, v, open) +
      '<label>How<select name="how"><option value="cash">Cash</option><option value="check">Check</option><option value="card">Card</option></select></label><button class="plain">Take it now</button>' + ppCashHint(open) + '</form>';
    h += '<form data-form="void" data-id="' + esc(o.id) + '" class="row" style="margin-top:8px"><label>Void — why?<input name="reason" required placeholder="reason"></label><button class="danger">Void order</button></form>';
    if (o.refundReq && o.refundReq.status === 'completed') h += refundArea(v, o, null);
    var rp = refundPay(v, o); if (rp && !V2.refund.inProgress(o)) h += refundForm(o, rp, v);
    return h + '</div>';
  }
  var OUT_TO_ALTER = '🧵 Out to Alterations';
  var OV_STAGES = [['received', 'Received'], ['detailed', 'Detailed'], ['inprocess', 'In process'], ['assembled', 'Assembled'], ['ready', 'Ready'], ['pickedup', 'Picked up']];
  var OV_WHAT = { 'order.received': 'Taken in', 'order.detailed': 'Detailed', 'order.scanned': 'Scanned onto a bay', 'order.unscanned': 'Taken off the bay', 'order.started': 'Assembly started', 'order.assembled': 'Assembled', 'order.bay': 'Bay', 'order.reminder': 'Reminder for the assembler', 'order.reminderDone': 'Reminder done', 'order.bagged': 'Bag made', 'order.set': 'Changed', 'order.noted': 'Note', 'order.promised': 'Promise date', 'order.ready': 'Ready', 'order.moved': 'Moved on the rack', 'order.unracked': 'Un-racked', 'order.unassembled': 'Un-assembled', 'order.pieceFlagged': '⚠️ Piece flagged', 'order.refundRequested': '↩ Refund asked for', 'order.refundDecided': 'Refund decided', 'order.refundPaid': '↩ Refund paid back', 'order.refundDone': 'Refund finished', 'order.pieceCleared': 'Piece issue cleared', 'order.spotting': '🧴 Spotting', 'order.backToProcess': 'Back into process', 'order.pickedup': 'Picked up', 'order.split': 'Split into bags', 'order.voided': 'Voided', 'order.voidNoted': 'Void', 'order.timesNoted': 'Times', 'order.discountRequested': 'Discount asked for', 'order.voidRequested': 'Void asked for', 'charge.posted': 'Charged', 'charge.voided': 'Charge voided', 'charge.adjusted': 'Charge corrected', 'payment.taken': 'Payment', 'payment.voided': 'Payment voided', 'payment.refunded': 'Refund', 'deposit.moved': 'Prepay moved', 'rounding.moved': '🪙 Cash rounding moved with the clothes', 'deposit.forgiven': 'Pennies forgiven', 'credit.earmarked': 'Store credit held for it', 'credit.earmarkMoved': 'Store credit moved', 'credit.earmarkReleased': 'Store credit released', 'credit.used': 'Store credit used' };
  /* @order @log — every fact about an order's whole family */
  function ovFacts(o) {
    var ids = Object.create(null); ids[o.id] = true; (o.childOrders || []).forEach(function (x) { ids[x] = true; }); ovFamily(o).forEach(function (x) { ids[x] = true; });
    return S.log.all().filter(function (e) { var p = e.payload || {}; return (e.aggregate === 'orders' && ids[e.key]) || ids[p.orderId] || ids[p.from] || ids[p.to] || (p.bag && ids[p.bag.orderId]); })
      .sort(function (a, b) { return ovAt(a) - ovAt(b); });
  }
  /* @order — an order's family */
  function ovFamily(o) {
    var os = views().orders, byId = {}, byNum = {}; os.forEach(function (x) { byId[x.id] = x; byNum[x.number] = x; });
    var up = function (x) { return (x.parentId && byId[x.parentId]) || (x.bagOf && byNum[x.bagOf]) || (x.splitFrom && byNum[x.splitFrom]) || null; };
    var rootOf = function (x) { var seen = {}; while (x && !seen[x.id]) { seen[x.id] = 1; var u = up(x); if (!u) return x; x = u; } return x; };
    var r = rootOf(o); return os.filter(function (x) { return rootOf(x) === r; }).map(function (x) { return x.id; });
  }
  /* @order @render — a bag names the drop-off it came off, with a door to it */
  function ovParentHtml(o, v) {
    if (!o.bagOf) return '';
    var p = (o.parentId && v.orders.filter(function (x) { return x.id === o.parentId; })[0]) || v.orders.filter(function (x) { return x.number === o.bagOf; })[0];
    return '<p class="muted" style="margin-top:6px">🛍 Bag of #' + esc(o.bagOf) + (p && p.id !== o.id ? ' <button class="plain" data-act="ov-open" data-id="' + esc(p.id) + '" style="padding:3px 10px">Open ▸</button>' : '') + '</p>';
  }
  /* @order — the order a fact is about */
  function ovOrderOf(e) { var p = e.payload || {}; return (e.aggregate === 'orders' ? e.key : '') || p.orderId || (p.bag && p.bag.orderId) || p.from || ''; }
  /* @order @detail — who detailed each piece */
  function ovDetailers(o, fx, v) {
    var byId = {}, first = {}; v.orders.forEach(function (x) { byId[x.id] = x; });
    fx.forEach(function (e) { if (e.type !== 'order.detailed') return; ((e.payload || {}).lines || []).forEach(function (l) { if (l.lineId && !first[l.lineId]) first[l.lineId] = e; }); });
    return (o.lines || []).map(function (l) { if (l.detailByName) return { name: l.detailByName, at: l.detailAt || 0, store: o.detailStore != null ? o.detailStore : undefined };
      var e = l.lineId ? first[l.lineId] : null; if (!e) return null; var who = e.actor ? V2.employees.emp(v.staff, e.actor) : null, d = byId[e.key];
      return { name: who ? who.name : '', at: ovAt(e), store: d && d.detailStore != null ? d.detailStore : undefined }; });
  }
  /* @order @log @render — the order screen's 📜 History */
  function ovHistoryHtml(o, v) {
    var fx = ovFacts(o), byId = {}, late = V2.activity.lateOf(foldOnce('orders').notes); v.orders.forEach(function (x) { byId[x.id] = x; });
    var rows = fx.map(function (e) { var who = e.actor ? V2.employees.emp(v.staff, e.actor) : null, own = byId[ovOrderOf(e)] || o, d = ovDetail(e) + V2.activity.tooLateWords(late[e.id]);
      return { ts: ovAt(e), type: OV_WHAT[e.type] || e.type, emp: who ? who.name : '', ws: e.station === 'v1-import' || /^v1/.test(e.station || '') ? 'v1' : (e.station || ''), detail: own.number + (d ? ' · ' + d : '') }; });
    return '<div class="v1rep">' + ovKit(v).orderHistoryOf(o.id, rows, ovDetailers(o, fx, v)) + '</div>';
  }
  /* @order — one pickup kit per drawing of the order screen */
  var ovK = { v: null, k: null };
  /* @order — one pickup kit per drawing of the order screen, shared by its store line, Move store and History */
  function ovKit(v) { if (ovK.v !== v) { ovK.v = v; ovK.k = pkKit(v); } return ovK.k; }
  /* @order @store @render — the order screen's store line and its 🏪 Move store button */
  function ovStoreHtml(o, v, btn) {
    var k = ovKit(v), x = k.orderById[o.id];
    if (!x) return btn ? '<button class="plain">Move store</button>' : '<div class="muted">🏪 ' + esc(storeName(o.store)) + ' order</div>';
    return btn ? '<span class="v1rep">' + k.orderMoveStoreBtn(x, true) + '</span>' : '<div class="v1rep">' + k.orderStorePill(x) + '</div>';
  }
  /* @order @log — when a fact happened */
  function ovAt(e) { var p = e.payload || {}; return p.happenedAt || e.at || 0; }
  /* @order @log — one history row's details */
  function ovDetail(e) {
    var p = e.payload || {}, bits = [];
    if (p.bay) bits.push('bay ' + p.bay);
    if (p.cents != null) bits.push(money(p.cents)); if (p.method) bits.push(p.method + (p.cp && p.cp.last4 ? ' ····' + p.cp.last4 : '') + (p.checkNo ? ' #' + p.checkNo : ''));
    if (p.prepay) bits.push('prepay'); if (p.where) bits.push('at ' + p.where); if (p.promise) bits.push(V2.usdates.usDay(p.promise)); if (p.reason) bits.push('“' + p.reason + '”'); if (p.note) bits.push('“' + p.note + '”');
    if (p.lines) bits.push(p.lines.length + ' piece' + (p.lines.length !== 1 ? 's' : '')); if (p.pieces != null && e.type === 'order.received') bits.push(p.kind === 'washfold' ? '🧺 Wash & Fold' : p.pieces + ' pc');
    if (p.set) bits.push(V2.activity.ticketWords(p) || Object.keys(p.set).join(', '));   if (p.src) bits.push('copied from v1');
    return bits.join(' · ');
  }
  var ovFlag = null;
  /* @press @order — the pieces of an order at spotting, in ticket order, each with its place on the ticket */
  function spotPieces(o) { var a = (o && o.atSpot) || {}; return ((o && o.lines) || []).map(function (l, i) { return l.lineId && a[l.lineId] ? { l: l, i: i, at: a[l.lineId] } : null; }).filter(Boolean); }
  /* @press @detail — the pieces a detail's spotting timer sends to spotting as it is saved */
  function spotFromTimer(lines, o) { return (lines || []).filter(function (l) { return l.toSpot && l.lineId && !(o && o.atSpot && o.atSpot[l.lineId]) && !(o && V2.split.lineDone(o, l)); }).map(function (l) { return l.lineId; }); }
  /* @press @render — a piece's 🧴 At spotting chip */
  function spotChip(o, l) { return l && l.lineId && o && o.atSpot && o.atSpot[l.lineId] ? ' <span class="pill inprocess">🧴 At spotting</span>' : ''; }
  /* @press @rack — an order with a piece still at spotting is not ready */
  function spotHoldWhy(o) { var sp = spotPieces(o); return sp.length ? '🧴 ' + o.number + ' has ' + sp.length + ' piece' + (sp.length === 1 ? '' : 's') + ' at spotting (' + sp.map(function (x) { return 'Piece ' + (x.i + 1); }).join(', ') + ') — ' + ((o.bagOf || o.status === 'assembled' || o.status === 'ready') ? 'tap ✓ Done spotting when ' + (sp.length === 1 ? 'it is' : 'they are') + ' back, first' : 'scan ' + (sp.length === 1 ? 'it' : 'them') + ' onto a bay at Assembly, or tap ✓ Done spotting, first') : ''; }
  /* @press @order @render — a piece's spotting door on the order screen */
  function spotBtn(o, l, i) { if (!l || !l.lineId || o.voided || o.status === 'pickedup' || o.status === 'split') return '';
    if (o.atSpot && o.atSpot[l.lineId]) return ' <button class="plain" data-act="ov-spot" data-on="0" data-id="' + esc(o.id) + '" data-l="' + esc(l.lineId) + '" data-i="' + i + '">✓ Done spotting</button>';
    return (o.status === 'received' || o.status === 'detailed' || o.status === 'inprocess') && !V2.split.lineDone(o, l) ? ' <button class="plain" data-act="ov-spot" data-on="1" data-id="' + esc(o.id) + '" data-l="' + esc(l.lineId) + '" data-i="' + i + '">🧴 To spotting</button>' : ''; }
  /* @order @rack @pickup */
  var ovWhere = null;
  /* @order @rack @pickup — the pickup kit set for the order screen's ready doors */
  function ovReadyKit(v) { return pkKit(v, { state: { params: {}, screen: 'order', employeeId: op ? op.empId : null }, readyTextSend: function (o) { readyTextNow(o.id); },
    rackManual: function (oid) { ovWhere = oid; render(); }, logEvent: function (type, detail) { if (type !== 'Rack/Ready') rec('audit.noted', 'noted', { type: String(type || '').slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }, op ? op.empId : null); } }); }
  /* @order @rack @render — the order screen's ready doors */
  function ovReadyBtnHtml(o, st) { if (o.voided) return ''; if (st === 'received' || st === 'inprocess') return ovWhere === o.id ? '' : '<div class="row" style="margin-top:8px"><button class="plain" data-act="ov-markready" data-id="' + esc(o.id) + '">✅ Mark ready</button></div>';
    return st === 'detailed' || st === 'assembled' ? '<div class="row" style="margin-top:6px"><button class="plain" data-act="ov-inhands" data-id="' + esc(o.id) + '">🧍 In my hands — selling it now ▶</button></div>' : ''; }
  /* @order @pickup */
  window.orderReadyAtCounter = function (oid) { if (spotGate(oid)) return; ovReadyKit(views()).orderReadyAtCounter(oid); };
  /* @press @rack */
  function spotGate(oid) { var o = orderById(views(), oid), why = o ? spotHoldWhy(o) : ''; if (why) toast(why, true); return !!why; }
  /* @press @assemble */
  function spotNames(o, ids) { return (o.lines || []).map(function (l, i) { return ids.indexOf(l.lineId) >= 0 ? 'Piece ' + (i + 1) + ' (' + (l.hsl ? '🏷 ' + l.hsl + ' ' : '') + (l.desc || 'not detailed') + ')' : ''; }).filter(Boolean).join(', '); }
  /* @press @detail */
  function spotDoneWhy(o, ids) { var one = ids.length === 1; return spotNames(o, ids) + (one ? ' is' : ' are') + ' already ' + (o.status === 'assembled' ? 'assembled on ' + o.number + ' — un-assemble the ticket first (↩📦 Un-assemble on the order)' : 'in bay ' + (o.bay || '?') + ' — take ' + (one ? 'it' : 'them') + ' off the bay first (↩ out beside ' + (one ? 'it' : 'each') + ' at Assemble)'); }
  /* @order @rack */
  window.rackManual = function (oid) { ovWhere = oid; render(); };
  /* @split @order — can pieces be split off this ticket to a new one */
  function canSplitOff(o) { var st = o && o.status; return !!(o && !o.voided && st !== 'pickedup' && st !== 'split' && (o.lines || []).length >= 2); }
  /* @split @order @render */
  function splitOffForm(v, o, pre) {
    var st = o.status, anyDone = (o.lines || []).some(function (l) { return V2.split.lineDone(o, l); }), dflt = splitDefaultPromise(v, o);
    return '<form data-form="splitoff" data-id="' + esc(o.id) + '" style="margin-top:6px"><p class="muted" style="margin:0 0 6px">The <b>checked</b> pieces move to their own new ticket with a new promised date (e.g. one piece still needs spotting). The rest stay on <b>' + esc(o.number) + '</b>.</p>' +
      (o.lines || []).map(function (l, i) { var done = V2.split.lineDone(o, l); return '<label class="check" style="display:flex;gap:8px;align-items:center;padding:6px 0"><input type="checkbox" name="sp" value="' + i + '"' + (i === pre ? ' checked' : '') + '><span><b>Piece ' + (i + 1) + '</b> · ' + esc(l.desc || '—') + (l.hsl ? ' <span class="muted">' + esc(l.hsl) + '</span>' : '') + ' <span class="muted">' + money(l.cents || 0) + '</span>' + (st === 'inprocess' && !done ? ' <span class="warn">not assembled</span>' : '') + '</span></label>'; }).join('') +
      '<div class="row"><label class="check" style="display:flex;gap:8px;align-items:center;padding:6px 0"><input type="checkbox" name="tospot" checked> 🧴 They go to spotting <span class="muted">(back when each is scanned onto a bay at Assembly)</span></label></div>' +
      '<div class="row"><label>Why are they held?<input name="why" value="At spotting"></label><label>New promised date for the held pieces<input name="promise" type="date" value="' + esc(dflt) + '"></label></div>' +
      (anyDone ? '<div class="row" style="margin-top:6px"><label class="check"><input type="radio" name="mode" value="finished"> ✅ They are finished — keep them ready on their own ticket</label><label class="check"><input type="radio" name="mode" value="production"> 🔁 Back into production — redo these pieces</label></div>' : '') +
      '<div class="row" style="margin-top:8px"><button class="go">✂️ Split &amp; re-promise</button></div></form>';
  }
  /* @split @assemble */
  function asmCanSplit(o) { return canSplitOff(o) && (o.lines || []).filter(function (l) { return !l.happyBag; }).length >= 2; }
  /* @split @assemble */
  function asmLastGarment(o) { var pre = -1, open = -1; (o.lines || []).forEach(function (l, i) { if (l.happyBag) return; pre = i; if (!V2.split.lineDone(o, l)) open = i; }); return open >= 0 ? open : pre; }
  /* @split @assemble */
  function asmSplitTarget(v, o) { if (!o) return null; if (asmCanSplit(o)) return o;
    var kids = (o.childOrders || []).map(function (id) { return orderById(v, id); }).filter(asmCanSplit);
    return kids.length ? kids[kids.length - 1] : null; }
  /* @split @assemble @print — after a split is recorded */
  function splitAfter(before, kidId) {
    var fin = !!(tab === 'assemble' && before && before.bay && V2.rack.reassembling(before) && V2.rack.reassembled(orderById(views(), before.id))) && asmReassembled(before.id) === true;
    var vsp = views(); [kidId].concat(fin ? [] : [before.id]).forEach(function (pid) { var po2 = orderById(vsp, pid); if (po2) printTicket(po2, vsp, false, false); });
    return fin;
  }
  /* @split @order — a split-off order's default promise */
  function splitDefaultPromise(v, o) { var d = new Date(); d.setDate(d.getDate() + 1); var iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); try { return V2.quick.kitFor(v.pricebook, v.customers, { store: Number(o.store) || 1 }).promiseOpenISO(iso, Number(o.store) || 1); } catch (e) { return iso; } }
/* @order @detail @fact — a ticket's page: promise dates, payment line, fixing a finished ticket (src/app/20-order-changes.js) */
  /* @order — the promise-date kit */
  function promKit(v) { return V2.promisedate.kitFor(v || views(), { toast: function (m) { toast(m); }, closeModal: function () { window.closeModal(); }, go: function () { render(); },
    record: function (oid, promise, was) { var p = { orderId: oid, promise: promise }; if (was) p.was = was; var ok = rec('order.promised', oid, Object.assign(p, (arguments[3] || {}).set), (arguments[3] || {}).by); if (ok) syncNow(); return ok; },
    moved: function (oid, typed, to, why) { tfix.keep = typed === to ? null : { id: oid, typed: typed, to: to, why: why, van: promKit().isRoute(oid) }; } }); }
  /* @order @detail */
  window.setDetailPromise = function (oid, d, stay) { if (det && det.fresh && det.fresh.id === oid) { draftPromKit(det.fresh).setPromise(oid, d, stay); return; } promKit().setPromise(oid, d, stay); };
  /* @order @route @render — the promise box's words and a route order's four Wednesday chips */
  function promChips(v, o) { return '<div class="v1rep">' + promKit(v).askHelp(o.id) + '</div>'; }
  /* @order @money — the order's money in a word or two, as the order screen says it */
  function ovPayTxt(o, v) { var st = o.voided ? 'voided' : o.status, mo = V2.prepay.orderMoney(v.money, o.id), open = V2.prepay.orderOpen(o, v.money);
    return st === 'pickedup' ? 'Paid' : (mo.paid > 0 && open <= 0) ? '✓ Prepaid' : mo.paid > 0 ? 'Deposit ' + money(mo.paid) + ' · bal ' + money(open) : (o.total ? 'Not paid' : ''); }
  /* @order @detail @nav */
  function ovGo(id) { var o = orderById(views(), id); if (!o) return;
    if (o.voided || o.status === 'split' || resvHeldBy()) { if (tab === 'detail' && !detLeaveTo('customers')) return; pick.cust = o.custId; pick.order = id; pick.card = null; render(); window.scrollTo(0, 0); return; }
    if (det && det.orderId !== id && !detSaveOnLeave()) return;
    detOpen(id, { look: true }); }
  /* @order @render — the order's stage bar */
  function ovStagesHtml(o) { var st = o.voided ? 'voided' : o.status, rank = OV_STAGES.map(function (x) { return x[0]; }).indexOf(st); var h = '';
    if (!o.voided && st !== 'split') h += '<div class="ov-stages">' + OV_STAGES.map(function (x, i) { return '<span class="' + (i < rank ? 'done' : i === rank ? 'now' : '') + '">' + x[1] + '</span>'; }).join('') + '</div>';
    return h; }
  var ovCust = { id: '', q: '' };
  /* @order @customer @render — the 👤 Change customer door */
  function ovCustHtml(o, v) {
    if (ovCust.id !== o.id) return '<div class="row" style="margin-top:8px"><button type="button" class="plain" data-act="ov-cust" data-id="' + esc(o.id) + '">👤 Change customer</button><span class="muted">this ticket is on the wrong person</span></div>';
    var cF = admCustFinder(), q = String(ovCust.q || '').toLowerCase().trim(), list = q.length < 2 ? [] : v.customers.filter(function (c) { return c.id !== o.custId && !c.retired && !c.mergedInto && cF.find(c, q); }).slice(0, 12);
    return '<div class="card" style="margin-top:8px;border:2px solid var(--line)"><div class="row between"><b>👤 Who does ' + esc(o.number) + ' belong to?</b><button type="button" class="plain" data-act="ov-cust-x">Cancel</button></div>' +
      '<input id="ovcq" value="' + esc(ovCust.q || '') + '" placeholder="🔎 name or phone…" autocomplete="off" style="width:100%;margin-top:6px">' +
      '<div class="list" style="margin-top:6px">' + (q.length < 2 ? '<p class="muted">Type 2 or more letters of their name, or their phone.</p>' : list.length ? list.map(function (c) { return '<div class="item"><span><b>' + esc(admCustName(c)) + '</b> <span class="muted">' + esc(fmtPh(((c.phones || [])[0] || {}).number || '')) + '</span></span><button type="button" class="plain" data-act="ov-cust-to" data-id="' + esc(o.id) + '" data-cid="' + esc(c.id) + '">move here ▸</button></div>'; }).join('') : '<p class="muted">No match.</p>') + '</div></div>';
  }
  var tfix = { id: '', f: {}, offer: null };
  /* @order @render */
  function tfixHtml(o, v) { return V2.ticketfix.keepHtml(o, tfix.keep) + V2.ticketfix.offerHtml(o, tfix, v.pricebook, v.customers) + V2.ticketfix.formHtml(o, v.customers.filter(function (c) { return c.id === o.custId; })[0], { open: tfix.id === o.id, f: tfix.f }); }
  /* @order @input */
  function tfixTyped(ev) { if (tfix.rem && ev && ev.target && ev.target.closest && ev.target.closest('form[data-form="tfixrem"]')) { tfix.rem.t = ev.target.value; return; } var t = ev && ev.target, f = t && t.closest ? t.closest('form[data-form="ticketfix"]') : null, n = f ? V2.boxes.nameOf(t) : '';   if (!n || f.dataset.id !== tfix.id) return; tfix.f[n] = t.type === 'checkbox' ? !!t.checked : t.value; }
  document.addEventListener('input', tfixTyped, true); document.addEventListener('change', tfixTyped, true);
  /* @order @permission @fact */
  function tfixSave(id) {
    var want = Object.assign({}, tfix.f), p0 = V2.ticketfix.plan(views(), id, want);
    if (p0.refused) { toast(p0.refused, true); return; } if (!p0.facts.length) { toast('Nothing was changed on ' + p0.number); return; }
    pinAsk({ title: '✏️ Change ' + p0.number + '?', sub: p0.said + '. No price changes.', ok: 'Save it', gate: 'fix ticket ' + p0.number, go: function (emp, v2) {
      var p = V2.ticketfix.plan(v2 || views(), id, want); if (p.refused) { toast(p.refused, true); return; }
      if (!p.facts.every(function (f) { return rec(f.type, f.key, f.payload, emp.id); })) { render(); return; }
      tfix = { id: '', f: {}, offer: p.offer ? Object.assign({ id: id, by: emp.id }, p.offer) : null };
      if (det && det.orderId === id) { var od = orderById(views(), id), bw = det.base; det.base = ''; if (od) detFollow(views(), od); if (det.base === '') det.base = bw; }
      toast('✏️ ' + p.number + ' · ' + p.said + (p.hints.length ? ' — ' + p.hints.join('. ') : '')); render(); syncNow(); } });
  }
  /* @order @assemble @detail @render */
  function tfixRem(o, r, css) {
    var ed = tfix.rem, ids = ' data-id="' + esc(o.id) + '" data-rem="' + esc(r.id) + '"';
    if (ed && ed.id === r.id && ed.o === o.id) return '<form data-form="tfixrem"' + ids + ' class="item" style="gap:8px;flex-wrap:wrap' + css + '"><label style="flex:1;min-width:200px">The reminder’s words<input name="text" maxlength="500" autocomplete="off" value="' + esc(ed.t) + '"></label><button class="go">Save the words</button><button type="button" class="plain" data-act="tf-rem-x">Cancel</button></form>';
    return '<div class="item" style="justify-content:flex-start;gap:10px' + css + '"><label style="display:flex;gap:10px;flex:1;align-items:center"><input type="checkbox" data-remdone="' + esc(r.id) + '" data-order="' + esc(o.id) + '"' + (r.done ? ' checked' : '') + '> <span' + (r.done ? ' class="muted" style="text-decoration:line-through"' : '') + '>' + esc(r.text) + '</span></label>' +
      '<button type="button" class="plain" data-act="tf-rem"' + ids + ' title="Change this reminder’s words">✎</button><button type="button" class="plain" data-act="tf-rem-del"' + ids + ' title="Take this reminder off the ticket">' + (tfix.armRem === o.id + '|' + r.id ? 'Tap again to take it off' : '✕') + '</button></div>';
  }
  /* @order @assemble @fact */
  function tfixRemSave(id, rid, text) {
    var v = views(), o = orderById(v, id), r = o ? (o.reminders || []).filter(function (x) { return x.id === rid; })[0] : null, t = text == null ? null : String(text).trim(); tfix.rem = null; if (!r) { toast('That reminder is no longer on the ticket', true); render(); return; }
    if (t === '') { toast('Type the words, or tap ✕ to take the reminder off', true); tfix.rem = { id: rid, o: id, t: '' }; render(); return; } if (t === r.text) { render(); return; }
    var on = v.orders.filter(function (x) { return x.id === id || (!x.voided && x.status !== 'pickedup' && (x.reminders || []).some(function (y) { return y.id === rid; })); }), ok = on.every(function (x) { var y = x.reminders.filter(function (z) { return z.id === rid; })[0], p = { orderId: x.id, reminderId: rid, done: t == null ? true : !!y.done, was: y.text }; if (t == null) p.removed = true; else p.text = t; return rec('order.reminderDone', x.id, p); });
    if (ok) { toast((t == null ? '🔔 Reminder taken off ' : '🔔 Reminder changed on ') + o.number + (on.length > 1 ? ' and ' + (on.length - 1) + ' more that carr' + (on.length > 2 ? 'y' : 'ies') + ' it' : '')); syncNow(); } render();
  }
  /* @order @nav */
  function tfixAct(act, b) {
    if (act === 'tf-rem-new') { if (det && det.newRem) { det.newRem.splice(Number(b.dataset.i), 1); detKeep(); } render(); return; }
    if (act === 'tf-rem' || act === 'tf-rem-x') { var ro = act === 'tf-rem' ? orderById(views(), b.dataset.id) : null, rr = ro ? (ro.reminders || []).filter(function (x) { return x.id === b.dataset.rem; })[0] : null; tfix.rem = rr ? { id: rr.id, o: ro.id, t: rr.text } : null; tfix.armRem = null; render(); return; }
    if (act === 'tf-rem-del') { var rk = b.dataset.id + '|' + b.dataset.rem; if (tfix.armRem !== rk) { tfix.armRem = rk; render(); return; } tfix.armRem = null; tfixRemSave(b.dataset.id, b.dataset.rem, null); return; }
    if (act === 'tf-keep' || act === 'tf-keep-x') { tfixKeep(act === 'tf-keep' ? b.dataset.id : ''); return; }
    if (act === 'tf-open') tfix = { id: b.dataset.id, f: {}, offer: null }; else if (act === 'tf-x') tfix = { id: '', f: {}, offer: null }; else if (act === 'tf-date-x') tfix.offer = null;
    else if (act === 'tf-date' && tfix.offer && tfix.offer.id === b.dataset.id) { var f = tfix.offer, n = 0; tfix.offer = null;
      f.ids.forEach(function (id) { var o = orderById(views(), id); if (!o || o.voided || o.status === 'pickedup' || (o.promise || '') !== f.was) return; if (promKit().put(id, f.date, f.was, { by: f.by })) n++; });
      if (n) toast('📅 Promised ' + promDay(f.date)); }
    render();
  }
  /* @order @permission @fact */
  function tfixKeep(id) {
    var k = tfix.keep, o = k && id ? orderById(views(), id) : null; if (!k || !id || !o) { tfix.keep = null; render(); return; }
    pinAsk({ title: '📅 Promise ' + o.number + ' for ' + promDay(k.typed) + '?', sub: (k.van ? 'The van goes out on Wednesdays, so tell the driver or the customer how it gets home.' : 'The shop’s calendar moves this date' + (k.why ? ': ' + k.why : '') + '.') + ' It is kept exactly as you typed it.', ok: '📅 Keep this date', need: V2.detailedit.KEEP_DATE_NEEDS, gate: 'keep date ' + o.number, go: function (emp, v2) {
      var o2 = orderById(v2 || views(), id); if (!o2 || o2.voided || o2.status === 'pickedup' || (o2.promise || '') !== k.to) { toast('⚠ ' + o.number + ' changed since. Look at its date again.', true); tfix.keep = null; render(); return; }
      if (promKit().put(id, k.typed, k.to, { set: { kept: true }, by: emp.id })) { toast('📅 ' + o.number + ' is promised ' + promDay(k.typed)); tfix.keep = null; } render(); } });
  }
  /* @order @render */
  function promDay(iso) { return V2.promisedate.kit({ S: function () { return { stores: [] }; } }).fmtDayDate(iso); }
  /* @order @screen @render — the order's doors */
  function ovDoorsHtml(o, v) {
    var st = o.voided ? 'voided' : o.status, h = '';
    if (!o.voided && st !== 'pickedup' && st !== 'split') {
      var sts = Object.keys(v.pricebook.stores || {}).map(function (k) { return v.pricebook.stores[k]; }).filter(function (x) { return !x.retired; });
      h += '<form data-form="movestore" data-id="' + esc(o.id) + '" class="row" style="margin-top:8px"><label>🏪 Store<select name="store">' + sts.map(function (x) { return '<option value="' + esc(x.storeId) + '"' + (String(x.storeId) === String(o.store) ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>' + ovStoreHtml(o, v, true) +
        (o.where !== OUT_TO_ALTER ? '<button type="button" class="plain" data-act="ov-alter" data-id="' + esc(o.id) + '">🧵 Out to alterations</button>' : '<span class="pill">🧵 out to alterations</span> <button type="button" class="plain" data-act="ov-altback" data-id="' + esc(o.id) + '">🏠 Back from alterations</button>') + '</form>';
    }
    h += tfixHtml(o, v);
    if (!o.voided) h += ovCustHtml(o, v);
    h += ovReadyBtnHtml(o, st);
    if (!o.voided && (st === 'assembled' || st === 'ready')) h += '<form data-form="unasm" data-id="' + esc(o.id) + '" class="row" style="margin-top:8px"><label>Why? <span class="muted">(on the history)</span><input name="why" placeholder="e.g. wet-press shirts need re-pressing"></label><button class="plain" style="color:var(--warn)">↩📦 Un-assemble — send back to production</button></form>';
    if (!o.voided && st === 'ready') h += '<div class="row" style="margin-top:8px"><button class="plain" style="color:var(--warn)" data-act="ov-unrack" data-id="' + esc(o.id) + '">↩️ Un-rack</button></div>';
    if (!o.voided && st === 'pickedup') h += '<form data-form="btp" data-id="' + esc(o.id) + '" class="row" style="margin-top:8px"><label>Reason<input name="why" placeholder="e.g. needs a re-clean"></label><button class="plain" style="color:var(--warn)">↩ Back into process</button></form>';
    if (o.backToProcess && st !== 'pickedup') h += '<p class="muted" style="margin-top:6px">↩ ' + (o.backToProcess.unassembled ? 'Un-assembled' : 'Back into process') + ' ' + esc(new Date(o.backToProcess.at).toLocaleString([], { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + (o.backToProcess.by ? ' by ' + esc(o.backToProcess.by) : '') + (o.backToProcess.reason ? ' — “' + esc(o.backToProcess.reason) + '”' : '') + (o.backToProcess.arCleared ? ' · ' + money(o.backToProcess.arCleared) + ' off A/R' : '') + '</p>';
    if (!o.voided && st !== 'pickedup' && st !== 'split') { var rkx = routeKit(v), ox = rkx.orderById[o.id]; if (ox && rkx.orderIsRoute(ox)) h += '<div class="row" style="margin-top:8px"><button type="button" class="plain" onclick="stopNoteAsk(' + jsArg(o.id) + ')">📝 Stop note</button>' + (o.stopNote ? '<span class="muted">📝 ' + esc(o.stopNote) + '</span>' : '<span class="muted">for the driver at the door — it prints on the manifest</span>') + '</div>'; }
    if (o.splitFrom || (o.splitTo && o.splitTo.length)) h += '<p class="muted" style="margin-top:6px">✂️ ' + (o.splitFrom ? 'Split from #' + esc(o.splitFrom) : '') + (o.splitFrom && o.splitTo && o.splitTo.length ? ' · ' : '') + (o.splitTo && o.splitTo.length ? 'pieces split off to ' + o.splitTo.map(function (n) { return '#' + esc(n); }).join(', ') : '') + '</p>';
    h += ovParentHtml(o, v);
    if (canSplitOff(o)) h += '<details class="ov-split" style="margin-top:8px"><summary class="plain">✂️ Split off piece(s) to a new ticket</summary>' + splitOffForm(v, o, -1) + '</details>';
    if (!o.voided && st === 'ready') { var pkO = pkKit(v), pkB = pkO.orderById[o.id] ? pkO.pickupSplitBtn(pkO.orderById[o.id], o.id) : ''; if (pkB) h += '<div class="v1rep pk-v1" style="margin-top:8px">' + pkB + '</div>'; }
    return h;
  }
/* @money @refund @screen — one garment's page, the ticket view, and refunds (src/app/21-garment-and-refund.js) */
  /* @garment @customer @screen */
  function garmentLook(o, v) {
    var g = pick.card, gl = V2.detailedit.garmentDraft(draftFromOrder(o), o, v.garments).lines, at = -1;
    if (g.line) gl.forEach(function (x, k) { if (at < 0 && x && x.lineId === g.line) at = k; }); else { at = Number(g.i); if (gl[at] && String(gl[at].hsl || '') !== String(g.hsl || '')) at = -1; }
    var l = gl[at], ol = (o.lines || [])[at]; if (!l || l.wfLbs != null || l.wfLoad || o.voided || o.status === 'split') return '';
    var book = v.pricebook, it = l.priceId ? V2.pricebook.item(book, l.priceId) : null, svc = l.service || (it && it.service) || '', h = String(l.hsl || '').trim(), c = v.customers.filter(function (x) { return x.id === o.custId; })[0] || {};
    var row = function (label, val) { return '<div class="list-item" style="display:flex;gap:10px;padding:8px 4px;border-bottom:1px solid var(--line)"><span class="muted ret-k">' + label + '</span><b class="ret-v">' + val + '</b></div>'; };
    var ups = (l.upcharges || []).map(function (u) { return '<span class="chip up">' + esc(u.name) + (u.qty ? ' ×' + u.qty : '') + ' ' + money(u.cents) + '</span>'; }).join(' ') || '<span class="muted">none</span>';
    return '<div class="card"><div class="row"><button class="plain" data-act="ov-back">← ' + esc(o.number) + '</button></div>' +
      '<div class="row between"><h2 style="margin:6px 0 0">👕 Garment card <span class="muted" style="font-size:15px">· Piece ' + (at + 1) + ' of ' + Math.max(o.pieces || 0, gl.length) + ' · ' + esc(custName(c)) + '</span></h2><span class="big num" style="font-size:22px">' + money(ol && ol.cents != null ? ol.cents : 0) + '</span></div>' +
      (c.id ? custPrefsLine(c) : '') +
      '<p class="muted" style="margin:6px 0 10px">Read only — nothing here changes. ← Back is the whole order.</p>' + detGarmentThumb(l) +
      '<div class="list">' + row('🏷️ Tag', esc(l.hsl || '—')) + row('Item', esc(it ? (it.askPrice && V2.prefs.typedName(l, it)) || it.name : pieceName(l, book)) + (svc ? ' <span class="muted">' + esc(svc) + '</span>' : '')) + row('Description', esc(l.desc || '—')) +
      row('Color', esc(l.color || '—')) + row('Pattern', esc(l.pattern || '—')) + row('Brand', esc(l.brand || '—')) + row('Upcharges', ups) + row('🟡 Damages', V2.detailedit.damagesHtml(l.stains, V2.detailedit.tagDamages((typeof withAll === 'function' ? withAll(v) : v).orders, h, o.id))) + (l.issue ? row('⚠ Issue', esc(l.issue.note || l.issue)) : '') + '</div>' +
      '<div class="row" style="margin-top:16px">' + (V2.pricing.validHsl(h) ? '<button class="plain" data-act="cust-garment" data-id="' + esc(h) + '">🕘 Its history</button>' : '') + '<button class="plain" data-act="gc-edit">✏️ Change it on Detail</button>' + (ol && ol.lineId && !(o.status === 'pickedup') ? '<button class="plain" data-act="gc-spot">🧴 Start spotting timer</button>' : '') + '</div></div>';    
  }
  /* @garment @customer @nav */
  function gcLook(o, n, l) { pick.cust = o.custId; pick.order = o.id; pick.card = { order: o.id, line: (l && l.lineId) || null, i: n, hsl: (l && l.hsl) || '' }; renderCustomers(); window.scrollTo(0, 0); }
  /* @order @screen @render — one order on its own screen */
  function orderView(o, v) {
    var c = v.customers.filter(function (x) { return x.id === o.custId; })[0] || {}, mo = V2.prepay.orderMoney(v.money, o.id), open = V2.prepay.orderOpen(o, v.money);
    var st = o.voided ? 'voided' : o.status;
    var payTxt = ovPayTxt(o, v);
    var h = '<div class="card ov"><div class="row"><button class="plain" data-act="ov-back">← ' + esc(custName(c) || 'Back') + '</button></div>' +
      (c ? '<div class="ov-cust"><b>' + custNameLink(c) + '</b>' + custPrefsLine(c) + '</div>' : '') +
      '<div class="ov-head"><div><h2 style="margin:6px 0 2px">🧾 ' + esc(o.number) + '</h2><div class="muted">' + [o.kind, o.kind === 'washfold' ? V2.pricing.wfQty(o, 'pcs') : (((o.lines && o.lines.length) || o.pieces || 0) + ' pcs'), o.promise ? 'promise ' + V2.usdates.usDay(o.promise) : ''].filter(Boolean).map(esc).join(' · ') + '</div>' +
      (o.note ? '<div class="muted">“' + esc(o.note) + '”</div>' : '') + (o.where ? '<div class="muted">📍 ' + esc(o.where) + (o.whereNote ? ' — ' + esc(o.whereNote) : '') + '</div>' : '') +
      (spotPieces(o).length ? '<div class="warn">🧴 ' + spotPieces(o).length + ' piece' + (spotPieces(o).length === 1 ? '' : 's') + ' at spotting — back when scanned onto a bay at Assembly</div>' : '') +
      ovStoreHtml(o, v, false) + '</div><div class="ov-right"><span class="pill ' + st + '">' + esc(statusWord(o)) + '</span><div class="ov-total num">' + money(o.total || 0) + '</div><div class="muted" style="font-size:12px">' + esc(payTxt) + '</div></div></div>';
    h += ovStagesHtml(o);
    if (!o.voided && st !== 'pickedup' && st !== 'split') h += '<form data-form="promise" data-id="' + esc(o.id) + '" class="row" style="margin-top:10px"><label>📅 Promise date<input name="promise" type="date" required min="' + esc(V2.promisedate.today()) + '" value="' + esc(o.promise || '') + '"></label><button class="plain">Change it</button></form>' + promChips(v, o);
    h += ovDoorsHtml(o, v);
    h += orderBlock(o, v);
    h += '<h3 style="margin:16px 0 6px">' + (o.kind === 'washfold' ? '🧺 The bag' : 'Pieces (' + (o.lines || []).length + ')') + '</h3>';
    if (!(o.lines || []).length) h += '<p class="muted">' + (o.kind === 'washfold' ? '🧺 Not weighed yet — open it on Detail (🧺 Weigh it) to put in the weight.' : 'Not detailed yet — ' + (o.pieces || 0) + ' piece' + (o.pieces !== 1 ? 's' : '') + ' counted in.') + '</p>';
    (o.lines || []).forEach(function (l, i) {
      h += '<div class="ov-piece"><div>' + (l.wfLbs != null || l.wfLoad ? '<b>🧺 Bag</b>' : '<b>Piece ' + (i + 1) + '</b>') + ' ' + (l.happyBag ? '<span class="pill">🎒 Happy Bag</span>' : l.hsl ? '<span class="pill">🏷️ ' + esc(l.hsl) + '</span>' : l.wfLbs ? '<span class="pill">🧺 W&amp;F ' + esc(l.wfLbs) + ' lb</span>' : l.wfLoad ? '<span class="pill">🧺 W&amp;F one load</span>' : '<span class="pill voided">⚠ no tag</span>') + ' · <span class="clickable" data-act="item-card" data-id="' + esc(o.id) + '" data-i="' + i + '" title="Tap for this garment’s card">' + esc(l.desc || '—') + ' 👕</span>' +
        ([l.color, l.pattern, l.brand].filter(Boolean).length ? ' <span class="muted">' + esc([l.color, l.pattern, l.brand].filter(Boolean).join(' ')) + '</span>' : '') +
        ((l.upcharges || []).length ? '<br>' + l.upcharges.map(function (u) { return '<span class="pill">' + esc(u.name) + ' ' + money(u.cents) + '</span>'; }).join(' ') : '') +
        (l.issue ? '<br><span class="bad">⚠️ ' + esc(l.issue.note || l.issue) + '</span>' + (l.issue.by ? ' <span class="muted">— flagged by ' + esc(l.issue.by) + '</span>' : '') + (!o.voided ? ' <button class="plain" data-act="ov-flagclear" data-id="' + esc(o.id) + '" data-i="' + i + '">✓ Clear</button>' : '') : '') +
        (!l.issue && !o.voided && ovFlag !== o.id + ':' + i ? ' <button class="plain" data-act="ov-flag" data-id="' + esc(o.id) + '" data-i="' + i + '">⚠️ Flag</button>' : '') +
        spotChip(o, l) + spotBtn(o, l, i) +
        (V2.detailedit.canEdit(o) ? ' <button class="plain" data-act="det-open" data-id="' + esc(o.id) + '" data-i="' + i + '" title="See or fix how this piece was detailed">✏️ Fix the detail</button>' : '') +
        (ovFlag === o.id + ':' + i ? '<form data-form="pieceflag" data-id="' + esc(o.id) + '" data-i="' + i + '" class="row" style="margin-top:6px"><label style="flex:1">What\'s the issue? <span class="muted">(any employee can add this — a manager clears it)</span><input name="note" required autocomplete="off" placeholder="e.g. Customer says the button was already broken at drop-off"></label><button class="danger">⚠️ Flag this piece</button><button type="button" class="plain" data-act="ov-flag" data-id="" data-i="">Cancel</button></form>' : '') +
        '</div><div class="num">' + money(l.cents || 0) + '</div></div>';
    });
    h += ovHistoryHtml(o, v);
    return h + '</div>';
  }
  /* @money @refund @screen — an order's refund box */
  function refundArea(v, o, rp) {
    var r = o.refundReq;
    if (r && r.status === 'pending') return '<p class="muted" style="margin-top:8px">↩ Refund of ' + money(r.cents) + ' requested by ' + esc(r.by) + ' — waiting on the owner</p>';
    if (r && r.status === 'approved') return '<div class="row" style="margin-top:8px"><span>✅ The owner approved a refund of <b>' + money(r.cents) + '</b>' + (r.decidedBy ? ' (' + esc(r.decidedBy) + ')' : '') + ' — “' + esc(r.reason) + '”</span><button class="go" data-act="rf-complete" data-id="' + esc(o.id) + '">✅ Complete refund</button></div>';
    if (r && r.status === 'completed') return '<div style="margin-top:8px"><p><b>↩ Refunded — what happens to ' + esc(o.number) + '?</b> The money is back on the original tender. Both are no charge:</p><div class="row"><button class="danger" data-act="rf-void" data-id="' + esc(o.id) + '">⛔ Void the order</button><button class="go" data-act="rf-redo" data-id="' + esc(o.id) + '">🔁 Redo — new $0 order</button><button class="plain" data-act="rf-keep" data-id="' + esc(o.id) + '">Leave order as-is</button></div><p class="muted" style="font-size:12px">Void = the order is cancelled and kept for the record. Redo = the same items go back into cleaning and assembly as a brand-new no-charge order.</p></div>';
    var h = r && r.status === 'done' ? '<p class="muted" style="margin-top:8px">↩ Refunded ' + money(r.cents) + ' · ' + (r.disposition === 'redo' ? 'redone' + (o.redoInto ? ' as #' + esc(o.redoInto) : '') : r.disposition === 'void' ? 'voided' : 'order kept') + '</p>' : (r && r.status === 'declined' ? '<p class="muted" style="margin-top:8px">↩ A refund of ' + money(r.cents) + ' was declined' + (r.decidedBy ? ' by ' + esc(r.decidedBy) : '') + '</p>' : '');
    if (!rp || o.voided) return h;
    var rb = V2.refund.orderBack(v.money.payments, rp, o.id, v.orders), avail = rb.cents, rate = taxRate(v, o.store), done = o.refundedLines || [], rx = { availCents: avail, roundCents: rb.round, rate: rate };
    h += refundForm(o, rp, v);
    h += '<details style="margin-top:8px"><summary class="plain">📨 Request a refund — the owner approves</summary><form data-form="refundreq" data-id="' + esc(o.id) + '" style="margin-top:6px"><p class="muted" style="margin:0 0 6px">By <b>item</b> or the <b>whole order</b> — the amount is worked out from the ticket, never typed. Money returns to the original tender only. Max <b>' + money(avail) + '</b>.</p>' +
      '<label class="check"><input type="radio" name="rfmode" value="order" checked> The <b>entire order</b> (' + money(avail) + ')</label><label class="check"><input type="radio" name="rfmode" value="items"> <b>Specific items</b>:</label>' +
      (o.lines || []).map(function (l, i) { var k = V2.refund.lineKey(l, i), isDone = done.indexOf(k) >= 0; return '<label class="check" style="display:flex;gap:8px;padding:4px 0 4px 22px' + (isDone ? ';opacity:.5' : '') + '"><input type="checkbox" name="rfitem" value="' + esc(k) + '"' + (isDone ? ' disabled' : '') + '> ' + esc(l.desc || 'Item ' + (i + 1)) + (l.hsl ? ' <span class="muted">' + esc(l.hsl) + '</span>' : '') + (isDone ? ' <span class="muted">(already refunded)</span>' : ' <b>' + money(V2.refund.itemsBack(o, [k], rx).cents) + '</b>'  ) + '</label>'; }).join('') +
      '<div class="row"><label style="flex:1">Reason (required)<input name="reason" required placeholder="why does this need a refund?"></label><button class="danger">📨 Send request to owner</button></div></form></details>';
    return h;
  }
  /* @card @money @refund */
  function payMidStore(p) { return String(p && p.cp && p.cp.store != null ? p.cp.store : (p && p.store != null ? p.store : store())); }
  /* @refund @money — the money of a refund */
  /* @money @refund @card @switch — money back to the ORIGINAL tender, one reversal in flight per payment, a card only through the hub */
  function refundMoneyGo(o, rp, amt, reason, emp, then) {
    if (refunding[rp.id]) { toast('↩ This refund is already going through — nothing was sent twice'); return; }
    var done = function (cp) { var ff = V2.refund.refundFactsAll(rp.method === 'cash' ? views().money.payments : [], rp, o, amt, reason, cp, store(), rp.method === 'cash' ? views().orders : null  );
      if (ff.every(function (x) { return rec(x.type, x.key, x.payload, emp.id); })) then(cp); };
    if (rp.method !== 'card') { done(null); return; }
    if (!(rp.cp && rp.cp.retref)) { toast('This card payment has no CardPointe reference — refund it in CardPointe, then record it', true); return; }
    refunding[rp.id] = true; cardBox('<h2>↩ Refunding…</h2><p>Sending ' + money(amt) + ' back to card ····' + esc(rp.cp.last4 || '') + '</p>');
    payHub('refund', { ref: rp.cp.retref, amount: amt, store: payMidStore(rp), idem: 'refund|' + rp.id + '|' + amt + '|' + (rp.refunded || 0), context: { orderId: o.id } }, emp).then(function (j) {
      delete refunding[rp.id]; cardBox('');
      if (j && j.off) { toast(j.error || 'Card refunds are switched off on the hub — nothing was refunded. Ask the owner to turn card payments back on.', true); return; }
      var r = (j && j.result) || {}; if (!j || j.netFail || r.status !== 'approved') { toast('❌ ' + (r.message || (j && j.error) || 'Refund failed — nothing is known to have moved; check the card events before retrying'), true); return; }
      done({ retref: r.ref || '' }); });
  }
  /* @money @refund @screen — the owner's refund form */
  function refundForm(o, rp, v) {
    v = v || views(); var rBack = V2.refund.orderBack(v.money.payments, rp, o.id, v.orders), rAvail = rBack.cents  , rate = taxRate(v, o.store), done = o.refundedLines || [], rx = { availCents: rAvail, roundCents: rBack.round, rate: rate };
    return '<details style="margin-top:8px"><summary class="plain">↩ Refund (owner) — back to the original ' + (rp.method === 'card' ? 'card ····' + esc((rp.cp && rp.cp.last4) || '????') : esc(rp.method)) + '</summary><form data-form="refund" data-id="' + esc(o.id) + '" style="margin-top:6px"><p class="muted" style="margin:0 0 6px">By <b>item</b> or the <b>whole order</b> — the amount is worked out from the ticket, never typed. Money returns to the original tender only. Max <b>' + money(rAvail) + '</b>.</p>' +
      '<label class="check"><input type="radio" name="rfmode" value="order" checked> The <b>entire order</b> (' + money(rAvail) + ')</label><label class="check"><input type="radio" name="rfmode" value="items"> <b>Specific items</b>:</label>' +
      (o.lines || []).map(function (l, i) { var k = V2.refund.lineKey(l, i), isDone = done.indexOf(k) >= 0; return '<label class="check" style="display:flex;gap:8px;padding:4px 0 4px 22px' + (isDone ? ';opacity:.5' : '') + '"><input type="checkbox" name="rfitem" value="' + esc(k) + '"' + (isDone ? ' disabled' : '') + '> ' + esc(l.desc || 'Item ' + (i + 1)) + (l.hsl ? ' <span class="muted">' + esc(l.hsl) + '</span>' : '') + (isDone ? ' <span class="muted">(already refunded)</span>' : ' <b>' + money(V2.refund.itemsBack(o, [k], rx).cents) + '</b>'  ) + '</label>'; }).join('') +
      '<div class="row"><label style="flex:1">Reason (required)<input name="reason" required placeholder="why does this need a refund? (required)"></label><button class="danger">↩ Refund (owner) ▶</button></div></form></details>';
  }
  /* @money @refund — the owner's refund priced again at the PIN */
  function pkRefundStillSo(oid, payId, first) {
    var v = views(), o = orderById(v, oid), rp = o ? refundPay(v, o) : null;
    if (!o || !rp || rp.id !== payId) { toast('Already done — nothing was refunded', true); return false; }
    var q = first.fact.payload, again = V2.pickup.directRefundPlan(o, { mode: q.mode, lineIds: q.lineIds, availCents: V2.refund.orderBack(v.money.payments, rp, o.id, v.orders).cents  , roundCents: V2.refund.orderBack(v.money.payments, rp, o.id, v.orders).round  , rate: taxRate(v, o.store), reason: q.reason, reqId: q.reqId   });
    if (again.refused) { toast(again.refused + ' — nothing was refunded', true); return false; }
    if (again.cents !== first.cents) { toast('The order changed: ' + money(again.cents) + ' now, not ' + money(first.cents) + '. Nothing was refunded — start again.', true); return false; }
    return true;
  }
  /* @money @refund — the payment a refund of this order goes back to */
  function refundPay(v, o) {
    return (v.money.payments || []).filter(function (p) { return !p.voided && V2.refund.payLeft(p, o.id) > 0   && (p.orderId === o.id || (p.alloc && p.alloc[o.id] > 0)); })
      .sort(function (a, b) { return (V2.refund.isRoundPay(a) - V2.refund.isRoundPay(b)) || (b.cents - a.cents); })[0] || null;
  }
  var chkArmed = null;
  var refunding = {};
/* @detail @garment @order — detailing: ticket numbers, opening a ticket, notes, brands (src/app/22-detail-start.js) */
  /* @order @station */
  function numBand() { try { var b = parseInt(localStorage.getItem('dcpos-v2-numband-' + S.id), 10); return b > 0 ? b : 0; } catch (e) { return 0; } }
  /* @order — the next order number at this store from this tablet's band */
  function nextNumber(v) { return V2.numbers.kitFor(v.orders, { band: numBand(), v1: v.pricebook.numbering === 'v1', logEvent: function (a, b) { toast(a + ' — ' + b, true); } }).next(store()); }
  /* @order @sync */
  function numBandHeard(j) { if (j && Number.isInteger(j.band) && S) { try { localStorage.setItem('dcpos-v2-numband-' + S.id, String(j.band)); } catch (e) {} } }
  /* @order @hub */
  function mintHub() { V2.numbers.useMintHub({ syncOn: function () { return !!(S && S.accessToken && !S.readOnly); }, hubKey: function () { return (S && S.accessToken) || ''; }, SYNC: { apiBase: location.origin }, XMLHttpRequest: window.XMLHttpRequest }); }

  var det = null;
  /* @detail @garment — the piece of this ticket */
  function detTagDupAt(lines, piece, tag) { var t = String(tag || ''); if (!t) return -1; for (var i = 0; i < (lines || []).length; i++) { if (i !== piece && lines[i] && String(lines[i].hsl || '') === t) return i; } return -1; }
  /* @detail @garment @order */
  function tagOpenOn(v, hsl, notOrder) { var t = String(hsl || ''); if (!t) return null; var os = (v && v.orders) || []; for (var i = 0; i < os.length; i++) { var o = os[i]; if (!o || o.id === notOrder || !live(o)) continue; if ((o.lines || []).some(function (l) { return l && String(l.hsl || '') === t; })) return o; } return null; }
  /* @detail @render — the refusal in the shop's words */
  function tagOpenSays(v, hsl, op) { var c = ((v && v.customers) || []).filter(function (x) { return x.id === op.custId; })[0], spot = String(op.where || '').trim() ? ' on ' + String(op.where).trim() : '';
    var o0 = (typeof det !== 'undefined' && det && typeof detOrder === 'function') ? detOrder(v) : null, kp = function (id) { var cs = (v && v.customers) || [], seen = {}, x; while (id && !seen[id]) { seen[id] = 1; x = cs.filter(function (y) { return y.id === id; })[0]; if (!x || !x.mergedInto) break; id = x.mergedInto; } return id; },     mine = !o0 || !o0.custId || kp(o0.custId) === kp(op.custId);    
    return '⛔ Tag ' + hsl + ' is still on open ticket ' + (op.number || op.id) + (c ? ' (' + custName(c) + ')' : '') + ' — ' + statusWord(op) + spot + '. ' + (mine ? 'Pick that ticket up or void it at Pickup first, then ring this garment in.' : 'That is another customer\'s tag on their open ticket — it is not this customer\'s. Scan again, or put a NEW tag on this garment.'); }
  /* @detail @garment — Save's backstop */
  function detTagOpenBlock(v, o, lines) { var had = {}; ((o && o.lines) || []).forEach(function (l) { if (l && l.hsl) had[String(l.hsl)] = 1; });
    for (var i = 0; i < (lines || []).length; i++) { var h = lines[i] && lines[i].hsl ? String(lines[i].hsl) : ''; if (!h || had[h]) continue; var op = tagOpenOn(v, h, o && o.id); if (op) return { i: i, says: 'Piece ' + (i + 1) + ': ' + tagOpenSays(v, h, op) }; }
    return null; }
  /* @detail @scan @garment */
  function detScanOpenRefused(sv) { var dg = String(sv || '').trim(); if (!det || dg.length !== 8 || !V2.pricing.validHsl(dg) || (det.draft.lines || []).some(function (l) { return l && String(l.hsl || '') === dg; })) return false;
    var v = views(), op = tagOpenOn(v, dg, det.orderId); if (!op) return false; toast(tagOpenSays(v, dg, op), true); return true; }
  /* @detail @storage — the tablet's storage key for an order's unsaved detail work */
  function detKey(id) { return 'dcpos-v2-detail-' + id; }
  /* @detail @storage — keeps the unsaved detail */
  function detKeep() { if (det && !det.fresh) ls(detKey(det.orderId), JSON.stringify([det.draft.lines, det.draft.orderUpcharges]) !== det.open || (det.newRem || []).length ? JSON.stringify({ draft: det.draft, newRem: det.newRem || [], base: det.base }) : null); }
  /* @detail @render — the note typed at intake */
  function detIntakeNote(o) {
    var note = detNoteNow(o);
    return detNoteCard(o) + '<div class="row" style="justify-content:flex-end;margin:-4px 0 6px"><button class="plain" data-act="det-note-edit">' + (note ? '✎ Change the note' : '📝 Add a note for this order') + '</button></div>';
  }
  /* @detail — the order's note as Detail has it */
  function detNoteNow(o) { return det && det.fresh ? (det.freshNote || '') : String((o && o.note) || ''); }
  /* @detail @render */
  function detNoteCard(o) { var note = detNoteNow(o); return note ? V2.detailedit.intakeNote(Object.assign({}, o, { note: note })) : ''; }
  /* @detail @fact — changes the order's note */
  function detNoteEdit() {
    var o = detOrder(views()); if (!o) return; var was = det.fresh ? (det.freshNote || '') : String(o.note || '');
    askBox({ title: '📝 Note from intake', message: 'It prints on every ticket for this order. Leave it blank to remove it.', label: 'The note', value: was, ok: 'Save' }, function (t) {
      var note = String(t == null ? '' : t).trim().slice(0, 2000); if (!det || note === was) return;
      if (det.fresh) { det.freshNote = note; toast(note ? 'Note kept — it goes on the ticket when the detail is saved' : 'Note removed'); render(); return; }
      if (rec('order.noted', o.id, { orderId: o.id, note: note })) { toast(note ? '📝 Note saved' : 'Note removed'); render(); syncNow(); }
    });
  }
  /* @detail @fact */
  function detAltOff(v) {
    var o = detOrder(v); if (!det || !o || !o.alterations) return;
    if (!det.fresh && o.where === OUT_TO_ALTER) { toast('🧵 ' + o.number + ' is at the tailor — bring it back first (its order card → 🏠 Back from alterations), then take the mark off', true); return; }
    if (!window.confirm('Take the ✂ Alterations mark off ' + (o.number || 'this ticket') + '? It will print and rack as an ordinary ticket.')) return;
    var setP = !det.fresh && V2.detailedit.priceSet(o), ac = V2.detailextras.alterationsCents(det.draft), had = !setP && ac > 0;
    if (had) V2.detailextras.kitFor(v.pricebook, { number: o.number || '' }).alterationsPrice(det.draft, 0);
    if (det.fresh) { det.fresh.alterations = false; detKeep(); toast('✂ Not an alterations ticket'); render(); return; }
    if (rec('order.set', o.id, { orderId: o.id, set: { alterations: false } })) {
      detKeep();
      toast('✂ ' + o.number + ' is no longer an alterations ticket' + (had ? ' — Save the detail to take its Alterations charge off' : setP && ac > 0 ? ' — its ' + money(ac) + ' Alterations charge stays on the ticket (' + (o.status === 'pickedup' ? 'it was picked up: the owner corrects money already taken' : 'to take it off, un-rack it on its order card, open Detail and remove it under the whole-order charges') + ')' : ''), setP && ac > 0);
      render(); syncNow();
    }
  }
  /* @detail @order — the order open on Detail, or a Detail-now draft read as an order with no number yet */
  function detOrder(v) { return det ? v.orders.filter(function (x) { return x.id === det.orderId; })[0] || (det.fresh ? V2.intake.v2DraftOrder(det.fresh) : null) : null; }
  var brandK = null, brandN = -1;
  /* @detail @input */
  function brandKit() { var n = S.log.size(); if (!brandK || brandN !== n) { brandK = V2.brands.kitFor(views(), { window: window, document: document }); brandN = n; window.__brandList = null; } return brandK; }
  /* @detail @input */
  window.brandType = function (el) { brandKit().brandType(el); };
  /* @detail @input — a typed brand on the piece in the owner's spelling */
  function brandFix(el) { var l = det && det.draft.lines[det.piece]; if (!l || !el) return; var b = String(el.value || '').replace(/[<>]/g, '').trim(); if (!b) return; l.brand = brandKit().brandCase(b).slice(0, 80); el.value = l.brand; detKeep(); }
  document.addEventListener('focusout', function (ev) { var t = ev.target; if (det && t && t.dataset && t.dataset.dp === 'brand') brandFix(t); });
  /* @detail @input */
  window.descSuggest = function (el) { brandKit().descSuggest(el); };
  /* @detail @input */
  window.descPick = function (w) { brandKit().descPick(w); var el = document.getElementById('dld'); if (el) el.dispatchEvent(new Event('input', { bubbles: true })); };
  /* @detail @input */
  window.brandPick = function (b) { brandKit().brandPick(b); var el = document.getElementById('dlbrand'); if (el) el.dispatchEvent(new Event('input', { bubbles: true })); };
  /* @detail @price — the order's pieces and charges as an editable Detail draft */
  function draftFromOrder(o) { return V2.pricing.draftFromOrder(o); }
  /* @detail @permission @employee */
  function detAskWho(id, opts) {
    if (op && op.tab === tab) return false;
    pinAsk({ title: 'Open the order — your PIN', sub: 'What you do here is written down under your name.', ok: 'Open', gate: 'detail screen', go: function (emp) { op = { empId: emp.id, tab: tab }; detOpen(id, opts); } });
    return true;
  }
  /* @detail — Detail opens on an order */
  function detOpen(id, opts) {
    if (typeof detAskWho === 'function' && detAskWho(id, opts)) return;
    var v = views(), o = v.orders.filter(function (x) { return x.id === id; })[0]; if (!o) return;
    var kept = null; try { kept = JSON.parse(ls(detKey(id)) || 'null'); } catch (e) { kept = null; }
    var c0 = v.customers.filter(function (x) { return x.id === o.custId; })[0];
    tgPick = null; ntPick = null;
    var open0 = V2.detailedit.garmentDraft(draftFromOrder(o), o, v.garments), open0s = JSON.stringify([open0.lines, open0.orderUpcharges]);
    det = { orderId: id, draft: open0, open: open0s, mode: 'order', piece: null, sv: '', q: '', pending: null, from: tab === 'detail' ? 'detail' : tab,
      attn: V2.prefs.attention(c0, o, 'detail'), attnAck: false, newRem: [], base: V2.detailedit.draftBase(o), look: !!(opts && opts.look) };
    detCarryRush(v, o); det.open = JSON.stringify([det.draft.lines, det.draft.orderUpcharges]);
    var keptS = kept && kept.draft ? JSON.stringify([kept.draft.lines, kept.draft.orderUpcharges]) : null;
    if (keptS && detSame(keptS, det.open) && !(kept.newRem || []).length) { ls(detKey(id), null); kept = null; }
    var keptWhy = kept && kept.draft ? V2.detailedit.draftStale(kept.draft, o, kept.base, function (lid) { var x = v.orders.filter(function (q) { return q.id !== o.id && !q.voided && q.status !== 'split' && (q.lines || []).some(function (l) { return l.lineId === lid; }); })[0]; return x ? x.number : null; }) : '';
    if (keptWhy) { ls(detKey(id), null); kept = null; toast('⚠ The unsaved detail this tablet kept for ' + o.number + ' was not brought back — ' + keptWhy + '. The ticket opens as it is now.', true); }
    if (kept && kept.draft) det.draft = kept.draft; if (kept) det.newRem = kept.newRem || [];
    dwKit().forget();
    if (kept) toast('Your unsaved detail for ' + o.number + ' is back');
    trail('detail-open', c0 ? ((c0.first || '') + ' ' + (c0.last || '')).trim() : '', { cid: o.custId, order: o.number });
    if (op && op.tab === tab) op.tab = 'detail';
    tab = 'detail';
    var wfi = (o.kind === 'washfold' && !det.draft.lines.length) ? (v.pricebook.items || []).filter(function (it) { return !it.retired && V2.pricing.isWashFold(it); })[0] : null;
    if (wfi) { det.piece = 0; detPickItem(wfi.itemId); det.mode = 'order'; det.piece = null; if (!kept) { det.open = JSON.stringify([det.draft.lines, det.draft.orderUpcharges]); ls(detKey(id), null); } render(); window.scrollTo(0, 0); if (!(opts && opts.look) || o.status === 'received') detAttnGate(o, c0); detWfFocus(id); return; }
    render(); window.scrollTo(0, 0);
    if (!(opts && opts.look) || o.status === 'received') detAttnGate(o, c0);
    setTimeout(function () { if (det && det.orderId === id) dwKit().refocus(); }, 0);
  }
  /* @detail @settings @render */
  function deColors(v) { var m = deColors.m || (deColors.m = { log: null, day: '', list: null }), day = new Date().toDateString(); if (m.log !== S.log || m.day !== day || !m.list) { var vv = v || views(); m.list = V2.detailedit.colorsByUse(V2.detailedit.lists(vv.pricebook).colors, vv.orders, vv.garments); m.log = S.log; m.day = day; } return m.list; }
  /* @detail */
  function deKit(v) { return V2.detailedit.kitFor(v || views(), { toast: function (m) { toast(m, /^⚠/.test(m)); }, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, go: window.go, document: document, window: window,
    colors: function () { return deColors(v); },
    saveDB: function () { detKeep(); }, detailLine: function () { render(); if (det && det.mode === 'piece' && dwKit().wizard()) setTimeout(function () { dwKit().focus(); }, 0); } }); }
  /* @detail @nav @garment */
  function deAtPiece(id, i) { var n = Number(i); if (i == null || i === '' || !det || det.orderId !== id || !(n >= 0) || !det.draft.lines[n]) return; det.mode = 'piece'; det.piece = n; det.pending = null; det.cardView = n; det.fullForm = null; dwKit().openAll(n); render(); window.scrollTo(0, 0); }
  /* @detail @garment @nav */
  function itemCard(oid, i) {
    var v = views(), o = orderById(v, oid), n = Number(i), l = o && (o.lines || [])[n]; if (!l) return false;
    if (o.voided || o.status === 'split') { if (V2.pricing.validHsl(String(l.hsl || '').trim())) window.go('garment', { hsl: String(l.hsl).trim() }); else toast(o.number + ' was ' + (o.voided ? 'voided' : 'split into its bags') + ' — nothing on it changes', true); return; }
    if (tab === 'customers' && resvHeldBy() && o.custId === (pick.order ? (orderById(v, pick.order) || {}).custId : pick.cust)) { trail('item-card', String(l.hsl || l.desc || ''), { cid: o.custId, order: o.number }); gcLook(o, n, l); return; }
    if (det && det.orderId !== oid && !detSaveOnLeave()) return;
    if (det && det.orderId === oid && tab !== 'detail') { leaveTab('detail'); if (op && op.tab === tab) op.tab = 'detail'; tab = 'detail'; det.look = true; trail('item-card', String(l.hsl || l.desc || ''), { cid: o.custId, order: o.number }); }
    if (!det || det.orderId !== oid) { if (tab !== 'detail') leaveTab('detail'); trail('item-card', String(l.hsl || l.desc || ''), { cid: o.custId, order: o.number }); detOpen(oid, { look: true }); }
    if (det && det.orderId === oid && l.lineId) { var at = -1; det.draft.lines.forEach(function (x, k) { if (at < 0 && x && x.lineId === l.lineId) at = k; }); if (at < 0) { toast('That piece is not on this Detail screen now', true); return; } n = at; }
    deAtPiece(oid, n);
  }
  window.itemCard = itemCard;
  /* @detail */
  function dePieceOk() { var v = views(), o = detOrder(v), l = det && det.draft.lines[det.piece]; if (!l || !o) return true; var r = deKit(v).pieceCheck(l, wfIsLine(v, o)(l)); if (!r.ok) toast(r.msg, true); return r.ok; }
  var dwK = null;
  /* @detail @keyboard @scan — the one piece-editor kit on this tablet */
  function dwKit() {
    if (dwK) return dwK;
    dwK = V2.detwizard.kitFor({ window: window, document: document,
      current: function () { if (!det) return null; var v = views(), o = detOrder(v); return o ? { oid: det.orderId, number: o.number || '', custId: o.custId || '', pieces: o.pieces || 0, lines: det.draft.lines, isWF: wfIsLine(v, o), voided: !!o.voided, fresh: !!det.fresh } : null; },
      open: function (i, editAll) { detOpenPiece(i, editAll); }, back: function () { detToOrder(); },
      pieceOk: function (i) { return !!det && det.piece === i && dePieceOk(); },
      garment: function (h) { return det ? garmentFor(views(), h, det.orderId) : null; },
      custExists: function (id) { return views().customers.some(function (c) { return c.id === id; }); },
      live: function () { return tab === 'detail' && !!det && (det.mode === 'piece' || det.mode === 'pick') && det.piece != null && !det.pending && !keysTopBox(); },
      el: function (id) { if (id === 'dlhsl' && det && det.mode === 'pick' && !document.getElementById('dlhsl')) id = 'det-tag'; else if (id === 'itemSearch') id = 'detq'; return document.getElementById(id); },
      toast: function (m) { toast(m, /^⚠/.test(m)); }, saveDB: function () { detKeep(); }, brandSugg: function (q) { brandKit().brandSugg(q); },
      hslLookup: function (i, code) { detTagInto(i, code); }, topBox: function () { return keysTopBox(); }, setTimeout: function (f, ms) { return setTimeout(f, ms); },
      screen: function () { return tab === 'detail' && !!det && det.mode === 'order' ? 'detail' : ''; },
      removeLine: function (i) { dwKit().forget(); det.draft.lines.splice(i, 1); det.mode = 'order'; det.piece = null; det.pending = null; }, confirm: function (m) { return window.confirm(m); }, voidOrder: function (id) { detVoidDoor(id); } });
    return dwK;
  }
  /* @detail @order @owner */
  function detVoidDoor(id) {
    var d0 = det; if (!d0 || d0.orderId !== id) return; ls(detKey(id), null); det = null; window.voidOrder(id);
    setTimeout(function () { var r = document.querySelector('#main form[data-form="void"][data-id="' + id + '"] input'); if (r) r.focus(); }, 0);
  }
  var tgPick = null;
  var ntPick = null;
  /* @detail @garment — the heads of THIS STORE's tag rolls in use */
  function tagRollHeads(v, extra, skip) {
    var here = (typeof store === 'function') ? String(store()) : null, since = Date.now() - 14 * 86400000, byId = Object.create(null), first = Object.create(null), firstAt = Object.create(null), charged = Object.create(null), heads = Object.create(null), rolls = Object.create(null);
    var put = function (t, fee) { var b = Math.floor(t / 1000); if (!heads[b] || t > heads[b]) heads[b] = t; if (fee) rolls[b] = true; };
    var fee = function (l) { return V2.setupfee.hasFee(l); };
    v.orders.forEach(function (o) { byId[o.id] = o; });
    var dsOf = function (o) { var x = o, n = 0; while (x && x.detailStore == null && x.parentId && n < 5) { x = byId[x.parentId]; n++; } return String(x && x.detailStore != null ? x.detailStore : o.store); };
    v.orders.forEach(function (o) { var ds = dsOf(o); (o.lines || []).forEach(function (l) { var t = String(l.hsl || ''); if (!/^[12][0-9]{7}$/.test(t) || t === skip) return; var at = l.detailAt || o.receivedAt || 0; if (!(t in first) || at < first[t]) { first[t] = at; firstAt[t] = ds; charged[t] = fee(l); } else if (at === first[t] && fee(l)) charged[t] = true; }); });
    Object.keys(first).forEach(function (t) { if (first[t] >= since && (here == null || firstAt[t] === here)) put(Number(t), charged[t]); });
    (extra || []).forEach(function (x) { var t = Number(x && typeof x === 'object' ? x.hsl : x); if (/^[12][0-9]{7}$/.test(String(t))) put(t, !!(x && typeof x === 'object' && fee(x))); });
    return Object.keys(heads).filter(function (b) { return rolls[b]; }).map(function (b) { return heads[b]; }).sort(function (a, b) { return a - b; });
  }
  /* @detail @garment — where a tag sits against the rolls */
  function tagRollPlace(heads, t) { t = Number(t); var h = null, behind = false; heads.forEach(function (x) { if (x < t) h = x; else if (x > t && Math.floor(x / 1000) === Math.floor(t / 1000)) behind = true; }); return (h == null || behind) ? { head: null, next: null, gap: null } : { head: h, next: h + 1, gap: t - h - 1 }; }
/* @detail @garment @customer — detailing: tag rolls and whose tag it is, the scan box, wash-and-fold (src/app/23-detail-tags.js) */
  /* @detail @garment @render — a NEW tag charged "HSL */
  function tagRollAsk(v, i, dg, via) {
    var heads = tagRollHeads(v, det ? det.draft.lines.map(function (l, k) { return k === i ? null : l; }) : []), pl = tagRollPlace(heads, dg);
    if (pl.gap == null || pl.gap === 0 || pl.gap > 2000) return false;
    ntPick = { i: i, dg: dg, orderId: det ? det.orderId : null, was: (det && det.draft.lines[i] && det.draft.lines[i].hsl) || '', via: via || '' };
    var sn = (typeof store === 'function') ? storeName(store()) : '';
    cardBox('<div style="font-size:36px">🧻</div><h2>Check tag ' + esc(dg) + '</h2><p>' + 'It <b>skips ' + pl.gap + ' tag' + (pl.gap === 1 ? '' : 's') + '</b> after ' + esc(String(pl.head)) + ' — the next one on ' + (sn ? 'the ' + esc(sn) : 'that') + ' roll is <b>' + esc(String(pl.next)) + '</b>.' + '</p>' +
      (heads.length > 1 ? '<p class="muted">🧻 Rolls in use' + (sn ? ' at ' + esc(sn) : '') + ' — next tag: ' + heads.map(function (h) { return esc(String(h + 1)); }).join(' · ') + '</p>' : '') +
      '<p class="muted">Read the number on the tag itself. A mistyped or mis-scanned number ends up on someone else\'s garment later.</p><div class="row" style="justify-content:center;flex-wrap:wrap;gap:8px"><button class="go" data-act="nt-again">🔁 Scan again</button><button class="plain" data-act="nt-ok">✓ It\'s right — use ' + esc(dg) + '</button></div>');
    return true;
  }
  /* @detail @garment @log — the 🧻 box answered */
  function tagRollAnswer(np, act) {
    var v = views(), o = detOrder(v); if (!det || !o || det.orderId !== np.orderId) return;
    var at = det.draft.lines[np.i]; if (at && at.hsl && at.hsl !== np.dg && at.hsl !== np.was) np = { i: det.draft.lines.length, dg: np.dg, orderId: np.orderId };
    if (act === 'nt-again') { var l = det.draft.lines[np.i]; if (l && l.hsl === np.dg) { delete l.hsl; delete l.recalled; } if (l && l.tagOk === np.dg) delete l.tagOk; if (l && l.rollOk === np.dg) delete l.rollOk; detKeep(); if (np.via === 'fee' && l) detOpenPiece(np.i, true); else render(); setTimeout(function () { var b = document.querySelector('#det-tag, [data-dp="hsl"], #dscan'); if (b) { b.value = ''; b.focus(); } }, 0); toast('🔁 Scan the tag again'); return; }
    var pl = tagRollPlace(tagRollHeads(v, det.draft.lines.map(function (l, k) { return k === np.i ? null : l; })), np.dg), me = v.customers.filter(function (x) { return x.id === o.custId; })[0];
    rec('audit.logged', 'station', { job: 'station', type: 'HSL out of order', detail: ('Tag ' + np.dg + (pl.head != null ? ' — ' + pl.gap + ' after ' + pl.head + ' (the next was ' + pl.next + ')' : '') + ', confirmed on ' + custName(me) + '\'s ' + (o.number || 'new order')).slice(0, 600) });
    if (np.via === 'fee' && at && at.hsl === np.dg) { at.tagOk = np.dg; at.rollOk = np.dg; detKeep(); render(); toast('✓ Tag ' + np.dg + ' — new, charged'); return; }    
    detTagInto(np.i, np.dg, 'new'); var ln1 = det && det.draft.lines[np.i]; if (ln1 && ln1.hsl === np.dg) ln1.rollOk = np.dg;
  }
  /* @detail @garment @customer — whose garment this tag is when it is NOT this order's customer */
  function tagOwnerOther(v, g, o) {
    if (!g || !o || !o.custId) return null;
    var own = g.custId || tagLastOwner(v, g.hsl, o.id);
    if (!own || own === o.custId) return null;
    var gc = v.customers.filter(function (x) { return x.id === own; })[0];
    if (gc && gc.mergedInto && gc.mergedInto === o.custId) return null;
    return gc || { id: own, first: '', last: 'a customer no longer on file' };
  }
  /* @detail @garment — when a tag was first put on */
  function tagFirstAt(v, hsl) { var at = null; v.orders.forEach(function (o) { (o.lines || []).forEach(function (l) { if (String(l.hsl || '') !== hsl) return; var t = l.detailAt || o.receivedAt || 0; if (at == null || t < at) at = t; }); }); return at; }
  /* @detail @garment — the customer of the latest ticket */
  function tagLastOwner(v, hsl, notOrder) { var best = null; if (!hsl) return null; v.orders.forEach(function (x) { if (x.id === notOrder || x.voided) return; if ((x.lines || []).some(function (l) { return l.hsl === hsl; }) && (!best || (x.receivedAt || 0) > (best.receivedAt || 0))) best = x; }); return best ? best.custId : null; }
  /* @detail @scan — a 🏷️ or 🧻 question is waiting */
  function tagAskOpen() { if (!tgPick && !ntPick) return false; toast('🏷️ Answer the tag question first', true); return true; }
  /* @detail @garment @render — the 🏷️ box */
  function tagOwnerAsk(v, i, dg, g, owner, o) {
    var me = v.customers.filter(function (x) { return x.id === o.custId; })[0], last = null;
    v.orders.forEach(function (x) { if (x.id === o.id || x.voided) return; if ((x.lines || []).some(function (l) { return l.hsl === dg; }) && (!last || (x.receivedAt || 0) > (last.receivedAt || 0))) last = x; });
    var what = [g.desc, g.brand, g.color].filter(Boolean).join(' · ');
    tgPick = { i: i, dg: dg, orderId: det ? det.orderId : null, was: (det && det.draft.lines[i] && det.draft.lines[i].hsl) || '' };
    cardBox('<div style="font-size:36px">🏷️</div><h2>Tag ' + esc(dg) + ' is ' + esc(custName(owner) || 'another customer') + '\'s</h2>' +
      (what || last ? '<p>' + (what ? '<b>' + esc(what) + '</b>' : '') + (last ? (what ? ' — ' : '') + 'last on ' + esc(last.number) + (last.receivedAt ? ', ' + esc(new Date(last.receivedAt).toLocaleDateString([], { month: 'numeric', day: 'numeric' })) : '') : '') + '</p>' : '') +
      '<p>This order is <b>' + esc(custName(me) || 'this customer') + '</b>\'s.</p>' + tagOwnerRollHint(v, i, dg) + '<div class="row" style="justify-content:center;flex-wrap:wrap;gap:8px">' +
      '<button class="go" data-act="tg-again">🔁 Scan again</button><button class="plain" data-act="tg-card">📝 Update the garment card — a new garment on this tag</button><button class="plain" data-act="tg-cust">👤 Change customer — the same garment, theirs now</button></div>');
  }
  /* @detail @garment @render — on the 🏷️ box */
  function tagOwnerRollHint(v, i, dg) { var pl = tagRollPlace(tagRollHeads(v, det ? det.draft.lines.map(function (l, k) { return k === i ? null : l; }) : [], String(dg)), dg);
    if (pl.gap === 0) { var tFirst = tagFirstAt(v, String(dg)), hFirst = tagFirstAt(v, String(pl.head)); if (tFirst != null && hFirst != null && tFirst >= hFirst) return ''; }
    return pl.gap === 0 ? '<p class="muted">🧻 It is the <b>next tag on a roll</b> (after ' + esc(String(pl.head)) + ') — the old card is most likely a mis-scan: 📝 Update the garment card.</p>' : ''; }
  /* @detail @garment @log — the 🏷️ box answered */
  function tagOwnerAnswer(tp, act) {
    var v = views(), o = detOrder(v); if (!det || !o || det.orderId !== tp.orderId) return;
    var at = det.draft.lines[tp.i]; if (at && at.hsl && at.hsl !== tp.dg && at.hsl !== tp.was) tp = { i: det.draft.lines.length, dg: tp.dg, orderId: tp.orderId };
    if (act === 'tg-again') { var l = det.draft.lines[tp.i]; if (l && l.hsl === tp.dg) { delete l.hsl; delete l.recalled; } detKeep(); render(); setTimeout(function () { var b = document.querySelector('#det-tag, [data-dp="hsl"], #dscan'); if (b) { b.value = ''; b.focus(); } }, 0); toast('🔁 Scan the tag again'); return; }
    var g = garmentFor(v, tp.dg, det.orderId), owner = tagOwnerOther(v, g, o), me = v.customers.filter(function (x) { return x.id === o.custId; })[0];
    var was = (owner ? custName(owner) : 'another customer') + (g && (g.desc || g.brand) ? ' (' + [g.desc, g.brand].filter(Boolean).join(' · ') + ')' : '');
    rec('audit.logged', 'station', { job: 'station', type: act === 'tg-card' ? 'HSL garment card updated' : 'HSL customer changed',
      detail: ('Tag ' + tp.dg + ' — ' + (act === 'tg-card' ? 'was ' + was + '; now a NEW garment on ' : 'the same garment, was ' + was + '; now ') + custName(me) + '\'s ' + (o.number || 'new order')).slice(0, 600) });
    detTagInto(tp.i, tp.dg, act === 'tg-card' ? 'card' : 'cust');
  }
  /* @detail @scan @garment */
  function detTagInto(i, code, how) {
    if (!det || (!how && tagAskOpen())) return; if (det.tagNo) det.tagNo = false;   var n = Math.min(Number(i), det.draft.lines.length), dg = String(code || '').trim(), v = views(), o = detOrder(v), c = o ? v.customers.filter(function (x) { return x.id === o.custId; })[0] : null;
    if (o && !det.fresh && V2.detailedit.priceSet(o)) { toast('🔒 ' + o.number + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ' — no tag goes on it here (a new garment: 🆕 New separate order; a tag number changed: 🏷️ New tag)', true); return; }
    var g = how === 'card' ? null : garmentFor(v, dg, det.orderId), other = how ? null : tagOwnerOther(v, g, o);
    if (other) { tagOwnerAsk(v, n, dg, g, other, o); return; }
    if (!g && !how && V2.setupfee.hasFee(det.draft.lines[n]) && tagRollAsk(v, n, dg)) return;
    var ln = det.draft.lines[n] || { desc: '', baseCents: 0, upcharges: [], lineId: uid('p') }; ln.hsl = dg; delete ln.noTag;
    if (g) { var tr = V2.prefs.onTag(ln, g, ln.priceId ? V2.pricebook.item(v.pricebook, ln.priceId) : null, c, v.pricebook, { hslFree: v.pricebook.hslFree, itemOf: function (id) { return V2.pricebook.item(v.pricebook, id); }, returning: tagSeenBefore(dg, n) }); ln = tr.line; ln.recalled = dg; if (!ln.lineId) ln.lineId = uid('p');
      toast(how === 'cust' ? '👤 Tag ' + dg + ' is ' + custName(c) + '\'s now' : 'Returning garment recognized'); }
    else if (how === 'card') { delete ln.recalled; ln.newCard = true; toast('📝 Tag ' + dg + ': a new garment card for ' + custName(c) + ' — detail it as new'); }
    if (!g) ln.tagOk = dg;
    det.draft.lines[n] = ln; detKeep(); dwKit().tagIn(n, g); detOpenPiece(n);
  }
  /* @detail — the Wash & Fold bag on the Detail draft */
  function detWfIdx(v, o) { if (!det || !o || o.kind !== 'washfold') return -1; var f = wfIsLine(v, o); for (var i = 0; i < det.draft.lines.length; i++) if (f(det.draft.lines[i])) return i; return -1; }
  /* @detail @render @input */
  function detWfBox(v, o, i) {
    if (!det.fresh && V2.detailedit.priceSet(o)) return detWfSetBox(v, o, i);
    var l = det.draft.lines[i], it = l.priceId ? V2.pricebook.item(v.pricebook, l.priceId) : null, k = dxKit(v, it), rate = v.pricebook.washFoldCents != null ? v.pricebook.washFoldCents : (it ? it.cents : 0);
    return '<div class="det-wf"><div class="det-wf-h">🧺 Wash &amp; Fold — weigh the bag &amp; enter the weight</div>' +
      '<div class="row" style="align-items:center;gap:10px;flex-wrap:wrap"><input id="wfw" data-i="' + i + '" type="number" step="0.1" min="0" inputmode="decimal" autocomplete="off" value="' + esc(l.wfLbs || '') + '" placeholder="lb" class="det-wf-lb"><span style="font-size:18px">lb &nbsp;×&nbsp; ' + money(rate) + '/lb</span>' +
      '<button class="go det-wf-save" data-act="det-wfsave" data-i="' + i + '">Save weight ▶</button><span id="wfprice" class="num det-wf-price">' + (l.wfLbs > 0 ? money(l.baseCents || 0) : '—') + '</span></div>' +
      '<div class="row det-wf-or"><span style="font-weight:700">OR</span><button class="' + (l.wfLoad ? 'go' : 'plain') + '" data-act="det-wfload" data-i="' + i + '">🧺 Wash &amp; Dry — ONE LOAD · ' + k.money(k.settings.washFoldLoad) + ' flat (no weighing)</button>' + (l.wfLoad ? '<span class="pill">✓ one load · ' + money(l.baseCents || 0) + '</span>' : '') + '</div>' +
      '<label class="det-wf-note">Description / contents <span>(optional — prints on the ticket)</span><input id="wfnote" data-i="' + i + '" autocomplete="off" maxlength="200" value="' + esc(l.wfNote || '') + '" placeholder="e.g. 1 comforter + regular load · hang-dry the athletic wear"></label>' +
      '<div class="det-wf-help">No heat-seal needed — just the weight (and any notes). Then tap <b>Done detailing</b>.</div></div>';
  }
  /* @detail @render @price */
  function detWfSetBox(v, o, i) {
    var l = det.draft.lines[i], was = (o.lines || []).filter(function (x) { return x.lineId && x.lineId === l.lineId; })[0] || l;
    return '<div class="det-wf"><div class="det-wf-h">🧺 Wash &amp; Fold — ' + esc(V2.pricing.wfQty({ kind: 'washfold', lines: [was] })) + ' · ' + money(was.cents != null ? was.cents : (was.baseCents || 0)) + ' · 🔒 set</div>' +
      (was.wfNote ? '<div class="det-wf-help">' + esc(was.wfNote) + '</div>' : '') +
      '<div class="det-wf-help">' + esc(o.number) + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ' — its weight and price are set. A mistyped weight is fixed by un-racking it first (its order screen → Un-rack), then weighing it again here.</div></div>';
  }
  /* @detail @input */
  function detWfSave(i) {
    var v = views(), o = detOrder(v), n = i != null && i !== '' ? Number(i) : detWfIdx(v, o), l = det && det.draft.lines[n]; if (!l) return;
    if (o && !det.fresh && V2.detailedit.priceSet(o)) { toast('🔒 ' + o.number + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ' — its weight is set; un-rack it first to weigh it again', true); return; }
    var we = document.getElementById('wfw'), ne = document.getElementById('wfnote'), it = l.priceId ? V2.pricebook.item(v.pricebook, l.priceId) : null;
    var msg = dxKit(v, it).wfWeight(l, we ? we.value : (l.wfLbs || ''), ne ? ne.value : (l.wfNote || ''));
    if (msg) toast(msg, !(l.wfLbs > 0) && !l.wfLoad); det.mode = 'order'; det.piece = null; detKeep(); render(); detWfFocus(det.orderId);
  }
  /* @detail @input — the 🧺 box as it is typed */
  function detWfType(t) {
    var v = views(), l = det && det.draft.lines[Number(t.dataset.i)]; if (!l) return;
    var tO = det.fresh ? null : detOrder(v); if (tO && V2.detailedit.priceSet(tO)) return;
    var it = l.priceId ? V2.pricebook.item(v.pricebook, l.priceId) : null, k = dxKit(v, it);
    if (t.id === 'wfw') { if (Math.round((Number(t.value) || 0) * 10) / 10 > 0) k.wfWeight(l, t.value, l.wfNote || ''); else if (!l.wfLoad) { l.baseCents = 0; l.wfLbs = 0; l.desc = 'Wash & Fold'; }
      var pe = document.getElementById('wfprice'); if (pe) pe.textContent = l.wfLbs > 0 ? money(l.baseCents || 0) : '—'; }
    else { if (l.wfLoad) k.wfLoad(l, t.value); else if (l.wfLbs > 0) k.wfWeight(l, l.wfLbs, t.value); else { var cn = String(t.value).replace(/[<>]/g, '').slice(0, 200); if (cn.trim()) l.wfNote = cn; else delete l.wfNote; } }
    detKeep();
  }
  /* @detail @input — the cursor in the weight box */
  function detWfFocus(id) { setTimeout(function () { var w = document.getElementById('wfw'), ae = document.activeElement; if (!w || !det || det.orderId !== id || attnQ.length || keysTopBox()) return; if (ae && ae !== w && ae !== document.body && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return; try { w.focus({ preventScroll: true }); } catch (e) { w.focus(); } }, 0); }
  /* @detail @scan @render */
  function detScanBox(v, o) { if (o.kind === 'washfold' && det.draft.lines.some(wfIsLine(v, o))) return ''; if (!det.fresh && V2.detailedit.priceSet(o)) return '';     return '<div class="row" style="margin:8px 0"><input id="dscan" inputmode="numeric" autocomplete="off" placeholder="🏷️ Scan or type a heat-seal → adds &amp; opens a new piece" style="flex:1;font-size:16px;padding:11px;background:#eaf3ff;border:2px solid #1666b0;border-radius:8px;font-weight:600"></div>'; }
  /* @detail @screen */
  function detOpenPiece(i, editAll) {
    if (!det) return; var n = Number(i), l = det.draft.lines[n], moved = det.piece !== n; det.piece = n; det.pending = null; if (!l && moved) { det.sv = ''; det.q = ''; }
    det.mode = l && l.priceId ? 'piece' : 'pick'; if (editAll) dwKit().openAll(n);
    render(); window.scrollTo(0, 0); setTimeout(function () { dwKit().focus(); }, 0);
  }
  /* @detail */
  function detToOrder() { if (!det) return; det.mode = 'order'; det.piece = null; det.pending = null; detKeep(); render(); window.scrollTo(0, 0); }
  /* @detail @render — the red required mark on Color and Pattern, never on a Wash & Fold or no-tag piece */
  function deReq(l, wf, how) { return (wf || l.noTag) ? '' : ' <span class="bad">*</span> <span class="muted">— required · ' + esc(how) + '</span>'; }
  /* @detail @render — the shop's Color and Pattern chips under a piece */
  function deChipsHtml(v, l, wf) { if (wf || !det) return ''; var ch = deKit(v).chips(det.orderId, det.piece, l); return '<div class="chips" style="margin-top:8px"><b style="margin-right:6px">Colors</b>' + ch.colorChips + '</div><div class="chips" style="margin-top:6px"><b style="margin-right:6px">Patterns</b>' + ch.patternChips + '</div>'; }
  /* @detail @input */
  window.dlToggleColor = function (oid, i, c) { var l = det && det.orderId === oid && det.draft.lines[i]; if (l) descPin(l); if (l) deKit().toggleColor(l, oid, i, c); };
  /* @detail @input */
  window.dlSet = function (field, oid, i, val) { var l = det && det.orderId === oid && det.draft.lines[i]; if (l && field === 'pattern') descPin(l); if (l && field === 'pattern') deKit().setPattern(l, oid, i, val); };
  /* @detail @input */
  function descPin(l) { if (!l || l.descWords != null) return; var bk = views().pricebook, pit = l.priceId ? V2.pricebook.item(bk, l.priceId) : null; V2.prefs.pinWords(l, V2.prefs.descWords(l, pit, bk), !!(pit && pit.askPrice)); }
  /* @assemble @detail @render — makes a piece row on Assemble a tap-door into its detail, only while the order can still be re-detailed */
  function deAsmRow(o, i) { return V2.detailedit.canEdit(o) ? ' class="clickable" data-act="det-open" data-look="1" data-id="' + esc(o.id) + '" data-i="' + i + '" title="Tap to see or fix how this piece was detailed"' : ''; }
  /* @detail @garment — a piece's name on screen */
  function pieceName(l, book) { var it = l.priceId ? V2.pricebook.item(book, l.priceId) : null; return (l.desc && l.desc !== 'Piece' && !(it && l.desc === it.name)) ? l.desc : ((it && ((it.askPrice && V2.prefs.typedName(l, it)) || it.name)) || l.desc || 'Piece'); }
  /* @detail @garment — a piece's title on Detail */
  function pieceTitle(l, book) { var it = l.priceId ? V2.pricebook.item(book, l.priceId) : null, nm = it ? (it.askPrice && V2.prefs.typedName(l, it)) || it.name : '', d = (l.desc && l.desc !== 'Piece' && l.desc !== nm && !(it && l.desc === it.name)) ? l.desc : ''; return nm ? (d ? nm + ' — ' + d : nm) : (d || 'Piece'); }
  /* @detail @screen — the big running count at the TOP of every Detail screen */
  function detTally(o) { if (!o || !det) return ''; var ls = det.draft.lines || [], done = ls.filter(function (l) { return l.priceId || l.wfLbs > 0 || l.wfLoad; }).length, want = o.pieces || 0;
    if (want && ((o.splitTo || []).length || (o.childOrders || []).length)) want = Math.max(0, want - views().orders.reduce(function (t, x) { return t + (x.voided ? 0 : (x.splitFrom === o.number ? (x.pieces || 0) : 0) + ((o.childOrders || []).indexOf(x.id) >= 0 ? (x.lines || []).length : 0)); }, 0));
    if (o.kind === 'washfold') { var wq = V2.pricing.wfQty({ kind: 'washfold', lines: ls }), wl = ls.filter(V2.pricing.wfLine), wOk = wl.length && wl.every(function (l) { return l.wfLbs > 0 || l.wfLoad; }), wc = 0, gp = V2.pricing.wfPieces({ lines: ls });
      if (wOk) { var wp = V2.pricing.priceOrder({ lines: wl, orderUpcharges: [] }, 0); wc = wp.lineCents.reduce(function (a, b) { return a + b; }, 0); }
      return '<div class="det-tally' + (wOk ? ' ok' : '') + '"><span class="num">' + esc(wq) + '</span>' + (wOk ? ' · <span class="num">' + money(wc) + '</span>' : ' <span class="det-tally-sub">— type its weight below, or tap ONE LOAD</span>') + (gp ? ' <span class="det-tally-sub">· ' + gp + ' piece' + (gp !== 1 ? 's' : '') + ' with it</span>' : '') + '</div>'; }
    if (!want) return ls.length ? '<div class="det-tally">' + done + ' detailed <span class="det-tally-sub">· an uncounted bag</span></div>' : '';
    var cls = done === want ? ' ok' : done > want ? ' over' : '';
    return '<div class="det-tally' + cls + '"><span class="num">' + done + ' / ' + want + '</span> detailed' + (done === want ? ' ✓' : done > want ? ' <span class="det-tally-sub">— ' + (done - want) + ' more than taken in</span>' : ' <span class="det-tally-sub">— ' + (want - done) + ' to go</span>') + '</div>'; }
  /* @detail @customer */
  function detStaffNotes(v, o) { if (!o) return ''; var h = ''; try { h = intakeKit(v).notesFor(o.custId, [o.id]); } catch (e) { h = ''; } return h ? '<div class="v1rep det-notes">' + h + '</div>' : ''; }
  /* @customer @render — the customer's name as a button */
  function custNameLink(c) { if (!c) return ''; return '<span class="cust-name" role="button" tabindex="0" data-act="cf-edit" data-id="' + esc(c.id) + '" title="Edit ' + esc(custName(c)) + '\'s info">' + esc(custName(c)) + ' <span class="cust-edit-ic" aria-hidden="true">✎</span></span>'; }
  /* @customer @render — the standing preferences under a name */
  function custPrefsLine(c) {
    if (!c) return ''; var p = c.prefs || {};
    return '<div class="cust-prefs">Starch: <b>' + esc(V2.prefs.starchLabel(c)) + '</b> · Pants: <b>' + esc(p.pants || '—') + '</b> · Spotting: <b>' + esc(p.spotting || '—') + '</b>' + (V2.prefs.shirtPrefOf(c) ? ' · Shirts: <b>' + esc(V2.prefs.shirtPrefOf(c)) + '</b>' : '') + (V2.prefs.jeansPrefOf(c) === 'No crease' ? ' · Pants crease: <b>' + 'No crease — flat press' + '</b>' : '') + '</div>';
  }
  /* @detail @customer — the customer's standing preferences at Detail's piece screens */
  function prefBanner(c) {
    if (!c) return '';
    return '<div class="card note cust-banner" style="font-size:15px"><b>' + custNameLink(c) + '</b>' + custPrefsLine(c) + '</div>';
  }
  var attnQ = [], detRemAck = {};
  /* @assemble @detail @customer — one reminder queued to be read */
  function attnPush(x) { if (!x || !x.list || !x.list.length) return false; attnQ.push(x); attnShow(); return true; }
/* @detail @price @order — detailing: warnings about a customer, redo at no charge, discounts, the ticket panel (src/app/24-detail-warnings.js) */
  /* @assemble @detail @screen */
  function attnShow() {
    var x = attnQ[0]; if (!x || document.getElementById(x.okId)) return; var fb = document.getElementById('formbox'); if (fb && fb.innerHTML) return;
    window.__v1modal('<div style="text-align:center"><div style="font-size:42px">⭐</div><h2 style="margin:.2em 0;color:#b5302a">SPECIAL ATTENTION</h2><p class="muted" style="margin:0 0 8px">' + esc(x.number) + ' · ' + esc(x.name) + ' — ' + esc(x.sub) + '</p><div style="background:#fff4e0;border:2px solid #e8a13a;border-radius:10px;padding:14px;margin:6px 0 14px;text-align:left;font-size:17px;line-height:1.5">' + x.list.map(function (t) { return '<b>' + esc(t) + '</b>'; }).join('<br>') + '</div><button class="go" style="font-size:18px;padding:12px 28px" id="' + esc(x.okId) + '">✓ Got it</button></div>');
    var ok = document.getElementById(x.okId); if (ok) ok.onclick = attnAck;
    try { var ae = document.activeElement; if (ae && ae.blur && ae !== document.body) ae.blur(); } catch (e) {}
  }
  /* @assemble @detail — ✓ Got it, by a click only */
  function attnAck() { var x = attnQ.shift(); window.closeModal(); if (x && x.ack) x.ack(); if (attnQ.length) { attnShow(); return; } var f = x && x.focus ? document.getElementById(x.focus) : null; if (f) { try { f.focus(); } catch (e) {} } }
  /* @assemble @detail @scan — refuses a scan or a save while a reminder waits */
  function attnHold() { if (!attnQ.length) return false; attnShow(); toast('⭐ Read the special-attention reminder first — tap ✓ Got it', true); return true; }
  /* @keyboard @scan */
  function attnKey(ev) { var x = attnQ[0]; if (!x || !document.getElementById(x.okId)) return; if (ev.key === 'Enter' || ev.key === 'F12' || ev.key === 'Escape' || ev.keyCode === 13 || ev.keyCode === 123) { ev.preventDefault(); ev.stopPropagation(); if (ev.stopImmediatePropagation) ev.stopImmediatePropagation(); } }
  window.addEventListener('keydown', attnKey, true);
  /* @assemble — the bag just made */
  function asmAttnPush(parent, p2, c, seen) { var left = p2 && p2.status !== 'split' ? garments(p2).length : 0;
    attnPush({ list: V2.prefs.attention(c, seen, 'bag'), number: parent.number, name: custName(c), sub: left ? 'a bag just closed · ' + left + ' piece(s) still coming' : 'bagged, ready to go out', okId: 'asmDoneOk', focus: 'asmscan' }); }
  /* @detail — before detailing starts, once per order per session */
  function detAttnGate(o, c) { if (!det || !o || detRemAck[det.orderId]) return; var id = det.orderId; detRemAck[id] = 1;
    if (!attnPush({ list: det.attn || [], number: o.number || 'new order', name: custName(c), sub: 'before you start detailing', okId: 'dtRemOk', ack: function () { if (det && det.orderId === id) { det.attnAck = true; render(); setTimeout(function () { if (det && det.orderId === id) { if (det.mode === 'order') dwKit().refocus(); else dwKit().focus(); } }, 0); } } })) det.attnAck = true; }
  /* @garment @detail — the shop's record of a tag */
  function garmentFor(v, hsl, notOrder) {
    var g = V2.garments.of(v.garments, hsl); if (g) return g;
    var best = null; v.orders.forEach(function (o) { if (o.id === notOrder) return; (o.lines || []).forEach(function (l) { if (l.hsl === hsl && l.priceId && (!best || (o.receivedAt || 0) > best.at)) best = { at: o.receivedAt || 0, g: V2.prefs.garmentOf(l, v.pricebook, o.custId) }; }); });
    return best ? best.g : null;
  }
  /* @detail @price — the setup-fee kit on the open Detail order */
  function sfKit(v) { var o = detOrder(v); return V2.setupfee.kitFor(v, { orderId: det ? det.orderId : null, number: (o && o.number) || '', custId: o && o.custId, draft: det ? det.draft.lines : [] }); }
  /* @detail @price @archive */
  function hslFeeElsewhere(hsl) { var p = sfKit(withAll(views())).paid(hsl, det.piece); return p ? (p.on || 'an earlier ticket') : null; }
  /* @detail @price @garment — has this tag been on another ticket, or already paid its one-time HSL setup fee? A returning garment loses the fee and cannot be charged it again */
  function tagSeenBefore(hsl, piece) { try { var v0 = views(); return !!(sfKit(v0).paid(hsl, piece) || sfKit(withAll(v0)).paid(hsl, piece)); }      catch (e) { toast('Could not check the tag\'s earlier visits: ' + e.message, true); return false; } }
  /* @detail @screen @customer — the Detail tab */
  function renderDetail() {
    var v = views();
    if (!det) { renderDetailList(v); return; }
    var o = detOrder(v); if (!o) { det = null; renderDetailList(v); return; }
    if (det.look && !det.fresh && JSON.stringify([det.draft.lines, det.draft.orderUpcharges]) === det.open && resvHeldBy()) { var gp = det.mode === 'piece' && det.cardView === det.piece ? det.piece : null, gl = gp != null ? det.draft.lines[gp] : null; det = null; if (op && op.tab === tab) op.tab = 'customers'; tab = 'customers'; pick.cust = o.custId; pick.order = o.id; pick.card = gl ? { order: o.id, line: gl.lineId || null, i: gp, hsl: gl.hsl || '' } : null; renderCustomers(); return; }
    if (!v.pricebook.items.length) { main('<div class="card"><h2 class="warn">The price book has not reached this tablet yet</h2><p>It arrives with the next sync. Nothing is lost; come back in a minute.</p><button class="plain" data-act="det-close">Back</button></div>'); return; }
    if (det.mode === 'pick') renderPicker(v, o); else if (det.mode === 'piece') renderPiece(v, o); else renderDetailOrder(v, o);
  }
  /* @detail @screen — this store's orders waiting to be detailed, detailed but not ready, and in progress to re-detail */
  function renderDetailList(v) {
    var st = store(), open = v.orders.filter(function (o) { return !o.voided && o.store === st && (o.status === 'received' || o.status === 'detailed'); })
      .sort(function (a, b) { return (a.receivedAt || 0) - (b.receivedAt || 0); });
    var cust = {}; v.customers.forEach(function (c) { cust[c.id] = c; });
    var row = function (o) { return '<div class="item" data-act="det-open" data-id="' + esc(o.id) + '"><span><b class="num">' + esc(o.number) + '</b> <span class="pill ' + o.status + '">' + esc(statusWord(o)) + '</span> ' + esc(custName(cust[o.custId])) + ' <span class="muted">' + (o.kind === 'washfold' ? esc(V2.pricing.wfQty(o, 'pc')) : o.pieces + ' pc') + (o.promise ? ' · promised ' + esc(V2.usdates.usDay(o.promise)) : '') + '</span></span><span class="num">' + (o.total ? money(o.total) : '') + '</span></div>'; };
    var todo = open.filter(function (o) { return o.status === 'received'; }), done = open.filter(function (o) { return o.status === 'detailed'; }).slice(-30).reverse();
    var redo = v.orders.filter(function (o) { return o.store === st && o.status === 'inprocess' && V2.detailedit.canEdit(o); }).sort(function (a, b) { return (b.receivedAt || 0) - (a.receivedAt || 0); }).slice(0, 30);
    main(intakeDetailPick(v) + '<div class="card"><h2>To detail at ' + esc(storeName(st)) + '</h2>' + (todo.length ? '<div class="list">' + todo.map(row).join('') + '</div>' : '<p class="muted">Nothing is waiting to be detailed here.</p>') + '</div>' +
      (done.length ? '<div class="card"><h2>Detailed, not ready yet</h2><div class="list">' + done.map(row).join('') + '</div></div>' : '') +
      (redo.length ? '<div class="card"><h2>✏️ Orders in progress — re-detail</h2><div class="list">' + redo.map(row).join('') + '</div></div>' : ''));
    intakeDetailPickWire();
  }
  /* @detail @price @render — an upcharge chip's words */
  function upLabel(u, applied) {
    if (u.basis === 'stack') return esc(u.name) + ' +' + money(u.cents) + (applied ? ' ×' + (applied.qty || 1) : ' (×' + (u.maxStack || 4) + ' max)');
    if (u.basis === 'manual') return esc(u.name) + ' ✎' + (applied ? ' ' + money(applied.cents) : '');
    if (u.basis === 'percent') return esc(u.name) + ' ' + u.percent + '%';
    return esc(u.name) + (u.cents ? ' ' + money(u.cents) : '');
  }
  /* @detail @price @render — the amount-and-reason box for a charge that asks its price */
  function pendingForm(u) {
    var p = det.pending, isOrder = p.kind === 'order';
    return '<div class="note" style="margin-top:10px"><b>' + esc(u.name) + '</b> — ' + (isOrder ? 'a charge on the whole order' : 'a charge on this piece') + ' that prints on the ticket.' +
      '<div class="row" style="margin-top:8px">' + (isOrder ? '<label>In<select data-dm="unit"><option value="$"' + (p.unit !== '%' ? ' selected' : '') + '>$ dollars</option><option value="%"' + (p.unit === '%' ? ' selected' : '') + '>% of the pieces</option></select></label>' : '') +
      '<label>Amount<input data-dm="amount" inputmode="decimal" autocomplete="off" value="' + esc(p.amount || '') + '" style="width:120px" placeholder="0.00"></label>' +
      '<label style="flex:1">Reason (prints on the ticket)<input data-dm="reason" autocomplete="off" value="' + esc(p.reason || '') + '" placeholder="e.g. hem · oversized"></label>' +
      '<button class="go" data-act="det-pend-ok">Add charge</button><button class="plain" data-act="det-pend-cancel">Cancel</button></div>' +
      (isOrder ? '<p class="muted" style="margin:8px 0 0;font-size:13px">This adds a charge. A discount has its own card below — it needs the owner.</p>' : '') + '</div>';
  }
  /* @detail @price — the discounts the order holds now in its facts, never a draft's */
  function discountsNow(o) { return V2.pricing.draftFromOrder(o).orderUpcharges.filter(isDisc); }
  /* @detail @price @owner */
  function redoAllFresh(emp, why) {
    var fr = det && det.fresh; if (!fr) return;
    var who = { reason: String(why || 'Redo').slice(0, 200), by: String(emp.name || '—').slice(0, 80), byId: emp.id };
    det.redoAsk = null;
    if (V2.staff.isOwner(emp)) { fr.redoAll = who; delete fr.redoReq; V2.detailedit.redoAllApply(det.draft, who); detKeep(); toast('🔁 Redo — every piece on this ticket is no charge — ' + who.by + '. It is recorded on the ticket when you save it'); render(); return; }
    fr.redoReq = who; detKeep(); toast('🔁 Redo request — it goes to the owner when you save this ticket'); render();
  }
  /* @detail @render @owner */
  function redoAllChip(o) { var r = o.redoReq; if (r && r.status === 'pending') return ' <span class="warn">🔁 A Redo (no charge) asked by ' + esc(r.by) + ' is waiting on the owner</span>'; return '<button class="chip' + (det.redoAsk === o.id ? ' on' : '') + '" data-act="det-redoall" data-id="' + esc(o.id) + '">🔁 Redo — no charge</button>'; }
  /* @detail @render @owner */
  function redoAllAsk(o) { if (det.redoAsk !== o.id) return ''; return '<div class="card note" style="margin-top:8px"><b>🔁 Redo — the whole order, no charge</b><p class="muted" style="margin:4px 0 8px">Every piece on ' + esc(o.number) + ' and every order charge (Rush, decontamination, a manual charge, a discount) comes off — the ticket is $0.00. The owner’s PIN does it now; anyone else’s sends the owner a request, approved from any station.</p>' +
    '<div class="row" style="gap:8px;align-items:flex-end"><label style="flex:1">Why? (the owner sees it)<input id="det-redowhy" autocomplete="off" maxlength="200" placeholder="e.g. the spot came back · pressed wrong"></label><button class="go" data-act="det-redoall-go" data-id="' + esc(o.id) + '">🔁 Make it a Redo</button><button class="plain" data-act="det-redoall-x">Cancel</button></div></div>'; }
  /* @detail @render @owner */
  function redoAllLine(o) { var ra = o.redoAll; return '<span class="good">🔁 Redo — the whole order is no charge · approved by ' + esc(ra.by || 'the owner') + (ra.askedBy ? ' (asked by ' + esc(ra.askedBy) + ')' : '') + (ra.reason ? ' · ' + esc(ra.reason) : '') + '</span> <button class="plain" data-act="det-redoall-off" data-id="' + esc(o.id) + '">↩ Charge it again</button>'; }
  /* @detail @price */
  function syncRedoAll(draft, o) { if (!o || !o.redoAll) return; V2.detailedit.redoAllApply(draft, o.redoAll); if (det && det.draft === draft) det.base = V2.detailedit.baseRepriced(det.base, o);   }
  /* @detail @price — puts the order's recorded discounts on the draft, so a detail kept on the tablet never saves over an approved discount */
  function syncDiscounts(draft, o) { draft.orderUpcharges = draft.orderUpcharges.filter(function (u) { return !isDisc(u); }).concat(discountsNow(o)); }
  /* @detail @price @owner — the Discount card */
  function discountCard(o) {
    var r = o.discountReq, waiting = r && r.status === 'pending';
    return '<div class="card"><h2>Discount</h2>' + (waiting ? '<p class="warn" style="margin:0 0 10px">A discount request (' + esc(V2.discountvoid.discountLabel(r, dollars)) + ', asked by ' + esc(r.by) + ') is waiting on the owner.</p>' : '') +
      '<div class="row"><label>Amount<input id="disc-amt" inputmode="decimal" autocomplete="off" placeholder="0.00" style="width:110px"></label><label>In<select id="disc-unit"><option value="$">$ off</option><option value="%">% off the pieces</option></select></label>' +
      '<label style="flex:1">Reason (prints on the ticket)<input id="disc-why" autocomplete="off" placeholder="e.g. loyalty · price match"></label><button class="go" data-act="det-disc">Give a discount</button></div>' +
      '<p class="muted" style="margin:8px 0 0;font-size:13px">The owner\'s PIN applies it now. Anyone else: your PIN sends the owner a request, approved from any station. Never more than the order.</p></div>';
  }
  /* @detail @price */
  function altBox(o) {
    if (!o.alterations) return ''; var ac = V2.detailextras.alterationsCents(det.draft);
    return '<div class="card note"><b>✂ Alterations order</b> — enter the price for the alteration work:<div class="row" style="margin-top:6px;align-items:center;gap:8px"><b style="font-size:18px">$</b>' +
      '<input id="altprice" type="number" min="0" max="1000" step="0.25" value="' + (ac ? (ac / 100).toFixed(2) : '') + '" placeholder="0.00" style="width:120px;font-size:16px"><button class="go" data-act="det-alt">Save price</button>' +
      (ac > 0 ? '<span class="pill">set ' + money(ac) + '</span>' : '') + '</div><p class="muted" style="margin:4px 0 0">Shows on the ticket &amp; the Alterations report. Kept with the detail — Save the detail to record it.</p>' +
      '<div class="row" style="margin-top:6px"><button class="plain" data-act="det-alt-off">✕ Not alterations — take the mark off</button></div></div>';
  }
  /* @detail @order @render */
  function detOrderPanel(v, o) {
    var st = o.voided ? 'voided' : o.status, sp = spotPieces(o).length;
    return '<div class="card ov det-ov" style="margin-top:12px"><div class="ov-head"><div><h3 style="margin:0 0 4px">🧾 ' + esc(o.number) + ' — the order</h3>' +
      (o.where ? '<div class="muted">📍 ' + esc(o.where) + (o.whereNote ? ' — ' + esc(o.whereNote) : '') + '</div>' : '') +
      (sp ? '<div class="warn">🧴 ' + sp + ' piece' + (sp === 1 ? '' : 's') + ' at spotting — back when scanned onto a bay at Assembly</div>' : '') + ovStoreHtml(o, v, false) +
      '</div><div class="ov-right"><span class="pill ' + st + '">' + esc(statusWord(o)) + '</span><div class="ov-total num">' + money(o.total || 0) + '</div><div class="muted" style="font-size:12px">' + esc(ovPayTxt(o, v)) + '</div></div></div>' +
      ovStagesHtml(o) + ovDoorsHtml(o, v) + orderBlock(o, v, true) + ovHistoryHtml(o, v) + '</div>';
  }
  /* @detail @order — the order's doors that move its pieces or its stage */
  function detDoorMoves(act, form) { return form ? ['ticketfix', 'splitoff', 'movestore', 'unasm', 'btp', 'ready', 'void'].indexOf(form) >= 0 : ['ov-alter', 'ov-altback', 'ov-markready', 'ov-inhands', 'ov-unrack', 'ov-cust-to'].indexOf(act) >= 0; }
  /* @detail @order */
  function detDoorWait() { var un = function (d) { return JSON.stringify([(d[0] || []).filter(function (l) { return !(l && l.wfLbs === 0 && !l.wfLoad); }), d[1]]); };
    if (tab !== 'detail' || !det || det.fresh || un([det.draft.lines, det.draft.orderUpcharges]) === un(JSON.parse(det.open || '[[],[]]'))) return false;
    toast('💾 Save the pieces first (Done detailing ▶), or tap Discard my changes — then try that again', true); return true; }
  /* @detail @nav */
  function detLeaveTo(t) { if (det && !detSaveOnLeave()) return false; if (det) { intakeDraftLeave(); detKeep(); det = null; } if (op && op.tab === tab) op.tab = t; tab = t; return true; }
  /* @detail @order */
  function detFollow(v, o) {
    if (!det || det.fresh || det.orderId !== o.id || JSON.stringify([det.draft.lines, det.draft.orderUpcharges]) !== det.open || V2.detailedit.draftBase(o) === det.base) return;
    det.draft = V2.detailedit.garmentDraft(draftFromOrder(o), o, v.garments); detCarryRush(v, o); det.open = JSON.stringify([det.draft.lines, det.draft.orderUpcharges]); det.base = V2.detailedit.draftBase(o);
  }
  /* @detail @price */
  function detCarryRush(v, o) {
    var c0 = v.customers.filter(function (x) { return x.id === o.custId; })[0];
    if (o.status !== 'received' || !o.rush || (o.adjustments || []).length || (c0 && c0.noRushCharge) || det.draft.orderUpcharges.some(function (u) { return u.name === 'Rush'; })) return;
    var ru = (v.pricebook.upcharges || []).filter(function (u) { return u.level === 'order' && u.name === 'Rush' && !u.retired; })[0];
    if (ru) { var tr = V2.pricing.toggleOrderCharge(det.draft.orderUpcharges, ru, { book: v.pricebook }); if (tr.orderUpcharges) det.draft.orderUpcharges = tr.orderUpcharges; }
  }
  /* @detail — a draft as text for comparing */
  function detSame(a, b) { var t = function (s) { var x = null; try { x = typeof s === 'string' ? JSON.parse(s) : s; } catch (e) { return String(s); } if (!Array.isArray(x)) return String(s);
    return JSON.stringify([x[0], (x[1] || []).map(function (u) { var o = {}; Object.keys(u || {}).sort().forEach(function (k) { if (!(k === 'reason' && u.reason === u.name)) o[k] = u[k]; }); return o; })]); };
    return t(a) === t(b); }
  /* @detail @order @render */
  function detFlagHtml(o, l) {
    var ti = -1; if (det && !det.fresh && !o.voided && l && l.lineId) (o.lines || []).forEach(function (x, k) { if (x && x.lineId === l.lineId) ti = k; });
    var t = ti >= 0 ? o.lines[ti] : null, at = o.id + ':' + ti; if (!t) return ['', ''];
    return [t.issue ? '<br><span class="bad">⚠️ ' + esc(t.issue.note || t.issue) + '</span>' + (t.issue.by ? ' <span class="muted">— flagged by ' + esc(t.issue.by) + '</span>' : '') + ' <button class="plain" data-act="ov-flagclear" data-id="' + esc(o.id) + '" data-i="' + ti + '">✓ Clear</button>' : ovFlag !== at ? ' <button class="plain" data-act="ov-flag" data-id="' + esc(o.id) + '" data-i="' + ti + '">⚠️ Flag</button>' : '',
      ovFlag === at ? '<form data-form="pieceflag" data-id="' + esc(o.id) + '" data-i="' + ti + '" class="row" style="margin-top:6px"><label style="flex:1">What\'s the issue on Piece ' + (ti + 1) + '? <span class="muted">(any employee can add this — a manager clears it)</span><input name="note" required autocomplete="off" placeholder="e.g. Customer says the button was already broken at drop-off"></label><button class="danger">⚠️ Flag this piece</button><button type="button" class="plain" data-act="ov-flag" data-id="" data-i="">Cancel</button></form>' : ''];
  }
  /* @detail @order */
  function detIssueFollow(oid, lid) {
    if (!det || det.fresh || det.orderId !== oid || !lid) return; var o = orderById(views(), oid), t = o ? (o.lines || []).filter(function (x) { return x.lineId === lid; })[0] : null; if (!t) return;
    var was = null; try { was = JSON.parse(det.open || 'null'); } catch (e) { was = null; } var at = function (lines) { return (lines || []).filter(function (l) { return l && l.lineId === lid; })[0] || null; };
    var put = function (l) { if (t.issue) l.issue = JSON.parse(JSON.stringify(t.issue)); else delete l.issue; }, wl = was && at(was[0]), dl = at(det.draft.lines);
    if (dl && JSON.stringify(dl.issue || null) === JSON.stringify((wl && wl.issue) || null)) put(dl); if (wl) { put(wl); det.open = JSON.stringify(was); } detKeep();
  }
  /* @detail @garment @render — the piece form's issue box */
  function detIssueBox(o, l, wiz) {
    if (det.fresh || !V2.detailedit.priceSet(o)) return '<div class="row" style="margin-top:12px"><label style="flex:1">Flag an issue on this piece (the presser and the assembler see it)<input data-dp="issue" autocomplete="off" value="' + esc((l.issue && l.issue.note) || '') + '" placeholder="e.g. tear at the hem, missing button"></label>' + (!wiz && l.issue ? '<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-dp="issueDone"' + (l.issue.done ? ' checked' : '') + '> resolved</label>' : '') + '</div>';
    var ti = -1; (o.lines || []).forEach(function (x, k) { if (x && l.lineId && x.lineId === l.lineId) ti = k; }); var t = ti >= 0 ? o.lines[ti] : null;
    return '<div class="row" style="margin-top:12px;align-items:center;gap:8px;flex-wrap:wrap">' + (t && t.issue ? '<span class="bad">⚠️ ' + esc(t.issue.note || t.issue) + '</span>' + (t.issue.by ? ' <span class="muted">— flagged by ' + esc(t.issue.by) + '</span>' : '') + ' <button class="plain" data-act="ov-flagclear" data-id="' + esc(o.id) + '" data-i="' + ti + '">✓ Clear</button>'
      : '<span class="muted">🔒 ' + esc(o.number) + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ': an issue on this piece is flagged on the order, under your name — a manager clears it.</span>' + (t ? ' <button class="plain" data-act="det-flag" data-id="' + esc(o.id) + '" data-i="' + ti + '">⚠️ Flag this piece</button>' : '')) + '</div>';
  }
/* @detail @screen @price — detailing: the screen of one ticket and of one piece (src/app/25-detail-screen.js) */
  /* @detail @screen — the order on Detail */
  function renderDetailOrder(v, o) {
    detFollow(v, o);
    syncDiscounts(det.draft, o); if (typeof syncRedoAll === 'function') syncRedoAll(det.draft, o);
    var rate = taxRate(v, o.store), book = v.pricebook, lines = det.draft.lines;
    var pr = (rate != null && !det.draft.comp && V2.pricing.wasCut(o)) ? V2.pricing.repriceKeep(o, det.draft, rate).priced : V2.pricing.priceOrder(det.draft, rate == null ? 0 : rate);
    var c = v.customers.filter(function (x) { return x.id === o.custId; })[0];
    var wfAt = o.kind === 'washfold' ? detWfIdx(v, o) : -1;
    var setP = !det.fresh && V2.detailedit.priceSet(o);
    var setC = {}; if (setP) (o.lines || []).forEach(function (x) { if (x.lineId) setC[x.lineId] = x.cents; });
    var rows = lines.map(function (l, i) {
      var fl = detFlagHtml(o, l);
      if (wfAt >= 0 && wfIsLine(v, o)(l)) return '<div class="list-item det-pc"' + (setP ? '' : ' data-act="det-wffocus" data-i="' + i + '" title="Tap to weigh the bag"') + '><div style="flex:1"><span class="chip">🧺 W&amp;F — no seal</span> <b>' + esc(V2.pricing.wfQty({ kind: 'washfold', lines: [l] })) + '</b>' + (l.wfLbs > 0 || l.wfLoad ? ' · <b class="num">' + money(setP && l.lineId && setC[l.lineId] != null ? setC[l.lineId] : pr.lineCents[i]) + '</b>' : '') + (l.wfNote ? '<br><span class="muted">' + esc(l.wfNote) + '</span>' : '') + fl[0] + '</div>' +
        (setP ? '' : '<div style="white-space:nowrap"><button class="go" data-act="det-wffocus" data-i="' + i + '">Weigh ▶</button> <button class="danger" data-act="det-remove" data-i="' + i + '">Remove</button></div>') + '</div>' + fl[1];
      var ups = (l.upcharges || []).map(function (u) { return '<span class="chip up">' + esc(u.name) + (u.qty ? ' ×' + u.qty : '') + ' ' + money(l.redo === true ? 0 : u.cents) + '</span>'; }).join('');
      var tag = (l.hsl ? '<span class="chip">🏷️ ' + esc(l.hsl) + '</span>' : '<span class="chip">📦 no-tag</span>') + (l.redo === true ? ' <span class="chip on det-redo-chip" title="' + esc(l.redoWhy || 'Redo') + '">🔁 REDO — no charge</span>' : '');
      var about = [esc(l.brand || ''), esc(l.color || ''), esc(l.pattern || '')].filter(Boolean).join(' · ') + (l.redo === true && l.redoWhy ? (l.brand || l.color || l.pattern ? ' · ' : '') + '🔁 ' + esc(l.redoWhy) : '');
      var svc = l.service || ((l.priceId && V2.pricebook.item(book, l.priceId)) || {}).service || '';
      return '<div class="list-item det-pc" data-act="' + (l.priceId ? 'det-card' : 'det-edit') + '" data-i="' + i + '" title="Tap to see this garment\'s card"><div style="flex:1"><b>Piece ' + (i + 1) + '</b> ' + tag + (spotChip(o, l) || (l.toSpot ? ' <span class="pill inprocess">🧴 to spotting when saved</span>' : '')) + (det.fresh || (l.toSpot && !spotChip(o, l)) ? '' : spotBtn(o, l, i)) + ' <b>' + esc(pieceTitle(l, book)) + '</b>' + (svc ? ' <span class="muted">' + esc(svc) + '</span>' : '')     + ' · <b class="num">' + money(setP && l.lineId && setC[l.lineId] != null ? setC[l.lineId] : pr.lineCents[i]) + '</b>' + (about ? '<br><span class="muted">' + about + '</span>' : '') + (l.note ? '<br>📝 ' + esc(l.note) : '')   + (ups ? '<br>' + ups : '') + fl[0] + '</div>' +
        '<div style="white-space:nowrap"><button class="go" data-act="det-edit" data-i="' + i + '">Edit ▶</button>' + (setP ? '' : ' <button class="danger" data-act="det-remove" data-i="' + i + '">Remove</button>') + '</div></div>' + fl[1];
    }).reverse().join('');
    var offered = V2.pricing.offeredForOrder(book);
    var chips = offered.map(function (u) { var on = det.draft.orderUpcharges.some(function (x) { return V2.pricing.orderUpSame(x, u, book); });     return '<button class="chip' + (on ? ' on' : '') + '" data-act="det-oc" data-up="' + esc(u.upId) + '">' + upLabel(u) + '</button>'; }).join('');
    var applied = det.draft.orderUpcharges.map(function (u, i) { return '<tr><td>' + esc(u.name) + (u.basis === 'percent' ? ' <span class="muted">' + u.percent + '% of the pieces</span>' : '') + (u.reason && u.reason !== u.name ? ' <span class="muted">· ' + esc(u.reason) + '</span>' : '') + '</td><td class="num">' + money(pr.adjCents[i]) + '</td><td>' + (setP && !isDisc(u) ? '<span class="muted">🔒 set</span>' : '<button class="plain" data-act="det-oc-del" data-i="' + i + '">Remove</button>') + '</td></tr>'; }).join('');
    var pendUp = det.pending && det.pending.kind === 'order' ? book.upcharges.filter(function (u) { return u.upId === det.pending.upId; })[0] : null;
    var piecesSub = pr.lineCents.reduce(function (a, b) { return a + b; }, 0), chargeSub = pr.adjCents.reduce(function (a, b) { return a + b; }, 0);
    var rems = (o.reminders || []).map(function (r) { return tfixRem(o, r, ''); }).join('') +
      (det.newRem || []).map(function (t, ti) { return '<div class="item"><span>' + esc(t) + ' <span class="muted">(saved with the detail)</span></span><button type="button" class="plain" data-act="tf-rem-new" data-i="' + ti + '" title="Take this reminder off before it is saved">✕</button></div>'; }).join('');
    main(detStaffNotes(v, o) + detTally(o) + '<div class="row between det-bar"><button class="plain" data-act="det-close">← Back (your work is kept)</button><h2 style="margin:0">👕 Detail · <span class="num">' + esc(o.number || 'new order') + '</span></h2><span class="det-bar-pad"></span></div>' +
      (setP ? '<div class="card note det-set"><b>🔒 ' + esc(o.number) + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ' — its total ' + money(o.total || 0) + ' is set.</b> ' + (o.status === 'ready' ? 'A change to a piece goes on that garment’s card for its next visit; if it moves the price, 💾 Save asks whether this ticket is re-priced too. A fixed description, brand, color or pattern goes on this ticket and its printed invoice as well.' : 'A change to a piece here goes on that garment’s card for its next visit; this ticket’s price does not change.') + '</div>' : '') +    
      '<div class="card det-v1"><div class="row between"><h2 style="margin:0">' + custNameLink(c) + '</h2><span class="muted">' + (o.kind === 'washfold' ? '🧺 Wash &amp; Fold' : o.pieces + ' taken in') + (o.promise ? ' · promised ' + esc(V2.usdates.usDay(o.promise)) : '') + ' · ' + esc(storeName(o.store)) + ' tax ' + pct(rate) + '</span></div>' + custPrefsLine(c) +    
      intakeDraftNote() + detIntakeNote(o) + '<div class="v1rep">' + (det.fresh ? draftPromKit(det.fresh).box(o) : promKit(v).box(o)) + '</div>' + altBox(o) +
      (setP && wfAt < 0 ? '<p class="muted det-setnote">🔒 No piece goes on or comes off a ' + (o.status === 'pickedup' ? 'picked-up' : 'Ready') + ' ticket here. A new garment: <b>🆕 New separate order</b>. To change this ticket itself, un-rack it first (its order screen → Un-rack).</p>' : '') +
      (wfAt >= 0 ? detWfBox(v, o, wfAt) : detScanBox(v, o)) +    
      (rows || '<p class="muted">No pieces yet.</p>') +
      '<div class="row" style="margin-top:10px;gap:8px;flex-wrap:wrap">' + (setP ? '' : '<button class="plain" data-act="det-add">➕ Add a piece</button><button class="plain" data-act="det-bulk">📦 Bulk add — no tags</button>') + '<button class="plain" data-act="in-detnew" data-id="' + esc(o.custId) + '">🆕 New separate order</button>' +
      (!setP && o.pieces === 0 && o.kind !== 'washfold' && !lines.some(function (l) { return l.priceId || l.hsl; }) ? '<button class="plain" data-act="det-bagwf">🧺 Whole bag is Wash &amp; Fold</button>' : '') + '</div>' +
      '<div class="det-sec"><b>Reminders on this order</b>' + (rems ? '<div class="list">' + rems + '</div>' : '<p class="muted" style="margin:4px 0 0">None — the presser and the assembler see anything you add here.</p>') +
      '<div class="row" style="margin-top:8px"><label style="flex:1">Add a reminder<input id="det-rem" autocomplete="off" placeholder="e.g. check the third button"></label><button class="plain" data-act="det-rem-add">Add</button></div></div>' +
      '<div class="det-sec"><b>Whole-order upcharges</b><div class="chips" style="margin-top:6px">' + (setP ? '<span class="muted">🔒 The total is set — no charge goes on from here.</span>' : o.redoAll && typeof redoAllLine === 'function' ? redoAllLine(o) : (chips || '<span class="muted">None in the price book.</span>') + (typeof redoAllChip === 'function' ? redoAllChip(o) : '')) + '</div>' + (setP || o.redoAll || typeof redoAllAsk !== 'function' ? '' : redoAllAsk(o)) +
      (pendUp ? pendingForm(pendUp) : '') + (applied ? '<table style="margin-top:10px"><tbody>' + applied + '</tbody></table>' : '') + '</div>' + (o.status === 'pickedup' || o.redoAll ? '' : discountCard(o)) +    
      (setP ? '<div class="det-tot">🔒 <span class="det-grand">Total <b class="num">' + money(o.total || 0) + '</b></span> — set ' + (o.status === 'pickedup' ? 'when it was picked up' : 'when it was racked') + '; it does not change here</div>' :
      '<div class="det-tot">' + (wfAt >= 0 && !V2.pricing.wfPieces({ lines: lines }) ? 'Wash &amp; Fold' : 'Pieces') + ' <b class="num">' + money(piecesSub) + '</b>' + (det.draft.orderUpcharges.length ? ' · Order charges <b class="num">' + money(chargeSub) + '</b>' : '') + ' · Tax ' + pct(rate) + ' <b class="num">' + money(pr.taxCents) + '</b> · <span class="det-grand">Total <b class="num">' + money(pr.totalCents) + '</b></span></div>') +
      (rate == null ? '<p class="bad">The price book has no sales tax for ' + esc(storeName(o.store)) + ', so this cannot be priced yet.</p>' : '') +
      '<div class="row" style="margin-top:16px;justify-content:space-between"><button class="plain" data-act="det-discard">Discard my changes</button><button class="go det-done" data-act="det-save"' + (!V2.detailedit.hasContent(det.draft, o) || rate == null ? ' disabled' : '') + '>' + (setP ? (o.status === 'ready' ? '💾 Save ▶' : '💾 Save to the garment card ▶') : 'Done detailing · ' + money(pr.totalCents) + ' ▶') + '</button></div></div>' + (det.fresh ? '' : detOrderPanel(v, o)));    
    if (wfAt >= 0) detWfFocus(det.orderId); else
    dwKit().refocus();
  }
  /* @detail @screen — what is the piece? the tag first, or the price book */
  function renderPicker(v, o) {
    dwKit().open(det.piece);
    var l0 = det.draft.lines[det.piece];
    var wfOrder = o.kind === 'washfold';
    if (!wfOrder && !l0 && det.piece === det.draft.lines.length && dwKit().wizard() && dwKit().step() === 0) { renderPieceStep(v, o, { desc: '', baseCents: 0, upcharges: [] }, null); return; }
    if (!wfOrder && dwKit().wizard() && l0 && !wfIsLine(v, o)(l0) && !l0.noTag && !V2.pricing.validHsl(String(l0.hsl || '').trim()) && dwKit().step() === 0) { renderPieceStep(v, o, l0, null); return; }
    var book = v.pricebook, q = det.q.trim().toLowerCase();
    var live = book.items.filter(function (i) { return !i.retired; });
    var services = []; live.forEach(function (i) { if (services.indexOf(i.service) < 0) services.push(i.service); }); services = V2.pricing.serviceOrder(services);
    var chips = '<button class="chip' + (!det.sv ? ' on' : '') + '" data-act="det-sv" data-sv="">All</button>' + services.map(function (s) { return '<button class="chip' + (det.sv === s ? ' on' : '') + '" data-act="det-sv" data-sv="' + esc(s) + '">' + esc(s) + '</button>'; }).join('');
    var groups = services.filter(function (s) { return !det.sv || det.sv === s; }).map(function (s) {
      var its = live.filter(function (i) { return i.service === s && (!q || (i.name + ' ' + (i.cat || '')).toLowerCase().indexOf(q) >= 0); });
      if (!its.length) return '';
      return '<div class="group">' + esc(s) + '</div><div class="picks">' + its.map(function (i) { return '<button class="pick" data-act="det-item" data-id="' + esc(i.itemId) + '"><span>' + (i.warn ? '⚠ ' : '') + esc(i.name) + '</span><span class="num">' + (i.askPrice ? '📝 you price it' : money(i.cents)) + (V2.pricing.isWashFold(i) ? '/lb' : '') + '</span></button>'; }).join('') + '</div>';
    }).join('');
    var n = det.piece + 1, cK = v.customers.filter(function (x) { return x.id === o.custId; })[0];
    var lc = det.draft.lines[det.piece], sg = lc && lc.recalled && !lc.priceId ? V2.pricetools.suggestItem(book, lc.desc || '') : null;
    var sgCard = sg ? '<div class="card note" style="margin-top:10px">🏷️ This tag was last here as <b>' + esc(sg.name) + '</b> ' + money(sg.cents) + '<div class="row" style="gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap"><button class="go" data-act="det-item" data-id="' + esc(sg.itemId) + '">✓ Use ' + esc(sg.name) + '</button><span class="muted">or pick a different one below</span></div></div>' : '';
    main(intakeDraftNote() + detStaffNotes(v, o) + detTally(o) + prefBanner(cK) + detNoteCard(o) + '<div class="card"><div class="row between"><h2 style="margin:0">Piece ' + n + (o.pieces ? ' of ' + Math.max(o.pieces, det.draft.lines.length, n) : '') + ' — what is it?</h2><button class="plain" data-act="det-back">' + (det.draft.lines[det.piece] ? 'Back to the piece' : 'Back to the order') + '</button></div>' +
      '<div class="row" style="margin-top:10px"><label>Scan the tag first — a garment we know fills itself in<input id="det-tag" inputmode="numeric" maxlength="8" autocomplete="off" value="' + esc((det.draft.lines[det.piece] || {}).hsl || '') + '" placeholder="8 digits" style="width:150px"></label><label style="flex:1">Search the price book<input id="detq" value="' + esc(det.q) + '" autocomplete="off" placeholder="blouse, comforter, pants…"></label></div>' +
      sgCard + '<div class="chips" style="margin-top:10px">' + chips + '</div>' + (groups || '<p class="muted" style="margin-top:12px">Nothing in the price book matches.</p>') + '</div>');
  }
  /* @detail @garment — the photo of this garment from an earlier visit, beside its tag */
  function detGarmentThumb(l) { var h = String((l && l.hsl) || '').trim(); if (!V2.pricing.validHsl(h)) return ''; try { return intakeKit().garmentPhotoThumb(h, 52); } catch (e) { return ''; } }
  /* @detail @price @render */
  function detRedoBox(o, l) { return V2.detailedit.redoBox(l, !det.fresh && V2.detailedit.priceSet(o)); }
  /* @detail @price @permission */
  function detRedoMe(v) { var e = op && op.tab === tab && v && v.staff ? V2.employees.emp(v.staff, op.empId) : null; return e && e.active !== false && V2.staff.can(e, V2.detailedit.REDO_NEEDS, v.staff.rolePerms) ? e : null; }
  /* @detail @price @render — on a price-set ticket's piece form, the price it carries on the ticket and, when the form prices it otherwise, what Save does with that */
  function detLockLine(o, l, priceNow) { if (det.fresh || !V2.detailedit.priceSet(o)) return ''; var t = (o.lines || []).filter(function (x) { return x.lineId && x.lineId === l.lineId; })[0]; if (!t) return '';
    return '<p class="muted det-lock" style="margin:4px 0 0">🔒 ' + money(t.cents) + ' on ' + esc(o.number) + (priceNow === t.cents ? '' : o.status === 'ready' ? ' — the price above goes on it only if 💾 Save is told “this ticket too”' : ' — the price above is for its next visit') + '</p>'; }
  /* @detail @input @render */
  function detPieceNote(o, l) { return !det.fresh && o.status === 'pickedup' ? (l.note ? '<p style="margin:8px 0 0">📝 ' + esc(l.note) + '</p>' : '') : '<label style="display:block;margin-top:10px">Note on this piece <span class="muted">(staff see it at Detail and Assemble; it does not print)</span><input data-dp="note" autocomplete="off" maxlength="300" placeholder="e.g. button is loose, customer knows" value="' + esc(l.note || '') + '"></label>'; }
  /* @detail @screen — one piece on Detail */
  function renderPiece(v, o) {
    var book = v.pricebook, l = det.draft.lines[det.piece]; if (!l) { det.mode = 'order'; renderDetailOrder(v, o); return; }
    var it = l.priceId ? V2.pricebook.item(book, l.priceId) : null, wf = detIsWF(o, it);
    if (o.kind === 'washfold' && wfIsLine(v, o)(l) && detWfIdx(v, o) >= 0) { det.mode = 'order'; det.piece = null; det.pending = null; renderDetailOrder(v, o); return; }
    if (det.cardView === det.piece && det.fullForm !== det.piece && !wf && l.priceId) { dwKit().openAll(det.piece); renderAccept(v, o, l, it, v.customers.filter(function (x) { return x.id === o.custId; })[0], V2.pricing.priceOrder({ lines: [l], orderUpcharges: [] }, 0).lineCents[0], true); dxArm(); return; }
    dwKit().open(det.piece); if (!wf && dwKit().wizard()) { renderPieceStep(v, o, l, it); return; }
    var sfk = sfKit(v), offered = V2.pricing.offeredForPiece(book, it).filter(function (u) { return sfk.chipShown(u, det.piece); });
    var chips = offered.map(function (u) { var ap = (l.upcharges || []).filter(function (x) { return x.upId === u.upId; })[0]; return '<button class="chip' + (ap ? ' on' : '') + '" data-act="det-up" data-up="' + esc(u.upId) + '">' + upLabel(u, ap) + '</button>'; }).join('');
    var extra = (l.upcharges || []).filter(function (u) { return !offered.some(function (x) { return x.upId === u.upId; }); });
    var pendUp = det.pending && det.pending.kind === 'line' ? book.upcharges.filter(function (u) { return u.upId === det.pending.upId; })[0] : null;
    var priceNow = V2.pricing.priceOrder({ lines: [l], orderUpcharges: [] }, 0).lineCents[0];
    var cP = v.customers.filter(function (x) { return x.id === o.custId; })[0];
    if (dwKit().confirming(det.piece) && det.fullForm !== det.piece) { renderAccept(v, o, l, it, cP, priceNow); return; }
    main(detStaffNotes(v, o) + detTally(o) + prefBanner(cP) + detNoteCard(o) + '<div class="card"><div class="row between"><h2 style="margin:0">Piece ' + (det.piece + 1) + ' of ' + Math.max(o.pieces, det.draft.lines.length) + ': ' + esc(pieceTitle(l, book)) + '</h2><span class="big num" id="dp-price" style="font-size:22px">' + money(priceNow) + '</span></div>' + detLockLine(o, l, priceNow) + detRedoBox(o, l) +
      '<p class="muted" style="margin:6px 0 0">' + esc(l.service || (it && it.service) || '') + (it && it.pieces > 1 ? ' · ' + it.pieces + ' hanging pieces' : '') + (it && it.warn ? ' · <span class="warn">⚠ ' + esc(it.warn) + '</span>' : '') + ' · <button class="plain" data-act="det-change">Change the item</button></p>' + V2.detailedit.askPriceBox(l, it, !det.fresh && V2.detailedit.priceSet(o)) + V2.detailedit.typedBox(l, it, o, !!det.fresh, det.typed && det.typed.lid === (l.lineId || '') ? det.typed : null) +
      '<div class="row" style="margin-top:12px">' +
      (wf ? '<label>Weight (lb) — ' + money(book.washFoldCents != null ? book.washFoldCents : it.cents) + '/lb<input data-dp="lbs" inputmode="decimal" autocomplete="off" value="' + esc(l.wfLbs || '') + '" style="width:110px"></label>' : '') +
      (!det.fresh && V2.detailedit.priceSet(o) && l.lineId ? '<label>Heat-seal tag <span class="muted">🔒 changed with 🏷️ New tag</span><input id="dlhsl" readonly value="' + esc(l.hsl || '') + '" style="width:130px"></label>' :
      '<label>Heat-seal tag<input data-dp="hsl" id="dlhsl" inputmode="numeric" autocomplete="off" maxlength="8" value="' + esc(l.hsl || '') + '" placeholder="' + (l.noTag ? '📦 no tag' : '8 digits') + '" style="width:130px"></label>') +
      (!wf && !l.hsl ? (l.noTag ? '<span class="pill">📦 no-tag</span>' : '<button class="plain" data-act="det-notag" title="This piece gets no heat-seal (a napkin, a bag) — the finish will not ask about its tag">📦 No tag</button>') : '') +
      (/^[12][0-9]{7}$/.test(String(l.hsl || '').trim()) ? '<button class="plain" data-act="det-hslnew" title="The tag faded and a NEW seal was ironed on: moves this garment\'s whole history to the new number — its one-time setup fee travels with it, so the customer is never charged again">🏷️ New tag (faded)</button>' : '') +
      detGarmentThumb(l) +

      '<label>Brand<input data-dp="brand" id="dlbrand" autocomplete="off" placeholder="start typing…" oninput="brandType(this)" onkeydown="window.__brandDel=(event.key===\'Backspace\'||event.key===\'Delete\')" value="' + esc(l.brand || '') + '"><span id="dlbrandsugg" class="chips" style="display:block;margin-top:4px"></span></label><label>Color' + deReq(l, wf, 'tap all that apply') + '<input data-dp="color" id="dlcolor" autocomplete="off" placeholder="tap below, or type" value="' + esc(l.color || '') + '"></label><label>Pattern' + deReq(l, wf, 'tap one or type') + '<input data-dp="pattern" id="dlpattern" autocomplete="off" placeholder="tap below, or type" value="' + esc(l.pattern || '') + '"></label></div>' + deChipsHtml(v, l, wf) +
      '<p class="muted" style="margin:6px 0 0;font-size:13px">A tag is 8 digits and starts with 1 or 2.</p>' +
      detKnownNote(v, l) +
      (wf ? '' : '<label style="display:block;margin-top:10px">Description ' + V2.detailedit.descHint(it) + '<input id="dld" data-dp="desc" autocomplete="off" maxlength="120" placeholder="blue striped button-up shirt" oninput="descSuggest(this)" value="' + esc(V2.prefs.descWords(l, it, v.pricebook)) + '"></label><div id="dldsugg" class="chips" style="margin:3px 0"></div>') +
      detPieceNote(o, l) +
      '<h2 style="margin-top:16px">Upcharges on this piece</h2><div class="chips">' + (chips || '<span class="muted">None offered for this item.</span>') + '</div>' + (pendUp ? pendingForm(pendUp) : '') +
      (extra.length ? '<p class="muted" style="margin-top:8px">Also on this piece: ' + extra.map(function (u) { return esc(u.name) + ' ' + money(u.cents); }).join(' · ') + '</p>' : '') +
      ((l.upcharges || []).some(function (u) { return u.byPref; }) ? '<p class="muted" style="margin-top:6px">From the standing preferences of ' + esc(custName(cP) || 'the customer') + ': ' + l.upcharges.filter(function (u) { return u.byPref; }).map(function (u) { return esc(u.name); }).join(', ') + ' — tap one to take it off this piece.</p>' : '') +
      (wf ? dxWfHtml(v, l, it) : dxStainHtml(v, l, it) + V2.detailedit.damagesBefore(V2.detailedit.tagDamages((typeof withAll === 'function' ? withAll(v) : v).orders, l.hsl, det.orderId))) +
      '<div class="row" style="margin-top:10px;align-items:center;gap:8px;flex-wrap:wrap"><b>📷 Photos</b> ' + phKit(l).photoThumbs(l, 'o', 0) + ' <label class="plain" style="cursor:pointer;display:inline-block;padding:6px 10px;border:1px solid var(--line);border-radius:8px">📷 Take photo<input type="file" accept="image/*" capture="environment" style="display:none" onchange="camFile(\'o\',0,this)"></label></div>' +
      detIssueBox(o, l, false) +
      detPieceBtns() + '</div>');
    dxArm();
  }
/* @garment @detail @press — detailing: going piece by piece, photos, spots, and reporting trouble (src/app/26-detail-steps.js) */
  /* @detail @garment @screen — the returning garment, ready to accept */
  function renderAccept(v, o, l, it, cP, priceNow, card) {
    var book = v.pricebook, row = function (f, label, val) { return '<div class="list-item ret-row" data-act="det-ret-edit" data-f="' + f + '" title="Tap to change"><span class="muted ret-k">' + label + '</span><b class="ret-v">' + val + '</b><span class="muted">✎ change</span></div>'; };
    var ups = (l.upcharges || []).map(function (u) { return '<span class="chip up">' + esc(u.name) + (u.qty ? ' ×' + u.qty : '') + ' ' + money(l.redo === true ? 0 : u.cents) + '</span>'; }).join(' ') || '<span class="muted">none</span>', svc = l.service || (it && it.service) || '';
    var setP = card && !det.fresh && V2.detailedit.priceSet(o), was = setP ? (o.lines || []).filter(function (x) { return x.lineId && x.lineId === l.lineId; })[0] : null;
    main(detStaffNotes(v, o) + detTally(o) + prefBanner(cP) + detNoteCard(o) + '<div class="card ret-card"><div class="row between"><h2 style="margin:0">' + (card ? '👕 Garment card' : '↩ Accept returning item') + ' <span class="muted" style="font-size:15px">· Piece ' + (det.piece + 1) + ' of ' + Math.max(o.pieces, det.draft.lines.length) + '</span></h2><span class="big num" style="font-size:22px">' + money(was ? was.cents : priceNow) + '</span></div>' +
      '<p class="muted" style="margin:6px 0 10px">' + (setP ? '🔒 <b>' + esc(o.number) + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + '</b> — this piece stays ' + money(was ? was.cents : priceNow) + ' on it. ' + (o.status === 'ready' ? 'Tap any line to change it — if the price moves, 💾 Save asks: this ticket too, or its next visit. <b>F12</b> keeps it and goes back to the order.' : 'Tap any line to change the garment card for its next visit — <b>F12</b> keeps it and goes back to the order.') : card ? 'Tap any line to change it — <b>F12</b> keeps it and goes back to the order.' : 'Check it against the garment. Tap any line to change it — <b>F12</b> accepts it and opens the next piece.') + '</p>' + detRedoBox(o, l)   + detGarmentThumb(l) +
      '<div class="list">' + (setP && l.lineId ? '<div class="list-item ret-row"><span class="muted ret-k">🏷️ Tag</span><b class="ret-v">' + esc(l.hsl || '') + '</b>' + (V2.pricing.validHsl(String(l.hsl || '').trim()) ? '<button class="plain" data-act="det-hslnew" title="The number was typed wrong, or a new seal was ironed on: moves this garment\'s whole history (and this ticket) to the new number">🏷️ New tag</button>' : '') + '</div>' : row('hsl', '🏷️ Tag', esc(l.hsl || ''))) + row('item', 'Item',     esc(it ? (it.askPrice && V2.prefs.typedName(l, it)) || it.name : pieceName(l, book)) + (svc ? ' <span class="muted">' + esc(svc) + '</span>' : '')) + row('desc', 'Description', esc(((it && it.askPrice && l.desc === it.name) ? V2.prefs.typedName(l, it) : l.desc) || '—')) +
      row('color', 'Color', esc(l.color || '—')) + row('pattern', 'Pattern', esc(l.pattern || '—')) + row('brand', 'Brand', esc(l.brand || '—')) + row('up', 'Upcharges', ups) + row('damage', '🟡 Damages', V2.detailedit.damagesHtml(l.stains, V2.detailedit.tagDamages((typeof withAll === 'function' ? withAll(v) : v).orders, l.hsl, det.orderId))) + (l.issue && l.issue.note ? row('issue', '⚠ Issue', esc(l.issue.note)) : '') + (l.note ? row('note', '📝 Note', esc(l.note)) : '')   + '</div>' +
      (card ? cardSpotHtml(v, o, l, it) : '') +
      (card ? '<div class="row" style="margin-top:16px"><button class="go" data-act="det-piece-done" style="font-size:18px">✓ Done — back to the order ▶ <small>F12</small></button><button class="plain" data-act="det-ret-edit" data-f="all">✏️ Edit everything</button>' + (V2.pricing.validHsl(String(l.hsl || '').trim()) ? '<button class="plain" data-act="det-garhist" data-h="' + esc(String(l.hsl).trim()) + '">🕘 Its history</button>' : '') + (setP ? '' : '<button class="danger" data-act="det-remove" data-i="' + det.piece + '">Remove this piece</button>') + '</div></div>'
        : '<div class="row" style="margin-top:16px"><button class="go" data-act="det-piece-next" style="font-size:18px">✓ Accept returning item ▶ <small>F12</small></button><button class="plain" data-act="det-piece-done">Accept &amp; close</button><button class="danger" data-act="det-remove" data-i="' + det.piece + '">Remove this piece</button></div></div>'));
  }
  /* @press @garment @price @render */
  /* @press @garment @order */
  function detSpotNow() { var dv = views(), dl = det && det.draft.lines[det.piece]; if (!dl || dl.spotStart) return; var dso = det.fresh ? null : detOrder(dv);
    if (dso && V2.detailedit.priceSet(dso)) { dl.spotStart = Date.now(); detKeep(); toast('🧴 Timer running — ' + dso.number + ' is ' + (dso.status === 'pickedup' ? 'picked up' : 'Ready') + ', so the piece stays where it is and its price stays set'); render(); return; }
    if (dso && (dl.lineId ? V2.split.lineDone(dso, dl) : dso.status === 'assembled')) { toast('🧴 Not sent to spotting — ' + (dl.lineId ? spotDoneWhy(Object.assign({}, dso, { lines: det.draft.lines }), [dl.lineId]) : 'a new piece on ' + dso.number + ', which is already assembled — un-assemble the ticket first (↩📦 Un-assemble on the order)') + ', then start the timer', true); return; }
    var nowAt = !!(dso && dl.lineId), was = !!(nowAt && dso.atSpot && dso.atSpot[dl.lineId]);
    if (nowAt && !was && !rec('order.spotting', dso.id, { orderId: dso.id, lineIds: [dl.lineId], on: true, via: 'spotting timer' })) { render(); return; }
    dl.spotStart = Date.now(); dl.toSpot = !nowAt; detKeep();
    toast(nowAt ? '🧴 Piece ' + (det.piece + 1) + ' of ' + dso.number + (was ? ' is at spotting' : ' is at spotting now') + ' — the timer is running; ⏹ Stop charges the time (it comes back when it is scanned onto a bay at Assembly)' : '🧴 Timer running — this piece goes to spotting when the detail is saved');
    render(); if (nowAt && !was) syncNow(); }
  /* @press @garment @price */
  function detSpotStopSave() { var sv = views(), sl = det && det.draft.lines[det.piece]; if (!sl || !sl.spotStart) return;
    var smsg = dxKit(sv, sl.priceId ? V2.pricebook.item(sv.pricebook, sl.priceId) : null).spotStop(sl), so = det.fresh ? null : detOrder(sv); detKeep();
    if (so && !V2.detailedit.priceSet(so)) { detSaveNow({ stay: true, said: smsg }); return; }
    if (smsg) toast(smsg); render(); }
  /* @press @garment @render */
  function cardSpotHtml(v, o, l, it) { if (!l || o.status === 'pickedup' || o.voided || o.status === 'split') return '';
    var k = dxKit(v, it), at = !!(l.lineId && o.atSpot && o.atSpot[l.lineId]), on = (l.upcharges || []).some(function (u) { return /stain (treatment|pretreat)/i.test(u.name); });
    if (l.spotStart) return '<div class="row" style="margin-top:14px;align-items:center;gap:10px;padding:10px;border:2px solid var(--warn);border-radius:10px"><b style="font-size:18px">🧴 Spotting</b> <b id="spotelapsed" class="warn" style="font-size:26px">0:00</b> <span id="spotwarn"></span> <button class="danger" data-act="det-spot-stop" data-save="1" style="font-size:18px">⏹ Stop — charge the time</button></div>';
    return '<div class="row" style="margin-top:14px;align-items:center;gap:10px"><button class="go" data-act="det-spot-start" data-now="1" style="font-size:18px">🧴 Start spotting timer</button><span class="muted">first ' + Math.round(k.settings.stainSeconds) + ' s free, then ' + k.money(k.unitCents() / 100) + '/min' + (at ? ' · 🧴 already at spotting' : '') + '</span>' + (on ? ' <span class="pill">🟡 stain charge on</span>' : '') + '</div>'; }
  /* @detail @keyboard — the piece form's buttons */
  function detPieceBtns() {
    var rO = det.fresh ? null : detOrder(views()), rm = rO && V2.detailedit.priceSet(rO) ? '' : '<button class="danger" data-act="det-remove" data-i="' + det.piece + '">Remove this piece</button>';
    if (dwKit().confirming(det.piece)) return '<div class="row" style="margin-top:16px"><button class="go" data-act="det-piece-next" style="font-size:16px">✓ Confirm &amp; scan next ▶ <small>F12</small></button><button class="plain" data-act="det-piece-done">Save &amp; close</button>' + rm + '</div>';
    return '<div class="row" style="margin-top:16px"><button class="go" data-act="det-piece-done">Done — back to the order</button><button class="plain" data-act="det-piece-next">Done — next piece</button>' + rm + '</div>';
  }
  /* @detail @garment */
  function detKnownNote(v, l) { var h = String((l && l.hsl) || '').trim(); if (!V2.pricing.validHsl(h)) return ''; return dwKit().knownNote(det.piece, garmentFor(v, h, det.orderId)); }
  /* @detail @screen */
  function renderPieceStep(v, o, l, it) {
    var book = v.pricebook, s = dwKit().step(), cP = v.customers.filter(function (x) { return x.id === o.custId; })[0], body = '';
    var priceNow = V2.pricing.priceOrder({ lines: [l], orderUpcharges: [] }, 0).lineCents[0], hv = String(l.hsl || '').trim();
    if (s === 0) body = '<label>① 🏷️ Heat-seal barcode (scan) — <span class="bad">required · 8 digits, starts with 1 or 2</span><input data-dp="hsl" id="dlhsl" inputmode="numeric" autocomplete="off" maxlength="8" value="' + esc(l.hsl || '') + '" placeholder="' + (l.noTag ? '📦 no tag' : 'e.g. 10042318') + '" style="width:160px;font-size:18px"></label>' +
      '<div class="row" style="margin-top:6px;gap:8px;align-items:center">' + (l.noTag ? '<span class="pill">📦 no-tag</span>' : !hv ? '<button class="plain" data-act="det-notag">📦 No tag needed — bulk/linens (napkins, tablecloths…)</button>' : '') +
      (V2.pricing.validHsl(hv) ? '<button class="plain" data-act="det-hslnew">🏷️ New tag (faded)</button>' + detGarmentThumb(l) : '') + '</div>' + detKnownNote(v, l);
    else if (s === 1) body = '<label>② Item</label><div class="row" style="align-items:center;gap:10px"><b style="font-size:16px">✓ ' + esc(it ? it.name : pieceName(l, book)) + ' <span class="muted">' + money(it ? it.cents : l.baseCents || 0) + '</span></b><button class="plain" data-act="det-change">✏️ change</button></div>' + (it && it.warn ? '<p class="warn">⚠ ' + esc(it.warn) + '</p>' : '');
    else if (s === 2) {
      var sfk = sfKit(v), offered = V2.pricing.offeredForPiece(book, it).filter(function (u) { return sfk.chipShown(u, det.piece); });
      var pendUp = det.pending && det.pending.kind === 'line' ? book.upcharges.filter(function (u) { return u.upId === det.pending.upId; })[0] : null;
      var extra = (l.upcharges || []).filter(function (u) { return !offered.some(function (x) { return x.upId === u.upId; }); });
      body = '<label>③ Upcharges</label><div class="chips">' + (offered.map(function (u) { var ap = (l.upcharges || []).filter(function (x) { return x.upId === u.upId; })[0]; return '<button class="chip' + (ap ? ' on' : '') + '" data-act="det-up" data-up="' + esc(u.upId) + '">' + upLabel(u, ap) + '</button>'; }).join('') || '<span class="muted">None offered for this item.</span>') + '</div>' +
        (pendUp ? pendingForm(pendUp) : '') + (extra.length ? '<p class="muted" style="margin-top:8px">Also on this piece: ' + extra.map(function (u) { return esc(u.name) + ' ' + money(u.cents); }).join(' · ') + '</p>' : '') +
        ((l.upcharges || []).some(function (u) { return u.byPref; }) ? '<p class="muted" style="margin-top:6px">From the standing preferences of ' + esc(custName(cP) || 'the customer') + ': ' + l.upcharges.filter(function (u) { return u.byPref; }).map(function (u) { return esc(u.name); }).join(', ') + ' — tap one to take it off this piece.</p>' : '') +
        '<div class="row" style="margin-top:6px"><button class="plain" data-act="det-wz-updone">✓ done with upcharges</button></div>';
    } else if (s === 3 || s === 4) {
      var ch = deKit(v).chips(det.orderId, det.piece, l);
      body = s === 3 ? '<label>④ Color' + deReq(l, false, 'tap all that apply') + '<input data-dp="color" id="dlcolor" autocomplete="off" placeholder="tap below, or type" value="' + esc(l.color || '') + '"></label><div class="chips" style="margin-top:6px">' + ch.colorChips + '</div>'
        : '<label>⑤ Pattern' + deReq(l, false, 'tap one or type') + '<input data-dp="pattern" id="dlpattern" autocomplete="off" placeholder="tap below, or type" value="' + esc(l.pattern || '') + '"></label><div class="chips" style="margin-top:6px">' + ch.patternChips + '</div>';
    } else if (s === 5) body = '<label>⑥ Brand <span class="muted">(optional · type — autofills from past brands · Enter to accept)</span><input data-dp="brand" id="dlbrand" autocomplete="off" placeholder="start typing…" oninput="brandType(this)" onkeydown="window.__brandDel=(event.key===\'Backspace\'||event.key===\'Delete\')" value="' + esc(l.brand || '') + '"><span id="dlbrandsugg" class="chips" style="display:block;margin-top:4px"></span></label>';
    else body = '<label>⑦ 🟡 Damages &amp; stains <span class="muted">(optional)</span></label>' + dxStainHtml(v, l, it) +
      '<label style="display:block;margin-top:10px">⑧ Description ' + V2.detailedit.descHint(it) + '<input id="dld" data-dp="desc" autocomplete="off" maxlength="120" placeholder="blue striped button-up shirt" oninput="descSuggest(this)" value="' + esc(V2.prefs.descWords(l, it, v.pricebook)) + '"></label><div id="dldsugg" class="chips" style="margin:3px 0"></div>' +
      '<div class="row" style="margin-top:10px;align-items:center;gap:8px;flex-wrap:wrap"><b>⑨ 📷 Photos</b> ' + phKit(l).photoThumbs(l, 'o', 0) + ' <label class="plain" style="cursor:pointer;display:inline-block;padding:6px 10px;border:1px solid var(--line);border-radius:8px">📷 Take photo<input type="file" accept="image/*" capture="environment" style="display:none" onchange="camFile(\'o\',0,this)"></label></div>' +
      detPieceNote(o, l) + V2.detailedit.typedBox(l, it, o, !!det.fresh, det.typed && det.typed.lid === (l.lineId || '') ? det.typed : null) +
      detIssueBox(o, l, true);
    if ((s === 1 || s === 2) && it && it.askPrice) body = V2.detailedit.askPriceBox(l, it, !det.fresh && V2.detailedit.priceSet(o)) + body;
    main(detStaffNotes(v, o) + detTally(o) + prefBanner(cP) + detNoteCard(o) + '<div class="card det-step"><div class="row between"><h2 style="margin:0">👕 Piece ' + (det.piece + 1) + ' of ' + Math.max(o.pieces, det.draft.lines.length) + ': ' + esc(pieceName(l, book)) + '</h2><span class="big num" id="dp-price" style="font-size:22px">' + money(priceNow) + '</span></div>' + detRedoBox(o, l)   +
      '<div style="margin-top:12px">' + body + '</div>' +
      '<div class="row between" style="margin-top:16px;flex-wrap:wrap;gap:8px"><div><button class="plain" data-act="det-piece-done">Done — back to the order</button> <button class="plain" data-act="det-wz-prev"' + (s === 0 ? ' disabled' : '') + '>◀ Back</button></div>' +
      '<div><button class="go" data-act="det-wz-next" style="font-size:16px">Next ▶ <small>F12</small></button> <button class="plain" data-act="det-piece-next">Save &amp; next ▶</button> <button class="danger" data-act="det-remove" data-i="' + det.piece + '">Remove this piece</button></div></div></div>');
    dxArm();
  }
  var dxInt = null;
  /* @detail @storage */
  function phKit(line) { return V2.photos.kitFor(line, { modal: function (h) { window.__v1modal(h); }, toast: function (m) { toast(m, /^⚠/.test(m)); }, document: document, window: window, Image: Image, FileReader: FileReader, URL: URL,
    post: function (path, body) { return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken }, body)) }).then(function (r) { return r.json(); }); },
    toBlob: function (b64, type) { var bin = atob(b64), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: type || 'image/jpeg' }); },
    saveDB: function () { detKeep(); }, detailLine: function () { render(); } }); }
  ['camFile', 'openPhotosForLine', 'removePhoto'].forEach(function (fn) { window[fn] = function () { var l = det && det.draft && det.draft.lines[det.piece]; if (!l) return; return phKit(l)[fn].apply(null, arguments); }; });
  /* @error @admin */
  function supportKit() { var v = views(), me = admEmp(v) || (op ? V2.employees.emp(v.staff, op.empId) : null), pk = phKit({});
    return V2.support.kitFor(S.log.all(), { events: function () { return S.log.all(); }, record: function (t, k, p) { var ok = rec(t, k, p, me ? me.id : null); syncNow(); return ok; },
      can: function (r) { return !!me && V2.staff.can(me, r, v.staff.rolePerms); }, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m, /^⚠/.test(m)); },
      document: document, window: window, FileReader: FileReader, Image: Image, URL: URL, photoUpload: pk.photoUpload, photoFetch: pk._photoFetch,     wsName: function () { return S.id || ''; }, empName: function () { return (me && me.name) || ''; },
      supportUrl: v.pricebook.supportUrl || '',
      state: { store: store(), screen: tab || '' }, denyMsg: function () { toast('🔒 Not allowed for your role', true); } }); }
  ['supportModal', 'supShotPaste', 'supShotDrop', 'submitSupport', 'resolveSupport', 'supPicPick'].forEach(function (fn) { window[fn] = function () { var k = supportKit(); return k[fn].apply(null, arguments); }; });
  /* @admin @input @render */
  window.supCount = function () { V2.support.supCountIn(document); };
  ['submitSupport', 'resolveSupport'].forEach(function (fn) { var plain = window[fn]; window[fn] = function () { var a = arguments, v = views(), me = admEmp(v) || (op ? V2.employees.emp(v.staff, op.empId) : null); bdPass(me, fn === 'submitSupport' ? '📨 Send to support' : '✓ Fixed', function () { plain.apply(null, a); }, fn === 'submitSupport'); }; });
  /* @error @log */
  function errK() { var v = null; try { v = views(); } catch (e) {} var me = v ? (admEmp(v) || (op ? V2.employees.emp(v.staff, op.empId) : null)) : null;
    return V2.errors.kitFor({ window: window, document: document, state: { screen: tab || '' }, empName: function () { return (me && me.name) || ''; }, syncDev: function () { return (S && S.id) || ''; }, appRev: (window.V2 && V2.build) || '',
      post: (S && S.accessToken) ? function (path, body, keep) { return fetch(path, { method: 'POST', keepalive: !!keep, headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken }, body)) }).then(function (r) { return r.json(); }); } : null,
      modal: function (h) { window.__v1modal(h); }, toast: function (m) { toast(m); }, isOwner: function () { return !!(me && me.role === 'owner'); }, can: function (r) { return !!me && !!v && V2.staff.can(me, r, v.staff.rolePerms); }, denyMsg: function () { toast('🔒 Not allowed for your role', true); } }); }
  try {
    window.addEventListener('error', function (ev) { try { if (ev && ev.message) errK().errNote('error', ev.message, ev.filename, ev.lineno, ev.colno, (ev.error && ev.error.stack) || ''); else errK().errNote('resource', 'a resource failed to load', (ev && ev.target && (ev.target.src || ev.target.href)) || '', null, null, ''); } catch (_e) {} }, true);
    window.addEventListener('unhandledrejection', function (ev) { try { var r = ev && ev.reason; errK().errNote('promise', (r && r.message) || String(r || 'a promise failed with no reason'), '', null, null, (r && r.stack) || ''); } catch (_e) {} });
    setInterval(function () { try { errK().errFlush(false); } catch (_e) {} }, 60000);
    window.addEventListener('pagehide', function () { try { errK().errFlush(true); } catch (_e) {} });
  } catch (_e) {}
  /* @error @admin */
  window.errReport = function () { errK().errReport(); };
  /* @intake @customer */
  function dropK() { var v = views(), me = admEmp(v) || (op ? V2.employees.emp(v.staff, op.empId) : null);
    return V2.dropui.kitFor({ events: function () { return S.log.all(); }, record: function (t, k, p) { var ok = rec(t, k, p, me ? me.id : null); syncNow(); return ok; }, modal: function (h) { window.__v1modal(h); }, toast: function (m) { toast(m, /^⚠/.test(m)); }, document: document,
      SYNC: { apiBase: 'v2', dropOpen: logFold('dropbox').open.length }, empName: function () { return (me && me.name) || ''; }, wsName: function () { return S.id || ''; },
      post: function (path, body) { return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken }, body)) }).then(function (r) { return r.json(); }); } }); }
  /* @intake @customer */
  window.dropboxReview = function () { dropK().dropboxReview(); }; window.dropboxResolve = function (id) { dropK().dropboxResolve(id); };
  /* @customer @nav */
  window.newCustomerForm = function (pre) { tab = 'customers'; render(); cfOpen('__new', { phone: (pre && pre.phone) || '' }); };
  /* @intake @render — Home's banner for overnight drops waiting to be logged in */
  function dropFlag() { var n = logFold('dropbox').open.length; return n > 0 ? '<div class="panel" style="border:2px solid #1666b0;background:#eaf2fb;cursor:pointer;margin-bottom:10px" onclick="dropboxReview()"><b style="color:#11497f">📦 Drop box — ' + n + ' overnight drop' + (n === 1 ? '' : 's') + ' to log in</b> <span class="muted">— tap to match bags to customers</span></div>' : ''; }
/* @detail @price @rack — detailing: stains, bulk work, finishing and saving (src/app/27-detail-finish.js) */
  /* @detail @price */
  function dxKit(v, it) { return V2.detailextras.kitFor(v.pricebook, { rateCents: it ? it.cents : 0 }); }
  /* @detail @render — a Wash & Fold piece's one-load flat price button and its contents note that prints on the ticket */
  function dxWfHtml(v, l, it) { var k = dxKit(v, it);
    return '<div class="row" style="margin-top:8px;align-items:center;gap:8px"><span class="muted" style="font-weight:700">OR</span><button class="' + (l.wfLoad ? 'go' : 'plain') + '" data-act="det-wfload">🧺 Wash &amp; Dry — ONE LOAD · ' + k.money(k.settings.washFoldLoad) + ' flat (no weighing)</button>' + (l.wfLoad ? '<span class="pill">✓ one load · ' + money(l.baseCents || 0) + '</span>' : '') + '</div>' +
      '<div class="row" style="margin-top:8px"><label style="flex:1">Description / contents <span class="muted">(optional — prints on the ticket)</span><input data-dp="wfnote" autocomplete="off" maxlength="200" value="' + esc(l.wfNote || '') + '" placeholder="e.g. 1 comforter + regular load · hang-dry the athletic wear"></label></div>'; }
  /* @detail @render — a piece's damages and stains, the box to log one, and the spotting timer */
  function dxStainHtml(v, l, it) { var k = dxKit(v, it), st = l.stains || [];
    return '<h2 style="margin-top:16px">Damages &amp; stains <span class="muted" style="font-size:13px;font-weight:400">(optional)</span></h2>' + st.map(function (s, si) { return '<div class="row between" style="padding:4px 0"><span>' + (s.notRemoved ? '🚫' : '🟡') + ' ' + esc(s.note || 'stain') + (s.notRemoved ? ' <b class="warn">— didn&#39;t come out</b>' : '') + '</span><button class="plain" data-act="det-stain-rm" data-si="' + si + '">✕</button></div>'; }).join('') +
      '<div class="row"><input id="dp-stain" autocomplete="off" maxlength="300" placeholder="stain or damage note (e.g. coffee left cuff · small tear)" style="flex:1"><button class="plain" data-act="det-stain">＋ Log</button><button class="plain" data-act="det-stain" data-nr="1">🚫 Won&#39;t come out</button></div>' +
      '<p class="muted" style="margin:6px 0 0">🧴 Spotting timer (optional · first min free, then ' + k.money(k.unitCents() / 100) + '/min): ' + (l.spotStart ? '<b id="spotelapsed" class="warn">0:00</b> <span id="spotwarn"></span> <button class="danger" data-act="det-spot-stop">⏹ Stop</button>' : '<button class="plain" data-act="det-spot-start">▶ Start spotting</button>' + ((l.upcharges || []).some(function (u) { return /stain (treatment|pretreat)/i.test(u.name); }) ? ' <span class="pill">🟡 stain charge on</span>' : '')) + '</p>'; }
  /* @detail @render — keeps the spotting timer ticking on screen while a piece is spotted */
  function dxArm() { if (dxInt) { clearInterval(dxInt); dxInt = null; } var l = det && det.mode === 'piece' && det.draft.lines[det.piece]; if (!l || !l.spotStart) return;
    var tick = function () { var l2 = det && det.mode === 'piece' && det.draft.lines[det.piece]; if (!l2 || !l2.spotStart || !document.getElementById('spotelapsed')) { clearInterval(dxInt); dxInt = null; return; } dxKit(views(), null).tick(l2, document); };
    dxInt = setInterval(tick, 500); tick(); }
  /* @detail @price @render — the open piece's price redrawn after a change, without drawing the whole page */
  function dxPriceShow(l) { var pe = document.getElementById('dp-price'); if (pe) pe.textContent = money(V2.pricing.priceOrder({ lines: [l], orderUpcharges: [] }, 0).lineCents[0]); }
  /* @detail */
  function bulkKit() { var v = views(), o = detOrder(v); return V2.detailextras.kitFor(v.pricebook, { number: o ? o.number : '', window: window, document: document, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); } }); }
  /* @detail @input */
  window.baFilter = function (q) { bulkKit().bulkFilter(q); };
  /* @detail */
  window.bulkAddGo = function () { if (!det) { window.closeModal(); return; } var el = document.getElementById('ban'), room = 500 - det.draft.lines.length, want = Math.max(1, Math.min(500, Math.round(Number(el ? el.value : 0) || 0))); if (window.__baPick && want > room) { toast('One ticket holds at most 500 pieces — ' + (room > 0 ? 'room for ' + room + ' more here' : 'this one is full') + '. Put the rest on a new separate order.', true); return; } var r = bulkKit().bulkAdd(det.draft, el ? el.value : 0); if (r.msg) toast(r.msg, !r.added); if (r.added) { det.mode = 'order'; det.piece = null; detKeep(); render(); } };
  /* @detail @price — whether an item is priced as Wash & Fold */
  function detIsWF(o, it) { return !!it && (V2.pricing.isWashFold(it) || (!!o && o.kind === 'washfold' && it.rack === 'manual')); }
  /* @detail @price */
  function detPickItem(itemId) {
    var v = views(), book = v.pricebook, it = V2.pricebook.item(book, itemId); if (!it) return;
    var old = det.draft.lines[det.piece];
    var line = { desc: it.name, baseCents: it.cents, upcharges: [], priceId: it.itemId, service: it.service, pieces: it.pieces, lineId: (old && old.lineId) || uid('p') };
    if (old) {
      ['hsl', 'brand', 'color', 'pattern', 'newCard', 'noTag', 'redo', 'redoWhy', 'redoBy', 'redoByName'].forEach(function (k) { if (old[k]) line[k] = old[k]; });    
      var oldIt = old.priceId ? V2.pricebook.item(book, old.priceId) : null; if (old.desc && old.desc !== 'Piece' && !(oldIt && old.desc === oldIt.name)) line.desc = old.desc; line.descWords = V2.prefs.pickWords(old, oldIt, book, it); var pRead = V2.prefs.pickRead(old, oldIt, book, it); if (pRead != null) line.descRead = pRead;    
      var ok = V2.pricing.offeredForPiece(book, it).map(function (u) { return u.upId; });
      line.upcharges = (old.upcharges || []).filter(function (u) { return !u.upId || ok.indexOf(u.upId) >= 0; });
    }
    if (old && old.prefOff) line.prefOff = old.prefOff.slice(); if (old && old.note) line.note = old.note;
    if (old && old.issue) line.issue = old.issue;
    if (detIsWF(detOrder(v), it)) { line.desc = 'Wash & Fold'; line.baseCents = 0; line.wfLbs = 0; delete line.descWords; }
    var c = v.customers.filter(function (x) { return x.id === (detOrder(v) || {}).custId; })[0];
    var pk = V2.prefs.onPick(line, it, c, book, { hslFree: book.hslFree, returning: !!(old && old.priceId) || !!(line.hsl && V2.pricing.validHsl(line.hsl) && tagSeenBefore(line.hsl, det.piece)) });
    line = pk.line;
    if (pk.shirt.length) toast(pk.shirt.join(' + ') + ' — shirt preference of ' + custName(c));
    if (pk.starch.length) toast('Heavy starch ' + money((V2.prefs.upchargeByName(book, 'Heavy starch') || {}).cents || 0) + ' — standing preference of ' + custName(c));
    if (pk.reminder && det.newRem.indexOf(pk.reminder) < 0 && !((detOrder(v) || {}).reminders || []).some(function (r) { return !r.done && r.text === pk.reminder; })) det.newRem.push(pk.reminder);
    dwKit().itemIn(it.itemId);
    det.draft.lines[det.piece] = line; det.mode = 'piece'; det.q = ''; detKeep(); render(); window.scrollTo(0, 0);
    setTimeout(function () { var f = document.querySelector(detIsWF(detOrder(v), it) ? '[data-dp="lbs"]' : it.askPrice ? '[data-dp="price"]' : '[data-dp="hsl"]'); if (f && !f.value) f.focus(); }, 0);
  }
  /* @detail — the test for a Wash & Fold piece on this order */
  function wfIsLine(v, o) { return function (l) { var it = l.priceId ? V2.pricebook.item(v.pricebook, l.priceId) : null; return detIsWF(o, it) || l.wfLbs != null || !!l.wfLoad; }; }
  /* @detail @rack @print */
  function detFinish() {
    var v = views(), o = detOrder(v); if (!o) return;
    var fc = dxKit(v, null).finishCheck(o, det.draft, { isWF: wfIsLine(v, o), confirm: function (m) { return window.confirm(m); }, alert: function (m) { window.alert(m); } });
    if (!fc.ok) return;
    var oid = o.id; detSaved = null; detSaveNow(); if (det || detSaved !== oid) return;
    var v2 = views(), o2 = orderById(v2, oid); if (!o2) return;
    if (fc.wf) { if (o2.status === 'detailed') dxKit(v2, null).wfAsk(o2, wfUiFor(v2, o2)); else printTicket(o2, v2, false, false); return; }
    if (V2.detailedit.household(o2, v2.pricebook)) printTicket(o2, v2, true, false);
  }
  /* @detail @rack @print — the Wash & Fold finish's doors */
  function wfUiFor(v, o) {
    return { isWF: wfIsLine(v, o), document: document, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); },
      cust: function (id) { var c = custOf(v)[id]; return c ? { first: c.first || '', last: c.last || '' } : null; },
      val: function (id) { var el = document.getElementById(id); return el ? String(el.value || '') : ''; },
      go: function () { leaveTab('home'); tab = 'home'; render(); },
      ready: function (loc) { if (!V2.rack.realSpot(loc) || !rec('order.ready', o.id, { orderId: o.id, where: String(loc).slice(0, 40) })) return false; readyTextNow(o.id); syncNow(); return true; },
      printInvoice: function () { var v3 = views(), o3 = orderById(v3, o.id); if (o3) printTicket(o3, v3, false, true); },
      printSlip: function () { var v3 = views(), o3 = orderById(v3, o.id) || o; sendToPrinter({ store: o3.store, text: V2.print.wfSlip(o3, v3.pricebook, v3.customers, wfIsLine(v3, o3)), copies: 1 }, true); } };
  }
  /* @detail @rack */
  window.wfRackGo = function (id) { var v = views(), o = orderById(v, id); if (!o) { window.closeModal(); return; } if (spotGate(o.id)) return;
    dxKit(v, null).wfGo(o, wfUiFor(v, o)); };
  /* @detail @print */
  window.wfSlipOnly = function (id) { var v = views(), o = orderById(v, id); if (!o) { window.closeModal(); return; } dxKit(v, null).wfSlipOnly(o, wfUiFor(v, o)); };
  /* @detail @log — WHO DETAILED EACH PIECE */
  function detStamp(v, o, lines, actor) { var id = (op && op.tab === tab ? op.empId : null) || actor, e = id ? V2.employees.emp(v.staff, id) : null; return V2.detailedit.stampPieces(lines, o.lines || [], { id: id || '', name: e ? e.name : '' }, Date.now()); }
  var detSaved = null;
  /* @detail @fact @garment — the detail saved as ONE order.detailed under the person's PIN */
  function detSaveNow(opts) {
    opts = opts || {};
    var v = views(), o = detOrder(v); if (!o) return;
    var rate = taxRate(v, o.store); if (rate == null) { toast('No sales tax for this store in the price book yet', true); return; }
    var stale = det.fresh ? '' : V2.detailedit.draftStale(det.draft, o, det.base, function (lid) { var x = v.orders.filter(function (q) { return q.id !== o.id && !q.voided && q.status !== 'split' && (q.lines || []).some(function (l) { return l.lineId === lid; }); })[0]; return x ? x.number : null; });
    if (stale) { toast('⚠ ' + o.number + ' changed while it was open here — ' + stale + '. Nothing was saved, so nothing is charged twice. ' + (opts.leave ? 'Your edits were let go; open it again to redo them.' : 'Tap Discard my changes and open it again.'), true); if (opts.leave) { ls(detKey(o.id), null); det = null; } return; }
    var setP0 = !det.fresh && V2.detailedit.priceSet(o), setX = setP0 ? V2.detailedit.setChanges(det.draft, o) : '';
    if (setX) { toast('⚠ ' + o.number + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ' — its total is set, so ' + (setX === 'tag' ? 'a tag number is changed with 🏷️ New tag (it moves the garment’s whole history to the new number)' : 'a piece cannot be ' + (setX === 'add' ? 'added to it' : 'taken off it') + ' here — a new garment goes on 🆕 New separate order; to change the ticket itself, un-rack it first') + '. Nothing was saved.', true); return; }
    det.draft.orderUpcharges = det.draft.orderUpcharges.filter(function (u) { return !isDisc(u); }).concat(opts.discounts || discountsNow(o));
    if (typeof syncRedoAll === 'function') syncRedoAll(det.draft, o);
    var lines = det.draft.lines;
    lines.forEach(function (l) { if (l.spotStart) { var it0 = l.priceId ? V2.pricebook.item(v.pricebook, l.priceId) : null; dxKit(v, it0).pretreat(l, (Date.now() - l.spotStart) / 1000); delete l.spotStart; } });
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].hsl && !V2.pricing.validHsl(lines[i].hsl)) { toast('Piece ' + (i + 1) + ': a heat-seal tag is 8 digits starting with 1 or 2', true); det.mode = 'piece'; det.piece = i; render(); return; }
      if (lines[i].wfLbs === 0) { toast(o.kind === 'washfold' ? '🧺 Weigh the bag first — type its weight and press Enter (or tap ONE LOAD)' : 'Piece ' + (i + 1) + ': enter the wash & fold weight', true); det.mode = 'piece'; det.piece = i; render(); return; }
      var aWhy = V2.detailedit.askWhy(v.pricebook, lines[i], i); if (aWhy) { toast(aWhy, true); det.mode = 'piece'; det.piece = i; render(); return; }
      var dupI = lines[i].hsl ? detTagDupAt(lines.slice(0, i + 1), i, String(lines[i].hsl)) : -1;
      if (dupI >= 0) { toast('Piece ' + (i + 1) + ': tag ' + lines[i].hsl + ' is already on piece ' + (dupI + 1) + ' — one tag per garment; fix or remove one', true); det.mode = 'piece'; det.piece = i; render(); return; }
    }
    var openB = typeof detTagOpenBlock === 'function' ? detTagOpenBlock(v, o, lines) : null; if (openB) { toast(openB.says, true); det.mode = 'piece'; det.piece = openB.i; render(); return; }
    var bk = brandKit(); lines.forEach(function (l) { if (l.brand) l.brand = bk.brandCase(String(l.brand).trim()).slice(0, 80); });
    V2.detailedit.redoClean(lines);
    var descOpen = null; try { descOpen = det.open ? JSON.parse(det.open)[0] : null; } catch (e) { descOpen = null; }
    var descBack = V2.prefs.descsHold(lines);
    lines.forEach(function (l) { if (!l.lineId && !setP0) l.lineId = uid('p'); });
    V2.prefs.descsOnSave(lines, Array.isArray(descOpen) ? descOpen : (o.lines || []), function (id) { return V2.pricebook.item(v.pricebook, id); }, { cardOf: function (h) { return garmentFor(v, h, det.orderId); }, book: v.pricebook });    
    detStamp(v, o, lines, opts.actor);
    if (det.fresh) { if (!intakePromote(false)) { descBack(); return; } v = views(); o = detOrder(v); if (!o) { descBack(); return; } }
    var setP = V2.detailedit.priceSet(o), gLines = lines;
    var setGd = setP ? V2.detailedit.garmentDraft(V2.pricing.draftFromOrder(o), o, v.garments).lines : null, setBase = setP ? V2.prefs.descsOnSave(setGd, setGd, function (id) { return V2.pricebook.item(v.pricebook, id); }) : null;
    var setCh = setP ? V2.pricing.draftFromOrder(o).orderUpcharges : null;
    var setRp = setP && o.status === 'ready' && !opts.discounts ? V2.detailedit.setReprice(lines, o, v.pricebook, o.taxRate != null ? o.taxRate : rate, setCh, setBase) : null;
    if (setRp && setRp.moved && !opts.leave && !opts.setApply) { descBack(); detSetAsk(o, setRp, V2.detailedit.setFixWhy(o, v.money)); return; }
    if (setRp && setRp.moved && opts.setApply === 'ticket') {
      var setWhy = V2.detailedit.setFixWhy(o, v.money); if (setWhy) { descBack(); toast('⚠ ' + o.number + ' was not re-priced — ' + setWhy + '. Nothing was saved.', true); return; }
      if (!rec('order.detailed', o.id, Object.assign({ orderId: o.id }, setRp.payload, { setFix: Object.assign({ was: setRp.was }, Number.isInteger(o.readyAt) ? { readyAt: o.readyAt } : {}) }), opts.actor)) { descBack(); return; }
      V2.detailedit.garmentFacts(lines, v.pricebook, o.custId, v.garments, setBase).forEach(function (g) { rec('garment.set', g.hsl, g); });
      V2.setupfee.feeFacts(v, o, o.lines, lines).forEach(function (f) { rec(f.type, f.key, f.payload, opts.actor); });
      (det.newRem || []).forEach(function (t) { rec('order.reminder', o.id, { orderId: o.id, reminderId: uid('r'), text: t.slice(0, 500), auto: true }); }); det.newRem = [];
      toast('🧾 ' + o.number + ' re-priced while Ready: ' + money(setRp.was) + ' → ' + money(setRp.now) + ' — the customer is not texted; the bag\'s printed invoice still says ' + money(setRp.was));
      var rBack = det.from || 'detail'; ls(detKey(o.id), null); det = null; detSaved = 'card';
      if (typeof leaveTab === 'function') leaveTab(rBack); if (op && op.tab === tab) op.tab = rBack; tab = rBack; render(); syncNow(); return;
    }
    if (setP && (!opts.discounts || o.status === 'pickedup')) {
      var gn = 0; V2.detailedit.garmentFacts(lines, v.pricebook, o.custId, v.garments, setBase).forEach(function (g) { if (rec('garment.set', g.hsl, g)) gn++; });
      var wFix = V2.detailedit.wordsFix(o, lines, setBase, setRp && setRp.moved ? setRp.pieces : null)  , wOn = !!wFix && rec('order.set', o.id, { orderId: o.id, set: { words: wFix.words }, was: { words: wFix.was } }, opts.actor);
      toast((opts.said ? opts.said + ' · ' : '') + (wOn ? '🧾 ' + o.number + ' says it now (🖨 print its ticket again if you need it) · ' : '') + (gn ? '👕 ' + (gn === 1 ? 'Garment card' : gn + ' garment cards') + ' updated' : 'No garment card changed') + ' — ' + o.number + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ', its total stays ' + money(o.total || 0) + (setRp && setRp.pieces.some(function (p) { return p.typed; }) ? ' · 💲 the price typed by hand was not used' : '')   + (opts.leave && setRp && setRp.moved ? ' (to put ' + money(setRp.now) + ' on this ticket, open it and press 💾 Save)' : ''));
      var gBack = det.from || 'detail'; ls(detKey(o.id), null); det = null; detSaved = 'card'; if (opts.leave) { syncNow(); return; }
      if (typeof leaveTab === 'function') leaveTab(gBack); if (op && op.tab === tab) op.tab = gBack; tab = gBack; render(); syncNow(); return;
    }
    if (setP) lines = V2.pricing.draftFromOrder(o).lines;
    if (setP) det.draft.orderUpcharges = V2.pricing.draftFromOrder(o).orderUpcharges.filter(function (u) { return !isDisc(u); }).concat(opts.discounts || discountsNow(o));
    var b = V2.pricing.repriceKeep(o, setP ? { lines: lines, orderUpcharges: det.draft.orderUpcharges } : det.draft, rate);
    if (!rec('order.detailed', o.id, Object.assign({ orderId: o.id }, b.payload), opts.actor)) { descBack(); if (opts.discounts) syncDiscounts(det.draft, o); return; }
    detSaved = o.id;
    var spIds = spotFromTimer(lines, o), spNo = lines.filter(function (l) { return l.toSpot && l.lineId && spIds.indexOf(l.lineId) < 0 && !(o.atSpot && o.atSpot[l.lineId]); }).map(function (l) { return l.lineId; });
    if (spIds.length) rec('order.spotting', o.id, { orderId: o.id, lineIds: spIds, on: true, via: 'spotting timer' }, opts.actor);
    if (o.detailStore == null && lines.some(function (l) { return l.priceId; })) rec('order.set', o.id, { orderId: o.id, set: { detailStore: Number(store()) || 1 } }, opts.actor);
    if (setP) V2.detailedit.garmentFacts(gLines, v.pricebook, o.custId, v.garments, setBase).forEach(function (g) { rec('garment.set', g.hsl, g); });
    else gLines.forEach(function (l) {
      var had = l && l.hsl ? V2.garments.of(v.garments, l.hsl) : null, g = V2.prefs.garmentOf(l, v.pricebook, o.custId, had); if (!g) return;
      if (!had || JSON.stringify(V2.garments.KEYS.map(function (k) { return had[k] == null ? null : had[k]; })) !== JSON.stringify(V2.garments.KEYS.map(function (k) { return g[k] == null ? null : g[k]; }))) rec('garment.set', g.hsl, g);
    });
    V2.setupfee.feeFacts(v, o, o.lines, lines).forEach(function (f) { rec(f.type, f.key, f.payload, opts.actor); });
    (det.newRem || []).forEach(function (t) { rec('order.reminder', o.id, { orderId: o.id, reminderId: uid('r'), text: t.slice(0, 500), auto: true }); });
    det.newRem = [];
    toast((opts.said ? opts.said + ' · ' : '') + o.number + ' detailed: ' + money(b.priced.totalCents) + ' (tax ' + money(b.payload.taxCents) + ')' + (spNo.length ? ' · 🧴 Not sent to spotting — ' + spotDoneWhy(Object.assign({}, o, { lines: lines }), spNo)   + ', then send ' + (spNo.length === 1 ? 'it' : 'them') + ' with 🧴 To spotting' : ''), !!spNo.length);
    if (opts.stay) { var vS = views(), oS = detOrder(vS) || o, gS = V2.detailedit.garmentDraft(V2.pricing.draftFromOrder(oS), oS, vS.garments); det.base = V2.detailedit.draftBase(oS); det.open = JSON.stringify([gS.lines, gS.orderUpcharges]); descBack(true); detKeep(); render(); syncNow(); return; }
    var dBoard = det.board || ''; ls(detKey(o.id), null); det = null; if (opts.leave) { syncNow(); return; }
    if (typeof leaveTab === 'function') leaveTab('home'); if (op && op.tab === tab) op.tab = 'home'; tab = 'home'; render(); if (typeof homeBoardAgain === 'function') homeBoardAgain(dBoard); syncNow();    
  }
/* @detail @price @permission — detailing: what its buttons do, and prices checked again (src/app/28-detail-actions.js) */
  /* @detail @price @hub */
  function repriceCheck(o, emp, go) {
    hubPost('/v2/reprice-check', { orderId: o.id, was: o.total, readyAt: Number.isInteger(o.readyAt) ? o.readyAt : null, actor: emp.id }).then(function (j) {
      if (j && j.ok) { go(); return; }
      toast('⚠ ' + o.number + ' was not re-priced — ' + ((j && j.error) || 'the hub said no') + '. Nothing was changed.', true);
    }).catch(function () { toast('⚠ ' + o.number + ' was not re-priced — the hub could not be reached, and a re-price needs its yes. Nothing was changed; try again, or choose Garment card only.', true); });
  }
  /* @detail @price @render — the question a price-moving change on a Ready ticket asks */
  function detSetAsk(o, rp, why) {
    var lis = rp.pieces.map(function (p) { return '<li>Piece ' + p.n + ' · ' + esc(p.desc) + ': ' + money(p.wasCents) + ' → ' + money(p.nowCents) + '</li>'; }).join('');
    var tix = '🧾 This ticket too — re-price ' + money(rp.was) + ' → ' + money(rp.now);
    window.__v1modal('<h2>👕 This ticket, or its next visit?</h2><p><b>' + esc(o.number) + '</b> is Ready at <b>' + money(rp.was) + '</b>. What you changed prices it at <b>' + money(rp.now) + '</b>:</p><ul>' + lis + '</ul>' +
      (why ? '<p class="muted">🧾 Not on this ticket: ' + esc(why) + '.</p>' : '') + (rp.pieces.some(function (p) { return p.typed; }) ? '<p>💲 <b>A price typed by hand is only for this ticket.</b> The garment card does not keep it.</p>' : '') +
      '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">' + (why ? '<button class="btn" disabled>' + tix + '</button>' : '<button class="btn green" data-act="det-set-ticket">' + tix + '</button>') +
      '<button class="btn" data-act="det-set-card">👕 Garment card only — for its next visit (this ticket stays ' + money(rp.was) + ')</button><button class="back" onclick="closeModal()">Cancel</button></div>' +
      '<p class="muted" style="margin-top:8px">Re-pricing asks for a PIN that can un-rack. It keeps the ticket Ready on its spot, does not text the customer and does not reprint the bag\'s invoice.</p>');
  }
  /* @detail @fact */
  function detSaveOnLeave() {
    if (!det) return true;
    var v = views(), o = detOrder(v); if (!o) return true;
    var d = det.draft, has = d.lines.length || d.orderUpcharges.some(function (u) { return u.basis !== 'percent' && !isDisc(u); });
    if (!has) return true;
    if (!det.fresh) { var was = V2.detailedit.garmentDraft(draftFromOrder(o), o, v.garments), dS = JSON.stringify([d.lines, d.orderUpcharges]); if (dS === JSON.stringify([was.lines, was.orderUpcharges]) || (det.open && dS === det.open)) return true; }
    var wfWait = d.lines.filter(function (l) { return l.wfLbs === 0 && !l.wfLoad; }).length;
    if (wfWait && wfWait === d.lines.length) { detKeep(); return true; }
    if (!det.fresh && !V2.detailedit.canEdit(o) && V2.detailedit.draftStale(d, o, det.base)) { ls(detKey(o.id), null); det = null;
      toast('⚠ ' + o.number + ' was ' + (o.voided ? 'voided' : o.status === 'split' ? 'split into its bags' : 'picked up') + ' at another station while it was open here, so what you typed on it was not saved' + (o.status === 'pickedup' && !o.voided ? '. For the garment card, open the ticket, type it there and press 💾 Save to the garment card' : ''), true); return true; }
    if (!det.fresh && !V2.detailedit.canEdit(o)) { detKeep(); toast('⚠ ' + o.number + ' was ' + (o.voided ? 'voided' : o.status === 'split' ? 'split into its bags' : 'picked up') + ', so leaving did not change it — your edits are kept on this computer' + (o.status === 'pickedup' && !o.voided ? '; open it and press 💾 Save to the garment card to keep them on the garment card (its price never changes)' : ''), true); return true; }
    for (var i = 0; i < d.lines.length; i++) { var l = d.lines[i];
      if (!l.happyBag && !l.priceId && !(Number(l.baseCents) > 0) && !(Number(l.cents) > 0) && l.wfLbs == null && !l.wfLoad) { toast('Piece ' + (i + 1) + ' is not finished — choose what it is (or remove it). Detail saves when you leave, so it stays open until then.', true); det.mode = 'piece'; det.piece = i; render(); return false; } }
    if (!det.fresh && V2.detailedit.typedLoose(d.lines, o) && !V2.detailedit.draftStale(d, o, det.base)) { detSaveNow({}); return !det; }
    detSaveNow({ leave: true, said: '💾 Saved as you left Detail' });
    return !det;
  }
  /* @detail @price @input @permission */
  function detRedo(v, on) {
    var vv = v || views(), l = det && det.draft.lines[det.piece], o = det ? detOrder(vv) : null; if (!l || !o) return;
    if (!det.fresh && V2.detailedit.priceSet(o)) { toast('🔒 ' + o.number + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ' — its total is set, so a Redo goes on a new ticket (🆕 New separate order). Nothing changed.', true); return; }
    if (!on && o.redoAll) { toast('🔁 The whole of ' + o.number + ' is a Redo — the owner takes it off at Whole-order upcharges (↩ Charge it again). Nothing changed.', true); return; }
    if (!on) { var hs = String(l.hsl || '').trim(), r0 = V2.detailedit.redoSet(l, false, vv.pricebook, { returning: !!(hs && V2.pricing.validHsl(hs) && tagSeenBefore(hs, det.piece)) });
      toast(r0.said, !!r0.bad || !!(r0.dropped && r0.dropped.length)); if (r0.bad) return; detKeep(); render(); return; }
    var no = V2.detailedit.redoNo(l); if (no) { toast(no, true); return; }
    var oid = det.orderId, pi = det.piece, lid = l.lineId;
    var mark = function (emp, v2) {
      var l2 = det && det.orderId === oid ? det.draft.lines[pi] : null;
      if (!l2 || (lid ? l2.lineId !== lid : l2 !== l)) { toast('⚠ That piece is no longer open on Detail — nothing was marked. Open it and tap 🔁 Redo again.', true); return; }
      var r = V2.detailedit.redoSet(l2, true, (v2 || vv).pricebook, { by: { id: emp.id, name: emp.name } });
      toast(r.said, !!r.bad); if (r.bad) return;
      detKeep(); render();
      setTimeout(function () { var w = document.getElementById('dlredowhy'); if (w) w.focus(); }, 0);
    };
    var me = detRedoMe(vv); if (me) { mark(me, vv); return; }
    pinAsk({ title: '🔁 Redo — no charge', sub: 'Piece ' + (pi + 1) + ' (' + pieceName(l, vv.pricebook) + ') on ' + o.number + ' costs nothing. A manager or the owner approves a Redo with their PIN — it is written down under their name.', ok: '🔁 Approve the Redo', need: V2.detailedit.REDO_NEEDS, gate: 'redo ' + o.number, go: function (emp, v2) { mark(emp, v2); } });
  }
  /* @detail @price @input @permission */
  function detTyped(act) {
    var v = views(), o = det ? detOrder(v) : null, l = det && det.draft.lines[det.piece]; if (!l || !o) return true;
    if (act === 'det-typed-x') { det.typed = null; render(); return true; }
    var no = function (vv) { var l1 = det && det.draft.lines[det.piece]; return V2.detailedit.typedNo(l1, l1 && l1.priceId ? V2.pricebook.item(vv.pricebook, l1.priceId) : null, det.fresh ? null : detOrder(vv), vv.money, !!det.fresh, withAll(vv).orders); }, w0 = no(v); if (w0) { toast(w0, true); return true; }
    if (act === 'det-typed') { det.typed = { lid: l.lineId || '', price: Number.isInteger(l.typedWas) ? (l.baseCents / 100).toFixed(2) : '', why: l.typedWhy || '' }; render(); setTimeout(function () { var a = document.getElementById('dltprice'); if (a) a.focus(); }, 0); return true; }
    if (act === 'det-typed-off') { var r0 = V2.detailedit.typedSet(l, null); toast(r0.said, !!r0.bad); det.typed = null; detKeep(); render(); return true; }
    var f = det.typed || {}, c = V2.detailedit.priceCents(f.price), t = V2.detailedit.typedSet(JSON.parse(JSON.stringify(l)), c || null, f.why, { id: 'x' }); if (!c) { toast('Type a price from $0.01 to $1,000', true); return true; } if (t.bad) { toast(t.said, true); return true; }
    var oid = det.orderId, pi = det.piece, lid = l.lineId, why = f.why;
    pinAsk({ title: '💲 ' + money(c) + ' for this piece', sub: 'Piece ' + (pi + 1) + ' (' + pieceName(l, v.pricebook) + ') on ' + o.number + ': ' + money(l.baseCents) + ' → ' + money(c) + '. Someone who may change prices enters their PIN — it goes on the Activity log under their name.', ok: '💲 Use this price', need: V2.detailedit.TYPED_NEEDS, gate: 'typed price ' + o.number, go: function (emp, v2) {
      var l2 = det && det.orderId === oid && det.piece === pi ? det.draft.lines[pi] : null; if (!l2 || (lid ? l2.lineId !== lid : l2 !== l)) { toast('⚠ That piece is no longer open on Detail — no price was changed. Open it and type it again.', true); return; }
      var n2 = no(v2 || views()); if (n2) { toast(n2, true); return; } var r = V2.detailedit.typedSet(l2, c, why, { id: emp.id, name: emp.name }, !det.fresh && o.status === 'ready'); toast(r.said, !!r.bad); if (r.bad) return; det.typed = null; detKeep(); render(); } });
    return true;
  }
  /* @detail @input — every Detail button */
  function detAct(act, b) {
    var v, book, l, up, r;
    if (act === 'det-open') { if (det && det.orderId !== b.dataset.id && !detSaveOnLeave()) return true; detOpen(b.dataset.id, b.dataset.look ? { look: true } : undefined); deAtPiece(b.dataset.id, b.dataset.i); return true; }
    if (!det) return false;
    if (/^det-(save|piece-done|piece-next|item|add|edit|change)$/.test(act) && attnHold()) return true;
    if (!det.fresh && (/^det-(add|bulk|remove|bagwf|oc|wfload|wfsave)$/.test(act) || (act === 'det-oc-del' && !isDisc(det.draft.orderUpcharges[Number(b.dataset.i)])))) {
      var sO = detOrder(views()); if (sO && V2.detailedit.priceSet(sO)) { toast('🔒 ' + sO.number + ' is ' + (sO.status === 'pickedup' ? 'picked up' : 'Ready') + ' — its total is set, so ' + (/^det-(oc|oc-del)$/.test(act) ? 'its charges stay as they were racked' : /^det-wf/.test(act) ? 'its weight stays as it was racked' : 'no piece goes on or comes off it here') + '. A new garment goes on 🆕 New separate order; to change the ticket itself, un-rack it first.', true); return true; }
    }
    if (act === 'det-pickup') { var dpo = orderById(views(), b.dataset.id); if (!dpo || !detLeaveTo('customers')) return true; pick.cust = dpo.custId; pick.order = null; render(); window.scrollTo(0, 0); return true; }
    if (act === 'det-flag') { det.mode = 'order'; det.piece = null; det.pending = null; ovFlag = String(b.dataset.id) + ':' + b.dataset.i; detKeep(); render(); window.scrollTo(0, 0); return true; }
    if (act === 'det-close') { var back = det.from || 'detail', cBoard = det.board || ''; if (!detSaveOnLeave()) return true; if (det) { intakeDraftLeave(); detKeep(); det = null; } if (op && op.tab === tab) op.tab = back; tab = back; render(); if (back === 'home' && typeof homeBoardAgain === 'function') homeBoardAgain(cBoard); return true; }    
    if (act === 'det-discard') { try { var dAb = orderById(views(), det.orderId), cAb = dAb ? views().customers.filter(function (x) { return x.id === dAb.custId; })[0] : null; trail('detail-abandoned', cAb ? ((cAb.first || '') + ' ' + (cAb.last || '')).trim() : '', { cid: dAb && dAb.custId, order: dAb && dAb.number }); } catch (e) {} ls(detKey(det.orderId), null); det = null; tab = 'detail'; toast('Changes discarded — nothing was recorded'); render(); return true; }
    if (act === 'det-add') { detOpenPiece(det.draft.lines.length); return true; }
    if (act === 'det-edit') { det.cardView = null; detOpenPiece(Number(b.dataset.i)); return true; }
    if (act === 'det-card') { var ci = Number(b.dataset.i); det.cardView = ci; det.fullForm = null; detOpenPiece(ci, true); return true; }    
    if (act === 'det-remove') { dwKit().remove(Number(b.dataset.i)); return true; }
    if (act === 'det-back') { det.mode = det.draft.lines[det.piece] ? 'piece' : 'order'; render(); return true; }
    if (act === 'det-garhist') { window.go('garment', { hsl: String(b.dataset.h || '') }); return true; }
    if (act === 'det-wfsave') { detWfSave(b.dataset.i); return true; }
    if (act === 'det-wffocus') { det.mode = 'order'; det.piece = null; render(); var wfe = document.getElementById('wfw'); if (wfe) { try { wfe.focus(); wfe.select(); } catch (e) {} } return true; }
    if (act === 'det-spot-start' && b.dataset.now === '1') { detSpotNow(); return true; }
    if (act === 'det-spot-stop' && b.dataset.save === '1') { detSpotStopSave(); return true; }
    if (act === 'det-wfload' || act === 'det-stain' || act === 'det-stain-rm' || act === 'det-spot-start' || act === 'det-spot-stop') {
      var dv = views(), dl = det.draft.lines[act === 'det-wfload' && b.dataset.i != null && b.dataset.i !== '' ? Number(b.dataset.i) : det.piece]; if (!dl) return true; var dk = dxKit(dv, dl.priceId ? V2.pricebook.item(dv.pricebook, dl.priceId) : null), msg = '';
      if (act === 'det-wfload') { var wne = b.dataset.i != null && document.getElementById('wfnote'); msg = dk.wfLoad(dl, wne ? wne.value : (dl.wfNote || '')); }
      else if (act === 'det-stain') { var se = document.getElementById('dp-stain'); msg = dk.addStain(dl, se ? se.value : '', b.dataset.nr === '1'); }
      else if (act === 'det-stain-rm') dk.removeStain(dl, Number(b.dataset.si));
      else if (act === 'det-spot-start') { var dso = det.fresh ? null : detOrder(dv); if (dso && V2.detailedit.priceSet(dso)) { dl.spotStart = Date.now(); detKeep(); render(); return true; }
        if (dso && (dl.lineId ? V2.split.lineDone(dso, dl) : dso.status === 'assembled')) { toast('🧴 Not sent to spotting — ' + (dl.lineId ? spotDoneWhy(Object.assign({}, dso, { lines: det.draft.lines }), [dl.lineId]) : 'a new piece on ' + dso.number + ', which is already assembled — un-assemble the ticket first (↩📦 Un-assemble on the order)') + ', then start the timer', true); return true; }    
        dl.spotStart = Date.now(); dl.toSpot = true; msg ='🧴 Timer running — this piece goes to spotting when the detail is saved (it comes back when it is scanned onto a bay at Assembly)'; }
      else msg = dk.spotStop(dl);
      if (msg) toast(msg); detKeep(); render(); return true;
    }
    if (act === 'det-ret-edit') { var rf = b.dataset.f || ''; det.fullForm = det.piece; dwKit().openAll(det.piece);
      if (rf === 'item') { det.mode = 'pick'; det.pending = null; render(); window.scrollTo(0, 0); return true; }
      render(); setTimeout(function () { var sel = { hsl: '#dlhsl', desc: '#dld', color: '#dlcolor', pattern: '#dlpattern', brand: '#dlbrand', issue: '[data-dp="issue"]', note: '[data-dp="note"]'  , damage: '#dp-stain' }[rf], fe = sel ? document.querySelector(sel) : null; if (fe) { fe.focus(); try { fe.scrollIntoView({ block: 'center' }); } catch (e) {} } else if (rf === 'up') { var uh = document.querySelector('[data-act="det-up"]'); if (uh) try { uh.scrollIntoView({ block: 'center' }); } catch (e) {} } }, 0); return true; }
    if (act === 'det-change') { det.mode = 'pick'; det.pending = null; render(); window.scrollTo(0, 0); return true; }
    if (act === 'det-hslnew') { var hl = det.draft.lines[det.piece], vH = views(); if (!hl || !/^[12][0-9]{7}$/.test(String(hl.hsl || '').trim())) { toast('No heat-seal on this piece yet — scan one first', true); return true; }
      hslKit(vH, op ? V2.employees.emp(vH.staff, op.empId) : null).hslRetagAsk(String(hl.hsl).trim(), { oid: det.orderId, i: det.piece }); return true; }
    if (act === 'det-sv') { det.sv = b.dataset.sv || ''; render(); return true; }
    if (act === 'det-item') { detPickItem(b.dataset.id); return true; }
    if (act === 'det-piece-done') { if (!dePieceOk()) return true; det.mode = 'order'; det.piece = null; det.pending = null; detKeep(); render(); window.scrollTo(0, 0); return true; }
    if (act === 'det-piece-next') { if (!dePieceOk()) return true; detKeep(); dwKit().saveAndNext(det.piece); return true; }
    if (act === 'det-wz-next') { dwKit().next(det.piece); return true; }
    if (act === 'det-wz-prev') { dwKit().prev(det.piece); return true; }
    if (act === 'det-wz-updone') { dwKit().upDone(det.piece); return true; }
    if (act === 'det-save') { detFinish(); return true; }
    if (act === 'det-note-edit') { detNoteEdit(); return true; }
    if (act === 'det-set-card') { window.closeModal(); detSaveNow({ setApply: 'card' }); return true; }
    if (act === 'det-set-ticket') { var oT = detOrder(views()); if (!oT) return true; window.closeModal();
      pinAsk({ title: '🧾 Re-price ' + oT.number, sub: 'This Ready ticket is priced again from what you changed. It stays Ready on its spot; the customer is not texted.', ok: 'Re-price it', need: 'unrack', gate: 're-price ' + oT.number, go: function (emp) { repriceCheck(oT, emp, function () { if (!det || det.orderId !== oT.id) { toast('⚠ ' + oT.number + ' was not re-priced — it is no longer open on Detail. Nothing was changed; open it and press Save again.', true); return; } detSaveNow({ setApply: 'ticket', actor: emp.id }); }); } }); return true; }
    if (det.fresh && (act === 'det-rem-add' || act === 'det-bagwf' || act === 'det-disc') && intakeDraftAct(act)) return true;
    if (act === 'det-rem-add') { var rt = String((document.getElementById('det-rem') || {}).value || '').trim(); if (!rt) { toast('Type the reminder first', true); return true; } if (rec('order.reminder', det.orderId, { orderId: det.orderId, reminderId: uid('r'), text: rt.slice(0, 500) })) { toast('Reminder added'); render(); syncNow(); } return true; }
    v = views(); book = v.pricebook;
    if (act === 'det-up') {
      l = det.draft.lines[det.piece]; up = book.upcharges.filter(function (u) { return u.upId === b.dataset.up; })[0]; if (!l || !up) return true;
      r = V2.pricing.toggleLineUpcharge(l, up, { hslFeeElsewhere: hslFeeElsewhere });
      if (r.refused) toast(r.refused, true); else if (r.needAmount) det.pending = { kind: 'line', upId: up.upId, amount: '', reason: '' }; else { det.draft.lines[det.piece] = r.line; if (r.note) toast(r.note); }
      var fl = det.draft.lines[det.piece], feeAsk = !r.refused && !r.needAmount && V2.setupfee.isFee(up) && V2.setupfee.hasFee(fl) && fl.hsl && V2.pricing.validHsl(fl.hsl) && fl.rollOk !== fl.hsl && !garmentFor(v, fl.hsl, det.orderId) && !tgPick && !ntPick;
      detKeep(); render(); if (det.pending) setTimeout(function () { var a = document.querySelector('[data-dm="amount"]'); if (a) a.focus(); }, 0);
      if (feeAsk) tagRollAsk(v, det.piece, fl.hsl, 'fee');
      return true;
    }
    if (act === 'det-notag') { var nl = det.draft.lines[det.piece]; if (!nl && det.piece === det.draft.lines.length) { nl = { desc: '', baseCents: 0, upcharges: [], lineId: uid('p') }; det.draft.lines.push(nl); } if (!nl) return true; var nit = nl.priceId ? V2.pricebook.item(v.pricebook, nl.priceId) : null; toast(dxKit(v, nit).noTag(nl)); nl.upcharges = (nl.upcharges || []).filter(function (u) { return !V2.pricing.isNewHslFee(u); }); dwKit().noTag(); detKeep(); render(); return true; }
    if (act === 'det-redo') { detRedo(v, b.dataset.on === '1'); return true; }
    if (act === 'det-bulk') { window.__baPick = null; bulkKit().bulkOpen(); setTimeout(function () { var q = document.getElementById('baq'); if (q) q.focus(); }, 0); return true; }
    if (act === 'det-bagwf') {
      var wo = detOrder(v); if (!wo) return true;
      var wr = V2.detailextras.kitFor(book, { number: wo.number }).bagIsWF(wo, det.draft, function (m) { return window.confirm(m); });
      if (wr.kind && rec('order.set', wo.id, { orderId: wo.id, set: { kind: 'washfold' } }) && rec('order.noted', wo.id, { orderId: wo.id, note: wr.note })) { wr.line.wfLbs = 0;   det.draft.lines = [wr.line]; det.piece = null; det.mode = 'order'; detKeep(); toast(wr.msg); syncNow(); }
      else if (wr.msg) toast(wr.msg, true);
      render(); return true;
    }
    if (act === 'det-alt') {
      var ae = document.getElementById('altprice'), ao = detOrder(v);
      var am = V2.detailextras.kitFor(book, { number: ao ? ao.number : '' }).alterationsPrice(det.draft, ae ? ae.value : 0); if (am === V2.pricing.TYPED_AMOUNT_WHY) { toast(am, true); return true; } toast(am); detKeep(); render(); return true;
    }
    if (act === 'det-alt-off') { detAltOff(v); return true; }
/* @detail — detailing: what a scan does (src/app/29-detail-scan.js) */
    if (act === 'det-oc') {
      up = book.upcharges.filter(function (u) { return u.upId === b.dataset.up; })[0]; if (!up) return true;
      r = V2.pricing.toggleOrderCharge(det.draft.orderUpcharges.filter(function (u) { return !isDisc(u); }), up, { book: book });
      if (r.needAmount) det.pending = { kind: 'order', upId: up.upId, amount: '', reason: '', unit: '$' }; else det.draft.orderUpcharges = r.orderUpcharges.concat(det.draft.orderUpcharges.filter(isDisc));
      detKeep(); render(); if (det.pending) setTimeout(function () { var a = document.querySelector('[data-dm="amount"]'); if (a) a.focus(); }, 0); return true;
    }
    if (act === 'det-oc-del') {
      var gone = det.draft.orderUpcharges[Number(b.dataset.i)]; if (!gone) return true;
      if (!isDisc(gone)) { det.draft.orderUpcharges.splice(Number(b.dataset.i), 1); detKeep(); render(); return true; }
      var od = detOrder(views());
      pinAsk({ title: 'Take the discount off ' + (od ? od.number : ''), ok: 'Take it off', ownerOnly: true, ownerMsg: 'A discount comes off only with an owner PIN', gate: 'owner gate — DISCOUNT OFF ' + (od ? od.number : ''),
        go: function (owner, v2) { var o4 = detOrder(v2); if (!o4) return; var left = discountsNow(o4), k = left.map(function (x) { return JSON.stringify(x); }).indexOf(JSON.stringify(gone)); if (k >= 0) left.splice(k, 1); detSaveNow({ discounts: left, actor: owner.id, stay: true, said: 'Discount taken off by ' + owner.name }); } });
      return true;
    }
    if (act === 'det-redoall') { var ra0 = detOrder(views()); if (!ra0) return true; var no0 = V2.detailedit.redoAllNo(ra0, paidOn(views(), ra0)); if (no0) { toast(no0, true); return true; } det.redoAsk = det.redoAsk === ra0.id ? null : ra0.id; render(); if (det.redoAsk) setTimeout(function () { var w = document.getElementById('det-redowhy'); if (w) w.focus(); }, 0); return true; }
    if (act === 'det-redoall-x') { det.redoAsk = null; render(); return true; }
    if (act === 'det-redoall-go') {
      var rv = views(), ro = detOrder(rv); if (!ro) return true;
      var rno = V2.detailedit.redoAllNo(ro, paidOn(rv, ro)); if (rno) { toast(rno, true); return true; }
      var rwhy = String((document.getElementById('det-redowhy') || {}).value || '').replace(/[<>]/g, '').trim().slice(0, 200) || 'Redo', rid = ro.id;
      pinAsk({ title: '🔁 Redo ' + ro.number + ' — no charge', sub: rwhy + '. Every piece and order charge comes off. The owner’s PIN does it now; anyone else’s sends the owner a request.', ok: 'Redo it, or send the request', gate: 'REDO ' + ro.number,
        go: function (emp, v2) {
          if (det && det.fresh && det.fresh.id === rid) { redoAllFresh(emp, rwhy); return; }
          var o6 = orderById(v2, rid); if (!o6 || !det || det.orderId !== rid) { toast('⚠ ' + (o6 ? o6.number : 'That order') + ' is no longer open on Detail — nothing changed', true); return; }
          var no6 = V2.detailedit.redoAllNo(o6, paidOn(v2, o6)); if (no6) { toast(no6, true); return; }
          det.redoAsk = null;
          if (V2.staff.isOwner(emp)) {
            if (!rec('order.redoSet', rid, { orderId: rid, on: true, reason: rwhy, by: String(emp.name || '—').slice(0, 80), byId: emp.id }, emp.id)) return;
            syncRedoAll(det.draft, orderById(views(), rid) || o6);
            if (det.draft.lines.length) detSaveNow({ actor: emp.id, stay: true, said: '🔁 Redo — ' + o6.number + ' is no charge — ' + emp.name });
            else { toast('🔁 Redo — ' + o6.number + ' is no charge — ' + emp.name + '. Every piece put on it is a Redo too'); render(); }
          } else if (rec('order.redoRequested', rid, { orderId: rid, reason: rwhy, by: String(emp.name || '—').slice(0, 80), byId: emp.id }, emp.id)) { toast('🔁 Redo request sent — an owner can approve it from any station'); render(); }
        } });
      return true;
    }
    if (act === 'det-redoall-off') {
      var fo = detOrder(views()); if (!fo || !fo.redoAll) return true; var fid = fo.id;
      pinAsk({ title: '↩ Charge ' + fo.number + ' again', sub: 'The Redo comes off: each piece is charged again. Rush or any other order charge goes back on only if you tap it.', ok: '↩ Charge it again', ownerOnly: true, ownerMsg: 'A Redo comes off only with an owner PIN', gate: 'owner gate — REDO OFF ' + fo.number,
        go: function (owner, v2) {
          if (det && det.fresh && det.fresh.id === fid && det.fresh.redoAll) { delete det.fresh.redoAll; var r9 = V2.detailedit.redoAllOff(det.draft, v2.pricebook, { returningOf: function (l, i) { var hs = String(l.hsl || '').trim(); return !!(hs && V2.pricing.validHsl(hs) && tagSeenBefore(hs, i)); } }); detKeep(); toast(r9.said); render(); return; }
          var o8 = orderById(v2, fid); if (!o8 || !o8.redoAll || !det || det.orderId !== fid) { toast('Nothing changed — ' + (o8 ? o8.number + ' is not a Redo, or is no longer open here' : 'that order is gone')); render(); return; }
          if (!rec('order.redoSet', fid, { orderId: fid, on: false, by: String(owner.name || '—').slice(0, 80), byId: owner.id }, owner.id)) return;
          det.base = V2.detailedit.baseRepriced(det.base, orderById(views(), fid));
          var r8 = V2.detailedit.redoAllOff(det.draft, v2.pricebook, { returningOf: function (l, i) { var hs = String(l.hsl || '').trim(); return !!(hs && V2.pricing.validHsl(hs) && tagSeenBefore(hs, i)); } });
          detKeep();
          if (det.draft.lines.length) detSaveNow({ actor: owner.id, stay: true, said: r8.said }); else { toast(r8.said); render(); }
        } });
      return true;
    }
    if (act === 'det-disc') {
      var od2 = detOrder(views()); if (!od2) return true;
      var raw = V2.discountvoid.discountAmount(String((document.getElementById('disc-amt') || {}).value || '').replace(/[^0-9.]/g, '')), isPct = ((document.getElementById('disc-unit') || {}).value) === '%';
      var dwhy = String((document.getElementById('disc-why') || {}).value || '').trim() || 'Discount';
      var no = V2.discountvoid.discountCheck(det.draft, raw, isPct); if (no) { toast(no, true); return true; }
      var dl = V2.discountvoid.discountLabel({ amt: raw, isPct: isPct }, dollars);
      pinAsk({ title: 'Discount ' + dl + ' on ' + od2.number, sub: dwhy + '. The owner\'s PIN applies it now; anyone else\'s sends the owner a request.', ok: 'Apply, or send the request', gate: 'DISCOUNT ' + od2.number,
        go: function (emp, v2) {
          var o5 = detOrder(v2); if (!o5) return;
          if (V2.staff.isOwner(emp)) {
            var withD = V2.discountvoid.applyDiscount({ lines: [], orderUpcharges: discountsNow(o5) }, raw, isPct, dwhy, v2.pricebook).orderUpcharges;
            var discWas = JSON.stringify(discountsNow(o5));
            detSaveNow({ discounts: withD, actor: emp.id, stay: true, said: 'Discount ' + dl + ' applied — ' + emp.name });
            var o6 = detOrder(views());
            if (o6 && o6.discountReq && o6.discountReq.status === 'pending' && JSON.stringify(discountsNow(o6)) !== discWas) rec('order.discountDecided', o6.id, { orderId: o6.id, status: 'approved', by: emp.name.slice(0, 80), byId: emp.id }, emp.id);
          } else if (o5.discountReq && o5.discountReq.status === 'pending') toast('A discount request for ' + o5.number + ' is already waiting on the owner');
          else if (rec('order.discountRequested', o5.id, { orderId: o5.id, amt: raw, isPct: isPct, reason: dwhy.slice(0, 200), by: emp.name.slice(0, 80), byId: emp.id }, emp.id)) toast('🎟 Discount request sent — an owner can approve it from any station');
          render();
        } });
      return true;
    }
    if (act.indexOf('det-typed') === 0) return detTyped(act);
    if (act === 'det-pend-cancel') { det.pending = null; render(); return true; }
    if (act === 'det-pend-ok') {
      var p = det.pending; if (!p) return true; up = book.upcharges.filter(function (u) { return u.upId === p.upId; })[0]; if (!up) { det.pending = null; render(); return true; }
      var amt = String(p.amount || '').replace(/[^0-9.]/g, ''), reason = String(p.reason || '').trim() || up.name;
      if (p.kind === 'line') {
        r = V2.pricing.toggleLineUpcharge(det.draft.lines[det.piece], up, { amountCents: toCents(amt), reason: reason, hslFeeElsewhere: hslFeeElsewhere });
        if (r.needAmount) { toast(V2.pricing.TYPED_AMOUNT_WHY, true); return true; } det.draft.lines[det.piece] = r.line;
      } else {
        r = V2.pricing.toggleOrderCharge(det.draft.orderUpcharges.filter(function (u) { return !isDisc(u); }), up, p.unit === '%' ? { percent: Number(amt), reason: reason, book: book } : { amountCents: toCents(amt), reason: reason, book: book });
        if (r.needAmount) { toast(p.unit === '%' ? 'Enter a percent from 0 to 100' : V2.pricing.TYPED_AMOUNT_WHY, true); return true; } det.draft.orderUpcharges = r.orderUpcharges.concat(det.draft.orderUpcharges.filter(isDisc));
      }
      det.pending = null; detKeep(); render(); return true;
    }
    return false;
  }
  document.addEventListener('input', function (ev) {
    var t = ev.target; if (!det || !t || !t.dataset) return;
    if ((t.id === 'det-tag' || t.dataset.dp === 'hsl') && attnHold()) { t.value = (det.draft.lines[det.piece] || {}).hsl || ''; return; }
    if (t.id === 'wfw' || t.id === 'wfnote') { detWfType(t); return; }
    if (t.id === 'det-tag') {
      var dg = t.value.replace(/[^0-9]/g, '').slice(0, 8); if (t.value !== dg) t.value = dg;
      if (dg.length === 8 && V2.pricing.validHsl(dg)) {
        if (tagAskOpen()) { t.value = ''; return; }
        var vt = views(), ot = detOrder(vt), ct = vt.customers.filter(function (x) { return x.id === (ot || {}).custId; })[0];
        var opT = typeof tagOpenOn === 'function' ? tagOpenOn(vt, dg, det.orderId) : null; if (opT) { t.value = ''; toast(tagOpenSays(vt, dg, opT), true); return; }
        var gt = garmentFor(vt, dg, det.orderId), ow = tagOwnerOther(vt, gt, ot); if (ow) { tagOwnerAsk(vt, det.piece, dg, gt, ow, ot); return; }
        if (!gt && V2.setupfee.hasFee(det.draft.lines[det.piece]) && tagRollAsk(vt, det.piece, dg)) return;
        var ln = det.draft.lines[det.piece] || { desc: '', baseCents: 0, upcharges: [], lineId: uid('p') }; ln.hsl = dg;
        if (gt) { var tr = V2.prefs.onTag(ln, gt, null, ct, vt.pricebook, { hslFree: vt.pricebook.hslFree, itemOf: function (id) { return V2.pricebook.item(vt.pricebook, id); }, returning: tagSeenBefore(dg, det.piece) }); ln = tr.line; ln.recalled = dg; toast('Returning garment recognized'); }
        det.draft.lines[det.piece] = ln; dwKit().tagIn(det.piece, gt); if (ln.priceId) det.mode = 'piece'; detKeep(); render();
        setTimeout(function () { var fx = document.querySelector(ln.priceId ? '[data-dp="brand"]' : '#detq'); if (fx) fx.focus(); }, 0);
      }
      return;
    }
    if (t.id === 'detq') { det.q = t.value; var pos = t.selectionStart; render(); var n = document.getElementById('detq'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } return; }
    if (t.dataset.dm && det.pending) { det.pending[t.dataset.dm] = t.value; return; }
    if (t.dataset.dt) { if (det.typed) det.typed[t.dataset.dt] = t.value; return; }
    var k = t.dataset.dp, l = det.draft.lines[det.piece];
    if (!l && k === 'hsl' && /[0-9]/.test(t.value) && det.piece === det.draft.lines.length) { l = { desc: '', baseCents: 0, upcharges: [], lineId: uid('p') }; det.draft.lines.push(l); }
    if (!k || !l) return;
    if ((k === 'lbs' || k === 'wfnote') && !det.fresh && V2.detailedit.priceSet(detOrder(views()) || {})) { toast('🔒 Its price is set (Ready or picked up) — the weight stays as it was racked; un-rack it first to weigh it again', true); return; }
    if (k === 'desc') { descPin(l);   var dit = l.priceId ? V2.pricebook.item(views().pricebook, l.priceId) : null, dv = String(t.value || '').replace(/[<>]/g, '').trim().slice(0, 120); l.descWords = dv; if (l.descRead != null && !V2.prefs.readHolds(dv, l.descRead)) delete l.descRead;   l.desc = dv || (dit ? dit.name : 'Piece'); detKeep(); return; }    
    if (k === 'price') {
      var pv = views(); if (!V2.detailedit.askIt(pv.pricebook, l)) return;
      if (!det.fresh && V2.detailedit.priceSet(detOrder(pv) || {})) { toast('🔒 Its price is set (Ready or picked up) — un-rack it first to change it', true); return; }
      l.baseCents = V2.detailedit.priceCents(t.value);
      var pw0 = document.getElementById('dlpricewhy'); if (pw0) pw0.textContent = V2.detailedit.priceWhy(t.value);
      var pe0 = document.getElementById('dp-price'); if (pe0) pe0.textContent = money(V2.pricing.priceOrder({ lines: [l], orderUpcharges: [] }, 0).lineCents[0]);
      detKeep(); return;
    }
    if (k === 'hsl') {
      var d = t.value.replace(/\D/g, '').slice(0, 8), hBefore = l.hsl; if (t.value !== d) t.value = d; if (d) { l.hsl = d; delete l.noTag; } else delete l.hsl;
      if (det.tagNo) det.tagNo = false;
      var hBack = function () { var o0 = (typeof detOrder === 'function' && typeof views === 'function') ? detOrder(views()) : null, s0 = o0 && l.lineId ? (o0.lines || []).filter(function (x) { return x && x.lineId === l.lineId; })[0] || null : null;
        var keep = s0 && s0.hsl ? String(s0.hsl) : '';
        if (!keep && s0 && s0.noTag) l.noTag = true;
        if (keep && det.draft.lines.some(function (o1, i1) { return i1 !== det.piece && o1 && String(o1.hsl || '') === keep; })) keep = '';
        if (keep) l.hsl = keep; else delete l.hsl; t.value = keep; return s0; };
      var tagGoneSays = function () { if (det.draft.lines.indexOf(l) < 0) return ''; var pn = ' Piece ' + (det.piece + 1);
        return l.hsl ? pn + ' keeps its saved tag ' + l.hsl + '.' : (l.noTag ? '' : pn + ' has no tag now — scan its own tag (or mark it 📦 no-tag).'); };
      var dupAt = d.length === 8 ? detTagDupAt(det.draft.lines, det.piece, d) : -1;
      if (dupAt >= 0) { var dSv = hBack(); var cur = det.draft.lines[det.piece]; if (cur && det.piece === det.draft.lines.length - 1 && !dSv && !cur.hsl && !cur.priceId && !cur.brand && !cur.color && !(cur.upcharges || []).length) det.draft.lines.splice(det.piece, 1);
        t.value = '';
        (typeof toastGun === 'function' ? toastGun : toast)('🏷️ Tag ' + d + ' is already on piece ' + (dupAt + 1) + ' of this ticket — opening it.' + tagGoneSays(), true); detKeep(); detOpenPiece(dupAt, true); return; }
      if (d.length === 8 && V2.pricing.validHsl(d)) { var vo = views(), opP = typeof tagOpenOn === 'function' ? tagOpenOn(vo, d, det.orderId) : null; if (opP) {
          var sLn = hBack(); if (!l.hsl && det.piece === det.draft.lines.length - 1 && !sLn && !l.priceId && !l.brand && !l.color && !(l.upcharges || []).length) det.draft.lines.splice(det.piece, 1);
          det.tagNo = true; (typeof toastGun === 'function' ? toastGun : toast)(tagOpenSays(vo, d, opP) + tagGoneSays(), true); detKeep(); return; } }
      if (d.length === 8 && V2.pricing.validHsl(d) && l.recalled !== d && (tgPick || ntPick)) { hBack(); det.tagNo = true; tagAskOpen(); return; }
      if (d.length === 8 && V2.pricing.validHsl(d) && l.recalled !== d) {
        var vv = views(), g = garmentFor(vv, d, det.orderId);
        if (g) {
          var oo = detOrder(vv), cc = vv.customers.filter(function (x) { return x.id === (oo || {}).custId; })[0];
          var ow2 = tagOwnerOther(vv, g, oo); if (ow2) { hBack(); det.tagNo = true; tagOwnerAsk(vv, det.piece, d, g, ow2, oo); return; }
          var it0 = l.priceId ? V2.pricebook.item(vv.pricebook, l.priceId) : null;
          var tg = V2.prefs.onTag(l, g, it0, cc, vv.pricebook, { hslFree: vv.pricebook.hslFree, itemOf: function (id) { return V2.pricebook.item(vv.pricebook, id); }, returning: tagSeenBefore(d, det.piece), liveDrops: true });
          tg.line.recalled = d; if (!tg.line.lineId) tg.line.lineId = uid('p');
          det.draft.lines[det.piece] = tg.line; if (tg.line.priceId) det.mode = 'piece'; detKeep(); dwKit().tagIn(det.piece, g);
          toast('Returning garment recognized');
          render(); setTimeout(function () { var b = document.querySelector('[data-dp="brand"]'); if (b) b.focus(); }, 0); return;
        }
        if (l.tagOk !== d && V2.setupfee.hasFee(l)) { hBack(); if (tagRollAsk(vv, det.piece, d)) { det.tagNo = true; return; } l.hsl = d; t.value = d; }    
        dwKit().tagIn(det.piece, null); if (dwKit().wizard()) { detKeep(); detOpenPiece(det.piece); return; }
      }
    }
    else if (k === 'note') { var pn = String(t.value).slice(0, 300); if (pn.trim()) l.note = pn; else delete l.note; }
    else if (k === 'issue') { var note = String(t.value).slice(0, 300); if (note.trim()) l.issue = { note: note, done: !!(l.issue && l.issue.done) }; else delete l.issue; }
    else if (k === 'wfnote') { var nv = views(), nit = V2.pricebook.item(nv.pricebook, l.priceId), nk = V2.detailextras.kitFor(nv.pricebook, { rateCents: nit ? nit.cents : 0 });
      if (l.wfLoad) nk.wfLoad(l, t.value); else if (l.wfLbs > 0) nk.wfWeight(l, l.wfLbs, t.value); else { var cn = String(t.value).replace(/[<>]/g, '').slice(0, 200); if (cn.trim()) l.wfNote = cn; else delete l.wfNote; }
      dxPriceShow(l);
    }
    else if (k === 'lbs') {
      var v = views(), it = V2.pricebook.item(v.pricebook, l.priceId), rate = v.pricebook.washFoldCents != null ? v.pricebook.washFoldCents : (it ? it.cents : 0);
      if (Math.round((Number(t.value) || 0) * 10) / 10 > 0) V2.detailextras.kitFor(v.pricebook, { rateCents: rate }).wfWeight(l, t.value, l.wfNote || ''); else if (!l.wfLoad) { l.baseCents = 0; l.wfLbs = 0; l.desc = 'Wash & Fold'; }
      var pe = document.getElementById('dp-price'); if (pe) pe.textContent = money(V2.pricing.priceOrder({ lines: [l], orderUpcharges: [] }, 0).lineCents[0]);
    } else { if (k === 'color' || k === 'pattern') descPin(l); var s = String(t.value).slice(0, 80); if (s.trim()) l[k] = s; else delete l[k]; }
    detKeep();
  });
  document.addEventListener('change', function (ev) {
    var t = ev.target; if (!t || !t.dataset) return;
    if (det && det.pending && t.dataset.dm === 'unit') det.pending.unit = t.value;
    if (det && t.dataset.dp === 'issueDone') { var l = det.draft.lines[det.piece]; if (l && l.issue) { l.issue.done = t.checked; detKeep(); } }
    if (t.dataset.remdone && t.dataset.order) { if (rec('order.reminderDone', t.dataset.order, { orderId: t.dataset.order, reminderId: t.dataset.remdone, done: t.checked })) { render(); syncNow(); } }
  });
  /* @detail @scan */
  function detScanRescue(oid, val) { if (!det || det.orderId !== oid || det.mode !== 'piece') return; var b = document.querySelector('#main [data-dp="hsl"]'); if (!b) return;
    b.value = val; try { b.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {} var n = document.querySelector('#main [data-dp="brand"]'); if (n && !det.tagNo) n.focus(); }
  /* @detail @scan */
  function detOrderScan(oid, val) { if (!det || det.orderId !== oid || det.mode !== 'order' || attnHold()) return; if (typeof detScanOpenRefused === 'function' && detScanOpenRefused(val)) return; dwKit().scan(val); }
  document.addEventListener('keydown', function (ev) {
    var t = ev.target; if (!det || ev.key !== 'Enter' || !t || !t.dataset) return;
    if (t.id === 'dscan') { ev.preventDefault(); var sv = String(t.value || ''); t.value = ''; if (!attnHold() && !(typeof detScanOpenRefused === 'function' && detScanOpenRefused(sv))) dwKit().scan(sv); return; }
    if (t.id === 'wfw' || t.id === 'wfnote') { ev.preventDefault(); detWfSave(t.dataset.i); return; }
    if (t.dataset.dp === 'hsl') { ev.preventDefault(); if (det.tagNo) { det.tagNo = false; try { t.select(); } catch (e) {} return; } var n = document.querySelector('[data-dp="brand"]'); if (n) n.focus(); return; }
    if (t.dataset.dp === 'brand' && det.mode === 'piece' && dwKit().wizard()) { ev.preventDefault(); brandFix(t); dwKit().brandAccept(det.piece); return; }
    if (t.dataset.dp === 'brand') { ev.preventDefault(); brandFix(t); var nc = document.querySelector('[data-dp="color"]'); if (nc) nc.focus(); return; }
    if (t.dataset.dm === 'amount' || t.dataset.dm === 'reason') { ev.preventDefault(); detAct('det-pend-ok', t); }
    if (t.dataset.dt) { ev.preventDefault(); detAct('det-typed-ok', t); }
  });

  var asmS = { last: null, msg: null, bulk: false, pick: null, ask: null, split: null };
/* @assemble @bag @press — assembly: scans, bays, bags and splitting (src/app/30-assemble-bags.js) */
  /* @split @assemble @render */
  function asmSplitPanel(v, o) { if (!o || asmS.split !== o.id) return ''; var t = asmSplitTarget(v, o);
    if (!t) return '<div class="card note" style="margin-top:8px"><b>✂️ Nothing to split</b><p class="muted" style="margin:4px 0 0">Every ticket of ' + esc(o.number) + ' holds one piece. To hold a piece back, open the bag and un-assemble it, or change its promised date.</p><div class="row" style="margin-top:6px"><button class="plain" data-act="as-order" data-id="' + esc(o.id) + '">🔍 Open the order</button><button class="plain" data-act="as-split" data-id="' + esc(o.id) + '">Close</button></div></div>';
    return '<div class="card note" style="margin-top:8px"><div class="row between"><b>✂️ Split ' + esc(t.number) + '</b><button class="plain" data-act="as-split" data-id="' + esc(o.id) + '">Close</button></div>' + splitOffForm(v, t, asmLastGarment(t)) + '</div>'; }
  /* @assemble */
  function speak(t) { try { asmXKit({ orders: [], customers: [], pricebook: logFold('pricebook') }).speak(t); } catch (e) {} }
  /* @assemble @settings */
  window.asmSetVoice = function (val) { var r = asmXKit(views()).setVoice(val); if (rec('pricebook.settings.set', 'settings', r.fact)) toast(r.said); render(); syncNow(); };
  try { if (window.speechSynthesis) { window.speechSynthesis.getVoices(); window.speechSynthesis.addEventListener('voiceschanged', function () { var ae = document.activeElement; if (tab === 'assemble' && (!typing() || (ae && ae.id === 'asmscan' && !ae.value))) render(); }); } } catch (e) {}
  /* @assemble @bag — the item lookup and bag size */
  function asmCtx(v) { var book = v.pricebook; return { item: function (id) { return V2.pricebook.item(book, id); }, maxSize: book.splitSize || 5 }; }
  /* @order — an order found by its id in the folded views, or null */
  function orderById(v, id) { return v.orders.filter(function (o) { return o.id === id; })[0] || null; }
  /* @customer — every customer by id, for quick lookups */
  function custOf(v) { var m = {}; v.customers.forEach(function (c) { m[c.id] = c; }); return m; }
  /* @order — whether an order is still in the shop's hands */
  function live(o) { return !o.voided && o.status !== 'pickedup' && o.status !== 'split'; }
  /* @assemble — whether a piece is on its order's bay */
  function inBay(o, l) { return o.scanned.indexOf(l.lineId) >= 0 || !!l.happyBag; }
  /* @assemble @garment — an order's real pieces, the $0 Happy Bag left out */
  function garments(o) { return o.lines.filter(function (l) { return !l.happyBag; }); }
  /* @assemble @scan */
  function findScan(v, code) {
    var flat = code.replace(/-/g, ''), hit = null;
    v.orders.forEach(function (o) { (o.lines || []).forEach(function (l) { if (l.hsl && (l.hsl === code || String(l.hsl).replace(/-/g, '') === flat) && (!hit || (live(o) && !live(hit.order)))) hit = { order: o, line: l }; }); });
    if (hit) return hit;
    var byNum = v.orders.filter(function (o) { return o.number === code || String(o.number).replace(/-/g, '') === flat; });
    return byNum.length ? { order: byNum.filter(live)[0] || byNum[0], line: null } : null;
  }
  /* @assemble @nav */
  function asmTop() { var up = function () { if (tab === 'assemble') window.scrollTo(0, 0); }; up(); setTimeout(up, 0); }
  /* @assemble @scan — one scan at Assembly */
  function asmScanNow(code) {
    if (typeof asmTop === 'function') asmTop();
    if (attnHold()) return;
    var v = views(), cust = custOf(v); code = String(code || '').trim(); asmS.msg = null; asmS.ask = null;
    if (!code) { render(); return; }
    var f = findScan(v, code);
    if (f && !f.line) {
      var ob = f.order, nm = custName(cust[ob.custId]); asmS.last = ob.id;
      if (ob.voided || ob.status === 'pickedup') { asmS.msg = { kind: 'info', text: ob.number + ' — ' + nm + ' — is ' + (ob.voided ? 'voided' : 'picked up') + '.' }; render(); return; }
      if (ob.status === 'split' || ob.status === 'assembled' || ob.status === 'ready' || (ob.lines.length && ob.lines.every(function (l) { return inBay(ob, l); }))) { asmS.msg = { kind: 'info', text: ob.number + ' — ' + nm + ' — is already assembled' + (ob.where ? ', at ' + ob.where : '') + '.' }; render(); return; }
      if (!ob.lines.some(function (l) { return l.priceId || l.wfLbs != null; })) { asmS.msg = { kind: 'bad', text: ob.number + ' — ' + nm + ' — has not been detailed yet (no item types). Detail it first, then assemble.', detailOid: ob.id }; render(); return; }
      var tagless = ob.lines.length && ob.lines.every(function (l) { return !l.hsl; });
      if (asmS.bulk || tagless) { asmS.bulk = false; asmBulkAsk(ob); return; }
      asmS.msg = { kind: 'bad', text: 'That is the order ticket for ' + ob.number + ' — ' + nm + '. Scan each garment\'s heat-seal tag, or turn Bulk on to assemble the whole order from this ticket.' }; render(); return;
    }
    if (!V2.pricing.validHsl(code)) { asmS.msg = { kind: 'bad', text: '"' + code + '" is not a heat-seal tag — 8 digits starting with 1 or 2. Scan it again.' }; render(); return; }
    if (!f || !live(f.order)) { asmS.msg = asmMissed(v, code); render(); return; }
    var o = f.order, l = f.line, nm2 = custName(cust[o.custId]); asmS.last = o.id;
    if (!V2.rack.reassembling(o) && (o.bagOf || o.status === 'assembled' || o.status === 'ready')) { asmS.msg = { kind: 'info', text: 'Already bagged — ' + code + ' is on ' + o.number + (o.where ? ' at ' + o.where : '') + ' (' + nm2 + ').' }; render(); return; }
    var stale = V2.rack.staleScans(o);
    if (stale.length) { for (var si = 0; si < stale.length; si++) if (!rec('order.unscanned', o.id, { orderId: o.id, lineId: stale[si] })) return; v = views(); o = orderById(v, o.id); }
    if (V2.rack.reassembling(o) && !o.bay) toast('↩️ ' + o.number + ' is back for re-assembly — scan each piece; it re-racks under its own number');
    if (V2.rack.reassembling(o)) asmS.bulk = false;
    if (!l.priceId && l.wfLbs == null) { asmS.msg = { kind: 'bad', text: 'Heat-seal ' + code + ' is on ' + o.number + ' — ' + nm2 + ' — but this piece has not been detailed yet (no item type).', detailOid: o.id }; render(); return; }
    if (!l.lineId) { asmS.msg = { kind: 'bad', text: o.number + ' was detailed before pieces had their own ids — open it in Detail and save it once, then scan again.' }; render(); return; }
    if (o.scanned.indexOf(l.lineId) >= 0) {
      if (asmFinalize(o.id, 'rule')) return;
      asmS.msg = { kind: 'bay', bay: o.bay, text: 'Already scanned — ' + o.number + ' · ' + nm2, count: o.scanned.length + ' of ' + garments(o).length + ' in the bay' }; speak('Bay ' + o.bay); render(); return;
    }
    if (asmS.bulk) { asmS.bulk = false; asmBulkAsk(o, l.lineId); return; }
    var bay = o.bay || asmNewBay(v.orders), wasSpot = !!(o.atSpot && o.atSpot[l.lineId]);
    if (!rec('order.scanned', o.id, { orderId: o.id, lineId: l.lineId, bay: bay })) return;
    if (wasSpot) toast('🧴 ' + code + ' is back from spotting (' + o.number + ')');
    if (asmFinalize(o.id, 'rule')) return;
    var o2 = orderById(views(), o.id);
    asmS.msg = { kind: 'bay', bay: o2.bay, text: o2.number + ' · ' + nm2, count: o2.scanned.length + ' of ' + garments(o2).length + ' in the bay' };
    speak('Bay ' + o2.bay); render(); syncNow();
  }
  /* @assemble @bag */
  function asmHappyBag(oid) {
    var v = views(), o = orderById(v, oid); if (!o || o.voided || o.status === 'split' || o.status === 'pickedup' || o.kind === 'washfold') return;
    if (!(o.kind === 'express' || o.happyBag === true) || !(o.lines || []).length) return;
    var byId = {}, byNum = {}, roots = {}; v.orders.forEach(function (x) { if (x) { byId[x.id] = x; if (x.number) byNum[x.number] = x; } });
    var up = function (x) { return (x.parentId && byId[x.parentId]) || (x.bagOf && byNum[x.bagOf]) || (x.splitFrom && byNum[x.splitFrom]) || null; };
    var rootOf = function (x) { if (roots[x.id]) return roots[x.id]; var seen = {}, y = x; while (y && !seen[y.id]) { seen[y.id] = 1; var u = up(y); if (!u) break; y = u; } roots[x.id] = y; return y; };
    var family = function (x) { var r = rootOf(x); return v.orders.filter(function (y) { return y && !y.voided && rootOf(y) === r; }); };
    var hasHb = function (x) { return [x].concat((x.childOrders || []).map(function (id) { return orderById(v, id); }).filter(Boolean), family(x)).some(function (y) { return (y.lines || []).some(function (l) { return l.happyBag; }); }); };
    if (hasHb(o)) return;
    var r = rootOf(o), cs = custOf(v), bagOf = function (cc) { var b = cc ? String(cc.bagNo || '').trim() : ''; return b || null; }, myBag = bagOf(cs[r.custId]);
    var together = v.orders.filter(function (x) { return x && x.id !== o.id && !x.voided && !x.parentId && (x.kind === 'express' || x.happyBag === true) && Math.abs((x.receivedAt || 0) - (r.receivedAt || 0)) <= 60000 && (x.custId === r.custId || (myBag && bagOf(cs[x.custId]) === myBag)); });
    if (together.some(hasHb)) return;
    var rate = taxRate(v, o.store); if (rate == null) return;
    var d = V2.pricing.draftFromOrder(o); d.lines.push({ desc: 'Happy Bag', baseCents: 0, upcharges: [], happyBag: true, lineId: uid('l') });
    rec('order.detailed', o.id, Object.assign({ orderId: o.id }, V2.pricing.repriceKeep(o, d, rate).payload));
  }
  /* @assemble @bag */
  function asmFinalize(oid, release, whole) {
    if (V2.rack.reassembling(orderById(views(), oid))) return asmReassembled(oid);
    asmHappyBag(oid);
    var v = views(), o = orderById(v, oid), ctx = asmCtx(v); if (!o) return false;
    var plan = V2.assembly.planBags(o, { item: ctx.item, maxSize: ctx.maxSize, whole: !!whole });
    return plan.length ? asmRecordBags(o, plan, release || 'rule') : false;
  }
  /* @assemble @rack @bag — an order sent back for a fix, every piece back in its bay */
  function asmReassembled(oid) {
    var v = views(), o = orderById(v, oid); if (!o || !V2.rack.reassembled(o)) return false;
    var bay = o.bay, c = custOf(v)[o.custId], note;
    if (!rec('order.assembled', o.id, bay ? { orderId: o.id, bay: bay } : { orderId: o.id })) return false;
    if (V2.assembly.isPlant(o.store)) { var spot = V2.assembly.rackSpot(c, v.pricebook.rackMode || 'last2'); note = spot && rec('order.ready', o.id, { orderId: o.id, where: spot }) ? 'racked at ' + spot + ' · Ready' : 'needs a rack scan (no automatic spot)'; if (/Ready$/.test(note) && !asmReadyHeld(o.id)) { if (asmRush(o.id, o)) readyTextNow(o.id); else asmHoldText(o.id, !o.pickedAtWas); } }
    else note = 'ships to ' + V2.stores.familyName(o.store);
    var vb = views(), o2 = orderById(vb, o.id); if (o2) printTicket(o2, vb, false, false);
    asmS.last = o.id;
    asmS.msg = { kind: 'bag', bay: bay || (o2 && o2.bayWas), text: '↩️ ' + o.number + ' re-assembled — ' + garments(o).length + ' pc · ' + note, count: 'Same ticket, no new bag' };
    asmAttnPush(o, null, c, { reminders: (o2 || o).reminders || [], lines: (o2 || o).lines || [] });
    speak('Bay ' + (bay || '') + ' is ready to bag, ' + garments(o).length + ' piece' + (garments(o).length === 1 ? '' : 's'));
    render(); syncNow(); return true;
  }
  /* @assemble @bag @fact — the planned bags recorded as order.bagged facts, the prepaid money carried and the bags finished */
  function asmRecordBags(o, plan, release) {
    var v = views(), rate = taxRate(v, o.store); if (rate == null) { toast('The price book has no sales tax for this store yet', true); return false; }
    var pls = V2.assembly.buildBagging(o, plan, { orders: v.orders, rate: rate, newId: function () { return uid('o'); }, release: release, item: asmCtx(v).item });
    var made = []; for (var i = 0; i < pls.length; i++) { if (!rec('order.bagged', o.id, pls[i])) break; made.push(pls[i].bag); }
    if (!made.length) return false;
    asmCarry(o.id); asmBagsMade(o, made); return true;
  }
  /* @assemble @money @credit */
  function asmCarry(parentId) {
    var v = views(), p = orderById(v, parentId); if (!p) return;
    var kids = (p.childOrders || []).map(function (id) { return orderById(v, id); }).filter(Boolean);
    V2.prepay.carryPlan(p, kids, v.money, p.status === 'split').forEach(function (f) { rec(f.type, f.key, f.payload); });
  }
  /* @assemble @bag @rack — bags made */
  function asmBagsMade(parent, made) {
    var v = views(), c = custOf(v)[parent.custId], mode = v.pricebook.rackMode || 'last2', out = [];
    made.forEach(function (b) {
      if (b.kind === 'remainder') return;
      var note;
      if (V2.assembly.isPlant(parent.store)) { var spot = V2.assembly.rackSpot(c, mode); note = spot && rec('order.ready', b.orderId, { orderId: b.orderId, where: spot }) ? 'racked at ' + spot + ' · Ready' : 'needs a rack scan (no automatic spot)'; if (/Ready$/.test(note) && !asmReadyHeld(b.orderId)) { if (asmRush(b.orderId, parent)) readyTextNow(b.orderId); else asmHoldText(b.orderId); } }  
      else note = 'ships to ' + V2.stores.familyName(parent.store);
      var vb = views(), bo = orderById(vb, b.orderId); if (bo) printTicket(bo, vb, false, false);
      out.push('Bag ' + b.number + ' — ' + b.lines.length + ' pc · ' + note);
    });
    var p2 = orderById(views(), parent.id), bags = made.filter(function (b) { return b.kind !== 'remainder'; }), lastB = bags[bags.length - 1];
    asmS.last = parent.id;
    asmS.msg = { kind: 'bag', bay: parent.bay || (p2 && p2.bayWas), text: out.join('\n'), count: p2 && p2.status === 'split' ? parent.number + ' is complete — ' + p2.childOrders.filter(function (id) { var k = orderById(views(), id); return k && k.bagOf; }).length + ' bag(s)' : (p2 ? garments(p2).length + ' piece(s) still to come' : '') };
    var seen = { reminders: (p2 || parent).reminders || [], lines: ((p2 && p2.lines) || []).concat.apply([], made.map(function (b) { return b.lines || []; })) };
    asmAttnPush(parent, p2, c, seen);
    if (lastB) speak('Bay ' + (parent.bay || (p2 && p2.bayWas) || '') + ' is ready to bag, ' + lastB.lines.length + ' piece' + (lastB.lines.length === 1 ? '' : 's'));
    render(); syncNow();
    asmHappyBagBack(parent, made);
  }
  /* @order @store @tax — what Move store tells the counter about the sales tax */
  function moveTaxSaid(rt, ok) {
    if (!rt) return '';
    if (rt.fact) return ok ? ' · sales tax now ' + pct(rt.rate) + ' (' + money(rt.was) + ' → ' + money(rt.now) + ')' : ' · ⚠ its new sales tax was refused — open it on Detail and save';
    return rt.held === 'paid' ? ' · sales tax left at ' + pct(rt.wasRate) + ' — money is already on it, so the owner decides any difference' : ' · its bags take ' + pct(rt.rate) + ' sales tax when assembly makes them';
  }
  /* @assemble */
  function asmXKit(v, emp) { return V2.asmextras.kitFor(v.orders, v.customers, { window: window, SpeechSynthesisUtterance: window.SpeechSynthesisUtterance, empName: function () { return emp ? emp.name : ''; }, garments: v.garments, book: v.pricebook, money: v.money, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); }, document: document, asmRepromise: function (oid, nd) { asmRepromise(oid, nd); } }); }
  /* @assemble @order */
  window.asmBagBaySet = function (d) { asmXKit(views()).bagBay().asmBagBaySet(d); };
  /* @assemble @bag @order */
  window.asmBagBayGo = function (oid) { asmXKit(views()).bagBay().asmBagBayGo(oid); };
  /* @assemble @scan @garment */
  function asmMissed(v, code) { var e = asmXKit(v).missed(code) || {}; return { kind: 'bad', text: e.msg || '', forgot: true, hsl: e.hsl || '', ownerCid: e.ownerCid || '', ownerName: e.ownerName || '' }; }
  /* @assemble @render */
  function asmErrorDoors(v, m) { return '<div class="asm-v1">' + asmXKit(v).errorHtml({ msg: m.text, forgot: !!m.forgot, detailOid: m.detailOid || '', hsl: m.hsl || '', ownerCid: m.ownerCid || '', ownerName: m.ownerName || '' }) + '</div>'; }
  /* @assemble @bag */
  function asmHappyBagBack(parent, made) { var fs = asmXKit(views()).happyBagRemind(parent, made); fs.forEach(function (f) { rec(f.type, f.key, f.payload); }); if (fs.length) syncNow(); }
  /* @assemble @press */
  function asmBulkAsk(o, inHand) {
    var v = views(), ctx = asmCtx(v);
    asmS.last = o.id;
    if (inHand && o.atSpot && o.atSpot[inHand]) {
      if (!rec('order.spotting', o.id, { orderId: o.id, lineIds: [inHand], on: false, via: 'assembly' })) { render(); return; }
      toast('🧴 ' + spotNames(o, [inHand]) + ' is back from spotting (' + o.number + ')'); v = views(); o = orderById(v, o.id) || o;
    }
    if (spotPieces(o).length) { asmS.ask = { kind: 'bulkspot', orderId: o.id, spot: spotPieces(o).map(function (x) { return x.l.lineId; }) }; render(); return; }
    var g = V2.assembly.bulkGarments(o, { item: ctx.item });
    if (g <= ctx.maxSize) { asmBulkGo(o.id, 'auto'); return; }
    asmS.ask = { kind: 'bulk', orderId: o.id, garments: g, bags: Math.max(1, Math.ceil(g / ctx.maxSize)) }; render();
  }
  /* @assemble @press @render */
  function asmSpotAskHtml(v, a) {
    var o = a && orderById(v, a.orderId), sp = o ? spotPieces(o) : []; if (!sp.length) return '';
    var held = (a && a.kind === 'bulkspot' && a.orderId === o.id && a.spot) || [];
    var ids = sp.map(function (x) { return x.l.lineId; }), rest = garments(o).filter(function (l) { return ids.indexOf(l.lineId) < 0 && held.indexOf(l.lineId) < 0; }).length, one = sp.length === 1;
    return '<div class="card"><h2>🧴 ' + esc(o.number) + ' — ' + sp.length + ' piece' + (one ? ' is' : 's are') + ' still at spotting</h2><p>' + esc(spotNames(o, ids)) + '. A piece at spotting is never bagged — ' + (one ? 'it comes' : 'each comes') + ' back when its tag is scanned onto a bay here.' +
      (rest ? ' <b>Bag without ' + (one ? 'it' : 'them') + '</b> bags the other ' + rest + ' and asks about the promised date for what stays.' : '') + '</p><div class="row">' +
      (rest ? '<button class="go" data-act="as-spot-without" data-id="' + esc(o.id) + '">Bag without ' + (one ? 'it' : 'them') + ' — the other ' + rest + '</button>' : '') +
      '<button class="plain" data-act="as-spot-back" data-id="' + esc(o.id) + '">🧴 ' + (one ? 'It\'s' : 'They\'re') + ' back — bag everything</button><button class="plain" data-act="as-ask-cancel">Cancel</button></div></div>';
  }
  /* @assemble @press */
  function asmSpotBack(oid) {
    asmS.ask = null; var o = orderById(views(), oid); if (!o) { render(); return; }
    var ids = spotPieces(o).map(function (x) { return x.l.lineId; });
    if (ids.length) { if (!rec('order.spotting', o.id, { orderId: o.id, lineIds: ids, on: false, via: 'assembly' })) { render(); return; } toast('🧴 ' + spotNames(o, ids) + (ids.length === 1 ? ' is' : ' are') + ' back from spotting (' + o.number + ')'); }
    asmBulkAsk(orderById(views(), oid) || o);
  }
  /* @assemble @press @bag */
  function asmSpotWithout(oid) {
    var a = asmS.ask, named = a && a.kind === 'bulkspot' && a.orderId === oid ? a.spot || [] : [];
    asmS.ask = null; var o = orderById(views(), oid); if (!o) { render(); return; }
    if (!asmScanAll(o, o.lines.filter(function (l) { return named.indexOf(l.lineId) < 0; }).map(function (l) { return l.lineId; }))) { render(); return; }
    asmBagBay(oid); syncNow();
  }
  /* @assemble — the lowest free bay for an order taking its first one */
  function asmNewBay(orders) { var b = V2.assembly.nextBay(orders); if (b > 99) toast('⚠ All 99 assembly bays in use — overflow bay ' + b + ' assigned — the plant is out of physical bays', true); return b; }
  /* @assemble @scan @press — every unscanned piece of an order */
  function asmScanAll(o, only) {
    var bay = o.bay || asmNewBay(views().orders), ok = true;
    o.lines.forEach(function (l) { if (ok && !l.happyBag && l.lineId && o.scanned.indexOf(l.lineId) < 0 && !(o.atSpot && o.atSpot[l.lineId]) && (!only || only.indexOf(l.lineId) >= 0)) ok = rec('order.scanned', o.id, { orderId: o.id, lineId: l.lineId, bay: bay }); });
    return ok;
  }
  /* @assemble @bag */
  function asmBulkGo(oid, mode) {
    asmS.ask = null; var o = orderById(views(), oid); if (!o) return;
    if (mode === 'manual') { asmS.pick = { orderId: oid, checked: {} }; asmS.last = oid; render(); return; }
    if (!asmScanAll(o)) { render(); return; }
    if (!asmFinalize(oid, 'always', mode === 'whole')) { asmS.msg = { kind: 'info', text: 'Nothing to bag on ' + o.number + '.' }; render(); }
  }
  /* @assemble @press @render — one row of Split it my way's list */
  function asmPickRow(o, l, checked) { return '<label class="item" style="justify-content:flex-start;gap:10px"><input type="checkbox" data-pick="' + esc(l.lineId) + '"' + (checked ? ' checked' : '') + '> <b>' + esc(l.desc) + '</b> ' + (l.hsl ? '<span class="num muted">#' + esc(l.hsl) + '</span>' : '') + spotChip(o, l) + '</label>'; }
  /* @assemble @bag @press */
  function asmPickBag(all) {
    if (asmS.pick) asmHappyBag(asmS.pick.orderId);
    var p = asmS.pick, v = views(), o = p && orderById(v, p.orderId), ctx = asmCtx(v); if (!o) { asmS.pick = null; render(); return; }
    var cand = o.lines.filter(function (l) { return !l.happyBag && !V2.assembly.isWashFold(l, ctx.item); });
    var take = cand.filter(function (l) { return all || p.checked[l.lineId]; }).map(function (l) { return l.lineId; });
    if (!take.length) { toast('Check at least one piece for this ticket', true); return; }
    var spT = take.filter(function (id) { return o.atSpot && o.atSpot[id]; });
    var spNone = !cand.some(function (l) { return !(o.atSpot && o.atSpot[l.lineId]); });
    if (spT.length) { toast('🧴 ' + spotNames(o, spT) + (spT.length === 1 ? ' is' : ' are') + ' still at spotting — ' + (spNone ? 'none of the pieces left on ' + o.number + ' can be bagged yet. Tap Cancel; ' : (all ? 'tick the other pieces instead' : 'untick ' + (spT.length === 1 ? 'it' : 'them')) + ' to bag the rest; ') + (spT.length === 1 ? 'it comes' : 'each comes') + ' back when its tag is scanned onto a bay (or ✓ Done spotting)', true); return; }
    o.lines.filter(function (l) { return l.happyBag; }).forEach(function (l) { take.push(l.lineId); });
    if (!asmScanAll(o, take)) return;
    if (!asmRecordBags(orderById(views(), o.id), [{ lineIds: take, kind: 'manual' }], 'never')) return;
    var o2 = orderById(views(), o.id);
    var left = o2 && o2.status !== 'split' ? o2.lines.filter(function (l) { return !l.happyBag && !V2.assembly.isWashFold(l, ctx.item); }) : [];
    if (left.length) { asmS.pick = { orderId: o.id, checked: {} }; render(); return; }
    asmS.pick = null;
    if (o2 && o2.status !== 'split') { asmScanAll(o2); asmFinalize(o2.id, 'always'); }
  }
/* @assemble @bag @order — assembly: promise dates, the screen and its buttons (src/app/31-assemble-screen.js) */
  /* @assemble — a date on this order's store's shop calendar */
  function asmOpenDay(o, iso) { var st = Number(o.store) || 1, v = views(); try { return V2.quick.kitFor(v.pricebook, v.customers, { store: st }).promiseOpenISO(iso, st); } catch (e) { return iso; } }
  /* @assemble @bag */
  function asmBagBay(oid) {
    var o = orderById(views(), oid); if (!o) return;
    var board = o.lines.filter(function (l) { return inBay(o, l); }).length, rest = o.lines.filter(function (l) { return !inBay(o, l); }).length;
    if (!board || !o.scanned.length) { toast('Nothing on this bay to bag yet', true); return; }
    if (!rest) { asmManual(oid); return; }
    var d = new Date(); d.setDate(d.getDate() + 7);
    asmS.ask = { kind: 'bagbay', orderId: oid, board: board, rest: rest, date: asmOpenDay(o, isoDate(d)) }; render();
  }
  /* @assemble @bag */
  function asmBagBayNew(oid) {
    var a = asmS.ask; if (!a || a.kind !== 'bagbay' || a.orderId !== oid) return;
    var wedsOnly = asmXKit(views()).bagBay().asmBagBayDate(oid, a.rest);
    var e = document.getElementById('asmnd'); if (e && a.date && !wedsOnly) e.value = a.date;
  }
  /* @assemble @bag */
  function asmManual(oid) {
    asmS.ask = null; var v = views(), o = orderById(v, oid), plan = V2.assembly.planManual(o, { maxSize: asmCtx(v).maxSize });
    if (!plan.length) { toast('Nothing on this bay to bag yet', true); return; }
    asmRecordBags(o, plan, 'always');
  }
  /* @assemble @order */
  function asmPromiseDate(o, nd) { var st = Number(o.store) || 1, v = views(), k = V2.quick.kitFor(v.pricebook, v.customers, { store: st });
    if (nd < isoDate(new Date())) { nd = k.promiseDefault(st); toast('📅 That date is already past — promised ' + k.fmtDayDate(nd) + ' instead'); }
    var hn = k.promiseClosedName(nd, st); if (hn) { nd = k.promiseOpenISO(nd, st); toast('📅 ' + hn + ' — promised ' + k.fmtDayDate(nd) + ' instead'); }
    if (asmIsRoute(v, o)) { var wd = k.snapToWed(nd); if (wd !== nd) { nd = wd; toast('🚚 Route orders go out on Wednesdays — promised ' + k.fmtDayDate(nd) + ' instead'); } }
    return nd; }
  /* @assemble @route */
  function asmIsRoute(v, o) { if (o.fulfill === 'counter') return false; if (o.fulfill === 'route') return true; var c = custOf(v)[o.custId]; return !!(c && c.route && String(c.route).trim()); }
  /* @assemble @bag @order — bag the bay and re-promise the rest on the date the shop's calendar allows */
  function asmRepromise(oid, nd) {
    var v = views(), o = orderById(v, oid); if (!o) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nd)) { toast('Pick a date', true); return; }
    nd = asmPromiseDate(o, nd);
    var rate = taxRate(v, o.store); if (rate == null) { toast('The price book has no sales tax for this store yet', true); return; }
    var unfound = o.lines.filter(function (l) { return !inBay(o, l); }); if (!unfound.length) { asmManual(oid); return; }
    asmS.ask = null;
    var v2 = views(), o2 = orderById(v2, oid), num = nextNumber(v2);
    var rem = V2.assembly.buildBagging(o2, [{ lineIds: unfound.map(function (l) { return l.lineId; }), kind: 'remainder', number: num, promise: nd }], { orders: v2.orders, rate: rate, newId: function () { return uid('o'); }, release: 'never', item: asmCtx(v2).item });
    if (!rem.length || !rec('order.bagged', o.id, rem[0])) return;
    asmCarry(oid);
    toast(unfound.length + ' piece(s) re-promised for ' + nd + ' as ' + num);
    if (!asmFinalize(oid, 'rule')) { render(); syncNow(); }
  }
  /* @assemble @order */
  function asmPromiseBox(oid) { var v = views(), o = orderById(v, oid); if (!o) return;
    window.__v1modal('<h2>📅 Change promised date</h2><p class="muted">' + esc(o.number) + '</p><form data-form="promise" data-id="' + esc(o.id) + '" class="row" style="margin-top:10px"><label>📅 Promise date<input name="promise" type="date" required min="' + esc(V2.promisedate.today()) + '" value="' + esc(o.promise || '') + '"></label><button class="plain">Change it</button></form>' + promChips(v, o) +
      '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button></div>'); }
  /* @press @assemble @render */
  function asmSpotCard(v, cust) {
    var rows = []; v.orders.forEach(function (x) { if (!x.voided && x.atSpot) spotPieces(x).forEach(function (s) { rows.push({ o: x, s: s }); }); });
    if (!rows.length) return '';
    rows.sort(function (a, b) { return (a.s.at.at || 0) - (b.s.at.at || 0); });
    return '<div class="card asm-proc"><div class="asm-proc-h">🧴 At spotting — ' + rows.length + ' piece' + (rows.length === 1 ? '' : 's') + '</div><table><tbody>' + rows.map(function (r) {
      return '<tr class="clickable" data-act="as-open" data-id="' + esc(r.o.id) + '"><td style="padding-left:12px">' + (r.s.l.hsl ? '🏷 ' + esc(r.s.l.hsl) : 'Piece ' + (r.s.i + 1)) + '</td><td><b class="num">' + esc(r.o.number) + '</b> <span class="muted">' + esc((custName(cust[r.o.custId]) || '').split(' ').slice(-1)[0]) + '</span><br><span class="muted" style="font-size:12px">' + esc(r.s.l.desc || '') + (r.s.at.via ? ' · ' + esc(r.s.at.via) : '') + '</span></td><td class="muted" style="font-size:12px">since ' + esc(new Date(r.s.at.at).toLocaleDateString([], { month: 'numeric', day: 'numeric' })) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }
  /* @assemble @screen — the Assemble screen */
  function renderAssemble() {
    var v = views(), cust = custOf(v), o = asmS.last ? orderById(v, asmS.last) : null, ctx = asmCtx(v), m = asmS.msg, html = '';
    html += '<div class="asm-st">';
    html += '<div class="card asm-scan"><form data-form="asmscan"><div class="asm-scan-top"><label for="asmscan">Scan Invoice or Garment ID — or type the heat-seal → Enter</label><span class="asm-scan-tools">' + asmXKit(v).voiceSelect() + '</span></div>' +
      '<input name="code" id="asmscan" autocomplete="off" inputmode="numeric" placeholder="scan / type HSL (8 digits, starts 1 or 2)"></form></div>';
    if (m && m.kind === 'bad') html += asmErrorDoors(v, m);
    else if (m && (m.kind === 'bay' || m.kind === 'bag')) {
      var mtx = String(m.text || '').split('\n');
      html += m.kind === 'bag'
        ? '<div class="asm-hero done"><div class="asm-hero-k">LOCATION OF ITEM</div><div class="asm-hero-n">✅ BAY ' + esc(m.bay || '—') + '</div><div class="asm-hero-w">READY TO BAG</div><div class="asm-hero-s">' + mtx.map(esc).join('<br>') + (m.count ? '<br>' + esc(m.count) : '') + '</div></div>'
        : '<div class="asm-hero"><div class="asm-hero-k">LOCATION OF ITEM</div><div class="asm-hero-n big">BAY ' + esc(m.bay || '—') + '</div><div class="asm-hero-w">put this piece in bay ' + esc(m.bay || '—') + '</div><div class="asm-hero-s">' + mtx.map(esc).join(' · ') + (m.count ? ' · ' + esc(m.count) : '') + '</div></div>';
    } else {
      if (m) html += '<div class="asm-info">' + esc(m.text) + '</div>';
      html += '<div class="asm-hero wait"><div class="asm-hero-k">LOCATION OF ITEM</div><div class="asm-hero-s">Scan a heat-seal — the bay number shows here, big</div></div>';
    }
    if (asmS.ask && asmS.ask.kind === 'bulk') { var a = asmS.ask, ob = orderById(v, a.orderId);
      html += '<div class="card"><h2>' + esc(ob ? ob.number : '') + ' — ' + a.garments + ' pieces. How should it come out?</h2><div class="row">' +
        '<button class="go" data-act="as-bulk-go" data-mode="auto" data-id="' + esc(a.orderId) + '">Split automatically — ' + a.bags + ' bags, ' + a.bags + ' invoices</button>' +
        '<button class="plain" data-act="as-bulk-go" data-mode="whole" data-id="' + esc(a.orderId) + '">Keep it whole — one bag, one invoice</button>' +
        '<button class="plain" data-act="as-bulk-go" data-mode="manual" data-id="' + esc(a.orderId) + '">Split it my way…</button><button class="plain" data-act="as-ask-cancel">Cancel</button></div></div>'; }
    if (asmS.ask && asmS.ask.kind === 'bulkspot') { var spa = asmSpotAskHtml(v, asmS.ask); if (spa) html += spa; else asmS.ask = null; }
    if (asmS.ask && asmS.ask.kind === 'bagbay') { var b = asmS.ask, obb = orderById(v, b.orderId);
      html += '<div class="card"><h2>Bag this bay — ' + esc(obb ? obb.number : '') + '</h2><p>Bagging <b>' + b.board + '</b> piece(s) from bay ' + esc(obb && obb.bay || '?') + '. <b>' + b.rest + '</b> still in production, promised <b>' + esc(obb && obb.promise || '—') + '</b>.</p>' +
        '<p><b>Change the promised date for the remaining ' + b.rest + '?</b></p><div class="row"><button class="plain" data-act="as-bagbay-keep" data-id="' + esc(b.orderId) + '">No — keep ' + esc(obb && obb.promise ? V2.usdates.usDay(obb.promise) : 'the date') + '</button>' +
        '<button class="go" data-act="as-bagbay-new" data-id="' + esc(b.orderId) + '">📅 Yes — set a new date</button><button class="plain" data-act="as-ask-cancel">Cancel</button></div></div>'; }
    if (asmS.pick) { var pk = asmS.pick, op = orderById(v, pk.orderId);
      if (op && op.status !== 'split') {
        var cand = op.lines.filter(function (l) { return !l.happyBag && !V2.assembly.isWashFold(l, ctx.item); });
        html += '<div class="card"><h2>Ticket ' + (op.childOrders.length + 1) + ' — check what goes on it</h2><p class="muted">' + cand.length + ' piece(s) left on ' + esc(op.number) + '. The checked pieces go out as their own bag with its own invoice; then you pick the next ticket.</p><div class="list">' +
          cand.map(function (l) { return asmPickRow(op, l, pk.checked[l.lineId]); }).join('') +
          '</div><div class="row" style="margin-top:10px"><button class="go" data-act="as-pick-bag">Bag the checked</button><button class="plain" data-act="as-pick-all">Everything left on ONE ticket</button><button class="plain" data-act="as-pick-cancel">Cancel</button></div></div>';
      } else asmS.pick = null;
    }
    html += '<div class="asm-cols"><div>';
    if (o) {
      var kids = o.childOrders.map(function (id) { return orderById(v, id); }).filter(Boolean), c0 = cust[o.custId] || {};
      var remOpen = (o.reminders || []).filter(function (r) { return !r.done; });
      html += '<div class="card asm-cur">' +
        '<div class="asm-cur-c"><b class="asm-cur-name">' + custNameLink(c0) + '</b>' + custPrefsLine(c0) + '</div>' +
        '<div class="asm-cur-num clickable" data-act="as-order" data-id="' + esc(o.id) + '" title="Open this order — edit pieces, see the history">' + esc(o.number) + ' 🔍</div>' +
        '<div class="asm-cur-c muted">Promise ' + esc(o.promise ? V2.usdates.usDay(o.promise) : '—') + ' · <span class="pill ' + o.status + ' clickable" role="button" tabindex="0" data-act="as-split" data-id="' + esc(o.id) + '" title="✂️ Split off piece(s) to a new ticket with a new promised date">' + esc(statusWord(o)) + ' ✂️</span>' + (o.bay ? ' · bay ' + o.bay : '') + '</div>' +
        '<div class="asm-cur-c" style="margin-top:6px"><button class="plain" data-act="as-order" data-id="' + esc(o.id) + '">🔍 Full order · edit / history</button></div>' +
        (live(o) ? '<div class="asm-cur-c" style="margin-top:6px"><button class="plain" data-act="as-promise" data-id="' + esc(o.id) + '">📅 Change promised date</button></div>' : '') +
        asmSplitPanel(v, o) +
        (remOpen.length ? '<div class="asm-rem"><b>🔔 ' + remOpen.length + ' ASSEMBLY REMINDER' + (remOpen.length > 1 ? 'S' : '') + '</b></div>' : '') +
        ((o.reminders || []).length ? o.reminders.map(function (r) { return tfixRem(o, r, ';margin-top:4px'); }).join('') : '') +
        o.lines.map(function (l, li) { var ib = inBay(o, l), door = deAsmRow(o, li);
          return '<div class="asm-pc"' + door + '><div class="row between"><b>' + (li + 1) + '. ' + esc(l.desc || '⚠ not detailed') + (door ? ' <span class="muted" style="font-size:11px">✏️</span>' : '') + '</b></div>' + (l.note ? '<div style="font-size:13px">📝 ' + esc(l.note) + '</div>' : '')   +
            '<div class="muted" style="font-size:12px">' + (l.hsl ? '🏷 ' + esc(l.hsl) + ' ' : '') + (l.happyBag ? '<span class="pill">rides the first bag</span>' : ib ? '<span class="pill asm-in">✓ in bay ' + (o.bay || '') + '</span> <button class="plain asm-out" data-act="as-unscan" data-id="' + esc(o.id) + '" data-line="' + esc(l.lineId) + '">↩ out</button>' : '<span class="pill asm-wait">' + (o.atSpot && o.atSpot[l.lineId] ? '🧴 at spotting' : 'not yet') + '</span>') + '</div></div>'; }).join('') +
        V2.detailedit.asmNote(o) + issuesNote(openIssues([o]), false) +
        (live(o) ? '<div class="row" style="margin-top:8px"><label style="flex:1">Add a reminder<input id="as-rem" autocomplete="off" placeholder="e.g. button missing — tell the counter"></label><button class="plain" data-act="as-rem-add" data-id="' + esc(o.id) + '">Add</button></div>' : '') +
        (kids.length ? '<p style="margin:10px 0 4px"><b>Bags made</b></p>' + kids.map(function (k) { return '<div class="muted">' + esc(k.number) + ' — ' + k.lines.length + ' pc · ' + (k.bagKind === 'remainder' ? 're-promised ' + esc(k.promise || '') : k.status + (k.where ? ' at ' + esc(k.where) : '')) + '</div>'; }).join('') : '') +
        (live(o) && o.lines.length && !o.bagOf ? '<div class="row" style="margin-top:10px"><button class="go" data-act="as-bagbay" data-id="' + esc(o.id) + '">Bag this bay now</button><button class="plain" data-act="as-mysplit" data-id="' + esc(o.id) + '">Split it my way</button></div>' : '') + '</div>';
    } else html += '<div class="card asm-cur"><p class="muted" style="text-align:center;margin:8px 0">Scan a garment to begin.<br>The order it belongs to will show here.</p></div>';
    var bays = v.orders.filter(function (x) { return V2.assembly.holdsBay(x); }).sort(function (x, y) { return x.bay - y.bay; }), dt0 = new Date(), tdy = dt0.getFullYear() + '-' + String(dt0.getMonth() + 1).padStart(2, '0') + '-' + String(dt0.getDate()).padStart(2, '0');
    html += '</div><div><div class="card asm-proc"><div class="asm-proc-h">Processing — ' + bays.length + ' in bays</div>' + (bays.length ? '<table><thead><tr><th style="padding-left:12px">Location</th><th>Invoice</th><th>Pieces</th></tr></thead><tbody>' + bays.map(function (x) { var late = x.promise && x.promise < tdy, cur = o && x.id === o.id;
        return '<tr class="clickable' + (cur ? ' asm-row-cur' : late ? ' asm-row-late' : '') + '" data-act="as-open" data-id="' + esc(x.id) + '"><td style="padding-left:12px"><b style="font-size:18px">' + x.bay + '</b></td><td><b class="num">' + esc(x.number) + '</b> <span class="muted" style="font-size:11px">' + esc((custName(cust[x.custId]) || '').split(' ').slice(-1)[0]) + '</span>' + (late ? ' <span class="pill asm-wait">late</span>' : '') + '</td><td class="num">' + x.scanned.length + ' / ' + garments(x).length + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted" style="padding:14px;margin:0">No open bays — scan a garment to start one (it takes the lowest free bay).</p>') + '</div>' + asmSpotCard(v, cust) + '</div></div>';
    html += asmListButtons(v) + '</div>';
    main(html);
    attnShow();
    if (!asmS.ask && !asmS.pick && !attnQ.length) setTimeout(function () { var s = document.getElementById('asmscan'); if (s && document.activeElement !== s && !typing() && !keysTopBox()) s.focus(); }, 0);    
  }
  /* @assemble @render */
  function asmListButtons(v) { var k = asmXKit(v).k, rushN = k.asmRushTodayCount(), dueN = k.asmDueRemainingCount();
    return '<div class="asm-btns"><div class="row" style="justify-content:center"><button class="go asm-rush" data-act="as-rush" style="background:' + (rushN ? '#e67e22' : '#9aa7b4') + '">⚡ Rush orders (' + rushN + ')</button></div>' +
      '<div class="row" style="justify-content:center"><button class="' + (asmS.bulk ? 'go asm-bulk-on' : 'plain') + '" data-act="as-bulk" title="One time: the next scan assembles that whole order, then scanning goes back to per-piece">' + (asmS.bulk ? '📦 Bulk ON — the next scan assembles the whole order' : '📦 Bulk: next scan = whole order') + '</button></div>' +
      '<div class="row" style="justify-content:center"><button class="plain" data-act="as-missing" title="Garments detailed but not yet scanned into a bay">❓ Show missing pieces</button><button class="plain" data-act="as-due">📅 Due today / overdue (' + dueN + ')</button><button class="plain" data-act="as-history">🕘 History</button><button class="plain" data-act="as-reset">↺ Reset</button></div></div>'; }
  /* @assemble */
  function asmResetAsk() {
    var who = op && op.tab === tab ? V2.employees.emp(views().staff, op.empId) : null;
    var run = function (emp) { var r = asmXKit(views(), emp).reset(function (m) { return window.confirm(m); }); if (!r) return; var ok = true; r.facts.forEach(function (f) { if (ok) ok = rec(f.type, f.key, f.payload, emp.id); });
        asmS.last = null; asmS.msg = null; asmS.ask = null; asmS.pick = null; toast(ok ? r.said : 'The reset stopped part-way — scan the next piece to see the bays', !ok); render(); syncNow(); };
    if (who) run(who); else pinAsk({ title: '↺ Reset assembly', sub: 'Every bay is cleared: the scanned pieces go back out and must be scanned again. Bags already made are not touched.', ok: 'Continue', gate: 'assembly reset', go: run });
  }
  /* @assemble — ↩ Take back out */
  function asmUnscanDo(id, lineId) {
    if (!rec('order.unscanned', id, { orderId: id, lineId: lineId, undo: true })) return;
    var o = orderById(views(), id), bay = o && o.bay, free = !!(o && bay && !o.scanned.length) && rec('order.bay', id, { orderId: id, bay: 0 });
    asmS.msg = { kind: 'info', text: 'Taken back out of bay ' + (bay || '') + ' — ' + (o ? o.scanned.length + ' of ' + garments(o).length + ' in the bay' : '') + (free ? ' · bay ' + bay + ' is free again' : '') };
  }
  /* @assemble @input — every Assemble button */
  function asmAct(act, b) {
    if (act === 'as-rush') { asmXKit(views()).k.asmRushToday(); return; }
    if (act === 'as-order') { window.routeOrder(b.dataset.id); return; }
    if (act === 'as-due') { asmXKit(views()).k.asmDueToday(); return; }
    if (act === 'as-reset') { asmResetAsk(); return; }
    if (act === 'as-history') { asmXKit(views()).k.asmHistory(); return; }
    if (act === 'as-bulk') { asmS.bulk = !asmS.bulk; render(); return; }
    if (act === 'as-missing') { deKit(views()).missing(); return; }
    if (act === 'as-rem-add') { var at = String((document.getElementById('as-rem') || {}).value || '').trim(); if (!at) { toast('Type the reminder first', true); return; } if (rec('order.reminder', b.dataset.id, { orderId: b.dataset.id, reminderId: uid('r'), text: at.slice(0, 500) })) { toast('Reminder added'); render(); syncNow(); } return; }
    if (act === 'as-open') { asmS.last = b.dataset.id; asmS.msg = null; render(); window.scrollTo(0, 0); return; }
    if (act === 'as-ask-cancel') { asmS.ask = null; render(); return; }
    if (act === 'as-bulk-go') { asmBulkGo(b.dataset.id, b.dataset.mode); return; }
    if (act === 'as-spot-back') { asmSpotBack(b.dataset.id); return; }
    if (act === 'as-spot-without') { asmSpotWithout(b.dataset.id); return; }
    if (act === 'as-bagbay') { asmBagBay(b.dataset.id); return; }
    if (act === 'as-promise') { asmPromiseBox(b.dataset.id); return; }
    if (act === 'as-bagbay-keep') { asmManual(b.dataset.id); return; }
    if (act === 'as-bagbay-new') { asmBagBayNew(b.dataset.id); return; }
    if (act === 'as-split') { asmS.split = asmS.split === b.dataset.id ? null : b.dataset.id; render(); return; }
    if (act === 'as-mysplit') { asmS.pick = { orderId: b.dataset.id, checked: {} }; asmS.last = b.dataset.id; render(); return; }
    if (act === 'as-pick-bag') { asmPickBag(false); return; }
    if (act === 'as-pick-all') { asmPickBag(true); return; }
    if (act === 'as-pick-cancel') { asmS.pick = null; render(); return; }
    if (act === 'as-unscan') { asmUnscanDo(b.dataset.id, b.dataset.line); render(); syncNow(); return; }
  }
  document.addEventListener('change', function (ev) { var t = ev.target; if (asmS.pick && t && t.dataset && t.dataset.pick) asmS.pick.checked[t.dataset.pick] = t.checked; });

  var rk = { pick: null, msg: null, manual: null, unrack: null, undo: null, sess: {} };
/* @rack @sms @assemble — racking: scanning to a spot, the ready texts, undo (src/app/32-rack.js) */
  /* @rack — the rack mode in force */
  function rackModeNow(v) { return V2.rack.modeNow(rk.pick, v.pricebook.rackMode); }
  /* @rack — one order racked into THIS session */
  function rackSessAdd(o, cust, loc) { try { rkSess().rackSessAdd(o.number, o.custId, loc); rkSessKeep(); } catch (e) { try { errK().errNote('error', 'rack session count: ' + ((e && e.message) || e), 'rackSessAdd', null, null, (e && e.stack) || ''); } catch (_e) {} } }
  /* @rack @employee */
  function rkSess() { rkSessBack(); var v = views(), e = op && op.tab === 'rack' ? V2.employees.emp(v.staff, op.empId) : null; return asmXKit(v, e).rackSession(rk); }
  /* @rack — today's Rack count survives a reload */
  function rkSessDay() { return new Date().toLocaleDateString('en-US', { timeZone: V2.shop.TIMEZONE }); }
  /* @rack — bring today's kept count back into the Rack state after a reload */
  function rkSessBack() { if (rk.__rackSess || rk.sessBack) return; rk.sessBack = true; try { var k = JSON.parse(ls('dcpos-v2-racksess-' + S.id) || 'null'); if (k && k.ids && k.day === rkSessDay()) rk.__rackSess = { emp: k.emp || '', at: k.at || Date.now(), ids: k.ids }; } catch (e) {} }
  /* @rack — keep the count on this tablet after every change to it */
  function rkSessKeep() { var r = rk.__rackSess; if (r) ls('dcpos-v2-racksess-' + S.id, JSON.stringify({ day: rkSessDay(), emp: r.emp, at: r.at, ids: r.ids })); }
  /* @press @rack */
  function rackSpotHold(o) { var why = o.status === 'ready' ? '' : spotHoldWhy(o); if (why) { rk.msg = { kind: 'bad', text: why }; trail('rack-refused', why, { cid: o.custId, order: o.number }); render(); } return !!why; }
  /* @rack @scan */
  function rackScanNow(code) {
    var v = views(), cust = custOf(v); code = String(code || '').trim(); rk.msg = null; rk.manual = null;
    if (!code) { render(); return; }
    if (truckOn() && /^ALT-/i.test(code)) { rackAltScan(v, cust, code); return; }
    var f = findScan(v, code);
    if (!f && truckOn()) { f = rackTailScan(v, code); if (f === false) return; }
    if (!f) { rk.msg = { kind: 'bad', text: '"' + code + '" not found — scan the order\'s barcode' }; render(); return; }
    var o = f.order, c = cust[o.custId];
    if (truckOn()) {
      if (o.voided) { rk.msg = { kind: 'bad', text: o.number + ' was voided' }; render(); return; }
      if (o.status === 'pickedup') { rk.msg = { kind: 'bad', text: o.number + ' was already picked up' }; render(); return; }
      if (o.status === 'split') { rk.msg = { kind: 'bad', text: o.number + ' became bag invoices — scan the BAG tickets' }; render(); return; }
      if (o.alterations && o.status !== 'ready') {
        if (o.where === OUT_TO_ALTER || (!o.altBackAt && (o.status === 'received' || o.status === 'detailed'))) { rackAltScan(v, cust, 'ALT-' + o.number); return; }
        rk.msg = { kind: 'bad', text: '🧵 ' + o.number + ' is alterations — it is racked at the store, never on the van (to send it out, scan its ALT- code)' }; render(); return; }
      var van = '🚚 ' + truckVan();
      if (o.status === 'ready') { var mvT = { orderId: o.id, where: van }; if (o.where) mvT.from = o.where; if (rec('order.moved', o.id, mvT)) { rackSessAdd(o, c, van); rk.msg = { kind: 'ok', text: '🚚 ' + o.number + ' → ' + truckVan() }; } render(); syncNow(); return; }
      if (rackSpotHold(o)) return;
      if (rec('order.ready', o.id, { orderId: o.id, where: van })) { readyTextNow(o.id); rackSessAdd(o, c, van); rk.msg = { kind: 'ok', text: '🚚 ' + o.number + ' ready · on ' + truckVan() + ' · ' + custName(c) }; }
      render(); syncNow(); return;
    }
    var d = V2.rack.decide(o, c, rackModeNow(v));
    if (d.act === 'split') { rk.msg = { kind: 'bad', text: o.number + ' became bag invoices (' + o.childOrders.map(function (id) { var k = orderById(v, id); return k ? k.number : ''; }).filter(Boolean).join(', ') + ') — scan the BAG tickets' }; render(); return; }
    if (d.act === 'refuse') { rk.msg = { kind: 'bad', text: d.msg }; trail('rack-refused', d.msg, { cid: o.custId, order: o.number }); render(); return; }
    if ((d.act === 'manual' || d.act === 'ready') && rackSpotHold(o)) return;
    if (d.act === 'manual') { rk.manual = { orderId: o.id, why: d.msg, finish: !!d.finish }; render(); setTimeout(function () { var e = document.getElementById('rk-loc'); if (e) e.focus(); }, 0); return; }
    if (d.act === 'stay' || d.act === 'still') { rk.msg = { kind: 'info', text: d.msg }; render(); return; }
    if (d.act === 'move') {
      var mv = { orderId: o.id, where: d.where }; if (d.from) mv.from = d.from;
      if (!rec('order.moved', o.id, mv)) return; rackSessAdd(o, c, d.where);
      rk.msg = { kind: d.lineFlip ? 'warn' : 'ok', text: d.msg }; render(); syncNow(); return;
    }
    var rid = d.finish ? rackFinish(o) : o.id; if (!rid) { render(); return; }
    if (!rec('order.ready', rid, { orderId: rid, where: d.where })) return; readyTextNow(rid); var ro = orderById(views(), rid) || o; rackSessAdd(ro, c, d.where);
    if (rid !== o.id) rackFinishPrint(rid);
    rk.msg = { kind: 'ok', text: ro.number + ' ready · ' + d.where + ' · ' + custName(c) + (d.finish ? ' — finished at Rack (it never crossed assembly)' : '') }; render(); syncNow();
  }
  var ASM_HOLD_KEY = 'dcpos-v2-asm-held', ASM_HOLD_CAP_MS = 60 * 60000;
  /* @sms @assemble @storage — the ready texts held on this tablet while the assembler is still on Assemble */
  function asmHeld() { try { return JSON.parse(ls(ASM_HOLD_KEY) || '[]'); } catch (e) { return []; } }
  /* @sms @assemble */
  function asmHoldText(oid, again) { var h = asmHeld(), was = h.filter(function (x) { return x.id === oid; })[0]; if (!was) { was = { id: oid, at: Date.now() }; h.push(was); rec('order.set', oid, { orderId: oid, set: { readyTextHeldAt: Date.now() } }); } if (again) was.again = 1; ls(ASM_HOLD_KEY, JSON.stringify(h)); }
  /* @sms @assemble — the held ready texts go when Assemble is left */
  function asmFlushTexts(all) { var h = asmHeld(), keep = [], now = Date.now(), go = [], again = {}; h.forEach(function (x) { if (all || now - x.at >= ASM_HOLD_CAP_MS) { go.push(x.id); if (x.again) again[x.id] = 1; } else keep.push(x); }); ls(ASM_HOLD_KEY, keep.length ? JSON.stringify(keep) : null); asmSendHeld(go, again); }
  /* @sms @assemble */
  function asmSendHeld(ids, again) { if (!ids || !ids.length) return 0; var v = views(), told = logFold('textLog').told, done = {}, n = 0;
    ids.forEach(function (id) { var o = orderById(v, id); if (!o || o.status !== 'ready' || (told[o.id] && !(again && again[o.id] && told[o.id] < (o.readyAt || 0))) || done[o.custId]) return;     if (V2.texts.readyText(o, v.pricebook, v.orders, v.customers, v.money).held) return; done[o.custId] = 1; n++; readyTextNow(o.id); });
    return n; }
  /* @sms @assemble */
  function asmReadyHeld(oid) { var v = views(), o = orderById(v, oid); return !o || !!V2.texts.readyText(o, v.pricebook, v.orders, v.customers, v.money).held; }
  /* @sms @assemble @order */
  function asmRush(oid, parent) { var o = orderById(views(), oid); if (o && o.rushSet) return !!o.rush;   return !!((o && o.rush) || (parent && parent.rush)); }
  /* @sms @switch — an automatic text */
  function textOut(kind, custId, d, orderIds, after) {
    if (!d.sent) { rec('text.logged', custId, { custId: custId, kind: kind, status: 'not-sent', orderIds: (orderIds || []).slice(0, 50), reason: String(d.reason || '').slice(0, 300) }); return; }
    if (d.toAll && d.toAll.length > 1) { d.toAll.forEach(function (n, i) { textOut(kind, custId, Object.assign({}, d, { to: n, toAll: null }), orderIds, i === 0 ? after : null); }); return; }
    var hid = '', tid = textTid();
    var logIt = function (st, why, sid, wt) { var p = { custId: custId, kind: kind, status: st, to: d.to, body: d.body, orderIds: (orderIds || []).slice(0, 50) }; if (!custId) delete p.custId; if (why) p.reason = String(why).slice(0, 300); if (sid) p.sid = String(sid).slice(0, 64); if (hid) p.heldId = String(hid).slice(0, 40); if (wt) p.wait = wt; rec('text.logged', custId || ('ph' + String(d.to || '').replace(/[^0-9]/g, '').slice(-10)), p); syncNow(); if (after) after(wt ? 'waiting' : st, wt ? TEXT_WAIT_WORDS : why); };
    fetch('/v2/sms', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, to: d.to, body: d.body, kind: kind, custId: custId, orderIds: kind === 'ready' ? (orderIds || []).slice(0, 50) : undefined, tid: tid }) })
      .then(function (r) { return r.json(); })
      .then(function hand1093(j) { if (j && j.pin && j.door1093 && !j.retry1093) { pinRetry1093(j, '/v2/sms', { to: d.to, body: d.body, kind: kind, custId: custId, orderIds: kind === 'ready' ? (orderIds || []).slice(0, 50) : undefined, tid: tid }).then(function (j2) { hand1093(Object.assign({ retry1093: true }, j2)); }); return; }
        if (j && j.noAnswer) { logIt('failed', 'the hub did not answer', null, tid); return; }
        hid = (j && j.heldId) || ''; if (j && j.combined) logIt('held', j.error); else if (j && j.queued) logIt('queued', j.error); else if (j && j.ok) logIt('sent', null, j.sid); else if (j && j.blocked) logIt('blocked-' + j.blocked, j.error); else if (j && j.off) logIt('off', j.refused); else logIt('failed', (j && (j.error || j.refused)) || 'no answer'); tfAfter(j, d, kind, custId); }, function () { logIt('failed', 'the hub did not answer', null, tid); });
  }
  var TEXT_WAIT_WORDS = '📶 No internet — the text goes by itself once this tablet is back online';
  /* @sms */
  function textTid() { return 'tx' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  /* @sms @rack @switch — the ready text through the hub's sender */
  function readyTextNow(oid, again) {
    var v = views(), o = orderById(v, oid);
    if (!o || o.status !== 'ready') { if (!again) { setTimeout(function () { readyTextNow(oid, true); }, 500); return; }
      if (o && ['received', 'detailed', 'inprocess', 'assembled'].indexOf(o.status) >= 0) { rec('text.logged', o.custId, { custId: o.custId, kind: 'ready', status: 'not-sent', orderIds: [o.id], reason: ('Racked, but this tablet still read the order as ' + (o.status || 'not ready') + ' — no ready text was sent; text the customer').slice(0, 300) }); syncNow(); }
      return; }
    var d = V2.texts.readyText(o, v.pricebook, v.orders, v.customers, v.money);
    if (d.held) return;
    if (!d.sent) { rec('text.logged', o.custId, { custId: o.custId, kind: 'ready', status: 'not-sent', orderIds: [o.id], reason: String(d.reason || '').slice(0, 300) });
      if (d.reason === V2.texts.NO_TEXTABLE) { var cr = V2.texts.callRequest(o, v.customers, v.orders, logFold('inbox')); if (cr) rec('inbox.message', cr.id, cr); }
      syncNow(); return; }
    var told = v.orders.filter(function (x) { return x.custId === o.custId && x.status === 'ready' && !x.voided; }).map(function (x) { return x.id; }).slice(0, 50);
    (d.toAll && d.toAll.length > 1 ? d.toAll.slice(1) : []).forEach(function (n) { textOut('ready', o.custId, Object.assign({}, d, { to: n, toAll: null }), told, null); });
    var hid = '', tid = textTid();
    var logIt = function (st, why, sid, wt) { var p = { custId: o.custId, kind: 'ready', status: st, to: d.to, body: d.body, orderIds: told }; if (why) p.reason = String(why).slice(0, 300); if (sid) p.sid = String(sid).slice(0, 64); if (hid) p.heldId = String(hid).slice(0, 40); if (wt) p.wait = wt; rec('text.logged', o.custId, p); syncNow(); };
    fetch('/v2/sms', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, to: d.to, body: d.body, kind: 'ready', custId: o.custId, orderIds: told, tid: tid }) })
      .then(function (r) { return r.json(); })
      .then(function hand1093(j) { if (j && j.pin && j.door1093 && !j.retry1093) { pinRetry1093(j, '/v2/sms', { to: d.to, body: d.body, kind: 'ready', custId: o.custId, orderIds: told, tid: tid }).then(function (j2) { hand1093(Object.assign({ retry1093: true }, j2)); }); return; }
        if (j && j.noAnswer) { logIt('failed', 'the hub did not answer', null, tid); toast(TEXT_WAIT_WORDS.replace('the text', 'the ready text')); return; }
        hid = (j && j.heldId) || ''; if (j && j.combined) { logIt('held', j.error); toast('📲 ' + (custName(custOf(v)[o.custId]) || fmtPh(d.to)) + ' gets one ready text in ' + Math.max(1, Math.round((+j.waitMs || 120000) / 60000)) + ' min — anything else of theirs racked now goes in the same text'); } else if (j && j.queued) { logIt('queued', j.error); toast('🌙 Held for quiet hours — ' + (custName(custOf(v)[o.custId]) || fmtPh(d.to)) + ' gets it after 8am'); } else if (j && j.ok) { logIt('sent', null, j.sid); toast('Ready text sent'); } else if (j && j.off) { logIt('off', j.refused); toast('Ready text not sent: texting is switched off on the hub. Ask the owner to turn it back on.'); } else { logIt('failed', (j && (j.refused || j.error)) || 'no answer'); toast('The ready text did not go: ' + ((j && (j.refused || j.error)) || 'no answer'), true); } tfAfter(j, d, 'ready', o.custId); },
        function () { logIt('failed', 'the hub did not answer', null, tid); toast(TEXT_WAIT_WORDS.replace('the text', 'the ready text')); });
  }
  /* @rack @assemble @bag — an order still at assembly finished at Rack */
  function rackFinish(o) {
    var v = views(); o = orderById(v, o.id); if (!o) return null;
    if (o.status !== 'inprocess' || !V2.rack.atAssembly(o)) return o.id;
    var ls = o.lines || [];
    if (!(o.childOrders || []).length || !ls.length || ls.some(function (l) { return !l.lineId; })) return o.id;
    var rate = taxRate(v, o.store); if (rate == null) { toast('The price book has no sales tax for this store yet', true); return null; }
    var pls = V2.assembly.buildBagging(o, [{ lineIds: ls.map(function (l) { return l.lineId; }), kind: 'manual' }], { orders: v.orders, rate: rate, newId: function () { return uid('o'); }, release: 'always', item: asmCtx(v).item });
    if (!pls.length || !rec('order.bagged', o.id, pls[0])) return null;
    asmCarry(o.id);
    trail('rack-finished', o.number + ' → ' + pls[0].bag.number + ' finished at Rack', { cid: o.custId, order: o.number });
    return pls[0].bag.orderId;
  }
  /* @rack @print — the last bag made at Rack gets its own invoice */
  function rackFinishPrint(id) { var vb = views(), bo = orderById(vb, id); if (bo) printTicket(bo, vb, false, false); }
  /* @rack — manual mode's Save */
  function rackManualSave() {
    var m = rk.manual, v = views(), o = m && orderById(v, m.orderId); if (!o) { rk.manual = null; render(); return; }
    var loc = String((document.getElementById('rk-loc') || {}).value || '').trim().slice(0, 40), note = String((document.getElementById('rk-note') || {}).value || '').trim().slice(0, 200);
    if (!V2.rack.realSpot(loc)) { toast('Type where you put it — "Ready" has to say where the clothes are', true); return; }
    if (o.status !== 'ready' && spotGate(o.id)) return;
    if (m.finish && o.status !== 'ready') {
      var rid = rackFinish(o); if (!rid) { render(); return; }
      if (!rec('order.ready', rid, Object.assign({ orderId: rid, where: loc }, note ? { note: note } : {}))) return; readyTextNow(rid);
      var ro = orderById(views(), rid) || o; rackSessAdd(ro, custOf(v)[o.custId], loc); if (rid !== o.id) rackFinishPrint(rid);
      rk.manual = null; rk.msg = { kind: 'ok', text: ro.number + ' ready · ' + loc + (note ? ' — ' + note : '') + ' — finished at Rack (it never crossed assembly)' }; render(); syncNow(); return;
    }
    var ok = o.status === 'ready' ? rec('order.moved', o.id, Object.assign({ orderId: o.id, where: loc }, o.where ? { from: o.where } : {}, note ? { note: note } : {}))
                                  : rec('order.ready', o.id, Object.assign({ orderId: o.id, where: loc }, note ? { note: note } : {}));
    if (!ok) return; if (o.status !== 'ready') readyTextNow(o.id); rackSessAdd(o, custOf(v)[o.custId], loc);
    rk.manual = null; rk.msg = { kind: 'ok', text: o.number + ' ready · ' + loc + (note ? ' — ' + note : '') }; render(); syncNow();
  }
  var VANS = V2.shop.VANS;
  /* @rack @route @storage — whether this tablet is in on-truck mode */
  function truckOn() { return ls('dcpos-v2-ontruck') === '1'; }
  /* @rack @route — the van this tablet is loading */
  function truckVan() { var x = ls('dcpos-v2-van'); return VANS.indexOf(x) >= 0 ? x : VANS[0]; }
  /* @rack — open the ↩ box on one order */
  function rackUndoOpen(id) {
    var o = id ? orderById(views(), id) : null; rk.manual = null;
    if (!o) { rk.msg = { kind: 'bad', text: 'Order not found' }; rk.undo = null; rk.unrack = null; render(); return; }
    if (o.voided || !(o.status === 'ready' || o.status === 'assembled')) { rk.msg = { kind: 'warn', text: o.number + ' is ' + (o.voided ? 'voided' : statusWord(o)) + ' — only an order on the rack, or assembled and waiting, can be sent back from here' }; rk.undo = null; rk.unrack = null; render(); return; }
    rk.msg = null; rk.undo = o.id; rk.unrack = o.status === 'ready' ? o.id : null; render();
    setTimeout(function () { var w = document.querySelector('form[data-form="unasm"] input[name="why"]'); if (w) w.focus(); }, 0);
  }
  /* @rack @render — the ↩ Un-rack / Un-assemble box */
  function rackUndoHtml(v, cust) {
    var uo = rk.undo ? orderById(v, rk.undo) : null; if (uo && !(uo.status === 'ready' || uo.status === 'assembled') || (uo && uo.voided)) { if (rk.unrack === rk.undo) rk.unrack = null; rk.undo = null; uo = null; }
    var h = '<div class="card"><h2 style="margin:0">↩ Un-rack / Un-assemble</h2><form data-form="rk-undo" class="row" style="margin-top:8px"><label style="flex:1">Scan or type the ticket<input name="code" id="rk-undo-code" autocomplete="off" placeholder="an order on the rack, or assembled and waiting"></label><button class="plain">Find</button></form>';
    if (uo) {
      h += '<div class="card note" style="margin-top:10px"><b class="num">' + esc(uo.number) + '</b> ' + esc(custName(cust[uo.custId])) + ' · ' + (uo.status === 'ready' ? 'on the rack at <b>' + esc(uo.where || '—') + '</b>' : 'assembled, waiting to rack');
      if (uo.status === 'ready') h += '<div style="margin-top:8px"><b>Un-rack</b> <span class="muted">— back to production for a fix; it leaves the rack, scan it again when it is ready</span><div class="chips">' +
        ['Spot found', 'Touch-up', 'Wrinkled', 'Damage', 'Re-clean'].map(function (r) { return '<button class="chip" data-act="rk-unrack-do" data-reason="' + esc(r) + '">' + esc(r) + '</button>'; }).join('') + '</div></div>';
      h += '<form data-form="unasm" data-id="' + esc(uo.id) + '" class="row" style="margin-top:8px"><label style="flex:1"><b>Un-assemble</b> <span class="muted">— back to In Process, scanned into a bay again. Why? (on the history)</span><input name="why" placeholder="e.g. wet-press shirts need re-pressing"></label><button class="plain" style="color:var(--warn)">↩📦 Un-assemble</button></form>' +
        '<div class="row" style="margin-top:6px"><button class="plain" data-act="rk-undo-cancel">Cancel</button></div></div>';
    }
    return h + '</div>';
  }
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

/* @route @card @screen — the driver at the door: checkout, alterations, and the route's buttons (src/app/35-route-door.js) */
  /* @route @wizard @screen — the stop's door */
  function renderRouteDoor(v) { var k2 = doorKit(v), cid = rt.door, w = k2.wizGet(), body;
    if (!k2.custById[cid]) { if (w && w.cid === cid) k2.wizClear(); rt.door = null; toast('That customer is not on this tablet any more — the stop was cleared', true); render(); return; }
    if (!w || w.cid !== cid) { k2.wizStart(cid, true); w = k2.wizGet(); }
    if (!w) { rt.door = null; render(); return; }
    if (w.step === 'declined') body = k2.wizRenderDeclined((k2.wizWho() || k2.custById[cid]).id);
    else if (w.step === 'checkout') body = rtCheckoutHTML(v, k2, k2.wizWho() || k2.custById[cid]);
    else if (w.step === 'neworder') body = k2.wizRenderNewOrder(cid); else if (w.step === 'nextstop') body = k2.wizRenderNextStop(cid);
    else body = k2.wizRenderConfirm(cid);
    main('<div class="v1rep">' + body + '</div>'); }
  /* @route @card @switch */
  function rtCardOnFile(k2, c) { var kc = c ? k2.custById[c.id] : null, cd = kc ? k2.defaultCard(kc) : null; return cd && cd.token ? cd : null; }
  /* @route @money @card @screen */
  function rtCheckoutHTML(v, k2, c) {
    var rk2 = k2.route, ords = rk2.routeConfirmOrders(c.id), payer = rk2.billCust(c), hold = rk2.acctOnHold(payer), onAcct = rk2.custOnAccount(c), addr = rk2.driverAddr(c), due = 0;
    var h = k2.wizHead(c, 'checkout') + '<div class="panel"><div style="font-size:19px;font-weight:800;cursor:pointer" onclick="customerCard(' + jsArg(c.id) + ')">' + esc(k2.custName(c)) + ' <span class="muted" style="font-size:13px">▸ history &amp; items</span></div>' + (addr ? '<div class="muted" style="margin:3px 0">📍 ' + esc(addr) + '</div>' : '') + (c.routeNotes ? '<div style="margin:4px 0;font-size:14px">📝 ' + esc(c.routeNotes) + '</div>' : '') +
      '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px">' + (c.phone ? '<a class="btn" href="tel:' + esc(c.phone) + '">📞 Call</a><a class="btn" href="sms:' + esc(c.phone) + '">💬 Text</a>' : '') + (addr ? '<a class="btn" href="' + esc(rk2.mapsUrl(addr)) + '" target="_blank" rel="noopener">🧭 Navigate</a>' : '') + '</div></div>';
    if (hold) h += '<div class="panel" style="background:#fdeaea;border:2px solid #c0392b"><div style="font-weight:800;color:#c0392b">⛔ DO NOT DELIVER</div><p class="help" style="margin:4px 0 0">Account is on hold — collect <b>' + money(Math.round((payer.balance || 0) * 100)) + '</b> before handing anything off.</p></div>';
    if (!ords.length) return h + '<div class="panel"><div style="font-weight:700">📦 Nothing on the van for this stop</div><p class="help" style="margin:5px 0 0">Their clothes are not loaded, or they were already delivered.</p></div><div class="panel"><div class="col"><button class="btn" onclick="wizStepTo(\'neworder\')">→ Did they give you a bag?</button><button class="back" onclick="wizAbandon()">← Back to my route</button></div></div>';
    var pcT = 0, bagT = 0, notLoaded = 0, rows = ords.map(function (o) { var o2 = orderById(v, o.id), open = o2 ? V2.prepay.orderOpen(o2, v.money) : 0, pcs = o.kind === 'washfold' ? V2.pricing.wfPieces(o) : k2.orderPieces(o), bags = rk2.orderBags(o), loaded = (o.status === 'Racked'); due += open; pcT += pcs; bagT += bags; if (!loaded) notLoaded++;    
      return '<tr><td style="cursor:pointer" onclick="routeOrder(' + jsArg(o.id) + ')"><b>' + esc(o.number) + '</b> <span class="muted" style="font-size:12px">›</span><br>' + (loaded ? '<span class="pill rack">✅ on the van</span>' : '<span class="pill" style="background:#e8a13a;color:#fff">⚠ not loaded</span>') + ' <span class="muted" style="font-size:11.5px">' + bags + ' bag' + (bags !== 1 ? 's' : '') + '</span></td><td>' + (String(o.rackLoc || '').trim() ? esc(o.rackLoc) : '<span class="muted">—</span>') + '</td><td class="right"><b>' + (o.kind === 'washfold' ? esc(V2.pricing.wfQty(o, 'pc')) : pcs) + '</b></td><td class="right">' + money(open) + (o2 && open < (o2.total || 0) ? ' <span class="muted" style="font-size:11.5px">of ' + money(o2.total) + '</span>' : '') + '</td>' +
        '<td class="right"><button class="back" style="white-space:nowrap;padding:4px 8px;font-size:12px" title="Keep working — leave this one with us" onclick="routeSplitOff(' + jsArg(o.id) + ')">↩</button></td></tr>'; });
    h += '<div class="panel"><div style="font-weight:700">HANDING OFF · ' + ords.length + ' order' + (ords.length !== 1 ? 's' : '') + ' <span class="muted" style="font-weight:400;font-size:12.5px">tap an order to split a piece off if it needs more work</span></div><div style="overflow-x:auto"><table style="font-size:13.5px;margin:6px 0 0"><tr><th>Order #</th><th>Loc</th><th class="right">Pcs</th><th class="right">Due</th><th></th></tr>' + rows.join('') +
      '<tr style="border-top:2px solid"><td colspan="2"><b>' + ords.length + ' order' + (ords.length !== 1 ? 's' : '') + ' · ' + bagT + ' bag' + (bagT !== 1 ? 's' : '') + '</b></td><td class="right"><b>' + (ords.some(function (o) { return o.kind === 'washfold'; }) ? esc(V2.pricing.wfQty(ords, 'pc')) : pcT) + '</b></td><td class="right"><b>' + money(due) + '</b></td><td></td></tr></table></div>' +
      (notLoaded ? '<p class="help" style="color:#a86412;margin:7px 0 0">⚠ ' + notLoaded + ' of these ' + (notLoaded > 1 ? 'aren\'t' : 'isn\'t') + ' loaded on the van yet — look for ' + (notLoaded > 1 ? 'them' : 'it') + ' (' + V2.stores.name(V2.stores.routeCounter) + ' wash &amp; fold + comforters are finished and shelved in the store). Scan to rack when you load ' + (notLoaded > 1 ? 'them' : 'it') + '.</p>' : '') + (due > 0 ? '<p class="help" style="margin:7px 0 0">' + (onAcct ? '🧾 ' + money(due) + ' billed to their account.' : rtCardOnFile(k2, c) ? '💳 ' + money(due) + ' will be charged to ' + esc(k2.payCardBrandMask(rtCardOnFile(k2, c))) + ' when you confirm.' : '💵 ' + money(due) + ' added to their balance on delivery.') + '</p>' : '') + '</div>';
    if (hold) return h + '<div class="panel" style="background:#fdeaea;border-left:4px solid #c0392b"><div style="font-weight:800;font-size:17px">⛔ Do not hand these over</div><div style="margin-top:4px">' + esc(k2.custName(payer)) + ' owes <b>' + money(Math.round((payer.balance || 0) * 100)) + '</b> and the account is on hold.</div><p class="help" style="margin:6px 0 0">Take the clothes back to the van. The office has to clear the account first.</p></div><div class="panel"><div class="col"><button class="btn" onclick="wizStepTo(\'neworder\')">→ Nothing delivered — did they give you a bag?</button><button class="back" onclick="wizAbandon()">← Back to my route</button></div></div>';
    var rtCd = V2.prepay.cashAtDoor(ords.map(function (o) { return orderById(v, o.id); }).filter(Boolean), v.money, v.orders), rtCash = rtCd.owe > 0 ? ' ' + money(rtCd.pay) + (rtCd.pay !== rtCd.owe ? ' <span class="muted" style="font-size:12px">(🪙 cash rounding ' + (rtCd.pay < rtCd.owe ? '−' : '+') + money(Math.abs(rtCd.pay - rtCd.owe)) + ')</span>' : '') : '';
    var pay = function (how, label, cls) { return '<button class="' + (cls || 'btn') + '" data-act="rt-deliver" data-how="' + how + '" data-cid="' + esc(c.id) + '">' + label + (how === 'cash' ? rtCash : '') + '</button>'; };
    if (!(due > 0)) h += '<div class="panel"><div style="font-weight:700;font-size:16px;margin-bottom:6px">✅ Nothing to collect here</div><p class="help" style="margin:0 0 10px">' + esc(k2.zeroDueWhy(c, ords)) + '</p><div class="col">' + pay('none', '✓ Hand it over — nothing due →', 'btn green') + '</div><details style="margin-top:10px"><summary class="muted" style="font-size:13px">They want to pay anyway</summary><div class="col" style="margin-top:8px">' + pay('cash', '💵 Take cash anyway', 'back') + pay('check', '🧾 Take a check anyway', 'back') + '</div></details></div>';
    else h += '<div class="panel"><div style="font-weight:700;font-size:16px;margin-bottom:8px">💳 How do you want to check out? <span class="muted" style="font-weight:400">— ' + money(due) + ' due</span></div><div class="col">' + (onAcct ? pay('account', '📋 Bill to their account', 'btn green') : '') + (rtCardOnFile(k2, c) ? pay('card', '💳 Card on file ' + esc(k2.payCardBrandMask(rtCardOnFile(k2, c))), onAcct ? 'btn' : 'btn green') : '') + pay('cash', '💵 Cash') + pay('check', '🧾 Check') + (onAcct ? '' : pay('account', '🛍 PNP — picked up, not paid <span class="muted" style="font-size:12px">(owner OK)</span>', 'back')) + '</div><p class="help" style="margin:8px 0 0">Whatever you pick, every piece is accounted for — anything not paid on the spot lands on the office’s <b>Needs&nbsp;Collection</b> list. One stop, one card charge for everything delivered.</p></div>';
    var nw = rk2.routeWeds(2)[1] || rk2.nextRouteWed();
    return h + '<div class="panel" style="text-align:center;padding:12px;background:#fff6e6;border:2px solid #c47f17"><button class="btn" style="width:100%;padding:16px;font-size:17px;font-weight:700;background:#c47f17;color:#fff;border-color:#c47f17" data-act="rt-defer" data-cid="' + esc(c.id) + '">📅 Not ready — deliver next week (' + esc(k2.fmtDate(nw)) + ')</button></div>';
  }
  /* @route @stop */
  function rtAltVendorOther(k, c) { return Object.keys(k.custById).map(function (id) { return k.custById[id]; }).filter(function (x) { return x && x.altVendor && (!c || x.id !== c.id); })[0] || null; }
  /* @route @stop */
  function rtAltVendorAsk(k, c) { var on = !c.altVendor, o = rtAltVendorOther(k, c), nm = esc(k.custListLabel(c));
    if (on && o) { toast('🧵 ' + k.custListLabel(o) + ' is already the alterations stop — make it an ordinary stop first', true); return; }
    window.__v1modal('<h2>🧵 ' + (on ? 'Make ' + nm + ' the alterations contractor’s stop?' : nm + ' — an ordinary stop again?') + '</h2><p>' + (on ? 'On the run its stop becomes ONE button that opens the alterations scanner — no 📦 Start this stop, no bag question. Pickups are no longer asked there.' : 'On the run it goes back to 📦 Start this stop and the bag question.') + '</p>' +
      '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" data-act="rt-altvendor-yes" data-cid="' + esc(c.id) + '" data-on="' + (on ? '1' : '0') + '">' + (on ? '🧵 Yes — the alterations stop' : 'Yes — an ordinary stop') + '</button></div>');
  }
  /* @screen @route @stop @print — one stop in full */
  function renderRouteStop(v, k) {
    var c = k.custById[rt.cid]; if (!c) { rt.cid = null; renderRoute(); return; }
    var ords = k.routeConfirmOrders(c.id), payer = k.billCust(c), hold = k.acctOnHold(payer), onAcct = k.custOnAccount(c);
    var v2o = function (id) { return orderById(v, id); }, owedAll = ords.reduce(function (s, o) { var o2 = v2o(o.id); return s + (o2 ? V2.prepay.orderOpen(o2, v.money) : 0); }, 0);
    var bagToday = !!(c.bagPicked && c.bagOrderId && (v2o(c.bagOrderId) || {}).receivedAt >= today());
    var addr = k.driverAddr(c), dk = doorKit(v), pushed = dk.routePushedOrders(c.id), avOther = rtAltVendorOther(k, c);    
    main('<div class="card"><div class="row between"><h2 style="margin:0">Stop ' + (c.stop || '–') + ' · ' + esc(k.custListLabel(c)) + '</h2><button class="plain" data-act="rt-back">Back to the run</button></div>' +
      (addr ? '<div style="margin:8px 0 4px">📍 ' + esc(addr) + '</div>' : '') +
      ((c.phone || addr) ? '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px">' + (c.phone ? '<a class="btn" href="tel:' + esc(c.phone) + '" style="flex:1;min-width:100px;text-align:center">📞 Call</a><button class="plain" style="flex:1;min-width:100px" onclick="go(\'msglog\',{cid:' + jsArg(c.id) + '})">💬 Text</button>' : '') + (addr ? '<a class="btn" href="' + esc(k.mapsUrl(addr)) + '" target="_blank" rel="noopener" style="flex:1;min-width:100px;text-align:center">🧭 Navigate</a>' : '') + '</div>' : '') +
      (c.routeNotes ? '<p class="note" style="margin-top:8px">' + esc(c.routeNotes) + '</p>' : '') +
      '<div class="row" style="margin-top:8px;gap:8px;flex-wrap:wrap"><button class="back" style="flex:1;min-width:150px" onclick="printCCOFNotice(' + jsArg(c.id) + ')">🖨 Print “update card” slip</button></div>' +
      (hold ? '<p class="bad" style="font-weight:700">⛔ DO NOT DELIVER — collect ' + money(Math.round((payer.balance || 0) * 100)) + ' first (account ' + k.acctOldestUnpaidDays(payer) + ' days overdue)</p>' : '') + '</div>' +
      '<div class="card"><h2>Delivering (' + ords.length + ')</h2>' + (ords.length ? '<table><tbody>' + ords.map(function (o) { var o2 = v2o(o.id); return '<tr><td class="num">' + esc(o.number) + (o.stopNote ? '<br><span class="muted">📝 ' + esc(o.stopNote) + '</span>' : '') + '</td><td class="num">' + money(o2 ? o2.total : 0) + '</td><td class="num">' + (o2 ? money(V2.prepay.orderOpen(o2, v.money)) + ' open' : '') + '</td></tr>'; }).join('') + '</tbody></table>' +
        (hold ? '' : '<div class="row" style="margin-top:10px"><button class="go" data-act="rt-review">✓ Review &amp; deliver ' + ords.length + ' order' + (ords.length > 1 ? 's' : '') + ' →</button></div>') : '<p class="muted">Nothing to deliver at this stop.</p>') + (pushed.length ? '<p class="note" style="margin-top:8px">📅 ' + pushed.length + ' order' + (pushed.length > 1 ? 's' : '') + ' pushed to next week (' + esc(dk.fmtDate(pushed[0].deliverAfter)) + ') <button class="plain" onclick="routeUndoDefer(' + jsArg(c.id) + ')">↩ Deliver today after all</button></p>' : '') + '</div>' +
      (function () { var mine = Object.keys(dk.orderById).map(function (id) { return dk.orderById[id]; }).filter(function (o) { return o.customerId === c.id && k.isActive(o); }); if (!mine.length) return '';
        return '<details class="card v1rep"><summary style="cursor:pointer;font-weight:600">Change an order <span class="muted" style="font-weight:400;font-size:12.5px">(put on/off the route, open one to split a piece off)</span></summary>' + mine.map(function (o) { var onRoute = ['Ready', 'Racked'].indexOf(o.status) >= 0, bg = k.orderBags(o);
          return '<div class="list-item"><div style="flex:1;min-width:0"><b style="cursor:pointer" onclick="routeOrder(' + jsArg(o.id) + ')">' + esc(o.number) + ' ›</b> ' + dk.statusPill(o.status) + ' <span class="muted" style="font-size:12px">' + bg + ' bag' + (bg !== 1 ? 's' : '') + ' · ' + (o.kind === 'washfold' ? esc(V2.pricing.wfQty(o, 'pc')) : dk.orderPieces(o) + ' pc') + (String(o.rackLoc || '').trim() ? ' · 📍 ' + esc(o.rackLoc) : '') + '</span></div><div style="display:flex;gap:4px;white-space:nowrap;flex-wrap:wrap">' +
            (onRoute ? '<button class="back" onclick="routeSplitOff(' + jsArg(o.id) + ')">↩ Off route</button>' : '<button class="btn" onclick="routeSplitOn(' + jsArg(o.id) + ')">🚚 Put on route</button>') + '<button class="back" onclick="stopNoteAsk(' + jsArg(o.id) + ')">📝 Stop note</button><button class="back" onclick="routeOrder(' + jsArg(o.id) + ')">✏️ Open</button></div></div>'; }).join('') + '</details>'; })() +
      '<div class="card"><h2>Pickup</h2>' + (bagToday ? '<div class="row"><button class="go" data-act="rt-bag">🛍 Bag picked up ✓ · ' + esc((v2o(c.bagOrderId) || {}).number || '') + '</button><span class="muted" style="font-size:13px">Tapped by mistake? Tap it again — the bag is taken back while nobody has touched it.</span></div>' :
        (c.altVendor ? '<div class="row"><button class="go" onclick="routeAltStop(' + jsArg(c.id) + ')">🧵 Scan alterations in &amp; out →</button>' : '<div class="row"><button class="go" data-act="rt-bag">🛍 Picked up a bag</button><button class="plain" data-act="rt-nopick">🚫 No pickup</button>') + (c.alwaysPickup ? '<button class="plain" data-act="rt-skip">★ Sit out this run</button>' : '') + '</div>') +
        (c.altVendor || !avOther ? '<p class="help" style="margin:8px 0 0"><button class="plain" data-act="rt-altvendor" style="font-size:12.5px">' + (c.altVendor ? '🧵 The alterations contractor ✓ — make it an ordinary stop' : '🧵 Make this the alterations contractor’s stop') + '</button></p>' : '') + '</div>' +     '<div class="card v1rep">' + dk.routeHistory(c.id) + '</div>');
  }
  /* @print @card @stop @switch — the slip kit on what this tablet holds */
  function ccofSlipKit(v) { var k2 = routeKit(v);
    return V2.ccofslip.kitFor(v.pricebook, v.customers, { cust: function (id) { return k2.custById[id] || null; }, custListLabel: k2.custListLabel, toast: function (m) { toast(m, /^Could not|not found/.test(m)); }, homeStore: function () { return Number(store()) || V2.stores.routeCounter; },
      logEvent: function (type, detail) { rec('audit.logged', 'station', { job: 'station', type: String(type).slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }); },
      printOn: printOn, print: function (t) { sendToPrinter(t, true); }, show: function (t, why) { showTicket(t, why); } }); }
  /* @print @card @stop */
  window.printCCOFNotice = function (cid) { ccofSlipKit(views()).printSlip(cid); };
  /* @route @delivery @card — the driver's buttons at a stop */
  /* @route @money @card — the route screen's taps */
  function routeAct(act, b) {
    var v = views(), k = routeKit(v);
    if (act === 'rt-newcust') { rd.form = rd.form ? null : { first: '', last: '', phone: '', address: '', note: '' }; render(); return; }
    if (act === 'rt-newcancel') { rd.form = null; render(); return; }
    if (act === 'rt-newsave' || act === 'rt-newbag') { rdNew(v, act === 'rt-newbag'); return; }
    if (act === 'rt-addrun' || act === 'rt-addbag') { var cA = v.customers.filter(function (x) { return x.id === b.dataset.id; })[0]; if (cA) rdAdd(v, cA, act === 'rt-addbag'); return; }
    if (act === 'rt-route') { rt.route = b.dataset.v; rt.cid = null; render(); return; }
    if (act === 'rt-day') { rt.day = b.dataset.v; rt.cid = null; render(); return; }
    if (act === 'rt-all') { rt.all = !rt.all; render(); return; }
    if (act === 'rt-open') { rt.cid = b.dataset.id; render(); window.scrollTo(0, 0); return; }
    if (act === 'rt-back') { rt.cid = null; render(); return; }
    if (act === 'rt-text-seen') { rtTextSee(b.dataset.id); render(); return; }
    if (act === 'rt-text-nopickup') { rtTextSee(b.dataset.id); doorKit(v).routeNoPickup(b.dataset.cid); return; }
    if (act === 'rt-driver') { routeGo('driver'); return; }
    if (act === 'rt-filt') { rt.p.filt = b.dataset.v; rt.p.q = ''; render(); return; }
    if (act === 'rt-manifest') { sendToPrinter({ text: k.manifestText(rt.route, rt.day), rack: '', qr: '', store: V2.stores.routeCounter, copies: 1 }, true); return; }
    if (act === 'rt-add') { if (rec('customer.edited', b.dataset.id, { custId: b.dataset.id, set: { needsPickup: true, pickupDate: rt.day } })) toast('Added to the run on ' + V2.usdates.usDay(rt.day)); render(); syncNow(); return; }
    var c = k.custById[b.dataset.cid || rt.cid || rt.door]; if (!c) return;
    if (act === 'rt-review') { routeGo('routeConfirm', { cid: c.id }); return; }
    if (act === 'rt-defer') { doorKit(v).wizDeferNextWeek(c.id); return; }
    if (act === 'rt-altvendor') { rtAltVendorAsk(k, c); return; }
    if (act === 'rt-altvendor-yes') { window.closeModal(); var avOn = b.dataset.on === '1', avO = rtAltVendorOther(k, c); if (!!c.altVendor === avOn) { render(); return; }
      if (avOn && avO) { toast('🧵 ' + k.custListLabel(avO) + ' is already the alterations stop — make it an ordinary stop first', true); return; }
      if (rec('customer.edited', c.id, { custId: c.id, set: { altVendor: avOn } })) toast(avOn ? '🧵 ' + k.custListLabel(c) + ' is the alterations stop — on the run it opens the scanner' : '🧵 ' + k.custListLabel(c) + ' is an ordinary stop again'); render(); syncNow(); return; }
    if (act === 'rt-nopick') { doorKit(v).routeNoPickup(c.id); return; }
    if (act === 'rt-skip') { if (rec('customer.edited', c.id, { custId: c.id, set: { skipPickup: rt.day } })) toast('★ Sits out the ' + V2.usdates.usDay(rt.day) + ' run'); rt.cid = null; render(); syncNow(); return; }
    if (act === 'rt-bag') { doorKit(v).routeBag(c.id); return; }
    if (act === 'rt-deliver') {
      var how = b.dataset.how, payer = k.billCust(c);
      if (k.acctOnHold(payer)) { toast('⛔ On hold — collect ' + money(Math.round((payer.balance || 0) * 100)) + ' first', true); return; }
      if (how !== 'card') { doorKit(v).routeCheckout(c.id, how === 'pnp' ? 'account' : how); return; }
      doorKit(v).routeCheckout(c.id, 'card');   /* @card */
    }
  }
  var ROUTE_DRAWER_STORE = String(V2.stores.routeCounter);
  var PRINT_KEY = 'dcpos-v2-print';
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
/* @report @permission @payroll — the office: reports, taking the drawer, payroll's start, passwords (src/app/37-office-reports.js) */
  /* @report — a day as YYYY-MM-DD in local time */
  function isoDay(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  /* @report — the Reports date range */
  function admRange() { var t = new Date(); if (!adm.range) adm.range = { rfrom: isoDay(new Date(t.getFullYear(), t.getMonth(), 1)), rto: isoDay(t), rsplit: '' }; return adm.range; }
  /* @report @money @archive */
  function reportKit(v) { var a = viewsAll(); return V2.reports.kitFor(v.pricebook, a.orders, v.customers, a.money, logFold('till'), admRange(), { printHTMLDoc: printDoc }); }
  /* @print @report */
  function printDoc(title, body) { var w = window.open('', '_blank'); if (!w) { toast('The browser blocked the print window — allow pop-ups for this page', true); return; }
    w.document.write('<!doctype html><title>' + esc(title) + '</title><style>body{font:13px system-ui,sans-serif;margin:24px;color:#000;background:#fff}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #ccc;padding:5px 6px;text-align:left}.r{text-align:right}.tot td{font-weight:800;border-top:2px solid #000}.sub,.note{color:#444}</style>' + body);
    w.document.close(); w.focus(); w.print(); }
  /* @report @permission */
  window.altReportPDF = function () { var v = views(); if (!admCan(v, 'reports')) { toast('🔒 Needs the reports right', true); return; } reportKit(v).altReportPDF(); };
  var admTake = { month: null, qb: {}, busy: false, err: '' };
  /* @report @owner */
  function admTakeLoad(mo, to, pm, pto) {
    if (!/^\d{4}-\d{2}$/.test(mo) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return; admTake.busy = true; admTake.err = ''; render();
    var want = [[mo, to]].concat(/^\d{4}-\d{2}$/.test(pm || '') && /^\d{4}-\d{2}-\d{2}$/.test(pto || '') ? [[pm, pto]] : []);
    var one = function (i) { if (i >= want.length) { admTake.busy = false; render(); return; }
      fetch('/v2/qb', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, what: 'lines', start: want[i][0] + '-01', end: want[i][1] }) }).then(function (r) { return r.json(); })
        .then(function (j) { if (j && j.ok && j.lines) { admTake.qb[want[i][0] + '|' + want[i][1]] = j; one(i + 1); } else { admTake.busy = false; admTake.err = (j && (j.error || j.refused)) || 'QuickBooks did not answer'; render(); } })
        .catch(function (e) { admTake.busy = false; admTake.err = String((e && e.message) || e); render(); }); };
    one(0);
  }
  /* @report @owner @money — this month at LAST month's cost pace */
  function admTakePace(prevQb, t, now) {
    if (!prevQb || !prevQb.lines) return '';
    var full = V2.reports.monthTake({ sales: 0, payroll: [], qbLines: prevQb.lines }).fixed, days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(), pace = Math.round(full * now.getDate() / days * 100) / 100, more = Math.round((pace - t.fixed) * 100) / 100;
    if (!(more > 0)) return '';
    var d = function (x) { return money(Math.round(x * 100)); };
    return '<tr><td colspan="2" class="muted" style="padding-top:10px">At last month\'s costs (' + d(full) + ' for the month, ' + now.getDate() + ' of ' + days + ' days = ' + d(pace) + '), ' + d(more) + ' more is still to come:</td></tr>' +
      '<tr><td>Left over at that pace</td><td class="num">' + d(t.left - more) + '</td></tr><tr><td><b>Your take at that pace</b></td><td class="num"><b>' + d(t.take - more) + '</b></td></tr>';
  }
  /* @report @owner @render — the owner's month card on Reports */
  function admTakeCard(v) {
    if (!admIsOwner(v)) return '';
    var now = new Date(), cur = isoDay(now).slice(0, 7), last = isoDay(new Date(now.getFullYear(), now.getMonth() - 1, 15)).slice(0, 7), mo = admTake.month || last;
    var y = Number(mo.slice(0, 4)), mi = Number(mo.slice(5, 7)) - 1, from = isoDay(new Date(y, mi, 1)), isCur = mo === cur, to = isCur ? isoDay(now) : isoDay(new Date(y, mi + 1, 0));
    var lbl = new Date(y, mi, 15).toLocaleString('en-US', { month: 'long', year: 'numeric' }) + (isCur ? ' (so far)' : '');
    var h = '<div class="card"><h2>📈 Your month</h2><div class="chips">' + [[last, 'Last month'], [cur, 'This month so far']].map(function (x) { return '<button class="chip' + (x[0] === mo ? ' on' : '') + '" data-act="adm-take" data-m="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
    var qb = admTake.qb[mo + '|' + to], lastTo = isoDay(new Date(now.getFullYear(), now.getMonth(), 0)), pace = isCur ? ' data-pm="' + last + '" data-pto="' + lastTo + '"' : '';
    if (!qb) return h + '<p style="margin-top:10px"><button class="go" data-act="adm-take-load" data-m="' + mo + '" data-to="' + to + '"' + pace + (admTake.busy ? ' disabled' : '') + '>' + (admTake.busy ? '📗 Reading QuickBooks…' : '📗 Read ' + esc(lbl) + ' from QuickBooks') + '</button></p>' + (admTake.err ? '<p class="warn">⚠ ' + esc(admTake.err) + '</p>' : '') + '</div>';
    var sales = reportKit(v).salesTaxReportData(from, to, false).stores.reduce(function (s, r) { return s + (r.netSub != null ? r.netSub : r.sub) - ((r.since && r.since.sub) || 0); }, 0);
    var me = admEmp(v), pk = payrollKit(v), per = { start: new Date(y, mi, 1).getTime(), end: isCur ? now.getTime() : new Date(y, mi + 1, 0, 23, 59, 59, 999).getTime(), label: lbl };
    var rows = (v.staff.employees || []).map(function (e) { return { name: e.name || '', gross: V2.payroll.grossFor(pk, e.id, per), owner: !!me && e.id === me.id }; }).filter(function (r) { return r.gross > 0; });
    var t = V2.reports.monthTake({ sales: sales, payroll: rows, qbLines: qb.lines, empTaxPct: 0.09 }), d = function (x) { return money(Math.round(x * 100)); };
    var line = function (k, x, bold, note) { return '<tr><td>' + (bold ? '<b>' + k + '</b>' : k) + (note ? ' <span class="muted">' + note + '</span>' : '') + '</td><td class="num">' + (bold ? '<b>' + d(x) + '</b>' : d(x)) + '</td></tr>'; };
    h += '<p class="muted" style="margin-top:8px">' + esc(lbl) + ' · sales are what was picked up (before tax); costs are QuickBooks\' as booked (cash basis), less the sales tax it pays over.</p><table><tbody>' +
      line('Sales', t.sales) + line('− Staff payroll', t.staffWages) + line('− Your payroll', t.ownerWages) + line('− Employer payroll taxes', t.empTax, false, '(estimate, ' + Math.round(t.empTaxPct * 100) + '%)') +
      line('− Costs in QuickBooks', t.fixed) + line('= Left over', t.left, true, t.margin == null ? '' : '(' + t.margin + '% of sales)') +
      '<tr><td><b>Your take</b> <span class="muted">(your payroll + left over)</span></td><td class="num"><b class="' + (t.take < 0 ? 'warn' : '') + '" style="font-size:20px">' + d(t.take) + '</b></td></tr>' + admTakePace(isCur ? admTake.qb[last + '|' + lastTo] : null, t, now) + '</tbody></table>' +
      '<details style="margin-top:8px"><summary>The costs, by account</summary><table><tbody>' + (t.costs.length ? t.costs.map(function (c) { return '<tr><td>' + esc(c.account) + '</td><td class="num">' + d(c.amount) + '</td></tr>'; }).join('') : '<tr><td class="muted">Nothing booked yet</td><td></td></tr>') + '</tbody></table></details>' +
      '<details><summary>Payroll, by person</summary><table><tbody>' + rows.map(function (r) { return '<tr><td>' + esc(r.name) + (r.owner ? ' <span class="muted">(you)</span>' : '') + '</td><td class="num">' + d(r.gross) + '</td></tr>'; }).join('') + '</tbody></table></details>' +
      '<p class="muted" style="margin-top:6px">' + (V2.shop.OLD_SYSTEM ? 'Sales rung in ' + V2.shop.OLD_SYSTEM + ' are not counted here (September still had some). ' : '') + 'Bank deposits lag card payouts by a few days, so this month\'s costs fill in as QuickBooks catches up. <button class="plain" data-act="adm-take-load" data-m="' + mo + '" data-to="' + to + '"' + pace + '>↻ Read again</button></p></div>';
    return h;
  }
  /* @report @render — the Reports page */
  function admReports(v) {
    var r = admRange(), k = reportKit(v), html = k.adminReports();
    var cut = html.indexOf('<div class="row" style="justify-content:space-between;align-items:center;margin-top:14px">'); if (cut > 0) html = html.slice(cut);
    html = html.replace(/<button[^>]*>[\s\S]*?<\/button>/g, '').replace(/<label style="cursor:pointer;display:block;margin-top:6px;font-size:13px">[\s\S]*?<\/label>/, '').replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/gi, '');
    html = html.replace('✂ Alterations</h3>', '✂ Alterations</h3>' + (reportKit(v).alterationsData(r.rfrom, r.rto).count ? '<button class="btn" onclick="altReportPDF()">🖨 Print / PDF</button>' : ''));
    html = html.replace('📦 Uncollected orders (Ready, not picked up)</h3>', '📦 Uncollected orders (Ready, not picked up)</h3><button class="btn" onclick="runReminders()">▶ Run reminders now</button>');
    var dh = V2.reports.drawerHistory(logFold('till'), v.money).slice(0, 12), sn = function (s) { var x = v.pricebook.stores[String(s)]; return x ? x.name : 'Store ' + s; };
    var h = '<div class="card"><h2>Reports</h2><form data-form="adm-range" class="row"><label>From<input type="date" name="rfrom" value="' + esc(r.rfrom) + '"></label><label>To<input type="date" name="rto" value="' + esc(r.rto) + '"></label>' +
      (V2.stores.routeStoreId ? '<label class="check" style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="rsplit"' + (r.rsplit === '1' ? ' checked' : '') + '> ' + esc(V2.stores.name(V2.stores.routeStoreId)) + ' as its own line</label>' : '') + '<button class="go">Show</button></form>' +
      '<div class="chips" style="margin-top:10px">' + [['today', 'Today'], ['7', '7 days'], ['month', 'This month'], ['lastmonth', 'Last month']].map(function (q) { return '<button class="chip" data-act="adm-qr" data-q="' + q[0] + '">' + q[1] + '</button>'; }).join('') +
      '<button class="chip" data-act="adm-taxprint">Print the sales &amp; tax page</button></div>' +
      '<p class="muted" style="margin-top:8px">The shop\'s own report code, over ' + (V2.shop.SWITCHED ? 'the till history copied in at the ' + V2.shop.SWITCHED + ' switch and every payment since' : 'every payment') + '.</p></div>';
    h += '<div class="card v1rep">' + html + '</div>';
    h += '<div class="card"><h2>Drawers</h2><table><thead><tr><th>Store</th><th>Opened</th><th>Closed</th><th class="num">Counted</th><th class="num">Expected</th><th class="num">Over / short</th></tr></thead><tbody>' +
      (dh.length ? dh.map(function (d) { return '<tr><td>' + esc(sn(d.store)) + (d.v1 ? ' <span class="muted">v1</span>' : '') + '</td><td>' + when(d.openedAt) + (d.by ? ' · ' + esc(d.by) : '') + '</td><td>' + (d.open ? '<span class="pill ready">open</span>' : when(d.closedAt) + (d.closedBy ? ' · ' + esc(d.closedBy) : '')) + '</td><td class="num">' + (d.counted == null ? '—' : money(d.counted)) + '</td><td class="num">' + (d.open ? money(d.float + Math.round(k.cashSalesSince(d.store, d.openedAt || 0) * 100)) + ' <span class="muted">so far</span>' : d.expected == null ? '—' : money(d.expected)) + '</td><td class="num' + (d.overShort ? ' warn' : '') + '">' + (d.overShort == null ? '—' : money(d.overShort)) + '</td></tr>'; }).join('') : '<tr><td colspan="6" class="muted">No drawers yet.</td></tr>') + '</tbody></table></div>';
    var dmo = V2.reports.drawerMonths(V2.reports.drawerHistory(logFold('till'), v.money)).slice(0, 24);
    var dmWho = function (x) { var e = x.byId ? V2.employees.emp(v.staff, x.byId) : null; return e ? e.name : (x.by || ''); }, dmSg = function (c) { return '<span class="' + (c < 0 ? 'warn' : '') + '">' + (c > 0 ? '+' : '') + money(c) + '</span>'; };
    h += '<div class="card"><h2>📒 Drawer over / short — by month</h2><p class="muted">Every check-out, kept to the cent. "Off by $1+" counts the days that send an alert. Tap a month for its days and the running tab.</p>' +
      (dmo.length ? dmo.map(function (m) { var lbl = new Date(m.month + '-15T12:00:00').toLocaleString('en-US', { month: 'long', year: 'numeric' });
        return '<details style="margin-top:8px"><summary><b>' + esc(lbl) + '</b> · ' + esc(sn(m.store)) + (m.current ? ' <span class="pill">so far</span>' : '') + ' — net ' + dmSg(m.net) + ' <span class="muted">(' + m.closes + ' close' + (m.closes !== 1 ? 's' : '') + ' · over ' + money(m.over) + ' · short ' + money(-m.short) + ' · ' + m.off + ' off by $1+)</span></summary>' +
          '<table><thead><tr><th>Day</th><th>Closed by</th><th class="num">Over / short</th><th class="num">Running tab</th></tr></thead><tbody>' +
          m.days.map(function (x) { return '<tr><td>' + esc(x.day) + (x.v1 ? ' <span class="muted">v1</span>' : '') + '</td><td>' + esc(dmWho(x) || '—') + '</td><td class="num">' + dmSg(x.overShort) + '</td><td class="num">' + dmSg(x.running) + '</td></tr>'; }).join('') + '</tbody></table></details>'; }).join('')
        : '<p class="muted">No closed drawers yet.</p>') + '</div>';
    h += admTakeCard(v);
    return h;
  }
  /* @report */
  function admQuick(q) {
    var t = new Date(), to = isoDay(t), r = admRange();
    if (q === 'today') { r.rfrom = to; r.rto = to; } else if (q === '7') { r.rfrom = isoDay(new Date(Date.now() - 6 * 86400000)); r.rto = to; }
    else if (q === 'month') { r.rfrom = isoDay(new Date(t.getFullYear(), t.getMonth(), 1)); r.rto = to; } else if (q === 'lastmonth') { r.rfrom = isoDay(new Date(t.getFullYear(), t.getMonth() - 1, 1)); r.rto = isoDay(new Date(t.getFullYear(), t.getMonth(), 0)); }
  }
  /* @report @tax @print */
  function admTaxPrint(v) {
    var r = admRange(), body = reportKit(v).salesTaxReportBody(r.rfrom, r.rto, r.rsplit === '1'), w = window.open('', '_blank');
    if (!w) { toast('The browser blocked the print window — allow pop-ups for this page', true); return; }
    w.document.write('<!doctype html><title>' + V2.shop.SHORT + ' Sales &amp; Tax ' + esc(V2.usdates.usDay(r.rfrom)) + ' to ' + esc(V2.usdates.usDay(r.rto)) + '</title><style>body{font:13px system-ui,sans-serif;margin:24px;color:#000;background:#fff}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #ccc;padding:5px 6px;text-align:left}.r{text-align:right}.tot td{font-weight:800;border-top:2px solid #000}.sub,.note{color:#444}</style>' + body);
    w.document.close(); w.focus(); w.print();
  }
  /* @payroll */
  function payrollKit(v, ref) { return V2.payroll.kitFor(v.staff, v.clock, logFold('punches'), ref, function (r) { return admCan(v, r); }, null, payUi(v)); }
  /* @payroll @permission */
  window.setVacUsed = function (empId, ref, val) { var v = views(); if (!admCan(v, 'employees')) { toast('🔒 Vacation hours need the employees right', true); return; } savePass(admEmp(v), function () { payrollKit(views(), ref).setVacUsed(empId, ref, val); }); };
  /* @payroll @email — the payroll kit's doors */
  function payUi(v) { var pb = v.pricebook || {}; return { payRules: pb.payRules || null  , vacPaid: pb.vacPaid || null  , storeCol: function (id, p) { return laborCol(v, id, p); }  , accountantEmail: pb.accountantEmail || '', payrollCc: pb.payrollCc || '', window: window, document: document, toast: function (m) { toast(m); },
    onSave: saveAs(function () { var e = admEmp(views()); return e ? e.id : null; }), denyMsg: function () { toast('🔒 Not allowed — ask a manager', true); }, empName: function () { var e = admEmp(views()); return e ? e.name : ''; },
    logEvent: function (type, detail) { var e = admEmp(views()); rec('audit.logged', 'station', { job: 'station', type: String(type).slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }, e ? e.id : null); },
    go: function (s2, p) { if (p && p.ppRef) adm.ppRef = p.ppRef; render(); },
    modal: function (h) { window.__v1modal(h); ['acctTo', 'acctCc'].forEach(function (id) { var el = document.getElementById(id); if (el) { el.removeAttribute('onchange'); el.addEventListener('change', function () { payAddrSave(id, el.value.trim().slice(0, 200)); }); } }); } }; }
  var ADM_PASS = { 'adm-item': 1, 'adm-up': 1, 'adm-store': 1, 'adm-lists': 1, 'adm-rules': 1, 'adm-retire': 1, 'adm-role': 1, 'adm-credit': 1, 'adm-prop-ok': 1, 'adm-prop-all': 1, 'adm-prop-no': 1, 'adm-numbering': 1 }, passFree = {};
  /* @permission @hub @admin */
  function savePass(me, go) {
    if (!me) return; var id = String(me.id), g = grantsHeld()[id], ms = g ? Number(g.exp) - Date.now() : -1;
    if (ms > 60000 || Number(passFree[id]) > Date.now()) { go(); return; }
    var fin = function (g2) { if (g2) { go(); return; } passFree[id] = Date.now() + 10 * 60000; go();
      setTimeout(function () { toast('Kept on this tablet — the hub could not check the PIN just now. It is saved for the shop once ' + me.name + ' types their PIN here with the internet back', true); }, 0); };
    var ask = function () { pinAsk({ title: 'Your PIN again', sub: 'Admin has been open more than 30 minutes, and a change like this needs a fresh PIN. What you typed is still here.', ok: 'Save it', need: 'admin', gate: 'admin save, PIN again',
      cancel: function () { toast('Not saved. What you typed is still here — press Save again when you are ready', true); },
      go: function (emp) { if (String(emp.id) !== id) { toast('🔒 That PIN is ' + emp.name + '\'s — Admin is open for ' + me.name + '. Nothing was saved.', true); return; } grantNow(emp.id).then(fin, function () { fin(null); }); } }); };
    if (ms > 0) { grantAsk({ grant: g }).then(function (g2) { if (g2) go(); else ask(); }, ask); return; }
    ask();
  }
  /* @permission @admin */
  function passFirst(name, go) { var me = ADM_PASS[name] ? admEmp(views()) : null; if (me) savePass(me, go); else go(); }
  var addrPassing = false;
  /* @permission @hub @settings @email */
  function addrPass(me, what, go) {
    if (addrPassing) { toast('📧 A moment — the hub is checking the PIN', true); return; }
    var g = grantsHeld()[String(me.id)], ms = g ? Number(g.exp) - Date.now() : -1;
    if (ms > 60000) { go(); return; }
    var fin = function () { addrPassing = false; go(); };
    var later = function () { setTimeout(function () { toast('📧 Kept on this tablet — the hub has not checked the PIN yet; the address is saved once ' + me.name + ' types their PIN here again', true); }, 0); };
    var pinFirst = function () { addrPassing = false;
      pinAsk({ title: what + ' — your PIN', sub: 'A saved accountant, sales-tax or payroll address is changed only with a PIN the hub checks, and ' + me.name + '\'s was typed here too long ago.', ok: what, need: 'admin', gate: 'saved address pass',
        go: function (emp) { if (String(emp.id) !== String(me.id)) { toast('🔒 That PIN is ' + emp.name + '\'s — Admin is open for ' + me.name + '. The address was not changed.', true); return; }
          addrPassing = true; grantNow(emp.id).then(function (g2) { fin(); if (!g2) later(); }, function () { fin(); later(); }); } });
      var box = document.getElementById('pinbox'); if (box && box.parentNode) box.parentNode.appendChild(box); };
    if (ms > 0) { addrPassing = true; grantAsk({ grant: g }).then(function (g2) { if (g2) fin(); else pinFirst(); }, pinFirst); return; }
    pinFirst();
  }
  /* @payroll @email @permission */
  function payAddrSave(box, typed) {
    var v = views(), e = admEmp(v), k = box === 'acctTo' ? 'accountantEmail' : 'payrollCc', was = (v.pricebook || {})[k] || '', what = k === 'accountantEmail' ? 'accountant\'s address' : 'CC address';
    if (typed === was) return;
    if (!e || !V2.staff.can(e, 'admin', v.staff.rolePerms)) { toast('📧 This payroll e-mail still goes to what you typed. The saved ' + what + ' stays ' + (was || 'empty') + ' — changing it needs the admin right (ask the owner).', true); return; }
    var p = {}; p[k] = typed;
    addrPass(e, '📧 Save the ' + what, function () { if (rec('pricebook.settings.set', 'settings', p, e.id)) syncNow(); });
  }
  /* @settings @admin @email @permission */
  function admRulesSave(v, e, payload) {
    var parts = V2.admin.addressSplit(payload);
    if (parts.rest && !rec('pricebook.settings.set', 'settings', parts.rest, e.id)) return;
    if (!parts.addr) { admDone('Rules saved'); return; }
    if (!V2.staff.can(e, 'admin', v.staff.rolePerms)) { if (parts.rest) admDone('Rules saved'); else render(); toast('🔒 The sales-tax e-mail was not changed — a saved accountant, sales-tax or payroll address is changed only by someone with the admin right (ask the owner).' + (parts.rest ? ' The other rules were saved.' : ''), true); return; }
    if (parts.rest) toast('Rules saved');
    addrPass(e, '📧 Save the sales-tax e-mail', function () { if (rec('pricebook.settings.set', 'settings', parts.addr, e.id)) admDone(parts.rest ? 'Rules saved, and the sales-tax e-mail' : 'Sales-tax e-mail saved'); });
  }
  /* @payroll */
  window.exportPayroll = function (ref) { payrollKit(views(), ref).exportPayroll(ref); };
  /* @payroll @email */
  window.emailPayroll = function (ref) { payrollKit(views(), ref).emailPayroll(ref); };
  /* @hub — a POST to the hub carrying this tablet's key, answered as JSON */
  function hubPost(path, body) { return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken }, body)) }).then(function (r) { return r.json(); }).then(function (j) { return j && j.pin && j.door1093 ? pinRetry1093(j, path, body) : j; }); }
/* @payroll @timeclock @report — the office: payroll, time entries, and labor by store (src/app/38-office-payroll.js) */
  /* @payroll @email @switch */
  window.emailPayrollSend = function (how) { var v = views(); V2.payroll.kitFor(v.staff, v.clock, logFold('punches'), null, function (r) { return admCan(v, r); }, null, V2.stafftime.hubMailUi(payUi(v), hubPost)).emailPayrollSend(how); };
  /* @payroll @print */
  window.payrollPDF = function () { admPayPrint(views()); };
  /* @payroll @render — the Payroll page */
  function admPayroll(v) {
    var ref = adm.ppRef || Date.now(), k = payrollKit(v, ref), p = k.payPeriodOf(ref), html = k.adminPayroll();
    var cut = html.indexOf('<div class="panel"'); if (cut > 0) html = html.slice(cut);
    html = html.replace(/<button class="back" onclick="payrollEmp\('([^']+)',[^)]*\)">entries<\/button>/g, function (m, id) { return admCan(v, 'employees') ? '<keepbtn class="back" data-act="adm-edit" data-kind="emp" data-id="' + esc(id) + '">✏ Rate &amp; details</button>' : m; });    
    html = html.replace(/<button class="back" onclick="payrollHol\('([^']+)',([0-9]+)\)">✏<\/button>/g, function (m, id, r) { return '<keepbtn class="back" title="Correct the holiday hours" data-act="adm-hol" data-id="' + esc(id) + '" data-ref="' + esc(r) + '">✏</button>'; });
    html = html.replace(/onchange="setVacUsed\(/g, 'data-keep-onchange="setVacUsed(');
    html = html.replace(/<button ([^>]*)onclick="(exportPayroll|emailPayroll)\(/g, '<keepbtn $1data-keep-onclick="$2(');
    html = html.replace(/<button[^>]*>[\s\S]*?<\/button>/g, '').replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/gi, '').replace(/data-keep-onchange="/g, 'onchange="');
    html = html.replace(/<keepbtn /g, '<button ').replace(/data-keep-onclick="/g, 'onclick="');
    return '<div class="card"><div class="row between"><h2 style="margin:0">Payroll · ' + esc(p.label) + '</h2><div class="chips"><button class="chip" data-act="adm-pp" data-to="' + (p.start - 1) + '">‹ Earlier</button><button class="chip" data-act="adm-pp" data-to="now">This period</button><button class="chip" data-act="adm-pp" data-to="' + (p.end + 1000) + '">Later ›</button><button class="chip" data-act="adm-payprint">Print the payroll</button>' + (admCan(v, 'employees') ? '<button class="chip" data-act="adm-new" data-kind="emp">➕ Add employee</button>' : '') + '</div></div>' +
      '<p class="muted" style="margin-top:8px">The shop\'s own payroll code, over ' + (V2.shop.SWITCHED ? 'the time clock history copied in at the ' + V2.shop.SWITCHED + ' switch and every shift since' : 'every shift') + '.</p></div>' +
      '<div class="card v1rep">' + html + '</div>' + admEntries(v, p);
  }
  /* @payroll @timeclock */
  function dtLocal(ts) { var d = new Date(ts), p2 = function (n) { return ('0' + n).slice(-2); }; return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  /* @payroll @timeclock */
  function fromLocal(s) { if (!s) return null; var t = new Date(String(s)).getTime(); return isNaN(t) ? null : t; }
  /* @payroll @timeclock */
  function entriesOf(v, empId, p) {
    var pf = logFold('punches'), now = Date.now(), gone = (V2.employees.emp(v.staff, empId) || {}).active === false;
    return V2.payroll.v1Timeclock(pf, v.clock).filter(function (x) { return x.empId === empId && (x.out || (x.voided || gone ? x.in : now)) >= p.start && x.in <= p.end; })
      .sort(function (a, b) { return a.in - b.in; }).map(function (x) { x.v1 = pf.rowById.has(x.id); return x; });
  }
  /* @payroll @timeclock @render — Time entries */
  function admEntries(v, p) {
    var here = {}, nowT = Date.now(), off = {}; v.staff.employees.forEach(function (e) { if (e.active === false) off[e.id] = 1; });     V2.payroll.v1Timeclock(logFold('punches'), v.clock).forEach(function (x) { if ((x.out || (x.voided || off[x.empId] ? x.in : nowT)) >= p.start && x.in <= p.end) here[x.empId] = 1; });
    var emps = v.staff.employees.filter(function (e) { return e.active !== false || here[e.id]; }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
    var sel = emps.some(function (e) { return e.id === adm.ppEmp; }) ? adm.ppEmp : null;
    var h = '<div class="card"><h2>Time entries</h2><div class="chips">' + emps.map(function (e) { return '<button class="chip' + (sel === e.id ? ' on' : '') + '" data-act="adm-ppemp" data-id="' + esc(e.id) + '">' + esc(e.name) + (e.active === false ? ' <span class="muted">no longer active</span>' : '') + '</button>'; }).join('') + '</div>';
    if (!sel) return h + '<p class="muted" style="margin-top:8px">Pick a person to see their shifts this period.</p></div>';
    var list = entriesOf(v, sel, p), canPay = admCan(v, 'payroll'), ed = adm.ppEdit, x = ed && ed.id ? list.filter(function (e) { return e.id === ed.id; })[0] : null;
    var sob = staffKit(v, { me: adm.emp, can: function (r) { return admCan(v, r); } }).signOffBanner(V2.employees.emp(v.staff, sel), sel); if (sob) h += '<div class="v1rep" style="margin-top:8px">' + sob + '</div>';
    if (ed && (x || !ed.id)) {
      var inV = x ? dtLocal(x.in) : dtLocal(p.start + 8 * 3600000), outV = x ? staffKit(v).coDefault(x) : dtLocal(p.start + 9 * 3600000);
      h += '<form data-form="adm-ppsave" data-id="' + esc(x ? x.id : '') + '" class="adm-form" style="margin-top:12px"><label>Clock in<input name="in" type="datetime-local" value="' + inV + '" required></label><label>Clock out <span class="muted">clear it to leave the shift open' + (V2.shop.SWITCHED ? ' (only a shift from before the ' + V2.shop.SWITCHED + ' switch)' : '') + '</span><input name="out" type="datetime-local" value="' + outV + '"></label>' +
        '<label class="wide check"><input type="checkbox" name="long"> Yes — this shift really is over 24 hours</label><div class="row wide"><button class="go">' + (x ? 'Save the change' : 'Add the shift') + '</button><button type="button" class="plain" data-act="adm-ppcancel">Cancel</button></div></form>';
      if (x && !x.voided) h += laborMoveForm(v, x);
    }
    var rowK = staffKit(v);
    h += '<table style="margin-top:10px"><thead><tr><th>Clock in</th><th>Clock out</th><th class="num">Hours</th><th></th></tr></thead><tbody>' +
      (list.length ? list.map(function (e) {
        var acts = e.voided ? (canPay && e.out ? '<button class="plain" data-act="adm-ppback" data-id="' + esc(e.id) + '">Bring it back</button>' : '')   : canPay ? '<button class="plain" data-act="adm-ppfix" data-id="' + esc(e.id) + '">Fix</button> ' + (adm.arm === 'pp:' + e.id ? '<button class="danger" data-act="adm-ppvoid" data-id="' + esc(e.id) + '">Tap again — void it (kept on record, never paid)</button>' : '<button class="plain" data-act="adm-pparm" data-id="' + esc(e.id) + '">Void</button>') : '';
        if (!e.voided) acts = laborShiftTag(v, e) + acts;
        return rowK.entryRowHtml(e, p.start).replace(/<\/tr>$/, '<td>' + (e.v1 ? '<span class="muted">v1</span> ' : '') + acts + '</td></tr>');
      }).join('') : '<tr><td colspan="4" class="muted">No entries this period.</td></tr>') + '</tbody></table>';
    h += canPay ? '<div class="row" style="margin-top:10px"><button class="plain" data-act="adm-ppadd">+ Add a shift the clock missed</button></div>' : '<p class="muted" style="margin-top:8px">Fixing time needs someone allowed payroll.</p>';
    return h + '</div>';
  }
  /* @payroll @timeclock @fact — a shift added, changed or voided */
  function ppWrite(kind, empId, x, ni, no, pe, why) {
    var at = Date.now(), pf = logFold('punches'), ack = null, ok = false, r = x && x.v1 ? Object.assign({}, pf.rowById.get(x.id)) : null; if (r) delete r.src;
    if (kind === 'add') { ok = rec('clock.manual', empId, { empId: empId, in: ni, out: no }, pe.id); ack = V2.payroll.ackFor('add', empId, pe, '', V2.payroll.shiftWords(ni, no), { inNow: ni, outNow: no }, at, uid('ta')); }
    else if (kind === 'edit') {
      ok = r ? rec('punch.row', x.id, Object.assign(r, { in: ni, out: no || null, edited: true, editBy: pe.name, editAt: at }), pe.id) : rec('clock.edit', empId, no ? { empId: empId, shiftId: x.id, in: ni, out: no } : { empId: empId, shiftId: x.id, in: ni }, pe.id);
      ack = V2.payroll.ackFor('edit', empId, pe, V2.payroll.shiftWords(x.in, x.out), V2.payroll.shiftWords(ni, no), { inWas: x.in, outWas: x.out, inNow: ni, outNow: no }, at, uid('ta'));
    } else if (kind === 'back') {
      if (r) { delete r.voidBy; delete r.voidAt; }
      ok = r ? rec('punch.row', x.id, Object.assign(r, { voided: false, edited: true, editBy: pe.name, editAt: at }), pe.id) : rec('clock.void', empId, { empId: empId, shiftId: x.id, undo: true, reason: why }, pe.id);
      if (ok && r) rec('audit.logged', 'station', { job: 'station', type: 'PAYROLL EDIT', detail: (empName(views(), empId) + ' · a voided shift brought back · ' + V2.payroll.shiftWords(x.in, x.out) + ' · ' + why).slice(0, 600) }, pe.id);
      ack = V2.payroll.ackFor('add', empId, pe, 'VOIDED', V2.payroll.shiftWords(ni, no) + ' — brought back: it counts again', { inNow: ni, outNow: no }, at, uid('ta'));
    } else {
      ok = r ? rec('punch.row', x.id, Object.assign(r, { voided: true, voidBy: pe.name, voidAt: at, edited: true }), pe.id) : rec('clock.void', empId, { empId: empId, shiftId: x.id }, pe.id);
      ack = V2.payroll.ackFor('delete', empId, pe, V2.payroll.shiftWords(x.in, x.out), 'VOIDED — kept on record', { inWas: x.in, outWas: x.out }, at, uid('ta'));
    }
    if (!ok) return false;
    if (ack) rec('punch.ack', ack.ackId, ack, pe.id);
    adm.ppEdit = null; adm.arm = null; toast((kind === 'add' ? 'Shift added' : kind === 'edit' ? 'Time changed' : kind === 'back' ? 'Shift brought back — it counts again' : 'Shift voided — kept on record') + (ack && !ack.self ? ' · they sign off at their next clock-in' : '')); render(); syncNow(); return true;
  }
  /* @payroll @print */
  function admPayPrint(v) {
    var ref = adm.ppRef || Date.now(), k = payrollKit(v, ref), p = k.payPeriodOf(ref), w = window.open('', '_blank');
    if (!w) { toast('The browser blocked the print window — allow pop-ups for this page', true); return; }
    w.document.write('<!doctype html><title>' + V2.shop.SHORT + ' Payroll ' + esc(k.payrollRange(p)) + '</title><style>@page{size:landscape;margin:12mm}body{font:12px Arial,Helvetica,sans-serif;margin:24px;color:#111;background:#fff}h1{font-size:18px;margin:0 0 2px}.sub{font-size:13px;color:#333;margin:0 0 12px}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #ccc;padding:5px 6px;text-align:left}.r{text-align:right}.tot td{font-weight:800;border-top:2px solid #000}.note{color:#444;font-size:11px}</style>' + k.payrollBody(ref));
    w.document.close(); w.focus(); w.print();
  }
  /* @store @timeclock */
  function laborRules(v) {
    var pb = v.pricebook || {}, mv = logFold('punches').moves || new Map();
    return V2.timeclock.storeRules({ factOf: function (id) { return S && S.log ? S.log.get(id) : null; }, stations: pb.stations || {}, stores: pb.stores || {}, names: pb.storeNames || null,
      empOf: function (id) { return V2.employees.emp(v.staff, id); }, movedOf: function (id) { return mv.get(id) || null; } });
  }
  /* @store @timeclock */
  function laborStoreOf(v) { return laborRules(v).storeOf; }
  /* @store @report @payroll */
  function laborSplit(v, p) { var R = laborRules(v); return V2.payroll.laborByStore(v.staff, v.clock, logFold('punches'), p, R.storeOf, R.mainAt, Object.keys((v.pricebook && v.pricebook.stores) || {}), (v.pricebook && v.pricebook.payRules) || null, (v.pricebook && v.pricebook.vacPaid) || null); }
  /* @store @render */
  function laborH(h) { return (Math.round(Number(h) || 0) / 100).toFixed(2); }
  /* @store @render */
  function laborStoreSel(v, name, cur, first) {
    var bk = (v.pricebook && v.pricebook.stores) || {};
    return '<select name="' + esc(name) + '">' + (first ? opt(first[0], first[1], cur) : '') + Object.keys(bk).filter(function (id) { return id === String(cur) || !(bk[id] && bk[id].retired); }).map(function (id) { return opt(id, (bk[id] && bk[id].name) || ('Store ' + id), cur); }).join('') + '</select>';
  }
  /* @store @report @render */
  function laborDay(s, end) { var m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(String(s || '')); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), end ? 23 : 0, end ? 59 : 0, end ? 59 : 0, end ? 999 : 0).getTime() : null; }
  /* @admin @store @report @payroll @render */
  function admLabor(v) {
    var r = admRange(), a = laborDay(r.rfrom, false), b = laborDay(r.rto, true); if (a == null || b == null || b < a) return '';
    var L = laborSplit(v, { start: a, end: b }), paySeen = admCan(v, 'reports'), cols = paySeen ? 3 : 2;
    var row = function (label, x, cls) { return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + label + '</td><td class="num">' + laborH(x.hours) + '</td>' + (paySeen ? '<td class="num">' + money(x.cents) + '</td>' : '') + '</tr>'; };
    var h = '<div class="card"><h2>⏱ Labor by store</h2><p class="muted">' + esc(V2.usdates.usDay(r.rfrom)) + ' to ' + esc(V2.usdates.usDay(r.rto)) + ' · hours' + (paySeen ? ' and wages (gross)' : '') + ' from the pay run, filed by where each shift was clocked in: the station\'s home, else the store its name names — a station (not a phone) whose name says assembly or plant is the plant, under the store it names, else where the saved plant stands — else (a phone, or a name naming no store) the person\'s main store.</p>';
    h += '<table><thead><tr><th>Store</th><th class="num">Hours</th>' + (paySeen ? '<th class="num">Wages</th>' : '') + '</tr></thead><tbody>';
    L.stores.forEach(function (s) { h += row('<b>' + esc(storeName(s.store)) + '</b>', s);
      if (s.plantHours || s.plantCents) h += row('<span class="muted">↳ of which the plant (assembly) — it cleans for every store</span>', { hours: s.plantHours, cents: s.plantCents }); });
    if (L.none.hours || L.none.cents) h += row('<span class="warn">No store yet</span>', L.none);
    if (!L.stores.length && !(L.none.hours || L.none.cents)) h += '<tr><td colspan="' + cols + '" class="muted">No hours in these days.</td></tr>';
    h += row('<b>Total</b> <span class="muted">— as the Payroll page counts these days, pay period by pay period</span>', L.total, 'tot') + '</tbody></table>';
    var lost = L.people.filter(function (pp) { return pp.parts.some(function (q) { return !q.store && q.hours; }); });
    if (lost.length) h += '<p class="warn" style="margin-top:8px">No store yet for ' + lost.map(function (pp) { var hh = pp.parts.reduce(function (t, q) { return t + (q.store ? 0 : q.hours); }, 0); return esc(pp.name) + ' (' + laborH(hh) + ' h)'; }).join(', ') + ' —' +
      lost.map(function (pp) { var n = esc(pp.name), f = esc(String(pp.name || '').trim().split(/\s+/)[0] || pp.name) + '\'s', lo = pp.lost || {}, e = V2.employees.emp(v.staff, pp.empId);
        var saved = !!(e && (e.mainStoreLog || (e.mainStore ? [{ store: e.mainStore }] : [])).some(function (l) { return l && l.store; })), fix = 'move each shift to its store under Payroll &amp; Staff → Time entries → Fix';
        return saved ? (lo.shifts ? ' ' + n + '\'s main store does not cover these days: ' + fix + '.' : ' ' + n + ' has no main store in force on the last day of their pay period — holiday, vacation and payout hours go to the one in force then; one set now on ' + f + ' form (Payroll &amp; Staff → Staff) counts from today, so it files them only for a pay period not yet over.')    
          : ' ' + n + ' has no main store saved: an owner can set ' + f + ' main store on their form under Payroll &amp; Staff → Staff, and every hour of ' + f + ' with no store yet files there.' + (lo.shifts ? ' Or ' + fix + '.' : ''); }).join('') + '</p>';
    return h + '<p class="muted" style="margin-top:6px">Overtime counts with the store whose shift went past 40 hours that week; holiday, vacation and payout hours go to the person\'s main store (an owner sets it on their form under Payroll &amp; Staff → Staff). A shift moved by a payroll edit stays where it was moved (Payroll &amp; Staff → Time entries → Fix).</p></div>';
  }
  var laborColMemo = { k: '', at: 0, L: null };
  /* @store @payroll */
  function laborCol(v, empId, p) {
    var k = p.start + '|' + p.end; if (laborColMemo.k !== k || Date.now() - laborColMemo.at > 10000) laborColMemo = { k: k, at: Date.now(), L: laborSplit(v, p) };
    var pp = laborColMemo.L.people.filter(function (x) { return x.empId === empId; })[0]; if (!pp) return '';
    var by = {}, order = []; pp.parts.forEach(function (q) { if (!(q.store in by)) { by[q.store] = 0; order.push(q.store); } by[q.store] += q.hours; });
    var nm = function (s) { return s ? storeName(s) : 'No store yet'; };
    return order.length === 1 ? nm(order[0]) : order.map(function (s) { return nm(s) + ' ' + laborH(by[s]); }).join(' / ');
  }
  /* @store @payroll @render */
  function laborWhy(v, at, x, here) {
    var first = String(empName(v, x.empId) || '').trim().split(/\s+/)[0], his = first ? first + '\'s' : 'their';
    return at.why === 'moved' ? 'moved there by a payroll edit' : at.why === 'station' ? 'clocked in at ' + at.station
      : at.why === 'name' ? (at.plant ? 'the plant, by its station\'s name (' + at.station + ')' + (at.plantHome ? ', under ' + storeName(at.store) + ' where the saved plant stands' : '') : 'filed by its station\'s name (' + at.station + ')')
      : at.why === 'main' ? 'by ' + his + ' main store'
      : here ? 'no store yet — pick one here' : 'no store yet — move it under Fix';
  }
  /* @store @payroll @render */
  function laborShiftTag(v, e) { var at = laborStoreOf(v)(e); return '<span class="muted" title="' + esc(laborWhy(v, at, e, false)) + '">🏪 ' + (at.store ? esc(storeName(at.store)) : '—') + '</span> '; }
  /* @store @payroll @render */
  function laborMoveForm(v, x) {
    var at = laborStoreOf(v)(x), why = laborWhy(v, at, x, true);
    return '<form data-form="lab-move" data-id="' + esc(x.id) + '" class="row" style="gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px"><span>🏪 This shift\'s store: <b>' + (at.store ? esc(storeName(at.store)) : 'none yet') + '</b> <span class="muted">(' + esc(why) + ')</span></span>' +
      laborStoreSel(v, 'store', at.store, at.why === 'moved' ? ['', 'Back to the rules'] : null) + '<button class="plain">Move it</button></form>';
  }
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
/* @screen @owner @audit — the office: customer tools, the activity log, theft watch, checklists, graphs (src/app/40-office-lists.js) */
  /* @customer @admin @render @screen @owner — Admin → Customers */
  function admCusts(v) {
    v = withAll(v);
    var e = admEmp(v), own = !!(e && e.role === 'owner'), mc = v.money.customers || {}, q = admC.q.toLowerCase().trim();
    var sto = function (c) { var s = v.pricebook.stores[String(c.store)]; return s ? s.name : ''; }, oc = function (id) { return V2.custadmin.orderCount(v.orders, id); };
    if (admC.dupe) {
      var d = v.customers.filter(function (c) { return c.id === admC.dupe; })[0]; if (!d) { admC.dupe = null; return admCusts(v); }
      if (admC.keep) { var k = v.customers.filter(function (c) { return c.id === admC.keep; })[0], da = mc[d.id] || {};
        var mpl = k ? V2.custadmin.mergePlan(Object.assign({}, v, { collections: logFold('collections') }), d.id, k.id, {}) : {};
        return '<div class="card"><h2>🔀 Confirm merge</h2><p>Merge <b>' + esc(admCustName(d)) + '</b> into <b>' + esc(admCustName(k)) + '</b>?</p><p class="muted">' + oc(d.id) + ' order(s), balance ' + money(da.balance || 0) + ', credit ' + money(da.credit || 0) + ' move to the kept customer. The duplicate is kept on file, pointing at them — never deleted — and it can’t be merged again.</p>' +
          ((mpl.takes || []).length ? '<p>' + esc(admCustName(k)) + ' also gets: <b>' + esc(mpl.takes.join(', ')) + '</b>.</p>' : '') +
          ((mpl.leaves || []).length ? '<p class="muted">' + esc(admCustName(d)) + ': ' + esc(mpl.leaves.join(', ')) + '.</p>' : '') +
          '<div class="row"><button class="plain" data-act="adm-mback">← Back</button><button class="go" data-act="adm-mdo">🔀 Merge</button></div></div>'; }
      var mF = admCustFinder(), mq = admC.mq.toLowerCase().trim(), cand = v.customers.filter(function (c) { return c.id !== d.id && !c.retired && mF.find(c, mq); }).sort(function (a, b) { return oc(b.id) - oc(a.id); }).slice(0, 50);
      return '<div class="card"><h2>🔀 Merge customer</h2><p class="muted">Move <b>' + esc(admCustName(d)) + ((d.phones || [])[0] ? ' · ' + esc(fmtPh((d.phones || [])[0].number)) : '') + '</b> <b>INTO</b> another customer. Its orders, balance and credit move over. Pick the customer to <b>KEEP</b>:</p>' +
        '<form data-form="adm-mq" class="row"><input id="admmq" name="mq" value="' + esc(admC.mq) + '" placeholder="🔎 search the customer to keep…" autocomplete="off" style="flex:1"><button class="plain">Search</button><button type="button" class="plain" data-act="adm-mcancel">Cancel</button></form><div class="list" style="margin-top:8px">' +
        (cand.map(function (c) { return '<div class="item"><span><b>' + esc(admCustName(c)) + '</b> <span class="muted">' + esc(fmtPh(((c.phones || [])[0] || {}).number || '')) + ' · ' + oc(c.id) + ' orders' + ((mc[c.id] || {}).balance ? ' · bal ' + money(mc[c.id].balance) : '') + '</span></span><button class="plain" data-act="adm-mkeep" data-id="' + esc(c.id) + '">keep ▸</button></div>'; }).join('') || '<p class="muted">No match.</p>') + '</div></div>';
    }
    var cF = admCustFinder(), list = v.customers.filter(function (c) { return !c.retired && cF.scope(c) && cF.find(c, q); }).sort(function (a, b) { return admCustName(a).toLowerCase().localeCompare(admCustName(b).toLowerCase()); });
    var shown = list.slice(0, 300);
    return admCreditProposals(v, e) + admDayFlow(v) + '<div class="card"><div class="row between"><h2 style="margin:0">👥 Customers (' + v.customers.filter(function (c) { return !c.retired && cF.scope(c); }).length + ')' + (allStores() ? '' : ' <span class="muted" style="font-size:14px;font-weight:400">· ' + esc(cF.short) + '</span>') + '</h2><span class="muted">' + v.customers.filter(function (c) { return c.isAccount && !c.retired; }).length + ' accounts</span>' + (admCan(v, 'customers') ? ' <button class="plain" onclick="exportCustomersCSV()">⬇ CSV</button>' : '') + '</div>' +
      '<form data-form="adm-cq" class="row" style="margin-top:8px"><input id="admcq" name="cq" value="' + esc(admC.q) + '" placeholder="🔎 Search name or phone…" autocomplete="off" style="flex:1"><button class="plain">Search</button></form>' +
      '<div class="pk-scroll"><table style="margin-top:8px"><thead><tr><th>Name</th><th>Phone</th><th>Main store</th><th>Account</th><th class="num">Balance</th>' + (own ? '<th class="num">Store credit</th>' : '') + '<th></th></tr></thead><tbody>' +
      (shown.map(function (c) { var a = mc[c.id] || {}, empty = !V2.custadmin.hasHistory(v, c);
        return '<tr><td><button class="plain" data-act="adm-copen" data-id="' + esc(c.id) + '"><b>' + esc(admCustName(c)) + '</b> ▸</button></td><td class="num">' + esc(fmtPh(((c.phones || [])[0] || {}).number || '')) + '</td><td>' + esc(sto(c)) + '</td><td>' + (c.isAccount ? 'Yes' : '—') + '</td><td class="num">' + money(a.balance || 0) + '</td>' + (own ? '<td class="num">' + money(a.credit || 0) + '</td>' : '') +
          '<td style="white-space:nowrap">' + (own ? '<button class="plain" data-act="adm-credit" data-id="' + esc(c.id) + '" title="Set store credit (owner)">🎟</button> <button class="plain" data-act="adm-merge" data-id="' + esc(c.id) + '" title="Merge this duplicate INTO another customer">🔀 merge</button>' + (empty ? ' <button class="plain" data-act="adm-cretire" data-id="' + esc(c.id) + '" title="Retire (no orders on file)">🗑 retire</button>' : '') : '') + '</td></tr>'; }).join('') ||
        '<tr><td colspan="7" class="muted">No customer matches that search.</td></tr>') + (list.length > 300 ? '<tr><td colspan="7" class="muted">Showing the first 300 of ' + list.length + ' — type to narrow.</td></tr>' : '') + '</tbody></table></div>' + (own ? admCustOld(v, q, cF) : '') + '</div>';
  }
  /* @customer @admin @owner @render */
  function admCustOld(v, q, cF) {
    var all = v.customers.filter(function (c) { return c.retired && !c.mergedInto; }), hit = all.filter(function (c) { return cF.find(c, q); }).slice(0, 100); if (!all.length) return '';
    return '<div style="margin-top:12px"><button class="plain" data-act="adm-cold">' + (admC.old ? '▾' : '▸') + ' 🗑 Retired customers (' + all.length + ')</button>' + (!admC.old ? '' : '<p class="muted">Kept on file, not offered anywhere. The search box above looks here too.</p><div class="list">' +
      (hit.map(function (c) { return '<div class="item"><span><b>' + esc(admCustName(c)) + '</b> <span class="muted">' + esc(fmtPh(((c.phones || [])[0] || {}).number || '')) + ' · ' + esc(c.retiredReason || '') + '</span></span><button class="plain" data-act="adm-cback" data-id="' + esc(c.id) + '">↩ Bring back</button></div>'; }).join('') || '<p class="muted">No retired customer matches that search.</p>') + '</div>') + '</div>';
  }
  var admA = { fe: '', fw: '', ft: '', fd1: '', fd2: '', q: '', v1: false }, admTW = {}, actCache = { n: -1, rows: [] };
  var actFcat = '';
  /* @log @trail @admin */
  window.actToggleTrail = function (on) { tlKit().actToggleTrail(on); };
  /* @log @admin */
  window.actGo = function (p) { p = p || {}; if ('fcat' in p) actFcat = String(p.fcat || ''); if ('ft' in p) admA.ft = String(p.ft || ''); if ('fe' in p) admA.fe = String(p.fe || ''); render(); };
  /* @log @admin */
  function actRows(v) { if (actCache.n === S.log.size()) return actCache.rows; var ev = S.log.all(), oN = {}, oS = {}, cN = {}; v.orders.forEach(function (o) { oN[o.id] = o.number; oS[o.id] = o.store; }); v.customers.forEach(function (c) { cN[c.id] = admCustName(c); });
    actCache = { n: ev.length, rows: V2.activity.rowsOf(ev, { staffName: function (id) { var e = id ? V2.employees.emp(v.staff, id) : null; return e ? e.name : ''; }, orderNo: function (id) { return oN[id] || id; }, orderStore: function (id) { return oS[id] || null; }, custName: function (id) { return cN[id] || id || ''; }, late: V2.activity.lateOf(foldOnce('orders').notes) }) }; return actCache.rows; }
  /* @log @admin — the Activity rows the filters leave, newest first */
  function actList(v) { var t0 = admA.fd1 ? Date.parse(admA.fd1 + 'T00:00:00') : -Infinity, t1 = admA.fd2 ? Date.parse(admA.fd2 + 'T23:59:59.999') : Infinity, q = admA.q.toLowerCase();
    var out = actRows(v).filter(function (a) { if (actFcat === 'timeclock' && V2.trail.TIMECLOCK_TYPES.indexOf(a.type) < 0) return false; if (!admA.v1 && a.src === 'v1') return false; if (admA.fe && a.emp !== admA.fe) return false; if (admA.fw && a.ws !== admA.fw) return false; if (admA.ft && a.type !== admA.ft) return false; if (a.ts < t0 || a.ts > t1) return false; if (q && (a.type + ' ' + a.detail + ' ' + a.emp).toLowerCase().indexOf(q) < 0) return false; return true; }).slice().sort(function (x, y) { return (y.ts || 0) - (x.ts || 0); });
    return window.__actTrail ? tlKit().actMergeTrail(out) : out; }
  /* @log @admin @screen — Admin → Activity */
  function admActivity(v) {
    var all = actRows(v).filter(function (a) { return admA.v1 || a.src !== 'v1'; }), list = actList(v), uniq = function (k) { var s = {}; all.forEach(function (a) { if (a[k]) s[a[k]] = 1; }); return Object.keys(s).sort(); };
    var sel = function (name, cur, vals, lab) { return '<label>' + lab + '<select name="' + name + '"><option value="">all</option>' + vals.map(function (x) { return '<option' + (x === cur ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></label>'; };
    var sn = function (s) { var x = s != null ? v.pricebook.stores[String(s)] : null; return x ? x.name : (s == null ? '' : String(s)); };
    return '<div class="card"><div class="row between"><h2 style="margin:0">🧾 Activity</h2><button class="plain" data-act="adm-actcsv">⬇ CSV of what is shown</button></div>' +
      '<p class="muted" style="margin:4px 0 8px">Every action, with who did it, when and on which tablet — read straight from the records, so nothing is ever trimmed or lost. Newest first.</p>' +
      tlKit().trailBoxHTML() + tlKit().timeclockBtnHTML(admA.ft) +
      '<form data-form="adm-act" class="row" style="flex-wrap:wrap">' + sel('fe', admA.fe, uniq('emp'), 'Employee') + sel('fw', admA.fw, uniq('ws'), 'Tablet') + sel('ft', admA.ft, uniq('type'), 'Action') +
      '<label>From<input type="date" name="fd1" value="' + esc(admA.fd1) + '"></label><label>To<input type="date" name="fd2" value="' + esc(admA.fd2) + '"></label><label style="flex:1">Search<input name="q" value="' + esc(admA.q) + '" autocomplete="off"></label>' +
      (V2.shop.SWITCHED ? '<label class="check"><input type="checkbox" name="v1"' + (admA.v1 ? ' checked' : '') + '> show what was copied from v1</label>' : '') + '<button class="go">Show</button><button type="button" class="plain" data-act="adm-actreset">Reset</button></form>' +
      '<p class="muted" style="margin:8px 0 4px">' + list.length + ' event' + (list.length === 1 ? '' : 's') + (list.length > 500 ? ' · the newest 500 shown — narrow it down, or take the CSV' : '') + '</p>' +
      '<div class="pk-scroll"><table><thead><tr><th>When</th><th>Employee</th><th>Tablet</th><th>Store</th><th>Action</th><th>Details</th></tr></thead><tbody>' +
      list.slice(0, 500).map(function (a) { return '<tr' + (a._trail ? ' style="background:#faf6ef"' : '') + '><td class="num" style="white-space:nowrap">' + esc(new Date(a.ts).toLocaleString([], { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + '</td><td>' + esc(a.emp) + '</td><td class="muted">' + esc(a.ws) + '</td><td>' + esc(sn(a.store)) + '</td><td><b>' + esc(a.type) + '</b></td><td>' + esc(a.detail) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
  }
  /* @log @admin — the Activity rows shown, downloaded as a CSV */
  function admActCsv(v) { var list = actList(v), q = function (x) { return '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"'; };
    var csv = [['Time', 'Employee', 'Workstation', 'Store', 'Action', 'Details']].concat(list.map(function (a) { return [new Date(a.ts).toLocaleString(), a.emp, a.ws, a.store == null ? '' : a.store, a.type, a.detail]; })).map(function (r) { return r.map(q).join(','); }).join('\n');
    try { var url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), a = document.createElement('a'); a.href = url; a.download = V2.stores.slug + '-v2-activity.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 2000); } catch (e) { toast('Could not make the CSV', true); } }
  /* @audit @admin — Admin → Theft Watch */
  function admTheft(v) { return '<div class="card v1rep">' + V2.theft.kitFor(withAll(v), logFold('till'), actRows(v), { params: admTW, can: function (r) { return admCan(v, r); } }).adminTheftWatch() + '</div>'; }
  /* @audit @admin */
  window.twQuick = function (which) { var t = new Date(), iso = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }, to = iso(t);
    if (which === 'today') admTW = { twfrom: to, twto: to }; else if (which === '7') admTW = { twfrom: iso(new Date(Date.now() - 6 * 86400000)), twto: to }; else if (which === 'month') admTW = { twfrom: iso(new Date(t.getFullYear(), t.getMonth(), 1)), twto: to }; adm.sub = 'theft'; render(); };
  /* @audit @card @money */
  window.twReconRun = function (from, to) { V2.recon.kitFor({ document: document, post: function (path, body) { return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken }, body)) }).then(function (r) { return r.json(); }); } }).twReconRun(from, to); };
  /* @checklist @admin */
  function ckAdmKit(v) { var e = admEmp(v); return V2.checklistKit.kitFor(logFold('checklist'), v.staff, v.pricebook, { store: store(), empId: e && e.id, window: window, document: document, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); },
    val: function (id) { var el = document.getElementById(id); return el ? String(el.value || '') : ''; }, alert: function (m) { toast(m, true); }, confirm: function (m) { return window.confirm(m); }, go: function (sc, p) { window.go(sc, p); }, toast: function (m) { toast(m); },
    onSave: saveAs(function () { var who = admEmp(views()); return who && who.id; }) }); }
  /* @checklist @admin @screen — Admin → Checklists */
  function admChecklistTab(v) { return '<div class="card v1rep">' + ckAdmKit(v).adminChecklist() + '</div>'; }
  ['editTask', 'saveTask', 'delTask', 'reassignTask', 'ckModeChange'].forEach(function (fn) { window[fn] = function () { var v = views(); if (!admEmp(v)) return; var k = ckAdmKit(v); return k[fn].apply(null, arguments); }; });
  var admG = {};
  /* @report @admin @screen — Admin → Graphs */
  function admGraphs(v) { return '<div class="card v1rep">' + V2.graphs.kitFor(v, logFold('till'), logFold('punches'), { batches: logFold('production_').list, params: admG, can: function (r) { return admCan(v, r); } }).adminGraphs() + '</div>'; }
  /* @owner @admin — the owner's flags above every Admin screen */
  function admFlags(v) {
    var e = admEmp(v); if (!e) return ''; var own = e.role === 'owner', h = '', flag = function (tone, text, sub, act) { return '<div class="card" style="border:2px solid var(--' + tone + ');margin-bottom:8px' + (act ? ';cursor:pointer' : '') + '"' + (act ? ' data-act="' + act + '"' : '') + '><b>' + text + '</b>' + (sub ? ' <span class="muted">' + sub + '</span>' : '') + '</div>'; };
    var punches = logFold('punches'), pk = V2.payroll.kitFor(v.staff, v.clock, punches, null, null);
    var signF = staffKit(v, { me: e.id, isOwner: function () { return own; }, can: function (r) { return admCan(v, r); } }).adminFlagsHtml(); if (signF) h += '<div class="v1rep">' + signF + '</div>';
    if (own) {
      var open24 = V2.payroll.v1Timeclock(punches, v.clock).filter(function (x) { return pk.isStaleOpen(x); }), long = open24.filter(function (x) { return !pk.isGone(x.empId); }), left = open24.filter(function (x) { return pk.isGone(x.empId); });
      if (left.length) h += '<div class="card" style="border:2px solid var(--bad);margin-bottom:8px"><b style="color:var(--bad)">⏰ Never clocked out before their PIN was switched off</b> <span class="muted">— that shift counts no hours until you set the time they left.</span>' +
        left.map(function (x) { var em = V2.employees.emp(v.staff, x.empId); return '<div class="row" style="margin-top:6px"><span><b>' + esc(em ? em.name : x.empId) + '</b> <span class="muted">in ' + when(x.in) + '</span></span><button class="plain" data-act="adm-sub" data-sub="payroll">✎ Fix time</button></div>'; }).join('') + '</div>';
      if (long.length) h += '<div class="card" style="border:2px solid var(--bad);margin-bottom:8px"><b style="color:var(--bad)">⏰ ' + long.length + ' employee' + (long.length > 1 ? 's' : '') + ' clocked in over 24 hours</b> <span class="muted">— likely a forgotten clock-out. Hours are never auto-capped: clock them out now, or set the real time on Payroll.</span>' +
        long.map(function (x) { var em = V2.employees.emp(v.staff, x.empId); return '<div class="row" style="margin-top:6px"><span><b>' + esc(em ? em.name : x.empId) + '</b> <span class="muted">in ' + when(x.in) + ' · ' + ((Date.now() - x.in) / 3600000).toFixed(1) + 'h and counting</span></span><button class="plain" data-act="adm-sub" data-sub="payroll">✎ Fix time</button><button class="danger" data-act="adm-longout" data-id="' + esc(x.empId) + '">Clock out now</button></div>'; }).join('') + '</div>';
      h += ownerQueue(v, { void: true, refund: true, discount: true });

      var pnp = pnpKit(v).pending(); if (pnp.length && admIsOwner(v)) h += flag('warn', '🛍 ' + pnp.length + ' PNP release' + (pnp.length > 1 ? 's' : '') + ' to review', '— tap to review', 'adm-flag-pnp');
    }
    h += boardFlag(v);
    if (admCan(v, 'payroll')) { var tfN = logFold('timefix').list.filter(function (f) { return f.status === 'pending'; }).length; if (tfN) h += flag('warn', '⏱ ' + tfN + ' time clock fix request' + (tfN > 1 ? 's' : '') + ' waiting', '— tap to decide them on Payroll & Staff', 'adm-flag-fix'); }
    h += supportFlag(v, e);
    if (admCan(v, 'reports') && new Date().getDate() >= (Number(v.pricebook.billingDay) || 1)) { var mc = v.money.customers || {}, ne = v.customers.filter(function (c) { return c.isAccount && !c.retired && ((mc[c.id] || {}).balance || 0) > 0 && !(String(c.email || '').trim() && /.+@.+\..+/.test(c.email)); }); if (ne.length) h += flag('warn', '🖨 ' + ne.length + ' account statement' + (ne.length > 1 ? 's' : '') + ' to print', '— no e-mail on file; Money owed prints them', 'adm-flag-owed'); }
    return h;
  }
  var hubStat = { at: 0, data: null, err: null, busy: false };
/* @owner @hub @screen — the office: tablets, switches for texts, e-mail and cards, and the hub's alarms (src/app/41-office-hub.js) */
  /* @hub @admin */
  function loadHubStatus(force) { if (hubStat.busy || (!force && hubStat.at && Date.now() - hubStat.at < 30000)) return; hubStat.busy = true;
    fetch('/v2/status', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken }) }).then(function (r) { return r.json(); }).then(function (j) { hubStat.busy = false; hubStat.at = Date.now(); if (j && j.ok) { hubStat.data = j; hubStat.err = null; V2.print.textsAre(!(j.switches && j.switches.texting === false));     if (Number.isInteger(j.band)) { try { localStorage.setItem('dcpos-v2-numband-' + S.id, String(j.band)); } catch (e) {} } } else hubStat.err = (j && j.refused) || 'no answer'; if (tab === 'admin' || (tab === 'home' && newShop())) render(); }, function () { hubStat.busy = false; hubStat.at = Date.now(); hubStat.err = 'the hub did not answer'; if (tab === 'admin') render(); }); }
  /* @render — how long ago a time was, in words */
  function ago(t) { if (!t) return 'never'; var m = Math.floor((Date.now() - t) / 60000); return m < 2 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.floor(m / 60) + 'h ago' : Math.floor(m / 1440) + 'd ago'; }
  /* @admin @hub @render — Admin → Devices */
  function admDevices(v) { loadHubStatus(false); var d = hubStat.data;
    var h = '<div class="card"><div class="row between"><h2 style="margin:0">📱 Tablets the hub knows</h2><button class="plain" data-act="adm-status">↻ Refresh</button></div>';
    if (!d) return h + '<p class="muted">' + (hubStat.err ? 'Could not ask the hub: ' + esc(hubStat.err) : 'Asking the hub…') + '</p></div>';
    var names = { 'v1-shadow': 'the copy from the older system — idle since the ' + V2.shop.SWITCHED + ' switch', 'hub-services': 'the hub itself (texts in, the website, the automatic work)', 'first-setup': 'the server\'s own name for making setup codes' };
    var ids = Object.keys(d.stations).sort(function (a, b) { return (d.stations[b].lastPull || 0) - (d.stations[a].lastPull || 0); });
    var own = ids.filter(function (id) { return !!names[id]; }), claude = ids.filter(function (id) { return /^scriptdesk/.test(id) && !names[id]; }),
      inUse = ids.filter(function (id) { return !names[id] && !/^scriptdesk/.test(id) && d.stations[id].enrolled; }), gone = ids.filter(function (id) { return !names[id] && !/^scriptdesk/.test(id) && !d.stations[id].enrolled; });
    var head = '<div class="pk-scroll"><table><thead><tr><th>Tablet</th><th>Status</th><th>Last checked in</th><th>App build</th><th class="num">Behind</th><th class="num">Records made</th></tr></thead><tbody>', foot = '</tbody></table></div>';
    var devRow = function (id) { var x = d.stations[id], live = x.lastPull && Date.now() - x.lastPull < 15 * 60000;
      return '<tr' + (id === S.id ? ' style="font-weight:700"' : '') + '><td>' + esc(id) + (id === S.id ? ' <span class="pill">this tablet</span>' : '') + (names[id] ? '<br><span class="muted" style="font-weight:400">' + esc(names[id]) + '</span>' : '') + devScope(x) + '</td><td>' + (x.enrolled ? (x.refusing ? '<span class="warn">refusing its records</span>' : '<span class="good">enrolled</span>') : '<span class="muted">revoked</span>') + (x.stranded ? '<br><span class="bad">a replaced tablet still holds ' + x.stranded + (x.strandedMore ? '+' : '') + ' unsent record(s) — give it a reconnect code</span>' : '') + (x.rescueUntil ? '<br><span class="warn">🛟 handing in until ' + esc(when(x.rescueUntil)) + '</span>' : '') + '</td><td>' + (live ? '<span class="good">🟢 ' + ago(x.lastPull) + '</span>' : ago(x.lastPull)) + '</td><td>' + devBuild(x) + '</td><td class="num">' + (x.behind || 0) + '</td><td class="num">' + (x.facts || 0) + (x.enrolled && id !== S.id && !names[id] ? '<br><button class="plain" style="font-weight:400" data-act="adm-cutoff" data-id="' + esc(id) + '">🚫 Cut it off</button>' : '') + '</td></tr>'; };
    h = h.replace('📱 Tablets the hub knows', '📱 Tablets and phones') + devStale() + (inUse.length ? head + inUse.map(devRow).join('') + foot : '<p class="muted">No tablet is enrolled.</p>');
    var cl = claude.length ? '<tr class="muted"><td>🤖 Claude\'s desk<br><span style="font-weight:400">' + claude.length + ' one-job desk' + (claude.length === 1 ? '' : 's') + ' — each enrolled for one fix and retired straight after</span></td><td>' + (claude.some(function (id) { return d.stations[id].enrolled; }) ? '<span class="warn">one still enrolled</span>' : '<span class="muted">retired</span>') + '</td><td>' + ago(Math.max.apply(null, claude.map(function (id) { return d.stations[id].lastPull || 0; }))) + '</td><td></td><td></td><td class="num">' + claude.reduce(function (t, id) { return t + (d.stations[id].facts || 0); }, 0) + '</td></tr>' : '';
    h += (own.length ? '<details style="margin-top:8px"><summary class="muted">The hub\'s own · ' + own.length + '</summary>' + head + own.map(devRow).join('') + foot + '</details>' : '') +
      (gone.length || claude.length ? '<details style="margin-top:4px"><summary class="muted">Retired · ' + (gone.length + claude.length) + '</summary>' + head + gone.map(devRow).join('') + cl + foot + '</details>' : '');
    return h + '<p class="muted">A new tablet or phone: 📱 Set up a phone. One that was lost, stolen or sold: 🚫 Cut it off beside its name.</p><div class="row"><button class="plain" onclick="errReport()">🩹 Errors reported by the tablets</button><button class="plain" onclick="forceReloadAll()">🔄 Ask every station to update now</button>' + (d.owner && d.owner.canRestart ? '<button class="plain" onclick="hubRestartAsk()">🔄 Restart the hub</button>' : '') + '<button class="plain" onclick="ownerGuide()">📖 Owner\'s guide</button><button class="go" onclick="setupMakeCode()">📱 Set up a phone</button></div></div>' + admCardHolds(v) + admHubAlerts(d); }
  /* @credit @render — Home's line for suggested store credit waiting on the owner */
  function creditProposalFlag(v, seen) { var o = creditProposalsOpen(v); if (!o.length) return ''; var t = o.reduce(function (s, x) { return s + x.cents; }, 0);
    var who = null; try { who = homeWho(v); } catch (x0) {} var own = !!(who && who.role === 'owner'), cn = function (id) { var c = (v.customers || []).filter(function (y) { return y.id === id; })[0]; return c ? admCustName(c) : id; };
    var list = own ? o.slice(0, 6).map(function (x) { return '<b>' + esc(cn(x.custId)) + '</b> · ' + money(x.cents); }).join(' &nbsp;·&nbsp; ') + (o.length > 6 ? ' &nbsp;·&nbsp; and ' + (o.length - 6) + ' more' : '') : '';
    var tap = o.length > 0;
    return '<div class="panel" style="border:2px solid #2e7d32;background:#edf7ee;margin-bottom:10px' + (tap ? ';cursor:pointer" role="button" tabindex="0" onclick="creditPropOpen1056()"' : '"') + '><b style="color:#1b5e20">🎟 ' + o.length + ' store credit' + (o.length === 1 ? '' : 's') + ' suggested' + ((seen || own) ? ' — ' + money(t) : '') + '</b> <span class="muted">— ' + (own ? 'tap to approve ' + (o.length === 1 ? 'it' : 'them') + ' in Admin → Customers (your PIN opens it; nothing is given until you press ✓ Approve there)</span><br><span>' + list + '</span>' : 'tap to approve ' + (o.length === 1 ? 'it' : 'them') + ' — the owner\'s PIN opens Admin → Customers; nothing is given until ✓ Approve there</span>') + '</div>'; }
  /* @credit @nav @admin @owner */
  window.creditPropOpen1056 = function () {
    pinAsk({ title: '🎟 Store credit suggested', sub: 'Opens Admin → Customers at the suggestions — each customer and amount. Nothing is given until you press ✓ Approve there.', ok: 'Open Admin → Customers', ownerOnly: true, ownerMsg: 'Only the owner approves suggested store credit', gate: 'admin',
      go: function go1056(emp) { if (tileGate('admin', emp, function () { go1056(emp); })) return; leaveTab('admin'); op = null; tab = 'admin'; adm.emp = emp.id; adm.edit = null; adm.sub = 'custs'; admC.dupe = null; admC.keep = null; render();
        setTimeout(function () { var el = document.getElementById('adm-credit-props'); if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'start' }); } catch (x1) {} } }, 0); } }); };
  /* @admin @error @render */
  function supportFlag(v, who) { var e = who === undefined ? homeWho(v) : who; if (!e || !V2.staff.can(e, 'reports', v.staff.rolePerms)) return ''; var open; try { open = (logFold('supportLog').open || []).filter(V2.supportLog.isReport); } catch (x) { return ''; } if (!open.length) return '';
    var n = open.length, old = Math.max.apply(null, open.map(function (t) { return Math.max(0, Math.floor((Date.now() - (Number(t.ts) || Date.now())) / 86400000)); }));
    return '<div class="panel" role="button" tabindex="0" onclick="supportModal()" style="border:2px solid #1f5fa8;background:#e8f0fb;margin-bottom:10px;cursor:pointer"><b style="color:#174a85">🆘 ' + n + ' support ticket' + (n === 1 ? '' : 's') + ' open' + (old > 0 ? ' — the oldest ' + old + ' day' + (old === 1 ? '' : 's') : '') + '</b> <span class="muted">— tap to read ' + (n === 1 ? 'it' : 'them') + ' and mark ' + (n === 1 ? 'it' : 'them') + ' fixed (the 🆘 Support button)</span></div>'; }
  /* @hub @error @render */
  function hubAlertFlag() { if (!S || !S.accessToken) return ''; try { loadHubStatus(false); } catch (e) {} var d = hubStat.data, n = d && d.alerts ? Number(d.alerts.open) || 0 : 0;
    return stoppedFlag(d) + (n > 0 ? '<div class="panel" style="border:2px solid #b3261e;background:#fdecea;margin-bottom:10px"><b style="color:#8c1d18">⚠ The hub has ' + n + ' alert' + (n === 1 ? '' : 's') + ' for the owner</b> <span class="muted">— Admin → Devices lists ' + (n === 1 ? 'it' : 'them') + ', with what to do</span></div>' : ''); }
  /* @hub @owner @permission */
  function ownerDoor(q, url, body, done) {
    pinAsk(Object.assign({}, q, { go: function (emp) { grantNow(emp.id).then(function (g) {
      fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({}, body, { token: S.accessToken, grant: g })) }).then(function (r) { return r.json(); })
        .then(function (j) { if (j && j.ok) done(j); else toast('Not done: ' + ((j && (j.refused || j.error)) || 'the hub did not answer'), true); }, function () { toast('Not done: the hub could not be reached', true); }); }); } }));
  }
  /* @hub @startup @screen */
  function hubComesBack(said) { toast(said); hubStat.data = null; hubStat.at = Date.now(); [12000, 20000, 35000].forEach(function (ms) { setTimeout(function () { if (!hubStat.data) loadHubStatus(true); }, ms); }); if (tab === 'admin' || tab === 'home') render(); }
  /* @hub @owner @screen — Admin → Devices → 🔄 Restart the hub */
  window.hubRestartAsk = function () { ownerDoor({ title: '🔄 Restart the hub', sub: 'It is away for about 15 seconds. Every tablet carries on and catches up by itself. Best after closing time.', ok: 'Restart it', need: 'admin', gate: 'restart the hub' }, '/v2/owner/restart', {}, function () { hubComesBack('🔄 The hub is restarting — about 15 seconds'); }); };
  /* @hub @station @owner @screen — Admin → Devices → 🚫 Cut it off */
  function cutOffAsk(id) { ownerDoor({ title: '🚫 Cut off ' + id, sub: 'It can send and read nothing from this moment. Work on it that has not reached the hub stays on it. To use it again, set it up with a code.', ok: 'Cut it off', need: 'admin', gate: 'cut off a tablet' }, '/v2/owner/cut-off', { station: id }, function (j) { toast(j.already ? 'It was cut off already' : '🚫 ' + id + ' is cut off'); loadHubStatus(true); }); }
  var STOPS = { texting: ['📲 Texts', 'No text goes out, and none that was due meanwhile is sent later.'], email: ['✉️ E-mail', 'No statement, receipt or alarm is e-mailed.'], cards: ['💳 Card charges', 'No card is charged: not on the reader, not a saved one, not a pay link. Cash and checks work.'], automation: ['⏰ The automatic work', 'No reminder, no billing day, no monthly card charge, no sales tax report.'], forms: ['🌐 The website forms', 'No pickup request, review or ticket look-up comes in from the website. Those pages do not work meanwhile.'] };
  /* @switch @owner @screen — Admin → Integrations → ⏸ Stop or ▶ Turn back on, one of the five */
  function switchAsk(k, stop) { var s = STOPS[k]; if (!s) return;
    ownerDoor({ title: (stop ? '⏸ Stop: ' : '▶ Turn back on: ') + s[0], sub: (stop ? s[1] + ' ' : '') + 'The hub restarts to do it, about 15 seconds.', ok: stop ? 'Stop it' : 'Turn it on', ownerOnly: true, ownerMsg: 'Only the owner stops or starts this', gate: 'stop or start a switch' }, '/v2/owner/switch', { name: k, stop: stop }, function () { hubComesBack(stop ? '⏸ Stopped — the hub is back in about 15 seconds' : '▶ On again — the hub is back in about 15 seconds'); }); }
  /* @switch @owner @render — the button beside one switch on Integrations */
  function switchBtn(d, k, on) { var st = d && d.owner && d.owner.stopped; if (!st || !d.owner.canRestart) return '';
    if (st[k] || (st.unreadable && !on)) return ' <button class="go" data-act="adm-switch" data-id="' + k + '" data-on="1">▶ Turn back on</button>' + (st[k] && st[k].by ? '<br><span class="warn">stopped by ' + esc(st[k].by) + ', ' + esc(ago(st[k].at)) + '</span>' : '');
    return on ? ' <button class="plain" data-act="adm-switch" data-id="' + k + '" data-on="">⏸ Stop</button>' : ''; }
  /* @switch @owner @render — Home's red line while the owner has something stopped, on every tablet */
  function stoppedFlag(d) { var st = d && d.owner && d.owner.stopped; if (!st) return ''; var k = Object.keys(STOPS).filter(function (x) { return st[x]; }); if (!k.length && !st.unreadable) return '';
    return '<div class="panel" style="border:2px solid #b3261e;background:#fdecea;margin-bottom:10px"><b style="color:#8c1d18">⏸ Stopped by the owner: ' + (k.length ? k.map(function (x) { return STOPS[x][0]; }).join(' · ') : 'texts, e-mail, cards and the automatic work') + '</b> <span class="muted">— Admin → Integrations turns ' + (k.length === 1 ? 'it' : 'them') + ' on again</span></div>'; }
  /* @docs @owner @screen */
  window.ownerGuide = function (id) { window.__v1modal('<h2>📖 Owner\'s guide</h2><p class="muted">What to do when something goes wrong. Every alarm names its page. Print it once and keep it by the register: when the hub is down you may not be able to open it.</p>' + V2.ownerguide.html(esc, id) + '<div class="row" style="margin-top:10px"><button class="go" onclick="ownerGuidePrint()">🖨 Print it</button><button class="plain" onclick="closeModal()">Close</button></div>'); };
  /* @docs @owner @print — the whole guide on paper */
  window.ownerGuidePrint = function () { printDoc(V2.shop.NAME + ' — owner\'s guide', '<h1>' + esc(V2.shop.NAME) + ' — owner\'s guide</h1>' + V2.ownerguide.PAGES.map(function (p) { return '<h3 style="margin:14px 0 2px">' + esc(p.title) + '</h3>' + V2.ownerguide.stepsHtml(p, esc); }).join('')); };
  /* @docs @error @render — under an open alarm */
  function alertHelp(r) { var p = V2.ownerguide.pageFor(r.kind); return '<details style="margin-top:4px"><summary style="cursor:pointer;color:#174a85">📖 What to do</summary>' + (r.kind === 'books-off' ? '<button class="plain" onclick="booksApartShow()">🧮 Show which customers</button>' : '') + V2.ownerguide.stepsHtml(p, esc) + '</details>'; }
  /* @money @ar @owner @screen */
  window.booksApartShow = function () { var v = views(), e = admEmp(v); if (!e || !admCan(v, 'reports')) { toast('🔒 Needs the reports right', true); return; } var all = viewsAll(), a = V2.booksapart.apartAll(all.money, v.customers).apart, nm = {}; v.customers.forEach(function (c) { nm[c.id] = c; });
    window.__v1modal('<h2>🧮 Books that do not add up</h2>' + (a.length ? '<p class="muted">The first number is what they owe, from every charge and payment. The second is what their statement, pay link and monthly card charge would say. Until the two agree, go by the first: do not send this customer a statement or charge their card from the second.</p><table><thead><tr><th>Customer</th><th class="num">They owe</th><th class="num">Statement says</th><th class="num">Apart</th></tr></thead><tbody>' +
      a.map(function (x) { return '<tr><td>' + esc(nm[x.custId] ? admCustName(nm[x.custId]) : x.custId) + '</td><td class="num">' + money(x.balance) + '</td><td class="num">' + money(x.book) + '</td><td class="num">' + money(x.delta) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="good">✓ Every account adds up right now.</p>') + '<div class="row" style="margin-top:10px"><button class="plain" onclick="closeModal()">Close</button></div>'); };
  /* @hub @error @admin @render */
  function admHubAlerts(d) {
    var al = (d && d.alerts) || { open: 0, list: [] }, rows = al.list || [], pb = pageBuild(), hb = (d && d.build) || '';
    var h = '<div class="card"><h2 style="margin:0 0 6px">⚠ Hub alerts' + (al.open ? ' <span class="pill">' + al.open + ' open</span> <button class="plain" data-act="adm-alert-allseen" title="Owners: every open alert marked seen under your name; each stays listed, and one told again opens again">✓ Mark all seen</button>' : '') + '</h2><p class="muted">The hub runs build ' + esc(hb || '—') + ' · this page is build ' + esc(pb || '—') + (hb && pb && hb !== pb ? ' — <b class="warn">reload this page to take the new one</b>' : '') + '</p>';
    if (!rows.length) return h + '<p class="muted">None — the hub has raised no alert.</p></div>';
    var row = function (r) { return '<tr' + (r.seen ? ' class="muted"' : '') + '><td>' + esc(ago(r.last)) + '</td><td><b>' + esc(r.kind) + '</b> — ' + esc(r.note) + (r.seen ? '<br><span class="muted">seen by ' + esc(r.seen.by) + ', ' + esc(ago(r.seen.at)) + '</span>' : alertHelp(r)) + '</td><td class="num">' + (Number(r.count) || 1) + '</td><td>' + (r.seen ? '' : '<button class="plain" data-act="adm-alert-seen" data-key="' + esc(r.key) + '">✓ Seen</button>') + '</td></tr>'; };
    var open = rows.filter(function (r) { return !r.seen; }), seen = rows.filter(function (r) { return r.seen; }), head = '<div class="pk-scroll"><table><thead><tr><th>Last</th><th>What</th><th class="num">Times</th><th></th></tr></thead><tbody>';
    return h + (open.length ? '<p style="margin:4px 0"><b>Open — these keep the red flag on Home</b></p>' + head + open.map(row).join('') + '</tbody></table></div>' : '<p class="good" style="margin:4px 0">✓ Nothing open — the flag on Home is gone.</p>') +
      (seen.length ? '<details style="margin-top:10px"><summary class="muted">Already seen (' + seen.length + ') — kept for the record; one that happens again opens again</summary>' + head + seen.map(row).join('') + '</tbody></table></div></details>' : '') + '</div>';
  }
  var cardHolds = { at: 0, busy: false, list: null, err: '', msg: '' };
/* @card @email @owner — the office: card payments that wait for a person, and the outside services (src/app/42-office-cards.js) */
  /* @card @admin @hub */
  function loadCardHolds(force) { if (cardHolds.busy || (!force && cardHolds.at && Date.now() - cardHolds.at < 30000)) return; cardHolds.busy = true;
    payHub('held', {}).then(function (j) { cardHolds.busy = false; cardHolds.at = Date.now();
      if (j && j.ok) { cardHolds.list = j.held || []; cardHolds.err = ''; } else cardHolds.err = (j && j.off) ? 'card payments are switched off on the hub' : String((j && (j.error || j.refused)) || ((j && j.netFail) ? 'the hub could not be reached' : 'no answer'));
      if (tab === 'admin') render(); }); }
  var stmtHoldsAsk = { at: 0, busy: false, wait: [] };
  /* @card @email */
  function stmtHoldsLoad1053(force, then) { if (!cardsHub.on) { if (then) then(null); return; } if (stmtHoldsAsk.busy) { if (then) stmtHoldsAsk.wait.push(then); return; }
    if (!force && Date.now() - stmtHoldsAsk.at < 30000) { if (then) then(null); return; } stmtHoldsAsk.busy = true; if (then) stmtHoldsAsk.wait.push(then);
    payHub('held', {}).then(function (j) { stmtHoldsAsk.busy = false; stmtHoldsAsk.at = Date.now(); var was = JSON.stringify(stmtHolds1053()), why = null, w = stmtHoldsAsk.wait.splice(0);
      if (j && j.ok) { cardHolds.list = j.held || []; cardHolds.at = Date.now(); cardHolds.err = ''; } else why = (j && j.off) ? 'card payments are switched off on the hub' : String((j && (j.error || j.refused)) || ((j && j.netFail) ? 'the hub could not be reached' : 'no answer'));
      if (w.length) w.forEach(function (f) { f(why); }); else if (JSON.stringify(stmtHolds1053()) !== was && !typing()) render(); }); }
  /* @card @email */
  function stmtHolds1053() { var m = {}; (cardHolds.list || []).forEach(function (x) { if (x && x.cid && !m[x.cid]) m[x.cid] = String(x.words || ('a card charge of ' + money(x.cents || 0) + ' is being checked' + (x.orderid ? ' (CardPointe order ' + x.orderid + ')' : ''))); }); return m; }
  /* @card @email */
  function hubHeldOf1053(cid) { stmtHoldsLoad1053(false); return stmtHolds1053()[cid] || ''; }
  /* @card @email @print */
  function stmtHubAsk1053(go, many) { stmtHoldsLoad1053(true, function (why) { if (!why) { go(); return; } if (window.confirm('The hub could not be asked whether a card charge for ' + (many ? 'any of these accounts' : 'this customer') + ' is still being checked (' + why + ').\n\n' + (many ? 'Go on anyway? A statement the hub is holding could be printed.' : 'Print anyway?'))) go(); }); }
  var CARD_DOOR1053 = { delivery: 'route delivery', monthly: 'monthly auto-charge', collect: 'the chase list\'s 💳', arpay: 'Charge balance', arcollect: 'Money owed', pickup: 'a pickup', paylink: 'a pay link', term: 'the card reader' }, BOOKS1053 = ['arpay', 'monthly', 'pickup', 'term', 'arcollect'];
  /* @card @admin @render */
  function cardHoldWords(x) {
    var oid = x.orderid ? ' (CardPointe order ' + x.orderid + ')' : '', door = CARD_DOOR1053[x.door] || x.door;
    return door + ' · ' + (x.state === 'inflight' ? 'going through at CardPointe right now' + oid
      : x.state === 'open' ? 'sent to CardPointe' + oid + ' — CardPointe never answered'
      : x.state === 'unknown' ? 'CardPointe could not confirm it' + oid
      : x.settled ? 'settled by ' + (x.settled.by || 'a person') + ' as CHARGED' + oid + ' — not on the books yet'
      : (x.door === 'paylink' && x.linkPaid) ? 'paid' + oid + (x.ref ? ', ref ' + x.ref : '') + ' and marked paid on its link — ' + (x.linkPrepay ? 'the hub books a prepay link itself; the office is told if it does not' : 'open Home on a counter tablet; it books itself')
      : 'CardPointe APPROVED it' + oid + (x.ref ? ', ref ' + x.ref : '') + ' — not on the books yet' + (x.door === 'paylink' ? ' (a balance link records itself while a tablet shows Home)' : ''));
  }
  /* @card @admin @render */
  function admCardHolds(v) { var moved = !cardsHub.on && V2.owncard.own(); if (!cardsHub.on && !moved) return ''; loadCardHolds(false); if (moved && !(cardHolds.list && cardHolds.list.length) && !cardHolds.msg) return '';     var e = admEmp(v), own = !!(e && (e.role === 'owner' || e.role === 'manager'));
    /* @card @admin */
    function cardBooks1053(v, x) { try { var v0 = Object.assign({}, v); v0.coll = logFold('collections'); v0.till = logFold('till'); var p = V2.routedoor.adminCardBookPlan(v0, x, null, { store: String(store()) }); return !!(p && p.facts && p.facts.length); } catch (e) { return false; } }
    var h = '<div class="card"><div class="row between"><h2 style="margin:0">💳 Card answers being checked</h2><button class="plain" data-act="adm-cardholds">↻ Refresh</button></div><p class="muted">A card charge the hub holds a customer for: no confirmed answer, or approved and not on the books. ' + (moved ? 'It was run on the reader this shop had. Until it is settled here, the counter is asked before that customer\'s card is run again.' : 'While one is listed the hub refuses any other card charge for that customer.') + ' Settle one only after checking CardPointe.</p>' + (cardHolds.msg ? '<p class="warn">' + esc(cardHolds.msg) + '</p>' : '');
    if (cardHolds.err) return h + '<p class="warn">⚠ The hub could not list them (' + esc(cardHolds.err) + ').</p></div>';
    var L = cardHolds.list; if (!L) return h + '<p class="muted">Asking the hub…</p></div>';
    if (!L.length) return h + '<p class="good">✓ None — every card charge has its answer and is on the books.</p></div>';
    var cs = {}; (v.customers || []).forEach(function (c) { cs[c.id] = c; }); var recs = {}; try { (logFold('collections').list || []).forEach(function (r) { if (r && r.status === 'open' && r.reason === 'card-unconfirmed' && r.idem) recs[r.idem] = r.id; }); } catch (x0) {}
    return h + '<div class="pk-scroll"><table><thead><tr><th>When</th><th>Customer</th><th class="num">Amount</th><th>What the hub knows</th><th></th></tr></thead><tbody>' + L.map(function (x) {
      var c = cs[x.cid], nm = c ? ((c.business ? c.business + ' — ' : '') + ((c.first || '') + ' ' + (c.last || '')).trim()) : x.cid, rid = recs[x.key], vs = x.state === 'open' || x.state === 'unknown' ? ['charged', 'not-charged'] : (x.state === 'unbooked' && !(x.door === 'paylink' && x.linkPaid)) ? ['charged'] : [];
      var acts = x.state === 'inflight' ? '' : '<button class="plain" data-act="adm-cardlook" data-key="' + esc(x.key) + '">🔎 Look it up</button>';
      if (rid) acts += ' <button class="plain" data-act="adm-cardrec" data-id="' + esc(rid) + '">Open its ⚠ record ▸</button>';
      else if (own) acts += vs.map(function (vd) { return ' <button class="plain" data-act="adm-cardset" data-key="' + esc(x.key) + '" data-verdict="' + vd + '">' + (vd === 'charged' ? ((BOOKS1053.indexOf(x.door) >= 0 || cardBooks1053(v, x)) ? '✓ It charged — book it' : '✓ It charged — settle it') : '✗ It was NOT charged') + '</button>'; }).join('');
      return '<tr><td>' + esc(ago(x.at)) + '</td><td>' + esc(nm) + '</td><td class="num">' + money(x.cents || 0) + '</td><td>' + esc(cardHoldWords(x)) + (x.message ? '<br><span class="muted">' + esc(x.message) + '</span>' : '') + (x.where ? '<br><span class="muted">→ ' + esc(x.where) + '</span>' : '') + '</td><td style="white-space:nowrap">' + acts + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
  }
  /* @card @admin @money @owner */
  function admCardSettle(key, verdict) { var x = (cardHolds.list || []).filter(function (y) { return y.key === key; })[0]; if (!x) { toast('Not on the list any more — refresh'); loadCardHolds(true); return; }
    var yes = verdict === 'charged', vv = function () { var v0 = views(); try { v0.coll = logFold('collections'); v0.till = logFold('till'); } catch (e0) {} return v0; };
    var ask = function (orderNo) { var o0 = { store: String(store()), orderNo: orderNo }, plan = yes ? V2.routedoor.adminCardBookPlan(vv(), x, null, o0) : null;
      if (plan && plan.refused) { cardHolds.msg = '⚠ ' + plan.refused; render(); return; }
      pinAsk({ title: yes ? '✓ CardPointe shows it CHARGED' : '✗ CardPointe shows it was NOT charged', sub: money(x.cents || 0) + ' · ' + cardHoldWords(x) + '. ' + (yes ? 'Then: ' + plan.said + '.' + (plan.left > 0 ? ' With a manager\'s PIN instead: the same booking, and the ' + money(plan.left) + ' left over is SUGGESTED to the owner as the customer\'s store credit (Admin → Customers → Store credit suggested) — nothing is given until the owner approves it.' : '') : 'Nothing is booked — the customer still owes it, and the hub lets their card be charged again.') + ' Only after you checked CardPointe' + (yes ? ' and it shows the full ' + money(x.cents || 0) : '') + '.',
        ok: yes ? ((plan && plan.facts && plan.facts.length) ? 'It charged — book it' : 'It charged — settle it') : 'Not charged',     roles: ['owner', 'manager'], rolesMsg: 'Only the owner or a manager settles a card charge', gate: 'owner or manager gate — SETTLE A CARD CHARGE (Admin)',
        go: function (owner) { payHub('settle', { idem: key, verdict: verdict, books: !!(plan && plan.facts && plan.facts.length) }, owner).then(function (j) {
          if (!j || !j.ok) { cardHolds.msg = '⚠ ' + ((j && j.netFail) ? ((plan && plan.facts && plan.facts.length) ? 'The hub\'s answer did not reach this tablet — nothing was booked here. The hub may already have settled it for THIS tablet: press it again here once this tablet is back online (it then books once; another tablet is refused meanwhile).' : 'The hub\'s answer did not reach this tablet — nothing was recorded here. The hub may already have settled it: press it again here once this tablet is back online.') : ((j && (j.error || (j.result && j.result.message))) || 'The hub did not record it — nothing was changed')); loadCardHolds(true); render(); return; }
          if (yes && j.alreadyBooked) { cardHolds.msg = '✓ Settled as CHARGED — it is already on the books; nothing booked again. Give this tablet a few seconds to catch up.'; loadCardHolds(true); render(); return; }    
          var done = yes ? V2.routedoor.adminCardBookPlan(vv(), x, j.result || {}, Object.assign({ by: owner.name || 'the owner', suggest: owner.role === 'manager' }, o0)) : null;
          if (done && done.refused) { cardHolds.msg = '⚠ The hub settled it as CHARGED, but nothing was booked here: ' + done.refused + ' The hub keeps the customer held and tells the owner until it is booked.'; loadCardHolds(true); render(); return; }
          for (var i = 0; done && i < done.facts.length; i++) { var fx = done.facts[i]; if (!rec(fx.type, fx.key, fx.payload, owner.id)) { cardHolds.msg = '⚠ The hub settled it as CHARGED but this tablet could not book ' + money(x.cents || 0) + ' — the hub keeps the customer held and tells the owner until it is booked'; loadCardHolds(true); render(); return; } }
          if (done && done.facts.length) syncNow();
          cardHolds.msg = yes ? '✓ Settled as CHARGED — ' + done.said : '✓ Settled as NOT charged — nothing booked';
          loadCardHolds(true); render(); }); } }); };
    if (yes && x.door === 'term' && !(x.parts && x.parts.length)) { askBox({ title: '🧾 Which orders did this card-reader sale pay for?', message: money(x.cents || 0) + ' · ' + cardHoldWords(x) + '\nA reader sale is booked only on what it paid for (each order prepaid — its hand-over then charges nothing). Several: separate them with commas.', label: 'Order number(s) — every order this sale paid for', ok: 'Next', required: true }, function (n) { ask(String(n || '').trim()); }); return; }
    ask(''); }
  /* @card @admin */
  function admCardLook(key) { cardHolds.msg = '🔎 Asking CardPointe…'; render(); var x0 = (cardHolds.list || []).filter(function (y) { return y.key === key; })[0] || {};
    payHub('resolve', { idem: key }).then(function (j) { var r = j && j.result;
      cardHolds.msg = !(r && r.fromLookUp) ? '⚠ The hub could not look it up (' + ((j && j.off) ? 'card payments are switched off' : (j && j.netFail) ? 'the hub could not be reached' : String((j && j.error) || 'no answer')) + ') — nothing is known yet; do NOT charge the card.'
        : r.bookedThere ? '⚠ ' + r.message
        : (r.status === 'approved' && r.alreadyBooked) ? '✓ CardPointe shows it APPROVED' + (r.orderid ? ' (order ' + r.orderid + ')' : '') + ' — it is already on the books; nothing to do.'
        : r.status === 'approved' ? '✓ CardPointe shows it APPROVED' + (r.orderid ? ' (order ' + r.orderid + ')' : '') + ' — it charged; ' + (r.where || (x0.state === 'unbooked' && x0.where) || 'settle it from its row below') + '.'
        : (r.status === 'unknown' || r.idempotentRefusal) ? '⚠ Still no answer — ' + (r.message || 'CardPointe could not confirm it') + '. Do NOT charge the card.'
        : '↩️ CardPointe shows it was NOT charged' + (r.message ? ' — ' + r.message : '') + '.';
      loadCardHolds(true); render(); }); }
  /* @sync @startup @admin */
  function devBuild(x) {
    try { var k = updKit(), srv = (updInfo && updInfo.build) || PAGE_BUILD, d = { appRev: x.appRev || '', oldBuild: !!x.oldBuild, oldBuildWhy: x.oldBuildWhy || '', pageAt: Number(x.pageAt) || 0 };
      return k.devBuildCell(d, srv) + (d.pageAt && (d.oldBuild || (d.appRev && d.appRev !== srv)) ? '<br><span class="muted" style="font-size:11px">' + esc(k.pageOpenFor(d)) + '</span>' : ''); } catch (e) { return '—'; }
  }
  /* @sync @startup @admin */
  function devStale() { try { return updKit().devStalePanel(); } catch (e) { return ''; } }
  /* @sync @startup @admin */
  function staleFlag() {
    try { var v = views(), e = homeWho(v); if (!(e && (e.role === 'owner' || V2.staff.can(e, 'admin', v.staff.rolePerms)))) return ''; loadHubStatus(false); return updKit().staleBuildBanner(); } catch (e2) { return ''; }
  }
  var mailCheck = '', qbCheck = '';
  /* @report @admin @owner */
  function admQbCheck(connect) { qbCheck = connect ? '🔌 Asking the hub for the QuickBooks approval link…' : '🔌 Asking QuickBooks…'; render();
    var ownerId = arguments[1]; if (connect && ownerId) pass1093['qb-connect'] = String(ownerId);
    fetch('/v2/qb', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, what: connect ? 'connect' : 'status' }) }).then(function (r) { return r.json(); })
      .then(function (j) { return connect && j && j.pin && j.door1093 ? pinRetry1093(j, '/v2/qb', { what: 'connect' }) : j; })
      .then(function (j) {
        if (connect) { if (j && j.ok && /^https:\/\/([a-z0-9-]+\.)*intuit\.com\//.test(String(j.url || ''))) { window.open(j.url, '_blank'); qbCheck = '📗 Intuit\'s approval page opened in a new tab: sign in and approve "'+V2.shop.NAME+' POS" (read-only). The link lasts 10 minutes.'; } else qbCheck = '⚠ ' + ((j && (j.error || j.refused)) || 'The hub made no link'); render(); return; }
        if (!j || j.ok === false) qbCheck = '⚠ ' + ((j && (j.error || j.refused)) || 'no answer');
        else if (j.connected) qbCheck = '✅ Connected' + (j.env === 'sandbox' ? ' (Intuit\'s test company)' : '') + (j.lastPull ? ' · last read ' + new Date(j.lastPull).toLocaleString() : '') + '. Read-only: nothing is ever written to the books.';
        else qbCheck = j.configured ? '⚠ The keys are on the hub but QuickBooks is not connected — press Connect.' : '⚠ The QuickBooks keys are not on the hub yet — run step 8 of SETUP.md.';
        render(); }, function () { qbCheck = '⚠ The hub did not answer'; render(); }); }
  /* @email @admin */
  function admMailCheck() { mailCheck = '🔌 Checking the mail server…'; render();
    fetch('/v2/email', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, op: 'verify' }) }).then(function (r) { return r.json(); })
      .then(function (j) { mailCheck = j && j.ok ? '✅ Connected — the password is correct. Sending as ' + (j.from || '') + ' via ' + (j.host || '') + '. Nothing was emailed.' : '⚠ ' + ((j && (j.error || j.refused)) || 'no answer'); render(); },
        function () { mailCheck = '⚠ The hub did not answer'; render(); }); }
  /* @admin @settings @owner — Admin → Integrations, owners only and read-only */
  function admInteg(v) { loadHubStatus(false); var d = hubStat.data, e = admEmp(v);
    if (!e || e.role !== 'owner') return '<div class="card"><p>🔒 Owners only.</p></div>';
    var h = '<div class="card"><div class="row between"><h2 style="margin:0">🔐 Integrations</h2><button class="plain" data-act="adm-status">↻ Refresh</button></div><p class="muted">The secret keys (CardPointe, Twilio, e-mail) live on the hub in its own settings file — never on a tablet. This page shows whether each is there. It cannot show or change a key: 📖 <button class="plain" onclick="ownerGuide(\'password\')">how to change one</button></p>';
    if (!d) return h + '<p class="muted">' + (hubStat.err ? 'Could not ask the hub: ' + esc(hubStat.err) : 'Asking the hub…') + '</p></div>';
    var s = d.switches, row = function (label, on, note, k) { return '<tr><td>' + label + '</td><td>' + (on ? '<span class="good">ON</span>' : '<span class="muted">off</span>') + (k ? switchBtn(d, k, on) : '') + '</td><td class="muted">' + note + '</td></tr>'; }, key = function (label, set, note) { return '<tr><td>' + label + '</td><td>' + (set ? '<span class="good">set on the hub</span>' : '<span class="warn">not set</span>') + '</td><td class="muted">' + note + '</td></tr>'; };
    h += '<div class="pk-scroll"><table><tbody>' + row('📲 Texting (sending)', s.texting, 'ON is normal. Nothing is texted while it is off.', 'texting') + key('Twilio keys', s.twilioSet, 'Needed for texting in and out.') + row('📥 Texts coming in', s.inboundTexts, 'Replies, STOP / START — on when the Twilio key is on the hub.') +
      key('🏦 Card funding (the 7 AM check)', s.fundingSet, 'The CardPointe login that reads what was settled and deposited.') + key('📗 QuickBooks (read-only)', s.quickbooksSet, 'The app keys. Connected once by you; Theft Watch\'s books line reads it.') + '<tr><td colspan="3"><button class="plain" data-act="adm-qbcheck">📗 Check QuickBooks</button> <button class="plain" data-act="adm-qbconnect">Connect…</button> <span id="igQbStat" class="muted">' + esc(qbCheck) + '</span></td></tr>' +key('📦 Drop box key', s.dropboxSet, 'The box\'s own key — only when a box is installed.') +
      row('✉️ E-mail (statements, alarms)', s.email, 'ON is normal. Nothing is e-mailed while it is off: not a statement, not an alarm.', 'email') + key('Mailbox', s.emailSet, 'Needed for e-mailed statements.') + '<tr><td colspan="3"><button class="plain" data-act="adm-mailcheck">🔌 Check the mail server</button> <span id="igEmailStat" class="muted">' + esc(mailCheck) + '</span></td></tr>' +
      (V2.owncard.own() ? row('💳 Card charges', true, 'On the shop\'s own card machine (core/shop.js, CARDS): the counter types in what it answered. No reader, saved cards or pay links here.') : row('💳 Card charges', s.cards, 'The reader, cards on file and pay links. ON is normal. Nothing is charged while it is off.', 'cards') + key('CardPointe keys', s.cardpointeSet, 'Needed for card charges.')) + row('⏰ Automatic work', s.automation, 'The Tuesday reminder, a YES, the ready-text backstop, the billing day. ON is normal.', 'automation') + row('🌐 Website forms', s.publicForms, 'Pickup requests, reviews and the tracking page from the website. ON is normal. Off is the owner\'s kill switch.', 'forms') +
      row('📅 The hub\'s e-mailed jobs', s.automation && s.email, 'Needs ⏰ and ✉️ both on. The billing-day run: statements e-mailed, last month\'s sales-tax report to the accountant, the tax month stamped filed — once a month. Each evening from 7:30 the ready-text check (never told · call these · stuck bag); each morning from 7:30 the fault digest (a new fault the tablets reported; Sundays the ones still happening); on the 1st and the 25th the month-end rehearsal — these three to you only when there is something to say.') +
      row('🖨 Printing (this tablet)', printOn(), 'Set on Settings.') +
      row('🔢 The shop\'s order numbers (store-mm-dd-yy)', v.pricebook.numbering === 'v1', 'ON is normal: store-mm-dd-yy-NNNN' + (V2.shop.SWITCHED ? ', carried on since the ' + V2.shop.SWITCHED + ' switch. V2-… numbers are only for a flip-back, while the old system takes orders too, so the two never hand out the same number' : '') + '. This tablet mints in band ' + (numBand() || '— (asking the hub)') + '.') + '</tbody></table></div>' +
      (!V2.shop.SWITCHED && v.pricebook.numbering === 'v1' ? '' : '<div class="row" style="margin-top:8px"><button class="plain" data-act="adm-numbering">' + (v.pricebook.numbering === 'v1' ? 'Go back to V2-… numbers' : 'Use the shop\'s store-mm-dd-yy numbers') + '</button></div>') + '</div>';
    return h; }
  var pdSession = null, pdDoc = null;
  /* @print @settings @admin */
  function pdKit(v) { var e = admEmp(v); return V2.printdesign.kitFor(v, { window: window, document: document, can: function (r) { return admCan(v, r); }, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); }, go: function () { pdSession = null; render(); },
    printRaw: function (text) { if (printOn()) sendToPrinter({ text: text, rack: '', qr: '', store: Number(store()) || 1, copies: 1 }, false); window.__v1modal('<h2>🖨 Test print</h2><p class="muted">' + (printOn() ? 'Sent to the printer — this is what prints.' : 'Printing is off on this tablet (Settings) — this is what would print.') + '</p><pre style="white-space:pre;font:13px/1.35 ui-monospace,monospace;overflow:auto">' + esc(text) + '</pre><div class="row"><button onclick="__pdBack()">← Back to the layout</button><button class="plain" onclick="closeModal()">Close</button></div>'); },
    onSave: saveAs(function () { return e ? e.id : null; }) }); }
/* @price @settings @print — the office: the price list, bulk changes, extra charges, holidays (src/app/43-office-prices.js) */
  /* @print @settings @permission */
  window.printDesign = function (doc) { var v = views(); if (!admEmp(v) || !admCan(v, 'settings')) { toast('🔒 Print layouts are for someone allowed settings', true); return; } pdSession = pdKit(v); pdDoc = doc; pdSession.printDesign(doc); };
  /* @print @settings — from the on-screen test print back to the layout, the unsaved changes kept */
  window.__pdBack = function () { if (pdSession && pdDoc) pdSession.printDesignRender(pdDoc); else window.closeModal(); };
  ['pcSet', 'printSave', 'printCancel', 'printReset', 'printDocNow', 'printDesignRender'].forEach(function (fn) { window[fn] = function () { if (!pdSession) pdSession = pdKit(views()); if (fn === 'printDocNow' || fn === 'printDesignRender' || fn === 'printReset') pdDoc = arguments[0]; var r = pdSession[fn].apply(null, arguments); if (fn === 'printCancel') pdSession = null; return r; }; });
  /* @print @settings */
  window.S = function () { return pdSession ? pdSession.settings : {}; }; window.saveDB = function () { if (pdSession) pdSession.saveDB(); };
  /* @customer @render — a phone number as */
  function fmtPh(n) { var d = String(n || '').replace(/\D/g, '').slice(-10); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : d; }
  /* @admin @screen @permission — the Admin screen */
  function renderAdmin() {
    var v = views(), e = admEmp(v);
    if (!e) { adm.emp = null; main('<div class="card"><h2>Admin</h2><p>Prices, upcharges, stores, the shop rules and the staff. It opens with the PIN of someone allowed into Admin, and locks again when you leave it.</p><div class="row"><button class="go" data-act="adm-unlock">Open Admin with a PIN</button></div></div>'); return; }
    if (adm.sub === 'staff') adm.sub = 'payroll';
    var sub = ADM_SUBS.filter(function (s) { return s[0] === adm.sub; })[0] || ADM_SUBS[0];
    var h = '' +
      '<div class="card"><div class="row between"><h2 style="margin:0">Admin</h2><span class="muted">Open for <b>' + esc(e.name) + '</b> (' + roleLabel(e) + ') <button class="plain" data-act="adm-lock">Lock</button></span></div>' +
      '<div class="chips" style="margin-top:10px">' + ADM_SUBS.map(function (s) { return '<button class="chip' + (sub[0] === s[0] ? ' on' : '') + '" data-act="adm-sub" data-sub="' + s[0] + '">' + s[1] + (admSubOk(v, s) ? '' : ' 🔒') + '</button>'; }).join('') + '</div></div>';
    h += admFlags(v);
    if (!admSubOk(v, sub)) h += '<div class="card"><p class="warn">🔒 ' + esc(e.name) + ' (' + roleLabel(e) + ') may not change ' + sub[1].toLowerCase() + '. The owner can, or can allow it under Payroll & Staff.</p></div>';
    else h += sub[0] === 'refunds' ? admRefunds(v) : sub[0] === 'dash' ? admDash(v) : sub[0] === 'graphs' ? admGraphs(v) : sub[0] === 'loose' ? admLoose(v) : sub[0] === 'custs' ? admCusts(v) : sub[0] === 'inventory' ? '<div class="card v1rep">' + invKit(v).renderInventory() + '</div>' : sub[0] === 'supplies' ? '<div class="card v1rep">' + supKit(v).adminSupplies() + '</div>' : sub[0] === 'production' ? '<div class="card v1rep">' + prodKit(v).adminProduction() + '</div>' : sub[0] === 'checklist' ? admChecklistTab(v) : sub[0] === 'activity' ? admActivity(v) : sub[0] === 'devices' ? admDevices(v) : sub[0] === 'integ' ? admInteg(v) : sub[0] === 'printing' ? '<div class="card v1rep">' + pdKit(v).adminPrinting() + '</div>' : sub[0] === 'theft' ? admTheft(v) : sub[0] === 'hsl' ? '<div class="card v1rep">' + hslKit(v).adminHslLog() + '</div>' : sub[0] === 'reports' ? admReports(v) : sub[0] === 'payroll' ? admPayStaff(v) : sub[0] === 'prices' ? admPrices(v) : sub[0] === 'upcharges' ? admUps(v) : sub[0] === 'stores' ? admStores(v) : admDash(v);
    if (admSubOk(v, sub)) h += sub[0] === 'reports' ? admLabor(v) : '';
    main(h);
  }
  /* @admin @render — a Retire / Bring back button that needs a second tap to act */
  function armBtn(key, label, armedLabel) { return adm.arm === key ? '<button type="button" class="danger" data-act="adm-retire" data-key="' + esc(key) + '">' + armedLabel + '</button>' : '<button type="button" class="plain" data-act="adm-arm" data-key="' + esc(key) + '">' + label + '</button>'; }
  /* @price @admin @screen — Admin → Prices */
  function admPrices(v) {
    var pb = v.pricebook, ed = adm.edit && adm.edit.kind === 'item' ? adm.edit : null, h = '';
    if (ed) {
      var p = ed.id ? V2.pricebook.item(pb, ed.id) : { name: '', service: 'Dry Press', cat: '', cents: 0, pieces: 1, rack: 'phone', station: '' };
      var svc = pb.items.map(function (x) { return x.service; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort();
      h += '<div class="card"><h2>' + (ed.id ? 'Edit item' : 'Add item') + (p.retired ? ' <span class="pill voided">retired</span>' : '') + '</h2><form data-form="adm-item" data-id="' + esc(ed.id || '') + '" class="adm-form">' +
        '<label class="wide">Item name<input name="name" value="' + esc(p.name) + '" placeholder="e.g. Button up shirt" required></label>' +
        '<label>Service / group<input name="service" list="adm-svc" value="' + esc(p.service) + '"><datalist id="adm-svc">' + svc.map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist></label>' +
        '<label>Category<input name="cat" value="' + esc(p.cat || '') + '" placeholder="e.g. Top"></label>' +
        '<label>Price $<input name="price" type="number" step="0.01" value="' + (p.cents / 100) + '"></label>' +
        '<label>Default pieces<input name="pieces" type="number" value="' + p.pieces + '"></label>' +
        '<label>Rack rule<select name="rack">' + ['phone', 'abc', 'manual'].map(function (r) { return opt(r, r, p.rack); }).join('') + '</select></label>' +
        '<label>Pressing station<select name="station">' + ADM_STATIONS.map(function (s) { return opt(s[0], s[1], p.station || ''); }).join('') + '</select></label>' +
        '<label class="wide" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="askPrice"' + (p.askPrice ? ' checked' : '') + ' style="width:auto"> 📝 Describe &amp; price at Detail — the detailer types this piece\'s price and what it is (the price above is only where it starts)</label>' +
        '<label class="wide">⚠ Note for the detailer <span class="muted">(Detail shows it on this item — 200 letters at most)</span><input name="warn" maxlength="200" autocomplete="off" value="' + esc(p.warn || '') + '"></label>' +
        '<div class="row wide"><button class="go">Save</button>' + (ed.id ? armBtn('item:' + ed.id, p.retired ? 'Bring it back' : 'Retire it', p.retired ? 'Tap again to bring it back' : 'Tap again — it stops being offered, history keeps it') : '') + '<button type="button" class="plain" data-act="adm-cancel">Cancel</button></div></form></div>';
    }
    var nLive = pb.items.filter(function (x) { return !x.retired; }).length;
    h += '<div class="card"><div class="row between"><h2 style="margin:0">Price book · ' + nLive + ' items</h2><div class="row" style="gap:8px"><button class="plain" data-act="adm-bulk">↕ Bulk change</button><button class="plain" onclick="exportPriceListCSV()">⬇ CSV</button>' + (admIsOwner(v) ? '<button class="plain" data-act="adm-reprice" title="Copy the current Price Book prices onto open (not-picked-up) invoices — with a preview">🔄 Re-price open orders</button>' : '') + '<button class="go" data-act="adm-new" data-kind="item">Add item</button></div></div>' +
      '<input placeholder="Filter… (name, service or category)" style="margin-top:8px" value="' + esc(adm.pf || '') + '" oninput="admPf(this.value)"><div id="admptbl">' + admPriceRows(pb) + '</div>';
    return h + '</div>';
  }
  /* @price @admin @input */
  window.admPf = function (q) { adm.pf = String(q || ''); var el = document.getElementById('admptbl'); if (el) el.innerHTML = admPriceRows(views().pricebook); };
  /* @price @admin @render — the price book rows by service, then the retired items kept so past orders keep their names */
  function admPriceRows(pb) {
    var h = '', live = V2.pricetools.shown(pb.items.filter(function (x) { return !x.retired; }), adm.pf), old = V2.pricetools.shown(pb.items.filter(function (x) { return x.retired; }), adm.pf), groups = {};
    live.forEach(function (x) { (groups[x.service] = groups[x.service] || []).push(x); });
    if (!live.length && !old.length) h += '<p class="muted">Nothing matches “' + esc(adm.pf || '') + '”.</p>';
    Object.keys(groups).sort().forEach(function (g) {
      h += '<div class="group">' + esc(g) + '</div><table><tbody>' + groups[g].map(function (x) { return '<tr class="clickable" data-act="adm-edit" data-kind="item" data-id="' + esc(x.itemId) + '"><td>' + esc(x.name) + (x.cat ? ' <span class="muted">· ' + esc(x.cat) + '</span>' : '') + '</td><td class="num">' + money(x.cents) + '</td><td class="muted">' + x.pieces + ' pc · ' + esc(x.rack || '—') + (x.station ? ' · ' + esc(x.station) : '') + '</td></tr>'; }).join('') + '</tbody></table>';
    });
    if (old.length) h += '<div class="group">Retired · kept so past orders keep their names</div><table><tbody>' + old.map(function (x) { return '<tr class="clickable" data-act="adm-edit" data-kind="item" data-id="' + esc(x.itemId) + '"><td class="muted">' + esc(x.name) + ' · ' + esc(x.service) + '</td><td class="num muted">' + money(x.cents) + '</td></tr>'; }).join('') + '</tbody></table>';
    return h;
  }
  /* @price @admin */
  function bulkKitP(v) { return V2.pricetools.kitFor(v.pricebook, { pf: adm.pf || '', can: function (r) { return admCan(v, r); }, denyMsg: function () { toast('🔒 Needs the prices right', true); }, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, val: function (id) { var el = document.getElementById(id); return el ? String(el.value || '') : ''; }, toast: function () {} }); }
  var repriceSaid = '';
  /* @price @order @owner */
  function repriceKit(v) { return V2.pricetools.repriceFor(v, logFold('till'), { isWF: function (o, l) { return wfIsLine(v, o)(l); }, isOwner: function () { return admIsOwner(v); }, empName: function () { var e = admEmp(v); return e ? e.name : ''; },
    denyMsg: function () { toast('🔒 Only the owner re-prices open orders', true); }, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { repriceSaid = m; }, logEvent: function () {} }); }
  /* @price @order @owner */
  window.repriceOpenApply = function (includePaid) {
    var v = views(), e = admEmp(v); if (!e || !admIsOwner(v)) { toast('🔒 Only the owner re-prices open orders', true); window.closeModal(); return; }
    repriceSaid = ''; var ch = repriceKit(v).apply(!!includePaid), n = 0, skipped = 0;
    ch.forEach(function (c) {
      var o = orderById(v, c.orderId), rate = o ? taxRate(v, o.store) : null; if (!o || rate == null) { skipped++; return; }
      var d = V2.pricing.draftFromOrder(o); c.lines.forEach(function (x) { if (d.lines[x.i]) d.lines[x.i].baseCents = x.cents; });
      var pl = Object.assign({ orderId: o.id }, V2.pricing.repriceKeep(o, d, rate).payload); if (o.status === 'received') pl.atIntake = true;
      if (rec('order.detailed', o.id, pl, e.id)) n++; else skipped++;
    });
    toast(skipped ? '🔄 Re-priced ' + n + ' order(s) · ' + skipped + ' not changed (no tax rate for its store, or refused)' : (repriceSaid || '🔄 Re-priced ' + n + ' order(s)'), !!skipped); render(); syncNow();
  };
  /* @price @admin @permission */
  window.applyBulk = function () {
    var v = views(), e = admMay(v, 'prices', 'change prices'); if (!e) { window.closeModal(); return; }
    var moved = bulkKitP(v).apply(), n = 0; moved.forEach(function (p) { if (rec('pricebook.item.set', p.itemId, p, e.id)) n++; });
    toast(n ? 'Prices updated — ' + n + ' item' + (n === 1 ? '' : 's') : 'No price changed'); render(); syncNow();
  };
  /* @price @render — an upcharge's amount in words */
  function upAmount(u) { return u.basis === 'percent' ? (u.percent || 0) + '%' : u.basis === 'manual' ? 'typed each time' : money(u.cents) + (u.basis === 'stack' ? ' each' : ''); }
  /* @price @admin @screen — Admin → Upcharges */
  function admUps(v) {
    var pb = v.pricebook, ed = adm.edit && adm.edit.kind === 'up' ? adm.edit : null, h = '';
    if (ed) {
      var u = ed.id ? pb.upcharges.filter(function (x) { return x.upId === ed.id; })[0] : { name: '', level: 'item', basis: 'flat', cents: 0, press: 'any', follows: 'follows' };
      var amt = u.basis === 'percent' ? (u.percent || 0) : (u.cents || 0) / 100, fee = !!(ed.id && V2.pricing.isNewHslFee(u));
      h += '<div class="card"><h2>' + (ed.id ? 'Edit upcharge' : 'New upcharge') + (u.retired ? ' <span class="pill voided">retired</span>' : '') + '</h2>' + (fee ? '<p class="muted">The new-tag charge: once per garment, the first time its heat-seal tag is seen — a returning garment never pays it. Keep HSL and new in its name.' + (u.auto ? ' It can be changed, never retired.' : '') + '</p>' : u.auto ? '<p class="muted">This is the built-in new-item tag charge. It can be changed, never retired.</p>' : '') +
        '<form data-form="adm-up" data-id="' + esc(ed.id || '') + '" class="adm-form"><label class="wide">Name<input name="name" value="' + esc(u.name) + '" placeholder="e.g. Starch and hang dry" required></label>' +
        '<label>Applies to<select name="level">' + opt('item', 'Item (per piece)', u.level) + opt('order', 'Whole order', u.level) + '</select></label>' +
        '<label>Press station<select name="press">' + opt('any', 'Any (wet + dry)', u.press || 'any') + opt('wet', 'Wet press only', u.press) + opt('dry', 'Dry press only', u.press) + '</select></label>' +
        '<label>Charge type<select name="basis">' + [['flat', 'Flat $'], ['percent', 'Percent %'], ['stack', 'Stackable $'], ['manual', 'Manual (type each time)']].map(function (o) { return opt(o[0], o[1], u.basis); }).join('') + '</select></label>' +
        '<label>Amount<input name="amount" type="number" step="0.01" value="' + amt + '"></label>' +
        '<label>Most times on one piece <span class="muted">(stackable only — blank is 4)</span><input name="maxStack" type="number" min="1" max="20" step="1" value="' + (u.maxStack == null ? '' : u.maxStack) + '"></label>' +
        (fee ? '<p class="wide muted" style="margin:4px 0">🔁 Once per garment — it never follows a garment back.</p><input type="hidden" name="hasAuto" value="1"><label class="wide check"><input type="checkbox" name="auto"' + (u.auto ? ' checked' : '') + '> ⚡ Automatic on new tags — it goes on each new garment by itself; tap its chip at Detail to take it off (a tag already on the clothes). Ticking it turns off tags are free.</label>' :
        '<label class="wide check"><input type="checkbox" name="follows"' + (u.follows === 'follows' ? ' checked' : '') + '> Follows the garment (comes back on this tag automatically)</label>') +
        '<label class="wide check"><input type="checkbox" name="creaseOnly"' + (u.creaseOnly ? ' checked' : '') + '> Pants, overalls and jumpsuits only (crease-style garments)</label>' +
        '<div class="row wide"><button class="go">Save</button>' + (ed.id && !u.auto ? armBtn('up:' + ed.id, u.retired ? 'Bring it back' : 'Retire it', u.retired ? 'Tap again to bring it back' : 'Tap again — it stops being offered, orders keep it') : '') + '<button type="button" class="plain" data-act="adm-cancel">Cancel</button></div></form></div>';
    }
    var row = function (x) { return '<tr class="clickable" data-act="adm-edit" data-kind="up" data-id="' + esc(x.upId) + '"><td' + (x.retired ? ' class="muted"' : '') + '>' + esc(x.name) + (x.auto ? ' <span class="pill detailed">' + (V2.pricing.isNewHslFee(x) ? '⚡ automatic on new tags' : 'built-in') + '</span>' : '') + '</td><td class="num">' + upAmount(x) + '</td><td class="muted">' + (x.level === 'order' ? 'whole order' : 'per piece') + (x.press && x.press !== 'any' ? ' · ' + x.press + ' press' : '') + (x.follows === 'follows' ? ' · follows' : '') + '</td></tr>'; };
    var live = pb.upcharges.filter(function (x) { return !x.retired; }), old = pb.upcharges.filter(function (x) { return x.retired; });
    h += '<div class="card"><div class="row between"><h2 style="margin:0">Upcharges · ' + live.length + '</h2><button class="go" data-act="adm-new" data-kind="up">New upcharge</button></div><table><tbody>' + live.map(row).join('') + '</tbody></table>';
    if (old.length) h += '<div class="group">Retired · orders carrying them keep their name and amount</div><table><tbody>' + old.map(row).join('') + '</tbody></table>';
    return h + '</div>';
  }
  /* @settings @render @admin */
  function admHolidayHtml(pb) {
    var rows = V2.admin.holidayLines(pb), ids = Object.keys(pb.stores || {}).sort(function (a, b) { return Number(a) - Number(b); });
    return '<div class="wide" style="border-top:1px solid #dde3ea;padding-top:10px"><h3 style="margin:0 0 4px">🗓 Holiday schedule</h3><p class="muted" style="margin:0">Days the shop is closed, and the earliest due date for work dropped off before a holiday. The automatic promise date follows it — Quick, Detail now, Happy Bags and the route. A date typed in a promise box stays as typed (a closed day still moves to the next open day). On a closed day no reminder, ready or route text goes out: they wait for the next open day. The five holidays and the Friday after Thanksgiving are closed without a row here, unless you open one below.</p></div>' +
      (rows.length ? rows.map(function (r) { return '<label class="wide check"><input type="checkbox" name="holRemove" value="' + esc(r.key) + '"> ' + esc(r.text) + ' <span class="muted">— tick to remove</span></label>'; }).join('') : '<p class="wide muted" style="margin:0">Nothing on the schedule yet.</p>') +
      V2.shopform.openAnywayHtml(pb, isoDay(new Date())) +
      '<div class="wide"><b>Add a closed day</b></div>' +
      '<label>Closed on<input name="holClosedDate" type="date"></label>' +
      '<label>Name<input name="holClosedName" maxlength="60" autocomplete="off" placeholder="e.g. Thanksgiving weekend"></label>' +
      '<div class="wide"><b>Add a due date</b> <span class="muted">— work dropped off at these stores between two days is due no sooner than</span></div>' +
      '<div class="wide row" style="gap:14px;flex-wrap:wrap">' + ids.filter(function (k) { return !pb.stores[k].retired; }).map(function (k) { return '<label class="check"><input type="checkbox" name="holDueStores" value="' + esc(k) + '"> ' + esc(pb.stores[k].name || ('Store ' + k)) + '</label>'; }).join('') + '</div>' +
      '<label>Dropped off from<input name="holDueFrom" type="date"></label>' +
      '<label>through<input name="holDueTo" type="date"></label>' +
      '<label>Due no sooner than<input name="holDueDate" type="date"></label>' +
      '<label>Name<input name="holDueName" maxlength="60" autocomplete="off" placeholder="e.g. Thanksgiving"></label>' +
      '<label><input type="checkbox" name="holDueAlt" value="1"> ✂ Alterations only — the tailor\'s date: holds alterations tickets, never the rest</label>';
  }
/* @employee @payroll @settings — the office: stores, shop settings, refunds, staff pay (src/app/44-office-stores.js) */
  /* @store @tax @settings @screen — Admin → Stores & rules */
  function admStores(v) {
    var pb = v.pricebook, ed = adm.edit && adm.edit.kind === 'store' ? adm.edit : null, h = '', ids = Object.keys(pb.stores).sort(function (a, b) { return Number(a) - Number(b); });
    if (ed) {
      var s = ed.id ? pb.stores[ed.id] : { name: '', zip: '', taxRate: 0.095 };
      h += '<div class="card"><h2>' + (ed.id ? 'Edit store' : 'Add store') + (s.retired ? ' <span class="pill voided">closed for good</span>' : '') + '</h2><form data-form="adm-store" data-id="' + esc(ed.id || '') + '" class="adm-form">' +
        '<label class="wide">Name<input name="name" value="' + esc(s.name) + '" placeholder="e.g. Main Street" required></label>' +
        '<label class="wide">Street address <span class="muted">(the plant\'s is the Remit To on every statement)</span><input name="addr" value="' + esc(s.addr || '') + '" placeholder="e.g. 100 Main St"></label>' +
        '<label>ZIP<input name="zip" value="' + esc(s.zip || '') + '"></label>' +
        '<label>Sales tax %<input name="tax" type="number" step="0.01" value="' + (Math.round(s.taxRate * 1e6) / 1e4) + '"></label>' + V2.shopform.storeHtml(ed.id ? s : null, ids.map(function (k) { return pb.stores[k]; })) +
        '<div class="row wide"><button class="go">Save the store</button><button type="button" class="plain" data-act="adm-cancel">Cancel</button>' + (ed.id ? armBtn('store:' + ed.id, s.retired ? 'Bring this store back' : 'Close this store for good', s.retired ? 'Tap again to bring it back' : 'Tap again — no new work is taken there') : '') + '</div>' + (ed.id ? V2.shopform.closeWords(s) : '') + '</form>' +
        '<p class="muted">The printer paper (its width, copies and footer) is set on Admin → Printing.</p></div>';
    }
    h += '<div class="card"><div class="row between"><h2 style="margin:0">Stores and sales tax</h2><button class="go" data-act="adm-new" data-kind="store">Add store</button></div><table><tbody>' +
      ids.map(function (k) { var s = pb.stores[k]; return '<tr class="clickable" data-act="adm-edit" data-kind="store" data-id="' + esc(k) + '"><td>' + esc(s.name) + (s.retired ? ' <span class="pill voided">closed for good</span>' : '') + (s.parentStore != null && pb.stores[s.parentStore] ? ' <span class="muted">· prints at ' + esc(pb.stores[s.parentStore].name) + '</span>' : '') + '</td><td class="num">' + pct(s.taxRate) + '</td><td class="muted">' + esc(s.zip || '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    h += '<div class="card"><h2>Shop rules</h2><form data-form="adm-rules" class="adm-form">' +
      '<label>Garments per bag<input name="splitSize" type="number" value="' + (pb.splitSize || 5) + '"></label>' +
      '<label>Wash &amp; fold $ per pound<input name="washFold" type="number" step="0.01" value="' + ((pb.washFoldCents || 0) / 100) + '"></label>' +
      '<label>Hold an account after (days unpaid, 0 = never)<input name="acctHoldDays" type="number" value="' + (pb.acctHoldDays || 0) + '"></label>' +
      '<label>Bags rack by<select name="rackMode">' + opt('last2', 'Phone last-2', pb.rackMode || 'last2') + opt('abc', 'ABC by last name', pb.rackMode) + opt('manual', 'Manual', pb.rackMode) + '</select></label>' +
      '<label>Promise days<input name="promiseDays" type="number" min="0" value="' + (pb.promiseDays == null ? 7 : pb.promiseDays) + '"></label>' +
      '<label>Statement day (1-28)<input name="billingDay" type="number" min="1" max="28" value="' + (pb.billingDay || 1) + '"></label>' +
      '<label>📧 Sales-tax report goes to<input name="taxEmail" type="email" autocomplete="off" value="' + esc(pb.taxEmail || '') + '" placeholder="' + esc(pb.accountantEmail ? 'blank = ' + pb.accountantEmail : 'the accountant who files sales tax') + '"></label>' +
      '<label>🎒 The day\'s bags close at<input name="autoCloseTime" type="time" value="' + esc((pb.autoClose || {}).time || '21:00') + '"></label>' +
      '<label>Reminder days<input name="reminderDays" value="' + esc((pb.reminderDays || []).join(', ')) + '" placeholder="blank = 7, 14, 28, 60, 90"></label>' +
      '<label>Storage-fee days<input name="storageDays" value="' + esc((pb.storageDays || []).join(', ')) + '" placeholder="blank = 60, 90"></label>' +
      '<label>Storage fee %<input name="storagePct" type="number" value="' + (pb.storagePct == null ? 10 : pb.storagePct) + '"></label>' +
      '<label>W&amp;F one-load flat $<input name="washFoldLoad" type="number" step="0.5" value="' + (pb.washFoldLoadCents == null ? 30 : pb.washFoldLoadCents / 100) + '"></label>' +
      '<label>Free spotting seconds<input name="stainSeconds" type="number" value="' + (pb.stainSeconds == null ? 60 : pb.stainSeconds) + '"></label>' +
      V2.shopform.rulesHtml(pb) +
      admHolidayHtml(pb) +
      '<div class="row wide"><button class="go">Save the rules</button></div></form></div>' +
      '<div class="card"><h2>Preference lists <span class="muted" style="font-size:13px;font-weight:400">(comma-separated — the customer form offers these; an emptied box goes back to the standard list)</span></h2><form data-form="adm-lists" class="adm-form">' + ['starch', 'pants', 'spotting'].map(function (k) { return '<label class="wide">' + k.charAt(0).toUpperCase() + k.slice(1) + ' options<input name="' + k + '" value="' + esc(((pb.prefLists && pb.prefLists[k]) || V2.prefs[k.toUpperCase()] || []).join(', ')) + '"></label>'; }).join('') +
      deListFields(pb) + '<div class="row wide"><button class="go">Save lists</button></div></form></div>' +
      ssAdminHtml(v) +
      (admEmp(v) && admEmp(v).role === 'owner' ? '<div class="card"><h2>💾 Export my data <span class="muted" style="font-size:13px;font-weight:400">(own it, move it)</span></h2><p class="muted">Files land in this device\'s Downloads. The full backup is every record the system holds, in one restorable file; the spreadsheets open in Excel, in the columns the shop\'s exports have always had. Each export is written on the activity log.</p><div class="row" style="flex-wrap:wrap"><button class="go" data-act="adm-export" data-kind="facts">⬇ Full backup (everything)</button>' + ['customers', 'orders', 'items', 'payments', 'ledger'].map(function (k) { return '<button class="plain" data-act="adm-export" data-kind="' + k + '">⬇ ' + ({ customers: 'Customers', orders: 'Orders', items: 'Order items', payments: 'Payments', ledger: 'A/R ledger' })[k] + '</button>'; }).join('') + '</div></div>' : '<div class="card"><p class="muted">🔒 Exports are owner-only.</p></div>');
    return h;
  }
  /* @settings @sms @card */
  function ssKit(v) { var me = admEmp(v); return V2.shopsettings.kitFor(v.pricebook, { can: function (r) { return admCan(v, r); }, denyMsg: function () { toast('🔒 Not allowed — this needs the settings right', true); },
    askText: function (o, cb) { askBox({ title: o.title, message: o.message, label: o.label, value: o.value, numeric: o.numeric, ok: o.ok || 'OK' }, cb); }, toast: function (m) { toast(m, /^⚠/.test(m)); }, document: document,
    val: function (id) { var e = document.getElementById(id); return e ? e.value : ''; }, go: function () { render(); },
    smsSend: function (to, body, kind, cid) { return new Promise(function (res) { textOut(kind || 'test', cid || null, { sent: true, to: String(to).replace(/[^0-9]/g, '').slice(-10), body: String(body).slice(0, 1000) }, [], function (st, why) { res(st === 'sent' || st === 'queued' ? { ok: true } : { ok: false, error: why || st }); }); }); },
    save: function (p) { if (rec('pricebook.settings.set', 'settings', p, me ? me.id : null)) syncNow(); } }); }
  /* @settings @render */
  function ssAdminHtml(v) { var k = ssKit(v);
    return '<div class="card v1rep">' + k.supportLinkHTML() + '</div><div class="card v1rep">' + k.smsSettingsHTML() + '<p class="muted" style="margin-top:8px">Texting itself is the hub\'s switch (Admin → Integrations): while the owner has it off, nothing is sent, whatever is ticked here. Uncollected reminders go out by themselves once a day, on the "Reminder days" above. With that box unticked no reminder goes out, but the storage fee is still added on its own days. To stop the fee, put 0 in "Storage fee %".</p></div>' + V2.textwords.formHtml(v.pricebook, !!(adm.edit && adm.edit.kind === 'textwords'))   +
      '<div class="card v1rep"><h3 style="margin-top:0">💳 Card fee</h3>' + k.cardFeeHTML() + '</div>'; }
  ['saveSmsSettings', 'smsTest', 'saveCardSettings', 'setSupportUrl'].forEach(function (fn) { window[fn] = function () { var k = ssKit(views()); return k[fn].apply(null, arguments); }; });
  /* @refund @admin @report */
  function alKit(v) { var me = admEmp(v); return V2.adminlists.kitFor(withAll(v), S.log.all(), {     can: function (r) { return admCan(v, r); }, denyMsg: function () { toast('🔒 Not allowed for ' + roleLabel(me) + ' — ask a manager or owner', true); }, empName: function () { return me ? me.name : ''; }, document: document,
    logEvent: function (type) { if (type === 'Customer export' && me && rec('audit.export', 'customers', { kind: 'customers', rows: v.customers.length, by: String(me.name).slice(0, 80) }, me.id)) syncNow(); } }); }
  /* @refund @admin @screen — Admin → Refunds */
  function admRefunds(v) { return '<div class="card v1rep">' + alKit(v).adminRefundReq() + '</div>'; }
  /* @refund @owner — a refund request approved with the owner's PIN, as on Home */
  window.refundReqApproveAsk = function (reqId) { var oid = alKit(views()).orderOfReq(reqId); if (oid) queueAct('q-rok', oid); };
  /* @refund @owner — a refund request declined with the owner's PIN, as on Home */
  window.refundReqDecline = function (reqId) { var oid = alKit(views()).orderOfReq(reqId); if (oid) queueAct('q-rno', oid); };
  /* @price @admin @permission */
  window.exportPriceListCSV = function () { var v = views(); if (!admCan(v, 'prices')) { toast('🔒 The price book needs the prices right', true); return; } alKit(v).exportPriceListCSV(); };
  /* @customer @admin @audit */
  window.exportCustomersCSV = function () { alKit(views()).exportCustomersCSV(); };
  /* @detail @settings @render — the Detail colors and patterns lists on Stores & rules */
  function deListFields(pb) { var L = V2.detailedit.lists(pb); return '<label class="wide">Detail colors<input name="colors" value="' + esc(L.colors.join(', ')) + '"></label><label class="wide">Detail patterns<input name="patterns" value="' + esc(L.patterns.join(', ')) + '"></label>'; }
  /* @employee @permission @admin @screen — Admin → Staff */
  /* @admin @screen @payroll @employee */
  function admPayStaff(v) {
    var st = admCan(v, 'employees');
    return (st ? admStaffForm(v) : '') + (admCan(v, 'payroll') ? admFixQueue(v) : '') + (admCan(v, 'reports') ? admPayroll(v) : '') + admPayMore(v)   + (st ? admStaffList(v) : '');
  }
  /* @admin @payroll @employee @render */
  function admPayMore(v) {
    return (admIsOwner(v) ? V2.paydesk.rulesCard((v.pricebook && v.pricebook.payRules) || null, !!(adm.edit && adm.edit.kind === 'payrules'), isoDay(new Date())) + V2.paydesk.yearCard(v.pricebook, !!(adm.edit && adm.edit.kind === 'payyear'), isoDay(new Date()))   : '') +
      (admCan(v, 'employees') ? V2.paydesk.offCard(logFold('timeoff').list, { nameOf: function (id) { return empName(v, id); } }) : '');
  }
  /* @payroll @timeclock */
  function shiftById(v, sid) { var pf = logFold('punches'), x = V2.payroll.v1Timeclock(pf, v.clock).filter(function (e) { return e.id === sid; })[0]; if (!x) return null; x.v1 = pf.rowById.has(x.id); return x; }
  /* @payroll @timeclock @render */
  function admFixQueue(v) {
    return V2.myhours.queueHTML(logFold('timefix').list.filter(function (f) { return f.status === 'pending'; }), { nameOf: function (id) { return empName(v, id); }, shiftNow: function (sid) { return shiftById(v, sid); } });
  }
  /* @payroll @timeclock @permission */
  function admFixDecide(v, id, fxOk) {
    var o = arguments[3] || {};
    var fx = logFold('timefix').byId.get(id); if (!fx || fx.status !== 'pending') { render(); return; }
    if (!admCan(v, 'payroll')) { toast('🔒 Deciding a time fix needs someone allowed payroll', true); return; }
    var fxs = fx.shiftId ? shiftById(v, fx.shiftId) : null;
    if (fxOk && fx.shiftId && (!fxs || fxs.voided)) { toast('That shift is no longer on file — deny the ask, or set the time by hand under Time entries', true); return; }
    var moved = !!o.in && (o.in !== fx.in || o.out !== fx.out), note = (moved ? 'saved as ' + V2.myhours.shiftLine(o.in, o.out) : '') + (o.note ? (moved ? ' — ' : '') + o.note : ''); if (moved) fx = Object.assign({}, fx, { in: o.in, out: o.out });
    if (fxOk) { var fxBad = V2.payroll.clockEditCheck(fx.in, fx.out, Date.now()); if (fxBad) { toast(fxBad, true); return; } }
    pinAsk({ title: (fxOk ? 'Approve the time fix — ' : 'Deny the time fix — ') + empName(v, fx.empId), sub: fxOk ? (fxs ? V2.payroll.shiftWords(fxs.in, fxs.out) + '  ⇒  ' : 'Add ') + V2.payroll.shiftWords(fx.in, fx.out) + (o.note ? '. They see: ' + o.note : '') : 'Their time stays as it is. They see it was denied in the Employee Hub' + (note ? ': ' + note : '.'),
      ok: fxOk ? 'Approve and fix it' : 'Deny it', need: 'payroll', gate: 'time fix', go: function (pe) {
        if (fxOk && !ppWrite(fxs ? 'edit' : 'add', fx.empId, fxs, fx.in, fx.out, pe)) return;
        if (rec('timefix.decided', fx.id, Object.assign({ id: fx.id, status: fxOk ? 'approved' : 'denied', by: String(pe.name || '—').slice(0, 80) }, note ? { note: note.slice(0, 300) } : {}), pe.id)) { if (o.in) window.closeModal(); if (!fxOk) toast('Denied — their time stays as it is'); render(); syncNow(); } } });
  }
  /* @employee @admin @render — the Add / Edit employee form, when one is open */
  function admStaffForm(v) {
    var sf = v.staff, ed = adm.edit && adm.edit.kind === 'emp' ? adm.edit : null, h = '', abil = V2.staff.ABILITIES;
    if (ed) {
      var e = ed.id ? V2.employees.emp(sf, ed.id) : { name: '', role: 'staff', active: true, perms: {} };
      h += '<div class="card"><h2>' + (ed.id ? 'Edit employee' : 'Add employee') + '</h2><form data-form="adm-emp" data-id="' + esc(ed.id || '') + '" class="adm-form">' +
        '<label class="wide">Name<input name="name" value="' + esc(e.name) + '" placeholder="Full name" required></label>' +
        '<label>Role<select name="role">' + opt('staff', 'Staff — counter only', e.role) + opt('manager', 'Manager — + drawer, voids, discounts, reports', e.role) + opt('owner', 'Owner — full access', e.role) + '</select></label>' +
        '<label>' + (ed.id ? 'New PIN (blank keeps their PIN)' : 'PIN (4+ digits, used to sign in)') + '<input name="pin" type="password" inputmode="numeric" autocomplete="new-password"' + (ed.id ? '' : ' required') + '></label>' +
        '<label>Hourly pay rate ($) <span class="muted">for payroll</span><input name="rate" type="number" min="0" max="1000" step="0.01" value="' + (e.rate ? e.rate : '') + '" placeholder="e.g. 15.50"></label>' + V2.paydesk.rateBox(e, isoDay(new Date()))   +
        '<label>Department / store<input name="dept" value="' + esc(e.dept || '') + '" placeholder="' + esc(V2.stores.counterNames(' / ')) + ' / Both"></label>' +
        '<label>Annual vacation hours <span class="muted">resets 1/1' + (V2.payroll.vacPaidIn(v.pricebook && v.pricebook.vacPaid, new Date().getFullYear()) ? '; left on 12/16 is paid as overtime' : '') + '</span><input name="vacAnnual" type="number" min="0" step="any" value="' + (e.vacAnnual ? e.vacAnnual : '') + '" placeholder="e.g. 40"></label>' +
        '<label>Language / Idioma<select name="lang">' + opt('', 'English', e.lang || '') + opt('es', 'Español', e.lang || '') + '</select></label>' + admMainStorePick(v, e) +
        '<label class="wide check"><input type="checkbox" name="printSlip"' + (e.printSlip ? ' checked' : '') + '> Print their time slip every time they clock out</label>' +
        (ed.id ? '<label class="wide check"><input type="checkbox" name="active"' + (e.active !== false ? ' checked' : '') + '> Active — allowed to sign in (unticked, their PIN stops working; they stay on file)</label>' : '') +
        '<div class="wide"><div class="group">Just for this person <span class="muted">(Default = use the role)</span></div><div class="adm-perms">' +
        abil.map(function (a) { var cur = e.perms && e.perms[a[0]] === true ? 'allow' : e.perms && e.perms[a[0]] === false ? 'block' : ''; return '<label>' + esc(a[1]) + '<select name="perm_' + a[0] + '">' + opt('', 'Default', cur) + opt('allow', '✓ Allow', cur) + opt('block', '✕ Block', cur) + '</select></label>'; }).join('') + '</div></div>' +
        '<div class="row wide"><button class="go">Save</button><button type="button" class="plain" data-act="adm-cancel">Cancel</button></div></form>' +
        '<p class="muted">A change of pay rate or vacation hours is a payroll edit: it asks for a fresh PIN from someone allowed payroll.' + (admIsOwner(v) ? ' A main store picked or changed asks for an owner PIN.' : '') + '</p></div>';
    }
    return h;
  }
  /* @employee @store @admin @render */
  function admMainStorePick(v, e) {
    var bk = (v.pricebook && v.pricebook.stores) || {}, log = (e && (e.mainStoreLog || (e.mainStore ? [{ store: e.mainStore }] : []))) || [], cur = log.length ? String((log[log.length - 1] && log[log.length - 1].store) || '') : '';
    if (!admIsOwner(v)) return '<div class="wide">Main store: <b>' + (cur ? esc(storeName(cur)) : 'not set') + '</b> <span class="muted">— an owner sets it</span></div>';
    return '<label class="wide">Main store <span class="muted">(labor by store) — their phone shifts, shifts added by hand, and their holiday, vacation and payout hours are filed here (a station with a home, a store in its name, or a name saying assembly or plant files its own). Set it when they start: it files every day of theirs. A later change counts from that day on: the shifts before it keep their store, and the holiday, vacation and payout hours of the pay period it falls in go to the new one.</span>' +
      laborStoreSel(v, 'mainStore', cur, !cur ? ['', 'Not set'] : Object.prototype.hasOwnProperty.call(bk, cur) ? null : [cur, storeName(cur)]) + '</label>';
  }
/* @permission @employee — the office: the staff list, rights, and what its buttons do (src/app/45-office-staff.js) */
  /* @employee @admin @render — the staff list */
  function admStaffList(v) {
    var sf = v.staff, h = '', abil = V2.staff.ABILITIES;
    var list = sf.employees.slice().sort(function (a, b) { return (a.active === false) - (b.active === false) || String(a.name).localeCompare(String(b.name)); });
    h += '<div class="card"><div class="row between"><h2 style="margin:0">Staff · ' + list.filter(function (x) { return x.active !== false; }).length + ' active</h2><button class="go" data-act="adm-new" data-kind="emp">Add employee</button></div><table><tbody>' +
      list.map(function (x) { var n = Object.keys(x.perms || {}).length; return '<tr class="clickable" data-act="adm-edit" data-kind="emp" data-id="' + esc(x.id) + '"><td' + (x.active === false ? ' class="muted"' : '') + '>' + esc(x.name) + '</td><td>' + roleLabel(x) + '</td><td class="muted">' + (x.active === false ? 'disabled' : V2.staff.hasPin(x) ? 'PIN set' : '<span class="warn">no PIN</span>') + (n ? ' · ' + n + ' personal ' + (n === 1 ? 'setting' : 'settings') : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    h += '<div class="card"><h2>Role permissions</h2><p class="muted">What every Manager and every Staff member can do. The owner always has full access; one person can be set apart under their edit screen.</p>' +
      ['manager', 'staff'].map(function (role) { var have = V2.staff.rolePerms(sf.rolePerms, role); return '<div class="group">' + role.charAt(0).toUpperCase() + role.slice(1) + '</div><div class="chips">' + abil.filter(function (a) { return a[0] !== 'reset' || admIsOwner(v);   }).map(function (a) { var on = have.indexOf(a[0]) >= 0; return '<button class="chip' + (on ? ' on' : '') + '" data-act="adm-role" data-role="' + role + '" data-ab="' + a[0] + '" aria-pressed="' + on + '">' + (on ? '✓ ' : '') + esc(a[1]) + '</button>'; }).join('') + '</div>'; }).join('') + '</div>';
    return h;
  }
  /* @admin @permission @log — whether the Admin person may do this */
  function admMay(v, need, gate) {
    var e = admEmp(v); if (!e) { admLock(); render(); return null; }
    if (V2.staff.can(e, need, v.staff.rolePerms)) return e;
    rec('staff.refused', 'refused', { gate: ('admin: ' + gate).slice(0, 120), why: 'not-allowed', empId: e.id }, e.id); toast('🔒 Not allowed for ' + roleLabel(e) + ' — ask the owner', true); return null;
  }
  /* @admin — an Admin edit finished */
  function admDone(msg) { adm.edit = null; adm.arm = null; toast(msg); render(); syncNow(); }
  /* @admin @permission — Admin's buttons */
  function admAct(act, b) {
    var v = views();
    if (act === 'adm-hol' || act === 'adm-hol-auto') { admHol(v, act, b.dataset.id, Number(b.dataset.ref)); return; }
    if (act === 'adm-off') { var ofT = b.dataset.id ? logFold('timeoff').byId.get(b.dataset.id) : null; if (!admCan(v, 'employees') || (b.dataset.id && !ofT)) { render(); return; }
      window.__v1modal(V2.paydesk.offBox(ofT, v.staff.employees.filter(function (x) { return x.active !== false; }).sort(function (x, y) { return String(x.name).localeCompare(String(y.name)); }), function (id) { return empName(v, id); }, isoDay(new Date()))); return; }
    if (act === 'adm-fixas') { var fa = logFold('timefix').byId.get(b.dataset.id); if (!fa || fa.status !== 'pending') { render(); return; } window.__v1modal(V2.paydesk.fixBox(fa, empName(v, fa.empId), V2.myhours.boxTime)); return; }
    if (act === 'adm-ppback') { admBack(v, adm.ppEmp, b.dataset.id); return; }
    if (act === 'adm-take') { admTake.month = String(b.dataset.m || ''); admTake.err = ''; render(); return; }
    if (act === 'adm-take-load') { admTakeLoad(String(b.dataset.m || ''), String(b.dataset.to || ''), String(b.dataset.pm || ''), String(b.dataset.pto || '')); return; }
    if (act === 'adm-unlock') { pinAsk({ title: 'Open Admin', sub: 'Prices, stores and staff. It locks again when you leave it.', ok: 'Open Admin', need: 'admin', gate: 'admin', go: function admGo(emp) { if (tileGate('admin', emp, function () { leaveTab('admin'); tab = 'admin'; admGo(emp); })) return; adm.emp = emp.id; adm.edit = null; render(); } }); return; }
    if (act === 'adm-lock') { admLock(); render(); return; }
    if (act === 'adm-actcsv') { admActCsv(v); return; }
    if (act === 'adm-actreset') { admA = { fe: '', fw: '', ft: '', fd1: '', fd2: '', q: '', v1: false }; actFcat = ''; render(); return; }
    if (act === 'adm-flag-clock') { leaveTab('clock'); tab = 'clock'; render(); return; }
    if (act === 'adm-flag-home') { leaveTab('home'); tab = 'home'; render(); return; }
    if (act === 'adm-flag-pnp') { pnpKit(views()).list(); return; }
    if (act === 'adm-flag-owed') { leaveTab('owed'); tab = 'owed'; render(); return; }
    if (act === 'adm-longout') {
      var le = admEmp(v), lid = b.dataset.id, lon = openShifts(v)[lid], lat = Date.now(); if (!le || le.role !== 'owner' || !lon) { render(); return; }
      if ((V2.employees.emp(v.staff, lid) || {}).active === false) { toast('Their PIN is switched off, so nobody knows when they left. Set the time under Payroll → Time entries.', true); render(); return; }
      var okL = lon.v2 ? rec('clock.out', lid, { empId: lid, at: lat, shiftId: lon.v2 }, le.id) : (function () { var r1 = logFold('punches').rowById.get(lon.v1), done = Object.assign({}, r1, { out: lat, edited: true, editBy: String(le.name).slice(0, 80), editAt: lat }); delete done.src; return rec('punch.row', lon.v1, done, le.id); })();
      if (okL) toast('Clocked out — review the time on Payroll'); render(); return;
    }
    if (act === 'adm-export') {
      var xe = admEmp(v), xk = b.dataset.kind; if (!xe || xe.role !== 'owner') { toast('🔒 Exports are owner-only', true); return; }
      var dl = function (name, text, mime) { try { var bl = new Blob([text], { type: mime || 'text/plain;charset=utf-8' }), a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e2) {} }, 1500); } catch (e3) { toast('Could not make the file', true); } };
      if (xk === 'facts') { var all = S.log.all(); dl(V2.stores.slug + '-v2-facts-' + V2.exports.kitFor(v, logFold('till'), {})._expStamp() + '.json', JSON.stringify({ station: S.id, exportedAt: Date.now(), facts: all }), 'application/json'); rec('audit.export', 'facts', { kind: 'facts', rows: all.length, by: String(xe.name).slice(0, 80) }, xe.id); toast('⬇ Full backup downloaded'); return; }
      V2.exports.kitFor(withAll(v), logFold('till'), { isOwner: function () { return true; }, empName: function () { return xe.name; }, toast: function (m) { toast(m); }, dlBlob: dl,
        logEvent: function () { rec('audit.export', xk, { kind: xk, by: String(xe.name).slice(0, 80) }, xe.id); syncNow(); } }).exportCSV(xk);
      return;
    }
    if (act === 'adm-status') { loadHubStatus(true); return; }
    if (act === 'adm-cutoff') { cutOffAsk(b.dataset.id); return; }
    if (act === 'adm-switch') { switchAsk(b.dataset.id, !b.dataset.on); return; }
    if (act === 'adm-cardholds') { cardHolds.msg = ''; loadCardHolds(true); return; }
    if (act === 'adm-cardlook') { admCardLook(b.dataset.key); return; }
    if (act === 'adm-cardrec') { window.collectionResolve(b.dataset.id); return; }
    if (act === 'adm-cardset') { var ce = admEmp(v); if (!ce || (ce.role !== 'owner' && ce.role !== 'manager')) { toast('🔒 The owner or a manager settles a card charge', true); return; } admCardSettle(b.dataset.key, b.dataset.verdict); return; }
    if (act === 'adm-alert-allseen') { var aa = admEmp(v); if (!aa || aa.role !== 'owner') { toast('🔒 Owners only', true); return; }
      var openKeys = ((hubStat.data && hubStat.data.alerts && hubStat.data.alerts.list) || []).filter(function (r) { return !r.seen; }).map(function (r) { return r.key; });
      if (!openKeys.length) { toast('No open alerts'); return; }
      var seenOne = function (i, okN) { if (i >= openKeys.length) { toast('✓ ' + okN + ' of ' + openKeys.length + ' alert(s) marked seen', okN < openKeys.length); loadHubStatus(true); return; }
        fetch('/v2/alerts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, op: 'seen', key: String(openKeys[i]), by: String(aa.name || '').slice(0, 60) }) }).then(function (r) { return r.json(); })
          .then(function (j) { seenOne(i + 1, okN + (j && j.ok ? 1 : 0)); }, function () { seenOne(i + 1, okN); }); };
      seenOne(0, 0); return; }
    if (act === 'adm-alert-seen') { var ae = admEmp(v); if (!ae || ae.role !== 'owner') { toast('🔒 Owners only', true); return; }
      fetch('/v2/alerts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, op: 'seen', key: String(b.dataset.key || ''), by: String(ae.name || '').slice(0, 60) }) }).then(function (r) { return r.json(); }).then(function (j) { if (!(j && j.ok)) toast('The hub did not take it: ' + ((j && (j.refused || j.error)) || 'no answer'), true); loadHubStatus(true); }, function () { toast('The hub did not answer', true); }); return; }
    if (act === 'adm-mailcheck') { var me3 = admEmp(v); if (!me3 || me3.role !== 'owner') { toast('🔒 Owners only', true); return; } admMailCheck(); return; }
    if (act === 'adm-qbcheck' || act === 'adm-qbconnect') { var me4 = admEmp(v); if (!me4 || me4.role !== 'owner') { toast('🔒 Owners only', true); return; } admQbCheck(act === 'adm-qbconnect', me4.id); return; }
    if (act === 'adm-numbering') {
      var ne = admEmp(v); if (!ne || ne.role !== 'owner') { toast('🔒 Owners only', true); return; }
      var toV1 = v.pricebook.numbering !== 'v1';
      if (!window.confirm(toV1 ? 'Use the shop\'s store-mm-dd-yy order numbers from now on?\n\nOnly while no other system is taking orders — otherwise two systems could hand out the same number.' : 'Go back to V2-… numbers?\n\nOnly for a flip-back, when the old system is taking orders again.')) return;
      if (rec('pricebook.settings.set', 'settings', { numbering: toV1 ? 'v1' : 'v2' }, ne.id)) toast(toV1 ? '🔢 New orders now take the shop\'s store-mm-dd-yy numbers' : '🔢 New orders take V2-… numbers');
      render(); syncNow(); return;
    }
    if (act === 'adm-copen') { window.customerCard(b.dataset.id); return; }
    if (act === 'adm-prop-ok' || act === 'adm-prop-all') {
      var pe = admEmp(v); if (!pe || pe.role !== 'owner') { toast('🔒 Only the owner approves suggested store credit', true); return; }
      var pOpen = creditProposalsOpen(v), pIds = act === 'adm-prop-all' ? pOpen.map(function (x) { return x.id; }) : [String(b.dataset.id || '')], pList = pOpen.filter(function (x) { return pIds.indexOf(x.id) >= 0; });
      if (!pList.length) { toast('Nothing waiting — it was already decided', true); render(); return; }
      var pTot = pList.reduce(function (s, x) { return s + x.cents; }, 0);
      if (!window.confirm('Give ' + pList.length + ' store credit' + (pList.length === 1 ? '' : 's') + ', ' + money(pTot) + ' in all, under your name (' + pe.name + ')?\n\nEach keeps its reason; it comes off what they owe at pickup.')) return;
      var pDone = creditProposalsApprove(v, pe, pList.map(function (x) { return x.id; }));
      toast(pDone.n === pList.length ? '🎟 ' + pDone.n + ' store credit' + (pDone.n === 1 ? '' : 's') + ' given — ' + money(pDone.cents) : '⚠ ' + pDone.n + ' of ' + pList.length + ' given — the rest were refused (see the red line)', pDone.n !== pList.length);
      render(); syncNow(); return;
    }
    if (act === 'adm-prop-no') {
      var de = admEmp(v), dId = String(b.dataset.id || ''), dx = creditProposalsOpen(v).filter(function (x) { return x.id === dId; })[0];
      if (!de || de.role !== 'owner') { toast('🔒 Only the owner declines suggested store credit', true); return; }
      if (!dx) { toast('Nothing waiting — it was already decided', true); render(); return; }
      if (dx.cpOrder && !dx.copy) { toast('✗ Not declined: the card took this ' + money(dx.cents) + ' more than it can pay for now (CardPointe order ' + dx.cpOrder + ') — it is owed back to the customer as store credit, so declining it would keep their money. ✓ Approve gives it to them as store credit.', true); return; }
      askBox({ title: '✗ Decline ' + money(dx.cents) + ' store credit', message: 'Nothing is given. Activity keeps that you declined it.', label: 'Why (optional)', value: '', required: false, ok: 'Decline' }, function (said) {
        var why = String(said || '').trim().split(/\s+/).join(' ').slice(0, 200), pl = { proposalId: dx.id }; if (why) pl.reason = why;
        if (!creditProposalsOpen(views()).some(function (x) { return x.id === dx.id; })) { toast('It was already decided', true); render(); return; }
        if (rec('credit.declined', dx.custId, pl, de.id)) toast('✗ Declined — nothing given'); render(); syncNow(); });
      return;
    }
    if (act === 'adm-credit') {
      var ce = admEmp(v), cid = b.dataset.id, cc = v.customers.filter(function (x) { return x.id === cid; })[0], have = ((v.money.customers || {})[cid] || {}).credit || 0; if (!ce || ce.role !== 'owner' || !cc) { toast('🔒 Store credit is owner-only', true); return; }
      askBox({ title: '🎟 Store credit — ' + admCustName(cc), message: 'Now ' + money(have) + '. Applied automatically at pickup toward what they owe. This is the only place to change it (owner-only, logged).', label: 'Set store credit $', value: (have / 100).toFixed(2), numeric: true, ok: 'Save' }, function (val) {
        var nv = Math.max(0, Math.round((Number(val) || 0) * 100)), vv = views(), h2 = ((vv.money.customers || {})[cid] || {}).credit || 0;
        if (nv === h2) { toast('No change'); return; }
        askBox({ title: '🎟 Why? — ' + admCustName(cc), message: (nv > h2 ? 'Adding ' + money(nv - h2) : 'Taking away ' + money(h2 - nv)) + '. The pickup screen shows these words to whoever hands back their clothes, so they can tell the customer why the credit is there.', label: 'Why (the counter reads this to the customer)', value: '', required: nv > h2, ok: 'Save' }, function (said) {
          var w = String(said || '').trim().split(/\s+/).join(' '), why = (w || ('Store credit set by ' + ce.name + ': ' + money(h2) + ' → ' + money(nv))).slice(0, 200);
          var h3 = ((views().money.customers || {})[cid] || {}).credit || 0; if (h3 !== h2) { toast('Their store credit changed while you typed — open 🎟 again', true); render(); return; }
          if (nv > h2 ? rec('credit.issued', cid, { custId: cid, cents: nv - h2, reason: why }, ce.id) : rec('credit.removed', cid, { custId: cid, cents: h2 - nv, reason: why }, ce.id)) toast('🎟 Store credit set to ' + money(nv));
          render(); syncNow(); });
      });
      return;
    }
    if (act === 'adm-merge') { admC.dupe = b.dataset.id; admC.keep = null; admC.mq = ''; render(); window.scrollTo(0, 0); return; }
    if (act === 'adm-mkeep') { admC.keep = b.dataset.id; render(); return; }
    if (act === 'adm-mback') { admC.keep = null; render(); return; }
    if (act === 'adm-mcancel') { admC.dupe = null; admC.keep = null; render(); return; }
    if (act === 'adm-mdo') {
      var dId = admC.dupe, kId = admC.keep, pre = V2.custadmin.mergePlan(Object.assign({}, withAll(v), { collections: logFold('collections') }), dId, kId, {}); if (pre.refused) { toast(pre.refused, true); return; }
      pinAsk({ title: '🔀 Merge — owner PIN', sub: pre.moved + ' order(s) and the money move to the kept customer.', ok: '🔀 Merge', ownerOnly: true, ownerMsg: 'Merging customers is owner-only', gate: 'owner gate — MERGE customer',
        go: function (owner, v2) { var pl = V2.custadmin.mergePlan(Object.assign({}, withAll(v2), { collections: logFold('collections') }), dId, kId, { by: owner.name }); if (pl.refused) { toast(pl.refused, true); return; }
          var ok = pl.facts.every(function (f) { return rec(f.type, f.key, f.payload, owner.id); }); admC.dupe = null; admC.keep = null; if (ok) toast('🔀 Merged — ' + pl.moved + ' order' + (pl.moved === 1 ? '' : 's') + ' moved'); render(); } });
      return;
    }
    if (act === 'adm-cold') { admC.old = !admC.old; render(); return; }
    if (act === 'adm-cback') { var bid = b.dataset.id, bpl = V2.custadmin.backPlan(v, bid, {}); if (bpl.refused) { toast(bpl.refused, true); return; }
      pinAsk({ title: 'Bring back ' + bpl.name + '?', sub: 'They can be found and rung up again. If they were on the route, put them back on it by hand.', ok: 'Bring back', ownerOnly: true, ownerMsg: 'Bringing a customer back is owner-only', gate: 'owner gate — BRING BACK customer',
        go: function (owner, v2) { var bp = V2.custadmin.backPlan(v2, bid, { by: owner.name }); if (bp.refused) { toast(bp.refused, true); return; } if (bp.facts.every(function (f) { return rec(f.type, f.key, f.payload, owner.id); })) toast('↩ ' + bp.name + ' is back'); render(); } });
      return; }
    if (act === 'adm-cretire') {
      var rid = b.dataset.id, rpre = V2.custadmin.retirePlan(withAll(v), rid, {}); if (rpre.refused) { toast(rpre.refused, true); return; }
      pinAsk({ title: 'Retire this customer?', sub: 'No orders are on file. The record is kept, just no longer offered.' + ((rpre.leaves || []).length ? ' Also: ' + rpre.leaves.join(', ') + '.' : ''), ok: 'Retire',     ownerOnly: true, ownerMsg: 'Retiring a customer is owner-only', gate: 'owner gate — RETIRE customer',
        go: function (owner, v2) { var rp = V2.custadmin.retirePlan(withAll(v2), rid, { by: owner.name }); if (rp.refused) { toast(rp.refused, true); return; } if (rp.facts.every(function (f) { return rec(f.type, f.key, f.payload, owner.id); })) toast('Retired'); render(); } });
      return;
    }
    if (act === 'adm-qr') { if (!admCan(v, 'reports')) return; admQuick(b.dataset.q); render(); return; }
    if (act === 'adm-ppemp') { adm.ppEmp = b.dataset.id; adm.ppEdit = null; adm.arm = null; render(); return; }
    if (act === 'adm-ppfix') { adm.ppEdit = { id: b.dataset.id }; adm.arm = null; render(); return; }
    if (act === 'adm-ppadd') { adm.ppEdit = { id: null }; adm.arm = null; render(); return; }
    if (act === 'adm-ppcancel') { adm.ppEdit = null; render(); return; }
    if (act === 'adm-pparm') { adm.arm = 'pp:' + b.dataset.id; render(); return; }
    if (act === 'adm-ppvoid') {
      var vx = entriesOf(v, adm.ppEmp, { start: 0, end: Infinity }).filter(function (e) { return e.id === b.dataset.id; })[0]; adm.arm = null; if (!vx) { render(); return; }
      pinAsk({ title: 'Void this shift — ' + empName(v, adm.ppEmp), sub: V2.payroll.shiftWords(vx.in, vx.out) + '. It stays on the record, marked VOID, and is never paid.', ok: 'Void the shift', need: 'payroll', gate: 'entry void', go: function (pe) { ppWrite('void', adm.ppEmp, vx, null, null, pe); } }); return;
    }
    if (act === 'adm-pp') { if (!admCan(v, 'reports')) return; adm.ppRef = b.dataset.to === 'now' ? null : Number(b.dataset.to); render(); return; }
    if (act === 'adm-payprint') { if (!admCan(v, 'reports')) return; admPayPrint(v); return; }
    if (act === 'adm-taxprint') { if (!admCan(v, 'reports')) return; admTaxPrint(v); return; }
    if (act === 'adm-sub') { adm.sub = b.dataset.sub; adm.edit = null; adm.arm = null; render(); return; }
    if (act === 'adm-flag-fix') { adm.sub = 'payroll'; adm.edit = null; adm.arm = null; render(); return; }
    if (act === 'adm-fix') { if (b.dataset.ok === '1') { admFixDecide(v, b.dataset.id, true); return; }
      askBox({ title: '✖ Deny the time fix', message: 'Their time stays as it is. They read your words in the Employee Hub.', label: 'Why', value: '', required: true, ok: 'Next' }, function (said) { admFixDecide(views(), b.dataset.id, false, { note: String(said || '').trim().slice(0, 200) }); }); return; }
    if (act === 'adm-reprice') { var vr = views(); if (!admIsOwner(vr)) { toast('🔒 Only the owner re-prices open orders', true); return; } repriceKit(vr).preview(); return; }
    if (act === 'adm-bulk') { var vb = views(); if (!admMay(vb, 'prices', 'change prices')) return; bulkKitP(vb).open(); return; }
    if (act === 'adm-new' || act === 'adm-edit') { adm.edit = { kind: b.dataset.kind, id: act === 'adm-edit' ? b.dataset.id : null }; adm.arm = null; render(); window.scrollTo(0, 0); var i = document.querySelector('.adm-form input'); if (i) i.focus(); return; }
    if (act === 'adm-cancel') { adm.edit = null; adm.arm = null; render(); return; }
    if (act === 'adm-arm') { adm.arm = b.dataset.key; render(); return; }
    if (act === 'adm-retire' && String(b.dataset.key).indexOf('store:') === 0) { admStoreClose(v, String(b.dataset.key).slice(6)); return; }
    if (act === 'adm-retire') {
      var k = String(b.dataset.key), isUp = k.indexOf('up:') === 0, id = k.slice(k.indexOf(':') + 1), e = admMay(v, 'prices', isUp ? 'retire an upcharge' : 'retire an item'); if (!e) return;
      var was = isUp ? v.pricebook.upcharges.filter(function (x) { return x.upId === id; })[0] : V2.pricebook.item(v.pricebook, id);
      var r = isUp ? V2.admin.delUpcharge(was) : V2.admin.delPrice(was); adm.arm = null;
      if (r.refused) { toast(r.refused, true); render(); return; }
      if (rec(isUp ? 'pricebook.upcharge.set' : 'pricebook.item.set', id, r.payload, e.id)) admDone(r.back ? '↩ ' + was.name + ' is back' : '📦 ' + was.name + ' retired — history keeps its name'); else render();
      return;
    }
    if (act === 'adm-role') {
      var e2 = admMay(v, 'employees', 'role permissions'); if (!e2) return;
      var rpN = V2.admin.toggleRolePerm(v.staff.rolePerms, b.dataset.role, b.dataset.ab), rpA = V2.staff.ABILITIES.filter(function (a) { return a[0] === b.dataset.ab; })[0], rpOn = V2.staff.rolePerms(rpN, b.dataset.role).indexOf(b.dataset.ab) >= 0;
      if (b.dataset.ab === 'reset' && !admIsOwner(v)) { toast('🔒 Only the owner gives or takes the right to reset data', true); return; }
      if (rec('staff.roles', 'roles', { rolePerms: rpN, log: { type: 'Role perms', detail: 'Every ' + b.dataset.role + ' · ' + (rpA ? rpA[1] : b.dataset.ab) + ': ' + (rpOn ? 'off ⇒ on' : 'on ⇒ off') } }, e2.id)) { toast('Role permissions saved'); render(); syncNow(); }
    }
  }
  /* @store @admin @permission */
  function admStoreClose(v, id) {
    var e = admMay(v, 'settings', 'close or bring back a store'); if (!e) return; var st = v.pricebook.stores, was = st[id];
    var r = V2.admin.closeStore(was, Object.keys(st).map(function (k) { return st[k]; })); adm.arm = null;
    if (r.refused) { toast(r.refused, true); render(); return; }
    if (rec('pricebook.store.set', id, r.payload, e.id)) admDone(r.back ? '↩ ' + was.name + ' is open again' : was.name + ' is closed for good — everything it did is kept'); else render();
  }
/* @payroll @timeclock @fact — the office: saving its forms (src/app/46-office-forms.js) */
  /* @payroll @timeclock @admin @fact */
  function admHol(v, act, empId, ref, hrs, why) {
    var e = V2.employees.emp(v.staff, empId); if (!e || !(ref > 0)) { render(); return; }
    if (!admCan(v, 'payroll')) { toast('🔒 Holiday hours need someone allowed payroll', true); return; }
    var k = payrollKit(v, ref), p = k.payPeriodOf(ref), auto = k.holidayAuto(empId, p), have = (e.holUsed || {})[String(p.start)], now = have == null ? auto : have;
    if (act === 'adm-hol') { window.__v1modal(V2.paydesk.holBox({ empId: empId, name: e.name, label: k.payrollRange(p), start: p.start, days: k.holidaysIn(p.start, p.end).map(function (h) { return h.name; }), auto: auto, now: now, typed: have != null })); return; }
    var clear = act === 'adm-hol-auto', r = V2.paydesk.holOf(e, p.start, clear ? null : hrs, why); if (r.refused) { toast(r.refused, true); return; }
    var said = 'holiday hours ' + now.toFixed(2) + ' ⇒ ' + (clear ? auto.toFixed(2) + ' (automatic)' : r.now.toFixed(2)) + ' for ' + k.payrollRange(p);
    pinAsk({ title: 'Payroll edit — ' + e.name, sub: said.charAt(0).toUpperCase() + said.slice(1) + '. ' + (clear ? '' : r.why), ok: 'Save the payroll edit', need: 'payroll', gate: 'holiday hours', go: function (pe, v2) {
      var r2 = V2.paydesk.holOf(V2.employees.emp(v2.staff, empId) || e, p.start, clear ? null : hrs, why); if (r2.refused) { toast(r2.refused, true); return; }
      if (rec('employee.set', empId, { empId: empId, set: r2.set, why: r2.why, log: { type: 'PAYROLL EDIT', detail: e.name + ' · ' + said + ' · ' + r2.why } }, pe.id)) { window.closeModal(); admDone('Holiday hours saved'); } } });
  }
  /* @payroll @timeclock @admin */
  function admBack(v, empId, sid) {
    if (!admCan(v, 'payroll')) { toast('🔒 Fixing time needs someone allowed payroll', true); return; }
    var all = entriesOf(v, empId, { start: 0, end: Infinity }), x = all.filter(function (e) { return e.id === sid; })[0]; if (!x || !x.voided) { render(); return; }
    if (!x.out) { toast('That shift never had a clock-out — use + Add a shift the clock missed, with its times', true); return; }
    var over = all.filter(function (e) { return e.id !== sid && !e.voided && e.in < x.out && (e.out || Date.now()) > x.in; })[0]; if (over) { toast('It would overlap another shift of theirs (' + V2.payroll.shiftWords(over.in, over.out) + ') — fix or void that one first', true); return; }
    askBox({ title: 'Bring this shift back — ' + empName(v, empId), message: V2.payroll.shiftWords(x.in, x.out) + '. It counts and is paid again.', label: 'Why (it goes on the Activity log)', value: '', required: true, ok: 'Next' }, function (said) {
      pinAsk({ title: 'Bring this shift back — ' + empName(v, empId), sub: V2.payroll.shiftWords(x.in, x.out) + '. It counts and is paid again.', ok: 'Bring it back', need: 'payroll', gate: 'entry void taken back', go: function (pe) { ppWrite('back', empId, x, x.in, x.out, pe, String(said || '').trim().slice(0, 200)); } }); });
  }
  /* @admin @permission @input — every Admin form */
  function admSubmit(kind, d, id) {
    var v = views(), r, e;
    if (kind === 'adm-hol') { admHol(v, 'save', id, Number(d.get('ref')), d.get('hrs'), d.get('why')); return; }
    if (kind === 'adm-fixas') { var fx2 = logFold('timefix').byId.get(id), fIn = fromLocal(d.get('in')), fOut = fromLocal(d.get('out')); if (!fx2) return;
      if (!fIn || !fOut) { toast('Enter both times', true); return; } if (fOut <= fIn) { toast('The clock-out comes after the clock-in', true); return; } if (V2.payroll.longShift(fIn, fOut)) { toast('That is more than 24 hours — fix it under Time entries', true); return; }
      admFixDecide(v, id, true, { in: fIn, out: fOut, note: String(d.get('note') || '').trim().slice(0, 200) }); return; }
    if (kind === 'adm-off') {
      if (!(e = admMay(v, 'employees', 'time off'))) return; var offT = id ? logFold('timeoff').byId.get(id) : null; if (id && !offT) { window.closeModal(); render(); return; }
      var offF = { emp: d.get('emp'), from: d.get('from'), to: d.get('to'), status: d.get('status'), why: d.get('why') }, offN = function (x) { return empName(v, x); }, offI = uid('to');
      r = V2.paydesk.offOf(offF, offT, offI, e.name, offN); if (r.refused) { toast(r.refused, true); return; }
      pinAsk({ title: offT ? 'Change this time off' : 'Enter this time off', sub: r.words, ok: 'Save', need: 'employees', gate: 'time off by hand', go: function (pe) {
        if (V2.paydesk.offOf(offF, offT, offI, pe.name, offN).facts.every(function (f) { return rec(f.type, f.key, f.payload, pe.id); })) { window.closeModal(); admDone(offT ? 'Time off changed' : 'Time off saved'); } } }); return;
    }
    if (kind === 'adm-payrules') {
      if (!admIsOwner(v)) { toast('🔒 Only the owner changes the holiday pay rules', true); return; }
      r = V2.paydesk.rulesOf({ prDay: d.getAll('prDay'), prOwn: d.getAll('prOwn'), prNew: d.get('prNew'), prNewName: d.get('prNewName'), prNewYear: d.get('prNewYear'), prWho: d.get('prWho'), prOver: d.get('prOver'), prCap: d.get('prCap'), prFrom: d.get('prFrom') }, v.pricebook.payRules, isoDay(new Date()));
      if (r.refused) { toast(r.refused, r.refused !== 'Nothing changed'); return; } var prR = r;
      pinAsk({ title: 'Holiday pay rules', sub: prR.words + '.' + (prR.past ? V2.paydesk.PAST_PAY : ''), ok: 'Save the rules', ownerOnly: true, gate: 'holiday pay rules', go: function (o) { if (rec('pricebook.settings.set', 'settings', { payRules: prR.payRules, log: { type: 'Holiday pay rules', detail: prR.words } }, o.id)) admDone('Holiday pay rules saved'); } }); return;
    }
    if (kind === 'adm-payyear') {
      if (!admIsOwner(v)) { toast('🔒 Only the owner changes these', true); return; }
      r = V2.paydesk.yearOf({ pyVac: d.get('pyVac'), pyWage: d.get('pyWage'), pyMonth: d.get('pyMonth') }, v.pricebook, isoDay(new Date())); if (r.refused) { toast(r.refused, r.refused !== 'Nothing changed'); return; } var pyR = r;
      pinAsk({ title: 'Vacation and minimum wage', sub: pyR.words.join('. ') + '.', ok: 'Save these', ownerOnly: true, gate: 'year-end vacation', go: function (o) { if (rec('pricebook.settings.set', 'settings', Object.assign({}, pyR.set, { log: { type: 'Pay settings', detail: V2.paydesk.fit('', pyR.words, 300) } }), o.id)) admDone('Saved'); } }); return;
    }
    if (kind === 'adm-textwords') {
      if (!(e = admMay(v, 'settings', 'change what the texts say'))) return;
      r = V2.textwords.read(function (n) { return d.get(n); }, v.pricebook); if (r.refused) { toast(r.refused, r.refused !== 'Nothing changed'); return; } var twR = r;
      pinAsk({ title: 'What the texts say', sub: 'A customer would read: ' + twR.show.join(' · '), ok: 'Save the words', need: 'settings', gate: 'words of the texts', go: function (o) { if (rec('pricebook.settings.set', 'settings', { textWords: twR.textWords, log: { type: 'Words of the texts', detail: V2.paydesk.fit('', twR.words, 1500) } }, o.id)) admDone('The words are saved'); } }); return;
    }
    if (kind === 'adm-item') {
      if (!(e = admMay(v, 'prices', 'save an item'))) return;
      r = V2.admin.savePrice({ name: d.get('name'), service: d.get('service'), cat: d.get('cat'), price: d.get('price'), pieces: d.get('pieces'), rack: d.get('rack'), station: d.get('station'), askPrice: d.get('askPrice') === 'on', warn: d.get('warn') || '' }, id ? V2.pricebook.item(v.pricebook, id) : null, uid('i'));
      if (r.refused) { toast(r.refused, true); return; }
      if (rec('pricebook.item.set', r.payload.itemId, r.payload, e.id)) admDone(id ? 'Item updated' : 'Item added ✓'); return;
    }
    if (kind === 'adm-up') {
      if (!(e = admMay(v, 'prices', 'save an upcharge'))) return;
      var upWas = id ? v.pricebook.upcharges.filter(function (x) { return x.upId === id; })[0] : null, hasAuto = d.get('hasAuto') === '1';
      r = V2.admin.saveUpcharge({ name: d.get('name'), level: d.get('level'), basis: d.get('basis'), amount: d.get('amount'), press: d.get('press'), creaseOnly: !!d.get('creaseOnly'), follows: !!d.get('follows'), auto: hasAuto ? !!d.get('auto') : null, maxStack: d.get('maxStack') || '' }, upWas, uid('u'), v.pricebook.upcharges);
      if (r.refused) { toast(r.refused, true); return; }
      if (rec('pricebook.upcharge.set', r.payload.upId, r.payload, e.id)) {
        if (hasAuto && !!(upWas && upWas.auto) !== !!r.payload.auto && !!v.pricebook.hslFree !== !r.payload.auto) rec('pricebook.settings.set', 'settings', { hslFree: !r.payload.auto }, e.id);
        admDone('✓ Saved' + (hasAuto && !!r.payload.auto !== !!(upWas && upWas.auto) ? (r.payload.auto ? ' — ' + r.payload.name + ' is automatic on new tags now' : ' — ' + r.payload.name + ' is by hand again') : ''));
      }
      return;
    }
    if (kind === 'adm-store') {
      if (!(e = admMay(v, 'settings', 'save a store'))) return;
      r = V2.admin.saveStore(Object.assign({ name: d.get('name'), tax: d.get('tax'), zip: d.get('zip'), addr: d.get('addr') }, V2.shopform.readStore(d)), id ? v.pricebook.stores[id] : null, Object.keys(v.pricebook.stores).map(function (k) { return v.pricebook.stores[k]; }));
      if (r.refused) { toast(r.refused, true); return; }
      if (rec('pricebook.store.set', r.payload.storeId, r.payload, e.id)) admDone(r.payload.name + ' saved · sales tax ' + pct(r.payload.taxRate)); return;
    }
    if (kind === 'adm-ppsave') {
      if (!admCan(v, 'payroll')) { toast('🔒 Fixing time needs someone allowed payroll', true); return; }
      var ni = fromLocal(d.get('in')), no = fromLocal(d.get('out')), pbad = V2.payroll.clockEditCheck(ni, no, Date.now()); if (pbad) { toast(pbad, true); return; }
      if (V2.payroll.longShift(ni, no) && !d.get('long')) { toast('That shift is over 24 hours long — tick the box if that is right', true); return; }
      var pEmp = adm.ppEmp, px = id ? entriesOf(v, pEmp, { start: 0, end: Infinity }).filter(function (e) { return e.id === id; })[0] : null;
      if (id && !px) { toast('That shift is no longer here', true); return; }
      if (!px && !no) { toast('A shift added by hand needs its clock-out', true); return; }
      if (px && !px.v1 && px.out && !no) { toast('A shift that ended cannot be reopened — void it and add the right one', true); return; }
      pinAsk({ title: 'Payroll edit — ' + empName(v, pEmp), sub: (px ? V2.payroll.shiftWords(px.in, px.out) + '  ⇒  ' : 'Add ') + V2.payroll.shiftWords(ni, no), ok: 'Save the payroll edit', need: 'payroll', gate: 'time edit', go: function (pe) { ppWrite(px ? 'edit' : 'add', pEmp, px, ni, no, pe); } }); return;
    }
    if (kind === 'adm-act') { admA = { fe: String(d.get('fe') || ''), fw: String(d.get('fw') || ''), ft: String(d.get('ft') || ''), fd1: String(d.get('fd1') || ''), fd2: String(d.get('fd2') || ''), q: String(d.get('q') || ''), v1: !!d.get('v1') }; render(); return; }
    if (kind === 'adm-cq') { admC.q = String(d.get('cq') || ''); render(); return; }
    if (kind === 'adm-mq') { admC.mq = String(d.get('mq') || ''); render(); return; }
    if (kind === 'adm-range') { if (!admCan(v, 'reports')) return; var rr = admRange(), fr = String(d.get('rfrom') || ''), tt = String(d.get('rto') || ''); if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(fr)) rr.rfrom = fr; if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(tt)) rr.rto = tt; rr.rsplit = d.get('rsplit') ? '1' : ''; render(); return; }
    if (kind === 'adm-lists') {
      if (!(e = admMay(v, 'settings', 'save the preference lists'))) return;
      r = V2.admin.savePrefLists({ starch: d.get('starch'), pants: d.get('pants'), spotting: d.get('spotting'), colors: d.get('colors'), patterns: d.get('patterns') }, v.pricebook, Object.assign({ starch: V2.prefs.STARCH, pants: V2.prefs.PANTS, spotting: V2.prefs.SPOTTING }, V2.detailedit.lists(null)));
      if (r.refused) { toast(r.refused, r.refused !== 'Nothing changed'); return; }
      if (rec('pricebook.settings.set', 'settings', r.payload, e.id)) admDone('Lists saved'); return;
    }
    if (kind === 'adm-rules') {
      if (!(e = admMay(v, 'settings', 'save the shop rules'))) return;
      r = V2.admin.saveRules(Object.assign(V2.shopform.readRules(d, v.pricebook), { splitSize: d.get('splitSize'), washFold: d.get('washFold'), acctHoldDays: d.get('acctHoldDays'), rackMode: d.get('rackMode'), promiseDays: d.get('promiseDays'), billingDay: d.get('billingDay'), reminderDays: d.get('reminderDays'), storageDays: d.get('storageDays'), autoCloseOn: d.get('autoCloseOn'), autoCloseTime: d.get('autoCloseTime'), storagePct: d.get('storagePct'), washFoldLoad: d.get('washFoldLoad'), stainSeconds: d.get('stainSeconds'), taxEmail: d.get('taxEmail'),
        holDueAlt: d.get('holDueAlt'), holRemove: d.getAll ? d.getAll('holRemove') : null, holClosedDate: d.get('holClosedDate'), holClosedName: d.get('holClosedName'), holDueStores: d.getAll ? d.getAll('holDueStores') : null, holDueFrom: d.get('holDueFrom'), holDueTo: d.get('holDueTo'), holDueDate: d.get('holDueDate'), holDueName: d.get('holDueName') }), v.pricebook);
      if (r.refused) { toast(r.refused, r.refused !== 'Nothing changed'); return; }
      admRulesSave(v, e, r.payload); return;
    }
    if (kind === 'adm-emp') {
      if (!(e = admMay(v, 'employees', 'save an employee'))) return;
      var emps = v.staff.employees, was = id ? V2.employees.emp(v.staff, id) : null, perms = {};
      V2.staff.ABILITIES.forEach(function (a) { perms[a[0]] = String(d.get('perm_' + a[0]) || ''); });
      var change = V2.admin.employeeChange({ name: d.get('name'), role: d.get('role'), pin: d.get('pin'), active: !!d.get('active'), perms: perms, rate: d.get('rate'), dept: d.get('dept'), vacAnnual: d.get('vacAnnual'), lang: d.get('lang'), slip: !!d.get('printSlip')  , mainStore: admIsOwner(v) ? d.get('mainStore') : null }, was);
      var who = e.id, empId = id || uid('e'), raise = V2.paydesk.raiseOf({ rate: d.get('rate'), rateFrom: d.get('rateFrom'), rateDay: d.get('rateDay') }, was, isoDay(new Date())); if (raise.refused) { toast(raise.refused, true); return; }
      (change.pin != null && V2.staff.pinValid(change.pin) ? V2.staff.pinTaken(change.pin, emps, id || null) : Promise.resolve(null)).then(function (taken) {
        var bad = V2.staff.employeeSaveCheck(emps, id || null, change, taken); if (bad) { toast(bad, true); return; }
        return (change.pin != null ? V2.staff.pinRecord(change.pin) : Promise.resolve(null)).then(function (pr) {
          var set = V2.admin.employeeSet(change, was, pr, isoDay(new Date())); if (raise.rates) set.rate = raise.rates[raise.rates.length - 1].rate; if (!Object.keys(set).length) { toast('Nothing changed'); return; }
          if (set.mainStore != null && !Object.prototype.hasOwnProperty.call((v.pricebook && v.pricebook.stores) || {}, set.mainStore)) { toast('That store is not in the price book', true); return; }
          var line = V2.paydesk.fit(change.name + ' · ' + (was ? '' : 'added · '), V2.paydesk.staffWords(was, set, { abilities: V2.staff.ABILITIES, storeName: storeName, rate: raise.words }), 900);
          var openWas = was && was.active === false && set.active === true ? V2.payroll.v1Timeclock(logFold('punches'), v.clock).filter(function (x) { return x.empId === empId && !x.out && !x.voided; })[0] : null;
          if (openWas) { toast('Not saved. ' + change.name + ' never clocked out on ' + new Date(openWas.in).toLocaleDateString([], { month: 'numeric', day: 'numeric', year: '2-digit' }) + ', and switched on again that shift would count every hour since. Set the time they left first, under Time entries (or void it there), then tick Active', true); return; }
          var still = set.active === false ? V2.payroll.v1Timeclock(logFold('punches'), v.clock).filter(function (x) { return x.empId === empId && !x.out && !x.voided && Date.now() - x.in < 45 * 86400000; })[0] : null;
          var save = function (by) { if (rec('employee.set', empId, Object.assign({ empId: empId, set: set, log: { type: 'Employee', detail: line } }, raise.rates ? { rates: raise.rates } : {}), by)) admDone('Employee ' + (id ? 'updated' : 'added') + ': ' + change.name + ' (' + change.role + ')' + (still ? '. ⏰ They are still clocked in since ' + new Date(still.in).toLocaleString([], { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ': set the time they left under Time entries, or those hours are not paid' : '')); };
          var payW = raise.rates || V2.admin.payChanged(change, was) ? (raise.rates ? raise.words.charAt(0).toUpperCase() + raise.words.slice(1) + '.' + (raise.past ? V2.paydesk.PAST_PAY : '') + ' ' : change.rate !== (was.rate || 0) ? 'Pay rate ' + dollars(was.rate || 0) + ' ⇒ ' + dollars(change.rate) + '. ' : '') + (change.vacAnnual !== (was.vacAnnual || 0) ? 'Vacation hours ' + (was.vacAnnual || 0) + ' ⇒ ' + change.vacAnnual + '.' : '') : '';
          if (set.mainStore != null) {
            pinAsk({ title: 'Main store — ' + change.name, sub: storeName(set.mainStore) + (set.mainStoreSince ? ', from today (' + set.mainStoreSince + '): the shifts before today keep their store; the holiday, vacation and payout hours of this pay period go to ' + storeName(set.mainStore) + '.' : ': every day of theirs.') + (payW ? ' ' + payW : ''),
              ok: 'Save', ownerOnly: true, gate: 'main store', go: function (o) { save(o.id); } }); return;
          }
          if (!payW) { savePass(e, function () { save(who); }); return; }
          pinAsk({ title: 'Payroll edit — ' + change.name, sub: payW,
            ok: 'Save the payroll edit', need: 'payroll', gate: 'payroll edit', go: function (pe) { save(pe.id); } });
        });
      }).catch(function (x) { toast('Not saved: ' + x.message, true); });
    }
  }

/* @card @money @customer — running a card, cards on file, and payment links (src/app/47-cards-and-links.js) */
  /* @card @money @screen */
  function ownHeldAsk(action, body) {
    var cid = V2.owncard.own() && action === 'charge' && (cardHolds.list || []).length && body && body.context && body.context.cid, same = {}, x = null;
    if (cid) { same[cid] = 1; var g = V2.ar.payerGroups(views().customers); Object.keys(g).forEach(function (p) { var all = [p].concat(g[p]); if (all.indexOf(String(cid)) >= 0) all.forEach(function (id) { same[id] = 1; }); }); x = cardHolds.list.filter(function (y) { return same[y.cid]; })[0]; }
    if (!x || window.confirm('An earlier card charge of ' + money(x.cents || 0) + ' for this customer or their account, on the old reader, has no final answer yet. It may have gone through.\n\nCheck it first: Admin → Devices → Card answers being checked.\n\nRun the card again anyway?')) return null;
    return { ok: false, off: true, error: 'Not run. Check the earlier charge first: Admin → Devices → Card answers being checked.' };
  }
  /* @card @money @hub */
  function payHub(action, body, who) {
    var held1113 = ownHeldAsk(action, body); if (held1113) return Promise.resolve(held1113);
    var mine = V2.owncard.station(function (h) { cardBox(h); if (h) document.body.appendChild(document.getElementById('cardbox'));   }).answer(action, body); if (mine) return mine;
    var go = function (g) { return fetch('/v2/pay/' + action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ access: S.accessToken, provider: 'cardpointe' }, body, g ? { grant: g } : {})) }); };
    return (who && who.id ? grantNow(who.id).then(go) : go(null))
      .then(function (r) { return r.json(); }).catch(function (e) { return { netFail: true, error: String((e && e.message) || e) }; }).then(function (j) { if (action === 'charge') { try { linkOffSaid1102(j); } catch (e) {   } } return j; });
  }
  /* @card @customer @screen */
  function linkOffSaid1102(j) { if (!j || !j.linkOff || j.ok) return; var n = Number(j.linkOff.n) || 1; toast('🔗 Their pay link' + (n > 1 ? 's' : '') + ' (' + money(Number(j.linkOff.cents) || 0) + ') ' + (n > 1 ? 'were' : 'was') + ' turned off when you ran the card. If they still want to pay online, send a new one.', true); }
  /* @card @render — the card box on screen */
  function cardBox(html) {
    var box = document.getElementById('cardbox'); if (!box) { box = document.createElement('div'); box.id = 'cardbox'; document.body.appendChild(box); }
    box.className = html ? 'pin-back' : ''; box.innerHTML = html ? '<div class="card pin-card" role="dialog" aria-modal="true" style="text-align:center">' + html + '</div>' : '';
  }
  /* @card @money — THE ONE READER DOOR */
  function cardRunK(v) {
    return V2.cardrun.kitFor(v || views(), { window: window, store: store(), hub: payHub, modal: function (h) { cardBox(V2.cardrun.boxHtml(h)); }, clearBox: function () { cardBox(''); },
      toast: function (m) { toast(m, /^(⚠|⛔|❌)/.test(String(m))); }, confirm: function (m) { return window.confirm(m); }, off: function (m) { cardBox(''); toast(m, true); },
      boxOpen: function () { var b = document.getElementById('cardbox'); return !!(b && b.innerHTML); },
      onLog: function (f) { rec(f.type, f.key, f.payload); syncNow(); } });
  }
  /* @card @money — a card at the reader for this sale */
  function runCard(cents, opts) {
    var st = store();
    return new Promise(function (done) { cardRunK().run(cents, Object.assign({}, opts || {}, { onApproved: function (res) { cardBox(''); res.store = st; done(res); } })); });
  }
  /* @card @money */
  function cardFeeOf(v, cents) { var f = v.pricebook.cardFee; if (!f || !f.enabled) return 0; var pct = Math.min(3, Math.max(0, Number(f.pct) || 0)); return Math.round((cents / 100) * pct); }
  /* @pickup @money — the Pickup box's buttons */
  function pkAct(act, b) {
    var p = pk, id = b.dataset.id;
    if (act === 'pk-tick') { var v0 = views(), o0 = orderById(v0, id); if (!o0) return; if (o0.status === 'ready' && o0.laterPickup) { act = 'pk-keep'; } else { if (o0.status === 'ready') { if (p.excl[id]) delete p.excl[id]; else p.excl[id] = true; } else if (p.pre[id]) delete p.pre[id]; p.mode = null; render(); return; } }
    if (act === 'pk-pre') { if (p.pre[id]) delete p.pre[id]; else p.pre[id] = true; p.mode = null; render(); return; }
    if (act === 'pk-keep') { var vK = views(), oK = orderById(vK, id); if (!oK || oK.voided || oK.status !== 'ready') return; var pK = pkFor(oK.custId); pK.keep = pK.keep || {}; if (pK.keep[id]) delete pK.keep[id]; else { pK.keep[id] = 1; delete pK.excl[id]; } pK.mode = null; render(); return; }
    if (act === 'pk-later') { var pL = pkFor(id), vL = views(), cL = vL.customers.filter(function (x) { return x.id === id; })[0]; if (pL.later || (cL && pkLists(cL, vL).later)) { pL.later = false; pL.keep = {}; } else pL.later = true; pL.mode = null; render(); return; }
    if (act === 'pk-stillitems') { window.__disc = window.__disc || {}; var dk = b.dataset.k || 'stillitems'; window.__disc[dk] = !window.__disc[dk]; render(); return; }
    if (act === 'pk-ar') { var sm = pkArSelMap(p.cid); if (sm[id] === false) delete sm[id]; else sm[id] = false; p.mode = null; render(); return; }
    if (act === 'pk-argrp') {
      var va = views(), ca = va.customers.filter(function (x) { return x.id === p.cid; })[0], A = ca ? pkArSel(ca, va) : null; if (!A || !A.S1) return;
      var sm2 = pkArSelMap(p.cid), gk = b.dataset.key, all = A.S1.rows.map(function (r) { return r.o.id; }).concat(A.S1.otherAll > 0.005 ? ['__other'] : []), gg = A.k.arcStmtGroups(A.kc);
      var gids = gk === 'all' ? all : gk === 'cur' ? gg.current : ((gg.stmts.filter(function (s) { return s.key === gk; })[0] || {}).ids || []);
      var gon = gids.length > 0 && gids.every(function (x) { return sm2[x] !== false; });
      gids.forEach(function (x) { if (gon) sm2[x] = false; else delete sm2[x]; }); p.mode = null; render(); return; }
    if (act === 'pk-arcollect') { var sel0 = Object.assign({}, pkArSelMap(id)); owedCollect(id); owedW.__arcSel = sel0; render(); return; }
    if (act === 'pk-mode' && b.dataset.mode === 'cash') { chkArmed = null; pkCashBox(p.cid); return; }
    if (act === 'pk-mode') { p.mode = b.dataset.mode || null; chkArmed = null; render(); var fi = byName(document.querySelector('form[data-form=pkcash]'), 'got') || byName(document.querySelector('form[data-form=pkcheck]'), 'no'); if (fi) { fi.focus(); if (fi.select) fi.select(); } return; }
    if (act === 'pk-got') { var gi = byName(document.querySelector('form[data-form=pkcash]'), 'got'); if (gi) gi.value = (Number(b.dataset.c) / 100).toFixed(2); return; }
    if (act === 'pk-now') {
      var vn = views(), on = orderById(vn, id); if (!on || on.voided || on.status === 'pickedup' || on.status === 'ready') return;
      if (spotGate(on.id)) return;
      if (!confirm('Check out ' + on.number + ' now — it shows "' + statusWord(on) + '" (not marked ready).\n\nThis marks it ready so you can hand it off and take payment. Use only if the order is physically done and here.')) return;
      if (rec('order.ready', on.id, { orderId: on.id, where: 'AT COUNTER', note: 'checked out at pickup (was ' + on.status + ')' })) toast('✅ ' + on.number + ' is ready at the counter — it is in this sale');
      render(); syncNow(); return;
    }
    if (act === 'pk-split') { window.pkSplitAsk(id); return; }
    if (act === 'pk-link') { pkLinkAsk(id); return; }
    if (act === 'pk-pay') {
      var how = b.dataset.how, vp = views(), c2 = vp.customers.filter(function (x) { return x.id === id; })[0]; if (!c2) return;
      if (how !== 'card') { pkComplete(id, how, null, 0); return; }
      var L2 = pkLists(c2, vp), pl = pkPlan(c2, vp, 'card'); if (pl.refused) { toast(pl.refused, true); return; }
      if (!(pl.open > 0) && (b.dataset.later === '1' || L2.later)) { toast('✓ Already paid — nothing was charged, and nothing was handed over: the clothes stay where they hang'); render(); return; }
      if (!(pl.open > 0)) { pkComplete(id, 'cash', null, 0); return; }
      var fee = cardFeeOf(vp, pl.open), pre = cardPlanRefusal(pl.facts, fee, id); if (pre) { toast('❌ This sale could not be recorded (' + pre + ') — nothing was charged', true); return; }   /* @card */
      if (pl.ar && b.dataset.ok == null) { window.__v1modal('<h2>💳 Charge ' + money(pl.open + fee) + '?</h2><p>The clothes <b>' + money(pl.open - pl.ar) + '</b> and their account invoices <b>' + money(pl.ar) + '</b>' + (fee ? ' · card fee ' + money(fee) : '') + (b.dataset.entry === 'keyed' ? '<br>⌨️ Key the card on the reader\'s keypad (over the phone)' : '') + '</p><div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green big" data-cid="' + esc(id) + '" data-entry="' + (b.dataset.entry === 'keyed' ? 'keyed' : '') + '" data-cents="' + (pl.open + fee) + '" onclick="closeModal();pkPayGo(this.dataset.cid,this.dataset.entry,Number(this.dataset.cents))">💳 Charge ' + money(pl.open + fee) + ' ▶</button></div>'); return; }
      if (b.dataset.ok != null && Number(b.dataset.ok) !== pl.open + fee) { toast('⚠ The amount changed since you opened it — check the screen and try again', true); render(); return; }
      runCard(pl.open + fee, { cid: id, orderId: L2.sel[0].id, who: custName(c2), parts: pkCardParts(pl, fee), entry: b.dataset.entry === 'keyed' ? 'keyed' : undefined }).then(function (res) { if (!res) return; res.cents = pl.open + fee; res.entry = b.dataset.entry === 'keyed' ? 'keyed' : 'reader';   pkComplete(id, 'card', res, fee); });
    }
  }
  var cardsHub = { on: false, site: '', env: 'uat', at: 0 };
  /* @card — is card-on-file ON at the hub */
  function loadCardsHub() { if (!S || !S.accessToken) return; cardsHub.at = Date.now(); if (V2.owncard.own()) loadCardHolds(false);
    payHub('status', {}).then(function (j) { var was = cardsHub.on;
      if (j && j.ok) { cardsHub.on = true; cardsHub.site = j.site || ''; cardsHub.env = j.env || 'uat'; window.__payHub = { cardpointe: !!j.cardpointe, site: cardsHub.site, env: cardsHub.env }; }
      else if (j && j.off) { cardsHub.on = false; window.__payHub = null; }
      if (was !== cardsHub.on) syncRepaint(); }); }
  /* @card — this tablet's /api/ calls */
  function hubFetch(url, init) { init = init || {}; var h = Object.assign({}, init.headers || {}); delete h['x-dcpos-key']; h['x-dcpos-token'] = S.accessToken; return fetch(url, Object.assign({}, init, { headers: h })); }
  /* @card @audit */
  var COF_SHOWN = ['Card saved', 'Card removed', 'Card verified', 'Card verified ($0)', 'Card verified by charge', 'Card on file declined', 'Card on file charge', 'Paid by link', 'Monthly auto-charge', 'Needs collection'];
  /* @card */
  function cofKit(v, as) {
    v = v || views(); var me = as || (op ? V2.employees.emp(v.staff, op.empId) : null), tk = V2.texts.kitFor(v.pricebook, [], [], null);
    return V2.cardonfile.kitFor(v, { till: logFold('till'), collections: logFold('collections'), store: store(), isOwner: !!(me && me.role === 'owner'),
      can: function (r) { return !!me && V2.staff.can(me, r, v.staff.rolePerms); }, empName: function () { return (me && me.name) || ''; },
      modal: function (h) { window.__v1modal(cofDoors(h)); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m, /^(⚠|🔒|❌)/.test(m)); }, confirm: function (m) { return window.confirm(m); },
      go: window.go, render: function () { render(); }, val: function (id) { var el = document.getElementById(id); return el ? String(el.value || '') : ''; }, askText: function (o, cb) { pkAskText(o, cb); },
      window: window, document: document, customerCard: function (cid) { window.closeModal(); window.customerCard(cid); }, denyMsg: function () { toast('🔒 Not allowed for your role', true); },
      cardsOn: cardsHub.on, payHub: cardsHub, fetch: hubFetch,
      hub: function (action, body) { if (action === 'charge' && body) window.__cofCents = Math.round(Number(body.amount) || 0); return payHub(action, body); },
      onSave: saveAs(function () { return me ? me.id : null; }),
      onErase: function (ids) { grantNow(me && me.id).then(function (g) { ids.forEach(function (id) { fetch('/v2/cards/erase', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken, cardId: id }, g ? { grant: g } : {})) }).then(function (r) { return r.json(); })
        .then(function (j) { if (j && j.pin) toast('🔒 ' + (j.error || 'A manager\'s PIN is needed to remove a saved card'), true); }).catch(function () {}); }); }); },
      payCardResult: function (cid, res, sc) { cofPickupDone(cid, res, sc); }, pickupDue: function (cid) { var d = pkDueNow(cid); return d && d.open ? d.open / 100 : 0; },
      pickupArCents: function (cid, charged) { var d = pkDueNow(cid); return !d || d.refused ? undefined : d.open > d.ar ? d.ar : charged; },
      pickupSelected: function (cid) { if (cofSaleDone === cid) { cofSaleDone = null; return []; } var vx = views(), c = vx.customers.filter(function (x) { return x.id === cid; })[0]; if (!c) return []; var A = pkArSel(c, vx); return pkLists(c, vx).sel.concat(A && A.S1 ? A.S1.sel.map(function (r) { return { id: 'ar:' + r.o.id }; }).concat(A.S1.other > 0.005 ? [{ id: 'ar:other' }] : []) : []); },
      creditToOrders: function () { return 0; },
      payStore: function () { return Number(store()) || 1; }, homeStore: function () { return Number(store()) || 1; }, uid: function () { return uid('cd'); },
      smsToNum: function (c) { return tk.smsToNum(c); }, smsGreetName: function (c) { return tk.smsGreetName(c); }, errNote: function () {},
      cardOkAt: function (card, cid) { return cofOkAt(v)(card, cid); },
      logEvent: function (type, detail) { if (COF_SHOWN.indexOf(String(type)) >= 0) return; rec('audit.logged', 'station', { job: 'station', type: String(type).slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }, me ? me.id : null); } });
  }
  /* @card @money */
  function cofOkAt(v) { return V2.cardonfile.cardOkAtOf(foldOnce('money'), v.cards, v.customers); }
  /* @card */
  var cofPureK = null; function cofPure() { return cofPureK || (cofPureK = V2.cardonfile.kit({ window: window, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); } })); }
  /* @card */
  function cofDoors(h) { var m = /onclick="addCardOnFileTerminal\('([^']*)','keyed'\)"[^]*?<\/button>/.exec(String(h)); if (!m || !cardsHub.site) return h; var at = m.index + m[0].length;
    return h.slice(0, at) + '<button class="btn" style="padding:14px" onclick="addCardOnFileIframe(\'' + m[1] + '\')">⌨️ Typed on this screen — into <b>CardSecure\'s secure box</b></button>' + h.slice(at); }
  /* @card @pickup */
  function cofPickupDone(cid, res, sc) { if (!res || res.status !== 'approved') return; var fee = Math.round((Number(sc) || 0) * 100), cents = Number(window.__cofCents) || 0; window.__cofCents = null; window.closeModal();
    if (pkComplete(cid, 'card', { orderid: res.orderid, ref: res.ref, last4: res.last4, brand: res.brand, cents: cents }, fee)) cofSaleDone = cid; }
  var cofSaleDone = null;
  /* @card @customer — the customer card's 💳 Cards on file */
  function cardsPanel(c, v) {
    if (!cardsHub.on && !((v.cards && v.cards.byCust[c.id]) || []).length) return '';
    var k = cofKit(v), kc = k.custById[c.id]; if (!kc) return '';
    var h = k.custCardsHtml(kc, c.id), cards = kc.cards || [], i = 0, j = 0;
    if (cardsHub.on) h = h.replace(/<div class="right">/g, function (m0) { var cd = cards[i++]; return (cd && !cd.default) ? m0 + '<button class="btn" onclick="cardSetDefault(' + jsArg(c.id) + ',' + jsArg(cd.id) + ')">★ Default</button> ' : m0; }).replace(/<div class="right">/g, function (m0) { var ce = cards[j++]; return ce ? m0 + '<button class="btn" onclick="cardEdit(' + jsArg(c.id) + ',' + jsArg(ce.id) + ')">✏️ Edit</button> ' : m0; });
    else h = h.replace(/<button class="btn" onclick="chargeCardOnFile\([^)]*\)">Charge balance<\/button> /g, '').replace(/<button class="back" onclick="removeCardOnFile\([^)]*\)">🗑<\/button>/g, '');
    return '<div class="card v1rep">' + h + (cardsHub.on ? '' : '<p class="muted" style="margin:6px 0 0">💳 Card on file is switched off on the hub — no card can be added, tested, charged or removed. Ask the owner to turn card payments back on.</p>') + '</div>';
  }
  /* @card @pickup */
  function cofTenderBtn(c, v, due, main) {
    if (!cardsHub.on) return ''; var k = cofKit(v), kc = k.custById[c.id], hc = kc ? k.defaultCard(kc) : null; if (!hc || !hc.token) return '';
    var sc = cardFeeOf(v, due) / 100;
    var cw = V2.cardonfile.cardWarnHtml(hc, function () { return cofOkAt(v)(hc, c.id); }); if (cw) cw = '<div style="flex:1 1 100%">' + cw + '</div>';
    if (main) return cw + '<button class="go big pk-cof-main" onclick="payCardOnFileAtPickup(' + jsArg(c.id) + ',' + jsArg(hc.id) + ',' + sc + ')">💳 Charge card on file ' + esc(k.payCardBrandMask(hc)) + (hc.unverified ? ' ⚠' : '') + ' · ' + money(due + Math.round(sc * 100)) + '</button>';
    return cw + '<button class="btn" style="background:#11314f;color:#fff" onclick="payCardOnFileAtPickup(' + jsArg(c.id) + ',' + jsArg(hc.id) + ',' + sc + ')">💳 On file ' + esc(k.payCardBrandMask(hc)) + (hc.unverified ? ' ⚠' : '') + ' · ' + money(due + Math.round(sc * 100)) + '</button>';
  }
  ['addCardOnFile', 'addCardChoose', 'addCardOnFileIframe', 'addCardOnFileIframeRun', 'verifyCardOnFile', 'cofPreflight', 'chargeCardOnFile', 'chargeCardOnFileRun', 'payCardOnFileAtPickup', 'payCardOnFileAtPickupGo', 'cardOnFileDeclined', 'cardLinkRequest', 'cardLinkSend', 'payLinkAsk', 'payLinkSend']
    .forEach(function (n) { window[n] = function () { var k = cofKit(); return k[n].apply(null, arguments); }; });
  /* @card @permission */
  window.removeCardOnFile = function (cid, cardId) { pinAsk({ title: '🗑 Remove this saved card', sub: 'A manager\'s PIN takes the card off file. Its number is erased from the hub and cannot be charged again.', ok: 'Remove the card', need: 'admin', gate: 'remove a saved card', go: function (emp) { grantNow(emp.id).then(function () { cofKit(views(), emp).removeCardOnFile(cid, cardId); }); } }); };
  /* @card @customer */
  window.addCardOnFileTerminal = function (cid, entry) { window.__cofCid = cid; return cofKit().addCardOnFileTerminal(cid, entry); };
  /* @card */
  window.cpIframeClose = function () { cofKit().cpIframeClose(); };
  /* @card */
  window.cardSaveUnverified = function (cid, tok, exp) { payHub('frame-save', { frameToken: tok, exp: exp, saveAnyway: true, context: { cid: cid, store: store() } }).then(function (j) {
    var r = V2.cardonfile.resultOf(j); if (r.status !== 'approved' || !r.cardId) { toast('⚠ ' + (r.message || 'The card was not saved'), true); return; }
    window.__vaultIds = window.__vaultIds || {}; window.__vaultIds[tok] = r.cardId; cofKit().cardSaveUnverified(cid, tok, exp); }); };
  /* @card @customer — the customer's default card */
  window.cardSetDefault = function (cid, cardId) { if (!cardsHub.on) { toast('💳 Card on file is switched off on the hub — nothing was changed', true); return; } if (rec('card.defaulted', cid, { custId: cid, cardId: cardId })) toast('★ Default card set — the one a charge uses'); syncNow(); window.customerCard(cid); };
  /* @card @customer */
  function cardFaceOf(cid, cardId) { var c0 = views().cards; return ((c0 && c0.byCust[cid]) || []).filter(function (x) { return x.id === cardId; })[0] || null; }
  /* @card @customer */
  window.cardEdit = function (cid, cardId) { var cd = cardFaceOf(cid, cardId); if (!cd || !cardsHub.on) { toast(cd ? '💳 Card on file is switched off on the hub — nothing was changed' : 'That card is no longer on file', true); return; } window.__v1modal(V2.cardedit.faceBox(cd, cid)); };
  /* @card @customer @fact */
  window.cardEditSave = function (cid, cardId) {
    var cd = cardFaceOf(cid, cardId), val = function (x) { var el = document.getElementById(x); return el ? el.value : ''; }; if (!cd) { toast('That card is no longer on file', true); return; }
    var r = V2.cardedit.faceEdit(cd, { exp: val('ce-exp'), label: val('ce-label'), zip: val('ce-zip') }, Date.now()); if (r.refused) { toast(r.refused, true); return; } if (r.same) { toast('Nothing changed'); return; }
    pinAsk({ title: '✏️ Change a saved card', sub: r.words, ok: 'Save these details', gate: 'change a saved card', go: function (emp) {
      if (rec('card.edited', cid, { custId: cid, cardId: cardId, set: r.set, log: { type: 'Card changed', detail: r.words } }, emp.id)) { toast('✏️ Saved.' + (r.set.exp ? ' Tap 🔍 Test to ask the bank about the new date.' : '')); syncNow(); window.closeModal(); window.customerCard(cid); } } }); };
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
/* @customer @order @screen — the quick look: a ticket or customer without leaving the screen (src/app/49-quick-look.js) */
  /* @screen @customer @render */
  function renderQuickLook() {
    if (qsDrawing) return;
    var v = views(), L = ql || {}, html = '', who = '', c = null;
    qsDraw(function () {
      if (L.order) { var o = orderById(v, L.order); if (o) { c = v.customers.filter(function (x) { return x.id === o.custId; })[0] || null; who = (c ? custName(c) + ' · ' : '') + o.number;
        html = L.card && L.card.order === o.id ? qsGarment(o, v, L.card) : ''; if (!html) { L.card = null; html = orderView(o, v); } } }
      else if (L.cust) { c = v.customers.filter(function (x) { return x.id === L.cust; })[0] || null; if (c) { who = custName(c); html = customerCard(c, v); } }
      else if (L.hsl) { who = '🏷️ ' + L.hsl; html = '<div class="card v1rep v1search">' + searchKit().garmentCard(L.hsl) + '</div>'; } });
    if (!html) { qsDrop(); toast('🔎 That is not on this tablet any more', true); render(); return; }
    main(V2.viewonly.quickWrap(html, who));
    Array.prototype.forEach.call(document.querySelectorAll('#main .viewonly input, #main .viewonly select, #main .viewonly textarea'), function (x) { x.disabled = true; });
  }
  window.addEventListener('click', function (ev) { if (tab !== 'qlook') return;
    var el = ev.target && ev.target.closest ? ev.target.closest(V2.viewonly.INTERACTIVE) : null; if (!el || !el.closest('#main')) return;
    var act = el.getAttribute('data-act'); if (!act || (act !== 'qs-signin' && act !== 'qs-close' && V2.viewonly.LOOK_ACTS.indexOf(act) < 0)) return;
    var id = el.getAttribute('data-id'), d = el.dataset || {};
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (act === 'qs-signin') qsSignIn();
    else if (act === 'qs-close') qsClose();
    else if (act === 'ov-open' && id) qsOpen({ order: id });
    else if (act === 'ov-back') qsUp();
    else if (act === 'cust-back' || act === 'sr-cust-back') qsBack();
    else if (act === 'item-card' || (act === 'cust-garment' && d.oid)) qsItem(act === 'item-card' ? id : d.oid, d.i);
    else if (act === 'cust-garment' && id) qsOpen({ hsl: id });
    else if (act === 'cust-garm' && id) { custGarm[id] = !custGarm[id]; render(); }
    else if (act === 'cust-prf' && id) { custPrf[id] = !custPrf[id]; render(); }
    else if (act === 'pk-stillitems') { window.__disc = window.__disc || {}; var dk = d.k || 'stillitems'; window.__disc[dk] = !window.__disc[dk]; render(); }
  }, true);
  (function () { var cc0 = window.customerCard, pc0 = window.pickCustomer, ro0 = window.routeOrder, go0 = window.go;
    /* @customer @nav */
    window.customerCard = function (id) { if (qsOn()) { qsOpen({ cust: id }); return; } return cc0.apply(this, arguments); };
    /* @customer @nav */
    window.pickCustomer = function (id) { if (qsOn()) { qsOpen({ cust: id }); return; } return pc0.apply(this, arguments); };
    /* @order @nav */
    window.routeOrder = function (id) { if (qsOn()) { qsOpen({ order: id }); return; } return ro0.apply(this, arguments); };
    /* @order @garment @nav */
    window.go = function (s, p) { if (qsOn() && p && ((s === 'order' && p.orderId) || (s === 'garment' && p.hsl))) { qsOpen(s === 'order' ? { order: p.orderId, hsl: p.hsl || null } : { hsl: String(p.hsl) }); return; } return go0.apply(this, arguments); };
  })();

  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-tab],[data-act]'); if (!b) return;
    if (b.dataset.tab) { openTab(b.dataset.tab); return; }
    if (b.dataset.act === 'op-done' && tab === 'home') { op = null; render(); return; }
    if (b.dataset.act === 'op-done') { openTab('home'); return; }
    var act = b.dataset.act, v;
    if (detDoorMoves(act) && detDoorWait()) return;
    if (act === 'home-audit') { homeAudit(); return; }
    if (act.indexOf('det-') === 0) { ev.preventDefault(); detAct(act, b); return; }
    if (act.indexOf('adm-') === 0) { ev.preventDefault(); passFirst(act, function () { admAct(act, b); }); return; }
    if (act.indexOf('as-') === 0) { ev.preventDefault(); asmAct(act, b); if (typeof asmTop === 'function') asmTop(); return; }
    if (act.indexOf('rk-') === 0) { ev.preventDefault(); rackAct(act, b); return; }
    if (act.indexOf('tf-') === 0) { ev.preventDefault(); tfixAct(act, b); return; }
    if (act.indexOf('in-') === 0) { ev.preventDefault(); intakeAct(act, b); return; }
    if (act === 'cq-both') { pick.both = true; renderCustomers(); var cqn = document.getElementById('q'); if (cqn) cqn.focus(); return; }
    if (act === 'pick' && qk.hb) qk.hb = false;
    if (act === 'pick') { trailCust(b.dataset.id); qkFresh(b.dataset.id);     pick.cust = b.dataset.id; pick.order = null; renderCustomers(); window.scrollTo(0, 0); bumpMaybe(pick.cust); return; }
    if (act === 'cust-back') { pick.cust = null; pick.order = null; renderCustomers(); window.scrollTo(0, 0); var cb = document.getElementById('q'); if (cb) { cb.focus(); try { cb.setSelectionRange(cb.value.length, cb.value.length); } catch (e) {} } return; }
    if (act === 'ov-markready') { if (spotGate(b.dataset.id)) return; ovReadyKit(views()).orderMarkReady(b.dataset.id); return; }
    if (act === 'ov-inhands') { if (spotGate(b.dataset.id)) return; ovReadyKit(views()).orderReadyAtCounter(b.dataset.id); return; }
    if (act === 'sr-cust-back') { keysStep('sr-cust-back'); return; }
    if (act === 'pp-chip') { var ppf = b.closest('form'); if (ppf) pkKit(views(), { document: { getElementById: function (id) { return id === 'ppamt' ? byName(ppf, 'amt') : null; } } }).setPpAmt(b.dataset.v); return; }
    if (act === 'vo-retry') { window.resvRetryNow(); return; }
    if (act === 'ov-open') { ovGo(b.dataset.id); return; }
    if (act === 'ov-back') { if (pick.card && pick.card.order === pick.order) pick.card = null; else pick.order = null; render(); return; }
    if (act === 'gc-spot') { var gcs = pick.card, gso = gcs ? orderById(views(), gcs.order) : null; if (!gso) return; var gsi = -1; (gso.lines || []).forEach(function (x, k) { if (gsi < 0 && gcs.line && x && x.lineId === gcs.line) gsi = k; }); if (gsi < 0) return; pick.card = null; itemCard(gcs.order, gsi);
      var gsl = det && det.orderId === gcs.order && det.mode === 'piece' ? det.draft.lines[det.piece] : null; if (gsl && gsl.lineId === gcs.line) detSpotNow(); else toast('🧴 The timer did not start — open the piece on Detail first', true); return; }
    if (act === 'gc-edit') { var gce = pick.card, gco = gce ? orderById(views(), gce.order) : null; if (!gco) return; var gci = gce.i; (gco.lines || []).forEach(function (x, k) { if (gce.line && x && x.lineId === gce.line) gci = k; }); pick.card = null; itemCard(gce.order, gci); return; }
    if (act === 'rf-complete' || act === 'rf-void' || act === 'rf-redo' || act === 'rf-keep') { refundStep(act, b.dataset.id); return; }
    if (act === 'hub-me' || act === 'hub-rights') { pinAsk({ title: act === 'hub-me' ? '📊 My hours & pay' : '⚖ My rights', sub: 'Your own PIN.', ok: 'Show me', gate: act === 'hub-me' ? 'employee hub' : 'rights sheet', go: function (emp, v) { hubEmp = emp.id; hubAt = Date.now(); var k = hubKit(v, emp);
      if (act === 'hub-rights') { k.empRights(k.ehLangFor(k.emp(emp.id))); return; } window.__v1modal('<h2>📊 ' + esc(String(emp.name || '').split(' ')[0]) + '</h2>' + k.empHubSnapshotHTML(k.emp(emp.id)) + hubMoreHtml(v, emp.id) + '<div class="row" style="margin-top:12px"><button class="plain" onclick="closeModal()">Close</button></div>'); } }); return; }
    if (act === 'ov-flag') { ovFlag = b.dataset.id ? b.dataset.id + ':' + b.dataset.i : null; render(); setTimeout(function () { var n = byName(document.querySelector('form[data-form=pieceflag]'), 'note'); if (n) n.focus(); }, 0); return; }
    if (act === 'ov-flagclear') {
      var vfc = views(), ofc = orderById(vfc, b.dataset.id), ifc = Number(b.dataset.i), lfc = ofc && (ofc.lines || [])[ifc]; if (!lfc || !lfc.issue) return;
      pinAsk({ title: 'Clear the issue on ' + ofc.number + ' · Piece ' + (ifc + 1), sub: '“' + (lfc.issue.note || '') + '”', ok: '✓ Clear it', roles: ['owner', 'manager'], rolesMsg: 'Only a manager or owner can clear an issue', gate: 'clear issue ' + ofc.number,
        go: function (emp) { var cp = { orderId: ofc.id, index: ifc, by: String(emp.name || '—').slice(0, 80) }; if (lfc.lineId) cp.lineId = lfc.lineId; if (rec('order.pieceCleared', ofc.id, cp, emp.id)) { toast('✓ Issue cleared'); detIssueFollow(ofc.id, lfc.lineId); } render(); syncNow(); } });
      return;
    }
    if (act === 'ov-unrack') { unrackAsk(b.dataset.id); return; }
    if (act === 'ov-cust') { ovCust = { id: b.dataset.id, q: '' }; render(); setTimeout(function () { var n = document.getElementById('ovcq'); if (n) n.focus(); }, 0); return; }
    if (act === 'ov-cust-x') { ovCust = { id: '', q: '' }; render(); return; }
    if (act === 'ov-cust-to') {
      var mvReady = function (vv, pl) { return pl.facts.filter(function (f) { if (f.type !== 'order.set') return false; var x = orderById(vv, f.key); return !!(x && x.status === 'ready' && !x.voided); }).map(function (f) { return f.key; }); };
      var mvId = b.dataset.id, mvTo = b.dataset.cid, mvV = function (vv) { return Object.assign({}, withAll(vv), { collections: logFold('collections') }); }, pre1 = V2.custadmin.orderMovePlan(mvV(views()), mvId, mvTo, {});
      if (pre1.refused) { toast(pre1.refused, true); return; }
      pinAsk({ title: '👤 Move ' + pre1.number + ' to ' + pre1.to + '?', sub: 'From ' + pre1.from + (pre1.moved > 1 ? ', with its ' + (pre1.moved - 1) + ' bag' + (pre1.moved > 2 ? 's' : '') : '') + '.' + (pre1.tags.length ? ' Its tag' + (pre1.tags.length > 1 ? 's' : '') + ' (' + pre1.tags.join(', ') + ') become' + (pre1.tags.length > 1 ? ' ' : 's ') + pre1.to + '’s.' : '') + (pre1.left.length ? ' Tag ' + pre1.left.join(', ') + ' belongs to someone else and stays theirs.' : '') + (mvReady(views(), pre1).length ? ' It is ready on the rack, so ' + pre1.to + ' gets the ready text now.' : ' Its ready text will go to ' + pre1.to + '.') + ' Nothing is charged and nothing is deleted.', ok: '👤 Move it', need: 'customers', gate: 'change customer ' + pre1.number,
        go: function (emp, v2) { var pl = V2.custadmin.orderMovePlan(mvV(v2 || views()), mvId, mvTo, { by: emp.name }); if (pl.refused) { toast(pl.refused, true); return; }
          var rdy = mvReady(views(), pl), ok = pl.facts.every(function (f) { return rec(f.type, f.key, f.payload, emp.id); }); ovCust = { id: '', q: '' }; if (ok) { toast('👤 ' + pl.number + ' is now ' + pl.to + '’s'); rdy.forEach(function (id) { readyTextNow(id); }); } render(); syncNow(); } });
      return;
    }
    if (act === 'ov-alter') { var va = views(), oa = orderById(va, b.dataset.id); if (!oa) return; var pa = { orderId: oa.id, where: OUT_TO_ALTER, note: 'out to alterations' }; if (oa.where) pa.from = oa.where; if (rec('order.moved', oa.id, pa)) toast('🧵 ' + oa.number + ' marked Out to Alterations'); render(); syncNow(); return; }
    if (act === 'ov-altback') { var vb = views(), ob = orderById(vb, b.dataset.id); if (!ob || ob.where !== OUT_TO_ALTER) return; if (rec('order.altBack', ob.id, { orderId: ob.id, via: 'order screen' })) toast('🏠 ' + ob.number + ' is back from alterations — in the shop'); render(); syncNow(); return; }
    if (act === 'ov-spot') { var vsp = views(), osp2 = orderById(vsp, b.dataset.id), lsp = osp2 && (osp2.lines || []).filter(function (x) { return x.lineId === b.dataset.l; })[0], on = b.dataset.on === '1'; if (!lsp) return;    
      if (rec('order.spotting', osp2.id, { orderId: osp2.id, lineIds: [lsp.lineId], on: on, via: 'order screen' })) toast(on ? '🧴 ' + osp2.number + ' · Piece ' + (Number(b.dataset.i) + 1) + ' is at spotting — it comes back when it is scanned onto a bay at Assembly' : '✓ ' + osp2.number + ' · Piece ' + (Number(b.dataset.i) + 1) + ' is back from spotting'); render(); syncNow(); return; }
    if (act === 'pin-cancel') { var pq = pinQ; pinQ = null; renderPin(); if (pq && typeof pq.cancel === 'function') pq.cancel(); return; }
    if (act === 'tk-close') { var tb = document.getElementById('ticketbox'); if (tb) { tb.className = ''; tb.innerHTML = ''; } return; }
    if (act === 'tk-print') { v = views(); var tko = orderById(v, b.dataset.id); if (tko) printTicket(tko, v, tko.status === 'received' && !tko.total, true); return; }
    if (act === 'ov-note') { v = views(); var nto = orderById(v, b.dataset.id); if (nto) ovNoteEdit(nto); return; }
    if (act === 'tk-alt-tags') { v = views(); var ato = orderById(v, b.dataset.id); if (ato) printAltTags(ato, v); return; }
    if (act === 'item-card') { itemCard(b.dataset.id, b.dataset.i); return; }
    if (act.indexOf('clk-') === 0) { clockAct(act); return; }
    if (act.indexOf('rt-') === 0) { if (act !== 'rt-all') ev.preventDefault(); routeAct(act, b); return; }
    if (act.indexOf('q-') === 0) { queueAct(act, b.dataset.id); return; }
    if (act === 'setup-rename') { if (S && !S.accessToken && window.confirm('Start over and give this device another name?')) { ls(KEY.id, null); location.reload(); } return; }
    if (act === 'dev-enroll') {
      fetch('/v2/dev/enroll', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ station: S.id }) }).then(function (r) { return r.json(); }).then(function (j) {
        if (j && j.token) { S.setAccess(j.token); toast('Connected (test hub)'); startSync(); render(); } else toast((j && j.refused) || 'This hub does not enroll tablets itself — ask the operator for a code.', true);
      }, function () { toast('Could not reach the hub', true); }); return;
    }
    if (act === 'card-cancel') { cardRunK().payReaderCancel(''); toast(V2.owncard.own() ? 'Cancelled — nothing was recorded' : 'Cancelled — the reader was told to stop'); return; }
    if (act === 'card-close') { cardBox(''); return; }
    if (act === 'card-own-yes' || act === 'card-own-no') {
      var o4 = document.getElementById('own-last4'), oa = document.getElementById('own-auth'), why1113 = V2.owncard.station().press(act === 'card-own-yes', { last4: o4 && o4.value, auth: oa && oa.value });
      if (why1113) { var ow = document.getElementById('own-why'); if (ow) { ow.textContent = '⚠ ' + why1113; ow.style.color = 'var(--warn)'; } } return; }
    if (act === 'card-free') { cardRunK().payReaderFree(Number(store()) || 1); return; }
    if (act.indexOf('pk-') === 0) { pkAct(act, b); return; }
    if (act.indexOf('ow-') === 0) { owedAct(act, b); return; }
    if (act.indexOf('ms-') === 0) { msgAct(act, b); return; }
    if (act.indexOf('bd-') === 0) { bdAct(act, b); return; }
    if (act.indexOf('sh-') === 0) { shAct(act, b); return; }
    if (act === 'cf-new') { if (!pick.pre && pick.q.trim()) { var nk = searchKit(); nk.state.params.cq = pick.q.trim(); nk.newCustomerPrompt(); return; } cfOpen('__new', pick.pre || {}); return; }
    if (act === 'cf-edit') { cfOpen(b.dataset.id); return; }
    if (act === 'ml-open') { window.go('msglog', { cid: b.dataset.id }); return; }
    if (act === 'cust-garm') { custGarm[b.dataset.id] = !custGarm[b.dataset.id]; renderCustomers(); return; }
    if (act === 'cust-qk') { var qkOn = !!document.querySelector('#main form[data-form="neworder"]'); custQk = { cid: b.dataset.id, v: !qkOn }; renderCustomers(); if (!qkOn) setTimeout(function () { var qf = document.querySelector('#main form[data-form="neworder"]'); if (qf) { qf.setAttribute('tabindex', '-1'); qf.focus(); } }, 0); return; }
    if (act === 'cust-prf') { custPrf[b.dataset.id] = !custPrf[b.dataset.id]; renderCustomers(); return; }
    if (act === 'cust-garment' && b.dataset.oid && itemCard(b.dataset.oid, b.dataset.i) !== false) return;
    if (act === 'cust-garment' && !b.dataset.id) return;
    if (act === 'cust-garment') { trail('garment', String(b.dataset.id), { hsl: String(b.dataset.id) });     if (op && op.tab === tab) op.tab = 'search'; tab = 'search'; srch.hsl = String(b.dataset.id); window.scrollTo(0, 0); render(); return; }
    if (act === 'qk-tick') { var qf = b.closest('form'); if (!qf) return; var nf = quickKeepRead(qf); nf.promise = ''; qk.f = nf; render(); return; }    
    if (act === 'qk-store') { cardBox(''); var qp = qkPick; qkPick = null; if (qp) { if (b.dataset.main === '1' && !mainStoreHere(qp.cid)) return; quickTake(qp.cid, qp.f, b.dataset.s); } return; }
    if (act === 'qk-same') { cardBox(''); var qs0 = qkSecond, os0 = views().orders.filter(function (x) { return x.id === b.dataset.id; })[0]; qkSecond = null; if (qs0 && os0) { var did0 = quickAddToTicket(os0, qs0.f); if (did0.length) { toast('📂 Added to ' + os0.number + ': ' + did0.map(function (d) { return d === 'note' ? 'the note' : '✂ alterations'; }).join(' and ')); syncNow(); } } qk = { cid: null, f: {} }; window.routeOrder(b.dataset.id); return; }
    if (act === 'qk-new') { cardBox(''); var qs = qkSecond; qkSecond = null; if (qs) quickTake(qs.cid, Object.assign({}, qs.f, { second: true }), qs.pickStore); return; }
    if (act === 'nt-again' || act === 'nt-ok') { cardBox(''); var np = ntPick; ntPick = null; if (np) tagRollAnswer(np, act); return; }
    if (act === 'tg-again' || act === 'tg-card' || act === 'tg-cust') { cardBox(''); var tp = tgPick; tgPick = null; if (tp) tagOwnerAnswer(tp, act); return; }
    if (act === 'dn-store') { cardBox(''); var dc = dnPick; dnPick = null; if (dc && b.dataset.main === '1' && !mainStoreHere(dc)) return; if (dc) { window.__xStorePick = { cid: dc, store: Number(b.dataset.s) }; window.newDetailOrder(dc); } return; }
    if (act === 'sr-back') { srch.hsl = null; renderSearch(); return; }
  });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && pinQ) { var pq1 = pinQ; pinQ = null; renderPin(); if (typeof pq1.cancel === 'function') pq1.cancel(); } });
  document.addEventListener('submit', function (ev) {
    var f = ev.target; if (!f.dataset || !f.dataset.form) return; ev.preventDefault();
    var d = formRead(f), kind = f.dataset.form, v = S ? views() : null, id = f.dataset.id;
    if (detDoorMoves(null, kind) && detDoorWait()) return;
    if (kind.indexOf('lab-') === 0) { laborSubmit(kind, d, id); return; }
    if (kind.indexOf('adm-') === 0) { passFirst(kind, function () { admSubmit(kind, d, id); }); return; }
    if (kind === 'newshop') { newShopSave(d); return; }
    if (kind === 'setup') { ls(KEY.id, String(d.get('id')).trim()); var sp0 = String(d.get('store') || ''); if (sp0) storePick(sp0); else ls(STORE_HOW, 'adopted'); boot(); return; }
    if (kind === 'token') { var tk0 = String(d.get('token')).trim();
      if (/^[A-Za-z0-9]{3}\s?[A-Za-z0-9]{3}$/.test(tk0)) { window.setupClaimAsk(tk0.replace(/\s/g, '').toUpperCase()); window.setupClaimDo(); return; }
      if (S.setAccess(tk0)) { toast('Connected'); startSync(); render(); } return; }
    if (kind === 'homescan') { var hcode = String(d.get('code') || '').trim(); f.reset(); homeScan(hcode); return; }
    if (kind === 'rackscan') { var rcode = String(d.get('code') || ''); f.reset(); rackScanNow(rcode); return; }
    if (kind === 'rk-undo') { var ucode = String(d.get('code') || '').trim(); f.reset(); if (!ucode) return; var uf = findScan(views(), ucode); if (!uf) { rk.msg = { kind: 'bad', text: '"' + ucode + '" not found — scan the order\'s barcode or type its ticket number' }; rk.undo = null; rk.unrack = null; render(); return; } rackUndoOpen(uf.order.id); return; }
    if (kind === 'asmscan') { var code = String(d.get('code') || ''); f.reset(); asmScanNow(code); return; }
    if (kind === 'settings') { V2.asmextras.kitFor([], [], {}).setScope(String(d.get('store')), store(), function (k2, val) { if (k2 === 'dcpos_store') ls(KEY.store, val); if (k2 === 'dcpos_allstores') ls('dcpos-v2-allstores', val === '1' ? '1' : null); });     ls(STORE_HOW, 'picked');     ls(PRINT_KEY, d.get('print') ? 'on' : null); ls(AGENT_KEY, d.get('useAgent') ? '1' : null);   var rp =!!d.get('routePhone'), wasRp = ls(ROUTE_PHONE_KEY) === '1'; ls(ROUTE_PHONE_KEY, rp ? '1' : null); toast(rp !== wasRp ? (rp ? '📌 This phone now opens straight to the route' : 'Route-phone pin removed') : 'Saved'); render(); return; }
    if (kind === 'pin') { pinCheck(String(d.get('pin') || '')); return; }
    if (kind === 'pksplit') { pkSplitTake(id, d); return; }
/* @hub — every other button, form and scan on the page, and the start (src/app/50-clicks-and-start.js) */
    if (kind === 'prepay') {
      var po = orderById(v, id); if (!po || po.voided || po.status === 'pickedup') { toast('Not available for this order', true); return; }
      V2.prepay.creditToOrders(po.custId, [po], v.money, v.orders).forEach(function (f) { rec(f.type, f.key, f.payload); });
      var v3 = views(), due = V2.prepay.orderOpen(po, v3.money); if (due <= 0) { toast('Already paid in full — store credit covered it'); render(); syncNow(); return; }
      var pa = V2.prepay.prepayAmount(String(d.get('amt') || '').replace(/[^0-9.]/g, ''), due); if (pa.refused) { toast(pa.refused, true); return; }
      var full = pa.cents >= due, hw = String(d.get('how')), how2 = hw === 'check' ? 'check' : hw === 'card' ? 'card' : 'cash';
      var cpr = how2 === 'cash' ? V2.prepay.cashPrepay(pa.cents, due) : null; if (cpr) { pa = { cents: cpr.cents }; full = cpr.full; }
      var takePre = function (cp) { var pp = { custId: po.custId, cents: pa.cents, method: how2, orderId: po.id, prepay: true, full: full, store: store() }; if (cp) pp.cp = cp;
        var pf = [{ type: 'payment.taken', key: po.custId, payload: pp }]; if (cpr && cpr.roundCents) pf = V2.money.cashRoundFacts(pf, { roundCents: cpr.roundCents, owed: pa.cents, custId: po.custId, orderId: po.id, store: store() });
        var took = pf.every(function (x) { return rec(x.type, x.key, x.payload); });
        render(); syncNow();
        var rnd = cpr ? cpr.roundCents : 0, cashIn = cpr ? cpr.payCents : pa.cents;
        if (took) pkPaidScreen(function (k) { var vN = views(), oN = orderById(vN, po.id) || po; k.prepayStash(k.orderById[po.id], k.custById[po.custId], rnd / 100, cashIn / 100); return k.prepayPaidHtml(po.id, cashIn / 100, how2 === 'check' ? 'Check' : how2 === 'card' ? 'Card' : 'Cash', (cp && cp.retref) || '', V2.prepay.orderOpen(oN, vN.money) / 100, k.orderById[po.id], rnd / 100); }, false); };
      if (how2 === 'card') { var pc = v.customers.filter(function (x) { return x.id === po.custId; })[0]; runCard(pa.cents, { cid: po.custId, orderId: po.id, who: custName(pc) }).then(function (res) { if (res) { var pcp = { orderid: String(res.orderid || uid('x')).slice(0, 24), retref: res.ref || '', last4: res.last4 || '' }; if (res.brand) pcp.brand = String(res.brand).slice(0, 20); if (res.auth) pcp.auth = String(res.auth).slice(0, 40); takePre(pcp); } });     return; }
      takePre(null); return;
    }
    if (kind === 'owcheck') { var ocn = String(d.get('no') || '').trim(); if (!ocn) { toast('Enter the check number', true); return; } if (!pkDrawer(views())) { toast('Count the drawer in first', true); return; } if (owedMoved(id)) return; owedRecord(id, 'check', { checkNo: ocn }); return; }
    if (kind === 'pkpnp') { var why = String(d.get('reason') || '').trim(), ini = String(d.get('initials') || '').trim().toUpperCase(); if (!why) { toast('A comment is required to release unpaid', true); return; } if (!pkIsOwner(views()) && !ini) { toast('🤝 Initial the follow-up promise to release unpaid', true); return; } pkUnpaid(id, why, ini); return; }
    if (kind === 'pkcheck') {
      var cno = String(d.get('no') || '').trim(); if (!cno) { toast('Enter the check number', true); return; }
      if (!d.get('idok') && chkArmed !== id) { chkArmed = id; toast('You have not confirmed the DL #, DOB & expiration are written on the check — tick it, or press Complete again to go on', true); return; }
      chkArmed = null; pkComplete(id, 'check', null, 0, { checkNo: cno }); return;
    }
    if (kind === 'pkcash') {
      var got = Math.round((Number(String(d.get('got') || '').replace(/[^0-9.]/g, '')) || 0) * 100), pv = views(), pc2 = pv.customers.filter(function (x) { return x.id === id; })[0]; if (!pc2) return;
      var pl2 = pkPlan(pc2, pv, 'cash'); if (pl2.refused) { toast(pl2.refused, true); return; }
      var pr2 = pkCashRnd(pl2, id); if (got < pr2.payCents) { toast('That is less than the ' + money(pr2.payCents) + ' due', true); return; }
      pkComplete(id, 'cash', null, 0, { got: got }); return;
    }
    if (kind === 'refund') {
      var ro = orderById(v, id), rp2 = ro ? refundPay(v, ro) : null; if (!ro || !rp2) { toast('No payment to refund on this order', true); return; }
      var rwhy = String(d.get('reason') || '').trim(), rob = V2.refund.orderBack(v.money.payments, rp2, ro.id, v.orders), ravail = rob.cents;
      var rdp = V2.pickup.directRefundPlan(ro, { mode: String(d.get('rfmode') || 'order'), lineIds: Array.prototype.slice.call(f.querySelectorAll('input[name=rfitem]:checked')).map(function (x) { return x.value; }), availCents: ravail, roundCents: rob.round, rate: taxRate(v, ro.store), reason: rwhy, reqId: uid('rf')   });
      if (rdp.refused) { toast(rdp.refused, true); return; }
      var ramt = rdp.cents;
      pinAsk({ title: 'Refund ' + money(ramt) + ' — ' + ro.number, sub: 'Back to the original ' + (rp2.method === 'card' ? 'card ····' + ((rp2.cp && rp2.cp.last4) || '????') : rp2.method) + '. There is no way to send a refund anywhere else.', ok: 'Refund', ownerOnly: true, ownerMsg: 'Refunds are owner-only', gate: 'refund ' + ro.number,
        go: function (owner) {
          if (refunding[rp2.id]) { toast('↩ This refund is already going through — nothing was sent twice'); return; }
          if (!pkRefundStillSo(id, rp2.id, rdp)) { render(); return; }
          var done = function (cp) { var ff = V2.refund.refundFactsAll(rp2.method === 'cash' ? views().money.payments : [], rp2, ro, ramt, rwhy, cp, store(), rp2.method === 'cash' ? views().orders : null  );
            var dp = Object.assign({}, rdp.fact.payload, { by: String(owner.name || '—').slice(0, 80), byId: owner.id }); if (cp && cp.retref) dp.txn = String(cp.retref).slice(0, 64);
            if (ff.every(function (x) { return rec(x.type, x.key, x.payload, owner.id); }) && rec('order.refundPaid', ro.id, dp, owner.id)) toast('↩ Refunded ' + money(ramt) + ' — now choose what happens to ' + ro.number);
            render(); syncNow(); };
          if (rp2.method !== 'card') { done(null); return; }
          if (!(rp2.cp && rp2.cp.retref)) { toast('This card payment has no CardPointe reference — refund it in CardPointe, then record it', true); return; }
          refunding[rp2.id] = true; cardBox('<h2>↩ Refunding…</h2><p>Sending ' + money(ramt) + ' back to card ····' + esc(rp2.cp.last4 || '') + '</p>');
          payHub('refund', { ref: rp2.cp.retref, amount: ramt, store: payMidStore(rp2), idem: 'refund|' + rp2.id + '|' + ramt + '|' + (rp2.refunded || 0), context: { orderId: ro.id } }, owner).then(function (j) {
            delete refunding[rp2.id]; cardBox('');
            if (j && j.off) { toast(j.error || 'Card refunds are switched off on the hub — nothing was refunded. Ask the owner to turn card payments back on.', true); return; }
            var r = (j && j.result) || {}; if (!j || j.netFail || r.status !== 'approved') { toast('❌ ' + (r.message || (j && j.error) || 'Refund failed — nothing is known to have moved; check the card events before retrying'), true); return; }
            done({ retref: r.ref || '' });
          });
        } });
      return;
    }
    if (kind === 'clkack') {
      var cw = clkWho(v); if (!cw) { render(); return; }
      var apin = V2.staff.pinText(d.get('pin')); f.reset();
      if (!V2.staff.hasPin(cw)) { toast('No PIN on file for ' + cw.name, true); return; }
      if (pinLocked()) return;
      V2.staff.pinHash(apin, cw.pin.salt, V2.staff.pinIter(cw.pin)).then(function (hh) {
        if (hh !== cw.pin.hash) { toast('That PIN doesn\'t match ' + String(cw.name).split(' ')[0], true); pinWrong(apin); return; }
        pinRehash(cw, apin);
        var v5 = views(), owedA = pendingAcks(v5, cw.id), atA = Date.now();
        V2.payroll.signed(owedA, cw.name, atA).forEach(function (a) { rec('punch.ack', a.ackId, a, cw.id); });
        if (!openShifts(v5)[cw.id] && rec('clock.in', cw.id, { empId: cw.id, at: atA }, cw.id)) toast(cw.name + ' — signed off ' + owedA.length + ' change' + (owedA.length === 1 ? '' : 's') + ' · shift started');
        var thenGo = clk && clk.then; clk = null; if (!thenGo && tab !== 'home') openTab('home'); else render(); syncNow(); if (thenGo) thenGo();
      }); return;
    }
    if (kind === 'clock') {
      var cpin = String(d.get('pin') || ''); f.reset();
      if (pinLocked()) return;
      V2.staff.empByPin(cpin, v.staff.employees).then(function (e) {
        if (!e) { rec('staff.refused', 'refused', { gate: 'time clock', why: 'pin' }); toast('PIN not recognized (or that login is disabled)', true); pinWrong(cpin); return; }
        pinRehash(e, cpin);
        var vw = views(), we = V2.employees.emp(vw.staff, e.id); if (!we) return;
        var clkOpen = function () { clk = { empId: e.id, at: Date.now() }; render(); var b = document.querySelector('.clock-me .go'); if (b) b.focus(); };
        staffKit(vw, { emp: we, clockOutScreen: function () { clkOpen(); clockGoodbye(vw, we); }, clockInWelcome: function () { clkOpen(); if (!pendingAcks(vw, e.id).length) clockWelcome(vw, we); } }).empHubPunch();
      }); return;
    }
    if (kind === 'void') {
      var vo = orderById(v, id), vreason = String(d.get('reason') || '').trim(); if (!vo || !vreason) return;
      var vbad = V2.discountvoid.voidCheck(vo, paidOn(v, vo));
      if (vbad) { toast(vbad === 'Refund the money first' ? vo.number + ' has ' + money(paidOn(v, vo)) + ' paid on it — refund the money first; it can\'t just be voided' : vbad, true); return; }
      pinAsk({ title: 'Void ' + vo.number + ' — ' + money(vo.total), sub: 'The owner\'s PIN voids it now. Anyone else: your PIN sends the owner a request with this reason (' + vreason + ').', ok: 'Void, or send the request',
        gate: 'VOID ' + vo.number, go: function (emp, v2) {
          var o3 = orderById(v2, id); if (!o3) return;
          if (V2.staff.isOwner(emp)) { if (rec('order.voided', id, { orderId: id, reason: vreason.slice(0, 200) }, emp.id)) toast('⛔ ' + o3.number + ' voided'); }
          else if (o3.voidReq && o3.voidReq.status === 'pending') toast('A void request for ' + o3.number + ' is already pending');
          else if (rec('order.voidRequested', id, { orderId: id, reason: vreason.slice(0, 200), by: emp.name.slice(0, 80), byId: emp.id }, emp.id)) toast('📨 Void request for ' + o3.number + ' sent to the owner');
          render();
        } });
      return;
    }
    if (kind === 'custprefs') {
      var np = {}; ['starch', 'starchSplit', 'pants', 'spotting', 'shirt', 'jeans'].forEach(function (k) { var x = String(d.get(k) || '').trim(); if (x) np[k] = x.slice(0, 60); });
      var nr = String(d.get('reminders') || '').split('\n').map(function (x) { return x.trim().slice(0, 500); }).filter(Boolean).slice(0, 20);
      if (rec('customer.edited', id, { custId: id, set: { prefs: np, reminders: nr } })) toast('Preferences saved');
      render(); syncNow(); return;
    }
    if (kind === 'neworder') { quickTake(id, quickRead(f)); return; }
    if (kind === 'refundreq') {
      var orf = orderById(v, id), rpf = orf ? refundPay(v, orf) : null; if (!orf || !rpf) { toast('No payment to refund on this order', true); return; }
      var rmode = String(d.get('rfmode') || 'order'), rids = Array.prototype.slice.call(f.querySelectorAll('input[name=rfitem]:checked')).map(function (x) { return x.value; }), rwhy2 = String(d.get('reason') || '');
      var opts = { mode: rmode, lineIds: rids, availCents: V2.refund.orderBack(v.money.payments, rpf, orf.id, v.orders).cents  , roundCents: V2.refund.orderBack(v.money.payments, rpf, orf.id, v.orders).round  , rate: taxRate(v, orf.store), reason: rwhy2, reqId: uid('rr'), payId: rpf.id   };
      var pre = V2.refund.requestPlan(orf, opts); if (pre.refused) { toast(pre.refused, true); return; }
      pinAsk({ title: 'Request a refund — ' + orf.number, sub: money(pre.fact.payload.cents) + ' · ' + pre.fact.payload.reason + '. Nothing is refunded until the owner approves.', ok: '📨 Send request to owner', gate: 'refund request ' + orf.number,
        go: function (emp, v2) { var o2 = orderById(v2, id); opts.by = emp.name; opts.byId = emp.id; var pl = V2.refund.requestPlan(o2, opts); if (pl.refused) { toast(pl.refused, true); return; }
          if (rec(pl.fact.type, pl.fact.key, pl.fact.payload, emp.id)) toast('📨 Refund request for ' + o2.number + ' sent to the owner'); render(); syncNow(); } });
      return;
    }
    if (kind === 'pieceflag') {
      var ofl = orderById(v, id), ifl = Number(f.dataset.i), lfl = ofl && (ofl.lines || [])[ifl], nfl = String(d.get('note') || '').trim().slice(0, 300); if (!lfl) return;
      if (!nfl) { toast('Type the issue first', true); return; }
      var doFlag = function (emp) { var fp = { orderId: ofl.id, index: ifl, note: nfl, by: String(emp.name || '—').slice(0, 80) }; if (lfl.lineId) fp.lineId = lfl.lineId; if (rec('order.pieceFlagged', ofl.id, fp, emp.id)) { ovFlag = null; toast('⚠️ Flagged — a manager will see this'); detIssueFollow(ofl.id, lfl.lineId); } render(); syncNow(); };
      var meFl = op && op.tab === tab ? V2.employees.emp(v.staff, op.empId) : null;
      if (meFl) doFlag(meFl); else pinAsk({ title: 'Flag ' + ofl.number + ' · Piece ' + (ifl + 1), sub: '“' + nfl + '”', ok: '⚠️ Flag this piece', gate: 'flag ' + ofl.number, go: doFlag });
      return;
    }
    if (kind === 'splitoff') {
      var osp = orderById(v, id); if (!osp) return;
      var idxs = Array.prototype.slice.call(f.querySelectorAll('input[name=sp]:checked')).map(function (x) { return Number(x.value); });
      var plan = V2.split.splitPlan(osp, idxs, { promise: String(d.get('promise') || ''), why: String(d.get('why') || ''), mode: String(d.get('mode') || '') || null, newId: uid('o'), number: nextNumber(v), rate: taxRate(v, osp.store), today: new Date().toISOString().slice(0, 10), spotting: !!d.get('tospot'), money: v.money });
      if (plan.refused) { toast(plan.refused, true); return; }
      if (plan.ask) { toast('These pieces are already finished — pick: keep them ready on their own ticket, or back into production', true); return; }
      var okAll = plan.facts.every(function (fx) { return rec(fx.type, fx.key, fx.payload); });
      var kid = plan.facts[0].payload; if (okAll) toast('✂️ ' + plan.moved + ' piece' + (plan.moved !== 1 ? 's' : '') + ' → ' + kid.number + (plan.finished ? ' (kept finished)' : ', due ' + V2.usdates.usDay(kid.promise)) + (plan.facts.some(function (fx) { return fx.type === 'order.spotting'; }) ? ' · 🧴 at spotting' : ''), !okAll);
      if (okAll) asmS.split = null;
      if (okAll) splitAfter(osp, kid.orderId);
      render(); syncNow(); return;
    }
    if (kind === 'unasm') {
      var ou = orderById(v, id), why = String(d.get('why') || '').trim().slice(0, 200); if (!ou) return;
      if (ou.status === 'split') { toast('📦 ' + ou.number + ' was split into bags — un-assemble those, the clothes are on them', true); return; }
      if (!(ou.status === 'assembled' || ou.status === 'ready')) { toast(ou.number + ' is already in production (' + ou.status + ')', true); return; }
      pinAsk({ title: 'Un-assemble ' + ou.number + '?', sub: 'It goes back to In Process and must be scanned into a bay again.' + (ou.where ? ' Its rack spot ' + ou.where + ' is freed.' : '') + ' No money moves and nothing is deleted.', ok: 'Send back to production', needAny: ['unrack', 'void'], gate: 'un-assemble ' + ou.number,
        go: function (emp) { if (rec('order.unassembled', id, { orderId: id, reason: why || 'un-assembled', by: String(emp.name || '—').slice(0, 80) }, emp.id)) toast('↩ ' + ou.number + ' is back in production'); render(); syncNow(); } });
      return;
    }
    if (kind === 'btp') {
      var ob = orderById(v, id), note = String(d.get('why') || '').trim().slice(0, 200); if (!ob) return;
      var ek = V2.ar.kitFor(v.pricebook, v.orders, v.customers, v.money, logFold('till'), logFold('collections'), {}), ar0 = Math.max(0, ek.orderARnet(ek.orderById[id] || null));
      pinAsk({ title: 'Back into process — ' + ob.number, sub: 'Sends it back into production (needs re-assembly) and clears its ready / picked-up status' + (ar0 > 0.005 ? ', and removes ' + money(Math.round(ar0 * 100)) + ' from their A/R (owner only)' : '') + '.', ok: '↩ Send back into process', needAny: ['unrack', 'void'], ownerOnly: ar0 > 0.005, ownerMsg: 'This order carries ' + money(Math.round(ar0 * 100)) + ' on A/R — pulling it back clears that debt, so it is the owner\'s', gate: 'back into process ' + ob.number,
        go: function (emp) {
          var kk = V2.ar.kitFor(views().pricebook, views().orders, views().customers, views().money, logFold('till'), logFold('collections'), {}), plan = V2.ar.clearOrderPlan(kk, id, { by: emp.name, at: Date.now() });
          if (plan.arCents > 0 && emp.role !== 'owner') { toast('🔒 This order carries A/R — owner only', true); return; }
          var bp = { orderId: id, reason: note, by: String(emp.name || '—').slice(0, 80) }; if (plan.arCents > 0) bp.arCleared = plan.arCents;
          if (!rec('order.backToProcess', id, bp, emp.id)) return;
          plan.facts.forEach(function (f) { rec(f.type, f.key, f.payload, emp.id); });
          toast('↩ ' + ob.number + ' back into process' + (plan.arCents > 0 ? ' · ' + money(plan.arCents) + ' off A/R' : '')); render(); syncNow(); } });
      return;
    }
    if (kind === 'tfixrem') { tfixRemSave(id, f.dataset.rem, d.get('text')); return; }
    if (kind === 'ticketfix') { tfixSave(id); return; }
    if (kind === 'movestore') {
      var om2 = orderById(v, id), sid = String(d.get('store') || ''); if (!om2 || !sid || sid === String(om2.store)) return;
      var mv = asmXKit(v).moveStore(id, sid), okMv = !!mv; (mv ? mv.facts : []).forEach(function (f) { if (okMv) okMv = rec(f.type, f.key, f.payload); });
      if (okMv) { var rtx = mv.retax, rtOk = !!(rtx && rtx.fact) && rec(rtx.fact.type, rtx.fact.key, rtx.fact.payload); toast(mv.said + moveTaxSaid(rtx, rtOk)); if (mv.text) readyTextNow(id); }
      render(); syncNow(); return;
    }
    if (kind === 'promise') { var pd = String(d.get('promise') || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(pd)) { toast('Pick a date', true); return; } promKit().setPromise(id, pd, 1); return; }    
    if (kind === 'ready') { if (spotGate(id)) return; var wh = String(d.get('where')).trim();     if (!V2.rack.realSpot(wh)) { toast('Ready has to say where the clothes are', true); return; } if (rec('order.ready', id, { orderId: id, where: wh.slice(0, 40) })) { toast('Ready'); readyTextNow(id); } render(); syncNow(); return; }
    if (kind === 'dopen') { var c1 = toCents(d.get('counted')), fl1 = Math.round(drawerKit(views()).drawerFloatTarget() * 100); if (!(c1 >= 0)) { toast('Enter the count', true); return; }
      pinAsk({ title: 'Open the drawer — counted ' + money(c1), ok: 'Open the drawer', need: 'drawer', gate: 'drawer open', go: function (emp) { if (rec('drawer.opened', store(), { store: store(), float: fl1, counted: c1 }, emp.id)) toast(c1 === fl1 ? 'Drawer opened at ' + money(fl1) : 'Opened at ' + money(fl1) + ' — your count ' + money(c1) + ' is flagged'); render(); } }); return; }
    if (kind === 'dclose') { var c2 = toCents(d.get('counted')); if (!(c2 >= 0)) { toast('Enter the count', true); return; }
      pinAsk({ title: 'Close the drawer — counted ' + money(c2), ok: 'Close the drawer', need: 'drawer', gate: 'drawer close', go: function (emp) {
        drawerCloser = { id: emp.id, name: emp.name, at: Date.now() };
        if (rec('drawer.closed', store(), { store: store(), openedId: id, counted: c2 }, emp.id)) {
          toast('Drawer closed');
          var vd = views(), dd = vd.money.drawers.filter(function (x) { return x.id === id; })[0];
          if (dd && !dd.open) setTimeout(function () { try { if (window.__closeDay && (Date.now() - (window.__closeDay.at || 0)) < 30 * 60000) { window.closeDayAfterDrawer(); } else { window.__closeDay = null; window.drawerProdAsk(); } } catch (e) {} }, 0);
          if (dd && !dd.open) { var kd = V2.reports.kitFor(vd.pricebook, vd.orders, vd.customers, vd.money, logFold('till'), {}, { store: store(), who: emp.name }); sendToPrinter({ text: V2.reports.depositSlip(kd, dd), rack: '', qr: '', store: Number(store()), copies: 1 }, true); }
        }
        render(); } }); return; }
  });

  if (!V2) { main('<div class="card"><h2 class="bad">The app did not load</h2></div>'); return; }
  try { boot(); } catch (e) { bootFailed(e); }
})();
