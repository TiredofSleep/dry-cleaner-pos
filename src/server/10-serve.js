/* @hub @card @backup — finding the address, answering, and closing down (src/server/10-serve.js) */
    /* @card @storage — THE SHADOW FEED'S DOOR INTO THE VAULT */
    { method: 'POST', path: '/v2/admin/cards/vault', auth: 'operator', body: true, handler: function (url, req, res, j) {
      if (url === '/v2/admin/cards/vault' && feedClosedHub()) { send(res, 409, { refused: feedClosedHub() }); return; }
      if (url === '/v2/admin/cards/vault') {
        const out = { ok: true, put: 0, erased: 0, refused: [] };
        (Array.isArray(j.put) ? j.put : []).slice(0, 20000).forEach(function (x) { if (x && vault.put(String(x.cardId || ''), { token: x.token, exp: x.exp, custId: x.custId, store: x.store })) out.put++; else out.refused.push(String((x && x.cardId) || '?').slice(0, 64)); });
        (Array.isArray(j.erase) ? j.erase : []).slice(0, 20000).forEach(function (id) { if (vault.erase(String(id || ''))) out.erased++; });
        if (out.put || out.erased || out.refused.length) opLog('Card vault copied in', out.put + ' card(s) put in · ' + out.erased + ' erased · ' + out.refused.length + ' refused (counts only — never a card)', j);
        send(res, 200, out); return;
      }
    } },
    /* @card — the hourly compare's question */
    { method: 'POST', path: '/v2/admin/cards/hashes', auth: 'operator', body: true, handler: function (url, req, res, j) { send(res, 200, { ok: true, hashes: vault.hashes(), damaged: vault.damaged() }); return; } },
    /* @backup @hub — an OPERATOR runs a backup step now */
    { method: 'POST', path: '/v2/admin/offsite', auth: 'operator', body: true, handler: function (url, req, res, j) {
        const op = String(j.op || 'state');
        if (op === 'pack' || op === 'drill') {
          (op === 'pack' ? offsite.pack() : offsite.drill()).then(function (r) { send(res, 200, r); }, function (e) { send(res, 500, { ok: false, error: String((e && e.message) || e).slice(0, 300) }); }); return;
        }
        if (op === 'seal') { send(res, 200, { ok: true, seal: sealNow() }); return; }
        send(res, 200, { ok: true, health: backupHealth(), backup: offsite.backupState() }); return;
    } },
    /* @backup @fact — RESEED */
    { method: 'POST', path: '/v2/admin/reseed', auth: 'operator', body: true, handler: function (url, req, res, j) { const rs = hub.reseed(Array.isArray(j.facts) ? j.facts : Array.isArray(j.events) ? j.events : [], { by: String(j.by || 'operator').slice(0, 80) }); if (!rs.refused && (rs.admitted || rs.held || (rs.rejected || []).length)) opLog('Facts put back (reseed)', (rs.admitted || 0) + ' admitted · ' + (rs.held || 0) + ' held · ' + ((rs.rejected || []).length) + ' refused', j); send(res, rs.refused ? 503 : 200, Object.assign({ ok: !rs.refused }, rs)); return; } },
    { method: 'POST', path: '/v2/admin/enroll', auth: 'operator', body: true, handler: function (url, req, res, j) {
        let t = null; try { t = hub.enroll(j.station, { by: j.by || 'operator', rescue: j.rescue === true }); } catch (e) { send(res, 400, { refused: String(e.message) }); return; }
        if (!t) { send(res, 503, { refused: 'the hub could not make the enrolment durable — retry' }); return; }
        if (j.by) opLog(j.rescue === true ? 'Device rescue key made' : 'Device enrolled', String(j.station) + (j.rescue === true ? ' · it hands in its offline work; nobody is switched off' : ' · a new key (any older key of that name is switched off)'), j);
        send(res, 200, Object.assign({ ok: true, station: j.station, token: t }, j.rescue === true ? { rescue: true } : {})); return;
    } },
    { method: 'POST', path: '/v2/admin/qb-forget', auth: 'operator', body: true, handler: function (url, req, res, j) { const had = qbo.qbForget(); if (had) opLog('QuickBooks link cleared', 'the hub forgot its QuickBooks company and key — the next connect may name another company', j); send(res, 200, { ok: true, cleared: had }); } },
    { method: 'POST', path: '/v2/admin/revoke', auth: 'operator', body: true, handler: function (url, req, res, j) { const n = hub.revoke(j.station); if (n) opLog('Device revoked', String(j.station || '').slice(0, 64) + ' · ' + n + ' key' + (n === 1 ? '' : 's') + ' switched off', j); send(res, 200, { ok: true, revoked: n }); } }
  ];
  const server = http.createServer(function (req, res) {
    const url = String(req.url || '').split('?')[0];
    if (url.indexOf('/api/') === 0) {

      res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-dcpos-token');
      req.setEncoding('utf8');
      if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
      if (apiStranger(req, url)) {
        if (apiUnsigned(req, res, url)) return;
        apiBody(req, res, url).then(function (b) { if (!b.answered) dispatch(apiReplay(req, b.text), res, url); }).catch(function (e) { try { send(res, 500, { ok: false, error: 'hub error: ' + String((e && e.message) || e) }); } catch (_) {} });
        return;
      }
    }
    dispatch(req, res, url);
  });
  /* @hub @permission — the door table, in its order */
  function dispatch(req, res, url) {
    for (let i = 0; i < ROUTES.length; i++) {
      const r = ROUTES[i]; if (!doorMatches(r, req.method, url)) continue;
      if (r.body) { bodyDoor(r, url, req, res); return; }
      const ok = authorize(r, req, res, null); if (!ok) return;
      const answered = r.handler(url, req, res, null, ok.who);
      if (r.passOn && answered === false) continue;
      return;
    }
    unknownRoute(req, res);
  }
  /* @hub @sync */
  server.keepAliveTimeout = 130000;
  server.headersTimeout = 135000;
  server.requestTimeout = 140000;
  return new Promise(function (resolve, reject) {
    server.once('error', function (e) { if (store && !opts.store) store.close(); reject(e); });
    server.listen(opts.port || 0, opts.host || '127.0.0.1', function () {
      const host = opts.host || '127.0.0.1', port = server.address().port;
      bootInfo = OBS.bootFor(bootStart, Date.now());
      if (bootInfo.slow) tellOnce({ key: 'boot-slow:' + OBS.dayOf(Date.now()), kind: 'boot-slow', note: OBS.sayBoot(bootInfo) });
      resolve({ url: 'http://' + host + ':' + port, port: port, work: work, hub: hub, store: store, server: server, automation: services.automation, flushHeld: flushHeld, gate: gate, mail: mail, dupAlarm: dupAlarm, funding: funding, qbo: qbo, backups: backups, offsite: offsite, chain: chain, backupTick: backupTick, sealNow: sealNow, anchor: anchor, jobs: jobs, vault: vault, cardsFold: cardsFold, reads: { texts: textsNow, orders: ordersNow, money: moneyNow, optout: optoutNow, track: services.reads.track, books: services.reads.books }  , cardPay: payInternal, cardWatch: cardWatchTick  , links: links, doorStats: function () { return Object.assign({}, inflight); }, doorTable: ROUTES  ,
        notify: hubNotify, tabletFaults: faults  , watch: watch, timers: jobsNow, runTimer: function (n) { const f = timedJobs[n]; if (f) f(); return !!f; }, boot: function () { return bootInfo; }, health: healthNow, cardKit: cardKit, cardRecovered: cardRecovered,
        close: function () { conflictsBeforeStop(); endRun(); if (alarmBoot) clearTimeout(alarmBoot); if (jobsBoot) clearTimeout(jobsBoot);
          [autoTimer, linkTimer, bkTimer, fundTimer, dupTimer, flushTimer, combineTimer, jobsTimer, sweepTimer, watchCardTimer, memTimer, osTimer, watchTimer].forEach(stopEvery);
          links.stop(); return offsite.close().then(function () { return new Promise(function (ok) {
          server.close(function () { if (store && !opts.store) store.close(); ok(); });
          if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
        }); }); } });
    });
  });
}

