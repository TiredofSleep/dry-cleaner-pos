/* @hub @card @money — the rest of the list of addresses the hub answers (src/server/09-routes-2.js) */
    /* @card @money @hub @admin */
    { method: 'POST', path: '/v2/card-log', auth: 'device|operator', refuse: [403, { refused: 'an enrolled tablet or the operator key is required' }], body: true, handler: function (url, req, res, j) { const r = cardKit().cardLogRead({ status: j.status, last4: j.last4, brand: j.brand, dev: j.dev, since: j.since, limit: j.limit }); send(res, 200, { ok: true, rows: noTokens(r.rows || []), exists: !!r.exists, truncated: !!r.truncated, error: r.error }); return; } },
    { method: 'POST', path: '/v2/dupscan', auth: 'device|operator', refuse: [403, { refused: 'an enrolled tablet or the operator key is required' }], body: true, handler: function (url, req, res, j) {
      if (j.run) { Promise.resolve(dupAlarm.dupChargeAlarmRun({ dryRun: String(j.run) !== 'email', recentDays: Math.min(60, Number(j.days) || 0) || undefined })).then(function (r) { send(res, 200, r); }, function (e) { send(res, 200, { ok: false, error: String((e && e.message) || e) }); }); return; }
      const db = require('./dupalarm').v1DbFrom(hub.facts()), full = dupAlarm.dupChargeScanFull(db);
      send(res, 200, { ok: true, allDuplicates: full.dupes, equalBags: full.equalBags, newLast2Days: dupAlarm.dupChargeNew(db, dupAlarm.dupAlarmState(), 2) });
    } },
    { method: 'POST', path: '/v2/receive', auth: 'own', judge: 'the hub itself: hub.receive answers an unknown, revoked or ended key with its refusal (the sync\'s own words, which the tablet reads)', body: true, handler: function (url, req, res, j) {
      if (url === '/v2/receive' && j.station === 'v1-shadow' && feedClosedHub()) { send(res, 200, { epoch: hub.epoch, refused: feedClosedHub() }); return; }
      if (url === '/v2/receive') { let rr; try { rr = hub.receive(j); } catch (e) { syncSeen('push', j.token, null); throw e; } syncSeen('push', j.token, rr);   send(res, 200, rr); return; }
    } },
    { method: 'POST', path: '/v2/setup-code', auth: 'own', door: 'setup-code', judge: 'setup.mint: a connected tablet, never a rescue key (hub/setupcodes.js); and the PIN door, which the operator\'s key stands in for', body: true, handler: function (url, req, res, j) {
        const ds = hub.allowedDevice(j.token), gs = j.grant; delete j.grant;
        if (ds && !ds.rescue && !adminOk(req)) {
          const dc = doors.check('setup-code', gs, ds.station, {}); if (!dc.ok) { send(res, 403, { ok: false, refused: true, pin: true, error: dc.refused }); return; }
          if (dc.who) j.by = dc.who.name;
        }
        setup.mint(j, res); return;
    } },
    { method: 'POST', path: '/v2/setup-claim', auth: 'none', body: true, handler: function (url, req, res, j) { setup.claim(j, req, res); return; } },
    { method: 'POST', path: '/v2/pull', auth: 'own', judge: 'the hub itself: hub.pull answers an unknown, revoked or ended key with its refusal', body: true, handler: function (url, req, res, j) { let pa; try { pa = hub.pull(j.token, j.cursor, j.epoch, j.limit, typeof j.at === 'string' ? j.at : undefined, j.info); } catch (e) { syncSeen('pull', j.token, null); throw e; } syncSeen('pull', j.token, pa);
        sendZ(req, res, 200, Object.assign(pa, { build: servedBuild(), reloadAt: RELOAD.at || 0, band: bandFor(j.token), scope: scopeFor(j.token) })); return; } },
    { method: 'POST', path: '/v2/owner/restart', auth: 'grant', door: 'hub-restart', body: true, handler: function (url, req, res, j, dr) { send(res, 200, ownerDoors.restart(j, dr)); return; } },
    { method: 'POST', path: '/v2/owner/cut-off', auth: 'grant', door: 'device-off', body: true, handler: function (url, req, res, j, dr) { send(res, 200, ownerDoors.cutOff(j, dr)); return; } },
    { method: 'POST', path: '/v2/owner/switch', auth: 'grant', door: 'switch', body: true, handler: function (url, req, res, j, dr) { send(res, 200, ownerDoors.stop(j, dr)); return; } },
    { method: 'POST', path: '/v2/customers-in', auth: 'grant', door: 'customers-in', body: true, handler: function (url, req, res, j, dr) { send(res, 200, require('./customersin').add(j, dr, { hub: hub, doors: doors, record: services.recordWhole, log: doorLog })); return; } },
    { method: 'POST', path: '/v2/customers-back', auth: 'grant', door: 'customers-in', body: true, handler: function (url, req, res, j, dr) { send(res, 200, require('./customersin').back(j, dr, { hub: hub, doors: doors, record: services.recordWhole, log: doorLog })); return; } },
    { method: 'POST', path: '/v2/reload-all', auth: 'grant', door: 'reload', body: true, handler: function (url, req, res, j, dr) {
        const rd = doors.check('reload', j.grant, dr.station, {}); if (!rd.ok) { send(res, 200, { ok: false, refused: rd.refused, error: rd.refused, pin: true, door1093: 'reload' }); return; }
        RELOAD = { at: Date.now(), by: String((rd.who && rd.who.name) || j.by || dr.station || '').slice(0, 60), note: String(j.note || '').slice(0, 200) };
        if (!saveReload()) { send(res, 500, { ok: false, error: 'the hub could not keep the request' }); return; }
        console.log('  🔄 RELOAD REQUESTED by ' + (RELOAD.by || '?') + ' — every station whose page is older than now will update on its next sync'); send(res, 200, { ok: true, at: RELOAD.at }); return;
    } },
    { method: 'POST', path: '/v2/sms', auth: 'device', door: ['text-new', 'text-many'], body: true, handler: function (url, req, res, j, d) { smsRoute(j, function (code, obj) { send(res, code, obj); }, d); return; } },
    { method: 'POST', path: '/v2/sms/broadcast', auth: 'grant', door: 'broadcast', body: true, handler: function (url, req, res, j, d) { broadcastRoute(j, function (code, obj) { send(res, code, obj); }, d); return; } },
    { method: 'POST', path: ['/v2/photo', '/v2/photo/get'], auth: 'device', body: true, handler: function (url, req, res, j, dp) {
        if (url === '/v2/photo') {
          const pd = dataUrlParts(j.data, PHOTO_HEAD, PHOTO_BAD); if (!pd) { send(res, 200, { ok: false, error: 'not a base64 image' }); return; }
          const m = [null, pd.type, pd.body];
          const ext = /png/i.test(m[1]) ? 'png' : 'jpg', id = 'ph_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9) + '.' + ext;
          const pbuf = Buffer.from(m[2], 'base64'), uc = uploads.check(dp.station, 'photo', pbuf.length);
          if (!uc.ok) { send(res, 200, { ok: false, error: uc.error, refused: uc.error, cap1095: uc.why }); return; }
          try { fs.mkdirSync(PHOTO_DIR, { recursive: true }); fs.writeFileSync(path.join(PHOTO_DIR, id), pbuf); uploads.kept(dp.station, 'photo', pbuf.length); photoLedger.photoMetaAdd(id, pbuf.length, dp.station); /* @garment */ send(res, 200, { ok: true, id: id }); } catch (e) { send(res, 500, { ok: false, error: String(e.message) }); }
          return;
        }
        const pid = path.basename(String(j.id || '')); if (!/^(ph_[a-z0-9]+|[0-9a-f]{32})\.(jpg|png)$/i.test(pid)) { send(res, 404, { ok: false, error: 'not found' }); return; }
        const tryRead = function (dirs) { const d = dirs.shift(); if (!d) { send(res, 404, { ok: false, error: 'not found' }); return; } fs.readFile(path.join(d, pid), function (err, data) { if (err) { tryRead(dirs); return; } send(res, 200, { ok: true, type: /png$/i.test(pid) ? 'image/png' : 'image/jpeg', data: data.toString('base64') }); }); };
        tryRead([PHOTO_DIR].concat(V1_PHOTO_DIR ? [V1_PHOTO_DIR] : [])); return;
    } },
    { method: 'POST', path: ['/v2/file', '/v2/file/get'], auth: 'device', body: true, handler: function (url, req, res, j, dp) {
        boardSweep();
        if (url === '/v2/file') {
          const fd = fileFromData(j.data); if (fd.error) { send(res, 200, { ok: false, error: fd.error }); return; }
          const fc = uploads.check(dp.station, 'file', fd.buf.length); if (!fc.ok) { send(res, 200, { ok: false, error: fc.error, refused: fc.error, cap1095: fc.why }); return; }
          try { const id = fileKeep(fd, j.shelf === true); uploads.kept(dp.station, 'file', fd.buf.length); send(res, 200, { ok: true, id: id, bytes: fd.buf.length }); } catch (e) { send(res, 500, { ok: false, error: String(e.message) }); }
          return;
        }
        const sid = path.basename(String(j.id || ''));
        if (shelfA.SHELF_FILE.test(sid)) {
          const on = (hub.view('shelf').live || []).filter(function (it) { return it.fileId === sid; })[0];
          try { tabletTrail([{ kind: 'board-file', what: ((on ? 'read ' : 'refused ') + sid + ' · shelf' + (on ? ' ' + on.id : '')).slice(0, 120), ws: dp.station }], dp.station); } catch (e) {   }
          if (!on) { send(res, 404, { ok: false, error: 'not found — it is not on 📄 Signs & forms (taken off, or never put on)' }); return; }
          fs.readFile(path.join(SHELF_DIR, sid), function (err, data) { if (err) { send(res, 404, { ok: false, error: 'not found — the file is not on the hub' }); return; } send(res, 200, { ok: true, type: /pdf$/.test(sid) ? 'application/pdf' : /png$/.test(sid) ? 'image/png' : 'image/jpeg', data: data.toString('base64') }); });
          return;
        }
        const fid = path.basename(String(j.id || '')); if (!supportA.FILE.test(fid)) { send(res, 404, { ok: false, error: 'not found' }); return; }
        let holder = null, fpost = null; const hlcM = require('../core/hlc');
        (hub.view('support').list || []).forEach(function (t) { (t.posts || []).forEach(function (x) { if ((x.files || []).some(function (f) { return f.id === fid; }) && (!fpost || (x.hlc && fpost.hlc && hlcM.compare(x.hlc, fpost.hlc) < 0))) { holder = t; fpost = x; } }); });
        if (!holder) { send(res, 404, { ok: false, error: 'not found — printed, its thread marked done, or never sent' }); return; }
        const to = holder.to || 'owner', stv = j.grant && pinGrants ? hub.view('staff') : null;
        let who = null; if (stv && stv.byId) { const w = stv.byId.get(String(j.grant.emp)) || null; if (w && w.active !== false && !pinGrants.door(j.grant, dp.station, w)) who = w; }
        const reports = !!(who && require('../core/staff').can(who, 'reports', stv.rolePerms));
        let sc = hub.scopeOf(dp.station); if (sc == null) { const cs = String(j.store == null ? '' : j.store); if (cs === 'all') sc = 'all'; else if (/^[1-9][0-9]?$/.test(cs)) sc = Number(cs); }
        const own = function (x) { return !!x && !!x.actor && !!who && x.actor === String(who.id); };
        const tabletPosted = holder.ws === dp.station || fpost.ws === dp.station, ticket = to === 'owner' && !holder.desk;
        const named = !!who && supportA.inThread(holder, who.id), withIds = holder.with || [];
        const mayRead = reports || to === 'all' || (ticket ? (own((holder.posts || [])[0]) || own(fpost) || (withIds.length > 0 && named)) : to === 'owner' ? false : (!!who && withIds.indexOf(String(who.id)) >= 0) || (/^claude/.test(to) ? tabletPosted : (tabletPosted || sc === 'all' || String(sc) === to.slice(6))));
        const byWho = who ? ' · ' + String(who.name || who.id).slice(0, 40) : '';
        if (!mayRead) { try { tabletTrail([{ kind: 'board-file', what: ('refused ' + fid + ' · thread ' + holder.id + byWho).slice(0, 120), ws: dp.station }], dp.station); } catch (e) {   }
          if (!who) { send(res, 404, { ok: false, need: 'pin', error: 'This file opens with a PIN typed now — the person who wrote the ticket, a person in the thread, or the owner or a manager' }); return; }
          send(res, 404, { ok: false, error: 'This file is not for ' + String(who.name || 'you') + ' — it opens for the person who wrote the ticket, the people in the thread, the store it was sent to, or the owner or a manager' }); return; }
        try { tabletTrail([{ kind: 'board-file', what: ('read ' + fid + ' · thread ' + holder.id + byWho).slice(0, 120), ws: dp.station }], dp.station); } catch (e) {   }
        fs.readFile(path.join(BOARD_DIR, fid), function (err, data) { if (err) { send(res, 404, { ok: false, error: 'not found — printed, or its thread was marked done' }); return; } send(res, 200, { ok: true, type: /pdf$/.test(fid) ? 'application/pdf' : /png$/.test(fid) ? 'image/png' : 'image/jpeg', data: data.toString('base64') }); });
        return;
    } },
    { method: 'POST', path: '/v2/dropbox/boxes', auth: 'device', body: true, handler: function (url, req, res, j) { send(res, 200, { ok: true, boxes: drop.DROPBOXES }); return; } },
    { method: 'POST', path: '/v2/reprice-check', auth: 'device', judge: 'hub/authority.js repriceWhy: the tablet\'s own re-price rule (core/detailedit.js setFixWhy) on the hub\'s floor, the person\'s un-rack right, the total it was priced from', body: true, handler: function (url, req, res, j) {
        if (!hub.view) { send(res, 200, { ok: false, refused: true, error: 'the hub cannot read its floor right now — nothing was changed; re-price later, or choose Garment card only' }); return; }
        const why = require('./authority').repriceWhy({ orderId: String(j.orderId || '').slice(0, 64), was: Number(j.was), readyAt: j.readyAt == null ? null : Number(j.readyAt), actor: String(j.actor || '').slice(0, 64) }, null, { live: function (a) { return hub.view(a); }, view: function (a) { return hub.view(a); } }, hub.view('staff'));
        send(res, 200, why ? { ok: false, refused: true, error: why } : { ok: true }); return;
    } },
    { method: 'POST', path: '/v2/reminders/run', auth: 'device', judge: 'hub/services.js remindersBy: the person named has the reports right; texting on and not stopped, an open day; what is due is the hub\'s own plan, each mark used once', body: true, handler: function (url, req, res, j) {
        send(res, 200, services.automation.remindersBy({ actor: String(j.actor || '').slice(0, 64), look: j.look === true, smsOn: !!sms.on })); return; } },
    { method: 'POST', path: ['/v2/client-error', '/v2/client-errors'], auth: 'device', body: true, handler: function (url, req, res, j, de) {
        if (url === '/v2/client-error') { const er = Array.isArray(j.rows) ? j.rows : [], tl = tabletLog(de.station, 'errors', function () { return errs.errAppend(er, de.station); }, errs.wrote), stored = tl.why ? 0 : tl.out; if (faults) { try { faults.errors(de.station, er); } catch (e) {} }
          send(res, 200, tl.why ? { ok: true, stored: 0, kept: 0, refused1095: tl.why } : { ok: true, stored: stored }); return; }
        const out = errs.errRead({ limit: Number(j.limit) || 100, since: Number(j.since) || 0 }); send(res, 200, { ok: true, total: out.total, groups: out.groups }); return;
    } },
    { method: 'POST', path: '/v2/trail', auth: 'device', body: true, handler: function (url, req, res, j, dt) {
        if (j.op === 'read') { const tr = trail.trailRead({ hsl: j.hsl, order: j.order, cid: j.cid, emp: j.emp, kind: j.kind, q: j.q, since: j.since, limit: j.limit, path: j.path === true });     send(res, 200, { ok: true, rows: tr.rows, exists: !!tr.exists, truncated: !!tr.truncated, error: tr.error }); return; }
        const tl = tabletLog(dt.station, 'trail', function () { return trail.trailAppend(Array.isArray(j.rows) ? j.rows : [], dt.station); }, trail.wrote);
        send(res, 200, tl.why ? { ok: true, kept: 0, refused1095: tl.why } : { ok: true, kept: tl.out }); return;
    } },
    { method: 'POST', path: '/v2/qb', auth: 'device|operator', door: 'qb-connect', body: true, handler: function (url, req, res, j, dq) {
        if (String(j.what) === 'connect' && !(dq && dq.station === 'operator')) { const qc = doors.check('qb-connect', j.grant, dq.station, {}); if (!qc.ok) { send(res, 200, { ok: false, refused: qc.refused, error: qc.refused, pin: true, door1093: 'qb-connect' }); return; } }
        if (String(j.what) === 'lines') {
          const okd = function (x) { return x != null && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(x)) ? String(x) : null; };
          qbo.qbLines(okd(j.start), okd(j.end)).then(function (r) { send(res, 200, r); }).catch(function (e) { send(res, 200, { ok: false, error: String((e && e.message) || e) }); }); return;
        }
        const wq = ['connect', 'status', 'pull', 'reconcile'].indexOf(String(j.what)) >= 0 ? String(j.what) : 'status', qq = [];
        ['start', 'end'].forEach(function (k) { if (j[k] != null && /^[0-9-]{10}$/.test(String(j[k]))) qq.push(k + '=' + j[k]); });
        if (qbo.qbRoute('/api/qb/' + wq + (qq.length ? '?' + qq.join('&') : ''), { method: 'GET', headers: { accept: 'application/json' } }, res) === false) send(res, 404, { refused: 'no such QuickBooks view' }); return;
    } },
    { method: 'POST', path: '/v2/funding', auth: 'device', body: true, handler: function (url, req, res, j) {
        const which = ['status', 'pull', 'reconcile', 'txreconcile'].indexOf(String(j.what)) >= 0 ? String(j.what) : 'status', qs = [];
        ['start', 'end', 'run'].forEach(function (k) { if (j[k] != null && /^[0-9a-z-]{1,12}$/i.test(String(j[k]))) qs.push(k + '=' + encodeURIComponent(String(j[k]))); });
        if (funding.fundingRoute('/api/cp/funding/' + which + (qs.length ? '?' + qs.join('&') : ''), { method: 'GET' }, res) === false) send(res, 404, { refused: 'no such funding view' }); return;
    } },
    { method: 'POST', path: '/v2/email', auth: 'device', door: ['email-new', 'email-many'], body: true, handler: function (url, req, res, j, dp) {
        if (j.op === 'verify') { mail.verify().then(function (r) { send(res, 200, r); }); return; }
        if (j && j.statement && j.custId && cardsCfg.on) { let hw = null; try { const cid0 = String(j.custId).slice(0, 64), ids = [cid0].concat(require('../core/ar').payerGroups(((hub.view ? hub.view('customers') : null) || {}).customers || [])[cid0] || []); for (let i = 0; i < ids.length && !hw; i++) { hw = cardKit().cardHeldFor(ids[i], ''); if (hw && i > 0) hw = Object.assign({}, hw, { message: 'For a customer this account pays for (or a duplicate merged into it): ' + hw.message }); } } catch (e) { hw = null; } if (hw) { send(res, 200, { ok: false, held: true, error: hw.message }); return; } }
        const saved = savedAddrs();
        const nE = require('./riskdoors').emailAddrCount(j), manyE = mail.on && doors.emailsThisHour(dp.station) + nE > doors.EMAIL_CAP_PER_HOUR;
        if (manyE) { const em = doors.check('email-many', j.grant, dp.station, {}); if (!em.ok) { send(res, 200, { ok: false, error: em.refused, pin: true, door1093: 'email-many' }); return; } }
        else if (mail.on && !j.toOwner && emailNotOnFile(j, saved)) { const ed = doors.check('email-new', j.grant, dp.station, {}); if (!ed.ok) { send(res, 200, { ok: false, error: ed.refused, pin: true, door1093: 'email-new' }); return; } }
        if (mail.on) doors.noteEmail(dp.station, nE);
        mail.route(j, res, { saved: saved, onCcOff: function (n) { try { tabletTrail([{ kind: 'email', what: 'the owner\'s Cc left off (blind copy kept) — ' + n + ' address(es), not all saved for the accountant or payroll', ws: dp.station }], dp.station); } catch (e) {   } } }); return;
    } },
    { method: 'POST', path: '/v2/station-config', auth: 'device', body: true, handler: function (url, req, res, j, dc) {
        if (j.op === 'applied' || j.op === 'diag') { const tc = tabletLog(dc.station, 'config', function () { return j.op === 'applied' ? stCfg.applied(dc.station, j) : stCfg.diag(dc.station, j.diag); }, cfgLogBytes);
          send(res, 200, tc.why ? { ok: true, kept: 0, refused1095: tc.why } : tc.out); return; }
        send(res, 200, stCfg.mine(dc.station)); return;
    } },
    { method: 'POST', path: '/v2/admin/station-config', auth: 'operator', body: true, handler: function (url, req, res, j) {
        if (j.op === 'read') { send(res, 200, stCfg.read(j.id ? String(j.id) : '')); return; }
        const sw = stCfg.want(j.id, j, j.by);
        if (sw && sw.ok) opLog('Station settings set', String(sw.id || '').slice(0, 64) + (j.want && typeof j.want === 'object' ? ' · ' + Object.keys(j.want).join(', ').slice(0, 200) : '') + (j.diag ? ' · a report asked for' : ''), j);
        send(res, 200, sw); return;
    } },
      /* @permission @hub @employee */
    { method: 'POST', path: '/v2/pin-grant', auth: 'device', rescue: true, body: true, handler: function (url, req, res, j, dg) {
        if (!pinGrants) { send(res, 200, { ok: false, refused: 'this hub checks no PINs' }); return; }
        if (j.grant) { const st0 = doorFolds().staff, who0 = (j.grant && typeof j.grant === 'object' && st0 && st0.byId) ? (st0.byId.get(String(j.grant.emp)) || null) : null; send(res, 200, pinGrants.renew(j.grant, dg.station, who0)); return; }
        const staffRules = require('../core/staff'), staffNow = require('../aggregates/staff').fold(hub.facts());
        pinGrants.check(dg.station, String(j.empId || '').slice(0, 64), String(j.pin || '').slice(0, 32), staffNow, staffRules.pinHash, staffRules.pinIter)
          .then(function (r) { send(res, 200, r); }, function () { send(res, 500, { ok: false, refused: 'the PIN could not be checked' }); });
        return;
    } },
      /* @hub @sync @customer */
    { method: 'POST', path: '/v2/reserve', auth: 'device', body: true, handler: function (url, req, res, j, dr) {
        const ans = holds.act(j.cid, j.action, dr.station, j.name); send(res, ans.ok === false ? 400 : 200, ans); return;
    } },
    { method: 'POST', path: '/v2/status', auth: 'device', rescue: true, body: true, handler: function (url, req, res, j, dv) {
        if (dv.rescue) { send(res, 200, { ok: true, build: servedBuild(), you: dv.station, rescueUntil: dv.until || 0, head: hub.head }); return; }
        const envS = opts.env || process.env, w = hub.watch(), st = {};
        Object.keys(w.stations).forEach(function (k) { const x = w.stations[k]; st[k] = { enrolled: !!x.enrolled, lastPull: x.lastPull || 0, behind: x.behind || 0, facts: x.facts || 0, refusing: (x.refusedLast || 0) > 0 }; if (x.clockAt) { st[k].clockSkew = x.clockSkew || 0; st[k].clockWrong = !!x.clockWrong; } if (x.strandedOwes) { st[k].stranded = x.strandedOwes; st[k].strandedMore = !!x.strandedMore; } if (x.rescueUntil) st[k].rescueUntil = x.rescueUntil; });
        Object.keys(w.stations).forEach(function (k) { buildOf(st[k], w.stations[k]); });
        send(res, 200, { ok: true, build: servedBuild(), alerts: { open: alertList.openCount(), list: alertList.list({ limit: 50 }) }, jobs: jobsNow(), you: dv.station, rescueUntil: dv.rescue ? (dv.until || 0) : 0, band: hub.bandOf(dv.station), head: w.head, stations: st, backup: offsite.backupState() /* @backup — the Admin 💾 box */, switches: { texting: !!sms.on, twilioSet: !!(sms.sid && sms.token && sms.from), cards: !!cardsCfg.on,
          cardpointeSet: !!(envS.DCPOS_CARDPOINTE_SITE && envS.DCPOS_CARDPOINTE_MID && envS.DCPOS_CARDPOINTE_USER && envS.DCPOS_CARDPOINTE_PASS), email: !!mail.on, emailSet: mail.configured(), fundingSet: !!funding.cpFundConfigured(), quickbooksSet: !!qbo.qbConfigured(), dropboxSet: !!String(envS.DCPOS_DROPBOX_KEY || ''), automation: !!services.automation.on, publicForms: !!services.on.forms, inboundTexts: !!services.on.texts }, owner: ownerDoors.state()  , newShop: hub.view('staff').employees.length ? undefined : true   });
        return;
    } },
    { method: 'POST', path: '/v2/first-day', auth: 'device', judge: 'nobody on the hub\'s own record, and a form that is whole (core/firstday.js notWhole): after the first owner every form is refused', body: true, handler: function (url, req, res, j) {
        const day1 = require('../core/firstday'); if (hub.view('staff').employees.length) { send(res, 200, { ok: false, open: true, refused: 'This shop is already set up. Sign in with a PIN that was made for it.' }); return; }
        const why = day1.notWhole(j.facts); if (why) { send(res, 200, { ok: false, refused: 'Nothing was saved: ' + why }); return; }
        const not = services.recordWhole(j.facts.map(function (f) { return { type: f.type, key: f.key, payload: f.payload }; }));
        if (not) { send(res, 200, { ok: false, refused: not === 'disk' ? 'Nothing was saved: the hub could not write to its disk. Look at the server, then press Open the shop again.' : 'Nothing was saved: ' + not }); return; }
        send(res, 200, { ok: true, facts: j.facts.length }); return;
    } },
    { method: 'POST', prefix: '/v2/pay/', auth: 'device', key: 'access', door: ['refund', 'void', 'card-settle'], body: true, handler: function (url, req, res, j, d) { payRoute(url.slice('/v2/pay/'.length).replace(/[^a-z-]/g, ''), j, req, res, d); return; } },
      /* @card — a card taken off file */
    { method: 'POST', path: '/v2/cards/erase', auth: 'grant', door: 'card-erase', body: true, handler: function (url, req, res, j, dk) {
        const cid9 = String(j.cardId || ''); if (!/^[A-Za-z0-9_.:-]{1,64}$/.test(cid9)) { send(res, 400, { ok: false, error: 'name the card' }); return; }
        const dce = doors.check('card-erase', j.grant, dk.station, {}); if (!dce.ok) { send(res, 403, { ok: false, refused: true, pin: true, error: dce.refused, erased: false, held: vault.has(cid9) }); return; }
        send(res, 200, { ok: true, erased: vault.erase(cid9), held: vault.has(cid9) }); return;
    } },
    { method: 'POST', path: '/v2/dev/enroll', auth: 'none', devOnly: true, body: true, handler: function (url, req, res, j) {
        if (!dev) { send(res, 404, { refused: 'no such route' }); return; }
        let t = null; try { t = hub.enroll(j.station, { by: 'dev-page' }); } catch (e) { send(res, 400, { refused: String(e.message) }); return; }
        send(res, t ? 200 : 503, t ? { ok: true, station: j.station, token: t, dev: true } : { refused: 'could not save the enrolment' }); return;
    } },
