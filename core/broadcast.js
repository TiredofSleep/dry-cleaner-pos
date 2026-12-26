'use strict';
function kit(env) {
  var DB = env.DB, S = env.S, window = env.window || {}, document = env.document || { getElementById: function () { return null; } }, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, toast = env.toast || function () {}, smsCanText = env.smsCanText, smsToNum = env.smsToNum, SYNC = env.SYNC || { apiBase: '' }, hubKey = function () { return ''; }, fetch = env.fetch, empName = env.empName || function () { return ''; }, hlcNow = function () { return 0; }, saveDB = env.saveDB || function () {}, logEvent = env.logEvent || function () {}, state = env.state || { screen: '' }, go = env.go || function () {}, custListLabel = env.custListLabel, fmtPhone = env.fmtPhone, normCustPhones = function (c) { return (c && c.phones) || []; }, cust = env.cust, askText = env.askText, smsSend = env.smsSend, customerCard = env.customerCard || function () {}, custName = env.custName || env.custListLabel;
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @route @customer — is this a route customer */
function custIsRoute(c){ return !!(c && c.route && String(c.route).trim()); }
/* @sms @customer — the group text's filters */
function bcState(){ return window.__bc || (window.__bc={store:'both',current:false,routeOnly:false}); }
/* @sms @input — keep the message typed so far, so a redraw of the panel does not lose it */
function bcCapture(){ var t=document.getElementById('bcMsg'); if(t) window.__bcMsg=t.value; }
/* @sms @customer — change one of the group text's filters and redraw the panel */
function bcSet(k,v){ bcCapture(); bcState()[k]=v; bcRefresh(); }
/* @sms @render — redraw the group-text panel, keeping the cursor at the end of the message */
function bcRefresh(){ var p=document.getElementById('bcPanel'); if(p){ p.innerHTML=bcPanelInner(); var t=document.getElementById('bcMsg'); if(t){ try{ t.focus(); t.setSelectionRange(t.value.length,t.value.length); }catch(e){} } } }
/* @sms @customer — each customer's newest drop-off time, for the 'active in the last 30 days' filter */
function bcLastActivity(){ var m={}; (DB.orders||[]).forEach(function(o){ if(!o.customerId) return; var t=o.createdAt||0; if(t>(m[o.customerId]||0)) m[o.customerId]=t; }); return m; }
/* @sms @customer — who the group text reaches */
function bcAudience(){ var s=bcState(); var la=bcLastActivity(); var cut=Date.now()-30*864e5; var out=[];
  (DB.customers||[]).forEach(function(c){
    if(s.store!=='both' && Number(c.mainStore)!==Number(s.store)) return;
    if(s.routeOnly && !custIsRoute(c)) return;
    if(s.current && (la[c.id]||0)<cut) return;
    if(!smsCanText(c)) return;
    out.push(c);
  });
  return out; }
/* @sms @customer — the group text's audience said in words */
function bcAudLabel(){ var s=bcState(); var parts=[s.store==='both'?(STORES.allWord?STORES.allWord+' stores':'Every customer'):STORES.name(STORES.counterOf(s.store))]; if(s.routeOnly) parts.push('route customers only'); if(s.current) parts.push('active in last 30 days'); return parts.join(' · '); }
/* @sms @render — one store chip among the group text's filters */
function bcChip(val,label){ var s=bcState(); var on=String(s.store)===String(val); return '<button class="back" style="'+(on?'background:#11314f;color:#fff;border-color:#11314f;':'')+'" onclick="bcSet(\'store\',\''+val+'\')">'+label+'</button>'; }
/* @sms @render — the Send a group text panel */
function bcPanelInner(){ var s=bcState(); var aud=bcAudience();
  return '<div style="font-weight:700;margin-bottom:2px">📣 Send a group text</div>'+
    '<p class="help" style="margin:2px 0 8px">Text a whole group at once — holiday hours, weather closings, a promo. Only reaches numbers set to receive texts; landlines &amp; opted-out numbers are skipped automatically.</p>'+
    '<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:8px">'+(STORES.allWord?bcChip('both','🏢 '+STORES.allWord):'')+(STORES.allWord?STORES.counterIds:[]).map(function(id){ return bcChip(String(id),STORES.name(id)); }).join('')+'</div>'+
    '<div class="row" style="gap:16px;flex-wrap:wrap;margin-bottom:8px">'+
      '<label style="display:flex;gap:6px;align-items:center;cursor:pointer;font-weight:600"><input type="checkbox" '+(s.routeOnly?'checked':'')+' onclick="bcSet(\'routeOnly\',this.checked)"> 🚚 Route customers only</label>'+
      '<label style="display:flex;gap:6px;align-items:center;cursor:pointer;font-weight:600"><input type="checkbox" '+(s.current?'checked':'')+' onclick="bcSet(\'current\',this.checked)"> 🗓 Active in the last 30 days</label>'+
    '</div>'+
    '<textarea id="bcMsg" rows="3" placeholder="Your message… e.g. '+(STORES.allWord?STORES.allWord+' '+SHOP.NAME+' stores':SHOP.NAME)+' will be closed Thursday for the holiday. Happy Thanksgiving!" style="width:100%;box-sizing:border-box;font-size:15px;padding:10px;border:1px solid #cfd8e3;border-radius:8px">'+esc(window.__bcMsg||'')+'</textarea>'+
    '<div class="row" style="justify-content:space-between;align-items:center;margin-top:8px"><span class="muted">👥 <b>'+aud.length+'</b> will get this · '+esc(bcAudLabel())+'</span><button class="btn green" onclick="bcReview()">📣 Review &amp; send…</button></div>'+
    (S().lastBroadcast?('<div class="muted" style="margin-top:8px;border-top:1px solid #e2e9f1;padding-top:6px">Last group text: '+esc(bcLastLine())+'</div>'):''); }
/* @sms @log — the last group text in one line */
function bcLastLine(){ var b=S().lastBroadcast; if(!b) return ''; return (b.sent||0)+'/'+(b.total||0)+' sent · '+esc(b.aud||'')+' · '+new Date(b.ts).toLocaleString()+(b.by?' · by '+esc(b.by):''); }
/* @sms @customer */
function bcReview(){ bcCapture(); var msg=(window.__bcMsg||'').trim(); if(msg.length<3){ toast('Type a message first'); return; }
  var aud=bcAudience(); var nums=aud.map(smsToNum).filter(Boolean); var seen={}; nums=nums.filter(function(n){ var k=n.replace(/\D/g,'').slice(-10); if(!k||seen[k]) return false; seen[k]=1; return true; });
  if(!nums.length){ toast('No textable customers match those filters'); return; }
  var body=SHOP.NAME+': '+msg+'\n\nReply STOP to opt out.';
  window.__bcNums=nums; window.__bcBody=body;
  modal('<h2 style="margin:.1em 0">📣 Send to '+nums.length+' customer'+(nums.length>1?'s':'')+'?</h2><p class="muted" style="margin:0 0 8px">'+esc(bcAudLabel())+'</p>'+
    '<div class="receipt" style="white-space:pre-wrap;max-height:200px;overflow:auto">'+esc(body)+'</div>'+
    '<p class="help">Landlines &amp; opted-out numbers are skipped by the hub. Standard carrier rates apply per text. This can\'t be undone once sent.</p>'+
    '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="bcDoSend()">📣 Send now</button></div>'); }
/* @sms @switch — send the group text through the hub, then record and log what the hub says it sent */
function bcDoSend(){ var nums=window.__bcNums||[], body=window.__bcBody||''; if(!nums.length){ closeModal(); return; } closeModal();
  if(!(typeof SYNC!=='undefined'&&SYNC.apiBase)){ toast('Connect to the hub first'); return; }
  toast('📣 Sending to '+nums.length+'…');
  fetch(SYNC.apiBase+'/api/sms/broadcast',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey()},body:JSON.stringify({numbers:nums,body:body})})
    .then(function(r){ return r.json(); }).then(function(j){
      if(!j||!j.ok){ toast('⚠ '+((j&&j.error)||'Group text failed')); return; }
      var s=S(); s.lastBroadcast={ts:Date.now(),by:empName()||'-',sent:(j.sent||0)+(j.queued||0),total:(j.total||nums.length),skipped:(j.skipped||0),text:(window.__bcMsg||'').trim(),aud:bcAudLabel()}; s._t=hlcNow(); saveDB();
      logEvent('Group text', (j.sent||0)+'/'+nums.length+' sent'+(j.queued?(' · '+j.queued+' held for morning'):'')+' · '+bcAudLabel());
      toast('✅ Group text: '+(j.sent||0)+' sent'+(j.queued?(' · '+j.queued+' held for morning'):'')+(j.skipped?(' · '+j.skipped+' skipped'):''));
      window.__bcMsg=''; if(state.screen==='messages') go('messages');
    }).catch(function(){ toast('⚠ Could not reach the hub'); }); }
