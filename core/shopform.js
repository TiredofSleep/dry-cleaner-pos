'use strict';
const SHOP = require('./shop'), STORES = require('./stores'), admin = require('./admin');
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/* @render — a value safe inside the page and inside a quoted attribute */
const tx = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
/* @render — one choice of a drop-down */
const choice = function (v, words, now) { return '<option value="' + tx(v) + '"' + (String(v) === String(now == null ? '' : now) ? ' selected' : '') + '>' + tx(words) + '</option>'; };
/* @render @clock — a tick for each weekday */
const dayBoxes = function (name, on) { return '<div class="wide row" style="gap:6px 14px;flex-wrap:wrap">' + DAY.map(function (n, i) { return '<label class="check"><input type="checkbox" name="' + name + '" value="' + i + '"' + (on.indexOf(i) >= 0 ? ' checked' : '') + '> ' + n + '</label>'; }).join('') + '</div>'; };

/* @store @admin @render — the store form's own boxes under the ZIP and the tax */
function storeHtml(s, stores) {
  const w = s || {}, id = w.storeId, route = id != null && STORES.isRoute(id, w.name), hours = Array.isArray(w.hours) ? w.hours : null, closed = Array.isArray(w.closed) ? w.closed : id == null ? [] : STORES.closedOf(id, w.name);
  const at = w.parentStore != null ? String(w.parentStore) : route ? String(STORES.routeCounter) : '';
  const others = (stores || []).filter(function (x) { return String(x.storeId) !== String(id) && !STORES.isRoute(x.storeId, x.name) && (String(x.storeId) === at || (!x.retired && x.parentStore == null)); }).sort(function (a, b) { return Number(a.storeId) - Number(b.storeId); });
  return '<label>Phone<input name="phone" type="tel" maxlength="20" autocomplete="off" value="' + tx(w.phone || (id != null && STORES.name(id) ? STORES.phone(id) : '')) + '" placeholder="(555) 555-0100"></label>' +
    '<label>Tickets print at<select name="parentStore">' + (route ? '' : choice('', 'its own printer', at)) + others.map(function (x) { return choice(x.storeId, x.name, at); }).join('') + '</select></label>' +
    '<p class="wide muted" style="margin:0">The phone goes on this store\'s receipts, tickets, signs, statements, e-mails and web pages.' + (route ? ' The route\'s customers and account balances stay with the store it prints at.' : '') + '</p>' +
    '<div class="wide"><b>Opening hours</b> <span class="muted">— automatic texts wait until the store is open. Leave the whole week blank for no hours.</span></div>' +
    DAY.map(function (n, i) { const d = hours && hours[i]; return '<div class="wide row" style="gap:6px 10px;align-items:center;flex-wrap:wrap"><b style="min-width:92px">' + n + '</b><input name="h' + i + 'open" type="time" style="width:auto" aria-label="' + n + ' opens" value="' + tx(d ? d.open : '') + '"> to <input name="h' + i + 'close" type="time" style="width:auto" aria-label="' + n + ' closes" value="' + tx(d ? d.close : '') + '"><label class="check"><input type="checkbox" name="h' + i + 'shut" value="1"' + (hours && !d ? ' checked' : '') + '> Shut</label></div>'; }).join('') +
    '<div class="wide"><b>No pickups promised on</b> <span class="muted">— a promise date that lands on a ticked day moves to the next open day. The opening hours above do not change it.</span></div>' + dayBoxes('closed', closed);
}
/* @store @admin @input — those boxes as core/admin.js saveStore takes them */
function readStore(d) {
  if (d.get('h0open') == null || !d.getAll) return {};
  return { phone: d.get('phone'), parentStore: d.get('parentStore') || '', closed: d.getAll('closed'),
    hours: DAY.map(function (n, i) { return { open: d.get('h' + i + 'open'), close: d.get('h' + i + 'close'), shut: d.get('h' + i + 'shut') === '1' }; }) };
}
/* @store @admin @render — what closing a store does, in words, over its button */
function closeWords(s) { return s.retired ? '<p class="wide muted" style="margin:0">This store is closed: no new work is taken there. Its tickets, customers and reports are all kept.</p>'
  : '<p class="wide muted" style="margin:0">Closing a store for good stops new work there. Its tickets, customers and reports are all kept, and it can be brought back. Set its tablets to another store first.' + (STORES.isRoute(s.storeId, s.name) ? ' Its customers no longer get the Tuesday text.' : '') + '</p>'; }

