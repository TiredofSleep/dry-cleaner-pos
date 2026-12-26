'use strict';
const ROLES = ['owner', 'manager', 'staff'];

const MAX_ABILITIES = 40;
/* @permission — one ability onto a set of lists */
function addOne(into, key, label, where) {
  key = String(key == null ? '' : key);
  if (!/^[a-z][A-Za-z0-9_]{0,31}$/.test(key)) throw new Error(where + ': "' + key + '" is not an ability key (a letter, then letters, digits or _)');
  if (key in {}) throw new Error(where + ': "' + key + '" is a name every object already has (can() would read it off any person)');
  if (into.ABILITY_KEYS.indexOf(key) >= 0) throw new Error(where + ': "' + key + '" is already an ability');
  if (typeof label !== 'string' || !label.trim()) throw new Error(where + ': "' + key + '" needs its words (what the Admin screen shows)');
  if (into.ABILITY_KEYS.length >= MAX_ABILITIES) throw new Error(where + ': "' + key + '" would be ability ' + (MAX_ABILITIES + 1) + ' — at most ' + MAX_ABILITIES + ' (a role\'s list holds no more)');
  into.ABILITIES.push([key, label]); into.ABILITY_KEYS.push(key);
}
/* @permission @employee — a business's list as this file holds it */
function abilitiesFrom(shop) {
  const at = 'core/abilities.js', out = { ABILITIES: [], ABILITY_KEYS: [], ROLE_PERMS: { owner: [], manager: [], staff: [] } }, rp = (shop && shop.ROLE_PERMS) || {};
  ((shop && shop.ABILITIES) || []).forEach(function (a, i) { if (!Array.isArray(a)) throw new Error(at + ': ABILITIES[' + i + '] is [key, words]'); addOne(out, a[0], a[1], at); });
  Object.keys(rp).forEach(function (r) { if (ROLES.indexOf(r) < 0) throw new Error(at + ': ROLE_PERMS names "' + r + '", which is not a role (' + ROLES.join(', ') + ')'); });
  ROLES.forEach(function (r) {
    (rp[r] || []).forEach(function (k) {
      if (out.ABILITY_KEYS.indexOf(k) < 0) throw new Error(at + ': ROLE_PERMS.' + r + ' names "' + k + '", which is not in its ABILITIES');
      if (out.ROLE_PERMS[r].indexOf(k) < 0) out.ROLE_PERMS[r].push(k);
    });
  });
  return out;
}
const START = abilitiesFrom(require('./abilities'));
const ABILITIES = START.ABILITIES, ABILITY_KEYS = START.ABILITY_KEYS, ROLE_PERMS = START.ROLE_PERMS;
/* @permission @employee @owner — a module's new ability */
function addAbility(key, label, roles) {
  (roles || []).forEach(function (r) { if (ROLES.indexOf(r) < 0) throw new Error('staff.addAbility: "' + r + '" is not a role (' + ROLES.join(', ') + ')'); });
  addOne(START, key, label, 'staff.addAbility');
  ['owner'].concat(roles || []).forEach(function (r) { if (ROLE_PERMS[r].indexOf(key) < 0) ROLE_PERMS[r].push(key); });
}

/* @permission @employee */
function rolePerms(roles, role) { return (roles && roles[role]) || ROLE_PERMS[role] || []; }
/* @permission @employee @owner */
function can(emp, a, roles) {
  const r = emp ? emp.role : null; if (!r) return false; if (r === 'owner') return true;
  if (emp.perms && emp.perms[a] !== undefined) return !!emp.perms[a];
  return rolePerms(roles, r).indexOf(a) >= 0;
}
/* @permission @owner */
function isOwner(emp) { return !!emp && emp.role === 'owner'; }

