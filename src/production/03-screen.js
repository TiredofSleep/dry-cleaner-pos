/* @press @screen @employee — the production screen, and its link to the records (src/production/03-screen.js) */
/* @render @clock — the shop's close time as staff read it */
function closeTimeLabel(){ var t=String((S().autoClose||{}).time||'21:00'); var m=/^(\d{1,2}):(\d{2})$/.exec(t); if(!m) return t; var h=Number(m[1]), ap=h>=12?'PM':'AM'; h=h%12||12; return h+':'+m[2]+' '+ap; }
/* @render @press — the day's bags on Admin → Production */
function closeBagsPanelHtml(){ var by=pendingBatchCounters(); var counterIds=Object.keys(by).sort(function(a,b){ return Number(a)-Number(b); }); var anyHist=(DB.batches||[]).length;
  counterIds=counterIds.filter(canCloseCounter);
  if(!counterIds.length && !anyHist) return '';
  var h='<div class="panel" style="border:2px solid #1666b0;background:#f2f8ff;margin-top:14px"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h2 style="margin:0">🎒 The day\'s bags — production commitment</h2><div class="row" style="gap:6px">'+(anyHist?'<button class="back" onclick="dailyProdAsk()">📅 Daily slip</button><button class="back" onclick="closeBagsHistory()">'+tr('🗒 History')+'</button>':'')+'</div></div>';
  h+='<p class="help" style="margin:6px 0 0">Each counter\'s day closes by itself — when its drawer closes (the slip prints with the deposit slip), or at <b>'+esc(closeTimeLabel())+'</b>. Nobody closes bags by hand: merge two sets or move a set\'s day below.</p>';
  if(!counterIds.length){ h+='<p class="muted" style="margin-top:8px">Nothing detailed yet in today\'s set.</p>'; }
  else counterIds.forEach(function(cid2){ var mineHere=(Number(cid2)===STORES.counterOf(homeStore()));
    var byStore={}; by[cid2].forEach(function(o){ (byStore[o.storeId||1]=byStore[o.storeId||1]||[]).push(o); });
    var tot=stationCounts(by[cid2]);
    h+='<div style="margin-top:10px;padding-top:10px;border-top:1px solid #cfe0f5"><div style="font-weight:700;margin-bottom:2px">'+esc(counterLabel(cid2))+' — today\'s set (open)'+(mineHere?' <span class="pill asm">this counter</span>':'')+'</div>';
    Object.keys(byStore).sort(function(a,b){return Number(a)-Number(b);}).forEach(function(sid){ var c=stationCounts(byStore[sid]);
      h+='<div style="font-size:15px"><b>'+esc(storeGroupLabel(sid).replace(' group',''))+'</b>: '+tr('Wet shirts')+' <b>'+c.WT+'</b> · '+tr('Wet pants')+' <b>'+c.WP+'</b> · '+tr('Dry pants')+' <b>'+c.DP+'</b> · '+tr('Dry other')+' <b>'+c.DT+'</b> = <b>'+c.total+'</b> '+tr('pieces')+' <span class="muted">('+c.orders+' '+tr(c.orders===1?'order':'orders')+')</span></div>'; });
    h+='<div style="font-size:14px;margin-top:2px" class="muted">Total <b>'+tot.total+'</b> '+tr('pieces')+' · '+tot.orders+' '+tr(tot.orders===1?'order':'orders')+' · 📆 expected '+esc(expectedProdLabel(expectedProdDay(isoLocal(new Date()),cid2)))+'</div></div>'; });
  h+='</div>';
  return h; }
