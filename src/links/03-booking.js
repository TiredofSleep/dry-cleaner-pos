/* @money @card @hub — a paid link goes on the books, once (src/links/03-booking.js) */
  /* @money @fact */
  function badFact(facts) { const reg = require('../core/registry'); for (let i = 0; i < facts.length; i++) { const f = facts[i], d = reg.typeDef(f.type), bad = !d ? 'no such record' : (d.validate ? d.validate(f.payload || {}) : null); if (bad) return 'a ' + f.type + ' would be refused: ' + bad; } return ''; }
  /* @money @fact @hub — every fact in ONE commit of the hub's own station */
  function recordAll(facts, evs) { if (typeof o.recordBatch === 'function') return o.recordBatch(facts, evs); let n = 0; facts.forEach(function (f) { const e = o.record(f.type, f.key, f.payload); if (evs) evs.push(e); n++; }); return n; }
  /* @hub @storage */
  function storeBad() { if (o.hub.persistError && typeof o.hub.retrySave === 'function') { try { o.hub.retrySave(); } catch (e) {} } return !!(o.hub.persistError || o.hub.storeUnreadable || o.hub.readError); }
  /* @hub @storage */
  function allHeld(evs) { if (typeof o.held !== 'function') return true; return (evs || []).length > 0 && evs.every(function (e) { return o.held(e); }); }
  /* @money @card @hub — a paid link the hub has booked */
  function bookedAs(rec, how) { delete whyNot[rec.k]; rec.resolved = true; rec.resolvedAt = now(); rec.bookedByHub = true; rec.booked = how; k.savePaylinks(); }
  /* @money @card @error — a paid prepay link the hub could not book yet */
  function unbooked(rec, why) {
    console.log('  💳🚨 paylink ' + rec.k + ' paid but not booked yet: ' + why);
    whyNot[rec.k] = String(why || '').slice(0, 200);
    if (told[rec.k]) return; told[rec.k] = 1;
    if (o.notify) o.notify({ key: 'paylink-unbooked:' + rec.k, kind: 'paylink-unbooked', note: (rec.name || rec.cid) + ' paid a card link (' + money$(rec.amount) + ', ref ' + (rec.ref || '?') + ') but the hub could not book it yet (' + why + '). Until it does the orders read unpaid — do NOT take their money again and do NOT charge the link again; the hub tries again every 2 minutes and at its next start.' });
  }
  /* @money — cents as a person reads them */
  function money$(c) { return '$' + ((Number(c) || 0) / 100).toFixed(2); }
  /* @money @card @credit @fact — the link's facts as it was CHARGED */
  function snapFacts(rec, cid) {
    const out = [];
    (rec.snap || []).forEach(function (s) { if ((s.credit || 0) > 0) out.push({ type: 'credit.earmarked', key: cid, payload: { custId: cid, orderId: String(s.id), cents: s.credit } }); });
    (rec.snap || []).forEach(function (s) { if ((s.open || 0) > 0) out.push({ type: 'payment.taken', key: cid, payload: { custId: cid, cents: s.open, method: 'card', orderId: String(s.id), prepay: true, full: true } }); });
    return out;
  }
  /* @money @card @credit @hub — THE HUB BOOKS A PAID PREPAY LINK, once */
  function bookPrepay(rec) {
    if (!rec || !rec.prepay || rec.status !== 'paid' || rec.resolved) return null;
    const u = unheld[rec.k];
    if (u) {
      if (!allHeld(u.evs) && typeof o.reoffer === 'function' && !storeBad()) { try { o.reoffer(); } catch (e) {} }
      if (!allHeld(u.evs)) return 'pending';
      delete unheld[rec.k]; return booked(rec, u.how, u.why);
    }
    if (storeBad()) { unbooked(rec, 'the hub\'s store refuses writes'); return 'pending'; }
    const cid = String(rec.cid || '').slice(0, 64), cpo = cpOrderOf(rec), st = (rec.store == null || rec.store === '') ? null : String(rec.store).slice(0, 8);
    const cp = { orderid: cpo, retref: String(rec.ref || '').slice(0, 40), last4: String(rec.last4 || '').replace(/\D/g, '').slice(-4) };
    if (rec.brand) cp.brand = String(rec.brand).slice(0, 20); if (rec.auth) cp.auth = String(rec.auth).slice(0, 40); if (st) cp.store = st;
    let F = null, facts = null, why = '';
    try { F = linkFolds(); } catch (e) { why = 'the hub could not read what it holds (' + String((e && e.message) || e).slice(0, 120) + ')'; }
    if (F && F.money.payments.some(function (p) { return p.cp && String(p.cp.orderid) === cpo; })) { bookedAs(rec, 'already'); return 'already'; }
    if (F) {
      try {
        const snap = rec.snap || [], cr = snap.reduce(function (t, s) { return t + (s.credit || 0); }, 0), open = snap.reduce(function (t, s) { return t + (s.open || 0); }, 0);
        why = prepayMoved(rec, prepayNow(rec, F));
        if (!why && open + (rec.fee || 0) !== Math.round(Number(rec.amount) || 0)) why = 'the link\'s own record does not add up';
        if (!why && cr > prepayM.creditFree(cid, F.money, F.orders)) why = 'the store credit it counted on was spent';
        if (!why) {
          facts = snapFacts(rec, cid);
          facts.forEach(function (f) { if (f.type !== 'payment.taken') return; f.payload.cp = Object.assign({}, cp); f.payload.note = 'Prepaid by card link'; if (st) f.payload.store = st; });
          if ((rec.fee || 0) > 0) {
            facts.push({ type: 'charge.posted', key: cid, payload: { custId: cid, cents: rec.fee, what: String((F.book.cardFee && F.book.cardFee.label) || 'Card fee').slice(0, 80) } });
            const fp = { custId: cid, cents: rec.fee, method: 'card', cp: Object.assign({}, cp) }; if (st) fp.store = st; facts.push({ type: 'payment.taken', key: cid, payload: fp });
          }
          facts = moneyM.oneChargeFacts(facts);
          const bad = badFact(facts); if (bad) { why = bad; facts = null; }
        }
      } catch (e) { why = 'the plan could not be worked out (' + String((e && e.message) || e).slice(0, 120) + ')'; facts = null; }
    }
    const loud = !facts, amt = money$(rec.amount);
    if (loud) {
      const pay = { custId: cid, cents: Math.round(Number(rec.amount) || 0), method: 'card', ar: true, note: 'Paid by link — NEEDS ALLOCATION', cp: Object.assign({}, cp) }; if (st) pay.store = st;
      const detail = (rec.name || cid) + ' prepaid ' + amt + ' by card link (ref ' + (rec.ref || '?') + ', CardPointe order ' + cpo + ') for ' + ((rec.snap || []).map(function (s) { return s.number || s.id; }).join(', ') || 'their orders') + ', but ' + why + '. The money is booked on their account; apply it to the right orders by hand — no "prepaid" text was sent.';
      facts = [{ type: 'payment.taken', key: cid, payload: pay }, { type: 'money.logged', key: cid, payload: { title: '⚠ PAID BY LINK — NEEDS ALLOCATION', detail: detail.slice(0, 600), custId: cid, alarm: true } }];
      const bad2 = badFact(facts);
      if (bad2) { unbooked(rec, 'it could not be booked at all (' + bad2 + ') — record it by hand from pay-links.json'); return 'pending'; }
    }
    const how = loud ? 'needs-allocation' : 'prepaid', evs = [];
    try { recordAll(facts, evs); }
    catch (e) { if (evs.length) unheld[rec.k] = { evs: evs, how: how, why: why }; unbooked(rec, 'its records were refused (' + String((e && e.message) || e).slice(0, 120) + ')' + (evs.length ? ' — only ' + evs.length + ' of ' + facts.length + ' were written: a person must check the customer\'s money' : '')); return 'pending'; }
    if (!allHeld(evs)) { unheld[rec.k] = { evs: evs, how: how, why: why }; unbooked(rec, 'the hub\'s store did not take its records'); return 'pending'; }
    return booked(rec, how, why);
  }
  /* @money @card @sms @hub — a prepay link's records HELD by the hub */
  function booked(rec, how, why) {
    bookedAs(rec, how);
    if (told[rec.k] && o.notify) o.notify({ key: 'paylink-unbooked:' + rec.k, kind: 'paylink-unbooked', note: (rec.name || rec.cid) + '\'s card link (' + money$(rec.amount) + ', ref ' + (rec.ref || '?') + ') is booked now (' + how + ') — nothing more to do for it.' });
    if (how === 'needs-allocation') { if (o.notify) o.notify({ key: 'paylink-needs-allocation:' + rec.k, kind: 'paylink-needs-allocation', note: (rec.name || rec.cid) + ' prepaid ' + money$(rec.amount) + ' by card link but ' + why + ' — booked on the account as NEEDS ALLOCATION; no "prepaid" text was sent' }); return how; }
    try { converge([rec]); } catch (e) { console.log('  💳 paylink ' + rec.k + ': the bags could not be carried yet (' + ((e && e.message) || e) + ') — the 2-minute tick tries again'); fault('carrying a card link\'s money onto its bags', e, true); }
    try { prepaidText(rec); } catch (e) { console.log('  📲 paylink ' + rec.k + ': the prepaid text could not go (' + ((e && e.message) || e) + ')'); fault('the "your order has been prepaid" text', e, false); }
    return 'prepaid';
  }
  /* @hub @card — the prepay links the hub booked as the prepay in the last 45 days */
  function recentBooked() { const t = now(); return k.links().pay.filter(function (r) { return r && r.prepay && r.booked === 'prepaid' && t - (r.resolvedAt || 0) < LINK_WATCH_MS; }); }
  /* @money @order — how much is held on an order that has bags to give it to */
  function holds(money, id) { const x = (money.orders || {})[id], em = (money.earmarks || {})[id]; return !!((x && x.deposit > 0) || (em && em.cents - em.drawn > 0)); }
  /* @money @split @card @credit @hub — the hub carries what it booked onto the bags assembly made */
  function converge(recs, opts) {
    opts = opts || {}; if (storeBad()) return 0;
    const list = (recs || recentBooked()).filter(function (r) { return r && r.prepay && r.booked === 'prepaid'; }); if (!list.length) return 0;
    let made = 0, F = null, dirty = false;
    for (let round = 0; round < 4; round++) {
      F = linkFolds(); const by = Object.create(null), facts = [], done = Object.create(null); F.orders.forEach(function (x) { by[x.id] = x; });
      list.forEach(function (rec) { (rec.snap || []).forEach(function (s) {
        const o0 = by[s.id]; if (!o0) return;
        const fam = prepayM.linkFamily(o0, by, s.kids || 0), ids = fam.map(function (x) { return x.id; });
        if (ids.some(function (id) { return (rec.fam || []).indexOf(id) < 0; })) { rec.fam = Array.from(new Set((rec.fam || []).concat(ids))).slice(0, 200); dirty = true; }
        fam.forEach(function (m) {
          if (done[m.id] || m.voided || !holds(F.money, m.id)) return;
          const kidIds = m.id === o0.id ? (m.childOrders || []).slice(s.kids || 0) : (m.childOrders || []); if (!kidIds.length) return;
          const split = m.status === 'split'; if (opts.splitOnly && !split) return;
          const f = prepayM.carryPlan(m, kidIds.map(function (id) { return by[id]; }).filter(Boolean), F.money, split); if (!f.length) return;
          done[m.id] = true; f.forEach(function (x) { facts.push(x); });
        });
      }); });
      if (!facts.length) break;
      const bad = badFact(facts); if (bad) { if (o.notify) o.notify({ key: 'paylink-carry:' + bad.slice(0, 60), kind: 'paylink-carry', note: 'A card link\'s money could not follow its clothes into their bags (' + bad + ') — check the bags of ' + list.map(function (r) { return (r.snap || []).map(function (s) { return s.number || s.id; }).join(', '); }).join('; ') + ' before they are handed over.' }); break; }
      const evs = []; try { recordAll(facts, evs); } catch (e) { console.log('  💳 paylink: the bags could not be carried (' + ((e && e.message) || e) + ')'); fault('carrying a card link\'s money onto its bags', e, true); break; }
      made += facts.length; if (!allHeld(evs)) break;
    }
    try { overpaid(list, made ? linkFolds() : F); } catch (e) { console.log('  💳 paylink: the paid-twice check stopped: ' + ((e && e.message) || e)); fault('the card link paid-twice check', e, true); }
    if (dirty) { try { k.savePaylinks(); } catch (e) {} }
    return made;
  }
  /* @money @ar */
  function billSums(F) { const s = Object.create(null); (F.money.charges || []).forEach(function (c) { if (c && c.orderId && !c.voided) s[c.orderId] = (s[c.orderId] || 0) + c.cents; }); (F.money.adjustments || []).forEach(function (a) { if (a && a.orderId) s[a.orderId] = (s[a.orderId] || 0) - a.cents; }); return s; }
  /* @money @card @ar @audit */
  function billedToo(rec, F, by, sums) {
    const out = []; if (!F || !rec || !rec.prepay) return out; sums = sums || billSums(F);
    (rec.snap || []).forEach(function (s) { const o0 = by[s.id]; if (!o0) return; const fam = prepayM.linkFamily(o0, by, s.kids || 0); if (fam.some(function (x) { return x.voided; }) || !fam.some(function (x) { return x.status === 'pickedup'; })) return;
      let dep = 0, price = 0, ch = 0, got = 0; fam.forEach(function (x) { const m = (F.money.orders || {})[x.id] || {}; ch += sums[x.id] || 0; dep += m.deposit || 0; got += Math.max(0, (m.paid || 0) - (m.deposit || 0)) + (m.drawn || 0); price += x.total || 0; }); if (!(dep > 0)) return;
      const over = Math.min(ch - got, dep, ch + dep - price); if (over > 2 * fam.length) out.push({ id: s.id, number: s.number || s.id, cents: over }); });
    return out; }
  /* @money @card @audit — a booked link's order */
  function overpaid(list, F) {
    if (!F) return; const by = Object.create(null); F.orders.forEach(function (x) { by[x.id] = x; }); let dirty = false;
    const sums = billSums(F); list.forEach(function (rec) { billedToo(rec, F, by, sums).forEach(function (b) { if ((rec.billTold || []).indexOf(b.id) >= 0) return; rec.billTold = (rec.billTold || []).concat([b.id]); rec.billAt = Object.assign({}, rec.billAt || {}); rec.billAt[b.id] = Date.now(); dirty = true;
      if (o.notify) o.notify({ key: 'paylink-billed:' + rec.k + ':' + b.id, kind: 'paylink-billed', note: 'Order ' + b.number + ' (' + (rec.name || rec.cid) + ') was paid by card link (' + money$(rec.amount) + ', ref ' + (rec.ref || '?') + ') and was ALSO put on their account by a tablet that had not caught up, so the account still asks for ' + money$(b.cents) + ' they already paid. Do NOT collect it again. The owner takes ' + money$(b.cents) + ' off the balance (the customer → 💳 Credit account, Type: Adjustment — not "Payment received") and clears it from the chase list if it is there. Software changed nothing.' }); }); });
    list.forEach(function (rec) { (rec.snap || []).forEach(function (s) {
      const o0 = by[s.id]; if (!o0 || (rec.overTold || []).indexOf(s.id) >= 0) return;
      const fam = prepayM.linkFamily(o0, by, s.kids || 0); if (fam.some(function (x) { return x.voided; })) return;
      let held = 0, price = 0; fam.forEach(function (x) { const m = (F.money.orders || {})[x.id] || {}; held += (m.paid || 0) + (m.credit || 0) + (m.forgiven || 0) + (m.roundDown || 0) - (m.roundUp || 0); price += x.total || 0; });
      if (held - price <= 2 * fam.length) return;
      rec.overTold = (rec.overTold || []).concat([s.id]); dirty = true;
      if (o.notify) o.notify({ key: 'paylink-overpaid:' + rec.k + ':' + s.id, kind: 'paylink-overpaid', note: 'Order ' + (s.number || s.id) + ' (' + (rec.name || rec.cid) + ') was prepaid by card link (' + money$(rec.amount) + ', ref ' + (rec.ref || '?') + ') and now holds ' + money$(held) + ' against a price of ' + money$(price) + ' — paid AGAIN at a counter that had not heard of the link, or its price lowered after it was paid. The extra ' + money$(held - price) + ' is theirs: give it back, or keep it as store credit if they say so. Software changed nothing.' });
    }); });
    if (dirty) { try { k.savePaylinks(); } catch (e) {} }
  }
  /* @hub @sync @card — after a tablet's facts land */
  /* @money @split @card @sync — a tablet's facts landed */
  function afterReceive(b, ans) {
    if (!o.cardsOn() || !b || b.station === 'hub-services' || !Array.isArray(b.events)) return false;
    const recent = recentBooked(); if (!recent.length) return false;
    const watch = Object.create(null); recent.forEach(function (r) { (r.snap || []).map(function (s) { return s.id; }).concat(r.fam || []).forEach(function (id) { (watch[id] = watch[id] || []).push(r); }); });
    const ok = Object.create(null); ((ans && ans.eventAcks) || []).forEach(function (a) { if (a && a.ok) ok[a.id] = 1; });
    let hit = false;
    b.events.forEach(function (e) { const p = (e && e.payload) || {}; if (!e || !ok[e.id] || (e.type !== 'order.bagged' && e.type !== 'order.pickedup') || !watch[p.orderId]) return; watch[p.orderId].forEach(function (r) { later[r.k] = 1; hit = true; }); });
    if (hit && !laterTimer) { laterTimer = setTimeout(function () { laterTimer = null; try { lookAgain(); } catch (e) { console.log('  💳 the card link\'s look at its bags stopped: ' + ((e && e.message) || e)); fault('the card link\'s look at its bags', e, true); } }, o.carryDelayMs != null ? o.carryDelayMs : 15000); if (laterTimer.unref) laterTimer.unref(); }
    return hit;
  }
  /* @money @split @card — the links set aside by afterReceive, looked at now */
  function lookAgain() {
    if (busy || !o.cardsOn()) return 0; const recs = recentBooked().filter(function (r) { return later[r.k]; }); recs.forEach(function (r) { delete later[r.k]; });
    if (!recs.length) return 0; busy = true; try { return converge(recs, { splitOnly: true }); } finally { busy = false; }
  }
  /* @card @money @hub — every 2 minutes */
  function tick() {
    if (!o.cardsOn() || busy) return { booked: 0, carried: 0 };
    let n = 0, c = 0;
    k.links().pay.filter(function (r) { return r && r.prepay && r.status === 'paid' && !r.resolved; }).forEach(function (r) { try { const how = bookPrepay(r); if (how && how !== 'pending') n++; } catch (e) { console.log('  💳🚨 paylink ' + r.k + ' could not be booked: ' + ((e && e.message) || e)); fault('booking a paid prepay link (ref ' + String(r.ref || '?').slice(0, 40) + ') — the money was taken', e, true); } });
    c += lookAgain();
    let s = 0;
    if (o.hub.head !== sweptAt) { busy = true; try { c += converge(null, { splitOnly: true }); sweptAt = o.hub.head; s = moneyLeftOnSplit(); } finally { busy = false; } }
    return { booked: n, carried: c, stranded: s };
  }
  /* @money @split @audit @credit — a drop-off that is all bags still holding prepaid money or credit while a recent bag of it owes */
  function moneyLeftOnSplit() {
    const F = linkFolds(), by = Object.create(null), t = now(); let n = 0, young = false; F.orders.forEach(function (x) { by[x.id] = x; });
    F.orders.forEach(function (p) {
      if (p.status !== 'split' || p.voided || !(p.childOrders || []).length || told['split:' + p.id] || !holds(F.money, p.id)) return;
      const kids = p.childOrders.map(function (id) { return by[id]; }).filter(function (x) { return x && !x.voided && x.status !== 'pickedup'; }); if (!kids.length) return;
      const newest = Math.max.apply(null, kids.map(function (x) { return x.assembledAt || 0; }));
      if (!newest || t - newest > 2 * 864e5) return; if (t - newest < 120000) { young = true; return; }
      const owe = kids.filter(function (x) { return prepayM.orderOpen(x, F.money) > 2; }); if (!owe.length) return;
      told['split:' + p.id] = 1; n++;
      const x = (F.money.orders || {})[p.id] || {}, em = (F.money.earmarks || {})[p.id], cr = em ? em.cents - em.drawn : 0;
      if (o.notify) o.notify({ key: 'money-stranded:' + p.id, kind: 'money-stranded', note: 'Order ' + p.number + ' is all bags now, but ' + [x.deposit > 0 ? money$(x.deposit) + ' of prepaid money' : '', cr > 0 ? money$(cr) + ' of store credit' : ''].filter(Boolean).join(' and ') + ' still sit on it while ' + owe.map(function (b) { return b.number + ' owes ' + money$(prepayM.orderOpen(b, F.money)); }).join(', ') + '. That money was taken already — check those bags before they are handed over, and do NOT take it again.' });
    });
    if (young) sweptAt = null;
    return n;
  }
  /* @card @money @hub */
  function lookedUp(lk, r) {
    if (!k || !r || r.status !== 'approved') return false;
    const rec = k.links().pay.filter(function (x) { return x && x.k === String(lk || ''); })[0];
    if (!rec) { if (o.notify) o.notify({ key: 'paylink-found-missing:' + String(lk).slice(0, 40), kind: 'paylink-found', note: 'A pay link payment CardPointe APPROVED (order ' + String(r.orderid || '?') + ', ref ' + String(r.ref || r.retref || '?') + ') has no link on this hub to book it against — the owner records it from the card log. Do NOT charge the customer again.' }); return false; }
    if (rec.status === 'paid') return false;
    rec.status = 'paid'; rec.paidAt = now(); rec.inflight = 0; rec.ref = String(r.ref || r.retref || ''); rec.auth = String(r.auth || ''); rec.last4 = String(r.last4 || rec.last4 || '').replace(/\D/g, '').slice(-4); rec.brand = String(r.brand || rec.brand || 'Card'); rec.consentAt = rec.consentAt || now(); rec.paidLater = true;
    if (r.orderid) { rec.orderid = String(r.orderid).slice(0, 24); orderIds[rec.k] = rec.orderid; }
    try { k.savePaylinks(); } catch (e) {}
    if (rec.prepay) { try { bookPrepay(rec); } catch (e) { console.log('  💳🚨 paylink ' + rec.k + ' found paid later could not be booked: ' + ((e && e.message) || e)); fault('booking a prepay link found paid later (ref ' + String(rec.ref || '?').slice(0, 40) + ') — the money was taken', e, true); } }
    return true;
  }
  /* @card @money */
  function linkNames(lk, q) { const r = k ? k.links().pay.filter(function (x) { return x && x.k === String(lk || ''); })[0] : null; if (!r || !r.prepay || !q) return false;
    const by = Object.create(null); linkFolds().orders.forEach(function (x) { by[x.id] = x; }); const want = (q.shop || []).concat(q.ar || []).map(String);
    return (r.snap && r.snap.length ? r.snap : (r.orderIds || []).map(function (id) { return { id: id }; })).some(function (s) { const o0 = by[s.id]; return want.indexOf(String(s.id)) >= 0 || (!!o0 && prepayM.linkFamily(o0, by, s.kids || 0).some(function (x) { return want.indexOf(x.id) >= 0; })); }); }