const PIN_ITER = 20000;
const PIN_ITER_NOW = 100000;
const PIN_ITER_MAX = 1000000;
/* @employee @permission */
function pinIter(rec) { const n = rec && rec.iter; return (Number.isInteger(n) && n >= PIN_ITER && n <= PIN_ITER_MAX) ? n : PIN_ITER; }
/* @employee @permission */
function pinStale(rec) { return !!(rec && rec.salt && rec.hash) && pinIter(rec) < PIN_ITER_NOW; }
/* @employee @input — a PIN as typed, trimmed */
function pinText(pin) { return String(pin == null ? '' : pin).trim(); }
/* @employee @permission */
function pinValid(pin) { return /^[0-9]{4,}$/.test(pin); }
/* @employee — hex text to bytes */
function hexBytes(h) { const b = new Uint8Array(h.length / 2); for (let i = 0; i < b.length; i++) b[i] = parseInt(h.substr(i * 2, 2), 16); return b; }
/* @employee — bytes to hex text */
function toHex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
/* @employee @permission — a PIN's hash at the record's own cost */
function pinHashSync(pin, salt, iter) { return require('crypto').pbkdf2Sync(String(pin == null ? '' : pin), Buffer.from(salt, 'hex'), iter || PIN_ITER, 32, 'sha256').toString('hex'); }
/* @employee @permission — the same hash on a tablet */
async function pinHash(pin, salt, iter) {
  const sub = typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle;
  if (!sub) return pinHashSync(pin, salt, iter);
  const key = await sub.importKey('raw', new TextEncoder().encode(String(pin == null ? '' : pin)), 'PBKDF2', false, ['deriveBits']);
  return toHex(await sub.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: hexBytes(salt), iterations: iter || PIN_ITER }, key, 256));
}
/* @employee @permission — 16 random bytes for a new PIN record's salt */
function newSalt() {
  const b = new Uint8Array(16);
  if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.getRandomValues) globalThis.crypto.getRandomValues(b);
  else { const r = require('crypto').randomBytes(16); for (let i = 0; i < 16; i++) b[i] = r[i]; }
  return toHex(b);
}
/* @employee @permission — a new PIN record {salt, hash, iter} at today's cost */
async function pinRecord(pin, salt) { salt = salt || newSalt(); return { salt: salt, hash: await pinHash(pin, salt, PIN_ITER_NOW), iter: PIN_ITER_NOW }; }
/* @employee @permission — the same record, in Node */
function pinRecordSync(pin, salt) { salt = salt || newSalt(); return { salt: salt, hash: pinHashSync(pin, salt, PIN_ITER_NOW), iter: PIN_ITER_NOW }; }
/* @employee @permission — does this person have a PIN on file */
function hasPin(e) { return !!(e && e.pin && e.pin.salt && e.pin.hash); }
/* @employee @permission — who a typed PIN may belong to */
function pinCandidates(employees, opts) { opts = opts || {}; return (employees || []).filter(function (x) { return hasPin(x) && x.active !== false && (!opts.ownerOnly || x.role === 'owner'); }); }
/* @employee @permission */
async function empByPin(pin, employees, opts) {
  pin = pinText(pin); if (!pin) return null;
  const list = pinCandidates(employees, opts);
  const got = await Promise.all(list.map(function (x) { return pinHash(pin, x.pin.salt, pinIter(x.pin)); }));
  for (let i = 0; i < list.length; i++) if (got[i] === list[i].pin.hash) return list[i];
  return null;
}
/* @employee @permission — the same, in Node */
function empByPinSync(pin, employees, opts, hashFn) {
  pin = pinText(pin); if (!pin) return null; hashFn = hashFn || pinHashSync;
  const list = pinCandidates(employees, opts);
  for (let i = 0; i < list.length; i++) if (hashFn(pin, list[i].pin.salt, pinIter(list[i].pin)) === list[i].pin.hash) return list[i];
  return null;
}
/* @employee @permission */
async function pinTaken(pin, employees, exceptId) {
  pin = pinText(pin);
  const list = (employees || []).filter(function (x) { return hasPin(x) && x.id !== exceptId; });
  for (let i = 0; i < list.length; i++) if (await pinHash(pin, list[i].pin.salt, pinIter(list[i].pin)) === list[i].pin.hash) return list[i];
  return null;
}

const PIN_GUARD = { FREE: 5, LOCK_MS: 30000, MAX_MS: 15 * 60000, QUIET_MS: 15 * 60000 };
/* @permission @employee */
function pinLockLeft(g, now) { return (g && g.until > now) ? g.until - now : 0; }
/* @permission @employee */
function pinGuardWrong(g, now) {
  const n = ((g && g.at && now - g.at < PIN_GUARD.QUIET_MS) ? (Number(g.n) || 0) : 0) + 1;
  const lockMs = n >= PIN_GUARD.FREE ? Math.min(PIN_GUARD.MAX_MS, PIN_GUARD.LOCK_MS * Math.pow(2, n - PIN_GUARD.FREE)) : 0;
  return { n: n, at: now, until: lockMs ? now + lockMs : 0, lockMs: lockMs };
}

/* @employee @permission @owner */
function employeeSaveCheck(employees, id, change, pinTakenBy) {
  const name = String(change.name || '').trim();
  if (!name) return 'Enter a name';
  if (change.pin != null && !pinValid(pinText(change.pin))) return 'PIN must be at least 4 digits';
  if (change.pin != null && pinTakenBy) return 'That PIN is already used by someone else';
  const e = id ? (employees || []).filter(function (x) { return x.id === id; })[0] : null;
  if (e && e.role === 'owner') {
    const others = (employees || []).filter(function (x) { return x.id !== id && x.role === 'owner' && x.active !== false; }).length;
    if (others === 0 && (change.role !== 'owner' || change.active === false)) return 'You can\'t remove the last active owner';
  }
  return null;
}

/* @permission @hub @employee — THE PIN DOUBLE CHECK */
const PIN_CHECKED = ['employee.set', 'staff.roles', 'credit.issued', 'credit.removed', 'clock.manual', 'clock.edit', 'clock.void',
  'order.refundDecided', 'payment.refunded', 'payment.voided', 'charge.adjusted'];