/* @sms @customer @render — the Text a customer panel */
function msgTextCustomerHtml(){ return '<div class="panel"><div style="font-weight:700;margin-bottom:6px">🔎 Text a customer</div>'+
  '<input id="msgCustQ" placeholder="Search a name or phone number…" value="'+esc(window.__msgSearchQ||'')+'" oninput="msgCustSearch(this.value)" autocomplete="off" style="font-size:16px">'+
  '<div id="msgSearchResults" style="margin-top:6px">'+msgSearchResultsHtml(window.__msgSearchQ||'')+'</div></div>'; }
/* @sms @customer @render — redraw the matches as the name or number is typed */
function msgCustSearch(q){ window.__msgSearchQ=q; var box=document.getElementById('msgSearchResults'); if(box) box.innerHTML=msgSearchResultsHtml(q); }
/* @sms @customer @render — the match list */
function msgSearchResultsHtml(q){ q=String(q||'').trim(); if(q.length<2) return '<p class="muted" style="margin:0">Type a name or phone number to find a customer, then send them a text.</p>';
  var ql=q.toLowerCase(), digits=q.replace(/\D/g,'');
  var matches=(DB.customers||[]).filter(function(c){
    var name=((c.first||'')+' '+(c.last||'')+' '+(c.business||'')).toLowerCase();
    if(name.indexOf(ql)>=0) return true;
    if(digits.length>=3){ if(String(c.phone||'').replace(/\D/g,'').indexOf(digits)>=0) return true;
      return (normCustPhones(c)||[]).some(function(p){ return String(p.number||'').replace(/\D/g,'').indexOf(digits)>=0; }); }
    return false;
  }).slice(0,8);
  if(!matches.length) return '<p class="muted" style="margin:0">No customer matches “'+esc(q)+'”.</p>';
  var h=''; matches.forEach(function(c){ var to=smsToNum(c), canTx=(typeof smsCanText==='function')?smsCanText(c):!!to;
    h+='<div class="list-item"><div style="flex:1;cursor:pointer" onclick="customerCard(\''+c.id+'\')"><b>'+esc(custListLabel(c))+'</b> <span class="muted" style="font-size:12px">'+fmtPhone(c.phone||'')+'</span></div>'+
      '<div style="white-space:nowrap">'+((to&&canTx)?'<button class="btn green" onclick="custTextCompose(\''+c.id+'\')">📲 Text ▶</button>':'<span class="muted" style="font-size:12px">no textable number</span>')+'</div></div>'; });
  return h; }
