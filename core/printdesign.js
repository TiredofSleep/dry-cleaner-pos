'use strict';
function kit(env) {
  var DB = env.DB, S = env.S, state = env.state || { params: {} }, window = env.window || {}, document = env.document || { getElementById: function () { return null; } }, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, toast = env.toast || function () {}, go = env.go || function () {}, saveDB = env.saveDB || function () {}, receiptText = env.receiptText || function () { return ''; }, quoteText = env.quoteText || function () { return '(the quote previews on the Quote screen)'; }, statementText = env.statementText || function () { return '(statements preview on Money owed)'; }, manifestText = env.manifestText || function () { return '(the manifest previews on Route)'; }, priceListText = env.priceListText || function () { return '(the price list previews on its own screen)'; }, printText = env.printText || function () {}, printRaw = env.printRaw || function () {}, can = env.can || function () { return false; }, bagText = env.bagText || function () { return '(take an order in to preview)'; };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
var PRINT_DEFAULTS={
  receipt:{label:'🧾 Receipt / Ticket',header:SHOP.NAME.toUpperCase(),tagline:'',footer:'Thank you!',width:32,fontPx:13,copies:1,showLogo:true,showStore:true,showPromise:true,showPhone:true,showBarcode:true,showPrices:true},
  bag:{label:'👜 Bag / split ticket',header:SHOP.NAME.toUpperCase(),tagline:'',footer:'',width:32,fontPx:13,copies:1,showLogo:true,showStore:true,showPromise:true,showPhone:false,showBarcode:true,showPrices:true},
  quote:{label:'🧮 Quote',header:SHOP.NAME.toUpperCase()+' — QUOTE',tagline:'',footer:'Estimate only — thank you!',width:30,fontPx:13,showLogo:true},
  statement:{label:'📑 Statement',header:SHOP.NAME.toUpperCase()+' — STATEMENT',tagline:'',footer:'Please remit. Thank you!',width:30,fontPx:13,showLogo:true},
  manifest:{label:'🚚 Route manifest',header:'ROUTE MANIFEST',tagline:'',footer:'',width:42,fontPx:13,showLogo:true},
  priceList:{label:'📋 Price list',header:SHOP.NAME.toUpperCase()+' — PRICE LIST',tagline:'',footer:'Prices subject to change. Sales tax added at checkout.',width:40,fontPx:13,showLogo:true}
};
/* @print @settings — the print settings for ONE document type, defaults merged under whatever the shop has changed—so a per-document tweak never has to be repeated at a call site */
function PC(doc){ var d=PRINT_DEFAULTS[doc]||{}; var cfg=(S().print&&S().print[doc])||{}; return Object.assign({},d,cfg); }
/* @customer — look a customer up by id—the single resolver every screen shares */
function cust(id){
  var c=DB.customers.find(x=>x.id==id);
  if(c && c.mergedInto && c.mergedInto!==id){ var k=DB.customers.find(x=>x.id==c.mergedInto); if(k) return k; }
  return c;
}
/* @print — open one document's print designer, keeping a copy of the settings so Cancel can put them back */
function printDesign(doc){ window.__pcBackup=JSON.stringify(S().print||{}); printDesignRender(doc); }
/* @print @settings @render — one checkbox on the print settings */
function pcChk(doc,field,label,def){ const cfg=PC(doc); const on=(cfg[field]!==undefined?cfg[field]:def)!==false; return '<label style="cursor:pointer;display:inline-block;margin-right:14px"><input type="checkbox" id="pc_'+field+'" '+(on?'checked':'')+' style="width:auto" onchange="pcSet(\''+doc+'\',\''+field+'\',this.checked)"> '+label+'</label>'; }
/* @print @settings — draw the print-settings preview, so a width change can be seen before it is used */
function printDesignRender(doc){ const d=PRINT_DEFAULTS[doc]||{}; const cfg=PC(doc); const isRcpt=(doc==='receipt'||doc==='bag');
  let f='<h2>🖨 '+esc(d.label||doc)+'</h2><div class="grid2" style="align-items:start"><div>'+
    '<label>Business name (top line)</label><input id="pc_header" value="'+esc(cfg.header||'')+'" oninput="pcSet(\''+doc+'\',\'header\',this.value)">'+
    '<label>Tagline / phone under name <span class="muted">(optional)</span></label><input id="pc_tagline" value="'+esc(cfg.tagline||'')+'" placeholder="(555) 555-0100" oninput="pcSet(\''+doc+'\',\'tagline\',this.value)">'+
    '<label>Footer message</label><input id="pc_footer" value="'+esc(cfg.footer||'')+'" oninput="pcSet(\''+doc+'\',\'footer\',this.value)">'+
    '<div class="grid2"><div><label>Paper width (chars)</label><input id="pc_width" type="number" min="20" max="64" value="'+(cfg.width||32)+'" oninput="pcSet(\''+doc+'\',\'width\',this.value)"><div class="help">30≈58mm · 42≈80mm</div></div>'+
      '<div><label>Font size (px)</label><input id="pc_fontPx" type="number" min="9" max="22" value="'+(cfg.fontPx||13)+'" oninput="pcSet(\''+doc+'\',\'fontPx\',this.value)"></div></div>'+
    '<label>Show</label><div>'+pcChk(doc,'showLogo','Logo at top',true)+pcChk(doc,'showStore','Store name & ZIP',true)+
      (isRcpt?pcChk(doc,'showPromise','Promise date',true)+pcChk(doc,'showPhone','Customer phone',true)+pcChk(doc,'showBarcode','Order barcode',true)+pcChk(doc,'showPrices','Prices & totals',true):'')+'</div>'+
    (isRcpt?'<label>Copies to print <span class="muted">(our copy + customer)</span></label><input id="pc_copies" type="number" min="1" max="4" value="'+(cfg.copies||1)+'" oninput="pcSet(\''+doc+'\',\'copies\',this.value)">':'')+
    (isRcpt?'<label style="display:inline-flex;align-items:center;gap:6px;font-weight:600;margin-top:10px"><input type="checkbox" style="width:auto" '+(S().bibleVerse!==false?'checked':'')+' onchange="S().bibleVerse=this.checked;saveDB();printDesignRender(\''+doc+'\')"> 📖 Bible verse at the bottom <span class="muted">(random, all tickets)</span></label>':'')+
    '</div><div>'+
    '<label>Live preview <span class="muted">(actual paper width)</span></label>'+
    '<div style="background:#e7ebf0;padding:14px;border-radius:8px;display:flex;flex-direction:column;align-items:center">'+STORES.logo('style="display:'+(cfg.showLogo===false?'none':'')+';width:'+(cfg.width||32)+'ch;max-width:94%;height:auto;margin-bottom:8px;background:#fff;padding:4px;border-radius:2px;box-shadow:0 6px 18px rgba(0,0,0,.22)"','id="pc_logo" ')+'<pre id="pc_preview" style="background:#fff;color:#111;font-family:\'Courier New\',monospace;font-size:'+(cfg.fontPx||13)+'px;line-height:1.25;white-space:pre;width:'+(cfg.width||32)+'ch;max-height:42vh;overflow:auto;padding:10px 8px;box-shadow:0 6px 18px rgba(0,0,0,.22);border-radius:2px;margin:0">'+esc(printPreviewText(doc))+'</pre></div>'+
    '<div class="row" style="justify-content:center;margin-top:8px"><button class="btn" onclick="printDocNow(\''+doc+'\')">🖨 Print test</button></div>'+
    '</div></div>'+
    '<div class="row" style="justify-content:space-between;margin-top:12px"><button class="back" onclick="printCancel()">Cancel</button><div><button class="back" onclick="printReset(\''+doc+'\')">↺ Reset to default</button> <button class="btn green" onclick="printSave()">Save</button></div></div>';
  modal(f,'wide');
}
/* @print @settings — change one print setting, clamped to what a printer can actually do */
function pcSet(doc,field,v){ S().print=S().print||{}; S().print[doc]=Object.assign({},PC(doc),S().print[doc]||{}); if(field==='width') v=Math.max(20,Math.min(64,Number(v)||32)); if(field==='fontPx') v=Math.max(9,Math.min(22,Number(v)||13)); if(field==='copies') v=Math.max(1,Math.min(4,Number(v)||1)); S().print[doc][field]=v;
  const pv=document.getElementById('pc_preview'); if(pv){ const c=PC(doc); pv.textContent=printPreviewText(doc); pv.style.fontSize=(c.fontPx||13)+'px'; pv.style.width=(c.width||32)+'ch'; const lg=document.getElementById('pc_logo'); if(lg){ lg.style.display=(c.showLogo===false)?'none':''; lg.style.width=(c.width||32)+'ch'; } } }
/* @print — keep the print layout and close the designer */
function printSave(){ saveDB(); closeModal(); toast('Print layout saved'); go('admin',{tab:'printing'}); }
/* @print — close the designer and put the settings back as they were */
function printCancel(){ try{ S().print=JSON.parse(window.__pcBackup||'{}'); }catch(e){} closeModal(); }
/* @print — put one document's layout back to the shop's defaults */
function printReset(doc){ S().print=S().print||{}; delete S().print[doc]; printDesignRender(doc); }
/* @print @settings — the sample text that preview uses */
function printPreviewText(doc){
  try{
    if(doc==='bag') return bagText();
    if(doc==='receipt'){ const o=DB.orders.find(x=>x.lines&&x.lines.length&&x.lines.some(l=>l.priceId)); if(!o) return '(take an order in to preview)'; const c=cust(o.customerId)||{first:'Sample',last:'Customer',phone:'5555550100'}; return receiptText(o,c,null); }
    if(doc==='quote'){ const save=state.quoteLines; const pi=DB.prices.find(p=>/press/i.test(p.service))||DB.prices[0]; state.quoteLines=[{priceId:pi.id,qty:2,upcharges:[]}]; const t=quoteText(); state.quoteLines=save; return t; }
    if(doc==='statement'){ const c=DB.customers.find(x=>x.isAccount)||DB.customers[0]; return statementText(c); }
    if(doc==='manifest'){ return manifestText((S().routes&&S().routes[0])||SHOP.ROUTE.name); }
    if(doc==='priceList'){ return priceListText(); }
  }catch(e){ return '(preview error: '+e.message+')'; }
  return '';
}
/* @screen @admin @print — per-document print settings, so a receipt and a bag tag can differ */
function adminPrinting(){
  let h='<h2>🖨 Printing</h2><p class="help">Every printed document is here. Click <b>Design &amp; preview</b> to set the header, footer message, paper width, and (for receipts) what shows — with a live preview. These print through the plant hub once wired; for now this is the exact layout.</p>';
  h+='<div class="home-grid">';
  Object.keys(PRINT_DEFAULTS).forEach(doc=>{ const d=PRINT_DEFAULTS[doc]; h+='<div class="tile" onclick="printDesign(\''+doc+'\')"><span class="ico">🖨</span><span class="lbl">'+esc(d.label||'')+'</span><span class="sub">design &amp; preview</span></div>'; });
  h+='</div>';
  return h;
}
/* @print — print a sample of one document with its current layout */
function printDocNow(doc){ var c=PC(doc); printRaw(printPreviewText(doc), c.width||32, c.fontPx||13, c.copies||1, c.showLogo!==false); }
  return { adminPrinting: adminPrinting, printDesign: printDesign, printDesignRender: printDesignRender, pcSet: pcSet, printSave: printSave, printCancel: printCancel, printReset: printReset, printPreviewText: printPreviewText, printDocNow: printDocNow, PC: PC };
}
const STORES = require('./stores');
const SHOP = require('./shop');
const printM = require('./print');
/* @print @settings @port — the print designer on the shop's settings with live previews of every document at the layout being edited */
function kitFor(v, ctx) {
  const c0 = ctx || {}, book = v.pricebook || {};
  const settings = { print: JSON.parse(JSON.stringify(book.print || {})), bibleVerse: book.bibleVerse !== false, routes: (book.routes || []).slice() };
  let snap = JSON.stringify({ p: settings.print, b: settings.bibleVerse });
  const cs = (v.customers || []).map(function (c) { const x = printM.v1Cust(c); if (x) x.isAccount = !!c.isAccount; return x; }).filter(Boolean);
  const os = (v.orders || []).filter(function (o) { return (o.lines || []).some(function (l) { return l.priceId; }); }).slice(-1).map(printM.v1Order);
  const saveDB = function () { const now = JSON.stringify({ p: settings.print, b: settings.bibleVerse }); if (now === snap) return; snap = now; if (c0.onSave) c0.onSave([{ type: 'pricebook.settings.set', key: 'settings', payload: { print: JSON.parse(JSON.stringify(settings.print)), bibleVerse: !!settings.bibleVerse } }]); };
  const st = { params: {} }, money0 = v.money || { customers: {}, orders: {}, payments: [], charges: [], earmarks: {} };
  const withPrint = function () { return Object.assign({}, book, { print: settings.print, bibleVerse: settings.bibleVerse }); };
  /* @print @bag @settings — the bag ticket the Printing preview shows */
  const bagText = function () {
    const priced = (v.orders || []).filter(function (o) { return o && !o.voided && (o.lines || []).some(function (l) { return l && l.priceId; }); });
    let b = priced.filter(function (o) { return o.bagOf; }).slice(-1)[0], m = v.money || null;
    if (!b) { const o = priced.slice(-1)[0]; if (!o) return '(take an order in to preview)'; b = Object.assign({}, o, { number: String(o.number) + '-01', bagOf: String(o.number) }); m = null; }
    const c = (v.customers || []).filter(function (x) { return x.id === b.custId; })[0];
    return printM.withPaid(printM.kitFor(withPrint(), v.customers || [], null, { cards: v.cards }).receiptText(printM.v1Order(b, m), printM.v1Cust(c), null, false), b, m);
  };
  const k = kit({ DB: { orders: os, customers: cs, prices: (book.items || []).map(function (i) { return { id: i.itemId, name: i.name, service: i.service }; }) }, S: function () { return settings; }, state: st,
    quoteText: function () { return require('./quote').kitFor(withPrint(), { lines: st.quoteLines || [] }).quoteText(); },
    statementText: function (c) { const ak = require('./ar').kitFor(withPrint(), v.orders || [], v.customers || [], money0, null, null, {}); return ak.statementText(ak.custById[c.id] || c); },
    manifestText: function (r) { return require('./route').kitFor(withPrint(), v.orders || [], v.customers || [], money0, []).manifestText(r); }, window: c0.window, document: c0.document, modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, go: c0.go, saveDB: saveDB, can: c0.can, printRaw: c0.printRaw, printText: c0.printText,
    priceListText: function () { return require('./pricelist').kitFor(book).priceListText(); },
    bagText: bagText,
    receiptText: function (o, c, split) { return printM.kitFor(Object.assign({}, book, { print: settings.print, bibleVerse: settings.bibleVerse }), v.customers || [], null, { cards: v.cards }).receiptText(o, c, split); } });    
  k.settings = settings; k.saveDB = saveDB; return k;
}
module.exports = { kit: kit, kitFor: kitFor };
