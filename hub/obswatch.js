'use strict';
const SHOP = require('../core/shop');
const STALL_MS = 2000, STALLS_TO_ALERT = 3, STALL_WINDOW = 10, DISK_LOW_MB = 500, DISK_WARN_MB = 1024, DEPLOY_WINDOW_MS = 60000  , BOOT_SHARE = 0.6, GUARD_QUIET_MS = 60000;
const URGENT_KINDS = ['backup-failing', 'offsite-failing', 'restore-check', 'disk-low', 'money-step', 'money-timer-late', 'work-cut-off'];

/* @hub @clock — the shop's day */
function dayOf(t) { return new Date(t == null ? Date.now() : t).toLocaleDateString('en-CA', { timeZone: SHOP.TIMEZONE }); }
/* @hub @error — an error's words for a person */
function scrub(e) {
  let s = e && typeof e === 'object' && e.message != null ? String(e.message) : String(e == null ? '' : e);
  s = s.split('\n')[0].replace(/\d{12,}/g, '…').trim();
  return (s || 'no reason was given').slice(0, 200);
}
/* @hub @error — ONE ALERT PER KEY PER DAY */
function tellerFor(notify) {
  const told = new Map();
  return function tell(a) {
    if (!a || !a.key) return false;
    if (told.has(a.key)) { told.set(a.key, told.get(a.key) + 1); return false; }
    if (told.size >= 2000) told.clear();
    told.set(a.key, 1);
    try { notify(a); } catch (e) {}
    return true;
  };
}

/* @hub @watchdog — milliseconds to one decimal */
function ms1(n) { return Math.round(Number(n) * 10) / 10; }
let sharedLoop = null;
/* @hub @watchdog — THE EVENT LOOP'S DELAY, measured once per process */
function loopHistogram() {
  if (sharedLoop) return sharedLoop;
  try { sharedLoop = require('perf_hooks').monitorEventLoopDelay({ resolution: 20 }); sharedLoop.enable(); } catch (e) { sharedLoop = null; }
  return sharedLoop;
}
/* @hub @watchdog — a histogram read in milliseconds */
function loopRead(h) {
  if (!h || !(h.count > 0)) return { p99Ms: 0, maxMs: 0, meanMs: 0, samples: 0 };
  return { p99Ms: ms1(h.percentile(99) / 1e6), maxMs: ms1(h.max / 1e6), meanMs: ms1(h.mean / 1e6), samples: h.count };
}

/* @hub @watchdog — the words for a stalled event loop */
function sayLoop(n, windowN, w, stallMs) {
  return 'The hub froze for more than ' + Math.round(stallMs / 1000) + ' seconds at a time in ' + n + ' of the last ' + windowN + ' minutes (the longest: ' + (w.maxMs / 1000).toFixed(1) +
    ' s). While it is frozen no tablet is answered — a card charge or a sync waits. It is working between the freezes. If it keeps happening, restart the hub tonight. The steps are below.';
}
/* @hub @watchdog @storage — the words for a filling disk */
function sayDisk(mb, low) {
  if (low) return 'The server the hub runs on has only ' + mb + ' MB of disk left. When it runs out the hub can no longer save new work (the tablets keep it until it can) and the backups stop. It needs more room today. The steps are below.';
  return 'The server the hub runs on has ' + mb + ' MB of disk left. Nothing is wrong yet; it is said early so there is time to free space before the backups or the hub run out.';
}
/* @hub @watchdog — the words for a timer that stopped running */
function sayTimer(name, x) {
  const mins = x.last ? Math.round((Date.now() - x.last) / 60000) : null, ev = Number(x.every) || 0;
  const often = !ev ? '' : ev < 60000 ? Math.round(ev / 1000) + ' seconds' : ev === 60000 ? 'minute' : Math.round(ev / 60000) + ' minutes';
  return 'The hub\'s timer for ' + (x.what || name) + ' has not run ' + (mins != null ? 'for ' + mins + ' minutes' : 'since the hub started') + (often ? ' (it should run every ' + often + ')' : '') + '.' +
    (x.money ? ' It is one of the money checks — until it runs again nobody is warned of what it watches.' : '') + ' Restarting the hub starts it again. The steps are below.';
}
/* @hub @deploy — the words for a slow start */
function sayBoot(b) {
  return 'The hub took ' + (b.ms / 1000).toFixed(1) + ' seconds to start (from its start until it answered). A deploy waits only ' + Math.round(b.windowMs / 1000) + ' seconds for a new build before it puts the old one back — this start used over ' +
    Math.round(b.share * 100) + '% of that. It is working now, but if starts keep getting slower a new version of the app could not be put in. The steps are below.';
}
/* @hub @error — the words for an error nothing caught */
function sayFault(kind, e, more) {
  return (kind === 'uncaught' ? 'The hub hit an error nothing was there to catch' : 'A step of the hub failed with nobody waiting for its answer') + ' (' + scrub(e) + ')' + (more ? ' — and ' + more + ' more like it in the minute before' : '') +
    '. It kept running and every tablet is still answered, but that step did not finish. If this count keeps climbing, restart the hub tonight. The steps are below.';
}

/* @hub @watchdog @deploy — THE START, MEASURED */
function bootFor(startAt, listenAt, o) {
  o = o || {};
  const windowMs = o.windowMs || DEPLOY_WINDOW_MS, share = o.share || BOOT_SHARE, ms = Math.max(0, Math.round(Number(listenAt) - Number(startAt))) || 0, limitMs = Math.round(windowMs * share);
  return { ms: ms, at: listenAt, windowMs: windowMs, share: share, limitMs: limitMs, slow: ms > limitMs };
}

