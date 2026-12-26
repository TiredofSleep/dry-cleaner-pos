'use strict';
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const TTL_MS = 30 * 60000, MAX_SESSION_MS = 12 * 3600000, GRACE_MS = 2 * 3600000, FREE_TRIES = 5, LOCK_MS = 15 * 60000;
const DOOR_MS = 30 * 60000;
/* @permission @employee — a PIN record's fingerprint in a pass */
function pinPrint(rec) { return (rec && typeof rec.hash === 'string') ? rec.hash.slice(0, 16) : ''; }
/* @permission @employee — a person's print in a pass */
function passPrint(who) { const p = pinPrint(who && who.pin); return (p && who.reactivated > 0) ? p + '.' + who.reactivated : p; }

/* @permission @hub — the hub's PIN grants */
function grantsFor(o) {
  o = o || {};
  const now = o.now || Date.now, file = o.dataDir ? path.join(o.dataDir, 'pin-grant.key') : null;
  let secret = o.secret ? Buffer.from(String(o.secret)) : null;
  /* @permission @hub @storage — the hub's own secret */
  function key() {
    if (secret) return secret;
    let unreadable = null;
    if (file) { try { const t = fs.readFileSync(file, 'utf8').trim(); if (/^[0-9a-f]{64}$/.test(t)) { secret = Buffer.from(t, 'hex'); return secret; } } catch (e) { if (!e || e.code !== 'ENOENT') unreadable = String((e && e.code) || 'error'); } }
    const s = crypto.randomBytes(32);
    if (unreadable) {
      if (o.alert) { try { o.alert({ key: 'pin-grant-key-unreadable:' + new Date(now()).toISOString().slice(0, 10), kind: 'hub-step', note: '🔑 The hub cannot read its PIN pass key (pin-grant.key: ' + unreadable + ') — it was NOT made again over the old one. Until it is fixed, PIN passes last only until the hub restarts, so staff may be asked for their PIN again. Fix on the server: chown dcpos:dcpos /opt/dcpos/data/pin-grant.key, then systemctl restart dcpos-hub. The steps are below.' }); } catch (e) {   } }
      secret = s; return secret;
    }
    if (file) { try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, s.toString('hex') + '\n', { mode: 0o600 }); } catch (e) {} }
    secret = s; return secret;
  }
  const sign = function (g) { return crypto.createHmac('sha256', key()).update(['g2', g.emp, g.station, g.since, g.exp, typeof g.pf === 'string' ? g.pf : ''].join('|')).digest('hex'); };
  const make = function (emp, station, since, pf) { const g = { emp: String(emp), station: String(station), since: since, exp: now() + TTL_MS, pf: String(pf || '') }; g.sig = sign(g); return g; };
  const tries = new Map();
  /* @permission @hub — is the person this pass names still the one who earned it */
  function current(g, who) {
    if (who === undefined) return null;
    if (!who || who.active === false || !who.pin || passPrint(who) !== g.pf) return 'the PIN this pass was earned with has changed, or that person is no longer active';
    return null;
  }
  /* @permission @hub — is this a grant the hub signed, for this person on this tablet? null, or why not */
  function genuine(g, station, emp) {
    if (!g || typeof g !== 'object' || typeof g.sig !== 'string' || !Number.isInteger(g.exp) || !Number.isInteger(g.since)) return 'no PIN grant from the hub';
    const want = sign(g), sb = Buffer.from(g.sig), wb = Buffer.from(want); if (sb.length !== wb.length || !crypto.timingSafeEqual(sb, wb)) return 'a PIN grant the hub did not sign';
    if (g.station !== String(station)) return 'a PIN grant from another tablet';
    if (emp != null && g.emp !== String(emp)) return 'a PIN grant for someone else';
    return null;
  }
  /* @permission @hub — may this fact */
  function verify(g, station, emp, at, who) {
    const bad = genuine(g, station, emp) || current(g, who); if (bad) return bad;
    if (Number(at) > g.exp) return 'the PIN grant had ended before this was done';
    if (now() > g.exp + GRACE_MS) return 'the PIN grant ended more than 2 hours ago';
    return null;
  }
  /* @permission @hub @employee — a PIN typed on a tablet, checked by the hub against the person's own record */
  function check(station, empId, pin, staff, pinHash, pinIter) {
    const k = String(station) + '|' + String(empId), t = now(); let x = tries.get(k);
    if (x && x.lockedUntil > t) return Promise.resolve({ ok: false, refused: 'too many wrong PINs for this person on this tablet — try again in ' + Math.ceil((x.lockedUntil - t) / 1000) + ' s', retryMs: x.lockedUntil - t });
    const who = staff && staff.byId ? staff.byId.get(String(empId)) : null;
    if (!who || who.active === false || !who.pin || !who.pin.salt || !who.pin.hash) return Promise.resolve({ ok: false, refused: 'no active employee with a PIN by that id' });
    if (!x || (t - x.first >= LOCK_MS && !x.flying)) { x = { n: 0, first: t, lockedUntil: 0, told: false, flying: 0 }; tries.set(k, x); }
    if (x.n + (x.flying || 0) >= FREE_TRIES) return Promise.resolve({ ok: false, refused: 'too many PINs for this person on this tablet are being checked at once — wait a moment and try again' });
    x.flying = (x.flying || 0) + 1;
    return Promise.resolve(pinHash(String(pin == null ? '' : pin), who.pin.salt, pinIter ? pinIter(who.pin) : undefined)).then(function (h) {
      x.flying--;
      if (h === who.pin.hash) { x.n = 0; if (!x.flying && tries.get(k) === x) tries.delete(k); return { ok: true, grant: make(who.id, station, now(), passPrint(who)) }; }
      if (now() - x.first >= LOCK_MS && x.lockedUntil <= now()) { x.n = 0; x.first = now(); }
      x.n++;
      if (x.n >= FREE_TRIES) { x.lockedUntil = now() + LOCK_MS; if (!x.told && o.alert) { x.told = true; try { o.alert({ key: 'pin-grant-locked:' + k, kind: 'pin-locked', station: String(station), note: '🔒 ' + x.n + ' wrong PINs for ' + (who.name || empId) + ' on tablet ' + station + ' — the hub refuses that person\'s privileged changes from it for 15 minutes. If this was not a fumble, revoke the tablet (Admin → Devices).' }); } catch (e) {} } }
      tries.set(k, x);
      return { ok: false, refused: 'wrong PIN' };
    }, function (e) { x.flying--; throw e; });
  }
  /* @permission @hub — a RISKY DOOR */
  function door(g, station, who) {
    const bad = genuine(g, station, null) || current(g, who); if (bad) return bad;
    if (now() > g.exp) return 'the PIN pass has ended';
    if (now() - g.since > DOOR_MS) return 'the PIN was entered more than 30 minutes ago';
    return null;
  }
  /* @permission @hub — a grant still good, renewed without the PIN */
  function renew(g, station, who) {
    const bad0 = genuine(g, station, null), bad = bad0 || current(g, who); if (bad) return { ok: false, refused: bad0 ? bad : bad + ' — the PIN again, please' };
    if (now() > g.exp) return { ok: false, refused: 'the PIN grant has ended — the PIN again, please' };
    if (now() - g.since > MAX_SESSION_MS) return { ok: false, refused: 'twelve hours since the PIN — the PIN again, please' };
    return { ok: true, grant: make(g.emp, station, g.since, g.pf) };
  }
  return { check: check, renew: renew, verify: verify, door: door, current: current, DOOR_MS: DOOR_MS, TTL_MS: TTL_MS, GRACE_MS: GRACE_MS, MAX_SESSION_MS: MAX_SESSION_MS, FREE_TRIES: FREE_TRIES, LOCK_MS: LOCK_MS };
}
module.exports = { grantsFor: grantsFor, pinPrint: pinPrint, passPrint: passPrint, TTL_MS: TTL_MS, GRACE_MS: GRACE_MS, DOOR_MS: DOOR_MS };
