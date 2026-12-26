'use strict';
const hlc = require('./hlc'), SHOP = require('./shop');
const staffTimeM = require('./stafftime');
const pricing = require('./pricing');
const changewords = require('./changewords');
const cents = function (c) { return '$' + ((Number(c) || 0) / 100).toFixed(2); };
const FEED = 'v1-shadow', HUB = 'hub-services';
const SKIP = { 'order.scanned': 1, 'order.unscanned': 1, 'order.started': 1, 'order.bay': 1, 'order.timesNoted': 1, 'order.voidNoted': 1, 'money.noted': 1, 'punch.row': 1, 'punch.ack': 1, 'punch.payVac': 1, 'till.row': 1, 'till.drawer': 1, 'inbox.delivery': 1, 'credit.earmarkMoved': 1 };
SKIP['order.archived'] = 1; SKIP['order.unarchived'] = 1;
/* @detail @log */
function pieceDetailedRows(p, on, lastBy) {
  const was = lastBy[p.orderId] || Object.create(null), now = Object.create(null), rows = [];
  (p.lines || []).forEach(function (l, i) { if (!l || !l.detailByName) return; const id = l.lineId || ('#' + i), k = l.detailByName + '|' + (l.detailAt || 0); now[id] = k;
    if (was[id] !== k) rows.push({ ts: l.detailAt || 0, type: 'Piece detailed', detail: on + (l.hsl ? ' · ' + l.hsl : '') + (l.desc ? ' · ' + l.desc : '') + (l.color && String(l.desc || '').indexOf(l.color) < 0 ? ' ' + l.color : '') + ' · by ' + l.detailByName }); });
  lastBy[p.orderId] = Object.assign(was, now); return rows;
}
/* @detail @log @price @audit */
function redoRows(p, on, redoOn, who, saver) {
  const rows = [], name = who || function () { return ''; };
  (p.lines || []).forEach(function (l) { if (!l || !l.lineId) return; const id = String(l.lineId), what = on + (l.hsl ? ' · ' + l.hsl : '') + (l.desc ? ' · ' + l.desc : '');
    if (l.redo === true && !redoOn[id]) { redoOn[id] = true; const ok = l.redoBy ? (name(l.redoBy) || l.redoByName || '') : '';
      rows.push({ type: 'Redo — no charge', detail: what + (l.redoWhy ? ' · ' + l.redoWhy : '') + ' · $0.00' + (ok && saver && ok !== saver ? ' · detailed by ' + saver : ''), emp: ok || null }); }
    else if (l.redo !== true && redoOn[id]) { delete redoOn[id]; rows.push({ type: 'Redo taken off', detail: what + ' · charged again ' + cents(l.cents) }); } });
  return rows;
}
/* @detail @log @price @audit */
function typedPriceRows(p, on, typedOn, who, saver) {
  const rows = [], name = who || function () { return ''; };
  (p.lines || []).forEach(function (l) { if (!l || !l.lineId) return; const id = String(l.lineId), what = on + (l.hsl ? ' · ' + l.hsl : '') + (l.desc ? ' · ' + l.desc : ''), had = typedOn[id];
    if (l.typedBy) { if (had === l.baseCents) return; const ok = name(l.typedBy) || l.typedByName || ''; rows.push({ type: 'Price typed by hand', detail: what + ' · ' + cents(had == null ? l.typedWas : had) + ' → ' + cents(l.baseCents) + ' · ' + (l.typedWhy || '') + (ok && saver && ok !== saver ? ' · detailed by ' + saver : ''), emp: ok || null }); typedOn[id] = l.baseCents; }
    else if (had != null) { delete typedOn[id]; rows.push({ type: 'Typed price taken off', detail: what + ' · ' + cents(had) + ' → ' + cents(l.baseCents != null ? l.baseCents : l.cents) }); } });
  return rows;
}
/* @assemble @log */
function asmRows(t, p, at) {
  if (t === 'order.received') { at.cust[p.orderId] = p.custId; return []; }
  if (t === 'order.set' && p.set && p.set.custId) { at.cust[p.orderId] = p.set.custId; return []; }
  if (t === 'order.detailed') { const m = at.lines[p.orderId] = Object.create(null); (p.lines || []).forEach(function (l) { if (l && l.lineId) m[l.lineId] = { desc: l.desc || '', hsl: l.hsl || '' }; }); return []; }
  const b = Number(p.bay) || 0;
  if (t === 'order.assembled' || t === 'order.split' || t === 'order.unassembled' || t === 'order.backToProcess' || (t === 'order.bay' && !b)) { delete at.bay[p.orderId]; return []; }
  if (t === 'order.unscanned') { if (p.undo !== true) return []; const l = (at.lines[p.orderId] || {})[p.lineId] || {}, bay = at.bay[p.orderId];
    return [{ type: 'Assembly scan undone', line: function (on) { return on + ' · ' + (l.desc || 'piece') + (l.hsl ? ' 🏷 ' + l.hsl : '') + ' taken back out of bay ' + (bay || '—'); } }]; }
  if ((t !== 'order.scanned' && t !== 'order.bay' && t !== 'order.started') || !b || at.bay[p.orderId] === b) return [];
  at.bay[p.orderId] = b; const cid = at.cust[p.orderId] || null;
  const r = [{ type: 'Assembly bay', line: function (on, cn, emp) { const nm = cid ? cn(cid) : ''; return on + ' → bay ' + b + (nm ? ' · ' + nm : '') + ' · by ' + (emp || '—'); } }];
  if (b > 99) r.unshift({ type: '⚠ All 99 assembly bays in use', line: function () { return 'overflow bay ' + b + ' assigned — the plant is out of physical bays'; } });
  return r;
}
/* @log @audit */
function doorTwins(events) {
  const sids = Object.create(null), n = Object.create(null);
  (events || []).forEach(function (e) { if (!e) return; const p = e.payload || {};
    if (e.station === HUB && e.type === 'text.logged' && p.sid && p.retryOf && !p.again) sids[p.sid] = true;    
    if (e.station === HUB || e.station === FEED) return;
    if (e.type === 'text.logged' && p.sid) sids[p.sid] = true;
    if ((e.type === 'audit.logged' || e.type === 'audit.card' || e.type === 'audit.noted') && p.type) { const k = e.station + '|' + p.type; n[k] = (n[k] || 0) + 1; } });
  return { sids: sids, n: n };
}
/* @log @audit */
function twinTaken(tw, p) {
  if (p.sid && tw.sids[p.sid]) return true;
  const ts = Array.isArray(p.twin) ? p.twin : [];
  for (let i = 0; i < ts.length; i++) { const k = (p.ws || '') + '|' + ts[i]; if (tw.n[k] > 0) { tw.n[k]--; return true; } }
  return false;
}
/* @log @audit */
/* @log @payroll @timeclock */
function shiftMoveWords(at, e, p) {
  const t = e.type, mine = t === 'clock.edit' || t === 'clock.void' || t === 'clock.manual', id = t === 'clock.manual' ? e.id : p.shiftId, was = mine ? at.of(p.empId || e.key, id) : null; at.add(e); if (!mine) return '';
  const w = function (x) { const d = function (ms) { return require('./usdates').usWhen(ms, SHOP.TIMEZONE); }; return d(x.in) + ' → ' + (x.out ? d(x.out) : 'open'); };
  const now = at.of(p.empId || e.key, id) || (p.in > 0 ? { in: p.in, out: p.out } : null); if (!now) return '';
  return ' · ' + (was && t === 'clock.edit' ? w(was) + ' ⇒ ' : '') + w(now);
}
/* @log @order @fold */
function lateOf(notes) { const m = Object.create(null); (notes || []).forEach(function (n) { if (n.kind === 'late-fix') m[n.eventId] = n.how; }); return m; }
/* @log @order */
function tooLateWords(how) { return how ? ' · too late: it ' + ({ 'was voided': 'was already voided', 'was picked up': 'was already picked up', 'became bags': 'was already in bags', 'went home in its bags': 'had already gone home in its bags' }[how] || how) + ', so the ticket stayed as it was' : ''; }
/* @log @money @fact */
function rowsOf(events, ctx) {
  ctx = ctx || {}; const who = ctx.staffName || function () { return ''; }, num = ctx.orderNo || function (id) { return id; }, ost = ctx.orderStore || function () { return null; }, cn = ctx.custName || function (id) { return id; };
  const out = [], lastHsl = Object.create(null), lastWfLoad = Object.create(null), lastWfLbs = Object.create(null);
  const cw = changewords.make(), shiftAt = require('../aggregates/timeclock').shiftReader(), lateHow = ctx.late || {};
  const lastBy = Object.create(null);
  const typedOn = Object.create(null);
  const redoOn = Object.create(null);
  const asmT = { bay: Object.create(null), cust: Object.create(null), lines: Object.create(null) };
  const inAt = Object.create(null), lastIn = Object.create(null), rowWas = Object.create(null);
  const endsV1Shift = function (e, p) { const w = e.type === 'punch.row' ? rowWas[p.rowId] : null; if (e.type === 'punch.row') rowWas[p.rowId] = p; return !!(w && e.station !== FEED && e.station !== HUB && p.out && !w.out && !p.voided && (p.editAt || null) === (w.editAt || null)); };
  const noteIn = function (t, p) { if (t === 'clock.edit' && p.shiftId && p.in > 0) inAt[p.shiftId] = p.in; };
  const longShift = function (add, empId, i0, o) { if (!(i0 > 0) || !(o > 0)) return; const l = staffTimeM.longShiftLine(who(empId) || empId || '', (o - i0) / 3600000); if (l) add(l.type, l.detail); };
  const signRow = Object.create(null);
  const signLine = function (r) { r.row.detail = staffTimeM.signOffLine(r.name, Object.keys(r.ids).length, r.gate).detail; };
  const tw = doorTwins(events);
  (events || []).slice().sort(hlc.compareEvents).forEach(function (e) {
    const p = e.payload || {}, t = e.type, endsV1 = endsV1Shift(e, p), isSign = t === 'punch.ack' && p.ackedAt > 0 && e.station !== FEED && e.station !== HUB; noteIn(t, p); const late = tooLateWords(lateHow[e.id]), hours = shiftMoveWords(shiftAt, e, p), ar = asmRows(t, p, asmT); if (SKIP[t] && !endsV1 && !isSign && !ar.length) return;
    const ts = p.happenedAt || e.at || 0, src = e.station === FEED ? 'v1' : e.station === HUB ? 'hub' : 'v2';
    const door = src === 'hub' && t === 'audit.logged' && p.job === 'door';
    const emp = src === 'v1' ? 'v1' : src === 'hub' ? ((door && p.by) || 'hub (automatic)') : (who(e.actor) || p.by || '—');
    const on = p.orderId ? num(p.orderId) : '', store = p.store != null ? p.store : (p.orderId ? ost(p.orderId) : null);
    const add = function (type, detail) { out.push({ ts: ts, emp: emp, ws: (door && p.ws) || e.station || '', store: store, type: type, detail: detail || '', src: src, eventId: e.id }); };
    if (ar.length) { ar.forEach(function (r) { add(r.type, r.line(on, cn, emp)); }); if (SKIP[t]) return; }
    if (endsV1) { add('Clock out', who(p.empId) || p.empId || ''); return longShift(add, p.empId, p.in, p.out); }
    if (isSign) { const sk = p.empId + '|' + p.ackedAt; let r0 = signRow[sk];
      if (!r0) { add('PAYROLL SIGN-OFF', ''); r0 = signRow[sk] = { ids: Object.create(null), name: p.ackedBy || who(p.empId) || p.empId || '', gate: false, row: out[out.length - 1] }; }
      r0.ids[p.ackId] = 1; return signLine(r0); }
    if (t === 'order.detailed') {
      const was = lastHsl[p.orderId] || {}, now = {};
      (p.lines || []).forEach(function (l) { if (l.lineId && l.hsl) { now[l.lineId] = l.hsl; if (was[l.lineId] && was[l.lineId] !== l.hsl) add('HSL changed', on + ': ' + was[l.lineId] + ' → ' + l.hsl + (l.desc ? ' (' + l.desc + ')' : '')); } });
      lastHsl[p.orderId] = Object.assign({}, was, now);
      pieceDetailedRows(p, on, lastBy).forEach(function (r) { add(r.type, r.detail); out[out.length - 1].ts = r.ts || ts; });
      redoRows(p, on, redoOn, who, emp).forEach(function (r) { add(r.type, r.detail); if (r.emp) out[out.length - 1].emp = r.emp; });
      typedPriceRows(p, on, typedOn, who, emp).forEach(function (r) { add(r.type, r.detail); if (r.emp) out[out.length - 1].emp = r.emp; });
      const wasL = lastWfLoad[p.orderId] || {}, nowL = {};
      (p.lines || []).forEach(function (l, i) { const key = l.lineId || ('#' + i); if (!l.wfLoad) return; nowL[key] = 1; if (!wasL[key]) add('Wash & Fold one-load', on + ' · ' + cents(l.baseCents != null ? l.baseCents : l.cents) + ' flat' + (l.wfNote ? ' · ' + l.wfNote : '')); });
      lastWfLoad[p.orderId] = nowL;
      const wasW = lastWfLbs[p.orderId] || {}, nowW = {};
      (p.lines || []).forEach(function (l, i) { const key = l.lineId || ('#' + i); if (!(Number(l.wfLbs) > 0) || l.wfLoad) return; const pr = l.baseCents != null ? l.baseCents : l.cents, sig = l.wfLbs + '|' + pr + '|' + (l.wfNote || ''); nowW[key] = sig; if (wasW[key] !== sig) add('Wash & Fold weight', on + ' · ' + l.wfLbs + ' lb · ' + cents(pr) + (l.wfNote ? ' · ' + l.wfNote : '')); });
      lastWfLbs[p.orderId] = nowW;
      if (p.setFix && Number.isInteger(p.setFix.was)) { const nowT = (p.lines || []).reduce(function (s, l) { return s + (Number(l.cents) || 0); }, 0) + (p.adjustments || []).reduce(function (s, a) { return s + (Number(a.cents) || 0); }, 0) + (Number(p.taxCents) || 0);
        return add('Re-priced while Ready', on + ' · ' + cents(p.setFix.was) + ' → ' + cents(nowT)); }
      const wq = (p.lines || []).length && (p.lines || []).every(pricing.wfLine) ? pricing.wfQty({ lines: p.lines }) : null;
      return add('Detail', on + ' · ' + (wq || ((p.lines || []).length + ' piece' + ((p.lines || []).length === 1 ? '' : 's'))));
    }
    switch (t) {
      case 'order.received': if (p.log && p.log.type) return add(p.log.type, p.log.detail || '');
        return add('Quick', on + ' · ' + cn(p.custId) + ' · ' + (p.kind === 'washfold' ? 'W&F' : (p.pieces || 0) + ' pc') + (p.promise ? ' · due ' + p.promise : ''));
      case 'order.assembled': return add('Assembled', on + (p.bay ? ' · bay ' + p.bay : ''));
      case 'order.bagged': return add('Bag made', on + (p.bag && p.bag.number ? ' → ' + p.bag.number : ''));
      case 'order.split': return add('Manual split', on + ' → ' + (p.into || []).length + ' bags');
      case 'order.ready': return add('Rack/Ready', on + ' · ' + (p.where || ''));
      case 'order.moved': return add('Re-racked', on + ' · ' + (p.from ? p.from + ' → ' : '') + (p.where || ''));
      case 'order.unracked': return add('Un-rack', on + ' · ' + (p.reason || ''));
      case 'order.unassembled': return add('Un-assembled', on + ' → In Process · must be scanned into a bay again' + (p.reason ? ' · ' + p.reason : ''));
      case 'order.backToProcess': return add('Back into process', on + ' · re-assemble' + (p.arCleared ? ' · removed ' + cents(p.arCleared) + ' from A/R' : '') + (p.reason ? ' · ' + p.reason : ''));
      case 'order.pickedup': return add('Pickup', on);
      case 'order.voided': return add('VOID order', on + (p.reason ? ' · ' + p.reason : '') + (p.value != null ? ' · ' + cents(p.value) : ''));
      case 'order.voidRequested': return add('Void REQUESTED', on + ' · ' + (p.reason || ''));
      case 'order.voidDecided': return add(p.status === 'approved' ? 'Void approved' : 'Void request declined', on + ' · by ' + (p.by || ''));
      case 'order.discountRequested': return add('Discount REQUESTED', on + ' · ' + (p.isPct ? p.amt + '%' : '$' + p.amt) + ' · ' + (p.reason || ''));
      case 'order.discountDecided': return add(p.status === 'approved' ? 'Discount' : 'Discount request declined', on + ' · by ' + (p.by || ''));
      case 'order.redoRequested': return add('Redo REQUESTED', on + ' · the whole order, no charge · ' + (p.reason || ''));
      case 'order.redoDecided': return add(p.status === 'approved' ? 'Redo approved — whole order, no charge' : 'Redo request declined', on + ' · by ' + (p.by || ''));
      case 'order.redoSet': return add(p.on ? 'Redo — whole order, no charge' : 'Redo taken off — charged again', on + ' · by ' + (p.by || '') + (p.on && p.reason ? ' · ' + p.reason : ''));
      case 'order.refundRequested': return add('Refund REQUESTED', on + ' ' + cents(p.cents) + ' · ' + (p.reason || '') + ' · by ' + (p.by || ''));
      case 'order.refundDecided': return add(p.status === 'approved' ? 'Refund approved' : 'Refund request declined', on + ' · by ' + (p.by || ''));
      case 'order.refundPaid': return add('Refund completed', on + (p.cents ? ' ' + cents(p.cents) : ''));
      case 'order.refundDone': return add(p.disposition === 'redo' ? 'Redo created' : p.disposition === 'void' ? 'Refunded & voided' : 'Refund kept', on);
      case 'order.promised': return add('Promise changed', on + ' → ' + (p.promise || '') + (p.was && p.was !== p.promise ? ' (was ' + p.was + ')' : '') + (p.kept === true ? ' · kept as typed, though the shop’s rules move it' : ''));
      case 'order.noted': return add('Order note', on + ' · ' + String(p.note || '').slice(0, 120));
      case 'order.reminder': return add('Assembly reminder', on + ' · ' + String(p.text || '').slice(0, 120));
      case 'order.reminderDone': if (p.removed === true) return add('Assembly reminder removed', on + ' · “' + (p.was || '') + '”'); if (p.text) return add('Assembly reminder changed', on + ' · “' + (p.was || '') + '” → “' + p.text + '”'); return add('Assembly reminder done', on);
      case 'order.unpaidReviewed': return add('PNP reviewed', on);
      case 'order.driverCounted': return p.note ? add('Delivery count mismatch', on + ' · driver counted ' + p.bags + ' bag(s) / ' + p.pieces + ' piece(s)' + (p.expBags != null ? '; system expected ' + p.expBags + ' / ' + p.expPieces : '') + ' — ' + p.note) : add('Delivery counted', on + ' · ' + p.bags + ' bag(s) / ' + p.pieces + ' piece(s)');
      case 'order.unpaidRelease': return add('Pickup not paid', on + ' ' + cents(p.cents) + ' · ' + (p.reason || '') + (p.initials ? ' · ' + p.initials : ''));
      case 'order.pieceFlagged': return add('Item issue flagged', on + ' · Piece ' + ((p.index | 0) + 1) + ' — ' + (p.note || ''));
      case 'order.pieceCleared': return add('Item issue cleared', on + ' · Piece ' + ((p.index | 0) + 1));
      case 'order.spotting': { const n = (p.lineIds || []).length; return add(p.on ? 'To spotting' : 'Done spotting', on + ' · ' + n + ' piece' + (n === 1 ? '' : 's') + (p.via ? ' · ' + p.via : '')); }
      case 'order.set': { const s = p.set || {}, ks = Object.keys(s);
        const fixed = ticketWords(p); if (fixed) return add('Ticket changed', on + ' · ' + fixed + late);
        if (s.custId) return add('Order moved to customer', on + ' → ' + cn(s.custId));
        if (s.store) return add('Order moved store', on + ' → store ' + s.store);
        if (s.looseOk) return add('Loose end cleared', on + ' — marked known/intentional');
        if (s.kind === 'washfold' && ks.length === 1) return add('Happy Bag → Wash & Fold', on + ' — weigh at detail');
        if (s.readyTextHeldAt) return;
        if (ks.length && ks.every(function (k) { return k === 'prodDay' || k === 'detailStore' || k === 'rungStore'; })) return;
        if (ks.length === 1 && ks[0] === 'alterations') return add(s.alterations ? 'Alterations mark put on' : 'Alterations mark taken off', on);
        return add('Order changed', on + ' · ' + ks.join(', ')); }
      case 'payment.taken': return add(p.ar ? 'Account payment' : (p.prepay && / — to be picked up$/.test(String(p.note || ''))) ? String(p.note) : 'Payment', cn(p.custId) + ' ' + cents(p.cents) + ' ' + (p.method || '') + (p.orderId ? ' · ' + num(p.orderId) : '') + (p.prepay ? ' · prepay' : ''));
      case 'payment.refunded': return add('Refund', cents(p.cents) + ' · ' + (p.reason || ''));
      case 'payment.voided': return add('Payment voided', (p.reason || ''));
      case 'payment.attached': return add('Payment set against ' + ((p.rows || []).length === 1 ? 'its order' : 'its orders'), cn(p.custId) + ' · ' + (p.rows || []).map(function (r) { return num(r.orderId) + ' · ' + cents(r.cents); }).join(', ') + ' (no money moved)' + (p.reason ? ' · ' + p.reason : ''));
      case 'money.logged': return add(p.title || 'Money', (p.custId ? cn(p.custId) + ' · ' : '') + (p.detail || ''));
      case 'charge.posted': if (p.rounding === true) return add('Cash rounding', cn(p.custId) + ' +' + cents(p.cents) + (p.orderId ? ' · ' + num(p.orderId) : '') + ' · the Common Cents Act: the cash paid ' + cents(p.cents) + ' more (its own cash beside it)');
        return p.onAccount ? add('Billed to account', cn(p.custId) + ' ' + cents(p.cents) + (p.orderId ? ' · ' + num(p.orderId) : '')) : undefined;
      case 'charge.voided': return add('Charge voided', (p.reason || ''));
      case 'money.merged': return add('Money merged', cn(p.from) + ' → ' + cn(p.into) + ' · everything owed, paid and held moves to the customer kept' + (p.by ? ' · by ' + p.by : ''));
      case 'charge.adjusted': if (p.kind === 'rounding') return add('Cash rounding', cn(p.custId) + ' −' + cents(p.cents) + (p.orderId ? ' · ' + num(p.orderId) : '') + ' · ' + (p.reason || '') + (p.prepay ? ' · a prepay — held on the order' : ''));    
        return add('Account credit', cn(p.custId) + ' ' + cents(p.cents) + ' · ' + (p.reason || ''));
      case 'credit.issued': return add('Store credit', cn(p.custId) + ' ' + cents(p.cents) + ' · ' + (p.reason || '') + (p.proposalId ? ' · approved from a suggestion' : ''));
      case 'credit.proposed': return add('Store credit suggested', cn(p.custId) + ' ' + cents(p.cents) + ' · ' + (p.reason || '') + ' · waiting for the owner');
      case 'credit.declined': return add('Suggested credit declined', (p.reason || ''));
      case 'credit.removed': return add('Store credit', cn(p.custId) + ' −' + cents(p.cents) + ' · ' + (p.reason || ''));
      case 'credit.earmarked': return add('Store credit held for it', cn(p.custId) + ' ' + cents(p.cents) + (p.orderId ? ' · ' + num(p.orderId) : ''));
      case 'credit.earmarkReleased': return add('Store credit given back', cn(p.custId) + ' ' + cents(p.cents) + (p.orderId ? ' · ' + num(p.orderId) : '') + (p.reason ? ' · ' + p.reason : ''));
      case 'credit.used': return add('Store credit applied', cn(p.custId) + ' ' + cents(p.cents) + (p.orderId ? ' · ' + num(p.orderId) : ''));
      case 'deposit.moved': return add('Prepay moved', cents(p.cents));
      case 'rounding.moved': return add('Cash rounding moved', cn(p.custId) + ' −' + cents(p.cents) + ' · ' + num(p.from) + ' → ' + num(p.to) + ' · the Cash rounding of a prepay follows the clothes with the prepay — onto a bag, or the ticket a loose one was merged into (no money moved)');
      case 'deposit.forgiven': return add('Rounding forgiven', cents(p.cents) + (p.orderId ? ' · ' + num(p.orderId) : ''));
      case 'drawer.opened': return add('Drawer opened', 'store ' + p.store + ' · counted ' + cents(p.counted));
      case 'drawer.closed': return add('Drawer closed', 'store ' + p.store + ' · counted ' + cents(p.counted) + (p.matched === true ? ' · counted to the expected amount' : '') + (p.target != null ? ' · whole dollars deposited, the coins stay' : ''));    
      case 'customer.created': return add('New customer', cn(p.custId));
      case 'customer.edited': { const s = p.set || {};
        if (p.log && p.log.type) return add(p.log.type, p.log.detail || '');
        if ('isAccount' in s) add('Account status', cn(p.custId) + ' · ' + (s.isAccount ? 'now a house account' : 'no longer an account'));
        if ('noRushCharge' in s) add('Free-rush flag', cn(p.custId) + ' · ' + (s.noRushCharge ? 'on' : 'off'));
        const rest = Object.keys(s).filter(function (k) { return k !== 'isAccount' && k !== 'noRushCharge' && k !== 'routeRemindAt' && k !== 'routeYesAt'; });
        return rest.length ? add('Customer edited', cn(p.custId) + ' · ' + rest.join(', ')) : undefined; }
      case 'customer.retired': if (p.back === true) return add('Customer brought back', cn(p.custId) + (p.reason ? ' · ' + p.reason : '')); return add(p.mergedInto ? 'Merged customer' : 'Deleted customer', cn(p.custId) + (p.mergedInto ? ' → ' + cn(p.mergedInto) : '') + (p.reason ? ' · ' + p.reason : ''));
      /* @card — cards on file */
      case 'card.added': return add(p.via === 'link' ? 'Card added by text' : 'Card saved', cn(p.custId) + ' · ' + (p.brand || 'Card') + ' ····' + (p.last4 || '????') + (p.unverified ? ' · unverified' : ''));
      case 'card.removed': return add('Card removed', cn(p.custId) + (p.reason ? ' · ' + p.reason : ''));
      case 'card.defaulted': return add('Default card', cn(p.custId));
      case 'card.edited': { const s = p.set || {}; if (p.log && p.log.type) return add(p.log.type, cn(p.custId) + ' · ' + (p.log.detail || ''));
        if (s.declines) return add('Card on file declined', cn(p.custId) + (s.lastDeclineWhy ? ' · ' + s.lastDeclineWhy : ''));
        if (s.verifiedAt) return add('Card verified', cn(p.custId) + (s.verifiedBy ? ' · ' + s.verifiedBy : ''));
        return add('Card changed', cn(p.custId) + ' · ' + Object.keys(s).join(', ')); }
      case 'clock.in': { inAt[e.id] = p.at; lastIn[p.empId] = p.at; const g = signRow[p.empId + '|' + p.at]; if (g && !g.gate) { g.gate = true; signLine(g); } return add('Clock in', who(p.empId) || p.empId || ''); }
      case 'clock.out': add('Clock out', who(p.empId) || p.empId || ''); if (e.actor && e.actor !== p.empId) return; return longShift(add, p.empId, (p.shiftId && inAt[p.shiftId]) || lastIn[p.empId], p.at);
      case 'clock.autoclose': return add('⚠️ Long shift closed', who(p.empId) || p.empId || '');
      case 'clock.edit': case 'clock.void': case 'clock.manual': return add('PAYROLL EDIT', (who(p.empId) || p.empId || '') + ' · ' + (p.undo ? 'a voided shift brought back' : t.slice(6) + hours) + (p.reason ? ' · ' + p.reason : ''));
      case 'staff.refused': return add('Access denied', String(p.gate || '') + (p.empId ? ' · ' + (who(p.empId) || p.empId) : ''));
      case 'staff.signedIn': return add('Signed in', String(p.gate || ''));
      case 'batch.set': case 'batch.dayOpen': case 'supply.item': case 'supply.order': case 'supply.suppliers': return p.log && p.log.type ? add(p.log.type, p.log.detail || '') : undefined;
      case 'audit.noted': return add(String(p.type || ''), String(p.detail || ''));    
      case 'employee.set': if (p.log && p.log.type) return add(p.log.type, p.log.detail || '');
        return add('Employee', (who(p.empId || p.id) || String(p.name || p.empId || '')) + (p.set && typeof p.set === 'object' && 'mainStore' in p.set ? ' · main store: ' + (p.set.mainStore ? 'store ' + p.set.mainStore : 'not set') + (p.set.mainStoreSince ? ' · from ' + p.set.mainStoreSince : p.refile === true ? ' · re-files every past shift' : ' · every shift') : ''));
      case 'staff.roles': return add('Role perms', (p.log && p.log.detail) || '');
      case 'pricebook.item.set': return add('Price edited', cw.item(p));
      case 'shelf.added': return add('Signs & forms', 'Put on the shelf: ' + String(p.title || '') + ' (' + String(p.name || '') + ')');
      case 'shelf.retitled': return add('Signs & forms', 'Renamed: ' + (p.was ? '"' + p.was + '" ⇒ ' : '') + '"' + String(p.title || '') + '"');
      case 'shelf.removed': return add('Signs & forms', 'Taken off the shelf: ' + String(p.title || p.id || ''));
      case 'pricebook.upcharge.set': return add('Upcharge edited', cw.up(p));
      case 'pricebook.store.set': return add('Store settings', cw.store(p));
      case 'pricebook.station.set': return add('Station store', String(p.station || '') + ' · ' + (p.store ? 'stands in store ' + p.store + (p.plant ? ' (the plant)' : '') : 'no store — its shifts go to each person\'s main store') + (p.since ? ' · from ' + p.since : p.refile === true ? ' · re-files every past shift' : ' · every shift'));
      case 'punch.store': return add('PAYROLL EDIT', (who(p.empId) || p.empId || '') + ' · shift moved to ' + (p.store ? 'store ' + p.store : 'the store its clock-in station or main store says'));
      case 'pricebook.settings.set': { const said = cw.settings(p); if (p.log && p.log.type) return add(p.log.type, p.log.detail || '');
        return add('Settings', said); }
      case 'text.broadcast': return add('Group text', (p.sent || 0) + '/' + (p.total || 0) + ' sent' + (p.queued ? ' · ' + p.queued + ' held for morning' : '') + ' · ' + (p.aud || ''));
      case 'text.held': if (p.combineUntil) return add('Text held', (p.kind || '') + ' · ' + cn(p.custId) + ' · held 2 minutes — one ready text for everything of theirs racked together');
        return add('Text held', (p.kind || '') + ' · quiet hours — goes after 8 AM');
      case 'text.released': if (p.status === 'replaced') return add('Text replaced', 'held ready text · another ready text to them named everything it did — this one never went');
        if (p.status === 'withdrawn') return add('Text withdrawn', 'held ready text · everything it named was picked up, voided or taken off the rack before it went — this one never went');
        return add('Text ' + (p.status || ''), 'held text' + (p.error ? ' · ' + String(p.error).slice(0, 80) : ''));
      case 'text.failSeen': case 'inbox.deliverySeen': return add('Failed text acknowledged', ((p.id || p.sid) ? '1' : 'all') + (p.by ? ' · by ' + p.by : ''));
      case 'text.logged': if (p.wait && p.status === 'failed') return add('Text waiting for the internet', (p.kind || '') + ' · ' + cn(p.custId) + ' · this tablet could not reach the hub — the hub sends it once the tablet is back online');
        if (p.retryOf && p.again) return add('Text ' + (p.status || '') + ' before the internet dropped (its answer was lost)', (p.kind || '') + ' · ' + cn(p.custId) + ' · not sent again');
  if (p.retryOf) return add('Text ' + (p.status || '') + ' (after the internet came back)', (p.kind || '') + ' · ' + cn(p.custId) + (p.reason ? ' · ' + String(p.reason).slice(0, 120) : ''));
        return add('Text ' + (p.status || ''), (p.kind || '') + ' · ' + cn(p.custId) + (p.reason ? ' · ' + String(p.reason).slice(0, 80) : ''));
      case 'checklist.mark': return add('Checklist', (p.done ? '✓ ' : '✗ ') + (p.taskId || '') + (p.comment ? ' · ' + p.comment : ''));
      case 'checklist.task': return add('Checklist task', String(p.label || p.id || ''));
      case 'collection.set': return add('Needs collection', cn(p.customerId) + ' ' + cents(p.cents) + ' · ' + (p.status || ''));
      case 'route.logged': return add('Route', (p.type || '') + ' · ' + cn(p.custId));
      case 'audit.export': return add(p.kind === 'customers' ? 'Customer export' : 'Data export', p.kind + (p.kind === 'facts' ? ' (the full backup)' : '.csv') + (p.rows != null ? ' · ' + p.rows + ' rows' : ''));
      case 'order.retagged': return add('HSL changed', (p.orderNum || on) + ': ' + (p.old || '') + ' → ' + (p.new || '') + (p.desc ? ' (' + p.desc + ')' : '') + ' · by ' + (p.by || '—') + (p.logOnly ? '' : ''));
      case 'garment.retagged': return add('HSL re-tagged', (p.old || '') + ' → ' + (p.new || ''));
      case 'garment.set': return add('Garment', String(p.hsl || '') + (p.desc ? ' · ' + p.desc : ''));
      case 'garment.setupFee': if (p.log && p.log.type) return add(p.log.type, p.log.detail || '');
        return add(p.on ? 'Setup fee charged' : 'Setup fee removed', String(p.hsl || '') + (p.order ? ' · ' + p.order : '') + (p.src ? '' : ''));
      case 'audit.logged': if (door) { if (twinTaken(tw, p)) return; return add(String(p.type || ''), String(p.detail || '') + (p.custId ? ' · ' + cn(p.custId) : '')); }
        return add(String(p.type || ''), String(p.detail || ''));
      case 'audit.card': return add(String(p.type || ''), String(p.detail || ''));   /* @card */
      case 'order.altBack': return add('Back from alterations', on + (p.via ? ' · ' + p.via : '') + (p.by ? ' · by ' + p.by : ''));
      case 'order.happyBagReminded': return add('Happy Bag reminder shown', on);
      case 'timeoff.requested': return add(p.by ? 'Time off entered' : 'Time off requested', (who(p.empId) || p.empId || '') + ' · ' + (p.from || '') + (p.to && p.to !== p.from ? ' → ' + p.to : '') + (p.reason ? ' · ' + String(p.reason).slice(0, 80) : '') + (p.by ? ' · by ' + p.by : ''));
      case 'timeoff.decided': if (p.log && p.log.type) return add(p.log.type, p.log.detail || '');
        return add(p.status === 'approved' ? 'Time off approved' : 'Time off denied', (p.by ? 'by ' + p.by : ''));
      case 'timefix.requested': return add('Time fix requested', (who(p.empId) || p.empId || '') + (p.shiftId ? ' · a shift corrected' : ' · a missed shift added') + (p.reason ? ' · ' + String(p.reason).slice(0, 80) : ''));
      case 'timefix.decided': return add(p.status === 'approved' ? 'Time fix approved' : 'Time fix denied', (p.by ? 'by ' + p.by : '') + (p.note ? ' · ' + String(p.note) : ''));
      case 'dropbox.checkin': return add('Drop box check-in', 'store ' + (p.store || '?') + ' · ' + (p.bags || 0) + ' bag' + (p.bags === 1 ? '' : 's') + (p.first ? ' · ' + p.first : p.guest ? ' · a guest' : '') + (p.claim ? ' · claim ' + p.claim : ''));
      case 'dropbox.resolved': return add('Drop box drop logged in', String(p.id || '') + (p.by ? ' · by ' + p.by : ''));
      case 'inventory.count': return add('Rack count', 'store ' + (p.storeId || '?') + ' · ' + (p.found || 0) + ' of ' + (p.expected || 0) + ' found' + ((p.missing || []).length ? ' · ' + p.missing.length + ' missing' : '') + ((p.unexpected || []).length ? ' · ' + p.unexpected.length + ' not expected' : ''));
      case 'support.opened': return add('Message board: new thread', (p.to && p.to !== 'owner' ? 'to ' + p.to : 'to the owner') + (p.screen ? ' · from ' + p.screen : '') + ((p.files || []).length ? ' · ' + p.files.length + ' file(s)' : ''));
      case 'support.replied': return add('Message board: reply', 'on thread ' + String(p.id || '') + ((p.files || []).length ? ' · ' + p.files.length + ' file(s)' : ''));
      case 'support.resolved': return add('Message board: thread done', String(p.id || '') + (p.by ? ' · by ' + p.by : ''));
      case 'support.printed': return add('Message board: file printed', 'thread ' + String(p.id || '') + (p.by ? ' · by ' + p.by : ''));
      case 'inbox.request': return add('Pickup request (website)', String(p.name || '') + (p.day ? ' · ' + p.day : ''));
      case 'inbox.feedback': return add('Feedback received', (Number(p.stars) || 0) + ' star' + (Number(p.stars) === 1 ? '' : 's') + (p.name ? ' · ' + p.name : ''));
      case 'inbox.resolved': return add(p.kind === 'request' ? 'Pickup request handled' : p.kind === 'feedback' ? 'Feedback handled' : 'Message handled', (p.credited ? 'the review credit given · ' : '') + (p.by ? 'by ' + p.by : ''));
      case 'inbox.optout': return add('Texting turned off (STOP)', '···' + String(p.phone || '').replace(/[^0-9]/g, '').slice(-4) + (p.reason ? ' · ' + String(p.reason).slice(0, 60) : ''));
      case 'inbox.optin': return add('Texting turned back on', '···' + String(p.phone || '').replace(/[^0-9]/g, '').slice(-4));
      default: if (t === 'inbox.message' && p.internal) return add('Call request (no textable number)', (p.order ? p.order + ' · ' : '') + cn(p.custId) + ' · ready, but no number that can take a text — a call-me message was put in Messages');
        if (t === 'inbox.message') return add('Text received', p.custId ? cn(p.custId) : '···' + String(p.from || '').replace(/[^0-9]/g, '').slice(-4));
        if (/^inbox\./.test(t)) return add('Message', t.slice(6)); return add(t, '');
    }
  });
  return out;
}
/* @log @audit @fact */
function logHold(c0, types) {
  let held = [], depth = 0;
  const out = function (fs) { if (fs.length && c0.onSave) c0.onSave(fs); };
  const flush = function () { const fs = held; held = []; out(fs); };
  const h = {
    save: function (facts) { if (!facts || !facts.length) return; if (depth) held = held.concat(facts); else out(facts); },
    log: function (type, detail) { const line = { type: String(type || '').slice(0, 60), detail: String(detail == null ? '' : detail).slice(0, 600) }; if (!line.type) return;
      for (let i = held.length - 1; i >= 0; i--) if (types.indexOf(held[i].type) >= 0 && held[i].payload && !held[i].payload.log) { held[i].payload.log = line; flush(); return; }
      flush(); out([{ type: 'audit.noted', key: 'noted', payload: line }]); },
    unit: function (fn) { return function () { depth++; try { return fn.apply(null, arguments); } finally { depth--; if (!depth) flush(); } }; },
    pass: function (go) { return go ? function () { flush(); return go.apply(null, arguments); } : go; },
    ask: function (askText) { return askText ? function (o, cb) { return askText(o, typeof cb === 'function' ? h.unit(cb) : cb); } : askText; },
    wrap: function (k) { Object.keys(k).forEach(function (n) { if (typeof k[n] === 'function') k[n] = h.unit(k[n]); }); return k; }
  };
  return h;
}
/* @log @order */
function ticketWords(p) {
  const s = (p && p.set) || {}, w = (p && p.was) || {}, out = [], home = function (x) { return x === 'route' ? 'on the delivery van' : 'collected at the counter'; };
  if ('rush' in w) out.push(s.rush ? '⚡ Rush put on' : '⚡ Rush taken off');
  if ('alterations' in w) out.push(s.alterations ? '✂ Alterations mark put on' : '✂ Alterations mark taken off');
  if ('pieces' in w) out.push('pieces taken in ' + w.pieces + ' → ' + s.pieces);
  if (Array.isArray(w.words)) (s.words || []).slice(0, 4).forEach(function (n, i) { const o = w.words[i] || {}; out.push('a piece’s words: ' + Object.keys(n).filter(function (k) { return k !== 'lineId'; }).map(function (k) { return '“' + (o[k] || 'nothing') + '” → “' + (n[k] || 'nothing') + '”'; }).join(', ')); });
  if (Array.isArray(w.words) && (s.words || []).length > 4) out.push('and ' + (s.words.length - 4) + ' more pieces');
  if ('fulfill' in w) out.push('goes home: ' + home(w.fulfill) + ' → ' + home(s.fulfill));
  return out.join(' · ');
}
module.exports = { ticketWords: ticketWords, lateOf: lateOf, tooLateWords: tooLateWords, rowsOf: rowsOf, FEED: FEED, HUB: HUB, logHold: logHold };
