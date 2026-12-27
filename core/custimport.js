'use strict';
const STARCH = require('./prefs').STARCH, agg = require('../aggregates/customers');
const BATCH = 500, MOST = 40000, TAKEN = 'brought in from a file, taken back', ID = /^im-[0-9a-z]{6,20}$/;
/* What a column can be: its key, what the owner reads, and what other systems call it */
const FIELDS = [
  ['first', 'First name', 'firstname first fname givenname customerfirstname'], ['last', 'Last name', 'lastname last lname surname customerlastname'],
  ['full', 'Whole name (one column)', 'name fullname customername customer clientname client contactname contact'], ['business', 'Business', 'company business companyname businessname organization'],
  ['phone', 'Phone (the one that may be texted)', 'cellphone cell mobile mobilephone cellnumber mobilenumber cellphonenumber mobileno cellno phone phonenumber phone1 primaryphone telephone mainphone phoneno tel'],
  ['phone2', 'Second phone', 'phone2 phonenumber2 homephone home homephonenumber altphone otherphone secondaryphone alternatephone phone phonenumber telephone workphone work businessphone daytimephone eveningphone phone3'], ['phone3', 'Third phone', 'phone2 phonenumber2 homephone home homephonenumber altphone otherphone secondaryphone alternatephone phone phonenumber telephone workphone work businessphone daytimephone eveningphone phone3'],
  ['email', 'E-mail', 'email emailaddress email1'], ['address', 'Street address', 'address street address1 streetaddress addressline1 homeaddress'], ['address2', 'Apartment', 'address2 apt apartment unit suite addressline2'],
  ['city', 'City', 'city town'], ['state', 'State', 'state st province'], ['zip', 'ZIP', 'zip zipcode postalcode postcode'],
  ['notes', 'Notes', 'notes note comments comment memo remarks instructions specialinstructions customernotes'], ['starch', 'Starch', 'starch starchlevel starchpreference shirtstarch'],
  ['number', 'Their number in the old system', 'customerid customernumber customerno custid custno accountnumber acctnumber accountno acctno id number'], ['noTexts', 'Asked NOT to be texted (yes / no)', ''], ['texts', 'May be texted (yes / no)', 'textok textsok smsok smsoptin textoptin smsconsent textconsent optin allowtexts receivetexts'],
  ['balance', 'Owes (kept as a note)', 'balance amountdue balancedue arbalance accountbalance owes'], ['credit', 'Store credit (kept as a note)', 'storecredit credit creditbalance prepaid prepaidbalance'], ['account', 'House account (kept as a note)', 'houseaccount chargeaccount onaccount account araccount']
].map(function (f) { return { key: f[0], label: f[1], names: f[2].split(' ') }; });
const PART = { phone: /phone/, phone2: /phone/, phone3: /phone/, email: /email/, address: /address/, notes: /note/, starch: /starch/, business: /company/, zip: /zip/, credit: /prepaid|gift|storecredit|creditbal/, balance: /balance/ };
/* What is never guessed from part of a name: dates and counts, a yes-or-no, a fax, and anything about cards, passwords or birthdays */
const NEVER = /type|date|visit|count|total|status|since|last4|flag|store(?!credit)|carrier|opt|fax|(?<!gift)card|password|^pin|ssn|social|birth|limit|point|number$|ext$/;

