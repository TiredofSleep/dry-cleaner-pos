'use strict';
const SHOP = require('../core/shop');
const registry = require('../core/registry');
const hlc = require('../core/hlc');
const incfold = require('../core/incfold');
const textwords = require('../core/textwords');

const AGG = 'pricebook';
const MAX_CENTS = 10000000;
/* @price @fact — a price-book fact's required text */
function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); }
/* @price @fact — an optional text field */
function optStr(v, max) { return v == null || (typeof v === 'string' && v.length <= (max || 64)); }
/* @price @fact — a whole number from lo to hi, or refused */
function isInt(v, lo, hi) { return Number.isInteger(v) && v >= lo && v <= hi; }
/* @price @fact — an optional true/false */
function optBool(v) { return v == null || typeof v === 'boolean'; }
/* @price @shadow @fact — the provenance note a copied record carries */
function srcErr(p) { return (p.src == null || isStr(p.src, 120)) ? null : 'src is a short provenance note'; }

registry.registerType('pricebook.item.set', { creates: ['itemId'], aggregate: AGG, tier: 'immediate',
  doc: 'An item in the price book, set whole. payload {itemId, name, service, cat?, cents, pieces, rack?, warn?, retired?, askPrice?}. Latest wins; never deleted (retired).',
  validate: function (p) {
    if (!isStr(p.itemId)) return 'itemId is required'; if (!isStr(p.name, 80)) return 'an item needs a name'; if (!isStr(p.service, 60)) return 'an item needs its service (Dry Press Tops, Household …)';
    if (!optStr(p.cat, 60)) return 'cat is a short name'; if (!isInt(p.cents, 0, MAX_CENTS)) return 'cents must be whole cents'; if (!isInt(p.pieces, 0, 50)) return 'pieces is how many hanging pieces (0..50)';
    if (!optStr(p.rack, 16)) return 'rack is a short kind'; if (!optStr(p.station, 8)) return 'station is WT, WP, DT, DP or none'; if (!optStr(p.warn, 200)) return 'warn is a short note'; if (!optBool(p.retired)) return 'retired is true or false';
    if (!optBool(p.askPrice)) return 'askPrice is true or false';
    return srcErr(p); } });
const LEVELS = ['item', 'order'], BASES = ['flat', 'stack', 'percent', 'manual'], PRESSES = ['any', 'wet', 'dry'], FOLLOWS = ['follows', 'onetime'];
registry.registerType('pricebook.upcharge.set', { creates: ['upId'], aggregate: AGG, tier: 'immediate',
  doc: 'An upcharge, set whole. payload {upId, name, level: item|order, basis: flat|stack|percent|manual, cents, percent? (basis percent), maxStack?, press?: any|wet|dry, follows?: follows|onetime, auto?, creaseOnly?, retired?}.',
  validate: function (p) {
    if (!isStr(p.upId)) return 'upId is required'; if (!isStr(p.name, 80)) return 'an upcharge needs a name';
    if (LEVELS.indexOf(p.level) < 0) return 'level is item or order'; if (BASES.indexOf(p.basis) < 0) return 'basis is flat, stack, percent or manual';
    if (!isInt(p.cents, 0, MAX_CENTS)) return 'cents must be whole cents';
    if (p.basis === 'percent' && !(typeof p.percent === 'number' && p.percent >= 0 && p.percent <= 100)) return 'a percent upcharge needs its percent (0..100)';
    if (p.maxStack != null && !isInt(p.maxStack, 1, 20)) return 'maxStack is 1..20';
    if (p.press != null && PRESSES.indexOf(p.press) < 0) return 'press is any, wet or dry'; if (p.follows != null && FOLLOWS.indexOf(p.follows) < 0) return 'follows is follows or onetime';
    if (!optBool(p.auto) || !optBool(p.creaseOnly) || !optBool(p.retired)) return 'auto, creaseOnly and retired are true or false';
    return srcErr(p); } });
