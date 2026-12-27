/* @detail @price @rack — detailing: stains, bulk work, finishing and saving (src/app/27-detail-finish.js) */
  /* @detail @price */
  function dxKit(v, it) { return V2.detailextras.kitFor(v.pricebook, { rateCents: it ? it.cents : 0 }); }
  /* @detail @render — a Wash & Fold piece's one-load flat price button and its contents note that prints on the ticket */
  function dxWfHtml(v, l, it) { var k = dxKit(v, it);
    return '<div class="row" style="margin-top:8px;align-items:center;gap:8px"><span class="muted" style="font-weight:700">OR</span><button class="' + (l.wfLoad ? 'go' : 'plain') + '" data-act="det-wfload">🧺 Wash &amp; Dry — ONE LOAD · ' + k.money(k.settings.washFoldLoad) + ' flat (no weighing)</button>' + (l.wfLoad ? '<span class="pill">✓ one load · ' + money(l.baseCents || 0) + '</span>' : '') + '</div>' +
      '<div class="row" style="margin-top:8px"><label style="flex:1">Description / contents <span class="muted">(optional — prints on the ticket)</span><input data-dp="wfnote" autocomplete="off" maxlength="200" value="' + esc(l.wfNote || '') + '" placeholder="e.g. 1 comforter + regular load · hang-dry the athletic wear"></label></div>'; }
  /* @detail @render — a piece's damages and stains, the box to log one, and the spotting timer */
  function dxStainHtml(v, l, it) { var k = dxKit(v, it), st = l.stains || [];
    return '<h2 style="margin-top:16px">Damages &amp; stains <span class="muted" style="font-size:13px;font-weight:400">(optional)</span></h2>' + st.map(function (s, si) { return '<div class="row between" style="padding:4px 0"><span>' + (s.notRemoved ? '🚫' : '🟡') + ' ' + esc(s.note || 'stain') + (s.notRemoved ? ' <b class="warn">— didn&#39;t come out</b>' : '') + '</span><button class="plain" data-act="det-stain-rm" data-si="' + si + '">✕</button></div>'; }).join('') +
      '<div class="row"><input id="dp-stain" autocomplete="off" maxlength="300" placeholder="stain or damage note (e.g. coffee left cuff · small tear)" style="flex:1"><button class="plain" data-act="det-stain">＋ Log</button><button class="plain" data-act="det-stain" data-nr="1">🚫 Won&#39;t come out</button></div>' +
      '<p class="muted" style="margin:6px 0 0">🧴 Spotting timer (optional · first min free, then ' + k.money(k.unitCents() / 100) + '/min): ' + (l.spotStart ? '<b id="spotelapsed" class="warn">0:00</b> <span id="spotwarn"></span> <button class="danger" data-act="det-spot-stop">⏹ Stop</button>' : '<button class="plain" data-act="det-spot-start">▶ Start spotting</button>' + ((l.upcharges || []).some(function (u) { return /stain (treatment|pretreat)/i.test(u.name); }) ? ' <span class="pill">🟡 stain charge on</span>' : '')) + '</p>'; }
  /* @detail @render — keeps the spotting timer ticking on screen while a piece is spotted */
  function dxArm() { if (dxInt) { clearInterval(dxInt); dxInt = null; } var l = det && det.mode === 'piece' && det.draft.lines[det.piece]; if (!l || !l.spotStart) return;
    var tick = function () { var l2 = det && det.mode === 'piece' && det.draft.lines[det.piece]; if (!l2 || !l2.spotStart || !document.getElementById('spotelapsed')) { clearInterval(dxInt); dxInt = null; return; } dxKit(views(), null).tick(l2, document); };
    dxInt = setInterval(tick, 500); tick(); }
  /* @detail @price @render — the open piece's price redrawn after a change, without drawing the whole page */
  function dxPriceShow(l) { var pe = document.getElementById('dp-price'); if (pe) pe.textContent = money(V2.pricing.priceOrder({ lines: [l], orderUpcharges: [] }, 0).lineCents[0]); }
  /* @detail */
  function bulkKit() { var v = views(), o = detOrder(v); return V2.detailextras.kitFor(v.pricebook, { number: o ? o.number : '', window: window, document: document, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); } }); }
  /* @detail @input */
  window.baFilter = function (q) { bulkKit().bulkFilter(q); };
  /* @detail */
  window.bulkAddGo = function () { if (!det) { window.closeModal(); return; } var el = document.getElementById('ban'), room = 500 - det.draft.lines.length, want = Math.max(1, Math.min(500, Math.round(Number(el ? el.value : 0) || 0))); if (window.__baPick && want > room) { toast('One ticket holds at most 500 pieces — ' + (room > 0 ? 'room for ' + room + ' more here' : 'this one is full') + '. Put the rest on a new separate order.', true); return; } var r = bulkKit().bulkAdd(det.draft, el ? el.value : 0); if (r.msg) toast(r.msg, !r.added); if (r.added) { det.mode = 'order'; det.piece = null; detKeep(); render(); } };
  /* @detail @price — whether an item is priced as Wash & Fold */
  function detIsWF(o, it) { return !!it && (V2.pricing.isWashFold(it) || (!!o && o.kind === 'washfold' && it.rack === 'manual')); }
  /* @detail @price */
  function detPickItem(itemId) {
    var v = views(), book = v.pricebook, it = V2.pricebook.item(book, itemId); if (!it) return;
    var old = det.draft.lines[det.piece];
    var line = { desc: it.name, baseCents: it.cents, upcharges: [], priceId: it.itemId, service: it.service, pieces: it.pieces, lineId: (old && old.lineId) || uid('p') };
    if (old) {
      ['hsl', 'brand', 'color', 'pattern', 'newCard', 'noTag', 'redo', 'redoWhy', 'redoBy', 'redoByName'].forEach(function (k) { if (old[k]) line[k] = old[k]; });    
      var oldIt = old.priceId ? V2.pricebook.item(book, old.priceId) : null; if (old.desc && old.desc !== 'Piece' && !(oldIt && old.desc === oldIt.name)) line.desc = old.desc; line.descWords = V2.prefs.pickWords(old, oldIt, book, it); var pRead = V2.prefs.pickRead(old, oldIt, book, it); if (pRead != null) line.descRead = pRead;    
      var ok = V2.pricing.offeredForPiece(book, it).map(function (u) { return u.upId; });
      line.upcharges = (old.upcharges || []).filter(function (u) { return !u.upId || ok.indexOf(u.upId) >= 0; });
    }
    if (old && old.prefOff) line.prefOff = old.prefOff.slice(); if (old && old.note) line.note = old.note;
    if (old && old.issue) line.issue = old.issue;
    if (detIsWF(detOrder(v), it)) { line.desc = 'Wash & Fold'; line.baseCents = 0; line.wfLbs = 0; delete line.descWords; }
    var c = v.customers.filter(function (x) { return x.id === (detOrder(v) || {}).custId; })[0];
    var pk = V2.prefs.onPick(line, it, c, book, { hslFree: book.hslFree, returning: !!(old && old.priceId) || !!(line.hsl && V2.pricing.validHsl(line.hsl) && tagSeenBefore(line.hsl, det.piece)) });
    line = pk.line;
    if (pk.shirt.length) toast(pk.shirt.join(' + ') + ' — shirt preference of ' + custName(c));
    if (pk.starch.length) toast('Heavy starch ' + money((V2.prefs.upchargeByName(book, 'Heavy starch') || {}).cents || 0) + ' — standing preference of ' + custName(c));
    if (pk.reminder && det.newRem.indexOf(pk.reminder) < 0 && !((detOrder(v) || {}).reminders || []).some(function (r) { return !r.done && r.text === pk.reminder; })) det.newRem.push(pk.reminder);
    dwKit().itemIn(it.itemId);
    det.draft.lines[det.piece] = line; det.mode = 'piece'; det.q = ''; detKeep(); render(); window.scrollTo(0, 0);
    setTimeout(function () { var f = document.querySelector(detIsWF(detOrder(v), it) ? '[data-dp="lbs"]' : it.askPrice ? '[data-dp="price"]' : '[data-dp="hsl"]'); if (f && !f.value) f.focus(); }, 0);
  }
  /* @detail — the test for a Wash & Fold piece on this order */
  function wfIsLine(v, o) { return function (l) { var it = l.priceId ? V2.pricebook.item(v.pricebook, l.priceId) : null; return detIsWF(o, it) || l.wfLbs != null || !!l.wfLoad; }; }
  /* @detail @rack @print */
  function detFinish() {
    var v = views(), o = detOrder(v); if (!o) return;
    var fc = dxKit(v, null).finishCheck(o, det.draft, { isWF: wfIsLine(v, o), confirm: function (m) { return window.confirm(m); }, alert: function (m) { window.alert(m); } });
    if (!fc.ok) return;
    var oid = o.id; detSaved = null; detSaveNow(); if (det || detSaved !== oid) return;
    var v2 = views(), o2 = orderById(v2, oid); if (!o2) return;
    if (fc.wf) { if (o2.status === 'detailed') dxKit(v2, null).wfAsk(o2, wfUiFor(v2, o2)); else printTicket(o2, v2, false, false); return; }
    if (V2.detailedit.household(o2, v2.pricebook)) printTicket(o2, v2, true, false);
  }
  /* @detail @rack @print — the Wash & Fold finish's doors */
  function wfUiFor(v, o) {
    return { isWF: wfIsLine(v, o), document: document, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); },
      cust: function (id) { var c = custOf(v)[id]; return c ? { first: c.first || '', last: c.last || '' } : null; },
      val: function (id) { var el = document.getElementById(id); return el ? String(el.value || '') : ''; },
      go: function () { leaveTab('home'); tab = 'home'; render(); },
      ready: function (loc) { if (!V2.rack.realSpot(loc) || !rec('order.ready', o.id, { orderId: o.id, where: String(loc).slice(0, 40) })) return false; readyTextNow(o.id); syncNow(); return true; },
      printInvoice: function () { var v3 = views(), o3 = orderById(v3, o.id); if (o3) printTicket(o3, v3, false, true); },
      printSlip: function () { var v3 = views(), o3 = orderById(v3, o.id) || o; sendToPrinter({ store: o3.store, text: V2.print.wfSlip(o3, v3.pricebook, v3.customers, wfIsLine(v3, o3)), copies: 1 }, true); } };
  }
  /* @detail @rack */
  window.wfRackGo = function (id) { var v = views(), o = orderById(v, id); if (!o) { window.closeModal(); return; } if (spotGate(o.id)) return;
    dxKit(v, null).wfGo(o, wfUiFor(v, o)); };
  /* @detail @print */
  window.wfSlipOnly = function (id) { var v = views(), o = orderById(v, id); if (!o) { window.closeModal(); return; } dxKit(v, null).wfSlipOnly(o, wfUiFor(v, o)); };
  /* @detail @log — WHO DETAILED EACH PIECE */
  function detStamp(v, o, lines, actor) { var id = (op && op.tab === tab ? op.empId : null) || actor, e = id ? V2.employees.emp(v.staff, id) : null; return V2.detailedit.stampPieces(lines, o.lines || [], { id: id || '', name: e ? e.name : '' }, Date.now()); }
  var detSaved = null;
  /* @detail @fact @garment — the detail saved as ONE order.detailed under the person's PIN */
  function detSaveNow(opts) {
    opts = opts || {};
    var v = views(), o = detOrder(v); if (!o) return;
    var rate = taxRate(v, o.store); if (rate == null) { toast('No sales tax for this store in the price book yet', true); return; }
    var stale = det.fresh ? '' : V2.detailedit.draftStale(det.draft, o, det.base, function (lid) { var x = v.orders.filter(function (q) { return q.id !== o.id && !q.voided && q.status !== 'split' && (q.lines || []).some(function (l) { return l.lineId === lid; }); })[0]; return x ? x.number : null; });
    if (stale) { toast('⚠ ' + o.number + ' changed while it was open here — ' + stale + '. Nothing was saved, so nothing is charged twice. ' + (opts.leave ? 'Your edits were let go; open it again to redo them.' : 'Tap Discard my changes and open it again.'), true); if (opts.leave) { ls(detKey(o.id), null); det = null; } return; }
    var setP0 = !det.fresh && V2.detailedit.priceSet(o), setX = setP0 ? V2.detailedit.setChanges(det.draft, o) : '';
    if (setX) { toast('⚠ ' + o.number + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ' — its total is set, so ' + (setX === 'tag' ? 'a tag number is changed with 🏷️ New tag (it moves the garment’s whole history to the new number)' : 'a piece cannot be ' + (setX === 'add' ? 'added to it' : 'taken off it') + ' here — a new garment goes on 🆕 New separate order; to change the ticket itself, un-rack it first') + '. Nothing was saved.', true); return; }
    det.draft.orderUpcharges = det.draft.orderUpcharges.filter(function (u) { return !isDisc(u); }).concat(opts.discounts || discountsNow(o));
    if (typeof syncRedoAll === 'function') syncRedoAll(det.draft, o);
    var lines = det.draft.lines;
    lines.forEach(function (l) { if (l.spotStart) { var it0 = l.priceId ? V2.pricebook.item(v.pricebook, l.priceId) : null; dxKit(v, it0).pretreat(l, (Date.now() - l.spotStart) / 1000); delete l.spotStart; } });
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].hsl && !V2.pricing.validHsl(lines[i].hsl)) { toast('Piece ' + (i + 1) + ': a heat-seal tag is 8 digits starting with 1 or 2', true); det.mode = 'piece'; det.piece = i; render(); return; }
      if (lines[i].wfLbs === 0) { toast(o.kind === 'washfold' ? '🧺 Weigh the bag first — type its weight and press Enter (or tap ONE LOAD)' : 'Piece ' + (i + 1) + ': enter the wash & fold weight', true); det.mode = 'piece'; det.piece = i; render(); return; }
      var aWhy = V2.detailedit.askWhy(v.pricebook, lines[i], i); if (aWhy) { toast(aWhy, true); det.mode = 'piece'; det.piece = i; render(); return; }
      var dupI = lines[i].hsl ? detTagDupAt(lines.slice(0, i + 1), i, String(lines[i].hsl)) : -1;
      if (dupI >= 0) { toast('Piece ' + (i + 1) + ': tag ' + lines[i].hsl + ' is already on piece ' + (dupI + 1) + ' — one tag per garment; fix or remove one', true); det.mode = 'piece'; det.piece = i; render(); return; }
    }
    var openB = typeof detTagOpenBlock === 'function' ? detTagOpenBlock(v, o, lines) : null; if (openB) { toast(openB.says, true); det.mode = 'piece'; det.piece = openB.i; render(); return; }
    var bk = brandKit(); lines.forEach(function (l) { if (l.brand) l.brand = bk.brandCase(String(l.brand).trim()).slice(0, 80); });
    V2.detailedit.redoClean(lines);
    var descOpen = null; try { descOpen = det.open ? JSON.parse(det.open)[0] : null; } catch (e) { descOpen = null; }
    var descBack = V2.prefs.descsHold(lines);
    lines.forEach(function (l) { if (!l.lineId && !setP0) l.lineId = uid('p'); });
    V2.prefs.descsOnSave(lines, Array.isArray(descOpen) ? descOpen : (o.lines || []), function (id) { return V2.pricebook.item(v.pricebook, id); }, { cardOf: function (h) { return garmentFor(v, h, det.orderId); }, book: v.pricebook });    
    detStamp(v, o, lines, opts.actor);
    if (det.fresh) { if (!intakePromote(false)) { descBack(); return; } v = views(); o = detOrder(v); if (!o) { descBack(); return; } }
    var setP = V2.detailedit.priceSet(o), gLines = lines;
    var setGd = setP ? V2.detailedit.garmentDraft(V2.pricing.draftFromOrder(o), o, v.garments).lines : null, setBase = setP ? V2.prefs.descsOnSave(setGd, setGd, function (id) { return V2.pricebook.item(v.pricebook, id); }) : null;
    var setCh = setP ? V2.pricing.draftFromOrder(o).orderUpcharges : null;
    var setRp = setP && o.status === 'ready' && !opts.discounts ? V2.detailedit.setReprice(lines, o, v.pricebook, o.taxRate != null ? o.taxRate : rate, setCh, setBase) : null;
    if (setRp && setRp.moved && !opts.leave && !opts.setApply) { descBack(); detSetAsk(o, setRp, V2.detailedit.setFixWhy(o, v.money)); return; }
    if (setRp && setRp.moved && opts.setApply === 'ticket') {
      var setWhy = V2.detailedit.setFixWhy(o, v.money); if (setWhy) { descBack(); toast('⚠ ' + o.number + ' was not re-priced — ' + setWhy + '. Nothing was saved.', true); return; }
      if (!rec('order.detailed', o.id, Object.assign({ orderId: o.id }, setRp.payload, { setFix: Object.assign({ was: setRp.was }, Number.isInteger(o.readyAt) ? { readyAt: o.readyAt } : {}) }), opts.actor)) { descBack(); return; }
      V2.detailedit.garmentFacts(lines, v.pricebook, o.custId, v.garments, setBase).forEach(function (g) { rec('garment.set', g.hsl, g); });
      V2.setupfee.feeFacts(v, o, o.lines, lines).forEach(function (f) { rec(f.type, f.key, f.payload, opts.actor); });
      (det.newRem || []).forEach(function (t) { rec('order.reminder', o.id, { orderId: o.id, reminderId: uid('r'), text: t.slice(0, 500), auto: true }); }); det.newRem = [];
      toast('🧾 ' + o.number + ' re-priced while Ready: ' + money(setRp.was) + ' → ' + money(setRp.now) + ' — the customer is not texted; the bag\'s printed invoice still says ' + money(setRp.was));
      var rBack = det.from || 'detail'; ls(detKey(o.id), null); det = null; detSaved = 'card';
      if (typeof leaveTab === 'function') leaveTab(rBack); if (op && op.tab === tab) op.tab = rBack; tab = rBack; render(); syncNow(); return;
    }
    if (setP && (!opts.discounts || o.status === 'pickedup')) {
      var gn = 0; V2.detailedit.garmentFacts(lines, v.pricebook, o.custId, v.garments, setBase).forEach(function (g) { if (rec('garment.set', g.hsl, g)) gn++; });
      var wFix = V2.detailedit.wordsFix(o, lines, setBase, setRp && setRp.moved ? setRp.pieces : null)  , wOn = !!wFix && rec('order.set', o.id, { orderId: o.id, set: { words: wFix.words }, was: { words: wFix.was } }, opts.actor);
      toast((opts.said ? opts.said + ' · ' : '') + (wOn ? '🧾 ' + o.number + ' says it now (🖨 print its ticket again if you need it) · ' : '') + (gn ? '👕 ' + (gn === 1 ? 'Garment card' : gn + ' garment cards') + ' updated' : 'No garment card changed') + ' — ' + o.number + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ', its total stays ' + money(o.total || 0) + (setRp && setRp.pieces.some(function (p) { return p.typed; }) ? ' · 💲 the price typed by hand was not used' : '')   + (opts.leave && setRp && setRp.moved ? ' (to put ' + money(setRp.now) + ' on this ticket, open it and press 💾 Save)' : ''));
      var gBack = det.from || 'detail'; ls(detKey(o.id), null); det = null; detSaved = 'card'; if (opts.leave) { syncNow(); return; }
      if (typeof leaveTab === 'function') leaveTab(gBack); if (op && op.tab === tab) op.tab = gBack; tab = gBack; render(); syncNow(); return;
    }
    if (setP) lines = V2.pricing.draftFromOrder(o).lines;
    if (setP) det.draft.orderUpcharges = V2.pricing.draftFromOrder(o).orderUpcharges.filter(function (u) { return !isDisc(u); }).concat(opts.discounts || discountsNow(o));
    var b = V2.pricing.repriceKeep(o, setP ? { lines: lines, orderUpcharges: det.draft.orderUpcharges } : det.draft, rate);
    if (!rec('order.detailed', o.id, Object.assign({ orderId: o.id }, b.payload), opts.actor)) { descBack(); if (opts.discounts) syncDiscounts(det.draft, o); return; }
    detSaved = o.id;
    var spIds = spotFromTimer(lines, o), spNo = lines.filter(function (l) { return l.toSpot && l.lineId && spIds.indexOf(l.lineId) < 0 && !(o.atSpot && o.atSpot[l.lineId]); }).map(function (l) { return l.lineId; });
    if (spIds.length) rec('order.spotting', o.id, { orderId: o.id, lineIds: spIds, on: true, via: 'spotting timer' }, opts.actor);
    if (o.detailStore == null && lines.some(function (l) { return l.priceId; })) rec('order.set', o.id, { orderId: o.id, set: { detailStore: Number(store()) || 1 } }, opts.actor);
    if (setP) V2.detailedit.garmentFacts(gLines, v.pricebook, o.custId, v.garments, setBase).forEach(function (g) { rec('garment.set', g.hsl, g); });
    else gLines.forEach(function (l) {
      var had = l && l.hsl ? V2.garments.of(v.garments, l.hsl) : null, g = V2.prefs.garmentOf(l, v.pricebook, o.custId, had); if (!g) return;
      if (!had || JSON.stringify(V2.garments.KEYS.map(function (k) { return had[k] == null ? null : had[k]; })) !== JSON.stringify(V2.garments.KEYS.map(function (k) { return g[k] == null ? null : g[k]; }))) rec('garment.set', g.hsl, g);
    });
    V2.setupfee.feeFacts(v, o, o.lines, lines).forEach(function (f) { rec(f.type, f.key, f.payload, opts.actor); });
    (det.newRem || []).forEach(function (t) { rec('order.reminder', o.id, { orderId: o.id, reminderId: uid('r'), text: t.slice(0, 500), auto: true }); });
    det.newRem = [];
    toast((opts.said ? opts.said + ' · ' : '') + o.number + ' detailed: ' + money(b.priced.totalCents) + ' (tax ' + money(b.payload.taxCents) + ')' + (spNo.length ? ' · 🧴 Not sent to spotting — ' + spotDoneWhy(Object.assign({}, o, { lines: lines }), spNo)   + ', then send ' + (spNo.length === 1 ? 'it' : 'them') + ' with 🧴 To spotting' : ''), !!spNo.length);
    if (opts.stay) { var vS = views(), oS = detOrder(vS) || o, gS = V2.detailedit.garmentDraft(V2.pricing.draftFromOrder(oS), oS, vS.garments); det.base = V2.detailedit.draftBase(oS); det.open = JSON.stringify([gS.lines, gS.orderUpcharges]); descBack(true); detKeep(); render(); syncNow(); return; }
    var dBoard = det.board || ''; ls(detKey(o.id), null); det = null; if (opts.leave) { syncNow(); return; }
    if (typeof leaveTab === 'function') leaveTab('home'); if (op && op.tab === tab) op.tab = 'home'; tab = 'home'; render(); if (typeof homeBoardAgain === 'function') homeBoardAgain(dBoard); syncNow();    
  }
