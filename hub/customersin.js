'use strict';
const C = require('../core/custimport');
/* @customer @hub @permission @owner — customers from another system's file, a batch at a time, whole or not at all; who is on file already is passed over */
function add(j, d, o) {
  const c = o.doors.check('customers-in', j.grant, d.station, {}); if (!c.ok) return { ok: false, pin: true, refused: c.refused };
  const book = o.hub.view('pricebook').stores || {}, why = C.notWhole(j.facts, Object.keys(book).filter(function (k) { return !book[k].retired; })); if (why) return { ok: false, refused: 'Nothing was saved from this batch: ' + why };
  const all = o.hub.view('customers').customers, who = C.known(all), taken = new Map(), on = new Map(all.map(function (x) { return [x.id, x]; }));
  const mine = function (id, x) { return [id.slice(0, C.LINE)].concat((x.lines || []).map(function (m) { return 'im-' + m; })); };   // every line of the file this customer came from
  const free = function (x) { return x.retired && !x.mergedInto && x.retiredReason === C.TAKEN; }; all.forEach(function (x) { if (/^im-/.test(x.id) && !free(x)) mine(x.id, x).forEach(function (m) { taken.set(m, 1); }); });
  const todo = j.facts.filter(function (f) { const x = on.get(f.key), back = f.type === 'customer.retired'; const from = mine(f.key, back && x ? x : f.payload); if (from.some(function (m) { return taken.has(m); }) || (back ? !(x && free(x)) : !!x)) return false;
    const ks = C.keys(back ? x : f.payload); if (ks.some(function (k) { return who.has(k); })) return false; ks.forEach(function (k) { who.set(k, 1); }); from.forEach(function (m) { taken.set(m, 1); }); return true; });
  const not = write(todo, c, o); if (not) return { ok: false, refused: not };
  if (todo.length) o.log('Customers brought in', todo.length + ' from a file', { by: c.who ? c.who.name : '', ws: d.station }); return { ok: true, added: todo.length, had: j.facts.length - todo.length };
}
/* @customer @hub @permission @owner — takes back who was brought in and never used: retired, which keeps the record, not erased */
function back(j, d, o) {
  const c = o.doors.check('customers-in', j.grant, d.station, {}); if (!c.ok) return { ok: false, pin: true, refused: c.refused };
  const ids = C.takeBack(o.hub.view('customers').customers, { forEach: function (fn) { o.hub.readings.each(0, null, fn); } }); let n = 0;
  for (; n < ids.length; n += C.BATCH) { const not = write(ids.slice(n, n + C.BATCH).map(function (id) { return { type: 'customer.retired', key: id, payload: { custId: id, reason: C.TAKEN } }; }), c, o); if (not) return { ok: false, refused: not + ' (' + n + ' were taken back before that)' }; }
  if (ids.length) o.log('Customers taken back', ids.length + ' that came from a file', { by: c.who ? c.who.name : '', ws: d.station }); return { ok: true, back: ids.length };
}
/* @customer @hub @storage — writes a batch under the owner's name, or says why not */
function write(list, c, o) {
  if (!list.length) return ''; const not = o.record(list.map(function (f) { return { type: f.type, key: f.key, payload: f.payload, actor: c.who ? c.who.id : undefined }; }));
  return !not ? '' : not === 'disk' ? 'Nothing was saved from this batch: the hub could not write to its disk. Look at the server, then try again.' : 'Nothing was saved from this batch: ' + not;
}
module.exports = { add: add, back: back };