/* @store @clock — THE WEEK A STORE KEEPS */
function hoursError(h) {
  if (!Array.isArray(h) || h.length !== 7) return 'hours is seven days, Sunday first';
  const hm = function (v) { return typeof v === 'string' && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(v); };
  for (let i = 0; i < 7; i++) { const d = h[i]; if (d === null) continue;
    if (!d || typeof d !== 'object' || Array.isArray(d) || !hm(d.open) || !hm(d.close)) return 'each day is null (shut) or {open, close} as HH:MM';
    if (d.close <= d.open) return 'a day closes after it opens'; }
  return null;
}
/* @settings @order @store */
function holidaysError(h, storeIds) {
  if (!h || typeof h !== 'object' || Array.isArray(h) || Object.keys(h).some(function (k) { return k !== 'closed' && k !== 'due' && k !== 'open'; })) return 'The holiday schedule is a list of closed days and due dates';
  const closed = h.closed == null ? [] : h.closed, due = h.due == null ? [] : h.due, open = h.open == null ? [] : h.open;
  if (!Array.isArray(closed) || !Array.isArray(due) || !Array.isArray(open)) return 'The holiday schedule is a list of closed days and due dates';
  if (closed.length + due.length + open.length > 60) return 'The holiday schedule holds 60 rows at most — remove the ones that are past';
  const day = function (v) { if (typeof v !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v)) return false; const d = new Date(v + 'T12:00:00'); return !isNaN(d) && d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') === v; };
  const named = function (v) { return v == null || (typeof v === 'string' && v.length <= 60); };
  for (let i = 0; i < closed.length; i++) { const c = closed[i];
    if (!c || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).some(function (k) { return k !== 'date' && k !== 'name'; })) return 'A closed day is its date and a name';
    if (!day(c.date)) return 'A closed day needs a real date';
    if (!named(c.name)) return 'A holiday name is 60 letters at most'; }
  for (let i = 0; i < open.length; i++) { const c = open[i];
    if (!c || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).some(function (k) { return k !== 'date' && k !== 'name'; }) || !day(c.date) || !named(c.name)) return 'A day the shop is open anyway is its date and a name';
    if (closed.some(function (x) { return x.date === c.date; })) return 'That day is a closed day on the schedule too — remove one of the two'; }
  for (let i = 0; i < due.length; i++) { const r = due[i];
    if (!r || typeof r !== 'object' || Array.isArray(r) || Object.keys(r).some(function (k) { return ['stores', 'from', 'to', 'due', 'name', 'alt'].indexOf(k) < 0; })) return 'A due date is its stores, its first and last drop-off days, the day it is due and a name';
    if (r.alt != null && r.alt !== true) return 'A due date is for alterations only, or for everything';
    if (!Array.isArray(r.stores) || !r.stores.length || r.stores.length > 20) return 'Tick the store or stores the due date is for';
    for (let j = 0; j < r.stores.length; j++) { const s = r.stores[j]; if (!(typeof s === 'string' && /^[A-Za-z0-9_-]{1,8}$/.test(s))) return 'A due date names its stores by their number'; if (storeIds && storeIds.map(String).indexOf(s) < 0) return 'Store ' + s + ' is not one of the shop’s stores'; }
    if (!day(r.from)) return 'Pick the first drop-off day'; if (!day(r.to)) return 'Pick the last drop-off day'; if (!day(r.due)) return 'Pick the day it is due';
    if (r.to < r.from) return 'The last drop-off day is before the first';
    if (r.due < r.from) return 'The due date is before the first drop-off day';
    if (!named(r.name)) return 'A holiday name is 60 letters at most'; }
  return null;
}
/* @store @press @settings */
function weekdays(v, max) { return Array.isArray(v) && v.length <= max && v.every(function (d, i) { return Number.isInteger(d) && d >= 0 && d <= 6 && v.indexOf(d) === i; }); }
registry.registerType('pricebook.store.set', { creates: ['storeId'], aggregate: AGG, tier: 'immediate',
  doc: 'A store and its sales tax, set whole. payload {storeId, name, taxRate (0.095 = 9.5%), zip? (printed under the store on a ticket), addr? (the street address — the Remit To line on a statement), parentStore? (a delivery store prints on the printer of its parent store), hours? (seven days, Sunday first: null or {open, close}): phone? ("(555) 555-0100"; none: as core/shop.js), closed? (the weekdays no pickup is promised on; none: as core/shop.js), retired? (closed for good: kept, never offered for new work)}. every name a store has had is kept with its moment (storeNames), so a station is filed by its name against the stores as they stood when the shift was clocked in.',
  validate: function (p) { if (!isStr(String(p.storeId == null ? '' : p.storeId), 8)) return 'storeId names a store'; if (!isStr(p.name, 60)) return 'a store needs a name';
    if (!(typeof p.taxRate === 'number' && p.taxRate >= 0 && p.taxRate <= 0.25)) return 'taxRate is a rate between 0 and 0.25';
    if (p.hours != null && hoursError(p.hours)) return hoursError(p.hours);
    if (p.phone != null && !(typeof p.phone === 'string' && /^\([0-9]{3}\) [0-9]{3}-[0-9]{4}$/.test(p.phone))) return 'phone is ten digits, like (555) 555-0100'; if (p.closed != null && !weekdays(p.closed, 6)) return 'closed is a list of weekdays, 0 = Sunday, and not all seven'; if (!optBool(p.retired)) return 'retired is true or false';
    if (p.zip != null && !(typeof p.zip === 'string' && p.zip.length <= 20)) return 'zip is short text'; if (p.addr != null && !(typeof p.addr === 'string' && p.addr.length <= 120)) return 'addr is the street address'; if (p.parentStore != null && !isStr(String(p.parentStore), 8)) return 'parentStore names a store'; return srcErr(p); } });
