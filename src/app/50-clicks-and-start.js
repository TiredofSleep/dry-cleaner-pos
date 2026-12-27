/* @hub — every other button, form and scan on the page, and the start (src/app/50-clicks-and-start.js) */
    if (kind === 'prepay') {
      var po = orderById(v, id); if (!po || po.voided || po.status === 'pickedup') { toast('Not available for this order', true); return; }
      V2.prepay.creditToOrders(po.custId, [po], v.money, v.orders).forEach(function (f) { rec(f.type, f.key, f.payload); });
      var v3 = views(), due = V2.prepay.orderOpen(po, v3.money); if (due <= 0) { toast('Already paid in full — store credit covered it'); render(); syncNow(); return; }
      var pa = V2.prepay.prepayAmount(String(d.get('amt') || '').replace(/[^0-9.]/g, ''), due); if (pa.refused) { toast(pa.refused, true); return; }
      var full = pa.cents >= due, hw = String(d.get('how')), how2 = hw === 'check' ? 'check' : hw === 'card' ? 'card' : 'cash';
      var cpr = how2 === 'cash' ? V2.prepay.cashPrepay(pa.cents, due) : null; if (cpr) { pa = { cents: cpr.cents }; full = cpr.full; }
      var takePre = function (cp) { var pp = { custId: po.custId, cents: pa.cents, method: how2, orderId: po.id, prepay: true, full: full, store: store() }; if (cp) pp.cp = cp;
        var pf = [{ type: 'payment.taken', key: po.custId, payload: pp }]; if (cpr && cpr.roundCents) pf = V2.money.cashRoundFacts(pf, { roundCents: cpr.roundCents, owed: pa.cents, custId: po.custId, orderId: po.id, store: store() });
        var took = pf.every(function (x) { return rec(x.type, x.key, x.payload); });
        render(); syncNow();
        var rnd = cpr ? cpr.roundCents : 0, cashIn = cpr ? cpr.payCents : pa.cents;
        if (took) pkPaidScreen(function (k) { var vN = views(), oN = orderById(vN, po.id) || po; k.prepayStash(k.orderById[po.id], k.custById[po.custId], rnd / 100, cashIn / 100); return k.prepayPaidHtml(po.id, cashIn / 100, how2 === 'check' ? 'Check' : how2 === 'card' ? 'Card' : 'Cash', (cp && cp.retref) || '', V2.prepay.orderOpen(oN, vN.money) / 100, k.orderById[po.id], rnd / 100); }, false); };
      if (how2 === 'card') { var pc = v.customers.filter(function (x) { return x.id === po.custId; })[0]; runCard(pa.cents, { cid: po.custId, orderId: po.id, who: custName(pc) }).then(function (res) { if (res) { var pcp = { orderid: String(res.orderid || uid('x')).slice(0, 24), retref: res.ref || '', last4: res.last4 || '' }; if (res.brand) pcp.brand = String(res.brand).slice(0, 20); if (res.auth) pcp.auth = String(res.auth).slice(0, 40); takePre(pcp); } });     return; }
      takePre(null); return;
    }
    if (kind === 'owcheck') { var ocn = String(d.get('no') || '').trim(); if (!ocn) { toast('Enter the check number', true); return; } if (!pkDrawer(views())) { toast('Count the drawer in first', true); return; } if (owedMoved(id)) return; owedRecord(id, 'check', { checkNo: ocn }); return; }
    if (kind === 'pkpnp') { var why = String(d.get('reason') || '').trim(), ini = String(d.get('initials') || '').trim().toUpperCase(); if (!why) { toast('A comment is required to release unpaid', true); return; } if (!pkIsOwner(views()) && !ini) { toast('🤝 Initial the follow-up promise to release unpaid', true); return; } pkUnpaid(id, why, ini); return; }
    if (kind === 'pkcheck') {
      var cno = String(d.get('no') || '').trim(); if (!cno) { toast('Enter the check number', true); return; }
      if (!d.get('idok') && chkArmed !== id) { chkArmed = id; toast('You have not confirmed the DL #, DOB & expiration are written on the check — tick it, or press Complete again to go on', true); return; }
      chkArmed = null; pkComplete(id, 'check', null, 0, { checkNo: cno }); return;
    }
    if (kind === 'pkcash') {
      var got = Math.round((Number(String(d.get('got') || '').replace(/[^0-9.]/g, '')) || 0) * 100), pv = views(), pc2 = pv.customers.filter(function (x) { return x.id === id; })[0]; if (!pc2) return;
      var pl2 = pkPlan(pc2, pv, 'cash'); if (pl2.refused) { toast(pl2.refused, true); return; }
      var pr2 = pkCashRnd(pl2, id); if (got < pr2.payCents) { toast('That is less than the ' + money(pr2.payCents) + ' due', true); return; }
      pkComplete(id, 'cash', null, 0, { got: got }); return;
    }
    if (kind === 'refund') {
      var ro = orderById(v, id), rp2 = ro ? refundPay(v, ro) : null; if (!ro || !rp2) { toast('No payment to refund on this order', true); return; }
      var rwhy = String(d.get('reason') || '').trim(), rob = V2.refund.orderBack(v.money.payments, rp2, ro.id, v.orders), ravail = rob.cents;
      var rdp = V2.pickup.directRefundPlan(ro, { mode: String(d.get('rfmode') || 'order'), lineIds: Array.prototype.slice.call(f.querySelectorAll('input[name=rfitem]:checked')).map(function (x) { return x.value; }), availCents: ravail, roundCents: rob.round, rate: taxRate(v, ro.store), reason: rwhy, reqId: uid('rf')   });
      if (rdp.refused) { toast(rdp.refused, true); return; }
      var ramt = rdp.cents;
      pinAsk({ title: 'Refund ' + money(ramt) + ' — ' + ro.number, sub: 'Back to the original ' + (rp2.method === 'card' ? 'card ····' + ((rp2.cp && rp2.cp.last4) || '????') : rp2.method) + '. There is no way to send a refund anywhere else.', ok: 'Refund', ownerOnly: true, ownerMsg: 'Refunds are owner-only', gate: 'refund ' + ro.number,
        go: function (owner) {
          if (refunding[rp2.id]) { toast('↩ This refund is already going through — nothing was sent twice'); return; }
          if (!pkRefundStillSo(id, rp2.id, rdp)) { render(); return; }
          var done = function (cp) { var ff = V2.refund.refundFactsAll(rp2.method === 'cash' ? views().money.payments : [], rp2, ro, ramt, rwhy, cp, store(), rp2.method === 'cash' ? views().orders : null  );
            var dp = Object.assign({}, rdp.fact.payload, { by: String(owner.name || '—').slice(0, 80), byId: owner.id }); if (cp && cp.retref) dp.txn = String(cp.retref).slice(0, 64);
            if (ff.every(function (x) { return rec(x.type, x.key, x.payload, owner.id); }) && rec('order.refundPaid', ro.id, dp, owner.id)) toast('↩ Refunded ' + money(ramt) + ' — now choose what happens to ' + ro.number);
            render(); syncNow(); };
          if (rp2.method !== 'card') { done(null); return; }
          if (!(rp2.cp && rp2.cp.retref)) { toast('This card payment has no CardPointe reference — refund it in CardPointe, then record it', true); return; }
          refunding[rp2.id] = true; cardBox('<h2>↩ Refunding…</h2><p>Sending ' + money(ramt) + ' back to card ····' + esc(rp2.cp.last4 || '') + '</p>');
          payHub('refund', { ref: rp2.cp.retref, amount: ramt, store: payMidStore(rp2), idem: 'refund|' + rp2.id + '|' + ramt + '|' + (rp2.refunded || 0), context: { orderId: ro.id } }, owner).then(function (j) {
            delete refunding[rp2.id]; cardBox('');
            if (j && j.off) { toast(j.error || 'Card refunds are switched off on the hub — nothing was refunded. Ask the owner to turn card payments back on.', true); return; }
            var r = (j && j.result) || {}; if (!j || j.netFail || r.status !== 'approved') { toast('❌ ' + (r.message || (j && j.error) || 'Refund failed — nothing is known to have moved; check the card events before retrying'), true); return; }
            done({ retref: r.ref || '' });
          });
        } });
      return;
    }
    if (kind === 'clkack') {
      var cw = clkWho(v); if (!cw) { render(); return; }
      var apin = V2.staff.pinText(d.get('pin')); f.reset();
      if (!V2.staff.hasPin(cw)) { toast('No PIN on file for ' + cw.name, true); return; }
      if (pinLocked()) return;
      V2.staff.pinHash(apin, cw.pin.salt, V2.staff.pinIter(cw.pin)).then(function (hh) {
        if (hh !== cw.pin.hash) { toast('That PIN doesn\'t match ' + String(cw.name).split(' ')[0], true); pinWrong(apin); return; }
        pinRehash(cw, apin);
        var v5 = views(), owedA = pendingAcks(v5, cw.id), atA = Date.now();
        V2.payroll.signed(owedA, cw.name, atA).forEach(function (a) { rec('punch.ack', a.ackId, a, cw.id); });
        if (!openShifts(v5)[cw.id] && rec('clock.in', cw.id, { empId: cw.id, at: atA }, cw.id)) toast(cw.name + ' — signed off ' + owedA.length + ' change' + (owedA.length === 1 ? '' : 's') + ' · shift started');
        var thenGo = clk && clk.then; clk = null; if (!thenGo && tab !== 'home') openTab('home'); else render(); syncNow(); if (thenGo) thenGo();
      }); return;
    }
    if (kind === 'clock') {
      var cpin = String(d.get('pin') || ''); f.reset();
      if (pinLocked()) return;
      V2.staff.empByPin(cpin, v.staff.employees).then(function (e) {
        if (!e) { rec('staff.refused', 'refused', { gate: 'time clock', why: 'pin' }); toast('PIN not recognized (or that login is disabled)', true); pinWrong(cpin); return; }
        pinRehash(e, cpin);
        var vw = views(), we = V2.employees.emp(vw.staff, e.id); if (!we) return;
        var clkOpen = function () { clk = { empId: e.id, at: Date.now() }; render(); var b = document.querySelector('.clock-me .go'); if (b) b.focus(); };
        staffKit(vw, { emp: we, clockOutScreen: function () { clkOpen(); clockGoodbye(vw, we); }, clockInWelcome: function () { clkOpen(); if (!pendingAcks(vw, e.id).length) clockWelcome(vw, we); } }).empHubPunch();
      }); return;
    }
    if (kind === 'void') {
      var vo = orderById(v, id), vreason = String(d.get('reason') || '').trim(); if (!vo || !vreason) return;
      var vbad = V2.discountvoid.voidCheck(vo, paidOn(v, vo));
      if (vbad) { toast(vbad === 'Refund the money first' ? vo.number + ' has ' + money(paidOn(v, vo)) + ' paid on it — refund the money first; it can\'t just be voided' : vbad, true); return; }
      pinAsk({ title: 'Void ' + vo.number + ' — ' + money(vo.total), sub: 'The owner\'s PIN voids it now. Anyone else: your PIN sends the owner a request with this reason (' + vreason + ').', ok: 'Void, or send the request',
        gate: 'VOID ' + vo.number, go: function (emp, v2) {
          var o3 = orderById(v2, id); if (!o3) return;
          if (V2.staff.isOwner(emp)) { if (rec('order.voided', id, { orderId: id, reason: vreason.slice(0, 200) }, emp.id)) toast('⛔ ' + o3.number + ' voided'); }
          else if (o3.voidReq && o3.voidReq.status === 'pending') toast('A void request for ' + o3.number + ' is already pending');
          else if (rec('order.voidRequested', id, { orderId: id, reason: vreason.slice(0, 200), by: emp.name.slice(0, 80), byId: emp.id }, emp.id)) toast('📨 Void request for ' + o3.number + ' sent to the owner');
          render();
        } });
      return;
    }
    if (kind === 'custprefs') {
      var np = {}; ['starch', 'starchSplit', 'pants', 'spotting', 'shirt', 'jeans'].forEach(function (k) { var x = String(d.get(k) || '').trim(); if (x) np[k] = x.slice(0, 60); });
      var nr = String(d.get('reminders') || '').split('\n').map(function (x) { return x.trim().slice(0, 500); }).filter(Boolean).slice(0, 20);
      if (rec('customer.edited', id, { custId: id, set: { prefs: np, reminders: nr } })) toast('Preferences saved');
      render(); syncNow(); return;
    }
    if (kind === 'neworder') { quickTake(id, quickRead(f)); return; }
    if (kind === 'refundreq') {
      var orf = orderById(v, id), rpf = orf ? refundPay(v, orf) : null; if (!orf || !rpf) { toast('No payment to refund on this order', true); return; }
      var rmode = String(d.get('rfmode') || 'order'), rids = Array.prototype.slice.call(f.querySelectorAll('input[name=rfitem]:checked')).map(function (x) { return x.value; }), rwhy2 = String(d.get('reason') || '');
      var opts = { mode: rmode, lineIds: rids, availCents: V2.refund.orderBack(v.money.payments, rpf, orf.id, v.orders).cents  , roundCents: V2.refund.orderBack(v.money.payments, rpf, orf.id, v.orders).round  , rate: taxRate(v, orf.store), reason: rwhy2, reqId: uid('rr'), payId: rpf.id   };
      var pre = V2.refund.requestPlan(orf, opts); if (pre.refused) { toast(pre.refused, true); return; }
      pinAsk({ title: 'Request a refund — ' + orf.number, sub: money(pre.fact.payload.cents) + ' · ' + pre.fact.payload.reason + '. Nothing is refunded until the owner approves.', ok: '📨 Send request to owner', gate: 'refund request ' + orf.number,
        go: function (emp, v2) { var o2 = orderById(v2, id); opts.by = emp.name; opts.byId = emp.id; var pl = V2.refund.requestPlan(o2, opts); if (pl.refused) { toast(pl.refused, true); return; }
          if (rec(pl.fact.type, pl.fact.key, pl.fact.payload, emp.id)) toast('📨 Refund request for ' + o2.number + ' sent to the owner'); render(); syncNow(); } });
      return;
    }
    if (kind === 'pieceflag') {
      var ofl = orderById(v, id), ifl = Number(f.dataset.i), lfl = ofl && (ofl.lines || [])[ifl], nfl = String(d.get('note') || '').trim().slice(0, 300); if (!lfl) return;
      if (!nfl) { toast('Type the issue first', true); return; }
      var doFlag = function (emp) { var fp = { orderId: ofl.id, index: ifl, note: nfl, by: String(emp.name || '—').slice(0, 80) }; if (lfl.lineId) fp.lineId = lfl.lineId; if (rec('order.pieceFlagged', ofl.id, fp, emp.id)) { ovFlag = null; toast('⚠️ Flagged — a manager will see this'); detIssueFollow(ofl.id, lfl.lineId); } render(); syncNow(); };
      var meFl = op && op.tab === tab ? V2.employees.emp(v.staff, op.empId) : null;
      if (meFl) doFlag(meFl); else pinAsk({ title: 'Flag ' + ofl.number + ' · Piece ' + (ifl + 1), sub: '“' + nfl + '”', ok: '⚠️ Flag this piece', gate: 'flag ' + ofl.number, go: doFlag });
      return;
    }
    if (kind === 'splitoff') {
      var osp = orderById(v, id); if (!osp) return;
      var idxs = Array.prototype.slice.call(f.querySelectorAll('input[name=sp]:checked')).map(function (x) { return Number(x.value); });
      var plan = V2.split.splitPlan(osp, idxs, { promise: String(d.get('promise') || ''), why: String(d.get('why') || ''), mode: String(d.get('mode') || '') || null, newId: uid('o'), number: nextNumber(v), rate: taxRate(v, osp.store), today: new Date().toISOString().slice(0, 10), spotting: !!d.get('tospot'), money: v.money });
      if (plan.refused) { toast(plan.refused, true); return; }
      if (plan.ask) { toast('These pieces are already finished — pick: keep them ready on their own ticket, or back into production', true); return; }
      var okAll = plan.facts.every(function (fx) { return rec(fx.type, fx.key, fx.payload); });
      var kid = plan.facts[0].payload; if (okAll) toast('✂️ ' + plan.moved + ' piece' + (plan.moved !== 1 ? 's' : '') + ' → ' + kid.number + (plan.finished ? ' (kept finished)' : ', due ' + V2.usdates.usDay(kid.promise)) + (plan.facts.some(function (fx) { return fx.type === 'order.spotting'; }) ? ' · 🧴 at spotting' : ''), !okAll);
      if (okAll) asmS.split = null;
      if (okAll) splitAfter(osp, kid.orderId);
      render(); syncNow(); return;
    }
    if (kind === 'unasm') {
      var ou = orderById(v, id), why = String(d.get('why') || '').trim().slice(0, 200); if (!ou) return;
      if (ou.status === 'split') { toast('📦 ' + ou.number + ' was split into bags — un-assemble those, the clothes are on them', true); return; }
      if (!(ou.status === 'assembled' || ou.status === 'ready')) { toast(ou.number + ' is already in production (' + ou.status + ')', true); return; }
      pinAsk({ title: 'Un-assemble ' + ou.number + '?', sub: 'It goes back to In Process and must be scanned into a bay again.' + (ou.where ? ' Its rack spot ' + ou.where + ' is freed.' : '') + ' No money moves and nothing is deleted.', ok: 'Send back to production', needAny: ['unrack', 'void'], gate: 'un-assemble ' + ou.number,
        go: function (emp) { if (rec('order.unassembled', id, { orderId: id, reason: why || 'un-assembled', by: String(emp.name || '—').slice(0, 80) }, emp.id)) toast('↩ ' + ou.number + ' is back in production'); render(); syncNow(); } });
      return;
    }
    if (kind === 'btp') {
      var ob = orderById(v, id), note = String(d.get('why') || '').trim().slice(0, 200); if (!ob) return;
      var ek = V2.ar.kitFor(v.pricebook, v.orders, v.customers, v.money, logFold('till'), logFold('collections'), {}), ar0 = Math.max(0, ek.orderARnet(ek.orderById[id] || null));
      pinAsk({ title: 'Back into process — ' + ob.number, sub: 'Sends it back into production (needs re-assembly) and clears its ready / picked-up status' + (ar0 > 0.005 ? ', and removes ' + money(Math.round(ar0 * 100)) + ' from their A/R (owner only)' : '') + '.', ok: '↩ Send back into process', needAny: ['unrack', 'void'], ownerOnly: ar0 > 0.005, ownerMsg: 'This order carries ' + money(Math.round(ar0 * 100)) + ' on A/R — pulling it back clears that debt, so it is the owner\'s', gate: 'back into process ' + ob.number,
        go: function (emp) {
          var kk = V2.ar.kitFor(views().pricebook, views().orders, views().customers, views().money, logFold('till'), logFold('collections'), {}), plan = V2.ar.clearOrderPlan(kk, id, { by: emp.name, at: Date.now() });
          if (plan.arCents > 0 && emp.role !== 'owner') { toast('🔒 This order carries A/R — owner only', true); return; }
          var bp = { orderId: id, reason: note, by: String(emp.name || '—').slice(0, 80) }; if (plan.arCents > 0) bp.arCleared = plan.arCents;
          if (!rec('order.backToProcess', id, bp, emp.id)) return;
          plan.facts.forEach(function (f) { rec(f.type, f.key, f.payload, emp.id); });
          toast('↩ ' + ob.number + ' back into process' + (plan.arCents > 0 ? ' · ' + money(plan.arCents) + ' off A/R' : '')); render(); syncNow(); } });
      return;
    }
    if (kind === 'tfixrem') { tfixRemSave(id, f.dataset.rem, d.get('text')); return; }
    if (kind === 'ticketfix') { tfixSave(id); return; }
    if (kind === 'movestore') {
      var om2 = orderById(v, id), sid = String(d.get('store') || ''); if (!om2 || !sid || sid === String(om2.store)) return;
      var mv = asmXKit(v).moveStore(id, sid), okMv = !!mv; (mv ? mv.facts : []).forEach(function (f) { if (okMv) okMv = rec(f.type, f.key, f.payload); });
      if (okMv) { var rtx = mv.retax, rtOk = !!(rtx && rtx.fact) && rec(rtx.fact.type, rtx.fact.key, rtx.fact.payload); toast(mv.said + moveTaxSaid(rtx, rtOk)); if (mv.text) readyTextNow(id); }
      render(); syncNow(); return;
    }
    if (kind === 'promise') { var pd = String(d.get('promise') || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(pd)) { toast('Pick a date', true); return; } promKit().setPromise(id, pd, 1); return; }    
    if (kind === 'ready') { if (spotGate(id)) return; var wh = String(d.get('where')).trim();     if (!V2.rack.realSpot(wh)) { toast('Ready has to say where the clothes are', true); return; } if (rec('order.ready', id, { orderId: id, where: wh.slice(0, 40) })) { toast('Ready'); readyTextNow(id); } render(); syncNow(); return; }
    if (kind === 'dopen') { var c1 = toCents(d.get('counted')), fl1 = Math.round(drawerKit(views()).drawerFloatTarget() * 100); if (!(c1 >= 0)) { toast('Enter the count', true); return; }
      pinAsk({ title: 'Open the drawer — counted ' + money(c1), ok: 'Open the drawer', need: 'drawer', gate: 'drawer open', go: function (emp) { if (rec('drawer.opened', store(), { store: store(), float: fl1, counted: c1 }, emp.id)) toast(c1 === fl1 ? 'Drawer opened at ' + money(fl1) : 'Opened at ' + money(fl1) + ' — your count ' + money(c1) + ' is flagged'); render(); } }); return; }
    if (kind === 'dclose') { var c2 = toCents(d.get('counted')); if (!(c2 >= 0)) { toast('Enter the count', true); return; }
      pinAsk({ title: 'Close the drawer — counted ' + money(c2), ok: 'Close the drawer', need: 'drawer', gate: 'drawer close', go: function (emp) {
        drawerCloser = { id: emp.id, name: emp.name, at: Date.now() };
        if (rec('drawer.closed', store(), { store: store(), openedId: id, counted: c2 }, emp.id)) {
          toast('Drawer closed');
          var vd = views(), dd = vd.money.drawers.filter(function (x) { return x.id === id; })[0];
          if (dd && !dd.open) setTimeout(function () { try { if (window.__closeDay && (Date.now() - (window.__closeDay.at || 0)) < 30 * 60000) { window.closeDayAfterDrawer(); } else { window.__closeDay = null; window.drawerProdAsk(); } } catch (e) {} }, 0);
          if (dd && !dd.open) { var kd = V2.reports.kitFor(vd.pricebook, vd.orders, vd.customers, vd.money, logFold('till'), {}, { store: store(), who: emp.name }); sendToPrinter({ text: V2.reports.depositSlip(kd, dd), rack: '', qr: '', store: Number(store()), copies: 1 }, true); }
        }
        render(); } }); return; }
  });

  if (!V2) { main('<div class="card"><h2 class="bad">The app did not load</h2></div>'); return; }
  try { boot(); } catch (e) { bootFailed(e); }
})();
