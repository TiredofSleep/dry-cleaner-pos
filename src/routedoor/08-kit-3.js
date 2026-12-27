/* @money @card @owner — connects the door to the records, part 3 of 3: a sale is booked once (src/routedoor/08-kit-3.js) */
/* @money @card */
function feeOf1053(cf, cents) { if (!cf || !cf.enabled) return 0; for (let f = 0; f <= Math.ceil(cents * 0.031) + 1; f++) if (prepayM.cardFeeCents(cf, cents - f) === f) return f; return 0; }
/* @card @money @owner @admin @credit */
function bookOnce1053(v, cid, cents, cp, store, note, by, at, sale) {
  const root = keeper1053(v, cid), mineQ = function (q) { return q.custId === cid || q.custId === root; }, arM = require('./ar'), byId = Object.create(null); (v.orders || []).forEach(function (q) { if (q) byId[q.id] = q; });
  const num = function (id) { return String((byId[id] && byId[id].number) || id); }, cf = v.pricebook && v.pricebook.cardFee, known = !!sale.known, owner = sale.owner !== false, dlv = sale.door === 'delivery';
  const kitW = function (sel) { return arM.kitFor(v.pricebook, v.orders, v.customers, v.money, v.till || null, v.coll || { list: [] }, { window: { __arcSel: sel } }); };
  const shopP = (sale.shop || []).map(part1053), arP = (sale.ar || []).map(part1053).filter(function (x, i, l) { return l.map(function (y) { return y.id; }).indexOf(x.id) === i; });
  let fee0 = sale.fee === 'solve' ? feeOf1053(cf, cents) : Math.max(0, Math.round(Number(sale.fee) || 0));
  if (known && sale.feeIn && fee0 > 0) { if (shopP.length && shopP[0].cents > fee0) shopP[0].cents -= fee0; else fee0 = 0; }
  if (!shopP.length && !arP.length && !sale.other && !sale.bal && !(sale.gone || []).length) return { refused: 'This card charge names nothing it paid for — nothing was booked.' };
  if (shopP.concat(arP).some(function (x) { return !byId[x.id]; })) return { refused: 'An order this card charge paid is not on this tablet — nothing was booked. Book it here from a tablet that has it' + (sale.hand ? ', or ' + sale.hand : '') + '.' };
  const k0 = kitW({}), c0 = k0.custById[root], pay0 = c0 ? (k0.billCust(c0) || c0) : null, payer = pay0 && pay0.id ? pay0.id : root;
  const owedOn = function (pid) { const o = Object.create(null), S = kitW({}).arCollectSel(pid); S.rows.forEach(function (r) { if (r.take > 0.005) o[r.o.id] = true; }); o.__other = S.otherAll > 0.005; return o; };
  const owP = owedOn(payer), owR = payer === root ? owP : owedOn(root), rack = [], held = [], arT = [], why = (sale.gone || []).map(function (g) { return g.why; }); let twice = (sale.gone || []).some(function (g) { return g.twice; }), moved = false, owedNot = (sale.gone || []).some(function (g) { return !g.twice; });
  const handed = function (id) { return ((v.money && v.money.charges) || []).some(function (c) { return !!c && !c.voided && c.orderId === id; }); };
  const goneOf = function (id, shop) { const q = byId[id], x = prepayM.orderMoney(v.money, id), own = q.voided ? 0 : prepayM.orderOpen(q, v.money);
    if (shop && !mineQ(q)) { moved = true; return num(id) + ' is not this customer\'s any more'; }
    if (q.voided) { owedNot = true; return num(id) + ' was voided'; }
    if (own > 0) { moved = true; return num(id) + (shop && q.status === 'pickedup' ? ' was handed over and is not on this customer\'s Money owed list' : ' is no longer on this customer\'s Money owed list'); }
    if (x.paid > 0 || x.drawn > 0) { twice = true; return num(id) + (shop ? ' was handed over and paid another way' : ' was paid another way since'); }
    owedNot = true; return num(id) + ' was written off since'; };
  shopP.forEach(function (x) { const q = byId[x.id];
    if (!mineQ(q) || q.voided) why.push(goneOf(x.id, true));
    else if (dlv && !handed(q.id)) held.push({ q: q, cap: x.cents });
    else if (q.status !== 'pickedup' && !q.unpaid) rack.push({ q: q, cap: x.cents });
    else if (owP[x.id] || owR[x.id]) arT.push({ id: x.id, cap: x.cents, pid: owP[x.id] ? payer : root });
    else why.push(goneOf(x.id, true)); });
  arP.forEach(function (x) { if (arT.some(function (y) { return y.id === x.id; })) return; if (owP[x.id] || owR[x.id]) arT.push({ id: x.id, cap: x.cents, pid: owP[x.id] ? payer : root }); else why.push(goneOf(x.id, false)); });
  const other = sale.other && owR.__other ? { cap: sale.other.cents == null ? null : sale.other.cents } : null; if (sale.other && !other) { owedNot = true; why.push('the older balance is no longer owed'); }
  const pre = Object.create(null); rack.forEach(function (r) { pre[r.q.id] = true; });
  const sp = rack.length ? prepayM.pickupPlanMany(rack.map(function (r) { return r.q; }), v.money, v.orders, 'card', pre) : { facts: [], per: [] }; if (sp.refused) return { refused: sp.refused + ' — nothing was booked.' };
  const due = Object.create(null), cut = Object.create(null); (sp.per || []).forEach(function (x) { due[x.orderId] = x.open; });
  let rackB = 0; rack.forEach(function (r) { const d = due[r.q.id] || 0, b = known && r.cap != null ? Math.min(d, r.cap) : d; cut[r.q.id] = b; rackB += b;
    if (known && r.cap != null && r.cap > d) { why.push(num(r.q.id) + ' owes ' + money1053(d) + ' now, not the ' + money1053(r.cap) + ' the card paid for it'); const m = prepayM.orderMoney(v.money, r.q.id); if (m.paid > 0) twice = true; } });
  const hp = held.length ? prepayM.pickupPlanMany(held.map(function (r) { return r.q; }), v.money, v.orders, 'card', {}) : { facts: [], per: [] }; if (hp.refused) return { refused: hp.refused + ' — nothing was booked.' };
  const hdue = Object.create(null), hcut = Object.create(null), hcr = Object.create(null); (hp.per || []).forEach(function (x) { hdue[x.orderId] = x.open; }); hp.facts.forEach(function (f) { if (f.type === 'credit.used') hcr[f.payload.orderId] = (hcr[f.payload.orderId] || 0) + f.payload.cents; });
  let heldB = 0; const short = []; held.forEach(function (r) { const d = hdue[r.q.id] || 0, b = r.cap == null ? d : Math.min(d, r.cap); hcut[r.q.id] = b; heldB += b;
    if (r.cap != null && r.cap < d) short.push({ id: r.q.id, cents: d - r.cap });
    if (r.cap != null && r.cap > d) { why.push(num(r.q.id) + ' owes ' + money1053(d) + ' now' + (hcr[r.q.id] ? ' (after ' + money1053(hcr[r.q.id]) + ' of store credit)' : '') + ', not the ' + money1053(r.cap) + ' the card paid for it'); if (prepayM.orderMoney(v.money, r.q.id).paid > 0) twice = true; } });
  const arFacts = [], arNames = []; let arB = 0, otherB = 0;
  const pids = arT.map(function (t) { return t.pid; }).concat(other ? [root] : []).filter(function (p, i, l) { return l.indexOf(p) === i; });
  for (let i = 0; i < pids.length; i++) { const pid = pids[i], mine = arT.filter(function (t) { return t.pid === pid; }), ids = mine.map(function (t) { return t.id; }), sel = Object.create(null), withOther = !!other && pid === root;
    kitW({}).arCollectSel(pid).rows.forEach(function (r) { if (ids.indexOf(r.o.id) < 0) sel[r.o.id] = false; }); if (!withOther) sel.__other = false;
    const part = [];
    if (dlv) kitW(sel).arCollectSel(pid).sel.forEach(function (r) { const t = mine.filter(function (y) { return y.id === r.o.id; })[0]; if (t && t.cap != null && Math.round(r.take * 100) > t.cap && !r.offBal) { part.push({ id: t.id, cap: t.cap, cents: Math.round(r.take * 100) - t.cap }); sel[t.id] = false; } });
    const k = kitW(sel), S1 = k.arCollectSel(pid);
    for (let j = 0; j < S1.sel.length; j++) { const r = S1.sel[j], t = mine.filter(function (y) { return y.id === r.o.id; })[0], take = Math.round(r.take * 100);
      if (!t) return { refused: num(r.o.id) + ' could not be booked as Money owed books it — nothing was booked.' };
      if (known && t.cap != null && take > t.cap) return { refused: 'The card paid ' + money1053(t.cap) + ' for ' + num(t.id) + ' but it is owed ' + money1053(take) + ' now — nothing was booked (not one cent off).' };
      if (known && t.cap != null && t.cap > take) why.push(num(t.id) + ' is owed ' + money1053(take) + ' now, not the ' + money1053(t.cap) + ' the card paid for it'); arNames.push(num(t.id)); }
    if (withOther) { const ot = Math.round(S1.other * 100); if (known && other.cap != null && ot > other.cap) return { refused: 'The card paid ' + money1053(other.cap) + ' toward the older balance but it is ' + money1053(ot) + ' now — nothing was booked (not one cent off).' }; if (known && other.cap != null && other.cap > ot) why.push('the older balance is ' + money1053(ot) + ' now, not the ' + money1053(other.cap) + ' the card paid toward it'); otherB = ot; }
    part.forEach(function (x) { arFacts.push({ type: 'payment.taken', key: pid, payload: { custId: pid, cents: x.cap, method: 'card', orderId: x.id, ar: true, note: ('A/R collected (Card) — ' + num(x.id)).slice(0, 200), store: store, cp: Object.assign({}, cp) } }); arB += x.cap; arNames.push(num(x.id)); short.push({ id: x.id, cents: x.cents }); });
    if (!(S1.total > 0.005)) continue;
    const ap = arM.collectPlan(k, pid, 'card', { store: store, by: by, at: at || Date.now(), cp: cp, fee: 0 }); if (ap.refused) return { refused: ap.refused + ' — nothing was booked.' };
    ap.facts.forEach(function (f) { arFacts.push(f); }); arB += Math.round(S1.total * 100); }
  let balB = 0; if (sale.bal) { const owe = Math.max(0, Math.round((((v.money && v.money.customers && v.money.customers[root]) || {}).balance) || 0)); balB = Math.min(owe, Math.max(0, cents - fee0 - rackB - arB)); if (balB < cents - fee0 - rackB - arB) { why.push('the balance holds only ' + money1053(owe) + ' now'); if (balB < cents) { if (!sale.since || paidDrop1053(v, root, sale.since) > 0) twice = true; else if (!balB) owedNot = true; } } }
  if (!known && rackB + arB > cents - fee0) { const over = rackB + arB - (cents - fee0), many = shopP.length + arP.length + (sale.other ? 1 : 0) > 1;
    return { refused: 'The card took ' + money1053(cents) + ' but ' + shopP.concat(arP).map(function (x) { return num(x.id); }).concat(sale.other ? ['the older balance'] : []).join(', ') + ' come' + (many ? '' : 's') + ' to ' + money1053(rackB + arB + (fee0 > 0 ? prepayM.cardFeeCents(cf, rackB + arB) : 0)) + (fee0 ? ' with the card fee' : '') + ' now — ' + money1053(over) + ' more than the card paid for ' + (many ? 'them' : 'it') + ' (a price went up, or store credit counted at the tap was spent since) — nothing was booked (not one cent off).' + (sale.typed ? ' Type every order this sale paid for, and only those.' : '') + (rack.length && !arT.length && !other ? ' To book it: take the ' + money1053(over) + ' at the pickup screen first (➗ Split payment — cash or check), then book it here.' : '') }; }
  const ear = sp.facts.filter(function (f) { return f.type === 'credit.earmarked'; }).reduce(function (s, f) { return s + f.payload.cents; }, 0);
  if (sale.typed && !why.length && rackB + arB + fee0 + ear < cents && !rack.some(function (r) { const m = prepayM.orderMoney(v.money, r.q.id); return m.paid > 0 || m.credit > 0; })) return { refused: 'The card took ' + money1053(cents) + ' but ' + shopP.map(function (x) { return num(x.id); }).join(', ') + ' come' + (shopP.length > 1 ? '' : 's') + ' to ' + money1053(rackB + arB + fee0) + ' — nothing was booked. Type every order this sale paid for.' };
  const goods = rackB + arB + balB + heldB, fee = fee0 > 0 ? Math.min(fee0, prepayM.cardFeeCents(cf, goods)) : 0, extra = cents - goods - fee;
  if (extra < 0) return { refused: 'What this card charge paid comes to more than the ' + money1053(cents) + ' it took — nothing was booked (not one cent off).' };
  if (extra > 0 && !why.length) { const nm = shopP.concat(arP).map(function (x) { return num(x.id); }).concat(sale.other ? ['the older balance'] : []); why.push((nm.length ? nm.join(', ') + (nm.length > 1 ? ' come' : ' comes') : 'what it paid comes') + ' to ' + money1053(goods + fee) + ' now'); }
  if (extra > 0 && !owner) return { refused: 'CardPointe shows it charged ' + money1053(cents) + ', but ' + why.join('; ') + ' — the owner or a manager books it (✓ It charged, their PIN): what it paid on what it paid, and the ' + money1053(extra) + ' left over as the customer\'s store credit (the owner\'s press gives it; a manager\'s suggests it for the owner to approve). Nothing was booked; do NOT charge the card again.' };
  const hFacts = hp.facts.filter(function (f) { return f.type !== 'order.pickedup' && f.type !== 'payment.taken'; }).map(function (f) { return { type: f.type, key: f.key, payload: Object.assign({}, f.payload) }; })
    .concat(held.filter(function (r) { return hcut[r.q.id] > 0; }).map(function (r) { return { type: 'payment.taken', key: r.q.custId, payload: { custId: r.q.custId, cents: hcut[r.q.id], method: 'card', orderId: r.q.id, store: store, cp: Object.assign({}, cp) } }; }));
  let facts = hFacts.concat(sp.facts.filter(function (f) { return f.type !== 'order.pickedup'; }).map(function (f) { return { type: f.type, key: f.key, payload: Object.assign({}, f.payload) }; }).filter(function (f) {
    if (f.type !== 'payment.taken') return true; const b = cut[f.payload.orderId] || 0; if (!(b > 0)) return false; if (b < f.payload.cents) { f.payload.cents = b; delete f.payload.full; }
    f.payload.cp = Object.assign({}, cp); f.payload.note = note; f.payload.store = store; return true; })).concat(arFacts);
  if (balB > 0) { const p = { custId: root, cents: balB, method: 'card', ar: true, note: note, store: store, cp: Object.assign({}, cp) }; if (sale.auto) p.auto = sale.auto; facts.push({ type: 'payment.taken', key: root, payload: p }); }
  facts = moneyM.oneChargeFacts(facts);
  if (fee > 0) { facts.push({ type: 'charge.posted', key: root, payload: { custId: root, cents: fee, what: String((cf && cf.label) || 'Card fee').slice(0, 80) } }); facts.push({ type: 'payment.taken', key: root, payload: { custId: root, cents: fee, method: 'card', store: store, cp: Object.assign({}, cp) } }); }
  if (extra > 0) { const tag = 'CardPointe order ' + cp.orderid, n0 = facts.length;
    facts.push({ type: 'charge.posted', key: root, payload: { custId: root, cents: extra, what: ('Owed back — given as store credit (' + tag + ')').slice(0, 200) } });
    facts.push({ type: 'payment.taken', key: root, payload: { custId: root, cents: extra, method: 'card', note: ('Card overpayment — given as store credit (' + tag + ')').slice(0, 200), store: store, cp: Object.assign({}, cp) } });
    facts.push({ type: 'credit.issued', key: root, payload: { custId: root, cents: extra, reason: ('The card took ' + money1053(extra) + ' more than it could pay (' + tag + ') — owed back as store credit, booked by ' + (by || 'the owner')).slice(0, 200) } });
    if (owner && sale.suggest) sugLeft1056(facts, n0, root, extra, tag, by, cp.orderid); }
  const pays = facts.filter(function (f) { return f.type === 'payment.taken' && !f.payload.prepay; }).concat(facts.filter(function (f) { return f.type === 'payment.taken' && f.payload.prepay; }));
  if (pays.length > 1 || extra > 0) pays.forEach(function (f, i) { const pl = f.payload; pl.cp = Object.assign({}, pl.cp); pl.cp.part = i + 1; });
  if (sale.route) pays.forEach(function (f) { f.payload.route = true; });
  if (short.length) facts.push(doorLogFact('⚠ CARD CHARGE ≠ WHAT THE STOP CAME TO', 'the card took ' + money1053(cents) + ' (CardPointe order ' + cp.orderid + ', ref ' + (cp.retref || '—') + ') but ' + short.map(function (x) { return num(x.id) + ' owes ' + money1053(x.cents) + ' more than the card paid for it'; }).join('; ') + ' now — ' + money1053(short.reduce(function (s, x) { return s + x.cents; }, 0)) + ' is still owed', root, true));
  if (extra > 0) facts.push(tookMore1053(root, cents, extra, cp.orderid, sale.what || 'a card charge', owner && !!sale.suggest));
  const sold = dlv ? held : rack, cutOf = dlv ? hcut : cut, dueOf = dlv ? hdue : due;
  const shortW = short.length ? ' — ' + short.map(function (x) { return num(x.id) + ' still owes ' + money1053(x.cents); }).join('; ') + ' (a price went up, or store credit counted at the door was spent since)' : '';
  return { settle: true, credit: extra > 0, left: extra, short: short.length > 0, facts: facts, said: said1053(sale, cents, sold.filter(function (r) { return cutOf[r.q.id] > 0; }).map(function (r) { return num(r.q.id); }), sold.every(function (r) { return cutOf[r.q.id] >= (dueOf[r.q.id] || 0); }), dlv ? heldB : rackB, arNames, otherB, arB, balB, fee, extra, why, twice, moved, owedNot) + shortW };
}
/* @card @money @owner @admin */
function said1053(sale, cents, rackN, rackAll, rackB, arN, otherB, arB, balB, fee, extra, why, twice, moved, owedNot) {
  const arWords = arN.concat(otherB > 0 ? ['the older balance'] : []).join(', ');
  if (!extra) { const also = why.length ? ' (' + why.join('; ') + ')' : '';
    if (sale.door === 'arcollect') return money1053(cents) + ' booked on ' + (arN.length ? arN.join(', ') + (otherB > 0 ? ' and the older balance' : '') : 'the older balance') + ', as Money owed books it' + also;
    if (sale.bal && !rackB && !arB) return money1053(cents) + ' booked on the account' + also;
    if (sale.door === 'delivery') return money1053(cents) + ' booked as paid on ' + rackN.concat(arN).join(', ') + also;
    return money1053(cents) + (rackB ? ' booked as prepaid on ' + rackN.join(', ') + (arB ? ' and' : (rackAll ? ' — its hand-over charges nothing more' : ' — its hand-over charges only what it still owes')) : ' booked') + (arB ? ' on ' + arWords + ', as Money owed books it' : '') + also;
  }
  const got = [].concat(rackB ? [money1053(rackB) + (sale.door === 'delivery' ? ' is booked as paid on ' : ' is booked as prepaid on ') + rackN.join(', ')] : [], arB ? [money1053(arB) + ' is booked on ' + arWords + ', as Money owed books it'] : [], balB ? [money1053(balB) + ' is booked on the account'] : [], fee ? ['the card fee ' + money1053(fee) + ' is booked'] : []);
  return (twice ? 'The customer paid for this twice: ' : moved ? 'What this charge paid moved since: ' : owedNot ? 'What this charge paid is no longer owed: ' : 'What this charge paid costs less now: ') + why.join('; ') + ' — ' + (got.length ? 'of the ' + money1053(cents) + ' the card took, ' + got.join('; ') + '; the other ' : 'the ') + money1053(extra) + (got.length ? '' : ' the card took') + ((sale.suggest && sale.owner !== false) ? ' is SUGGESTED to the owner as the customer\'s store credit (🎟 Admin → Customers → Store credit suggested) — nothing is given until the owner approves it; do NOT give it again' : ' is given to the customer as store credit (🎟; credit first spends it at their next hand-over) — do NOT give it again; a card refund only if you choose');
}
/* @money @ar @card */
function paidDrop1053(v, cid, since) { const t = Number(since) || 0, m = (v && v.money) || {}, mine = function (x) { return !!x && x.custId === cid && (x.at || 0) >= t; }, inv = Object.create(null);
  (m.charges || []).forEach(function (c) { if (c && c.custId === cid && !c.voided && c.onAccount && c.orderId && (c.at || 0) <= t) inv[c.orderId] = true; });
  return (m.payments || []).filter(function (p) { return mine(p) && !p.voided && !p.prepay && p.ar; }).reduce(function (s, p) { return s + p.cents - (p.refunded || 0); }, 0)
    + (m.creditUses || []).filter(function (u) { return mine(u) && (!u.orderId || inv[u.orderId]); }).reduce(function (s, u) { return s + u.cents; }, 0); }