/* @sms @customer — compose and send a free-form text to one customer, through the reply funnel */
function custTextCompose(cid){ var c=cust(cid); if(!c) return; var to=smsToNum(c);
  if(!to){ toast('No mobile number for this customer'); return; }
  askText({title:'📲 Text '+custName(c), label:'Message', placeholder:'Type your message…', required:true, ok:'Send text'}, function(body){
    body=String(body||'').trim(); if(!body) return;
    smsSend(to, SHOP.NAME+': '+body, 'manual', cid, false);
  }); }
  return { bcState: bcState, bcSet: bcSet, bcRefresh: bcRefresh, bcAudience: bcAudience, bcAudLabel: bcAudLabel, bcPanelInner: bcPanelInner, bcReview: bcReview, bcDoSend: bcDoSend, msgTextCustomerHtml: msgTextCustomerHtml, msgCustSearch: msgCustSearch, custTextCompose: custTextCompose };
}
const SHOP = require('./shop');
const STORES = require('./stores');
const textsM = require('./texts'), textLogM = require('../aggregates/texts');
/* @sms @customer @port */
function kitFor(v, ctx) {
  const c0 = ctx || {}, tk = textsM.kitFor(v.pricebook, v.orders, v.customers, v.money);
  const lb = v.lastBroadcast || null;
  const settings = { lastBroadcast: lb ? { ts: lb.ts, by: lb.by, sent: (lb.sent || 0) + (lb.queued || 0), total: lb.total, skipped: lb.skipped, text: lb.text, aud: lb.aud } : null };
  let snap = JSON.stringify(settings.lastBroadcast), lastJ = null;
  const saveDB = function () { const now = JSON.stringify(settings.lastBroadcast); if (now === snap || !settings.lastBroadcast) return; snap = now; const b = settings.lastBroadcast, j = lastJ || {};
    if (c0.onSave) c0.onSave([{ type: 'text.broadcast', key: 'b' + b.ts, payload: { by: String(b.by || '-').slice(0, 80), text: String(b.text || '').slice(0, 1000) || '-', aud: String(b.aud || '').slice(0, 200), total: j.total | 0, sent: j.sent | 0, skipped: j.skipped | 0, queued: j.queued | 0 } }]); };
  const fetchV2 = function (url, init) {
    if (!/\/api\/sms\/broadcast$/.test(String(url))) return Promise.reject(new Error('not a hub path'));
    let p = {}; try { p = JSON.parse((init && init.body) || '{}'); } catch (e) {}
    return Promise.resolve(c0.post ? c0.post('/v2/sms/broadcast', { numbers: p.numbers || [], body: p.body || '' }) : { ok: false, error: 'no hub' })
      .then(function (j) { lastJ = j; return { json: function () { return Promise.resolve(j); } }; });
  };
  const k = kit({ DB: { orders: (v.orders || []).map(function (o) { const x = tk.v1Order(o); x.createdAt = o.receivedAt || 0; return x; }), customers: (v.customers || []).filter(function (c) { return !c.retired && tk.custById[c.id]; }).map(function (c) { const x = Object.assign({}, tk.custById[c.id]); x.mainStore = Number(c.store) || 1; return x; }) }, S: function () { return settings; },
    window: c0.window, document: c0.document, modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, smsCanText: tk.smsCanText, smsToNum: tk.smsToNum,
    SYNC: { apiBase: 'v2' }, fetch: fetchV2, empName: c0.empName, saveDB: saveDB, state: { screen: 'messages' }, go: c0.go,
    custListLabel: c0.custListLabel || function (c) { return ((c.first || '') + ' ' + (c.last || '')).trim() || c.business || ''; }, fmtPhone: c0.fmtPhone || function (p) { return p; },
    cust: function (id) { return tk.custById[id] || null; }, askText: c0.askText, customerCard: c0.customerCard, custName: c0.custListLabel || function (c) { return ((c.first || '') + ' ' + (c.last || '')).trim() || c.business || ''; },
    smsSend: function (to, body, kind, cid) { if (c0.smsSend) c0.smsSend(to, body, kind, cid); } });
  k.settings = settings; return k;
}
/* @sms @fold — the last group text, from the texts record */
function lastOf(events) { return textLogM.fold(events).lastBroadcast; }
module.exports = { kit: kit, kitFor: kitFor, lastOf: lastOf };
