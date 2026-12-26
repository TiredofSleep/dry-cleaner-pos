'use strict';
function kit(env) {
  var DB = env.DB, S = env.S, stmtRecordSent = env.stmtRecordSent || function () { return null; }, state = env.state || { employeeId: null }, window = env.window || {}, can = env.can || function () { return false; }, isOwner = env.isOwner || function () { return false; }, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, printPage = env.printPage || function () {}, saveDB = env.saveDB || function () {}, logEvent = env.logEvent || function () {}, hlcNow = env.hlcNow || function () { return Date.now(); }, homeStore = env.homeStore || function () { return 1; }, looseCount = env.looseCount || function () { return 0; }, stmtBodyFor = env.stmtBodyFor || function () { return ''; }, stmtInvPagesFor = env.stmtInvPagesFor || function () { return ''; }, stmtSentAll = env.stmtSentAll || function () { return []; }, localStorage = env.localStorage || { getItem: function () { return null; } }, document = env.document || { getElementById: function () { return null; } }, toast = env.toast || function () {}, render = env.render || function () {}, wsName = env.wsName || function () { return ''; }, owedLists = env.owedLists || function () { return { ar: [], pnp: [], arTotal: 0, pnpTotal: 0, total: 0 }; },   stmtHeld = env.stmtHeld || function () { return false; }, stmtBillDue = env.stmtBillDue || function (c) { return (c && c.balance) || 0; },   stmtHeldWords = env.stmtHeldWords || function () { return ''; }, stmtRunHeld = env.stmtRunHeld || function () { return false; },   stmtCardHeld = env.stmtCardHeld || function (c) { return heldBilled(c) > 0.004; },   heldBilled = env.heldBilled || function () { return 0; }, confirm = env.confirm || function () { return false; };
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @order @report — today, in the shop’s timezone—the one string every date field, promise date and checklist bucket is keyed on */
function todayISO(){ const d=new Date(); return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @customer — look a customer up by id—the single resolver every screen shares */
function cust(id){
  var c=DB.customers.find(x=>x.id==id);
  if(c && c.mergedInto && c.mergedInto!==id){ var k=DB.customers.find(x=>x.id==c.mergedInto); if(k) return k; }
  return c;
}
/* @customer — an id for one phone row, so a row can be edited without being identified by its position */
function phoneId(){ return 'ph_'+Math.random().toString(36).slice(2,8); }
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
/* @customer — find a customer by the last 10 digits of ANY of their numbers - a number can live on several records, so identity judgements must check them all */
function custByPhone10(ph){ ph=String(ph||'').replace(/\D/g,'').slice(-10); if(!ph) return null;
  return DB.customers.find(function(c){ if(String(c.phone||'').replace(/\D/g,'').slice(-10)===ph) return true; return (normCustPhones(c)||[]).some(function(p){ return String(p.number||'').replace(/\D/g,'').slice(-10)===ph; }); })||null; }
var HOME_ES={
    '🏢 All stores':'🏢 Todas las tiendas','🆘 Support':'🆘 Soporte','⚙ Admin':'⚙ Admin',
    'Quick':'Rápido','Receive & piece count':'Recibir y contar piezas','Detail':'Detallar','Item type · upcharges · photo':'Tipo de prenda · cargos · foto','Assemble':'Ensamblar','Scan-sort into bays':'Escanear y clasificar en bahías','Rack':'Colgar','Mark ready · location':'Marcar listo · ubicación','Pickup':'Entrega','Pay & hand off':'Cobrar y entregar','Quote':'Cotización','Price estimate':'Estimado de precio','Search':'Buscar','Find any order or customer':'Buscar cualquier orden o cliente','Checklist':'Lista de tareas','Shift tasks to check off':'Tareas del turno por marcar','Route':'Ruta','Choose route + day, see everyone':'Elige ruta y día, ve a todos','Messages':'Mensajes','Texts · pickup requests · flagged issues':'Textos · solicitudes de recogida · problemas marcados','Money Owed':'Dinero adeudado','A/R · collections · statements':'Cuentas · cobros · estados de cuenta',
    'On the clock:':'En turno:','nobody clocked in':'nadie en turno','👤 Employee Hub':'👤 Portal del Empleado',
    'Not detailed':'Sin detallar','to weigh':'por pesar','Promised today':'Prometido hoy','Overdue':'Atrasado','Drawer: {v}':'Caja: {v}','Open {m}':'Abierta {m}','Closed':'Cerrada','check in':'registrar',
    'Scan a tag or ticket → PIN → Quick · Detail · History':'Escanea una etiqueta o boleto → PIN → Rápido · Detallar · Historial','Go ▶':'Ir ▶',
    '☀ Check in the {s} cash drawer':'☀ Registra la caja de {s}','— not counted in yet · tap to open it (pickups are locked until then)':'— aún sin registrar · toca para abrirla (las entregas se bloquean hasta entonces)','💬 {n} waiting from customers':'💬 {n} esperando de clientes','— tap to read &amp; reply quickly':'— toca para leer y responder rápido',
    '⏰ Overdue — past promise, not yet assembled ({n})':'⏰ Atrasado — pasó la fecha prometida, sin ensamblar ({n})','✓ Nothing overdue. {n} open order(s) in progress — tap {a} or {b} above to see them.':'✓ Nada atrasado. {n} orden(es) abiertas en proceso — toca {a} o {b} arriba para verlas.','Order #':'Orden #','Customer':'Cliente','Pieces':'Piezas','Promise':'Prometido','Status':'Estado','Open ▶':'Abrir ▶',
    '💰 Money owed':'💰 Dinero adeudado','{m} total':'{m} total','— tap one and enter your PIN':'— toca uno e ingresa tu PIN','🧾 A/R accounts':'🧾 Cuentas por cobrar','🛍 PNP — off-account':'🛍 Recogido, sin pagar','Total owed {t} = 🧾 {a} accounts + 🛍 {p} off-account — the two always add up.':'Total adeudado {t} = 🧾 {a} cuentas + 🛍 {p} sin cuenta — los dos siempre suman.',
    '🔎 {n} loose end — clothes taken in with no work recorded':'🔎 {n} cabo suelto — ropa recibida sin trabajo registrado','🔎 {n} loose ends — clothes taken in with no work recorded':'🔎 {n} cabos sueltos — ropa recibida sin trabajo registrado',"Either they were never processed, or they were processed under someone else's name. Tap to see each one beside that customer's other orders from the same day.":'O nunca se procesaron, o se procesaron bajo el nombre de otra persona. Toca para ver cada una junto a las otras órdenes de ese cliente del mismo día.',
    '🎒 Close bags — production commitment':'🎒 Cerrar bolsas — compromiso de producción','🗒 History':'🗒 Historial','No pieces detailed and waiting to close.':'No hay piezas detalladas esperando para cerrar.','Wet shirts':'Camisas húmedas','Wet pants':'Pantalones húmedos','Dry pants':'Pantalones secos','Dry other':'Otro seco','pieces':'piezas','order':'orden','orders':'órdenes','🎒 Close &amp; print slip ▶':'🎒 Cerrar e imprimir ▶',
    '📡 Connect this device':'📡 Conecta este dispositivo',"This device isn't connected to the hub yet, so it's only showing sample data. Connect to load your real customers, prices &amp; route — nothing here is your live data until you do.":'Este dispositivo aún no está conectado al hub, así que solo muestra datos de ejemplo. Conéctalo para cargar tus clientes, precios y ruta reales — nada aquí es tu información real hasta que lo hagas.','📡 Connect to hub':'📡 Conectar al hub'
};
/* @employee @settings — this device's language for the employee hub and Home */
function ehDevLang(){ try{ return localStorage.getItem('dcpos_ehlang')==='es'?'es':'en'; }catch(e){ return 'en'; } }
/* @nav @render — Spanish for a home-screen string */
function tr(s){ if(ehDevLang()!=='es') return s; var v=HOME_ES[s]; return v==null?s:v; }
/* @nav @render — tr() then fill named {placeholders} from a map */
function trp(s,vals){ var out=tr(s); if(vals) Object.keys(vals).forEach(function(k){ out=out.split('{'+k+'}').join(String(vals[k])); }); return out; }
/* @order @render — the coloured badge for an order’s status, and the one place Split is written out as "Split into bags"—a bare status a customer would otherwise read as an error */
function statusPill(s){ const m={Received:'rec',Detailed:'det',Assembled:'asm',Racked:'rack',Ready:'ready',PickedUp:'done',Void:'void',Split:'done'}; return '<span class="pill '+(m[s]||'rec')+'">'+(s==='Split'?'Split into bags':s)+'</span>'; }
/* @render — the Close footer almost every dialog ends with—one definition, so they cannot drift apart by a few pixels the way eight hand-written copies had */
function rowClose(label){ return '<div class="row end"><button class="btn" onclick="closeModal()">'+(label||'Close')+'</button></div>'; }
/* @customer @account — ⚠️ A THIRD WAY TO BUILD A CUSTOMER NAME, used in 18 places */
function cName(c){ if(!c) return '';
  var nm=(c.last||'')+((c.last&&c.first)?', ':'')+(c.first||'');
  return nm.trim() ? nm : String(c.business||'').trim(); }
/* @order — is this order still work in the shop */
function isActive(o){ return o.status!=='PickedUp'&&o.status!=='Void'&&o.status!=='Split'; }
/* @order — is this order past its promise date and not yet assembled */
function isOverdue(o){ return ['Received','Detailed','In Process'].indexOf(o.status)>=0 && o.promise && o.promise<todayISO(); }
/* @order @report — what is promised today and NOT yet finished */
function promisedTodayList(){
  var t=todayISO();
  return (DB.orders||[]).filter(function(o){
    return o && isActive(o) && String(o.promise||'')===t && ['Ready','Racked'].indexOf(o.status)<0;
  });
}
/* @render @order — a promise day as the shop writes it, M-D-YY */
function promiseDay(iso){ return iso ? usdatesM.usDay(iso) : '—'; }
/* @order @report — what is past its promise date and still needs work */
function overdueList(){ return DB.orders.filter(isOverdue); }
/* @report @render — one number on the dashboard, with its label */
function kpiCard(ic,n,lbl,key){ return '<div class="box" style="cursor:pointer'+(key==='overdue'&&n>0?';border:2px solid #c0392b':'')+'" onclick="navBoard(\''+key+'\')"><div class="n">'+ic+' '+n+'</div><div class="l">'+lbl+'</div></div>'; }
/* @nav @screen — the list a Home work tile opens */
function homeBoard(key){ const t=todayISO(); let list,title;
  if(key==='received'){ list=DB.orders.filter(o=>o.status==='Received' && o.kind!=='washfold'); title='📝 Not detailed'; }
  else if(key==='toweigh'){ list=DB.orders.filter(o=>o.status==='Received' && o.kind==='washfold'); title='🧺 Wash & Fold to weigh'; }
  else if(key==='today'){ list=promisedTodayList(); title='📅 Promised today — still to do'; }
  else { list=overdueList(); title='⏰ Overdue — past promise, not yet assembled'; }
  list=list.slice().reverse(); const from=(key==='received'||key==='toweigh'||key==='today')?key:'overdue';
  let h='<h2>'+title+' ('+list.length+')</h2>'; if(!list.length) h+='<p class="muted">None — all good.</p>';
  list.slice(0,80).forEach(o=>{ const c=cust(o.customerId); h+='<div class="list-item" onclick="closeModal();routeOrder(\''+o.id+'\',\''+from+'\')"><div><b>'+esc(o.number)+'</b> · '+(c?esc(c.last+', '+c.first):'')+' <span class="muted">promise '+esc(promiseDay(o.promise))+'</span>'+(o.alterations?' · alterations':'')+'</div>'+statusPill(o.status)+'</div>'; });
  if(list.length>80) h+='<p class="help">Showing the first 80 of '+list.length+' — the rest are real and in the count above, not gone.</p>';
  h+=rowClose(); modal(h); }
/* @nav @screen @render @sms — ONE count of what customers are waiting on */
function msgUnreadCount(){ return (window.__msgInCount||0) + (window.__pickWaiting||0) + (window.__fbWaiting||0) + smsFailedCount() + (function(){ try{ return routeAutoAdds().length; }catch(e){ return 0; } })(); }
/* @sms @render — how many sends never reached the customer and nobody has marked seen */
function smsFailedCount(){ return window.__smsFailed||0; }
/* @route @sms @customer — the route customers who texted YES and were put on for a pickup, not yet reviewed, leaving out anyone whose reply is still open in Messages */
function routeAutoAdds(){
  return (DB.customers||[]).filter(function(c){
    return c && (+c.routeYesAt||0)>0 && c.needsPickup && (+c.routeYesReviewed||0)!==(+c.routeYesAt||0)
      && !((window.__msgIn||[]).some(function(m){ if(m.internal) return false; var mc=custByPhone10(m.from); return mc&&mc.id===c.id; }));
  }).sort(function(a,b){ return (+b.routeYesAt||0)-(+a.routeYesAt||0); });
}
/* @money @drawer — the key of today's drawer at this station's own store, never the store picked in the view */
function drawerKey(){ return homeStore()+'|'+todayISO(); }
/* @money @drawer — the newest OPEN drawer at a store, or nothing */
function getOpenDrawer(store){ store=(store!=null?store:homeStore()); var pre=store+'|', best=null; Object.keys(DB.drawers||{}).forEach(function(k){ if(k.indexOf(pre)===0){ var d=DB.drawers[k]; if(d && d.status==='open' && (!best || ((d.open&&d.open.at)||0)>((best.open&&best.open.at)||0))) best=d; } }); return best; }
/* @money @drawer — this station's drawer */
function getDrawer(){ return getOpenDrawer(homeStore()) || (DB.drawers||{})[drawerKey()]; }
/* @money @drawer — is there an open drawer here at all */
function drawerCheckedIn(){ return !!getOpenDrawer(homeStore()); }
/* @money @drawer — the drawer’s store, named the short way a person says it out loud */
function drawerStoreName(){ var st=storeById(homeStore())||{}; return (String(st.name||'').split('–').pop().trim())||('store '+homeStore()); }
/* @permission @collections — who may settle money owed */
function canClearCollection(){ return isOwner()||can('reports')||can('drawer'); }
/* @account @ar @email — the accounts that owe money and have not been sent a statement yet this calendar month */
function statementsDueList(){
  var now=new Date();
  return (DB.customers||[]).filter(function(c){
    if(!c.isAccount) return false;
    if((c.balance||0)<=0.005) return false;
    if(c.lastStatementSent){ var d=new Date(c.lastStatementSent); if(d.getFullYear()===now.getFullYear() && d.getMonth()===now.getMonth()) return false; }
    return stmtBillDue(c)>0.005;
  });
}
/* @email @account — does this account get its statement by EMAIL? A valid address AND not marked 📮 mail-only */
function stmtEmailable(c){ return !!c && !c.stmtMail && String(c.email||'').split(/[,;\s]+/).some(function(a){ return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a); }); }
/* @account @ar @print — of those, the ones that must be PRINTED and posted */
function statementsPrintList(){ return statementsDueList().filter(function(c){ return !stmtEmailable(c) && !stmtHeld(c); }); }
/* @screen @render @account @ar — the monthly "print the statements" flag on Home */
function statementsFlagHtml(){
  try{
    if(new Date().getDate() < (Number(S().billingDay)||1)) return '';
    var due0=statementsDueList(), due=due0.filter(function(c){ return !stmtHeld(c); }), heldD=due0.filter(stmtHeld), cardD=heldD.filter(function(c){ return stmtCardHeld(c); }), runD=heldD.filter(function(c){ return !stmtCardHeld(c); }); if(!due.length && !heldD.length) return '';    
    var signedIn=can('reports')||isOwner();
    if(state.employeeId && !signedIn) return '';
    var pr=statementsPrintList(), amt=due.reduce(function(t,c){ return t+stmtBillDue(c); },0);
    return '<div class="panel" style="border:2px solid #1666b0;background:#eaf2fb;margin-bottom:10px;grid-column:1/-1">'+
      '<div style="font-weight:800;color:#11497f">🧾 Monthly statements — '+(due.length?due.length+' account'+(due.length===1?'':'s')+' still need this month’s statement':(cardD.length?cardD.length+' held — a card charge being checked'+(runD.length?' · ':''):'')+(runD.length?runD.length+' held by the billing day':''))+
        (signedIn?(' <span class="muted" style="font-weight:400">· '+money(amt)+' outstanding</span>'):'')+'</div>'+
      '<div class="muted" style="font-size:13.5px;margin:2px 0 8px">'+
        (due.length?(pr.length? (pr.length+' ha'+(pr.length===1?'s':'ve')+' no email and must be printed and posted. ') : 'All of them have an email address. '):'')+(cardD.length?(cardD.length+' held until a card charge being checked is settled (not sent, never printed): '+cardD.slice(0,8).map(function(c){ return esc(cName(c)); }).join(' · ')+(cardD.length>8?' · …':'')+'. '):'')+(runD.length?(runD.length+' held by the billing day — send '+(runD.length===1?'it':'each')+' on purpose from its statement (📑 Open statements): '+runD.slice(0,8).map(function(c){ return esc(cName(c)); }).join(' · ')+(runD.length>8?' · …':'')+'. '):'')+
        'This stays here until each one has been sent.</div>'+
      (due.length?'<div style="font-size:13.5px;margin:-4px 0 8px">Waiting on: '+due.slice(0,8).map(function(c){ return '<b>'+esc(cName(c))+'</b> <span class="muted">('+(stmtEmailable(c)?'email':'print &amp; post')+')</span>'; }).join(' · ')+(due.length>8?' · …':'')+'</div>':'')+
      '<div class="row" style="gap:8px;flex-wrap:wrap">'+
        (pr.length?'<button class="btn green" onclick="'+(signedIn?'printNoEmailStatements()':'navTile(\'statements\')')+'">🖨 Print the '+pr.length+' to post</button>':'')+
        '<button class="btn" onclick="'+(signedIn?'go(\'statements\')':'navTile(\'statements\')')+'">📑 Open statements</button>'+
      '</div></div>';
  }catch(_e){ return ''; }
}
/* @email @account @render — show a statement on screen, under the statements already sent */
function showStatement(cid,opts){ var c=cust(cid); if(!c) return; var ye=!!(opts&&opts.yearEnd), sent=stmtSentAll(c), held=stmtHeld(c), hard=stmtCardHeld(c);    
  modal((held?'<div class="panel" style="background:#fff4e0;border-left:4px solid #e08a00;margin:0 0 8px"><b>'+esc(stmtHeldWords(c))+'</b></div>':'')+(sent.length?'<div class="muted" style="font-size:13px;margin:0 0 8px">📄 Statements sent, newest first:<br>'+sent.map(function(t){ return esc(t); }).join('<br>')+'</div>':'')
    +'<div style="max-height:64vh;overflow:auto;background:#fff;padding:10px;border-radius:6px">'+stmtBodyFor(c,opts)+'</div>'
    +'<div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="back" onclick="closeModal()">Close</button>'
    +(ye?'<button class="back" onclick="showStatement(\''+cid+'\')">↩ This month</button>':'<button class="back" onclick="showStatement(\''+cid+'\',{yearEnd:true})">📅 Year-End</button>')
    +((c.email&&!hard)?'<button class="btn" onclick="emailStatement(\''+cid+'\')">📧 Email</button>':'')
    +(hard?'':'<button class="btn green" onclick="printStatementPage(\''+cid+'\''+(ye?',{yearEnd:true}':'')+')">🖨 Print</button>')+'</div>','wide'); }
/* @print @account — the statement as a full page */
function printStatementPage(cid,opts){ var c=cust(cid); if(!c) return; if(stmtCardHeld(c)){ toast(stmtHeldWords(c)); return; } if(stmtRunHeld(c) && !confirm(stmtHeldWords(c).replace(/^⚠ /,'')+'\n\nPrint this statement anyway?')){ toast(stmtHeldWords(c)); return; }
  var html='<html><head><meta charset="utf-8"><title>Statement '+esc(cName(c))+'</title><style>@page{size:letter;margin:0.55in}body{margin:0}</style></head><body>'+stmtBodyFor(c,opts)+stmtInvPagesFor(c,opts)+'</body></html>'; printPage(html,false);
  if(!(opts&&opts.yearEnd)){ var _rec=stmtRecordSent(c,opts,'print'); c.lastStatementSent=Date.now(); c._t=hlcNow(); saveDB(); try{ logEvent('Statement printed', cName(c)+' '+money((_rec&&_rec.amt!=null)?_rec.amt:(c.balance||0))+' — this month\'s statement; the Home flag clears for this account'); }catch(e){} } }
/* @print @account — print it */
function printStatement(cid){ showStatement(cid); }
/* @screen @drawer @sms */
function homeFlagsHtml(){
  var h=''; if(!drawerCheckedIn() && can('drawer')){ h+='<div class="panel" style="border:2px solid #e8a13a;background:#fff4e0;cursor:pointer;margin-bottom:10px" onclick="go(\'drawer\')"><b style="color:#8a5a12">'+trp('☀ Check in the {s} cash drawer',{s:esc(drawerStoreName())})+'</b> <span class="muted">'+tr('— not counted in yet · tap to open it (pickups are locked until then)')+'</span></div>'; }
  if(msgUnreadCount()>0){ h+='<div class="panel" style="border:2px solid #b5302a;background:#fdeaea;cursor:pointer;margin-bottom:10px" onclick="go(\'messages\')"><b style="color:#b5302a">'+trp('💬 {n} waiting from customers',{n:msgUnreadCount()})+'</b> <span class="muted">'+tr('— tap to read &amp; reply quickly')+'</span></div>'; } return h;
}
/* @screen @nav @render */
function homeTilesHtml(tiles){
  var h=''; tiles.forEach(t=>{ var _n=t[5]||0;
    h+='<div class="tile" style="position:relative" onclick="navTile(\''+t[1]+'\')"><span class="num">'+t[0]+'</span>'+
       (_n>0?'<span title="'+_n+' customer message'+(_n>1?'s':'')+' waiting to be read" style="position:absolute;top:6px;right:8px;min-width:22px;height:22px;padding:0 6px;border-radius:11px;background:#b5302a;color:#fff;font:700 13px/22px Segoe UI,system-ui,sans-serif;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.3)">'+(_n>99?'99+':_n)+'</span>':'')+
       '<span class="ico">'+t[2]+'</span><span class="lbl">'+tr(t[3])+'</span><span class="sub">'+tr(t[4])+'</span></div>'; }); return h;
}
/* @screen @report @drawer */
function homeKpiHtml(){
  var h=''; const _nd=DB.orders.filter(o=>o.status==='Received' && o.kind!=='washfold').length, _tw=DB.orders.filter(o=>o.status==='Received' && o.kind==='washfold').length, _pt=promisedTodayList().length, _ov=overdueList().length;
  const _dr=getDrawer();
  h+='<div class="kpi kpi5" style="margin-top:14px">'+kpiCard('📝',_nd,tr('Not detailed'),'received')+kpiCard('🧺',_tw,tr('to weigh'),'toweigh')+kpiCard('📅',_pt,tr('Promised today'),'today')+kpiCard('⏰',_ov,tr('Overdue'),'overdue')+
     '<div class="box" style="cursor:pointer'+(!_dr?';border:2px solid #e08a00':'')+'" onclick="navTile(\'drawer\')"><div class="n">💵</div><div class="l">'+trp('Drawer: {v}',{v:(_dr?(_dr.status==='open'?trp('Open {m}',{m:money(_dr.open.total)}):tr('Closed')):tr('check in'))})+'</div></div></div>'; return h;
}
/* @screen @order @report */
function homeOverdueHtml(){
  var h=''; const overdue=overdueList().slice().sort((a,b)=>(a.promise||'').localeCompare(b.promise||''));
  const openCount=DB.orders.filter(isActive).length;
  h+='<div class="panel"><h2>'+trp('⏰ Overdue — past promise, not yet assembled ({n})',{n:overdue.length})+'</h2>';
  if(!overdue.length) h+='<p class="muted">'+trp('✓ Nothing overdue. {n} open order(s) in progress — tap {a} or {b} above to see them.',{n:openCount,a:'<b>'+tr('Not detailed')+'</b>',b:'<b>'+tr('Promised today')+'</b>'})+'</p>';
  else{ h+='<table><tr><th>'+tr('Order #')+'</th><th>'+tr('Customer')+'</th><th>'+tr('Pieces')+'</th><th>'+tr('Promise')+'</th><th>'+tr('Status')+'</th><th></th></tr>';
    overdue.slice(0,80).forEach(o=>{ const c=cust(o.customerId); h+='<tr><td><b>'+esc(o.number)+'</b></td><td>'+(c?esc(c.last+', '+c.first):'—')+'</td><td>'+(o.wfQty?esc(o.wfQty):o.pieceCount)+'</td><td style="color:#c0392b;font-weight:700">'+esc(promiseDay(o.promise))+'</td><td>'+statusPill(o.status)+'</td><td class="right"><button class="back" onclick="routeOrder(\''+o.id+'\',\'home\')">'+tr('Open ▶')+'</button></td></tr>'; });
    h+='</table>'; if(overdue.length>80) h+='<p class="help">'+trp('Showing the first 80 of {n} overdue orders — the count above is the real total.',{n:overdue.length})+'</p>'; }
  h+='</div>'; return h;
}
/* @screen @order @audit */
function homeLooseHtml(_colSignedIn){
  var h=''; if(_colSignedIn){ var _le=looseCount();
    if(_le) h+='<div class="panel" style="margin-top:10px;border:2px solid #c0392b;cursor:pointer" onclick="go(\'loose\')">'+
      '<div style="font-weight:800">'+trp(_le===1?'🔎 {n} loose end — clothes taken in with no work recorded':'🔎 {n} loose ends — clothes taken in with no work recorded',{n:_le})+'</div>'+
      '<div class="muted" style="font-size:13px;margin-top:3px">'+tr('Either they were never processed, or they were processed under someone else\'s name. Tap to see each one beside that customer\'s other orders from the same day.')+'</div></div>'; } return h;
}
/* @nav @render — flip THIS DEVICE's language */
function homeToggleLang(){ var es; try{ es=ehDevLang()!=='es'; localStorage.setItem('dcpos_ehlang', es?'es':'en'); }catch(e){ es=false; } toast('🌐 '+(es?'Español':'English')); try{ render(); }catch(e){} }
/* @nav @render */
function headerLangBtn(){
  var lb=document.getElementById('langBtn'); if(lb){ var _es=ehDevLang()==='es'; lb.textContent=_es?'🌐 English':'🌐 Español'; lb.title=_es?'This device is in Español — tap for English':'Tap to use Español (clock-in, hours, rights, time off)'; }
  var _sb2=document.getElementById('supBtn'); if(_sb2) _sb2.textContent=tr('🆘 Support');
  var _ab2=document.getElementById('admBtn'); if(_ab2) _ab2.textContent=tr('⚙ Admin');
}
/* @render @clock */
function fmtHeaderClock(){ var n=new Date(); var t=n.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}); var d=n.toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'}); return '🕐 <b>'+t+'</b> <span class="muted" style="font-size:12px">· '+d+'</span>'; }
/* @render @clock @station */
function headerWhoBox(){
  const wb=document.getElementById('whoBox'); if(wb){ wb.innerHTML='<span id="hdrClock">'+fmtHeaderClock()+'</span> <span class="muted" style="font-size:11px">🖥 '+esc(wsName())+'</span>'; }
}
/* @render @clock */
function headerClockTick(){
  if(!window.__hdrClockInt){ window.__hdrClockInt=setInterval(function(){ var c=document.getElementById('hdrClock'); if(c) c.innerHTML=fmtHeaderClock(); }, 15000); }
}
/* @ar @collections @render */
function homeOwedHtml(_colSignedIn){
    var h=''; var _ow=_colSignedIn?owedLists():{ar:[],pnp:[],arTotal:0,pnpTotal:0,total:0};
    var _arOwe=_ow.ar.filter(function(r){ return r.owed>0.004; }).length;
    var _colGo=function(sc){ return _colSignedIn?('go(\''+sc+'\')'):('navTile(\''+sc+'\')'); };
    var _colNum=function(n){ return _colSignedIn?String(n):'🔒'; };
    h+='<div class="panel" style="margin-top:14px"><div style="font-weight:800;margin-bottom:6px">'+tr('💰 Money owed')+
      (_colSignedIn?' · <span style="color:#1f7a3f">'+money(_ow.total)+' total</span>':' <span class="help" style="font-weight:400">'+tr('— tap one and enter your PIN')+'</span>')+'</div><div class="kpi">'+
      '<div class="box" style="cursor:pointer" onclick="homeOwedDoor(\'ardash\')"><div class="n">'+_colNum(_arOwe)+'</div><div class="l">'+tr('🧾 A/R accounts')+(_colSignedIn&&_ow.arTotal?' · '+money(_ow.arTotal):'')+'</div></div>'+
      '<div class="box" style="cursor:pointer'+(_ow.pnp.length?';border:2px solid #c0392b':'')+'" onclick="homeOwedDoor(\'pnp\')"><div class="n">'+_colNum(_ow.pnp.length)+'</div><div class="l">'+tr('🛍 PNP — off-account')+(_colSignedIn&&_ow.pnpTotal?' · '+money(_ow.pnpTotal):'')+'</div></div>'+
      '</div>'+(_colSignedIn?'<div class="help" style="margin-top:5px">'+trp('Total owed {t} = 🧾 {a} accounts + 🛍 {p} off-account — the two always add up.',{t:money(_ow.total),a:money(_ow.arTotal),p:money(_ow.pnpTotal)})+'</div>':'')+'</div>'; return h;
}
  return { tr: tr, trp: trp, isActive: isActive, isOverdue: isOverdue, promisedTodayList: promisedTodayList, overdueList: overdueList, kpiCard: kpiCard, homeBoard: homeBoard, msgUnreadCount: msgUnreadCount, smsFailedCount: smsFailedCount, routeAutoAdds: routeAutoAdds, getDrawer: getDrawer, drawerCheckedIn: drawerCheckedIn, canClearCollection: canClearCollection, statementsDueList: statementsDueList, statementsPrintList: statementsPrintList, statementsFlagHtml: statementsFlagHtml, showStatement: showStatement, printStatementPage: printStatementPage, printStatement: printStatement, homeFlagsHtml: homeFlagsHtml, homeTilesHtml: homeTilesHtml, homeKpiHtml: homeKpiHtml, homeOverdueHtml: homeOverdueHtml, homeLooseHtml: homeLooseHtml, ehDevLang: ehDevLang, homeToggleLang: homeToggleLang, headerLangBtn: headerLangBtn, fmtHeaderClock: fmtHeaderClock, headerWhoBox: headerWhoBox, headerClockTick: headerClockTick, homeOwedHtml: homeOwedHtml };
}
const pricing = require('./pricing'), usdatesM = require('./usdates');
const textsM = require('./texts'), arM = require('./ar'), adminM = require('./admin'), dashM = require('./dash'), staffM = require('./staff'), tfM = require('./textfollow'), activityM = require('./activity');
const byId = function (a, b) { const x = String(a && a.id), y = String(b && b.id); return x < y ? -1 : (x > y ? 1 : 0); };
const HUB_LIST = 200;
/* @order @port — an order as Home reads it */
function v1HomeOrder(o) { const x = { id: o.id, number: o.number, customerId: o.custId, status: textsM.v1Status(o), promise: o.promise || '', pieceCount: (o.lines || []).length || o.pieces || 0 }; if (o.kind) x.kind = o.kind; if (o.alterations) x.alterations = true;     const q = pricing.wfQty(o, 'pc'); if (q) x.wfQty = q; return x; }
/* @customer @route @port — a customer as Home reads one */
function v1HomeCust(c, money) { const x = arM.v1ArCust(c, money); if (!x) return null; x.routeYesAt = +c.routeYesAt || 0; x.routeYesReviewed = +c.routeYesReviewed || 0; if (c.retired) { x.retired = true; x.needsPickup = false; x.phones = []; x.phone = ''; } return x; }
/* @clock — a moment as its YYYY-MM-DD day on this device's clock */
function isoDay(ms) { const d = new Date(ms || 0), p = function (n) { return String(n).padStart(2, '0'); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
/* @drawer @money @port */
function v1Drawers(drawers) {
  const D = {};
  (drawers || []).forEach(function (d) { let k = String(d.store) + '|' + isoDay(d.openedAt); if (D[k]) k += '|' + (d.openedAt || 0);
    D[k] = { status: d.open ? 'open' : 'closed', open: { at: d.openedAt || 0, total: (d.float || 0) / 100, counted: (d.morningCount || 0) / 100 } }; });
  return D;
}
/* @sms @error — the ids of the sends that never reached the customer and are not marked seen, the Messages screen's own red list */
function failedSids(ib, texts) { return tfM.failedRows(texts || null, ib || null).map(function (r) { return r.id; }); }
/* @sms @portal */
function inboundCounts(ib, texts) {
  const open = function (k) { return ib && ib.open ? ib.open(k) : []; }, newest = function (a) { return a.slice(-HUB_LIST); };
  const msgs = newest(open('message')).reverse(), fail = failedSids(ib, texts);
  return { __msgIn: msgs, __msgInCount: msgs.length, __pickWaiting: newest(open('request')).length, __fbWaiting: newest(open('feedback')).length, __smsFail: fail.slice(-HUB_LIST), __smsFailed: fail.length };
}
/* @screen @fact @port */
function kitFor(v, ib, ctx) {
  const c0 = ctx || {}, V = v || {}, book = V.pricebook || {}, money = V.money || null, who = c0.who || null, perms = (V.staff && V.staff.rolePerms) || null;
  const settings = { stores: Object.keys(book.stores || {}).map(function (id) { return adminM.v1Store(book.stores[id]); }), billingDay: book.billingDay != null ? book.billingDay : 1 };
  let os = null, cs = null, ds = null, ak = null;
  const DB = {};
  Object.defineProperty(DB, 'orders', { enumerable: true, get: function () { return os || (os = (V.orders || []).map(v1HomeOrder).sort(byId)); } });
  Object.defineProperty(DB, 'customers', { enumerable: true, get: function () { return cs || (cs = (V.customers || []).map(function (c) { return v1HomeCust(c, money); }).filter(Boolean)); } });
  Object.defineProperty(DB, 'drawers', { enumerable: true, get: function () { return ds || (ds = v1Drawers(money && money.drawers)); } });
  const v2c = Object.create(null), done = Object.create(null); (V.customers || []).forEach(function (c) { v2c[c.id] = c; });
  const hold = activityM.logHold(c0, ['customer.edited']);
  const saveDB = function () { if (!cs) return; const facts = [];
    cs.forEach(function (c) { const set = {}, t = c.lastStatementSent || 0, was = (v2c[c.id] && v2c[c.id].lastStatementSent) || 0; if (t && t !== was && t !== done[c.id]) { done[c.id] = t; set.lastStatementSent = t; }
      const sj = c.stmts ? JSON.stringify(arM.v2Stmts(c.stmts)) : null; if (sj && sj !== JSON.stringify(arM.v2Stmts(arM.v1Stmts((v2c[c.id] && v2c[c.id].stmts) || []))) && sj !== done['s:' + c.id]) { done['s:' + c.id] = sj; set.stmts = JSON.parse(sj); }
      if (Object.keys(set).length) facts.push({ type: 'customer.edited', key: c.id, payload: { custId: c.id, set: set } }); });
    hold.save(facts); };
  const arKit = function () { return ak || (ak = c0.arKit ? c0.arKit() : arM.kitFor(book, V.orders, V.customers, money, c0.till || null, c0.collections || null, {})); };
  const k = kit({ DB: DB, S: function () { return settings; }, state: { employeeId: who ? who.id : null }, window: inboundCounts(ib, c0.texts),
    can: function (r) { return !!who && staffM.can(who, r, perms); }, isOwner: function () { return !!who && who.role === 'owner'; },
    modal: c0.modal, closeModal: c0.closeModal, printPage: c0.printPage, saveDB: saveDB, logEvent: hold.log, homeStore: function () { return Number(c0.store) || 1; }, localStorage: c0.localStorage,
    looseCount: function () { return c0.looseCount ? c0.looseCount() : dashM.kitFor({ orders: V.orders, money: money, customers: V.customers, pricebook: book }, c0.till || null, {}).looseCount(); },
    stmtBodyFor: function (c, opts) { const k2 = arKit(); return k2.stmtBodyFor(k2.custById[c.id] || c, opts); },
    stmtInvPagesFor: function (c, opts) { const k2 = arKit(); return k2.stmtInvPrintHTML ? k2.stmtInvPrintHTML(k2.custById[c.id] || c, opts) : ''; },
    stmtSentAll: function (c) { const k2 = arKit(), st = V.staff, who = function (id) { const e = st && st.byId && st.byId.get ? st.byId.get(id) : null; return e ? String(e.name || '').trim() : ''; }; return k2.stmtSentAll ? k2.stmtSentAll(k2.custById[c.id] || c, who) : []; },
    stmtRecordSent: function (c, opts, via) { const k2 = arKit(), ac = k2.custById[c.id]; if (!ac || !k2.stmtRecordSent) return null; const r = k2.stmtRecordSent(ac, opts, via); if (r) c.stmts = (ac.stmts || []).slice(); return r; },
    owedLists: function () { return arKit().owedLists(); },
    stmtHeld: function (c) { const k2 = arKit(), ac = k2.custById[c.id]; return !!(ac && k2.stmtHeld(ac)); },
    stmtBillDue: function (c) { const k2 = arKit(), ac = k2.custById[c.id]; return ac && k2.stmtBillDue ? k2.stmtBillDue(ac) : (c.balance || 0); },
    stmtHeldWords: function (c) { const k2 = arKit(), ac = k2.custById[c.id]; return ac && k2.stmtHeldWords ? k2.stmtHeldWords(ac) : ''; }, stmtRunHeld: function (c) { const k2 = arKit(), ac = k2.custById[c.id]; return !!(ac && k2.stmtRunHeld && k2.stmtRunHeld(ac)); },
    heldBilled: function (c) { const k2 = arKit(), ac = k2.custById[c.id]; return ac && k2.heldBilled ? k2.heldBilled(ac) : 0; },
    stmtCardHeld: function (c) { const k2 = arKit(), ac = k2.custById[c.id]; return !!(ac && (k2.stmtCardHeld ? k2.stmtCardHeld(ac) : (k2.heldBilled && k2.heldBilled(ac) > 0.004))); },    
    toast: c0.toast, confirm: c0.confirm });    
  k.tabBubble = function (n) { const m = /<span title="[^"]*"[^>]*>[^<]*<\/span>/.exec(k.homeTilesHtml([['', '', '', '', '', n]])); return m ? m[0] : ''; };
  hold.wrap(k); k.DB = DB; k.saveDB = saveDB; k.failedSids = function () { return failedSids(ib, c0.texts); };
  return k;
}
module.exports = { kit: kit, kitFor: kitFor, v1HomeOrder: v1HomeOrder, v1HomeCust: v1HomeCust, v1Drawers: v1Drawers, inboundCounts: inboundCounts };
