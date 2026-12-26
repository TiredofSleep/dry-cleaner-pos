'use strict';
/* @settings @sms @port */
function kit(env) {
  var S = env.S, val = env.val || function () { return ''; }, document = env.document || { getElementById: function () { return null; } }, can = env.can || function () { return false; }, denyMsg = env.denyMsg || function () {}, askText = env.askText || function () {}, toast = env.toast || function () {}, logEvent = env.logEvent || function () {}, saveDB = env.saveDB || function () {}, hlcNow = function () { return Date.now(); }, go = env.go || function () {}, smsSend = env.smsSend || function () { return Promise.resolve({ ok: false, error: 'no sender' }); }, payProviderLabel = env.payProviderLabel || function () { return ''; }, SMS_AUTONAG_OFF = false;
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @sms — the texting switches */
function smsCfg(){ var s=S(); if(!s.sms){ s.sms={enabled:true,dropoff:true,ready:true,reminders:true,late:true}; }
  if(SMS_AUTONAG_OFF){ return { enabled:s.sms.enabled, dropoff:s.sms.dropoff, ready:s.sms.ready, reminders:!!s.sms.reminders, late:false, autoNagOff:true }; }
  return s.sms; }
/* @money @card — the processor’s configuration */
function payCfg(){ var s=S(); if(!s.payment){ s.payment={provider:'manual',sandbox:true,surcharge:{enabled:false,pct:3,label:'Card fee'},stripe:{pk:''},helcim:{token:''},cardpointe:{site:'',mid:'',env:'uat'}}; } if(!s.payment.surcharge){ s.payment.surcharge={enabled:false,pct:3,label:'Card fee'}; } if(!s.payment.cardpointe){ s.payment.cardpointe={site:'',mid:'',env:'uat'}; } if(!s.payment.square){ s.payment.square={appId:'',locationId:'',env:'sandbox'}; } return s.payment; }
/* @sms @render — Admin's texting panel */
function smsSettingsHTML(){ var sm=smsCfg();
  var h='<h3 style="margin-top:18px">📲 Text messaging (SMS via Twilio)</h3>';
  h+='<p class="help">Texts send through the plant hub. Your Twilio <b>Account SID + Auth Token + From number stay on the hub</b> (env <code>DCPOS_V2_TWILIO_SID</code> / <code>DCPOS_V2_TWILIO_TOKEN</code> / <code>DCPOS_V2_TWILIO_FROM</code>), never here. Until those are set, texts <b>simulate</b> (shown + logged).</p>';
  h+='<label style="display:block;font-weight:600"><input type="checkbox" id="sms_en" style="width:auto" '+(sm.enabled?'checked':'')+'> Texting ON (master switch)</label>';
  h+='<div style="margin-left:18px;margin-top:4px">'+
    '<label style="display:block"><input type="checkbox" id="sms_drop" style="width:auto" '+(sm.dropoff?'checked':'')+'> Drop-off receipt — pieces + ready date</label>'+
    '<label style="display:block"><input type="checkbox" id="sms_ready" style="width:auto" '+(sm.ready?'checked':'')+'> Order ready — combined total for all their ready orders</label>'+
    '<label style="display:block"><input type="checkbox" id="sms_rem" style="width:auto" '+(sm.reminders?'checked':'')+'> Uncollected-order reminders</label></div>';
  h+='<div class="row" style="align-items:center;gap:8px;margin-top:6px"><button class="btn green" onclick="saveSmsSettings()">Save texting</button><button class="btn" onclick="smsTest()">✉ Send test text</button><span id="smsstat" class="muted"></span></div>';
  return h;
}
/* @sms @settings — saves the texting switches */
function saveSmsSettings(){ if(!can('settings')){ denyMsg(); return; } var sm=smsCfg();
  sm.enabled=!!(document.getElementById('sms_en')||{}).checked; sm.dropoff=!!(document.getElementById('sms_drop')||{}).checked; sm.ready=!!(document.getElementById('sms_ready')||{}).checked; sm.reminders=!!(document.getElementById('sms_rem')||{}).checked; S()._t=hlcNow();
  logEvent('SMS settings','texting '+(sm.enabled?'ON':'off')+' · drop '+sm.dropoff+' · ready '+sm.ready+' · reminders '+sm.reminders); saveDB(); toast('📲 Texting settings saved'); go('admin',{tab:'settings'}); }
/* @sms — asks for a number to send a test text to */
function smsTest(){ if(!can('settings')){ denyMsg(); return; } askText({title:'📲 Test text', label:'Phone number', numeric:true, required:true, ok:'Send'}, function(_to){ var to=(_to||'').replace(/\D/g,''); if(!to){ toast('Enter a number'); return; } smsTestGo(to); }); }
/* @sms — send the test, once a number has been given */
function smsTestGo(to){
  var el=document.getElementById('smsstat'); if(el) el.textContent='sending…';
  smsSend(to,SHOP.NAME+': test — your texting is wired up. 👍','test','').then(function(j){ if(el) el.textContent=(j&&j.ok)?'✓ sent live':(j&&j.simulated?'simulated (add Twilio keys on the hub to go live)':'⚠ '+((j&&j.error)||'error')+' — see activity log'); }); }
/* @card @money @settings @render — the card fee panel */
function cardFeeHTML(){
  var pc=payCfg(); var sc=pc.surcharge||{}; var h=''; h+='<label style="display:inline-flex;align-items:center;gap:6px;font-weight:600;margin-top:10px"><input type="checkbox" id="set_scon" style="width:auto" '+(sc.enabled?'checked':'')+'> Pass the card fee to customers (surcharge)</label>';
  h+='<div class="grid2"><div><label>Surcharge % <span class="muted">(max 3%)</span></label><input id="set_scpct" type="number" step="0.1" min="0" max="3" value="'+(sc.pct!=null?sc.pct:3)+'"></div><div><label>Fee label on receipt</label><input id="set_sclabel" value="'+esc(sc.label||'Card fee')+'"></div></div>';
  h+='<p class="help">⚠ Surcharging is regulated: credit cards only (never debit), capped at 3%, requires posted signage &amp; 30-day notice to your processor, and is restricted in a few states. Confirm '+SHOP.STATE_NAME+' rules before turning it on — a cash-discount program is an alternative.</p>';
  h+='<div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn green" onclick="saveCardSettings()">Save card settings</button></div>'; return h;
}
/* @card @money @settings — saves the card settings and the card fee */
function saveCardSettings(){ if(!can('settings')){ denyMsg(); return; } var pc=payCfg(); var prev=pc.provider+'/'+(pc.sandbox?'sandbox':'live'); pc.provider=val('set_payprov')||'manual'; pc.sandbox=(val('set_paysandbox')==='1'); pc.surcharge=pc.surcharge||{}; var on=document.getElementById('set_scon'); pc.surcharge.enabled=!!(on&&on.checked); pc.surcharge.pct=Math.min(3,Math.max(0,Number(val('set_scpct'))||0)); pc.surcharge.label=(val('set_sclabel')||'Card fee').trim()||'Card fee';
  pc.cardpointe=pc.cardpointe||{}; pc.cardpointe.site=(val('set_cpsite')||'').trim(); pc.cardpointe.mid=(val('set_cpmid')||'').trim(); pc.cardpointe.env=val('set_cpenv')||'uat';
  pc.square=pc.square||{}; pc.square.appId=(val('set_sqapp')||'').trim(); pc.square.locationId=(val('set_sqloc')||'').trim(); pc.square.env=val('set_sqenv')||'sandbox';
  if(pc.provider!=='manual'&&pc.provider!=='sim'&&!pc.sandbox) toast('🟢 '+payProviderLabel()+' set LIVE — make sure the secret key is on the hub');
  logEvent('Card settings', prev+' → '+pc.provider+'/'+(pc.sandbox?'sandbox':'LIVE')+' · surcharge '+(pc.surcharge.enabled?pc.surcharge.pct+'%':'off')); saveDB(); toast('💳 Card settings saved'); go('admin',{tab:'settings'}); }
/* @admin — asks for and saves the remote-support link */
function setSupportUrl(){ if(!can('settings')){ denyMsg(); return; } askText({title:'🆘 Remote-support link', message:'AnyDesk / Splashtop / RustDesk launch link.', label:'Link', value:S().supportUrl||'', ok:'Save'}, function(u){ S().supportUrl=u.trim(); S()._t=hlcNow(); saveDB(); toast('Support link saved'); go('admin',{tab:'settings'}); }); }
/* @admin @settings @render — the remote-support link line in Admin, with its set button */
function supportLinkHTML(){
  return '<p>🆘 <b>Remote-support link:</b> '+(S().supportUrl?esc(S().supportUrl):'<span class="muted">not set</span>')+' <button class="back" onclick="setSupportUrl()">set</button></p>';
}
  return { smsCfg: smsCfg, payCfg: payCfg, smsSettingsHTML: smsSettingsHTML, saveSmsSettings: saveSmsSettings, smsTest: smsTest, smsTestGo: smsTestGo, cardFeeHTML: cardFeeHTML, saveCardSettings: saveCardSettings, setSupportUrl: setSupportUrl, supportLinkHTML: supportLinkHTML };
}
const SHOP = require('./shop');
const SMS_KEYS = ['enabled', 'dropoff', 'ready', 'reminders', 'late'];
/* @settings @port */
function settingsOf(book) {
  const b = book || {}, s = {};
  if (b.sms) s.sms = JSON.parse(JSON.stringify(b.sms));
  s.payment = { provider: 'cardpointe', sandbox: false };
  if (b.cardFee) s.payment.surcharge = { enabled: !!b.cardFee.enabled, pct: b.cardFee.pct, label: b.cardFee.label };
  if (b.supportUrl) s.supportUrl = b.supportUrl;
  return s;
}
/* @sms @settings */
function smsOf(sm) { if (!sm) return null; const o = {}; SMS_KEYS.forEach(function (k) { if (typeof sm[k] === 'boolean') o[k] = sm[k]; }); return Object.keys(o).length ? o : null; }
/* @card @settings */
function cardFeeOf(sc) { return sc ? { enabled: !!sc.enabled, pct: Math.max(0, Number(sc.pct) || 0), label: String(sc.label == null ? 'Card fee' : sc.label).slice(0, 40) } : null; }
/* @settings @fact @port */
function kitFor(book, ctx) {
  const c0 = ctx || {}, b = book || {}, s = settingsOf(b), logs = [];
  const PROC = { set_payprov: 'cardpointe', set_paysandbox: '0' };
  const save = function () {
    const p = {}, sm = smsOf(s.sms), cf = cardFeeOf(s.payment && s.payment.surcharge), url = String(s.supportUrl == null ? '' : s.supportUrl).slice(0, 300);
    if (sm && JSON.stringify(sm) !== JSON.stringify(smsOf(b.sms))) p.sms = sm;
    if (cf && JSON.stringify(cf) !== JSON.stringify(cardFeeOf(b.cardFee))) p.cardFee = cf;
    if (url !== String(b.supportUrl || '')) p.supportUrl = url;
    const lg = logs.pop(); logs.length = 0;
    if (!Object.keys(p).length) return false;
    if (lg) p.log = { type: lg.type.slice(0, 60), detail: lg.detail.slice(0, 300) };
    if (c0.save) c0.save(p); return true;
  };
  const k = kit({ S: function () { return s; }, val: function (id) { return Object.prototype.hasOwnProperty.call(PROC, id) ? PROC[id] : (c0.val ? c0.val(id) : ''); }, document: c0.document, can: c0.can, denyMsg: c0.denyMsg,
    askText: c0.askText, toast: c0.toast, go: c0.go, smsSend: c0.smsSend, payProviderLabel: function () { return 'CardPointe'; },
    logEvent: function (type, detail) { logs.push({ type: String(type || ''), detail: String(detail == null ? '' : detail) }); }, saveDB: save });
  k.settings = s;
  return k;
}
module.exports = { kit: kit, kitFor: kitFor, settingsOf: settingsOf, SMS_KEYS: SMS_KEYS };
