'use strict';
function kit(env) {
  var order = env.order || function () { return null; }, detailLine = env.detailLine || function () {}, saveLineCore = env.saveLineCore || function () { return false; }, go = env.go || function () {}, hslLookup = env.hslLookup || function () {}, garmentByHsl = env.garmentByHsl || function () { return null; }, cust = env.cust || function () { return null; }, toast = env.toast || function () {}, saveDB = env.saveDB || function () {}, brandSugg = env.brandSugg || function () {}, uid = env.uid || function () { return 'p' + Date.now().toString(36); }, document = env.document || { getElementById: function () { return null; }, querySelector: function () { return null; }, addEventListener: function () {} }, window = env.window || {}, captureDetail = function () {}, hlcNow = function () { return 0; }, camStop = function () {}, closeModal = function () {}, state = env.state || { screen: '' }, confirm = env.confirm || function () { return false; }, voidOrder = env.voidOrder || function () {}, setTimeout = env.setTimeout || function (f, ms) { return globalThis.setTimeout(f, ms); };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @garment — is this a real heat-seal number—eight digits starting 1 or 2 */
function validHsl(h){ return /^[12][0-9]{7}$/.test(String(h||'').trim()); }
/* @detail */
function dlPieceOpen(oid,i,editAll,l){
  var _pk=oid+':'+i;
  if(window.__dlConfirm && window.__dlConfirm!==_pk) window.__dlConfirm=null;
  if(window.__dlPiece!==_pk){ window.__dlPiece=_pk; window.__dlE={}; window.__dlSnap=JSON.stringify(l); window.__descVocab=null; window.__brandList=null; window.__brandDel=false; window.__dlStep=(l.pattern?5:(l.color?4:(l.priceId?3:((l.hsl&&validHsl(l.hsl))?1:0))));
    window.__dlEditAll = !!(editAll || (l.hsl&&validHsl(l.hsl)&&l.priceId&&l.color&&l.pattern&&String(l.brand||'').trim())
                            || (l.hsl&&validHsl(l.hsl)&&garmentByHsl(l.hsl))); }
  window.__dlOid=oid; window.__dlIdx=i;
}
/* @detail @keyboard */
function dlFocusStep(){
  if(!window.__dlEditAll){ try{ var _fs={0:'dlhsl',1:'itemSearch',3:'dlcolor',4:'dlpattern',5:'dlbrand'}[window.__dlStep]; if(_fs){ var _fe=document.getElementById(_fs); if(_fe){ _fe.focus(); try{ _fe.setSelectionRange(_fe.value.length,_fe.value.length); }catch(e){} if(window.__dlStep===5){ window.__brandDel=false; try{ brandSugg(_fe.value); }catch(e){} } } } }catch(e){} }
}
/* @detail @keyboard */
function dlF12Bind(){
  if(!window.__dlF12bound){ window.__dlF12bound=true; document.addEventListener('keydown', function(e){ if((e.key==='F12'||e.keyCode===123) && document.querySelector('#modalRoot .modal.detail') && window.__dlOid!=null){ e.preventDefault(); e.stopPropagation(); try{ var _fk=window.__dlOid+':'+window.__dlIdx;
      if(window.__dlConfirm===_fk) saveAndNext(window.__dlOid, window.__dlIdx);
      else if(window.__dlEditAll) saveLine(window.__dlOid, window.__dlIdx);
      else dlNext(window.__dlOid, window.__dlIdx); }catch(_){} } }, true); }
}
/* @detail — write the piece being edited back onto the order */
function dlCommit(oid,i){ try{ captureDetail(order(oid).lines[i]); }catch(e){} var _o=order(oid); if(_o){ _o._t=hlcNow(); saveDB(); } }
/* @detail — advance the detail wizard one step, committing the current answer first */
function dlNext(oid,i){ dlCommit(oid,i); var l=(order(oid)||{lines:[]}).lines[i]||{};
  var st=(window.__dlStep==null?0:window.__dlStep);
  var complete = l.hsl && validHsl(l.hsl) && l.priceId && l.color && l.pattern && String(l.brand||'').trim();
  if(st>=6){ if(complete){ saveAndNext(oid,i); return; } toast('Add color, pattern & brand before saving (type "no brand" if it has none)'); }
  window.__dlStep=Math.min(st+1,6); detailLine(oid,i);
}
/* @detail — the wizard's "◀ Back" one step */
function dlPrev(oid,i){ dlCommit(oid,i); var st=(window.__dlStep==null?0:window.__dlStep); window.__dlStep=Math.max(0,st-1); detailLine(oid,i); }
/* @detail */
function dlDone(what,oid,i){ dlCommit(oid,i); if(window.__dlE) window.__dlE[what]=0; if(what==='up') window.__dlStep=Math.max(window.__dlStep||0,3); if(what==='color') window.__dlStep=Math.max(window.__dlStep||0,4); detailLine(oid,i); }
/* @detail @keyboard */
function brandAccept(oid,i){ var _bl=null; try{ _bl=order(oid).lines[i]; captureDetail(_bl); }catch(e){} if(_bl && !_bl.noHsl && !String(_bl.brand||'').trim()){ toast('🏷️ Type the brand — or no brand'); try{ var _be=document.getElementById('dlbrand'); if(_be) _be.focus(); }catch(e){} return; } dlNext(oid,i); }    
/* @storage @detail */
function saveLine(oid,i){ if(!saveLineCore(oid,i)) return; camStop(); closeModal(); go('detail',{orderId:oid}); }
/* @storage */
function saveAndNext(oid,i){ if(!saveLineCore(oid,i)) return; const o=order(oid); let nx=-1;
  for(let j=1;j<=o.lines.length;j++){ const k=(i+j)%o.lines.length; if(k===i) break; const ln=o.lines[k]; if(!ln.priceId||(!ln.hsl&&!ln.wf)){ nx=k; break; } }
  if(nx>=0){ detailLine(oid,nx); } else { camStop(); closeModal(); toast('All pieces detailed ✓'); go('detail',{orderId:oid}); }
}
/* @detail @garment @scan */
function hslRecognize(oid,i,l,g,o){
  if(l.hsl&&validHsl(l.hsl)) window.__dlStep=Math.max(window.__dlStep||0,1);
  var _ck=oid+':'+i;
  var _dlComplete=!!(l.hsl&&validHsl(l.hsl)&&l.priceId&&l.color&&l.pattern&&String(l.brand||'').trim());
  var _wrongOwner=!!(g&&g.customerId&&o.customerId&&g.customerId!==o.customerId&&cust(g.customerId));
  if(g){ window.__dlEditAll=true; window.__dlConfirm=(_dlComplete&&!_wrongOwner)?_ck:null; }
  else if(window.__dlConfirm===_ck) window.__dlConfirm=null;
}
/* @detail */
function dlItemStep(pid){
  if(pid) window.__dlStep=Math.max(window.__dlStep||0,2);
}
/* @detail */
function dlNoTagStep(o){
  window.__dlStep=Math.max(window.__dlStep||0,1); o._t=hlcNow(); saveDB();
}
/* @detail @garment @render */
function knownBox(l,known,_pk){
  return (known?'<div style="background:#e7f6ec;border:1px solid #9ed6b3;border-radius:8px;padding:8px 10px;margin:6px 0;font-size:13px">↩ <b>Returning garment</b> — '+esc(known.desc||'(no description on file)')+(known.brand?' · <b>'+esc(known.brand)+'</b>':'')+'<br>'+
      (function(){ if(window.__dlConfirm===_pk) return '<span class="muted">Everything below is already on file. Check it against the garment, then <b>F12</b> to confirm and scan the next piece.</span>';
        var _n=[]; if(!l.priceId) _n.push('item type'); if(!l.color) _n.push('color'); if(!l.pattern) _n.push('pattern'); if(!String(l.brand||'').trim()) _n.push('brand');
        if(_n.length) return '<span style="color:#b3541e;font-weight:600">Pre-filled from the tag — still needs: '+_n.join(', ')+'.</span>';
        return '<span class="muted">Description, brand &amp; follows-charges pre-filled — confirm against the photo.</span>'; })()+'</div>':'');
}
var SCAN_BOX={detail:'dscan',assemble:'asmscan',rack:'rackscan'};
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
/* @scan @detail */
function scanAddPiece(oid,code){ code=(code||'').trim(); if(!code) return; var o=order(oid); if(!o) return;
  if(!validHsl(code)){ toast('⚠ Heat-seal must be 8 digits starting with 1 or 2'); return; }
  var ex=(o.lines||[]).map(function(l){ return l.hsl||''; }).indexOf(code);
  if(ex>=0){ toast('Heat-seal already on piece '+(ex+1)+' — opening it'); detailLine(oid,ex); return; }
  var empty=(o.lines||[]).findIndex(function(l){ return !l.hsl && !l.priceId && !l.wf; });
  if(empty>=0){ saveDB(); hslLookup(oid,empty,code); return; }
  o.lines.push({id:uid(),priceId:null,desc:'',brand:'',color:'',pattern:'',upcharges:[],price:0,assembled:false,bag:null,hsl:'',photos:[]}); o.pieceCount=o.lines.length; var idx=o.lines.length-1; o._t=hlcNow(); saveDB();
  hslLookup(oid,idx,code); }
/* @detail @order — is this ticket still only on screen? A draft has no number, no record and no sync, so nothing may be said to an employee that implies it exists */
function isDraftOrder(o){ return !!(o && o.draft); }
/* @detail @order */
function removeDetailPiece(oid,i){ const o=order(oid); const l=o.lines[i]; if((l.priceId||l.hsl||l.desc) && !confirm('Remove piece '+(i+1)+'? This deletes its detailing.')) return; o.lines.splice(i,1); o.pieceCount=o.lines.length; o._t=hlcNow(); saveDB();
  if(!o.lines.length && !isDraftOrder(o) && o.status!=='Void'){
    if(confirm('That was the last piece on '+o.number+'.\n\nAn empty ticket shows up on the 🔎 Loose ends report as clothes we cannot account for.\n\nVoid '+o.number+' now?')){ voidOrder(o.id); return; }
    toast('Piece removed — nothing left on '+o.number); go('detail',{orderId:oid}); return;
  }
  toast('Piece removed — now '+o.lines.length); go('detail',{orderId:oid}); }
  return { validHsl: validHsl, dlPieceOpen: dlPieceOpen, dlFocusStep: dlFocusStep, dlF12Bind: dlF12Bind, dlCommit: dlCommit, dlNext: dlNext, dlPrev: dlPrev, dlDone: dlDone, brandAccept: brandAccept, saveLine: saveLine, saveAndNext: saveAndNext, hslRecognize: hslRecognize, dlItemStep: dlItemStep, dlNoTagStep: dlNoTagStep, knownBox: knownBox, scanBoxRefocus: scanBoxRefocus, scanAddPiece: scanAddPiece, isDraftOrder: isDraftOrder, removeDetailPiece: removeDetailPiece };
}
/* @detail @port */
function v1Piece(l, isWF) {
  const x = { priceId: (l && l.priceId) || null, hsl: (l && l.hsl) || '', color: (l && l.color) || '', pattern: (l && l.pattern) || '', desc: (l && l.desc) || '', brand: (l && l.brand) || '' };
  if (isWF) x.wf = true; if (l && l.noTag) x.noHsl = true; return x;
}
/* @detail @keyboard @scan @port */
function kitFor(ctx) {
  const c0 = ctx || {}, W = c0.window || {};
  const cur = function () { return (c0.current && c0.current()) || null; };
  const v1Order = function () { const c = cur(); if (!c) return null;
    const lines = (c.lines || []).map(function (l) { return v1Piece(l, !!(c.isWF && c.isWF(l))); });
    for (let n = lines.length; n < (Number(c.pieces) || 0); n++) lines.push(v1Piece({}, false));
    return { id: c.oid, number: c.number || '', customerId: c.custId || '', lines: lines }; };
  const doc = { getElementById: function (id) { return c0.el ? c0.el(id) : null; },
    querySelector: function (s) { if (s === '#modalRoot .modal') return c0.topBox ? c0.topBox() || null : null; return s === '#modalRoot .modal.detail' && c0.live && c0.live() ? { live: true } : null; },
    addEventListener: function (t, f, cap) { if (c0.document && c0.document.addEventListener) c0.document.addEventListener(t, f, cap); } };
  Object.defineProperty(doc, 'activeElement', { get: function () { return c0.document ? c0.document.activeElement : null; } });
  const state = {}; Object.defineProperty(state, 'screen', { get: function () { return c0.screen ? c0.screen() : ''; } });
  let justSaved = null;
  const env0 = { order: v1Order, detailLine: function (oid, i, editAll) { const j = justSaved; justSaved = null; if (j != null && Number(i) !== Number(j) && c0.back) { c0.back(); return; } if (c0.open) c0.open(i, editAll); },
    saveLineCore: function (oid, i) { const ok = !!(c0.pieceOk && c0.pieceOk(i)); justSaved = ok ? i : null; if (ok) Promise.resolve().then(function () { justSaved = null; }); return ok; },
    go: function () { if (c0.back) c0.back(); }, hslLookup: function (oid, i, code) { if (c0.hslLookup) c0.hslLookup(i, code); }, garmentByHsl: function (h) { return c0.garment ? c0.garment(h) : null; },
    cust: function (id) { return c0.custExists && c0.custExists(id) ? { id: id } : null; }, toast: function (m) { if (c0.toast) c0.toast(m); }, saveDB: function () { if (c0.saveDB) c0.saveDB(); },
    brandSugg: function (q) { if (c0.brandSugg) c0.brandSugg(q); }, document: doc, window: W, state: state, setTimeout: c0.setTimeout }, k = kit(env0);
  const oid = function () { const c = cur(); return c ? c.oid : null; };
  const lineAt = function (i) { const o = v1Order(); return (o && o.lines[i]) || v1Piece({}, false); };
  const at = function (fn) { return function (i) { const id = oid(); if (id == null) return; return fn(id, Number(i)); }; };
  return {
    open: at(function (id, i) { k.dlPieceOpen(id, i, 0, lineAt(i)); k.dlF12Bind(); }),
    openAll: at(function (id, i) { k.dlPieceOpen(id, i, 1, lineAt(i)); W.__dlEditAll = true; k.dlF12Bind(); }),
    focus: function () { k.dlFocusStep(); },
    next: at(function (id, i) { k.dlNext(id, i); }), prev: at(function (id, i) { k.dlPrev(id, i); }), upDone: at(function (id, i) { k.dlDone('up', id, i); }),
    brandAccept: at(function (id, i) { k.brandAccept(id, i); }), saveAndNext: at(function (id, i) { k.saveAndNext(id, i); }), saveLine: at(function (id, i) { k.saveLine(id, i); }),
    tagIn: function (i, g) { const id = oid(); if (id == null) return; k.hslRecognize(id, Number(i), lineAt(Number(i)), g ? { customerId: g.custId || '' } : null, v1Order()); },
    itemIn: function (pid) { k.dlItemStep(pid); },
    noTag: function () { const o = v1Order(); if (o) k.dlNoTagStep(o); },
    forget: function () { W.__dlPiece = null; W.__dlConfirm = null; },
    wizard: function () { return !W.__dlEditAll; },
    step: function () { const s = W.__dlStep == null ? 0 : Number(W.__dlStep) || 0; return Math.max(0, Math.min(6, s)); },
    confirming: function (i) { const id = oid(); return id != null && W.__dlConfirm === id + ':' + Number(i); },
    knownNote: function (i, g) { const id = oid(); if (id == null || !g) return ''; return k.knownBox(lineAt(Number(i)), { desc: g.desc || '', brand: g.brand || '' }, id + ':' + Number(i)); },
    scan: function (code) { const id = oid(); if (id != null) k.scanAddPiece(id, code); },
    refocus: function (delays) { k.scanBoxRefocus(delays); },
    remove: function (i) { const c = cur(), n = Number(i); if (!c || !(c.lines || [])[n]) return;
      const o = { id: c.oid, number: c.number || '', customerId: c.custId || '', status: c.voided ? 'Void' : '', draft: !!c.fresh, lines: v1Order().lines }, n0 = o.lines.length;
      kit(Object.assign({}, env0, { order: function () { return o; }, saveDB: function () { if (o.lines.length < n0 && c0.removeLine) c0.removeLine(n); if (c0.saveDB) c0.saveDB(); },
        confirm: function (m) { return !!(c0.confirm && c0.confirm(m)); }, voidOrder: function (id) { if (c0.voidOrder) c0.voidOrder(id); } })).removeDetailPiece(c.oid, n); }
  };
}
module.exports = { kit: kit, kitFor: kitFor, v1Piece: v1Piece };
