'use strict';
const MAX_HOLDS = 5000;

/* @hub @sync @customer — the hub's holds */
function holdsFor(o) {
  o = o || {};
  const now = o.now || Date.now, ttl = Number(o.ttlMs) || Number((o.env || process.env).DCPOS_RESV_TTL_MS) || 45000, max = Number(o.max) || MAX_HOLDS;
  const RESV = Object.create(null);
  /* @hub @sync */
  function live(r) { return !!r && r.exp > now(); }
  /* @hub @sync */
  function prune() { const t = now(); for (const k in RESV) { if (!RESV[k] || RESV[k].exp <= t) delete RESV[k]; } }
  /* @hub @sync @customer */
  function act(cid, action, dev, name) {
    cid = String(cid || '').slice(0, 64); action = String(action || 'take'); dev = String(dev || ''); name = String(name || '').slice(0, 60) || dev;
    if (!cid) return { ok: false, error: 'cid required' };
    prune();
    const cur = RESV[cid];
    const grant = function () { if (!RESV[cid] && Object.keys(RESV).length >= max) return { ok: true, mine: true, kept: false }; RESV[cid] = { dev: dev, name: name, exp: now() + ttl }; return { ok: true, mine: true }; };
    if (action === 'release') { if (cur && cur.dev === dev) delete RESV[cid]; return { ok: true, mine: false }; }
    if (action === 'renew') {
      if (cur && cur.dev === dev) { cur.exp = now() + ttl; cur.name = name; return { ok: true, mine: true }; }
      if (!live(cur)) return grant();
      return { ok: true, mine: false, by: cur.name || 'another station' };
    }
    if (!live(cur) || cur.dev === dev) return grant();
    return { ok: true, mine: false, by: cur.name || 'another station' };
  }
  /* @hub @sync @admin — the holds now */
  function list() { prune(); return Object.keys(RESV).map(function (k) { return { cid: k, by: RESV[k].name, dev: RESV[k].dev, until: RESV[k].exp }; }); }
  return { act: act, list: list, ttlMs: ttl };
}
module.exports = { holdsFor: holdsFor, MAX_HOLDS: MAX_HOLDS };
