'use strict';
const registry = require('../core/registry');
const hlc = require('../core/hlc');
const incfold = require('../core/incfold');
const rules = require('../core/staff');

const AGG = 'staff';
const FIELDS = ['name', 'role', 'active', 'perms', 'pin', 'rate', 'dept', 'vacAnnual', 'vacUsed', 'lang', 'printSlip', 'mainStore', 'mainStoreSince', 'holUsed'];        
/* @employee @fact — a staff fact's required text */
function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); }
/* @employee @permission @fact — a person's own permissions */
function permsErr(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return 'perms is {ability: true|false}';
  const ks = Object.keys(p); for (let i = 0; i < ks.length; i++) { if (rules.ABILITY_KEYS.indexOf(ks[i]) < 0) return 'perms: "' + ks[i] + '" is not an ability'; if (typeof p[ks[i]] !== 'boolean') return 'perms: ' + ks[i] + ' is true or false'; }
  return null;
}
/* @employee @permission @fact — a PIN as the log keeps it */
function pinErr(p) {
  if (p === null) return null;
  const ks = (p && typeof p === 'object') ? Object.keys(p).sort().join(',') : '';
  if (ks !== 'hash,salt' && ks !== 'hash,iter,salt') return 'pin is {salt, hash} — never the PIN itself';
  if (!/^[0-9a-f]{32}$/.test(p.salt) || !/^[0-9a-f]{64}$/.test(p.hash)) return 'pin is a 16-byte salt and a SHA-256 hash, in hex';
  if ('iter' in p && !(Number.isInteger(p.iter) && p.iter >= rules.PIN_ITER && p.iter <= rules.PIN_ITER_MAX)) return 'pin.iter is the rounds it was hashed with, ' + rules.PIN_ITER + ' to ' + rules.PIN_ITER_MAX;
  return null;
}
/* @employee @payroll @fact */
function ratesErr(L, rate) {
  if (!Array.isArray(L) || !L.length || L.length > 100) return 'rates lists each rate and the day it starts';
  for (let i = 0; i < L.length; i++) { const x = L[i];
    if (!x || typeof x !== 'object' || Object.keys(x).sort().join() !== 'from,rate' || !(typeof x.rate === 'number' && x.rate >= 0 && x.rate <= 1000)) return 'rates: each is {rate: dollars an hour, from: the day it starts}';
    if (i === 0 ? x.from !== null : !(typeof x.from === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(x.from) && (L[i - 1].from === null || x.from > L[i - 1].from))) return 'rates: the first has no day, and each after it starts on a later day (YYYY-MM-DD)'; }
  return L[L.length - 1].rate === rate ? null : 'rates ends with the rate being set';
}
registry.registerType('employee.set', { creates: ['empId'], aggregate: AGG, tier: 'immediate',
  doc: 'An employee added or changed, field by field. payload {empId, set: {name?, role? (owner|manager|staff), active?, perms? {ability: bool}, pin? {salt, hash, iter?} | null}, rates?, why?, log?, src?}. A PIN is only ever a salted hash. rates: every rate by the day it starts, beside set.rate (the last of them).',
  validate: function (p) {
    if (!isStr(p.empId, 64) || p.empId === '__proto__') return 'empId names the employee';
    if (p.src != null && !isStr(p.src, 120)) return 'src is a short note';
    const s = p.set; if (!s || typeof s !== 'object' || Array.isArray(s)) return 'set lists what changed';
    const ks = Object.keys(s); if (!ks.length) return 'set lists what changed';
    for (let i = 0; i < ks.length; i++) if (FIELDS.indexOf(ks[i]) < 0) return 'set: "' + ks[i] + '" is not an employee field';
    if (s.name != null && !isStr(String(s.name).trim() ? s.name : '', 80)) return 'name is 1..80 characters';
    if (s.role != null && rules.ROLES.indexOf(s.role) < 0) return 'role is owner, manager or staff';
    if (s.active != null && typeof s.active !== 'boolean') return 'active is true or false';
    if (s.perms != null) { const b = permsErr(s.perms); if (b) return b; }
    if (s.rate != null && !(typeof s.rate === 'number' && s.rate >= 0 && s.rate <= 1000)) return 'rate is dollars an hour';
    if (s.dept != null && !(typeof s.dept === 'string' && s.dept.length <= 60)) return 'dept is a short name';
    if (s.vacAnnual != null && !(typeof s.vacAnnual === 'number' && s.vacAnnual >= 0 && s.vacAnnual <= 2000)) return 'vacAnnual is hours a year';
    if (s.vacUsed != null && !(typeof s.vacUsed === 'object' && !Array.isArray(s.vacUsed) && Object.keys(s.vacUsed).length <= 400 && Object.keys(s.vacUsed).every(function (k) { return /^[0-9]{10,15}$/.test(k) && typeof s.vacUsed[k] === 'number' && s.vacUsed[k] >= 0 && s.vacUsed[k] <= 1000; }))) return 'vacUsed is {pay period start (ms): hours}';
    if (s.holUsed != null && !(typeof s.holUsed === 'object' && !Array.isArray(s.holUsed) && Object.keys(s.holUsed).length <= 400 && Object.keys(s.holUsed).every(function (k) { return /^[0-9]{10,15}$/.test(k) && typeof s.holUsed[k] === 'number' && s.holUsed[k] >= 0 && s.holUsed[k] <= 400; }))) return 'holUsed is {pay period start (ms): holiday hours}';
    if (p.rates != null) { const b = ratesErr(p.rates, s.rate); if (b) return b; }
    if (p.why != null && !isStr(p.why, 200)) return 'why is a short reason';
    if (p.log != null && !(typeof p.log === 'object' && isStr(p.log.type, 60) && typeof p.log.detail === 'string' && p.log.detail.length <= 900)) return 'log is {type, detail}: the line for the Activity log';
    if (s.lang != null && !(typeof s.lang === 'string' && s.lang.length <= 5)) return 'lang is a language code';
    if (s.printSlip != null && typeof s.printSlip !== 'boolean') return 'printSlip is true or false';
    if (s.mainStore != null && !(typeof s.mainStore === 'string' && /^[A-Za-z0-9_-]{0,8}$/.test(s.mainStore))) return 'mainStore is a store number, or empty';
    if (s.mainStoreSince != null && !(typeof s.mainStoreSince === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s.mainStoreSince))) return 'mainStoreSince is a day, YYYY-MM-DD';
    if (p.refile != null && !(p.refile === true && 'mainStore' in s && s.mainStoreSince == null)) return 'refile is true, beside a main store with no since day: every past shift re-filed';
    if ('pin' in s) { const b = pinErr(s.pin); if (b) return b; }
    return null; } });
