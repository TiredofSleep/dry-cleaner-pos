'use strict';
const GONE_CODES = { 30005: 1, 30006: 1, 21610: 1, 21211: 1, 21614: 1 }, UNREACHED = '30003', UNREACHED_DAYS = 4;
/* @sms @customer */
function theirNumberBad(err) {
  const t = String(err == null ? '' : err);
  if (/(^|\D)(21211|21614)(?!\d)/.test(t) || /landline|not a (valid )?mobile/i.test(t)) return true;
  return /'to'/i.test(t) && !/'from'/i.test(t) && /invalid|not a valid/i.test(t);
}
/* @sms @clock — on how many different days in a row a number could not be reached */
function unreachedDays(number, delivery) {
  const n = String(number == null ? '' : number).replace(/\D/g, '').slice(-10), all = delivery || {}, mine = [], days = Object.create(null); if (n.length !== 10) return 0;
  Object.keys(all).forEach(function (sid) { const r = all[sid]; if (r && /^(delivered|undelivered|failed)$/.test(r.status) && String(r.to || '').replace(/\D/g, '').slice(-10) === n) mine.push(r); });
  mine.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
  for (let i = 0; i < mine.length && mine[i].status !== 'delivered'; i++) if (String(mine[i].errorCode || '') === UNREACHED) days[new Date(mine[i].ts || 0).toDateString()] = 1;
  return Object.keys(days).length;
}
/* @sms @customer — why an undelivered text turns this number's texting off, in words for the Activity log */
function whyOff(status, code, number, delivery) {
  const ec = String(code == null ? '' : code);
  if (GONE_CODES[ec]) return status + ' ' + ec;
  if (ec !== UNREACHED) return '';
  const d = unreachedDays(number, delivery); return d >= UNREACHED_DAYS ? 'not reached on ' + d + ' different days in a row (' + ec + ')' : '';
}
/* @sms @port */
function kit(env) {
  var DB = env.DB, window = env.window || {}, SYNC = env.SYNC || {}, hubKey = env.hubKey || function () { return ''; }, fetch = env.fetch || function () { return Promise.reject(new Error('no hub')); }, toast = env.toast || function () {}, logEvent = env.logEvent || function () {}, saveDB = env.saveDB || function () {}, hlcNow = env.hlcNow || function () { return Date.now(); }, empName = env.empName || function () { return ''; }, wsName = env.wsName || function () { return ''; }, setTimeout = env.setTimeout || function () {}, cust = env.cust || function () { return null; }, custByPhone = env.custByPhone || function (ph) { return custByPhone10(ph); }, offWhy = env.offWhy || function (st, ec) { return whyOff(st, ec, '', null); };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @sms @customer — the name used INSIDE a message body when referring to somebody, looked up by id */
function smsCustName(custId){ var c=custId&&typeof cust==='function'&&cust(custId); return c?(((c.first||'')+' '+(c.last||'')).trim()):''; }
/* @customer — an id for one phone row, so a row can be edited without being identified by its position */
function phoneId(){ return 'ph_'+Math.random().toString(36).slice(2,8); }
/* @customer — the last ten digits, so a number typed any way at all still compares equal */
function digits10(s){ return String(s||'').replace(/\D/g,'').slice(-10); }
/* @customer @sms — a customer’s numbers as a list, migrating the single legacy field on first read so no caller has to handle both shapes */
function normCustPhones(c){ if(!c) return [];
  if(!Array.isArray(c.phones)) c.phones=[];
  if(!c.phones.length && c.phone){ c.phones=[{id:phoneId(),number:String(c.phone).replace(/\D/g,''),text:!c.noText,type:(c.lineType||'unknown'),label:'',primary:true}]; }
  var seenPrimary=false;
  c.phones.forEach(function(p){ p.number=String(p.number||'').replace(/\D/g,''); if(p.text==null) p.text=true; if(!p.type) p.type='unknown'; if(p.label==null) p.label=''; if(!p.id) p.id=phoneId(); if(p.type==='landline') p.text=false; if(p.primary){ if(seenPrimary) p.primary=false; else seenPrimary=true; } });
  c.phones=c.phones.filter(function(p){ return p.number; });
  if(c.phones.length && !c.phones.some(function(p){return p.primary;})) c.phones[0].primary=true;
  var pr=c.phones.find(function(p){return p.primary;}); c.phone=pr?pr.number:(c.phones[0]?c.phones[0].number:'');
  return c.phones;
}
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @customer — a name for a person to read, business first when there is one */
function custName(c){ if(!c) return ''; var nm=((c.first||'')+' '+(c.last||'')).trim(); if(c.isBusiness&&(c.business||'').trim()) return c.business.trim()+(nm?' ('+nm+')':''); return nm; }
/* @customer — find a customer by the last 10 digits of ANY of their numbers - a number can live on several records, so identity judgements must check them all */
function custByPhone10(ph){ ph=String(ph||'').replace(/\D/g,'').slice(-10); if(!ph) return null;
  return DB.customers.find(function(c){ if(String(c.phone||'').replace(/\D/g,'').slice(-10)===ph) return true; return (normCustPhones(c)||[]).some(function(p){ return String(p.number||'').replace(/\D/g,'').slice(-10)===ph; }); })||null; }
/* @sms @customer — ask the hub whether a number is a cell, landline or VoIP */
function phoneLookup(number){ var ph=digits10(number); if(ph.length!==10 || !(typeof SYNC!=='undefined' && SYNC.apiBase)) return Promise.resolve(null);
  return fetch(SYNC.apiBase+'/api/sms/lookup?phone='+ph,{headers:{'x-dcpos-key':hubKey()}}).then(function(r){ return r.json(); }).then(function(j){ return (j&&j.ok)?(j.lineType||null):null; }).catch(function(){ return null; }); }
/* @sms @customer */
function autoCheckLines(c){ try{ if(!c || !(typeof SYNC!=='undefined' && SYNC.apiBase && hubKey())) return;
  (normCustPhones(c)||[]).forEach(function(p){ if((p.type||'unknown')==='unknown' && digits10(p.number).length===10 && (c.textsOk||[]).indexOf(digits10(p.number))<0  ){
    phoneLookup(p.number).then(function(lt){ if(!lt) return; var hit=false; (normCustPhones(c)||[]).forEach(function(x){ if(digits10(x.number)===digits10(p.number)){ x.type=lt; if(lt==='landline') x.text=false; hit=true; } });
      if(hit){ c._t=hlcNow(); saveDB(true); if(lt==='landline' && typeof toast==='function') toast('☎ '+fmtPhone(p.number)+' is a landline — texts turned off automatically'); if(lt==='invalid' && typeof toast==='function') toast('❌ '+fmtPhone(p.number)+' is not a working phone number — check the digits'); } }); } }); }catch(e){} }
/* @sms @customer — stop texting a number the carrier has told us is a landline, or that has opted out—which is what keeps us in good standing */
function smsDisable(custId, reason, number){ if(!custId||typeof cust!=='function') return; var c=cust(custId); if(!c) return;
  var isLand=/landline|not a (valid|mobile)|(^|\D)21614(?!\d)/i.test(reason||'');
  var d=digits10(number); if(isLand && (c.textsOk||[]).indexOf(d)>=0) return;
  if(d.length===10){ var ph=normCustPhones(c); var touched=false; ph.forEach(function(p){ if(digits10(p.number)===d){ p.text=false; if(isLand) p.type='landline'; touched=true; } }); if(touched){ c._t=hlcNow(); logEvent('Texting turned OFF (number)', fmtPhone(number)+' — '+(reason||'')+' · '+(smsCustName(custId)||'')); saveDB(true); if(typeof toast==='function') toast('⚠ '+fmtPhone(number)+(isLand?' is a landline':/texted STOP|(^|\D)21610(?!\d)/i.test(reason||'')?' texted STOP':' can\'t receive texts')+' — turned off for that number'); return; } }
    }
/* @sms @customer */
function numberOnFile(custId, number){ var d=digits10(number), c=d.length===10 ? cust(custId) : null; return !!c && normCustPhones(c).some(function(p){ return digits10(p.number)===d; }); }
/* @sms — set a sent text's status in the text log, found by its carrier id */
function smsMarkLog(sid,status,extra){ if(!sid||!DB.smsLog) return; for(var i=DB.smsLog.length-1;i>=0;i--){ if(DB.smsLog[i].sid===sid){ DB.smsLog[i].status=status; if(extra) for(var k in extra) DB.smsLog[i][k]=extra[k]; break; } } }
/* @sms — ask the carrier whether a text actually arrived—a "sent" that never landed is what makes staff distrust texting */
function smsDeliveryCheck(sid, custId, quiet, tries){ if(!sid || !(typeof SYNC!=='undefined' && SYNC.apiBase)) return; tries=tries||0;
  fetch(SYNC.apiBase+'/api/sms/status?sid='+encodeURIComponent(sid),{headers:{'x-dcpos-key':hubKey()}}).then(function(r){ return r.json(); }).then(function(j){
    var s=(j&&j.status)||null, st=(s&&s.status)||'', ec=(s&&s.errorCode)||'';
    if(st==='delivered'){ smsMarkLog(sid,'delivered'); saveDB(true); if(!quiet&&typeof toast==='function') toast('✅ Text delivered to '+(smsCustName(custId)||fmtPhone((s&&s.to)||''))); return; }
    if(st==='undelivered'||st==='failed'){ smsMarkLog(sid,st,{error:(ec?'Twilio '+ec:'undeliverable')}); saveDB(true); if(typeof toast==='function') toast('⚠ Text could NOT be delivered to '+(smsCustName(custId)||'customer')+(ec?' (Twilio '+ec+')':'')); var why=offWhy(st,ec,(s&&s.to)||''); if(why) smsDisable(custId, why, (s&&s.to)||''); return; }
    if(tries<4){ setTimeout(function(){ smsDeliveryCheck(sid,custId,quiet,tries+1); }, 5000); }
  }).catch(function(){ if(tries<4) setTimeout(function(){ smsDeliveryCheck(sid,custId,quiet,tries+1); }, 5000); });
}
/* @sms — the one send */
function smsSend(phone, body, kind, custId, quiet){
  phone=(phone||'').toString().replace(/\D/g,''); DB.smsLog=DB.smsLog||[];
  function rec(status,extra){ var r={ts:Date.now(),to:phone,body:body,kind:kind||'',cust:custId||'',status:status,by:empName()||'system',ws:wsName()}; if(extra){ for(var k in extra) r[k]=extra[k]; } DB.smsLog.push(r); if(DB.smsLog.length>2000) DB.smsLog=DB.smsLog.slice(-2000); logEvent('Text '+status,(kind||'')+' → '+(phone?fmtPhone(phone):'(no #)')); return r; }
  if(!phone){ rec('no-number'); return Promise.resolve({ok:false,error:'no phone'}); }
  if(typeof SYNC!=='undefined' && SYNC.apiBase){
    return fetch(SYNC.apiBase+'/api/sms',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey()},body:JSON.stringify({to:phone,body:body,kind:kind||'',cid:custId||''})    })
      .then(function(r){ return r.json(); }).then(function(j){
        if(j&&j.ok&&j.sid){ rec('sent',{sid:j.sid}); if(j.lineType){ var _lc=cust(custId); if(_lc) _lc.lineType=j.lineType; } saveDB(true); if(!quiet&&typeof toast==='function') toast('📲 Text sent to '+(smsCustName(custId)||fmtPhone(phone))+' — confirming delivery…'); smsDeliveryCheck(j.sid, custId, quiet, 0); }
        else if(j&&j.queued){ rec('queued'); saveDB(true); if(!quiet&&typeof toast==='function') toast('🌙 Held for quiet hours — '+(smsCustName(custId)||fmtPhone(phone))+' gets it after 8am'); }
        else if(j&&j.simulated){ rec('simulated'); saveDB(true); if(!quiet&&typeof toast==='function') toast('📲 Text simulated — add your Twilio keys on the hub to send for real'); }
        else if(j&&j.blocked){ var bl=j.blocked; rec('blocked-'+bl,{error:j.error||'',blocked:bl}); saveDB(true);
          if(bl==='landline') smsDisable(custId,'landline — can\'t receive texts', phone);
          else if(bl==='optout') smsDisable(custId,'they texted STOP — texting resumes only if THEY text START', phone);
          else if(bl==='quiet'){ if(!quiet&&typeof toast==='function') toast('🌙 Quiet hours — this text will go out in the morning'); } }
        else { var em=(j&&j.error)||'error'; rec('error',{error:em}); saveDB(true); if(typeof toast==='function') toast('⚠ Text to '+(smsCustName(custId)||fmtPhone(phone))+' failed: '+em); if(theirNumberBad(em) || /(^|\D)21610(?!\d)/.test(em)) smsDisable(custId, em, phone);   }
        return j||{};
      })
      .catch(function(e){ rec('error',{error:(e&&e.message)||'no hub'}); saveDB(true); if(typeof toast==='function') toast('⚠ Text not sent — hub unreachable'); return {ok:false,error:'hub unreachable'}; });
  }
  rec('simulated'); saveDB(true); return Promise.resolve({ok:false,simulated:true});
}
/* @sms @customer */
function smsFailAuto(){
          (window.__smsFail||[]).forEach(function(m){ try{
            var _c=m.cid?cust(m.cid):custByPhone(m.to); var _ack=false;
            if(/unsubscrib|opt.?ed? ?out|21610/i.test(m.err||'')){
              var _st=!_c || numberOnFile(_c.id,m.to); if(_c && _st) smsDisable(_c.id,'they texted STOP — texting resumes only if THEY text START',m.to);
              if(_st) _ack=true;
            } else if(theirNumberBad(m.err) && /invalid|not a valid|21211/i.test(m.err||'')){
              var _on=!!_c && numberOnFile(_c.id,m.to);
              if(_on && !_c.phoneFix){ _c.phoneFix={number:String(m.to||''),ts:Date.now(),why:String(m.err||'invalid number').slice(0,80)};
                _c._t=hlcNow(); saveDB(); logEvent('Phone number flagged', custName(_c)+' · '+fmtPhone(m.to)+' rejected by the carrier — ask for the right number'); }
              if(_on) _ack=true;
            }
            if(_ack && !m._acking){ m._acking=true;
              fetch(SYNC.apiBase+'/api/sms/ack',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey()},body:JSON.stringify({id:m.id||'',by:'auto ('+(_c?custName(_c):'')+')'})}).catch(function(){}); }
          }catch(_e){} });
}
/* @sms @customer @render — the red PHONE NUMBER WRONG line in a customer's staff notes when the carrier rejected their number */
function staffNotesPhoneFix(c, bits){
  if(c.phoneFix) bits.push('<div style="margin:2px 0;color:#b5302a"><b>📵 PHONE NUMBER WRONG</b> — '+esc(fmtPhone(c.phoneFix.number||''))+' was rejected by the carrier. Ask for the right number (✏️ edit the customer to fix &amp; clear).</div>');
}
  return { esc: esc, smsCustName: smsCustName, digits10: digits10, normCustPhones: normCustPhones, fmtPhone: fmtPhone, custName: custName, custByPhone10: custByPhone10, phoneLookup: phoneLookup, autoCheckLines: autoCheckLines, smsDisable: smsDisable, smsDeliveryCheck: smsDeliveryCheck, smsSend: smsSend, smsFailAuto: smsFailAuto, staffNotesPhoneFix: staffNotesPhoneFix };
}
const smscheck = require('./smscheck');
const QUIET = { reminder: 1, late: 1, routeremind: 1, routeconfirm: 1 };
const HUB_UNREACHED = 'the hub did not answer';
/* @customer — a value as JSON text, for telling whether the wrong-number flag changed */
function J(v) { return JSON.stringify(v); }
/* @sms @customer — a phone number's last ten digits, for matching one phone to another */
function d10(n) { return String(n == null ? '' : n).replace(/\D/g, '').slice(-10); }
/* @customer @port */
function v1Cust(c) {
  const x = { id: c.id, first: c.first || '', last: c.last || '', business: c.business || '', isBusiness: !!c.isBusiness, noText: !!c.noText, noTextReason: c.noTextReason || '',
    phones: (c.phones || []).map(function (p, i) { return { id: 'ph_' + i, number: String(p.number || ''), text: p.text !== false, type: p.type || 'unknown', label: p.label || '', primary: !!p.primary }; }) };
  if (c.phoneFix) x.phoneFix = Object.assign({}, c.phoneFix); if (c.textsOk) x.textsOk = c.textsOk.slice();
  if (c.mergedInto) x.mergedInto = c.mergedInto;
  return x;
}
/* @customer @sms — what the follow-up may change on a customer */
function stateOf(x) {
  const ph = Object.create(null); (x.phones || []).forEach(function (p) { const d = d10(p.number); if (d && !ph[d]) ph[d] = { text: p.text !== false && p.type !== 'landline', land: p.type === 'landline' }; });
  const f = x.phoneFix;
  return { phones: ph, noText: !!x.noText, noTextReason: String(x.noTextReason || ''), phoneFix: f ? { number: String(f.number || '').replace(/\D/g, '').slice(0, 15), ts: Math.max(0, Math.round(Number(f.ts) || 0)), why: String(f.why || '').slice(0, 80) } : null };
}
/* @customer @fact — the customer.edited change from before and after, laid on the customer as they are now */
function editOf(c2, before, after, onlyLandline) {
  const set = {}; let moved = false;
  const phones = (c2.phones || []).map(function (p) { const d = d10(p.number), b = before.phones[d], a = after.phones[d]; if (!a || !b) return p;
    if (onlyLandline ? !(a.land && !b.land) : (a.text === b.text && a.land === b.land)) return p;
    moved = true; const y = JSON.parse(JSON.stringify(p)); y.text = a.text; if (a.land) y.type = 'landline'; return y; });
  if (moved) set.phones = phones;
  if (onlyLandline) return set;
  if (after.noText !== before.noText) set.noText = after.noText;
  if (after.noTextReason !== before.noTextReason) set.noTextReason = after.noTextReason.slice(0, 60);
  if (J(after.phoneFix) !== J(before.phoneFix)) set.phoneFix = after.phoneFix;
  return set;
}
/* @sms @switch */
function keptBack(status, why) { return (status === 'off' || status === 'withdrawn') && /\(stopped from a tablet\)/.test(String(why || '')); }
/* @sms @error — the failed-texts list */
function failedRows(texts, inbox) {
  const rows = [], bySid = Object.create(null), T = texts || {}, I = inbox || {};
  (T.list || []).forEach(function (t) { if (t.sid) bySid[t.sid] = t;
    if (t.ackAt || t.reason === HUB_UNREACHED || !(smscheck.isFailed(t.status) || keptBack(t.status, t.reason))) return;
    rows.push({ id: t.id, src: 'text', cid: t.custId || '', to: t.to || '', body: t.body || '', kind: t.kind || '', status: smscheck.v1Status(t.status), err: t.reason || '', ts: t.at || 0 }); });
  (T.releasedRows || []).forEach(function (r) { if (r.sid && !bySid[r.sid]) bySid[r.sid] = r;
    if (r.ackAt || !(smscheck.isFailed(r.status) || keptBack(r.status, r.error))) return;
    rows.push({ id: r.id, src: 'text', cid: r.custId || '', to: r.to || '', body: r.body || '', kind: r.kind || '', status: smscheck.v1Status(r.status), err: r.error || '', ts: r.at || 0 }); });
  const dl = I.delivery || {};
  Object.keys(dl).forEach(function (sid) { const d = dl[sid], t = bySid[sid] || {}; if (!/failed|undelivered/.test(d.status) || d.ackAt) return;
    rows.push({ id: sid, src: 'delivery', cid: t.custId || '', to: d.to || t.to || '', body: t.body || '', kind: t.kind || '', status: d.status, err: d.errorCode ? d.status + ' (' + d.errorCode + ')' : d.status, ts: d.ts || 0 }); });
  rows.forEach(function (r, i) { r.n = i; });
  return rows.sort(function (a, b) { return ((b.ts || 0) - (a.ts || 0)) || (b.n - a.n); });
}
/* @sms @customer @fact */
function kitFor(ctx) {
  const c0 = ctx || {}; let made = 0;
  const put = function (type, key, payload) { if (c0.record) { c0.record(type, key, payload); made++; } };
  function session(answer, only) {
    const all = (c0.customers ? c0.customers() : []) || [], list = only == null ? all : all.filter(function (c2) { return !!c2 && c2.id === only; }), byId = Object.create(null), objs = [], logs = [], touched = Object.create(null), W = {}, last = { id: null }; let queued = false;
    const k = kit({ DB: { customers: objs, smsLog: [] }, window: W, SYNC: { apiBase: c0.apiBase || 'hub' }, hubKey: function () { return 'v2'; }, setTimeout: c0.setTimeout,
      toast: function (m) { if (c0.toast) c0.toast(m); }, empName: c0.empName, wsName: c0.wsName, hlcNow: function () { return Date.now(); },
      logEvent: function (type, detail) { logs.push({ type: String(type || ''), detail: String(detail == null ? '' : detail), who: last.id }); },
      saveDB: function () { if (!queued) { queued = true; Promise.resolve().then(flush); } },
      offWhy: function (st, ec, to) { return whyOff(st, ec, to, ((c0.inbox ? c0.inbox() : null) || {}).delivery); },
      cust: function (id) { return touch(byId[id] || null); }, custByPhone: function (ph) { return touch(k.custByPhone10(ph)); },
      fetch: route });
    list.forEach(function (c2) { if (!c2 || !c2.id) return; const x = v1Cust(c2); byId[c2.id] = x; objs.push(x); });
    function touch(x) { if (x && byId[x.id] === x) { last.id = x.id; if (!touched[x.id]) touched[x.id] = { snap: stateOf(x), logFrom: logs.length }; } return x; }
    function now2(id) { const cs = (c0.customers ? c0.customers() : []) || []; for (let i = 0; i < cs.length; i++) if (cs[i] && cs[i].id === id) return cs[i]; return null; }
    function flush() {
      queued = false;
      Object.keys(touched).forEach(function (id) {
        const t = touched[id]; delete touched[id];
        const c2 = now2(id); if (!c2) return;
        const set = editOf(c2, t.snap, stateOf(byId[id])); if (!Object.keys(set).length) return;
        const lg = logs.slice(t.logFrom).filter(function (l) { return l.who === id; }).pop(), p = { custId: id, set: set }; if (lg) p.log = { type: lg.type.slice(0, 60), detail: lg.detail.slice(0, 300) };
        put('customer.edited', id, p);
      });
    }
    function route(u, o) {
      const url = String(u || ''), ok = function (j) { return Promise.resolve({ json: function () { return j; } }); };
      if (/\/api\/sms\/status\?sid=/.test(url)) { const sid = decodeURIComponent(url.split('sid=')[1] || ''), dl = ((c0.inbox ? c0.inbox() : null) || {}).delivery || {}, d = dl[sid]; return ok({ ok: true, status: d ? { status: d.status, errorCode: d.errorCode || '', to: d.to || '' } : null }); }
      if (/\/api\/sms\/ack$/.test(url)) { let b = {}; try { b = JSON.parse((o && o.body) || '{}'); } catch (e) {} const row = W.__rows && W.__rows[b.id];
        if (row) { if (row.src === 'delivery') put('inbox.deliverySeen', row.id, { sid: row.id, by: String(b.by || '').slice(0, 60) }); else put('text.failSeen', row.id, { id: row.id, by: String(b.by || '').slice(0, 60) }); }
        return ok({ ok: true, acked: row ? 1 : 0 }); }
      if (/\/api\/sms$/.test(url)) return answer ? ok(answer) : Promise.reject(new Error('no hub'));
      return c0.fetch ? c0.fetch(url, o) : Promise.reject(new Error('no hub'));
    }
    objs.forEach(function (x) { k.normCustPhones(x); });
    return { k: k, W: W, byId: byId, flush: flush, touch: touch };
  }
  return {
    failedRows: function () { return failedRows(c0.texts ? c0.texts() : null, c0.inbox ? c0.inbox() : null); },
    followUp: function (j, d, kind, custId) {
      if (!j || j.off || j.combined) return false;
      const s = session(j, String(custId || '')); s.k.smsSend((d && d.to) || '', (d && d.body) || '', kind || '', custId || '', !!QUIET[kind]); return true;
    },
    autoHandle: function () {
      const rows = failedRows(c0.texts ? c0.texts() : null, null).filter(function (r) { return r.src === 'text'; }); if (!rows.length) return 0; const m0 = made;
      const s = session(null), byRow = Object.create(null);
      s.W.__smsFail = rows.slice().reverse().map(function (r) {
        byRow[r.id] = r; return { id: r.id, cid: r.cid, to: r.to, body: r.body, status: r.status, err: r.err, ts: r.ts }; }); s.W.__rows = byRow;
      s.k.smsFailAuto(); s.flush(); return made - m0;
    },
    phoneFixNote: function (c2) { if (!c2 || !c2.phoneFix) return ''; const bits = []; kit({ DB: { customers: [] } }).staffNotesPhoneFix(v1Cust(c2), bits); return bits.join(''); },
    phoneLookup: function (number) { return kit({ SYNC: { apiBase: c0.apiBase || '' }, hubKey: function () { return 'v2'; }, fetch: c0.fetch }).phoneLookup(number); },
    autoCheckLines: function (cForm) {
      if (!cForm || !cForm.id) return;
      const saved = function () { const s = session(null), x = s.byId[cForm.id], c2 = x ? (c0.customers() || []).filter(function (c) { return c.id === cForm.id; })[0] : null; if (!c2) return;
        const set = editOf(c2, stateOf(x), stateOf(cForm), true); if (Object.keys(set).length) put('customer.edited', c2.id, { custId: c2.id, set: set }); };
      kit({ DB: { customers: [] }, SYNC: { apiBase: c0.apiBase || '' }, hubKey: function () { return 'v2'; }, fetch: c0.fetch, toast: function (m) { if (c0.toast) c0.toast(m); }, saveDB: saved }).autoCheckLines(cForm);
    }
  };
}
module.exports = { kit: kit, kitFor: kitFor, v1Cust: v1Cust, failedRows: failedRows, unreachedDays: unreachedDays, whyOff: whyOff, theirNumberBad: theirNumberBad, UNREACHED_DAYS: UNREACHED_DAYS, QUIET: QUIET, HUB_UNREACHED: HUB_UNREACHED };
