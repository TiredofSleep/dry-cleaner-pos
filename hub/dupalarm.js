'use strict';
function kit(env) {
  var onFault = env.onFault || function () {};
  var fs = env.fs || require('fs'), path = env.path || require('path'), DATADIR = env.DATADIR, readDB = env.readDB, emailConfigured = env.emailConfigured || function () { return false; }, GM = env.GM || {}, sendEmail = env.sendEmail || function () { return Promise.resolve({ ok: false }); };
/* @email — text made safe to sit inside the alarm's e-mail HTML */
function escH(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
/* @storage — a file written whole to a .tmp and renamed over the old one, so a crash never leaves it half-written */
function writeAtomic(file, text){
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}
const DUPALARMFILE = path.join(DATADIR, 'dup-charge-alarm.json');
/* @card @money — which doubles the owner was already told of and the day the alarm last ran */
function dupAlarmState(){ try { return JSON.parse(fs.readFileSync(DUPALARMFILE, 'utf8')); } catch(e){ return { seen:[], lastRunDay:'' }; } }
/* @card @money — saves the alarm's state, written whole */
function dupAlarmSave(s){ try { writeAtomic(DUPALARMFILE, JSON.stringify(s)); } catch(e){} }
/* @card @money — only the real double charges of the full scan, never the equal-priced bags */
function dupChargeScan(db, opts){ return dupChargeScanFull(db, opts).dupes; }
/* @card @money @audit — one card charged the same cents twice within 12 minutes under two refs, both still standing */
function dupChargeScanFull(db, opts){
  opts = opts || {};
  const WIN = opts.windowMs || 12*60*1000;
  const pays = (db && db.payments) || [];
  const orders = (db && db.orders) || [], oMap = {}; orders.forEach(function(o){ oMap[o.id] = o; });
  const custs = (db && db.customers) || [], cMap = {}; custs.forEach(function(c){ cMap[c.id] = c; });
  const norm = function(s){ return String(s == null ? '' : s).replace(/\D/g, ''); };
  const netByRef = {};
  pays.forEach(function(p){ if (!/card/i.test(p.method || '')) return; const r = norm(p.ref) || norm(p.txn); if (!r) return; netByRef[r] = (netByRef[r] || 0) + Number(p.amount || 0); });
  const charges = pays.filter(function(p){ return /card/i.test(p.method || '') && Number(p.amount) > 0 && !/void|refund/i.test(p.method || ''); })
    .map(function(p){ const o = oMap[p.orderId], c = o ? cMap[o.customerId] : null;
      return { ref: norm(p.ref) || norm(p.txn), rawRef: p.ref || p.txn || '', last4: String(p.last4 || ''), cents: Math.round(Number(p.amount) * 100), date: p.date || 0,
        orderId: p.orderId || null, num: o ? o.number : null, cust: c ? (((c.first || '') + ' ' + (c.last || '')).trim() || c.name) : (o ? ('cust ' + o.customerId) : '(no order)') }; })
    .filter(function(x){ return x.ref && (netByRef[x.ref] || 0) > 0; })
    .sort(function(a, b){ return a.date - b.date; });
  const used = {}, dupes = [], equalBags = [];
  for (let i = 0; i < charges.length; i++){ if (used[i]) continue; const g = [charges[i]];
    for (let j = i + 1; j < charges.length; j++){ if (used[j]) continue; if (charges[j].date - charges[i].date > WIN) break;
      if (charges[j].last4 && charges[j].last4 === charges[i].last4 && charges[j].cents === charges[i].cents){ g.push(charges[j]); used[j] = 1; } }
    const refset = {}; g.forEach(function(x){ refset[x.ref] = 1; }); const nref = Object.keys(refset).length;
    if (g.length > 1 && nref > 1){ used[i] = 1;
      const rec = { id: Object.keys(refset).sort().join('+'), cust: g[0].cust, last4: g[0].last4, amount: g[0].cents / 100,
        when: g[g.length - 1].date, distinctCharges: nref, overcharge: (nref - 1) * g[0].cents / 100,
        refs: g.map(function(x){ return x.rawRef; }), orders: g.map(function(x){ return x.num; }), orderIds: g.map(function(x){ return x.orderId; }) };
      const oids = rec.orderIds;
      const distinctOrders = oids.length > 1 && oids.every(function(o){ return o != null; }) && new Set(oids).size === oids.length;
      if (distinctOrders){ rec.kind = 'equal-priced-bags'; rec.overcharge = 0; equalBags.push(rec); } else dupes.push(rec); }
  }
  return { dupes: dupes, equalBags: equalBags };
}
/* @card @money — the double charges of the last two days the owner has not been told of yet */
function dupChargeNew(db, state, recentDays){
  const cut = Date.now() - (recentDays || 2) * 24*3600*1000;
  const seen = {}; (state.seen || []).forEach(function(id){ seen[id] = 1; });
  return dupChargeScan(db).filter(function(d){ return d.when >= cut && !seen[d.id]; });
}
/* @card @email — the owner's alarm e-mail */
function dupAlarmEmailHtml(dupes){
  const rows = dupes.map(function(d){
    return '<tr>'
      + '<td style="padding:6px 10px;border-bottom:1px solid #eee"><b>' + escH(d.cust) + '</b></td>'
      + '<td style="padding:6px 10px;border-bottom:1px solid #eee">••' + escH(d.last4) + '</td>'
      + '<td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right">$' + d.amount.toFixed(2) + ' ×' + d.distinctCharges + '</td>'
      + '<td style="padding:6px 10px;border-bottom:1px solid #eee">' + escH(d.refs.join(' / ')) + '</td>'
      + '</tr>';
  }).join('');
  const total = dupes.reduce(function(s, d){ return s + d.overcharge; }, 0);
  return '<div style="font-family:Arial,Helvetica,sans-serif;color:#222;font-size:15px;max-width:640px;margin:0 auto">'
    + '<p style="font-size:17px"><b>⚠️ ' + dupes.length + ' possible duplicate charge' + (dupes.length > 1 ? 's' : '') + ' — $' + total.toFixed(2) + ' to review</b></p>'
    + '<p>Each row is one card charged the same amount twice, under two different transaction numbers. '
    + '<b>Void the extra one in CardPointe before the 8:30 batch closes</b> (Reporting → search the name → void). '
    + 'After the batch settles it can only be refunded.</p>'
    + '<table style="border-collapse:collapse;width:100%;font-size:14px"><thead><tr>'
    + '<th style="text-align:left;padding:6px 10px;border-bottom:2px solid #ccc">Customer</th>'
    + '<th style="text-align:left;padding:6px 10px;border-bottom:2px solid #ccc">Card</th>'
    + '<th style="text-align:right;padding:6px 10px;border-bottom:2px solid #ccc">Amount</th>'
    + '<th style="text-align:left;padding:6px 10px;border-bottom:2px solid #ccc">Transaction #s</th>'
    + '</tr></thead><tbody>' + rows + '</tbody></table>'
    + '<p style="color:#777;font-size:12px;margin-top:18px">Automatic check from the '+SHOP.SHORT+' hub · read-only, nothing was changed · you decide each void or credit.</p></div>';
}
/* @card @money @email — scans and e-mails the owner any new double charge */
function dupChargeAlarmRun(opts){
  opts = opts || {};
  const state = dupAlarmState();
  let raw; try { raw = readDB(); } catch(e){ raw = null; }
  const db = raw ? raw.db : null;
  if (!db) return { ok:false, error:'no database to scan' };
  const fresh = dupChargeNew(db, state, opts.recentDays || 2);
  const res = { ok:true, found: fresh.length, dupes: fresh };
  if (!fresh.length || opts.dryRun) return Promise.resolve(res);
  const mark = function(){ fresh.forEach(function(d){ state.seen.push(d.id); }); if (state.seen.length > 500) state.seen = state.seen.slice(-500); dupAlarmSave(state); res.marked = fresh.length; };
  if (!(emailConfigured() && GM.bcc)) { res.emailError = 'email not configured (need DCPOS_SMTP_* and DCPOS_SMTP_BCC) — NOT marked seen; reported again next run'; return Promise.resolve(res); }
  return Promise.resolve()
    .then(function(){ return sendEmail({ to:[GM.bcc], subject:'⚠ '+SHOP.SHORT+': ' + fresh.length + ' possible duplicate card charge' + (fresh.length > 1 ? 's' : '') + ' to void', html: dupAlarmEmailHtml(fresh) }); })
    .then(function(r){ if (r && r.ok === false) throw new Error(r.error || 'send failed'); res.emailed = GM.bcc; mark(); return res; })
    .catch(function(e){ res.emailError = String((e && e.message) || e) + ' — NOT marked seen; reported again next run'; console.log('  ⚠ dup-charge alarm e-mail FAILED: ' + res.emailError); return res; });
}
/* @card @email — in the 7 PM Central hour, once a day */
function dupAlarmTick(){
  try {
    const now = new Date();
    const h = parseInt(now.toLocaleString('en-US', { timeZone:SHOP.TIMEZONE, hour12:false, hour:'2-digit' }), 10);
    if (h !== 19) return;
    const day = now.toLocaleDateString('en-CA', { timeZone:SHOP.TIMEZONE });
    if (dupAlarmState().lastRunDay === day) return;
    Promise.resolve(dupChargeAlarmRun({})).then(function(r){
      if (r && r.ok && (!r.found || r.emailed)) { const st = dupAlarmState(); st.lastRunDay = day; dupAlarmSave(st); }
      console.log('  💳 dup-charge alarm ran (' + day + ' 7pm CT) — ' + ((r && r.found) || 0) + ' new duplicate(s)' + (r && r.emailed ? ' · emailed ' + r.emailed : '') + (r && r.emailError ? ' · ⚠ ' + r.emailError : ''));
        if (r && (r.ok === false || r.emailError)) onFault('dupChargeAlarm', r.error || r.emailError, r);
    }).catch(function(e){ console.log('  ⚠ dup-charge alarm error: ' + ((e && e.message) || e)); onFault('dupChargeAlarm', e, null); });
  } catch(e){ console.log('  ⚠ dup-charge alarm error: ' + ((e && e.message) || e)); onFault('dupChargeAlarm', e, null); }
}
  return { dupChargeScanFull: dupChargeScanFull, dupChargeNew: dupChargeNew, dupChargeAlarmRun: dupChargeAlarmRun, dupAlarmTick: dupAlarmTick, dupAlarmState: dupAlarmState };
}
const SHOP = require('../core/shop');
/* @money @card @fact */
function v1NotedRefs(events) {
  const out = Object.create(null);
  (events || []).forEach(function (e) { const s = e && e.type === 'payment.taken' && e.payload && e.payload.src; if (typeof s !== 'string') return; const m = /^v1pay:\d+\|[^|]*\|(\d{6,})\|/.exec(s); if (m) out[e.id] = m[1]; });
  return out;
}
/* @money @card @report */
function v1DbFrom(events) {
  const money = require('../aggregates/money').fold(events), orders = require('../aggregates/orders').fold(events).orders, customers = require('../aggregates/customers').fold(events).customers;
  const payments = [], cardById = Object.create(null), noted = v1NotedRefs(events);
  money.payments.forEach(function (p) {
    if (p.method !== 'card') return; const ref = (p.cp && p.cp.retref) || noted[p.id] || (p.cp && p.cp.orderid) || ''; cardById[p.id] = { p: p, ref: ref };
    payments.push({ method: 'card', ref: ref, last4: (p.cp && p.cp.last4) || '', amount: p.cents / 100, date: p.at, orderId: p.orderId || null, storeId: p.store == null ? null : p.store });
  });
  cardBackRows(money.returns, cardById).forEach(function (r) { payments.push(r); });
  return { payments: payments, orders: orders.map(function (o) { return { id: o.id, number: o.number, customerId: o.custId }; }), customers: customers.map(function (c) { return { id: c.id, first: c.first || '', last: c.last || '' }; }) };
}
/* @money @card @refund — the negative card rows */
function cardBackRows(returns, cardById) {
  const out = [], voided = Object.create(null);
  (returns || []).forEach(function (r) { const x = cardById[r.paymentId]; if (!x || !(r.cents > 0)) return; const p = x.p;
    if (p.voided && !r.void) return;
    if (r.void) { if (voided[p.id]) return; voided[p.id] = 1; }
    out.push({ method: 'card-void', ref: x.ref, last4: (p.cp && p.cp.last4) || '', amount: -(r.void ? p.cents : r.cents) / 100, date: r.at, orderId: p.orderId || null, storeId: p.store == null ? null : p.store }); });
  return out;
}
/* @email @audit @log */
function mailedRow(o, type) {
  return function (m) { return o.mail.send(m).then(function (r) { if (r && r.ok && typeof o.logged === 'function') { try { o.logged(type, String((m && m.subject) || '').slice(0, 200) + ' · to the owner', {}); } catch (e) {   } } return r; }); };
}
/* @card @money @email */
function alarmFor(o) {
  const mk = o.mail && o.mail.kit;
  const fault = function (where, why, r) { if (typeof o.onFault === 'function') { try { o.onFault(where, why, r); } catch (_) {} } };
  const k = kit({ DATADIR: o.dataDir, readDB: function () { return { db: v1DbFrom(o.events()) }; },
    emailConfigured: function () { return !!(o.mail && o.mail.on && mk && mk.emailConfigured()); }, GM: mk ? mk.GM : {}, sendEmail: mailedRow(o, 'Double-charge alarm emailed'), onFault: fault });
  k.dupAlarmCatchUp = catchUpFor(k, o.dataDir, o.now, fault);
  return k;
}
/* @card @money @email */
function catchUpFor(k, dataDir, nowFn, fault) {
  fault = fault || function () {};
  let busy = false;
  return function () {
    const now = new Date(nowFn ? nowFn() : Date.now());
    const h = parseInt(new Intl.DateTimeFormat('en-US', { timeZone: SHOP.TIMEZONE, hour: 'numeric', hourCycle: 'h23' }).format(now), 10);
    if (!(h >= 20) || busy) return null;
    const day = now.toLocaleDateString('en-CA', { timeZone: SHOP.TIMEZONE });
    if (k.dupAlarmState().lastRunDay === day) return null;
    busy = true;
    return Promise.resolve(k.dupChargeAlarmRun({})).then(function (r) {
      busy = false;
      if (r && r.ok && (!r.found || r.emailed)) { const st = k.dupAlarmState(); st.lastRunDay = day; try { const f = require('path').join(dataDir, 'dup-charge-alarm.json'); require('fs').writeFileSync(f + '.tmp', JSON.stringify(st)); require('fs').renameSync(f + '.tmp', f); } catch (e) {} }
      if (r && (r.ok === false || r.emailError)) fault('dupChargeAlarm', r.error || r.emailError, r);
      return Object.assign({ catchUp: day }, r || {});
    }, function (e) { busy = false; fault('dupChargeAlarm', e, null); return { ok: false, catchUp: day, error: String((e && e.message) || e) }; });
  };
}
module.exports = { kit: kit, alarmFor: alarmFor, v1DbFrom: v1DbFrom, mailedRow: mailedRow };
