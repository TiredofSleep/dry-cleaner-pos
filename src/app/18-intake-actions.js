/* @detail @customer @intake — what the take-in buttons do, drafts, and the customer's notes and alarms (src/app/18-intake-actions.js) */
  /* @intake @bag @detail — the intake buttons */
  function intakeAct(act, b) {
    if (act === 'in-hb') { hbKit(views()).createExpressBag(b.dataset.id); render(); return; }
    if (act === 'in-detnow') { var rdn = intakeRushDate(); qkCarry = { cid: b.dataset.id, rush: !!rdn.rush, promise: rdn.promise || '', at: Date.now() }; window.newDetailOrder(b.dataset.id); return; }
    if (act === 'in-detnew') { qkCarry = null; window.newDetailOrder(b.dataset.id); return; }    
    if (act === 'in-dpick') { inDet.q = ''; intakeKit().detailChoose(b.dataset.id); return; }
    if (act === 'in-dnew') { var nk = searchKit(); nk.state.params.cq = inDet.q.trim(); inDet.q = ''; nk.newCustomerPrompt(); return; }
  }
  var inDet = { q: '', hi: -1 };
  var qkCarry = null;
  /* @detail @intake @order */
  function draftPromKit(d, quiet) { var vv = views(); return V2.promisedate.kitFor({ orders: [V2.intake.v2DraftOrder(d)], customers: vv.customers, pricebook: vv.pricebook }, { toast: function (m) { toast(m); }, closeModal: function () { window.closeModal(); }, go: function () { if (!quiet) render(); }, record: function (oid, promise) { d.promise = promise; return true; } }); }
  /* @detail @intake @quick — the Quick form's Rush tick and date onto the draft Detail now just made for that customer */
  function draftFromQuick(d, q, c) {
    if (!q || q.cid !== d.customerId || Date.now() - q.at > 10 * 60000 || !c || (c.route && String(c.route).trim())) return;
    if (q.rush) d.rush = true;
    if (/^\d{4}-\d{2}-\d{2}$/.test(q.promise)) draftPromKit(d, true).setPromise(d.id, q.promise, 0);
  }
  /* @detail @intake — Detail opens on a Detail-now DRAFT for a customer */
  function intakeDetOpenDraft(d) {
    intakeDraftLeave(); if (det && !det.fresh) detKeep();
    var v = views(), c = v.customers.filter(function (x) { return x.id === d.customerId; })[0];
    draftFromQuick(d, qkCarry, c); qkCarry = null;
    var o = V2.intake.v2DraftOrder(d);
    det = { orderId: d.id, draft: V2.pricing.draftFromOrder(o), mode: 'order', piece: null, sv: '', q: '', pending: null, from: tab === 'detail' ? 'detail' : tab,
      attn: V2.prefs.attention(c, o, 'detail'), attnAck: false, newRem: [], fresh: d, freshRem: [] };
    detCarryRush(v, o);
    if (op && op.tab === tab) op.tab = 'detail';
    tab = 'detail'; render(); window.scrollTo(0, 0);
    detAttnGate(o, c);
    setTimeout(function () { dwKit().refocus(); }, 0);
  }
  /* @detail @intake @order */
  function intakePromote(force) {
    if (!det || !det.fresh) return true; var d = det.fresh;
    if (!intakeKit(views()).promote(d, force ? { lines: [{ desc: 'Wash & Fold' }] } : det.draft)) return false;
    det.fresh = null; (det.freshRem || []).forEach(function (t) { rec('order.reminder', d.id, { orderId: d.id, reminderId: uid('r'), text: t.slice(0, 500) }); }); det.freshRem = [];
    if (det.freshNote) rec('order.noted', d.id, { orderId: d.id, note: det.freshNote }); det.freshNote = '';
    if (d.redoAll) rec('order.redoSet', d.id, { orderId: d.id, on: true, reason: d.redoAll.reason, by: d.redoAll.by, byId: d.redoAll.byId }, d.redoAll.byId);
    else if (d.redoReq) rec('order.redoRequested', d.id, { orderId: d.id, reason: d.redoReq.reason, by: d.redoReq.by, byId: d.redoReq.byId }, d.redoReq.byId);
    det.base = V2.detailedit.draftBase(detOrder(views())); syncNow(); return true;
  }
  /* @detail @intake — leaving a Detail-now draft with pieces makes its ticket and keeps the pieces on this tablet */
  function intakeDraftLeave() { if (!det || !det.fresh || !det.draft || !(det.draft.lines.length || det.draft.orderUpcharges.length)) return; if (intakePromote(false)) { detKeep(); toast('🆕 Kept — the pieces are on ' + ((orderById(views(), det.orderId) || {}).number || 'the new ticket') + ', not saved yet'); } }
  /* @detail @intake — a Detail-now draft's buttons */
  function intakeDraftAct(act) {
    if (act === 'det-rem-add') { var t = String((document.getElementById('det-rem') || {}).value || '').trim(); if (!t) { toast('Type the reminder first', true); return true; } det.freshRem.push(t.slice(0, 500)); toast('Reminder kept — it goes on the ticket when the detail is saved'); render(); return true; }
    if (act === 'det-bagwf') { if (!intakePromote(true)) { toast('That bag could not be started — try again', true); return true; } return false; }
    if (act === 'det-disc') { if (!intakePromote(false)) { toast('Put the first piece on — a discount goes on a ticket, and this one is not made yet', true); return true; } return false; }
    return false;
  }
  /* @detail @render — the Not saved yet note on a Detail-now draft */
  function intakeDraftNote() { if (!det || !det.fresh) return ''; return '<div class="card note"><span class="pill">✏️ Not saved yet</span> Nothing is saved yet — the ticket and its number are created the moment the detail is saved (or when you leave it with a piece on it). Picked the wrong name? Go back before putting a piece on; nothing is written.' + ((det.freshRem || []).length ? '<div class="muted" style="margin-top:6px">🔔 ' + det.freshRem.map(esc).join(' · 🔔 ') + ' (goes on with the ticket)</div>' : '') + '</div>'; }
  /* @detail @customer @render — the Detail tab's customer search to start a new order */
  function intakeDetailPick(v) {
    var q = inDet.q.trim(), k = q ? searchKit() : null, list = inDetList(q), hi = q ? V2.keys.quickHi(inDet.hi, list.length) : -1;
    return '<div class="card"><h2>Start a new order — find or add a customer</h2><p class="muted" style="margin:0 0 8px">Pick a customer (or add a new one) to start detailing right away — no quick count needed.</p>' +
      '<input id="indq" value="' + esc(inDet.q) + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Search name or phone… (or scan their bag tag)" style="width:100%">' +
      (q ? '<div class="list" style="margin-top:8px">' + list.map(function (x, i) { return '<div class="item" data-act="in-dpick" data-id="' + esc(x.id) + '"' + inDetHiAttr(i === hi) + '><span><b>' + esc(k.custListLabel(x)) + '</b> <span class="muted">' + esc(k.fmtPhone(x.phone)) + '</span></span><span>Select ▶</span></div>'; }).join('') +
        '<div class="item" data-act="in-dnew"' + inDetHiAttr(hi === list.length) + '><span>➕ <b>New customer</b> "' + esc(q) + '"</span><span>Add ▶</span></div></div>' : '') + '</div>';
  }
  /* @detail @customer @keyboard */
  function inDetList(q) { q = String(q || '').trim(); return q ? searchKit().quickMatches(q).slice(0, 12) : []; }
  /* @detail @keyboard @render */
  function inDetHiAttr(on) { return on ? ' id="dqhi" style="outline:2px solid var(--brand);outline-offset:-2px"' : ''; }
  /* @detail @keyboard */
  function inDetKey(ev) {
    var q = String(inDet.q || '').trim(); if (!q) return; ev.preventDefault();
    var last = inDetList(q).length; inDet.hi = ev.key === 'ArrowDown' ? Math.min((inDet.hi == null ? -1 : inDet.hi) + 1, last) : Math.max((inDet.hi == null ? last + 1 : inDet.hi) - 1, 0);
    var b = document.getElementById('indq'), pos = b ? b.selectionStart : null; renderDetail();
    var n = document.getElementById('indq'); if (n) { n.focus(); if (pos != null) { try { n.setSelectionRange(pos, pos); } catch (e) {} } }
    var r = document.getElementById('dqhi'); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'nearest' });
  }
  /* @detail @scan @keyboard — wires Detail's customer search */
  function intakeDetailPickWire() {
    var i = document.getElementById('indq'); if (!i || i.__inWired) return; i.__inWired = true;
    i.addEventListener('input', function () { inDet.q = i.value; inDet.hi = -1;   var pos = i.selectionStart; renderDetail(); var n = document.getElementById('indq'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } });
    i.addEventListener('keydown', function (ev) { if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { inDetKey(ev); return; } if (ev.key !== 'Enter') return; ev.preventDefault(); var q = String(i.value || '').trim(); if (!q) return;
      if (hbTagLike(q) && hbKit(views()).bagScan(q, 'detail')) { inDet.q = ''; inDet.hi = -1; return; }
      if (hbKit(views()).detailScan(q)) { inDet.q = ''; inDet.hi = -1; return; }
      if (keysKit().hslPick(q, function (id) { inDet.q = ''; inDet.hi = -1; intakeKit().detailChoose(id); })) return;
      var l = inDetList(q), hi = V2.keys.quickHi(inDet.hi, l.length); inDet.hi = -1;
      if (hi >= 0 && hi < l.length) { inDet.q = ''; intakeKit().detailChoose(l[hi].id); return; }
      intakeAct('in-dnew', null); });
  }
  /* @customer @intake — a customer opened at the counter */
  function intakeReadFirst(cid) { intakeKit(views()).remindThen(cid, function () { intakeKit(views()).pickupIssuePopup(cid); }); }
  /* @pickup @render — the special-notes panel for each order in the pickup sale */
  function intakePickupNotes(c, v, L) { return intakeKit(v).orderNotesFor(c.id, L.sel.map(function (o) { return o.id; })); }
  /* @quick @customer @render */
  function intakeQuickNotes(c, v) {
    var k = intakeKit(v), x = k.custById[c.id]; if (!x) return ''; var p = c.prefs || {}, note = String(x.reminder || '').trim();
    return '<div class="v1rep" style="background:#eef6ff;border:1px solid #cfe0f5;border-radius:8px;padding:10px;margin:8px 0;color:#1d2733"><div style="font-size:13px;font-weight:700;color:#1666b0;margin-bottom:4px">🧺 Confirm at drop-off</div>' +
      '<div style="font-size:15px">Starch: <b>' + esc(k.starchLabel(x)) + '</b> &nbsp;·&nbsp; Pants: <b>' + esc(p.pants || '—') + '</b> &nbsp;·&nbsp; Spotting: <b>' + esc(p.spotting || '—') + '</b></div>' +
      (note ? '<div style="margin-top:6px;background:#fff8e6;border:1px solid #f0d488;border-radius:6px;padding:8px;font-size:14px"><b>📌 Note:</b> ' + esc(note) + '</div>' : '') + k.staffNotesHtml(x) + '</div>';
  }
  /* @garment — the garment card's View photos */
  window.openPhotosForGarment = function (hsl) { intakeKit().openPhotosForGarment(hsl); };
  /* @garment @permission */
  window.flagItemClear = function (oid, i) { var t = document.createElement('button'); t.type = 'button'; t.style.display = 'none'; t.dataset.act = 'ov-flagclear'; t.dataset.id = oid; t.dataset.i = String(i); document.body.appendChild(t); t.click(); t.remove(); };
  /* @pickup @nav — after a Quick, the customer's card at the pickup, and the flagged-piece popup once */
  function intakeOpenPickup(cid) { if (op && op.tab === tab) op.tab = 'customers'; tab = 'customers'; pick.cust = cid; pick.q = ''; pick.order = null; render(); intakeKit(views()).pickupIssuePopup(cid); }
  /* @quick @nav */
  window.quickCloseNav = function () { intakeKit().quickCloseNav(); };
  /* @nav */
  (function () { var go0 = window.go; window.go = function (screen, p) {
    if (screen === 'home') { window.closeModal(); leaveTab('home'); op = null; tab = 'home'; render(); window.scrollTo(0, 0); return; }
    if (screen === 'pickup' && p && p.customerId) { window.closeModal(); intakeOpenPickup(p.customerId); setTimeout(function () { var pe = document.querySelector('.card.pk'); if (pe && pe.scrollIntoView) pe.scrollIntoView({ block: 'start' }); }, 0); return; }
    if (screen === 'detail' && p && p.orderId) { window.closeModal(); if (tab !== 'detail') leaveTab('detail');   if (p.scan) delete detRemAck[p.orderId];   var dr = window.__draftOrder; intakeDraftLeave(); if (dr && dr.id === p.orderId) intakeDetOpenDraft(dr); else detOpen(p.orderId); return; }
    return go0(screen, p); }; })();
  /* @card @customer @audit */
  var CARD_ALARMS = ['⚠ Terminal capture recovered', '⚠ CHARGE CAPTURED, FLOW BROKE', '⚠ LATE TERMINAL APPROVAL ignored', '⚠ Card charge UNCONFIRMED'];
  /* @card @audit @render — this customer's card alarms of the last 7 days on top of their card, so nobody takes a second payment before looking */
  function cardAlarmsHtml(c) { var cut = Date.now() - 7 * 86400000, ls = logFold('audit').cards.filter(function (l) { return l.custId === c.id && l.at >= cut && CARD_ALARMS.indexOf(l.type) >= 0; });
    return ls.length ? '<div class="pk-warn">' + ls.map(function (l) { return '<div><b>' + esc(l.type) + '</b> · ' + when(l.at) + '<br><span class="muted">' + esc(l.detail) + '</span></div>'; }).join('') + '</div>' : ''; }
  /* @customer @order @render — the customer card's 🕘 Order history */
  function custHistoryHtml(c, v, mine) { var k = pkKit(v), ids = {}, nums = {}; mine.forEach(function (o) { ids[o.id] = 1; nums[o.number] = 1; });
    var real = mine.filter(function (o) { return !(o.status === 'split' && ((o.childOrders || []).length || (o.splitInto || []).some(function (id) { return ids[id]; }) || (o.childNumbers || []).some(function (n) { return nums[n]; }))); });
    var hk = 'custhist:' + c.id, hOpen = !!(window.__disc && window.__disc[hk]);
    return '<details class="card v1rep cust-hist"' + (hOpen ? ' open' : '') + ' data-hk="' + esc(hk) + '" ontoggle="window.__disc=window.__disc||{};window.__disc[this.dataset.hk]=this.open"><summary><h2 style="display:inline">🕘 Order history (' + real.length + ')</h2> <span class="muted">tap to open</span></summary>' + k.custOrderHistoryHtml(c.id, real.map(function (o) { return k.orderById[o.id]; }).filter(Boolean)) + '</details>';
  }
  /* @customer @account @render */
  function custHeadHtml(c, v) { var k = pkKit(v), x = k.custById[c.id]; return x ? '<div class="v1rep" style="margin:2px 0 6px">' + k.custCardHead(x) + '</div>' : ''; }
  var custQk = { cid: null, v: null }, custPrf = {};
  var QK_FOLD_MS = 20 * 60000;
  /* @quick @customer @pickup */
  function qkFoldAfterTakeIn(cid) { if (cid) custQk = { cid: cid, v: false, auto: Date.now() }; }
  /* @customer @quick — is this customer's Quick form open */
  function custQkOpen(c, v) {
    if (typeof qsDrawing !== 'undefined' && qsDrawing) return false;
    if (qk.cid === c.id && (qk.hb || (qk.f && (qk.f.press || qk.f.hh || qk.f.wf || qk.f.comment)))) return true;
    if (custQk.cid === c.id && custQk.v != null && !(custQk.auto && Date.now() - custQk.auto > QK_FOLD_MS)) return !!custQk.v;
    var d = null; try { d = keysKit().doorOf(op); } catch (e) {}
    return d === 'quick';
  }
  /* @customer @quick @detail @render — the hub's two intake doors */
  function custDoorsHtml(c, v, open) { return '<div class="card cust-doors"><div class="row" style="gap:8px;flex-wrap:wrap"><button class="' + (open ? 'plain' : 'go') + '" data-act="cust-qk" data-id="' + esc(c.id) + '">' + (open ? '▾' : '▸') + ' 🧾 Quick drop-off</button><button class="go" data-act="in-detnow" data-id="' + esc(c.id) + '">👕 Detail</button></div>' + (open ? quickForm(c, v) : '') + '</div>'; }
  /* @customer @render — Preferences and reminders folded at the bottom */
  function prefFoldHtml(c) { return custPrf[c.id] ? prefForm(c).replace('<h2>Preferences and reminders</h2>', '<h2 style="cursor:pointer" data-act="cust-prf" data-id="' + esc(c.id) + '">▾ ⚙ Preferences and reminders</h2>') : '<div class="card"><div style="cursor:pointer;user-select:none;font-weight:700" data-act="cust-prf" data-id="' + esc(c.id) + '">▸ ⚙ Preferences and reminders <span class="muted" style="font-weight:400;font-size:12px">— tap to change (or tap their name)</span></div></div>'; }
  /* @customer @screen @render — the customer hub, top to bottom */
  function customerCard(c, v) {
    var a = v.money.customers[c.id] || { balance: 0, credit: 0 };
    var mine = v.orders.filter(function (o) { return o.custId === c.id; }).sort(function (x, y) { return (y.receivedAt || 0) - (x.receivedAt || 0); });
    var qkOpen = custQkOpen(c, v), alarms = cardAlarmsHtml(c);
    return '<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">' + custNameLink(c) + '</h2><span><button class="plain" data-act="ml-open" data-id="' + esc(c.id) + '">💬 Messages</button> <button class="plain" data-act="cf-edit" data-id="' + esc(c.id) + '">✎ Edit</button></span></div>' + custPrefsLine(c) + custHeadHtml(c, v) + '<p>' + (c.store ? '<span class="pill">🏪 ' + esc(storeName(c.store)) + ' customer</span> · ' : '<span class="pill" style="color:var(--bad)">🏪 No main store — tap their name to pick one</span> · ') + '<span class="muted">Owes</span> <b class="num">' + money(a.balance) + '</b> · <span class="muted">Store credit</span> <b class="num">' + money(a.credit || 0) + '</b></p>' + alarms +
      '</div>' + custDoorsHtml(c, v, qkOpen) + pickupPanel(c, v, qkOpen, !!alarms) + cardsPanel(c, v) +
      (pkIsOwner(v) ? '<div class="card v1rep pk-v1">' + pkKit(v).payPortalBtn(c.id) + '</div>' : '') +
      custHistoryHtml(c, v, mine) + custGarmentsHtml(c, mine, v) + prefFoldHtml(c);
  }
  var custGarm = {};
  /* @customer @garment @render — the card's folded Their garments list */
  function custGarmentsHtml(c, mine, v) {
    var gmap = {}; mine.forEach(function (o) { (o.lines || []).forEach(function (l, li) { var k = l.hsl || l.desc; if (!k || l.wfLbs != null || l.wfLoad) return;     if (!gmap[k]) gmap[k] = { hsl: l.hsl, desc: l.desc, brand: l.brand, count: 0 }; gmap[k].count++;
      if (l.hsl && !o.voided && o.status !== 'split' && (!gmap[k].o || (o.receivedAt || 0) > (gmap[k].o.receivedAt || 0))) { gmap[k].o = o; gmap[k].li = li; }     if (l.desc && !gmap[k].desc) gmap[k].desc = l.desc; if (l.brand && !gmap[k].brand) gmap[k].brand = l.brand; }); });
    var g = Object.keys(gmap).map(function (k) { return gmap[k]; }), open = !!custGarm[c.id];
    if (v && v.garments) g.forEach(function (x) { var gc = x.hsl ? V2.garments.of(v.garments, x.hsl) : null; if (!gc || (gc.custId && gc.custId !== c.id)) return; if (gc.desc) x.desc = gc.desc; if (gc.brand != null) x.brand = gc.brand; });
    var h = '<div class="card"><div style="cursor:pointer;user-select:none;font-weight:700" data-act="cust-garm" data-id="' + esc(c.id) + '">' + (open ? '▾' : '▸') + ' 👕 Their garments (' + g.length + ')' + (open ? '' : ' <span class="muted" style="font-weight:400;font-size:12px">— tap to look up a tagged piece</span>') + '</div>';
    if (open) { if (!g.length) h += '<p class="muted" style="margin:6px 0 0">No detailed garments yet.</p>';
      else { h += '<div class="list" style="max-height:30vh;overflow:auto;margin-top:6px">' + g.slice(0, 60).map(function (x) { return '<div class="item"' + (x.hsl ? ' data-act="cust-garment" data-id="' + esc(x.hsl) + '"' + (x.o ? ' data-oid="' + esc(x.o.id) + '" data-i="' + x.li + '"' : '') + ' style="cursor:pointer"' : '') + '><span>' + (x.hsl ? '<span class="chip">🏷️ ' + esc(x.hsl) + '</span> ' : '') + esc(x.desc || '(garment)') + (x.brand ? ' · <b>' + esc(x.brand) + '</b>' : '') + '</span><span class="muted">×' + x.count + '</span></div>'; }).join('') + '</div>';
        if (g.length > 60) h += '<p class="muted" style="font-size:12px;margin:4px 0 0">Showing the first 60 of ' + g.length + '.</p>'; } }
    return h + '</div>';
  }
  /* @customer @render — the Preferences and reminders form on a customer's card */
  function prefForm(c) {
    var p = c.prefs || {}, sel = function (name, opts, cur, labels) { if (cur && opts.indexOf(cur) < 0) opts = opts.concat([cur]); return '<select name="' + name + '">' + opts.map(function (x, i) { return '<option value="' + esc(x) + '"' + (x === (cur || '') ? ' selected' : '') + '>' + esc((labels && labels[i]) || x || '—') + '</option>'; }).join('') + '</select>'; };
    var splits = [''].concat(V2.prefs.STARCH_SPLITS.map(function (x) { return x.k; })), splitLab = ['one setting for all'].concat(V2.prefs.STARCH_SPLITS.map(function (x) { return x.pants + ' pants, ' + x.shirts + ' shirts'; }));
    return '<div class="card"><h2>Preferences and reminders</h2><form data-form="custprefs" data-id="' + esc(c.id) + '">' +
      '<div class="row"><label>Starch' + sel('starch', V2.prefs.STARCH, p.starch || 'None') + '</label><label>Different on shirts and pants' + sel('starchSplit', splits, p.starchSplit || '', splitLab) + '</label>' +
      '<label>Pants' + sel('pants', [''].concat(V2.prefs.PANTS), p.pants || '') + '</label><label>Spotting' + sel('spotting', [''].concat(V2.prefs.SPOTTING), p.spotting || '') + '</label><label>Shirts (wet press)' + sel('shirt', V2.prefs.SHIRT_PREFS, p.shirt || '', ['nothing special']) + '</label><label>Pants crease' + sel('jeans', V2.prefs.JEANS_PREFS, p.jeans === 'Crease' ? '' : (p.jeans || ''), ['Crease (default)', 'No crease — flat press']) + '</label></div>' +
      '<label style="margin-top:10px">Special-attention reminders — one per line; shown at Detail and every time a bag is made<textarea name="reminders" rows="3" style="font:inherit;padding:8px;border-radius:8px;border:1px solid var(--line);background:var(--ground);color:var(--ink)">' + esc((c.reminders || []).join('\n')) + '</textarea></label>' +
      '<div class="row" style="margin-top:10px"><button class="go">Save preferences</button></div></form></div>';
  }
  /* @money @render */
  function ppChipsHtml(o, v, open) { var k = pkKit(v), x = k.orderById[o.id]; return x && open > 0 ? '<span class="v1rep">' + k.prepayChips(x, open / 100) + '</span>' : ''; }
  /* @money @drawer @render */
  function ppCashHint(open) { var r = V2.money.cashTake(open); return r.roundCents ? '<span class="muted pk-round" style="font-size:13px">💵 Cash pays it all with ' + money(r.payCents) + ' (🪙 Cash rounding ' + (r.roundCents < 0 ? '−' : '+') + money(Math.abs(r.roundCents)) + ', the Common Cents Act) · a card or check is exact</span>' : ''; }
