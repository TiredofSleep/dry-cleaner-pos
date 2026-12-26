'use strict';
function kit(env) {
  var DB = env.DB, state = env.state || { params: {} }, cust = env.cust || function () { return null; }, custName = env.custName || function (c) { return c ? ((c.first || '') + ' ' + (c.last || '')).trim() : ''; }, smsToNum = env.smsToNum || function () { return ''; }, normCustPhones = function (c) { return (c && c.phones) || []; }, smsSend = env.smsSend || function () {}, toast = env.toast || function () {}, window = env.window || {}, document = env.document || { getElementById: function () { return null; } }, SYNC = env.SYNC || { apiBase: '' }, hubKey = function () { return 'v2'; }, fetch = env.fetch, backBar = env.backBar || function (t) { return '<h2>' + t + '</h2>'; }, routeNewInfoBar = function () { return ''; }, go = env.go || function () {};
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @customer — the same name sorted for a list—and the reason a business is no longer printed as a bare comma */
function custListLabel(c){ if(!c) return ''; if(c.isBusiness&&(c.business||'').trim()){ var nm=((c.first||'')+' '+(c.last||'')).trim(); return c.business.trim()+(nm?' — '+nm:''); } return (c.last||'')+', '+(c.first||''); }
/* @customer — every number on a customer's record as its last ten digits, once each, to match their texts */
function custMsgNums(c){ if(!c) return []; return (normCustPhones(c)||[]).map(function(p){ return String(p.number||'').replace(/\D/g,'').slice(-10); }).filter(Boolean)
  .concat(String(c.phone||'').replace(/\D/g,'').slice(-10)||[]).filter(function(v,i,a){ return v && a.indexOf(v)===i; }); }
/* @customer — find a customer by the last 10 digits of ANY of their numbers - a number can live on several records, so identity judgements must check them all */
function custByPhone10(ph){ ph=String(ph||'').replace(/\D/g,'').slice(-10); if(!ph) return null;
  return DB.customers.find(function(c){ if(String(c.phone||'').replace(/\D/g,'').slice(-10)===ph) return true; return (normCustPhones(c)||[]).some(function(p){ return String(p.number||'').replace(/\D/g,'').slice(-10)===ph; }); })||null; }
/* @sms — switches the message log between the recent texts and the full history, and reloads it */
function mlToggleFull(){ window.__mlAll_full=!window.__mlAll_full; window.__mlAll=null; go('msglog',state.params||{}); }
/* @sms @customer @render — every text sent and received, or one customer's thread with a box to text them */
function renderMsgLog(){
  var cid=(state.params||{}).cid; var c=cid?cust(cid):null;
  window.__mlCid=c?cid:null;
  var h=backBar(c?('💬 Messages · '+esc(custName(c))):'💬 Message log');
  h+=routeNewInfoBar();
  if(c){
    var num=smsToNum(c);
    h+='<div class="panel"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">'+
       '<div><b style="font-size:16px">'+esc(custName(c))+'</b> <span class="muted">'+fmtPhone(c.phone)+'</span></div>'+
       '<div><button class="back" onclick="customerCard(\''+cid+'\')">👤 Customer</button> <button class="back" onclick="go(\'msglog\')">💬 All messages</button></div></div>';
    if(num) h+='<div class="row" style="gap:6px;margin-top:8px"><input id="mlSend" placeholder="Type a message to '+esc((c.first||'them'))+'…" autocomplete="off" style="flex:1;min-width:160px" onkeydown="if(event.key===\'Enter\')mlSendNow()"><button class="btn green" onclick="mlSendNow()">📲 Send</button></div>';
    else h+='<p class="help" style="margin:8px 0 0;color:#b5302a">⚠ No number on this customer can receive texts'+(c.noText?' (texting is switched off for them)':'')+'.</p>';
    h+='</div>';
  } else {
    h+='<div class="panel"><input id="mlq" placeholder="🔎 search number, text, or type…" oninput="mlFilter(this.value)" autofocus>'+
      '<div class="row between" style="margin-top:6px;align-items:center;gap:8px"><p class="help" style="margin:0">'+
      (window.__mlAll_full
        ? '📜 <b>Permanent record</b> — the append-only archive, never trimmed.'
        : 'Every text sent &amp; received (newest first), from all devices. This is the live window — the newest few thousand.')+
      '</p><button class="back" onclick="mlToggleFull()">'+(window.__mlAll_full?'↩ back to recent':'📜 full history')+'</button></div></div>';
  }
  h+='<div id="mlList" class="panel">Loading…</div>';
  setTimeout(function(){ loadMsgLog(); }, 30); return h; }
/* @sms — texts the customer whose thread is open, to a number that can take texts, then reloads the log */
function mlSendNow(){ var cid=window.__mlCid; var c=cid?cust(cid):null; if(!c) return;
  var box=document.getElementById('mlSend'); var txt=(box?box.value:'').trim();
  if(txt.length<1){ toast('Type a message first'); return; }
  var to=smsToNum(c); if(!to){ toast('No number on this customer can receive texts'); return; }
  if(box) box.value='';
  smsSend(to, SHOP.NAME+': '+txt, 'manual', cid, false);
  setTimeout(function(){ loadMsgLog(); }, 1200); }
/* @sms @hub — fetches the message log from the hub */
function loadMsgLog(){ var box=document.getElementById('mlList'); if(!box) return;
  if(!(typeof SYNC!=='undefined'&&SYNC.apiBase&&hubKey())){ box.innerHTML='<p class="muted">Open the app from the hub to view the message log.</p>'; return; }
  fetch(SYNC.apiBase+'/api/sms/log'+(window.__mlAll_full?'?all=1&limit=2000':''),{headers:{'x-dcpos-key':hubKey()}}).then(function(r){ return r.json(); }).then(function(j){ if(j&&j.ok===false){ box.innerHTML='<p class="muted">⚠ '+esc(j.error||'hub error')+'</p>'; return; } window.__mlAll=(j&&j.messages)||[]; window.__mlMeta={sent:(j&&j.sent)||0,received:(j&&j.received)||0}; mlRender(); }).catch(function(){ box.innerHTML='<p class="muted">Couldn\'t load the log (hub unreachable).</p>'; }); }
/* @sms — narrows the message log to what was typed in its search box */
function mlFilter(v){ window.__mlQ=(v||'').toLowerCase().trim(); mlRender(); }
/* @sms — draws the message log */
function mlRender(){ var box=document.getElementById('mlList'); if(!box) return; var q=window.__mlQ||''; var list=(window.__mlAll||[]);
  var cid=window.__mlCid, c=cid?cust(cid):null, head;
  if(c){ var nums=custMsgNums(c);
    list=list.filter(function(m){ return nums.indexOf(String(m.num||'').replace(/\D/g,'').slice(-10))>=0; });
    var sN=list.filter(function(m){return m.dir==='out';}).length, rN=list.length-sN;
    head='<div style="font-weight:700;margin-bottom:6px">💬 '+esc(custName(c))+' — '+sN+' sent · '+rN+' received</div>';
    if(!list.length){ box.innerHTML=head+'<p class="muted">No messages with this customer yet.</p>'; return; }
  } else {
    if(q) list=list.filter(function(m){
      var _c=custByPhone10(String(m.num||'').replace(/\D/g,'').slice(-10));
      var hay=((m.num||'')+' '+(m.body||'')+' '+(m.kind||'')+' '+(_c?(custName(_c)+' '+custListLabel(_c)+' '+(_c.business||'')):'')).toLowerCase();
      return hay.indexOf(q)>=0; });
    var meta=window.__mlMeta||{}; head='<div style="font-weight:700;margin-bottom:6px">💬 Message log — '+(meta.sent||0)+' sent · '+(meta.received||0)+' received</div>';
    if(!list.length){ box.innerHTML=head+'<p class="muted">No messages'+(q?' match that':' yet')+'.</p>'; return; }
  }
  box.innerHTML=head+list.slice(0,400).map(function(x){ var c=(x.custId?cust(x.custId):null)||((typeof custByPhone10==='function')?custByPhone10(x.num):null); var who=c?custListLabel(c):fmtPhone(x.num||''); var out=(x.dir==='out'); var badStatus=(x.status&&['sent','new','delivered'].indexOf(x.status)<0);
    return '<div class="list-item" style="align-items:flex-start"><div style="flex:1;min-width:0"><div style="font-weight:600">'+(out?'➡ to ':'⬅ from ')+esc(who)+' <span class="muted" style="font-weight:400;font-size:11px">'+new Date(x.ts).toLocaleString()+'</span>'+(x.kind?' <span class="pill rack" style="font-size:10px">'+esc(x.kind)+'</span>':'')+(badStatus?' <span class="pill" style="background:#e8a13a;color:#fff;font-size:10px">'+esc(x.status)+'</span>':'')+'</div><div style="font-size:13px;color:#333;white-space:pre-wrap">'+esc(x.body||'')+'</div></div></div>'; }).join('')+(list.length>400?'<p class="help">Showing the newest 400 of '+list.length+' matches.</p>':''); }
  return { renderMsgLog: renderMsgLog, mlSendNow: mlSendNow, mlFilter: mlFilter, mlToggleFull: mlToggleFull, loadMsgLog: loadMsgLog };
}
const SHOP = require('./shop');
const textsM = require('./texts'), textLogM = require('../aggregates/texts'), inboxM = require('../aggregates/inbox');
/* @sms @fold — a text the hub held, read with how its hold ended */
function heldOutcome(t, rel, pos) { const r = t.heldId ? rel.get(t.heldId) : null; if (!r) return t.status;
  if (r.status === 'withdrawn') return 'not sent — picked up or off the rack first';
  if (r.status !== 'replaced') return r.status;
  return pos && r.by && pos[r.by] != null && pos[t.heldId] != null && pos[r.by] < pos[t.heldId] ? 'replaced by a fuller ready text' : 'replaced by a newer ready text'; }
