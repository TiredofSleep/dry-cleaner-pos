'use strict';
/* @sms @price @port */
function kit(env) {
  var S = env.S, DB = env.DB, cust = env.cust, custNotify = env.custNotify, smsGreetName = env.smsGreetName, hlcNow = function () { return 0; }, saveDB = env.saveDB || function () {}, toast = env.toast || function () {}, go = env.go || function () {};
/* @report — how many whole days an order has been ready */
function daysSinceReady(o){ return Math.floor((Date.now()-(o.readyAt||o.createdAt))/86400000); }
/* @sms @render — the uncollected-order reminder's words */
function smsReminderBody(c, o, days){ if(TW.own(S(),'reminder')) return TW.remind(S(),{name:smsGreetName(c),order:o.number,days:days},S().storagePct==null?10:S().storagePct);
  return SHOP.NAME+': Reminder '+smsGreetName(c)+' - order '+o.number+' has been ready '+days+' days. Please pick up when you can. Thank you! Reply STOP to opt out.'; }
/* @money @collections — Run reminders */
function runReminders(){
  const rd=S().reminderDays||STANDARD.reminderDays, sd=S().storageDays||STANDARD.storageDays, pct=S().storagePct==null?10:S().storagePct;
  let texts=0, charges=0; var _remCust={};
  DB.orders.filter(o=>['Ready','Racked'].indexOf(o.status)>=0).forEach(o=>{
    const d=daysSinceReady(o); o.remindersSent=o.remindersSent||[]; o.storageApplied=o.storageApplied||[];
    rd.forEach(m=>{ if(d>=m && o.remindersSent.indexOf(m)<0){ o.remindersSent.push(m); o._t=hlcNow(); var rc=cust(o.customerId); if(rc && !_remCust[o.customerId] && custNotify(rc,'reminder', smsReminderBody(rc,o,d), {custId:o.customerId, quiet:true}).sent){ _remCust[o.customerId]=1; texts++; } } });
    sd.forEach(m=>{ if(d>=m && o.storageApplied.indexOf(m)<0){ o.storageApplied.push(m); o._t=hlcNow(); if(!(pct>0)) return; o.orderUpcharges=o.orderUpcharges||[]; o.orderUpcharges.push({name:'Storage ('+m+'d)',basis:'percent',amt:pct,reason:'Storage fee'}); o._t=hlcNow(); charges++; } });
  });
  saveDB(); toast('📲 '+texts+' reminder text(s) · '+charges+' storage charge(s) applied'); go('admin',{tab:'reports'});
}
  return { runReminders: runReminders, daysSinceReady: daysSinceReady, smsReminderBody: smsReminderBody };
}
const SHOP = require('./shop');
const TW = require('./textwords');
const STANDARD = { reminderDays: [7, 14, 28, 60, 90], storageDays: [60, 90] };
const textsM = require('./texts');
/* @sms @price @fact @port */
function kitFor(v, ctx) {
  const c0 = ctx || {}, b = v.pricebook || {}, tk = textsM.kitFor(v.pricebook, v.orders, v.customers, v.money);
  const settings = {}; if (Array.isArray(b.reminderDays) && b.reminderDays.length) settings.reminderDays = b.reminderDays.slice(); if (Array.isArray(b.storageDays) && b.storageDays.length) settings.storageDays = b.storageDays.slice(); if (b.storagePct != null) settings.storagePct = b.storagePct; if (b.textWords) settings.textWords = b.textWords;
  const byId = Object.create(null);
  const orders = (v.orders || []).filter(function (o) { return !o.voided; }).map(function (o) {
    const x = tk.v1Order(o); x.readyAt = o.readyAt || null; x.createdAt = o.receivedAt || 0; x.remindersSent = (o.remindersSent || []).slice(); x.storageApplied = (o.storageApplied || []).slice();
    x.orderUpcharges = (x.orderUpcharges || []).slice(); byId[x.id] = { rem: x.remindersSent.slice(), sto: x.storageApplied.slice(), ups: x.orderUpcharges.length }; return x; });
  const sent0 = tk.sent.length;
  const k = kit({ S: function () { return settings; }, DB: { orders: orders }, cust: function (id) { return tk.custById[id] || null; }, custNotify: tk.custNotify, smsGreetName: tk.smsGreetName, toast: c0.toast, go: c0.go,
    saveDB: function () {
      const facts = [], storage = [];
      orders.forEach(function (x) { const w = byId[x.id];
        if (JSON.stringify(x.remindersSent) !== JSON.stringify(w.rem) || JSON.stringify(x.storageApplied) !== JSON.stringify(w.sto)) facts.push({ type: 'order.set', key: x.id, payload: { orderId: x.id, set: { remindersSent: x.remindersSent.slice(0, 20), storageApplied: x.storageApplied.slice(0, 20) } } });
        const adds = x.orderUpcharges.slice(w.ups).map(function (u) { return { name: String(u.name || 'Storage').slice(0, 80), percent: Number(u.amt) || 0 }; }); if (adds.length) storage.push({ orderId: x.id, adds: adds }); });
      const texts = tk.sent.slice(sent0).map(function (t) { return { to: String(t.to || '').replace(/\D/g, '').slice(-10), body: t.body, custId: t.custId || null, orderIds: orders.filter(function (x) { return x.customerId === t.custId && (x.status === 'Ready' || x.status === 'Racked'); }).map(function (x) { return x.id; }).slice(0, 50) }; });
      if (c0.done) c0.done({ facts: facts, storage: storage, texts: texts });
    } });
  return k;
}
module.exports = { kit: kit, kitFor: kitFor, STANDARD: STANDARD   };
