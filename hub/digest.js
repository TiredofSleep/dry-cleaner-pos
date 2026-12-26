'use strict';
function kit(env) {
  var fs = env.fs || require('fs'), path = env.path || require('path'), DATA = env.DATA, SEND = !!env.SEND, WEEKLY = !!env.WEEKLY, post = env.post, ownerEmail = env.ownerEmail || function () { return ''; }, console = env.console || { log: function () {}, error: function () {} };
  var openTickets = env.openTickets || function () { return []; };
const ERRF   = path.join(DATA, 'client-errors.jsonl');
const SEENF  = path.join(DATA, 'error-digest-seen.json');
const WINDOW_MS = 24 * 3600 * 1000;
const CT = t => require('../core/usdates').usWhen(t, SHOP.TIMEZONE);
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
const sigOf = r => [String(r.msg || '').slice(0, 120), String(r.src || '').split('/').pop(), r.line == null ? '' : r.line].join(' | ');
/* @error — every row of the tablets' error record */
function readRows(){
  let raw = ''; try { raw = fs.readFileSync(ERRF, 'utf8'); } catch (e) { return []; }
  return raw.trim().split('\n').map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
}
/* @error — the fault signatures already reported to the owner */
function readSeen(){ try { return JSON.parse(fs.readFileSync(SEENF, 'utf8')) || {}; } catch (e) { return {}; } }
/* @error — saves the reported signatures */
function writeSeen(o){ try { fs.writeFileSync(SEENF, JSON.stringify(o, null, 2)); } catch (e) {} }
/* @error @email — groups 24 hours of tablet errors by signature and e-mails only what is new */
async function digestMain(now){
  const rows = readRows();
  const tickets = WEEKLY ? [] : (openTickets() || []);
  if (tickets.length) console.log('support tickets open: ' + tickets.length);
  if (!rows.length && !tickets.length) { console.log('no client-errors.jsonl yet — nothing to do'); return { fresh: [], reRaise: [], blips: [], sent: false, tickets: 0 }; }

  const recent = rows.filter(r => (now - (r.ts || 0)) <= WINDOW_MS);
  const groups = {};
  recent.forEach(r => {
    const k = sigOf(r);
    const g = groups[k] || (groups[k] = { sig: k, n: 0, first: r.ts, last: r.ts, devs: {}, screens: {}, msg: r.msg, src: r.src, line: r.line, stack: r.stack });
    g.n += (r.n || 1); g.last = Math.max(g.last, r.ts || 0); g.first = Math.min(g.first, r.ts || 0);
    if (r.dev) g.devs[r.dev] = 1;
    if (r.screen) g.screens[r.screen] = 1;
  });

  const seen = readSeen();
  const fresh = [], known = [];
  Object.keys(groups).forEach(k => (seen[k] ? known : fresh).push(groups[k]));

  const isBlip = g => /resource failed to load/i.test(g.msg || '');
  const freshReal = fresh.filter(g => !isBlip(g));
  const freshBlip = fresh.filter(g => isBlip(g));

  const reRaise = WEEKLY ? known.filter(g => g.n >= 3) : [];
  if (freshBlip.length) console.log('(' + freshBlip.length + ' new resource-load blip(s) suppressed from the daily alarm — transient/self-healing; a persistent one still surfaces in the weekly re-raise)');
  if (!freshReal.length && !reRaise.length && !tickets.length) {
    console.log('nothing new in the last 24h (' + Object.keys(groups).length + ' known fault group(s) still active) — sending nothing');
    Object.keys(groups).forEach(k => { seen[k] = seen[k] || { first: groups[k].first }; seen[k].last = groups[k].last; seen[k].n = (seen[k].n || 0) + groups[k].n; });
    if (SEND) writeSeen(seen);
    return { fresh: [], reRaise: [], blips: freshBlip, sent: false, tickets: 0 };
  }

  const line = g => '<li style="margin:0 0 10px"><b>' + esc(g.msg) + '</b><br>'
    + '<span style="color:#555;font-size:13px">' + g.n + ' time' + (g.n === 1 ? '' : 's')
    + ' · ' + Object.keys(g.devs).join(', ')
    + (Object.keys(g.screens).length ? ' · on ' + Object.keys(g.screens).join(', ') : '')
    + ' · first ' + CT(g.first) + ', latest ' + CT(g.last) + '</span>'
    + (g.src ? '<br><span style="color:#777;font-size:12px">' + esc(String(g.src).split('/').pop()) + (g.line ? ':' + g.line : '') + '</span>' : '')
    + '</li>';
  const ageOf = t => Math.max(0, Math.floor((now - (t.ts || now)) / 86400000));
  const ageWords = d => d === 0 ? 'today' : d + ' day' + (d === 1 ? '' : 's');
  const tline = t => '<li style="margin:0 0 6px">' + esc(t.by || 'someone') + ' · ' + esc(t.ws || 'a tablet') + (t.screen ? ' · on ' + esc(t.screen) : '')
    + ' · <span style="color:#555">opened ' + CT(t.ts) + ' — ' + (ageOf(t) === 0 ? 'today' : ageWords(ageOf(t)) + ' waiting') + '</span></li>';
  const oldest = tickets.length ? Math.max.apply(null, tickets.map(ageOf)) : 0;

  const html = '<div style="font-family:Arial,Helvetica,sans-serif;color:#111;max-width:640px">'
    + '<h2 style="margin:0 0 4px">🩹 '+SHOP.SHORT+' POS — what the stations reported</h2>'
    + '<p style="color:#555;margin:0 0 14px">Last 24 hours, to ' + CT(now) + ' ' + STORES.zone + '.</p>'
    + (freshReal.length ? '<h3 style="color:#c0392b;margin:0 0 6px">NEW — ' + freshReal.length + ' fault' + (freshReal.length === 1 ? '' : 's') + ' not seen before</h3><ul style="padding-left:18px">' + freshReal.map(line).join('') + '</ul>' : '')
    + (reRaise.length ? '<h3 style="color:#b8730f;margin:14px 0 6px">STILL HAPPENING — known, not yet fixed</h3><ul style="padding-left:18px">' + reRaise.map(line).join('') + '</ul>' : '')
    + (tickets.length ? '<h3 style="color:#1f5fa8;margin:14px 0 6px">SUPPORT — ' + tickets.length + ' ticket' + (tickets.length === 1 ? '' : 's') + ' open' + (oldest ? ', the oldest ' + ageWords(oldest) + ' old' : ', opened today') + '</h3><ul style="padding-left:18px">' + tickets.slice(0, 20).map(tline).join('') + '</ul>'
      + (tickets.length > 20 ? '<p style="color:#555;font-size:13px;margin:0">… and ' + (tickets.length - 20) + ' more.</p>' : '')
      + '<p style="color:#555;font-size:13px;margin:4px 0 0">Read them and mark each fixed on a tablet: the 🆘 Support button (top bar), signed in as the owner or a manager.</p>' : '')
    + '<p style="color:#777;font-size:12px;margin-top:16px">You only get this email when something NEW appears' + (tickets.length ? ', or while a support ticket is open' : '') + ', so it is worth reading. '
    + 'Full detail in the POS: Admin → 🩹 Errors.</p></div>';

  console.log('NEW: ' + freshReal.length + '   still-happening re-raised: ' + reRaise.length + '   blips suppressed: ' + freshBlip.length);
  freshReal.concat(reRaise).forEach(g => console.log('   x' + String(g.n).padStart(3) + '  ' + Object.keys(g.devs).join(',') + '  ' + String(g.msg).slice(0, 76)));

  if (!SEND) { console.log('\nREPORT ONLY — nothing emailed. Re-run with --send.'); return { fresh: freshReal, reRaise: reRaise, blips: freshBlip, sent: false, reportOnly: true, html: html, tickets: tickets.length }; }

  const to = ownerEmail();
  const said = freshReal.length ? [freshReal.length + ' new fault' + (freshReal.length === 1 ? '' : 's')] : reRaise.length ? [reRaise.length + ' fault' + (reRaise.length === 1 ? '' : 's') + ' still happening'] : [];
  if (tickets.length) said.push(tickets.length + ' support ticket' + (tickets.length === 1 ? '' : 's') + ' open' + (said.length || !oldest ? '' : ' (the oldest ' + ageWords(oldest) + ' old)'));
  const subj = SHOP.SHORT+' POS — ' + said.join(' · ');
  const r = await post('/api/email', { to: to, subject: subj, html: html });
  console.log('email → ' + to + ' : ' + r.status + ' ' + (r.json ? JSON.stringify(r.json).slice(0, 120) : r.raw));
  if (r.status === 200 && r.json && r.json.ok !== false) {
    Object.keys(groups).forEach(k => { seen[k] = seen[k] || { first: groups[k].first }; seen[k].last = groups[k].last; seen[k].n = (seen[k].n || 0) + groups[k].n; seen[k].reported = now; });
    writeSeen(seen);
    console.log('marked ' + Object.keys(groups).length + ' signature(s) as reported');
    return { fresh: freshReal, reRaise: reRaise, blips: freshBlip, sent: true, to: to, subject: subj, tickets: tickets.length };
  } else {
    console.error('** the email did not go — NOT marking anything seen, so tomorrow tries again');
    return { fresh: freshReal, reRaise: reRaise, blips: freshBlip, sent: false, to: to, subject: subj, error: String((r.json && r.json.error) || r.raw || 'no answer'), tickets: tickets.length };
  }
}
  return { digestMain: digestMain, sigOf: sigOf, readRows: readRows, readSeen: readSeen, ERRF: ERRF, SEENF: SEENF };
}
const STORES = require('../core/stores');
const SHOP = require('../core/shop');
const nodePath = require('path'), nodeFs = require('fs'), TF = require('./tabletfaults');
const pad2 = function (n) { return String(n).padStart(2, '0'); };
/* @clock — the hub's local day as YYYY-MM-DD, the key a daily run claims */
function localDay(t) { return t.getFullYear() + '-' + pad2(t.getMonth() + 1) + '-' + pad2(t.getDate()); }
/* @error @email */
function ticketRows(view) {
  if (typeof view !== 'function') return [];
  const sv = view('support');
  return ((sv && sv.open) || []).filter(require('../aggregates/support').isReport).slice().sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); }).map(function (t) { return { by: String(t.by || '').slice(0, 60), ws: String(t.ws || '').slice(0, 60), screen: TF.screenWords(t.screen), ts: Number(t.ts) || 0 }; });
}
/* @error @email @hub @switch — the digest as the hub's own job */
function digestFor(o) {
  const nowFn = o.now || Date.now;
  const mailOk = function () { return !!(o.mail && o.mail.on && o.mail.configured && o.mail.configured()); };
  /* @error @email */
  function run(nowMs, send, weekly) {
    const lines = [];
    const k = kit({ fs: nodeFs, path: nodePath, DATA: o.dataDir, SEND: !!send, WEEKLY: !!weekly, console: { log: function (l) { lines.push(String(l)); }, error: function (l) { lines.push(String(l)); } },
      openTickets: function () { return ticketRows(o.view); },
      ownerEmail: function () { return String((o.mail && o.mail.kit && o.mail.kit.GM && o.mail.kit.GM.bcc) || ''); },
      post: function (path, body) { if (!body || !body.to) return Promise.resolve({ status: 0, json: { ok: false, error: 'no owner address on the hub (DCPOS_SMTP_BCC)' }, raw: '' });
        return Promise.resolve(o.mail.send({ to: [body.to], subject: body.subject, html: body.html })).then(function (r) { return { status: 200, json: r || { ok: false }, raw: '' }; }); } });
    return k.digestMain(nowMs).then(function (r) { return Object.assign({ lines: lines }, r || {}); });
  }
  const log = function (type, detail) { if (o.record) o.record('audit.logged', 'digest', { job: 'digest', type: type, detail: String(detail).slice(0, 600) }); };
  const told = function (r, weekly) { const d = (r.fresh || []).length + ' new · ' + (r.reRaise || []).length + ' still happening' + (r.tickets ? ' · ' + r.tickets + ' support ticket' + (r.tickets === 1 ? '' : 's') + ' open' : '') + (weekly ? ' (the Sunday re-raise)' : '');
    if (r.sent) log('Error digest emailed', d + ' → the owner'); else if (r.error) log('Error digest NOT emailed', d + ' · ' + r.error + ' — not marked seen; tomorrow tries again'); };
  /* @email @error */
  async function check() {
    if (!o.on) return { ran: false, why: 'the automatic work is switched off on the hub (the owner turns it back on)' };
    if (!mailOk()) return { ran: false, why: 'e-mail is switched off on the hub (the owner turns it back on)' };
    if (!o.dataDir) return { ran: false, why: 'the hub has no data folder' };
    const now = nowFn(), t = new Date(now), day = localDay(t), mins = t.getHours() * 60 + t.getMinutes(), out = { ran: false };
    if (mins >= 8 * 60 + 30 && o.claims.get('digest') !== day) { o.claims.set('digest', day); out.daily = await run(now, true, false); out.ran = true; told(out.daily, false); }
    if (t.getDay() === 0 && mins >= 9 * 60 && o.claims.get('digestWeekly') !== day) { o.claims.set('digestWeekly', day); out.weekly = await run(now, true, true); out.ran = true; told(out.weekly, true); }
    if (!out.ran) out.why = mins < 8 * 60 + 30 ? 'before 8:30 AM' : 'already ran today';
    return out;
  }
  /* @error — what the digest would say right now, sending and marking nothing */
  function report(nowMs, weekly) { return run(nowMs == null ? nowFn() : nowMs, false, weekly); }
  return { check: check, report: report };
}
module.exports = { kit: kit, digestFor: digestFor, ticketRows: ticketRows, localDay: localDay };
