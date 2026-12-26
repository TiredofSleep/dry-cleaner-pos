'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @money @card @audit @port */
function kit(env) {
  var document = env.document || { getElementById: function () { return null; } }, SYNC = env.SYNC || { apiBase: '' }, hubKey = function () { return ''; }, fetch = env.fetch;
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @card @money @report @render — the register's card takings against what the processor settled and funded, for a range */
function twReconRun(from,to){ var box=document.getElementById('twRecon'); if(!box) return;
  if(typeof SYNC==='undefined'||!SYNC.apiBase){ box.innerHTML='<p class="muted">Open the app <b>from the hub</b> to run reconciliation (it needs the hub connection).</p>'; return; }
  box.innerHTML='<p class="muted">🔁 Checking the card processor and QuickBooks for '+esc(require('./usdates').usDay(from))+' → '+esc(require('./usdates').usDay(to))+'… <span style="font-size:12px">(a few seconds — it calls both services)</span></p>';
  var K={headers:{'x-dcpos-key':hubKey()}}; var qs='?start='+encodeURIComponent(from)+'&end='+encodeURIComponent(to);
  var panel=function(title,color,body){ return '<div class="box" style="text-align:left;border-left:5px solid '+color+';padding:10px 12px;margin:6px 0"><div style="font-weight:700;margin-bottom:4px">'+title+'</div><div style="font-size:14px;line-height:1.6">'+body+'</div></div>'; };
  Promise.all([
    fetch(SYNC.apiBase+'/api/cp/funding/reconcile'+qs,K).then(function(r){return r.json();}).catch(function(e){return {ok:false,error:String(e&&e.message||e)};}),
    fetch(SYNC.apiBase+'/api/qb/reconcile'+qs,K).then(function(r){return r.json();}).catch(function(e){return {ok:false,error:String(e&&e.message||e)};})
  ]).then(function(res){ var cp=res[0]||{}, qb=res[1]||{}; var h='';
    if(cp.ok===false){ h+=panel('💳 Card settlements','#c0392b','⚠ Could not check — <span class="muted">'+esc(cp.error||'error')+'</span>'); }
    else if(cp.processorReturnedNoData){ h+=panel('💳 Card settlements','#888','⏳ <b>No processor deposit data for this range yet.</b><br><span class="muted">'+esc(cp.note||'The Funding API returned nothing for these dates — the variance below is NOT a reconciliation.')+'</span>'); }
    else { var v=Number(cp.variance||0); var ok=Math.abs(v)<1;
      h+=panel('💳 Card settlements',ok?'#2e8b57':'#c0392b',
        'POS recorded on cards: <b>'+money(cp.posCardCollected)+'</b><br>'+
        'Processor gross settled: <b>'+money(cp.procGrossUsed)+'</b> <span class="muted">(funded '+money(cp.processorFunded)+' + fees '+money(Math.abs(cp.fees||0))+')</span><br>'+
        '<b style="color:'+(ok?'#2e7d32':'#c0392b')+'">Variance: '+money(v)+(ok?' ✓ reconciles':' ⚠ investigate — money rung that the processor didn’t fund')+'</b>'+
        (cp.daysNoData?'<br><span class="muted" style="font-size:12px">'+cp.daysNoData+' day(s) in range had no processor data</span>':'')); }
    if(qb.ok===false){ h+=panel('📗 QuickBooks','#888','QuickBooks reconcile unavailable — <span class="muted">'+esc(qb.error||'not connected')+'</span>'); }
    else { var qv=(qb.variance!=null)?Number(qb.variance):null;
      h+=panel('📗 QuickBooks vs register','#2f6db0',
        'Register collected: <b>'+money(qb.posCollected)+'</b><br>'+
        'QuickBooks income: <b>'+(qb.qbIncome!=null?money(qb.qbIncome):'—')+'</b>'+(qb.posPctOfQb!=null?' <span class="muted">(register = '+qb.posPctOfQb+'% of QB)</span>':'')+'<br>'+
        (qv!=null?'Difference: <b>'+money(qv)+'</b> <span class="muted">— QB also includes '+(SHOP.OLD_SYSTEM?SHOP.OLD_SYSTEM+' + any non-register income during the transition':'any income not rung on the register')+', so a gap here is expected, not theft</span>':'')+
        (qb.qbNet!=null?'<br><span class="muted" style="font-size:12px">QB net for range: '+money(qb.qbNet)+'</span>':'')); }
    h+='<p class="help" style="margin-top:6px">💡 A card <b>variance</b> not explained by fees or refunds is the classic theft signature — cards rung on the register that the processor never funded. The books line is a transparency check, not a theft flag (QB spans both systems mid-transition).</p>';
    h+='<div class="row"><button class="back" onclick="twReconRun('+jsArg(from)+','+jsArg(to)+')">↻ Re-run</button></div>';
    box.innerHTML=h;
  }).catch(function(e){ box.innerHTML='<p class="muted">⚠ Reconciliation failed to load — '+esc(String(e&&e.message||e))+'. <button class="back" onclick="twReconRun('+jsArg(from)+','+jsArg(to)+')">↻ Retry</button></p>'; });
}
  return { twReconRun: twReconRun };
}
const SHOP = require('./shop');
/* @money @card @audit @port */
function kitFor(ctx) {
  const c0 = ctx || {};
  const fetchV2 = function (url) {
    const u = String(url), q = {}; (u.split('?')[1] || '').split('&').forEach(function (kv) { const p = kv.split('='); if (p[0]) q[p[0]] = decodeURIComponent(p[1] || ''); });
    const answer = function (j) { return { json: function () { return Promise.resolve(j); } }; };
    if (/\/api\/cp\/funding\/reconcile/.test(u)) return Promise.resolve(c0.post ? c0.post('/v2/funding', { what: 'reconcile', start: q.start, end: q.end }) : { ok: false, error: 'no hub' }).then(answer);
    if (/\/api\/qb\/reconcile/.test(u)) return Promise.resolve(c0.post ? c0.post('/v2/qb', { what: 'reconcile', start: q.start, end: q.end }) : { ok: false, error: 'no hub' }).then(answer);
    return Promise.reject(new Error('not a hub path'));
  };
  return kit({ document: c0.document, SYNC: { apiBase: c0.post ? 'v2' : '' }, fetch: fetchV2 });
}
module.exports = { kit: kit, kitFor: kitFor };
