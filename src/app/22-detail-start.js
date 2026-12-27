/* @detail @garment @order — detailing: ticket numbers, opening a ticket, notes, brands (src/app/22-detail-start.js) */
  /* @order @station */
  function numBand() { try { var b = parseInt(localStorage.getItem('dcpos-v2-numband-' + S.id), 10); return b > 0 ? b : 0; } catch (e) { return 0; } }
  /* @order — the next order number at this store from this tablet's band */
  function nextNumber(v) { return V2.numbers.kitFor(v.orders, { band: numBand(), v1: v.pricebook.numbering === 'v1', logEvent: function (a, b) { toast(a + ' — ' + b, true); } }).next(store()); }
  /* @order @sync */
  function numBandHeard(j) { if (j && Number.isInteger(j.band) && S) { try { localStorage.setItem('dcpos-v2-numband-' + S.id, String(j.band)); } catch (e) {} } }
  /* @order @hub */
  function mintHub() { V2.numbers.useMintHub({ syncOn: function () { return !!(S && S.accessToken && !S.readOnly); }, hubKey: function () { return (S && S.accessToken) || ''; }, SYNC: { apiBase: location.origin }, XMLHttpRequest: window.XMLHttpRequest }); }

  var det = null;
  /* @detail @garment — the piece of this ticket */
  function detTagDupAt(lines, piece, tag) { var t = String(tag || ''); if (!t) return -1; for (var i = 0; i < (lines || []).length; i++) { if (i !== piece && lines[i] && String(lines[i].hsl || '') === t) return i; } return -1; }
  /* @detail @garment @order */
  function tagOpenOn(v, hsl, notOrder) { var t = String(hsl || ''); if (!t) return null; var os = (v && v.orders) || []; for (var i = 0; i < os.length; i++) { var o = os[i]; if (!o || o.id === notOrder || !live(o)) continue; if ((o.lines || []).some(function (l) { return l && String(l.hsl || '') === t; })) return o; } return null; }
  /* @detail @render — the refusal in the shop's words */
  function tagOpenSays(v, hsl, op) { var c = ((v && v.customers) || []).filter(function (x) { return x.id === op.custId; })[0], spot = String(op.where || '').trim() ? ' on ' + String(op.where).trim() : '';
    var o0 = (typeof det !== 'undefined' && det && typeof detOrder === 'function') ? detOrder(v) : null, kp = function (id) { var cs = (v && v.customers) || [], seen = {}, x; while (id && !seen[id]) { seen[id] = 1; x = cs.filter(function (y) { return y.id === id; })[0]; if (!x || !x.mergedInto) break; id = x.mergedInto; } return id; },     mine = !o0 || !o0.custId || kp(o0.custId) === kp(op.custId);    
    return '⛔ Tag ' + hsl + ' is still on open ticket ' + (op.number || op.id) + (c ? ' (' + custName(c) + ')' : '') + ' — ' + statusWord(op) + spot + '. ' + (mine ? 'Pick that ticket up or void it at Pickup first, then ring this garment in.' : 'That is another customer\'s tag on their open ticket — it is not this customer\'s. Scan again, or put a NEW tag on this garment.'); }
  /* @detail @garment — Save's backstop */
  function detTagOpenBlock(v, o, lines) { var had = {}; ((o && o.lines) || []).forEach(function (l) { if (l && l.hsl) had[String(l.hsl)] = 1; });
    for (var i = 0; i < (lines || []).length; i++) { var h = lines[i] && lines[i].hsl ? String(lines[i].hsl) : ''; if (!h || had[h]) continue; var op = tagOpenOn(v, h, o && o.id); if (op) return { i: i, says: 'Piece ' + (i + 1) + ': ' + tagOpenSays(v, h, op) }; }
    return null; }
  /* @detail @scan @garment */
  function detScanOpenRefused(sv) { var dg = String(sv || '').trim(); if (!det || dg.length !== 8 || !V2.pricing.validHsl(dg) || (det.draft.lines || []).some(function (l) { return l && String(l.hsl || '') === dg; })) return false;
    var v = views(), op = tagOpenOn(v, dg, det.orderId); if (!op) return false; toast(tagOpenSays(v, dg, op), true); return true; }
  /* @detail @storage — the tablet's storage key for an order's unsaved detail work */
  function detKey(id) { return 'dcpos-v2-detail-' + id; }
  /* @detail @storage — keeps the unsaved detail */
  function detKeep() { if (det && !det.fresh) ls(detKey(det.orderId), JSON.stringify([det.draft.lines, det.draft.orderUpcharges]) !== det.open || (det.newRem || []).length ? JSON.stringify({ draft: det.draft, newRem: det.newRem || [], base: det.base }) : null); }
  /* @detail @render — the note typed at intake */
  function detIntakeNote(o) {
    var note = detNoteNow(o);
    return detNoteCard(o) + '<div class="row" style="justify-content:flex-end;margin:-4px 0 6px"><button class="plain" data-act="det-note-edit">' + (note ? '✎ Change the note' : '📝 Add a note for this order') + '</button></div>';
  }
  /* @detail — the order's note as Detail has it */
  function detNoteNow(o) { return det && det.fresh ? (det.freshNote || '') : String((o && o.note) || ''); }
  /* @detail @render */
  function detNoteCard(o) { var note = detNoteNow(o); return note ? V2.detailedit.intakeNote(Object.assign({}, o, { note: note })) : ''; }
  /* @detail @fact — changes the order's note */
  function detNoteEdit() {
    var o = detOrder(views()); if (!o) return; var was = det.fresh ? (det.freshNote || '') : String(o.note || '');
    askBox({ title: '📝 Note from intake', message: 'It prints on every ticket for this order. Leave it blank to remove it.', label: 'The note', value: was, ok: 'Save' }, function (t) {
      var note = String(t == null ? '' : t).trim().slice(0, 2000); if (!det || note === was) return;
      if (det.fresh) { det.freshNote = note; toast(note ? 'Note kept — it goes on the ticket when the detail is saved' : 'Note removed'); render(); return; }
      if (rec('order.noted', o.id, { orderId: o.id, note: note })) { toast(note ? '📝 Note saved' : 'Note removed'); render(); syncNow(); }
    });
  }
  /* @detail @fact */
  function detAltOff(v) {
    var o = detOrder(v); if (!det || !o || !o.alterations) return;
    if (!det.fresh && o.where === OUT_TO_ALTER) { toast('🧵 ' + o.number + ' is at the tailor — bring it back first (its order card → 🏠 Back from alterations), then take the mark off', true); return; }
    if (!window.confirm('Take the ✂ Alterations mark off ' + (o.number || 'this ticket') + '? It will print and rack as an ordinary ticket.')) return;
    var setP = !det.fresh && V2.detailedit.priceSet(o), ac = V2.detailextras.alterationsCents(det.draft), had = !setP && ac > 0;
    if (had) V2.detailextras.kitFor(v.pricebook, { number: o.number || '' }).alterationsPrice(det.draft, 0);
    if (det.fresh) { det.fresh.alterations = false; detKeep(); toast('✂ Not an alterations ticket'); render(); return; }
    if (rec('order.set', o.id, { orderId: o.id, set: { alterations: false } })) {
      detKeep();
      toast('✂ ' + o.number + ' is no longer an alterations ticket' + (had ? ' — Save the detail to take its Alterations charge off' : setP && ac > 0 ? ' — its ' + money(ac) + ' Alterations charge stays on the ticket (' + (o.status === 'pickedup' ? 'it was picked up: the owner corrects money already taken' : 'to take it off, un-rack it on its order card, open Detail and remove it under the whole-order charges') + ')' : ''), setP && ac > 0);
      render(); syncNow();
    }
  }
  /* @detail @order — the order open on Detail, or a Detail-now draft read as an order with no number yet */
  function detOrder(v) { return det ? v.orders.filter(function (x) { return x.id === det.orderId; })[0] || (det.fresh ? V2.intake.v2DraftOrder(det.fresh) : null) : null; }
  var brandK = null, brandN = -1;
  /* @detail @input */
  function brandKit() { var n = S.log.size(); if (!brandK || brandN !== n) { brandK = V2.brands.kitFor(views(), { window: window, document: document }); brandN = n; window.__brandList = null; } return brandK; }
  /* @detail @input */
  window.brandType = function (el) { brandKit().brandType(el); };
  /* @detail @input — a typed brand on the piece in the owner's spelling */
  function brandFix(el) { var l = det && det.draft.lines[det.piece]; if (!l || !el) return; var b = String(el.value || '').replace(/[<>]/g, '').trim(); if (!b) return; l.brand = brandKit().brandCase(b).slice(0, 80); el.value = l.brand; detKeep(); }
  document.addEventListener('focusout', function (ev) { var t = ev.target; if (det && t && t.dataset && t.dataset.dp === 'brand') brandFix(t); });
  /* @detail @input */
  window.descSuggest = function (el) { brandKit().descSuggest(el); };
  /* @detail @input */
  window.descPick = function (w) { brandKit().descPick(w); var el = document.getElementById('dld'); if (el) el.dispatchEvent(new Event('input', { bubbles: true })); };
  /* @detail @input */
  window.brandPick = function (b) { brandKit().brandPick(b); var el = document.getElementById('dlbrand'); if (el) el.dispatchEvent(new Event('input', { bubbles: true })); };
  /* @detail @price — the order's pieces and charges as an editable Detail draft */
  function draftFromOrder(o) { return V2.pricing.draftFromOrder(o); }
  /* @detail @permission @employee */
  function detAskWho(id, opts) {
    if (op && op.tab === tab) return false;
    pinAsk({ title: 'Open the order — your PIN', sub: 'What you do here is written down under your name.', ok: 'Open', gate: 'detail screen', go: function (emp) { op = { empId: emp.id, tab: tab }; detOpen(id, opts); } });
    return true;
  }
  /* @detail — Detail opens on an order */
  function detOpen(id, opts) {
    if (typeof detAskWho === 'function' && detAskWho(id, opts)) return;
    var v = views(), o = v.orders.filter(function (x) { return x.id === id; })[0]; if (!o) return;
    var kept = null; try { kept = JSON.parse(ls(detKey(id)) || 'null'); } catch (e) { kept = null; }
    var c0 = v.customers.filter(function (x) { return x.id === o.custId; })[0];
    tgPick = null; ntPick = null;
    var open0 = V2.detailedit.garmentDraft(draftFromOrder(o), o, v.garments), open0s = JSON.stringify([open0.lines, open0.orderUpcharges]);
    det = { orderId: id, draft: open0, open: open0s, mode: 'order', piece: null, sv: '', q: '', pending: null, from: tab === 'detail' ? 'detail' : tab,
      attn: V2.prefs.attention(c0, o, 'detail'), attnAck: false, newRem: [], base: V2.detailedit.draftBase(o), look: !!(opts && opts.look) };
    detCarryRush(v, o); det.open = JSON.stringify([det.draft.lines, det.draft.orderUpcharges]);
    var keptS = kept && kept.draft ? JSON.stringify([kept.draft.lines, kept.draft.orderUpcharges]) : null;
    if (keptS && detSame(keptS, det.open) && !(kept.newRem || []).length) { ls(detKey(id), null); kept = null; }
    var keptWhy = kept && kept.draft ? V2.detailedit.draftStale(kept.draft, o, kept.base, function (lid) { var x = v.orders.filter(function (q) { return q.id !== o.id && !q.voided && q.status !== 'split' && (q.lines || []).some(function (l) { return l.lineId === lid; }); })[0]; return x ? x.number : null; }) : '';
    if (keptWhy) { ls(detKey(id), null); kept = null; toast('⚠ The unsaved detail this tablet kept for ' + o.number + ' was not brought back — ' + keptWhy + '. The ticket opens as it is now.', true); }
    if (kept && kept.draft) det.draft = kept.draft; if (kept) det.newRem = kept.newRem || [];
    dwKit().forget();
    if (kept) toast('Your unsaved detail for ' + o.number + ' is back');
    trail('detail-open', c0 ? ((c0.first || '') + ' ' + (c0.last || '')).trim() : '', { cid: o.custId, order: o.number });
    if (op && op.tab === tab) op.tab = 'detail';
    tab = 'detail';
    var wfi = (o.kind === 'washfold' && !det.draft.lines.length) ? (v.pricebook.items || []).filter(function (it) { return !it.retired && V2.pricing.isWashFold(it); })[0] : null;
    if (wfi) { det.piece = 0; detPickItem(wfi.itemId); det.mode = 'order'; det.piece = null; if (!kept) { det.open = JSON.stringify([det.draft.lines, det.draft.orderUpcharges]); ls(detKey(id), null); } render(); window.scrollTo(0, 0); if (!(opts && opts.look) || o.status === 'received') detAttnGate(o, c0); detWfFocus(id); return; }
    render(); window.scrollTo(0, 0);
    if (!(opts && opts.look) || o.status === 'received') detAttnGate(o, c0);
    setTimeout(function () { if (det && det.orderId === id) dwKit().refocus(); }, 0);
  }
  /* @detail @settings @render */
  function deColors(v) { var m = deColors.m || (deColors.m = { log: null, day: '', list: null }), day = new Date().toDateString(); if (m.log !== S.log || m.day !== day || !m.list) { var vv = v || views(); m.list = V2.detailedit.colorsByUse(V2.detailedit.lists(vv.pricebook).colors, vv.orders, vv.garments); m.log = S.log; m.day = day; } return m.list; }
  /* @detail */
  function deKit(v) { return V2.detailedit.kitFor(v || views(), { toast: function (m) { toast(m, /^⚠/.test(m)); }, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, go: window.go, document: document, window: window,
    colors: function () { return deColors(v); },
    saveDB: function () { detKeep(); }, detailLine: function () { render(); if (det && det.mode === 'piece' && dwKit().wizard()) setTimeout(function () { dwKit().focus(); }, 0); } }); }
  /* @detail @nav @garment */
  function deAtPiece(id, i) { var n = Number(i); if (i == null || i === '' || !det || det.orderId !== id || !(n >= 0) || !det.draft.lines[n]) return; det.mode = 'piece'; det.piece = n; det.pending = null; det.cardView = n; det.fullForm = null; dwKit().openAll(n); render(); window.scrollTo(0, 0); }
  /* @detail @garment @nav */
  function itemCard(oid, i) {
    var v = views(), o = orderById(v, oid), n = Number(i), l = o && (o.lines || [])[n]; if (!l) return false;
    if (o.voided || o.status === 'split') { if (V2.pricing.validHsl(String(l.hsl || '').trim())) window.go('garment', { hsl: String(l.hsl).trim() }); else toast(o.number + ' was ' + (o.voided ? 'voided' : 'split into its bags') + ' — nothing on it changes', true); return; }
    if (tab === 'customers' && resvHeldBy() && o.custId === (pick.order ? (orderById(v, pick.order) || {}).custId : pick.cust)) { trail('item-card', String(l.hsl || l.desc || ''), { cid: o.custId, order: o.number }); gcLook(o, n, l); return; }
    if (det && det.orderId !== oid && !detSaveOnLeave()) return;
    if (det && det.orderId === oid && tab !== 'detail') { leaveTab('detail'); if (op && op.tab === tab) op.tab = 'detail'; tab = 'detail'; det.look = true; trail('item-card', String(l.hsl || l.desc || ''), { cid: o.custId, order: o.number }); }
    if (!det || det.orderId !== oid) { if (tab !== 'detail') leaveTab('detail'); trail('item-card', String(l.hsl || l.desc || ''), { cid: o.custId, order: o.number }); detOpen(oid, { look: true }); }
    if (det && det.orderId === oid && l.lineId) { var at = -1; det.draft.lines.forEach(function (x, k) { if (at < 0 && x && x.lineId === l.lineId) at = k; }); if (at < 0) { toast('That piece is not on this Detail screen now', true); return; } n = at; }
    deAtPiece(oid, n);
  }
  window.itemCard = itemCard;
  /* @detail */
  function dePieceOk() { var v = views(), o = detOrder(v), l = det && det.draft.lines[det.piece]; if (!l || !o) return true; var r = deKit(v).pieceCheck(l, wfIsLine(v, o)(l)); if (!r.ok) toast(r.msg, true); return r.ok; }
  var dwK = null;
  /* @detail @keyboard @scan — the one piece-editor kit on this tablet */
  function dwKit() {
    if (dwK) return dwK;
    dwK = V2.detwizard.kitFor({ window: window, document: document,
      current: function () { if (!det) return null; var v = views(), o = detOrder(v); return o ? { oid: det.orderId, number: o.number || '', custId: o.custId || '', pieces: o.pieces || 0, lines: det.draft.lines, isWF: wfIsLine(v, o), voided: !!o.voided, fresh: !!det.fresh } : null; },
      open: function (i, editAll) { detOpenPiece(i, editAll); }, back: function () { detToOrder(); },
      pieceOk: function (i) { return !!det && det.piece === i && dePieceOk(); },
      garment: function (h) { return det ? garmentFor(views(), h, det.orderId) : null; },
      custExists: function (id) { return views().customers.some(function (c) { return c.id === id; }); },
      live: function () { return tab === 'detail' && !!det && (det.mode === 'piece' || det.mode === 'pick') && det.piece != null && !det.pending && !keysTopBox(); },
      el: function (id) { if (id === 'dlhsl' && det && det.mode === 'pick' && !document.getElementById('dlhsl')) id = 'det-tag'; else if (id === 'itemSearch') id = 'detq'; return document.getElementById(id); },
      toast: function (m) { toast(m, /^⚠/.test(m)); }, saveDB: function () { detKeep(); }, brandSugg: function (q) { brandKit().brandSugg(q); },
      hslLookup: function (i, code) { detTagInto(i, code); }, topBox: function () { return keysTopBox(); }, setTimeout: function (f, ms) { return setTimeout(f, ms); },
      screen: function () { return tab === 'detail' && !!det && det.mode === 'order' ? 'detail' : ''; },
      removeLine: function (i) { dwKit().forget(); det.draft.lines.splice(i, 1); det.mode = 'order'; det.piece = null; det.pending = null; }, confirm: function (m) { return window.confirm(m); }, voidOrder: function (id) { detVoidDoor(id); } });
    return dwK;
  }
  /* @detail @order @owner */
  function detVoidDoor(id) {
    var d0 = det; if (!d0 || d0.orderId !== id) return; ls(detKey(id), null); det = null; window.voidOrder(id);
    setTimeout(function () { var r = document.querySelector('#main form[data-form="void"][data-id="' + id + '"] input'); if (r) r.focus(); }, 0);
  }
  var tgPick = null;
  var ntPick = null;
  /* @detail @garment — the heads of THIS STORE's tag rolls in use */
  function tagRollHeads(v, extra, skip) {
    var here = (typeof store === 'function') ? String(store()) : null, since = Date.now() - 14 * 86400000, byId = Object.create(null), first = Object.create(null), firstAt = Object.create(null), charged = Object.create(null), heads = Object.create(null), rolls = Object.create(null);
    var put = function (t, fee) { var b = Math.floor(t / 1000); if (!heads[b] || t > heads[b]) heads[b] = t; if (fee) rolls[b] = true; };
    var fee = function (l) { return V2.setupfee.hasFee(l); };
    v.orders.forEach(function (o) { byId[o.id] = o; });
    var dsOf = function (o) { var x = o, n = 0; while (x && x.detailStore == null && x.parentId && n < 5) { x = byId[x.parentId]; n++; } return String(x && x.detailStore != null ? x.detailStore : o.store); };
    v.orders.forEach(function (o) { var ds = dsOf(o); (o.lines || []).forEach(function (l) { var t = String(l.hsl || ''); if (!/^[12][0-9]{7}$/.test(t) || t === skip) return; var at = l.detailAt || o.receivedAt || 0; if (!(t in first) || at < first[t]) { first[t] = at; firstAt[t] = ds; charged[t] = fee(l); } else if (at === first[t] && fee(l)) charged[t] = true; }); });
    Object.keys(first).forEach(function (t) { if (first[t] >= since && (here == null || firstAt[t] === here)) put(Number(t), charged[t]); });
    (extra || []).forEach(function (x) { var t = Number(x && typeof x === 'object' ? x.hsl : x); if (/^[12][0-9]{7}$/.test(String(t))) put(t, !!(x && typeof x === 'object' && fee(x))); });
    return Object.keys(heads).filter(function (b) { return rolls[b]; }).map(function (b) { return heads[b]; }).sort(function (a, b) { return a - b; });
  }
  /* @detail @garment — where a tag sits against the rolls */
  function tagRollPlace(heads, t) { t = Number(t); var h = null, behind = false; heads.forEach(function (x) { if (x < t) h = x; else if (x > t && Math.floor(x / 1000) === Math.floor(t / 1000)) behind = true; }); return (h == null || behind) ? { head: null, next: null, gap: null } : { head: h, next: h + 1, gap: t - h - 1 }; }
