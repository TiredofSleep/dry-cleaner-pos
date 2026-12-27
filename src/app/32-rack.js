/* @rack @sms @assemble — racking: scanning to a spot, the ready texts, undo (src/app/32-rack.js) */
  /* @rack — the rack mode in force */
  function rackModeNow(v) { return V2.rack.modeNow(rk.pick, v.pricebook.rackMode); }
  /* @rack — one order racked into THIS session */
  function rackSessAdd(o, cust, loc) { try { rkSess().rackSessAdd(o.number, o.custId, loc); rkSessKeep(); } catch (e) { try { errK().errNote('error', 'rack session count: ' + ((e && e.message) || e), 'rackSessAdd', null, null, (e && e.stack) || ''); } catch (_e) {} } }
  /* @rack @employee */
  function rkSess() { rkSessBack(); var v = views(), e = op && op.tab === 'rack' ? V2.employees.emp(v.staff, op.empId) : null; return asmXKit(v, e).rackSession(rk); }
  /* @rack — today's Rack count survives a reload */
  function rkSessDay() { return new Date().toLocaleDateString('en-US', { timeZone: V2.shop.TIMEZONE }); }
  /* @rack — bring today's kept count back into the Rack state after a reload */
  function rkSessBack() { if (rk.__rackSess || rk.sessBack) return; rk.sessBack = true; try { var k = JSON.parse(ls('dcpos-v2-racksess-' + S.id) || 'null'); if (k && k.ids && k.day === rkSessDay()) rk.__rackSess = { emp: k.emp || '', at: k.at || Date.now(), ids: k.ids }; } catch (e) {} }
  /* @rack — keep the count on this tablet after every change to it */
  function rkSessKeep() { var r = rk.__rackSess; if (r) ls('dcpos-v2-racksess-' + S.id, JSON.stringify({ day: rkSessDay(), emp: r.emp, at: r.at, ids: r.ids })); }
  /* @press @rack */
  function rackSpotHold(o) { var why = o.status === 'ready' ? '' : spotHoldWhy(o); if (why) { rk.msg = { kind: 'bad', text: why }; trail('rack-refused', why, { cid: o.custId, order: o.number }); render(); } return !!why; }
  /* @rack @scan */
  function rackScanNow(code) {
    var v = views(), cust = custOf(v); code = String(code || '').trim(); rk.msg = null; rk.manual = null;
    if (!code) { render(); return; }
    if (truckOn() && /^ALT-/i.test(code)) { rackAltScan(v, cust, code); return; }
    var f = findScan(v, code);
    if (!f && truckOn()) { f = rackTailScan(v, code); if (f === false) return; }
    if (!f) { rk.msg = { kind: 'bad', text: '"' + code + '" not found — scan the order\'s barcode' }; render(); return; }
    var o = f.order, c = cust[o.custId];
    if (truckOn()) {
      if (o.voided) { rk.msg = { kind: 'bad', text: o.number + ' was voided' }; render(); return; }
      if (o.status === 'pickedup') { rk.msg = { kind: 'bad', text: o.number + ' was already picked up' }; render(); return; }
      if (o.status === 'split') { rk.msg = { kind: 'bad', text: o.number + ' became bag invoices — scan the BAG tickets' }; render(); return; }
      if (o.alterations && o.status !== 'ready') {
        if (o.where === OUT_TO_ALTER || (!o.altBackAt && (o.status === 'received' || o.status === 'detailed'))) { rackAltScan(v, cust, 'ALT-' + o.number); return; }
        rk.msg = { kind: 'bad', text: '🧵 ' + o.number + ' is alterations — it is racked at the store, never on the van (to send it out, scan its ALT- code)' }; render(); return; }
      var van = '🚚 ' + truckVan();
      if (o.status === 'ready') { var mvT = { orderId: o.id, where: van }; if (o.where) mvT.from = o.where; if (rec('order.moved', o.id, mvT)) { rackSessAdd(o, c, van); rk.msg = { kind: 'ok', text: '🚚 ' + o.number + ' → ' + truckVan() }; } render(); syncNow(); return; }
      if (rackSpotHold(o)) return;
      if (rec('order.ready', o.id, { orderId: o.id, where: van })) { readyTextNow(o.id); rackSessAdd(o, c, van); rk.msg = { kind: 'ok', text: '🚚 ' + o.number + ' ready · on ' + truckVan() + ' · ' + custName(c) }; }
      render(); syncNow(); return;
    }
    var d = V2.rack.decide(o, c, rackModeNow(v));
    if (d.act === 'split') { rk.msg = { kind: 'bad', text: o.number + ' became bag invoices (' + o.childOrders.map(function (id) { var k = orderById(v, id); return k ? k.number : ''; }).filter(Boolean).join(', ') + ') — scan the BAG tickets' }; render(); return; }
    if (d.act === 'refuse') { rk.msg = { kind: 'bad', text: d.msg }; trail('rack-refused', d.msg, { cid: o.custId, order: o.number }); render(); return; }
    if ((d.act === 'manual' || d.act === 'ready') && rackSpotHold(o)) return;
    if (d.act === 'manual') { rk.manual = { orderId: o.id, why: d.msg, finish: !!d.finish }; render(); setTimeout(function () { var e = document.getElementById('rk-loc'); if (e) e.focus(); }, 0); return; }
    if (d.act === 'stay' || d.act === 'still') { rk.msg = { kind: 'info', text: d.msg }; render(); return; }
    if (d.act === 'move') {
      var mv = { orderId: o.id, where: d.where }; if (d.from) mv.from = d.from;
      if (!rec('order.moved', o.id, mv)) return; rackSessAdd(o, c, d.where);
      rk.msg = { kind: d.lineFlip ? 'warn' : 'ok', text: d.msg }; render(); syncNow(); return;
    }
    var rid = d.finish ? rackFinish(o) : o.id; if (!rid) { render(); return; }
    if (!rec('order.ready', rid, { orderId: rid, where: d.where })) return; readyTextNow(rid); var ro = orderById(views(), rid) || o; rackSessAdd(ro, c, d.where);
    if (rid !== o.id) rackFinishPrint(rid);
    rk.msg = { kind: 'ok', text: ro.number + ' ready · ' + d.where + ' · ' + custName(c) + (d.finish ? ' — finished at Rack (it never crossed assembly)' : '') }; render(); syncNow();
  }
  var ASM_HOLD_KEY = 'dcpos-v2-asm-held', ASM_HOLD_CAP_MS = 60 * 60000;
  /* @sms @assemble @storage — the ready texts held on this tablet while the assembler is still on Assemble */
  function asmHeld() { try { return JSON.parse(ls(ASM_HOLD_KEY) || '[]'); } catch (e) { return []; } }
  /* @sms @assemble */
  function asmHoldText(oid, again) { var h = asmHeld(), was = h.filter(function (x) { return x.id === oid; })[0]; if (!was) { was = { id: oid, at: Date.now() }; h.push(was); rec('order.set', oid, { orderId: oid, set: { readyTextHeldAt: Date.now() } }); } if (again) was.again = 1; ls(ASM_HOLD_KEY, JSON.stringify(h)); }
  /* @sms @assemble — the held ready texts go when Assemble is left */
  function asmFlushTexts(all) { var h = asmHeld(), keep = [], now = Date.now(), go = [], again = {}; h.forEach(function (x) { if (all || now - x.at >= ASM_HOLD_CAP_MS) { go.push(x.id); if (x.again) again[x.id] = 1; } else keep.push(x); }); ls(ASM_HOLD_KEY, keep.length ? JSON.stringify(keep) : null); asmSendHeld(go, again); }
  /* @sms @assemble */
  function asmSendHeld(ids, again) { if (!ids || !ids.length) return 0; var v = views(), told = logFold('textLog').told, done = {}, n = 0;
    ids.forEach(function (id) { var o = orderById(v, id); if (!o || o.status !== 'ready' || (told[o.id] && !(again && again[o.id] && told[o.id] < (o.readyAt || 0))) || done[o.custId]) return;     if (V2.texts.readyText(o, v.pricebook, v.orders, v.customers, v.money).held) return; done[o.custId] = 1; n++; readyTextNow(o.id); });
    return n; }
  /* @sms @assemble */
  function asmReadyHeld(oid) { var v = views(), o = orderById(v, oid); return !o || !!V2.texts.readyText(o, v.pricebook, v.orders, v.customers, v.money).held; }
  /* @sms @assemble @order */
  function asmRush(oid, parent) { var o = orderById(views(), oid); if (o && o.rushSet) return !!o.rush;   return !!((o && o.rush) || (parent && parent.rush)); }
  /* @sms @switch — an automatic text */
  function textOut(kind, custId, d, orderIds, after) {
    if (!d.sent) { rec('text.logged', custId, { custId: custId, kind: kind, status: 'not-sent', orderIds: (orderIds || []).slice(0, 50), reason: String(d.reason || '').slice(0, 300) }); return; }
    if (d.toAll && d.toAll.length > 1) { d.toAll.forEach(function (n, i) { textOut(kind, custId, Object.assign({}, d, { to: n, toAll: null }), orderIds, i === 0 ? after : null); }); return; }
    var hid = '', tid = textTid();
    var logIt = function (st, why, sid, wt) { var p = { custId: custId, kind: kind, status: st, to: d.to, body: d.body, orderIds: (orderIds || []).slice(0, 50) }; if (!custId) delete p.custId; if (why) p.reason = String(why).slice(0, 300); if (sid) p.sid = String(sid).slice(0, 64); if (hid) p.heldId = String(hid).slice(0, 40); if (wt) p.wait = wt; rec('text.logged', custId || ('ph' + String(d.to || '').replace(/[^0-9]/g, '').slice(-10)), p); syncNow(); if (after) after(wt ? 'waiting' : st, wt ? TEXT_WAIT_WORDS : why); };
    fetch('/v2/sms', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, to: d.to, body: d.body, kind: kind, custId: custId, orderIds: kind === 'ready' ? (orderIds || []).slice(0, 50) : undefined, tid: tid }) })
      .then(function (r) { return r.json(); })
      .then(function hand1093(j) { if (j && j.pin && j.door1093 && !j.retry1093) { pinRetry1093(j, '/v2/sms', { to: d.to, body: d.body, kind: kind, custId: custId, orderIds: kind === 'ready' ? (orderIds || []).slice(0, 50) : undefined, tid: tid }).then(function (j2) { hand1093(Object.assign({ retry1093: true }, j2)); }); return; }
        if (j && j.noAnswer) { logIt('failed', 'the hub did not answer', null, tid); return; }
        hid = (j && j.heldId) || ''; if (j && j.combined) logIt('held', j.error); else if (j && j.queued) logIt('queued', j.error); else if (j && j.ok) logIt('sent', null, j.sid); else if (j && j.blocked) logIt('blocked-' + j.blocked, j.error); else if (j && j.off) logIt('off', j.refused); else logIt('failed', (j && (j.error || j.refused)) || 'no answer'); tfAfter(j, d, kind, custId); }, function () { logIt('failed', 'the hub did not answer', null, tid); });
  }
  var TEXT_WAIT_WORDS = '📶 No internet — the text goes by itself once this tablet is back online';
  /* @sms */
  function textTid() { return 'tx' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  /* @sms @rack @switch — the ready text through the hub's sender */
  function readyTextNow(oid, again) {
    var v = views(), o = orderById(v, oid);
    if (!o || o.status !== 'ready') { if (!again) { setTimeout(function () { readyTextNow(oid, true); }, 500); return; }
      if (o && ['received', 'detailed', 'inprocess', 'assembled'].indexOf(o.status) >= 0) { rec('text.logged', o.custId, { custId: o.custId, kind: 'ready', status: 'not-sent', orderIds: [o.id], reason: ('Racked, but this tablet still read the order as ' + (o.status || 'not ready') + ' — no ready text was sent; text the customer').slice(0, 300) }); syncNow(); }
      return; }
    var d = V2.texts.readyText(o, v.pricebook, v.orders, v.customers, v.money);
    if (d.held) return;
    if (!d.sent) { rec('text.logged', o.custId, { custId: o.custId, kind: 'ready', status: 'not-sent', orderIds: [o.id], reason: String(d.reason || '').slice(0, 300) });
      if (d.reason === V2.texts.NO_TEXTABLE) { var cr = V2.texts.callRequest(o, v.customers, v.orders, logFold('inbox')); if (cr) rec('inbox.message', cr.id, cr); }
      syncNow(); return; }
    var told = v.orders.filter(function (x) { return x.custId === o.custId && x.status === 'ready' && !x.voided; }).map(function (x) { return x.id; }).slice(0, 50);
    (d.toAll && d.toAll.length > 1 ? d.toAll.slice(1) : []).forEach(function (n) { textOut('ready', o.custId, Object.assign({}, d, { to: n, toAll: null }), told, null); });
    var hid = '', tid = textTid();
    var logIt = function (st, why, sid, wt) { var p = { custId: o.custId, kind: 'ready', status: st, to: d.to, body: d.body, orderIds: told }; if (why) p.reason = String(why).slice(0, 300); if (sid) p.sid = String(sid).slice(0, 64); if (hid) p.heldId = String(hid).slice(0, 40); if (wt) p.wait = wt; rec('text.logged', o.custId, p); syncNow(); };
    fetch('/v2/sms', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, to: d.to, body: d.body, kind: 'ready', custId: o.custId, orderIds: told, tid: tid }) })
      .then(function (r) { return r.json(); })
      .then(function hand1093(j) { if (j && j.pin && j.door1093 && !j.retry1093) { pinRetry1093(j, '/v2/sms', { to: d.to, body: d.body, kind: 'ready', custId: o.custId, orderIds: told, tid: tid }).then(function (j2) { hand1093(Object.assign({ retry1093: true }, j2)); }); return; }
        if (j && j.noAnswer) { logIt('failed', 'the hub did not answer', null, tid); toast(TEXT_WAIT_WORDS.replace('the text', 'the ready text')); return; }
        hid = (j && j.heldId) || ''; if (j && j.combined) { logIt('held', j.error); toast('📲 ' + (custName(custOf(v)[o.custId]) || fmtPh(d.to)) + ' gets one ready text in ' + Math.max(1, Math.round((+j.waitMs || 120000) / 60000)) + ' min — anything else of theirs racked now goes in the same text'); } else if (j && j.queued) { logIt('queued', j.error); toast('🌙 Held for quiet hours — ' + (custName(custOf(v)[o.custId]) || fmtPh(d.to)) + ' gets it after 8am'); } else if (j && j.ok) { logIt('sent', null, j.sid); toast('Ready text sent'); } else if (j && j.off) { logIt('off', j.refused); toast('Ready text not sent: texting is switched off on the hub. Ask the owner to turn it back on.'); } else { logIt('failed', (j && (j.refused || j.error)) || 'no answer'); toast('The ready text did not go: ' + ((j && (j.refused || j.error)) || 'no answer'), true); } tfAfter(j, d, 'ready', o.custId); },
        function () { logIt('failed', 'the hub did not answer', null, tid); toast(TEXT_WAIT_WORDS.replace('the text', 'the ready text')); });
  }
  /* @rack @assemble @bag — an order still at assembly finished at Rack */
  function rackFinish(o) {
    var v = views(); o = orderById(v, o.id); if (!o) return null;
    if (o.status !== 'inprocess' || !V2.rack.atAssembly(o)) return o.id;
    var ls = o.lines || [];
    if (!(o.childOrders || []).length || !ls.length || ls.some(function (l) { return !l.lineId; })) return o.id;
    var rate = taxRate(v, o.store); if (rate == null) { toast('The price book has no sales tax for this store yet', true); return null; }
    var pls = V2.assembly.buildBagging(o, [{ lineIds: ls.map(function (l) { return l.lineId; }), kind: 'manual' }], { orders: v.orders, rate: rate, newId: function () { return uid('o'); }, release: 'always', item: asmCtx(v).item });
    if (!pls.length || !rec('order.bagged', o.id, pls[0])) return null;
    asmCarry(o.id);
    trail('rack-finished', o.number + ' → ' + pls[0].bag.number + ' finished at Rack', { cid: o.custId, order: o.number });
    return pls[0].bag.orderId;
  }
  /* @rack @print — the last bag made at Rack gets its own invoice */
  function rackFinishPrint(id) { var vb = views(), bo = orderById(vb, id); if (bo) printTicket(bo, vb, false, false); }
  /* @rack — manual mode's Save */
  function rackManualSave() {
    var m = rk.manual, v = views(), o = m && orderById(v, m.orderId); if (!o) { rk.manual = null; render(); return; }
    var loc = String((document.getElementById('rk-loc') || {}).value || '').trim().slice(0, 40), note = String((document.getElementById('rk-note') || {}).value || '').trim().slice(0, 200);
    if (!V2.rack.realSpot(loc)) { toast('Type where you put it — "Ready" has to say where the clothes are', true); return; }
    if (o.status !== 'ready' && spotGate(o.id)) return;
    if (m.finish && o.status !== 'ready') {
      var rid = rackFinish(o); if (!rid) { render(); return; }
      if (!rec('order.ready', rid, Object.assign({ orderId: rid, where: loc }, note ? { note: note } : {}))) return; readyTextNow(rid);
      var ro = orderById(views(), rid) || o; rackSessAdd(ro, custOf(v)[o.custId], loc); if (rid !== o.id) rackFinishPrint(rid);
      rk.manual = null; rk.msg = { kind: 'ok', text: ro.number + ' ready · ' + loc + (note ? ' — ' + note : '') + ' — finished at Rack (it never crossed assembly)' }; render(); syncNow(); return;
    }
    var ok = o.status === 'ready' ? rec('order.moved', o.id, Object.assign({ orderId: o.id, where: loc }, o.where ? { from: o.where } : {}, note ? { note: note } : {}))
                                  : rec('order.ready', o.id, Object.assign({ orderId: o.id, where: loc }, note ? { note: note } : {}));
    if (!ok) return; if (o.status !== 'ready') readyTextNow(o.id); rackSessAdd(o, custOf(v)[o.custId], loc);
    rk.manual = null; rk.msg = { kind: 'ok', text: o.number + ' ready · ' + loc + (note ? ' — ' + note : '') }; render(); syncNow();
  }
  var VANS = V2.shop.VANS;
  /* @rack @route @storage — whether this tablet is in on-truck mode */
  function truckOn() { return ls('dcpos-v2-ontruck') === '1'; }
  /* @rack @route — the van this tablet is loading */
  function truckVan() { var x = ls('dcpos-v2-van'); return VANS.indexOf(x) >= 0 ? x : VANS[0]; }
  /* @rack — open the ↩ box on one order */
  function rackUndoOpen(id) {
    var o = id ? orderById(views(), id) : null; rk.manual = null;
    if (!o) { rk.msg = { kind: 'bad', text: 'Order not found' }; rk.undo = null; rk.unrack = null; render(); return; }
    if (o.voided || !(o.status === 'ready' || o.status === 'assembled')) { rk.msg = { kind: 'warn', text: o.number + ' is ' + (o.voided ? 'voided' : statusWord(o)) + ' — only an order on the rack, or assembled and waiting, can be sent back from here' }; rk.undo = null; rk.unrack = null; render(); return; }
    rk.msg = null; rk.undo = o.id; rk.unrack = o.status === 'ready' ? o.id : null; render();
    setTimeout(function () { var w = document.querySelector('form[data-form="unasm"] input[name="why"]'); if (w) w.focus(); }, 0);
  }
  /* @rack @render — the ↩ Un-rack / Un-assemble box */
  function rackUndoHtml(v, cust) {
    var uo = rk.undo ? orderById(v, rk.undo) : null; if (uo && !(uo.status === 'ready' || uo.status === 'assembled') || (uo && uo.voided)) { if (rk.unrack === rk.undo) rk.unrack = null; rk.undo = null; uo = null; }
    var h = '<div class="card"><h2 style="margin:0">↩ Un-rack / Un-assemble</h2><form data-form="rk-undo" class="row" style="margin-top:8px"><label style="flex:1">Scan or type the ticket<input name="code" id="rk-undo-code" autocomplete="off" placeholder="an order on the rack, or assembled and waiting"></label><button class="plain">Find</button></form>';
    if (uo) {
      h += '<div class="card note" style="margin-top:10px"><b class="num">' + esc(uo.number) + '</b> ' + esc(custName(cust[uo.custId])) + ' · ' + (uo.status === 'ready' ? 'on the rack at <b>' + esc(uo.where || '—') + '</b>' : 'assembled, waiting to rack');
      if (uo.status === 'ready') h += '<div style="margin-top:8px"><b>Un-rack</b> <span class="muted">— back to production for a fix; it leaves the rack, scan it again when it is ready</span><div class="chips">' +
        ['Spot found', 'Touch-up', 'Wrinkled', 'Damage', 'Re-clean'].map(function (r) { return '<button class="chip" data-act="rk-unrack-do" data-reason="' + esc(r) + '">' + esc(r) + '</button>'; }).join('') + '</div></div>';
      h += '<form data-form="unasm" data-id="' + esc(uo.id) + '" class="row" style="margin-top:8px"><label style="flex:1"><b>Un-assemble</b> <span class="muted">— back to In Process, scanned into a bay again. Why? (on the history)</span><input name="why" placeholder="e.g. wet-press shirts need re-pressing"></label><button class="plain" style="color:var(--warn)">↩📦 Un-assemble</button></form>' +
        '<div class="row" style="margin-top:6px"><button class="plain" data-act="rk-undo-cancel">Cancel</button></div></div>';
    }
    return h + '</div>';
  }
