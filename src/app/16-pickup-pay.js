/* @pickup @money @drawer — pickup: finishing, cash and change, splitting a payment, the paid screen (src/app/16-pickup-pay.js) */
  /* @pickup @money @card — the hand-over's one sale */
  function pkComplete(cid, how, card, fee, extra) {
    var v = views(), c = v.customers.filter(function (x) { return x.id === cid; })[0]; if (!c) return;
    var L = pkLists(c, v), p = pkFor(cid), plan = pkPlan(c, v, how, { payer: pkPayer(v, c) });
    if (plan.refused) { if (card) { pkCardAlarm(c, card, plan.refused + ' — the orders changed on another tablet while the card was running.'); return; } toast(plan.refused, true); return; }
    if (card && plan.open + fee !== card.cents) { pkCardAlarm(c, card, 'The amount changed while the card was running — ' + money(card.cents) + ' was charged, ' + money(plan.open + fee) + ' is due now. Nothing was recorded: a manager should check CardPointe.'); return; }   /* @card */
    var first = L.sel[0], cpId = card ? String(card.orderid || ('V2' + uid('x'))).slice(0, 24) : '';
    var rnd = (how === 'cash' && !card && plan.open > 0) ? V2.money.cashRoundSale(plan.open, plan.facts) : { payCents: plan.open, roundCents: 0 };    
    if (rnd.roundCents && extra && extra.got != null) rnd = V2.money.cashTendered(plan.open, extra.got, rnd);
    if (extra && extra.got != null && extra.got < rnd.payCents) { toast('Cash received is less than the ' + money(rnd.payCents) + ' due — nothing was recorded', true); render(); return; }
    if (rnd.roundCents) plan = Object.assign({}, plan, { facts: V2.money.cashRoundFacts(plan.facts, { roundCents: rnd.roundCents, owed: plan.open, custId: cid, orderId: first.id, store: store() }), open: rnd.payCents, owed: plan.open });
    var cpOf = function () { var x = { orderid: cpId, retref: card.ref || '', last4: card.last4 || '' }; if (card.brand) x.brand = String(card.brand).slice(0, 20); if (card.auth) x.auth = String(card.auth).slice(0, 40); return x; };
    var note1076 = L.sel.some(function (o) { return p.pre[o.id] === 'later'; }) ? ((card && (card.entry === 'keyed' || (card.entry !== 'reader' && L.later))) ? 'Paid by phone — to be picked up' : 'Paid now — to be picked up') : '', later1076 = L.later ? note1076 : '';
    for (var i = 0; i < plan.facts.length; i++) { var f = plan.facts[i];
      if (f.type === 'payment.taken') { f.payload.store = store(); if (extra && extra.checkNo) f.payload.checkNo = String(extra.checkNo).slice(0, 40); if (card) f.payload.cp = cpOf(); if (note1076 && f.payload.prepay && p.pre[f.payload.orderId] === 'later') f.payload.note = note1076; }
      if (card) continue;   /* @card */
      if (!rec(f.type, f.key, f.payload)) { render(); return; } }
    if (fee > 0) {
      plan.facts.push({ type: 'charge.posted', key: cid, payload: { custId: cid, cents: fee, orderId: first.id, what: ((v.pricebook.cardFee && v.pricebook.cardFee.label) || 'Card fee').slice(0, 80) } });
      plan.facts.push({ type: 'payment.taken', key: cid, payload: { custId: cid, cents: fee, method: 'card', orderId: first.id, store: store(), cp: cpOf() } });
    }
    if (card) plan.facts = V2.money.oneChargeFacts(plan.facts);
    if (card && !recCardSale(cid, first.id, plan.facts, card)) { render(); return; }   /* @card */
    var method = how === 'account' ? 'Account' : how === 'check' ? 'Check' : how === 'card' ? 'Card' : (plan.open > 0 || rnd.roundCents ? 'Cash' : (L.sel.some(function (o) { return V2.prepay.orderMoney(v.money, o.id).paid > 0; }) ? 'Prepaid' : 'Store credit'));
    var nums = L.sel.map(function (o) { return o.number + (!L.later && p.pre[o.id] === 'later' ? ' (paid now — KEPT for later, not handed over)' : '');   }).concat((plan.arRows || []).map(function (r) { return r.label; })), chg = extra && extra.got != null ? extra.got - plan.open : null, txn = esc((extra && extra.checkNo) || (card && card.ref) || '');
    var rcpt = V2.print.pickupReceipt(L.sel, v.pricebook, v.customers, method, plan.open, plan.credit,     chg, chg != null ? extra.got : null, (extra && extra.checkNo) || (card && card.ref) || '', fee || 0, p.pre, plan.arRows, rnd.roundCents);        
    pk = { cid: null, excl: {}, pre: {}, mode: null };
    render(); syncNow();
    pkPaidScreen(function (k) { window.__cashChange = chg != null ? chg / 100 : null; window.__cashGot = chg != null ? extra.got / 100 : null;
      k.rcptStash(rcpt, 'receipt', Number(first.store), '');
      return k.pickupPaidHtml(method, plan.open / 100, nums, txn, card && card.last4 ? { brand: card.brand || 'Card', last4: card.last4 } : null, (fee || 0) / 100, plan.credit / 100, rcpt, rnd.roundCents / 100, c, later1076); }, true);
    return true;
  }
  var cashSt = {}, cashW = {};
  /* @pickup @money — what a customer's pickup owes in cash right now */
  function pkDueNow(cid) { var v = views(), c = v.customers.filter(function (x) { return x.id === cid; })[0]; if (!c) return null; var pl = pkPlan(c, v, 'cash'); if (pl.refused) return { refused: pl.refused }; var r = pkCashRnd(pl, cid); return { open: pl.open, ar: pl.ar || 0, pay: r.payCents, round: r.roundCents }; }
  /* @drawer @money @pickup */
  function pkCashRnd(pl, cid) { return (pl && !pl.refused && pl.open > 0) ? V2.money.cashRoundSale(pl.open, pl.facts) : { payCents: (pl && pl.open) || 0, roundCents: 0 }; }    
  /* @drawer @money @pickup */
  function cashKit() { return V2.drawer.cashKit({ state: cashSt, window: cashW, document: document, modal: function (h) { window.__v1modal(h); }, closeModal: function () { window.closeModal(); }, toast: function (m) { toast(m, true); },
    pickupDue: function (cid) { var d = pkDueNow(cid); return d && d.open ? d.pay / 100 : 0; },
    cashRoundNote: function (cid) { var d = pkDueNow(cid); return d && d.open ? V2.drawer.cashRoundLine(d.open, d.round) : ''; },
    cashOwed: function (cid) { var d = pkDueNow(cid); return d && d.open && d.round ? d.open / 100 : null; },
    payPickup: function (cid) { window.closeModal(); pkComplete(cid, 'cash', null, 0, { got: Math.round((Number(cashW.__cashGot) || 0) * 100) }); } }); }
  /* @drawer @pickup — opens the cash box for a pickup */
  function pkCashBox(cid) { var d = pkDueNow(cid); if (!d) return; if (d.refused) { toast(d.refused, true); return; } pk.mode = null; cashW.__cashGot = null; cashKit().payCashCalc(cid); }
  /* @pickup @money — the split's pieces */
  function pkSplitPlan(cid) {
    var v = views(), c = v.customers.filter(function (x) { return x.id === cid; })[0]; if (!c) return null;
    var L = pkLists(c, v); if (L.ask) return { refused: L.ask + ' — it is not paid ahead until the owner decides; untick it to take the rest' };
    var pl = V2.prepay.pickupPlanMany(L.sel, v.money, v.orders, 'cash', pkFor(cid).pre);
    return pl.refused ? { refused: pl.refused } : { open: pl.open, per: (pl.per || []).filter(function (x) { return x.open > 0; }), c: c };
  }
  /* @pickup @money — the ➗ Split payment box */
  window.pkSplitAsk = function (cid) {
    var sp = pkSplitPlan(cid); if (!sp) return; if (sp.refused) { toast(sp.refused, true); return; }
    if (!pkDrawer(views())) { toast('💵 Count a drawer in first — cash and checks go in the drawer', true); return; }
    if (!(sp.open > 0)) { toast('Nothing is owed on this pickup', true); return; }
    window.__v1modal('<h2>➗ Split payment</h2><p>Due now: <b class="big num">' + money(sp.open) + '</b></p>' +
      '<form data-form="pksplit" data-id="' + esc(cid) + '" data-due="' + sp.open + '"><div class="grid3">' +
      '<label>💵 Cash $<input name="cash" inputmode="decimal" autocomplete="off" placeholder="0.00" oninput="pkSplitCalc(this.form)"></label>' +
      '<label>🧾 Check $<input name="check" inputmode="decimal" autocomplete="off" placeholder="0.00" oninput="pkSplitCalc(this.form)"></label>' +
      '<label>Check #<input name="no" autocomplete="off" placeholder="number"></label></div>' +
      '<p id="pksplit-left" style="font-size:18px;margin:12px 0">Left to pay: <b>' + money(sp.open) + '</b></p>' +
      '<p class="muted" style="margin:0 0 10px">The cash and check are recorded now. The pickup screen then shows what is left — press 💳 Card (or any tender) to finish.</p>' +
      '<div class="row end"><button type="button" class="back" onclick="closeModal()">Cancel</button><button class="btn green">Take cash &amp; check now ▶</button></div></form>');
    setTimeout(function () { var i = (document.querySelector('[data-form="pksplit"] [data-field="cash"]') || document.querySelector('[data-form="pksplit"] input')); if (i) i.focus(); }, 0);
  };
  /* @pickup @money — the split box's live "left to pay" */
  window.pkSplitCalc = function (f) {
    var due = Number(f.dataset.due) || 0, cents = function (n) { var el = f.querySelector('[data-field="' + n + '"]') || f.elements[n]; return Math.round((Number(String((el && el.value) || '').replace(/[^0-9.]/g, '')) || 0) * 100); };
    var chk = cents('check'), sc = V2.money.cashFinish(due - chk, cents('cash')), left = due - sc.owes - chk, el = document.getElementById('pksplit-left'), rest = due - chk, rr = rest > 0 ? V2.money.cashTake(rest) : null;
    var rw = function (c) { return '🪙 cash rounding ' + (c < 0 ? '−' : '+') + money(Math.abs(c)); };
    if (el) el.innerHTML = left < 0 ? '<span class="bad">That is ' + money(-left) + ' more than is due</span>' : sc.round ? 'Left ' + (chk ? 'after the check' : 'to pay') + ': <b>' + money(rest) + '</b> <span class="good">— ' + money(sc.cash) + ' in cash finishes it at the nickel (' + rw(sc.round) + ', the Common Cents Act): ' + (chk ? 'the check is taken now, then ' : '') + 'press Complete ' + money(sc.cash) + ' to take the cash with the hand-over</span>' : 'Left to pay: <b>' + money(left) + '</b>' + (left > 0 ? ' <span class="muted">— finish it with 💳 Card or any tender' + (rr && rr.roundCents ? ' · or ' + money(rr.payCents) + ' in cash (' + rw(rr.roundCents) + ')' : '') + '</span>' : ' <span class="good">— paid in full</span>');
  };
  /* @pickup @money — takes the split's cash and check parts */
  function pkSplitTake(cid, d) {
    var sp = pkSplitPlan(cid); if (!sp) return; if (sp.refused) { toast(sp.refused, true); return; }
    if (!pkDrawer(views())) { toast('💵 Count a drawer in first', true); return; }
    var cents = function (n) { return Math.round((Number(String(d.get(n) || '').replace(/[^0-9.]/g, '')) || 0) * 100); };
    var cash = cents('cash'), chk = cents('check'), no = String(d.get('no') || '').trim(), sc = V2.money.cashFinish(sp.open - chk, cash), atNickel = !!sc.round;
    if (cash < 0 || chk < 0 || cash + chk <= 0) { toast('Enter a cash or check amount', true); return; }
    if (sc.owes + chk > sp.open) { toast('That is more than the ' + money(sp.open) + ' due — nothing was taken', true); return; }
    if (chk > 0 && !no) { toast('Enter the check number', true); return; }
    var left = sp.per.map(function (x) { return { orderId: x.orderId, open: x.open }; }), facts = [];
    (atNickel ? [['check', chk]] : [['cash', cash], ['check', chk]]).forEach(function (part) { var rest = part[1];
      left.forEach(function (x) { if (rest <= 0 || x.open <= 0) return; var take = Math.min(rest, x.open); x.open -= take; rest -= take;
        var pp = { custId: cid, cents: take, method: part[0], orderId: x.orderId, prepay: true, full: x.open === 0, store: store() }; if (part[0] === 'check') pp.checkNo = no.slice(0, 40);
        facts.push(pp); }); });
    for (var i = 0; i < facts.length; i++) if (!rec('payment.taken', cid, facts[i])) { toast('⚠ Only ' + i + ' of ' + facts.length + ' parts were recorded — check this customer\'s payments before taking more', true); render(); syncNow(); return; }
    window.closeModal(); pk.mode = atNickel ? 'cash' : null; render(); syncNow();
    if (atNickel) { toast((chk ? '➗ Took ' + money(chk) + ' check #' + no + ' — the ' : '➗ The ') + money(sp.open - chk) + ' left is ' + money(sc.cash) + ' in cash at the nickel (🪙 cash rounding ' + (sc.round < 0 ? '−' : '+') + money(Math.abs(sc.round)) + '): press Complete ' + money(sc.cash) + ' to take it with the hand-over'); return; }
    var rest = sp.open - cash - chk;
    toast('➗ Took ' + [cash ? money(cash) + ' cash' : '', chk ? money(chk) + ' check #' + no : ''].filter(Boolean).join(' + ') + (rest > 0 ? ' — ' + money(rest) + ' left: press 💳 Card (or any tender) to finish' : ' — paid in full: press Complete'));
  }
  /* @drawer — the cash box works the change out again as the amount handed over is typed */
  window.cashCalc = function () { cashKit().cashCalc(); };
  /* @drawer — a quick-amount button on the cash box */
  window.setCash = function (x) { cashKit().setCash(x); };
  /* @drawer @pickup @money — Complete on the cash box */
  window.cashDone = function (cid) { var d = pkDueNow(cid); if (!d) return; if (d.refused) { toast(d.refused, true); return; } cashSt.__cashDue = d.pay / 100; cashSt.__cashOwed = d.open && d.round ? d.open / 100 : null; cashKit().cashDone(cid); };    
  /* @pickup @receipt — the screen after money is taken */
  function pkPaidScreen(draw, keys) { var k = pkKit(views()); window.__v1modal('<div class="v1rep">' + draw(k) + '</div>'); if (keys) keysKit().pickupReceiptKeys(); }
  /* @receipt @print — prints the pickup receipt through the tablet's gated print */
  window.pickupPrintReceipt = function () { pkKit(views()).pickupPrintReceipt(); };
  /* @pickup @nav — Continue after a pickup */
  window.pickupFinish = function () { pkKit(views()).pickupFinish(); };
  /* @pickup @quick @nav — the paid screen's 🧾 Quick drop-off */
  window.pickupQuick = function (cid) { pkKit(views()).pickupQuick(cid); };
  /* @pickup @quick @nav */
  function pkQuickOpen(cid) {
    if (tab === 'customers' && pick.cust === cid && !pick.order) { custQk = { cid: cid, v: true }; render(); } else window.startQuick(cid);
    setTimeout(function () { var qf = keysTopBox() ? null : document.querySelector('#main form[data-form="neworder"]'); if (qf) { qf.setAttribute('tabindex', '-1'); qf.focus(); } }, 0);
  }
  /* @pickup @quick @keyboard */
  function pkQuickEnter(ev) {
    if (ev.key !== 'Enter' && ev.keyCode !== 13) return;
    var b = document.activeElement; if (!b || b.id !== 'pkQuick' || !document.getElementById('pkDone')) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); b.click();
  }
  window.addEventListener('keydown', pkQuickEnter, true);
  var qk = { cid: null, f: {} }, qkPick = null, qkSecond = null, dnPick = null;
