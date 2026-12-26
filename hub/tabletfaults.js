'use strict';
const crypto = require('crypto');
const OBS = require('./obswatch');
const SYNC_FAIL_MS = 5 * 60000, BEHIND_FACTS = 25, BEHIND_MS = 10 * 60000, CALLING_GAP_MS = 3 * 60000, MAX_TABLETS = 200, MAX_KINDS = 50, STALE_MS = 24 * 3600e3, ROWS_READ = 50;
const MSG_READ = 400;
const LIST_ONLY_KINDS = ['tablet-error', 'tablet-sync', 'tablet-behind'];
const NOT_TABLETS = ['v1-shadow', 'hub-services'];
const SCREENS = { home: 'Home', customers: 'Customers', detail: 'Detail', assemble: 'Assembly', rack: 'Rack', quote: 'Quote', search: 'Search', checklist: 'Checklist', route: 'Route',
  messages: 'Messages', owed: 'Owed', admin: 'Admin', settings: 'Settings', drawer: 'Drawer', clock: 'Time clock', graphs: 'Graphs', hsl: 'HSL', theft: 'Theft', reports: 'Reports' };
const TROUBLE_WORDS = {
  revoked: 'the hub says this device\'s access was ended — it may be an old tablet that was replaced and is still switched on',
  'rescue-over': 'the hub says its time to hand in its offline work is over',
  malformed: 'the hub cannot read what it sends — an old or broken page',
  'too-large': 'it sends more at once than the hub takes',
  'too-slow': 'its connection is too slow to finish sending',
  'hub-error': 'the hub hit an error answering it',
  refused: 'the hub refused it'
};

/* @error @hub — AN ERROR'S KIND */
function errorKindOf(msg) {
  return String(msg == null ? '' : msg).slice(0, MSG_READ).split('\n')[0].toLowerCase()
    .replace(/\S+@\S+/g, '#').replace(/\S*\d\S*/g, '#').replace(/\s+/g, ' ').trim().slice(0, 160);
}
/* @error @hub — a kind kept as a 16-character hash */
function kindHash(kind) { return crypto.createHash('sha1').update(String(kind)).digest('hex').slice(0, 16); }
/* @error @screen — a screen's name for a note, only from the closed list of the station's screens */
function screenWords(s) { return typeof s === 'string' && Object.prototype.hasOwnProperty.call(SCREENS, s) ? SCREENS[s] : ''; }
/* @sync @error — what kind of refusal the hub answered a tablet's call with */
function syncTrouble(refused) {
  const s = String(refused || '');
  if (/cannot read its store|could not make it durable|could not take its new identity|^storage:|^busy/.test(s)) return 'hub';
  if (/was revoked/.test(s)) return 'revoked';
  if (/time to hand in its offline work is over/.test(s)) return 'rescue-over';
  if (/^malformed/.test(s)) return 'malformed';
  if (/too large/.test(s)) return 'too-large';
  if (/^too slow/.test(s)) return 'too-slow';
  if (/^hub error/.test(s)) return 'hub-error';
  return 'refused';
}
/* @sync @hub — what one answer says of a tablet's call */
function callOutcome(dir, a) {
  if (!a || typeof a !== 'object') return { outcome: 'failed', trouble: 'hub-error', behind: null };
  if (typeof a.refused === 'string' && a.refused) { const t = syncTrouble(a.refused); return { outcome: t === 'hub' ? 'neutral' : 'failed', trouble: t, behind: null }; }
  if (dir === 'push') {
    const acks = Array.isArray(a.eventAcks) ? a.eventAcks : [];
    if (!acks.length || acks.some(function (x) { return x && x.ok; })) return { outcome: 'good', trouble: null, behind: null };
    return { outcome: 'neutral', trouble: acks.every(function (x) { return x && /^storage:/.test(String(x.reason || '')); }) ? 'hub' : 'facts', behind: null };
  }
  const behind = Number.isInteger(a.head) && Number.isInteger(a.from) ? Math.max(0, a.head - a.from) : null;
  return { outcome: 'good', trouble: null, behind: behind };
}
/* @error @hub — the words for a new kind of error on a tablet */
function sayTabletError(station, n, screen) {
  return 'Tablet "' + station + '" hit a kind of error it had not hit before today' + (screen ? ', on its ' + screen + ' screen' : '') + '.' +
    (n > 1 ? ' That makes ' + n + ' new kinds of error on this tablet today.' : '') +
    ' Staff there may have seen "Something on this screen did not finish". What happened is listed in Admin → Devices → 🩹 Errors (no customer details are copied here). If staff say something is not working, or it keeps coming back, close Chrome on that tablet all the way and open it again. The steps are below.';
}
/* @sync @hub — the words for a tablet whose syncs keep failing */
function sayTabletSync(station, mins, out, inn, trouble) {
  const what = out && inn ? 'Work recorded on it is not reaching the other tablets, and it is not getting theirs.' : out ? 'Work recorded on it is not reaching the other tablets.' : 'It is not getting the work recorded on the other tablets, so what it shows may be out of date.';
  return 'Tablet "' + station + '" has not been able to sync with the hub for ' + mins + ' minutes, though it keeps trying (' + (TROUBLE_WORDS[trouble] || TROUBLE_WORDS.refused) + '). ' + what +
    ' Nothing on it is lost: it keeps its work until the hub takes it. Reload the page on that tablet and check its Wi-Fi; if it was replaced or retired, a manager sets it up again (Admin → Devices). If it does not clear: the steps are below.';
}
/* @sync @hub — the words for a tablet that stays behind */
function sayTabletBehind(station, mins, n, limit) {
  return 'Tablet "' + station + '" has been more than ' + limit + ' changes behind the hub for ' + mins + ' minutes (' + n + ' behind at its last sync), though it keeps syncing. What staff see on it may be out of date — an order, payment or punch recorded on another tablet may not show there yet. Reloading the page on that tablet usually fixes it; if it does not, close Chrome all the way and open it again. The steps are below.';
}

