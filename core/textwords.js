'use strict';
const SHOP = require('./shop');
/* @sms — one automatic text's own row for KINDS, with the shop's name in front of its first words */
const says = function (key, name, when, blanks, words, more) { return Object.assign({ key: key, name: name, when: when, blanks: blanks, words: SHOP.NAME + ': ' + words }, more); };
const MAX = 300, PLEASE = 'Please pick up when you can.', SOON = ' Please pick up soon.';
const KINDS = [
  { key: 'dropoff', name: 'Clothes dropped off', when: 'at the counter, when a counted ticket is made', blanks: ['name', 'items', 'day'], stop: true, words: SHOP.NAME + ': Got it, {name}! We received {items}. Expected ready by {day}. We\'ll text you when they\'re done - thank you! Reply STOP to opt out.' },
  { key: 'rush', name: 'A rush dropped off', when: 'in place of the one above', blanks: ['name', 'when'], words: SHOP.NAME + ': Got your RUSH order, {name}! We\'ll have it ready {when}. Thank you!' },
  says('happybag', 'A Happy Bag dropped off', 'at the counter, when it is not counted yet', ['name', 'day'], 'Got your Happy Bag, {name}! We\'ll count and process it, ready by {day}. We\'ll text you when it\'s done - thank you!'),
  { key: 'ready', name: 'Ready to pick up', when: 'when the clothes are racked', blanks: ['name', 'total'], words: SHOP.NAME + ': Good news {name}, your order is ready for pickup! Your total is {total}. Thank you!' },
  { key: 'reminder', name: 'Not picked up yet', when: 'on the reminder days', blanks: ['name', 'order', 'days'], words: SHOP.NAME + ': Reminder {name} - order {order} has been ready {days} days. ' + PLEASE + ' Thank you! Reply STOP to opt out.' },
  { key: 'late', name: 'Added to that reminder from 90 days on', when: 'in place of "' + PLEASE + '"', blanks: ['fee'], part: true, words: SHOP.UNCLAIMED ? SHOP.UNCLAIMED + SOON : PLEASE },
  { key: 'route', name: 'The day before the route: will you have a bag out?', when: 'to the route\'s customers', blanks: ['name'], words: 'Sending love from ' + SHOP.NAME + '.  We are picking up and delivering again tomorrow.  Will you have a bag out for us?' },
  { key: 'always', name: 'The day before the route: customers we always stop at', when: 'in place of the one above', blanks: ['name'], words: 'Sending love from ' + SHOP.NAME + '.  We will be there tomorrow.  Let us know if you don\'t want us to come by.' },
  { key: 'yes', name: 'They answered YES to one of those', when: 'by itself, a minute later', blanks: ['date'], bare: true, words: 'We have confirmed your pickup request for {date}.' },
  says('taken', 'Laundry picked up on the route', 'when the driver takes the bag', ['name'], 'We just picked up your laundry, {name}! We\'ll bring it back clean and text you when it\'s delivered. Thank you!'),
  says('delivered', 'Delivered on the route', 'when the driver has left the clothes', ['name', 'orders', 'total'], '{name}, your {orders} been delivered. Total {total}. Thank you!')
];
const SAYS = { name: 'their first name', items: 'how many items', day: 'the promised day', when: 'the day and hour a rush is ready', total: 'what they owe', order: 'the ticket number', days: 'how many days it has been ready', fee: 'the storage fee, in percent', date: 'the pickup day', orders: '"order has", or "2 orders have"' };
const LIKE = { name: 'Mary', items: '5 items', day: '12-30-26', when: 'by 4pm on Wednesday, Dec 30', total: '$24.50', order: '1-12-28-26-0004', days: '14', fee: '10', date: 'Dec. 30th, 2026', orders: 'order has' };
/* @sms @settings — one automatic text's entry in KINDS */
function textKind(key) { return KINDS.filter(function (k) { return k.key === key; })[0] || null; }
/* @sms @settings — the owner's own words for one text, '' when nobody changed them */
function ownWords(s, key) { const w = s && s.textWords; return (w && Object.prototype.hasOwnProperty.call(w, key) && w[key]) || ''; }
/* @sms — the words with their blanks filled in */
function fillWords(words, vals) {
  let t = String(words || ''); if (!String((vals && vals.name) || '')) t = t.replace(/(^|[:.!?]\s*)\{name\},?\s*/g, '$1').replace(/,?\s*\{name\}/g, '');
  return t.replace(/\{([a-z]+)\}/g, function (m, k) { return vals && vals[k] != null ? String(vals[k]) : m; });
}
/* @sms @storage — what a reminder says from 90 days on */
function lateWords(s, fee) { const w = ownWords(s, 'late') || textKind('late').words; return !(fee > 0) && w.indexOf('{fee}') >= 0 ? PLEASE : w.split('{fee}').join(String(fee)); }
/* @sms @storage — a reminder in the owner's own words, with what is said from 90 days on */
function remind(s, vals, fee) {
  const t = fillWords(ownWords(s, 'reminder'), vals); if (!(Number(vals.days) >= 90)) return t;
  const more = lateWords(s, fee); return t.indexOf(PLEASE) >= 0 ? t.split(PLEASE).join(more) : more === PLEASE ? t : t + ' ' + more;
}
/* @sms @input — what was typed, in plain letters */
function plainWords(t) { return String(t == null ? '' : t).replace(/[\u2018\u2019\u201a\u0060\u00b4]/g, '\'').replace(/[\u201c\u201d\u201e]/g, '"').replace(/[\u2010-\u2015]/g, '-').replace(/\u2026/g, '...').replace(/[\u00a0\u2009\u202f]/g, ' ').replace(/[\r\n\t]+/g, ' ').trim(); }
/* @sms @settings — why words may not be saved for a text, in words, or null */
function whyNot(key, t) {
  const k = textKind(key); if (!k) return 'there is no text called ' + key; if (typeof t !== 'string') return 'words are words';
  const say = '"' + k.name + '": ';
  if (t.length > MAX) return say + 'that is ' + t.length + ' letters. Keep it under ' + MAX;
  if (!/^[\x20-\x5f\x61-\x7e]*$/.test(t)) return say + 'plain letters only. No emoji or accents: they make one text cost three';
  const odd = (t.match(/\{[^}]*\}?|\}/g) || []).filter(function (b) { return k.blanks.map(function (x) { return '{' + x + '}'; }).indexOf(b) < 0; })[0]; if (odd) return say + odd + ' is not one of its blanks (' + k.blanks.map(function (x) { return '{' + x + '}'; }).join(' ') + ')';
  if (/https?:|www\./i.test(t)) return say + 'no web links. The phone companies block them';
  if (!k.part && !k.bare   && t.toLowerCase().indexOf(SHOP.NAME.toLowerCase()) < 0) return say + 'say who it is from. Put "' + SHOP.NAME + '" in it';
  if (k.stop && !/\bSTOP\b/.test(t)) return say + 'keep "Reply STOP to opt out." in it. The phone companies ask for it';
  return null;
}
/* @sms @settings @fact — why a set of words may not be kept */
function setWhy(w) { if (!w || typeof w !== 'object' || Array.isArray(w)) return 'textWords is {text: words}'; const ks = Object.keys(w); if (!ks.length) return 'textWords names the texts that change'; for (let i = 0; i < ks.length; i++) { const no = w[ks[i]] === '' && textKind(ks[i]) ? null : whyNot(ks[i], w[ks[i]]); if (no) return 'textWords: ' + no; } return null; }
/* @sms @settings @fold — the owner's words after one more change */
function mergeWords(had, w) { const out = Object.assign({}, had || {}, w); Object.keys(out).forEach(function (k) { if (!out[k]) delete out[k]; }); return out; }
/* @sms @render — how many texts the phone company bills for words this long */
function parts(t) { const n = t.replace(/[\^{}\\[\]~|]/g, 'xx').length; return n <= 160 ? 1 : Math.ceil(n / 153); }
/* @sms @storage — the storage fee this price book holds, in percent */
function feeOf(pb) { return pb && pb.storagePct != null ? Number(pb.storagePct) : 10; }
/* @sms @render — the words as a customer would read them, with made-up details */
function sample(key, t, pb) { return key === 'late' ? lateWords({ textWords: { late: t } }, feeOf(pb)) : fillWords(t, LIKE); }
/* @render — html-safe text */
const safe = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c]; }); };
/* @sms @settings @admin @render — the card under Text messaging */
function wordsForm(pb, open) {
  const mine = KINDS.filter(function (k) { return ownWords(pb, k.key); }), idle = !(feeOf(pb) > 0) && (ownWords(pb, 'late') || textKind('late').words).indexOf('{fee}') >= 0;
  const h = '<div class="card"><h2>✏️ What the automatic texts say</h2><p class="muted" style="margin:0 0 8px">' + (mine.length ? 'Changed by you: ' + safe(mine.map(function (k) { return k.name; }).join(' · ')) + '. The rest say what they always have.' : 'They say what they always have.') + (idle ? ' The storage fee is 0, so the words from 90 days on, which name it, are not used.' : '') + '</p>';
  if (!open) return h + '<button class="go" data-act="adm-new" data-kind="textwords">✏️ Change the words</button></div>';
  return h + '<form data-form="adm-textwords" class="adm-form"><p class="wide muted" style="margin:0">Leave each {blank} as it is: the system puts the customer\'s own in. Up to 160 letters is one text, and longer costs two. An emptied box goes back to the shop\'s first words. A text with a secure link in it (pay a ticket, put a card on file) keeps its own words.</p>' +
    KINDS.map(function (k) { return '<label class="wide"><b>' + safe(k.name) + '</b> <span class="muted">' + safe(k.when) + (k.blanks.length ? ' · ' + safe(k.blanks.map(function (b) { return '{' + b + '} ' + SAYS[b]; }).join(', ')) : '') + '</span><textarea name="tw_' + k.key + '" rows="3" maxlength="600" style="width:100%">' + safe(ownWords(pb, k.key) || k.words) + '</textarea><input type="hidden" name="tw0_' + k.key + '" value="' + safe(ownWords(pb, k.key) || k.words) + '"></label>'; }).join('') +
    '<div class="row wide"><button class="go">Save the words</button><button type="button" class="plain" data-act="adm-cancel">Cancel</button></div></form></div>';
}
/* @sms @settings @admin @input — the form read back */
function readWords(get, pb) {
  const next = {}, moved = []; let no = null;
  KINDS.forEach(function (k) { const raw = get('tw_' + k.key), as0 = get('tw0_' + k.key); if (raw == null) return; const t = plainWords(raw), mine = t && t !== k.words ? t : ''; if (as0 != null && t === plainWords(as0)) return; if (mine === ownWords(pb, k.key)) return;
    if (mine) no = no || whyNot(k.key, mine) || (k.key === 'late' && mine.indexOf('{fee}') >= 0 && !(feeOf(pb) > 0) ? '"' + k.name + '": the storage fee is 0, so words with {fee} would never go out. Take {fee} out of them, or set the fee first (Shop rules)' : null);
    next[k.key] = mine; moved.push({ k: k, t: mine || k.words, back: !mine }); });
  if (no) return { refused: no }; if (!moved.length) return { refused: 'Nothing changed' };
  return { textWords: next, words: moved.map(function (m) { return m.k.name + ': ' + (m.back ? 'back to the first words' : '"' + m.t + '"'); }), show: moved.map(function (m) { return m.k.name + ': "' + sample(m.k.key, m.t, pb) + '"' + (m.k.part ? '' : ' (' + (parts(sample(m.k.key, m.t)) === 1 ? 'one text' : parts(sample(m.k.key, m.t)) + ' texts') + ')'); }) };
}
module.exports = { KINDS: KINDS, PLEASE: PLEASE, own: ownWords, fill: fillWords, late90: lateWords, remind: remind, clean: plainWords, whyNot: whyNot, setWhy: setWhy, merge: mergeWords, parts: parts, sample: sample, formHtml: wordsForm, read: readWords };
