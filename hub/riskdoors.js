'use strict';
const SHOP = require('../core/shop');
const rules = require('../core/staff');
const authority = require('./authority');
const TEXTS_PER_HOUR = 300, REFUND_CENTS_PER_DAY = 30000;
const TEXT_CAP_PER_HOUR = 300;
const EMAIL_CAP_PER_HOUR = 200;

const DOORS = {
  refund: { what: 'refund card money', need: 'The owner\'s PIN', none: 'Nothing was sent to the card.' },
  void: { what: 'void a card charge', need: 'The owner\'s PIN', none: 'Nothing was sent to the card.' },
  broadcast: { what: 'send a group text', need: 'A manager\'s PIN', right: 'customers', none: 'No texts were sent.' },
  'setup-code': { what: 'set up a new device', need: 'A manager\'s PIN', right: 'admin', none: 'No code was made.' },
  'card-erase': { what: 'remove a saved card', need: 'A manager\'s PIN', right: 'admin', none: 'The card is still on file.' },
  'card-settle': { what: 'settle a card charge CardPointe could not confirm', need: 'The owner\'s or a manager\'s PIN', none: 'Nothing was changed.' },
  'text-new': { what: 'text a number that is not on file', need: 'An employee\'s PIN', anyone: true, quiet: true, none: 'No text was sent.' },
  'text-many': { what: 'send more than ' + TEXT_CAP_PER_HOUR + ' texts in an hour from one tablet', need: 'A manager\'s PIN', right: 'customers', none: 'No text was sent.' },
  'email-new': { what: 'e-mail an address that is not on file', need: 'An employee\'s PIN', anyone: true, quiet: true, none: 'Nothing was e-mailed.' },
  'email-many': { what: 'e-mail more than ' + EMAIL_CAP_PER_HOUR + ' addresses in an hour from one tablet', need: 'A manager\'s PIN', right: 'customers', none: 'Nothing was e-mailed.' },
  'hub-restart': { what: 'restart the hub', need: 'A manager\'s PIN', right: 'admin', quiet: true, none: 'The hub was not restarted.' },
  'device-off': { what: 'cut off a tablet', need: 'A manager\'s PIN', right: 'admin', quiet: true, none: 'That tablet still works.' },
  'switch': { what: 'stop or start texts, e-mail, cards or the automatic work', need: 'The owner\'s PIN', owner: true, quiet: true, none: 'Nothing was changed.' },
  'customers-in': { what: 'bring in customers from a file', need: 'The owner\'s PIN', owner: true, quiet: true, none: 'No customer was changed.' },
  reload: { what: 'reload every tablet', need: 'A manager\'s PIN', right: 'admin', quiet: true, none: 'No tablet was reloaded.' },
  'qb-connect': { what: 'connect QuickBooks', need: 'The owner\'s PIN', quiet: true, none: 'The QuickBooks link was not changed.' }
};

/* @permission @card @owner */
function settler1056(who) { return !!who && (rules.isOwner(who) || who.role === 'manager'); }

const PLAIN = { 'no PIN grant from the hub': 'the PIN pass is not one the hub gave', 'a PIN grant the hub did not sign': 'the PIN pass is not one the hub gave',
  'a PIN grant from another tablet': 'that PIN was entered on another tablet', 'the PIN pass has ended': 'the PIN was entered too long ago' };

