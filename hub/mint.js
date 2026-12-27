'use strict';
function kit(env) {
  var fs = env.fs || require('fs'), path = env.path || require('path'), DATADIR = env.DATADIR, readDB = env.readDB, send = env.send || function () {}, reqKeyOk = env.reqKeyOk || function () { return false; }, keyErr = env.keyErr || function () { return 'unauthorized'; };
const MINTFILE = path.join(DATADIR, 'mint-reserve.json');
let MINTMAP = {}; try { MINTMAP = JSON.parse(fs.readFileSync(MINTFILE, 'utf8')) || {}; } catch (e) {}
  function mintRoute(u, req, res) {
  if (u === '/api/mint' && req.method === 'POST') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    let body=''; req.on('data', c => { body += c; if (body.length > 1e4) req.destroy(); });
    req.on('end', () => {
      let p={}; try { p = JSON.parse(body||'{}'); } catch(e){}
      const store=String(p.store||''), yy=String(p.yy||''), mm=String(p.mm||''), dd=String(p.dd||'');
      if (!/^[0-9]{1,2}$/.test(store) || !/^[0-9]{2}$/.test(yy) || !/^[0-9]{2}$/.test(mm) || !/^[0-9]{2}$/.test(dd)) { send(res, 400, { ok:false, error:'store, yy, mm, dd required' }); return; }
      const pre = store + '-' + mm + '-' + dd + '-' + yy + '-';
      const key = store + '-' + yy + mm + dd;
      const raw = readDB(); const dbx = (raw && raw.db) || raw || {};
      let n = 0;
      (dbx.orders || []).forEach(o => { const s = String((o && o.number) || ''); if (s.indexOf(pre) === 0) { const q2 = parseInt(s.slice(pre.length), 10); if (isFinite(q2) && q2 > n) n = q2; } });
      if ((MINTMAP[key] || 0) > n) n = MINTMAP[key];
      n += 1; MINTMAP[key] = n;
      if (Object.keys(MINTMAP).length > 40) { const keep = MINTMAP[key]; MINTMAP = {}; MINTMAP[key] = keep; }
      try { fs.writeFileSync(MINTFILE, JSON.stringify(MINTMAP)); } catch (e) {}
      send(res, 200, { ok:true, n:n, number: pre + String(n).padStart(4, '0') });
    });
    return;
  }
    return false;
  }
  return { mintRoute: mintRoute, MINTMAP: function () { return MINTMAP; } };
}
/* @order @hub @sync */
function mintFor(o) {
  const nums = require('../core/numbers'), memo = { pos: 0, epoch: undefined, list: [], numbering: null };
  /* @order @hub — every number the hub holds and the shop's numbering, each fact read once */
  function scan() {
    const ep = o.epoch ? o.epoch() : null;
    if (ep !== memo.epoch) { memo.pos = 0; memo.list = []; memo.numbering = null; memo.epoch = ep; }
    const to = o.head ? o.head() : 0;
    (o.since(memo.pos) || []).forEach(function (e) {
      const p = (e && e.payload) || {};
      if (e.type === 'order.received' && typeof p.number === 'string') memo.list.push({ number: p.number });
      else if (e.type === 'order.bagged' && p.bag && typeof p.bag.number === 'string') memo.list.push({ number: p.bag.number });
      else if (e.type === 'pricebook.settings.set' && (p.numbering === 'v1' || p.numbering === 'v2')) memo.numbering = p.numbering;
      if (e.pos > memo.pos) memo.pos = e.pos;
    });
    if (to > memo.pos) memo.pos = to;
    return memo;
  }
  /* @order @hub */
  function readDB() {
    const m = scan(), t = o.now ? o.now() : Date.now(), yy = function (ms) { return String(new Date(ms).getFullYear() % 100).padStart(2, '0'); };
    const list = m.numbering === 'v1' ? m.list : nums.asV1Shape(m.list, yy(t - 864e5)).concat(yy(t - 864e5) === yy(t + 864e5) ? [] : nums.asV1Shape(m.list, yy(t + 864e5)));
    return { db: { orders: list.filter(nums.unbandedNumber) } };
  }
  /* @order @hub @identity */
  function reqKeyOk(req) { const d = o.deviceOf(String(req.headers['x-dcpos-key'] || '')); return !!(d && !d.revoked && !d.rescue); }
  return kit({ DATADIR: o.dataDir || require('os').tmpdir(), readDB: readDB, send: o.send, reqKeyOk: reqKeyOk,
    keyErr: function () { return 'this device is not enrolled at the hub (or was replaced) — it takes no order numbers'; } });
}
const TYPES = ['order.received', 'order.bagged', 'pricebook.settings.set'];
module.exports = { kit: kit, mintFor: mintFor, TYPES: TYPES };
