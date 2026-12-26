'use strict';
const STARCH_SPLITS = [
  { k: 'HPLS', pants: 'Heavy', shirts: 'Light' }, { k: 'HPNS', pants: 'Heavy', shirts: 'None' }, { k: 'LPHS', pants: 'Light', shirts: 'Heavy' },
  { k: 'LPNS', pants: 'Light', shirts: 'None' }, { k: 'NPHS', pants: 'None', shirts: 'Heavy' }, { k: 'NPLS', pants: 'None', shirts: 'Light' }];
const STARCH = ['None', 'Light', 'Heavy'];
const PANTS = ['Dry-press all', 'Wet-press jeans', 'Wet-press all', "Wet-press men's jeans", "Wet-press women's jeans"];
const SPOTTING = ['Always call', 'Do work', 'Send it!'];
const SHIRT_PREFS = ['', 'No T-bar', 'Crease sleeves', 'Crease sleeves & No T-bar'];
const JEANS_PREFS = ['', 'No crease'];

/* @customer — a customer's standing preferences, or an empty set when they have none, never undefined */
function prefsOf(c) { return (c && c.prefs) || {}; }
/* @customer @press — the customer's split starch */
function starchSplitOf(c) { const k = String(prefsOf(c).starchSplit || '').trim(); if (!k) return null; for (let i = 0; i < STARCH_SPLITS.length; i++) if (STARCH_SPLITS[i].k === k) return STARCH_SPLITS[i]; return null; }
/* @customer @press — the starch one kind of piece gets */
function starchFor(c, kind) { const sp = starchSplitOf(c); if (sp) return kind === 'pants' ? sp.pants : sp.shirts; return prefsOf(c).starch || 'None'; }
/* @customer @press — the starch preference as a person reads it, a split spelled out as "Heavy on pants · Light on shirts" */
function starchLabel(c) { const sp = starchSplitOf(c); if (!sp) return prefsOf(c).starch || '—'; return sp.pants + ' on pants · ' + sp.shirts + ' on shirts'; }
/* @customer @press — does this customer want different starch on pants and shirts */
function hasStarchSplit(c) { return !!starchSplitOf(c); }
/* @customer @press — the customer's standing shirt preference */
function shirtPrefOf(c) { return String(prefsOf(c).shirt || '').trim(); }
/* @customer @press — the customer's standing jeans preference */
function jeansPrefOf(c) { return String(prefsOf(c).jeans || '').trim(); }
/* @customer @press — the presser's reminder for a bottoms piece */
function jeansReminder(item, c) { const pc = pantsCreaseLine(c); if (!pc || !item || !/pant|jean|denim|slack|trouser|bottom/i.test(String(item.name || '') + ' ' + String(item.service || ''))) return null; return pc + ' — ' + ((c && c.first) || '') + "'s standing preference"; }
/* @customer @press — the PANTS crease preference as the presser and assembly read it */
function pantsCreaseLine(c) { return jeansPrefOf(c) === 'No crease' ? '👖 FLAT PRESS PANTS — no crease' : null; }

/* @press @garment — a pants-type piece for the pants press */
function pressBottom(p) {
  const nm = (((p && p.name) || '') + ' ' + ((p && p.cat) || '')).toLowerCase(), sv = ((p && p.service) || '').toLowerCase();
  if (/skirt|coverall|overall|jumpsuit/.test(nm)) return false;
  if (/pant|short|cargo|jean|trouser|slack/.test(nm)) return true;
  if (/bottom/.test(sv)) return true;
  return false;
}
/* @press @garment — which of the four press stations */
function stationFor(p) { const sv = (p && p.service) || ''; if (/wash|fold|household|bedding|comforter|drape|linen/i.test(sv)) return ''; return (/wet\s*press/i.test(sv) ? 'W' : 'D') + (pressBottom(p) ? 'P' : 'T'); }
/* @press @detail — one piece's press station */
function pieceStation(line, item) {
  if (!line || line.wfLbs != null || !item) return '';
  const st = item.station ? (item.station === 'none' ? '' : item.station) : stationFor(item);
  return (st === 'WT' || st === 'WP' || st === 'DT' || st === 'DP') ? st : '';
}
/* @press @garment — a wet-press shirt, the only piece a shirt preference applies to */
function isWetPressShirt(item) { return !!(item && /wet\s*press/i.test(item.service || '') && /shirt/i.test(item.name || '')); }
/* @price — a charge name reduced to lowercase letters and digits, so spelling and case never make two charges of one */
function upNorm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
/* @price — the price book's upcharge by name, spelling and case ignored */
function upchargeByName(book, nm) { const t = upNorm(nm); return ((book && book.upcharges) || []).filter(function (u) { return upNorm(u.name) === t; })[0] || null; }
/* @customer @detail — has this piece refused that preference charge */
function prefOffHas(l, id) { return !!(l && l.prefOff && l.prefOff.indexOf(id) >= 0); }
/* @detail — a working copy of a piece with its own charges and exceptions, so a rule never edits the caller's piece */
function copyLine(l) { return Object.assign({}, l, { upcharges: ((l && l.upcharges) || []).map(function (u) { return Object.assign({}, u); }), prefOff: ((l && l.prefOff) || []).slice() }); }

