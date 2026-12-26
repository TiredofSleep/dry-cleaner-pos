'use strict';
function kit(env) {
  var SYNC = env.SYNC || {}, modal = env.modal || function () {}, isOwner = env.isOwner || function () { return false; };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @log @render — when an activity row happened */
function actTime(ts){ try{ return new Date(ts).toLocaleString([],{year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}); }catch(_e){ return ''; } }
/* @render — the Close footer almost every dialog ends with—one definition, so they cannot drift apart by a few pixels the way eight hand-written copies had */
function rowClose(label){ return '<div class="row end"><button class="btn" onclick="closeModal()">'+(label||'Close')+'</button></div>'; }
/* @hub @storage — reads the hub's own answer about whether the newest backup still restores */
function backupTrouble(){
  var b=SYNC.backup; if(!b) return null;
  if(b.ok===false) return {what:'The last backup check FAILED', why:(b.error||'the hub could not restore the newest copy')};
  if(b.ok===null||b.ok===undefined) return {what:'The backup has never been checked', why:'no restore has been proven on this hub yet'};
  if(b.artifactStale) return {what:'A fresh backup has not been written in '+(Number(b.artifactAgeDays)||0)+' days',
    why:'the hub is supposed to encrypt a copy every night at 2:30 AM, so something has stopped it'};
  if(b.stale||(Number(b.ageDays)||0)>9) return {what:'The backup check has not run in '+(Number(b.ageDays)||0)+' days',
    why:'it is supposed to prove a restore every Sunday, so something has stopped it'};
  return null;
}
/* @hub @storage — the one character the Admin box wears */
function backupBoxFace(){ try{ if(!SYNC.backup) return '—'; return backupTrouble()?'⚠':'✓'; }catch(_e){ return '—'; } }
/* @screen @hub @storage @report — what the hub last proved about the backups, in words, on demand */
function backupReport(){
  var b=SYNC.backup, t=backupTrouble();
  var h='<h2>💾 Backups</h2>';
  if(!b){
    h+='<p class="muted">This hub has not told us anything about backups. That happens on an older hub build — it is not a fault by itself.</p>';
  } else {
    h+='<div class="panel" style="border:2px solid '+(t?'#c0392b':'#b6d8c0')+';background:'+(t?'#fdeaea':'#f2f9f4')+'">'+
       '<div style="font-weight:800;font-size:17px">'+(t?'⚠ '+esc(t.what):'✓ The newest backup was opened and it works')+'</div>'+
       '<div class="muted" style="font-size:13px;margin-top:3px">'+(t?esc(t.why)+'.':'Not just written — decrypted, counted against this shop, and checked against every rule the live data is held to.')+'</div></div>';
    h+='<table>';
    if(b.artifactAt) h+='<tr><th>Newest backup written</th><td>'+esc(actTime(b.artifactAt))+(b.artifactAgeDays!=null?' <span class="muted">('+b.artifactAgeDays+' day'+(b.artifactAgeDays===1?'':'s')+' ago — written every hour there is new work)</span>':'')+'</td></tr>';
    if(b.atHuman||b.at) h+='<tr><th>Last proven to restore</th><td>'+esc(b.atHuman||actTime(b.at))+(b.ageDays!=null?' <span class="muted">('+b.ageDays+' day'+(b.ageDays===1?'':'s')+' ago — checked weekly)</span>':'')+'</td></tr>';
    if(b.collectedAt) h+='<tr><th>Last collected by the office computer</th><td>'+esc(actTime(b.collectedAt))+(b.collectedDays>=3?' <b class="warn">('+b.collectedDays+' days ago — turn that computer on)</b>':'')+'</td></tr>';
    if(b.customers!=null) h+='<tr><th>Customers in the backup</th><td>'+b.customers+'</td></tr>';
    if(b.orders!=null) h+='<tr><th>Orders</th><td>'+b.orders+'</td></tr>';
    if(b.customerDrift) h+='<tr><th>Difference from the live shop</th><td>'+esc(b.customerDrift)+'</td></tr>';
    if(b.invariants) h+='<tr><th>Rules that held on the restored copy</th><td>'+esc(b.invariants)+'</td></tr>';
    if(b.error) h+='<tr><th>What went wrong</th><td>'+esc(b.error)+'</td></tr>';
    h+='</table>';
  }
  h+='<p class="help">The hub locks a copy of the whole business every hour there is new work, and once a week it opens the newest one and proves it still restores. The office computer collects those copies, so one is always kept away from the server. ⚠️ The password for them lives in the hub and in '+SHOP.OWNER+'\'s password manager — nowhere else, and it is the one thing without which none of them can be opened.</p>';
  modal(h+rowClose());
}
/* @screen @hub @storage — the red line on Home when the backups stop proving themselves */
function backupTroubleHtml(){
  try{
    if(!isOwner()) return '';
    var t=backupTrouble(); if(!t) return '';
    return '<div class="panel" style="margin-top:10px;border:2px solid #c0392b">'+
      '<div style="font-weight:800">💾 '+esc(t.what)+'</div>'+
      '<div class="muted" style="font-size:13px;margin-top:3px">'+esc(t.why)+'. The shop is fine and nothing is lost — but until this is sorted out, a copy of the business has not been proven to open. What to do: Admin → Devices → 📖 Owner\'s guide, "An alarm about backups".</div></div>';
  }catch(_e){ return ''; }
}
  return { backupTrouble: backupTrouble, backupBoxFace: backupBoxFace, backupReport: backupReport, backupTroubleHtml: backupTroubleHtml };
}
const SHOP = require('./shop');
/* @backup @admin @screen */
function kitFor(backup, opts) { opts = opts || {}; return kit({ SYNC: { backup: backup || null }, modal: opts.modal, isOwner: opts.isOwner }); }
module.exports = { kit: kit, kitFor: kitFor };
