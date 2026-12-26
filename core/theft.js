'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @audit @port */
function kit(env) {
  var DB = env.DB, state = env.state || { params: {} }, can = env.can || function () { return false; }, denyMsg = env.denyMsg || function () {};
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @order @report — a date as YYYY-MM-DD in the SHOP’s timezone */
function isoLocal(d){ return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @audit @report — a typed date as the first or last moment of that day, for the watch's date range */
function twMs(d,end){ try{ return new Date(d+'T'+(end?'23:59:59.999':'00:00:00')).getTime()||(end?Infinity:0); }catch(e){ return end?Infinity:0; } }
/* @audit @drawer @report @render — Admin → Theft watch for a date range */
function adminTheftWatch(){ if(!can('reports')){ denyMsg(); return ''; }
  var today=isoLocal(new Date()); var from=state.params.twfrom||today, to=state.params.twto||today; var fMs=twMs(from,false), tMs=twMs(to,true);
  var inR=function(ms){ return ms>=fMs && ms<=tMs; };
  var RISK={'VOID order':'void','Discount':'disc','Store credit':'cred','Account status':'acct','Free-rush flag':'acct','HSL changed':'hsl','Refund':'ref','Account payment':'cred','Account credit':'cred','Customer export':'exfil','Card declined':'decl','Card settings':'cfg','Pickup not paid':'unpaid','Redo — no charge':'redo','Redo taken off':'redo'};
  var acts=(DB.activity||[]).filter(function(a){ return RISK[a.type] && inR(a.ts||0); });
  var cnt=function(type){ return acts.filter(function(a){return a.type===type;}).length; };
  var voids=(DB.orders||[]).filter(function(o){ return o.voided && inR(o.voided.at||0); }); var voidSum=voids.reduce(function(s,o){ return s+(o.voided.value||0); },0);
  var refundPays=(DB.payments||[]).filter(function(p){ return /^Refund/.test(p.method||'') && inR(p.date||0); }); var refundSum=refundPays.reduce(function(s,p){ return s+Math.abs(p.amount||0); },0);
  var unpaids=(DB.orders||[]).filter(function(o){ return o.unpaidPickup && inR(o.unpaidPickup.at||0); }); var unpaidSum=unpaids.reduce(function(s,o){ return s+(o.unpaidPickup.amount||0); },0);
  var redos=(DB.redos||[]).filter(function(r){ return inR(r.at||0); }), redoBook=redos.reduce(function(s,r){ return s+(r.book||0); },0);
  var discSum=0, discCnt=0; (DB.orders||[]).filter(function(o){ return o.pickedAt && inR(o.pickedAt); }).forEach(function(o){ (o.orderUpcharges||[]).forEach(function(u){ if(u.name==='Discount'){ discSum+=Math.abs(u.amt||0); discCnt++; } }); });
  var drOS=0, drBad=0; Object.keys(DB.drawers||{}).forEach(function(k){ var d=DB.drawers[k], date=(k.split('|')[1]||''); if(d&&d.status==='closed'&&d.close&&date>=from&&date<=to){ drOS+=(d.close.overShort||0); if(Math.abs(d.close.overShort||0)>=1) drBad++; } });
  var h='<div class="row between"><h2 style="margin:0">🛡️ Owner’s Theft Watch</h2><div><button class="back" onclick="twQuick(\'today\')">Today</button> <button class="back" onclick="twQuick(\'7\')">7 days</button> <button class="back" onclick="twQuick(\'month\')">Month</button></div></div>';
  h+='<p class="help">Every money-sensitive action in one place. Each line is also in the un-erasable activity log. Red = present in this range.</p>';
  h+='<div class="row" style="gap:8px;align-items:center;margin:6px 0"><label style="margin:0">From</label><input type="date" value="'+esc(from)+'" onchange="go(\'admin\',{tab:\'theft\',twfrom:this.value,twto:'+jsArg(to)+'})"><label style="margin:0">To</label><input type="date" value="'+esc(to)+'" onchange="go(\'admin\',{tab:\'theft\',twfrom:'+jsArg(from)+',twto:this.value})"></div>';
  function tile(ico,n,lbl,sub,danger){ return '<div class="box" style="'+(danger?'border:2px solid #c0392b':'')+'"><div class="n">'+ico+' '+n+'</div><div class="l">'+lbl+(sub?'<br><span class="muted">'+sub+'</span>':'')+'</div></div>'; }
  h+='<div class="kpi" style="margin-top:6px">'+
    tile('⛔',voids.length,'Voids',money(voidSum),voids.length>0)+
    tile('🏷️',discCnt,'Discounts',money(discSum),discCnt>0)+
    tile('↩',refundPays.length,'Refunds',money(refundSum),refundPays.length>0)+
    tile('🎟',cnt('Store credit'),'Store credit','',cnt('Store credit')>0)+
    tile('🏦',cnt('Account status'),'Account flips','',cnt('Account status')>0)+
    tile('🏷️',cnt('HSL changed'),'HSL re-tags','',cnt('HSL changed')>0)+
    tile((Math.abs(drOS)<1?'✅':'⚠'),money(drOS),'Drawer over/short',(drBad||0)+' off',drBad>0)+
    tile('📤',cnt('Customer export'),'Cust. exports','',cnt('Customer export')>0)+
    tile('⚠',unpaids.length,'Unpaid pickups',money(unpaidSum),unpaids.length>0)+
    (redos.length?tile('🔁',redos.length,'Redos — no charge',money(redoBook)+' at book prices',true):'')+
  '</div>';
  h+='<h3 style="margin-top:16px">💵 Money reconciliation <span class="muted" style="font-size:13px">— did the money the register recorded actually arrive?</span></h3>';
  h+='<div id="twRecon"><button class="btn" onclick="twReconRun('+jsArg(from)+','+jsArg(to)+')">🔁 Reconcile card settlements &amp; the books · '+esc(require('./usdates').usDay(from))+' → '+esc(require('./usdates').usDay(to))+'</button>'+
     '<p class="help">Cross-checks what the POS recorded against what the card processor actually <b>funded</b> and what <b>QuickBooks</b> shows — the strongest theft/loss check. It calls the processor and QuickBooks, so give it a few seconds.</p></div>';
  h+='<h3 style="margin-top:16px">Risk activity ('+acts.length+')</h3>';
  if(!acts.length){ h+='<p class="muted">✓ Nothing flagged in this date range.</p>'; return h; }
  var chip={void:'⛔ Void',disc:'🏷️ Discount',cred:'🎟 Credit',acct:'🏦 Account',hsl:'🏷️ HSL',ref:'↩ Refund',exfil:'📤 Export',decl:'❌ Decline',cfg:'⚙ Pay cfg',redo:'🔁 Redo'};
  h+='<table><tr><th>When</th><th>Type</th><th>Detail</th><th>By</th><th>Station</th></tr>';
  acts.slice().sort(function(a,b){return (b.ts||0)-(a.ts||0);}).slice(0,300).forEach(function(a){ var k=RISK[a.type]; h+='<tr><td>'+new Date(a.ts).toLocaleString([],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})+'</td><td><span class="pill '+(k==='void'||k==='ref'||k==='exfil'||k==='unpaid'?'void':'rack')+'">'+(chip[k]||a.type)+'</span></td><td>'+esc(a.detail||'')+'</td><td>'+esc(a.emp||'')+'</td><td>'+esc(a.ws||'')+'</td></tr>'; });
  h+='</table>'; return h;
}
  return { adminTheftWatch: adminTheftWatch, twMs: twMs };
}
const reportsM = require('./reports');
const dol = function (c) { return Math.round(Number(c) || 0) / 100; };
const day = function (ms) { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
/* @audit @port */
function v1TheftOrder(o) {
  const x = { id: o.id, number: o.number, customerId: o.custId, storeId: Number(o.store), status: o.voided ? 'Void' : o.status, pickedAt: o.pickedAt || null,
    orderUpcharges: (o.adjustments || []).map(function (a) { return { name: a.name, basis: a.basis || 'flat', amt: a.basis === 'percent' ? Number(a.percent) : Math.abs(dol(a.cents)) }; }) };
  if (o.voided) x.voided = { at: o.voidedAt || null, value: dol(o.voidValue != null ? o.voidValue : o.total) };
  if (o.unpaid) x.unpaidPickup = { at: o.unpaid.at || null, amount: dol(o.unpaid.cents) };
  return x;
}
/* @audit @detail @price */
function redosOf(orders, book) {
  const items = Object.create(null), out = []; ((book && book.items) || []).forEach(function (i) { if (i && i.itemId) items[i.itemId] = i; });
  (orders || []).forEach(function (o) { if (!o || o.voided || o.status === 'split') return;
    (o.lines || []).forEach(function (l) { if (!l || l.redo !== true) return; const it = l.priceId ? items[l.priceId] : null;
      out.push({ at: l.detailAt || o.receivedAt || 0, book: dol(it ? it.cents : 0), number: o.number || '', by: l.redoByName || '' }); }); });
  return out;
}
/* @audit @report */
function kitFor(v, till, activityRows, ctx) {
  const c0 = ctx || {}, os = (v.orders || []).map(v1TheftOrder), oById = Object.create(null); os.forEach(function (o) { oById[o.id] = o; });
  const drawers = Object.create(null);
  reportsM.drawerHistory(till, v.money).forEach(function (d) { const k = (d.v1 && d.key) ? d.key : d.store + '|' + day(d.openedAt || 0); if (drawers[k] && drawers[k].status === 'closed') return; drawers[k] = { status: d.open ? 'open' : 'closed', close: d.open ? null : { overShort: dol(d.overShort) } }; });
  return kit({ DB: { activity: activityRows || [], orders: os, payments: reportsM.v1Payments(till, v.money, oById), drawers: drawers, redos: redosOf(v.orders, v.pricebook) }, state: { params: c0.params || {} }, can: c0.can || function () { return true; }, denyMsg: c0.denyMsg });
}
module.exports = { kit: kit, kitFor: kitFor, v1TheftOrder: v1TheftOrder, redosOf: redosOf };
