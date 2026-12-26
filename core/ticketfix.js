'use strict';
const quickM = require('./quick'), STORES = require('./stores'), activityM = require('./activity');

/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @customer — the ticket's customer on this tablet, or null */
function custOf(v, o) { return (v.customers || []).filter(function (c) { return c.id === o.custId; })[0] || null; }
/* @route @customer — is this customer on the delivery route */
function onRoute(c) { return !!(c && c.route && String(c.route).trim()); }
/* @route @order — does the ticket leave on the van */
function byVan(o, c) { return o.fulfill === 'counter' ? false : o.fulfill === 'route' ? true : onRoute(c); }
/* @order — may this ticket be put right here */
function open(o) { return !!o && !o.voided && o.status !== 'pickedup' && o.status !== 'split'; }
/* @order @bag — the ticket and its bags still in the shop */
function family(v, o) { return [o].concat((v.orders || []).filter(function (x) { return x.parentId === o.id && open(x); })); }

/* @order @quick @route — the changes a person made on ✏️ Fix the ticket, as facts */
function fixPlan(v, id, want) {
  const w = want || {}, o = (v.orders || []).filter(function (x) { return x.id === id; })[0]; if (!o) return { refused: 'That ticket is not on this tablet. Try again in a moment' };
  if (!open(o)) return { refused: o.number + (o.voided ? ' is voided' : o.status === 'pickedup' ? ' was already picked up' : ' became bags: open the bag to change it') + '. Nothing was changed' };
  const c = custOf(v, o), van0 = byVan(o, c), home = w.home === 'counter' || w.home === 'route' ? w.home : null, van = home ? home === 'route' : van0;
  const rush = w.rush == null ? !!o.rush : !!w.rush, base = {}, hints = [];
  if (home && van !== van0) {
    if (van && !onRoute(c)) return { refused: '🚚 This customer is not on the delivery route, so the van would never take it. Put them on the route first (✎ Edit on their card)' };
    base.fulfill = home;
  }
  if (rush && van && (w.rush != null || base.fulfill)) return { refused: '🚚 A van ticket goes out on the Wednesday run, so ⚡ Rush does nothing for it. ' + (o.rush ? 'Untick ⚡ Rush too' : 'Set it to 🏪 Collected at the counter first') };
  if (w.rush != null && rush !== !!o.rush) base.rush = rush;
  if (w.alt === true && !o.alterations) base.alterations = true;
  let pieces = null;
  if (w.pieces != null && String(w.pieces).trim() !== String(Number(o.pieces) || 0)) {
    if (o.kind === 'washfold' || o.parentId) return { refused: 'This ticket has no piece count of its own to change' };
    const n = String(w.pieces).trim(); if (!/^\d{1,3}$/.test(n) || Number(n) < 1) return { refused: 'Pieces taken in is a whole number from 1 to 999' };
    if (Number(n) !== o.pieces) pieces = Number(n);
  }
  const facts = [], fam = family(v, o);
  fam.forEach(function (x) {
    const set = {}, was = {};
    if (base.fulfill && byVan(x, c) !== van) { set.fulfill = base.fulfill; was.fulfill = byVan(x, c) ? 'route' : 'counter'; }
    if (base.rush != null && !!x.rush !== base.rush) { set.rush = base.rush; was.rush = !!x.rush; }
    if (base.alterations && !x.alterations) { set.alterations = true; was.alterations = false; }
    if (x === o && pieces != null) { set.pieces = pieces; was.pieces = o.pieces || 0; }
    if (Object.keys(set).length) facts.push({ type: 'order.set', key: x.id, payload: { orderId: x.id, set: set, was: was } });
  });
  if (!facts.length) return { number: o.number, facts: [], said: '', hints: [], offer: null };
  const mine = facts.filter(function (f) { return f.key === o.id; })[0], bags = facts.length - (mine ? 1 : 0);
  const charge = function (x) { return (x.adjustments || []).some(function (a) { return a.name === 'Rush'; }); }, sold = ((v.pricebook && v.pricebook.upcharges) || []).some(function (u) { return u.level === 'order' && u.name === 'Rush' && !u.retired; });
  if (base.rush === true && c && c.noRushCharge) hints.push('Rush is free for this customer'); else if (base.rush === true && sold && !charge(o)) hints.push(o.status === 'received' && !(o.adjustments || []).length ? 'The Rush charge goes on when it is detailed, as it does from the Quick' : 'The Rush charge is not on it: tap ⚡ Rush under Whole-order upcharges on Detail to charge it');
  if (base.rush === false && fam.some(charge)) hints.push('Its Rush charge is still on it: take it off under Whole-order upcharges on Detail');
  if (base.alterations) hints.push('🖨 Print its ticket again so it says ALTERATIONS' + (Number(o.pieces) > 1 ? ', and its 🏷 Piece tags' : ''));
  if (base.fulfill === 'counter' && !STORES.isCounter(Number(o.store))) hints.push('Set 🏪 Store to the store they will collect it from');
  if (base.fulfill === 'counter' && o.status === 'ready') hints.push('It is Ready, and no text went out: tell them it is here');
  return { number: o.number, facts: facts, said: activityM.ticketWords((mine || facts[0]).payload) + (bags ? ' · and its ' + bags + ' bag' + (bags === 1 ? '' : 's') : ''), hints: hints, offer: offerFor(v, o, c, base, rush, van, fam) };
}

