'use strict';
const pay = require('./payroll'), usdates = require('./usdates'), SHOP = require('./shop');
/* @render — html-safe text */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @input — a form field as text */
function str(v) { return v == null ? '' : String(v); }
/* @money @render — an hourly rate as money */
function usd(n) { return '$' + (Math.round((Number(n) || 0) * 100) / 100).toFixed(2); }
/* @render — a day YYYY-MM-DD the shop's way */
function mdy(iso) { return usdates.usDay(iso); }
/* @render — an option of a pick list */
function opt(v, label, cur) { return '<option value="' + esc(v) + '"' + (String(v) === String(cur) ? ' selected' : '') + '>' + esc(label) + '</option>'; }
/* @payroll — the first day of the pay period a day is in */
function periodDay(iso) { return iso.slice(0, 8) + (Number(iso.slice(8)) <= 15 ? '01' : '16'); }
/* @input — is this a real day, not a year or more ahead of today? null, or why not in words */
function dayWhy(iso, today, what) {
  if (pay.dayStart(iso) == null) return 'Pick the day ' + what;
  if (iso > String(Number(today.slice(0, 4)) + 1) + today.slice(4)) return 'That day is more than a year away — check the year';
  if (iso < '2020-01-01') return 'That day is too far back — check the year';
  return null;
}

/* @payroll @employee @render — the rates on file in one line */
function ratesLine(L) { return L.map(function (x, i) { return i === 0 ? usd(x.rate) + ' an hour' : 'then ' + usd(x.rate) + ' from ' + mdy(x.from); }).join(', '); }
/* @payroll @employee @render — under the pay box of someone who already has a rate */
function rateBox(e, today) {
  const L = pay.rateDays(e); if (!e || !e.id || !L.some(function (x) { return x.rate > 0; })) return '';
  return '<label>A new rate starts<select name="rateFrom">' + opt('today', 'Today (' + mdy(today) + ')', 'today') + opt('period', 'The start of this pay period (' + mdy(periodDay(today)) + ')') + opt('day', 'The day I pick') + opt('all', 'Every day — the rate on file was wrong') + '</select></label>' +
    '<label>The day <span class="muted">only for "The day I pick"</span><input name="rateDay" type="date"></label>' +
    '<p class="muted wide" style="margin:0">Pay rate on file: ' + esc(ratesLine(L)) + '. A shift is paid at the rate of the day it began, so a raise never changes the hours before it.' + (L.length > 1 ? ' To move the day the last rate starts, leave the rate as it is and pick the day.' : '') + '</p>';
}
/* @payroll @employee @money — what the pay box and its day ask for */
function raiseOf(f, was, today) {
  const L = pay.rateDays(was); if (!was || f.rate == null || !L.some(function (x) { return x.rate > 0; })) return {};
  const rate = Math.min(1000, Number(str(f.rate)) || 0), how = str(f.rateFrom) || 'today', same = rate === (Number(was.rate) || 0);
  if (same && how === 'today') return {};
  const from = how === 'all' ? null : how === 'today' ? today : how === 'period' ? periodDay(today) : str(f.rateDay).trim();
  if (from !== null) { const w = dayWhy(from, today, 'the new rate starts'); if (w) return { refused: w }; }
  if (same && L.length < 2) return how === 'all' ? {} : { refused: 'Type the new pay rate too — ' + usd(rate) + ' is the one on file' };
  const next = pay.addRate(same ? L.slice(0, -1) : L, rate, from); if (JSON.stringify(next) === JSON.stringify(L)) return {};
  const before = from === null ? L[L.length - 1] : L.filter(function (x) { return x.from == null || x.from < from; }).filter(function (x) { return !(same && x === L[L.length - 1]); }).pop(), gone = from === null ? [] : L.filter(function (x) { return x.from != null && (x.from >= from || (same && x === L[L.length - 1])); });
  return { rates: next, words: (before.rate === rate ? 'pay rate stays ' + usd(rate) + ' an hour' : 'pay rate ' + usd(before.rate) + ' ⇒ ' + usd(rate) + ' an hour, ') + (from === null ? 'for every day on file' : before.rate === rate ? '' : 'from ' + mdy(from)) + (gone.length ? ' (in place of ' + gone.map(function (x) { return usd(x.rate) + ' from ' + mdy(x.from); }).join(', ') + ')' : ''),
    past: from === null || from < periodDay(today) };
}
const PAST_PAY = ' This also changes pay periods that are already over: check what was paid for them.';

