/* @customer @sms @press — customer form: names, phones, starch, and finding doubles (src/custform/01-basics.js) */
'use strict';
function kit(env) {
  var DB = env.DB, state = env.state || { params: {} }, S = env.S, window = env.window || {}, document = env.document, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, toast = env.toast || function () {}, logEvent = function () {}, saveDB = function () {}, hlcNow = function () { return Date.now(); }, uid = env.uid, can = env.can || function () { return false; }, isOwner = env.isOwner || function () { return false; }, empName = env.empName || function () { return ''; }, homeStore = env.homeStore || function () { return 1; }, pickCustomer = env.pickCustomer || function () {}, go = env.go || function () {}, autoCheckLines = env.autoCheckLines || function () {}, printBagTag = env.printBagTag || function () {}, quickForm = function () {}, customerCard = env.customerCard || function () {}, addCardOnFile = env.addCardOnFile || function () {}, syncOn = env.syncOn || function () { return false; }, fetch = env.fetch || function () { return Promise.reject(new Error('no hub')); }, phoneLookup = env.phoneLookup || function () { return Promise.resolve(null); }, SYNC = env.SYNC || {}, hubKey = env.hubKey || function () { return ''; };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @input — read a form field by id without exploding when that field is not on the screen any more */
function val(id){ const e=document.getElementById(id); return e?e.value:''; }
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @customer — the same name sorted for a list—and the reason a business is no longer printed as a bare comma */
function custListLabel(c){ if(!c) return ''; if(c.isBusiness&&(c.business||'').trim()){ var nm=((c.first||'')+' '+(c.last||'')).trim(); return c.business.trim()+(nm?' — '+nm:''); } return (c.last||'')+', '+(c.first||''); }
/* @money @card — how a saved card is named to a human */
function payCardBrandMask(card){ return (card.brand||'Card')+' ····'+(card.last4||'????'); }
/* @money @card — is there a CHARGEABLE card—one with a token */
function hasCardOnFile(c){ return !!(c && (c.cards||[]).some(function(x){ return x && x.token; })); }
/* @money @card — which saved card to charge */
function defaultCard(c){ if(!c) return null; var cs=(c.cards||[]).filter(function(x){ return x && x.token; }); return cs.find(function(x){ return x.default; })||cs[0]||null; }
/* @input @render @sms — a phone's line type in words */
function phoneTypeTag(t){ t=t||'unknown'; if(t==='mobile') return '📱 mobile'; if(t==='landline') return '☎ landline · no texts'; if(/voip/i.test(t)) return '💻 VoIP'; if(t==='invalid') return '❌ not a working number — check it'; if(t==='unknown') return '❔ unchecked'; return '☎ '+t; }
var STARCH_SPLITS=[
  {k:'HPLS', pants:'Heavy', shirts:'Light'},
  {k:'HPNS', pants:'Heavy', shirts:'None'},
  {k:'LPHS', pants:'Light', shirts:'Heavy'},
  {k:'LPNS', pants:'Light', shirts:'None'},
  {k:'NPHS', pants:'None',  shirts:'Heavy'},
  {k:'NPLS', pants:'None',  shirts:'Light'}
];
/* @press @garment — a starch level in words for a ticket */
function starchWord(v){ return (String(v||'')==='None') ? 'no starch' : (String(v||'').toLowerCase()+' starch'); }
/* @press @garment — a split-starch choice in words */
function starchSplitName(sp){ return starchWord(sp.pants).replace(/^./,function(m){return m.toUpperCase();})+' pants, '+starchWord(sp.shirts)+' shirts'; }
/* @press @garment — this customer’s split-starch setting, if they have one */
function starchSplitOf(c){
  var k=String((((c||{}).prefs)||{}).starchSplit||'').trim(); if(!k) return null;
  for(var i=0;i<STARCH_SPLITS.length;i++){ if(STARCH_SPLITS[i].k===k) return STARCH_SPLITS[i]; }
  return null;
}
/* @press @garment — the ONE place starch is written on a screen or a ticket, including the split shirts-and-pants case */
function starchLabel(c){
  var sp=starchSplitOf(c);
  if(!sp) return (((c||{}).prefs)||{}).starch||'—';
  return sp.pants+' on pants · '+sp.shirts+' on shirts';
}
/* @press @garment — does this customer want different starch on shirts than on pants */
function hasStarchSplit(c){ return !!starchSplitOf(c); }
var SHIRT_PREFS=['', 'No T-bar', 'Crease sleeves', 'Crease sleeves & No T-bar'];
var JEANS_PREFS=['', 'No crease'];    
/* @customer @press — the customer's shirt finishing pref as a plain string, '' when unset */
function shirtPrefOf(c){ return String(((c||{}).prefs||{}).shirt||'').trim(); }
/* @customer — a fresh in-memory DRAFT for the full editor's new-customer mode */
function custDraft(pre){ pre=pre||{};
  return { id:'__new', isBusiness:!!pre.isBusiness, business:pre.business||'', first:pre.first||'', last:pre.last||'',
    email:pre.email||'', phone:pre.phone?String(pre.phone).replace(/\D/g,''):'',
    mainStore:(pre.mainStore!=null&&pre.mainStore!==''?Number(pre.mainStore):null),
    prefs:{ starch:pre.starch||'', pants:pre.pants||'', spotting:pre.spotting||'', shirt:pre.shirt||'', jeans:pre.jeans||'', starchSplit:pre.starchSplit||'' },
    reminder:pre.reminder||'', reminders:(pre.reminders&&pre.reminders.length)?pre.reminders.slice():(pre.reminder?[pre.reminder]:[]),
    route:pre.route||'', address:pre.address||'', routeNotes:pre.routeNotes||'', stop:pre.stop||0, alwaysPickup:!!pre.alwaysPickup,
    isAccount:!!pre.isAccount, attn:pre.attn||'', statementOnly:!!pre.statementOnly, stmtMail:!!pre.stmtMail, billTo:pre.billTo||'',
    noRushCharge:!!pre.noRushCharge, noText:!!pre.noText, noPhone:!!pre.noPhone, balance:0, credit:0 }; }
/* @input — strip angle brackets and cap the length of stored text */
function clean(s){ return String(s==null?'':s).replace(/[<>]/g,'').slice(0,200); }
/* @input @customer — Title Case a typed name, including after an apostrophe or a hyphen, so it reads the way a person would have written it */
function titleName(s){ return String(s==null?'':s).toLowerCase().replace(/(^|[\s'\-])([a-z])/g,function(m,p,ch){ return p+ch.toUpperCase(); }); }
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
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @customer — look a customer up by id—the single resolver every screen shares */
function cust(id){
  var c=DB.customers.find(x=>x.id==id);
  if(c && c.mergedInto && c.mergedInto!==id){ var k=DB.customers.find(x=>x.id==c.mergedInto); if(k) return k; }
  return c;
}
/* @customer — a name for a person to read, business first when there is one */
function custName(c){ if(!c) return ''; var nm=((c.first||'')+' '+(c.last||'')).trim(); if(c.isBusiness&&(c.business||'').trim()) return c.business.trim()+(nm?' ('+nm+')':''); return nm; }
/* @customer — why a name is not acceptable, in words the person can act on */
function custNameWhy(first,last){
  var hasLetter=function(v){ return /[a-z]/i.test(String(v||'')); };
  if(!String(first||'').trim() || !String(last||'').trim()) return 'A first AND last name are required — a company needs a point of contact too.';
  if(!hasLetter(first) || !hasLetter(last)) return 'A name needs actual letters — a dot or a dash is not a name.';
  return '';
}
/* @store @route — is this the delivery pseudo-store */
function isRouteStore(storeId){ var s=storeById(Number(storeId)); return !!(s && STORES.isRoute(s.id,s.name)); }
/* @customer — a normalised name key, for spotting a duplicate before one is created */
function custKey(f,l){ return ((f||'')+' '+(l||'')).trim().toLowerCase().replace(/\s+/g,' '); }
/* @customer — read the full editor's live inputs back into a prefill object, so the dupe prompt can reopen the form with everything the person typed still in place */
function custNewRead(){ ephSync();
  return { isBusiness:!!(document.getElementById('ebiz')&&document.getElementById('ebiz').checked), business:clean(val('ebn')), first:clean(val('efirst')), last:clean(val('elast')),
    email:clean(val('eemail')), phone:((window.__eph||[])[0]||{}).number||'', mainStore:Number(val('ems'))||null,
    starch:val('est'), pants:val('epa'), spotting:val('esp'), shirt:val('esh'), jeans:val('eje'), starchSplit:val('esplit'),
    reminders:(window.__erem||[]).slice(),
    route:clean(val('ert')), address:clean(val('eaddr')), routeNotes:clean(val('ern')), stop:Number(val('estop'))||0,
    alwaysPickup:!!(document.getElementById('eap')&&document.getElementById('eap').checked),
    isAccount:!!(document.getElementById('eac')&&document.getElementById('eac').checked), attn:clean(val('eattn')),
    statementOnly:!!(document.getElementById('esto')&&document.getElementById('esto').checked),
    stmtMail:!!(document.getElementById('esmail')&&document.getElementById('esmail').checked), noPhone:!!(document.getElementById('enoph')&&document.getElementById('enoph').checked),
    billTo:val('ebt')||'', noRushCharge:!!(document.getElementById('enr')&&document.getElementById('enr').checked),
    noText:!!(document.getElementById('etx')&&document.getElementById('etx').checked) }; }
/* @customer — the same-name prompt on save */
function dupeCustomerPrompt(dupes,v,exact){
  window.__newCustPending=v;
  var list=dupes.slice(0,6).map(function(x){ var st=(storeById(x.mainStore)||{name:''}).name.split('–')[0].trim();
    return '<div class="list-item"><div><b>'+esc(custName(x)||((x.first||'')+' '+(x.last||'')).trim())+'</b> <span class="muted">'+(x.phone?fmtPhone(x.phone):'no phone')+(st?' · '+esc(st):'')+'</span></div><button class="btn green" onclick="useExistingCustomer(\''+x.id+'\')">Use this one ▶</button></div>'; }).join('');
  if(exact){
    modal('<div style="text-align:center"><div style="font-size:38px">🔁</div><h2>This customer already exists</h2><p class="muted"><b>'+esc(custName(v)||((v.first||'')+' '+(v.last||'')).trim())+'</b> is already in the system with <b>this same phone number</b>. That\'s the same customer — use them, don\'t make a duplicate. If it\'s truly a different person, give a different phone.</p></div>'+
      list+
      '<div class="row" style="margin-top:12px;justify-content:space-between;flex-wrap:wrap;gap:6px"><button class="back" onclick="closeModal()">Cancel</button><button class="back" onclick="editNewUnique()">✎ Different person — use a different phone</button></div>');
    return;
  }
  modal('<div style="text-align:center"><div style="font-size:38px">⚠️</div><h2>Already a customer?</h2><p class="muted">There\'s already a customer named <b>'+esc(custName(v)||((v.first||'')+' '+(v.last||'')).trim())+'</b> (different phone). Use the existing one, or add this as a different customer with the same name.</p></div>'+
    list+
    '<div class="row" style="margin-top:12px;justify-content:space-between;flex-wrap:wrap;gap:6px"><button class="back" onclick="closeModal()">Cancel</button><div style="display:flex;gap:6px"><button class="back" onclick="editNewUnique()">✎ Edit</button><button class="btn green" onclick="window.__newForce=true;editNewUnique()">➕ Add anyway</button></div></div>');
}
/* @customer @press — merges changed preferences into a customer's, keeping any preference the form did not show */
function setPrefs(c, patch){ if(!c) return; c.prefs=Object.assign({}, c.prefs||{}, patch||{}); }
/* @customer — read the multi-phone editor back out of the screen before anything redraws it */
function ephSync(){ (window.__eph||[]).forEach(function(p,i){ var n=document.getElementById('ephn'+i), wasLand=false; if(n){ var nv=n.value.replace(/\D/g,''); if(nv!==String(p.number||'')){ wasLand=(p.type==='landline'); if(wasLand) p.text=true; p.number=nv; p.type='unknown'; delete p._nolook; } } var l=document.getElementById('ephl'+i); if(l) p.label=l.value; var t=document.getElementById('epht'+i); if(t && !wasLand) p.text=t.checked; }); }
/* @customer — adds an empty phone row to the customer's phone editor, the first one primary */
function ephAdd(){ ephSync(); window.__eph=window.__eph||[]; window.__eph.push({id:phoneId(),number:'',label:'',text:true,type:'unknown',primary:(window.__eph.length===0)}); renderEphones(); var el=document.getElementById('ephn'+(window.__eph.length-1)); if(el) el.focus(); }
/* @customer — removes a phone row, making the first left primary if the primary was removed */
function ephDel(i){ ephSync(); window.__eph.splice(i,1); if(window.__eph.length && !window.__eph.some(function(p){return p.primary;})) window.__eph[0].primary=true; renderEphones(); }
/* @customer — makes one phone row the customer's primary number */
function ephPrimary(i){ ephSync(); window.__eph.forEach(function(p,j){ p.primary=(j===i); }); renderEphones(); }
/* @customer — reads a phone row's 'texts OK' box back into the editor */
/* @customer @sms — does the owner say this row's number takes texts? */
function ephSaid(p){ var d=digits10(p&&p.number); return d.length===10 && (window.__ephOk||[]).indexOf(d)>=0; }
/* @customer @sms @owner — ✓ It does take texts / Undo on a phone row */
function ephSay(i,on){ ephSync(); var p=(window.__eph||[])[i]; if(!p || !env.textsOk) return; var d=digits10(p.number);
  env.textsOk(window.__ephCust, d, on, function(list){ window.__ephOk=list.slice(); var c=cust(window.__ephCust); if(c) c.textsOk=list.slice(); if(on){ p.type='unknown'; p.text=true; } renderEphones(); }); }
/* @customer — reads a phone row's 'texts OK' box back into the editor */
function ephFlag(i){ ephSync(); var p=window.__eph[i]; if(p) p.text=document.getElementById('epht'+i).checked; }
/* @screen @customer @sms — a customer’s several phone numbers and which of them accept texts */
function renderEphones(){ var box=document.getElementById('ephones'); if(!box) return; var ph=window.__eph||[];
  var rows=ph.map(function(p,i){ var land=(p.type==='landline'); return '<div class="row" style="gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:6px;padding:6px;border:1px solid #e2e2e2;border-radius:8px">'
    +'<input id="ephn'+i+'" inputmode="tel" value="'+esc(p.number||'')+'" placeholder="5555550123" onchange="ephLook('+i+')" style="flex:1;min-width:120px">'
    +'<select id="ephl'+i+'" style="width:auto"><option value=""'+(!p.label?' selected':'')+'>label…</option>'+['cell','home','work','other'].map(function(o){return '<option'+(p.label===o?' selected':'')+'>'+o+'</option>';}).join('')+'</select>'
    +'<label style="margin:0;white-space:nowrap"'+(land?' title="Landlines can\'t receive texts"':'')+'><input type="checkbox" id="epht'+i+'" '+(p.text!==false&&!land?'checked':'')+(land?' disabled':'')+' onclick="ephFlag('+i+')" style="width:auto"> 📲 texts</label>'
    +'<span id="ephtag'+i+'" class="muted" style="font-size:11px;white-space:nowrap">'+(ephSaid(p)?'📲 takes texts — the owner said so':phoneTypeTag(p.type))+'</span>'
    +(window.__ephCust&&env.textsOk&&(land||ephSaid(p))?'<button class="back" onclick="ephSay('+i+','+(land?'true':'false')+')" title="'+(land?'The phone company calls it a landline. If it does take texts, the owner can say so':'Go back to what the phone company says')+'">'+(land?'✓ It does take texts…':'Undo')+'</button>':'')
    +'<label style="margin:0;white-space:nowrap"><input type="radio" name="ephprim" '+(p.primary?'checked':'')+' onclick="ephPrimary('+i+')" style="width:auto"> primary</label>'
    +'<button class="back" onclick="ephDel('+i+')" title="Remove this number">✕</button>'
    +'</div>'; }).join('');
  box.innerHTML = rows + '<div class="row" style="gap:8px;margin-top:2px"><button class="btn" onclick="ephAdd()">＋ Add number</button><button class="btn" onclick="ephCheck()" title="Ask the phone company (Twilio) whether each number is a cell or a landline — landlines are auto-set to no-texts so we stay in good standing">🔎 Check cell vs landline</button></div><div id="ephmsg" class="muted" style="font-size:11px;margin-top:4px"></div>';
  try{ noHistAll(box); }catch(e){}
}
/* @customer @sms — the check of a number that is not ten digits, said at once without asking anyone */
function phoneShapeWhy(raw){ raw=String(raw||'').replace(/\D/g,''); if(!raw || raw.length===10 || (raw.length===11 && raw.charAt(0)==='1')) return ''; return '⚠ '+raw.length+' digits — a phone number has 10'; }
/* @customer @sms */
function ephLook(i){ ephSync(); var p=(window.__eph||[])[i]; if(!p) return; var raw=String(p.number||''), d=digits10(raw);
  var say=function(t){ var k=(window.__eph||[]).indexOf(p), tag=k>=0?document.getElementById('ephtag'+k):null; if(tag) tag.textContent=t; };
  if(ephSaid(p)){ say('📲 takes texts — the owner said so'); return; }
  if(!raw){ say(phoneTypeTag(p.type)); return; }
  var why=phoneShapeWhy(raw); if(why){ say(why); return; }
  say('⏳ checking…');
  return phoneLookup(d).then(function(lt){ if((window.__eph||[]).indexOf(p)<0 || digits10(p.number)!==d) return;
    if(!lt){ say('❔ could not check it right now'); return; }
    p.type=lt; if(lt==='landline'){ p.text=false; var cb=document.getElementById('epht'+(window.__eph||[]).indexOf(p)); if(cb){ cb.checked=false; cb.disabled=true; } }
    say(phoneTypeTag(lt)); if(lt==='invalid') toast('❌ '+fmtPhone(d)+' is not a working phone number — check the digits'); }); }
/* @customer @sms — the first-visit check's one phone box, checked the same way the moment it is changed */
function bmpPhoneCheck(){ var el=document.getElementById('bmpP'), m=document.getElementById('bmpPmsg'); if(!el||!m) return; var raw=String(el.value||'').replace(/\D/g,''), d=digits10(raw);
  if(!raw){ m.textContent=''; return; } var why=phoneShapeWhy(raw); if(why){ m.textContent=why; return; }
  m.textContent='⏳ checking…';
  return phoneLookup(d).then(function(lt){ var now=String(el.value||'').replace(/\D/g,''); if(digits10(now)!==d) return;
    m.textContent=lt?phoneTypeTag(lt):'❔ could not check it right now'; if(lt==='invalid') toast('❌ '+fmtPhone(d)+' is not a working phone number — check the digits'); }); }
/* @customer — asks the phone company, through the hub, whether each number is mobile or landline, and turns texts off for landlines */
function ephCheck(){ ephSync(); var ph=window.__eph||[]; var msg=document.getElementById('ephmsg');
  if(!(typeof SYNC!=='undefined' && SYNC.apiBase)){ if(msg) msg.textContent='Hub not reachable — can\'t check line types right now.'; return; }
  if(msg) msg.textContent='Checking with the phone company…';
  var jobs=ph.filter(function(p){ return digits10(p.number).length===10 && !ephSaid(p); }).map(function(p){ return phoneLookup(p.number).then(function(lt){ if(lt){ p.type=lt; if(lt==='landline') p.text=false; } else { p._nolook=true; } }); });
  Promise.all(jobs).then(function(){ renderEphones(); var m=document.getElementById('ephmsg'); if(!m) return;
    var land=ph.some(function(p){return p.type==='landline';}); var unk=ph.some(function(p){return p._nolook;}); var bad=ph.some(function(p){return p.type==='invalid';});
    m.textContent = (bad?'❌ Not a working number — check the digits. ':'')+(land?'☎ Landline(s) set to "no texts". ':(bad?'':'✓ Checked. ')) + (unk?'Some couldn\'t be checked (Twilio not set up on the hub yet) — left as unchecked.':''); }); }
