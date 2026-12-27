/* @detail @garment @customer — detailing: tag rolls and whose tag it is, the scan box, wash-and-fold (src/app/23-detail-tags.js) */
  /* @detail @garment @render — a NEW tag charged "HSL */
  function tagRollAsk(v, i, dg, via) {
    var heads = tagRollHeads(v, det ? det.draft.lines.map(function (l, k) { return k === i ? null : l; }) : []), pl = tagRollPlace(heads, dg);
    if (pl.gap == null || pl.gap === 0 || pl.gap > 2000) return false;
    ntPick = { i: i, dg: dg, orderId: det ? det.orderId : null, was: (det && det.draft.lines[i] && det.draft.lines[i].hsl) || '', via: via || '' };
    var sn = (typeof store === 'function') ? storeName(store()) : '';
    cardBox('<div style="font-size:36px">🧻</div><h2>Check tag ' + esc(dg) + '</h2><p>' + 'It <b>skips ' + pl.gap + ' tag' + (pl.gap === 1 ? '' : 's') + '</b> after ' + esc(String(pl.head)) + ' — the next one on ' + (sn ? 'the ' + esc(sn) : 'that') + ' roll is <b>' + esc(String(pl.next)) + '</b>.' + '</p>' +
      (heads.length > 1 ? '<p class="muted">🧻 Rolls in use' + (sn ? ' at ' + esc(sn) : '') + ' — next tag: ' + heads.map(function (h) { return esc(String(h + 1)); }).join(' · ') + '</p>' : '') +
      '<p class="muted">Read the number on the tag itself. A mistyped or mis-scanned number ends up on someone else\'s garment later.</p><div class="row" style="justify-content:center;flex-wrap:wrap;gap:8px"><button class="go" data-act="nt-again">🔁 Scan again</button><button class="plain" data-act="nt-ok">✓ It\'s right — use ' + esc(dg) + '</button></div>');
    return true;
  }
  /* @detail @garment @log — the 🧻 box answered */
  function tagRollAnswer(np, act) {
    var v = views(), o = detOrder(v); if (!det || !o || det.orderId !== np.orderId) return;
    var at = det.draft.lines[np.i]; if (at && at.hsl && at.hsl !== np.dg && at.hsl !== np.was) np = { i: det.draft.lines.length, dg: np.dg, orderId: np.orderId };
    if (act === 'nt-again') { var l = det.draft.lines[np.i]; if (l && l.hsl === np.dg) { delete l.hsl; delete l.recalled; } if (l && l.tagOk === np.dg) delete l.tagOk; if (l && l.rollOk === np.dg) delete l.rollOk; detKeep(); if (np.via === 'fee' && l) detOpenPiece(np.i, true); else render(); setTimeout(function () { var b = document.querySelector('#det-tag, [data-dp="hsl"], #dscan'); if (b) { b.value = ''; b.focus(); } }, 0); toast('🔁 Scan the tag again'); return; }
    var pl = tagRollPlace(tagRollHeads(v, det.draft.lines.map(function (l, k) { return k === np.i ? null : l; })), np.dg), me = v.customers.filter(function (x) { return x.id === o.custId; })[0];
    rec('audit.logged', 'station', { job: 'station', type: 'HSL out of order', detail: ('Tag ' + np.dg + (pl.head != null ? ' — ' + pl.gap + ' after ' + pl.head + ' (the next was ' + pl.next + ')' : '') + ', confirmed on ' + custName(me) + '\'s ' + (o.number || 'new order')).slice(0, 600) });
    if (np.via === 'fee' && at && at.hsl === np.dg) { at.tagOk = np.dg; at.rollOk = np.dg; detKeep(); render(); toast('✓ Tag ' + np.dg + ' — new, charged'); return; }    
    detTagInto(np.i, np.dg, 'new'); var ln1 = det && det.draft.lines[np.i]; if (ln1 && ln1.hsl === np.dg) ln1.rollOk = np.dg;
  }
  /* @detail @garment @customer — whose garment this tag is when it is NOT this order's customer */
  function tagOwnerOther(v, g, o) {
    if (!g || !o || !o.custId) return null;
    var own = g.custId || tagLastOwner(v, g.hsl, o.id);
    if (!own || own === o.custId) return null;
    var gc = v.customers.filter(function (x) { return x.id === own; })[0];
    if (gc && gc.mergedInto && gc.mergedInto === o.custId) return null;
    return gc || { id: own, first: '', last: 'a customer no longer on file' };
  }
  /* @detail @garment — when a tag was first put on */
  function tagFirstAt(v, hsl) { var at = null; v.orders.forEach(function (o) { (o.lines || []).forEach(function (l) { if (String(l.hsl || '') !== hsl) return; var t = l.detailAt || o.receivedAt || 0; if (at == null || t < at) at = t; }); }); return at; }
  /* @detail @garment — the customer of the latest ticket */
  function tagLastOwner(v, hsl, notOrder) { var best = null; if (!hsl) return null; v.orders.forEach(function (x) { if (x.id === notOrder || x.voided) return; if ((x.lines || []).some(function (l) { return l.hsl === hsl; }) && (!best || (x.receivedAt || 0) > (best.receivedAt || 0))) best = x; }); return best ? best.custId : null; }
  /* @detail @scan — a 🏷️ or 🧻 question is waiting */
  function tagAskOpen() { if (!tgPick && !ntPick) return false; toast('🏷️ Answer the tag question first', true); return true; }
  /* @detail @garment @render — the 🏷️ box */
  function tagOwnerAsk(v, i, dg, g, owner, o) {
    var me = v.customers.filter(function (x) { return x.id === o.custId; })[0], last = null;
    v.orders.forEach(function (x) { if (x.id === o.id || x.voided) return; if ((x.lines || []).some(function (l) { return l.hsl === dg; }) && (!last || (x.receivedAt || 0) > (last.receivedAt || 0))) last = x; });
    var what = [g.desc, g.brand, g.color].filter(Boolean).join(' · ');
    tgPick = { i: i, dg: dg, orderId: det ? det.orderId : null, was: (det && det.draft.lines[i] && det.draft.lines[i].hsl) || '' };
    cardBox('<div style="font-size:36px">🏷️</div><h2>Tag ' + esc(dg) + ' is ' + esc(custName(owner) || 'another customer') + '\'s</h2>' +
      (what || last ? '<p>' + (what ? '<b>' + esc(what) + '</b>' : '') + (last ? (what ? ' — ' : '') + 'last on ' + esc(last.number) + (last.receivedAt ? ', ' + esc(new Date(last.receivedAt).toLocaleDateString([], { month: 'numeric', day: 'numeric' })) : '') : '') + '</p>' : '') +
      '<p>This order is <b>' + esc(custName(me) || 'this customer') + '</b>\'s.</p>' + tagOwnerRollHint(v, i, dg) + '<div class="row" style="justify-content:center;flex-wrap:wrap;gap:8px">' +
      '<button class="go" data-act="tg-again">🔁 Scan again</button><button class="plain" data-act="tg-card">📝 Update the garment card — a new garment on this tag</button><button class="plain" data-act="tg-cust">👤 Change customer — the same garment, theirs now</button></div>');
  }
  /* @detail @garment @render — on the 🏷️ box */
  function tagOwnerRollHint(v, i, dg) { var pl = tagRollPlace(tagRollHeads(v, det ? det.draft.lines.map(function (l, k) { return k === i ? null : l; }) : [], String(dg)), dg);
    if (pl.gap === 0) { var tFirst = tagFirstAt(v, String(dg)), hFirst = tagFirstAt(v, String(pl.head)); if (tFirst != null && hFirst != null && tFirst >= hFirst) return ''; }
    return pl.gap === 0 ? '<p class="muted">🧻 It is the <b>next tag on a roll</b> (after ' + esc(String(pl.head)) + ') — the old card is most likely a mis-scan: 📝 Update the garment card.</p>' : ''; }
  /* @detail @garment @log — the 🏷️ box answered */
  function tagOwnerAnswer(tp, act) {
    var v = views(), o = detOrder(v); if (!det || !o || det.orderId !== tp.orderId) return;
    var at = det.draft.lines[tp.i]; if (at && at.hsl && at.hsl !== tp.dg && at.hsl !== tp.was) tp = { i: det.draft.lines.length, dg: tp.dg, orderId: tp.orderId };
    if (act === 'tg-again') { var l = det.draft.lines[tp.i]; if (l && l.hsl === tp.dg) { delete l.hsl; delete l.recalled; } detKeep(); render(); setTimeout(function () { var b = document.querySelector('#det-tag, [data-dp="hsl"], #dscan'); if (b) { b.value = ''; b.focus(); } }, 0); toast('🔁 Scan the tag again'); return; }
    var g = garmentFor(v, tp.dg, det.orderId), owner = tagOwnerOther(v, g, o), me = v.customers.filter(function (x) { return x.id === o.custId; })[0];
    var was = (owner ? custName(owner) : 'another customer') + (g && (g.desc || g.brand) ? ' (' + [g.desc, g.brand].filter(Boolean).join(' · ') + ')' : '');
    rec('audit.logged', 'station', { job: 'station', type: act === 'tg-card' ? 'HSL garment card updated' : 'HSL customer changed',
      detail: ('Tag ' + tp.dg + ' — ' + (act === 'tg-card' ? 'was ' + was + '; now a NEW garment on ' : 'the same garment, was ' + was + '; now ') + custName(me) + '\'s ' + (o.number || 'new order')).slice(0, 600) });
    detTagInto(tp.i, tp.dg, act === 'tg-card' ? 'card' : 'cust');
  }
  /* @detail @scan @garment */
  function detTagInto(i, code, how) {
    if (!det || (!how && tagAskOpen())) return; if (det.tagNo) det.tagNo = false;   var n = Math.min(Number(i), det.draft.lines.length), dg = String(code || '').trim(), v = views(), o = detOrder(v), c = o ? v.customers.filter(function (x) { return x.id === o.custId; })[0] : null;
    if (o && !det.fresh && V2.detailedit.priceSet(o)) { toast('🔒 ' + o.number + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ' — no tag goes on it here (a new garment: 🆕 New separate order; a tag number changed: 🏷️ New tag)', true); return; }
    var g = how === 'card' ? null : garmentFor(v, dg, det.orderId), other = how ? null : tagOwnerOther(v, g, o);
    if (other) { tagOwnerAsk(v, n, dg, g, other, o); return; }
    if (!g && !how && V2.setupfee.hasFee(det.draft.lines[n]) && tagRollAsk(v, n, dg)) return;
    var ln = det.draft.lines[n] || { desc: '', baseCents: 0, upcharges: [], lineId: uid('p') }; ln.hsl = dg; delete ln.noTag;
    if (g) { var tr = V2.prefs.onTag(ln, g, ln.priceId ? V2.pricebook.item(v.pricebook, ln.priceId) : null, c, v.pricebook, { hslFree: v.pricebook.hslFree, itemOf: function (id) { return V2.pricebook.item(v.pricebook, id); }, returning: tagSeenBefore(dg, n) }); ln = tr.line; ln.recalled = dg; if (!ln.lineId) ln.lineId = uid('p');
      toast(how === 'cust' ? '👤 Tag ' + dg + ' is ' + custName(c) + '\'s now' : 'Returning garment recognized'); }
    else if (how === 'card') { delete ln.recalled; ln.newCard = true; toast('📝 Tag ' + dg + ': a new garment card for ' + custName(c) + ' — detail it as new'); }
    if (!g) ln.tagOk = dg;
    det.draft.lines[n] = ln; detKeep(); dwKit().tagIn(n, g); detOpenPiece(n);
  }
  /* @detail — the Wash & Fold bag on the Detail draft */
  function detWfIdx(v, o) { if (!det || !o || o.kind !== 'washfold') return -1; var f = wfIsLine(v, o); for (var i = 0; i < det.draft.lines.length; i++) if (f(det.draft.lines[i])) return i; return -1; }
  /* @detail @render @input */
  function detWfBox(v, o, i) {
    if (!det.fresh && V2.detailedit.priceSet(o)) return detWfSetBox(v, o, i);
    var l = det.draft.lines[i], it = l.priceId ? V2.pricebook.item(v.pricebook, l.priceId) : null, k = dxKit(v, it), rate = v.pricebook.washFoldCents != null ? v.pricebook.washFoldCents : (it ? it.cents : 0);
    return '<div class="det-wf"><div class="det-wf-h">🧺 Wash &amp; Fold — weigh the bag &amp; enter the weight</div>' +
      '<div class="row" style="align-items:center;gap:10px;flex-wrap:wrap"><input id="wfw" data-i="' + i + '" type="number" step="0.1" min="0" inputmode="decimal" autocomplete="off" value="' + esc(l.wfLbs || '') + '" placeholder="lb" class="det-wf-lb"><span style="font-size:18px">lb &nbsp;×&nbsp; ' + money(rate) + '/lb</span>' +
      '<button class="go det-wf-save" data-act="det-wfsave" data-i="' + i + '">Save weight ▶</button><span id="wfprice" class="num det-wf-price">' + (l.wfLbs > 0 ? money(l.baseCents || 0) : '—') + '</span></div>' +
      '<div class="row det-wf-or"><span style="font-weight:700">OR</span><button class="' + (l.wfLoad ? 'go' : 'plain') + '" data-act="det-wfload" data-i="' + i + '">🧺 Wash &amp; Dry — ONE LOAD · ' + k.money(k.settings.washFoldLoad) + ' flat (no weighing)</button>' + (l.wfLoad ? '<span class="pill">✓ one load · ' + money(l.baseCents || 0) + '</span>' : '') + '</div>' +
      '<label class="det-wf-note">Description / contents <span>(optional — prints on the ticket)</span><input id="wfnote" data-i="' + i + '" autocomplete="off" maxlength="200" value="' + esc(l.wfNote || '') + '" placeholder="e.g. 1 comforter + regular load · hang-dry the athletic wear"></label>' +
      '<div class="det-wf-help">No heat-seal needed — just the weight (and any notes). Then tap <b>Done detailing</b>.</div></div>';
  }
  /* @detail @render @price */
  function detWfSetBox(v, o, i) {
    var l = det.draft.lines[i], was = (o.lines || []).filter(function (x) { return x.lineId && x.lineId === l.lineId; })[0] || l;
    return '<div class="det-wf"><div class="det-wf-h">🧺 Wash &amp; Fold — ' + esc(V2.pricing.wfQty({ kind: 'washfold', lines: [was] })) + ' · ' + money(was.cents != null ? was.cents : (was.baseCents || 0)) + ' · 🔒 set</div>' +
      (was.wfNote ? '<div class="det-wf-help">' + esc(was.wfNote) + '</div>' : '') +
      '<div class="det-wf-help">' + esc(o.number) + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ' — its weight and price are set. A mistyped weight is fixed by un-racking it first (its order screen → Un-rack), then weighing it again here.</div></div>';
  }
  /* @detail @input */
  function detWfSave(i) {
    var v = views(), o = detOrder(v), n = i != null && i !== '' ? Number(i) : detWfIdx(v, o), l = det && det.draft.lines[n]; if (!l) return;
    if (o && !det.fresh && V2.detailedit.priceSet(o)) { toast('🔒 ' + o.number + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ' — its weight is set; un-rack it first to weigh it again', true); return; }
    var we = document.getElementById('wfw'), ne = document.getElementById('wfnote'), it = l.priceId ? V2.pricebook.item(v.pricebook, l.priceId) : null;
    var msg = dxKit(v, it).wfWeight(l, we ? we.value : (l.wfLbs || ''), ne ? ne.value : (l.wfNote || ''));
    if (msg) toast(msg, !(l.wfLbs > 0) && !l.wfLoad); det.mode = 'order'; det.piece = null; detKeep(); render(); detWfFocus(det.orderId);
  }
  /* @detail @input — the 🧺 box as it is typed */
  function detWfType(t) {
    var v = views(), l = det && det.draft.lines[Number(t.dataset.i)]; if (!l) return;
    var tO = det.fresh ? null : detOrder(v); if (tO && V2.detailedit.priceSet(tO)) return;
    var it = l.priceId ? V2.pricebook.item(v.pricebook, l.priceId) : null, k = dxKit(v, it);
    if (t.id === 'wfw') { if (Math.round((Number(t.value) || 0) * 10) / 10 > 0) k.wfWeight(l, t.value, l.wfNote || ''); else if (!l.wfLoad) { l.baseCents = 0; l.wfLbs = 0; l.desc = 'Wash & Fold'; }
      var pe = document.getElementById('wfprice'); if (pe) pe.textContent = l.wfLbs > 0 ? money(l.baseCents || 0) : '—'; }
    else { if (l.wfLoad) k.wfLoad(l, t.value); else if (l.wfLbs > 0) k.wfWeight(l, l.wfLbs, t.value); else { var cn = String(t.value).replace(/[<>]/g, '').slice(0, 200); if (cn.trim()) l.wfNote = cn; else delete l.wfNote; } }
    detKeep();
  }
  /* @detail @input — the cursor in the weight box */
  function detWfFocus(id) { setTimeout(function () { var w = document.getElementById('wfw'), ae = document.activeElement; if (!w || !det || det.orderId !== id || attnQ.length || keysTopBox()) return; if (ae && ae !== w && ae !== document.body && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return; try { w.focus({ preventScroll: true }); } catch (e) { w.focus(); } }, 0); }
  /* @detail @scan @render */
  function detScanBox(v, o) { if (o.kind === 'washfold' && det.draft.lines.some(wfIsLine(v, o))) return ''; if (!det.fresh && V2.detailedit.priceSet(o)) return '';     return '<div class="row" style="margin:8px 0"><input id="dscan" inputmode="numeric" autocomplete="off" placeholder="🏷️ Scan or type a heat-seal → adds &amp; opens a new piece" style="flex:1;font-size:16px;padding:11px;background:#eaf3ff;border:2px solid #1666b0;border-radius:8px;font-weight:600"></div>'; }
  /* @detail @screen */
  function detOpenPiece(i, editAll) {
    if (!det) return; var n = Number(i), l = det.draft.lines[n], moved = det.piece !== n; det.piece = n; det.pending = null; if (!l && moved) { det.sv = ''; det.q = ''; }
    det.mode = l && l.priceId ? 'piece' : 'pick'; if (editAll) dwKit().openAll(n);
    render(); window.scrollTo(0, 0); setTimeout(function () { dwKit().focus(); }, 0);
  }
  /* @detail */
  function detToOrder() { if (!det) return; det.mode = 'order'; det.piece = null; det.pending = null; detKeep(); render(); window.scrollTo(0, 0); }
  /* @detail @render — the red required mark on Color and Pattern, never on a Wash & Fold or no-tag piece */
  function deReq(l, wf, how) { return (wf || l.noTag) ? '' : ' <span class="bad">*</span> <span class="muted">— required · ' + esc(how) + '</span>'; }
  /* @detail @render — the shop's Color and Pattern chips under a piece */
  function deChipsHtml(v, l, wf) { if (wf || !det) return ''; var ch = deKit(v).chips(det.orderId, det.piece, l); return '<div class="chips" style="margin-top:8px"><b style="margin-right:6px">Colors</b>' + ch.colorChips + '</div><div class="chips" style="margin-top:6px"><b style="margin-right:6px">Patterns</b>' + ch.patternChips + '</div>'; }
  /* @detail @input */
  window.dlToggleColor = function (oid, i, c) { var l = det && det.orderId === oid && det.draft.lines[i]; if (l) descPin(l); if (l) deKit().toggleColor(l, oid, i, c); };
  /* @detail @input */
  window.dlSet = function (field, oid, i, val) { var l = det && det.orderId === oid && det.draft.lines[i]; if (l && field === 'pattern') descPin(l); if (l && field === 'pattern') deKit().setPattern(l, oid, i, val); };
  /* @detail @input */
  function descPin(l) { if (!l || l.descWords != null) return; var bk = views().pricebook, pit = l.priceId ? V2.pricebook.item(bk, l.priceId) : null; V2.prefs.pinWords(l, V2.prefs.descWords(l, pit, bk), !!(pit && pit.askPrice)); }
  /* @assemble @detail @render — makes a piece row on Assemble a tap-door into its detail, only while the order can still be re-detailed */
  function deAsmRow(o, i) { return V2.detailedit.canEdit(o) ? ' class="clickable" data-act="det-open" data-look="1" data-id="' + esc(o.id) + '" data-i="' + i + '" title="Tap to see or fix how this piece was detailed"' : ''; }
  /* @detail @garment — a piece's name on screen */
  function pieceName(l, book) { var it = l.priceId ? V2.pricebook.item(book, l.priceId) : null; return (l.desc && l.desc !== 'Piece' && !(it && l.desc === it.name)) ? l.desc : ((it && ((it.askPrice && V2.prefs.typedName(l, it)) || it.name)) || l.desc || 'Piece'); }
  /* @detail @garment — a piece's title on Detail */
  function pieceTitle(l, book) { var it = l.priceId ? V2.pricebook.item(book, l.priceId) : null, nm = it ? (it.askPrice && V2.prefs.typedName(l, it)) || it.name : '', d = (l.desc && l.desc !== 'Piece' && l.desc !== nm && !(it && l.desc === it.name)) ? l.desc : ''; return nm ? (d ? nm + ' — ' + d : nm) : (d || 'Piece'); }
  /* @detail @screen — the big running count at the TOP of every Detail screen */
  function detTally(o) { if (!o || !det) return ''; var ls = det.draft.lines || [], done = ls.filter(function (l) { return l.priceId || l.wfLbs > 0 || l.wfLoad; }).length, want = o.pieces || 0;
    if (want && ((o.splitTo || []).length || (o.childOrders || []).length)) want = Math.max(0, want - views().orders.reduce(function (t, x) { return t + (x.voided ? 0 : (x.splitFrom === o.number ? (x.pieces || 0) : 0) + ((o.childOrders || []).indexOf(x.id) >= 0 ? (x.lines || []).length : 0)); }, 0));
    if (o.kind === 'washfold') { var wq = V2.pricing.wfQty({ kind: 'washfold', lines: ls }), wl = ls.filter(V2.pricing.wfLine), wOk = wl.length && wl.every(function (l) { return l.wfLbs > 0 || l.wfLoad; }), wc = 0, gp = V2.pricing.wfPieces({ lines: ls });
      if (wOk) { var wp = V2.pricing.priceOrder({ lines: wl, orderUpcharges: [] }, 0); wc = wp.lineCents.reduce(function (a, b) { return a + b; }, 0); }
      return '<div class="det-tally' + (wOk ? ' ok' : '') + '"><span class="num">' + esc(wq) + '</span>' + (wOk ? ' · <span class="num">' + money(wc) + '</span>' : ' <span class="det-tally-sub">— type its weight below, or tap ONE LOAD</span>') + (gp ? ' <span class="det-tally-sub">· ' + gp + ' piece' + (gp !== 1 ? 's' : '') + ' with it</span>' : '') + '</div>'; }
    if (!want) return ls.length ? '<div class="det-tally">' + done + ' detailed <span class="det-tally-sub">· an uncounted bag</span></div>' : '';
    var cls = done === want ? ' ok' : done > want ? ' over' : '';
    return '<div class="det-tally' + cls + '"><span class="num">' + done + ' / ' + want + '</span> detailed' + (done === want ? ' ✓' : done > want ? ' <span class="det-tally-sub">— ' + (done - want) + ' more than taken in</span>' : ' <span class="det-tally-sub">— ' + (want - done) + ' to go</span>') + '</div>'; }
  /* @detail @customer */
  function detStaffNotes(v, o) { if (!o) return ''; var h = ''; try { h = intakeKit(v).notesFor(o.custId, [o.id]); } catch (e) { h = ''; } return h ? '<div class="v1rep det-notes">' + h + '</div>' : ''; }
  /* @customer @render — the customer's name as a button */
  function custNameLink(c) { if (!c) return ''; return '<span class="cust-name" role="button" tabindex="0" data-act="cf-edit" data-id="' + esc(c.id) + '" title="Edit ' + esc(custName(c)) + '\'s info">' + esc(custName(c)) + ' <span class="cust-edit-ic" aria-hidden="true">✎</span></span>'; }
  /* @customer @render — the standing preferences under a name */
  function custPrefsLine(c) {
    if (!c) return ''; var p = c.prefs || {};
    return '<div class="cust-prefs">Starch: <b>' + esc(V2.prefs.starchLabel(c)) + '</b> · Pants: <b>' + esc(p.pants || '—') + '</b> · Spotting: <b>' + esc(p.spotting || '—') + '</b>' + (V2.prefs.shirtPrefOf(c) ? ' · Shirts: <b>' + esc(V2.prefs.shirtPrefOf(c)) + '</b>' : '') + (V2.prefs.jeansPrefOf(c) === 'No crease' ? ' · Pants crease: <b>' + 'No crease — flat press' + '</b>' : '') + '</div>';
  }
  /* @detail @customer — the customer's standing preferences at Detail's piece screens */
  function prefBanner(c) {
    if (!c) return '';
    return '<div class="card note cust-banner" style="font-size:15px"><b>' + custNameLink(c) + '</b>' + custPrefsLine(c) + '</div>';
  }
  var attnQ = [], detRemAck = {};
  /* @assemble @detail @customer — one reminder queued to be read */
  function attnPush(x) { if (!x || !x.list || !x.list.length) return false; attnQ.push(x); attnShow(); return true; }