/* @store @timeclock @fact */
function stationError(p) {
  if (!isStr(p.station, 64)) return 'station names the tablet or phone';
  if (p.store != null && !(typeof p.store === 'string' && /^[A-Za-z0-9_-]{1,8}$/.test(p.store))) return 'store is a store\'s number, or null for a phone';
  if (!optBool(p.plant)) return 'plant is true or false';
  if (p.since != null && !(typeof p.since === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(p.since) && !isNaN(new Date(p.since + 'T12:00:00')))) return 'since is a day, YYYY-MM-DD';
  if (p.refile != null && !(p.refile === true && p.since == null)) return 'refile is true, with no since day: every past shift re-filed';
  return srcErr(p);
}
registry.registerType('pricebook.station.set', { creates: ['station'], aggregate: AGG, tier: 'immediate',
  doc: 'where a station stands, for labor by store (the owner, with a PIN the hub checks). no screen saves one any more — those saved stay in force, and a station with none in force is filed by the store its name names as the stores stood then (aggregates/timeclock.js storeByName; a name saying assembl or plant is the plant: plantByName). payload {station, store (a store\'s number; null: a phone or a tablet that moves — its shifts go to the person\'s main store, never by its name), plant? (the assembly station: its hours shown apart under its store), since? (YYYY-MM-DD: it rules from that day; none: every shift), refile? (true: the owner ticked "re-file every past shift")}. Each setting kept in order; never deleted.',
  validate: stationError });
