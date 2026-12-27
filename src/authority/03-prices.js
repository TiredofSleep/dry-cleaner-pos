/* @permission @hub @order — why a price may be changed (src/authority/03-prices.js) */
  /* @permission @hub @fold — the staff facts and refunds read up to now */
  const staffNow = function (master, staged) {
    const rec = readings.readingsOf(master), to = rec.head();
    if (to < seen || rec.gen() !== gen) { gen = rec.gen(); seen = 0; facts = []; memoKey = ''; refunds = new Map(); }
    if (to > seen) { rec.ofTypes(WATCHED, seen).forEach(function (m) { if (CHANGES[m.type]) facts.push(m); else refundStep(refunds, m); }); seen = to; }
    const mine = (staged || []).filter(function (x) { return CHANGES[x.type]; });
    const key = facts.length + (mine.length ? '|' + mine.length + '|' + mine[mine.length - 1].id : '');
    if (key !== memoKey) { memo = staffAgg.fold(mine.length ? facts.concat(mine) : facts); memoKey = key; }
    return memo;
  };
  /* @permission @order @money @hub */
  const detailWhy = function (e, master, staged, readers) {
    const p = e.payload || {};
    if ((p.lines || []).some(function (l) { return l && l.redo === true; })) { const r0 = orderAfter(orderNow(readers, p.orderId), p.orderId, staged) || bagStaged(staged, p.orderId), rg = redoGuard(r0, p.lines, staffNow(master, staged), seenOn(readers, r0)); if (rg) return rg; }
    if (!p.record && (p.lines || []).some(function (l) { return l && l.typedBy; })) { const t0 = orderAfter(orderNow(readers, p.orderId), p.orderId, staged) || bagStaged(staged, p.orderId), kin = t0 && t0.parentId ? moneyOn(readers, t0.parentId, staged) : null, own = moneyOn(readers, p.orderId, staged); if (kin) ['paid', 'deposit', 'credit', 'drawn', 'forgiven'].forEach(function (f) { if (Number(kin[f]) > 0) own[f] = (Number(own[f]) || 0) + Number(kin[f]); });
      const tg = typedGuard(t0, p.lines, staffNow(master, staged), own, seenOn(readers, t0)); if (tg) return tg; }
    if (!p.record && !p.splitParent) { const rw = redoAllWhy(orderAfter(orderNow(readers, p.orderId), p.orderId, staged), p); if (rw) return rw; }
    if (p.record || p.splitParent) return null;
    const live = orderNow(readers, p.orderId); if (!p.setFix && !(live && live.status === 'pickedup') && !(staged || []).some(function (x) { return x.type === 'order.pickedup' && x.payload && x.payload.orderId === p.orderId; })) return null;
    const od = orderAfter(live, p.orderId, staged), staff = staffNow(master, staged), who = e.actor ? (staff.byId.get(e.actor) || null) : null;
    if (p.setFix) return setFixGuard(od, moneyOn(readers, p.orderId, staged), who, staff, p.setFix.was, p.setFix.readyAt);
    return pickedGuard(od, who, staff);
  };
  /* @permission @detail @hub */
  const personWhy = function (e, master, staged, readers) {
    const p = e.payload || {}, staff = staffNow(master, staged);
    if ((p.lines || []).some(function (l) { return l && l.redo === true; })) { const base = orderAfter(orderNow(readers, p.orderId), p.orderId, staged), rg = redoGuard(base ? base : bagStaged(staged, p.orderId), p.lines, staff, seenOn(readers, base)); if (rg) return rg; }
    if ((p.lines || []).some(function (l) { return l && l.typedBy; })) { const t0 = orderAfter(orderNow(readers, p.orderId), p.orderId, staged) || bagStaged(staged, p.orderId), tg = typedGuard(t0, p.lines, staff, null, seenOn(readers, t0)); if (tg) return tg; }
    if (p.setFix && !p.record && !p.splitParent && staff && staff.employees.length) {
      const who = e.actor ? (staff.byId.get(e.actor) || null) : null;
      if (!who || who.active === false) return 'a re-price must name the person who chose it, an active employee';
      return needs('unrack')({}, who, staff);
    }
    return null;
  };
  /* @permission @detail @employee @hub */
  const redetailWho = function (e, master, staged, readers) {
    const p = e.payload || {}, staff = staffNow(master, staged); if (!staff || !staff.employees.length) return null;
    const who = e.actor ? (staff.byId.get(e.actor) || null) : null; if (who && who.active !== false) return null;
    if (typeof p.orderId !== 'string' || !p.orderId) return null;
    if (!carriesDetail(orderAfter(orderNow(readers, p.orderId), p.orderId, staged) || bagStaged(staged, p.orderId))) return null;
    const named = e.actor ? '"' + String(e.actor).slice(0, 64) + '" is not one' : 'this one names nobody';
    if (e.type === 'order.bagged') return 'a ticket already detailed is cut into bags only under the person doing it, an active employee (' + named + ') — nothing was changed. Open Assemble with your own PIN and bag it again';
    if (e.type === 'order.split') return 'a ticket already detailed is split only under the person doing it, an active employee (' + named + ') — nothing was changed';
    return 'a ticket already detailed is detailed again only under the person doing it, an active employee (' + named + ') — nothing was changed. Open it on Detail with your own PIN and save it again';
  };
  /* @permission @order @customer @employee @hub */
  const custMoveWho = function (e, master, staged) {
    const p = e.payload || {}, st = p.set; if (!st || typeof st !== 'object' || !Object.prototype.hasOwnProperty.call(st, 'custId')) return null;
    const staff = staffNow(master, staged); if (!staff || !staff.employees.length) return null;
    const who = e.actor ? (staff.byId.get(e.actor) || null) : null; if (who && who.active !== false) return null;
    return 'a ticket is moved to another customer only under the person doing it, an active employee (' + (e.actor ? '"' + String(e.actor).slice(0, 64) + '" is not one' : 'this one names nobody') + ') — nothing was changed. Use 👤 Change customer on the ticket with your own PIN';
  };
  /* @permission @hub — the verdict on one fact */
  const verdictOf = function (e, master, staged, bundle, readers) {
    if (TRUSTED.indexOf(e.station) >= 0) return null;
    if (readers && (e.type === 'order.received' || e.type === 'order.bagged')) { let ma = null; try { ma = madeAgainWhy(e, readers, staged); } catch (err) { return { alert: guardFault(e, err) }; } if (ma) return ma; }
    if (readers && (e.type === 'order.bagged' || e.type === 'order.split')) { let bw0 = null; try { bw0 = redetailWho(e, master, staged, readers); } catch (err) { return { alert: guardFault(e, err) }; } if (bw0) return bw0; }
    if (e.type === 'order.set') { const mw = custMoveWho(e, master, staged); if (mw) return mw; }
    if (readers && e.type === 'order.detailed') {
      let dw = null; try { dw = detailWhy(e, master, staged, readers); } catch (err) { return { alert: guardFault(e, err) }; }
      if (dw && !(bundle && bundle.lost > 0)) return dw;
      let rw0 = null; try { rw0 = redetailWho(e, master, staged, readers); } catch (err) { return { alert: guardFault(e, err) }; } if (rw0) return rw0;
      if (dw && bundle && bundle.lost > 0) { let pw = null; try { pw = personWhy(e, master, staged, readers); } catch (err) { pw = null; } if (pw) return pw; }
      if (dw && bundle && bundle.lost > 0) return { alert: reofferJudged(e, dw) };
      if (dw) return dw;
    }
    const rw = (e.type === 'charge.adjusted' && e.payload && e.payload.kind === 'rounding') ? roundingWhy(e, master, staged, cashRuleSaid(readers)) : null;
    if (e.type === 'charge.adjusted' && e.payload && e.payload.kind === 'rounding' && !rw) return null;
    if (readers && e.type === 'credit.used') { let cw = null; try { cw = creditUseWhy(e, readers, staged, bundle); } catch (err) { return { alert: guardFault(e, err) }; } if (cw) return cw; }
    if (e.type === 'order.voided') { let bu = false; try { bu = bagUndoOk(e, readers, staged, master); } catch (err) { return { alert: guardFault(e, err) }; } if (bu) return null; }
    if (HUB_ONLY.indexOf(e.type) < 0 && !ruleOf(e)) return null;
    const staff = staffNow(master, staged), ctx = { refunds: refundLookup(refunds, staged) };
    if (grantCheck) { ctx.check = grantCheck; ctx.grants = bundle && bundle.grants; }
    if (readers && Object.prototype.hasOwnProperty.call(BOARD_WORDS, e.type)) ctx.board = boardCtx(readers, staged, scopeOf);
    const lw = (e.type === 'clock.in' || e.type === 'clock.out') && e.actor ? staff.byId.get(e.actor) || null : null;
    if (latePunch(e, lw)) return { alert: { key: 'late-punch:' + e.id, kind: 'late-punch', station: e.station, note: '⏰ ' + lw.name + ' clocked ' + (e.type === 'clock.in' ? 'in' : 'out') + ' at ' + new Date(e.payload.at).toLocaleString('en-US', { timeZone: SHOP.TIMEZONE, month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' on ' + e.station + ', which had no internet then, and their PIN was switched off before it came back. It is on their time now. If you had already typed those hours in, look at that day under Payroll → Time entries.' } };
    const why = judge(e, staff, ctx);
    if (rw) return why ? rw + ' — so it is judged as a write-off: ' + why : null;
    if (why || !CHANGES[e.type] || (bundle && bundle.lost > 0)) return why;
    const told = staffAgg.outrankedAlert(facts, e, staff);
    return told ? { alert: told } : null;
  };
  return function (e, master, staged, bundle, readers) {
    const v = verdictOf(e, master, staged, bundle, readers);
    if (!v && readers && (e.type === 'customer.created' || e.type === 'customer.edited')) {
      let tw = null; try { tw = twinTold(e, readers, bundle, staged, twinM, readings.readingsOf(master).head()); } catch (err) { twinM = twinMemo(); tw = { key: 'twin-check-fault:' + new Date().toLocaleDateString('en-CA', { timeZone: SHOP.TIMEZONE }), kind: 'twin-check-fault', station: e.station, note: '⚠ The hub could not run its one-customer-per-name-and-phone check on a ' + e.type + ' from ' + e.station + ' (' + String((err && err.message) || err).slice(0, 160) + ') — customers are still saved, unchecked. Tell the owner.' }; }
      return tw ? { alert: tw } : null;
    }
    if (v || !readers || !MONEY_ON_ORDER[e.type]) return v;
    let al = null; try { al = voidedMoney(e, readers, staged); } catch (err) { al = guardFault(e, err); }
    return al ? { alert: al } : null;
  };
}
/* @permission @order @money @hub */
function repriceWhy(q, master, readers, staffFold) {
  const o = orderNow(readers, q.orderId), staff = staffFold, who = q.actor ? (staff.byId.get(q.actor) || null) : null;
  return setFixGuard(o, moneyOn(readers, q.orderId, []), who, staff, q.was, q.readyAt);
}

module.exports = { judgeFor: judgeFor, judge: judge, TRUSTED: TRUSTED, HUB_ONLY: HUB_ONLY, RULES: Object.keys(RULES), refundsIndex: refundsIndex, refundsFollow: refundsFollow, refundLookup: refundLookup,
  refundRule: refundRule, ownerOnly: ownerOnly, setFixGuard: setFixGuard, pickedGuard: pickedGuard, voidedMoney: voidedMoney, repriceWhy: repriceWhy, redoGuard: redoGuard, typedGuard: typedGuard,
  BOARD_WORDS: BOARD_WORDS, boardCtx: boardCtx };
