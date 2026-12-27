/* @detail @price @order — detailing: prices typed by hand and changed later (src/detailedit/02-prices.js) */
/* @detail @price @garment — a ticket whose price is SET */
function priceSet(o) { return !!o && !o.voided && (o.status === 'ready' || o.status === 'pickedup'); }
const CARD_KEYS = ['desc', 'brand', 'color', 'pattern', 'priceId'];
/* @detail @garment — the Detail draft of a price-set ticket */
function garmentDraft(draft, o, garments) {
  if (!draft || !priceSet(o)) return draft;
  (draft.lines || []).forEach(function (l) { const g = l && l.hsl ? garmentsM.of(garments, l.hsl) : null; if (!g || (g.custId && o.custId && g.custId !== o.custId)) return;
    if (g.priceId != null && g.priceId !== l.priceId) delete l.service;
    CARD_KEYS.forEach(function (k) { if (g[k] != null) l[k] = g[k]; }); });
  return draft;
}
/* @detail @garment @fact — the garment.set facts a draft's pieces teach the shop */
function garmentFacts(lines, book, custId, garments, base) {
  const sig = function (x) { return JSON.stringify(garmentsM.KEYS.map(function (k) { return x[k] == null ? null : x[k]; })); }, out = [];
  const key = function (l, i) { return l && l.lineId ? 'id:' + l.lineId : '#' + i; }, was = Object.create(null); (base || []).forEach(function (l, i) { if (l) was[key(l, i)] = l; });
  (lines || []).forEach(function (l, i) { const had = l && l.hsl ? garmentsM.of(garments, l.hsl) : null; let g = prefsM.garmentOf(l, book, custId, had); if (!g) return;
    if (base && had) {
      if (had.custId && custId && had.custId !== custId) return;
      const g0 = was[key(l, i)] ? prefsM.garmentOf(was[key(l, i)], book, custId, had) : null;
      if (g0) { const m = { hsl: g.hsl }; garmentsM.KEYS.forEach(function (k) { const ed = JSON.stringify(g[k] == null ? null : g[k]) !== JSON.stringify(g0[k] == null ? null : g0[k]), x = ed ? g[k] : had[k]; if (x != null) m[k] = JSON.parse(JSON.stringify(x)); });
        if (custId && !m.custId) m.custId = custId; g = m; }
    }
    if (!had || sig(had) !== sig(g)) out.push(g); });
  return out;
}
/* @detail @order @money */
function openPrices(o) {
  if (o.redoAll) return 'redo'; if (priceSet(o)) return null;
  return [(o.lines || []).map(function (l) { return Number(l && l.cents) || 0; }), (o.adjustments || []).filter(function (a) { return a && !(a.name === 'Discount' && (a.basis === 'percent' ? Number(a.percent) < 0 : Number(a.cents) < 0)); }).map(function (a) { return [String(a.name || ''), a.basis === 'percent' ? Number(a.percent) + '%' : Number(a.cents) || 0]; })];
}
/* @detail @order — the base a Detail draft is taken over */
function draftBase(o) { if (!o) return ''; return JSON.stringify([(o.lines || []).map(function (l, i) { return l && l.lineId ? String(l.lineId) : '#' + i; }), (o.childOrders || []).map(String), priceSet(o), openPrices(o)]); }
/* @detail @order @money */
function baseRepriced(base, o) { let b = null; try { b = JSON.parse(base); } catch (e) { b = null; } if (!Array.isArray(b) || !o) return base; b[3] = openPrices(o); return JSON.stringify(b); }
/* @detail @order @money — why a draft taken over base cannot be saved on the order as it is now, in words for the clerk */
function draftStale(draft, o, base, elsewhere) {
  if (!o || !draft) return '';
  const own = Object.create(null); (o.lines || []).forEach(function (l) { if (l && l.lineId) own[l.lineId] = true; });
  for (const l of (draft.lines || [])) { const at = l && l.lineId && !own[l.lineId] && elsewhere ? elsewhere(l.lineId) : null; if (at) return 'a piece on this screen is on ' + at + ' now'; }
  if (base == null) {
    if (o.status !== 'received' && o.status !== 'detailed') return 'it went on through the shop since this was typed';
    const d = Object.create(null); (draft.lines || []).forEach(function (l) { if (l && l.lineId) d[l.lineId] = true; });
    return (o.lines || []).some(function (l) { return l && l.lineId && !d[l.lineId]; }) ? 'its pieces changed at another station since this was typed' : '';
  }
  const now = draftBase(o); if (base === now) return '';
  let b = null; try { b = JSON.parse(base); } catch (e) { b = null; } const n = JSON.parse(now);
  if (!b) return 'it changed at another station';
  if (JSON.stringify(b[1]) !== JSON.stringify(n[1])) return 'a bag was made from it at assembly';
  if (b[2] !== n[2]) return n[2] ? 'it was racked Ready (its total is set)' : 'it was taken off the rack';
  if (JSON.stringify(b[0]) !== JSON.stringify(n[0])) return 'its pieces changed at another station';
  return b[3] && n[3] && n[3] !== 'redo' && JSON.stringify(b[3]) !== JSON.stringify(n[3]) ? 'its price was changed at another station' : '';
}
/* @detail @garment — on a price-set ticket, what the draft changed that only a garment card cannot carry */
function setChanges(draft, o) {
  const key = function (l, i) { return l && l.lineId ? 'id:' + l.lineId : '#' + i; }, was = Object.create(null); ((o && o.lines) || []).forEach(function (l, i) { if (l) was[key(l, i)] = l; });
  const ls = (draft && draft.lines) || [];
  if (ls.some(function (l, i) { return !l || !was[key(l, i)]; })) return 'add';
  if (ls.length !== Object.keys(was).length) return 'remove';
  if (ls.some(function (l, i) { return String(l.hsl || '').trim() !== String(was[key(l, i)].hsl || '').trim(); })) return 'tag';
  return '';
}
const pricingM = require('./pricing'), prepayM = require('./prepay');
/* @detail @money @price — why a Ready ticket cannot be re-priced now, in words */
function setFixWhy(o, money) {
  if (!o) return 'it is not on file';
  if (o.voided) return 'it is voided';
  if (o.status === 'pickedup') return 'it was picked up — money already taken is corrected by the owner';
  if (o.status === 'split') return 'it was split into its bags';
  if (o.status !== 'ready') return 'it is not Ready';
  const mo = (money && money.orders && money.orders[o.id]) || {};
  if (['paid', 'deposit', 'credit', 'drawn', 'forgiven'].some(function (f) { return (Number(mo[f]) || 0) > 0; })) return 'money is already on it (paid, a deposit or credit) — the owner decides any difference';
  if ((o.adjustments || []).some(function (a) { return /^No charge \(comp\)/.test(String(a.name || '')); })) return 'it is comped';
  const asked = prepayM.ownerAsked(o); if (asked) return 'the owner is asked about it (' + asked + ')';
  return '';
}
const TYPED_KEYS = ['typedBy', 'typedByName', 'typedWhy', 'typedWas'], TYPED_NEEDS = 'prices', TYPED_MONEY = ['paid', 'deposit', 'credit', 'drawn', 'forgiven'];
/* @detail @price @money @permission */
function typedNo(l, it, o, money, fresh, orders) {
  if (!l) return 'Open the piece first';
  if (l.happyBag) return 'The Happy Bag is no charge';
  if (l.wfLbs != null || l.wfLoad) return 'Wash & fold is priced by its weight — change the weight, or the price per pound in Admin';
  if (!l.priceId || !it) return 'Pick what the piece is first — then its price can be typed';
  if (it.askPrice) return 'This item’s price is typed in its own box';
  if (l.redo === true) return 'This piece is a Redo and costs nothing — tap ↩ Charge it again first';
  if (fresh || !o) return '';
  if (o.redoAll) return 'The whole order is a Redo and costs nothing — the owner takes that off first';
  const why = setFixWhy(o.status === 'ready' || o.status === 'pickedup' || o.status === 'split' || o.voided ? o : Object.assign({}, o, { status: 'ready' }), money);
  const top = o.parentId || o.id, kin = why ? null : (orders || []).filter(function (x) { return x && x.id !== o.id && (x.id === top || x.parentId === top) && TYPED_MONEY.some(function (f) { return (Number((((money && money.orders) || {})[x.id] || {})[f]) || 0) > 0; }); })[0];
  if (kin) return 'The price stays as it is: money is already on ' + kin.number + ', which this ticket belongs with. Give money back as a store credit (the customer’s page), or take it off with a discount';
  return why ? 'The price stays as it is: ' + why + '. Give money back as a store credit (the customer’s page), or take it off with a discount' : '';
}
/* @detail @price */
function typedLoose(lines, o) {
  if (!o || o.voided || o.status !== 'ready') return false; const t = Object.create(null); (o.lines || []).forEach(function (l) { if (l && l.lineId) t[l.lineId] = l; });
  return (lines || []).some(function (l) { const x = l && l.typedBy && l.lineId ? t[l.lineId] : null; return !!x && Number(x.baseCents) !== Number(l.baseCents); });
}
/* @detail @price */
function typedSet(l, cents, why, by, ready) {
  const d = function (c) { return '$' + ((Number(c) || 0) / 100).toFixed(2); }, was = Number(l.baseCents) || 0;
  if (cents == null) { if (!Number.isInteger(l.typedWas)) return { bad: true, said: 'This piece has no typed price' }; l.baseCents = l.typedWas; TYPED_KEYS.forEach(function (k) { delete l[k]; }); return { said: '↩ Back to ' + d(l.baseCents) + ' (it was ' + d(was) + ')' }; }
  const w = String(why || '').trim();
  if (!(Number.isInteger(cents) && cents >= 1 && cents <= 100000)) return { bad: true, said: 'Type a price from $0.01 to $1,000' };
  if (!w) return { bad: true, said: 'Say why the price is different — it goes on the Activity log' }; if (w.length > 80) return { bad: true, said: 'Keep the reason to 80 characters (it is ' + w.length + ')' };
  if (!by || !by.id) return { bad: true, said: '🔒 Needs a person who may change prices — nothing changed' };
  if (!Number.isInteger(l.typedWas)) l.typedWas = was; l.baseCents = cents; l.typedWhy = w; l.typedBy = String(by.id).slice(0, 60); if (by.name) l.typedByName = String(by.name).slice(0, 80); else delete l.typedByName;
  return { said: '💲 This piece is ' + d(cents) + ' (it was ' + d(was) + '), before its own charges. ' + (ready ? 'This ticket is Ready: press 💾 Save, then “This ticket too”, to put it on the ticket' : 'It is kept with the piece') };
}
/* @detail @price @render */
function typedBox(l, it, o, fresh, f) {
  if (!l || !it || !l.priceId || it.askPrice || l.happyBag || l.redo === true || l.wfLbs != null || l.wfLoad || (!fresh && o && (o.voided || o.status === 'pickedup' || o.redoAll))) return '';
  const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }, d = function (c) { return '$' + ((Number(c) || 0) / 100).toFixed(2); }, on = Number.isInteger(l.typedWas);
  if (f) return '<div class="card note det-typed" style="margin-top:8px"><b>💲 A price for this one piece</b><p class="muted" style="margin:4px 0 0">It is ' + d(l.baseCents) + ' now, before its own charges. Only this ticket changes: the price book and the next visit stay as they are.</p><div class="row" style="align-items:flex-end;gap:8px;flex-wrap:wrap;margin-top:6px">' +
    '<label>New price ($)<input data-dt="price" id="dltprice" inputmode="decimal" autocomplete="off" style="width:120px" placeholder="0.00" value="' + esc(f.price || '') + '"></label><label style="flex:1;min-width:180px">Why? <span class="muted">(needed)</span><input data-dt="why" maxlength="80" autocomplete="off" placeholder="e.g. price agreed by phone" value="' + esc(f.why || '') + '"></label>' +
    '<button class="go" data-act="det-typed-ok">Use this price</button><button class="plain" data-act="det-typed-x">Cancel</button></div></div>';
  return '<div class="row det-typed" style="margin-top:8px;align-items:center;gap:8px;flex-wrap:wrap">' + (on ? '<span>💲 <b>' + d(l.baseCents) + '</b> typed by hand' + (l.typedByName ? ' by ' + esc(l.typedByName) : '') + ' <span class="muted">(it was ' + d(l.typedWas) + ') · ' + esc(l.typedWhy || '') + '</span></span><button class="plain" data-act="det-typed-off">↩ Back to ' + d(l.typedWas) + '</button>' : '') +
    '<button class="plain" data-act="det-typed" title="Give this one piece its own price on this ticket — for someone who may change prices, with a reason">💲 ' + (on ? 'Change it' : 'Type a price for this piece') + '</button></div>';
}
/* @detail @price — a Ready ticket priced again from what was changed on THIS screen */
function setReprice(lines, o, book, rate, charges, base) {
  const tl = Object.create(null), td = Object.create(null), bl = Object.create(null);
  ((o && o.lines) || []).forEach(function (l) { if (l && l.lineId) tl[l.lineId] = l; });
  pricingM.draftFromOrder(o || {}).lines.forEach(function (l) { if (l && l.lineId) td[l.lineId] = l; });
  (base || []).forEach(function (l) { if (l && l.lineId) bl[l.lineId] = l; });
  const items = (book && book.items) || [], WORDS = PIECE_WORDS;
  const priceKey = function (l) { return JSON.stringify([l.priceId || null, Number(l.baseCents) || 0, (l.upcharges || []).map(function (u) { return [u.upId || u.name || '', Number(u.cents) || 0, Number(u.qty) || 0]; }), Number(l.wfLbs) || 0]); };
  const ls = (lines || []).map(function (l) { const x = JSON.parse(JSON.stringify(l)), t = x.lineId ? tl[x.lineId] : null, d = x.lineId ? td[x.lineId] : null, b0 = x.lineId ? bl[x.lineId] : null;
    if (d && b0 && priceKey(x) === priceKey(b0)) { const y = JSON.parse(JSON.stringify(d)); WORDS.forEach(function (k) { if (x[k] != null && x[k] !== '') y[k] = x[k]; else if (b0[k]) { if (k === 'desc') y[k] = ''; else delete y[k]; } }); return y; }
    if (t && x.priceId && x.priceId !== t.priceId && Number(x.baseCents) === Number(t.baseCents)) { const it = items.filter(function (q) { return q.itemId === x.priceId; })[0];
      if (it) { x.baseCents = it.cents; TYPED_KEYS.forEach(function (k) { delete x[k]; }); if (it.service) x.service = it.service; const ok = pricingM.offeredForPiece(book, it).map(function (u) { return u.upId; }); x.upcharges = (x.upcharges || []).filter(function (u) { return !u.upId || ok.indexOf(u.upId) >= 0; }); } }
    return x; });
  const b = pricingM.repriceKeep(o, { lines: ls, orderUpcharges: charges || [] }, rate), now = b.priced.totalCents, was = Number(o && o.total) || 0, pieces = [];
  b.payload.lines.forEach(function (pl, i) { const t = ls[i] && ls[i].lineId ? tl[ls[i].lineId] : null, w = t ? Number(t.cents) || 0 : 0; if (pl.cents !== w) pieces.push(Object.assign({ n: i + 1, desc: pl.desc, wasCents: w, nowCents: pl.cents }, ls[i] && ls[i].typedBy && (!t || Number(t.baseCents) !== Number(ls[i].baseCents)) ? { typed: true } : {})); });
  return { moved: pieces.length > 0, was: was, now: now, payload: b.payload, pieces: pieces };
}
const PIECE_WORDS = ['desc', 'brand', 'color', 'pattern', 'note'];
/* @detail @order @print */
function wordsFix(o, lines, base, moved) {
  const by = function (ls) { const m = Object.create(null); (ls || []).forEach(function (l) { if (l && l.lineId) m[l.lineId] = l; }); return m; }, t = by(o && o.lines), b = by(base), words = [], was = [], s = function (x) { return String(x == null ? '' : x); };
  if (!o || o.voided || o.status !== 'ready') return null;
  const off = (moved || []).map(function (m) { return m.n; });
  (lines || []).forEach(function (l, i) { const tl = l && l.lineId ? t[l.lineId] : null, bl = l && l.lineId ? b[l.lineId] : null; if (!tl || !bl) return; const w = {}, w0 = {};
    (off.indexOf(i + 1) >= 0 ? ['note'] : PIECE_WORDS).forEach(function (k) { if (s(l[k]) !== s(bl[k]) && s(l[k]) !== s(tl[k])) { w[k] = s(l[k]).slice(0, k === 'note' ? 300 : k === 'desc' ? 200 : 80); w0[k] = s(tl[k]); } });
    if (Object.keys(w).length) { words.push(Object.assign({ lineId: l.lineId }, w)); was.push(Object.assign({ lineId: l.lineId }, w0)); } });
  return words.length ? { words: words, was: was } : null;
}
/* @detail @print — a HOUSEHOLD ticket */
function household(o, book) {
  if (!o) return false; if (o.kind === 'household') return true;
  const items = (book && book.items) || [];
  return (o.lines || []).some(function (l) { if (!l) return false; const it = l.priceId ? items.filter(function (x) { return x.itemId === l.priceId; })[0] : null;
    return /household|bedding/i.test([l.service || '', it ? it.service || '' : '', it ? it.cat || '' : ''].join(' ')) || /comforter|drape|linen/i.test([l.service || '', it ? it.service || '' : ''].join(' ')); });
}
/* @detail @price — the piece's describe-&-price item */
function askIt(book, l) { if (!l || !l.priceId) return null; const it = ((book && book.items) || []).filter(function (x) { return x.itemId === l.priceId; })[0]; return it && it.askPrice ? it : null; }
/* @detail @price — what the save says about a describe-&-price piece still missing its price or its words */
function askWhy(book, l, i) {
  const it = askIt(book, l); if (!it) return '';
  if (!(Number(l.baseCents) > 0) && l.redo !== true) return 'Piece ' + (i + 1) + ' (' + (prefsM.typedName(l, it) || it.name) + '): type its price';
  if (!prefsM.descWords(l, it)) return 'Piece ' + (i + 1) + ' (' + it.name + '): say what it is in the Description box — it prints on the ticket';
  return '';
}
/* @detail @price @input */
function priceCents(s) {
  const m = /^\$?\s*([1-9]\d{0,2}(?:,\d{3})+|\d*)(?:\.(\d{0,2}))?$/.exec(String(s == null ? '' : s).trim()); if (!m || !(m[1] || m[2])) return 0;
  const c = Number(String(m[1] || '0').replace(/,/g, '')) * 100 + Number(((m[2] || '') + '00').slice(0, 2)); return c >= 1 && c <= 100000 ? c : 0;
}
/* @detail @price @input — what the price box tells the person when what they typed keeps no price */
function priceWhy(s) { const t = String(s == null ? '' : s).trim(); return priceCents(t) || ['', '$', '0', '0.', '.'].indexOf(t) >= 0 ? '' : 'Type a price from $0.01 to $1,000'; }
