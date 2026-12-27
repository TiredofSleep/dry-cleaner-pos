/* @quick @intake @bag — the quick drop: taking bags in, adding to a ticket, rush dates, happy bags (src/app/17-quick-drop.js) */
  /* @quick @intake */
  function quickKit(v) { var minted = []; return V2.quick.kitFor(v.pricebook, v.customers, { store: Number(store()) || 1, window: window, uid: function () { return uid('o'); },
    number: function (sid) { var num = V2.numbers.kitFor(v.orders.concat(minted), { band: numBand(), v1: v.pricebook.numbering === 'v1', logEvent: function (a, b) { toast(a + ' — ' + b, true); } }).next(sid); minted.push({ number: num }); return num; } }); }
  /* @quick @intake @render — the Quick intake form on a customer's card */
  function quickForm(c, v) {
    if (qk.cid !== c.id) qk = { cid: c.id, f: quickKit(v).formDefaults(c.id) };
    var f = qk.f, route = !!(c.route && String(c.route).trim()), pd = f.promise || quickKit(v).promiseFor(c.id, f);
    return intakeQuickNotes(c, v) + '<form data-form="neworder" data-id="' + esc(c.id) + '" class="quick">' + intakeQuickBar(c) + '<div class="qk-grid">' +
      '<label>① 👕 Press<input name="press" type="number" min="0" max="999" inputmode="numeric" value="' + esc(f.press == null ? '' : f.press) + '" placeholder="0"></label>' +
      '<label>② 🏠 Household<input name="hh" type="number" min="0" max="99" inputmode="numeric" value="' + esc(f.hh == null ? '' : f.hh) + '" placeholder="0"></label>' +
      '<label class="qk-wf">③ 🧺 Wash &amp; Fold<span class="qk-wfbox"><input name="wf" type="checkbox"' + (f.wf ? ' checked' : '') + ' data-act="qk-tick"> a bag to weigh</span></label></div><div class="row qk-ticks">' +
      '<label class="tick"><input name="rush" type="checkbox"' + (f.rush || c.noRushCharge ? ' checked' : '') + (c.noRushCharge ? ' disabled' : '') + ' data-act="qk-tick"> ⚡ Rush' + (c.noRushCharge ? ' <span class="pill ready">free rush</span>' : '') + '</label>' +
      '<label class="tick"><input name="alt" type="checkbox"' + (f.alt ? ' checked' : '') + ' data-act="qk-tick"> ✂ Alterations</label>' +
      (route ? '<label class="tick"><input name="counter" type="checkbox"' + (f.counter ? ' checked' : '') + ' data-act="qk-tick"> 🏪 They\'ll collect it here</label>' : '') + '</div>' +
      '<div class="row"><label>📅 Promise date' + (route && !f.counter ? ' <span class="pill">🚚 the Wednesday run</span>' : '') + '<input name="promise" type="date" value="' + esc(pd) + '"></label>' +
      '<label style="flex:1">Comment (prints on every ticket)<input name="note" autocomplete="off" value="' + esc(f.comment || '') + '" placeholder="e.g. hem the left leg 1/2 inch"></label><button class="go">Take in</button></div></form>';
  }
  /* @quick @input — reads the Quick form's counts and ticks into numbers and yes / no */
  function quickRead(form) { var d = formRead(form); return { press: Math.max(0, parseInt(d.get('press'), 10) || 0), hh: Math.max(0, parseInt(d.get('hh'), 10) || 0), wf: d.get('wf') ? 1 : 0, rush: !!d.get('rush'), alt: !!d.get('alt'), counter: !!d.get('counter'), promise: String(d.get('promise') || ''), comment: String(d.get('note') || '').trim().slice(0, 2000) }; }
  /* @quick @input — the form as it stands, to draw it again */
  function quickKeepRead(form) { var d = formRead(form), nf = quickRead(form); if (String(d.get('press') || '') === '') nf.press = null; if (String(d.get('hh') || '') === '') nf.hh = null; return nf; }
  /* @quick @intake @input — the Quick form keeps what is typed, keystroke by keystroke, where every redraw draws it from */
  function quickKeepTyped(e) {
    var t = e && e.target, f = t && t.closest ? t.closest('form[data-form="neworder"]') : null; if (!f || qk.cid !== f.dataset.id) return;
    var d = formRead(f), nf = quickKeepRead(f);
    nf.comment = String(d.get('note') || '').slice(0, 2000); nf.promise = t === byName(f, 'promise') ? nf.promise : (qk.f.promise || '');
    qk.f = nf;
  }
  document.addEventListener('input', quickKeepTyped, true); document.addEventListener('change', quickKeepTyped, true);
  /* @store @intake @tax — the 🏪 pickup-store ask */
  function pickupAskBox(theirs, act) {
    cardBox('<div style="font-size:36px">🏪</div><h2>' + esc(storeName(theirs)) + ' customer at the ' + esc(storeName(store())) + ' counter</h2><p><b>Make ' + esc(storeName(store())) + ' their store, or which store will they pick this one up at?</b></p>' +
      '<p class="muted">The order goes to the store they pick it up at: its sales tax and invoice, and at assembly its tickets print for that store so the clothes go there.</p><div class="row" style="justify-content:center;flex-wrap:wrap;gap:8px">' +
      '<button class="go" data-act="' + act + '" data-s="' + esc(store()) + '" data-main="1">🏠 Make ' + esc(storeName(store())) + ' their store</button>' +
      '<button class="plain" data-act="' + act + '" data-s="' + esc(store()) + '">Just this order here</button><button class="plain" data-act="' + act + '" data-s="' + esc(theirs) + '">' + esc(storeName(theirs)) + ' — their store</button><button class="plain" data-act="card-close">Cancel</button></div>');
  }
  /* @customer @store @fact — the 🏪 box's "Make <here> their store" */
  function mainStoreHere(cid) { var st = String(store()); if (!rec('customer.edited', cid, { custId: cid, set: { store: st }, log: { type: 'Customer edited', detail: 'Main store changed to ' + storeName(st) + ' at the counter' } })) return false; toast('🏠 ' + storeName(st) + ' is now their store'); syncNow(); return true; }
  /* @quick @intake @store — the Quick ask taken in */
  function quickTake(cid, f, pickStore) {
    var v = views(), k = quickKit(v), same = f && !f.second && !qk.hb ? quickSameDay(v, cid, f) : null;
    if (same) { qkSecond = { cid: cid, f: f, pickStore: pickStore }; quickSecondAsk(v, same, f); return; }
    var r = k.take(cid, f, pickStore);
    if (r.refused) { toast(r.refused, true); return; }
    if (r.ask) {
      qkPick = { cid: cid, f: f };
      pickupAskBox(r.ask.store, 'qk-store');
      return;
    }
    var made = [];
    r.orders.forEach(function (o) {
      var pl = { orderId: o.id, number: o.number, custId: cid, store: String(o.storeId), pieces: o.pieceCount, promise: o.promise, rush: !!o.rush, kind: o.kind };
      if (o.alterations) pl.alterations = true;
      if (!rec('order.received', o.id, pl)) return;
      if (o.fulfill) rec('order.set', o.id, { orderId: o.id, set: { fulfill: o.fulfill } });
      if (o.rungStore != null && Number(o.rungStore) !== Number(o.storeId)) rec('order.set', o.id, { orderId: o.id, set: { rungStore: Number(o.rungStore) } });
      if (o.comments) rec('order.noted', o.id, { orderId: o.id, note: String(o.comments).slice(0, 2000) });
      made.push(o);
    });
    r.notes.forEach(function (t) { toast(t); });
    if (!made.length) { render(); return; }
    qk = { cid: null, f: {} };
    qkFoldAfterTakeIn(cid);
    var nt = r.notify ? intakeText(r.notify.kind, r.notify.body, cid, made.map(function (o) { return o.id; })) : { sent: false, reason: 'no customer' };
    render(); intakeKit(views()).quickDone(made, cid, nt); syncNow();
  }
  /* @quick @order */
  function quickSameDay(v, cid, f) {
    var day = new Date().toDateString(), here = String(store()), kinds = [];
    if (f) { if (f.press > 0) kinds.push('press'); if (f.hh > 0) kinds.push('household'); if (f.wf) kinds.push('washfold'); }
    var mine = (v.orders || []).filter(function (o) { return o && o.custId === cid && !o.voided && o.status === 'received' && o.kind !== 'express' && o.receivedAt && new Date(o.receivedAt).toDateString() === day &&
      String(o.rungStore != null ? o.rungStore : o.store) === here && (!kinds.length || kinds.indexOf(o.kind || 'press') >= 0) && !(f && f.counter && o.fulfill === 'route'); });
    mine.sort(function (a, b) { return (b.receivedAt || 0) - (a.receivedAt || 0); });
    return mine[0] || null;
  }
  /* @quick @render — the Happy Bag's question for a counted drop-off */
  function quickSecondAsk(v, o, f) {
    f = f || {}; var c = (v.customers || []).filter(function (x) { return x.id === o.custId; })[0] || {}, at = o.receivedAt ? new Date(o.receivedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
    var n = (f.press || 0) + (f.hh || 0), typed = [n ? n + ' piece' + (n === 1 ? '' : 's') : '', f.wf ? '🧺 a bag to weigh' : '', f.alt ? '✂ alterations' : '', f.rush ? '⚡ rush' : '', f.comment ? '“' + esc(String(f.comment).slice(0, 80)) + '”' : ''].filter(Boolean).join(' · ');
    var carries = (f.comment ? 'the note typed here' : '') + (f.alt && !o.alterations ? (f.comment ? ' and ' : '') + 'the ✂ alterations mark' : ''), stays = 'its piece count' + (f.rush && !o.rush ? ', ⚡ rush' : '') + ' and promise stay as they are';
    cardBox('<div style="font-size:38px">🧾</div><h2>Same ticket, or a new one?</h2><p class="muted" style="margin:6px 0 2px">' + esc(((c.first || '') + ' ' + (c.last || '')).trim() || c.business || 'This customer') + ' already has a ticket taken in today, not detailed yet:</p>' +
      '<p style="margin:0 0 4px"><b>' + esc(o.number) + '</b> · taken in ' + esc(at) + ' · ' + (o.pieces || 0) + ' piece' + (o.pieces === 1 ? '' : 's') + (o.alterations ? ' · ✂ alterations' : '') + (o.rush ? ' · ⚡ rush' : '') + (o.note ? ' · “' + esc(String(o.note).slice(0, 80)) + '”' : '') + '</p>' +
      (typed ? '<p style="margin:0 0 4px">Typed here: ' + typed + '</p>' : '') +
      '<p class="muted" style="font-size:13px;margin:8px 0 12px">A separate drop-off gets its own ticket. <b>Same ticket</b> adds ' + (carries || 'nothing typed here') + ' to ' + esc(o.number) + ' — ' + stays + ', and Detail counts every piece.</p>' +
      '<div class="row" style="justify-content:center;gap:8px;flex-wrap:wrap"><button class="go" data-act="qk-new">🧾 A new ticket — take it in</button>' +
      '<button class="plain" data-act="qk-same" data-id="' + esc(o.id) + '">📂 Same ticket — add to ' + esc(o.number) + '</button><button class="plain" data-act="card-close">Cancel</button></div>');
  }
  /* @quick @order @fact — "📂 Same ticket" */
  function quickAddToTicket(o, f) {
    var did = [], typed = String((f && f.comment) || '').trim();
    if (typed && rec('order.noted', o.id, { orderId: o.id, note: ((o.note ? String(o.note) + ' · ' : '') + typed).slice(0, 2000) })) did.push('note');
    if (f && f.alt && !o.alterations && rec('order.set', o.id, { orderId: o.id, set: { alterations: true } })) did.push('alterations');
    return did;
  }
  /* @quick @customer — a customer's card opened FRESH */
  function qkFresh(cid) { if (tab === 'customers' && pick.cust === cid) return; if (qk.hb && qk.cid === cid) return; qk = { cid: null, f: {} }; if (custQk.auto) custQk = { cid: null, v: null }; }
  /* @quick @print @bag */
  window.quickFinish = function (ids, withCustomer) { intakeKit(views()).finish(ids, withCustomer); };
  /* @print @switch @intake */
  function intakePrintMany(list) {
    var v = views(), pk = V2.print.kitFor(v.pricebook, v.customers);
    var out = []; list.forEach(function (x) { var qd = pk.printQrPayload(x.text, ''), o = /^ALT-/i.test(qd || '') ? v.orders.filter(function (y) { return y && y.number === qd.slice(4) && y.alterations; })[0] : null;
      if (o && Number(o.pieces) > 1) V2.altpieces.altPieceTickets(x.text, o.number, o.pieces).forEach(function (t) { out.push({ text: t.text, qrData: t.qrData, store: x.store, copies: 1 }); });
      else out.push({ text: x.text, qrData: qd, store: x.store, copies: x.copies || 1 }); });
    if (!printOn()) { showTicket({ text: out.map(function (x) { return x.text; }).join('\n\n- - - - - - - - - - - -\n\n'), rack: '', qr: '' }, 'Printing is OFF on this tablet — nothing was sent to a printer; turn it on in Settings. This is what it would print.'); return; }
    out.forEach(function (x) { sendToPrinter({ text: x.text, rack: '', qr: x.qrData ? qrPngDataURL(x.qrData) : '', qrData: x.qrData, store: pk.storeFamily(Number(x.store)), copies: x.copies }, true); });
  }
  /* @render */
  function intakeModal(h) { window.__v1modal(/onclick="closeModal\(\)"/.test(h) ? h : h + '<div class="row" style="justify-content:flex-end;margin-top:10px"><button class="plain" onclick="closeModal()">Close</button></div>'); }
  /* @quick @input — the Quick form's Comments text */
  function intakeComment() { var n = byName(document.querySelector('form[data-form=neworder]'), 'note'); return n ? String(n.value || '').trim().slice(0, 2000) : undefined; }
  /* @bag @intake — the Quick form's Rush tick and promise date, for the 📦 Happy Bag */
  function intakeRushDate() { var f = document.querySelector('form[data-form=neworder]'), r = byName(f, 'rush'), p = byName(f, 'promise'); return { rush: r ? !!r.checked : undefined, promise: p ? String(p.value || '') : undefined }; }
  /* @bag @intake — the Happy Bag kit */
  function hbKit(v, extra) {
    var x = extra || {}, me = op ? V2.employees.emp(v.staff, op.empId) : null, minted = [], rd = intakeRushDate();
    return V2.happybag.kitFor(v, { store: Number(store()) || 1, window: window, comment: x.comment !== undefined ? x.comment : intakeComment(), rush: rd.rush, promise: rd.promise, uid: function () { return uid('o'); },
      number: function (sid) { var num = V2.numbers.kitFor(v.orders.concat(minted), { band: numBand(), v1: v.pricebook.numbering === 'v1', logEvent: function (a, b) { toast(a + ' — ' + b, true); } }).next(sid); minted.push({ number: num }); return num; },
      modal: function (h) { intakeModal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); }, go: function (s, p) { window.go(s, p); },
      startQuick: function (cid, opts) { hbOpenQuick(cid, opts); }, customerCard: function (cid) { searchOpenCust(cid); }, newDetailOrder: function (cid) { window.newDetailOrder(cid); },
      pickupOffer: function (cid) { return hbPickupOffer(cid); },
      onSave: saveAs(function () { return me ? me.id : null; }, { then: function (facts) { var tf = facts.filter(function (f) { return f.type === 'order.received'; })[0]; if (tf) { qk = { cid: null, f: {} }; qkFoldAfterTakeIn((tf.payload || {}).custId); } } }),
      notify: function (kind, body, cid, oids) { return intakeText(kind, body, cid, oids); },
      printText: function (text, sid) { sendToPrinter({ text: text, rack: '', qr: '', store: V2.print.kitFor(v.pricebook, v.customers).storeFamily(Number(sid)), copies: 1 }, false); },
      printRaw: function (text, sid) { sendToPrinter({ text: text, rack: '', qr: '', store: V2.print.kitFor(v.pricebook, v.customers).storeFamily(Number(sid)), copies: 1 }, true); } });
  }
  /* @bag @pickup */
  function hbPickupOffer(cid) {
    var v = views(), ids = V2.pickup.pickupReadyIds(v.orders, cid); if (!ids.length) return null;
    var pcs = 0; v.orders.forEach(function (o) { if (ids.indexOf(o.id) >= 0) pcs += (o.lines || []).length || Number(o.pieces) || 0; });
    var d = pkDueNow(cid); return { orders: ids.length, pieces: pcs, due: d && d.open > 0 ? money(d.pay) + ' due' : 'nothing due now' };
  }
  /* @sms @intake — the drop-off */
  function intakeText(kind, body, cid, oids) {
    var v4 = views(), d = V2.texts.notifyText(kind, body, cid, v4.pricebook, v4.orders, v4.customers, v4.money), c4 = v4.customers.filter(function (x) { return x.id === cid; })[0];
    textOut(kind, cid, d, oids, function (st, why) { intakeTextSaid(st === 'sent' ? 'Text sent to ' + ((c4 && c4.first) || '') : st === 'queued' ? '🌙 Quiet hours — the text goes after 8 AM' : st === 'waiting' ? TEXT_WAIT_WORDS : st === 'off' ? 'No text — texting is switched off on the hub. Ask the owner to turn it back on.' : 'No text — ' + (why || st)); });
    return d.sent ? { sent: false, reason: 'sending…' } : { sent: false, reason: d.reason };
  }
  /* @sms @render — writes what happened to the text into the intake popup's 📲 line */
  function intakeTextSaid(said) { var box = document.getElementById('formbox'); if (!box) return; var ps = box.querySelectorAll('p'); for (var i = 0; i < ps.length; i++) { var h = ps[i].innerHTML, at = h.indexOf('📲'); if (at < 0) continue; ps[i].innerHTML = h.slice(0, at) + '📲 ' + esc(said) + (/\.\s*$/.test(h) ? '.' : ''); return; } }
  /* @bag @quick @nav — opens a customer's Quick form, the Happy Bag already chosen when they came in by a bag tag */
  function hbOpenQuick(cid, opts) { window.closeModal(); qk = { cid: cid, f: quickKit(views()).formDefaults(cid), hb: !!(opts && opts.hb) }; searchOpenCust(cid); window.scrollTo(0, 0); }
  /* @bag @intake */
  window.bagSecondGo = function (cid, mode) { hbKit(views()).bagSecondGo(cid, mode); };
  /* @quick @bag @render — the line above Quick's counts */
  function intakeQuickBar(c) {
    if (qk.cid === c.id && qk.hb) return '<div class="row between" style="margin:0 0 8px;background:#eef6ff;border:2px solid #1666b0;border-radius:8px;padding:10px 12px;gap:8px;color:#11497f"><div><b style="font-size:17px">🎒 Happy Bag</b> <span class="muted">— scanned from their tag · no count, no ticket, we text them</span></div><button type="button" class="go" data-act="in-hb" data-id="' + esc(c.id) + '">Finish <span style="opacity:.85;font-size:11px">F12</span></button></div>';
    return '<div class="row" style="margin:0 0 8px;gap:8px;flex-wrap:wrap"><button type="button" class="go" data-act="in-detnow" data-id="' + esc(c.id) + '">👕 Detail now (skip counting)</button><button type="button" class="go" data-act="in-hb" data-id="' + esc(c.id) + '">📦 Happy Bag — no count, no ticket (just text them)</button></div>';
  }
  /* @bag @scan — could this text be an HB bag tag */
  function hbTagLike(q) { return /h[\s-]*b/i.test(String(q || '')); }
  /* @bag @scan @permission — a bag tag scanned on Home */
  function hbHomeScan(q) { if (!hbTagLike(q)) return false; var k = hbKit(views()), c = k.matchBagCode(q); if (!c) return false;
    pinAsk({ title: 'Bag tag ' + String(q).toUpperCase() + ' — your PIN', sub: 'What you do here is written down under your name.', ok: 'Open', gate: 'home scan',
      go: function (emp) { leaveTab('customers'); op = { empId: emp.id, tab: 'customers' }; tab = 'customers'; hbKit(views()).bagScan(q, 'quick'); } });
    return true; }
