/* @order @detail @fact — a ticket's page: promise dates, payment line, fixing a finished ticket (src/app/20-order-changes.js) */
  /* @order — the promise-date kit */
  function promKit(v) { return V2.promisedate.kitFor(v || views(), { toast: function (m) { toast(m); }, closeModal: function () { window.closeModal(); }, go: function () { render(); },
    record: function (oid, promise, was) { var p = { orderId: oid, promise: promise }; if (was) p.was = was; var ok = rec('order.promised', oid, Object.assign(p, (arguments[3] || {}).set), (arguments[3] || {}).by); if (ok) syncNow(); return ok; },
    moved: function (oid, typed, to, why) { tfix.keep = typed === to ? null : { id: oid, typed: typed, to: to, why: why, van: promKit().isRoute(oid) }; } }); }
  /* @order @detail */
  window.setDetailPromise = function (oid, d, stay) { if (det && det.fresh && det.fresh.id === oid) { draftPromKit(det.fresh).setPromise(oid, d, stay); return; } promKit().setPromise(oid, d, stay); };
  /* @order @route @render — the promise box's words and a route order's four Wednesday chips */
  function promChips(v, o) { return '<div class="v1rep">' + promKit(v).askHelp(o.id) + '</div>'; }
  /* @order @money — the order's money in a word or two, as the order screen says it */
  function ovPayTxt(o, v) { var st = o.voided ? 'voided' : o.status, mo = V2.prepay.orderMoney(v.money, o.id), open = V2.prepay.orderOpen(o, v.money);
    return st === 'pickedup' ? 'Paid' : (mo.paid > 0 && open <= 0) ? '✓ Prepaid' : mo.paid > 0 ? 'Deposit ' + money(mo.paid) + ' · bal ' + money(open) : (o.total ? 'Not paid' : ''); }
  /* @order @detail @nav */
  function ovGo(id) { var o = orderById(views(), id); if (!o) return;
    if (o.voided || o.status === 'split' || resvHeldBy()) { if (tab === 'detail' && !detLeaveTo('customers')) return; pick.cust = o.custId; pick.order = id; pick.card = null; render(); window.scrollTo(0, 0); return; }
    if (det && det.orderId !== id && !detSaveOnLeave()) return;
    detOpen(id, { look: true }); }
  /* @order @render — the order's stage bar */
  function ovStagesHtml(o) { var st = o.voided ? 'voided' : o.status, rank = OV_STAGES.map(function (x) { return x[0]; }).indexOf(st); var h = '';
    if (!o.voided && st !== 'split') h += '<div class="ov-stages">' + OV_STAGES.map(function (x, i) { return '<span class="' + (i < rank ? 'done' : i === rank ? 'now' : '') + '">' + x[1] + '</span>'; }).join('') + '</div>';
    return h; }
  var ovCust = { id: '', q: '' };
  /* @order @customer @render — the 👤 Change customer door */
  function ovCustHtml(o, v) {
    if (ovCust.id !== o.id) return '<div class="row" style="margin-top:8px"><button type="button" class="plain" data-act="ov-cust" data-id="' + esc(o.id) + '">👤 Change customer</button><span class="muted">this ticket is on the wrong person</span></div>';
    var cF = admCustFinder(), q = String(ovCust.q || '').toLowerCase().trim(), list = q.length < 2 ? [] : v.customers.filter(function (c) { return c.id !== o.custId && !c.retired && !c.mergedInto && cF.find(c, q); }).slice(0, 12);
    return '<div class="card" style="margin-top:8px;border:2px solid var(--line)"><div class="row between"><b>👤 Who does ' + esc(o.number) + ' belong to?</b><button type="button" class="plain" data-act="ov-cust-x">Cancel</button></div>' +
      '<input id="ovcq" value="' + esc(ovCust.q || '') + '" placeholder="🔎 name or phone…" autocomplete="off" style="width:100%;margin-top:6px">' +
      '<div class="list" style="margin-top:6px">' + (q.length < 2 ? '<p class="muted">Type 2 or more letters of their name, or their phone.</p>' : list.length ? list.map(function (c) { return '<div class="item"><span><b>' + esc(admCustName(c)) + '</b> <span class="muted">' + esc(fmtPh(((c.phones || [])[0] || {}).number || '')) + '</span></span><button type="button" class="plain" data-act="ov-cust-to" data-id="' + esc(o.id) + '" data-cid="' + esc(c.id) + '">move here ▸</button></div>'; }).join('') : '<p class="muted">No match.</p>') + '</div></div>';
  }
  var tfix = { id: '', f: {}, offer: null };
  /* @order @render */
  function tfixHtml(o, v) { return V2.ticketfix.keepHtml(o, tfix.keep) + V2.ticketfix.offerHtml(o, tfix, v.pricebook, v.customers) + V2.ticketfix.formHtml(o, v.customers.filter(function (c) { return c.id === o.custId; })[0], { open: tfix.id === o.id, f: tfix.f }); }
  /* @order @input */
  function tfixTyped(ev) { if (tfix.rem && ev && ev.target && ev.target.closest && ev.target.closest('form[data-form="tfixrem"]')) { tfix.rem.t = ev.target.value; return; } var t = ev && ev.target, f = t && t.closest ? t.closest('form[data-form="ticketfix"]') : null, n = f ? V2.boxes.nameOf(t) : '';   if (!n || f.dataset.id !== tfix.id) return; tfix.f[n] = t.type === 'checkbox' ? !!t.checked : t.value; }
  document.addEventListener('input', tfixTyped, true); document.addEventListener('change', tfixTyped, true);
  /* @order @permission @fact */
  function tfixSave(id) {
    var want = Object.assign({}, tfix.f), p0 = V2.ticketfix.plan(views(), id, want);
    if (p0.refused) { toast(p0.refused, true); return; } if (!p0.facts.length) { toast('Nothing was changed on ' + p0.number); return; }
    pinAsk({ title: '✏️ Change ' + p0.number + '?', sub: p0.said + '. No price changes.', ok: 'Save it', gate: 'fix ticket ' + p0.number, go: function (emp, v2) {
      var p = V2.ticketfix.plan(v2 || views(), id, want); if (p.refused) { toast(p.refused, true); return; }
      if (!p.facts.every(function (f) { return rec(f.type, f.key, f.payload, emp.id); })) { render(); return; }
      tfix = { id: '', f: {}, offer: p.offer ? Object.assign({ id: id, by: emp.id }, p.offer) : null };
      if (det && det.orderId === id) { var od = orderById(views(), id), bw = det.base; det.base = ''; if (od) detFollow(views(), od); if (det.base === '') det.base = bw; }
      toast('✏️ ' + p.number + ' · ' + p.said + (p.hints.length ? ' — ' + p.hints.join('. ') : '')); render(); syncNow(); } });
  }
  /* @order @assemble @detail @render */
  function tfixRem(o, r, css) {
    var ed = tfix.rem, ids = ' data-id="' + esc(o.id) + '" data-rem="' + esc(r.id) + '"';
    if (ed && ed.id === r.id && ed.o === o.id) return '<form data-form="tfixrem"' + ids + ' class="item" style="gap:8px;flex-wrap:wrap' + css + '"><label style="flex:1;min-width:200px">The reminder’s words<input name="text" maxlength="500" autocomplete="off" value="' + esc(ed.t) + '"></label><button class="go">Save the words</button><button type="button" class="plain" data-act="tf-rem-x">Cancel</button></form>';
    return '<div class="item" style="justify-content:flex-start;gap:10px' + css + '"><label style="display:flex;gap:10px;flex:1;align-items:center"><input type="checkbox" data-remdone="' + esc(r.id) + '" data-order="' + esc(o.id) + '"' + (r.done ? ' checked' : '') + '> <span' + (r.done ? ' class="muted" style="text-decoration:line-through"' : '') + '>' + esc(r.text) + '</span></label>' +
      '<button type="button" class="plain" data-act="tf-rem"' + ids + ' title="Change this reminder’s words">✎</button><button type="button" class="plain" data-act="tf-rem-del"' + ids + ' title="Take this reminder off the ticket">' + (tfix.armRem === o.id + '|' + r.id ? 'Tap again to take it off' : '✕') + '</button></div>';
  }
  /* @order @assemble @fact */
  function tfixRemSave(id, rid, text) {
    var v = views(), o = orderById(v, id), r = o ? (o.reminders || []).filter(function (x) { return x.id === rid; })[0] : null, t = text == null ? null : String(text).trim(); tfix.rem = null; if (!r) { toast('That reminder is no longer on the ticket', true); render(); return; }
    if (t === '') { toast('Type the words, or tap ✕ to take the reminder off', true); tfix.rem = { id: rid, o: id, t: '' }; render(); return; } if (t === r.text) { render(); return; }
    var on = v.orders.filter(function (x) { return x.id === id || (!x.voided && x.status !== 'pickedup' && (x.reminders || []).some(function (y) { return y.id === rid; })); }), ok = on.every(function (x) { var y = x.reminders.filter(function (z) { return z.id === rid; })[0], p = { orderId: x.id, reminderId: rid, done: t == null ? true : !!y.done, was: y.text }; if (t == null) p.removed = true; else p.text = t; return rec('order.reminderDone', x.id, p); });
    if (ok) { toast((t == null ? '🔔 Reminder taken off ' : '🔔 Reminder changed on ') + o.number + (on.length > 1 ? ' and ' + (on.length - 1) + ' more that carr' + (on.length > 2 ? 'y' : 'ies') + ' it' : '')); syncNow(); } render();
  }
  /* @order @nav */
  function tfixAct(act, b) {
    if (act === 'tf-rem-new') { if (det && det.newRem) { det.newRem.splice(Number(b.dataset.i), 1); detKeep(); } render(); return; }
    if (act === 'tf-rem' || act === 'tf-rem-x') { var ro = act === 'tf-rem' ? orderById(views(), b.dataset.id) : null, rr = ro ? (ro.reminders || []).filter(function (x) { return x.id === b.dataset.rem; })[0] : null; tfix.rem = rr ? { id: rr.id, o: ro.id, t: rr.text } : null; tfix.armRem = null; render(); return; }
    if (act === 'tf-rem-del') { var rk = b.dataset.id + '|' + b.dataset.rem; if (tfix.armRem !== rk) { tfix.armRem = rk; render(); return; } tfix.armRem = null; tfixRemSave(b.dataset.id, b.dataset.rem, null); return; }
    if (act === 'tf-keep' || act === 'tf-keep-x') { tfixKeep(act === 'tf-keep' ? b.dataset.id : ''); return; }
    if (act === 'tf-open') tfix = { id: b.dataset.id, f: {}, offer: null }; else if (act === 'tf-x') tfix = { id: '', f: {}, offer: null }; else if (act === 'tf-date-x') tfix.offer = null;
    else if (act === 'tf-date' && tfix.offer && tfix.offer.id === b.dataset.id) { var f = tfix.offer, n = 0; tfix.offer = null;
      f.ids.forEach(function (id) { var o = orderById(views(), id); if (!o || o.voided || o.status === 'pickedup' || (o.promise || '') !== f.was) return; if (promKit().put(id, f.date, f.was, { by: f.by })) n++; });
      if (n) toast('📅 Promised ' + promDay(f.date)); }
    render();
  }
  /* @order @permission @fact */
  function tfixKeep(id) {
    var k = tfix.keep, o = k && id ? orderById(views(), id) : null; if (!k || !id || !o) { tfix.keep = null; render(); return; }
    pinAsk({ title: '📅 Promise ' + o.number + ' for ' + promDay(k.typed) + '?', sub: (k.van ? 'The van goes out on Wednesdays, so tell the driver or the customer how it gets home.' : 'The shop’s calendar moves this date' + (k.why ? ': ' + k.why : '') + '.') + ' It is kept exactly as you typed it.', ok: '📅 Keep this date', need: V2.detailedit.KEEP_DATE_NEEDS, gate: 'keep date ' + o.number, go: function (emp, v2) {
      var o2 = orderById(v2 || views(), id); if (!o2 || o2.voided || o2.status === 'pickedup' || (o2.promise || '') !== k.to) { toast('⚠ ' + o.number + ' changed since. Look at its date again.', true); tfix.keep = null; render(); return; }
      if (promKit().put(id, k.typed, k.to, { set: { kept: true }, by: emp.id })) { toast('📅 ' + o.number + ' is promised ' + promDay(k.typed)); tfix.keep = null; } render(); } });
  }
  /* @order @render */
  function promDay(iso) { return V2.promisedate.kit({ S: function () { return { stores: [] }; } }).fmtDayDate(iso); }
  /* @order @screen @render — the order's doors */
  function ovDoorsHtml(o, v) {
    var st = o.voided ? 'voided' : o.status, h = '';
    if (!o.voided && st !== 'pickedup' && st !== 'split') {
      var sts = Object.keys(v.pricebook.stores || {}).map(function (k) { return v.pricebook.stores[k]; }).filter(function (x) { return !x.retired; });
      h += '<form data-form="movestore" data-id="' + esc(o.id) + '" class="row" style="margin-top:8px"><label>🏪 Store<select name="store">' + sts.map(function (x) { return '<option value="' + esc(x.storeId) + '"' + (String(x.storeId) === String(o.store) ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>' + ovStoreHtml(o, v, true) +
        (o.where !== OUT_TO_ALTER ? '<button type="button" class="plain" data-act="ov-alter" data-id="' + esc(o.id) + '">🧵 Out to alterations</button>' : '<span class="pill">🧵 out to alterations</span> <button type="button" class="plain" data-act="ov-altback" data-id="' + esc(o.id) + '">🏠 Back from alterations</button>') + '</form>';
    }
    h += tfixHtml(o, v);
    if (!o.voided) h += ovCustHtml(o, v);
    h += ovReadyBtnHtml(o, st);
    if (!o.voided && (st === 'assembled' || st === 'ready')) h += '<form data-form="unasm" data-id="' + esc(o.id) + '" class="row" style="margin-top:8px"><label>Why? <span class="muted">(on the history)</span><input name="why" placeholder="e.g. wet-press shirts need re-pressing"></label><button class="plain" style="color:var(--warn)">↩📦 Un-assemble — send back to production</button></form>';
    if (!o.voided && st === 'ready') h += '<div class="row" style="margin-top:8px"><button class="plain" style="color:var(--warn)" data-act="ov-unrack" data-id="' + esc(o.id) + '">↩️ Un-rack</button></div>';
    if (!o.voided && st === 'pickedup') h += '<form data-form="btp" data-id="' + esc(o.id) + '" class="row" style="margin-top:8px"><label>Reason<input name="why" placeholder="e.g. needs a re-clean"></label><button class="plain" style="color:var(--warn)">↩ Back into process</button></form>';
    if (o.backToProcess && st !== 'pickedup') h += '<p class="muted" style="margin-top:6px">↩ ' + (o.backToProcess.unassembled ? 'Un-assembled' : 'Back into process') + ' ' + esc(new Date(o.backToProcess.at).toLocaleString([], { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + (o.backToProcess.by ? ' by ' + esc(o.backToProcess.by) : '') + (o.backToProcess.reason ? ' — “' + esc(o.backToProcess.reason) + '”' : '') + (o.backToProcess.arCleared ? ' · ' + money(o.backToProcess.arCleared) + ' off A/R' : '') + '</p>';
    if (!o.voided && st !== 'pickedup' && st !== 'split') { var rkx = routeKit(v), ox = rkx.orderById[o.id]; if (ox && rkx.orderIsRoute(ox)) h += '<div class="row" style="margin-top:8px"><button type="button" class="plain" onclick="stopNoteAsk(' + jsArg(o.id) + ')">📝 Stop note</button>' + (o.stopNote ? '<span class="muted">📝 ' + esc(o.stopNote) + '</span>' : '<span class="muted">for the driver at the door — it prints on the manifest</span>') + '</div>'; }
    if (o.splitFrom || (o.splitTo && o.splitTo.length)) h += '<p class="muted" style="margin-top:6px">✂️ ' + (o.splitFrom ? 'Split from #' + esc(o.splitFrom) : '') + (o.splitFrom && o.splitTo && o.splitTo.length ? ' · ' : '') + (o.splitTo && o.splitTo.length ? 'pieces split off to ' + o.splitTo.map(function (n) { return '#' + esc(n); }).join(', ') : '') + '</p>';
    h += ovParentHtml(o, v);
    if (canSplitOff(o)) h += '<details class="ov-split" style="margin-top:8px"><summary class="plain">✂️ Split off piece(s) to a new ticket</summary>' + splitOffForm(v, o, -1) + '</details>';
    if (!o.voided && st === 'ready') { var pkO = pkKit(v), pkB = pkO.orderById[o.id] ? pkO.pickupSplitBtn(pkO.orderById[o.id], o.id) : ''; if (pkB) h += '<div class="v1rep pk-v1" style="margin-top:8px">' + pkB + '</div>'; }
    return h;
  }
