'use strict';
const registry = require('../core/registry'), incfold = require('../core/incfold');
const AGG = 'shelf';
const ID = /^sf[a-z0-9]{4,38}$/;
const SHELF_FILE = /^sh_[a-z0-9]{6,40}\.(pdf|png|jpg)$/;
/* @admin @fact — a required text on a shelf fact */
function shText(v, max) { return typeof v === 'string' && v.trim().length > 0 && v.length <= max; }
/* @admin @fact — an optional text on a shelf fact */
function shOpt(v, max) { return v == null || (typeof v === 'string' && v.length <= max); }
registry.registerType('shelf.added', { creates: ['id'], aggregate: AGG, tier: 'immediate',
  doc: 'A file put on the shop\'s 📄 Signs & forms shelf by the owner or a manager: any tablet opens or prints it until it is taken off. payload {id (sf…), title, fileId (the hub\'s shelf file sh_…, from /v2/file with shelf: true — never a board file), name (the file\'s own name), by?, ws?, store?}.',
  validate: function (p) {
    if (!(typeof p.id === 'string' && ID.test(p.id))) return 'id names the shelf item (sf…)';
    if (!shText(p.title, 80)) return 'a title of up to 80 characters';
    if (!(typeof p.fileId === 'string' && SHELF_FILE.test(p.fileId))) return 'fileId names a file the hub keeps for the shelf (sh_…) — a board file is never put on it';
    if (!shText(p.name, 120)) return 'the file\'s name';
    if (!shOpt(p.by, 60) || !shOpt(p.ws, 60) || !shOpt(p.store, 8)) return 'a field is too long';
    return null; } });
registry.registerType('shelf.removed', { aggregate: AGG, tier: 'immediate',
  doc: 'A file taken off the 📄 Signs & forms shelf: the hub deletes the file; the record stays. payload {id, title? (for the Activity log), by?}.',
  validate: function (p) { if (!(typeof p.id === 'string' && ID.test(p.id))) return 'id names the shelf item'; if (!shOpt(p.title, 80) || !shOpt(p.by, 60)) return 'a field is too long'; return null; } });
registry.registerType('shelf.retitled', { aggregate: AGG, tier: 'immediate',
  doc: 'A file on the 📄 Signs & forms shelf given a new name by the owner or a manager: the file itself is the same. payload {id, title, was? (its name before, for the Activity log), by?}.',
  validate: function (p) { if (!(typeof p.id === 'string' && ID.test(p.id))) return 'id names the shelf item'; if (!shText(p.title, 80)) return 'a title of up to 80 characters'; if (!shOpt(p.was, 80) || !shOpt(p.by, 60)) return 'a field is too long'; return null; } });
/* @admin @fold — a fact's stamp, copied */
function shStamp(h) { return h ? { t: h.t, c: h.c, id: h.id } : h; }
const INC = {
  /* @admin @storage @fold — nothing on the shelf yet */
  init: function () { return { byId: new Map(), list: [], notes: [] }; },
  /* @admin @storage @fold — one fact */
  step: function (s, e) {
    const p = e.payload || {};
    if (e.type === 'shelf.added') { if (s.byId.has(p.id)) return;
      const it = { id: p.id, title: String(p.title).trim(), fileId: p.fileId, name: p.name, by: p.by || '', ws: p.ws || '', store: p.store || '', at: e.at, actor: e.actor == null ? '' : String(e.actor), hlc: shStamp(e.hlc), removed: false };
      s.byId.set(p.id, it); s.list.push(it); return; }
    if (e.type === 'shelf.retitled') { const it = s.byId.get(p.id);
      if (!it) { s.notes.push({ kind: 'orphan', eventId: e.id, why: 'a shelf item ' + p.id + ' renamed that this copy does not hold' }); return; }
      it.title = String(p.title).trim(); return; }
    if (e.type === 'shelf.removed') { const it = s.byId.get(p.id);
      if (!it) { s.notes.push({ kind: 'orphan', eventId: e.id, why: 'a shelf item ' + p.id + ' taken off that this copy does not hold' }); return; }
      if (it.removed) return; it.removed = true; it.removedBy = p.by || ''; it.removedAt = e.at; }
  },
  /* @admin @storage @fold — every item in the order put on */
  view: function (s) {
    const live = s.list.filter(function (it) { return !it.removed; }).sort(function (a, b) { return a.title.localeCompare(b.title) || (a.at - b.at); });
    return { list: s.list, live: live, notes: s.notes };
  }
};
/* @admin @storage @fold — each item once as put on, marked when taken off */
function fold(events) { return incfold.foldVia(INC, events, AGG); }
registry.registerAggregate(AGG, { fold: fold, inc: INC, detectConflicts: function (ev) { return fold(ev).notes; }, describe: function (d) { return { kind: 'shelf-' + d.kind, note: d.why }; },
  doc: 'The shop\'s 📄 Signs & forms shelf: files put on by the owner or a manager, opened and printed by any tablet, taken off when done. Never deleted.' });
/* @admin @storage — the file ids the shelf holds now */
function shelfFiles(v) { const out = []; ((v && v.live) || []).forEach(function (it) { if (out.indexOf(it.fileId) < 0) out.push(it.fileId); }); return out; }
module.exports = { fold: fold, AGG: AGG, ID: ID, SHELF_FILE: SHELF_FILE, shelfFiles: shelfFiles };
