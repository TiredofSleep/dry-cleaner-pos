/* @money @drawer @report — the drawer's closing slip, deposits and history (src/reports/03-drawer.js) */
/* @money @drawer — the float every drawer starts the day with */
function drawerFloatTarget(){ var v=Number((S()||{}).drawerFloat)||0; return v>0?Math.round(v*100)/100:SHOP.DRAWER_FLOAT; }
/* @money @drawer — the drawer’s store, named the short way a person says it out loud */
function drawerStoreName(){ var st=storeById(homeStore())||{}; return (String(st.name||'').split('–').pop().trim())||('store '+homeStore()); }
/* @money @drawer @print — the drawer check-out slip */
function drawerCloseSlip(dr,cs,chks,chkTot,cardTot,tot,exp,os,since){ var W=(PC('receipt').width)||32; var L=rep('-',W); var o=[]; var P=function(s){ o.push(s); };
  P(centerLine('* DRAWER CHECK-OUT *',W)); P(centerLine(drawerStoreName(),W)); P(L);
  P('Opened : '+fmtClockDT(since)); P('Closed : '+fmtClockDT(Date.now())); P('By     : '+(empName()||'—')); P(L);
  P('Opening float : '+money(dr.open.total)); if(dr.open.counted!=null&&Math.abs(dr.open.counted-dr.open.total)>=0.005) P('Morning count : '+money(dr.open.counted)); P('Cash sales    : '+money(cs)); if(dr.rounding) P('  incl. cash rounding '+(dr.rounding<0?'-':'+')+money(Math.abs(dr.rounding)));     P('Expected cash : '+money(exp)); P('Counted cash  : '+money(tot));
  if(dr.close&&dr.close.matched===true) P('Counted to the expected amount');
  P(Math.abs(os)<0.005?'** BALANCED **':('** '+(os>=0?'OVER ':'SHORT ')+money(Math.abs(os))+' **'));
  P(L); P(centerLine('- MONEY TAKEN THIS DRAWER -',W));
  P('Cash   : '+money(cs));
  P('Checks : '+money(chkTot)+'  ('+chks.length+')');
  P('Cards  : '+money(cardTot)+'  (not in drawer)');
  P('Total  : '+money(Math.round((cs+chkTot+cardTot)*100)/100));
  P(L); P(centerLine('- CHECKS IN THIS DEPOSIT -',W));
  if(!chks.length) P('(none)');
  chks.forEach(function(c,i){
    P((i+1)+'. '+(c.who||'(no name)')+(c.n>1?' ('+c.n+' tickets)':''));
    P('   '+(c.ref?'#'+c.ref:'#____')+'   '+money(c.amount));
    P('   Initials: ________'); });
  P(L); P(centerLine('- TAKE OUT FOR DEPOSIT -',W));
  var _pull=(dr.close&&dr.close.pullCash!=null)?dr.close.pullCash:cs, _left=(dr.close&&dr.close.leaveFloat!=null)?dr.close.leaveFloat:dr.open.total;
  P('Cash to pull : '+money(_pull)); P('Leave float  : '+money(_left));
  var _tg=(dr.close&&dr.close.target!=null)?dr.close.target:null;
  if(_tg!=null){ if(_left<_tg-0.004) P('Counted below the float: nothing to pull'); else { P('Whole dollars out; coins stay'); P('Starts next at: '+money(_left)); } }
  else if(Math.abs(_pull-cs)>=0.005) P(_left<drawerFloatTarget()-0.004 ? 'Counted below the float: nothing to pull' : ('Pull differs from cash sales by '+money(Math.abs(_pull-cs))+' so the drawer goes back to '+money(drawerFloatTarget())));
  P('Put the cash + all checks in an'); P('envelope and turn it in.');
  P('Write your initials, the date,'); P('and the store, on the envelope.'); P('');
  return o.join('\n'); }
