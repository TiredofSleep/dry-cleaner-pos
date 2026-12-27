/* @screen @startup @quick — back, tabs and fields by key, and signing out (src/keys/02-moves.js) */
/* @keyboard @screen — counter hardening */
function hardenUI(){
(function hardenUI(){ try{
  document.addEventListener('contextmenu',function(e){ var t=e.target; if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable)) return; e.preventDefault(); },false);
  document.addEventListener('keydown',function(e){ var k=(e.key||'').toLowerCase();
    if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&(k==='u'||k==='s')){ e.preventDefault(); }
    else if((e.ctrlKey||e.metaKey)&&e.shiftKey&&(k==='i'||k==='j'||k==='c')){ e.preventDefault(); }
  },false);
  var st=document.createElement('style'); st.textContent='body{-webkit-user-select:none;-ms-user-select:none;user-select:none}input,textarea,[contenteditable],.selectable{-webkit-user-select:text;-ms-user-select:text;user-select:text}'; document.head.appendChild(st);
}catch(e){} })();
}
/* @nav — the phone's back gesture steps back one screen inside the app instead of leaving it */
function backGesture(){
    if(!(window.history && history.pushState)) return;
    var armed=function(){ try{ return !!(history.state && history.state.posTop); }catch(e){ return false; } };
    var arm=function(){ try{ if(!armed()) history.pushState({posTop:1}, ''); }catch(e){} };
    window.addEventListener('popstate', function(ev){ if(ev && ev.state && ev.state.posTop) return; arm(); try{ goBack(); }catch(e){} });
    document.addEventListener('pointerdown', arm, true); document.addEventListener('keydown', arm, true);
}
/* @nav @startup — remember the screen someone is on when the app is hidden or closed, so a reload lands them back there */
function keepScreenArm(){
  (function(){ function keepScreen(){ try{ if(state.employeeId && state.screen && state.screen!=='home'){ sessionStorage.setItem('dcpos_resume', JSON.stringify({screen:state.screen, params:state.params||{}})); } }catch(e){} }
    try{ window.addEventListener('pagehide', keepScreen); document.addEventListener('visibilitychange', function(){ if(document.hidden) keepScreen(); }); }catch(e){} })();
}
/* @pickup @keyboard @render — the '1 Cash · 2 Check · 3 Card' hint under the tender buttons when money is due */
function tenderHint(due){
  var h=''; if(due>0) h+='<div class="muted" style="margin-top:10px;text-align:right;font-size:12.5px;letter-spacing:.3px">⌨ press <b>1</b> Cash · <b>2</b> Check · <b>3</b> Card</div>'; return h;
}
  return { esc: esc, noHist: noHist, STAY_MS: STAY_MS, stayBegin: stayBegin, stayEnd: stayEnd, saveSession: saveSession, restoreSession: restoreSession, pinPadHTML: pinPadHTML, pinPadKey: pinPadKey, askText: askText, homeTiles: homeTiles, quickResultsHTML: quickResultsHTML, quickNav: quickNav, hslPick: hslPick, armQuickForm: armQuickForm, quickArmHi: quickArmHi, goBack: goBack, searchInput: searchInput, searchScan: searchScan, searchPopup: searchPopup, searchPopupNav: searchPopupNav, pickupReceiptKeys: pickupReceiptKeys, f9Reprint: f9Reprint, reprintPrompt: reprintPrompt, reprintScan: reprintScan, f12Complete: f12Complete, v1Keys: v1Keys, hardenUI: hardenUI, backGesture: backGesture, keepScreenArm: keepScreenArm, tenderHint: tenderHint };
}
const TILE_TAB = { quick: ['customers', 'quick'], detail: ['detail'], assemble: ['assemble'], rack: ['rack'], pickup: ['customers', 'pickup'], quote: ['quote'], search: ['search'], checklist: ['checklist'], routehome: ['route'], messages: ['messages'], ardash: ['owed'] };
/* @nav */
function tileTab(s) { const t = TILE_TAB[s]; return t ? { tab: t[0], door: t[1] || null } : null; }
const SEL = {
  '.btn.green': '.btn.green, button.go',
  '.btn.green.big': '.btn.green.big, button.go.big, [data-act="det-save"]:not([disabled]), [data-act="det-piece-done"]',
  'button[onclick*="payCashCalc"]': '[data-act="pk-mode"][data-mode="cash"]',
  'button[onclick*="payCheck"]': '[data-act="pk-mode"][data-mode="check"]',
  'button[onclick*="payCardOnFileAtPickup"], button[onclick*="payCard("]': '[data-act="pk-pay"][data-how="card"]'
};
/* @keyboard @port */
function selFor(s) { return SEL[s] || s; }
const QUICK = { qpress: 'press', qhh: 'hh', qwf: 'wf', qrush: 'rush', qalt: 'alt', qcm: 'note' };
/* @quick @keyboard @port */
function quickField(form, id) {
  const name = QUICK[id]; if (!form || !name) return null;
  const el = require('./boxes.js').byName(form, name); if (!el || el.disabled) return null;    
  if (id !== 'qwf' || el.type !== 'checkbox') return el;
  return { get value() { return el.checked ? '1' : ''; }, set value(v) { el.checked = Number(v) > 0; }, get style() { return (el.parentNode && el.parentNode.style) || el.style; } };
}
/* @nav @keyboard */
function cardSide(n) { const s = n.focus || (n.hb ? 'quick' : null) || n.door || (n.tender ? 'pickup' : 'quick'); return s === 'pickup' ? 'pickup' : 'quickform'; }
/* @nav @port */
function screenOf(n) {
  n = n || {}; const t = n.tab || 'home';
  if (n.look) return 'quicklook';
  if (t === 'customers') return n.order ? 'order' : n.cust ? cardSide(n) : 'quick';
  if (t === 'search') return n.hsl ? 'garment' : 'search';
  if (t === 'detail') return !n.det ? 'detailList' : n.det.mode === 'pick' ? 'detailPick' : n.det.mode === 'piece' ? 'detailPiece' : 'detail';
  if (t === 'assemble') return n.asm ? 'assembleAsk' : 'assemble';
  if (t === 'route') return n.rt && n.rt.door ? 'routeConfirm' : n.rt && n.rt.cid ? 'routeStop' : 'routehome';
  if (t === 'messages') return n.ml ? 'msglog' : 'messages';
  if (t === 'owed') return n.owedSub ? 'arcollect' : 'ardash';
  if (t === 'clock') return 'timeclock';
  return t;
}
/* @nav @keyboard — the one screen behind this one */
function backStep(n) {
  n = n || {}; const t = n.tab || 'home';
  if (n.look) return { screen: screenOf(Object.assign({}, n, { look: null })), step: 'qs-back' };
  if (t === 'customers') return n.order ? { screen: 'customer', step: 'ov-back' } : n.cust ? (n.from === 'search' ? { screen: 'search', step: 'sr-cust-back' } : { screen: 'quick', step: 'cust-list' }) : null;
  if (t === 'search') return n.hsl ? { screen: 'search', step: 'sr-back' } : null;
  if (t === 'detail') return !n.det ? null : n.det.mode === 'pick' ? { screen: 'detailPiece', step: 'det-back' } : n.det.mode === 'piece' ? { screen: 'detail', step: 'det-piece-done' } : { screen: n.det.from === 'detail' ? 'detailList' : 'customer', step: 'det-close' };
  if (t === 'assemble') return n.asm ? { screen: 'assemble', step: n.asm === 'pick' ? 'as-pick-cancel' : 'as-ask-cancel' } : null;
  if (t === 'route') return n.rt && n.rt.door ? { screen: n.rt.cid ? 'routeStop' : 'driver', step: 'rt-out' } : n.rt && n.rt.cid ? { screen: 'routehome', step: 'rt-back' } : null;
  if (t === 'messages') return n.ml ? { screen: 'messages', step: 'ml-back' } : null;
  if (t === 'owed') return n.owedSub ? { screen: 'ardash', step: 'ow-back' } : null;
  return null;
}
/* @nav @port */
function stackOf(n) { const b = backStep(n); return b ? [{ screen: 'home', params: {} }, { screen: b.screen, params: { step: b.step } }] : []; }
/* @nav @port */
function paramsOf(n, ctx) {
  const p = { cid: n.cust || null, orderId: n.order || (n.det && n.det.orderId) || null, v2: n };
  if (n.hb) p.hb = true;
  Object.defineProperty(p, 'cq', { enumerable: true, get: function () { return n.q || ''; }, set: function (v) { if (ctx.setQuery) ctx.setQuery('q', v); } });
  Object.defineProperty(p, 'sq', { enumerable: true, get: function () { return n.sq || ''; }, set: function (v) { if (ctx.setQuery) ctx.setQuery('sq', v); } });
  return p;
}
/* @quick @keyboard — the highlighted row in the customer box */
function quickHi(hi, n) { return (hi == null || hi < 0) ? (n ? 0 : -1) : hi; }
/* @print @bag @port */
function v1Bagged(orders, id) {
  const all = orders || [], o = all.filter(function (x) { return x.id === id; })[0]; if (!o) return null;
  const bags = (o.childOrders || []).map(function (cid) { return all.filter(function (x) { return x.id === cid; })[0]; }).filter(function (b) { return b && !b.voided; });
  return { id: o.id, number: o.number, customerId: o.custId, splits: bags.map(function (b) { return { id: b.id, number: b.number, lineIdx: (b.lines || []).map(function (l, i) { return i; }) }; }) };
}
/* @startup @storage */
function v2Session(ss) { const P = 'dcpos-v2:'; return { getItem: function (k) { return ss ? ss.getItem(P + k) : null; }, setItem: function (k, v) { if (ss) ss.setItem(P + k, v); }, removeItem: function (k) { if (ss) ss.removeItem(P + k); } }; }
/* @nav @port */
function liveState(ctx, stayWho) {
  let held = null;
  const nav = function () { return (ctx.nav && ctx.nav()) || { tab: 'home' }; };
  const hold = function () { if (!held) { held = {}; Promise.resolve().then(function () { held = null; }); } return held; };
  const st = {};
  const prop = function (name, read) { Object.defineProperty(st, name, { enumerable: true, get: function () { return held && name in held ? held[name] : read(nav()); }, set: function (v) { hold()[name] = v; } }); };
  prop('screen', screenOf); prop('params', function (n) { return paramsOf(n, ctx); }); prop('navStack', stackOf);
  prop('employeeId', function (n) { return n.emp || stayWho() || null; }); prop('asmLast', function (n) { return n.asmLast || null; });
  return { state: st, take: function () { const h = held; held = null; return h; }, reset: function () { held = null; } };
}
/* @keyboard — the first button a selector names that a person can see and press */
function liveFirst(root, sel) {
  if (!root.querySelectorAll) return root.querySelector(sel);
  const all = root.querySelectorAll(sel);
  for (let i = 0; i < all.length; i++) { const el = all[i]; if (el.disabled) continue; if (el.closest && el.closest('details:not([open])')) continue; if (el.closest && el.closest('.det-step, .ret-card')) continue; if (el.getAttribute && el.getAttribute('data-entry') === 'keyed') continue; return el; }
  return null;
}
/* @keyboard @port */
function docShim(ctx, quick) {
  const d = ctx.document, w = ctx.window || {}, none = { innerHTML: '', querySelector: function () { return null; } };
  const scope = function (root) { return root ? { get innerHTML() { return root.innerHTML; }, querySelector: function (s) { return liveFirst(root, selFor(s)); } } : null; };
  const popupResults = function (el) {
    if (!el) return null;
    return { get innerHTML() { return el.innerHTML; }, set innerHTML(h) { el.innerHTML = h; },
      addEventListener: function (type, fn, cap) { el.addEventListener(type, function (ev) { const top = ctx.topBox && ctx.topBox(); if (!top || !top.querySelector || !top.querySelector('#spResults')) return; fn(ev); }, cap); } };
  };
  const shim = {
    getElementById: function (id) {
      if (id === 'modalRoot') return scope(ctx.topBox && ctx.topBox()) || none;
      if (id === 'app') return scope(ctx.appRoot ? ctx.appRoot() : d.getElementById('main'));
      if (QUICK[id]) return quickField(ctx.quickForm && ctx.quickForm(), id);
      if (id === 'spResults') return popupResults(d.getElementById(id));
      return d.getElementById(id);
    },
    querySelector: function (s) { return d.querySelector(selFor(s)); },
    createElement: function (t) { return d.createElement(t); },
    addEventListener: function (type, fn, cap) { if (quick.arming && type === 'keydown') { quick.fn = fn; return; } if (cap === true && w.addEventListener) w.addEventListener(type, fn, true); else d.addEventListener(type, fn, true); },
    removeEventListener: function (type, fn, cap) { if (fn && fn === quick.fn) { quick.fn = null; return; } if (cap === true && w.removeEventListener) w.removeEventListener(type, fn, true); else d.removeEventListener(type, fn, true); }
  };
  ['activeElement', 'head', 'body', 'hidden', 'visibilityState'].forEach(function (k) { Object.defineProperty(shim, k, { get: function () { return d[k]; } }); });
  return shim;
}
/* @keyboard @nav */
function kitFor(ctx) {
  const win = ctx.window || {}, quick = { fn: null, cid: null, arming: false };
  let who = null, door = null, doorWant = null, installed = false;
  const stayOn = function () { return !!(win.__stayLoggedIn && win.__stayUntil && Date.now() < win.__stayUntil); };
  const st = liveState(ctx, function () { return stayOn() ? who : null; });
  const sk = function (name, dflt) { return function () { const k = ctx.search && ctx.search(); return k && k[name] ? k[name].apply(null, arguments) : dflt; }; };
  const call = function (name) { return function () { if (ctx[name]) return ctx[name].apply(null, arguments); }; };
  const DB = {}; Object.defineProperty(DB, 'employees', { get: function () { return ctx.employees ? ctx.employees() : []; } });
  /* @nav @keyboard */
  const navTile = function (s) { const t = tileTab(s); if (!t) return false; doorWant = t.door ? { door: t.door, tab: t.tab, at: Date.now() } : null; if (ctx.openTab) ctx.openTab(t.tab); return true; };
  const k = kit({ state: st.state, DB: DB, window: win, document: docShim(ctx, quick), sessionStorage: v2Session(ctx.sessionStorage), history: ctx.history || win.history,
    toast: call('toast'), modal: call('modal'), closeModal: call('closeTop'),
    render: function () { const h = st.take(); if (h && ('screen' in h || 'params' in h)) { if (ctx.navigate) ctx.navigate({ screen: h.screen, params: h.params || {} }); } else if (ctx.render) ctx.render(); },
    go: call('goV1'), navTile: navTile,
    can: call('can'), createOrder: call('createOrder'), order: function (id) { return v1Bagged(ctx.orders ? ctx.orders() : [], id); },
    asmPrintBag: function (o, s) { if (ctx.reprint) ctx.reprint(s.id); }, reprintOrder: function (id) { if (ctx.reprint) ctx.reprint(id); }, reprintBag: function (o, s) { if (ctx.reprint) ctx.reprint(s.id); },
    findByScan: sk('findByScan', null), searchResultsHTML: sk('searchResultsHTML', ''), searchCustShown: sk('searchCustShown', []), validHsl: sk('validHsl', false), hslOwner: sk('hslOwner', null),
    quickMatches: sk('quickMatches', []), custListLabel: sk('custListLabel', ''), garmentByHsl: sk('garmentByHsl', null), fmtPhone: sk('fmtPhone', ''),
    customerCard: call('customerCard'), pickCustomer: call('pickCustomer'), startQuick: call('startQuick'), newDetailOrder: call('newDetailOrder'), newCustomerPrompt: call('newCustomerPrompt'),
    quickFindHi: call('quickFindHi'), cust: call('cust'), updatePromise: call('updatePromise'),
    wizGet: ctx.wizGet, wizBack: ctx.wizBack, trailSearch: ctx.trailSearch,    
    matchBagCode: ctx.matchBagCode, openBagOrder: ctx.openBagOrder, bagSecondAsk: ctx.bagSecondAsk, createExpressBag: ctx.createExpressBag,
    pickupFinish: function () { const b = ctx.document.getElementById('pkDone'); if (b) b.click(); }, pickupPrintReceipt: function () { const b = ctx.document.getElementById('pkPrint'); if (b) b.click(); } });
  const K = {}; Object.keys(k).forEach(function (n) { K[n] = typeof k[n] === 'function' ? function () { st.reset(); return k[n].apply(null, arguments); } : k[n]; });
  const topBox = function () { return ctx.topBox ? ctx.topBox() : null; };
  /* @keyboard @permission */
  function gateKeys(e) {
    if (e.key !== 'F2' && e.key !== 'F9') return;
    const box = topBox();
    if (st.state.screen === 'setup') { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (e.key === 'F2') return;
    if (box && !(box.querySelector && box.querySelector('#pkDone'))) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (st.state.screen === 'quicklook') { e.preventDefault(); e.stopImmediatePropagation(); if (ctx.toast) ctx.toast('🔎 Quick search is read only — nothing prints from here. Tap 🔑 Sign in to work on this.'); return; }
    if (box || st.state.employeeId) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (ctx.askPerson) ctx.askPerson(e.key, function () { K.f9Reprint(); });
  }
  function quickKeys(e) {
    if (st.state.screen !== 'quickform' || topBox()) return;
    const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t.tagName || '') && !(ctx.inQuickForm && ctx.inQuickForm(t))) return;
    const cid = st.state.params.cid; if (!cid) return;
    if (quick.cid !== cid || !quick.fn) { quick.arming = true; try { st.reset(); k.armQuickForm(cid); } finally { quick.arming = false; } quick.cid = cid; }
    const hb = !!st.state.params.hb;
    if (quick.fn) { quick.fn(e); if (ctx.quickKeep) ctx.quickKeep(); }
    if (hb && (e.key === 'F12' || e.keyCode === 123) && e.defaultPrevented && e.stopImmediatePropagation) e.stopImmediatePropagation();
  }
  function signOut() { st.reset(); who = null; door = null; st.state.employeeId = null; k.stayEnd(); k.saveSession(); st.reset(); }
  return Object.assign(K, {
    state: st.state,
    install: function () {
      if (installed) return; installed = true; const d = ctx.document;
      K.hardenUI();
      d.addEventListener('keydown', gateKeys, true); d.addEventListener('keydown', quickKeys, true);
      K.v1Keys(); K.backGesture(); K.keepScreenArm();
      const saveNow = function () { st.reset(); k.saveSession(); };
      if (win.addEventListener) win.addEventListener('pagehide', saveNow);
      d.addEventListener('visibilitychange', function () { if (d.hidden) saveNow(); }, true);
      d.addEventListener('click', function (e) { const t = e.target; if (t && t.closest && t.closest('[data-act="op-done"]')) { signOut(); if (ctx.signedOut) ctx.signedOut(); } }, true);
    },
    resume: function () { st.reset(); k.restoreSession(); const h = st.take(); if (!h || !h.employeeId) return null; if (stayOn()) who = h.employeeId; return { employeeId: h.employeeId, screen: h.screen || null, params: h.params || null }; },
    save: function () { st.reset(); k.saveSession(); },
    opBegan: function (empId, tab, routePhone) {
      door = doorWant && doorWant.tab === tab && Date.now() - doorWant.at < 120000 ? { door: doorWant.door, empId: empId } : null; doorWant = null;
      if (tab === 'route' && routePhone && !stayOn()) { who = empId; st.reset(); k.stayBegin(); }
    },
    doorOf: function (op) { return door && op && op.tab === 'customers' && op.empId === door.empId ? door.door : null; },
    /* @nav @screen */
    doorAsked: function (tab) { if (!doorWant || doorWant.tab !== tab || Date.now() - doorWant.at >= 120000) return null; const t = K.homeTiles().filter(function (x) { return x[1] === doorWant.door; })[0]; return t ? { door: doorWant.door, icon: t[2], label: t[3] } : null; },
    stayWho: function () { return stayOn() ? who : null; },
    signOut: signOut,
    quickHi: quickHi,
    tabKeys: function () { const m = {}; K.homeTiles().forEach(function (t) { const tt = /^\d$/.test(t[0]) ? tileTab(t[1]) : null; if (tt) (m[tt.tab] = m[tt.tab] || []).push(t[0]); }); return m; },
    /* @nav @keyboard */
    tileGo: function (s) { st.reset(); return navTile(s); },
    custNav: function (e) { if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; win.__custPickMode = 'quick'; st.reset(); k.quickNav(e); }
  });
}
module.exports = { kit: kit, kitFor: kitFor, screenOf: screenOf, backStep: backStep, stackOf: stackOf, tileTab: tileTab, selFor: selFor, SEL: SEL, QUICK: QUICK, quickField: quickField, quickHi: quickHi, v1Bagged: v1Bagged, v2Session: v2Session, cardSide: cardSide, liveFirst: liveFirst };
