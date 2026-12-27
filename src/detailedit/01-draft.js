/* @detail @settings @assemble — detailing: the lists to choose from, and a ticket's draft (src/detailedit/01-draft.js) */
'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @detail @garment @port */
function kit(env) {
  var DB = env.DB || { orders: [], prices: [] }, S = env.S || function () { return {}; }, order = env.order || function () { return null; }, cust = env.cust || function () { return null; }, toast = env.toast || function () {}, document = env.document || { getElementById: function () { return null; } }, window = env.window || {}, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, go = env.go || function () {}, saveDB = env.saveDB || function () {}, detailLine = env.detailLine || function () {}, logEvent = function () {}, hlcNow = function () { return 0; }, empName = env.empName || function () { return ''; }, captureDetail = function () {}, applyPretreat = function () {}, upsertGarment = function () {}, recordHslChange = function () {};
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @input — strip angle brackets and cap the length of stored text */
function clean(s){ return String(s==null?'':s).replace(/[<>]/g,'').slice(0,200); }
/* @price — look a price-book item up by id */
function priceItem(id){ return DB.prices.find(p=>p.id==id); }
/* @customer — the same name sorted for a list—and the reason a business is no longer printed as a bare comma */
function custListLabel(c){ if(!c) return ''; if(c.isBusiness&&(c.business||'').trim()){ var nm=((c.first||'')+' '+(c.last||'')).trim(); return c.business.trim()+(nm?' — '+nm:''); } return (c.last||'')+', '+(c.first||''); }
/* @render — the Close footer almost every dialog ends with—one definition, so they cannot drift apart by a few pixels the way eight hand-written copies had */
function rowClose(label){ return '<div class="row end"><button class="btn" onclick="closeModal()">'+(label||'Close')+'</button></div>'; }
/* @order — is this order still work in the shop */
function isActive(o){ return o.status!=='PickedUp'&&o.status!=='Void'&&o.status!=='Split'; }
/* @garment — is this a real heat-seal number—eight digits starting 1 or 2 */
function validHsl(h){ return /^[12][0-9]{7}$/.test(String(h||'').trim()); }
/* @detail @settings */
function detailListsSeed(){
  return { colors:["White","Black","Navy","Blue","Light blue","Red","Burgundy","Green","Olive","Grey","Charcoal","Tan","Brown","Pink","Purple","Yellow","Orange","Cream","Multi"],
      patterns:["Solid","Striped","Plaid","Checked","Denim","Floral","Polka dot","Houndstooth","Paisley","Camo","Graphic","Logo","Pinstripe"] };
}
/* @detail @render — a piece's colour and pattern chips */
function detailChips(oid,i,l){
  const _selCol=(l.color||'').split(/\s*,\s*/).map(function(x){return x.trim().toLowerCase();});
  const colorChips=(S().colors||[]).map(function(c){ return '<span class="chip'+(_selCol.indexOf(c.toLowerCase())>=0?' on':'')+'" onclick="dlToggleColor(\''+oid+'\','+i+','+jsArg(c)+')">'+esc(c)+'</span>'; }).join('');
  return { colorChips: colorChips, patternChips: (S().patterns||[]).map(p=>'<span class="chip" onclick="dlSet(\'pattern\',\''+oid+'\','+i+','+jsArg(p)+')">'+esc(p)+'</span>').join('') };
}
/* @detail — sets one field of the piece being detailed */
function dlSet(field,oid,i,v){ var o=order(oid); var l=o.lines[i]; captureDetail(l); l[field]=clean(v); if(window.__dlE) window.__dlE[field]=0; if(field==='pattern'&&l.pattern) window.__dlStep=5; if(o) o._t=hlcNow(); saveDB(); detailLine(oid,i); }
/* @detail — adds or takes off one color on the piece being detailed, a piece can carry several */
function dlToggleColor(oid,i,c){ var l=order(oid).lines[i]; captureDetail(l); var arr=(l.color||'').split(/\s*,\s*/).map(function(x){return x.trim();}).filter(Boolean); var idx=arr.map(function(x){return x.toLowerCase();}).indexOf(String(c).toLowerCase()); if(idx>=0) arr.splice(idx,1); else arr.push(c); l.color=arr.join(', '); if(window.__dlE) window.__dlE.color=1; saveDB(); detailLine(oid,i); }
/* @detail @garment — saves the piece being detailed */
function saveLineCore(oid,i){ const o=order(oid); const l=o.lines[i]; captureDetail(l);
  if(!l.wf){ var _miss=[]; if(!l.noHsl&&(!l.hsl||!validHsl(l.hsl))) _miss.push(['a valid heat-seal','dlhsl']); if(!l.priceId) _miss.push(['an item type','']); if(!l.noHsl&&!l.color) _miss.push(['a color','dlcolor']); if(!l.noHsl&&!l.pattern) _miss.push(['a pattern','dlpattern']); if(!l.noHsl&&!String(l.brand||'').trim()) _miss.push(['a brand (type "no brand" if it has none)','dlbrand']);    
    if(_miss.length){ toast('⚠ Still needed: '+_miss.map(function(m){return m[0];}).join(', ')); var _f=_miss.filter(function(m){return m[1];})[0]; if(_f){ var _e=document.getElementById(_f[1]); if(_e){ _e.focus(); _e.style.outline='2px solid #c0392b'; } } return false; } }
  if(!l.desc && (l.color||l.pattern)){ var _pi=l.priceId?priceItem(l.priceId):null; l.desc=[l.color,l.pattern,(_pi?_pi.name:'')].filter(Boolean).join(' ').trim(); }
  var _ob=window.__hslBefore||'', _nb=l.hsl||''; if(_ob && _nb && _ob!==_nb && validHsl(_nb)){ recordHslChange(o,_ob,_nb,l); window.__hslBefore=_nb; }
  if(l.spotStart){ const sec=(Date.now()-l.spotStart)/1000; l.spotStart=null; applyPretreat(l,sec); } upsertGarment(l, o.customerId);
  var _dwho=empName()||'—';
  if(l.detailedBy!==_dwho){ var _dpi=l.priceId?priceItem(l.priceId):null;
    try{ logEvent('Piece detailed', o.number+(l.hsl?' · '+l.hsl:'')+(_dpi?' · '+_dpi.name:'')+(l.color?' '+l.color:'')); }catch(e){} }
  l.detailedBy=_dwho; l.detailedAt=Date.now();
  o._t=hlcNow(); saveDB(); return true; }
/* @detail @render — the note typed at intake, as the detailer sees it */
function intakeNoteHtml(o){
  if(!o.comments) return ''; return '<div style="background:#fff6e2;border:1.5px solid var(--gold,#e6a92e);border-radius:10px;padding:9px 12px;margin:8px 0"><b style="font-size:13px">📝 Note from intake</b><div style="font-size:15px;margin-top:2px">“'+esc(o.comments)+'”</div></div>';
}
/* @assemble @render — the note typed at intake as one quoted line on the assembler's panel, nothing when there is none */
function asmNoteHtml(o){
  if(!o.comments) return ''; return '<div class="muted" style="margin-top:6px;font-style:italic">“'+esc(o.comments)+'”</div>';
}
/* @assemble — a line no scan can ever reach - the Happy Bag placeholder */
function asmNoScan(l){ return !!(l && l.happyBag); }
/* @assemble — is this piece physically in the bay, ready to bag? Scanned in, OR something nobody can scan */
function asmOnBoard(l){ return !!(l && (l.assembled || asmNoScan(l))); }
/* @assemble — the missing-pieces list */
function asmMissing(){
  let rows='';
  DB.orders.filter(o=>['Detailed','In Process'].includes(o.status)&&!o.asmComplete).sort((a,b)=>(a.asmBay||999)-(b.asmBay||999)).forEach(o=>{ const c=cust(o.customerId)||{};
    o.lines.filter(l=>!asmOnBoard(l)).forEach(l=>{ const pi=l.priceId?priceItem(l.priceId):null; rows+='<tr style="cursor:pointer" onclick="closeModal();go(\'order\',{orderId:\''+o.id+'\'})" title="Open the order to research / fix"><td>'+(o.asmBay||'—')+'</td><td><b>'+o.number+'</b></td><td>'+esc(custListLabel(c))+'</td><td>'+(pi?esc(prefsM.typedName(l,pi)||pi.name):'—')+'</td><td>'+(l.hsl?esc(l.hsl):'<span class="muted">no HSL</span>')+'</td><td>'+require('./usdates').usDay(o.promise)+'</td></tr>'; }); });
  let h='<h2>❓ Missing pieces (not yet scanned in)</h2><p class="help">Garments still out — detailed but not yet scanned into a bay. <b>Tap a row to open the order.</b></p>';
  if(!rows) h+='<p class="muted">Nothing missing — every detailed piece is accounted for.</p>';
  else h+='<table><tr><th>Bay</th><th>Invoice</th><th>Customer</th><th>Item</th><th>HSL</th><th>Promise</th></tr>'+rows+'</table>';
  h+=rowClose(); modal(h,'wide');
}
/* @detail @order — is there anything on this ticket worth keeping? THE one definition, asked both to promote a draft into a real order and to decide whether it may be finished */
function draftHasContent(o){
  if(!o) return false;
  return ((o.lines||[]).length > 0) || ((o.orderUpcharges||[]).length > 0) ||
         !!String(o.comments||'').trim() || (+o.pieceCount > 0) || (+o.quickCount > 0) || !!o.wfWeight ||
         !!o.alterations;

}
  return { isActive: isActive, validHsl: validHsl, detailListsSeed: detailListsSeed, detailChips: detailChips, dlSet: dlSet, dlToggleColor: dlToggleColor, saveLineCore: saveLineCore, intakeNoteHtml: intakeNoteHtml, asmNoteHtml: asmNoteHtml, asmOnBoard: asmOnBoard, asmMissing: asmMissing, draftHasContent: draftHasContent };
}
const SHOP = require('./shop');
const textsM = require('./texts');
/* @detail @settings */
function lists(book) {
  const pl = (book && book.prefLists) || {}, seed = kit({}).detailListsSeed();
  return { colors: (Array.isArray(pl.colors) && pl.colors.length) ? pl.colors.slice() : seed.colors, patterns: (Array.isArray(pl.patterns) && pl.patterns.length) ? pl.patterns.slice() : seed.patterns };
}
const COLOR_CATCHALL = /^(multi|other|none|mixed?|misc)/i;
/* @detail @settings — how many times each of the shop's Detail colors is written */
function colorCounts(colors, orders, garments) {
  const list = Array.isArray(colors) ? colors : [], at = Object.create(null), n = list.map(function () { return 0; });
  list.forEach(function (c, i) { const k = String(c == null ? '' : c).trim().toLowerCase(); if (k && at[k] === undefined) at[k] = i; });
  const add = function (s) { if (!s) return; String(s).split(',').forEach(function (w) { const i = at[w.trim().toLowerCase()]; if (i !== undefined) n[i]++; }); };
  (orders || []).forEach(function (o) { ((o && o.lines) || []).forEach(function (l) { if (l) add(l.color); }); });
  const byH = garments && garments.byHsl; if (byH && typeof byH.forEach === 'function') byH.forEach(function (g) { if (g) add(g.color); });
  return n;
}
/* @detail @settings — the shop's Detail colors, most used first, left to right */
function colorsByUse(colors, orders, garments) {
  const list = Array.isArray(colors) ? colors.slice() : [], n = colorCounts(list, orders, garments);
  const free = list.map(function (c, i) { return i; }).filter(function (i) { return !COLOR_CATCHALL.test(String(list[i] == null ? '' : list[i]).trim()); });
  const ranked = free.slice().sort(function (a, b) { return n[b] - n[a] || a - b; }), out = list.slice();
  free.forEach(function (slot, j) { out[slot] = list[ranked[j]]; });
  return out;
}
/* @detail @settings */
function listsByUse(L, colorsFn) {
  const by = typeof colorsFn === 'function' ? colorsFn() : null;
  if (!Array.isArray(by) || by.length !== L.colors.length) return L;
  const a = by.map(String).sort(), b = L.colors.map(String).sort();
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return L;
  return { colors: by.slice(), patterns: L.patterns };
}
/* @detail @port */
function v1DeOrder(o) {
  const x = textsM.v1OrderFull(o, null), sc = o.scanned || [];
  (o.lines || []).forEach(function (l, i) { if (x.lines[i]) x.lines[i].assembled = !!l.lineId && sc.indexOf(l.lineId) >= 0; });
  x.asmComplete = false; return x;
}
/* @detail @port */
function v1DeLine(l, isWF) {
  const x = { priceId: l.priceId || null, hsl: l.hsl || '', color: l.color || '', pattern: l.pattern || '', desc: l.desc || '', brand: l.brand || '' };
  if (isWF) x.wf = true; if (l.noTag) x.noHsl = true; return x;
}
let bare0 = null;
/* @detail */
function bare() { return bare0 || (bare0 = kit({})); }
/* @detail @order — an order can still be detailed or edited unless it is picked up, voided or split into bags */
function canEdit(o) { return !!o && bare().isActive(v1DeOrder(o)); }
/* @detail @render */
function intakeNote(o) { return o ? bare().intakeNoteHtml(v1DeOrder(o)) : ''; }
/* @assemble @render */
function asmNote(o) { return o ? bare().asmNoteHtml(v1DeOrder(o)) : ''; }
/* @detail @order — whether a ticket has anything on it */
function hasContent(draft, o) { const x = { lines: (draft && draft.lines) || [], orderUpcharges: (draft && draft.orderUpcharges) || [] };
  if (o) { x.quickCount = +o.pieces || 0; x.comments = o.note || ''; x.alterations = !!o.alterations; }
  return bare().draftHasContent(x); }
