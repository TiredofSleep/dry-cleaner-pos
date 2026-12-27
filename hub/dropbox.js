'use strict';
function kit(env) {
  var process = { env: env.ENV || {} }, crypto = env.crypto || require('crypto'), readDB = env.readDB, send = env.send || function () {}, DROPS = env.DROPS || [], saveDrops = env.saveDrops || function () {}, console = { log: function () {} };
const DROPKEY = String(process.env.DCPOS_DROPBOX_KEY || '');
/* @intake @permission — the drop box's own key, compared in constant time */
function dropKeyOk(req){ if (!DROPKEY) return false;
  const got = String(req.headers['x-dcpos-dropbox-key'] || '');
  try { const a = Buffer.from(got), b = Buffer.from(DROPKEY); return a.length === b.length && crypto.timingSafeEqual(a, b); } catch (e) { return false; } }
const __dropHits = {};
/* @intake @hub — the box's own limit of 60 calls a minute per address, apart from the public tracker's, so a stolen key is strangled */
function dropRateOk(req){ var ip=String(req.headers['x-forwarded-for']||(req.socket&&req.socket.remoteAddress)||'?').split(',')[0].trim(); var now=Date.now(); var w=__dropHits[ip]; if(!w||now-w.t>60000){ __dropHits[ip]={t:now,n:1}; return true; } w.n++; return w.n<=60; }
const DROPBOXES = {};
/* @intake @customer — a phone's last 10 digits to a live customer, a person before a business */
function dropLookup(phone){
  const p10 = String(phone||'').replace(/\D/g,'').slice(-10); if (p10.length !== 10) return { known:false };
  const raw = readDB(); const db = raw ? raw.db : null; if (!db) return { known:false };
  const cands = (db.customers||[]).filter(function(c){
    if (c.retired || c.mergedInto) return false;
    const nums = [String(c.phone||'')].concat((c.phones||[]).map(function(x){ return String(x.number||''); }));
    return nums.some(function(n){ n = n.replace(/\D/g,''); return n && n.slice(-10) === p10; });
  });
  if (!cands.length) return { known:false };
  cands.sort(function(a,b){ return ((a.business?1:0)-(b.business?1:0)); });
  const c = cands[0];
  return { known:true, first: String(c.first || c.business || '').split(' ')[0].slice(0,30), ids: cands.map(function(x){ return x.id; }) };
}
  function dropRoute(u, req, res) {
  if (u === '/api/dropbox/lookup' && req.method === 'POST') {
    if (!dropRateOk(req)) { send(res, 429, { ok:false, error:'slow down' }); return; }
    if (!dropKeyOk(req)) { send(res, 401, { ok:false, error: DROPKEY ? 'bad drop-box key' : 'no DCPOS_DROPBOX_KEY on the hub — the drop box is not set up' }); return; }
    let body=''; req.on('data', c => { body += c; if (body.length > 1e4) req.destroy(); });
    req.on('end', () => {
      let p={}; try { p = JSON.parse(body||'{}'); } catch(e){}
      const r = dropLookup(p.phone);
      console.log('  📦 drop-box lookup: ' + String(p.phone||'').replace(/\D/g,'').slice(-10) + ' → ' + (r.known ? r.first : 'unknown'));
      send(res, 200, { ok:true, known: !!r.known, first: r.first || '' });
    });
    return;
  }
  if (u === '/api/dropbox/checkin' && req.method === 'POST') {
    if (!dropRateOk(req)) { send(res, 429, { ok:false, error:'slow down' }); return; }
    if (!dropKeyOk(req)) { send(res, 401, { ok:false, error:'bad drop-box key' }); return; }
    let body=''; req.on('data', c => { body += c; if (body.length > 1e4) req.destroy(); });
    req.on('end', () => {
      let p={}; try { p = JSON.parse(body||'{}'); } catch(e){}
      const phone = String(p.phone||'').replace(/\D/g,'').slice(0,15);
      const look = phone ? dropLookup(phone) : { known:false };
      const today = new Date().toISOString().slice(0,10);
      const seq = DROPS.filter(function(d){ return String(d.claim||'').indexOf('DB'+today.slice(5,7)+today.slice(8,10)) === 0; }).length + 1;
      const claim = 'DB' + today.slice(5,7) + today.slice(8,10) + '-' + seq;
      const row = { id:'dp'+Date.now().toString(36)+Math.random().toString(36).slice(2,6), ts:Date.now(), status:'new',
        store: Number(p.store)||0, phone: phone, bags: Math.max(1, Math.min(20, Number(p.bags)||1)),
        known: !!look.known, first: look.first||'', customerIds: look.ids||[], hb: String(p.hb||'').slice(0,20), claim: claim, guest: !look.known && !p.hb };
      DROPS.push(row); if (DROPS.length > 800) DROPS = DROPS.slice(-800); saveDrops();
      console.log('  📦 DROP-BOX check-in ' + claim + ': ' + (row.first||row.phone||row.hb||'guest') + ' · ' + row.bags + ' bag(s) · store ' + row.store);
      send(res, 200, { ok:true, claim: claim, first: row.first });
    });
    return;
  }
  if (u === '/api/dropbox/heartbeat' && req.method === 'POST') {
    if (!dropKeyOk(req)) { send(res, 401, { ok:false }); return; }
    let body=''; req.on('data', c => { body += c; if (body.length > 1e4) req.destroy(); });
    req.on('end', () => {
      let p={}; try { p = JSON.parse(body||'{}'); } catch(e){}
      DROPBOXES[String(Number(p.store)||0)] = { at: Date.now(), v: String(p.v||'').slice(0,20), paper: p.paper!==false, door: String(p.door||'').slice(0,10) };
      send(res, 200, { ok:true });
    });
    return;
  }
    return false;
  }
  return { dropRoute: dropRoute, dropLookup: dropLookup, DROPBOXES: DROPBOXES, DROPS: function () { return DROPS; } };
}
/* @intake @fact @hub */
function dropFor(o) {
  const recorded = new Set(), init = require('./readings').foldNow(o.events(), 'dropbox').list.map(function (d) { recorded.add(d.id); return Object.assign({}, d); });
  let k = null;
  k = kit({ ENV: o.env || {}, send: o.send, DROPS: init,
    readDB: function () { return { db: { customers: require('./readings').foldNow(o.events(), 'customers').customers.map(function (c) { const pr = (c.phones || []).filter(function (p) { return p.primary; })[0] || (c.phones || [])[0]; return { id: c.id, first: c.first || '', business: c.business || '', retired: !!c.retired, mergedInto: c.mergedInto || null, phone: pr ? pr.number : '', phones: (c.phones || []).map(function (p) { return { number: p.number }; }) }; }) } }; },
    saveDrops: function () { (k ? k.DROPS() : init).forEach(function (d) { if (recorded.has(d.id)) return; recorded.add(d.id);
      const p = { id: d.id, ts: d.ts, store: Number(d.store) || 0, bags: d.bags, known: !!d.known, claim: d.claim, guest: !!d.guest }; if (d.phone) p.phone = d.phone; if (d.first) p.first = d.first; if (d.hb) p.hb = d.hb; if (d.customerIds && d.customerIds.length) p.customerIds = d.customerIds.slice(0, 10);
      if (o.record) o.record('dropbox.checkin', d.id, p); }); } });
  return k;
}
module.exports = { kit: kit, dropFor: dropFor };
