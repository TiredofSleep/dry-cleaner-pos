'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @route @sms @garment @port */
function kit(env) {
  var DB = env.DB || { orders: [] };
/* @route @sms — is this reply CLEARLY a yes? ⚠️ Conservative on purpose */
function routeYesPositive(body){
  var t=String(body||'').toLowerCase().replace(/[^a-zá-ú ]/g,' ').replace(/\s+/g,' ').trim();
  if(!t) return false;
  if(/^yes\b/.test(t) || /^yessir\b/.test(t)) return true;
  if(/^(please )?pick ?up( please)?$/.test(t)) return true;
  var EXACT=['y','yep','yeah','yea','yup','si','sí','sure','absolutely','definitely','of course','will do','we will','i will','sure will'];
  return EXACT.indexOf(t)>=0;
}
/* @route @sms — the negative twin of routeYesPositive */
function routeNoNegative(body){ var t=String(body||'').toLowerCase().replace(/[^a-z ]/g,' ').replace(/\s+/g,' ').trim();
  if(!t) return false;
  if(/^no\b/.test(t)||/^not\b/.test(t)||/^none\b/.test(t)||/^nothing\b/.test(t)) return true;
  var EXACT=['n','nope','nah','skip','skip me','no thanks','no thank you'];
  return EXACT.indexOf(t)>=0; }
/* @sms @render — one text a customer sent, with Reply */
function inboundRowHtml(m){ var c=(m.custId&&cust(m.custId))||custByPhone10(m.from); var who=c?custListLabel(c):fmtPhone(m.from);
  var ords=c?DB.orders.filter(function(o){return o.customerId===c.id && isActive(o);}).sort(function(a,b){return (b.createdAt||0)-(a.createdAt||0);}):[];
  var links=''; if(c){ links+='<button class="back" onclick="customerCard(\''+c.id+'\')">🧾 Their orders</button>'; if(ords[0]) links+=' <button class="back" onclick="go(\'order\',{orderId:\''+ords[0].id+'\'})">📋 '+esc(ords[0].number)+'</button>'; }
  var cid=c?c.id:'';
  return '<div class="list-item" style="align-items:flex-start"><div style="flex:1">'+
    '<div style="font-weight:700">💬 '+esc(who)+' <span class="muted" style="font-weight:400;font-size:11px">'+new Date(m.ts).toLocaleString()+'</span>'+(c?'':' <span class="muted">· not a saved customer</span>')+'</div>'+
    '<div style="margin:3px 0;font-size:15px">“'+esc(m.body)+'”</div>'+
    (m.internal ? '<div class="row" style="gap:6px;margin-top:4px;align-items:center">'+(m.from?'<a class="btn green" href="tel:'+esc(m.from)+'" style="text-decoration:none">📞 Call '+esc(fmtPhone(m.from))+'</a>':'<span class="muted">No phone number on file</span>')+' <span class="muted" style="font-size:11px">no textable number — give them a call, then ✓ Done</span></div>' :
    '<div class="row" style="gap:6px;margin-top:4px"><input id="rep_'+m.id+'" placeholder="Type a reply…" autocomplete="off" style="flex:1;min-width:140px" onkeydown="if(event.key===\'Enter\')inboundReply(\''+m.id+'\',\''+cid+'\','+jsArg(m.from)+')"><button class="btn green" onclick="inboundReply(\''+m.id+'\',\''+cid+'\','+jsArg(m.from)+')">📲 Reply</button></div>')+
    (links?'<div class="row" style="gap:6px;margin-top:6px">'+links+'</div>':'')+
    '</div>'+
    '<div style="white-space:nowrap"><button class="back" onclick="inboundDone(\''+m.id+'\')">✓ Done</button></div></div>';
}
/* @order — is this order still work in the shop */
function isActive(o){ return o.status!=='PickedUp'&&o.status!=='Void'&&o.status!=='Split'; }
/* @garment — the flagged pieces on one order that are still open */
function lineIssues(o){ var out=[]; ((o&&o.lines)||[]).forEach(function(l,i){ if(l&&l.issue&&!l.issue.done) out.push({i:i,l:l,issue:l.issue}); }); return out; }
/* @garment — every flagged piece still open across the orders in the shop, ready or racked included */
function allOpenIssues(){ var out=[]; (DB.orders||[]).forEach(function(o){ if(!(isActive(o)||o.status==='Ready'||o.status==='Racked')) return; lineIssues(o).forEach(function(x){ out.push({o:o,i:x.i,l:x.l,issue:x.issue}); }); }); out.sort(function(a,b){ return (b.issue.ts||0)-(a.issue.ts||0); }); return out; }
  return { routeYesPositive: routeYesPositive, routeNoNegative: routeNoNegative, allOpenIssues: allOpenIssues };
}
const SHOP = require('./shop');
const textsM = require('./texts');
const inboxM = require('../aggregates/inbox');
/* @garment @order @port */
function kitFor(orders) {
  const os = (orders || []).map(function (o) { return { id: o.id, number: o.number, customerId: o.custId, status: textsM.v1Status(o), lines: (o.lines || []).map(function (l) { const x = { desc: l.desc || '' }; if (l.issue) x.issue = { note: l.issue.note || String(l.issue), done: !!l.issue.done, ts: l.issue.ts || 0 }; return x; }) }; });
  return kit({ DB: { orders: os } });
}
/* @customer @sms — who a text came from, by the last ten digits of any of their numbers */
function custByPhone10(customers, ph) { ph = String(ph || '').replace(/\D/g, '').slice(-10); if (!ph) return null; return (customers || []).filter(function (c) { return !c.retired && (c.phones || []).some(function (p) { return String(p.number || '').replace(/\D/g, '').slice(-10) === ph; }); })[0] || null; }
const RT_TEXT_WINDOW_MS = 24 * 3600000;
/* @route @sms — does this text sound like "don't come"? Wider than routeNoNegative on purpose */
const RT_CANCEL = /\b(cancel+(ed|ing)?|don['’]?t come|do not come|dont come|not today|no pick ?up|skip|forgot|didn['’]?t (leave|put|set|get)|did not (leave|put|set|get)|another week|next week|not ready|won['’]?t (have|be)|not this week|not home)\b/i;
/* @route @sms @driver — the texts the driver should see atop the manifest */
function routeTextAlerts(messages, customers, route, now, seen) {
  const rte = String(route || '').trim(); if (!rte) return [];
  const mk = kit({}), d10 = function (n) { return String(n || '').replace(/\D/g, '').slice(-10); }, since = (now || Date.now()) - RT_TEXT_WINDOW_MS, sn = seen || {};
  const onRoute = (customers || []).filter(function (c) { return c && !c.retired && !c.mergedInto && String(c.route || '').trim() === rte; });
  const newest = Object.create(null);
  (messages || []).forEach(function (m) { if (!m || m.internal || !m.body || !((+m.ts || 0) >= since) || inboxM.isReaction(m.body)) return;     const f = d10(m.from); if (f.length !== 10) return; const was = newest[f]; if (!was || (+m.ts || 0) >= (+was.ts || 0)) newest[f] = m; });
  const out = [];
  Object.keys(newest).forEach(function (f) { const m = newest[f];
    if (sn[m.id] || mk.routeYesPositive(m.body)) return;
    const people = onRoute.filter(function (c) { return (c.phones || []).some(function (p) { return d10(p && p.number) === f; }); }); if (!people.length) return;
    out.push({ id: m.id, ts: +m.ts || 0, from: f, body: String(m.body), cancel: mk.routeNoNegative(m.body) || RT_CANCEL.test(m.body),
      people: people.map(function (c) { return { id: c.id, name: (c.isBusiness && String(c.business || '').trim()) ? String(c.business).trim() : ((c.first || '') + ' ' + (c.last || '')).trim() || 'Customer', stop: c.stop || null, pickup: !!c.needsPickup }; }).sort(function (a, b) { return (a.stop || 999) - (b.stop || 999); }) }); });
  return out.sort(function (a, b) { return b.ts - a.ts; });
}
/* @route @sms @driver @render — the alert box atop the driver's manifest */
function routeTextsHtml(alerts, now) {
  if (!alerts || !alerts.length) return '';
  const esc2 = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  const day = function (t) { return new Date(t).toLocaleDateString('en-US', { timeZone: SHOP.TIMEZONE }); };
  const when = function (t) { const tm = new Date(t).toLocaleTimeString('en-US', { timeZone: SHOP.TIMEZONE, hour: 'numeric', minute: '2-digit' }); return day(t) === day(now || Date.now()) ? tm : 'yesterday ' + tm; };
  const anyCancel = alerts.some(function (a) { return a.cancel; });
  return '<div class="panel rt-texts" style="background:' + (anyCancel ? '#fdecea' : '#fff7e0') + ';border:3px solid ' + (anyCancel ? '#c0392b' : '#e0a800') + ';border-radius:10px;padding:10px 12px;margin-bottom:10px;color:#1d232b">' +
    '<div style="font-size:18px;font-weight:800">' + (anyCancel ? '🚫' : '💬') + ' ' + alerts.length + ' text' + (alerts.length === 1 ? '' : 's') + ' from customers on this route</div>' +
    alerts.map(function (a) {
      const who = a.people.map(function (p) { return (p.stop ? 'Stop ' + p.stop + ' · ' : '') + esc2(p.name); }).join(' / ');
      const pick = a.people.filter(function (p) { return p.pickup; });
      return '<div style="border-top:1px solid rgba(0,0,0,.15);margin-top:8px;padding-top:8px">' +
        (a.cancel ? '<div style="color:#c0392b;font-weight:800">🚫 Sounds like a CANCEL</div>' : '') +
        '<div><b>' + who + '</b> <span class="muted" style="font-size:12px">' + esc2(when(a.ts)) + '</span></div>' +
        '<div style="font-size:16px;margin:4px 0">“' + esc2(a.body) + '”</div>' +
        '<div class="row" style="gap:6px;flex-wrap:wrap">' +
        pick.map(function (p) { return '<button class="btn" style="background:#c0392b;color:#fff;font-size:16px;padding:12px 16px;min-height:48px" data-act="rt-text-nopickup" data-id="' + esc2(a.id) + '" data-cid="' + esc2(p.id) + '">🚫 No pickup today' + (a.people.length > 1 ? ' · ' + esc2(p.name) : '') + '</button>'; }).join('') +
        '<button class="back" style="font-size:16px;padding:12px 16px;min-height:48px" data-act="rt-text-seen" data-id="' + esc2(a.id) + '">✓ Got it</button></div></div>';
    }).join('') + '</div>';
}
module.exports = { kit: kit, kitFor: kitFor, custByPhone10: custByPhone10, routeTextAlerts: routeTextAlerts, routeTextsHtml: routeTextsHtml, RT_TEXT_WINDOW_MS: RT_TEXT_WINDOW_MS };
