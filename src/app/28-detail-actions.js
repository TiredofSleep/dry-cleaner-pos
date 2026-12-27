/* @detail @price @permission — detailing: what its buttons do, and prices checked again (src/app/28-detail-actions.js) */
  /* @detail @price @hub */
  function repriceCheck(o, emp, go) {
    hubPost('/v2/reprice-check', { orderId: o.id, was: o.total, readyAt: Number.isInteger(o.readyAt) ? o.readyAt : null, actor: emp.id }).then(function (j) {
      if (j && j.ok) { go(); return; }
      toast('⚠ ' + o.number + ' was not re-priced — ' + ((j && j.error) || 'the hub said no') + '. Nothing was changed.', true);
    }).catch(function () { toast('⚠ ' + o.number + ' was not re-priced — the hub could not be reached, and a re-price needs its yes. Nothing was changed; try again, or choose Garment card only.', true); });
  }
  /* @detail @price @render — the question a price-moving change on a Ready ticket asks */
  function detSetAsk(o, rp, why) {
    var lis = rp.pieces.map(function (p) { return '<li>Piece ' + p.n + ' · ' + esc(p.desc) + ': ' + money(p.wasCents) + ' → ' + money(p.nowCents) + '</li>'; }).join('');
    var tix = '🧾 This ticket too — re-price ' + money(rp.was) + ' → ' + money(rp.now);
    window.__v1modal('<h2>👕 This ticket, or its next visit?</h2><p><b>' + esc(o.number) + '</b> is Ready at <b>' + money(rp.was) + '</b>. What you changed prices it at <b>' + money(rp.now) + '</b>:</p><ul>' + lis + '</ul>' +
      (why ? '<p class="muted">🧾 Not on this ticket: ' + esc(why) + '.</p>' : '') + (rp.pieces.some(function (p) { return p.typed; }) ? '<p>💲 <b>A price typed by hand is only for this ticket.</b> The garment card does not keep it.</p>' : '') +
      '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">' + (why ? '<button class="btn" disabled>' + tix + '</button>' : '<button class="btn green" data-act="det-set-ticket">' + tix + '</button>') +
      '<button class="btn" data-act="det-set-card">👕 Garment card only — for its next visit (this ticket stays ' + money(rp.was) + ')</button><button class="back" onclick="closeModal()">Cancel</button></div>' +
      '<p class="muted" style="margin-top:8px">Re-pricing asks for a PIN that can un-rack. It keeps the ticket Ready on its spot, does not text the customer and does not reprint the bag\'s invoice.</p>');
  }
  /* @detail @fact */
  function detSaveOnLeave() {
    if (!det) return true;
    var v = views(), o = detOrder(v); if (!o) return true;
    var d = det.draft, has = d.lines.length || d.orderUpcharges.some(function (u) { return u.basis !== 'percent' && !isDisc(u); });
    if (!has) return true;
    if (!det.fresh) { var was = V2.detailedit.garmentDraft(draftFromOrder(o), o, v.garments), dS = JSON.stringify([d.lines, d.orderUpcharges]); if (dS === JSON.stringify([was.lines, was.orderUpcharges]) || (det.open && dS === det.open)) return true; }
    var wfWait = d.lines.filter(function (l) { return l.wfLbs === 0 && !l.wfLoad; }).length;
    if (wfWait && wfWait === d.lines.length) { detKeep(); return true; }
    if (!det.fresh && !V2.detailedit.canEdit(o) && V2.detailedit.draftStale(d, o, det.base)) { ls(detKey(o.id), null); det = null;
      toast('⚠ ' + o.number + ' was ' + (o.voided ? 'voided' : o.status === 'split' ? 'split into its bags' : 'picked up') + ' at another station while it was open here, so what you typed on it was not saved' + (o.status === 'pickedup' && !o.voided ? '. For the garment card, open the ticket, type it there and press 💾 Save to the garment card' : ''), true); return true; }
    if (!det.fresh && !V2.detailedit.canEdit(o)) { detKeep(); toast('⚠ ' + o.number + ' was ' + (o.voided ? 'voided' : o.status === 'split' ? 'split into its bags' : 'picked up') + ', so leaving did not change it — your edits are kept on this computer' + (o.status === 'pickedup' && !o.voided ? '; open it and press 💾 Save to the garment card to keep them on the garment card (its price never changes)' : ''), true); return true; }
    for (var i = 0; i < d.lines.length; i++) { var l = d.lines[i];
      if (!l.happyBag && !l.priceId && !(Number(l.baseCents) > 0) && !(Number(l.cents) > 0) && l.wfLbs == null && !l.wfLoad) { toast('Piece ' + (i + 1) + ' is not finished — choose what it is (or remove it). Detail saves when you leave, so it stays open until then.', true); det.mode = 'piece'; det.piece = i; render(); return false; } }
    if (!det.fresh && V2.detailedit.typedLoose(d.lines, o) && !V2.detailedit.draftStale(d, o, det.base)) { detSaveNow({}); return !det; }
    detSaveNow({ leave: true, said: '💾 Saved as you left Detail' });
    return !det;
  }
  /* @detail @price @input @permission */
  function detRedo(v, on) {
    var vv = v || views(), l = det && det.draft.lines[det.piece], o = det ? detOrder(vv) : null; if (!l || !o) return;
    if (!det.fresh && V2.detailedit.priceSet(o)) { toast('🔒 ' + o.number + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ' — its total is set, so a Redo goes on a new ticket (🆕 New separate order). Nothing changed.', true); return; }
    if (!on && o.redoAll) { toast('🔁 The whole of ' + o.number + ' is a Redo — the owner takes it off at Whole-order upcharges (↩ Charge it again). Nothing changed.', true); return; }
    if (!on) { var hs = String(l.hsl || '').trim(), r0 = V2.detailedit.redoSet(l, false, vv.pricebook, { returning: !!(hs && V2.pricing.validHsl(hs) && tagSeenBefore(hs, det.piece)) });
      toast(r0.said, !!r0.bad || !!(r0.dropped && r0.dropped.length)); if (r0.bad) return; detKeep(); render(); return; }
    var no = V2.detailedit.redoNo(l); if (no) { toast(no, true); return; }
    var oid = det.orderId, pi = det.piece, lid = l.lineId;
    var mark = function (emp, v2) {
      var l2 = det && det.orderId === oid ? det.draft.lines[pi] : null;
      if (!l2 || (lid ? l2.lineId !== lid : l2 !== l)) { toast('⚠ That piece is no longer open on Detail — nothing was marked. Open it and tap 🔁 Redo again.', true); return; }
      var r = V2.detailedit.redoSet(l2, true, (v2 || vv).pricebook, { by: { id: emp.id, name: emp.name } });
      toast(r.said, !!r.bad); if (r.bad) return;
      detKeep(); render();
      setTimeout(function () { var w = document.getElementById('dlredowhy'); if (w) w.focus(); }, 0);
    };
    var me = detRedoMe(vv); if (me) { mark(me, vv); return; }
    pinAsk({ title: '🔁 Redo — no charge', sub: 'Piece ' + (pi + 1) + ' (' + pieceName(l, vv.pricebook) + ') on ' + o.number + ' costs nothing. A manager or the owner approves a Redo with their PIN — it is written down under their name.', ok: '🔁 Approve the Redo', need: V2.detailedit.REDO_NEEDS, gate: 'redo ' + o.number, go: function (emp, v2) { mark(emp, v2); } });
  }
  /* @detail @price @input @permission */
  function detTyped(act) {
    var v = views(), o = det ? detOrder(v) : null, l = det && det.draft.lines[det.piece]; if (!l || !o) return true;
    if (act === 'det-typed-x') { det.typed = null; render(); return true; }
    var no = function (vv) { var l1 = det && det.draft.lines[det.piece]; return V2.detailedit.typedNo(l1, l1 && l1.priceId ? V2.pricebook.item(vv.pricebook, l1.priceId) : null, det.fresh ? null : detOrder(vv), vv.money, !!det.fresh, withAll(vv).orders); }, w0 = no(v); if (w0) { toast(w0, true); return true; }
    if (act === 'det-typed') { det.typed = { lid: l.lineId || '', price: Number.isInteger(l.typedWas) ? (l.baseCents / 100).toFixed(2) : '', why: l.typedWhy || '' }; render(); setTimeout(function () { var a = document.getElementById('dltprice'); if (a) a.focus(); }, 0); return true; }
    if (act === 'det-typed-off') { var r0 = V2.detailedit.typedSet(l, null); toast(r0.said, !!r0.bad); det.typed = null; detKeep(); render(); return true; }
    var f = det.typed || {}, c = V2.detailedit.priceCents(f.price), t = V2.detailedit.typedSet(JSON.parse(JSON.stringify(l)), c || null, f.why, { id: 'x' }); if (!c) { toast('Type a price from $0.01 to $1,000', true); return true; } if (t.bad) { toast(t.said, true); return true; }
    var oid = det.orderId, pi = det.piece, lid = l.lineId, why = f.why;
    pinAsk({ title: '💲 ' + money(c) + ' for this piece', sub: 'Piece ' + (pi + 1) + ' (' + pieceName(l, v.pricebook) + ') on ' + o.number + ': ' + money(l.baseCents) + ' → ' + money(c) + '. Someone who may change prices enters their PIN — it goes on the Activity log under their name.', ok: '💲 Use this price', need: V2.detailedit.TYPED_NEEDS, gate: 'typed price ' + o.number, go: function (emp, v2) {
      var l2 = det && det.orderId === oid && det.piece === pi ? det.draft.lines[pi] : null; if (!l2 || (lid ? l2.lineId !== lid : l2 !== l)) { toast('⚠ That piece is no longer open on Detail — no price was changed. Open it and type it again.', true); return; }
      var n2 = no(v2 || views()); if (n2) { toast(n2, true); return; } var r = V2.detailedit.typedSet(l2, c, why, { id: emp.id, name: emp.name }, !det.fresh && o.status === 'ready'); toast(r.said, !!r.bad); if (r.bad) return; det.typed = null; detKeep(); render(); } });
    return true;
  }
  /* @detail @input — every Detail button */
  function detAct(act, b) {
    var v, book, l, up, r;
    if (act === 'det-open') { if (det && det.orderId !== b.dataset.id && !detSaveOnLeave()) return true; detOpen(b.dataset.id, b.dataset.look ? { look: true } : undefined); deAtPiece(b.dataset.id, b.dataset.i); return true; }
    if (!det) return false;
    if (/^det-(save|piece-done|piece-next|item|add|edit|change)$/.test(act) && attnHold()) return true;
    if (!det.fresh && (/^det-(add|bulk|remove|bagwf|oc|wfload|wfsave)$/.test(act) || (act === 'det-oc-del' && !isDisc(det.draft.orderUpcharges[Number(b.dataset.i)])))) {
      var sO = detOrder(views()); if (sO && V2.detailedit.priceSet(sO)) { toast('🔒 ' + sO.number + ' is ' + (sO.status === 'pickedup' ? 'picked up' : 'Ready') + ' — its total is set, so ' + (/^det-(oc|oc-del)$/.test(act) ? 'its charges stay as they were racked' : /^det-wf/.test(act) ? 'its weight stays as it was racked' : 'no piece goes on or comes off it here') + '. A new garment goes on 🆕 New separate order; to change the ticket itself, un-rack it first.', true); return true; }
    }
    if (act === 'det-pickup') { var dpo = orderById(views(), b.dataset.id); if (!dpo || !detLeaveTo('customers')) return true; pick.cust = dpo.custId; pick.order = null; render(); window.scrollTo(0, 0); return true; }
    if (act === 'det-flag') { det.mode = 'order'; det.piece = null; det.pending = null; ovFlag = String(b.dataset.id) + ':' + b.dataset.i; detKeep(); render(); window.scrollTo(0, 0); return true; }
    if (act === 'det-close') { var back = det.from || 'detail', cBoard = det.board || ''; if (!detSaveOnLeave()) return true; if (det) { intakeDraftLeave(); detKeep(); det = null; } if (op && op.tab === tab) op.tab = back; tab = back; render(); if (back === 'home' && typeof homeBoardAgain === 'function') homeBoardAgain(cBoard); return true; }    
    if (act === 'det-discard') { try { var dAb = orderById(views(), det.orderId), cAb = dAb ? views().customers.filter(function (x) { return x.id === dAb.custId; })[0] : null; trail('detail-abandoned', cAb ? ((cAb.first || '') + ' ' + (cAb.last || '')).trim() : '', { cid: dAb && dAb.custId, order: dAb && dAb.number }); } catch (e) {} ls(detKey(det.orderId), null); det = null; tab = 'detail'; toast('Changes discarded — nothing was recorded'); render(); return true; }
    if (act === 'det-add') { detOpenPiece(det.draft.lines.length); return true; }
    if (act === 'det-edit') { det.cardView = null; detOpenPiece(Number(b.dataset.i)); return true; }
    if (act === 'det-card') { var ci = Number(b.dataset.i); det.cardView = ci; det.fullForm = null; detOpenPiece(ci, true); return true; }    
    if (act === 'det-remove') { dwKit().remove(Number(b.dataset.i)); return true; }
    if (act === 'det-back') { det.mode = det.draft.lines[det.piece] ? 'piece' : 'order'; render(); return true; }
    if (act === 'det-garhist') { window.go('garment', { hsl: String(b.dataset.h || '') }); return true; }
    if (act === 'det-wfsave') { detWfSave(b.dataset.i); return true; }
    if (act === 'det-wffocus') { det.mode = 'order'; det.piece = null; render(); var wfe = document.getElementById('wfw'); if (wfe) { try { wfe.focus(); wfe.select(); } catch (e) {} } return true; }
    if (act === 'det-spot-start' && b.dataset.now === '1') { detSpotNow(); return true; }
    if (act === 'det-spot-stop' && b.dataset.save === '1') { detSpotStopSave(); return true; }
    if (act === 'det-wfload' || act === 'det-stain' || act === 'det-stain-rm' || act === 'det-spot-start' || act === 'det-spot-stop') {
      var dv = views(), dl = det.draft.lines[act === 'det-wfload' && b.dataset.i != null && b.dataset.i !== '' ? Number(b.dataset.i) : det.piece]; if (!dl) return true; var dk = dxKit(dv, dl.priceId ? V2.pricebook.item(dv.pricebook, dl.priceId) : null), msg = '';
      if (act === 'det-wfload') { var wne = b.dataset.i != null && document.getElementById('wfnote'); msg = dk.wfLoad(dl, wne ? wne.value : (dl.wfNote || '')); }
      else if (act === 'det-stain') { var se = document.getElementById('dp-stain'); msg = dk.addStain(dl, se ? se.value : '', b.dataset.nr === '1'); }
      else if (act === 'det-stain-rm') dk.removeStain(dl, Number(b.dataset.si));
      else if (act === 'det-spot-start') { var dso = det.fresh ? null : detOrder(dv); if (dso && V2.detailedit.priceSet(dso)) { dl.spotStart = Date.now(); detKeep(); render(); return true; }
        if (dso && (dl.lineId ? V2.split.lineDone(dso, dl) : dso.status === 'assembled')) { toast('🧴 Not sent to spotting — ' + (dl.lineId ? spotDoneWhy(Object.assign({}, dso, { lines: det.draft.lines }), [dl.lineId]) : 'a new piece on ' + dso.number + ', which is already assembled — un-assemble the ticket first (↩📦 Un-assemble on the order)') + ', then start the timer', true); return true; }    
        dl.spotStart = Date.now(); dl.toSpot = true; msg ='🧴 Timer running — this piece goes to spotting when the detail is saved (it comes back when it is scanned onto a bay at Assembly)'; }
      else msg = dk.spotStop(dl);
      if (msg) toast(msg); detKeep(); render(); return true;
    }
    if (act === 'det-ret-edit') { var rf = b.dataset.f || ''; det.fullForm = det.piece; dwKit().openAll(det.piece);
      if (rf === 'item') { det.mode = 'pick'; det.pending = null; render(); window.scrollTo(0, 0); return true; }
      render(); setTimeout(function () { var sel = { hsl: '#dlhsl', desc: '#dld', color: '#dlcolor', pattern: '#dlpattern', brand: '#dlbrand', issue: '[data-dp="issue"]', note: '[data-dp="note"]'  , damage: '#dp-stain' }[rf], fe = sel ? document.querySelector(sel) : null; if (fe) { fe.focus(); try { fe.scrollIntoView({ block: 'center' }); } catch (e) {} } else if (rf === 'up') { var uh = document.querySelector('[data-act="det-up"]'); if (uh) try { uh.scrollIntoView({ block: 'center' }); } catch (e) {} } }, 0); return true; }
    if (act === 'det-change') { det.mode = 'pick'; det.pending = null; render(); window.scrollTo(0, 0); return true; }
    if (act === 'det-hslnew') { var hl = det.draft.lines[det.piece], vH = views(); if (!hl || !/^[12][0-9]{7}$/.test(String(hl.hsl || '').trim())) { toast('No heat-seal on this piece yet — scan one first', true); return true; }
      hslKit(vH, op ? V2.employees.emp(vH.staff, op.empId) : null).hslRetagAsk(String(hl.hsl).trim(), { oid: det.orderId, i: det.piece }); return true; }
    if (act === 'det-sv') { det.sv = b.dataset.sv || ''; render(); return true; }
    if (act === 'det-item') { detPickItem(b.dataset.id); return true; }
    if (act === 'det-piece-done') { if (!dePieceOk()) return true; det.mode = 'order'; det.piece = null; det.pending = null; detKeep(); render(); window.scrollTo(0, 0); return true; }
    if (act === 'det-piece-next') { if (!dePieceOk()) return true; detKeep(); dwKit().saveAndNext(det.piece); return true; }
    if (act === 'det-wz-next') { dwKit().next(det.piece); return true; }
    if (act === 'det-wz-prev') { dwKit().prev(det.piece); return true; }
    if (act === 'det-wz-updone') { dwKit().upDone(det.piece); return true; }
    if (act === 'det-save') { detFinish(); return true; }
    if (act === 'det-note-edit') { detNoteEdit(); return true; }
    if (act === 'det-set-card') { window.closeModal(); detSaveNow({ setApply: 'card' }); return true; }
    if (act === 'det-set-ticket') { var oT = detOrder(views()); if (!oT) return true; window.closeModal();
      pinAsk({ title: '🧾 Re-price ' + oT.number, sub: 'This Ready ticket is priced again from what you changed. It stays Ready on its spot; the customer is not texted.', ok: 'Re-price it', need: 'unrack', gate: 're-price ' + oT.number, go: function (emp) { repriceCheck(oT, emp, function () { if (!det || det.orderId !== oT.id) { toast('⚠ ' + oT.number + ' was not re-priced — it is no longer open on Detail. Nothing was changed; open it and press Save again.', true); return; } detSaveNow({ setApply: 'ticket', actor: emp.id }); }); } }); return true; }
    if (det.fresh && (act === 'det-rem-add' || act === 'det-bagwf' || act === 'det-disc') && intakeDraftAct(act)) return true;
    if (act === 'det-rem-add') { var rt = String((document.getElementById('det-rem') || {}).value || '').trim(); if (!rt) { toast('Type the reminder first', true); return true; } if (rec('order.reminder', det.orderId, { orderId: det.orderId, reminderId: uid('r'), text: rt.slice(0, 500) })) { toast('Reminder added'); render(); syncNow(); } return true; }
    v = views(); book = v.pricebook;
    if (act === 'det-up') {
      l = det.draft.lines[det.piece]; up = book.upcharges.filter(function (u) { return u.upId === b.dataset.up; })[0]; if (!l || !up) return true;
      r = V2.pricing.toggleLineUpcharge(l, up, { hslFeeElsewhere: hslFeeElsewhere });
      if (r.refused) toast(r.refused, true); else if (r.needAmount) det.pending = { kind: 'line', upId: up.upId, amount: '', reason: '' }; else { det.draft.lines[det.piece] = r.line; if (r.note) toast(r.note); }
      var fl = det.draft.lines[det.piece], feeAsk = !r.refused && !r.needAmount && V2.setupfee.isFee(up) && V2.setupfee.hasFee(fl) && fl.hsl && V2.pricing.validHsl(fl.hsl) && fl.rollOk !== fl.hsl && !garmentFor(v, fl.hsl, det.orderId) && !tgPick && !ntPick;
      detKeep(); render(); if (det.pending) setTimeout(function () { var a = document.querySelector('[data-dm="amount"]'); if (a) a.focus(); }, 0);
      if (feeAsk) tagRollAsk(v, det.piece, fl.hsl, 'fee');
      return true;
    }
    if (act === 'det-notag') { var nl = det.draft.lines[det.piece]; if (!nl && det.piece === det.draft.lines.length) { nl = { desc: '', baseCents: 0, upcharges: [], lineId: uid('p') }; det.draft.lines.push(nl); } if (!nl) return true; var nit = nl.priceId ? V2.pricebook.item(v.pricebook, nl.priceId) : null; toast(dxKit(v, nit).noTag(nl)); nl.upcharges = (nl.upcharges || []).filter(function (u) { return !V2.pricing.isNewHslFee(u); }); dwKit().noTag(); detKeep(); render(); return true; }
    if (act === 'det-redo') { detRedo(v, b.dataset.on === '1'); return true; }
    if (act === 'det-bulk') { window.__baPick = null; bulkKit().bulkOpen(); setTimeout(function () { var q = document.getElementById('baq'); if (q) q.focus(); }, 0); return true; }
    if (act === 'det-bagwf') {
      var wo = detOrder(v); if (!wo) return true;
      var wr = V2.detailextras.kitFor(book, { number: wo.number }).bagIsWF(wo, det.draft, function (m) { return window.confirm(m); });
      if (wr.kind && rec('order.set', wo.id, { orderId: wo.id, set: { kind: 'washfold' } }) && rec('order.noted', wo.id, { orderId: wo.id, note: wr.note })) { wr.line.wfLbs = 0;   det.draft.lines = [wr.line]; det.piece = null; det.mode = 'order'; detKeep(); toast(wr.msg); syncNow(); }
      else if (wr.msg) toast(wr.msg, true);
      render(); return true;
    }
    if (act === 'det-alt') {
      var ae = document.getElementById('altprice'), ao = detOrder(v);
      var am = V2.detailextras.kitFor(book, { number: ao ? ao.number : '' }).alterationsPrice(det.draft, ae ? ae.value : 0); if (am === V2.pricing.TYPED_AMOUNT_WHY) { toast(am, true); return true; } toast(am); detKeep(); render(); return true;
    }
    if (act === 'det-alt-off') { detAltOff(v); return true; }
