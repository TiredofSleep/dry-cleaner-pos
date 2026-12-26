'use strict';
const registry = require('../core/registry');
const hlc = require('../core/hlc');
const incfold = require('../core/incfold');

const AGG = 'texts';
const STATUSES = ['sent', 'off', 'failed', 'not-sent', 'queued', 'blocked-optout', 'blocked-landline', 'held'];
const RELEASED = ['sent', 'failed', 'blocked-optout', 'blocked-landline', 'stale', 'replaced', 'withdrawn'];
/* @sms @fact — a text fact's required text */
function isStr(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= (max || 64); }
/* @sms @fact — an optional text field */
function optStr(v, max) { return v == null || (typeof v === 'string' && v.length <= (max || 64)); }
registry.registerType('text.logged', { aggregate: AGG, tier: 'immediate',
  doc: 'A text to a customer: sent, held by the OFF switch, held at the hub (quiet hours, or 2 minutes to combine a ready text — heldId names the hold, whose text.released says how it went), failed, or not sent (and why). payload {custId, kind (ready, routeremind …), status: sent|off|failed|not-sent|queued|held|blocked-*, to?, body?, orderIds?, reason?, sid?, heldId?, wait?, retryOf?}.',
  validate: function (p) {
    if (!isStr(p.custId) && !(p.custId == null && isStr(p.to, 20))) return 'custId names the customer'; if (!isStr(p.kind, 32)) return 'kind names the text';
    if (STATUSES.indexOf(p.status) < 0) return 'status is sent, off, failed, not-sent, queued, held, blocked-optout or blocked-landline';
    if (!optStr(p.to, 20) || !optStr(p.body, 1000) || !optStr(p.reason, 300) || !optStr(p.sid, 64) || !optStr(p.heldId, 40) || !optStr(p.wait, 40) || !optStr(p.retryOf, 64) || (p.again != null && p.again !== true)) return 'a text field is too long';
    if (p.orderIds != null && (!Array.isArray(p.orderIds) || p.orderIds.length > 50 || !p.orderIds.every(function (x) { return isStr(x); }))) return 'orderIds lists orders';
    if (p.status === 'sent' && !(p.to && p.body)) return 'a sent text says to whom and what';
    return null; } });
registry.registerType('text.held', { creates: ['heldId'], aggregate: AGG, tier: 'immediate', doc: 'A text held at the hub: for quiet hours, or a ready text held until combineUntil so a newer ready text to the same customer and number can replace it. payload {heldId, to, body, kind, custId?, queuedAt, combineUntil?, orderIds?}.',
  validate: function (p) { if (!isStr(p.heldId, 40)) return 'heldId names it'; if (!/^[0-9]{10}$/.test(String(p.to || ''))) return 'to is a 10-digit number'; if (!isStr(p.body, 1000)) return 'body is the words'; if (!isStr(p.kind, 32)) return 'kind names the text'; if (!optStr(p.custId, 64)) return 'custId names the customer'; if (!Number.isInteger(p.queuedAt)) return 'queuedAt is when';
    if (p.combineUntil != null && !(Number.isInteger(p.combineUntil) && p.combineUntil > 0)) return 'combineUntil is when it goes';
    if (p.orderIds != null && (!Array.isArray(p.orderIds) || p.orderIds.length > 50 || !p.orderIds.every(function (x) { return isStr(x); }))) return 'orderIds lists orders';
    return null; } });
registry.registerType('text.released', { aggregate: AGG, tier: 'immediate', doc: 'A held text went out, failed, was blocked, went stale after a day, was replaced by another ready text to the same customer and number that named all its orders still on the rack, or was withdrawn because every order it named was picked up, voided or taken off the rack first (it never went). payload {heldId, status, sid?, error?, by? (the held text that stands in)}.',
  validate: function (p) { if (!isStr(p.heldId, 40)) return 'heldId names it'; if (RELEASED.indexOf(p.status) < 0) return 'status is ' + RELEASED.join(', '); if (!optStr(p.sid, 64) || !optStr(p.error, 300) || !optStr(p.by, 40)) return 'a field is too long'; return null; } });
registry.registerType('text.failSeen', { aggregate: AGG, tier: 'immediate', doc: 'A text that never reached the customer, seen. payload {id? (the text.logged or text.released fact; none = all so far), by?}.',
  validate: function (p) { if (p.id != null && !isStr(p.id, 64)) return 'id names the text'; if (!optStr(p.by, 60)) return 'by is a name'; return null; } });
registry.registerType('text.broadcast', { aggregate: AGG, tier: 'immediate', doc: 'A group text. payload {by, text, aud, total, sent, skipped, queued}.',
  validate: function (p) { if (!isStr(p.by, 80) || !isStr(p.text, 1000) || !optStr(p.aud, 200)) return 'who, what and to whom'; if (!['total', 'sent', 'skipped', 'queued'].every(function (k) { return Number.isInteger(p[k]) && p[k] >= 0 && p[k] <= 5000; })) return 'the counts are whole numbers'; return null; } });
