'use strict';
function kit(env) {
  var fs = env.fs, path = env.path || require('path'), DATA = env.DATA || '', DBF = env.DBF || 'dcpos-db.json', SEND = !!env.SEND, loadSandbox = env.loadSandbox, post = env.post, ownerEmail = env.ownerEmail || function () { return ''; }, console = env.console || { log: function () {}, error: function () {} };
const DAY = 86400000, WINDOW = 7 * DAY, SETTLE = 30 * 60000, STUCK = 3 * DAY;
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
const CT = t => require('../core/usdates').usWhen(t, SHOP.TIMEZONE);
const dayCT = t => new Date(t).toLocaleDateString('en-CA', { timeZone: SHOP.TIMEZONE });
const d10 = s => String(s || '').replace(/\D/g, '').slice(-10);
/* @customer — a name for a person to read, business first when there is one */
function custName(c){ if(!c) return ''; var nm=((c.first||'')+' '+(c.last||'')).trim(); if(c.isBusiness&&(c.business||'').trim()) return c.business.trim()+(nm?' ('+nm+')':''); return nm; }
/* @sms @rack @report */
async function readyCheckMain(now){
  let raw; try { raw = JSON.parse(fs.readFileSync(DBF, 'utf8')); } catch (e) { console.error('cannot read ' + DBF + ': ' + e.message); return { refused: true }; }
  const db = raw.db || raw;
  if (!Array.isArray(db.orders) || !Array.isArray(db.customers)) { console.error('the database has no orders/customers — refusing a reassuring empty read'); return { refused: true }; }

  const told = {};
  try { fs.readFileSync(path.join(DATA, 'sms-archive.jsonl'), 'utf8').split('\n').forEach(l => { if (!l) return; try { const m = JSON.parse(l);
    if (m.dir === 'in' || m.status === 'failed') return; if (!(m.kind === 'ready' || /ready for pickup/i.test(m.body || ''))) return;
    const n = d10(m.to); (told[n] = told[n] || []).push(m.ts || 0); } catch (e) {} }); } catch (e) { console.error('no sms-archive.jsonl — cannot tell who was texted'); return { refused: true }; }

  const ctx = loadSandbox();
  ctx.sandbox.__LIVE = db;
  const run = c => ctx.vm.runInContext(c, ctx.sandbox, { timeout: 30000 });
  run('DB = __LIVE; fetch = function(){ throw new Error("ready-text-check is read-only"); }; saveDB=function(){};');
  const rows = JSON.parse(run('JSON.stringify((DB.orders||[]).filter(function(o){ return o && ["Ready","Racked"].indexOf(o.status)>=0 && o.readyAt && ' + now + '-o.readyAt<' + WINDOW + '; }).map(function(o){ var c=cust(o.customerId)||{};' +
    ' var nums=[c.phone].concat((c.phones||[]).map(function(p){ return p && p.number; })).filter(Boolean);' +
    ' return {n:o.number, cid:o.customerId, who:custName(c), at:o.readyAt, rack:o.rackLoc||"", stamped:!!o.readyTextAt, called:!!o.readyCallAt, route:orderIsRoute(o), can:smsCanText(c), held:readyHold(o), nums:nums}; }))'));

  const never = [], call = [], stuck = [], seenCall = {};
  const today = dayCT(now);
  rows.forEach(r => {
    if (r.route) return;
    const inArchive = r.nums.some(n => (told[d10(n)] || []).some(t => t >= r.at - 2 * 60000));
    if (r.stamped || inArchive) return;
    if (r.held) { if (now - r.at >= STUCK) stuck.push(r); return; }
    if (!r.can) { if (!r.called && dayCT(r.at) === today && !seenCall[r.cid]) { seenCall[r.cid] = 1; call.push(r); } return; }
    if (now - r.at >= SETTLE) never.push(r);
  });
  const line = r => r.who + ' · ' + r.n + (r.rack ? ' @ ' + r.rack : '') + ' · on the rack since ' + CT(r.at);
  const out = [];
  out.push('📲 ready-text check · ' + CT(now) + ' · ' + rows.length + ' order(s) readied in the last 7 days');
  out.push('  NEVER TOLD (' + never.length + ')'); never.forEach(r => out.push('    ' + line(r)));
  out.push('  CALL THESE — racked today, no textable number (' + call.length + ')'); call.forEach(r => out.push('    ' + line(r)));
  out.push('  STUCK BAG — waiting 3+ days on the rest of its drop-off (' + stuck.length + ')'); stuck.forEach(r => out.push('    ' + line(r)));
  console.log(out.join('\n'));
  try { fs.writeFileSync(path.join(DATA, 'ready-text-check-last.txt'), out.join('\n') + '\n'); } catch (e) {}

  if (!never.length && !call.length && !stuck.length) { console.log('nothing to report — no email (silence is the design)'); return { never: never, call: call, stuck: stuck, out: out, sent: false }; }
  if (!SEND) { console.log('\nREPORT ONLY — nothing emailed. Re-run with --send.'); return { never: never, call: call, stuck: stuck, out: out, sent: false, reportOnly: true }; }
  const sect = (title, note, list) => list.length ? '<h3 style="margin:14px 0 4px">' + esc(title) + ' (' + list.length + ')</h3><p style="color:#555;margin:0 0 4px">' + esc(note) + '</p><ul>' + list.map(r => '<li>' + esc(line(r)) + '</li>').join('') + '</ul>' : '';
  const html = '<div style="font-family:Arial,Helvetica,sans-serif;color:#111">'
    + '<h2 style="margin:0 0 6px">📲 End-of-day ready-text check</h2>'
    + sect('Never told their clothes are ready', 'Textable customers on the rack with no ready text. This should never happen — the app texts these within about 15 minutes. Call them, then look at Admin → Integrations: Texting must say ON.', never)
    + sect('Call these — no textable number', 'Racked today; the customer has no number that can take a text (landline, opted out, or none on file).', call)
    + sect('Stuck bags', 'Finished and racked, but waiting 3+ days for another bag of the same drop-off — that bag is probably lost in the building or never scanned. Its text goes out when it is found.', stuck)
    + '<p style="color:#777;font-size:12px;margin-top:16px">You only get this email when somebody is on one of these lists. Nothing was sent to any customer.</p></div>';
  const to = ownerEmail();
  const r = await post('/api/email', { to: to, subject: SHOP.SHORT+' POS — ready-text check: ' + [never.length && never.length + ' never told', call.length && call.length + ' to call', stuck.length && stuck.length + ' stuck'].filter(Boolean).join(', '), html: html });
  console.log('email → ' + to + ' : ' + r.status + ' ' + (r.json ? JSON.stringify(r.json).slice(0, 120) : r.raw));
  if (!(r.json && r.json.ok)) return { never: never, call: call, stuck: stuck, out: out, sent: false, to: to, error: String((r.json && r.json.error) || r.raw || 'no answer') }; return { never: never, call: call, stuck: stuck, out: out, sent: true, to: to };
}
  return { readyCheckMain: readyCheckMain, custName: custName, CT: CT, dayCT: dayCT, d10: d10, WINDOW: WINDOW, SETTLE: SETTLE, STUCK: STUCK };
}
const SHOP = require('../core/shop');
const nodeVm = require('vm'), nodePath = require('path'), nodeFs = require('fs');
const DBF_V2 = '(the hub\'s facts)';
/* @shadow @sms @fold */
function v1Shapes(events) {
  const need = function (m) { return require('../' + m); };
  const book = need('aggregates/pricebook').fold(events), orders = need('aggregates/orders').fold(events).orders, customers = need('aggregates/customers').fold(events).customers;
  const money = need('aggregates/money').fold(events), texts = need('aggregates/texts').fold(events), inbox = need('aggregates/inbox').fold(events);
  const tk = need('core/texts').kitFor(book, orders, customers, money);
  const calls = (inbox.messages || []).filter(function (m) { return m && m.internal && m.custId; });
  const db = { settings: {}, customers: Object.keys(tk.custById).map(function (id) { return tk.custById[id]; }),
    orders: orders.map(function (o) { const x = tk.v1Order(o); x.readyAt = o.readyAt || null; x.rackLoc = o.where || ''; x.readyTextAt = texts.told[o.id] || null;
      const c = calls.filter(function (m) { return m.custId === o.custId && (m.ts || 0) >= (o.readyAt || 0); })[0]; x.readyCallAt = c ? c.ts : null; return x; }) };
  const released = texts.released || new Map();
  const counts = function (t) { if (t.status === 'sent') return true; if (t.status !== 'queued' && t.status !== 'held') return false; const r = t.heldId ? released.get(t.heldId) : null; return !r || r.status === 'sent'; };
  const archive = texts.list.filter(counts).map(function (t) { return JSON.stringify({ dir: 'out', ts: t.at, to: t.to, kind: t.kind, status: t.status, body: t.body }); }).join('\n');
  return { db: db, archive: archive, tk: tk };
}
const pad2 = function (n) { return String(n).padStart(2, '0'); };
/* @clock — the shop's calendar day */
function localDay(t) { return t.getFullYear() + '-' + pad2(t.getMonth() + 1) + '-' + pad2(t.getDate()); }
/* @sms @report @hub */
function readyCheckFor(o) {
  const nowFn = o.now || Date.now;
  const mailOk = function () { return !!(o.mail && o.mail.on && o.mail.configured && o.mail.configured()); };
  /* @sms @report — one ready-text check on the facts as they are now */
  function run(nowMs, send) {
    const v = v1Shapes(o.events()), lines = [];
    const shimFs = { readFileSync: function (f) { if (f === DBF_V2) return JSON.stringify({ db: v.db }); if (nodePath.basename(String(f)) === 'sms-archive.jsonl') return v.archive; throw new Error('not a file the check reads: ' + f); },
      writeFileSync: function (f, text) { if (o.dataDir) nodeFs.writeFileSync(nodePath.join(o.dataDir, nodePath.basename(String(f))), text); } };
    let k = null;
    k = kit({ fs: shimFs, path: nodePath, DATA: o.dataDir || '', DBF: DBF_V2, SEND: !!send, console: { log: function (l) { lines.push(String(l)); }, error: function (l) { lines.push(String(l)); } },
      loadSandbox: function () { return { vm: nodeVm, sandbox: nodeVm.createContext({ orderIsRoute: v.tk.orderIsRoute, smsCanText: v.tk.smsCanText, readyHold: v.tk.readyHold, cust: function (id) { return v.tk.custById[id] || null; }, custName: function (c) { return k.custName(c); } }) }; },
      ownerEmail: function () { return String((o.mail && o.mail.kit && o.mail.kit.GM && o.mail.kit.GM.bcc) || ''); },
      post: function (path, body) { if (!body || !body.to) return Promise.resolve({ status: 0, json: { ok: false, error: 'no owner address on the hub (DCPOS_SMTP_BCC)' }, raw: '' });
        return Promise.resolve(o.mail.send({ to: [body.to], subject: body.subject, html: body.html })).then(function (r) { return { status: 200, json: r || { ok: false }, raw: '' }; }); } });
    return k.readyCheckMain(nowMs).then(function (r) { return Object.assign({ lines: lines }, r || {}); });
  }
  const counts = function (r) { return (r.never || []).length + ' never told · ' + (r.call || []).length + ' to call · ' + (r.stuck || []).length + ' stuck'; };
  const log = function (type, detail) { if (o.record) o.record('audit.logged', 'readycheck', { job: 'readycheck', type: type, detail: String(detail).slice(0, 600) }); };
  /* @sms @report @clock — from 7:30 PM, once an evening */
  async function check() {
    if (!o.on) return { ran: false, why: 'the automatic work is switched off on the hub (the owner turns it back on)' };
    if (!mailOk()) return { ran: false, why: 'e-mail is switched off on the hub (the owner turns it back on)' };
    const now = nowFn(), t = new Date(now), day = localDay(t);
    if (t.getHours() < 19 || (t.getHours() === 19 && t.getMinutes() < 30)) return { ran: false, why: 'before 7:30 PM' };
    if (o.claims.get('readycheck') === day) return { ran: false, why: 'already ran this evening' };
    o.claims.set('readycheck', day);
    const r = await run(now, true);
    if (r.sent) log('Ready-text check emailed', counts(r) + ' → the owner');
    else if (r.error) log('Ready-text check NOT emailed', counts(r) + ' · ' + r.error);
    return Object.assign({ ran: true, day: day }, r);
  }
  /* @sms @report — what the ready-text check would say now, sending nothing */
  function report(nowMs) { return run(nowMs == null ? nowFn() : nowMs, false); }
  return { check: check, report: report };
}
module.exports = { kit: kit, readyCheckFor: readyCheckFor, v1Shapes: v1Shapes };
