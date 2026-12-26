'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @customer @port */
function kit(env) {
  var DB = env.DB, state = env.state, S = env.S, window = env.window, photoThumbRef = env.photoThumbRef || function () { return ''; }, newCustomerForm = env.newCustomerForm || function () {}, screenLabel = env.screenLabel || function (s) { return String(s || ''); }, custPrefs = env.custPrefs || function () { return ''; };
/* @nav @screen @render — the title row with a way home on it */
function backBar(title){
  var st=state.navStack||[]; var prev=st.length?st[st.length-1]:null;
  var lbl=(prev && prev.screen && prev.screen!==state.screen) ? ('← '+screenLabel(prev.screen)) : '← Home';
  return '<div class="row between"><button class="back" onclick="goBack()">'+esc(lbl)+'</button><h2 style="margin:0">'+title+'</h2><span style="width:80px"></span></div>'; }
/* @customer — how many letters differ between two words, so a typo still finds the person */
function lev(a,b){ a=a||'';b=b||''; var m=a.length,n=b.length; if(!m)return n; if(!n)return m; var d=[],i,j; for(i=0;i<=m;i++){ d[i]=[]; d[i][0]=i; } for(j=0;j<=n;j++) d[0][j]=j; for(i=1;i<=m;i++){ for(j=1;j<=n;j++){ var cost=a.charAt(i-1)===b.charAt(j-1)?0:1; d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+cost); if(i>1&&j>1&&a.charAt(i-1)===b.charAt(j-2)&&a.charAt(i-2)===b.charAt(j-1)) d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1); } } return d[m][n]; }
/* @customer — how well a typed query matches a name, so a near-miss or a transposition still finds the person */
function fuzzyScore(hay,q){ hay=(hay||'').toLowerCase().replace(/[,.]+/g,' '); q=(q||'').toLowerCase().replace(/[,.]+/g,' ').trim(); if(!q) return -1; var idx=hay.indexOf(q); if(idx>=0) return 1000-idx;
  var qt=q.split(/\s+/).filter(Boolean).sort(function(a,b){ return b.length-a.length; });
  var ht=hay.split(/\s+/).filter(Boolean), total=0, used={};
  for(var i=0;i<qt.length;i++){
    var t=qt[i], best=-1, bestJ=-1;
    for(var j=0;j<ht.length;j++){
      if(used[j]) continue;
      var h=ht[j], s;
      if(h.indexOf(t)>=0) s=10;
      else if(h.charAt(0)===t.charAt(0)){ var d=lev(t,h), tol=t.length<=4?1:2; s=(d<=tol)?(8-d):-1; }
      else s=-1;
      if(s>best){ best=s; bestJ=j; }
    }
    if(best<0) return -1;
    used[bestJ]=1; total+=best;
  }
  return total; }
