/* @detail — detailing: what a scan does (src/app/29-detail-scan.js) */
    if (act === 'det-oc') {
      up = book.upcharges.filter(function (u) { return u.upId === b.dataset.up; })[0]; if (!up) return true;
      r = V2.pricing.toggleOrderCharge(det.draft.orderUpcharges.filter(function (u) { return !isDisc(u); }), up, { book: book });
      if (r.needAmount) det.pending = { kind: 'order', upId: up.upId, amount: '', reason: '', unit: '$' }; else det.draft.orderUpcharges = r.orderUpcharges.concat(det.draft.orderUpcharges.filter(isDisc));
      detKeep(); render(); if (det.pending) setTimeout(function () { var a = document.querySelector('[data-dm="amount"]'); if (a) a.focus(); }, 0); return true;
    }
    if (act === 'det-oc-del') {
      var gone = det.draft.orderUpcharges[Number(b.dataset.i)]; if (!gone) return true;
      if (!isDisc(gone)) { det.draft.orderUpcharges.splice(Number(b.dataset.i), 1); detKeep(); render(); return true; }
      var od = detOrder(views());
      pinAsk({ title: 'Take the discount off ' + (od ? od.number : ''), ok: 'Take it off', ownerOnly: true, ownerMsg: 'A discount comes off only with an owner PIN', gate: 'owner gate — DISCOUNT OFF ' + (od ? od.number : ''),
        go: function (owner, v2) { var o4 = detOrder(v2); if (!o4) return; var left = discountsNow(o4), k = left.map(function (x) { return JSON.stringify(x); }).indexOf(JSON.stringify(gone)); if (k >= 0) left.splice(k, 1); detSaveNow({ discounts: left, actor: owner.id, stay: true, said: 'Discount taken off by ' + owner.name }); } });
      return true;
    }
    if (act === 'det-redoall') { var ra0 = detOrder(views()); if (!ra0) return true; var no0 = V2.detailedit.redoAllNo(ra0, paidOn(views(), ra0)); if (no0) { toast(no0, true); return true; } det.redoAsk = det.redoAsk === ra0.id ? null : ra0.id; render(); if (det.redoAsk) setTimeout(function () { var w = document.getElementById('det-redowhy'); if (w) w.focus(); }, 0); return true; }
    if (act === 'det-redoall-x') { det.redoAsk = null; render(); return true; }
    if (act === 'det-redoall-go') {
      var rv = views(), ro = detOrder(rv); if (!ro) return true;
      var rno = V2.detailedit.redoAllNo(ro, paidOn(rv, ro)); if (rno) { toast(rno, true); return true; }
      var rwhy = String((document.getElementById('det-redowhy') || {}).value || '').replace(/[<>]/g, '').trim().slice(0, 200) || 'Redo', rid = ro.id;
      pinAsk({ title: '🔁 Redo ' + ro.number + ' — no charge', sub: rwhy + '. Every piece and order charge comes off. The owner’s PIN does it now; anyone else’s sends the owner a request.', ok: 'Redo it, or send the request', gate: 'REDO ' + ro.number,
        go: function (emp, v2) {
          if (det && det.fresh && det.fresh.id === rid) { redoAllFresh(emp, rwhy); return; }
          var o6 = orderById(v2, rid); if (!o6 || !det || det.orderId !== rid) { toast('⚠ ' + (o6 ? o6.number : 'That order') + ' is no longer open on Detail — nothing changed', true); return; }
          var no6 = V2.detailedit.redoAllNo(o6, paidOn(v2, o6)); if (no6) { toast(no6, true); return; }
          det.redoAsk = null;
          if (V2.staff.isOwner(emp)) {
            if (!rec('order.redoSet', rid, { orderId: rid, on: true, reason: rwhy, by: String(emp.name || '—').slice(0, 80), byId: emp.id }, emp.id)) return;
            syncRedoAll(det.draft, orderById(views(), rid) || o6);
            if (det.draft.lines.length) detSaveNow({ actor: emp.id, stay: true, said: '🔁 Redo — ' + o6.number + ' is no charge — ' + emp.name });
            else { toast('🔁 Redo — ' + o6.number + ' is no charge — ' + emp.name + '. Every piece put on it is a Redo too'); render(); }
          } else if (rec('order.redoRequested', rid, { orderId: rid, reason: rwhy, by: String(emp.name || '—').slice(0, 80), byId: emp.id }, emp.id)) { toast('🔁 Redo request sent — an owner can approve it from any station'); render(); }
        } });
      return true;
    }
    if (act === 'det-redoall-off') {
      var fo = detOrder(views()); if (!fo || !fo.redoAll) return true; var fid = fo.id;
      pinAsk({ title: '↩ Charge ' + fo.number + ' again', sub: 'The Redo comes off: each piece is charged again. Rush or any other order charge goes back on only if you tap it.', ok: '↩ Charge it again', ownerOnly: true, ownerMsg: 'A Redo comes off only with an owner PIN', gate: 'owner gate — REDO OFF ' + fo.number,
        go: function (owner, v2) {
          if (det && det.fresh && det.fresh.id === fid && det.fresh.redoAll) { delete det.fresh.redoAll; var r9 = V2.detailedit.redoAllOff(det.draft, v2.pricebook, { returningOf: function (l, i) { var hs = String(l.hsl || '').trim(); return !!(hs && V2.pricing.validHsl(hs) && tagSeenBefore(hs, i)); } }); detKeep(); toast(r9.said); render(); return; }
          var o8 = orderById(v2, fid); if (!o8 || !o8.redoAll || !det || det.orderId !== fid) { toast('Nothing changed — ' + (o8 ? o8.number + ' is not a Redo, or is no longer open here' : 'that order is gone')); render(); return; }
          if (!rec('order.redoSet', fid, { orderId: fid, on: false, by: String(owner.name || '—').slice(0, 80), byId: owner.id }, owner.id)) return;
          det.base = V2.detailedit.baseRepriced(det.base, orderById(views(), fid));
          var r8 = V2.detailedit.redoAllOff(det.draft, v2.pricebook, { returningOf: function (l, i) { var hs = String(l.hsl || '').trim(); return !!(hs && V2.pricing.validHsl(hs) && tagSeenBefore(hs, i)); } });
          detKeep();
          if (det.draft.lines.length) detSaveNow({ actor: owner.id, stay: true, said: r8.said }); else { toast(r8.said); render(); }
        } });
      return true;
    }
    if (act === 'det-disc') {
      var od2 = detOrder(views()); if (!od2) return true;
      var raw = V2.discountvoid.discountAmount(String((document.getElementById('disc-amt') || {}).value || '').replace(/[^0-9.]/g, '')), isPct = ((document.getElementById('disc-unit') || {}).value) === '%';
      var dwhy = String((document.getElementById('disc-why') || {}).value || '').trim() || 'Discount';
      var no = V2.discountvoid.discountCheck(det.draft, raw, isPct); if (no) { toast(no, true); return true; }
      var dl = V2.discountvoid.discountLabel({ amt: raw, isPct: isPct }, dollars);
      pinAsk({ title: 'Discount ' + dl + ' on ' + od2.number, sub: dwhy + '. The owner\'s PIN applies it now; anyone else\'s sends the owner a request.', ok: 'Apply, or send the request', gate: 'DISCOUNT ' + od2.number,
        go: function (emp, v2) {
          var o5 = detOrder(v2); if (!o5) return;
          if (V2.staff.isOwner(emp)) {
            var withD = V2.discountvoid.applyDiscount({ lines: [], orderUpcharges: discountsNow(o5) }, raw, isPct, dwhy, v2.pricebook).orderUpcharges;
            var discWas = JSON.stringify(discountsNow(o5));
            detSaveNow({ discounts: withD, actor: emp.id, stay: true, said: 'Discount ' + dl + ' applied — ' + emp.name });
            var o6 = detOrder(views());
            if (o6 && o6.discountReq && o6.discountReq.status === 'pending' && JSON.stringify(discountsNow(o6)) !== discWas) rec('order.discountDecided', o6.id, { orderId: o6.id, status: 'approved', by: emp.name.slice(0, 80), byId: emp.id }, emp.id);
          } else if (o5.discountReq && o5.discountReq.status === 'pending') toast('A discount request for ' + o5.number + ' is already waiting on the owner');
          else if (rec('order.discountRequested', o5.id, { orderId: o5.id, amt: raw, isPct: isPct, reason: dwhy.slice(0, 200), by: emp.name.slice(0, 80), byId: emp.id }, emp.id)) toast('🎟 Discount request sent — an owner can approve it from any station');
          render();
        } });
      return true;
    }
    if (act.indexOf('det-typed') === 0) return detTyped(act);
    if (act === 'det-pend-cancel') { det.pending = null; render(); return true; }
    if (act === 'det-pend-ok') {
      var p = det.pending; if (!p) return true; up = book.upcharges.filter(function (u) { return u.upId === p.upId; })[0]; if (!up) { det.pending = null; render(); return true; }
      var amt = String(p.amount || '').replace(/[^0-9.]/g, ''), reason = String(p.reason || '').trim() || up.name;
      if (p.kind === 'line') {
        r = V2.pricing.toggleLineUpcharge(det.draft.lines[det.piece], up, { amountCents: toCents(amt), reason: reason, hslFeeElsewhere: hslFeeElsewhere });
        if (r.needAmount) { toast(V2.pricing.TYPED_AMOUNT_WHY, true); return true; } det.draft.lines[det.piece] = r.line;
      } else {
        r = V2.pricing.toggleOrderCharge(det.draft.orderUpcharges.filter(function (u) { return !isDisc(u); }), up, p.unit === '%' ? { percent: Number(amt), reason: reason, book: book } : { amountCents: toCents(amt), reason: reason, book: book });
        if (r.needAmount) { toast(p.unit === '%' ? 'Enter a percent from 0 to 100' : V2.pricing.TYPED_AMOUNT_WHY, true); return true; } det.draft.orderUpcharges = r.orderUpcharges.concat(det.draft.orderUpcharges.filter(isDisc));
      }
      det.pending = null; detKeep(); render(); return true;
    }
    return false;
  }
  document.addEventListener('input', function (ev) {
    var t = ev.target; if (!det || !t || !t.dataset) return;
    if ((t.id === 'det-tag' || t.dataset.dp === 'hsl') && attnHold()) { t.value = (det.draft.lines[det.piece] || {}).hsl || ''; return; }
    if (t.id === 'wfw' || t.id === 'wfnote') { detWfType(t); return; }
    if (t.id === 'det-tag') {
      var dg = t.value.replace(/[^0-9]/g, '').slice(0, 8); if (t.value !== dg) t.value = dg;
      if (dg.length === 8 && V2.pricing.validHsl(dg)) {
        if (tagAskOpen()) { t.value = ''; return; }
        var vt = views(), ot = detOrder(vt), ct = vt.customers.filter(function (x) { return x.id === (ot || {}).custId; })[0];
        var opT = typeof tagOpenOn === 'function' ? tagOpenOn(vt, dg, det.orderId) : null; if (opT) { t.value = ''; toast(tagOpenSays(vt, dg, opT), true); return; }
        var gt = garmentFor(vt, dg, det.orderId), ow = tagOwnerOther(vt, gt, ot); if (ow) { tagOwnerAsk(vt, det.piece, dg, gt, ow, ot); return; }
        if (!gt && V2.setupfee.hasFee(det.draft.lines[det.piece]) && tagRollAsk(vt, det.piece, dg)) return;
        var ln = det.draft.lines[det.piece] || { desc: '', baseCents: 0, upcharges: [], lineId: uid('p') }; ln.hsl = dg;
        if (gt) { var tr = V2.prefs.onTag(ln, gt, null, ct, vt.pricebook, { hslFree: vt.pricebook.hslFree, itemOf: function (id) { return V2.pricebook.item(vt.pricebook, id); }, returning: tagSeenBefore(dg, det.piece) }); ln = tr.line; ln.recalled = dg; toast('Returning garment recognized'); }
        det.draft.lines[det.piece] = ln; dwKit().tagIn(det.piece, gt); if (ln.priceId) det.mode = 'piece'; detKeep(); render();
        setTimeout(function () { var fx = document.querySelector(ln.priceId ? '[data-dp="brand"]' : '#detq'); if (fx) fx.focus(); }, 0);
      }
      return;
    }
    if (t.id === 'detq') { det.q = t.value; var pos = t.selectionStart; render(); var n = document.getElementById('detq'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } return; }
    if (t.dataset.dm && det.pending) { det.pending[t.dataset.dm] = t.value; return; }
    if (t.dataset.dt) { if (det.typed) det.typed[t.dataset.dt] = t.value; return; }
    var k = t.dataset.dp, l = det.draft.lines[det.piece];
    if (!l && k === 'hsl' && /[0-9]/.test(t.value) && det.piece === det.draft.lines.length) { l = { desc: '', baseCents: 0, upcharges: [], lineId: uid('p') }; det.draft.lines.push(l); }
    if (!k || !l) return;
    if ((k === 'lbs' || k === 'wfnote') && !det.fresh && V2.detailedit.priceSet(detOrder(views()) || {})) { toast('🔒 Its price is set (Ready or picked up) — the weight stays as it was racked; un-rack it first to weigh it again', true); return; }
    if (k === 'desc') { descPin(l);   var dit = l.priceId ? V2.pricebook.item(views().pricebook, l.priceId) : null, dv = String(t.value || '').replace(/[<>]/g, '').trim().slice(0, 120); l.descWords = dv; if (l.descRead != null && !V2.prefs.readHolds(dv, l.descRead)) delete l.descRead;   l.desc = dv || (dit ? dit.name : 'Piece'); detKeep(); return; }    
    if (k === 'price') {
      var pv = views(); if (!V2.detailedit.askIt(pv.pricebook, l)) return;
      if (!det.fresh && V2.detailedit.priceSet(detOrder(pv) || {})) { toast('🔒 Its price is set (Ready or picked up) — un-rack it first to change it', true); return; }
      l.baseCents = V2.detailedit.priceCents(t.value);
      var pw0 = document.getElementById('dlpricewhy'); if (pw0) pw0.textContent = V2.detailedit.priceWhy(t.value);
      var pe0 = document.getElementById('dp-price'); if (pe0) pe0.textContent = money(V2.pricing.priceOrder({ lines: [l], orderUpcharges: [] }, 0).lineCents[0]);
      detKeep(); return;
    }
    if (k === 'hsl') {
      var d = t.value.replace(/\D/g, '').slice(0, 8), hBefore = l.hsl; if (t.value !== d) t.value = d; if (d) { l.hsl = d; delete l.noTag; } else delete l.hsl;
      if (det.tagNo) det.tagNo = false;
      var hBack = function () { var o0 = (typeof detOrder === 'function' && typeof views === 'function') ? detOrder(views()) : null, s0 = o0 && l.lineId ? (o0.lines || []).filter(function (x) { return x && x.lineId === l.lineId; })[0] || null : null;
        var keep = s0 && s0.hsl ? String(s0.hsl) : '';
        if (!keep && s0 && s0.noTag) l.noTag = true;
        if (keep && det.draft.lines.some(function (o1, i1) { return i1 !== det.piece && o1 && String(o1.hsl || '') === keep; })) keep = '';
        if (keep) l.hsl = keep; else delete l.hsl; t.value = keep; return s0; };
      var tagGoneSays = function () { if (det.draft.lines.indexOf(l) < 0) return ''; var pn = ' Piece ' + (det.piece + 1);
        return l.hsl ? pn + ' keeps its saved tag ' + l.hsl + '.' : (l.noTag ? '' : pn + ' has no tag now — scan its own tag (or mark it 📦 no-tag).'); };
      var dupAt = d.length === 8 ? detTagDupAt(det.draft.lines, det.piece, d) : -1;
      if (dupAt >= 0) { var dSv = hBack(); var cur = det.draft.lines[det.piece]; if (cur && det.piece === det.draft.lines.length - 1 && !dSv && !cur.hsl && !cur.priceId && !cur.brand && !cur.color && !(cur.upcharges || []).length) det.draft.lines.splice(det.piece, 1);
        t.value = '';
        (typeof toastGun === 'function' ? toastGun : toast)('🏷️ Tag ' + d + ' is already on piece ' + (dupAt + 1) + ' of this ticket — opening it.' + tagGoneSays(), true); detKeep(); detOpenPiece(dupAt, true); return; }
      if (d.length === 8 && V2.pricing.validHsl(d)) { var vo = views(), opP = typeof tagOpenOn === 'function' ? tagOpenOn(vo, d, det.orderId) : null; if (opP) {
          var sLn = hBack(); if (!l.hsl && det.piece === det.draft.lines.length - 1 && !sLn && !l.priceId && !l.brand && !l.color && !(l.upcharges || []).length) det.draft.lines.splice(det.piece, 1);
          det.tagNo = true; (typeof toastGun === 'function' ? toastGun : toast)(tagOpenSays(vo, d, opP) + tagGoneSays(), true); detKeep(); return; } }
      if (d.length === 8 && V2.pricing.validHsl(d) && l.recalled !== d && (tgPick || ntPick)) { hBack(); det.tagNo = true; tagAskOpen(); return; }
      if (d.length === 8 && V2.pricing.validHsl(d) && l.recalled !== d) {
        var vv = views(), g = garmentFor(vv, d, det.orderId);
        if (g) {
          var oo = detOrder(vv), cc = vv.customers.filter(function (x) { return x.id === (oo || {}).custId; })[0];
          var ow2 = tagOwnerOther(vv, g, oo); if (ow2) { hBack(); det.tagNo = true; tagOwnerAsk(vv, det.piece, d, g, ow2, oo); return; }
          var it0 = l.priceId ? V2.pricebook.item(vv.pricebook, l.priceId) : null;
          var tg = V2.prefs.onTag(l, g, it0, cc, vv.pricebook, { hslFree: vv.pricebook.hslFree, itemOf: function (id) { return V2.pricebook.item(vv.pricebook, id); }, returning: tagSeenBefore(d, det.piece), liveDrops: true });
          tg.line.recalled = d; if (!tg.line.lineId) tg.line.lineId = uid('p');
          det.draft.lines[det.piece] = tg.line; if (tg.line.priceId) det.mode = 'piece'; detKeep(); dwKit().tagIn(det.piece, g);
          toast('Returning garment recognized');
          render(); setTimeout(function () { var b = document.querySelector('[data-dp="brand"]'); if (b) b.focus(); }, 0); return;
        }
        if (l.tagOk !== d && V2.setupfee.hasFee(l)) { hBack(); if (tagRollAsk(vv, det.piece, d)) { det.tagNo = true; return; } l.hsl = d; t.value = d; }    
        dwKit().tagIn(det.piece, null); if (dwKit().wizard()) { detKeep(); detOpenPiece(det.piece); return; }
      }
    }
    else if (k === 'note') { var pn = String(t.value).slice(0, 300); if (pn.trim()) l.note = pn; else delete l.note; }
    else if (k === 'issue') { var note = String(t.value).slice(0, 300); if (note.trim()) l.issue = { note: note, done: !!(l.issue && l.issue.done) }; else delete l.issue; }
    else if (k === 'wfnote') { var nv = views(), nit = V2.pricebook.item(nv.pricebook, l.priceId), nk = V2.detailextras.kitFor(nv.pricebook, { rateCents: nit ? nit.cents : 0 });
      if (l.wfLoad) nk.wfLoad(l, t.value); else if (l.wfLbs > 0) nk.wfWeight(l, l.wfLbs, t.value); else { var cn = String(t.value).replace(/[<>]/g, '').slice(0, 200); if (cn.trim()) l.wfNote = cn; else delete l.wfNote; }
      dxPriceShow(l);
    }
    else if (k === 'lbs') {
      var v = views(), it = V2.pricebook.item(v.pricebook, l.priceId), rate = v.pricebook.washFoldCents != null ? v.pricebook.washFoldCents : (it ? it.cents : 0);
      if (Math.round((Number(t.value) || 0) * 10) / 10 > 0) V2.detailextras.kitFor(v.pricebook, { rateCents: rate }).wfWeight(l, t.value, l.wfNote || ''); else if (!l.wfLoad) { l.baseCents = 0; l.wfLbs = 0; l.desc = 'Wash & Fold'; }
      var pe = document.getElementById('dp-price'); if (pe) pe.textContent = money(V2.pricing.priceOrder({ lines: [l], orderUpcharges: [] }, 0).lineCents[0]);
    } else { if (k === 'color' || k === 'pattern') descPin(l); var s = String(t.value).slice(0, 80); if (s.trim()) l[k] = s; else delete l[k]; }
    detKeep();
  });
  document.addEventListener('change', function (ev) {
    var t = ev.target; if (!t || !t.dataset) return;
    if (det && det.pending && t.dataset.dm === 'unit') det.pending.unit = t.value;
    if (det && t.dataset.dp === 'issueDone') { var l = det.draft.lines[det.piece]; if (l && l.issue) { l.issue.done = t.checked; detKeep(); } }
    if (t.dataset.remdone && t.dataset.order) { if (rec('order.reminderDone', t.dataset.order, { orderId: t.dataset.order, reminderId: t.dataset.remdone, done: t.checked })) { render(); syncNow(); } }
  });
  /* @detail @scan */
  function detScanRescue(oid, val) { if (!det || det.orderId !== oid || det.mode !== 'piece') return; var b = document.querySelector('#main [data-dp="hsl"]'); if (!b) return;
    b.value = val; try { b.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {} var n = document.querySelector('#main [data-dp="brand"]'); if (n && !det.tagNo) n.focus(); }
  /* @detail @scan */
  function detOrderScan(oid, val) { if (!det || det.orderId !== oid || det.mode !== 'order' || attnHold()) return; if (typeof detScanOpenRefused === 'function' && detScanOpenRefused(val)) return; dwKit().scan(val); }
  document.addEventListener('keydown', function (ev) {
    var t = ev.target; if (!det || ev.key !== 'Enter' || !t || !t.dataset) return;
    if (t.id === 'dscan') { ev.preventDefault(); var sv = String(t.value || ''); t.value = ''; if (!attnHold() && !(typeof detScanOpenRefused === 'function' && detScanOpenRefused(sv))) dwKit().scan(sv); return; }
    if (t.id === 'wfw' || t.id === 'wfnote') { ev.preventDefault(); detWfSave(t.dataset.i); return; }
    if (t.dataset.dp === 'hsl') { ev.preventDefault(); if (det.tagNo) { det.tagNo = false; try { t.select(); } catch (e) {} return; } var n = document.querySelector('[data-dp="brand"]'); if (n) n.focus(); return; }
    if (t.dataset.dp === 'brand' && det.mode === 'piece' && dwKit().wizard()) { ev.preventDefault(); brandFix(t); dwKit().brandAccept(det.piece); return; }
    if (t.dataset.dp === 'brand') { ev.preventDefault(); brandFix(t); var nc = document.querySelector('[data-dp="color"]'); if (nc) nc.focus(); return; }
    if (t.dataset.dm === 'amount' || t.dataset.dm === 'reason') { ev.preventDefault(); detAct('det-pend-ok', t); }
    if (t.dataset.dt) { ev.preventDefault(); detAct('det-typed-ok', t); }
  });

  var asmS = { last: null, msg: null, bulk: false, pick: null, ask: null, split: null };
