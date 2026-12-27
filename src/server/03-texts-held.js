/* @sms @rack @fact — people who said stop, texts that wait for opening hours, and broadcasts (src/server/03-texts-held.js) */
  /* @sms @fold — the STOP list, folded again only when the INBOX moved */
  function optoutNow() { if (hub.view) return hub.view('inbox').optout; const k = hub.aggHead ? hub.aggHead('inbox') : hub.head; if (optoutMemo.head !== k) { optoutMemo.oo = require('../aggregates/inbox').fold(require('./services').readFacts(hub)).optout; optoutMemo.head = k; } return optoutMemo.oo; }
  /* @sms @customer @owner */
  function ownerSaysTexts(ph) { let cs = []; try { cs = ((hub.view ? hub.view('customers') : null) || {}).customers || []; } catch (e) { return false; }
    for (let i = 0; i < cs.length; i++) if (cs[i] && cs[i].textsOk && cs[i].textsOk.indexOf(ph) >= 0) return true; return false; }
  const gate = require('./smsgate').gateFor({ sms: sms, twSend: function (to, body) { return work.during('text', twSend(to, body)); }  , optout: optoutNow, quiet: opts.quiet, saysOk: ownerSaysTexts,
    https: sms.host ? { request: function (op, cb) { return (sms.http ? http : require('https')).request(Object.assign({}, op, { host: sms.host, port: sms.port }), cb); } } : undefined });
  const lookupRoute = require('../core/smscheck').lookupRoute({ on: !!sms.on, sid: sms.sid, token: sms.token, send: send, twLookup: function (ph) { return gate.lookup(ph); }, isOptedOut: function (ph) { return gate.optedOut(ph); } });
  const READY_COMBINE_MS = opts.readyCombineMs != null ? Math.max(0, Number(opts.readyCombineMs) || 0) : require('./smsgate').READY_COMBINE_MS;
  const READY_COMBINE_TICK_MS = Math.max(10, Number(opts.readyCombineTickMs) || require('./smsgate').READY_COMBINE_TICK_MS);
  const nowH = opts.now || Date.now;
  const textsMemo = { head: -1, tf: null };
  /* @sms @fold — the texts fold as the hub holds it now, folded again only when a text fact moved */
  function textsNow() { if (hub.view) return hub.view('texts'); const k = hub.aggHead ? hub.aggHead('texts') : hub.head; if (textsMemo.head !== k || !textsMemo.tf) { textsMemo.tf = require('../aggregates/texts').fold(require('./services').readFacts(hub)); textsMemo.head = k; } return textsMemo.tf; }
  /* @sms @fact — holds one text as a fact, answering the fact */
  function hold(to10, body, kind, custId, extra) { const id = 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), p = { heldId: id, to: to10, body: body, kind: kind || 'text', queuedAt: Date.now() }; if (custId) p.custId = custId;
    if (extra && extra.combineUntil) p.combineUntil = Math.round(extra.combineUntil); if (extra && extra.orderIds && extra.orderIds.length) p.orderIds = extra.orderIds.slice(0, 50); if (extra && extra.tid) p.tid = String(extra.tid).slice(0, 40); if (extra && extra.tid && extra.ws) p.ws = String(extra.ws).slice(0, 64);
    return services.record('text.held', id, p); }
  /* @sms @rack — the orders a ready text names when the hub may combine it */
  function combineIds(kind, custId, orderIds) {
    if (kind !== 'ready' || !custId || !Array.isArray(orderIds)) return null;
    const seen = Object.create(null), ids = orderIds.map(function (x) { return String(x == null ? '' : x).slice(0, 64); }).filter(function (x) { if (!x || seen[x]) return false; seen[x] = 1; return true; }).slice(0, 50);
    return ids.length ? ids : null;
  }
  const ordersMemo = { head: -1, by: null, v: null };
  /* @sms @rack @fold — the hub's orders by id, folded again only when an order fact moved */
  function ordersNow() {
    if (hub.view) { const v = hub.view('orders'); if (ordersMemo.v !== v || !ordersMemo.by) { const by = Object.create(null); v.orders.forEach(function (o) { by[o.id] = o; }); ordersMemo.by = by; ordersMemo.v = v; } return ordersMemo.by; }
    const k = hub.aggHead ? hub.aggHead('orders') : hub.head; if (ordersMemo.head !== k || !ordersMemo.by) { const by = Object.create(null); require('../aggregates/orders').fold(require('./services').readFacts(hub)).orders.forEach(function (o) { by[o.id] = o; }); ordersMemo.by = by; ordersMemo.head = k; } return ordersMemo.by; }
  /* @sms @rack */
  function orderGone(id, since) {
    const o = ordersNow()[id]; if (!o) return false;
    if (o.voided || o.status === 'pickedup') return true;
    if (o.status === 'ready') return false;
    const back = Math.max((o.unracked && +o.unracked.at) || 0, (o.backToProcess && +o.backToProcess.at) || 0);
    return back > 0 && back >= (since || 0);
  }
  /* @sms @rack — the orders a held ready text names that still wait on the rack */
  function stillNamed(h) { return (h.orderIds || []).filter(function (id) { return !orderGone(id, h.queuedAt); }); }
  /* @sms @rack */
  function coversAll(g, h) {
    if (!g || !h || g.heldId === h.heldId || g.kind !== 'ready' || h.kind !== 'ready' || !h.custId || g.custId !== h.custId || g.to !== h.to) return false;
    if (!(h.orderIds && h.orderIds.length && g.orderIds && g.orderIds.length)) return false;
    const need = stillNamed(h);
    return need.length > 0 && need.every(function (x) { return g.orderIds.indexOf(x) >= 0; });
  }
  /* @sms @rack */
  function standIn(h, tf) {
    const all = tf.holds || tf.held, rel = tf.released || new Map(); let i = -1;
    for (let k = 0; k < all.length; k++) if (all[k].heldId === h.heldId) { i = k; break; }
    if (i < 0) return null;
    for (let k = all.length - 1; k >= 0; k--) {
      const g = all[k], r = rel.get(g.heldId); if (k === i || !coversAll(g, h)) continue;
      if (k > i ? (!r || r.status === 'sent') : (!r && !coversAll(h, g))) return g.heldId;
    }
    return null;
  }
  /* @sms @rack @fact */
  function fullerHeld(id) {
    const tf = textsNow(), me = tf.held.filter(function (x) { return x.heldId === id; })[0], by = me ? standIn(me, tf) : null;
    if (by) services.record('text.released', id, { heldId: id, status: 'replaced', by: String(by).slice(0, 40) });
    return by;
  }
  /* @sms @rack @fact */
  function replaceOlder(g) {
    let n = 0;
    textsNow().held.forEach(function (h) {
      if (releasing.has(h.heldId) || sentNow.has(h.heldId) || !coversAll(g, h)) return;
      services.record('text.released', h.heldId, { heldId: h.heldId, status: 'replaced', by: String(g.heldId).slice(0, 40) }); n++;
    });
    return n;
  }
  /* @sms @fact — how a held text went, as its text.released payload */
  function releaseOf(heldId, r) { const p = { heldId: heldId, status: r && r.ok ? 'sent' : r && r.blocked ? 'blocked-' + r.blocked : 'failed' }; if (r && r.sid) p.sid = String(r.sid).slice(0, 64); if (!(r && r.ok) && r && r.error) p.error = String(r.error).slice(0, 300); return p; }
  /* @sms @clock — the hold said in words */
  function combineWords() { const m = Math.max(1, Math.round(READY_COMBINE_MS / 60000)); return m + ' minute' + (m === 1 ? '' : 's'); }
  /* @sms @fact */
  function holdMany(list, body, kind) {
    const facts = list.map(function (to10) { const id = 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); return { type: 'text.held', key: id, payload: { heldId: id, to: to10, body: body, kind: kind || 'text', queuedAt: Date.now() } }; });
    let i = 0;
    return new Promise(function (ok, no) { (function next() { try { if (i >= facts.length) { ok(facts.length); return; } services.recordBatch(facts.slice(i, i + 200)); i += 200; setImmediate(next); } catch (e) { no(e); } })(); });
  }
  /* @sms @clock @store — THE KINDS THAT WAIT FOR THE COUNTER TO OPEN */
  const HOURS_KINDS = { ready: 1, reminder: 1 };
  /* @sms @clock @store */
  function heldSince(h) {
    if (!HOURS_KINDS[h.kind]) return h.queuedAt;
    const st = storeOfText(h.custId, h.orderIds); if (st == null) return h.queuedAt;
    let F = null; try { F = services.automation.folds(); } catch (e) { return h.queuedAt; }
    const pb = require('../aggregates/pricebook');
    const t0 = Math.max(h.queuedAt, Number(h.combineUntil) || 0);
    if (pb.storeOpenAt(F.book, st, t0)) return h.queuedAt;
    const t = pb.storeNextOpen(F.book, st, t0);
    return t && t > h.queuedAt ? t : h.queuedAt;
  }
  /* @sms @clock @store — the store a text belongs to */
  function storeOfText(custId, orderIds) {
    let F = null; try { F = services.automation.folds(); } catch (e) { return null; }
    const id = (orderIds || [])[0];
    if (id) { const o = (F.orders || []).filter(function (x) { return x.id === id; })[0]; if (o && o.store != null) return String(o.store); }
    const c = (F.customers || []).filter(function (x) { return x.id === custId; })[0];
    return c && c.store != null ? String(c.store) : null;
  }
  /* @sms @clock @store — when this text's counter next opens, or null when it may go now */
  function shutUntil(kind, custId, orderIds) {
    if (!HOURS_KINDS[kind]) return null;
    const st = storeOfText(custId, orderIds); if (st == null) return null;
    let F = null; try { F = services.automation.folds(); } catch (e) { return null; }
    const pb = require('../aggregates/pricebook'), at = nowH();
    if (pb.storeOpenAt(F.book, st, at)) return null;
    const t = pb.storeNextOpen(F.book, st, at);
    return t && t > at ? t : null;
  }
  /* @sms @clock — when a held text will go, in the shop's own words */
  function openWords(t) { return new Date(t).toLocaleString('en-US', { timeZone: SHOP.TIMEZONE, weekday: 'long', hour: 'numeric', minute: '2-digit' }); }
  /* @sms @rack — every text the hub sends */
  function gatedOut(to10, body, kind, custId, orderIds, tid, ws) {
    const withTid = function (x) { if (!tid) return x; const y = Object.assign({}, x || {}); y.tid = tid; if (ws) y.ws = ws; return y; };
    if (gate.optedOut(to10)) return Promise.resolve({ ok: false, blocked: 'optout', error: 'This number replied STOP — texting is off for them.' });
    const ids = READY_COMBINE_MS > 0 ? combineIds(kind, custId, orderIds) : null;
    const shutT = shutUntil(kind, custId, orderIds);
    if (gate.quiet() || shutT) { const e = hold(to10, body, kind, custId, withTid(ids ? { orderIds: ids } : (kind === 'reminder' && Array.isArray(orderIds) && orderIds.length ? { orderIds: orderIds.map(String) } : null))  ), q = { ok: true, queued: true, error: shutT && !gate.quiet() ? ('The counter is closed — held; sends ' + openWords(shutT) + '.') : 'Quiet hours — held; sends automatically after 8am.', heldId: e && e.payload ? e.payload.heldId : undefined };
      if (ids && q.heldId && services.held(e)) { q.replaced = replaceOlder({ heldId: q.heldId, to: to10, custId: custId, kind: 'ready', orderIds: ids }); const fb = fullerHeld(q.heldId); if (fb) q.replacedBy = fb; }
      return Promise.resolve(q); }
    if (ids && !storeProblem()) {
      return gate.lookup(to10).then(function (lt) {
        if (lt === 'landline' || storeProblem()) return gate.send(to10, body);
        const e = hold(to10, body, kind, custId, withTid({ combineUntil: nowH() + READY_COMBINE_MS, orderIds: ids })), id = e && e.payload ? e.payload.heldId : null;
        if (id && services.held(e)) {
          const n = replaceOlder({ heldId: id, to: to10, custId: custId, kind: 'ready', orderIds: ids }), fb = fullerHeld(id);
          const a = { ok: true, queued: true, combined: true, heldId: id, waitMs: READY_COMBINE_MS, replaced: n, error: 'Held ' + combineWords() + ' so they get one ready text — a newer ready text to them replaces this one.' };
          if (fb) a.replacedBy = fb;
          return a; }
        if (id) sentNow.add(id);
        return gate.send(to10, body).then(function (r) { if (id) services.record('text.released', id, releaseOf(id, r)); return r; });
      });
    }
    return gate.send(to10, body);
  }
  const releasing = new Set(), sentNow = new Set();
  /* @hub @storage */
  function storeProblem() { if (hub.persistError && hub.retrySave) hub.retrySave(); return hub.storeUnreadable || hub.readError ? 'the hub store cannot be read' : hub.persistError ? 'the hub store refuses writes (' + String(hub.persistError).slice(0, 120) + ')' : null; }
  /* @sms @storage @clock — the held texts, once quiet hours end */
  function flushHeld(atMs, combinedOnly) {
    if (combinedOnly && !textsNow().held.some(function (h) { return h.combineUntil; })) return Promise.resolve(0);
    if (storeProblem() || work.closing()) return Promise.resolve(0);
    if (!sms.on || !(sms.sid && sms.token && sms.from) || gate.quiet()) return Promise.resolve(0);
    try { if (services.flushOwed) services.flushOwed(); } catch (e) { stepFailed('the hub\'s own records still owed, looked at before the held texts', e, false); }    
    const tf = textsNow(), cut = Date.now() - 24 * 3600 * 1000, now = atMs || nowH();
    const stale = function (h) { return heldSince(h) <= cut; };
    const due = function (h) { if (shutUntil(h.kind, h.custId, h.orderIds)) return false;
      return h.combineUntil ? h.combineUntil <= now : !combinedOnly; };
    tf.held.filter(function (h) { return stale(h) && !releasing.has(h.heldId) && !sentNow.has(h.heldId); }).forEach(function (h) { services.record('text.released', h.heldId, { heldId: h.heldId, status: 'stale' }); });
    const batch = tf.held.filter(function (h) { return !stale(h) && !releasing.has(h.heldId) && !sentNow.has(h.heldId) && due(h); }).slice(0, 40);
    return Promise.all(batch.map(function (h) {
      if ((h.kind === 'ready' || h.kind === 'reminder'  ) && h.orderIds && h.orderIds.length && !stillNamed(h).length) { services.record('text.released', h.heldId, { heldId: h.heldId, status: 'withdrawn' }); return 'withdrawn'; }
      const by = standIn(h, tf); if (by) { services.record('text.released', h.heldId, { heldId: h.heldId, status: 'replaced', by: String(by).slice(0, 40) }); return 'replaced'; }
      releasing.add(h.heldId); return gate.send(h.to, h.body).then(function (r) { const p = releaseOf(h.heldId, r); services.record('text.released', h.heldId, p); releasing.delete(h.heldId);
        if (h.combineUntil && h.custId) services.automation.followUp(r, { to: h.to, body: h.body }, h.kind, h.custId);
        return p.status; }); }));
  }
  /* @sms @switch @startup */
  function letGoHeld() { if (sms.on || !(opts.env || process.env).DCPOS_V2_SMS_STOPPED || storeProblem()) return 0; const l = textsNow().held.slice(); l.forEach(function (h) { services.record('text.released', h.heldId, { heldId: h.heldId, status: 'withdrawn', error: SMS_OFF.slice(0, 120) }); }); return l.length; }
  /* @sms @switch @customer */
  function broadcastRoute(j, reply, d) {
    if (!sms.on) { reply(200, { ok: false, off: true, error: 'texting is switched off on the hub — no group text was sent. Ask the owner to turn it back on.' }); return; }
    if (!(sms.sid && sms.token && sms.from)) { reply(200, { ok: false, error: 'Twilio is not set up on the hub' }); return; }
    const dc = doors.check('broadcast', j.grant, d.station, {}); if (!dc.ok) { reply(200, { ok: false, refused: true, pin: true, error: dc.refused }); return; }
    const text = String(j.body || '').slice(0, 1000); const seen = {}; let nums = [].concat(j.numbers || []).map(function (n) { return String(n || '').replace(/[^0-9]/g, '').slice(-10); }).filter(function (n) { if (n.length !== 10 || seen[n]) return false; seen[n] = 1; return true; });
    if (!text) { reply(200, { ok: false, error: 'empty message' }); return; } if (!nums.length) { reply(200, { ok: false, error: 'no recipients' }); return; } if (nums.length > 2000) nums = nums.slice(0, 2000);
    doors.noteTexts(d.station, nums.length);
    let sent = 0, skipped = 0, queued = 0; const quiet = gate.quiet(), held = [], endWork = work.begin('group', nums.length + ' numbers', true);
    Promise.all(nums.map(function (to) { if (gate.optedOut(to)) { skipped++; return Promise.resolve(); } if (quiet) { held.push(to); queued++; return Promise.resolve(); } return gate.send(to, text).then(function (r) { if (r && r.ok) sent++; else skipped++; }); }))
      .then(function () { return holdMany(held, text, 'broadcast'); })
      .then(function () { endWork(); reply(200, { ok: true, sent: sent, skipped: skipped, queued: queued, total: nums.length }); }, function (e) { endWork(); reply(200, { ok: false, sent: sent, skipped: skipped, queued: 0, total: nums.length, error: 'the held texts could not be recorded: ' + String((e && e.message) || e) }); });
  }
  const cardsCfg = opts.cards || { on: process.env.DCPOS_V2_CARDS === 'on' && SHOP.CARDS === 'reader', back: process.env.DCPOS_V2_CARDS === 'on' };
  const CARD_BACK = { refund: 1, 'void': 1, inquire: 1, resolve: 1, settle: 1, held: 1, intent: 1 };
  const CARD_WORK = { charge: 1, refund: 1, 'void': 1, 'save-card': 1, 'stored-check': 1, verify: 1 };
  const CARD_DATA = opts.dataDir || process.env.DCPOS_V2_DATA || (opts.db ? path.dirname(opts.db) : process.cwd());
  /* @card @storage — THE VAULT */
  const vault = opts.vault || require('./cardvault').vaultFor({ dataDir: CARD_DATA });
  try { const vaultWhy = typeof vault.check === 'function' ? vault.check() : null; if (vaultWhy) stepFailed('the card vault (card-vault.json)', new Error(vaultWhy), true, '💳 The hub cannot use its card vault (card-vault.json): ' + vaultWhy + '. No saved card can be charged and no new card is saved until it is fixed — the file is NOT written over, so every saved card is still in it. Fix on the server: chown -R -h dcpos:dcpos /opt/dcpos/data, then systemctl restart dcpos-hub (or restore the file from the backups: SETUP.md). The steps are below.'); } catch (e) {   }
  const cardsM = require('../aggregates/cards');
  const cardsMemo = { head: -1, cf: null };
