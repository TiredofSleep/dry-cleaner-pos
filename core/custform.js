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
/* @customer @route @storage — customer form: the screen (src/custform/02-form.js) */
/* @customer @render — edit a customer */
function editCustomer(id, pre){ var isNew=(id==='__new'); const c=isNew?custDraft(pre||{}):cust(id); if(!c) return; const adm=(isOwner()); const biz=can('customers');
  window.__eph=normCustPhones(c).map(function(p){ return {id:p.id,number:p.number,label:p.label||'',text:p.text!==false,type:p.type||'unknown',primary:!!p.primary}; });
  if(!window.__eph.length) window.__eph=[{id:phoneId(),number:'',label:'',text:true,type:'unknown',primary:true}];
  window.__ephOk=(c.textsOk||[]).slice(); window.__ephCust=isNew?'':c.id;
  window.__erem=(Array.isArray(c.reminders)&&c.reminders.length)?c.reminders.slice():((c.reminder||'').trim()?[String(c.reminder).trim()]:[]);
  modal('<h2>'+(isNew?'➕ New customer':'✎ Edit customer')+'</h2>'+
    '<label><input type="checkbox" id="ebiz" '+(c.isBusiness?'checked':'')+' onclick="custBizToggle(\'e\')" style="width:auto"> 🏢 Business / commercial account</label>'+
    '<div id="ebizwrap" style="display:'+(c.isBusiness?'':'none')+'"><label>Business name</label><input id="ebn" value="'+esc(c.business||'')+'" placeholder="e.g. Corner Cafe"></div>'+
    '<div class="grid2"><div><label id="eflab">'+(c.isBusiness?'Contact first name':'First name')+'</label><input id="efirst" value="'+esc(c.first||'')+'"></div><div><label id="ellab">'+(c.isBusiness?'Contact last name':'Last name')+'</label><input id="elast" value="'+esc(c.last||'')+'"></div></div>'+
    '<label>Email <span class="muted" style="font-weight:400">— more than one? separate them with commas; statements go to every one</span></label><input id="eemail" inputmode="email" value="'+esc(c.email||'')+'" placeholder="name@example.com, another@example.com">'+
    '<label style="margin-top:8px">📞 Phone numbers <span class="muted">— check 📲 on any number that should get texts (landlines can\'t)</span></label><div id="ephones"></div>'+
    '<label style="margin-top:2px"><input type="checkbox" id="enoph" '+(c.noPhone?'checked':'')+' style="width:auto"> 🚫 No phone number <span class="muted">— only when the customer will not give one</span></label>'+
    '<label style="margin-top:6px"><input type="checkbox" id="etx" '+(c.noText?'checked':'')+' style="width:auto"> 📵 Never text this customer (master off)'+((c.noText&&c.noTextReason)?' <span class="muted">(auto-off: '+esc(c.noTextReason)+')</span>':'')+'</label>'+
    '<label>Main store</label><select id="ems" onchange="toggleRouteFields(\'e\')">'+(c.mainStore?'':'<option value="" selected>— pick their store —</option>')+S().stores.filter(s=>!s.retired||c.mainStore==s.id).map(s=>s.retired?Object.assign({},s,{name:s.name+' (closed)'}):s).map(s=>'<option value="'+s.id+'" '+(c.mainStore==s.id?'selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select>'+
    '<div class="grid3">'+
      '<div><label>Starch</label><select id="est">'+S().starch.concat(c.prefs.starch&&S().starch.indexOf(c.prefs.starch)<0?[c.prefs.starch]:[]).map(o=>'<option '+(c.prefs.starch===o?'selected':'')+'>'+esc(o)+'</option>').join('')+'</select></div>'+
      '<div><label>Pants</label><select id="epa">'+S().pants.concat(c.prefs.pants&&S().pants.indexOf(c.prefs.pants)<0?[c.prefs.pants]:[]).map(o=>'<option '+(c.prefs.pants===o?'selected':'')+'>'+esc(o)+'</option>').join('')+'</select></div>'+
      '<div><label>Spotting</label><select id="esp">'+S().spotting.concat(c.prefs.spotting&&S().spotting.indexOf(c.prefs.spotting)<0?[c.prefs.spotting]:[]).map(o=>'<option '+(c.prefs.spotting===o?'selected':'')+'>'+esc(o)+'</option>').join('')+'</select></div>'+
    '</div>'+
     '<div style="margin-top:6px"><label>Different starch on pants than shirts? <span class="muted">(optional — replaces the Starch setting above)</span></label>'+
     '<select id="esplit"><option value="">— no, use the single Starch setting —</option>'+
     STARCH_SPLITS.map(function(sp){ return '<option value="'+sp.k+'"'+(((c.prefs||{}).starchSplit||'')===sp.k?' selected':'')+'>'+esc(starchSplitName(sp))+'</option>'; }).join('')+
     '</select>'+(hasStarchSplit(c)?'<div class="help" style="margin-top:3px">Right now this customer gets <b>'+esc(starchLabel(c))+'</b>, and the Starch box above is ignored.</div>':'')+'</div>'+
     '<label>👔 Shirt preference <span class="muted">— wet-press shirts only. Adds the upcharge and reminds the presser automatically.</span></label>'+
     '<select id="esh">'+SHIRT_PREFS.map(function(o){ return '<option value="'+esc(o)+'" '+(shirtPrefOf(c)===o?'selected':'')+'>'+(o||'— none (default)')+'</option>'; }).join('')+'</select>'+
     '<label>👖 Pants crease <span class="muted">— crease, or no crease (flat press). Shows in the special-attention box at Detail and Assembly.</span></label>'+
     '<select id="eje">'+JEANS_PREFS.map(function(o){ var cur=String((((c||{}).prefs)||{}).jeans||''); return '<option value="'+esc(o)+'" '+(cur===o?'selected':'')+'>'+(o?'No crease — flat press':'Crease (default)')+'</option>'; }).join('')+'</select>'+
    '<label>Reminder pop-ups <span class="muted">(shown every visit — add more than one if a customer needs it)</span></label><div id="eReminders"></div><button type="button" class="back" style="margin-top:4px;padding:6px 10px;font-size:13px" onclick="eRemAdd()">➕ Add a reminder</button>'+
    '<div id="erouteWrap" style="display:'+((isRouteStore(c.mainStore)||(c.route||'').trim())?'':'none')+'">'+
      '<div style="border-top:1px solid #e1e6ec;margin:10px 0 4px;padding-top:6px;font-weight:700;font-size:13px">🚚 Route / delivery</div>'+
      '<label>Delivery route</label><input id="ert" value="'+esc(c.route||'')+'" placeholder="'+SHOP.ROUTE.name+'">'+
      '<label>Address <span class="muted">(for route navigation)</span></label><input id="eaddr" autocomplete="off" oninput="addrType(this)" value="'+esc(c.address||'')+'" placeholder="Start typing a street address…"><div id="eaddrSug" style="display:none;border:1px solid #ccc;border-top:none;max-height:180px;overflow:auto;background:#fff;border-radius:0 0 6px 6px"></div>'+
      '<label>Pickup / delivery notes</label><textarea id="ern">'+esc(c.routeNotes||'')+'</textarea>'+
      '<div class="grid2"><div><label>Route stop #</label><input id="estop" type="number" value="'+(c.stop||0)+'"></div><div><label style="margin-top:18px"><input type="checkbox" id="eap" '+(c.alwaysPickup?'checked':'')+' style="width:auto"> ★ Always on pickup manifest</label></div></div>'+
    '</div>'+
    '<label><input type="checkbox" id="eac" '+(c.isAccount?'checked':'')+(biz?'':' disabled')+' onclick="acctToggle(\'e\')" style="width:auto"> 🧾 A/R account customer — MONTHLY cycle: statement on the '+require('./usdates').nth(S().billingDay)+(SHOP.CARDS==='own'?'':' + card on file auto-charged')+(biz?'':' <span class="muted">🔒 manager+</span>')+'</label>'+
    '<div id="eAcctWrap" style="display:'+(c.isAccount?'':'none')+';margin:4px 0 4px 22px;border-left:3px solid #cfe0f5;padding-left:10px">'+
      (c.accountNo?'<div class="help" style="margin:2px 0"><b>🆔 Account #'+esc(String(c.accountNo))+'</b> — permanent, never changes</div>':'<div class="help" style="margin:2px 0">A permanent account # is assigned when you save.</div>')+
      '<label>Statement ATTN / contact</label><input id="eattn" value="'+esc(c.attn||'')+'" placeholder="e.g. the bookkeeper">'+
      '<label><input type="checkbox" id="esto" '+(c.statementOnly?'checked':'')+(biz?'':' disabled')+' style="width:auto"> ✉️ Statement ONLY — pays by check; never auto-charge a card'+(biz?'':' <span class="muted">🔒 manager+</span>')+'</label>'+
      '<label><input type="checkbox" id="esmail" '+(c.stmtMail?'checked':'')+(biz?'':' disabled')+' style="width:auto"> 📮 Mail my statement — print it to post, never email it'+(biz?'':' <span class="muted">🔒 manager+</span>')+'</label>'+
      '<label>Account # printed on the statement <span class="muted">(only if theirs must read differently)</span></label><input id="espot" maxlength="'+FORM_TEXT.spotId+'" autocomplete="off"'+(biz?'':' disabled')+' value="'+esc(c.spotId||'')+'" placeholder="'+(c.accountNo?esc(String(c.accountNo)):'their permanent account #')+'">'+
      (hasCardOnFile(c)?'<div class="help" style="margin:-2px 0 4px;color:#1d7a3e">💳 Card on file '+esc(payCardBrandMask(defaultCard(c)))+' — default is <b>pay at pickup/delivery</b> (charged each visit). This A/R flag makes it a monthly statement instead.</div>':'')+
    '</div>'+
    '<div id="eBillWrap" style="display:'+(c.isAccount?'none':'')+'"><label>🧾 Bills to another account <span class="muted">(joint billing — e.g. two people, one business account; what they owe goes on that account’s statement)</span></label><select id="ebt" '+(biz?'':'disabled')+'>'+'<option value="">— pays for themselves —</option>'+DB.customers.filter(function(x){ return x.id!==c.id && (c.billTo===x.id || (x.isAccount && !x.mergedInto)); }).map(function(x){ return '<option value="'+esc(x.id)+'" '+(c.billTo===x.id?'selected':'')+'>'+esc((x.business||(custListLabel(x))).trim())+(x.isAccount&&!x.mergedInto?'':' (not an account now)')+'</option>'; }).join('')+'</select></div>'+
    '<label><input type="checkbox" id="enr" '+(c.noRushCharge?'checked':'')+(biz?'':' disabled')+' style="width:auto"> Free rush — never add a rush charge for this customer'+(biz?'':' <span class="muted">🔒 manager+</span>')+'</label>'+
    '<div class="row" style="justify-content:space-between;align-items:center;margin-top:12px"><button class="btn" style="border-color:#1f5fa8;color:#1f5fa8" onclick="saveCustomer(\''+id+'\',\'bagtag\')" title="Save, then print an express Happy Bag tag with a scannable barcode">🏷️ Print bag tag</button><div><button class="back" onclick="closeModal()">Cancel</button> <button class="btn green" onclick="saveCustomer(\''+id+'\')">'+(isNew?'Save &amp; Select':'Save')+'</button></div></div>');
  renderEphones(); renderEReminders();
  if(isNew){ try{ var _named=(c.first||c.last||c.business); var _pn=document.querySelector('#ephones input'); var _tgt=(_named&&_pn)?_pn:document.getElementById(c.isBusiness?'ebn':'efirst'); if(_tgt) _tgt.focus(); }catch(e){} }
}
/* @customer @render — show/hide the account sub-fields as the "A/R account" box is ticked */
function acctToggle(pfx){ var cb=document.getElementById(pfx+'ac'), w=document.getElementById(pfx+'AcctWrap'); if(cb&&w) w.style.display=cb.checked?'':'none'; var bw=document.getElementById(pfx+'BillWrap'); if(cb&&bw) bw.style.display=cb.checked?'none':'';   }
/* @customer @render — the reminder-notes editor */
function renderEReminders(){ var box=document.getElementById('eReminders'); if(!box) return; var a=window.__erem||[];
  if(!a.length){ box.innerHTML='<p class="muted" style="margin:2px 0;font-size:13px">No reminders yet — add one if this customer needs a note shown every visit.</p>'; return; }
  box.innerHTML=a.map(function(t,i){ return '<div style="display:flex;gap:6px;align-items:flex-start;margin-top:4px"><textarea data-ri="'+i+'" oninput="window.__erem['+i+']=this.value" style="flex:1;min-height:44px">'+esc(t||'')+'</textarea><button type="button" class="back" title="Remove this reminder" style="padding:6px 10px" onclick="eRemDel('+i+')">✕</button></div>'; }).join('');
}
/* @customer @render — adds an empty reminder note to the customer editor and puts the cursor in it */
function eRemAdd(){ window.__erem=window.__erem||[]; window.__erem.push(''); renderEReminders(); var box=document.getElementById('eReminders'); if(box){ var tas=box.querySelectorAll('textarea'); if(tas.length){ try{ tas[tas.length-1].focus(); }catch(e){} } } }
/* @customer @render — removes one reminder note from the customer editor */
function eRemDel(i){ window.__erem=window.__erem||[]; window.__erem.splice(i,1); renderEReminders(); }
/* @customer @storage — the next permanent account number, reserved PAST every account this station can see */
function nextAccountNo(){ if(!S().acctSeq) S().acctSeq=1000; var n=(Number(S().acctSeq)||1000)+1;
  (DB.customers||[]).forEach(function(x){ var q=Number(x&&x.accountNo)||0; if(q>=n) n=q+1; });
  S().acctSeq=n; S()._t=hlcNow(); return n; }
/* @customer @route — 🗺️ address autocomplete on the customer editor */
function addrType(el){
  var q=(el.value||'').trim(); clearTimeout(window.__addrTimer);
  var box=document.getElementById('eaddrSug'); if(!box) return;
  var ready=(typeof syncOn==='function'&&syncOn())&&(typeof hubKey==='function'&&hubKey())&&(typeof SYNC!=='undefined'&&SYNC.apiBase);
  if(q.length<4 || !ready){ box.style.display='none'; box.innerHTML=''; return; }
  window.__addrTimer=setTimeout(function(){
    try{
      fetch(SYNC.apiBase+'/api/geocode?q='+encodeURIComponent(q),{headers:{'x-dcpos-key':hubKey()}})
        .then(function(r){ return r.json(); })
        .then(function(j){ var rs=(j&&j.results)||[]; box.innerHTML='';
          if(!rs.length){ box.style.display='none'; return; }
          rs.slice(0,5).forEach(function(s){ var d=document.createElement('div'); d.textContent=s.label;
            d.style.cssText='padding:8px 10px;cursor:pointer;border-bottom:1px solid #eee';
            d.onmouseover=function(){ d.style.background='#eef'; }; d.onmouseout=function(){ d.style.background=''; };
            d.onclick=function(){ el.value=s.label; box.style.display='none'; box.innerHTML=''; try{ el.focus(); }catch(e){} };
            box.appendChild(d); });
          box.style.display='block';
        }).catch(function(){ addrLookupDown(box); });
    }catch(e){ addrLookupDown(box); }
  },350);
}
/* @customer @route @error — the autocomplete could not ask the hub */
function addrLookupDown(box){ if(!box) return; box.innerHTML='<div class="muted" style="padding:6px 10px;font-size:12px">address lookup unavailable right now — type the full address, ending with the ZIP</div>'; box.style.display='block'; }
/* @customer — does this record have a REAL name */
function custNameOK(c){
  var hasLetter=function(v){ return /[a-z]/i.test(String(v||'')); };
  return !!(c && hasLetter(c.first) && hasLetter(c.last));
}
/* @customer @intake — the first-time confirm for an imported or nameless record */
function custBumper(cid){ var c=cust(cid), many=bmpMany(c); if(!c){ toast('Customer not found'); return; }
  var opt=function(list,cur){ return (list||[]).concat(cur&&(list||[]).indexOf(cur)<0?[cur]:[]).map(function(o){ return '<option '+(cur===o?'selected':'')+'>'+esc(o)+'</option>'; }).join(''); };
  var needCard=(c.needsCard && !(c.cards||[]).length);
  modal('<div style="text-align:center"><div style="font-size:34px">📋</div><h2 style="margin:.15em 0 0">First time with this customer</h2></div>'+
    (custNameOK(c)?'':'<div style="background:#fdecea;border:1px solid #f5b7b1;border-radius:8px;padding:8px 10px;margin:10px 0;font-size:13px">⚠️ <b>This customer has no contact name.</b> A first and last name are required — a company needs a point of contact too. Texts and statements read wrong without one.</div>')+
    '<div style="background:#fff8e6;border:1px solid #f0d488;border-radius:8px;padding:8px 10px;margin:10px 0;font-size:13px">Brought over from the old system — please <b>confirm their info</b> and <b>set how they like their clothes</b>. Takes 10 seconds.</div>'+
    (c.importNote?'<div style="background:#fdecea;border:1px solid #f5b7b1;border-radius:8px;padding:8px 10px;margin:0 0 10px;font-size:13px">⚠️ <b>'+esc(c.importNote)+'</b></div>':'')+
    (needCard?'<div style="background:#fdecea;border:1px solid #f5b7b1;border-radius:8px;padding:8px 10px;margin:0 0 10px;font-size:13px">💳 <b>Had a card on file in the old system'+(c.cardHint?' ('+esc(c.cardHint)+')':'')+'.</b> The card number doesn\'t transfer — collect a fresh one when they\'re here: <div style="margin-top:6px"><button class="btn" onclick="closeModal();addCardOnFile(\''+cid+'\')">💳 Set up card on file</button></div></div>':'')+
    '<div class="grid2"><div><label>First</label><input id="bmpF" value="'+esc(c.first||'')+'"></div><div><label>Last</label><input id="bmpL" value="'+esc(c.last||'')+'"></div></div>'+
    '<label>Phone</label><input id="bmpP" inputmode="tel" value="'+esc(fmtPhone(c.phone)||'')+'" onchange="bmpPhoneCheck()"><div id="bmpPmsg" class="muted" style="font-size:11px;line-height:16px;min-height:16px"></div>'+
    (((c.route||'').trim() && !(c.address||'').trim())?'<label>🏠 Address <span class="muted">(the route needs it)</span></label><input id="bmpA" placeholder="Street, city">':'')+
    (hasStarchSplit(c)?'<div class="help" style="margin-top:6px;background:#fff8e6;border:1px solid #e8cf94;padding:6px 8px;border-radius:6px">🌾 This customer has split starch — <b>'+esc(starchLabel(c))+'</b>. The Starch box below is ignored for them; change it under ✎ Edit customer.</div>':'')+
    '<div class="grid2" style="margin-top:6px"><div><label>Starch</label><select id="bmpSt">'+opt(S().starch,c.prefs&&c.prefs.starch)+'</select></div><div><label>Pants</label><select id="bmpPa">'+opt(S().pants,c.prefs&&c.prefs.pants)+'</select></div></div>'+
    '<div class="grid2"><div><label>Spotting</label><select id="bmpSp">'+opt(S().spotting,c.prefs&&c.prefs.spotting)+'</select></div><div><label>'+(many?'One more reminder <span class="muted">(their '+c.reminders.length+' stay':'Reminder <span class="muted">(pops at intake &amp; pickup')+')</span></label><input id="bmpR" maxlength="200" value="'+esc(many?'':(c.reminder||''))+'" placeholder="e.g. call before delivery"></div></div>'+
    (bmpAsk(c)?'<label style="margin-top:10px"><input type="checkbox" id="bmpT" style="width:auto"> 💬 Ask them: may we text you when it is ready? <b>Tick only for a yes.</b></label>':'')+
    '<div class="row" style="justify-content:space-between;margin-top:14px"><button class="back" onclick="custBumperSkip(\''+cid+'\')" title="Do it later — it will ask again next time">Skip for now</button><button class="btn green big" onclick="custBumperSave(\''+cid+'\')">✓ Looks good — save</button></div>');
}
/* @customer — several reminders, or a long one, do not fit the small box of the first-visit check: there the box adds one and changes none */
function bmpMany(c){ return !!c && ((c.reminders||[]).length>1 || String(c.reminder||'').length>200); }
/* @customer @sms — brought in from a file and never asked about texts: the first-visit check asks. A STOP is never asked about here */
function bmpAsk(c){ return !!c.noText && /^Not asked yet/.test(c.noTextReason||''); }
/* @customer — saves the first-visit check of an imported or nameless customer */
function custBumperSave(cid){ var c=cust(cid); if(!c){ closeModal(); return; }
  var _bf=(val('bmpF')||'').trim(), _bl=(val('bmpL')||'').trim();
  var _bw=custNameWhy(_bf,_bl); if(_bw){ toast(_bw); return; }
  var ph=(val('bmpP')||'').replace(/\D/g,'').slice(-10); var cur=String(c.phone||'').replace(/\D/g,'').slice(-10);
  var _kept=(c.phones||[]).filter(function(p){ var d=String(p.number||'').replace(/\D/g,'').slice(-10); return d!==cur && d!==ph; }).map(function(p){ return Object.assign({},p,{primary:false}); });
  { var _twins=custAggM.twinsMade(DB.customers, c, {first:_bf, last:_bl, isBusiness:c.isBusiness, business:c.business, phones:(ph && ph!==cur)?[{number:ph}].concat(_kept):(c.phones||[]), phone:(ph && ph!==cur)?ph:c.phone}, c.id);
    if(_twins.length){ var _tw=_twins[0], _typed=custAggM.twinPhones({phones:(ph && ph!==cur)?[{number:ph}].concat(_kept):(c.phones||[]), phone:(ph && ph!==cur)?ph:c.phone}), _sh=custAggM.twinPhones(_tw).filter(function(d){ return _typed.indexOf(d)>=0; })[0]||_tw.phone;
      toast('🔁 '+(custName(_tw)||((_tw.first||'')+' '+(_tw.last||'')).trim())+' '+(_sh?fmtPhone(_sh)+' ':'')+'is already a customer with this name and phone — one card per person. Change the phone, or ask the owner to merge the two (Admin → Customers → 🔀 Merge). Nothing was saved.'); return; } }
  c.first=_bf; c.last=_bl;
  if(ph && ph!==cur){ c.phone=ph; c.phones=[{id:(typeof phoneId==='function'?phoneId():uid()),number:ph,text:true,type:'unknown',label:'',primary:true}].concat(_kept); }
  setPrefs(c,{starch:val('bmpSt'),pants:val('bmpPa'),spotting:val('bmpSp')});
  var _rm=(val('bmpR')||'').trim().slice(0,200); if(!bmpMany(c)) c.reminder=_rm; else if(_rm){ if(c.reminders.length>=20){ toast('This customer already has 20 reminders. Change them under ✎ Edit customer.',true); return; } c.reminders=c.reminders.concat(_rm); c.reminder=c.reminders.join('\n\n'); }
  var _bt0=document.getElementById('bmpT'); if(_bt0 && _bt0.checked && bmpAsk(c)){ c.noText=false; c.noTextReason=''; logEvent('Texting turned ON', custName(c)+' · asked at the counter · by '+(empName()||'—')); }
  var _ba=(val('bmpA')||'').trim(); if(_ba) c.address=_ba.slice(0,160);
  var _left=String(c.importNote||'').split(' · ').filter(function(s){ var d=s.replace(/\D/g,''); return /^(Phone|E-mail) there: /.test(s) && !(ph && d.length>=7 && ph.slice(-d.length)===d); });
  if(_left.length){ var _rs=(bmpMany(c)?c.reminders:[c.reminder].filter(Boolean)).concat(_left); if(_rs.length<=20){ c.reminders=_rs; c.reminder=_rs.join('\n\n'); } }
  c.imported=false; if(c.importNote) c.importNote=''; c.reviewedAt=Date.now(); c._t=hlcNow();
  try{ if(typeof normCustPhones==='function') normCustPhones(c); }catch(e){}
  saveDB(); logEvent('Verified imported customer', custName(c)); if(ph && ph!==cur){ try{ autoCheckLines(c); }catch(e){} }     toast('✓ Saved — thanks!'); var _bt=window.__bumperThen; window.__bumperThen=null; if(_bt){ closeModal(); _bt(); } else customerCard(cid);
}
/* @customer — skips the first-visit check for now */
function custBumperSkip(cid){ window.__bumperSkip=window.__bumperSkip||{}; window.__bumperSkip[cid]=true; toast('Skipped — it\'ll ask again next time'); var _bt=window.__bumperThen; window.__bumperThen=null; if(_bt){ closeModal(); _bt(); } else customerCard(cid); }
/* @customer @storage @fact — customer form: saving it, and its link to the records (src/custform/03-save.js) */
/* @storage @customer — the ONE save path for BOTH new */
function saveCustomer(id, after){
  if(id==='__new'){
    var nfirst=titleName(clean(val('efirst')).trim()), nlast=titleName(clean(val('elast')).trim());
    var nBiz=!!(document.getElementById('ebiz')&&document.getElementById('ebiz').checked), nBus=titleName(clean(val('ebn')).trim());
    if(nBiz && !nBus){ toast('Enter the business name'); return; }
    var _wn=custNameWhy(nfirst,nlast); if(_wn){ toast(_wn); return; }
    if(!(Number(val('ems'))>0)){ toast('🏪 Pick their main store'); return; }
    var _key=nBiz?custKey(nBus,''):custKey(nfirst,nlast);
    var _dupes=(DB.customers||[]).filter(function(x){ return !x.mergedInto && (x.isBusiness?custKey(x.business,''):custKey(x.first,x.last))===_key; });
    ephSync();
    var _exact=custAggM.twinsOf(DB.customers, {first:nfirst, last:nlast, isBusiness:nBiz, business:nBus, phones:(window.__eph||[])}, null);
    if(_exact.length){ dupeCustomerPrompt(_exact, custNewRead(), true); return; }
    if(_dupes.length && !window.__newForce){ dupeCustomerPrompt(_dupes, custNewRead(), false); return; }
    window.__newForce=false;
    var nc={ id:uid(), first:nfirst, last:nlast, prefs:{}, reminders:[], balance:0, credit:0, needsPickup:false, createdAt:Date.now() };
    DB.customers.push(nc);
    window.__savedNewId=nc.id;
    return saveCustomer(nc.id, after);
  }
  const c=cust(id); if(!c) return;
  var _dropNew=function(){ if(window.__savedNewId===id){ var _ni=DB.customers.indexOf(c); if(_ni>=0) DB.customers.splice(_ni,1); window.__savedNewId=null; } };
  const first=clean(val('efirst')).trim(), last=clean(val('elast')).trim();
  const isBiz=!!(document.getElementById('ebiz')&&document.getElementById('ebiz').checked), business=clean(val('ebn')).trim();
  if(isBiz && !business){ toast('Enter the business name'); return; }
  var _whyEdit=custNameWhy(first,last); if(_whyEdit){ toast(_whyEdit); return; }
  if(!(Number(val('ems'))>0)){ toast('🏪 Pick their main store'); return; }
  ephSync();
  { var _badPh=null; (window.__eph||[]).forEach(function(p){ var d=String(p.number||'').replace(/\D/g,''); if(!d) return;
      if(d.length===11 && d.charAt(0)==='1') d=d.slice(1);
      if(d.length!==10) _badPh=_badPh||p.number; else p.number=d; });
    if(_badPh){ _dropNew(); toast('☎️ "'+_badPh+'" is not a 10-digit phone number — fix it before saving'); return; } }
  var _noPhBox=document.getElementById('enoph'), _anyPh=(window.__eph||[]).some(function(p){ return String(p.number||'').length===10; });
  var _hadPh=(c.phones||[]).some(function(p){ return String(p.number||'').replace(/[^0-9]/g,'').length>=10; }) || String(c.phone||'').replace(/[^0-9]/g,'').length>=10;
  if(!_anyPh && !(_noPhBox && _noPhBox.checked) && (window.__savedNewId===id || _hadPh)){ _dropNew(); toast('📞 Type their phone number — or tick 🚫 No phone number if they will not give one'); var _ph0=document.getElementById('ephn0'); if(_ph0) _ph0.focus(); return; }
  { var _twins=custAggM.twinsMade(DB.customers, c, {first:first, last:last, isBusiness:isBiz, business:business, phones:(window.__eph||[])}, c.id);
    if(_twins.length){ var _tw=_twins[0], _typed=custAggM.twinPhones({phones:(window.__eph||[])}), _sh=custAggM.twinPhones(_tw).filter(function(d){ return _typed.indexOf(d)>=0; })[0]||_tw.phone;
      _dropNew();
      toast('🔁 '+(custName(_tw)||((_tw.first||'')+' '+(_tw.last||'')).trim())+' '+(_sh?fmtPhone(_sh)+' ':'')+'is already a customer with this name and phone — one card per person. Change the phone, or ask the owner to merge the two (Admin → Customers → 🔀 Merge). Nothing was saved.'); return; } }
  var _em=(val('eemail')||'').replace(/[<>]/g,'').split(/[,;\s]+/).filter(Boolean).join(', '), _rn=(val('ern')||'').replace(/[<>]/g,'');
  if(_em.length>FORM_TEXT.email){ _dropNew(); toast('✉️ The e-mail addresses are '+_em.length+' characters together and the card holds '+FORM_TEXT.email+' — take one off. Nothing was saved.'); return; }
  if(_rn.length>FORM_TEXT.routeNotes){ _dropNew(); toast('🚚 The pickup / delivery notes are '+_rn.length+' characters and the card holds '+FORM_TEXT.routeNotes+' — make them shorter. Nothing was saved.'); return; }
  c.isBusiness=isBiz; c.business=business;
  c.first=first; c.last=last; c.email=_em;    
  var _phs=(window.__eph||[]).map(function(p){ return {id:p.id||phoneId(),number:digits10(p.number)?String(p.number).replace(/\D/g,''):'',label:(p.label||'').slice(0,10),text:p.text!==false,type:p.type||'unknown',primary:!!p.primary}; }).filter(function(p){ return p.number; }); if(_phs.length && !_phs.some(function(p){return p.primary;})) _phs[0].primary=true; c.phones=_phs; if(!_phs.length) c.phone=''; normCustPhones(c);
  { var _np=!_anyPh && !!(_noPhBox && _noPhBox.checked); if(_np!==!!c.noPhone) logEvent(_np?'No phone number':(_anyPh?'Phone number added':'No-phone tick removed'), (c.business||c.first+' '+c.last)+(_np?': the customer gave none':'')+' · by '+(empName()||'—')); c.noPhone=_np; }
  if(c.phoneFix){ delete c.phoneFix; logEvent('Phone number confirmed', custName(c)+' — the wrong-number flag is cleared'); }
  c.mainStore=Number(val('ems')); var _rs=isRouteStore(c.mainStore)||!!((c.route||'').trim()); setPrefs(c,{starch:val('est'),pants:val('epa'),spotting:val('esp'),shirt:val('esh'),jeans:val('eje'),starchSplit:val('esplit')});
  { var _rem=(window.__erem||[]).map(function(t){ return String(t||'').trim(); }).filter(Boolean); c.reminders=_rem; c.reminder=_rem.join('\n\n'); }
  c.attn=clean(val('eattn'));
  c.route=_rs?clean(val('ert')):''; c.address=_rs?clean(val('eaddr')):(c.address||''); c.routeNotes=_rs?_rn:''; c.stop=_rs?(Number(val('estop'))||0):0; c.alwaysPickup=_rs?!!(document.getElementById('eap')&&document.getElementById('eap').checked):false;
  var _tx=document.getElementById('etx'); if(_tx){ if(_tx.checked!==!!c.noText) logEvent('Texting '+(_tx.checked?'turned OFF':'turned ON'), c.first+' '+c.last+' · by '+(empName()||'—')); c.noText=_tx.checked; if(!_tx.checked) c.noTextReason=''; }
  if(can('customers')){ var _ea=document.getElementById('eac'); if(_ea && _ea.checked!==!!c.isAccount){ logEvent('Account status', c.first+' '+c.last+': '+(_ea.checked?'→ HOUSE ACCOUNT (no counter payment)':'→ regular')+' · by '+(empName()||'—')); c.isAccount=_ea.checked; }
    var _ebt=document.getElementById('ebt'); if(_ebt){ var _nbt=c.isAccount?'':String(_ebt.value||'');
      if(_nbt!==(c.billTo||'')){ var _pc=_nbt?cust(_nbt):null; logEvent('Joint billing', c.first+' '+c.last+': '+(_nbt?('bills to '+(_pc?(_pc.business||custName(_pc)):_nbt)):'pays for themselves')+' · by '+(empName()||'—')); c.billTo=_nbt||''; } } var _en=document.getElementById('enr'); if(_en && _en.checked!==!!c.noRushCharge){ logEvent('Free-rush flag', c.first+' '+c.last+': '+(_en.checked?'ON':'off')+' · by '+(empName()||'—')); c.noRushCharge=_en.checked; }
    var _esto=document.getElementById('esto'); if(_esto && _esto.checked!==!!c.statementOnly){ logEvent('Statement-only flag', (c.business||c.first+' '+c.last)+': '+(_esto.checked?'ON — pays by check, the monthly run must never touch a card':'off — card auto-charge allowed again')+' · by '+(empName()||'—')); c.statementOnly=_esto.checked; }
    var _esm=document.getElementById('esmail'); if(_esm && _esm.checked!==!!c.stmtMail){ logEvent('Statement by mail', (c.business||c.first+' '+c.last)+': '+(_esm.checked?'ON — the monthly run prints it to post, never emails it':'off — emailed again when there is an address')+' · by '+(empName()||'—')); c.stmtMail=_esm.checked; }
    var _esn=document.getElementById('espot'); if(_esn && c.isAccount) c.spotId=clean(_esn.value).trim();
    c.billMonthly=!!c.isAccount;
    if(c.isAccount && !c.accountNo){ c.accountNo=nextAccountNo(); logEvent('Account number', (c.business||c.first+' '+c.last)+' → #'+c.accountNo+' · by '+(empName()||'—')); }
  }
  var _added=(window.__savedNewId===id); window.__savedNewId=null;
  c._t=hlcNow(); saveDB(); logEvent(_added?'Customer added':'Customer edited', c.first+' '+c.last+(_added&&c.route?' · '+c.route:'')+(_added&&c.accountNo?' · Account #'+c.accountNo:'')); try{ autoCheckLines(c); }catch(e){} closeModal();
  if(after==='bagtag'){ printBagTag(id); return; }
  if(_added){ pickCustomer(id); return; }
  if(window.__requick){ const q=window.__requick; window.__requick=null; quickForm(q); } else { go(state.screen||'home', state.params||{}); } }
  return { editCustomer: editCustomer, saveCustomer: saveCustomer, ephAdd: ephAdd, ephDel: ephDel, ephPrimary: ephPrimary, ephFlag: ephFlag, ephSay: ephSay, ephCheck: ephCheck, ephLook: ephLook, bmpPhoneCheck: bmpPhoneCheck, phoneShapeWhy: phoneShapeWhy, renderEphones: renderEphones, acctToggle: acctToggle, eRemAdd: eRemAdd, eRemDel: eRemDel, renderEReminders: renderEReminders, custNameWhy: custNameWhy, custNameOK: custNameOK, custBumper: custBumper, custBumperSave: custBumperSave, custBumperSkip: custBumperSkip, addrType: addrType };
}
const STORES = require('./stores');
const SHOP = require('./shop');
const adminM = require('./admin');
const custAggM = require('../aggregates/customers');
const FORM_TEXT = { first: 60, last: 60, business: 100, email: 300  , attn: 80, route: 60, address: 200, routeNotes: 500, billTo: 64, spotId: 40  , noTextReason: 60, importNote: 200 };
const FORM_BOOL = ['isBusiness', 'noText', 'alwaysPickup', 'isAccount', 'statementOnly', 'noRushCharge', 'billMonthly', 'imported', 'stmtMail', 'noPhone'];
const PREFS = ['starch', 'pants', 'spotting', 'shirt', 'jeans', 'starchSplit'];
/* @customer @port */
function v1FormCust(c) {
  const ph = (c.phones || []).map(function (p, i) { return { id: 'ph_' + i, number: String(p.number || ''), label: p.label || '', text: p.text !== false, type: p.type || 'unknown', primary: !!p.primary }; });
  const prim = ph.filter(function (p) { return p.primary; })[0] || ph[0];
  const x = { id: c.id, first: c.first || '', last: c.last || '', business: c.business || '', isBusiness: !!c.isBusiness, email: c.email || '', phone: prim ? prim.number : '', phones: ph,
    mainStore: (c.store == null || c.store === '' || !isFinite(Number(c.store))) ? null : Number(c.store), prefs: Object.assign({}, c.prefs || {}), reminders: (c.reminders || []).slice(), reminder: (c.reminders || []).join('\n\n'),
    attn: c.attn || '', route: c.route || '', address: c.address || '', routeNotes: c.routeNotes || '', stop: c.stop || 0, alwaysPickup: !!c.alwaysPickup, noPhone: !!c.noPhone, noText: !!c.noText, noTextReason: c.noTextReason || '',
    isAccount: !!c.isAccount, billTo: c.billTo || '', spotId: c.spotId || '', textsOk: (c.textsOk || []).slice()  , statementOnly: !!c.statementOnly, stmtMail: !!c.stmtMail, noRushCharge: !!c.noRushCharge, billMonthly: !!c.billMonthly, balance: 0, credit: 0,
    imported: !!c.imported, importNote: c.importNote || '', needsCard: !!c.needsCard, cardHint: c.cardHint || '', cards: [] };
  if (c.accountNo) x.accountNo = c.accountNo; if (c.reviewedAt) x.reviewedAt = c.reviewedAt;
  Object.defineProperty(x, '__rem', { value: { list: JSON.stringify(x.reminders), one: x.reminder }, enumerable: false });
  if (c.mergedInto) x.mergedInto = c.mergedInto;
  if (c.phoneFix) { x.phoneFix = Object.assign({}, c.phoneFix); Object.defineProperty(x, '__hadFix', { value: true }); }
  return x;
}
/* @customer @input */
function v2Fields(x) {
  const out = {};
  Object.keys(FORM_TEXT).forEach(function (k) { out[k] = String(x[k] == null ? '' : x[k]).slice(0, FORM_TEXT[k]); });
  FORM_BOOL.forEach(function (k) { out[k] = !!x[k]; });
  out.stop = Math.max(0, Math.min(9999, Math.round(Number(x.stop) || 0)));
  out.store = x.mainStore == null ? '' : String(x.mainStore).slice(0, 8);
  const pr = {}; PREFS.forEach(function (k) { const v = String((x.prefs || {})[k] || '').trim(); if (v) pr[k] = v.slice(0, 60); }); out.prefs = pr;
  let rem = x.reminders || []; const r0 = x.__rem, flat = function (t) { return String(t || '').replace(/[\r\n]+/g, ''); };
  if (r0 && JSON.stringify(rem) === r0.list && flat(x.reminder).trim() !== flat(r0.one).trim()) rem = String(x.reminder || '').trim() ? [x.reminder] : [];
  out.reminders = rem.map(function (t) { return String(t || '').trim().slice(0, 500); }).filter(Boolean).slice(0, 20);
  out.phones = (x.phones || []).filter(function (p) { return String(p.number || '').replace(/\D/g, '').length >= 7; }).slice(0, 10).map(function (p) { const y = { number: String(p.number).replace(/\D/g, ''), text: p.text !== false, label: String(p.label || '').slice(0, 10), primary: !!p.primary }; if (p.type === 'landline') y.type = 'landline'; return y; });
  if (x.accountNo) out.accountNo = Math.round(Number(x.accountNo)) || 0;
  if (x.reviewedAt) out.reviewedAt = Math.round(Number(x.reviewedAt)) || 0;
  if (x.phoneFix || x.__hadFix) out.phoneFix = x.phoneFix ? { number: String(x.phoneFix.number || '').replace(/\D/g, '').slice(0, 15), ts: Math.max(0, Math.round(Number(x.phoneFix.ts) || 0)), why: String(x.phoneFix.why || '').slice(0, 80) } : null;
  return out;
}
/* @customer @fact @port */
function kitFor(customers, book, ctx) {
  const c0 = ctx || {}, b = book || {};
  const prefsM = require('./prefs');
  const settings = { stores: Object.keys(b.stores || {}).map(function (k) { return adminM.v1Store(b.stores[k]); }), routes: (b.routes && b.routes.length) ? b.routes.slice() : [SHOP.ROUTE.name],
    starch: ((b.prefLists && b.prefLists.starch) || prefsM.STARCH).slice(), pants: ((b.prefLists && b.prefLists.pants) || prefsM.PANTS).slice(), spotting: ((b.prefLists && b.prefLists.spotting) || prefsM.SPOTTING).slice(), billingDay: b.billingDay || 1 };
  const src = (customers || []).filter(function (c) { return !c.retired || c.mergedInto; }), cs = src.map(v1FormCust), was = Object.create(null);
  src.forEach(function (c) { was[c.id] = v2Fields(v1FormCust(c)); });
  const changes = function () {
    const facts = [];
    cs.forEach(function (x) {
      const now = v2Fields(x), old = was[x.id];
      if (!old) { const p = { custId: x.id }; Object.keys(now).forEach(function (key) { const v = now[key]; if (v === '' || v === false || v === 0 || (Array.isArray(v) && !v.length) || (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)) return; p[key] = v; }); if (!p.phones) p.phones = []; facts.push({ type: 'customer.created', key: x.id, payload: p }); was[x.id] = now; return; }
      const set = {}; Object.keys(now).forEach(function (key) { if (JSON.stringify(now[key]) !== JSON.stringify(old[key] == null ? (typeof now[key] === 'boolean' ? false : (Array.isArray(now[key]) ? [] : (typeof now[key] === 'object' ? {} : (typeof now[key] === 'number' ? 0 : '')))) : old[key])) set[key] = now[key]; });
      if (set.accountNo === 0) delete set.accountNo;
      const nm = function (y) { return String((y && ((y.isBusiness && y.business) || ((y.first || '') + ' ' + (y.last || '')).trim() || y.business)) || '—'); }, payer = function (id) { return id ? 'bills to ' + nm(cs.filter(function (y) { return y.id === id; })[0] || { business: id }) : 'pays for themselves'; }, own = function (key, type, words) { if (!(key in set)) return; const one = {}; one[key] = set[key]; delete set[key]; facts.push({ type: 'customer.edited', key: x.id, payload: { custId: x.id, set: one, log: { type: type, detail: (nm(x) + ' · ' + words(old[key]) + ' → ' + words(one[key])).slice(0, 300) } } }); };
      own('billTo', 'Joint billing', payer); own('spotId', 'Account # on the statement', function (s) { return s ? '“' + s + '”' : 'their permanent number'; }); was[x.id] = now;
      if (Object.keys(set).length) { facts.push({ type: 'customer.edited', key: x.id, payload: { custId: x.id, set: set } }); was[x.id] = now; }
    });
    return facts;
  };
  let newId = null;
  const k = kit({ DB: { customers: cs }, state: { params: {}, store: Number(c0.homeStore ? c0.homeStore() : 1) }, S: function () { return settings; }, window: c0.window, document: c0.document,
    modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, uid: c0.uid, can: c0.can, isOwner: c0.isOwner, empName: c0.empName, homeStore: c0.homeStore,
    pickCustomer: function (id) { newId = id; if (c0.done) c0.done(changes(), id); }, go: function () { if (c0.done) c0.done(changes(), null); },
    syncOn: c0.syncOn, fetch: c0.fetch, SYNC: c0.SYNC, hubKey: c0.hubKey,
    textsOk: c0.textsOk,     phoneLookup: c0.phoneLookup, autoCheckLines: c0.autoCheckLines,
    printBagTag: function (id) { if (c0.done) c0.done(changes(), id); if (c0.printBagTag) c0.printBagTag(id); },
    customerCard: function (id) { if (c0.done) c0.done(changes(), id); },
    addCardOnFile: function () { if (c0.toast) c0.toast('💳 Add the card from the customer card — 💳 Cards on file'); } });
  k.changes = changes; k.customers = cs;
  const W = c0.window || {}, bumpSave = k.custBumperSave;
  k.custBumperSave = function (cid) { const then = W.__bumperThen; if (then) W.__bumperThen = function () { if (c0.done) c0.done(changes(), null); then(); }; return bumpSave(cid); };
  k.bumpDue = function (cid) { const c = cs.filter(function (x) { return x.id === cid; })[0]; return !!c && !c.mergedInto && (c.imported || !k.custNameOK(c)) && !(W.__bumperSkip && W.__bumperSkip[cid]); };
  return k;
}
module.exports = { kit: kit, kitFor: kitFor, v1FormCust: v1FormCust, v2Fields: v2Fields };
