/* @detail @price @garment — detailing: damage, and redo at no charge (src/detailedit/03-damage.js) */
/* @detail @price @render — the price box on a describe-&-price piece */
function askPriceBox(l, it, set) {
  if (!it || !it.askPrice) return '';
  if (l && l.redo === true) return '<p class="muted" style="margin:10px 0 0">📝 🔁 A Redo has no price to type — say what it is in the <b>Description</b> box (those words print on the ticket).</p>';
  const val = Number(l && l.baseCents) > 0 ? (l.baseCents / 100).toFixed(2) : '';
  return '<div class="card note" style="margin-top:10px"><label style="display:block">📝 Price for this piece' + (set ? ' <span class="muted">🔒 set when it was racked</span>' : ' <span class="bad">required — type it</span>') + '<input data-dp="price" id="dlprice" inputmode="decimal" autocomplete="off"' + (set ? ' readonly' : '') + ' value="' + val + '" placeholder="e.g. 12.50" style="width:130px;font-size:18px"> <span class="bad" id="dlpricewhy"></span></label>' +
    '<p class="muted" style="margin:4px 0 0">Say what it is in the <b>Description</b> box — those words print on the ticket.</p></div>';
}
/* @detail @garment — the damages and stains recorded on one tag at its earlier visits, newest first */
function tagDamages(orders, hsl, notOrder) {
  const h = String(hsl == null ? '' : hsl).trim(), out = [], seen = Object.create(null); if (!h) return out;
  const os = orders || [], hits = []; let me = null;
  os.forEach(function (o) {
    if (!o) return; if (notOrder && o.id === notOrder) me = o;
    if (!o.voided && (o.lines || []).some(function (l) { return l && String(l.hsl == null ? '' : l.hsl).trim() === h; })) hits.push(o);
  });
  const up = Object.create(null), when = Object.create(null); let want = null;
  const link = function (o) { if (!o || o.id in up) return; up[o.id] = o.parentId || ''; when[o.id] = Number(o.receivedAt) || 0; if (o.parentId && !(o.parentId in up)) (want = want || Object.create(null))[o.parentId] = 1; };
  link(me); hits.forEach(link);
  while (want) { const w = want; want = null; os.forEach(function (o) { if (o && w[o.id]) link(o); }); }
  const rootOf = function (id) { for (let n = 0; up[id] && n < 50; n++) id = up[id]; return id; }, visit = notOrder ? rootOf(notOrder) : null;
  let at = me ? when[me.id] : 0; if (at && when[visit]) at = Math.min(at, when[visit]);
  hits.sort(function (a, b) { return (b.receivedAt || 0) - (a.receivedAt || 0); }).forEach(function (o) {
    if (visit && rootOf(o.id) === visit) return;
    if (at && (Number(o.receivedAt) || 0) >= at) return;
    (o.lines || []).forEach(function (l, i) {
      if (!l || String(l.hsl == null ? '' : l.hsl).trim() !== h) return;
      (l.stains || []).forEach(function (s) {
        if (!s || !String(s.note || '').trim()) return;
        const k = (l.lineId || (o.id + ':' + i)) + '|' + String(s.note).trim() + '|' + !!s.notRemoved; if (seen[k]) return; seen[k] = true;
        out.push({ number: String(o.number || ''), at: o.receivedAt || 0, note: String(s.note).trim(), notRemoved: !!s.notRemoved });
      });
    });
  });
  return out;
}
/* @detail @garment @render — the garment card's 🟡 Damages line */
function damagesHtml(cur, earlier) {
  const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  const one = function (s) { return (s.notRemoved ? '🚫 ' : '🟡 ') + esc(s.note) + (s.notRemoved ? ' <span class="bad">did not come out</span>' : ''); };
  const day = function (ms) { try { return new Date(ms).toLocaleDateString([], { timeZone: SHOP.TIMEZONE, month: 'numeric', day: 'numeric', year: '2-digit' }); } catch (e) { return ''; } };
  const now = (cur || []).filter(function (s) { return s && String(s.note || '').trim(); }).map(one).join(' · ');
  const was = (earlier || []).slice(0, 6).map(function (s) { return one(s) + ' <span class="muted">(' + esc(s.number) + (s.at ? ', ' + day(s.at) : '') + ')</span>'; });
  const more = (earlier || []).length > 6 ? '<br><span class="muted">… and ' + ((earlier || []).length - 6) + ' more — 🕘 Its history</span>' : '';
  return (now || '<span class="muted">none noted this visit</span>') + (was.length ? '<div class="dmg-was" style="font-weight:400;margin-top:4px"><span class="muted">Earlier visits:</span><br>' + was.join('<br>') + more + '</div>' : '');
}
/* @detail @garment @render — the piece form's reminder under Damages & stains */
function damagesBefore(earlier) {
  if (!(earlier || []).length) return '';
  return '<div class="card note dmg-before" style="margin-top:8px"><b>🟡 Noted on this tag before</b> <span class="muted">— check whether it is still there, and note it again above if it is</span>' +
    damagesHtml([], earlier).replace('<span class="muted">none noted this visit</span>', '') + '</div>';
}
/* @detail @render — the Description box's hint */
function descHint(it) { return it && it.askPrice ? '<span class="bad">required — say what it is (it prints on the ticket)</span>' : '<span class="muted">(optional) — type it; tap a suggested word</span>'; }
/* @detail @price @permission */
const REDO_NEEDS = 'adjust';
/* @order @permission */
const KEEP_DATE_NEEDS = 'adjust';
/* @detail @price */
function redoNo(l) {
  if (!l) return 'Open the piece first';
  if (l.happyBag) return 'The Happy Bag is no charge already';
  if (l.wfLbs != null || l.wfLoad) return 'A wash & fold bag is weighed and charged by the pound — 🔁 Redo is for a garment brought back to be done again';
  if (!l.priceId) return 'Pick what the piece is first — a Redo is detailed like any piece (its tag, item, color and pattern), then it costs nothing';
  return '';
}
/* @detail @price */
function redoSet(l, on, book, opts) {
  opts = opts || {};
  if (on) {
    const no = redoNo(l); if (no) return { bad: true, said: no };
    const by = opts.by && opts.by.id ? opts.by : null;
    if (!by) return { bad: true, said: '🔒 A Redo — no charge is approved by a manager or the owner — nothing changed' };
    l.redo = true; l.redoBy = String(by.id).slice(0, 60); if (by.name) l.redoByName = String(by.name).slice(0, 80); else delete l.redoByName;
    return { said: '🔁 Redo — no charge: this piece is $0.00 on the ticket' + (by.name ? ' — approved by ' + String(by.name).slice(0, 80) : '') + '. Say why if you like (re-spot) — the Activity log names it' };
  }
  if (!l) return { bad: true, said: 'Open the piece first' };
  delete l.redo; delete l.redoWhy; delete l.redoBy; delete l.redoByName;
  const it = l.priceId ? ((book && book.items) || []).filter(function (x) { return x.itemId === l.priceId; })[0] : null, dropped = [];
  if (it && !it.askPrice && !(Number(l.baseCents) > 0)) l.baseCents = Number(it.cents) || 0;
  l.upcharges = (l.upcharges || []).filter(function (u) { if (Number(u.cents) !== 0) return true; const d = ((book && book.upcharges) || []).filter(function (x) { return x.upId === u.upId; })[0];
    if (d && d.basis !== 'manual' && d.basis !== 'percent') { u.cents = (Number(u.qty) > 0 ? Number(u.qty) : 1) * (Number(d.cents) || 0); return true; } dropped.push(String(u.name || 'a charge')); return false; });
  if (it && !l.upcharges.some(pricingM.isNewHslFee)) { const probe = { upcharges: [], prefOff: l.prefOff, noTag: l.noTag, wfLbs: l.wfLbs }; prefsM.autoFee(probe, book, !!(book && book.hslFree), !!opts.returning); if (probe.upcharges.length) dropped.push(String(probe.upcharges[0].name)); }
  const now = pricingM.priceOrder({ lines: [l], orderUpcharges: [] }, 0).lineCents[0];
  return { said: '↩ Redo taken off — this piece is charged again: $' + (now / 100).toFixed(2) + (dropped.length ? ' · put back by hand if it applies: ' + dropped.join(', ') : '') + (it && it.askPrice && !(Number(l.baseCents) > 0) ? ' · type its price' : ''), dropped: dropped };
}
/* @detail @price @render */
function redoBox(l, set) {
  if (!l || set || redoNo(l)) return '';
  const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  if (l.redo !== true) return '<div class="row det-redo" style="margin-top:8px"><button class="plain" data-act="det-redo" data-on="1" title="The customer brought it back to be done again (a spot that did not come out): it is detailed like any piece and costs nothing — a manager or the owner approves it (their PIN, when it is not them on Detail)">🔁 Redo — no charge</button></div>';
  return '<div class="card note det-redo" style="margin-top:8px"><div class="row" style="align-items:center;gap:8px;flex-wrap:wrap"><b>🔁 REDO — no charge</b><span class="muted">$0.00 on the ticket, whatever its item and upcharges say' + (l.redoByName ? ' · approved by ' + esc(l.redoByName) : '') + ' · REDO prints under it · the Activity log names it</span></div>' +
    '<div class="row" style="align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px"><label style="flex:1">Why? <span class="muted">(optional)</span><input data-dp="redoWhy" id="dlredowhy" maxlength="80" autocomplete="off" placeholder="e.g. re-spot" value="' + esc(l.redoWhy || '') + '"></label><button class="plain" data-act="det-redo" data-on="0">↩ Charge it again</button></div></div>';
}
/* @detail @price */
function redoClean(lines) {
  (lines || []).forEach(function (l) { if (!l) return;
    if (l.redo !== true) { delete l.redo; delete l.redoWhy; delete l.redoBy; delete l.redoByName; return; }
    l.upcharges = (l.upcharges || []).filter(function (u) { return !pricingM.isNewHslFee(u); });
    const w = String(l.redoWhy == null ? '' : l.redoWhy).replace(/[<>]/g, '').trim().slice(0, 80); if (w) l.redoWhy = w; else delete l.redoWhy; });
  return lines;
}
/* @detail @price @owner */
function redoAllNo(o, paidCents) {
  if (!o) return 'Open the order first';
  if (o.voided) return o.number + ' is voided — nothing to charge';
  if (o.status === 'split') return o.number + ' was split into bags — open the bag itself';
  if (priceSet(o)) return '🔒 ' + o.number + ' is ' + (o.status === 'pickedup' ? 'picked up' : 'Ready') + ' — its total is set, so a Redo goes on a new ticket (🆕 New separate order)';
  if (o.redoAll) return '🔁 ' + o.number + ' is already a Redo — no charge';
  if (o.redoReq && o.redoReq.status === 'pending') return '🔁 A Redo request for ' + o.number + ' is already waiting on the owner';
  if (Number(paidCents) > 0) return '💵 $' + (Number(paidCents) / 100).toFixed(2) + ' is already paid on ' + o.number + ' — a Redo makes it no charge, so that money would be owed back. Refund it or make it store credit first';
  return '';
}
/* @detail @price */
function redoAllApply(draft, ra) {
  if (!draft || !ra) return draft;
  (draft.lines || []).forEach(function (l) { if (!l) return; l.redo = true; if (ra.byId) l.redoBy = String(ra.byId).slice(0, 60); else delete l.redoBy; if (ra.by) l.redoByName = String(ra.by).slice(0, 80); else delete l.redoByName;
    if (!String(l.redoWhy || '').trim() && String(ra.reason || '').trim()) l.redoWhy = String(ra.reason).replace(/[<>]/g, '').trim().slice(0, 80); });
  draft.orderUpcharges = [];
  return draft;
}
/* @detail @price */
function redoAllOff(draft, book, opts) {
  const dropped = [];
  opts = opts || {};
  ((draft && draft.lines) || []).forEach(function (l, i) { if (!l || l.redo !== true) return; const r = redoSet(l, false, book, typeof opts.returningOf === 'function' ? Object.assign({}, opts, { returning: !!opts.returningOf(l, i) }) : opts);     (r.dropped || []).forEach(function (d) { if (dropped.indexOf(d) < 0) dropped.push(d); }); });
  const now = pricingM.priceOrder({ lines: (draft && draft.lines) || [], orderUpcharges: [] }, 0).subCents;
  return { said: '↩ Redo taken off — the pieces are charged again: $' + (now / 100).toFixed(2) + ' before tax · Rush or any other order charge goes back on only if you tap it' + (dropped.length ? ' · put back by hand if it applies: ' + dropped.join(', ') : ''), dropped: dropped };
}
module.exports = { KEEP_DATE_NEEDS: KEEP_DATE_NEEDS, typedNo: typedNo, typedSet: typedSet, typedLoose: typedLoose, typedBox: typedBox, TYPED_NEEDS: TYPED_NEEDS, wordsFix: wordsFix, kit: kit, kitFor: kitFor, lists: lists, colorCounts: colorCounts, colorsByUse: colorsByUse, listsByUse: listsByUse, v1DeOrder: v1DeOrder, canEdit: canEdit, intakeNote: intakeNote, asmNote: asmNote, hasContent: hasContent, stampPieces: stampPieces,
  priceSet: priceSet, garmentDraft: garmentDraft, garmentFacts: garmentFacts, household: household, draftBase: draftBase, draftStale: draftStale, baseRepriced: baseRepriced, setChanges: setChanges,
  setFixWhy: setFixWhy, setReprice: setReprice, askIt: askIt, askWhy: askWhy, priceCents: priceCents, priceWhy: priceWhy, askPriceBox: askPriceBox, descHint: descHint, tagDamages: tagDamages, damagesHtml: damagesHtml, damagesBefore: damagesBefore,
  redoSet: redoSet, redoBox: redoBox, redoClean: redoClean, redoNo: redoNo, REDO_NEEDS: REDO_NEEDS, redoAllNo: redoAllNo, redoAllApply: redoAllApply, redoAllOff: redoAllOff };
