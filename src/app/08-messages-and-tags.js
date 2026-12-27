/* @sms @customer @screen — customer texts in and out, the text log, heat-seal tags, and texts that wait (src/app/08-messages-and-tags.js) */
  /* @sms @render @screen — the Messages screen */
  function renderMessages() {
    if (mlView) { renderMsgLogView(); return; }
    var v = views(), ib = logFold('inbox'), mk = V2.messagesKit.kitFor(v.orders), me = op ? V2.employees.emp(v.staff, op.empId) : null, owner = !!(me && me.role === 'owner');
    var cOf = function (ph) { return V2.messagesKit.custByPhone10(v.customers, ph); }, when = function (t) { return esc(new Date(t || 0).toLocaleString([], { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })); };
    var h = '<div class="card v1rep"><h2>📨 Messages</h2>';
    if (me && (V2.staff.can(me, 'reports', v.staff.rolePerms) || V2.staff.can(me, 'customers', v.staff.rolePerms))) h += '<div class="row" style="justify-content:flex-end;margin-bottom:6px"><button class="back" onclick="go(\'msglog\')">💬 Full message log (sent + received)</button></div>';
    h += V2.emphub.kitFor(v.staff, v.clock, logFold('punches'), logFold('timeoff'), { can: function () { return true; } }).timeOffQueueHTML();
    var failed = tfKit().failedRows();
    if (failed.length) h += '<div class="panel" style="border:2px solid var(--bad)"><div class="row between"><b style="color:var(--bad)">📪 ' + failed.length + ' text' + (failed.length === 1 ? '' : 's') + ' never reached the customer</b><button class="back" data-act="ms-failseen" data-id="">✓ Mark all seen</button></div>' +
      '<p class="muted" style="margin:4px 0 8px">They were not told. Call them, or try another number on their card.</p>' +
      failed.map(function (m) { var c = m.cid ? v.customers.filter(function (x) { return x.id === m.cid; })[0] : cOf(m.to), body = String(m.body || '');
        return '<div class="list-item"><div style="flex:1"><b>' + esc(c ? custName(c) : fmtPh(m.to)) + '</b> <span class="muted">' + esc(fmtPh(m.to)) + '</span><div style="font-size:13px">' + esc(body.slice(0, 90)) + (body.length > 90 ? '…' : '') + '</div><div style="font-size:12px;color:var(--bad)">⚠ ' + esc(m.err || m.status || 'failed') + ' · ' + when(m.ts) + '</div></div>' +
          '<div>' + (c ? '<button class="back" data-act="ms-cust" data-id="' + esc(c.id) + '">Open</button> ' : '') + '<button class="back" data-act="ms-failseen" data-id="' + esc(m.id) + '" data-src="' + esc(m.src) + '">✓ Seen</button></div></div>'; }).join('') + '</div>';
    var msgs = ib.open('message').slice().reverse(), row = function (m) { var c = m.custId ? v.customers.filter(function (x) { return x.id === m.custId; })[0] : cOf(m.from);
      return '<div class="list-item"' + (c && !m.internal ? ' data-act="ml-open" data-id="' + esc(c.id) + '" title="Open the whole conversation" style="align-items:flex-start;cursor:pointer"' : ' style="align-items:flex-start"') + '><div><b>' + (m.internal ? '📞 ' : '💬 ') + esc(c ? custName(c) : (m.from || 'unknown number')) + '</b> <span class="muted">' + esc(m.from || '') + ' · ' + when(m.ts) + '</span><br>' + esc(m.body) + (m.order ? ' <span class="muted">· ' + esc(m.order) + '</span>' : '') + '</div><div style="white-space:nowrap">' +
        (c ? '<button class="back" data-act="ms-cust" data-id="' + esc(c.id) + '">Open ▸</button> ' : '') + (m.internal ? (m.from ? '<a class="btn green" href="tel:' + esc(m.from) + '" style="text-decoration:none">📞 Call ' + esc(fmtPh(m.from)) + '</a> ' : '<span class="muted">No phone number on file</span> ') + '<span class="muted" style="font-size:11px">no textable number — give them a call, then ✓ Done</span> ' : '<button class="back" data-act="ms-reply" data-id="' + esc(m.id) + '">Reply</button> ') + '<button class="btn" data-act="ms-done" data-kind="message" data-id="' + esc(m.id) + '">✓ Done</button></div></div>'; };
    var pos = [], neg = [], unk = [], other = [];
    msgs.forEach(function (m) { var c = cOf(m.from); if (m.internal || !(c && String(c.route || '').trim())) { other.push(m); return; } if (mk.routeYesPositive(m.body)) pos.push(m); else if (mk.routeNoNegative(m.body)) neg.push(m); else unk.push(m); });
    h += '<div class="panel"><div style="font-weight:700;margin-bottom:4px">💬 Customer messages</div>' + (msgs.length ? '' : '<p class="muted">📭 No new messages from customers.</p>');
    if (pos.length + neg.length + unk.length) h += '<div style="font-weight:700;margin:6px 0">🚚 Route replies (' + (pos.length + neg.length + unk.length) + ')</div>' +
      [['✅ Yes', pos], ['❌ No', neg], ['❓ A person answers', unk]].map(function (g) { return g[1].length ? '<div class="panel"><b>' + g[0] + ' (' + g[1].length + ')</b>' + g[1].map(row).join('') + '</div>' : ''; }).join('');
    h += other.map(row).join('') + '</div>';
    h += bdHeld() + bdPanel(v);
    var autoAdds = v.customers.filter(function (c2) { if (c2.retired || !((+c2.routeYesAt || 0) > 0) || !c2.needsPickup || (+c2.routeYesReviewed || 0) === (+c2.routeYesAt || 0)) return false;
      return !msgs.some(function (m) { if (m.internal) return false; var mc = cOf(m.from); return mc && mc.id === c2.id; }); }).sort(function (a, b) { return (+b.routeYesAt || 0) - (+a.routeYesAt || 0); });
    if (autoAdds.length) h += '<div class="panel" style="border-left:4px solid var(--good)"><div class="row between" style="margin-bottom:4px"><div style="font-weight:800">🚐 ' + esc(V2.stores.name(V2.stores.routeStoreId)) + ' — auto-added to the route (' + autoAdds.length + ')</div><button class="go" data-act="ms-yesall">✓ Confirm all</button></div>' +
      '<p class="help" style="margin:0 0 8px">These replied <b>YES</b> to the reminder and are on the manifest automatically. Confirm each as you check it — this only clears the line, the pickup stays.</p>' +
      autoAdds.map(function (c2) { var pd = String(c2.pickupDate || ''); return '<div class="list-item"><div style="flex:1"><b>' + esc(custName(c2)) + '</b> <span class="muted" style="font-size:12px">replied YES · pickup ' + esc(pd ? pd.slice(5, 7) + '-' + pd.slice(8) + '-' + pd.slice(0, 4) : '') + '</span></div><button class="back" data-act="ms-yesok" data-id="' + esc(c2.id) + '">✓ Confirm</button></div>'; }).join('') + '</div>';
    h += bcKit(v, me).msgTextCustomerHtml();
    var reqs = ib.open('request').slice().reverse();
    h += '<div class="panel"><p class="help" style="margin:0 0 6px">Online <b>pickup requests</b> from the website land here. Add one to a route stop anytime, or dismiss it.</p>' + (reqs.length ? reqs.map(function (p) {
      return '<div class="list-item" style="align-items:flex-start"><div><div style="font-weight:700">📥 Pickup request <span class="muted" style="font-weight:400;font-size:11px">' + when(p.ts) + '</span></div><div><b>' + esc(p.name) + '</b> <span class="muted">' + esc(p.phone) + '</span></div>' + (p.address ? '<div class="muted">📍 ' + esc(p.address) + '</div>' : '') + (p.day ? '<div class="muted">📅 ' + esc(p.day) + '</div>' : '') + (p.notes ? '<div class="muted">📝 ' + esc(p.notes) + '</div>' : '') +
        '</div><div style="white-space:nowrap"><button class="btn green" data-act="ms-accept" data-id="' + esc(p.id) + '">＋ Route stop</button> <button class="back" data-act="ms-done" data-kind="request" data-id="' + esc(p.id) + '">Dismiss</button></div></div>'; }).join('') : '<p class="muted">📭 No new messages.</p>') + '</div>';
    var fbs = ib.open('feedback').slice().reverse();
    if (fbs.length) h += '<div class="panel"><div style="font-weight:700;margin-bottom:4px">⭐ Reviews (' + fbs.length + ')</div>' + fbs.map(function (fb) { var c = cOf(fb.phone), recent = c && c.feedbackRewardedAt && (Date.now() - c.feedbackRewardedAt < 90 * 86400000);
      return '<div class="list-item"><div><b>' + esc(fb.name) + '</b> <span style="color:#e6a92e">' + '★'.repeat(fb.stars) + '</span><span class="muted">' + '☆'.repeat(5 - fb.stars) + ' ' + esc(fb.phone) + '</span>' + (fb.comment ? '<br>“' + esc(fb.comment) + '”' : '') + '<br><span class="muted" style="font-size:11px">' + when(fb.ts) + ' · ' + (c ? 'matched: ' + esc(custName(c)) + (recent ? ' — already rewarded recently' : '') : '<i>not in system yet</i>') + '</span></div>' +
        '<div style="white-space:nowrap">' + (owner ? '<button class="btn green" data-act="ms-credit" data-id="' + esc(fb.id) + '">$' + V2.shopform.reviewCents(v.pricebook) / 100 + ' credit</button> ' : '') + '<button class="back" data-act="ms-done" data-kind="feedback" data-id="' + esc(fb.id) + '">Close</button></div></div>'; }).join('') + '</div>';
    var iss = mk.allOpenIssues();
    h += '<div class="panel"><div style="font-weight:700;margin-bottom:4px">⚠️ Flagged pieces</div>' + (iss.length ? iss.map(function (x) { var c = v.customers.filter(function (y) { return y.id === x.o.customerId; })[0];
      return '<div class="list-item"><div><b>' + esc(x.o.number) + '</b> · ' + esc(c ? custName(c) : '') + ' · piece ' + (x.i + 1) + ' ' + esc(x.l.desc || '') + '<br><span style="color:var(--bad)">⚠️ ' + esc(x.issue.note || '') + '</span></div><button class="back" data-act="ms-order" data-id="' + esc(x.o.id) + '">Open ▸</button></div>'; }).join('') : '<p class="muted">✓ No pieces flagged.</p>') + '</div>';
    if (me && V2.staff.can(me, 'customers', v.staff.rolePerms)) h += '<div class="panel"><div id="bcPanel">' + bcKit(v, me).bcPanelInner() + '</div></div>';
    main(h + '</div>');
  }
  var mlView = null, mlShown = null;
  /* @sms @log — the message-log kit */
  function mlKit(v, me) { return V2.msglog.kitFor(v, { cid: mlView && mlView.cid, events: function () { return S.log.all(); }, window: window, document: document, toast: function (m) { toast(m, /^(⚠|No |Type )/.test(m)); }, go: window.go,
    backBar: function (t) { return '<div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">' + t + '</h2><button class="back" onclick="go(\'messages\')">← Messages</button></div>'; },
    smsSend: function (to, body, kind, cid) { stationSend(to, body, kind, cid); } }); }
  /* @sms @render — draws the message log */
  function renderMsgLogView() {
    var v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null, key = String(mlView.cid || '') + '|' + !!window.__mlAll_full;
    if (mlShown === key && document.getElementById('mlList')) { mlKit(v, me).loadMsgLog(); return; }
    mlShown = key; window.__mlQ = '';
    var m = document.getElementById('main'); m.innerHTML = '<div class="card v1rep">' + mlKit(v, me).renderMsgLog() + '</div>';
  }
  ['mlSendNow', 'mlFilter', 'mlToggleFull'].forEach(function (fn) { window[fn] = function () { var v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null; if (fn === 'mlToggleFull') mlShown = null; return mlKit(v, me)[fn].apply(null, arguments); }; });
  /* @sms @price @report @hub — Reports' Run reminders */
  window.runReminders = function () { var v = views(), me = admEmp(v); if (!admCan(v, 'reports')) { toast('🔒 Run reminders needs the reports right', true); return; }
    var by = me ? me.id : '', asked = false; syncNow();
    return hubPost('/v2/reminders/run', { actor: by, look: true }).then(function (x) {
      if (!x || !x.ok) { toast((x && x.refused) || 'The hub said no. Nothing was sent.', true); return; } var n = x.texts, m = x.fees;
      if (!x.marked) { toast('📦 No reminder is due' + (x.waiting ? ' (' + x.waiting + ' customer' + (x.waiting === 1 ? ' was' : 's were') + ' told of their clothes in the last 3 days)' : '')); return; }
      if (!confirm('Send ' + n + ' reminder text' + (n === 1 ? '' : 's') + ' and add ' + m + ' storage fee' + (m === 1 ? '' : 's') + ' now?')) return; asked = true;
      return hubPost('/v2/reminders/run', { actor: by }).then(function (r) { if (!r || !r.ok) { toast((r && r.refused) || 'The hub said no. Nothing was sent.', true); return; }
        toast(r.problems.length ? '⚠ ' + r.problems.join(' · ') : '📲 ' + r.said, !!r.problems.length); render(); syncNow(); });
    }).catch(function () { toast(asked ? '⚠ The hub\'s answer did not arrive. Activity says if they went (Uncollected reminders). Pressing it again never texts anyone twice.' : '⚠ The hub cannot be reached, so nothing was sent and no storage fee was added. The hub sends the reminders by itself each morning.', true); }); };
  var admHslQ = '', hslPend = null;
  /* @garment @admin — the HSL Manager kit */
  function hslKit(v, who) { var me = who || admEmp(v);
    return V2.hslmgr.kitFor(v, { events: function () { return S.log.all(); }, hslq: admHslQ, window: window, document: document, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); },
      toast: function (m) { toast(m, /^⚠/.test(m)); }, go: window.go, customerCard: window.customerCard, detailLine: function (oid) { var pd = hslPend; hslPend = null; if (det && det.orderId === oid && det.draft && pd && /^[12][0-9]{7}$/.test(pd.new)) det.draft.lines.forEach(function (l) { if (String(l.hsl || '').trim() === pd.old) l.hsl = pd.new; }); render(); },
      denyMsg: function () { toast('🔒 Not allowed — ask a manager', true); }, empName: function () { return me ? me.name : ''; }, wsName: function () { return S.id; },
      done: function (facts) { for (var i = 0; i < facts.length; i++) { if (!rec(facts[i].type, facts[i].key, facts[i].payload, me ? me.id : null)) { render(); return; } } syncNow(); } }); }
  ['hslMgrFind', 'hslRetagAsk', 'hslRetagDo', 'hslReassignAsk', 'hslReassignSearch', 'hslReassignDo'].forEach(function (fn) { window[fn] = function () { var v = views(), fromDet = !!(window.__hslRetagBack && det && det.mode === 'piece');
    if (!fromDet && !admCan(v, 'reports')) { toast('🔒 The HSL Manager needs the reports right', true); return; }
    if (fn === 'hslRetagDo') { var nb = document.getElementById('hslNew'); hslPend = { old: String(arguments[0] || ''), new: String(nb ? nb.value : '').trim() }; }
    return hslKit(v, fromDet ? (op ? V2.employees.emp(v.staff, op.empId) : null) : null)[fn].apply(null, arguments); }; });
  /* @sms @customer — the failed-text kit */
  function tfKit(sayOnly) { return V2.textfollow.kitFor({ customers: function () { return logFold('customers').customers; }, texts: function () { return logFold('textLog'); }, inbox: function () { return logFold('inbox'); },
    record: sayOnly ? null : function (t, k, p) { rec(t, k, p); }, toast: function (m) { toast(m, /^⚠/.test(m)); }, setTimeout: function (f, ms) { return setTimeout(f, ms); }, apiBase: location.origin,
    fetch: function (u) { return fetch(u, { headers: { 'x-dcpos-token': (S && S.accessToken) || '' } }); },
    empName: function () { var v = views(), e = op ? V2.employees.emp(v.staff, op.empId) : null; return e ? e.name : ''; }, wsName: function () { return S ? S.id : ''; } }); }
  /* @sms — hands the hub's answer on a sent text to the follow-up */
  function tfAfter(j, d, kind, custId) { try { if (j && j.combined && j.heldId) heldWatch(String(j.heldId), d, kind, custId, Date.now() + (+j.waitMs || 120000) + 180000); else tfKit().followUp(j, d, kind, custId); } catch (e) {} }
  /* @sms @rack */
  function heldWatch(hid, d, kind, custId, until) {
    var r = null; try { r = logFold('textLog').released.get(hid) || null; } catch (e) {}
    if (!r) { if (Date.now() < until) setTimeout(function () { heldWatch(hid, d, kind, custId, until); }, 5000); return; }
    if (r.status === 'replaced' || r.status === 'withdrawn' || r.status === 'stale') return;
    var j = r.status === 'sent' ? { ok: true, sid: r.sid } : /^blocked-/.test(r.status) ? { ok: false, blocked: r.status.slice(8), error: r.error || '' } : { ok: false, error: r.error || 'failed' };
    try { tfKit(true).followUp(j, d, kind, custId); } catch (e) {}
  }
  var tfAutoAt = 0;
  /* @sms @sync */
  function tfAuto() { if (!S || S.readOnly || !S.accessToken || Date.now() - tfAutoAt < 25000) return; tfAutoAt = Date.now(); if (tfKit().autoHandle()) syncRepaint(); }
  /* @sms @switch */
  function stationSend(to, body, kind, cid) { textOut(kind || 'manual', cid || null, { sent: true, to: String(to).replace(/[^0-9]/g, '').slice(-10), body: String(body).slice(0, 1000) }, [], function (st, why) { toast(st === 'sent' ? '📲 Text sent' : st === 'queued' ? '🌙 Quiet hours — it goes after 8 AM' : st === 'waiting' ? TEXT_WAIT_WORDS : st === 'off' ? 'Not sent — texting is switched off on the hub. Ask the owner to turn it back on.' : 'Not sent: ' + (why || st), !(st === 'sent' || st === 'queued' || st === 'waiting')); }); }
  /* @sms @customer — the group-text kit */
  function bcKit(v, me) { return V2.broadcast.kitFor(Object.assign({}, v, { lastBroadcast: logFold('textLog').lastBroadcast }), { window: window, document: document, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m, /^⚠/.test(m)); },
    empName: function () { return (me && me.name) || ''; }, go: function () { renderMessages(); }, fmtPhone: fmtPh, customerCard: window.customerCard,
    custListLabel: function (c) { var c2 = v.customers.filter(function (x) { return x.id === c.id; })[0]; return c2 ? custName(c2) : ((c.first || '') + ' ' + (c.last || '')).trim(); },
    askText: function (o, cb) { askBox({ title: o.title, label: o.label, ok: o.ok || 'OK' }, cb); },
    smsSend: function (to, body, kind, cid) { stationSend(to, body, kind, cid); },
    post: function (path, body) { return grantNow(me && me.id).then(function (g) { return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken }, body, g ? { grant: g } : {})) }); }).then(function (r) { return r.json(); }); },
    onSave: saveAs(function () { return me ? me.id : null; }) }); }
  /* @sms @customer — Messages' text-a-customer box */
  window.msgCustSearch = function (q) { var v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null; return bcKit(v, me).msgCustSearch(q); };
  /* @sms @customer — opens the box to text one chosen customer */
  window.custTextCompose = function (cid) { var v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null; return bcKit(v, me).custTextCompose(cid); };
  ['bcSet', 'bcReview', 'bcRefresh'].forEach(function (fn) { window[fn] = function () { var v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null; if (!me || !V2.staff.can(me, 'customers', v.staff.rolePerms)) { toast('🔒 Group texts need the customers right', true); return; } var k = bcKit(v, me); return k[fn].apply(null, arguments); }; });
  /* @sms @permission */
  window.bcDoSend = function () { var v = views(), me = op ? V2.employees.emp(v.staff, op.empId) : null; if (!me || !V2.staff.can(me, 'customers', v.staff.rolePerms)) { toast('🔒 Group texts need the customers right', true); return; }
    var n = (window.__bcNums || []).length;
    pinAsk({ title: '📣 Send the group text', sub: n + ' customer' + (n === 1 ? '' : 's') + ' — a manager\'s PIN sends it. It can\'t be undone once sent.', ok: '📣 Send now', need: 'customers', gate: 'group text', go: function (emp, v2) { bcKit(v2 || views(), emp).bcDoSend(); } }); };
  var bd = { view: null, draft: { to: 'owner', with: [], text: '', files: [] }, replyText: '', replyFiles: [], busy: 0, who: '', arm: null, fold: {} };
  var sh = { draft: { title: '', file: null, auto: false, sending: '' }, busy: 0, arm: null, gen: 0, pick: 0, hol: null };
