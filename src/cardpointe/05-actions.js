/* @card @money @hub — the addresses the tablets call for a card (src/cardpointe/05-actions.js) */
  function payAction(action, parsed, req, res) {
    const ctx = parsed.context || {};
    if ((action === 'charge' || action === 'refund')) {
        const amt = Number(parsed.amount);
        if (!isFinite(amt) || amt <= 0) { send(res, 200, { ok:false, error:'Invalid amount' }); return; }
      }
      if (action === 'run-result') {
        const rid = String(parsed.runId || ctx.runId || '').slice(0, 64); const run = rid ? _cpRuns.get(rid) : null;
        send(res, 200, run ? { ok: true, pending: !run.result, result: run.result || null, orderid: run.orderid } : { ok: true, unknownRun: true });
        return;
      }
      if (action === 'intent') {
        const key = String(parsed.idem || '').trim().slice(0, 120);
        if (!key) { send(res, 200, { ok: false, error: 'No charge intent named — nothing to look up.' }); return; }
        const look = idemLook(key), out = { ok: true, intent: look };
        if (look.orderid && typeof env.booked === 'function') look.booked = !!env.booked(look.orderid);
        if (look.state === 'approved' && look.result) { const bm = bookedMark(key, look.result); out.result = Object.assign({}, look.result, { idempotentReplay: true }, bm); if (bm.alreadyBooked) look.booked = true; }
        send(res, 200, out); return;
      }
      if (action === 'held') { send(res, 200, { ok: true, held: cardHeldList() }); return; }
      if (action === 'settle') {
        const out = cardSettle(String(parsed.idem || '').trim().slice(0, 120), String(parsed.verdict || ''), String(parsed.by || (ctx && ctx.by) || '').slice(0, 60), deviceOf(req), parsed.books === true);
        send(res, 200, out); return;
      }
        const store = parsed.store || ctx.store || '';
        if (!cpConfigured()) {
          send(res, 200, { ok:false, error:'CardPointe is selected but the hub has no credentials yet. Set DCPOS_CARDPOINTE_SITE / MID / USER / PASS (and _ENV) on the hub, then restart it. Until then, use the Simulator.' });
          return;
        }
        if (action === 'resolve') {
          const key = String(parsed.idem || '').trim().slice(0, 120);
          if (!key) { send(res, 200, { ok: false, error: 'No charge intent named — nothing to look up.' }); return; }
          cardResolve(key, deviceOf(req)).then(function (out) { send(res, 200, Object.assign({ error: out.ok ? undefined : ((out.result && out.result.message) || 'not approved') }, out)); });
          return;
        }
        if (action === 'charge') {
          delete ctx.linkOff; delete ctx.linkHold;
          const token = parsed.token || ctx.token || '';
          if (!token && parsed.present) {
            if (!cptConfiguredFor(store)) { send(res, 200, { ok:false, error:'The card terminal for this store is not set up on the hub yet.' }); return; }
            ctx.store = store;
            { const _held = readerHeld1053(ctx); if (_held) { console.log('  🔒 HELD the reader — ' + _held.message.slice(0, 90)); send(res, 200, { ok:false, result: _held, error: _held.message }); return; } }
            { const _busy = cptLeaseBusy(store);
              if (_busy) { send(res, 200, { ok:false, result:{ status:'error', notSent:true, message:'Terminal already in use — ' + (_busy.dev || 'another station') + ' started a read ' + Math.round((Date.now() - _busy.at) / 1000) + 's ago. Finish or cancel it there first.' }, error:'Terminal already in use' }); return; } }
            { const _lg = linkGate1102(ctx, parsed.amount, deviceOf(req)); if (_lg) { send(res, 200, { ok:false, result: _lg, error: _lg.message }); return; } }
            if (ctx.entry === 'keyed') {
              const lease = cptLease(req, res, store, deviceOf(req), ctx);
              cptReadManual(store).then(function(rm){
                if (lease.gone) { cptLeaseSettle(store, lease);
                  console.log('  💳🛑 keyed read settled after the window died — token discarded, nothing charged'); return; }
                if (rm.status !== 'approved' || !rm.token) { cptLeaseSettle(store, lease); send(res, 200, offWith1102(ctx, { ok:false, result: Object.assign({}, rm, { notSent: true }), error: rm.message || 'Could not read the keyed card' })); return; }
                const _kOid = ctx.idem ? '' : cpOrderId(store); let _tk = '';
                try { _tk = ctx.idem ? '' : termStart1053(_kOid, ctx.cid, parsed.amount, store, ctx); } catch (e) { cptLeaseSettle(store, lease); const nr = termNoRec1053(e); send(res, 200, offWith1102(ctx, { ok:false, result: nr, error: nr.message })); return; }
                cpAuthCapture(rm.token, parsed.amount, { store: store, ecomind: 'E', expiry: rm.exp, idem: ctx.idem, cid: ctx.cid, orderid: _kOid || undefined, termKey: _tk }).then(function(result){
                  termEnd1053(_tk, result, false);
                  if (!ctx.idem && result) idemTermNote(result.orderid, ctx.cid, parsed.amount, store, result);
                  cptLeaseSettle(store, lease);
                  if (result && result.status === 'approved' && !result.last4 && rm.last4) result.last4 = rm.last4;
                  if (lease.gone) { if (result && result.status === 'approved') cptTermRecover(result, parsed.amount, ctx, store); return; }
                  send(res, 200, offWith1102(ctx, { ok: result.status === 'approved', result, error: result.status !== 'approved' ? (result.message || result.status) : undefined }));
                });
              });
              return;
            }
            { const lease = cptLease(req, res, store, deviceOf(req), ctx);
              ctx.cpOrderId = cpOrderId(store); cpRunStart(ctx.runId, ctx.cpOrderId, store, parsed.amount);
              let _tk = ''; try { _tk = termStart1053(ctx.cpOrderId, ctx.cid, parsed.amount, store, ctx); } catch (e) { cptLeaseSettle(store, lease); const nr = termNoRec1053(e); cpRunDone(ctx.runId, nr); send(res, 200, offWith1102(ctx, { ok:false, result: nr, error: nr.message })); return; }
              cptAuthCard(parsed.amount, ctx).then(function(result){
                return cpSettleTerminal(result, ctx.cpOrderId, store, lease, ctx, parsed.amount, deviceOf(req));
              }).then(function(result){
                cptLeaseSettle(store, lease);
                termEnd1053(_tk, result, !!ctx.orderIdRefused);
                cpRunDone(ctx.runId, result, (lease.gone && result && result.status === 'approved') ? { recordedByHub: true } : null);
                idemTermNote(ctx.cpOrderId, ctx.cid, parsed.amount, store, result);
                if (lease.gone) {
                  if (result && result.status === 'approved') { console.log('  💳🚨 APPROVED after the window died (ref ' + (result.ref || '?') + ') — recording the capture'); cptTermRecover(result, parsed.amount, ctx, store); }
                  else { console.log('  💳🛑 read settled "' + ((result && result.status) || '?') + '" after the window died — nothing captured'); }
                  return;
                }
                send(res, 200, offWith1102(ctx, { ok: result.status === 'approved', result, error: result.status !== 'approved' ? (result.message || result.status) : undefined }));
              }, function (e) { if (_tk) INFLIGHT.delete(_tk); throw e; });
              return; }
          }
          if (!token) {
            send(res, 200, { ok:false, error:'No card token yet. A card-present charge needs the Bolt terminal (or hosted iFrame) to read the card and return a CardSecure token first — that on-site device step is the last piece to wire.' });
            return;
          }
          if (parsed.amount === 0 && ctx.capture === 'N') {
            cpVerifyCard(token, store, ctx.exp || ctx.expiry, { ecomind: ctx.ecomind, cvv2: ctx.cvv2, name: ctx.name, address: ctx.address, city: ctx.city, region: ctx.region, postal: ctx.postal, cof: ctx.cof, cofscheduled: ctx.cofscheduled }).then(result => send(res, 200, { ok: result.status === 'approved', result, error: result.status !== 'approved' ? (result.message || result.status) : undefined }));
            return;
          }
          const _hd = cardHeldFor(ctx.cid || '', String(ctx.idem || '').trim()); if (_hd) holdOf1102(ctx, _hd, parsed.amount);
          if (!_hd && idemLook(String(ctx.idem || '').trim().slice(0, 120)).state !== 'approved') { const _lg = linkGate1102(ctx, parsed.amount, deviceOf(req)); if (_lg) { send(res, 200, { ok:false, result: _lg, error: _lg.message }); return; } }
          cpAuthCapture(token, parsed.amount, { store: store, ecomind: ctx.ecomind || 'E', capture: ctx.capture, expiry: ctx.exp || ctx.expiry, cvv2: ctx.cvv2, name: ctx.name, address: ctx.address, city: ctx.city, region: ctx.region, postal: ctx.postal, cof: ctx.cof, cofscheduled: ctx.cofscheduled, idem: ctx.idem, cid: ctx.cid }).then(result => { cardLog('charge', deviceOf(req), ctx, result, { amount: parsed.amount, cid: ctx.cid, via: ctx.cof === 'M' ? 'unattended' : 'attended' }); send(res, 200, offWith1102(ctx, { ok: result.status === 'approved', result, error: result.status !== 'approved' ? (result.message || result.status) : undefined })); });
          return;
        }
        if (action === 'save-card') {
          const token = parsed.token || ctx.token || '';
          if (!token && parsed.present) {
            if (!cptConfiguredFor(store)) { send(res, 200, { ok:false, error:'The card terminal for this store is not set up on the hub yet.' }); return; }
            const _busyS = cptLeaseBusy(store);
            if (_busyS) { send(res, 200, { ok:false, error:'Terminal already in use — ' + (_busyS.dev || 'another station') + ' started a read ' + Math.round((Date.now() - _busyS.at) / 1000) + 's ago.' }); return; }
            const _leaseS = cptLease(req, res, store, deviceOf(req));
            const _doneS = function(code, obj){ cptLeaseSettle(store, _leaseS);
              try { const rr = (obj && obj.result) || {};
                cardLog('save-card', ctx.dev || '', ctx,
                  (obj && obj.ok) ? rr : { status: rr.status || 'error', message: (obj && obj.error) || rr.message || '', brand: rr.brand, last4: rr.last4, ref: rr.ref, respcode: rr.respcode },
                  { via: (ctx.entry === 'keyed' ? 'keyed save' : 'tap save'), cid: ctx.cid }); } catch (e) {}
              if (!_leaseS.gone) send(res, code, obj); };
            if (ctx.entry === 'keyed') {
              cptReadManual(store).then(function(rm){
                if (rm.status !== 'approved' || !rm.token) { _doneS(200, { ok:false, result: rm, error: rm.message || 'Could not read the card' }); return; }
                cpAuthCapture(rm.token, 0, { store: store, capture: 'N', ecomind: 'E', expiry: rm.exp }).then(function(v){
                  if (v.status !== 'approved') { _doneS(200, { ok:false, result: v, error: (v.message || 'Card was declined on a $0 check') }); return; }
                  _doneS(200, { ok:true, result: { status:'approved', token: rm.token, last4: rm.last4, brand: (v.brand || rm.brand || 'Card'), exp: rm.exp } });
                });
              });
              return;
            }
            cptTokenizeCard(store).then(result => _doneS(200, { ok: result.status === 'approved' && !!result.token, result, error: result.status !== 'approved' ? (result.message || 'Could not read the card') : undefined }));
            return;
          }
          if (token) { send(res, 200, { ok:true, result:{ status:'approved', token, last4: ctx.last4 || '', brand: ctx.brand || 'Card', exp: ctx.exp || '' } }); return; }
          send(res, 200, { ok:false, error:'Tap/insert the card on the reader to save it (card-on-file is captured on the terminal, never typed in a browser).' });
          return;
        }
        if (action === 'stored-check') {
          const stoken = parsed.token || ctx.token || '';
          if (!stoken) { send(res, 200, { ok:false, error:'no card token' }); return; }
          cpAuthCapture(stoken, 0, { store: store, capture: 'N', ecomind: ctx.ecomind || 'E',
            expiry: ctx.exp || ctx.expiry, name: ctx.name, postal: ctx.postal,
            cof: ctx.cof, cofscheduled: ctx.cofscheduled })
            .then(result => { cardLog('stored-check', deviceOf(req), ctx, result, { amount:0, cid: ctx.cid, via:'cof ' + (ctx.cof||'') }); send(res, 200, { ok: result.status === 'approved', result,
              sent: { amount:0, capture:'N', cof: ctx.cof || '', cofscheduled: ctx.cofscheduled || '', avs: ctx.postal ? 'zip+name' : (ctx.name ? 'name' : 'none') },
              error: result.status !== 'approved' ? (result.message || result.status) : undefined }); });
          return;
        }
        if (action === 'verify') {
          const vtoken = parsed.token || ctx.token || '';
          const doVerify = function(tok, extra){
            cpVerifyCard(tok, store, (extra && extra.exp) || ctx.exp || ctx.expiry, { ecomind: ctx.ecomind }).then(function(result){
              const out = Object.assign({}, result);
              if (extra && extra.token && !out.token) out.token = extra.token;
              if (extra && extra.last4 && !out.last4) out.last4 = extra.last4;
              send(res, 200, { ok: result.status === 'approved', result: out, error: result.status !== 'approved' ? (result.message || result.status) : undefined });
            });
          };
          if (vtoken) { doVerify(vtoken, {}); return; }
          if (parsed.present) {
            if (!cptConfiguredFor(store)) { send(res, 200, { ok:false, error:'The card terminal for this store is not set up on the hub yet.' }); return; }
            if (ctx.entry === 'keyed') { cptReadManual(store).then(function(rm){ if (rm.status !== 'approved' || !rm.token) { send(res, 200, { ok:false, result: rm, error: rm.message || 'Could not read the card' }); return; } doVerify(rm.token, { token: rm.token, last4: rm.last4, exp: rm.exp }); }); return; }
            cptTokenizeCard(store).then(function(rm){ send(res, 200, { ok: rm.status === 'approved' && !!rm.token, result: rm, error: rm.status !== 'approved' ? (rm.message || 'Could not read the card') : undefined }); });
            return;
          }
          send(res, 200, { ok:false, error:'No card to verify' });
          return;
        }
        if (action === 'link') {
          send(res, 501, { ok:false, error:'CardPointe Hosted Payment Page (pay link) needs your HPP site + webhook URL configured — the last piece to wire once that page is set up.' });
          return;
        }
        if (action === 'refund') {
          const rf = parsed.ref || '';
          if (!rf) { send(res, 200, { ok:false, error:'No original transaction reference to refund against.' }); return; }
          const _ridem = String(parsed.idem || '').trim();
          if (_ridem) {
            const g = idemCheck(_ridem, { amount: parsed.amount, cid: '' });
            if (g.replay) { console.log('  🔑 idempotent replay (refund) for ' + _ridem + ' — returning the first answer, refunding nothing'); send(res, 200, { ok: g.replay.status === 'approved', result: Object.assign({}, g.replay, { idempotentReplay: true }), error: g.replay.status !== 'approved' ? (g.replay.message || g.replay.status) : undefined }); return; }
            if (g.refuse)  { console.log('  🔑 REFUSED refund ' + _ridem + ' — ' + g.refuse.slice(0, 90)); send(res, 200, { ok:false, result: { status:'error', message: g.refuse, idempotentRefusal: true }, error: g.refuse }); return; }
          }
          cpRefund(rf, parsed.amount, store).then(j => { const r = cpNormalize(j);
            try { if (_ridem && r && (r.status === 'approved' || r.status === 'declined')) idemFinish(_ridem, r); } catch (e) {}
            send(res, 200, { ok: r.status === 'approved', result: r, error: r.status !== 'approved' ? (r.message || r.status) : undefined }); });
          return;
        }
        if (action === 'void') {
          const vr = parsed.ref || '';
          if (!vr) { send(res, 200, { ok:false, error:'No original transaction reference to void against.' }); return; }
          cpVoid(vr, store).then(j => { const r = cpNormalize(j); cardLog('void', deviceOf(req), ctx, r, { via:'ref ' + vr }); send(res, 200, { ok: r.status === 'approved', result: r, error: r.status !== 'approved' ? (r.message || r.status) : undefined }); });
          return;
        }
        if (action === 'inquire') {
          const qr = parsed.ref || '';
          if (!qr) { send(res, 200, { ok:false, error:'No transaction reference to look up.' }); return; }
          cpInquire(qr, store).then(j => {
            const st = String((j && (j.setlstat || j.settlestat)) || '').toLowerCase();
            const unsettled = (st === '' || st === 'unsettled' || st.indexOf('queued') >= 0);
            send(res, 200, { ok:true, raw:j, setlstat:st, canVoid:unsettled, mustRefund:!unsettled });
          });
          return;
        }
        if (action === 'cancel') {
          { const inf = _cptInflight[String(store||'')]; if (inf && !inf.done) inf.cancelled = true; }
          cptCancel(store).then(result => send(res, 200, { ok: !!(result && result.ok), result }));
          return;
        }
        send(res, 400, { ok:false, error:'Unknown payment action: ' + action });
        return;
  }
  return { readerFor: readerFor, payAction: payAction, cpConfigured: cpConfigured, cptConfiguredFor: cptConfiguredFor, cpOrderId: cpOrderId, cardLogRead: cardLogRead, runs: _cpRuns, inflight: function () { return _cptInflight; },
    cpAuthCapture: cpAuthCapture, cpVerifyCard: cpVerifyCard, cardLog: cardLog, idemCheck: idemCheck, idemFinish: idemFinish, cpLast4: cpLast4, cpHostOf: cpHostOf, cpForStore: cpForStore,
      idemLook: idemLook, idemWatched: idemWatched, cardResolve: cardResolve, cardSettle: cardSettle, cardHeldList: cardHeldList,   cardHeldFor: cardHeldFor, heldWhere: heldWhere };
}
const SHOP = require('../core/shop');
/* @card @money @hub */
function recoverParts(parts, amountCents) {
  if (!Array.isArray(parts) || !parts.length || parts.length > 50) return null;
  const out = []; let sum = 0;
  for (let i = 0; i < parts.length; i++) { const x = parts[i] || {}, oid = String(x.orderId || ''), c = Number(x.cents), ar = x.ar === true, ob = ar && x.offBal === true, fee = !ar && x.fee === true;
    if ((!oid && !ar && !fee) || (ob && !oid) || oid.length > 64 || !Number.isInteger(c) || c <= 0) return null;
    const r = {}; if (oid) r.orderId = oid; r.cents = c; if (ar) r.ar = true; if (ob) r.offBal = true; if (fee) r.fee = true; out.push(r); sum += c; }
  return sum === Math.round(Number(amountCents) || 0) ? out : null;
}
/* @card @money @hub */
function termRecover(result, amountCents, ctx, store, env) {
  const rec = { ts: Date.now(), ref: result.ref || '', orderid: ctx.cpOrderId || result.orderid || '', amountCents:     Math.round(Number(amountCents) || 0), last4: result.last4 || '', brand: result.brand || 'Card', auth: result.auth || '',
    store: String(store || ''), ctx: { who: ctx.who || '', cid: ctx.cid || '', orderId: ctx.orderId || null, runId: ctx.runId || '', parts: recoverParts(ctx.parts, amountCents) } };
  try { env.fs.appendFileSync(env.path.join(env.dataDir, 'orphan-captures.jsonl'), JSON.stringify(rec) + '\n'); }
  catch (e) { console.log('  💳🚨 could not write orphan-captures.jsonl (' + e.message + ') — ref ' + (rec.ref || '?') + ' is still in card-events'); if (env.onFault) { try { env.onFault('writing a recovered card capture to orphan-captures.jsonl (ref ' + String(rec.ref || '?').slice(0, 40) + ')', e); } catch (_) {} } }
  try { if (env.onRecovered) env.onRecovered(rec); } catch (e) { if (env.onFault) { try { env.onFault('booking a card the bank approved after its window died (ref ' + String(rec.ref || '?').slice(0, 40) + ')', e); } catch (_) {} } }
  console.log('  💳🚨 APPROVED after the window died — $' + (rec.amountCents / 100).toFixed(2) + ' ref ' + (rec.ref || '?') + ' kept in orphan-captures.jsonl; the hub records it');
  return rec;
}
module.exports = { kit: kit, termRecover: termRecover, recoverParts: recoverParts };
