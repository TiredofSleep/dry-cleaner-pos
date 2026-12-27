/* @money @refund @screen — one garment's page, the ticket view, and refunds (src/app/21-garment-and-refund.js) */
  /* @garment @customer @screen */
  function garmentLook(o, v) {
    var g = pick.card, gl = V2.detailedit.garmentDraft(draftFromOrder(o), o, v.garments).lines, at = -1;
    if (g.line) gl.forEach(function (x, k) { if (at < 0 && x && x.lineId === g.line) at = k; }); else { at = Number(g.i); if (gl[at] && String(gl[at].hsl || '') !== String(g.hsl || '')) at = -1; }
    var l = gl[at], ol = (o.lines || [])[at]; if (!l || l.wfLbs != null || l.wfLoad || o.voided || o.status === 'split') return '';
    var book = v.pricebook, it = l.priceId ? V2.pricebook.item(book, l.priceId) : null, svc = l.service || (it && it.service) || '', h = String(l.hsl || '').trim(), c = v.customers.filter(function (x) { return x.id === o.custId; })[0] || {};
    var row = function (label, val) { return '<div class="list-item" style="display:flex;gap:10px;padding:8px 4px;border-bottom:1px solid var(--line)"><span class="muted ret-k">' + label + '</span><b class="ret-v">' + val + '</b></div>'; };
    var ups = (l.upcharges || []).map(function (u) { return '<span class="chip up">' + esc(u.name) + (u.qty ? ' ×' + u.qty : '') + ' ' + money(u.cents) + '</span>'; }).join(' ') || '<span class="muted">none</span>';
    return '<div class="card"><div class="row"><button class="plain" data-act="ov-back">← ' + esc(o.number) + '</button></div>' +
      '<div class="row between"><h2 style="margin:6px 0 0">👕 Garment card <span class="muted" style="font-size:15px">· Piece ' + (at + 1) + ' of ' + Math.max(o.pieces || 0, gl.length) + ' · ' + esc(custName(c)) + '</span></h2><span class="big num" style="font-size:22px">' + money(ol && ol.cents != null ? ol.cents : 0) + '</span></div>' +
      (c.id ? custPrefsLine(c) : '') +
      '<p class="muted" style="margin:6px 0 10px">Read only — nothing here changes. ← Back is the whole order.</p>' + detGarmentThumb(l) +
      '<div class="list">' + row('🏷️ Tag', esc(l.hsl || '—')) + row('Item', esc(it ? (it.askPrice && V2.prefs.typedName(l, it)) || it.name : pieceName(l, book)) + (svc ? ' <span class="muted">' + esc(svc) + '</span>' : '')) + row('Description', esc(l.desc || '—')) +
      row('Color', esc(l.color || '—')) + row('Pattern', esc(l.pattern || '—')) + row('Brand', esc(l.brand || '—')) + row('Upcharges', ups) + row('🟡 Damages', V2.detailedit.damagesHtml(l.stains, V2.detailedit.tagDamages((typeof withAll === 'function' ? withAll(v) : v).orders, h, o.id))) + (l.issue ? row('⚠ Issue', esc(l.issue.note || l.issue)) : '') + '</div>' +
      '<div class="row" style="margin-top:16px">' + (V2.pricing.validHsl(h) ? '<button class="plain" data-act="cust-garment" data-id="' + esc(h) + '">🕘 Its history</button>' : '') + '<button class="plain" data-act="gc-edit">✏️ Change it on Detail</button>' + (ol && ol.lineId && !(o.status === 'pickedup') ? '<button class="plain" data-act="gc-spot">🧴 Start spotting timer</button>' : '') + '</div></div>';    
  }
  /* @garment @customer @nav */
  function gcLook(o, n, l) { pick.cust = o.custId; pick.order = o.id; pick.card = { order: o.id, line: (l && l.lineId) || null, i: n, hsl: (l && l.hsl) || '' }; renderCustomers(); window.scrollTo(0, 0); }
  /* @order @screen @render — one order on its own screen */
  function orderView(o, v) {
    var c = v.customers.filter(function (x) { return x.id === o.custId; })[0] || {}, mo = V2.prepay.orderMoney(v.money, o.id), open = V2.prepay.orderOpen(o, v.money);
    var st = o.voided ? 'voided' : o.status;
    var payTxt = ovPayTxt(o, v);
    var h = '<div class="card ov"><div class="row"><button class="plain" data-act="ov-back">← ' + esc(custName(c) || 'Back') + '</button></div>' +
      (c ? '<div class="ov-cust"><b>' + custNameLink(c) + '</b>' + custPrefsLine(c) + '</div>' : '') +
      '<div class="ov-head"><div><h2 style="margin:6px 0 2px">🧾 ' + esc(o.number) + '</h2><div class="muted">' + [o.kind, o.kind === 'washfold' ? V2.pricing.wfQty(o, 'pcs') : (((o.lines && o.lines.length) || o.pieces || 0) + ' pcs'), o.promise ? 'promise ' + V2.usdates.usDay(o.promise) : ''].filter(Boolean).map(esc).join(' · ') + '</div>' +
      (o.note ? '<div class="muted">“' + esc(o.note) + '”</div>' : '') + (o.where ? '<div class="muted">📍 ' + esc(o.where) + (o.whereNote ? ' — ' + esc(o.whereNote) : '') + '</div>' : '') +
      (spotPieces(o).length ? '<div class="warn">🧴 ' + spotPieces(o).length + ' piece' + (spotPieces(o).length === 1 ? '' : 's') + ' at spotting — back when scanned onto a bay at Assembly</div>' : '') +
      ovStoreHtml(o, v, false) + '</div><div class="ov-right"><span class="pill ' + st + '">' + esc(statusWord(o)) + '</span><div class="ov-total num">' + money(o.total || 0) + '</div><div class="muted" style="font-size:12px">' + esc(payTxt) + '</div></div></div>';
    h += ovStagesHtml(o);
    if (!o.voided && st !== 'pickedup' && st !== 'split') h += '<form data-form="promise" data-id="' + esc(o.id) + '" class="row" style="margin-top:10px"><label>📅 Promise date<input name="promise" type="date" required min="' + esc(V2.promisedate.today()) + '" value="' + esc(o.promise || '') + '"></label><button class="plain">Change it</button></form>' + promChips(v, o);
    h += ovDoorsHtml(o, v);
    h += orderBlock(o, v);
    h += '<h3 style="margin:16px 0 6px">' + (o.kind === 'washfold' ? '🧺 The bag' : 'Pieces (' + (o.lines || []).length + ')') + '</h3>';
    if (!(o.lines || []).length) h += '<p class="muted">' + (o.kind === 'washfold' ? '🧺 Not weighed yet — open it on Detail (🧺 Weigh it) to put in the weight.' : 'Not detailed yet — ' + (o.pieces || 0) + ' piece' + (o.pieces !== 1 ? 's' : '') + ' counted in.') + '</p>';
    (o.lines || []).forEach(function (l, i) {
      h += '<div class="ov-piece"><div>' + (l.wfLbs != null || l.wfLoad ? '<b>🧺 Bag</b>' : '<b>Piece ' + (i + 1) + '</b>') + ' ' + (l.happyBag ? '<span class="pill">🎒 Happy Bag</span>' : l.hsl ? '<span class="pill">🏷️ ' + esc(l.hsl) + '</span>' : l.wfLbs ? '<span class="pill">🧺 W&amp;F ' + esc(l.wfLbs) + ' lb</span>' : l.wfLoad ? '<span class="pill">🧺 W&amp;F one load</span>' : '<span class="pill voided">⚠ no tag</span>') + ' · <span class="clickable" data-act="item-card" data-id="' + esc(o.id) + '" data-i="' + i + '" title="Tap for this garment’s card">' + esc(l.desc || '—') + ' 👕</span>' +
        ([l.color, l.pattern, l.brand].filter(Boolean).length ? ' <span class="muted">' + esc([l.color, l.pattern, l.brand].filter(Boolean).join(' ')) + '</span>' : '') +
        ((l.upcharges || []).length ? '<br>' + l.upcharges.map(function (u) { return '<span class="pill">' + esc(u.name) + ' ' + money(u.cents) + '</span>'; }).join(' ') : '') +
        (l.issue ? '<br><span class="bad">⚠️ ' + esc(l.issue.note || l.issue) + '</span>' + (l.issue.by ? ' <span class="muted">— flagged by ' + esc(l.issue.by) + '</span>' : '') + (!o.voided ? ' <button class="plain" data-act="ov-flagclear" data-id="' + esc(o.id) + '" data-i="' + i + '">✓ Clear</button>' : '') : '') +
        (!l.issue && !o.voided && ovFlag !== o.id + ':' + i ? ' <button class="plain" data-act="ov-flag" data-id="' + esc(o.id) + '" data-i="' + i + '">⚠️ Flag</button>' : '') +
        spotChip(o, l) + spotBtn(o, l, i) +
        (V2.detailedit.canEdit(o) ? ' <button class="plain" data-act="det-open" data-id="' + esc(o.id) + '" data-i="' + i + '" title="See or fix how this piece was detailed">✏️ Fix the detail</button>' : '') +
        (ovFlag === o.id + ':' + i ? '<form data-form="pieceflag" data-id="' + esc(o.id) + '" data-i="' + i + '" class="row" style="margin-top:6px"><label style="flex:1">What\'s the issue? <span class="muted">(any employee can add this — a manager clears it)</span><input name="note" required autocomplete="off" placeholder="e.g. Customer says the button was already broken at drop-off"></label><button class="danger">⚠️ Flag this piece</button><button type="button" class="plain" data-act="ov-flag" data-id="" data-i="">Cancel</button></form>' : '') +
        '</div><div class="num">' + money(l.cents || 0) + '</div></div>';
    });
    h += ovHistoryHtml(o, v);
    return h + '</div>';
  }
  /* @money @refund @screen — an order's refund box */
  function refundArea(v, o, rp) {
    var r = o.refundReq;
    if (r && r.status === 'pending') return '<p class="muted" style="margin-top:8px">↩ Refund of ' + money(r.cents) + ' requested by ' + esc(r.by) + ' — waiting on the owner</p>';
    if (r && r.status === 'approved') return '<div class="row" style="margin-top:8px"><span>✅ The owner approved a refund of <b>' + money(r.cents) + '</b>' + (r.decidedBy ? ' (' + esc(r.decidedBy) + ')' : '') + ' — “' + esc(r.reason) + '”</span><button class="go" data-act="rf-complete" data-id="' + esc(o.id) + '">✅ Complete refund</button></div>';
    if (r && r.status === 'completed') return '<div style="margin-top:8px"><p><b>↩ Refunded — what happens to ' + esc(o.number) + '?</b> The money is back on the original tender. Both are no charge:</p><div class="row"><button class="danger" data-act="rf-void" data-id="' + esc(o.id) + '">⛔ Void the order</button><button class="go" data-act="rf-redo" data-id="' + esc(o.id) + '">🔁 Redo — new $0 order</button><button class="plain" data-act="rf-keep" data-id="' + esc(o.id) + '">Leave order as-is</button></div><p class="muted" style="font-size:12px">Void = the order is cancelled and kept for the record. Redo = the same items go back into cleaning and assembly as a brand-new no-charge order.</p></div>';
    var h = r && r.status === 'done' ? '<p class="muted" style="margin-top:8px">↩ Refunded ' + money(r.cents) + ' · ' + (r.disposition === 'redo' ? 'redone' + (o.redoInto ? ' as #' + esc(o.redoInto) : '') : r.disposition === 'void' ? 'voided' : 'order kept') + '</p>' : (r && r.status === 'declined' ? '<p class="muted" style="margin-top:8px">↩ A refund of ' + money(r.cents) + ' was declined' + (r.decidedBy ? ' by ' + esc(r.decidedBy) : '') + '</p>' : '');
    if (!rp || o.voided) return h;
    var rb = V2.refund.orderBack(v.money.payments, rp, o.id, v.orders), avail = rb.cents, rate = taxRate(v, o.store), done = o.refundedLines || [], rx = { availCents: avail, roundCents: rb.round, rate: rate };
    h += refundForm(o, rp, v);
    h += '<details style="margin-top:8px"><summary class="plain">📨 Request a refund — the owner approves</summary><form data-form="refundreq" data-id="' + esc(o.id) + '" style="margin-top:6px"><p class="muted" style="margin:0 0 6px">By <b>item</b> or the <b>whole order</b> — the amount is worked out from the ticket, never typed. Money returns to the original tender only. Max <b>' + money(avail) + '</b>.</p>' +
      '<label class="check"><input type="radio" name="rfmode" value="order" checked> The <b>entire order</b> (' + money(avail) + ')</label><label class="check"><input type="radio" name="rfmode" value="items"> <b>Specific items</b>:</label>' +
      (o.lines || []).map(function (l, i) { var k = V2.refund.lineKey(l, i), isDone = done.indexOf(k) >= 0; return '<label class="check" style="display:flex;gap:8px;padding:4px 0 4px 22px' + (isDone ? ';opacity:.5' : '') + '"><input type="checkbox" name="rfitem" value="' + esc(k) + '"' + (isDone ? ' disabled' : '') + '> ' + esc(l.desc || 'Item ' + (i + 1)) + (l.hsl ? ' <span class="muted">' + esc(l.hsl) + '</span>' : '') + (isDone ? ' <span class="muted">(already refunded)</span>' : ' <b>' + money(V2.refund.itemsBack(o, [k], rx).cents) + '</b>'  ) + '</label>'; }).join('') +
      '<div class="row"><label style="flex:1">Reason (required)<input name="reason" required placeholder="why does this need a refund?"></label><button class="danger">📨 Send request to owner</button></div></form></details>';
    return h;
  }
  /* @card @money @refund */
  function payMidStore(p) { return String(p && p.cp && p.cp.store != null ? p.cp.store : (p && p.store != null ? p.store : store())); }
  /* @refund @money — the money of a refund */
  /* @money @refund @card @switch — money back to the ORIGINAL tender, one reversal in flight per payment, a card only through the hub */
  function refundMoneyGo(o, rp, amt, reason, emp, then) {
    if (refunding[rp.id]) { toast('↩ This refund is already going through — nothing was sent twice'); return; }
    var done = function (cp) { var ff = V2.refund.refundFactsAll(rp.method === 'cash' ? views().money.payments : [], rp, o, amt, reason, cp, store(), rp.method === 'cash' ? views().orders : null  );
      if (ff.every(function (x) { return rec(x.type, x.key, x.payload, emp.id); })) then(cp); };
    if (rp.method !== 'card') { done(null); return; }
    if (!(rp.cp && rp.cp.retref)) { toast('This card payment has no CardPointe reference — refund it in CardPointe, then record it', true); return; }
    refunding[rp.id] = true; cardBox('<h2>↩ Refunding…</h2><p>Sending ' + money(amt) + ' back to card ····' + esc(rp.cp.last4 || '') + '</p>');
    payHub('refund', { ref: rp.cp.retref, amount: amt, store: payMidStore(rp), idem: 'refund|' + rp.id + '|' + amt + '|' + (rp.refunded || 0), context: { orderId: o.id } }, emp).then(function (j) {
      delete refunding[rp.id]; cardBox('');
      if (j && j.off) { toast(j.error || 'Card refunds are switched off on the hub — nothing was refunded. Ask the owner to turn card payments back on.', true); return; }
      var r = (j && j.result) || {}; if (!j || j.netFail || r.status !== 'approved') { toast('❌ ' + (r.message || (j && j.error) || 'Refund failed — nothing is known to have moved; check the card events before retrying'), true); return; }
      done({ retref: r.ref || '' }); });
  }
  /* @money @refund @screen — the owner's refund form */
  function refundForm(o, rp, v) {
    v = v || views(); var rBack = V2.refund.orderBack(v.money.payments, rp, o.id, v.orders), rAvail = rBack.cents  , rate = taxRate(v, o.store), done = o.refundedLines || [], rx = { availCents: rAvail, roundCents: rBack.round, rate: rate };
    return '<details style="margin-top:8px"><summary class="plain">↩ Refund (owner) — back to the original ' + (rp.method === 'card' ? 'card ····' + esc((rp.cp && rp.cp.last4) || '????') : esc(rp.method)) + '</summary><form data-form="refund" data-id="' + esc(o.id) + '" style="margin-top:6px"><p class="muted" style="margin:0 0 6px">By <b>item</b> or the <b>whole order</b> — the amount is worked out from the ticket, never typed. Money returns to the original tender only. Max <b>' + money(rAvail) + '</b>.</p>' +
      '<label class="check"><input type="radio" name="rfmode" value="order" checked> The <b>entire order</b> (' + money(rAvail) + ')</label><label class="check"><input type="radio" name="rfmode" value="items"> <b>Specific items</b>:</label>' +
      (o.lines || []).map(function (l, i) { var k = V2.refund.lineKey(l, i), isDone = done.indexOf(k) >= 0; return '<label class="check" style="display:flex;gap:8px;padding:4px 0 4px 22px' + (isDone ? ';opacity:.5' : '') + '"><input type="checkbox" name="rfitem" value="' + esc(k) + '"' + (isDone ? ' disabled' : '') + '> ' + esc(l.desc || 'Item ' + (i + 1)) + (l.hsl ? ' <span class="muted">' + esc(l.hsl) + '</span>' : '') + (isDone ? ' <span class="muted">(already refunded)</span>' : ' <b>' + money(V2.refund.itemsBack(o, [k], rx).cents) + '</b>'  ) + '</label>'; }).join('') +
      '<div class="row"><label style="flex:1">Reason (required)<input name="reason" required placeholder="why does this need a refund? (required)"></label><button class="danger">↩ Refund (owner) ▶</button></div></form></details>';
  }
  /* @money @refund — the owner's refund priced again at the PIN */
  function pkRefundStillSo(oid, payId, first) {
    var v = views(), o = orderById(v, oid), rp = o ? refundPay(v, o) : null;
    if (!o || !rp || rp.id !== payId) { toast('Already done — nothing was refunded', true); return false; }
    var q = first.fact.payload, again = V2.pickup.directRefundPlan(o, { mode: q.mode, lineIds: q.lineIds, availCents: V2.refund.orderBack(v.money.payments, rp, o.id, v.orders).cents  , roundCents: V2.refund.orderBack(v.money.payments, rp, o.id, v.orders).round  , rate: taxRate(v, o.store), reason: q.reason, reqId: q.reqId   });
    if (again.refused) { toast(again.refused + ' — nothing was refunded', true); return false; }
    if (again.cents !== first.cents) { toast('The order changed: ' + money(again.cents) + ' now, not ' + money(first.cents) + '. Nothing was refunded — start again.', true); return false; }
    return true;
  }
  /* @money @refund — the payment a refund of this order goes back to */
  function refundPay(v, o) {
    return (v.money.payments || []).filter(function (p) { return !p.voided && V2.refund.payLeft(p, o.id) > 0   && (p.orderId === o.id || (p.alloc && p.alloc[o.id] > 0)); })
      .sort(function (a, b) { return (V2.refund.isRoundPay(a) - V2.refund.isRoundPay(b)) || (b.cents - a.cents); })[0] || null;
  }
  var chkArmed = null;
  var refunding = {};
