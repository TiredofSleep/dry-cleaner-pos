/* @card @money @fold — adding one fact to the books (src/money/04-fold.js) */
/* @money @card @drawer @credit @refund @fold — one fact into the money */
function stepOne(s, e, p) {
    const charges = s.charges, payments = s.payments, byCardOrder = s.byCardOrder, byCardBase = s.byCardBase, customers = s.customers, notes = s.notes, adjustments = s.adjustments, creditUses = s.creditUses, returns = s.returns;
    const alias = s.alias, earmarks = s.earmarks, drawers = s.drawers, openAt = s.openAt, arNet = s.arNet, arFirst = s.arFirst, arCols = s.arCols;
    if (arBook(e, p, arNet, arFirst, charges, payments, notes)) return;
    doubleCollect(e, p, arCols, notes);
    if (e.type === 'money.logged') { if (p.alarm) notes.push({ kind: 'alarm', eventId: e.id, custId: p.custId || null, title: p.title, why: p.detail }); return; }
    if (e.type === 'money.noted') { if (e.payload) s.noted.set(String(p.src), p.note); return; }
    if (e.type === 'money.merged') {
      const from = res(s, p.from), into = res(s, p.into); if (from === into) { notes.push({ kind: 'invalid', eventId: e.id, why: 'a merge of ' + p.from + ' into ' + p.into + ', which are already one customer' }); return; }
      const a = customers[from]; if (a) { const b = acct(s, into); Object.keys(a).forEach(function (k) { if (typeof a[k] === 'number') { b[k] += a[k]; a[k] = 0; } }); }
      alias[from] = into; return;
    }
    if (e.type === 'drawer.opened') {
      const st = String(p.store);
      if (openAt[st]) { notes.push({ kind: 'invalid', eventId: e.id, why: 'a second drawer opened at store ' + st + ' while ' + openAt[st].id + ' is still open (one drawer per store)' }); return; }
      const d = { id: e.id, store: st, openedAt: happened(p, e), float: p.float, morningCount: p.counted, morningOff: p.counted - p.float, cashIn: 0, cashOut: 0, open: true, closedId: null, counted: null, expected: null, overShort: null, pull: null, leaves: null };
      drawers.push(d); openAt[st] = d;
      d.openCounts = p.counts || null; d.openedBy = e.actor || null;
      if (Math.abs(d.morningOff) >= DRAWER_ALERT_CENTS) notes.push({ kind: 'drawer-morning', eventId: e.id, store: st, float: d.float, counted: p.counted, off: d.morningOff });
      return;
    }
    if (e.type === 'drawer.closed') {
      const st = String(p.store), d = openAt[st];
      if (!d || d.id !== p.openedId) { notes.push({ kind: 'invalid', eventId: e.id, why: 'a close names drawer ' + p.openedId + ', which is not the drawer open at store ' + st }); return; }
      d.open = false; d.closedId = e.id; d.closedAt = happened(p, e); d.counted = p.counted; d.expected = drawerExpected(d); d.overShort = p.counted - d.expected; if (p.matched === true) d.matched = true;
      d.pull = drawerPullOf(p, d); d.leaves = p.counted - d.pull; if (p.target != null) d.target = p.target; delete openAt[st];
      d.counts = p.counts || null; d.closedBy = e.actor || null;
      if (Math.abs(d.overShort) >= DRAWER_ALERT_CENTS) notes.push({ kind: 'drawer-overshort', eventId: e.id, store: st, counted: p.counted, expected: d.expected, off: d.overShort });
      return;
    }
    if (e.type === 'charge.adjusted') { const held = p.kind === 'rounding' && p.prepay === true; acct(s, p.custId).adjusted += held ? 0 : p.cents;   const ad = { id: e.id, custId: p.custId, cents: p.cents, orderId: p.orderId || null, kind: p.kind || null, at: happened(p, e), note: p.reason || '', src: p.src || null }; if (p.offBook != null) ad.offBook = p.offBook; if (held) ad.prepay = true;   adjustments.push(ad); if (p.kind === 'rounding') roundOn(s, ad, p, -p.cents); return; }
    if (e.type === 'credit.issued' && s.leftAside) { const la = s.leftAside.get(String(e.station || '')); if (la && la.cust === res(s, p.custId) && la.cents === p.cents) { s.leftAside.delete(String(e.station || ''));
      if (la.swap && giveSwap1056(s, la, e)) {   }
      else { notes.push({ kind: 'double-credit', eventId: e.id, of: la.pay, custId: p.custId, cents: p.cents, leftover: true, why: 'store credit of ' + dollars(p.cents) + ' (fact ' + e.id + ') came with a card payment (fact ' + la.pay + ') that is the same CardPointe order\'s left-over, already given as store credit or suggested to the owner — so it was not given again' }); return; } } }
    if (e.type === 'credit.issued' && p.proposalId && approvedTwice1056(s, e, p)) return;
    if (e.type === 'credit.issued') { acct(s, p.custId).credit += p.cents; grants(s).push({ id: e.id, custId: p.custId, cents: p.cents, left: p.cents, reason: p.reason || '', at: happened(p, e), by: e.actor || null });
      if (p.proposalId) { const pr = proposalOf(s, p.proposalId);
        if (pr && pr.status === 'declined' && pr.dropped) { const dc = s.charges.get(pr.dropped); if (dc && dc.voided && dc.duplicateOf) { const da = acct(s, dc.custId); dc.voided = false; delete dc.duplicateOf; da.charged += dc.cents; da.balance = da.charged - da.adjusted - da.paid + da.refunded; for (let i = notes.length - 1; i >= 0; i--) if (notes[i].kind === 'double-bill' && notes[i].eventId === dc.id) { notes.splice(i, 1); break; } } pr.dropped = null; }
        if (pr && (pr.status === 'aside' || pr.status === 'declined') && !pr.creditId) pr.creditId = e.id;
        if (pr && pr.status === 'open') { pr.status = 'approved'; pr.decidedBy = e.actor || null; pr.decidedAt = happened(p, e); pr.creditId = e.id; }
        else notes.push({ kind: 'credit-proposal', eventId: e.id, why: 'store credit of ' + dollars(p.cents) + ' was issued for a suggestion that is ' + (pr && pr.status === 'aside' ? 'set aside (another booking of the same held card answer gave or suggested that left-over)' : pr ? 'already ' + pr.status : 'not on file') + ' — the credit stands; a person should check it was not given twice' }); }
      return; }
    if (e.type === 'credit.proposed') { const pr0 = { id: e.id, custId: p.custId, cents: p.cents, reason: p.reason || '', by: p.by || e.station || '', at: happened(p, e), status: 'open', decidedBy: null, decidedAt: null, creditId: null, note: '' }; if (p.cpOrder) pr0.cpOrder = String(p.cpOrder);
      const la1 = s.leftAside && s.leftAside.get(String(e.station || '')); if (la1 && la1.cust === res(s, p.custId) && la1.cents === p.cents) { s.leftAside.delete(String(e.station || '')); pr0.status = 'aside';
        notes.push({ kind: 'double-credit', eventId: e.id, of: la1.pay, custId: p.custId, cents: p.cents, leftover: true, why: 'store credit of ' + dollars(p.cents) + ' suggested (fact ' + e.id + ') came with a card payment (fact ' + la1.pay + ') that is the same CardPointe order\'s left-over, already given or suggested — so it does not wait for the owner again' }); }
      const sg = (pr0.status === 'open' && pr0.cpOrder && s.sugAside) ? s.sugAside.get(pr0.cpOrder) : null; if (sg && sg.cust === res(s, p.custId) && sg.cents === p.cents) { s.sugAside.delete(pr0.cpOrder); proposals(s).push(pr0); sugAside1056(s, pr0, sg.credit); return; }
      proposals(s).push(pr0); return; }
    if (e.type === 'credit.declined') { const pd = proposalOf(s, p.proposalId);
      if (!pd || pd.status !== 'open') { notes.push({ kind: 'invalid', eventId: e.id, why: 'a suggested credit was declined that is ' + (pd ? 'already ' + pd.status : 'not on file') }); return; }
      if (pd.cpOrder && !copyOf1056(s, pd)) { notes.push({ kind: 'invalid', eventId: e.id, why: 'a suggested store credit of ' + dollars(pd.cents) + ' was declined, but the card took it more than it can pay for now (CardPointe order ' + pd.cpOrder + ') — owed back to the customer as store credit, so it is not declined: it still waits for the owner\'s ✓ Approve' }); return; }
      pd.status = 'declined'; pd.decidedBy = e.actor || null; pd.decidedAt = happened(p, e); pd.note = p.reason || ''; if (pd.cpOrder) copyDrop1056(s, pd, e); return; }
    if (e.type === 'credit.removed') { const a = acct(s, p.custId); if (p.cents > a.credit) { notes.push({ kind: 'invalid', eventId: e.id, why: 'store credit of ' + dollars(p.cents) + ' taken away, but only ' + dollars(a.credit) + ' was there' }); return; } a.credit -= p.cents; drawGrants(s, p.custId, p.cents); return; }
    if (e.type === 'credit.used') {
      const a = acct(s, p.custId);
      if (p.cents > a.credit) { notes.push({ kind: 'invalid', eventId: e.id, why: 'store credit of ' + dollars(p.cents) + ' used, but only ' + dollars(a.credit) + ' was available' }); if (!p.src) credNote(s, e, p, null, 0, false); return; }
      if (cuTwinLater(s, e, p)) return;
      const dr = p.src ? null : []; a.credit -= p.cents; a.paid += p.cents; drawGrants(s, p.custId, p.cents, dr); creditUses.push({ id: e.id, custId: p.custId, cents: p.cents, orderId: p.orderId || null, at: happened(p, e), note: p.note || '', src: p.src || null });
      const em = p.orderId && earmarks[p.orderId], em0 = em ? em.drawn : 0; if (em) em.drawn = Math.min(em.cents, em.drawn + p.cents);
      const ex = p.orderId ? p.cents - (em ? em.drawn - em0 : 0) : 0; if (ex > 0) cuOn(s, p.orderId, ex);
      if (em || ex > 0) om(s, p.orderId).drawn = drawnOf(s, p.orderId);
      if (dr) credNote(s, e, p, dr, em ? em.drawn - em0 : 0, undefined, ex > 0 ? ex : 0);
      return;
    }
    if (e.type === 'credit.earmarked') { const em = earmarks[p.orderId] || (earmarks[p.orderId] = { custId: p.custId, orderId: p.orderId, cents: 0, drawn: 0 }); em.cents += p.cents; om(s, p.orderId).credit += p.cents; credNote(s, e, p, null, 0); return; }
    if (e.type === 'credit.earmarkMoved' || e.type === 'credit.earmarkReleased') {
      const from = e.type === 'credit.earmarkMoved' ? p.from : p.orderId, em = earmarks[from];
      if (!em || em.cents < p.cents) { notes.push({ kind: 'invalid', eventId: e.id, why: 'store credit of ' + dollars(p.cents) + ' taken off order ' + from + ', which has only ' + dollars(em ? em.cents : 0) + ' earmarked' }); return; }
      em.cents -= p.cents; em.drawn = Math.min(em.drawn, em.cents); om(s, from).credit -= p.cents; om(s, from).drawn = drawnOf(s, from);
      if (e.type === 'credit.earmarkMoved') { const to = earmarks[p.to] || (earmarks[p.to] = { custId: p.custId, orderId: p.to, cents: 0, drawn: 0 }); to.cents += p.cents; om(s, p.to).credit += p.cents; }
      return;
    }
    if (e.type === 'deposit.forgiven') { om(s, p.orderId).forgiven += p.cents; return; }
    if (e.type === 'rounding.moved') {
      const f = om(s, p.from); if ((f.roundHeld || 0) < p.cents) { notes.push({ kind: 'invalid', eventId: e.id, why: 'a cash rounding of ' + p.cents + '¢ moved off order ' + p.from + ', which holds ' + (f.roundHeld || 0) + '¢ of a prepay\'s rounding' }); return; }
      f.roundHeld -= p.cents; f.roundDown -= p.cents; const t = om(s, p.to); t.roundHeld = (t.roundHeld || 0) + p.cents; t.roundDown = (t.roundDown || 0) + p.cents; return;
    }
    if (e.type === 'deposit.moved') {
      const pay = payments.get(p.paymentId);
      if (!pay) { notes.push({ kind: 'orphan', eventId: e.id, why: 'a deposit move names payment ' + p.paymentId + ' that this copy does not hold' }); return; }
      if (!pay.prepay || pay.voided) { notes.push({ kind: 'invalid', eventId: e.id, paymentId: pay.id, why: 'only live prepaid money follows the clothes (' + (pay.voided ? 'that payment was voided' : 'that payment was taken at a hand-over') + ')' }); return; }
      if ((pay.alloc[p.from] || 0) < p.cents) { notes.push({ kind: 'invalid', eventId: e.id, paymentId: pay.id, why: 'a move of ' + dollars(p.cents) + ' off order ' + p.from + ', where only ' + dollars(pay.alloc[p.from] || 0) + ' of that payment sits' }); return; }
      alloc(s, pay, p.from, -p.cents); alloc(s, pay, p.to, p.cents); return;
    }
    if (e.type === 'charge.posted') { charges.set(e.id, { id: e.id, custId: p.custId, cents: p.cents, orderId: p.orderId || null, at: happened(p, e), voided: false, note: p.what || '', src: p.src || null, onAccount: !!p.onAccount }); acct(s, p.custId).charged += p.cents;
      if (p.rounding === true) { roundOn(s, charges.get(e.id), p, p.cents); return; }
      if (p.orderId && !p.onAccount && !p.src) { const hc = s.handCharge || (s.handCharge = new Map()), k = String(p.orderId); const l = hc.get(k) || []; l.push({ id: e.id, st: e.station || '' }); hc.set(k, l); }
      if (!p.onAccount && !p.src) { const st = String(e.station || ''), ta = s.twinAfter && s.twinAfter.get(st);
        if (ta && res(s, p.custId) === ta.cust) { const aside = twinLater(s, ta, e, p); if (!ta.todo.length && !(ta.fee > 0) && !(ta.cuWhole && ta.cuWhole.length)) s.twinAfter.delete(st); if (aside) return; }
        if (!p.orderId) { const bs = s.bareSince || (s.bareSince = new Map()), l2 = bs.get(st) || []; l2.push(e.id); bs.set(st, l2.slice(-8)); }
        else sinceAdd(s.handSince || (s.handSince = new Map()), st, e.id); }
      return; }
    if (e.type === 'charge.voided') {
      const c = charges.get(p.chargeId);
      if (!c) { notes.push({ kind: 'orphan', eventId: e.id, why: 'a void names charge ' + p.chargeId + ' that this copy does not hold' }); return; }
      if (!c.voided) { c.voided = true; acct(s, c.custId).charged -= c.cents; if (c.rounding && c.orderId) om(s, c.orderId).roundUp -= c.cents; }
      return;
    }
    if (e.type === 'payment.attached') {
      const pay = payments.get(p.paymentId), why = attachWhy(p, pay, charges.values(), adjustments, s.byOrder, function (id) { return res(s, id); });
      if (why) { notes.push({ kind: pay ? 'invalid' : 'orphan', eventId: e.id, paymentId: p.paymentId, why: 'a payment set against its orders: ' + why }); return; }
      attachDo(s, e, p); return;
    }
    if (e.type === 'payment.taken') {
      if (s.leftAside) s.leftAside.delete(String(e.station || ''));
      const st0 = String(e.station || ''), back = (s.bareSince && s.bareSince.get(st0)) || []; if (s.bareSince) s.bareSince.delete(st0);
      const ta0 = s.twinAfter && s.twinAfter.get(st0); if (ta0 && !(p.cp && String(p.cp.orderid) === ta0.base)) s.twinAfter.delete(st0);
      const b0 = (p.method === 'card' && p.cp) ? String(p.cp.orderid) : '', cred = sinceAt(s.credSince, st0, b0), hands = sinceAt(s.handSince, st0, b0);
      const key = (p.method === 'card' && p.cp) ? String(p.cp.orderid) + (p.cp.part ? '#' + p.cp.part : '') : null;
      if (key && byCardOrder.has(key) && !orderlessTwin(s, byCardOrder.get(key), p, e)) { notes.push({ kind: 'duplicate', eventId: e.id, of: byCardOrder.get(key), cpOrder: key, why: 'CardPointe order ' + key + ' recorded twice' }); dropTwin(s, e, p, back, cred, hands); return; }    
      const shape = key ? cardShapeClash(byCardBase, p.cp) : null; if (shape) { notes.push({ kind: 'duplicate', eventId: e.id, of: shape, cpOrder: key, why: 'CardPointe order ' + String(p.cp.orderid) + ' recorded twice — once whole, once in parts' }); dropTwin(s, e, p, back, cred, hands); return; }   /* @card */
      const part2 = (key && p.prepay && p.cp.part && byCardBase.has(b0)) ? cpPartTwin(s, b0, p) : null; if (part2) { notes.push({ kind: 'duplicate', eventId: e.id, of: part2, cpOrder: key, why: 'CardPointe order ' + b0 + ' recorded twice — this part pays only what it has already paid' }); dropTwin(s, e, p, back, cred, hands); return; }
      const part3 = (key && p.cp.part && !p.src) ? partElsewhere(byCardBase, b0, st0) : null; if (part3) { notes.push({ kind: 'duplicate', eventId: e.id, of: part3, cpOrder: key, why: 'CardPointe order ' + b0 + ' recorded twice — this part comes from another device than the parts of it already counted' }); dropTwin(s, e, p, back, cred, hands); return; }
      const pay = { id: e.id, custId: p.custId, cents: p.cents, method: p.method, orderId: p.orderId || null, prepay: !!p.prepay, full: !!p.full, alloc: {}, cp: p.cp || null, store: (p.store == null ? null : String(p.store)), route: !!p.route, checkNo: p.checkNo ? String(p.checkNo).slice(0, 40) : null, at: happened(p, e), voided: false, refunded: 0, note: p.note || '', src: p.src || null, ar: !!p.ar, refBy: {} };
      if (p.auto) pay.auto = p.auto;   /* @card — the monthly auto-charge */
      payments.set(e.id, pay);
      if (key) { byCardOrder.set(key, e.id); cardShapeNote(byCardBase, p.cp, e.id, p.src ? null : st0); }
      lookAlikeNote(s, pay);
      if (p.hubRecovered) { pay.hubRecovered = true; notes.push({ kind: 'recovered', eventId: e.id, custId: p.custId, cents: p.cents, cpOrder: String(p.cp.orderid), why: dollars(p.cents) + ' · ref ' + String(p.cp.retref || '?') + ' · CardPointe order ' + String(p.cp.orderid) }); }   /* @card */
      if (p.method === 'cash') cashMove(s, p.store, p.cents);
      if (p.prepay && p.alloc) p.alloc.forEach(function (a) { alloc(s, pay, a.orderId, a.cents); });
      else if (p.alloc) {
        pay.rows = p.alloc.map(function (a) { return { orderId: a.orderId || null, cents: a.cents, ar: !!a.ar, note: a.note || '', refunded: 0, reversed: 0 }; });
        p.alloc.forEach(function (a) { if (a.orderId) alloc(s, pay, a.orderId, a.cents); });
      }
      else if (p.orderId) alloc(s, pay, p.orderId, p.cents);
      if (pay.prepay) acct(s, p.custId).deposits += p.cents;
      else acct(s, p.custId).paid += p.cents;
      return;
    }
    if (e.type === 'payment.voided' || e.type === 'payment.refunded') {
      const pay = payments.get(p.paymentId);
      if (!pay) { notes.push({ kind: 'orphan', eventId: e.id, why: 'a ' + (e.type === 'payment.voided' ? 'void' : 'refund') + ' names payment ' + p.paymentId + ' that this copy does not hold' }); return; }
      if (e.type === 'payment.voided') {
        if (pay.voided) return;
        if (pay.refunded) { notes.push({ kind: 'invalid', eventId: e.id, paymentId: pay.id, why: 'a void of a payment that was already partly refunded' }); return; }
        pay.voided = true; returns.push(backRow({ paymentId: pay.id, cents: pay.cents, at: happened(p, e), void: true }, p));
        if (p.reversal) { pay.reversed = pay.cents; pay.reversedAt = happened(p, e); pay.reversedNote = p.reason; if (pay.rows) pay.rows.forEach(function (r) { r.reversed = r.cents; r.reversedAt = pay.reversedAt; r.reversedNote = p.reason; }); }
        if (pay.prepay && p.reversal) prepayGivenBack(pay, acct(s, pay.custId), pay.cents, null, true);
        else { if (pay.prepay) acct(s, pay.custId).deposits -= pay.cents; else acct(s, pay.custId).paid -= pay.cents;
          Object.keys(pay.alloc).forEach(function (oid) { alloc(s, pay, oid, -pay.alloc[oid]); }); }
        if (pay.method === 'cash') cashMove(s, p.store != null ? p.store : pay.store, -pay.cents);
        return;
      }
      if (pay.voided) { notes.push({ kind: 'invalid', eventId: e.id, paymentId: pay.id, why: 'a refund of a payment that was voided' }); return; }
      const left = pay.cents - pay.refunded;
      if (p.cents > left) { notes.push({ kind: 'invalid', eventId: e.id, paymentId: pay.id, why: 'a refund of ' + dollars(p.cents) + ' is more than the ' + dollars(left) + ' left on that payment' }); return; }
      pay.refunded += p.cents; returns.push(backRow({ paymentId: pay.id, cents: p.cents, at: happened(p, e), void: false }, p));
      if (p.reversal) { pay.reversed = (pay.reversed || 0) + p.cents; pay.reversedAt = happened(p, e); pay.reversedNote = p.reason; if (!pay.rows) (pay.revs || (pay.revs = [])).push({ cents: p.cents, at: happened(p, e), note: p.reason || '', id: e.id }); }
      if (pay.rows) { let owe = p.cents; const put = function (r) { const take = Math.min(owe, r.cents - r.refunded); if (take > 0) { r.refunded += take; if (p.reversal) { r.reversed += take; r.reversedAt = happened(p, e); r.reversedNote = p.reason; (r.revs || (r.revs = [])).push({ cents: take, at: happened(p, e), note: p.reason || '', id: e.id }); } owe -= take; } };        
        pay.rows.forEach(function (r) { if (p.orderId && r.orderId === p.orderId) put(r); });
        if (p.reversal && !p.orderId) pay.rows.forEach(function (r) { if (owe > 0 && !r.orderId) put(r); });
        pay.rows.forEach(function (r) { if (owe > 0) put(r); }); }
      if (pay.prepay) prepayGivenBack(pay, acct(s, pay.custId), p.cents, p.orderId, !!p.reversal);
      else acct(s, pay.custId).refunded += p.cents;
      if (pay.method === 'cash') cashMove(s, p.store != null ? p.store : pay.store, -p.cents);
    }
}
/* @money @ar @drawer @fold — each money row as fold() has always shown it, on a COPY where it changes */
function shownRows(s, rows, withNotes, any) {
  const noted = s.noted, alias = s.alias, anyNote = !!withNotes && any.note, anyAlias = any.alias;
  const out = Array.from(rows); if (!anyNote && !anyAlias) return out;
  for (let i = 0; i < out.length; i++) {
    const r = out[i], n = anyNote && r.src && noted.get(String(r.src)) != null, m = anyAlias && r && r.custId != null && alias[r.custId];
    if (!n && !m) continue;
    const c = Object.assign({}, r); if (n) c.note = noted.get(String(r.src)); if (m) { c.mergedFrom = c.custId; c.custId = res(s, c.custId); }
    if (n && c.attached && c.rows) c.rows = c.rows.map(function (w) { return w.att ? Object.assign({}, w, { note: c.note }) : w; });
    out[i] = c;
  }
  return out;
}
/* @money @card @fold — the money as fold() has always answered it, worked out from the state and never changing it */
function moneyView(s) {
  bare(s);
  let anyAlias = false; for (const k in s.alias) { anyAlias = true; break; }
  const any = { note: s.noted.size > 0, alias: anyAlias };
  const payments = shownRows(s, s.payments.values(), true, any), notes = s.notes.slice();
  const live = payments.filter(function (x) { return x.method === 'card' && !x.voided; }), keepers = mergeRoots(s);
  const lookAlike = lookAlikesAfter(live, function (x) { return s.lkTwin.has(x.id) || keepers.has(x.custId); });
  for (let i = 0; i < live.length; i++) for (const j of lookAlike(i)) {
    const a = live[i], b = live[j];
    if (a.custId !== b.custId || a.cents !== b.cents || (a.orderId || '') !== (b.orderId || '')) continue;
    const l4a = a.cp && a.cp.last4, l4b = b.cp && b.cp.last4; if (!l4a || l4a !== l4b) continue;
    if (a.cp.orderid === b.cp.orderid) continue;
    if (Math.abs((a.at || 0) - (b.at || 0)) > DOUBLE_WINDOW_MS) continue;
    notes.push({ kind: 'suspect', eventId: b.id, of: a.id, why: 'two card charges of ' + dollars(a.cents) + ' on card ···' + l4a + (a.orderId ? ' for order ' + a.orderId : '') + ', ' + Math.round(Math.abs((b.at || 0) - (a.at || 0)) / 60000) + ' min apart, CardPointe orders ' + a.cp.orderid + ' and ' + b.cp.orderid });
  }
  return { customers: s.customers, payments: payments, charges: shownRows(s, s.charges.values(), true, any), drawers: s.drawers.slice(), orders: s.byOrder, earmarks: s.earmarks, adjustments: shownRows(s, s.adjustments, true, any), creditUses: shownRows(s, s.creditUses, true, any), returns: shownRows(s, s.returns, false, any), notes: notes, merged: s.alias,
    creditGrants: grants(s).filter(function (g) { return g.left > 0; }).map(function (g) { return Object.assign({}, g, { custId: res(s, g.custId) }); }),
    creditProposals: proposals(s).map(function (x) { const o = Object.assign({}, x, { custId: res(s, x.custId) }); if (x.status === 'open' && x.cpOrder && copyOf1056(s, x)) o.copy = true; return o; }) };
}
const INC = {