/* @screen @admin @press — 🎒 Production */
function adminProduction(){
  var h=closeBagsPanelHtml()||'<div class="panel"><p class="muted">No pieces detailed and waiting to close.</p></div>';
  var today=todayISO(), from=isoLocal(new Date(Date.now()-7*86400000));
  var sets=(DB.batches||[]).filter(function(b){ return b && b.status!=='merged' && (b.expectedDay||'')>=from; });
  var byDay={}; sets.forEach(function(b){ (byDay[b.expectedDay||'']=byDay[b.expectedDay||'']||[]).push(b); });
  var days=Object.keys(byDay).sort();
  h+='<div class="panel" style="margin-top:14px"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><h2 style="margin:0">📆 Sets by production day</h2><div class="row" style="gap:6px"><button class="back" onclick="dailyProdAsk()">📅 Daily slip</button><button class="back" onclick="closeBagsHistory()">🗒 All closed sets</button></div></div>'+
    '<p class="help">Each closed set sits on the day it is expected on the press line — that is what the Home screen counts. Move a set to another day, or merge two sets from the same counter, whenever the floor changes the plan.</p>';
  if(!days.length) h+='<p class="muted">No sets expected in the last week or ahead.</p>';
  days.forEach(function(d){ var list=byDay[d]; var tot=list.reduce(function(t,b){ return t+((b.counts||{}).total||0); },0);
    h+='<div style="margin-top:10px;padding-top:8px;border-top:1px solid #dde6ef"><b'+(d===today?' style="color:#1d5e22"':'')+'>'+esc(d?expectedProdLabel(d):'No day set')+(d===today?' — TODAY':'')+'</b> <span class="muted">'+list.length+' set'+(list.length===1?'':'s')+' · '+tot+' pcs</span>';
    list.sort(function(a,b){ return (a.closedAt||0)-(b.closedAt||0); }).forEach(function(b){ var c=b.counts||{};
      h+='<div class="list-item" style="flex-wrap:wrap;gap:6px"><div><b>#'+(b.seq||'')+'</b> '+esc(b.label||'')+(b.name?' <b style="color:#1666b0">"'+esc(b.name)+'"</b>':'')+'<br><span class="muted" style="font-size:12.5px">closed '+esc(fmtClockDT(b.closedAt))+' · '+esc(b.closedBy||'—')+' · WT '+(c.WT||0)+' · WP '+(c.WP||0)+' · DP '+(c.DP||0)+' · DT '+(c.DT||0)+' = <b>'+(c.total||0)+'</b></span></div>'+
        '<div class="row" style="gap:4px;flex-wrap:wrap"><button class="back" onclick="batchSetDayAsk(\''+b.id+'\')">📆 Day</button><button class="back" onclick="batchMergeAsk(\''+b.id+'\')">⇄ Merge</button><button class="back" onclick="batchRename(\''+b.id+'\')">✏️ Name</button><button class="back" onclick="reprintCommitment(\''+b.id+'\')">🖨</button></div></div>'; });
    h+='</div>'; });
  h+='</div>';
  return h; }
