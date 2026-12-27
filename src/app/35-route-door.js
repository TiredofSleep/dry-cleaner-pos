/* @route @card @screen — the driver at the door: checkout, alterations, and the route's buttons (src/app/35-route-door.js) */
  /* @route @wizard @screen — the stop's door */
  function renderRouteDoor(v) { var k2 = doorKit(v), cid = rt.door, w = k2.wizGet(), body;
    if (!k2.custById[cid]) { if (w && w.cid === cid) k2.wizClear(); rt.door = null; toast('That customer is not on this tablet any more — the stop was cleared', true); render(); return; }
    if (!w || w.cid !== cid) { k2.wizStart(cid, true); w = k2.wizGet(); }
    if (!w) { rt.door = null; render(); return; }
    if (w.step === 'declined') body = k2.wizRenderDeclined((k2.wizWho() || k2.custById[cid]).id);
    else if (w.step === 'checkout') body = rtCheckoutHTML(v, k2, k2.wizWho() || k2.custById[cid]);
    else if (w.step === 'neworder') body = k2.wizRenderNewOrder(cid); else if (w.step === 'nextstop') body = k2.wizRenderNextStop(cid);
    else body = k2.wizRenderConfirm(cid);
    main('<div class="v1rep">' + body + '</div>'); }
  /* @route @card @switch */
  function rtCardOnFile(k2, c) { var kc = c ? k2.custById[c.id] : null, cd = kc ? k2.defaultCard(kc) : null; return cd && cd.token ? cd : null; }
  /* @route @money @card @screen */
  function rtCheckoutHTML(v, k2, c) {
    var rk2 = k2.route, ords = rk2.routeConfirmOrders(c.id), payer = rk2.billCust(c), hold = rk2.acctOnHold(payer), onAcct = rk2.custOnAccount(c), addr = rk2.driverAddr(c), due = 0;
    var h = k2.wizHead(c, 'checkout') + '<div class="panel"><div style="font-size:19px;font-weight:800;cursor:pointer" onclick="customerCard(' + jsArg(c.id) + ')">' + esc(k2.custName(c)) + ' <span class="muted" style="font-size:13px">▸ history &amp; items</span></div>' + (addr ? '<div class="muted" style="margin:3px 0">📍 ' + esc(addr) + '</div>' : '') + (c.routeNotes ? '<div style="margin:4px 0;font-size:14px">📝 ' + esc(c.routeNotes) + '</div>' : '') +
      '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px">' + (c.phone ? '<a class="btn" href="tel:' + esc(c.phone) + '">📞 Call</a><a class="btn" href="sms:' + esc(c.phone) + '">💬 Text</a>' : '') + (addr ? '<a class="btn" href="' + esc(rk2.mapsUrl(addr)) + '" target="_blank" rel="noopener">🧭 Navigate</a>' : '') + '</div></div>';
    if (hold) h += '<div class="panel" style="background:#fdeaea;border:2px solid #c0392b"><div style="font-weight:800;color:#c0392b">⛔ DO NOT DELIVER</div><p class="help" style="margin:4px 0 0">Account is on hold — collect <b>' + money(Math.round((payer.balance || 0) * 100)) + '</b> before handing anything off.</p></div>';
    if (!ords.length) return h + '<div class="panel"><div style="font-weight:700">📦 Nothing on the van for this stop</div><p class="help" style="margin:5px 0 0">Their clothes are not loaded, or they were already delivered.</p></div><div class="panel"><div class="col"><button class="btn" onclick="wizStepTo(\'neworder\')">→ Did they give you a bag?</button><button class="back" onclick="wizAbandon()">← Back to my route</button></div></div>';
    var pcT = 0, bagT = 0, notLoaded = 0, rows = ords.map(function (o) { var o2 = orderById(v, o.id), open = o2 ? V2.prepay.orderOpen(o2, v.money) : 0, pcs = o.kind === 'washfold' ? V2.pricing.wfPieces(o) : k2.orderPieces(o), bags = rk2.orderBags(o), loaded = (o.status === 'Racked'); due += open; pcT += pcs; bagT += bags; if (!loaded) notLoaded++;    
      return '<tr><td style="cursor:pointer" onclick="routeOrder(' + jsArg(o.id) + ')"><b>' + esc(o.number) + '</b> <span class="muted" style="font-size:12px">›</span><br>' + (loaded ? '<span class="pill rack">✅ on the van</span>' : '<span class="pill" style="background:#e8a13a;color:#fff">⚠ not loaded</span>') + ' <span class="muted" style="font-size:11.5px">' + bags + ' bag' + (bags !== 1 ? 's' : '') + '</span></td><td>' + (String(o.rackLoc || '').trim() ? esc(o.rackLoc) : '<span class="muted">—</span>') + '</td><td class="right"><b>' + (o.kind === 'washfold' ? esc(V2.pricing.wfQty(o, 'pc')) : pcs) + '</b></td><td class="right">' + money(open) + (o2 && open < (o2.total || 0) ? ' <span class="muted" style="font-size:11.5px">of ' + money(o2.total) + '</span>' : '') + '</td>' +
        '<td class="right"><button class="back" style="white-space:nowrap;padding:4px 8px;font-size:12px" title="Keep working — leave this one with us" onclick="routeSplitOff(' + jsArg(o.id) + ')">↩</button></td></tr>'; });
    h += '<div class="panel"><div style="font-weight:700">HANDING OFF · ' + ords.length + ' order' + (ords.length !== 1 ? 's' : '') + ' <span class="muted" style="font-weight:400;font-size:12.5px">tap an order to split a piece off if it needs more work</span></div><div style="overflow-x:auto"><table style="font-size:13.5px;margin:6px 0 0"><tr><th>Order #</th><th>Loc</th><th class="right">Pcs</th><th class="right">Due</th><th></th></tr>' + rows.join('') +
      '<tr style="border-top:2px solid"><td colspan="2"><b>' + ords.length + ' order' + (ords.length !== 1 ? 's' : '') + ' · ' + bagT + ' bag' + (bagT !== 1 ? 's' : '') + '</b></td><td class="right"><b>' + (ords.some(function (o) { return o.kind === 'washfold'; }) ? esc(V2.pricing.wfQty(ords, 'pc')) : pcT) + '</b></td><td class="right"><b>' + money(due) + '</b></td><td></td></tr></table></div>' +
      (notLoaded ? '<p class="help" style="color:#a86412;margin:7px 0 0">⚠ ' + notLoaded + ' of these ' + (notLoaded > 1 ? 'aren\'t' : 'isn\'t') + ' loaded on the van yet — look for ' + (notLoaded > 1 ? 'them' : 'it') + ' (' + V2.stores.name(V2.stores.routeCounter) + ' wash &amp; fold + comforters are finished and shelved in the store). Scan to rack when you load ' + (notLoaded > 1 ? 'them' : 'it') + '.</p>' : '') + (due > 0 ? '<p class="help" style="margin:7px 0 0">' + (onAcct ? '🧾 ' + money(due) + ' billed to their account.' : rtCardOnFile(k2, c) ? '💳 ' + money(due) + ' will be charged to ' + esc(k2.payCardBrandMask(rtCardOnFile(k2, c))) + ' when you confirm.' : '💵 ' + money(due) + ' added to their balance on delivery.') + '</p>' : '') + '</div>';
    if (hold) return h + '<div class="panel" style="background:#fdeaea;border-left:4px solid #c0392b"><div style="font-weight:800;font-size:17px">⛔ Do not hand these over</div><div style="margin-top:4px">' + esc(k2.custName(payer)) + ' owes <b>' + money(Math.round((payer.balance || 0) * 100)) + '</b> and the account is on hold.</div><p class="help" style="margin:6px 0 0">Take the clothes back to the van. The office has to clear the account first.</p></div><div class="panel"><div class="col"><button class="btn" onclick="wizStepTo(\'neworder\')">→ Nothing delivered — did they give you a bag?</button><button class="back" onclick="wizAbandon()">← Back to my route</button></div></div>';
    var rtCd = V2.prepay.cashAtDoor(ords.map(function (o) { return orderById(v, o.id); }).filter(Boolean), v.money, v.orders), rtCash = rtCd.owe > 0 ? ' ' + money(rtCd.pay) + (rtCd.pay !== rtCd.owe ? ' <span class="muted" style="font-size:12px">(🪙 cash rounding ' + (rtCd.pay < rtCd.owe ? '−' : '+') + money(Math.abs(rtCd.pay - rtCd.owe)) + ')</span>' : '') : '';
    var pay = function (how, label, cls) { return '<button class="' + (cls || 'btn') + '" data-act="rt-deliver" data-how="' + how + '" data-cid="' + esc(c.id) + '">' + label + (how === 'cash' ? rtCash : '') + '</button>'; };
    if (!(due > 0)) h += '<div class="panel"><div style="font-weight:700;font-size:16px;margin-bottom:6px">✅ Nothing to collect here</div><p class="help" style="margin:0 0 10px">' + esc(k2.zeroDueWhy(c, ords)) + '</p><div class="col">' + pay('none', '✓ Hand it over — nothing due →', 'btn green') + '</div><details style="margin-top:10px"><summary class="muted" style="font-size:13px">They want to pay anyway</summary><div class="col" style="margin-top:8px">' + pay('cash', '💵 Take cash anyway', 'back') + pay('check', '🧾 Take a check anyway', 'back') + '</div></details></div>';
    else h += '<div class="panel"><div style="font-weight:700;font-size:16px;margin-bottom:8px">💳 How do you want to check out? <span class="muted" style="font-weight:400">— ' + money(due) + ' due</span></div><div class="col">' + (onAcct ? pay('account', '📋 Bill to their account', 'btn green') : '') + (rtCardOnFile(k2, c) ? pay('card', '💳 Card on file ' + esc(k2.payCardBrandMask(rtCardOnFile(k2, c))), onAcct ? 'btn' : 'btn green') : '') + pay('cash', '💵 Cash') + pay('check', '🧾 Check') + (onAcct ? '' : pay('account', '🛍 PNP — picked up, not paid <span class="muted" style="font-size:12px">(owner OK)</span>', 'back')) + '</div><p class="help" style="margin:8px 0 0">Whatever you pick, every piece is accounted for — anything not paid on the spot lands on the office’s <b>Needs&nbsp;Collection</b> list. One stop, one card charge for everything delivered.</p></div>';
    var nw = rk2.routeWeds(2)[1] || rk2.nextRouteWed();
    return h + '<div class="panel" style="text-align:center;padding:12px;background:#fff6e6;border:2px solid #c47f17"><button class="btn" style="width:100%;padding:16px;font-size:17px;font-weight:700;background:#c47f17;color:#fff;border-color:#c47f17" data-act="rt-defer" data-cid="' + esc(c.id) + '">📅 Not ready — deliver next week (' + esc(k2.fmtDate(nw)) + ')</button></div>';
  }
  /* @route @stop */
  function rtAltVendorOther(k, c) { return Object.keys(k.custById).map(function (id) { return k.custById[id]; }).filter(function (x) { return x && x.altVendor && (!c || x.id !== c.id); })[0] || null; }
  /* @route @stop */
  function rtAltVendorAsk(k, c) { var on = !c.altVendor, o = rtAltVendorOther(k, c), nm = esc(k.custListLabel(c));
    if (on && o) { toast('🧵 ' + k.custListLabel(o) + ' is already the alterations stop — make it an ordinary stop first', true); return; }
    window.__v1modal('<h2>🧵 ' + (on ? 'Make ' + nm + ' the alterations contractor’s stop?' : nm + ' — an ordinary stop again?') + '</h2><p>' + (on ? 'On the run its stop becomes ONE button that opens the alterations scanner — no 📦 Start this stop, no bag question. Pickups are no longer asked there.' : 'On the run it goes back to 📦 Start this stop and the bag question.') + '</p>' +
      '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" data-act="rt-altvendor-yes" data-cid="' + esc(c.id) + '" data-on="' + (on ? '1' : '0') + '">' + (on ? '🧵 Yes — the alterations stop' : 'Yes — an ordinary stop') + '</button></div>');
  }
  /* @screen @route @stop @print — one stop in full */
  function renderRouteStop(v, k) {
    var c = k.custById[rt.cid]; if (!c) { rt.cid = null; renderRoute(); return; }
    var ords = k.routeConfirmOrders(c.id), payer = k.billCust(c), hold = k.acctOnHold(payer), onAcct = k.custOnAccount(c);
    var v2o = function (id) { return orderById(v, id); }, owedAll = ords.reduce(function (s, o) { var o2 = v2o(o.id); return s + (o2 ? V2.prepay.orderOpen(o2, v.money) : 0); }, 0);
    var bagToday = !!(c.bagPicked && c.bagOrderId && (v2o(c.bagOrderId) || {}).receivedAt >= today());
    var addr = k.driverAddr(c), dk = doorKit(v), pushed = dk.routePushedOrders(c.id), avOther = rtAltVendorOther(k, c);    
    main('<div class="card"><div class="row between"><h2 style="margin:0">Stop ' + (c.stop || '–') + ' · ' + esc(k.custListLabel(c)) + '</h2><button class="plain" data-act="rt-back">Back to the run</button></div>' +
      (addr ? '<div style="margin:8px 0 4px">📍 ' + esc(addr) + '</div>' : '') +
      ((c.phone || addr) ? '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px">' + (c.phone ? '<a class="btn" href="tel:' + esc(c.phone) + '" style="flex:1;min-width:100px;text-align:center">📞 Call</a><button class="plain" style="flex:1;min-width:100px" onclick="go(\'msglog\',{cid:' + jsArg(c.id) + '})">💬 Text</button>' : '') + (addr ? '<a class="btn" href="' + esc(k.mapsUrl(addr)) + '" target="_blank" rel="noopener" style="flex:1;min-width:100px;text-align:center">🧭 Navigate</a>' : '') + '</div>' : '') +
      (c.routeNotes ? '<p class="note" style="margin-top:8px">' + esc(c.routeNotes) + '</p>' : '') +
      '<div class="row" style="margin-top:8px;gap:8px;flex-wrap:wrap"><button class="back" style="flex:1;min-width:150px" onclick="printCCOFNotice(' + jsArg(c.id) + ')">🖨 Print “update card” slip</button></div>' +
      (hold ? '<p class="bad" style="font-weight:700">⛔ DO NOT DELIVER — collect ' + money(Math.round((payer.balance || 0) * 100)) + ' first (account ' + k.acctOldestUnpaidDays(payer) + ' days overdue)</p>' : '') + '</div>' +
      '<div class="card"><h2>Delivering (' + ords.length + ')</h2>' + (ords.length ? '<table><tbody>' + ords.map(function (o) { var o2 = v2o(o.id); return '<tr><td class="num">' + esc(o.number) + (o.stopNote ? '<br><span class="muted">📝 ' + esc(o.stopNote) + '</span>' : '') + '</td><td class="num">' + money(o2 ? o2.total : 0) + '</td><td class="num">' + (o2 ? money(V2.prepay.orderOpen(o2, v.money)) + ' open' : '') + '</td></tr>'; }).join('') + '</tbody></table>' +
        (hold ? '' : '<div class="row" style="margin-top:10px"><button class="go" data-act="rt-review">✓ Review &amp; deliver ' + ords.length + ' order' + (ords.length > 1 ? 's' : '') + ' →</button></div>') : '<p class="muted">Nothing to deliver at this stop.</p>') + (pushed.length ? '<p class="note" style="margin-top:8px">📅 ' + pushed.length + ' order' + (pushed.length > 1 ? 's' : '') + ' pushed to next week (' + esc(dk.fmtDate(pushed[0].deliverAfter)) + ') <button class="plain" onclick="routeUndoDefer(' + jsArg(c.id) + ')">↩ Deliver today after all</button></p>' : '') + '</div>' +
      (function () { var mine = Object.keys(dk.orderById).map(function (id) { return dk.orderById[id]; }).filter(function (o) { return o.customerId === c.id && k.isActive(o); }); if (!mine.length) return '';
        return '<details class="card v1rep"><summary style="cursor:pointer;font-weight:600">Change an order <span class="muted" style="font-weight:400;font-size:12.5px">(put on/off the route, open one to split a piece off)</span></summary>' + mine.map(function (o) { var onRoute = ['Ready', 'Racked'].indexOf(o.status) >= 0, bg = k.orderBags(o);
          return '<div class="list-item"><div style="flex:1;min-width:0"><b style="cursor:pointer" onclick="routeOrder(' + jsArg(o.id) + ')">' + esc(o.number) + ' ›</b> ' + dk.statusPill(o.status) + ' <span class="muted" style="font-size:12px">' + bg + ' bag' + (bg !== 1 ? 's' : '') + ' · ' + (o.kind === 'washfold' ? esc(V2.pricing.wfQty(o, 'pc')) : dk.orderPieces(o) + ' pc') + (String(o.rackLoc || '').trim() ? ' · 📍 ' + esc(o.rackLoc) : '') + '</span></div><div style="display:flex;gap:4px;white-space:nowrap;flex-wrap:wrap">' +
            (onRoute ? '<button class="back" onclick="routeSplitOff(' + jsArg(o.id) + ')">↩ Off route</button>' : '<button class="btn" onclick="routeSplitOn(' + jsArg(o.id) + ')">🚚 Put on route</button>') + '<button class="back" onclick="stopNoteAsk(' + jsArg(o.id) + ')">📝 Stop note</button><button class="back" onclick="routeOrder(' + jsArg(o.id) + ')">✏️ Open</button></div></div>'; }).join('') + '</details>'; })() +
      '<div class="card"><h2>Pickup</h2>' + (bagToday ? '<div class="row"><button class="go" data-act="rt-bag">🛍 Bag picked up ✓ · ' + esc((v2o(c.bagOrderId) || {}).number || '') + '</button><span class="muted" style="font-size:13px">Tapped by mistake? Tap it again — the bag is taken back while nobody has touched it.</span></div>' :
        (c.altVendor ? '<div class="row"><button class="go" onclick="routeAltStop(' + jsArg(c.id) + ')">🧵 Scan alterations in &amp; out →</button>' : '<div class="row"><button class="go" data-act="rt-bag">🛍 Picked up a bag</button><button class="plain" data-act="rt-nopick">🚫 No pickup</button>') + (c.alwaysPickup ? '<button class="plain" data-act="rt-skip">★ Sit out this run</button>' : '') + '</div>') +
        (c.altVendor || !avOther ? '<p class="help" style="margin:8px 0 0"><button class="plain" data-act="rt-altvendor" style="font-size:12.5px">' + (c.altVendor ? '🧵 The alterations contractor ✓ — make it an ordinary stop' : '🧵 Make this the alterations contractor’s stop') + '</button></p>' : '') + '</div>' +     '<div class="card v1rep">' + dk.routeHistory(c.id) + '</div>');
  }
  /* @print @card @stop @switch — the slip kit on what this tablet holds */
  function ccofSlipKit(v) { var k2 = routeKit(v);
    return V2.ccofslip.kitFor(v.pricebook, v.customers, { cust: function (id) { return k2.custById[id] || null; }, custListLabel: k2.custListLabel, toast: function (m) { toast(m, /^Could not|not found/.test(m)); }, homeStore: function () { return Number(store()) || V2.stores.routeCounter; },
      logEvent: function (type, detail) { rec('audit.logged', 'station', { job: 'station', type: String(type).slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }); },
      printOn: printOn, print: function (t) { sendToPrinter(t, true); }, show: function (t, why) { showTicket(t, why); } }); }
  /* @print @card @stop */
  window.printCCOFNotice = function (cid) { ccofSlipKit(views()).printSlip(cid); };
  /* @route @delivery @card — the driver's buttons at a stop */
  /* @route @money @card — the route screen's taps */
  function routeAct(act, b) {
    var v = views(), k = routeKit(v);
    if (act === 'rt-newcust') { rd.form = rd.form ? null : { first: '', last: '', phone: '', address: '', note: '' }; render(); return; }
    if (act === 'rt-newcancel') { rd.form = null; render(); return; }
    if (act === 'rt-newsave' || act === 'rt-newbag') { rdNew(v, act === 'rt-newbag'); return; }
    if (act === 'rt-addrun' || act === 'rt-addbag') { var cA = v.customers.filter(function (x) { return x.id === b.dataset.id; })[0]; if (cA) rdAdd(v, cA, act === 'rt-addbag'); return; }
    if (act === 'rt-route') { rt.route = b.dataset.v; rt.cid = null; render(); return; }
    if (act === 'rt-day') { rt.day = b.dataset.v; rt.cid = null; render(); return; }
    if (act === 'rt-all') { rt.all = !rt.all; render(); return; }
    if (act === 'rt-open') { rt.cid = b.dataset.id; render(); window.scrollTo(0, 0); return; }
    if (act === 'rt-back') { rt.cid = null; render(); return; }
    if (act === 'rt-text-seen') { rtTextSee(b.dataset.id); render(); return; }
    if (act === 'rt-text-nopickup') { rtTextSee(b.dataset.id); doorKit(v).routeNoPickup(b.dataset.cid); return; }
    if (act === 'rt-driver') { routeGo('driver'); return; }
    if (act === 'rt-filt') { rt.p.filt = b.dataset.v; rt.p.q = ''; render(); return; }
    if (act === 'rt-manifest') { sendToPrinter({ text: k.manifestText(rt.route, rt.day), rack: '', qr: '', store: V2.stores.routeCounter, copies: 1 }, true); return; }
    if (act === 'rt-add') { if (rec('customer.edited', b.dataset.id, { custId: b.dataset.id, set: { needsPickup: true, pickupDate: rt.day } })) toast('Added to the run on ' + V2.usdates.usDay(rt.day)); render(); syncNow(); return; }
    var c = k.custById[b.dataset.cid || rt.cid || rt.door]; if (!c) return;
    if (act === 'rt-review') { routeGo('routeConfirm', { cid: c.id }); return; }
    if (act === 'rt-defer') { doorKit(v).wizDeferNextWeek(c.id); return; }
    if (act === 'rt-altvendor') { rtAltVendorAsk(k, c); return; }
    if (act === 'rt-altvendor-yes') { window.closeModal(); var avOn = b.dataset.on === '1', avO = rtAltVendorOther(k, c); if (!!c.altVendor === avOn) { render(); return; }
      if (avOn && avO) { toast('🧵 ' + k.custListLabel(avO) + ' is already the alterations stop — make it an ordinary stop first', true); return; }
      if (rec('customer.edited', c.id, { custId: c.id, set: { altVendor: avOn } })) toast(avOn ? '🧵 ' + k.custListLabel(c) + ' is the alterations stop — on the run it opens the scanner' : '🧵 ' + k.custListLabel(c) + ' is an ordinary stop again'); render(); syncNow(); return; }
    if (act === 'rt-nopick') { doorKit(v).routeNoPickup(c.id); return; }
    if (act === 'rt-skip') { if (rec('customer.edited', c.id, { custId: c.id, set: { skipPickup: rt.day } })) toast('★ Sits out the ' + V2.usdates.usDay(rt.day) + ' run'); rt.cid = null; render(); syncNow(); return; }
    if (act === 'rt-bag') { doorKit(v).routeBag(c.id); return; }
    if (act === 'rt-deliver') {
      var how = b.dataset.how, payer = k.billCust(c);
      if (k.acctOnHold(payer)) { toast('⛔ On hold — collect ' + money(Math.round((payer.balance || 0) * 100)) + ' first', true); return; }
      if (how !== 'card') { doorKit(v).routeCheckout(c.id, how === 'pnp' ? 'account' : how); return; }
      doorKit(v).routeCheckout(c.id, 'card');   /* @card */
    }
  }
  var ROUTE_DRAWER_STORE = String(V2.stores.routeCounter);
  var PRINT_KEY = 'dcpos-v2-print';
