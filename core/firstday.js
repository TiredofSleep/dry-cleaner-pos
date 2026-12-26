'use strict';
const SHOP = require('./shop'), STORES = require('./stores'), admin = require('./admin'), staff = require('./staff'), registry = require('./registry');
const MOST = 900;
const EXAMPLE = ['Shirt, Laundered Shirts, 3.50', 'Pants, Dry Clean, 8.95', '2-Piece Suit, Dry Clean, 17.90, 2'];

/* @price @fact — an item's id, from its words */
function lineId(service, name) {
  const words = (service + '-' + name).toLowerCase(), plain = words.replace(/[^a-z0-9]+/g, '-').slice(0, 50); let h = 0x811c9dc5;
  if (/^[a-z0-9 -]*$/.test(words) && words.length <= 50) return 'day1-' + plain;
  for (let i = 0; i < words.length; i++) h = Math.imul(h ^ words.charCodeAt(i), 0x01000193) >>> 0; return 'day1-' + plain.slice(0, 40) + '-' + h.toString(36);
}
/* @price @input — a typed price list, one item a line */
function priceLines(text) {
  const items = [], seen = {}, rows = String(text == null ? '' : text).split(/\r?\n/);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i].trim(); if (!row || row[0] === '#') continue;
    const f = row.split(/\t|,/).map(function (x) { return x.trim(); }), at = 'Price list, line ' + (i + 1) + ' (' + row.slice(0, 40) + '): ', price = (f[2] || '').replace(/^\$/, '');
    if (f.length < 3 || f.length > 4 || !f[0] || !f[1]) return { refused: at + 'write it as name, service, price — and no comma inside a name' };
    if (!/^\d{1,4}(\.\d{1,2})?$/.test(price)) return { refused: at + 'the price is not a price' };
    if (f[3] && !/^[1-9]$/.test(f[3])) return { refused: at + 'the pieces are 1 to 9' };
    const id = lineId(f[1], f[0]); if (seen[id]) return { refused: at + 'it is on the list twice' }; seen[id] = 1;
    const r = admin.savePrice({ name: f[0], service: f[1], price: price, pieces: f[3] || '1' }, null, id); if (r.refused) return { refused: at + r.refused };
    items.push(r.payload);
  }
  if (items.length > MOST) return { refused: 'The price list has ' + items.length + ' items and this form takes ' + MOST + '. Leave the rest out here and add them in Admin → Price book' };
  return { items: items };
}
/* @startup @store @tax @owner — the form checked */
function dayPlan(get) {
  const t = function (n) { return String(get(n) == null ? '' : get(n)).trim(); }, stores = [], first = SHOP.STORES;
  for (let i = 0; i < first.length; i++) {
    const s = first[i], from = s.routeOf || s.id, tax = t('tax' + from); if (!/^\d{1,2}(\.\d{1,4})?$/.test(tax)) return { refused: 'Type the sales tax for ' + STORES.name(from) + ' as a percent, like 8.25 (0 if you charge none)' };
    const r = admin.saveStore({ name: s.name, tax: tax, addr: t('addr' + from), zip: t('zip' + from) }, null, [{ storeId: s.id - 1 }]); if (r.refused) return r;
    if (s.routeOf) r.payload.parentStore = String(s.routeOf); stores.push(r.payload);
  }
  const list = priceLines(t('prices')); if (list.refused) return list;
  const change = admin.employeeChange({ name: t('name'), role: 'owner', pin: t('pin') }, null), bad = staff.employeeSaveCheck([], null, change, null); if (bad) return { refused: bad };
  if (t('pin') !== t('pin2')) return { refused: 'The two PINs are not the same — type them again' };
  return { pin: change.pin, name: change.name, items: list.items.length, facts: function (pinRec) {
    return stores.map(function (p) { return { type: 'pricebook.store.set', key: p.storeId, payload: p }; }).concat(list.items.map(function (p) { return { type: 'pricebook.item.set', key: p.itemId, payload: p }; }),
      [{ type: 'pricebook.settings.set', key: 'settings', payload: { numbering: 'v1', storagePct: 0, bibleVerse: false } },
      { type: 'employee.set', key: 'owner1', payload: { empId: 'owner1', set: admin.employeeSet(change, null, pinRec) } }]);
  } };
}
/* @startup @owner @permission — the hub's look at a first form before it writes any of it */
function notWhole(facts) {
  if (!Array.isArray(facts) || facts.length > MOST + SHOP.STORES.length + 2) return 'that is not a first-day form';
  const ids = SHOP.STORES.map(function (s) { return String(s.id); }), seen = {}, n = facts.length;
  for (let i = 0; i < n; i++) {
    const f = facts[i], p = f && f.payload; if (!p || typeof p !== 'object' || typeof f.type !== 'string' || typeof f.key !== 'string') return 'that is not a first-day form';
    const id = f.type + ' ' + f.key; if (seen[id]) return 'the form names ' + f.key + ' twice'; seen[id] = 1;
    const fits = f.type === 'pricebook.store.set' ? ids.indexOf(f.key) >= 0 && String(p.storeId) === f.key : f.type === 'pricebook.item.set' ? /^day1-/.test(f.key) && p.itemId === f.key
      : f.type === 'pricebook.settings.set' ? f.key === 'settings' && Object.keys(p).every(function (k) { return k === 'numbering' || k === 'storagePct' || k === 'bibleVerse'; })
        : f.type === 'employee.set' && f.key === 'owner1' && p.empId === 'owner1' && i === n - 1 && !!p.set && p.set.role === 'owner' && !!p.set.pin && p.set.active !== false && !!String(p.set.name || '').trim();
    if (!fits) return 'that is not a first-day form (' + f.type.slice(0, 40) + ')';
    const def = registry.typeDef(f.type), why = def ? def.validate(p) : 'an unknown record'; if (why) return why;
  }
  if (!seen['employee.set owner1'] || !seen['pricebook.settings.set settings'] || !ids.every(function (k) { return seen['pricebook.store.set ' + k]; })) return 'the form is not whole: it needs every store, the settings and the owner';
  return '';
}
/* @startup @screen — the one screen of an empty shop */
function pageHtml() {
  const amp = function (s) { return String(s).replace(/&/g, '&amp;'); }, box = function (label, name, more) { return '<label>' + label + '<input name="' + name + '" ' + (more || '') + '></label>'; };
  return '<div class="card setup-card"><h2>👋 Welcome — set up ' + amp(SHOP.NAME) + '</h2><p class="muted">This shop has nobody on file yet. Fill this in once, on one tablet. Everything here can be changed later in Admin.</p>' +
    '<form data-form="newshop"><h3>1. The owner</h3><div class="row">' + box('Your name', 'name', 'required autocomplete="off"') + box('A PIN (6 digits is best)', 'pin', 'type="password" inputmode="numeric" required autocomplete="off"') + box('The same PIN again', 'pin2', 'type="password" inputmode="numeric" required autocomplete="off"') + '</div>' +
    '<h3>2. Sales tax and address</h3>' + SHOP.STORES.filter(function (s) { return !s.routeOf; }).map(function (s) {
      return '<div class="row"><b style="min-width:120px">' + amp(s.name) + '</b>' + box('Sales tax %', 'tax' + s.id, 'inputmode="decimal" required placeholder="8.25" style="width:90px"') + box('Street address, city, state', 'addr' + s.id) + box('ZIP', 'zip' + s.id, 'style="width:90px"') + '</div>'; }).join('') +
    '<h3>3. Your price list</h3><p class="muted">One item on each line: <b>name, service, price</b>. Add a fourth number for a set of more than one piece. You can leave this empty and add items in Admin → Price book.</p>' +
    '<textarea name="prices" rows="10" style="width:100%" placeholder="' + EXAMPLE.join('&#10;') + '"></textarea>' +
    '<div class="row" style="margin-top:12px"><button class="go">Open the shop</button></div></form>' +
    '<p class="muted" style="margin-top:10px">Next, in Admin: your staff and their PINs, the printers, and opening hours. Texts, e-mails and automatic charges stay off until someone turns them on at the server.</p></div>';
}
module.exports = { priceLines: priceLines, dayPlan: dayPlan, notWhole: notWhole, pageHtml: pageHtml };