var HOME_ES={
    '🏢 All stores':'🏢 Todas las tiendas','🆘 Support':'🆘 Soporte','⚙ Admin':'⚙ Admin',
    'Quick':'Rápido','Receive & piece count':'Recibir y contar piezas','Detail':'Detallar','Item type · upcharges · photo':'Tipo de prenda · cargos · foto','Assemble':'Ensamblar','Scan-sort into bays':'Escanear y clasificar en bahías','Rack':'Colgar','Mark ready · location':'Marcar listo · ubicación','Pickup':'Entrega','Pay & hand off':'Cobrar y entregar','Quote':'Cotización','Price estimate':'Estimado de precio','Search':'Buscar','Find any order or customer':'Buscar cualquier orden o cliente','Checklist':'Lista de tareas','Shift tasks to check off':'Tareas del turno por marcar','Route':'Ruta','Choose route + day, see everyone':'Elige ruta y día, ve a todos','Messages':'Mensajes','Texts · pickup requests · flagged issues':'Textos · solicitudes de recogida · problemas marcados','Money Owed':'Dinero adeudado','A/R · collections · statements':'Cuentas · cobros · estados de cuenta',
    'On the clock:':'En turno:','nobody clocked in':'nadie en turno','👤 Employee Hub':'👤 Portal del Empleado',
    'Not detailed':'Sin detallar','Promised today':'Prometido hoy','Overdue':'Atrasado','Drawer: {v}':'Caja: {v}','Open {m}':'Abierta {m}','Closed':'Cerrada','check in':'registrar',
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
/* @store — is this the plant */
function isPlantStore(storeId){ var s=storeById(storeId); return STORES.isPlant(storeId,s&&s.name); }
/* @nav @render — Spanish for a home-screen string */
function tr(s){ if(ehDevLang()!=='es') return s; var v=HOME_ES[s]; return v==null?s:v; }
/* @render — the Cancel footer, the twin of rowClose */
function rowCancel(label){ return '<div class="row end"><button class="back" onclick="closeModal()">'+(label||'Cancel')+'</button></div>'; }
  return { adminProduction: adminProduction, closeBagsPanelHtml: closeBagsPanelHtml, expectedProductionHtml: expectedProductionHtml, closeGroupAsk: closeGroupAsk, closeGroup: closeGroup, recordDayOpenAsk: recordDayOpenAsk, recordDayOpen: recordDayOpen, dailyProdAsk: dailyProdAsk, dailyProdPrint: dailyProdPrint, dailyProdDays: dailyProdDays, dailyProdText: dailyProdText, closeBagsHistory: closeBagsHistory, reprintCommitment: reprintCommitment, batchRename: batchRename, batchSetDayAsk: batchSetDayAsk, batchSetDay: batchSetDay, batchMergeAsk: batchMergeAsk, batchMergeDo: batchMergeDo, commitmentSlipText: commitmentSlipText, expectedProdDay: expectedProdDay, stationCounts: stationCounts, pendingBatchCounter: pendingBatchCounter, pendingBatchCounters: pendingBatchCounters, autoCloseCheck: autoCloseCheck, drawerProdAsk: drawerProdAsk, drawerProdDo: drawerProdDo };
}
const SHOP = require('./shop');
const STORES = require('./stores');
const routeM = require('./route'), adminM = require('./admin'), activityM = require('./activity');
/* @bag @log */
function kitFor(v, prod, ctx) {
  const c0 = ctx || {}, book = v.pricebook || {}, P = prod || { list: [], batchOf: {}, dayOpen: {} };
  const bs = JSON.parse(JSON.stringify(P.list || [])), bLabel = Object.create(null); bs.forEach(function (b) { bLabel[b.id] = b; });
  const os = (v.orders || []).map(function (o) { const x = routeM.v1Order(o, v.money); x.rush = !!o.rush; if (o.prodDay) x.prodDay = o.prodDay; if (o.detailStore != null) x.detailStore = o.detailStore; if (o.rungStore != null) x.rungStore = o.rungStore;
    const bid = (P.batchOf || {})[o.id]; if (bid && bLabel[bid]) { x.batchId = bid; x.batchLabel = bLabel[bid].label; x.batchClosedAt = bLabel[bid].closedAt; } return x; });
  const settings = { stores: Object.keys(book.stores || {}).map(function (id) { return adminM.v1Store(book.stores[id]); }), autoClose: book.autoClose || null, plantDays: book.plantDays || null };
  const key = function (b) { const x = Object.assign({}, b); delete x._t; return JSON.stringify(x); }, snapB = Object.create(null), snapP = Object.create(null), open0 = Object.assign({}, P.dayOpen || {});
  bs.forEach(function (b) { snapB[b.id] = key(b); }); os.forEach(function (o) { snapP[o.id] = o.prodDay || ''; });
  const DB = { orders: os, batches: bs, prices: (book.items || []).map(adminM.v1Item), dayOpenMark: Object.assign({}, P.dayOpen || {}), lastAutoClose: book.lastAutoClose || null };
  let last0 = DB.lastAutoClose;
  const hold = activityM.logHold(c0, ['batch.set', 'batch.dayOpen']);
  const saveDB = function () { const facts = [];
    if ((DB.lastAutoClose || null) !== (last0 || null) && DB.lastAutoClose) { facts.push({ type: 'pricebook.settings.set', key: 'settings', payload: { lastAutoClose: DB.lastAutoClose } }); last0 = DB.lastAutoClose; }
    DB.batches.forEach(function (b) { const k2 = key(b); if (snapB[b.id] !== k2) { const p = Object.assign({}, b); delete p._t; facts.push({ type: 'batch.set', key: b.id, payload: p }); snapB[b.id] = k2; } });
    Object.keys(DB.dayOpenMark || {}).forEach(function (k) { if (!open0[k]) { const i = k.indexOf('|'); facts.push({ type: 'batch.dayOpen', key: k, payload: { counter: Number(k.slice(0, i)), day: k.slice(i + 1) } }); open0[k] = 1; } });
    DB.orders.forEach(function (o) { if ((o.prodDay || '') !== snapP[o.id] && o.prodDay) { facts.push({ type: 'order.set', key: o.id, payload: { orderId: o.id, set: { prodDay: o.prodDay } } }); snapP[o.id] = o.prodDay; } });
    hold.save(facts); };
  const state = { store: Number(c0.store) || 1, allStores: !!c0.allStores, screen: c0.screen || 'home', params: c0.params || {} };
  const k = kit({ DB: DB, autoAllowed: c0.autoAllowed, S: function () { return settings; }, state: state, window: c0.window, modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, go: hold.pass(c0.go), saveDB: saveDB, logEvent: hold.log, empName: c0.empName, wsName: c0.wsName, val: c0.val, askText: hold.ask(c0.askText), printRaw: c0.printRaw, localStorage: c0.localStorage });
  hold.wrap(k); k.DB = DB; return k;
}
module.exports = { kit: kit, kitFor: kitFor };
