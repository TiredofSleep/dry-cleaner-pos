'use strict';
const SHOP = require('../core/shop');
const PHOTOS_PER_DAY = 200, FILES_PER_DAY = 60, UPLOAD_MB_PER_DAY = 400, DISK_FLOOR_MB = 2048, DISK_LOOK_MS = 60000;
const LOG_MB_PER_DAY = 50;
const LOGS = { trail: 'tap trail', errors: 'error reports', config: 'settings reports' };
const KINDS = { photo: 'photos', file: 'files' };

/* @storage @hub @permission — the caps for one hub */
function capsFor(o) {
  o = o || {};
  const lim = o.limits || {}, nowFn = o.now || Date.now;
  const num = function (v, d) { return Number(v) > 0 ? Number(v) : d; };
  const caps = { photo: num(lim.photos, PHOTOS_PER_DAY), file: num(lim.files, FILES_PER_DAY) }, mbMax = num(lim.mb, UPLOAD_MB_PER_DAY);
  const floor = lim.floorMB != null && Number(lim.floorMB) >= 0 ? Number(lim.floorMB) : DISK_FLOOR_MB;
  const logMax = num(lim.logMB, LOG_MB_PER_DAY);
  const tell = function (a) { if (o.tell) { try { o.tell(a); } catch (e) {   } } };
  /* @log — the shop's day */
  const dayOf = function (t) { return new Date(t).toLocaleDateString('en-CA', { timeZone: SHOP.TIMEZONE }); };
  const seen = new Map();
  let disk = { at: -Infinity, mb: null };
  /* @storage @watchdog — the free disk the hub reports */
  function diskMB() {
    const t = nowFn();
    if (t - disk.at >= DISK_LOOK_MS) { let mb = null; try { mb = o.disk ? o.disk() : null; } catch (e) { mb = null; } disk = { at: t, mb: mb == null || !isFinite(Number(mb)) ? null : Number(mb) }; }
    return disk.mb;
  }
  /* @storage @hub — this tablet's counts for today */
  function mine(station) {
    const k = String(station), day = dayOf(nowFn()); let x = seen.get(k);
    if (!x || x.day !== day) { x = { day: day, photo: 0, file: 0, bytes: 0, logs: {} }; seen.set(k, x); }
    return x;
  }
  /* @storage @hub @permission — may this tablet keep one more upload of this kind and size? {ok:true}, or {ok:false, error */
  function check(station, kind, bytes) {
    const k = String(station).slice(0, 64), what = KINDS[kind] || 'files', n = Math.max(0, Number(bytes) || 0), day = dayOf(nowFn());
    const mb = diskMB();
    if (mb != null && mb - n / 1048576 < floor) {
      tell({ key: 'upload-disk:' + day, kind: 'disk', note: '💾 The hub refused a ' + (kind === 'photo' ? 'photo' : 'file') + ' from tablet ' + k + ': the server has ' + Math.round(mb) + ' MB of disk left, under the ' + floor + ' MB kept for the hub\'s own work. No photo or file is kept until there is room again. The steps are below.' });
      return { ok: false, why: 'disk', error: 'Not saved: the hub\'s disk is nearly full, so it is keeping no new photos or files right now. Nothing was saved — tell the owner.' };
    }
    const x = mine(k);
    if (x[kind] >= caps[kind]) {
      tell({ key: 'upload-cap:' + kind + ':' + k + ':' + day, kind: 'upload-cap', station: k, note: '📸 Tablet ' + k + ' reached ' + caps[kind] + ' ' + what + ' today, the most one tablet may send in a day; the hub refuses more from it until tomorrow. If nobody there is taking that many, revoke it (Admin → Devices).' });
      return { ok: false, why: 'count', error: 'Not saved: this tablet already sent ' + caps[kind] + ' ' + what + ' today, the most the hub takes from one tablet in a day. Nothing was saved — try again tomorrow, or tell the owner.' };
    }
    if (x.bytes + n > mbMax * 1048576) {
      tell({ key: 'upload-cap:bytes:' + k + ':' + day, kind: 'upload-cap', station: k, note: '📸 Tablet ' + k + ' sent ' + Math.round(x.bytes / 1048576) + ' MB of photos and files today, near the ' + mbMax + ' MB one tablet may send in a day; the hub refuses more from it until tomorrow. If nobody there is sending that much, revoke it (Admin → Devices).' });
      return { ok: false, why: 'bytes', error: 'Not saved: this tablet already sent ' + Math.round(x.bytes / 1048576) + ' MB of photos and files today, and the hub takes at most ' + mbMax + ' MB from one tablet in a day. Nothing was saved — try again tomorrow, or tell the owner.' };
    }
    return { ok: true };
  }
  /* @storage @hub — one upload the hub kept */
  function kept(station, kind, bytes) {
    const x = mine(String(station).slice(0, 64)), n = Math.max(0, Number(bytes) || 0);
    x[kind] = (x[kind] || 0) + 1; x.bytes += n;
    if (disk.mb != null) disk.mb -= n / 1048576;
    return x;
  }
  /* @storage @hub @permission @watchdog */
  function logCheck(station, log) {
    const k = String(station).slice(0, 64), day = dayOf(nowFn()), what = LOGS[log] || 'log rows', mb = diskMB();
    if (mb != null && mb < floor) {
      tell({ key: 'log-disk:' + day, kind: 'disk', note: '💾 The hub kept no ' + what + ' from tablet ' + k + ': the server has ' + Math.round(mb) + ' MB of disk left, under the ' + floor + ' MB kept for the hub\'s own work. No tablet trail, error or settings rows are kept until there is room again. The steps are below.' });
      return { ok: false, why: 'disk' };
    }
    const x = mine(k), had = x.logs[log] || 0;
    if (had >= logMax * 1048576) {
      tell({ key: 'log-cap:' + k + ':' + day, kind: 'upload-cap', station: k, note: '📜 Tablet ' + k + ' wrote ' + Math.round(had / 1048576) + ' MB of ' + what + ' today, the most one tablet may write in a day (real use is well under 1 MB); the hub keeps no more of its ' + what + ' until tomorrow. If nobody there is using it, revoke it (Admin → Devices).' });
      return { ok: false, why: 'bytes' };
    }
    return { ok: true };
  }
  /* @storage @hub */
  function logKept(station, log, bytes) {
    const x = mine(String(station).slice(0, 64)), n = Math.max(0, Number(bytes) || 0);
    x.logs[log] = (x.logs[log] || 0) + n;
    if (disk.mb != null) disk.mb -= n / 1048576;
    return x.logs[log];
  }
  /* @storage @hub — this tablet's counts today */
  function used(station) { const x = mine(String(station).slice(0, 64)); return { day: x.day, photo: x.photo, file: x.file, bytes: x.bytes, logs: Object.assign({}, x.logs) }; }
  return { check: check, kept: kept, used: used, logCheck: logCheck, logKept: logKept, PHOTOS_PER_DAY: caps.photo, FILES_PER_DAY: caps.file, UPLOAD_MB_PER_DAY: mbMax, DISK_FLOOR_MB: floor, LOG_MB_PER_DAY: logMax };
}
module.exports = { capsFor: capsFor, LOG_MB_PER_DAY: LOG_MB_PER_DAY, PHOTOS_PER_DAY: PHOTOS_PER_DAY, FILES_PER_DAY: FILES_PER_DAY, UPLOAD_MB_PER_DAY: UPLOAD_MB_PER_DAY, DISK_FLOOR_MB: DISK_FLOOR_MB, DISK_LOOK_MS: DISK_LOOK_MS };
