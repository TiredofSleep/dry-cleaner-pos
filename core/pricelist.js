'use strict';
function kit(env) {
  var DB = env.DB, PC = env.PC || function () { return {}; }, modal = env.modal || function () {}, window = env.window || {}, logoHdr = env.logoHdr || function () { return ''; };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @print @input — repeat a character to pad a receipt column */
function rep(ch,w){ w=Math.max(0,Math.floor(w)); var s=''; for(var i=0;i<w;i++) s+=ch; return s; }
/* @print — pad right to a fixed column width, truncating anything longer—the left-hand side of every receipt row */
function padR(s,w){ s=String(s==null?'':s); return s.length>=w?s.slice(0,w):s+rep(' ',w-s.length); }
/* @print — pad left, for the money column, where the digits have to line up under each other */
function padL(s,w){ s=String(s==null?'':s); return s.length>=w?s.slice(0,w):rep(' ',w-s.length)+s; }

/* @order @report — today, in the shop’s timezone—the one string every date field, promise date and checklist bucket is keyed on */
function todayISO(){ const d=new Date(); return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @print @receipt — hold a receipt AND all four of its print settings together */
function rcptStash(text,doc,storeId,rack){ window.__rcptText=text; window.__rcptDoc=doc||'receipt'; window.__rcptStore=(storeId!=null?storeId:null); window.__rcptRack=(rack||''); }
/* @price @print — the price list as printable text */
function priceListText(){ const cfg=PC('priceList'); const W=Math.max(24,cfg.width||38);
  const MW=printM.moneyCol(DB.prices.map(p=>money(p.price))), NW=W-1-MW;
  const byS={}; DB.prices.forEach(p=>{ (byS[p.service]=byS[p.service]||[]).push(p); });
  let t=(cfg.header||SHOP.NAME.toUpperCase()+' — PRICE LIST')+'\n('+todayISO()+')\n\n';
  Object.keys(byS).sort().forEach(sv=>{ t+=sv.toUpperCase()+'\n'; byS[sv].slice().sort((a,b)=>a.name.localeCompare(b.name)).forEach(p=>{ t+=' '+padR(p.name,NW)+padL(money(p.price),MW)+'\n'; }); t+='\n'; });
  t+=(cfg.footer||''); return t;
}
/* @price @print — show that list before it is sent or printed */
function previewPriceList(){ rcptStash(priceListText(),'priceList',null,''); modal('<h2 style="text-align:center;margin:0 0 4px">📋 Current price list</h2>'+(PC('priceList').showLogo!==false?logoHdr():'')+'<p class="help">This is what gets emailed when a customer asks. Edit any price in the Price Book.</p><div class="receipt" style="max-height:42vh;overflow:auto">'+esc(priceListText())+'</div><div class="row end"><button class="back" onclick="closeModal()">Close</button><button class="btn" onclick="printText(window.__rcptText,window.__rcptDoc,window.__rcptStore,window.__rcptRack)">🖨 Print</button><button class="btn green" onclick="emailPriceList()">📧 Email it to a customer</button></div>'); }
  return { priceListText: priceListText, previewPriceList: previewPriceList };
}
const SHOP = require('./shop');
const printM = require('./print');
/* @price @print @port */
function kitFor(book, ctx) {
  const b = book || {}, c0 = ctx || {}, pd = require('./printdesign').kitFor({ pricebook: b, orders: [], customers: [] }, {});
  return kit({ DB: { prices: (b.items || []).filter(function (i) { return !i.retired && !i.askPrice; }).map(function (i) { return { id: i.itemId, service: i.service || '', name: i.name || '', price: (Number(i.cents) || 0) / 100 }; }) },
    PC: function (doc) { return pd.PC(doc); }, modal: c0.modal, window: c0.window, logoHdr: c0.logoHdr });
}
module.exports = { kit: kit, kitFor: kitFor };