/* @customer @price @press — the shirt preference's charges on a wet-press shirt, skipping any the piece refused or already has */
function shirtPrefApply(l, item, c, book) {
  const pref = shirtPrefOf(c); if (!pref || !isWetPressShirt(item)) return { added: [], reminder: null };
  const want = []; if (/crease/i.test(pref)) want.push('Crease sleeves'); if (/t-?bar/i.test(pref)) want.push('No T-bar');
  const added = [];
  want.forEach(function (nm) {
    const u = upchargeByName(book, nm); if (!u) return;
    if (prefOffHas(l, u.upId)) return;
    if (l.upcharges.some(function (x) { return x.upId === u.upId; })) return;
    l.upcharges.push({ upId: u.upId, name: u.name, cents: u.cents, byPref: true }); added.push(u.name);
  });
  return { added: added, reminder: '👔 ' + pref + ' — ' + ((c && c.first) || '') + "'s standing shirt preference" };
}
/* @customer @price @press — heavy starch bills itself, only on a wet-press piece whose customer wants Heavy for that kind */
function starchUpApply(l, item, c, book) {
  if (!l || l.wfLbs != null || !c) return [];
  const st = pieceStation(l, item); if (st.charAt(0) !== 'W') return [];
  if (starchFor(c, st.charAt(1) === 'P' ? 'pants' : 'shirts') !== 'Heavy') return [];
  const u = upchargeByName(book, 'Heavy starch'); if (!u) return [];
  if (prefOffHas(l, u.upId)) return [];
  if (l.upcharges.some(function (x) { return x.upId === u.upId; })) return [];
  l.upcharges.push({ upId: u.upId, name: u.name, cents: u.cents, byPref: true }); return [u.name];
}
/* @price @detail — the automatic tag fee on a piece, once, under the book's name */
function autoFee(l, book, hslFree, returning) {
  const au = ((book && book.upcharges) || []).filter(function (u) { return u.auto && !u.retired && u.level === 'item' && (!u.press || u.press === 'any') && !u.creaseOnly; })[0];
  if (!au || !(au.cents > 0) || hslFree || returning || prefOffHas(l, au.upId) || l.noTag || l.wfLbs != null) return;
  if (!l.upcharges.some(function (x) { return x.upId === au.upId; })) l.upcharges.push({ upId: au.upId, name: au.name, cents: au.cents });
}
/* @detail @price @customer — an item picked for a piece brings the tag fee, the shirt preference and the starch preference */
function onPick(line, item, c, book, opts) {
  const l = copyLine(line); opts = opts || {};
  if (item) autoFee(l, book, opts.hslFree, opts.returning);
  const sp = shirtPrefApply(l, item, c, book), st = starchUpApply(l, item, c, book);
  return { line: l, shirt: sp.added, starch: st, reminder: sp.reminder || jeansReminder(item, c) };
}
/* @detail @garment @customer — a known tag fills in only what the piece does not yet say */
function onTag(line, garment, item, c, book, opts) {
  const l = copyLine(line); opts = opts || {};
  const liveFills = !l.desc && (opts.liveDrops || l.descWords == null);
  if (!garment) return { line: l, known: false };
  const words = descWords(l, (l.priceId && opts.itemOf && opts.itemOf(l.priceId)) || item, book), cardIt = garment.priceId && opts.itemOf ? opts.itemOf(garment.priceId) || null : null;
  const fill = !!garment.desc && !words && (!l.priceId || !cardIt || l.priceId === garment.priceId || !l.desc);
  if (!fill && l.descWords == null && (l.desc || garment.desc)) pinWords(l, words, !!(l.priceId && opts.itemOf && (opts.itemOf(l.priceId) || {}).askPrice));
  if (!l.brand && garment.brand) l.brand = garment.brand; if (!l.color && garment.color) l.color = garment.color; if (!l.pattern && garment.pattern) l.pattern = garment.pattern;
  let it = item; const hadItem = !!l.priceId;
  if (!l.priceId && garment.priceId && opts.itemOf && opts.itemOf(garment.priceId)) { it = opts.itemOf(garment.priceId); l.priceId = it.itemId; l.baseCents = it.cents; l.service = it.service; l.pieces = it.pieces; }
  if (!fill && !hadItem && l.priceId && l.descWords != null && !(it && it.askPrice)) l.descWords = readOff(l.descWords, l.descRead, book, it);
  if (fill) cardWords(l, garment, opts.itemOf, book, !liveFills);
  if (opts.liveDrops && !fill && !l.desc && l.descWords === '') { delete l.descWords; delete l.descRead; }
  if (l.priceId) autoFee(l, book, opts.hslFree, opts.returning);
  if (opts.returning) l.upcharges = l.upcharges.filter(function (x) { return !isSetupFee(x); });
  (garment.follows || []).filter(function (f) { return !isSetupFee(f); }).forEach(function (f) { if (!l.upcharges.some(function (x) { return x.upId === f.upId; })) l.upcharges.push({ upId: f.upId, name: f.name, cents: f.cents }); });
  if (garment.prefOff && garment.prefOff.length) l.prefOff = garment.prefOff.slice();
  starchUpApply(l, it, c, book);
  return { line: l, known: true, otherOwner: !!(garment.custId && c && garment.custId !== c.id) };
}
/* @detail @garment — a returning garment's words onto the piece its tag recalled */
function cardWords(l, g, itemOf, book, stand) {
  const of = function (id) { return id && itemOf ? itemOf(id) || null : null; }, was = asRecalled(g, of), wit = of(was.priceId), it = of(l.priceId), read = descWords(was, wit, book);
  l.desc = g.desc; l.descWords = it && !wit && !it.askPrice ? readOff(read, read, book, it) : read;
  if (wit && wit.askPrice && !stand) delete l.descRead; else l.descRead = read;
}
/* @detail @garment — the Description box pinned before a change */
function pinWords(l, words, own) { if (!l || l.descWords != null) return; l.descWords = words; if (l.descRead == null && !own) l.descRead = words; }
/* @detail @garment — a piece's saved name */
function descOnSave(l, item) {
  const base = descBase(l, item), words = nameOnce(descWords(l, item), l, item);
  if (l.color || l.pattern) return (words && baseAt(words, base) < 0 ? descJoin(base, words) : (words || base)).slice(0, 120);
  return words || (item && item.name) || l.desc || 'Piece';
}
/* @detail @garment — the typed words a save puts after the selections' part */
function nameOnce(words, l, item) { return words && l && (l.color || l.pattern) && item && !item.askPrice && lowWords(words) === lowWords(item.name) ? '' : words; }
/* @detail @garment — where the Detail selections' part */
function baseAt(d, base) {
  const t = String(d == null ? '' : d), b = String(base == null ? '' : base).trim(); if (!b) return 0;
  const words = b.split(/\s+/); let i = 0;
  for (let w = 0; w < words.length; w++) {
    if (w > 0) { const s = i; while (i < t.length && /\s/.test(t[i])) i++; if (i === s) return -1; }
    if (t.slice(i, i + words[w].length).toLowerCase() !== words[w].toLowerCase()) return -1; i += words[w].length;
  }
  return i < t.length && /[A-Za-z0-9]/.test(t[i]) ? -1 : i;
}
/* @detail @garment — the selections' part with the typed words after it */
function descJoin(base, words) { return base + (/^[,.;:!?)\]}\/%]/.test(words) ? '' : ' ') + words; }
/* @detail @garment — the part of a description the Detail selections make */
function descBase(l, item) { return [l && l.color, l && l.pattern, item && !item.askPrice ? item.name : ''].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(); }
/* @detail @garment — the words TYPED in the Description box */
function descWords(l, item, book) {
  if (!l) return '';
  if (l.descWords != null) return String(l.descWords).trim();
  const d = String(l.desc || '').trim(), base = descBase(l, item);
  if (!d || d === 'Piece' || (item && d === item.name)) return '';
  if (!base || !(l.color || l.pattern)) return d;
  let at = baseAt(d, base);
  if (at >= 0) { let rest = d.slice(at).trim(); while (rest && (at = baseAt(rest, base)) > 0) rest = rest.slice(at).trim(); return partCopy(rest, l, item, book) ? '' : rest; }
  const cp = descBase(l, null), at2 = cp !== base ? baseAt(d, cp) : -1;
  if (at2 < 0) { const st = staleName(d, l, item, book); return st == null ? d : item ? '' : st; }
  const rest = d.slice(at2).trim(); return !rest || (item && item.name && baseAt(item.name, rest) >= 0) || (item && !item.askPrice && bookName(rest, book)) ? '' : rest;
}
/* @detail @garment — when a whole description is only colour words */
function staleName(d, l, item, book) {
  if (item && item.askPrice) return null;
  const t = String(d == null ? '' : d).replace(/\s+/g, ' ').trim(), low = t.toLowerCase(), L = require('./detailedit').lists(book), longest = function (a, b) { return b.length - a.length; };
  const cols = L.colors.concat(String((l && l.color) || '').split(',')).map(lowWords).filter(Boolean).sort(longest), pats = L.patterns.concat([l && l.pattern]).map(lowWords).filter(Boolean).sort(longest);
  let i = 0, m;
  const word = function (list) { for (let k = 0; k < list.length; k++) { const x = list[k], e = i + x.length; if (low.slice(i, e) === x && (e === low.length || /[\s,\/&]/.test(low[e]))) return x.length; } return 0; };
  const gap = function () { while (i < low.length && /[\s,\/&]/.test(low[i])) i++; };
  while ((m = word(cols))) { i += m; gap(); }
  if ((m = word(pats))) { i += m; gap(); }
  const rest = low.slice(i), own = item ? lowWords(item.name) : '';
  return i > 0 && rest && (rest === own || (own && own.indexOf(rest + ' ') === 0) || bookName(t.slice(i), book)) ? t.slice(i) : null;
}
/* @detail @garment — whether text is the name of an item in the price book */
function bookName(s, book) { const r = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return !!r && ((book && book.items) || []).some(function (x) { return x && !x.askPrice && String(x.name || '').replace(/\s+/g, ' ').trim() === r; }); }
/* @detail @garment — whether what is left after the selections' part is only another copy of a part */
function partCopy(rest, l, item, book) {
  const r = lowWords(rest); if (!r) return true;
  const own = item && !item.askPrice ? lowWords(item.name) : '', cp = lowWords(descBase(l, null)), pat = lowWords(l && l.pattern), w = r.split(' ');
  const names = ((book && book.items) || []).map(function (x) { return lowWords(x && x.name); }).filter(Boolean);
  for (let k = 0; k < w.length; k++) {
    const p = w.slice(0, k).join(' '), t = w.slice(k).join(' '), isOwn = !!own && (t === own || own.indexOf(t + ' ') === 0);
    if (!p) { if (isOwn || (k === 0 && own && bookName(rest, book))) return true; continue; }
    const colourPat = !!pat && p.length > pat.length + 1 && p.slice(-pat.length - 1) === ' ' + pat && /^[a-z][a-z ,\/&-]*$/.test(p.slice(0, -pat.length - 1));
    if ((p === cp || colourPat) && (isOwn || names.indexOf(t) >= 0)) return true;
  }
  return false;
}
/* @detail @garment — text in lower case with every run of spaces made one, trimmed */
function lowWords(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase(); }
/* @detail @garment — the typed words a piece carries to the item picked for it */
function pickWords(old, oldItem, book, item) {
  const w = descWords(old, oldItem, book); if (!w || (oldItem && !(oldItem.askPrice && old.descRead != null)) || (item && item.askPrice)) return w;
  return readOff(w, old.descRead != null ? old.descRead : old.descWords == null ? w : '', book, item, !!oldItem);
}
/* @detail @garment — what the box read back that a describe-&-price item picked carries on */
function pickRead(old, oldItem, book, item) {
  if (!old || !(item && item.askPrice) || (oldItem && !(oldItem.askPrice && old.descRead != null))) return undefined;
  const w = descWords(old, oldItem, book), r = old.descRead != null ? old.descRead : old.descWords == null ? w : '';
  return readHolds(w, r) ? String(r).trim() : undefined;
}
/* @detail @garment — the box's words with a price-book item's name off their front only where it is what the box READ BACK */
function readOff(w, read, book, item, strict) {
  const t = String(w == null ? '' : w), r = String(read == null ? '' : read).trim(), whole = function (s, i) { return i === s.length || /[\s,.;:!?)\]}\/%]/.test(s[i]); };
  if (!t || !r) return t;
  let at = 0; ((book && book.items) || []).forEach(function (x) { const a = x && !x.askPrice && String(x.name || '').trim() ? baseAt(r, x.name) : -1; if (a > at && whole(r, a)) at = a; });
  const same = !!item && lowWords(item.name) === lowWords(r.slice(0, at)), only = t.trim() === r, named = strict ? same || (only && at === r.length) : !item || only || same;
  return at > 0 && named && t.slice(0, at) === r.slice(0, at) && whole(t, at) ? t.slice(at).trim() : t;
}
/* @detail @garment — whether the Description box's words still begin with what it read back */
function readHolds(w, read) {
  const t = String(w == null ? '' : w).trim(), r = String(read == null ? '' : read).trim();
  return !!r && t.slice(0, r.length) === r && (t.length === r.length || /[\s,.;:!?)\]}\/%]/.test(t[r.length]));
}
/* @detail @garment — the descriptions a Detail save gives its pieces */
function descsOnSave(lines, opened, itemOf, more) {
  const was = Object.create(null), it = function (id) { return id && itemOf ? itemOf(id) || null : null; }, mo = more || {};
  (opened || []).forEach(function (x) { if (x && x.lineId) was[x.lineId] = x; });
  (lines || []).forEach(function (l) {
    if (!l) return; let w = l.lineId ? was[l.lineId] || null : null;
    if (!w && l.hsl && l.recalled === l.hsl && mo.cardOf) w = asRecalled(mo.cardOf(l.hsl), it);
    const wit = w ? it(w.priceId) : null;
    if (w && descKept(l, w, wit, mo.book)) l.desc = w.desc;
    else { if (l.descWords == null && w) l.descWords = descWords(w, wit, mo.book); l.desc = descOnSave(l, it(l.priceId)); }
    delete l.descWords; delete l.descRead; });
  return lines;
}
/* @detail @garment — holds what a Detail save's descsOnSave changes on the draft */
function descsHold(lines) {
  const held = (lines || []).map(function (l) { return l ? { l: l, d: l.desc, w: l.descWords, r: l.descRead } : null; });
  const put = function (l, k, x) { if (x === undefined) delete l[k]; else l[k] = x; };
  return function (boxOnly) {
    held.forEach(function (h) {
      if (!h) return; if (!boxOnly) put(h.l, 'desc', h.d);
      put(h.l, 'descWords', h.w == null ? undefined : h.w);
      put(h.l, 'descRead', h.r == null || (boxOnly && !(h.w != null && readHolds(h.w, h.r))) ? undefined : h.r);
    });
  };
}
/* @detail @garment — a garment card as a tag recalled it onto a piece */
function asRecalled(g, itemOf) { return g ? { desc: g.desc, color: g.color || '', pattern: g.pattern || '', priceId: g.priceId && itemOf(g.priceId) ? g.priceId : '' } : null; }
/* @detail @garment — whether a piece on the Detail draft is as the screen opened it for its description */
function descKept(l, was, wasItem, book) {
  if (!was || typeof was.desc !== 'string' || !was.desc) return false;
  if (['color', 'pattern', 'priceId'].some(function (k) { return String(l[k] || '') !== String(was[k] || ''); })) return false;
  return l.descWords == null ? String(l.desc || '') === was.desc : String(l.descWords).trim() === descWords(was, wasItem, book);
}
/* @detail @garment @price — the name a describe-&-price piece goes by where its item's name would stand */
function typedName(l, item) { if (!(item && item.askPrice)) return ''; const w = descWords(l, item); return w && /^[^A-Za-z0-9]/.test(w) ? (String((l && l.desc) || '').trim() || w) : w; }
/* @garment @price — the one-time 'HSL */
function isSetupFee(u) { const n = String((u && u.name) || ''); return /hsl/i.test(n) && /new/i.test(n); }
/* @garment @detail — what a detailed piece teaches the shop about its garment */
function garmentOf(l, book, custId, had) {
  if (!l || !l.hsl) return null;
  const follows = l.redo === true ? ((had && had.follows) || []).map(function (f) { return Object.assign({}, f); }) : (l.upcharges || []).filter(function (u) { const d = ((book && book.upcharges) || []).filter(function (x) { return x.upId === u.upId; })[0]; return d && d.follows === 'follows' && !d.auto && !u.byPref && !isSetupFee(u); })
    .map(function (u) { return { upId: u.upId, name: u.name, cents: u.cents }; });
  const g = { hsl: l.hsl, desc: l.desc || '', brand: l.brand || '', color: l.color || '', pattern: l.pattern || '', priceId: l.priceId || null, follows: follows, prefOff: (l.prefOff || []).slice() };
  if (custId) g.custId = custId;
  return g;
}
/* @customer @money @account @card — how this customer pays, in the shop's words */
function payWords(c, ctx) {
  const x = ctx || {}, py = x.payer && x.payer.id !== c.id && x.payer.isAccount ? x.payer : null, known = x.cards != null, card = known && Number(x.cards) > 0;
  if (py) { const nm = String(py.business || ((py.first || '') + ' ' + (py.last || ''))).replace(/\s+/g, ' ').trim() || 'another customer'; return { long: 'Billed to ' + nm + '\'s account', short: 'Pays: billed to ' + nm }; }
  if (c.isAccount || c.billMonthly) {
    const no = c.accountNo ? ' #' + c.accountNo : '';
    if (c.statementOnly) return { long: 'Account' + no + ' — statement only, pays by check', short: 'Pays: acct' + no + ', check' };
    if (card) return { long: 'Account' + no + ' — card on file, charged monthly', short: 'Pays: acct' + no + ', card monthly' };
    if (known) return { long: 'Account' + no + ' — monthly statement', short: 'Pays: acct' + no + ', statement' };
    return { long: 'Account' + no + ' — billed monthly', short: 'Pays: account' + no };
  }
  if (!known) return null;
  if (card) return { long: 'Card on file — charged each visit', short: 'Pays: card on file' };
  return String(c.route || '').trim() ? { long: 'On delivery', short: 'Pays: on delivery', plain: true } : { long: 'At pickup', short: 'Pays: at pickup', plain: true };
}
const PAPER_DEFAULT = { starch: 'none', pants: 'dry press all', spotting: 'always call' };
/* @customer @print — a preference's words as the papers compare them */
function prefKey(v) { return String(v == null ? '' : v).toLowerCase().replace(/[\s-]+/g, ' ').trim(); }
/* @customer @print — a preference value as a work paper prints it */
function paperPref(k, v) { const s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); return s && prefKey(s) !== PAPER_DEFAULT[k] ? s : ''; }
const SAID_FILL = { please: 1, pls: 1, all: 1, the: 1, a: 1, in: 1, on: 1, for: 1, to: 1, of: 1, her: 1, his: 1, their: 1, my: 1 };
const SAID_PANTS = { pants: 1, pant: 1, jeans: 1, slacks: 1, trousers: 1, bottoms: 1 }, SAID_SHIRTS = { shirts: 1, shirt: 1, tops: 1, blouses: 1 };
/* @customer @print — one part of a reminder */
function saidPart(c, all) {
  const ws = all.filter(function (w) { return w !== 'always'; }), p = prefsOf(c), has = function (w) { return ws.indexOf(w) >= 0; }, only = function (set) { return ws.every(function (w) { return set[w]; }); };
  if (!ws.length) return '';
  const lv = { no: 'none', none: 'none', light: 'light', medium: 'medium', heavy: 'heavy' };
  if (has('starch')) {
    const rest = ws.filter(function (w) { return w !== 'starch'; }), lvl = rest.filter(function (w) { return lv[w]; }), sc = rest.filter(function (w) { return !lv[w]; });
    if (lvl.length !== 1 || sc.length > 1 || (sc.length && !SAID_PANTS[sc[0]] && !SAID_SHIRTS[sc[0]])) return '';
    const kind = sc.length ? (SAID_PANTS[sc[0]] ? 'pants' : 'shirts') : '', want = lv[lvl[0]];
    if (!kind && starchSplitOf(c)) return '';
    if (prefKey(kind ? starchFor(c, kind) : (p.starch || 'None')) !== want) return '';
    return !starchSplitOf(c) && want === 'none' ? 'default' : 'row';
  }
  const pw = prefKey(p.pants || 'Dry-press all'), crease = !!pantsCreaseLine(c), sh = prefKey(shirtPrefOf(c));
  if (has('dry') && has('press') && only({ dry: 1, press: 1, pants: 1, jeans: 1, slacks: 1 })) return pw === 'dry press all' ? 'default' : '';
  if (has('wet') && has('press') && only({ wet: 1, press: 1, pants: 1, jeans: 1 })) return pw === (has('jeans') ? 'wet press jeans' : 'wet press all') ? 'row' : '';
  if (all.indexOf('always') >= 0 && has('call') && only({ call: 1, spotting: 1, spots: 1, before: 1 })) return prefKey(p.spotting || 'Always call') === 'always call' ? 'default' : '';
  if (has('do') && has('work') && only({ do: 1, work: 1, spotting: 1, spots: 1 })) return prefKey(p.spotting) === 'do work' ? 'row' : '';
  if (has('send') && has('it') && only({ send: 1, it: 1, spotting: 1, spots: 1 })) return prefKey(p.spotting) === 'send it!' || prefKey(p.spotting) === 'send it' ? 'row' : '';
  if (has('sleeves') && has('crease') && only({ crease: 1, sleeves: 1, shirts: 1, shirt: 1 })) return sh.indexOf('crease sleeves') >= 0 ? 'row' : '';
  if (has('no') && (has('tbar') || (has('t') && has('bar'))) && only({ no: 1, t: 1, bar: 1, tbar: 1, shirts: 1, shirt: 1 })) return sh.indexOf('no t bar') >= 0 ? 'row' : '';
  const pantsy = Object.assign({ press: 1 }, SAID_PANTS);
  if ((has('no') && (has('crease') || has('creases')) && only(Object.assign({ no: 1, crease: 1, creases: 1 }, pantsy))) || (has('flat') && only(Object.assign({ flat: 1 }, pantsy)) && ws.length > 1)) return crease ? 'row' : '';
  if ((has('crease') || has('creased')) && only(Object.assign({ crease: 1, creased: 1 }, SAID_PANTS)) && ws.some(function (w) { return SAID_PANTS[w]; })) return crease ? '' : 'default';
  return '';
}
/* @customer @print — what a reminder only restates */
function prefSaid(c, text) {
  let s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().replace(/ — [^—]*'s standing( shirt)? preference$/i, '');
  if (!s || /\d/.test(s)) return '';
  s = s.toLowerCase().replace(/[‐-―-]/g, function (d) { return d === '-' ? ' ' : '.'; }).replace(/\band\b|[,;!&+/]/g, '.').replace(/[^a-z.' ]/g, ' ');
  const parts = s.split('.').map(function (x) { return x.split(' ').filter(function (w) { return w && !SAID_FILL[w]; }); }).filter(function (ws) { return ws.length; });
  if (!parts.length) return '';
  let row = false;
  for (let i = 0; i < parts.length; i++) { const r = saidPart(c, parts[i]); if (!r) return ''; if (r === 'row') row = true; }
  return row ? 'row' : 'default';
}
/* @customer @print — the customer as a work paper prints them */
function paperCust(c, ctx) {
  if (!c) return null;
  const p = prefsOf(c), t = function (v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }, rows = [], tag = [], width = Number((ctx && ctx.width) || 0);
  const pw0 = payWords(c, ctx), pay = pw0 && !pw0.plain ? pw0 : null; if (pay) rows.push({ label: 'Pays', text: pay.long });
  const rt = t(c.route), stop = Number(c.stop) || 0, addr = rt ? t(c.address) : '';
  if (rt) { rows.push({ label: 'Route', text: rt }); if (stop) rows.push({ label: 'Stop', text: String(stop) }); if (addr) rows.push({ label: 'Address', text: addr }); }
  const sp = starchSplitOf(c), st = sp ? starchLabel(c) : paperPref('starch', p.starch), sh = shirtPrefOf(c), crease = !!pantsCreaseLine(c), spot = paperPref('spotting', p.spotting), pw = paperPref('pants', p.pants);
  if (st) rows.push({ label: 'Starch', text: st }); if (pw) rows.push({ label: 'Pants', text: pw }); if (spot) rows.push({ label: 'Spotting', text: spot });
  if (sh) rows.push({ label: 'Shirts', text: sh }); if (crease) rows.push({ label: 'Pants crease', text: 'No crease — flat press' });
  if (st) tag.push(sp ? 'Starch: ' + sp.pants + ' pants/' + sp.shirts + ' shirts' : 'Starch: ' + st); if (spot) tag.push('Spot: ' + spot);
  const fold = 'Pants: ' + pw + ', no crease';
  if (pw && crease && (!width || fold.length <= width)) tag.push(fold); else { if (pw) tag.push('Pants: ' + pw); if (crease) tag.push('Pants: no crease'); }
  if (sh) tag.push('Shirt: ' + sh);
  const seen = Object.create(null), reminders = [];
  (c.reminders || []).forEach(function (r) { const s = t(r), k = s.toLowerCase(); if (s && !seen[k] && !prefSaid(c, s)) { seen[k] = 1; reminders.push(s); } });
  return { pays: pay, route: rt ? { route: rt, stop: stop, address: addr } : null, rows: rows, tag: tag, reminders: reminders, said: function (s) { return !!prefSaid(c, s); } };
}
/* @customer @print @card — the papers' lookup, customer id → paperCust */
function paperLookup(customers, cardsFold) {
  const by = Object.create(null); (customers || []).forEach(function (c) { if (c && c.id) by[c.id] = c; });
  const keeper = function (c) { return c && c.mergedInto && by[c.mergedInto] ? by[c.mergedInto] : (c || null); };
  return function (id, width) { const c = id ? by[id] : null; if (!c) return null; return paperCust(c, { payer: c.billTo ? keeper(by[c.billTo]) : null, cards: cardsFold && cardsFold.byCust ? (cardsFold.byCust[c.id] || []).length : null, width: width }); };
}
/* @detail @assemble @customer — what the person about to work on the order must read */
function attention(c, o, when) {
  const rem = [];
  (c && c.reminders || []).forEach(function (t) { if (String(t || '').trim()) rem.push('⭐ ' + String(t).trim()); });
  if (when === 'bag' && hasStarchSplit(c)) rem.push('🌾 STARCH: ' + starchLabel(c) + ' (not their usual single setting)');
  const pc = pantsCreaseLine(c); if (pc && !((o && o.reminders) || []).some(function (r) { return !r.done && /^👖/.test(String(r.text || '')); })) rem.push(pc);
  ((o && o.reminders) || []).forEach(function (r) { if (!r.done && String(r.text || '').trim()) rem.push('🔔 ' + String(r.text).trim()); });
  const issues = []; ((o && o.lines) || []).forEach(function (l, i) { if (l && l.issue && !l.issue.done) issues.push('⚠️ ' + (when === 'detail' ? 'ISSUE — ' : '') + 'Piece ' + (i + 1) + (l.hsl ? ' (' + l.hsl + ')' : '') + ': ' + (l.issue.note || '')); });
  return when === 'detail' ? issues.concat(rem) : rem.concat(issues);
}

module.exports = { STARCH_SPLITS: STARCH_SPLITS, STARCH: STARCH, PANTS: PANTS, SPOTTING: SPOTTING, SHIRT_PREFS: SHIRT_PREFS, JEANS_PREFS: JEANS_PREFS, jeansPrefOf: jeansPrefOf, jeansReminder: jeansReminder, pantsCreaseLine: pantsCreaseLine,
  starchSplitOf: starchSplitOf, starchFor: starchFor, starchLabel: starchLabel, hasStarchSplit: hasStarchSplit, shirtPrefOf: shirtPrefOf,
  pressBottom: pressBottom, stationFor: stationFor, pieceStation: pieceStation, isWetPressShirt: isWetPressShirt, upchargeByName: upchargeByName,
  shirtPrefApply: shirtPrefApply, starchUpApply: starchUpApply, onPick: onPick, onTag: onTag, descOnSave: descOnSave, descsOnSave: descsOnSave, descBase: descBase, descWords: descWords, pickWords: pickWords, pickRead: pickRead, pinWords: pinWords, readOff: readOff, readHolds: readHolds, descsHold: descsHold, typedName: typedName, garmentOf: garmentOf, attention: attention, payWords: payWords, paperCust: paperCust, paperLookup: paperLookup, paperPref: paperPref, prefSaid: prefSaid,
  autoFee: autoFee };
