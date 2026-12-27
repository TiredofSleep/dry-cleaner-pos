/* @order @press @split — a ticket's own page: history, family of split tickets, spot checks, ready (src/app/19-order-page.js) */
  /* @order @money @render — one order on the customer card */
  function orderBlock(o, v, inDet) {
    var st = o.voided ? 'voided' : o.status;
    var mo = V2.prepay.orderMoney(v.money, o.id), open = V2.prepay.orderOpen(o, v.money), ps = V2.prepay.payState(o, v.money);
    var h = '<div style="padding:12px 0;border-bottom:1px solid var(--line)">' + (inDet ? '' : '<div class="row" style="justify-content:space-between"><div><b class="num">' + esc(o.number) + '</b>' + (pick.order !== o.id ? ' <button class="plain" data-act="ov-open" data-id="' + esc(o.id) + '" style="padding:3px 10px">Open ▸</button>' : '') + ' <span class="pill ' + st + '">' + esc(statusWord(o)) + '</span>' + (o.bagOf ? ' <span class="muted">bag of ' + esc(o.bagOf) + '</span>' : '') + ' <span class="muted">' + (o.kind === 'washfold' ? esc(V2.pricing.wfQty(o, 'pc')) : o.pieces + ' pc') + (o.promise ? ' · promised ' + esc(V2.usdates.usDay(o.promise)) : '') + (o.where ? ' · at ' + esc(o.where) : '') + '</span></div><div class="big num" style="font-size:20px">' + (o.total ? money(o.total) : '') + '</div></div>');
    if (o.note) h += '<div style="margin-top:6px;font-size:14px"><span class="muted">Note:</span> ' + esc(o.note) + '</div>';
    if (!o.voided && st !== 'split') h += '<div class="row" style="margin-top:6px"><button class="plain" data-act="tk-print" data-id="' + esc(o.id) + '">🖨 ' + (st === 'received' && !o.total ? 'Drop-off ticket' : 'Ticket') + '</button>' + (o.alterations && Number(o.pieces) > 1 && st !== 'pickedup' ? ' <button class="plain" data-act="tk-alt-tags" data-id="' + esc(o.id) + '">🏷 Piece tags (' + Number(o.pieces) + ')</button>' : '') + (st !== 'pickedup' ? ' <button class="plain" data-act="ov-note" data-id="' + esc(o.id) + '">' + (o.note ? '✎ Note' : '📝 Add a note') + '</button>' : '') + '</div>';
    if (o.voided || st === 'pickedup' || st === 'split') { var rpD = st === 'pickedup' ? refundPay(v, o) : null; return h + refundArea(v, o, rpD) + '</div>'; }
    if (mo.paid || mo.credit || mo.forgiven) h += '<div style="margin-top:6px;font-size:14px">' + (ps === 'paid' ? '<span class="pill ready">paid</span>' : '<span class="pill detailed">deposit</span>') + ' <span class="muted">' + [mo.paid ? money(mo.paid) + ' paid' : '', mo.credit ? money(mo.credit) + ' store credit' : '', mo.forgiven ? money(mo.forgiven) + ' rounding forgiven' : ''].filter(Boolean).join(' · ') + ' · ' + (open ? money(open) + ' due at pickup' : 'nothing due at pickup') + '</span></div>';
    if (!inDet && o.lines && o.lines.length) h += '<div class="muted" style="margin-top:6px;font-size:14px">' + o.lines.map(function (l, i) { return '<span class="clickable" data-act="item-card" data-id="' + esc(o.id) + '" data-i="' + i + '" title="Tap for this garment’s card">' + esc(l.desc) + (l.hsl ? ' <span class="num">#' + esc(l.hsl) + '</span>' : '') + ' ' + money(l.cents) + '</span>'; }).join(' · ') + '</div>';
    if (!inDet && (st === 'received' || st === 'detailed')) h += '<div class="row" style="margin-top:8px"><button class="plain" data-act="det-open" data-id="' + esc(o.id) + '">' + (st === 'detailed' ? (o.kind === 'washfold' ? '🧺 Change the weight' : 'Change the detail') : (o.kind === 'washfold' ? '🧺 Weigh it' : 'Detail it from the price book')) + '</button></div>';
    if (!inDet && st !== 'received' && st !== 'detailed' && V2.detailedit.canEdit(o)) h += '<div class="row" style="margin-top:8px"><button class="plain" data-act="det-open" data-id="' + esc(o.id) + '">👕 Detail / edit</button></div>';
    if (st === 'inprocess') h += '<div class="row" style="margin-top:8px"><span class="muted">On bay ' + (o.bay || '—') + ' · ' + o.scanned.length + ' in the bay</span><button class="plain" data-tab="assemble">Open Assemble</button></div>';
    if (st === 'detailed' || st === 'assembled' || (ovWhere === o.id && !o.voided && (st === 'received' || st === 'inprocess'))) h += '<form data-form="ready" data-id="' + esc(o.id) + '" class="row" style="margin-top:8px"><label>Where are the clothes?<input name="where" required placeholder="rack spot, or counter"></label><button class="plain">Mark ready</button></form>';
    if (st === 'ready') h += inDet ? '<div class="row" style="margin-top:8px"><button class="go" data-act="det-pickup" data-id="' + esc(o.id) + '">💵 Pickup / Pay</button></div>' : pick.order === o.id ? '<div class="row" style="margin-top:8px"><button class="go" data-act="ov-back">💵 Pickup / Pay</button></div>' : '<div class="muted" style="margin-top:8px;font-size:14px">Hand it over in <b>💵 Pickup</b> above — with anything else of theirs that is ready, in one payment.</div>';
    if (open > 0 && st !== 'pickedup') h += '<form data-form="prepay" data-id="' + esc(o.id) + '" class="row" style="margin-top:8px"><label>Prepay / deposit $<input name="amt" inputmode="decimal" autocomplete="off" value="' + (open / 100).toFixed(2) + '" style="width:110px"></label>' + ppChipsHtml(o, v, open) +
      '<label>How<select name="how"><option value="cash">Cash</option><option value="check">Check</option><option value="card">Card</option></select></label><button class="plain">Take it now</button>' + ppCashHint(open) + '</form>';
    h += '<form data-form="void" data-id="' + esc(o.id) + '" class="row" style="margin-top:8px"><label>Void — why?<input name="reason" required placeholder="reason"></label><button class="danger">Void order</button></form>';
    if (o.refundReq && o.refundReq.status === 'completed') h += refundArea(v, o, null);
    var rp = refundPay(v, o); if (rp && !V2.refund.inProgress(o)) h += refundForm(o, rp, v);
    return h + '</div>';
  }
  var OUT_TO_ALTER = '🧵 Out to Alterations';
  var OV_STAGES = [['received', 'Received'], ['detailed', 'Detailed'], ['inprocess', 'In process'], ['assembled', 'Assembled'], ['ready', 'Ready'], ['pickedup', 'Picked up']];
  var OV_WHAT = { 'order.received': 'Taken in', 'order.detailed': 'Detailed', 'order.scanned': 'Scanned onto a bay', 'order.unscanned': 'Taken off the bay', 'order.started': 'Assembly started', 'order.assembled': 'Assembled', 'order.bay': 'Bay', 'order.reminder': 'Reminder for the assembler', 'order.reminderDone': 'Reminder done', 'order.bagged': 'Bag made', 'order.set': 'Changed', 'order.noted': 'Note', 'order.promised': 'Promise date', 'order.ready': 'Ready', 'order.moved': 'Moved on the rack', 'order.unracked': 'Un-racked', 'order.unassembled': 'Un-assembled', 'order.pieceFlagged': '⚠️ Piece flagged', 'order.refundRequested': '↩ Refund asked for', 'order.refundDecided': 'Refund decided', 'order.refundPaid': '↩ Refund paid back', 'order.refundDone': 'Refund finished', 'order.pieceCleared': 'Piece issue cleared', 'order.spotting': '🧴 Spotting', 'order.backToProcess': 'Back into process', 'order.pickedup': 'Picked up', 'order.split': 'Split into bags', 'order.voided': 'Voided', 'order.voidNoted': 'Void', 'order.timesNoted': 'Times', 'order.discountRequested': 'Discount asked for', 'order.voidRequested': 'Void asked for', 'charge.posted': 'Charged', 'charge.voided': 'Charge voided', 'charge.adjusted': 'Charge corrected', 'payment.taken': 'Payment', 'payment.voided': 'Payment voided', 'payment.refunded': 'Refund', 'deposit.moved': 'Prepay moved', 'rounding.moved': '🪙 Cash rounding moved with the clothes', 'deposit.forgiven': 'Pennies forgiven', 'credit.earmarked': 'Store credit held for it', 'credit.earmarkMoved': 'Store credit moved', 'credit.earmarkReleased': 'Store credit released', 'credit.used': 'Store credit used' };
  /* @order @log — every fact about an order's whole family */
  function ovFacts(o) {
    var ids = Object.create(null); ids[o.id] = true; (o.childOrders || []).forEach(function (x) { ids[x] = true; }); ovFamily(o).forEach(function (x) { ids[x] = true; });
    return S.log.all().filter(function (e) { var p = e.payload || {}; return (e.aggregate === 'orders' && ids[e.key]) || ids[p.orderId] || ids[p.from] || ids[p.to] || (p.bag && ids[p.bag.orderId]); })
      .sort(function (a, b) { return ovAt(a) - ovAt(b); });
  }
  /* @order — an order's family */
  function ovFamily(o) {
    var os = views().orders, byId = {}, byNum = {}; os.forEach(function (x) { byId[x.id] = x; byNum[x.number] = x; });
    var up = function (x) { return (x.parentId && byId[x.parentId]) || (x.bagOf && byNum[x.bagOf]) || (x.splitFrom && byNum[x.splitFrom]) || null; };
    var rootOf = function (x) { var seen = {}; while (x && !seen[x.id]) { seen[x.id] = 1; var u = up(x); if (!u) return x; x = u; } return x; };
    var r = rootOf(o); return os.filter(function (x) { return rootOf(x) === r; }).map(function (x) { return x.id; });
  }
  /* @order @render — a bag names the drop-off it came off, with a door to it */
  function ovParentHtml(o, v) {
    if (!o.bagOf) return '';
    var p = (o.parentId && v.orders.filter(function (x) { return x.id === o.parentId; })[0]) || v.orders.filter(function (x) { return x.number === o.bagOf; })[0];
    return '<p class="muted" style="margin-top:6px">🛍 Bag of #' + esc(o.bagOf) + (p && p.id !== o.id ? ' <button class="plain" data-act="ov-open" data-id="' + esc(p.id) + '" style="padding:3px 10px">Open ▸</button>' : '') + '</p>';
  }
  /* @order — the order a fact is about */
  function ovOrderOf(e) { var p = e.payload || {}; return (e.aggregate === 'orders' ? e.key : '') || p.orderId || (p.bag && p.bag.orderId) || p.from || ''; }
  /* @order @detail — who detailed each piece */
  function ovDetailers(o, fx, v) {
    var byId = {}, first = {}; v.orders.forEach(function (x) { byId[x.id] = x; });
    fx.forEach(function (e) { if (e.type !== 'order.detailed') return; ((e.payload || {}).lines || []).forEach(function (l) { if (l.lineId && !first[l.lineId]) first[l.lineId] = e; }); });
    return (o.lines || []).map(function (l) { if (l.detailByName) return { name: l.detailByName, at: l.detailAt || 0, store: o.detailStore != null ? o.detailStore : undefined };
      var e = l.lineId ? first[l.lineId] : null; if (!e) return null; var who = e.actor ? V2.employees.emp(v.staff, e.actor) : null, d = byId[e.key];
      return { name: who ? who.name : '', at: ovAt(e), store: d && d.detailStore != null ? d.detailStore : undefined }; });
  }
  /* @order @log @render — the order screen's 📜 History */
  function ovHistoryHtml(o, v) {
    var fx = ovFacts(o), byId = {}, late = V2.activity.lateOf(foldOnce('orders').notes); v.orders.forEach(function (x) { byId[x.id] = x; });
    var rows = fx.map(function (e) { var who = e.actor ? V2.employees.emp(v.staff, e.actor) : null, own = byId[ovOrderOf(e)] || o, d = ovDetail(e) + V2.activity.tooLateWords(late[e.id]);
      return { ts: ovAt(e), type: OV_WHAT[e.type] || e.type, emp: who ? who.name : '', ws: e.station === 'v1-import' || /^v1/.test(e.station || '') ? 'v1' : (e.station || ''), detail: own.number + (d ? ' · ' + d : '') }; });
    return '<div class="v1rep">' + ovKit(v).orderHistoryOf(o.id, rows, ovDetailers(o, fx, v)) + '</div>';
  }
  /* @order — one pickup kit per drawing of the order screen */
  var ovK = { v: null, k: null };
  /* @order — one pickup kit per drawing of the order screen, shared by its store line, Move store and History */
  function ovKit(v) { if (ovK.v !== v) { ovK.v = v; ovK.k = pkKit(v); } return ovK.k; }
  /* @order @store @render — the order screen's store line and its 🏪 Move store button */
  function ovStoreHtml(o, v, btn) {
    var k = ovKit(v), x = k.orderById[o.id];
    if (!x) return btn ? '<button class="plain">Move store</button>' : '<div class="muted">🏪 ' + esc(storeName(o.store)) + ' order</div>';
    return btn ? '<span class="v1rep">' + k.orderMoveStoreBtn(x, true) + '</span>' : '<div class="v1rep">' + k.orderStorePill(x) + '</div>';
  }
  /* @order @log — when a fact happened */
  function ovAt(e) { var p = e.payload || {}; return p.happenedAt || e.at || 0; }
  /* @order @log — one history row's details */
  function ovDetail(e) {
    var p = e.payload || {}, bits = [];
    if (p.bay) bits.push('bay ' + p.bay);
    if (p.cents != null) bits.push(money(p.cents)); if (p.method) bits.push(p.method + (p.cp && p.cp.last4 ? ' ····' + p.cp.last4 : '') + (p.checkNo ? ' #' + p.checkNo : ''));
    if (p.prepay) bits.push('prepay'); if (p.where) bits.push('at ' + p.where); if (p.promise) bits.push(V2.usdates.usDay(p.promise)); if (p.reason) bits.push('“' + p.reason + '”'); if (p.note) bits.push('“' + p.note + '”');
    if (p.lines) bits.push(p.lines.length + ' piece' + (p.lines.length !== 1 ? 's' : '')); if (p.pieces != null && e.type === 'order.received') bits.push(p.kind === 'washfold' ? '🧺 Wash & Fold' : p.pieces + ' pc');
    if (p.set) bits.push(V2.activity.ticketWords(p) || Object.keys(p.set).join(', '));   if (p.src) bits.push('copied from v1');
    return bits.join(' · ');
  }
  var ovFlag = null;
  /* @press @order — the pieces of an order at spotting, in ticket order, each with its place on the ticket */
  function spotPieces(o) { var a = (o && o.atSpot) || {}; return ((o && o.lines) || []).map(function (l, i) { return l.lineId && a[l.lineId] ? { l: l, i: i, at: a[l.lineId] } : null; }).filter(Boolean); }
  /* @press @detail — the pieces a detail's spotting timer sends to spotting as it is saved */
  function spotFromTimer(lines, o) { return (lines || []).filter(function (l) { return l.toSpot && l.lineId && !(o && o.atSpot && o.atSpot[l.lineId]) && !(o && V2.split.lineDone(o, l)); }).map(function (l) { return l.lineId; }); }
  /* @press @render — a piece's 🧴 At spotting chip */
  function spotChip(o, l) { return l && l.lineId && o && o.atSpot && o.atSpot[l.lineId] ? ' <span class="pill inprocess">🧴 At spotting</span>' : ''; }
  /* @press @rack — an order with a piece still at spotting is not ready */
  function spotHoldWhy(o) { var sp = spotPieces(o); return sp.length ? '🧴 ' + o.number + ' has ' + sp.length + ' piece' + (sp.length === 1 ? '' : 's') + ' at spotting (' + sp.map(function (x) { return 'Piece ' + (x.i + 1); }).join(', ') + ') — ' + ((o.bagOf || o.status === 'assembled' || o.status === 'ready') ? 'tap ✓ Done spotting when ' + (sp.length === 1 ? 'it is' : 'they are') + ' back, first' : 'scan ' + (sp.length === 1 ? 'it' : 'them') + ' onto a bay at Assembly, or tap ✓ Done spotting, first') : ''; }
  /* @press @order @render — a piece's spotting door on the order screen */
  function spotBtn(o, l, i) { if (!l || !l.lineId || o.voided || o.status === 'pickedup' || o.status === 'split') return '';
    if (o.atSpot && o.atSpot[l.lineId]) return ' <button class="plain" data-act="ov-spot" data-on="0" data-id="' + esc(o.id) + '" data-l="' + esc(l.lineId) + '" data-i="' + i + '">✓ Done spotting</button>';
    return (o.status === 'received' || o.status === 'detailed' || o.status === 'inprocess') && !V2.split.lineDone(o, l) ? ' <button class="plain" data-act="ov-spot" data-on="1" data-id="' + esc(o.id) + '" data-l="' + esc(l.lineId) + '" data-i="' + i + '">🧴 To spotting</button>' : ''; }
  /* @order @rack @pickup */
  var ovWhere = null;
  /* @order @rack @pickup — the pickup kit set for the order screen's ready doors */
  function ovReadyKit(v) { return pkKit(v, { state: { params: {}, screen: 'order', employeeId: op ? op.empId : null }, readyTextSend: function (o) { readyTextNow(o.id); },
    rackManual: function (oid) { ovWhere = oid; render(); }, logEvent: function (type, detail) { if (type !== 'Rack/Ready') rec('audit.noted', 'noted', { type: String(type || '').slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }, op ? op.empId : null); } }); }
  /* @order @rack @render — the order screen's ready doors */
  function ovReadyBtnHtml(o, st) { if (o.voided) return ''; if (st === 'received' || st === 'inprocess') return ovWhere === o.id ? '' : '<div class="row" style="margin-top:8px"><button class="plain" data-act="ov-markready" data-id="' + esc(o.id) + '">✅ Mark ready</button></div>';
    return st === 'detailed' || st === 'assembled' ? '<div class="row" style="margin-top:6px"><button class="plain" data-act="ov-inhands" data-id="' + esc(o.id) + '">🧍 In my hands — selling it now ▶</button></div>' : ''; }
  /* @order @pickup */
  window.orderReadyAtCounter = function (oid) { if (spotGate(oid)) return; ovReadyKit(views()).orderReadyAtCounter(oid); };
  /* @press @rack */
  function spotGate(oid) { var o = orderById(views(), oid), why = o ? spotHoldWhy(o) : ''; if (why) toast(why, true); return !!why; }
  /* @press @assemble */
  function spotNames(o, ids) { return (o.lines || []).map(function (l, i) { return ids.indexOf(l.lineId) >= 0 ? 'Piece ' + (i + 1) + ' (' + (l.hsl ? '🏷 ' + l.hsl + ' ' : '') + (l.desc || 'not detailed') + ')' : ''; }).filter(Boolean).join(', '); }
  /* @press @detail */
  function spotDoneWhy(o, ids) { var one = ids.length === 1; return spotNames(o, ids) + (one ? ' is' : ' are') + ' already ' + (o.status === 'assembled' ? 'assembled on ' + o.number + ' — un-assemble the ticket first (↩📦 Un-assemble on the order)' : 'in bay ' + (o.bay || '?') + ' — take ' + (one ? 'it' : 'them') + ' off the bay first (↩ out beside ' + (one ? 'it' : 'each') + ' at Assemble)'); }
  /* @order @rack */
  window.rackManual = function (oid) { ovWhere = oid; render(); };
  /* @split @order — can pieces be split off this ticket to a new one */
  function canSplitOff(o) { var st = o && o.status; return !!(o && !o.voided && st !== 'pickedup' && st !== 'split' && (o.lines || []).length >= 2); }
  /* @split @order @render */
  function splitOffForm(v, o, pre) {
    var st = o.status, anyDone = (o.lines || []).some(function (l) { return V2.split.lineDone(o, l); }), dflt = splitDefaultPromise(v, o);
    return '<form data-form="splitoff" data-id="' + esc(o.id) + '" style="margin-top:6px"><p class="muted" style="margin:0 0 6px">The <b>checked</b> pieces move to their own new ticket with a new promised date (e.g. one piece still needs spotting). The rest stay on <b>' + esc(o.number) + '</b>.</p>' +
      (o.lines || []).map(function (l, i) { var done = V2.split.lineDone(o, l); return '<label class="check" style="display:flex;gap:8px;align-items:center;padding:6px 0"><input type="checkbox" name="sp" value="' + i + '"' + (i === pre ? ' checked' : '') + '><span><b>Piece ' + (i + 1) + '</b> · ' + esc(l.desc || '—') + (l.hsl ? ' <span class="muted">' + esc(l.hsl) + '</span>' : '') + ' <span class="muted">' + money(l.cents || 0) + '</span>' + (st === 'inprocess' && !done ? ' <span class="warn">not assembled</span>' : '') + '</span></label>'; }).join('') +
      '<div class="row"><label class="check" style="display:flex;gap:8px;align-items:center;padding:6px 0"><input type="checkbox" name="tospot" checked> 🧴 They go to spotting <span class="muted">(back when each is scanned onto a bay at Assembly)</span></label></div>' +
      '<div class="row"><label>Why are they held?<input name="why" value="At spotting"></label><label>New promised date for the held pieces<input name="promise" type="date" value="' + esc(dflt) + '"></label></div>' +
      (anyDone ? '<div class="row" style="margin-top:6px"><label class="check"><input type="radio" name="mode" value="finished"> ✅ They are finished — keep them ready on their own ticket</label><label class="check"><input type="radio" name="mode" value="production"> 🔁 Back into production — redo these pieces</label></div>' : '') +
      '<div class="row" style="margin-top:8px"><button class="go">✂️ Split &amp; re-promise</button></div></form>';
  }
  /* @split @assemble */
  function asmCanSplit(o) { return canSplitOff(o) && (o.lines || []).filter(function (l) { return !l.happyBag; }).length >= 2; }
  /* @split @assemble */
  function asmLastGarment(o) { var pre = -1, open = -1; (o.lines || []).forEach(function (l, i) { if (l.happyBag) return; pre = i; if (!V2.split.lineDone(o, l)) open = i; }); return open >= 0 ? open : pre; }
  /* @split @assemble */
  function asmSplitTarget(v, o) { if (!o) return null; if (asmCanSplit(o)) return o;
    var kids = (o.childOrders || []).map(function (id) { return orderById(v, id); }).filter(asmCanSplit);
    return kids.length ? kids[kids.length - 1] : null; }
  /* @split @assemble @print — after a split is recorded */
  function splitAfter(before, kidId) {
    var fin = !!(tab === 'assemble' && before && before.bay && V2.rack.reassembling(before) && V2.rack.reassembled(orderById(views(), before.id))) && asmReassembled(before.id) === true;
    var vsp = views(); [kidId].concat(fin ? [] : [before.id]).forEach(function (pid) { var po2 = orderById(vsp, pid); if (po2) printTicket(po2, vsp, false, false); });
    return fin;
  }
  /* @split @order — a split-off order's default promise */
  function splitDefaultPromise(v, o) { var d = new Date(); d.setDate(d.getDate() + 1); var iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); try { return V2.quick.kitFor(v.pricebook, v.customers, { store: Number(o.store) || 1 }).promiseOpenISO(iso, Number(o.store) || 1); } catch (e) { return iso; } }
