/* @card @money @customer — what the customer's page asks the hub (src/links/04-routes.js) */
  /* @card @hub */
  /* @card @money @customer @audit */
  function counterCard(q) {
    if (!k || !q) return {};
    const t = Date.now(), cids = (q.cids || []).map(String), shop = (q.shop || []).map(String), ar = (q.ar || []).map(String), acct = ar.length > 0 || ['arpay', 'arcollect', 'collect'].indexOf(q.door) >= 0;
    const went = function (r) { return r.status === 'sent' || r.status === 'superseded' || r.status === 'stale'; };
    const live = function (r) { return went(r) && !!r.inflight && t - r.inflight < 120000; };
    const lost = function (r) { let s = ''; try { s = typeof o.payState === 'function' ? String(o.payState(r.k) || '') : ''; } catch (e) { fault('asking the card records about a pay link before a counter card charge', e, true); } return ['inflight', 'open', 'unknown', 'approved'].indexOf(s) >= 0; };
    const fresh = function (r) { return t - (r.paidAt || 0) < 15 * 60 * 1000; };
    const near = k.links().pay.filter(function (r) { return r && ((r.status === 'sent' && t <= (r.exp || 0)) || (went(r) && (live(r) || (t - (r.exp || 0) < 7 * 864e5 && lost(r)))) || (r.status === 'paid' && (fresh(r) || (r.prepay && r.booked === 'prepaid' && t - (r.paidAt || 0) < LINK_WATCH_MS)))); });
    if (!near.length) return {};
    let F = null; const by = Object.create(null);
    if (near.some(function (r) { return r.prepay; })) try { F = linkFolds(); F.orders.forEach(function (x) { by[x.id] = x; }); } catch (e) { F = null; fault('reading the tickets of a pay link before a counter card charge', e, true); }
    const mine = function (r) { return cids.indexOf(String(r.cid || '')) >= 0; };
    const family = function (r) { const seen = Object.create(null), had = Object.create(null); (r.snap || []).forEach(function (s) { if (s) had[s.id] = s.kids || 0; });
      const go = function (id, n, from, root) { id = String(id); if (seen[id]) return; seen[id] = root; if (n < 5 && by[id]) (by[id].childOrders || []).slice(from).concat(by[id].splitInto || []).forEach(function (c) { go(c, n + 1, 0, root); }); };
      (r.orderIds || []).forEach(function (id) { go(id, 0, had[id] || 0, String(id)); }); return seen; };
    const names = function (r) { const f = family(r); return shop.concat(ar).some(function (id) { return f[id]; }); };
    const same = function (r) { return r.prepay ? (names(r) || (!q.whole && mine(r))) : (cids[0] === String(r.cid || '') || (acct && mine(r))); };
    const face = function (r) { return { prepay: !!r.prepay, brand: r.brand || '', last4: r.last4 || '', cents: Number(r.amount) || 0, at: r.paidAt || 0, k: r.k }; };
    const paying = near.filter(function (r) { return went(r) && same(r) && (live(r) || lost(r)); })[0]; if (paying) return { paying: Object.assign(face(paying), live(paying) ? {} : { lost: true }) };
    const owes = function (r) { const f0 = family(r); if (ar.some(function (id) { return f0[id]; })) return false;
      if (typeof q.cents === 'number' && q.cents <= 0) return true;     if (!F || !q.whole || !(q.cents > 0)) return false; const own = Object.create(null); let open = 0; shop.forEach(function (id) { if (f0[id]) own[f0[id]] = 0; });
      Object.keys(f0).forEach(function (id) { const x = by[id]; if (!x || x.voided || own[f0[id]] == null) return; const net = (x.total || 0) - prepayM.orderPaid(x, F.money); own[f0[id]] += x.status === 'pickedup' ? Math.min(0, net) : net; });
      shop.forEach(function (id) { if (!f0[id] && by[id]) open += prepayM.orderOpen(by[id], F.money); }); Object.keys(own).forEach(function (id) { open += Math.max(0, own[id]); }); return q.cents <= open + prepayM.cardFeeCents(F.book.cardFee, open + Math.max(0, q.arCents || 0)); };
    let sums = null; const fixed = function (r, b) { return ((F.money && F.money.adjustments) || []).some(function (a) { return a && !a.orderId && a.kind !== 'rounding' && cids.indexOf(String(a.custId)) >= 0 && a.cents >= b.cents && (r.billAt || {})[b.id] && (a.at || 0) > r.billAt[b.id]; }); };
    const twice = function (r) { if (!F || !acct || !r.prepay || r.booked !== 'prepaid') return 0; const nm = names(r); if (!nm && !(mine(r) && (q.door === 'arpay' || ar.indexOf('other') >= 0))) return 0;
      const n = billedToo(r, F, by, sums || (sums = billSums(F))).filter(function (b) { const at = (r.billAt || {})[b.id]; return (!at || t - at < 3 * 864e5) && !fixed(r, b); }).reduce(function (s, b) { return s + b.cents; }, 0); if (!n || nm) return n;
      const acc = (F.money.customers || {})[cids[0]]; return acc && typeof q.gross === 'number' && q.gross <= acc.balance - n ? 0 : n; };
    const settled = function (r) { if (!F || !r.prepay || !q.whole || !(q.cents > 0) || !shop.every(function (id) { return !!by[id]; })) return false; const f = family(r); if (ar.some(function (id) { return f[id]; })) return false; return shop.some(function (id) { return f[id] && !by[id].voided && by[id].status !== 'pickedup'; }) && !owes(r); };
    const paid = near.filter(function (r) { if (r.status !== 'paid') return false; if (twice(r) > 0) return true; if (!fresh(r)) return settled(r);
      if (r.prepay) return (names(r) || (!!q.cut && mine(r))) && !(r.booked && r.booked !== 'needs-allocation' && owes(r));
      return mine(r) && acct && (!r.resolved || t - (r.resolvedAt || 0) < 60000) && (!Array.isArray(r.orderIds) || !ar.length || r.orderIds.some(function (id) { return ar.indexOf(String(id)) >= 0; }) || (!!r.other && ar.indexOf('other') >= 0)); })[0];
    if (paid) { const b = twice(paid); return { paid: Object.assign(face(paid), b > 0 ? { billed: b } : {}, fresh(paid) ? {} : { old: true }) }; }
    if (q.look) return {};
    const off = near.filter(function (r) { return r.status === 'sent' && same(r); }); if (!off.length) return {};
    off.forEach(function (r) { r.status = 'shop'; r.offAt = t; r.offBy = String(q.dev || '').slice(0, 64); }); try { k.savePaylinks(); } catch (e) {}
    off.forEach(function (r) { if (typeof o.logged === 'function') o.logged('Pay link turned off', money$(r.amount) + (r.desc ? ' · ' + r.desc : '') + ' · a card was run at the shop for the same money, so the customer\'s link no longer works (send a new one if they still want to pay online)', { ws: q.dev || null, custId: r.cid || null }); });
    return { off: { n: off.length, cents: off.reduce(function (s, r) { return s + (Number(r.amount) || 0); }, 0) } };
  }
  function payLinkState(lk) { const rec = k ? k.links().pay.filter(function (x) { return x && x.k === String(lk || ''); })[0] : null; return rec ? { paid: rec.status === 'paid', prepay: !!rec.prepay, resolved: !!rec.resolved, why: whyNot[rec.k] || '' } : null; }
  /* @card @hub — the hub stops */
  function stop() { if (laterTimer) { clearTimeout(laterTimer); laterTimer = null; } }
  /* @sms @money @customer — the owner's confirmation */
  function prepaidText(rec) {
    const cid = String(rec.cid || '').slice(0, 64), many = ((rec.snap || []).length || (rec.orderIds || []).length) > 1, amt = money$(rec.amount), to = String(rec.phone || '').replace(/\D/g, '').slice(-10);
    const body = SHOP.NAME+': ' + (rec.name ? rec.name + ', ' : '') + (many ? 'your orders for ' + amt + ' have been prepaid.' : 'your order for ' + amt + ' has been prepaid.') + ' Thank you! Reply STOP to opt out.';
    const ids = (rec.orderIds || []).slice(0, 50).map(function (x) { return String(x).slice(0, 64); });
    const log = function (stt, why, sid) { const p = { custId: cid, kind: 'prepaid', status: stt, body: body, orderIds: ids }; if (to) p.to = to; if (why) p.reason = String(why).slice(0, 300); if (sid) p.sid = String(sid).slice(0, 64);
      try { o.record('text.logged', cid, p); } catch (e) { console.log('  📲 the prepaid text could not be logged: ' + ((e && e.message) || e)); fault('logging the "prepaid" text on the customer\'s messages', e, false); } return stt; };
    if (to.length !== 10) return Promise.resolve(log('not-sent', 'the link carried no 10-digit mobile number'));
    return Promise.resolve().then(function () { return o.textOut(to, body, 'prepaid', cid); })
      .then(function (r) { r = r || {}; const stt = r.queued ? 'queued' : r.ok ? 'sent' : r.blocked ? 'blocked-' + r.blocked : r.off ? 'off' : 'failed'; log(stt, stt === 'sent' ? '' : (r.error || r.refused || 'no answer'), r.sid); followUp(r, { sent: true, to: to, body: body }, cid); return stt; },
        function (e) { return log('failed', String((e && e.message) || e)); });
  }
  /* @sms @customer */
  function followUp(r, d, cid) {
    try {
      require('../core/textfollow').kitFor({ customers: function () { return aggNow('customers').customers; }, texts: function () { return aggNow('texts'); }, inbox: function () { return aggNow('inbox'); },
        record: o.record, toast: function (m) { console.log('  📲 ' + m); }, setTimeout: function (f, ms) { const t = setTimeout(f, ms); if (t && t.unref) t.unref(); return t; } }).followUp(r, d, 'prepaid', cid);
    } catch (e) { console.log('  📲 the follow-up of the prepaid text stopped: ' + ((e && e.message) || e)); fault('the follow-up of the "prepaid" text', e, false); }
  }
  const K = function () { return o.cardKit(); };
  /* @card @money @audit */
  const sendL = function (res, code, obj) {
    if (res && typeof res.__linkMade === 'function' && obj && obj.ok) { const f = res.__linkMade; res.__linkMade = null; try { f(obj); } catch (e) { fault('putting a card link on the Activity log', e, false); } }
    return send(res, code, obj);
  };
  /* @card @audit */
  function linkMade(pay, ws, t0) {
    return function (out) { if (typeof o.logged !== 'function') return;
      const all = pay ? k.links().pay : k.links().card, r = pay ? all.filter(function (x) { return x.k === out.k; })[0] : all.filter(function (x) { return (x.createdAt || 0) >= t0; }).pop();
      if (!r) return;
      const name = pay ? (r.prepay ? 'Prepay link sent' : 'Pay link sent') : 'Card link sent', bits = [];
      if (out.sms) bits.push('text ' + out.sms); if (out.email) bits.push('email ' + out.email);
      o.logged(name, (pay ? '$' + ((Number(r.amount) || 0) / 100).toFixed(2) + (r.fee ? ' (incl. $' + (r.fee / 100).toFixed(2) + ' fee)' : '') + (r.desc ? ' · ' + r.desc : '') + ' · ' : '') + bits.join(' · ') + ' · made at the hub', { ws: ws, custId: r.cid || null, twin: [name] }); };
  }
  k = kit({ fs: nodeFs, path: nodePath, crypto: nodeCrypto, DATADIR: o.dataDir || require('os').tmpdir(), process: { env: { DCPOS_CARD_URL: (o.env && o.env.DCPOS_V2_CARD_URL) || '' } }, send: sendL, writeAtomic: writeAtomic,
    reqKeyOk: function (req) { return !!deviceOf(req); }, keyErr: function () { return 'this device is not enrolled at the hub'; }, trackRateOk: o.trackRateOk,
    cpConfigured: function () { return K().cpConfigured(); }, cpHostOf: function (cp) { return K().cpHostOf(cp); }, cpForStore: function (s) { return K().cpForStore(s); },
    cpVerifyCard: function (t, s, e, x) { return K().cpVerifyCard(t, s, e, x); }, cpLast4: function (m) { return K().cpLast4(m); }, cardLog: function (a, d, c, r, x) { return K().cardLog(a, d, c, r, x); },
    cpAuthCapture: function (tok, amt, opts) { return (o.work ? o.work.during('card', K().cpAuthCapture(tok, amt, opts)) : K().cpAuthCapture(tok, amt, opts)).then(function (r) { const idem = String((opts && opts.idem) || ''); if (r && r.orderid && idem.indexOf('paylink|') === 0) orderIds[idem.slice(8)] = r.orderid; return r; }); },
    smsConfigured: function () { return !!o.smsOn(); }, isOptedOut: function (ph) { return o.optedOut(ph); },
    smsGatedSend: function (ph, body) { return o.textOut(String(ph || '').replace(/\D/g, '').slice(-10), body); },
    textDoor: function (req, cid, ph, dry) { return o.textDoor ? o.textDoor(deviceOf(req), cid, String(ph || '').replace(/\D/g, '').slice(-10), dry) : null; },
    emailDoor: function (req, cid, addr) { return o.emailDoor ? o.emailDoor(deviceOf(req), cid, addr) : null; },    
    emailConfigured: function () { return !!(o.mail && o.mail.on && o.mail.configured()); }, sendEmail: function (m) { return o.mail.send(m); },
    readDB: readDB, rev: 0, prepayPlan: function (cid, ids) { return prepayPlan(cid, ids); }, prepayStale: prepayStale, onPaid: bookPrepay,
    readerBusyFor: function (cid, ids) { try { const ck = K(); return (ck && typeof ck.readerFor === 'function') ? ck.readerFor(cid, ids) : null; } catch (e) { return null; } },
    plantPhone: function () { return STORES.phoneIn((linkFolds().book || {}).stores, STORES.plantId); },
    onFault: function (where, e) { fault(where, e, true); }, looksLikePan: require('../hub/cardvault').looksLikeCardNumber   });
  if (o.cardsOn() && vaultLinks()) { try { k.saveCardlinks(); } catch (e) {} }
  if (o.cardsOn()) k.links().pay.filter(function (r) { return r && r.prepay && r.status === 'paid' && !r.resolved; }).forEach(function (r) { try { bookPrepay(r); } catch (e) { console.log('  💳🚨 paylink ' + r.k + ' paid but not booked at the start: ' + ((e && e.message) || e)); fault('booking a paid prepay link at the start (ref ' + String(r.ref || '?').slice(0, 40) + ') — the money was taken', e, true); } });
  /* @card @portal — the hub's /api/cardlink/* and /api/paylink/* */
  function route(u, req, res) {
    const path0 = String(u || '').split('?')[0];
    if (!/^\/api\/(cardlink|paylink)\/(create|info|submit|pending|resolve)$/.test(path0)) return false;
    const pay = /^\/api\/paylink\//.test(path0), pub = /\/(info|submit)$/.test(path0);
    if (!o.cardsOn()) {
      req.resume();
      if (pub) send(res, 200, { ok: false, error: pay ? 'Paying online is not available yet. Nothing was charged — please call us and we will take your payment.' : 'Adding a card online is not available yet. Nothing was saved — please call us.' });
      else send(res, 200, { ok: false, off: true, error: 'Card payments are switched off on the hub — no ' + (pay ? 'pay' : 'card') + ' link was made or sent. Ask the owner to turn them back on.' });
      return true;
    }
    if (path0 === '/api/cardlink/pending' && req.method === 'GET') {
      if (!deviceOf(req)) { send(res, 401, { ok: false, error: 'this device is not enrolled at the hub' }); return true; }
      send(res, 200, { ok: true, cards: [], filedByHub: true }); return true;
    }
    if (path0 === '/api/paylink/pending' && req.method === 'GET') {
      const d = deviceOf(req); if (!d) { send(res, 401, { ok: false, error: 'this device is not enrolled at the hub' }); return true; }
      const t = now(), me = String(d.station || 'device');
      const paid = k.links().pay.filter(function (r) { if (r.status !== 'paid' || r.resolved || r.prepay) return false; const l = lease[r.k]; return !l || l.dev === me || t - l.at > PAYLINK_LEASE_MS; }).slice(-100);
      paid.forEach(function (r) { lease[r.k] = { dev: me, at: t }; });
      send(res, 200, { ok: true, paid: paid.map(function (r) { return { k: r.k, cid: r.cid, amount: r.amount, fee: r.fee || 0, ref: r.ref, auth: r.auth, last4: r.last4, brand: r.brand, store: r.store, paidAt: r.paidAt, desc: r.desc || '', orderIds: Array.isArray(r.orderIds) ? r.orderIds : null, other: !!r.other, orderid: cpOrderOf(r) }; }) });
      return true;
    }
    if (/\/create$/.test(path0) && req.method === 'POST') { const dl = deviceOf(req); if (dl) res.__linkMade = linkMade(pay, String(dl.station || 'device'), Date.now()); }
    return k.linkRoute(String(u), req, res) !== false;
  }
  return { counterCard: counterCard, linkNames: linkNames, route: route, kit: k, links: function () { return k.links(); }, vaultLinks: vaultLinks, bookPrepay: bookPrepay, prepayPlan: function (cid, ids) { return prepayPlan(cid, ids); }, prepayStale: prepayStale, converge: converge, afterReceive: afterReceive, tick: tick, lookAgain: lookAgain, stop: stop, lookedUp: lookedUp, payLinkState: payLinkState  , reads: { linkFolds: linkFolds, readDB: readDB }   };
}
module.exports = { kit: kit, linksFor: linksFor };
