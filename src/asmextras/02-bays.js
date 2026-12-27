/* @assemble @bag @rack — assembly: bays, dates, the rack session, and its link to the records (src/asmextras/02-bays.js) */
  function say(){
    try{ ss.resume(); }catch(e){}
    var u=new SpeechSynthesisUtterance(text);
    if(typeof v==='string'&&v&&v!=='off'){ var vs=ss.getVoices()||[]; var pick=vs.filter(function(x){return x.name===v;})[0]; if(pick) u.voice=pick; }
    u.rate=1; u.pitch=1; u.volume=1;
    ss.speak(u);
    try{ ss.resume(); }catch(e){}
  }
  if(ss.speaking||ss.pending){ ss.cancel(); setTimeout(say,110); }
  else say();
}catch(e){} }
/* @assemble @settings — the bay-callout voice picker */
function asmVoiceSelect(){
  var v=S().asmVoice; var muted=(v==='off'||v===false); var cur=(typeof v==='string'&&v!=='off')?v:'';
  var vs=(window.speechSynthesis&&window.speechSynthesis.getVoices)?(window.speechSynthesis.getVoices()||[]):[];
  var o='<option value="off"'+(muted?' selected':'')+'>🔇 Mute</option>';
  o+='<option value=""'+(!muted&&!cur?' selected':'')+'>🔊 Default voice</option>';
  vs.forEach(function(x){ o+='<option value="'+esc(x.name)+'"'+(cur===x.name?' selected':'')+'>'+esc(x.name)+(x.lang?' ('+esc(x.lang)+')':'')+'</option>'; });
  if(!vs.length) o+='<option value="" disabled>(loading system voices…)</option>';
  return '<select title="Bay-callout voice" onchange="asmSetVoice(this.value)" style="max-width:230px;background:#11314f;color:#fff;border:1px solid #2c4a6b;border-radius:6px;padding:8px;font-size:13px">'+o+'</select>';
}
/* @assemble @settings — keep the chosen bay-callout voice and say a sample */
function asmSetVoice(val){ S().asmVoice=val; S()._t=hlcNow(); saveDB(); if(val!=='off') asmSpeak('Bay seven'); toast(val==='off'?'🔇 Bay callouts muted':'🔊 Voice set'); go('assemble'); }
/* @store — set this station's store, or all stores, remembered on the tablet and on its synced record */
function setStore(id){ if(id==='all'){ state.allStores=true; try{localStorage.setItem('dcpos_allstores','1');}catch(e){} } else { state.store=Number(id); state.allStores=false; try{localStorage.setItem('dcpos_store',String(state.store)); localStorage.setItem('dcpos_allstores','0');}catch(e){} }
  try{ stationRemember(); saveDB(); }catch(e){}
  render(); }