/* @hub @watchdog @sync @station — THE WATCH for one hub */
function faultsFor(o) {
  o = o || {};
  const nowFn = o.now || Date.now, notify = o.notify || function () {}, maxTablets = o.maxTablets || MAX_TABLETS, maxKinds = o.maxKinds || MAX_KINDS;
  const tablets = new Map(), kinds = new Map();
  let today = '', dayMinute = NaN;
  /* @clock @hub — the watch's time */
  function clock() { let t; try { t = Number(nowFn()); } catch (e) { t = NaN; } return Number.isFinite(t) ? t : Date.now(); }
  /* @clock @hub — the shop's day of t */
  function roll(t) {
    const m = Math.floor(t / 60000); if (m === dayMinute) return today; dayMinute = m;
    const d = OBS.dayOf(t); if (d === today) return d;
    today = d; kinds.clear(); tablets.forEach(function (s, k) { if (t - s.lastCall > STALE_MS) tablets.delete(k); });
    return d;
  }
  /* @hub @error — one alert to the hub's notify */
  function tell(a) { try { notify(a); } catch (e) {} }
  /* @error @hub */
  function errors(station, rows) {
    if (typeof station !== 'string' || !station || NOT_TABLETS.indexOf(station) >= 0 || !Array.isArray(rows)) return 0;
    const t = clock(), day = roll(t);
    let k = kinds.get(station);
    if (!k) { if (kinds.size >= maxTablets) kinds.delete(kinds.keys().next().value); k = new Set(); kinds.set(station, k); }
    let fresh = 0, screen = '';
    rows.slice(0, ROWS_READ).forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      const msg = String(r.msg == null ? '' : r.msg).slice(0, MSG_READ);
      if (String(r.kind || '') === 'resource' || /resource failed to load/i.test(msg)) return;
      const h = kindHash(errorKindOf(msg));
      if (k.has(h) || k.size >= maxKinds) return;
      k.add(h); fresh++; screen = screenWords(r.screen) || screen;
    });
    if (fresh) tell({ key: 'tablet-error:' + station + ':' + day, kind: 'tablet-error', station: station, ts: t, note: sayTabletError(station, k.size, screen) });
    return fresh;
  }
  /* @sync @hub @watchdog — one push or pull of a tablet, as the hub answered it */
  function answered(who, dir, answer) {
    if (!who || typeof who.station !== 'string' || !who.station || NOT_TABLETS.indexOf(who.station) >= 0) return null;
    const t = clock(), day = roll(t), key = String(who.device || who.station), d = dir === 'push' ? 'push' : 'pull', raised = [];
    let s = tablets.get(key);
    if (s) { tablets.delete(key); if (t - s.lastCall > CALLING_GAP_MS) { s.push = null; s.pull = null; s.behind = null; } }
    else { while (tablets.size >= maxTablets) tablets.delete(tablets.keys().next().value); s = { station: who.station, lastCall: t, push: null, pull: null, behind: null, toldSync: '', toldBehind: '' }; }
    tablets.set(key, s); s.lastCall = t;
    const c = callOutcome(d, answer);
    if (c.outcome === 'good') s[d] = null;
    else if (c.outcome === 'failed') {
      if (!s[d]) s[d] = { since: t }; s[d].trouble = c.trouble;
      if (t - s[d].since >= SYNC_FAIL_MS && s.toldSync !== day) {
        s.toldSync = day; raised.push('tablet-sync');
        tell({ key: 'tablet-sync:' + who.station + ':' + day, kind: 'tablet-sync', station: who.station, ts: t, note: sayTabletSync(who.station, Math.floor((t - s[d].since) / 60000), !!s.push, !!s.pull, c.trouble) });
      }
    }
    if (d === 'pull' && c.outcome === 'good' && c.behind != null) {
      if (c.behind <= BEHIND_FACTS) s.behind = null;
      else {
        if (!s.behind) s.behind = { since: t }; s.behind.n = c.behind;
        if (t - s.behind.since >= BEHIND_MS && s.toldBehind !== day) {
          s.toldBehind = day; raised.push('tablet-behind');
          tell({ key: 'tablet-behind:' + who.station + ':' + day, kind: 'tablet-behind', station: who.station, ts: t, note: sayTabletBehind(who.station, Math.floor((t - s.behind.since) / 60000), c.behind, BEHIND_FACTS) });
        }
      }
    }
    return { outcome: c.outcome, trouble: c.trouble, behind: c.behind, raised: raised };
  }
  /* @hub @watchdog — what the watch holds now */
  function state() {
    let held = 0; kinds.forEach(function (k) { held += k.size; });
    const list = []; tablets.forEach(function (s, k) { list.push({ device: k, station: s.station, lastCall: s.lastCall, pushFailingSince: s.push ? s.push.since : 0, pullFailingSince: s.pull ? s.pull.since : 0, behindSince: s.behind ? s.behind.since : 0, behind: s.behind ? s.behind.n : 0 }); });
    return { day: today, tablets: tablets.size, stations: kinds.size, kinds: held, list: list };
  }
  return { errors: errors, answered: answered, state: state };
}

module.exports = { faultsFor: faultsFor, errorKindOf: errorKindOf, kindHash: kindHash, screenWords: screenWords, syncTrouble: syncTrouble, callOutcome: callOutcome,
  sayTabletError: sayTabletError, sayTabletSync: sayTabletSync, sayTabletBehind: sayTabletBehind,
  LIST_ONLY_KINDS: LIST_ONLY_KINDS, NOT_TABLETS: NOT_TABLETS, SCREENS: SCREENS, TROUBLE_WORDS: TROUBLE_WORDS,
  SYNC_FAIL_MS: SYNC_FAIL_MS, BEHIND_FACTS: BEHIND_FACTS, BEHIND_MS: BEHIND_MS, CALLING_GAP_MS: CALLING_GAP_MS, MAX_TABLETS: MAX_TABLETS, MAX_KINDS: MAX_KINDS, STALE_MS: STALE_MS };
