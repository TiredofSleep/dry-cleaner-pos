/* @card @email @owner — the office: card payments that wait for a person, and the outside services (src/app/42-office-cards.js) */
  /* @card @admin @hub */
  function loadCardHolds(force) { if (cardHolds.busy || (!force && cardHolds.at && Date.now() - cardHolds.at < 30000)) return; cardHolds.busy = true;
    payHub('held', {}).then(function (j) { cardHolds.busy = false; cardHolds.at = Date.now();
      if (j && j.ok) { cardHolds.list = j.held || []; cardHolds.err = ''; } else cardHolds.err = (j && j.off) ? 'card payments are switched off on the hub' : String((j && (j.error || j.refused)) || ((j && j.netFail) ? 'the hub could not be reached' : 'no answer'));
      if (tab === 'admin') render(); }); }
  var stmtHoldsAsk = { at: 0, busy: false, wait: [] };
  /* @card @email */
  function stmtHoldsLoad1053(force, then) { if (!cardsHub.on) { if (then) then(null); return; } if (stmtHoldsAsk.busy) { if (then) stmtHoldsAsk.wait.push(then); return; }
    if (!force && Date.now() - stmtHoldsAsk.at < 30000) { if (then) then(null); return; } stmtHoldsAsk.busy = true; if (then) stmtHoldsAsk.wait.push(then);
    payHub('held', {}).then(function (j) { stmtHoldsAsk.busy = false; stmtHoldsAsk.at = Date.now(); var was = JSON.stringify(stmtHolds1053()), why = null, w = stmtHoldsAsk.wait.splice(0);
      if (j && j.ok) { cardHolds.list = j.held || []; cardHolds.at = Date.now(); cardHolds.err = ''; } else why = (j && j.off) ? 'card payments are switched off on the hub' : String((j && (j.error || j.refused)) || ((j && j.netFail) ? 'the hub could not be reached' : 'no answer'));
      if (w.length) w.forEach(function (f) { f(why); }); else if (JSON.stringify(stmtHolds1053()) !== was && !typing()) render(); }); }
  /* @card @email */
  function stmtHolds1053() { var m = {}; (cardHolds.list || []).forEach(function (x) { if (x && x.cid && !m[x.cid]) m[x.cid] = String(x.words || ('a card charge of ' + money(x.cents || 0) + ' is being checked' + (x.orderid ? ' (CardPointe order ' + x.orderid + ')' : ''))); }); return m; }
  /* @card @email */
  function hubHeldOf1053(cid) { stmtHoldsLoad1053(false); return stmtHolds1053()[cid] || ''; }
  /* @card @email @print */
  function stmtHubAsk1053(go, many) { stmtHoldsLoad1053(true, function (why) { if (!why) { go(); return; } if (window.confirm('The hub could not be asked whether a card charge for ' + (many ? 'any of these accounts' : 'this customer') + ' is still being checked (' + why + ').\n\n' + (many ? 'Go on anyway? A statement the hub is holding could be printed.' : 'Print anyway?'))) go(); }); }
  var CARD_DOOR1053 = { delivery: 'route delivery', monthly: 'monthly auto-charge', collect: 'the chase list\'s 💳', arpay: 'Charge balance', arcollect: 'Money owed', pickup: 'a pickup', paylink: 'a pay link', term: 'the card reader' }, BOOKS1053 = ['arpay', 'monthly', 'pickup', 'term', 'arcollect'];
  /* @card @admin @render */
  function cardHoldWords(x) {
    var oid = x.orderid ? ' (CardPointe order ' + x.orderid + ')' : '', door = CARD_DOOR1053[x.door] || x.door;
    return door + ' · ' + (x.state === 'inflight' ? 'going through at CardPointe right now' + oid
      : x.state === 'open' ? 'sent to CardPointe' + oid + ' — CardPointe never answered'
      : x.state === 'unknown' ? 'CardPointe could not confirm it' + oid
      : x.settled ? 'settled by ' + (x.settled.by || 'a person') + ' as CHARGED' + oid + ' — not on the books yet'
      : (x.door === 'paylink' && x.linkPaid) ? 'paid' + oid + (x.ref ? ', ref ' + x.ref : '') + ' and marked paid on its link — ' + (x.linkPrepay ? 'the hub books a prepay link itself; the office is told if it does not' : 'open Home on a counter tablet; it books itself')
      : 'CardPointe APPROVED it' + oid + (x.ref ? ', ref ' + x.ref : '') + ' — not on the books yet' + (x.door === 'paylink' ? ' (a balance link records itself while a tablet shows Home)' : ''));
  }
  /* @card @admin @render */
  function admCardHolds(v) { var moved = !cardsHub.on && V2.owncard.own(); if (!cardsHub.on && !moved) return ''; loadCardHolds(false); if (moved && !(cardHolds.list && cardHolds.list.length) && !cardHolds.msg) return '';     var e = admEmp(v), own = !!(e && (e.role === 'owner' || e.role === 'manager'));
    /* @card @admin */
    function cardBooks1053(v, x) { try { var v0 = Object.assign({}, v); v0.coll = logFold('collections'); v0.till = logFold('till'); var p = V2.routedoor.adminCardBookPlan(v0, x, null, { store: String(store()) }); return !!(p && p.facts && p.facts.length); } catch (e) { return false; } }
    var h = '<div class="card"><div class="row between"><h2 style="margin:0">💳 Card answers being checked</h2><button class="plain" data-act="adm-cardholds">↻ Refresh</button></div><p class="muted">A card charge the hub holds a customer for: no confirmed answer, or approved and not on the books. ' + (moved ? 'It was run on the reader this shop had. Until it is settled here, the counter is asked before that customer\'s card is run again.' : 'While one is listed the hub refuses any other card charge for that customer.') + ' Settle one only after checking CardPointe.</p>' + (cardHolds.msg ? '<p class="warn">' + esc(cardHolds.msg) + '</p>' : '');
    if (cardHolds.err) return h + '<p class="warn">⚠ The hub could not list them (' + esc(cardHolds.err) + ').</p></div>';
    var L = cardHolds.list; if (!L) return h + '<p class="muted">Asking the hub…</p></div>';
    if (!L.length) return h + '<p class="good">✓ None — every card charge has its answer and is on the books.</p></div>';
    var cs = {}; (v.customers || []).forEach(function (c) { cs[c.id] = c; }); var recs = {}; try { (logFold('collections').list || []).forEach(function (r) { if (r && r.status === 'open' && r.reason === 'card-unconfirmed' && r.idem) recs[r.idem] = r.id; }); } catch (x0) {}
    return h + '<div class="pk-scroll"><table><thead><tr><th>When</th><th>Customer</th><th class="num">Amount</th><th>What the hub knows</th><th></th></tr></thead><tbody>' + L.map(function (x) {
      var c = cs[x.cid], nm = c ? ((c.business ? c.business + ' — ' : '') + ((c.first || '') + ' ' + (c.last || '')).trim()) : x.cid, rid = recs[x.key], vs = x.state === 'open' || x.state === 'unknown' ? ['charged', 'not-charged'] : (x.state === 'unbooked' && !(x.door === 'paylink' && x.linkPaid)) ? ['charged'] : [];
      var acts = x.state === 'inflight' ? '' : '<button class="plain" data-act="adm-cardlook" data-key="' + esc(x.key) + '">🔎 Look it up</button>';
      if (rid) acts += ' <button class="plain" data-act="adm-cardrec" data-id="' + esc(rid) + '">Open its ⚠ record ▸</button>';
      else if (own) acts += vs.map(function (vd) { return ' <button class="plain" data-act="adm-cardset" data-key="' + esc(x.key) + '" data-verdict="' + vd + '">' + (vd === 'charged' ? ((BOOKS1053.indexOf(x.door) >= 0 || cardBooks1053(v, x)) ? '✓ It charged — book it' : '✓ It charged — settle it') : '✗ It was NOT charged') + '</button>'; }).join('');
      return '<tr><td>' + esc(ago(x.at)) + '</td><td>' + esc(nm) + '</td><td class="num">' + money(x.cents || 0) + '</td><td>' + esc(cardHoldWords(x)) + (x.message ? '<br><span class="muted">' + esc(x.message) + '</span>' : '') + (x.where ? '<br><span class="muted">→ ' + esc(x.where) + '</span>' : '') + '</td><td style="white-space:nowrap">' + acts + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
  }
  /* @card @admin @money @owner */
  function admCardSettle(key, verdict) { var x = (cardHolds.list || []).filter(function (y) { return y.key === key; })[0]; if (!x) { toast('Not on the list any more — refresh'); loadCardHolds(true); return; }
    var yes = verdict === 'charged', vv = function () { var v0 = views(); try { v0.coll = logFold('collections'); v0.till = logFold('till'); } catch (e0) {} return v0; };
    var ask = function (orderNo) { var o0 = { store: String(store()), orderNo: orderNo }, plan = yes ? V2.routedoor.adminCardBookPlan(vv(), x, null, o0) : null;
      if (plan && plan.refused) { cardHolds.msg = '⚠ ' + plan.refused; render(); return; }
      pinAsk({ title: yes ? '✓ CardPointe shows it CHARGED' : '✗ CardPointe shows it was NOT charged', sub: money(x.cents || 0) + ' · ' + cardHoldWords(x) + '. ' + (yes ? 'Then: ' + plan.said + '.' + (plan.left > 0 ? ' With a manager\'s PIN instead: the same booking, and the ' + money(plan.left) + ' left over is SUGGESTED to the owner as the customer\'s store credit (Admin → Customers → Store credit suggested) — nothing is given until the owner approves it.' : '') : 'Nothing is booked — the customer still owes it, and the hub lets their card be charged again.') + ' Only after you checked CardPointe' + (yes ? ' and it shows the full ' + money(x.cents || 0) : '') + '.',
        ok: yes ? ((plan && plan.facts && plan.facts.length) ? 'It charged — book it' : 'It charged — settle it') : 'Not charged',     roles: ['owner', 'manager'], rolesMsg: 'Only the owner or a manager settles a card charge', gate: 'owner or manager gate — SETTLE A CARD CHARGE (Admin)',
        go: function (owner) { payHub('settle', { idem: key, verdict: verdict, books: !!(plan && plan.facts && plan.facts.length) }, owner).then(function (j) {
          if (!j || !j.ok) { cardHolds.msg = '⚠ ' + ((j && j.netFail) ? ((plan && plan.facts && plan.facts.length) ? 'The hub\'s answer did not reach this tablet — nothing was booked here. The hub may already have settled it for THIS tablet: press it again here once this tablet is back online (it then books once; another tablet is refused meanwhile).' : 'The hub\'s answer did not reach this tablet — nothing was recorded here. The hub may already have settled it: press it again here once this tablet is back online.') : ((j && (j.error || (j.result && j.result.message))) || 'The hub did not record it — nothing was changed')); loadCardHolds(true); render(); return; }
          if (yes && j.alreadyBooked) { cardHolds.msg = '✓ Settled as CHARGED — it is already on the books; nothing booked again. Give this tablet a few seconds to catch up.'; loadCardHolds(true); render(); return; }    
          var done = yes ? V2.routedoor.adminCardBookPlan(vv(), x, j.result || {}, Object.assign({ by: owner.name || 'the owner', suggest: owner.role === 'manager' }, o0)) : null;
          if (done && done.refused) { cardHolds.msg = '⚠ The hub settled it as CHARGED, but nothing was booked here: ' + done.refused + ' The hub keeps the customer held and tells the owner until it is booked.'; loadCardHolds(true); render(); return; }
          for (var i = 0; done && i < done.facts.length; i++) { var fx = done.facts[i]; if (!rec(fx.type, fx.key, fx.payload, owner.id)) { cardHolds.msg = '⚠ The hub settled it as CHARGED but this tablet could not book ' + money(x.cents || 0) + ' — the hub keeps the customer held and tells the owner until it is booked'; loadCardHolds(true); render(); return; } }
          if (done && done.facts.length) syncNow();
          cardHolds.msg = yes ? '✓ Settled as CHARGED — ' + done.said : '✓ Settled as NOT charged — nothing booked';
          loadCardHolds(true); render(); }); } }); };
    if (yes && x.door === 'term' && !(x.parts && x.parts.length)) { askBox({ title: '🧾 Which orders did this card-reader sale pay for?', message: money(x.cents || 0) + ' · ' + cardHoldWords(x) + '\nA reader sale is booked only on what it paid for (each order prepaid — its hand-over then charges nothing). Several: separate them with commas.', label: 'Order number(s) — every order this sale paid for', ok: 'Next', required: true }, function (n) { ask(String(n || '').trim()); }); return; }
    ask(''); }
  /* @card @admin */
  function admCardLook(key) { cardHolds.msg = '🔎 Asking CardPointe…'; render(); var x0 = (cardHolds.list || []).filter(function (y) { return y.key === key; })[0] || {};
    payHub('resolve', { idem: key }).then(function (j) { var r = j && j.result;
      cardHolds.msg = !(r && r.fromLookUp) ? '⚠ The hub could not look it up (' + ((j && j.off) ? 'card payments are switched off' : (j && j.netFail) ? 'the hub could not be reached' : String((j && j.error) || 'no answer')) + ') — nothing is known yet; do NOT charge the card.'
        : r.bookedThere ? '⚠ ' + r.message
        : (r.status === 'approved' && r.alreadyBooked) ? '✓ CardPointe shows it APPROVED' + (r.orderid ? ' (order ' + r.orderid + ')' : '') + ' — it is already on the books; nothing to do.'
        : r.status === 'approved' ? '✓ CardPointe shows it APPROVED' + (r.orderid ? ' (order ' + r.orderid + ')' : '') + ' — it charged; ' + (r.where || (x0.state === 'unbooked' && x0.where) || 'settle it from its row below') + '.'
        : (r.status === 'unknown' || r.idempotentRefusal) ? '⚠ Still no answer — ' + (r.message || 'CardPointe could not confirm it') + '. Do NOT charge the card.'
        : '↩️ CardPointe shows it was NOT charged' + (r.message ? ' — ' + r.message : '') + '.';
      loadCardHolds(true); render(); }); }
  /* @sync @startup @admin */
  function devBuild(x) {
    try { var k = updKit(), srv = (updInfo && updInfo.build) || PAGE_BUILD, d = { appRev: x.appRev || '', oldBuild: !!x.oldBuild, oldBuildWhy: x.oldBuildWhy || '', pageAt: Number(x.pageAt) || 0 };
      return k.devBuildCell(d, srv) + (d.pageAt && (d.oldBuild || (d.appRev && d.appRev !== srv)) ? '<br><span class="muted" style="font-size:11px">' + esc(k.pageOpenFor(d)) + '</span>' : ''); } catch (e) { return '—'; }
  }
  /* @sync @startup @admin */
  function devStale() { try { return updKit().devStalePanel(); } catch (e) { return ''; } }
  /* @sync @startup @admin */
  function staleFlag() {
    try { var v = views(), e = homeWho(v); if (!(e && (e.role === 'owner' || V2.staff.can(e, 'admin', v.staff.rolePerms)))) return ''; loadHubStatus(false); return updKit().staleBuildBanner(); } catch (e2) { return ''; }
  }
  var mailCheck = '', qbCheck = '';
  /* @report @admin @owner */
  function admQbCheck(connect) { qbCheck = connect ? '🔌 Asking the hub for the QuickBooks approval link…' : '🔌 Asking QuickBooks…'; render();
    var ownerId = arguments[1]; if (connect && ownerId) pass1093['qb-connect'] = String(ownerId);
    fetch('/v2/qb', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, what: connect ? 'connect' : 'status' }) }).then(function (r) { return r.json(); })
      .then(function (j) { return connect && j && j.pin && j.door1093 ? pinRetry1093(j, '/v2/qb', { what: 'connect' }) : j; })
      .then(function (j) {
        if (connect) { if (j && j.ok && /^https:\/\/([a-z0-9-]+\.)*intuit\.com\//.test(String(j.url || ''))) { window.open(j.url, '_blank'); qbCheck = '📗 Intuit\'s approval page opened in a new tab: sign in and approve "'+V2.shop.NAME+' POS" (read-only). The link lasts 10 minutes.'; } else qbCheck = '⚠ ' + ((j && (j.error || j.refused)) || 'The hub made no link'); render(); return; }
        if (!j || j.ok === false) qbCheck = '⚠ ' + ((j && (j.error || j.refused)) || 'no answer');
        else if (j.connected) qbCheck = '✅ Connected' + (j.env === 'sandbox' ? ' (Intuit\'s test company)' : '') + (j.lastPull ? ' · last read ' + new Date(j.lastPull).toLocaleString() : '') + '. Read-only: nothing is ever written to the books.';
        else qbCheck = j.configured ? '⚠ The keys are on the hub but QuickBooks is not connected — press Connect.' : '⚠ The QuickBooks keys are not on the hub yet — run step 8 of SETUP.md.';
        render(); }, function () { qbCheck = '⚠ The hub did not answer'; render(); }); }
  /* @email @admin */
  function admMailCheck() { mailCheck = '🔌 Checking the mail server…'; render();
    fetch('/v2/email', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: S.accessToken, op: 'verify' }) }).then(function (r) { return r.json(); })
      .then(function (j) { mailCheck = j && j.ok ? '✅ Connected — the password is correct. Sending as ' + (j.from || '') + ' via ' + (j.host || '') + '. Nothing was emailed.' : '⚠ ' + ((j && (j.error || j.refused)) || 'no answer'); render(); },
        function () { mailCheck = '⚠ The hub did not answer'; render(); }); }
  /* @admin @settings @owner — Admin → Integrations, owners only and read-only */
  function admInteg(v) { loadHubStatus(false); var d = hubStat.data, e = admEmp(v);
    if (!e || e.role !== 'owner') return '<div class="card"><p>🔒 Owners only.</p></div>';
    var h = '<div class="card"><div class="row between"><h2 style="margin:0">🔐 Integrations</h2><button class="plain" data-act="adm-status">↻ Refresh</button></div><p class="muted">The secret keys (CardPointe, Twilio, e-mail) live on the hub in its own settings file — never on a tablet. This page shows whether each is there. It cannot show or change a key: 📖 <button class="plain" onclick="ownerGuide(\'password\')">how to change one</button></p>';
    if (!d) return h + '<p class="muted">' + (hubStat.err ? 'Could not ask the hub: ' + esc(hubStat.err) : 'Asking the hub…') + '</p></div>';
    var s = d.switches, row = function (label, on, note, k) { return '<tr><td>' + label + '</td><td>' + (on ? '<span class="good">ON</span>' : '<span class="muted">off</span>') + (k ? switchBtn(d, k, on) : '') + '</td><td class="muted">' + note + '</td></tr>'; }, key = function (label, set, note) { return '<tr><td>' + label + '</td><td>' + (set ? '<span class="good">set on the hub</span>' : '<span class="warn">not set</span>') + '</td><td class="muted">' + note + '</td></tr>'; };
    h += '<div class="pk-scroll"><table><tbody>' + row('📲 Texting (sending)', s.texting, 'ON is normal. Nothing is texted while it is off.', 'texting') + key('Twilio keys', s.twilioSet, 'Needed for texting in and out.') + row('📥 Texts coming in', s.inboundTexts, 'Replies, STOP / START — on when the Twilio key is on the hub.') +
      key('🏦 Card funding (the 7 AM check)', s.fundingSet, 'The CardPointe login that reads what was settled and deposited.') + key('📗 QuickBooks (read-only)', s.quickbooksSet, 'The app keys. Connected once by you; Theft Watch\'s books line reads it.') + '<tr><td colspan="3"><button class="plain" data-act="adm-qbcheck">📗 Check QuickBooks</button> <button class="plain" data-act="adm-qbconnect">Connect…</button> <span id="igQbStat" class="muted">' + esc(qbCheck) + '</span></td></tr>' +key('📦 Drop box key', s.dropboxSet, 'The box\'s own key — only when a box is installed.') +
      row('✉️ E-mail (statements, alarms)', s.email, 'ON is normal. Nothing is e-mailed while it is off: not a statement, not an alarm.', 'email') + key('Mailbox', s.emailSet, 'Needed for e-mailed statements.') + '<tr><td colspan="3"><button class="plain" data-act="adm-mailcheck">🔌 Check the mail server</button> <span id="igEmailStat" class="muted">' + esc(mailCheck) + '</span></td></tr>' +
      (V2.owncard.own() ? row('💳 Card charges', true, 'On the shop\'s own card machine (core/shop.js, CARDS): the counter types in what it answered. No reader, saved cards or pay links here.') : row('💳 Card charges', s.cards, 'The reader, cards on file and pay links. ON is normal. Nothing is charged while it is off.', 'cards') + key('CardPointe keys', s.cardpointeSet, 'Needed for card charges.')) + row('⏰ Automatic work', s.automation, 'The Tuesday reminder, a YES, the ready-text backstop, the billing day. ON is normal.', 'automation') + row('🌐 Website forms', s.publicForms, 'Pickup requests, reviews and the tracking page from the website. ON is normal. Off is the owner\'s kill switch.', 'forms') +
      row('📅 The hub\'s e-mailed jobs', s.automation && s.email, 'Needs ⏰ and ✉️ both on. The billing-day run: statements e-mailed, last month\'s sales-tax report to the accountant, the tax month stamped filed — once a month. Each evening from 7:30 the ready-text check (never told · call these · stuck bag); each morning from 7:30 the fault digest (a new fault the tablets reported; Sundays the ones still happening); on the 1st and the 25th the month-end rehearsal — these three to you only when there is something to say.') +
      row('🖨 Printing (this tablet)', printOn(), 'Set on Settings.') +
      row('🔢 The shop\'s order numbers (store-mm-dd-yy)', v.pricebook.numbering === 'v1', 'ON is normal: store-mm-dd-yy-NNNN' + (V2.shop.SWITCHED ? ', carried on since the ' + V2.shop.SWITCHED + ' switch. V2-… numbers are only for a flip-back, while the old system takes orders too, so the two never hand out the same number' : '') + '. This tablet mints in band ' + (numBand() || '— (asking the hub)') + '.') + '</tbody></table></div>' +
      (!V2.shop.SWITCHED && v.pricebook.numbering === 'v1' ? '' : '<div class="row" style="margin-top:8px"><button class="plain" data-act="adm-numbering">' + (v.pricebook.numbering === 'v1' ? 'Go back to V2-… numbers' : 'Use the shop\'s store-mm-dd-yy numbers') + '</button></div>') + '</div>';
    return h; }
  var pdSession = null, pdDoc = null;
  /* @print @settings @admin */
  function pdKit(v) { var e = admEmp(v); return V2.printdesign.kitFor(v, { window: window, document: document, can: function (r) { return admCan(v, r); }, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m); }, go: function () { pdSession = null; render(); },
    printRaw: function (text) { if (printOn()) sendToPrinter({ text: text, rack: '', qr: '', store: Number(store()) || 1, copies: 1 }, false); window.__v1modal('<h2>🖨 Test print</h2><p class="muted">' + (printOn() ? 'Sent to the printer — this is what prints.' : 'Printing is off on this tablet (Settings) — this is what would print.') + '</p><pre style="white-space:pre;font:13px/1.35 ui-monospace,monospace;overflow:auto">' + esc(text) + '</pre><div class="row"><button onclick="__pdBack()">← Back to the layout</button><button class="plain" onclick="closeModal()">Close</button></div>'); },
    onSave: saveAs(function () { return e ? e.id : null; }) }); }
