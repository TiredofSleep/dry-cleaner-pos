'use strict';
function kit(env) {
  var fs = env.fs || require('fs'), path = env.path || require('path'), DATADIR = env.DATADIR, PHOTODIR = env.PHOTODIR, send = env.send || function () {}, reqKeyOk = env.reqKeyOk || function () { return false; }, keyErr = env.keyErr || function () { return 'an operator key is required'; }, PHOTOS = null;
/* @storage */
function writeAtomic(file, text){
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}
const PHOTOMETA = path.join(DATADIR, 'photos.json');
/* @garment @storage */
function photoMetaLoad(){ if (PHOTOS) return PHOTOS;
  try { PHOTOS = JSON.parse(fs.readFileSync(PHOTOMETA, 'utf8')); } catch(e) { PHOTOS = null; }
  if (!PHOTOS || typeof PHOTOS !== 'object' || Array.isArray(PHOTOS)) { PHOTOS = {}; photoMetaReconcile(); }
  return PHOTOS; }
/* @garment @storage */
function photoMetaSave(){ try { writeAtomic(PHOTOMETA, JSON.stringify(PHOTOS || {})); } catch(e){} }
/* @garment @storage */
function photoMetaAdd(id, bytes, dev){ photoMetaLoad()[id] = { bytes: bytes|0, at: Date.now(), dev: String(dev||'') }; photoMetaSave(); }
/* @garment @storage */
function photoMetaReconcile(){ const m = PHOTOS || (PHOTOS = {}); let changed = !fs.existsSync(PHOTOMETA); const seen = {};
  try { for (const f of fs.readdirSync(PHOTODIR)) { seen[f] = 1;
    if (!m[f]) { try { const st = fs.statSync(path.join(PHOTODIR, f)); if (st.isFile()) { m[f] = { bytes: st.size, at: Math.round(st.mtimeMs), dev: '' }; changed = true; } } catch(e){} } } } catch(e){}
  for (const k of Object.keys(m)) if (!seen[k]) { delete m[k]; changed = true; }
  if (changed) photoMetaSave(); return m; }
/* @garment @report */
function photoStatsRoute(u, req, res){
  if (u === '/api/photos/stats') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    photoMetaLoad(); const m = photoMetaReconcile(); let n = 0, b = 0, oldest = 0, newest = 0;
    for (const k in m) { n++; b += (+m[k].bytes || 0); const a = +m[k].at || 0; if (a && (!oldest || a < oldest)) oldest = a; if (a > newest) newest = a; }
    send(res, 200, { ok:true, count:n, bytes:b, oldest:oldest||null, newest:newest||null });
    return;
  }
}
  return { photoMetaLoad: photoMetaLoad, photoMetaAdd: photoMetaAdd, photoMetaReconcile: photoMetaReconcile, photoStatsRoute: photoStatsRoute };
}
/* @garment @storage */
function ledgerFor(o) { return kit({ DATADIR: o.dataDir, PHOTODIR: o.photoDir, send: o.send, reqKeyOk: o.reqKeyOk, keyErr: o.keyErr }); }
module.exports = { kit: kit, ledgerFor: ledgerFor };
