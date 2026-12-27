/* @assemble @bag @order — assembly: promise dates, the screen and its buttons (src/app/31-assemble-screen.js) */
  /* @assemble — a date on this order's store's shop calendar */
  function asmOpenDay(o, iso) { var st = Number(o.store) || 1, v = views(); try { return V2.quick.kitFor(v.pricebook, v.customers, { store: st }).promiseOpenISO(iso, st); } catch (e) { return iso; } }
  /* @assemble @bag */
  function asmBagBay(oid) {
    var o = orderById(views(), oid); if (!o) return;
    var board = o.lines.filter(function (l) { return inBay(o, l); }).length, rest = o.lines.filter(function (l) { return !inBay(o, l); }).length;
    if (!board || !o.scanned.length) { toast('Nothing on this bay to bag yet', true); return; }
    if (!rest) { asmManual(oid); return; }
    var d = new Date(); d.setDate(d.getDate() + 7);
    asmS.ask = { kind: 'bagbay', orderId: oid, board: board, rest: rest, date: asmOpenDay(o, isoDate(d)) }; render();
  }
  /* @assemble @bag */
  function asmBagBayNew(oid) {
    var a = asmS.ask; if (!a || a.kind !== 'bagbay' || a.orderId !== oid) return;
    var wedsOnly = asmXKit(views()).bagBay().asmBagBayDate(oid, a.rest);
    var e = document.getElementById('asmnd'); if (e && a.date && !wedsOnly) e.value = a.date;
  }
  /* @assemble @bag */
  function asmManual(oid) {
    asmS.ask = null; var v = views(), o = orderById(v, oid), plan = V2.assembly.planManual(o, { maxSize: asmCtx(v).maxSize });
    if (!plan.length) { toast('Nothing on this bay to bag yet', true); return; }
    asmRecordBags(o, plan, 'always');
  }
  /* @assemble @order */
  function asmPromiseDate(o, nd) { var st = Number(o.store) || 1, v = views(), k = V2.quick.kitFor(v.pricebook, v.customers, { store: st });
    if (nd < isoDate(new Date())) { nd = k.promiseDefault(st); toast('📅 That date is already past — promised ' + k.fmtDayDate(nd) + ' instead'); }
    var hn = k.promiseClosedName(nd, st); if (hn) { nd = k.promiseOpenISO(nd, st); toast('📅 ' + hn + ' — promised ' + k.fmtDayDate(nd) + ' instead'); }
    if (asmIsRoute(v, o)) { var wd = k.snapToWed(nd); if (wd !== nd) { nd = wd; toast('🚚 Route orders go out on Wednesdays — promised ' + k.fmtDayDate(nd) + ' instead'); } }
    return nd; }
  /* @assemble @route */
  function asmIsRoute(v, o) { if (o.fulfill === 'counter') return false; if (o.fulfill === 'route') return true; var c = custOf(v)[o.custId]; return !!(c && c.route && String(c.route).trim()); }
  /* @assemble @bag @order — bag the bay and re-promise the rest on the date the shop's calendar allows */
  function asmRepromise(oid, nd) {
    var v = views(), o = orderById(v, oid); if (!o) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nd)) { toast('Pick a date', true); return; }
    nd = asmPromiseDate(o, nd);
    var rate = taxRate(v, o.store); if (rate == null) { toast('The price book has no sales tax for this store yet', true); return; }
    var unfound = o.lines.filter(function (l) { return !inBay(o, l); }); if (!unfound.length) { asmManual(oid); return; }
    asmS.ask = null;
    var v2 = views(), o2 = orderById(v2, oid), num = nextNumber(v2);
    var rem = V2.assembly.buildBagging(o2, [{ lineIds: unfound.map(function (l) { return l.lineId; }), kind: 'remainder', number: num, promise: nd }], { orders: v2.orders, rate: rate, newId: function () { return uid('o'); }, release: 'never', item: asmCtx(v2).item });
    if (!rem.length || !rec('order.bagged', o.id, rem[0])) return;
    asmCarry(oid);
    toast(unfound.length + ' piece(s) re-promised for ' + nd + ' as ' + num);
    if (!asmFinalize(oid, 'rule')) { render(); syncNow(); }
  }
  /* @assemble @order */
  function asmPromiseBox(oid) { var v = views(), o = orderById(v, oid); if (!o) return;
    window.__v1modal('<h2>📅 Change promised date</h2><p class="muted">' + esc(o.number) + '</p><form data-form="promise" data-id="' + esc(o.id) + '" class="row" style="margin-top:10px"><label>📅 Promise date<input name="promise" type="date" required min="' + esc(V2.promisedate.today()) + '" value="' + esc(o.promise || '') + '"></label><button class="plain">Change it</button></form>' + promChips(v, o) +
      '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button></div>'); }
  /* @press @assemble @render */
  function asmSpotCard(v, cust) {
    var rows = []; v.orders.forEach(function (x) { if (!x.voided && x.atSpot) spotPieces(x).forEach(function (s) { rows.push({ o: x, s: s }); }); });
    if (!rows.length) return '';
    rows.sort(function (a, b) { return (a.s.at.at || 0) - (b.s.at.at || 0); });
    return '<div class="card asm-proc"><div class="asm-proc-h">🧴 At spotting — ' + rows.length + ' piece' + (rows.length === 1 ? '' : 's') + '</div><table><tbody>' + rows.map(function (r) {
      return '<tr class="clickable" data-act="as-open" data-id="' + esc(r.o.id) + '"><td style="padding-left:12px">' + (r.s.l.hsl ? '🏷 ' + esc(r.s.l.hsl) : 'Piece ' + (r.s.i + 1)) + '</td><td><b class="num">' + esc(r.o.number) + '</b> <span class="muted">' + esc((custName(cust[r.o.custId]) || '').split(' ').slice(-1)[0]) + '</span><br><span class="muted" style="font-size:12px">' + esc(r.s.l.desc || '') + (r.s.at.via ? ' · ' + esc(r.s.at.via) : '') + '</span></td><td class="muted" style="font-size:12px">since ' + esc(new Date(r.s.at.at).toLocaleDateString([], { month: 'numeric', day: 'numeric' })) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }
  /* @assemble @screen — the Assemble screen */
  function renderAssemble() {
    var v = views(), cust = custOf(v), o = asmS.last ? orderById(v, asmS.last) : null, ctx = asmCtx(v), m = asmS.msg, html = '';
    html += '<div class="asm-st">';
    html += '<div class="card asm-scan"><form data-form="asmscan"><div class="asm-scan-top"><label for="asmscan">Scan Invoice or Garment ID — or type the heat-seal → Enter</label><span class="asm-scan-tools">' + asmXKit(v).voiceSelect() + '</span></div>' +
      '<input name="code" id="asmscan" autocomplete="off" inputmode="numeric" placeholder="scan / type HSL (8 digits, starts 1 or 2)"></form></div>';
    if (m && m.kind === 'bad') html += asmErrorDoors(v, m);
    else if (m && (m.kind === 'bay' || m.kind === 'bag')) {
      var mtx = String(m.text || '').split('\n');
      html += m.kind === 'bag'
        ? '<div class="asm-hero done"><div class="asm-hero-k">LOCATION OF ITEM</div><div class="asm-hero-n">✅ BAY ' + esc(m.bay || '—') + '</div><div class="asm-hero-w">READY TO BAG</div><div class="asm-hero-s">' + mtx.map(esc).join('<br>') + (m.count ? '<br>' + esc(m.count) : '') + '</div></div>'
        : '<div class="asm-hero"><div class="asm-hero-k">LOCATION OF ITEM</div><div class="asm-hero-n big">BAY ' + esc(m.bay || '—') + '</div><div class="asm-hero-w">put this piece in bay ' + esc(m.bay || '—') + '</div><div class="asm-hero-s">' + mtx.map(esc).join(' · ') + (m.count ? ' · ' + esc(m.count) : '') + '</div></div>';
    } else {
      if (m) html += '<div class="asm-info">' + esc(m.text) + '</div>';
      html += '<div class="asm-hero wait"><div class="asm-hero-k">LOCATION OF ITEM</div><div class="asm-hero-s">Scan a heat-seal — the bay number shows here, big</div></div>';
    }
    if (asmS.ask && asmS.ask.kind === 'bulk') { var a = asmS.ask, ob = orderById(v, a.orderId);
      html += '<div class="card"><h2>' + esc(ob ? ob.number : '') + ' — ' + a.garments + ' pieces. How should it come out?</h2><div class="row">' +
        '<button class="go" data-act="as-bulk-go" data-mode="auto" data-id="' + esc(a.orderId) + '">Split automatically — ' + a.bags + ' bags, ' + a.bags + ' invoices</button>' +
        '<button class="plain" data-act="as-bulk-go" data-mode="whole" data-id="' + esc(a.orderId) + '">Keep it whole — one bag, one invoice</button>' +
        '<button class="plain" data-act="as-bulk-go" data-mode="manual" data-id="' + esc(a.orderId) + '">Split it my way…</button><button class="plain" data-act="as-ask-cancel">Cancel</button></div></div>'; }
    if (asmS.ask && asmS.ask.kind === 'bulkspot') { var spa = asmSpotAskHtml(v, asmS.ask); if (spa) html += spa; else asmS.ask = null; }
    if (asmS.ask && asmS.ask.kind === 'bagbay') { var b = asmS.ask, obb = orderById(v, b.orderId);
      html += '<div class="card"><h2>Bag this bay — ' + esc(obb ? obb.number : '') + '</h2><p>Bagging <b>' + b.board + '</b> piece(s) from bay ' + esc(obb && obb.bay || '?') + '. <b>' + b.rest + '</b> still in production, promised <b>' + esc(obb && obb.promise || '—') + '</b>.</p>' +
        '<p><b>Change the promised date for the remaining ' + b.rest + '?</b></p><div class="row"><button class="plain" data-act="as-bagbay-keep" data-id="' + esc(b.orderId) + '">No — keep ' + esc(obb && obb.promise ? V2.usdates.usDay(obb.promise) : 'the date') + '</button>' +
        '<button class="go" data-act="as-bagbay-new" data-id="' + esc(b.orderId) + '">📅 Yes — set a new date</button><button class="plain" data-act="as-ask-cancel">Cancel</button></div></div>'; }
    if (asmS.pick) { var pk = asmS.pick, op = orderById(v, pk.orderId);
      if (op && op.status !== 'split') {
        var cand = op.lines.filter(function (l) { return !l.happyBag && !V2.assembly.isWashFold(l, ctx.item); });
        html += '<div class="card"><h2>Ticket ' + (op.childOrders.length + 1) + ' — check what goes on it</h2><p class="muted">' + cand.length + ' piece(s) left on ' + esc(op.number) + '. The checked pieces go out as their own bag with its own invoice; then you pick the next ticket.</p><div class="list">' +
          cand.map(function (l) { return asmPickRow(op, l, pk.checked[l.lineId]); }).join('') +
          '</div><div class="row" style="margin-top:10px"><button class="go" data-act="as-pick-bag">Bag the checked</button><button class="plain" data-act="as-pick-all">Everything left on ONE ticket</button><button class="plain" data-act="as-pick-cancel">Cancel</button></div></div>';
      } else asmS.pick = null;
    }
    html += '<div class="asm-cols"><div>';
    if (o) {
      var kids = o.childOrders.map(function (id) { return orderById(v, id); }).filter(Boolean), c0 = cust[o.custId] || {};
      var remOpen = (o.reminders || []).filter(function (r) { return !r.done; });
      html += '<div class="card asm-cur">' +
        '<div class="asm-cur-c"><b class="asm-cur-name">' + custNameLink(c0) + '</b>' + custPrefsLine(c0) + '</div>' +
        '<div class="asm-cur-num clickable" data-act="as-order" data-id="' + esc(o.id) + '" title="Open this order — edit pieces, see the history">' + esc(o.number) + ' 🔍</div>' +
        '<div class="asm-cur-c muted">Promise ' + esc(o.promise ? V2.usdates.usDay(o.promise) : '—') + ' · <span class="pill ' + o.status + ' clickable" role="button" tabindex="0" data-act="as-split" data-id="' + esc(o.id) + '" title="✂️ Split off piece(s) to a new ticket with a new promised date">' + esc(statusWord(o)) + ' ✂️</span>' + (o.bay ? ' · bay ' + o.bay : '') + '</div>' +
        '<div class="asm-cur-c" style="margin-top:6px"><button class="plain" data-act="as-order" data-id="' + esc(o.id) + '">🔍 Full order · edit / history</button></div>' +
        (live(o) ? '<div class="asm-cur-c" style="margin-top:6px"><button class="plain" data-act="as-promise" data-id="' + esc(o.id) + '">📅 Change promised date</button></div>' : '') +
        asmSplitPanel(v, o) +
        (remOpen.length ? '<div class="asm-rem"><b>🔔 ' + remOpen.length + ' ASSEMBLY REMINDER' + (remOpen.length > 1 ? 'S' : '') + '</b></div>' : '') +
        ((o.reminders || []).length ? o.reminders.map(function (r) { return tfixRem(o, r, ';margin-top:4px'); }).join('') : '') +
        o.lines.map(function (l, li) { var ib = inBay(o, l), door = deAsmRow(o, li);
          return '<div class="asm-pc"' + door + '><div class="row between"><b>' + (li + 1) + '. ' + esc(l.desc || '⚠ not detailed') + (door ? ' <span class="muted" style="font-size:11px">✏️</span>' : '') + '</b></div>' + (l.note ? '<div style="font-size:13px">📝 ' + esc(l.note) + '</div>' : '')   +
            '<div class="muted" style="font-size:12px">' + (l.hsl ? '🏷 ' + esc(l.hsl) + ' ' : '') + (l.happyBag ? '<span class="pill">rides the first bag</span>' : ib ? '<span class="pill asm-in">✓ in bay ' + (o.bay || '') + '</span> <button class="plain asm-out" data-act="as-unscan" data-id="' + esc(o.id) + '" data-line="' + esc(l.lineId) + '">↩ out</button>' : '<span class="pill asm-wait">' + (o.atSpot && o.atSpot[l.lineId] ? '🧴 at spotting' : 'not yet') + '</span>') + '</div></div>'; }).join('') +
        V2.detailedit.asmNote(o) + issuesNote(openIssues([o]), false) +
        (live(o) ? '<div class="row" style="margin-top:8px"><label style="flex:1">Add a reminder<input id="as-rem" autocomplete="off" placeholder="e.g. button missing — tell the counter"></label><button class="plain" data-act="as-rem-add" data-id="' + esc(o.id) + '">Add</button></div>' : '') +
        (kids.length ? '<p style="margin:10px 0 4px"><b>Bags made</b></p>' + kids.map(function (k) { return '<div class="muted">' + esc(k.number) + ' — ' + k.lines.length + ' pc · ' + (k.bagKind === 'remainder' ? 're-promised ' + esc(k.promise || '') : k.status + (k.where ? ' at ' + esc(k.where) : '')) + '</div>'; }).join('') : '') +
        (live(o) && o.lines.length && !o.bagOf ? '<div class="row" style="margin-top:10px"><button class="go" data-act="as-bagbay" data-id="' + esc(o.id) + '">Bag this bay now</button><button class="plain" data-act="as-mysplit" data-id="' + esc(o.id) + '">Split it my way</button></div>' : '') + '</div>';
    } else html += '<div class="card asm-cur"><p class="muted" style="text-align:center;margin:8px 0">Scan a garment to begin.<br>The order it belongs to will show here.</p></div>';
    var bays = v.orders.filter(function (x) { return V2.assembly.holdsBay(x); }).sort(function (x, y) { return x.bay - y.bay; }), dt0 = new Date(), tdy = dt0.getFullYear() + '-' + String(dt0.getMonth() + 1).padStart(2, '0') + '-' + String(dt0.getDate()).padStart(2, '0');
    html += '</div><div><div class="card asm-proc"><div class="asm-proc-h">Processing — ' + bays.length + ' in bays</div>' + (bays.length ? '<table><thead><tr><th style="padding-left:12px">Location</th><th>Invoice</th><th>Pieces</th></tr></thead><tbody>' + bays.map(function (x) { var late = x.promise && x.promise < tdy, cur = o && x.id === o.id;
        return '<tr class="clickable' + (cur ? ' asm-row-cur' : late ? ' asm-row-late' : '') + '" data-act="as-open" data-id="' + esc(x.id) + '"><td style="padding-left:12px"><b style="font-size:18px">' + x.bay + '</b></td><td><b class="num">' + esc(x.number) + '</b> <span class="muted" style="font-size:11px">' + esc((custName(cust[x.custId]) || '').split(' ').slice(-1)[0]) + '</span>' + (late ? ' <span class="pill asm-wait">late</span>' : '') + '</td><td class="num">' + x.scanned.length + ' / ' + garments(x).length + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted" style="padding:14px;margin:0">No open bays — scan a garment to start one (it takes the lowest free bay).</p>') + '</div>' + asmSpotCard(v, cust) + '</div></div>';
    html += asmListButtons(v) + '</div>';
    main(html);
    attnShow();
    if (!asmS.ask && !asmS.pick && !attnQ.length) setTimeout(function () { var s = document.getElementById('asmscan'); if (s && document.activeElement !== s && !typing() && !keysTopBox()) s.focus(); }, 0);    
  }
  /* @assemble @render */
  function asmListButtons(v) { var k = asmXKit(v).k, rushN = k.asmRushTodayCount(), dueN = k.asmDueRemainingCount();
    return '<div class="asm-btns"><div class="row" style="justify-content:center"><button class="go asm-rush" data-act="as-rush" style="background:' + (rushN ? '#e67e22' : '#9aa7b4') + '">⚡ Rush orders (' + rushN + ')</button></div>' +
      '<div class="row" style="justify-content:center"><button class="' + (asmS.bulk ? 'go asm-bulk-on' : 'plain') + '" data-act="as-bulk" title="One time: the next scan assembles that whole order, then scanning goes back to per-piece">' + (asmS.bulk ? '📦 Bulk ON — the next scan assembles the whole order' : '📦 Bulk: next scan = whole order') + '</button></div>' +
      '<div class="row" style="justify-content:center"><button class="plain" data-act="as-missing" title="Garments detailed but not yet scanned into a bay">❓ Show missing pieces</button><button class="plain" data-act="as-due">📅 Due today / overdue (' + dueN + ')</button><button class="plain" data-act="as-history">🕘 History</button><button class="plain" data-act="as-reset">↺ Reset</button></div></div>'; }
  /* @assemble */
  function asmResetAsk() {
    var who = op && op.tab === tab ? V2.employees.emp(views().staff, op.empId) : null;
    var run = function (emp) { var r = asmXKit(views(), emp).reset(function (m) { return window.confirm(m); }); if (!r) return; var ok = true; r.facts.forEach(function (f) { if (ok) ok = rec(f.type, f.key, f.payload, emp.id); });
        asmS.last = null; asmS.msg = null; asmS.ask = null; asmS.pick = null; toast(ok ? r.said : 'The reset stopped part-way — scan the next piece to see the bays', !ok); render(); syncNow(); };
    if (who) run(who); else pinAsk({ title: '↺ Reset assembly', sub: 'Every bay is cleared: the scanned pieces go back out and must be scanned again. Bags already made are not touched.', ok: 'Continue', gate: 'assembly reset', go: run });
  }
  /* @assemble — ↩ Take back out */
  function asmUnscanDo(id, lineId) {
    if (!rec('order.unscanned', id, { orderId: id, lineId: lineId, undo: true })) return;
    var o = orderById(views(), id), bay = o && o.bay, free = !!(o && bay && !o.scanned.length) && rec('order.bay', id, { orderId: id, bay: 0 });
    asmS.msg = { kind: 'info', text: 'Taken back out of bay ' + (bay || '') + ' — ' + (o ? o.scanned.length + ' of ' + garments(o).length + ' in the bay' : '') + (free ? ' · bay ' + bay + ' is free again' : '') };
  }
  /* @assemble @input — every Assemble button */
  function asmAct(act, b) {
    if (act === 'as-rush') { asmXKit(views()).k.asmRushToday(); return; }
    if (act === 'as-order') { window.routeOrder(b.dataset.id); return; }
    if (act === 'as-due') { asmXKit(views()).k.asmDueToday(); return; }
    if (act === 'as-reset') { asmResetAsk(); return; }
    if (act === 'as-history') { asmXKit(views()).k.asmHistory(); return; }
    if (act === 'as-bulk') { asmS.bulk = !asmS.bulk; render(); return; }
    if (act === 'as-missing') { deKit(views()).missing(); return; }
    if (act === 'as-rem-add') { var at = String((document.getElementById('as-rem') || {}).value || '').trim(); if (!at) { toast('Type the reminder first', true); return; } if (rec('order.reminder', b.dataset.id, { orderId: b.dataset.id, reminderId: uid('r'), text: at.slice(0, 500) })) { toast('Reminder added'); render(); syncNow(); } return; }
    if (act === 'as-open') { asmS.last = b.dataset.id; asmS.msg = null; render(); window.scrollTo(0, 0); return; }
    if (act === 'as-ask-cancel') { asmS.ask = null; render(); return; }
    if (act === 'as-bulk-go') { asmBulkGo(b.dataset.id, b.dataset.mode); return; }
    if (act === 'as-spot-back') { asmSpotBack(b.dataset.id); return; }
    if (act === 'as-spot-without') { asmSpotWithout(b.dataset.id); return; }
    if (act === 'as-bagbay') { asmBagBay(b.dataset.id); return; }
    if (act === 'as-promise') { asmPromiseBox(b.dataset.id); return; }
    if (act === 'as-bagbay-keep') { asmManual(b.dataset.id); return; }
    if (act === 'as-bagbay-new') { asmBagBayNew(b.dataset.id); return; }
    if (act === 'as-split') { asmS.split = asmS.split === b.dataset.id ? null : b.dataset.id; render(); return; }
    if (act === 'as-mysplit') { asmS.pick = { orderId: b.dataset.id, checked: {} }; asmS.last = b.dataset.id; render(); return; }
    if (act === 'as-pick-bag') { asmPickBag(false); return; }
    if (act === 'as-pick-all') { asmPickBag(true); return; }
    if (act === 'as-pick-cancel') { asmS.pick = null; render(); return; }
    if (act === 'as-unscan') { asmUnscanDo(b.dataset.id, b.dataset.line); render(); syncNow(); return; }
  }
  document.addEventListener('change', function (ev) { var t = ev.target; if (asmS.pick && t && t.dataset && t.dataset.pick) asmS.pick.checked[t.dataset.pick] = t.checked; });

  var rk = { pick: null, msg: null, manual: null, unrack: null, undo: null, sess: {} };