/* @order @quick @route @store — the promise date that matches the new marks, when it is not the one the ticket has */
function offerFor(v, o, c, base, rush, van, fam) {
  const store = Number(o.store) || 1, k = quickM.kitFor(v.pricebook, v.customers, { store: store }), today = k.todayISO(), was = o.promise || '', from = was && was > today ? was : today;
  const alt = !!o.alterations || !!base.alterations; let date = '', why = '';
  if (base.alterations) { const a = van ? k.promiseFor(o.custId, { alt: true }) : k.alterationsPromise(store); if (!was || a > was) { date = a; why = '✂ Alterations take longer'; } }
  if (!date && base.fulfill) { date = van ? k.snapToWed(from) : k.promiseOpenISO(from, store); why = van ? '🚚 The van goes out on Wednesdays' : '🏪 The store is open that day'; }
  if (base.rush === true && !alt) { const r = k.promiseOpenISO(k.isoLocal(k.rushReady(store)), store); if (!was || r < was) { date = r; why = '⚡ With Rush it can be ready sooner'; } }
  if (!date && base.rush === false && !alt && !van) { const d = k.promiseDefault(store); if (!was || d > was) { date = d; why = 'Without Rush, the usual time from today'; } }
  if (!date || date === was) return null;
  return { ids: fam.filter(function (x) { return (x.promise || '') === was; }).map(function (x) { return x.id; }), date: date, was: was, why: why };
}

/* @order @screen @render — the ✏️ Fix the ticket door on an order */
function formHtml(o, c, st) {
  if (!open(o)) return ''; const s = st || {}, f = s.f || {}, id = esc(o.id);
  if (!s.open) return '<div class="row" style="margin-top:8px"><button type="button" class="plain" data-act="tf-open" data-id="' + id + '">✏️ Fix the ticket</button><span class="muted">⚡ rush · ✂ alterations' + (o.kind === 'washfold' || o.parentId ? '' : ' · pieces taken in') + (onRoute(c) || o.fulfill === 'route' ? ' · van or counter' : '') + '</span></div>';
  const rush = f.rush == null ? !!o.rush : !!f.rush, home = f.home || (byVan(o, c) ? 'route' : 'counter');
  return '<form data-form="ticketfix" data-id="' + id + '" class="card" style="margin-top:8px;border:2px solid var(--line)"><div class="row between"><b>✏️ Fix ' + esc(o.number) + '</b><button type="button" class="plain" data-act="tf-x">Cancel</button></div>' +
    '<div class="row" style="margin-top:8px;flex-wrap:wrap;gap:14px"><label class="tick"><input name="rush" type="checkbox"' + (rush ? ' checked' : '') + '> ⚡ Rush</label>' +
    (o.alterations ? '<span class="pill">✂ alterations: take it off in the ✂ box on Detail</span>' : '<label class="tick"><input name="alt" type="checkbox"' + (f.alt ? ' checked' : '') + '> ✂ Alterations</label>') +
    (o.kind === 'washfold' || o.parentId ? '' : '<label>Pieces taken in<input name="pieces" type="number" min="' + (Number(o.pieces) >= 1 ? 1 : 0) + '" max="999" inputmode="numeric" value="' + esc(f.pieces == null ? Number(o.pieces) || 0 : f.pieces) + '" style="width:90px"></label>') +
    (onRoute(c) || o.fulfill === 'route' ? '<label>Goes home<select name="home"><option value="counter"' + (home === 'counter' ? ' selected' : '') + '>🏪 Collected at the counter</option><option value="route"' + (home === 'route' ? ' selected' : '') + '>🚚 On the delivery van</option></select></label>' : '') + '</div>' +
    '<p class="muted" style="margin:8px 0 0">⚡ Rush here is the mark Assembly reads. The Rush charge is its own: it is under Whole-order upcharges on Detail. No price and no promise date changes by itself, and no text goes out.</p>' +
    '<div class="row" style="margin-top:8px"><button class="go">💾 Save these changes</button></div></form>';
}
/* @order @screen @render — the promise date offered after a change */
function offerHtml(o, st, book, customers) {
  const f = st && st.offer; if (!f || !o || f.id !== o.id || !open(o) || (o.promise || '') !== f.was) return ''; const k = quickM.kitFor(book, customers, { store: Number(o.store) || 1 });
  return '<div class="card note" style="margin-top:8px"><b>📅 ' + (f.was ? 'It is promised ' + esc(k.fmtDayDate(f.was)) : 'It has no promise date') + '.</b> ' + esc(f.why) + '.<div class="row" style="margin-top:8px;flex-wrap:wrap"><button type="button" class="go" data-act="tf-date" data-id="' + esc(o.id) + '">Promise ' + esc(k.fmtDayDate(f.date)) + '</button><button type="button" class="plain" data-act="tf-date-x">' + (f.was ? 'Keep ' + esc(k.fmtDayDate(f.was)) : 'Leave it') + '</button></div></div>';
}
/* @order @render */
function keepHtml(o, keep) {
  if (!keep || keep.id !== o.id || o.voided || o.status === 'pickedup' || (o.promise || '') !== keep.to) return '';
  const k = quickM.kitFor({}, [], {}), id = esc(o.id);
  return '<div class="card note" style="margin-top:8px"><b>📅 You typed ' + esc(k.fmtDayDate(keep.typed)) + '. It was moved to ' + esc(k.fmtDayDate(keep.to)) + '</b>' + (keep.van ? ' because the van goes out on Wednesdays' : keep.why ? ': ' + esc(keep.why) : '') + '.<div class="row" style="margin-top:8px;flex-wrap:wrap"><button type="button" class="plain" data-act="tf-keep" data-id="' + id + '">📅 Keep ' + esc(k.fmtDayDate(keep.typed)) + ' anyway</button><button type="button" class="plain" data-act="tf-keep-x">' + esc(k.fmtDayDate(keep.to)) + ' is right</button></div></div>';
}
module.exports = { keepHtml: keepHtml, plan: fixPlan, formHtml: formHtml, offerHtml: offerHtml, byVan: byVan };
