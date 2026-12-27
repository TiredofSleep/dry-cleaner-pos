/* @card @money — the card company over the internet: charge, look up, void (src/cardpointe/03-gateway.js) */
/* @card @money — the ONE place money moves on the gateway */
function cpAuthCapture(token, amountCents, opts){
  opts = opts || {};
  const _idem = String(opts.idem || '').trim();
  if (opts.capture !== 'N' && !String(opts.expiry == null ? '' : opts.expiry).replace(/\D/g,'').slice(0,4)) {
    console.log('  ⚠ refusing to charge token ...' + String(token).slice(-4) + ' with NO expiry (would return "Non-numeric expiry")');
    return Promise.resolve({ status:'error', message:'No card expiry available for this saved card — re-save the card on the terminal (Customer → 💳 card → re-add). Nothing was charged.' });
  }
  const _oid = opts.orderid || cpOrderId(opts.store);
  const _cur = _idem ? idemLoad()[_idem] : null, _replay = !!(_cur && _cur.state === 'finished' && _cur.result && _cur.result.status !== 'declined');
  if (opts.capture !== 'N' && !_replay) { const held = cardHeldFor(opts.cid || '', _idem || String(opts.termKey || '')); if (held) {     console.log('  🔒 HELD ' + (_idem || 'a charge') + ' — ' + held.message.slice(0, 90)); return Promise.resolve(held); } }
  if (_idem && opts.capture !== 'N') {
    const g = idemCheck(_idem, { amount: amountCents, cid: opts.cid || '', orderid: _oid, store: opts.store });
    if (g.replay) {
      const was = Math.round(Number((idemLoad()[_idem] || {}).amount) || 0), now = Math.round(Number(amountCents) || 0);
      if (was && was !== now && g.replay.status === 'approved') { const bm0 = bookedMark(_idem, g.replay), d0 = _idem.split('|')[0], ow = g.replay.orderid ? ' (CardPointe order ' + g.replay.orderid + ')' : '', dol = function (c) { return '$' + (c / 100).toFixed(2); };
        const how = d0 === 'arcollect' ? 'with the same invoices ticked as that charge' : d0 === 'pickup' ? 'with the same orders as that charge' : 'from the same screen for the same amount';
        console.log('  🔑 REFUSED ' + _idem + ' — its approval was for ' + dol(was) + ', not ' + dol(now));
        return Promise.resolve({ status: 'error', notSent: true, cardHeld: true, heldKey: _idem, heldState: bm0.alreadyBooked ? 'booked' : 'unbooked', orderid: g.replay.orderid || '', amountWas: was,
          message: 'This charge\'s earlier approval' + ow + ' was for ' + dol(was) + ', not ' + dol(now) + ' — nothing was charged or handed back. Do NOT charge the card again under it: ' + (bm0.alreadyBooked ? 'that approval is already on the books — take the rest by the card reader, cash or check.' : 'finish it ' + how + ' (it hands back that approval and charges nothing), or the owner or a manager books it (Admin → Devices → 💳 Card answers being checked).') }); }
      console.log('  🔑 idempotent replay for ' + _idem + ' — returning the first answer, charging nothing');
      return Promise.resolve(Object.assign({}, g.replay, { idempotentReplay: true }, bookedMark(_idem, g.replay)));
    }
    if (g.refuse) {
      console.log('  🔑 REFUSED ' + _idem + ' — ' + g.refuse.slice(0, 90));
      const rf = { status: 'error', message: g.refuse, idempotentRefusal: true }; if (g.orderid) rf.orderid = g.orderid; if (g.inflight) rf.inflight = true;
      return Promise.resolve(rf);
    }
    INFLIGHT.add(_idem);
  }
  const cp = cpForStore(opts.store);
  const body = { merchid: cp.mid, account: token, amount: cpAmount(amountCents), currency: 'USD', capture: (opts.capture === 'N' ? 'N' : 'Y'),
    ecomind: opts.ecomind || 'E',
    bin: 'y' };    
  const _exp = String(opts.expiry == null ? '' : opts.expiry).replace(/\D/g,'').slice(0,4);
  if (_exp) body.expiry = _exp;
  else if (opts.capture !== 'N') {
    console.log('  ⚠ refusing to charge token ...' + String(token).slice(-4) + ' with NO expiry (would return "Non-numeric expiry")');
    return Promise.resolve({ status:'error', message:'No card expiry available for this saved card — re-save the card on the terminal (Customer → 💳 card → re-add). Nothing was charged.' });
  }
  if (opts.cvv2)    body.cvv2    = opts.cvv2;
  if (_idem) opts.__idemKey = _idem;
  body.orderid = _oid;
  if (opts.name)    body.name    = opts.name;
  if (opts.address) body.address = opts.address;
  if (opts.city)    body.city    = opts.city;
  if (opts.region)  body.region  = opts.region;
  if (opts.postal)  body.postal  = opts.postal;
  if (opts.cof)   { body.cof = opts.cof; body.cofscheduled = opts.cofscheduled || 'N'; }
  return httpsJson('PUT', cpHostOf(cp), '/cardconnect/rest/auth', { 'Authorization': cpAuthHeaderOf(cp) }, body, CP_AUTH_TIMEOUT_MS
  ).then(function(r){
     if (r.json && r.json.respstat) { const n = cpNormalize(r.json); n.orderid = body.orderid; if (opts.capture === 'N') return n;
       if (n.status === 'error' && !n.requestRejected) return cpResolveUnknown(body.orderid, opts.store, 'charge', { cid: opts.cid || '', store: opts.store }, amountCents, 'gateway', { message: n.message || 'CardPointe answered without a yes or a no' });
       return full1103(n, { orderid: body.orderid, store: opts.store, cents: amountCents, ctx: { cid: opts.cid || '', store: opts.store }, dev: 'gateway' }); }
     const why = 'CardPointe HTTP ' + r.status + (r.error ? ' · ' + r.error : '');
     if (r.status >= 400 && r.status < 500) return { status:'error', message: why, orderid: body.orderid, notSent: true, requestRejected: true };
     if (opts.capture === 'N') return { status:'error', message: why };
     return cpResolveUnknown(body.orderid, opts.store, 'charge', { cid: opts.cid || '', store: opts.store }, amountCents, 'gateway', { message: why });
   })
   .then(function(result){
     try {
       if (_idem && opts.capture !== 'N' && result && (result.status === 'approved' || result.status === 'declined' || result.safeRetry || result.notSent)) {
         idemFinish(_idem, (result.safeRetry || result.notSent) ? Object.assign({}, result, { status: 'declined' }) : result);
       }
       else if (_idem && opts.capture !== 'N' && result && result.status === 'unknown') idemUnknown(_idem, result);
     } catch (e) {}
     if (_idem) INFLIGHT.delete(_idem);
     return result;
   }, function (e) { if (_idem) INFLIGHT.delete(_idem); throw e; });
}
const CPT_AUTH_TIMEOUT_MS = Number(process.env.DCPOS_CPTERM_AUTH_TIMEOUT_MS) || 165000;
const CP_AUTH_TIMEOUT_MS  = Number(process.env.DCPOS_CP_AUTH_TIMEOUT_MS) || 35000;
const CP_RESOLVE_MS = (function(){ const raw = process.env.DCPOS_CP_RESOLVE_MS; const p = raw ? String(raw).split(',') : [];
  const v = function(i, d){ const n = Number(p[i]); return (p.length > i && isFinite(n) && n >= 0 && n < 60000) ? n : d; };
  return { first: v(0, 3000), second: v(1, 12000), voidGap: v(2, 2000) }; })();
