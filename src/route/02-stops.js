/* @route @customer @money — the order of the stops, adding, skipping and removing (src/route/02-stops.js) */
/* @route @stop — an address read as the route app's rdSameStop reads it */
function stopAddrKey(s){ return String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(); }
/* @route @stop — the house number in an address */
function stopHouseNo(s){ var t=stopAddrKey(s).split(' '); for(var i=0;i<t.length;i++){ if(/[0-9]/.test(t[i])) return t[i]; } return ''; }
/* @route @stop — are two addresses one place? 'same' when they read the same, or one is the other with more after it */
function stopSamePlace(a,b){ var x=stopAddrKey(a), y=stopAddrKey(b); if(!x||!y) return '';
  var t=(x.length<=y.length?x:y).split(' '), i=t.findIndex(function(w){ return /[0-9]/.test(w); });
  if(i>=0 && i<t.length-1 && (x===y || (x+' ').indexOf(y+' ')===0 || (y+' ').indexOf(x+' ')===0)) return 'same';
  var h=stopHouseNo(x); return (h && h===stopHouseNo(y)) ? 'maybe' : ''; }
/* @route @stop — a route's customers as STOPS, in the order given */
function routeDoors(list){ var doors=[], at=Object.create(null);
  (list||[]).forEach(function(c){ if(!c) return; var s=Number(c.stop)||0, k=s>0?String(s):'';
    if(k && at[k]){ at[k].push(c); return; }
    var d=[c]; doors.push(d); if(k) at[k]=d; });
  return doors; }
/* @route @stop — numbers the stops 1..N in the order given */
function routeNumberDoors(doors){ var moved=0;
  doors.forEach(function(d,i){ d.forEach(function(c){ if(c.stop!==i+1){ c.stop=i+1; c._t=hlcNow(); moved++; } }); });
  return moved; }
/* @route @stop — renumber the stops 1..N after a move */
function routeRenumber(route, orderedIds){
  var rc=routeCustomersOn(route);
  var seq=(orderedIds&&orderedIds.length)?orderedIds:rc.map(function(c){ return c.id; });
  var list=[];
  seq.forEach(function(id){ var c=cust(id); if(c) list.push(c); });
  rc.forEach(function(c){ if(seq.indexOf(c.id)<0) list.push(c); });
  return routeNumberDoors(routeDoors(list));
}
/* @route @render — redraw just the stop list, so re-ordering does not jump the screen back to the top */
function routeRedrawStops(route){
  var box=document.getElementById('rtStopList');
  if(box){ box.innerHTML=routeStopRows(route); return true; }
  return false;
}
/* @route — sets a customer's stop number, then renumbers the route 1..N around it */
function setStop(id,v){ var c=cust(id); if(!c||!c.route) return; var n=Math.max(0,Math.round(Number(v)||0));
  var rc=routeCustomersOn(c.route), old=Number(c.stop)||0, alone=old>0 && !rc.some(function(x){ return x.id!==c.id && (Number(x.stop)||0)===old; });
  var doors=routeDoors(rc.filter(function(x){ return x.id!==c.id; })), p=stopAddrKey(c.address);
  var hit=n>0?(doors.filter(function(d){ return (Number(d[0].stop)||0)===n; })[0]||null):null;
  var how='', join=false;
  if(hit && p) hit.forEach(function(x){ var m=stopSamePlace(c.address, x.address); if(m==='same') how='same'; else if(m==='maybe' && !how) how='maybe'; });
  if(how==='same') join=true;
  else if(how==='maybe'){ var wh=hit.filter(function(x){ return !!stopAddrKey(x.address); })[0];
    try{ join=!!confirm('Stop '+n+' is '+custListLabel(hit[0])+(hit.length>1?' and '+(hit.length-1)+' more':'')+' — '+wh.address+'.\n'+custListLabel(c)+'’s card says '+c.address+'.\n\nOK: the same door — share stop '+n+'.\nCancel: a stop of their own at '+n+'.'); }catch(e){ join=false; } }
  if(join) hit.push(c);
  else if(n>0){ var down=alone && old<n;
    var i=doors.findIndex(function(d){ var s=Number(d[0].stop)||0; return s===0 || (down ? s>n : s>=n); });
    doors.splice(i<0?doors.length:i,0,[c]); }
  else doors.push([c]);
  if(routeNumberDoors(doors)){ try{
    if(join){ if(old!==n) toast('🚪 '+custListLabel(c)+' now shares stop '+c.stop+' with '+custListLabel(hit[0])); }
    else if(hit) toast('📍 '+custListLabel(c)+' is stop '+c.stop+', a stop of their own — '+(!p?'their card has no address to match (add it to share a stop)':!hit.some(function(x){ return !!stopAddrKey(x.address); })?custListLabel(hit[0])+' has no address to match':how==='maybe'?'not the same door as '+custListLabel(hit[0]):custListLabel(hit[0])+' is at another address')); }catch(e){} }
  routeChanged(); saveDB();
  if(!routeRedrawStops(c.route)) go('route',{route:c.route});
}
/* @route — moves a customer one stop up or down the route */
function moveStop(id,dir){
  var c0=cust(id); if(!c0||!c0.route) return; var route=c0.route;
  var doors=routeDoors(routeCustomersOn(route)), i=doors.findIndex(function(d){ return d.some(function(c){ return c.id===id; }); });
  var j=i+dir; if(i<0||j<0||j>=doors.length) return;
  doors.splice(j,0,doors.splice(i,1)[0]);
  routeNumberDoors(doors);
  routeChanged(); saveDB();
  if(!routeRedrawStops(route)) go('route',{route:route});
}
/* @route — turns a customer's standing */
function toggleAlways(id){ const c=cust(id); c.alwaysPickup=!c.alwaysPickup; c._t=hlcNow(); routeChanged(); saveDB(); go('route',{route:c.route}); }
/* @route @stop — sit a ★ standing customer out of ONE run */
function toggleSkipWeek(id){ const c=cust(id); var day=defaultRouteDay();
  c.skipPickup=(c.skipPickup===day)?'':day; c._t=hlcNow();
  logEvent(c.skipPickup?'Route skip':'Route skip cleared', custListLabel(c)+(c.skipPickup?' — sitting out the '+c.skipPickup+' run (asked us not to come)':' — back on the run'));
  routeChanged(); saveDB(); go('route',{route:c.route}); }
