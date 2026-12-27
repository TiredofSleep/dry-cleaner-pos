/* @detail @screen @price — detailing: the screen of one ticket and of one piece (src/app/25-detail-screen.js) */
  /* @detail @screen — the order on Detail */
  function renderDetailOrder(v, o) {
    detFollow(v, o);
    syncDiscounts(det.draft, o); if (typeof syncRedoAll === 'function') syncRedoAll(det.draft, o);
    var rate = taxRate(v, o.store), book = v.pricebook, lines = det.draft.lines;
    var pr = (rate != null && !det.draft.comp && V2.pricing.wasCut(o)) ? V2.pricing.repriceKeep(o, det.draft, rate).priced : V2.pricing.priceOrder(det.draft, rate == null ? 0 : rate);
    var c = v.customers.filter(function (x) { return x.id === o.custId; })[0];
    var wfAt = o.kind === 'washfold' ? detWfIdx(v, o) : -1;
    var setP = !det.fresh && V2.detailedit.priceSet(o);
    var setC = {}; if (setP) (o.lines || []).forEach(function (x) { if (x.lineId) setC[x.lineId] = x.cents; });
    var rows = lines.map(function (l, i) {
      var fl = detFlagHtml(o, l);
      if (wfAt >= 0 && wfIsLine(v, o)(l)) return '<div class="list-item det-pc"' + (setP ? '' : ' data-act="det-wffocus" data-i="' + i + '" title="Tap to weigh the bag"') + '><div style="flex:1"><span class="chip">🧺 W&amp;F — no seal</span> <b>' + esc(V2.pricing.wfQty({ kind: 'washfold', lines: [l] })) + '</b>' + (l.wfLbs > 0 || l.wfLoad ? ' · <b class="num">' + money(setP && l.lineId && setC[l.lineId] != null ? setC[l.lineId] : pr.lineCents[i]) + '</b>' : '') + (l.wfNote ? '<br><span class="muted">' + esc(l.wfNote) + '</span>' : '') + fl[0] + '</div>' +
        (setP ? '' : '<div style="white-space:nowrap"><button class="go" data-act="det-wffocus" data-i="' + i + '">Weigh ▶</button> <button class="danger" data-act="det-remove" data-i="' + i + '">Remove</button></div>') + '</div>' + fl[1];
      var ups = (l.upcharges || []).map(function (u) { return '<span class="chip up">' + esc(u.name) + (u.qty ? ' ×' + u.qty : '') + ' ' + money(l.redo === true ? 0 : u.cents) + '</span>'; }).join('');
      var tag = (l.hsl ? '<span class="chip">🏷️ ' + esc(l.hsl) + '</span>' : '<span class="chip">📦 no-tag</span>') + (l.redo === true ? ' <span class="chip on det-redo-chip" title="' + esc(l.redoWhy || 'Redo') + '">🔁 REDO — no charge</span>' : '');
      var about = [esc(l.brand || ''), esc(l.color || ''), esc(l.pattern || '')].filter(Boolean).join(' · ') + (l.redo === true && l.redoWhy ? (l.brand || l.color || l.pattern ? ' · ' : '') + '🔁 ' + esc(l.redoWhy) : '');
      var svc = l.service || ((l.priceId && V2.pricebook.item(book, l.priceId)) || {}).service || '';
      return '<div class="list-item det-pc" data-act="' + (l.priceId ? 'det-card' : 'det-edit') + '" data-i="' + i + '" title="Tap to see this garment\'s card"><div style="flex:1"><b>Piece ' + (i + 1) + '</b> ' + tag + (spotChip(o, l) || (l.toSpot ? ' <span class="pill inprocess">🧴 to spotting when saved</span>' : '')) + (det.fresh || (l.toSpot && !spotChip(o, l)) ? '' : spotBtn(o, l, i)) + ' <b>' + esc(pieceTitle(l, book)) + '</b>' + (svc ? ' <span class="muted">' + esc(svc) + '</span>' : '')     + ' · <b class="num">' + money(setP && l.lineId && setC[l.lineId] != null ? setC[l.lineId] : pr.lineCents[i]) + '</b>' + (about ? '<br><span class="muted">' + about + '</span>' : '') + (l.note ? '<br>📝 ' + esc(l.note) : '')   + (ups ? '<br>' + ups : '') + fl[0] + '</div>' +
        '<div style="white-space:nowrap"><button class="go" data-act="det-edit" data-i="' + i + '">Edit ▶</button>' + (setP ? '' : ' <button class="danger" data-act="det-remove" data-i="' + i + '">Remove</button>') + '</div></div>' + fl[1];
    }).reverse().join('');
    var offered = V2.pricing.offeredForOrder(book);
    var chips = offered.map(function (u) { var on = det.draft.orderUpcharges.some(function (x) { return V2.pricing.orderUpSame(x, u, book); });     return '<button class="chip' + (on ? ' on' : '') + '" data-act="det-oc" data-up="' + esc(u.upId) + '">' + upLabel(u) + '</button>'; }).join('');
    var applied = det.draft.orderUpcharges.map(function (u, i) { return '<tr><td>' + esc(u.name) + (u.basis === 'percent' ? ' <span class="muted">' + u.percent + '% of the pieces</span>' : '') + (u.reason && u.reason !== u.name ? ' <span class="muted">· ' + esc(u.reason) + '</span>' : '') + '</td><td class="num">' + money(pr.adjCents[i]) + '</td><td>' + (setP && !isDisc(u) ? '<span class="muted">🔒 set</span>' : '<button class="plain" data-act="det-oc-del" data-i="' + i + '">Remove</button>') + '</td></tr>'; }).join('');
    var pendUp = det.pending && det.pending.kind === 'order' ? book.upcharges.filter(function (u) { return u.upId === det.pending.upId; })[0] : null;
    var piecesSub = pr.lineCents.reduce(function (a, b) { return a + b; }, 0), chargeSub = pr.adjCents.reduce(function (a, b) { return a + b; }, 0);
    var rems = (o.reminders || []).map(function (r) { return tfixRem(o, r, ''); }).join('') +
      (det.newRem || []).map(function (t, ti) { return '<div class="item"><span>' + esc(t) + ' <span class="muted">(saved with the detail)</span></span><button type="button" class="plain" data-act="tf-rem-new" data-i="' + ti + '" title="Take this reminder off before it is saved">✕</button></div>'; }).join('');
    main(detStaffNotes(v, o) + detTally(o) + '<div class="row between det-bar"><button class="plain" data-act="det-close">← Back (your work is kept)</button><h2 style="margin:0">👕 Detail · <span class="num">' + esc(o.number || 'new order') + '</span></h2><span class="det-bar-pad"></span></div>' +
      (setP ? '<div class="card note det-set"><b>🔒 ' + esc(o.number) + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ' — its total ' + money(o.total || 0) + ' is set.</b> ' + (o.status === 'ready' ? 'A change to a piece goes on that garment’s card for its next visit; if it moves the price, 💾 Save asks whether this ticket is re-priced too. A fixed description, brand, color or pattern goes on this ticket and its printed invoice as well.' : 'A change to a piece here goes on that garment’s card for its next visit; this ticket’s price does not change.') + '</div>' : '') +    
      '<div class="card det-v1"><div class="row between"><h2 style="margin:0">' + custNameLink(c) + '</h2><span class="muted">' + (o.kind === 'washfold' ? '🧺 Wash &amp; Fold' : o.pieces + ' taken in') + (o.promise ? ' · promised ' + esc(V2.usdates.usDay(o.promise)) : '') + ' · ' + esc(storeName(o.store)) + ' tax ' + pct(rate) + '</span></div>' + custPrefsLine(c) +    
      intakeDraftNote() + detIntakeNote(o) + '<div class="v1rep">' + (det.fresh ? draftPromKit(det.fresh).box(o) : promKit(v).box(o)) + '</div>' + altBox(o) +
      (setP && wfAt < 0 ? '<p class="muted det-setnote">🔒 No piece goes on or comes off a ' + (o.status === 'pickedup' ? 'picked-up' : 'Ready') + ' ticket here. A new garment: <b>🆕 New separate order</b>. To change this ticket itself, un-rack it first (its order screen → Un-rack).</p>' : '') +
      (wfAt >= 0 ? detWfBox(v, o, wfAt) : detScanBox(v, o)) +    
      (rows || '<p class="muted">No pieces yet.</p>') +
      '<div class="row" style="margin-top:10px;gap:8px;flex-wrap:wrap">' + (setP ? '' : '<button class="plain" data-act="det-add">➕ Add a piece</button><button class="plain" data-act="det-bulk">📦 Bulk add — no tags</button>') + '<button class="plain" data-act="in-detnew" data-id="' + esc(o.custId) + '">🆕 New separate order</button>' +
      (!setP && o.pieces === 0 && o.kind !== 'washfold' && !lines.some(function (l) { return l.priceId || l.hsl; }) ? '<button class="plain" data-act="det-bagwf">🧺 Whole bag is Wash &amp; Fold</button>' : '') + '</div>' +
      '<div class="det-sec"><b>Reminders on this order</b>' + (rems ? '<div class="list">' + rems + '</div>' : '<p class="muted" style="margin:4px 0 0">None — the presser and the assembler see anything you add here.</p>') +
      '<div class="row" style="margin-top:8px"><label style="flex:1">Add a reminder<input id="det-rem" autocomplete="off" placeholder="e.g. check the third button"></label><button class="plain" data-act="det-rem-add">Add</button></div></div>' +
      '<div class="det-sec"><b>Whole-order upcharges</b><div class="chips" style="margin-top:6px">' + (setP ? '<span class="muted">🔒 The total is set — no charge goes on from here.</span>' : o.redoAll && typeof redoAllLine === 'function' ? redoAllLine(o) : (chips || '<span class="muted">None in the price book.</span>') + (typeof redoAllChip === 'function' ? redoAllChip(o) : '')) + '</div>' + (setP || o.redoAll || typeof redoAllAsk !== 'function' ? '' : redoAllAsk(o)) +
      (pendUp ? pendingForm(pendUp) : '') + (applied ? '<table style="margin-top:10px"><tbody>' + applied + '</tbody></table>' : '') + '</div>' + (o.status === 'pickedup' || o.redoAll ? '' : discountCard(o)) +    
      (setP ? '<div class="det-tot">🔒 <span class="det-grand">Total <b class="num">' + money(o.total || 0) + '</b></span> — set ' + (o.status === 'pickedup' ? 'when it was picked up' : 'when it was racked') + '; it does not change here</div>' :
      '<div class="det-tot">' + (wfAt >= 0 && !V2.pricing.wfPieces({ lines: lines }) ? 'Wash &amp; Fold' : 'Pieces') + ' <b class="num">' + money(piecesSub) + '</b>' + (det.draft.orderUpcharges.length ? ' · Order charges <b class="num">' + money(chargeSub) + '</b>' : '') + ' · Tax ' + pct(rate) + ' <b class="num">' + money(pr.taxCents) + '</b> · <span class="det-grand">Total <b class="num">' + money(pr.totalCents) + '</b></span></div>') +
      (rate == null ? '<p class="bad">The price book has no sales tax for ' + esc(storeName(o.store)) + ', so this cannot be priced yet.</p>' : '') +
      '<div class="row" style="margin-top:16px;justify-content:space-between"><button class="plain" data-act="det-discard">Discard my changes</button><button class="go det-done" data-act="det-save"' + (!V2.detailedit.hasContent(det.draft, o) || rate == null ? ' disabled' : '') + '>' + (setP ? (o.status === 'ready' ? '💾 Save ▶' : '💾 Save to the garment card ▶') : 'Done detailing · ' + money(pr.totalCents) + ' ▶') + '</button></div></div>' + (det.fresh ? '' : detOrderPanel(v, o)));    
    if (wfAt >= 0) detWfFocus(det.orderId); else
    dwKit().refocus();
  }
  /* @detail @screen — what is the piece? the tag first, or the price book */
  function renderPicker(v, o) {
    dwKit().open(det.piece);
    var l0 = det.draft.lines[det.piece];
    var wfOrder = o.kind === 'washfold';
    if (!wfOrder && !l0 && det.piece === det.draft.lines.length && dwKit().wizard() && dwKit().step() === 0) { renderPieceStep(v, o, { desc: '', baseCents: 0, upcharges: [] }, null); return; }
    if (!wfOrder && dwKit().wizard() && l0 && !wfIsLine(v, o)(l0) && !l0.noTag && !V2.pricing.validHsl(String(l0.hsl || '').trim()) && dwKit().step() === 0) { renderPieceStep(v, o, l0, null); return; }
    var book = v.pricebook, q = det.q.trim().toLowerCase();
    var live = book.items.filter(function (i) { return !i.retired; });
    var services = []; live.forEach(function (i) { if (services.indexOf(i.service) < 0) services.push(i.service); }); services = V2.pricing.serviceOrder(services);
    var chips = '<button class="chip' + (!det.sv ? ' on' : '') + '" data-act="det-sv" data-sv="">All</button>' + services.map(function (s) { return '<button class="chip' + (det.sv === s ? ' on' : '') + '" data-act="det-sv" data-sv="' + esc(s) + '">' + esc(s) + '</button>'; }).join('');
    var groups = services.filter(function (s) { return !det.sv || det.sv === s; }).map(function (s) {
      var its = live.filter(function (i) { return i.service === s && (!q || (i.name + ' ' + (i.cat || '')).toLowerCase().indexOf(q) >= 0); });
      if (!its.length) return '';
      return '<div class="group">' + esc(s) + '</div><div class="picks">' + its.map(function (i) { return '<button class="pick" data-act="det-item" data-id="' + esc(i.itemId) + '"><span>' + (i.warn ? '⚠ ' : '') + esc(i.name) + '</span><span class="num">' + (i.askPrice ? '📝 you price it' : money(i.cents)) + (V2.pricing.isWashFold(i) ? '/lb' : '') + '</span></button>'; }).join('') + '</div>';
    }).join('');
    var n = det.piece + 1, cK = v.customers.filter(function (x) { return x.id === o.custId; })[0];
    var lc = det.draft.lines[det.piece], sg = lc && lc.recalled && !lc.priceId ? V2.pricetools.suggestItem(book, lc.desc || '') : null;
    var sgCard = sg ? '<div class="card note" style="margin-top:10px">🏷️ This tag was last here as <b>' + esc(sg.name) + '</b> ' + money(sg.cents) + '<div class="row" style="gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap"><button class="go" data-act="det-item" data-id="' + esc(sg.itemId) + '">✓ Use ' + esc(sg.name) + '</button><span class="muted">or pick a different one below</span></div></div>' : '';
    main(intakeDraftNote() + detStaffNotes(v, o) + detTally(o) + prefBanner(cK) + detNoteCard(o) + '<div class="card"><div class="row between"><h2 style="margin:0">Piece ' + n + (o.pieces ? ' of ' + Math.max(o.pieces, det.draft.lines.length, n) : '') + ' — what is it?</h2><button class="plain" data-act="det-back">' + (det.draft.lines[det.piece] ? 'Back to the piece' : 'Back to the order') + '</button></div>' +
      '<div class="row" style="margin-top:10px"><label>Scan the tag first — a garment we know fills itself in<input id="det-tag" inputmode="numeric" maxlength="8" autocomplete="off" value="' + esc((det.draft.lines[det.piece] || {}).hsl || '') + '" placeholder="8 digits" style="width:150px"></label><label style="flex:1">Search the price book<input id="detq" value="' + esc(det.q) + '" autocomplete="off" placeholder="blouse, comforter, pants…"></label></div>' +
      sgCard + '<div class="chips" style="margin-top:10px">' + chips + '</div>' + (groups || '<p class="muted" style="margin-top:12px">Nothing in the price book matches.</p>') + '</div>');
  }
  /* @detail @garment — the photo of this garment from an earlier visit, beside its tag */
  function detGarmentThumb(l) { var h = String((l && l.hsl) || '').trim(); if (!V2.pricing.validHsl(h)) return ''; try { return intakeKit().garmentPhotoThumb(h, 52); } catch (e) { return ''; } }
  /* @detail @price @render */
  function detRedoBox(o, l) { return V2.detailedit.redoBox(l, !det.fresh && V2.detailedit.priceSet(o)); }
  /* @detail @price @permission */
  function detRedoMe(v) { var e = op && op.tab === tab && v && v.staff ? V2.employees.emp(v.staff, op.empId) : null; return e && e.active !== false && V2.staff.can(e, V2.detailedit.REDO_NEEDS, v.staff.rolePerms) ? e : null; }
  /* @detail @price @render — on a price-set ticket's piece form, the price it carries on the ticket and, when the form prices it otherwise, what Save does with that */
  function detLockLine(o, l, priceNow) { if (det.fresh || !V2.detailedit.priceSet(o)) return ''; var t = (o.lines || []).filter(function (x) { return x.lineId && x.lineId === l.lineId; })[0]; if (!t) return '';
    return '<p class="muted det-lock" style="margin:4px 0 0">🔒 ' + money(t.cents) + ' on ' + esc(o.number) + (priceNow === t.cents ? '' : o.status === 'ready' ? ' — the price above goes on it only if 💾 Save is told “this ticket too”' : ' — the price above is for its next visit') + '</p>'; }
  /* @detail @input @render */
  function detPieceNote(o, l) { return !det.fresh && o.status === 'pickedup' ? (l.note ? '<p style="margin:8px 0 0">📝 ' + esc(l.note) + '</p>' : '') : '<label style="display:block;margin-top:10px">Note on this piece <span class="muted">(staff see it at Detail and Assemble; it does not print)</span><input data-dp="note" autocomplete="off" maxlength="300" placeholder="e.g. button is loose, customer knows" value="' + esc(l.note || '') + '"></label>'; }
  /* @detail @screen — one piece on Detail */
  function renderPiece(v, o) {
    var book = v.pricebook, l = det.draft.lines[det.piece]; if (!l) { det.mode = 'order'; renderDetailOrder(v, o); return; }
    var it = l.priceId ? V2.pricebook.item(book, l.priceId) : null, wf = detIsWF(o, it);
    if (o.kind === 'washfold' && wfIsLine(v, o)(l) && detWfIdx(v, o) >= 0) { det.mode = 'order'; det.piece = null; det.pending = null; renderDetailOrder(v, o); return; }
    if (det.cardView === det.piece && det.fullForm !== det.piece && !wf && l.priceId) { dwKit().openAll(det.piece); renderAccept(v, o, l, it, v.customers.filter(function (x) { return x.id === o.custId; })[0], V2.pricing.priceOrder({ lines: [l], orderUpcharges: [] }, 0).lineCents[0], true); dxArm(); return; }
    dwKit().open(det.piece); if (!wf && dwKit().wizard()) { renderPieceStep(v, o, l, it); return; }
    var sfk = sfKit(v), offered = V2.pricing.offeredForPiece(book, it).filter(function (u) { return sfk.chipShown(u, det.piece); });
    var chips = offered.map(function (u) { var ap = (l.upcharges || []).filter(function (x) { return x.upId === u.upId; })[0]; return '<button class="chip' + (ap ? ' on' : '') + '" data-act="det-up" data-up="' + esc(u.upId) + '">' + upLabel(u, ap) + '</button>'; }).join('');
    var extra = (l.upcharges || []).filter(function (u) { return !offered.some(function (x) { return x.upId === u.upId; }); });
    var pendUp = det.pending && det.pending.kind === 'line' ? book.upcharges.filter(function (u) { return u.upId === det.pending.upId; })[0] : null;
    var priceNow = V2.pricing.priceOrder({ lines: [l], orderUpcharges: [] }, 0).lineCents[0];
    var cP = v.customers.filter(function (x) { return x.id === o.custId; })[0];
    if (dwKit().confirming(det.piece) && det.fullForm !== det.piece) { renderAccept(v, o, l, it, cP, priceNow); return; }
    main(detStaffNotes(v, o) + detTally(o) + prefBanner(cP) + detNoteCard(o) + '<div class="card"><div class="row between"><h2 style="margin:0">Piece ' + (det.piece + 1) + ' of ' + Math.max(o.pieces, det.draft.lines.length) + ': ' + esc(pieceTitle(l, book)) + '</h2><span class="big num" id="dp-price" style="font-size:22px">' + money(priceNow) + '</span></div>' + detLockLine(o, l, priceNow) + detRedoBox(o, l) +
      '<p class="muted" style="margin:6px 0 0">' + esc(l.service || (it && it.service) || '') + (it && it.pieces > 1 ? ' · ' + it.pieces + ' hanging pieces' : '') + (it && it.warn ? ' · <span class="warn">⚠ ' + esc(it.warn) + '</span>' : '') + ' · <button class="plain" data-act="det-change">Change the item</button></p>' + V2.detailedit.askPriceBox(l, it, !det.fresh && V2.detailedit.priceSet(o)) + V2.detailedit.typedBox(l, it, o, !!det.fresh, det.typed && det.typed.lid === (l.lineId || '') ? det.typed : null) +
      '<div class="row" style="margin-top:12px">' +
      (wf ? '<label>Weight (lb) — ' + money(book.washFoldCents != null ? book.washFoldCents : it.cents) + '/lb<input data-dp="lbs" inputmode="decimal" autocomplete="off" value="' + esc(l.wfLbs || '') + '" style="width:110px"></label>' : '') +
      (!det.fresh && V2.detailedit.priceSet(o) && l.lineId ? '<label>Heat-seal tag <span class="muted">🔒 changed with 🏷️ New tag</span><input id="dlhsl" readonly value="' + esc(l.hsl || '') + '" style="width:130px"></label>' :
      '<label>Heat-seal tag<input data-dp="hsl" id="dlhsl" inputmode="numeric" autocomplete="off" maxlength="8" value="' + esc(l.hsl || '') + '" placeholder="' + (l.noTag ? '📦 no tag' : '8 digits') + '" style="width:130px"></label>') +
      (!wf && !l.hsl ? (l.noTag ? '<span class="pill">📦 no-tag</span>' : '<button class="plain" data-act="det-notag" title="This piece gets no heat-seal (a napkin, a bag) — the finish will not ask about its tag">📦 No tag</button>') : '') +
      (/^[12][0-9]{7}$/.test(String(l.hsl || '').trim()) ? '<button class="plain" data-act="det-hslnew" title="The tag faded and a NEW seal was ironed on: moves this garment\'s whole history to the new number — its one-time setup fee travels with it, so the customer is never charged again">🏷️ New tag (faded)</button>' : '') +
      detGarmentThumb(l) +

      '<label>Brand<input data-dp="brand" id="dlbrand" autocomplete="off" placeholder="start typing…" oninput="brandType(this)" onkeydown="window.__brandDel=(event.key===\'Backspace\'||event.key===\'Delete\')" value="' + esc(l.brand || '') + '"><span id="dlbrandsugg" class="chips" style="display:block;margin-top:4px"></span></label><label>Color' + deReq(l, wf, 'tap all that apply') + '<input data-dp="color" id="dlcolor" autocomplete="off" placeholder="tap below, or type" value="' + esc(l.color || '') + '"></label><label>Pattern' + deReq(l, wf, 'tap one or type') + '<input data-dp="pattern" id="dlpattern" autocomplete="off" placeholder="tap below, or type" value="' + esc(l.pattern || '') + '"></label></div>' + deChipsHtml(v, l, wf) +
      '<p class="muted" style="margin:6px 0 0;font-size:13px">A tag is 8 digits and starts with 1 or 2.</p>' +
      detKnownNote(v, l) +
      (wf ? '' : '<label style="display:block;margin-top:10px">Description ' + V2.detailedit.descHint(it) + '<input id="dld" data-dp="desc" autocomplete="off" maxlength="120" placeholder="blue striped button-up shirt" oninput="descSuggest(this)" value="' + esc(V2.prefs.descWords(l, it, v.pricebook)) + '"></label><div id="dldsugg" class="chips" style="margin:3px 0"></div>') +
      detPieceNote(o, l) +
      '<h2 style="margin-top:16px">Upcharges on this piece</h2><div class="chips">' + (chips || '<span class="muted">None offered for this item.</span>') + '</div>' + (pendUp ? pendingForm(pendUp) : '') +
      (extra.length ? '<p class="muted" style="margin-top:8px">Also on this piece: ' + extra.map(function (u) { return esc(u.name) + ' ' + money(u.cents); }).join(' · ') + '</p>' : '') +
      ((l.upcharges || []).some(function (u) { return u.byPref; }) ? '<p class="muted" style="margin-top:6px">From the standing preferences of ' + esc(custName(cP) || 'the customer') + ': ' + l.upcharges.filter(function (u) { return u.byPref; }).map(function (u) { return esc(u.name); }).join(', ') + ' — tap one to take it off this piece.</p>' : '') +
      (wf ? dxWfHtml(v, l, it) : dxStainHtml(v, l, it) + V2.detailedit.damagesBefore(V2.detailedit.tagDamages((typeof withAll === 'function' ? withAll(v) : v).orders, l.hsl, det.orderId))) +
      '<div class="row" style="margin-top:10px;align-items:center;gap:8px;flex-wrap:wrap"><b>📷 Photos</b> ' + phKit(l).photoThumbs(l, 'o', 0) + ' <label class="plain" style="cursor:pointer;display:inline-block;padding:6px 10px;border:1px solid var(--line);border-radius:8px">📷 Take photo<input type="file" accept="image/*" capture="environment" style="display:none" onchange="camFile(\'o\',0,this)"></label></div>' +
      detIssueBox(o, l, false) +
      detPieceBtns() + '</div>');
    dxArm();
  }