var ROUTE_DRAWER_STORE = STORES.routeCounter;
/* @money @drawer — which store's drawer a payment physically lands in */
function drawerStoreFor(p){
  if(!p) return null;
  if(p.route) return ROUTE_DRAWER_STORE;
  return (p.takenStore!=null ? p.takenStore : p.storeId);
}
/* @money @drawer — cash taken since a moment */
function cashSalesSince(store, since){ var t=0, _v=payVoidedIds(); (DB.payments||[]).forEach(function(p){ var ps=drawerStoreFor(p); if(ps!==store||(p.date||0)<(since||0)) return; if(_v[p.id]) return;         if(/cash/i.test(p.method||'') && (p.amount||0)>0) t+=p.amount; else if(/^Refund-Cash/i.test(p.method||'') && (p.amount||0)<0) t+=p.amount; }); return Math.round(t*100)/100; }
/* @money @drawer — the checks taken at this store since the drawer opened, mailed ones left out */
function checksSince(store, since){ var out=[]; (DB.payments||[]).forEach(function(p){ var ps=drawerStoreFor(p); if(ps===store && /check/i.test(p.method||'') && (p.date||0)>=(since||0) && (p.amount||0)>0 && !p.mailed){     var c=cust(p.customerId||((order(p.orderId)||{}).customerId));     out.push({ amount:p.amount, ref:String(p.ref||p.checkNo||p.txn||''), who:(c?(custListLabel(c)).trim():''), date:p.date, cid:(c&&c.id)||'' }); } }); out.sort(function(a,b){ return (a.date||0)-(b.date||0); });
  var one=[], byNo={};
  out.forEach(function(r){ var who=r.cid||r.who, k=r.ref?who+'|#'+r.ref:'', last=one[one.length-1], g=k?byNo[k]:((last&&!last.ref&&(last.cid||last.who)===who&&Math.abs((r.date||0)-(last.date||0))<=2000)?last:null);
    if(g){ g.amount=Math.round((g.amount+r.amount)*100)/100; g.n++; return; }
    g={ amount:r.amount, ref:r.ref, who:r.who, date:r.date, cid:r.cid, n:1 }; one.push(g); if(k) byNo[k]=g; });
  return one; }
