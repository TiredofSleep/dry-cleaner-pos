/* @card @money @audit — one charge once: the same request again gives the same answer (src/cardpointe/02-one-charge.js) */
/* @card — the gateway's answer in the counter's words */
function cpNormalize(j){
  if (!j) return { status:'error', message:'No/blank response from CardPointe' };
  const stat = j.respstat;
  const _txt = String(j.resptext || j.respmsg || '');
  const _ourFault = /invalid (value for )?param|invalid param|missing param|invalid field|malformed|not a valid (field|param)/i.test(_txt);
  return {
    status: stat === 'A' ? 'approved' : ((stat === 'C' && !_ourFault) ? 'declined' : 'error'),
    requestRejected: _ourFault || undefined,
    ref:   j.retref || '',
    auth:  j.authcode || '',
    last4: cpLast4(j.account),
    brand: cpBrandOf(j),
    bin:   (j.binInfo && (j.binInfo.bin || j.binInfo.binlo)) || '',
    token: j.token || j.account || '',
    respcode: j.respcode || '',
    approvedAmt: (stat === 'A' && j.amount != null) ? String(j.amount).slice(0, 16) : undefined,
    message: (j.resptext || (j.respcode ? ('code ' + j.respcode) : '')) +
      ((stat === 'C' && !_ourFault && j.declineCategoryText) ? (' — bank says: ' + j.declineCategoryText) : '')
  };
}
const IDEMFILE = path.join(DATADIR, 'idempotency.jsonl');
const IDEM_INFLIGHT_MS = 120000;
const BOOKED_GRACE_MS = 10 * 60 * 1000;
let IDEM = null;
/* @card @money — the charge-intent keys, read once from the hub's idempotency file */
function idemLoad(){
  if (IDEM) return IDEM;
  IDEM = Object.create(null);
  try {
    const txt = fs.readFileSync(IDEMFILE, 'utf8');
    for (const ln of txt.split('\n')) {
      const t = ln.trim(); if (!t) continue;
      try { const o = JSON.parse(t); if (o && o.key) IDEM[o.key] = o; } catch (e) {}
    }
  } catch (e) {}
  return IDEM;
}
/* @card @storage */
function idemNoTokens(x, d){
  if (x == null || typeof x !== 'object' || (d || 0) > 6) return x;
  if (Array.isArray(x)) return x.map(function (y) { return idemNoTokens(y, (d || 0) + 1); });
  const o = {}; Object.keys(x).forEach(function (k) { if (/^(token|account|cvv2?)$/i.test(k)) return; o[k] = idemNoTokens(x[k], (d || 0) + 1); }); return o;
}
/* @card @money — records a charge-intent key before the work */
function idemWrite(rec){
  rec = idemNoTokens(rec);
  idemLoad()[rec.key] = rec; RETIRED.delete(rec.key);
  try { fs.appendFileSync(IDEMFILE, JSON.stringify(rec) + '\n'); } catch (e) {
    console.log('  \u26a0 idempotency record could not be written: ' + e.message);
    throw e;
  }
}
/* @card @money — one intent, one charge */
function idemCheck(key, meta){
  const cur = idemLoad()[key];
  if (cur && cur.state === 'finished') {
    if (cur.result && cur.result.status === 'declined') {
      console.log('  🔑 ' + key.slice(0, 60) + ' finished as a DECLINE — retry goes to the bank fresh, nothing was ever charged');
      idemWrite(idemStarted(key, meta));
      return { go: true };
    }
    return { replay: cur.result };
  }
  if (cur && cur.state === 'started' && !cur.orderid && /^(refund|reverse|void)\|/.test(key)) {
    const what = key.indexOf('void|') === 0 ? 'void' : 'refund', age = Date.now() - (+cur.ts || 0), mins = Math.max(1, Math.round(age / 60000));
    if (age < IDEM_INFLIGHT_MS) return { refuse: 'That exact ' + what + ' was sent less than two minutes ago and has no confirmed answer yet. Do NOT send it again — wait a moment, then look for it in CardPointe.', inflight: true, orderid: '' };
    return { refuse: 'This ' + what + ' was sent ' + mins + ' minute' + (mins > 1 ? 's' : '') + ' ago and CardPointe never confirmed it, so we do not know whether ' + (what === 'refund' ? 'the money went back' : 'the charge was cancelled') + '. Do NOT send it again — look for it in CardPointe first.', orderid: '' };
  }
  if (cur && cur.state === 'started') {
    const age = Date.now() - (+cur.ts || 0), mins = Math.max(1, Math.round(age / 60000)), oid = cur.orderid ? ' (CardPointe order ' + cur.orderid + ')' : '';
    if (INFLIGHT.has(key) || (!cur.orderid && age < IDEM_INFLIGHT_MS)) return { refuse: 'That exact charge is already going through right now. Wait for its answer rather than sending it again.', inflight: true, orderid: cur.orderid || '' };
    if (cur.unknown) return { refuse: 'CardPointe could not confirm whether this charge went through' + oid + '. Do NOT run the card again — look it up first; retrying blind is how a customer gets charged twice.', orderid: cur.orderid || '' };
    return { refuse: 'A charge with this same intent was started ' + mins + ' minute' + (mins > 1 ? 's' : '') + ' ago and never finished' + oid + ', so we do not know whether the card was charged. ' +
      'Do NOT run it again — look it up first (Admin → card events, or CardPointe); retrying blind is how a customer gets charged twice.', orderid: cur.orderid || '' };
  }
  idemWrite(idemStarted(key, meta));
  return { go: true };
}
/* @card @money */
function idemStarted(key, meta){
  const m = meta || {}, rec = { key: key, state: 'started', ts: Date.now(), amount: m.amount || 0, cid: m.cid || '' };
  if (m.orderid) rec.orderid = String(m.orderid).slice(0, 24); if (m.store != null && m.store !== '') rec.store = String(m.store).slice(0, 8);
  return rec;
}
/* @card @money — marks a charge intent finished with its answer, so a retry replays it and charges nothing */
function idemFinish(key, result, settled, booked){
  const cur = idemLoad()[key] || {}, rec = { key: key, state: 'finished', ts: Date.now(), result: result }, oid = cur.orderid || (result && result.orderid);
  if (cur.cid) rec.cid = cur.cid; if (cur.amount) rec.amount = cur.amount; if (oid) rec.orderid = String(oid).slice(0, 24); if (cur.store != null) rec.store = cur.store; if (settled) rec.settled = settled; if (cur.parts) rec.parts = cur.parts;
  if (booked) rec.booked = booked; else if (cur.booked && cur.state === 'finished' && result && result.status === 'approved') rec.booked = cur.booked;
  try { idemWrite(rec); } catch (e) {   try { if (env.onFault) env.onFault('keeping a card answer for its retry (idempotency.jsonl)', e); } catch (_) {} }
}
/* @card @money */
function shortMark1103(rec, result){ if (result && result.short) { rec.short = Math.round(Number(result.approvedCents) || 0); delete rec.maybeShort; } else if (result && result.maybeShort) rec.maybeShort = true; return rec; }
/* @card @money */
function idemUnknown(key, result){
  const cur = idemLoad()[key]; if (!cur || cur.state !== 'started') return;
  const rec = Object.assign({}, cur, { unknown: true, message: String((result && result.message) || '').slice(0, 200) }); shortMark1103(rec, result);
  if (!rec.orderid && result && result.orderid) rec.orderid = String(result.orderid).slice(0, 24);
  try { idemWrite(rec); } catch (e) { try { if (env.onFault) env.onFault('marking a card answer CardPointe could not confirm (idempotency.jsonl)', e); } catch (_) {} }
}
/* @card @money @audit */
function idemTermNote(orderid, cid, amountCents, store, result){
  if (!orderid || !cid || !result || result.status !== 'approved') return;
  const key = 'term|' + String(orderid).slice(0, 24), had = idemLoad()[key];
  try { const rec = { key: key, state: 'finished', ts: Date.now(), cid: String(cid).slice(0, 64), amount: Math.round(Number(amountCents) || 0), orderid: String(orderid).slice(0, 24), store: String(store == null ? '' : store).slice(0, 8), result: { status: 'approved', orderid: String(orderid).slice(0, 24), ref: String(result.ref || result.retref || '').slice(0, 40), last4: String(result.last4 || '').replace(/\D/g, '').slice(-4) } }; if (had && had.parts) rec.parts = had.parts; idemWrite(rec); }
  catch (e) { try { if (env.onFault) env.onFault('noting a reader approval for the card watch (idempotency.jsonl)', e); } catch (_) {} }
}
/* @card @money @audit */
function termStart1053(orderid, cid, amountCents, store, ctx){
  if (!orderid || !cid) return '';
  const key = 'term|' + String(orderid).slice(0, 24), c = ctx || {}, amt = Math.round(Number(amountCents) || 0);
  const parts = recoverParts(c.parts, amt) || (c.orderId ? recoverParts([{ orderId: String(c.orderId).slice(0, 64), cents: amt }], amt) : null);
  const rec = { key: key, state: 'started', ts: Date.now(), cid: String(cid).slice(0, 64), amount: amt, orderid: String(orderid).slice(0, 24), store: String(store == null ? '' : store).slice(0, 8) }; if (parts) rec.parts = parts;
  idemWrite(rec);
  INFLIGHT.add(key); return key;
}
/* @card @error */
function termNoRec1053(e){ return { status: 'error', notSent: true, message: 'The hub could not keep its record of this card sale (' + String((e && e.message) || e).slice(0, 80) + ') — nothing was sent to the card. Take cash or check, and tell the office.' }; }
/* @card @money @audit */
function termEnd1053(key, result, noLook){
  if (!key) return; INFLIGHT.delete(key);
  const r = result || { status: 'unknown', message: 'no answer from the terminal' };
  if (r.status === 'approved') return;
  const clear = r.status === 'declined' || r.requestRejected || r.notSent || r.safeRetry;
  if (noLook && !clear) { const cur = idemLoad()[key]; if (cur && cur.state === 'started') { try { idemWrite(shortMark1103(Object.assign({}, cur, { unknown: true, noLook: true, message: String(r.message || '').slice(0, 200) }), r)); } catch (e) { try { if (env.onFault) env.onFault('marking a card-reader answer that cannot be looked up (idempotency.jsonl)', e); } catch (_) {} } } return; }
  if (r.status === 'unknown') { idemUnknown(key, r); return; }
  idemFinish(key, Object.assign({}, r, { status: 'declined' }));
}
/* @card @money */
function bookedMark(key, result){
  if (!result || result.status !== 'approved') return {};
  const cur = (key && idemLoad()[key]) || {}, oid = cur.orderid || result.orderid || '';
  if (oid && typeof env.booked === 'function' && env.booked(oid)) return { alreadyBooked: true };
  if (cur.booked && Date.now() - Math.max(+cur.booked.at || 0, +cur.booked.seen || 0) < BOOKED_GRACE_MS) return { bookingNow: true };
  return {};
}
const INFLIGHT = new Set();
/* @card @money @audit */
function idemLook(key){
  const cur = key ? idemLoad()[key] : null;
  if (!cur) return { state: 'none' };
  const out = { orderid: cur.orderid || '', cid: cur.cid || '', cents: cur.amount || 0, at: cur.ts || 0 };
  if (cur.state === 'finished') { out.state = (cur.result && cur.result.status === 'approved') ? 'approved' : 'declined'; out.result = cur.result || null; if (cur.settled) out.settled = cur.settled;
    if (out.result && out.result.status === 'declined' && (out.result.safeRetry || out.result.notSent)) out.result = Object.assign({}, out.result, { status: 'error' });
    return out; }
  out.state = INFLIGHT.has(key) ? 'inflight' : cur.unknown ? 'unknown' : 'open'; if (cur.message) out.message = cur.message; return out;
}
/* @card @money @audit */
function idemOpenFor(cid, except, booked){
  const out = [], all = idemLoad(); if (!cid) return out;
  Object.keys(all).forEach(function (k) { const r = all[k]; if (!r || k === except || RETIRED.has(k) || String(r.cid || '') !== String(cid) || !r.orderid) return;
    if (r.state === 'started') { out.push({ key: k, state: INFLIGHT.has(k) ? 'inflight' : r.unknown ? 'unknown' : 'open', orderid: r.orderid, cents: r.amount || 0, at: r.ts || 0, cid: String(r.cid), noLook: !!r.noLook }); return; }
    if (r.state === 'finished' && r.result && r.result.status === 'approved' && booked && !booked(r.orderid)) out.push({ key: k, state: 'unbooked', orderid: r.orderid, cents: r.amount || 0, at: r.ts || 0, ref: String(r.result.ref || r.result.retref || ''), settled: r.settled || null, cid: String(r.cid) }); });
  return out;
}
const RETIRED = new Set();
/* @card @money @audit */
function idemWatched(){ const all = idemLoad(), bk = typeof env.booked === 'function' ? env.booked : null;
  return Object.keys(all).filter(function (k) { if (RETIRED.has(k)) return false; const r = all[k]; if (!(r && r.orderid && r.cid)) return false; if (r.state === 'started') return true;
    if (!(r.state === 'finished' && r.result && r.result.status === 'approved')) return false;
    if (bk && bk(r.orderid)) { RETIRED.add(k); return false; } return true; }).map(function (k) { return { key: k, rec: all[k], inflight: INFLIGHT.has(k) }; }); }