/* @input @render — ten digits to */
function fmtPhone(p){ p=(p||'').replace(/\D/g,''); return p.length===10?'('+p.slice(0,3)+') '+p.slice(3,6)+'-'+p.slice(6):p; }
/* @customer — all of a customer's phone numbers as one string, for searching */
function custPhonesStr(c){ return (Array.isArray(c.phones)&&c.phones.length)?c.phones.map(function(p){return p.number;}).join(' '):(c.phone||''); }
/* @customer — a name for a person to read, business first when there is one */
function custName(c){ if(!c) return ''; var nm=((c.first||'')+' '+(c.last||'')).trim(); if(c.isBusiness&&(c.business||'').trim()) return c.business.trim()+(nm?' ('+nm+')':''); return nm; }
/* @customer — the same name sorted for a list—and the reason a business is no longer printed as a bare comma */
function custListLabel(c){ if(!c) return ''; if(c.isBusiness&&(c.business||'').trim()){ var nm=((c.first||'')+' '+(c.last||'')).trim(); return c.business.trim()+(nm?' — '+nm:''); } return (c.last||'')+', '+(c.first||''); }
/* @customer — everything a customer can be found by */
function custHay(c){
  if(!c) return '';
  return (c.first||'')+' '+(c.last||'')+' '+(c.business||'')+' '+custListLabel(c)+' '+custName(c)+' '+
         custPhonesStr(c)+' '+(c.email||'')+' '+(c.acctNum||'')+' '+(c.spotId||'');
}
/* @customer @input — does this customer answer that query, and how well? Below zero means no */
function custScore(c,q){ return fuzzyScore(custHay(c), q); }
/* @customer @input — the yes/no form of custScore, for the lists that only filter */
function custMatches(c,q){ return custScore(c,q)>=0; }
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @money — the ONE way an amount is printed */
function money(n){ return '$'+(Math.round((Number(n)||0)*100)/100).toFixed(2); }
/* @order @render — the coloured badge for an order’s status, and the one place Split is written out as "Split into bags"—a bare status a customer would otherwise read as an error */
function statusPill(s){ const m={Received:'rec',Detailed:'det',Assembled:'asm',Racked:'rack',Ready:'ready',PickedUp:'done',Void:'void',Split:'done'}; return '<span class="pill '+(m[s]||'rec')+'">'+(s==='Split'?'Split into bags':s)+'</span>'; }
/* @customer — look a customer up by id—the single resolver every screen shares */
function cust(id){
  var c=DB.customers.find(x=>x.id==id);
  if(c && c.mergedInto && c.mergedInto!==id){ var k=DB.customers.find(x=>x.id==c.mergedInto); if(k) return k; }
  return c;
}
/* @customer — a retired or merged record */
function custRetired(c){ return !!(c && (c.retired || c.mergedInto)); }
/* @price — look a price-book item up by id */
function priceItem(id){ return DB.prices.find(p=>p.id==id); }
/* @store — look a store up by id, returning nothing for an unknown one rather than inventing it—so a caller has to decide for itself what an order tagged to a deleted */
function storeById(id){ return S().stores.find(s=>s.id==id); }
/* @garment — is this a real heat-seal number—eight digits starting 1 or 2 */
function validHsl(h){ return /^[12][0-9]{7}$/.test(String(h||'').trim()); }
/* @customer @garment — whose garment is this heat-seal? The tag record rarely carries a customerId */
function hslOwner(code){ var t=hslLastSeen(code); return t?t.c:null; }
/* @customer @garment — the tag's last-seen order AND owner, with VOID orders as the LAST-RESORT witness */
function hslLastSeen(code){ code=String(code||'').trim(); if(!validHsl(code)) return null;
  var g=garmentByHsl(code); if(g&&g.customerId&&cust(g.customerId)) return {c:cust(g.customerId),o:null,voided:false};
  var best=null, bestVoid=null;
  (DB.orders||[]).forEach(function(o){ if(!(o.lines||[]).some(function(l){ return String(l.hsl||'')===code; })) return;
    if(o.status==='Void'){ if(!bestVoid||(o.createdAt||0)>(bestVoid.createdAt||0)) bestVoid=o; }
    else if(!best||(o.createdAt||0)>(best.createdAt||0)) best=o; });
  var o=best||bestVoid; if(!o) return null; var c=cust(o.customerId); if(!c) return null;
  return {c:c, o:o, voided:!best}; }
/* @garment — find a garment by its heat-seal tag */
function garmentByHsl(hsl){ hsl=(hsl||'').trim(); if(!hsl) return null; return (DB.garments||[]).find(g=>g.hsl===hsl)||null; }
/* @render — is this collapsible section open */
function discOpen(id){ return !!window.__disc[id]; }
/* @render — the little arrow, from the same state the section itself reads—so they cannot disagree */
function discCaret(id){ return discOpen(id)?'▾':'▸'; }
/* @customer */
function custKeeper(c){ var k=c, n=0; while(k && k.mergedInto && k.mergedInto!==k.id && n<5){ var to=k.mergedInto, nx=DB.customers.find(function(x){ return x.id==to; }); if(!nx) return null; k=nx; n++; } return k; }
/* @customer @input — the customers matching q, best first */
function custRank(q, offerRetired){ var at=Object.create(null), out=[];
  DB.customers.forEach(function(c){
    if(!offerRetired && c.retired && !c.mergedInto) return;
    var s=custScore(c,q); if(s<0) return;
    var k=c.mergedInto?custKeeper(c):c; if(!k || k.mergedInto || (!offerRetired && custRetired(k))) return;
    if(k.id in at){ if(out[at[k.id]].s<s) out[at[k.id]].s=s; } else { at[k.id]=out.length; out.push({c:k,s:s}); } });
  return out.sort(function(a,b){ return b.s-a.s; }).map(function(x){ return x.c; }); }