/* @route — puts a customer on the manifest for a pickup */
function requestPickup(id){ var c=cust(id); c.needsPickup=true; c._t=hlcNow(); routeChanged(); saveDB(); toast('Pickup added to manifest'); go('route',{route:cust(id).route}); }
/* @route — marks a customer's pickup done */
function clearPickup(id){ const c=cust(id); c.needsPickup=false; c.pickupDate=''; c._t=hlcNow(); routeLogAdd('pickup', id); saveDB(); toast('✓ Pickup logged '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})); go(state.screen==='driver'?'driver':'route',{route:c.route}); }
/* @route — takes a customer off the route */
function removeFromRoute(id){ var c=cust(id); if(!c) return;
  if(!confirm('Remove '+custName(c)+' from this route?')) return;
  var was=c.route;
  c.route=''; c.needsPickup=false; c.pickupDate=''; c.stop=0;
  if(c.mainStore!==STORES.routeCounter){ c.mainStore=STORES.routeCounter; }
  c._t=hlcNow();
  if(was) routeRenumber(was);
  try{ logEvent('Off the route', custName(c)+' — back to the '+STORES.name(STORES.routeCounter)+' counter'); }catch(e){}
  routeChanged(); saveDB(); toast('Removed from the route · now a '+STORES.name(STORES.routeCounter)+' counter customer');
  if(!routeRedrawStops(was)) go('route',{route:was||''});
}
/* @render — the Close footer almost every dialog ends with—one definition, so they cannot drift apart by a few pixels the way eight hand-written copies had */
function rowClose(label){ return '<div class="row end"><button class="btn" onclick="closeModal()">'+(label||'Close')+'</button></div>'; }
/* @route — removes an empty route */
function removeRoute(name){
  name=String(name||'').trim(); if(!name) return;
  if(!ownerGate('🔒 Removing a route is owner-only')) return;
  var on=(DB.customers||[]).filter(function(c){ return String(c.route||'').trim()===name; });
  if(on.length){
    modal('<h2>\u26d4 Still '+on.length+' customer'+(on.length===1?'':'s')+' on "'+esc(name)+'"</h2>'+
      '<p class="help">A route name cannot be removed while anyone is on it \u2014 they would keep the route on their '+
      'record and vanish from every board. Take them off the route first (the \u2715 on each stop sends them back to '+
      'the '+STORES.name(STORES.routeCounter)+' counter).</p>'+
      '<div class="panel">'+on.slice(0,12).map(function(c){ return '<div class="list-item"><div>'+esc(custListLabel(c))+'</div></div>'; }).join('')+
      (on.length>12?('<p class="muted">\u2026and '+(on.length-12)+' more</p>'):'')+'</div>'+rowClose());
    return;
  }
  if(!confirm('Remove the empty route "'+name+'"? No customer is on it.')) return;
  S().routes=(S().routes||[]).filter(function(r){ return String(r||'').trim()!==name; });
  S()._t=hlcNow();
  try{ logEvent('Route removed', name+' \u2014 it had no customers on it'); }catch(e){}
  routeChanged(); saveDB(); toast('Removed the empty route "'+name+'"');
  go('route',{route:(S().routes&&S().routes[0])||''});
}
/* @route — adds a new route by name */
function addRoute(){ askText({title:'🚚 New route', label:'Route name', required:true, ok:'Create'}, function(n){ if(n&&n.trim()){ S().routes=S().routes||[]; if(S().routes.some(function(r){ return String(r||'').trim().toLowerCase()===n.trim().toLowerCase(); })){ toast('There is already a route named '+n.trim()); return; }   S().routes.push(n.trim()); S()._t=hlcNow(); logEvent('Route added', n.trim()); routeChanged(); saveDB(); go('route',{route:n.trim()}); } }); }
/* @route — the next route day */
function nextRouteWed(){ var d=new Date(); while(d.getDay()!==3) d.setDate(d.getDate()+1); return isoLocal(d); }
/* @route — holds a customer's deliveries for next week's run instead of today, logged, and still records a bag picked up */
function routeDeliverNextWeek(cid){ var c=cust(cid); if(!c) return; var ords=routeConfirmOrders(cid); if(!ords.length){ go('driver'); return; }
  var when=(routeWeds(2)[1])||nextRouteWed();
  ords.forEach(function(o){ o.deliverAfter=when; o._t=hlcNow(); });
  try{ if(window.__bagAsk) window.__bagAsk.delete(cid); }catch(_e){}
  logEvent('Delivery → next week', ords.map(function(o){return o.number;}).join(', ')+' → '+fmtDate(when)+' · '+(custListLabel(c))); try{ routeLogAdd('deferred', cid); }catch(_e){}
  var bag=((state.params&&state.params.bag)==='yes');
  saveDB(); toast('📅 '+ords.length+' order'+(ords.length>1?'s':'')+' → deliver '+fmtDate(when));
  if(bag){ routeBag(cid); } else { go('driver'); }
}
/* @route — the address the driver actually navigates to */
function driverAddr(c){ return ((c&&c.address)||'').trim(); }
/* @route — a maps link for an address */
function mapsUrl(addr){ return 'https://maps.google.com/?q='+encodeURIComponent(addr); }
  return { routeStopRows: routeStopRows, routeRenumber: routeRenumber, setStop: setStop, moveStop: moveStop, toggleAlways: toggleAlways, toggleSkipWeek: toggleSkipWeek, requestPickup: requestPickup, clearPickup: clearPickup, removeFromRoute: removeFromRoute, routeWeds: routeWeds, defaultRouteDay: defaultRouteDay, stopOnRun: stopOnRun, stopCarried: stopCarried, routeStandingServed: routeStandingServed, routeCustomersOn: routeCustomersOn, manifestText: manifestText, acctOnHold: acctOnHold, acctOldestUnpaidDays: acctOldestUnpaidDays, arOpenCharges: arOpenCharges, orderIsRoute: orderIsRoute, custIsRoute: custIsRoute, isActive: isActive, orderBags: orderBags, custListLabel: custListLabel, onTheVan: onTheVan, routeLoadCutoff: routeLoadCutoff, todayISO: todayISO, money: money, fmtPhone: fmtPhone, computeTotals: computeTotals, routePromise: routePromise, billCust: billCust, custOnAccount: custOnAccount, routeConfirmOrders: routeConfirmOrders, notRackedDueHTML: notRackedDueHTML, addRoute: addRoute, removeRoute: removeRoute, routeDeliverNextWeek: routeDeliverNextWeek, nextRouteWed: nextRouteWed, driverAddr: driverAddr, mapsUrl: mapsUrl };
}
const SHOP = require('./shop');
const STORES = require('./stores');
const textsM = require('./texts');
const moneyM = require('../aggregates/money');
const ROUTE_FIELDS = ['route', 'stop', 'alwaysPickup', 'needsPickup', 'pickupDate', 'skipPickup', 'routeNotes', 'bagPicked', 'bagOrderId', 'isAccount', 'billTo', 'altVendor'];
/* @route @customer @port */
function v1Cust(c, money) {
  const x = textsM.v1CustFull(c); if (!x) return null;
  ROUTE_FIELDS.forEach(function (k) { if (c[k] != null) x[k] = c[k]; });
  x.stop = c.stop || 0; x.last = c.last || ''; x.first = c.first || ''; x.address = c.address || '';     const ms = Number(c.store); x.mainStore = (c.store == null || c.store === '' || !isFinite(ms)) ? null : ms;
  const a = money && money.customers && money.customers[c.id]; x.balance = a ? a.balance / 100 : 0;
  return x;
}
/* @route @order @port */
function v1Order(o, money) {
  const x = textsM.v1OrderFull(o, money);
  x.createdAt = o.receivedAt || null; x.rackLoc = o.where || '';
  if (o.where === '🧵 Out to Alterations') x.outToAlter = { at: o.altOutAt || 0, via: /· route scan/.test(String(o.whereNote || '')) ? 'route scan' : '' };
  if (o.stopNote) x.stopNote = o.stopNote; if (o.fulfill) x.fulfill = o.fulfill; if (o.deliverAfter) x.deliverAfter = o.deliverAfter;
  if (o.altBackAt) x.altBackAt = o.altBackAt;
  return x;
}
/* @money @ar @report */
function v1Ledger(money) {
  const L = [], fromV1 = function (r) { return !!(r && r.src && /^v1ledger:/.test(r.src)); };
  const offBook = Object.create(null); ((money && money.creditUses) || []).forEach(function (u) { if (!fromV1(u) && !u.ar && u.orderId) offBook[u.custId + '|' + u.orderId] = (offBook[u.custId + '|' + u.orderId] || 0) + u.cents; });
  ((money && money.charges) || []).forEach(function (c) { if (c.voided || !(fromV1(c) || c.onAccount || c.src == null && c.note === undefined)) return; let cents = c.cents; const ob = c.custId + '|' + c.orderId;
    if (!fromV1(c) && c.orderId && offBook[ob]) { const use = Math.min(cents, offBook[ob]); cents -= use; offBook[ob] -= use; }
    if (cents > 0) L.push({ customerId: c.custId, type: 'charge', amount: cents / 100, date: c.at || 0, orderId: c.orderId || '', note: c.note || '' }); });
  ((money && money.payments) || []).forEach(function (p) { if ((!p.voided || p.reversed) && !p.prepay) moneyM.payRows(p).forEach(function (w) { const r = w.row || p; if (moneyM.payRowOnBook(p, w.row)  ) L.push({ customerId: p.custId, type: 'payment', amount: (w.cents - Math.max(0, (r.refunded || 0) - (r.reversed || 0))) / 100, date: p.at || 0, orderId: w.orderId || '', note: r.note || '',
    method: p.method || '', checkNo: p.checkNo || '', payId: p.id || '', rowId: w.id, last4: (p.cp && p.cp.last4) || '' }); }); });
  ((money && money.payments) || []).forEach(function (p) { if (p.reversed > 0  ) moneyM.payRows(p).forEach(function (w) { const r = w.row || p; if (r.reversed > 0) { const rv = { customerId: p.custId, type: 'charge', amount: r.reversed / 100, date: r.reversedAt || p.reversedAt || p.at || 0, orderId: w.orderId || '', note: r.reversedNote || p.reversedNote || '', reversalOf: w.id }; if (!p.voided && !/^check/i.test(p.method || '')) { rv.refund = true; rv.rf = w.id + '~1'; }
    const revs = rv.refund && Array.isArray(r.revs) && r.revs.length && r.revs.reduce(function (t, x) { return t + (x.cents || 0); }, 0) === r.reversed ? r.revs : null;
    if (revs) revs.forEach(function (x, i) { L.push(Object.assign({}, rv, { amount: x.cents / 100, date: x.at || rv.date, note: x.note || rv.note, rf: x.id ? 'rf|' + x.id : w.id + '~' + (i + 1) })); }); else L.push(rv); }         }); });
  ((money && money.creditUses) || []).forEach(function (u) { if (fromV1(u) || u.ar || u.note === undefined || !u.orderId) L.push({ customerId: u.custId, type: 'credit', amount: u.cents / 100, date: u.at || 0, orderId: u.orderId || '', note: u.note || '' }); });
  const offRef = refundsOffBook(money);
  ((money && money.adjustments) || []).forEach(function (a, i) { const cents = a.cents - (offRef[i] || 0); if (cents > 0) L.push({ customerId: a.custId, type: a.kind === 'writeoff' ? 'writeoff' : 'credit', amount: cents / 100, date: a.at || 0, orderId: a.orderId || '', note: a.note || '' }); });
  return L;
}
const REFUNDED = 'refunded — ';
/* @money @ar */
function refundsOffBook(money) {
  const out = [], adj = (money && money.adjustments) || [], left = Object.create(null);
  const take = function (k, want) { const t = Math.min(want, left[k] || 0); if (t > 0) left[k] -= t; return t; }, mine = function (a) { return a.custId + '|' + (a.orderId || ''); };
  ((money && money.payments) || []).forEach(function (p) { if (p.prepay) return; moneyM.payRows(p).forEach(function (w) { const r = w.row || p, back = Math.max(0, (r.refunded || 0) - (r.reversed || 0));
    if (back > 0 && !moneyM.payRowOnBook(p, w.row)) { const k = p.custId + '|' + (w.orderId || ''); left[k] = (left[k] || 0) + back; left[p.custId] = (left[p.custId] || 0) + back; } }); });
  const old = function (a) { return a.offBook == null && !a.src && a.kind !== 'writeoff' && String(a.note || '').indexOf(REFUNDED) === 0; };
  adj.forEach(function (a, i) { if (a.offBook === true && !a.src) { out[i] = a.cents; if (a.kind !== 'rounding') { take(mine(a), a.cents); take(a.custId, a.cents); } } });
  adj.forEach(function (a, i) { if (!old(a)) return; const t = Math.min(a.cents, left[mine(a)] || 0, left[a.custId] || 0); if (t > 0) { take(mine(a), t); take(a.custId, t); out[i] = t; } });
  adj.forEach(function (a, i) { if (!old(a) || (out[i] || 0) >= a.cents) return; const t = take(a.custId, a.cents - (out[i] || 0)); if (t > 0) out[i] = (out[i] || 0) + t; });
  return out;
}
/* @route @fact @port */
function kitFor(book, orders, customers, money, routeLog, ui) {
  const u = ui || {};
  const settings = { stores: Object.keys((book && book.stores) || {}).map(function (k) { const s = book.stores[k]; return { id: Number(s.storeId), name: s.name, tax: s.taxRate }; }) };
  if (book && book.routes) settings.routes = book.routes.slice(); if (book && book.acctHoldDays != null) settings.acctHoldDays = book.acctHoldDays; if (book && book.print) settings.print = book.print;
  if (book && book.holidays) settings.holidays = book.holidays;
  const cs = (customers || []).map(function (c) { return v1Cust(c, money); }), cById = Object.create(null); cs.forEach(function (c) { cById[c.id] = c; });
  const os = (orders || []).map(function (o) { return v1Order(o, money); }), oById = Object.create(null); os.forEach(function (o) { oById[o.id] = o; });
  const DBv = { customers: cs, orders: os, ledger: v1Ledger(money), routeLog: (routeLog || []).slice() };
  const RF = ROUTE_FIELDS.concat(['mainStore']), snap = Object.create(null); cs.forEach(function (c) { if (!c) return; const o = {}; RF.forEach(function (f) { o[f] = c[f] == null ? null : c[f]; }); snap[c.id] = JSON.stringify(o); });
  let routeLine = null, logN = DBv.routeLog.length, routes0 = JSON.stringify(settings.routes || null); const da0 = Object.create(null); os.forEach(function (o) { da0[o.id] = o.deliverAfter || null; });
  const saveDB = function () { const facts = [];
    if (JSON.stringify(settings.routes || null) !== routes0 && Array.isArray(settings.routes)) { facts.push({ type: 'pricebook.settings.set', key: 'settings', payload: { routes: settings.routes.map(function (r) { return String(r).trim().slice(0, 60); }).filter(Boolean).slice(0, 20) } }); if (routeLine) { facts[facts.length - 1].payload.log = routeLine; routeLine = null; }   routes0 = JSON.stringify(settings.routes); }
    cs.forEach(function (c) { if (!c) return; const o = {}; RF.forEach(function (f) { o[f] = c[f] == null ? null : c[f]; }); const now = JSON.stringify(o); if (now === snap[c.id]) return; const was = JSON.parse(snap[c.id]), set = {}; snap[c.id] = now;
      RF.forEach(function (f) { if (JSON.stringify(o[f]) === JSON.stringify(was[f])) return; if (f === 'mainStore') set.store = o[f] == null ? '' : String(o[f]); else if (f === 'stop') set.stop = Number(o[f]) || 0; else if (typeof was[f] === 'boolean' || typeof o[f] === 'boolean') set[f] = !!o[f]; else set[f] = o[f] == null ? '' : o[f]; });
      if (Object.keys(set).length) facts.push({ type: 'customer.edited', key: c.id, payload: { custId: c.id, set: set } }); });
    os.forEach(function (o) { const d = o.deliverAfter || null; if (d !== da0[o.id]) { facts.push({ type: 'order.set', key: o.id, payload: { orderId: o.id, set: { deliverAfter: d } } }); da0[o.id] = d; } });
    DBv.routeLog.slice(logN).forEach(function (e) { const p = { type: e.type, custId: e.custId, route: e.route || '' }; if (e.orderId) p.orderId = e.orderId; facts.push({ type: 'route.logged', key: e.custId, payload: p }); }); logN = DBv.routeLog.length;
    if (facts.length && u.onSave) u.onSave(facts); };
  const k = kit({ S: function () { return settings; }, DB: DBv, cust: function (id) { return cById[id] || null; }, order: function (id) { return oById[id] || null; },
    saveDB: saveDB, go: u.go, toast: u.toast, confirm: u.confirm, document: u.document, logEvent: function (t, d) { if (/^Route (added|removed)$/.test(t)) routeLine = { type: t, detail: String(d || '').slice(0, 300) };     if (u.logEvent) u.logEvent.apply(null, arguments); }, empName: u.empName, custName: u.custName, modal: u.modal, askText: u.askText, ownerGate: u.ownerGate });
  k.custById = cById; k.orderById = oById; k.routes = (book && book.routes && book.routes.length) ? book.routes.slice() : [SHOP.ROUTE.name];
  const aR = k.addRoute, rR = k.removeRoute; k.addRoute = function () { if (!settings.routes) settings.routes = k.routes.slice(); return aR.apply(null, arguments); }; k.removeRoute = function () { if (!settings.routes) settings.routes = k.routes.slice(); return rR.apply(null, arguments); };
  /* @route @customer @admin */
  k.renameRoute = function (name) {
    name = String(name || '').trim(); if (!name || !u.askText) return; if (!(u.ownerGate && u.ownerGate('🔒 Renaming a route is owner-only'))) return;
    const on = function () { return cs.filter(function (c) { return c && String(c.route || '').trim() === name; }); }, say = u.toast || function () {};
    u.askText({ title: '✏️ Rename "' + name + '"', message: on().length + ' customer' + (on().length === 1 ? '' : 's') + ' on it move to the new name with their stop numbers.', label: 'Route name', value: name, required: true, ok: 'Save the new name' }, function (t) {
      const to = String(t || '').trim(), list = (settings.routes || k.routes).slice(); if (!to || to === name) return;
      if (to.length > 60) { say('A route name is up to 60 letters. Nothing was changed.'); return; }
      if (list.some(function (r) { return String(r).trim() !== name && String(r).trim().toLowerCase() === to.toLowerCase(); })) { say('There is already a route called "' + to + '". Nothing was changed.'); return; }
      const who = on(); settings.routes = list.map(function (r) { return String(r).trim() === name ? to : r; }); who.forEach(function (c) { c.route = to; });
      routeLine = { type: 'Route renamed', detail: name + ' ⇒ ' + to + ' · ' + who.length + ' customer' + (who.length === 1 ? '' : 's') + ' moved with it' }; saveDB(); routeLine = null;
      say('✏️ The route is now "' + to + '"'); if (u.go) u.go('route', { route: to }); });
  };
  return k;
}
module.exports = { kit: kit, kitFor: kitFor, v1Cust: v1Cust, v1Order: v1Order, v1Ledger: v1Ledger };