/* @employee @log @render — every change a staff form saved, in plain words, from what to what */
function staffWords(was, set, o) {
  const c = o || {}, w = [], q = function (v) { return v == null || v === '' ? 'none' : '"' + v + '"'; }, W = was || {}, move = function (label, a, b) { w.push(was ? label + ' ' + a + ' ⇒ ' + b : label + ' ' + b); };
  if ('name' in set && was) move('name', q(W.name), q(set.name)); if ('role' in set) move('role', W.role, set.role);
  if ('active' in set && was) w.push(set.active ? 'active again' : 'no longer active'); if ('pin' in set) w.push(was ? 'a new PIN' : 'a PIN');
  if (c.rate) w.push(c.rate); else if ('rate' in set && (was || set.rate)) move('pay rate', usd(W.rate), usd(set.rate) + ' an hour' + (was ? ', for every day on file' : ''));
  if ('vacAnnual' in set && (was || set.vacAnnual)) move('vacation hours a year', W.vacAnnual || 0, set.vacAnnual); if ('dept' in set && (was || set.dept)) move('department', q(W.dept), q(set.dept));
  if ('lang' in set && (was || set.lang)) w.push('language ' + (set.lang === 'es' ? 'Spanish' : 'English')); if ('printSlip' in set) w.push('a time slip at every clock-out ' + (set.printSlip ? 'on' : 'off'));
  if ('mainStore' in set) w.push('main store: ' + (set.mainStore ? (c.storeName ? c.storeName(set.mainStore) : 'store ' + set.mainStore) : 'not set') + (set.mainStoreSince ? ' from ' + mdy(set.mainStoreSince) : ''));
  if ('perms' in set) (c.abilities || []).forEach(function (a) { const v = function (p) { return p && p[a[0]] === true ? 'allowed' : p && p[a[0]] === false ? 'blocked' : 'as the role'; }, x = v(W.perms), y = v(set.perms); if (x !== y) w.push(a[1] + ': ' + x + ' ⇒ ' + y); });
  return w;
}
/* @log — words joined into one Activity line, never cut in the middle */
function fit(head, w, max) { let s = head, n = 0; for (; n < w.length; n++) { const t = s + (n ? ' · ' : '') + w[n]; if (t.length > max - 24) break; s = t; } return s + (n < w.length ? ' · and ' + (w.length - n) + ' more' : ''); }

/* @payroll @timeclock @render — the box */
function holBox(o) {
  return '<h2 style="margin:0 0 4px">🎉 Holiday hours — ' + esc(o.name) + '</h2><p class="muted" style="margin:0 0 8px">Pay period ' + esc(o.label) + (o.days.length ? ' · ' + esc(o.days.join(', ')) : '') + '. Worked out by itself: <b>' + Number(o.auto).toFixed(2) + '</b> hours.</p>' +
    '<form data-form="adm-hol" data-id="' + esc(o.empId) + '" class="adm-form"><input type="hidden" name="ref" value="' + esc(o.start) + '"><label>Holiday hours to pay<input name="hrs" type="number" min="0" max="200" step="0.01" value="' + esc(Number(o.now).toFixed(2)) + '" required></label>' +
    '<label class="wide">Why <span class="muted">it goes on the Activity log</span><input name="why" maxlength="200" placeholder="e.g. new here — worked a full week before the holiday" required></label>' +
    '<div class="row wide"><button class="go">Save these hours</button>' + (o.typed ? '<button type="button" class="plain" data-act="adm-hol-auto" data-id="' + esc(o.empId) + '" data-ref="' + esc(o.start) + '">Back to the automatic hours</button>' : '') + '<button type="button" class="plain" onclick="closeModal()">Cancel</button></div></form>';
}
/* @payroll @timeclock — holiday hours typed */
function holOf(e, start, hrs, why) {
  const k = String(start), have = Object.assign({}, e.holUsed || {}), w = str(why).trim(), old = have[k];
  if (hrs !== null) { const n = Number(str(hrs).trim()); if (str(hrs).trim() === '' || !(n >= 0 && n <= 200)) return { refused: 'Holiday hours are 0 to 200' }; if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return { refused: 'Hours go to the hundredth (8.25)' }; if (!w) return { refused: 'Say why — it goes on the Activity log' }; if (old === n) return { refused: 'Those are the hours already typed' }; have[k] = Math.round(n * 100) / 100; }
  else { if (old == null) return { refused: 'Those hours are the automatic ones already' }; delete have[k]; }
  return { set: { holUsed: have }, why: (w || 'back to the automatic hours').slice(0, 200), now: hrs === null ? null : have[k] };
}

