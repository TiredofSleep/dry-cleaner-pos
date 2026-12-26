'use strict';
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @card @input — a card's expiry as it is printed on the card */
function expText(v) {
  const s = String(v == null ? '' : v).trim(), m = /^(\d{1,2})\s*[\/\-. ]\s*(\d{4}|\d{2})$/.exec(s) || /^(\d{2})(\d{2}|\d{4})$/.exec(s);
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return '';
  return String(m[1]).padStart(2, '0') + '/' + m[2].slice(-2);
}
/* @card @customer @render — the box */
function faceBox(card, custId) {
  const f = function (id, label, val, hint, more) { return '<label for="' + id + '">' + label + '</label><input id="' + id + '" value="' + esc(val) + '" autocomplete="off" ' + (more || '') + '>' + (hint ? '<p class="help" style="margin:2px 0 8px">' + hint + '</p>' : ''); };
  return '<h2>✏️ ' + esc((card.brand || 'Card') + ' ····' + (card.last4 || '????')) + '</h2><p class="muted">The card number cannot be changed. A card with a new number is a new card: tap ➕ Add card, then 🗑 on the old one.</p>' +
    f('ce-exp', 'Expiry (month / year)', expText(card.exp) || card.exp || '', 'As printed on the card, like 04/29. The next charge uses this date.', 'inputmode="numeric" maxlength="7" placeholder="MM/YY"') +
    f('ce-label', 'Nickname', card.label || '', 'So the counter can tell two cards apart, like "Work card". Up to 60 letters.', 'maxlength="60"') +
    f('ce-zip', 'Billing ZIP', card.zip || '', 'The ZIP the bank has for this card. Empty: the customer\'s own ZIP is sent.', 'inputmode="numeric" maxlength="10"') +
    '<div class="row end" style="gap:8px;margin-top:10px"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="cardEditSave(' + jsArg(custId) + ',' + jsArg(card.id) + ')">Save these details</button></div>';
}
/* @card @customer @input — what a save records for this card */
function faceEdit(card, typed, now) {
  const set = {}, words = [], t = function (v) { return String(v == null ? '' : v).trim(); }, d = new Date(now);
  const was = expText(card.exp), ex = t(typed.exp), exp = expText(ex);
  if (ex !== t(expText(card.exp) || card.exp)) {
    if (!ex) return { refused: 'Type the expiry printed on the card. A saved card cannot be charged without one.' };
    if (!exp) return { refused: 'The expiry is a month and a year, like 04/29' };
    if ((2000 + Number(exp.slice(3))) * 12 + Number(exp.slice(0, 2)) - 1 < d.getFullYear() * 12 + d.getMonth()) return { refused: exp + ' has already passed. Type the date on the new card.' };
    if (Number(exp.slice(3)) + 2000 > d.getFullYear() + 20) return { refused: exp + ' is more than 20 years away. Check the year.' };
    if (exp !== was) { set.exp = exp; words.push('expiry ' + (was || card.exp || 'none') + ' ⇒ ' + exp); }
  }
  const label = t(typed.label), zip = t(typed.zip);
  if (label !== t(card.label)) {
    if (label.length > 60) return { refused: 'A nickname is up to 60 letters' };
    if (/\d{12,}/.test(label.replace(/[\s-]/g, ''))) return { refused: 'Never type a card number here. Nothing was saved.' };
    set.label = label || null; words.push('nickname ' + (t(card.label) ? '"' + t(card.label) + '"' : 'none') + ' ⇒ ' + (label ? '"' + label + '"' : 'none'));
  }
  if (zip !== t(card.zip)) {
    if (zip && !/^\d{5}(-?\d{4})?$/.test(zip)) return { refused: 'A billing ZIP is 5 digits, like 71901' };
    set.zip = zip || null; words.push('billing ZIP ' + (t(card.zip) || 'none') + ' ⇒ ' + (zip || 'none'));
  }
  return words.length ? { set: set, words: (card.brand || 'Card') + ' ····' + (card.last4 || '????') + ' · ' + words.join(' · ') } : { same: true };
}
module.exports = { expText: expText, faceBox: faceBox, faceEdit: faceEdit };
