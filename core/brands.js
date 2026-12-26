'use strict';
/* @render @port */
function jsArg(s){ s=String(s==null?'':s); return /^[\w .,:|@#\/+-]*$/.test(s)?"'"+s+"'":JSON.stringify(s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
/* @detail @input @port */
function kit(env) {
  var DB = env.DB, S = env.S || function () { return {}; }, window = env.window || {}, document = env.document || { getElementById: function () { return null; } };
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
var BRAND_CAPS=['dkny','hsm','izod','bfa','jf','rlc','wp','thml','ces','fj','ll','us','usa','xl','xxl','xs'];
var BRAND_SMALL=['and','or','of','for','the','an','in','on','by','to','at','with'];
/* @detail @garment — one word of a brand name */
function brandWord(w){
  if(!w) return w;
  if(/^\d+\s*x*[sml]$/i.test(w)) return w.toUpperCase();
  if(/^x+[sml]$/i.test(w)) return w.toUpperCase();
  if(/[a-z]/.test(w) && /[A-Z]/.test(w)) return w;
  if(/^[^a-z]+$/.test(w) && w.replace(/[^A-Za-z]/g,'').length<=4 && /[A-Z]/.test(w)) return w;
  if(BRAND_CAPS.indexOf(w.toLowerCase().replace(/[.']/g,''))>=0) return w.toUpperCase();
  return w.charAt(0).toUpperCase()+w.slice(1).toLowerCase();
}
var BRAND_CANON={
  arait:'Ariat', addidas:'Adidas', quicksliver:'Quiksilver', rockrivial:'Rock Revival',
  geoffreybenne:'Geoffrey Beene', hagger:'Haggar', ninaleonar:'Nina Leonard',
  levis:"Levi's", levi:"Levi's", chicos:"Chico's", chiocs:"Chico's",
  underarmor:'Under Armour', underarmour:'Under Armour',
  jcrew:'J.Crew', josabank:'Jos. A. Bank', josabanks:'Jos. A. Bank',
  roundtree:'Roundtree & Yorke', roundtreeandyork:'Roundtree & Yorke',
  roundtreeandyorke:'Roundtree & Yorke', roundtreeyorke:'Roundtree & Yorke',
  protour:'Pro Tour', membersmark:"Member's Mark", llbean:'L.L.Bean', loft:'LOFT', rntro:'Entro',
  nobrand:'No Brand'
};
/* @detail @garment — the ONE definition of how a brand is written */
function brandCase(str){
  var v=String(str==null?'':str).trim().replace(/\s+/g,' ');
  if(!v) return '';
  var out=v.split(' ').map(function(part,i){
    if(i>0 && part.length>1 && part.indexOf('.')<0 && BRAND_SMALL.indexOf(part.toLowerCase())>=0 && !/[A-Z].*[A-Z]/.test(part)) return part.toLowerCase();
    return part.split(/([.\-\/&()])/).map(function(seg){ return /^[.\-\/&()]$/.test(seg) ? seg : brandWord(seg); }).join('');
  }).join(' ');
  var _k=out.toLowerCase().replace(/[^a-z0-9]/g,'');
  return BRAND_CANON[_k] || out;
}
/* @detail — every brand the shop has seen on pieces and orders, written one way each, most used first, for the brand box to offer */
function brandList(){ if(window.__brandList) return window.__brandList; var f={};
  (DB.garments||[]).forEach(function(g){ var b=brandCase(g.brand); if(b) f[b]=(f[b]||0)+1; });
  (DB.orders||[]).forEach(function(o){ (o.lines||[]).forEach(function(l){ var b=brandCase(l.brand); if(b) f[b]=(f[b]||0)+1; }); });
  window.__brandList=Object.keys(f).map(function(b){ return {b:b,n:f[b]}; }).sort(function(a,b){ return b.n-a.n || a.b.localeCompare(b.b); }); return window.__brandList; }
/* @detail — as a brand is typed, fills in the rest of the most-used matching brand */
function brandType(el){ var v=el.value||'';
  if(!window.__brandDel && v){ var pref=v.toLowerCase(); var hit=brandList().find(function(x){ return x.b.toLowerCase().indexOf(pref)===0; }); if(hit && hit.b.length>v.length){ el.value=hit.b;     try{ el.setSelectionRange(v.length, hit.b.length); }catch(e){} } }
  window.__brandDel=false; brandSugg(el.value); }
/* @detail — up to six brand chips under the brand box that contain what has been typed */
function brandSugg(q){ var box=document.getElementById('dlbrandsugg'); if(!box) return; q=(q||'').trim().toLowerCase();
  var list=brandList(); var m=(q?list.filter(function(x){ return x.b.toLowerCase().indexOf(q)>=0; }):list).slice(0,6);
  box.innerHTML=m.map(function(x){ return '<span class="chip" onclick="brandPick(this.textContent)">'+esc(x.b)+'</span>'; }).join(''); }
/* @detail — a tapped brand chip goes into the brand box, cursor at the end */
function brandPick(b){ var el=document.getElementById('dlbrand'); if(el){ el.value=b; try{ el.setSelectionRange(b.length,b.length); }catch(e){} el.focus(); } window.__brandDel=false; }
/* @detail — the description words to suggest */
function descVocab(){ if(window.__descVocab) return window.__descVocab; var base=['long','short','sleeve','sleeveless','collar','collared','button','buttoned','zip','zipper','pocket','pleated','lined','hooded','cuff','print','denim','cotton','wool','silk','linen','polyester','cashmere','leather','suede','fleece','flannel','corduroy','khaki','dress','shirt','blouse','pants','shorts','skirt','jacket','coat','sweater','vest','suit','tie','scarf','gown','jumpsuit','cardigan','blazer','polo','hoodie','jeans','formal','casual','vintage','designer']; var s=(S().colors||[]).concat(S().patterns||[]).concat(base); (DB.garments||[]).forEach(function(g){ String(g.desc||'').split(/\s+/).forEach(function(w){ if(w&&w.length>1) s.push(w); }); }); var seen={},out=[]; s.forEach(function(w){ w=String(w).replace(/[^A-Za-z0-9\-]/g,'').trim(); var k=w.toLowerCase(); if(w&&!seen[k]){ seen[k]=1; out.push(w); } }); window.__descVocab=out; return out; }
/* @detail @input @render — words that finish the one being typed in a piece's description */
function descSuggest(el){ var box=document.getElementById('dldsugg'); if(!box) return; var words=(el.value||'').split(/\s+/); var cur=(words[words.length-1]||'').toLowerCase(); if(cur.length<1){ box.innerHTML=''; return; } var matches=descVocab().filter(function(w){ return w.toLowerCase().indexOf(cur)===0 && w.toLowerCase()!==cur; }).slice(0,8); box.innerHTML=matches.map(function(w){ return '<span class="chip" onclick="descPick('+jsArg(w)+')">'+esc(w)+'</span>'; }).join(''); }
/* @detail — a tapped description word replaces the half-typed last word in the description box */
function descPick(w){ var el=document.getElementById('dld'); if(!el) return; var words=(el.value||'').split(/\s+/); words[words.length-1]=w; el.value=words.join(' ')+' '; el.focus(); var box=document.getElementById('dldsugg'); if(box) box.innerHTML=''; }
  return { brandCase: brandCase, brandList: brandList, brandType: brandType, brandSugg: brandSugg, brandPick: brandPick, descVocab: descVocab, descSuggest: descSuggest, descPick: descPick };
}
/* @detail @input @port */
function kitFor(v, ctx) {
  const c0 = ctx || {}, byH = (v.garments && v.garments.byHsl) || new Map();
  const DB = { garments: Array.from(byH.values()).map(function (g) { return { brand: g.brand || '', desc: g.desc || '' }; }),
    orders: (v.orders || []).map(function (o) { return { lines: (o.lines || []).map(function (l) { return { brand: l.brand || '' }; }) }; }) };
  const L = require('./detailedit').lists(v.pricebook);
  return kit({ DB: DB, S: function () { return L; }, window: c0.window, document: c0.document });
}
module.exports = { kit: kit, kitFor: kitFor };
