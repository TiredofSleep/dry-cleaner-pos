/* @print @fact @fold — the staff board: threads, files, pictures and printing (src/app/09-staff-board.js) */
  /* @admin @feedback — who is on this tablet for the board */
  function bdMe(v) { return admEmp(v) || (op ? V2.employees.emp(v.staff, op.empId) : null); }
  /* @admin @feedback — the board's context on this tablet */
  function bdCtx(v) { var me = bdMe(v), book = v.pricebook || {}; return { ws: S.id || '', store: String(store()), all: !!(me && V2.staff.can(me, 'reports', v.staff.rolePerms)), me: me ? String(me.id) : '', arm: bd.arm, now: Date.now(), storeName: storeName,
    stores: Object.keys(book.stores || {}).filter(function (k) { return !(book.stores[k] && book.stores[k].retired); }).map(function (k) { return { id: k, name: (book.stores[k] && book.stores[k].name) || ('Store ' + k) }; }), draft: bd.draft, draftReply: bd.replyText, replyFiles: bd.replyFiles, fold: bd.fold,
    shelfAdmin: !!(me && V2.staff.can(me, 'admin', v.staff.rolePerms)), shelfDraft: sh.draft, shelfArm: sh.arm,
    people: ((v.staff && v.staff.employees) || []).filter(function (e) { return e && e.active !== false && String(e.name || '').trim() && (!me || String(e.id) !== String(me.id)); }).map(function (e) { return { id: String(e.id), name: String(e.name).trim(), note: e.role === 'owner' ? 'owner' : e.role === 'manager' ? 'manager' : '' }; }).sort(function (a, b) { return a.name.localeCompare(b.name); }),
    nameOf: function (id) { var e = V2.employees.emp(v.staff, String(id)); return e ? String(e.name || '').trim() : ''; } }; }
  /* @admin @feedback — what this tablet has read on the board */
  function bdSeen() { try { return JSON.parse(ls('v2.board.seen') || '{}') || {}; } catch (e) { return {}; } }
  /* @admin @feedback — this tablet */
  function bdSaw(t, me) { var s = bdSeen(); s[V2.board.seenKey(t, me)] = Number(t.n) || 1; ls('v2.board.seen', JSON.stringify(s)); }
  /* @admin @employee */
  function bdHereNote(empId, said) { if (empId == null) return; var h = {}, id = String(empId); try { h = JSON.parse(ls('v2.board.here') || '{}') || {}; } catch (e) { h = {}; } var now = Date.now();
    Object.keys(h).forEach(function (k) { if (!(now - Number(h[k]) < 30 * 86400000)) delete h[k]; }); h[id] = now; ls('v2.board.here', JSON.stringify(h));
    try { var tl = {}; try { tl = JSON.parse(ls('v2.board.told') || '{}') || {}; } catch (e) { tl = {}; } var seen = bdSeen();
      var hit = (bdThreads().list || []).filter(function (t) { return V2.board.people(t) && t.status === 'open' && V2.board.newFor(t, seen, id) && (Number(tl[t.id + '|' + id]) || 0) < (Number(t.n) || 1); });
      if (hit.length) { hit.forEach(function (t) { tl[t.id + '|' + id] = Number(t.n) || 1; }); ls('v2.board.told', JSON.stringify(tl)); toast((said ? said + ' · ' : '') + '📨 ' + (hit.length === 1 ? 'A private message is' : hit.length + ' private messages are') + ' waiting for you on the board — open 📨 Messages'); }
    } catch (e) {   } }
  /* @admin @storage @fold */
  function shelfNow() { try { return logFold('shelfLog'); } catch (e) { return { list: [], live: [] }; } }
  /* @admin @fold — the board's threads as this tablet folds them */
  function bdThreads() { try { return logFold('supportLog'); } catch (e) { return { list: [] }; } }
  /* @admin @sync @screen */
  function bdHeld() {
    try { if (!S || !S.refusedOwed) return ''; var why = {}; (S.failures || []).forEach(function (f) { if (f && f.kind === 'hub-refused' && f.id) why[f.id] = String(f.reason || ''); });
      var mine = S.log.outbox(S.epoch).filter(function (e) { return e.station === S.id && /^support\./.test(e.type) && why[e.id]; }); if (!mine.length) return '';
      return '<div class="panel" style="border:2px solid var(--bad,#b5302a);margin-bottom:8px"><b class="bad">⛔ ' + mine.length + ' board post' + (mine.length === 1 ? '' : 's') + ' from this tablet ' + (mine.length === 1 ? 'has' : 'have') + ' not gone in yet</b> — kept on this tablet, offered to the hub again with every sync.<br><span class="muted">The hub said: ' + esc(why[mine[mine.length - 1].id].replace(/^not allowed: /, '')) + '</span></div>';
    } catch (e) { return ''; } }
  var bdPassing = false;
  /* @permission @hub @admin */
  function bdPass(me, what, go, anon) {
    if (!me) { if (anon) { go(); return; } toast('🔒 ' + what + ' is signed with a PIN — open Messages from its tile with your PIN', true); return; }
    if (bdPassing) { toast('📨 A moment — the hub is checking the PIN', true); return; }
    var g = grantsHeld()[String(me.id)], left = g ? Number(g.exp) - Date.now() : -1;
    if (left > 60000) { go(); return; }
    var run = function () { bdPassing = false; go(); };
    var ask = function () { bdPassing = false;
      pinAsk({ title: what + ' — your PIN', sub: 'What you do on the board is signed with a PIN the hub checks (a form on it can carry a Social Security number), and ' + me.name + '\'s was typed here too long ago.', ok: what, gate: 'board pass',
        go: function (emp) { if (String(emp.id) !== String(me.id)) { toast('🔒 That PIN is ' + emp.name + '\'s — this is ' + me.name + '\'s. Nothing was sent.', true); return; }
          var kept = function () { setTimeout(function () { toast('📨 Kept on this tablet — the hub has not checked the PIN yet; it goes in with ' + me.name + '\'s next PIN here', true); }, 0); };
          bdPassing = true; grantNow(emp.id).then(function (g2) { run(); if (!g2) kept(); }, function () { run(); kept(); }); } });
      var pb = document.getElementById('pinbox'); if (pb && pb.parentNode) pb.parentNode.appendChild(pb); };
    if (left > 0) { bdPassing = true; grantAsk({ grant: g }).then(function (g2) { if (g2) run(); else ask(); }, ask); return; }
    ask();
  }
  /* @admin @render — the board's panel on Messages */
  function bdPanel(v) {
    var me0 = bdMe(v), mid = me0 ? String(me0.id) : ''; if (bd.who && bd.who !== mid) { bd.view = null; bd.draft = { to: 'owner', with: [], text: '', files: [] }; bd.replyText = ''; bd.replyFiles = []; bd.arm = null; bd.who = ''; bd.fold = {}; sh.draft = { title: '', file: null, auto: false, sending: '' }; sh.arm = null; sh.gen++; sh.busy = 0; }
    if (mid) bd.who = mid;
    var ctx = bdCtx(v), sv = bdThreads(), t = bd.view && bd.view !== 'new' ? sv.list.filter(function (x) { return x.id === bd.view; })[0] : null; if (t && !V2.board.sees(t, ctx)) t = null;
    if (bd.view === 'new') return '<div class="panel" style="border:2px solid #1f5fa8">' + V2.board.composeHtml(ctx) + '</div>';
    if (t) { bdSaw(t, ctx.me); return '<div class="panel" style="border:2px solid #1f5fa8">' + V2.board.threadHtml(t, ctx) + '</div>'; }
    var th = V2.board.threadsFor(sv, ctx), seenL = bdSeen();
    if (bd.fold.reports == null && th.some(function (x) { return V2.board.report(x) && x.status === 'open' && V2.board.isNew(x, seenL, ctx); })) bd.fold.reports = true;
    bd.view = null; return '<div class="panel" style="border:2px solid #1f5fa8">' + V2.board.listHtml(th, seenL, ctx) + V2.board.shelfHtml(shelfNow().live, ctx) + '</div>';
  }
  /* @admin @render — Home's line when something is new on the board for this tablet */
  function boardFlag(v) { var n = 0, names = [], msgFor = []; try { var sv = bdThreads(), seen = bdSeen(), ctx = bdCtx(v), here = {}; n = V2.board.newCount(sv, seen, ctx); names = V2.board.answersFor(sv, seen, ctx);
      try { here = JSON.parse(ls('v2.board.here') || '{}') || {}; } catch (e) { here = {}; } var nowH = Date.now();
      msgFor = V2.board.messagesFor(sv, seen, Object.keys(here).filter(function (k) { return nowH - Number(here[k]) < 30 * 86400000 && k !== ctx.me; }), ctx.nameOf, (function () { try { return JSON.parse(ls('v2.board.told') || '{}') || {}; } catch (e) { return {}; } })()); } catch (e) { return ''; } if (!n && !names.length && !msgFor.length) return '';
    var said = [n ? n + ' new on the board' : '', names.length ? 'an answer for ' + names.map(V2.board.esc).join(', ') : '', msgFor.length ? 'a message for ' + msgFor.map(V2.board.esc).join(', ') : ''].filter(Boolean).join(' · ');
    return '<div class="panel" role="button" tabindex="0" data-act="bd-home" style="border:2px solid #1f5fa8;background:#e8f0fb;margin-bottom:10px;cursor:pointer"><b style="color:#174a85">📨 ' + said + '</b> <span class="muted">— Messages ▸</span></div>'; }
  /* @store @station — this tablet's store as the hub's file door reads it */
  function bdScope() { if (ls('dcpos-v2-allstores') === '1') return 'all'; var s = ls(KEY.store); return s ? String(s) : undefined; }
  /* @admin @print — a file the hub keeps, as a Blob URL */
  function bdFile(id, then, as) { var me = as || bdMe(views()); grantNow(me && me.id).then(function (g) { var body = { id: id }, sc = bdScope(); if (sc) body.store = sc; if (g) body.grant = g; return hubPost('/v2/file/get', body); }).then(function (r) {
    if (r && r.need === 'pin' && !as) { pinAsk({ title: '📄 Open the file — your PIN', sub: 'A file on a 🆘 ticket, or one sent to another store, opens with a PIN typed now — it may carry a Social Security number.', ok: '📄 Open', gate: 'board file',
      go: function (emp) { bdFile(id, then, emp); } }); return; }
    if (!r || !r.ok) { toast('📄 ' + ((r && r.error) || 'The file could not be read'), true); return; }
    var bin = atob(r.data), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); then(URL.createObjectURL(new Blob([a], { type: r.type })), r.type); }, function () { toast('📄 The hub did not answer — try again', true); }); }
  /* @admin @print — a picture as a page of its own */
  function bdPicPage(url) { return '<!doctype html><title>print</title><style>@page{margin:10mm}html,body{margin:0;height:100%}img{display:block;max-width:100%;max-height:100vh;width:auto;height:auto;margin:0 auto;object-fit:contain}</style><img alt="" src="' + String(url).replace(/"/g, '') + '">'; }
  /* @print — a page printed on this PC's own printer through the browser's print box, from a frame nobody sees */
  function framePrint(src, html, done) { var fr = document.createElement('iframe'); fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
    fr.onload = function () { setTimeout(function () { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { if (src) window.open(src, '_blank'); else { var w = window.open('', '_blank'); if (w) { w.document.write(html); w.document.close(); } } } setTimeout(function () { fr.remove(); if (done) done(); }, 60000); }, 300); };
    if (html != null) fr.srcdoc = html; else fr.src = src;
    document.body.appendChild(fr); }
  /* @admin @print — the file printed on this PC's own printer */
  function bdPrint(id, copies, shelf) { bdFile(id, function (url, type) {
    framePrint(url, /^image\//.test(String(type || '')) ? bdPicPage(url) : null, function () { try { URL.revokeObjectURL(url); } catch (e) {   } });
    toast(shelf ? '🖨 The print box opens — print as many as you need; it stays on 📄 Signs & forms' : '🖨 The print box opens — set Copies to ' + (copies || 1) + ', then ✓ Printed'); }); }
  /* @admin @fact — files chosen in a picker go to the hub */
  function bdAttach(input) { var list = input.id === 'bd-reply-file' ? bd.replyFiles : bd.draft.files, files = Array.prototype.slice.call(input.files || []); input.value = '';
    files.forEach(function (f) { if (f.size > 5 * 1048576) { toast('📄 ' + f.name + ' is over 5 MB — not attached', true); return; } var rd = new FileReader(); bd.busy++;
      rd.onload = function () { hubPost('/v2/file', { data: String(rd.result || ''), name: f.name }).then(function (r) { bd.busy--; if (!r || !r.ok) { toast('📄 ' + f.name + ': ' + ((r && r.error) || 'not kept'), true); render(); return; } list.push({ id: r.id, name: String(f.name || 'file').slice(0, 120), copies: 1 }); render(); }, function () { bd.busy--; toast('📄 ' + f.name + ': the hub did not answer', true); render(); }); };
      rd.onerror = rd.onabort = function () { bd.busy--; toast('📄 ' + f.name + ' could not be read — pick it again', true); render(); };
      rd.readAsDataURL(f); }); }
  /* @admin @fact — the files of a post as its fact carries them */
  function bdFilesOut(list) { return list.map(function (f) { var x = { id: f.id, name: f.name }; if (f.copies > 1) x.copies = Math.min(20, f.copies); return x; }); }
  /* @admin @fact @feedback — the board's buttons */
  function bdAct(act, b) {
    var v = views(), me = bdMe(v), who = (me && me.name) || '', id = b.dataset.id;
    if (act === 'bd-home') { bd.view = null; if (tab === 'admin') openTab('messages'); else window.go('messages'); return; }
    if (act === 'bd-open') { bd.view = id; bd.replyText = ''; bd.replyFiles = []; bd.arm = null; sh.arm = null; bd.who = me ? String(me.id) : ''; render(); return; }
    if (act === 'bd-back') { bd.view = null; bd.replyText = ''; bd.replyFiles = []; bd.arm = null; sh.arm = null; render(); return; }
    if (act === 'bd-new') { bd.view = 'new'; bd.replyText = ''; bd.replyFiles = []; bd.arm = null; sh.arm = null; bd.who = me ? String(me.id) : ''; render(); setTimeout(function () { var x = document.getElementById('bd-text'); if (x) x.focus(); }, 0); return; }
    if (act === 'bd-unattach') { var lst = b.dataset.list === 'bd-reply-file' ? bd.replyFiles : bd.draft.files; lst.splice(Number(b.dataset.i), 1); render(); return; }
    if (act === 'bd-file-open') { bdFile(id, function (url) { if (!window.open(url, '_blank')) toast('📄 This window would not open a new one — use 🖨 Print', true); }); return; }
    if (act === 'bd-shot') { hubPost('/v2/photo/get', { id: id }).then(function (r) { if (!r || !r.ok) { toast('🖼 The screenshot could not be read', true); return; } window.__v1modal('<img alt="screenshot" style="max-width:100%" src="data:' + r.type + ';base64,' + r.data + '">'); }); return; }
    if (act === 'bd-print') { bdPrint(id, Number(b.dataset.copies) || 1); return; }
    if (bd.busy && (act === 'bd-send-new' || act === 'bd-send-reply')) { toast('📎 A file is still going to the hub — a moment', true); return; }
    if (act === 'bd-send-new') { var text = String(bd.draft.text || '').trim(); if (!text) { toast('Write the message first', true); return; }
      if (/^claude/.test(bd.draft.to || '') && bd.draft.files.length) { toast('📎 Claude\'s desks cannot open files yet — send the files to a store, everyone or the owner, or take them off', true); return; }
      var to0 = bd.draft.to || 'owner', staffIds = ((v.staff && v.staff.employees) || []).filter(function (e) { return e && e.active !== false; }).map(function (e) { return String(e.id); });
      var with0 = to0 === 'all' ? [] : (bd.draft.with || []).map(String).filter(function (x, i, a) { return a.indexOf(x) === i && staffIds.indexOf(x) >= 0 && (!me || x !== String(me.id)); }).slice(0, 30);
      if (to0 === 'owner' && with0.length && with0.every(function (x) { var eo = V2.employees.emp(v.staff, x); return !!eo && eo.role === 'owner'; })) with0 = [];
      if (to0 === 'owner' && with0.length && !me) { toast('👥 A private message is signed by name — sign in with your PIN first', true); return; }
      var tid = 'sup' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), p = { id: tid, text: text.slice(0, 2000), to: to0, ws: String(S.id || '').slice(0, 60), by: who.slice(0, 60), store: String(store()).slice(0, 8) };
      if (with0.length) p.with = with0;
      if (bd.draft.files.length) p.files = bdFilesOut(bd.draft.files);
      bdPass(me, '📨 Send', function () { if (rec('support.opened', tid, p, me ? me.id : null)) { bd.draft = { to: 'owner', with: [], text: '', files: [] }; bd.replyText = ''; bd.replyFiles = []; bd.view = tid; toast('📨 Sent'); syncNow(); } render(); }, V2.supportLog.anonOk(p)); return; }
    if (act === 'bd-send-reply') { var rt = String(bd.replyText || '').trim(); if (!rt) { toast('Write the reply first', true); return; }
      var rp = { id: id, replyId: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: rt.slice(0, 2000), ws: String(S.id || '').slice(0, 60), by: who.slice(0, 60), store: String(store()).slice(0, 8) };
      if (bd.replyFiles.length) rp.files = bdFilesOut(bd.replyFiles);
      bdPass(me, '📨 Reply', function () { if (rec('support.replied', id, rp, me ? me.id : null)) { bd.replyText = ''; bd.replyFiles = []; toast('📨 Replied'); syncNow(); } render(); }); return; }
    var t = bdThreads().list.filter(function (x) { return x.id === (b.dataset.thread || id); })[0], ctx = bdCtx(v);
    if (act === 'bd-done') { if (!t || !V2.board.mayClose(t, ctx)) { toast('🔒 Marked done by someone with the reports right' + (V2.board.report(t || {}) ? '' : V2.board.people(t || {}) ? ', or the person who started it' : ', or the tablet that started it'), true); return; }
      if (V2.board.unprinted(t) && (!b.dataset.sure || bd.arm !== t.id + '|' + t.n)) { bd.arm = t.id + '|' + t.n; render(); return; }    
      bdPass(me, '✓ Mark done', function () { bd.arm = null; if (rec('support.resolved', id, { id: id, by: who.slice(0, 60) }, me ? me.id : null)) { toast('✓ Done — its files leave the hub'); syncNow(); } render(); }); return; }
    if (act === 'bd-printed') { if (!t || !V2.board.mayPrint(t, ctx)) { toast('🔒 Marked printed where it was sent', true); return; }
      bdPass(me, '✓ Printed', function () { if (rec('support.printed', t.id, { id: t.id, fileId: id, by: who.slice(0, 60), ws: String(S.id || '').slice(0, 60), store: String(store()).slice(0, 8) }, me ? me.id : null)) { toast('✓ Printed — the file leaves the hub'); syncNow(); } render(); }); return; }
  }
  /* @admin @fact */
  function shAttach(input) { var f = (input.files || [])[0], gen = sh.gen; input.value = ''; if (!f) return;
    if (f.size > 5 * 1048576) { toast('📄 ' + f.name + ' is over 5 MB — not kept', true); return; }
    var pk = ++sh.pick, rd = new FileReader(); sh.busy++; sh.draft.file = null; sh.draft.sending = String(f.name || 'file').slice(0, 120); render();
    var settle = function () { if (gen !== sh.gen) return false; sh.busy = Math.max(0, sh.busy - 1); if (pk !== sh.pick) return false; sh.draft.sending = ''; return true; };
    rd.onload = function () { hubPost('/v2/file', { data: String(rd.result || ''), name: f.name, shelf: true }).then(function (r) { if (!settle()) return;
        if (!r || !r.ok) { toast('📄 ' + f.name + ': ' + ((r && r.error) || 'not kept'), true); render(); return; }
        sh.draft.file = { id: r.id, name: String(f.name || 'file').slice(0, 120) }; if (!String(sh.draft.title || '').trim() || sh.draft.auto) { sh.draft.title = String(f.name || '').replace(/\.[a-z0-9]{2,4}$/i, '').slice(0, 80); sh.draft.auto = true; } render(); },
      function () { if (!settle()) return; toast('📄 ' + f.name + ': the hub did not answer', true); render(); }); };
    rd.onerror = rd.onabort = function () { if (!settle()) return; toast('📄 ' + f.name + ' could not be read — pick it again', true); render(); };
    rd.readAsDataURL(f); }
  /* @store @print */
  function holStores(v) { var st = (v.pricebook && v.pricebook.stores) || {}, ph = V2.ccofslip.kit({ S: function () { return { stores: st }; } }).storePhone;
    return Object.keys(st).filter(function (k) { return st[k] && !st[k].retired && (st[k].parentStore == null || !V2.stores.isRoute(k, st[k].name)  ); }).sort(function (a, b) { return Number(a) - Number(b); }).map(function (k) { return { id: String(k), name: String(st[k].name || ('Store ' + k)), phone: ph(Number(k)) }; }); }
  /* @store @print */
  function holFill(v, h) { var pd = V2.promisedate.kitFor({ pricebook: v.pricebook });
    h.run = pd.closedRun(Number(h.store)); if (!h.picked) { h.close = h.run ? h.run.first : ''; h.back = h.run ? h.run.back : ''; }
    if (!h.lineTyped) h.line = V2.board.holGreeting(V2.board.holCheck(h.close, h.back) ? [] : pd.holidaysIn(h.close, h.back, Number(h.store))); }
  /* @store @print */
  function holStart(v) { var l = holStores(v), mine = String(store()), bk = (v.pricebook && v.pricebook.stores) || {}; if (bk[mine] && bk[mine].parentStore != null && V2.stores.isRoute(mine, bk[mine].name)) mine = String(bk[mine].parentStore);
    var h = { store: l.some(function (s) { return s.id === mine; }) ? mine : (l[0] ? l[0].id : ''), close: '', back: '', line: '', run: null, picked: false, lineTyped: false }; holFill(v, h); return h; }
  /* @render */
  function holCtx(v) { var h = sh.hol || {}; return { close: h.close, back: h.back, store: h.store, stores: holStores(v), line: h.line, run: h.run, picked: h.picked }; }
  /* @input @print */
  function holChange(t) { var h = sh.hol; if (!h || !t) return; var v = views();
    if (t.id === 'sh-hol-line') { h.line = String(t.value || '').slice(0, 80); h.lineTyped = true; }
    else if (t.id === 'sh-hol-close' || t.id === 'sh-hol-back') { h[t.id === 'sh-hol-close' ? 'close' : 'back'] = String(t.value || ''); h.picked = true; holFill(v, h); }
    else if (t.id === 'sh-hol-store') { h.store = String(t.value || ''); holFill(v, h); }
    else return;
    holSaid(v); }
  /* @render @input */
  function holSaid(v) { var h = sh.hol; if (!h) return; var set = function (id, val) { var el = document.getElementById(id); if (el && String(el.value) !== String(val)) el.value = val; };
    set('sh-hol-close', h.close); set('sh-hol-back', h.back); set('sh-hol-line', h.line);
    var said = document.getElementById('sh-hol-said'); if (said) said.innerHTML = V2.board.holSaidHtml(holCtx(v)); }
  /* @print */
  function holPrint(v) { var h = sh.hol; if (!h) return; var rd = function (k) { var el = document.getElementById('sh-hol-' + k); return el && el.value != null ? String(el.value) : String(h[k] == null ? '' : h[k]); };
    var close = rd('close'), back = rd('back'), sid = rd('store'), line = rd('line'), why = V2.board.holCheck(close, back);
    if (why) { toast('🎄 ' + why + ' — nothing was printed', true); return; }
    var st = holStores(v).filter(function (s) { return s.id === sid; })[0]; if (!st) { toast('🎄 Pick the store — nothing was printed', true); return; }
    framePrint(null, V2.board.holPageHtml({ close: close, back: back, line: line, storeName: st.name, phone: st.phone }));
    toast('🖨 The print box opens — the sign for ' + st.name + ', one letter page; print as many as you need'); }