/* @money @card */
function cpOrderId(store){ return (SHOP.CARD_PREFIX + String(store == null ? '' : store).replace(/\D/g, '').slice(0, 1) + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)).toUpperCase().slice(0, 19); }
/* @money @card — read an inquireByOrderid answer */
function cpReadInquiry(r){
  if (!r || r.status === 0 || r.status >= 500 || r.json == null) return { state: 'noanswer', why: (r && (r.error || ('HTTP ' + r.status))) || 'no answer' };
  const list = (Array.isArray(r.json) ? r.json : [r.json]).filter(Boolean);
  const live = list.filter(function(t){ return t.respstat === 'A' && !/void/i.test(String(t.setlstat || '')); });
  if (live.length) return { state: 'approved', txn: live[live.length - 1], count: live.length };
  if (list.some(function(t){ return /void/i.test(String(t.setlstat || '')); })) return { state: 'voided' };
  const t0 = list[0] || {};
  if (!list.length || /not found/i.test(String(t0.resptext || ''))) return { state: 'notfound' };
  if (t0.respstat === 'C') return { state: 'declined', txn: t0 };
  return { state: 'noanswer', why: String(t0.resptext || 'unrecognized answer').slice(0, 80) };
}
/* @money @card */
function cpInquireByOrder(orderid, store){
  const cp = cpForStore(store), host = cpHostOf(cp), hdr = { 'Authorization': cpAuthHeaderOf(cp) };
  const paths = ['inquireByOrderid', 'inquireByOrderId'].map(function(n){ return '/cardconnect/rest/' + n + '/' + encodeURIComponent(orderid) + '/' + encodeURIComponent(cp.mid) + '/1'; });
  const at = function(i){ return httpsJson('GET', host, paths[i], hdr, null, CP_AUTH_TIMEOUT_MS).then(function(r){
    if ((r.status === 404 || r.status === 405) && i + 1 < paths.length) return at(i + 1);
    return cpReadInquiry(r); }); };
  return at(0);
}
/* @money @card */
function cpVoidByOrder(orderid, store){
  const cp = cpForStore(store);
  const once = function(n){ return httpsJson('PUT', cpHostOf(cp), '/cardconnect/rest/voidByOrderId', { 'Authorization': cpAuthHeaderOf(cp) }, { merchid: cp.mid, orderid: orderid }, CP_AUTH_TIMEOUT_MS).then(function(r){
    const j = r && r.json;
    if (j && j.respstat === 'A') return { state: 'voided', txn: j };
    if (j && /not found/i.test(String(j.resptext || ''))) return { state: 'notfound' };
    if (j && j.respstat === 'C') return { state: 'refused', why: String(j.resptext || '').slice(0, 80) };
    if (n < 3) return new Promise(function(ok){ setTimeout(ok, CP_RESOLVE_MS.voidGap); }).then(function(){ return once(n + 1); });
    return { state: 'noanswer', why: (r && (r.error || ('HTTP ' + r.status))) || 'no answer' };
  }); };
  return once(1);
}
/* @money @card */
function amtCents1103(v){ const s = String(v == null ? '' : v).trim(); return /^\d{1,12}(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : null; }
/* @money @card */
function looksShort1103(n, cents){
  if (!n || n.status !== 'approved' || !(cents > 0)) return false;
  if (/\bpartial/i.test(String(n.message || ''))) return true;
  const c = amtCents1103(n.approvedAmt), raw = String(n.approvedAmt == null ? '' : n.approvedAmt).trim(); if (c === null || c === cents) return false;
  return raw.indexOf('.') < 0 ? Number(raw) < cents : c < cents;
}
/* @money @card */
function full1103(n, x){
  const mute = !!(n && n.status === 'approved' && x.cents > 0 && amtCents1103(n.approvedAmt) === null && !/\bpartial/i.test(String(n.message || '')));
  if (!mute && !looksShort1103(n, x.cents)) return Promise.resolve(n);
  const ask = function(){ return x.orderid ? cpInquireByOrder(x.orderid, x.store) : n.ref ? cpInquire(n.ref, x.store).then(function(j){ return cpReadInquiry({ status: 200, json: j }); }) : Promise.resolve({ state: 'noanswer' }); };
  const clear = function(q){ return q.state === 'voided' || (q.state === 'approved' && amtCents1103(q.txn.amount) !== null); };
  if (mute) return new Promise(function(ok){ const t = setTimeout(function(){ ok(null); }, AMT_ASK_MS); ask().then(function(q){ clearTimeout(t); ok(q); }, function(){ clearTimeout(t); ok(null); }); }).then(function(q){ const g = q && q.state === 'approved' ? amtCents1103(q.txn.amount) : null; return g !== null && g < x.cents ? undoShort1103(g, Object.assign({ ref: n.ref }, x)) : n; });
  return ask().then(function(q){ return clear(q) ? q : new Promise(function(ok){ setTimeout(ok, CP_RESOLVE_MS.first); }).then(ask); }).then(function(q){
    const got = q.state === 'approved' ? amtCents1103(q.txn.amount) : null, tell = function(out, via){ cardLog('resolve', x.dev, x.ctx, out, { amount: x.cents, via: via, orderid: x.orderid || undefined, cid: x.ctx && x.ctx.cid }); return out; };
    if (got !== null && got >= x.cents) { tell(n, 'amount asked: full'); return n; }
    if (got !== null) return undoShort1103(got, Object.assign({ ref: n.ref }, x));
    if (q.state === 'voided') return tell({ status: 'error', message: 'Not charged: CardPointe shows this charge cancelled. Safe to run the card again.', safeRetry: true, voided: true, orderid: x.orderid }, 'amount asked: voided');
    return tell(unsure1103(x), 'amount asked: ' + q.state);
  });
}
/* @money @card */
function unsure1103(x){ return { status: 'unknown', maybeShort: true, message: 'CardPointe may have approved this for less than ' + usd1103(x.cents) + ' and could not be asked how much. Do NOT count it as paid and do NOT run the card again. Check CardPointe' + (x.orderid ? ' for order ' + x.orderid : '') + ' first.', orderid: x.orderid }; }
const AMT_ASK_MS = 5000;
/* @money @card */
function usd1103(c){ return '$' + (Math.round(Number(c) || 0) / 100).toFixed(2); }
/* @money @card */
function undoShort1103(got, x){
  const off = x.orderid ? cpVoidByOrder(x.orderid, x.store) : cpVoid(x.ref, x.store).then(function(j){ return { state: j && j.respstat === 'A' ? 'voided' : 'noanswer' }; });
  return off.then(function(v){
    const done = v.state === 'voided', base = { short: true, approvedCents: got, askedCents: x.cents, orderid: x.orderid };
    const out = Object.assign(base, done ? { status: 'error', safeRetry: true, voided: true, message: 'This card could only cover ' + usd1103(got) + ' of the ' + usd1103(x.cents) + '. The ' + usd1103(got) + ' was cancelled, so nothing was charged. Please use another way to pay.' }
      : { status: 'unknown', message: 'This card could only cover ' + usd1103(got) + ' of the ' + usd1103(x.cents) + ', and cancelling the ' + usd1103(got) + ' was not confirmed. It is NOT paid. Check CardPointe' + (x.orderid ? ' for order ' + x.orderid : '') + ' first.' });
    cardLog('resolve', x.dev, x.ctx, out, { amount: x.cents, via: 'short ' + (got / 100).toFixed(2) + '/void:' + v.state, orderid: x.orderid || undefined, cid: x.ctx && x.ctx.cid }); return out; });
}
/* @money @card — resolve an unclear answer by order id, BEFORE the counter is told anything */
function cpResolveUnknown(orderid, store, intent, ctx, amountCents, dev, orig){
  const wait = function(ms){ return new Promise(function(ok){ setTimeout(ok, ms); }); };
  const log = function(out, via){ cardLog('resolve', dev, ctx, out, { amount: amountCents, via: via, orderid: orderid, cid: ctx && ctx.cid }); return out; };
  const why = String((orig && orig.message) || 'no answer').slice(0, 80), what = dev === 'gateway' ? 'The charge' : 'The reader';
  return wait(CP_RESOLVE_MS.first).then(function(){ return cpInquireByOrder(orderid, store); }).then(function(q){
    return q.state === 'notfound' ? wait(CP_RESOLVE_MS.second).then(function(){ return cpInquireByOrder(orderid, store); }) : q;
  }).then(function(q){
    if (q.state === 'approved' && intent === 'charge') { const got = amtCents1103(q.txn.amount), n = cpNormalize(q.txn); if (amountCents > 0 && got !== null && got < amountCents) return undoShort1103(got, { orderid: orderid, ref: n.ref, store: store, cents: amountCents, ctx: ctx, dev: dev });
      if (amountCents > 0 && got === null && ((ctx && ctx.maybeShort) || /\bpartial/i.test(String(n.message || '')))) return log(unsure1103({ cents: amountCents, orderid: orderid }), 'inquire:approved, no amount');
      n.status = 'approved'; n.orderid = orderid; n.recovered = 'inquireByOrderid'; return log(n, 'inquire:approved'); }
    if (q.state === 'declined') { const n = cpNormalize(q.txn); n.orderid = orderid; return log(n, 'inquire:declined'); }
    if (q.state === 'voided') return log({ status: 'error', message: 'Not charged: CardPointe shows this order voided. Safe to run the card again.', safeRetry: true, orderid: orderid }, 'inquire:voided');
    return cpVoidByOrder(orderid, store).then(function(v){
      let out;
      if (v.state === 'voided') out = { status: 'error', message: (q.state === 'approved' ? 'Cancelled. CardPointe had approved it, so it was VOIDED.' : what + ' did not finish (' + why + '). CardPointe had the charge, and it was VOIDED.') + ' Nothing charged. Safe to run the card again.', safeRetry: true, voided: true, orderid: orderid };
      else if (v.state === 'notfound' && q.state !== 'approved') out = { status: 'error', message: what + ' did not finish (' + why + '), and CardPointe has no charge for it. Nothing charged. Safe to run the card again.', safeRetry: true, orderid: orderid };
      else out = { status: 'unknown', message: 'Could not confirm with CardPointe whether this charged (' + why + '). Do NOT run the card again. Check CardPointe for order ' + orderid + ' first.', orderid: orderid };
      return log(out, 'inq:' + q.state + '/void:' + v.state);
    });
  });
}
/* @money @card @error */
function oidRefused1053(r, amountCents) {
  if (r.status === 'declined' || r.requestRejected) return r;
  const m = String(r.message || ''), amt = '$' + ((Math.round(Number(amountCents) || 0)) / 100).toFixed(2);
  if (/already in use|CancellableTask/i.test(m)) return Object.assign({}, r, { notSent: true });
  if (r.readerSaid && /^\s*(timed? ?out waiting for (the )?card|no card (was )?(presented|inserted|detected|read)|(chip|card) read (error|failed)|could not read (the )?card|unable to read (the )?card)\s*\.?\s*$/i.test(m)) return Object.assign({}, r, { safeRetry: true,     message: 'Not charged — the card terminal answered "' + m.slice(0, 80) + '" before any card was sent to CardPointe. Safe to run the card again.' });
  return { status: 'unknown', noLook: true, message: 'The card terminal refused our order id, so this ' + amt + ' sale went to CardPointe without one and its answer (' + (m.slice(0, 80) || 'none') + ') cannot be looked up by it. Do NOT run the card again — check CardPointe by hand for a ' + amt + ' sale at this time; the owner or a manager settles it (Admin → Devices → 💳 Card answers being checked).' };
}
/* @money @card */
function cpSettleTerminal(result, orderid, store, lease, ctx, amountCents, dev){
  const r = result || { status: 'error', message: 'no answer from the terminal' };
  const cancelled = !!(lease && lease.cancelled);
  const late = function(out){
    if (!(out && out.status === 'approved' && lease && lease.cancelled)) return out;
    return cpVoidByOrder(orderid, store).then(function(v){
      const o2 = v.state === 'voided' ? { status: 'error', message: 'Cancelled. CardPointe had approved it, so it was VOIDED. Nothing charged.', safeRetry: true, voided: true, orderid: orderid }
                                   : { status: 'unknown', message: 'Cancelled while CardPointe was being checked; it had approved the charge and the void was not confirmed. Do NOT run the card again. Check CardPointe for order ' + orderid + '.', orderid: orderid };
      cardLog('resolve', dev, ctx, o2, { amount: amountCents, via: 'late cancel/void:' + v.state, orderid: orderid, cid: ctx && ctx.cid }); return o2; });
  };
  if (r.short) return Promise.resolve(r);
  if (r.status === 'approved') {
    if (!cancelled) { r.orderid = orderid; return full1103(r, { orderid: (ctx && ctx.orderIdRefused) ? '' : orderid, store: store, cents: amountCents, ctx: ctx, dev: dev }).then(late); }
    return cpVoidByOrder(orderid, store).then(function(v){
      const out = v.state === 'voided'
        ? { status: 'error', message: 'Cancelled. The card had already been approved, so it was VOIDED. Nothing charged.', safeRetry: true, voided: true, orderid: orderid }
        : { status: 'unknown', message: 'Cancelled, but the card had already been approved and the void was not confirmed. Do NOT run the card again. Check CardPointe for order ' + orderid + '.', orderid: orderid };
      cardLog('resolve', dev, ctx, out, { amount: amountCents, via: 'cancel/void:' + v.state, orderid: orderid, cid: ctx && ctx.cid }); return out; });
  }
  if (ctx && ctx.orderIdRefused) return Promise.resolve(oidRefused1053(r, amountCents));
  if (r.status === 'declined' || r.requestRejected) { r.orderid = orderid; return Promise.resolve(r); }
  if (!ctx || !ctx.authSent) return Promise.resolve(Object.assign({}, r, { notSent: true }));
  if (/already in use|CancellableTask/i.test(String(r.message || ''))) return Promise.resolve(Object.assign({}, r, { notSent: true }));
  const intent = (cancelled || /cancel/i.test(String(r.message || ''))) ? 'cancel' : 'charge';
  return cpResolveUnknown(orderid, store, intent, ctx, amountCents, dev, r).then(late);
}
const _cpRuns = new Map();
/* @money @card — remember a terminal charge by the counter's run id */
function cpRunStart(runId, orderid, store, amount){ if (!runId) return; const now = Date.now();
  _cpRuns.forEach(function(v, k){ if (now - v.at > 3600000) _cpRuns.delete(k); });
  _cpRuns.set(String(runId).slice(0, 64), { orderid: orderid, store: store, amount: amount, at: now, result: null }); }