/* @sms @fold — every text sent, held by the switch or failed, and every text that came in, newest first */
function logOf(events, all) {
  const tf = textLogM.fold(events), rel = tf.released || new Map(), pos = Object.create(null); (tf.holds || []).forEach(function (h, i) { pos[h.heldId] = i; });
  const out = tf.list.filter(function (t) { return t.to; }).map(function (t) { const m = { dir: 'out', num: String(t.to).replace(/\D/g, '').slice(-10), body: t.body || '', kind: t.kind || '', status: t.status === 'sent' ? 'sent' : heldOutcome(t, rel, pos), ts: t.at }; if (t.custId) m.custId = t.custId; return m; });
  const inn = inboxM.fold(events).messages.filter(function (m) { return !m.internal; }).map(function (m) { return { dir: 'in', num: String(m.from || '').replace(/\D/g, '').slice(-10), body: m.body || '', status: m.status, ts: m.ts || 0 }; });
  const every = out.concat(inn).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
  return { ok: true, messages: every.slice(0, all ? 2000 : 800), archive: !!all, exists: true, sent: out.length, received: inn.length };
}
/* @sms @customer @port */
function kitFor(v, ctx) {
  const c0 = ctx || {}, tk = textsM.kitFor(v.pricebook, v.orders, v.customers, v.money);
  const cs = (v.customers || []).filter(function (c) { return !c.retired && tk.custById[c.id]; }).map(function (c) { return tk.custById[c.id]; });
  const fetchV2 = function (url) { if (!/\/api\/sms\/log/.test(String(url))) return Promise.reject(new Error('not a hub path')); return Promise.resolve({ json: function () { return Promise.resolve(logOf(c0.events ? c0.events() : [], /[?&]all=1/.test(String(url)))); } }); };
  return kit({ DB: { customers: cs }, state: { params: { cid: c0.cid || null } }, cust: function (id) { return cs.filter(function (c) { return c.id === id; })[0] || null; }, custName: c0.custName, smsToNum: tk.smsToNum,
    smsSend: c0.smsSend, toast: c0.toast, window: c0.window, document: c0.document, SYNC: { apiBase: 'v2' }, fetch: fetchV2, backBar: c0.backBar, go: c0.go });
}
module.exports = { kit: kit, kitFor: kitFor, logOf: logOf };