/* @payroll @settings @render — a paid day of the owner's own in words */
function ownDay(d) { return d.length === 5 ? String(Number(d.slice(0, 2))) + '-' + String(Number(d.slice(3))) + ' every year' : mdy(d); }
/* @payroll @settings @render — the holiday pay rules in words, for the card, the PIN box and the Activity log */
function rulesWords(r) {
  if (r.over === false) return 'nobody is paid holiday hours by itself';
  const names = pay.PAID_DAYS.filter(function (d) { return r.days.indexOf(d[0]) >= 0; }).map(function (d) { return d[1]; }).concat((r.own || []).map(function (o) { return (o.name || 'Holiday') + ' (' + ownDay(o.date) + ')'; }));
  return (names.length ? names.join(', ') : 'no paid holidays') + ' · ' + (r.over > 0 ? 'people paid more than ' + usd(r.over) + ' an hour' : 'everyone with a pay rate') + ' · up to ' + r.cap + ' hours each';
}
/* @payroll @settings — the rules a new set starts from */
function lastRules(rules) { return rules && rules.length ? rules[rules.length - 1] : pay.payRuleAt(null, 0); }
/* @payroll @settings @admin @render — the card on Payroll & Staff, the owner's */
function rulesCard(rules, open, today) {
  const r = lastRules(rules), now = pay.payRuleAt(rules, pay.dayStart(today)), waits = r.from && r.from > today;
  let h = '<div class="card"><h2>🎉 Holiday pay</h2><p style="margin:0 0 6px">' + esc(rulesWords(now)) + '.</p>' + (waits ? '<p style="margin:0 0 6px">From ' + esc(mdy(r.from)) + ': ' + esc(rulesWords(r)) + '.</p>' : '') +
    '<p class="muted" style="margin:0 0 8px">A paid holiday is each person\'s average hours a day over the two weeks before it. This is pay only — the days the shop is closed are under Stores &amp; rules.</p>';
  if (!open) return h + '<button class="go" data-act="adm-new" data-kind="payrules">✏️ Change the holiday pay rules</button></div>';
  h += '<form data-form="adm-payrules" class="adm-form"><div class="wide"><div class="group">Paid holidays</div><div class="adm-perms">' + pay.PAID_DAYS.map(function (d) { return '<label class="check"><input type="checkbox" name="prDay" value="' + d[0] + '"' + (r.days.indexOf(d[0]) >= 0 ? ' checked' : '') + '> ' + esc(d[1]) + '</label>'; }).join('') +
    (r.own || []).map(function (o) { return '<label class="check"><input type="checkbox" name="prOwn" value="' + esc(o.date) + '" checked> ' + esc((o.name || 'Holiday') + ' · ' + ownDay(o.date)) + '</label>'; }).join('') + '</div></div>' +
    '<label>Add another day<input name="prNew" type="date"></label><label>Its name<input name="prNewName" maxlength="60" placeholder="e.g. Good Friday"></label><label class="check"><input type="checkbox" name="prNewYear"> Every year on that date</label>' +
    '<label>Who is paid<select name="prWho">' + opt('over', 'Only people paid more than the amount here', r.over > 0 ? 'over' : '') + opt('all', 'Everyone with a pay rate', r.over === 0 ? 'all' : '') + opt('none', 'Nobody — I type holiday hours myself', r.over === false ? 'none' : '') + '</select></label>' +
    '<label>The amount ($ an hour)<input name="prOver" type="number" min="0" max="1000" step="0.01" value="' + (r.over > 0 ? r.over : '') + '"></label>' +
    '<label>Most hours for one holiday<input name="prCap" type="number" min="0.25" max="24" step="0.25" value="' + r.cap + '" required></label>' +
    '<label>These rules start on<input name="prFrom" type="date" value="' + esc(waits ? r.from : today) + '" required></label><p class="muted wide" style="margin:0">Holidays before that day keep the rules they had.</p>' +
    '<div class="row wide"><button class="go">Save the holiday pay rules</button><button type="button" class="plain" data-act="adm-cancel">Cancel</button></div></form></div>';
  return h;
}
/* @payroll @settings — the holiday pay rules a form asks for */
function rulesOf(f, rules, today) {
  const was = lastRules(rules), from = str(f.prFrom).trim(), bad = dayWhy(from, today, 'these rules start'); if (bad) return { refused: bad };
  const keep = [].concat(f.prOwn || []), own = (was.own || []).filter(function (o) { return keep.indexOf(o.date) >= 0; }), nd = str(f.prNew).trim(), nn = str(f.prNewName).trim().slice(0, 60);
  if (nd || nn) { if (pay.dayStart(nd) == null) return { refused: 'Pick the date of the day you are adding' }; if (!nn) return { refused: 'Name the day you are adding' }; const d = f.prNewYear ? nd.slice(5) : nd; if (own.some(function (o) { return o.date === d; })) return { refused: 'That day is already on the list' }; if (d.length > 5 && d < from) return { refused: 'That day is before the day these rules start — start them sooner, or tick Every year' }; own.push({ date: d, name: nn }); }
  const who = str(f.prWho), amt = Number(str(f.prOver).trim()), over = who === 'none' ? false : who === 'all' ? 0 : Math.round(amt * 100) / 100, cap = Number(str(f.prCap).trim());
  if (over !== false && !(over >= 0 && over <= 1000)) return { refused: 'The amount is $0 to $1,000 an hour' }; if (who === 'over' && !(over > 0)) return { refused: 'Type the amount an hour, or pick Everyone' };
  if (!(cap > 0 && cap <= 24)) return { refused: 'The most hours for one holiday is up to 24' };
  const r = { from: from, over: over, cap: cap, days: pay.PAID_DAYS.map(function (d) { return d[0]; }).filter(function (d) { return [].concat(f.prDay || []).indexOf(d) >= 0; }), own: own };
  const bare = function (x) { return JSON.stringify([x.over, x.cap, x.days, x.own || []]); }, next = (rules || []).filter(function (x) { return x.from < from; }), late = (rules || []).filter(function (x) { return x.from > from; }), then = pay.payRuleAt(rules, pay.dayStart(from)); if (bare(r) === bare(then) && !late.length) return { refused: 'Nothing changed' };
  next.push(r); if (next.length > 60) return { refused: 'Too many sets of rules are on file — ask for help' };
  return { payRules: next, words: 'From ' + mdy(from) + ': ' + rulesWords(r) + '. Before: ' + rulesWords(then) + (late.length ? '. In place of the rules that were to start ' + late.map(function (x) { return mdy(x.from); }).join(' and ') : ''), past: from < periodDay(today) };
}

