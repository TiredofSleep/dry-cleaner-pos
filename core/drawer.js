'use strict';
function kit(env) {
  var S = env.S || function () { return { stores: [] }; }, DB = env.DB || { drawers: {} }, state = env.state || {}, can = env.can || function () { return false; }, denyMsg = env.denyMsg || function () {}, homeStore = env.homeStore || function () { return 1; }, rolePerms = env.rolePerms || function () { return []; }, screenLabel = env.screenLabel || function () { return 'Home'; }, cashSalesSince = env.cashSalesSince || function () { return 0; }, checksSince = env.checksSince || function () { return []; }, cardSalesSince = env.cardSalesSince || function () { return 0; }, drawerCloseSlip = env.drawerCloseSlip || function () { return ''; }, printText = env.printText || function () {}, toast = env.toast || function () {}, go = env.go || function () {}, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, logEvent = env.logEvent || function () {}, saveDB = env.saveDB || function () {}, hlcNow = env.hlcNow || function () { return 0; }, empName = env.empName || function () { return ''; }, pickupDue = env.pickupDue || function () { return 0; }, payPickup = env.payPickup || function () {}, closeDayAfterDrawer = env.closeDayAfterDrawer || function () {}, drawerProdAsk = env.drawerProdAsk || function () {}, window = env.window || {}, document = env.document || { getElementById: function () { return null; } }, val = env.val || function (id) { var el = document.getElementById(id); return el ? String(el.value == null ? '' : el.value) : ''; };
  var drawerExpected = env.drawerExpected || function (dr) { return Math.round(((Number(((dr || {}).open || {}).total) || 0) + cashSalesSince(homeStore(), ((dr || {}).open || {}).at || 0)) * 100) / 100; }, empRole = env.empRole || function () { return ''; }, redraw = env.redraw || function () {};
  var cashRoundNote = env.cashRoundNote || function () { return ''; }, cashOwed = env.cashOwed || function () { return null; },
  drawerOpenFloat = env.drawerOpenFloat || function (t) { return t; };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @order @report — a date as YYYY-MM-DD in the SHOP’s timezone */
function isoLocal(d){ return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @input @render — an ISO date to the US order a person reads */
function fmtDate(d){ if(!d) return ''; var s=String(d).slice(0,10).split('-'); return s.length===3?(s[1].replace(/^0+(?=\d)/,'')+'-'+s[2].replace(/^0+(?=\d)/,'')+'-'+s[0].slice(-2)):String(d); }
/* @order @report — today, in the shop’s timezone—the one string every date field, promise date and checklist bucket is keyed on */
function todayISO(){ const d=new Date(); return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @nav @screen @render — the title row with a way home on it */
function backBar(title){
  var st=state.navStack||[]; var prev=st.length?st[st.length-1]:null;
  var lbl=(prev && prev.screen && prev.screen!==state.screen) ? ('← '+screenLabel(prev.screen)) : '← Home';
  return '<div class="row between"><button class="back" onclick="goBack()">'+esc(lbl)+'</button><h2 style="margin:0">'+title+'</h2><span style="width:80px"></span></div>'; }
/* @money @drawer — the cash dialog */
function payCashCalc(cid){
  const due=pickupDue(cid); state.__cashDue=due; state.__cashOwed=cashOwed(cid); window.__cashChange=null; window.__cashGot=null;
  modal('<h2>💵 Cash</h2>'+
    '<p>Amount due: <b class="big-num">'+money(due)+'</b></p>'+cashRoundNote(cid)+
    '<label>Cash received</label><input id="cashin" inputmode="decimal" autofocus oninput="cashCalc()" placeholder="e.g. 20.00" style="font-size:22px;padding:12px">'+
    '<div class="row" style="flex-wrap:wrap;margin-top:8px">'+cashQuickButtons(due)+'</div>'+
    '<div id="changeBox" class="muted" style="text-align:center;margin-top:14px;font-size:16px">Enter cash received to see the change</div>'+
    '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green big" id="cashDone" onclick="cashDone(\''+cid+'\')">Complete ▶</button></div>');
  const e=document.getElementById('cashin'); if(e) e.focus();
}
/* @money @drawer — the quick cash buttons at payment */
function cashQuickButtons(due){
  const seen={}; const out=[];
  function add(label,v){ v=Math.round(v*100)/100; if(v<due-0.001) return; const k=v.toFixed(2); if(seen[k]) return; seen[k]=1; out.push('<button class="back" onclick="setCash('+v+')">'+label+'</button>'); }
  add('Exact '+money(due),due);
  const nd=Math.ceil(due-0.0001); add('$'+nd,nd);
  [5,10,20,50,100].forEach(function(b){ add('$'+b,b); });
  return out.join(' ');
}
/* @money @drawer — put a quick-button amount in the cash box and work out the change */
function setCash(v){ const e=document.getElementById('cashin'); if(e) e.value=Number(v).toFixed(2); cashCalc(); }
/* @money @drawer — turn what the counter typed into the cash actually received */
function cashParse(raw,due){ raw=String(raw==null?'':raw).trim(); if(!raw) return 0;
  if(raw.indexOf('.')>=0) return parseFloat(raw)||0;
  var n=parseInt(raw,10); if(!isFinite(n)||n<0) return 0;
  var cents=Math.round(n)/100, dollars=n;
  if(cents>=due-0.001) return cents;
  if(dollars>=due-0.001) return dollars;
  return cents; }
/* @money @drawer */
function tenderDue(got){ const due=state.__cashDue||0, ow=state.__cashOwed; if(ow==null) return due; const r=moneyM.cashTendered(Math.round(ow*100), Math.round(got*100), { payCents: Math.round(due*100), roundCents: Math.round((due-ow)*100) }); return r.payCents/100; }
/* @money @drawer — show the change due, or how much is still short, as the cash received is typed */
function cashCalc(){
  const due=state.__cashDue||0; const raw=val('cashin'); const got=cashParse(raw,due);
  const box=document.getElementById('changeBox'), done=document.getElementById('cashDone'); if(!box) return;
  if(!raw){ box.className='muted'; box.innerHTML='Enter cash received to see the change'; if(done){done.disabled=false;done.style.opacity=1;} return; }
  const eff=tenderDue(got), ch=Math.round((got-eff)*100)/100; box.className='';
  if(ch<0){ box.innerHTML='<span style="color:#c0392b;font-weight:800;font-size:20px">Short '+money(-ch)+'</span><br><span class="muted">received '+money(got)+' of '+money(due)+'</span>'; if(done){done.disabled=true;done.style.opacity=.5;} }
  else { box.innerHTML='<span style="color:#2e8b57;font-weight:800;font-size:34px">'+moneyM.changeWords(Math.round(ch*100),Math.round(got*100))+'</span><br><span class="muted">cash '+money(got)+' · due '+money(eff)+'</span>'+(Math.abs(eff-due)>0.001?'<br><span class="pk-round-off" style="font-weight:700">🪙 No rounding — taken to the cent, so the change needs no pennies from the drawer</span>':''); if(done){done.disabled=false;done.style.opacity=1;} }
}
/* @money @drawer — finish a cash payment and record the change given */
function cashDone(cid){ const got=cashParse(val('cashin'),state.__cashDue||0), due=tenderDue(got); if(got<due-0.001){ toast('Cash received is less than the total'); return; } window.__cashGot=got; window.__cashChange=Math.round((got-due)*100)/100; payPickup(cid,'Cash'); }
var DENOMS=[['100','$100',100],['50','$50',50],['20','$20',20],['10','$10',10],['5','$5',5],['1','$1',1],['q','25¢ quarter',0.25],['d','10¢ dime',0.10],['n','5¢ nickel',0.05],['p','1¢ penny',0.01]];
/* @money @drawer — the float every drawer starts the day with */
function drawerFloatTarget(){ var v=Number((S()||{}).drawerFloat)||0; return v>0?Math.round(v*100)/100:SHOP.DRAWER_FLOAT; }
/* @money @drawer @settings */
function drawerBase(counted){ var t=drawerFloatTarget(), w=Number((S()||{}).drawerFloatWas)||0; return (w>0 && w<t && Math.round((Number(counted)||0)*100)<Math.round(t*100)) ? w : t; }
/* @money @drawer @render */
function drawerBaseSay(counted){ var b=money(drawerBase(counted)); return Number((S()||{}).drawerFloatWas)>0 ? '<span id="dfloat">'+b+'</span>' : b; }
/* @money @drawer @render */
function drawerStartNote(){ var s=S()||{}, t=drawerFloatTarget(), w=Number(s.drawerFloatWas)||0, a=Number(s.drawerFloatAt)||0; if(!w&&!a) return '';
  return '<p class="help" id="dstart">💵 The start saved for this drawer is <b>'+money(t)+'</b>. '+((w||a)>t?'It begins at the next check-out: the difference goes in that deposit.':'It begins at the first check-out that counts '+money(t)+' or more; until then the drawer goes back to '+money(w||a)+'.')+'</p>'; }
/* @money @drawer — the cash to pull at check-out */
function drawerPull(counted){ var over=Math.round((Number(counted)||0)*100)-Math.round(drawerBase(counted)*100); return over>0?Math.floor(over/100):0; }
/* @money @drawer */
function drawerStartFloat(){ var t=Number((S()||{}).drawerFloatAt)||drawerFloatTarget(), f=Number(drawerOpenFloat(t)); return (f>=t && f<t+1)?Math.round(f*100)/100:t; }
/* @money @drawer — today's drawer key for this station's own store, never the store the screen is viewing */
function drawerKey(){ return homeStore()+'|'+todayISO(); }
/* @money @drawer — the newest OPEN drawer at a store, or nothing */
function getOpenDrawer(store){ store=(store!=null?store:homeStore()); var pre=store+'|', best=null; Object.keys(DB.drawers||{}).forEach(function(k){ if(k.indexOf(pre)===0){ var d=DB.drawers[k]; if(d && d.status==='open' && (!best || ((d.open&&d.open.at)||0)>((best.open&&best.open.at)||0))) best=d; } }); return best; }
/* @money @drawer — is there an open drawer here at all */
function drawerCheckedIn(){ return !!getOpenDrawer(homeStore()); }
/* @money @drawer — the drawer’s store, named the short way a person says it out loud */
function drawerStoreName(){ var st=storeById(homeStore())||{}; return (String(st.name||'').split('–').pop().trim())||('store '+homeStore()); }
/* @money @drawer — at clock-out, remind someone who can close a drawer that it is still checked in */
function drawerClockoutReminder(emp){ if(!drawerCheckedIn()) return;
  var _ok=emp && (emp.role==='owner' || (emp.perms&&emp.perms.drawer===true) || rolePerms(emp.role).indexOf('drawer')>=0);
  if(!_ok) return;
  modal('<div style="text-align:center"><div style="font-size:44px">💵</div><h2 style="margin:.3em 0">Drawer is still checked in</h2><p style="font-size:16px;line-height:1.4">The <b>'+esc(drawerStoreName())+'</b> drawer is open. <b>Closing out prints the deposit slip</b> — cash to pull + the checks, for the envelope.<br><span class="muted">Leaving it open is fine too — it stays open until someone checks it out.</span></p><div class="row" style="justify-content:center;margin-top:14px;gap:8px"><button class="back" onclick="closeModal()">Leave it open</button><button class="btn green big" onclick="closeModal();loginThen(\'drawer\')">🔒 Close out + deposit slip ▶</button></div></div>'); }
/* @money @drawer — add a drawer count up from its denominations */
function countTotal(counts){ let t=0; DENOMS.forEach(d=>t+=(Number((counts||{})[d[0]])||0)*d[2]); return Math.round(t*100)/100; }
/* @money @drawer @permission */
function drawerCanMatch(){ var r=empRole(); return can('drawer') && (r==='owner' || r==='manager'); }
/* @money @drawer @invariant */
function drawerMatchRefused(exp, shown){ var ec=Math.round(exp*100), why='';
  if(ec<0) why='This drawer gave out '+money(-exp)+' more cash than it held — count it by hand, then Check out.';
  else if(!Number.isSafeInteger(shown)) why='This drawer should hold '+money(exp)+' — count to it and tap again.';
  else if(shown!==ec) why='This drawer '+(ec>shown?'took '+money((ec-shown)/100)+' more':'gave out '+money((shown-ec)/100))+' since — it should now hold '+money(exp)+'. Count to it and tap again.';
  if(!why) return false; toast(why); redraw(); return true; }
/* @screen @money @drawer — count the drawer */
function renderDrawer(){
  if(!can('drawer')) return backBar('💵 Cash Drawer')+'<div class="panel"><p>🔒 The cash drawer is for <b>managers and owners</b>.'+(state.employeeId?' Ask a manager to check it in/out.':' Clocking out signs you out first — enter your PIN to open it.')+'</p>'+
    '<div class="row mid" style="margin-top:10px"><button class="btn green big" onclick="loginThen(\'drawer\')">🔑 Enter your PIN</button></div></div>';
  state.drawerCounts=state.drawerCounts||{};
  const open=getOpenDrawer(homeStore()); const st=storeById(homeStore())||S().stores[0]; const nm=(st.name.split('–')[1]||st.name).trim();
  let h=backBar('💵 Cash Drawer');
  h+='<div class="panel"><div class="row between"><h2 style="margin:0">'+esc(nm)+'</h2>'+(open?'<span class="pill asm">OPEN</span>':'<span class="pill ready">not checked in</span>')+'</div>';
  var _opKeys=Object.keys(DB.drawers||{}).filter(function(k){ return k.indexOf(homeStore()+'|')===0 && DB.drawers[k] && DB.drawers[k].status==='open'; }).sort();
  if(_opKeys.length>1){ var _newest=_opKeys.reduce(function(a,b){ return (((DB.drawers[a].open||{}).at)||0)>=(((DB.drawers[b].open||{}).at)||0)?a:b; });
    h+='<div style="background:#fdeaea;border:2px solid #c0392b;border-radius:8px;padding:11px;margin-top:10px"><b style="color:#b5302a">⛔ '+_opKeys.length+' drawers are open for this store — there should only ever be ONE.</b><p class="help" style="margin:4px 0 6px">The count below checks out the <b>current</b> drawer. The stale ones were never counted out — close them here; that records <b>no shortage</b> (their cash was handled outside this drawer).</p>';
    _opKeys.forEach(function(k){ if(k===_newest) return; var d=DB.drawers[k];
      h+='<div class="row between" style="align-items:center;margin-top:4px"><span>🗓 opened <b>'+esc(k.split('|')[1]||'?')+'</b> by '+esc((d.open||{}).by||'—')+'</span><button class="btn" onclick="drawerAdminClose(\''+k+'\')">🧹 Close stale (no shortage)</button></div>'; });
    h+='</div>'; }
  if(open){ var since=(open.open&&open.open.at)||Date.now();
    var _xp=drawerExpected(open), _xs=(open.open&&open.open.at)||0, _xc=checksSince(homeStore(),_xs), _xt=Math.round(_xc.reduce(function(s,c){return s+c.amount;},0)*100)/100;
    h+='<div id="dexpect" style="margin:12px 0;padding:12px 14px;border:2px solid #1f5fa8;border-radius:8px"><div style="font-size:26px;font-weight:800">This drawer should hold '+money(_xp)+'</div><div style="font-size:16px;margin-top:4px">Deposit: <b>'+money(drawerPull(_xp))+'</b> cash (the whole dollars above the '+money(drawerBase(_xp))+' float — the coins stay in the drawer) + <b>'+_xc.length+' check'+(_xc.length!==1?'s':'')+'</b> ('+money(_xt)+')</div>'+
      (_xp<0?'<div style="font-size:16px;margin-top:6px;color:#c0392b;font-weight:700">It gave out more cash than it held — count it by hand.</div>':'')+
      (drawerCanMatch()&&_xp>=0?'<div class="row" style="margin-top:10px;align-items:center;gap:10px;flex-wrap:wrap"><button class="btn green big" onclick="checkOutDrawerMatched('+Math.round(_xp*100)+')">✓ Counted — it matches</button><span class="help">closes the drawer at '+money(_xp)+', balanced, and prints the deposit slip</span></div>':'')+'</div>';
    h+='<p class="help">Open since <b>'+esc(fmtDate(isoLocal(new Date(since))))+'</b> by '+esc(open.open.by||'—')+' — it stays open until you check it out (no daily re-count; over/short covers the whole period). Count it to check out. <b>Tip:</b> type a qty, press <b>Tab</b> for the next box.</p>';
    
 }
  else { var _sf=drawerStartFloat(), _st=Number((S()||{}).drawerFloatAt)||drawerFloatTarget()  , _sc=Math.round((_sf-_st)*100); h+='<p class="help">Count the drawer to open it. '+(_sc>0?'It opens at <b>'+money(_sf)+'</b> — the '+money(_st)+' float and the '+_sc+'¢ in coins the last check-out left in it':'It always opens at the '+money(_st)+' float')+'; your count is the morning double-check, and anything off is flagged. Pickups need an open drawer as the calculator for that set. <b>Tip:</b> type a qty, press <b>Tab</b> for the next box.</p>'; }
  h+=drawerStartNote();
  h+='<div style="display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start">';
  [['Bills',0,6],['Coins',6,DENOMS.length]].forEach(function(grp){
    h+='<div style="flex:1;min-width:236px"><table style="margin:0"><tr><th>'+grp[0]+'</th><th>Qty</th><th class="right">Subtotal</th></tr>';
    DENOMS.slice(grp[1],grp[2]).forEach(function(d,k){ var idx=grp[1]+k; var q=Number(state.drawerCounts[d[0]])||0;
      h+='<tr><td>'+d[1]+'</td><td><input id="dq_'+d[0]+'" type="number" min="0" inputmode="numeric" style="width:78px" value="'+(state.drawerCounts[d[0]]||'')+'" oninput="drawerInput(\''+d[0]+'\',this.value)"'+(idx===0?' autofocus':'')+'></td><td class="right"><span id="dsub_'+d[0]+'">'+money(q*d[2])+'</span></td></tr>'; });
    h+='</table></div>';
  });
  h+='</div>';
  h+='<tr style="font-weight:800;border-top:2px solid #1f5fa8"><td>Total counted</td><td></td><td class="right"><span id="dtot">'+money(countTotal(state.drawerCounts))+'</span></td></tr></table>';
  if(open){ const _since=(open.open&&open.open.at)||0; const cs=cashSalesSince(homeStore(),_since); const chks=checksSince(homeStore(),_since); const chkTot=Math.round(chks.reduce(function(s,c){return s+c.amount;},0)*100)/100; const exp=drawerExpected(open); const tot=countTotal(state.drawerCounts); const os=Math.round((tot-exp)*100)/100;
    h+='<p>Expected = opening '+money(open.open.total)+(open.open.counted!=null&&Math.abs(open.open.counted-open.open.total)>=0.005?' (this morning it counted '+money(open.open.counted)+')':'')+' + cash sales '+money(cs)+' = <b>'+money(exp)+'</b><br>Counted <b><span id="dtot2">'+money(tot)+'</span></b> → <b id="dovershort" style="color:'+(Math.abs(os)<0.005?'#2e8b57':'#c0392b')+'">'+(Math.abs(os)<0.005?'balanced':(os>=0?'over ':'short ')+money(Math.abs(os)))+'</b></p>';
    h+='<p class="help">🧾 Check-out pulls <b id="dpull">'+money(drawerPull(tot))+'</b> cash — the whole dollars counted above the '+drawerBaseSay(tot)+' float; the coins stay, so the drawer starts tomorrow at <b id="dleft">'+money(Math.round((tot-drawerPull(tot))*100)/100)+'</b> — + <b>'+chks.length+' check'+(chks.length!==1?'s':'')+'</b> ('+money(chkTot)+') for the deposit; the slip prints for the envelope. Over/short above is what tells us money is missing.</p>';
    h+='<div class="row" style="justify-content:flex-end"><button class="btn red big" onclick="checkOutDrawer()">Check out (close + print deposit slip)</button></div>'; }
  else { h+='<div class="row" style="justify-content:flex-end"><button class="btn green big" onclick="checkInDrawer()">Check in (open)</button></div>'; }
  h+='</div>'; return h;
}
/* @money @drawer — one denomination's count typed in, with its line and the drawer total redrawn */
function drawerInput(key,value){ state.drawerCounts=state.drawerCounts||{}; state.drawerCounts[key]=Math.max(0,Number(value)||0);
  const d=DENOMS.find(x=>x[0]===key); const sub=document.getElementById('dsub_'+key); if(sub&&d) sub.textContent=money(state.drawerCounts[key]*d[2]);
  const tot=countTotal(state.drawerCounts); const te=document.getElementById('dtot'); if(te) te.textContent=money(tot); const te2=document.getElementById('dtot2'); if(te2) te2.textContent=money(tot);
  const dr=getOpenDrawer(homeStore()); const oe=document.getElementById('dovershort'); if(dr&&oe){ const exp=drawerExpected(dr); const os=Math.round((tot-exp)*100)/100; oe.textContent=(Math.abs(os)<0.005?'balanced':(os>=0?'over ':'short ')+money(Math.abs(os))); oe.style.color=Math.abs(os)<0.005?'#2e8b57':'#c0392b'; var pe=document.getElementById('dpull'); if(pe) pe.textContent=money(drawerPull(tot)); var fe=document.getElementById('dfloat'); if(fe) fe.textContent=money(drawerBase(tot)); var le=document.getElementById('dleft'); if(le) le.textContent=money(Math.round((tot-drawerPull(tot))*100)/100); }
}
/* @drawer @money — open today's drawer at the float after the morning count, flagged when the count is off */
function checkInDrawer(){ if(!can('drawer')){ denyMsg(); return; }
  if(STORES.routeStoreId!=null && homeStore()===STORES.routeStoreId){ toast('🚐 Store '+STORES.routeStoreId+' is the route — it has no drawer. Route cash goes through the '+STORES.name(STORES.routeCounter)+' drawer.'); return; }
  if(getOpenDrawer(homeStore())){ toast('A drawer is already open for this store — check it out first'); go('home'); return; } const tot=countTotal(state.drawerCounts); var __ft=drawerStartFloat(), __off=Math.round((tot-__ft)*100)/100;
  if(!(tot>0)){ toast('💵 Count the drawer first: enter the bills and coins, then press Check in'); return; }
  DB.drawers=DB.drawers||{}; var key=drawerKey(); if(DB.drawers[key]) key=key+'|'+Date.now(); DB.drawers[key]={status:'open',_t:hlcNow(),open:{by:empName()||'—',at:Date.now(),total:__ft,counted:tot,counts:Object.assign({},state.drawerCounts)}}; state.drawerCounts={}; saveDB();
  var __flag=Math.abs(__off)<1?'':((__off<0?'SHORT ':'OVER ')+money(Math.abs(__off)));
  var __small=(!__flag && Math.abs(__off)>=0.005)?(money(Math.abs(__off))+(__off<0?' short':' over')):'';
  logEvent('Drawer check-in', 'opened at the '+money(__ft)+' float · morning count '+money(tot)+(__flag?' — '+__flag+' (flagged)':(__small?' · '+__small+' (under $1, not flagged)':' ✓')));
  toast(__flag?('⚠️ Drawer opened at '+money(__ft)+'. Your count, '+money(tot)+', is '+__flag.toLowerCase()+'. Flagged for the manager.'):(__small?('💵 Drawer opened at '+money(__ft)+'. Your count, '+money(tot)+', is '+__small+' — under $1, not flagged.'):('💵 Drawer opened at '+money(__ft)+'. Your count matches.'))); go('home'); }
/* @drawer @money @print — check the drawer out */
function checkOutDrawer(matched, shown){ if(!can('drawer')){ denyMsg(); return; } matched=(matched===true); if(matched && !drawerCanMatch()){ denyMsg(); return; } const dr=getOpenDrawer(homeStore()); if(!dr){ toast('No open drawer'); return; } var since=(dr.open&&dr.open.at)||0;
  const exp=drawerExpected(dr); if(matched&&drawerMatchRefused(exp,shown)) return; const tot=matched?exp:countTotal(state.drawerCounts); const cs=cashSalesSince(homeStore(),since); const chks=checksSince(homeStore(),since); const chkTot=Math.round(chks.reduce(function(s,c){return s+c.amount;},0)*100)/100; const cardTot=cardSalesSince(homeStore(),since); const os=Math.round((tot-exp)*100)/100;
  dr.status='closed'; dr._t=hlcNow(); dr.close={by:empName()||'—',at:Date.now(),total:tot,counts:matched?{}:Object.assign({},state.drawerCounts),cashSales:cs,checksCount:chks.length,checkTotal:chkTot,cardTotal:cardTot,expected:exp,overShort:os,pullCash:drawerPull(tot),leaveFloat:Math.round((tot-drawerPull(tot))*100)/100,openedAt:since,target:drawerBase(tot)};    
  if(matched) dr.close.matched=true; var _kept=state.drawerCounts; state.drawerCounts={}; var _saved=saveDB();
  if(matched && _saved!==true){ state.drawerCounts=_kept; dr.status='open'; delete dr.close; if(_saved!==false) toast('This drawer may still be open — its close was not confirmed, nothing printed. Look at the Drawer screen before you close it again.'); return; }
  logEvent('Drawer check-out', 'counted '+money(tot)+(matched?' (counted to the expected amount)':'')+' exp '+money(exp)+' '+(os>=0?'over ':'short ')+money(Math.abs(os))+' · pull '+money(dr.close.pullCash)+' cash (leaves '+money(dr.close.leaveFloat)+') + '+chks.length+' check(s) + '+money(cardTot)+' cards');
  try{ printText(drawerCloseSlip(dr,cs,chks,chkTot,cardTot,tot,exp,os,since),'receipt',homeStore(),''); }catch(e){}
  toast('🧾 Deposit slip printing · '+(matched?'Counted to the expected '+money(exp)+' ✓':(Math.abs(os)<0.005?'Balanced ✓':((os>=0?'Over ':'Short ')+money(Math.abs(os)))))); go('home');
  try{ if(window.__closeDay && (Date.now()-(window.__closeDay.at||0))<30*60000){ closeDayAfterDrawer(); } else { window.__closeDay=null; drawerProdAsk(); } }catch(e){} }
  return { payCashCalc: payCashCalc, cashQuickButtons: cashQuickButtons, setCash: setCash, cashParse: cashParse, cashCalc: cashCalc, cashDone: cashDone, DENOMS: DENOMS, drawerFloatTarget: drawerFloatTarget, drawerPull: drawerPull, getOpenDrawer: getOpenDrawer, drawerCheckedIn: drawerCheckedIn, drawerStoreName: drawerStoreName, drawerClockoutReminder: drawerClockoutReminder, countTotal: countTotal, renderDrawer: renderDrawer, drawerInput: drawerInput, checkInDrawer: checkInDrawer, checkOutDrawer: checkOutDrawer };
}
const SHOP = require('./shop');
const STORES = require('./stores');
const reportsM = require('./reports');
const moneyM = require('../aggregates/money');
const KEYS = ['100', '50', '20', '10', '5', '1', 'q', 'd', 'n', 'p'];
/* @money — dollars to whole cents, junk as 0 */
function cents(d) { return Math.round((Number(d) || 0) * 100); }
/* @drawer @clock — a moment as the local YYYY-MM-DD a drawer is keyed by */
function dayOf(ts) { const d = new Date(ts || 0), p2 = function (n) { return String(n).padStart(2, '0'); }; return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
/* @drawer @fact — the bills and coins as a fact carries them */
function countsOf(c) { const o = {}; KEYS.forEach(function (k) { const n = Number((c || {})[k]); if (n > 0) o[k] = Math.min(100000, n); }); return o; }
/* @drawer @port */
function v1Drawers(drawers, nameOf) {
  const out = {};
  (drawers || []).slice().sort(function (a, b) { return (a.openedAt || 0) - (b.openedAt || 0); }).forEach(function (d) {
    let key = Number(d.store) + '|' + dayOf(d.openedAt); if (out[key]) key += '|' + d.openedAt;
    const x = { status: d.open ? 'open' : 'closed', open: { by: (nameOf && d.openedBy ? nameOf(d.openedBy) : '') || '—', at: d.openedAt, total: d.float / 100, counted: d.morningCount / 100, counts: Object.assign({}, d.openCounts || {}) }, _v2: d.id };
    if (!d.open) x.close = { by: (nameOf && d.closedBy ? nameOf(d.closedBy) : '') || '—', at: d.closedAt, total: d.counted / 100, counts: Object.assign({}, d.counts || {}), expected: d.expected / 100, overShort: d.overShort / 100, pullCash: d.pull / 100, leaveFloat: d.leaves / 100 };
    if (!d.open && d.target != null) x.close.target = d.target / 100;
    if (d.rounding) x.rounding = d.rounding / 100;
    out[key] = x;
  });
  return out;
}
/* @drawer @money @settings */
function startOf(book, drawers, st) {
  const own = ((book && book.drawerFloats) || {})[String(st)]; if (own == null) return {};
  const out = { drawerFloat: own / 100 }, mine = drawers.filter(function (d) { return d && Number(d.store) === st; }), newest = function (list, k) { return list.reduce(function (a, d) { return !a || (d[k] || 0) >= (a[k] || 0) ? d : a; }, null); };
  const now = newest(mine.filter(function (d) { return d.open; }), 'openedAt'), last = now ? null : newest(mine.filter(function (d) { return !d.open; }), 'closedAt');
  const held = now ? Math.floor((now.float || 0) / 100) : last ? Math.floor((last.target != null ? last.target : (last.leaves || 0)) / 100) : 0;
  if (held > 0 && held * 100 !== own) out[now ? 'drawerFloatWas' : 'drawerFloatAt'] = held;
  return out;
}
/* @drawer @fact @port */
function kitFor(book, orders, customers, money, till, ctx) {
  const c0 = ctx || {}, st = Number(c0.store) || 1, settings = reportsM.v1Settings(book), drawers = (money && money.drawers) || [];
  Object.assign(settings, startOf(book, drawers, st));
  if (!settings.stores.some(function (s) { return Number(s.id) === st; })) settings.stores.push({ id: st, name: String(c0.storeName || ('Store ' + st)) });
  let rk = null; const rkOf = function () { return rk || (rk = reportsM.kitFor(book, orders, customers, money, till, {}, { store: st, who: c0.empName ? c0.empName() : '' })); };
  const DB = { drawers: v1Drawers(drawers, c0.nameOf) }, was = Object.create(null); Object.keys(DB.drawers).forEach(function (k) { was[k] = DB.drawers[k].status; });
  const saveDB = function () { const facts = [];
    Object.keys(DB.drawers).forEach(function (k) { const d = DB.drawers[k], s = String(k.split('|')[0]);
      if (!(k in was) && d.status === 'open' && d.open) facts.push({ type: 'drawer.opened', key: s, payload: { store: s, float: cents(d.open.total), counted: cents(d.open.counted), counts: countsOf(d.open.counts) } });
      else if (was[k] === 'open' && d.status === 'closed' && d._v2 && d.close) facts.push({ type: 'drawer.closed', key: s, payload: Object.assign({ store: s, openedId: d._v2, counted: cents(d.close.total), counts: countsOf(d.close.counts) }, d.close.matched === true ? { matched: true } : {}, d.close.target > 0 ? { target: cents(d.close.target) } : {}) });    
      was[k] = d.status; });
    if (facts.length && c0.onSave) return c0.onSave(facts); };
  const cashSince = function (store, since) { const d = drawers.filter(function (x) { return x.open && Number(x.store) === Number(store) && x.openedAt === since; })[0]; return d ? (d.cashIn - d.cashOut) / 100 : rkOf().cashSalesSince(store, since); };
  const expectedOf = function (dr) { const d = drawers.filter(function (x) { return x.id === (dr && dr._v2); })[0]; return d ? moneyM.drawerExpected(d) / 100 : Math.round(((Number(((dr || {}).open || {}).total) || 0) + cashSince(st, ((dr || {}).open || {}).at || 0)) * 100) / 100; };
  return kit({ S: function () { return settings; }, DB: DB, state: c0.state || {}, homeStore: function () { return st; }, can: c0.can, empName: c0.empName, empRole: c0.empRole, drawerExpected: expectedOf, redraw: c0.redraw, rolePerms: c0.rolePerms, screenLabel: function () { return 'Home'; },
    drawerOpenFloat: function (t) { return moneyM.drawerCarry(drawers, st, cents(t)) / 100; },
    denyMsg: c0.denyMsg, cashSalesSince: cashSince, checksSince: function (s, since) { return rkOf().checksSince(s, since); }, cardSalesSince: function (s, since) { return rkOf().cardSalesSince(s, since); },
    drawerCloseSlip: function () { const k = rkOf(); return k.drawerCloseSlip.apply(null, arguments); }, printText: c0.printText, toast: c0.toast, go: c0.go, modal: c0.modal, closeModal: c0.closeModal, saveDB: saveDB,
    pickupDue: c0.pickupDue, payPickup: c0.payPickup, closeDayAfterDrawer: c0.closeDayAfterDrawer, drawerProdAsk: c0.drawerProdAsk, window: c0.window, document: c0.document });
}
/* @money @drawer @render */
function cashRoundLine(owed, round) { const r = round == null ? moneyM.cashRound(owed) : { roundCents: Math.round(Number(round) || 0) }, $ = function (c) { return '$' + (Math.abs(c) / 100).toFixed(2); }; if (!r.roundCents) return '';
  return '<p class="muted pk-round" style="margin:-6px 0 10px">Owed <b>' + $(owed) + '</b> · 🪙 <b>Cash rounding ' + (r.roundCents < 0 ? '−' : '+') + $(r.roundCents) + '</b> — the Common Cents Act rounds cash to the nickel</p>'; }
/* @drawer @pickup @port */
function cashKit(ctx) { const c0 = ctx || {}; return kit({ state: c0.state || {}, window: c0.window, document: c0.document, modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, pickupDue: c0.pickupDue, payPickup: c0.payPickup, cashRoundNote: c0.cashRoundNote, cashOwed: c0.cashOwed }); }
module.exports = { kit: kit, kitFor: kitFor, cashKit: cashKit, cashRoundLine: cashRoundLine  , v1Drawers: v1Drawers, countsOf: countsOf, KEYS: KEYS };
