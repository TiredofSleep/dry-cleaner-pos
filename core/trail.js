'use strict';
/* @trail @audit @port */
function kit(env) {
  var window = env.window || {}, SYNC = env.SYNC || {}, hubKey = env.hubKey || function () { return ''; }, fetch = env.fetch || function () { return Promise.reject(new Error('no hub')); }, navigator = env.navigator || {}, Blob = env.Blob || function () {}, posDormant = env.posDormant || function () { return false; }, empName = env.empName || function () { return ''; }, wsName = env.wsName || function () { return ''; }, state = env.state || { params: {} }, toast = env.toast || function () {}, go = env.go || function () {}, syncDev = env.syncDev || function () { return ''; }, setTimeout = env.setTimeout || function () {}, clearTimeout = env.clearTimeout || function () {};
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @customer — the same name sorted for a list—and the reason a business is no longer printed as a bare comma */
function custListLabel(c){ if(!c) return ''; if(c.isBusiness&&(c.business||'').trim()){ var nm=((c.first||'')+' '+(c.last||'')).trim(); return c.business.trim()+(nm?' — '+nm:''); } return (c.last||'')+', '+(c.first||''); }
var TRAIL_MAX=400, TRAIL_FLUSH_MS=45000;
var PATH_KINDS=['screen','tap','key','box','box-x','saved'];
var BOX_WORDS='accepted account accountant accounts activity add adjusted adjustments admin again aged agent alarm alerts all already alterations an and another answer answered answers anyway approve approved archive are as asking asks assemble assembled assembly assign assigned at attached attachments attempt attention auth back backup backups bag bags balance bank banks barcode bay been before being belongs billing board book box build bulk bundle business but by bye can card cardpointe cards cardsecure cash category change changed charge charged charging check checked checking checklist checklists cleaners clock close closed closing clothes code collect collected collecting collection colors combined come comment complete computer confirm confirmed connect connected contact controls copies could couldn counted counts covered credit current customer customers daily damages data date day days decisions declined definition deleted delivering delivery department deposit description design detail detailed detailing device did didn different disagree discount do does done drawer drawers drop dropping due each earlier edit else email employee end enter entire entries entry error errors estimate every everyone everything everywhere exists expected export fee fees file fin find first fix flag fold for from funded garment get going graphs groups guest had hand happens happy has hear held here history hold holiday home hot hour hours how hsl hub if in include individually info insert intake integrations into inventory invoice is isn issue it item items its itself just keep key keypad known knows labor last later laundry leave leaving licensing like link list lists load loading log logged looking lost made make manager managers manual merge message messages messaging minimum minus missing mode money month monthly more my name names needs never new next no nobody not note noted nothing now number numbers oddly of off official offline offs old older on once one online only open or order ordering orders out outdated over overdue overnight owed owes own owner owners owns pace page paid patterns pay paying payment payments payroll pdf per period permanent permissions person phone photos physical pick picked picking pickup pickups piece pieces pin plant pos preference preferences press preview price print printing prints problem processor production progress promise promised put quick quickbooks quietly rack racked range re reach reached read reader ready recent recently reconciliation reconnect record recorded red redo refund refunded refunding refused released releases reload remaining reminder reminders remote reply report reported reports reprint requests returning reverse reversed review revise rights risk role roll route row rules run running rush sales same save saved saving scan scanned scans schedule search secure seen send sending sent separate session set sets settings setup shelf shelves shift shop short shortage should sign simulate simulated since skipped skips slip sms some someone something special specific spend split springs staff stains starch start statement statements station stations stay step still stop stops store stores stuck suggested supplier supplies support system tab tablet tablets tag tags take taking tap tax tell terminal test testing text that the theft their theirs them these they this ticket time timeclock tip to today token top total try twilio typed uncheck uncollected under unexpected up upcharges us vacation valid variance verified verify via view visit void voided wage wait waiting was wash watch we week weekdays weekly welcome what where which who whole with within without work works wrong year yes yet you your yours'.split(' ').concat([SHOP.NAME,SHOP.SHORT,SHOP.STATE_NAME].concat(SHOP.STORES.map(function(s){ return s.name; })).join(' ').toLowerCase().split(/[^a-z]+/).filter(function(w){ return w.length>2; }));
/* @trail */
function trailTrim(rows){ var over=rows.length-TRAIL_MAX; if(over<=0) return rows; var out=[]; for(var i=0;i<rows.length;i++){ if(over>0 && rows[i] && PATH_KINDS.indexOf(rows[i].kind)>=0){ over--; continue; } out.push(rows[i]); } return over>0?out.slice(over):out; }
/* @trail @audit — the tap-by-tap record, kept out of the activity log so the log a human reads stays readable */
function trailAdd(kind, what, ctx){
  try{
    if(posDormant()) return;
    ctx=ctx||{};
    window.__trail=window.__trail||[];
    var e={ ts:Date.now(), kind:String(kind||''), what:String(what||'').slice(0,120),
      emp:(empName()||''), ws:wsName(), store:state.store, screen:state.screen };
    if(ctx.cid) e.cid=String(ctx.cid);
    if(ctx.who) e.who=String(ctx.who).slice(0,60);
    if(ctx.order) e.order=String(ctx.order).slice(0,24);
    if(ctx.hsl) e.hsl=String(ctx.hsl).slice(0,24);
    if(ctx.n!=null) e.n=+ctx.n;
    window.__trail.push(e);
    if(window.__trail.length>TRAIL_MAX) window.__trail=trailTrim(window.__trail);    
  }catch(e){}
}
var __trailSqT=null;
/* @trail @audit — records a search in the tap trail once the typing stops, only when two or more letters were typed */
function trailSearch(v){
  v=String(v||'').trim(); if(v.length<2) return;
  if(__trailSqT) clearTimeout(__trailSqT);
  __trailSqT=setTimeout(function(){ __trailSqT=null; trailAdd('search', v); }, 900);
}
/* @trail @audit — send the batched trail rows to the hub NOW */
function trailFlush(useBeacon){
  try{
    if(!SYNC.on||!SYNC.apiBase||posDormant()) return;
    var batch=window.__trail||[]; if(!batch.length) return;
    window.__trail=[];
    var body=JSON.stringify({rows:batch});
    if(useBeacon && navigator.sendBeacon){
      try{ navigator.sendBeacon(SYNC.apiBase+'/api/trail?k='+encodeURIComponent(hubKey()), new Blob([body],{type:'text/plain'})); }catch(e){}
      return;
    }
    fetch(SYNC.apiBase+'/api/trail',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey(),'x-dcpos-device':syncDev()},body:body}).catch(function(){});
  }catch(e){}
}
var TIMECLOCK_TYPES=['Clock in','Clock out','PAYROLL EDIT','PAYROLL SIGN-OFF'];
/* @trail @audit — pull the trail from the hub */
function trailLoad(){ if(!(typeof SYNC!=='undefined'&&SYNC.apiBase)){ toast('Hub not connected — the trail lives on the hub'); return; } toast('Loading failed / cancelled events…'); fetch(SYNC.apiBase+'/api/trail?limit=2000',{headers:{'x-dcpos-key':hubKey()}}).then(function(r){ return r.json(); }).then(function(j){ if(j&&j.ok){ window.__trailData=j.rows||[]; if(state.screen==='admin') go('admin',state.params); } else { toast('⚠ '+((j&&j.error)||'could not load the trail')); window.__trailData=window.__trailData||[]; } }).catch(function(){ toast('⚠ Could not reach the hub'); window.__trailData=window.__trailData||[]; }); }
/* @screen @admin @log — turn the trail layer on/off in the Activity log */
function actToggleTrail(on){ window.__actTrail=!!on; if(on && window.__trailData==null){ trailLoad(); return; } go('admin',state.params); }
/* @trail @audit */
function actMergeTrail(list){ var tr=window.__trailData; if(!tr||!tr.length) return list;
  tr=tr.filter(function(r){ return !(r && PATH_KINDS.indexOf(r.kind)>=0); });
  var fe=state.params.fe||'', fd1=state.params.fd1||'', fd2=state.params.fd2||'';
  var ms1=fd1?Date.parse(fd1):-Infinity, ms2=fd2?Date.parse(fd2):Infinity;
  var mapped=tr.filter(function(r){ var who=(r.kind==='pin'?(r.who||r.emp):r.emp)||''; if(fe && who!==fe && r.emp!==fe) return false; var t=r.ts||0; if(t<ms1||t>ms2) return false; return true; })
    .map(function(r){ return { ts:r.ts, emp:(r.kind==='pin'?(r.who||r.emp):r.emp)||'', ws:r.ws||'', store:r.store, type:trailTypeLabel(r.kind), detail:trailDetail(r), _trail:true }; });
  return list.concat(mapped).sort(function(a,b){ return (b.ts||0)-(a.ts||0); }); }
