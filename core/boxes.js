'use strict';
function kit(env) {
  var state = env.state, window = env.window || {}, document = env.document, rackScan = env.rackScan || function () {}, asmScan = env.asmScan || function () {}, scanAddPiece = env.scanAddPiece || function () {}, errNote = env.errNote || function () {}, SYNC = env.SYNC || {}, render = env.render || function () {};
var SCAN_BOX={detail:'dscan',assemble:'asmscan',rack:'rackscan'};
/* @scan @keyboard — finish a scan whose Enter arrived after a repaint took the box away */
function scanEnterRescue(e){
  try{
    if(e.key!=='Enter' || e.defaultPrevented) return;
    var id=SCAN_BOX[state.screen]; if(!id) return;
    if(document.querySelector('#modalRoot .modal')) return;
    var el=document.getElementById(id);
    if(e.target===el) return;
    var t=e.target, tn=(t&&t.tagName)||'';
    if(['INPUT','TEXTAREA','SELECT'].indexOf(tn)>=0) return;
    var v=(el&&el.value)||'';
    var k=window.__scanKeep;
    if(!String(v).trim() && k && k.id===id && (Date.now()-(k.at||0))<2000) v=k.v||'';
    if(!String(v).trim()) return;
    window.__scanKeep=null; if(el) el.value='';
    e.preventDefault();
    if(state.screen==='rack') rackScan(v);
    else if(state.screen==='assemble') asmScan(v);
    else if(state.screen==='detail'){ var oid=state.params && state.params.orderId; if(oid) scanAddPiece(oid, v); }
  }catch(_e){ try{ errNote('scanEnterRescue: '+(_e&&_e.message||_e)); }catch(__e){} }
}
/* @scan @render — before a repaint */
function caretKeep(a){
  var _ae=document.activeElement, _keepId=null, _keepS=null, _keepE=null, _keepV=null;
  if(_ae && a.contains(_ae) && ['INPUT','TEXTAREA'].indexOf(_ae.tagName)>=0 && _ae.id && _ae.type!=='file'){ _keepId=_ae.id; _keepV=_ae.value; try{ _keepS=_ae.selectionStart; _keepE=_ae.selectionEnd; }catch(e){}
    try{ window.__scanKeep={id:_keepId, v:_keepV, at:Date.now()}; }catch(e){}     }
  return {id:_keepId, v:_keepV, s:_keepS, e:_keepE};
}
/* @scan @render — after a repaint */
function caretPut(_keepId, _keepV, _keepS, _keepE){
  if(_keepId){ var _re=document.getElementById(_keepId); if(_re){ try{ if(_keepV!=null && _re.value!==_keepV) _re.value=_keepV; try{ _re.focus({preventScroll:true}); }catch(_pf){ _re.focus(); } if(_keepS!=null)     _re.setSelectionRange(_keepS,_keepE); }catch(e){} } }
}
var NOHIST_SKIP={hidden:1,file:1,checkbox:1,radio:1,submit:1,button:1,range:1,color:1,date:1,time:1};
/* @input @keyboard — stamp ONE text box so no browser or password manager opens a list over it */
function noHistOne(el){
  if(!el || !el.getAttribute) return;
  var t=(el.getAttribute('type')||'text').toLowerCase(); if(NOHIST_SKIP[t]) return;
  el.setAttribute('autocomplete','off'); el.setAttribute('autocorrect','off');
  el.setAttribute('autocapitalize','off'); el.setAttribute('spellcheck','false');
  el.setAttribute('data-lpignore','true'); el.setAttribute('data-1p-ignore','');
  el.setAttribute('data-form-type','other'); el.setAttribute('data-nh','1');
  var n=el.getAttribute('name');
  if(!n || n.indexOf('nh')===0) el.setAttribute('name','nh'+Math.random().toString(36).slice(2,9));
}
/* @input @keyboard — stamp every text box under this element so no browser or password manager opens a list over it */
function noHistAll(root){
  if(!root || !root.querySelectorAll) return;
  root.querySelectorAll('input,textarea').forEach(noHistOne);
}
/* @scan — put the cursor back in this screen's scan box after a modal closes, so the gun's next shot lands without a click */
function scanBoxRefocus(delays){
  var want=SCAN_BOX[state.screen]; if(!want) return;
  (delays||[0,60]).forEach(function(ms){ setTimeout(function(){
    if(SCAN_BOX[state.screen]!==want) return;
    if(document.querySelector('#modalRoot .modal')) return;
    var e=document.getElementById(want), ae=document.activeElement;
    if(e && e!==ae && (!ae || ['INPUT','TEXTAREA','SELECT'].indexOf(ae.tagName)<0)){
      try{ e.focus({preventScroll:true}); }catch(_){ try{ e.focus(); }catch(__){} }
    }
  },ms); });
}
var ROUTE_HOLD_SCREENS=['driver','routeStop','routeConfirm','routeList','routehome','pnp','messages','msglog'];
/* @route @render — is the current screen one where a background repaint must PARK a badge instead of redrawing under somebody's thumb? */
function routeHold(){ return ROUTE_HOLD_SCREENS.indexOf(state.screen)>=0; }
/* @route — shows the tap-to-refresh badge on a hold screen */
function routeHoldBadge(){ var b=document.getElementById('routeNewInfo'); if(!b) return;
  b.style.display=''; b.innerHTML='⟳ New info came in from the shop — tap to refresh <b>(your work is already saved)</b>'; }
/* @route — the new-info badge's tap */
function routeRefreshNow(){ SYNC.pendingView=false; var b=document.getElementById('routeNewInfo'); if(b){ b.style.display='none'; b.innerHTML=''; } try{ render(); }catch(e){} }
/* @route @render — the parked-repaint badge every HOLD screen renders */
function routeNewInfoBar(){ return '<div id="routeNewInfo" onclick="routeRefreshNow()" style="display:'+(SYNC.pendingView?'':'none')+';cursor:pointer;background:#11314f;color:#ffd98a;border:1px solid #e6a92e;border-radius:9px;padding:9px 11px;margin-bottom:8px;font-size:13.5px;text-align:center">'+(SYNC.pendingView?'⟳ New info came in from the shop — tap to refresh <b>(your work is already saved)</b>':'')+'</div>'; }
  return { SCAN_BOX: SCAN_BOX, scanEnterRescue: scanEnterRescue, caretKeep: caretKeep, caretPut: caretPut, noHistAll: noHistAll, scanBoxRefocus: scanBoxRefocus, ROUTE_HOLD_SCREENS: ROUTE_HOLD_SCREENS, routeHold: routeHold, routeHoldBadge: routeHoldBadge, routeRefreshNow: routeRefreshNow, routeNewInfoBar: routeNewInfoBar };
}
const V1_BOX = { dscan: 'dlhsl' };
const PUT_BACK = { rackscan: true, asmscan: true, dscan: true };
/* @scan */
function v2Id(id) { return Object.prototype.hasOwnProperty.call(V1_BOX, id) ? V1_BOX[id] : id; }
/* @scan */
function v1Id(id) { for (const k in V1_BOX) if (V1_BOX[k] === id) return k; return id; }
const HELD = { dscan: true };
/* @scan @detail — Detail's heat-seal box as the rescue sees it */
function heldView(el) { return { held: el, get value() { return ''; }, set value(x) {}, focus: function (o) { el.focus(o); } }; }
/* @scan @nav */
function screenOf(n) { n = n || {}; const t = n.tab || 'home'; if (t === 'detail') return n.detMode === 'piece' || n.detMode === 'order' ? 'detail' : 'detailList'; return holdScreenOf(n) || t; }
/* @route @render */
function holdScreenOf(n) { const t = n.tab; if (t === 'route') return n.door ? 'routeConfirm' : n.cid ? 'routeStop' : n.driver ? 'driver' : 'routehome'; if (t === 'messages') return n.msglog ? 'msglog' : 'messages'; if (t === 'owed' && n.owedView === 'pnp') return 'pnp'; return null; }
const FIELD = 'data-field';
const K0 = kit({ state: {}, window: {}, document: null });
/* @input — a box name the station wrote by hand, not one the stamp issued */
function ownName(n) { return !!n && n.indexOf('nh') !== 0; }
/* @input */
function asStamped(el) {
  return {
    getAttribute: function (k) { const v = el.getAttribute(k); return k === 'name' && ownName(v) ? null : v; },
    setAttribute: function (k, v) { if (k === 'name') { const cur = el.getAttribute('name'); if (ownName(cur) && el.getAttribute(FIELD) == null) el.setAttribute(FIELD, cur); } el.setAttribute(k, v); }
  };
}
/* @input — every text box under a root, the root itself included */
function boxesUnder(root) {
  const out = []; if (!root) return out;
  if (/^(INPUT|TEXTAREA)$/.test(root.tagName || '')) out.push(root);
  if (root.querySelectorAll) { const l = root.querySelectorAll('input,textarea'); for (let i = 0; i < l.length; i++) out.push(l[i]); }
  return out;
}
/* @input @render — gives every box under root not yet stamped a fresh name and autocomplete off */
function stamp(root, again) {
  const els = boxesUnder(root).filter(function (el) { return again || !el.__nh; }); if (!els.length) return 0;
  K0.noHistAll({ querySelectorAll: function () { return els.map(asStamped); } });
  els.forEach(function (el) { el.__nh = 1; });
  return els.length;
}
/* @input — a box's own name, stamped or not */
function nameOf(el) { if (!el || !el.getAttribute) return ''; return el.getAttribute(FIELD) || el.getAttribute('name') || ''; }
/* @input — one field of a form by its own name, whether or not the stamp renamed it */
function byName(root, n) {
  if (!root || !root.querySelector) return null; const q = String(n).replace(/["\\]/g, '\\$&');
  return root.querySelector('[' + FIELD + '="' + q + '"]') || root.querySelector('[name="' + q + '"]');
}
/* @input — a form's fields keyed by their real names, as FormData gave them before the stamp */
function formRead(form, FD) {
  const fd = new FD(form), real = {}, drop = {};
  const els = form && form.elements ? Array.prototype.slice.call(form.elements) : [];
  els.forEach(function (el) { const n = el.getAttribute && el.getAttribute('name'); if (!n) return; const f = el.getAttribute(FIELD); if (f) real[n] = f; else if (!ownName(n)) drop[n] = true; });
  const out = new FD(); fd.forEach(function (val, n) { if (drop[n]) return; out.append(real[n] || n, val); });
  return out;
}
/* @scan @port */
function kitFor(ctx) {
  const d = ctx.document, win = ctx.window || {};
  const nav = function () { return (ctx.nav && ctx.nav()) || { tab: 'home' }; };
  const st = {};
  Object.defineProperty(st, 'screen', { enumerable: true, get: function () { return screenOf(nav()); } });
  Object.defineProperty(st, 'params', { enumerable: true, get: function () { return { orderId: nav().orderId || null }; } });
  const doc = {
    querySelector: function (s) { if (s === '#modalRoot .modal') return (ctx.topBox && ctx.topBox()) || (nav().asking ? { asking: true } : null); return d.querySelector(s); },
    getElementById: function (id) { if (id === 'dscan' && nav().detMode === 'order') return d.getElementById('dscan'); const el = d.getElementById(v2Id(id)); return el && HELD[id] ? heldView(el) : el; }
  };
  Object.defineProperty(doc, 'activeElement', { get: function () { return d.activeElement; } });
  const call = function (name) { return function () { if (ctx[name]) return ctx[name].apply(null, arguments); }; };
  const k = kit({ state: st, window: win, document: doc, rackScan: call('rackScan'), asmScan: call('asmScan'), scanAddPiece: function (oid, v) { return nav().detMode === 'order' ? call('detOrderScan')(oid, v) : call('detailScan')(oid, v); }, errNote: call('errNote'), SYNC: ctx.SYNC, render: call('render') });
  let installed = false, watching = null, last = null;
  const FD = ctx.FormData || win.FormData || (typeof FormData !== 'undefined' ? FormData : null);
  const watch = function () {
    const MO = ctx.MutationObserver || win.MutationObserver; if (watching || !MO || !d.body) return false;
    watching = new MO(function (list) { list.forEach(function (m) { const a = m.addedNodes || []; for (let i = 0; i < a.length; i++) if (a[i] && a[i].nodeType === 1) stamp(a[i]); }); });
    watching.observe(d.body, { childList: true, subtree: true }); stamp(d.body); return true;
  };
  return Object.assign({}, k, {
    state: st,
    install: function () { if (installed) return; installed = true; d.addEventListener('keydown', k.scanEnterRescue, true); watch(); },
    watch: watch, stamp: stamp, nameOf: nameOf, byName: byName,
    formRead: function (form) { return formRead(form, FD); },
    mainNeeds: function (m, html) { return !(last && last.el === m && last.src === html && last.same && m.innerHTML === last.dom); },
    mainDrawn: function (m, html) { const same = m.innerHTML === html; stamp(m); last = { el: m, src: html, same: same, dom: m.innerHTML }; },
    keep: function (root) { const c = k.caretKeep(root); if (c.id && win.__scanKeep && win.__scanKeep.id === c.id) win.__scanKeep.id = v1Id(c.id); return c; },
    put: function (c) { if (c && c.id && PUT_BACK[c.id]) k.caretPut(c.id, c.v, c.s, c.e); },
    /* @route @render @sync — a sync brought new info */
    park: function () { if (!k.routeHold()) return false; if (ctx.SYNC) ctx.SYNC.pendingView = true; try { k.routeHoldBadge(); } catch (e) {} return true; },
    /* @route @render */
    withBar: function (html) { return k.routeHold() && String(html).indexOf('id="routeNewInfo"') < 0 ? k.routeNewInfoBar() + html : html; }
  });
}
module.exports = { kit: kit, kitFor: kitFor, screenOf: screenOf, holdScreenOf: holdScreenOf, V1_BOX: V1_BOX, PUT_BACK: PUT_BACK, HELD: HELD, v2Id: v2Id, v1Id: v1Id, FIELD: FIELD, stamp: stamp, nameOf: nameOf, byName: byName, formRead: formRead };
