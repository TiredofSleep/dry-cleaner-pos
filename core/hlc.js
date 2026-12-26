'use strict';
const MAX_C = 4294967296, MAX_T = 1e14;
const MAX_DRIFT_MS = 24 * 3600 * 1000;
/* @clock — a stamp a real clock could have issued */
function sane(stamp) { return !!stamp && Number.isFinite(stamp.t) && stamp.t > 0 && stamp.t < MAX_T && Number.isInteger(stamp.c) && stamp.c >= 0 && stamp.c <= MAX_C; }

/* @clock @station — one station's clock */
function makeClock(stationId, opts) {
  if (stationId == null || String(stationId) === '') throw new Error('hlc: a clock must know its station');
  const id = String(stationId);
  opts = opts || {};
  const wall = opts.now || Date.now;
  const maxDrift = (opts.maxDriftMs > 0) ? opts.maxDriftMs : MAX_DRIFT_MS;
  let t = 0, c = 0;
  /* @clock — the wall time, or null when the wall is broken */
  function wallOk() { let w; try { w = wall(); } catch (e) { w = NaN; } return (Number.isFinite(w) && w > 0 && w < MAX_T) ? w : null; }
  return {
    now() {
      const w = wallOk();
      if (w != null && w > t) { t = w; c = 0; }
      else if (t === 0) { t = 1; c = 0; }
      else if (c + 1 === c || c >= MAX_C) { t = t + 1; c = 0; }
      else { c += 1; }
      return { t: t, c: c, id: id };
    },
    observe(stamp) {
      if (!sane(stamp)) return;
      const w = wallOk();
      if (w != null && stamp.t > w + maxDrift) return;
      if (stamp.t > t) { t = stamp.t; c = stamp.c; }
      else if (stamp.t === t && stamp.c > c) { c = stamp.c; }
    },
    adopt(stamp) { if (!sane(stamp)) return; if (stamp.t > t) { t = stamp.t; c = stamp.c; } else if (stamp.t === t && stamp.c > c) { c = stamp.c; } },
    peek() { return { t: t, c: c, id: id }; },
    drift() { const w = wallOk(); return (w == null) ? 0 : Math.max(0, t - w); },
    id: id
  };
}

/* @clock — the ONE order of two stamps */
function compare(a, b) {
  if (a.t !== b.t) return a.t < b.t ? -1 : 1;
  if (a.c !== b.c) return a.c < b.c ? -1 : 1;
  const ai = String(a.id), bi = String(b.id);
  return ai < bi ? -1 : (ai > bi ? 1 : 0);
}
/* @clock @fold — orders two facts with no tie ever */
function compareEvents(a, b) {
  const ah = a && a.hlc, bh = b && b.hlc;
  if (!ah || !bh) return (!ah && !bh) ? 0 : (!ah ? -1 : 1);
  const s = compare(ah, bh); if (s) return s;
  const as = String(a.station), bs = String(b.station);
  if (as !== bs) return as < bs ? -1 : 1;
  if (a.sseq !== b.sseq) return (a.sseq || 0) < (b.sseq || 0) ? -1 : 1;
  const ai = String(a.id), bi = String(b.id);
  return ai < bi ? -1 : (ai > bi ? 1 : 0);
}
/* @clock — stamp a is strictly later than b */
function newer(a, b) { return compare(a, b) > 0; }

module.exports = { makeClock: makeClock, compare: compare, compareEvents: compareEvents, newer: newer, sane: sane, MAX_DRIFT_MS: MAX_DRIFT_MS, MAX_C: MAX_C, MAX_T: MAX_T };
