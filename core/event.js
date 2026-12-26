'use strict';
const crypto = require('crypto');

let __n = 0;
/* @fact @sync — mints the id a fact keeps forever, inside its own station's namespace */
function newId(stationId) {
  __n += 1;
  return String(stationId || 'anon') + '/' + Date.now().toString(36) + '-' + __n.toString(36) + '-' + crypto.randomBytes(6).toString('hex');
}

/* @fact — a value exactly as JSON carries it */
function wire(v) { return (v === undefined) ? undefined : JSON.parse(JSON.stringify(v)); }

/* @fact — the one byte-for-byte form a fact is hashed in */
function canonical(v) { const x = canonFast(v, 0); return x === undefined ? stable(wire(v)) : x; }
const KEYQ = new Map();
/* @fact @proof — the canonical form in ONE pass for plain wire data, byte for byte what stable(wire(v)) gives */
function canonFast(v, depth) {
  if (v === null) return 'null';
  const t = typeof v;
  if (t === 'string' || t === 'boolean') return JSON.stringify(v);
  if (t === 'number') return isFinite(v) ? JSON.stringify(v) : undefined;
  if (t !== 'object' || depth > 100 || typeof v.toJSON === 'function') return undefined;
  const proto = Object.getPrototypeOf(v);
  if (proto === Array.prototype) {
    let s = '[';
    for (let i = 0; i < v.length; i++) { if (!(i in v)) return undefined; const x = canonFast(v[i], depth + 1); if (x === undefined) return undefined; s += (i ? ',' : '') + x; }
    return s + ']';
  }
  if (proto !== Object.prototype && proto !== null) return undefined;
  const ks = Object.keys(v).sort(); let s = '{';
  for (let i = 0; i < ks.length; i++) {
    const x = canonFast(v[ks[i]], depth + 1); if (x === undefined) return undefined;
    let q = KEYQ.get(ks[i]); if (q === undefined) { q = JSON.stringify(ks[i]) + ':'; if (KEYQ.size < 5000) KEYQ.set(ks[i], q); }
    s += (i ? ',' : '') + q + x;
  }
  return s + '}';
}
/* @fact — the slow road to the canonical form */
function stable(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
}

const HASHED = ['id', 'type', 'aggregate', 'key', 'payload', 'hlc', 'basedOn', 'station', 'actor', 'at'];
/* @fact */
function hashOf(e) {
  const body = {};
  HASHED.forEach(function (k) { body[k] = (e[k] === undefined ? null : e[k]); });
  return crypto.createHash('sha256').update(canonical(body), 'utf8').digest('hex');
}

const MAX_C = 4294967296;
const MAX_T = 1e14;
/* @fact @clock — refuses a stamp no real clock could issue */
function validStamp(h) {
  return !!h && typeof h === 'object' && Number.isFinite(h.t) && h.t > 0 && h.t < MAX_T &&
    Number.isInteger(h.c) && h.c >= 0 && h.c <= MAX_C && typeof h.id === 'string' && h.id.length > 0;
}

/* @fact — the ONE judgement of a well-formed event, used at every door */
function shapeError(e) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return 'not an object';
  if (typeof e.id !== 'string' || !e.id || e.id === '__proto__' || e.id === 'constructor' || e.id === 'prototype') return 'id must be a plain non-empty string';
  if (typeof e.type !== 'string' || !e.type) return 'type must be a non-empty string';
  if (typeof e.aggregate !== 'string' || !e.aggregate) return 'aggregate must be a non-empty string';
  if (typeof e.key !== 'string') return 'key must be a string';
  if (typeof e.station !== 'string' || !e.station) return 'station must be a non-empty string';
  if (e.station.indexOf('/') >= 0) return 'station id may not contain "/" (the id namespace separator)';
  if (e.id.indexOf(e.station + '/') !== 0 || e.id.length <= e.station.length + 1) return 'id must be minted in the issuer\'s namespace ("' + e.station + '/…")';
  if (!validStamp(e.hlc)) return 'hlc stamp is malformed or out of range';
  if (e.hlc.id !== e.station) return 'hlc stamp was issued by a different station than the event claims';
  if (!Number.isFinite(e.at)) return 'at must be a finite number';
  if (typeof e.hash !== 'string' || !/^[0-9a-f]{64}$/.test(e.hash)) return 'hash is not a sha-256';
  if (e.payload === null || typeof e.payload !== 'object' || Array.isArray(e.payload)) return 'payload must be a plain object';
  return null;
}

/* @fact — mints a fact */
function makeEvent(fields) {
  if (!fields || !fields.type) throw new Error('event: type is required (the path to a home)');
  if (!fields.aggregate) throw new Error('event: aggregate is required');
  if (!validStamp(fields.hlc)) throw new Error('event: hlc stamp is malformed or out of range');
  if (!fields.station || typeof fields.station !== 'string') throw new Error('event: an event must name the station that made it');
  if (fields.hlc.id !== fields.station) throw new Error('event: the stamp must be issued by the station that made the event');
  let payload;
  try { payload = wire(fields.payload == null ? {} : fields.payload); }
  catch (err) { throw new Error('event: payload is not transmissible (' + ((err && err.message) || err) + ')'); }
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('event: payload must be a plain object');
  const at = (fields.at == null ? Date.now() : Number(fields.at));
  if (!Number.isFinite(at)) throw new Error('event: at must be a finite time');
  const e = {
    id: (fields.id != null ? String(fields.id) : newId(fields.station)),
    type: String(fields.type), aggregate: String(fields.aggregate), key: String(fields.key), payload: payload,
    hlc: { t: fields.hlc.t, c: fields.hlc.c, id: fields.hlc.id },
    basedOn: (fields.basedOn == null ? null : String(fields.basedOn)),
    station: fields.station, actor: (fields.actor == null ? null : String(fields.actor)), at: at,
    hash: null, pos: null, epoch: null
  };
  e.hash = hashOf(e);
  const bad = shapeError(e); if (bad) throw new Error('event: ' + bad);
  return e;
}

/* @fact @sync — well-formed and its content untouched since it was hashed */
function verify(e) { return shapeError(e) === null && e.hash === hashOf(e); }

module.exports = { makeEvent: makeEvent, newId: newId, hashOf: hashOf, verify: verify, shapeError: shapeError,
  validStamp: validStamp, canonical: canonical, wire: wire, HASHED: HASHED, MAX_C: MAX_C, MAX_T: MAX_T };
