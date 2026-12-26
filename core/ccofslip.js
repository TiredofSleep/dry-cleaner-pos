'use strict';
function kit(env) {
  var S = env.S || function () { return {}; }, PC = env.PC || function () { return {}; }, cust = env.cust || function () { return null; }, custListLabel = env.custListLabel || function (c) { return ((c && c.last) || '') + ', ' + ((c && c.first) || ''); }, toast = env.toast || function () {}, printText = env.printText || function () {}, homeStore = env.homeStore || function () { return 2; }, logEvent = env.logEvent || function () {};
/* @print @input — repeat a character to pad a receipt column */
function rep(ch,w){ w=Math.max(0,Math.floor(w)); var s=''; for(var i=0;i<w;i++) s+=ch; return s; }
/* @print — centre text in a fixed-width receipt column, truncating rather than wrapping */
function centerLine(s,w){ s=String(s==null?'':s); if(s.length>=w) return s.slice(0,w); return rep(' ',Math.floor((w-s.length)/2))+s; }
/* @store — the phone number a customer should see for a store */
function storePhone(id){ return STORES.phoneIn(S().stores,id); }    
/* @print @card — wrap the card-on-file notice to the receipt width */
function ccofWrap(s,w){ var words=String(s).split(/\s+/),lines=[],cur=''; words.forEach(function(word){ if(!cur) cur=word; else if((cur+' '+word).length<=w) cur+=' '+word; else { lines.push(cur); cur=word; } }); if(cur) lines.push(cur); return lines; }
/* @print @card — the slip's words at the receipt width */
function ccofNoticeText(c){ c=c||{}; var W=(PC('receipt').width)||32; var L=rep('-',W); var out=[]; var push=function(l){ out.push(l); };
  var full=((c.first||'')+' '+(c.last||'')).trim()||'Valued Customer';
  push(centerLine('* PLEASE UPDATE *',W)); push(centerLine('Your Card on File',W)); push(L);
  push(centerLine(full,W)); push(L); push('');
  push('Hi '+((c.first||'').trim()||'there')+',' ); push('');
  ccofWrap("We're upgrading to a brand-new checkout system to serve you better!",W).forEach(push); push('');
  ccofWrap("Please set up your card on file again so your pickup & delivery orders check out fast and securely.",W).forEach(push); push('');
  ccofWrap("It's quick and 100% secure - your link goes straight to our card processor. We never see your card number.",W).forEach(push); push('');
  push(centerLine('- HOW TO SET IT UP -',W)); push('');
  push('Call the store:'); push('   '+storePhone(c.mainStore));
  push('or text the route line:'); push('   '+storePhone(STORES.routeStoreId));
  ccofWrap("and we'll text you your secure link.",W).forEach(push); push('');
  ccofWrap("Thank you for being "+STORES.aName+" customer!",W).forEach(push);
  push(L); push(centerLine(SHOP.FULL_NAME.replace(' and ',' & '),W)); if(SHOP.LINE) push(centerLine(SHOP.LINE,W));
  return out.join('\n'); }
/* @print @card @stop — prints the slip on the customer's store's receipt printer and logs 'CCOF slip printed' */
function printCCOFNotice(cid){ var c=cust(cid); if(!c){ toast('Customer not found'); return; }
  try{ printText(ccofNoticeText(c),'receipt',(c.mainStore!=null?c.mainStore:homeStore()),''); toast('🖨 Printed “update card” slip — '+(((c.first||'')+' '+(c.last||'')).trim()||'customer')); logEvent('CCOF slip printed', (custListLabel(c))); }catch(e){ toast('Could not print — check the printer'); } }
  return { rep: rep, centerLine: centerLine, storePhone: storePhone, ccofWrap: ccofWrap, ccofNoticeText: ccofNoticeText, printCCOFNotice: printCCOFNotice };
}
const SHOP = require('./shop');
const STORES = require('./stores');
const printM = require('./print');
/* @print @card @stop @switch */
function kitFor(book, customers, ui) {
  const u = ui || {}, pk = printM.kitFor(book, customers), printOn = u.printOn || function () { return false; };
  const ticketOf = function (text, doc, storeId, rack) { const d = doc || 'receipt', c = pk.PC(d); return { text: text, rack: rack || '', qr: '', store: pk.storeFamily(Number(storeId)), copies: c.copies || 1, doc: d }; };
  const k = kit({ S: function () { return { stores: (book && book.stores) || {} }; }, PC: pk.PC, cust: u.cust, custListLabel: u.custListLabel, toast: u.toast, homeStore: u.homeStore, logEvent: u.logEvent,
    printText: function (text, doc, storeId, rack) { if (!printOn()) throw new Error('printing is off on this tablet'); (u.print || function () {})(ticketOf(text, doc, storeId, rack)); } });
  k.printSlip = function (cid) { const c = (u.cust || function () { return null; })(cid);
    if (c && !printOn()) { (u.show || function () {})(ticketOf(k.ccofNoticeText(c), 'receipt', c.mainStore != null ? c.mainStore : (u.homeStore || function () { return 2; })(), ''), 'Printing is OFF on this tablet — nothing was sent to a printer; turn it on in Settings. This is the slip it would print.'); return false; }
    k.printCCOFNotice(cid); return !!c; };
  return k;
}
module.exports = { kit: kit, kitFor: kitFor };