/* @permission @hub — the risky doors for one hub */
function doorsFor(o) {
  o = o || {};
  const now = o.now || Date.now, lim = o.limits || {};
  const textCap = Number(lim.textCap) > 0 ? Number(lim.textCap) : TEXT_CAP_PER_HOUR;
  const emailCap = Number(lim.emailCap) > 0 ? Number(lim.emailCap) : EMAIL_CAP_PER_HOUR;
  const textsMax = Number(lim.texts) > 0 ? Number(lim.texts) : TEXTS_PER_HOUR, refundMax = Number(lim.refundCents) > 0 ? Number(lim.refundCents) : REFUND_CENTS_PER_DAY;
  const tell = function (a) { if (o.notify) { try { o.notify(a); } catch (e) {} } };
  /* @log — the shop's day */
  const dayOf = function (t) { return new Date(t).toLocaleDateString('en-CA', { timeZone: SHOP.TIMEZONE }); };
  /* @permission @hub @audit — a refusal, told once per tablet and door on the owner's list */
  function no(door, station, words, why) {
    const d = DOORS[door];
    tell({ key: 'pin-door:' + String(station).slice(0, 64) + ':' + door, kind: 'pin-door', station: String(station).slice(0, 64),
      note: '🔒 Tablet ' + station + ' asked to ' + d.what + ' and the hub refused (' + String(why).slice(0, 160) + ') — nothing was done. An out-of-date page asks without a PIN until it reloads; if nobody at that tablet was doing this, revoke it (Admin → Devices).' });
    return { ok: false, refused: words };
  }
  const counterSent = new Map();
  /* @refund @permission @card — a counter's card refund against the owner's approval, beyond refundRule */
  function counterRefund(c, look) {
    const cents = Math.round(Number(c.cents) || 0), r = look(c.orderId);
    if (Array.isArray(c.refOrders) && c.refOrders.indexOf(c.orderId) < 0) return 'that card charge did not pay the order whose refund the owner approved';
    const mine = counterSent.get(c.orderId + '|' + (r.reqId || '')) || new Map(), key = String(c.key || '');
    let before = 0; mine.forEach(function (v, k) { if (!key || k !== key) before += v; });
    if (r.given + before + cents > r.cents) return 'more than the owner approved ($' + (r.cents / 100).toFixed(2) + ', and $' + ((r.given + before) / 100).toFixed(2) + ' already sent back)';
    return null;
  }
  /* @permission @hub @owner — may this tablet open this door with this PIN pass? {ok, who} */
  function check(door, grant, station, ctx) {
    const d = DOORS[door]; if (!d) return { ok: false, refused: 'no such door' };
    const staff = o.staff ? o.staff() : null;
    if (!staff || !staff.employees || !staff.employees.length) return { ok: true, who: null };
    if ((grant == null || typeof grant !== 'object') && d.quiet) return { ok: false, refused: d.need + ' is needed to ' + d.what + '. ' + d.none };
    if (grant == null || typeof grant !== 'object') return no(door, station, d.need + ' is needed to ' + d.what + '. If this tablet did not ask for a PIN, reload the page (it is out of date) and try again. ' + d.none, 'no PIN pass sent');
    const bad = o.grants && typeof o.grants.door === 'function' ? o.grants.door(grant, station, staff.byId ? (staff.byId.get(String(grant.emp)) || null) : null) : 'this hub checks no PINs';
    if (bad) return no(door, station, d.need + ' is needed to ' + d.what + ' — ' + (PLAIN[bad] || bad) + '. Enter the PIN again and retry. ' + d.none, bad);
    const who = staff.byId ? staff.byId.get(String(grant.emp)) : null;
    if (!who || who.active === false) return no(door, station, d.need + ' is needed to ' + d.what + ' — that PIN is not an active employee\'s. ' + d.none, 'not an active employee');
    let why = null; const c = ctx || {}, counter = door === 'refund' && !rules.isOwner(who), look = o.refunds ? o.refunds() : null;
    if (door === 'refund') { why = authority.refundRule({ orderId: c.orderId || undefined, cents: Math.round(Number(c.cents) || 0) }, who, staff, look); if (!why && counter) why = counterRefund(c, look); }
    else if (door === 'void') why = rules.isOwner(who) ? null : 'only the owner voids a card charge (' + who.name + ' is not the owner)';
    else if (door === 'qb-connect') why = rules.isOwner(who) ? null : 'only the owner connects QuickBooks (' + who.name + ' is not the owner)';
    else if (d.owner) why = rules.isOwner(who) ? null : 'only the owner may ' + d.what + ' (' + who.name + ' is not the owner)';
    else if (d.anyone) why = null;
    else if (door === 'card-settle') why = settler1056(who) ? null : 'only the owner or a manager settles a card charge CardPointe could not confirm (' + who.name + ' is neither)';
    else if (!rules.can(who, d.right, staff.rolePerms)) why = who.name + ' is not allowed to ' + d.what;
    if (why) return no(door, station, 'Not allowed: ' + why + '. ' + d.need + ' is needed to ' + d.what + '. ' + d.none, why);
    if (counter) { const k = c.orderId + '|' + (look(c.orderId).reqId || ''), mine = counterSent.get(k) || new Map(); mine.set(String(c.key || ('request ' + mine.size)), Math.round(Number(c.cents) || 0)); counterSent.set(k, mine); }
    return { ok: true, who: who };
  }
  const texts = new Map();
  /* @sms @audit @owner — texts a tablet asked the hub to send */
  function noteTexts(station, n) {
    n = Math.max(0, Math.round(Number(n) || 0)); if (!n) return;
    const t = now(), k = String(station), x = texts.get(k) || { at: [], toldAt: 0 }; texts.set(k, x);
    x.at.push([t, n]); while (x.at.length && t - x.at[0][0] > 3600000) x.at.shift();
    const sum = x.at.reduce(function (s, r) { return s + r[1]; }, 0);
    if (sum > textsMax && t - x.toldAt > 3600000) { x.toldAt = t;
      tell({ key: 'text-volume:' + k.slice(0, 64) + ':' + dayOf(t), kind: 'text-volume', station: k.slice(0, 64), note: '📣 Tablet ' + k + ' asked the hub to send ' + sum.toLocaleString('en-US') + ' texts in the last hour (more than ' + textsMax.toLocaleString('en-US') + '). A holiday group text does this; if nobody there sent one, revoke the tablet (Admin → Devices).' }); }
    return sum;
  }
  const singles = new Map();
  /* @sms @permission */
  function textsThisHour(station) {
    const t = now(), x = singles.get(String(station)); if (!x) return 0;
    while (x.length && t - x[0] > 3600000) x.shift(); return x.length;
  }
  /* @sms @audit @owner */
  function noteSingle(station) { const k = String(station), x = singles.get(k) || []; singles.set(k, x); x.push(now());
    if (textsThisHour(k) === textCap) tell({ key: 'text-volume:cap:' + k.slice(0, 64) + ':' + dayOf(now()), kind: 'text-volume', station: k.slice(0, 64), note: '📣 Tablet ' + k + ' sent ' + textCap.toLocaleString('en-US') + ' single texts in the last hour; more need a manager\'s PIN. If nobody there is texting customers, revoke it (Admin → Devices).' });
    return x.length; }
  const mails = new Map();
  /* @email @permission */
  function emailsThisHour(station) {
    const t = now(), x = mails.get(String(station)); if (!x) return 0;
    while (x.length && t - x[0].t > 3600000) x.shift();
    let sum = 0; for (let i = 0; i < x.length; i++) sum += x[i].n; return sum;
  }
  /* @email @audit @owner */
  function noteEmail(station, n) { const k = String(station), x = mails.get(k) || [], nE = Math.max(1, Math.floor(Number(n) || 1)), before = emailsThisHour(k); mails.set(k, x); x.push({ t: now(), n: nE });
    const after = before + nE;
    if (before < emailCap && emailCap <= after) tell({ key: 'email-volume:cap:' + k.slice(0, 64) + ':' + dayOf(now()), kind: 'email-volume', station: k.slice(0, 64), note: '📧 Tablet ' + k + ' e-mailed ' + after.toLocaleString('en-US') + ' addresses in the last hour (the cap is ' + emailCap.toLocaleString('en-US') + '); more need a manager\'s PIN. If nobody there is e-mailing statements or customers, revoke it (Admin → Devices).' });
    return after; }
  const refunds = new Map();
  /* @refund @card @audit @owner — card money a tablet asked to send back */
  function noteRefund(station, cents, key) {
    cents = Math.max(0, Math.round(Number(cents) || 0)); if (!cents) return 0;
    const t = now(), day = dayOf(t), k = String(station); let x = refunds.get(k);
    if (!x || x.day !== day) { x = { day: day, cents: 0, keys: new Set() }; refunds.set(k, x); }
    const rk = String(key || ''); if (rk) { if (x.keys.has(rk)) return x.cents; x.keys.add(rk); }
    x.cents += cents;
    if (x.cents > refundMax) tell({ key: 'refund-volume:' + k.slice(0, 64) + ':' + day, kind: 'refund-volume', station: k.slice(0, 64), note: '↩ Tablet ' + k + ' has asked for $' + (x.cents / 100).toFixed(2) + ' of card refunds and voids today (more than $' + (refundMax / 100).toFixed(2) + '). If that is not the owner\'s doing, revoke the tablet now (Admin → Devices) and check the card events.' });
    return x.cents;
  }
  return { check: check, noteTexts: noteTexts, noteRefund: noteRefund, textsThisHour: textsThisHour, noteSingle: noteSingle, emailsThisHour: emailsThisHour, noteEmail: noteEmail, DOORS: DOORS, TEXTS_PER_HOUR: textsMax, REFUND_CENTS_PER_DAY: refundMax, TEXT_CAP_PER_HOUR: textCap, EMAIL_CAP_PER_HOUR: emailCap };
}
/* @email @permission */
function emailAddrCount(p) {
  p = p || {}; if (p.toOwner) return 1;
  const list = function (v) { return [].concat(v == null ? [] : v).map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean); };
  return Math.max(1, list(p.to).length + list(p.cc).length);
}
module.exports = { emailAddrCount: emailAddrCount, doorsFor: doorsFor, DOORS: DOORS, TEXTS_PER_HOUR: TEXTS_PER_HOUR, REFUND_CENTS_PER_DAY: REFUND_CENTS_PER_DAY, TEXT_CAP_PER_HOUR: TEXT_CAP_PER_HOUR, EMAIL_CAP_PER_HOUR: EMAIL_CAP_PER_HOUR, settler1056: settler1056 };
