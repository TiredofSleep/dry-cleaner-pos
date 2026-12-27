/* @pickup @money @card — pickup: which pieces, account customers, the payment plan and payment links (src/app/13-pickup-pieces.js) */
  /* @pickup @assemble @garment — where ONE piece of an order still with us is now */
  function pkPieceWhere(o, l) {
    if (o.status === 'ready') return { ok: true, w: '✅ on the rack' + (o.where ? ' · 📍 ' + o.where : '') };
    if (o.where === '🧵 Out to Alterations') return { ok: false, w: '🧵 out to alterations' };
    if (o.status === 'assembled') return { ok: true, w: '🎒 bagged at assembly ✓' };
    if (l.lineId && (o.scanned || []).indexOf(l.lineId) >= 0) return { ok: true, w: '📦 at assembly ✓' + (o.bay ? ' · bay ' + o.bay : '') };
    if (l.happyBag && o.bay) return { ok: true, w: '🛍 at assembly ✓ (Happy Bag, no scan)' + ' · bay ' + o.bay };
    if (o.bay) return { ok: false, w: '⏳ not in the bay yet — bay ' + o.bay + ' has the others' };
    if (o.status === 'inprocess') return { ok: false, w: '🧺 in cleaning / pressing' };
    if (o.status === 'detailed') return { ok: false, w: '🧺 detailed — in cleaning' };
    if (o.status === 'received') return { ok: false, w: '📥 taken in — waiting for Detail' };
    return { ok: false, w: statusWord(o) };
  }
  /* @pickup @assemble @render */
  function pkStillItemsHtml(list, key) {
    var dk = key || 'stillitems', open = !!(window.__disc && window.__disc[dk]), os = list.slice().sort(function (a, b) { return String(a.promise || '').localeCompare(String(b.promise || '')); });
    var at = 0;
    os.forEach(function (o) { (o.lines || []).forEach(function (l) { if (pkPieceWhere(o, l).ok) at++; }); });
    var h = '<div class="pk-stillitems"><div class="pk-stillitems-h" role="button" data-act="pk-stillitems" data-k="' + esc(dk) + '">' + (open ? '▾' : '▸') + ' Items <span class="muted">(' + esc(pkPcs(os)) + (at ? ' · ' + at + ' ready at assembly' : '') + ' — tap to ' + (open ? 'hide' : 'see each one') + ')</span></div>';
    if (!open) return h + '</div>';
    h += '<div class="pk-scroll"><table class="pk-grid"><tr><th>Order</th><th>Piece</th><th>Tag</th><th>Where it is</th></tr>';
    os.forEach(function (o) {
      if (!(o.lines || []).length) { h += '<tr><td>' + pkOrdLink(o) + '</td><td colspan="2" class="muted">' + (o.kind === 'washfold' ? esc(V2.pricing.wfQty(o)) + ' — not weighed yet' : pkPcs(o) + ' piece' + (pkPcs(o) !== 1 ? 's' : '') + ' — not detailed yet') + '</td><td>' + esc(pkWhere(o)) + '</td></tr>'; return; }
      o.lines.forEach(function (l, i) { var w = pkPieceWhere(o, l);
        h += '<tr><td>' + (i === 0 ? pkOrdLink(o) : '') + '</td><td class="clickable" data-act="item-card" data-id="' + esc(o.id) + '" data-i="' + i + '" title="Tap for this garment’s card">' + esc(l.desc || 'Piece ' + (i + 1)) + (l.brand ? ' <span class="muted">· ' + esc(l.brand) + '</span>' : '') + '</td><td class="num">' + (l.hsl ? '🏷️ ' + esc(l.hsl) : '<span class="muted">—</span>') + '</td><td class="' + (w.ok ? 'pk-si-ok' : 'pk-si-no') + '">' + esc(w.w) + '</td></tr>'; }); });
    return h + '</table></div></div>';
  }
  var pkArW = { __arcSel: {} };
  /* @pickup @ar — this visit's ticks on the account invoices */
  function pkArSelMap(cid) { var p = pkFor(cid); return p.ar || (p.ar = {}); }
  /* @pickup @ar @money — the A/R kit reading the pickup's ticks */
  function pkArKit(v, cid) { pkArW.__arcSel = pkArSelMap(cid); return V2.ar.kitFor(v.pricebook, v.orders, v.customers, v.money, logFold('till'), logFold('collections'), { window: pkArW }); }
  /* @pickup @ar @money — the customer's account invoices as the pickup sells them */
  function pkArSel(c, v) {
    var k = pkArKit(v, c.id), kc = k.custById[c.id]; if (!kc) return null;
    var pay = k.billCust(kc); if (pay && pay.id !== kc.id) return { k: k, kc: kc, payer: pay, S1: null, cents: 0 };
    if (!k.custOnAccount(kc)) { var lk = pkArSelMap(c.id); Object.keys(lk).forEach(function (x) { delete lk[x]; }); }
    if (k.custOnAccount(kc)) { var am = pkArSelMap(c.id); if (!am.seeded) { Object.defineProperty(am, 'seeded', { value: true }); k.arcSeedStmtDefault(kc); } }
    var S1 = k.arCollectSel(c.id); return { k: k, kc: kc, payer: null, S1: S1, cents: Math.round(S1.total * 100) };
  }
  /* @pickup @ar @render — the pickup's 🧾 ON THEIR ACCOUNT group */
  function pkArGroupHtml(c, v, A) {
    if (!A) return '';
    if (A.payer) { var pb = Number(A.payer.balance) || 0; return pb > 0.005 ? '<div class="pk-note">🧾 Their account invoices are billed to <b>' + esc(A.payer.business || ((A.payer.first || '') + ' ' + (A.payer.last || '')).trim()) + '</b> (owes ' + money(Math.round(pb * 100)) + ') — collect those on that account. Their own clothes can be paid here, or posted there.</div>' : ''; }
    var S1 = A.S1; if (!S1 || (!S1.rows.length && S1.otherAll <= 0.005)) return '';
    var sel = pkArSelMap(c.id), ids = S1.rows.map(function (r) { return r.o.id; }).concat(S1.otherAll > 0.005 ? ['__other'] : []), allOn = ids.every(function (id) { return sel[id] !== false; });
    var onAcct = A.k.custOnAccount(A.kc), owe = S1.rows.reduce(function (s, r) { return s + r.open; }, 0) + S1.otherAll;
    var h = '<div class="pk-ar"><div class="pk-ar-h"><span>🧾 ON THEIR ACCOUNT — PICKED UP, ' + (onAcct ? 'MOVED TO ACCOUNT' : 'NOT PAID') + ' <span class="muted">(' + S1.rows.length + ' invoice' + (S1.rows.length !== 1 ? 's' : '') + (S1.otherAll > 0.005 ? ' + older balance' : '') + ' · balance ' + money(Math.round(S1.balance * 100)) + ')</span></span>' + (onAcct ? '<button class="plain" data-act="pk-argrp" data-key="all">' + (allOn ? '☐ Uncheck all' : '✓ Check all') + '</button>' : '<span class="muted" style="font-weight:400">paid with the clothes</span>') + '</div>';
    var g = A.k.arcStmtGroups(A.kc), gOn = function (gids) { return gids.length > 0 && gids.every(function (id) { return sel[id] !== false; }); };
    if (g.stmts.length) {
      g.stmts.forEach(function (s) { var r = s.rec, on = gOn(s.ids); h += '<div class="pk-line pk-ar-grp" data-act="pk-argrp" data-key="' + esc(s.key) + '" style="cursor:pointer"><span><b>' + (on ? '☑' : '☐') + ' 📄 Statement' + (r.label ? ' — ' + esc(r.label) : '') + '</b> <span class="muted">sent ' + owedDay(r.at) + ' · billed ' + money(Math.round((r.amt || 0) * 100)) + ' · ' + s.ids.length + ' invoice' + (s.ids.length === 1 ? '' : 's') + ' still open</span></span></div>'; });
      if (g.current.length) h += '<div class="pk-line pk-ar-grp" data-act="pk-argrp" data-key="cur" style="cursor:pointer"><span><b>' + (gOn(g.current) ? '☑' : '☐') + ' Current — not on a statement yet</b> <span class="muted">' + g.current.length + ' invoice' + (g.current.length === 1 ? '' : 's') + '</span></span></div>';
    }
    if (S1.covered > 0.005) h += '<div class="pk-warn">⚠ ' + money(Math.round(S1.covered * 100)) + ' of these invoices is <b>already covered by payments on file</b> — only the true balance, <b>' + money(Math.round(S1.balance * 100)) + '</b>, can be collected.</div>';
    if (S1.held > 0.005) h += '<div class="pk-warn">⚠ ' + money(Math.round(S1.held * 100)) + ' of the balance is <b>HELD</b> — a card charge with no confirmed answer (its ⚠ record on the chase list). It is not collected here until it is looked up.</div>';
    S1.rows.forEach(function (r) { var on = r.sel, amt = !on ? money(Math.round(r.open * 100)) : (r.take <= 0.005 ? '<span class="muted">covered ✓</span>' : (r.take < r.open - 0.005 ? money(Math.round(r.take * 100)) + ' <span class="muted">of ' + money(Math.round(r.open * 100)) + '</span>' : money(Math.round(r.take * 100))));
      h += '<div class="pk-line"' + (onAcct ? ' data-act="pk-ar" data-id="' + esc(r.o.id) + '" role="button" tabindex="0" style="cursor:pointer' : ' style="') + (on && r.take > 0.005 ? '' : ';opacity:.5') + '"><span><b>' + (on ? '☑' : '☐') + ' <span class="num">' + esc(r.o.number) + '</span></b> <span class="pill pickedup">picked up · ' + (onAcct ? 'moved to account' : 'not paid') + '</span> <span class="muted">' + (r.o.kind === 'washfold' ? esc(V2.pricing.wfQty(r.o, 'pc')) : (((r.o.lines || []).length || r.o.pieceCount || 0) + ' pc')) + owedWhen(v, r.o) + (r.offBal ? ' · on the chase list' : '') + '</span></span><b class="num">' + amt + '</b></div>'; });
    if (S1.otherAll > 0.005) { var oOn = sel.__other !== false; h += '<div class="pk-line"' + (onAcct ? ' data-act="pk-ar" data-id="__other" role="button" tabindex="0" style="cursor:pointer' : ' style="') + (oOn ? '' : ';opacity:.5') + '"><span><b>' + (oOn ? '☑' : '☐') + ' Older balance</b> <span class="muted">not tied to a listed invoice</span></span><b class="num">' + money(Math.round(S1.otherAll * 100)) + '</b></div>'; }
    h += '<div class="pk-ar-sum">Account invoices ticked: <b class="num">' + money(A.cents) + '</b>' + (owe * 100 - A.cents > 0.5 ? ' <span class="muted">of ' + money(Math.round(owe * 100)) + ' open</span>' : '') + '</div></div>';
    var nOn = ids.filter(function (id) { return sel[id] !== false; }).length, fk = 'pkar:' + c.id, fOpen = !!(window.__disc && window.__disc[fk]);
    var fsum = '🧾 ' + (onAcct ? 'Account invoices: <b>' + nOn + ' of ' + ids.length + '</b> ticked to pay today' : 'Picked up, not paid: <b>' + S1.rows.length + ' invoice' + (S1.rows.length !== 1 ? 's' : '') + (S1.otherAll > 0.005 ? ' + older balance' : '') + '</b> in today\'s payment') + ' · <b class="num">' + money(A.cents) + '</b> <span class="muted">(balance ' + money(Math.round(S1.balance * 100)) + ')</span>' +
      (S1.covered > 0.005 ? ' · <b class="pk-fold-warn">⚠ ' + money(Math.round(S1.covered * 100)) + ' already covered</b>' : '') + (S1.held > 0.005 ? ' · <b class="pk-fold-warn">⚠ ' + money(Math.round(S1.held * 100)) + ' HELD</b>' : '');
    return '<details class="pk-fold pk-arfold"' + (fOpen ? ' open' : '') + ' data-hk="' + esc(fk) + '" ontoggle="window.__disc=window.__disc||{};window.__disc[this.dataset.hk]=this.open"><summary>' + fsum + ' <span class="muted pk-fold-tap">— tap to open</span></summary>' + h + '</details>';
  }
  /* @pickup @money @ar — the pickup's ONE sale */
  function pkPlan(c, v, how, opts) {
    var L = pkLists(c, v), plan = V2.prepay.pickupPlanMany(L.sel, v.money, v.orders, how, pkFor(c.id).pre, opts);
    if (L.ask) return { refused: L.ask + ' — it is not paid ahead until the owner decides; untick it to take the rest' };
    if (plan.refused || !(how === 'cash' || how === 'check' || how === 'card')) return plan;
    if (L.later) return plan;
    var A = pkArSel(c, v); if (!A || !A.S1 || !(A.cents > 0)) return plan;
    var who = op ? V2.employees.emp(v.staff, op.empId) : null, ap = V2.ar.collectPlan(A.k, c.id, how, { store: store(), by: who ? who.name : '—', at: Date.now() });
    if (ap.refused) return plan;
    var c2 = function (d) { return Math.round((Number(d) || 0) * 100); }, rows = ap.sel.sel.map(function (r) { return { orderId: r.o.id, label: 'Account ' + r.o.number, cents: c2(r.take), offBal: !!r.offBal }; });
    if (ap.sel.other > 0.005) rows.push({ orderId: null, label: 'Account older balance', cents: c2(ap.sel.other) });
    return Object.assign({}, plan, { open: plan.open + ap.total, facts: plan.facts.concat(ap.facts), ar: ap.total, arRows: rows,
      arParts: rows.map(function (r) { var q = { cents: r.cents, ar: true }; if (r.orderId) q.orderId = r.orderId; if (r.offBal) q.offBal = true; return q; }) });
  }
  /* @pickup @card @money — the "Charge $X?" box's Go for a sale with account invoices */
  window.pkPayGo = function (cid, entry, cents) { pkAct('pk-pay', { dataset: { how: 'card', id: cid, entry: entry || undefined, ok: String(cents) } }); };
  /* @card @money @pickup — what ONE card charge pays */
  function pkCardParts(pl, fee) {
    var ps = cardParts(pl.per, 0) || [], ar = (pl.arParts || []).map(function (q) { return Object.assign({}, q); });
    if (ps.length + ar.length + 1 > 50) { var led = ar.filter(function (q) { return !q.offBal; }), ob = ar.filter(function (q) { return q.offBal; }); ar = ob.concat(led.length ? [{ cents: led.reduce(function (s, q) { return s + q.cents; }, 0), ar: true }] : []); }
    if (fee > 0) { if (ps.length) ps[0].cents += fee; else ar.push({ cents: fee, fee: true }); }
    ps = ps.concat(ar); return ps.length && ps.length <= 50 ? ps : null;
  }
  /* @pickup @card @money — the card link for the shop orders ticked in this sale */
  function pkLinkPlan(c, v) {
    var L = pkLists(c, v), list = L.sel.filter(function (o) { return V2.prepay.orderOpen(o, v.money) > 0; }); if (!list.length) return null;
    var pl = V2.prepay.linkPlan(c.id, list, v.money, v.orders, v.pricebook.cardFee); if (pl.refused) return { refused: pl.refused };
    var A = pkArSel(c, v);
    return { ids: list.map(function (o) { return o.id; }), nums: list.map(function (o) { return String(o.number); }), plan: pl, arC: (A && A.cents) || 0 };
  }
  /* @pickup @sms — the customer's number a card link is texted to */
  function pkLinkPhone(v, c) { var cc = Object.assign({}, c, { phones: (c.phones || []).map(function (p) { return Object.assign({}, p); }) }); return V2.texts.kitFor(v.pricebook, [], [], null).smsToNum(cc) || ''; }
  /* @pickup @card @render — the pickup's 💵 Text a card link button */
  function pkLinkBtn(c, v) {
    if (!cardsHub.on) return ''; var lk = pkLinkPlan(c, v); if (!lk) return '';
    var why = lk.refused ? String(lk.refused) : !(lk.plan.total >= 50) ? 'a card link of ' + money(lk.plan.total) + ' is under the $0.50 a link can charge' : lk.plan.total > 500000 ? 'a card link of ' + money(lk.plan.total) + ' is over the $5,000 a link can charge' : '';
    if (why) return '<div class="row pk-tender"><button class="plain" disabled title="' + esc(why) + '">💵 Text a card link — not for these orders</button> <span class="muted">' + esc(why) + '</span></div>';
    var n = lk.ids.length;
    return '<div class="row pk-tender"><button class="plain" data-act="pk-link" data-id="' + esc(c.id) + '" title="They pay on the card processor\'s secure page — charged once, the card is never saved; the order' + (n === 1 ? ' reads' : 's read') + ' prepaid here when they pay">💵 Text a card link — ' + money(lk.plan.total) + ' for the ' + n + ' selected order' + (n === 1 ? '' : 's') + '</button></div>';
  }
  /* @pickup @card @sms — 💵 Text a card link */
  function pkLinkAsk(cid) {
    var v = views(), c = v.customers.filter(function (x) { return x.id === cid; })[0]; if (!c) return;
    if (!cardsHub.on) { toast('💳 Card payments are switched off on the hub — no card link was sent. Ask the owner to turn them back on.', true); return; }
    var lk = pkLinkPlan(c, v); if (!lk) { toast('Tick at least one order that still owes something', true); return; } if (lk.refused) { toast('❌ ' + lk.refused, true); return; }
    var num = pkLinkPhone(v, c); if (!num) { toast('No text-enabled mobile number for this customer — add one under ✎ Edit', true); return; }
    var pl = lk.plan, n = lk.ids.length, cr = pl.facts.filter(function (f) { return f.type === 'credit.earmarked'; }).reduce(function (s, f) { return s + f.payload.cents; }, 0);
    window.__v1modal('<h2>💵 Text a card link</h2><p>To <b>' + esc(fmtPh(num)) + '</b> — ' + esc(custName(c)) + ' prepays <b class="big-num">' + money(pl.total) + '</b>' + (pl.fee ? ' <span class="muted">(includes the ' + money(pl.fee) + ' card fee)</span>' : '') + '</p>' +
      '<p>For order' + (n === 1 ? ' ' : 's ') + '<b>' + lk.nums.map(function (x) { return esc(x); }).join(', ') + '</b>' + (cr ? ' <span class="muted">· store credit ' + money(cr) + ' used first</span>' : '') + '</p>' +
      (lk.arC > 0 ? '<div class="pk-warn">⚠ The ticked account invoices (' + money(lk.arC) + ') are <b>NOT</b> in this link — A/R Collect has its own pay link.</div>' : '') +
      '<p class="muted">They open the link and type their card into the card processor\'s secure page — never seen by us, never saved — and it is charged that amount once. When they pay, the order' + (n === 1 ? ' reads' : 's read') + ' prepaid here (nothing is handed over) and they get a text saying so. Nothing is recorded until they pay. Expires in 7 days; a newer card link replaces this one.</p>' +
      '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green big" data-cid="' + esc(cid) + '" data-cents="' + pl.total + '" onclick="closeModal();pkLinkGo(this.dataset.cid,Number(this.dataset.cents))">📲 Text the link — ' + money(pl.total) + ' ▶</button></div>');
  }
  /* @pickup @card @sms — ▶ on the card link's box */
  window.pkLinkGo = function (cid, cents) {
    var v = views(), c = v.customers.filter(function (x) { return x.id === cid; })[0]; if (!c) return;
    var lk = pkLinkPlan(c, v); if (!lk || lk.refused || lk.plan.total !== Number(cents)) { toast('⚠ The amount changed since you opened it — check the screen and try again', true); render(); return; }
    var num = pkLinkPhone(v, c), pl = lk.plan, n = lk.ids.length; if (!num) { toast('No text-enabled mobile number for this customer — add one under ✎ Edit', true); return; }
    window.__v1modal('<h2>Sending…</h2><p class="muted" style="text-align:center">Texting the card link…</p>');
    return hubFetch('/api/paylink/create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cid: c.id, name: c.first || c.business || '', phone: num, via: 'sms', store: store(),
      amountCents: pl.total, feeCents: pl.fee, desc: 'Prepay for order' + (n === 1 ? ' ' : 's ') + lk.nums.join(', '), orderIds: lk.ids, prepay: true }) })
      .then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok) { window.closeModal(); toast('⚠ ' + ((j && j.error) || 'Could not send the card link'), true); return; }
        var texted = j.sms === 'sent' || j.sms === 'queued';
        rec('audit.logged', 'station', { job: 'station', type: 'Prepay link sent', detail: (custName(c) + ' · ' + money(pl.total) + ' · order' + (n === 1 ? ' ' : 's ') + lk.nums.join(', ') + ' · text ' + String(j.sms || 'no answer')).slice(0, 600) }, op ? op.empId : null); syncNow();
        var note = j.sms === 'sent' ? 'The text is on its way.' : j.sms === 'queued' ? 'Quiet hours: the text is <b>held</b> and goes out after 8 AM.' : j.sms === 'simulated' ? '⚠ Texting is <b>simulated</b> — the text did <b>not</b> actually send.' : j.sms === 'optout' ? '⚠ That number replied STOP, so we can\'t text it.' : '⚠ The text may not have sent (' + esc(String(j.sms || 'no answer')) + ').';
        window.__v1modal('<div style="text-align:center"><div style="font-size:40px">💵</div><h2>' + (texted ? 'Card link sent — ' : 'Card link made — NOT texted — ') + money(pl.total) + '</h2><p class="muted">' + note + '</p><p class="muted">' + (texted ? 'When they pay, order' + (n === 1 ? ' ' : 's ') + lk.nums.map(function (x) { return esc(x); }).join(', ') + (n === 1 ? ' reads' : ' read') + ' prepaid here and they get a text saying so.' : 'They have nothing to pay with yet — take their payment another way, or send the link again once texting works.') + '</p></div><div class="row mid"><button class="btn" onclick="closeModal()">Done</button></div>');
      }).catch(function () { window.closeModal(); toast('⚠ Could not reach the hub — no link was sent', true); });
  };
  /* @garment @pickup — the flagged pieces not yet cleared on open orders, read before anyone starts at assembly and pickup */
  function openIssues(os) { var out = []; os.forEach(function (o) { if (o.voided || o.status === 'pickedup' || o.status === 'split') return; (o.lines || []).forEach(function (l, i) { if (l.issue && !l.issue.done) out.push({ o: o, i: i, l: l }); }); }); return out; }
  /* @garment @render — the red CUSTOMER ISSUE note listing flagged pieces, read before you start */
  function issuesNote(list, withNum) { if (!list.length) return ''; return '<div class="pk-note" style="border-color:var(--bad)"><b style="color:var(--bad)">⚠️ CUSTOMER ISSUE — read before you start</b>' + list.map(function (x) { return '<br>⚠️ <b>' + (withNum ? esc(x.o.number) + ' · ' : '') + 'Piece ' + (x.i + 1) + '</b>: ' + esc(x.l.issue.note || '') + (x.l.issue.by ? ' <span class="muted">— flagged by ' + esc(x.l.issue.by) + '</span>' : '') + ' <button class="plain" data-act="ov-flagclear" data-id="' + esc(x.o.id) + '" data-i="' + x.i + '">✓ Clear</button>'; }).join('') + '</div>'; }
  /* @pickup @credit @render */
  function pkCreditWhy(c, v) {
    var gs = ((v.money && v.money.creditGrants) || []).filter(function (g) { return g.custId === c.id; }); if (!gs.length) return '';
    var tot = gs.reduce(function (t, g) { return t + g.left; }, 0);
    return '<div class="pk-note pk-credit"><b>🎟 Store credit ' + money(tot) + ' on file (used automatically toward what they owe). Tell the customer why it is there:</b>' + gs.map(function (g) {
      return '<br>• <b class="num">' + money(g.left) + '</b> — ' + esc(g.reason || 'no reason was written') + ' <span class="muted">(' + esc(g.by ? empName(v, g.by) : 'the shop') + (g.at ? ', ' + esc(new Date(g.at).toLocaleDateString([], { month: 'numeric', day: 'numeric' })) : '') + ')</span>'; }).join('') + '</div>';
  }
