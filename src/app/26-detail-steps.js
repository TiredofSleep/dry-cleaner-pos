/* @garment @detail @press — detailing: going piece by piece, photos, spots, and reporting trouble (src/app/26-detail-steps.js) */
  /* @detail @garment @screen — the returning garment, ready to accept */
  function renderAccept(v, o, l, it, cP, priceNow, card) {
    var book = v.pricebook, row = function (f, label, val) { return '<div class="list-item ret-row" data-act="det-ret-edit" data-f="' + f + '" title="Tap to change"><span class="muted ret-k">' + label + '</span><b class="ret-v">' + val + '</b><span class="muted">✎ change</span></div>'; };
    var ups = (l.upcharges || []).map(function (u) { return '<span class="chip up">' + esc(u.name) + (u.qty ? ' ×' + u.qty : '') + ' ' + money(l.redo === true ? 0 : u.cents) + '</span>'; }).join(' ') || '<span class="muted">none</span>', svc = l.service || (it && it.service) || '';
    var setP = card && !det.fresh && V2.detailedit.priceSet(o), was = setP ? (o.lines || []).filter(function (x) { return x.lineId && x.lineId === l.lineId; })[0] : null;
    main(detStaffNotes(v, o) + detTally(o) + prefBanner(cP) + detNoteCard(o) + '<div class="card ret-card"><div class="row between"><h2 style="margin:0">' + (card ? '👕 Garment card' : '↩ Accept returning item') + ' <span class="muted" style="font-size:15px">· Piece ' + (det.piece + 1) + ' of ' + Math.max(o.pieces, det.draft.lines.length) + '</span></h2><span class="big num" style="font-size:22px">' + money(was ? was.cents : priceNow) + '</span></div>' +
      '<p class="muted" style="margin:6px 0 10px">' + (setP ? '🔒 <b>' + esc(o.number) + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + '</b> — this piece stays ' + money(was ? was.cents : priceNow) + ' on it. ' + (o.status === 'ready' ? 'Tap any line to change it — if the price moves, 💾 Save asks: this ticket too, or its next visit. <b>F12</b> keeps it and goes back to the order.' : 'Tap any line to change the garment card for its next visit — <b>F12</b> keeps it and goes back to the order.') : card ? 'Tap any line to change it — <b>F12</b> keeps it and goes back to the order.' : 'Check it against the garment. Tap any line to change it — <b>F12</b> accepts it and opens the next piece.') + '</p>' + detRedoBox(o, l)   + detGarmentThumb(l) +
      '<div class="list">' + (setP && l.lineId ? '<div class="list-item ret-row"><span class="muted ret-k">🏷️ Tag</span><b class="ret-v">' + esc(l.hsl || '') + '</b>' + (V2.pricing.validHsl(String(l.hsl || '').trim()) ? '<button class="plain" data-act="det-hslnew" title="The number was typed wrong, or a new seal was ironed on: moves this garment\'s whole history (and this ticket) to the new number">🏷️ New tag</button>' : '') + '</div>' : row('hsl', '🏷️ Tag', esc(l.hsl || ''))) + row('item', 'Item',     esc(it ? (it.askPrice && V2.prefs.typedName(l, it)) || it.name : pieceName(l, book)) + (svc ? ' <span class="muted">' + esc(svc) + '</span>' : '')) + row('desc', 'Description', esc(((it && it.askPrice && l.desc === it.name) ? V2.prefs.typedName(l, it) : l.desc) || '—')) +
      row('color', 'Color', esc(l.color || '—')) + row('pattern', 'Pattern', esc(l.pattern || '—')) + row('brand', 'Brand', esc(l.brand || '—')) + row('up', 'Upcharges', ups) + row('damage', '🟡 Damages', V2.detailedit.damagesHtml(l.stains, V2.detailedit.tagDamages((typeof withAll === 'function' ? withAll(v) : v).orders, l.hsl, det.orderId))) + (l.issue && l.issue.note ? row('issue', '⚠ Issue', esc(l.issue.note)) : '') + (l.note ? row('note', '📝 Note', esc(l.note)) : '')   + '</div>' +
      (card ? cardSpotHtml(v, o, l, it) : '') +
      (card ? '<div class="row" style="margin-top:16px"><button class="go" data-act="det-piece-done" style="font-size:18px">✓ Done — back to the order ▶ <small>F12</small></button><button class="plain" data-act="det-ret-edit" data-f="all">✏️ Edit everything</button>' + (V2.pricing.validHsl(String(l.hsl || '').trim()) ? '<button class="plain" data-act="det-garhist" data-h="' + esc(String(l.hsl).trim()) + '">🕘 Its history</button>' : '') + (setP ? '' : '<button class="danger" data-act="det-remove" data-i="' + det.piece + '">Remove this piece</button>') + '</div></div>'
        : '<div class="row" style="margin-top:16px"><button class="go" data-act="det-piece-next" style="font-size:18px">✓ Accept returning item ▶ <small>F12</small></button><button class="plain" data-act="det-piece-done">Accept &amp; close</button><button class="danger" data-act="det-remove" data-i="' + det.piece + '">Remove this piece</button></div></div>'));
  }
  /* @press @garment @price @render */
  /* @press @garment @order */
  function detSpotNow() { var dv = views(), dl = det && det.draft.lines[det.piece]; if (!dl || dl.spotStart) return; var dso = det.fresh ? null : detOrder(dv);
    if (dso && V2.detailedit.priceSet(dso)) { dl.spotStart = Date.now(); detKeep(); toast('🧴 Timer running — ' + dso.number + ' is ' + (dso.status === 'pickedup' ? 'picked up' : 'Ready') + ', so the piece stays where it is and its price stays set'); render(); return; }
    if (dso && (dl.lineId ? V2.split.lineDone(dso, dl) : dso.status === 'assembled')) { toast('🧴 Not sent to spotting — ' + (dl.lineId ? spotDoneWhy(Object.assign({}, dso, { lines: det.draft.lines }), [dl.lineId]) : 'a new piece on ' + dso.number + ', which is already assembled — un-assemble the ticket first (↩📦 Un-assemble on the order)') + ', then start the timer', true); return; }
    var nowAt = !!(dso && dl.lineId), was = !!(nowAt && dso.atSpot && dso.atSpot[dl.lineId]);
    if (nowAt && !was && !rec('order.spotting', dso.id, { orderId: dso.id, lineIds: [dl.lineId], on: true, via: 'spotting timer' })) { render(); return; }
    dl.spotStart = Date.now(); dl.toSpot = !nowAt; detKeep();
    toast(nowAt ? '🧴 Piece ' + (det.piece + 1) + ' of ' + dso.number + (was ? ' is at spotting' : ' is at spotting now') + ' — the timer is running; ⏹ Stop charges the time (it comes back when it is scanned onto a bay at Assembly)' : '🧴 Timer running — this piece goes to spotting when the detail is saved');
    render(); if (nowAt && !was) syncNow(); }
  /* @press @garment @price */
  function detSpotStopSave() { var sv = views(), sl = det && det.draft.lines[det.piece]; if (!sl || !sl.spotStart) return;
    var smsg = dxKit(sv, sl.priceId ? V2.pricebook.item(sv.pricebook, sl.priceId) : null).spotStop(sl), so = det.fresh ? null : detOrder(sv); detKeep();
    if (so && !V2.detailedit.priceSet(so)) { detSaveNow({ stay: true, said: smsg }); return; }
    if (smsg) toast(smsg); render(); }
  /* @press @garment @render */
  function cardSpotHtml(v, o, l, it) { if (!l || o.status === 'pickedup' || o.voided || o.status === 'split') return '';
    var k = dxKit(v, it), at = !!(l.lineId && o.atSpot && o.atSpot[l.lineId]), on = (l.upcharges || []).some(function (u) { return /stain (treatment|pretreat)/i.test(u.name); });
    if (l.spotStart) return '<div class="row" style="margin-top:14px;align-items:center;gap:10px;padding:10px;border:2px solid var(--warn);border-radius:10px"><b style="font-size:18px">🧴 Spotting</b> <b id="spotelapsed" class="warn" style="font-size:26px">0:00</b> <span id="spotwarn"></span> <button class="danger" data-act="det-spot-stop" data-save="1" style="font-size:18px">⏹ Stop — charge the time</button></div>';
    return '<div class="row" style="margin-top:14px;align-items:center;gap:10px"><button class="go" data-act="det-spot-start" data-now="1" style="font-size:18px">🧴 Start spotting timer</button><span class="muted">first ' + Math.round(k.settings.stainSeconds) + ' s free, then ' + k.money(k.unitCents() / 100) + '/min' + (at ? ' · 🧴 already at spotting' : '') + '</span>' + (on ? ' <span class="pill">🟡 stain charge on</span>' : '') + '</div>'; }
  /* @detail @keyboard — the piece form's buttons */
  function detPieceBtns() {
    var rO = det.fresh ? null : detOrder(views()), rm = rO && V2.detailedit.priceSet(rO) ? '' : '<button class="danger" data-act="det-remove" data-i="' + det.piece + '">Remove this piece</button>';
    if (dwKit().confirming(det.piece)) return '<div class="row" style="margin-top:16px"><button class="go" data-act="det-piece-next" style="font-size:16px">✓ Confirm &amp; scan next ▶ <small>F12</small></button><button class="plain" data-act="det-piece-done">Save &amp; close</button>' + rm + '</div>';
    return '<div class="row" style="margin-top:16px"><button class="go" data-act="det-piece-done">Done — back to the order</button><button class="plain" data-act="det-piece-next">Done — next piece</button>' + rm + '</div>';
  }
  /* @detail @garment */
  function detKnownNote(v, l) { var h = String((l && l.hsl) || '').trim(); if (!V2.pricing.validHsl(h)) return ''; return dwKit().knownNote(det.piece, garmentFor(v, h, det.orderId)); }
  /* @detail @screen */
  function renderPieceStep(v, o, l, it) {
    var book = v.pricebook, s = dwKit().step(), cP = v.customers.filter(function (x) { return x.id === o.custId; })[0], body = '';
    var priceNow = V2.pricing.priceOrder({ lines: [l], orderUpcharges: [] }, 0).lineCents[0], hv = String(l.hsl || '').trim();
    if (s === 0) body = '<label>① 🏷️ Heat-seal barcode (scan) — <span class="bad">required · 8 digits, starts with 1 or 2</span><input data-dp="hsl" id="dlhsl" inputmode="numeric" autocomplete="off" maxlength="8" value="' + esc(l.hsl || '') + '" placeholder="' + (l.noTag ? '📦 no tag' : 'e.g. 10042318') + '" style="width:160px;font-size:18px"></label>' +
      '<div class="row" style="margin-top:6px;gap:8px;align-items:center">' + (l.noTag ? '<span class="pill">📦 no-tag</span>' : !hv ? '<button class="plain" data-act="det-notag">📦 No tag needed — bulk/linens (napkins, tablecloths…)</button>' : '') +
      (V2.pricing.validHsl(hv) ? '<button class="plain" data-act="det-hslnew">🏷️ New tag (faded)</button>' + detGarmentThumb(l) : '') + '</div>' + detKnownNote(v, l);
    else if (s === 1) body = '<label>② Item</label><div class="row" style="align-items:center;gap:10px"><b style="font-size:16px">✓ ' + esc(it ? it.name : pieceName(l, book)) + ' <span class="muted">' + money(it ? it.cents : l.baseCents || 0) + '</span></b><button class="plain" data-act="det-change">✏️ change</button></div>' + (it && it.warn ? '<p class="warn">⚠ ' + esc(it.warn) + '</p>' : '');
    else if (s === 2) {
      var sfk = sfKit(v), offered = V2.pricing.offeredForPiece(book, it).filter(function (u) { return sfk.chipShown(u, det.piece); });
      var pendUp = det.pending && det.pending.kind === 'line' ? book.upcharges.filter(function (u) { return u.upId === det.pending.upId; })[0] : null;
      var extra = (l.upcharges || []).filter(function (u) { return !offered.some(function (x) { return x.upId === u.upId; }); });
      body = '<label>③ Upcharges</label><div class="chips">' + (offered.map(function (u) { var ap = (l.upcharges || []).filter(function (x) { return x.upId === u.upId; })[0]; return '<button class="chip' + (ap ? ' on' : '') + '" data-act="det-up" data-up="' + esc(u.upId) + '">' + upLabel(u, ap) + '</button>'; }).join('') || '<span class="muted">None offered for this item.</span>') + '</div>' +
        (pendUp ? pendingForm(pendUp) : '') + (extra.length ? '<p class="muted" style="margin-top:8px">Also on this piece: ' + extra.map(function (u) { return esc(u.name) + ' ' + money(u.cents); }).join(' · ') + '</p>' : '') +
        ((l.upcharges || []).some(function (u) { return u.byPref; }) ? '<p class="muted" style="margin-top:6px">From the standing preferences of ' + esc(custName(cP) || 'the customer') + ': ' + l.upcharges.filter(function (u) { return u.byPref; }).map(function (u) { return esc(u.name); }).join(', ') + ' — tap one to take it off this piece.</p>' : '') +
        '<div class="row" style="margin-top:6px"><button class="plain" data-act="det-wz-updone">✓ done with upcharges</button></div>';
    } else if (s === 3 || s === 4) {
      var ch = deKit(v).chips(det.orderId, det.piece, l);
      body = s === 3 ? '<label>④ Color' + deReq(l, false, 'tap all that apply') + '<input data-dp="color" id="dlcolor" autocomplete="off" placeholder="tap below, or type" value="' + esc(l.color || '') + '"></label><div class="chips" style="margin-top:6px">' + ch.colorChips + '</div>'
        : '<label>⑤ Pattern' + deReq(l, false, 'tap one or type') + '<input data-dp="pattern" id="dlpattern" autocomplete="off" placeholder="tap below, or type" value="' + esc(l.pattern || '') + '"></label><div class="chips" style="margin-top:6px">' + ch.patternChips + '</div>';
    } else if (s === 5) body = '<label>⑥ Brand <span class="muted">(optional · type — autofills from past brands · Enter to accept)</span><input data-dp="brand" id="dlbrand" autocomplete="off" placeholder="start typing…" oninput="brandType(this)" onkeydown="window.__brandDel=(event.key===\'Backspace\'||event.key===\'Delete\')" value="' + esc(l.brand || '') + '"><span id="dlbrandsugg" class="chips" style="display:block;margin-top:4px"></span></label>';
    else body = '<label>⑦ 🟡 Damages &amp; stains <span class="muted">(optional)</span></label>' + dxStainHtml(v, l, it) +
      '<label style="display:block;margin-top:10px">⑧ Description ' + V2.detailedit.descHint(it) + '<input id="dld" data-dp="desc" autocomplete="off" maxlength="120" placeholder="blue striped button-up shirt" oninput="descSuggest(this)" value="' + esc(V2.prefs.descWords(l, it, v.pricebook)) + '"></label><div id="dldsugg" class="chips" style="margin:3px 0"></div>' +
      '<div class="row" style="margin-top:10px;align-items:center;gap:8px;flex-wrap:wrap"><b>⑨ 📷 Photos</b> ' + phKit(l).photoThumbs(l, 'o', 0) + ' <label class="plain" style="cursor:pointer;display:inline-block;padding:6px 10px;border:1px solid var(--line);border-radius:8px">📷 Take photo<input type="file" accept="image/*" capture="environment" style="display:none" onchange="camFile(\'o\',0,this)"></label></div>' +
      detPieceNote(o, l) + V2.detailedit.typedBox(l, it, o, !!det.fresh, det.typed && det.typed.lid === (l.lineId || '') ? det.typed : null) +
      detIssueBox(o, l, true);
    if ((s === 1 || s === 2) && it && it.askPrice) body = V2.detailedit.askPriceBox(l, it, !det.fresh && V2.detailedit.priceSet(o)) + body;
    main(detStaffNotes(v, o) + detTally(o) + prefBanner(cP) + detNoteCard(o) + '<div class="card det-step"><div class="row between"><h2 style="margin:0">👕 Piece ' + (det.piece + 1) + ' of ' + Math.max(o.pieces, det.draft.lines.length) + ': ' + esc(pieceName(l, book)) + '</h2><span class="big num" id="dp-price" style="font-size:22px">' + money(priceNow) + '</span></div>' + detRedoBox(o, l)   +
      '<div style="margin-top:12px">' + body + '</div>' +
      '<div class="row between" style="margin-top:16px;flex-wrap:wrap;gap:8px"><div><button class="plain" data-act="det-piece-done">Done — back to the order</button> <button class="plain" data-act="det-wz-prev"' + (s === 0 ? ' disabled' : '') + '>◀ Back</button></div>' +
      '<div><button class="go" data-act="det-wz-next" style="font-size:16px">Next ▶ <small>F12</small></button> <button class="plain" data-act="det-piece-next">Save &amp; next ▶</button> <button class="danger" data-act="det-remove" data-i="' + det.piece + '">Remove this piece</button></div></div></div>');
    dxArm();
  }
  var dxInt = null;
  /* @detail @storage */
  function phKit(line) { return V2.photos.kitFor(line, { modal: function (h) { window.__v1modal(h); }, toast: function (m) { toast(m, /^⚠/.test(m)); }, document: document, window: window, Image: Image, FileReader: FileReader, URL: URL,
    post: function (path, body) { return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken }, body)) }).then(function (r) { return r.json(); }); },
    toBlob: function (b64, type) { var bin = atob(b64), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: type || 'image/jpeg' }); },
    saveDB: function () { detKeep(); }, detailLine: function () { render(); } }); }
  ['camFile', 'openPhotosForLine', 'removePhoto'].forEach(function (fn) { window[fn] = function () { var l = det && det.draft && det.draft.lines[det.piece]; if (!l) return; return phKit(l)[fn].apply(null, arguments); }; });
  /* @error @admin */
  function supportKit() { var v = views(), me = admEmp(v) || (op ? V2.employees.emp(v.staff, op.empId) : null), pk = phKit({});
    return V2.support.kitFor(S.log.all(), { events: function () { return S.log.all(); }, record: function (t, k, p) { var ok = rec(t, k, p, me ? me.id : null); syncNow(); return ok; },
      can: function (r) { return !!me && V2.staff.can(me, r, v.staff.rolePerms); }, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m, /^⚠/.test(m)); },
      document: document, window: window, FileReader: FileReader, Image: Image, URL: URL, photoUpload: pk.photoUpload, photoFetch: pk._photoFetch,     wsName: function () { return S.id || ''; }, empName: function () { return (me && me.name) || ''; },
      supportUrl: v.pricebook.supportUrl || '',
      state: { store: store(), screen: tab || '' }, denyMsg: function () { toast('🔒 Not allowed for your role', true); } }); }
  ['supportModal', 'supShotPaste', 'supShotDrop', 'submitSupport', 'resolveSupport', 'supPicPick'].forEach(function (fn) { window[fn] = function () { var k = supportKit(); return k[fn].apply(null, arguments); }; });
  /* @admin @input @render */
  window.supCount = function () { V2.support.supCountIn(document); };
  ['submitSupport', 'resolveSupport'].forEach(function (fn) { var plain = window[fn]; window[fn] = function () { var a = arguments, v = views(), me = admEmp(v) || (op ? V2.employees.emp(v.staff, op.empId) : null); bdPass(me, fn === 'submitSupport' ? '📨 Send to support' : '✓ Fixed', function () { plain.apply(null, a); }, fn === 'submitSupport'); }; });
  /* @error @log */
  function errK() { var v = null; try { v = views(); } catch (e) {} var me = v ? (admEmp(v) || (op ? V2.employees.emp(v.staff, op.empId) : null)) : null;
    return V2.errors.kitFor({ window: window, document: document, state: { screen: tab || '' }, empName: function () { return (me && me.name) || ''; }, syncDev: function () { return (S && S.id) || ''; }, appRev: (window.V2 && V2.build) || '',
      post: (S && S.accessToken) ? function (path, body, keep) { return fetch(path, { method: 'POST', keepalive: !!keep, headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken }, body)) }).then(function (r) { return r.json(); }); } : null,
      modal: function (h) { window.__v1modal(h); }, toast: function (m) { toast(m); }, isOwner: function () { return !!(me && me.role === 'owner'); }, can: function (r) { return !!me && !!v && V2.staff.can(me, r, v.staff.rolePerms); }, denyMsg: function () { toast('🔒 Not allowed for your role', true); } }); }
  try {
    window.addEventListener('error', function (ev) { try { if (ev && ev.message) errK().errNote('error', ev.message, ev.filename, ev.lineno, ev.colno, (ev.error && ev.error.stack) || ''); else errK().errNote('resource', 'a resource failed to load', (ev && ev.target && (ev.target.src || ev.target.href)) || '', null, null, ''); } catch (_e) {} }, true);
    window.addEventListener('unhandledrejection', function (ev) { try { var r = ev && ev.reason; errK().errNote('promise', (r && r.message) || String(r || 'a promise failed with no reason'), '', null, null, (r && r.stack) || ''); } catch (_e) {} });
    setInterval(function () { try { errK().errFlush(false); } catch (_e) {} }, 60000);
    window.addEventListener('pagehide', function () { try { errK().errFlush(true); } catch (_e) {} });
  } catch (_e) {}
  /* @error @admin */
  window.errReport = function () { errK().errReport(); };
  /* @intake @customer */
  function dropK() { var v = views(), me = admEmp(v) || (op ? V2.employees.emp(v.staff, op.empId) : null);
    return V2.dropui.kitFor({ events: function () { return S.log.all(); }, record: function (t, k, p) { var ok = rec(t, k, p, me ? me.id : null); syncNow(); return ok; }, modal: function (h) { window.__v1modal(h); }, toast: function (m) { toast(m, /^⚠/.test(m)); }, document: document,
      SYNC: { apiBase: 'v2', dropOpen: logFold('dropbox').open.length }, empName: function () { return (me && me.name) || ''; }, wsName: function () { return S.id || ''; },
      post: function (path, body) { return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken }, body)) }).then(function (r) { return r.json(); }); } }); }
  /* @intake @customer */
  window.dropboxReview = function () { dropK().dropboxReview(); }; window.dropboxResolve = function (id) { dropK().dropboxResolve(id); };
  /* @customer @nav */
  window.newCustomerForm = function (pre) { tab = 'customers'; render(); cfOpen('__new', { phone: (pre && pre.phone) || '' }); };
  /* @intake @render — Home's banner for overnight drops waiting to be logged in */
  function dropFlag() { var n = logFold('dropbox').open.length; return n > 0 ? '<div class="panel" style="border:2px solid #1666b0;background:#eaf2fb;cursor:pointer;margin-bottom:10px" onclick="dropboxReview()"><b style="color:#11497f">📦 Drop box — ' + n + ' overnight drop' + (n === 1 ? '' : 's') + ' to log in</b> <span class="muted">— tap to match bags to customers</span></div>' : ''; }
