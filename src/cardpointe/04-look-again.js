/* @card @money @refund — a charge that gave no answer is looked up and settled (src/cardpointe/04-look-again.js) */
/* @money @card — record how that run ended */
function cpRunDone(runId, result, extra){ const r = runId ? _cpRuns.get(String(runId).slice(0, 64)) : null; if (r) { r.result = Object.assign({}, result || {}, extra || {}); r.doneAt = Date.now(); } }
/* @card @refund — voids a charge by its reference, through the same store's merchant account it ran under */
function cpVoid(retref, store){ const cp=cpForStore(store); return httpsJson('PUT', cpHostOf(cp), '/cardconnect/rest/void', { 'Authorization': cpAuthHeaderOf(cp) }, { merchid: cp.mid, retref }).then(r => r.json || { status:'error' }); }
/* @card @customer — proves a card before it is saved */
function cpVerifyCard(token, store, expiry, extraOpts){
  const noFallback = !!(extraOpts && extraOpts.noFallback);
  const opts = Object.assign({}, extraOpts || {}, { store: store, capture: 'N', expiry: expiry }); delete opts.noFallback;
  opts.ecomind = opts.ecomind || 'E';
  const vlog = function(step, r){ try { console.log('[verify] store=' + (store||'-') + ' ' + step + ' → ' + (r.status||'?') + (r.message ? ' · ' + r.message : '')); } catch (e) {} };
  return cpAuthCapture(token, 0, opts).then(function (r0) {
    vlog('$0 check', r0);
    if (r0.status === 'approved' || noFallback) return r0;
    return cpAuthCapture(token, 100, opts).then(function (r1) {
      vlog('$1 fallback', r1);
      if (r1.status !== 'approved') { if (!r1.message && r0.message) r1.message = r0.message; return r1; }
      const done = function(){ const out = Object.assign({}, r1); out.via = '$1-auth-void'; return out; };
      if (!r1.ref) return done();
      return cpVoid(r1.ref, store).then(done, done);
    });
  });
}
/* @card @refund — gives money back on a charge by its reference, through the store's own merchant account */
function cpRefund(retref, amountCents, store){ const cp=cpForStore(store); return httpsJson('PUT', cpHostOf(cp), '/cardconnect/rest/refund', { 'Authorization': cpAuthHeaderOf(cp) }, { merchid: cp.mid, retref, amount: cpAmount(amountCents) }).then(r => r.json || { status:'error' }); }
/* @card — asks the gateway the state of one charge by its reference, at the store's own merchant account */
function cpInquire(retref, store){ const cp=cpForStore(store); return httpsJson('GET', cpHostOf(cp), '/cardconnect/rest/inquire/' + encodeURIComponent(retref) + '/' + encodeURIComponent(cp.mid), { 'Authorization': cpAuthHeaderOf(cp) }, null).then(r => r.json || { status:'error' }); }

