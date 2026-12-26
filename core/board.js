'use strict';
const SHOP = require('./shop');
const DAY = 86400000;
const supportA = require('../aggregates/support');
/* @render @input — the one escape for anything a person typed */
function bdEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
/* @admin — who a thread is for, in words */
function toWords(to, storeName) {
  const t = String(to || 'owner');
  if (t === 'owner') return 'the owner'; if (t === 'all') return 'everyone';
  if (/^store:/.test(t)) return (storeName && storeName(t.slice(6))) || ('store ' + t.slice(6));
  if (/^claude/.test(t)) return 'Claude' + (t.indexOf(':') > 0 ? ' · ' + t.split(':')[1] + ' desk' : '');
  return t;
}
/* @admin @employee */
function bdPeople(t) { return supportA.isPrivate(t); }
/* @admin @employee @render — people by name, short */
function peopleNames(ids, nameOf, max) { const ns = (ids || []).map(function (id) { return (nameOf && nameOf(id)) || 'someone'; }), m = max || 3; return ns.length > m ? ns.slice(0, m).join(', ') + ' + ' + (ns.length - m) + ' more' : ns.join(', '); }
/* @admin @render — who a thread */
function audience(t, ctx) {
  const to = (t && t.to) || 'owner', w = (t && t.with) || [], nm = ctx && ctx.nameOf;
  if (to === 'owner' && !(t && t.desk)) return w.length ? peopleNames(w, nm) : 'the owner';
  return toWords(to, ctx && ctx.storeName) + (w.length ? ' + ' + peopleNames(w, nm) : '');
}
/* @admin @error — a 🆘 ticket */
function bdReport(t) { return supportA.isReport(t); }
/* @admin — does this person see the thread */
function bdSees(t, ctx) {
  if (ctx.all) return true; const to = t.to || 'owner', posts = t.posts || [];
  if (bdPeople(t)) return supportA.inThread(t, ctx.me);
  if (bdReport(t)) return !!ctx.me && [t].concat(posts).some(function (x) { return x.actor === ctx.me; });
  return to === 'all' || to === 'store:' + ctx.store || t.ws === ctx.ws || posts.some(function (x) { return x.ws === ctx.ws; }) || (!!ctx.me && (t.with || []).indexOf(ctx.me) >= 0);
}
/* @admin */
function seenKey(t, me) { return bdPeople(t) ? t.id + '|' + String(me || '') : t.id; }
/* @admin */
function newFor(t, seen, me) {
  me = me == null ? '' : String(me); if (!me || !(t.posts || []).length || !supportA.inThread(t, me) || (t.lastAct || '') === me) return false;
  const had = (seen || {})[t.id + '|' + me]; if (t.status === 'done' && had == null) return false;
  return (Number(t.n) || 1) > (Number(had) || 0);
}
/* @admin — the threads this tablet sees */
function threadsFor(view, ctx) {
  const since = (ctx.now || Date.now()) - 14 * DAY;
  return ((view && view.list) || []).filter(function (t) { return bdSees(t, ctx) && (t.status === 'open' || (t.lastAt || t.ts) >= since); })
    .sort(function (a, b) { return ((a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1)) || ((b.lastAt || b.ts) - (a.lastAt || a.ts)); });
}
/* @admin — is the thread new on this tablet */
function bdIsNew(t, seen, ctx) {
  if (bdPeople(t)) return newFor(t, seen, ctx.me);
  const posts = t.posts || [], last = posts[posts.length - 1], had = (seen || {})[t.id]; if (!last || (t.lastSt || last.ws) === ctx.ws) return false;
  if (t.status === 'done' && had == null && !(t.ws === ctx.ws || posts.some(function (x) { return x.ws === ctx.ws; }))) return false;
  return (Number(t.n) || 1) > (Number(had) || 0);
}
/* @admin — Home's line for the 🆘 tickets written at this tablet that have something new from elsewhere */
function answersFor(view, seen, ctx) {
  const names = []; ((view && view.list) || []).forEach(function (t) { if (bdReport(t) && t.actor && t.ws === ctx.ws && !bdSees(t, ctx) && bdIsNew(t, seen, ctx) && names.indexOf(t.by || 'someone') < 0) names.push(t.by || 'someone'); });
  return names;
}
/* @admin — how many threads are new on this tablet */
function newCount(view, seen, ctx) { return threadsFor(view, ctx).filter(function (t) { return bdIsNew(t, seen, ctx); }).length; }
/* @admin @employee */
function messagesFor(view, seen, here, nameOf, told) {
  const names = [], ids = (here || []).map(String), tl = told || {};
  ((view && view.list) || []).forEach(function (t) { if (!bdPeople(t) || t.status !== 'open') return; ids.forEach(function (id) { if (newFor(t, seen, id) && (Number(tl[t.id + '|' + id]) || 0) < (Number(t.n) || 1)) { const n = (nameOf && nameOf(id)) || ''; if (n && names.indexOf(n) < 0) names.push(n); } }); });
  return names;
}
/* @admin — may this person mark a thread done */
function mayClose(t, ctx) { return !!(ctx.all || (bdPeople(t) ? (!!ctx.me && t.actor === ctx.me) : (!bdReport(t) && t.ws === ctx.ws))); }
/* @admin @storage — how many files on a thread are still on the hub, not marked printed */
function unprinted(t) { let n = 0; if (!t || t.status === 'done') return 0; (t.posts || []).forEach(function (x) { if (!x.gone) (x.files || []).forEach(function (f) { if (!(t.printed || {})[f.id]) n++; }); }); return n; }
/* @admin @print — may this tablet say a file was printed */
function mayPrint(t, ctx) { return (t.to || 'owner') === 'store:' + ctx.store; }
/* @render — a time, short */
function bdWhen(ms) { return bdEsc(new Date(ms || 0).toLocaleString([], { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })); }
/* @render — who wrote a post */
function bdWho(x, storeName) { const name = x.by || x.ws || 'someone'; return bdEsc(name) + (x.store && !x.desk ? ' <span class="muted">· ' + bdEsc((storeName && storeName(x.store)) || ('store ' + x.store)) + '</span>' : ''); }
/* @render — one folding part of the board */
function foldHtml(key, ctx, dflt, summary, inner) {
  const f = ctx.fold || {}, open = f[key] == null ? !!dflt : !!f[key];
  return '<details class="bd-fold" data-bd-fold="' + bdEsc(key) + '"' + (open ? ' open' : '') + ' style="margin-top:8px"><summary style="cursor:pointer;padding:6px 2px;font-weight:700">' + summary + '</summary>' + inner + '</details>';
}
/* @render — one thread's row on the list */
function rowHtml(t, seen, ctx) {
  const first = t.posts && t.posts[0] ? t.posts[0] : { text: t.text, by: t.by, ws: t.ws, store: t.store }, n = (t.posts || []).length, nw = bdIsNew(t, seen, ctx);
  const files = (t.posts || []).reduce(function (s, x) { return s + (x.files || []).length; }, 0);
  return '<div class="list-item" data-act="bd-open" data-id="' + bdEsc(t.id) + '" role="button" tabindex="0" style="cursor:pointer;align-items:flex-start' + (t.status === 'open' ? '' : ';opacity:.6') + '"><div style="flex:1">' +
    (nw ? '<span class="pill" style="background:#d9342b;color:#fff">NEW</span> ' : '') + (t.status === 'open' ? '' : '<span class="pill">✓ done</span> ') + '<b>' + bdWho(first, ctx.storeName) + '</b> <span class="muted">→ ' + (bdPeople(t) || (t.with || []).length ? '👥 ' : '') + bdEsc(audience(t, ctx)) + ' · ' + bdWhen(t.lastAt || t.ts) + '</span>' +
    '<div style="font-size:14px">' + bdEsc(String(first.text || '').replace(/\s+/g, ' ').slice(0, 140)) + (String(first.text || '').length > 140 ? '…' : '') + '</div></div>' +
    '<div class="muted" style="white-space:nowrap">' + (files ? '📄 ' + files + ' · ' : '') + '💬 ' + n + '</div></div>';
}
/* @render — the board's list */
function listHtml(threads, seen, ctx) {
  let h = '<div class="row between" style="margin-bottom:6px"><b>📌 Message board</b><button class="go" data-act="bd-new">➕ New message</button></div>';
  if (!threads.length) return h + '<p class="muted">Nothing on the board. ➕ New message starts a thread — choose who is in it: the owner, a store, everyone, Claude, or the people you tick.</p>';
  const nw = function (t) { return bdIsNew(t, seen, ctx); }, open = threads.filter(function (t) { return t.status === 'open'; }), msgs = open.filter(function (t) { return !bdReport(t); }), reps = open.filter(bdReport);
  const fresh = threads.filter(function (t) { return t.status !== 'open' && nw(t); }), done = threads.filter(function (t) { return t.status !== 'open' && !nw(t); });
  const row = function (t) { return rowHtml(t, seen, ctx); }, newReps = reps.filter(nw).length;
  h += fresh.map(row).join('') + (msgs.length ? msgs.map(row).join('') : fresh.length ? '' : '<p class="muted" style="margin:4px 0">No open messages.</p>');
  if (reps.length) h += foldHtml('reports', ctx, newReps > 0, '🆘 ' + (ctx.all ? 'Problems reported' : 'Your problem reports') + ' — ' + reps.length + ' open' + (newReps ? ' · <span style="color:#d9342b">' + newReps + ' new</span>' : ''), reps.map(row).join(''));
  if (done.length) h += foldHtml('done', ctx, false, '✓ Done in the last 14 days (' + done.length + ')', done.map(row).join(''));
  return h;
}
/* @render @print */
function shelfHtml(items, ctx) {
  const adm = !!ctx.shelfAdmin, d = ctx.shelfDraft || {}, list = items || [];
  const rows = list.map(function (it) {
    const armed = adm && ctx.shelfArm === it.id;
    return '<div class="row" style="gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px">📄 <b>' + bdEsc(it.title) + '</b> <span class="muted">' + bdEsc(it.name) + '</span>' +
      ' <button class="back" data-act="sh-open" data-id="' + bdEsc(it.fileId) + '">Open</button> <button class="go" data-act="sh-print" data-id="' + bdEsc(it.fileId) + '">🖨 Print</button>' +
      (!adm ? '' : armed ? ' <button class="danger" data-act="sh-remove" data-id="' + bdEsc(it.id) + '" data-sure="1">Tap again to take it off</button> <button class="plain" data-act="sh-keep">Keep it</button>' :
        ' <button class="plain" data-act="sh-rename" data-id="' + bdEsc(it.id) + '">✏️ Rename</button> <button class="plain" data-act="sh-remove" data-id="' + bdEsc(it.id) + '">Take off</button>') + '</div>';
  }).join('');
  const add = !adm ? '' : '<div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--line)"><b>➕ Put a file on the shelf</b> <span class="muted">— a PDF or a picture, up to 5 MB; every counter can open and print it until it is taken off</span>' +
    '<div class="row" style="gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px"><input id="sh-title" maxlength="80" placeholder="Title — e.g. Storage notice sign" value="' + bdEsc(d.title || '') + '" style="flex:1;min-width:180px">' +
    '<label class="back" style="display:inline-block;cursor:pointer">📎 ' + (d.file ? bdEsc(d.file.name) : d.sending ? 'Sending ' + bdEsc(d.sending) + '…' : 'Choose the file') + '<input type="file" id="sh-file" accept="application/pdf,image/png,image/jpeg" style="display:none"></label>' +
    '<button class="go" data-act="sh-add"' + (d.file ? '' : ' disabled') + '>➕ Put it on the shelf</button></div></div>';
  const hol = '<div class="row" style="gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px">🎄 <b>Closed for the holidays</b> <span class="muted">— a sign made here: it asks the day we close and the day we are back open</span> <button class="go" data-act="sh-hol">🖨 Make the sign</button></div>';
  return foldHtml('shelf', ctx, false, '📄 Signs &amp; forms (' + list.length + ')', hol + (list.length ? rows : '<p class="muted" style="margin:4px 0">Nothing on the shelf yet.' + (adm ? '' : ' The owner or a manager puts signs and forms here.') + '</p>') + add);
}
const HOL_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const HOL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/* @render @print */
function holDate(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); if (!m) return null; const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12); return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null; }
/* @render @print */
function holDay(iso) { const d = holDate(iso); return d ? HOL_WEEKDAYS[d.getDay()] + ', ' + HOL_MONTHS[d.getMonth()] + ' ' + d.getDate() : ''; }
/* @render @print */
function holBefore(iso) { const d = holDate(iso); if (!d) return ''; d.setDate(d.getDate() - 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
/* @input @print */
function holCheck(close, back) {
  const c = holDate(close), b = holDate(back);
  if (!c) return 'Pick the day we close'; if (!b) return 'Pick the day we are back open';
  if (b <= c) return 'The day we are back open has to come after the day we close';
  const n = Math.round((b - c) / DAY); if (n > 31) return 'That is ' + n + ' days closed — check the month and the year (a sign covers up to 31 days)';
  return '';
}
/* @render @print */
function holGreeting(names) {
  const s = (names || []).join(' | '), xmas = /christmas/i.test(s), ny = /new year/i.test(s);
  const g = xmas && ny ? 'Merry Christmas and Happy New Year' : xmas ? 'Merry Christmas' : ny ? 'Happy New Year' : /thanksgiving/i.test(s) ? 'Happy Thanksgiving' : /july|independence|fourth/i.test(s) ? 'Happy Fourth of July' : /labor/i.test(s) ? 'Happy Labor Day' : 'Happy holidays';
  return g + ' from '+SHOP.NAME;
}
/* @render @print */
function holWords(o) {
  const last = holBefore(o.back);
  return { from: holDay(o.close), to: last && last !== o.close ? holDay(last) : '', reopen: holDay(o.back), line: String(o.line == null ? '' : o.line).trim().slice(0, 80), store: String(o.storeName || '').trim(), phone: String(o.phone || '').trim() };
}
/* @render @print */
function holSaidHtml(o) {
  const st = holStoreOf(o), r = o.run, why = holCheck(o.close, o.back), w = holWords({ close: o.close, back: o.back, line: o.line, storeName: st.name, phone: st.phone });
  const from = r ? 'From the holiday schedule (Admin → Stores &amp; rules): ' + bdEsc(st.name) + ' is closed ' + bdEsc(holDay(r.first)) + (r.last !== r.first ? ' through ' + bdEsc(holDay(r.last)) : '') + ' and back open ' + bdEsc(holDay(r.back)) + '.' : 'No closed days are coming up on the holiday schedule — pick the days.';
  return '<p class="muted" style="margin:6px 0 0;font-size:13px">' + from + (o.picked ? ' <b>You picked the days below.</b>' : '') + '</p>' +
    (why ? '<p class="bad" style="margin:6px 0 0"><b>' + bdEsc(why) + '</b> — nothing prints until it is fixed.</p>' :
      '<div class="panel" style="margin-top:6px;text-align:center;line-height:1.35"><div class="muted" style="font-size:12px">The sign will say</div><b style="font-size:20px">CLOSED</b> for the holidays<br>' + bdEsc(w.from) + (w.to ? ' through ' + bdEsc(w.to) : '') + '<br>We reopen <b>' + bdEsc(w.reopen) + '</b>' + (w.line ? '<br><i>' + bdEsc(w.line) + '</i>' : '') + '<br><span class="muted">'+SHOP.NAME+' · ' + bdEsc(w.store) + (w.phone ? ' · ' + bdEsc(w.phone) : '') + '</span></div>');
}
/* @store */
function holStoreOf(o) { const l = o.stores || []; return l.filter(function (s) { return String(s.id) === String(o.store); })[0] || l[0] || { id: '', name: '', phone: '' }; }
/* @render @input @print */
function holFormHtml(o) {
  const st = holStoreOf(o);
  return '<h2 style="margin:0 0 4px">🎄 Closed for the holidays — a sign</h2><p class="muted" style="margin:0 0 8px">A full letter page for the store\'s door, printed on this PC\'s printer.</p>' +
    '<div class="row" style="gap:12px;flex-wrap:wrap"><label>We close on<br><input type="date" id="sh-hol-close" value="' + bdEsc(o.close || '') + '"></label><label>We are back open on<br><input type="date" id="sh-hol-back" value="' + bdEsc(o.back || '') + '"></label></div>' +
    '<label style="display:block;margin-top:8px">Which store <span class="muted">— its name and phone go on the sign</span><br><select id="sh-hol-store">' + (o.stores || []).map(function (s) { return '<option value="' + bdEsc(s.id) + '"' + (String(s.id) === String(st.id) ? ' selected' : '') + '>' + bdEsc(s.name) + (s.phone ? ' · ' + bdEsc(s.phone) : '') + '</option>'; }).join('') + '</select></label>' +
    '<label style="display:block;margin-top:8px">Last line<br><input id="sh-hol-line" maxlength="80" value="' + bdEsc(o.line || '') + '" style="width:100%" autocomplete="off"></label>' +
    '<div id="sh-hol-said">' + holSaidHtml(o) + '</div>' +
    '<div class="row" style="gap:8px;margin-top:10px"><button class="go" data-act="sh-hol-print">🖨 Print the sign</button><button class="back" data-act="sh-hol-shut">Close</button></div>';
}
/* @print @render */
function holPageHtml(o) {
  const w = holWords(o);
  return '<!doctype html><html><head><meta charset="utf-8"><title>Closed for the holidays</title><style>@page{size:letter portrait;margin:0.5in}html,body{margin:0;padding:0;background:#fff;color:#000}' +
    'body{font-family:Arial,Helvetica,sans-serif;text-align:center}.sign{box-sizing:border-box;height:9.9in;border:8px solid #000;border-radius:24px;padding:0.45in 0.35in;display:flex;flex-direction:column;justify-content:space-between;align-items:center;overflow:hidden}' +
    '.sign>div{max-width:100%;overflow-wrap:break-word}.closed{font-size:96pt;font-weight:900;line-height:1}.sub{font-size:40pt;font-weight:700;margin-top:0.06in}.days{font-size:34pt;font-weight:700;line-height:1.25}.thru{display:block;font-size:24pt;font-weight:400;margin:0.04in 0}' +
    '.reopen{font-size:26pt}.reopen b{display:block;font-size:36pt;margin-top:0.04in}.line{font-size:26pt;font-style:italic;line-height:1.25}.store{font-size:20pt;line-height:1.3}</style></head><body><div class="sign">' +
    '<div><div class="closed">CLOSED</div><div class="sub">for the holidays</div></div>' +
    '<div class="days">' + bdEsc(w.from) + (w.to ? '<span class="thru">through</span>' + bdEsc(w.to) : '') + '</div>' +
    '<div class="reopen">We reopen<b>' + bdEsc(w.reopen) + '</b></div>' + (w.line ? '<div class="line">' + bdEsc(w.line) + '</div>' : '') +
    '<div class="store"><b>'+SHOP.NAME+' · ' + bdEsc(w.store) + '</b>' + (w.phone ? '<br>' + bdEsc(w.phone) : '') + '</div></div></body></html>';
}
/* @render @print — one post's files */
function filesHtml(t, x, ctx) {
  const gone = !!x.gone;
  return (x.files || []).map(function (f) {
    const pr = t.printed && t.printed[f.id];
    return '<div class="row" style="gap:6px;align-items:center;flex-wrap:wrap;margin-top:4px">📄 <b>' + bdEsc(f.name) + '</b>' + (f.copies > 1 ? ' <span class="pill">×' + f.copies + '</span>' : '') +
      (pr ? ' <span class="muted">✓ printed by ' + bdEsc(pr.by || pr.ws || 'someone') + ', ' + bdWhen(pr.at) + '</span>' :
        (t.status === 'open' && !gone ? ' <button class="back" data-act="bd-file-open" data-id="' + bdEsc(f.id) + '">Open</button> <button class="go" data-act="bd-print" data-id="' + bdEsc(f.id) + '" data-copies="' + (f.copies || 1) + '">🖨 Print ' + (f.copies > 1 ? f.copies + ' copies' : '') + '</button>' +
          (mayPrint(t, ctx) ? ' <button class="plain" data-act="bd-printed" data-thread="' + bdEsc(t.id) + '" data-id="' + bdEsc(f.id) + '">✓ Printed</button>' : '') : ' <span class="muted">(gone — the thread was marked done; send it again)</span>')) + '</div>';
  }).join('');
}
/* @render — one thread whole */
function threadHtml(t, ctx) {
  let h = '<div class="row between" style="margin-bottom:6px"><button class="back" data-act="bd-back">◀ Board</button><span class="muted">for ' + (bdPeople(t) || (t.with || []).length ? '👥 ' : '') + bdEsc(audience(t, ctx)) + (t.status === 'open' ? '' : ' · ✓ done' + (t.resolvedBy ? ' by ' + bdEsc(t.resolvedBy) : '')) + '</span></div>';
  if (bdPeople(t)) h += '<p class="muted" style="margin:0 0 6px;font-size:13px">👥 Only the people in it see it — ' + bdEsc(peopleNames(supportA.members(t), ctx.nameOf, 30)) + ' — and the owner and managers, who see every thread.</p>';
  h += (t.posts || []).map(function (x) {
    return '<div class="panel" style="margin-bottom:6px' + (x.ws === ctx.ws ? ';border-left:4px solid #1f5fa8' : '') + (x.desk ? ';background:#f3f0fb' : '') + '"><div class="muted" style="font-size:13px">' + bdWho(x, ctx.storeName) + ' · ' + bdWhen(x.at) + '</div>' +
      '<div style="white-space:pre-wrap;margin-top:4px">' + bdEsc(x.text) + '</div>' +
      ((x.shots || []).length ? '<div class="muted" style="margin-top:4px">' + x.shots.map(function (s) { return '<button class="back" data-act="bd-shot" data-id="' + bdEsc(s) + '">🖼 Screenshot</button>'; }).join(' ') + '</div>' : '') +
      filesHtml(t, x, ctx) + '</div>';
  }).join('');
  h += '<div class="panel"><label for="bd-reply"><b>Reply</b> ' + bdLimit() + '</label><textarea id="bd-reply" rows="3" maxlength="' + supportA.TEXT_MAX + '" style="width:100%" placeholder="Write back — everyone on this thread sees it">' + bdEsc(ctx.draftReply || '') + '</textarea>' +
    (/^claude/.test(t.to || '') ? '' : attachHtml('bd-reply-file', ctx.replyFiles || [])) +
    '<div class="row" style="gap:8px;margin-top:6px;flex-wrap:wrap"><button class="go" data-act="bd-send-reply" data-id="' + bdEsc(t.id) + '">Send reply</button>' +
    (t.status === 'open' && mayClose(t, ctx) ? (ctx.arm === t.id + '|' + t.n && unprinted(t) ? '<button class="danger" data-act="bd-done" data-id="' + bdEsc(t.id) + '" data-sure="1">Tap again — ' + unprinted(t) + ' file' + (unprinted(t) === 1 ? '' : 's') + ' not marked printed leave' + (unprinted(t) === 1 ? 's' : '') + ' the hub' + ((t.to || 'owner') === 'all' ? ' for everyone' : '') + '</button>' : '<button class="plain" data-act="bd-done" data-id="' + bdEsc(t.id) + '">✓ Mark done</button>') : '') +
    (t.status === 'open' ? '' : '<span class="muted">A reply opens it again.</span>') + '</div></div>';
  return h;
}
/* @render */
function bdLimit() { return '<span class="muted" style="font-weight:400;font-size:13px">— up to ' + String(supportA.TEXT_MAX).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' characters</span>'; }
/* @render — the files chosen for a post */
function attachHtml(inputId, files) {
  return '<div style="margin-top:6px">' + files.map(function (f, i) { return '<div class="row" style="gap:6px;align-items:center">📄 ' + bdEsc(f.name) + ' <label class="muted">copies <input type="number" min="1" max="20" value="' + (f.copies || 1) + '" data-bd-copies="' + i + '" data-bd-list="' + bdEsc(inputId) + '" style="width:4em"></label> <button class="back" data-act="bd-unattach" data-list="' + bdEsc(inputId) + '" data-i="' + i + '">✕</button></div>'; }).join('') +
    '<label class="back" style="display:inline-block;margin-top:4px;cursor:pointer">📎 Attach a PDF or picture<input type="file" id="' + bdEsc(inputId) + '" accept="application/pdf,image/png,image/jpeg" multiple style="display:none"></label></div>';
}
/* @render @employee */
function whoHtml(ctx) {
  const d = ctx.draft || {}, to = d.to || 'owner', w = d.with || [];
  const groups = [['owner', 'Private', 'the people ticked below and the owner — with nobody ticked, a note to the owner, like 🆘'], ['all', 'Everyone', 'every tablet']].concat((ctx.stores || []).map(function (s) { return ['store:' + s.id, s.name, 'that store prints and answers']; }))
    .concat([['claude', 'Claude (the desks)', 'no files']]);
  const radio = groups.map(function (g) { return '<label style="display:flex;gap:8px;align-items:center;padding:3px 0;cursor:pointer"><input type="radio" name="bd-to" value="' + bdEsc(g[0]) + '"' + (to === g[0] ? ' checked' : '') + '> <span><b>' + bdEsc(g[1]) + '</b> <span class="muted">— ' + bdEsc(g[2]) + '</span></span></label>'; }).join('');
  const ppl = (ctx.people || []), off = to === 'all';
  const boxes = ppl.length ? '<div style="display:flex;flex-wrap:wrap;gap:6px">' + ppl.map(function (p) { const on = w.indexOf(String(p.id)) >= 0;
    return '<label style="display:inline-flex;gap:6px;align-items:center;padding:4px 10px;border:' + (on ? '2px solid var(--brand)' : '1px solid var(--line)') + ';border-radius:16px;cursor:' + (off ? 'default' : 'pointer') + (on ? ';background:var(--ground);font-weight:700' : '') + (off ? ';opacity:.5' : '') + '"><input type="checkbox" data-bd-with="' + bdEsc(p.id) + '"' + (on ? ' checked' : '') + (off ? ' disabled' : '') + '> ' + bdEsc(p.name) + (p.note ? ' <span class="muted" style="font-size:12px">' + bdEsc(p.note) + '</span>' : '') + '</label>'; }).join('') + '</div>' : '<p class="muted" style="margin:0">Nobody else is on staff.</p>';
  const said = audience({ to: to, with: off ? [] : w }, ctx);
  return foldHtml('who', ctx, false, '👥 Who\'s in it: <span style="color:var(--brand)">' + bdEsc(said) + '</span> <span class="muted" style="font-weight:400;font-size:13px">— tap to choose</span>',
    '<div style="padding:4px 2px 2px"><div class="muted" style="font-size:13px;margin-bottom:2px">A group</div>' + radio +
    '<div class="muted" style="font-size:13px;margin:8px 0 4px">People — tick everyone who should be in it</div>' + boxes +
    (off ? '<p class="muted" style="margin:6px 0 0;font-size:13px">Everyone is already in a message for everyone.</p>' : to === 'owner' && !w.length ? '<p class="muted" style="margin:6px 0 0;font-size:13px">Ticking the first person ticks the owner too (untick to leave the owner out — the owner still sees it).</p>' : '') +
    '<p class="muted" style="margin:6px 0 0;font-size:13px">The owner and managers see every thread.</p></div>');
}
/* @render — a new message */
function composeHtml(ctx) {
  const d = ctx.draft || {};
  return '<div class="row between" style="margin-bottom:6px"><button class="back" data-act="bd-back">◀ Board</button><b>➕ New message</b></div>' +
    '<div class="panel">' + whoHtml(ctx) +
    '<label for="bd-text" style="margin-top:8px;display:block"><b>Message</b> ' + bdLimit() + '</label><textarea id="bd-text" rows="4" maxlength="' + supportA.TEXT_MAX + '" style="width:100%" placeholder="What is it about? e.g. Please print 2 of each and post the hours signs">' + bdEsc(d.text || '') + '</textarea>' +
    (/^claude/.test(d.to || '') ? '<p class="muted">Files go to a store, everyone or a private message — Claude&#39;s desks cannot open files yet.</p>' : attachHtml('bd-new-file', d.files || [])) +
    '<div class="row" style="margin-top:8px"><button class="go" data-act="bd-send-new">Send</button></div></div>';
}
module.exports = { shelfHtml: shelfHtml, holDay: holDay, holCheck: holCheck, holGreeting: holGreeting, holWords: holWords, holSaidHtml: holSaidHtml, holFormHtml: holFormHtml, holPageHtml: holPageHtml, toWords: toWords, report: bdReport, people: bdPeople, audience: audience, answersFor: answersFor, messagesFor: messagesFor, newFor: newFor, unprinted: unprinted, sees: bdSees, threadsFor: threadsFor, isNew: bdIsNew, seenKey: seenKey, newCount: newCount, mayClose: mayClose, mayPrint: mayPrint, listHtml: listHtml, threadHtml: threadHtml, composeHtml: composeHtml, attachHtml: attachHtml, esc: bdEsc };
