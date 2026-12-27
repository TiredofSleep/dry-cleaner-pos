/* @pickup @money @card — pickup: the panel with the tickets to hand over (src/app/14-pickup-panel.js) */
  /* @pickup @money @bag @render — the counter's hand-over for one customer */
  function pickupPanel(c, v, qkOpen, alarmed) {
    var p0 = pkFor(c.id);
    if (!p0.debtsDone && !(typeof qsDrawing !== 'undefined' && qsDrawing)) { p0.debtsDone = true; var ak = owedKit(v), ac = ak.custById[c.id]; if (ac && ak.creditToDebts(ac) > 0) { ak.saveDB(); v = views(); } }
    var L = pkLists(c, v), p = pkFor(c.id), pkK = pkKit(v), pkC = pkK.custById[c.id] || { id: c.id };
    var pkHeld = pkK.pickupHeldHtml(pkC);
    var pkPnpB = pkK.pickupPnpBanner(pkC), pkPnpL = pkK.pickupPnpOrdersHtml(pkC);
    var pkA = pkArSel(c, v), arH = pkArGroupHtml(c, v, pkA), arC = (pkA && pkA.cents) || 0;
    if (arH) pkPnpL = '';
    if (L.later) { arC = 0; if (arH) arH = '<div class="pk-note">🧾 Their account invoices and earlier pickups are <b>not in this payment</b> — it pays for the clothes only. They are collected on their own, or when the clothes are picked up.</div>'; }
    if (!L.sel.length && !L.desel.length && !L.prod.length && !pkHeld && !pkPnpB && !pkPnpL && !arH) return '';
    var plan = L.sel.length ? V2.prepay.pickupPlanMany(L.sel, v.money, v.orders, 'cash', p.pre) : null, due = plan && !plan.refused ? plan.open : 0, dueOf = {};
    if (plan && plan.per) plan.per.forEach(function (x) { dueOf[x.orderId] = x.open; });
    var h = '<h2>💵 Pickup</h2>';
    var foot = '';
    h += intakePickupNotes(c, v, L);
    h += pkStillTop(L);
    if (pkPnpB || pkPnpL) { var pnS = pkK.pickupPnpSum(pkC) || { owed: 0, held: 0, n: 0 }, pnK = 'pkpnp:' + c.id, pnOpen = !!(window.__disc && window.__disc[pnK]);
      h += '<details class="pk-fold pk-pnpfold"' + (pnOpen ? ' open' : '') + ' data-hk="' + esc(pnK) + '" ontoggle="window.__disc=window.__disc||{};window.__disc[this.dataset.hk]=this.open"><summary>🛍 Owes <b class="num">' + money(Math.round(pnS.owed * 100)) + '</b> from earlier pickups' + (pnS.held ? ' · <b class="pk-fold-warn">⚠ ' + money(Math.round(pnS.held * 100)) + ' HELD</b>' : '') + ' <span class="muted pk-fold-tap">— tap to open</span></summary>' +
        (pkPnpB ? '<div class="v1rep pk-v1">' + pkPnpB + '</div>' : '') + (pkPnpL ? '<div class="v1rep pk-v1">' + pkPnpL + '</div>' : '') + '</details>'; }
    if (L.sel.length) {
      var nP = L.sel.reduce(function (s, o) { return s + pkPcs(o); }, 0), sub = 0, tax = 0, tot = 0, paid = 0;
      L.sel.forEach(function (o) { var mo = V2.prepay.orderMoney(v.money, o.id); sub += o.subtotal || 0; tax += o.taxCents || 0; tot += o.total || 0; paid += mo.paid + mo.forgiven + (mo.roundDown || 0) - (mo.roundUp || 0); });
      var credit = Math.max(0, tot - paid - due);
      var nB = pkBags(pkK, L.sel);
      var kept = L.later ? [] : L.sel.filter(function (o) { return p.pre[o.id] === 'later'; }), out = kept.length ? L.sel.filter(function (o) { return p.pre[o.id] !== 'later'; }) : L.sel, nBo = kept.length ? pkBags(pkK, out) : nB;
      h += '<div class="pk-bar' + (L.later ? ' pk-bar-later' : '') + '"><span>' + (L.later ? 'PAYING NOW — PICKED UP LATER' : 'HANDING OFF') + '</span><b>' + out.length + ' order' + (out.length !== 1 ? 's' : '') + ' · ' + nBo + ' bag' + (nBo !== 1 ? 's' : '') + ' · ' + esc(pkPcs(out)) + '</b><span class="pk-sub">' + (L.later ? 'nothing goes out today — the clothes stay where they hang' : 'count the bags with the customer before they leave') + (kept.length ? ' · 💳 also paid now and KEPT for later (not handed over): ' + esc(kept.map(function (o) { return o.number; }).join(', ')) : '') + '</span></div>';    
      h += '<div class="pk-scroll"><table class="pk-grid"><tr>' + (L.choice ? '<th>Sell</th>' : '') + '<th>Status</th><th>Order #</th><th>Location</th><th>Promised</th><th class="right">Pieces</th><th class="right">Due</th></tr>';
      L.sel.forEach(function (o) { var isPre = !!p.pre[o.id], kk = !p.later && o.status === 'ready' && (p.keep || {})[o.id] ? ' checked' : !p.later && L.sel.length > 1 && o.status === 'ready' && !isPre && (dueOf[o.id] || 0) > 0 && !V2.prepay.ownerAsked(o) ? '' : null;
        h += '<tr>' + (L.choice ? '<td><input type="checkbox" checked data-act="' + (o.laterPickup ? 'pk-keep' : 'pk-tick') + '" data-id="' + esc(o.id) + '" aria-label="Selling ' + esc(o.number) + '"></td>' : '') +
          '<td>' + pkStatus(o) + (isPre ? (p.pre[o.id] === 'later' ? ' <span class="pill ready">💳 paid now · stays where it hangs</span>' : ' <span class="pill ready">💵 prepay · stays in production</span>') : ((dueOf[o.id] || 0) <= 0 && V2.prepay.payState(o, v.money) === 'paid' ? ' <span class="pill ready">✓ paid</span>' : '')) + (kk != null ? ' <label class="pk-keep" title="They pay for it now, in this payment — it is NOT handed over: it stays where it hangs and reads paid for whoever picks it up later"><input type="checkbox" data-act="pk-keep" data-id="' + esc(o.id) + '"' + kk + '> 💵 Pay now — keep for later</label>' : '') + '</td><td><b class="num">'     + esc(o.number) + '</b>' + (V2.detailedit.canEdit(o) ? ' <button class="plain" data-act="det-open" data-id="' + esc(o.id) + '" style="padding:2px 8px;font-size:12px">✏️ Edit</button>' : '') + (isPre || !pkK.orderById[o.id] ? '' : ' <span class="v1rep pk-v1">' + pkK.pickupSplitBtn(pkK.orderById[o.id], o.id) + '</span>') + '</td><td>' + (o.where ? esc(o.where) : '<span class="muted">—</span>') + '</td>' +
          '<td>' + (o.promise ? esc(V2.usdates.usDay(o.promise)) : '<span class="muted">—</span>') + '</td><td class="right num"><b>' + (o.kind === 'washfold' ? esc(V2.pricing.wfQty(o, 'pc')) : pkPcs(o)) + '</b></td><td class="right num">' + money(dueOf[o.id] || 0) + '</td></tr>'; });
      h += '<tr class="pk-total"><td colspan="' + (L.choice ? 5 : 4) + '">' + L.sel.length + ' order' + (L.sel.length !== 1 ? 's' : '') + ' · ' + nB + ' bag' + (nB !== 1 ? 's' : '') + '</td><td class="right num">' + (L.sel.some(function (o) { return o.kind === 'washfold'; }) ? esc(pkPcs(L.sel, 'pcs')) : nP) + '</td><td class="right num">' + money(due) + '</td></tr></table></div>';
      h += '<div class="v1rep pk-v1">' + pkK.pickupItemsHtml(L.sel.map(function (o) { return pkK.orderById[o.id]; }).filter(Boolean), nP) + '</div>';
      h += pkCreditWhy(c, v);
      h += arH; var shopDue = due; due = shopDue + arC; var pkCR = null, cashR = function () { return pkCR || (pkCR = V2.money.cashRoundSale(due, ((plan && plan.facts) || []).concat(arC > 0 ? [{ type: 'payment.taken', payload: { method: 'cash', cents: arC } }] : []))); };    
      if (pkIsOwner(v)) h += '<div class="v1rep pk-v1">' + pkK.pickupDiscountBtn(pkC) + '</div>';
      if (pkDrawer(v) && !p.mode) h += keysKit().tenderHint(due);
      var body = h; h = '';
      h += '<div class="pk-sum"><span class="muted">Subtotal ' + money(sub) + ' · Tax ' + money(tax) + (paid ? ' · Paid −' + money(paid) : '') + (credit ? ' · Store credit −' + money(credit) : '') + (arC ? ' · Clothes ' + money(shopDue) + ' + account invoices ' + money(arC) : '') + '</span> <b class="big num">' + ((paid || credit || arC) ? 'Due ' : 'Total ') + money(due) + '</b></div>';
      if (!pkDrawer(v)) h += '<div class="pk-warn"><b>💵 No cash drawer checked in — ' + esc(storeName(store())) + '</b><br>A drawer must be counted in before this tablet can run pickups. <button class="plain" data-tab="drawer">Open the drawer</button></div>';
      else if (p.mode === 'cash') h += '<form data-form="pkcash" data-id="' + esc(c.id) + '" class="row pk-tender"><label>Cash given $<input name="got" inputmode="decimal" autocomplete="off" required style="width:120px" value="' + (cashR().payCents / 100).toFixed(2) + '"></label>' +
        [2000, 5000, 10000].filter(function (x) { return x >= cashR().payCents; }).slice(0, 2).map(function (x) { return '<button type="button" class="plain" data-act="pk-got" data-c="' + x + '">' + money(x) + '</button>'; }).join('') +
        '<button class="go">Complete ' + money(cashR().payCents) + '</button>' + V2.drawer.cashRoundLine(due, cashR().roundCents) + '<button type="button" class="plain" data-act="pk-mode">Back</button></form>';
      else if (p.mode === 'check') h += '<form data-form="pkcheck" data-id="' + esc(c.id) + '" class="row pk-tender"><label>Check number — required<input name="no" inputmode="numeric" autocomplete="off" required placeholder="e.g. 1042" style="width:140px"></label>' +
        '<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="idok"> I wrote the DL #, DOB &amp; expiration on the check</label><button class="go">Complete ' + money(due) + '</button><button type="button" class="plain" data-act="pk-mode">Back</button></form>';
      else if (L.ask) h += '<div class="pk-warn" role="alert">❌ <b>' + esc(L.ask) + '</b> — it is not paid ahead until the owner decides (nothing was charged). Untick its 💵 Pay now — keep for later' + (L.later ? ', or hand them over now instead,' : '') + ' to take the rest.</div>' + (L.later ? '<div class="row pk-tender"><button class="plain" data-act="pk-later" data-id="' + esc(c.id) + '">↩ Hand them over now instead</button></div>' : '');
      else if (due <= 0 && L.later) h += '<div class="pk-later-on">💳 Nothing to take — these are paid. They stay where they hang until someone picks them up.</div><div class="row pk-tender"><button class="plain" data-act="pk-later" data-id="' + esc(c.id) + '">↩ Back — hand them over now</button></div>';
      else if (due <= 0) h += '<div class="row pk-tender"><button class="go big" data-act="pk-pay" data-how="cash" data-id="' + esc(c.id) + '">Complete — ' + (paid ? 'already paid' : 'paid by credit') + ' ▶</button></div>';
      else if (L.later) h += pkLaterFoot(c, v, due, cashR().payCents);
      else { var pkMon = pkK.billsMonthly(pkC) && shopDue > 0;
        if (pkMon) body += '<div class="v1rep pk-v1">' + pkK.pickupMonthlyNote(pkC) + '</div>';
        if (pkMon) h += '<div class="v1rep pk-v1">' + pkK.pickupMonthlyNoCard(pkC) + pkK.pickupMonthlyBtns(pkC, shopDue / 100) + '</div><div class="muted pk-or">or pay now — their own money, not the account' + (arC ? ' (with the account invoices ticked above)' : '') + ':</div>';
        var cofMain = pkMon ? '' : cofTenderBtn(c, v, due, true);
        h += (cofMain ? '<div class="row pk-tender">' + cofMain + '</div><div class="muted pk-or">or take it another way:</div>' : '') +
        '<div class="row pk-tender"><button class="' + (cofMain || pkMon ? 'plain' : 'go') + '" data-act="pk-mode" data-mode="cash">💵 Cash ' + money(cashR().payCents) + '</button><button class="plain" data-act="pk-mode" data-mode="check">🧾 Check</button><button class="plain" data-act="pk-pay" data-how="card" data-id="' + esc(c.id) + '">💳 Card' + (cardFeeOf(v, due) ? ' ' + money(due + cardFeeOf(v, due)) : '') + '</button>' + (V2.owncard.own() ? '' : '<button class="plain" data-act="pk-pay" data-how="card" data-entry="keyed" data-id="' + esc(c.id) + '" title="A card read over the phone — keyed on the reader\'s own keypad, charged once, never saved">⌨️ Card over the phone</button>') + (pkDrawer(v) && !arC ? '<button class="plain" data-act="pk-split" data-id="' + esc(c.id) + '" title="Part cash and/or check now — then finish the rest with card (or any tender)">➗ Split payment</button>' : '') + '</div>' +
          (L.sel.some(function (o) { return o.status === 'ready' && !p.pre[o.id] && (dueOf[o.id] || 0) > 0; }) ? '<div class="row pk-tender pk-later-row"><button class="plain" data-act="pk-later" data-id="' + esc(c.id) + '" title="They pay now — a card over the phone, the card on file, or here — and someone picks the clothes up later: nothing is handed over, the orders stay where they hang and read paid">💳 Pay now — pick up later</button></div>' : ''); }       /* @card */
      foot = h; h = body;
      if (shopDue > 0 && p.mode !== 'cash' && p.mode !== 'check' && p.mode !== 'pnp') h += pkLinkBtn(c, v);
      if (shopDue > 0 && pkDrawer(v) && p.mode !== 'pnp' && !L.later) h += '<div class="row pk-tender"><button class="plain" style="color:var(--bad)" data-act="pk-mode" data-mode="pnp">⚠ Pickup not paid</button></div>';    
      if (shopDue > 0 && pkDrawer(v) && p.mode === 'pnp') { var own = pkIsOwner(v);
        h += '<form data-form="pkpnp" data-id="' + esc(c.id) + '" class="pk-pnp"><h3>⚠ Pickup — NOT paid</h3><div class="pk-warn" style="text-align:left">Hands the clothes over <b>without collecting payment</b>. <b>' + money(shopDue) + '</b> will be added to ' + esc(custName(c)) + ' as an owed balance. A <b>comment</b> is required.' + (own ? '' : ' The owner reviews it after.') + '</div>' +
          '<label>Comment — required (why are they not paying?)<input name="reason" required autocomplete="off" placeholder="e.g. forgot wallet, will pay Friday"></label>' +
          (own ? '' : '<p class="muted">🤝 ' + esc(PNP_PROMISE) + '<br>Follow up by ' + esc(pnpFollowUpBy()) + '.</p><label>Your initials — required<input name="initials" required maxlength="6" autocomplete="off" style="width:110px;text-transform:uppercase"></label>') +
          '<div class="row pk-tender"><button type="button" class="plain" data-act="pk-mode">Cancel</button><button class="danger">Release unpaid ▶</button></div></form>'; }
    } else { h += '<p class="muted">' + (L.desel.length ? 'Every ready order is <b>un-checked</b> — check one below to sell it.' : 'Nothing ready to hand off yet.') + '</p>';
      if (arH) h += arH;
      if (arH && arC > 0) foot = '<div class="row pk-arcollect" style="justify-content:flex-end;margin-top:10px"><button class="go" data-act="pk-arcollect" data-id="' + esc(c.id) + '">💵 Collect ' + money(arC) + ' on their account ▶</button></div>';
    }
    if (L.desel.length) h += '<div class="pk-held"><b>🛒 Held back this visit (' + L.desel.length + ') — not in the total. Check to add to the sale.</b>' + L.desel.map(function (o) {
      return '<label class="pk-line"><span><input type="checkbox" data-act="pk-tick" data-id="' + esc(o.id) + '"> <b class="num">' + esc(o.number) + '</b> ' + pkStatus(o) + (o.where ? ' <span class="muted">📍 ' + esc(o.where) + '</span>' : '') + '</span><span class="muted num">' + esc(V2.pricing.wfQty(o, 'pc') || pkPcs(o) + ' pc') + ' · ' + money(o.total || 0) + '</span></label>'; }).join('') + '</div>';
    if (L.prod.length) {
      var nrP = L.prod.reduce(function (s, o) { return s + pkPcs(o); }, 0), soon = L.prod.map(function (o) { return o.promise || ''; }).filter(Boolean).sort()[0];
      h += '<div class="pk-still"><div class="pk-sub">STILL WITH US — TELL THE CUSTOMER</div><b>' + L.prod.length + ' order' + (L.prod.length !== 1 ? 's' : '') + ' · ' + esc(pkPcs(L.prod)) + '</b>' + (soon ? '<div class="pk-sub">soonest promised ' + esc(V2.usdates.usDay(soon)) + '</div>' : '') + '</div>';
      h += L.prod.slice().sort(function (a, b) { return String(a.promise || '').localeCompare(String(b.promise || '')); }).map(function (o) {
        return '<div class="pk-line"><span>' + pkOrdLink(o) + ' ' + pkStatus(o) + ' <span>' + esc(pkWhere(o)) + '</span> <span class="muted">' + esc(pkPcs([o], 'pcs')) + ' · ' + money(o.total || 0) + (o.promise ? ' · promised ' + esc(V2.usdates.usDay(o.promise)) : '') + '</span></span><span>' +
          (V2.prepay.orderOpen(o, v.money) > 0 ? '<label style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" data-act="pk-pre" data-id="' + esc(o.id) + '"> 💵 Prepay today</label> ' : '') +
          '<button class="plain" data-act="pk-now" data-id="' + esc(o.id) + '">✅ Check out now</button>'     + '</span></div>'; }).join('');
      h += pkStillItemsHtml(L.prod, 'stillitems');
    }
    if (pkHeld) h += '<div class="v1rep pk-v1">' + pkHeld + '</div>';
    if (foot && alarmed) foot = '<div class="pk-warn pk-foot-alarm" role="alert">⚠ <b>Card alarm</b> — read it before taking money</div>' + foot;
    if (foot && qkOpen) return '<div class="pk-zone"><div class="card pk pk-footin">' + h + '<div class="pk-foot" role="group" aria-label="Take payment">' + foot + '</div></div></div>';
    return '<div class="pk-zone"><div class="card pk' + (foot ? ' pk-hasfoot' : '') + '">' + h + '</div>' + (foot ? '<div class="pk-foot" role="group" aria-label="Take payment">' + foot + '</div>' : '') + '</div>';
  }
  /* @pickup @money @card */
  function pkLaterFoot(c, v, due, cash) {
    var id = esc(c.id), fee = cardFeeOf(v, due), cof = cofTenderBtn(c, v, due, false);
    return '<div class="pk-later-on">💳 <b>Pay now — pick up later</b> · nothing is handed over: the orders stay where they hang and read paid — whoever picks them up gets <b>Complete — already paid</b></div>' +
      '<div class="row pk-tender"><button class="plain" data-act="pk-mode" data-mode="cash">💵 Cash ' + money(cash) + '</button><button class="plain" data-act="pk-mode" data-mode="check">🧾 Check</button><button class="plain" data-act="pk-pay" data-how="card" data-later="1" data-id="' + id + '">💳 Card' + (V2.owncard.own() ? '' : ' on the reader') + (fee ? ' ' + money(due + fee) : '') + '</button>' +
      (V2.owncard.own() ? '' : '<button class="go" data-act="pk-pay" data-how="card" data-entry="keyed" data-later="1" data-id="' + id + '" title="A card read over the phone — keyed on the reader\'s own keypad, charged once, never saved">⌨️ Card over the phone ' + money(due + fee) + '</button>') + cof + '</div>' +
      '<div class="row pk-tender"><button class="plain" data-act="pk-later" data-id="' + id + '">↩ Hand them over now instead</button></div>';
  }
  /* @pickup */
  window.releaseHeldPickup = function (oid) { if (pk.keep) delete pk.keep[oid];   pkKit(views()).releaseHeldPickup(oid); };
  /* @pickup @split */
  window.pickupSplit = function (oid) { if (detDoorWait()) return; pkKit(views()).pickupSplit(oid); };
  /* @customer @order @nav — the customer card's history folds */
  window.custOrdToggle = function (cid, oid) { pkKit(views(), { customerCard: function () { render(); } }).custOrdToggle(cid, oid); };
  /* @customer @order @nav — "▸ show all N orders" / "▾ show only the latest 25" on the customer card */
  window.custOrdShowAll = function (cid) { pkKit(views(), { customerCard: function () { render(); } }).custOrdShowAll(cid); };
  /* @pickup @split */
  window.pickupSplitDo = function (oid) { pkKit(views()).pickupSplitDo(oid); };
  /* @pickup @price @owner — the owner's discount at pickup */
  window.addPickupDiscount = function (cid) { pkKit(views()).addPickupDiscount(cid); };
