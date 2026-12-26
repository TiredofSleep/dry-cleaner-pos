'use strict';
/* @sync @hub @station — wires a station's commits to an in-process hub, and enrols a first-boot station there as the operator would */
function attach(station, hub, opts) {
  if (!(opts && opts.enroll === false) && !station.readOnly && typeof hub.enrolled === 'function' && !hub.enrolled(station.id)) {
    const t = hub.enroll(station.id, { by: 'setup' }); if (t) station.setAccess(t);
  }
  station.setTransport(function (bundle) { return hub.receive(bundle); });
  return station;
}
/* @sync @station — cuts a station off its hub */
function detach(station) { station.setTransport(null); return station; }

/* @sync — a pull's tally at zero */
function newPullOut() { return { ok: true, added: 0, refused: 0, acked: 0, adopted: 0, lost: 0, epochChanged: false, chunks: 0 }; }
/* @sync @fact — one answer from the hub, applied */
function applyAnswer(station, r, out, mark) {
  if (!r || typeof r !== 'object' || (typeof r.refused !== 'string' && (typeof r.epoch !== 'string' || !Array.isArray(r.events)))) { out.ok = false; out.error = 'malformed hub answer'; station.noteFailure({ kind: 'pull', error: out.error }); return 'stop'; }
  if (r.refused) { out.ok = false; out.error = r.refused; station.noteFailure({ kind: 'pull', error: r.refused }); return 'stop'; }
  if (typeof r.now === 'number' && typeof station.noteHubClock === 'function') station.noteHubClock(r.now);
  if (r.epoch !== station.epoch) out.epochChanged = station.setEpoch(r.epoch) || out.epochChanged;
  else if (!out.rewound && Number.isInteger(r.head) && r.head < station.cursor && !station.readOnly) { out.rewound = true; station.noteFailure({ kind: 'reoffer', note: 'the hub\'s record ends at ' + r.head + ', before where I had read (' + station.cursor + ') under the same identity — it went back in time; reading it again from the start' }); station.cursor = 0; return 'more'; }
  const res = station.ingest(r.events, r.head, mark);
  out.added += res.added; out.refused += res.refused; out.acked += res.acked; out.adopted += res.adopted || 0; out.lost += res.lost || 0; out.chunks++;
  if (station.readOnly) { out.readOnly = true; return 'stop'; }
  if (res.holdAt != null) { station.cursor = Math.max(station.cursor, res.holdAt - 1); out.deferred = true; return 'stop'; }
  if (r.events.length) station.cursor = Math.max(station.cursor, r.events[r.events.length - 1].pos);
  return (!r.more || !r.events.length) ? 'stop' : 'more';
}
/* @sync @error — a pull that threw */
function pullFailed(station, out, err) { const msg = String((err && err.message) || err); station.noteFailure({ kind: 'pull', error: msg }); out.ok = false; out.error = msg; }
/* @sync — the id of the fact the station holds at its cursor, for the hub's rewind check */
function atOf(station) { return typeof station.atCursor === 'function' ? station.atCursor() : undefined; }

/* @sync @hub — everything after my cursor from an in-process hub, chunk by chunk, through the one answer-applier */
function pull(station, hub) {
  const out = newPullOut();
  if (station.readOnly) { out.ok = false; out.readOnly = true; return out; }
  try {
    for (let guard = 0; guard < 100000; guard++) {
      if (applyAnswer(station, hub.pull(station.accessToken, station.cursor, station.epoch, undefined, atOf(station)), out) === 'stop') break;
    }
  } catch (err) { pullFailed(station, out, err); }
  return out;
}
/* @sync @hub — the same pull against a hub that answers with a Promise */
async function pullAsync(station, hub) {
  const out = newPullOut();
  if (station.readOnly) { out.ok = false; out.readOnly = true; return out; }
  try {
    for (let guard = 0; guard < 100000; guard++) {
      const mark = typeof station.witnessMark === 'function' ? station.witnessMark() : undefined;
      const r = await hub.pull(station.accessToken, station.cursor, station.epoch, undefined, atOf(station));
      if (station.readOnly) { out.readOnly = true; return out; }
      if (applyAnswer(station, r, out, mark) === 'stop') break;
    }
  } catch (err) { pullFailed(station, out, err); }
  return out;
}

/* @sync @hub — the back-to-Home cycle */
function home(station, hub, reason) {
  const c1 = station.commit(reason || 'home');
  const p = pull(station, hub);
  const c2 = (p.lost > 0 || p.epochChanged) ? station.commit('re-offer') : null;
  return { commit: c1, pull: p, reoffer: c2 };
}
/* @sync @hub — the back-to-Home cycle over the wire */
async function homeAsync(station, hub, reason) {
  const c1 = await station.commit(reason || 'home');
  const p = await pullAsync(station, hub);
  const c2 = (p.lost > 0 || p.epochChanged) ? await station.commit('re-offer') : null;
  return { commit: c1, pull: p, reoffer: c2 };
}

module.exports = { attach: attach, detach: detach, pull: pull, home: home, pullAsync: pullAsync, homeAsync: homeAsync };
