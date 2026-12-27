/* @card @hub @money — what a card did and whether it is on the books (src/server/04-card-watch.js) */
  /* @card — the saved cards' public faces as the hub holds them now */
  function cardsFold() { if (hub.view) return hub.view('cards'); if (cardsMemo.head !== hub.head) { cardsMemo.cf = cardsM.fold(require('./services').readFacts(hub)); cardsMemo.head = hub.head; } return cardsMemo.cf; }
  let cards = null;
  /* @card */
  /* @card @hub */
  function cardKit() {
    if (!cards) cards = require('./cardpointe').kit({ fs: fs, path: path, http: http, https: require('https'), dataDir: CARD_DATA,
      send: cardSend, deviceOf: function (req) { return req.v2station || 'device'; }, onRecovered: cardRecovered, booked: cardBooked,
      onResolved: function (key, r) { if (/^paylink\|/.test(String(key || ''))) links.lookedUp(String(key).slice(8), r); }, payLinkState: function (lk) { return links.payLinkState(lk); }, linkAtCounter: function (q) { return links.counterCard(q); }, linkNames: function (lk, q) { return links.linkNames(lk, q); },
      ordersOut: function (ids) { const by = ordersNow(); return ids.every(function (id) { const o = by[id]; return !!o && (o.voided || o.status === 'pickedup'); }); },
      recOpen: function (key) { const cv = hub.view ? hub.view('collections') : null; return ((cv && cv.open) || []).some(function (r) { return !!r && r.reason === 'card-unconfirmed' && r.idem === key; }); },
      customers: function () { return ((hub.view ? hub.view('customers') : null) || {}).customers || []; },
      onFault: function (where, e) { stepFailed(where, e, true); } });
    return cards;
  }
  /* @card @money @hub */
  /* @card @money @hub */
  function unmarkRecorded(runId) {
    const run = (cards && runId) ? cards.runs.get(String(runId).slice(0, 64)) : null;
    if (run && run.result && run.result.recordedByHub) delete run.result.recordedByHub;
  }
  /* @card @money @audit — a card the bank approved after its register window died */
  function cardRecovered(rec) {
    const x = rec.ctx || {}, cid = String(x.cid || '').slice(0, 64), parts = x.parts || null, cents = rec.amountCents;
    let booked = false, why = '';
    if (cid && cents > 0 && rec.orderid) {
      const p = { custId: cid, cents: cents, method: 'card', hubRecovered: true, note: 'Recovered by the hub — the register window died mid-read', cp: { orderid: String(rec.orderid).slice(0, 24), retref: String(rec.ref || '').slice(0, 40), last4: String(rec.last4 || '').replace(/\D/g, '').slice(-4) } };
      if (rec.store) { p.store = String(rec.store).slice(0, 8); p.cp.store = p.store; }
      const shopP = (parts || []).filter(function (q) { return !q.ar && !q.fee; }), arP = (parts || []).filter(function (q) { return q.ar && !q.offBal; }),
        obP = (parts || []).filter(function (q) { return q.ar && q.offBal; }), feeP = (parts || []).filter(function (q) { return q.fee; }), ps = [];
      const sum = function (l) { return l.reduce(function (s, q) { return s + q.cents; }, 0); }, cp0 = function () { return JSON.parse(JSON.stringify(p)); };
      if (arP.length || obP.length || feeP.length) {
        if (shopP.length) { const sp = cp0(); sp.cents = sum(shopP); sp.prepay = true; sp.orderId = shopP[0].orderId; if (shopP.length > 1) sp.alloc = shopP.map(function (q) { return { orderId: q.orderId, cents: q.cents }; }); ps.push({ type: 'payment.taken', payload: sp }); }
        if (arP.length) { const ap = cp0(); ap.cents = sum(arP);
          if (arP.length > 1) { ap.alloc = arP.map(function (q) { const r = { cents: q.cents, ar: true, note: 'A/R collected (Card) — recovered by the hub' }; if (q.orderId) r.orderId = q.orderId; return r; }); const wo = arP.filter(function (q) { return q.orderId; })[0]; if (wo) ap.orderId = wo.orderId; }
          else { ap.ar = true; if (arP[0].orderId) ap.orderId = arP[0].orderId; }
          ps.push({ type: 'payment.taken', payload: ap }); }
        if (obP.length) { obP.forEach(function (q) { ps.push({ type: 'charge.posted', payload: { custId: cid, cents: q.cents, orderId: q.orderId, what: 'Collected (Card) — recovered by the hub' } }); });
          const op = cp0(); op.cents = sum(obP); op.orderId = obP[0].orderId; if (obP.length > 1) op.alloc = obP.map(function (q) { return { orderId: q.orderId, cents: q.cents }; }); ps.push({ type: 'payment.taken', payload: op }); }
        if (feeP.length) { ps.push({ type: 'charge.posted', payload: { custId: cid, cents: sum(feeP), what: 'Card fee' } }); const fp = cp0(); fp.cents = sum(feeP); ps.push({ type: 'payment.taken', payload: fp }); }
        const pays = ps.filter(function (q) { return q.type === 'payment.taken'; }); if (pays.length > 1) pays.forEach(function (q, i) { q.payload.cp.part = i + 1; });
      }
      else if (parts && parts.length) { p.prepay = true; p.orderId = parts[0].orderId; if (parts.length > 1) p.alloc = parts.map(function (q) { return { orderId: q.orderId, cents: q.cents }; }); ps.push({ type: 'payment.taken', payload: p }); }
      else if (x.orderId) { p.prepay = true; p.orderId = String(x.orderId).slice(0, 64); ps.push({ type: 'payment.taken', payload: p }); }
      else { p.ar = true; ps.push({ type: 'payment.taken', payload: p }); }
      let n = 0;
      try { const reg = require('../core/registry'); ps.forEach(function (q) { const d = reg.typeDef(q.type), bad = d && d.validate ? d.validate(q.payload) : null; if (bad) throw new Error('a ' + q.type + ' would be refused: ' + bad); });
        ps.forEach(function (q) { services.record(q.type, cid, q.payload); n++; }); booked = true; }
      catch (e) { why = String((e && e.message) || e) + (n ? ' (' + n + ' of ' + ps.length + ' records were written — the rest were NOT)' : ''); if (n) booked = true; }
    } else why = !cid ? 'the charge named no customer' : 'the answer carried no CardPointe order id';
    if (!booked) unmarkRecorded(x.runId);   /* @card */
    const detail ='$' + (cents / 100).toFixed(2) + ' · ' + (x.who || x.cid || 'unknown customer') + ' · ref ' + (rec.ref || '?') +
      ' · the register window died mid-read; the dip beat the cancel and the bank APPROVED. ' + (booked && !why ? 'The hub recorded this payment — verify the order shows paid, and do NOT charge it again.' : booked ? 'The hub recorded only PART of it (' + why + ') — record the rest by hand from orphan-captures.jsonl, and do NOT charge it again.' : 'The hub could NOT record it (' + why + ') — record it by hand from orphan-captures.jsonl, and do NOT charge it again.');
    const line = { type: '⚠ Terminal capture recovered', detail: detail.slice(0, 600), cents: cents, cp: { orderid: String(rec.orderid || '').slice(0, 40), retref: String(rec.ref || '').slice(0, 40), auth: String(rec.auth || '').slice(0, 40) } };
    if (cid) line.custId = cid; if (x.orderId) line.orderId = String(x.orderId).slice(0, 64);
    try { services.record('audit.card', cid || 'counter', line); } catch (e) { console.log('  💳🚨 the recovered capture could not be written on the log (' + ((e && e.message) || e) + ') — ref ' + (rec.ref || '?')); stepFailed('the recovered card capture\'s line on the activity log (ref ' + String(rec.ref || '?').slice(0, 40) + ')', e, true); }
    console.log('  💳🚨 orphan capture ' + (booked ? 'RECORDED' : 'NOT recorded (' + why + ')') + ' ($' + (cents / 100).toFixed(2) + ' ref ' + (rec.ref || '?') + ')');
    hubNotify({ key: 'card-recovered:' + String(rec.ref || rec.orderid || '?').slice(0, 40), kind: 'card-recovered', note: 'a card the bank approved after its window died: $' + (cents / 100).toFixed(2) + ' ref ' + (rec.ref || '?') + (booked ? ' — recorded by the hub; check the order shows paid;' : ' — NOT recorded (' + why + ');') + ' do NOT charge it again' });
    if (opts.onCardRecovered) opts.onCardRecovered(rec);
  }
  const bookedMemo = new WeakMap(), watchTold = new Map(), watchTried = new Map();
  /* @card @money @hub */
  function cardBooked(orderid) {
    const pays = moneyNow().payments || []; let s = bookedMemo.get(pays);
    if (!s) { s = new Set(); pays.forEach(function (p) { if (p && p.cp && p.cp.orderid) s.add(String(p.cp.orderid)); }); bookedMemo.set(pays, s); }
    return s.has(String(orderid || ''));
  }
  /* @card @money @audit */
  function custLabel1053(cid, byId) { try { const c = byId ? byId.get(cid) : null; const nm = c ? ((c.business ? c.business + ' — ' : '') + ((c.first || '') + ' ' + (c.last || '')).trim()) : ''; return nm || String(cid); } catch (e) { return String(cid); } }
  /* @card @money @hub @audit */
  function cardWatchTick() {
    if (!cardsCfg.on && !cardsCfg.back) return;
    const K = cardKit(), now = Date.now(), jobs = [], seen = new Set(), ADM = 'Admin → Devices → 💳 Card answers being checked'; let byId = null;
    const whoOf = function (cid) { if (!byId) { byId = new Map(); try { ((hub.view ? hub.view('customers').customers : null) || []).forEach(function (c) { if (c && c.id) byId.set(c.id, c); }); } catch (e) {} } return custLabel1053(cid, byId); };
    K.idemWatched().forEach(function (x) {
      const r = x.rec, amt = '$' + ((r.amount || 0) / 100).toFixed(2), door = String(x.key).split('|')[0], where = (door === 'delivery' || door === 'monthly' || door === 'collect') ? 'its ⚠ record on the chase list, or ' + ADM : ADM;
      const tell = function (state, note) { const k = state + ':' + x.key + ':' + (r.orderid || ''); const ak = 'card-' + state + ':' + (r.orderid || String(x.key).slice(0, 80)); if (watchTold.has(k)) { if (now - watchTold.get(k) > 864e5) { watchTold.set(k, now); alertList.keep(ak, 'card-' + state, r.orderid); } return; } watchTold.set(k, now); if (alertList.keep(ak, 'card-' + state, r.orderid)) return;         hubNotify({ key: ak, kind: 'card-' + state, note: note() }); };
      seen.add(x.key);
      if (r.state === 'started') {
        if (x.inflight || now - (r.ts || 0) < 2 * 60 * 1000) return;
        const unconfirmed = function (why) { tell('unconfirmed', function () { return '💳 A card charge of ' + amt + ' for ' + whoOf(r.cid) + ' has NO confirmed answer (CardPointe order ' + r.orderid + (why ? '; ' + why : '') + '). Do NOT charge the card again — look it up in CardPointe, then settle it (the owner\'s or a manager\'s PIN): ' + where + '. The hub refuses any other card charge for this customer until then.'; }); };
        if (!K.cpConfigured()) { unconfirmed('CardPointe is not set up on this hub'); return; }
        if (now - (watchTried.get(x.key) || 0) < 10 * 60 * 1000) return;
        watchTried.set(x.key, now);
        jobs.push(K.cardResolve(x.key, 'the hub (card watch)').then(function (out) { const st = out && out.result && out.result.status; if (st !== 'approved' && st !== 'declined' && !(out && out.result && out.result.safeRetry)) unconfirmed(String((out && out.result && out.result.message) || '').slice(0, 120)); }));
        return;
      }
      if (now - (r.ts || 0) < 60 * 60 * 1000 || cardBooked(r.orderid)) return;
      const ref = r.result && (r.result.ref || r.result.retref) ? ', ref ' + (r.result.ref || r.result.retref) : '';
      const pl = door === 'paylink' ? links.payLinkState(String(x.key).slice(8)) : null;
      if (pl && pl.paid && !pl.prepay && !pl.resolved) {
        if (now - (r.ts || 0) < 24 * 60 * 60 * 1000) return;
        tell('waiting', function () { return '💳 A pay link payment of ' + amt + ' for ' + whoOf(r.cid) + ' (CardPointe order ' + r.orderid + ref + ') is paid and marked paid on its link, and still not on the books a day later. A balance link records itself while a counter tablet shows Home — open Home on one. Do NOT charge the card again: the hub refuses any other card charge for this customer until it is booked.'; }); return; }
      const fin = function () { const w = K.heldWhere({ key: x.key, state: 'unbooked', settled: r.settled || null, cid: r.cid || '' }, pl); return w.charAt(0).toUpperCase() + w.slice(1); };
      if (r.settled) { tell('unbooked', function () { return '💳 A card charge of ' + amt + ' for ' + whoOf(r.cid) + ' was settled by ' + (r.settled.by || 'a person') + ' as CHARGED (CardPointe order ' + r.orderid + ref + ') and is still not on the hub\'s books an hour later. ' + fin() + '. Do NOT charge the card again: the hub refuses any other card charge for this customer until it is booked.'; }); return; }
      if (door === 'term') { tell('unbooked', function () { return '💳 A card payment of ' + amt + ' for ' + whoOf(r.cid) + ' taken at the card READER (CardPointe order ' + r.orderid + ref + ') is still not on the hub\'s books an hour later — the counter\'s screen may have closed or lost its connection before it recorded it. Do NOT charge the customer again: the hub refuses their saved card and the card reader until it is booked. The owner or a manager books it on what the sale paid for (' + ADM + '); or — if the sale did not happen — the owner voids it in CardPointe, then 🔎 Look it up there: the hub asks CardPointe again and frees the customer\'s card.'; }); return; }
      if (door === 'paylink' && pl && pl.paid && pl.prepay) { tell('unbooked', function () { return '💳 A card link prepayment of ' + amt + ' for ' + whoOf(r.cid) + ' (CardPointe order ' + r.orderid + ref + ') is still not on the hub\'s books an hour later: ' + K.heldWhere({ key: x.key, state: 'unbooked' }, pl) + '. Do NOT charge the card again: the hub refuses any other card charge for this customer until it is booked.'; }); return; }
      if (door === 'paylink') {
        tell('unbooked', function () { return '💳 A pay link payment of ' + amt + ' for ' + whoOf(r.cid) + ' was APPROVED (CardPointe order ' + r.orderid + ref + ') and is still not on the hub\'s books an hour later. A balance link records itself while a tablet shows Home — open one; a prepay link the hub books itself. If it still is not booked, the owner or a manager books it (' + ADM + '). Do NOT charge the card again: the hub refuses any other card charge for this customer until it is booked.'; }); return; }
      tell('unbooked', function () { return '💳 A card payment of ' + amt + ' for ' + whoOf(r.cid) + ' was APPROVED (CardPointe order ' + r.orderid + ref + ') and is still not on the hub\'s books an hour later. A tablet or route phone that lost its connection sends it when it reconnects — check the device that ran it. Do NOT charge the card again: the hub refuses any other card charge for this customer until it is booked. If it never arrives: ' + K.heldWhere({ key: x.key, state: 'unbooked', cid: r.cid || '' }, pl) + '.'; });
    });
    watchTried.forEach(function (v, k) { if (!seen.has(k)) watchTried.delete(k); });
    return Promise.all(jobs.map(function (p) { return p.catch(function () {}); }));
  }
  /* @card — NO TOKEN LEAVES THE HUB */
  function noTokens(x, d) {
    if (!x || typeof x !== 'object' || (d || 0) > 5) return x;
    if (Array.isArray(x)) return x.map(function (y) { return noTokens(y, (d || 0) + 1); });
    const o = {}; Object.keys(x).forEach(function (k) { if (/^(token|account|cvv2?)$/i.test(k)) return; o[k] = noTokens(x[k], (d || 0) + 1); }); return o;
  }
  /* @card @hub — every card answer to a tablet */
  function cardSend(res, code, obj) {
    let o = obj;
    if (res && typeof res.__cardFilter === 'function') { try { o = res.__cardFilter(o); } catch (e) { o = { ok: false, error: 'The card was read, but the hub could not keep it safely — nothing was saved. Try again.' }; } }
    send(res, code, noTokens(o));
  }
  /* @card — a new card's id */
  /* @card @storage — a card read at the terminal */
  function vaultIn(ctx) {
    return function (obj) {
      const r = obj && obj.result;
      if (!(obj && obj.ok && r && r.token)) return obj;
      const id = newCardId();
      if (!vault.put(id, { token: String(r.token), exp: r.exp || '', custId: ctx.cid || ctx.custId || '', store: ctx.store == null ? '' : ctx.store })) return { ok: false, error: 'The card was read, but the hub could not keep it safely — nothing was saved. Try again.' };
      return { ok: true, result: { status: 'approved', cardId: id, last4: String(r.last4 || '').replace(/\D/g, '').slice(-4), brand: r.brand || 'Card', exp: r.exp || '' } };
    };
  }
  /* @card — the CardSecure frame at the counter */
  function frameSave(j, ctx, req, res) {
    const tok = String(j.frameToken || '').slice(0, 120), exp = String(j.exp || ctx.exp || '').replace(/\D/g, '').slice(0, 4);
    if (!tok || /^vault:/.test(tok)) { send(res, 200, { ok: false, error: 'Enter the card first' }); return; }
    if (require('./cardvault').looksLikeCardNumber(tok)) { send(res, 200, { ok: false, error: 'That is a card number, not the secure card box\'s token — the hub never keeps a card number. Nothing was saved. Type the card into the card box again.' }); return; }
    const keep = function (r, unverified) {
      const id = newCardId();
      if (!vault.put(id, { token: tok, exp: exp, custId: ctx.cid || '', store: ctx.store == null ? '' : ctx.store })) { send(res, 200, { ok: false, error: 'The hub could not keep the card safely — nothing was saved. Try again.' }); return; }
      send(res, 200, { ok: true, result: { status: 'approved', cardId: id, brand: (r && r.brand) || 'Card', last4: String((r && r.last4) || tok.slice(-4)).replace(/\D/g, '').slice(-4), exp: exp, unverified: !!unverified } });
    };
    if (j.saveAnyway === true) { keep(null, true); return; }
    const K = cardKit();
    if (!K.cpConfigured()) { send(res, 200, { ok: false, error: 'CardPointe is selected but the hub has no credentials yet. Set DCPOS_CARDPOINTE_SITE / MID / USER / PASS (and _ENV) on the hub, then restart it. Until then, use the Simulator.' }); return; }
    const cvv = String(j.cvv || '').replace(/\D/g, '').slice(0, 4);
    K.cpAuthCapture(tok, 0, { store: ctx.store, capture: 'N', expiry: exp, cvv2: cvv || undefined, cof: 'C', cofscheduled: 'N', ecomind: 'E', name: ctx.name || undefined, postal: ctx.postal || undefined, cid: ctx.cid || '' }).then(function (r) {
      K.cardLog('save-card', req.v2station || 'device', ctx, r, { via: 'frame save', cid: ctx.cid });
      if (r && r.status === 'approved') { keep(r, false); return; }
      send(res, 200, noTokens({ ok: false, result: { status: (r && r.status) || 'error', message: (r && r.message) || '', requestRejected: r && r.requestRejected }, error: (r && r.message) || 'declined' }));
    });
  }
  const moneyMemo = { head: -1, mf: null };
  /* @money @hub — the hub's money as its facts fold now */
  function moneyNow() { if (hub.view) return hub.view('money'); if (moneyMemo.head !== hub.head) { moneyMemo.mf = require('../aggregates/money').fold(hub.facts());     moneyMemo.head = hub.head; } return moneyMemo.mf; }
