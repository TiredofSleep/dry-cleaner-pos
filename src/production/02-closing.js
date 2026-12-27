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
