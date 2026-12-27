/* @card @money @customer — running a card, cards on file, and payment links (src/app/47-cards-and-links.js) */
  /* @card @money @screen */
  function ownHeldAsk(action, body) {
    var cid = V2.owncard.own() && action === 'charge' && (cardHolds.list || []).length && body && body.context && body.context.cid, same = {}, x = null;
    if (cid) { same[cid] = 1; var g = V2.ar.payerGroups(views().customers); Object.keys(g).forEach(function (p) { var all = [p].concat(g[p]); if (all.indexOf(String(cid)) >= 0) all.forEach(function (id) { same[id] = 1; }); }); x = cardHolds.list.filter(function (y) { return same[y.cid]; })[0]; }
    if (!x || window.confirm('An earlier card charge of ' + money(x.cents || 0) + ' for this customer or their account, on the old reader, has no final answer yet. It may have gone through.\n\nCheck it first: Admin → Devices → Card answers being checked.\n\nRun the card again anyway?')) return null;
    return { ok: false, off: true, error: 'Not run. Check the earlier charge first: Admin → Devices → Card answers being checked.' };
  }
  /* @card @money @hub */
  function payHub(action, body, who) {
    var held1113 = ownHeldAsk(action, body); if (held1113) return Promise.resolve(held1113);
    var mine = V2.owncard.station(function (h) { cardBox(h); if (h) document.body.appendChild(document.getElementById('cardbox'));   }).answer(action, body); if (mine) return mine;
    var go = function (g) { return fetch('/v2/pay/' + action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ access: S.accessToken, provider: 'cardpointe' }, body, g ? { grant: g } : {})) }); };
    return (who && who.id ? grantNow(who.id).then(go) : go(null))
      .then(function (r) { return r.json(); }).catch(function (e) { return { netFail: true, error: String((e && e.message) || e) }; }).then(function (j) { if (action === 'charge') { try { linkOffSaid1102(j); } catch (e) {   } } return j; });
  }
  /* @card @customer @screen */
  function linkOffSaid1102(j) { if (!j || !j.linkOff || j.ok) return; var n = Number(j.linkOff.n) || 1; toast('🔗 Their pay link' + (n > 1 ? 's' : '') + ' (' + money(Number(j.linkOff.cents) || 0) + ') ' + (n > 1 ? 'were' : 'was') + ' turned off when you ran the card. If they still want to pay online, send a new one.', true); }
  /* @card @render — the card box on screen */
  function cardBox(html) {
    var box = document.getElementById('cardbox'); if (!box) { box = document.createElement('div'); box.id = 'cardbox'; document.body.appendChild(box); }
    box.className = html ? 'pin-back' : ''; box.innerHTML = html ? '<div class="card pin-card" role="dialog" aria-modal="true" style="text-align:center">' + html + '</div>' : '';
  }
  /* @card @money — THE ONE READER DOOR */
  function cardRunK(v) {
    return V2.cardrun.kitFor(v || views(), { window: window, store: store(), hub: payHub, modal: function (h) { cardBox(V2.cardrun.boxHtml(h)); }, clearBox: function () { cardBox(''); },
      toast: function (m) { toast(m, /^(⚠|⛔|❌)/.test(String(m))); }, confirm: function (m) { return window.confirm(m); }, off: function (m) { cardBox(''); toast(m, true); },
      boxOpen: function () { var b = document.getElementById('cardbox'); return !!(b && b.innerHTML); },
      onLog: function (f) { rec(f.type, f.key, f.payload); syncNow(); } });
  }
  /* @card @money — a card at the reader for this sale */
  function runCard(cents, opts) {
    var st = store();
    return new Promise(function (done) { cardRunK().run(cents, Object.assign({}, opts || {}, { onApproved: function (res) { cardBox(''); res.store = st; done(res); } })); });
  }
  /* @card @money */
  function cardFeeOf(v, cents) { var f = v.pricebook.cardFee; if (!f || !f.enabled) return 0; var pct = Math.min(3, Math.max(0, Number(f.pct) || 0)); return Math.round((cents / 100) * pct); }
  /* @pickup @money — the Pickup box's buttons */
  function pkAct(act, b) {
    var p = pk, id = b.dataset.id;
    if (act === 'pk-tick') { var v0 = views(), o0 = orderById(v0, id); if (!o0) return; if (o0.status === 'ready' && o0.laterPickup) { act = 'pk-keep'; } else { if (o0.status === 'ready') { if (p.excl[id]) delete p.excl[id]; else p.excl[id] = true; } else if (p.pre[id]) delete p.pre[id]; p.mode = null; render(); return; } }
    if (act === 'pk-pre') { if (p.pre[id]) delete p.pre[id]; else p.pre[id] = true; p.mode = null; render(); return; }
    if (act === 'pk-keep') { var vK = views(), oK = orderById(vK, id); if (!oK || oK.voided || oK.status !== 'ready') return; var pK = pkFor(oK.custId); pK.keep = pK.keep || {}; if (pK.keep[id]) delete pK.keep[id]; else { pK.keep[id] = 1; delete pK.excl[id]; } pK.mode = null; render(); return; }
    if (act === 'pk-later') { var pL = pkFor(id), vL = views(), cL = vL.customers.filter(function (x) { return x.id === id; })[0]; if (pL.later || (cL && pkLists(cL, vL).later)) { pL.later = false; pL.keep = {}; } else pL.later = true; pL.mode = null; render(); return; }
    if (act === 'pk-stillitems') { window.__disc = window.__disc || {}; var dk = b.dataset.k || 'stillitems'; window.__disc[dk] = !window.__disc[dk]; render(); return; }
    if (act === 'pk-ar') { var sm = pkArSelMap(p.cid); if (sm[id] === false) delete sm[id]; else sm[id] = false; p.mode = null; render(); return; }
    if (act === 'pk-argrp') {
      var va = views(), ca = va.customers.filter(function (x) { return x.id === p.cid; })[0], A = ca ? pkArSel(ca, va) : null; if (!A || !A.S1) return;
      var sm2 = pkArSelMap(p.cid), gk = b.dataset.key, all = A.S1.rows.map(function (r) { return r.o.id; }).concat(A.S1.otherAll > 0.005 ? ['__other'] : []), gg = A.k.arcStmtGroups(A.kc);
      var gids = gk === 'all' ? all : gk === 'cur' ? gg.current : ((gg.stmts.filter(function (s) { return s.key === gk; })[0] || {}).ids || []);
      var gon = gids.length > 0 && gids.every(function (x) { return sm2[x] !== false; });
      gids.forEach(function (x) { if (gon) sm2[x] = false; else delete sm2[x]; }); p.mode = null; render(); return; }
    if (act === 'pk-arcollect') { var sel0 = Object.assign({}, pkArSelMap(id)); owedCollect(id); owedW.__arcSel = sel0; render(); return; }
    if (act === 'pk-mode' && b.dataset.mode === 'cash') { chkArmed = null; pkCashBox(p.cid); return; }
    if (act === 'pk-mode') { p.mode = b.dataset.mode || null; chkArmed = null; render(); var fi = byName(document.querySelector('form[data-form=pkcash]'), 'got') || byName(document.querySelector('form[data-form=pkcheck]'), 'no'); if (fi) { fi.focus(); if (fi.select) fi.select(); } return; }
    if (act === 'pk-got') { var gi = byName(document.querySelector('form[data-form=pkcash]'), 'got'); if (gi) gi.value = (Number(b.dataset.c) / 100).toFixed(2); return; }
    if (act === 'pk-now') {
      var vn = views(), on = orderById(vn, id); if (!on || on.voided || on.status === 'pickedup' || on.status === 'ready') return;
      if (spotGate(on.id)) return;
      if (!confirm('Check out ' + on.number + ' now — it shows "' + statusWord(on) + '" (not marked ready).\n\nThis marks it ready so you can hand it off and take payment. Use only if the order is physically done and here.')) return;
      if (rec('order.ready', on.id, { orderId: on.id, where: 'AT COUNTER', note: 'checked out at pickup (was ' + on.status + ')' })) toast('✅ ' + on.number + ' is ready at the counter — it is in this sale');
      render(); syncNow(); return;
    }
    if (act === 'pk-split') { window.pkSplitAsk(id); return; }
    if (act === 'pk-link') { pkLinkAsk(id); return; }
    if (act === 'pk-pay') {
      var how = b.dataset.how, vp = views(), c2 = vp.customers.filter(function (x) { return x.id === id; })[0]; if (!c2) return;
      if (how !== 'card') { pkComplete(id, how, null, 0); return; }
      var L2 = pkLists(c2, vp), pl = pkPlan(c2, vp, 'card'); if (pl.refused) { toast(pl.refused, true); return; }
      if (!(pl.open > 0) && (b.dataset.later === '1' || L2.later)) { toast('✓ Already paid — nothing was charged, and nothing was handed over: the clothes stay where they hang'); render(); return; }
      if (!(pl.open > 0)) { pkComplete(id, 'cash', null, 0); return; }
      var fee = cardFeeOf(vp, pl.open), pre = cardPlanRefusal(pl.facts, fee, id); if (pre) { toast('❌ This sale could not be recorded (' + pre + ') — nothing was charged', true); return; }   /* @card */
      if (pl.ar && b.dataset.ok == null) { window.__v1modal('<h2>💳 Charge ' + money(pl.open + fee) + '?</h2><p>The clothes <b>' + money(pl.open - pl.ar) + '</b> and their account invoices <b>' + money(pl.ar) + '</b>' + (fee ? ' · card fee ' + money(fee) : '') + (b.dataset.entry === 'keyed' ? '<br>⌨️ Key the card on the reader\'s keypad (over the phone)' : '') + '</p><div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green big" data-cid="' + esc(id) + '" data-entry="' + (b.dataset.entry === 'keyed' ? 'keyed' : '') + '" data-cents="' + (pl.open + fee) + '" onclick="closeModal();pkPayGo(this.dataset.cid,this.dataset.entry,Number(this.dataset.cents))">💳 Charge ' + money(pl.open + fee) + ' ▶</button></div>'); return; }
      if (b.dataset.ok != null && Number(b.dataset.ok) !== pl.open + fee) { toast('⚠ The amount changed since you opened it — check the screen and try again', true); render(); return; }
      runCard(pl.open + fee, { cid: id, orderId: L2.sel[0].id, who: custName(c2), parts: pkCardParts(pl, fee), entry: b.dataset.entry === 'keyed' ? 'keyed' : undefined }).then(function (res) { if (!res) return; res.cents = pl.open + fee; res.entry = b.dataset.entry === 'keyed' ? 'keyed' : 'reader';   pkComplete(id, 'card', res, fee); });
    }
  }
  var cardsHub = { on: false, site: '', env: 'uat', at: 0 };
  /* @card — is card-on-file ON at the hub */
  function loadCardsHub() { if (!S || !S.accessToken) return; cardsHub.at = Date.now(); if (V2.owncard.own()) loadCardHolds(false);
    payHub('status', {}).then(function (j) { var was = cardsHub.on;
      if (j && j.ok) { cardsHub.on = true; cardsHub.site = j.site || ''; cardsHub.env = j.env || 'uat'; window.__payHub = { cardpointe: !!j.cardpointe, site: cardsHub.site, env: cardsHub.env }; }
      else if (j && j.off) { cardsHub.on = false; window.__payHub = null; }
      if (was !== cardsHub.on) syncRepaint(); }); }
  /* @card — this tablet's /api/ calls */
  function hubFetch(url, init) { init = init || {}; var h = Object.assign({}, init.headers || {}); delete h['x-dcpos-key']; h['x-dcpos-token'] = S.accessToken; return fetch(url, Object.assign({}, init, { headers: h })); }
  /* @card @audit */
  var COF_SHOWN = ['Card saved', 'Card removed', 'Card verified', 'Card verified ($0)', 'Card verified by charge', 'Card on file declined', 'Card on file charge', 'Paid by link', 'Monthly auto-charge', 'Needs collection'];
  /* @card */
  function cofKit(v, as) {
    v = v || views(); var me = as || (op ? V2.employees.emp(v.staff, op.empId) : null), tk = V2.texts.kitFor(v.pricebook, [], [], null);
    return V2.cardonfile.kitFor(v, { till: logFold('till'), collections: logFold('collections'), store: store(), isOwner: !!(me && me.role === 'owner'),
      can: function (r) { return !!me && V2.staff.can(me, r, v.staff.rolePerms); }, empName: function () { return (me && me.name) || ''; },
      modal: function (h) { window.__v1modal(cofDoors(h)); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m, /^(⚠|🔒|❌)/.test(m)); }, confirm: function (m) { return window.confirm(m); },
      go: window.go, render: function () { render(); }, val: function (id) { var el = document.getElementById(id); return el ? String(el.value || '') : ''; }, askText: function (o, cb) { pkAskText(o, cb); },
      window: window, document: document, customerCard: function (cid) { window.closeModal(); window.customerCard(cid); }, denyMsg: function () { toast('🔒 Not allowed for your role', true); },
      cardsOn: cardsHub.on, payHub: cardsHub, fetch: hubFetch,
      hub: function (action, body) { if (action === 'charge' && body) window.__cofCents = Math.round(Number(body.amount) || 0); return payHub(action, body); },
      onSave: saveAs(function () { return me ? me.id : null; }),
      onErase: function (ids) { grantNow(me && me.id).then(function (g) { ids.forEach(function (id) { fetch('/v2/cards/erase', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: S.accessToken, cardId: id }, g ? { grant: g } : {})) }).then(function (r) { return r.json(); })
        .then(function (j) { if (j && j.pin) toast('🔒 ' + (j.error || 'A manager\'s PIN is needed to remove a saved card'), true); }).catch(function () {}); }); }); },
      payCardResult: function (cid, res, sc) { cofPickupDone(cid, res, sc); }, pickupDue: function (cid) { var d = pkDueNow(cid); return d && d.open ? d.open / 100 : 0; },
      pickupArCents: function (cid, charged) { var d = pkDueNow(cid); return !d || d.refused ? undefined : d.open > d.ar ? d.ar : charged; },
      pickupSelected: function (cid) { if (cofSaleDone === cid) { cofSaleDone = null; return []; } var vx = views(), c = vx.customers.filter(function (x) { return x.id === cid; })[0]; if (!c) return []; var A = pkArSel(c, vx); return pkLists(c, vx).sel.concat(A && A.S1 ? A.S1.sel.map(function (r) { return { id: 'ar:' + r.o.id }; }).concat(A.S1.other > 0.005 ? [{ id: 'ar:other' }] : []) : []); },
      creditToOrders: function () { return 0; },
      payStore: function () { return Number(store()) || 1; }, homeStore: function () { return Number(store()) || 1; }, uid: function () { return uid('cd'); },
      smsToNum: function (c) { return tk.smsToNum(c); }, smsGreetName: function (c) { return tk.smsGreetName(c); }, errNote: function () {},
      cardOkAt: function (card, cid) { return cofOkAt(v)(card, cid); },
      logEvent: function (type, detail) { if (COF_SHOWN.indexOf(String(type)) >= 0) return; rec('audit.logged', 'station', { job: 'station', type: String(type).slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }, me ? me.id : null); } });
  }
  /* @card @money */
  function cofOkAt(v) { return V2.cardonfile.cardOkAtOf(foldOnce('money'), v.cards, v.customers); }
  /* @card */
  var cofPureK = null; function cofPure() { return cofPureK || (cofPureK = V2.cardonfile.kit({ window: window, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); } })); }
  /* @card */
  function cofDoors(h) { var m = /onclick="addCardOnFileTerminal\('([^']*)','keyed'\)"[^]*?<\/button>/.exec(String(h)); if (!m || !cardsHub.site) return h; var at = m.index + m[0].length;
    return h.slice(0, at) + '<button class="btn" style="padding:14px" onclick="addCardOnFileIframe(\'' + m[1] + '\')">⌨️ Typed on this screen — into <b>CardSecure\'s secure box</b></button>' + h.slice(at); }
  /* @card @pickup */
  function cofPickupDone(cid, res, sc) { if (!res || res.status !== 'approved') return; var fee = Math.round((Number(sc) || 0) * 100), cents = Number(window.__cofCents) || 0; window.__cofCents = null; window.closeModal();
    if (pkComplete(cid, 'card', { orderid: res.orderid, ref: res.ref, last4: res.last4, brand: res.brand, cents: cents }, fee)) cofSaleDone = cid; }
  var cofSaleDone = null;
  /* @card @customer — the customer card's 💳 Cards on file */
  function cardsPanel(c, v) {
    if (!cardsHub.on && !((v.cards && v.cards.byCust[c.id]) || []).length) return '';
    var k = cofKit(v), kc = k.custById[c.id]; if (!kc) return '';
    var h = k.custCardsHtml(kc, c.id), cards = kc.cards || [], i = 0, j = 0;
    if (cardsHub.on) h = h.replace(/<div class="right">/g, function (m0) { var cd = cards[i++]; return (cd && !cd.default) ? m0 + '<button class="btn" onclick="cardSetDefault(' + jsArg(c.id) + ',' + jsArg(cd.id) + ')">★ Default</button> ' : m0; }).replace(/<div class="right">/g, function (m0) { var ce = cards[j++]; return ce ? m0 + '<button class="btn" onclick="cardEdit(' + jsArg(c.id) + ',' + jsArg(ce.id) + ')">✏️ Edit</button> ' : m0; });
    else h = h.replace(/<button class="btn" onclick="chargeCardOnFile\([^)]*\)">Charge balance<\/button> /g, '').replace(/<button class="back" onclick="removeCardOnFile\([^)]*\)">🗑<\/button>/g, '');
    return '<div class="card v1rep">' + h + (cardsHub.on ? '' : '<p class="muted" style="margin:6px 0 0">💳 Card on file is switched off on the hub — no card can be added, tested, charged or removed. Ask the owner to turn card payments back on.</p>') + '</div>';
  }
  /* @card @pickup */
  function cofTenderBtn(c, v, due, main) {
    if (!cardsHub.on) return ''; var k = cofKit(v), kc = k.custById[c.id], hc = kc ? k.defaultCard(kc) : null; if (!hc || !hc.token) return '';
    var sc = cardFeeOf(v, due) / 100;
    var cw = V2.cardonfile.cardWarnHtml(hc, function () { return cofOkAt(v)(hc, c.id); }); if (cw) cw = '<div style="flex:1 1 100%">' + cw + '</div>';
    if (main) return cw + '<button class="go big pk-cof-main" onclick="payCardOnFileAtPickup(' + jsArg(c.id) + ',' + jsArg(hc.id) + ',' + sc + ')">💳 Charge card on file ' + esc(k.payCardBrandMask(hc)) + (hc.unverified ? ' ⚠' : '') + ' · ' + money(due + Math.round(sc * 100)) + '</button>';
    return cw + '<button class="btn" style="background:#11314f;color:#fff" onclick="payCardOnFileAtPickup(' + jsArg(c.id) + ',' + jsArg(hc.id) + ',' + sc + ')">💳 On file ' + esc(k.payCardBrandMask(hc)) + (hc.unverified ? ' ⚠' : '') + ' · ' + money(due + Math.round(sc * 100)) + '</button>';
  }
  ['addCardOnFile', 'addCardChoose', 'addCardOnFileIframe', 'addCardOnFileIframeRun', 'verifyCardOnFile', 'cofPreflight', 'chargeCardOnFile', 'chargeCardOnFileRun', 'payCardOnFileAtPickup', 'payCardOnFileAtPickupGo', 'cardOnFileDeclined', 'cardLinkRequest', 'cardLinkSend', 'payLinkAsk', 'payLinkSend']
    .forEach(function (n) { window[n] = function () { var k = cofKit(); return k[n].apply(null, arguments); }; });
  /* @card @permission */
  window.removeCardOnFile = function (cid, cardId) { pinAsk({ title: '🗑 Remove this saved card', sub: 'A manager\'s PIN takes the card off file. Its number is erased from the hub and cannot be charged again.', ok: 'Remove the card', need: 'admin', gate: 'remove a saved card', go: function (emp) { grantNow(emp.id).then(function () { cofKit(views(), emp).removeCardOnFile(cid, cardId); }); } }); };
  /* @card @customer */
  window.addCardOnFileTerminal = function (cid, entry) { window.__cofCid = cid; return cofKit().addCardOnFileTerminal(cid, entry); };
  /* @card */
  window.cpIframeClose = function () { cofKit().cpIframeClose(); };
  /* @card */
  window.cardSaveUnverified = function (cid, tok, exp) { payHub('frame-save', { frameToken: tok, exp: exp, saveAnyway: true, context: { cid: cid, store: store() } }).then(function (j) {
    var r = V2.cardonfile.resultOf(j); if (r.status !== 'approved' || !r.cardId) { toast('⚠ ' + (r.message || 'The card was not saved'), true); return; }
    window.__vaultIds = window.__vaultIds || {}; window.__vaultIds[tok] = r.cardId; cofKit().cardSaveUnverified(cid, tok, exp); }); };
  /* @card @customer — the customer's default card */
  window.cardSetDefault = function (cid, cardId) { if (!cardsHub.on) { toast('💳 Card on file is switched off on the hub — nothing was changed', true); return; } if (rec('card.defaulted', cid, { custId: cid, cardId: cardId })) toast('★ Default card set — the one a charge uses'); syncNow(); window.customerCard(cid); };
  /* @card @customer */
  function cardFaceOf(cid, cardId) { var c0 = views().cards; return ((c0 && c0.byCust[cid]) || []).filter(function (x) { return x.id === cardId; })[0] || null; }
  /* @card @customer */
  window.cardEdit = function (cid, cardId) { var cd = cardFaceOf(cid, cardId); if (!cd || !cardsHub.on) { toast(cd ? '💳 Card on file is switched off on the hub — nothing was changed' : 'That card is no longer on file', true); return; } window.__v1modal(V2.cardedit.faceBox(cd, cid)); };
  /* @card @customer @fact */
  window.cardEditSave = function (cid, cardId) {
    var cd = cardFaceOf(cid, cardId), val = function (x) { var el = document.getElementById(x); return el ? el.value : ''; }; if (!cd) { toast('That card is no longer on file', true); return; }
    var r = V2.cardedit.faceEdit(cd, { exp: val('ce-exp'), label: val('ce-label'), zip: val('ce-zip') }, Date.now()); if (r.refused) { toast(r.refused, true); return; } if (r.same) { toast('Nothing changed'); return; }
    pinAsk({ title: '✏️ Change a saved card', sub: r.words, ok: 'Save these details', gate: 'change a saved card', go: function (emp) {
      if (rec('card.edited', cid, { custId: cid, cardId: cardId, set: r.set, log: { type: 'Card changed', detail: r.words } }, emp.id)) { toast('✏️ Saved.' + (r.set.exp ? ' Tap 🔍 Test to ask the bank about the new date.' : '')); syncNow(); window.closeModal(); window.customerCard(cid); } } }); };
