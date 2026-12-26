'use strict';
const LOOK_ACTS = ['ov-open', 'ov-back', 'cust-back', 'sr-cust-back', 'cust-garm', 'cust-prf', 'vo-retry', 'item-card', 'cust-garment', 'pk-stillitems'];
const LOOK_CALLS = /^\s*(event\.stopPropagation\(\);\s*)?(closeModal\(\);\s*)?(custOrdToggle|routeOrder|discToggle|openPhotosForGarment)\('[^']*'(\s*,\s*'[^']*')*\);?\s*$/;
const QUICK_CALLS = /^\s*(?:(?:if\(event\.target\.closest&&event\.target\.closest\('button,\.cust-name'\)\)return;)?(?:customerCard|routeOrder)\('[^']*'\);?|go\('(?:order|garment)',\{(?:orderId|hsl):(?:'[^']*'|"(?:[^"\\]|\\.)*")\}\);?|goBack\(\);?|srchFold\('[^']*',[01]\);?|window\.__searchOther=true;searchInput\(\(document\.getElementById\('sq'\)\|\|\{\}\)\.value\|\|(?:'[^']*'|"(?:[^"\\]|\\.)*")\);?)\s*$/;
const INTERACTIVE = 'button,a,input,select,textarea,label,summary,[data-act],[onclick],[contenteditable],form';
/* @sync @customer — may this control be used on a view-only card? el = {tag, act, onclick, quick} of the innermost control tapped */
function lookOnly(el) {
  if (!el) return true;
  if (String(el.tag || '').toUpperCase() === 'SUMMARY') return true;
  if (el.act) return LOOK_ACTS.indexOf(String(el.act)) >= 0;
  if (el.onclick) return LOOK_CALLS.test(String(el.onclick)) || (!!el.quick && QUICK_CALLS.test(String(el.onclick)));
  return false;
}
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @render @customer — the card */
function wrap(html, by, name) {
  return '<div class="card vo-bar" style="border:2px solid var(--warn,#c80);margin-bottom:8px"><div class="row" style="justify-content:space-between;align-items:center;gap:8px">' +
    '<span>🔒 <b>View only</b> — <b>' + esc(by || 'another station') + '</b> has ' + esc(name || 'this customer') + ' pulled up. You can look; tap ↻ Check again when they\'re done.</span>' +
    '<button class="plain" data-act="vo-retry">↻ Check again</button></div></div><div class="viewonly">' + html + '</div>';
}
/* @render @customer */
function quickWrap(html, what) {
  return '<div class="qlook"><div class="card qs-bar" style="border:2px solid var(--brand,#1666b0);margin-bottom:8px"><div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
    '<span>🔎 <b>Quick search — read only</b>' + (what ? ' · <b>' + esc(what) + '</b>' : '') + ' — looking only: nothing here can be changed, taken in, paid, texted or printed.</span>' +
    '<span class="row" style="gap:6px"><button class="go" data-act="qs-signin">🔑 Sign in to work on this</button><button class="plain" data-act="qs-close">✕ Close · Esc</button></span></div></div>' +
    '<div class="viewonly">' + html + '</div></div>';
}
module.exports = { LOOK_ACTS: LOOK_ACTS, LOOK_CALLS: LOOK_CALLS, QUICK_CALLS: QUICK_CALLS, INTERACTIVE: INTERACTIVE, lookOnly: lookOnly, wrap: wrap, quickWrap: quickWrap };