/* @payroll @settings @render — is vacation left in December paid out, in words */
function vacWords(on) { return on ? 'paid out as overtime' : 'not paid out'; }
/* @employee @settings @render — the minimum wage and the month it was looked up */
function wageWords(w) { const d = String(w.asOf).split('-'); return usd(w.cents / 100) + ' (' + ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Number(d[1]) - 1] + ' ' + d[0] + ')'; }
/* @payroll @settings @admin @render — the owner's card */
function yearCard(pb, open, today) {
  const b = pb || {}, y = Number(today.slice(0, 4)), on = pay.vacPaidIn(b.vacPaid, y), w = b.minWage || SHOP.MIN_WAGE || null;
  const h = '<div class="card"><h2>🏖 Vacation at year end' + (w ? ', and the minimum wage' : '') + '</h2><p style="margin:0 0 6px">Vacation hours left on December 16 are ' + vacWords(on) + '.' + (w ? ' The rights page on the time clock names a minimum wage of ' + esc(wageWords(w)) + '.' : '') + '</p>';
  if (!open) return h + '<button class="go" data-act="adm-new" data-kind="payyear">✏️ Change these</button></div>';
  return h + '<form data-form="adm-payyear" class="adm-form"><label class="wide">Vacation hours left on December 16<select name="pyVac">' + opt('yes', 'Paid out as overtime, in the December 16 to 31 pay period', on ? 'yes' : '') + opt('no', 'Not paid out', on ? '' : 'no') + '</select></label><p class="wide muted" style="margin:0">From ' + y + ' on. The years before keep what they paid.</p>' +
    (w ? '<label>Minimum wage in your state ($ an hour)<input name="pyWage" type="number" min="0.01" max="1000" step="0.01" value="' + (w.cents / 100).toFixed(2) + '" required></label><label>Looked up in (month)<input name="pyMonth" type="month" value="' + esc(w.asOf) + '" placeholder="2027-01" required></label><p class="wide muted" style="margin:0">Staff read it on their rights page, in English and Spanish. It changes nobody\'s pay.</p>' : '') +
    '<div class="row wide"><button class="go">Save these</button><button type="button" class="plain" data-act="adm-cancel">Cancel</button></div></form></div>';
}
/* @payroll @settings @input — that form read back */
function yearOf(f, pb, today) {
  const b = pb || {}, y = today.slice(0, 4), was = pay.vacPaidIn(b.vacPaid, Number(y)), on = f.pyVac === 'no' ? false : f.pyVac === 'yes' ? true : was, w = b.minWage || SHOP.MIN_WAGE || null, set = {}, words = [];
  if (on !== was) { set.vacPaid = {}; set.vacPaid[y] = on; words.push('Vacation left on December 16, from ' + y + ' on: ' + vacWords(was) + ' ⇒ ' + vacWords(on)); }
  if (w && f.pyWage != null) {
    const n = Number(str(f.pyWage).trim()), m = str(f.pyMonth).trim(); if (!(n > 0 && n <= 1000) || Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return { refused: 'Type the minimum wage in dollars and cents, like 11.25' };
    if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(m)) return { refused: 'Pick the month you looked it up, like 2027-01' }; if (m > today.slice(0, 7)) return { refused: 'That month has not come yet' };
    const next = { cents: Math.round(n * 100), asOf: m }; if (next.cents !== w.cents || next.asOf !== w.asOf) { set.minWage = next; words.push('Minimum wage on the rights page: ' + wageWords(w) + ' ⇒ ' + wageWords(next)); }
  }
  return words.length ? { set: set, words: words } : { refused: 'Nothing changed' };
}

