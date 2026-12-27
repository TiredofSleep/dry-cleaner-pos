/* @detail @price @order — detailing: warnings about a customer, redo at no charge, discounts, the ticket panel (src/app/24-detail-warnings.js) */
  /* @assemble @detail @screen */
  function attnShow() {
    var x = attnQ[0]; if (!x || document.getElementById(x.okId)) return; var fb = document.getElementById('formbox'); if (fb && fb.innerHTML) return;
    window.__v1modal('<div style="text-align:center"><div style="font-size:42px">⭐</div><h2 style="margin:.2em 0;color:#b5302a">SPECIAL ATTENTION</h2><p class="muted" style="margin:0 0 8px">' + esc(x.number) + ' · ' + esc(x.name) + ' — ' + esc(x.sub) + '</p><div style="background:#fff4e0;border:2px solid #e8a13a;border-radius:10px;padding:14px;margin:6px 0 14px;text-align:left;font-size:17px;line-height:1.5">' + x.list.map(function (t) { return '<b>' + esc(t) + '</b>'; }).join('<br>') + '</div><button class="go" style="font-size:18px;padding:12px 28px" id="' + esc(x.okId) + '">✓ Got it</button></div>');
    var ok = document.getElementById(x.okId); if (ok) ok.onclick = attnAck;
    try { var ae = document.activeElement; if (ae && ae.blur && ae !== document.body) ae.blur(); } catch (e) {}
  }
  /* @assemble @detail — ✓ Got it, by a click only */
  function attnAck() { var x = attnQ.shift(); window.closeModal(); if (x && x.ack) x.ack(); if (attnQ.length) { attnShow(); return; } var f = x && x.focus ? document.getElementById(x.focus) : null; if (f) { try { f.focus(); } catch (e) {} } }
  /* @assemble @detail @scan — refuses a scan or a save while a reminder waits */
  function attnHold() { if (!attnQ.length) return false; attnShow(); toast('⭐ Read the special-attention reminder first — tap ✓ Got it', true); return true; }
  /* @keyboard @scan */
  function attnKey(ev) { var x = attnQ[0]; if (!x || !document.getElementById(x.okId)) return; if (ev.key === 'Enter' || ev.key === 'F12' || ev.key === 'Escape' || ev.keyCode === 13 || ev.keyCode === 123) { ev.preventDefault(); ev.stopPropagation(); if (ev.stopImmediatePropagation) ev.stopImmediatePropagation(); } }
  window.addEventListener('keydown', attnKey, true);
  /* @assemble — the bag just made */
  function asmAttnPush(parent, p2, c, seen) { var left = p2 && p2.status !== 'split' ? garments(p2).length : 0;
    attnPush({ list: V2.prefs.attention(c, seen, 'bag'), number: parent.number, name: custName(c), sub: left ? 'a bag just closed · ' + left + ' piece(s) still coming' : 'bagged, ready to go out', okId: 'asmDoneOk', focus: 'asmscan' }); }
  /* @detail — before detailing starts, once per order per session */
  function detAttnGate(o, c) { if (!det || !o || detRemAck[det.orderId]) return; var id = det.orderId; detRemAck[id] = 1;
    if (!attnPush({ list: det.attn || [], number: o.number || 'new order', name: custName(c), sub: 'before you start detailing', okId: 'dtRemOk', ack: function () { if (det && det.orderId === id) { det.attnAck = true; render(); setTimeout(function () { if (det && det.orderId === id) { if (det.mode === 'order') dwKit().refocus(); else dwKit().focus(); } }, 0); } } })) det.attnAck = true; }
  /* @garment @detail — the shop's record of a tag */
  function garmentFor(v, hsl, notOrder) {
    var g = V2.garments.of(v.garments, hsl); if (g) return g;
    var best = null; v.orders.forEach(function (o) { if (o.id === notOrder) return; (o.lines || []).forEach(function (l) { if (l.hsl === hsl && l.priceId && (!best || (o.receivedAt || 0) > best.at)) best = { at: o.receivedAt || 0, g: V2.prefs.garmentOf(l, v.pricebook, o.custId) }; }); });
    return best ? best.g : null;
  }
  /* @detail @price — the setup-fee kit on the open Detail order */
  function sfKit(v) { var o = detOrder(v); return V2.setupfee.kitFor(v, { orderId: det ? det.orderId : null, number: (o && o.number) || '', custId: o && o.custId, draft: det ? det.draft.lines : [] }); }
  /* @detail @price @archive */
  function hslFeeElsewhere(hsl) { var p = sfKit(withAll(views())).paid(hsl, det.piece); return p ? (p.on || 'an earlier ticket') : null; }
  /* @detail @price @garment — has this tag been on another ticket, or already paid its one-time HSL setup fee? A returning garment loses the fee and cannot be charged it again */
  function tagSeenBefore(hsl, piece) { try { var v0 = views(); return !!(sfKit(v0).paid(hsl, piece) || sfKit(withAll(v0)).paid(hsl, piece)); }      catch (e) { toast('Could not check the tag\'s earlier visits: ' + e.message, true); return false; } }
  /* @detail @screen @customer — the Detail tab */
  function renderDetail() {
    var v = views();
    if (!det) { renderDetailList(v); return; }
    var o = detOrder(v); if (!o) { det = null; renderDetailList(v); return; }
    if (det.look && !det.fresh && JSON.stringify([det.draft.lines, det.draft.orderUpcharges]) === det.open && resvHeldBy()) { var gp = det.mode === 'piece' && det.cardView === det.piece ? det.piece : null, gl = gp != null ? det.draft.lines[gp] : null; det = null; if (op && op.tab === tab) op.tab = 'customers'; tab = 'customers'; pick.cust = o.custId; pick.order = o.id; pick.card = gl ? { order: o.id, line: gl.lineId || null, i: gp, hsl: gl.hsl || '' } : null; renderCustomers(); return; }
    if (!v.pricebook.items.length) { main('<div class="card"><h2 class="warn">The price book has not reached this tablet yet</h2><p>It arrives with the next sync. Nothing is lost; come back in a minute.</p><button class="plain" data-act="det-close">Back</button></div>'); return; }
    if (det.mode === 'pick') renderPicker(v, o); else if (det.mode === 'piece') renderPiece(v, o); else renderDetailOrder(v, o);
  }
  /* @detail @screen — this store's orders waiting to be detailed, detailed but not ready, and in progress to re-detail */
  function renderDetailList(v) {
    var st = store(), open = v.orders.filter(function (o) { return !o.voided && o.store === st && (o.status === 'received' || o.status === 'detailed'); })
      .sort(function (a, b) { return (a.receivedAt || 0) - (b.receivedAt || 0); });
    var cust = {}; v.customers.forEach(function (c) { cust[c.id] = c; });
    var row = function (o) { return '<div class="item" data-act="det-open" data-id="' + esc(o.id) + '"><span><b class="num">' + esc(o.number) + '</b> <span class="pill ' + o.status + '">' + esc(statusWord(o)) + '</span> ' + esc(custName(cust[o.custId])) + ' <span class="muted">' + (o.kind === 'washfold' ? esc(V2.pricing.wfQty(o, 'pc')) : o.pieces + ' pc') + (o.promise ? ' · promised ' + esc(V2.usdates.usDay(o.promise)) : '') + '</span></span><span class="num">' + (o.total ? money(o.total) : '') + '</span></div>'; };
    var todo = open.filter(function (o) { return o.status === 'received'; }), done = open.filter(function (o) { return o.status === 'detailed'; }).slice(-30).reverse();
    var redo = v.orders.filter(function (o) { return o.store === st && o.status === 'inprocess' && V2.detailedit.canEdit(o); }).sort(function (a, b) { return (b.receivedAt || 0) - (a.receivedAt || 0); }).slice(0, 30);
    main(intakeDetailPick(v) + '<div class="card"><h2>To detail at ' + esc(storeName(st)) + '</h2>' + (todo.length ? '<div class="list">' + todo.map(row).join('') + '</div>' : '<p class="muted">Nothing is waiting to be detailed here.</p>') + '</div>' +
      (done.length ? '<div class="card"><h2>Detailed, not ready yet</h2><div class="list">' + done.map(row).join('') + '</div></div>' : '') +
      (redo.length ? '<div class="card"><h2>✏️ Orders in progress — re-detail</h2><div class="list">' + redo.map(row).join('') + '</div></div>' : ''));
    intakeDetailPickWire();
  }
  /* @detail @price @render — an upcharge chip's words */
  function upLabel(u, applied) {
    if (u.basis === 'stack') return esc(u.name) + ' +' + money(u.cents) + (applied ? ' ×' + (applied.qty || 1) : ' (×' + (u.maxStack || 4) + ' max)');
    if (u.basis === 'manual') return esc(u.name) + ' ✎' + (applied ? ' ' + money(applied.cents) : '');
    if (u.basis === 'percent') return esc(u.name) + ' ' + u.percent + '%';
    return esc(u.name) + (u.cents ? ' ' + money(u.cents) : '');
  }
  /* @detail @price @render — the amount-and-reason box for a charge that asks its price */
  function pendingForm(u) {
    var p = det.pending, isOrder = p.kind === 'order';
    return '<div class="note" style="margin-top:10px"><b>' + esc(u.name) + '</b> — ' + (isOrder ? 'a charge on the whole order' : 'a charge on this piece') + ' that prints on the ticket.' +
      '<div class="row" style="margin-top:8px">' + (isOrder ? '<label>In<select data-dm="unit"><option value="$"' + (p.unit !== '%' ? ' selected' : '') + '>$ dollars</option><option value="%"' + (p.unit === '%' ? ' selected' : '') + '>% of the pieces</option></select></label>' : '') +
      '<label>Amount<input data-dm="amount" inputmode="decimal" autocomplete="off" value="' + esc(p.amount || '') + '" style="width:120px" placeholder="0.00"></label>' +
      '<label style="flex:1">Reason (prints on the ticket)<input data-dm="reason" autocomplete="off" value="' + esc(p.reason || '') + '" placeholder="e.g. hem · oversized"></label>' +
      '<button class="go" data-act="det-pend-ok">Add charge</button><button class="plain" data-act="det-pend-cancel">Cancel</button></div>' +
      (isOrder ? '<p class="muted" style="margin:8px 0 0;font-size:13px">This adds a charge. A discount has its own card below — it needs the owner.</p>' : '') + '</div>';
  }
  /* @detail @price — the discounts the order holds now in its facts, never a draft's */
  function discountsNow(o) { return V2.pricing.draftFromOrder(o).orderUpcharges.filter(isDisc); }
  /* @detail @price @owner */
  function redoAllFresh(emp, why) {
    var fr = det && det.fresh; if (!fr) return;
    var who = { reason: String(why || 'Redo').slice(0, 200), by: String(emp.name || '—').slice(0, 80), byId: emp.id };
    det.redoAsk = null;
    if (V2.staff.isOwner(emp)) { fr.redoAll = who; delete fr.redoReq; V2.detailedit.redoAllApply(det.draft, who); detKeep(); toast('🔁 Redo — every piece on this ticket is no charge — ' + who.by + '. It is recorded on the ticket when you save it'); render(); return; }
    fr.redoReq = who; detKeep(); toast('🔁 Redo request — it goes to the owner when you save this ticket'); render();
  }
  /* @detail @render @owner */
  function redoAllChip(o) { var r = o.redoReq; if (r && r.status === 'pending') return ' <span class="warn">🔁 A Redo (no charge) asked by ' + esc(r.by) + ' is waiting on the owner</span>'; return '<button class="chip' + (det.redoAsk === o.id ? ' on' : '') + '" data-act="det-redoall" data-id="' + esc(o.id) + '">🔁 Redo — no charge</button>'; }
  /* @detail @render @owner */
  function redoAllAsk(o) { if (det.redoAsk !== o.id) return ''; return '<div class="card note" style="margin-top:8px"><b>🔁 Redo — the whole order, no charge</b><p class="muted" style="margin:4px 0 8px">Every piece on ' + esc(o.number) + ' and every order charge (Rush, decontamination, a manual charge, a discount) comes off — the ticket is $0.00. The owner’s PIN does it now; anyone else’s sends the owner a request, approved from any station.</p>' +
    '<div class="row" style="gap:8px;align-items:flex-end"><label style="flex:1">Why? (the owner sees it)<input id="det-redowhy" autocomplete="off" maxlength="200" placeholder="e.g. the spot came back · pressed wrong"></label><button class="go" data-act="det-redoall-go" data-id="' + esc(o.id) + '">🔁 Make it a Redo</button><button class="plain" data-act="det-redoall-x">Cancel</button></div></div>'; }
  /* @detail @render @owner */
  function redoAllLine(o) { var ra = o.redoAll; return '<span class="good">🔁 Redo — the whole order is no charge · approved by ' + esc(ra.by || 'the owner') + (ra.askedBy ? ' (asked by ' + esc(ra.askedBy) + ')' : '') + (ra.reason ? ' · ' + esc(ra.reason) : '') + '</span> <button class="plain" data-act="det-redoall-off" data-id="' + esc(o.id) + '">↩ Charge it again</button>'; }
  /* @detail @price */
  function syncRedoAll(draft, o) { if (!o || !o.redoAll) return; V2.detailedit.redoAllApply(draft, o.redoAll); if (det && det.draft === draft) det.base = V2.detailedit.baseRepriced(det.base, o);   }
  /* @detail @price — puts the order's recorded discounts on the draft, so a detail kept on the tablet never saves over an approved discount */
  function syncDiscounts(draft, o) { draft.orderUpcharges = draft.orderUpcharges.filter(function (u) { return !isDisc(u); }).concat(discountsNow(o)); }
  /* @detail @price @owner — the Discount card */
  function discountCard(o) {
    var r = o.discountReq, waiting = r && r.status === 'pending';
    return '<div class="card"><h2>Discount</h2>' + (waiting ? '<p class="warn" style="margin:0 0 10px">A discount request (' + esc(V2.discountvoid.discountLabel(r, dollars)) + ', asked by ' + esc(r.by) + ') is waiting on the owner.</p>' : '') +
      '<div class="row"><label>Amount<input id="disc-amt" inputmode="decimal" autocomplete="off" placeholder="0.00" style="width:110px"></label><label>In<select id="disc-unit"><option value="$">$ off</option><option value="%">% off the pieces</option></select></label>' +
      '<label style="flex:1">Reason (prints on the ticket)<input id="disc-why" autocomplete="off" placeholder="e.g. loyalty · price match"></label><button class="go" data-act="det-disc">Give a discount</button></div>' +
      '<p class="muted" style="margin:8px 0 0;font-size:13px">The owner\'s PIN applies it now. Anyone else: your PIN sends the owner a request, approved from any station. Never more than the order.</p></div>';
  }
  /* @detail @price */
  function altBox(o) {
    if (!o.alterations) return ''; var ac = V2.detailextras.alterationsCents(det.draft);
    return '<div class="card note"><b>✂ Alterations order</b> — enter the price for the alteration work:<div class="row" style="margin-top:6px;align-items:center;gap:8px"><b style="font-size:18px">$</b>' +
      '<input id="altprice" type="number" min="0" max="1000" step="0.25" value="' + (ac ? (ac / 100).toFixed(2) : '') + '" placeholder="0.00" style="width:120px;font-size:16px"><button class="go" data-act="det-alt">Save price</button>' +
      (ac > 0 ? '<span class="pill">set ' + money(ac) + '</span>' : '') + '</div><p class="muted" style="margin:4px 0 0">Shows on the ticket &amp; the Alterations report. Kept with the detail — Save the detail to record it.</p>' +
      '<div class="row" style="margin-top:6px"><button class="plain" data-act="det-alt-off">✕ Not alterations — take the mark off</button></div></div>';
  }
  /* @detail @order @render */
  function detOrderPanel(v, o) {
    var st = o.voided ? 'voided' : o.status, sp = spotPieces(o).length;
    return '<div class="card ov det-ov" style="margin-top:12px"><div class="ov-head"><div><h3 style="margin:0 0 4px">🧾 ' + esc(o.number) + ' — the order</h3>' +
      (o.where ? '<div class="muted">📍 ' + esc(o.where) + (o.whereNote ? ' — ' + esc(o.whereNote) : '') + '</div>' : '') +
      (sp ? '<div class="warn">🧴 ' + sp + ' piece' + (sp === 1 ? '' : 's') + ' at spotting — back when scanned onto a bay at Assembly</div>' : '') + ovStoreHtml(o, v, false) +
      '</div><div class="ov-right"><span class="pill ' + st + '">' + esc(statusWord(o)) + '</span><div class="ov-total num">' + money(o.total || 0) + '</div><div class="muted" style="font-size:12px">' + esc(ovPayTxt(o, v)) + '</div></div></div>' +
      ovStagesHtml(o) + ovDoorsHtml(o, v) + orderBlock(o, v, true) + ovHistoryHtml(o, v) + '</div>';
  }
  /* @detail @order — the order's doors that move its pieces or its stage */
  function detDoorMoves(act, form) { return form ? ['ticketfix', 'splitoff', 'movestore', 'unasm', 'btp', 'ready', 'void'].indexOf(form) >= 0 : ['ov-alter', 'ov-altback', 'ov-markready', 'ov-inhands', 'ov-unrack', 'ov-cust-to'].indexOf(act) >= 0; }
  /* @detail @order */
  function detDoorWait() { var un = function (d) { return JSON.stringify([(d[0] || []).filter(function (l) { return !(l && l.wfLbs === 0 && !l.wfLoad); }), d[1]]); };
    if (tab !== 'detail' || !det || det.fresh || un([det.draft.lines, det.draft.orderUpcharges]) === un(JSON.parse(det.open || '[[],[]]'))) return false;
    toast('💾 Save the pieces first (Done detailing ▶), or tap Discard my changes — then try that again', true); return true; }
  /* @detail @nav */
  function detLeaveTo(t) { if (det && !detSaveOnLeave()) return false; if (det) { intakeDraftLeave(); detKeep(); det = null; } if (op && op.tab === tab) op.tab = t; tab = t; return true; }
  /* @detail @order */
  function detFollow(v, o) {
    if (!det || det.fresh || det.orderId !== o.id || JSON.stringify([det.draft.lines, det.draft.orderUpcharges]) !== det.open || V2.detailedit.draftBase(o) === det.base) return;
    det.draft = V2.detailedit.garmentDraft(draftFromOrder(o), o, v.garments); detCarryRush(v, o); det.open = JSON.stringify([det.draft.lines, det.draft.orderUpcharges]); det.base = V2.detailedit.draftBase(o);
  }
  /* @detail @price */
  function detCarryRush(v, o) {
    var c0 = v.customers.filter(function (x) { return x.id === o.custId; })[0];
    if (o.status !== 'received' || !o.rush || (o.adjustments || []).length || (c0 && c0.noRushCharge) || det.draft.orderUpcharges.some(function (u) { return u.name === 'Rush'; })) return;
    var ru = (v.pricebook.upcharges || []).filter(function (u) { return u.level === 'order' && u.name === 'Rush' && !u.retired; })[0];
    if (ru) { var tr = V2.pricing.toggleOrderCharge(det.draft.orderUpcharges, ru, { book: v.pricebook }); if (tr.orderUpcharges) det.draft.orderUpcharges = tr.orderUpcharges; }
  }
  /* @detail — a draft as text for comparing */
  function detSame(a, b) { var t = function (s) { var x = null; try { x = typeof s === 'string' ? JSON.parse(s) : s; } catch (e) { return String(s); } if (!Array.isArray(x)) return String(s);
    return JSON.stringify([x[0], (x[1] || []).map(function (u) { var o = {}; Object.keys(u || {}).sort().forEach(function (k) { if (!(k === 'reason' && u.reason === u.name)) o[k] = u[k]; }); return o; })]); };
    return t(a) === t(b); }
  /* @detail @order @render */
  function detFlagHtml(o, l) {
    var ti = -1; if (det && !det.fresh && !o.voided && l && l.lineId) (o.lines || []).forEach(function (x, k) { if (x && x.lineId === l.lineId) ti = k; });
    var t = ti >= 0 ? o.lines[ti] : null, at = o.id + ':' + ti; if (!t) return ['', ''];
    return [t.issue ? '<br><span class="bad">⚠️ ' + esc(t.issue.note || t.issue) + '</span>' + (t.issue.by ? ' <span class="muted">— flagged by ' + esc(t.issue.by) + '</span>' : '') + ' <button class="plain" data-act="ov-flagclear" data-id="' + esc(o.id) + '" data-i="' + ti + '">✓ Clear</button>' : ovFlag !== at ? ' <button class="plain" data-act="ov-flag" data-id="' + esc(o.id) + '" data-i="' + ti + '">⚠️ Flag</button>' : '',
      ovFlag === at ? '<form data-form="pieceflag" data-id="' + esc(o.id) + '" data-i="' + ti + '" class="row" style="margin-top:6px"><label style="flex:1">What\'s the issue on Piece ' + (ti + 1) + '? <span class="muted">(any employee can add this — a manager clears it)</span><input name="note" required autocomplete="off" placeholder="e.g. Customer says the button was already broken at drop-off"></label><button class="danger">⚠️ Flag this piece</button><button type="button" class="plain" data-act="ov-flag" data-id="" data-i="">Cancel</button></form>' : ''];
  }
  /* @detail @order */
  function detIssueFollow(oid, lid) {
    if (!det || det.fresh || det.orderId !== oid || !lid) return; var o = orderById(views(), oid), t = o ? (o.lines || []).filter(function (x) { return x.lineId === lid; })[0] : null; if (!t) return;
    var was = null; try { was = JSON.parse(det.open || 'null'); } catch (e) { was = null; } var at = function (lines) { return (lines || []).filter(function (l) { return l && l.lineId === lid; })[0] || null; };
    var put = function (l) { if (t.issue) l.issue = JSON.parse(JSON.stringify(t.issue)); else delete l.issue; }, wl = was && at(was[0]), dl = at(det.draft.lines);
    if (dl && JSON.stringify(dl.issue || null) === JSON.stringify((wl && wl.issue) || null)) put(dl); if (wl) { put(wl); det.open = JSON.stringify(was); } detKeep();
  }
  /* @detail @garment @render — the piece form's issue box */
  function detIssueBox(o, l, wiz) {
    if (det.fresh || !V2.detailedit.priceSet(o)) return '<div class="row" style="margin-top:12px"><label style="flex:1">Flag an issue on this piece (the presser and the assembler see it)<input data-dp="issue" autocomplete="off" value="' + esc((l.issue && l.issue.note) || '') + '" placeholder="e.g. tear at the hem, missing button"></label>' + (!wiz && l.issue ? '<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-dp="issueDone"' + (l.issue.done ? ' checked' : '') + '> resolved</label>' : '') + '</div>';
    var ti = -1; (o.lines || []).forEach(function (x, k) { if (x && l.lineId && x.lineId === l.lineId) ti = k; }); var t = ti >= 0 ? o.lines[ti] : null;
    return '<div class="row" style="margin-top:12px;align-items:center;gap:8px;flex-wrap:wrap">' + (t && t.issue ? '<span class="bad">⚠️ ' + esc(t.issue.note || t.issue) + '</span>' + (t.issue.by ? ' <span class="muted">— flagged by ' + esc(t.issue.by) + '</span>' : '') + ' <button class="plain" data-act="ov-flagclear" data-id="' + esc(o.id) + '" data-i="' + ti + '">✓ Clear</button>'
      : '<span class="muted">🔒 ' + esc(o.number) + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ': an issue on this piece is flagged on the order, under your name — a manager clears it.</span>' + (t ? ' <button class="plain" data-act="det-flag" data-id="' + esc(o.id) + '" data-i="' + ti + '">⚠️ Flag this piece</button>' : '')) + '</div>';
  }
