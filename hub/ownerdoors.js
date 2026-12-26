'use strict';
const fs = require('fs'), path = require('path');
const FILE = 'switches-stopped.json';
const SWITCHES = { texting: ['DCPOS_V2_SMS', 'texts'], email: ['DCPOS_V2_EMAIL', 'e-mail'], cards: ['DCPOS_V2_CARDS', 'card charges'], automation: ['DCPOS_V2_AUTOMATION', 'the automatic work'], forms: ['DCPOS_V2_PUBLIC_FORMS', 'the website forms'] };

/* @switch @storage — what is stopped now */
function readStopped(dir) {
  let text; try { text = fs.readFileSync(path.join(dir, FILE), 'utf8'); } catch (e) { if (e.code === 'ENOENT') return {}; return { unreadable: String(e.code || e.message).slice(0, 60) }; }
  try { const j = JSON.parse(text), out = {}; if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('not a list of switches');
    Object.keys(SWITCHES).forEach(function (k) { if (j[k]) out[k] = { by: String(j[k].by || '').slice(0, 60), at: Number(j[k].at) || 0 }; }); return out; } catch (e) { return { unreadable: 'damaged' }; }
}
/* @switch @storage — kept whole or not at all */
function writeStopped(dir, x) { const f = path.join(dir, FILE), tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(x), { mode: 0o600 }); fs.renameSync(tmp, f); }
/* @switch @startup — before the hub starts */
function applyStopped(env, dir) {
  const s = readStopped(dir); Object.keys(SWITCHES).forEach(function (k) { if ((s[k] || s.unreadable) && env[SWITCHES[k][0]] === 'on') { env[SWITCHES[k][0]] = 'off'; env[SWITCHES[k][0] + '_STOPPED'] = '1'; } });
  return s;
}

/* @hub @owner @permission — the three doors for one hub */
function ownerDoorsFor(o) {
  let going = false;
  /* @hub @startup — the hub goes down a moment after its answer is on the way */
  function goDown() { going = true; if (o.work) o.work.close(); setTimeout(function () { o.restart(); }, o.waitMs == null ? 700 : o.waitMs); }
  /* @hub — why the hub cannot be restarted from here just now, in words, or '' */
  function noRestart() {
    if (going) return 'The hub is restarting already. Wait half a minute.';
    if (typeof o.restart !== 'function') return 'Nothing on this server would start the hub again, so it is not stopped from here.';
    if (o.cardBusy()) return 'A card is being run this very moment. Try again in a minute.';
    return o.work ? o.work.busy() : '';
  }
  /* @hub @owner — Admin → Devices → 🔄 Restart the hub */
  function restart(j, d) {
    const c = o.doors.check('hub-restart', j.grant, d.station, {}); if (!c.ok) return { ok: false, pin: true, refused: c.refused };
    const w = noRestart(); if (w) return { ok: false, refused: w };
    o.log('Hub restarted', 'asked for on ' + d.station, { by: c.who ? c.who.name : '', ws: d.station }); goDown(); return { ok: true };
  }
  /* @hub @station @identity @permission — Admin → Devices → 🚫 Cut it off */
  function cutOff(j, d) {
    const st = String(j.station || '').slice(0, 64), c = o.doors.check('device-off', j.grant, d.station, {}); if (!c.ok) return { ok: false, pin: true, refused: c.refused };
    if (st === d.station) return { ok: false, refused: 'This is the tablet you are holding. Cut it off from another one.' };
    const s = o.stations()[st]; if (!s || ['hub-services', 'v1-shadow', 'first-setup'].indexOf(st) >= 0) return { ok: false, refused: 'There is no tablet by that name.' };
    if (!s.enrolled) return { ok: true, already: true };
    if (!o.revoke(st)) return { ok: false, refused: 'The hub could not write that down, so ' + st + ' still works. Try again.' };
    o.log('Device revoked', st + ' · cut off at ' + d.station, { by: c.who ? c.who.name : '', ws: d.station }); return { ok: true };
  }
  /* @switch @owner @permission — Admin → Integrations → ⏸ Stop / ▶ Turn back on */
  function stop(j, d) {
    const k = Object.prototype.hasOwnProperty.call(SWITCHES, String(j.name)) ? String(j.name) : '', c = o.doors.check('switch', j.grant, d.station, {}); if (!c.ok) return { ok: false, pin: true, refused: c.refused };
    if (!k) return { ok: false, refused: 'There is no such switch.' };
    const s = readStopped(o.dataDir), w = noRestart(), who = c.who ? c.who.name : ''; if (w) return { ok: false, refused: w };
    const all = {}; Object.keys(SWITCHES).forEach(function (x) { if (s[x] || (s.unreadable && o.env[SWITCHES[x][0] + '_STOPPED'])) all[x] = s[x] || { by: '', at: Date.now() }; });
    if (j.stop) { if (o.env[SWITCHES[k][0]] !== 'on') return { ok: false, refused: 'It is off already.' }; all[k] = { by: who.slice(0, 60), at: Date.now() }; }
    else { if (!all[k]) return { ok: false, refused: 'It was not stopped from here. It is off in the server\'s own settings.' }; delete all[k]; }
    try { writeStopped(o.dataDir, all); } catch (e) { return { ok: false, refused: 'The hub could not write that down, so nothing was changed. Try again.' }; }
    o.log(j.stop ? 'Stopped by the owner' : 'Turned back on by the owner', SWITCHES[k][1], { by: who, ws: d.station }); goDown(); return { ok: true };
  }
  /* @switch @hub — for the status answer */
  function state() { const s = readStopped(o.dataDir); return { stopped: s, canRestart: typeof o.restart === 'function' }; }
  return { restart: restart, cutOff: cutOff, stop: stop, state: state };
}
module.exports = { FILE: FILE, SWITCHES: SWITCHES, readStopped: readStopped, writeStopped: writeStopped, applyStopped: applyStopped, ownerDoorsFor: ownerDoorsFor };