/* @store — the owner's rule, by station name, so a new station is right before anyone configures it */
var STATION_DEFAULTS=STORES.stationRules;
/* @store — the store a station's NAME says it serves */
function stationDefaultScope(nm){
  nm=String(nm||'');
  for(var i=0;i<STATION_DEFAULTS.length;i++){ if(STATION_DEFAULTS[i].re.test(nm)) return STATION_DEFAULTS[i].scope; }
  return null;
}
/* @store — a station that was never told which store it is */
function stationAdopt(){
  try{
    var picked=null; try{ picked=localStorage.getItem('dcpos_store'); }catch(e){}
    var allSet=null; try{ allSet=localStorage.getItem('dcpos_allstores'); }catch(e){}
    if(picked || allSet==='1') return '';
    var d=stationRecord();
    var sc=(d && d.scope!=null) ? d.scope : stationDefaultScope((d&&d.name)||wsName());
    if(sc==null) sc=(function(){ var p=(S().stores||[]).filter(function(x){return isPlantStore(x.id);})[0]; return p?p.id:1; })();
    if(sc==='all'){ state.allStores=true; try{ localStorage.setItem('dcpos_allstores','1'); }catch(e){} }
    else { state.store=Number(sc); state.allStores=false;
      try{ localStorage.setItem('dcpos_store',String(state.store)); localStorage.setItem('dcpos_allstores','0'); }catch(e){} }
    return (sc==='all')?'all stores':(((storeById(Number(sc))||{}).name)||('store '+sc));
  }catch(e){ return ''; }
}
/* @assemble @error @render — the big red NO BAY panel shown in place of the bay number when a scan went wrong */
function asmNoBayHero(){
  var h=''; if(state.asmError){ state.asmLoc=null;
    h+='<div class="panel" style="background:#c0392b;border-color:#c0392b;color:#fff;text-align:center;padding:20px;margin-top:8px"><div style="font-size:46px">🛑</div><div style="font-size:28px;font-weight:800;letter-spacing:1px">NO BAY — set this piece aside</div><div style="font-size:16px;opacity:.92;margin-top:4px">It does not go in a bay until the flag above is handled. The next good scan brings the bay number back.</div></div>';
  } return h;
}
/* @order @report — a date as YYYY-MM-DD in the SHOP's timezone */
function isoLocal(d){ return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @route — the next N Wednesdays—which is what a route day IS here */
function routeWeds(n){ var out=[],d=new Date(); d.setDate(d.getDate()+((3-d.getDay()+7)%7)); for(var i=0;i<(n||5);i++){ var x=new Date(d.getTime()); x.setDate(d.getDate()+i*7); out.push(isoLocal(x)); } return out; }
/* @assemble @bag */
function asmBagBayDate(oid,rest){
  var o=order(oid); if(!o) return;
  if(orderIsRoute(o)){
    var t=todayISO(), from=(o.promise&&o.promise>t)?o.promise:t, w0=new Date(from+'T12:00:00'), weds=[];
    do{ w0.setDate(w0.getDate()+1); }while(w0.getDay()!==3);
    for(var wi=0;wi<8;wi++){ var wx=new Date(w0.getTime()); wx.setDate(w0.getDate()+wi*7); weds.push(isoLocal(wx)); }
    modal('<h2>📅 New promise for the remaining '+rest+'</h2>'+
      '<p class="muted">'+esc(o.number)+' is promised '+esc(fmtDate(o.promise))+' today. The '+rest+' piece'+(rest===1?'':'s')+' still in production will move to the Wednesday you pick — route orders go out on the Wednesday run. The bag you are making now is unaffected.</p>'+
      '<label>🚚 Route Wednesday</label><select id="asmnd">'+weds.map(function(x,i){ return '<option value="'+x+'"'+(i===0?' selected':'')+'>'+(i===0?'next route Wed · ':'Wed · ')+esc(fmtDate(x))+'</option>'; }).join('')+'</select>'+
      '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="asmBagBayGo(\''+oid+'\')">🛍 Bag the bay &amp; re-promise ▶</button></div>');
    window.__asmBagOid=oid;
    var we=document.getElementById('asmnd'); if(we){ we.value=weds[0]; we.focus(); }
    return true;
  }
  var d7=isoLocal(new Date(Date.now()+7*86400000)), d14=isoLocal(new Date(Date.now()+14*86400000));
  var wed=(typeof routeWeds==='function')?(routeWeds(2)[1]||d7):d7;
  modal('<h2>📅 New promise for the remaining '+rest+'</h2>'+
    '<p class="muted">'+esc(o.number)+' is promised '+esc(fmtDate(o.promise))+' today. The '+rest+' piece'+(rest===1?'':'s')+' still in production will move to the date you pick — the bag you are making now is unaffected.</p>'+
    '<div class="row" style="gap:6px;flex-wrap:wrap;margin:8px 0">'+
      '<button class="back" onclick="asmBagBaySet(\''+d7+'\')">+1 week · '+esc(fmtDate(d7))+'</button>'+
      '<button class="back" onclick="asmBagBaySet(\''+d14+'\')">+2 weeks · '+esc(fmtDate(d14))+'</button>'+
      '<button class="back" onclick="asmBagBaySet(\''+wed+'\')">next route Wed · '+esc(fmtDate(wed))+'</button>'+
    '</div>'+
    '<label>Or pick a date</label><input id="asmnd" type="date" value="'+esc(d7)+'" onkeydown="if(event.key===\'Enter\')asmBagBayGo(\''+oid+'\')">'+
    '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="asmBagBayGo(\''+oid+'\')">🛍 Bag the bay &amp; re-promise ▶</button></div>');
  window.__asmBagOid=oid;
  var e=document.getElementById('asmnd'); if(e) e.focus();
}
/* @assemble @bag — one of the quick dates tapped */
function asmBagBaySet(d){ var e=document.getElementById('asmnd'); if(e) e.value=d; asmBagBayGo(window.__asmBagOid); }
/* @assemble @bag — bag the bay and re-promise the rest on the date in the box */
function asmBagBayGo(oid){
  oid=oid||window.__asmBagOid; var nd=(val('asmnd')||'').trim();
  if(!nd){ toast('Pick a date for the remaining pieces'); return; }
  window.__asmBagOid=null; closeModal(); asmRepromise(oid,nd);
}
/* @rack @employee — the orders racked in THIS session, keyed by number */
function rackSess(){ var e=empName()||''; if(!window.__rackSess || window.__rackSess.emp!==e){ window.__rackSess={emp:e, at:Date.now(), ids:{}}; } return window.__rackSess; }
/* @rack — one rack into this session */
function rackSessAdd(num, cid, loc){ if(!num) return; var s=rackSess(); s.ids[num]={num:num, name:custListLabel(cust(cid))||'', loc:loc||'', at:Date.now()}; }
/* @rack */
function rackSessReset(){ window.__rackSess={emp:empName()||'', at:Date.now(), ids:{}}; try{ toast('↺ Rack count reset'); }catch(e){} go('rack'); }
  return { orderIsRoute: orderIsRoute, orderHasHappyBag: orderHasHappyBag, happyBagBackByPrint: happyBagBackByPrint, happyBagReminder: happyBagReminder, asmHappyBagRemind: asmHappyBagRemind, validHsl: validHsl, custName: custName, custListLabel: custListLabel, garmentByHsl: garmentByHsl, hslLastSeen: hslLastSeen, asmMissedMsg: asmMissedMsg, asmErrorPanel: asmErrorPanel, asmNoBayHero: asmNoBayHero, todayISO: todayISO, fmtDate: fmtDate, statusPill: statusPill, asmDueRemainingCount: asmDueRemainingCount, asmDueToday: asmDueToday, asmRushTodayCount: asmRushTodayCount, asmRushToday: asmRushToday, clean: clean, unrackOrder: unrackOrder, unrackDo: unrackDo, isPlantStore: isPlantStore, storeLabel: storeLabel, rackAutoLoc: rackAutoLoc, asmAutoRack: asmAutoRack, orderMoveStoreDo: orderMoveStoreDo, asmReset: asmReset, asmHistory: asmHistory, asmSpeak: asmSpeak, asmVoiceSelect: asmVoiceSelect, asmSetVoice: asmSetVoice, setStore: setStore, STATION_DEFAULTS: STATION_DEFAULTS, stationDefaultScope: stationDefaultScope, stationAdopt: stationAdopt, routeWeds: routeWeds, asmBagBayDate: asmBagBayDate, asmBagBaySet: asmBagBaySet, asmBagBayGo: asmBagBayGo, rackSess: rackSess, rackSessAdd: rackSessAdd, rackSessReset: rackSessReset };
}
const STORES = require('./stores');
const printM = require('./print'), pricing = require('./pricing');
const V1_STATUS = { received: 'Received', detailed: 'Detailed', inprocess: 'In Process', assembled: 'Assembled', ready: 'Ready', pickedup: 'PickedUp', split: 'Split' };
/* @assemble @port */
function v1Status(o) { return o.voided ? 'Void' : (V1_STATUS[o.status] || o.status); }
/* @assemble @port */
function v1AsmOrder(o) {
  const x = printM.v1Order(o);
  x.status = v1Status(o); x.kind = o.kind || ''; x.rush = !!o.rush; x.createdAt = o.receivedAt || 0;
  x.rackLoc = o.where || ''; x.readyAt = o.readyAt || null; x.bay = (o.bay == null ? null : o.bay);
  if (!o.promise) delete x.promise;
  x.asmComplete = !!o.assembledAt; x.asmFound = (o.lines || []).filter(function (l) { return l.happyBag || (o.scanned || []).indexOf(l.lineId) >= 0; }).length;
  if (o.happyBag === true) x.happyBag = true; if (o.happyBagReminded) x.happyBagReminded = true;
  (o.lines || []).forEach(function (l, i) { const y = x.lines[i]; if (!y) return; y.id = l.lineId || null; y.assembled = !!l.lineId && (o.scanned || []).indexOf(l.lineId) >= 0; y.bag = null; });
  return x;
}
/* @customer @port */
function v1AsmCust(c) { if (!c) return null; const x = printM.v1Cust(c); x.business = c.business || ''; x.isBusiness = !!c.isBusiness; return x; }
/* @garment @port */
function v1Garment(g) { return { hsl: g.hsl, customerId: g.custId || '', color: g.color || '', brand: g.brand || '', desc: g.desc || '', pattern: g.pattern || '' }; }
/* @assemble @port */
function kitFor(orders, customers, ctx) {
  const c0 = ctx || {}, byC = Object.create(null); let byO = null, os = null, gs = null;
  (customers || []).forEach(function (c) { byC[c.id] = c; });
  const all = function () { if (!os) { byO = Object.create(null); os = (orders || []).map(function (o) { const x = v1AsmOrder(o); byO[x.id] = x; return x; }); } return os; };
  const one = function (id) { all(); return byO[id] || null; };
  const DB = {};
  Object.defineProperty(DB, 'orders', { get: all });
  Object.defineProperty(DB, 'garments', { get: function () { if (!gs) gs = c0.garments && c0.garments.byHsl ? Array.from(c0.garments.byHsl.values()).map(v1Garment) : []; return gs; } });
  const saved = { n: 0 }, state = {};
  const book = c0.book || {}, sets = { stores: Object.keys(book.stores || {}).map(function (id) { return { id: Number(id), name: book.stores[id].name || '' }; }), rackMode: book.rackMode || null };
  if (book.asmVoice != null) sets.asmVoice = book.asmVoice;
  const S = function () { return sets; };
  /* @order @store @tax @money — Move store's sales tax */
  const moveRetax = function (oid, sid) {
    const v2o = (orders || []).filter(function (q) { return q.id === oid; })[0], st = book.stores && book.stores[String(sid)], rate = st && typeof st.taxRate === 'number' ? st.taxRate : null;
    if (!v2o || v2o.voided || v2o.status === 'split' || v2o.status === 'pickedup' || !(v2o.lines || []).length || rate == null || rate === v2o.taxRate) return null;
    if ((v2o.adjustments || []).some(function (a) { return /^No charge \(comp\)/.test(String(a.name || '')); })) return null;
    const mo = (c0.money && c0.money.orders && c0.money.orders[oid]) || {};
    if (['paid', 'deposit', 'credit', 'drawn', 'forgiven'].some(function (f) { return (Number(mo[f]) || 0) > 0; })) return { rate: rate, held: 'paid', wasRate: v2o.taxRate };
    if (v2o.status === 'detailed' || v2o.status === 'inprocess' || v2o.bay || (v2o.scanned || []).length || (v2o.childOrders || []).length) return { rate: rate, held: 'assembly', wasRate: v2o.taxRate };
    const pl = Object.assign({ orderId: oid }, pricing.buildDetailed(pricing.draftFromOrder(v2o), rate).payload); if (v2o.status === 'received') pl.atIntake = true;
    return { rate: rate, was: v2o.taxCents || 0, now: pl.taxCents, fact: { type: 'order.detailed', key: oid, payload: pl } };
  };
  const k = kit({ DB: DB, cust: function (id) { return byC[id] ? v1AsmCust(byC[id]) : null; }, order: one,
    modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, saveDB: function () { saved.n++; }, state: state, S: S,
    window: c0.window, SpeechSynthesisUtterance: c0.SpeechSynthesisUtterance, setTimeout: c0.setTimeout });
  return {
    k: k, v1Order: one,
    bagBay: function () { return kit({ order: one, cust: function (id) { return byC[id] ? v1AsmCust(byC[id]) : null; }, modal: c0.modal,     closeModal: c0.closeModal, toast: c0.toast, window: c0.window, document: c0.document, asmRepromise: c0.asmRepromise,
      val: function (id) { const e = c0.document && c0.document.getElementById ? c0.document.getElementById(id) : null; return e ? String(e.value == null ? '' : e.value) : ''; } }); },
    rackSession: function (holder) { return kit({ window: holder || {}, empName: c0.empName, cust: function (id) { return byC[id] ? v1AsmCust(byC[id]) : null; }, toast: c0.toast, go: c0.go }); },
    setScope: function (id, cur, put) { const st = { store: Number(cur) || 1, allStores: false }; kit({ state: st, localStorage: { setItem: function (key, v) { if (put) put(key, v); } } }).setStore(id === 'all' ? 'all' : String(id)); return st; },
    speak: function (text) { k.asmSpeak(String(text == null ? '' : text)); },
    voiceSelect: function () { return k.asmVoiceSelect(); },
    setVoice: function (val) { const copy = Object.assign({}, sets); let said = '';
      kit({ S: function () { return copy; }, window: c0.window, SpeechSynthesisUtterance: c0.SpeechSynthesisUtterance, setTimeout: c0.setTimeout, toast: function (m) { said = m; } }).asmSetVoice(String(val == null ? '' : val).slice(0, 120));
      return { fact: { asmVoice: copy.asmVoice }, said: said }; },
    missed: function (code) { state.asmError = null; k.asmMissedMsg(String(code || '').trim()); return state.asmError; },
    errorHtml: function (err) { state.asmError = err || null; return k.asmErrorPanel() + k.asmNoBayHero(); },
    happyBagRemind: function (parent, made) {
      const p = v1AsmOrder(parent), bags = (made || []).filter(function (b) { return b && b.kind !== 'remainder'; }).map(function (b) { return { childId: b.orderId, number: b.number, count: (b.lines || []).length }; });
      const was = Object.create(null); bags.forEach(function (b) { const x = one(b.childId); if (x) was[b.childId] = !!x.happyBagReminded; });
      k.asmHappyBagRemind(p, bags);
      return bags.filter(function (b) { const x = one(b.childId); return x && x.happyBagReminded && !was[b.childId]; }).map(function (b) { return { type: 'order.happyBagReminded', key: b.childId, payload: { orderId: b.childId } }; });
    },
    unrackAsk: function (oid) { kit({ DB: DB, cust: function (id) { return byC[id] ? v1AsmCust(byC[id]) : null; }, order: one, modal: c0.modal, toast: c0.toast, denyMsg: c0.denyMsg, can: c0.can || function () { return true; } }).unrackOrder(oid); },
    unrackReason: function (oid, reason) {
      const o = one(oid); if (!o) return null; let drew = false, said = '';
      kit({ DB: DB, cust: function () { return null; }, order: one, modal: function () { drew = true; }, can: function () { return true; } }).unrackOrder(oid);
      if (!drew) return null;
      const x = JSON.parse(JSON.stringify(o));
      kit({ DB: { orders: [x] }, order: function (id) { return id === x.id ? x : null; }, can: function () { return true; }, toast: function (m) { said = m; } }).unrackDo(oid, reason);
      return x.status === 'In Process' && x.unracked ? { fact: { orderId: oid, reason: x.unracked.reason }, said: said } : null;
    },
    moveStore: function (oid, sid) {
      const o = one(oid); if (!o) return null; const x = JSON.parse(JSON.stringify(o)); let said = '', text = false;
      kit({ DB: { orders: [x] }, order: function (id) { return id === x.id ? x : null; }, cust: function (id) { return byC[id] ? v1AsmCust(byC[id]) : null; }, S: S,
        toast: function (m) { said = m; }, readyTextSend: function () { text = true; } }).orderMoveStoreDo(oid, sid);
      if (Number(x.storeId) === Number(o.storeId)) return null;
      const facts = [{ type: 'order.set', key: oid, payload: { orderId: oid, set: { store: String(x.storeId) } } }];
      if (x.status === 'Ready' && o.status !== 'Ready' && x.rackLoc) facts.push({ type: 'order.ready', key: oid, payload: { orderId: oid, where: String(x.rackLoc).slice(0, 40) } });
      return { facts: facts, text: text && facts.length > 1, said: said, retax: moveRetax(oid, x.storeId) };
    },
    reset: function (ask) {
      const xs = all().map(function (o) { return JSON.parse(JSON.stringify(o)); }), was = Object.create(null); let said = '', logged = '', asked = false, no = false;
      xs.forEach(function (x) { was[x.id] = { bay: x.asmBay, on: (x.lines || []).map(function (l) { return !!l.assembled; }) }; });
      kit({ DB: { orders: xs }, confirm: function (m) { asked = true; const yes = !!(ask && ask(m)); no = !yes; return yes; }, toast: function (m) { said = m; }, logEvent: function (t, d) { logged = t + ': ' + d; }, empName: c0.empName, state: {} }).asmReset();
      if (asked && no) return null;
      const facts = [];
      xs.forEach(function (x) { (x.lines || []).forEach(function (l, i) { if (was[x.id].on[i] && !l.assembled && l.id) facts.push({ type: 'order.unscanned', key: x.id, payload: { orderId: x.id, lineId: l.id } }); }); });
      xs.forEach(function (x) { if (was[x.id].bay && !x.asmBay) facts.push({ type: 'order.bay', key: x.id, payload: { orderId: x.id, bay: 0 } }); });
      return { facts: facts, said: said, logged: logged };
    }
  };
}
/* @store @station */
function adoptScope(o) {
  const x = o || {}, st = { store: 1, allStores: false }, pk = x.picked || null;
  const said = kit({ state: st, S: function () { return { stores: x.stores || [] }; }, stationRecord: function () { return x.record || null; }, wsName: function () { return String(x.name || '').replace(/[-_]+/g, ' '); },
    localStorage: { getItem: function (k) { if (!pk) return null; return k === 'dcpos_store' ? (pk.store == null ? null : String(pk.store)) : (pk.all ? '1' : '0'); }, setItem: function () {} } }).stationAdopt();
  return { said: said, store: st.store, allStores: st.allStores };
}
module.exports = { kit: kit, kitFor: kitFor, v1AsmOrder: v1AsmOrder, v1AsmCust: v1AsmCust, v1Garment: v1Garment, v1Status: v1Status, adoptScope: adoptScope };