/* @card @money @audit */
function cardHeldList(){ return idemWatched().map(function (x) { const r = x.rec, o = { key: x.key, door: String(x.key).split('|')[0], state: r.state === 'started' ? (x.inflight ? 'inflight' : r.unknown ? 'unknown' : 'open') : 'unbooked', cid: r.cid || '', cents: r.amount || 0, orderid: r.orderid || '', at: r.ts || 0 };
  if (r.parts && o.door === 'term') o.parts = r.parts; if (r.noLook && r.state === 'started') o.noLook = true;
  if (r.message) o.message = String(r.message).slice(0, 200); if (r.settled) o.settled = r.settled; if (o.door === 'paylink' && o.state === 'unbooked' && typeof env.payLinkState === 'function') { const pl = env.payLinkState(String(x.key).slice(8)) || null; if (pl && pl.paid) { o.linkPaid = true; if (pl.prepay) o.linkPrepay = true; } }     if (r.result && (r.result.ref || r.result.retref)) o.ref = String(r.result.ref || r.result.retref).slice(0, 40); o.where = heldWhere(o, o.door === 'paylink' && typeof env.payLinkState === 'function' ? env.payLinkState(String(x.key).slice(8)) : null); o.words = heldMsg(o); return o; }).sort(function (a, b) { return (a.at || 0) - (b.at || 0); }); }
