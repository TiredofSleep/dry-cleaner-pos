'use strict';
function kit(env) {
  var saysOk = env.saysOk || function () { return false; }, TW = env.TW, LINETYPE = env.LINETYPE || {}, https = env.https || require('https'), twSend = env.twSend, isOptedOut = env.isOptedOut, last10 = env.last10;
/* @sms */
function twLookup(to){ return new Promise(function(resolve){
  const ph = last10(to); if (!ph) { resolve(null); return; }
  if (saysOk(ph)) { resolve('mobile'); return; }
  if (LINETYPE[ph]) { resolve(LINETYPE[ph]); return; }
  if (!TW.sid || !TW.token) { resolve(null); return; }
  const opts = { method:'GET', host:'lookups.twilio.com', path:'/v2/PhoneNumbers/'+encodeURIComponent('+1'+ph)+'?Fields=line_type_intelligence',
    headers:{ 'Authorization':'Basic '+Buffer.from(TW.sid+':'+TW.token).toString('base64') } };
  const rq = https.request(opts, function(rs){ let b=''; rs.on('data',d=>b+=d); rs.on('end',function(){ try { const j=JSON.parse(b); const lt=(j.valid === false) ? 'invalid' : ((j.line_type_intelligence && j.line_type_intelligence.type) || null); if (lt) LINETYPE[ph]=lt; resolve(lt);     } catch(e){ resolve(null); } }); });
  rq.on('error', function(){ resolve(null); }); rq.setTimeout(8000, function(){ rq.destroy(); resolve(null); }); rq.end();
}); }
/* @sms @clock */
function inQuietHours(){ try { const h = parseInt(new Date().toLocaleString('en-US',{ timeZone:SHOP.TIMEZONE, hour12:false, hour:'2-digit' }),10); return (h<8 || h>=21); } catch(e){ return false; } }
/* @sms */
function smsGatedSend(to, body){ return new Promise(function(resolve){
  if (isOptedOut(to)) { resolve({ ok:false, blocked:'optout', error:'opted out (STOP)' }); return; }
  twLookup(to).then(function(lt){
    if (lt === 'landline') { resolve({ ok:false, blocked:'landline', lineType:lt, error:'landline - can not receive texts' }); return; }
    twSend(to, body).then(function(r){ const j=r.json||{}; if (r.status>=200 && r.status<300 && j.sid) resolve({ ok:true, sid:j.sid, status:j.status, lineType: lt||undefined }); else resolve({ ok:false, error:(j&&(j.message||j.error_message))||('Twilio HTTP '+r.status+(r.error?' · '+r.error:'')) }); });
  });
}); }
  return { twLookup: twLookup, inQuietHours: inQuietHours, smsGatedSend: smsGatedSend };
}
const SHOP = require('../core/shop');
/* @sms @customer — the last ten digits of a phone number, the way numbers are matched everywhere */
function last10(x) { return String(x || '').replace(/[^0-9]/g, '').slice(-10); }
/* @sms @switch @hub */
function gateFor(o) {
  const LINETYPE = {};
  const k = kit({ TW: { sid: o.sms.sid, token: o.sms.token }, LINETYPE: LINETYPE, https: o.https, last10: last10, saysOk: o.saysOk,
    twSend: function (to, body) { return o.twSend('+1' + last10(to), body); },
    isOptedOut: function (to) { const oo = o.optout() || {}; return !!oo[last10(to)]; } });
  return {
    quiet: o.quiet || k.inQuietHours,
    optedOut: function (to) { const oo = o.optout() || {}; return !!oo[last10(to)]; },
    send: function (to, body) { return k.smsGatedSend(to, body); },
    lookup: function (to) { return k.twLookup(to); },
    lineTypes: LINETYPE
  };
}
const READY_COMBINE_MS = 2 * 60000, READY_COMBINE_TICK_MS = 10000;
module.exports = { kit: kit, gateFor: gateFor, last10: last10, READY_COMBINE_MS: READY_COMBINE_MS, READY_COMBINE_TICK_MS: READY_COMBINE_TICK_MS };