/* @money @drawer — card takings for this store since the drawer opened, NET of voids/refunds */
function cardSalesSince(store, since){ var t=0; (DB.payments||[]).forEach(function(p){ var ps=drawerStoreFor(p); if(ps!==store||(p.date||0)<(since||0)) return; if(/card/i.test(p.method||'')) t+=(p.amount||0); }); return Math.round(t*100)/100; }
/* @money @refund — the payments that were VOIDED */
function payVoidedIds(){ var P=DB.payments||[]; var k=P.length+'|'+((P[P.length-1]||{}).id||'');
  if(window.__pvDB===DB && window.__pvKey===k && window.__pvSet) return window.__pvSet;
  var s={}; P.forEach(function(p){ if(p && p.reversalOf && (Number(p.amount)||0)<0 && /void/i.test(p.method||'')) s[p.reversalOf]=1; });
  window.__pvDB=DB; window.__pvKey=k; window.__pvSet=s; return s; }
  return { adminReports: adminReports, salesTaxReportData: salesTaxReportData, salesTaxReportBody: salesTaxReportBody, salesTaxFiling: salesTaxFiling, salesTaxBase: salesTaxBase, salesTaxReportGroups: salesTaxReportGroups, alterationsData: alterationsData, altReportPDF: altReportPDF, rRange: rRange, cashSalesSince: cashSalesSince, checksSince: checksSince, cardSalesSince: cardSalesSince, drawerCloseSlip: drawerCloseSlip, drawerStoreFor: drawerStoreFor, computeTotals: computeTotals, isoLocal: isoLocal, money: money };
}
const SHOP = require('./shop');
const STORES = require('./stores');
const routeM = require('./route');
const adminM = require('./admin');
const moneyM = require('../aggregates/money');
const V1_METHOD ={ cash: 'Cash', card: 'Card', check: 'Check' };
/* @money @port */
function dollars(c) { return Math.round(Number(c) || 0) / 100; }
/* @order @report @port */
function v1OrderR(o, money) {
  const x = routeM.v1Order(o, money);
  x.pickedAt = o.pickedAt || null; x.readyAt = o.readyAt || null; x.parentId = o.parentId || null;
  if (o.voided) x.voided = (o.voidNoted && o.voidedAt == null) ? true : { at: o.voidedAt || null, value: o.voidValue == null ? undefined : dollars(o.voidValue), reason: o.voidReason || '' };
  x.remindersSent = (o.remindersSent || []).slice(); x.storageApplied = (o.storageApplied || []).slice();
  return x;
}
/* @money @report */
function v1Payments(till, money, orderById) {
  const att = Object.create(null), pays = (money && money.payments) || [];
  if (pays.some(function (p) { return p && p.attached && p.store == null; })) { const tr = moneyM.ledgerTillRows(pays, (till && till.rows) || []); pays.forEach(function (p) { const r = (p && p.attached && p.store == null && !p.voided && p.rows) ? tr[p.id] : null; if (r && !r.orderId && r.cents === p.cents) att[r.rowId] = p; }); }
  const out = [];
  ((till && till.rows) || []).forEach(function (r) {
    const x = { id: r.rowId, amount: dollars(r.cents), method: r.method, date: r.at, storeId: r.store == null ? null : r.store, takenStore: r.takenStore == null ? null : r.takenStore, orderId: r.orderId || null, customerId: r.custId || '' };
    ['route', 'prepay', 'collected', 'arCollect', 'mailed'].forEach(function (k) { if (r[k]) x[k] = true; }); if (r.ref) x.ref = r.ref;
    const ap = att[r.rowId]; if (!ap) { out.push(x); return; }
    const ws = moneyM.payRows(ap); ws.forEach(function (w, i) { out.push(Object.assign({}, x, { id: ws.length > 1 ? r.rowId + '.r' + (i + 1) : r.rowId, amount: dollars(w.cents), orderId: w.orderId || null })); });
  });
  const mine = ((money && money.payments) || []).filter(function (p) { return p.store != null; }), byId = Object.create(null);
  mine.forEach(function (p) {
    byId[p.id] = p;
    moneyM.payRows(p).forEach(function (w) {
      const o = w.orderId ? orderById[w.orderId] : null, st = (o && !p.attached) ? o.storeId : Number(p.store);
      const x = { id: w.id, amount: dollars(w.cents), method: p.auto === 'monthly' ? 'Card (monthly auto)' : (V1_METHOD[p.method] || p.method), date: p.at, storeId: st, takenStore: Number(p.store), orderId: w.orderId || null, customerId: p.custId };   /* @card */
      if (p.prepay) x.prepay = true; if (p.route) x.route = true; if (p.checkNo) x.ref = String(p.checkNo); if (p.note === moneyM.CASH_ROUND) x.rounding = true;
      out.push(x);
    });
  });
  ((money && money.returns) || []).forEach(function (r) {
    const p = byId[r.paymentId]; if (!p) return; const m = V1_METHOD[p.method] || p.method;
    const rows = (r.void && p.rows) ? moneyM.payRows(p) : [{ id: p.id, orderId: r.orderId || p.orderId || null, cents: r.cents }];
    rows.forEach(function (w) {
      const o = w.orderId ? orderById[w.orderId] : null;
      const x = { id: w.id + ':' + r.at, amount: -dollars(w.cents), method: r.void ? m + ' void' : 'Refund-' + m, date: r.at, storeId: (o && !p.attached) ? o.storeId : Number(p.store)  , takenStore: Number(r.store != null ? r.store : p.store), orderId: w.orderId || null, customerId: p.custId };
      if (p.route) x.route = true; if (r.reversal && !r.void) x.reversal = true;     out.push(x);
    });
  });
  return out;
}
/* @store @settings @port */
function v1Settings(book) {
  const b = book || {};
  const s = { stores: Object.keys(b.stores || {}).map(function (k) { const x = b.stores[k], y = { id: Number(x.storeId), name: x.name, tax: x.taxRate }; if (x.zip != null) y.zip = x.zip; if (x.parentStore != null) y.parentStore = Number(x.parentStore); return y; }) };
  ['billingDay', 'reminderDays', 'storageDays', 'storagePct', 'taxFiled', 'taxFiledAs'].forEach(function (k) { if (b[k] != null) s[k] = JSON.parse(JSON.stringify(b[k])); });
  ['reminderDays', 'storageDays'].forEach(function (k) { if (Array.isArray(s[k]) && !s[k].length) s[k] = require('./uncollected').STANDARD[k].slice(); });
  return s;
}
/* @report @port */
function kitFor(book, orders, customers, money, till, params, ctx) {
  const settings = v1Settings(book);
  const cs = (customers || []).map(function (c) { return routeM.v1Cust(c, money); }), cById = Object.create(null); cs.forEach(function (c) { cById[c.id] = c; });
  const os = (orders || []).map(function (o) { return v1OrderR(o, money); }), oById = Object.create(null); os.forEach(function (o) { oById[o.id] = o; });
  const prices = ((book && book.items) || []).map(adminM.v1Item), st = { params: Object.assign({ tab: 'reports' }, params || {}) };
  const byId = function (a, b) { const x = String(a && a.id), y = String(b && b.id); return x < y ? -1 : (x > y ? 1 : 0); };
  const k = kit({ S: function () { return settings; }, DB: { orders: os.slice().sort(byId), customers: cs.slice().sort(byId), payments: v1Payments(till, money, oById).sort(byId), prices: prices.sort(byId), cashRounding: moneyM.cashRoundings(money).map(function (x) { return { id: x.id, amount: dollars(x.cents), date: x.at, orderId: x.orderId, customerId: x.custId, store: x.store }; }) }, cust: function (id) { return cById[id] || null; }, order: function (id) { return oById[id] || null; }, state: st,
    homeStore: function () { return (ctx && ctx.store != null) ? Number(ctx.store) : 1; }, empName: function () { return (ctx && ctx.who) || ''; }, printHTMLDoc: ctx && ctx.printHTMLDoc });
  k.setRange = function (p) { st.params = Object.assign({ tab: 'reports' }, p || {}); };
  return k;
}
/* @drawer @money @print */
function depositSlip(k, d) {
  const since = d.openedAt || 0, st = Number(d.store), chks = k.checksSince(st, since);
  const chkTot = Math.round(chks.reduce(function (s, c) { return s + c.amount; }, 0) * 100) / 100, cardTot = k.cardSalesSince(st, since);
  const dr = { open: { total: d.float / 100, counted: d.morningCount / 100 }, close: { pullCash: d.pull / 100, leaveFloat: d.leaves / 100, matched: d.matched === true } };
  if (d.target != null) dr.close.target = d.target / 100; if (d.rounding) dr.rounding = d.rounding / 100;    
  return k.drawerCloseSlip(dr, (d.cashIn - d.cashOut) / 100, chks, chkTot, cardTot, d.counted / 100, d.expected / 100, d.overShort / 100, since);
}
/* @drawer @report — every drawer, newest first, in cents */
function drawerHistory(till, money) {
  const out = ((till && till.drawers) || []).map(function (d) { const c = d.close || null; return { key: d.key, store: d.store, v1: true, open: d.status === 'open', openedAt: d.open.at, by: d.open.by || '', float: d.open.total, closedAt: c ? c.at : null, closedBy: c ? c.by : '', counted: c ? c.total : null, expected: c ? c.expected : null, overShort: c ? c.overShort : null, cash: c ? c.cashSales : null, checks: c ? c.checkTotal : null, cards: c ? c.cardTotal : null }; });
  ((money && money.drawers) || []).forEach(function (d) { out.push({ key: d.id, store: Number(d.store), v1: false, open: d.open, openedAt: d.openedAt || null, by: '', float: d.float, closedAt: d.closedAt || null, closedBy: '', closedById: d.closedBy || null, counted: d.counted, expected: d.expected, overShort: d.overShort, cash: d.open ? null : d.cashIn - d.cashOut, checks: null, cards: null }); });
  return out.sort(function (a, b) { return (b.openedAt || 0) - (a.openedAt || 0); });
}
/* @drawer @report @money — the over/short's running tab */
function drawerMonths(hist, opts) {
  opts = opts || {}; const tz = opts.tz || SHOP.TIMEZONE, alert = opts.alertCents == null ? 100 : opts.alertCents;
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  const ymd = function (ms) { const p = fmt.formatToParts(new Date(ms)), g = function (t) { return (p.filter(function (x) { return x.type === t; })[0] || {}).value; }; return g('year') + '-' + g('month') + '-' + g('day'); };
  const by = {}, nowMonth = ymd(opts.now || Date.now()).slice(0, 7);
  (hist || []).filter(function (d) { return !d.open && d.closedAt && Number.isFinite(d.overShort); }).sort(function (a, b) { return a.closedAt - b.closedAt; }).forEach(function (d) {
    const day = ymd(d.closedAt), month = day.slice(0, 7), key = month + '|' + d.store;
    const m = by[key] || (by[key] = { month: month, store: d.store, current: month === nowMonth, closes: 0, over: 0, short: 0, net: 0, off: 0, days: [] });
    m.closes++; if (d.overShort > 0) m.over += d.overShort; else m.short += d.overShort; m.net += d.overShort; if (Math.abs(d.overShort) >= alert) m.off++;
    m.days.push({ day: day, closedAt: d.closedAt, by: d.closedBy || '', byId: d.closedById || null, overShort: d.overShort, running: m.net, v1: !!d.v1 });
  });
  return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return a.month !== b.month ? (a.month < b.month ? 1 : -1) : Number(a.store) - Number(b.store); });
}
/* @report @owner @money — the owner's month */
function monthTake(inp) {
  inp = inp || {}; const r2 = function (x) { return Math.round(x * 100) / 100; }, pct = inp.empTaxPct == null ? 0.09 : inp.empTaxPct;
  const pay = inp.payroll || [], own = pay.filter(function (p) { return p.owner; }), staff = pay.filter(function (p) { return !p.owner; });
  const sum = function (a) { return a.reduce(function (s, p) { return s + (Number(p.gross) || 0); }, 0); };
  const costs = (inp.qbLines || []).filter(function (l) { return /expense|cost of goods/i.test(l.group || '') && !/sales tax/i.test(l.account || ''); });
  const ownerWages = r2(sum(own)), staffWages = r2(sum(staff)), empTax = r2((ownerWages + staffWages) * pct), fixed = r2(costs.reduce(function (s, l) { return s + (Number(l.amount) || 0); }, 0));
  const sales = r2(Number(inp.sales) || 0), left = r2(sales - staffWages - ownerWages - empTax - fixed);
  return { sales: sales, staffWages: staffWages, ownerWages: ownerWages, empTax: empTax, empTaxPct: pct, fixed: fixed, costs: costs.slice().sort(function (a, b) { return b.amount - a.amount; }),
    left: left, take: r2(ownerWages + left), margin: sales ? r2(left / sales * 100) : null, staff: staff.slice().sort(function (a, b) { return b.gross - a.gross; }) };
}
module.exports = { kit: kit, kitFor: kitFor, v1OrderR: v1OrderR, v1Payments: v1Payments, v1Settings: v1Settings, drawerHistory: drawerHistory, drawerMonths: drawerMonths, monthTake: monthTake, depositSlip: depositSlip };
