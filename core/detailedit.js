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
/* @detail @price @order — detailing: prices typed by hand and changed later (src/detailedit/02-prices.js) */
/* @detail @price @garment — a ticket whose price is SET */
function priceSet(o) { return !!o && !o.voided && (o.status === 'ready' || o.status === 'pickedup'); }
const CARD_KEYS = ['desc', 'brand', 'color', 'pattern', 'priceId'];
/* @detail @garment — the Detail draft of a price-set ticket */
function garmentDraft(draft, o, garments) {
  if (!draft || !priceSet(o)) return draft;
  (draft.lines || []).forEach(function (l) { const g = l && l.hsl ? garmentsM.of(garments, l.hsl) : null; if (!g || (g.custId && o.custId && g.custId !== o.custId)) return;
    if (g.priceId != null && g.priceId !== l.priceId) delete l.service;
    CARD_KEYS.forEach(function (k) { if (g[k] != null) l[k] = g[k]; }); });
  return draft;
}
/* @detail @garment @fact — the garment.set facts a draft's pieces teach the shop */
function garmentFacts(lines, book, custId, garments, base) {
  const sig = function (x) { return JSON.stringify(garmentsM.KEYS.map(function (k) { return x[k] == null ? null : x[k]; })); }, out = [];
  const key = function (l, i) { return l && l.lineId ? 'id:' + l.lineId : '#' + i; }, was = Object.create(null); (base || []).forEach(function (l, i) { if (l) was[key(l, i)] = l; });
  (lines || []).forEach(function (l, i) { const had = l && l.hsl ? garmentsM.of(garments, l.hsl) : null; let g = prefsM.garmentOf(l, book, custId, had); if (!g) return;
    if (base && had) {
      if (had.custId && custId && had.custId !== custId) return;
      const g0 = was[key(l, i)] ? prefsM.garmentOf(was[key(l, i)], book, custId, had) : null;
      if (g0) { const m = { hsl: g.hsl }; garmentsM.KEYS.forEach(function (k) { const ed = JSON.stringify(g[k] == null ? null : g[k]) !== JSON.stringify(g0[k] == null ? null : g0[k]), x = ed ? g[k] : had[k]; if (x != null) m[k] = JSON.parse(JSON.stringify(x)); });
        if (custId && !m.custId) m.custId = custId; g = m; }
    }
    if (!had || sig(had) !== sig(g)) out.push(g); });
  return out;
}
/* @detail @order @money */
function openPrices(o) {
  if (o.redoAll) return 'redo'; if (priceSet(o)) return null;
  return [(o.lines || []).map(function (l) { return Number(l && l.cents) || 0; }), (o.adjustments || []).filter(function (a) { return a && !(a.name === 'Discount' && (a.basis === 'percent' ? Number(a.percent) < 0 : Number(a.cents) < 0)); }).map(function (a) { return [String(a.name || ''), a.basis === 'percent' ? Number(a.percent) + '%' : Number(a.cents) || 0]; })];
}
/* @detail @order — the base a Detail draft is taken over */
function draftBase(o) { if (!o) return ''; return JSON.stringify([(o.lines || []).map(function (l, i) { return l && l.lineId ? String(l.lineId) : '#' + i; }), (o.childOrders || []).map(String), priceSet(o), openPrices(o)]); }
/* @detail @order @money */
function baseRepriced(base, o) { let b = null; try { b = JSON.parse(base); } catch (e) { b = null; } if (!Array.isArray(b) || !o) return base; b[3] = openPrices(o); return JSON.stringify(b); }
/* @detail @order @money — why a draft taken over base cannot be saved on the order as it is now, in words for the clerk */
function draftStale(draft, o, base, elsewhere) {
  if (!o || !draft) return '';
  const own = Object.create(null); (o.lines || []).forEach(function (l) { if (l && l.lineId) own[l.lineId] = true; });
  for (const l of (draft.lines || [])) { const at = l && l.lineId && !own[l.lineId] && elsewhere ? elsewhere(l.lineId) : null; if (at) return 'a piece on this screen is on ' + at + ' now'; }
  if (base == null) {
    if (o.status !== 'received' && o.status !== 'detailed') return 'it went on through the shop since this was typed';
    const d = Object.create(null); (draft.lines || []).forEach(function (l) { if (l && l.lineId) d[l.lineId] = true; });
    return (o.lines || []).some(function (l) { return l && l.lineId && !d[l.lineId]; }) ? 'its pieces changed at another station since this was typed' : '';
  }
  const now = draftBase(o); if (base === now) return '';
  let b = null; try { b = JSON.parse(base); } catch (e) { b = null; } const n = JSON.parse(now);
  if (!b) return 'it changed at another station';
  if (JSON.stringify(b[1]) !== JSON.stringify(n[1])) return 'a bag was made from it at assembly';
  if (b[2] !== n[2]) return n[2] ? 'it was racked Ready (its total is set)' : 'it was taken off the rack';
  if (JSON.stringify(b[0]) !== JSON.stringify(n[0])) return 'its pieces changed at another station';
  return b[3] && n[3] && n[3] !== 'redo' && JSON.stringify(b[3]) !== JSON.stringify(n[3]) ? 'its price was changed at another station' : '';
}
/* @detail @garment — on a price-set ticket, what the draft changed that only a garment card cannot carry */
function setChanges(draft, o) {
  const key = function (l, i) { return l && l.lineId ? 'id:' + l.lineId : '#' + i; }, was = Object.create(null); ((o && o.lines) || []).forEach(function (l, i) { if (l) was[key(l, i)] = l; });
  const ls = (draft && draft.lines) || [];
  if (ls.some(function (l, i) { return !l || !was[key(l, i)]; })) return 'add';
  if (ls.length !== Object.keys(was).length) return 'remove';
  if (ls.some(function (l, i) { return String(l.hsl || '').trim() !== String(was[key(l, i)].hsl || '').trim(); })) return 'tag';
  return '';
}
const pricingM = require('./pricing'), prepayM = require('./prepay');
/* @detail @money @price — why a Ready ticket cannot be re-priced now, in words */
function setFixWhy(o, money) {
  if (!o) return 'it is not on file';
  if (o.voided) return 'it is voided';
  if (o.status === 'pickedup') return 'it was picked up — money already taken is corrected by the owner';
  if (o.status === 'split') return 'it was split into its bags';
  if (o.status !== 'ready') return 'it is not Ready';
  const mo = (money && money.orders && money.orders[o.id]) || {};
  if (['paid', 'deposit', 'credit', 'drawn', 'forgiven'].some(function (f) { return (Number(mo[f]) || 0) > 0; })) return 'money is already on it (paid, a deposit or credit) — the owner decides any difference';
  if ((o.adjustments || []).some(function (a) { return /^No charge \(comp\)/.test(String(a.name || '')); })) return 'it is comped';
  const asked = prepayM.ownerAsked(o); if (asked) return 'the owner is asked about it (' + asked + ')';
  return '';
}
const TYPED_KEYS = ['typedBy', 'typedByName', 'typedWhy', 'typedWas'], TYPED_NEEDS = 'prices', TYPED_MONEY = ['paid', 'deposit', 'credit', 'drawn', 'forgiven'];
/* @detail @price @money @permission */
function typedNo(l, it, o, money, fresh, orders) {
  if (!l) return 'Open the piece first';
  if (l.happyBag) return 'The Happy Bag is no charge';
  if (l.wfLbs != null || l.wfLoad) return 'Wash & fold is priced by its weight — change the weight, or the price per pound in Admin';
  if (!l.priceId || !it) return 'Pick what the piece is first — then its price can be typed';
  if (it.askPrice) return 'This item’s price is typed in its own box';
  if (l.redo === true) return 'This piece is a Redo and costs nothing — tap ↩ Charge it again first';
  if (fresh || !o) return '';
  if (o.redoAll) return 'The whole order is a Redo and costs nothing — the owner takes that off first';
  const why = setFixWhy(o.status === 'ready' || o.status === 'pickedup' || o.status === 'split' || o.voided ? o : Object.assign({}, o, { status: 'ready' }), money);
  const top = o.parentId || o.id, kin = why ? null : (orders || []).filter(function (x) { return x && x.id !== o.id && (x.id === top || x.parentId === top) && TYPED_MONEY.some(function (f) { return (Number((((money && money.orders) || {})[x.id] || {})[f]) || 0) > 0; }); })[0];
  if (kin) return 'The price stays as it is: money is already on ' + kin.number + ', which this ticket belongs with. Give money back as a store credit (the customer’s page), or take it off with a discount';
  return why ? 'The price stays as it is: ' + why + '. Give money back as a store credit (the customer’s page), or take it off with a discount' : '';
}
/* @detail @price */
function typedLoose(lines, o) {
  if (!o || o.voided || o.status !== 'ready') return false; const t = Object.create(null); (o.lines || []).forEach(function (l) { if (l && l.lineId) t[l.lineId] = l; });
  return (lines || []).some(function (l) { const x = l && l.typedBy && l.lineId ? t[l.lineId] : null; return !!x && Number(x.baseCents) !== Number(l.baseCents); });
}
/* @detail @price */
function typedSet(l, cents, why, by, ready) {
  const d = function (c) { return '$' + ((Number(c) || 0) / 100).toFixed(2); }, was = Number(l.baseCents) || 0;
  if (cents == null) { if (!Number.isInteger(l.typedWas)) return { bad: true, said: 'This piece has no typed price' }; l.baseCents = l.typedWas; TYPED_KEYS.forEach(function (k) { delete l[k]; }); return { said: '↩ Back to ' + d(l.baseCents) + ' (it was ' + d(was) + ')' }; }
  const w = String(why || '').trim();
  if (!(Number.isInteger(cents) && cents >= 1 && cents <= 100000)) return { bad: true, said: 'Type a price from $0.01 to $1,000' };
  if (!w) return { bad: true, said: 'Say why the price is different — it goes on the Activity log' }; if (w.length > 80) return { bad: true, said: 'Keep the reason to 80 characters (it is ' + w.length + ')' };
  if (!by || !by.id) return { bad: true, said: '🔒 Needs a person who may change prices — nothing changed' };
  if (!Number.isInteger(l.typedWas)) l.typedWas = was; l.baseCents = cents; l.typedWhy = w; l.typedBy = String(by.id).slice(0, 60); if (by.name) l.typedByName = String(by.name).slice(0, 80); else delete l.typedByName;
  return { said: '💲 This piece is ' + d(cents) + ' (it was ' + d(was) + '), before its own charges. ' + (ready ? 'This ticket is Ready: press 💾 Save, then “This ticket too”, to put it on the ticket' : 'It is kept with the piece') };
}
/* @detail @price @render */
function typedBox(l, it, o, fresh, f) {
  if (!l || !it || !l.priceId || it.askPrice || l.happyBag || l.redo === true || l.wfLbs != null || l.wfLoad || (!fresh && o && (o.voided || o.status === 'pickedup' || o.redoAll))) return '';
  const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }, d = function (c) { return '$' + ((Number(c) || 0) / 100).toFixed(2); }, on = Number.isInteger(l.typedWas);
  if (f) return '<div class="card note det-typed" style="margin-top:8px"><b>💲 A price for this one piece</b><p class="muted" style="margin:4px 0 0">It is ' + d(l.baseCents) + ' now, before its own charges. Only this ticket changes: the price book and the next visit stay as they are.</p><div class="row" style="align-items:flex-end;gap:8px;flex-wrap:wrap;margin-top:6px">' +
    '<label>New price ($)<input data-dt="price" id="dltprice" inputmode="decimal" autocomplete="off" style="width:120px" placeholder="0.00" value="' + esc(f.price || '') + '"></label><label style="flex:1;min-width:180px">Why? <span class="muted">(needed)</span><input data-dt="why" maxlength="80" autocomplete="off" placeholder="e.g. price agreed by phone" value="' + esc(f.why || '') + '"></label>' +
    '<button class="go" data-act="det-typed-ok">Use this price</button><button class="plain" data-act="det-typed-x">Cancel</button></div></div>';
  return '<div class="row det-typed" style="margin-top:8px;align-items:center;gap:8px;flex-wrap:wrap">' + (on ? '<span>💲 <b>' + d(l.baseCents) + '</b> typed by hand' + (l.typedByName ? ' by ' + esc(l.typedByName) : '') + ' <span class="muted">(it was ' + d(l.typedWas) + ') · ' + esc(l.typedWhy || '') + '</span></span><button class="plain" data-act="det-typed-off">↩ Back to ' + d(l.typedWas) + '</button>' : '') +
    '<button class="plain" data-act="det-typed" title="Give this one piece its own price on this ticket — for someone who may change prices, with a reason">💲 ' + (on ? 'Change it' : 'Type a price for this piece') + '</button></div>';
}
/* @detail @price — a Ready ticket priced again from what was changed on THIS screen */
function setReprice(lines, o, book, rate, charges, base) {
  const tl = Object.create(null), td = Object.create(null), bl = Object.create(null);
  ((o && o.lines) || []).forEach(function (l) { if (l && l.lineId) tl[l.lineId] = l; });
  pricingM.draftFromOrder(o || {}).lines.forEach(function (l) { if (l && l.lineId) td[l.lineId] = l; });
  (base || []).forEach(function (l) { if (l && l.lineId) bl[l.lineId] = l; });
  const items = (book && book.items) || [], WORDS = PIECE_WORDS;
  const priceKey = function (l) { return JSON.stringify([l.priceId || null, Number(l.baseCents) || 0, (l.upcharges || []).map(function (u) { return [u.upId || u.name || '', Number(u.cents) || 0, Number(u.qty) || 0]; }), Number(l.wfLbs) || 0]); };
  const ls = (lines || []).map(function (l) { const x = JSON.parse(JSON.stringify(l)), t = x.lineId ? tl[x.lineId] : null, d = x.lineId ? td[x.lineId] : null, b0 = x.lineId ? bl[x.lineId] : null;
    if (d && b0 && priceKey(x) === priceKey(b0)) { const y = JSON.parse(JSON.stringify(d)); WORDS.forEach(function (k) { if (x[k] != null && x[k] !== '') y[k] = x[k]; else if (b0[k]) { if (k === 'desc') y[k] = ''; else delete y[k]; } }); return y; }
    if (t && x.priceId && x.priceId !== t.priceId && Number(x.baseCents) === Number(t.baseCents)) { const it = items.filter(function (q) { return q.itemId === x.priceId; })[0];
      if (it) { x.baseCents = it.cents; TYPED_KEYS.forEach(function (k) { delete x[k]; }); if (it.service) x.service = it.service; const ok = pricingM.offeredForPiece(book, it).map(function (u) { return u.upId; }); x.upcharges = (x.upcharges || []).filter(function (u) { return !u.upId || ok.indexOf(u.upId) >= 0; }); } }
    return x; });
  const b = pricingM.repriceKeep(o, { lines: ls, orderUpcharges: charges || [] }, rate), now = b.priced.totalCents, was = Number(o && o.total) || 0, pieces = [];
  b.payload.lines.forEach(function (pl, i) { const t = ls[i] && ls[i].lineId ? tl[ls[i].lineId] : null, w = t ? Number(t.cents) || 0 : 0; if (pl.cents !== w) pieces.push(Object.assign({ n: i + 1, desc: pl.desc, wasCents: w, nowCents: pl.cents }, ls[i] && ls[i].typedBy && (!t || Number(t.baseCents) !== Number(ls[i].baseCents)) ? { typed: true } : {})); });
  return { moved: pieces.length > 0, was: was, now: now, payload: b.payload, pieces: pieces };
}
const PIECE_WORDS = ['desc', 'brand', 'color', 'pattern', 'note'];
/* @detail @order @print */
function wordsFix(o, lines, base, moved) {
  const by = function (ls) { const m = Object.create(null); (ls || []).forEach(function (l) { if (l && l.lineId) m[l.lineId] = l; }); return m; }, t = by(o && o.lines), b = by(base), words = [], was = [], s = function (x) { return String(x == null ? '' : x); };
  if (!o || o.voided || o.status !== 'ready') return null;
  const off = (moved || []).map(function (m) { return m.n; });
  (lines || []).forEach(function (l, i) { const tl = l && l.lineId ? t[l.lineId] : null, bl = l && l.lineId ? b[l.lineId] : null; if (!tl || !bl) return; const w = {}, w0 = {};
    (off.indexOf(i + 1) >= 0 ? ['note'] : PIECE_WORDS).forEach(function (k) { if (s(l[k]) !== s(bl[k]) && s(l[k]) !== s(tl[k])) { w[k] = s(l[k]).slice(0, k === 'note' ? 300 : k === 'desc' ? 200 : 80); w0[k] = s(tl[k]); } });
    if (Object.keys(w).length) { words.push(Object.assign({ lineId: l.lineId }, w)); was.push(Object.assign({ lineId: l.lineId }, w0)); } });
  return words.length ? { words: words, was: was } : null;
}
/* @detail @print — a HOUSEHOLD ticket */
function household(o, book) {
  if (!o) return false; if (o.kind === 'household') return true;
  const items = (book && book.items) || [];
  return (o.lines || []).some(function (l) { if (!l) return false; const it = l.priceId ? items.filter(function (x) { return x.itemId === l.priceId; })[0] : null;
    return /household|bedding/i.test([l.service || '', it ? it.service || '' : '', it ? it.cat || '' : ''].join(' ')) || /comforter|drape|linen/i.test([l.service || '', it ? it.service || '' : ''].join(' ')); });
}
/* @detail @price — the piece's describe-&-price item */
function askIt(book, l) { if (!l || !l.priceId) return null; const it = ((book && book.items) || []).filter(function (x) { return x.itemId === l.priceId; })[0]; return it && it.askPrice ? it : null; }
/* @detail @price — what the save says about a describe-&-price piece still missing its price or its words */
function askWhy(book, l, i) {
  const it = askIt(book, l); if (!it) return '';
  if (!(Number(l.baseCents) > 0) && l.redo !== true) return 'Piece ' + (i + 1) + ' (' + (prefsM.typedName(l, it) || it.name) + '): type its price';
  if (!prefsM.descWords(l, it)) return 'Piece ' + (i + 1) + ' (' + it.name + '): say what it is in the Description box — it prints on the ticket';
  return '';
}
/* @detail @price @input */
function priceCents(s) {
  const m = /^\$?\s*([1-9]\d{0,2}(?:,\d{3})+|\d*)(?:\.(\d{0,2}))?$/.exec(String(s == null ? '' : s).trim()); if (!m || !(m[1] || m[2])) return 0;
  const c = Number(String(m[1] || '0').replace(/,/g, '')) * 100 + Number(((m[2] || '') + '00').slice(0, 2)); return c >= 1 && c <= 100000 ? c : 0;
}
/* @detail @price @input — what the price box tells the person when what they typed keeps no price */
function priceWhy(s) { const t = String(s == null ? '' : s).trim(); return priceCents(t) || ['', '$', '0', '0.', '.'].indexOf(t) >= 0 ? '' : 'Type a price from $0.01 to $1,000'; }
/* @detail @price @garment — detailing: damage, and redo at no charge (src/detailedit/03-damage.js) */
/* @detail @price @render — the price box on a describe-&-price piece */
function askPriceBox(l, it, set) {
  if (!it || !it.askPrice) return '';
  if (l && l.redo === true) return '<p class="muted" style="margin:10px 0 0">📝 🔁 A Redo has no price to type — say what it is in the <b>Description</b> box (those words print on the ticket).</p>';
  const val = Number(l && l.baseCents) > 0 ? (l.baseCents / 100).toFixed(2) : '';
  return '<div class="card note" style="margin-top:10px"><label style="display:block">📝 Price for this piece' + (set ? ' <span class="muted">🔒 set when it was racked</span>' : ' <span class="bad">required — type it</span>') + '<input data-dp="price" id="dlprice" inputmode="decimal" autocomplete="off"' + (set ? ' readonly' : '') + ' value="' + val + '" placeholder="e.g. 12.50" style="width:130px;font-size:18px"> <span class="bad" id="dlpricewhy"></span></label>' +
    '<p class="muted" style="margin:4px 0 0">Say what it is in the <b>Description</b> box — those words print on the ticket.</p></div>';
}
/* @detail @garment — the damages and stains recorded on one tag at its earlier visits, newest first */
function tagDamages(orders, hsl, notOrder) {
  const h = String(hsl == null ? '' : hsl).trim(), out = [], seen = Object.create(null); if (!h) return out;
  const os = orders || [], hits = []; let me = null;
  os.forEach(function (o) {
    if (!o) return; if (notOrder && o.id === notOrder) me = o;
    if (!o.voided && (o.lines || []).some(function (l) { return l && String(l.hsl == null ? '' : l.hsl).trim() === h; })) hits.push(o);
  });
  const up = Object.create(null), when = Object.create(null); let want = null;
  const link = function (o) { if (!o || o.id in up) return; up[o.id] = o.parentId || ''; when[o.id] = Number(o.receivedAt) || 0; if (o.parentId && !(o.parentId in up)) (want = want || Object.create(null))[o.parentId] = 1; };
  link(me); hits.forEach(link);
  while (want) { const w = want; want = null; os.forEach(function (o) { if (o && w[o.id]) link(o); }); }
  const rootOf = function (id) { for (let n = 0; up[id] && n < 50; n++) id = up[id]; return id; }, visit = notOrder ? rootOf(notOrder) : null;
  let at = me ? when[me.id] : 0; if (at && when[visit]) at = Math.min(at, when[visit]);
  hits.sort(function (a, b) { return (b.receivedAt || 0) - (a.receivedAt || 0); }).forEach(function (o) {
    if (visit && rootOf(o.id) === visit) return;
    if (at && (Number(o.receivedAt) || 0) >= at) return;
    (o.lines || []).forEach(function (l, i) {
      if (!l || String(l.hsl == null ? '' : l.hsl).trim() !== h) return;
      (l.stains || []).forEach(function (s) {
        if (!s || !String(s.note || '').trim()) return;
        const k = (l.lineId || (o.id + ':' + i)) + '|' + String(s.note).trim() + '|' + !!s.notRemoved; if (seen[k]) return; seen[k] = true;
        out.push({ number: String(o.number || ''), at: o.receivedAt || 0, note: String(s.note).trim(), notRemoved: !!s.notRemoved });
      });
    });
  });
  return out;
}
/* @detail @garment @render — the garment card's 🟡 Damages line */
function damagesHtml(cur, earlier) {
  const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  const one = function (s) { return (s.notRemoved ? '🚫 ' : '🟡 ') + esc(s.note) + (s.notRemoved ? ' <span class="bad">did not come out</span>' : ''); };
  const day = function (ms) { try { return new Date(ms).toLocaleDateString([], { timeZone: SHOP.TIMEZONE, month: 'numeric', day: 'numeric', year: '2-digit' }); } catch (e) { return ''; } };
  const now = (cur || []).filter(function (s) { return s && String(s.note || '').trim(); }).map(one).join(' · ');
  const was = (earlier || []).slice(0, 6).map(function (s) { return one(s) + ' <span class="muted">(' + esc(s.number) + (s.at ? ', ' + day(s.at) : '') + ')</span>'; });
  const more = (earlier || []).length > 6 ? '<br><span class="muted">… and ' + ((earlier || []).length - 6) + ' more — 🕘 Its history</span>' : '';
  return (now || '<span class="muted">none noted this visit</span>') + (was.length ? '<div class="dmg-was" style="font-weight:400;margin-top:4px"><span class="muted">Earlier visits:</span><br>' + was.join('<br>') + more + '</div>' : '');
}
/* @detail @garment @render — the piece form's reminder under Damages & stains */
function damagesBefore(earlier) {
  if (!(earlier || []).length) return '';
  return '<div class="card note dmg-before" style="margin-top:8px"><b>🟡 Noted on this tag before</b> <span class="muted">— check whether it is still there, and note it again above if it is</span>' +
    damagesHtml([], earlier).replace('<span class="muted">none noted this visit</span>', '') + '</div>';
}
/* @detail @render — the Description box's hint */
function descHint(it) { return it && it.askPrice ? '<span class="bad">required — say what it is (it prints on the ticket)</span>' : '<span class="muted">(optional) — type it; tap a suggested word</span>'; }
/* @detail @price @permission */
const REDO_NEEDS = 'adjust';
/* @order @permission */
const KEEP_DATE_NEEDS = 'adjust';
/* @detail @price */
function redoNo(l) {
  if (!l) return 'Open the piece first';
  if (l.happyBag) return 'The Happy Bag is no charge already';
  if (l.wfLbs != null || l.wfLoad) return 'A wash & fold bag is weighed and charged by the pound — 🔁 Redo is for a garment brought back to be done again';
  if (!l.priceId) return 'Pick what the piece is first — a Redo is detailed like any piece (its tag, item, color and pattern), then it costs nothing';
  return '';
}
/* @detail @price */
function redoSet(l, on, book, opts) {
  opts = opts || {};
  if (on) {
    const no = redoNo(l); if (no) return { bad: true, said: no };
    const by = opts.by && opts.by.id ? opts.by : null;
    if (!by) return { bad: true, said: '🔒 A Redo — no charge is approved by a manager or the owner — nothing changed' };
    l.redo = true; l.redoBy = String(by.id).slice(0, 60); if (by.name) l.redoByName = String(by.name).slice(0, 80); else delete l.redoByName;
    return { said: '🔁 Redo — no charge: this piece is $0.00 on the ticket' + (by.name ? ' — approved by ' + String(by.name).slice(0, 80) : '') + '. Say why if you like (re-spot) — the Activity log names it' };
  }
  if (!l) return { bad: true, said: 'Open the piece first' };
  delete l.redo; delete l.redoWhy; delete l.redoBy; delete l.redoByName;
  const it = l.priceId ? ((book && book.items) || []).filter(function (x) { return x.itemId === l.priceId; })[0] : null, dropped = [];
  if (it && !it.askPrice && !(Number(l.baseCents) > 0)) l.baseCents = Number(it.cents) || 0;
  l.upcharges = (l.upcharges || []).filter(function (u) { if (Number(u.cents) !== 0) return true; const d = ((book && book.upcharges) || []).filter(function (x) { return x.upId === u.upId; })[0];
    if (d && d.basis !== 'manual' && d.basis !== 'percent') { u.cents = (Number(u.qty) > 0 ? Number(u.qty) : 1) * (Number(d.cents) || 0); return true; } dropped.push(String(u.name || 'a charge')); return false; });
  if (it && !l.upcharges.some(pricingM.isNewHslFee)) { const probe = { upcharges: [], prefOff: l.prefOff, noTag: l.noTag, wfLbs: l.wfLbs }; prefsM.autoFee(probe, book, !!(book && book.hslFree), !!opts.returning); if (probe.upcharges.length) dropped.push(String(probe.upcharges[0].name)); }
  const now = pricingM.priceOrder({ lines: [l], orderUpcharges: [] }, 0).lineCents[0];
  return { said: '↩ Redo taken off — this piece is charged again: $' + (now / 100).toFixed(2) + (dropped.length ? ' · put back by hand if it applies: ' + dropped.join(', ') : '') + (it && it.askPrice && !(Number(l.baseCents) > 0) ? ' · type its price' : ''), dropped: dropped };
}
/* @detail @price @render */
function redoBox(l, set) {
  if (!l || set || redoNo(l)) return '';
  const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  if (l.redo !== true) return '<div class="row det-redo" style="margin-top:8px"><button class="plain" data-act="det-redo" data-on="1" title="The customer brought it back to be done again (a spot that did not come out): it is detailed like any piece and costs nothing — a manager or the owner approves it (their PIN, when it is not them on Detail)">🔁 Redo — no charge</button></div>';
  return '<div class="card note det-redo" style="margin-top:8px"><div class="row" style="align-items:center;gap:8px;flex-wrap:wrap"><b>🔁 REDO — no charge</b><span class="muted">$0.00 on the ticket, whatever its item and upcharges say' + (l.redoByName ? ' · approved by ' + esc(l.redoByName) : '') + ' · REDO prints under it · the Activity log names it</span></div>' +
    '<div class="row" style="align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px"><label style="flex:1">Why? <span class="muted">(optional)</span><input data-dp="redoWhy" id="dlredowhy" maxlength="80" autocomplete="off" placeholder="e.g. re-spot" value="' + esc(l.redoWhy || '') + '"></label><button class="plain" data-act="det-redo" data-on="0">↩ Charge it again</button></div></div>';
}
/* @detail @price */
function redoClean(lines) {
  (lines || []).forEach(function (l) { if (!l) return;
    if (l.redo !== true) { delete l.redo; delete l.redoWhy; delete l.redoBy; delete l.redoByName; return; }
    l.upcharges = (l.upcharges || []).filter(function (u) { return !pricingM.isNewHslFee(u); });
    const w = String(l.redoWhy == null ? '' : l.redoWhy).replace(/[<>]/g, '').trim().slice(0, 80); if (w) l.redoWhy = w; else delete l.redoWhy; });
  return lines;
}
/* @detail @price @owner */
function redoAllNo(o, paidCents) {
  if (!o) return 'Open the order first';
  if (o.voided) return o.number + ' is voided — nothing to charge';
  if (o.status === 'split') return o.number + ' was split into bags — open the bag itself';
  if (priceSet(o)) return '🔒 ' + o.number + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ' — its total is set, so a Redo goes on a new ticket (🆕 New separate order)';
  if (o.redoAll) return '🔁 ' + o.number + ' is already a Redo — no charge';
  if (o.redoReq && o.redoReq.status === 'pending') return '🔁 A Redo request for ' + o.number + ' is already waiting on the owner';
  if (Number(paidCents) > 0) return '💵 $' + (Number(paidCents) / 100).toFixed(2) + ' is already paid on ' + o.number + ' — a Redo makes it no charge, so that money would be owed back. Refund it or make it store credit first';
  return '';
}
/* @detail @price */
function redoAllApply(draft, ra) {
  if (!draft || !ra) return draft;
  (draft.lines || []).forEach(function (l) { if (!l) return; l.redo = true; if (ra.byId) l.redoBy = String(ra.byId).slice(0, 60); else delete l.redoBy; if (ra.by) l.redoByName = String(ra.by).slice(0, 80); else delete l.redoByName;
    if (!String(l.redoWhy || '').trim() && String(ra.reason || '').trim()) l.redoWhy = String(ra.reason).replace(/[<>]/g, '').trim().slice(0, 80); });
  draft.orderUpcharges = [];
  return draft;
}
/* @detail @price */
function redoAllOff(draft, book, opts) {
  const dropped = [];
  opts = opts || {};
  ((draft && draft.lines) || []).forEach(function (l, i) { if (!l || l.redo !== true) return; const r = redoSet(l, false, book, typeof opts.returningOf === 'function' ? Object.assign({}, opts, { returning: !!opts.returningOf(l, i) }) : opts);     (r.dropped || []).forEach(function (d) { if (dropped.indexOf(d) < 0) dropped.push(d); }); });
  const now = pricingM.priceOrder({ lines: (draft && draft.lines) || [], orderUpcharges: [] }, 0).subCents;
  return { said: '↩ Redo taken off — the pieces are charged again: $' + (now / 100).toFixed(2) + ' before tax · Rush or any other order charge goes back on only if you tap it' + (dropped.length ? ' · put back by hand if it applies: ' + dropped.join(', ') : ''), dropped: dropped };
}
module.exports = { KEEP_DATE_NEEDS: KEEP_DATE_NEEDS, typedNo: typedNo, typedSet: typedSet, typedLoose: typedLoose, typedBox: typedBox, TYPED_NEEDS: TYPED_NEEDS, wordsFix: wordsFix, kit: kit, kitFor: kitFor, lists: lists, colorCounts: colorCounts, colorsByUse: colorsByUse, listsByUse: listsByUse, v1DeOrder: v1DeOrder, canEdit: canEdit, intakeNote: intakeNote, asmNote: asmNote, hasContent: hasContent, stampPieces: stampPieces,
  priceSet: priceSet, garmentDraft: garmentDraft, garmentFacts: garmentFacts, household: household, draftBase: draftBase, draftStale: draftStale, baseRepriced: baseRepriced, setChanges: setChanges,
  setFixWhy: setFixWhy, setReprice: setReprice, askIt: askIt, askWhy: askWhy, priceCents: priceCents, priceWhy: priceWhy, askPriceBox: askPriceBox, descHint: descHint, tagDamages: tagDamages, damagesHtml: damagesHtml, damagesBefore: damagesBefore,
  redoSet: redoSet, redoBox: redoBox, redoClean: redoClean, redoNo: redoNo, REDO_NEEDS: REDO_NEEDS, redoAllNo: redoAllNo, redoAllApply: redoAllApply, redoAllOff: redoAllOff };
