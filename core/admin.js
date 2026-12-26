'use strict';
const SHOP = require('./shop');
const staff = require('./staff');
const pricingM = require('./pricing');

/* @price @money — dollars as typed to whole cents, a blank or junk as 0 */
function cents(x) { return Math.round((Number(x) || 0) * 100); }
/* @input — strip angle brackets and cap the length of stored text */
function clean(s){ return String(s==null?'':s).replace(/[<>]/g,'').slice(0,200); }
/* @input — a form field as text, '' when empty */
function str(v) { return v == null ? '' : String(v); }

/* @price @shadow */
function itemOf(p) {
  const x = { itemId: String(p.id), name: String(p.name || 'Item').slice(0, 80), service: String(p.service || 'Misc').slice(0, 60), cat: String(p.cat || '').slice(0, 60), cents: cents(p.price),
    pieces: Math.max(0, Math.min(50, p.pieces == null ? 1 : (p.pieces | 0))), rack: String(p.rack || '').slice(0, 16), warn: p.warn ? String(p.warn).slice(0, 200) : '', retired: !!p.retired };
  if (p.station) x.station = String(p.station).slice(0, 8);
  if (p.askPrice) x.askPrice = true;
  return x;
}
/* @price @shadow */
function upOf(u) {
  const basis = ['flat', 'stack', 'percent', 'manual'].indexOf(u.basis) >= 0 ? u.basis : 'flat';
  const x = { upId: String(u.id), name: String(u.name || 'Upcharge').slice(0, 80), level: u.level === 'order' ? 'order' : 'item', basis: basis, cents: basis === 'percent' ? 0 : Math.max(0, cents(u.amount)),
    press: ['any', 'wet', 'dry'].indexOf(u.press) >= 0 ? u.press : 'any', follows: u.follows === 'follows' ? 'follows' : 'onetime', auto: !!u.auto, creaseOnly: !!u.creaseOnly, retired: !!u.retired };
  if (basis === 'percent') x.percent = Math.max(0, Math.min(100, Number(u.amount) || 0));
  if (u.maxStack != null) x.maxStack = Math.max(1, Math.min(20, u.maxStack | 0));
  return x;
}
/* @store @tax @shadow */
function storeOf(s) { const x = { storeId: String(s.id), name: String(s.name || ('Store ' + s.id)).slice(0, 60), taxRate: Number(s.tax) || 0 }; if (s.zip != null && String(s.zip) !== '') x.zip = String(s.zip).slice(0, 20); if (s.addr != null && String(s.addr).trim() !== '') x.addr = String(s.addr).trim().slice(0, 120); if (s.parentStore != null) x.parentStore = String(s.parentStore); return x; }
/* @store @shadow */
function sameStore(h, x) { return !!h && h.name === x.name && h.taxRate === x.taxRate && (h.zip || null) === (x.zip || null) && (h.addr || null) === (x.addr || null) && (h.parentStore || null) === (x.parentStore || null); }

/* @price @port */
function v1Item(x) { if (!x) return null; const p = { id: x.itemId, name: x.name, service: x.service, cat: x.cat || '', price: (x.cents || 0) / 100, pieces: x.pieces, rack: x.rack || '' }; if (x.warn) p.warn = x.warn; if (x.station) p.station = x.station; if (x.retired) p.retired = true; if (x.askPrice) p.askPrice = true; return p; }
/* @price @port */
function v1Up(x) { if (!x) return null; const u = { id: x.upId, name: x.name, level: x.level, basis: x.basis, amount: x.basis === 'percent' ? (x.percent || 0) : (x.cents || 0) / 100, press: x.press || 'any', follows: x.follows || 'onetime', creaseOnly: !!x.creaseOnly }; if (x.auto) u.auto = true; if (x.maxStack != null) u.maxStack = x.maxStack; if (x.retired) u.retired = true; return u; }
/* @store @port */
function v1Store(x) { if (!x) return null; const s = { id: Number(x.storeId), name: x.name, tax: x.taxRate, zip: x.zip || '' }; if (x.addr) s.addr = x.addr; if (x.parentStore != null) s.parentStore = Number(x.parentStore); if (x.phone) s.phone = x.phone; if (Array.isArray(x.closed)) s.closed = x.closed.slice(); if (x.retired) s.retired = true; return s; }


