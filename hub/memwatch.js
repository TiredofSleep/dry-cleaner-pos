'use strict';
const SHOP = require('../core/shop');
const fsM = require('fs'), pathM = require('path'), osM = require('os'), v8M = require('v8');
const MB = 1048576;
const LEVELS = [
  { pct: 90, kind: 'memory-critical', hold: 2 },
  { pct: 80, kind: 'memory-high', hold: 3 },
  { pct: 70, kind: 'memory', hold: 3 },
];
const REARM = 10, HISTORY_EVERY = 10, HISTORY_KEEP = 8 * 144, CEILING_SHARE = 0.75;

/* @hub @watchdog — "Key */
function parseKb(text) {
  const out = {};
  String(text || '').split('\n').forEach(function (l) { const i = l.indexOf(':'); if (i < 1) return; const n = parseInt(l.slice(i + 1), 10); if (isFinite(n)) out[l.slice(0, i).trim()] = n; });
  return out;
}
/* @hub @watchdog — a number of MB to one decimal */
function mb1(n) { return Math.round(Number(n) * 10) / 10; }
/* @hub @watchdog — the hub's memory and the machine's, now */
function readNow() {
  const hs = v8M.getHeapStatistics(), mu = process.memoryUsage();
  let mi = {}, ss = {};
  try { mi = parseKb(fsM.readFileSync('/proc/meminfo', 'utf8')); } catch (e) { mi = {}; }
  try { ss = parseKb(fsM.readFileSync('/proc/self/status', 'utf8')); } catch (e) { ss = {}; }
  const total = mi.MemTotal != null ? mi.MemTotal / 1024 : osM.totalmem() / MB, avail = mi.MemAvailable != null ? mi.MemAvailable / 1024 : osM.freemem() / MB;
  return { heapMB: Math.round(hs.used_heap_size / MB), limitMB: Math.round(hs.heap_size_limit / MB), rssMB: Math.round(mu.rss / MB), externalMB: Math.round((mu.external || 0) / MB),
    swapMB: ss.VmSwap != null ? Math.round(ss.VmSwap / 1024) : null, machineMB: Math.round(total), availMB: Math.round(avail),
    swapTotalMB: mi.SwapTotal != null ? Math.round(mi.SwapTotal / 1024) : null, swapFreeMB: mi.SwapFree != null ? Math.round(mi.SwapFree / 1024) : null };
}
/* @hub @watchdog — how full memory is, in percent of the most it can have */
function judge(m, useMachine) {
  m = m || {};
  const heapPct = m.limitMB > 0 ? m.heapMB / m.limitMB * 100 : 0;
  const machinePct = useMachine && m.machineMB > 0 && m.availMB != null ? (m.machineMB - m.availMB) / m.machineMB * 100 : null;
  const byMachine = machinePct != null && machinePct > heapPct;
  return { pct: mb1(byMachine ? machinePct : heapPct), by: byMachine ? 'machine' : 'heap', heapPct: mb1(heapPct), machinePct: machinePct == null ? null : mb1(machinePct) };
}
const DEPLOY_MARKER = 'deploy-running.json', DEPLOY_HOLD_MS = 2 * 3600 * 1000, AHEAD_MS = 5 * 60 * 1000;
/* @hub @watchdog @deploy — the deploy running now */
function deployMarker(file, now) {
  if (!file) return null;
  let d = null; try { d = JSON.parse(fsM.readFileSync(file, 'utf8')); } catch (e) { return null; }
  if (!d || typeof d !== 'object' || !Number.isFinite(d.at)) return null;
  if (now - d.at >= DEPLOY_HOLD_MS || d.at - now > AHEAD_MS) return null;
  return { at: d.at, rev: String(d.rev || '').slice(0, 40) };
}
/* @hub @watchdog — the biggest process on the machine that is not the hub */
function topOther(procDir, selfPid) {
  procDir = procDir || '/proc'; selfPid = selfPid == null ? process.pid : selfPid;
  let best = null, ids = [];
  try { ids = fsM.readdirSync(procDir).filter(function (n) { return /^\d+$/.test(n) && Number(n) !== selfPid; }); } catch (e) { return null; }
  ids.forEach(function (id) {
    let st = null; try { st = fsM.readFileSync(pathM.join(procDir, id, 'status'), 'utf8'); } catch (e) { return; }
    const kb = parseKb(st), rss = kb.VmRSS; if (!(rss > 0) || (best && rss <= best.kb)) return;
    const name = ((/^Name:\s*(.+)$/m.exec(st) || [])[1] || '?').trim().slice(0, 40);
    let unit = ''; try { const cg = fsM.readFileSync(pathM.join(procDir, id, 'cgroup'), 'utf8'), m = /([\w@.-]+\.(service|scope))\s*$/m.exec(cg); unit = m ? m[1].slice(0, 60) : ''; } catch (e) { unit = ''; }
    best = { pid: Number(id), name: name, unit: unit, kb: rss };
  });
  return best ? { pid: best.pid, name: best.name, unit: best.unit, rssMB: Math.round(best.kb / 1024) } : null;
}
/* @hub @watchdog — which memory a reading judged, in words, with both figures */
function memoryWords(m, j) {
  if (j.by === 'machine') return 'the server\'s memory is ' + Math.round(j.pct) + '% in use — the whole machine the hub runs on, not the hub\'s own: the server has ' + m.availMB + ' of its ' + m.machineMB + ' MB free, and the hub itself is using ' + m.heapMB + ' of its ' + m.limitMB + ' MB of memory';
  return 'the hub\'s own memory is at ' + Math.round(j.pct) + '% of the most it can have — the hub is using ' + m.heapMB + ' of its ' + m.limitMB + ' MB of memory' + (j.machinePct != null ? '; the server has ' + m.availMB + ' of its ' + m.machineMB + ' MB free' : '');
}
/* @hub @watchdog — the words a person reads for a reading */
function sayMemory(m, j, kind, other) {
  const words = memoryWords(m, j), what = words.charAt(0).toUpperCase() + words.slice(1) + (m.swapMB ? ' (' + m.swapMB + ' MB of the hub pushed out to swap)' : '') + '.' +
    (j.by === 'machine' && other ? ' The biggest other process on the server: ' + other.name + (other.unit ? ' (' + other.unit + ')' : '') + ', pid ' + other.pid + ', using ' + other.rssMB + ' MB.' : '');
  if (kind === 'memory-critical') return what + ' It will run out soon. Restart the hub (the shop keeps working on the tablets and they catch up) and tell Claude — something is holding memory it should let go.';
  if (kind === 'memory-high') return what + ' A person should look today: if it keeps climbing it runs out tonight. A restart clears it; the climb itself is the thing to fix.';
  return what + ' Nothing is wrong yet — it is said now so a climb is seen early (memory-history.jsonl beside the data has the curve).';
}

