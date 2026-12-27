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
