'use strict';
const fs = require('fs'), path = require('path');
const FILE = 'open-work.json', OLD_MS = 15 * 60000;
const REFUSE = {
  card: 'A card is being run this very moment. Try again in a minute.',
  refund: 'A card refund is on its way this very moment. Try again in a minute.',
  billing: 'The hub is sending the monthly statements this very moment. Stopping now would leave some out. Try again when the Activity log says "Auto billing".',
  route: 'The hub is sending the route reminders this very moment. Try again in a few minutes.',
  uncollected: 'The hub is sending the reminders about clothes left here this very moment. Try again in a few minutes.',
  group: 'A group text is going out this very moment. Try again in a few minutes.' };
const LEFT = {
  refund: 'The hub stopped while a card refund was on its way, so the refund may be with the card company and not on the books here.',
  billing: 'The hub stopped in the middle of the monthly run. Some statements, card charges or the sales tax e-mail may not have gone.',
  route: 'The hub stopped in the middle of the route reminders. Some route customers may not have got theirs.',
  uncollected: 'The hub stopped in the middle of the reminders about clothes left here. Some of those texts may not have gone.',
  group: 'The hub stopped in the middle of a group text. Some of the numbers may not have got it.' };

/* @hub @startup — o */
function openWorkFor(o) {
  const f = o.dataDir ? path.join(o.dataDir, FILE) : null, now = o.now || Date.now, open = new Map(); let n = 0, down = false, waiting = [];
  /* @hub @storage — the kept ones, whole or not at all */
  function save() { if (!f) return; const l = []; open.forEach(function (x) { if (x.keep) l.push({ kind: x.kind, words: x.words, at: x.at }); });
    try { if (!l.length) { fs.rmSync(f, { force: true }); return; } fs.writeFileSync(f + '.tmp', JSON.stringify(l), { mode: 0o600 }); fs.renameSync(f + '.tmp', f); } catch (e) {} }
  /* @hub — one piece of work begun */
  function begin(kind, words, keep) { const id = ++n; open.set(id, { kind: kind, words: String(words || '').slice(0, 160), at: now(), keep: !!keep }); if (keep) save();
    return function () { const x = open.get(id); if (!x) return; open.delete(id); if (x.keep) save(); if (!open.size) { const w = waiting; waiting = []; w.forEach(function (go) { go(); }); } }; }
  /* @hub — a promise's work, ended whatever its answer */
  function during(kind, p) { const end = begin(kind); return Promise.resolve(p).then(function (r) { end(); return r; }, function (e) { end(); throw e; }); }
  /* @hub @card — the work of a tablet's request, ended when its answer is written */
  function untilAnswered(kind, res, words, keep) { const end = begin(kind, words, keep), end0 = res.end; res.__workEnd = end;     res.end = function () { end(); return end0.apply(res, arguments); }; }
  /* @hub — why the hub is not restarted just now, or '' */
  function busy() { let w = ''; open.forEach(function (x) { if (!w && REFUSE[x.kind] && now() - x.at < OLD_MS) w = REFUSE[x.kind]; }); return w; }
  /* @hub @startup — resolves true once nothing is open, false after ms */
  function idle(ms) { return new Promise(function (ok) { if (!open.size) { ok(true); return; } const t = setTimeout(function () { ok(false); }, ms); waiting.push(function () { clearTimeout(t); ok(true); }); }); }
  /* @hub @startup — what the last hub was cut off in, once */
  function leftOver() { if (!f) return []; let l = []; try { l = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return []; } try { fs.rmSync(f, { force: true }); } catch (e) {}
    return (Array.isArray(l) ? l : []).filter(function (x) { return x && LEFT[x.kind]; }).map(function (x) { return { kind: x.kind, words: String(x.words || '').slice(0, 160), at: Number(x.at) || 0, note: LEFT[x.kind] + (x.words ? ' (' + String(x.words).slice(0, 160) + ')' : '') + ' What to do is below.' }; }); }
  return { begin: begin, during: during, untilAnswered: untilAnswered, busy: busy, idle: idle, leftOver: leftOver, close: function () { down = true; }, closing: function () { return down; }, size: function () { return open.size; } };
}
module.exports = { FILE: FILE, REFUSE: REFUSE, LEFT: LEFT, openWorkFor: openWorkFor };
