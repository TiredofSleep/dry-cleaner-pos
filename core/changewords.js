'use strict';
const SHOP = require('./shop'), STORES = require('./stores'), admin = require('./admin');
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const centsUsd = function (c) { return '$' + ((Number(c) || 0) / 100).toFixed(2); }, days = function (l) { return (l || []).length ? l.map(function (d) { return DAYS[d]; }).join(', ') : 'none'; }, list = function (l) { return (l || []).length ? l.join(', ') : 'none'; }, plain = function (v) { return v === '' || v == null ? 'none' : String(v); }, yes = function (v) { return v ? 'yes' : 'no'; };
const pc = function (r) { return Math.round((Number(r) || 0) * 1e6) / 1e4 + '%'; };
const RULES = {
  splitSize: ['Garments per bag', plain, 5], washFoldCents: ['Wash & fold per pound', centsUsd], acctHoldDays: ['Hold an account after (days)', plain, 0], promiseDays: ['Promise days', plain, 7], billingDay: ['Statement day', plain, 1],
  rackMode: ['Bags rack by', function (v) { return { last2: 'phone last-2', abc: 'last name', manual: 'manual' }[v] || plain(v); }, 'last2'], autoClose: ['The day\'s bags close at', function (v) { return (v && v.time) || 'none'; }, { time: '21:00' }],
  reminderDays: ['Reminder days', function (l) { return (l || []).length ? l.join(', ') : 'the standard ones'; }, []], storageDays: ['Storage-fee days', function (l) { return (l || []).length ? l.join(', ') : 'the standard ones'; }, []], storagePct: ['Storage fee', function (v) { return v + '%'; }, 10],
  washFoldLoadCents: ['Wash & fold, one load', centsUsd, 3000], stainSeconds: ['Free spotting seconds', plain, 60], taxEmail: ['Sales-tax report goes to', plain, ''], hslFree: ['Heat-seal tags are free', yes, false],
  vacPaid: ['Vacation left in December is paid out', function (v) { return Object.keys(v || {}).sort().map(function (y) { return 'from ' + y + ' ' + yes(v[y]); }).join(', ') || yes(SHOP.VACATION_PAID_OUT); }], minWage: ['Minimum wage on the rights page', function (v) { return v ? centsUsd(v.cents) + ' (' + v.asOf.slice(5) + '-' + v.asOf.slice(2, 4) + ')' : 'none'; }, SHOP.MIN_WAGE || null],
  plantDays: ['Production days', days, STORES.plantDays], rushPlantDays: ['A rush at the plant, production days', plain, 1], cashRound: ['Cash is taken to the', function (v) { return v ? 'nickel' : 'exact cent'; }, SHOP.CASH_ROUND], reviewCreditCents: ['Credit for a review', centsUsd, SHOP.REVIEW_CREDIT * 100]
};
const PREF = { starch: 'Starch options', pants: 'Pants options', spotting: 'Spotting options', colors: 'Detail colors', patterns: 'Detail patterns' };
const alike = function (a, b) { return JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b); };
/* @log — one thing changed */
const moved = function (what, was, now, say) { return what + ': ' + (was === undefined || say(was) === say(now) ? '' : say(was) + ' → ') + say(now); };
/* @log @price @store — a record saved whole against the one before it */
function fieldsMoved(F, was, now) { return F.filter(function (f) { return !alike(was[f[0]] == null ? f[3] : was[f[0]], now[f[0]] == null ? f[3] : now[f[0]]); }).map(function (f) { const a = was[f[0]] == null ? f[3] : was[f[0]], b = now[f[0]] == null ? f[3] : now[f[0]]; return moved(f[1], a === undefined ? '' : a, b === undefined ? '' : b, f[2] || plain); }); }
const ITEM = [['name', 'Name'], ['cents', 'Price', centsUsd, 0], ['service', 'Service'], ['cat', 'Category'], ['pieces', 'Pieces'], ['rack', 'Rack rule'], ['station', 'Pressing station'], ['askPrice', 'Priced at Detail', yes, false], ['warn', 'Note for the detailer']];
const UP = [['name', 'Name'], ['basis', 'Charge type'], ['cents', 'Amount', centsUsd, 0], ['percent', 'Percent', function (v) { return (v || 0) + '%'; }, 0], ['level', 'Applies to'], ['press', 'Press station', plain, 'any'], ['follows', 'Follows the garment', function (v) { return yes(v === 'follows'); }, 'onetime'], ['creaseOnly', 'Pants only', yes, false], ['auto', 'Automatic', yes, false], ['maxStack', 'Most times on one piece', plain, 4]];
/* @log @store @clock — a store's week, only the days that moved */
function hoursMoved(a, b) {
  const one = function (h, i) { const d = h && h[i]; return !h ? 'no hours' : d ? d.open + '-' + d.close : 'shut'; };
  if (!b) return ['Opening hours taken off'];
  return DAYS.filter(function (n, i) { return one(a, i) !== one(b, i); }).map(function (n) { const i = DAYS.indexOf(n); return n + (a ? ' ' + one(a, i) + ' →' : '') + ' ' + one(b, i); });
}
/* @log @audit — the words, kept in step with the facts as they are read */
function make() {
  const last = { item: Object.create(null), up: Object.create(null), store: Object.create(null), rules: Object.create(null), pref: Object.create(null), floats: Object.create(null), holidays: null };
  const storeSaid = function (id) { const s = last.store[String(id)]; return (s && s.name) || STORES.name(id) || 'store ' + id; };
  const whole = function (kind, id, p, F, name) { const was = last[kind][id]; last[kind][id] = p; if (!was) return name + ' · added' + (kind === 'item' ? ' · ' + centsUsd(p.cents) : '');
    const m = !!was.retired !== !!p.retired ? [p.retired ? 'retired' : 'brought back'] : []; return [name].concat(m, fieldsMoved(F, was, p)).join(' · ') + (m.length || fieldsMoved(F, was, p).length ? '' : ' · saved, nothing changed'); };
  return {
    item: function (p) { return whole('item', p.itemId, p, ITEM, String(p.name || p.itemId || '')); },
    up: function (p) { return whole('up', p.upId, p, UP, String(p.name || p.upId || '')); },
    store: function (p) {
      const id = String(p.storeId), was = last.store[id], name = String(p.name || id); last.store[id] = p; if (!was) return name + ' · added · sales tax ' + pc(p.taxRate);
      const m = []; if (!!was.retired !== !!p.retired) m.push(p.retired ? 'closed for good' : 'open again');
      const F = [['name', 'Name'], ['taxRate', 'Sales tax', pc], ['addr', 'Address'], ['zip', 'ZIP'], ['phone', 'Phone', plain, STORES.name(id) ? STORES.phone(id) : ''], ['parentStore', 'Tickets print at', function (v) { return v == null || v === '' ? 'its own printer' : storeSaid(v); }, STORES.isRoute(id, name) ? String(STORES.routeCounter) : ''],
        ['closed', 'No pickups promised on', days, STORES.closedOf(id, name)]];
      const str = function (x) { return Object.assign({}, x, x.parentStore != null ? { parentStore: String(x.parentStore) } : {}); };
      const all = m.concat(fieldsMoved(F, str(was), str(p)), alike(was.hours, p.hours) ? [] : hoursMoved(was.hours, p.hours)); return name + ' · ' + (all.join(' · ') || 'saved, nothing changed'); },
    settings: function (p) {
      const out = [];
      Object.keys(p).forEach(function (k) {
        if (k === 'src' || k === 'log') return;
        if (k === 'prefLists') { Object.keys(p.prefLists || {}).forEach(function (n) { const a = last.pref[n], b = p.prefLists[n] || [], word = PREF[n] || n; last.pref[n] = b; const plus = a ? b.filter(function (x) { return a.indexOf(x) < 0; }) : [], less = a ? a.filter(function (x) { return b.indexOf(x) < 0; }) : [];
          out.push(word + (!a ? ': ' + list(b) : plus.length || less.length ? ': ' + [plus.length ? 'added ' + plus.join(', ') : '', less.length ? 'took off ' + less.join(', ') : ''].filter(Boolean).join(' · ') : ': the same words in a new order')); }); return; }
        if (k === 'drawerFloats') { Object.keys(p.drawerFloats || {}).forEach(function (id) { const was = last.floats[id]; last.floats[id] = p.drawerFloats[id]; out.push(moved(storeSaid(id) + ' drawer starts with', was == null ? SHOP.DRAWER_FLOAT * 100 : was, p.drawerFloats[id], centsUsd)); }); return; }
        if (k === 'holidays') { const names = {}; Object.keys(last.store).forEach(function (id) { names[id] = last.store[id]; }); const rows = function (h) { return admin.holidayLines({ holidays: h || {}, stores: names }); }, a = rows(last.holidays), b = rows(p.holidays), has = function (l, r) { return l.some(function (x) { return x.text === r.text; }); }; last.holidays = p.holidays;
          const ch = b.filter(function (r) { return !has(a, r); }).map(function (r) { return 'added ' + r.text; }).concat(a.filter(function (r) { return !has(b, r); }).map(function (r) { return 'took off ' + r.text; })); out.push('Holiday schedule: ' + (ch.join(' · ') || 'the same')); return; }
        const R = RULES[k]; if (!R) { out.push(k); return; }
        const was = k in last.rules ? last.rules[k] : R[2]; last.rules[k] = p[k]; out.push(moved(R[0], was, p[k], R[1]));
      });
      return out.join(' · ');
    }
  };
}
module.exports = { make: make };
