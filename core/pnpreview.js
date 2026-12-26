'use strict';
function kit(env) {
  var DB = env.DB, cust = env.cust || function () { return null; }, isOwner = env.isOwner || function () { return false; }, denyMsg = env.denyMsg || function () {}, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, toast = env.toast || function () {}, empName = env.empName || function () { return ''; }, hlcNow = env.hlcNow || function () { return 0; }, logEvent = env.logEvent || function () {}, saveDB = env.saveDB || function () {}, order = env.order || function (id) { return (DB.orders || []).find(function (o) { return o.id === id; }); };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @input @render — an ISO date to the US order a person reads */
function fmtDate(d){ if(!d) return ''; var s=String(d).slice(0,10).split('-'); return s.length===3?(s[1].replace(/^0+(?=\d)/,'')+'-'+s[2].replace(/^0+(?=\d)/,'')+'-'+s[0].slice(-2)):String(d); }
/* @customer — a name for a person to read, business first when there is one */
function custName(c){ if(!c) return ''; var nm=((c.first||'')+' '+(c.last||'')).trim(); if(c.isBusiness&&(c.business||'').trim()) return c.business.trim()+(nm?' ('+nm+')':''); return nm; }
/* @render — the Close footer almost every dialog ends with—one definition, so they cannot drift apart by a few pixels the way eight hand-written copies had */
function rowClose(label){ return '<div class="row end"><button class="btn" onclick="closeModal()">'+(label||'Close')+'</button></div>'; }
/* @owner @money — the PNP releases still waiting on the owner's look */
function pendingPnpReviews(){ return (DB.orders||[]).filter(function(o){ return o && o.pnpReview && o.pnpReview.status==='pending'; }).sort(function(a,b){ return (a.pnpReview.at||0)-(b.pnpReview.at||0); }); }
/* @owner @money @render */
function pnpReviewList(){ if(!isOwner()){ denyMsg(); return; } var list=pendingPnpReviews();
  if(!list.length){ closeModal(); toast('✓ No PNP releases waiting'); return; }
  modal('<h2>🛍 PNP releases to review ('+list.length+')</h2><p class="muted">Clothes went out unpaid without your PIN. Each is billed and on the chase list already — OK it, or open the customer to follow up.</p>'+
    list.map(function(o){ var r=o.pnpReview, c=cust(o.customerId);
      return '<div class="list-item" style="align-items:flex-start"><div><b>'+esc(c?custName(c):'—')+'</b> · '+esc(o.number)+' · <b>'+money(r.amount||0)+'</b><br><span class="muted">'+esc(r.by||'—')+' · '+new Date(r.at).toLocaleString()+'</span><br>'+esc(r.reason||'')+(r.initials?'<br><span style="font-size:12.5px">🤝 initialed <b>'+esc(r.initials)+'</b> · follow up by <b>'+esc(fmtDate(r.followUpBy||''))+'</b></span>':'')+'</div>'+
        '<div class="row" style="gap:4px">'+(c?'<button class="back" onclick="closeModal();customerCard(\''+c.id+'\')">👤</button>':'')+'<button class="btn green" onclick="pnpReviewOk(\''+o.id+'\')">✓ OK</button></div></div>'; }).join('')+
    rowClose(),'wide'); }
/* @owner @money — the owner has seen this release */
function pnpReviewOk(oid){ if(!isOwner()){ denyMsg(); return; } var o=order(oid); if(!o||!o.pnpReview||o.pnpReview.status!=='pending'){ pnpReviewList(); return; }
  o.pnpReview.status='ok'; o.pnpReview.reviewedAt=Date.now(); o.pnpReview.reviewedBy=empName()||'owner'; o._t=hlcNow();
  logEvent('PNP reviewed', o.number+' · '+money(o.pnpReview.amount||0)+' · released by '+(o.pnpReview.by||'—')+' · OK by '+(empName()||'owner'));
  saveDB(); pnpReviewList(); }
  return { pendingPnpReviews: pendingPnpReviews, pnpReviewList: pnpReviewList, pnpReviewOk: pnpReviewOk };
}
/* @owner @money @port */
function v1Pnp(o, nameOf) {
  const u = o.unpaid, x = { id: o.id, number: o.number, customerId: o.custId };
  if (u && u.review) x.pnpReview = { status: u.review, at: u.at || 0, by: (nameOf && u.by ? nameOf(u.by) : '') || '—', reason: u.reason || '', amount: (Number(u.cents) || 0) / 100, initials: u.initials || '', followUpBy: u.followUpBy || '' };
  return x;
}
/* @owner @money @port */
function kitFor(orders, customers, ctx) {
  const c0 = ctx || {}, byC = Object.create(null); (customers || []).forEach(function (c) { byC[c.id] = c; });
  const os = (orders || []).filter(function (o) { return o.unpaid; }).map(function (o) { return v1Pnp(o, c0.nameOf); });
  const k = kit({ DB: { orders: os }, cust: function (id) { return byC[id] ? (c0.v1Cust ? c0.v1Cust(byC[id]) : byC[id]) : null; }, isOwner: c0.isOwner, denyMsg: c0.denyMsg, modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, empName: c0.empName });
  return {
    pending: function () { return k.pendingPnpReviews().map(function (o) { return o.id; }); },
    list: function () { k.pnpReviewList(); },
    ok: function (oid) { const o = os.filter(function (x) { return x.id === oid; })[0], was = o && o.pnpReview && o.pnpReview.status; k.pnpReviewOk(oid); return was === 'pending' && o.pnpReview.status === 'ok' ? { orderId: oid } : null; }
  };
}
module.exports = { kit: kit, kitFor: kitFor, v1Pnp: v1Pnp };

