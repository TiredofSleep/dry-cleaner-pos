/* @collections @money @card — collecting what is owed: statements, credit first, cash, card on file (src/app/11-money-owed.js) */
  /* @ar @render */
  function owedStatementsHtml(v) {
    owedW.__disc = window.__disc = window.__disc || {};
    var k = V2.ar.kitFor(v.pricebook, v.orders, v.customers, v.money, logFold('till'), logFold('collections'), { arStore: owed.scope, window: owedW, backBar: function (t) { return '<div class="row"><button class="plain" data-act="ow-back">← Money owed</button></div><h2>' + t + '</h2>'; } });
    return '<div class="card v1rep">' + k.renderStatements() + '</div>';
  }
  /* @ar @collections @render — the Money owed tab */
  function renderOwed() {
    var v = views(), k = owedKit(v);
    if (owed.collect) { main(owedCollectHtml(v, k, owed.collect)); return; }
    if (owed.view === 'pnp') {
      main('<div class="card v1rep">' + pkKit(v, { backBar: function (t) { return '<div class="row"><button class="plain" data-act="ow-back">← Money owed</button></div><h2>' + t + '</h2>'; } }).renderPNP() + '</div>');
      return;
    }
    if (owed.view === 'statements') { main(owedStatementsHtml(v)); return; }
    main('<div class="card v1rep"><h2>🧾 A/R — monthly accounts</h2>' + k.arDashBody() + '</div>');
  }
  /* @money @collections */
  function owedCreditFirst(cid) { var ak = owedKit(views()), ac = ak.custById[cid]; if (ac && ak.creditToDebts(ac) > 0) { ak.saveDB(); return true; } return false; }
  /* @money @collections — open Money owed → 💵 Collect for one customer */
  function owedCollect(cid) { var fresh = owed.collect !== cid; if (fresh) { owedW.__arcSel = {}; owed.mode = null; owed.shown = null; } owedCreditFirst(cid); /* @money */
    if (fresh) { try { var k0 = owedKit(views()), c0 = k0.custById[cid]; if (c0) k0.arcSeedStmtDefault(c0); } catch (e) {} }
    owed.collect = cid; if (tab !== 'owed') { leaveTab('owed'); if (op && op.tab === tab) op.tab = 'owed'; tab = 'owed'; } render(); window.scrollTo(0, 0); }
  /* @ar @collections @render */
  function owedCollectHtml(v, k, cid) {
    var c = k.custById[cid]; if (!c) return '<div class="card"><p class="muted">Customer not found.</p></div>';
    var S1 = k.arCollectSel(cid), h = '<div class="card v1rep"><div class="row"><button class="plain" data-act="ow-back">← Money owed</button></div><h2>💵 Collect · ' + custNameLink(c) + '</h2>' + custPrefsLine(c) + '<div class="muted">' + esc(c.phone || '') + (c.isAccount ? ' · ACCOUNT' : '') + '</div>';
    if (!S1.rows.length && S1.otherAll <= 0.005) return h + '<p class="muted" style="margin-top:10px">✓ Nothing owed — all caught up.</p></div>';
    var g = k.arcStmtGroups(c), selG = owedW.__arcSel || {}, allOn = function (ids) { return ids.length > 0 && ids.every(function (id) { return selG[id] !== false; }); };
    var grp = function (key, on, label, sub) { return '<div class="list-item" data-act="ow-grp" data-key="' + esc(key) + '" style="cursor:pointer;background:' + (on ? '#eaf3ff' : '#f6f7f9') + '"><div><b>' + (on ? '☑' : '☐') + ' ' + label + '</b> <span class="muted">' + sub + '</span></div></div>'; };
    if (g.stmts.length) {
      h += '<h3>📄 Pick by statement</h3>';
      g.stmts.forEach(function (s) { var r = s.rec; h += grp(s.key, allOn(s.ids), 'Statement' + (r.label ? ' — ' + esc(r.label) : ''), 'sent ' + owedDay(r.at) + ' · billed ' + money(Math.round((r.amt || 0) * 100)) + ' · ' + s.ids.length + ' invoice' + (s.ids.length === 1 ? '' : 's') + ' still open'); });
    }
    if (g.current.length && (g.stmts.length || c.isAccount)) h += grp('cur', allOn(g.current), 'Current — not on a statement yet', g.current.length + ' invoice' + (g.current.length === 1 ? '' : 's'));
    var allIds = S1.rows.map(function (r) { return r.o.id; }).concat(S1.otherAll > 0.005 ? ['__other'] : []);
    h += '<div class="row" style="justify-content:space-between;align-items:center"><h3>🧾 Owed — tap to include / leave out</h3><button class="plain" data-act="ow-grp" data-key="all">' + (allOn(allIds) ? '☐ Uncheck all' : '✓ Check all') + '</button></div>';
    if (S1.covered > 0.005) h += '<div class="pk-warn">⚠ ' + money(Math.round(S1.covered * 100)) + ' of these orders is <b>already covered by payments on file</b>. Only the true balance — <b>' + money(Math.round(S1.balance * 100)) + '</b> — can be collected.</div>';
    if (S1.held > 0.005) h += '<div class="pk-warn">⚠ ' + money(Math.round(S1.held * 100)) + ' of the balance is <b>HELD</b> — a card charge with no confirmed answer (its ⚠ record on the chase list). It is not collected here until it is looked up.</div>';
    S1.rows.forEach(function (r) { var on = r.sel, amt = !on ? money(Math.round(r.open * 100)) : (r.take <= 0.005 ? '<span class="muted">covered ✓</span>' : (r.take < r.open - 0.005 ? money(Math.round(r.take * 100)) + ' <span class="muted">of ' + money(Math.round(r.open * 100)) + '</span>' : money(Math.round(r.take * 100))));
      h += '<div class="list-item" data-act="ow-tick" data-id="' + esc(r.o.id) + '" style="cursor:pointer' + (on && r.take > 0.005 ? '' : ';opacity:.45') + '"><div><b>' + (on ? '☑' : '☐') + ' ' + esc(r.o.number) + '</b> <span class="muted">' + (r.o.kind === 'washfold' ? esc(V2.pricing.wfQty(r.o, 'pc')) : (((r.o.lines || []).length || r.o.pieceCount || 0) + ' pc')) + owedWhen(v, r.o) + (r.offBal ? ' · on the chase list' : '') + '</span></div><b class="num">' + amt + '</b></div>'; });
    if (S1.otherAll > 0.005) { var oOn = (owedW.__arcSel || {}).__other !== false; h += '<div class="list-item" data-act="ow-tick" data-id="__other" style="cursor:pointer' + (oOn ? '' : ';opacity:.45') + '"><div><b>' + (oOn ? '☑' : '☐') + ' Older balance</b> <span class="muted">not tied to a listed order</span></div><b class="num">' + money(Math.round(S1.otherAll * 100)) + '</b></div>'; }
    var tot = Math.round(S1.total * 100), fee = cardFeeOf(v, tot);
    h += '<div class="pk-sum"><b class="big num">Collect ' + money(tot) + '</b></div>';
    if (!(tot > 0)) return h + '<p class="muted" style="margin-top:6px">Nothing ticked — tick what they are paying, or ✓ Check all.' + (c.isAccount ? ' An account starts with only what a statement billed.' : '') + '</p></div>';
    if (owed.mode === 'check') return h + '<form data-form="owcheck" data-id="' + esc(cid) + '" class="pk-tender"><p style="margin:4px 0"><b>🧾 Check — ' + money(tot) + '</b> <span class="muted">' + esc(owedWhat(S1)) + '</span></p>' +
      '<div class="row"><label>Check number — required<input name="no" inputmode="numeric" autocomplete="off" required style="width:140px"></label></div>' +
      '<label style="cursor:pointer"><input type="checkbox" name="idnoted" style="width:auto"> Customer is here — I wrote the DL #, DOB &amp; expiration on the check</label><p class="help" style="margin:2px 0 6px">A check that came in the mail: leave the box unticked.</p>' +
      '<button class="go">Complete ' + money(tot) + '</button> <button type="button" class="plain" data-act="ow-mode">Back</button></form></div>';
    var drawer = pkDrawer(v), cof = owedCof(v, cid);
    if (!drawer) h += '<div class="pk-warn"><b>💵 No cash drawer checked in — ' + esc(storeName(store())) + '</b><br>Cash and checks need the drawer counted in. <b>A card still works.</b></div>';
    if (cof) h += V2.cardonfile.cardWarnHtml(cof.card, function () { return cofOkAt(v)(cof.card, cid); });
    h += '<div class="row pk-tender">' + (drawer ? '<button class="go" data-act="ow-cash" data-id="' + esc(cid) + '">💵 Cash ' + money(tot) + '</button><button class="plain" data-act="ow-mode" data-mode="check">🧾 Check</button>' : '') +
      '<button class="plain" data-act="ow-cardask" data-how="reader" data-id="' + esc(cid) + '">💳 Card ' + (V2.owncard.own() ? '' : '(reader) ') + money(tot + fee) + '</button>' + (V2.owncard.own() ? '' : '<button class="plain" data-act="ow-cardask" data-how="keyed" data-id="' + esc(cid) + '" title="A card read over the phone — keyed on the reader\'s own keypad, charged once, never saved">⌨️ Card over the phone ' + money(tot + fee) + '</button>') +
      (cof ? '<button class="plain" style="background:#11314f;color:#fff" data-act="ow-cardask" data-how="cof" data-id="' + esc(cid) + '">💳 On file ' + esc(cof.mask) + (cof.card.unverified ? ' ⚠' : '') + ' ' + money(tot + fee) + '</button>' : '') + '</div>' +
      (fee ? '<p class="help" style="text-align:right">Card total includes the ' + money(fee) + ' card fee.</p>' : '');
    if (cardsHub.on) h += '<div class="row" style="justify-content:flex-end;margin-top:8px"><button class="plain" data-act="ow-paylink" data-id="' + esc(cid) + '" title="They pay on the card processor\'s secure page — charged once, the card is never saved">💵 Text / email a pay link — ' + money(tot) + ' ticked</button></div>';
    return h + '</div>';
  }
  /* @render — a moment as M-D-YY for the Collect screen's rows and statements */
  function owedDay(ms) { var d = new Date(ms); return isNaN(d) ? '' : (d.getMonth() + 1) + '-' + d.getDate() + '-' + String(d.getFullYear()).slice(-2); }
  /* @render @order — a Collect row's date */
  function owedWhen(v, o1) { var o2 = orderById(v, o1.id); return (o2 && o2.pickedAt) ? ' · picked up ' + owedDay(o2.pickedAt) : (o1.createdAt ? ' · taken ' + owedDay(o1.createdAt) : ''); }
  /* @ar @collections — what a tender is paying, in words */
  function owedWhat(S1) { var n = (S1.sel || []).length; return n + ' invoice' + (n === 1 ? '' : 's') + (S1.other > 0.004 ? ' + older balance' : ''); }
  /* @card @collections — the customer's default saved card for Collect's 💳 On file */
  function owedCof(v, cid) { if (!cardsHub.on) return null; try { var k = cofKit(v), kc = k.custById[cid], card = kc ? k.defaultCard(kc) : null; return (card && card.token) ? { k: k, kc: kc, card: card, mask: k.payCardBrandMask(card) } : null; } catch (e) { return null; } }
  /* @money @collections — every tender's first step */
  function owedReady(cid, how) {
    var v = views(); if (owedCreditFirst(cid)) { v = views(); if (!(owedKit(v).arCollectSel(cid).total > 0.005)) { toast('✅ Paid from store credit — nothing left to collect'); owedW.__arcSel = {}; owed.collect = null; owed.mode = null; render(); syncNow(); return null; } }
    if ((how === 'cash' || how === 'check') && !pkDrawer(v)) { toast('💵 Count a drawer in first — cash and checks go in the drawer', true); return null; }
    var k = owedKit(v), S1 = k.arCollectSel(cid), tot = Math.round(S1.total * 100);
    if (!(tot > 0)) { toast('Nothing selected to collect', true); render(); return null; }
    owed.shown = tot; return { v: v, k: k, S1: S1, tot: tot, fee: cardFeeOf(v, tot), c: k.custById[cid] || {}, what: owedWhat(S1) };
  }
  /* @money @collections — the Complete step's guard */
  function owedMoved(cid) { var tot = Math.round(owedKit(views()).arCollectSel(cid).total * 100); if (owed.shown != null && tot === owed.shown) return false; window.closeModal(); owed.mode = null; owed.shown = null; toast('⚠ The amount changed since you opened it — check the screen and try again', true); render(); return true; }
  /* @money @collections @drawer */
  function owedCashRnd(cid) { var pl = V2.ar.collectPlan(owedKit(views()), cid, 'cash', { store: store() }); return pl.refused ? { payCents: 0, roundCents: 0 } : V2.money.cashRoundSale(pl.total, pl.facts); }
  /* @money @collections @drawer — the cash box's Complete */
  window.owedCashDone = function () { var cid = owed.collect; if (!cid) return; var orr0 = owedCashRnd(cid), due = orr0.payCents,     el = document.getElementById('cashin'), got = Math.round(cashKit().cashParse(el ? el.value : '', due / 100) * 100);
    due = V2.money.cashTendered(orr0.payCents - orr0.roundCents, got, orr0).payCents;
    if (got < due) { toast('Cash received is less than the total', true); return; }
    if (!pkDrawer(views())) { toast('Count the drawer in first', true); return; }
    if (owedMoved(cid)) return;
    window.closeModal(); owed.got = got; var okR = owedRecord(cid, 'cash'); owed.got = null; if (!okR) return;
    if (got > due) window.__v1modal('<div style="text-align:center"><div style="font-size:40px">💵</div><h2>Collected ' + money(due) + ' cash</h2>' + (owed.lastRound ? V2.drawer.cashRoundLine(owed.lastOwed, owed.lastRound) : '') + '<div style="font-size:34px;font-weight:800;color:#2e8b57">' + V2.money.changeWords(got - due, got) + '</div><p class="muted">cash ' + money(got) + ' · due ' + money(due) + '</p></div><div class="row end"><button class="btn" onclick="closeModal()">Done</button></div>');
  };
  /* @money @collections @card — the card's Go after "charge $X?" */
  window.owedCardGo = function (how) { var cid = owed.collect; if (!cid) return; if (owedMoved(cid)) return; window.closeModal(); owedCardRun(cid, how === 'cof' ? 'cof' : how === 'keyed' ? 'keyed' : 'reader'); };
  /* @money @collections @card — runs the card for what is ticked now */
  function owedCardRun(cid, how) {
    var v = views(), k = owedKit(v), S1 = k.arCollectSel(cid), tot = Math.round(S1.total * 100), fee = cardFeeOf(v, tot), c = k.custById[cid] || {};
    if (!(tot > 0)) { toast('Nothing to collect — nothing was charged'); render(); return; }   /* @money */
    var pre = planRefusal(V2.ar.collectPlan(k, cid, 'card', { store: store(), cp: { orderid: 'PREFLIGHT', retref: 'PREFLIGHT', last4: '0000' }, fee: fee }).facts || []);   /* @card */
    if (pre) { toast('❌ This collection could not be recorded (' + pre + ') — nothing was charged', true); return; }
    if (how !== 'cof') { runCard(tot + fee, { cid: cid, orderId: '', who: (c.first || '') + ' ' + (c.last || ''), entry: how === 'keyed' ? 'keyed' : undefined, parts: owedParts1053(S1, fee) }).then(function (res) { if (!res) return; owedRecord(cid, 'card', { cp: { orderid: res.orderid, retref: res.ref, last4: res.last4 }, fee: fee, expect: tot }); }); return; }
    var cf = owedCof(v, cid); if (!cf) { toast('No card on file', true); return; } if (!cf.k.chargeGuard()) return;
    window.__v1modal('<h2>💳 Charging…</h2><p style="text-align:center">📲 ' + esc(cf.mask) + ' · ' + money(tot + fee) + '</p>');
    var ids = S1.sel.map(function (r) { return r.o.id; }).sort().join(',') || 'other', named = S1.sel.map(function (r) { return 'ar:' + r.o.id; }).concat(S1.other > 0.005 ? ['ar:other'] : []);
    var go = function (key, again) { cf.k.chargeSavedCard(cf.kc, cf.card, tot + fee, Object.assign({ orderIds: named }, again ? { cof: 'M', cofscheduled: 'N', idem: key, handBack1053: true } : { cof: 'M', cofscheduled: 'N', idem: key })).then(function (res) {    
      if (!again && res && res.cardHeld && !res.alreadyBooked && !res.bookingNow && V2.cardonfile.arcSameIntent1053(res.heldKey, key)) { go(res.heldKey, true); return; }
      try { cf.k.saveDB(); } catch (e) {}
      window.closeModal();
      if (res && res.status === 'approved') { owedRecord(cid, 'card', { cp: { orderid: res.orderid, retref: res.ref || res.retref, last4: res.last4 || cf.card.last4 }, fee: fee, expect: tot, auth: res.auth }); return; }
      cf.k.payDeclineModal(res, 'Card on file declined', '<button class="btn" onclick="closeModal()">Back</button>');
    }, function () { window.closeModal(); toast('⚠ The card answer was lost — check the card log before charging again', true); }); };
    go(cf.k.idemKey('arcollect', [cid, ids, tot + fee, cf.k.payNonce(cid)]), false);
  }
  /* @card @money @ar */
  function owedParts1053(S1, fee) { var c2 = function (d) { return Math.round((Number(d) || 0) * 100); }, ar = (S1.sel || []).map(function (r) { var q = { orderId: r.o.id, cents: c2(r.take), ar: true }; if (r.offBal) q.offBal = true; return q; });
    if (S1.other > 0.005) ar.push({ cents: c2(S1.other), ar: true });
    return pkCardParts({ per: [], arParts: ar.filter(function (q) { return q.cents > 0; }) }, fee); }
  /* @money @collections @card — record a collection */
  function owedRecord(cid, how, extra) {
    var v = views(), k = owedKit(v), who = op ? V2.employees.emp(v.staff, op.empId) : null;
    var plan = V2.ar.collectPlan(k, cid, how, Object.assign({ store: store(), by: who ? who.name : '—', at: Date.now() }, extra || {}));
    if (plan.refused) { toast(plan.refused, true); return false; }
    var rnd = how === 'cash' ? V2.money.cashRoundSale(plan.total, plan.facts) : { payCents: plan.total, roundCents: 0 }; if (how === 'cash' && owed.got != null) rnd = V2.money.cashTendered(plan.total, owed.got, rnd); owed.lastOwed = plan.total; owed.lastRound = rnd.roundCents;
    if (rnd.roundCents) plan = Object.assign({}, plan, { facts: V2.money.cashRoundFacts(plan.facts, { roundCents: rnd.roundCents, owed: plan.total, custId: cid, store: store() }) });
    if (extra && extra.expect != null && extra.expect !== plan.total) { cardFlowBroke(cid, '', { orderid: extra.cp && extra.cp.orderid, ref: extra.cp && extra.cp.retref, auth: extra.auth, cents: extra.expect + (extra.fee || 0) }, 'The amount changed while the card was running — ' + money(extra.expect + (extra.fee || 0)) + ' was charged, ' + money(plan.total) + ' is owed now. Nothing was recorded'); return false; }   /* @card */
    if (how === 'card' && extra && extra.cp) { if (!recCardSale(cid, '', plan.facts, { orderid: extra.cp.orderid, ref: extra.cp.retref, auth: extra.auth, cents: plan.total + (extra.fee || 0) })) { render(); return false; } }   /* @card */
    else for (var i = 0; i < plan.facts.length; i++) { var fx = plan.facts[i]; if (!rec(fx.type, fx.key, fx.payload)) { render(); return false; } }
    owedW.__arcSel = {}; owed.collect = null; owed.mode = null; owed.shown = null;
    toast('✅ Collected ' + money(rnd.payCents) + ' · ' + (how === 'card' ? 'Card' : how === 'check' ? 'Check' : 'Cash') + (rnd.roundCents ? ' · 🪙 cash rounding ' + (rnd.roundCents < 0 ? '−' : '+') + money(Math.abs(rnd.roundCents)) + ' (' + money(plan.total) + ' owed)' : ''));
    render(); syncNow(); return true;
  }
  /* @money @collections — the Collect screen's buttons */
  function owedAct(act, b) {
    if (act === 'ow-back') { if (owed.collect) owed.collect = null; else owed.view = null; owed.mode = null; render(); return; }
    if (act === 'ow-collect') { owedCollect(b.dataset.id); return; }
    if (act === 'ow-tick') { owedW.__arcSel = owedW.__arcSel || {}; var key = b.dataset.id; if (owedW.__arcSel[key] === false) delete owedW.__arcSel[key]; else owedW.__arcSel[key] = false; owed.mode = null; render(); return; }
    if (act === 'ow-grp') {
      var kg = owedKit(views()), cg = kg.custById[owed.collect]; if (!cg) return; var gg = kg.arcStmtGroups(cg), gk = b.dataset.key; owedW.__arcSel = owedW.__arcSel || {};
      var gids = gk === 'all' ? (function () { var S2 = kg.arCollectSel(owed.collect); return S2.rows.map(function (r) { return r.o.id; }).concat(S2.otherAll > 0.005 ? ['__other'] : []); })() : gk === 'cur' ? gg.current : ((gg.stmts.filter(function (s) { return s.key === gk; })[0] || {}).ids || []);
      var gon = gids.length > 0 && gids.every(function (id) { return owedW.__arcSel[id] !== false; });
      gids.forEach(function (id) { if (gon) owedW.__arcSel[id] = false; else delete owedW.__arcSel[id]; }); owed.mode = null; render(); return; }
    if (act === 'ow-mode') { if (b.dataset.mode === 'check' && !owedReady(owed.collect, 'check')) return; owed.mode = b.dataset.mode || null; if (!owed.mode) owed.shown = null; render(); var ci = byName(document.querySelector('form[data-form=owcheck]'), 'no'); if (ci) ci.focus(); return; }
    if (act === 'ow-cash') {
      var rc = owedReady(b.dataset.id, 'cash'); if (!rc) return; var orr = owedCashRnd(b.dataset.id), due = orr.payCents / 100; cashSt.__cashDue = due; cashSt.__cashOwed = orr.roundCents ? (orr.payCents - orr.roundCents) / 100 : null; cashW.__cashGot = null; cashW.__cashChange = null;
      window.__v1modal('<h2>💵 Cash — ' + esc(custName(rc.c)) + '</h2><p class="muted" style="margin-top:-6px">' + esc(rc.what) + '</p><p>Amount due: <b class="big-num">' + money(orr.payCents) + '</b></p>' + V2.drawer.cashRoundLine(rc.tot, orr.roundCents) +
        '<label>Cash received</label><input id="cashin" inputmode="decimal" autofocus oninput="cashCalc()" placeholder="e.g. 20.00" style="font-size:22px;padding:12px">' +
        '<div class="row" style="flex-wrap:wrap;margin-top:8px">' + cashKit().cashQuickButtons(due) + '</div>' +
        '<div id="changeBox" class="muted" style="text-align:center;margin-top:14px;font-size:16px">Enter cash received to see the change</div>' +
        '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green big" id="cashDone" onclick="owedCashDone()">Complete ▶</button></div>');
      var cin = document.getElementById('cashin'); if (cin) cin.focus(); return; }
    if (act === 'ow-cardask') {
      var cid3 = b.dataset.id, how3 = b.dataset.how === 'cof' ? 'cof' : b.dataset.how === 'keyed' ? 'keyed' : 'reader', rk = owedReady(cid3, how3); if (!rk) return;
      var cf = how3 === 'cof' ? owedCof(rk.v, cid3) : null; if (how3 === 'cof' && !cf) { toast('No card on file', true); return; }
      var chg = rk.tot + rk.fee;
      window.__v1modal('<h2>' + (how3 === 'cof' ? '💳 Charge the card on file?' : how3 === 'keyed' ? '⌨️ Key the card on the reader?' : (V2.owncard.own() ? '💳 Take the card?' : '💳 Run the card on the reader?')) + '</h2>' + (how3 === 'keyed' ? '<p class="muted" style="margin-top:-6px">Over the phone: type the card number and expiration on the <b>reader\'s keypad</b> — never on this screen. Charged once, not saved.</p>' : '') + '<p><b>' + esc(custName(rk.c)) + '</b>' + (cf ? ' · ' + esc(cf.mask) + (cf.card.unverified ? ' ⚠' : '') : '') + '</p><p class="muted" style="margin-top:-6px">' + esc(rk.what) + '</p>' +
        '<p>Charge <b class="big-num">' + money(chg) + '</b>' + (rk.fee ? ' <span class="muted">(includes the ' + money(rk.fee) + ' card fee)</span>' : '') + '</p>' +
        '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green big" onclick="owedCardGo(\'' + how3 + '\')">💳 Charge ' + money(chg) + ' ▶</button></div>'); return; }
    if (act === 'ow-paylink') {
      var cid5 = b.dataset.id; if (!cardsHub.on) { toast('💳 Cards are off on the hub', true); return; } window.__arcCid = cid5; window.__arcSel = Object.assign({}, owedW.__arcSel || {}); window.payLinkAsk(cid5, true); return; }
    if (act === 'ow-pay') {
      var how = b.dataset.how, cid = b.dataset.id, v = views();
      if (owedCreditFirst(cid)) { v = views(); if (!(owedKit(v).arCollectSel(cid).total > 0.005)) { toast('✅ Paid from store credit — nothing left to collect'); owedW.__arcSel = {}; owed.collect = null; owed.mode = null; render(); syncNow(); return; } }   /* @money */
      if (how !== 'card') { if (!pkDrawer(v)) { toast('Count the drawer in first', true); return; } owedRecord(cid, how); return; }
      owedCardRun(cid, 'reader');
    }
  }
