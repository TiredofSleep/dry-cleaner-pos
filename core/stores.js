'use strict';
const TEXTS = ['NAME', 'FULL_NAME', 'SHORT', 'LEGAL_NAME', 'STATE', 'STATE_NAME', 'OWNER', 'OWNER_FULL', 'SITE', 'CUSTOMER_URL', 'HUB_URL', 'SERVER_AT', 'SERVER_SITE', 'NODE_CARE', 'SERVICE', 'CHANGE_KEY'];
/* @input — a detail that is written into pages, slips and texts */
function plain(v) { return typeof v === 'string' && v.trim() === v && v.length > 0 && v.length <= 120 && !/[<>"\\\r\n]/.test(v); }
/* @input @settings — is this a time zone this machine knows */
function zoneOk(z) { if (typeof z !== 'string' || !/^[A-Za-z]+(\/[A-Za-z0-9_+-]+)+$/.test(z)) return false; try { new Intl.DateTimeFormat('en-US', { timeZone: z }); return true; } catch (e) { return false; } }
/* @input @store — what is wrong with one store's row, or null */
function storeWrong(s, i, all) {
  const at = 'STORES row ' + (i + 1);
  if (!s || typeof s !== 'object') return at + ' is not a store';
  if (!Number.isInteger(s.id) || s.id < 1 || s.id > 99) return at + ': id is a whole number from 1 to 99';
  if (all.filter(function (x) { return x && x.id === s.id; }).length > 1) return at + ': two stores are number ' + s.id;
  if (!plain(s.name)) return at + ': name is missing, or has a character that is not allowed';
  if (!plain(s.phone) || s.phone.replace(/\D/g, '').length !== 10) return at + ' (' + s.name + '): phone is ten digits, like (555) 555-0100';
  if (!Array.isArray(s.closed) || s.closed.some(function (d) { return !Number.isInteger(d) || d < 0 || d > 6; }) || s.closed.length > 6) return at + ' (' + s.name + '): closed is a list of weekdays, 0 = Sunday to 6 = Saturday, and not all seven';
  if (s.routeOf != null && (s.plant || !all.some(function (x) { return x && x.id === s.routeOf && x.routeOf == null; }))) return at + ' (' + s.name + '): routeOf names the counter the route runs from';
  return null;
}
/* @input @settings — the first thing wrong with a shop's details, in words, or null */
function wrong(shop) {
  if (!shop || typeof shop !== 'object') return 'the file gives no details';
  for (let i = 0; i < TEXTS.length; i++) if (!plain(shop[TEXTS[i]])) return TEXTS[i] + ' is missing, or has a character that is not allowed (< > " or a backslash)';
  if (!/^[\x20-\x7e]+$/.test(shop.NAME)) return 'NAME is on every text: plain letters only';
  if (shop.LINE !== '' && !plain(shop.LINE)) return 'LINE is the words under the name on a slip, or \'\' for none';
  if (!/^[A-Z]{2}$/.test(shop.STATE)) return 'STATE is two capital letters';
  if (!zoneOk(shop.TIMEZONE)) return 'TIMEZONE is the shop\'s time zone by its full name, like America/Chicago or America/New_York';
  if (shop.LOGO !== '' && !/^[A-Za-z0-9._-]+\.(jpg|jpeg|png)$/.test(String(shop.LOGO))) return 'LOGO is a picture\'s file name in station/ (a .jpg or a .png), or \'\' to print the name in words';
  if (!Array.isArray(shop.VANS) || !shop.VANS.length || !shop.VANS.every(plain)) return 'VANS lists at least one van\'s name';
  if (shop.CARDS !== 'reader' && shop.CARDS !== 'own') return 'CARDS is \'reader\' (the hub\'s own card reader) or \'own\' (the shop\'s own card machine)';
  for (const k of ['OLD_SYSTEM', 'SWITCHED']) if (shop[k] !== '' && !plain(shop[k])) return k + ' is a few words, or \'\'';
  if (shop.ORDINARY != null && !(Array.isArray(shop.ORDINARY) && shop.ORDINARY.every(plain))) return 'ORDINARY lists words';
  if (shop.ACCOUNTANT_EMAIL !== '' && !(plain(shop.ACCOUNTANT_EMAIL) && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(shop.ACCOUNTANT_EMAIL))) return 'ACCOUNTANT_EMAIL is an e-mail address, or \'\' for none';
  for (const k of ['CUSTOMER_URL', 'HUB_URL']) if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(shop[k])) return k + ' starts with https:// and has no / at the end';
  if (shop.TAX_BY_TICKET_FROM !== '' && !/^\d{4}-\d\d-01$/.test(String(shop.TAX_BY_TICKET_FROM))) return 'TAX_BY_TICKET_FROM is the first day of a month (2026-12-01), or \'\'';
  if (shop.OLD_RACK_SINCE !== '' && !/^\d{4}-\d\d-\d\d$/.test(String(shop.OLD_RACK_SINCE))) return 'OLD_RACK_SINCE is a day (2026-01-31), or \'\'';
  if (!/^[A-Z]{2,4}$/.test(String(shop.CARD_PREFIX))) return 'CARD_PREFIX is two to four capital letters';
  for (const k of ['CASH_ROUND', 'VACATION_PAID_OUT', 'PUBLIC_BOOKS', 'ADDRESS_LOOKUP']) if (typeof shop[k] !== 'boolean') return k + ' is true or false';
  for (const k of ['DRAWER_FLOAT', 'REVIEW_CREDIT']) if (!Number.isInteger(shop[k]) || shop[k] < 1 || shop[k] > 2000) return k + ' is whole dollars, 1 to 2000';
  if (shop.HOLIDAY_PAY_OVER !== false && !(typeof shop.HOLIDAY_PAY_OVER === 'number' && shop.HOLIDAY_PAY_OVER >= 0)) return 'HOLIDAY_PAY_OVER is dollars an hour (0 for everyone), or false';
  const list = shop.STORES; if (!Array.isArray(list) || !list.length) return 'STORES lists at least one store';
  for (let i = 0; i < list.length; i++) { const w = storeWrong(list[i], i, list); if (w) return w; }
  if (list[0].id !== 1) return 'the first store is number 1';
  if (list.filter(function (s) { return s.plant; }).length !== 1) return 'exactly one store is the plant (plant: true)';
  if (list.filter(function (s) { return s.routeOf != null; }).length > 1) return 'one store at most is the delivery route (routeOf)';
  if (!shop.PRESS_DAY || ['plant', 'away'].some(function (k) { const w = shop.PRESS_DAY[k]; return !Array.isArray(w) || w.length !== 7 || w.some(function (d) { return !Number.isInteger(d) || d < 0 || d > 6; }); })) return 'PRESS_DAY gives seven weekdays for the plant and seven for the other counters (away)';
  if (!shop.RUSH_READY || [0, 1, 2, 3, 4, 5, 6].some(function (d) { const r = shop.RUSH_READY[d]; return !Number.isInteger(r) || r < 0 || r > 6; })) return 'RUSH_READY gives a weekday for each weekday, 0 to 6';
  if (shop.RUSH_BY !== '' && !plain(shop.RUSH_BY)) return 'RUSH_BY is an hour, like 4pm, or \'\' to name the day alone';
  if (shop.UNCLAIMED !== '' && !(plain(shop.UNCLAIMED) && /^[\x20-\x7e]+$/.test(shop.UNCLAIMED))) return 'UNCLAIMED is a sentence in plain letters (it goes in a text), or \'\'';
  if (!shop.ROUTE || !plain(shop.ROUTE.name) || !plain(shop.ROUTE.label)) return 'ROUTE needs its name and its label';
  if (!shop.RIGHTS || ['en', 'es'].some(function (l) { return typeof shop.RIGHTS[l] !== 'string'; })) return 'RIGHTS needs its en and es pages';
  if (/\{(?:wage|asof)\}/.test(shop.RIGHTS.en + shop.RIGHTS.es) && !(shop.MIN_WAGE && Number.isInteger(shop.MIN_WAGE.cents) && /^20\d\d-(?:0[1-9]|1[0-2])$/.test(String(shop.MIN_WAGE.asOf)))) return 'MIN_WAGE is {cents, asOf: \'2026-07\'}: the rights page names it';
  return null;
}
/* @store @route @settings — the answers for one shop's details */
function from(shop) {
  const bad = wrong(shop); if (bad) throw new Error('core/shop.js (the shop\'s own details): ' + bad);
  const list = shop.STORES, byId = Object.create(null); list.forEach(function (s) { byId[s.id] = s; });
  const plant = list.filter(function (s) { return s.plant; })[0], route = list.filter(function (s) { return s.routeOf != null; })[0] || null;
  const counters = list.filter(function (s) { return s.routeOf == null; }), counterIds = counters.map(function (s) { return s.id; });
  const routeCounter = route ? route.routeOf : plant.id;
  const nPlant = counters.some(function (s) { return /plant|assembl/i.test(s.name); }), two = counterIds.length;
  const plantWords = new RegExp('plant|' + plant.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const closedElse = Object.create(null); list.forEach(function (s) { if (!s.plant) closedElse[s.id] = Object.freeze(s.closed.slice()); });
  /* @store — a store's name as a tablet's own name may spell it */
  const wordsOf = function (name) { return new RegExp(name.trim().split(/\s+/).map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('\\s*'), 'i'); };
  return Object.freeze({
    list: list, plantId: plant.id, plantName: plant.name, counterIds: Object.freeze(counterIds), routeStoreId: route ? route.id : null, routeCounter: routeCounter,
    /* @store — a store's name as the shop's file gives it */
    name: function (id) { return byId[id] ? byId[id].name : ''; },
    /* @store @print — a store's phone line */
    phone: function (id) { return (byId[id] || route || plant).phone; },
    /* @store @print */
    phoneIn: function (stores, id) {
      const rows = Array.isArray(stores) ? stores : Object.keys(stores || {}).map(function (k) { return stores[k]; });
      const saved = function (n) { const s = rows.filter(function (x) { return x && Number(x.id != null ? x.id : x.storeId) === Number(n); })[0]; return (s && s.phone) || null; };
      return saved(id) || (byId[id] ? byId[id].phone : saved((route || plant).id) || (route || plant).phone);
    },
    /* @store @production — is this the store where cleaning happens */
    isPlant: function (id, name) { return Number(id) === plant.id || !!(!byId[id] && name && plantWords.test(name)); },
    /* @store @route — is this the delivery route, not a counter */
    isRoute: function (id, name) { const s = byId[Number(id)]; return s ? s.routeOf != null : /delivery|route/i.test(String(name || '')); },
    /* @store @rack — is this number a counter customers walk up to */
    isCounter: function (id) { return counterIds.indexOf(id) >= 0; },
    /* @store @bag @print — does this store's ticket print the Happy Bag to give back */
    bagBack: function (id) { const s = byId[Number(id)]; return !!(s && s.bagBack); },
    /* @store @drawer — the counter a store's cash and tickets are counted at */
    counterOf: function (id) { return counterIds.indexOf(Number(id)) >= 0 ? Number(id) : plant.id; },
    /* @store @route — the counter a store belongs to */
    familyOf: function (id) { return counterIds.indexOf(Number(id)) >= 0 ? Number(id) : routeCounter; },
    /* @store @clock — the weekdays the plant takes no pickups, and the other stores' by number */
    plantClosed: Object.freeze(plant.closed.slice()), closedById: Object.freeze(closedElse),
    /* @store @clock */
    closedOf: function (id, name) { return (Number(id) === plant.id || (!byId[id] && name && plantWords.test(name)) ? plant.closed : (closedElse[id] || [])).slice(); },
    /* @store @production — a counter that is not the plant */
    isAway: function (id) { return id !== plant.id && counterIds.indexOf(id) >= 0; },
    /* @store @station — which store a tablet's NAME says it is, in the order asked */
    stationRules: (function (rows, room) { return nPlant ? [{ re: /assembl/i, scope: 'all' }].concat(rows, room) : room.concat(rows); })(counters.filter(function (s) { return !s.plant; }).concat(plant).sort(function (a, b) { return b.name.length - a.name.length; }).map(function (s) { return { re: wordsOf(s.name), scope: s.id }; }), [{ re: /assembl|plant/i, scope: 'all' }]),
    /* @store @bag — where a counter's cleaned clothes go next */
    familyName: function (id) { const f = byId[counterIds.indexOf(Number(id)) >= 0 ? Number(id) : routeCounter]; return f ? f.name : ''; },
    /* @store @production @clock — the weekdays the plant cleans, in order */
    plantDays: Object.freeze(shop.PRESS_DAY.plant.filter(function (d, i, all) { return all.indexOf(d) === i; }).sort()),
    /* @store @render — 'Both' for two counters, 'All' for more, '' for one */
    allWord: two > 2 ? 'All' : two === 2 ? 'Both' : '',
    /* @export — the shop's short name as a file's name may hold it */
    slug: shop.SHORT.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'shop',
    /* @clock @render — the time zone in a word */
    get zone() { try { const p = new Intl.DateTimeFormat('en-US', { timeZone: shop.TIMEZONE, timeZoneName: 'longGeneric' }).formatToParts(new Date(0)).filter(function (x) { return x.type === 'timeZoneName'; })[0]; return p.value.replace(/ Time$/, ''); } catch (e) { return shop.TIMEZONE; } },
    /* @print @render — the shop's logo as a picture */
    logo: function (attrs, first, src) { return shop.LOGO ? '<img ' + (first || '') + 'src="' + (src || shop.LOGO) + '" ' + attrs + '>' : '<div ' + (first || '') + attrs.replace(/alt="[^"]*" ?/, '').replace(/style="/, 'style="display:inline-block;font:800 22px/1.2 Arial,sans-serif;text-align:center;') + '>' + shop.FULL_NAME.replace(/&/g, '&amp;') + '</div>'; },
    /* @store @print @sms — the shop's name with its article */
    aName: (/^[aeiou]/i.test(shop.NAME) ? 'an ' : 'a ') + shop.NAME,
    /* @store @print — the counters' names in one phrase */
    counterNames: function (joiner) { return counters.map(function (s) { return s.name; }).join(joiner == null ? ' and ' : joiner); }
  });
}
module.exports = Object.assign({ from: from, wrong: wrong }, from(require('./shop')));