/* @employee @render — a run of days */
function days(t) { return mdy(t.from) + (t.to && t.to !== t.from ? ' to ' + mdy(t.to) : ''); }
/* @employee @render — an answer in a word */
function offWord(s) { return s === 'approved' ? 'approved' : s === 'denied' ? 'denied' : 'waiting'; }
/* @employee @admin @render — the Time off card on Payroll & Staff */
function offCard(list, o) {
  const c = o || {}, back = new Date((c.now || Date.now()) - 60 * 86400000), low = back.getFullYear() + '-' + String(back.getMonth() + 1).padStart(2, '0') + '-' + String(back.getDate()).padStart(2, '0');
  const rows = (list || []).filter(function (t) { return t.to >= low || t.status === 'pending'; }).sort(function (a, b) { return a.from < b.from ? 1 : a.from > b.from ? -1 : 0; });
  return '<div class="card"><div class="row between"><h2 style="margin:0">🏖 Time off</h2><button class="go" data-act="adm-off" data-id="">Enter time off for someone</button></div><p class="muted" style="margin:6px 0">Coming up and the last 60 days. Time off here pays nothing by itself — vacation hours are typed on the pay period above.</p>' +
    (rows.length ? '<table><tbody>' + rows.map(function (t) { return '<tr><td><b>' + esc(c.nameOf(t.empId)) + '</b><br>' + esc(days(t)) + '</td><td>' + offWord(t.status) + (t.decidedBy ? ' <span class="muted">by ' + esc(t.decidedBy) + '</span>' : '') + (t.reason ? '<br><span class="muted">' + esc(t.reason) + '</span>' : '') + (t.note ? '<br><span class="muted">' + esc(t.note) + '</span>' : '') + '</td><td class="right"><button class="plain" data-act="adm-off" data-id="' + esc(t.id) + '">Change</button></td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">Nothing on file for these days.</p>') + '</div>';
}
/* @employee @admin @render — the box */
function offBox(t, people, nameOf, today) {
  return '<h2 style="margin:0 0 4px">🏖 ' + (t ? 'Time off — ' + esc(nameOf(t.empId)) : 'Enter time off for someone') + '</h2><p class="muted" style="margin:0 0 8px">' + (t ? 'Now: ' + esc(days(t)) + ', ' + offWord(t.status) + '. They see the change in the Employee Hub.' : 'For someone who called in or asked you in person. It is saved as approved.') + '</p>' +
    '<form data-form="adm-off" data-id="' + esc(t ? t.id : '') + '" class="adm-form">' + (t ? '' : '<label>Who<select name="emp" required>' + opt('', 'Pick a person', '') + people.map(function (e) { return opt(e.id, e.name); }).join('') + '</select></label>') +
    '<label>First day off<input name="from" type="date" value="' + esc(t ? t.from : today) + '" required></label><label>Last day off<input name="to" type="date" value="' + esc(t ? t.to : today) + '" required></label>' +
    (t ? '<label>Answer<select name="status">' + opt('approved', 'Approved', t.status === 'denied' ? '' : 'approved') + opt('denied', 'Denied', t.status) + '</select></label>' : '') +
    '<label class="wide">' + (t ? 'Why <span class="muted">they see this</span>' : 'What for') + '<input name="why" maxlength="200" placeholder="' + (t ? 'e.g. we found someone to cover' : 'e.g. called in sick') + '"></label>' +
    '<div class="row wide"><button class="go">' + (t ? 'Save the change' : 'Save the time off') + '</button><button type="button" class="plain" onclick="closeModal()">Cancel</button></div></form>';
}
/* @employee @fact — time off entered or changed as its facts [{type, key, payload}] with the words for the PIN box, or {refused} */
function offOf(f, t, id, by, nameOf) {
  const from = str(f.from).trim(), to = str(f.to).trim() || from, why = str(f.why).trim().slice(0, 200), who = str(by).slice(0, 80) || '—', emp = t ? t.empId : str(f.emp);
  if (!emp) return { refused: 'Pick who is off' }; if (pay.dayStart(from) == null || pay.dayStart(to) == null) return { refused: 'Pick the first and the last day off' }; if (to < from) return { refused: 'The last day off comes after the first' };
  if (!t) { const p = { id: id, empId: emp, from: from, to: to, by: who }; if (why) p.reason = why; return { words: nameOf(emp) + ' · ' + days(p), facts: [{ type: 'timeoff.requested', key: id, payload: p }, { type: 'timeoff.decided', key: id, payload: { id: id, status: 'approved', by: who } }] }; }
  const st = f.status === 'denied' ? 'denied' : 'approved', moved = from !== t.from || to !== t.to; if (!moved && st === t.status && !why) return { refused: 'Nothing changed' };
  const p = { id: t.id, status: st, by: who, was: t.status }; if (moved) { p.from = from; p.to = to; } if (why) p.note = why;
  const words = nameOf(emp) + ' · ' + days(t) + ' ' + offWord(t.status) + ' ⇒ ' + days({ from: from, to: to }) + ' ' + st + (why ? ' · ' + why : ''); p.log = { type: 'Time off changed', detail: (words + ' · by ' + who).slice(0, 600) };
  return { words: words, facts: [{ type: 'timeoff.decided', key: t.id, payload: p }] };
}

/* @employee @timeclock @payroll @render — the box to approve an employee's ask with the right times */
function fixBox(f, name, boxTime) {
  return '<h2 style="margin:0 0 4px">⏱ Fix the time — ' + esc(name) + '</h2><p class="muted" style="margin:0 0 8px">They wrote: “' + esc(f.reason) + '”. Correct the times they asked for, then save.</p><form data-form="adm-fixas" data-id="' + esc(f.id) + '" class="adm-form"><label>Clock in<input name="in" type="datetime-local" value="' + boxTime(f.in) + '" required></label><label>Clock out<input name="out" type="datetime-local" value="' + boxTime(f.out) + '" required></label>' +
    '<label class="wide">A word to them <span class="muted">they see this</span><input name="note" maxlength="200" placeholder="e.g. the door log says 8:10"></label><div class="row wide"><button class="go">Save these times</button><button type="button" class="plain" onclick="closeModal()">Cancel</button></div></form>';
}
module.exports = { periodDay: periodDay, dayWhy: dayWhy, ratesLine: ratesLine, rateBox: rateBox, raiseOf: raiseOf, PAST_PAY: PAST_PAY, staffWords: staffWords, fit: fit, holBox: holBox, holOf: holOf, rulesWords: rulesWords, rulesCard: rulesCard, rulesOf: rulesOf, yearCard: yearCard, yearOf: yearOf,
  days: days, offCard: offCard, offBox: offBox, offOf: offOf, fixBox: fixBox };