/* @card @money */
function cardResolve(key, dev){
  const look = idemLook(key), noAns = look.state === 'open' || look.state === 'unknown';
  const mark = function (out) { out.result = Object.assign({}, out.result || {}, { fromLookUp: true }); if (out.result.status === 'approved') { resolvedTell(key, out.result); if (!out.result.alreadyBooked) out.result.where = lookWhere(key, noAns); } return out; };
  if (look.state === 'none') return Promise.resolve(mark({ ok: false, result: { status: 'error', message: 'Nothing was ever sent to CardPointe for this charge — the card was NOT charged. Safe to run it again.', safeRetry: true, neverSent: true } }));
  if (look.state === 'inflight') return Promise.resolve(mark({ ok: false, result: { status: 'error', message: 'That charge is still going through right now — ask again in a moment.', idempotentRefusal: true, inflight: true, orderid: look.orderid } }));
  if (look.state === 'approved') return approvedLook(key, look, dev).then(mark);
  if (look.state === 'declined') return Promise.resolve(mark({ ok: false, result: Object.assign({}, look.result || { status: 'declined' }) }));
  if (!look.orderid) return Promise.resolve(mark({ ok: false, result: { status: 'unknown', message: 'This charge kept no CardPointe order id, so it cannot be looked up here. Check CardPointe by hand. Do NOT run the card again.' } }));
  const cur = idemLoad()[key] || {}, store = cur.store || '';
  if (cur.noLook) return Promise.resolve(mark({ ok: false, result: { status: 'unknown', message: 'This card-reader sale went to CardPointe WITHOUT its order id (the terminal refused it), so it cannot be looked up here. Check CardPointe by hand for the ' + '$' + ((look.cents || 0) / 100).toFixed(2) + ' sale at that time' + (cur.short != null ? ' (the card covered only ' + usd1103(cur.short) + ' of it: cancel or refund that, then settle it as NOT charged)' : cur.maybeShort ? ' and that it was for the full amount' : '') + ', then the owner or a manager settles it (Admin → Devices → 💳 Card answers being checked). Do NOT run the card again.', orderid: look.orderid } }));
  INFLIGHT.add(key);
  return cpResolveUnknown(look.orderid, store, 'charge', { cid: look.cid, store: store, maybeShort: !!cur.maybeShort || cur.short != null }, look.cents, dev || 'look-up', { message: look.message || 'looked up later' }).then(function (r) {
    INFLIGHT.delete(key);
    try {
      if (r && (r.status === 'approved' || r.status === 'declined' || r.safeRetry)) idemFinish(key, r.safeRetry ? Object.assign({}, r, { status: 'declined' }) : r);
      else if (r && r.status === 'unknown') idemUnknown(key, r);
    } catch (e) {}
    return mark({ ok: !!(r && r.status === 'approved'), result: r });
  }, function (e) { INFLIGHT.delete(key); return mark({ ok: false, result: { status: 'unknown', message: 'CardPointe could not be asked (' + String((e && e.message) || e).slice(0, 80) + '). Do NOT run the card again.', orderid: look.orderid } }); });
}
/* @card @money @audit */
function approvedLook(key, look, dev){
  const replay = function () { const bm = bookedMark(key, look.result), there = bm.bookingNow ? bookedThere1056(idemLoad()[key], { at: Date.now(), dev: String(dev || '').slice(0, 60) }, look.orderid ? ' for order ' + look.orderid : '') : '';
    return there ? ({ ok: false, result: { status: 'unknown', bookedThere: true, orderid: look.orderid || '', message: there } }) : { ok: true, result: Object.assign({}, look.result || {}, { idempotentReplay: true }, bm) }; };
  if (!look.orderid || typeof env.booked !== 'function' || env.booked(look.orderid) || !cpConfigured()) return Promise.resolve(replay());
  const cur = idemLoad()[key] || {}, was = look.result || {};
  return cpInquireByOrder(look.orderid, cur.store || '').then(function (q) {
    if (!q || q.state !== 'voided') return replay();
    const r = { status: 'declined', safeRetry: true, voidedOutside: true, orderid: look.orderid, message: 'CardPointe shows order ' + look.orderid + ' VOIDED — nothing charged. The customer\'s card may be charged again.', approvedBefore: { ref: String(was.ref || was.retref || '').slice(0, 40), at: look.at || 0 } };
    idemFinish(key, r);
    cardLog('resolve', dev || 'look-up', { cid: look.cid }, r, { amount: look.cents, via: 'inquire:voided after an approval', orderid: look.orderid, cid: look.cid });
    return { ok: false, result: Object.assign({}, r, { status: 'error' }) };
  }, function () { return replay(); });
}
/* @card @money */
function lookWhere(key, rec){ try { const lk = idemLook(key), door = String(key).split('|')[0]; return heldWhere({ key: key, state: 'unbooked', settled: lk.settled || null, rec: rec, cid: lk.cid || '' }, door === 'paylink' && typeof env.payLinkState === 'function' ? env.payLinkState(String(key).slice(8)) : null); } catch (e) { return ''; } }
/* @card @money */
function resolvedTell(key, r){ try { if (typeof env.onResolved === 'function') env.onResolved(key, r); } catch (e) { try { if (env.onFault) env.onFault('booking a card answer found later (' + String(key).slice(0, 40) + ')', e); } catch (_) {} } }
/* @card @money @owner */
function cardSettle(key, verdict, by, dev, books){
  const look = idemLook(key), who = String(by || 'a person').slice(0, 60), at = Date.now(), oid = look.orderid ? ' for order ' + look.orderid : '';
  if (verdict !== 'charged' && verdict !== 'not-charged') return { ok: false, error: 'Say whether CardPointe shows it charged or not — nothing was changed.' };
  if (look.state === 'none') return { ok: false, error: 'Nothing was ever sent to CardPointe for this charge — there is nothing to settle.' };
  if (look.state === 'inflight') return { ok: false, error: 'That charge is going through right now — wait for its answer. Nothing was changed.' };
  const raw = (idemLoad()[key] || {}).result || null, bank = look.state === 'declined' && !!raw && raw.status === 'declined' && !raw.safeRetry && !raw.notSent;
  const said = function (x) { return verdict === 'charged' ? Object.assign({}, x, { settledBy: who }) : (x.status === 'declined' && (x.safeRetry || x.notSent)) ? Object.assign({}, x, { status: 'error', settledBy: who }) : Object.assign({}, x, { settledBy: who }); };
  const onBooks = !!(look.orderid && typeof env.booked === 'function' && env.booked(look.orderid));
  const bookedNow = (verdict === 'charged' && books && !onBooks) ? { by: who, at: at, dev: String(dev || '').slice(0, 60) } : null;
  if (look.settled) {
    if (look.settled.verdict === verdict && raw && verdict === 'charged' && onBooks) return { ok: true, again: true, alreadyBooked: true, result: Object.assign(said(raw), { alreadyBooked: true }) };
    const there = (look.settled.verdict === verdict && raw && bookedNow) ? bookedThere1056(idemLoad()[key], bookedNow, oid) : '';
    if (there) return seen1056(key, at, { ok: false, bookedThere: true, error: there });
    if (look.settled.verdict === verdict && raw && bookedNow) { const bk0 = (idemLoad()[key] || {}).booked; idemFinish(key, raw, look.settled, (bk0 && bk0.dev && bk0.dev === bookedNow.dev && at - (+bk0.first || +bk0.at || 0) < BOOKED_GRACE_MS) ? Object.assign({}, bookedNow, { first: +bk0.first || +bk0.at, firstBy: (bk0.first && bk0.firstBy) || bk0.by }) : bookedNow); return { ok: true, again: true, result: said(raw) }; }    
    if (look.settled.verdict === verdict && raw) return { ok: true, again: true, result: said(raw) };
    return { ok: false, error: 'Already settled by ' + (look.settled.by || 'a person') + ' as ' + (look.settled.verdict === 'charged' ? 'CHARGED' : 'NOT charged') + oid + ' — nothing was changed.' };
  }
  if (look.state === 'approved' && verdict !== 'charged') return { ok: false, contradicts: 'approved', error: 'CardPointe answered APPROVED' + oid + ' — it charged; book it ("it charged"). Nothing was changed. If it was voided in CardPointe since, press 🔎 Look it up — the hub asks CardPointe again and frees the customer\'s card.' };
  if (look.state === 'declined' && verdict === 'charged') return { ok: false, contradicts: 'declined', error: (bank ? 'CardPointe answered DECLINED' + (raw.message ? ' (' + String(raw.message).slice(0, 80) + ')' : '') : 'CardPointe has no charge') + oid + ' — it did not charge; it is NOT charged. Nothing was changed.' };
  { const sh = (idemLoad()[key] || {}).short; if (sh != null && verdict === 'charged' && look.state === 'unknown') return { ok: false, error: 'CardPointe shows the card covered only ' + usd1103(sh) + ' of this ' + usd1103(look.cents) + ', so it cannot be booked as paid. Cancel or refund the ' + usd1103(sh) + ' in CardPointe, then settle it as NOT charged. Nothing was changed.' };
    if ((idemLoad()[key] || {}).maybeShort && !(idemLoad()[key] || {}).noLook && verdict === 'charged' && look.state === 'unknown') return { ok: false, error: 'This card may have covered less than ' + usd1103(look.cents) + ', and CardPointe has not said how much yet. Press 🔎 Look it up first. Nothing was changed.' }; }
  const settled = { by: who, verdict: verdict, at: at }; if (look.state === 'open' || look.state === 'unknown') settled.rec = true;
  const r = (look.state === 'approved' || look.state === 'declined') ? Object.assign({}, raw)
    : verdict === 'charged' ? { status: 'approved', orderid: look.orderid, settledBy: who, message: 'Settled by ' + who + ': CardPointe shows it charged.' }
    : { status: 'declined', safeRetry: true, orderid: look.orderid, settledBy: who, message: 'Settled by ' + who + ': CardPointe shows it was NOT charged. Safe to run the card again.' };
  idemFinish(key, r, settled, bookedNow);
  cardLog('settle', dev, { cid: look.cid }, r, { amount: look.cents, via: 'person: ' + verdict, orderid: look.orderid, cid: look.cid });
  if (verdict === 'charged') resolvedTell(key, r);
  if (verdict === 'charged' && onBooks) return { ok: true, alreadyBooked: true, result: Object.assign(said(r), { alreadyBooked: true }) };
  return { ok: true, result: said(r) };
}
/* @card @money @audit */
function seen1056(key, at, out){ const cur = idemLoad()[key]; if (cur && cur.booked) { try { idemWrite(Object.assign({}, cur, { booked: Object.assign({}, cur.booked, { seen: at }) })); } catch (e) {} } return out; }
/* @card @money @owner */
function bookedThere1056(cur, now, oid){
  const bk = cur && cur.booked; if (!bk || !bk.dev || !now.dev || bk.dev === now.dev) return '';
  const age = Math.max(0, now.at - (+bk.first || +bk.at || 0)); if (age >= BOOKED_GRACE_MS) return '';
  const left = Math.max(1, Math.ceil((BOOKED_GRACE_MS - age) / 60000)), m = function (n) { return n + ' minute' + (n > 1 ? 's' : ''); }, ag = function (t) { return t < 60000 ? 'less than a minute ago' : m(Math.floor(t / 60000)) + ' ago'; }, ago = ag(age);
  const who = (bk.first && bk.firstBy) || bk.by || 'a person', again = (bk.first && bk.by && bk.by !== who) ? ' (' + bk.by + ' pressed it again there ' + ag(Math.max(0, now.at - (+bk.at || 0))) + ')' : '';
  return 'Not booked here: ' + who + ' pressed "It charged" on tablet ' + bk.dev + ' ' + ago + oid + again + ', and the hub told that tablet to book it. The hub\'s books do not hold it yet. Nothing was changed here. Wait for that tablet to sync, then look again — if that tablet booked it, it then reads as already settled or already on the books here. If that tablet said the hub could not be reached or its answer was lost, press it again on that tablet. If that tablet did not book it, it can be booked here in ' + m(left) + '.';
}
  function cptTermRecover(result, amountCents, ctx, store) { return termRecover(result, amountCents, ctx, store, env); }
