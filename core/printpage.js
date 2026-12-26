'use strict';
function kit(env) {
  var S = env.S || function () { return {}; }, document = env.document, toast = env.toast || function () {}, qrPngDataURL = env.qrPngDataURL || function () { return ''; }, state = env.state || {}, useAgentHere = function () { return false; }, printViaAgent = function (a, b, c, d, fallback) { fallback(); };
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
var C128B=['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112'];
/* @print @scan */
function code128Svg(data,h){ data=String(data||'').replace(/[^\x20-\x7E]/g,''); if(!data) return '';
  var vals=[104],sum=104,pos=1,i;
  for(i=0;i<data.length;i++){ var v=data.charCodeAt(i)-32; if(v<0||v>94) continue; vals.push(v); sum+=pos*v; pos++; }
  vals.push(sum%103); vals.push(106);
  var mods=11*(vals.length-1)+13, mw=2, w=(mods+20)*mw, x=10*mw, r='';
  for(i=0;i<vals.length;i++){ var pat=C128B[vals[i]]; for(var j=0;j<pat.length;j++){ var wd=Number(pat.charAt(j))*mw; if(j%2===0) r+='<rect x="'+x.toFixed(1)+'" y="0" width="'+wd.toFixed(1)+'" height="'+h+'"/>'; x+=wd; } }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none" style="width:100%;height:'+h+'px;display:block" shape-rendering="crispEdges" fill="#000">'+r+'</svg>'; }
/* @print — which barcode a printed ticket should carry */
function bcFromText(text){ if(!text) return '';
  if(/^[ \t]*PICKUP RECEIPT[ \t]*$/m.test(text)) return '';
  var lines=text.split(/\r?\n/),m,i;
  for(i=0;i<lines.length;i++){ m=lines[i].trim().match(/^\*([0-9A-Za-z][0-9A-Za-z\-\. ]*)\*$/); if(m) return m[1].trim(); }
  m=text.match(/Order:\s*([0-9A-Za-z][0-9A-Za-z\-]*)/); if(m) return m[1];
  m=text.match(/BAG\s+([0-9A-Za-z][0-9A-Za-z\-]*)/); if(m) return m[1];
  m=text.match(/\b(\d{1,2}-\d{2}-\d{2}-\d{2}-\d{3,4}(?:-\d+)?)\b/); if(m) return m[1];
  return ''; }
var ALT_QR_NOTE='ROUTE: SCAN QR = OUT TO ALTER.';
/* @print @scan — which QR a printed ticket carries */
function printQrPayload(text,rack){ var bc=bcFromText(text); if(!bc) return ''; if(/^stop\b/i.test(rack||'')) return bc; if(String(text||'').indexOf(ALT_QR_NOTE)>=0) return 'ALT-'+bc; return ''; }
/* @print — cuts a ticket's text around its old text-drawn barcode, so a real barcode picture can go in its place */
function splitAtFaux(text){ var lines=text.split(/\r?\n/),i;
  for(i=0;i<lines.length;i++){ if(/[▀-▟]/.test(lines[i])){ var cut=i; if(i>0&&/^\s*\*[0-9A-Za-z].*\*\s*$/.test(lines[i-1])) cut=i-1; return {before:lines.slice(0,cut).join('\n'), after:lines.slice(i+1).join('\n')}; } }
  return null; }
/* @print — is this a phone, which never has a printer attached, so printing says to reprint at the counter */
function phoneNoPrinter(){ try{ return !!(window.matchMedia&&matchMedia('(pointer:coarse)').matches&&Math.min((screen&&screen.width)||9999,(screen&&screen.height)||9999)<820); }catch(e){ return false; } }
/* @print — hand text to the local agent, falling back to the print box and SAYING so rather than failing quietly */
function printRaw(text,widthCh,fontPx,copies,logo,topHtml,storeId,rack){
  if(phoneNoPrinter()){ try{ toast('🖨 No printer on this phone — print it at the counter (open the order ▸ 🖨 Reprint)'); }catch(e){} return; }
  var _ps='font-family:\'Courier New\',monospace;font-size:'+(fontPx||13)+'px;line-height:1.25;white-space:pre;width:'+(widthCh||32)+'ch;margin:0 auto';
  var _bc=bcFromText(text), _sp=(_bc?splitAtFaux(text):null);
  var _isRoute=/^stop\b/i.test(rack||'');
  var _qrData=printQrPayload(text,rack), _isAltQr=/^ALT-/.test(_qrData);
  var _qr=_qrData?qrPngDataURL(_qrData):'';
  var _qrHtml=_qr?'<div style="text-align:center;margin:3px auto 1px"><img src="'+_qr+'" alt="scan to rack" style="width:150px;height:150px;image-rendering:pixelated"><div style="font-family:Arial,sans-serif;font-size:11px;font-weight:700">'+(_isAltQr?'🧵 route: scan = out to alterations':'📱 scan to rack')+'</div></div>':'';
  var _bigify=function(escd){ return escd.replace(/^\*BIG\*(.*)$/gm, '</pre><div style="text-align:center;font-family:&quot;Courier New&quot;,monospace;font-weight:800;font-size:'+Math.round((fontPx||13)*2)+'px">$1</div><pre style="'+_ps+'">'); };
  var one; if(_sp){ one='<pre style="'+_ps+'">'+_bigify(esc(_sp.before))+'</pre>'+_qrHtml
      +'<div style="width:'+(widthCh||32)+'ch;max-width:92%;margin:2px auto">'+code128Svg(_bc,52)+'</div>'
      +(_sp.after?'<pre style="'+_ps+'">'+_bigify(esc(_sp.after))+'</pre>':''); }
  else one=_qrHtml+'<pre style="'+_ps+'">'+_bigify(esc(text))+'</pre>';
  var body=''; for(var i=0;i<(copies||1);i++){ body+=one+((copies>1&&i<copies-1)?'<div style="height:20px"></div>':''); }
  var head=(topHtml||''); if(logo){ var lu=SHOP.LOGO; try{ if(lu) lu=new URL(lu,location.href).href; }catch(e){} head+='<div style="text-align:center;margin:1mm auto 3mm">'+STORES.logo('style="width:'+(widthCh||32)+'ch;max-width:92%;height:auto"','',lu)+'</div>'; }
  var _pcs=(function(t){ var m=/\((\d+)\s*pcs?\)/i.exec(t)||/Total pieces\D+(\d+)/i.exec(t); return m?m[1]:''; })(text);
  var _isStop=/^stop\b/i.test(rack||'');
  var _rackDisp=rack?(_isStop?esc(rack):'RACK:&nbsp; '+esc(rack)):'';
  var _wfm=/^W&F +(\d[\d.]* lb(?: \+ \d+ loads?)?|\d+ loads?)$/m.exec(text||''), _wfBig=_wfm&&rack?'W&amp;F '+esc(_wfm[1]):'';    
  var rackHtml=(rack||_pcs||_wfBig)?'<div style="text-align:center;font-family:Arial,sans-serif;font-weight:800;font-size:30px;border-top:3px solid #000;margin-top:6mm;padding-top:3mm">'+_rackDisp+(rack&&(_pcs||_wfBig)?'<br>':'')+(_pcs?'PIECES:&nbsp; '+esc(_pcs):'')+(_pcs&&_wfBig?'<br>':'')+_wfBig+'</div>':'';
  var pageHtml='<html><head><style>@media print{@page{margin:5mm}}body{margin:0}</style></head><body>'+head+body+rackHtml+'</body></html>';
  var _qrB64=_qr?_qr.replace(/^data:image\/png;base64,/,''):'';
  if(storeId!=null && (state.allStores || useAgentHere())){ printViaAgent(storeId,text,rack,copies||1,function(){ printPage(pageHtml,logo); },_qrB64); return; }
  printPage(pageHtml,logo); }
/* @print — print a whole page rather than a receipt strip */
function printPage(pageHtml,logo){ var ifr=document.createElement('iframe'); ifr.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(ifr);
  var d=ifr.contentWindow.document; d.open(); d.write(pageHtml); d.close();
  var fire=function(){ try{ ifr.contentWindow.focus(); ifr.contentWindow.print(); }catch(e){} setTimeout(function(){ try{document.body.removeChild(ifr);}catch(e){} },1000); };
  var im=logo? d.images[0] : null; if(im && !im.complete){ im.onload=fire; im.onerror=fire; setTimeout(fire,2000); } else { fire(); } }
/* @print — print through the settings for THAT document type, so a receipt and a bag tag can differ in width, font and copies without any caller knowing */
function printText(text,doc,storeId,rack){ var c=PC(doc||'receipt'); printRaw(text,c.width||32,c.fontPx||13,c.copies||1,c.showLogo!==false,null,storeId,rack); }
  return { PC: PC, code128Svg: code128Svg, bcFromText: bcFromText, printQrPayload: printQrPayload, splitAtFaux: splitAtFaux, phoneNoPrinter: phoneNoPrinter, printRaw: printRaw, printPage: printPage, printText: printText };
}
const STORES = require('./stores');
const SHOP = require('./shop');
/* @print @port */
function kitFor(book, ctx) {
  const c0 = ctx || {}, settings = {}; if (book && book.print) settings.print = book.print;
  return kit({ S: function () { return settings; }, document: c0.document, toast: c0.toast, qrPngDataURL: c0.qrPngDataURL });
}
/* @print @receipt — a receipt or bag ticket through the browser's print box, its rack spot or route STOP printed large at the foot */
function printTicket(book, t, ctx) {
  const c0 = ctx || {}, own = t && t.qrData && /^ALT-/i.test(String(t.qrData)) ? String(t.qrData) : '';
  const c1 = own ? Object.assign({}, c0, { qrPngDataURL: function (d) { return (c0.qrPngDataURL || function () { return ''; })(/^ALT-/i.test(String(d || '')) ? own : d); } }) : c0;
  kitFor(book, c1).printText(String((t && t.text) || ''), (t && t.doc) || 'receipt', null, (t && t.rack) || '');
}
module.exports = { kit: kit, kitFor: kitFor, printTicket: printTicket };