/* @customer */
function keeper1053(v, cid) { const by = Object.create(null); ((v && v.customers) || []).forEach(function (c) { if (c && c.id != null) by[c.id] = c; }); let id = cid; for (let n = 0; n < 10 && by[id] && by[id].mergedInto && by[id].mergedInto !== id; n++) id = by[id].mergedInto; return id; }
/* @card @money @owner @admin @ar */
function arcBook1053(v, key, cid, cents, cp, store, by, at, note, sug) {
  const parts = String(key).split('|'), ids = String(parts[2] || ''), arM = require('./ar'), byId = Object.create(null); (v.orders || []).forEach(function (o) { if (o) byId[o.id] = o; });
  let named = ids === 'other' ? [] : ids.split(',').filter(Boolean);
  const nt = note || ('Card charge confirmed with CardPointe (Money owed) — booked from Admin by ' + by).slice(0, 200), sale = { fee: 'solve', what: 'Money owed', door: 'arcollect', suggest: !!sug };
  const kitW = function (sel) { return arM.kitFor(v.pricebook, v.orders, v.customers, v.money, v.till || null, v.coll || { list: [] }, { window: { __arcSel: sel } }); };
  const owedNow = function () { const o = Object.create(null); kitW({}).arCollectSel(cid).rows.forEach(function (r) { if (r.take > 0.005) o[r.o.id] = true; }); return o; };
  if (parts.length < 4 || parts[3] !== String(cents)) {
    named = named.filter(function (id) { return !!byId[id]; }); const ow = owedNow();
    if (named.some(function (id) { return !ow[id]; })) return bookOnce1053(v, cid, cents, cp, store, nt, by, at, Object.assign(sale, { ar: named }));
    return { refused: 'This Money owed charge named more invoices than its record keeps, so it cannot be booked here — finish it from Money owed with the same invoices ticked (they hand back this approval and charge nothing). Nothing was booked.' }; }
  if (named.some(function (id) { return !byId[id]; })) return { refused: 'An invoice this Money owed charge names is not on this tablet — nothing was booked. Finish it from Money owed with the same invoices ticked (they hand back this approval and charge nothing), or book it here from a tablet that has it.' };
  const withOther = ids === 'other' || (function () { const sel = Object.create(null); kitW({}).arCollectSel(cid).rows.forEach(function (r) { if (named.indexOf(r.o.id) < 0) sel[r.o.id] = false; });
    const S1 = kitW(sel).arCollectSel(cid), tot = Math.round(S1.total * 100); return S1.other > 0.005 && tot + prepayM.cardFeeCents(v.pricebook && v.pricebook.cardFee, tot) === cents; })();
  return bookOnce1053(v, cid, cents, cp, store, nt, by, at, Object.assign(sale, { ar: named, other: withOther ? {} : null }));
}
module.exports = { kit: kit, kitFor: kitFor, collectionFact: collectionFact, heldSettlePlan: heldSettlePlan, adminCardBookPlan: adminCardBookPlan };
