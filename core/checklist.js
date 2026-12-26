'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @checklist @employee @port */
function kit(env) {
  var DB = env.DB, state = env.state || { params: {} }, S = env.S, window = env.window || { __disc: {} }, curRole = env.curRole || function () { return ''; }, isOwner = env.isOwner || function () { return false; }, empName = env.empName || function () { return ''; }, curStore = env.curStore || function () { return { name: '' }; }, backBar = env.backBar || function (t) { return '<h2>' + t + '</h2>'; }, modal = env.modal || function () {}, closeModal = env.closeModal || function () {}, val = env.val || function () { return ''; }, alert = env.alert || function () {}, confirm = env.confirm || function () { return false; }, go = env.go || function () {}, saveDB = env.saveDB || function () {}, hlcNow = env.hlcNow || function () { return Date.now(); }, uid = env.uid || function () { return 'ck-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }, toast = env.toast || function () {}, logEvent = env.logEvent || function () {}, askText = env.askText || function () {}, document = env.document || { querySelectorAll: function () { return []; } };
/* @report — zero-pad to two digits, so dates and times line up and sort as text */
function two(n){ return String(n).padStart(2,'0'); }
/* @order @report — today, in the shop’s timezone—the one string every date field, promise date and checklist bucket is keyed on */
function todayISO(){ const d=new Date(); return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @archive — is this record retired */
function isRetired(r){ return !!(r && r.retired); }
/* @render — is this collapsible section open */
function discOpen(id){ return !!window.__disc[id]; }
const WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
/* @checklist — the weekday name */
function weekdayOf(iso){ const p=iso.split('-'); return WD[new Date(+p[0],+p[1]-1,+p[2]).getDay()]; }
/* @checklist — does a task belong to this store */
function ckStoreMatch(t){ var s=(t.store==null?'all':t.store); return s==='all'||s==state.store; }
/* @checklist — every task that applies to this store on this date */
function tasksForDay(iso){ const wd=weekdayOf(iso); return (DB.checklist||[]).filter(t=> !isRetired(t) && ckStoreMatch(t) && ((t.off||[]).indexOf(wd)<0) && (t.days==='daily'||t.days==='weekly'||t.days==='monthly'||(Array.isArray(t.days)&&t.days.includes(wd))) ); }
/* @checklist — how many daily+weekly tasks this store still has open today */
function ckOpenBadge(){ try{ var iso=todayISO(); return tasksForDay(iso).filter(function(t){ return t.days!=='monthly' && !ckDone(t,iso); }).length; }catch(e){ return 0; } }
/* @checklist — the key a day's ticks are kept under */
function ckKey(iso){ return state.store+'|'+iso; }
/* @checklist — the Monday that starts a date's week, the key a weekly task's tick is kept under */
function ckMonday(iso){ const p=iso.split('-'); const d=new Date(+p[0],+p[1]-1,+p[2]); const g=d.getDay(); d.setDate(d.getDate()+(g===0?-6:1-g)); return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()); }
/* @checklist — which period a task belongs to—the key its done-state is stored under */
function ckBucket(t,iso){ if(t.days==='weekly') return state.store+'|W|'+ckMonday(iso); if(t.days==='monthly'){ var p=iso.split('-'); return state.store+'|M|'+p[0]+'-'+p[1]; } return ckKey(iso); }
/* @checklist — is this task done for its own period—daily, weekly or monthly */
function ckDone(t,iso){ return ((DB.checklistDone||{})[ckBucket(t,iso)]||{})[t.id]; }
/* @render @checklist — the small daily/weekly/monthly cadence chip */
function ckCadenceChip(t){ if(t.days==='daily') return '<span class="chip">daily</span>'; if(t.days==='weekly') return '<span class="chip">weekly</span>'; if(t.days==='monthly') return '<span class="chip">monthly</span>'; return '<span class="chip">'+t.days.join('/')+'</span>'; }
/* @checklist — the store a task is for, in words */
function ckStoreName(t){ var s=(t.store==null?'all':t.store); if(s==='all') return 'All'; var st=storeById(s); return st?st.name:('Store '+s); }
/* @checklist — sorts tasks by the store they are for */
function ckSortTasks(a,b){ var sa=(a.store==null?'all':a.store), sb=(b.store==null?'all':b.store); if(sa!==sb) return (''+sa).localeCompare(''+sb); return 0; }
/* @permission — a role name with a capital, for reading */
function capRole(r){ return r?r.charAt(0).toUpperCase()+r.slice(1):''; }
/* @checklist @employee — who a task is assigned to, in words */
function assignLabel(emp){ if(!emp) return '👥 Everyone'; if(emp.indexOf('role:')===0) return '🔖 '+capRole(emp.slice(5))+' (whoever works it)'; const e=DB.employees.find(x=>x.id===emp); return e?('👤 '+e.name+(e.active===false?' · disabled':'')):'👤 (removed employee)'; }
/* @checklist — is a task this person's */
function taskMatches(t,empId,role){ const a=t.emp||''; return a===''||a===empId||a==='role:'+role; }
/* @checklist — sort rank for an assignee key */
function ckRankKey(k){ if(k==='') return 0; if(k.indexOf('role:')===0) return 1; return 2; }
/* @checklist @render — today's shift checklist for the one signed in */
function renderChecklist(){
  if(!state.employeeId) return backBar('✅ Shift Checklist')+'<div class="panel"><p>Please sign in with your PIN to see your checklist.</p><button class="btn green" onclick="loginThen(\'checklist\')">🔐 Sign in</button></div>';
  const iso=state.params.date||todayISO(); const wd=weekdayOf(iso);
  const role=curRole(), meId=state.employeeId;
  if(isOwner()) return renderChecklistOwner(iso,wd,meId);
  const visible = tasksForDay(iso).filter(t=> t.days!=='monthly' && taskMatches(t,meId,role));
  const nDone=visible.filter(t=>ckDone(t,iso)).length;
  let h=backBar('✅ Shift Checklist');
  h+='<div class="panel"><div class="row between"><div><b>'+esc(empName())+'</b> <span class="muted">('+capRole(role)+')</span> · '+esc(curStore().name)+'<br><span class="muted">'+wd+' · '+require('./usdates').usDay(iso)+'</span></div><input type="date" style="width:165px" value="'+iso+'" onchange="go(\'checklist\',{date:this.value})"></div>';
  var _left=visible.length-nDone;
  h+=(_left>0
    ? '<div style="background:#fff4e0;border:1px solid #e8b96a;border-radius:8px;padding:9px 12px;margin:8px 0;font-weight:700;color:#8a5a12">🔔 '+_left+' task'+(_left===1?'':'s')+' still to do — finish them to clear this. <span style="font-weight:400">('+nDone+' of '+visible.length+' done)</span></div>'
    : '<div style="background:#eaf6ee;border:1px solid #bfe3ca;border-radius:8px;padding:9px 12px;margin:8px 0;font-weight:700;color:#2f7a45">✓ All caught up — nothing left today. Nice work.</div>');
  h+='<p class="muted" style="margin:4px 0 0;font-size:12px">Your store\'s daily &amp; weekly tasks · daily resets each day, weekly carries over.</p>';
  if(!visible.length) h+='<p class="muted">Nothing on the list for '+wd+'.</p>';
  const keys=Object.keys(visible.reduce((m,t)=>{ m[t.emp||'']=1; return m; },{})).sort((a,b)=>ckRankKey(a)-ckRankKey(b)||a.localeCompare(b));
  keys.forEach(key=>{ const list=visible.filter(t=>(t.emp||'')===key);
    var _gDone=list.filter(function(t){ var d=ckDone(t,iso); return d && !d.incomplete; }).length;
    var _gid='ck:'+iso+':'+key;
    if(list.length && _gDone===list.length && !discOpen(_gid)){
      h+='<h3 style="margin-top:12px;border-bottom:1px solid var(--line);padding-bottom:3px;cursor:pointer;user-select:none;opacity:.65" onclick="discToggle('+jsArg(_gid)+')">▸ '+esc(assignLabel(key))+' <span class="muted" style="font-weight:400;font-size:13px">— all '+list.length+' done ✓</span></h3>';
      return;
    }
    h+='<h3 style="margin-top:12px;border-bottom:1px solid var(--line);padding-bottom:3px">'+esc(assignLabel(key))+' <span class="muted" style="font-weight:400;font-size:12px">('+list.filter(t=>ckDone(t,iso)).length+'/'+list.length+')</span></h3>';
    list.forEach(t=>{ const d=ckDone(t,iso); const inc=d&&d.incomplete;
      h+='<div class="list-item" style="cursor:pointer" onclick="toggleTask(\''+t.id+'\',\''+iso+'\')">'+
         '<div><span style="font-size:20px;vertical-align:middle">'+(inc?'⚠️':(d?'☑':'⬜'))+'</span> '+(inc?'<b style="color:#c0392b">'+esc(t.text)+'</b>':(d?'<s class="muted">'+esc(t.text)+'</s>':'<b>'+esc(t.text)+'</b>'))+' '+ckCadenceChip(t)+'</div>'+
         '<div class="muted">'+(inc?'<span style="color:#c0392b">incomplete: '+esc(d.comment)+'</span> — '+esc(d.by):(d?'✓ '+esc(d.by)+' '+new Date(d.at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):''))+'</div></div>'; });
  });
  h+='<div class="row" style="margin-top:12px;justify-content:space-between"><button class="btn red" onclick="signOffShift()">🏁 End-of-shift sign-off</button></div>';
  h+='</div>';
  return h;
}
/* @checklist @owner @render — the owner's own weekly and monthly list, and everyone else's */
function renderChecklistOwner(iso,wd,meId){
  var h=backBar('✅ Checklists — owner');
  h+='<div class="panel"><div class="row between"><div><b>'+esc(empName())+'</b> <span class="muted">(owner)</span><br><span class="muted">'+wd+' · '+require('./usdates').usDay(iso)+'</span></div><input type="date" style="width:165px" value="'+iso+'" onchange="go(\'checklist\',{date:this.value})"></div></div>';
  var mine=(DB.checklist||[]).filter(function(t){ return !isRetired(t) && (t.emp===meId||t.emp==='role:owner') && (t.days==='weekly'||t.days==='monthly'); });
  h+='<div class="panel"><h3 style="margin-top:0">📋 My checklist <span class="muted" style="font-weight:400;font-size:12px">— weekly &amp; monthly</span></h3>';
  if(!mine.length) h+='<p class="muted">Nothing assigned to you this week or month.</p>';
  else mine.forEach(function(t){ var d=ckDone(t,iso); var inc=d&&d.incomplete;
    h+='<div class="list-item" style="cursor:pointer" onclick="toggleTask(\''+t.id+'\',\''+iso+'\')"><div><span style="font-size:20px;vertical-align:middle">'+(inc?'⚠️':(d?'☑':'⬜'))+'</span> '+((d&&!inc)?'<s class="muted">'+esc(t.text)+'</s>':'<b>'+esc(t.text)+'</b>')+' '+ckCadenceChip(t)+'</div><div class="muted">'+(d&&!inc?'✓ '+esc(d.by):'')+'</div></div>'; });
  h+='</div>';
  h+='<div class="panel"><h3 style="margin-top:0">👥 Everyone else\'s checklists <span class="muted" style="font-weight:400;font-size:12px">— turn a task off for '+wd+', or off for good</span></h3>';
  var others=(DB.checklist||[]).filter(function(t){ return !((t.emp===meId||t.emp==='role:owner') && (t.days==='weekly'||t.days==='monthly')); });
  if(!others.length){ h+='<p class="muted">No other tasks.</p></div>'; return h; }
  var byStore={}; others.forEach(function(t){ var s=(t.store==null?'all':String(t.store)); (byStore[s]=byStore[s]||[]).push(t); });
  Object.keys(byStore).sort().forEach(function(s){ var st=storeById(s);
    h+='<h4 style="margin:14px 0 4px;border-bottom:1px solid var(--line);padding-bottom:2px">'+(s==='all'?'🏪 All stores':esc((st?st.name:('Store '+s)).split('–')[0].trim()))+'</h4>';
    var list=byStore[s];
    var keys=Object.keys(list.reduce(function(m,t){ m[t.emp||'']=1; return m; },{})).sort(function(a,b){ return ckRankKey(a)-ckRankKey(b)||a.localeCompare(b); });
    keys.forEach(function(key){ var tl=list.filter(function(t){ return (t.emp||'')===key; });
      h+='<div class="muted" style="font-weight:600;font-size:12px;margin:8px 0 2px">'+esc(assignLabel(key))+'</div>';
      tl.forEach(function(t){ var offToday=(t.off||[]).indexOf(wd)>=0; var ret=isRetired(t);
        h+='<div class="list-item" style="'+(ret?'opacity:.5':(offToday?'opacity:.72':''))+'"><div style="flex:1">'+esc(t.text)+' '+ckCadenceChip(t)+(ret?' <span class="pill" style="background:#e0e0e0;color:#555">off for good</span>':(offToday?' <span class="pill" style="background:#f0d9a0;color:#7a5b12">off '+wd+'</span>':''))+'</div>'+
          '<div style="white-space:nowrap">'+
          (ret?'<button class="btn" onclick="ckRetireToggle(\''+t.id+'\')">↩ Turn back on</button>'
              :'<button class="back" onclick="ckSkipDay(\''+t.id+'\',\''+wd+'\')">'+(offToday?'▶ On '+wd:'⏸ Off '+wd)+'</button> <button class="back" title="Turn off permanently" onclick="ckRetireToggle(\''+t.id+'\')">🗑</button>')+
          '</div></div>'; });
    });
  });
  h+='</div>'; return h;
}
/* @checklist — the Assigned-to choices for a task */
function assignOptions(sel){ let o='<option value="">👥 Everyone</option>'; ['owner','manager','staff'].forEach(function(r){ o+='<option value="role:'+r+'" '+(sel==='role:'+r?'selected':'')+'>🔖 Role: '+capRole(r)+'</option>'; }); (DB.employees||[]).forEach(function(e){ o+='<option value="'+e.id+'" '+(sel===e.id?'selected':'')+'>👤 '+esc(e.name)+(e.active===false?' (disabled)':'')+'</option>'; }); return o; }
/* @screen @admin @checklist — write the tasks the stores work through, and who each one is assigned to */
function adminChecklist(){
  let h='<div class="row between"><h2 style="margin:0">✅ Shift Checklists</h2><button class="btn" onclick="editTask()">➕ Add task</button></div>';
  h+='<p class="help">Set each task to <b>Daily</b>, <b>specific weekdays</b>, <b>Weekly</b> or <b>Monthly</b>, and assign it to <b>Everyone</b>, a <b>role</b> (Owner/Manager/Staff), or a <b>specific person</b>. Use the <b>Assigned to</b> dropdown to move a task between people. <b>Assign by role</b> so duties follow whoever works the shift — if someone misses a shift or swaps, the next person in that role at the store still sees the task. Each task belongs to a <b>Store</b> (or All). Daily resets each day, weekly each week, monthly each month - per store.</p>';
  h+='<table><tr><th>Store</th><th>Task</th><th>When</th><th>Assigned to</th><th></th></tr>';
  (DB.checklist||[]).slice().sort(ckSortTasks).forEach(t=>{ h+='<tr><td>'+ckStoreName(t)+'</td><td>'+esc(t.text)+'</td><td>'+ckCadenceChip(t)+'</td><td><select onchange="reassignTask(\''+t.id+'\',this.value)">'+assignOptions(t.emp||'')+'</select></td><td class="right"><button class="back" onclick="editTask(\''+t.id+'\')">edit</button> <button class="back" onclick="delTask(\''+t.id+'\')">✕</button></td></tr>'; });
  h+='</table>';
  return h;
}
/* @checklist — moves a task to someone else from the owner's task list */
function reassignTask(id,v){ const t=(DB.checklist||[]).find(x=>x.id===id); if(t){ t.emp=v; t._t=hlcNow(); saveDB(); toast('Moved to '+assignLabel(v)); go('admin',{tab:'checklist'}); } }
/* @checklist — the dialog to add or edit a task */
function editTask(id){ const t=id?DB.checklist.find(x=>x.id===id):{text:'',days:'daily',store:'all'};
  const arr=Array.isArray(t.days); const mode=arr?'days':t.days; const sel=arr?t.days:[];
  const dayChips=WD.map(d=>'<label style="display:inline-flex;align-items:center;gap:4px;margin:0 10px 6px 0"><input type="checkbox" class="wdchk" value="'+d+'" '+(sel.includes(d)?'checked':'')+' style="width:auto"> '+d+'</label>').join('');
  const tstore=(t.store==null?'all':t.store);
  const storeOpts='<option value="all" '+(tstore==='all'?'selected':'')+'>All stores</option>'+(S().stores||[]).filter(function(s){ return !s.retired||tstore==s.id; }).map(function(s){return '<option value="'+s.id+'" '+(tstore==s.id?'selected':'')+'>'+esc(s.name)+'</option>';}).join('');
  modal('<h2>'+(id?'Edit':'Add')+' task</h2>'+
    '<label>Task</label><input id="tkt" value="'+esc(t.text)+'" placeholder="e.g. Empty lint traps">'+
    '<label>Store</label><select id="tkstore">'+storeOpts+'</select>'+
    '<label>When</label><select id="tkmode" onchange="ckModeChange()"><option value="daily" '+(mode==='daily'?'selected':'')+'>Every day (carries over)</option><option value="days" '+(mode==='days'?'selected':'')+'>Specific weekdays</option><option value="weekly" '+(mode==='weekly'?'selected':'')+'>Once a week</option><option value="monthly" '+(mode==='monthly'?'selected':'')+'>Once a month</option></select>'+
    '<div id="tkdays" style="margin-top:8px;'+(mode==='days'?'':'display:none')+'"><div class="help">Tick the weekdays:</div>'+dayChips+'</div>'+
    '<label>Assigned to <span class="muted">(a role follows whoever works the shift)</span></label><select id="tkemp">'+assignOptions(t.emp||'')+'</select>'+
    '<div class="row end"><button class="back" onclick="closeModal()">Cancel</button><button class="btn green" onclick="saveTask(\''+(id||'')+'\')">Save</button></div>');
}
/* @checklist — shows the weekday boxes only when a task is set to specific weekdays */
function ckModeChange(){ var m=val('tkmode'); var d=document.getElementById('tkdays'); if(d) d.style.display=(m==='days'?'':'none'); }
/* @checklist @admin — saves a task from the editor, new or changed */
function saveTask(id){ const text=val('tkt').trim(); if(!text){ alert('Enter a task'); return; }
  const mode=val('tkmode'); let days='daily';
  if(mode==='days'){ days=Array.prototype.slice.call(document.querySelectorAll('.wdchk')).filter(c=>c.checked).map(c=>c.value); if(!days.length){ alert('Pick at least one weekday'); return; } }
  else if(mode==='weekly') days='weekly';
  else if(mode==='monthly') days='monthly';
  const emp=val('tkemp'); const store=val('tkstore')||'all';
  DB.checklist=DB.checklist||[];
  if(id){ const t=DB.checklist.find(x=>x.id===id); t.text=text; t.days=days; t.emp=emp; t.store=store; t._t=hlcNow(); }
  else DB.checklist.push({id:uid(),text:text,days:days,emp:emp,store:store});
  saveDB(); closeModal(); go('admin',{tab:'checklist'});
}
/* @archive @log — retires a record instead of deleting it, logged, so past orders and sign-offs still say what it was */
function retireRec(r,label){ if(!r) return false;
  r.retired={at:Date.now(),by:(empName()||'—')}; r._t=hlcNow();
  logEvent((label||'Record')+' retired', (r.name||r.text||r.id||'')+' — kept on file so history still resolves · by '+(empName()||'—'));
  return true; }
/* @archive @log — brings a retired record back into use, logged */
function unretireRec(r,label){ if(!r||!r.retired) return false;
  delete r.retired; r._t=hlcNow();
  logEvent((label||'Record')+' brought back', (r.name||r.text||r.id||'')+' · by '+(empName()||'—'));
  return true; }
/* @checklist — retires a task */
function delTask(id){ var t=(DB.checklist||[]).find(function(x){ return x.id===id; }); if(!t) return;
  if(t.retired){ if(!confirm('Put this task back on the board?')) return; unretireRec(t,'Checklist task'); saveDB(); go('admin',{tab:'checklist'}); return; }
  if(!confirm('Retire this task? It comes off the board but stays on file, so past sign-offs still say what was done.')) return;
  retireRec(t,'Checklist task'); saveDB(); go('admin',{tab:'checklist'}); }
/* @checklist */
function signOffShift(){ const iso=todayISO(); const pending=tasksForDay(iso).filter(t=>taskMatches(t,state.employeeId,curRole())&&!ckDone(t,iso)); if(!pending.length){ logEvent('Shift sign-off','all complete'); toast('All tasks complete — signed off ✓'); return; } window.__pending=pending; processSignoff(0); }
/* @checklist — walk the pending end-of-shift tasks one modal at a time, logging the sign-off once the last is judged */
function processSignoff(i){ const pending=window.__pending||[]; if(i>=pending.length){ logEvent('Shift sign-off', pending.length+' reviewed'); toast('Shift signed off ✓'); go('checklist'); return; } const t=pending[i];
  modal('<h2>🏁 End-of-shift review ('+(i+1)+'/'+pending.length+')</h2><p style="font-size:17px"><b>'+esc(t.text)+'</b></p><p class="muted">Mark this task:</p><div class="row" style="justify-content:center;gap:10px"><button class="btn green big" onclick="signoffMark('+i+',true)">✓ Complete</button><button class="btn red big" onclick="signoffMark('+i+',false)">✗ Incomplete</button></div>','reminder-modal'); }
/* @checklist — ✓ marks the task done */
function signoffMark(i,complete){ const pending=window.__pending||[]; const t=pending[i]; const k=ckBucket(t,todayISO()); DB.checklistDone[k]=DB.checklistDone[k]||{};
  if(complete){ DB.checklistDone[k][t.id]={by:empName()||'—',at:Date.now()}; DB.checklistDone[k]._t=hlcNow(); }
  else { askText({title:'✅ Not done', message:'Why is "'+t.text+'" not done?', label:'Reason (required)', required:true, ok:'Save'}, function(_c){ signoffIncomplete(i,t,k,String(_c||'').trim()); }); return; }
  saveDB(); closeModal(); processSignoff(i+1); }
/* @checklist — record WHY a task was not done, then move on */
function signoffIncomplete(i,t,k,comment){ if(!comment) return;
  DB.checklistDone[k][t.id]={incomplete:true,comment:comment,by:empName()||'—',at:Date.now()}; DB.checklistDone[k]._t=hlcNow();
  saveDB(); closeModal(); processSignoff(i+1); }
  return { todayISO: todayISO, weekdayOf: weekdayOf, tasksForDay: tasksForDay, ckOpenBadge: ckOpenBadge, ckBucket: ckBucket, ckDone: ckDone, taskMatches: taskMatches, assignLabel: assignLabel, renderChecklist: renderChecklist, renderChecklistOwner: renderChecklistOwner, adminChecklist: adminChecklist, editTask: editTask, saveTask: saveTask, delTask: delTask, reassignTask: reassignTask, ckModeChange: ckModeChange, signOffShift: signOffShift, processSignoff: processSignoff, signoffMark: signoffMark, signoffIncomplete: signoffIncomplete };
}
const adminM = require('./admin');
/* @checklist @fact @port */
function kitFor(ck, staff, book, ctx) {
  const c0 = ctx || {}, emps = ((staff && staff.employees) || []).map(function (e) { return { id: e.id, name: e.name, role: e.role, active: !(e.active === false || e.disabled) }; });
  const me = emps.filter(function (e) { return e.id === c0.empId; })[0] || null;
  const stores = Object.keys((book && book.stores) || {}).map(function (id) { return adminM.v1Store(book.stores[id]); });
  const state = { employeeId: c0.empId || null, store: Number(c0.store) || 1, params: { date: c0.date || undefined } };
  const tasks = JSON.parse(JSON.stringify((ck && ck.tasks) || [])), snap = Object.create(null), keyOf = function (t) { const x = Object.assign({}, t); delete x._t; return JSON.stringify(x); };
  tasks.forEach(function (t) { snap[t.id] = keyOf(t); });
  const done = JSON.parse(JSON.stringify((ck && ck.done) || {})), doneSnap = Object.create(null);
  Object.keys(done).forEach(function (b) { Object.keys(done[b] || {}).forEach(function (id) { if (id !== '_t') doneSnap[b + '|' + id] = JSON.stringify(done[b][id]); }); });
  const saveDone = function (facts) { Object.keys(done).forEach(function (b) { Object.keys(done[b] || {}).forEach(function (id) { if (id === '_t') return; const x = done[b][id] || {}, j = JSON.stringify(x); if (doneSnap[b + '|' + id] === j) return; doneSnap[b + '|' + id] = j;
    const p = { bucket: b, taskId: id, done: true, by: String(x.by || '—').slice(0, 60), at: Number(x.at) || Date.now() }; if (x.incomplete) { p.incomplete = true; p.comment = String(x.comment || '').slice(0, 300); } facts.push({ type: 'checklist.mark', key: b, payload: p }); }); }); };
  const saveDB = function () { const facts = []; saveDone(facts); tasks.forEach(function (t) { const kk = keyOf(t); if (snap[t.id] !== kk) { const p = Object.assign({}, t); delete p._t; if (p.retired === undefined) delete p.retired; facts.push({ type: 'checklist.task', key: t.id, payload: p }); snap[t.id] = kk; } }); if (facts.length && c0.onSave) c0.onSave(facts); };
  const k = kit({ DB: { checklist: tasks, checklistDone: done, employees: emps }, state: state, S: function () { return { stores: stores }; }, window: c0.window, saveDB: saveDB, modal: c0.modal, closeModal: c0.closeModal, val: c0.val, alert: c0.alert, confirm: c0.confirm, go: c0.go, toast: c0.toast, document: c0.document, askText: c0.askText, logEvent: c0.logEvent,
    curRole: function () { return me ? me.role : ''; }, isOwner: function () { return !!(me && me.role === 'owner'); }, empName: function () { return me ? me.name : ''; },
    curStore: function () { return stores.filter(function (s) { return s.id === state.store; })[0] || { name: 'Store ' + state.store }; } });
  k.state = state; k.me = me; return k;
}
module.exports = { kit: kit, kitFor: kitFor };