/* @tax @fact @settings */
function taxKeptWhy(x) {
  const mk = /^[0-9]{4}-[0-9]{2}$/, obj = function (v) { return !!v && typeof v === 'object' && !Array.isArray(v); }, ints = function (a, n) { return Array.isArray(a) && a.length === n && a.every(Number.isSafeInteger); };
  if (!obj(x) || !(x.months == null || obj(x.months)) || !(x.now == null || obj(x.now)) || !Object.keys(x).every(function (k) { return k === 'months' || k === 'now'; })) return 'taxFiledAs is {months, now}: the figures a month was filed with';
  const ms = Object.keys(x.months || {}), ns = Object.keys(x.now || {});
  if (ms.length > 24 || ns.length > 60 || !ms.concat(ns).every(function (k) { return mk.test(k); })) return 'taxFiledAs keeps each month as YYYY-MM';
  const row = function (r) { return obj(r) && typeof r.name === 'string' && r.name.length <= 80 && Number.isSafeInteger(r.id) && Array.isArray(r.ids) && r.ids.length > 0 && r.ids.length <= 20 && r.ids.every(Number.isSafeInteger)
    && Array.isArray(r.rates) && r.rates.length > 0 && r.rates.length <= 12 && r.rates.every(function (n) { return typeof n === 'number' && n >= 0 && n < 1; }) && Number.isSafeInteger(r.orders) && r.orders >= 0
    && ints(r.gross, 3) && ints(r.route, 3) && ints(r.counter, 3) && Number.isSafeInteger(r.refunds) && ints(r.since, 2) && ints(r.net, 3); };
  if (!ms.every(function (k) { return Array.isArray(x.months[k]) && x.months[k].length > 0 && x.months[k].length <= 20 && x.months[k].every(row); })) return 'taxFiledAs: a filed month is a line per store, in whole cents';
  if (!ns.every(function (k) { return obj(x.now[k]) && Object.keys(x.now[k]).length <= 20 && Object.keys(x.now[k]).every(function (s) { return /^[0-9]{1,6}$/.test(s) && ints(x.now[k][s], 2); }); })) return 'taxFiledAs: now is each store\'s [sales, tax] in whole cents';
  return null;
}
/* @settings @payroll @fact */
function payRulesError(L) {
  if (!Array.isArray(L) || L.length > 60) return 'payRules is a list of holiday pay rules, 60 at most';
  for (let i = 0; i < L.length; i++) { const r = L[i];
    if (!r || typeof r !== 'object' || Object.keys(r).sort().join() !== 'cap,days,from,over,own') return 'payRules: each is {from, over, cap, days, own}';
    if (!(typeof r.from === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(r.from) && (i === 0 || r.from > L[i - 1].from))) return 'payRules: each starts on a later day than the one before (YYYY-MM-DD)';
    if (!(r.over === false || (typeof r.over === 'number' && r.over >= 0 && r.over <= 1000))) return 'payRules: over is dollars an hour, 0 to 1000, or false';
    if (!(typeof r.cap === 'number' && r.cap > 0 && r.cap <= 24)) return 'payRules: cap is hours, up to 24';
    if (!(Array.isArray(r.days) && r.days.length <= 20 && r.days.every(function (d) { return typeof d === 'string' && /^[a-z0-9]{2,12}$/.test(d); }))) return 'payRules: days lists the paid holidays';
    if (!(Array.isArray(r.own) && r.own.length <= 30 && r.own.every(function (o) { return o && typeof o === 'object' && Object.keys(o).sort().join() === 'date,name' && isStr(o.name, 60) && typeof o.date === 'string' && /^([0-9]{4}-)?[0-9]{2}-[0-9]{2}$/.test(o.date); }))) return 'payRules: own is [{date, name}]'; }
  return null;
}
registry.registerType('pricebook.settings.set', { aggregate: AGG, tier: 'immediate',
  doc: 'Shop settings, each optional and each latest-wins. payload {washFoldCents? (per pound), splitSize? (garments per bag at assembly, the older system 5), rackMode? (last2 | abc — how a bag racks itself at the plant), hslFree? (no automatic tag fee), print? (the print templates of the older system — header, footer, width, what shows — per document), bibleVerse? (false = no verse on tickets), holidays?}. each unset = core/shop.js: {plantDays? (the weekdays the plant cleans), rushPlantDays? (how many production days ahead a rush is at the plant, 1 to 10; the older rushDays was never read and still is not), drawerFloats? ({store: cents} what the drawer of a counter starts with, the latest per store kept), cashRound? (cash to the nickel, or to the cent), reviewCreditCents?}. {textWords? (what each automatic text says, set whole: core/textwords.js), vacPaid? ({year: is vacation left in December paid out from then on}), minWage? ({cents, asOf}: the rights page)}.',
  validate: function (p) {
    if (p.washFoldCents == null && p.prefLists == null && p.splitSize == null && p.rackMode == null && p.hslFree == null && p.print == null && p.bibleVerse == null && p.sms == null && p.routes == null && p.acctHoldDays == null && p.billingDay == null && p.promiseDays == null && p.statementRun == null && p.routeRemindFor == null && p.uncollectedRunFor == null && p.reminderDays == null && p.storageDays == null && p.storagePct == null && p.taxFiled == null && p.taxFiledAs == null && p.cardFee == null && p.washFoldLoadCents == null && p.stainSeconds == null && p.rushDays == null && p.numbering == null && p.accountantEmail == null && p.payrollCc == null && p.taxEmail == null && p.autoClose == null && p.lastAutoClose == null && p.autoBillMonth == null && p.supportUrl == null && p.asmVoice == null && p.holidays == null && p.plantDays == null && p.rushPlantDays == null && p.drawerFloats == null && p.cashRound == null && p.reviewCreditCents == null && p.payRules == null && p.textWords == null && p.vacPaid == null && p.minWage == null) return 'set at least one setting';
    if (p.cardFee != null && !(p.cardFee && typeof p.cardFee === 'object' && typeof p.cardFee.enabled === 'boolean' && typeof p.cardFee.pct === 'number' && p.cardFee.pct >= 0 && p.cardFee.pct <= 100 && typeof p.cardFee.label === 'string' && p.cardFee.label.length <= 40)) return 'cardFee is {enabled, pct, label}';
    if (p.billingDay != null && !isInt(p.billingDay, 1, 28)) return 'billingDay is a day of the month, 1..28';
    if (p.routeRemindFor != null && !(typeof p.routeRemindFor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.routeRemindFor))) return 'routeRemindFor is the run day the reminder went out for';
    if (p.uncollectedRunFor != null && !(typeof p.uncollectedRunFor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.uncollectedRunFor))) return 'uncollectedRunFor is the day the uncollected reminders last ran';    
    if (p.statementRun != null && (typeof p.statementRun !== 'object' || Array.isArray(p.statementRun) || JSON.stringify(p.statementRun).length > 4000 || !Number.isInteger(p.statementRun.at))) return 'statementRun is when the statements last went out (the older system S().statementRun)';
    if (p.promiseDays != null && !isInt(p.promiseDays, 0, 60)) return 'promiseDays is the turnaround in days, 0..60';
    if (p.reminderDays != null && !(Array.isArray(p.reminderDays) && p.reminderDays.length <= 12 && p.reminderDays.every(function (d) { return typeof d === 'number' && d > 0 && d <= 3650; }))) return 'reminderDays lists days';
    if (p.storageDays != null && !(Array.isArray(p.storageDays) && p.storageDays.length <= 12 && p.storageDays.every(function (d) { return typeof d === 'number' && d > 0 && d <= 3650; }))) return 'storageDays lists days';
    if (p.washFoldLoadCents != null && !isInt(p.washFoldLoadCents, 0, 100000)) return 'washFoldLoadCents is the one-load price in cents';
    if (p.stainSeconds != null && !(typeof p.stainSeconds === 'number' && p.stainSeconds >= 5 && p.stainSeconds <= 3600)) return 'stainSeconds is the free spotting time, 5..3600 seconds';
    if (p.accountantEmail != null && !(typeof p.accountantEmail === 'string' && p.accountantEmail.length <= 200)) return 'accountantEmail is an address';
    if (p.payrollCc != null && !(typeof p.payrollCc === 'string' && p.payrollCc.length <= 200)) return 'payrollCc is an address';
    if (p.taxEmail != null && !(typeof p.taxEmail === 'string' && p.taxEmail.length <= 200)) return 'taxEmail is an address';
    if (p.numbering != null && ['v2', 'v1'].indexOf(p.numbering) < 0) return 'numbering is v2 (V2-… while v1 runs the shop) or v1 (the switch)';
    if (p.autoClose != null && !(typeof p.autoClose === 'object' && !Array.isArray(p.autoClose) && typeof p.autoClose.on === 'boolean' && /^[0-2][0-9]:[0-5][0-9]$/.test(String(p.autoClose.time)))) return 'autoClose is {on, time HH:MM}';
    if (p.lastAutoClose != null && !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(p.lastAutoClose))) return 'lastAutoClose is a day';
    if (p.rushDays != null && !(typeof p.rushDays === 'number' && p.rushDays >= 0 && p.rushDays <= 60)) return 'rushDays is 0..60 days';
    if (p.storagePct != null && !(typeof p.storagePct === 'number' && p.storagePct >= 0 && p.storagePct <= 100)) return 'storagePct is a percent';
    if (p.taxFiled != null && !(typeof p.taxFiled === 'object' && !Array.isArray(p.taxFiled) && Object.keys(p.taxFiled).length <= 240 && Object.keys(p.taxFiled).every(function (k) { return /^[0-9]{4}-[0-9]{2}$/.test(k) && Number.isInteger(p.taxFiled[k]) && p.taxFiled[k] > 0; }))) return 'taxFiled is {"YYYY-MM": when it was filed (ms)}';
    if (p.taxFiledAs != null) { const w = taxKeptWhy(p.taxFiledAs); if (w) return w; }
    if (p.autoBillMonth != null && !/^[0-9]{4}-[0-9]{2}$/.test(String(p.autoBillMonth))) return 'autoBillMonth is the month the billing-day run claimed (YYYY-MM)';
    if (p.prefLists != null) { if (typeof p.prefLists !== 'object' || Array.isArray(p.prefLists)) return 'prefLists names the lists'; for (const k of Object.keys(p.prefLists)) { if (['starch', 'pants', 'spotting', 'colors', 'patterns'].indexOf(k) < 0) return 'prefLists are starch, pants, spotting, colors, patterns'; const a = p.prefLists[k]; if (!(Array.isArray(a) && a.length <= 40 && a.every(function (x) { return isStr(x, 40); }))) return k + ' is a short list of words'; } }
    if (p.routes != null && !(Array.isArray(p.routes) && p.routes.length <= 20 && p.routes.every(function (r) { return isStr(r, 60); }))) return 'routes lists the route names';
    if (p.acctHoldDays != null && !isInt(p.acctHoldDays, 0, 3650)) return 'acctHoldDays is whole days (0 = never hold)';
    if (p.sms != null && (typeof p.sms !== 'object' || Array.isArray(p.sms) || !Object.keys(p.sms).every(function (k) { return ['enabled', 'dropoff', 'ready', 'reminders', 'late'].indexOf(k) >= 0 && typeof p.sms[k] === 'boolean'; }))) return 'sms is the texting switches {enabled, dropoff, ready, reminders, late}';
    if (p.print != null && (typeof p.print !== 'object' || Array.isArray(p.print) || JSON.stringify(p.print).length > 8000)) return 'print is the print templates, by document';
    if (p.bibleVerse != null && typeof p.bibleVerse !== 'boolean') return 'bibleVerse is true or false';
    if (p.hslFree != null && typeof p.hslFree !== 'boolean') return 'hslFree is true or false';
    if (p.washFoldCents != null && !isInt(p.washFoldCents, 0, MAX_CENTS)) return 'washFoldCents must be whole cents';
    if (p.splitSize != null && !isInt(p.splitSize, 1, 50)) return 'splitSize is 1..50 garments';
    if (p.rackMode != null && ['last2', 'abc', 'manual'].indexOf(p.rackMode) < 0) return 'rackMode is last2, abc or manual';
    if (p.supportUrl != null && !(typeof p.supportUrl === 'string' && p.supportUrl.length <= 300 && !/^(javascript|data|vbscript):/i.test(p.supportUrl.replace(/[\u0000-\u0020]/g, '')))) return 'supportUrl is a link';
    if (p.log != null && !(p.log && typeof p.log === 'object' && !Array.isArray(p.log) && isStr(p.log.type, 60) && (p.log.detail == null || (typeof p.log.detail === 'string' && p.log.detail.length <= (p.payRules != null || p.textWords != null ? 1500 : 300)  )))) return 'log is {type, detail}';
    if (p.asmVoice != null && !(typeof p.asmVoice === 'string' && p.asmVoice.length <= 120)) return 'asmVoice is off, empty (the default voice) or a voice\'s name';
    if (p.plantDays != null && !(weekdays(p.plantDays, 7) && p.plantDays.length)) return 'plantDays is the weekdays the plant cleans, one at least';
    if (p.rushPlantDays != null && !isInt(p.rushPlantDays, 1, 10)) return 'rushPlantDays is 1 to 10 production days';
    if (p.drawerFloats != null && !(typeof p.drawerFloats === 'object' && !Array.isArray(p.drawerFloats) && Object.keys(p.drawerFloats).length > 0 && Object.keys(p.drawerFloats).length <= 20 && Object.keys(p.drawerFloats).every(function (k) { return /^[A-Za-z0-9_-]{1,8}$/.test(k) && isInt(p.drawerFloats[k], 100, 200000) && p.drawerFloats[k] % 100 === 0; }))) return 'drawerFloats is what each counter\'s drawer starts with, in whole dollars (cents by store)';
    if (!optBool(p.cashRound)) return 'cashRound is true (to the nickel) or false (to the cent)';
    if (p.reviewCreditCents != null && !(isInt(p.reviewCreditCents, 100, 200000) && p.reviewCreditCents % 100 === 0)) return 'reviewCreditCents is whole dollars, in cents';
    if (p.holidays != null) { const hNo = holidaysError(p.holidays); if (hNo) return hNo; }
    if (p.payRules != null) { const rNo = payRulesError(p.payRules); if (rNo) return rNo; }
    if (p.textWords != null) { const tNo = textwords.setWhy(p.textWords); if (tNo) return tNo; }
    if (p.vacPaid != null && !(typeof p.vacPaid === 'object' && !Array.isArray(p.vacPaid) && Object.keys(p.vacPaid).length > 0 && Object.keys(p.vacPaid).length <= 60 && Object.keys(p.vacPaid).every(function (y) { return /^20[0-9]{2}$/.test(y) && typeof p.vacPaid[y] === 'boolean'; }))) return 'vacPaid is {"2027": true or false}: is vacation left in December paid out, from that year on';
    if (p.minWage != null && !(typeof p.minWage === 'object' && !Array.isArray(p.minWage) && isInt(p.minWage.cents, 1, 100000) && /^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(String(p.minWage.asOf)))) return 'minWage is {cents, asOf: "YYYY-MM"}';
    return srcErr(p); } });