module.exports = { newCardId: newCardId, TIMER_TURNS: TIMER_TURNS, every: every, stopEvery: stopEvery, startHubServer: startHubServer, MAX_BODY: MAX_BODY, DOOR: DOOR, switchSummary: switchSummary, readBuild: readBuild, stationSend: stationSend, stationSendWire: stationSendWire };

if (require.main === module) {
  /* @hub @error */
  const BOOT_AT = Date.now() - Math.round(process.uptime() * 1000);
  const guard = require('./obswatch').processGuard().install(process);
  process.env.TZ = SHOP.TIMEZONE;
  const arg = function (k, d) { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const db = arg('--db', null), port = Number(arg('--port', 8790)), host = arg('--host', '127.0.0.1'), devMode = process.argv.indexOf('--dev') >= 0;
  const noTimer = process.argv.indexOf('--no-timer') >= 0;
  /* @hub @startup */
  (function () {
    const env = process.env, limit = Math.round(require('v8').getHeapStatistics().heap_size_limit / 1048576), con = typeof process.constrainedMemory === 'function' ? process.constrainedMemory() : 0;
    const mb = Math.round(Math.min(require('os').totalmem(), con > 0 ? con : Infinity) / 1048576);
    if (env.DCPOS_V2_MEMWATCH !== 'on' || env.DCPOS_V2_HEAP_SET || noTimer || typeof process.execve !== 'function' || mb * 0.75 <= limit) return;
    const want = Math.floor(mb * 0.93); console.log('  this server has ' + mb + ' MB and the hub was started with ' + limit + ' MB: starting again with ' + want + ' MB');
    try { process.execve(process.execPath, [process.execPath, '--max-old-space-size=' + want].concat(process.execArgv.filter(function (a) { return a.indexOf('--max-old-space-size') !== 0; }), process.argv.slice(1)), Object.assign({}, env, { DCPOS_V2_HEAP_SET: '1' })); } catch (e) { console.log('  ⚠ it could not start itself again: ' + e.message); }
  })();
  if (db) { const st = require('./ownerdoors').applyStopped(process.env, process.env.DCPOS_V2_DATA || path.dirname(db)), off = Object.keys(st); if (off.length) console.log('  ⏸ stopped from a tablet (Admin → Integrations turns it on again): ' + (st.unreadable ? 'the list of stopped switches cannot be read (' + st.unreadable + '), so all four are off' : off.join(', '))); }
  let stop = null;
  if (!db) { console.error('usage: node hub/server.js --db <file.db> [--port 8790] [--host 127.0.0.1] [--no-timer]   (admin key: DCPOS_V2_ADMIN_KEY)'); process.exit(2); }
  startHubServer({ db: db, port: port, host: host, dev: devMode, noTimer: noTimer, restart: process.env.INVOCATION_ID && !noTimer ? function () { if (stop) stop(); } : null, notify: function (a) { console.log('  ⚠ ' + a.kind + ': ' + (a.note || '')); },
    bootStartAt: BOOT_AT, watch: process.env.DCPOS_V2_WATCH !== 'off' })
    .then(function (s) {
      guard.attach(s.notify);
      console.log('v2 hub on ' + s.url + ' · store ' + db + ' · epoch ' + s.hub.epoch + ' · head ' + s.hub.head + (noTimer ? ' · timers off (a trial start: no backup, alarm, job or sweep runs)' : '') + (process.env.DCPOS_V2_ADMIN_KEY ? '' : ' · ⚠ no DCPOS_V2_ADMIN_KEY: operator routes closed'));
      const bt = s.boot(); if (bt) console.log('  started in ' + (bt.ms / 1000).toFixed(1) + ' s (a deploy waits ' + Math.round(bt.windowMs / 1000) + ' s; said as an alert past ' + Math.round(bt.limitMs / 1000) + ' s)');
      const sw = switchSummary(process.env); console.log('  build ' + readBuild() + ' · switches: ' + sw.line); sw.problems.forEach(function (p) { console.log('  ⚠ ' + p); });
      let going = false; stop = function () { if (going) return; going = true; s.work.close(); s.work.idle(20000).then(function (all) { if (!all) console.log('  ⚠ stopped with work still open'); return s.close(); }).then(function () { process.exit(0); }); };
      process.on('SIGTERM', stop); process.on('SIGINT', stop);
    })
    .catch(function (e) { console.error('v2 hub did not start: ' + e.message); process.exit(1); });
}
