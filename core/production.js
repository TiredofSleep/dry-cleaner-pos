/* @assemble @press @report — batches: what is in them and what is ready (src/production/01-batches.js) */
'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @bag @press @port */
function kit(env) {
  var DB = env.DB, autoAllowed = env.autoAllowed || function () { return false; }, S = env.S, state = env.state || { params: {} }, window = env.window || {}, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, toast = env.toast || function () {}, go = env.go || function () {}, saveDB = env.saveDB || function () {}, logEvent = env.logEvent || function () {}, uid = env.uid || function () { return 'b-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }, hlcNow = env.hlcNow || function () { return Date.now(); }, empName = env.empName || function () { return ''; }, wsName = env.wsName || function () { return ''; }, val = env.val || function () { return ''; }, askText = env.askText || function () {}, printRaw = env.printRaw || function () {}, PC = env.PC || function () { return {}; }, errNote = env.errNote || function () {}, localStorage = env.localStorage || { getItem: function () { return null; }, setItem: function () {} };
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @order @report — a date as YYYY-MM-DD in the SHOP’s timezone */
function isoLocal(d){ return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @order @report — today, in the shop’s timezone—the one string every date field, promise date and checklist bucket is keyed on */
function todayISO(){ const d=new Date(); return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @price — look a price-book item up by id */
function priceItem(id){ return DB.prices.find(p=>p.id==id); }
/* @order — look an order up by id, resolving the in-memory draft too so an unsaved ticket is still editable */
function order(id){ var d=window.__draftOrder; if(d && d.id==id) return d; return DB.orders.find(o=>o.id==id); }
/* @print — centre text in a fixed-width receipt column, truncating rather than wrapping */
function centerLine(s,w){ s=String(s==null?'':s); if(s.length>=w) return s.slice(0,w); return rep(' ',Math.floor((w-s.length)/2))+s; }
/* @print @input — repeat a character to pad a receipt column */
function rep(ch,w){ w=Math.max(0,Math.floor(w)); var s=''; for(var i=0;i<w;i++) s+=ch; return s; }
/* @print — left-wrap a note for the thermal printer */
function wrapL(s,W){ s=String(s||'').replace(/\s+/g,' ').trim(); if(!s) return ''; var out='',ln=''; s.split(' ').forEach(function(w){ if(ln && (ln.length+1+w.length)>W){ out+=ln+'\n'; ln=w; } else { ln=ln?ln+' '+w:w; } }); if(ln) out+=ln+'\n'; return out; }
/* @input @render — an ISO date to the US order a person reads */
function fmtDate(d){ if(!d) return ''; var s=String(d).slice(0,10).split('-'); return s.length===3?(s[1].replace(/^0+(?=\d)/,'')+'-'+s[2].replace(/^0+(?=\d)/,'')+'-'+s[0].slice(-2)):String(d); }

/* @payroll @render — a punch as a date and time a person can check against their own memory */
function fmtClockDT(ts){ try{ return new Date(ts).toLocaleString([],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}); }catch(e){ return ''; } }
/* @store — the default store for anything created on THIS device */
function homeStore(){ try{ var h=localStorage.getItem('dcpos_homestore'); if(h) return Number(h); }catch(e){}
  if(!state.allStores) return state.store;
  var plant=(S().stores||[]).filter(function(s){return isPlantStore(s.id);})[0]; return plant?plant.id:((S().stores[0]||{id:state.store}).id); }
/* @press — is this piece a BOTTOM for press-STATION purposes */
function pressBottom(p){ var nm=(((p&&p.name)||'')+' '+((p&&p.cat)||'')).toLowerCase(); var sv=((p&&p.service)||'').toLowerCase();
  if(/skirt|coverall|overall|jumpsuit/.test(nm)) return false;
  if(/pant|short|cargo|jean|trouser|slack/.test(nm)) return true;
  if(/bottom/.test(sv)) return true;
  return false; }
/* @press @assemble — which of the four press stations a piece belongs to—the rule the close-bags slip counts against */
function stationFor(p){ var sv=(p&&p.service)||'';
  if(/wash|fold|household|bedding|comforter|drape|linen/i.test(sv)) return '';
  return (/wet\s*press/i.test(sv)?'W':'D')+(pressBottom(p)?'P':'T'); }
/* @press @assemble — which of the four press stations a piece is owed to */
function pieceStation(l){ if(!l||l.wf) return ''; var pi=l.priceId?priceItem(l.priceId):null; if(!pi) return ''; var st=pi.station?(pi.station==='none'?'':pi.station):stationFor(pi); return (st==='WT'||st==='WP'||st==='DT'||st==='DP')?st:''; }
/* @press @assemble — how many pieces each press station is owed by a closed bag */
function stationCounts(orders){ var c={WT:0,WP:0,DT:0,DP:0,total:0,orders:0}; (orders||[]).forEach(function(o){ var any=false; (o.lines||[]).forEach(function(l){ var st=pieceStation(l); if(st){ c[st]++; c.total++; any=true; } }); if(any) c.orders++; }); return c; }
/* @assemble — can this order join a production set */
function batchReady(o){ return !o.batchId && ['Received','Detailed','In Process'].indexOf(o.status)>=0 && (o.lines||[]).some(function(l){ return l.priceId; }); }
/* @assemble @store — which COUNTER's production schedule an order belongs to */
function orderRungStore(o){ var r=Number((o&&o.rungStore!=null)?o.rungStore:((o&&o.storeId)!=null?o.storeId:1)); return STORES.counterOf(r); }
/* @assemble @store — WHERE THE PIECES WERE DETAILED */
function orderDetailStore(o){ var d=Number((o&&o.detailStore!=null)?o.detailStore:orderRungStore(o)); return STORES.counterOf(d); }
/* @assemble @report — the local day this order's pieces count toward daily production */
function orderProdDay(o){ if(o&&o.prodDay) return o.prodDay; if(o&&o.batchId){ var b=(DB.batches||[]).find(function(x){ return x.id===o.batchId; }); if(b&&b.closedAt) return isoLocal(new Date(b.closedAt)); } return ''; }
/* @assemble @report — stamp today as this order's production day the FIRST time it is recorded */
function stampProdDay(o,day){ if(o && !o.prodDay){ o.prodDay=day||isoLocal(new Date()); o._t=hlcNow(); return true; } return false; }
/* @assemble @store — the counter's name for headers */
function counterLabel(sid){ var s=storeById(Number(sid)); return 'Detailed in '+((s&&s.name)?String(s.name).split('–').pop().trim():('store '+sid)); }
/* @assemble — one counter's detailed, un-batched orders */
function pendingBatchCounter(sid){ sid=Number(sid); return (DB.orders||[]).filter(function(o){ return orderDetailStore(o)===sid && batchReady(o); }); }
/* @assemble — every counter with detailed, un-batched pieces, as {counterId:[orders]} */
function pendingBatchCounters(){ var by={}; (DB.orders||[]).forEach(function(o){ if(batchReady(o)){ var sid=orderDetailStore(o); (by[sid]=by[sid]||[]).push(o); } }); return by; }
/* @store @render — a store family in words */
function storeGroupLabel(storeId){ var s=storeById(Number(storeId)); return ((s&&s.name)?String(s.name).split('–').pop().trim():('Store '+storeId))+' group'; }
/* @assemble @print — one counter's slip */
function commitmentSlipText(b){ var W=32; var c=b.counts||{};
  var r=centerLine('PRODUCTION COMMITMENT',W)+'\n'+centerLine((b.label||'').toUpperCase(),W)+'\n';
  if(b.name) r+=centerLine('"'+b.name+'"',W)+'\n';
  r+=rep('=',W)+'\n';
  r+='Closed: '+fmtClockDT(b.closedAt)+'\n'+'By:     '+(b.closedBy||'—')+'\n';
  if(b.expectedDay) r+='EXPECTED PRODUCTION:\n'+centerLine('** '+expectedProdLabel(b.expectedDay).toUpperCase()+' **',W)+'\n';
  var cbs=b.countsByStore;
  if(cbs && Object.keys(cbs).length){
    Object.keys(cbs).sort(function(a,b2){ return Number(a)-Number(b2); }).forEach(function(sid){ var s=cbs[sid]||{};
      r+=rep('-',W)+'\n'+String(storeGroupLabel(sid)).toUpperCase().replace(/ GROUP$/,'')+'\n';
      r+='Wet Press Shirts:   '+(s.WT||0)+'\n'+'Wet Press Pants:    '+(s.WP||0)+'\n'+'Dry Press Pants:    '+(s.DP||0)+'\n'+'Dry Press (other):  '+(s.DT||0)+'\n';
      r+='Pieces / orders:    '+(s.total||0)+' / '+(s.orders||0)+'\n'; });
    r+=rep('=',W)+'\n';
    r+='TOTAL Wet Shirts:   '+(c.WT||0)+'\n'+'TOTAL Wet Pants:    '+(c.WP||0)+'\n'+'TOTAL Dry Pants:    '+(c.DP||0)+'\n'+'TOTAL Dry (other):  '+(c.DT||0)+'\n';
  } else {
    r+=rep('-',W)+'\n';
    r+='Wet Press Shirts:   '+(c.WT||0)+'\n'+'Wet Press Pants:    '+(c.WP||0)+'\n'+'Dry Press Pants:    '+(c.DP||0)+'\n'+'Dry Press (other):  '+(c.DT||0)+'\n'+rep('-',W)+'\n';
  }
  r+='TOTAL PRESS PIECES: '+(c.total||0)+'\n'+'Orders:             '+(c.orders||0)+'\n'+rep('=',W)+'\n';
  r+=centerLine('committed to production',W)+'\n'+centerLine('group #'+(b.seq||''),W)+'\n';
  return r; }
/* @print — prints a closed set's production commitment slip on its store's printer */
function printCommitmentSlip(b){ var cfg=PC('bag'); printRaw(commitmentSlipText(b), cfg.width||32, cfg.fontPx||13, 1, false, null, b.storeId, ''); }
/* @press @report — the expected PRESSING date for a set closed on `iso` at counter `ctr` */
function expectedProdDay(iso,ctr){ var TGT=STORES.isAway(Number(ctr))?SHOP.PRESS_DAY.away:SHOP.PRESS_DAY.plant;
  var d=new Date(iso+'T12:00:00'); if(isNaN(d)) return '';
  var pd=S().plantDays; if(pd&&pd.length){
    var w0=d.getDay(); if(STORES.isAway(Number(ctr))) while(d.getDay()!==TGT[w0]) d.setDate(d.getDate()+1); else if(TGT[w0]!==w0) d.setDate(d.getDate()+1);
    while(pd.indexOf(d.getDay())<0) d.setDate(d.getDate()+1); return isoLocal(d); }
  var tgt=TGT[d.getDay()]; while(d.getDay()!==tgt) d.setDate(d.getDate()+1);
  return isoLocal(d); }
/* @press @report — "Thu, Sep 10" for the slips */
function expectedProdLabel(iso){ if(!iso) return ''; var d=new Date(iso+'T12:00:00'); return d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}); }
/* @assemble */
function canCloseCounter(cid){ return !!state.allStores || Number(state.store)===Number(cid); }
/* @assemble — the close-bags confirm for one counter */
function closeGroupAsk(counterId){ counterId=Number(counterId); if(!canCloseCounter(counterId)){ toast('🎒 That counter prints and closes its own production commitment — this station closes only "'+counterLabel(Number(state.store))+'"'); return; }
  var orders=pendingBatchCounter(counterId); if(!orders.length){ toast('Nothing detailed to close'); return; } var nm=counterLabel(counterId);
  var byStore={}; orders.forEach(function(o){ (byStore[o.storeId||1]=byStore[o.storeId||1]||[]).push(o); });
  var blocks='', T=0;
  Object.keys(byStore).sort(function(a,b){return Number(a)-Number(b);}).forEach(function(sid){ var c=stationCounts(byStore[sid]); T+=c.total;
    blocks+='<div style="margin-top:6px"><b>'+esc(storeGroupLabel(sid))+'</b><br>Wet shirts <b>'+c.WT+'</b> · Wet pants <b>'+c.WP+'</b> · Dry pants <b>'+c.DP+'</b> · Dry other <b>'+c.DT+'</b> = <b>'+c.total+'</b> pcs ('+c.orders+' order'+(c.orders===1?'':'s')+')</div>'; });
  modal('<div style="text-align:center"><div style="font-size:38px">🎒</div><h2 style="margin:6px 0">Close the bags — '+esc(nm)+'?</h2></div>'+
    '<div style="background:#f2f8ff;border:1px solid #bcd8f5;border-radius:8px;padding:12px;font-size:15px;line-height:1.6">'+blocks+
    '<span style="border-top:1px solid #bcd8f5;display:block;margin-top:8px;padding-top:6px">TOTAL: <b>'+T+'</b> pieces</span></div>'+
    '<p style="text-align:center;font-size:16px">📆 Expected production: <b>'+esc(expectedProdLabel(expectedProdDay(isoLocal(new Date()),counterId)))+'</b>'+((STORES.isAway(counterId)&&orders.some(function(o){ return o.rush; }))?'<br>⚡ '+orders.filter(function(o){ return o.rush; }).length+' RUSH order(s) go on their own slip for <b>'+esc(expectedProdLabel(setExpectedDay(isoLocal(new Date()),2,true)))+'</b>':'')+'</p>'+
    '<p class="help">Locks the clothes rung in at THIS counter as one production group and prints the slip — each store counted separately on it. The other counter closes on its own schedule. Pieces detailed after this start the next group.</p>'+
    '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="closeGroup('+counterId+')">🎒 Close &amp; print slip ▶</button></div>'); }
/* @press @report — the expected pressing day for a set */
function setExpectedDay(iso,counterId,rush){ return expectedProdDay(iso, (rush && STORES.isAway(Number(counterId))) ? STORES.plantId : counterId); }
/* @assemble — locks ONE COUNTER's rung-in pieces into a numbered production group, counted per store on the slip */
function closeGroup(counterId, opts){ opts=opts||{}; counterId=Number(counterId);
  if(!opts.auto && !canCloseCounter(counterId)){ toast('🎒 That counter closes its own production commitment'); return null; }
  var all=pendingBatchCounter(counterId); if(!all.length){ if(!opts.auto) toast('Nothing detailed to close'); return null; }
  if(STORES.isAway(counterId) && !opts.rushSplit){ var _rush=all.filter(function(o){ return !!o.rush; }), _norm=all.filter(function(o){ return !o.rush; });
    if(_rush.length){ var _q=Object.assign({},opts,{rushSplit:true, silent:true});
      var bN=_norm.length?closeGroup(counterId, Object.assign({},_q,{only:_norm})):null;
      var bR=closeGroup(counterId, Object.assign({},_q,{only:_rush, rush:true}));
      if(!opts.auto){ try{ closeModal(); }catch(e){} toast('🎒 '+counterLabel(counterId)+' closed — '+(bN?((bN.counts||{}).total||0)+' pieces + ':'')+((bR&&bR.counts||{}).total||0)+' RUSH pieces on their own slip'); go(state.screen||'home', state.params||{}); }
      return bN||bR; } }
  var orders=opts.only||all;
  var cnt=stationCounts(orders); DB.batches=DB.batches||[]; var seq=DB.batches.length+1; var label=counterLabel(counterId);
  var byStore={}; orders.forEach(function(o){ (byStore[o.storeId||1]=byStore[o.storeId||1]||[]).push(o); });
  var cbs={}; Object.keys(byStore).forEach(function(sid){ cbs[sid]=stationCounts(byStore[sid]); });
  if(opts.rush) label+=' — RUSH';
  var b={ id:uid(), storeId:counterId, counter:counterId, label:label, seq:seq, closedAt:Date.now(), expectedDay:setExpectedDay(isoLocal(new Date()),counterId,opts.rush), rush:!!opts.rush, closedBy:(opts.auto?'Auto (end of day)':(empName()||'—')), ws:wsName(), counts:cnt, countsByStore:cbs, orderIds:orders.map(function(o){return o.id;}), auto:!!opts.auto, _t:hlcNow() };
  DB.batches.push(b);
  var cday=isoLocal(new Date(b.closedAt));
  orders.forEach(function(o){ o.batchId=b.id; o.batchClosedAt=b.closedAt; o.batchLabel=b.label; stampProdDay(o,cday); o._t=hlcNow(); });
  saveDB(); logEvent('Bags closed', b.label+' #'+seq+' · '+cnt.orders+' orders · '+cnt.total+' pieces (WT'+cnt.WT+' WP'+cnt.WP+' DP'+cnt.DP+' DT'+cnt.DT+') · '+Object.keys(cbs).map(function(sid){ return storeGroupLabel(sid).replace(' group','')+' '+(cbs[sid].total||0); }).join(' / ')+(opts.auto?' · AUTO':' · by '+(empName()||'—')));
  if(!opts.noPrint){ try{ printCommitmentSlip(b); }catch(e){} }
  if(!opts.auto && !opts.silent){ try{ closeModal(); }catch(e){} toast('🎒 '+b.label+' closed — '+cnt.total+' pieces · slip printing'); go(state.screen||'home', state.params||{}); }
  return b; }
/* @assemble — record the day total for one counter, leaving its bags open */
function recordDayOpen(counterId, opts){ opts=opts||{}; counterId=Number(counterId);
  if(!opts.auto && !canCloseCounter(counterId)){ toast('🎒 That counter records its own production commitment — this station handles only "'+counterLabel(Number(state.store))+'"'); return null; }
  var pend=pendingBatchCounter(counterId);
  var fresh=pend.filter(function(o){ return !o.prodDay; });
  if(!fresh.length){ if(!opts.auto) toast('No new detailed pieces to record for today'); return null; }
  var today=isoLocal(new Date()); var cnt=stationCounts(fresh);
  fresh.forEach(function(o){ stampProdDay(o,today); });
  DB.dayOpenMark=DB.dayOpenMark||{}; DB.dayOpenMark[counterId+'|'+today]=1;
  saveDB();
  logEvent('Day total recorded — bags left OPEN', counterLabel(counterId)+' · '+today+' · '+cnt.orders+' orders · '+cnt.total+' pieces (WT'+cnt.WT+' WP'+cnt.WP+' DP'+cnt.DP+' DT'+cnt.DT+') · by '+(opts.auto?'Auto (end of day)':(empName()||'—')));
  if(!opts.auto){ try{ closeModal(); }catch(e){} toast('📋 Recorded '+cnt.total+' pieces for today — bags left OPEN'); go(state.screen||'home', state.params||{}); }
  return cnt; }
/* @press @report @assemble — the end of a production day, and batches renamed or merged (src/production/02-closing.js) */
/* @assemble @clock */
function closedAtDrawerToday(cid,today){ return (DB.batches||[]).some(function(b){ var c=(b.counter!=null)?Number(b.counter):STORES.counterOf(b.storeId); return c===Number(cid) && !b.auto && !b.rush && b.status!=='merged' && b.closedAt && isoLocal(new Date(b.closedAt))===today; }); }
/* @assemble @clock — the nightly close */
function autoCloseCheck(){ if(!autoAllowed()) return;     try{ var s=S().autoClose||{}; var t=s.time||'21:00'; var now=new Date(); var hm=(''+now.getHours()).padStart(2,'0')+':'+(''+now.getMinutes()).padStart(2,'0'); var today=isoLocal(now); if(hm<t) return; if(DB.lastAutoClose===today) return; DB.lastAutoClose=today; var by=pendingBatchCounters(); var ids=Object.keys(by); if(!ids.length){ saveDB(true); return; } var any=false; ids.forEach(function(sid){ if(DB.dayOpenMark && DB.dayOpenMark[Number(sid)+'|'+today]){ recordDayOpen(Number(sid),{auto:true}); any=true; return; } if(closedAtDrawerToday(Number(sid),today)) return; closeGroup(Number(sid),{auto:true,noPrint:true}); any=true; }); if(!any) saveDB(true); }catch(e){} }
/* @press @drawer — the drawer just closed */
function drawerProdAsk(){ var ctr=STORES.counterOf(homeStore());
  var pending=pendingBatchCounter(ctr);
  var today=isoLocal(new Date());
  var todaysGroups=(DB.batches||[]).filter(function(b){ return b.closedAt && isoLocal(new Date(b.closedAt))===today; });
  if(!pending.length && !todaysGroups.length) return;
  var nm=counterLabel(ctr), body='';
  if(pending.length){ var c=stationCounts(pending); body+='<p style="font-size:16px;text-align:center"><b>'+c.total+'</b> detailed piece'+(c.total===1?'':'s')+' ('+c.orders+' order'+(c.orders===1?'':'s')+') waiting to close — <b>'+esc(nm)+'</b>.</p>'; }
  else body+='<p class="muted" style="text-align:center">Nothing left to close — '+todaysGroups.length+' group'+(todaysGroups.length===1?'':'s')+' closed today.</p>';
  modal('<div style="text-align:center"><div style="font-size:40px">🎒</div><h2 style="margin:6px 0">Close production for the day?</h2></div>'+body+
    '<p class="help">'+(pending.length?'Closes the group (its commitment slip prints) and prints':'Prints')+' today\'s daily production slip — each store counted separately, combined totals added by hand.</p>'+
    '<div class="row end"><button class="back" onclick="closeModal()">Not now</button><button class="btn green big" onclick="drawerProdDo()">🎒 Close &amp; print the day ▶</button></div>'); }
/* @press @drawer — closes this counter's bags if any are waiting and prints today's production slip, after the drawer closes */
function drawerProdDo(){ closeModal(); var ctr=STORES.counterOf(homeStore());
  if(pendingBatchCounter(ctr).length){ closeGroup(ctr); }
  dailyProdPrint(isoLocal(new Date())); }
/* @assemble — confirm dialog for "record today's total, leave bags open" */
function recordDayOpenAsk(counterId){ counterId=Number(counterId); if(!canCloseCounter(counterId)){ toast('🎒 That counter records its own production commitment — this station handles only "'+counterLabel(Number(state.store))+'"'); return; }
  var pend=pendingBatchCounter(counterId); var fresh=pend.filter(function(o){ return !o.prodDay; });
  if(!fresh.length){ toast('No new detailed pieces to record for today'); return; } var nm=counterLabel(counterId); var c=stationCounts(fresh);
  modal('<div style="text-align:center"><div style="font-size:38px">📋</div><h2 style="margin:6px 0">Record today’s total &mdash; leave bags OPEN?</h2><div class="muted">'+esc(nm)+'</div></div>'+
    '<div style="background:#fff7ec;border:1px solid #f0d8ac;border-radius:8px;padding:12px;font-size:15px;line-height:1.6">Wet shirts <b>'+c.WT+'</b> · Wet pants <b>'+c.WP+'</b> · Dry pants <b>'+c.DP+'</b> · Dry other <b>'+c.DT+'</b><span style="border-top:1px solid #f0d8ac;display:block;margin-top:8px;padding-top:6px">TODAY’S TOTAL: <b>'+c.total+'</b> pieces ('+c.orders+' order'+(c.orders===1?'':'s')+')</span></div>'+
    '<p class="help">Records these pieces on <b>today’s</b> daily production slip and stops the end-of-day auto-close for this counter, but does <b>not</b> close a group or print a commitment slip. The bags stay OPEN and these pieces stay in the list &mdash; close them whenever you physically do. Pieces detailed after this count on their own day.</p>'+
    '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn" style="background:#c98a1e" onclick="recordDayOpen('+counterId+')">📋 Record &amp; leave open ▶</button></div>'); }
/* @assemble @press @report — every day with production recorded, newest first, with that day's orders */
function dailyProdDays(){ var by={}; (DB.orders||[]).forEach(function(o){ var d=orderProdDay(o); if(!d) return; (by[d]=by[d]||[]).push(o); });
  return Object.keys(by).sort().reverse().map(function(d){ return {day:d, orders:by[d]}; }); }
/* @press @report — one day's production */
function dailyProdText(day,orders){ var W=32;
  var r=centerLine('DAILY PRODUCTION SLIP',W)+'\n'+centerLine(fmtDate(day),W)+'\n';
  var byCtr={};
  (orders||[]).forEach(function(o){ var ctr=orderDetailStore(o);
    var t=(byCtr[ctr]=byCtr[ctr]||{orders:[], seqs:{}, open:0});
    t.orders.push(o);
    if(o.batchId){ var b=(DB.batches||[]).find(function(x){ return x.id===o.batchId; }); if(b){ var into=b; while(into&&into.status==='merged'){ into=(DB.batches||[]).find(function(x){ return x.id===into.mergedInto; })||null; } var bb=into||b; t.seqs[bb.id]='#'+(bb.seq||'?')+(bb.name?' "'+bb.name+'"':'')+(bb.expectedDay?' >'+expectedProdLabel(bb.expectedDay):''); } }
    else t.open++; });
  Object.keys(byCtr).sort(function(a,b){ return Number(a)-Number(b); }).forEach(function(ctr){ var s=byCtr[ctr]; var c=stationCounts(s.orders);
    var groups=Object.keys(s.seqs).map(function(k){ return s.seqs[k]; }); if(s.open) groups.push('OPEN (bags not closed)');
    r+=rep('=',W)+'\n'+centerLine(String(counterLabel(ctr)).toUpperCase(),W)+'\n';
    r+=wrapL('Groups: '+(groups.length?groups.join(' | '):'—'),W)+rep('-',W)+'\n';
    r+='Wet Press Shirts:   '+c.WT+'\n'+'Wet Press Pants:    '+c.WP+'\n'+'Dry Press Pants:    '+c.DP+'\n'+'Dry Press (other):  '+c.DT+'\n';
    r+='Pieces / orders:    '+c.total+' / '+c.orders+'\n'; });
  r+=rep('=',W)+'\n'+centerLine('combined totals are added',W)+'\n'+centerLine('BY HAND, never printed',W)+'\n';
  return r; }
/* @press @print @render — the days of production to print a slip for */
function dailyProdAsk(){ var days=dailyProdDays().slice(0,14);
  var h='<h2>📅 Daily production slip</h2><p class="help">One report per day — everything detailed that day, each store counted separately, then the totals. Days where the bags were left open are included too (marked OPEN on the slip).</p>';
  if(!days.length) h+='<p class="muted">No production recorded yet.</p>';
  else h+=days.map(function(d){ var c=stationCounts(d.orders); var openN=d.orders.filter(function(o){ return !o.batchId; }).length;
    return '<div class="list-item"><div><b>'+esc(fmtDate(d.day))+'</b> <span class="muted">'+c.orders+' order'+(c.orders===1?'':'s')+' · '+c.total+' pcs'+(openN?' · <span style="color:#c98a1e">'+openN+' open</span>':'')+'</span></div><button class="btn" onclick="dailyProdPrint('+jsArg(d.day)+')">🖨 Print</button></div>'; }).join('');
  h+=rowCancel('Close');
  modal(h); }
/* @press @report @print — prints one day's production slip, logged */
function dailyProdPrint(day){ var d=dailyProdDays().find(function(x){ return x.day===day; }); if(!d){ toast('No production recorded that day'); return; }
  var cfg=PC('bag'); try{ printRaw(dailyProdText(d.day,d.orders), cfg.width||32, cfg.fontPx||13, 1, false, null, homeStore(), ''); }catch(e){}
  logEvent('Daily production slip', fmtDate(day)+' · '+stationCounts(d.orders).total+' pcs · printed by '+(empName()||'—'));
  toast('🖨 Daily slip printing — '+fmtDate(day)); }
/* @assemble — the closed-sets ledger */
function closeBagsHistory(){ var bs=(DB.batches||[]).slice().sort(function(a,b){ return (b.closedAt||0)-(a.closedAt||0); }).slice(0,60);
  var h='<h2>🗒 Closed groups</h2>'; if(!bs.length) h+='<p class="muted">None closed yet.</p>';
  else h+=bs.map(function(b){ var c=b.counts||{}; var cbs=b.countsByStore;
    if(b.status==='merged'){ var into=(DB.batches||[]).find(function(x){ return x.id===b.mergedInto; });
      return '<div class="list-item" style="opacity:.55"><div><b>'+esc(b.label)+' #'+(b.seq||'')+'</b>'+(b.name?' "'+esc(b.name)+'"':'')+' <span class="chip">⇄ merged into #'+((into&&into.seq)||'?')+'</span></div></div>'; }
    var brk=(cbs&&Object.keys(cbs).length>1)?('<br><span class="muted" style="font-size:12px">'+Object.keys(cbs).sort(function(a,b2){return Number(a)-Number(b2);}).map(function(sid){ return esc(storeGroupLabel(sid).replace(' group',''))+' '+((cbs[sid]||{}).total||0); }).join(' · ')+'</span>'):'';
    return '<div class="list-item"><div><b>'+esc(b.label)+' #'+(b.seq||'')+'</b>'+(b.name?' <b style="color:#1666b0">"'+esc(b.name)+'"</b>':'')+' <span class="muted">'+esc(fmtClockDT(b.closedAt))+' · '+esc(b.closedBy||'—')+'</span>'+(b.expectedDay?'<br><span style="font-size:12.5px">📆 Expected production: <b>'+esc(expectedProdLabel(b.expectedDay))+'</b></span>':'')+'<br><span class="muted" style="font-size:12px">Wet shirts '+(c.WT||0)+' · Wet pants '+(c.WP||0)+' · Dry pants '+(c.DP||0)+' · Dry other '+(c.DT||0)+' = <b>'+(c.total||0)+'</b> pcs</span>'+brk+'</div><div style="white-space:nowrap"><button class="back" title="Name / rename this set" onclick="batchRename(\''+b.id+'\')">✏️</button> <button class="back" title="Merge another set of the SAME counter into this one" onclick="batchMergeAsk(\''+b.id+'\')">⇄</button> <button class="btn" onclick="reprintCommitment(\''+b.id+'\')">🖨</button></div></div>'; }).join('');
  h+=rowCancel('Close');
  modal(h,'wide'); }
/* @assemble — reprints a closed set's commitment slip */
function reprintCommitment(id){ var b=(DB.batches||[]).find(function(x){ return x.id===id; }); if(!b) return; try{ printCommitmentSlip(b); toast('🖨 Reprinting slip'); }catch(e){} }
/* @press @report — name or rename a closed set */
function batchRename(id){ var b=(DB.batches||[]).find(function(x){ return x.id===id; }); if(!b||b.status==='merged') return;
  askText({title:'✏️ Name this set', label:'A short name for '+(b.label||'')+' #'+(b.seq||''), value:b.name||'', placeholder:'e.g. Saturday extras'}, function(v){
    v=String(v||'').trim().slice(0,40); var old=b.name||''; b.name=v; b._t=hlcNow(); saveDB();
    logEvent('Set renamed', (b.label||'')+' #'+(b.seq||'')+(old?' "'+old+'"':'')+' → "'+v+'" · by '+(empName()||'—'));
    toast('✏️ '+(v?('Named "'+v+'"'):'Name cleared')); closeBagsHistory(); }); }
/* @press @report — move a closed set to a different expected production day */
function batchSetDayAsk(id){ var b=(DB.batches||[]).find(function(x){ return x.id===id; }); if(!b||b.status==='merged') return;
  modal('<h2>📆 Production day — '+esc(b.label||'')+' #'+(b.seq||'')+'</h2><p class="help">The day this set is expected on the press line. The Home screen readout counts it on this day.</p>'+
    '<label>Expected production day</label><input id="bsday" type="date" value="'+esc(b.expectedDay||todayISO())+'">'+
    '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="batchSetDay(\''+b.id+'\')">Save ▶</button></div>'); }
/* @press @report — moves a closed set to the picked expected production day, logged */
function batchSetDay(id){ var b=(DB.batches||[]).find(function(x){ return x.id===id; }); if(!b||b.status==='merged'){ closeModal(); return; }
  var v=String(val('bsday')||'').trim(); if(!/^\d{4}-\d{2}-\d{2}$/.test(v)){ toast('Pick a date'); return; }
  var old=b.expectedDay||''; if(old===v){ closeModal(); return; }
  b.expectedDay=v; b._t=hlcNow(); saveDB();
  logEvent('Set production day changed', (b.label||'')+' #'+(b.seq||'')+(b.name?' "'+b.name+'"':'')+' · '+(old?expectedProdLabel(old):'none')+' → '+expectedProdLabel(v)+' · by '+(empName()||'—'));
  closeModal(); toast('📆 #'+(b.seq||'')+' → '+expectedProdLabel(v)); go('admin',{tab:'production'}); }
/* @press @report — pick the set to fold INTO this one */
function batchMergeAsk(id){ var b=(DB.batches||[]).find(function(x){ return x.id===id; }); if(!b||b.status==='merged') return;
  var ctr=(b.counter!=null)?Number(b.counter):STORES.counterOf(b.storeId);
  var cands=(DB.batches||[]).filter(function(x){ return x.id!==b.id && x.status!=='merged' &&
    (((x.counter!=null)?Number(x.counter):STORES.counterOf(x.storeId))===ctr); }).sort(function(a,b2){ return (b2.closedAt||0)-(a.closedAt||0); }).slice(0,10);
  if(!cands.length){ toast('No other '+counterLabel(ctr)+' set to merge'); return; }
  modal('<h2>⇄ Merge into '+esc(b.label)+' #'+(b.seq||'')+(b.name?' "'+esc(b.name)+'"':'')+'</h2>'+
    '<p class="help">Pick the set to fold IN. Its pieces, counts and orders move into #'+(b.seq||'')+'; the folded set stays on record marked merged. Only '+esc(counterLabel(ctr))+' sets are offered — the two counters have different rules and never mix.</p>'+
    cands.map(function(x){ var xc=x.counts||{}; return '<div class="list-item"><div><b>#'+(x.seq||'')+'</b>'+(x.name?' "'+esc(x.name)+'"':'')+' <span class="muted">'+esc(fmtClockDT(x.closedAt))+' · '+(xc.total||0)+' pcs</span></div><button class="btn" onclick="batchMergeDo(\''+x.id+'\',\''+b.id+'\')">⇄ Fold in</button></div>'; }).join('')+
    rowCancel('Cancel'));
}
/* @press @report — fold `fromId` into `intoId` */
function batchMergeDo(fromId,intoId){ var f=(DB.batches||[]).find(function(x){ return x.id===fromId; }), t=(DB.batches||[]).find(function(x){ return x.id===intoId; });
  if(!f||!t||f.status==='merged'||t.status==='merged'||f.id===t.id){ closeModal(); return; }
  var cf=(f.counter!=null)?Number(f.counter):STORES.counterOf(f.storeId), ct=(t.counter!=null)?Number(t.counter):STORES.counterOf(t.storeId);
  if(cf!==ct){ toast('🚫 Different detailing counters — '+STORES.counterNames()+' sets never merge'); return; }
  t.orderIds=(t.orderIds||[]).concat(f.orderIds||[]);
  ['WT','WP','DP','DT','total','orders'].forEach(function(k){ (t.counts=t.counts||{})[k]=(t.counts[k]||0)+((f.counts||{})[k]||0); });
  t.countsByStore=t.countsByStore||{}; Object.keys(f.countsByStore||{}).forEach(function(sid){ var a=(t.countsByStore[sid]=t.countsByStore[sid]||{WT:0,WP:0,DP:0,DT:0,total:0,orders:0});
    ['WT','WP','DP','DT','total','orders'].forEach(function(k){ a[k]=(a[k]||0)+((f.countsByStore[sid]||{})[k]||0); }); });
  (f.orderIds||[]).forEach(function(oid){ var o=order(oid); if(o){ o.batchId=t.id; o.batchLabel=t.label; o._t=hlcNow(); } });
  f.status='merged'; f.mergedInto=t.id; f._t=hlcNow(); t._t=hlcNow();
  saveDB(); logEvent('Sets merged', (f.label||'')+' #'+(f.seq||'')+(f.name?' "'+f.name+'"':'')+' folded into #'+(t.seq||'')+(t.name?' "'+t.name+'"':'')+' · now '+(t.counts.total||0)+' pcs · by '+(empName()||'—'));
  closeModal(); toast('⇄ #'+(f.seq||'')+' folded into #'+(t.seq||'')+' — '+(t.counts.total||0)+' pcs'); closeBagsHistory(); }
/* @render @press @report — Home's expected production panel */
function expectedProductionHtml(){ try{
  var today=todayISO();
  var due=(DB.batches||[]).filter(function(b){ return b && b.status!=='merged' && b.expectedDay===today; });
  if(!due.length){
    var next=(DB.batches||[]).filter(function(b){ return b && b.status!=='merged' && b.expectedDay && b.expectedDay>today; })
      .sort(function(a,b){ return a.expectedDay<b.expectedDay?-1:1; })[0];
    if(!next) return '';
    var nAll=(DB.batches||[]).filter(function(b){ return b && b.status!=='merged' && b.expectedDay===next.expectedDay; });
    var nPcs=nAll.reduce(function(s,b){ return s+((b.counts||{}).total||0); },0);
    return '<div class="panel" style="margin-top:14px;grid-column:1/-1"><b>📆 Expected production</b> <span class="muted">— nothing expected today · next: <b>'+esc(expectedProdLabel(next.expectedDay))+'</b>, '+nAll.length+' set'+(nAll.length===1?'':'s')+' · '+nPcs+' pcs</span></div>';
  }
  var FAM={}; STORES.counterIds.forEach(function(id){ FAM[id]=STORES.name(id)+(STORES.routeStoreId!=null&&id===STORES.routeCounter?' (incl. route)':''); });
  var byFam={}, T={WT:0,WP:0,DP:0,DT:0,total:0};
  due.forEach(function(b){ var cbs=b.countsByStore || (function(){ var o={}; o[b.storeId||1]=b.counts||{}; return o; })();
    Object.keys(cbs).forEach(function(sid){ var fam=STORES.familyOf(sid);
      var t=(byFam[fam]=byFam[fam]||{WT:0,WP:0,DP:0,DT:0,total:0});
      ['WT','WP','DP','DT','total'].forEach(function(k){ var v=(cbs[sid]||{})[k]||0; t[k]+=v; T[k]+=v; }); }); });
  var h='<div class="panel" style="border:2px solid #2e7d32;background:#eef7ee;margin-top:14px;grid-column:1/-1">'+
    '<div style="font-weight:800;color:#1d5e22;font-size:16px">📆 Expected production TODAY — '+T.total+' piece'+(T.total===1?'':'s')+
    ' <span class="muted" style="font-weight:400;font-size:12.5px">sets '+due.map(function(b){ return '#'+(b.seq||'?')+(b.name?' "'+esc(b.name)+'"':''); }).join(' · ')+'</span></div>';
  STORES.counterIds.forEach(function(fam){ var t=byFam[fam]; if(!t||!t.total) return;
    h+='<div style="margin-top:8px;padding-top:8px;border-top:1px solid #cfe4cf"><b>'+FAM[fam]+'</b>'+
      '<div style="font-size:15px;margin-top:2px">Wet shirts <b>'+t.WT+'</b> · Wet pants <b>'+t.WP+'</b> · Dry pants <b>'+t.DP+'</b> · Dry other <b>'+t.DT+'</b> &nbsp;=&nbsp; <b>'+t.total+'</b> pcs</div></div>'; });
  h+='<div style="margin-top:8px;padding-top:8px;border-top:2px solid #9ccc9c;font-size:15px"><b>Combined</b> — Wet shirts <b>'+T.WT+'</b> · Wet pants <b>'+T.WP+'</b> · Dry pants <b>'+T.DP+'</b> · Dry other <b>'+T.DT+'</b></div>';
  h+='</div>';
  return h; }catch(e){ try{ errNote('expectedProductionHtml: '+(e&&e.message||e)); }catch(_e){} return ''; } }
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
