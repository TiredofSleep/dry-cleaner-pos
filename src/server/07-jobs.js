/* @hub @watchdog @card — the timed jobs, their heartbeats, and the hub's health (src/server/07-jobs.js) */
  /* @card @money @watchdog */
  const alarmBoot = (fundTimer || dupTimer) ? setTimeout(function () { try { if (fundTimer) funding.fundAlarmTick(); if (dupTimer) { dupAlarm.dupAlarmTick(); dupAlarm.dupAlarmCatchUp(); } } catch (e) { stepFailed('the money checks\' first look after the start', e, true); } }, opts.alarmBootMs || 15000) : null;
  if (!opts.noTimer || opts.openWork) { work.leftOver().forEach(function (x) { tellOnce({ key: 'work-cut-off:' + x.kind + ':' + x.at, kind: 'work-cut-off', note: x.note }); }); try { letGoHeld(); } catch (e) { stepFailed('letting go of the texts that waited when texting was stopped', e, false); } }
  const flushTimer = sms.on && !opts.noTimer ? every(timed('heldTexts', function () { return flushHeld(); }), TIMERS.heldTexts.every, 0) : null;    
  const combineTimer = sms.on && !opts.noTimer ? every(timed('readyCombine', function () { return flushHeld(null, true); }, READY_COMBINE_TICK_MS), READY_COMBINE_TICK_MS, 0) : null;        
  const jobs = require('./hubjobs').jobsFor({ work: work  , on: services.automation.on, mail: mail, dataDir: path.dirname(PHOTO_DIR), events: readingsNow, record: services.record, held: services.held, storeProblem: storeProblem, now: opts.now,
    cards: { on: !!cardsCfg.on, pay: payInternal },   /* @card — the billing day's monthly auto-charge */
    view: hub.view ? function (agg) { return hub.view(agg); } : null, tell: tellOnce });
  const jobsTimer = jobs.on && !opts.noTimer ? every(timed('jobs', function () { return jobs.tick(); }), TIMERS.jobs.every, TIMER_TURNS.jobs) : null, jobsBoot = jobsTimer ? setTimeout(timed('jobs', function () { return jobs.tick(); }), 8000) : null;
  /* @card — every 10 minutes */
  const watchCardTimer = (cardsCfg.on || cardsCfg.back) && !opts.noTimer ? every(timed('cardWatch', function () { return cardWatchTick(); }), TIMERS.cardWatch.every, TIMER_TURNS.cardWatch, true) : null;
  const sweepTimer = !opts.noTimer ? every(timed('cardSweep', function () { vault.sweep(cardsFold()); }), TIMERS.cardSweep.every, TIMER_TURNS.cardSweep, true) : null;    
  /* @hub @watchdog */
  const memWatchOn = opts.memWatch === true || (opts.memWatch !== false && String((opts.env || process.env).DCPOS_V2_MEMWATCH || '') === 'on');
  const memWatch = require('./memwatch').memwatchFor({ read: opts.memNow || undefined, notify: function (a) { hubNotify(a); }, dataDir: memWatchOn ? path.dirname(PHOTO_DIR) : null, markerDir: path.dirname(PHOTO_DIR), now: opts.now, useMachine: memWatchOn, topOther: opts.memTopOther || undefined });
  const memTimer = memWatchOn && !opts.noTimer ? every(timed('memory', function () { memWatch.tick(); }), TIMERS.memory.every, 0, true) : null;
  if (memWatchOn) memWatch.checkCeiling();
  /* @hub @watchdog */
  const osWatchOn = opts.osWatch === true || (opts.osWatch !== false && String((opts.env || process.env).DCPOS_V2_MEMWATCH || '') === 'on');
  const osWatch = require('./oswatch').oswatchFor({ dataDir: path.dirname(PHOTO_DIR), notify: function (a) { hubNotify(a); }, now: opts.now });
  const osTimer = osWatchOn && !opts.noTimer ? every(timed('osUpdates', function () { osWatch.tick(); osWatch.auditTick(); }), TIMERS.osUpdates.every, 0, true) : null;
  if (osWatchOn) { try { osWatch.tick(); osWatch.auditTick(); } catch (e) { console.log('  🐧 the updates watch could not read its log: ' + ((e && e.message) || e)); } }
  /* @hub @error @email — AN ALERT GOES OUT */
  const URGENT = ['store-unreadable', 'store-inconsistent', 'witness-lost', 'store-refusing', 'revoked-use', 'id-collision', 'card-recovered', 'card-unconfirmed', 'card-unbooked', 'paylink-billed', 'crash', 'memory-high', 'memory-critical'], mailedAt = [];
  URGENT.push.apply(URGENT, OBS.URGENT_KINDS);
  /* @hub @email @error */
  function alertMailFailed(a, why, capped) {
    const day = OBS.dayOf(Date.now());
    if (capped) { tellOnce({ key: 'alert-email:limit:' + day, kind: 'alert-email', note: 'More than 12 urgent alerts came in one hour, so the hub stopped e-mailing them to the owner for the rest of that hour (the latest: "' + String(a.kind || 'alert') + '"). Every one is on this list — something big is wrong; look now.' }); return; }
    tellOnce({ key: 'alert-email:' + day, kind: 'alert-email', note: 'The hub could not e-mail the owner about the urgent alert "' + String(a.kind || 'alert') + '" (' + OBS.scrub(why) + '). It is on this list instead. The e-mail settings may need a look. The steps are below.' });
  }
  URGENT.push('refund-volume');
  URGENT.push('store-rewound');
  URGENT.push('text-volume');
  URGENT.push('email-volume');
  URGENT.push('os-update-failed');
  URGENT.push('offsite-not-collected');
  URGENT.push('weekly-audit');
  URGENT.push('shop-files-open');
  URGENT.push('money-on-voided');
  URGENT.push('guard-fault');
  /* @hub @email @error — one urgent alert to the owner */
  function mailOwner(a) {
    const to = String((mail.kit && mail.kit.GM && mail.kit.GM.bcc) || ''); if (!mail.on || !to) return null;
    const t = Date.now(); while (mailedAt.length && t - mailedAt[0] > 3600e3) mailedAt.shift(); if (mailedAt.length >= 12) { alertMailFailed(a, null, true); return null; } mailedAt.push(t);
    const e = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    return Promise.resolve(mail.send({ to: [to], subject: '⚠ '+SHOP.SHORT+' hub: ' + String(a.kind || 'alert') + ' — a person should look today', html: '<p><b>' + e(a.kind) + '</b></p><p>' + e(a.note) + '</p>' + (function (p) { return '<p><b>What to do: ' + e(p.title) + '</b></p>' + GUIDE.stepsHtml(p, e); })(GUIDE.pageFor(a.kind))   + '<p>It is listed on a tablet: Admin → Devices → Hub alerts, until someone marks it seen.</p>' })).then(function (r) { if (r && r.ok === false && !r.off) alertMailFailed(a, r.error || 'the mail server said no'); return r; }, function (err) { alertMailFailed(a, err); return null; });
  }
  alertFan = function (a, r) {
    if (TF.LIST_ONLY_KINDS.indexOf(String(a.kind)) < 0) { try { errs.errAppend([{ ts: Number(a.ts) || Date.now(), msg: '[hub] ' + String(a.kind || 'alert') + ': ' + String(a.note || '').slice(0, 380), src: 'hub', kind: 'invariant', screen: 'hub' }], 'hub'); } catch (e) {} }
    if (r && (r.isNew || r.reopened) && URGENT.indexOf(String(a.kind)) >= 0) mailOwner(a);
  };
  alertEarly.splice(0).forEach(function (x) { alertFan(x[0], x[1]); });
  switchSummary(opts.env || process.env).problems.forEach(function (p) { hubNotify({ key: 'config:' + p.slice(0, 60), kind: 'config', note: p }); });
  const runFile = sideFile(opts, 'running.json'); startRun();
  /* @hub @watchdog @error */
  function startRun() {
    if (!runFile) return;
    let prev = null; try { prev = JSON.parse(fs.readFileSync(runFile, 'utf8')); } catch (e) { prev = null; }
    if (prev && prev.at) hubNotify({ key: 'crash:' + new Date().toLocaleDateString('en-CA', { timeZone: SHOP.TIMEZONE }), kind: 'crash', note: 'The hub stopped without closing (a crash, an out-of-memory kill or a power cut) — the run that started ' + new Date(prev.at).toLocaleString([], { timeZone: SHOP.TIMEZONE }) + ' (build ' + String(prev.build || '?').slice(0, 40) + ') — and has started again. More than one today means it keeps falling over: journalctl -u dcpos-hub -n 50.' });
    try { fs.writeFileSync(runFile, JSON.stringify({ at: Date.now(), build: BUILD, pid: process.pid })); } catch (e) {}
  }
  /* @hub @watchdog */
  function endRun() { if (runFile) { try { fs.unlinkSync(runFile); } catch (e) {} } }
  /* @hub @watchdog */
  const beatFile = sideFile(opts, 'heartbeat.json'), bootAt = Date.now(); let beats = {};
  if (beatFile) { try { beats = JSON.parse(fs.readFileSync(beatFile, 'utf8')) || {}; } catch (e) { beats = {}; } }
  /* @hub @watchdog — one run of one job */
  function beat(name, outcome, memOnly) { let s = ''; try { s = typeof outcome === 'string' ? outcome : JSON.stringify(outcome === undefined ? 'ran' : outcome); } catch (e) { s = String(outcome); }
    beats[name] = { at: Date.now(), outcome: String(s).slice(0, 300) }; if (beatFile && !memOnly) { try { fs.writeFileSync(beatFile + '.tmp', JSON.stringify(beats)); fs.renameSync(beatFile + '.tmp', beatFile); } catch (e) {} } }
  /* @hub @watchdog — a job's function that also beats */
  function beatWrap(obj, fn, name) { if (!obj || typeof obj[fn] !== 'function') return; const f0 = obj[fn];
    obj[fn] = function () { let r; try { r = f0.apply(obj, arguments); } catch (e) { beat(name, { error: String((e && e.message) || e) }); throw e; }
      if (r && typeof r.then === 'function') return r.then(function (v) { beat(name, v); return v; }, function (e) { beat(name, { error: String((e && e.message) || e) }); throw e; });
      beat(name, r); return r; }; }
  let bkHead = hub.head, bkWaitSince = null;
  /* @hub @backup @watchdog */
  function bkWaiting(t) { if (hub.head > bkHead) { if (bkWaitSince == null) bkWaitSince = t; } else bkWaitSince = null; return bkWaitSince; }
  if (backups && typeof backups.tick === 'function') { const bt0 = backups.tick; backups.tick = function () { const t0 = Number(arguments[0]) || Date.now(), h0 = hub.head; let r; try { r = bt0.apply(backups, arguments); } catch (e) { bkWaiting(t0); beat('backups', { error: String((e && e.message) || e) }); snapshotFailed(e); throw e; }
    const after = function (r) { const st = !r && typeof backups.state === 'function' ? backups.state(t0) : null;
      if (st && st.last && st.last.ok === false && st.last.at >= t0) { bkWaiting(t0); beat('backups', { error: String(st.last.error || 'the snapshot failed') }); snapshotFailed(st.last.error || 'the snapshot failed'); return r; }
      if (r) { bkHead = h0; bkWaitSince = null; if (hub.head > h0) bkWaiting(t0); snapFails = 0; }     else bkWaiting(t0); beat('backups', r || 'nothing new to keep'); return r; };
    return r && typeof r.then === 'function' ? r.then(after) : after(r); }; }
  beatWrap(services.automation, 'tick', 'automation'); beatWrap(jobs, 'tick', 'jobs'); beatWrap(funding, 'fundAlarmTick', 'settlementAlarm'); beatWrap(dupAlarm, 'dupAlarmTick', 'dupChargeAlarm');
  /* @hub @watchdog — each timer of THE ONE REGISTRY */
  function jobsNow() { const out = {}, t = Date.now(); Object.keys(TIMERS).forEach(function (k) { const b = beats[k] || null, a = armed[k] || null, on = !!a, every = a ? a.every : TIMERS[k].every;
    out[k] = { on: on, every: every, what: TIMERS[k].what, money: !!TIMERS[k].money, last: b ? b.at : null, outcome: b ? b.outcome : null, late: !!(on && t - Math.max(bootAt, b ? b.at : 0) > Math.max(3 * every, 180000)) }; }); return out; }
  /* @hub @watchdog */
  function jobsPublic(jb) { const out = {}; Object.keys(jb).forEach(function (k) { const x = jb[k]; out[k] = { on: x.on, last: x.last, late: x.late, failed: !!(x.outcome && /^\{"error":/.test(x.outcome)) }; }); return out; }
  /* @hub @watchdog */
  const watchOn = opts.watch === true;
  const watch = OBS.watchFor({ tell: tellOnce, now: opts.now, loop: opts.loop, disk: opts.diskNow || diskNow, timers: jobsNow, stallMs: opts.stallMs, deploy: function () { return memWatch.deploy(); } });
  const watchTimer = watchOn && !opts.noTimer ? every(timed('watch', function () { watch.tick(); }), TIMERS.watch.every, 0, true) : null;
  let bootInfo = null;
  /* @hub @backup @watchdog — the backups */
  function backupNow() {
    if (!bkTimer) return { on: false };
    let newest = 0; try { fs.readdirSync(backups.dir).forEach(function (n) { const m = require('./backups').NAME.exec(n); if (m) { const t = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime(); if (t > newest) newest = t; } }); } catch (e) {}
    const b = beats.backups, failed = !!(b && b.at >= bootAt && /"error"/.test(b.outcome)), t = Date.now(), w = bkWaiting(t);
    return { on: true, last: newest || null, ageMin: newest ? Math.round((t - newest) / 60000) : null, waitingMin: w == null ? null : Math.round((t - w) / 60000), behind: w != null && t - w > 2 * 3600e3, failed: failed };
  }
  /* @hub @watchdog — free space where the hub keeps its data, in MB */
  function diskNow() { if (typeof fs.statfsSync !== 'function') return null; try { const s = fs.statfsSync(path.dirname(PHOTO_DIR)); return Math.round(Number(s.bavail) * Number(s.bsize) / 1048576); } catch (e) { return null; } }
  /* @shadow @watchdog */
  function feedNow() {
    const dir = path.dirname(PHOTO_DIR); if (fs.existsSync(path.join(dir, 'SWITCHED'))) return { off: 'the copy from the older system is off after the switch' };
    let j = null; try { j = JSON.parse(fs.readFileSync(path.join(dir, 'feed-last.json'), 'utf8')); } catch (e) { return null; }
    const c = (j && j.compare) || {}, at = Date.parse(j.at || '') || null;
    return { at: j.at || null, ok: !!j.ok, differences: c.differences == null ? null : c.differences, stopped: j.stopped ? noPaths(String(j.stopped)).slice(0, 160) : null,     stillOwed: j.stillOwed == null ? null : j.stillOwed, refused: (j.refused || []).length, old: !!(at && Date.now() - at > 3 * 3600e3) };
  }
  const noPaths = function (s) { return String(s || '').replace(/[A-Za-z]:\\[^\s'"]+|\/[^\s'"]*\/[^\s'"]+/g, '…').slice(0, 200); };
  /* @hub @watchdog @backup */
  function healthNow() {
    const problems = [], warnings = [], bk = backupNow(), mb = diskNow(), fd = feedNow(), jb = jobsNow(), kinds = {};
    if (hub.storeUnreadable) problems.push('the hub store cannot be read — nothing is witnessed until an operator restores it');
    if (!hub.storeUnreadable && hub.readError) problems.push('the hub store cannot be read just now: ' + noPaths(hub.readError));
    if (hub.persistError) problems.push('the hub store refuses writes' + (hub.persistErrorSince ? ' since ' + new Date(hub.persistErrorSince).toISOString() : '') + ': ' + noPaths(hub.persistError));
    if (bk.on && bk.behind) problems.push('the backups are falling behind: facts have waited ' + bk.waitingMin + ' minutes for a snapshot and the newest is ' + (bk.ageMin == null ? 'missing' : bk.ageMin + ' minutes old'));
    if (bk.on && bk.failed) problems.push('the last backup attempt failed');
    if (mb != null && mb < 100) problems.push('the disk is nearly full: ' + mb + ' MB free');
    else if (mb != null && mb < 500) warnings.push('the disk is getting full: ' + mb + ' MB free');
    const open = alertList.list({ open: true, limit: 200 }); open.forEach(function (r) { kinds[r.kind] = (kinds[r.kind] || 0) + 1; });
    if (open.length) warnings.push(open.length + ' hub alert(s) for a person to look at (Admin → Devices)');
    if (alertList.saveError) warnings.push('the alert list could not be written to disk (kept in memory)');
    if (fd && !fd.off && (!fd.ok || fd.old)) warnings.push('the hourly compare: ' + (fd.stopped ? 'stopped' : fd.differences ? fd.differences + ' difference(s)' : !fd.ok ? 'not clean' : 'no run for 3 hours'));
    Object.keys(jb).forEach(function (k) { if (jb[k].late) warnings.push('the ' + k + ' timer has not run in 3 of its intervals'); });
    const lp = watch.loopState();
    if (lp.stallsToday >= OBS.STALLS_TO_ALERT) warnings.push('the hub froze for more than ' + Math.round(lp.stallMs / 1000) + ' s in ' + lp.stallsToday + ' minutes today (the longest ' + ((lp.worstToday ? lp.worstToday.maxMs : 0) / 1000).toFixed(1) + ' s) — no tablet is answered while it is frozen');
    if (bootInfo && bootInfo.slow) warnings.push('the hub took ' + (bootInfo.ms / 1000).toFixed(1) + ' s to start — over ' + Math.round(bootInfo.share * 100) + '% of the ' + Math.round(bootInfo.windowMs / 1000) + ' s a deploy waits for a new build');
    const mem = opts.memNow ? opts.memNow() : memNow(), mj = memWatch.judge(mem);
    const dep = memWatch.deploy(); if (dep) warnings.push('a deploy is running (build ' + (dep.rev || '?') + ', since ' + new Date(dep.at).toLocaleTimeString('en-US', { timeZone: SHOP.TIMEZONE, hour: 'numeric', minute: '2-digit' }) + '): the server\'s memory is shown but not judged until it ends — the hub\'s own memory still is');
    if (mj.pct >= 70) warnings.push(require('./memwatch').memoryWords(mem, mj) + ' (alerts at 70, 80 and 90%)');
    return { ok: problems.length === 0, live: true, build: servedBuild(), epoch: hub.epoch, head: hub.head, storeUnreadable: hub.storeUnreadable || null,
      store: { writable: !hub.persistError && !hub.storeUnreadable, refusingSince: hub.persistErrorSince || null }, backup: bk, diskFreeMB: mb, loop: lp, boot: bootInfo, memory: Object.assign({}, mem, { pct: mj.pct, by: mj.by, watch: memWatch.state() }), alerts: { open: open.length, kinds: kinds }, feed: fd, jobs: jobsPublic(jb), problems: problems, warnings: warnings };
  }
  /* @hub @watchdog — the hub's own memory */
  function memNow() { return require('./memwatch').readNow(); }
  /* @shadow @switch */
  function feedClosedHub() { return fs.existsSync(path.join(path.dirname(PHOTO_DIR), 'SWITCHED')) ? 'this system is the shop (the switch marker is there) — the copy from the older system is closed' : services.automation.on ? 'this system is the shop (the automatic work is on) — the copy from the older system is closed' : null; }
