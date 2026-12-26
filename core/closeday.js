'use strict';
function kit(env) {
  var DB = env.DB, S = env.S || function () { return { stores: [] }; }, window = env.window || {}, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, toast = env.toast || function () {}, go = env.go || function () {}, todayISO = env.todayISO, tasksForDay = env.tasksForDay, ckDone = env.ckDone, ckBucket = env.ckBucket, empName = env.empName || function () { return ''; }, hlcNow = env.hlcNow || function () { return 0; }, saveDB = env.saveDB || function () {}, getOpenDrawer = env.getOpenDrawer || function () { return null; }, homeStore = env.homeStore || function () { return 1; }, drawerProdDo = env.drawerProdDo || function () {}, openClock = env.openClock || function () { return null; }, clockOutCommit = env.clockOutCommit || function () {};
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @checklist — a checklist task's store in words */
function ckStoreName(t){ var s=(t.store==null?'all':t.store); if(s==='all') return 'All'; var st=storeById(s); return st?st.name:('Store '+s); }
/* @checklist @timeclock — step 1 of closing the day */
function closeDayStart(empId){ window.__closeDay={empId:empId, at:Date.now()}; closeModal(); closeDayChecklist(); }
/* @checklist — the closing wizard's first page */
function closeDayChecklist(){ var iso=todayISO(); var open=tasksForDay(iso).filter(function(t){ return !ckDone(t,iso); });
  var h='<div style="text-align:center"><div style="font-size:40px">🌙</div><h2 style="margin:6px 0">Close the day — checklist</h2></div>';
  if(!open.length) h+='<p class="muted" style="text-align:center">✅ Every task for today is already checked off.</p>';
  else h+='<p class="help">'+open.length+' task'+(open.length===1?'':'s')+' still open today — tick what is done (anything left stays open on the checklist screen):</p>'+
    open.map(function(t){ return '<label style="display:flex;align-items:center;gap:9px;padding:7px 9px;border:1px solid #e2e2e2;border-radius:8px;margin-bottom:5px;cursor:pointer"><input type="checkbox" style="width:auto" onchange="closeDayTick(\''+t.id+'\')"> <span>'+esc(t.text||'')+' <span class="muted" style="font-size:11px">'+esc(ckStoreName(t))+'</span></span></label>'; }).join('');
  h+='<div class="row end" style="margin-top:10px"><button class="back" onclick="window.__closeDay=null;closeModal()">Cancel</button><button class="btn green big" onclick="closeDayDrawer()">▶ Next: the drawer</button></div>';
  modal(h,'wide'); }
/* @checklist @audit — tick only */
function closeDayTick(tid){ var iso=todayISO(); var t=(DB.checklist||[]).find(function(x){ return x.id===tid; }); if(!t) return;
  DB.checklistDone=DB.checklistDone||{}; var k=ckBucket(t,iso); var m=DB.checklistDone[k]=DB.checklistDone[k]||{};
  m[tid]={by:(empName()||'—'),at:Date.now()}; m._t=hlcNow(); saveDB(); }
/* @drawer @checklist — the wizard's drawer step */
function closeDayDrawer(){ closeModal();
  if(getOpenDrawer(homeStore())){ toast('💵 Count the drawer and press Check out — the slips and your clock-out follow on their own'); go('drawer'); return; }
  closeDayAfterDrawer(); }
/* @checklist @timeclock @print — the wizard's tail */
function closeDayAfterDrawer(){ var cd=window.__closeDay; window.__closeDay=null; if(!cd) return;
  try{ drawerProdDo(); }catch(e){}
  var e=(DB.employees||[]).find(function(x){ return x.id===cd.empId; });
  if(e && openClock(e.id)){ window.__ehOutArmAt=0; clockOutCommit(e.id); toast('🌙 Day closed — slips printed, '+String(e.name||'').split(' ')[0]+' clocked out'); }
  else toast('🌙 Day closed — slips printed'); }
  return { closeDayStart: closeDayStart, closeDayChecklist: closeDayChecklist, closeDayTick: closeDayTick, closeDayDrawer: closeDayDrawer, closeDayAfterDrawer: closeDayAfterDrawer };
}
/* @checklist @fact @port */
function kitFor(ck, ckKit, staff, stores, ctx) {
  const c0 = ctx || {}, done = JSON.parse(JSON.stringify((ck && ck.done) || {})), snap = JSON.parse(JSON.stringify(done));
  const DB = { checklist: JSON.parse(JSON.stringify((ck && ck.tasks) || [])), checklistDone: done, employees: ((staff && staff.employees) || []).map(function (e) { return { id: e.id, name: e.name }; }) };
  const saveDB = function () {
    const facts = [];
    Object.keys(done).forEach(function (b) { Object.keys(done[b] || {}).forEach(function (tid) { if (tid === '_t') return; const x = done[b][tid], was = snap[b] && snap[b][tid];
      if (!was || JSON.stringify(was) !== JSON.stringify(x)) facts.push({ type: 'checklist.mark', key: b, payload: { bucket: b, taskId: tid, done: true, by: String(x.by || '').slice(0, 60), at: x.at } }); }); });
    snap_(); if (facts.length && c0.onMarks) c0.onMarks(facts);
  };
  const snap_ = function () { Object.keys(done).forEach(function (b) { snap[b] = JSON.parse(JSON.stringify(done[b])); }); };
  return kit({ DB: DB, S: function () { return { stores: stores || [] }; }, window: c0.window, modal: c0.modal, closeModal: c0.closeModal, toast: c0.toast, go: c0.go,
    todayISO: ckKit.todayISO, tasksForDay: ckKit.tasksForDay, ckDone: ckKit.ckDone, ckBucket: ckKit.ckBucket, empName: c0.empName, saveDB: saveDB,
    getOpenDrawer: c0.getOpenDrawer, homeStore: c0.homeStore, drawerProdDo: c0.drawerProdDo, openClock: c0.openClock, clockOutCommit: c0.clockOutCommit });
}
module.exports = { kit: kit, kitFor: kitFor };