/* @quick @customer @input — the customers matching what was typed at the counter, best first, retired ones left out */
function quickMatches(q){ q=(q||'').trim(); if(!q) return []; return custRank(q, false); }
/* @customer @trail — the search box */
function searchCustList(q){ return custRank(q, true); }
/* @screen @customer @render — the customers actually LISTED for this query, in the order drawn */
function searchCustShown(q){
  var shown=searchCustList(q).filter(inStoreScope);
  return shown.slice(0,20);
}
/* @render @nav */
function srchShut(key,dflt){ var d=window.__disc||{}; return (key in d)?!!d[key]:!!dflt; }
/* @render @nav */
function srchHead(key,dflt,label){ var s=srchShut(key,dflt); return '<h3 class="srch-fold" style="margin-top:14px;cursor:pointer;user-select:none" role="button" aria-expanded="'+(!s)+'" onclick="srchFold(\''+key+'\','+(dflt?1:0)+')">'+(s?'▸':'▾')+' '+label+(s?' <span class="muted" style="font-weight:400;font-size:13px">— tap to open</span>':'')+'</h3>'; }
/* @customer @order @garment @render — the Search screen's answers to what was typed */
function searchResultsHTML(q){
  if(q.length<2){ return '<p class="help">Type 2+ characters, or <b>scan a barcode / order # and press Enter</b> to pull up that customer and start a Quick. Searches order #s, names, phones, and garment descriptions; each result shows live status.</p>'; }
  const ql=q.toLowerCase();
  let _sc=[]; DB.orders.forEach(function(o){ if(!state.allStores && o.storeId!==state.store) return; const c=cust(o.customerId); const hay=(o.number+' '+custHay(c)+' '+o.lines.map(function(l){return (l.desc||'')+' '+(l.hsl||'');}).join(' '));     const s=fuzzyScore(hay,q); if(s>=0) _sc.push({o:o,s:s}); }); _sc.sort(function(a,b){ return b.s-a.s || (b.o.createdAt||0)-(a.o.createdAt||0); }); let orders=_sc.map(function(x){ return x.o; });
  var _gone=function(o){ return o.status==='PickedUp'||o.status==='Void'||o.status==='Split'; };
  var _live=orders.filter(function(o){ return !_gone(o); }), _hist=orders.filter(_gone);
  var _orow=function(o){ const c=cust(o.customerId);
    return '<div class="list-item" onclick="routeOrder(\''+o.id+'\')"><div><b>'+esc(o.number)+'</b> · '+(c?esc(c.last+', '+c.first):'')+'<br><span class="muted">'+esc(o.kind||'')+' · '+(pricing.wfQty(o)?esc(pricing.wfQty(o,'pcs')):o.pieceCount+' pcs')+' · promise '+esc(o.promise?require('./usdates').usDay(o.promise):'—')+'</span></div><div class="right">'+statusPill(o.status)+'<br><button class="back" onclick="event.stopPropagation();startQuick(\''+o.customerId+'\')">🧾 Quick</button></div></div>'; };
  var _tagQ=validHsl(q), _md=_tagQ?'srchTag':'srch', _oShut=srchShut(_md+':orders',_tagQ);
  let h=srchHead(_md+':orders',_tagQ,'📋 Orders in the shop ('+_live.length+')');
  if(!_oShut){
  if(!_live.length) h+='<p class="muted">No matching orders in the shop.</p>';
  _live.slice(0,30).forEach(function(o){ h+=_orow(o); });
  if(_hist.length){
    h+='<div class="list-item" style="cursor:pointer;justify-content:center;color:var(--blue);font-weight:700" onclick="discToggle(\'searchHist\')">'+discCaret('searchHist')+' 🗄 Picked up / historical ('+_hist.length+')</div>';
    if(discOpen('searchHist')) _hist.slice(0,30).forEach(function(o){ h+=_orow(o); });
  }
  h+='<div class="list-item" style="cursor:pointer;justify-content:center;color:var(--blue);font-weight:700" onclick="archiveSearch('+jsArg(q)+')">🗄 Search the archive — orders retired after a settled year</div>';
  }
  var gidx={};
  (DB.orders||[]).forEach(function(o){ (o.lines||[]).forEach(function(l){ if(!l.hsl) return; var e=gidx[l.hsl]||(gidx[l.hsl]={count:0,photo:'',ts:-1,desc:'',color:'',pattern:'',brand:'',priceId:null}); e.count++; if((o.createdAt||0)>e.ts){ e.ts=o.createdAt||0; if((l.photos||[]).length) e.photo=l.photos[0]; if(l.desc)e.desc=l.desc; if(l.color)e.color=l.color; if(l.pattern)e.pattern=l.pattern; if(l.brand)e.brand=l.brand; if(l.priceId)e.priceId=l.priceId; } }); });
  (DB.garments||[]).forEach(function(g){ if(g.hsl && !gidx[g.hsl]) gidx[g.hsl]={count:0,photo:'',ts:0,desc:g.desc||'',color:g.color||'',pattern:g.pattern||'',brand:g.brand||'',priceId:g.priceId||null}; });
  var _gs={};
  var glist=Object.keys(gidx).filter(function(hsl){ var e=gidx[hsl]; var pi=e.priceId?priceItem(e.priceId):null; var s=fuzzyScore(hsl+' '+e.desc+' '+e.color+' '+e.pattern+' '+e.brand+' '+(pi?pi.name:''), q); if(s<0) return false; _gs[hsl]=s; return true; })
    .sort(function(a,b){ return (_gs[b]-_gs[a]) || ((gidx[b].ts||0)-(gidx[a].ts||0)); });
  var _grow=function(hsl,lab){ var e=gidx[hsl]; var pi=e.priceId?priceItem(e.priceId):null; var thumb=e.photo?('<span style="margin-right:8px">'+photoThumbRef(e.photo,hsl,46)+'</span>'):'<span style="display:inline-flex;width:46px;height:46px;border-radius:6px;background:#eef2f8;align-items:center;justify-content:center;margin-right:8px;font-size:20px">👕</span>';
    var _gtr=hslLastSeen(hsl); var _gwho=_gtr?(' · <b>'+esc(custListLabel(_gtr.c))+'</b>'+(_gtr.voided?' <span style="color:#b5302a">(via a voided ticket)</span>':'')):' · <span style="color:#b5302a">no owner on record</span>';
    return '<div class="list-item" onclick="go(\'garment\',{hsl:'+jsArg(hsl)+'})" style="cursor:pointer"><div style="display:flex;align-items:center;flex:1">'+thumb+'<div>'+(lab?'<span class="pill" style="margin-right:6px">'+esc(lab)+'</span>':'')+'<b style="color:var(--blue)">🏷️ '+esc(hsl)+' ▸</b><br><span class="muted">'+esc([e.color,e.pattern,(pi?(prefsM.typedName(e,pi)||pi.name):'')].filter(Boolean).join(' ')||e.desc||'(no description)')+' · '+e.count+' visit'+(e.count===1?'':'s')+_gwho+'</span></div></div></div>'; };
  var _gShut=srchShut(_md+':garm',false), gH='';
  if(_tagQ){
    var _n=Number(q), _near=[]; for(var _k=-5;_k<=5;_k++){ var _t=String(_n+_k); if(_k!==0 && gidx[_t]) _near.push({t:_t,k:_k}); }
    gH=srchHead(_md+':garm',false,'👕 Tag '+esc(q)+(gidx[q]?'':' — not on file')+(_near.length?' · '+_near.length+' nearby':''));
    if(!_gShut){ gH+=gidx[q]?_grow(q,'exact'):'<p class="muted">🏷️ <b>No HSL definition</b> — no garment wears tag '+esc(q)+'. The tags beside it are below — a mis-scan is often one of them.</p>';
      if(_near.length){ gH+='<div class="muted" style="margin:8px 0 2px;font-weight:700">🔢 The 5 numbers either side</div>'; _near.forEach(function(x){ gH+=_grow(x.t,(x.k>0?'+':'')+x.k); }); }
      else gH+='<p class="muted" style="font-size:13px">No tag within 5 of it is on file.</p>'; }
  } else {
    gH=srchHead(_md+':garm',false,'👕 Garments ('+glist.length+')');
    if(!_gShut){ if(!glist.length) gH+='<p class="muted">No matching garments.</p>'; glist.slice(0,20).forEach(function(hsl){ gH+=_grow(hsl,''); }); }
  }
  let _allc=searchCustList(q);
  let custs=searchCustShown(q), other=_allc.filter(function(c){ return !inStoreScope(c); });
  var _hi=(window.__sqHi==null?-1:window.__sqHi);
  function custRow(c,idx){ var cnt=DB.orders.filter(function(o){return o.customerId===c.id;}).length;
    var _on=(idx===_hi);
    return '<div class="list-item cust-row"'+(_on?' id="sqhi"':'')+' style="cursor:pointer'+(_on?';background:#e7f1fb;outline:2px solid #1666b0':'')+'" onclick="if(event.target.closest&amp;&amp;event.target.closest(\'button,.cust-name\'))return;customerCard(\''+c.id+'\')" title="Open their customer screen"><div><b class="cust-name" role="button" onclick="custEditOpen(\''+c.id+'\')" title="Edit their info">'+esc(custListLabel(c))+' <span class="cust-edit-ic" aria-hidden="true">✎</span></b> <span class="muted">'+(c.isBusiness?'🏢 · ':'')+fmtPhone(c.phone)+' · '+cnt+' orders'+(c.isAccount?' · ACCOUNT '+money(c.balance||0):'')+(function(){ var _bp=c.billTo&&c.billTo!==c.id?cust(c.billTo):null; return _bp?' · 🧾 bills to <b>'+esc(custListLabel(_bp))+'</b>':''; })()+'</span>'+custPrefs(c.id)+'</div><div><button class="btn" onclick="startQuick(\''+c.id+'\')">🧾 New Quick</button> <button class="btn" onclick="newDetailOrder(\''+c.id+'\')">👕 Detail</button></div></div>'; }
  var _cShut=srchShut(_md+':cust',_tagQ), custH=srchHead(_md+':cust',_tagQ,'👥 Customers ('+custs.length+')'+(state.allStores?'':' · '+esc(storeScopeShort())));
  var custT=custH; custH='';
  var _hslQ=validHsl(q), _hslC=_hslQ?hslOwner(q):null;
  if(_hslC) custH+=custRow(_hslC,-1);
  else if(_hslQ && garmentByHsl(q)) custH+='<div class="list-item"><div>🏷️ Tag '+esc(q)+' is <b>on file</b> but <b>no order names its owner</b> — the garment card below has what we know.</div></div>';
  else if(_hslQ) custH+='<div class="list-item"><div>🏷️ <b>No HSL definition</b> — tag '+esc(q)+' is not on any garment or order.</div></div>';
  if(!custs.length && !_hslQ) custH+='<p class="muted">No matching customers'+(state.allStores?'':' at '+esc(storeScopeShort()))+'.</p>';
  custs.forEach(function(c,idx){ custH+=custRow(c,idx); });
  if(!_hslQ) custH+='<div class="list-item" style="cursor:pointer;justify-content:center;color:var(--blue);font-weight:700" onclick="searchNewCustomer()">➕ New customer'+(q?' — “'+esc(q)+'”':'')+'</div>';
  if(other.length){
    if(window.__searchOther){ custH+='<div class="muted" style="margin-top:12px;font-weight:800">👥 Other store ('+other.length+')</div>'; other.slice(0,20).forEach(function(c){ custH+=custRow(c,-1); }); }
    else custH+='<div class="list-item" style="cursor:pointer;justify-content:center;color:var(--blue);font-weight:700" onclick="window.__searchOther=true;searchInput((document.getElementById(\'sq\')||{}).value||'+jsArg(q)+')">＋ '+other.length+' more at the other store · tap to show</div>';
  }
  custH=custT+(_cShut?'':custH);
  return _tagQ ? gH+custH+h : custH+h+gH;
}
/* @store */
function storeFamily(sid){ var s=storeById(Number(sid)); if(s && STORES.isRoute(s.id,s.name)) return (s.parentStore!=null?Number(s.parentStore):STORES.routeCounter); return Number(sid); }
/* @store — is this customer within this station’s scope—a plant PC set to all stores sees everyone, a counter sees its own family */
function inStoreScope(c){ return state.allStores || c.mainStore==null || storeFamily(c.mainStore)===storeFamily(state.store); }
/* @store — this station’s store, named the short way a person says it */
function storeScopeShort(){ return (((storeById(state.store)||{name:''}).name||'').split(/[–-]/)[0].trim())||('Store '+state.store); }
/* @scan @order — resolve a scanned code to something real—an order number, a bag tag or a garment tag */
function findByScan(code){ code=altOrderCode((code||'').trim()); if(!code) return null;     var flat=code.replace(/-/g,'');
  var _act=function(o){ return o.status!=='PickedUp' && o.status!=='Void' && o.status!=='Split'; };
  var hslHit=null;
  for(var i=0;i<DB.orders.length;i++){ var o=DB.orders[i]; for(var j=0;j<o.lines.length;j++){ var l=o.lines[j]; if(l.hsl && (l.hsl===code || l.hsl.replace(/-/g,'')===flat)){ if(_act(o)) return {order:o,line:l}; if(!hslHit) hslHit={order:o,line:l}; } } }
  if(hslHit) return hslHit;
  var ord=DB.orders.filter(function(x){ return x.number===code||x.number.replace(/-/g,'')===flat; }); if(ord.length) return {order:(ord.filter(_act)[0]||ord[0]),line:null};
  var spHit=null;
  for(var k2=0;k2<DB.orders.length;k2++){ var o3=DB.orders[k2]; var s3=(o3.splits||[]).find(function(s){ return s.number===code||(s.number||'').replace(/-/g,'')===flat; });
    if(s3){ if(_act(o3)) return {order:o3,line:null,split:s3}; if(!spHit) spHit={order:o3,line:null,split:s3}; } }
  if(spHit) return spHit;
  var base=code.replace(/-\d+$/,''); if(base && base!==code){ var bflat=base.replace(/-/g,''); var ob=DB.orders.filter(function(x){ return x.number===base||x.number.replace(/-/g,'')===bflat; });
    if(ob.length){ var _o4=(ob.filter(_act)[0]||ob[0]); return {order:_o4,line:null,split:((_o4.splits||[]).find(function(s){ return s.number===code||(s.number||'').replace(/-/g,'')===flat; })||null)}; } }
  return null; }