/* @customer @sms @input — is this column a list of people who do NOT want texts? Rather one too many: it only ever stops texts */
function saysNo(h) { h = flatHead(h); return /text|txt|sms/.test(h) ? /donot|dont|no(text|txt|sms)|never|refus|declin|block|off$|stop|opt(ed)?out|unsub|disab|exclud/.test(h) : /^(dnt|stop|stopped)$|donot(contact|message|disturb)|dont(contact|message)/.test(h) || (/opt(ed)?out|unsub/.test(h) && !/mail|call|phone/.test(h)); }
/* The words of somebody who does not want texts, in any cell: old systems without a column for it keep it in the notes */
const NO_WORDS = /\b(do not|don['’]?t|never|no|not|stop|refus\w*|declin\w*)\s+((to|be|want|wants|send|any|get|receive|more|by|via)\s+)*(texts?|texted|texting|txts?|sms)\b|\b(texts?|texting|sms)\s*[:=\-]?\s*(no|off|stop)\b|\bopt(ed)?[ \-]?out\b|\bunsubscribed\b|\bDNT\b/i;
/* @customer @sms @input — a column that may be about being texted, for the owner to look at */
function mayBe(h) { return /messag|msg|notif|notice|prefer|permission|callonly|text|txt|sms|stop|opt|contact|consent|unsub|dnd/.test(flatHead(h)); }
/* @customer @input — a file's bytes as text: UTF-8, UTF-16 with its mark, or the old Windows letters */
function decode(bytes) {
  const b = new Uint8Array(bytes), D = function (k, o) { return new TextDecoder(k, o).decode(b); };
  if (b[0] === 0xff && b[1] === 0xfe) return D('utf-16le'); if (b[0] === 0xfe && b[1] === 0xff) return D('utf-16be');
  try { return D('utf-8', { fatal: true }); } catch (e) { return D('windows-1252'); }
}
/* @customer @input — text as rows of cells. `bad` is the line where a quotation mark is never closed, `wide` the cells that run over lines */
function cells(s, sep) {
  const rows = [], wide = []; let row = [], cell = '', q = false, long = false;
  for (let i = 0; i < s.length; i++) { const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else { q = false; if (cell.indexOf('\n') >= 0) { wide.push([rows.length, cell]); long = true; } } } else cell += c; continue; }
    if (long && c !== sep && !/\s/.test(c)) return { rows: rows, wide: wide, bad: rows.length + 1 }; if (c === sep || c === '\n' || c === '\r') long = false;
    if (c === '"' && !cell.trim()) { q = true; cell = ''; } else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); } return { rows: rows, wide: wide, open: q };
}
/* @customer @input — which of the first lines says what the columns are: the one with the most names we know. A title above it is passed over */
function headLine(rows) {
  let at = -1, score = 0; rows.slice(0, 12).forEach(function (r, i) { if (r.some(function (x) { return /:\s*\S/.test(x) || phonesIn(x).length; })) return; const g = guess(r), n = Object.keys(g).length; if (n > 1 && n > score && (g.first != null || g.last != null || g.full != null || g.business != null)) { at = i; score = n; } });
  return { at: at, score: score };
}
/* @customer @input — a CSV file as {headers, rows}; commas, semicolons or tabs, with quotes and line breaks inside a cell */
function read(text) {
  const s = String(text == null ? '' : text).replace(/^\ufeff/, ''); if (/^PK\u0003\u0004|^\u00d0\u00cf|^%PDF|^\ufffd/.test(s) || s.slice(0, 2000).indexOf('\u0000') >= 0) return { refused: 'This is not a CSV file. Open it in Excel, choose Save As, and pick CSV (comma separated).' };
  const own = /^\s*sep=(.)\r?\n/i.exec(s), top = s.slice(0, 30000), sep = own ? own[1] : [',', ';', '\t'].map(function (c) { const rows = cells(top, c).rows, h = headLine(rows); return { c: c, score: h.score, wide: (rows.filter(function (r) { return r.some(function (x) { return x.trim(); }); })[0] || []).length }; }).sort(function (a, b) { return b.score - a.score || b.wide - a.wide; })[0].c;
  const all = cells(s, sep), rows = all.rows; if (all.bad) return { refused: 'Line ' + all.bad + ' has a quotation mark that is never closed, and the lines after it would be lost. Take that mark out of the file and pick it again.' };
  const from = own ? 1 : 0; let at = headLine(rows).at; if (at < 0) at = rows.findIndex(function (r, i) { return i >= from && r.some(function (x) { return x.trim(); }); }); const head = (rows[at] || []).map(function (h) { return h.trim(); }); rows.splice(0, at + 1);
  if (at < 0 || !rows.some(function (r) { return r.some(function (x) { return x.trim(); }); })) return { refused: 'There are no customers in this file.' };
  if (rows.length > MOST) return { refused: 'This file has ' + rows.length + ' lines and one file may have ' + MOST + '. Split it in two.' };
  const warn = all.wide.filter(function (w) { return w[1].split(/\r?\n/).some(function (l) { const n = l.split(sep).length - 1; return n >= Math.max(2, head.length - 1) || (n > 0 && phonesIn(l).length > 0); }); }).map(function (w) { return w[0] + 1; });
  return { headers: head, rows: rows, from: at + 2, warn: warn };
}
/* @customer @input — which column is what, from its name: {field: column}. The owner sees the guess and can change it */
function guess(headers) {
  const H = headers.map(flatHead), used = {}, map = {}, take = function (k, i) { if (i >= 0 && map[k] == null) { map[k] = i; used[i] = 1; } };
  headers.forEach(function (h, i) { if (saysNo(h)) { take('noTexts', i); used[i] = 1; } });
  FIELDS.forEach(function (f) { for (let n = 0; n < f.names.length && map[f.key] == null; n++) take(f.key, H.findIndex(function (h, i) { return !used[i] && !!h && h === f.names[n]; })); });
  Object.keys(PART).forEach(function (k) { if (map[k] == null) take(k, H.findIndex(function (h, i) { return !used[i] && PART[k].test(h) && !NEVER.test(h); })); });
  ['phone', 'phone2'].forEach(function (k, i) { const from = ['phone2', 'phone3'].slice(i).filter(function (x) { return map[x] != null; })[0]; if (map[k] == null && from) { map[k] = map[from]; delete map[from]; } });
  return map;
}
/* @customer @input — a column's name with only its letters and digits; # is "number" */
function flatHead(h) { return String(h).toLowerCase().replace(/#/g, 'number').replace(/[^a-z0-9]/g, ''); }
/* @customer @input — one cell, on one line, with no control letters */
function tidy(s) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim(); }
/* @customer @input — ADA or ada is written Ada; anything typed with care is left as it is */
function named(s) { s = tidy(s); return s && (s === s.toUpperCase() || s === s.toLowerCase()) ? s.toLowerCase().replace(/(^|[\s\-.]|['’](?=\p{L}{2}))(\p{L})/gu, function (m, a, b) { return a + b.toUpperCase(); }).replace(/ (ii|iii|iv)$/i, function (m) { return m.toUpperCase(); }) : s; }
/* @customer @input — an amount as cents, minus for credit; 0 for none; null when it is not plainly an amount */
function cents(s) { const t = tidy(s); if (!/\d/.test(t)) return /[a-z]/i.test(t) && !/^(n\/?a|none|nil|zero)$/i.test(t) ? null : 0; const m = /^\(?\s*-?\s*\$?\s*-?\s*([\d,]*\.?\d*)\s*-?\s*\)?\s*(cr|dr|credit|debit|due|owed)?\.?$/i.exec(t), n = m ? Number(m[1].replace(/,/g, '')) : NaN; return isFinite(n) ? Math.round(n * 100) * (/^\(|-|cr/i.test(t) ? -1 : 1) || 0 : null; }
/* @customer @input — every ten-digit number in a cell, however it is typed; `rest` is what else stood there */
function phonesIn(s, rest) { const out = [], left = String(s == null ? '' : s).replace(/(?<!\d)(?:\+?1[\s.\-]*)?\(?(\d{3})\)?[\s.\-\/]*(\d{3})[\s.\-]*(\d{4})(?!\d)(?:\s*(?:x|ext\.?|#)\s*\d{1,6}(?!\d))?/gi, function (m, a, b, c) { if (Number(a + b + c)) out.push(a + b + c); return ' '; }); if (rest) rest(left); return out; }
/* @customer @card @input — is this run of digits, with these gaps, a card number? The gaps must fall as on a card, or two phone numbers side by side would pass */
function isCard(d, gaps) {
  const four = gaps.every(function (g) { return g % 4 === 0; }), n = d.length; if (!(n === 16 ? (four || String(gaps) === '6') && /^(4|5[1-5]|2[2-7]|35|6)/.test(d) : n === 15 ? /^3[47]/.test(d) && gaps.every(function (g) { return g === 4 || g === 10; }) : n === 14 ? /^3[068]/.test(d) && gaps.every(function (g) { return g === 4 || g === 10; }) : (n === 13 || n === 19) && !gaps.length && /^[46]/.test(d))) return false;
  let sum = 0; for (let i = 0; i < n; i++) { let x = Number(d[n - 1 - i]); if (i % 2) { x *= 2; if (x > 9) x -= 9; } sum += x; } return sum % 10 === 0;
}
/* @customer @card @input — a card number, its code or a social security number is never kept, wherever it stood in the file */
function hide(s) {
  const OUT = '[card number left out]';
  return s.replace(/\d(?:[\s.\-\u2010-\u2015\u2212_\/]{0,3}\d){12,}/g, function (run) {
    const g = []; run.replace(/\d+/g, function (m, at) { g.push({ d: m, at: at }); return m; }); let out = '', from = 0;
    for (let i = 0; i < g.length; i++) { let d = ''; const gaps = []; for (let j = i; j < g.length && d.length < 19; j++) { if (d) gaps.push(d.length); d += g[j].d; if (isCard(d, gaps)) { out += run.slice(from, g[i].at) + OUT; from = g[j].at + g[j].d.length; i = j; break; } } }
    return out + run.slice(from); })
    .replace(/(\[card number left out\])(?:[\s,;]*(?:exp\w*\.?:?\s*)?(?:\d{1,2}[\/\-]\d{2,4}|\d{3,4})(?=\s*(?:$|[,;.)\n]|cv|sec|\d{3,4}\s*$)))+/gi, '$1')
    .replace(/\b(cvv2?|cvc2?|cvn|csc|sec(?:urity)?\.? ?code)\D{0,3}\d{3,4}\b/gi, '[code left out]').replace(/(?<!\d)\d{3}-\d{2}-\d{4}(?!\d)/g, '[number left out]');
}
/* @customer @audit — some letters that are always the same for the same words */
function mark(s) { let a = 0x811c9dc5, b = 0x1b873593; for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 0x01000193) >>> 0; b = Math.imul(b ^ s.charCodeAt(i), 0x85ebca6b) >>> 0; b = (b ^ (b >>> 13)) >>> 0; } return a.toString(36).padStart(7, '0') + b.toString(36).padStart(7, '0'); }
/* @customer @audit — an id is the line of the file (LINE letters, whatever columns, store or answer are picked), then what was made of it. So a line comes in once, and once more only after it was taken back */
function idOf(r, p) { return 'im-' + mark(r.map(tidy).join('|').replace(/\|+$/, '').toLowerCase()) + mark(JSON.stringify(p)).slice(0, 5); }
const LINE = 17;
/* @customer — one line of the file as a new customer's record, or {why} it cannot be one */
function customerOf(raw, o, line) {
  let hid = false; const get = function (k) { const s = String(raw(k) == null ? '' : raw(k)); const h = hide(s); if (h !== s) hid = true; return h; };
  const p = {}, note = [], cut = function (k, v, n) { v = tidy(v); if (v) p[k] = v.slice(0, n); }, yes = function (s) { return /^(y|yes|true|1|x|on|ok|in|opt(ed)?[ -]?in)$/i.test(tidy(s)); };
  let first = named(get('first')), last = named(get('last')), biz = tidy(get('business')); const full = tidy(get('full')), FIRM = /\b(llc|inc|corp|ltd|co)\b\.?$|\b(hotel|motel|restaurant|company|hospital|clinic|university|baptist|methodist|lutheran|church of|bank of|city of|county)\b/i;
  if (!first && !last && full) {
    if (FIRM.test(full)) biz = biz || full;
    else if (/,/.test(full)) { last = named(full.split(',')[0]); first = named(full.split(',').slice(1).join(' ')); }
    else { const w = named(full).split(' '); last = w.length > 1 ? w.pop() : ''; if (w.length > 1 && /^(jr|sr|ii|iii|iv|md|dds)\.?$/i.test(last)) last = w.pop() + ' ' + last; first = w.join(' '); } }
  if (!first && !last && !biz) return { why: 'no name' };
  cut('first', first, 60); cut('last', last, 60); cut('business', biz, 100); if (biz && !first && !last) p.isBusiness = true;
  p.phones = []; ['phone', 'phone2', 'phone3'].forEach(function (k) { const cell = get(k); let rest = ''; phonesIn(cell, function (r) { rest = r; }).forEach(function (d) { if (p.phones.length < 10 && !p.phones.some(function (x) { return x.number === d; })) p.phones.push({ number: d, text: !p.phones.length, label: '', primary: !p.phones.length }); });
    if (/[1-9a-z]/i.test(rest.replace(/\b(cell|mobile|home|work|office|phone|ph|main|and|or|na|none|h|w|c|m|o)\b/gi, ''))) note.push('Phone there: ' + tidy(cell).slice(0, 40)); });
  const em = tidy(get('email')).replace(/[<>()]/g, ' ').split(/[\s,;]+/).filter(Boolean), good = em.filter(function (x) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x); }), bad = good.length ? em.filter(function (x) { return /@/.test(x) && good.indexOf(x) < 0; }) : em;
  while (good.join(', ').length > 300) bad.push(good.pop()); if (good.length) p.email = good.join(', '); if (bad.length && !/^(n\/?a|none|no|-+)$/i.test(bad.join(' '))) note.push('E-mail there: ' + bad.join(' ').slice(0, 60));
  const street = [tidy(get('address')), tidy(get('address2'))].filter(Boolean).join(' '), place = [tidy(get('city')), [tidy(get('state')), tidy(get('zip'))].filter(Boolean).join(' ')].filter(Boolean).join(', '); if (street) cut('address', street + (place ? ', ' + place : ''), 200);
  const rem = [], st = tidy(get('starch')), list = o.starch || STARCH; if (st) { const hit = list.filter(function (x) { return x.toLowerCase() === st.toLowerCase().replace(/ ?starch$/, '').replace(/^(no|n|0)$/, 'none').replace(/^(l|lt)$/, 'light').replace(/^(h|hvy)$/, 'heavy'); })[0]; if (hit) p.prefs = { starch: hit }; else rem.push('Starch: ' + st.slice(0, 60)); }
  let words = tidy(get('notes')); while (words && rem.length < 15) { let n = words.length <= 500 ? words.length : words.lastIndexOf(' ', 500); if (n < 1) n = 500; rem.push(words.slice(0, n).trim()); words = words.slice(n).trim(); } if (rem.length) p.reminders = rem; if (words) note.push('The end of a very long note was left out');
  cut('acctNum', get('number'), 40);
  const owes = cents(get('balance')), has = cents(get('credit')), usd = function (c) { return '$' + (Math.abs(c) / 100).toFixed(2); }, acct = tidy(get('account')), OFF = ' there: not on the books here', plain = function (word, k) { return word + OFF + ' ("' + tidy(get(k)).slice(0, 30) + '")'; };
  if (owes) note.unshift(owes > 0 ? 'Owed ' + usd(owes) + OFF : 'Had ' + usd(owes) + ' of credit' + OFF); if (has) note.unshift(has > 0 ? 'Had ' + usd(has) + ' of credit' + OFF : plain('Had a credit line', 'credit'));
  if (owes === null) note.unshift(plain('Had a balance', 'balance')); if (has === null) note.unshift(plain('Had a credit line', 'credit')); if (yes(acct) || /house|charge|monthly/i.test(acct)) note.push('Had a house account there');
  if (note.length) p.importNote = note.join(' · ').slice(0, 200);
  const said = tidy(get('texts')), stop = (o.noCols || []).some(function (i) { const no = tidy(raw(i)); return !!no && !/^(n|no|false|n\/a|na|none|[0\/\-. :]+)$/i.test(no); }) || (line || []).some(function (x) { return NO_WORDS.test(tidy(x)); }), vague = /^(unknown|n\/a|na|none|blank|\?|-+)$/i.test(said);
  if (stop || (said ? !yes(said) : !o.texts)) { p.noText = true; p.noTextReason = stop || (said && !vague) ? 'The old system said no texts' : 'Not asked yet (brought in)'; }
  p.store = String(o.store); p.imported = true; return { p: p, hid: hid };
}
/* @customer — what two records of one person share: the name with each phone. Without a phone only a record that says the very same is the same */
function keys(c) { const n = agg.twinName(c), ph = agg.twinPhones(c); return ph.length ? ph.map(function (d) { return d + '|' + n; }) : [['', n, c.business, c.email, c.address, c.acctNum, c.importNote].concat(c.reminders || []).map(function (x) { return String(x || '').toLowerCase(); }).join('|')]; }
/* @customer — everybody the shop has, by those keys. Who was taken back does not count: the file may bring them in again */
function known(onFile) {
  const who = new Map(), gone = new Map(); (onFile || []).forEach(function (c) { if (!c.retired && !c.mergedInto) keys(c).forEach(function (k) { who.set(k, 'already on file'); }); else if (c.mergedInto || c.retiredReason !== TAKEN) keys(c).forEach(function (k) { gone.set(k, c.mergedInto ? 'already on file (merged)' : 'retired here'); }); });
  gone.forEach(function (w, k) { if (!who.has(k)) who.set(k, w); }); return who;
}
/* @customer — a second line about the same person: its phones, notes and "no texts" are added to the first */
function together(a, b) {
  b.phones.forEach(function (x) { if (a.phones.length < 10 && !a.phones.some(function (y) { return y.number === x.number; })) a.phones.push(Object.assign({}, x, { primary: !a.phones.length, text: !a.phones.length })); });
  const more = (b.reminders || []).filter(function (r) { return (a.reminders || []).indexOf(r) < 0; }); if (more.length) a.reminders = (a.reminders || []).concat(more).slice(0, 20);
  if (b.importNote && b.importNote !== a.importNote) a.importNote = [a.importNote, b.importNote].filter(Boolean).join(' · ').slice(0, 200); const also = []; ['email', 'address', 'acctNum', 'prefs', 'business'].forEach(function (k) { if (b[k] == null) return; if (a[k] == null) a[k] = b[k]; else if (JSON.stringify(a[k]).toLowerCase() !== JSON.stringify(b[k]).toLowerCase()) also.push(k === 'prefs' ? 'starch ' + b[k].starch : k === 'acctNum' ? 'old number ' + b[k] : b[k]); });
  if (also.length) { const w = ('Also in the old list: ' + also.join(', ')).slice(0, 500); if ((a.reminders || []).indexOf(w) < 0) a.reminders = (a.reminders || []).concat(w).slice(0, 20); }
  if ((a.reminders || []).length >= 20 && !/Some notes were left out/.test(a.importNote || '')) a.importNote = ['Some notes were left out: too many lines', a.importNote].filter(Boolean).join(' · ').slice(0, 200);
  if (b.noText && (!a.noText || /^Not asked/.test(a.noTextReason))) { a.noText = true; a.noTextReason = b.noTextReason; }
}
/* @customer — the whole file as records to write, and every line left out with its reason. onFile is every customer the shop has */
function plan(file, o, onFile) {
  if (file.refused) return { refused: file.refused }; const map = o.map || guess(file.headers), use = function (k) { return map[k] != null && map[k] >= 0; };
  if (!use('first') && !use('last') && !use('full') && !use('business')) return { refused: 'No column here is a name. The first line of the file must say what each column is. If it does, pick the name column yourself.', map: map };
  if (!o.store) return { refused: 'Pick the store these customers belong to.', map: map };
  const noCols = file.headers.map(function (h, i) { return saysNo(h) || map.noTexts === i ? i : -1; }).filter(function (i) { return i >= 0; }), read = {}; Object.keys(map).forEach(function (k) { read[map[k]] = 1; }); noCols.forEach(function (i) { read[i] = 1; });
  if (use('texts') && noCols.indexOf(map.texts) >= 0) return { refused: 'The column "' + String(file.headers[map.texts]).slice(0, 40) + '" looks like the people who do NOT want texts. Pick it at "Asked NOT to be texted".', map: map };
  const left = file.headers.map(function (h, i) { return { h: h || '(no name)', i: i }; }).filter(function (x) { return !read[x.i] && file.rows.some(function (r) { return tidy(r[x.i]); }); }), look = o.texts && !o.sure ? left.filter(function (x) { return mayBe(x.h); }) : [];
  if (look.length) return { refused: 'Look at the column "' + look.map(function (x) { return x.h.slice(0, 40); }).join('", "') + '" in your file first. Does it say who may not be texted?', ask: true, map: map };
  const who = known(onFile), lines = new Map(), facts = [], skipped = [], people = [], name = function (p) { return [p.first, p.last, p.business].filter(Boolean).join(' '); }, from = file.from || 2, now = function (x) { while (x && x.into) x = x.into; return x; }; let hid = 0;
  (onFile || []).forEach(function (c) { if (!ID.test(c.id)) return; const k = c.id.slice(0, LINE), free = c.retired && !c.mergedInto && c.retiredReason === TAKEN; if (!free) [k].concat((c.lines || []).map(function (m) { return 'im-' + m; })).forEach(function (m) { lines.set(m, c.retired ? 'retired here' : 'already on file'); }); else if (!lines.has(k)) lines.set(k, { back: new Set() }); if (free && lines.get(k).back) lines.get(k).back.add(c.id); });
  const opt = Object.assign({}, o, { noCols: noCols });
  file.rows.forEach(function (r, i) {
    if (!r.some(function (x) { return tidy(x); })) return; const row = i + from, c = customerOf(function (k) { return typeof k === 'number' ? r[k] : use(k) ? r[map[k]] : ''; }, opt, r); if (c.hid) hid++;
    if (c.why) { skipped.push({ row: row, why: c.why, who: hide(tidy(r.join(' '))).slice(0, 60) }); return; }
    const p = c.p, me = { row: row, p: p, r: r }, seen = lines.get(idOf(r, p).slice(0, LINE)), out = function (x, why) { skipped.push({ row: x.row, why: why, who: name(x.p) }); };
    if (typeof seen === 'string') { out(me, seen); return; } if (seen && seen.row) { out(me, 'the same as line ' + seen.row); return; }
    const met = keys(p).map(function (k) { return who.get(k); }).filter(Boolean), file1 = met.filter(function (x) { return typeof x === 'string'; })[0], mates = []; met.forEach(function (x) { if (typeof x === 'string') return; x = now(x); if (!x.gone && mates.indexOf(x) < 0) mates.push(x); });
    if (file1 || met.some(function (x) { return typeof x !== 'string' && now(x).gone; })) { const why = file1 || 'already on file'; mates.forEach(function (x) { x.gone = true; out(x, why); }); me.gone = true; out(me, why); }
    else if (mates.length) { const a = mates[0]; mates.slice(1).concat(me).forEach(function (x) { together(a.p, x.p); x.into = a; a.more = (a.more || []).concat(idOf(x.r, x.p).slice(3, LINE), x.more || []); out(x, 'the same person as line ' + a.row + ': put together'); }); }
    else people.push(me);
    if (!(seen && seen.back)) lines.set(idOf(r, p).slice(0, LINE), me); keys(p).forEach(function (k) { if (typeof who.get(k) !== 'string') who.set(k, me); });
  });
  people.forEach(function (x) { if (x.into || x.gone) return; const id = idOf(x.r, x.p), l = lines.get(id.slice(0, LINE)), back = l && l.back && l.back.has(id); if (x.more) x.p.lines = x.more.slice(0, 300);
    facts.push(back ? { type: 'customer.retired', key: id, payload: { custId: id, reason: 'brought in again', back: true }, was: x.p } : { type: 'customer.created', key: id, payload: Object.assign({ custId: id }, x.p) }); });
  return { map: map, facts: facts, skipped: skipped.sort(function (a, b) { return a.row - b.row; }), unused: left.map(function (x) { return x.h; }), warn: file.warn || [], hid: hid };
}
const MAY = ['custId', 'first', 'last', 'business', 'isBusiness', 'phones', 'email', 'address', 'prefs', 'reminders', 'acctNum', 'importNote', 'noText', 'noTextReason', 'store', 'imported', 'lines'];
/* @customer @permission @hub — the hub's look at a batch before it writes any of it: why not, or '' */
function notWhole(facts, stores) {
  if (!Array.isArray(facts) || !facts.length || facts.length > BATCH) return 'that is not a list of customers'; const def = require('./registry').typeDef;
  for (let i = 0; i < facts.length; i++) { const f = facts[i], p = f && f.payload; if (!p || typeof p !== 'object' || !ID.test(String(f.key)) || p.custId !== f.key) return 'one of them is not a customer from a file';
    if (f.type === 'customer.retired') { if (p.back !== true) return 'nobody is retired here'; } else if (f.type !== 'customer.created') return 'only customers come in here';
    else { const odd = Object.keys(p).filter(function (k) { return MAY.indexOf(k) < 0; })[0]; if (odd) return odd + ' is not set from a file'; if (p.imported !== true) return 'one of them is not marked as brought in'; if (stores.indexOf(String(p.store)) < 0) return 'there is no store ' + String(p.store).slice(0, 8); }
    const why = def(f.type).validate(p); if (why) return why; }
  return '';
}
/* @customer @permission — who can be taken back: brought in, and no fact but their own arrival names them. One ticket, card, edit, route stop or message is enough to stay */
function takeBack(customers, facts) {
  const busy = new Set(); (facts || []).forEach(function (f) { const p = f.payload || {}; if (f.type === 'customer.created' || (f.type === 'customer.retired' && (p.back === true || p.reason === TAKEN))) return; const s = JSON.stringify([f.key, p]), m = s.match(/im-[0-9a-z]{6,20}/g); if (m) m.forEach(function (x) { busy.add(x); });
    phonesIn(s).forEach(function (d) { busy.add(d); }); });
  return (customers || []).filter(function (c) { return ID.test(c.id) && c.imported && !c.reviewedAt && !c.retired && !c.mergedInto && !busy.has(c.id) && !agg.twinPhones(c).some(function (d) { return busy.has(d); }); }).map(function (c) { return c.id; });
}
module.exports = { BATCH: BATCH, TAKEN: TAKEN, FIELDS: FIELDS, decode: decode, read: read, guess: guess, plan: plan, notWhole: notWhole, keys: keys, LINE: LINE, known: known, takeBack: takeBack };
