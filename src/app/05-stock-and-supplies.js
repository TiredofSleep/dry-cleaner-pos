/* @owner @bag @permission — inventory, supplies, and the owner's list of things to decide (src/app/05-stock-and-supplies.js) */
  /* @bag @drawer */
  window.drawerProdDo = function () { var k = prodKit(views(), closerNow()), r = k.drawerProdDo(); render(); return r; };
  /* @bag @permission */
  window.closeGroupAsk = window.recordDayOpenAsk = function () { toast('🎒 Bags close by themselves now — when the drawer closes here, or at night. To change a set: Admin → Production (merge, or move its day).'); };
  /* @bag @drawer @print */
  window.drawerProdAsk = function () { var k = prodKit(views(), closerNow()), today = isoDate(new Date());
    var waiting = Object.keys(k.pendingBatchCounters()).length > 0, closedToday = (k.DB.batches || []).some(function (b) { return b && b.closedAt && isoDate(new Date(b.closedAt)) === today; });
    if (!waiting && !closedToday) return; k.drawerProdDo(); render(); };
  var supOrder = {};
  var invState = { inv: null, invGroup: null };
  /* @inventory — the rack-count kit */
  function invKit(v) { var e = admEmp(v); var k = V2.inventory.kitFor(v, logFold('inventory_'), { store: Number(store()) || 1, inv: invState.inv, invGroup: invState.invGroup, window: window, can: function (r) { return admCan(v, r); }, empName: function () { return e ? e.name : ''; }, localStorage: window.localStorage,
    go: function () { invState.inv = k.state.inv; invState.invGroup = k.state.invGroup; adm.sub = 'inventory'; render(); setTimeout(function () { var s = document.getElementById('invscan'); if (s) s.focus(); }, 0); }, toast: function (m) { toast(m); }, backBar: function (t) { return '<h2>' + t + '</h2>'; },
    printText: function (text) { sendToPrinter({ text: text, rack: '', qr: '', store: Number(store()) || 1, copies: 1 }, true); },
    onSave: saveAs(function () { return e ? e.id : null; }) }); return k; }
  ['invSetGroup', 'invSetStore', 'invStart', 'invReset', 'invToggle', 'invScan', 'invFinish'].forEach(function (fn) { window[fn] = function () { var v = views(); if (!admEmp(v)) return; var k = invKit(v); return k[fn].apply(null, arguments); }; });
  /* @inventory @print @switch */
  window.invMissingText = function (m) { return invKit(views()).invMissingText(m); }; window.printText = function (t) { invKit(views()); window.__v1modal('<pre style="white-space:pre;font:13px/1.35 ui-monospace,monospace">' + esc(t) + '</pre><div class="row"><button class="plain" onclick="closeModal()">Close</button></div>'); };
  Object.defineProperty(window, 'state', { configurable: true, get: function () { return { inv: invState.inv }; } });
  /* @input */
  function askBox(o, cb) { keysKit().askText(o, cb); }
  /* @supplies — the supplies kit */
  function supKit(v) { var e = admEmp(v); return V2.supplies.kitFor(logFold('supplies_'), { store: Number(store()) || 1, orderState: supOrder, window: window, document: document, can: function (r) { return admCan(v, r); }, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); }, go: function () { render(); },
    empName: function () { return e ? e.name : ''; }, wsName: function () { return S.id; }, val: function (id) { var el = document.getElementById(id); return el ? String(el.value || '') : ''; }, askText: askBox, confirm: function (m) { return window.confirm(m); },
    smsSend: function (to, body, kind) { textOut(kind || 'supply-order', 'supplier', { sent: true, to: String(to || '').replace(/\D/g, '').slice(-10), body: body }, [], function (st, why) { supOwnerCopy(to, body, kind, st, why, e ? e.name : ''); if (st === 'waiting') toast('📶 No internet — the text to the supplier goes by itself once this tablet is back online; the order is kept on file'); else if (st !== 'sent') toast(st === 'off' ? 'Texting is switched off on the hub — the order is kept on file here; text it once texting is back on' : 'The text did not go: ' + (why || st) + ' — the order is kept on file', true); }); },
    onSave: saveAs(function () { return e ? e.id : null; }) }); }
  /* @supplies @email */
  /* @supplies @email @error — a supply order's owner copy that did not go, reported */
  function supCopyNote(x) { try { errK().errNote('error', 'The owner e-mail copy of a supply order did not go: ' + String((x && x.message) || x || 'no answer').slice(0, 200), 'supOwnerCopy', null, null, ''); } catch (e) {} }
  /* @supplies @email — the supply order */
  function supOwnerCopy(to, body, kind, st, why, who) {
    var first = String(body || '').split('\n')[0].replace(/^Supply order for /, '').replace(/:$/, '').trim(), num = String(to || '').replace(/\D/g, '').slice(-10);
    var how = st === 'sent' ? 'Texted to ' : st === 'queued' || st === 'held' ? 'Waiting to text (quiet hours) to ' : st === 'waiting' ? 'Waiting for the internet (it goes once the tablet is back online) to ' : 'NOT texted (' + (st === 'off' ? 'texting is switched off on the hub' : (why || st || 'no answer')) + ') to ';
    var text = String(body || '') + '\n\n' + how + (num.length === 10 ? '(' + num.slice(0, 3) + ') ' + num.slice(3, 6) + '-' + num.slice(6) : num) + (who ? ' · by ' + who : '') + ' · ' + (S && S.id ? S.id : '') + (kind === 'supply-order-copy' ? ' · a copy of an earlier order, re-sent' : '');
    try { fetch('/v2/email', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, toOwner: true, subject: V2.shop.SHORT + ' supply order' + (kind === 'supply-order-copy' ? ' (copy re-sent)' : '') + (first ? ' — ' + first : ''), text: text }) })
      .then(function (r) { return r.json(); }).then(function (j) { if (!j || !j.ok) supCopyNote(j && (j.error || (j.off ? 'e-mail is switched off on the hub' : ''))); }, function (x) { supCopyNote(x); }); } catch (x) { supCopyNote(x); }
  }
  ['supMove', 'supAddItem', 'supRenameItem', 'supRemoveItem', 'supRestoreItem', 'supSetPar', 'supBump', 'supSetSupplier', 'supSetPhone', 'supAddSupplier', 'supRenameSupplier', 'supRetireSupplier', 'supClear', 'textSupplyOrder', 'supplyOrderResend', 'supplyOrderView', 'supplyOrderSend'].forEach(function (fn) {
    window[fn] = function () { var v = views(); if (!admEmp(v)) return; var k = supKit(v); if (fn === 'supClear') { Object.keys(supOrder).forEach(function (x) { delete supOrder[x]; }); render(); return; } return k[fn].apply(null, arguments); }; });
  /* @render — one small figure with its label on a Home card */
  function stat(label, value) { return '<div><div class="muted">' + esc(label) + '</div><div class="big num">' + esc(value) + '</div></div>'; }
  /* @owner @permission @money — the requests waiting on the owner, the kinds `show` names */
  function ownerQueue(v, show) {
    show = show || {}; var pd = show.discount ? V2.discountvoid.pendingDiscounts(v.orders) : [], pv = show.void ? V2.discountvoid.pendingVoids(v.orders) : [], pr = show.refund ? V2.refund.pendingRefunds(v.orders) : [];
    var px = show && show.discount && V2.discountvoid.pendingRedos ? V2.discountvoid.pendingRedos(v.orders) : [];
    if (!pd.length && !pv.length && !pr.length && !px.length) return '';
    var cust = {}; v.customers.forEach(function (c) { cust[c.id] = c; });
    var row = function (o, what, ok, no) { return '<div class="item"><span><b class="num">' + esc(o.number) + '</b> ' + esc(custName(cust[o.custId])) + '<br><span class="muted">' + what + '</span></span>' +
      '<span class="row" style="flex-wrap:nowrap"><button class="go" data-act="' + ok + '" data-id="' + esc(o.id) + '">Approve</button><button class="plain" data-act="' + no + '" data-id="' + esc(o.id) + '">Decline</button></span></div>'; };
    return '<div class="card queue"><h2>' + (pv.length || pr.length || px.length ? 'Waiting on the owner' : '🎟 Discount requests waiting on an owner') + ' (' + (pd.length + pv.length + pr.length + px.length) + ')</h2><div class="list">' +
      px.map(function (o) { var r = o.redoReq; return row(o, '🔁 Redo — the whole order, no charge (now ' + money(o.total || 0) + ') · ' + esc(r.reason) + ' · asked by ' + esc(r.by) + ' · ' + when(r.at), 'q-xok', 'q-xno'); }).join('') +
      pr.map(function (o) { var r = o.refundReq; return row(o, '↩ Refund ' + money(r.cents) + ' (' + (r.mode === 'items' ? (r.itemCount || r.lineIds.length) + ' item' + ((r.itemCount || r.lineIds.length) !== 1 ? 's' : '') : 'whole order') + ') · ' + esc(r.reason) + ' · asked by ' + esc(r.by) + ' · ' + when(r.at), 'q-rok', 'q-rno'); }).join('') +
      pd.map(function (o) { var r = o.discountReq; return row(o, 'Discount ' + esc(V2.discountvoid.discountLabel(r, dollars)) + (r.reason && r.reason !== 'Discount' ? ' · ' + esc(r.reason) : '') + ' · asked by ' + esc(r.by) + ' · ' + when(r.at), 'q-dok', 'q-dno'); }).join('') +
      pv.map(function (o) { var r = o.voidReq; return row(o, 'Void · ' + money(o.total) + ' · ' + esc(r.reason) + ' · asked by ' + esc(r.by) + ' · ' + when(r.at), 'q-vok', 'q-vno'); }).join('') + '</div></div>';
  }
  /* @money @refund @owner — an approved refund completed at the counter by PIN */
  function refundStep(act, id) {
    var v = views(), o = orderById(v, id), r = o && o.refundReq; if (!r) return;
    if (act === 'rf-complete') {
      if (r.status !== 'approved') { toast('This refund is not approved (or already done)', true); render(); return; }
      var rp = (r.payId && (v.money.payments || []).filter(function (p) { return p.id === r.payId && !p.voided; })[0]) || refundPay(v, o); if (!rp) { toast('Original payment not found', true); return; }
      var amt = Math.min(r.cents, V2.refund.orderBack(v.money.payments, rp, o.id, v.orders  ).cents);   if (!(amt > 0)) { toast('Nothing left to refund on ' + o.number, true); return; }
      pinAsk({ title: 'Complete the refund — ' + o.number, sub: money(amt) + ' back to the original ' + (rp.method === 'card' ? 'card ····' + ((rp.cp && rp.cp.last4) || '????') : rp.method) + ' — approved by ' + (r.decidedBy || 'the owner') + '.', ok: '↩ Refund ' + money(amt), gate: 'complete refund ' + o.number,
        go: function (emp) { refundMoneyGo(o, rp, amt, r.reason, emp, function (cp) { var pp = { orderId: o.id, reqId: r.reqId, cents: amt, by: String(emp.name || '—').slice(0, 80), byId: emp.id }; if (cp && cp.retref) pp.txn = cp.retref; if (rec('order.refundPaid', o.id, pp, emp.id)) toast('↩ Refunded ' + money(amt) + ' — now choose what happens to ' + o.number); render(); syncNow(); }); } });
      return;
    }
    if (r.status !== 'completed') { toast('Finish the refund first', true); render(); return; }
    var disp = act === 'rf-void' ? 'void' : act === 'rf-redo' ? 'redo' : 'keep';
    pinAsk({ ownerOnly: !!r.direct, ownerMsg: 'The owner\'s own refund — the owner decides what happens to the order', title: (disp === 'void' ? '⛔ Void ' : disp === 'redo' ? '🔁 Redo ' : 'Keep ') + o.number,     sub: disp === 'void' ? 'The order is cancelled and kept for the record.' : disp === 'redo' ? 'The same items go back into the work as a brand-new no-charge order.' : 'The refund is recorded; the order stays as it is.', ok: disp === 'void' ? 'Void it' : disp === 'redo' ? 'Make the redo' : 'Leave it', gate: 'refund ' + disp + ' ' + o.number,
      go: function (emp, v2) { var o2 = orderById(v2, id); if (!o2 || !o2.refundReq || o2.refundReq.status !== 'completed') { toast('Already done'); render(); return; }
        var by = String(emp.name || '—').slice(0, 80), ok = rec('order.refundDone', id, { orderId: id, reqId: o2.refundReq.reqId, disposition: disp, by: by, byId: emp.id }, emp.id); if (!ok) return;
        if (disp === 'void' && !o2.voided) {
          var kk = V2.ar.kitFor(v2.pricebook, v2.orders, v2.customers, v2.money, logFold('till'), logFold('collections'), {}), cl = V2.ar.clearOrderPlan(kk, id, { by: by, at: Date.now() });
          cl.facts.forEach(function (f) { rec(f.type, f.key, f.payload, emp.id); });
          if (rec('order.voided', id, { orderId: id, reason: ('refunded — ' + o2.refundReq.reason).slice(0, 200), afterPickup: o2.status === 'pickedup', value: o2.refundReq.cents }, emp.id)) toast('⛔ ' + o2.number + ' refunded & voided');
        } else if (disp === 'redo') {
          var pd = null; try { pd = V2.quick.kitFor(v2.pricebook, v2.customers, { store: Number(o2.store) || 1 }).promiseDefault(Number(o2.store) || 1); } catch (e) { pd = null; }
          var fx = V2.refund.redoPlan(o2, { newId: uid('o'), number: nextNumber(v2), promise: pd, reason: o2.refundReq.reason, rate: taxRate(v2, o2.store) });
          if (fx.every(function (f) { return rec(f.type, f.key, f.payload, emp.id); })) toast('🔁 ' + fx[0].payload.number + ' created — no charge, back in the workflow');
        } else toast('↩ Refund recorded — order kept');
        render(); syncNow(); } });
  }
  /* @owner @detail @price */
  function redoDecide(ok, id) {
    var o = orderById(views(), id), r = o && o.redoReq; if (!r || r.status !== 'pending') { toast('Already decided'); render(); return; }
    pinAsk({ title: (ok ? 'Approve Redo — ' : 'Decline Redo — ') + o.number, sub: 'The whole order, no charge (now ' + money(o.total || 0) + ') · ' + r.reason + ' · asked by ' + r.by, ok: ok ? '🔁 Approve the Redo' : 'Decline', ownerOnly: true, ownerMsg: 'An owner PIN is required to ' + (ok ? 'approve' : 'decline') + ' a Redo', gate: 'owner gate — REDO ' + (ok ? 'APPROVAL ' : 'DECLINE ') + o.number,
      go: function (owner, v2) {
        var o2 = orderById(v2, id), q2 = o2 && o2.redoReq; if (!q2 || q2.status !== 'pending') { toast('Already decided'); render(); return; }
        if (!ok) { if (rec('order.redoDecided', id, { orderId: id, status: 'declined', by: String(owner.name || '—').slice(0, 80), byId: owner.id }, owner.id)) toast('Declined — ' + o2.number + ' is charged as it was'); render(); return; }
        var q0 = Object.assign({}, o2, { redoReq: null }), no = V2.detailedit.redoAllNo(q0, paidOn(v2, o2)); if (no) { toast(no + ' — nothing approved; decline it, or settle that first', true); return; }
        if (!rec('order.redoDecided', id, { orderId: id, status: 'approved', by: String(owner.name || '—').slice(0, 80), byId: owner.id }, owner.id)) return;
        var v3 = views(), o3 = orderById(v3, id) || o2, said = '🔁 Redo approved — ' + o3.number + ' is no charge — ' + owner.name;
        if ((o3.lines || []).length) {
          var rate3 = taxRate(v3, o3.store); if (rate3 == null) { toast('⚠ The Redo is approved, but there is no sales tax for this store in the price book — open '+o3.number+' on Detail and save it', true); render(); return; }
          var d3 = V2.pricing.draftFromOrder(o3); V2.detailedit.redoAllApply(d3, o3.redoAll);
          var b3 = V2.pricing.repriceKeep(o3, d3, rate3);
          if (!rec('order.detailed', id, Object.assign({ orderId: id }, b3.payload), owner.id)) { toast('⚠ The Redo is approved, but the $0.00 price did not save — open ' + o3.number + ' on Detail and save it', true); render(); return; }
          if (det && det.orderId === id) { ls(detKey(id), null); det = null; if (tab === 'detail') tab = 'home'; }
        }
        toast(said); render();
      } });
  }
  /* @owner @permission @refund — the owner decides a waiting refund, discount or void request with a fresh owner PIN */
  function queueAct(act, id) {
    var o = orderById(views(), id); if (!o) return;
    if (act === 'q-rok' || act === 'q-rno') {
      var rok = act === 'q-rok', rq = o.refundReq; if (!rq || rq.status !== 'pending') { toast('Already decided'); render(); return; }
      pinAsk({ title: (rok ? 'Approve refund — ' : 'Decline refund — ') + o.number, sub: money(rq.cents) + ' · requested by ' + rq.by + ' — ' + rq.reason, ok: rok ? '✓ Approve refund' : '✕ Decline', ownerOnly: true, ownerMsg: 'An owner PIN is required to ' + (rok ? 'approve' : 'decline') + ' a refund', gate: 'owner gate — REFUND ' + (rok ? 'APPROVAL ' : 'DECLINE ') + o.number,
        go: function (owner, v2) { var o2 = orderById(v2, id), q2 = o2 && o2.refundReq; if (!q2 || q2.status !== 'pending') { toast('Already decided'); render(); return; }
          if (rec('order.refundDecided', id, { orderId: id, reqId: q2.reqId, status: rok ? 'approved' : 'declined', by: owner.name.slice(0, 80), byId: owner.id }, owner.id)) toast(rok ? '✓ Approved — staff can now complete ' + o2.number : 'Declined — ' + o2.number); render(); } });
      return;
    }
    if (act === 'q-xok' || act === 'q-xno') { redoDecide(act === 'q-xok', id); return; }
    var disc = act === 'q-dok' || act === 'q-dno', ok = act === 'q-dok' || act === 'q-vok', r = disc ? o.discountReq : o.voidReq; if (!r) return;
    pinAsk({ title: (ok ? 'Approve ' : 'Decline ') + (disc ? 'discount' : 'void') + ' — ' + o.number, sub: (disc ? V2.discountvoid.discountLabel(r, dollars) : 'Void ' + money(o.total)) + ' · ' + r.reason + ' · asked by ' + r.by,
      ok: ok ? (disc ? 'Approve discount' : 'Confirm void') : 'Decline', ownerOnly: true, ownerMsg: 'An owner PIN is required to ' + (ok ? 'approve' : 'decline') + ' a ' + (disc ? 'discount' : 'void'),
      gate: 'owner gate — ' + (disc ? 'DISCOUNT' : 'VOID') + (ok ? ' APPROVAL ' : ' DECLINE ') + o.number,
      go: function (owner, v) {
        var o2 = orderById(v, id), q = o2 && (disc ? o2.discountReq : o2.voidReq); if (!q || q.status !== 'pending') { toast('Already decided'); render(); return; }
        var decided = { orderId: id, status: ok ? 'approved' : 'declined', by: owner.name.slice(0, 80), byId: owner.id };
        if (!ok) { if (rec(disc ? 'order.discountDecided' : 'order.voidDecided', id, decided, owner.id)) toast('Declined — ' + o2.number + (disc ? '' : ' stays active')); render(); return; }
        if (disc) {
          if (o2.voided || o2.status === 'pickedup') { toast('That order is already closed — can\'t discount it now. Decline clears the request (it takes nothing off the ticket)', true); return; }
          var rate = taxRate(v, o2.store); if (rate == null) { toast('No sales tax for this store in the price book yet', true); return; }
          var draft = V2.pricing.draftFromOrder(o2), why = V2.discountvoid.discountCheck(draft, q.amt, q.isPct);
          if (why) { toast(why + ' — the request stays waiting', true); return; }
          var b = V2.pricing.repriceKeep(o2, V2.discountvoid.applyDiscount(draft, q.amt, q.isPct, q.reason, v.pricebook), rate);
          if (rec('order.detailed', id, Object.assign({ orderId: id }, b.payload), owner.id) && rec('order.discountDecided', id, decided, owner.id)) { toast('🎟 Discount approved on ' + o2.number + ' — now ' + money(b.priced.totalCents)); }
        } else if (o2.voided || o2.status === 'pickedup') { if (rec('order.voidDecided', id, decided, owner.id)) toast('Void request cleared — ' + o2.number + ' is already ' + (o2.voided ? 'voided' : 'picked up')); }
        else {
          var bad = V2.discountvoid.voidCheck(o2, paidOn(v, o2));
          if (bad) { toast(bad === 'Refund the money first' ? '💵 Money landed on ' + o2.number + ' after the request — refund it first; the request stays pending' : bad, true); return; }
          if (rec('order.voided', id, { orderId: id, reason: ('approved: ' + q.reason).slice(0, 200) }, owner.id) && rec('order.voidDecided', id, decided, owner.id)) toast('⛔ ' + o2.number + ' voided');
        }
        render();
      } });
  }

  var clk = null;
