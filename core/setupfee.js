'use strict';
/* @detail @port */
function kit(env) {
  var DB = env.DB || { garments: [], orders: [] }, hlcNow = env.hlcNow || function () { return 0; }, logEvent = env.logEvent || function () {};
/* @detail @money @order — is this upcharge the one-time 'HSL */
function isNewHslFee(u){ return !!(u && /hsl/i.test(String(u.name||'')) && /new/i.test(String(u.name||''))); }
/* @money @garment — has this heat-seal already paid its one-time setup fee? */
function hslFeePaid(hsl, exceptLine){
  hsl=String(hsl||'').trim(); if(!hsl) return null;
  var g=(DB.garments||[]).find(function(x){ return x && x.hsl===hsl; });
  if(g && g.setupFeeAt) return { on: g.setupFeeOrder || '', at: g.setupFeeAt };
  var found=null;
  (DB.orders||[]).some(function(oo){ return (oo.lines||[]).some(function(ll){
    if(ll===exceptLine) return false;
    if(String(ll.hsl||'')===hsl && (ll.upcharges||[]).some(isNewHslFee)){ found={ on: oo.number||'', at: oo.createdAt||0 }; return true; }
    return false; }); });
  return found;
}
/* @garment @money @detail */
function setupFeeStamp(u, l, o, _hsl0){
  if(isNewHslFee(u)){
    DB.garments=DB.garments||[];
    var _nowOn=(l.upcharges||[]).some(function(x){ return x.id===u.id; });
    var _gm=_hsl0?DB.garments.find(function(x){ return x && x.hsl===_hsl0; }):null;
    if(!_gm && !_nowOn) _gm=DB.garments.find(function(x){ return x && x.setupFeeAt && x.setupFeeOrder===o.number; });
    if(!_gm && _nowOn && _hsl0){ _gm={hsl:_hsl0, desc:l.desc||'', customerId:o.customerId||null, lastSeen:Date.now()}; DB.garments.push(_gm); }
    if(!_gm) _gm={};
    if(_nowOn && !_gm.setupFeeAt){ _gm.setupFeeAt=Date.now(); _gm.setupFeeOrder=o.number||''; _gm._t=hlcNow();
      logEvent('Setup fee charged', _hsl0+' · '+(o.number||'')+' · '+u.name+' — one-time, this tag cannot be charged it again'); }
    else if(!_nowOn && _gm.setupFeeAt && (!_gm.setupFeeOrder || _gm.setupFeeOrder===o.number)){ delete _gm.setupFeeAt; delete _gm.setupFeeOrder; _gm._t=hlcNow();
      logEvent('Setup fee removed', _hsl0+' · '+(o.number||'')+' — the charge was taken back off, so this tag can be charged it again'); }
  }
}
  return { isNewHslFee: isNewHslFee, hslFeePaid: hslFeePaid, setupFeeStamp: setupFeeStamp };
}
const K0 = kit({});
/* @detail @money */
function isFee(u) { return K0.isNewHslFee(u); }
/* @detail @port */
function v1Line(l) { const x = { hsl: String((l && l.hsl) || ''), desc: (l && l.desc) || '', upcharges: ((l && l.upcharges) || []).map(function (u) { return { id: u.upId, name: u.name }; }) }; if (l && l.newCard) x.newCard = true; return x; }
/* @garment @port */
function v1Garment(g) { const x = { hsl: g.hsl, customerId: g.custId || null }; if (g.setupFeeAt) { x.setupFeeAt = g.setupFeeAt; x.setupFeeOrder = g.setupFeeOrder || ''; } return x; }
/* @garment @port */
function garmentsOf(book) { const out = []; if (book && book.byHsl) book.byHsl.forEach(function (g) { out.push(v1Garment(g)); }); return out; }
/* @order @port */
function v1Order(o) { return { id: o.id, number: o.number || '', customerId: o.custId || null, createdAt: o.receivedAt || 0, lines: (o.lines || []).map(v1Line) }; }
/* @detail @money — does this piece carry the setup fee */
function hasFee(l) { return ((l && l.upcharges) || []).some(isFee); }
/* @detail @money — the Detail screen's fee check */
function kitFor(v, at) {
  v = v || {}; at = at || {};
  const here = at.orderId || null, num = at.number || '';
  const garments = garmentsOf(v.garments).map(function (g) { if (here && num && g.setupFeeOrder === num) { delete g.setupFeeAt; delete g.setupFeeOrder; } return g; });
  const draft = (at.draft || []).map(v1Line);
  const orders = (v.orders || []).filter(function (o) { return o.id !== here; }).map(v1Order);
  if (here) orders.push({ id: here, number: num, customerId: at.custId || null, createdAt: 0, lines: draft });
  const k = kit({ DB: { garments: garments, orders: orders } });
  const fam = baseNum(num);
  function seenBefore(hsl) { hsl = String(hsl || '').trim(); if (!hsl) return null; let hit = null;
    orders.forEach(function (o) { if (o.id === here || (fam && baseNum(o.number) === fam)) return; if (!o.lines.some(function (l) { return l.hsl === hsl; })) return;
      if (!hit || (o.createdAt || 0) < hit.at) hit = { on: o.number || '', at: o.createdAt || 0, returning: true }; });
    return hit; }
  function paid(hsl, piece) { if (draft[piece] && draft[piece].newCard) return null; return k.hslFeePaid(hsl, draft[piece] || null) || seenBefore(hsl); }
  return {
    paid: paid,
    chipShown: function (u, piece) { const l = draft[piece] || v1Line(null), uu = { id: u.upId, name: u.name }; return !(k.isNewHslFee(uu) && paid(l.hsl, piece) && !(l.upcharges || []).some(function (x) { return x.id === uu.id; })); }
  };
}
/* @order — a ticket's family number */
function baseNum(n) { return String(n || '').replace(/-\d{2}$/, ''); }
/* @fact @garment @money */
function feeFacts(v, o, before, after) {
  const garments = garmentsOf((v || {}).garments), log = [];
  const k = kit({ DB: { garments: garments, orders: [] }, logEvent: function (a, b) { log.push({ type: String(a).slice(0, 80), detail: String(b).slice(0, 300) }); } });
  const was = {}; (before || []).forEach(function (l) { if (l && l.lineId) was[l.lineId] = l; });
  const ov = { number: String((o && o.number) || ''), customerId: (o && o.custId) || null }, out = [];
  (after || []).forEach(function (l) {
    const w = (l && l.lineId && was[l.lineId]) || null, on0 = hasFee(w), on1 = hasFee(l); if (on0 === on1) return;
    const f = ((on1 ? l : w).upcharges || []).filter(isFee)[0], hsl0 = String((l && l.hsl) || (w && w.hsl) || '').trim();
    const pre = new Map(); garments.forEach(function (g) { pre.set(g, g.setupFeeAt || null); });
    const n0 = log.length;
    k.setupFeeStamp({ id: f.upId, name: f.name }, v1Line(l), ov, hsl0);
    garments.forEach(function (g) { const a = pre.has(g) ? pre.get(g) : null, b = g.setupFeeAt || null; if (a === b) return;
      const p = b ? { hsl: String(g.hsl).slice(0, 16), on: true, at: b, order: String(g.setupFeeOrder || '').slice(0, 40) } : { hsl: String(g.hsl).slice(0, 16), on: false, order: ov.number.slice(0, 40) };
      if (log.length > n0) p.log = log[log.length - 1];
      out.push({ type: 'garment.setupFee', key: p.hsl, payload: p }); });
  });
  return out;
}
module.exports = { kit: kit, kitFor: kitFor, feeFacts: feeFacts, isFee: isFee, hasFee: hasFee, v1Line: v1Line, v1Garment: v1Garment };
