'use strict';

/* @fact @employee — records one fact on station S under actor */
function put(S, type, key, payload, actor, refused) {
  try { S.record(type, key, payload, actor ? { actor: actor } : undefined); return true; } catch (e) { if (refused) refused(e.message); return false; }
}
/* @fact @sync @employee — a kit's onSave */
function saver(rec, sync, who, o) {
  o = o || {};
  return function (facts) {
    var w = who(), ok = true;
    if (o.before) o.before(facts);
    facts.forEach(function (f) { if (o.stop && !ok) return; if (!rec(f.type, f.key, f.payload, w)) ok = false; });
    if (o.then) o.then(facts);
    sync();
    if (o.after) o.after(facts);
    if (o.ok) return ok;
  };
}

module.exports = { put: put, saver: saver };
