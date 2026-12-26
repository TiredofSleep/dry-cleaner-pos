'use strict';
function kit(env) {
  var DB = env.DB, S = env.S, window = env.window || {}, saveDB = env.saveDB || function () {}, logEvent = env.logEvent || function () {}, stationBand = env.stationBand || function () { return 0; }, mintPrefetch = env.mintPrefetch || function () {}, syncOn = env.syncOn, hubKey = env.hubKey, SYNC = env.SYNC || null, XMLHttpRequest = env.XMLHttpRequest;
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @report @order — today's mm/dd/yy for an order number, in the STATION's local clock */
function dateParts(){ const d=new Date(); return {mm:two(d.getMonth()+1),dd:two(d.getDate()),yy:two(d.getFullYear()%100)}; }
/* @order @hub — mint the next order number, advancing a stored counter—so it must be called once, in order, inside the work */
function mintSyncNumber(storeId){
  try{
    if(!(typeof syncOn==='function' && syncOn() && typeof hubKey==='function' && hubKey() && SYNC && SYNC.apiBase)) return null;
    if(typeof XMLHttpRequest==='undefined') return null;
    var p=dateParts();
    var xhr=new XMLHttpRequest(); xhr.open('POST', SYNC.apiBase+'/api/mint', false);
    xhr.setRequestHeader('Content-Type','application/json'); xhr.setRequestHeader('x-dcpos-key', hubKey());
    xhr.send(JSON.stringify({store:String(storeId), yy:p.yy, mm:p.mm, dd:p.dd}));
    if(xhr.status!==200) return null;
    var j=JSON.parse(xhr.responseText); return (j && j.ok && j.n) ? j.n : null;
  }catch(e){ return null; }
}
/* @order — mints the next order number for a store+day */
function genOrderNumber(storeId){
  const p=dateParts(); const key=storeId+'-'+p.yy+p.mm+p.dd;
  if(!S().seq) S().seq={};
  const pre=storeId+'-'+p.mm+'-'+p.dd+'-'+p.yy+'-';
  var n;
  var band=stationBand();
  if(band>0){
    var floor=band*1000, ceil=floor+999, seqKey=key+'|b'+band;
    var bn=(S().seq[seqKey]!=null?S().seq[seqKey]:(floor-1))+1;
    (DB.orders||[]).forEach(function(o){ var s=String((o&&o.number)||''); if(s.indexOf(pre)!==0) return; var q=parseInt(s.slice(pre.length),10); if(!isFinite(q)||q<floor||q>ceil) return; if(q>=bn) bn=q+1; });
    if(bn<=ceil){ S().seq[seqKey]=bn; saveDB(); return pre+String(bn).padStart(4,'0'); }
    try{ logEvent('⚠️ Order-number band full', 'station band '+band+' used all 1000 numbers for '+key+' — falling back to the hub authority so nothing spills into another station’s block'); }catch(e){}
  }
  n=(S().seq[key]||0)+1;
  (DB.orders||[]).forEach(function(o){ var s=String((o&&o.number)||''); if(s.indexOf(pre)===0){ var q=parseInt(s.slice(pre.length),10); if(isFinite(q)&&q>=n) n=q+1; } });
  var _rsv=window.__mintRes;
  if(_rsv && _rsv.key===key && (Date.now()-_rsv.at)<600000){ window.__mintRes=null; if(_rsv.n>=n) n=_rsv.n; }
  else {

    var _hn=mintSyncNumber(storeId); if(_hn && _hn>=n) n=_hn; }
  try{ mintPrefetch(); }catch(e){}
  S().seq[key]=n;
  const seq=String(n).padStart(4,'0');
  saveDB();
  return pre+seq;
}
  return { genOrderNumber: genOrderNumber, dateParts: dateParts, mintSyncNumber: mintSyncNumber };
}
/* @order @hub @port — the next order number */
function kitFor(orders, opts) {
  const o = opts || {}, list = orders || [];
  const band = o.band > 0 && o.band <= 9 ? o.band : 0, h = o.hub || MINT_HUB || {};
  const run = function (storeId, db) { const k = kit({ DB: { orders: band ? db : db.filter(unbandedNumber) }, S: function () { return { seq: {} }; }, stationBand: function () { return band; }, logEvent: o.logEvent, syncOn: h.syncOn, hubKey: h.hubKey, SYNC: h.SYNC, XMLHttpRequest: h.XMLHttpRequest }); return k.genOrderNumber(storeId); };
  return {
    next: function (storeId) {
      const st = String(storeId);
      if (o.v1) return run(st, list);
      const p = kit({ DB: {}, S: function () { return {}; } }).dateParts(), vp = 'V2-' + st + '-' + p.mm + p.dd + '-';
      const mine = list.filter(function (x) { return x && typeof x.number === 'string' && x.number.indexOf(vp) === 0 && /^[0-9]{4}$/.test(x.number.slice(vp.length)); })
        .map(function (x) { return { number: st + '-' + p.mm + '-' + p.dd + '-' + p.yy + '-' + x.number.slice(vp.length) }; });
      const n = run(st, mine); return vp + n.slice(n.length - 4);
    }
  };
}
/* @order @hub — the hub a tablet with no band asks for its next number */
let MINT_HUB = null;
/* @order @hub — names, once at boot, the hub an unbanded tablet asks for its next number */
function useMintHub(h) { MINT_HUB = h || null; return MINT_HUB; }
/* @order — a number outside every band's block */
function unbandedNumber(x) { const m = /^[0-9]+-[0-9]{2}-[0-9]{2}-[0-9]{2}-([0-9]+)/.exec(String((x && x.number) || '')); return !m || Number(m[1]) < 1000; }
/* @order */
function asV1Shape(list, yy) {
  return (list || []).map(function (x) { const s = String((x && x.number) || ''), m = /^V2-([0-9]+)-([0-9]{2})([0-9]{2})-([0-9]{4})$/.exec(s); return m ? { number: m[1] + '-' + m[2] + '-' + m[3] + '-' + yy + '-' + m[4] } : null; })
    .filter(Boolean);
}
module.exports = { kit: kit, kitFor: kitFor, useMintHub: useMintHub, unbandedNumber: unbandedNumber, asV1Shape: asV1Shape };
