'use strict';
/* @sms @route @port */
function kit(env) {
  var S = env.S, DB = env.DB, cust = env.cust, smsSend = env.smsSend, saveDB = function () {}, logEvent = env.logEvent || function () {}, hlcNow = function () { return 0; };
var SMS_AUTONAG_OFF = true;
/* @sms — the texting switches */
function smsCfg(){ var s=S(); if(!s.sms){ s.sms={enabled:true,dropoff:true,ready:true,reminders:true,late:true}; }
  if(SMS_AUTONAG_OFF){ return { enabled:s.sms.enabled, dropoff:s.sms.dropoff, ready:s.sms.ready, reminders:!!s.sms.reminders, late:false, autoNagOff:true }; }
  return s.sms; }
/* @sms @customer — the name used inside a text message */
function smsGreetName(c){ if(!c) return '';
  return String(c.first||'').trim() || String(c.business||'').trim() || String(c.last||'').trim(); }
/* @customer — an id for one phone row, so a row can be edited without being identified by its position */
function phoneId(){ return 'ph_'+Math.random().toString(36).slice(2,8); }
/* @customer @sms — a customer’s numbers as a list, migrating the single legacy field on first read so no caller has to handle both shapes */
function normCustPhones(c){ if(!c) return [];
  if(!Array.isArray(c.phones)) c.phones=[];
  if(!c.phones.length && c.phone){ c.phones=[{id:phoneId(),number:String(c.phone).replace(/\D/g,''),text:!c.noText,type:(c.lineType||'unknown'),label:'',primary:true}]; }
  var seenPrimary=false;
  c.phones.forEach(function(p){ p.number=String(p.number||'').replace(/\D/g,''); if(p.text==null) p.text=true; if(!p.type) p.type='unknown'; if(p.label==null) p.label=''; if(!p.id) p.id=phoneId(); if(p.type==='landline') p.text=false; if(p.primary){ if(seenPrimary) p.primary=false; else seenPrimary=true; } });
  c.phones=c.phones.filter(function(p){ return p.number; });
  if(c.phones.length && !c.phones.some(function(p){return p.primary;})) c.phones[0].primary=true;
  var pr=c.phones.find(function(p){return p.primary;}); c.phone=pr?pr.number:(c.phones[0]?c.phones[0].number:'');
  return c.phones;
}
/* @input @render @sms — can this phone take a text */
function phoneTextable(p){ return !!(p && p.number && p.text!==false && p.type!=='landline'); }
/* @sms — which number to text */
function smsToNum(c){ if(!c||c.noText) return ''; var ph=normCustPhones(c); var pr=ph.find(function(p){return p.primary;}); if(pr && phoneTextable(pr)) return pr.number; var alt=ph.find(phoneTextable); return alt?alt.number:''; }
/* @sms — can we text this customer at all */
function smsCanText(c){ return !!(c && !c.noText && smsToNum(c)); }
/* @route @customer — is this a route customer */
function custIsRoute(c){ return !!(c && c.route && String(c.route).trim()); }
/* @route @order — does THIS ORDER leave on the van? The order's own o.fulfill */
function orderIsRoute(o){ if(!o) return false; if(o.fulfill==='counter') return false; if(o.fulfill==='route') return true; return custIsRoute(cust(o.customerId)||{}); }
/* @sms @customer — tell a customer something, at the number that actually accepts texts rather than the first one on the record */
function custNotify(c, kind, body, opts){ opts=opts||{};
  try{
    if(!c) return {sent:false, reason:'no customer'};
    if(!(typeof smsCfg==='function' && smsCfg().enabled)) return {sent:false, reason:'texting is off'};
    var cfg=smsCfg();
    if(kind==='dropoff'||kind==='dropoff-rush'||kind==='dropoff-express'){ if(!cfg.dropoff) return {sent:false, reason:'drop-off texts are off'}; if(custIsRoute(c)) return {sent:false, reason:'route customer — texted at pickup/delivery instead'}; }
    if(kind==='ready'){ if(!cfg.ready) return {sent:false, reason:'ready texts are off'}; if(opts.order? orderIsRoute(opts.order) : custIsRoute(c)) return {sent:false, reason:'route customer — texted on delivery instead'}; }
    if(kind==='reminder' && !cfg.reminders) return {sent:false, reason:'reminder texts are off'};
    if(kind==='late'){ if(cfg.late===false) return {sent:false, reason:'late texts are off'};
      if(custIsRoute(c)) return {sent:false, reason:'route customer — delivered on the Wednesday run, never told to come pick it up'}; }
    if(!smsCanText(c)) return {sent:false, reason:'no text-enabled number (opted out or landline)'};
    smsSend(smsToNum(c), body, kind, (opts.custId!=null?opts.custId:c.id), !!opts.quiet);
    return {sent:true, reason:''};
  }catch(e){ return {sent:false, reason:'send error'}; } }
/* @customer @sms @rack — the drop-off an order belongs to */
function dropRoot(o){ return (o && (o.bagOf || o.number)) || ''; }
/* @sms @rack — is another bag of THIS drop-off still being worked? Only then is the ready text held */
function readyHold(o){ var r=dropRoot(o); if(!o || !r) return false;
  return (DB.orders||[]).some(function(x){ return x && x.customerId===o.customerId && x.id!==o.id && (x.bagOf===r || x.number===r) && ['Received','Detailed','In Process','Assembled'].indexOf(x.status)>=0; }); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @price — a piece’s price INCLUDING its own upcharges */
function lineTotal(line){
  let t=Number(line.price)||0;
  (line.upcharges||[]).forEach(u=>{ t+=Number(u.amt)||0; });
  return t;
}
/* @money @order — what the pieces come to, before tax and before anything charged to the order as a whole */
function orderSubtotal(o){
  let t=0; (o.lines||[]).forEach(l=>t+=lineTotal(l));
  return t;
}
/* @money @order — charges on the ORDER rather than on a piece */
function orderUpchargeTotal(o,sub){
  let t=0; (o.orderUpcharges||[]).forEach(u=>{
    if(u.basis==='percent') t+=sub*(Number(u.amt)/100); else t+=Number(u.amt)||0;
  });
  return t;
}
/* @order — the part of an order that is taxed */
function orderTaxable(o){ return orderSubtotal(o); }
/* @order — the taxable part of the order-wide upcharges */
function orderUpchargeTaxable(o,sub){ let t=0; (o.orderUpcharges||[]).forEach(u=>{ if(u.basis==='percent') t+=sub*(Number(u.amt)/100); else t+=Number(u.amt)||0; }); return t; }
/* @money @order @price — what an order is worth */
function computeTotals(o){
  if(o&&o.comp){ const _st=storeById(o.storeId); return {sub:0,tax:0,total:0,rate:_st?_st.tax:0}; }
  if(o&&o.cents&&Array.isArray(o.cents.adj)&&o.cents.adj.length===(o.orderUpcharges||[]).length){ const _sc=storeById(o.storeId); return {sub:o.cents.sub/100, tax:o.cents.tax/100, total:o.cents.total/100, rate:_sc?_sc.tax:0}; }
  const sub=orderSubtotal(o);
  const up=orderUpchargeTotal(o,sub);
  const st=storeById(o.storeId);
  const taxable=orderTaxable(o)+orderUpchargeTaxable(o,sub);
  const tax=taxable*(st?st.tax:0);
  return {sub:sub+up, tax, total:sub+up+tax, rate:st?st.tax:0};
}
/* @sms — what the ready text names */
function smsReadyTotal(cid){ var os=DB.orders.filter(function(o){ return o.customerId===cid && ['Ready','Racked'].indexOf(o.status)>=0; }); var t=0,ap=0; os.forEach(function(o){ t+=computeTotals(o).total; ap+=(o.creditApplied||0); }); return { count:os.length, total:Math.max(0,Math.round((t-ap)*100)/100) }; }
/* @sms @render — the ready text's words */
function smsReadyBody(c, info){ var _w=TW.own(S(),'ready'); if(_w) return TW.fill(_w,{name:smsGreetName(c),total:money(info.total)});   var _g=smsGreetName(c); var nm=_g?(' '+_g):''; return SHOP.NAME+': Good news'+nm+', your order is ready for pickup! Your total is '+money(info.total)+'. Thank you!'; }
var ROUTE_REMIND_BODY=TW.own(S(),'route')||'Sending love from '+SHOP.NAME+'.  We are picking up and delivering again tomorrow.  Will you have a bag out for us?';
var ROUTE_ALWAYS_BODY=TW.own(S(),'always')||'Sending love from '+SHOP.NAME+'.  We will be there tomorrow.  Let us know if you don\'t want us to come by.';
/* @customer — is this record a place of business—an identity question, deliberately not a billing flag */
function custIsBiz(c){ return !!(c && (c.isBusiness || String(c.business||'').trim())); }
/* @route @sms — text every textable route customer the owner's reminder, once per route week each */
function routeReminderRun(wed){
  var sent=0, skipped=0, seen={};
  var targets=(DB.customers||[]).filter(function(c){ return custIsRoute(c) && smsCanText(c); })
    .sort(function(a,b){ return (custIsBiz(a)?1:0)-(custIsBiz(b)?1:0); });
  var alwaysNum={}; targets.forEach(function(c){ if(c.alwaysPickup) alwaysNum[String(smsToNum(c)).replace(/\D/g,'').slice(-10)]=1; });
  targets.forEach(function(c){
    var num=String(smsToNum(c)).replace(/\D/g,'').slice(-10);
    if(seen[num]) return;
    if((Date.now()-(+c.routeRemindAt||0)) < 3*86400000){ seen[num]=1; skipped++; return; }
    seen[num]=1;
    c.routeRemindAt=Date.now(); c._t=hlcNow();
    if(custNotify(c,'routeremind', TW.fill(alwaysNum[num]?ROUTE_ALWAYS_BODY:ROUTE_REMIND_BODY,{name:smsGreetName(c)}), {custId:c.id, quiet:true}).sent) sent++;
  });
  saveDB(); logEvent('Route reminder texts', sent+' sent for '+wed+(skipped?(' · '+skipped+' already reminded'):''));
}
  return { custIsBiz: custIsBiz, money: money, smsGreetName: smsGreetName, smsCfg: smsCfg, smsToNum: smsToNum, smsCanText: smsCanText, custNotify: custNotify, readyHold: readyHold, dropRoot: dropRoot, smsReadyTotal: smsReadyTotal, smsReadyBody: smsReadyBody, routeReminderRun: routeReminderRun, orderIsRoute: orderIsRoute, ROUTE_REMIND_BODY: ROUTE_REMIND_BODY, ROUTE_ALWAYS_BODY: ROUTE_ALWAYS_BODY };
}
const SHOP = require('./shop');
const TW = require('./textwords');
/* @sms @customer */
function textableNums(c, first) { const out = [first], seen = Object.create(null), d10 = function (x) { return String(x || '').replace(/\D/g, '').slice(-10); }; seen[d10(first)] = 1; if (!c || c.noText) return out;
  (c.phones || []).forEach(function (ph) { const k = d10(ph && ph.number); if (k && !seen[k] && ph.text !== false && ph.type !== 'landline') { seen[k] = 1; out.push(ph.number); } }); return out; }
const printM = require('./print');
const V1_STATUS = { received: 'Received', detailed: 'Detailed', inprocess: 'In Process', assembled: 'Assembled', ready: 'Ready', pickedup: 'PickedUp', split: 'Split' };
/* @order @port */
function v1Status(o) { return o.voided ? 'Void' : (V1_STATUS[o.status] || o.status); }
/* @sms @customer @port */
function v1CustFull(c) {
  if (!c) return null;
  const x = printM.v1Cust(c);
  x.business = c.business || ''; x.noText = !!c.noText; x.alwaysPickup = !!c.alwaysPickup; x.isBusiness = !!c.isBusiness;
  x.phones = (c.phones || []).map(function (p) { const y = { number: String(p.number || ''), text: p.text !== false, label: p.label || '', primary: !!p.primary }; if (p.type) y.type = p.type; return y; });
  return x;
}
/* @sms @order @port */
function v1OrderFull(o, money) {
  const x = printM.v1Order(o), m = (money && money.orders && money.orders[o.id]) || { credit: 0, forgiven: 0 };
  x.status = v1Status(o); x.creditApplied = ((m.credit || 0) + (m.forgiven || 0)) / 100;
  return x;
}
/* @sms @route */
function kitFor(book, orders, customers, money, smsCfgSaved, logEvent) {
  const settings = { stores: Object.keys((book && book.stores) || {}).map(function (k) { const s = book.stores[k]; return { id: Number(s.storeId), name: s.name, tax: s.taxRate }; }) };
  if (smsCfgSaved || (book && book.sms)) settings.sms = JSON.parse(JSON.stringify(smsCfgSaved || book.sms));
  if (book && book.textWords) settings.textWords = book.textWords;
  const cs = (customers || []).map(v1CustFull), byId = Object.create(null); cs.forEach(function (c) { byId[c.id] = c; });
  const sent = [];
  const k = kit({ S: function () { return settings; }, DB: { orders: (orders || []).map(function (o) { return v1OrderFull(o, money); }), customers: cs }, cust: function (id) { return byId[id] || null; },
    smsSend: function (phone, body, kind, custId, quiet) { textableNums(byId[custId], phone).forEach(function (n) { sent.push({ to: n, body: body, kind: kind, custId: custId }); }); }, logEvent: logEvent });
  k.sent = sent; k.custById = byId; k.v1Order = function (o) { return v1OrderFull(o, money); };
  return k;
}
/* @sms @rack — an alterations order on the van or out at the tailor is never ready-texted */
function altNoReadyText(o) { return !!(o && o.alterations && (o.where === '🧵 Out to Alterations' || /^🚚/.test(String(o.where || '')))); }
/* @sms @rack */
/* @sms @split — the ready text's line for pieces split off and still being worked on */
function heldLine(custId, orders) {
  const open = ['received', 'detailed', 'inprocess'];
  let n = 0, spot = 0;
  (orders || []).forEach(function (x) {
    if (!x || x.custId !== custId || x.voided || !x.splitFrom || open.indexOf(x.status) < 0) return;
    const noteSpot = String(x.note || '').trim().toLowerCase().indexOf('at spotting') === 0;
    (x.lines || []).forEach(function (l) { if (!l || l.happyBag) return; n++; if (noteSpot || (x.atSpot && x.atSpot[l.lineId])) spot++; });
  });
  if (!n) return '';
  const items = n + (n === 1 ? ' item' : ' items');
  return (spot === n ? items + ' moved to spotting' : items + ' still being finished') + ', will text when complete.';
}
/* @sms @rack — the ready text for an order just racked */
function readyText(o, book, orders, customers, money) {
  if (altNoReadyText(o)) return { held: false, sent: false, reason: ALT_NO_READY_TEXT, to: '', body: '' };
  const k = kitFor(book, orders, customers, money), vo = k.v1Order(o), c = k.custById[o.custId];
  if (k.readyHold(vo)) return { held: true };
  const b0 = k.smsReadyBody(c, k.smsReadyTotal(o.custId)), hl = heldLine(o.custId, orders), at = b0.lastIndexOf(' Thank you!');
  const body = !hl ? b0 : at >= 0 ? b0.slice(0, at) + ' ' + hl + b0.slice(at) : b0 + ' ' + hl;
  const s0 = k.sent.length, r = k.custNotify(c, 'ready', body, { custId: o.custId, order: vo });
  const ss = k.sent.slice(s0), s = ss[0];
  return { held: false, sent: !!r.sent, reason: r.reason || '', to: r.sent && s ? s.to : '', toAll: r.sent ? ss.map(function (x) { return x.to; }) : [], body: r.sent && s ? s.body : '' };
}
/* @sms */
function notifyText(kind, body, custId, book, orders, customers, money) {
  const k = kitFor(book, orders, customers, money), c = k.custById[custId];
  const s0 = k.sent.length, r = k.custNotify(c, kind, body, { custId: custId });
  const ss = k.sent.slice(s0), s = ss[0];
  return { sent: !!r.sent, reason: r.reason || '', to: r.sent && s ? s.to : '', toAll: r.sent ? ss.map(function (x) { return x.to; }) : [], body: r.sent && s ? s.body : '' };
}
/* @sms @route — who gets the Tuesday route reminder and which words, one per phone number, the person before the business */
function routeReminders(book, customers, remindedAt) {
  const k = kitFor(book, [], customers, null);
  Object.keys(k.custById).forEach(function (id) { k.custById[id].routeRemindAt = remindedAt ? (remindedAt(id) || 0) : 0; });
  k.routeReminderRun('');
  return k.sent.map(function (s) { return { custId: s.custId, to: s.to, body: s.body }; });
}
/* @route @sms @log */
function routeReminderRunLogged(book, customers, remindedAt, wed) {
  const logs = [], k = kitFor(book, [], customers, null, null, function (type, detail) { logs.push({ type: String(type), detail: String(detail == null ? '' : detail) }); });
  Object.keys(k.custById).forEach(function (id) { k.custById[id].routeRemindAt = remindedAt ? (remindedAt(id) || 0) : 0; });
  k.routeReminderRun(String(wed || ''));
  return { list: k.sent.map(function (s) { return { custId: s.custId, to: s.to, body: s.body }; }), log: logs[logs.length - 1] || null };
}
const NO_TEXTABLE = 'no text-enabled number (opted out or landline)';
const ALT_NO_READY_TEXT = 'an alterations order is racked only at the store — no ready text while it is on the van or out at the tailor';
/* @sms @customer — no line takes texts, so the counter gets a call request in Messages instead */
function callRequest(o, customers, orders, inbox, now) {
  const c = (customers || []).filter(function (x) { return x.id === o.custId; })[0]; if (!c) return null;
  const mine = ((inbox && inbox.messages) || []).filter(function (m) { return m.internal && m.custId === c.id; });
  if (mine.some(function (m) { return m.status !== 'done'; })) return null;
  const since = (orders || []).filter(function (x) { return x.custId === c.id && x.status === 'ready' && !x.voided; }).reduce(function (m, x) { return Math.min(m, x.readyAt || Infinity); }, Infinity);
  if (mine.some(function (m) { return (m.ts || 0) >= since; })) return null;
  const ps = c.phones || [], p = ps.filter(function (x) { return x.primary; })[0] || ps[0], d = String((p && p.number) || '').replace(/\D/g, '').slice(-10);
  const nm = ((c.first || '') + ' ' + (c.last || '')).trim(), who = c.first || ((c.isBusiness && String(c.business || '').trim()) ? String(c.business).trim() + (nm ? ' (' + nm + ')' : '') : nm);
  const t = now || Date.now();
  return { id: 'call' + t.toString(36) + Math.random().toString(36).slice(2, 6), ts: t, from: d.length >= 7 ? d : '', body: 'Hi, this is ' + who + '. Could you give me a call when my order is ready? Thank you!', internal: true, custId: c.id, order: String(o.number || '').slice(0, 40) };
}
module.exports = { kit: kit, kitFor: kitFor, routeReminderRunLogged: routeReminderRunLogged, readyText: readyText, heldLine: heldLine, callRequest: callRequest, NO_TEXTABLE: NO_TEXTABLE, ALT_NO_READY_TEXT: ALT_NO_READY_TEXT, altNoReadyText: altNoReadyText, notifyText: notifyText, routeReminders: routeReminders, v1CustFull: v1CustFull, v1OrderFull: v1OrderFull, v1Status: v1Status };
