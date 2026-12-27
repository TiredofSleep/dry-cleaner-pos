/* @storage @backup @hub — timed cleaning, the money check, backups, and the anchor of the record (src/server/06-sweeps.js) */
  /* @storage @admin — the board's files the hub no longer needs, deleted */
  function boardSweep(force) {
    const now = Date.now(); if (!force && now - boardSwept < BOARD_SWEEP_MS) return null; boardSwept = now;
    const shN = shelfSweep(now);
    let names; try { names = fs.readdirSync(BOARD_DIR).filter(function (n) { return supportA.FILE.test(n); }); } catch (e) { return null; }
    if (!names.length) return { deleted: shN };
    let sv; try { sv = hub.view('support'); } catch (e) { return null; }
    const live = new Set(), posted = new Set();
    (sv.list || []).forEach(function (t) { supportA.liveFiles(t).forEach(function (id) { live.add(id); }); (t.posts || []).forEach(function (x) { (x.files || []).forEach(function (f) { posted.add(f.id); }); }); });
    let n = 0;
    names.forEach(function (id) { let st; try { st = fs.statSync(path.join(BOARD_DIR, id)); } catch (e) { return; } const age = now - st.mtimeMs;
      if (posted.has(id) ? (!live.has(id) || age > 45 * 86400000) : age > 86400000) { try { fs.unlinkSync(path.join(BOARD_DIR, id)); n++; } catch (e) {   } } });
    return { deleted: n + shN };
  }
  /* @storage */
  function dataUrlParts(data, headRe, bad) {
    const s = String(data || ''), c = s.indexOf(',');
    if (c < 0 || c > 64) return null;
    const h = headRe.exec(s.slice(0, c)), body = s.slice(c + 1);
    return (h && body.length && !bad.test(body)) ? { type: h[1], body: body } : null;
  }
  const FILE_HEAD = /^data:(application\/pdf|image\/png|image\/jpeg|image\/jpg);base64$/i, FILE_BAD = /[^A-Za-z0-9+\/=\r\n]/;
  const PHOTO_HEAD = /^data:image\/(jpeg|jpg|png);base64$/i, PHOTO_BAD = /[\n\r\u2028\u2029]/;
  /* @storage @admin — a file sent as a data URL */
  function fileFromData(data) {
    if (String(data || '').length > Math.ceil(BOARD_FILE_MAX * 4 / 3 * 1.05) + 200) return { error: 'too large: at most ' + Math.round(BOARD_FILE_MAX / 1048576) + ' MB' };
    const dp = dataUrlParts(data, FILE_HEAD, FILE_BAD); if (!dp) return { error: 'a PDF, PNG or JPEG file, base64' };
    const m = [null, dp.type, dp.body];
    const buf = Buffer.from(m[2], 'base64'); if (!buf.length || buf.length > BOARD_FILE_MAX) return { error: buf.length ? 'too large: at most ' + Math.round(BOARD_FILE_MAX / 1048576) + ' MB' : 'the file is empty' };
    const ext = /pdf/i.test(m[1]) ? 'pdf' : /png/i.test(m[1]) ? 'png' : 'jpg';
    if (ext === 'pdf' && buf.slice(0, 5).toString('latin1') !== '%PDF-') return { error: 'not a PDF' };
    return { buf: buf, ext: ext };
  }
  /* @storage @admin — a read file kept on the hub under a new id */
  function fileKeep(fd, shelf) { const dir = shelf ? SHELF_DIR : BOARD_DIR, id = (shelf ? 'sh_' : 'fl_') + Date.now().toString(36) + crypto.randomBytes(6).toString('hex') + '.' + fd.ext; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, id), fd.buf); return id; }
  /* @storage @admin */
  function shelfSweep(now) {
    let names; try { names = fs.readdirSync(SHELF_DIR).filter(function (n) { return shelfA.SHELF_FILE.test(n); }); } catch (e) { return 0; }
    if (!names.length) return 0;
    let shv; try { shv = hub.view('shelf'); } catch (e) { return 0; }
    const live = new Set(shelfA.shelfFiles(shv)), named = new Set((shv.list || []).map(function (it) { return it.fileId; }));
    let n = 0;
    names.forEach(function (id) { if (live.has(id)) return; let st; try { st = fs.statSync(path.join(SHELF_DIR, id)); } catch (e) { return; }
      if (named.has(id) || now - st.mtimeMs > 86400000) { try { fs.unlinkSync(path.join(SHELF_DIR, id)); n++; } catch (e) {   } } });
    return n;
  }
  /* @garment @storage */
  const photoLedger = require('./photometa').ledgerFor({ dataDir: path.dirname(PHOTO_DIR), photoDir: PHOTO_DIR, send: send, reqKeyOk: adminOk, keyErr: function () { return 'an operator key is required'; } });
  const mail = require('./mail').mailFor({ env: opts.env || process.env, send: send, tls: opts.tls, https: opts.mailHttps });
  ['post', 'send'].forEach(function (k) { const f = mail[k]; mail[k] = function () { return work.during('mail', f.apply(mail, arguments)); }; });
  /* @card @portal */
  const links = require('./links').linksFor({ work: work, hub: hub, send: send, dataDir: CARD_DATA, env: opts.env || process.env, cardsOn: function () { return !!cardsCfg.on; }, vault: vault, cardKit: cardKit, cardsFold: cardsFold,
    /* @sms @permission */
    textDoor: function (d, cid, to10, dry) {
      if (!d) return 'not sent: this device is not enrolled at the hub';
      if (String(to10).length !== 10 || !textOnFile(String(to10))) return 'not sent: that number is not on file for a customer yet (a link is texted only to a customer\'s own number)';
      if (doors.textsThisHour(d.station) >= doors.TEXT_CAP_PER_HOUR) return 'not sent: this tablet sent ' + doors.TEXT_CAP_PER_HOUR + ' texts this hour — the hub texts no more links from it this hour (e-mail the link, or wait)';
      if (!dry) { doors.noteSingle(d.station); doors.noteTexts(d.station, 1); } return null; },
    /* @email @permission */
    emailDoor: function (d, cid, addr) {
      if (!d) return 'not sent: this device is not enrolled at the hub';
      if (emailNotOnFile({ to: [String(addr || '').trim()] }, savedAddrs())) return 'not sent: that address is not on file for a customer yet (a link is e-mailed only to a customer\'s own address)';
      if (doors.emailsThisHour(d.station) >= doors.EMAIL_CAP_PER_HOUR) return 'not sent: this tablet sent ' + doors.EMAIL_CAP_PER_HOUR + ' e-mails this hour — the hub e-mails no more links from it this hour (text the link, or wait)';
      doors.noteEmail(d.station); return null; },
    payState: function (lk) { return cardKit().idemLook('paylink|' + lk).state; },
    record: services.record, recordBatch: services.recordBatch, held: services.held, reoffer: services.reoffer, smsOn: function () { return !!(sms.on && sms.sid && sms.token && sms.from); }, optedOut: function (ph) { return gate.optedOut(ph); },
    textOut: function (to10, body, kind, custId) { if (!sms.on) return Promise.resolve({ ok: false, off: true, error: 'texting is switched off on the hub — nothing was sent' }); if (String(to10 || '').length !== 10) return Promise.resolve({ ok: false, error: 'a text needs a 10-digit number' }); return gatedOut(to10, String(body || '').slice(0, 1000), String(kind || 'link').slice(0, 32), custId ? String(custId).slice(0, 64) : null); },
    mail: mail, trackRateOk: function (req) { return services.kit.trackRateOk(req); }, notify: hubNotify, now: opts.now, carryDelayMs: opts.linkCarryMs, logged: doorLog  ,
    onFault: function (where, e, money) { stepFailed(where, e, money !== false); } });    
  /* @card @money @sync */
  (function (rcv0) { hub.receive = function (b) { const r = rcv0.apply(hub, arguments); try { links.afterReceive(b, r); } catch (e) { console.log('  💳 the carry of a card link stopped: ' + ((e && e.message) || e)); stepFailed('the card link look after a tablet\'s records landed', e, true); } return r; }; })(hub.receive);
  (function (rcv1) { hub.receive = function (b) { const r = rcv1.apply(hub, arguments); try { if (b && Array.isArray(b.events) && b.events.some(function (e) { return e && (e.type === 'support.printed' || e.type === 'support.resolved'); })) setImmediate(function () { try { boardSweep(true); } catch (e) {   } }); } catch (e) {   } return r; }; })(hub.receive);
  /* @card @money — every 2 minutes with cards ON */
  const linkTimer = cardsCfg.on && !opts.noTimer ? every(timed('links', function () { links.tick(); }), TIMERS.links.every, TIMER_TURNS.links, true) : null;    
  /* @card @money @error */
  function moneyCheckFailed(label, why, r, again) {
    const found = r && r.found ? Number(r.found) || 0 : 0, mailFailed = !!(r && r.emailError && found);
    if (r && r.ok !== false && !r.emailError && r.pullErrors) { stepFailed(label + ' (days not read)', why, false, 'The ' + label + ' ran, but CardPointe did not answer for ' + r.pullErrors + ' of the days it reads (the last week\'s settlements). What it could read was checked; tomorrow\'s check reads the whole week again. If this comes back every day, call the card company. The steps are below.'); return; }
    stepFailed(label, why, true, 'The ' + label + ' ' + (mailFailed ? 'found ' + found + ' item' + (found === 1 ? '' : 's') + ' for the owner but could not e-mail ' + (found === 1 ? 'it' : 'them') : 'could not finish') + ': ' + OBS.scrub(why) + '. ' + again + ' Until then nobody is warned of what it watches. The steps are below.');
  }
  /* @hub @fact */
  function readingsNow() { return hub.readings; }
  const dupAlarm = require('./dupalarm').alarmFor({ dataDir: path.dirname(PHOTO_DIR), events: readingsNow, mail: mail, now: opts.now, logged: doorLog  ,
    onFault: function (where, why, r) { moneyCheckFailed('7 PM duplicate-charge check', why, r, 'It tries again every 10 minutes until midnight.'); } });
  const funding = require('./funding').fundingFor({ env: opts.env || process.env, dataDir: path.dirname(PHOTO_DIR), events: readingsNow, mail: mail, send: send, http: opts.fundHttp, https: opts.fundHttps, logged: doorLog  ,
    onFault: function (where, why, r) { moneyCheckFailed('7 AM card settlement check', why, r, r && r.found && !r.emailed ? 'It tries again every 10 minutes inside the 7 AM hour.' : 'It does not try again until tomorrow at 7 AM.'); } });
  const drop = require('./dropbox').dropFor({ env: opts.env || process.env, send: send, events: readingsNow, record: services.record });
  const setup = require('./setupcodes').setupFor({ dataDir: path.dirname(PHOTO_DIR), hub: hub, send: send, logged: doorLog  , notify: hubNotify   });
  const holds = require('./reserve').holdsFor({ now: opts.now, env: opts.env || process.env });
  const mint = require('./mint').mintFor({ dataDir: path.dirname(PHOTO_DIR), since: function (p) { return hub.readings.ofTypes(require('./mint').TYPES, p); }, head: function () { return hub.head; }, epoch: function () { return hub.epoch; }, deviceOf: hub.allowedDevice, send: send, now: opts.now });
  const backups = require('./backups').backupsFor({ dir: path.join(path.dirname(PHOTO_DIR), 'backups'), hub: hub });
  /* @backup @hub — the off-site leg */
  /* @backup @error */
  function offsiteFailed(step, x) {
    x = x || {}; const day = OBS.dayOf(Date.now()), why = OBS.scrub(x.error);
    if (step === 'copy') {
      tellOnce({ key: 'offsite:' + day, kind: 'offsite', note: 'The off-site copy of the hub (the encrypted copy the shop PC pulls each night) was not written: ' + why + '. The hub tries again within the hour.' });
      if (x.streak >= 2) tellOnce({ key: 'offsite-failing:' + day, kind: 'offsite-failing', note: 'The off-site copy of the hub has failed ' + x.streak + ' times in a row (' + why + '). Until it works no fresh copy of the shop leaves the server — if the server were lost, the newest work would be lost with it. A person should look today. The steps are below.' });
    } else if (step === 'restore-check') tellOnce({ key: 'restore-check:' + day, kind: 'restore-check', note: 'The weekly restore check FAILED: the newest off-site copy could not be restored and proven to be the shop\'s own (' + why + '). A copy that cannot be restored is not a backup. A person should look today. The steps are below.' });
    else if (step === 'no-key') tellOnce({ key: 'offsite:no-key:' + day, kind: 'offsite', note: 'No copy of the hub leaves the server: the backup key (DCPOS_V2_BACKUP_KEY) is not set in dcpos.env. The steps are below.' });
    else if (step === 'not-collected') tellOnce({ key: 'offsite-not-collected:' + Math.floor((Number(x.at) || 0) / 86400000), kind: 'offsite-not-collected', note: 'The locked copies of the shop have not been collected for ' + x.days + ' days: the office computer that takes them away from the server is off, asleep or signed out. Nothing is lost while the server is well, but the newest copy kept anywhere else is ' + x.days + ' days old. The steps are below.' });
    else if (step === 'photos') tellOnce({ key: 'offsite:photos:' + day, kind: 'offsite', note: (Number(x.failed) || 0) + ' garment photo(s) could not be copied for the off-site backup (' + why + '). The hub tries again in 10 minutes.' });
  }
  const offsite = require('./offsite').offsiteFor({ dataDir: path.dirname(PHOTO_DIR), dbFile: opts.db || null, photoDir: PHOTO_DIR, store: store, hub: hub, env: opts.env || process.env, now: opts.now, alert: offsiteFailed, limits: opts.offsiteLimits   });
  const chain = require('./chain').chainFor({ dataDir: path.dirname(PHOTO_DIR), files: chainFilesFor(path.dirname(PHOTO_DIR), opts.dataDir ? path.join(opts.dataDir, 'hub-services') : (opts.db ? opts.db + '.services' : null)) });
  let chainLast = null;
  try { const jr = services.rotateJournal(function (from, to) { const rel = function (p) { return path.relative(path.dirname(PHOTO_DIR), p).split(path.sep).join('/'); }; return chain.rotate(rel(from), rel(to)); }, opts.journalAsideBytes); if (jr && jr.asideTo) console.log('  🗄 the hub\'s own journal set aside as ' + jr.asideTo + ' (' + jr.facts + ' facts the hub holds, ' + jr.bytes + ' bytes)'); } catch (e) { console.error('  the hub\'s own journal could not be set aside: ' + e.message); }
  /* @backup @audit @hub — every 10 minutes */
  function backupTick(now) {
    now = now || Date.now(); const out = {};
    if (!chainLast || now - chainLast.at >= 3600e3) sealNow(now); out.chain = chainLast;
    const snap = Promise.resolve(backups.tick(now)).then(function (n) { out.snapshot = n; }, function () { out.snapshot = null; });
    const lookFailed = function (e) { console.error('  ⚠ backup: ' + ((e && e.message) || e)); stepFailed('the off-site copy\'s 10-minute look', e, false); return snap.then(function () { return out; }); };
    let off; try { off = offsite.tick(now); } catch (e) { return Promise.resolve(lookFailed(e)); }
    return Promise.resolve(off).then(function (r) { out.offsite = r; return snap.then(function () { return out; }); }, lookFailed);
  }
  let snapFails = 0;
  /* @backup @error */
  function snapshotFailed(err) {
    snapFails++; const day = OBS.dayOf(Date.now()), why = OBS.scrub(err);
    tellOnce({ key: 'backup:' + day, kind: 'backup', note: 'The hourly snapshot of every fact on the hub failed: ' + why + '. The hub tries again in 10 minutes; every tablet still holds its own copy.' });
    if (snapFails >= 2) tellOnce({ key: 'backup-failing:' + day, kind: 'backup-failing', note: 'The hourly snapshot of the hub has failed ' + snapFails + ' times in a row (' + why + ') — new work is in no snapshot on the server. The disk may be full. A person should look today. The steps are below.' });
  }
  /* @audit @archive */
  function sealNow(now) {
    now = now || Date.now();
    try { const s = chain.seal(), v = chain.verify(); chainLast = { at: now, ok: s.ok && v.ok, problems: s.said.concat(v.said).filter(function (l) { return /⛔|❌/.test(l); }).slice(0, 8) }; if (!chainLast.ok) console.error('  ⚠ tamper seal: ' + chainLast.problems.join(' | ')); }
    catch (e) { chainLast = { at: now, ok: false, problems: ['the seal could not run: ' + e.message] }; console.error('  ⚠ tamper seal: ' + e.message); }
    if (!chainLast.ok) tellOnce({ key: 'seal:' + OBS.dayOf(Date.now()), kind: 'seal', note: 'The tamper seal over the hub\'s own records (the card log, the error record, the tap trail) found a problem: ' + chainLast.problems.slice(0, 2).map(OBS.scrub).join(' | ') + '. A record may have been changed or cut short. The steps are below.' });
    return chainLast;
  }
  const bkTimer = opts.db && !opts.noTimer ? every(timed('backups', function () { return backupTick(); }), TIMERS.backups.every, TIMER_TURNS.backup) : null;
  /* @backup @hub */
  /* @hub @backup @permission — the state for the PUBLIC health answer */
  function publicWords(x) { if (Array.isArray(x)) return x.map(publicWords); if (!x || typeof x !== 'object') return x; const o = {};
    Object.keys(x).forEach(function (k) { if (k === 'error' || k === 'reason' || k === 'path' || k === 'file' || k === 'dir') return; o[k] = k === 'problems' && Array.isArray(x[k]) ? x[k].map(function (p) { return typeof p === 'string' ? noPaths(p) : publicWords(p); }) : publicWords(x[k]); }); return o; }  function backupHealth() { return { snapshot: backups.state(), offsite: offsite.health(), seal: chainLast ? { ok: chainLast.ok, at: chainLast.at, problems: chainLast.problems } : { ok: null } }; }
  /* @audit @archive @backup */
  const anchorMemo = { epoch: null, pos: 0, hash: '0'.repeat(64), last: null, n: 0, marks: [] };
  /* @audit @archive — the keyless tamper anchor */
  function anchor(at) {
    if (anchorMemo.epoch !== hub.epoch) { anchorMemo.epoch = hub.epoch; anchorMemo.pos = 0; anchorMemo.hash = '0'.repeat(64); anchorMemo.last = null; anchorMemo.n = 0; anchorMemo.marks = []; }
    const chainOn = function (e) { if (e.hash == null) { anchorMemo.pos = e.pos; return; } anchorMemo.hash = crypto.createHash('sha256').update(anchorMemo.hash + '\n' + e.pos + '|' + e.id + '|' + e.hash).digest('hex'); anchorMemo.pos = e.pos; anchorMemo.last = e.hash; if (++anchorMemo.n % 256 === 0) anchorMemo.marks.push({ pos: e.pos, hash: anchorMemo.hash }); };
    for (;;) { const rows = hub.hashesAfter(anchorMemo.pos, hub.head, 5000); rows.forEach(chainOn); if (rows.length < 5000) break; }
    const heads = chain.heads(), records = {};
    Object.keys(heads).forEach(function (k) { if (k !== '__sealedAt' && heads[k] && heads[k].head) records[k] = { head: heads[k].head, lines: heads[k].lines, since: heads[k].since || 0 }; });
    return { ok: true, epoch: hub.epoch, head: hub.head, headHash: anchorMemo.last, factsChain: anchorMemo.hash, factsChainAt: anchorMemo.pos, sealedAt: heads.__sealedAt || null, records: records, sealOk: chainLast ? chainLast.ok : null, at: at == null ? undefined : at, atChain: at == null ? undefined : anchorChainAt(at) };
  }
  /* @audit @archive — the running hash over the facts up to position `at`, from the nearest mark below it */
  function anchorChainAt(at) {
    if (!Number.isInteger(at) || at < 1 || at > anchorMemo.pos) return null;
    if (at === anchorMemo.pos) return anchorMemo.hash;
    const mk = anchorMemo.marks; let lo = 0, hi = mk.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (mk[mid].pos <= at) lo = mid + 1; else hi = mid; }
    const from = lo > 0 ? mk[lo - 1] : { pos: 0, hash: '0'.repeat(64) }; let h = from.hash, lastPos = from.pos;
    hub.hashesAfter(from.pos, at, 5000).forEach(function (e) { if (e.hash == null) return; h = crypto.createHash('sha256').update(h + '\n' + e.pos + '|' + e.id + '|' + e.hash).digest('hex'); lastPos = e.pos; });
    return lastPos === at ? h : null;
  }
  const errs = require('./errors').errorsFor({ dataDir: path.dirname(PHOTO_DIR), rotate: chain.rotate });
  /* @hub @station @settings — the desk's settings rows and the tablets' reports */
  const stCfg = require('./stationcfg').storeFor({ dataDir: path.dirname(PHOTO_DIR), now: opts.now, known: function (id) { const x = hub.watch().stations[id]; return !!(x && x.enrolled); },
    storeOk: function (s) { const b = hub.readings.view('pricebook'); return !!(b.stores && b.stores[s]); } });
  const trail = require('./trail').trailFor({ dataDir: path.dirname(PHOTO_DIR), rotate: chain.rotate });
  /* @storage @trail @error @permission */
  function tabletLog(station, log, write, wrote) {
    const lc = uploads.logCheck(station, log); if (!lc.ok) return { why: lc.why };
    const w0 = wrote(); try { return { out: write() }; } finally { uploads.logKept(station, log, Math.max(0, wrote() - w0)); }
  }
  /* @trail @storage */
  function tabletTrail(rows, station) { const t = tabletLog(station, 'trail', function () { return trail.trailAppend(rows, station); }, trail.wrote); return t.why ? 0 : t.out; }
  /* @hub @owner @switch */
  const ownerDoors = require('./ownerdoors').ownerDoorsFor({ work: work, dataDir: path.dirname(PHOTO_DIR), env: opts.env || process.env, doors: doors, log: doorLog, revoke: hub.revoke, stations: function () { return hub.watch().stations; }, waitMs: opts.restartWaitMs,
    cardBusy: function () { try { return cardKit().cardHeldList().some(function (x) { return x.state === 'inflight'; }); } catch (e) { return false; } }, restart: typeof opts.restart === 'function' ? opts.restart : null });
  /* @hub @station @storage */
  function cfgLogBytes() { try { return fs.statSync(path.join(path.dirname(PHOTO_DIR), 'station-config-log.jsonl')).size; } catch (e) { return 0; } }
  const qbo = require('./qbo').qbFor({ env: opts.env || process.env, dataDir: path.dirname(PHOTO_DIR), events: readingsNow, send: send, http: opts.fundHttp, https: opts.fundHttps, logged: doorLog  , alert: function (a) { hubNotify(a); }   });
  const fundTimer = mail.on && !opts.noTimer ? every(timed('settlementAlarm', function () { funding.fundAlarmTick(); }), TIMERS.settlementAlarm.every, TIMER_TURNS.alarms) : null;
  const dupTimer = mail.on && !opts.noTimer ? every(timed('dupChargeAlarm', function () { dupAlarm.dupAlarmTick(); return dupAlarm.dupAlarmCatchUp(); }), TIMERS.dupChargeAlarm.every, TIMER_TURNS.alarms) : null;
