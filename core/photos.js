'use strict';
function kit(env) {
  var SYNC = env.SYNC || { apiBase: '' }, hubKey = function () { return ''; }, fetch = env.fetch, order = env.order, modal = env.modal || function () {}, toast = env.toast || function () {}, document = env.document, window = env.window || {}, Image = env.Image, FileReader = env.FileReader, URL = env.URL, captureDetail = function () {}, hlcNow = function () { return 0; }, saveDB = env.saveDB || function () {}, detailLine = env.detailLine || function () {};
/* @render @input — the ONE escape for anything a person typed, before it reaches HTML */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* @garment @detail — scales a photo down to a set size */
function _imgScale(src,w,h,maxDim){ var sc=Math.min(1,maxDim/Math.max(w||1,h||1)); var cw=Math.max(1,Math.round((w||maxDim)*sc)), ch=Math.max(1,Math.round((h||maxDim)*sc)); var cv=document.createElement('canvas'); cv.width=cw; cv.height=ch; cv.getContext('2d').drawImage(src,0,0,cw,ch); return cv.toDataURL('image/jpeg',0.72); }
/* @garment @detail @hub — sends a piece's photo to the hub and gets back its id */
function photoUpload(dataUrl){ photoUpload.no=''; if(!(typeof SYNC!=='undefined' && SYNC.apiBase)) return Promise.resolve(null); return fetch(SYNC.apiBase+'/api/photo',{method:'POST',headers:{'Content-Type':'application/json','x-dcpos-key':hubKey()},body:JSON.stringify({data:dataUrl})}).then(function(r){ return r.json(); }).then(function(j){ if(j&&!j.ok&&j.cap1095) photoUpload.no=String(j.error||''); return (j&&j.ok)?j.id:null; }).catch(function(){ return null; }); }
/* @garment @render — resolve a photo reference to something an <img> can show */
function _photoFetch(ref){ ref=String(ref||''); if(!ref) return Promise.resolve(''); if(ref.slice(0,5)==='data:') return Promise.resolve(ref); window.__photoCache=window.__photoCache||{}; if(window.__photoCache[ref]) return Promise.resolve(window.__photoCache[ref]); if(!(typeof SYNC!=='undefined' && SYNC.apiBase)) return Promise.resolve(''); return fetch(SYNC.apiBase+'/api/photo/'+encodeURIComponent(ref),{headers:{'x-dcpos-key':hubKey()}}).then(function(r){ return r.ok?r.blob():null; }).then(function(b){ if(!b) return ''; var url=URL.createObjectURL(b); (window.__photoCache=window.__photoCache||{})[ref]=url; return url; }).catch(function(){ return ''; }); }
/* @garment @render — shows a piece's photos in a dialog, each loaded from the hub */
function _showPhotoModal(refs,title){ refs=(refs||[]).filter(Boolean); if(!refs.length){ toast('No photos'); return; }
  modal('<h2>📷 '+esc(title||'Photos')+' <span class="muted" style="font-size:13px">('+refs.length+')</span></h2><div id="photoWrap" class="row" style="flex-wrap:wrap;gap:8px;justify-content:center"><span class="muted">Loading…</span></div><div class="row end"><button class="back" onclick="closeModal()">Close</button></div>');
  var box=document.getElementById('photoWrap'); if(box) box.innerHTML='';
  refs.forEach(function(ref){ var img=document.createElement('img'); img.style.cssText='max-width:47%;max-height:64vh;min-width:130px;border-radius:8px;border:1px solid #ccd;background:#eef1f5'; if(box) box.appendChild(img); _photoFetch(ref).then(function(src){ if(src){ img.src=src; } else { img.remove(); if(box && !box.querySelector('img')) box.innerHTML='<span class="muted">Couldn\'t load photos — is the hub connected?</span>'; } }); }); }
/* @garment @detail — opens the photos of one piece on an order */
function openPhotosForLine(oid,i){ var o=order(oid); if(!o) return; var l=o.lines[i]||{}; _showPhotoModal(l.photos||[], 'Piece '+(i+1)); }
/* @garment @detail — saves a new photo on a piece */
function _addPhoto(oid,i,data){ var o=order(oid),l=o.lines[i]; captureDetail(l); l.photos=l.photos||[]; toast('📤 Saving photo…');
  photoUpload(data).then(function(id){ if(!id){ toast(photoUpload.no?'⚠ Photo n'+photoUpload.no.slice(1):'⚠ Photo not saved — is this device connected to the hub?'); return; } (window.__photoCache=window.__photoCache||{})[id]=data; l.photos.push(id); if(l.photos.length>5) l.photos=l.photos.slice(-5); o._t=hlcNow(); saveDB(); toast('📸 Photo saved ('+l.photos.length+'/5)'); detailLine(oid,i); }); }
/* @garment @detail — takes the picture the camera or file box chose, scales it and saves it on the piece */
function camFile(oid,i,inp){ var f=inp.files&&inp.files[0]; if(!f) return; var rd=new FileReader(); rd.onload=function(e){ var img=new Image(); img.onload=function(){ _addPhoto(oid,i,_imgScale(img,img.naturalWidth||img.width,img.naturalHeight||img.height,1280)); }; img.onerror=function(){ toast('Could not read that image'); }; img.src=e.target.result; }; rd.readAsDataURL(f); inp.value=''; }
/* @garment @render — the piece's photo button and thumbnails at Detail, or a note that there are none yet */
function photoThumbs(l,oid,i){ var ph=(l&&l.photos)||[]; if(!ph.length) return '<span class="muted" style="font-size:12px">No photos yet — tap “📷 Take photo”.</span>'; return '<button class="btn" onclick="openPhotosForLine(\''+oid+'\','+i+')">📷 View '+ph.length+' photo'+(ph.length>1?'s':'')+'</button> <button class="back" title="Remove the most recent photo" onclick="removePhoto(\''+oid+'\','+i+','+(ph.length-1)+')">✕ remove last</button>'; }
/* @garment @detail — takes a photo off a piece */
function removePhoto(oid,i,idx){ var o=order(oid),l=o.lines[i]; if(!l||!l.photos) return; captureDetail(l); var ref=l.photos[idx]; l.photos.splice(idx,1); o._t=hlcNow(); saveDB(); if(ref && String(ref).slice(0,5)!=='data:' && typeof SYNC!=='undefined' && SYNC.apiBase){ try{ fetch(SYNC.apiBase+'/api/photo/'+encodeURIComponent(ref)+'/delete',{method:'POST',headers:{'x-dcpos-key':hubKey()}}).catch(function(){}); }catch(e){} } detailLine(oid,i); }
  return { _imgScale: _imgScale, photoUpload: photoUpload, _photoFetch: _photoFetch, _showPhotoModal: _showPhotoModal, openPhotosForLine: openPhotosForLine, _addPhoto: _addPhoto, camFile: camFile, photoThumbs: photoThumbs, removePhoto: removePhoto };
}
/* @garment @detail @port */
function kitFor(line, ctx) {
  const c0 = ctx || {};
  const fetchV2 = function (url, init) {
    const u = String(url);
    if (/\/api\/photo$/.test(u) && init && init.method === 'POST') { let p = {}; try { p = JSON.parse(init.body || '{}'); } catch (e) {} return Promise.resolve(c0.post ? c0.post('/v2/photo', { data: p.data }) : { ok: false }).then(function (j) { return { ok: true, json: function () { return Promise.resolve(j); } }; }); }
    const m = /\/api\/photo\/([^/?]+)(\/delete)?$/.exec(u);
    if (m && m[2]) return Promise.resolve({ ok: true, json: function () { return Promise.resolve({ ok: true }); } });
    if (m) return Promise.resolve(c0.post ? c0.post('/v2/photo/get', { id: decodeURIComponent(m[1]) }) : { ok: false }).then(function (j) { if (!j || !j.ok) return { ok: false }; return { ok: true, blob: function () { return Promise.resolve(c0.toBlob(j.data, j.type)); } }; });
    return Promise.reject(new Error('not a hub path'));
  };
  const o = { id: 'o', lines: [line] };
  return kit({ SYNC: { apiBase: c0.post ? 'v2' : '' }, fetch: fetchV2, order: function () { return o; }, modal: c0.modal, toast: c0.toast, document: c0.document, window: c0.window, Image: c0.Image, FileReader: c0.FileReader, URL: c0.URL,
    saveDB: c0.saveDB, detailLine: c0.detailLine });
}
module.exports = { kit: kit, kitFor: kitFor };
