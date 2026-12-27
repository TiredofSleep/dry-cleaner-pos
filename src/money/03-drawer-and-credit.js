/* @money @fold @credit — the drawer, credit, and which payment belongs to which order (src/money/03-drawer-and-credit.js) */
/* @money @credit @fold — store credit's grants */
function grants(s) { return s.creditGrants || (s.creditGrants = []); }
/* @money @credit @fold — the suggested store credits */
function proposals(s) { return s.creditProposals || (s.creditProposals = []); }
/* @money @credit @fold — the suggested credit a fact names, or nothing */
function proposalOf(s, id) { const l = proposals(s); for (let i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
/* @money @credit @fold — credit used or taken away comes off the customer's OLDEST open grants first, so what is left names the newest reasons */
function drawGrants(s, custId, cents, rec) { const id = res(s, custId), g = grants(s); let n = cents; for (let i = 0; i < g.length && n > 0; i++) { if (g[i].left > 0 && res(s, g[i].custId) === id) { const t = Math.min(g[i].left, n); g[i].left -= t; n -= t; if (rec) rec.push([i, t]); } } }
/* @money @customer @fold — a merged customer → the one kept, a chain of merges */
function res(s, id) { let g = 0; while (id != null && s.alias[id] && g++ < 50) id = s.alias[id]; return id; }
/* @money @ar @fold — the account a fact counts for */
function acct(s, id) { id = res(s, id); return s.customers[id] || (s.customers[id] = { charged: 0, adjusted: 0, paid: 0, refunded: 0, balance: 0, credit: 0, deposits: 0 }); }
/* @money @order @fold — one order's money */
function om(s, id) { return s.byOrder[id] || (s.byOrder[id] = { paid: 0, deposit: 0, credit: 0, drawn: 0, forgiven: 0 }); }
/* @money @credit @order @fold */
function cuOn(s, id, cents) { const m = s.cuOn || (s.cuOn = new Map()); m.set(id, (m.get(id) || 0) + cents); om(s, id).credit += cents; }
/* @money @credit @order @fold */
function drawnOf(s, id) { const em = s.earmarks[id]; return (em ? em.drawn : 0) + ((s.cuOn && s.cuOn.get(id)) || 0); }
/* @money @order @fold — part of a payment set against an order */
function alloc(s, pay, orderId, cents) { pay.alloc[orderId] = (pay.alloc[orderId] || 0) + cents; if (!pay.alloc[orderId]) delete pay.alloc[orderId]; const o = om(s, orderId); o.paid += cents; if (pay.prepay) o.deposit += cents; }
/* @money @drawer @fold — cash into */
function cashMove(s, store, cents) { const d = (store != null) ? s.openAt[String(store)] : null; if (d) { if (cents > 0) d.cashIn += cents; else d.cashOut -= cents; } }
/* @money @drawer @fold — what a drawer should hold, in cents */
function drawerExpected(d) { return d.float + d.cashIn - d.cashOut; }
/* @money @drawer @fold */
function drawerPullOf(p, d) { if (p.target != null) { const over = p.counted - p.target; return over > 0 ? Math.floor(over / 100) * 100 : 0; } return Math.max(0, p.counted - d.float); }
/* @money @drawer */
function drawerCarry(drawers, store, target) {
  let last = null; (drawers || []).forEach(function (d) { if (d && !d.open && String(d.store) === String(store) && (!last || (d.closedAt || 0) >= (last.closedAt || 0))) last = d; });
  const coins = (last && last.target != null && last.leaves != null) ? last.leaves - last.target : -1;
  return (coins >= 0 && coins < 100) ? target + coins : target;
}
/* @money @drawer @order @fold */
function roundOn(s, row, p, signed) {
  row.rounding = true; if (p.store != null) row.store = String(p.store);
  if (p.orderId) { const o = om(s, p.orderId); if (signed > 0) o.roundUp = (o.roundUp || 0) + signed; else { o.roundDown = (o.roundDown || 0) - signed; if (p.prepay === true) o.roundHeld = (o.roundHeld || 0) - signed; } }
  const d = p.store != null ? s.openAt[String(p.store)] : null; if (d) d.rounding = (d.rounding || 0) + signed;
}
/* @money @ar @fold — a balance is charged − adjusted − paid + refunded, worked out again after each fact for every account that fact could have moved */
function settle(s, p) {
  const c = p.chargeId != null ? s.charges.get(p.chargeId) : null, x = p.paymentId != null ? s.payments.get(p.paymentId) : null;
  const ids = [p.custId, p.into, p.from, c && c.custId, x && x.custId];
  for (let i = 0; i < ids.length; i++) { if (ids[i] == null) continue; const a = s.customers[res(s, ids[i])]; if (a) a.balance = a.charged - a.adjusted - a.paid + a.refunded; }
}
/* @money @card @fold — a card payment's look-alike key as recorded */
function lookAlikeNote(s, pay) {
  const l4 = pay.cp && pay.cp.last4; if (pay.method !== 'card' || !l4) return;
  const k = JSON.stringify([pay.custId, pay.cents, pay.orderId || '', l4]), first = s.lkFirst.get(k);
  if (first == null) { s.lkFirst.set(k, pay.id); return; }
  s.lkTwin.add(first); s.lkTwin.add(pay.id);
}
/* @money @card @fold */
function dropTwin(s, e, p, back, cred, hands) {
  if (p.ar) return;
  if (LEFT1056.test(String(p.note || '')) && leftOf(s, String((p.cp && p.cp.orderid) || ''))) (s.leftAside || (s.leftAside = new Map())).set(String(e.station || ''), { cust: res(s, p.custId), cents: p.cents, pay: e.id, swap: swapOf1056(s, p) });    
  else if (LEFT1056.test(String(p.note || ''))) leftPrepay(s, String((p.cp && p.cp.orderid) || ''), p, e);
  const base = String((p.cp && p.cp.orderid) || ''), tr = twinRows(p), cust = res(s, p.custId), todo = [], hl = (hands && hands.list) || [], list = p.prepay ? [] : tr.oids.slice(); let off = 0, fee = tr.fee;
  const saleOn = function (oid) { return hl.map(function (id) { return s.charges.get(id); }).filter(function (c) { return !!c && String(c.orderId || '') === oid && res(s, c.custId) === cust; }); };
  if (s.handCharge) {
    hl.forEach(function (id) { const c = s.charges.get(id); if (c && c.orderId && res(s, c.custId) === cust && list.indexOf(String(c.orderId)) < 0) list.push(String(c.orderId)); });
    list.forEach(function (oid) {
      let mine = saleOn(oid)[0] || null;
      if (!mine && !hl.length) { const m0 = (s.handCharge.get(oid) || []).filter(function (x) { const c = s.charges.get(x.id); return x.st === e.station && !!c && !c.voided; }).pop(); mine = m0 ? s.charges.get(m0.id) : null; }
      if (!mine) { if (tr.oids.indexOf(oid) >= 0) todo.push(oid); return; }
      let row = p.prepay ? 0 : (tr.cents[oid] || 0);
      if (row > 0 && mine.cents <= credOn(cred, oid, cust)) { fee += row; row = 0; }
      if (mine.voided) return;
      off += twinHand(s, mine.id, oid, base, e.id, row);
      if (mine.voided) creditAside(s, cred, [oid], cust, e.id, 'credit.used');
    });
  }
  creditAside(s, cred, tr.oids, cust, e.id, 'credit.earmarked', twinStamp(e), e.at);
  if (p.prepay) return;
  if (fee > 0) for (let i = (back || []).length - 1; i >= 0; i--) { const c = s.charges.get(back[i]); if (c && !c.voided && c.cents === fee && res(s, c.custId) === res(s, p.custId)) { feeAside(s, c, e.id); fee = 0; break; } }
  if (fee > 0) for (let i = hl.length - 1; i >= 0; i--) { const c = s.charges.get(hl[i]); if (c && !c.voided && c.cents === fee && res(s, c.custId) === cust && tr.oids.indexOf(String(c.orderId)) >= 0 && saleOn(String(c.orderId))[0] !== c) { feeAside(s, c, e.id); fee = 0; break; } }
  if (todo.length || fee > 0) (s.twinAfter || (s.twinAfter = new Map())).set(String(e.station || ''), { cust: cust, base: base, pay: e.id, todo: todo, oids: tr.oids, rows: tr.cents, fee: fee, off: off, cuWhole: [], bare: !tr.oids.length });
}
/* @money @card @fold */
function twinRows(p) {
  const oids = [], cents = Object.create(null), rows = (Array.isArray(p.alloc) && p.alloc.length) ? p.alloc : [{ orderId: p.orderId, cents: p.cents }]; let fee = 0;
  rows.forEach(function (a) { if (!a || a.ar) return; const o = a.orderId ? String(a.orderId) : ''; if (o && oids.indexOf(o) < 0) { oids.push(o); cents[o] = a.cents || 0; return; } fee += a.cents || 0; });
  return { oids: oids, cents: cents, fee: fee };
}
/* @money @credit @fold */
function credNote(s, e, p, draws, emDrawn, applied, ex) {
  sinceAdd(s.credSince || (s.credSince = new Map()), String(e.station || ''), { id: e.id, t: e.type, oid: String(p.orderId || ''), cents: p.cents, cust: res(s, p.custId), draws: draws || null, em: emDrawn || 0, ex: ex || 0, applied: applied !== false, aside: false, at: twinStamp(e), wall: e.at });
}
/* @money @fold */
function twinStamp(e) { return (e.hlc && Number.isFinite(e.hlc.t)) ? e.hlc.t : e.at; }
/* @money @fold */
function twinWall(w, xw) { return w == null || xw == null || Math.abs(w - xw) <= TWIN_BATCH_MS; }
/* @money @fold */
function sinceAdd(m, st, x) { let l = m.get(st); if (!l) { l = { base: null, list: [], at: 0 }; m.set(st, l); } l.list.push(x); if (l.list.length > 24) { l.list.shift(); l.at = Math.max(0, l.at - 1); } }
/* @money @card @fold */
function sinceAt(m, st, b0) {
  const l = m && m.get(st); if (!l) return null;
  if (b0 && (l.base === null || l.base === b0)) { l.base = b0; l.from = l.at; l.at = l.list.length; return l; }
  if (!b0) { m.delete(st); return null; }
  const n = { base: b0, list: l.list.slice(l.at), at: 0, from: 0 }; n.at = n.list.length; m.set(st, n); return n;
}
/* @money @credit @fold */
function credOn(cred, oid, cust) {     let n = 0; if (cred) cred.list.forEach(function (x) { if (x.t === 'credit.used' && x.oid === oid && x.cust === cust) n += x.cents; }); return n; }
/* @money @credit @fold */
function creditAside(s, cred, oids, cust, payId, type, at, wall) {
  if (!cred || (oids && !oids.length && at == null)) return;
  cred.list.slice(cred.from || 0).forEach(function (x) {
    if (x.aside || x.t !== type || x.cust !== cust || !x.applied || (oids && oids.indexOf(x.oid) < 0 && !(at != null && x.at != null && at - x.at <= TWIN_BATCH_MS && twinWall(wall, x.wall)))) return;
    const em = s.earmarks[x.oid], o = om(s, x.oid);
    if (type === 'credit.earmarked') { const c = em ? Math.min(x.cents, em.cents) : 0; if (!(c > 0)) return; x.aside = true; em.cents -= c; em.drawn = Math.min(em.drawn, em.cents); o.credit -= c; o.drawn = drawnOf(s, x.oid);
      s.notes.push({ kind: 'double-credit', eventId: x.id, of: payId, orderId: x.oid, custId: x.cust, cents: c, why: 'store credit of ' + dollars(c) + ' set against order ' + x.oid + ' (fact ' + x.id + ') came with a card payment (fact ' + payId + ') that is the same CardPointe order counted already, so it was not set against it again' }); return; }
    x.aside = true; const a = acct(s, x.cust), g = grants(s); a.credit += x.cents; a.paid -= x.cents;
    (x.draws || []).forEach(function (d) { if (g[d[0]]) g[d[0]].left += d[1]; });
    if (em && x.em) em.drawn = Math.max(0, em.drawn - x.em); if (x.ex) cuOn(s, x.oid, -x.ex);
    if ((em && x.em) || x.ex) o.drawn = drawnOf(s, x.oid);
    for (let i = s.creditUses.length - 1; i >= 0; i--) if (s.creditUses[i].id === x.id) { s.creditUses.splice(i, 1); break; }
    s.notes.push({ kind: 'double-credit', eventId: x.id, of: payId, orderId: x.oid, custId: x.cust, cents: x.cents, why: 'store credit of ' + dollars(x.cents) + ' used on order ' + x.oid + ' (fact ' + x.id + ') came with a card payment (fact ' + payId + ') that is the same CardPointe order counted already, and its hand-over was set aside — so it was not used again' });
  });
}
/* @money @credit @fold */
function cuTwinLater(s, e, p) {
  const st = String(e.station || ''), ta = s.twinAfter && s.twinAfter.get(st), oid = String(p.orderId || '');
  if (!ta || !ta.cuWhole || p.src || res(s, p.custId) !== ta.cust) return false;
  const i = ta.cuWhole.indexOf(oid); if (i < 0) return false; ta.cuWhole.splice(i, 1);
  s.notes.push({ kind: 'double-credit', eventId: e.id, of: ta.pay, orderId: oid, custId: ta.cust, cents: p.cents, why: 'store credit of ' + dollars(p.cents) + ' used on order ' + oid + ' (fact ' + e.id + ') came with a card payment (fact ' + ta.pay + ') that is the same CardPointe order counted already, and its hand-over was set aside — so it was not used again' });
  if (!ta.todo.length && !(ta.fee > 0) && !ta.cuWhole.length) s.twinAfter.delete(st);
  return true;
}
/* @money @card @fold */
function cpPaidBy(s, base, oid) { if (!base) return null; for (const x of s.payments.values()) { if (x && x.cp && String(x.cp.orderid) === base && !x.voided && ((x.alloc && x.alloc[oid]) || 0) > 0) return x; } return null; }
/* @money @card @fold */
function cpPartTwin(s, base, p) {
  const oids = twinRows(p).oids; if (!oids.length || oids.some(function (o) { const m = s.byOrder[o]; return !(m && m.paid > 0); })) return null;
  let of = null; for (let i = 0; i < oids.length; i++) { const by = cpPaidBy(s, base, oids[i]); if (!by) return null; if (!of) of = by.id; } return of;
}
/* @money @card @fold */
function twinHand(s, mineId, oid, base, payId, row) {
  const live = (s.handCharge.get(oid) || []).filter(function (x) { const c = s.charges.get(x.id); return !!c && !c.voided; });
  let i = -1; for (let j = 0; j < live.length; j++) if (live[j].id === mineId) { i = j; break; }
  const c = s.charges.get(mineId); if (c.aside) return 0;
  const st = (live[i] || {}).st, other = live.filter(function (x) { return x.st !== st; }), first = i > 0 ? (live.slice(0, i).filter(function (x) { return x.st !== st; })[0] || null) : null, by = first ? null : cpPaidBy(s, base, oid); if (!first && !by) return 0;
  if (by && row === 0) return 0;
  if (by && by.prepay && !other.length && row > 0 && row < c.cents) return twinPart(s, c, oid, by, base, payId, row);
  c.voided = true; c.duplicateOf = first ? first.id : by.id; acct(s, c.custId).charged -= c.cents;
  s.notes.push({ kind: 'double-bill', eventId: mineId, of: c.duplicateOf, orderId: oid, custId: c.custId, cents: c.cents, why: first ? 'order ' + oid + ' was handed over twice — its second card payment (fact ' + payId + ') is the same CardPointe order as the first, so its second charge of ' + dollars(c.cents) + ' (fact ' + mineId + ') was not added' : 'order ' + oid + ' was ' + (by.prepay ? 'prepaid' : 'paid') + ' with CardPointe order ' + base + ' (fact ' + by.id + ') and then handed over with the same card charge (fact ' + payId + '), so its hand-over charge of ' + dollars(c.cents) + ' (fact ' + mineId + ') was not added' });
  return c.cents;
}
/* @money @card @credit @fold */
function twinPart(s, c, oid, by, base, payId, row) {
  const rest = c.cents - row; c.cents = rest; c.aside = row; c.duplicateOf = by.id; acct(s, c.custId).charged -= row;
  s.notes.push({ kind: 'double-bill', eventId: c.id, of: by.id, orderId: oid, custId: c.custId, cents: row, why: 'order ' + oid + ' was prepaid with CardPointe order ' + base + ' (fact ' + by.id + ') and then handed over with the same card charge (fact ' + payId + '), so ' + dollars(row) + ' of its hand-over charge (fact ' + c.id + ') — what the card paid — was not added; the ' + dollars(rest) + ' the store credit paid stands' });
  return row;
}
/* @money @card @fold */
function twinLater(s, ta, e, p) {
  const oid = p.orderId ? String(p.orderId) : '', i = oid ? ta.todo.indexOf(oid) : -1;
  if (i >= 0) { ta.todo.splice(i, 1); const off = twinHand(s, e.id, oid, ta.base, ta.pay, ta.rows ? ta.rows[oid] : undefined); ta.off += off; if (off > 0 && ta.cuWhole && s.charges.get(e.id).voided) ta.cuWhole.push(oid); return off > 0; }
  if (ta.fee > 0 && (ta.off > 0 || (ta.bare && !oid)) && p.cents === ta.fee && (!oid || ta.oids.indexOf(oid) >= 0)) { ta.fee = 0; feeAside(s, s.charges.get(e.id), ta.pay); return true; }
  return false;
}
/* @money @card @credit @fold */
function leftOf(s, base) { if (!base) return null; for (const x of s.payments.values()) { if (x && x.cp && String(x.cp.orderid) === base && !x.voided && LEFT1056.test(String(x.note || ''))) return x; } return null; }
/* @money @card @credit */
const LEFT1056 = /^Card overpayment — (?:given as store credit|store credit suggested)/;
const GAVE1056 = /^Card overpayment — given as store credit/;
/* @money @card @credit @fold */
function swapOf1056(s, p) { const base = String((p.cp && p.cp.orderid) || ''), q = leftOf(s, base); return (q && GAVE1056.test(String(p.note || '')) && !GAVE1056.test(String(q.note || ''))) ? base : ''; }
/* @money @credit @fold */
function giveSwap1056(s, la, e) { const pr = proposals(s).filter(function (x) { return x.cpOrder === la.swap && res(s, x.custId) === la.cust && x.cents === la.cents && (x.status === 'open' || x.status === 'approved'); })[0] || null;
  if (pr && pr.status === 'approved') return false;
  if (pr) sugAside1056(s, pr, e.id); else (s.sugAside || (s.sugAside = new Map())).set(la.swap, { cust: la.cust, cents: la.cents, credit: e.id });
  return true; }
/* @money @credit @fold */
function copyOf1056(s, pd) { const cust = res(s, pd.custId), tag = '(CardPointe order ' + pd.cpOrder + ')';
  return proposals(s).some(function (x) { return x !== pd && x.cpOrder === pd.cpOrder && x.cents === pd.cents && res(s, x.custId) === cust && (x.status === 'open' || x.status === 'approved'); })
    || grants(s).some(function (g) { return g.cents === pd.cents && res(s, g.custId) === cust && String(g.reason || '').indexOf(tag) >= 0; }); }
/* @money @card @credit @fold */
function copyDrop1056(s, pd, e) { const cust = res(s, pd.custId), tag = '(CardPointe order ' + pd.cpOrder + ')', ow = [];
  for (const c of s.charges.values()) { if (c && !c.voided && c.cents === pd.cents && res(s, c.custId) === cust && /^Owed back — /.test(String(c.note || '')) && String(c.note).indexOf(tag) >= 0) ow.push(c); }
  if (ow.length < 2) return; const c = ow.filter(function (x) { return /^Owed back — store credit suggested/.test(String(x.note)); }).pop() || ow[ow.length - 1], k = ow[0] === c ? ow[1] : ow[0], a = acct(s, c.custId);
  c.voided = true; c.duplicateOf = k.id; a.charged -= c.cents; a.balance = a.charged - a.adjusted - a.paid + a.refunded; pd.dropped = c.id;
  s.notes.push({ kind: 'double-bill', eventId: c.id, of: k.id, orderId: c.orderId || null, custId: c.custId, cents: c.cents, leftover: true, why: 'CardPointe order ' + pd.cpOrder + '\'s left-over of ' + dollars(c.cents) + ' was charged twice (facts ' + k.id + ' and ' + c.id + ') and its suggested store credit (fact ' + pd.id + ') was declined as the second booking\'s copy (fact ' + e.id + '), so the charge of fact ' + c.id + ' was not added' }); }
/* @money @credit */
function sugAside1056(s, pr, credId) { pr.status = 'aside';
  s.notes.push({ kind: 'double-credit', eventId: pr.id, of: credId, custId: pr.custId, cents: pr.cents, swap: true, why: 'store credit of ' + dollars(pr.cents) + ' suggested (fact ' + pr.id + ') for CardPointe order ' + pr.cpOrder + '\'s left-over — another press of the same held card answer gave that ' + dollars(pr.cents) + ' as store credit (fact ' + credId + ')' }); }
/* @money @credit @fold */
function approvedTwice1056(s, e, p) { const pr = proposalOf(s, p.proposalId);
  if (!pr || (pr.status !== 'approved' && pr.status !== 'aside') && pr.status !== 'declined' || !pr.creditId || pr.creditId === e.id) return false;
  s.notes.push({ kind: 'double-credit', eventId: e.id, of: pr.creditId, custId: p.custId, cents: p.cents, proposalId: pr.id, why: 'store credit of ' + dollars(p.cents) + ' (fact ' + e.id + ') approves the suggestion ' + pr.id + ' that store credit (fact ' + pr.creditId + ') approved already — so it was not given again' }); return true; }
/* @money @card @credit @fold */
function leftPrepay(s, base, p, e) { if (!base) return; const ids = []; for (const x of s.payments.values()) { if (x && x.cp && String(x.cp.orderid) === base && !x.voided && x.prepay && res(s, x.custId) === res(s, p.custId)) ids.push(x.id); } if (!ids.length) return;
  s.notes.push({ kind: 'left-prepay', eventId: ids[0], of: e.id, custId: p.custId, cents: p.cents, cpOrder: base, why: 'CardPointe order ' + base + ' is counted as a card prepay (fact ' + ids.join(', ') + ') — another press of the same answer ' + (/store credit suggested/.test(String(p.note || '')) ? 'suggested ' + dollars(p.cents) + ' of it to the owner as the customer\'s store credit (fact ' + e.id + '), and that suggestion stands: the prepay is the same money as the suggested store credit' : 'gave ' + dollars(p.cents) + ' of it to the customer as store credit (fact ' + e.id + '), and that store credit stands: the prepay is the same money as the store credit') }); }
/* @money @card @fold */
function feeAside(s, c, payId) { c.voided = true; c.duplicateOf = payId; acct(s, c.custId).charged -= c.cents;
  s.notes.push({ kind: 'double-bill', eventId: c.id, of: payId, orderId: c.orderId || null, custId: c.custId, cents: c.cents, leftover: /^Owed back — /.test(String(c.note || '')) || undefined, why: (/^Owed back — (?:given as store credit|store credit suggested)/.test(String(c.note || '')) ? 'the left-over charge of ' : 'the card fee of ') + dollars(c.cents) + ' (fact ' + c.id + ') came with a card payment (fact ' + payId + ') that is the same CardPointe order counted already, so it was not added' }); }
/* @money @customer @fold */
function mergeRoots(s) { const out = new Set(); for (const k in s.alias) out.add(res(s, k)); return out; }
