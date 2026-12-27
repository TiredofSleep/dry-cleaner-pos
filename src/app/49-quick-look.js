/* @customer @order @screen — the quick look: a ticket or customer without leaving the screen (src/app/49-quick-look.js) */
  /* @screen @customer @render */
  function renderQuickLook() {
    if (qsDrawing) return;
    var v = views(), L = ql || {}, html = '', who = '', c = null;
    qsDraw(function () {
      if (L.order) { var o = orderById(v, L.order); if (o) { c = v.customers.filter(function (x) { return x.id === o.custId; })[0] || null; who = (c ? custName(c) + ' · ' : '') + o.number;
        html = L.card && L.card.order === o.id ? qsGarment(o, v, L.card) : ''; if (!html) { L.card = null; html = orderView(o, v); } } }
      else if (L.cust) { c = v.customers.filter(function (x) { return x.id === L.cust; })[0] || null; if (c) { who = custName(c); html = customerCard(c, v); } }
      else if (L.hsl) { who = '🏷️ ' + L.hsl; html = '<div class="card v1rep v1search">' + searchKit().garmentCard(L.hsl) + '</div>'; } });
    if (!html) { qsDrop(); toast('🔎 That is not on this tablet any more', true); render(); return; }
    main(V2.viewonly.quickWrap(html, who));
    Array.prototype.forEach.call(document.querySelectorAll('#main .viewonly input, #main .viewonly select, #main .viewonly textarea'), function (x) { x.disabled = true; });
  }
  window.addEventListener('click', function (ev) { if (tab !== 'qlook') return;
    var el = ev.target && ev.target.closest ? ev.target.closest(V2.viewonly.INTERACTIVE) : null; if (!el || !el.closest('#main')) return;
    var act = el.getAttribute('data-act'); if (!act || (act !== 'qs-signin' && act !== 'qs-close' && V2.viewonly.LOOK_ACTS.indexOf(act) < 0)) return;
    var id = el.getAttribute('data-id'), d = el.dataset || {};
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (act === 'qs-signin') qsSignIn();
    else if (act === 'qs-close') qsClose();
    else if (act === 'ov-open' && id) qsOpen({ order: id });
    else if (act === 'ov-back') qsUp();
    else if (act === 'cust-back' || act === 'sr-cust-back') qsBack();
    else if (act === 'item-card' || (act === 'cust-garment' && d.oid)) qsItem(act === 'item-card' ? id : d.oid, d.i);
    else if (act === 'cust-garment' && id) qsOpen({ hsl: id });
    else if (act === 'cust-garm' && id) { custGarm[id] = !custGarm[id]; render(); }
    else if (act === 'cust-prf' && id) { custPrf[id] = !custPrf[id]; render(); }
    else if (act === 'pk-stillitems') { window.__disc = window.__disc || {}; var dk = d.k || 'stillitems'; window.__disc[dk] = !window.__disc[dk]; render(); }
  }, true);
  (function () { var cc0 = window.customerCard, pc0 = window.pickCustomer, ro0 = window.routeOrder, go0 = window.go;
    /* @customer @nav */
    window.customerCard = function (id) { if (qsOn()) { qsOpen({ cust: id }); return; } return cc0.apply(this, arguments); };
    /* @customer @nav */
    window.pickCustomer = function (id) { if (qsOn()) { qsOpen({ cust: id }); return; } return pc0.apply(this, arguments); };
    /* @order @nav */
    window.routeOrder = function (id) { if (qsOn()) { qsOpen({ order: id }); return; } return ro0.apply(this, arguments); };
    /* @order @garment @nav */
    window.go = function (s, p) { if (qsOn() && p && ((s === 'order' && p.orderId) || (s === 'garment' && p.hsl))) { qsOpen(s === 'order' ? { order: p.orderId, hsl: p.hsl || null } : { hsl: String(p.hsl) }); return; } return go0.apply(this, arguments); };
  })();

  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-tab],[data-act]'); if (!b) return;
    if (b.dataset.tab) { openTab(b.dataset.tab); return; }
    if (b.dataset.act === 'op-done' && tab === 'home') { op = null; render(); return; }
    if (b.dataset.act === 'op-done') { openTab('home'); return; }
    var act = b.dataset.act, v;
    if (detDoorMoves(act) && detDoorWait()) return;
    if (act === 'home-audit') { homeAudit(); return; }
    if (act.indexOf('det-') === 0) { ev.preventDefault(); detAct(act, b); return; }
    if (act.indexOf('adm-') === 0) { ev.preventDefault(); passFirst(act, function () { admAct(act, b); }); return; }
    if (act.indexOf('as-') === 0) { ev.preventDefault(); asmAct(act, b); if (typeof asmTop === 'function') asmTop(); return; }
    if (act.indexOf('rk-') === 0) { ev.preventDefault(); rackAct(act, b); return; }
    if (act.indexOf('tf-') === 0) { ev.preventDefault(); tfixAct(act, b); return; }
    if (act.indexOf('in-') === 0) { ev.preventDefault(); intakeAct(act, b); return; }
    if (act === 'cq-both') { pick.both = true; renderCustomers(); var cqn = document.getElementById('q'); if (cqn) cqn.focus(); return; }
    if (act === 'pick' && qk.hb) qk.hb = false;
    if (act === 'pick') { trailCust(b.dataset.id); qkFresh(b.dataset.id);     pick.cust = b.dataset.id; pick.order = null; renderCustomers(); window.scrollTo(0, 0); bumpMaybe(pick.cust); return; }
    if (act === 'cust-back') { pick.cust = null; pick.order = null; renderCustomers(); window.scrollTo(0, 0); var cb = document.getElementById('q'); if (cb) { cb.focus(); try { cb.setSelectionRange(cb.value.length, cb.value.length); } catch (e) {} } return; }
    if (act === 'ov-markready') { if (spotGate(b.dataset.id)) return; ovReadyKit(views()).orderMarkReady(b.dataset.id); return; }
    if (act === 'ov-inhands') { if (spotGate(b.dataset.id)) return; ovReadyKit(views()).orderReadyAtCounter(b.dataset.id); return; }
    if (act === 'sr-cust-back') { keysStep('sr-cust-back'); return; }
    if (act === 'pp-chip') { var ppf = b.closest('form'); if (ppf) pkKit(views(), { document: { getElementById: function (id) { return id === 'ppamt' ? byName(ppf, 'amt') : null; } } }).setPpAmt(b.dataset.v); return; }
    if (act === 'vo-retry') { window.resvRetryNow(); return; }
    if (act === 'ov-open') { ovGo(b.dataset.id); return; }
    if (act === 'ov-back') { if (pick.card && pick.card.order === pick.order) pick.card = null; else pick.order = null; render(); return; }
    if (act === 'gc-spot') { var gcs = pick.card, gso = gcs ? orderById(views(), gcs.order) : null; if (!gso) return; var gsi = -1; (gso.lines || []).forEach(function (x, k) { if (gsi < 0 && gcs.line && x && x.lineId === gcs.line) gsi = k; }); if (gsi < 0) return; pick.card = null; itemCard(gcs.order, gsi);
      var gsl = det && det.orderId === gcs.order && det.mode === 'piece' ? det.draft.lines[det.piece] : null; if (gsl && gsl.lineId === gcs.line) detSpotNow(); else toast('🧴 The timer did not start — open the piece on Detail first', true); return; }
    if (act === 'gc-edit') { var gce = pick.card, gco = gce ? orderById(views(), gce.order) : null; if (!gco) return; var gci = gce.i; (gco.lines || []).forEach(function (x, k) { if (gce.line && x && x.lineId === gce.line) gci = k; }); pick.card = null; itemCard(gce.order, gci); return; }
    if (act === 'rf-complete' || act === 'rf-void' || act === 'rf-redo' || act === 'rf-keep') { refundStep(act, b.dataset.id); return; }
    if (act === 'hub-me' || act === 'hub-rights') { pinAsk({ title: act === 'hub-me' ? '📊 My hours & pay' : '⚖ My rights', sub: 'Your own PIN.', ok: 'Show me', gate: act === 'hub-me' ? 'employee hub' : 'rights sheet', go: function (emp, v) { hubEmp = emp.id; hubAt = Date.now(); var k = hubKit(v, emp);
      if (act === 'hub-rights') { k.empRights(k.ehLangFor(k.emp(emp.id))); return; } window.__v1modal('<h2>📊 ' + esc(String(emp.name || '').split(' ')[0]) + '</h2>' + k.empHubSnapshotHTML(k.emp(emp.id)) + hubMoreHtml(v, emp.id) + '<div class="row" style="margin-top:12px"><button class="plain" onclick="closeModal()">Close</button></div>'); } }); return; }
    if (act === 'ov-flag') { ovFlag = b.dataset.id ? b.dataset.id + ':' + b.dataset.i : null; render(); setTimeout(function () { var n = byName(document.querySelector('form[data-form=pieceflag]'), 'note'); if (n) n.focus(); }, 0); return; }
    if (act === 'ov-flagclear') {
      var vfc = views(), ofc = orderById(vfc, b.dataset.id), ifc = Number(b.dataset.i), lfc = ofc && (ofc.lines || [])[ifc]; if (!lfc || !lfc.issue) return;
      pinAsk({ title: 'Clear the issue on ' + ofc.number + ' · Piece ' + (ifc + 1), sub: '“' + (lfc.issue.note || '') + '”', ok: '✓ Clear it', roles: ['owner', 'manager'], rolesMsg: 'Only a manager or owner can clear an issue', gate: 'clear issue ' + ofc.number,
        go: function (emp) { var cp = { orderId: ofc.id, index: ifc, by: String(emp.name || '—').slice(0, 80) }; if (lfc.lineId) cp.lineId = lfc.lineId; if (rec('order.pieceCleared', ofc.id, cp, emp.id)) { toast('✓ Issue cleared'); detIssueFollow(ofc.id, lfc.lineId); } render(); syncNow(); } });
      return;
    }
    if (act === 'ov-unrack') { unrackAsk(b.dataset.id); return; }
    if (act === 'ov-cust') { ovCust = { id: b.dataset.id, q: '' }; render(); setTimeout(function () { var n = document.getElementById('ovcq'); if (n) n.focus(); }, 0); return; }
    if (act === 'ov-cust-x') { ovCust = { id: '', q: '' }; render(); return; }
    if (act === 'ov-cust-to') {
      var mvReady = function (vv, pl) { return pl.facts.filter(function (f) { if (f.type !== 'order.set') return false; var x = orderById(vv, f.key); return !!(x && x.status === 'ready' && !x.voided); }).map(function (f) { return f.key; }); };
      var mvId = b.dataset.id, mvTo = b.dataset.cid, mvV = function (vv) { return Object.assign({}, withAll(vv), { collections: logFold('collections') }); }, pre1 = V2.custadmin.orderMovePlan(mvV(views()), mvId, mvTo, {});
      if (pre1.refused) { toast(pre1.refused, true); return; }
      pinAsk({ title: '👤 Move ' + pre1.number + ' to ' + pre1.to + '?', sub: 'From ' + pre1.from + (pre1.moved > 1 ? ', with its ' + (pre1.moved - 1) + ' bag' + (pre1.moved > 2 ? 's' : '') : '') + '.' + (pre1.tags.length ? ' Its tag' + (pre1.tags.length > 1 ? 's' : '') + ' (' + pre1.tags.join(', ') + ') become' + (pre1.tags.length > 1 ? ' ' : 's ') + pre1.to + '’s.' : '') + (pre1.left.length ? ' Tag ' + pre1.left.join(', ') + ' belongs to someone else and stays theirs.' : '') + (mvReady(views(), pre1).length ? ' It is ready on the rack, so ' + pre1.to + ' gets the ready text now.' : ' Its ready text will go to ' + pre1.to + '.') + ' Nothing is charged and nothing is deleted.', ok: '👤 Move it', need: 'customers', gate: 'change customer ' + pre1.number,
        go: function (emp, v2) { var pl = V2.custadmin.orderMovePlan(mvV(v2 || views()), mvId, mvTo, { by: emp.name }); if (pl.refused) { toast(pl.refused, true); return; }
          var rdy = mvReady(views(), pl), ok = pl.facts.every(function (f) { return rec(f.type, f.key, f.payload, emp.id); }); ovCust = { id: '', q: '' }; if (ok) { toast('👤 ' + pl.number + ' is now ' + pl.to + '’s'); rdy.forEach(function (id) { readyTextNow(id); }); } render(); syncNow(); } });
      return;
    }
    if (act === 'ov-alter') { var va = views(), oa = orderById(va, b.dataset.id); if (!oa) return; var pa = { orderId: oa.id, where: OUT_TO_ALTER, note: 'out to alterations' }; if (oa.where) pa.from = oa.where; if (rec('order.moved', oa.id, pa)) toast('🧵 ' + oa.number + ' marked Out to Alterations'); render(); syncNow(); return; }
    if (act === 'ov-altback') { var vb = views(), ob = orderById(vb, b.dataset.id); if (!ob || ob.where !== OUT_TO_ALTER) return; if (rec('order.altBack', ob.id, { orderId: ob.id, via: 'order screen' })) toast('🏠 ' + ob.number + ' is back from alterations — in the shop'); render(); syncNow(); return; }
    if (act === 'ov-spot') { var vsp = views(), osp2 = orderById(vsp, b.dataset.id), lsp = osp2 && (osp2.lines || []).filter(function (x) { return x.lineId === b.dataset.l; })[0], on = b.dataset.on === '1'; if (!lsp) return;    
      if (rec('order.spotting', osp2.id, { orderId: osp2.id, lineIds: [lsp.lineId], on: on, via: 'order screen' })) toast(on ? '🧴 ' + osp2.number + ' · Piece ' + (Number(b.dataset.i) + 1) + ' is at spotting — it comes back when it is scanned onto a bay at Assembly' : '✓ ' + osp2.number + ' · Piece ' + (Number(b.dataset.i) + 1) + ' is back from spotting'); render(); syncNow(); return; }
    if (act === 'pin-cancel') { var pq = pinQ; pinQ = null; renderPin(); if (pq && typeof pq.cancel === 'function') pq.cancel(); return; }
    if (act === 'tk-close') { var tb = document.getElementById('ticketbox'); if (tb) { tb.className = ''; tb.innerHTML = ''; } return; }
    if (act === 'tk-print') { v = views(); var tko = orderById(v, b.dataset.id); if (tko) printTicket(tko, v, tko.status === 'received' && !tko.total, true); return; }
    if (act === 'ov-note') { v = views(); var nto = orderById(v, b.dataset.id); if (nto) ovNoteEdit(nto); return; }
    if (act === 'tk-alt-tags') { v = views(); var ato = orderById(v, b.dataset.id); if (ato) printAltTags(ato, v); return; }
    if (act === 'item-card') { itemCard(b.dataset.id, b.dataset.i); return; }
    if (act.indexOf('clk-') === 0) { clockAct(act); return; }
    if (act.indexOf('rt-') === 0) { if (act !== 'rt-all') ev.preventDefault(); routeAct(act, b); return; }
    if (act.indexOf('q-') === 0) { queueAct(act, b.dataset.id); return; }
    if (act === 'setup-rename') { if (S && !S.accessToken && window.confirm('Start over and give this device another name?')) { ls(KEY.id, null); location.reload(); } return; }
    if (act === 'dev-enroll') {
      fetch('/v2/dev/enroll', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ station: S.id }) }).then(function (r) { return r.json(); }).then(function (j) {
        if (j && j.token) { S.setAccess(j.token); toast('Connected (test hub)'); startSync(); render(); } else toast((j && j.refused) || 'This hub does not enroll tablets itself — ask the operator for a code.', true);
      }, function () { toast('Could not reach the hub', true); }); return;
    }
    if (act === 'card-cancel') { cardRunK().payReaderCancel(''); toast(V2.owncard.own() ? 'Cancelled — nothing was recorded' : 'Cancelled — the reader was told to stop'); return; }
    if (act === 'card-close') { cardBox(''); return; }
    if (act === 'card-own-yes' || act === 'card-own-no') {
      var o4 = document.getElementById('own-last4'), oa = document.getElementById('own-auth'), why1113 = V2.owncard.station().press(act === 'card-own-yes', { last4: o4 && o4.value, auth: oa && oa.value });
      if (why1113) { var ow = document.getElementById('own-why'); if (ow) { ow.textContent = '⚠ ' + why1113; ow.style.color = 'var(--warn)'; } } return; }
    if (act === 'card-free') { cardRunK().payReaderFree(Number(store()) || 1); return; }
    if (act.indexOf('pk-') === 0) { pkAct(act, b); return; }
    if (act.indexOf('ow-') === 0) { owedAct(act, b); return; }
    if (act.indexOf('ms-') === 0) { msgAct(act, b); return; }
    if (act.indexOf('bd-') === 0) { bdAct(act, b); return; }
    if (act.indexOf('sh-') === 0) { shAct(act, b); return; }
    if (act === 'cf-new') { if (!pick.pre && pick.q.trim()) { var nk = searchKit(); nk.state.params.cq = pick.q.trim(); nk.newCustomerPrompt(); return; } cfOpen('__new', pick.pre || {}); return; }
    if (act === 'cf-edit') { cfOpen(b.dataset.id); return; }
    if (act === 'ml-open') { window.go('msglog', { cid: b.dataset.id }); return; }
    if (act === 'cust-garm') { custGarm[b.dataset.id] = !custGarm[b.dataset.id]; renderCustomers(); return; }
    if (act === 'cust-qk') { var qkOn = !!document.querySelector('#main form[data-form="neworder"]'); custQk = { cid: b.dataset.id, v: !qkOn }; renderCustomers(); if (!qkOn) setTimeout(function () { var qf = document.querySelector('#main form[data-form="neworder"]'); if (qf) { qf.setAttribute('tabindex', '-1'); qf.focus(); } }, 0); return; }
    if (act === 'cust-prf') { custPrf[b.dataset.id] = !custPrf[b.dataset.id]; renderCustomers(); return; }
    if (act === 'cust-garment' && b.dataset.oid && itemCard(b.dataset.oid, b.dataset.i) !== false) return;
    if (act === 'cust-garment' && !b.dataset.id) return;
    if (act === 'cust-garment') { trail('garment', String(b.dataset.id), { hsl: String(b.dataset.id) });     if (op && op.tab === tab) op.tab = 'search'; tab = 'search'; srch.hsl = String(b.dataset.id); window.scrollTo(0, 0); render(); return; }
    if (act === 'qk-tick') { var qf = b.closest('form'); if (!qf) return; var nf = quickKeepRead(qf); nf.promise = ''; qk.f = nf; render(); return; }    
    if (act === 'qk-store') { cardBox(''); var qp = qkPick; qkPick = null; if (qp) { if (b.dataset.main === '1' && !mainStoreHere(qp.cid)) return; quickTake(qp.cid, qp.f, b.dataset.s); } return; }
    if (act === 'qk-same') { cardBox(''); var qs0 = qkSecond, os0 = views().orders.filter(function (x) { return x.id === b.dataset.id; })[0]; qkSecond = null; if (qs0 && os0) { var did0 = quickAddToTicket(os0, qs0.f); if (did0.length) { toast('📂 Added to ' + os0.number + ': ' + did0.map(function (d) { return d === 'note' ? 'the note' : '✂ alterations'; }).join(' and ')); syncNow(); } } qk = { cid: null, f: {} }; window.routeOrder(b.dataset.id); return; }
    if (act === 'qk-new') { cardBox(''); var qs = qkSecond; qkSecond = null; if (qs) quickTake(qs.cid, Object.assign({}, qs.f, { second: true }), qs.pickStore); return; }
    if (act === 'nt-again' || act === 'nt-ok') { cardBox(''); var np = ntPick; ntPick = null; if (np) tagRollAnswer(np, act); return; }
    if (act === 'tg-again' || act === 'tg-card' || act === 'tg-cust') { cardBox(''); var tp = tgPick; tgPick = null; if (tp) tagOwnerAnswer(tp, act); return; }
    if (act === 'dn-store') { cardBox(''); var dc = dnPick; dnPick = null; if (dc && b.dataset.main === '1' && !mainStoreHere(dc)) return; if (dc) { window.__xStorePick = { cid: dc, store: Number(b.dataset.s) }; window.newDetailOrder(dc); } return; }
    if (act === 'sr-back') { srch.hsl = null; renderSearch(); return; }
  });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && pinQ) { var pq1 = pinQ; pinQ = null; renderPin(); if (typeof pq1.cancel === 'function') pq1.cancel(); } });
  document.addEventListener('submit', function (ev) {
    var f = ev.target; if (!f.dataset || !f.dataset.form) return; ev.preventDefault();
    var d = formRead(f), kind = f.dataset.form, v = S ? views() : null, id = f.dataset.id;
    if (detDoorMoves(null, kind) && detDoorWait()) return;
    if (kind.indexOf('lab-') === 0) { laborSubmit(kind, d, id); return; }
    if (kind.indexOf('adm-') === 0) { passFirst(kind, function () { admSubmit(kind, d, id); }); return; }
    if (kind === 'newshop') { newShopSave(d); return; }
    if (kind === 'setup') { ls(KEY.id, String(d.get('id')).trim()); var sp0 = String(d.get('store') || ''); if (sp0) storePick(sp0); else ls(STORE_HOW, 'adopted'); boot(); return; }
    if (kind === 'token') { var tk0 = String(d.get('token')).trim();
      if (/^[A-Za-z0-9]{3}\s?[A-Za-z0-9]{3}$/.test(tk0)) { window.setupClaimAsk(tk0.replace(/\s/g, '').toUpperCase()); window.setupClaimDo(); return; }
      if (S.setAccess(tk0)) { toast('Connected'); startSync(); render(); } return; }
    if (kind === 'homescan') { var hcode = String(d.get('code') || '').trim(); f.reset(); homeScan(hcode); return; }
    if (kind === 'rackscan') { var rcode = String(d.get('code') || ''); f.reset(); rackScanNow(rcode); return; }
    if (kind === 'rk-undo') { var ucode = String(d.get('code') || '').trim(); f.reset(); if (!ucode) return; var uf = findScan(views(), ucode); if (!uf) { rk.msg = { kind: 'bad', text: '"' + ucode + '" not found — scan the order\'s barcode or type its ticket number' }; rk.undo = null; rk.unrack = null; render(); return; } rackUndoOpen(uf.order.id); return; }
    if (kind === 'asmscan') { var code = String(d.get('code') || ''); f.reset(); asmScanNow(code); return; }
    if (kind === 'settings') { V2.asmextras.kitFor([], [], {}).setScope(String(d.get('store')), store(), function (k2, val) { if (k2 === 'dcpos_store') ls(KEY.store, val); if (k2 === 'dcpos_allstores') ls('dcpos-v2-allstores', val === '1' ? '1' : null); });     ls(STORE_HOW, 'picked');     ls(PRINT_KEY, d.get('print') ? 'on' : null); ls(AGENT_KEY, d.get('useAgent') ? '1' : null);   var rp =!!d.get('routePhone'), wasRp = ls(ROUTE_PHONE_KEY) === '1'; ls(ROUTE_PHONE_KEY, rp ? '1' : null); toast(rp !== wasRp ? (rp ? '📌 This phone now opens straight to the route' : 'Route-phone pin removed') : 'Saved'); render(); return; }
    if (kind === 'pin') { pinCheck(String(d.get('pin') || '')); return; }
    if (kind === 'pksplit') { pkSplitTake(id, d); return; }
