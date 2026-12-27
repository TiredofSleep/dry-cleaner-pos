/* @customer @storage @fact — customer form: saving it, and its link to the records (src/custform/03-save.js) */
/* @storage @customer — the ONE save path for BOTH new */
function saveCustomer(id, after){
  if(id==='__new'){
    var nfirst=titleName(clean(val('efirst')).trim()), nlast=titleName(clean(val('elast')).trim());
    var nBiz=!!(document.getElementById('ebiz')&&document.getElementById('ebiz').checked), nBus=titleName(clean(val('ebn')).trim());
    if(nBiz && !nBus){ toast('Enter the business name'); return; }
    var _wn=custNameWhy(nfirst,nlast); if(_wn){ toast(_wn); return; }
    if(!(Number(val('ems'))>0)){ toast('🏪 Pick their main store'); return; }
    var _key=nBiz?custKey(nBus,''):custKey(nfirst,nlast);
    var _dupes=(DB.customers||[]).filter(function(x){ return !x.mergedInto && (x.isBusiness?custKey(x.business,''):custKey(x.first,x.last))===_key; });
    ephSync();
    var _exact=custAggM.twinsOf(DB.customers, {first:nfirst, last:nlast, isBusiness:nBiz, business:nBus, phones:(window.__eph||[])}, null);
    if(_exact.length){ dupeCustomerPrompt(_exact, custNewRead(), true); return; }
    if(_dupes.length && !window.__newForce){ dupeCustomerPrompt(_dupes, custNewRead(), false); return; }
    window.__newForce=false;
    var nc={ id:uid(), first:nfirst, last:nlast, prefs:{}, reminders:[], balance:0, credit:0, needsPickup:false, createdAt:Date.now() };
    DB.customers.push(nc);
    window.__savedNewId=nc.id;
    return saveCustomer(nc.id, after);
  }
  const c=cust(id); if(!c) return;
  var _dropNew=function(){ if(window.__savedNewId===id){ var _ni=DB.customers.indexOf(c); if(_ni>=0) DB.customers.splice(_ni,1); window.__savedNewId=null; } };
  const first=clean(val('efirst')).trim(), last=clean(val('elast')).trim();
  const isBiz=!!(document.getElementById('ebiz')&&document.getElementById('ebiz').checked), business=clean(val('ebn')).trim();
  if(isBiz && !business){ toast('Enter the business name'); return; }
  var _whyEdit=custNameWhy(first,last); if(_whyEdit){ toast(_whyEdit); return; }
  if(!(Number(val('ems'))>0)){ toast('🏪 Pick their main store'); return; }
  ephSync();
  { var _badPh=null; (window.__eph||[]).forEach(function(p){ var d=String(p.number||'').replace(/\D/g,''); if(!d) return;
      if(d.length===11 && d.charAt(0)==='1') d=d.slice(1);
      if(d.length!==10) _badPh=_badPh||p.number; else p.number=d; });
    if(_badPh){ _dropNew(); toast('☎️ "'+_badPh+'" is not a 10-digit phone number — fix it before saving'); return; } }
  var _noPhBox=document.getElementById('enoph'), _anyPh=(window.__eph||[]).some(function(p){ return String(p.number||'').length===10; });
  var _hadPh=(c.phones||[]).some(function(p){ return String(p.number||'').replace(/[^0-9]/g,'').length>=10; }) || String(c.phone||'').replace(/[^0-9]/g,'').length>=10;
  if(!_anyPh && !(_noPhBox && _noPhBox.checked) && (window.__savedNewId===id || _hadPh)){ _dropNew(); toast('📞 Type their phone number — or tick 🚫 No phone number if they will not give one'); var _ph0=document.getElementById('ephn0'); if(_ph0) _ph0.focus(); return; }
  { var _twins=custAggM.twinsMade(DB.customers, c, {first:first, last:last, isBusiness:isBiz, business:business, phones:(window.__eph||[])}, c.id);
    if(_twins.length){ var _tw=_twins[0], _typed=custAggM.twinPhones({phones:(window.__eph||[])}), _sh=custAggM.twinPhones(_tw).filter(function(d){ return _typed.indexOf(d)>=0; })[0]||_tw.phone;
      _dropNew();
      toast('🔁 '+(custName(_tw)||((_tw.first||'')+' '+(_tw.last||'')).trim())+' '+(_sh?fmtPhone(_sh)+' ':'')+'is already a customer with this name and phone — one card per person. Change the phone, or ask the owner to merge the two (Admin → Customers → 🔀 Merge). Nothing was saved.'); return; } }
  var _em=(val('eemail')||'').replace(/[<>]/g,'').split(/[,;\s]+/).filter(Boolean).join(', '), _rn=(val('ern')||'').replace(/[<>]/g,'');
  if(_em.length>FORM_TEXT.email){ _dropNew(); toast('✉️ The e-mail addresses are '+_em.length+' characters together and the card holds '+FORM_TEXT.email+' — take one off. Nothing was saved.'); return; }
  if(_rn.length>FORM_TEXT.routeNotes){ _dropNew(); toast('🚚 The pickup / delivery notes are '+_rn.length+' characters and the card holds '+FORM_TEXT.routeNotes+' — make them shorter. Nothing was saved.'); return; }
  c.isBusiness=isBiz; c.business=business;
  c.first=first; c.last=last; c.email=_em;    
  var _phs=(window.__eph||[]).map(function(p){ return {id:p.id||phoneId(),number:digits10(p.number)?String(p.number).replace(/\D/g,''):'',label:(p.label||'').slice(0,10),text:p.text!==false,type:p.type||'unknown',primary:!!p.primary}; }).filter(function(p){ return p.number; }); if(_phs.length && !_phs.some(function(p){return p.primary;})) _phs[0].primary=true; c.phones=_phs; if(!_phs.length) c.phone=''; normCustPhones(c);
  { var _np=!_anyPh && !!(_noPhBox && _noPhBox.checked); if(_np!==!!c.noPhone) logEvent(_np?'No phone number':(_anyPh?'Phone number added':'No-phone tick removed'), (c.business||c.first+' '+c.last)+(_np?': the customer gave none':'')+' · by '+(empName()||'—')); c.noPhone=_np; }
  if(c.phoneFix){ delete c.phoneFix; logEvent('Phone number confirmed', custName(c)+' — the wrong-number flag is cleared'); }
  c.mainStore=Number(val('ems')); var _rs=isRouteStore(c.mainStore)||!!((c.route||'').trim()); setPrefs(c,{starch:val('est'),pants:val('epa'),spotting:val('esp'),shirt:val('esh'),jeans:val('eje'),starchSplit:val('esplit')});
  { var _rem=(window.__erem||[]).map(function(t){ return String(t||'').trim(); }).filter(Boolean); c.reminders=_rem; c.reminder=_rem.join('\n\n'); }
  c.attn=clean(val('eattn'));
  c.route=_rs?clean(val('ert')):''; c.address=_rs?clean(val('eaddr')):(c.address||''); c.routeNotes=_rs?_rn:''; c.stop=_rs?(Number(val('estop'))||0):0; c.alwaysPickup=_rs?!!(document.getElementById('eap')&&document.getElementById('eap').checked):false;
  var _tx=document.getElementById('etx'); if(_tx){ if(_tx.checked!==!!c.noText) logEvent('Texting '+(_tx.checked?'turned OFF':'turned ON'), c.first+' '+c.last+' · by '+(empName()||'—')); c.noText=_tx.checked; if(!_tx.checked) c.noTextReason=''; }
  if(can('customers')){ var _ea=document.getElementById('eac'); if(_ea && _ea.checked!==!!c.isAccount){ logEvent('Account status', c.first+' '+c.last+': '+(_ea.checked?'→ HOUSE ACCOUNT (no counter payment)':'→ regular')+' · by '+(empName()||'—')); c.isAccount=_ea.checked; }
    var _ebt=document.getElementById('ebt'); if(_ebt){ var _nbt=c.isAccount?'':String(_ebt.value||'');
      if(_nbt!==(c.billTo||'')){ var _pc=_nbt?cust(_nbt):null; logEvent('Joint billing', c.first+' '+c.last+': '+(_nbt?('bills to '+(_pc?(_pc.business||custName(_pc)):_nbt)):'pays for themselves')+' · by '+(empName()||'—')); c.billTo=_nbt||''; } } var _en=document.getElementById('enr'); if(_en && _en.checked!==!!c.noRushCharge){ logEvent('Free-rush flag', c.first+' '+c.last+': '+(_en.checked?'ON':'off')+' · by '+(empName()||'—')); c.noRushCharge=_en.checked; }
    var _esto=document.getElementById('esto'); if(_esto && _esto.checked!==!!c.statementOnly){ logEvent('Statement-only flag', (c.business||c.first+' '+c.last)+': '+(_esto.checked?'ON — pays by check, the monthly run must never touch a card':'off — card auto-charge allowed again')+' · by '+(empName()||'—')); c.statementOnly=_esto.checked; }
    var _esm=document.getElementById('esmail'); if(_esm && _esm.checked!==!!c.stmtMail){ logEvent('Statement by mail', (c.business||c.first+' '+c.last)+': '+(_esm.checked?'ON — the monthly run prints it to post, never emails it':'off — emailed again when there is an address')+' · by '+(empName()||'—')); c.stmtMail=_esm.checked; }
    var _esn=document.getElementById('espot'); if(_esn && c.isAccount) c.spotId=clean(_esn.value).trim();
    c.billMonthly=!!c.isAccount;
    if(c.isAccount && !c.accountNo){ c.accountNo=nextAccountNo(); logEvent('Account number', (c.business||c.first+' '+c.last)+' → #'+c.accountNo+' · by '+(empName()||'—')); }
  }
  var _added=(window.__savedNewId===id); window.__savedNewId=null;
  c._t=hlcNow(); saveDB(); logEvent(_added?'Customer added':'Customer edited', c.first+' '+c.last+(_added&&c.route?' · '+c.route:'')+(_added&&c.accountNo?' · Account #'+c.accountNo:'')); try{ autoCheckLines(c); }catch(e){} closeModal();
  if(after==='bagtag'){ printBagTag(id); return; }
  if(_added){ pickCustomer(id); return; }
  if(window.__requick){ const q=window.__requick; window.__requick=null; quickForm(q); } else { go(state.screen||'home', state.params||{}); } }
  return { editCustomer: editCustomer, saveCustomer: saveCustomer, ephAdd: ephAdd, ephDel: ephDel, ephPrimary: ephPrimary, ephFlag: ephFlag, ephSay: ephSay, ephCheck: ephCheck, ephLook: ephLook, bmpPhoneCheck: bmpPhoneCheck, phoneShapeWhy: phoneShapeWhy, renderEphones: renderEphones, acctToggle: acctToggle, eRemAdd: eRemAdd, eRemDel: eRemDel, renderEReminders: renderEReminders, custNameWhy: custNameWhy, custNameOK: custNameOK, custBumper: custBumper, custBumperSave: custBumperSave, custBumperSkip: custBumperSkip, addrType: addrType };
}
const STORES = require('./stores');
const SHOP = require('./shop');
const adminM = require('./admin');
const custAggM = require('../aggregates/customers');
const FORM_TEXT = { first: 60, last: 60, business: 100, email: 300  , attn: 80, route: 60, address: 200, routeNotes: 500, billTo: 64, spotId: 40  , noTextReason: 60, importNote: 200 };
const FORM_BOOL = ['isBusiness', 'noText', 'alwaysPickup', 'isAccount', 'statementOnly', 'noRushCharge', 'billMonthly', 'imported', 'stmtMail', 'noPhone'];
const PREFS = ['starch', 'pants', 'spotting', 'shirt', 'jeans', 'starchSplit'];
/* @customer @port */
function v1FormCust(c) {
  const ph = (c.phones || []).map(function (p, i) { return { id: 'ph_' + i, number: String(p.number || ''), label: p.label || '', text: p.text !== false, type: p.type || 'unknown', primary: !!p.primary }; });
  const prim = ph.filter(function (p) { return p.primary; })[0] || ph[0];
  const x = { id: c.id, first: c.first || '', last: c.last || '', business: c.business || '', isBusiness: !!c.isBusiness, email: c.email || '', phone: prim ? prim.number : '', phones: ph,
    mainStore: (c.store == null || c.store === '' || !isFinite(Number(c.store))) ? null : Number(c.store), prefs: Object.assign({}, c.prefs || {}), reminders: (c.reminders || []).slice(), reminder: (c.reminders || []).join('\n\n'),
    attn: c.attn || '', route: c.route || '', address: c.address || '', routeNotes: c.routeNotes || '', stop: c.stop || 0, alwaysPickup: !!c.alwaysPickup, noPhone: !!c.noPhone, noText: !!c.noText, noTextReason: c.noTextReason || '',
    isAccount: !!c.isAccount, billTo: c.billTo || '', spotId: c.spotId || '', textsOk: (c.textsOk || []).slice()  , statementOnly: !!c.statementOnly, stmtMail: !!c.stmtMail, noRushCharge: !!c.noRushCharge, billMonthly: !!c.billMonthly, balance: 0, credit: 0,
    imported: !!c.imported, importNote: c.importNote || '', needsCard: !!c.needsCard, cardHint: c.cardHint || '', cards: [] };
  if (c.accountNo) x.accountNo = c.accountNo; if (c.reviewedAt) x.reviewedAt = c.reviewedAt;
  Object.defineProperty(x, '__rem', { value: { list: JSON.stringify(x.reminders), one: x.reminder }, enumerable: false });
  if (c.mergedInto) x.mergedInto = c.mergedInto;
  if (c.phoneFix) { x.phoneFix = Object.assign({}, c.phoneFix); Object.defineProperty(x, '__hadFix', { value: true }); }
  return x;
}
/* @customer @input */
function v2Fields(x) {
  const out = {};
  Object.keys(FORM_TEXT).forEach(function (k) { out[k] = String(x[k] == null ? '' : x[k]).slice(0, FORM_TEXT[k]); });
  FORM_BOOL.forEach(function (k) { out[k] = !!x[k]; });
  out.stop = Math.max(0, Math.min(9999, Math.round(Number(x.stop) || 0)));
  out.store = x.mainStore == null ? '' : String(x.mainStore).slice(0, 8);
  const pr = {}; PREFS.forEach(function (k) { const v = String((x.prefs || {})[k] || '').trim(); if (v) pr[k] = v.slice(0, 60); }); out.prefs = pr;
  let rem = x.reminders || []; const r0 = x.__rem, flat = function (t) { return String(t || '').replace(/[\r\n]+/g, ''); };
  if (r0 && JSON.stringify(rem) === r0.list && flat(x.reminder).trim() !== flat(r0.one).trim()) rem = String(x.reminder || '').trim() ? [x.reminder] : [];
  out.reminders = rem.map(function (t) { return String(t || '').trim().slice(0, 500); }).filter(Boolean).slice(0, 20);
  out.phones = (x.phones || []).filter(function (p) { return String(p.number || '').replace(/\D/g, '').length >= 7; }).slice(0, 10).map(function (p) { const y = { number: String(p.number).replace(/\D/g, ''), text: p.text !== false, label: String(p.label || '').slice(0, 10), primary: !!p.primary }; if (p.type === 'landline') y.type = 'landline'; return y; });
  if (x.accountNo) out.accountNo = Math.round(Number(x.accountNo)) || 0;
  if (x.reviewedAt) out.reviewedAt = Math.round(Number(x.reviewedAt)) || 0;
  if (x.phoneFix || x.__hadFix) out.phoneFix = x.phoneFix ? { number: String(x.phoneFix.number || '').replace(/\D/g, '').slice(0, 15), ts: Math.max(0, Math.round(Number(x.phoneFix.ts) || 0)), why: String(x.phoneFix.why || '').slice(0, 80) } : null;
  return out;
}
/* @customer @fact @port */
function kitFor(customers, book, ctx) {
  const c0 = ctx || {}, b = book || {};
  const prefsM = require('./prefs');
  const settings = { stores: Object.keys(b.stores || {}).map(function (k) { return adminM.v1Store(b.stores[k]); }), routes: (b.routes && b.routes.length) ? b.routes.slice() : [SHOP.ROUTE.name],
    starch: ((b.prefLists && b.prefLists.starch) || prefsM.STARCH).slice(), pants: ((b.prefLists && b.prefLists.pants) || prefsM.PANTS).slice(), spotting: ((b.prefLists && b.prefLists.spotting) || prefsM.SPOTTING).slice(), billingDay: b.billingDay || 1 };
  const src = (customers || []).filter(function (c) { return !c.retired || c.mergedInto; }), cs = src.map(v1FormCust), was = Object.create(null);
  src.forEach(function (c) { was[c.id] = v2Fields(v1FormCust(c)); });
  const changes = function () {
    const facts = [];
    cs.forEach(function (x) {
      const now = v2Fields(x), old = was[x.id];
      if (!old) { const p = { custId: x.id }; Object.keys(now).forEach(function (key) { const v = now[key]; if (v === '' || v === false || v === 0 || (Array.isArray(v) && !v.length) || (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)) return; p[key] = v; }); if (!p.phones) p.phones = []; facts.push({ type: 'customer.created', key: x.id, payload: p }); was[x.id] = now; return; }
      const set = {}; Object.keys(now).forEach(function (key) { if (JSON.stringify(now[key]) !== JSON.stringify(old[key] == null ? (typeof now[key] === 'boolean' ? false : (Array.isArray(now[key]) ? [] : (typeof now[key] === 'object' ? {} : (typeof now[key] === 'number' ? 0 : '')))) : old[key])) set[key] = now[key]; });
      if (set.accountNo === 0) delete set.accountNo;
      const nm = function (y) { return String((y && ((y.isBusiness && y.business) || ((y.first || '') + ' ' + (y.last || '')).trim() || y.business)) || '—'); }, payer = function (id) { return id ? 'bills to ' + nm(cs.filter(function (y) { return y.id === id; })[0] || { business: id }) : 'pays for themselves'; }, own = function (key, type, words) { if (!(key in set)) return; const one = {}; one[key] = set[key]; delete set[key]; facts.push({ type: 'customer.edited', key: x.id, payload: { custId: x.id, set: one, log: { type: type, detail: (nm(x) + ' · ' + words(old[key]) + ' → ' + words(one[key])).slice(0, 300) } } }); };
      own('billTo', 'Joint billing', payer); own('spotId', 'Account # on the statement', function (s) { return s ? '“' + s + '”' : 'their permanent number'; }); was[x.id] = now;
      if (Object.keys(set).length) { facts.push({ type: 'customer.edited', key: x.id, payload: { custId: x.id, set: set } }); was[x.id] = now; }
    });
    return facts;
  };
  let newId = null;
  const k = kit({ DB: { customers: cs }, state: { params: {}, store: Number(c0.homeStore ? c0.homeStore() : 1) }, S: function () { return settings; }, window: c0.window, document: c0.document,
    modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, uid: c0.uid, can: c0.can, isOwner: c0.isOwner, empName: c0.empName, homeStore: c0.homeStore,
    pickCustomer: function (id) { newId = id; if (c0.done) c0.done(changes(), id); }, go: function () { if (c0.done) c0.done(changes(), null); },
    syncOn: c0.syncOn, fetch: c0.fetch, SYNC: c0.SYNC, hubKey: c0.hubKey,
    textsOk: c0.textsOk,     phoneLookup: c0.phoneLookup, autoCheckLines: c0.autoCheckLines,
    printBagTag: function (id) { if (c0.done) c0.done(changes(), id); if (c0.printBagTag) c0.printBagTag(id); },
    customerCard: function (id) { if (c0.done) c0.done(changes(), id); },
    addCardOnFile: function () { if (c0.toast) c0.toast('💳 Add the card from the customer card — 💳 Cards on file'); } });
  k.changes = changes; k.customers = cs;
  const W = c0.window || {}, bumpSave = k.custBumperSave;
  k.custBumperSave = function (cid) { const then = W.__bumperThen; if (then) W.__bumperThen = function () { if (c0.done) c0.done(changes(), null); then(); }; return bumpSave(cid); };
  k.bumpDue = function (cid) { const c = cs.filter(function (x) { return x.id === cid; })[0]; return !!c && !c.mergedInto && (c.imported || !k.custNameOK(c)) && !(W.__bumperSkip && W.__bumperSkip[cid]); };
  return k;
}
module.exports = { kit: kit, kitFor: kitFor, v1FormCust: v1FormCust, v2Fields: v2Fields };
