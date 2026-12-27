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