registry.registerType('staff.roles', { aggregate: AGG, tier: 'immediate',
  doc: 'What each role may do (the shop\'s own lists, over the older system\'s defaults), set whole. payload {rolePerms: {owner?, manager?, staff?: [ability]}, src?}.',
  validate: function (p) {
    const r = p.rolePerms; if (!r || typeof r !== 'object' || Array.isArray(r)) return 'rolePerms is {role: [abilities]}';
    const ks = Object.keys(r);
    for (let i = 0; i < ks.length; i++) {
      if (rules.ROLES.indexOf(ks[i]) < 0) return 'rolePerms: "' + ks[i] + '" is not a role';
      if (!Array.isArray(r[ks[i]]) || r[ks[i]].length > 40 || !r[ks[i]].every(function (a) { return rules.ABILITY_KEYS.indexOf(a) >= 0; })) return 'rolePerms.' + ks[i] + ' lists abilities';
    }
    if (p.src != null && !isStr(p.src, 120)) return 'src is a short note';
    if (p.log != null && !(typeof p.log === 'object' && isStr(p.log.type, 60) && isStr(p.log.detail, 300))) return 'log is {type, detail}: the line for the Activity log';
    return null; } });

registry.registerType('staff.refused', { aggregate: AGG, tier: 'immediate',
  doc: 'A gate said no: a PIN nobody has (or a disabled one), or a person without the right. payload {gate, why: pin|not-allowed, empId?}. Never the PIN typed.',
  validate: function (p) { if (!isStr(p.gate, 120)) return 'gate names what was asked for'; if (p.why !== 'pin' && p.why !== 'not-allowed') return 'why is pin or not-allowed'; if (p.empId != null && !isStr(p.empId, 64)) return 'empId names the person'; return null; } });