/* @card @money */
function cardHeldFor(cid, key){
  if (!cid || typeof env.booked !== 'function') return null;
  let open = idemOpenFor(cid, key, env.booked), who = '';
  if (!open.length) { const acc = acctOthers1053(cid); for (let i = 0; i < acc.length && !open.length; i++) { open = idemOpenFor(acc[i].id, key, env.booked); if (open.length) who = acc[i].who; } }
  if (!open.length) return null;
  const x = open[0];
  return { status: 'error', message: who ? heldFor1053(heldMsg(x), who) : heldMsg(x), cardHeld: true, heldKey: x.key, heldState: x.state, orderid: x.orderid };
}
const ACCT1053 = { ref: null, of: null, by: null };
/* @card @money @customer */
function acctOthers1053(cid){
  let L = null; try { L = typeof env.customers === 'function' ? env.customers() : null; } catch (e) { L = null; } if (!cid || !L || !L.length) return [];
  if (!(ACCT1053.ref && ACCT1053.ref.deref() === L)) { const g = require('../core/ar').payerGroups(L), of = Object.create(null), by = Object.create(null);
    Object.keys(g).forEach(function (p) { const ids = [String(p)].concat(g[p]); ids.forEach(function (id) { of[id] = { payer: String(p), ids: ids }; }); });
    L.forEach(function (c) { if (c && c.id != null && of[String(c.id)]) by[String(c.id)] = { nm: ((c.business ? c.business + ' — ' : '') + ((c.first || '') + ' ' + (c.last || '')).trim()), into: c.mergedInto ? String(c.mergedInto) : '', billTo: c.billTo ? String(c.billTo) : '' }; });
    ACCT1053.ref = new WeakRef(L); ACCT1053.of = of; ACCT1053.by = by; }
  const me = String(cid), a = ACCT1053.of[me], by = ACCT1053.by; if (!a) return [];
  const nm = function (id) { return (by[id] && by[id].nm) || 'another customer'; }, mine = by[me] || {};
  return a.ids.filter(function (id) { return id !== me; }).map(function (id) { const c = by[id] || {};
    return { id: id, who: nm(id) + (c.into ? ' (a duplicate since merged into ' + (c.into === me ? 'this customer' : nm(c.into)) + ')' : mine.into === id ? ' (the customer this duplicate was merged into)'
      : id === a.payer ? (mine.billTo && !mine.into ? ' (the account this customer is billed to)' : ' (the account ' + nm(mine.into) + ', whom this duplicate was merged into, is billed to)') : me === a.payer ? ' (billed to this account)' : ' (billed to the same account as this customer: ' + nm(a.payer) + ')') }; });
}
/* @card @money */
function heldFor1053(m, who){ return String(m).replace(/\bfor this customer\b/, 'for ' + who).replace(/^This customer's /, who + '’s ').replace(/^This customer /, who + ' '); }
/* @card @money */
function readerHeld1053(ctx){
  const held = (ctx && ctx.cid) ? cardHeldFor(ctx.cid, String(ctx.idem || '').trim()) : null; if (!held) return null;
  const m = String(held.message).replace(/\s*(?:—\s*)?[Nn]othing was sent this time\.\s*$/, '');
  return Object.assign({}, held, { notSent: true, message: m + (/\.$/.test(m) ? '' : '.') + ' Until then the card reader is refused for this customer too — cash or check still work for anything else. Nothing was sent this time.' });
}
/* @card @money */
function heldMsg(x){
  const amt = '$' + ((x.cents || 0) / 100).toFixed(2), oid = ' (CardPointe order ' + x.orderid + ')', door = String(x.key).split('|')[0], ADM = 'Admin → Devices → 💳 Card answers being checked';
  const pl = (x.state === 'unbooked' && door === 'paylink' && typeof env.payLinkState === 'function') ? (env.payLinkState(String(x.key).slice(8)) || null) : null, where = heldWhere(x, pl);
  return x.state === 'inflight' ? 'Another card charge for this customer is going through right now' + oid + '. Wait for its answer — nothing was sent this time.'
    : (x.state === 'unbooked' && door === 'paylink' && pl && pl.paid && !pl.prepay && !pl.resolved) ? 'This customer paid ' + amt + ' by pay link' + oid + ' and it is waiting for a counter to record it (it records itself while a tablet shows Home). Do NOT charge the card again — nothing was sent this time.'
    : (x.state === 'unbooked' && door === 'paylink' && pl && pl.paid && pl.prepay) ? 'This customer prepaid ' + amt + ' by card link' + oid + '; ' + where + '. Do NOT charge the card again — nothing was sent this time.'
    : (x.state === 'unbooked' && x.settled) ? 'A card charge of ' + amt + ' for this customer was settled by ' + (x.settled.by || 'a person') + ' as CHARGED' + oid + ' and is not on the books yet. Do NOT charge the card again — ' + where + '. Nothing was sent this time.'
    : (x.state === 'unbooked' && door === 'paylink') ? 'This customer\'s pay link payment of ' + amt + ' was APPROVED' + oid + ' and is not on the books yet. Do NOT charge the card again — the office books it (' + ADM + '). Nothing was sent this time.'
    : (x.state === 'unbooked' && door === 'term') ? 'A card payment of ' + amt + ' for this customer was taken at the card READER' + oid + ' and is not on the books yet — the counter\'s screen may have closed before it recorded it. Do NOT charge the card again — the office records it (' + ADM + '). Nothing was sent this time.'
    : x.state === 'unbooked' ? 'A card payment of ' + amt + ' for this customer was APPROVED and is not on the books yet' + oid + '. Do NOT charge the card again — ' + where + '. Nothing was sent this time.'
    : x.noLook ? 'A card charge of ' + amt + ' for this customer at the card READER has no confirmed answer — the terminal sent it to CardPointe without its order id, so it cannot be looked up. Do NOT charge the card again until ' + where + ' — nothing was sent this time.'
    : 'A card charge of ' + amt + ' for this customer has no confirmed answer' + oid + '. Do NOT charge the card again until it is looked up (' + ((door === 'delivery' || door === 'monthly' || door === 'collect') ? 'its ⚠ record on the chase list, or ' : '') + ADM + ') — nothing was sent this time.';
}
/* @card @route */
function dlvOut1053(key){ try { const kp = String(key || '').split('|'), ids = String((kp.length >= 4 ? kp[2] : kp[1]) || '').split(',').filter(Boolean); return ids.length > 0 && typeof env.ordersOut === 'function' && env.ordersOut(ids) === true; } catch (e) { return false; } }
/* @card @route @collections */
function recOpen1053(key){ try { return typeof env.recOpen === 'function' && env.recOpen(String(key || '')) === true; } catch (e) { return false; } }
/* @card @customer */
function mergedDup1053(cid){ if (!cid) return false; acctOthers1053(cid); const b = ACCT1053.by && ACCT1053.by[String(cid)]; return !!(b && b.into); }
/* @card @money */
function heldWhere(x, pl){
  const door = String((x && x.key) || '').split('|')[0], ADM = 'Admin → Devices → 💳 Card answers being checked', rec = door === 'delivery' || door === 'monthly' || door === 'collect', hasRec = !!(x.rec || (x.settled && x.settled.rec));
  if (x.state === 'inflight') return 'wait for its answer';
  if (x.state !== 'unbooked' && x.noLook) return 'the owner or a manager settles it (' + ADM + ')';
  if (x.state !== 'unbooked') return 'look it up first (' + (rec ? 'its ⚠ record on the chase list, or ' : '') + ADM + ')';
  const dup = !!(x.cid && mergedDup1053(x.cid));
  if (door === 'paylink') return (pl && pl.paid && pl.prepay) ? 'the hub books a prepay link itself and ' + (pl.why ? 'could not yet (' + String(pl.why).slice(0, 160) + ')' : 'has not yet') + ' — it tries again every 2 minutes, and the office is told'
    : (pl && pl.paid) ? 'it records itself while a counter tablet shows Home — open Home on one' : 'the office books it (' + ADM + ')';
  if (door === 'arcollect') return dup ? 'the owner or a manager books it (' + ADM + ')' : 'finish it from Money owed with the same invoices ticked (they hand back this approval and charge nothing), or the owner or a manager books it (' + ADM + ')';
  if (door === 'term') return 'the owner or a manager books it on what the sale paid for (' + ADM + ')';
  if (door === 'delivery') return (hasRec || (x.state === 'unbooked' && dlvOut1053(x.key) && recOpen1053(x.key))) ? 'it books from its ⚠ record on the chase list' : (x.state === 'unbooked' && dlvOut1053(x.key)) ? 'the stop\'s orders were handed over at the counter since — the owner or a manager books it (' + ADM + ')' : 'if the route phone lost the answer, its ⚠ record on the chase list books it (🔎 Look it up there); a stop the phone heard approved books from that phone when it reconnects — open the app on it';    
  if (door === 'collect') return hasRec ? 'it books from its ⚠ record on the chase list' : 'if the tablet that ran it lost the answer, its ⚠ record on the chase list books it (🔎 Look it up there); one the tablet heard approved books from that tablet when it reconnects, or finish it from its record on the chase list (its 💳 for the same amount hands back this approval and charges nothing)';
  if (door === 'monthly') return 'it books from its ⚠ record on the chase list (with no record there, the owner or a manager books it: ' + ADM + ')';
  if (door === 'arpay') return (x.settled || dup) ? 'the owner or a manager books it (' + ADM + ')' : 'finish it from Charge balance with the same amount (it hands back this approval and charges nothing), or the owner or a manager books it (' + ADM + ')';
  if (door === 'pickup') return dup ? 'the owner or a manager books it (' + ADM + ')' : x.settled ? 'the owner or a manager books it as a prepay on its orders (' + ADM + ')' : 'finish it from the pickup screen with the same orders (they hand back this approval and charge nothing), or the owner or a manager books it as a prepay on them (' + ADM + ')';
  return (x.settled || dup) ? 'the owner or a manager books it (' + ADM + ')' : 'finish it from the screen that ran it (the same screen and amount hand back the approval and charge nothing), or the office books it (' + ADM + ')';
}