/* @input @customer — Title Case a typed name, including after an apostrophe or a hyphen, so it reads the way a person would have written it */
function titleName(s){ return String(s==null?'':s).toLowerCase().replace(/(^|[\s'\-])([a-z])/g,function(m,p,ch){ return p+ch.toUpperCase(); }); }
/* @customer — the door to a brand-new customer from any search box */
function newCustomerPrompt(){
  const raw=(state.params.cq||'').trim();
  let nf='', nl='';
  if(raw.indexOf(',')>=0){
    const p=raw.split(',');
    nl=(p[0]||'').trim();
    nf=(p.slice(1).join(',')||'').trim();
  } else {
    const q=raw.split(' ');
    nf=q[0]||'';
    nl=q.slice(1).join(' ')||'';
  }
  newCustomerForm({first:titleName(nf),last:titleName(nl)});
}
/* @garment — every visit one heat-sealed garment has made to this shop, newest first */
function _garmentVisits(hsl){ var hist=[]; (DB.orders||[]).forEach(function(o){ (o.lines||[]).forEach(function(l){ if(l.hsl===hsl) hist.push({o:o,l:l}); }); }); hist.sort(function(a,b){ return (b.o.createdAt||0)-(a.o.createdAt||0); }); return hist; }
/* @garment @scan — the most recent photos of one garment across all its visits */
function _garmentPhotos(hist){ for(var k=0;k<hist.length;k++){ if((hist[k].l.photos||[]).length) return hist[k].l.photos; } return []; }
/* @garment @render — one tag's whole life on one card */
function garmentCard(hsl){ hsl=(hsl||'').trim();
  var hist=_garmentVisits(hsl); var g=(DB.garments||[]).find(function(x){return x.hsl===hsl;})||{};
  var latest=hist.length?hist[0].l:{}; var color=latest.color||g.color||'', pattern=latest.pattern||g.pattern||'', brand=latest.brand||g.brand||'', desc=latest.desc||g.desc||''; var pid=latest.priceId||g.priceId||null; var pi=pid?priceItem(pid):null;
  var pnm=pi?(prefsM.typedName({desc:desc,color:color,pattern:pattern},pi)||pi.name):'';
  var photos=_garmentPhotos(hist);
  var h=backBar('👕 Garment');
  h+='<div class="panel">';
  h+='<div style="display:flex;align-items:center;gap:12px"><div style="font-size:20px;font-weight:800">🏷️ '+esc(hsl||'(no heat-seal)')+'</div>'+(photos.length?photoThumbRef(photos[0],hsl,72):'')+'</div>';
  h+='<p style="font-size:16px;margin:4px 0">'+([esc(color),esc(pattern),esc(pnm)].filter(Boolean).join(' ')||'<span class="muted">no description yet</span>')+(brand?' · <span class="muted">'+esc(brand)+'</span>':'')+'</p>';
  if(desc && desc!==[color,pattern,pnm].filter(Boolean).join(' ')) h+='<p class="muted">“'+esc(desc)+'”</p>';
  var _tr=hslLastSeen(hsl);
  if(_tr){ h+='<div class="panel" style="background:#e7f1fb;border:2px solid #1666b0;margin:8px 0"><b>👤 '+esc(custListLabel(_tr.c))+'</b>'+
    (_tr.o?(' <span class="muted">— last on <b>'+esc(_tr.o.number)+'</b>'+(_tr.voided?' <span style="color:#b5302a">(that ticket was VOIDED)</span>':' ('+esc(_tr.o.status)+')')+'</span>'):'')+
    '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn green" onclick="newDetailOrder(\''+_tr.c.id+'\')">👕 Add to a detail ▶</button><button class="btn" onclick="customerCard(\''+_tr.c.id+'\')">👤 Their card</button>'+(_tr.o?'<button class="back" onclick="go(\'order\',{orderId:\''+_tr.o.id+'\'})">📋 Open '+esc(_tr.o.number)+'</button>':'')+'</div></div>'; }
  else if(hsl) h+='<div class="panel" style="background:#fdeaea;border:2px solid #c0392b;margin:8px 0"><b>No owner on record</b> <span class="muted">— no order, not even a voided one, has ever carried this tag. The camera and claim tickets are the remaining witnesses.</span></div>';
  h+=photos.length?('<div style="margin:8px 0"><button class="btn" onclick="openPhotosForGarment('+jsArg(hsl)+')">📷 View '+photos.length+' photo'+(photos.length>1?'s':'')+'</button></div>'):'<p class="muted">No photos on file yet.</p>';
  h+='<h3 style="margin-top:14px">🕘 History — '+hist.length+' visit'+(hist.length===1?'':'s')+'</h3>';
  if(!hist.length) h+='<p class="muted">No visits recorded for this heat-seal.</p>';
  hist.forEach(function(e){ var o=e.o,l=e.l,c=cust(o.customerId); var lp=l.photos||[]; var lpi=l.priceId?priceItem(l.priceId):null;
    h+='<div class="list-item" onclick="routeOrder(\''+o.id+'\')" style="cursor:pointer"><div style="flex:1"><b>'+esc(o.number)+'</b> · '+esc(new Date(o.createdAt||0).toLocaleDateString())+(c?' · '+esc(c.first+' '+c.last):'')+'<br><span class="muted">'+(lpi?esc(prefsM.typedName(l,lpi)||lpi.name):'(no item)')+((l.color||l.pattern)?' · '+esc([l.color,l.pattern].filter(Boolean).join(' ')):'')+(l.upcharges&&l.upcharges.length?' · '+esc(l.upcharges.map(function(u){return u.name;}).join(', ')):'')+'</span>'+(lp.length?' <span class="muted" style="font-size:11px">📷 '+lp.length+'</span>':'')+'</div><div class="right">'+statusPill(o.status)+'</div></div>';
  });
  h+='</div>';
  return h;
}
  return { lev: lev, fuzzyScore: fuzzyScore, fmtPhone: fmtPhone, custPhonesStr: custPhonesStr, custName: custName, custListLabel: custListLabel, custHay: custHay, custScore: custScore, custMatches: custMatches, esc: esc, money: money, statusPill: statusPill, cust: cust, validHsl: validHsl, hslOwner: hslOwner, hslLastSeen: hslLastSeen, garmentByHsl: garmentByHsl, quickMatches: quickMatches, searchCustList: searchCustList, searchCustShown: searchCustShown, searchResultsHTML: searchResultsHTML, storeFamily: storeFamily, inStoreScope: inStoreScope, storeScopeShort: storeScopeShort, findByScan: findByScan, titleName: titleName, newCustomerPrompt: newCustomerPrompt, garmentCard: garmentCard };
}
const STORES = require('./stores');
const routeM = require('./route'), textsM = require('./texts');
const altOrderCode = require('./altpieces').altOrderCode;
const pricing = require('./pricing');
const prefsM = require('./prefs');
/* @customer @port */
function v1SearchCust(c, money) {
  const x = textsM.v1CustFull(c);
  x.email = c.email || ''; x.acctNum = c.acctNum || ''; x.spotId = c.spotId || ''; x.isAccount = !!c.isAccount; if (c.billTo) x.billTo = String(c.billTo);
  const n = Number(c.store); x.mainStore = (c.store == null || c.store === '' || !isFinite(n)) ? null : n;
  const a = money && money.customers && money.customers[c.id]; x.balance = a ? (a.balance || 0) / 100 : 0;
  if (c.retired) x.retired = true; if (c.mergedInto) x.mergedInto = c.mergedInto;
  return x;
}
/* @order @port */
function v1SearchOrder(o, money) {
  const x = routeM.v1Order(o, money);
  x.lines.forEach(function (l, i) { const s = (o.lines || [])[i] || {}; l.brand = s.brand || ''; });
  x.kind = o.kind || ''; x.rackLoc = o.where || '';
  x.lines.forEach(function (l, i) { const s = (o.lines || [])[i] || {}; if (Array.isArray(s.photos) && s.photos.length) l.photos = s.photos.slice(); });
  if (o.status === 'split') x.lines = [];
  if (x.status === 'Ready' && /🚚/u.test(x.rackLoc)) x.status = 'Racked';
  return x;
}
/* @garment @port */
function v1Garment(g) { return { hsl: g.hsl, desc: g.desc || '', color: g.color || '', pattern: g.pattern || '', brand: g.brand || '', priceId: g.priceId || null, customerId: g.custId || null }; }
/* @customer @order @garment — the search engine on what one tablet holds, scoped to its store */
function kitFor(v, ctx) {
  const book = v.pricebook || {};
  const stores = Object.keys(book.stores || {}).map(function (k) { const s = book.stores[k], x = { id: Number(s.storeId), name: s.name }; if (s.parentStore != null) x.parentStore = Number(s.parentStore); return x; });
  const settings = { stores: stores };
  const byId = function (a, b) { const x = String(a && a.id), y = String(b && b.id); return x < y ? -1 : (x > y ? 1 : 0); };
  const DB = { customers: (v.customers || []).map(function (c) { return v1SearchCust(c, v.money); }).sort(byId),
    orders: (v.orders || []).map(function (o) { return v1SearchOrder(o, v.money); }).sort(byId),
    garments: (v.garments && v.garments.byHsl ? Array.from(v.garments.byHsl.values()) : []).map(v1Garment).sort(function (a, b) { return a.hsl < b.hsl ? -1 : (a.hsl > b.hsl ? 1 : 0); }),
    prices: (book.items || []).map(function (i) { return { id: i.itemId, name: i.name, askPrice: !!i.askPrice }; }) };
  const w = (ctx && ctx.window) || {}; if (!w.__disc) w.__disc = {};
  const state = { store: Number((ctx && ctx.store) || 1), allStores: !!(ctx && ctx.allStores), params: {}, screen: 'garment', navStack: ctx && ctx.navFrom ? [{ screen: ctx.navFrom }] : [] };
  const k = kit({ DB: DB, state: state, S: function () { return settings; }, window: w, newCustomerForm: ctx && ctx.newCustomerForm, screenLabel: ctx && ctx.screenLabel, photoThumbRef: ctx && ctx.photoThumbRef, custPrefs: ctx && ctx.custPrefs });
  k.DB = DB; k.state = state; k.scope = function (store, all) { state.store = Number(store); state.allStores = !!all; }; return k;
}
module.exports = { kit: kit, kitFor: kitFor, v1SearchCust: v1SearchCust, v1SearchOrder: v1SearchOrder, v1Garment: v1Garment };
