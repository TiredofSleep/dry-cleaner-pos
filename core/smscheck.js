'use strict';
/* @sms @port */
function kit(env) {
  var send = env.send || function () {}, TW = env.TW || {}, twLookup = env.twLookup || function () { return Promise.resolve(null); }, isOptedOut = env.isOptedOut || function () { return false; };
/* @sms @error */
function smsFailed(m){
  const st = String((m && m.status) || '');
  return st === 'error' || st === 'no-number' || st.indexOf('blocked-') === 0;
}
/* @sms @input — a phone number's last ten digits, however it was typed */
function last10(s){ return String(s||'').replace(/\D/g,'').slice(-10); }
/* @sms @switch */
function smsLookupRoute(u, res){
    var lq; try { lq = new URL(u, 'http://h').searchParams; } catch(e){ lq = null; }
    var lphone = lq ? String(lq.get('phone') || '') : '';
    if (last10(lphone).length !== 10) { send(res, 200, { ok:false, error:'need a 10-digit number' }); return; }
    if (!TW.sid || !TW.token) { send(res, 200, { ok:true, lineType:null, configured:false }); return; }
    twLookup(lphone).then(function(lt){ send(res, 200, { ok:true, lineType: lt || null, configured:true, optedOut: isOptedOut(lphone) }); });
}
  return { smsFailed: smsFailed, last10: last10, smsLookupRoute: smsLookupRoute };
}
/* @sms @port */
function v1Status(st) { return st === 'failed' ? 'error' : String(st == null ? '' : st); }
const K0 = kit({});
/* @sms @error */
function isFailed(status) { return K0.smsFailed({ status: v1Status(status) }); }
/* @sms @switch — the hub's number-check route */
function lookupRoute(o) {
  return function (u, res) { kit({ send: o.send, TW: o.on ? { sid: o.sid, token: o.token } : {}, twLookup: o.twLookup, isOptedOut: o.isOptedOut }).smsLookupRoute(u, res); };
}
module.exports = { kit: kit, v1Status: v1Status, isFailed: isFailed, lookupRoute: lookupRoute };