const ITEM_KEYS = ['name', 'service', 'cat', 'cents', 'pieces', 'rack', 'warn', 'retired', 'station', 'askPrice'];
const UP_KEYS = ['name', 'level', 'basis', 'cents', 'percent', 'maxStack', 'press', 'follows', 'auto', 'creaseOnly', 'retired'];
/* @price @fold — only the named fields a record carries, nothing absent, so the fold keeps no stray field */
function pickKeys(p, keys) { const o = {}; keys.forEach(function (k) { if (p[k] != null) o[k] = p[k]; }); return o; }
/* @price @fold — a state's store table with no prototype again, as fold() has always kept it */
function nullProto(o) { if (Object.getPrototypeOf(o) !== null) Object.setPrototypeOf(o, null); return o; }
/* @store @timeclock @fold */
function stationsOf(m) {
  const out = Object.create(null); if (!m) return out;
  m.forEach(function (log, name) { const last = log[log.length - 1]; out[name] = { station: name, store: last.store, plant: last.plant, since: last.since, at: last.at, log: log.map(function (x) { return Object.assign({}, x); }) }; });
  return out;
}
/* @store @timeclock @fold */
function storeNamesOf(m) {
  const out = Object.create(null); if (!m) return out;
  m.forEach(function (log, id) { out[id] = log.map(function (x) { return { name: x.name, at: x.at }; }); });
  return out;
}
const INC = {
  /* @price @tax @settings @fold — an empty book */
  init: function () {
    return { items: new Map(), ups: new Map(), stores: Object.create(null), stations: new Map(),
      storeNames: new Map(),
      autoClose: null, lastAutoClose: null, prefLists: null, washFoldCents: null, splitSize: null, rackMode: null, hslFree: false, print: null, bibleVerse: null, sms: null, routes: null, acctHoldDays: null, billingDay: null, promiseDays: null, statementRun: null, routeRemindFor: null, uncollectedRunFor: null, reminderDays: null, storageDays: null, storagePct: null, taxFiled: null, taxFiledAs: null, cardFee: null, washFoldLoadCents: null, stainSeconds: null, rushDays: null, numbering: null, accountantEmail: null, payrollCc: null, taxEmail: null, autoBillMonth: null, supportUrl: null, asmVoice: null, holidays: null, plantDays: null, rushPlantDays: null, drawerFloats: null, cashRound: null, reviewCreditCents: null };
  },
  /* @price @tax @settings @fold — one fact */
  step: function (s, e) {
    const p = e.payload || {}, stores = nullProto(s.stores);
    if (e.type === 'pricebook.item.set') { const was = s.items.get(p.itemId); s.items.set(p.itemId, Object.assign({ itemId: p.itemId, order: was ? was.order : s.items.size }, pickKeys(p, ITEM_KEYS), { retired: !!p.retired })); return; }
    if (e.type === 'pricebook.upcharge.set') { const was = s.ups.get(p.upId); s.ups.set(p.upId, Object.assign({ upId: p.upId, order: was ? was.order : s.ups.size }, pickKeys(p, UP_KEYS), { retired: !!p.retired, auto: !!p.auto, creaseOnly: !!p.creaseOnly })); return; }
    if (e.type === 'pricebook.store.set') { const nl = s.storeNames || (s.storeNames = new Map()), was = nl.get(String(p.storeId)) || []; if (!was.length || was[was.length - 1].name !== p.name) { was.push({ name: p.name, at: e.hlc && Number.isFinite(e.hlc.t) ? e.hlc.t : (e.at || null) }); nl.set(String(p.storeId), was); }
      stores[String(p.storeId)] = { storeId: String(p.storeId), name: p.name, taxRate: p.taxRate }; if (p.zip != null) stores[String(p.storeId)].zip = p.zip; if (p.addr != null) stores[String(p.storeId)].addr = p.addr; if (p.parentStore != null) stores[String(p.storeId)].parentStore = String(p.parentStore); if (p.hours != null) stores[String(p.storeId)].hours = JSON.parse(JSON.stringify(p.hours));
      if (p.phone != null) stores[String(p.storeId)].phone = p.phone; if (p.closed != null) stores[String(p.storeId)].closed = p.closed.slice(); if (p.retired) stores[String(p.storeId)].retired = true; return; }
    if (e.type === 'pricebook.settings.set') { if (p.prefLists != null) s.prefLists = Object.assign({}, s.prefLists || {}, JSON.parse(JSON.stringify(p.prefLists))); if (p.washFoldCents != null) s.washFoldCents = p.washFoldCents; if (p.autoClose != null) s.autoClose = { on: !!p.autoClose.on, time: String(p.autoClose.time) }; if (p.lastAutoClose != null) s.lastAutoClose = String(p.lastAutoClose); if (p.promiseDays != null) s.promiseDays = p.promiseDays; if (p.routeRemindFor != null) s.routeRemindFor = p.routeRemindFor; if (p.uncollectedRunFor != null) s.uncollectedRunFor = p.uncollectedRunFor; if (p.statementRun != null) s.statementRun = JSON.parse(JSON.stringify(p.statementRun)); if (p.splitSize != null) s.splitSize = p.splitSize; if (p.rackMode != null) s.rackMode = p.rackMode; if (p.hslFree != null) s.hslFree = p.hslFree; if (p.print != null) s.print = JSON.parse(JSON.stringify(p.print)); if (p.bibleVerse != null) s.bibleVerse = p.bibleVerse; if (p.sms != null) s.sms = JSON.parse(JSON.stringify(p.sms)); if (p.routes != null) s.routes = p.routes.slice(); if (p.acctHoldDays != null) s.acctHoldDays = p.acctHoldDays; if (p.billingDay != null) s.billingDay = p.billingDay; if (p.reminderDays != null) s.reminderDays = p.reminderDays.slice(); if (p.storageDays != null) s.storageDays = p.storageDays.slice(); if (p.storagePct != null) s.storagePct = p.storagePct; if (p.taxFiled != null) s.taxFiled = JSON.parse(JSON.stringify(p.taxFiled)); if (p.taxFiledAs != null) { const k = JSON.parse(JSON.stringify(p.taxFiledAs)), h = s.taxFiledAs || { months: {}, now: {} }; s.taxFiledAs = { months: Object.assign({}, k.months || {}, h.months), now: k.now || h.now }; }     if (p.autoBillMonth != null) s.autoBillMonth = String(p.autoBillMonth); if (p.cardFee != null) s.cardFee = { enabled: p.cardFee.enabled, pct: p.cardFee.pct, label: p.cardFee.label }; if (p.washFoldLoadCents != null) s.washFoldLoadCents = p.washFoldLoadCents; if (p.stainSeconds != null) s.stainSeconds = p.stainSeconds; if (p.rushDays != null) s.rushDays = p.rushDays; if (p.numbering != null) s.numbering = p.numbering; if (p.accountantEmail != null) s.accountantEmail = p.accountantEmail; if (p.payrollCc != null) s.payrollCc = p.payrollCc; if (p.taxEmail != null) s.taxEmail = p.taxEmail; if (p.supportUrl != null) s.supportUrl = p.supportUrl; }
    if (e.type === 'pricebook.settings.set' && p.asmVoice != null) s.asmVoice = p.asmVoice;
    if (e.type === 'pricebook.settings.set') { if (p.plantDays != null) s.plantDays = p.plantDays.slice(); if (p.rushPlantDays != null) s.rushPlantDays = p.rushPlantDays; if (p.drawerFloats != null) s.drawerFloats = Object.assign({}, s.drawerFloats || {}, p.drawerFloats); if (p.cashRound != null) s.cashRound = p.cashRound; if (p.reviewCreditCents != null) s.reviewCreditCents = p.reviewCreditCents; }
    if (e.type === 'pricebook.settings.set' && p.holidays != null) s.holidays = JSON.parse(JSON.stringify(p.holidays));
    if (e.type === 'pricebook.settings.set' && p.payRules != null) s.payRules = JSON.parse(JSON.stringify(p.payRules));
    if (e.type === 'pricebook.settings.set') { if (p.textWords != null) s.textWords = textwords.merge(s.textWords, p.textWords); if (p.vacPaid != null) s.vacPaid = Object.assign({}, s.vacPaid || {}, p.vacPaid); if (p.minWage != null) s.minWage = { cents: p.minWage.cents, asOf: String(p.minWage.asOf) }; }
    if (e.type === 'pricebook.station.set') { const st = s.stations || (s.stations = new Map()), log = st.get(p.station) || []; log.push({ store: p.store == null ? null : String(p.store), plant: !!p.plant, since: p.since || null, at: e.at || null }); st.set(p.station, log); }
  },
  /* @price @tax @settings @fold — the book as fold() has always answered it */
  view: function (s) {
    const byOrder = function (a, b) { return a.order - b.order; };
    return { items: Array.from(s.items.values()).sort(byOrder), upcharges: Array.from(s.ups.values()).sort(byOrder), stores: nullProto(s.stores), stations: stationsOf(s.stations), storeNames: storeNamesOf(s.storeNames), prefLists: s.prefLists, washFoldCents: s.washFoldCents, autoClose: s.autoClose, lastAutoClose: s.lastAutoClose, splitSize: s.splitSize, rackMode: s.rackMode, hslFree: s.hslFree, print: s.print, bibleVerse: s.bibleVerse, sms: s.sms, routes: s.routes, promiseDays: s.promiseDays, statementRun: s.statementRun, routeRemindFor: s.routeRemindFor, uncollectedRunFor: s.uncollectedRunFor, acctHoldDays: s.acctHoldDays, billingDay: s.billingDay, reminderDays: s.reminderDays, storageDays: s.storageDays, storagePct: s.storagePct, taxFiled: s.taxFiled, taxFiledAs: s.taxFiledAs, cardFee: s.cardFee, washFoldLoadCents: s.washFoldLoadCents, stainSeconds: s.stainSeconds, rushDays: s.rushDays, numbering: s.numbering, accountantEmail: s.accountantEmail, payrollCc: s.payrollCc, taxEmail: s.taxEmail, autoBillMonth: s.autoBillMonth, supportUrl: s.supportUrl, asmVoice: s.asmVoice, holidays: s.holidays || null, plantDays: s.plantDays || null, rushPlantDays: s.rushPlantDays == null ? null : s.rushPlantDays, drawerFloats: s.drawerFloats || null, cashRound: s.cashRound == null ? null : s.cashRound, reviewCreditCents: s.reviewCreditCents == null ? null : s.reviewCreditCents, payRules: s.payRules || null  , textWords: s.textWords || null, vacPaid: s.vacPaid || null, minWage: s.minWage || null  , notes: [] };
  }
};
/* @price @tax @settings @fold — the book */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
/* @price — one price-book item by id, retired or not */
function item(book, id) { return ((book && book.items) || []).filter(function (x) { return x.itemId === id; })[0] || null; }
/* @tax */
function taxRateOf(book, storeId) { const s = book && book.stores && book.stores[String(storeId)]; return s ? s.taxRate : null; }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function () { return []; }, describe: function (d) { return { kind: 'pricebook-note', note: String((d && d.why) || 'a price book question') }; },
  doc: 'What things cost: items, upcharges, store tax, the wash & fold rate. Each record set whole, latest wins, retired never deleted; a piece keeps the price it was detailed at.' });

