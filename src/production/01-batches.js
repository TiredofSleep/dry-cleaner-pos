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