/* @hub @watchdog — the watch */
function memwatchFor(o) {
  o = o || {};
  const read = o.read || readNow, notify = o.notify || function () {}, nowFn = o.now || Date.now, useMachine = o.useMachine !== false;
  const historyFile = o.dataDir ? pathM.join(o.dataDir, 'memory-history.jsonl') : null, markerFile = o.markerDir ? pathM.join(o.markerDir, DEPLOY_MARKER) : null;
  const other = o.topOther || function () { return topOther(); };
  /* @hub @watchdog @deploy — the deploy running now, by its marker */
  const deployNow = function (t) { return deployMarker(markerFile, t == null ? nowFn() : t); };
  /* @hub @watchdog — the reading judged */
  const judgeNow = function (m, dep) { const j = judge(m, useMachine); if (!dep || j.machinePct == null) return j; const h = judge(m, false); return { pct: h.pct, by: 'heap', heapPct: h.heapPct, machinePct: j.machinePct, deploy: true }; };
  const streak = {}, armed = {}; LEVELS.forEach(function (L) { streak[L.kind] = 0; armed[L.kind] = true; });
  let ticks = 0, last = null, peak = null;
  const dayOf = function (t) { return new Date(t).toLocaleDateString('en-CA', { timeZone: SHOP.TIMEZONE }); };
  /* @hub @watchdog — one line of numbers into the history */
  function remember(t, m, j, dep) {
    if (!historyFile) return;
    try {
      fsM.appendFileSync(historyFile, JSON.stringify({ at: t, pct: j.pct, by: j.by, heapMB: m.heapMB, limitMB: m.limitMB, rssMB: m.rssMB, externalMB: m.externalMB, swapMB: m.swapMB, machineMB: m.machineMB, availMB: m.availMB, deploy: dep ? true : undefined }) + '\n', { mode: 0o600 });
      if (ticks % (HISTORY_EVERY * 144) === 0) {
        const lines = fsM.readFileSync(historyFile, 'utf8').split('\n').filter(Boolean);
        if (lines.length > HISTORY_KEEP) { const tmp = historyFile + '.tmp'; fsM.writeFileSync(tmp, lines.slice(-HISTORY_KEEP).join('\n') + '\n', { mode: 0o600 }); fsM.renameSync(tmp, historyFile); }
      }
    } catch (e) {}
  }
  /* @hub @watchdog — one reading */
  function tick() {
    let m, j, t;
    let dep = null; try { t = nowFn(); m = read(); dep = deployNow(t); j = judgeNow(m, dep); } catch (e) { return null; }
    ticks++; last = { at: t, m: m, j: j, deploy: dep };
    if (!peak || peak.day !== dayOf(t) || j.pct > peak.pct) peak = { day: dayOf(t), at: t, pct: j.pct, heapMB: m.heapMB, availMB: m.availMB };
    const raised = [];
    LEVELS.forEach(function (L) {
      if (j.pct >= L.pct) streak[L.kind]++; else streak[L.kind] = 0;
      if (j.pct < L.pct - REARM) armed[L.kind] = true;
    });
    for (let i = 0; i < LEVELS.length; i++) {
      const L = LEVELS[i];
      if (streak[L.kind] >= L.hold && armed[L.kind]) {
        let big = null; if (j.by === 'machine') { try { big = other(); } catch (e) { big = null; } }
        try { notify({ key: L.kind + ':' + dayOf(t), kind: L.kind, note: sayMemory(m, j, L.kind, big), pct: j.pct, heapMB: m.heapMB, limitMB: m.limitMB, availMB: m.availMB, machineMB: m.machineMB }); } catch (e) {}
        raised.push(L.kind);
        for (let k = i; k < LEVELS.length; k++) armed[LEVELS[k].kind] = false;
        break;
      }
    }
    if (ticks % HISTORY_EVERY === 1) remember(t, m, j, dep);
    return { pct: j.pct, by: j.by, raised: raised, deploy: !!dep };
  }
  /* @hub @watchdog — at the start */
  function checkCeiling() {
    let m; try { m = read(); } catch (e) { return null; }
    if (!(m.machineMB > 0 && m.limitMB > 0) || m.limitMB >= m.machineMB * CEILING_SHARE) return null;
    const a = { key: 'config:memory-ceiling', kind: 'config', note: 'The hub may use only ' + m.limitMB + ' MB of memory on a server with ' + m.machineMB + ' MB — it would fall over with memory to spare. Set --max-old-space-size in setup/dcpos-hub.service to the server\'s memory and deploy.' };
    try { notify(a); } catch (e) {}
    return a;
  }
  /* @hub @watchdog */
  function state() {
    if (!last) return null;
    let level = null; for (let i = 0; i < LEVELS.length; i++) if (last.j.pct >= LEVELS[i].pct) { level = LEVELS[i].kind; break; }
    return { pct: last.j.pct, by: last.j.by, level: level, at: last.at, deploy: last.deploy || null, peakToday: peak && peak.day === dayOf(nowFn()) ? { pct: peak.pct, at: peak.at, heapMB: peak.heapMB } : null };
  }
  return { tick: tick, state: state, judge: function (m) { return judgeNow(m, deployNow()); }, deploy: function () { return deployNow(); }, checkCeiling: checkCeiling, historyFile: historyFile, say: sayMemory };
}

module.exports = { memwatchFor: memwatchFor, readNow: readNow, judge: judge, parseKb: parseKb, memoryWords: memoryWords, sayMemory: sayMemory, deployMarker: deployMarker, topOther: topOther, DEPLOY_MARKER: DEPLOY_MARKER, DEPLOY_HOLD_MS: DEPLOY_HOLD_MS, LEVELS: LEVELS, REARM: REARM, CEILING_SHARE: CEILING_SHARE };
