/* @card @collections @money — pickup: a card payment whose answer never came, refusals, and booking a card sale (src/app/15-pickup-cards.js) */
  /* @collections — opens a PNP chase record's Collect box */
  window.collectionResolve = function (id) { pkKit(views()).collectionResolve(id); };
  /* @collections @drawer — records a chase record's collection the chosen way */
  window.collectionDo = function (id, how) { pkKit(views()).collectionDo(id, how); };
  /* @collections — clears a chase record whose money is already settled */
  window.collectionClearSettled = function (id) { pkKit(views()).collectionClearSettled(id); };
  /* @collections @card */
  function heldRecs1053(id) { var cl = logFold('collections'), r0 = cl.byId.get(id); if (!r0 || r0.status !== 'open' || r0.reason !== 'card-unconfirmed') return null; var key = String(r0.idem || '');
    return { key: key, r0: r0, recs: cl.list.filter(function (r) { return r && r.status === 'open' && r.reason === 'card-unconfirmed' && (key ? r.idem === key : r.id === id); }) }; }
  /* @collections @card */
  window.heldLookUp = function (id) { var h = heldRecs1053(id); if (!h) { window.closeModal(); toast('Already settled'); render(); return; }
    if (!h.key) { toast('⚠ This held record kept no charge key — the owner or a manager checks CardPointe and settles it', true); return; }
    window.__v1modal('<h2>🔎 Looking it up…</h2><p class="muted">The hub asks CardPointe by the order id it kept. Nothing is charged.</p>');
    payHub('resolve', { idem: h.key }).then(function (j) { heldApply1053(id, heldLookAns1053(j), null); }); };
  /* @collections @card */
  window.heldAlreadyClose = function (id) { var h = heldRecs1053(id); if (!h) { window.closeModal(); toast('Already settled'); render(); return; }
    var oid = String(h.r0.cpOrder || ''), had = oid ? V2.money.cpPaymentsOf(views().money, oid) : [], bare = function (p) { return !p.orderId && !(p.rows || []).some(function (w) { return !!w.orderId; }); };
    if (!had.length || (h.r0.orderId && had.every(bare))) { toast('⚠ CardPointe order ' + (oid || '—') + ' is not on the books for this on this tablet — use 🔎 Look it up', true); return; }
    heldApply1053(id, { status: 'approved', orderid: oid, fromLookUp: true, message: 'CardPointe order ' + oid + ' is already on the books' }, null); };
  /* @collections @card */
  function heldLookAns1053(j) { var r = j && j.result; if (r && r.fromLookUp) return r;
    return { status: 'unknown', noLookUp: true, message: 'The hub could not look it up (' + ((j && j.off) ? 'card payments are switched off on the hub' : (j && j.netFail) ? 'the hub could not be reached' : String((j && (j.error || j.refused || (r && r.message))) || 'no answer')).slice(0, 160) + ') — nothing about this charge is known yet.', orderid: (r && r.orderid) || '' }; }
  /* @collections @card @owner */
  window.heldSettle = function (id, verdict) { var h = heldRecs1053(id); if (!h) { window.closeModal(); toast('Already settled'); render(); return; }
    var amt = h.recs.reduce(function (s, r) { return s + (r.cents || 0); }, 0), yes = verdict === 'charged', hubOid = arguments[2];
    var v0 = yes ? views() : null, cpo = String(h.r0.cpOrder || (h.recs.filter(function (r) { return !!r.cpOrder; })[0] || {}).cpOrder || hubOid || ''), pre = !yes ? '' : h.key.split('|')[0] === 'collect' ? (((pkKit(v0).DB.collections || []).some(function (x) { return x.id === h.r0.id; })) ? '' : 'The chase record is not on this tablet — nothing was recorded')
      : (!cpo && h.recs.some(function (r) { return !!r.orderId && ((v0.money && v0.money.payments) || []).some(function (p) { return !!(p && p.cp && (p.orderId === r.orderId || (p.rows || []).some(function (w) { return w && w.orderId === r.orderId; }))); }); }) && hubOid == null) ? null
      : (V2.routedoor.heldSettlePlan(v0, h.recs, 'charged', { status: 'approved', orderid: cpo || 'pre-check' }, { owner: true, by: '', at: Date.now() }).refused || '');
    if (pre === null) { payHub('intent', { idem: h.key }).then(function (j) { window.heldSettle(id, verdict, String((j && j.ok && j.intent && j.intent.orderid) || '')); }); return; }
    if (pre) { toast('⚠ ' + pre, true); return; }
    pinAsk({ title: yes ? '✓ CardPointe shows it CHARGED' : '✗ CardPointe shows it was NOT charged', sub: money(amt) + ' · ' + (yes ? 'it is booked as paid by card' : 'it is billed as owed — nothing was taken') + '. Only after you checked CardPointe' + ((h.r0.detail || '').indexOf('CardPointe order') >= 0 ? ' (' + String(h.r0.detail).slice(String(h.r0.detail).indexOf('CardPointe order')) + ')' : '') + '.' + (yes ? ' If the card took more than is owed now: the owner\'s PIN gives the rest as store credit; a manager\'s PIN suggests it to the owner (Admin → Customers) — nothing is given until the owner approves it.' : ''),
      ok: yes ? 'It charged — book it' : 'Not charged — bill it', roles: ['owner', 'manager'], rolesMsg: 'Only the owner or a manager settles a card charge CardPointe could not confirm', gate: 'owner or manager gate — SETTLE A HELD CARD ANSWER',
      go: function (owner) { payHub('settle', { idem: h.key, verdict: verdict, books: yes }, owner).then(function (j) {
        if (!j || !j.ok) { toast('⚠ ' + ((j && j.netFail) ? (yes ? 'The hub\'s answer did not reach this tablet — nothing was booked here. The hub may already have settled it for THIS tablet: press it again here once this tablet is back online (it then books once; another tablet is refused meanwhile).' : 'The hub\'s answer did not reach this tablet — nothing was recorded here. The hub may already have settled it: press it again here once this tablet is back online.') : ((j && (j.error || (j.result && j.result.message))) || 'The hub did not record it — nothing was changed')), true); return; }
        var oid = String((j.result && j.result.orderid) || h.r0.cpOrder || '');
        if (yes && j.alreadyBooked && !V2.money.cpPaymentsOf(views().money, oid).length) { window.closeModal(); syncNow(); render(); toast('✓ CardPointe order ' + oid + ' is already on the hub\'s books — nothing was booked here. This tablet has not caught up yet: give it a few seconds, then look again — it reads as already settled, or press it again and it closes as already on the books. Nothing is booked twice.'); return; }
        heldApply1053(id, j.result, owner); }); } }); };
  /* @collections @card @money */
  function heldApply1053(id, res, who) { var h = heldRecs1053(id); if (!h) { window.closeModal(); toast('Already settled'); render(); return; }
    if (res && res.bookedThere) { window.closeModal(); toast('⚠ ' + (res.message || 'Not booked here: the hub told another tablet to book it. Wait for that tablet to sync, then look again.'), true); return; }
    /* @collections @card @money @credit */
    function heldLeft1053(k, v, r, o, res) { var c1 = k.custById[r.customerId] || null, p1 = c1 ? (k.billCust(c1) || c1) : null, took = Math.round((Number(r.amount) || 0) * 100), bal = p1 ? Math.max(0, Math.round((Number(p1.balance) || 0) * 100)) : 0;
      var billed = !o || (k.DB.ledger || []).some(function (e) { return e.orderId === o.id && e.type === 'charge'; }), had = res && res.orderid ? ((v.money && v.money.payments) || []).filter(function (x) { return !!(x && x.cp && String(x.cp.orderid) === String(res.orderid)); }).length : 0;
      return (!had && p1 && billed && bal < took) ? { cid: p1.id, cents: took - bal, took: took, bal: bal } : null; }
    var kc = cofPure(), verdict = (res && res.status === 'approved') ? 'charged' : kc.cardBankDeclined(res) ? 'declined' : kc.cardUnclear(res) ? null : 'not-charged';
    if (!verdict) { window.__v1modal('<h2 style="color:#c0392b">⚠️ Still no answer</h2><p>' + esc((res && res.message) || 'CardPointe could not confirm it.') + '</p><p class="muted">Do NOT charge the card or take money for it. Ask again later — or the owner or a manager checks CardPointe' + (res && res.orderid ? ' for order ' + esc(res.orderid) : '') + ' and settles it here.</p><div class="row end"><button class="btn" onclick="closeModal()">OK</button></div>'); return; }
    var v = views(), me2 = who || (op ? V2.employees.emp(v.staff, op.empId) : null), by = me2 ? me2.id : null, k = pkKit(v), origin = h.key.split('|')[0], name = (me2 && me2.name) || '—';
    var mg = !!(who && who.role === 'manager');
    var recOf = function (rid) { return (k.DB.collections || []).filter(function (x) { return x.id === rid; })[0] || null; };
    if (origin === 'collect') {
      var r = recOf(h.r0.id); if (!r) { toast('⚠ The chase record is not on this tablet — nothing was recorded', true); return; }
      var c = k.custById[r.customerId] || null, o = r.orderId ? (k.orderById[r.orderId] || null) : null, left = verdict === 'charged' ? heldLeft1053(k, v, r, o, res) : null;
      if (left && !who) { toast('⚠ CardPointe shows it charged ' + money(left.took) + ', but the balance holds only ' + money(left.bal) + ' now — the owner or a manager books it (✓ It charged, their PIN): the balance paid and the ' + money(left.cents) + ' left over as the customer\'s store credit (a manager\'s press suggests it for the owner to approve). Nothing was booked; do NOT charge the card again.', true); return; }
      if (verdict === 'charged') { k.collectionSettle(r, c, o, 'Card', 'Card ····' + (String(res.last4 || '').replace(/\D/g, '').slice(-4) || '????'), Object.assign({}, res, { heldSettle: true }, mg ? { suggest1056: true } : {}), null);
        if (String(r.clearedHow || '').indexOf('already on the books') >= 0) { window.closeModal(); syncNow(); render(); return; } }
      else { r.reason = verdict === 'declined' ? 'card-declined' : 'not-charged'; delete r.idem; delete r.cpOrder; r.detail = ((verdict === 'declined' ? 'Card declined — ' : 'Card not charged — ') + ((res && res.message) || '')).slice(0, 300); r._t = Date.now(); k.saveDB(); }
      if (left && mg) { var tagM = 'CardPointe order ' + String(res.orderid || '');
        if (!rec('charge.posted', left.cid, { custId: left.cid, cents: left.cents, onAccount: true, what: ('Owed back — store credit suggested, waiting for the owner (' + tagM + ')').slice(0, 200) }, by) || !rec('credit.proposed', left.cid, { custId: left.cid, cents: left.cents, reason: ('The card took ' + money(left.cents) + ' more than the balance held (' + tagM + ') — owed back to the customer as store credit; booked by ' + name).slice(0, 200), by: String(name).slice(0, 60), cpOrder: String(res.orderid || '').slice(0, 40) }, by)) toast('⚠ The store credit suggested for the ' + money(left.cents) + ' left over could not be recorded — tell the owner', true); }
      else if (left) { var tag = 'CardPointe order ' + String(res.orderid || '');
        if (!rec('charge.posted', left.cid, { custId: left.cid, cents: left.cents, onAccount: true, what: ('Owed back — given as store credit (' + tag + ')').slice(0, 200) }, by) || !rec('credit.issued', left.cid, { custId: left.cid, cents: left.cents, reason: ('The card took ' + money(left.cents) + ' more than the balance held (' + tag + ') — owed back as store credit, booked by ' + name).slice(0, 200) }, by)) toast('⚠ The store credit for the ' + money(left.cents) + ' left over could not be recorded — tell the owner', true); }
    } else {
      var plan = V2.routedoor.heldSettlePlan(v, h.recs, verdict, res, { owner: !!who, by: name, at: Date.now(), suggest: mg });
      if (plan.refused) { toast('⚠ ' + plan.refused, true); return; }
      for (var i = 0; i < plan.facts.length; i++) { var fx = plan.facts[i]; if (!rec(fx.type, fx.key, fx.payload, by)) { toast('⚠ It could not all be recorded — the held record stays; nothing more was changed', true); render(); return; } }
      plan.close.forEach(function (x) { var r1 = recOf(x.id); if (!r1) return; r1.status = 'collected'; r1.clearedBy = name; r1.clearedAt = Date.now(); r1.clearedHow = x.how; r1._t = r1.clearedAt; });
      plan.convert.forEach(function (x) { var r1 = recOf(x.id); if (!r1) return; r1.reason = x.reason; delete r1.idem; delete r1.cpOrder; r1.detail = x.detail; r1.amount = x.cents / 100; r1._t = Date.now(); });
      k.saveDB();
      if (plan.already) { window.closeModal(); syncNow(); render(); toast('✓ CardPointe order ' + (res.orderid || '') + ' is already on the books — the held record closed, nothing booked again'); return; }
    }
    window.closeModal(); syncNow(); render();
    toast((plan && plan.said) ? '✓ ' + plan.said : (left && mg) ? '✓ CardPointe shows it charged — booked as paid; the ' + money(left.cents) + ' left over is SUGGESTED to the owner as the customer\'s store credit (Admin → Customers → Store credit suggested) — nothing is given until the owner approves it' : verdict === 'charged' ? '✓ CardPointe shows it charged — booked as paid' :     verdict === 'declined' ? '❌ The bank declined it — billed, on the Needs-Collection list' : '↩️ Not charged — billed as owed' + (origin === 'monthly' ? ' (its statement was held: send it from A/R)' : ''));
  }
  /* @money @card @owner — the owner's Payments & reversals */
  window.payPortal = function (cid) { pkKit(viewsAll()).payPortal(cid); };
  /* @refund @card @owner — for one payment asks void or refund and shows the arithmetic before the owner's PIN */
  window.payReverseAsk = function (cid, pid) { pkKit(viewsAll()).payReverseAsk(cid, pid); };
  /* @archive @money @refund — the archive step */
  function archBack(pid, facts, actor) {
    if (!facts || !facts.length) return;
    var a = viewsAll(), pids = {}, ids = {}; pids[String(pid || '')] = 1; pids[String(pid || '').replace(/\.r\d+$/, '')] = 1;
    facts.forEach(function (f) { var q = f.payload || {}; if (q.paymentId) pids[q.paymentId] = 1; if (q.orderId) ids[q.orderId] = 1; });
    a.money.payments.forEach(function (p) { if (!pids[p.id]) return; if (p.rows) p.rows.forEach(function (r) { if (r.orderId) ids[r.orderId] = 1; }); else { Object.keys(p.alloc || {}).forEach(function (k) { ids[k] = 1; }); if (p.orderId) ids[p.orderId] = 1; } });
    a.orders.forEach(function (o) { if (ids[o.id] && o.archived) rec('order.unarchived', o.id, { orderId: o.id, reason: 'money moved on it' }, actor); });
  }
  /* @refund @card @permission — with a fresh owner PIN, voids or refunds one payment */
  window.payReverseGo = function (cid, pid, asVoid) {
    pinAsk({ title: '💳↩ ' + (asVoid ? 'Void' : 'Refund') + ' — owner PIN', sub: 'Owner PIN to release the money', ok: asVoid ? '↩ Void it' : '↩ Refund it', ownerOnly: true, ownerMsg: 'Owner PIN required', gate: 'payment reversal',
      go: function (owner) { pkKit(viewsAll(), { empByPin: function () { return owner; }, onSave: saveAs(function () { return owner.id; }, { before: function (facts) { archBack(pid, facts, owner.id); }, after: function () { render(); } }), pay: function (a, b) { return payHub(a, b, owner); } }).payReverseRun(cid, pid, !!asVoid); } });
  };
  /* @card @money */
  function cardParts(per, fee) { var ps = (per || []).filter(function (x) { return x && x.open > 0; }).map(function (x) { return { orderId: x.orderId, cents: x.open }; }); if (fee > 0 && ps.length) ps[0].cents += fee; return ps.length && ps.length <= 50 ? ps : null; }
  /* @card @money @audit */
  function cardFlowBroke(cid, orderId, res, detail) { var c = views().customers.filter(function (x) { return x.id === cid; })[0];
    cardRunK().alarm({ who: c ? custName(c) : '', detail: detail, res: res }, { cid: cid, orderId: orderId || '', cents: Math.round(Number(res && res.cents) || 0) }); }
  /* @card @money */
  function planRefusal(facts) {
    for (var i = 0; i < facts.length; i++) { var f = facts[i], d = V2.registry.typeDef(f.type), bad = !d ? 'no such record' : (d.validate ? d.validate(f.payload || {}) : null); if (bad) return 'invalid ' + f.type + ': ' + bad; }
    return null;
  }
  /* @card @money */
  function cardPlanRefusal(facts, fee, cid) {
    var cpOf = function () { return { orderid: 'PREFLIGHT', retref: 'PREFLIGHT', last4: '0000' }; };
    var all = facts.map(function (f) { var p = JSON.parse(JSON.stringify(f.payload || {})); if (f.type === 'payment.taken') { p.store = store(); p.cp = cpOf(); } return { type: f.type, key: f.key, payload: p }; });
    if (fee > 0) all.push({ type: 'payment.taken', key: cid, payload: { custId: cid, cents: fee, method: 'card', store: store(), cp: cpOf() } });
    return planRefusal(V2.money.oneChargeFacts(all));
  }
  /* @card @money @audit */
  function recCardSale(cid, orderId, facts, res) {
    var no = planRefusal(facts), dol = money(Math.round(Number(res && res.cents) || 0)); var cpo = res && res.orderid ? String(res.orderid).slice(0, 24) : ''; if (!no && cpo && (((views() || {}).money || {}).payments || []).some(function (p) { return p.cp && String(p.cp.orderid) === cpo && !p.voided; })) no = 'this card charge is already on the books — the hub recorded it when the register window died; nothing is recorded twice';
    if (no) { cardFlowBroke(cid, orderId, res, 'The card was charged ' + dol + ' but the sale could not be recorded (' + no.slice(0, 160) + '). Nothing was recorded'); return false; }
    for (var i = 0; i < facts.length; i++) { var f = facts[i];
      if (!rec(f.type, f.key, f.payload)) { cardFlowBroke(cid, orderId, res, 'The card was charged ' + dol + ' but only ' + i + ' of the sale\'s ' + facts.length + ' records were written — the rest were NOT recorded'); return false; } }
    return true;
  }
  /* @card @refund */
  window.payReverseWhole = function (cid, pid) {
    pinAsk({ title: '💳↩ Void the whole card charge — owner PIN', sub: 'Every order this card charge paid gets its money back', ok: '↩ Void it all', ownerOnly: true, ownerMsg: 'Owner PIN required', gate: 'payment reversal',
      go: function (owner) { pkKit(viewsAll(), { whole: true, empByPin: function () { return owner; }, onSave: saveAs(function () { return owner.id; }, { before: function (facts) { archBack(pid, facts, owner.id); }, after: function () { render(); } }), pay: function (a, b) { return payHub(a, b, owner); } }).payReverseRun(cid, pid, true); } });
  };
  /* @money @card @pickup — a card CAPTURED at the reader whose pickup could not be recorded */
  function pkCardAlarm(c, card, detail) {
    trail('money', '⚠ CHARGE CAPTURED, PICKUP NOT COMPLETED · ' + money(card.cents) + ' · ref ' + (card.ref || '—'), { cid: c.id, who: custName(c) });
    cardFlowBroke(c.id, ((pkLists(c, views()).sel || [])[0] || {}).id || '', card, detail);
  }