const SHOP_TZ = SHOP.TIMEZONE;
/* @store @clock — the minute of the day a moment sits at, on the shop's own clock */
function minuteOf(t) { const p = new Date(t).toLocaleString('en-US', { timeZone: SHOP_TZ, hour12: false, hour: '2-digit', minute: '2-digit' }).split(':'); return Number(p[0]) % 24 * 60 + Number(p[1]); }
/* @store @clock — which weekday a moment falls on at the shop, 0 = Sunday */
function shopWeekday(t) { return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Date(t).toLocaleDateString('en-US', { timeZone: SHOP_TZ, weekday: 'short' })); }
/* @store @clock — a day's {open, close} in minutes, or null when the store is shut that day */
function dayWindow(h, i) { const d = h && h[i]; if (!d) return null; const m = function (s) { const x = String(s).split(':'); return Number(x[0]) * 60 + Number(x[1]); }; return { open: m(d.open), close: m(d.close) }; }
/* @store @clock — a moment's date on the shop's own calendar, YYYY-MM-DD */
function shopDate(t) { return new Date(t).toLocaleDateString('en-CA', { timeZone: SHOP_TZ }); }
/* @store @clock @sms */
function closedDay(book, at) { return require('../core/promisedate').kit({ S: function () { return { stores: [], holidays: book && book.holidays }; } }).promiseClosedName(shopDate(at), null); }
/* @store @clock @sms — is this store open at that moment? Never on a day the whole shop is closed */
function storeOpenAt(book, storeId, at) {
  const s = book && book.stores && book.stores[String(storeId)]; if (!s || !s.hours) return true;
  if (closedDay(book, at)) return false;
  const w = dayWindow(s.hours, shopWeekday(at)); if (!w) return false;
  const m = minuteOf(at); return m >= w.open && m < w.close;
}
/* @store @clock @sms — when this store next opens at or after that moment */
function storeNextOpen(book, storeId, at) {
  const s = book && book.stores && book.stores[String(storeId)]; if (!s || !s.hours) return null;
  for (let k = 0; k < 60; k++) {
    const t = at + k * 86400000, w = dayWindow(s.hours, shopWeekday(t)); if (!w || closedDay(book, t)) continue;
    const m = minuteOf(t);
    if (k === 0 && m >= w.open && m < w.close) return at;
    if (k === 0 && m >= w.close) continue;
    return t + (w.open - m) * 60000;
  }
  return null;
}
module.exports = { fold: fold, item: item, taxRateOf: taxRateOf, hoursError: hoursError, holidaysError: holidaysError, storeOpenAt: storeOpenAt, storeNextOpen: storeNextOpen, closedDay: closedDay, AGG: AGG, ITEM_KEYS: ITEM_KEYS, UP_KEYS: UP_KEYS };