/* @sms @fold — a state's table with no prototype again, as fold() has always kept it */
function nullProto(o) { if (Object.getPrototypeOf(o) !== null) Object.setPrototypeOf(o, null); return o; }
const INC = {
  /* @sms @fold — no text yet */
  init: function () { return { list: [], told: Object.create(null), held: new Map(), released: new Map(), lastBroadcast: null, relById: new Map(), ackFrom: 0, relOpen: new Set(), waitOpen: new Map(), retried: new Set() }; },
  /* @sms @fold — one fact */
  step: function (s, e) {
    const p = e.payload || {}, list = s.list, told = nullProto(s.told), held = s.held, released = s.released;
    if (e.type === 'text.held') { if (!held.has(p.heldId)) { const h = { heldId: p.heldId, to: p.to, body: p.body, kind: p.kind, custId: p.custId || null, queuedAt: p.queuedAt }; if (p.combineUntil) h.combineUntil = p.combineUntil; if (p.orderIds && p.orderIds.length) h.orderIds = p.orderIds.slice(); held.set(p.heldId, h); } return; }
    if (e.type === 'text.released') { const r = { status: p.status, sid: p.sid || null, error: p.error || '', at: e.at, id: e.id }; if (p.by) r.by = p.by; released.set(p.heldId, r); s.relById.set(e.id, p.heldId); s.relOpen.add(p.heldId);
      const h = held.get(p.heldId); if (p.status === 'sent' && h && h.kind === 'ready' && h.orderIds) h.orderIds.forEach(function (id) { told[id] = e.at; });
      return; }
    if (e.type === 'text.failSeen') { const seen = function (x) { if (x && !x.ackAt) { x.ackAt = e.at; x.ackBy = p.by || ''; } };
      if (p.id) { for (let i = s.ackFrom; i < list.length; i++) if (list[i].id === p.id) seen(list[i]); const hid = s.relById.get(p.id), x = hid === undefined ? null : released.get(hid); if (x && x.id === p.id) { seen(x); if (x.ackAt) s.relOpen.delete(hid); } }
      else { for (let i = s.ackFrom; i < list.length; i++) seen(list[i]); if (e.at) s.ackFrom = list.length; s.relOpen.forEach(function (hid) { const x = released.get(hid); seen(x); if (!x || x.ackAt) s.relOpen.delete(hid); }); }
      return; }
    if (e.type === 'text.broadcast') { s.lastBroadcast = { ts: e.at, by: p.by, text: p.text, aud: p.aud || '', total: p.total, sent: p.sent, skipped: p.skipped, queued: p.queued }; return; }
    const row = { id: e.id, custId: p.custId, kind: p.kind, status: p.status, to: p.to || '', body: p.body || '', orderIds: (p.orderIds || []).slice(), reason: p.reason || '', sid: p.sid || '', at: e.at, station: e.station };
    if (p.heldId) row.heldId = p.heldId;
    if (p.wait) row.wait = p.wait; if (p.retryOf) row.retryOf = p.retryOf;
    const wo = s.waitOpen || (s.waitOpen = new Map()), rt = s.retried || (s.retried = new Set());
    if (p.wait && e.hubAt) row.hubAt = e.hubAt;
    if (p.retryOf && e.station === 'hub-services') { rt.add(p.retryOf); wo.delete(p.retryOf); } else if (p.wait && !p.retryOf && !rt.has(e.id)) wo.set(e.id, row);
    list.push(row);
    if (p.status === 'sent' && p.kind === 'ready') (p.orderIds || []).forEach(function (id) { told[id] = e.at; });
  },
  /* @sms @fold — the archive as fold() has always answered it */
  view: function (s) {
    const held = s.held, released = s.released;
    const releasedRows = []; released.forEach(function (r, hid) { const h = held.get(hid); if (h) releasedRows.push({ id: r.id, heldId: hid, custId: h.custId, to: h.to, body: h.body, kind: h.kind, status: r.status, error: r.error, sid: r.sid, at: r.at, ackAt: r.ackAt || 0, ackBy: r.ackBy || '' }); });
    return { list: s.list.slice(), told: nullProto(s.told), held: Array.from(held.values()).filter(function (h) { return !released.has(h.heldId); }), holds: Array.from(held.values()), released: released, releasedRows: releasedRows, lastBroadcast: s.lastBroadcast, notes: [],
      waiting: s.waitOpen ? Array.from(s.waitOpen.values()) : [] };
  }
};
/* @sms @fold — the text archive in order, when each order's ready text went, the quiet-hours texts still waiting, how each released one went, which failures a person saw, the */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function () { return []; }, describe: function (d) { return { kind: 'texts-note', note: String((d && d.why) || 'a texting question') }; },
  doc: 'Every text the system decided to send a customer: sent, held by the texting kill switch (off), failed, or not sent and why.' });
module.exports = { fold: fold, AGG: AGG, STATUSES: STATUSES };