/* @trail — a short Action label for a trail kind */
function trailTypeLabel(k){ var m={'pin':'🔑 PIN entered','search':'🔎 Search','cust-view':'👤 Opened','customer':'👤 Opened','detail-open':'📝 Detail opened','detail-abandoned':'✖ Cancelled','order-created':'➕ Created','home-tile':'🏠 Home tap','view':'👁 Viewed','garment':'🏷 Tag scan','order':'📦 Order','stop-abandoned':'✖ Route cancel','receipt-deferred':'📴 Receipt held'}; return m[k]||('· '+(k||'')); }
/* @trail — the Details cell for a trail row */
function trailDetail(r){ var w=r.what||''; var x=''; if(r.who && r.who!==w) x+=' · '+r.who; if(r.order && w.indexOf(r.order)<0) x+=' · '+r.order; return w+x; }
/* @trail @admin @render — the Activity log's box to show the failed and cancelled events from the tap trail */
function trailBoxHTML(){
  return '<label style="display:flex;align-items:center;gap:8px;margin:2px 0 6px;font-size:14px;cursor:pointer"><input type="checkbox" '+(window.__actTrail?'checked':'')+' onchange="actToggleTrail(this.checked)" style="width:auto"> 👣 <b>Show failed &amp; cancelled events</b> <span class="muted" style="font-size:12px">— PINs entered, searches, opens, and backed-out actions</span></label>';
}
/* @timeclock @report @render — the Activity log's Time-clock report button */
function timeclockBtnHTML(ft){
  return '<div class="row" style="margin:2px 0"><button class="'+(ft?'back':(state.params.fcat==='timeclock'?'btn green':'btn'))+'" onclick="actGo({fcat:\''+(state.params.fcat==='timeclock'?'':'timeclock')+'\',ft:\'\'})">🕐 Time-clock report'+(state.params.fcat==='timeclock'?' ✓':'')+'</button> <span class="muted" style="align-self:center;font-size:12px">clock in/out · payroll edits · employee sign-offs</span></div>';
}
  return { custListLabel: custListLabel, TRAIL_MAX: TRAIL_MAX, PATH_KINDS: PATH_KINDS, BOX_WORDS: BOX_WORDS, trailTrim: trailTrim, TRAIL_FLUSH_MS: TRAIL_FLUSH_MS, TIMECLOCK_TYPES: TIMECLOCK_TYPES, trailAdd: trailAdd, trailSearch: trailSearch, trailFlush: trailFlush, trailLoad: trailLoad, actToggleTrail: actToggleTrail, actMergeTrail: actMergeTrail, trailTypeLabel: trailTypeLabel, trailDetail: trailDetail, trailBoxHTML: trailBoxHTML, timeclockBtnHTML: timeclockBtnHTML };
}
const SHOP = require('./shop');
/* @trail @hub @port */
function kitFor(ctx) {
  const c0 = ctx || {}, tok = function () { return c0.token ? c0.token() : ''; };
  const post = function (body) { return c0.fetch ? c0.fetch('/v2/trail', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: tok() }, body)) }) : Promise.reject(new Error('no hub')); };
  const params = function () { const f = (c0.filters ? c0.filters() : null) || {}; return { tab: 'activity', fe: f.fe || '', fd1: f.fd1 ? f.fd1 + 'T00:00' : '', fd2: f.fd2 ? f.fd2 + 'T23:59:59.999' : '', fcat: f.fcat || '', ft: f.ft || '' }; };
  function FakeBlob(parts) { try { this.__rows = JSON.parse(String(parts && parts[0])).rows; } catch (e) { this.__rows = null; } }
  return kit({ window: c0.window, hubKey: function () { return 'v2'; }, posDormant: function () { return !!(c0.dormant && c0.dormant()); },
    SYNC: { get on() { return !!(c0.online && c0.online()); }, apiBase: 'v2' },
    state: { get store() { return c0.store ? c0.store() : ''; }, get screen() { return c0.screen ? c0.screen() : ''; }, get params() { return params(); } },
    empName: c0.empName, wsName: c0.wsName, toast: c0.toast, go: c0.go, setTimeout: c0.setTimeout, clearTimeout: c0.clearTimeout, Blob: FakeBlob,
    navigator: { sendBeacon: function (u, blob) { const rows = blob && blob.__rows; if (!rows || !c0.sendBeacon) return false; return c0.sendBeacon('/v2/trail', JSON.stringify({ token: tok(), op: 'add', rows: rows })); } },
    fetch: function (u, o) {
      const url = String(u || ''), m = /\/api\/trail\?limit=(\d+)/.exec(url);
      if (m) return post({ op: 'read', limit: Number(m[1]) });
      if (/\/api\/trail$/.test(url) && o && o.method === 'POST') { let rows = []; try { rows = JSON.parse(o.body).rows || []; } catch (e) {} return post({ op: 'add', rows: rows }); }
      return Promise.reject(new Error('not a hub path'));
    } });
}
module.exports = { kit: kit, kitFor: kitFor, TIMECLOCK_TYPES: kit({}).TIMECLOCK_TYPES, PATH_KINDS: kit({}).PATH_KINDS, BOX_WORDS: kit({}).BOX_WORDS };