PIN_CHECKED.push('timefix.decided');
PIN_CHECKED.push('pricebook.station.set', 'punch.store');
PIN_CHECKED.push('card.removed');
PIN_CHECKED.push('support.opened', 'support.replied', 'support.resolved', 'support.printed');
PIN_CHECKED.push('charge.voided', 'deposit.forgiven', 'money.merged', 'customer.retired', 'order.voided', 'order.voidDecided', 'order.discountDecided', 'credit.declined',
  'pricebook.store.set', 'pricebook.item.set', 'pricebook.upcharge.set', 'clock.autoclose');
const SAVED_ADDRESS_KEYS = ['accountantEmail', 'taxEmail', 'payrollCc'];
/* @permission @settings @email */
function setsSavedAddress(p) { return !!p && typeof p === 'object' && SAVED_ADDRESS_KEYS.some(function (k) { return p[k] != null; }); }
const SETTINGS_RIGHTS = { splitSize: 'settings', washFoldCents: 'settings', acctHoldDays: 'settings', rackMode: 'settings', promiseDays: 'settings', billingDay: 'settings',
  storagePct: 'settings', washFoldLoadCents: 'settings', stainSeconds: 'settings', rushDays: 'settings', reminderDays: 'settings', storageDays: 'settings', autoClose: 'settings',
  holidays: 'settings', prefLists: 'settings', sms: 'settings', cardFee: 'settings', supportUrl: 'settings', print: 'settings', bibleVerse: 'settings', hslFree: 'prices',
  plantDays: 'settings', rushPlantDays: 'settings', drawerFloats: 'settings', cashRound: 'settings', reviewCreditCents: 'settings',
  textWords: 'settings'  , vacPaid: 'owner', minWage: 'owner',
  payRules: 'owner'  , numbering: 'owner', autoBillMonth: 'owner', taxFiled: 'owner', taxFiledAs: 'owner', routeRemindFor: 'owner', uncollectedRunFor: 'owner', statementRun: 'reports|customers', routes: '' };
const SETTINGS_PINLESS = ['statementRun', 'routes'];
/* @permission @settings @hub */
function settingsRuled(p) { return (!!p && typeof p === 'object') ? Object.keys(SETTINGS_RIGHTS).filter(function (k) { return p[k] != null; }).map(function (k) { return { key: k, right: SETTINGS_RIGHTS[k] }; }) : []; }
/* @permission @settings @hub */
function settingsPinChecked(p) { return settingsRuled(p).some(function (r) { return SETTINGS_PINLESS.indexOf(r.key) < 0; }); }
/* @permission @order @customer */
function setsTicketCustomer(p) { return !!p && typeof p === 'object' && !!p.set && typeof p.set === 'object' && Object.prototype.hasOwnProperty.call(p.set, 'custId'); }
/* @permission @customer @sms */
function saysTakesTexts(p) { return !!p && typeof p === 'object' && !!p.set && typeof p.set === 'object' && Object.prototype.hasOwnProperty.call(p.set, 'textsOk'); }
/* @permission @hub @employee — the PIN double check's one question, asked by the hub */
function pinChecked(type, payload) { return PIN_CHECKED.indexOf(type) >= 0 || (type === 'pricebook.settings.set' && (setsSavedAddress(payload) || settingsPinChecked(payload))) || (type === 'order.set' && setsTicketCustomer(payload)) || (type === 'customer.edited' && saysTakesTexts(payload)); }

module.exports = {
  PIN_CHECKED: PIN_CHECKED, SAVED_ADDRESS_KEYS: SAVED_ADDRESS_KEYS, setsSavedAddress: setsSavedAddress, pinChecked: pinChecked,
  SETTINGS_RIGHTS: SETTINGS_RIGHTS, settingsRuled: settingsRuled, settingsPinChecked: settingsPinChecked,
  setsTicketCustomer: setsTicketCustomer,
  saysTakesTexts: saysTakesTexts,
  ROLE_PERMS: ROLE_PERMS, ABILITIES: ABILITIES, ABILITY_KEYS: ABILITY_KEYS, ROLES: ROLES, addAbility: addAbility, abilitiesFrom: abilitiesFrom, PIN_ITER: PIN_ITER,
  PIN_ITER_NOW: PIN_ITER_NOW, PIN_ITER_MAX: PIN_ITER_MAX, pinIter: pinIter, pinStale: pinStale, PIN_GUARD: PIN_GUARD, pinLockLeft: pinLockLeft, pinGuardWrong: pinGuardWrong,
  rolePerms: rolePerms, can: can, isOwner: isOwner,
  pinText: pinText, pinValid: pinValid, pinHash: pinHash, pinHashSync: pinHashSync, newSalt: newSalt, pinRecord: pinRecord, pinRecordSync: pinRecordSync, hasPin: hasPin,
  empByPin: empByPin, empByPinSync: empByPinSync, pinTaken: pinTaken, employeeSaveCheck: employeeSaveCheck
};