/* @detail @port */
function kitFor(v, ctx) {
  const c0 = ctx || {}, book = (v && v.pricebook) || {}, L = lists(book);
  let os = null, oById = null, cs = null;
  const loadO = function () { if (!os) { os = ((v && v.orders) || []).map(v1DeOrder); oById = Object.create(null); os.forEach(function (o) { oById[o.id] = o; }); } return os; };
  const loadC = function () { if (!cs) { cs = Object.create(null); ((v && v.customers) || []).forEach(function (c) { if (c && c.id) cs[c.id] = textsM.v1CustFull(c); }); } return cs; };
  const DB = { get orders() { return loadO(); }, prices: (book.items || []).map(function (i) { return { id: i.itemId, name: i.name || '', askPrice: !!i.askPrice }; }) };
  const env = function (over) { return Object.assign({ DB: DB, S: function () { return L; }, order: function (id) { loadO(); return oById[id] || null; }, cust: function (id) { return loadC()[id] || null; },
    toast: c0.toast, document: c0.document, window: c0.window, modal: c0.modal, closeModal: c0.closeModal, go: c0.go }, over || {}); };
  const onLine = function (l, oid, i) { const lines = []; lines[i] = l; return kit(env({ order: function () { return { id: oid, lines: lines }; }, saveDB: c0.saveDB, detailLine: c0.detailLine })); };
  return {
    lists: L, canEdit: canEdit, intakeNote: intakeNote, asmNote: asmNote, hasContent: hasContent,
    pieceCheck: function (l, isWF) {
      const msgs = [], o = { id: 'o', number: '', customerId: '', lines: [v1DeLine(l, isWF)] };
      const ok = kit(env({ order: function () { return o; }, toast: function (m) { msgs.push(String(m)); }, window: {} })).saveLineCore('o', 0);
      return { ok: !!ok, msg: msgs[msgs.length - 1] || '' };
    },
    chips: function (oid, i, l) { const LU = listsByUse(L, c0.colors); return kit(env({ S: function () { return LU; } })).detailChips(oid, i, l); },
    toggleColor: function (l, oid, i, c) { onLine(l, oid, i).dlToggleColor(oid, i, c); return l.color; },
    setPattern: function (l, oid, i, p) { onLine(l, oid, i).dlSet('pattern', oid, i, p); return l.pattern; },
    missing: function () { kit(env()).asmMissing(); }
  };
}
/* @detail @log */
function stampPieces(lines, saved, who, now) {
  const byId = Object.create(null), K = ['priceId', 'hsl', 'color', 'pattern'], S3 = ['detailBy', 'detailByName', 'detailAt'], out = [];
  (saved || []).forEach(function (l) { if (l && l.lineId) byId[l.lineId] = l; });
  const name = String((who && who.name) || '').slice(0, 80);
  (lines || []).forEach(function (l, i) {
    if (!l || l.happyBag) return; const was = l.lineId ? byId[l.lineId] || null : null;
    S3.forEach(function (k) { if (was && was[k] != null) l[k] = was[k]; else delete l[k]; });
    const moved = was ? K.some(function (k) { return String(l[k] || '') !== String(was[k] || ''); }) : K.some(function (k) { return !!l[k]; });
    if (!moved) return;
    const x = { priceId: l.priceId || null, hsl: l.hsl || '', color: l.color || '', pattern: l.pattern || '', desc: l.desc || '-', wf: true }, prev = was && was.detailByName ? was.detailByName : undefined;
    if (prev !== undefined) x.detailedBy = prev;
    const o = { id: 'o', number: '', customerId: '', lines: [x] };
    kit({ order: function () { return o; }, empName: function () { return name; }, window: {} }).saveLineCore('o', 0);
    if (x.detailedBy === prev) return;
    l.detailByName = String(x.detailedBy).slice(0, 80); l.detailAt = Math.round(Number(now) || 0); if (who && who.id) l.detailBy = String(who.id).slice(0, 64); else delete l.detailBy;
    out.push(i);
  });
  return out;
}
const prefsM = require('./prefs'), garmentsM = require('../aggregates/garments');