/* @price @admin — refuses an item with no name or a negative price */
function savePrice(f, was, newId) {
  const name=clean(str(f.name)).trim(); if(!name){ return { refused: 'Enter an item name' }; }
  const data={name:name,service:(str(f.service)||'Misc').trim()||'Misc',cat:(str(f.cat)||'').trim(),price:Number(str(f.price))||0,pieces:Math.max(1,Number(str(f.pieces))||1),taxable:!!f.taxable,rack:str(f.rack),station:str(f.station)};
  if ('askPrice' in f) data.askPrice = !!f.askPrice;
  if ('warn' in f) { const w = str(f.warn).trim(); if (w.length > 200) return { refused: 'The note for the detailer is 200 letters at most' }; data.warn = clean(w); }
  const rec = Object.assign({}, v1Item(was) || { id: newId }, data);
  if (rec.price < 0) return { refused: 'A price is $0.00 or more' };
  return { payload: itemOf(rec) };
}
/* @price @admin — never deletes */
function delPrice(was) { const p = v1Item(was); if (!p) return { refused: 'No such item' }; if (p.retired) delete p.retired; else p.retired = true; return { payload: itemOf(p), back: !p.retired }; }
/* @price @admin — refuses an upcharge with no name */
function saveUpcharge(f, was, newId, all) {
  var name=clean(str(f.name)).trim(); if(!name){ return { refused: 'Enter a name' }; }
  var data={ name:name, level:(str(f.level)||'item'), basis:(str(f.basis)||'flat'), amount:Math.max(0,Math.round((Number(str(f.amount))||0)*100)/100), press:(str(f.press)||'any'), creaseOnly:!!f.creaseOnly, taxable:!!f.taxable, follows:f.follows?'follows':'onetime' };
  if (was && pricingM.isNewHslFee(was)) {
    if (!pricingM.isNewHslFee({ name: name })) return { refused: 'This is the new-tag charge — keep HSL and new in its name (the once-per-garment rule finds it by its name)' };
    data.follows = 'onetime';
    if (f.auto != null) data.auto = !!f.auto;
  }
  if ('maxStack' in f && data.basis === 'stack') { const m = str(f.maxStack).trim(); if (m && !(/^[0-9]{1,2}$/.test(m) && Number(m) >= 1 && Number(m) <= 20)) return { refused: 'Most times on one piece is 1 to 20' }; data.maxStack = m ? Number(m) : null; }
  if (data.auto) { var other = (all || []).filter(function (u) { return u && u.auto && !u.retired && u.upId !== (was && was.upId); })[0]; if (other) return { refused: 'Only one charge can be automatic — ' + other.name + ' already is' }; }
  if (data.auto && (data.level !== 'item' || data.press !== 'any' || data.creaseOnly || (was && was.retired))) return { refused: 'An automatic charge goes on every new garment: per piece, any press, every garment — and not retired' };
  return { payload: upOf(Object.assign({}, v1Up(was) || { id: newId }, data)) };
}
/* @price @admin — the built-in charge refuses to go */
function delUpcharge(was) {
  const u = v1Up(was); if (!u) return { refused: 'No such upcharge' };
  if(u.auto){ return { refused: 'The built-in charge stays' }; }
  if (u.retired) delete u.retired; else u.retired = true;
  return { payload: upOf(u), back: !u.retired };
}
const STORES = require('./stores');
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/* @store @input */
function phoneOf(s) { const t = str(s).trim(); if (!t) return ''; let d = t.replace(/[^0-9]/g, ''); if (d.length === 11 && d.charAt(0) === '1') d = d.slice(1); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : null; }
/* @store @clock @input */
function hoursTyped(rows) {
  const w = [0, 1, 2, 3, 4, 5, 6].map(function (i) { const r = (rows || [])[i] || {}; return { open: str(r.open).trim().slice(0, 5), close: str(r.close).trim().slice(0, 5), shut: !!r.shut }; });
  if (w.every(function (d) { return !d.shut && !d.open && !d.close; })) return { none: true };
  for (let i = 0; i < 7; i++) { const d = w[i]; if (d.shut) continue;
    if (!d.open || !d.close) return { refused: WEEK[i] + ': give the hour it opens and the hour it closes, or tick Shut' };
    if (d.close <= d.open) return { refused: WEEK[i] + ' closes after it opens' }; }
  if (w.every(function (d) { return d.shut; })) return { refused: 'A store is open one day a week at least — to stop using it, tap Close this store for good' };
  const hours = w.map(function (d) { return d.shut ? null : { open: d.open, close: d.close }; }), no = pricebookA.hoursError(hours);
  return no ? { refused: no } : { hours: hours };
}
/* @store @clock @input */
function dayTicks(v) { return [].concat(v == null ? [] : v).map(Number).filter(function (d, i, a) { return Number.isInteger(d) && d >= 0 && d <= 6 && a.indexOf(d) === i; }).sort(); }
/* @store @print @input */
function printsAt(v, me, stores) {
  const at = str(v).trim(), list = stores || [], name = function (id) { const s = list.filter(function (x) { return String(x.storeId) === String(id); })[0]; return (s && s.name) || ('store ' + id); };
  if (STORES.isRoute(me.id, me.name) && at === String(STORES.routeCounter)) return { id: me.had != null ? at : '' };
  if (!at) return { id: '' };
  const to = list.filter(function (x) { return String(x.storeId) === at; })[0];
  if (!to || at === String(me.id)) return { refused: 'Pick the store whose printer it uses' };
  if (to.retired) return { refused: to.name + ' is closed — pick a store that is open' };
  if (to.parentStore != null || STORES.isRoute(at, to.name)) return { refused: to.name + ' prints at another store itself — pick the store with the printer' };
  const on = list.filter(function (x) { return !x.retired && String(x.storeId) !== String(me.id) && String(x.parentStore) === String(me.id); })[0];
  if (on) return { refused: on.name + ' prints at ' + name(me.id) + ', so ' + name(me.id) + ' keeps its own printer' };
  return { id: at };
}
/* @store @tax @admin — refuses a store with no name or a sales tax outside 0-25% */
function saveStore(f, was, stores) {
  const name=str(f.name).trim(); if(!name){ return { refused: 'Enter a store name' }; } const tax=(Number(str(f.tax))||0)/100; const zip=str(f.zip).trim(); const addr=str(f.addr).trim();
  if (!(tax >= 0 && tax <= 0.25)) return { refused: 'A sales tax is between 0% and 25%' };
  let s;
  if (was) { s = Object.assign(v1Store(was), { name: name, addr: addr, zip: zip, tax: tax }); }
  else { const ids = (stores || []).map(function (x) { return Number(x.storeId); }).filter(function (n) { return Number.isFinite(n); }); const nid = (ids.length ? Math.max.apply(null, ids) : 0) + 1; s = { id: nid, name: name, addr: addr, zip: zip, tax: tax }; }
  const p = storeOf(s), asked = ['storeId', 'name', 'taxRate', 'zip', 'addr'];
  if (f.phone != null) { asked.push('phone'); const ph = phoneOf(f.phone); if (ph == null) return { refused: 'A phone is ten digits, like (555) 555-0100' }; if (ph && (ph !== STORES.phone(s.id) || !STORES.name(s.id))) p.phone = ph; }
  if (f.parentStore != null) { asked.push('parentStore'); const at = printsAt(f.parentStore, { id: s.id, name: name, had: was && was.parentStore }, stores); if (at.refused) return at; delete p.parentStore; if (at.id) p.parentStore = at.id; }
  if (f.hours != null) { asked.push('hours'); const h = hoursTyped(f.hours); if (h.refused) return h; if (h.hours) p.hours = h.hours; }
  if (f.closed != null) { asked.push('closed'); const d = dayTicks(f.closed); if (d.length > 6) return { refused: 'Leave one day a week for pickups' };
    if ((was && was.closed) || JSON.stringify(d) !== JSON.stringify(STORES.closedOf(s.id, name))) p.closed = d; }
  if (was) Object.keys(was).forEach(function (k) { if (asked.indexOf(k) < 0 && p[k] == null && was[k] != null) p[k] = JSON.parse(JSON.stringify(was[k])); });
  return { payload: p };
}
/* @store @admin */
function closeStore(was, stores) {
  if (!was) return { refused: 'No such store' };
  const p = JSON.parse(JSON.stringify(was)); if (p.retired) { delete p.retired; return { payload: p, back: true }; }
  if (STORES.isPlant(was.storeId, was.name)) return { refused: was.name + ' is where the clothes are cleaned, so it cannot be closed here' };
  const on = (stores || []).filter(function (x) { return !x.retired && String(x.storeId) !== String(was.storeId) && (String(x.parentStore) === String(was.storeId) || (STORES.isRoute(x.storeId, x.name) && String(STORES.routeCounter) === String(was.storeId))); })[0];
  if (on) return { refused: on.name + ' runs from ' + was.name + ' — close ' + on.name + ' first' };
  p.retired = true; return { payload: p, back: false };
}
/* @settings @input — a typed comma list read back as positive numbers only */
function numList(s) { return String(s == null ? '' : s).split(',').map(function (x) { return Number(String(x).trim()); }).filter(function (n) { return n > 0; }); }
/* @settings @input */
function numOr(v, d) { const t = str(v).trim(), n = Number(t); return t === '' || !isFinite(n) ? d : n; }
/* @settings @input — a typed comma list read back as trimmed words, blanks dropped */
function strList(s) { return String(s == null ? '' : s).split(',').map(function (x) { return String(x).trim(); }).filter(Boolean); }
const pricebookA = require('../aggregates/pricebook');
const HOL_WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], HOL_MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/* @settings @render — a schedule day in plain words, the same on every tablet */
function holidayDay(iso) { const d = new Date(String(iso) + 'T12:00:00'); return isNaN(d) ? String(iso) : HOL_WD[d.getDay()] + ', ' + HOL_MO[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear(); }
/* @settings @input — one schedule row as the book keeps it */
function holidayRow(x, due) {
  const o = x || {}, nm = str(o.name).trim().slice(0, 60);
  if (!due) return { date: str(o.date).trim(), name: nm };
  const row = { stores: [].concat(o.stores == null ? [] : o.stores).map(function (s) { return str(s).trim(); }).filter(Boolean), from: str(o.from).trim(), to: str(o.to).trim(), due: str(o.due).trim(), name: nm };
  if (o.alt === true) row.alt = true;
  return row;
}
/* @settings @input — a holiday schedule as the book keeps it */
function holidayKept(h) {
  const w = h || {}, out = { closed: [].concat(w.closed || []).map(function (x) { return holidayRow(x, false); }), due: [].concat(w.due || []).map(function (x) { return holidayRow(x, true); }) };
  out.closed.sort(function (a, c) { return a.date < c.date ? -1 : a.date > c.date ? 1 : 0; });
  out.due.sort(function (a, c) { return a.from < c.from ? -1 : a.from > c.from ? 1 : 0; });
  const op = [].concat(w.open || []).map(function (x) { return holidayRow(x, false); }).sort(function (a, c) { return a.date < c.date ? -1 : a.date > c.date ? 1 : 0; }); if (op.length) out.open = op;
  return out;
}
/* @settings @order @store */
function holidayOwnDays(fromIso) {
  const pk = require('./promisedate').kit({ S: function () { return { stores: [] }; } }), d = new Date(String(fromIso || pk.todayISO()) + 'T12:00:00'), out = []; if (isNaN(d)) return out;
  for (let i = 0; i < 370; i++, d.setDate(d.getDate() + 1)) { const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), nm = pk.promiseClosedName(iso, null); if (nm) out.push({ date: iso, name: nm === 'a closed day' ? 'the Friday after Thanksgiving' : nm }); }
  return out;
}
/* @settings @input */
function holidayKey(x, due) { const o = x || {}; return due ? 'due:' + [].concat(o.stores == null ? [] : o.stores).map(function (s) { return str(s).trim(); }).join(',') + '|' + str(o.from).trim() + '|' + str(o.to).trim() + '|' + str(o.due).trim() + (o.alt === true ? '|alt' : '') : 'closed:' + str(o.date).trim(); }
/* @settings @admin @order — the holiday schedule a Shop rules save asks for, or {} when it asks nothing */
function holidayChange(f, book) {
  const b = book || {}, have = b.holidays || {}, list = function (v) { return [].concat(v == null ? [] : v).map(function (x) { return str(x).trim(); }).filter(Boolean); };
  let next;
  if (f.holidays != null) next = holidayKept(f.holidays);
  else {
    const rm = list(f.holRemove), oDate = str(f.holOpenDate).trim(), cDate = str(f.holClosedDate).trim(), cName = str(f.holClosedName).trim(), dStores = list(f.holDueStores),
      dFrom = str(f.holDueFrom).trim(), dTo = str(f.holDueTo).trim(), dDue = str(f.holDueDate).trim(), dName = str(f.holDueName).trim(), dAlt = !!str(f.holDueAlt).trim();
    const addClosed = !!(cDate || cName), addDue = !!(dStores.length || dFrom || dTo || dDue || dName);
    if (!rm.length && !addClosed && !addDue && !oDate) return {};
    const w = { closed: (have.closed || []).filter(function (x) { return rm.indexOf(holidayKey(x, false)) < 0; }), due: (have.due || []).filter(function (x) { return rm.indexOf(holidayKey(x, true)) < 0; }) };
    w.open = (have.open || []).filter(function (x) { return rm.indexOf('open:' + str(x && x.date).trim()) < 0; });
    if (oDate) {
      const own = holidayOwnDays(oDate).filter(function (x) { return x.date === oDate; })[0]; if (!own) return { refused: holidayDay(oDate) + ' is not a holiday the shop closes for by itself — for a closed day you added, tick its row to remove it' };
      if (w.open.some(function (x) { return x.date === oDate; })) return { refused: holidayDay(oDate) + ' is already open on the holiday schedule' };
      w.open = w.open.concat([own]);
    }
    if (addClosed) {
      if (!cDate) return { refused: 'Pick the date the shop is closed' };
      if (w.closed.some(function (x) { return x.date === cDate; })) return { refused: holidayDay(cDate) + ' is already a closed day on the holiday schedule' };
      w.closed = w.closed.concat([{ date: cDate, name: cName }]);
    }
    if (addDue) {
      if (!dStores.length) return { refused: 'Tick the store or stores the due date is for' };
      if (!dFrom) return { refused: 'Pick the first drop-off day' }; if (!dTo) return { refused: 'Pick the last drop-off day' }; if (!dDue) return { refused: 'Pick the day it is due' };
      w.due = w.due.concat([Object.assign({ stores: dStores, from: dFrom, to: dTo, due: dDue, name: dName }, dAlt ? { alt: true } : {})]);
    }
    next = holidayKept(w);
  }
  const no = pricebookA.holidaysError(next, Object.keys(b.stores || {}));
  return no ? { refused: no } : { holidays: next };
}
/* @settings @render — the book's holiday schedule in plain words, one line per row, each with the key its remove tick names */
function holidayLines(book) {
  const b = book || {}, h = b.holidays || {}, sn = function (id) { const s = b.stores && b.stores[String(id)]; return (s && s.name) || ('store ' + id); };
  return (h.open || []).map(function (x) { return { key: 'open:' + str(x && x.date).trim(), text: 'Open anyway ' + holidayDay(x.date) + (x.name ? ' — ' + x.name : '') }; }).concat((h.closed || []).map(function (x) { return { key: holidayKey(x, false), text: 'Closed ' + holidayDay(x.date) + (x.name ? ' — ' + x.name : '') }; }))
    .concat((h.due || []).map(function (x) { return { key: holidayKey(x, true), text: (x.alt === true ? '✂ Alterations only · ' : '') + (x.stores || []).map(sn).join(', ') + ' — dropped off ' + holidayDay(x.from) + (x.to !== x.from ? ' through ' + holidayDay(x.to) : '') + ': due ' + holidayDay(x.due) + ' at the earliest' + (x.name ? ' (' + x.name + ')' : '') }; }));
}
/* @settings @admin @press @drawer @money */
function ownRules(f, book) {
  const b = book || {}, set = {}, whole = function (v) { const t = str(v).trim(); return /^[0-9]{1,6}$/.test(t) ? Number(t) : null; };
  if (f.plantDays != null) { const d = dayTicks(f.plantDays); if (!d.length) return { refused: 'Tick one production day at least' }; if (JSON.stringify(d) !== JSON.stringify(b.plantDays || STORES.plantDays)) set.plantDays = d; }
  if (f.rushPlantDays != null) { const n = str(f.rushPlantDays).trim() === '' ? 1 : whole(f.rushPlantDays); if (n == null || n < 1 || n > 10) return { refused: 'A rush at the plant is 1 to 10 production days ahead' }; if (n !== (b.rushPlantDays == null ? 1 : b.rushPlantDays)) set.rushPlantDays = n; }
  if (f.drawerFloats != null) { const have = b.drawerFloats || {}, out = {};
    for (const id of Object.keys(f.drawerFloats)) { if (str(f.drawerFloats[id]).trim() === '') continue; const n = whole(f.drawerFloats[id]); if (n == null || n < 1 || n > 2000) return { refused: 'A drawer starts with $1 to $2,000, in whole dollars' }; if (n * 100 !== (have[id] == null ? SHOP.DRAWER_FLOAT * 100 : have[id])) out[id] = n * 100; }
    if (Object.keys(out).length) set.drawerFloats = out; }
  if (f.cashRound != null) { const on = str(f.cashRound) === 'nickel'; if (on !== (b.cashRound == null ? SHOP.CASH_ROUND : b.cashRound)) set.cashRound = on; }
  if (f.reviewCredit != null && str(f.reviewCredit).trim() !== '') { const n = whole(f.reviewCredit); if (n == null || n < 1 || n > 2000) return { refused: 'The review credit is $1 to $2,000, in whole dollars' }; if (n * 100 !== (b.reviewCreditCents == null ? SHOP.REVIEW_CREDIT * 100 : b.reviewCreditCents)) set.reviewCreditCents = n * 100; }
  return { set: set };
}
/* @settings @admin — refuses any shop rule out of range */
function saveRules(f, book) {
  const want = { splitSize: Math.max(1, Number(str(f.splitSize)) || 5), washFoldCents: cents(Number(str(f.washFold)) || 0), acctHoldDays: Math.max(0, Number(str(f.acctHoldDays)) || 0), rackMode: str(f.rackMode) };
  if (f.promiseDays != null) want.promiseDays = Math.max(0, numOr(f.promiseDays, 7)); if (f.billingDay != null) want.billingDay = Math.min(28, Math.max(1, Number(str(f.billingDay)) || 1));
  if (f.autoCloseTime != null) { const t = str(f.autoCloseTime) || '21:00'; if (!/^[0-2][0-9]:[0-5][0-9]$/.test(t)) return { refused: 'Auto-close time is HH:MM' }; want.autoClose = { on: true, time: t }; }
  if (f.reminderDays != null) want.reminderDays = numList(f.reminderDays); if (f.storageDays != null) want.storageDays = numList(f.storageDays); if (f.storagePct != null) want.storagePct = Number(str(f.storagePct)) || 0;
  if (f.washFoldLoad != null) want.washFoldLoadCents = cents(numOr(f.washFoldLoad, 30)); if (f.stainSeconds != null) want.stainSeconds = Math.max(5, Number(str(f.stainSeconds)) || 60); if (f.rushDays != null) want.rushDays = Math.max(0, Number(str(f.rushDays)) || 1);
  if (want.promiseDays != null && want.promiseDays !== Math.floor(want.promiseDays)) return { refused: 'Promise days is a whole number of days' };
  for (const l of [['reminderDays', 'Reminder days'], ['storageDays', 'Storage-fee days']]) if (want[l[0]] && !want[l[0]].length && str(f[l[0]]).trim()) return { refused: l[1] + ' are numbers with a comma between, like 14, 30 — or blank for the standard ones' };
  if (want.washFoldLoadCents != null && (want.washFoldLoadCents < 0 || want.washFoldLoadCents > 100000)) return { refused: 'One load is $0 to $1,000' }; if (want.stainSeconds != null && want.stainSeconds > 3600) return { refused: 'Free spotting is 5 to 3600 seconds' }; if (want.rushDays != null && want.rushDays > 60) return { refused: 'Rush days is 0 to 60' };
  if (want.promiseDays != null && want.promiseDays > 60) return { refused: 'Promise days is 0 to 60' }; if (want.storagePct != null && (want.storagePct < 0 || want.storagePct > 100)) return { refused: 'Storage fee is a percent' };
  if (f.taxEmail != null) { want.taxEmail = str(f.taxEmail).slice(0, 200); if (want.taxEmail && !/^[^@ ]+@[^@ ]+[.][^@ ]+$/.test(want.taxEmail)) return { refused: 'The sales-tax e-mail is not an address' }; }
  if (want.splitSize > 50) return { refused: 'A bag holds 1 to 50 garments' };
  if (!(want.acctHoldDays === Math.floor(want.acctHoldDays)) || want.acctHoldDays > 3650) return { refused: 'Hold days is a whole number of days' };
  if (want.splitSize !== Math.floor(want.splitSize)) return { refused: 'Garments per bag is a whole number' };
  if (['last2', 'abc', 'manual'].indexOf(want.rackMode) < 0) return { refused: 'Pick how bags rack' };
  const own = ownRules(f, book); if (own.refused) return own;
  const hol = holidayChange(f, book); if (hol.refused) return { refused: hol.refused };
  const b = book || {}, set = own.set;
  if (b.splitSize !== want.splitSize) set.splitSize = want.splitSize;
  if (b.washFoldCents !== want.washFoldCents) set.washFoldCents = want.washFoldCents;
  if ((b.acctHoldDays == null ? 0 : b.acctHoldDays) !== want.acctHoldDays) set.acctHoldDays = want.acctHoldDays;
  if (b.rackMode !== want.rackMode) set.rackMode = want.rackMode;
  ['promiseDays', 'billingDay', 'storagePct', 'washFoldLoadCents', 'stainSeconds', 'rushDays'].forEach(function (k) { if (want[k] != null && b[k] !== want[k]) set[k] = want[k]; });
  ['reminderDays', 'storageDays'].forEach(function (k) { if (want[k] != null && JSON.stringify(b[k] || []) !== JSON.stringify(want[k])) set[k] = want[k]; });
  if (want.autoClose && JSON.stringify(b.autoClose || { on: false, time: '21:00' }) !== JSON.stringify(want.autoClose)) set.autoClose = want.autoClose;
  if (want.taxEmail != null && (b.taxEmail || '') !== want.taxEmail) set.taxEmail = want.taxEmail;
  if (hol.holidays && JSON.stringify(holidayKept(b.holidays)) !== JSON.stringify(hol.holidays)) set.holidays = hol.holidays;
  return Object.keys(set).length ? { payload: set } : { refused: 'Nothing changed' };
}
/* @settings @email @permission */
function addressSplit(payload) {
  const p = payload || {}, addr = {}, rest = {};
  Object.keys(p).forEach(function (k) { if (staff.SAVED_ADDRESS_KEYS.indexOf(k) >= 0) addr[k] = p[k]; else rest[k] = p[k]; });
  return { addr: Object.keys(addr).length ? addr : null, rest: Object.keys(rest).length ? rest : null };
}
/* @settings @customer — the owner's starch, pants, spotting, color and pattern lists */
function savePrefLists(f, book, defaults) {
  const want = {}, have = (book && book.prefLists) || {}, set = {}; let long = '';
  ['starch', 'pants', 'spotting', 'colors', 'patterns'].forEach(function (k) { if (f[k] == null) return; let l = strList(f[k]); l.forEach(function (x) { if (x.length > 40 && !long) long = '"' + x.slice(0, 40) + '…" is too long: 40 letters at most for one choice'; }); if (l.length > 40 && !long) long = 'A list holds 40 choices at most. One of them has ' + l.length; if (!l.length) l = ((defaults && defaults[k]) || []).slice(0, 40); if (!l.length) return;   const cur = have[k] || (defaults && defaults[k]) || []; if (JSON.stringify(cur) !== JSON.stringify(l)) set[k] = l; });
  if (long) return { refused: long };
  return Object.keys(set).length ? { payload: { prefLists: set } } : { refused: 'Nothing changed' };
}
/* @permission @employee — flips one ability for one role */
function toggleRolePerm(rolePerms, role, ab) {
  const rp = rolePerms ? JSON.parse(JSON.stringify(rolePerms)) : { owner: staff.ROLE_PERMS.owner.slice(), manager: staff.ROLE_PERMS.manager.slice(), staff: staff.ROLE_PERMS.staff.slice() };
  const arr=rp[role]=rp[role]||[]; const i=arr.indexOf(ab); if(i>=0) arr.splice(i,1); else arr.push(ab);
  return rp;
}
/* @employee @payroll — what a saved employee form changes */
function employeeChange(f, was) {
  const name = str(f.name).trim(), role = str(f.role), pin = str(f.pin).trim();
  const perms = {}; staff.ABILITIES.forEach(function (a) { const v = f.perms && f.perms[a[0]]; if (v === 'allow') perms[a[0]] = true; else if (v === 'block') perms[a[0]] = false; });
  const change = { name: name, role: staff.ROLES.indexOf(role) >= 0 ? role : 'staff', active: was ? f.active !== false : true, perms: perms };
  if (pin || !was) change.pin = pin;
  if ('rate' in f) change.rate = Math.min(1000, Number(str(f.rate)) || 0);
  if ('dept' in f) change.dept = str(f.dept).trim().slice(0, 60);
  if ('vacAnnual' in f) change.vacAnnual = Math.min(2000, Math.max(0, Number(str(f.vacAnnual)) || 0));
  if ('lang' in f) change.lang = str(f.lang) === 'es' ? 'es' : ''; if (f.slip != null) change.printSlip = !!f.slip;
  if (f.mainStore != null) change.mainStore = str(f.mainStore).trim();
  return change;
}
/* @payroll @permission — a changed pay rate or vacation allowance is a payroll edit, which needs a fresh PIN from someone allowed payroll and is logged */
function payChanged(change, was) { return !!was && ((change.rate != null && change.rate !== (was.rate || 0)) || (change.vacAnnual != null && change.vacAnnual !== (was.vacAnnual || 0))); }
/* @employee — only the fields that actually changed go into the employee.set, and a new PIN only as its salted hash, never the digits typed */
function employeeSet(change, was, pinRec, today) {
  const set = {};
  ['name', 'role', 'active', 'perms', 'rate', 'dept', 'vacAnnual', 'lang'].forEach(function (k) { if (change[k] === undefined) return; if (!was || JSON.stringify(was[k]) !== JSON.stringify(change[k])) set[k] = change[k]; });
  if (change.printSlip !== undefined && change.printSlip !== !!(was && was.printSlip)) set.printSlip = change.printSlip;
  if (change.pin != null) set.pin = pinRec;
  const ms = mainStoreSet(change.mainStore, was, today); if (ms) Object.assign(set, ms);
  return set;
}
/* @employee @store @payroll */
function mainStoreSet(pick, was, today) {
  if (typeof pick !== 'string' || !pick) return null;
  const log = (was && (was.mainStoreLog || (was.mainStore ? [{ store: was.mainStore }] : []))) || [], last =log.length ? String((log[log.length - 1] && log[log.length - 1].store) || '') : '';
  if (pick === last) return null;
  if (!log.some(function (l) { return l && l.store; })) return { mainStore: pick };
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(today || ''))) throw new Error('a change of main store needs the day it rules from');
  return { mainStore: pick, mainStoreSince: String(today) };
}

module.exports = { savePrefLists: savePrefLists, numList: numList, strList: strList,
  clean: clean, itemOf: itemOf, upOf: upOf, storeOf: storeOf, sameStore: sameStore, v1Item: v1Item, v1Up: v1Up, v1Store: v1Store,
  savePrice: savePrice, delPrice: delPrice, saveUpcharge: saveUpcharge, delUpcharge: delUpcharge, saveStore: saveStore, closeStore: closeStore, phoneOf: phoneOf, holidayOwnDays: holidayOwnDays, saveRules: saveRules, addressSplit: addressSplit, holidayChange: holidayChange, holidayKept: holidayKept, holidayKey: holidayKey, holidayLines: holidayLines, holidayDay: holidayDay,
  toggleRolePerm: toggleRolePerm, employeeChange: employeeChange, employeeSet: employeeSet, mainStoreSet: mainStoreSet, payChanged: payChanged
};
