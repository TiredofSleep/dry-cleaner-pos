'use strict';
function kit(env) {
  var window = env.window || {}, document = env.document || { getElementById: function () { return null; } }, fetch = env.fetch || function () { return Promise.reject(new Error('no print agent')); }, setTimeout = env.setTimeout || function () { return 0; }, clearTimeout = env.clearTimeout || function () {}, toast = env.toast || function () {}, logEvent = env.logEvent || function () {}, wsName = env.wsName || function () { return ''; }, homeStore = env.homeStore || function () { return 2; }, useAgentHere = env.useAgentHere || function () { return false; }, storeFamily = env.storeFamily || function (s) { return Number(s); }, storePrintTag = env.storePrintTag || function (s) { return 'store ' + s + ' printer'; }, state = env.state || { screen: '' }, SYNC = env.SYNC || {};
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
var AGENT_MIN_VERSION=4;
/* @print — the agent's live status in Settings */
function agentStatusCheck(){ var el=document.getElementById('agStatus'); if(!el) return;
  fetch('http://localhost:8091/health').then(function(r){ return r.json(); }).then(function(j){ el=document.getElementById('agStatus'); if(!el) return;
    if(!(j&&j.ok)){ el.innerHTML='🔴 <b>Agent answered oddly</b> — restart this computer. Then see '+GUIDE; return; }
    var v=Number(j.version||0), old=v<AGENT_MIN_VERSION;
    var prn=j.printers?Object.keys(j.printers).map(function(k){ return esc(k)+'→'+esc(j.printers[k]); }).join(' · '):'none';
    el.innerHTML=(old?'🟠 <b>Agent running but OUTDATED (v'+(v||'1-3')+', want v'+AGENT_MIN_VERSION+'+)</b> — restart it once (reboot works); from v'+AGENT_MIN_VERSION+' it self-updates.':'🟢 <b>Print agent v'+v+' running</b>')+' <span class="muted">'+esc(j.station||'')+' · printers: '+prn+(j.ps1===false?' · <b>⚠ print-text.ps1 MISSING next to the agent</b>':'')+'</span>';
  }).catch(function(){ el=document.getElementById('agStatus'); if(el) el.innerHTML='⚪ <span class="muted">No print agent answering on this PC — fine for print-box stations (their barcodes still print for real now).</span>'; });
}
/* @print — asks this PC's agent for its self-test ticket */
function agentTestPrint(){ toast('🖨 Asking this PC\'s agent for a self-test…');
  fetch('http://localhost:8091/test?store='+encodeURIComponent(homeStore())).then(function(r){ return r.json(); }).then(function(j){
    if(j&&j.ok) toast('✅ Self-test sent to "'+(j.printer||'?')+'" — the barcode on the paper should scan as TEST-1234');
    else toast('⚠ Self-test failed: '+((j&&j.error)||'agent error'));
  }).catch(function(){ toast('⚪ No agent answering on this PC — if this computer should print by itself, see '+GUIDE); });
}
/* @print — ⚠️ the agent was expected here and did not answer, and it SAYS so */
function agentPing(){
  try{
    if(!useAgentHere()) { window.__agUp=undefined; return; }
    var done=false;
    var to=setTimeout(function(){ if(done) return; done=true;
      window.__agMiss=(window.__agMiss||0)+1;
      if(window.__agMiss>=2){ window.__agUp=false; window.__agWhy='no answer on this PC'; } }, 9000);
    fetch('http://localhost:8091/health').then(function(r){ return r.json(); }).then(function(j){
      if(done) return; done=true; clearTimeout(to);
      if(!(j&&j.ok)){ window.__agUp=false; window.__agWhy='answered oddly'; return; }
      window.__agUp=true; window.__agMiss=0;
      if(!window.__agPoked && typeof SYNC!=='undefined' && SYNC.apiBase){ window.__agPoked=true; try{ fetch('http://localhost:8091/update?hub='+encodeURIComponent(SYNC.apiBase)).catch(function(){}); }catch(e){} }
      var un=(j.unconfigured||j.placeholders||[]);
      window.__agWhy = un.length ? ('printer not set for: '+un.join(', ')) : '';
    }).catch(function(){ if(done) return; done=true; clearTimeout(to);
      window.__agMiss=(window.__agMiss||0)+1;
      if(window.__agMiss>=2){ window.__agUp=false; window.__agWhy='not reachable on this PC'; } });
  }catch(e){}
}
/* @print @screen — the red line when the printer helper on THIS PC is down */
function agentDownBanner(){
  try{
    if(!useAgentHere()) return '';
    if(window.__agUp===undefined) return '';
    if(window.__agUp===true && !window.__agWhy) return '';
    var bad = (window.__agUp===false);
    return '<div class="panel" style="border:2px solid '+(bad?'#b5302a':'#e08a00')+';background:'+(bad?'#fdeaea':'#fff8e6')+';margin-bottom:10px">'+
      '<b style="color:'+(bad?'#b5302a':'#8a5a00')+'">🖨 '+(bad?'The printer helper on this computer is not answering':'The printer helper needs a printer name')+'</b>'+
      '<div class="muted" style="font-size:13px;margin-top:3px">'+esc(window.__agWhy||'')+'. '+
      (bad ? 'Tickets will still print — they fall through to the print box and the barcode still scans — but they go to the Windows default printer, so the paper colour may be wrong. Restart this computer. Still red: '+GUIDE+'.'
           : 'Set the printer name for that store, or tickets for it land on the Windows default.')+
      '</div></div>';
  }catch(_e){ return ''; }
}
/* @print — the agent was EXPECTED and did not answer */
function agentMissed(reason,fallback){
  try{ var now=Date.now();
    if(!window.__agWarnAt || now-window.__agWarnAt>120000){ window.__agWarnAt=now;
      if(typeof toast==='function') toast('⚠ 🖨 Print Agent didn\'t print ('+reason+') — used the print box instead. The barcode still scans; check Admin → Settings → 🖨 Print Agent when you get a second.');
      try{ logEvent('Print agent missed', reason+' · station '+(typeof wsName==='function'?(wsName()||''):'')); }catch(_e){}
    }
  }catch(_e){}
  fallback(); }
/* @print @assemble @render — puts the cursor back in the assembly scan box after a print, and only on that screen */
function refocusAssembleScan(){
  if(state.screen!=='assemble') return;
  var el=document.getElementById('asmscan');
  if(el){ try{ el.focus(); }catch(e){} }
}
/* @print — hand a job to the local print agent */
function printViaAgent(storeId,text,rack,copies,fallback,qrB64){
  storeId=storeFamily(storeId);
  var done=false, to=setTimeout(function(){ if(done) return; done=true; window.__printAgent=false; agentMissed('no answer after 9s — agent running?',fallback); },9000);
  try{ fetch('http://localhost:8091/print',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({storeId:storeId,text:text,rack:rack,copies:copies,qr:qrB64||''})})
    .then(function(r){ return r.json(); })
    .then(function(j){ if(done) return; done=true; clearTimeout(to); if(j&&j.ok){ window.__printAgent=true; if(typeof toast==='function') toast('🖨 Auto-printed → '+(j.printer||storePrintTag(storeId))); } else { window.__printAgent=false; agentMissed((j&&j.error)||'agent said no',fallback); } if(true){ refocusAssembleScan(); } })
    .catch(function(){ if(done) return; done=true; clearTimeout(to); window.__printAgent=false; agentMissed('not reachable on this PC',fallback); });
  }catch(e){ if(!done){ done=true; clearTimeout(to); agentMissed('blocked: '+(e&&e.message||'error'),fallback); } } }
  return { esc: esc, AGENT_MIN_VERSION: AGENT_MIN_VERSION, agentStatusCheck: agentStatusCheck, agentTestPrint: agentTestPrint, agentPing: agentPing, agentDownBanner: agentDownBanner, agentMissed: agentMissed, refocusAssembleScan: refocusAssembleScan, printViaAgent: printViaAgent };
}
const SHOP = require('./shop');
/* @print @switch — the kit on this tablet */
function kitFor(ui) {
  const u = ui || {}, on = function () { return !!(u.printOn && u.printOn()); }, expected = function () { return on() && (typeof u.useAgent !== 'function' || !!u.useAgent()); };
  const k = kit({ window: u.window || {}, document: u.document, fetch: u.fetch, setTimeout: u.setTimeout, clearTimeout: u.clearTimeout, toast: u.toast, logEvent: u.logEvent, wsName: u.wsName,
    homeStore: u.homeStore, useAgentHere: expected, storeFamily: u.storeFamily, storePrintTag: u.storePrintTag, state: u.state });
  const say = u.toast || function () {};
  const pva = k.printViaAgent, atp = k.agentTestPrint;
  /* @print @switch — refuses while the tablet's printing is off */
  k.printViaAgent = function () { if (!on()) { say('Printing is off on this tablet — nothing was sent to the printer; turn it on in Settings.'); return false; } pva.apply(null, arguments); return true; };
  /* @print @switch — the self-test prints a real ticket, so it waits for the tablet's printing to be on */
  k.agentTestPrint = function () { if (!on()) { say('Printing is off on this tablet — nothing was printed; turn on "Send tickets to the printer on this PC" first, then print the test ticket.'); return false; } atp(); return true; };
  /* @print @hub @station */
  k.agentPoke = function () {
    const f = u.fetch || function () { return Promise.reject(new Error('no print agent')); }, tell = function (x) { if (u.logEvent) u.logEvent('Print agent update asked', x + ' · station ' + ((u.wsName && u.wsName()) || '')); };
    if (!expected()) { tell('not asked: this PC does not print through the agent'); return false; }
    return f('http://localhost:8091/health').then(function (r) { return r.json(); }).then(function (h) {
      const v = Number(h && h.version) || 0;
      return f('http://localhost:8091/update?hub=' + encodeURIComponent(AGENT_HUB), v >= 7 ? { headers: { 'X-Dcpos-Agent': '1' } } : {}).then(function (r) { return r.json(); }).then(function (j) {
        const a = j || {}, how = a.updated ? 'updated (' + a.updated.join(', ') + '), restarting' : a.current ? 'already current' : a.waiting ? String(a.waiting).slice(0, 200)
          : a.skipped === true ? 'it is already checking — ask it for a report in a minute' : a.skipped ? 'not now (' + String(a.skipped).slice(0, 40) + ') — it checks again by itself within 10 minutes' : 'not updated — ' + String(a.error || 'no reason given').slice(0, 200);
        tell('it was v' + v + ': ' + how); return j; });
    }).catch(function (e) { tell('the agent did not answer: ' + String((e && e.message) || e).slice(0, 120)); return null; });
  };
  return k;
}
const AGENT_HUB = SHOP.CUSTOMER_URL;
const GUIDE = 'Admin → Devices → 📖 Owner\'s guide, "A printer does not print, or a new counter computer"';
module.exports = { kit: kit, kitFor: kitFor, AGENT_HUB: AGENT_HUB, GUIDE: GUIDE };