/* @audit @permission @log */
registry.registerType('staff.signedIn', { aggregate: AGG, tier: 'immediate',
  doc: 'Someone opened a screen with a good PIN. payload {gate: the screen, in its own words}; the actor is the person. Never the PIN typed.',
  validate: function (p) { if (!isStr(p.gate, 120)) return 'gate names the screen that was opened'; if (Object.keys(p).some(function (k) { return k !== 'gate'; })) return 'a sign-in carries only the screen'; return null; } });

const INC = {
  /* @employee @permission @fold — nobody on staff, the default role lists, no refusal yet */
  init: function () { return { byId: new Map(), employees: [], rolePerms: null, refused: [] }; },
  /* @employee @permission @fold — one fact */
  step: function (s, e) {
    const p = e.payload || {};
    if (e.type === 'staff.roles') { s.rolePerms = JSON.parse(JSON.stringify(p.rolePerms)); return; }
    if (e.type === 'staff.refused') { s.refused.push({ gate: p.gate, why: p.why, empId: p.empId || null, station: e.station, at: e.at }); return; }
    if (e.type !== 'employee.set') return;
    let x = s.byId.get(p.empId);
    if (!x) { x = { id: p.empId, name: '', role: 'staff', active: true, perms: {}, pin: null, rate: 0, dept: '', vacAnnual: 0, vacUsed: {}, lang: '', since: e.at }; s.byId.set(p.empId, x); s.employees.push(x); }
    const wasOff = x.active === false; if (p.set.active === false && !wasOff) x.offAt = e.at || null; else if (p.set.active === true) delete x.offAt;
    FIELDS.forEach(function (k) { if (k in p.set) x[k] = p.set[k] == null ? (k === 'pin' ? null : x[k]) : JSON.parse(JSON.stringify(p.set[k])); });
    if (p.set.rate != null) { if (p.rates) { if (p.rates.length > 1) x.rates = JSON.parse(JSON.stringify(p.rates)); else delete x.rates; } else if (x.rates) x.rates = x.rates.concat([{ rate: p.set.rate, from: null, at: e.at || null }]); }
    if ('mainStore' in p.set && p.set.mainStore != null) { x.mainStoreLog = (x.mainStoreLog || []).concat([{ store: p.set.mainStore, since: p.set.mainStoreSince || null, at: e.at || null }]); }
    if (wasOff && x.active !== false) x.reactivated = (x.reactivated || 0) + 1;
    x.changedAt = e.at;
  },
  /* @employee @permission @owner @fold — the people in the order first seen, the role lists, the refusals */
  view: function (s) {
    const employees = s.employees, notes = [];
    if (employees.length && !employees.some(function (x) { return x.role === 'owner' && x.active !== false; })) notes.push({ kind: 'no-owner', why: 'no active owner is left — nobody can approve a discount or a void' });
    return { employees: employees, byId: s.byId, rolePerms: s.rolePerms, refused: s.refused, notes: notes };
  }
};
/* @employee @permission @fold — each person field by field */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
/* @employee — one person by id from the staff fold, or null */
function emp(staff, id) { return (staff && staff.byId && staff.byId.get(id)) || null; }
const SEC_FIELDS = ['pin', 'active', 'role', 'perms'];
/* @employee @permission @fold — what a staff change will NOT decide, because a change dated later in the one order already does */
function outranked(facts, e) {
  const out = []; if (!e || !e.payload) return out;
  const newest = function (ok) { let w = null; (facts || []).forEach(function (f) { if (f && f.id !== e.id && f.payload && ok(f) && hlc.compareEvents(f, e) > 0 && (!w || hlc.compareEvents(f, w) > 0)) w = f; }); return w; };
  const same = function (a, b) { return sameText(a) === sameText(b); };
  if (e.type === 'staff.roles') { const w = newest(function (f) { return f.type === 'staff.roles'; }); if (w && !same(w.payload.rolePerms, e.payload.rolePerms)) out.push({ field: 'rolePerms', by: w }); return out; }
  const p = e.payload, s = p.set; if (e.type !== 'employee.set' || !s || typeof s !== 'object') return out;
  SEC_FIELDS.forEach(function (k) {
    if (!(k in s) || (s[k] == null && k !== 'pin')) return;
    const w = newest(function (f) { const fs = f.type === 'employee.set' && f.payload.empId === p.empId && f.payload.set; return !!fs && typeof fs === 'object' && (k in fs) && (fs[k] != null || k === 'pin'); });
    if (w && !same(w.payload.set[k], s[k])) out.push({ field: k, by: w });
  });
  return out;
}
/* @permission @employee @hub @watchdog */
function outrankedAlert(facts, e, staff) {
  const lost = outranked(facts, e).filter(function (l) { return l.by.station !== e.station; }); if (!lost.length) return null;
  const nm = function (id) { const w = id != null && staff && staff.byId ? staff.byId.get(String(id)) : null; return w ? w.name : (id != null ? String(id).slice(0, 64) : 'nobody named'); };
  const WORDS = { pin: 'PIN', active: 'on/off', role: 'role', perms: 'permissions', rolePerms: 'role lists' };
  const what = lost.map(function (l) { return WORDS[l.field] || l.field; }).join(', ');
  const whose = e.type === 'staff.roles' ? 'the shop\'s ' : nm(e.payload && e.payload.empId) + '\'s ';
  const madeAt = Number(e.hlc && e.hlc.t) || Number(e.at) || 0;
  const byTab = {}; lost.forEach(function (l) {
    const t = String(l.by.station), b = (byTab[t] = byTab[t] || { who: nm(l.by.actor), what: [], fast: false }), arrived = Number(l.by.hubAt) || 0;
    b.what.push(WORDS[l.field] || l.field);
    if (madeAt >= arrived || (Number(l.by.hlc && l.by.hlc.t) || 0) > arrived + 60000) b.fast = true;
  });
  const say = function (t) { return byTab[t].what.join(', ') + ' from tablet ' + t + ' (by ' + byTab[t].who + ')'; };
  const tabs = Object.keys(byTab), fast = tabs.filter(function (t) { return byTab[t].fast; }), late = tabs.filter(function (t) { return !byTab[t].fast; });
  const head = '⚠ ' + nm(e.actor) + '\'s change to ' + whose + what + ' (tablet ' + e.station + ') did not take: ';
  const lateSaid = 'it was made before, and reached the hub after, a change made later — ' + late.map(say).join('; ') + ' — so the later change is in force (a tablet that was offline, or a restored hub, delivers late)';
  const revoke = 'If that is expected (two people changed the same person at about the same time), nothing to do. If not, revoke ' + (fast.length > 1 ? 'tablets ' : 'tablet ') + fast.join(' and ') + ' (Admin → Devices), then make the change again.';
  const note = !late.length ? head + 'a change dated later is already on the hub — ' + fast.map(say).join('; ') + '. ' + revoke
    : !fast.length ? head + lateSaid + '. Make it again only if the earlier change is the one you want.'
    : head + lateSaid + '; and a change dated later was already on the hub when it was made — ' + fast.map(say).join('; ') + '. ' + revoke;
  return { key: 'staff-outranked:' + e.id, kind: 'staff-outranked', station: e.station, note: note };
}
/* @employee @fold — a value as text with every object's keys in order, so {a, b} and {b, a} read the same */
function sameText(v) {
  if (v === undefined) return 'undefined';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(sameText).join(',') + ']';
  return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + sameText(v[k]); }).join(',') + '}';
}
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function (events) { return fold(events).notes; }, describe: function (d) { return { kind: 'staff-note', note: String((d && d.why) || 'a staff question') }; },
  doc: 'Who works here and what each may do. Field by field, latest wins; never deleted (made inactive); a PIN only as a salted hash.' });
module.exports = { fold: fold, emp: emp, outranked: outranked, outrankedAlert: outrankedAlert, AGG: AGG, FIELDS: FIELDS, SEC_FIELDS: SEC_FIELDS };
