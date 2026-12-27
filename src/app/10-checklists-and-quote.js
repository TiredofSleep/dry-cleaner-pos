/* @fact @print @screen — the daily checklists, the quote screen, and who owes (src/app/10-checklists-and-quote.js) */
  /* @admin @fact @print */
  function shAct(act, b) {
    var v = views(), me = bdMe(v), id = b.dataset.id, adm = !!(me && V2.staff.can(me, 'admin', v.staff.rolePerms));
    if (act === 'sh-open') { bdFile(id, function (url) { if (!window.open(url, '_blank')) toast('📄 This window would not open a new one — use 🖨 Print', true); }); return; }
    if (act === 'sh-print') { bdPrint(id, 1, true); return; }
    if (act === 'sh-hol') { sh.hol = holStart(v); window.__v1modal(V2.board.holFormHtml(holCtx(v))); return; }
    if (act === 'sh-hol-print') { holPrint(v); return; }
    if (act === 'sh-hol-shut') { sh.hol = null; window.closeModal(); return; }
    if (act === 'sh-keep') { sh.arm = null; render(); return; }
    if (!adm) { toast('🔒 Signs & forms is changed by the owner or a manager — open Messages with their PIN', true); return; }
    if (act === 'sh-add') { if (sh.busy) { toast('📎 The file is still going to the hub — a moment', true); return; }
      var f = sh.draft.file; if (!f) { toast('📎 Choose the file first', true); return; }
      var title = String(sh.draft.title || '').trim().slice(0, 80) || String(f.name).replace(/\.[a-z0-9]{2,4}$/i, '').trim().slice(0, 80) || 'File';
      var sid = 'sf' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), p = { id: sid, title: title, fileId: f.id, name: f.name, by: String(me.name || '').slice(0, 60), ws: String(S.id || '').slice(0, 60), store: String(store()).slice(0, 8) };
      if (rec('shelf.added', sid, p, me.id)) { sh.draft = { title: '', file: null, auto: false, sending: '' }; bd.fold.shelf = true; toast('📄 On the shelf: ' + title + ' — every counter can open and print it'); syncNow(); } render(); return; }
    if (act === 'sh-rename') { var ir = (shelfNow().live || []).filter(function (x) { return x.id === id; })[0]; if (!ir) { toast('That file is already off the shelf'); render(); return; }
      askBox({ title: '✏️ Rename this sign', label: 'Its name on the shelf (up to 80 letters)', value: ir.title, required: true, ok: 'Save the new name' }, function (t) { var nt = String(t || '').trim(); if (!nt || nt === ir.title) return; if (nt.length > 80) { toast('A name is up to 80 letters. Nothing was changed.', true); return; }
        if (rec('shelf.retitled', id, { id: id, title: nt, was: String(ir.title).slice(0, 80), by: String(me.name || '').slice(0, 60) }, me.id)) { toast('✏️ Now called ' + nt); syncNow(); } render(); }); return; }
    if (act === 'sh-remove') { var it = (shelfNow().live || []).filter(function (x) { return x.id === id; })[0]; if (!it) { sh.arm = null; toast('That file is already off the shelf'); render(); return; }
      if (!b.dataset.sure || sh.arm !== id) { sh.arm = id; render(); return; }
      sh.arm = null; if (rec('shelf.removed', id, { id: id, title: String(it.title).slice(0, 80), by: String(me.name || '').slice(0, 60) }, me.id)) { toast('Taken off the shelf: ' + it.title + ' — the file leaves the hub'); syncNow(); } render(); return; }
  }
  document.addEventListener('input', function (bev) { var t = bev.target; if (!t) return; if (t.id === 'bd-text') bd.draft.text = t.value; else if (t.id === 'bd-reply') bd.replyText = t.value; else if (t.id === 'sh-title') { sh.draft.title = t.value; sh.draft.auto = false; } else if (t.id === 'sh-hol-line') holChange(t);     else if (t.id === 'rd-q') { rd.q = t.value; clearTimeout(rdT); rdT = setTimeout(function () { var rr = document.getElementById('rd-res'); if (rr) rr.innerHTML = rdResults(views()); }, 120); } else if (t.id && t.id.indexOf('rd-f-') === 0 && rd.form) rd.form[t.id.slice(5)] = t.value;     else if (t.dataset && t.dataset.bdCopies != null) { var l = t.dataset.bdList === 'bd-reply-file' ? bd.replyFiles : bd.draft.files, f = l[Number(t.dataset.bdCopies)]; if (f) f.copies = Math.max(1, Math.min(20, Math.round(Number(t.value) || 1))); } }, true);
  document.addEventListener('change', function (bev) { var t = bev.target; if (!t) return;
    if (t.id === 'bd-to' || t.name === 'bd-to') { bd.draft.to = t.value; if (t.value === 'all') bd.draft.with = []; render(); }
    else if (t.dataset && t.dataset.bdWith != null) { var wid = String(t.dataset.bdWith), wl = (bd.draft.with || []).filter(function (x) { return x !== wid; });
      if (t.checked) { if ((bd.draft.to || 'owner') === 'owner' && !wl.length) { var vO = views(), meO = bdMe(vO); ((vO.staff && vO.staff.employees) || []).forEach(function (e) { if (e && e.role === 'owner' && e.active !== false && (!meO || String(e.id) !== String(meO.id)) && String(e.id) !== wid && wl.indexOf(String(e.id)) < 0) wl.push(String(e.id)); }); } if (wl.indexOf(wid) < 0) wl.push(wid); }
      bd.draft.with = wl; render(); }
    else if (t.id === 'bd-new-file' || t.id === 'bd-reply-file') bdAttach(t);
    else if (t.id === 'sh-file') shAttach(t);
    else if (t.id && t.id.indexOf('sh-hol-') === 0) holChange(t); }, true);
  document.addEventListener('click', function (bev) { var s = bev.target && bev.target.closest ? bev.target.closest('summary') : null, d = s && s.parentElement; if (d && d.dataset && d.dataset.bdFold) bd.fold[d.dataset.bdFold] = !d.open; }, true);
  /* @sms @route @feedback @credit — Messages' buttons */
  function msgAct(act, b) {
    var id = b.dataset.id, v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null, who = (me && me.name) || '—';
    if (act === 'ms-failseen') { var fsrc = b.dataset.src || '', fok = true;
      if (!id || fsrc === 'delivery') { var fp = { by: who }; if (id) fp.sid = id; fok = rec('inbox.deliverySeen', id || 'all', fp); }
      if (fok && (!id || fsrc === 'text')) { var tp = { by: who }; if (id) tp.id = id; fok = rec('text.failSeen', id || 'all', tp); }
      if (fok) toast(id ? '✓ Seen' : '✓ All marked seen'); renderMessages(); syncNow(); return; }
    if (act === 'ms-yesok' || act === 'ms-yesall') {
      var ids = act === 'ms-yesok' ? [id] : v.customers.filter(function (c2) { return !c2.retired && (+c2.routeYesAt || 0) > 0 && c2.needsPickup && (+c2.routeYesReviewed || 0) !== (+c2.routeYesAt || 0); }).map(function (c2) { return c2.id; });
      var n = 0; ids.forEach(function (cid2) { var c2 = v.customers.filter(function (x) { return x.id === cid2; })[0]; if (c2 && rec('customer.edited', cid2, { custId: cid2, set: { routeYesReviewed: +c2.routeYesAt || Date.now() } })) n++; });
      if (act === 'ms-yesall' && n) toast('✓ ' + n + ' confirmed — they stay on the manifest'); renderMessages(); syncNow(); return; }
    if (act === 'ms-done' && b.dataset.kind === 'message') {
      var mm = logFold('inbox').byId.message.get(id), cc = mm && !mm.internal ? V2.messagesKit.custByPhone10(v.customers, mm.from) : null;
      if (cc && (+cc.routeYesAt || 0) > 0 && (+cc.routeYesReviewed || 0) !== (+cc.routeYesAt || 0)) rec('customer.edited', cc.id, { custId: cc.id, set: { routeYesReviewed: +cc.routeYesAt } }); }
    if (act === 'ms-done') { if (rec('inbox.resolved', id, { id: id, kind: b.dataset.kind, by: who })) toast(b.dataset.kind === 'request' ? 'Request dismissed' : '✓ Done'); renderMessages(); syncNow(); return; }
    if (act === 'ms-cust') { searchOpenCust(id); return; }
    if (act === 'ms-order') { window.routeOrder(id); return; }
    if (act === 'ms-reply') {
      var rm = logFold('inbox').byId.message.get(id); if (!rm) return;
      var rc = rm.custId ? v.customers.filter(function (x) { return x.id === rm.custId; })[0] : V2.messagesKit.custByPhone10(v.customers, rm.from);
      var to10 = String(rm.from || '').replace(/[^0-9]/g, '').slice(-10); if (to10.length !== 10) { toast('No mobile number to reply to', true); return; }
      askBox({ title: '📲 Reply to ' + (rc ? custName(rc) : to10), message: '“' + String(rm.body || '').slice(0, 300) + '”', label: 'Your reply', ok: 'Send' }, function (txt) {
        txt = String(txt || '').trim(); if (txt.length < 1) { toast('Type a reply first', true); return; }
        textOut('reply', rc ? rc.id : null, { sent: true, to: to10, body: (V2.shop.NAME+': ' + txt).slice(0, 1000) }, [], function (st, why) {
          if (st === 'sent' || st === 'queued' || st === 'waiting') { rec('inbox.resolved', id, { id: id, kind: 'message', by: who }); toast(st === 'queued' ? '🌙 Quiet hours — your reply goes after 8 AM' : st === 'waiting' ? '📶 No internet — your reply goes by itself once this tablet is back online' : '📲 Reply sent'); }
          else if (st === 'off') toast('Not sent — texting is switched off on the hub. Ask the owner to turn it back on.', true);
          else toast('Not sent: ' + (why || st), true);
          renderMessages(); });
      });
      return;
    }
    if (act === 'ms-accept') {
      var ib = logFold('inbox'), p = ib.byId.request.get(id); if (!p) return;
      var hs = V2.pickinbox.holdersOf(v.customers, p.phone, p.name);
      if (hs.length > 1) { toast('⚠ ' + hs.length + ' customers share ' + String(p.phone || '') + ' — open the right one on the route (👥 Everyone) and add the pickup there. The request stays open.', true); return; }
      var c = hs[0] || null, routes = (v.pricebook.routes && v.pricebook.routes.length) ? v.pricebook.routes : [V2.shop.ROUTE.name], sel = routes[0];
      var note = []; if (p.day) note.push('wants: ' + p.day); if (p.notes) note.push(p.notes); note = note.join(' · ');
      var ok;
      if (c) { var set = { needsPickup: true }; if (!c.route) set.route = sel; if (p.address && !c.address) set.address = p.address.slice(0, 200); if (note) set.routeNotes = ((c.routeNotes ? c.routeNotes + ' · ' : '') + note).slice(0, 500); ok = rec('customer.edited', c.id, { custId: c.id, set: set }); }
      else { var nm = String(p.name || '').trim().split(/\s+/), first = nm.shift() || (p.name || 'Customer'), cid = uid('c'); c = { id: cid, first: first, last: nm.join(' '), route: sel };
        var pl = { custId: cid, first: first.slice(0, 60), last: nm.join(' ').slice(0, 60), phones: [{ number: p.phone, primary: true, text: true }], store: String(routeStoreId(v) || ''), route: sel, needsPickup: true };     if (p.address) pl.address = p.address.slice(0, 200); if (note) pl.routeNotes = note.slice(0, 500);
        ok = rec('customer.created', cid, pl); }
      if (ok && rec('inbox.resolved', id, { id: id, kind: 'request', by: who })) toast('✓ Added ' + custName(c) + ' to ' + (c.route || sel));
      renderMessages(); syncNow(); return;
    }
    if (act === 'ms-credit') {
      if (!(me && me.role === 'owner')) { toast('🔒 The owner gives the review credit', true); return; }
      var ib2 = logFold('inbox'), fb = ib2.byId.feedback.get(id), rvC = V2.shopform.reviewCents(v.pricebook); if (!fb) return;
      var c2 = V2.messagesKit.custByPhone10(v.customers, fb.phone);
      if (!c2 && !b.dataset.s) {
        var sts2 = Object.keys(v.pricebook.stores || {}).filter(function (k) { return !v.pricebook.stores[k].retired && !V2.stores.isRoute(k, v.pricebook.stores[k].name); });
        cardBox('<div style="font-size:36px">🏪</div><h2>' + esc(fb.name || 'This reviewer') + ' isn\'t in the system yet</h2><p>Add them, and give the $' + rvC / 100 + ' credit? <b>Which store is theirs?</b></p><div class="row" style="justify-content:center">' +
          sts2.map(function (k) { return '<button class="go" data-act="ms-credit" data-id="' + esc(id) + '" data-s="' + esc(k) + '">' + esc(storeName(k)) + '</button>'; }).join('') + '<button class="plain" data-act="card-close">Cancel</button></div>'); return; }
      if (!c2) { cardBox(''); var nm2 = String(fb.name || '').trim().split(/\s+/), f2 = nm2.shift() || (fb.name || 'Customer'), cid2 = uid('c'); if (!rec('customer.created', cid2, { custId: cid2, first: f2.slice(0, 60), last: nm2.join(' ').slice(0, 60), phones: [{ number: fb.phone, primary: true, text: true }], store: String(b.dataset.s) })) return; c2 = { id: cid2, first: f2 }; }
      if (c2.feedbackRewardedAt && (Date.now() - c2.feedbackRewardedAt < 90 * 86400000) && !confirm((c2.first || '') + ' was already rewarded in the last 90 days. Give another $' + rvC / 100 + ' anyway?')) return;
      if (rec('credit.issued', c2.id, { custId: c2.id, cents: rvC, reason: 'Feedback $' + rvC / 100 + ' credit (' + fb.stars + '★)' }) && rec('customer.edited', c2.id, { custId: c2.id, set: { feedbackRewardedAt: Date.now() } }) && rec('inbox.resolved', id, { id: id, kind: 'feedback', by: who, credited: true })) toast('✓ $' + rvC / 100 + ' credit added for ' + (c2.first || ''));
      renderMessages(); syncNow();
    }
  }

  var ckDate = null;
  /* @checklist — the checklist kit */
  function ckKit(v) { return V2.checklistKit.kitFor(logFold('checklist'), v.staff, v.pricebook, { store: store(), empId: op && op.empId, date: ckDate, window: window }); }
  /* @checklist @render @screen */
  function renderChecklistTab() { var v = views(), k = ckKit(v); main('<div class="card v1rep v1ck">' + k.renderChecklist() + '</div>'); }
  /* @checklist @fact — writes a checklist task back whole with a change applied */
  function ckTaskFact(t, change) { var x = JSON.parse(JSON.stringify(t)); Object.keys(change).forEach(function (key) { if (change[key] === undefined) delete x[key]; else x[key] = change[key]; }); return rec('checklist.task', x.id, x); }
  /* @checklist — ticks or unticks one task for its day under the person working */
  window.toggleTask = function (tid, iso) {
    var v = views(), k = ckKit(v), t = logFold('checklist').taskById.get(tid); if (!t) return;
    var b = k.ckBucket(t, iso), was = k.ckDone(t, iso);
    rec('checklist.mark', b, was ? { bucket: b, taskId: tid, done: false } : { bucket: b, taskId: tid, done: true, by: (k.me && k.me.name) || 'Front Counter', at: Date.now() }); renderChecklistTab(); syncNow();
  };
  /* @checklist @input */
  var ckSign = null;
  /* @checklist @timeclock */
  window.signOffShift = function () {
    var v = views(), me = op ? op.empId : null;
    ckSign = V2.checklistKit.kitFor(logFold('checklist'), v.staff, v.pricebook, { store: store(), empId: me, date: ckDate, window: window, askText: askBox,
      modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); }, go: function () { ckSign = null; renderChecklistTab(); },
      logEvent: function (type, detail) { rec('audit.noted', 'noted', { type: String(type || '').slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }, me); },
      onSave: saveAs(function () { return me; }) });
    ckSign.signOffShift();
  };
  /* @checklist */
  window.signoffMark = function (i, complete) { if (ckSign) ckSign.signoffMark(i, complete); };
  /* @checklist — sets or clears a weekday a task is off */
  window.ckSkipDay = function (tid, wd) { var t = logFold('checklist').taskById.get(tid); if (!t) return; var off = (t.off || []).slice(), i = off.indexOf(wd); if (i >= 0) off.splice(i, 1); else off.push(wd); ckTaskFact(t, { off: off.length ? off : undefined }); renderChecklistTab(); syncNow(); };
  /* @checklist @archive — retires a task or brings it back, with who and when */
  window.ckRetireToggle = function (tid) { var t = logFold('checklist').taskById.get(tid); if (!t) return; var v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null; ckTaskFact(t, { retired: t.retired ? undefined : { at: Date.now(), by: (me && me.name) || '—' } }); renderChecklistTab(); syncNow(); };
  /* @checklist @permission */
  window.loginThen = function () { toast('Open the Checklist tab with your PIN', true); };

  var qtLines = [], qtKit = null;
  /* @quote @render @screen — the Quote screen */
  function renderQuote() {
    var v = views();
    qtKit = V2.quote.kitFor(v.pricebook, { store: store(), lines: qtLines, window: window, document: document,
      toast: function (m) { toast(m); },
      askText: function (o, cb) { askBox(o, cb); },
      receiptModal: function (title, text) { var pk = V2.print.kitFor(v.pricebook, v.customers), pq = pk.PC('quote') || {}; sendToPrinter({ text: text, rack: '', qr: '', store: pk.storeFamily(Number(store()) || 1), copies: pq.copies || 1, doc: 'quote' }, true); } });
    if (document.getElementById('quoteLines')) { qtKit.refreshQuoteLines(); return; }
    main('<div class="card v1rep v1quote">' + qtKit.renderQuote() + '</div>');
  }
  /* @quote @nav — the quote pad clears itself on the way out */
  function quoteLeave(t) { if (tab !== 'quote' || t === 'quote' || !qtLines.length) return; qtLines.length = 0; toast('🧮 Quote cleared — fresh pad for the next one'); }
  ['setPickSv', 'filterItems', 'addQuoteLine', 'setQuoteQty', 'removeQuoteLine', 'clearQuote', 'toggleQuoteUp', 'printQuote', 'addQuoteWF', 'addQuoteWFLoad', 'setQuoteLbs'].forEach(function (n) { window[n] = function () { if (qtKit) return qtKit[n].apply(null, arguments); }; });
  /* @price @print — the price list */
  window.previewPriceList = function () { V2.pricelist.kitFor(views().pricebook, { modal: function (h) { window.__v1modal(h); }, window: window, logoHdr: function () { return '<div style="text-align:center;margin:4px 0">' + V2.stores.logo('alt="" style="max-width:220px"') + '</div>'; } }).previewPriceList(); };
  /* @price @email @switch — e-mails the price list to an address typed in, through the hub's mail */
  window.emailPriceList = function () { askBox({ title: '📋 Email the price list', label: 'Which address?', ok: 'Send' }, function (to) { to = String(to || '').trim(); if (!to) return; if (!/.+@.+\..+/.test(to)) { toast('That doesn\'t look like an email address', true); return; }
    var text = V2.pricelist.kitFor(views().pricebook, {}).priceListText(); window.closeModal();
    fetch('/v2/email', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, to: to, subject: V2.shop.NAME+' — price list', text: text }) }).then(function (r) { return r.json(); }).then(function (j) { return j && j.pin && j.door1093 ? pinRetry1093(j, '/v2/email', { to: to, subject: V2.shop.NAME+' — price list', text: text }) : j; })
      .then(function (j) { if (j && j.ok) rec('audit.logged', 'station', { job: 'station', type: 'Price list emailed', detail: String('to ' + to).slice(0, 600) }, op ? op.empId : null);
        toast(j && j.ok ? '📋 Price list sent to ' + to : j && j.off ? 'Not sent — e-mail is switched off on the hub. Ask the owner to turn it back on.' : '⚠ Not sent: ' + ((j && j.error) || 'no answer'), !(j && j.ok)); }, function () { toast('⚠ Could not reach the hub', true); }); }); };

  var owed = { scope: 'all', collect: null, view: null, mode: null }, owedW = {};
  /* @ar @collections — the Money owed kit */
  function owedKit(v) { var me = op ? V2.employees.emp(v.staff, op.empId) : null, ppk = null;
    return V2.ar.kitFor(v.pricebook, v.orders, v.customers, v.money, logFold('till'), logFold('collections'), { arStore: owed.scope, window: owedW, isOwner: !!(me && me.role === 'owner'),
      logEvent: function (type, detail) { if (String(type).indexOf('Statement') === 0) rec('audit.logged', 'station', { job: 'station', type: String(type).slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }, me ? me.id : null); },
      payActive: function () { return V2.cardonfile.payActiveFor(cardsHub.on); },
      cardHeldOf: typeof hubHeldOf1053 === 'function' ? hubHeldOf1053 : undefined,
      modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m, /^⚠/.test(m)); }, alert: function (m) { window.alert(m); }, confirm: function (m) { return window.confirm(m); }, document: document,
      empName: function () { return (me && me.name) || ''; }, go: function () { render(); }, can: function (r) { return !!me && V2.staff.can(me, r, v.staff.rolePerms); }, denyMsg: function () { toast('🔒 Not allowed for your role', true); },
      receiptText: function (o) { var o2 = orderById(v, o.id); return o2 ? (ppk || (ppk = V2.print.paperKit(v.pricebook, v.customers, v.money, v.cards)))(o2) : ''; },
      printStatementPage: function (cid) { owedStatement(cid, 'print'); }, store: store(),
      smsGreetName: function (c) { var tk = V2.texts.kitFor(v.pricebook, v.orders, v.customers, v.money); return tk.smsGreetName(tk.custById[c.id] || c); },
      drawerCheckedIn: function () { return pkDrawer(v); }, requireDrawer: function () { if (pkDrawer(v)) return true; toast('💵 Count a drawer in first — cash goes in the drawer', true); return false; },
      post: function (path, body) { return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken }, body)) }).then(function (r) { return r.json(); }).then(function (j) { return j && j.pin && j.door1093 ? pinRetry1093(j, path, body) : j; }); },
      onSave: saveAs(function () { return me ? me.id : null; }) }); }