/* @hub @watchdog — THE WATCH */
function watchFor(o) {
  o = o || {};
  const nowFn = o.now || Date.now, tell = o.tell || tellerFor(o.notify || function () {}), loop = o.loop === undefined ? loopHistogram() : o.loop;
  const stallMs = o.stallMs || STALL_MS, need = o.stallsToAlert || STALLS_TO_ALERT, windowN = o.stallWindow || STALL_WINDOW, diskLow = o.diskLowMB || DISK_LOW_MB, diskWarn = o.diskWarnMB || DISK_WARN_MB;
  const recent = []; let last = null, worst = null, stalls = { day: '', n: 0 };
  /* @hub @watchdog — one look */
  function tick() {
    let t; try { t = nowFn(); } catch (e) { t = Date.now(); }
    const day = dayOf(t), raised = [];
    let w = null; try { w = loopRead(loop); if (loop && typeof loop.reset === 'function') loop.reset(); } catch (e) { w = null; }
    if (w) {
      const stalled = w.maxMs > stallMs; recent.push(stalled); while (recent.length > windowN) recent.shift();
      if (stalls.day !== day) stalls = { day: day, n: 0 }; if (stalled) stalls.n++;
      if (!worst || worst.day !== day || w.maxMs > worst.maxMs) worst = { day: day, maxMs: w.maxMs, at: t };
      last = { at: t, p99Ms: w.p99Ms, maxMs: w.maxMs, meanMs: w.meanMs };
      const n = recent.filter(Boolean).length; let dep = null; try { dep = o.deploy ? o.deploy() : null; } catch (e) { dep = null; }
      if (stalled && n >= need && !dep && tell({ key: 'event-loop:' + day, kind: 'event-loop', note: sayLoop(n, windowN, w, stallMs) })) raised.push('event-loop');
    }
    let mb = null; try { mb = o.disk ? o.disk() : null; } catch (e) { mb = null; }
    if (mb != null && mb < diskLow) { if (tell({ key: 'disk-low:' + day, kind: 'disk-low', note: sayDisk(mb, true) })) raised.push('disk-low'); }
    else if (mb != null && mb < diskWarn) { if (tell({ key: 'disk:' + day, kind: 'disk', note: sayDisk(mb, false) })) raised.push('disk'); }
    let jb = {}; try { jb = (o.timers ? o.timers() : null) || {}; } catch (e) { jb = {}; }
    Object.keys(jb).forEach(function (k) { const x = jb[k]; if (!x || !x.on || !x.late) return; const kind = x.money ? 'money-timer-late' : 'timer-late';
      if (tell({ key: kind + ':' + k + ':' + day, kind: kind, note: sayTimer(k, x) })) raised.push(kind + ':' + k); });
    return { raised: raised, loop: last, diskMB: mb };
  }
  /* @hub @watchdog */
  function loopState() {
    let w = { p99Ms: 0, maxMs: 0, meanMs: 0, samples: 0 }; try { w = loopRead(loop); } catch (e) {}
    const today = dayOf(nowFn());
    return { p99Ms: w.p99Ms, maxMs: w.maxMs, meanMs: w.meanMs, lastMinute: last, worstToday: worst && worst.day === today ? { maxMs: worst.maxMs, at: worst.at } : null, stallsToday: stalls.day === today ? stalls.n : 0, stallMs: stallMs, measured: !!loop };
  }
  return { tick: tick, loopState: loopState, tell: tell };
}

/* @hub @error @watchdog — THE PROCESS GUARD */
function processGuard(o) {
  o = o || {};
  const log = o.log || function (label, e) { try { console.error('[' + label + ']', (e && e.stack) || e); } catch (_) {} }, nowFn = o.now || Date.now;
  let notify = null; const early = [], lastAt = {}, quiet = {};
  /* @hub @error — one fault */
  function record(kind, label, e) {
    log(label, e);
    const t = nowFn();
    if (lastAt[kind] && t - lastAt[kind] < GUARD_QUIET_MS) { quiet[kind] = (quiet[kind] || 0) + 1; return; }
    lastAt[kind] = t; const more = quiet[kind] || 0; quiet[kind] = 0;
    const a = { key: kind + ':' + dayOf(t), kind: kind, ts: t, note: sayFault(kind, e, more) };
    if (notify) { try { notify(a); } catch (_) {} } else if (early.length < 20) early.push(a);
  }
  const g = {
    onException: function (e) { record('uncaught', 'uncaughtException', e); },
    onRejection: function (e) { record('unhandled-rejection', 'unhandledRejection', e); },
    /* @hub @error — the hub is up */
    attach: function (fn) { notify = typeof fn === 'function' ? fn : null; if (notify) early.splice(0).forEach(function (a) { try { notify(a); } catch (_) {} }); return g; },
    /* @hub @error — on this process */
    install: function (proc) { proc = proc || process; proc.on('uncaughtException', g.onException); proc.on('unhandledRejection', g.onRejection); return g; }
  };
  return g;
}

module.exports = { watchFor: watchFor, tellerFor: tellerFor, processGuard: processGuard, bootFor: bootFor, loopHistogram: loopHistogram, loopRead: loopRead, dayOf: dayOf, scrub: scrub,
  sayLoop: sayLoop, sayDisk: sayDisk, sayTimer: sayTimer, sayBoot: sayBoot, sayFault: sayFault,
  URGENT_KINDS: URGENT_KINDS, STALL_MS: STALL_MS, STALLS_TO_ALERT: STALLS_TO_ALERT, STALL_WINDOW: STALL_WINDOW, DISK_LOW_MB: DISK_LOW_MB, DISK_WARN_MB: DISK_WARN_MB, DEPLOY_WINDOW_MS: DEPLOY_WINDOW_MS, BOOT_SHARE: BOOT_SHARE };