/* @settings @admin @render — Shop rules */
function rulesHtml(pb) {
  const b = pb || {}, floats = b.drawerFloats || {}, nickel = b.cashRound == null ? SHOP.CASH_ROUND : b.cashRound, away = STORES.counterIds.filter(function (id) { return STORES.isAway(id); });
  const plant = (b.stores && b.stores[STORES.plantId] && b.stores[STORES.plantId].name) || STORES.plantName;
  const counters = drawerStores(b);
  return '<div class="wide"><b>Production days at ' + tx(plant) + '</b> <span class="muted">— the days clothes are cleaned. The day\'s work, the plant\'s rush and the press charts follow them.</span></div>' + dayBoxes('plantDays', b.plantDays || STORES.plantDays) +
    '<label>A rush at ' + tx(plant) + ' is ready in (production days)<input name="rushPlantDays" type="number" min="1" max="10" value="' + (b.rushPlantDays == null ? 1 : b.rushPlantDays) + '"></label>' +
    (away.length ? '<p class="wide muted" style="margin:0">1 is the next production day. A rush at ' + tx(away.map(function (id) { return (b.stores && b.stores[id] && b.stores[id].name) || STORES.name(id); }).join(' or ')) + ' follows the courier, not this box.</p>' : '') +
    counters.map(function (s) { return '<label>' + tx(s.name) + ' drawer starts with $<input name="float' + tx(s.id) + '" type="number" min="1" max="2000" step="1" value="' + (floats[s.id] == null ? SHOP.DRAWER_FLOAT : floats[s.id] / 100) + '"></label>'; }).join('') +
    (counters.length ? '<p class="wide muted" style="margin:0">A drawer already open keeps what it opened with. The new start begins at its next check-out, and the difference is in that deposit.</p>' : '') +
    '<label>Cash is taken to the<select name="cashRound">' + choice('nickel', 'nearest nickel', nickel ? 'nickel' : 'cent') + choice('cent', 'exact cent', nickel ? 'nickel' : 'cent') + '</select></label>' +
    '<label>Credit for a review $<input name="reviewCredit" type="number" min="1" max="2000" step="1" value="' + (b.reviewCreditCents == null ? SHOP.REVIEW_CREDIT : b.reviewCreditCents / 100) + '"></label>';
}
/* @drawer @store — the counters that keep a cash drawer */
function drawerStores(pb) { const st = (pb && pb.stores) || {}; return Object.keys(st).filter(function (k) { return st[k] && !st[k].retired && !STORES.isRoute(k, st[k].name); }).sort(function (a, b) { return Number(a) - Number(b); }).map(function (k) { return { id: String(k), name: st[k].name || ('Store ' + k) }; }); }
/* @settings @admin @input — those boxes as core/admin.js saveRules takes them, the holiday the shop works with them */
function readRules(d, pb) {
  if (d.get('rushPlantDays') == null || !d.getAll) return {};
  const floats = {}; drawerStores(pb).forEach(function (s) { const v = d.get('float' + s.id); if (v != null) floats[s.id] = v; });
  return { plantDays: d.getAll('plantDays'), rushPlantDays: d.get('rushPlantDays'), drawerFloats: floats, cashRound: d.get('cashRound'), reviewCredit: d.get('reviewCredit'), holOpenDate: d.get('holOpenDate') };
}
/* @settings @admin @render @order — the holiday schedule's "Open anyway on" */
function openAnywayHtml(pb, today) {
  const on = (((pb && pb.holidays) || {}).open || []).map(function (x) { return x.date; });
  return '<div class="wide"><b>Open anyway on</b> <span class="muted">— a holiday the shop works this year: pickups can be promised for it, and the day\'s texts go out. Holiday pay does not follow this.</span></div>' +
    '<label class="wide"><select name="holOpenDate" aria-label="Open anyway on">' + choice('', 'none', '') + admin.holidayOwnDays(today).filter(function (x) { return on.indexOf(x.date) < 0; }).map(function (x) { return choice(x.date, admin.holidayDay(x.date) + ' — ' + x.name, ''); }).join('') + '</select></label>';
}
/* @customer @money @settings */
function reviewCents(pb) { return pb && pb.reviewCreditCents != null ? pb.reviewCreditCents : SHOP.REVIEW_CREDIT * 100; }
module.exports = { storeHtml: storeHtml, readStore: readStore, closeWords: closeWords, rulesHtml: rulesHtml, readRules: readRules, drawerStores: drawerStores, openAnywayHtml: openAnywayHtml, reviewCents: reviewCents };
