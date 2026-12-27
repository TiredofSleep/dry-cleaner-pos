/* @sms @hub @route — reminders, follow-ups, and closing the drawer by itself (src/services/02-reminders.js) */
  /* @hub @fold — those folds once per new fact */
  let foldsMemo = null;
  /* @hub @fold — the folds the automatic work reads, worked out again only when a new fact arrived */
  function folds() { const h = hub.head; if (h != null && foldsMemo && foldsMemo.head === h) return foldsMemo.F; const F = foldsFresh(); if (o.freezeFolds) deepFreezeSvc(F); foldsMemo = h != null ? { head: h, F: F } : null; return F; }
  /* @hub @fold — the price book alone */
  let bookMemo = null;
  /* @hub @fold @price — the price book alone, folded again only when the book moved */
  function bookNow() { if (hub.view) return hub.view('pricebook');
    const k = hub.aggHead ? hub.aggHead('pricebook') : hub.head; if (k != null && bookMemo && bookMemo.k === k) return bookMemo.book; const book = need('aggregates/pricebook').fold(readFacts(hub)); bookMemo = k != null ? { k: k, book: book } : null; return book; }
  /* @sms @log — sends one decided text through the hub's sender and records how it went on the customer's text log */
  function textOut(kind, custId, d, orderIds) {
    if (!d.sent) { record('text.logged', custId, { custId: custId, kind: kind, status: 'not-sent', orderIds: (orderIds || []).slice(0, 50), reason: String(d.reason || '').slice(0, 300) }); return Promise.resolve('not-sent'); }
    if (d.toAll && d.toAll.length > 1) {
      return d.toAll.reduce(function (pr, n, i) { return pr.then(function (acc) { return textOut(kind, custId, Object.assign({}, d, { to: n, toAll: null }), orderIds).then(function (st) { return i === 0 ? st : acc; }); }); }, Promise.resolve(null)); }
    return sendText(d.to, d.body, kind, custId, (orderIds || []).slice(0, 50)).then(function (r) {
      const st = r.combined ? 'held' : r.queued ? 'queued' : r.ok ? 'sent' : r.blocked ? 'blocked-' + r.blocked : (r.off ? 'off' : 'failed'), p = { custId: custId, kind: kind, status: st, to: d.to, body: d.body, orderIds: (orderIds || []).slice(0, 50) };
      if (!r.ok) p.reason = String(r.refused || r.error || 'no answer').slice(0, 300); if (r.sid) p.sid = String(r.sid).slice(0, 64);
      if ((r.combined || r.queued) && r.error) p.reason = String(r.error).slice(0, 300);     if ((r.combined || r.queued) && r.heldId) p.heldId = String(r.heldId).slice(0, 40);
      record('text.logged', custId, p); followUp(r, d, kind, custId); return st;
    });
  }
  /* @sms @customer */
  function followUp(r, d, kind, custId) { try { need('core/textfollow').kitFor({ customers: function () { return aggFold('customers').customers; }, texts: function () { return aggFold('texts'); }, inbox: function () { return aggFold('inbox'); },
    record: record, toast: function (m) { console.log('  📲 ' + m); },
    setTimeout: function (f, ms) { const t = setTimeout(f, ms); if (t && t.unref) t.unref(); return t; } }).followUp(r, d, kind, custId); }     catch (e) { console.log('  📲 the follow-up of a text stopped: ' + e.message); fault('the follow-up of a text (a landline or STOP turning texting off)', e); } }
  const pad = function (n) { return String(n).padStart(2, '0'); };
  /* @sms @route @log — the Tuesday route reminder */
  async function reminder(now) {
    const t = new Date(now); if (t.getDay() !== 2 || t.getHours() < 18 || t.getHours() >= 22) return 'not the window';
    const F = folds(); if (!(F.book.sms && F.book.sms.enabled) || !textsOn()) return 'texting is off';
    const rk = need('core/route').kitFor(F.book, F.orders, F.customers, F.money, []), wed = rk.routeWeds(1)[0];
    const pb = need('aggregates/pricebook'), shut = pb.closedDay(F.book, now) || pb.closedDay(F.book, Date.parse(wed + 'T12:00:00')); if (shut) return 'closed for ' + shut + ' — no route reminder'; const rs = STORES.routeStoreId != null && F.book.stores ? F.book.stores[String(STORES.routeStoreId)] : null; if (rs && rs.retired) return rs.name + ' is closed — no route reminder';    
    const late = lateClaim === wed;
    if (F.book.routeRemindFor === wed && !late) return 'already claimed';
    if (F.book.routeRemindFor !== wed) { const claim = record('pricebook.settings.set', 'settings', { routeRemindFor: wed });
      if (!heldByHub(claim)) { lateClaim = wed; return 'the claim did not land (the hub store refused it) — nothing sent'; } }
    lateClaim = null;
    const remindedAt = function (id) { const c = F.customers.filter(function (x) { return x.id === id; })[0]; return (c && c.routeRemindAt) || 0; };
    const run = need('core/texts').routeReminderRunLogged(F.book, F.customers, remindedAt, wed), list = run.list;
    const end = o.work ? o.work.begin('route', '', true) : function () {};
    try { for (let i = 0; i < list.length; i++) { const s = list[i]; record('customer.edited', s.custId, { custId: s.custId, set: { routeRemindAt: now } }); await textOut('routeremind', s.custId, { sent: true, to: s.to, body: s.body }, []); } } finally { end(); }
    routeRunLog(run.log);
    return list.length;
  }
  /* @route @log */
  function routeRunLog(l) { if (l && l.type) record('audit.logged', 'route', { job: 'route', type: String(l.type).slice(0, 60), detail: String(l.detail || '').slice(0, 600) }); }
  /* @route @sms @log */
  function routeYesLog(rk, custId, body, day) { const c = rk.custById[custId] || {}; return { type: 'Route reminder reply → pickup added', detail: (rk.custListLabel(c) + ' replied "' + String(body).slice(0, 40) + '" → on the manifest for ' + day).slice(0, 300) }; }
  /* @sms @route @fold — a YES check skips when nothing arrived since one that found nothing AND no route customer's 42-hour window has closed since */
  let yesIdleAt = null, yesIdleUntil = 0;
  /* @sms @route — the route YES check, skipped when nothing arrived since an empty one and no reply window has closed since */
  async function yesCheck(now) { const h = hub.head; if (h != null && h === yesIdleAt && now < yesIdleUntil) return 0; const n = await yesCheckFresh(now); if (!n && h != null && hub.head === h) { yesIdleAt = h; yesIdleUntil = yesWindowCloses(now); } return n; }
  /* @sms @route — when the next route customer's 42-hour YES window closes */
  function yesWindowCloses(now) { let t = Infinity; folds().customers.forEach(function (c) { if (c.retired || !String(c.route || '').trim()) return; const end = (+c.routeRemindAt || 0) + 42 * 3600000; if (end > now && end < t) t = end; }); return t; }
  /* @sms @route @customer @log */
  async function yesCheckFresh(now) {
    const F = folds(), mk = need('core/messages').kit({}); let tk0 = null, rk0 = null;
    const tkOf = function () { return tk0 || (tk0 = need('core/texts').kitFor(F.book, [], F.customers, null)); };
    const rkOf = function () { return rk0 || (rk0 = need('core/route').kitFor(F.book, F.orders, F.customers, F.money, [])); };
    const live = F.customers.filter(function (c) { return !c.retired && String(c.route || '').trim() && (now - (+c.routeRemindAt || 0)) < 42 * 3600000; });
    if (!live.length) return 0;
    const nums = function (c) { return (c.phones || []).map(function (p) { return String(p.number || '').replace(/\D/g, '').slice(-10); }).filter(function (n) { return n.length === 10; }); };
    let added = 0;
    for (const m of F.inbox.open('message')) {
      if (!m || !m.from || !m.body || m.internal) continue;
      const from = String(m.from).replace(/\D/g, '').slice(-10);
      let cands = live.filter(function (c) { return nums(c).indexOf(from) >= 0 && (+m.ts || 0) > (+c.routeRemindAt || 0); });
      if (cands.length > 1) { const tk = tkOf(), ppl = cands.filter(function (x) { return !tk.custIsBiz(tk.custById[x.id]); }); if (ppl.length === 1) cands = ppl; }
      if (cands.length !== 1) continue;
      const c = cands[0]; if ((+m.ts || 0) <= (+c.routeYesAt || 0)) continue;
      if (yesMemo[m.id || (from + '|' + m.ts)]) continue;
      if (!mk.routeYesPositive(m.body)) continue;
      const rk = rkOf(), day = rk.defaultRouteDay();
      record('customer.edited', c.id, { custId: c.id, set: { needsPickup: true, pickupDate: day, routeYesAt: +m.ts || now }, log: routeYesLog(rk, c.id, m.body, day) }); added++;
      yesMemo[m.id || (from + '|' + m.ts)] = 1;
      await textOut('routeconfirm', c.id, need('core/texts').notifyText('routeconfirm', routeConfirmBodyV1(day, F.book), c.id, F.book, F.orders, F.customers, F.money), []);
    }
    return added;
  }
  /* @sms @rack — the ready-text backstop, 8 AM to 7 PM */
  async function backstop(now) {
    const t = new Date(now); if (t.getHours() < 8 || t.getHours() >= 19) return 'not shop hours';
    const F = folds(), texts = need('core/texts'), tried = Object.create(null), done = Object.create(null); let n = 0;
    F.texts.list.forEach(function (x) { if (x.kind === 'ready') (x.orderIds || []).forEach(function (id) { tried[id] = 1; }); });
    (F.texts.held || []).forEach(function (h) { if (h.kind === 'ready') (h.orderIds || []).forEach(function (id) { tried[id] = 1; }); });
    Object.keys(triedMemo).forEach(function (id) { tried[id] = 1; });
    const tk = texts.kitFor(F.book, F.orders, F.customers, F.money);
    for (const o of F.orders) {
      if (o.voided || o.status !== 'ready' || tried[o.id] || F.texts.told[o.id]) continue;
      if (texts.altNoReadyText(o)) { triedMemo[o.id] = 1; continue; }
      if (!((o.readyAt || 0) >= READY_SWEEP_FROM) || now - (o.readyAt || 0) < 15 * 60000) continue;
      const vo = tk.v1Order(o); if (done[o.custId] || tk.orderIsRoute(vo) || tk.readyHold(vo)) continue;
      if (o.readyTextHeldAt && now - o.readyTextHeldAt < ASM_HOLD_CAP_MS) continue;
      done[o.custId] = 1;
      const d = texts.readyText(o, F.book, F.orders, F.customers, F.money); if (d.held) continue;
      const told = F.orders.filter(function (x) { return x.custId === o.custId && x.status === 'ready' && !x.voided; }).map(function (x) { return x.id; });
      told.concat([o.id]).forEach(function (id) { triedMemo[id] = 1; });
      await textOut('ready', o.custId, d, told); n++;
      if (!d.sent && d.reason === texts.NO_TEXTABLE) { const cr = texts.callRequest(o, F.customers, F.orders, need('aggregates/inbox').fold(F.ev), nowMs()); if (cr) record('inbox.message', cr.id, cr); }
    }
    return n;
  }
  const WAIT_MAX_MS = 12 * 3600000, waitMemo = Object.create(null);
  /* @sms @hub @rack */
  async function waitingTexts(now) {
    if (typeof o.retryText !== 'function') return 'no sender';
    const tv = aggFold('texts'), list = (tv && tv.waiting) || []; if (!list.length) return 0;
    let F = null, n = 0; const Fnow = function () { return F || (F = folds()); }, texts = need('core/texts');
    for (const w of list) {
      if (!w || waitMemo[w.id]) continue; waitMemo[w.id] = 1;
      const key = w.custId || ('ph' + String(w.to || '').replace(/[^0-9]/g, '').slice(-10));
      let to = w.to, body = w.body, ids = (w.orderIds || []).slice(0, 50);
      const put = function (status, reason, x) { const p = { kind: w.kind, status: status, to: to, body: body, orderIds: ids, retryOf: w.id }; if (w.custId) p.custId = w.custId; if (x && x.again) p.again = true;
        if (reason) p.reason = String(reason).slice(0, 300); if (x && x.sid) p.sid = String(x.sid).slice(0, 64); if (x && x.heldId) p.heldId = String(x.heldId).slice(0, 40); record('text.logged', key, p); };
      const mins = Math.max(0, Math.round((now - (+w.at || now)) / 60000)), tooOld = 'Not sent: it waited ' + Math.round(mins / 60) + ' hours for this tablet\'s internet, too long. Text them if it still matters.';
      const answer = function (r) {
        r = r || {};
        const said = r.again ? 'Its first try had reached the hub after all — not sent again.' : 'Sent by the hub once this tablet was back online (it waited ' + mins + ' min).';
        const took = r.again ? 'Its first try had reached the hub after all — not sent again.' : 'Taken by the hub once this tablet was back online (it waited ' + mins + ' min) — not sent yet.';
        if (r.pin) put('failed', 'Not sent: ' + String(r.refused || 'a PIN is needed') + ' Send it again from a tablet.');
        else if (r.combined) put('held', String(r.error || 'Held to combine their ready texts.') + ' ' + took, r);
        else if (r.queued) put('queued', String(r.error || 'Held for quiet hours.') + ' ' + took, r);
        else if (r.ok) put('sent', said, r);
        else if (r.blocked) put('blocked-' + r.blocked, r.error || r.refused || '', r);
        else if (r.off) put('off', r.refused || 'texting is switched off on the hub');
        else put('failed', 'Not sent: ' + String(r.refused || r.error || 'no answer'));
      };
      let k0 = null;
      if (typeof o.retryKept === 'function') { try { k0 = await o.retryKept({ wait: w.wait, station: w.station, to: w.to, hubAt: w.hubAt }); } catch (e) { delete waitMemo[w.id]; fault('a waiting text (its first try\'s answer)', e); continue; } }
      if (k0) { answer(k0); n++; continue; }
      const tr = typeof o.stationTrust === 'function' ? o.stationTrust(w.station, w.hubAt) : null;
      if (tr && (tr.rescueAt || tr.revokedSince || !tr.live)) {
        put('failed', tr.rescueAt ? 'Not sent: it reached the hub while a reconnect code (hand-in only) was open for that tablet. Text them from a connected tablet if it still matters.'
          : tr.revokedSince ? 'Not sent: that tablet\'s access was revoked after it wrote this. Text them from a connected tablet if it still matters.'
          : 'Not sent: that tablet is no longer connected to the hub. Text them from a connected tablet if it still matters.'); n++; continue; }
      if (w.kind === 'reminder') { put('not-sent', 'Not sent: the hub sends the reminders by itself each morning'); n++; continue; }
      const old = now - (+w.at || 0) > WAIT_MAX_MS;
      if (old && !(w.kind === 'ready' && ids.length)) { put('failed', tooOld); n++; continue; }
      if (w.kind === 'ready' && ids.length) {
        const byId = Object.create(null); Fnow().orders.forEach(function (x) { byId[x.id] = x; });
        const told = (tv.told || {}), still = ids.filter(function (id) { const x = byId[id]; return x && !x.voided && x.status === 'ready'; });
        const untold = still.filter(function (id) { return !(told[id] > (+w.at || 0)); });
        if (!still.length) { put('not-sent', 'Not sent: picked up or taken off the rack before this tablet was back online'); n++; continue; }
        if (!untold.length) { put('not-sent', 'Not sent: another ready text told them while this one waited'); n++; continue; }
        if (old) { put('failed', tooOld); n++; continue; }
        if (still.length < ids.length) {
          const o0 = byId[untold[0]], d = texts.readyText(o0, Fnow().book, Fnow().orders, Fnow().customers, Fnow().money);
          if (d.held) { put('not-sent', 'Not sent: another bag of that drop-off is still in production — its last bag\'s ready text tells them'); n++; continue; }
          if (!d.sent) { put('not-sent', 'Not sent: ' + (d.reason || 'the ready text would not go now')); n++; continue; }
          body = d.body; ids = Fnow().orders.filter(function (x) { return x.custId === o0.custId && x.status === 'ready' && !x.voided; }).map(function (x) { return x.id; }).slice(0, 50);
        }
      }
      let r = null; try { r = await o.retryText({ id: w.id, wait: w.wait, at: w.at, hubAt: w.hubAt, station: w.station, to: to, body: body, kind: w.kind, custId: w.custId || null, orderIds: ids }); }
      catch (e) { delete waitMemo[w.id]; fault('a waiting text (the hub sending a text its tablet could not)', e); continue; }
      r = r || {};
      if (r.pin && r.door1093 === 'text-many') { delete waitMemo[w.id]; continue; }
      answer(r);
      if (!r.again) followUp(r, { sent: true, to: to, body: body }, w.kind, w.custId || null);
      n++;
    }
    return n;
  }
  let uncLate = null;
  /* @sms @rack @price @storage @log */
  function remindNow(now, by) {
    const plan = need('core/reminderplan').planFor(folds(), now), who = by ? by.id : null;
    const line = { type: 'audit.logged', key: 'uncollected', payload: { job: 'uncollected', type: plan.log.type, detail: ((by ? 'Run by hand · ' : '') + String(plan.log.detail)).slice(0, 600) }, actor: who };
    if (by && o.recordWhole([line])) return null;
    const landed = Object.create(null), end = o.work ? o.work.begin('uncollected', '', true) : function () {};
    try { plan.facts.forEach(function (f) { const e = record(f.type, f.key, f.payload, who); if (heldByHub(e)) landed[f.payload.orderId] = 1; });
      plan.repriced.forEach(function (r) { record('order.detailed', r.orderId, r.payload, who); }); } catch (e) { end(); throw e; }
    const go = async function () { let sent = 0;
      try { for (let i = 0; i < plan.texts.length; i++) { const x = plan.texts[i];
        if (!x.orderIds.some(function (id) { return landed[id]; })) continue;
        await textOut('reminder', x.custId, { sent: true, to: x.to, body: x.body }, x.orderIds); sent++; } } finally { end(); }
      if (!by) record(line.type, line.key, line.payload);
      plan.problems.forEach(function (p) { console.log('  📦 ' + p); fault('the uncollected reminders', new Error(p)); });
      return sent; };
    return { plan: plan, done: go() };
  }
  /* @sms @price @report @permission */
  function remindersBy(q) {
    const now = nowMs(), staff = hub.view ? hub.view('staff') : null, who = staff && q.actor ? staff.byId.get(String(q.actor)) : null, no = function (w) { return { ok: false, refused: w }; };
    if (!who || who.active === false || !need('core/staff').can(who, 'reports', staff.rolePerms)) return no('Run reminders needs the reports right');
    const B0 = bookNow(), shut = need('aggregates/pricebook').closedDay(B0, now);
    if (!(B0.sms && B0.sms.enabled) || !textsOn() || !q.smsOn) return no('📵 Texting is off, so no reminder went and no storage fee was added');
    if (shut) return no('Closed for ' + shut + ': the reminders go by themselves on the next open day. Nothing was sent.');
    const out = function (p) { return { ok: true, texts: p.texts.length, fees: p.repriced.length, marked: p.facts.length, waiting: p.waiting, said: p.log.detail, problems: p.problems }; };
    if (q.look) return out(need('core/reminderplan').planFor(folds(), now));
    const r = remindNow(now, who); if (!r) return no('The hub could not write that down, so no reminder went and no storage fee was added. Try again.');
    r.done.catch(function (e) { fault('the uncollected reminders', e); }); return out(r.plan);
  }
  /* @sms @rack @price @storage @log — once a day in shop hours */
  async function uncollected(now) {
    const t = new Date(now); if (t.getHours() < 9 || t.getHours() >= 19) return 'not the window';
    const day = t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate());
    const B0 = bookNow(), late = uncLate === day;
    if (B0.uncollectedRunFor === day && !late) return 'already ran today';
    if (!(B0.sms && B0.sms.enabled) || !textsOn()) return 'texting is off';
    const shut = need('aggregates/pricebook').closedDay(B0, now); if (shut) return 'closed for ' + shut + ' — the reminders wait for the next open day';
    if (B0.uncollectedRunFor !== day) { const claim = record('pricebook.settings.set', 'settings', { uncollectedRunFor: day });
      if (!heldByHub(claim)) { uncLate = day; return 'the claim did not land (the hub store refused it) — nothing sent'; } }
    uncLate = null;
    const run = remindNow(now), plan = run.plan, sent = await run.done;
    return { day: day, texts: sent, charges: plan.repriced.length, marked: plan.facts.length, noNumber: plan.noNumber };
  }
  /* @bag @hub @clock — the day's bags close by schedule */
  function autoClose() { const B0 = bookNow(), t = String((B0.autoClose && B0.autoClose.time) || '21:00'), d = new Date(nowMs()), two = function (n) { return String(n).padStart(2, '0'); };
    if (two(d.getHours()) + ':' + two(d.getMinutes()) < t) return 'waiting';
    if (B0.lastAutoClose === d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate())) return 'nothing to close';
    const F = folds(), prodM = need('core/production'), prod = need('aggregates/production').fold(F.ev);
    const facts = []; prodM.kitFor({ orders: F.orders, money: F.money, pricebook: F.book }, prod, { autoAllowed: function () { return true; }, empName: function () { return 'the hub (auto-close)'; }, wsName: function () { return 'hub'; },
      onSave: function (fs2) { fs2.forEach(function (f) { facts.push(f); record(f.type, f.key, f.payload); }); } }).autoCloseCheck();
    return facts.length ? facts.length + ' facts' : 'nothing to close'; }
  const archiveJob = need('hub/archive').archiveJobFor({ on: on, record: record, recordBatch: o.recordBatch || null, readFacts: function () { return readFacts(hub); },
    claims: o.claims || need('hub/hubjobs').claimsFile(o.dataDir || null), now: nowMs, days: o.archiveDays, minCustomers: o.archiveMinCustomers });
  const archiveWatch = need('hub/archive').moneyWatchFor({ readFacts: function () { return readFacts(hub); }, ordersView: hub.view ? function () { return hub.view('orders'); } : null  , recordBatch: o.recordBatch || function (list) { list.forEach(function (x) { record(x.type, x.key, x.payload); }); return list.length; } });
  let busy = false, lastSweep = 0;
  /* @hub @sms @archive @storage — once a minute */
  async function tick() {
    if (busy || !shopNow()) return null;
    if (o.work && o.work.closing()) return null;
    const sp = storeProblem(); if (sp) return { paused: sp };
    if (o.flushOwed) o.flushOwed();
    busy = true;
    try { if (!on) return { autoClose: autoClose() };
      const now = nowMs(), out = { waiting: await waitingTexts(now)  , reminder: await reminder(now), yes: await yesCheck(now), uncollected: await uncollected(now), backstop: null, autoClose: autoClose() };
      if (now - lastSweep >= 10 * 60000) { lastSweep = now; out.backstop = await backstop(now); }
      try { out.archiveWatch = archiveWatch.check(); } catch (e) { out.archiveWatch = { error: e.message }; console.log('  ⏰ the archive watch stopped: ' + e.message); fault('the archive watch (an archived order that took money back)', e); }
      try { out.archive = await archiveJob.check(now); } catch (e) { out.archive = { error: e.message }; console.log('  ⏰ the archive job stopped: ' + e.message); fault('the monthly archive job', e); }
      return out; }
    catch (e) { console.log('  ⏰ the automatic work stopped this minute: ' + e.message); fault('the automatic work (the evening texts, the route reminder, the day\'s bags)', e); return { error: e.message }; }
    finally { busy = false; }
  }
  return { on: on, shop: shopNow, tick: tick, folds: folds, reminder: reminder, yesCheck: yesCheck, uncollected: uncollected, remindersBy: remindersBy, backstop: backstop, waitingTexts: waitingTexts, autoClose: autoClose, archive: archiveJob, archiveWatch: archiveWatch, followUp: followUp };
}
const STOP = ['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT', 'REVOKE', 'OPTOUT'], START = ['START', 'UNSTOP', 'YES'];
const FORM_DAY_CAP = 50, FORM_OPEN_DAYS = 7, SMS_BODY_MAX = 16 * 1024;
